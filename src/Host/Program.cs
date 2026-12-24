using System.Diagnostics;
using System.Net;
using System.Reflection;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Data.Sqlite;
using Microsoft.AspNetCore.ResponseCompression;

namespace KeumkangDesk;

internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        bool quiet=args.Contains("--headless");
        string? Arg(string flag){var i=Array.IndexOf(args,flag);return i>=0 && i+1<args.Length ? args[i+1]:null;}
        string? endpoint=Arg("--endpoint");
        bool demo=args.Contains("--demo");
        if(args.Contains("--survey"))return demo?2:OfficeSurvey.Run(Arg("--data"),quiet,Arg("--report"),Arg("--desk"));
        if(args.Contains("--check-source")){
            if(demo||quiet&&Arg("--data")==null)return 2;
            return Readiness.Report(new SourceLocator(quiet?Arg("--data"):null),Arg("--report"),args.Contains("--allow-installed-legacy")).GetAwaiter().GetResult();
        }
        string folder=Path.GetFullPath(Arg("--data")??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"KeumkangDesk",demo?"practice":"office"));
        if((quiet && (endpoint==null || Arg("--data")==null)) || (demo && !quiet && Arg("--data")!=null))return 2;
        bool rescue=args.Contains("--rescue");
        if(demo&&(args.Contains("--book")||rescue))return 2;
        Books books;
        try{
            books=new Books(folder,Arg("--book"),quiet);
            if(rescue){
                var choice=books.Rescue();
                if(choice==null)return 0;
                books=choice;
            }
            folder=books.Folder;
        }
        catch{
            if(!quiet)System.Windows.Forms.MessageBox.Show("별도 장부를 열 수 없습니다. 기본 장부에서 다시 확인하세요.","해주 종무실");
            return 2;
        }
        var key=Util.Dig(folder.ToUpperInvariant())[..26];
        bool starting=true;
        using var signal=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\KKDesk-"+key,out bool first);
        using var toSetup=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\KKDesk-setup-"+key);
        using var toTransition=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\KKDesk-transfer-"+key);
        using var toJoin=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\KKDesk-join-"+key);
        using var toCounter=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\KKDesk-counter-"+key);
        using var toRestore=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\KKDesk-restore-"+key);
        string entry=books.RecoverySource!=null?"restore":args.Contains("--counter")?"counter":demo?"":args.Contains("--restore")?"restore":args.Contains("--transition")?"bridge":args.Contains("--connect")?"join":args.Contains("--setup")?"setup":"";
        using var running=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\Haeju-version-"+ReleaseInfo.Version+"-"+key,out bool otherVersion);
        if(!first){
            if(otherVersion){
                if(!quiet)MessageBox.Show("이 PC의 장부가 다른 버전으로 열려 있습니다. 먼저 입력을 마치고 시계 옆 해주 아이콘에서 해주 종료를 누른 뒤 "+ReleaseInfo.Version+" 버전을 다시 여세요.","해주 · 버전 확인");
                return 2;
            }
            if(!quiet)(entry switch{"bridge"=>toTransition,"join"=>toJoin,"setup"=>toSetup,"restore"=>toRestore,"counter"=>toCounter,_=>signal}).Set();
            return 0;
        }
        try{
            Directory.CreateDirectory(folder);
            using var lease=BookSafety.Lock(folder);
            using var store=new Store(folder,demo);
            if(demo && store.Empty)Sample.Seed(store);
            var session=new LocalSession(folder);
            using var cancel=new CancellationTokenSource();
            int testPort=quiet&&int.TryParse(Arg("--test-port"),out var tcp)&&tcp is >=49152 and <=65535?tcp:48571;
            var desk=new DeskServer(store,demo,quiet && args.Contains("--test-loopback"),testPort);
            starting=false;
            var web=desk.Local(session,cancel,quiet,books);
            web.StartAsync().GetAwaiter().GetResult();
            string Url(string target)=>web.Urls.Single()+"/"+(target==""?"":"?open="+target)+"#"+session.Open();
            desk.StartSharing().GetAwaiter().GetResult();
            void Open(string target=""){
                try{Process.Start(new ProcessStartInfo(Url(target)){UseShellExecute=true});}
                catch{System.Windows.Forms.MessageBox.Show("기본 브라우저를 열 수 없습니다. 기본 앱 설정을 확인해 주세요.","해주 종무실");}
            }
            if(quiet){
                string staging=endpoint+"."+Util.Id()+".tmp";
                using(var f=File.Open(staging,FileMode.CreateNew,FileAccess.Write,FileShare.None))f.Write(Encoding.UTF8.GetBytes(Url(entry)));
                File.Move(staging,endpoint!);
                cancel.Token.WaitHandle.WaitOne();
            }else{
                System.Windows.Forms.Application.EnableVisualStyles();
                System.Windows.Forms.Application.SetCompatibleTextRenderingDefault(false);
                using var menu=new ContextMenuStrip();
                using var icon=Icon.ExtractAssociatedIcon(Environment.ProcessPath!)??SystemIcons.Application;
                using var tray=new NotifyIcon {Icon=icon,Text=demo?"해주 종무실 · 연습":"해주 · "+books.Current.Name,ContextMenuStrip=menu,Visible=true};
                menu.Items.Add("해주 열기",null,(_,_)=>Open());
                if(!demo){
                    menu.Items.Add("간편 창구",null,(_,_)=>Open("counter"));
                    menu.Items.Add("처음 설정",null,(_,_)=>Open("setup"));
                    menu.Items.Add("전환 모드",null,(_,_)=>Open("bridge"));
                    menu.Items.Add("PC 연결",null,(_,_)=>Open("join"));
                }
                menu.Items.Add("자료 폴더",null,(_,_)=>Process.Start(new ProcessStartInfo(folder){UseShellExecute=true}));
                menu.Items.Add("해주 종료",null,(_,_)=>{
                    var msg=desk.IsSharing?"연결된 PC의 작업이 중단됩니다. 종무실을 종료할까요?":"작업 중인 내용을 저장하셨나요? 종무실을 종료할까요?";
                    if(System.Windows.Forms.MessageBox.Show(msg,"해주 종무실",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes)System.Windows.Forms.Application.ExitThread();
                });
                tray.DoubleClick+=(_,_)=>Open();
                using var check=new System.Windows.Forms.Timer{Interval=400};
                check.Tick+=(_,_)=>{
                    if(signal.WaitOne(0))Open();
                    if(toSetup.WaitOne(0))Open("setup");
                    if(toTransition.WaitOne(0))Open("bridge");
                    if(toJoin.WaitOne(0))Open("join");
                    if(toRestore.WaitOne(0))Open("restore");
                    if(toCounter.WaitOne(0))Open("counter");
                };
                check.Start();
                Open(entry);System.Windows.Forms.Application.Run();
                tray.Visible=false;
            }
            web.StopAsync(TimeSpan.FromSeconds(8)).GetAwaiter().GetResult();
            web.DisposeAsync().AsTask().GetAwaiter().GetResult();
            desk.Close().GetAwaiter().GetResult();
            return 0;
        }catch(Exception e){
            var explanation=e is DeskError?e.Message:"실행할 수 없습니다. 폴더 권한과 디스크 여유 공간을 확인해 주세요. 원본 장부는 지우지 마세요.";
            if(quiet && endpoint!=null)File.WriteAllText(endpoint+".error",e.GetType().Name+" "+explanation+"\n"+e.StackTrace);
            else if(starting&&!demo&&!rescue&&e is DeskError {Status:not 409})books.OfferRecovery(explanation);
            else System.Windows.Forms.MessageBox.Show(explanation,"해주 종무실",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}

internal sealed class DeskServer
{
    readonly Store store;
    readonly Sharing net;
    volatile BridgeManager? primaryBridge;
    readonly bool demo;
    readonly SemaphoreSlim manage=new(1,1);
    readonly Dictionary<string,(byte[] Bytes,string ContentType)> assets=new();
    public DeskServer(Store store,bool demo,bool loopback,int testPort)
    {
        this.store=store;this.demo=demo;net=new Sharing(store.Folder,store.Instance,loopback,testPort);
        var asm=Assembly.GetExecutingAssembly();
        foreach(var name in asm.GetManifestResourceNames()){
            const string prefix=".Ui.";
            int at=name.IndexOf(prefix,StringComparison.Ordinal);
            if(at<0)continue;
            var file=name[(at+prefix.Length)..];
            using var s=asm.GetManifestResourceStream(name)!;using var buf=new MemoryStream();s.CopyTo(buf);
            var mime=Path.GetExtension(file) switch {".css"=>"text/css",".js"=>"text/javascript",".svg"=>"image/svg+xml",_=>"text/html"};
            assets["/"+file]=(buf.ToArray(),mime+"; charset=utf-8");
        }
        if(!assets.ContainsKey("/index.html"))throw new DeskError("화면 리소스가 없습니다.");
    }
    public bool IsSharing=>net.IsHosting;
    public Task StartSharing()=>!demo?net.AutoStart(Remote):Task.CompletedTask;
    Task refreshing=Task.CompletedTask;
    public async Task Close(){await refreshing;await net.Close();}
    public static WebApplication Create(Action<KestrelServerOptions> listen,bool network=false)
    {
        var builder=WebApplication.CreateSlimBuilder(new WebApplicationOptions{ContentRootPath=AppContext.BaseDirectory,Args=[]});
        builder.Logging.ClearProviders();
        builder.WebHost.ConfigureKestrel(o=>{
            o.AddServerHeader=false;o.Limits.MaxRequestBodySize=120*1024*1024;
            o.Limits.RequestHeadersTimeout=TimeSpan.FromSeconds(15);listen(o);
        });
        if(network)builder.Services.AddResponseCompression(options=>{
            options.EnableForHttps=true;
            options.Providers.Add<GzipCompressionProvider>();
            options.MimeTypes=["application/json"];
        });
        var app=builder.Build();
        if(network)app.UseWhen(c=>HttpMethods.IsGet(c.Request.Method)&&c.Request.Path=="/api/state",branch=>branch.UseResponseCompression());
        return app;
    }
    static async Task Response(HttpContext ctx,Func<Task<IResult>> handler)
    {
        ctx.Response.Headers.CacheControl="no-store";
        ctx.Response.Headers["X-Content-Type-Options"]="nosniff";
        ctx.Response.Headers["Referrer-Policy"]="no-referrer";
        ctx.Response.Headers["Content-Security-Policy"]="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'self'";
        try{await (await handler()).ExecuteAsync(ctx);}
        catch(OperationCanceledException) when(ctx.RequestAborted.IsCancellationRequested){}
        catch(Exception ex){
            if(ctx.Response.HasStarted || ctx.RequestAborted.IsCancellationRequested)return;
            var pair=ex switch{
                DeskError e=>(e.Status,e.Message),
                Microsoft.AspNetCore.Http.BadHttpRequestException=>(400,"파일이 너무 크거나 요청 형식이 맞지 않습니다."),
                JsonException=>(400,"입력 형식이 올바르지 않습니다."),
                SqliteException=>(500,"장부를 저장할 수 없습니다. 저장 공간과 파일 상태를 확인해 주세요."),
                HttpRequestException or TaskCanceledException=>(503,"주 PC에 연결되지 않습니다. 주 PC의 실행 상태와 네트워크를 살펴보세요."),
                _=>(500,"요청을 완료하지 못했습니다. 새로 고침 후 다시 확인해 주세요.")
            };
            ctx.Response.StatusCode=pair.Item1;
            await ctx.Response.WriteAsJsonAsync(new {error=pair.Item2});
        }
    }
    static IResult Json(object value)=>Results.Json(value,Util.Json);
    internal static async Task<T> Body<T>(HttpContext c,int limit=256000) where T:class
    {
        if(c.Request.ContentLength is null || c.Request.ContentLength>limit || !c.Request.HasJsonContentType())throw new DeskError("요청 형식을 확인해 주세요.");
        return await JsonSerializer.DeserializeAsync<T>(c.Request.Body,Util.Json,c.RequestAborted)??throw new DeskError("입력 자료가 없습니다.");
    }
    public WebApplication Local(LocalSession session,CancellationTokenSource cancel,bool quiet,Books books)
    {
        string? shutdown=quiet?session.Open():null;
        var source=new SourceLocator(quiet?store.Folder:null);
        var picker=new BackupPicker(quiet?store.Folder:null);
        var transfer=new BridgeManager(store,source,picker,session,net);
        primaryBridge=transfer;
        var portable=new PortableCopy(store,quiet);
        var kits=new DeskKits(store,net,quiet);
        bool ClientSetup()=>!demo&&books.Current.Id=="main"&&books.RecoverySource==null;
        bool PreparedCounter()=>ClientSetup()&&kits.Waiting();
        _=PreparedCounter();
        // An unconfirmed SQL code must never be inferred from another
        // database installation that happens to be on this Windows machine.
        string? ShareCode(){
            var info=store.SourceInfo;
            return info==null?source.LocalCode():info.Site.StartsWith("FILE",StringComparison.Ordinal)?null:info.Code;
        }
        var app=Create(o=>o.Listen(IPAddress.Loopback,0));
        var shift=new SharingShift(quiet);
        app.Lifetime.ApplicationStopping.Register(shift.Dispose);
        if(!demo)app.Lifetime.ApplicationStarted.Register(()=>{
            refreshing=Task.WhenAll(
                transfer.Run(manage,()=>!net.IsClient,app.Lifetime.ApplicationStopping),
                portable.Run(manage,()=>!net.IsClient,app.Lifetime.ApplicationStopping));
        });
        app.Run(ctx=>Response(ctx,async ()=>{
            var r=ctx.Request;string p=r.Path.Value??"";
            if(r.Host.Host!="127.0.0.1" || r.Host.Port!=ctx.Connection.LocalPort || (r.Headers.Origin.Count>0 && r.Headers.Origin.ToString()!="http://"+r.Host))
                return Results.StatusCode(403);
            if(HttpMethods.IsGet(r.Method) && assets.TryGetValue(p=="/"?"/index.html":p,out var a))return Results.Bytes(a.Bytes,a.ContentType);
            if(!p.StartsWith("/api/",StringComparison.Ordinal))return Results.NotFound();
            string header=r.Headers.Authorization.ToString();
            if(p=="/api/test-stop"&&quiet&&HttpMethods.IsPost(r.Method)&&Util.Eq("Bearer "+shutdown,header)){
                ctx.Response.OnCompleted(()=>{cancel.Cancel();return Task.CompletedTask;});return Json(new {ok=true});
            }
            session.Check(header);
            if(p=="/api/screen"&&HttpMethods.IsPost(r.Method))
                return Json(session.Handle(header,await Body<ScreenCommand>(ctx,512)));
            string pref=Path.Combine(store.Folder,"layout.txt");
            string reading=Path.Combine(store.Folder,"large.txt");
            if(p=="/api/survey"&&HttpMethods.IsPost(r.Method)&&!demo)return Json(OfficeSurvey.Inspect(source,picker));
            if(p=="/api/source-id" && HttpMethods.IsPost(r.Method) && !demo)return Json(source.Compare());
            if(p=="/api/desk-receipts"&&HttpMethods.IsPost(r.Method))
                return Json(store.DeskReceipts(await Body<TrailDay>(ctx,512)));
            if(p=="/api/counter-watch"&&HttpMethods.IsPost(r.Method)){
                var request=await Body<WatchRequest>(ctx,768);
                string book=r.Headers["X-Desk-Instance"].ToString();
                if(request.Op=="begin"&&PreparedCounter())throw DeskKits.Awaiting();
                if(!net.IsClient&&book!=store.Instance)throw new DeskError("장부가 바뀌었습니다. 새로 고침해 주세요.",409);
                return Json(store.CounterWatch(book,request));
            }
            if(p=="/api/shift"&&HttpMethods.IsPost(r.Method)){
                var cmd=await Body<ShiftCommand>(ctx,256);
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(demo||!net.IsHosting)throw new DeskError("공유 중인 주 PC에서만 설정합니다.",403);
                    return Json(shift.Change(cmd.Hours));
                }finally{manage.Release();}
            }
            if(p=="/api/status")return Json(new {demo,repeat=!demo&&!net.IsClient?portable.Status():null,seat=ClientSetup()?kits.Preview():null,release=ReleaseInfo.Version,architecture=ReleaseInfo.Arch,rescue=!net.IsClient&&books.RecoverySource!=null&&store.Empty?books.RecoverySource:null,shift=shift.Status(),counterWatch=store.LastCounter(),idleMinutes=session.Minutes,book=!demo&&!net.IsClient?books.Current:null,copies=!demo&&!net.IsClient?store.CopySettings():null,installed=!demo && source.Installed,bridgeOptions=!demo&&!net.IsClient?transfer.Options():null,admin=!net.IsClient,operatorName=net.Operator,network=net.Info(),sandbox=quiet,
                 large=File.Exists(reading),layout=File.Exists(pref)&&File.ReadAllText(pref)=="classic"?"classic":"modern"});
            if(p=="/api/shortcut"&&HttpMethods.IsPost(r.Method)){
                if(PreparedCounter())throw DeskKits.Awaiting();
                if(demo)throw new DeskError("실제 장부에서 바로가기를 만들 수 있습니다.",403);
                return Json(books.Shortcut(await Body<ShortcutCommand>(ctx,256)));
            }
            if(p=="/api/reading"&&HttpMethods.IsPost(r.Method)){
                var body=await Body<Dictionary<string,bool>>(ctx,128);
                if(!body.TryGetValue("large",out bool large))throw new DeskError("글씨 크기를 선택하세요.");
                if(large)File.WriteAllText(reading,"large");else File.Delete(reading);
                return Json(new{large});
            }
            if(p=="/api/layout" && HttpMethods.IsPost(r.Method)){
                var view=(await Body<Dictionary<string,string>>(ctx,160)).GetValueOrDefault("layout");
                File.WriteAllText(pref,view=="classic"?"classic":"modern");
                return Json(new {ok=true});
            }
            if((p=="/api/practice"||p=="/api/practice-counter") && HttpMethods.IsPost(r.Method) && !demo && !quiet){
                var mode=p=="/api/practice-counter"?"--demo --counter":"--demo";
                Process.Start(new ProcessStartInfo(Environment.ProcessPath!,mode){UseShellExecute=false,CreateNoWindow=true});
                return Json(new {ok=true});
            }
            if(p=="/api/desk-folders"&&HttpMethods.IsPost(r.Method)){
                if(demo)throw new DeskError("연습 장부에서 초대할 수 없습니다.",403);
                return Json(await kits.Create(await Body<NetAction>(ctx,2048),manage,ShareCode,ctx.RequestAborted));
            }
            if(p=="/api/network" && HttpMethods.IsPost(r.Method)){
                if(demo)throw new DeskError("연습 장부에서는 공유하지 않습니다.");
                var cmd=await Body<NetAction>(ctx,8192);
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(cmd.Op=="use-local"&&ClientSetup())return Json(kits.ChooseLocal(cmd.Confirm,r.Headers["X-Desk-Instance"].ToString()));
                    if(cmd.Op=="start"&&PreparedCounter())throw DeskKits.Awaiting();
                    if(cmd.Op is "seat" or "test-seat"){
                        if(!ClientSetup())throw new DeskError("기본 장부에서 창구 폴더를 확인하세요.",403);
                        var seat=kits.Resolve(cmd);
                        cmd=cmd.Op=="test-seat"?seat with {Op="test-invitation",Confirm=true}:seat;
                    }
                    string? comparison=cmd.Op switch{
                        "connect"=>source.LocalCode(),"batch" or "invite"=>ShareCode(),_=>null
                    };
                    if(cmd.Op=="stop"){shift.Change(0);transfer.StopLookupSharing();}
                    if(cmd.Op=="batch")return Results.Bytes(net.CreateBatch(cmd,comparison),"application/zip","Haeju-invitations.zip");
                    var result=await net.Manage(cmd,Remote,comparison);
                    if(cmd.Op=="revoke"&&cmd.Id!=null)transfer.RevokeLookup(cmd.Id);
                    if(net.IsClient){portable.OnPaired();store.ForgetList();transfer.EndLive();}
                    return Json(result);
                }
                finally{manage.Release();}
            }
            if(p=="/api/calendar" && HttpMethods.IsGet(r.Method))return Json(DateTools.Month(r.Query["month"].ToString()));
            if(p=="/api/calendar" && HttpMethods.IsPost(r.Method))return Json(DateTools.ConvertDay(await Body<CalendarInput>(ctx,1000)));
            if(net.IsClient)return await net.Forward(ctx,store.LastCounter()?.Pending==true);
            if(HttpMethods.IsPost(r.Method)&&PreparedCounter())throw DeskKits.Awaiting();
            if(p.StartsWith("/api/bridge/",StringComparison.Ordinal)){
                if(demo)throw new DeskError("연습 장부에서는 실제 DB에 연결하지 않습니다.",403);
                // A Windows picker can stay open while staff continue working. Never
                // hold the database management lock across a human interaction.
                if(p=="/api/bridge/folder"&&HttpMethods.IsPost(r.Method)){
                    if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부를 다시 확인하세요.",409);
                    var result=await picker.External.Find(ctx.RequestAborted);
                    session.Check(header);
                    if(net.IsClient)throw new DeskError("주 PC에서만 전환할 수 있습니다.",403);
                    return Json(result);
                }
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(net.IsClient)throw new DeskError("주 PC에서만 전환할 수 있습니다.",403);
                    session.Check(header);
                    var result=await transfer.Handle(p,ctx);
                    if(p.StartsWith("/api/bridge/live-",StringComparison.Ordinal))session.Check(header);
                    return Json(result);
                }finally{manage.Release();}
            }
            if(p=="/api/books"&&!demo){
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(net.IsClient)throw new DeskError("주 PC에서만 가능합니다.",403);
                    if(HttpMethods.IsGet(r.Method))return Json(books.ListBooks());
                    if(HttpMethods.IsPost(r.Method))return Json(books.Handle(await Body<BookAction>(ctx,2048)));
                    return Results.NotFound();
                }finally{manage.Release();}
            }
            if(p=="/api/recover-copy"&&!demo){
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(net.IsClient||net.IsHosting||books.RecoverySource==null)throw new DeskError("공유하지 않는 새 복구 장부에서만 가능합니다.",403);
                    if(HttpMethods.IsGet(r.Method))return Json(books.Recover(store,null));
                    if(HttpMethods.IsPost(r.Method)){
                        if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("복구할 장부를 다시 확인하세요.",409);
                        var choice=await Body<RescueChoice>(ctx,1024);
                        var result=books.Recover(store,choice);
                        if(choice.Confirm)transfer.RestoredBook();
                        return Json(result);
                    }
                    return Results.NotFound();
                }finally{manage.Release();}
            }
            if(p=="/api/recovery"&&HttpMethods.IsPost(r.Method)){
                if(demo)throw new DeskError("연습 장부에서는 자동 복구 사본을 설정하지 않습니다.");
                var option=await Body<CopyChoice>(ctx,512);
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(net.IsClient)throw new DeskError("주 PC에서만 가능합니다.",403);
                    return Json(store.ChooseCopies(option));
                }finally{manage.Release();}
            }
            if(p=="/api/copies" && HttpMethods.IsGet(r.Method))return Json(store.CopiesList());
            if(p=="/api/copies" && HttpMethods.IsPost(r.Method)){
                var copy=await Body<ExportCopy>(ctx,2048);
                return Results.Bytes(store.ExportCheckpoint(copy.Name,copy.Password),"application/octet-stream","Haeju-recovery.kdb");
            }
            if(p=="/api/history" && HttpMethods.IsGet(r.Method))return Json(store.History());
            if(p=="/api/handover"&&HttpMethods.IsPost(r.Method)){
                var day=await Body<HandoverRequest>(ctx,512);
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(net.IsClient)throw new DeskError("주 PC에서만 창구를 대조할 수 있습니다.",403);
                    if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부를 다시 확인하세요.",409);
                    return Json(store.Handover(day.Day,net.ShiftStations()));
                }finally{manage.Release();}
            }
            if(p=="/api/office-check"&&HttpMethods.IsPost(r.Method)){
                if(demo||net.IsClient)throw new DeskError("실제 장부를 보관한 주 PC에서만 점검합니다.",403);
                if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부를 다시 확인하세요.",409);
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(net.IsClient)throw new DeskError("주 PC에서만 점검하세요.",403);
                    return Json(store.CheckOffice());
                }finally{manage.Release();}
            }
            if(p=="/api/backup-repeat"&&HttpMethods.IsPost(r.Method)){
                if(demo||net.IsClient)throw new DeskError("주 PC의 실제 장부에서만 반복 백업을 사용할 수 있습니다.",403);
                var repeat=await Body<RepeatCommand>(ctx,256);
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    session.Check(header);
                    if(net.IsClient||r.Headers["X-Desk-Instance"].ToString()!=store.Instance)
                        throw new DeskError("주 PC에서 장부를 다시 확인하세요.",409);
                    return Json(portable.Change(repeat,ctx.RequestAborted));
                }finally{manage.Release();}
            }
            if(p=="/api/backup-local"){
                if(demo||net.IsClient)throw new DeskError("주 PC의 실제 장부에서만 별도 보관합니다.",403);
                if(HttpMethods.IsGet(r.Method))return Json(store.CopyProof());
                if(!HttpMethods.IsPost(r.Method))return Results.NotFound();
                var request=await Body<PortableRequest>(ctx,2048);
                void Check(){
                    session.Check(header);
                    if(net.IsClient||r.Headers["X-Desk-Instance"].ToString()!=store.Instance)
                        throw new DeskError("주 PC의 현재 장부를 확인한 후 백업하세요.",409);
                }
                Check();
                return Json(await portable.Save(request,manage,Check,ctx.RequestAborted));
            }
            if(p=="/api/backup" && HttpMethods.IsPost(r.Method)){
                var pass=(await Body<Dictionary<string,string>>(ctx,1024)).GetValueOrDefault("password")??"";
                return Results.Bytes(store.Backup(pass),"application/octet-stream",$"Haeju-{Util.Now:yyyyMMdd-HHmmss}.kdb");
            }
            if(p=="/api/list-close"&&HttpMethods.IsPost(r.Method)){
                if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부를 다시 확인하세요.",409);
                return Json(store.CloseList(await Body<ListQuery>(ctx,2048)));
            }
            if((p=="/api/import" || p=="/api/restore") && HttpMethods.IsPost(r.Method)){
                if(!r.HasFormContentType)throw new DeskError("파일을 선택해 주세요.");
                if(p=="/api/restore"){
                    var size=ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
                    if(size!=null&&!size.IsReadOnly)size.MaxRequestBodySize=Import.ArchiveLimit+1048576;
                }
                var form=await r.ReadFormAsync(new Microsoft.AspNetCore.Http.Features.FormOptions{
                    MultipartBodyLengthLimit=p=="/api/restore"?Import.ArchiveLimit:100L*1024*1024
                },ctx.RequestAborted);
                var file=form.Files.GetFile("file")??throw new DeskError("파일이 없습니다.");
                bool confirm=form["confirm"]=="yes";using var mem=new MemoryStream();
                await file.CopyToAsync(mem,ctx.RequestAborted);var bytes=mem.ToArray();
                if(p=="/api/restore"){
                    await manage.WaitAsync(ctx.RequestAborted);
                    try{
                        if(net.IsClient)throw new DeskError("주 PC에서만 가능합니다.",403);
                        if(confirm&&net.IsHosting)throw new DeskError("자료 복원 전에 PC 공유를 중지해 주세요.");
                        if(confirm&&form["fingerprint"].ToString() is {Length:>0} digest&&
                            !Util.Eq(digest,Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes))))
                            throw new DeskError("미리 보기한 백업과 다릅니다. 다시 확인하세요.",409);
                        var result=store.Restore(bytes,form["password"].ToString(),confirm);
                        if(confirm)transfer.RestoredBook();
                        return Json(result);
                    }finally{manage.Release();}
                }
                var plan=Import.Parse(bytes,Path.GetExtension(file.FileName).TrimStart('.').ToLowerInvariant());
                if(confirm&&!demo&&plan.Format.StartsWith("SQL",StringComparison.Ordinal))
                    throw new DeskError("금강 SQL 백업은 전환 모드에서 장부와 자료 범위를 대조한 후 반영하세요.",409);
                if(confirm && plan.Fingerprint!=form["fingerprint"].ToString())throw new DeskError("미리 본 파일과 다릅니다. 다시 확인해 주세요.");
                var expected=long.TryParse(form["version"],out var ver)?ver:-1;
                await manage.WaitAsync(ctx.RequestAborted);
                try{
                    if(net.IsClient)throw new DeskError("주 PC에서만 가능합니다.",403);
                    if(plan.Directory!=null){
                        if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부를 다시 확인하세요.",409);
                        if(confirm&&form["reference"]!="yes")throw new DeskError("임시 명부 사용 범위를 확인하세요.");
                        return Json(store.OpenList(plan,confirm,expected,form["replace"].ToString(),form["shareList"]=="yes"));
                    }
                    if(form["reference"]=="yes"||form["onlyList"]=="yes")throw new DeskError("금강 신도·축원문·기도·영가 리스트를 선택하세요. 일반 명부는 자료 관리에서 열어 주세요.");
                    if(plan.Sheet!=null&&r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부를 다시 확인하세요.",409);
                    return Json(store.Import(plan,"주 PC",confirm,expected,form["holdOthers"]=="yes"));
                }finally{manage.Release();}
            }
            return await Data(ctx,"주 PC",true);
        }));
        return app;
    }
    async Task<IResult> Data(HttpContext ctx,string actor,bool admin,bool counterOnly=false,bool maskContacts=false)
    {
        var r=ctx.Request;
        if(r.Path=="/api/state" && HttpMethods.IsGet(r.Method)){
            var since=long.TryParse(r.Query["since"],out var s)?s:-1;
            bool attention=primaryBridge?.Attention==true;
            if(int.TryParse(r.Query["limit"],out int limit))return Json(store.SyncPage(since,r.Query["instance"],admin,limit,maskContacts,attention));
            return Json(store.State(since,r.Query["instance"],admin,maskContacts,attention));
        }
        if(r.Path=="/api/check-receipts"&&HttpMethods.IsPost(r.Method)){
            if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부를 다시 확인하세요.",409);
            return Json(store.CompareReceipts(await Body<TrailMatch>(ctx,20000)));
        }
        if(r.Path=="/api/list-find"&&HttpMethods.IsPost(r.Method)){
            if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부를 다시 확인하세요.",409);
            return Json(store.SearchList(await Body<ListQuery>(ctx,2048),admin,maskContacts));
        }
        if(r.Path=="/api/work" && HttpMethods.IsPost(r.Method)){
            if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부가 바뀌었습니다. 새로 고침해 주세요.",409);
            var command=await Body<Work>(ctx);
            if(counterOnly&&command.Op is not ("counter" or "lookupCounter"))
                throw new DeskError("간편 접수 입력 창구입니다. 간편 창구에서 신도 등록과 접수·수납을 이용하세요.",403);
            return Json(store.Execute(command,actor,admin));
        }
        if(r.Path=="/api/save" && HttpMethods.IsPost(r.Method)){
            if(r.Headers["X-Desk-Instance"].ToString()!=store.Instance)throw new DeskError("장부가 바뀌었습니다. 새로 고침해 주세요.",409);
            var entry=await Body<Entry>(ctx);
            if(counterOnly&&(entry.Op!="save"||entry.Row is not {Kind:"member",Id:"",Rev:0,Deleted:false}||entry.Paid!=0))
                throw new DeskError("이 창구는 신도 등록과 간편 접수·수납만 할 수 있습니다. 수정과 취소는 주 PC에 문의하세요.",403);
            return Json(store.Save(entry,actor,admin));
        }
        return Results.NotFound();
    }
    public Task Remote(HttpContext ctx)=>Response(ctx,async ()=>{
        if(!ctx.Request.IsHttps)throw new DeskError("암호화된 연결이 필요합니다.",403);
        ctx.Response.Headers[ReleaseInfo.Header]=ReleaseInfo.Version;
        if(!ctx.Request.Path.StartsWithSegments(ReleaseInfo.Route,StringComparison.Ordinal,out var route)){
            net.Authorize(ctx.Request.Headers.Authorization.ToString(),false);
            throw ReleaseInfo.Different();
        }
        ctx.Request.Path=route;
        if(ctx.Request.Path=="/api/invitation" && HttpMethods.IsPost(ctx.Request.Method))
            return Json(net.InspectInvitation(ctx.Request.Headers.Authorization.ToString()));
        if(ctx.Request.Path=="/api/enroll" && HttpMethods.IsPost(ctx.Request.Method))
            return Json(net.Enroll(ctx.Request.Headers.Authorization.ToString(),ctx.Request.Headers["X-Haeju-Source"].ToString()));
        var who=net.Authorize(ctx.Request.Headers.Authorization.ToString(),pending:ctx.Request.Headers["X-Haeju-Pending"].ToString());
        if(who==null)throw new DeskError("이 PC의 연결이 해제되었습니다. 주 PC에 새 초대 파일을 요청해 주세요.",403);
        if(ctx.Request.Path=="/api/pairing"&&HttpMethods.IsGet(ctx.Request.Method))return Json(new Sharing.PairStatus(who.Name,who.ViewOnly,who.CounterOnly,who.MaskContacts));
        if(ctx.Request.Path=="/api/live-desk"&&HttpMethods.IsPost(ctx.Request.Method)){
            if(demo||primaryBridge is not { } transfer||!net.MayUseLookup(who.Id))
                throw new DeskError("이 창구에는 금강 원본 조회 권한이 없습니다.",403);
            if(ctx.Request.Headers["X-Desk-Instance"].ToString()!=store.Instance)
                throw new DeskError("장부를 다시 확인하세요.",409);
            return Json(await transfer.DeskLookup(who.Id,await Body<LiveQuestion>(ctx,1024),ctx.RequestAborted));
        }
        if(who.ViewOnly&&!HttpMethods.IsGet(ctx.Request.Method)&&ctx.Request.Path!="/api/list-find")throw new DeskError("조회 전용 창구입니다. 주 PC에 문의하세요.",403);
        return await Data(ctx,who.Name,false,who.CounterOnly,who.MaskContacts);
    });
}
