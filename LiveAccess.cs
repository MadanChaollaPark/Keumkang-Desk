namespace KeumkangDesk;

internal sealed record LiveOffer(string Ticket,string Code,string Scope,bool Legacy);
internal sealed record LiveAction(string? Id=null,string? Ticket=null,bool ConfirmRisk=false);
internal sealed record LiveStatus(string Id,string Code,string Scope,string Until,bool Legacy,bool Large,bool Consistent)
{
    public string[]? Desks {get;init;}
}

// Only the main Windows screen can accept an offer. Never retain a password,
// a raw address, or a grant to use an old connection in the book or on disk.
internal sealed partial class BridgeManager
{
    sealed record Proposal(LiveOffer Offer,SourceInput Input,DateTime Until,string Book,long Generation);
    sealed record LiveSession(LiveStatus Status,SourceInput Input,DateTime Until,string Book,long Generation);
    Proposal? proposal;
    volatile LiveSession? live;
    static DeskError LiveExpired()=>new("금강 조회 시간이 지났거나 설정이 달라졌습니다. ‘금강 실시간 조회’에서 다시 확인하세요.",409);
    static DeskError LiveCannotSave()=>new("이번 연결은 저장하거나 자동으로 갱신할 수 없습니다. 필요할 때 직접 읽어 주세요.",409);
    static DeskError SavedConnection()=>new("저장된 연결이 있습니다. ‘지금 갱신’을 사용하세요. 기존 금강 방식이 꼭 필요하면 먼저 저장한 연결 정보를 확인하고 지워 주세요.",409);
    bool Valid(DateTime until,string book,long generation)=>
        DateTime.UtcNow<until&&book==store.Instance&&generation==screen.Generation;
    LiveStatus? LiveOptions()=>live is { } current&&Valid(current.Until,current.Book,current.Generation)?
        current.Status with {Desks=grants.Where(kv=>kv.Value.Session==current).Select(kv=>kv.Key).ToArray()}:null;
    // Restore can replace an empty book without changing the Windows folder
    // or its instance ID. An earlier offer or preview must not follow it.
    internal void RestoredBook()
    {
        EndLive();pending=null;
        manualWarning=false;issue=null;Schedule(0);
    }
    internal void EndLive()
    {
        proposal=null;
        live=null;
        StopLookupSharing();
        selections.Clear();
        if(pending?.Input?.SessionId!=null)pending=null;
    }
    void ExpireLive()
    {
        if(live is { } current&&!Valid(current.Until,current.Book,current.Generation))EndLive();
        if(proposal is { } p&&!Valid(p.Until,p.Book,p.Generation))proposal=null;
        if(selections.Count!=0&&selections.Values.All(x=>x.Until<=DateTime.UtcNow))selections.Clear();
    }
    async Task<Readiness> OfferLive(SourceInput input,CancellationToken ct)
    {
        proposal=null;
        var book=store.Instance;
        var generation=screen.Generation;
        var check=await Readiness.Check(input,locator,ct,store.SourceInfo);
        if(check.InstalledMatch is not { } target||!input.Installed)return check;
        if(target.Legacy&&File.Exists(SavedPath))return check with{Message=check.Message+" "+SavedConnection().Message};
        if(book!=store.Instance||generation!=screen.Generation)throw LiveExpired();
        var offer=new LiveOffer(Util.Secret(),SourceLocator.ShortCode(target.Site),input.Scope,target.Legacy);
        var choice=new SourceInput{Installed=true,Scope=input.Scope,Pin=input.Pin,ExpectedSite=target.Site,
            ExpectedLogin=target.Login,SessionId=Util.Id(),AllowInstalledLegacy=target.Legacy};
        proposal=new(offer,choice,DateTime.UtcNow.AddMinutes(3),book,generation);
        return check with{Offer=offer};
    }
    async Task<object> OpenLive(HttpContext ctx)
    {
        var action=await DeskServer.Body<LiveAction>(ctx,1024);
        var p=proposal;
        if(p==null||action.Ticket==null||!Util.Eq(action.Ticket,p.Offer.Ticket)||
           !Valid(p.Until,p.Book,p.Generation))throw LiveExpired();
        if(p.Offer.Legacy){
            if(!action.ConfirmRisk)throw new DeskError("금강 연결이 암호화되지 않습니다. 전송 위험을 확인해 주세요.",409);
            if(File.Exists(SavedPath))throw SavedConnection();
        }
        proposal=null;
        var check=await Readiness.Check(p.Input,locator,ctx.RequestAborted,store.SourceInfo);
        ctx.RequestAborted.ThrowIfCancellationRequested();
        if(!Valid(p.Until,p.Book,p.Generation))throw LiveExpired();
        if(!check.Ready)return new{check};
        bool legacy=check.Connection=="legacy";
        if(legacy&&!p.Offer.Legacy)throw LiveExpired();
        // If TLS became available between the two checks, forget any exception.
        p.Input.AllowInstalledLegacy=legacy;
        var until=DateTime.UtcNow.AddHours(8);
        var status=new LiveStatus(p.Input.SessionId!,p.Offer.Code,p.Offer.Scope,
            until.AddHours(9).ToString("yyyy-MM-dd HH:mm",System.Globalization.CultureInfo.InvariantCulture),
            legacy,check.Large,check.Consistent);
        EndLive();
        live=new(status,p.Input,until,p.Book,p.Generation);
        return new{check,live=LiveOptions()};
    }
    LiveSession RequireLive(string? id)
    {
        var lease=live;
        if(lease==null||id==null||!Util.Eq(id,lease.Status.Id)||
           !Valid(lease.Until,lease.Book,lease.Generation))throw LiveExpired();
        if(lease.Status.Legacy&&File.Exists(SavedPath))throw SavedConnection();
        return lease;
    }
    SourceInput ResolveLive(LiveSession lease)
    {
        var target=lease.Input.Resolve(locator);
        if(store.SourceInfo is { } prior&&
           ((!prior.Site.StartsWith("FILE",StringComparison.Ordinal)&&prior.Site!=target.Site())||
             prior.DatabaseTag!=null&&prior.DatabaseTag!=Import.DatabaseIdentity(target.Database)))throw LiveExpired();
        return target;
    }
    // A details request must refer to a recent result from this screen. Hold
    // only the household key and a digest for detecting a renamed/moved hit.
    sealed record Selection(string Code,string Table,string Digest,DateTime Until);
    readonly Dictionary<string,Selection> selections=new(StringComparer.Ordinal);
    static string Anchor(string table,Dictionary<string,string> row)
    {
        string field=table=="sindo1"?"daeju":table=="youngga"?"yirum":"irum";
        return Util.Dig(row.GetValueOrDefault(field,"")+"\n"+row.GetValueOrDefault("birum",""));
    }
    async Task<LivePage> FindLive(LiveQuestion q,CancellationToken ct,Dictionary<string,Selection>? remote=null)
    {
        var choices=remote??selections;
        var lease=RequireLive(q.Id);
        var mode=q.Mode??"";
        var term=Util.Clean(q.Term,64);
        Selection? selection=null;
        if(mode=="family"){
            if(q.Pick==null||!choices.TryGetValue(q.Pick,out selection)||selection.Until<=DateTime.UtcNow)
                throw new DeskError("먼저 금강에서 신도를 다시 찾은 뒤 가구를 선택하세요.",409);
            term=selection.Code;
        }else{
            if(term==null||term.Any(char.IsControl)||mode is not ("name" or "number" or "spirit" or "phone"))
                throw new DeskError("이름, 법명, 가구번호 또는 전화 끝 네 자리를 입력하세요.");
            if(mode is "name" or "spirit"&&term.Length<2)
                throw new DeskError("이름이나 법명을 두 글자 이상 입력하세요.");
            if(mode=="phone"&&(term.Length!=4||!term.All(char.IsAsciiDigit)))
                throw new DeskError("전화번호의 마지막 네 자리만 입력하세요.");
        }
        LivePage result;
        try{result=await MySqlSource.Lookup(ResolveLive(lease),mode,term,ct);}
        catch(DeskError error) when(error.Status is 403 or 503 or 504){
            // A paired lookup can be the first indication of an outage. Warn
            // all desks without replacing the last reviewed transfer or its date.
            if(live==lease&&store.SourceInfo is {Mode:"db"} previous&&previous.Site==lease.Input.ExpectedSite)
                manualWarning=true;
            throw;
        }
        RequireLive(q.Id);
        if(selection!=null){
            if(result.Groups.Any(group=>group.Rows.Any(r=>r["mcode"]!=selection.Code))||
                !result.Groups.Any(group=>group.Table==selection.Table&&group.Rows.Any(r=>Anchor(group.Table,r)==selection.Digest)))
                throw new DeskError("검색한 분의 자료가 달라졌거나 가구에서 확인되지 않습니다. 다시 검색하세요.",409);
        }else{
            choices.Clear();
            foreach(var group in result.Groups)
                foreach(var row in group.Rows){
                    var key=Util.Id();
                    choices[key]=new(row["mcode"],group.Table,Anchor(group.Table,row),DateTime.UtcNow.AddMinutes(5));
                    row["pick"]=key;
                }
        }
        return result;
    }
    async Task<object> PreviewLive(HttpContext ctx)
    {
        var action=await DeskServer.Body<LiveAction>(ctx,1024);
        var lease=RequireLive(action.Id);
        if(File.Exists(SavedPath))throw SavedConnection();
        pending=null;
        try{
            var source=await MySqlSource.Read(ResolveLive(lease),ctx.RequestAborted);
            ctx.RequestAborted.ThrowIfCancellationRequested();
            RequireLive(action.Id);
            return Hold(source with{SessionRead=true},lease.Input);
        }catch(DeskError){
            if(store.SourceInfo?.Mode=="db")manualWarning=true;
            throw;
        }
    }
}
