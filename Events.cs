using System.Globalization;

namespace KeumkangDesk;

internal sealed partial record Row
{
    public int? NumberFrom {get;set;}
    public int? NumberTo {get;set;}
    public string[]? Participants {get;set;}
    public string? RenewedFrom {get;set;}
    internal void EventFields()
    {
        if(Kind!="event"){NumberFrom=null;NumberTo=null;}
        if(Kind!="request"){Participants=null;RenewedFrom=null;}
        if(NumberFrom!=null||NumberTo!=null){
            if(NumberFrom is not (>=1 and <=999999)||NumberTo is not (>=1 and <=999999)||NumberFrom>NumberTo||NumberTo-NumberFrom>=100000)
                throw new DeskError("번호 범위는 1부터 999999 사이에서 연속된 10만 개 이내로 지정하세요.");
        }
        if(Participants!=null&&(Participants.Length is <1 or >200||Participants.Distinct().Count()!=Participants.Length||
            Participants.Any(id=>!Util.IsId(id))||Link==null||!Participants.Contains(Link)))
            throw new DeskError("함께 접수한 가족을 다시 확인하세요.");
    }
}
internal sealed record Pick(string Id,long Rev,long? Balance=null);
internal sealed partial class Work
{
    public Pick[]? Picks {get;set;}
    public long[]? EnrollReview {get;set;}
    public long Paid {get;set;}
    public string? Method {get;set;}
    public string? Category {get;set;}
    public string? Intention {get;set;}
    public string? Note {get;set;}
    public string? PaymentDay {get;set;}
}

internal sealed partial class Store
{
    static string PlaceKey(string v)=>int.TryParse(v,NumberStyles.None,CultureInfo.InvariantCulture,out var n)?
        n.ToString(CultureInfo.InvariantCulture):v.ToUpperInvariant();
    static void Slot(Row r,Row e,HashSet<string> occupied,ref int next)
    {
        if(e.NumberFrom is int start&&e.NumberTo is int end){
            if(r.Place==null){
                next=Math.Max(next,start);
                while(next<=end&&occupied.Contains(next.ToString(CultureInfo.InvariantCulture)))next++;
                if(next>end)throw new DeskError("이 행사의 빈 번호가 부족합니다. 번호표를 확인하세요.",409);
                r.Place=(next++).ToString(CultureInfo.InvariantCulture);
            }else{
                if(!int.TryParse(r.Place,NumberStyles.None,CultureInfo.InvariantCulture,out int n)||n<start||n>end)
                    throw new DeskError($"이 행사의 번호는 {start} ~ {end} 사이입니다.");
                r.Place=n.ToString(CultureInfo.InvariantCulture);
            }
        }
        if(r.Place!=null&&!occupied.Add(PlaceKey(r.Place)))throw new DeskError("이미 사용 중인 등번호 또는 위패 번호입니다. 다른 번호를 선택하세요.",409);
    }
    void CheckEvent(Row r)
    {
        if(r.Kind=="event"&&r.NumberFrom is int start&&r.NumberTo is int end){
            var before=rows.Values.Where(x=>!x.Deleted&&x.Kind=="request"&&x.EventId==r.Id).ToArray();
            var used=UsedSlots(r.Id,includeSource:false);
            if(before.Length!=used.Count||used.Any(v=>!int.TryParse(v,out var n)||n<start||n>end))
                throw new DeskError("이미 접수된 번호와 맞지 않습니다. 번호가 비어 있거나 새 범위 밖인 접수를 먼저 확인하세요.",409);
        }
        if(r.Kind=="request"){
            if(r.Participants?.Any(id=>Find(id)?.Kind!="member")==true)throw new DeskError("함께 접수한 가족을 확인하세요.");
            if(r.EventId!=null){
                int next=0;
                var ev=Find(r.EventId)!;
                if(r.OriginId!=null&&EventNo(ev) is { } no&&Find(r.OriginId)?.LegacyEventNo!=no)
                    throw new DeskError("다른 금강 행사에서 받은 접수입니다. 행사번호를 확인하세요.",409);
                Slot(r,ev,UsedSlots(r.EventId,r.Id,r.OriginId),ref next);
            }
        }
    }
    static Row Payment(Row r,long amount,string? day,string? method)
    {
        var payment=new Row{Kind="ledger",Id=Util.Id(),RequestId=r.Id,Link=r.Link,Guest=r.Guest,Name=r.Name,Amount=amount,
            Day=day,Category=r.Category??"동참금",Flow="in",Method=method??"현금"};
        payment.Normalize();return payment;
    }
    // Use the same identities as the roster dialog. A family remains the
    // same family even if a different member was chosen as representative.
    // Search once for the whole batch while holding the store write lock.
    static string EnrollmentKey(Row r)
    {
        if(r.SpiritId!=null)return "s"+r.SpiritId;
        if(r.Participants is {Length:>1})return "f"+string.Join(",",r.Participants.Order(StringComparer.Ordinal));
        return r.Link!=null?"m"+r.Link:"g"+r.Guest;
    }
    void CheckEnrollment(Work cmd,List<Row> list)
    {
        var keys=list.Where(r=>r.Kind=="request").Select(EnrollmentKey).ToHashSet(StringComparer.Ordinal);
        var existing=rows.Values.Where(r=>r.Kind=="request"&&!r.Deleted&&r.EventId==cmd.Id&&
            r.Day==cmd.Day&&r.Amount==cmd.Amount&&keys.Contains(EnrollmentKey(r))).Select(r=>r.Rev).Order();
        if(!existing.SequenceEqual((cmd.EnrollReview??[]).Order()))
            throw new DeskError("선택한 분의 같은 행사·날짜·금액 접수가 바뀌었습니다. 이번 일괄 접수는 저장하지 않았습니다. 접수 목록을 확인하고 다시 열어 주세요.",409);
    }
    (List<Row>,string) Enroll(Work cmd)
    {
        var ev=Current(cmd.Id,cmd.Rev,"event");
        if(cmd.Picks==null||cmd.Picks.Length is <1 or >200||cmd.Picks.Any(x=>x==null||!Util.IsId(x.Id))||
           cmd.Picks.Select(x=>x.Id).Distinct().Count()!=cmd.Picks.Length)
            throw new DeskError("중복 없이 1명부터 200명까지 선택하세요.");
        if(!Util.Date(cmd.Day)||cmd.Amount is not long amount||amount<0||amount>999999999999||cmd.Paid<0||
            cmd.Paid>amount||cmd.Paid>0&&!Util.Date(cmd.PaymentDay))
            throw new DeskError("접수일, 동참금과 입금 내역을 확인하세요.");
        string kind=cmd.Mode switch{"family" or "each"=>"member","spirits"=>"spirit","renew"=>"request",_=>throw new DeskError("접수 방법을 선택하세요.")};
        var selected=cmd.Picks.Select(x=>Current(x.Id,x.Rev,kind)).ToArray();
        var list=new List<Row>();var occupied=UsedSlots(ev.Id);int next=0;
        var renewing=rows.Values.Where(x=>!x.Deleted&&x.Kind=="request"&&x.EventId==ev.Id&&x.RenewedFrom!=null).Select(x=>x.RenewedFrom).ToHashSet();
        void Add(string? link,string? guest,string? spirit,string[]? participants,Row? prior=null)
        {
            var r=new Row{Id=Util.Id(),Kind="request",Link=link,Guest=guest,SpiritId=spirit,Participants=participants,
                EventId=ev.Id,RenewedFrom=prior?.Id,Name=ev.Name,Category=ev.Category??"행사",Amount=amount,Day=cmd.Day,
                End=string.CompareOrdinal(ev.End,cmd.Day)>=0?ev.End:null,
                Intention=Util.Clean(cmd.Intention,1200)??prior?.Intention,Note=cmd.Note};
            r.Normalize();Slot(r,ev,occupied,ref next);
            if(link!=null&&Find(link)?.Kind!="member"||spirit!=null&&Find(spirit)?.Kind!="spirit"||
                participants?.Any(id=>Find(id)?.Kind!="member")==true)throw new DeskError("연결된 신도와 영가를 다시 확인하세요.");
            list.Add(r);
            if(cmd.Paid>0)list.Add(Payment(r,cmd.Paid,cmd.PaymentDay,cmd.Method));
        }
        if(cmd.Mode=="family"){
            var representative=selected.FirstOrDefault(x=>x.Id==cmd.Link)??throw new DeskError("접수 대표자를 포함하세요.");
            if(selected.Any(x=>(x.Link??x.Id)!=(representative.Link??representative.Id)))throw new DeskError("한 가구에 속한 가족만 함께 접수할 수 있습니다.");
            Add(representative.Id,null,null,selected.Select(x=>x.Id).ToArray());
            CheckEnrollment(cmd,list);
            return (list,"가족 함께 접수");
        }
        foreach(var r in selected){
            if(kind=="member")Add(r.Id,null,null,null);
            else if(kind=="spirit")Add(r.Link,r.Guest,r.Id,null);
            else{
                if(r.EventId==ev.Id||r.EventId==null||renewing.Contains(r.Id))throw new DeskError("같은 행사이거나 이미 갱신한 접수가 있습니다. 이전 행사 선택을 확인하세요.",409);
                Add(r.Link,r.Guest,r.SpiritId,r.Participants,r);
            }
        }
        CheckEnrollment(cmd,list);
        return (list,cmd.Mode=="renew"?"행사 갱신 접수":"행사 일괄 접수");
    }
}
