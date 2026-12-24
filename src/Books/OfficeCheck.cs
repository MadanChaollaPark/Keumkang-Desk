namespace KeumkangDesk;

internal sealed partial class Store
{
    // This is an explicit local check. It neither refreshes the source nor
    // asserts that a backup still exists on a removable drive.
    public object CheckOffice()
    {
        var copy=ReadLatestCopy();
        lock(gate){
            using var q=db.CreateCommand();
            q.CommandText="PRAGMA quick_check";
            if(q.ExecuteScalar()?.ToString()!="ok")throw BookSafety.Corrupt();
            q.CommandText="SELECT count(*) FROM item";
            if(Convert.ToInt64(q.ExecuteScalar())!=rows.Count||
                !BookSafety.Inspect(Folder,"office")||PreviousSchema(Path.Combine(Folder,"book.id"))!=CurrentFormat)
                throw BookSafety.Corrupt();
            ValidateActiveStore();
            CheckPosition();
            var file=Path.Combine(Folder,"desk.sqlite3");
            var wal=new FileInfo(file+"-wal");
            var bytes=new FileInfo(file).Length+(wal.Exists?wal.Length:0);
            var today=Util.Today;
            var active=rows.Values.Where(x=>!x.Deleted).ToList();
            string? Last(string kind)=>active.Where(x=>x.Kind==kind).Select(x=>x.Day).Max(StringComparer.Ordinal);
            var source=bridge==null?null:new{
                bridge.Mode,bridge.Scope,bridge.At,bridge.Applied,bridge.DumpedAt,
                bridge.Held,bridge.Absent,bridge.Skipped,sourceIssues=bridge.Coverage?.Issues,
                unseen=bridge.Coverage?.Tables.Count(t=>t.State=="unseen"),
                excluded=bridge.Coverage?.Tables.Count(t=>t.State=="excluded"),
                incomplete=bridge.Coverage==null||bridge.Scope!="all"||
                    KeumkangDesk.Import.Fields.Keys.Any(key=>!bridge.Coverage.Tables.Any(t=>t.Table==key&&
                        t.State is ("read" or "empty")&&t.Missing.Length==0&&!t.Mixed)),
                earlier=bridge.LastDatedSource!=null&&
                    string.CompareOrdinal(bridge.Mode=="db"?bridge.At:bridge.DumpedAt,bridge.LastDatedSource)<0,
                heldBalances=active.Count(x=>x.Kind=="history"&&x.SourceHeld==true),
                reviewed=active.Count(x=>x.Kind=="request"&&NeedsReview(x)),
                undated=bridge.Mode!="db"&&bridge.DumpedAt==null
            };
            return new{
                checkedAt=Util.Stamp(),today,version,rows=rows.Count,office=active.Any(x=>x.Kind=="office"&&!string.IsNullOrWhiteSpace(x.Name)),
                integrity=true,bytes,available=new DriveInfo(Path.GetPathRoot(Folder)!).AvailableFreeSpace,
                recentPayment=Last("ledger"),closedThrough=Last("closing"),source,
                local=new {copy.At,copy.State,current=copy.Version==version&&copy.State=="ok",copy.Rows},
                portable=CopyProof(),pending=LastCounter()?.Pending==true
            };
        }
    }
    (string State,string? At,long Version,int Rows) ReadLatestCopy()
    {
        try{
            var folder=new DirectoryInfo(Copies);
            if(!folder.Exists)return ("none",null,-1,0);
            if(folder.Attributes.HasFlag(FileAttributes.ReparsePoint))return ("error",null,-1,0);
            var file=folder.EnumerateFiles("*.hsafe").Where(x=>ValidCopy.IsMatch(x.Name))
                .OrderByDescending(x=>x.LastWriteTimeUtc).ThenByDescending(x=>x.Name,StringComparer.Ordinal).FirstOrDefault();
            if(file==null)return ("none",null,-1,0);
            var b=OpenCheckpoint(file.FullName);
            CheckBundle(b);
            if(b.Instance!=instance)return ("other",null,-1,0);
            return ("ok",b.At,b.Version,b.Rows.Length);
        }catch{return ("error",null,-1,0);}
    }
}
