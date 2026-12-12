using System.Globalization;
using Microsoft.Data.Sqlite;

namespace KeumkangDesk;

// An operation ID is internal, never an invitation, authentication token or desk enrolment.
// Include it in the encrypted book so a restore cannot charge a completed operation again.
internal sealed record SavedOperation(string Nonce,string Id,CounterEvidence? Counter=null);
internal sealed record CounterEvidence(string? Payment,string At,long Received,string? Origin=null);

internal sealed partial class Store
{
    SavedOperation[] ReadOperations()
    {
        var operations=new List<SavedOperation>();
        using var q=db.CreateCommand();
        q.CommandText="""
            SELECT p.nonce,p.ref,c.ref,c.payment,c.stamp,c.paid,o.origin
            FROM processed p LEFT JOIN counter_proof c ON p.nonce=c.nonce
            LEFT JOIN restored_counter o ON c.nonce=o.nonce
            UNION ALL
            SELECT c.nonce,NULL,c.ref,c.payment,c.stamp,c.paid,NULL FROM counter_proof c
            WHERE NOT EXISTS(SELECT 1 FROM processed p WHERE p.nonce=c.nonce)
            """;
        using var result=q.ExecuteReader();
        while(result.Read()){
            if(result.IsDBNull(1)||!result.IsDBNull(2)&&result.GetString(1)!=result.GetString(2))
                throw new DeskError("저장 확인 번호와 원장이 다릅니다. 주 PC에서 기존 백업을 보존하고 확인하세요.");
            var evidence=result.IsDBNull(2)?null:new CounterEvidence(
                result.IsDBNull(3)?null:result.GetString(3),result.GetString(4),result.GetInt64(5),
                result.IsDBNull(6)?null:result.GetString(6));
            operations.Add(new(result.GetString(0),result.GetString(1),evidence));
        }
        return operations.ToArray();
    }

    static void CheckOperations(Bundle b)
    {
        var error=new DeskError("백업의 저장 확인 번호 또는 입금 근거를 확인할 수 없습니다. 다른 사본과 대조하세요.");
        if(b.Format<3){
            if(b.Operations!=null)throw error;
            return;
        }
        if(!Util.IsId(b.Instance)||b.Operations==null||b.Operations.LongLength>b.Version)throw error;
        if(b.Operations.Length==0)return;
        var byId=b.Rows.ToDictionary(x=>x.Id);
        var seen=new HashSet<string>(StringComparer.Ordinal);
        var references=new HashSet<string>(StringComparer.Ordinal);
        var payments=new HashSet<string>(StringComparer.Ordinal);
        foreach(var saved in b.Operations){
            if(saved==null||!Util.IsId(saved.Nonce)||!seen.Add(saved.Nonce)||
                !Util.IsId(saved.Id)||!byId.TryGetValue(saved.Id,out var row))throw error;
            if(saved.Counter is not {} receipt)continue;
            if(receipt.Origin!=null&&!Util.IsId(receipt.Origin)||!references.Add(saved.Id)||row.Kind is not ("request" or "ledger")||
                receipt.At!=row.Created||!DateTime.TryParseExact(receipt.At,"yyyy-MM-dd HH:mm:ss",
                    CultureInfo.InvariantCulture,DateTimeStyles.None,out _))throw error;
            if(receipt.Payment==null){
                if(receipt.Received!=0||row.Kind!="request")throw error;
                continue;
            }
            if(!payments.Add(receipt.Payment)||!byId.TryGetValue(receipt.Payment,out var payment)||
                payment.Kind!="ledger"||payment.Flow!="in"||payment.Created!=receipt.At||
                receipt.Received<=0||payment.Amount!=receipt.Received||
                (row.Kind=="ledger"?payment.Id!=row.Id:payment.RequestId!=row.Id))throw error;
        }
    }

    void RestoreOperations(SqliteTransaction tx,SavedOperation[]? operations,string source)
    {
        if(operations is not {Length:>0})return;
        using var op=db.CreateCommand();op.Transaction=tx;
        op.CommandText="INSERT INTO processed(nonce,ref) VALUES($key,$id)";
        op.Parameters.Add("$key",SqliteType.Text);op.Parameters.Add("$id",SqliteType.Text);
        using var proof=db.CreateCommand();proof.Transaction=tx;
        proof.CommandText="INSERT INTO counter_proof(nonce,ref,payment,stamp,paid) VALUES($key,$id,$payment,$at,$paid)";
        foreach(var key in new[]{"$key","$id","$payment","$at"})proof.Parameters.Add(key,SqliteType.Text);
        proof.Parameters.Add("$paid",SqliteType.Integer);
        using var origin=db.CreateCommand();origin.Transaction=tx;
        origin.CommandText="INSERT INTO restored_counter(tag,nonce,origin) VALUES($tag,$key,$source)";
        foreach(var key in new[]{"$tag","$key","$source"})origin.Parameters.Add(key,SqliteType.Text);
        foreach(var saved in operations){
            op.Parameters["$key"].Value=saved.Nonce;op.Parameters["$id"].Value=saved.Id;
            op.ExecuteNonQuery();
            if(saved.Counter is not {} record)continue;
            proof.Parameters["$key"].Value=saved.Nonce;proof.Parameters["$id"].Value=saved.Id;
            proof.Parameters["$payment"].Value=(object?)record.Payment??DBNull.Value;
            proof.Parameters["$at"].Value=record.At;proof.Parameters["$paid"].Value=record.Received;
            proof.ExecuteNonQuery();
            // Keep the original reference through subsequent transfers. A new book
            // still receives a fresh instance and requires new desk invitations.
            string book=record.Origin??source;
            origin.Parameters["$key"].Value=saved.Nonce;origin.Parameters["$source"].Value=book;
            origin.Parameters["$tag"].Value=Util.Dig("haeju-counter-v1|"+book+"|"+saved.Nonce);
            origin.ExecuteNonQuery();
        }
    }
}
