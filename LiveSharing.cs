namespace KeumkangDesk;

internal sealed record LiveShare(string? Id,string[]? Desks,bool Confirm=false);

// An authenticated desk receives only a per-desk lookup handle. The primary
// alone owns the installed connection, consent, review, and import endpoints.
internal sealed partial class BridgeManager
{
    sealed class DeskGrant(LiveSession session)
    {
        public readonly LiveSession Session=session;
        public readonly string Handle=Util.Id();
        public readonly SemaphoreSlim Gate=new(1,1);
        public readonly Dictionary<string,Selection> Matches=new(StringComparer.Ordinal);
    }
    readonly SemaphoreSlim lookupSlots=new(3,3);
    // Only the local management gate publishes new maps. Readers never mutate
    // an existing map. One busy desk must not block disconnect or local writes.
    volatile Dictionary<string,DeskGrant> grants=new(StringComparer.Ordinal);
    internal void StopLookupSharing()=>grants=new(StringComparer.Ordinal);
    internal void RevokeLookup(string id)
    {
        var remaining=new Dictionary<string,DeskGrant>(grants,StringComparer.Ordinal);
        remaining.Remove(id);grants=remaining;
    }
    object GrantLookup(LiveShare request)
    {
        var current=RequireLive(request.Id);
        if(request.Desks==null||request.Desks.Length>50||request.Desks.Any(id=>!Util.IsId(id)||!network.MayUseLookup(id)))
            throw new DeskError("같은 장부를 사용하는 일반 창구만 선택하세요. PC 연결과 권한을 확인하세요.",409);
        if(request.Desks.Length!=0&&!request.Confirm)
            throw new DeskError("선택한 창구의 금강 원본 조회를 확인하세요.",409);
        var allowed=new Dictionary<string,DeskGrant>(StringComparer.Ordinal);
        foreach(var id in request.Desks.Distinct(StringComparer.Ordinal)){
            allowed[id]=grants.TryGetValue(id,out var grant)&&grant.Session==current?grant:new DeskGrant(current);
        }
        grants=allowed;
        return new{live=LiveOptions()};
    }
    DeskGrant? ActiveGrant(string peer)
    {
        if(!grants.TryGetValue(peer,out var grant)||grant.Session!=live||
           !Valid(grant.Session.Until,grant.Session.Book,grant.Session.Generation)||!network.MayUseLookup(peer))return null;
        return grant;
    }
    static DeskError ClosedDesk()=>new("금강 원본 조회가 종료되었습니다. 주 PC에서 이 창구의 허용 상태를 확인하세요.",409);
    internal async Task<object> DeskLookup(string peer,LiveQuestion q,CancellationToken ct)
    {
        var grant=ActiveGrant(peer);
        if(q.Mode=="status")return new{live=grant==null?null:grant.Session.Status with{Id=grant.Handle,Desks=null}};
        if(grant==null||q.Id==null||!Util.Eq(grant.Handle,q.Id))throw ClosedDesk();
        if(!grant.Gate.Wait(0))throw new DeskError("이 창구의 이전 조회가 끝나면 다시 시도하세요.",429);
        try{
            if(!await lookupSlots.WaitAsync(TimeSpan.FromSeconds(12),ct))
                throw new DeskError("다른 창구의 조회가 많습니다. 잠시 뒤에 다시 시도하세요.",429);
            try{
                if(ActiveGrant(peer)!=grant)throw ClosedDesk();
                var result=await FindLive(q with{Id=grant.Session.Status.Id},ct,grant.Matches);
                ct.ThrowIfCancellationRequested();
                if(ActiveGrant(peer)!=grant)throw ClosedDesk();
                return result;
            }finally{lookupSlots.Release();}
        }finally{grant.Gate.Release();}
    }
}
