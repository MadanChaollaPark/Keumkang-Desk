using System.Security.Cryptography;
using System.Text.Json;

namespace KeumkangDesk;

internal sealed record ApplyTransfer(string Ticket,string[]? Accept=null,bool Remember=false,int Minutes=0,bool CheckedDate=false,bool Recheck=false,bool ConfirmMatches=false);
internal sealed record IssueQuery(string Ticket,int Page=1,string? Term=null,bool Selectable=false);
internal sealed record ExportCopy(string Name,string Password);

// This object is owned by the main desk and invoked under the shared management gate.
// The client can request a fresh read, never supply SQL or a file path.
internal sealed partial class BridgeManager(Store store,SourceLocator locator,BackupPicker picker,LocalSession screen,Sharing network)
{
    sealed record Pending(string Ticket,DateTime Expires,BridgeBatch Preview,SourceInput? Input);
    Pending? pending;
    volatile int minutes;
    volatile string? issue;
    volatile string? next;
    volatile bool checking;
    volatile bool manualWarning;
    volatile SourceCheck? lastCheck;
    // The shared view gets only a warning bit, with no connection error or account data.
    public bool Attention=>manualWarning||issue!=null||lastCheck?.Changed==true;
    DateTime due;
    static bool Interval(int n)=>n is 0 or 5 or 15 or 30 or 60;
    void Schedule(int n){
        minutes=Interval(n)?n:0;
        due=DateTime.UtcNow.AddMinutes(minutes);
        next=minutes==0?null:due.AddHours(9).ToString("yyyy-MM-dd HH:mm:ss",System.Globalization.CultureInfo.InvariantCulture);
    }
    public object Options()=>new {saved=File.Exists(SavedPath),minutes,issue,next,checking,lastCheck,attention=Attention,live=LiveOptions()};
    public async Task Run(SemaphoreSlim manage,Func<bool> primary,CancellationToken ct)
    {
        if(File.Exists(SavedPath)&&store.SourceInfo?.Mode=="db"){
            try{
                var saved=Load();
                if(saved.ExpectedSite==store.SourceInfo.Site)lastCheck=saved.PendingCheck;
                Schedule(saved.Minutes);
            }
            catch(DeskError ex){issue=ex.Message;}
        }
        using var timer=new PeriodicTimer(TimeSpan.FromSeconds(10));
        try{
            while(await timer.WaitForNextTickAsync(ct)){
                if(!await manage.WaitAsync(0,ct))continue;
                try{
                    Expire();
                    if(primary()&&pending==null)store.DailyCopy();
                    if(pending!=null||minutes==0||DateTime.UtcNow<due||!primary())continue;
                    checking=true;
                    var input=Load();
                    if(input.Minutes!=minutes||store.SourceInfo?.Mode!="db"||store.SourceInfo.Site!=input.ExpectedSite)
                        throw new DeskError("저장한 설정과 장부가 다릅니다. 전환 모드에서 연결을 확인하세요.",409);
                    var source=await MySqlSource.Read(input.Resolve(locator),ct);
                    ct.ThrowIfCancellationRequested();
                    var result=store.CheckScheduled(source);
                    lastCheck=result;
                    manualWarning=false;
                    issue=null;
                    Schedule(result.Conflict?0:minutes);
                    // Retain a pending review across restarts, without persisting
                    // a snapshot, ticket, member names or any source values.
                    if(result.Changed||input.PendingCheck!=null)
                        Save(input,source.Site,minutes);
                }catch(DeskError ex){
                    issue=ex.Message;
                    Schedule(ex.Status is 503 or 504?minutes:0);
                    if(minutes==0)PersistPause();
                }catch(OperationCanceledException) when(ct.IsCancellationRequested){break;}
                catch{issue="자동 확인을 중지했습니다. 전환 모드에서 직접 확인하세요.";Schedule(0);PersistPause();}
                finally{checking=false;manage.Release();}
            }
        }catch(OperationCanceledException) when(ct.IsCancellationRequested){}
        finally{pending=null;}
    }
    void PersistPause(){
        try{
            var settings=Load();
            if(settings.ExpectedSite!=null)Save(settings,settings.ExpectedSite,0);
        }catch{issue="갱신 중지 설정을 저장하지 못했습니다. 다시 열기 전에 연결 정보를 지우세요.";}
    }
    string SavedPath=>Path.Combine(store.Folder,"source.dpapi");
    static readonly byte[] Entropy="Haeju.MySqlSource.v1"u8.ToArray();
    public object Status(){
        Expire();
        return new {saved=File.Exists(SavedPath),info=store.SourceInfo,options=Options()};
    }
    void Expire(){
        if(pending!=null&&pending.Expires<DateTime.UtcNow)pending=null;
        ExpireLive();
    }
    void Save(SourceInput input,string site,int interval)
    {
        if(input.AllowInstalledLegacy||input.SessionId!=null)throw LiveCannotSave();
        // For an installed source store only the choice and expected site, never a copy of db.ini.
        if(input.Installed)input=new SourceInput{Installed=true,Scope=input.Scope,LocalPlain=input.LocalPlain,Pin=input.Pin};
        input.ExpectedSite=site;input.Minutes=interval;
        input.PendingCheck=lastCheck is {Changed:true} review?review:null;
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
    object HoldFile(ImportPlan plan,string scope,bool link)
    {
        string site=store.SourceInfo?.Site??"FILE"+Util.Dig(store.Instance);
        if(link){
            var source=locator.ReadAddress();
            var expected=Import.DatabaseIdentity(source.Database);
            if(plan.DatabaseTag!=null&&!Util.Eq(expected,plan.DatabaseTag))
                throw new DeskError("백업에 기록된 장부 이름이 설치된 금강 설정과 다릅니다. 여러 PC 대조를 확인하고 별도 장부에서 검토하세요.",409);
            plan=plan with {DatabaseTag=expected};
            site=SourceLocator.SourceId(source.Server,source.Port,source.Database);
        }
        plan.Warnings.Insert(0,"파일은 금강 서버의 현재 상태와 다를 수 있습니다. 원본 장부와 백업 일자를 확인하세요.");
        return Hold(new LegacySnapshot(plan,site,scope,Util.Stamp(),false,false),null);
    }
    // Apply a per-session salt so comparisons cannot be used as a permanent
    // cross-office identifier. Report counts and dates only. Do not stage
    // records, replace a pending preview or connect to any server here.
    readonly string comparisonSalt=Util.Secret();
    string FileProof(ImportPlan plan,string scope)=>Util.Dig(comparisonSalt+"|"+scope+"|"+plan.Fingerprint);
    object CompareCopy(ImportPlan plan,string scope)
    {
        var known=store.SourceInfo?.DatabaseTag;
        return new {
            scope,proof=FileProof(plan,scope),plan.Format,plan.DumpedAt,plan.Incomplete,
            databaseGroup=plan.DatabaseTag==null?null:Util.Dig(comparisonSalt+"|db|"+plan.DatabaseTag),
            different=known!=null&&plan.DatabaseTag!=null&&!Util.Eq(known,plan.DatabaseTag),
            issues=plan.Coverage?.Issues??0,reviewHeads=plan.HeadReview.Count,
            people=plan.Rows.Count(r=>r.Kind=="member"),
            families=plan.Rows.Count(r=>r.Kind=="member"&&r.Link==null),
            events=plan.Rows.Count(r=>r.Category=="이전 행사"),
            lastEvent=plan.Rows.Where(r=>r.Category=="이전 행사").Select(r=>r.Day).Max(StringComparer.Ordinal),
            ledger=plan.Rows.Count(r=>r.Category=="이전 회계"&&r.ReviewNote==null),
            lastEntry=plan.Rows.Where(r=>r.Category=="이전 회계"&&r.ReviewNote==null).Select(r=>r.Day).Max(StringComparer.Ordinal),
            review=plan.Rows.Count(r=>r.ReviewNote!=null)
        };
    }
    object PreviewCopy(ImportPlan plan,string scope,bool link,string? compared)
    {
        if(compared!=null&&!Util.Eq(compared,FileProof(plan,scope)))
            throw new DeskError("대조한 뒤 파일 또는 읽을 범위가 달라졌습니다. 백업끼리 대조를 다시 해 주세요.",409);
        return HoldFile(plan,scope,link);
    }
    public async Task<object> Handle(string path,HttpContext ctx)
    {
        Expire();
        if(path=="/api/bridge/status"&&HttpMethods.IsGet(ctx.Request.Method))return Status();
        if(path=="/api/bridge/backups"&&HttpMethods.IsGet(ctx.Request.Method))return picker.List(ctx.Request.Query["configured"]=="1");
        if(!HttpMethods.IsPost(ctx.Request.Method))throw new DeskError("올바른 요청이 아닙니다.");
        if(ctx.Request.Headers["X-Desk-Instance"].ToString()!=store.Instance)
            throw new DeskError("해주 장부가 변경되었습니다. 새로 고침해 주세요.",409);
        switch(path){
            case "/api/bridge/issues":{
                var query=await DeskServer.Body<IssueQuery>(ctx,2048);
                if(pending==null||query.Ticket==null||!Util.Eq(query.Ticket,pending.Ticket))
                    throw new DeskError("미리 보기가 만료되었습니다. 새로 읽은 뒤 다시 확인하세요.",409);
                return pending.Preview.IssuePage(query);
            }
            case "/api/bridge/inspect":{
                var inspect=await DeskServer.Body<InspectSource>(ctx,2048);
                if(pending==null||inspect.Ticket==null||!Util.Eq(inspect.Ticket,pending.Ticket))
                    throw new DeskError("미리 보기가 만료되었습니다. 새로 읽은 뒤 다시 확인하세요.",409);
                return SourceProof.Inspect(pending.Preview.Source.Plan.Rows,inspect);
            }
            case "/api/bridge/check":{
                var input=await DeskServer.Body<SourceInput>(ctx,8192);
                return await OfferLive(input,ctx.RequestAborted);
            }
            case "/api/bridge/live-open":return await OpenLive(ctx);
            case "/api/bridge/live-share":return GrantLookup(await DeskServer.Body<LiveShare>(ctx,4096));
            case "/api/bridge/live-close":{
                var command=await DeskServer.Body<LiveAction>(ctx,1024);
                RequireLive(command.Id);
                EndLive();
                return new{ok=true};
            }
            case "/api/bridge/live-preview":return await PreviewLive(ctx);
            case "/api/bridge/live-find":
                return await FindLive(await DeskServer.Body<LiveQuestion>(ctx,1024),ctx.RequestAborted);
            case "/api/bridge/preview":
            case "/api/bridge/refresh":{
                pending=null;
                bool refresh=path.EndsWith("refresh",StringComparison.Ordinal);
                try{
                    var input=refresh?Load():await DeskServer.Body<SourceInput>(ctx,8192);
                    var resolved=input.Resolve(locator);
                    if(store.SourceInfo is { } previous&&previous.Site!=resolved.Site()&&!previous.Site.StartsWith("FILE",StringComparison.Ordinal))
                        throw new DeskError("이 장부와 다른 금강 연결입니다. 장부 코드를 먼저 확인하세요.",409);
                    var source=await MySqlSource.Read(resolved,ctx.RequestAborted);
                    return Hold(source,input);
                }catch(DeskError) when(refresh){
                    // A later preview alone does not advance what the desks use.
                    if(store.SourceInfo?.Mode=="db")manualWarning=true;
                    throw;
                }
            }
            case "/api/bridge/location":return picker.Location(await DeskServer.Body<PickBackup>(ctx,2048));
            case "/api/bridge/compare-pick":
            case "/api/bridge/pick":{
                bool comparing=path=="/api/bridge/compare-pick";
                if(!comparing)pending=null;
                var choice=await DeskServer.Body<PickBackup>(ctx,2048);
                var plan=picker.Open(choice);
                return comparing?CompareCopy(plan,choice.Scope):PreviewCopy(plan,choice.Scope,choice.Installed,choice.Compared);
            }
            case "/api/bridge/compare-file":
            case "/api/bridge/file":{
                bool comparing=path=="/api/bridge/compare-file";
                if(!comparing)pending=null;
                var r=ctx.Request;
                if(!r.HasFormContentType)throw new DeskError("금강 SQL 백업을 선택해 주세요.");
                var max=ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
                if(max!=null&&!max.IsReadOnly)max.MaxRequestBodySize=Import.ArchiveLimit+1048576;
                var options=new Microsoft.AspNetCore.Http.Features.FormOptions{MultipartBodyLengthLimit=Import.ArchiveLimit};
                var form=await r.ReadFormAsync(options,ctx.RequestAborted);
                if(comparing&&form["compare"]!="yes")throw new DeskError("선택한 백업 대조를 확인하세요.");
                var file=form.Files.GetFile("file")??throw new DeskError("금강 SQL 백업을 선택하세요.");
                using var stream=file.OpenReadStream();
                string scope=form.ContainsKey("scope")?form["scope"].ToString():"all";
                if(!SourceScope.Valid(scope))throw new DeskError("읽을 자료와 대상 연도를 확인하세요.");
                var plan=Import.ReadBackup(stream,file.FileName,scope);
                return comparing?CompareCopy(plan,scope):PreviewCopy(plan,scope,form["installed"]=="yes",form.ContainsKey("compared")?form["compared"].ToString():null);
            }
            case "/api/bridge/match":{
                var request=await DeskServer.Body<MatchRequest>(ctx,65536);
                if(pending==null||request.Ticket==null||!Util.Eq(request.Ticket,pending.Ticket))
                    throw new DeskError("대조 시간이 지났습니다. 원본을 다시 열어 주세요.",409);
                var next=store.PlanMatches(pending.Preview,request.Keys);
                pending=pending with {Ticket=Util.Id(),Preview=next};
                return next.Present(pending.Ticket);
            }
            case "/api/bridge/review":{
                var request=await DeskServer.Body<ApplyTransfer>(ctx,1024);
                if(pending==null||request.Ticket==null||!Util.Eq(request.Ticket,pending.Ticket))
                    throw new DeskError("대조 시간이 지났습니다. 원본을 다시 열어 주세요.",409);
                var next=store.Prepare(pending.Preview.Source);
                // The same source snapshot keeps its original expiry. A fresh
                // ticket prevents a stale tab from committing old selections.
                pending=pending with {Ticket=Util.Id(),Preview=next};
                return next.Present(pending.Ticket);
            }
            case "/api/bridge/apply":{
                var action=await DeskServer.Body<ApplyTransfer>(ctx,65536);
                if(pending==null||action.Ticket==null||!Util.Eq(action.Ticket,pending.Ticket))
                    throw new DeskError("미리 보기가 만료되었습니다. 새로 읽은 뒤 다시 확인하세요.",409);
                var item=pending;
                if(item.Input?.SessionId is { } sessionId){
                    try{ResolveLive(RequireLive(sessionId));}
                    catch(DeskError){EndLive();throw;}
                    if(action.Remember||action.Minutes!=0)throw LiveCannotSave();
                    if(File.Exists(SavedPath))throw SavedConnection();
                }
                if(!Interval(action.Minutes)||action.Minutes!=0&&(!action.Remember||item.Input==null||!item.Preview.Source.Consistent))
                    throw new DeskError("일정한 간격으로 읽으려면 연결을 저장하고 읽기 조건을 확인하세요.");
                if(item.Preview.Matches.Count>0&&!action.ConfirmMatches)
                    throw new DeskError("연결할 신도번호와 가구를 확인하세요.",409);
                if(item.Preview.ReviewDate&&!action.CheckedDate)
                    throw new DeskError("백업 완료 시각과 이전 자료의 차이를 확인한 뒤 반영해 주세요.",409);
                var result=store.Apply(item.Preview,new HashSet<string>(action.Accept??[],StringComparer.Ordinal),recheck:action.Recheck);
                pending=null;
                string? warning=null;
                issue=null;manualWarning=false;lastCheck=null;Schedule(0);
                if(item.Input?.SessionId==null)EndLive();
                try{
                    if(item.Input!=null&&action.Remember){
                        Save(item.Input,item.Preview.Source.Site,action.Minutes);
                        Schedule(action.Minutes);
                    }else if(item.Input?.SessionId==null&&File.Exists(SavedPath)){
                        if(item.Input!=null)File.Delete(SavedPath);
                        else Save(Load(),item.Preview.Source.Site,0);
                    }
                }catch{issue=warning="자료는 반영했습니다. 연결 설정을 저장하지 못했습니다. 다시 확인하세요.";}
                return new {result,warning};
            }
            case "/api/bridge/pause":{
                Schedule(0);
                if(File.Exists(SavedPath)&&store.SourceInfo is { } info)Save(Load(),info.Site,0);
                return new{ok=true};
            }
            case "/api/bridge/forget":
                EndLive();Schedule(0);issue=null;lastCheck=null;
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
