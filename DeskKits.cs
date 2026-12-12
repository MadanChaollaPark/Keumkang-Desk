using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace KeumkangDesk;

// The host exports only the running app and a single short-lived invitation
// per folder. Never copy the program directory or any book / profile files.
internal sealed partial class Sharing
{
    internal const string SeatFile="Haeju-Join.kdesk";
    internal object WriteDeskFolders(string parent,NetAction request,string? sourceCode,bool quiet,CancellationToken stop)
    {
        if(request.Op!="folders"||!request.Confirm||!IsHosting||IsClient)
            throw new DeskError("주 PC에서 공유를 켜고 창구 폴더 만들기를 확인하세요.",403);
        if(!FolderPicker.PlainLocal(parent))throw new DeskError("이 PC 또는 외장 드라이브의 개인 폴더를 선택하세요.");
        var source=Environment.ProcessPath??throw new DeskError("해주 실행 파일을 확인할 수 없습니다.");
        if(!Path.GetFileName(source).Equals("Haeju.exe",StringComparison.OrdinalIgnoreCase)||
            !quiet&&File.Exists(Path.ChangeExtension(source,".dll")))
            throw new DeskError("배포용 Haeju.exe로 실행하세요.");
        var batch=PrepareInvitations(request,sourceCode);
        const int overhead=131072;
        var file=new FileInfo(source);
        long needed=checked((file.Length+overhead)*batch.Tickets.Length);
        if(new DriveInfo(Path.GetPathRoot(parent)!).AvailableFreeSpace<needed+16777216)
            throw new DeskError("여유 공간이 부족합니다. 저장 공간을 확보하거나 초대 파일만 만드세요.");
        string name="Haeju-"+Util.Now.ToString("yyyyMMdd-HHmmss",CultureInfo.InvariantCulture)+"-"+Util.Id()[..8];
        string root=Path.Combine(parent,name);
        if(Directory.Exists(root)||File.Exists(root)||root.Length>210)
            throw new DeskError("경로가 짧은 새 폴더에서 다시 시도하세요.");
        try{
            stop.ThrowIfCancellationRequested();
            Directory.CreateDirectory(root);
            if(!FolderPicker.PlainLocal(root))throw new IOException();
            using var binary=File.OpenRead(source);
            var hash=SHA256.HashData(binary);
            for(int i=0;i<batch.Tickets.Length;i++){
                stop.ThrowIfCancellationRequested();
                var ticket=batch.Tickets[i];
                string dir=Path.Combine(root,"Haeju-"+(request.Start+i).ToString("D2",CultureInfo.InvariantCulture));
                Directory.CreateDirectory(dir);
                if(!FolderPicker.PlainLocal(dir))throw new IOException();
                string exe=Path.Combine(dir,"Haeju.exe");
                binary.Position=0;
                using(var output=new FileStream(exe,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                    binary.CopyTo(output);output.Flush(true);
                }
                using(var verify=File.OpenRead(exe)){
                    if(!SHA256.HashData(verify).AsSpan().SequenceEqual(hash))throw new IOException();
                }
                var ticketBytes=JsonSerializer.SerializeToUtf8Bytes(ticket,Util.Json);
                string target=Path.Combine(dir,SeatFile);
                using(var stream=new FileStream(target,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                    stream.Write(ticketBytes);stream.Flush(true);
                }
                BookSafety.Plain(target);
                if(!File.ReadAllBytes(target).AsSpan().SequenceEqual(ticketBytes))throw new IOException();
                using var guide=new StreamWriter(new FileStream(Path.Combine(dir,"00-Start.txt"),FileMode.CreateNew),new UTF8Encoding(true));
                guide.WriteLine($"해주 {ReleaseInfo.Version} ({ReleaseInfo.Arch})　{ticket.Name}");
                guide.WriteLine($"주 PC　{ticket.Address}　　초대 기한　{ticket.Until} (한국 시간)");
                guide.WriteLine("이 창구의 담당자에게만 전달합니다. 다른 PC나 인터넷에 복사하지 마세요.");
                guide.WriteLine("1. 이 폴더에서 Haeju.exe를 엽니다. 창구 이름과 주 PC 주소를 확인합니다.");
                guide.WriteLine("2. 직접 전달받은 폴더임을 확인하고 연결합니다. 빈 장부에 입력하지 마세요.");
                guide.WriteLine("3. 주 PC와 같은 신도와 금액이 보이는지 대조합니다. 연결 뒤 사용한 초대 파일은 폐기합니다.");
                guide.WriteLine("준비 화면이 없으면 PC 연결에서 초대 파일 열기를 누르고 Haeju-Join.kdesk를 선택하세요.");
                guide.WriteLine("SHA-256　"+Convert.ToHexString(hash));
            }
            stop.ThrowIfCancellationRequested();
            // Existing invitations stay usable on cancellation, no space or
            // failed read-back. New invitations become valid only together.
            batch.Activate();
            return new {folder=name,count=batch.Tickets.Length,first=batch.Tickets[0].Name,last=batch.Tickets[^1].Name,
                until=batch.Tickets[0].Until,architecture=ReleaseInfo.Arch,hash=Convert.ToHexString(hash)};
        }catch(DeskError){throw;}
        catch(OperationCanceledException){throw;}
        catch{throw new DeskError("창구 폴더를 만들거나 검증하지 못했습니다. 이번 초대는 사용할 수 없습니다. 여유 공간과 쓰기 권한을 확인하세요.",409);}
    }
}

internal sealed class DeskKits(Store store,Sharing net,bool quiet)
{
    int busy;
    string Incoming=>quiet?Path.Combine(store.Folder,"kit-input"):Path.GetDirectoryName(Environment.ProcessPath!)!;
    // Only an unused default book can start as a prepared counter. Closing a
    // dialog, removing the drive or a failed invite must not switch staff to
    // local entry. A deliberate local choice is confined to this process.
    volatile bool waiting;
    volatile bool separate;
    bool Available()=>!separate&&net.AcceptsSeat&&store.Restorable;
    internal bool Waiting(){
        if(separate||!net.AcceptsSeat)return false;
        if(!waiting&&store.Empty&&File.Exists(Path.Combine(Incoming,Sharing.SeatFile))&&store.Restorable)waiting=true;
        return waiting;
    }
    internal static DeskError Awaiting()=>new("창구 연결 대기 중입니다. 주 PC와 연결한 뒤 접수하세요. 이 PC에 별도 저장하지 않았습니다.",409);
    internal object ChooseLocal(bool confirmed,string instance){
        if(!confirmed||instance!=store.Instance||!Waiting())throw Awaiting();
        separate=true;return new {separate=true};
    }
    (string Data,string Id,Ticket Seat)? Adjacent()
    {
        var file=Path.Combine(Incoming,Sharing.SeatFile);
        if(!File.Exists(file)||!Available())return null;
        if(!FolderPicker.PlainLocal(Incoming))throw new IOException();
        BookSafety.Plain(file);
        using var stream=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read);
        if(stream.Length is <1 or >4096)throw new IOException();
        var bytes=new byte[(int)stream.Length];stream.ReadExactly(bytes);
        var ticket=net.CheckTicket(JsonSerializer.Deserialize<Ticket>(bytes,Util.Json));
        if(Util.Clean(ticket.Name,30)==null)throw new IOException();
        return (Encoding.UTF8.GetString(bytes),Convert.ToHexString(SHA256.HashData(bytes)),ticket);
    }
    public object? Preview()
    {
        try{
            if(!Waiting())return null;
            if(Adjacent() is not {} item)return new {invalid=true};
            var t=item.Seat;
            return new{item.Id,t.Name,t.Address,t.SourceCode,t.ViewOnly,t.CounterOnly,t.MaskContacts,t.Until};
        }catch{return new {invalid=true};}
    }
    public NetAction Resolve(NetAction input)
    {
        try{
            if(input.Confirm&&input.Id!=null&&Adjacent() is {} item&&Util.Eq(input.Id,item.Id))
                return new NetAction("connect",Data:item.Data);
        }catch{}
        throw new DeskError("창구 폴더가 바뀌었거나 이 PC에 기존 장부가 있습니다. PC 연결에서 초대 파일을 다시 확인하세요.",409);
    }
    public async Task<object> Create(NetAction action,SemaphoreSlim gate,Func<string?> code,CancellationToken stop)
    {
        if(!net.IsHosting||net.IsClient||action.Op!="folders"||!action.Confirm)
            throw new DeskError("주 PC에서 공유 중일 때 만들 수 있습니다.",403);
        if(Interlocked.Exchange(ref busy,1)!=0)throw new DeskError("이미 창구 폴더를 만들고 있습니다.",409);
        try{
            string? destination=quiet?Path.Combine(store.Folder,"kit-output"):
                await FolderPicker.Choose("창구별 폴더를 저장할 위치를 선택하세요. 주 PC나 담당자 전용 외장 드라이브를 사용하세요.",true);
            if(destination==null||quiet&&!Directory.Exists(destination))return new {cancelled=true};
            await gate.WaitAsync(stop);
            try{return net.WriteDeskFolders(destination,action,code(),quiet,stop);}
            finally{gate.Release();}
        }finally{busy=0;}
    }
}
