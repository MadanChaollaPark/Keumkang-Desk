using Microsoft.Data.Sqlite;
namespace KeumkangDesk;

// The local marker belongs to this Windows profile and this open book. It
// contains no personal information, payment amount, credentials or form data.
// It is not included in portable exports. A check never submits a payment.
internal sealed partial class Work
{
    public string? RestoreTag {get;set;}
}
internal sealed record WatchRequest(string Op,string Nonce,bool Reviewed=false,string? Code=null);
internal sealed record CounterMarker(string Book,string Nonce,string At,bool Pending);
internal sealed partial class Store
{
    public CounterMarker? LastCounter()
    {
        lock(gate){
            using var q=db.CreateCommand();
            q.CommandText="SELECT book,nonce,stamp,pending FROM local_counter WHERE slot=1";
            using var result=q.ExecuteReader();
            return result.Read()?new CounterMarker(result.GetString(0),result.GetString(1),result.GetString(2),result.GetBoolean(3)):null;
        }
    }
    public object CounterWatch(string book,WatchRequest request)
    {
        lock(gate){
            if(!Util.IsId(book)||!Util.IsId(request.Nonce))throw new DeskError("접수 요청 번호를 확인하세요.");
            var last=LastCounter();
            bool same=last?.Nonce==request.Nonce&&last.Book==book;
            using var q=db.CreateCommand();
            if(request.Op=="begin"){
                if(last?.Pending==true&&!same)
                    throw new DeskError("확인하지 않은 저장 요청이 있습니다. 마지막 저장 확인에서 먼저 대조하세요.",409);
                if(same)return new{marker=last};
                q.CommandText="INSERT OR REPLACE INTO local_counter VALUES(1,$book,$nonce,$stamp,1)";
                q.Parameters.AddWithValue("$book",book);q.Parameters.AddWithValue("$nonce",request.Nonce);
                q.Parameters.AddWithValue("$stamp",Util.Stamp());
            }else{
                if(!same&&!(request is {Op:"dismiss" or "restored",Reviewed:true}&&last?.Nonce==request.Nonce))
                    throw new DeskError("다른 요청으로 바뀌었습니다. 마지막 저장을 다시 확인하세요.",409);
                q.CommandText=request.Op switch{
                    "confirmed"=>"UPDATE local_counter SET pending=0 WHERE slot=1",
                    "dismiss" or "restored" when request.Reviewed=>"DELETE FROM local_counter WHERE slot=1",
                    _=>throw new DeskError("원장과 실제 수납을 대조한 뒤 확인하세요.")
                };
            }
            if(request.Op is "confirmed" or "restored"){
                using var tx=db.BeginTransaction();
                q.Transaction=tx;
                RememberProof(tx,last!,request.Code);
                q.ExecuteNonQuery();tx.Commit();
            }else q.ExecuteNonQuery();
            return new{marker=LastCounter()};
        }
    }

    // Store the exact relationship between a registration and its initial payment
    // even when the registration is subsequently edited or a posting is voided.
    void RecordCounterProof(SqliteTransaction tx,string nonce,string stamp,List<Row> batch,BookChecksum checksum)
    {
        var money=batch.SingleOrDefault(r=>r.Kind=="ledger");
        using var q=db.CreateCommand();q.Transaction=tx;
        q.CommandText="INSERT INTO counter_proof VALUES($nonce,$ref,$payment,$stamp,$paid)";
        q.Parameters.AddWithValue("$nonce",nonce);q.Parameters.AddWithValue("$ref",batch[0].Id);
        q.Parameters.AddWithValue("$payment",(object?)money?.Id??DBNull.Value);
        q.Parameters.AddWithValue("$stamp",stamp);q.Parameters.AddWithValue("$paid",money?.Amount??0L);
        checksum.Counter(nonce,batch[0].Id,money?.Id,stamp,money?.Amount??0L);
        q.ExecuteNonQuery();
    }
    object LookupCounter(string nonce,string? restoreTag)
    {
        if(restoreTag!=null){
            if(restoreTag.Length!=64||!restoreTag.All(Uri.IsHexDigit))
                throw new DeskError("이전 확인 번호를 다시 선택하세요.");
            using var old=db.CreateCommand();
            old.CommandText="SELECT nonce FROM restored_counter WHERE tag=$tag";
            old.Parameters.AddWithValue("$tag",restoreTag.ToUpperInvariant());
            if(old.ExecuteScalar() is not string original)return new{found=false};
            nonce=original;
        }
        using var q=db.CreateCommand();
        q.CommandText="SELECT ref,payment,stamp,paid FROM counter_proof WHERE nonce=$nonce";
        q.Parameters.AddWithValue("$nonce",nonce);
        using var result=q.ExecuteReader();
        if(!result.Read())return new{found=false};
        if(!rows.TryGetValue(result.GetString(0),out var item)||item.Kind is not ("request" or "ledger"))
            throw new DeskError("저장 번호를 주 PC에서 다시 확인하세요.",409);
        Row? payment=null;
        if(!result.IsDBNull(1)&&(!rows.TryGetValue(result.GetString(1),out payment)||payment.Kind!="ledger"))
            throw new DeskError("수납 번호를 주 PC에서 다시 확인하세요.",409);
        return new{found=true,item.Id,item.Code,item.Kind,at=result.GetString(2),
            received=payment?.Flow=="out"?0L:result.GetInt64(3),spent=payment?.Flow=="out"?(long?)result.GetInt64(3):null,
            paymentId=payment?.Id,paymentCode=payment?.Code,cancelled=item.Deleted||payment?.Deleted==true};
    }
}
