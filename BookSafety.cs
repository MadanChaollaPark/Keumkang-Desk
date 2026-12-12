using Microsoft.Data.Sqlite;
using System.Text;
using System.Text.Json;

namespace KeumkangDesk;

// Process-local signals make a second click convenient. This separate handle also
// covers other Windows sessions and path aliases that resolve to the same folder.
internal static class BookSafety
{
    internal static DeskError Corrupt()=>new("장부 파일, 번호 또는 변경 기록이 일치하지 않습니다. 원래 폴더를 지우지 마세요. 새 장부에서 검증한 백업으로 복구하세요.");
    internal static void Plain(string path)
    {
        try{
            if((File.GetAttributes(path)&(FileAttributes.ReparsePoint|FileAttributes.Directory))!=0)throw Corrupt();
        }catch(FileNotFoundException){}
    }
    internal static FileStream Lock(string folder)
    {
        var name=Path.Combine(folder,"book.lock");
        Plain(name);
        try{return new FileStream(name,FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);}
        catch(IOException){throw new DeskError("장부를 잠글 수 없습니다. 다른 Windows 사용자나 실행 중인 해주를 확인하세요. 장부 파일과 잠금 파일을 지우지 마세요.",409);}
    }
    internal static void CreateMarker(string file,string text)
    {
        var tmp=file+"."+Util.Id()+".tmp";
        using(var stream=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
            stream.Write(Encoding.ASCII.GetBytes(text));stream.Flush(true);
        }
        File.Move(tmp,file,false);
    }
    internal static bool Inspect(string folder,string mode)
    {
        foreach(string leaf in new[]{"desk.sqlite3","desk.sqlite3-wal","desk.sqlite3-shm","desk.sqlite3-journal",
            "mode","book.id","book.last","network.dat","network.ready"})Plain(Path.Combine(folder,leaf));
        var marker=Path.Combine(folder,"mode");
        var db=new FileInfo(Path.Combine(folder,"desk.sqlite3"));
        if(!db.Exists){
            if(new[]{"mode","book.id","book.last","network.dat","network.ready","identity.dat","daily-copies.txt",
                "desk.sqlite3-wal","desk.sqlite3-shm","desk.sqlite3-journal"}.Any(x=>File.Exists(Path.Combine(folder,x)))||
                Directory.Exists(Path.Combine(folder,"safety")))throw Corrupt();
            return false;
        }
        if(db.Length<512||!File.Exists(marker)||new FileInfo(marker).Length>20)throw Corrupt();
        if(File.ReadAllText(marker)!=mode)throw new DeskError("연습용과 실제 장부는 다른 폴더에서 실행해 주세요.");
        return true;
    }
}

internal sealed partial class Store
{
    internal const int CurrentFormat=6;
    static bool CheckCode(Row row)
    {
        return row.Kind!=null&&Prefixes.TryGetValue(row.Kind,out var prefix)&&row.Code!=null&&
            row.Code.StartsWith(prefix,StringComparison.Ordinal)&&row.Code.Length>=7&&
            int.TryParse(row.Code.AsSpan(1),System.Globalization.NumberStyles.None,System.Globalization.CultureInfo.InvariantCulture,out int index)&&
            index is >0 and <=500000&&row.Code==prefix+index.ToString("D6",System.Globalization.CultureInfo.InvariantCulture);
    }
    int PreviousSchema(string marker)
    {
        using var q=db.CreateCommand();
        q.CommandText="SELECT name FROM sqlite_schema WHERE type='table'";
        var names=new HashSet<string>();
        using(var read=q.ExecuteReader())while(read.Read())names.Add(read.GetString(0));
        if(!names.IsSupersetOf(["meta","processed","imports","item","audit"]))throw BookSafety.Corrupt();
        q.CommandText="SELECT instance,format FROM meta WHERE id=1";
        using var meta=q.ExecuteReader();
        if(!meta.Read()||!Util.IsId(meta.GetString(0)))throw BookSafety.Corrupt();
        var format=meta.GetInt64(1);
        if(format is <1 or >CurrentFormat)throw new DeskError("다른 버전의 장부입니다. 최신 해주로 열어 주세요. 원본은 지우지 마세요.");
        if((format>=5)!=names.Contains("book_check"))throw BookSafety.Corrupt();
        if(format>=2&&!names.IsSupersetOf(["bridge","local_counter","counter_proof"])||
            format>=3&&(!names.Contains("restored_counter")||!File.Exists(marker)))throw BookSafety.Corrupt();
        if(File.Exists(marker)&&(new FileInfo(marker).Length!=32||File.ReadAllText(marker)!=meta.GetString(0)))
            throw BookSafety.Corrupt();
        return (int)format;
    }
    void ValidateActiveStore()
    {
        // Read one change at a time, even on a 32-bit desk with years of history.
        using var q=db.CreateCommand();
        q.CommandText="SELECT rev,data FROM audit ORDER BY rev DESC";
        long next=version;
        var latest=new HashSet<string>();
        using(var read=q.ExecuteReader()){
            while(read.Read()){
                var a=JsonSerializer.Deserialize<Change>(read.GetString(1),Util.Json);
                if(a==null||next<=0||read.GetInt64(0)!=next||a.Rev!=next||a.Id==null||
                    !rows.TryGetValue(a.Id,out var row)||a.Code!=row.Code||a.Kind!=row.Kind||
                    latest.Add(a.Id)&&row.Rev!=a.Rev)throw BookSafety.Corrupt();
                next--;
            }
        }
        if(next!=0||latest.Count!=rows.Count||rows.Count>500000||
            rows.Values.Select(r=>r.Code).Distinct().Count()!=rows.Count)throw BookSafety.Corrupt();
        var bundle=new Bundle(3,Util.Stamp(),instance,version,rows.Values.ToArray(),[],bridge,null,ReadOperations());
        VerifyContents(bundle,true);
        CheckOperations(bundle);
        VerifyChecksum();
    }
    void FinishUpgrade(string path,string mode,bool existing,int previous)
    {
        if(!existing)BookSafety.CreateMarker(Path.Combine(Folder,"mode"),mode);
        OpenPosition(previous);
        if(previous==CurrentFormat)return;
        if(existing&&!Empty)Checkpoint("upgrade");
        if(!File.Exists(path))BookSafety.CreateMarker(path,instance);
        using var tx=db.BeginTransaction();
        if(previous<5)InitializeChecksum(tx);
        MarkCurrent(tx);
        tx.Commit();
        hasChecksum=true;
    }
}
