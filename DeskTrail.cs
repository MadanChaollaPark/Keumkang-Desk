using Microsoft.Data.Sqlite;

namespace KeumkangDesk;

// A local comparison aid for a desk that operated while its primary was
// taking backups. No pending input, personal data, amount or enrolment token.
// The portable book deliberately contains no trace of this workstation's list.
internal sealed record TrailDay(string? Day);
internal sealed record TrailMatch(string[]? Tags);
internal sealed record TrailEntry(string Tag,string At,string? Code,string Book);

internal sealed partial class Store
{
    static string ProofTag(string book,string nonce)=>Util.Dig("haeju-counter-v1|"+book+"|"+nonce);
    static string ShortBook(string id)=>id[..4].ToUpperInvariant()+"-"+id[4..8].ToUpperInvariant();
    static string? ReceiptNumber(string? code){
        if(string.IsNullOrEmpty(code))return null;
        if(code.Length!=7||code[0] is not ('A' or 'R')||code[1..].Any(c=>!char.IsAsciiDigit(c)))
            throw new DeskError("처리 번호를 확인하세요.");
        return code;
    }
    void RememberProof(SqliteTransaction tx,CounterMarker marker,string? code)
    {
        using var c=db.CreateCommand();c.Transaction=tx;
        c.CommandText="""
            INSERT OR IGNORE INTO local_confirmed(tag,stamp,code,book) VALUES($tag,$stamp,$code,$book);
            DELETE FROM local_confirmed WHERE rowid <= (SELECT max(rowid) FROM local_confirmed)-5000;
            """;
        c.Parameters.AddWithValue("$tag",ProofTag(marker.Book,marker.Nonce));
        c.Parameters.AddWithValue("$stamp",marker.At);
        c.Parameters.AddWithValue("$code",(object?)ReceiptNumber(code)??DBNull.Value);
        c.Parameters.AddWithValue("$book",ShortBook(marker.Book));
        c.ExecuteNonQuery();
    }
    internal object DeskReceipts(TrailDay request)
    {
        lock(gate){
            string day=request.Day??Util.Today;
            if(!Util.Date(day))throw new DeskError("요청한 날짜를 선택하세요.");
            using var c=db.CreateCommand();
            c.CommandText="SELECT tag,stamp,code,book FROM local_confirmed WHERE substr(stamp,1,10)=$day ORDER BY rowid";
            c.Parameters.AddWithValue("$day",day);
            var entries=new List<TrailEntry>();
            using(var read=c.ExecuteReader()){
                while(read.Read())entries.Add(new TrailEntry(read.GetString(0),read.GetString(1),
                    read.IsDBNull(2)?null:read.GetString(2),read.GetString(3)));
            }
            c.CommandText="SELECT count(*) FROM local_confirmed";
            bool limited=Convert.ToInt64(c.ExecuteScalar())>=5000;
            return new {day,entries,limited,pending=LastCounter()?.Pending==true};
        }
    }

    // The authoritative proof table is append-only. Build its derived index
    // only for an explicit check, and include appended rows on subsequent checks.
    Dictionary<string,string>? trailIndex;
    long trailPosition;
    void IndexProofs()
    {
        trailIndex??=new(StringComparer.Ordinal);
        using var q=db.CreateCommand();
        q.CommandText="""
            SELECT c.rowid,c.nonce,r.tag FROM counter_proof c LEFT JOIN restored_counter r
            ON c.nonce=r.nonce WHERE c.rowid>$start ORDER BY c.rowid
            """;
        q.Parameters.AddWithValue("$start",trailPosition);
        using var read=q.ExecuteReader();
        while(read.Read()){
            string nonce=read.GetString(1);
            string tag=read.IsDBNull(2)?ProofTag(instance,nonce):read.GetString(2);
            trailIndex[tag]=nonce;
            trailPosition=read.GetInt64(0);
        }
    }
    internal object CompareReceipts(TrailMatch request)
    {
        var tags=request.Tags;
        if(tags is not {Length:>0 and <=250}||tags.Any(x=>x is not {Length:64}||x.Any(c=>!char.IsAsciiHexDigitUpper(c)))||
            tags.Distinct(StringComparer.Ordinal).Count()!=tags.Length)
            throw new DeskError("대조할 저장 확인 번호를 다시 선택하세요.");
        lock(gate){
            IndexProofs();
            var results=new List<object>();
            foreach(string tag in tags){
                results.Add(trailIndex!.TryGetValue(tag,out string? key)?LookupCounter(key,null):new {found=false});
            }
            return new {instance,version,results};
        }
    }
}
