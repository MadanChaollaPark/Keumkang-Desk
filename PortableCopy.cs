using System.Security.Cryptography;
using System.Text.Json;

namespace KeumkangDesk;

internal sealed record PortableRequest(string Password,int Every=0,bool ConfirmRepeat=false);
internal sealed record CopyReceipt(string Instance,string File,string Fingerprint,string At,string Checked,long Version,
    int Rows,long Bytes,bool OtherDriveLetter,bool Removable);

// The browser may ask Windows to display a chooser. Only the chooser determines
// the destination. No absolute path, account, record data or password in status.
internal sealed partial class PortableCopy(Store store,bool quiet)
{
    int busy;
    internal async Task<object> Save(PortableRequest request,SemaphoreSlim manage,Action recheck,CancellationToken cancel)
    {
        if(Interlocked.Exchange(ref busy,1)!=0)throw new DeskError("이미 폴더를 선택하거나 사본을 확인 중입니다.",409);
        try{
            var password=request.Password;
            CheckRequest(request);
            if(string.IsNullOrWhiteSpace(password)||password.Length is <8 or >200)
                throw new DeskError("백업 비밀번호는 8자 이상 200자 이내로 입력해 주세요.");
            if(store.Empty)throw new DeskError("아직 저장할 자료가 없습니다.");
            var folder=quiet?Path.Combine(store.Folder,"backup-destination"):
                await FolderPicker.Choose("해주 백업 파일을 보관할 외장 드라이브의 폴더를 선택하세요.",true);
            if(folder==null||quiet&&!Directory.Exists(folder))return new {cancelled=true};
            cancel.ThrowIfCancellationRequested();
            if(!FolderPicker.PlainLocal(folder))throw new DeskError("이 PC에 연결한 드라이브의 실제 폴더를 선택하세요. 네트워크 폴더에는 직접 저장하지 않습니다.");
            string local=Path.TrimEndingDirectorySeparator(Path.GetFullPath(store.Folder));
            string destination=Path.TrimEndingDirectorySeparator(Path.GetFullPath(folder));
            if(!quiet&&(destination.Equals(local,StringComparison.OrdinalIgnoreCase)||
                destination.StartsWith(local+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)))
                throw new DeskError("해주 자료 폴더 바깥의 별도 위치를 선택하세요.");
            await manage.WaitAsync(cancel);
            try{
                recheck();CheckRequest(request);
                var info=new DriveInfo(destination[..3]);
                var bytes=store.Backup(password);
                try{
                    cancel.ThrowIfCancellationRequested();
                    if(info.AvailableFreeSpace<bytes.LongLength)throw new DeskError("선택한 드라이브의 공간이 부족합니다. 다른 드라이브에 백업하세요.");
                    var receipt=WriteAndRead(destination,info,bytes,password,cancel);
                    bool saved=store.RecordCopy(receipt);
                    if(request.ConfirmRepeat)Start(destination,receipt,password,request.Every,saved);
                    else if(shift==null&&saved)warning=null;
                    return new {receipt,logged=saved,current=store.SameRevision(receipt),repeat=Status()};
                }finally{CryptographicOperations.ZeroMemory(bytes);}
            }finally{manage.Release();}
        }catch(DeskError){throw;}
        catch(OperationCanceledException){throw;}
        catch{throw new DeskError("백업을 저장하거나 다시 확인하지 못했습니다. 드라이브 연결, 공간과 쓰기 권한을 확인하세요. 기존 백업은 지우지 마세요.");}
        finally{Interlocked.Exchange(ref busy,0);}
    }
    CopyReceipt WriteAndRead(string folder,DriveInfo info,byte[] data,string password,CancellationToken cancel)
    {
        var id=Util.Id();
        var name=$"Haeju-{Util.Now:yyyyMMdd-HHmmss}-{id[..8]}.kdb";
        string path=Path.Combine(folder,name),pending=Path.Combine(folder,".Haeju-"+id+".tmp");
        var expected=SHA256.HashData(data);
        bool owned=false;
        try{
            using(var stream=new FileStream(pending,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                owned=true;stream.Write(data);stream.Flush(true);
            }
            cancel.ThrowIfCancellationRequested();
            BookSafety.Plain(pending);
            CryptographicOperations.ZeroMemory(data);
            using(var stream=File.OpenRead(pending)){
                if(stream.Length!=data.Length)throw new InvalidDataException();
                stream.ReadExactly(data);
            }
            if(!CryptographicOperations.FixedTimeEquals(expected,SHA256.HashData(data)))throw new InvalidDataException();
            var snapshot=Vault.Read(data,password);
            Store.CheckBundle(snapshot);
            if(snapshot.Instance!=store.Instance)throw new InvalidDataException();
            var receipt=new CopyReceipt(store.Instance,name,Convert.ToHexString(expected),snapshot.At,Util.Stamp(),snapshot.Version,
                snapshot.Rows.Length,data.Length,!string.Equals(Path.GetPathRoot(folder),Path.GetPathRoot(store.Folder),StringComparison.OrdinalIgnoreCase),
                info.DriveType==DriveType.Removable);
            cancel.ThrowIfCancellationRequested();
            File.Move(pending,path,false);
            owned=false;
            using var final=File.OpenRead(path);
            if(!CryptographicOperations.FixedTimeEquals(expected,SHA256.HashData(final)))throw new InvalidDataException();
            return receipt;
        }finally{
            if(owned)try{File.Delete(pending);}catch(IOException){}catch(UnauthorizedAccessException){}
        }
    }
}

internal sealed partial class Store
{
    static readonly byte[] ProofLabel="Haeju/portable-check/1"u8.ToArray();
    string ProofFile=>Path.Combine(Folder,"portable-check.dat");
    internal bool SameRevision(CopyReceipt proof)
    {
        lock(gate)return proof.Instance==instance&&proof.Version==version&&proof.Rows==rows.Count;
    }
    internal bool RecordCopy(CopyReceipt proof)
    {
        try{
            var tmp=ProofFile+"."+Util.Id()+".tmp";
            var bytes=ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(proof,Util.Json),ProofLabel,DataProtectionScope.CurrentUser);
            using(var file=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                file.Write(bytes);file.Flush(true);
            }
            File.Move(tmp,ProofFile,true);
            return true;
        }catch{return false;}
    }
    internal object CopyProof()
    {
        try{
            BookSafety.Plain(ProofFile);
            if(!File.Exists(ProofFile))return new {checkedCopy=false};
            if(new FileInfo(ProofFile).Length>8192)throw new InvalidDataException();
            var bytes=ProtectedData.Unprotect(File.ReadAllBytes(ProofFile),ProofLabel,DataProtectionScope.CurrentUser);
            var receipt=JsonSerializer.Deserialize<CopyReceipt>(bytes,Util.Json);
            if(receipt==null||receipt.Instance!=instance)throw new InvalidDataException();
            return new {checkedCopy=true,receipt,current=SameRevision(receipt),today=receipt.At.StartsWith(Util.Today,StringComparison.Ordinal)};
        }catch{return new{checkedCopy=false,warning="최근 저장 확인 기록을 읽지 못했습니다. 새 백업을 확인하세요."};}
    }
}
