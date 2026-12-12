using System.Globalization;
using System.Text;
using Microsoft.Data.Sqlite;

namespace KeumkangDesk;

internal sealed partial class Store
{
    // A single old SQLite file (e.g. a copy without its WAL) can be internally
    // consistent. Keep the latest acknowledged revision beside the database.
    // A full directory rollback remains indistinguishable from an old book.
    string PositionPath=>Path.Combine(Folder,"book.last");
    bool positionPending;
    string? PositionWarning=>positionPending?
        "최근 거래는 저장되었습니다. 주 PC의 장부 점검 파일을 갱신하지 못했습니다. 재입력하지 말고 주 PC에서 백업과 업무 전 점검을 실행하세요.":null;
    string PositionText(long current)
    {
        string key=instance+"|"+current.ToString(CultureInfo.InvariantCulture);
        return key+"|"+Util.Dig("haeju-position-v1|"+key);
    }
    long Position()
    {
        BookSafety.Plain(PositionPath);
        var file=new FileInfo(PositionPath);
        if(!file.Exists||file.Length is <99 or >120)throw BookSafety.Corrupt();
        string raw=File.ReadAllText(PositionPath,Encoding.ASCII);
        var parts=raw.Split('|');
        if(parts.Length!=3||!long.TryParse(parts[1],NumberStyles.None,CultureInfo.InvariantCulture,out long prior)||
            prior<0||raw!=PositionText(prior)||prior>version)throw BookSafety.Corrupt();
        return prior;
    }
    string PreparePosition(long current)
    {
        string tmp=PositionPath+"."+Util.Id()+".tmp";
        var stream=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None);
        try{
            using(stream){
                stream.Write(Encoding.ASCII.GetBytes(PositionText(current)));stream.Flush(true);
            }
            return tmp;
        }catch{try{File.Delete(tmp);}catch{}throw;}
    }
    void OpenPosition(int previous)
    {
        if(previous>=6||File.Exists(PositionPath)){
            if(Position()==version){positionPending=false;return;}
        }
        // A crash after SQLite committed but before the marker was renamed may
        // leave the marker behind. The database has passed the transaction and
        // content checks at this point. Never lower the marker to an older DB.
        var pending=PreparePosition(version);
        try{File.Move(pending,PositionPath,true);}
        catch{try{File.Delete(pending);}catch{}throw;}
        positionPending=false;
    }
    void CheckPosition()
    {
        if(positionPending){
            try{OpenPosition(CurrentFormat);}
            catch(Exception e) when(e is IOException or UnauthorizedAccessException){
                throw new DeskError("주 PC에서 장부 점검 파일을 잠근 프로그램을 닫은 뒤 업무 전 점검을 다시 실행하세요.",409);
            }
        }
        if(Position()!=version)throw BookSafety.Corrupt();
    }
    void CommitWithPosition(SqliteTransaction tx,long next)
    {
        string? staged=null;
        try{
            CheckPosition();
            if(next<version)throw BookSafety.Corrupt();
            if(next>version){
                if((File.GetAttributes(PositionPath)&FileAttributes.ReadOnly)!=0)throw new IOException();
                staged=PreparePosition(next);
            }
        }catch(Exception e) when(e is IOException or UnauthorizedAccessException or DeskError){
            throw new DeskError("주 PC의 장부 점검 파일을 확인할 수 없어 저장하지 않았습니다. 주 PC에서 백업과 업무 전 점검을 실행하세요.",409);
        }
        try{
            tx.Commit();
            if(staged!=null){
                // An interrupted rename after COMMIT is a saved payment, never
                // a failed payment. Warn all desks and retry before a new write.
                try{File.Move(staged,PositionPath,true);staged=null;}
                catch(Exception e) when(e is IOException or UnauthorizedAccessException){positionPending=true;}
            }
        }finally{
            if(staged!=null)try{File.Delete(staged);}catch{}
        }
    }
}
