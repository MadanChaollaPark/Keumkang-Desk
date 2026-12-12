namespace KeumkangDesk;

// Compound operations share one revision check, replay guard, transaction and audit trail.
internal sealed partial class Work
{
    public string Op {get;set;}="";
    public string Nonce {get;set;}="";
    public string Id {get;set;}="";
    public long Rev {get;set;}
    public string? Name {get;set;}
    public string? Day {get;set;}
    public string? Reason {get;set;}
    public string? Link {get;set;}
    public string? Guest {get;set;}
    public string? EventId {get;set;}
    public long? Amount {get;set;}
    public long? Due {get;set;}
    public long? OriginRev {get;set;}
}
internal sealed partial class Store
{
    internal Row Current(string id,long rev,params string[] allowed)
    {
        var r=Find(id);
        if(r==null||r.Rev!=rev||!allowed.Contains(r.Kind))
            throw new DeskError("조회한 뒤 내역이 달라졌습니다. 다시 열고 확인해 주세요.",409);
        return r;
    }
    static void Primary(bool admin)
    {
        if(!admin)throw new DeskError("주 PC에서만 처리할 수 있습니다.",403);
    }
    public object Execute(Work cmd,string actor,bool admin)
    {
        lock(gate){
            if(!Util.IsId(cmd.Nonce))throw new DeskError("요청 번호를 확인해 주세요.");
            if(cmd.Op=="lookupCounter")return LookupCounter(cmd.Nonce,cmd.RestoreTag);
            var fingerprint=Fingerprint("work",cmd);
            if(Repeated(cmd.Nonce,fingerprint) is {} prior)return prior;
            var (list,action)=cmd.Op switch{
                "issueReceipt" or "printReceipt" or "cancelReceipt"=>Receipt(cmd,admin),
                "closeLedger"=>CloseLedger(cmd,admin),
                "reopenLedger"=>ReopenLedger(cmd,admin),
                "createAccount"=>CreateAccount(cmd,admin),
                "setAccount"=>SetAccount(cmd,admin),
                "budget"=>Budget(cmd,admin),
                "prayers"=>PrayerUpdate(cmd,admin),
                "counter"=>Counter(cmd),
                "openPreviousEvent"=>OpenPreviousEvent(cmd,admin),
                "continueRoster"=>ContinueRoster(cmd,admin),
                "enroll"=>Enroll(cmd),
                "subscribe"=>Subscribe(cmd),
                "collectMonths"=>CollectMonths(cmd),
                "cancelMonths"=>CancelMonths(cmd,admin),
                "group"=>ChangeGroup(cmd,admin),
                "household"=>Household(cmd,admin),
                "memorial"=>ScheduleMemorial(cmd),
                "carry"=>Carry(cmd),
                "reconcile"=>Reconcile(cmd,admin),
                "agenda"=>CopySchedule(cmd),
                _=>throw new DeskError("지원하지 않는 업무 요청입니다.")
            };
            if(list.Count==0||list.Select(x=>x.Id).Distinct().Count()!=list.Count)throw new DeskError("중복된 항목이 있거나 선택한 내역이 없습니다.");
            foreach(var item in list)item.Normalize();
            Commit(list,actor,action,cmd.Nonce,fingerprint:fingerprint,counter:cmd.Op=="counter",reason:cmd.Op is "household" or "reconcile" or "prayers" or "budget"?Util.Clean(cmd.Reason,300):null);
            return new {id=list[0].Id,code=list[0].Code,version,total=list.Count};
        }
    }
    internal bool NeedsReview(Row request)=>request.OriginId!=null&&
        (Find(request.OriginId) is not { } original||original.SourceHeld==true||original.SourceHash!=request.OriginHash);
    Row Original(Work cmd,string category)
    {
        var original=Current(cmd.Id,cmd.Rev,"history");
        if(original.Category!=category)throw new DeskError("이전 내역의 구분을 확인하세요.");
        if(rows.Values.Any(x=>!x.Deleted&&x.OriginId==original.Id))
            throw new DeskError("이미 해주로 이어받은 내역입니다. 연결된 내역을 확인하세요.",409);
        return original;
    }
    (List<Row>,string) Carry(Work cmd)
    {
        var source=Original(cmd,"이전 행사");
        if(source.ReviewNote!=null||source.Amount<=0||source.LegacyDue==null||source.LegacyDue<=0||source.LegacyDue>source.Amount)
            throw new DeskError("이전 동참금과 미납금이 불명확합니다. 금강의 행사 내역을 대조하세요.");
        if(cmd.Amount!=source.Amount||cmd.Due!=source.LegacyDue)throw new DeskError("금강의 동참금과 미납금을 확인하세요.",409);
        var r=new Row{Id=Util.Id(),Kind="request",OriginId=source.Id,OriginHash=source.SourceHash,
            Name=source.Name,Link=source.Link??cmd.Link,Guest=source.Link==null&&cmd.Link==null?cmd.Guest??source.Guest:null,
            Category=Find(cmd.EventId)?.Category??"행사",Intention=source.Intention,State="open",Day=source.Day??cmd.Day,End=source.End,EventId=cmd.EventId,Place=source.Place,
            Amount=source.Amount,OpeningPaid=source.Amount-source.LegacyDue.Value,
            ReviewNote="금강 "+source.Code+" · 미납 확인 "+Util.Today};
        if(r.Day==null)throw new DeskError("이전 접수일을 입력하세요.");
        r.Normalize();CheckReferences(r);
        return ([r],"이전 미납 이어받기");
    }
    (List<Row>,string) Reconcile(Work cmd,bool admin)
    {
        Primary(admin);
        var old=Current(cmd.Id,cmd.Rev,"request");
        if(old.OriginId==null)throw new DeskError("이전 미납 접수만 대조할 수 있습니다.");
        var original=Current(old.OriginId,cmd.OriginRev??0,"history");
        if(original.SourceHeld==true)throw new DeskError("최근 금강 자료에서 이 행사를 확인하지 못했습니다. 전환 모드에서 행사 내역을 다시 불러오세요.",409);
        if(original.Link!=null&&old.Link!=original.Link)throw new DeskError("이전 신청자가 바뀌었습니다. 잘못된 접수는 입금을 확인한 뒤 취소하고 다시 이어받으세요.");
        var reason=Util.Clean(cmd.Reason,300)??throw new DeskError("대조한 근거를 기록하세요.");
        long local=LocalPaid(old.Id);
        if(cmd.Amount is not long total||cmd.Due is not long due||total<=0||total>=1000000000000||due<0||due>total||local>total-due)
            throw new DeskError("해주에서 이미 받은 금액을 포함하여 동참금과 남은 미납금을 확인하세요.");
        var r=old with {Amount=total,OpeningPaid=total-due-local,OriginHash=original.SourceHash,
            ReviewNote=Util.Today+" · "+reason};
        r.Normalize();
        return ([r],"이전 미납 대조");
    }
    (List<Row>,string) CopySchedule(Work cmd)
    {
        var source=Original(cmd,"이전 일정");
        var r=new Row{Id=Util.Id(),Kind="plan",Name=source.Name,Day=source.Day??cmd.Day,
            OriginId=source.Id,OriginHash=source.SourceHash,Note=source.Note};
        r.Normalize();return ([r],"이전 일정 이어받기");
    }
}
