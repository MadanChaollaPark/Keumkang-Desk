using System.Net;
using System.Net.NetworkInformation;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json;

namespace KeumkangDesk;
internal sealed record NetAction(string Op,string? Address=null,string? Name=null,string? Data=null,string? Id=null,
    int Start=2,int Count=19,int Minutes=60,bool ViewOnly=false,bool CounterOnly=false,bool MaskContacts=false,bool Confirm=false);
internal sealed record Peer(string Id,string Name,string Hash,string Date,bool ViewOnly=false,string? BookCheck=null,bool CounterOnly=false,bool MaskContacts=false);
internal sealed record Ticket(string Address,string Thumbprint,string Secret,string? Name=null,string? SourceCode=null,bool ViewOnly=false,bool CounterOnly=false,string? Release=null,bool MaskContacts=false,string? Until=null);
internal sealed record Invite(string Name,DateTime Expires,bool ViewOnly=false,bool CounterOnly=false,bool MaskContacts=false,string? SourceCode=null);
internal sealed record Access(string Name,string Token,bool ViewOnly=false,bool CounterOnly=false,bool MaskContacts=false);
internal sealed record Paired(string Name,string Address,string Thumbprint,string Token,bool ViewOnly=false,string? BookCheck=null,bool CounterOnly=false,bool MaskContacts=false);
internal sealed record NetData(string? Address,Peer[] Peers,Paired? Client,string? LocalId=null);

// The browser only talks to its local process. A paired Windows client forwards allowlisted
// routes over certificate-pinned TLS. A one-time invitation is never a permanent session.
internal sealed partial class Sharing
{
    readonly object gate=new();
    readonly bool test;
    readonly string folder;
    const int LanPort=47831;
    readonly int port;
    WebApplication? host;
    NetData config;
    HttpClient? client;
    string? issue;
    string? fingerprint;
    readonly HashSet<string> incompatible=new();
    // This is a last-seen hint. The primary never receives the local marker,
    // its amount or its confirmation number as part of a status update.
    readonly Dictionary<string,bool> pendingAtDesk=new();
    readonly Dictionary<string,Invite> invites=new();
    readonly string localId;
    string Ready=>Path.Combine(folder,"network.ready");
    public Sharing(string folder,string instance,bool loopback,int testPort=48571)
    {
        this.folder=folder;localId=instance;test=loopback;port=test?testPort:LanPort;
        try{
            bool stored=File.Exists(Path.Combine(folder,"network.dat"));
            config=stored?JsonSerializer.Deserialize<NetData>(ReadFile("network.dat"),Util.Json)??throw new InvalidDataException():new(null,[],null);
            if(File.Exists(Ready)&&(!stored||new FileInfo(Ready).Length!=32||File.ReadAllText(Ready)!=instance)||
                config.Peers==null||config.LocalId!=null&&config.LocalId!=instance)throw new InvalidDataException();
            if(stored&&(config.LocalId==null||!File.Exists(Ready)))Change(config);
            if(config.Client!=null)client=CreateClient(config.Client.Address,config.Client.Thumbprint,config.Client.Token);
        }catch{throw new DeskError("PC 연결 정보를 확인할 수 없습니다. 빈 장부로 대신 시작하지 않았습니다. 같은 Windows 사용자로 열고 주 PC에서 연결 상태를 확인하세요.");}
    }
    public bool IsClient {get{lock(gate)return config.Client!=null;}}
    internal bool MayUseLookup(string id)
    {
        lock(gate)return host!=null&&config.Client==null&&config.Peers.Any(p=>p.Id==id&&
            !p.ViewOnly&&!p.CounterOnly&&!p.MaskContacts&&p.BookCheck!="different");
    }
    public bool IsHosting {get{lock(gate)return host!=null;}}
    public string Operator {get{lock(gate)return config.Client?.Name??"주 PC";}}
    void WriteFile(string name,byte[] data){
        string path=Path.Combine(folder,name),tmp=path+"."+Util.Id();
        using(var stream=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
            stream.Write(ProtectedData.Protect(data,null,DataProtectionScope.CurrentUser));stream.Flush(true);
        }
        File.Move(tmp,path,true);
    }
    byte[] ReadFile(string name)=>ProtectedData.Unprotect(File.ReadAllBytes(Path.Combine(folder,name)),null,DataProtectionScope.CurrentUser);
    void Change(NetData c){
        c=c with {LocalId=localId};
        WriteFile("network.dat",JsonSerializer.SerializeToUtf8Bytes(c,Util.Json));
        if(!File.Exists(Ready))BookSafety.CreateMarker(Ready,localId);
        config=c;
    }
    internal Ticket CheckTicket(Ticket? ticket){
        if(ticket==null || !IPAddress.TryParse(ticket.Address,out var ip) || ip.ToString()!=ticket.Address || !IsPrivate(ip) ||
            ticket.Secret?.Length!=64 || ticket.Thumbprint?.Length!=64 || !ticket.Secret.All(char.IsAsciiHexDigit) || !ticket.Thumbprint.All(char.IsAsciiHexDigit))
            throw new DeskError("올바른 초대 파일을 선택해 주세요.");
        if(ticket.Release!=ReleaseInfo.Version)throw ReleaseInfo.Different();
        return ticket;
    }
    internal bool AcceptsSeat {get{lock(gate)return config.Client==null&&host==null&&config.Address==null;}}
    bool IsPrivate(IPAddress ip){
        if(test)return ip.Equals(IPAddress.Loopback)||ip.ToString()=="127.0.0.2";
        var b=ip.GetAddressBytes();
        return b.Length==4 && (b[0]==10 || b[0]==192 && b[1]==168 || b[0]==172 && b[1]>=16 && b[1]<=31);
    }
    string[] Addresses()=>test?["127.0.0.1","127.0.0.2"]:NetworkInterface.GetAllNetworkInterfaces().Where(n=>n.OperationalStatus==OperationalStatus.Up)
        .SelectMany(n=>n.GetIPProperties().UnicastAddresses).Select(a=>a.Address).Where(IsPrivate).Select(x=>x.ToString()).Distinct().ToArray();
    public object Info(){
        lock(gate)return new{hosting=host!=null, client=IsClient, address=config.Client?.Address??config.Address,
            viewOnly=config.Client?.ViewOnly??false,counterOnly=config.Client?.CounterOnly??false,maskContacts=config.Client?.MaskContacts??false,bookCheck=config.Client?.BookCheck,waiting=invites.Count(x=>x.Value.Expires>DateTime.UtcNow),
            peers=config.Peers.Select(x=>new{x.Id,x.Name,x.Date,x.ViewOnly,x.CounterOnly,x.MaskContacts,x.BookCheck,versionMismatch=incompatible.Contains(x.Id),pendingSave=pendingAtDesk.TryGetValue(x.Id,out var pending)?(bool?)pending:null,release=seen.ContainsKey(x.Id)?ReleaseInfo.Version:null,seen=seen.GetValueOrDefault(x.Id),recent=seen.TryGetValue(x.Id,out var last)&&string.CompareOrdinal(last,Util.Now.AddSeconds(-90).ToString("yyyy-MM-dd HH:mm:ss",System.Globalization.CultureInfo.InvariantCulture))>=0}).ToArray(),addresses=Addresses(),issue,port};
    }
    X509Certificate2 Certificate(string address){
        var file=Path.Combine(folder,"identity.dat");
        if(File.Exists(file)){
            var previous=X509CertificateLoader.LoadPkcs12(ReadFile("identity.dat"),null,X509KeyStorageFlags.Exportable);
            if(previous.NotAfter>DateTime.Now.AddDays(1))return previous;
            previous.Dispose();
        }
        using var key=RSA.Create(3072);
        var req=new CertificateRequest("CN=KeumkangDesk",key,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
        var san=new SubjectAlternativeNameBuilder();
        san.AddIpAddress(IPAddress.Parse(address));req.CertificateExtensions.Add(san.Build());
        req.CertificateExtensions.Add(new X509BasicConstraintsExtension(false,false,0,true));
        req.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection{new("1.3.6.1.5.5.7.3.1")},true));
        using var cert=req.CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-10),DateTimeOffset.UtcNow.AddYears(3));
        var pfx=cert.Export(X509ContentType.Pfx);
        WriteFile("identity.dat",pfx);
        return X509CertificateLoader.LoadPkcs12(pfx,null,X509KeyStorageFlags.Exportable);
    }
    public async Task AutoStart(RequestDelegate handler){
        if(config.Address==null || IsClient)return;
        try{await Start(config.Address,handler);}
        catch{issue="공유를 시작하지 못했습니다. 주소와 방화벽을 확인하고 공유를 다시 켜 주세요.";}
    }
    async Task Start(string address,RequestDelegate handler){
        if(!Addresses().Contains(address))throw new DeskError("이 PC에 연결된 사설 네트워크 주소를 선택해 주세요.");
        var cert=Certificate(address);
        var app=DeskServer.Create(o=>{
            o.Limits.MaxRequestBodySize=256000;
            o.Limits.MaxConcurrentConnections=80;
            o.Listen(IPAddress.Parse(address),port,listen=>listen.UseHttps(cert));
        },network:true);
        app.Run(handler);
        try{
            await app.StartAsync();
            lock(gate){
                Change(config with {Address=address});
                host=app;fingerprint=cert.GetCertHashString(HashAlgorithmName.SHA256);issue=null;
            }
        }catch{
            await app.DisposeAsync();cert.Dispose();
            throw new DeskError("공유를 시작하지 못했습니다. 주소나 포트가 사용 중인지 확인하세요.");
        }
    }
    public async Task Close(){
        WebApplication? old;
        lock(gate){old=host;host=null;invites.Clear();client?.Dispose();client=null;}
        if(old!=null){await old.StopAsync(TimeSpan.FromSeconds(5));await old.DisposeAsync();}
    }
    public async Task<object> Manage(NetAction a,RequestDelegate handler,string? sourceCode=null){
        switch(a.Op){
            case "start":
                if(IsClient||IsHosting)throw new DeskError("이미 공유 또는 연결이 설정되어 있습니다.");
                await Start(a.Address??"",handler);break;
            case "stop":
                if(IsClient)throw new DeskError("주 PC에서만 가능합니다.");
                lock(gate)Change(config with {Address=null});
                await Close();issue=null;break;
            case "invite":
                lock(gate){
                    if(host==null)throw new DeskError("먼저 주 PC에서 공유를 켜 주세요.");
                    ValidateAccess(a);
                    var name=DeskName(a.Name,30);
                    foreach(var k in invites.Where(i=>i.Value.Expires<DateTime.UtcNow || i.Value.Name==name).Select(i=>i.Key).ToArray())invites.Remove(k);
                    if(config.Peers.Any(x=>x.Name==name))throw new DeskError("이미 등록된 이름입니다.");
                    if(config.Peers.Length+invites.Count>=50)throw new DeskError("먼저 사용하지 않는 연결을 정리하세요.");
                    var token=Util.Secret();
                    invites[Util.Dig(token)]=new(name,DateTime.UtcNow.AddMinutes(15),a.ViewOnly,a.CounterOnly,a.MaskContacts,sourceCode);
                    return new{ticket=JsonSerializer.Serialize(new Ticket(config.Address!,fingerprint!,token,name,sourceCode,a.ViewOnly,a.CounterOnly,ReleaseInfo.Version,a.MaskContacts),Util.Json)};
                }
            case "withdraw":
                lock(gate){invites.Clear();}break;
            case "revoke":
                lock(gate){Change(config with{Peers=config.Peers.Where(p=>p.Id!=a.Id).ToArray()});}break;
            case "test-invitation":
                if(!a.Confirm||!AcceptsSeat)throw new DeskError("연결 전의 창구에서만 점검할 수 있습니다. 담당자에게 받은 초대 파일을 먼저 확인하세요.",409);
                return await TestInvitation(CheckTicket(JsonSerializer.Deserialize<Ticket>(a.Data??"",Util.Json)));
            case "connect":
                if(!AcceptsSeat)throw new DeskError("기존 공유 또는 연결을 먼저 중지해 주세요.");
                var ticket=CheckTicket(JsonSerializer.Deserialize<Ticket>(a.Data??"",Util.Json));
                using(var enroll=CreateClient(ticket.Address,ticket.Thumbprint,ticket.Secret)){
                    var check=ticket.SourceCode==null||ticket.SourceCode.StartsWith("FILE",StringComparison.Ordinal)||sourceCode==null?"unknown":
                        ticket.SourceCode==sourceCode?"match":"different";
                    enroll.DefaultRequestHeaders.Add("X-Haeju-Source",check);
                    using var result=await enroll.PostAsync(ReleaseInfo.Route+"/api/enroll",null);
                    ReleaseInfo.Check(result);
                    if(!result.IsSuccessStatusCode)throw new DeskError("이미 사용했거나 만료된 초대입니다. 새 파일을 받아 주세요.");
                    var access=await result.Content.ReadFromJsonAsync<Access>(Util.Json)??throw new DeskError("PC 등록 실패");
                    lock(gate){
                        Change(config with{Client=new(access.Name,ticket.Address,ticket.Thumbprint,access.Token,access.ViewOnly,check,access.CounterOnly,access.MaskContacts)});
                        client=CreateClient(ticket.Address,ticket.Thumbprint,access.Token);
                    }
                }
                break;
            case "move":
                await ReconnectAt(a.Address);break;
            case "disconnect":
                if(!IsClient)throw new DeskError("현재 주 PC에 연결되어 있지 않습니다.");
                lock(gate){Change(config with{Client=null});client?.Dispose();client=null;}break;
            default:throw new DeskError("지원하지 않는 네트워크 작업입니다.");
        }
        return Info();
    }
    internal sealed record PairStatus(string Name,bool ViewOnly,bool CounterOnly=false,bool MaskContacts=false);
    // DHCP can change the host address. Never discover hosts, transmit a token
    // to a new identity, or drop a valid pairing on a failed address change.
    async Task ReconnectAt(string? candidate)
    {
        var old=config.Client??throw new DeskError("주 PC에 등록된 창구에서만 주소를 바꿀 수 있습니다.");
        if(candidate==null||!IPAddress.TryParse(candidate,out var ip)||ip.ToString()!=candidate||!IsPrivate(ip))
            throw new DeskError("주 PC의 ‘PC 연결’에 표시된 사내 IPv4 주소를 확인하세요.");
        var next=CreateClient(candidate,old.Thumbprint,old.Token);
        var installed=false;
        try{
            using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(9));
            using var response=await next.GetAsync(ReleaseInfo.Route+"/api/pairing",timeout.Token);
            ReleaseInfo.Check(response);
            if(response.StatusCode==HttpStatusCode.Forbidden)throw new DeskError("이 창구 등록이 해제되었습니다. 주 PC에서 새 초대 파일을 받아 주세요.",403);
            if(!response.IsSuccessStatusCode)throw new DeskError("주 PC의 해주 버전을 확인하세요. 원래 주소를 유지했습니다.",409);
            var verified=await response.Content.ReadFromJsonAsync<PairStatus>(Util.Json,timeout.Token);
            if(verified==null||verified.Name!=old.Name||verified.ViewOnly!=old.ViewOnly||verified.CounterOnly!=old.CounterOnly||verified.MaskContacts!=old.MaskContacts)
                throw new DeskError("등록한 창구와 일치하지 않습니다. 원래 주소를 유지했습니다.",409);
            lock(gate){
                if(config.Client!=old)throw new DeskError("등록 정보가 바뀌었습니다. 다시 확인하세요.",409);
                Change(config with {Client=old with {Address=candidate}});
                var previous=client;
                client=next;installed=true;
                previous?.Dispose();
            }
        }catch(Exception e) when(e is TaskCanceledException or HttpRequestException){
            throw new DeskError("등록된 주 PC를 확인할 수 없습니다. 원래 주소는 바뀌지 않았습니다. 주 PC의 공유 상태와 주소를 확인하세요.",503);
        }finally{if(!installed)next.Dispose();}
    }
    public Access Enroll(string auth,string sourceCheck){
        var check=sourceCheck is "match" or "different"?sourceCheck:"unknown";
        lock(gate){
            if(!auth.StartsWith("Bearer ",StringComparison.Ordinal) || !invites.Remove(Util.Dig(auth[7..]),out var invite) || invite.Expires<=DateTime.UtcNow)
                throw new DeskError("유효한 초대가 필요합니다.",403);
            string token=Util.Secret();
            Change(config with{Peers=[..config.Peers,new Peer(Util.Id(),invite.Name,Util.Dig(token),Util.Stamp(),invite.ViewOnly,check,invite.CounterOnly,invite.MaskContacts)]});
            return new(invite.Name,token,invite.ViewOnly,invite.CounterOnly,invite.MaskContacts);
        }
    }
    public Peer? Authorize(string auth,bool compatible=true,string? pending=null){
        if(!auth.StartsWith("Bearer ",StringComparison.Ordinal)||auth.Length!=71)return null;
        var h=Util.Dig(auth[7..]);
        lock(gate){
            var peer=config.Peers.FirstOrDefault(p=>Util.Eq(p.Hash,h));
            if(peer!=null){
                if(!compatible){incompatible.Add(peer.Id);seen.Remove(peer.Id);return null;}
                incompatible.Remove(peer.Id);seen[peer.Id]=Util.Stamp();
                if(pending is "yes" or "no")pendingAtDesk[peer.Id]=pending=="yes";
            }
            return peer;
        }
    }
    HttpClient CreateClient(string address,string hash,string token){
        var options=new HttpClientHandler {
            UseProxy=false,AllowAutoRedirect=false,UseCookies=false,AutomaticDecompression=DecompressionMethods.GZip,
            ServerCertificateCustomValidationCallback=(_,cert,_,_)=>cert!=null && cert.NotBefore<=DateTime.Now && cert.NotAfter>=DateTime.Now &&
                Util.Eq(cert.GetCertHashString(HashAlgorithmName.SHA256),hash)
        };
        var http=new HttpClient(options){BaseAddress=new Uri($"https://{address}:{port}/"),Timeout=TimeSpan.FromSeconds(30)};
        http.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",token);
        return http;
    }
    public async Task<IResult> Forward(HttpContext ctx,bool pending){
        var r=ctx.Request;
        if(!(((r.Path=="/api/state"||r.Path=="/api/pairing")&&r.Method=="GET")||((r.Path=="/api/save"||r.Path=="/api/work"||r.Path=="/api/list-find"||r.Path=="/api/live-desk"||r.Path=="/api/check-receipts")&&r.Method=="POST")))throw new DeskError("이 작업은 주 PC에서만 가능합니다.",403);
        HttpClient proxy;
        lock(gate)proxy=client??throw new DeskError("연결이 중단되었습니다.",409);
        using var request=new HttpRequestMessage(new HttpMethod(r.Method),ReleaseInfo.Route+r.Path.Value+r.QueryString.Value);
        request.Headers.Add("X-Haeju-Pending",pending?"yes":"no");
        if(r.Method=="POST"){
            if(!r.HasJsonContentType() || r.ContentLength is null or >256000)throw new DeskError("요청을 확인해 주세요.");
            var buffer=new MemoryStream();await r.Body.CopyToAsync(buffer,ctx.RequestAborted);
            request.Content=new ByteArrayContent(buffer.ToArray());request.Content.Headers.ContentType=new MediaTypeHeaderValue("application/json");
            request.Headers.TryAddWithoutValidation("X-Desk-Instance",r.Headers["X-Desk-Instance"].ToString());
        }
        using var streamTimeout=CancellationTokenSource.CreateLinkedTokenSource(ctx.RequestAborted);
        streamTimeout.CancelAfter(TimeSpan.FromSeconds(55));
        using var res=await proxy.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,streamTimeout.Token);
        ReleaseInfo.Check(res);
        ctx.Response.StatusCode=(int)res.StatusCode;ctx.Response.ContentType="application/json; charset=utf-8";
        try{await res.Content.CopyToAsync(ctx.Response.Body,streamTimeout.Token);}
        catch when(ctx.Response.HasStarted){ctx.Abort();throw;}
        return Results.Empty;
    }
}
