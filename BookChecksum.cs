using Microsoft.Data.Sqlite;
using System.Buffers;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace KeumkangDesk;

// SQLite quick_check validates pages and indexes, but a valid-looking amount,
// name or request identifier may still be different from the value we wrote.
// XOR independent, table-tagged SHA-256 digests so we can replace a single
// entry without reading half a million rows on every payment. Each hashed
// record includes its unique key. This checks accidental changes, not hostile
// edits to the database and the checksum together or a full profile rollback.
internal sealed class BookChecksum
{
    internal byte[] Value {get;}
    public BookChecksum(byte[]? from=null)=>Value=from??new byte[32];
    public void Toggle(char kind,string text)
    {
        int size=checked(1+Encoding.UTF8.GetByteCount(text));
        byte[]? rented=null;
        Span<byte> buffer=size<=1024?stackalloc byte[size]:(rented=ArrayPool<byte>.Shared.Rent(size)).AsSpan(0,size);
        try{
            buffer[0]=checked((byte)kind);
            Encoding.UTF8.GetBytes(text,buffer[1..]);
            Span<byte> hash=stackalloc byte[32];
            SHA256.HashData(buffer,hash);
            for(int i=0;i<hash.Length;i++)Value[i]^=hash[i];
        }finally{
            CryptographicOperations.ZeroMemory(buffer);
            if(rented!=null)ArrayPool<byte>.Shared.Return(rented);
        }
    }
    public void Processed(string nonce,string id,string? fingerprint)=>
        Toggle('P',nonce+"|"+id+"|"+(fingerprint??"-"));
    public void Counter(string nonce,string id,string? payment,string stamp,long paid)=>
        Toggle('C',nonce+"|"+id+"|"+(payment??"-")+"|"+stamp+"|"+paid.ToString(CultureInfo.InvariantCulture));
}

internal sealed partial class Store
{
    bool hasChecksum;
    BookChecksum LoadChecksum(SqliteTransaction? tx=null)
    {
        using var read=db.CreateCommand();read.Transaction=tx;
        read.CommandText="SELECT value FROM book_check WHERE id=1 AND revision=$rev";
        read.Parameters.AddWithValue("$rev",version);
        return read.ExecuteScalar() is byte[] {Length:32} value?new BookChecksum(value):throw BookSafety.Corrupt();
    }
    void WriteChecksum(SqliteTransaction tx,BookChecksum result,long rev)
    {
        using var write=db.CreateCommand();write.Transaction=tx;
        write.CommandText="INSERT OR REPLACE INTO book_check VALUES(1,$rev,$value)";
        write.Parameters.AddWithValue("$rev",rev);
        write.Parameters.AddWithValue("$value",result.Value);
        if(write.ExecuteNonQuery()!=1)throw BookSafety.Corrupt();
    }
    BookChecksum ScanChecksum(SqliteTransaction? tx=null)
    {
        var check=new BookChecksum();
        check.Toggle('K',instance);
        using var q=db.CreateCommand();q.Transaction=tx;
        void Scan(string sql,Action<SqliteDataReader> row){
            q.CommandText=sql;
            using var read=q.ExecuteReader();
            while(read.Read())row(read);
        }
        // Hash the persisted bytes as text. A future change to serialization
        // order or null handling must not invalidate an existing book.
        Scan("SELECT body FROM item",r=>check.Toggle('I',r.GetString(0)));
        Scan("SELECT data FROM audit",r=>check.Toggle('A',r.GetString(0)));
        Scan("SELECT body FROM bridge",r=>check.Toggle('B',r.GetString(0)));
        Scan("SELECT digest FROM imports",r=>check.Toggle('F',r.GetString(0)));
        Scan("SELECT nonce,ref,fingerprint FROM processed",r=>
            check.Processed(r.GetString(0),r.GetString(1),r.IsDBNull(2)?null:r.GetString(2)));
        Scan("SELECT nonce,ref,payment,stamp,paid FROM counter_proof",r=>
            check.Counter(r.GetString(0),r.GetString(1),r.IsDBNull(2)?null:r.GetString(2),r.GetString(3),r.GetInt64(4)));
        Scan("SELECT tag,nonce,origin FROM restored_counter",r=>
            check.Toggle('R',r.GetString(0)+"|"+r.GetString(1)+"|"+r.GetString(2)));
        return check;
    }
    void VerifyChecksum()
    {
        if(hasChecksum&&!CryptographicOperations.FixedTimeEquals(LoadChecksum().Value,ScanChecksum().Value))
            throw BookSafety.Corrupt();
    }
    void InitializeChecksum(SqliteTransaction tx)
    {
        using var init=db.CreateCommand();init.Transaction=tx;
        init.CommandText="CREATE TABLE book_check(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL,value BLOB NOT NULL CHECK(length(value)=32))";
        init.ExecuteNonQuery();
        WriteChecksum(tx,ScanChecksum(tx),version);
    }
}
