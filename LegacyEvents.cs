namespace KeumkangDesk;

internal sealed partial class Work
{
    public string? End {get;set;}
    public int? NumberFrom {get;set;}
    public int? NumberTo {get;set;}
}

internal sealed partial class Store
{
    (List<Row>,string) OpenPreviousEvent(Work cmd,bool admin)
    {
        Primary(admin);
        var template=Original(cmd,"금강 행사 설정");
        if(template.LegacyEventNo==null||cmd.Amount==null||cmd.Category is not
           ("기도" or "축원" or "연등" or "인등" or "영가" or "천도재" or "불사" or "행사" or "회비" or "기타"))
            throw new DeskError("행사번호, 분류와 기준 금액을 확인하세요.");
        var e=new Row{Id=Util.Id(),Kind="event",OriginId=template.Id,OriginHash=template.SourceHash,
            Name=cmd.Name,Category=cmd.Category,Amount=cmd.Amount.Value,Day=cmd.Day,End=cmd.End,
            NumberFrom=cmd.NumberFrom,NumberTo=cmd.NumberTo,Place=cmd.Place,Note=cmd.Note};
        e.Normalize();CheckReferences(e);
        return ([e],"금강 행사 이어받기");
    }

    string? EventNo(Row? e)=>e?.Kind=="event"&&Find(e.OriginId) is {Category:"금강 행사 설정"} master?master.LegacyEventNo:null;
    static bool PriorEnrollment(Row row,string no)=>!row.Deleted&&row.Kind=="history"&&row.Category=="이전 행사"&&row.LegacyEventNo==no;
    // These reservations exist even when a row was left out of the reviewed active roster.
    // A copy of the same registration may keep its number. A new registration may not take it.
    HashSet<string> UsedSlots(string eventId,string? except=null,string? ignoreSource=null,bool includeSource=true)
    {
        var no=includeSource?EventNo(Find(eventId)):null;
        return rows.Values.Where(x=>!x.Deleted&&x.Place!=null&&
            (x.Kind=="request"&&x.EventId==eventId&&x.Id!=except||
             no!=null&&PriorEnrollment(x,no)&&x.Id!=ignoreSource))
            .Select(x=>PlaceKey(x.Place!)).ToHashSet();
    }

    (List<Row>,string) ContinueRoster(Work cmd,bool admin)
    {
        Primary(admin);
        var ev=Current(cmd.Id,cmd.Rev,"event");
        var no=EventNo(ev)??throw new DeskError("금강 행사에서 이어받은 명단인지 확인하세요.");
        if(cmd.Picks is not {Length:>=1 and <=500} picks||picks.Select(p=>p.Id).Distinct().Count()!=picks.Length)
            throw new DeskError("같은 접수를 중복 없이 한 번에 1 ~ 500건 선택하세요.");
        var selected=picks.Select(x=>x.Id).ToHashSet();
        if(rows.Values.Any(x=>!x.Deleted&&x.OriginId!=null&&selected.Contains(x.OriginId)))
            throw new DeskError("이미 이어받은 접수가 포함되어 있습니다. 명단을 다시 열어 주세요.",409);
        var used=UsedSlots(ev.Id,includeSource:false);
        foreach(var source in rows.Values.Where(x=>PriorEnrollment(x,no)&&!selected.Contains(x.Id)&&x.Place!=null))
            used.Add(PlaceKey(source.Place!));
        var list=new List<Row>();int next=0;long total=0,remaining=0;
        foreach(var pick in picks){
            var s=Current(pick.Id,pick.Rev,"history");
            if(!PriorEnrollment(s,no)||s.ReviewNote!=null||s.LegacyDue is not long due||due<0||due>s.Amount||
                !Util.Date(s.Day)||s.Link==null||Find(s.Link)?.Kind!="member"||ev.NumberFrom!=null&&s.Place==null)
                throw new DeskError("신청자, 접수일, 금액과 번호가 확인된 같은 행사의 접수만 선택하세요.",409);
            var r=new Row{Id=Util.Id(),Kind="request",Name=ev.Name,Link=s.Link,Category=ev.Category,Day=s.Day,End=s.End,
                EventId=ev.Id,Place=s.Place,Amount=s.Amount,OpeningPaid=s.Amount-due,OriginId=s.Id,OriginHash=s.SourceHash,
                Intention=s.Intention,ReviewNote="금강 "+s.Code+" · 행사 명단 대조 "+Util.Today};
            r.Normalize();Slot(r,ev,used,ref next);list.Add(r);
            total+=s.Amount;remaining+=due;
        }
        if(total!=cmd.Amount||remaining!=cmd.Due)
            throw new DeskError("확인한 동참금과 미납 합계가 달라졌습니다. 명단을 다시 열어 주세요.",409);
        // Deliberately no payment transactions. Prior amounts are opening balances only.
        return (list,"금강 명단 이어받기");
    }
}
