using System.Security.Cryptography;
using System.Text.Json;

namespace KeumkangDesk;

internal sealed record ApplyTransfer(string Ticket,string[]? Accept=null,bool Remember=false,int Minutes=0);
internal sealed record ExportCopy(string Name,string Password);

// This object is owned by the main desk and invoked under the shared management gate.
// The client can request a fresh read, never supply SQL or a file path.
internal sealed class BridgeManager(Store store,SourceLocator locator)
{
    sealed record Pending(string Ticket,DateTime Expires,BridgeBatch Preview,SourceInput? Input);
    Pending? pending;
    string SavedPath=>Path.Combine(store.Folder,"source.dpapi");
    static readonly byte[] Entropy="Haeju.MySqlSource.v1"u8.ToArray();
    public object Status(){
        Expire();
        return new {saved=File.Exists(SavedPath),info=store.SourceInfo};
    }
    void Expire(){
        if(pending!=null&&pending.Expires<DateTime.UtcNow)pending=null;
    }
    void Save(SourceInput input,string site)
    {
        // For an installed source store only the choice and expected site, never a copy of db.ini.
        if(input.Installed)input=new SourceInput{Installed=true,Scope=input.Scope,LocalPlain=input.LocalPlain,Pin=input.Pin};
        input.ExpectedSite=site;
        var plain=JsonSerializer.SerializeToUtf8Bytes(input,Util.Json);
        try{
            var encrypted=ProtectedData.Protect(plain,Entropy,DataProtectionScope.CurrentUser);
            string temp=SavedPath+"."+Util.Id()+".tmp";
            File.WriteAllBytes(temp,encrypted);
            File.Move(temp,SavedPath,true);
        }finally{CryptographicOperations.ZeroMemory(plain);}
    }
    private SourceInput Load()
    {
        try{
            if(new FileInfo(SavedPath).Length>65536)throw new IOException();
            var plain=ProtectedData.Unprotect(File.ReadAllBytes(SavedPath),Entropy,DataProtectionScope.CurrentUser);
            try{return JsonSerializer.Deserialize<SourceInput>(plain,Util.Json)??throw new IOException();}
            finally{CryptographicOperations.ZeroMemory(plain);}
        }catch{throw new DeskError("이 Windows 계정에 저장한 연결이 없습니다. 금강 DB 연결을 다시 선택하세요.");}
    }
    object Hold(LegacySnapshot source,SourceInput? input)
    {
        var batch=store.Prepare(source);
        var ticket=Util.Id();pending=new Pending(ticket,DateTime.UtcNow.AddMinutes(10),batch,input);
        return batch.Present(ticket);
    }
    public async Task<object> Handle(string path,HttpContext ctx)
    {
        Expire();
        if(path=="/api/bridge/status"&&HttpMethods.IsGet(ctx.Request.Method))return Status();
        if(!HttpMethods.IsPost(ctx.Request.Method))throw new DeskError("올바른 요청이 아닙니다.");
        if(ctx.Request.Headers["X-Desk-Instance"].ToString()!=store.Instance)
            throw new DeskError("해주 장부가 변경되었습니다. 새로 고침해 주세요.",409);
        switch(path){
            case "/api/bridge/preview":
            case "/api/bridge/refresh":{
                pending=null;
                var input=path.EndsWith("refresh",StringComparison.Ordinal)?Load():await DeskServer.Body<SourceInput>(ctx,8192);
                var resolved=input.Resolve(locator);
                if(store.SourceInfo is { } previous&&previous.Site!=resolved.Site()&&!previous.Site.StartsWith("FILE",StringComparison.Ordinal))
                    throw new DeskError("이 장부와 다른 금강 연결입니다. 장부 코드를 먼저 확인하세요.",409);
                var source=await MySqlSource.Read(resolved,ctx.RequestAborted);
                return Hold(source,input);
            }
            case "/api/bridge/file":{
                pending=null;
                var r=ctx.Request;
                if(!r.HasFormContentType)throw new DeskError("금강 SQL 백업을 선택해 주세요.");
                var form=await r.ReadFormAsync(ctx.RequestAborted);
                var file=form.Files.GetFile("file");
                if(file==null||file.Length is 0 or >104857600 || !Path.GetExtension(file.FileName).Equals(".sql",StringComparison.OrdinalIgnoreCase))
                    throw new DeskError("금강에서 저장한 100MB 이하의 SQL 백업을 선택해 주세요.");
                using var mem=new MemoryStream();await file.CopyToAsync(mem,ctx.RequestAborted);
                var plan=Import.Parse(mem.ToArray(),"sql");
                string site=store.SourceInfo?.Site??"FILE"+Util.Dig(store.Instance);
                if(form["installed"]=="yes"){
                    var addr=locator.ReadAddress();
                    site=SourceLocator.SourceId(addr.Server,addr.Port,addr.Database);
                }
                plan.Warnings.Insert(0,"파일은 금강 서버의 현재 상태와 다를 수 있습니다. 원본 장부와 백업 일자를 확인하세요.");
                return Hold(new LegacySnapshot(plan,site,"all",Util.Stamp(),false,false),null);
            }
            case "/api/bridge/apply":{
                var action=await DeskServer.Body<ApplyTransfer>(ctx,65536);
                if(pending==null||action.Ticket==null||!Util.Eq(action.Ticket,pending.Ticket))
                    throw new DeskError("미리 보기가 만료되었습니다. 새로 읽은 뒤 다시 확인하세요.",409);
                var item=pending;
                var result=store.Apply(item.Preview,new HashSet<string>(action.Accept??[],StringComparer.Ordinal));
                pending=null;
                string? warning=null;
                if(item.Input!=null){
                    try{
                        if(action.Remember)Save(item.Input,item.Preview.Source.Site);
                        else if(File.Exists(SavedPath))File.Delete(SavedPath);
                    }catch{warning="자료는 반영했습니다. 연결 설정을 저장하지 못했습니다. 다시 확인하세요.";}
                }
                return new {result,warning};
            }
            case "/api/bridge/forget":
                if(File.Exists(SavedPath))File.Delete(SavedPath);
                pending=null;return new{ok=true};
            case "/api/bridge/cancel":{
                var action=await DeskServer.Body<ApplyTransfer>(ctx,2048);
                if(pending?.Ticket==action.Ticket)pending=null;
                return new {ok=true};
            }
            default: throw new DeskError("지원하지 않는 전환 요청입니다.",404);
        }
    }
}
