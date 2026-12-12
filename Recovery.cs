using Microsoft.Data.Sqlite;

namespace KeumkangDesk;

internal sealed class SizeGuard(Stream inner) : Stream
{
    const long Maximum=768L*1024*1024;
    long total;
    void Track(int size){
        if((total+=size)>Maximum)throw new DeskError("장부가 복원할 수 있는 크기를 넘습니다. 원본을 보존하세요.");
    }
    public override bool CanRead=>inner.CanRead;
    public override bool CanWrite=>inner.CanWrite;
    public override bool CanSeek=>false;
    public override void Flush()=>inner.Flush();
    public override int Read(byte[] buffer,int start,int size){
        int n=inner.Read(buffer,start,size);Track(n);return n;
    }
    public override int Read(Span<byte> buffer){int n=inner.Read(buffer);Track(n);return n;}
    public override void Write(byte[] buffer,int start,int size){Track(size);inner.Write(buffer,start,size);}
    public override void Write(ReadOnlySpan<byte> buffer){Track(buffer.Length);inner.Write(buffer);}
    public override long Length=>throw new NotSupportedException();
    public override long Position{get=>throw new NotSupportedException();set=>throw new NotSupportedException();}
    public override long Seek(long offset,SeekOrigin origin)=>throw new NotSupportedException();
    public override void SetLength(long l)=>throw new NotSupportedException();
}

internal sealed partial class Store
{
    // Prevent an older desk from silently erasing fields it cannot represent.
    void MarkCurrent(SqliteTransaction tx){
        using var c=db.CreateCommand();c.Transaction=tx;
        c.CommandText="UPDATE meta SET format=$current WHERE id=1 AND format<$current";
        c.Parameters.AddWithValue("$current",CurrentFormat);c.ExecuteNonQuery();
    }
    static void VerifyContents(Bundle b,bool historyChecked=false)
    {
        var active=b.Rows.Where(x=>!x.Deleted).ToDictionary(x=>x.Id);
        var errors=new DeskError("백업 안의 번호, 연결 또는 거래 합계가 일치하지 않습니다. 이전 사본도 확인하세요.");
        if(!historyChecked){
            var all=b.Rows.ToDictionary(x=>x.Id);
            var last=new HashSet<string>();
            long next=b.Version;
            foreach(var a in b.Audit.OrderByDescending(x=>x?.Rev)){
                if(a==null||a.Rev!=next--||!Util.IsId(a.Id)||!all.TryGetValue(a.Id,out var row)||
                    row.Kind!=a.Kind||row.Code!=a.Code||last.Add(a.Id)&&row.Rev!=a.Rev)throw errors;
            }
            if(next!=0||last.Count!=all.Count)throw errors;
        }
        if(b.Bridge!=null&&(b.Bridge.Site==null||b.Bridge.Site.Length<12||b.Bridge.Version>b.Version)||
            b.Rows.Select(x=>x.Rev).Distinct().Count()!=b.Rows.Length||
            b.Rows.Where(x=>x.External!=null).GroupBy(x=>x.External).Any(g=>g.Count()!=1)||
            active.Values.Count(x=>x.Kind=="office")>1)throw errors;
        bool Link(string? id,string kind)=>id==null||active.GetValueOrDefault(id)?.Kind==kind;
        var totals=new Dictionary<string,long>();
        var monthly=new HashSet<(string?,int?)>();
        foreach(var r in active.Values){
            var copy=r with {};copy.Normalize();
            if(!Link(r.Link,"member")||r.Link==r.Id||!Link(r.EventId,"event")||!Link(r.SpiritId,"spirit")||
                !Link(r.RequestId,"request")||!Link(r.OriginId,"history")||!Link(r.RenewedFrom,"request")||
                r.Participants?.Any(id=>!Link(id,"member"))==true||
                r.Kind=="member"&&r.Link!=null&&active[r.Link].Link!=null||
                r.OpeningPaid<0||r.OpeningPaid>r.Amount||r.OpeningPaid>0&&(r.OriginId==null||r.Kind!="request"))throw errors;
            if(Monthly(r)&&(r.Link==null||r.Sequence is not (>=1 and <=36)||!monthly.Add((r.Series,r.Sequence))))throw errors;
            if(r.RequestId!=null){
                if(r.Kind!="ledger"||r.Flow!="in")throw errors;
                totals[r.RequestId]=totals.GetValueOrDefault(r.RequestId)+r.Amount;
            }
        }
        if(!ConsistentLedger(active.Values)||!ValidReceipts(b.Rows)||!ValidPaperReferences(b.Rows))throw errors;
        foreach(var p in totals)if(p.Value+active[p.Key].OpeningPaid>active[p.Key].Amount)throw errors;
    }
}
