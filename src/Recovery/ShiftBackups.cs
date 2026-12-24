using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace KeumkangDesk;

internal sealed record RepeatCommand(string Op,string? Id=null);

internal sealed partial class PortableCopy
{
    // Only this process knows the destination and the DPAPI-wrapped password.
    // No retained settings, startup task, database path or shared client option.
    // All state changes run under the primary's management gate.
    sealed record Plan(string Id,string Folder,byte[] Secret,int Minutes,DateTime Until,DateTime Due,CopyReceipt Last,string Checked);
    volatile Plan? shift;
    volatile string? warning;
    static readonly byte[] Entropy="Haeju/shift-backup/1"u8.ToArray();
    static string Time(DateTime utc)=>utc.AddHours(9).ToString("yyyy-MM-dd HH:mm:ss",CultureInfo.InvariantCulture);
    internal object? Status()
    {
        var plan=shift;
        if(plan==null)return warning==null?null:new{active=false,warning};
        return new {active=true,plan.Id,plan.Minutes,until=Time(plan.Until),
            next=plan.Due<plan.Until?Time(plan.Due):null,last=plan.Last.Checked,plan.Checked,
            plan.Last.OtherDriveLetter,current=store.SameRevision(plan.Last)};
    }
    void End(string? message=null)
    {
        var old=shift;shift=null;warning=message;
        if(old!=null)CryptographicOperations.ZeroMemory(old.Secret);
    }
    void Start(string folder,CopyReceipt first,string password,int minutes,bool logged)
    {
        End();
        if(!logged){warning="첫 백업을 확인했지만 저장 확인 기록을 남기지 못해 반복 백업을 시작하지 않았습니다.";return;}
        var plain=Encoding.UTF8.GetBytes(password);
        try{
            var wrapped=ProtectedData.Protect(plain,Entropy,DataProtectionScope.CurrentUser);
            DateTime now=DateTime.UtcNow;
            shift=new Plan(Util.Id(),folder,wrapped,minutes,now.AddHours(12),now.AddMinutes(minutes),first,Util.Stamp());
        }catch{warning="첫 백업은 확인했습니다. 반복 백업을 시작하지 못했습니다. 업무 중에 직접 백업하세요.";}
        finally{CryptographicOperations.ZeroMemory(plain);}
    }
    internal void CheckRequest(PortableRequest input)
    {
        if(input.Every==0&&!input.ConfirmRepeat)return;
        if(!input.ConfirmRepeat||input.Every is not (5 or 15 or 30 or 60))
            throw new DeskError("반복 백업 시간과 보관 장소를 확인하세요.");
        if(shift!=null)throw new DeskError("이미 반복 백업 중입니다. 다른 곳에 반복 저장하려면 기존 반복 백업을 먼저 종료하세요.",409);
    }
    internal object Change(RepeatCommand request,CancellationToken cancel)
    {
        if(request.Op is not ("now" or "stop"))throw new DeskError("백업 작업을 선택하세요.");
        if(shift is not {} plan||plan.Id!=request.Id)
            throw new DeskError("반복 백업 상태가 바뀌었습니다. 자료 관리에서 다시 확인하세요.",409);
        if(request.Op=="stop")End();else RunOnce(plan,cancel);
        return new {repeat=Status()};
    }
    internal void OnPaired()
    {
        if(shift!=null)End("다른 주 PC에 연결하여 이 PC의 반복 백업을 종료했습니다. 전체 백업은 주 PC에서 진행하세요.");
    }
    void RunOnce(Plan plan,CancellationToken cancel)
    {
        if(DateTime.UtcNow>=plan.Until){End("반복 백업 12시간이 끝났습니다. 마감 전에 마지막 백업을 확인하세요.");return;}
        try{
            cancel.ThrowIfCancellationRequested();
            if(!FolderPicker.PlainLocal(plan.Folder))throw new IOException();
            var anchor=Path.Combine(plan.Folder,plan.Last.File);
            BookSafety.Plain(anchor);
            // A reused drive letter must not redirect even an encrypted copy.
            // Require the last verified file, byte for byte, and keep its handle
            // open until the new file has passed read-back.
            using var previous=File.OpenRead(anchor);
            if(previous.Length!=plan.Last.Bytes||!Util.Eq(Convert.ToHexString(SHA256.HashData(previous)),plan.Last.Fingerprint))
                throw new InvalidDataException();
            var receipt=plan.Last;
            if(!store.SameRevision(receipt)){
                var info=new DriveInfo(plan.Folder[..3]);
                var secret=ProtectedData.Unprotect(plan.Secret,Entropy,DataProtectionScope.CurrentUser);
                try{
                    var password=Encoding.UTF8.GetString(secret);
                    var bytes=store.Backup(password);
                    try{
                        // Keep room for ongoing work, especially on the same disk.
                        if(info.AvailableFreeSpace<bytes.LongLength+268435456L)throw new IOException();
                        cancel.ThrowIfCancellationRequested();
                        receipt=WriteAndRead(plan.Folder,info,bytes,password,cancel);
                    }finally{CryptographicOperations.ZeroMemory(bytes);}
                }finally{CryptographicOperations.ZeroMemory(secret);}
                if(!store.RecordCopy(receipt)){
                    End("새 백업은 확인했습니다. 확인 시각을 기록하지 못해 반복 백업을 종료했습니다. 백업 폴더를 확인하세요.");
                    return;
                }
            }
            shift=plan with {Last=receipt,Due=DateTime.UtcNow.AddMinutes(plan.Minutes),Checked=Util.Stamp()};
        }catch(OperationCanceledException) when(cancel.IsCancellationRequested){throw;}
        catch{
            End("반복 백업을 멈췄습니다. 드라이브 연결과 여유 공간, 지난 백업 파일과 장부 상태를 확인한 뒤 폴더에 다시 저장하세요.");
        }
    }
    internal async Task Run(SemaphoreSlim manage,Func<bool> primary,CancellationToken cancel)
    {
        using var timer=new PeriodicTimer(TimeSpan.FromSeconds(10));
        try{
            while(await timer.WaitForNextTickAsync(cancel)){
                if(shift==null||!await manage.WaitAsync(0,cancel))continue;
                try{
                    if(shift is not {} plan)continue;
                    if(!primary()){OnPaired();continue;}
                    if(DateTime.UtcNow>=plan.Due||DateTime.UtcNow>=plan.Until)RunOnce(plan,cancel);
                }finally{manage.Release();}
            }
        }catch(OperationCanceledException) when(cancel.IsCancellationRequested){}
        finally{End();}
    }
}
