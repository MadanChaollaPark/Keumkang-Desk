using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace KeumkangDesk;

internal sealed partial class Store
{
    static readonly byte[] Label="HAEJUCP1"u8.ToArray();
    static readonly Regex ValidCopy=new(@"^\d{8}-\d{6}-(bridge|auto|day|manual|import|upgrade)-[0-9a-f]{8}\.hsafe$",RegexOptions.CultureInvariant);
    string Copies=>Path.Combine(Folder,"safety");
    Bundle Snapshot()
    {
        VerifyChecksum();
        var digests=new List<string>();
        using var q=db.CreateCommand();q.CommandText="SELECT digest FROM imports";
        using(var reader=q.ExecuteReader())while(reader.Read())digests.Add(reader.GetString(0));
        return new Bundle(3,Util.Stamp(),instance,version,rows.Values.ToArray(),History(-1),bridge,digests.ToArray(),ReadOperations());
    }
    internal object CopiesList()
    {
        lock(gate)return ListCopies(Copies);
    }
    internal static object ListCopies(string folder)
    {
        if(!Directory.Exists(folder))return Array.Empty<object>();
        var root=new DirectoryInfo(folder);
        if(root.Attributes.HasFlag(FileAttributes.ReparsePoint))throw BookSafety.Corrupt();
        return root.EnumerateFiles("*.hsafe").Where(x=>ValidCopy.IsMatch(x.Name)&&!x.Attributes.HasFlag(FileAttributes.ReparsePoint))
            .OrderByDescending(x=>x.Name,StringComparer.Ordinal).Take(100).Select(x=>new {name=x.Name,bytes=x.Length}).ToArray();
    }
    internal string Checkpoint(string type,bool once=false)
    {
        lock(gate){
            try{
                Directory.CreateDirectory(Copies);
                if(File.GetAttributes(Copies).HasFlag(FileAttributes.ReparsePoint))throw new DeskError("복구 사본을 저장할 폴더를 확인하세요.");
                var now=Util.Now;
                if(once){
                    foreach(var prior in Directory.EnumerateFiles(Copies,$"{now:yyyyMMdd}-*-{type}-*.hsafe")){
                        if(!ValidCopy.IsMatch(Path.GetFileName(prior)))continue;
                        try{if(OpenCheckpoint(prior).Instance==instance)return Path.GetFileName(prior);}catch(DeskError){}
                    }
                }
                var name=$"{now:yyyyMMdd-HHmmss}-{type}-{Util.Id()[..8]}.hsafe";
                if(!ValidCopy.IsMatch(name))throw new DeskError("복구 사본 이름을 확인하세요.");
                var path=Path.Combine(Copies,name);
                var tmp=path+".tmp";
                var secret=Util.Secret();
                var wrapped=ProtectedData.Protect(Encoding.ASCII.GetBytes(secret),Label,DataProtectionScope.CurrentUser);
                var payload=Vault.Pack(Snapshot(),secret);
                using(var stream=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                    stream.Write(Label);stream.Write(BitConverter.GetBytes(wrapped.Length));stream.Write(wrapped);stream.Write(payload);stream.Flush(true);
                }
                var verify=OpenCheckpoint(tmp);
                if(verify.Instance!=instance||verify.Version!=version||verify.Rows.Length!=rows.Count)throw new DeskError("복구 사본 검증에 실패했습니다.");
                CheckBundle(verify);
                File.Move(tmp,path);
                return name;
            }catch(DeskError){throw;}
            catch{throw new DeskError("복구 사본 저장에 실패했습니다. 저장 공간과 Windows 사용자 권한을 확인하세요.");}
        }
    }
    static Bundle OpenCheckpoint(string path)
    {
        try{
            var f=new FileInfo(path);
            if(!f.Exists||f.Attributes.HasFlag(FileAttributes.ReparsePoint)||f.Length is <80 or >536870912)throw new IOException();
            using var stream=File.OpenRead(path);
            var head=new byte[12];stream.ReadExactly(head);
            int count=BitConverter.ToInt32(head,8);
            if(!head.AsSpan(0,8).SequenceEqual(Label)||count is <1 or >65536||count>stream.Length-64)throw new IOException();
            var wrapped=new byte[count];stream.ReadExactly(wrapped);
            var secret=ProtectedData.Unprotect(wrapped,Label,DataProtectionScope.CurrentUser);
            try{
                byte[] payload=new byte[stream.Length-stream.Position];stream.ReadExactly(payload);
                return Vault.Read(payload,Encoding.ASCII.GetString(secret));
            }finally{CryptographicOperations.ZeroMemory(secret);}
        }catch{throw new DeskError("복구 사본을 열지 못했습니다. 사본을 저장한 Windows 계정에서 확인하세요.");}
    }
    internal byte[] ExportCheckpoint(string? name,string? password)
    {
        if(name is null||!ValidCopy.IsMatch(name)||name!=Path.GetFileName(name)||string.IsNullOrEmpty(password))
            throw new DeskError("복구 사본과 백업 비밀번호를 확인하세요.");
        var copy=OpenCheckpoint(Path.Combine(Copies,name));
        if(copy.Instance!=instance)throw new DeskError("다른 장부의 복구 사본입니다.");
        CheckBundle(copy);
        return Vault.Pack(copy,password);
    }
}
