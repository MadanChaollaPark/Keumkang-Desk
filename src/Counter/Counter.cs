namespace KeumkangDesk;

internal sealed partial class Work
{
    public string? RequestId {get;set;}
    public long? RequestRev {get;set;}
}

internal sealed partial class Store
{
    // The ordinary form and simplified counter compare against the same live
    // revision set under the write lock. A payment against an existing request
    // already has its own balance/revision guard.
    IEnumerable<Row> SimilarEntries(string kind,string? day,long amount,string? member,string? guest,
        string? name,string? eventId,string? flow)=>
        rows.Values.Where(r=>!r.Deleted&&r.Kind==kind&&r.Day==day&&r.Amount==amount&&
            r.Link==member&&r.Guest==guest&&r.Name==name&&r.EventId==eventId&&
            (kind!="ledger"||r.Flow==flow));
    void ReviewSimilar(Row r,long? confirmed)
    {
        if(r.Kind is not ("request" or "ledger")||r.RequestId!=null||r.Amount<=0)return;
        var newest=SimilarEntries(r.Kind,r.Day,r.Amount,r.Link,r.Guest,r.Name,r.EventId,r.Flow).Max(x=>(long?)x.Rev);
        if(newest!=confirmed)
            throw new DeskError("같은 날짜와 금액의 내역이 바뀌었습니다. 저장하지 않았습니다. 기존 내역을 확인하세요.",409);
    }
    (List<Row>,string) Counter(Work cmd)
    {
        CheckCounterDay(cmd);
        if(cmd.Amount is not long amount||amount<0||amount>=1000000000000||
           cmd.Method is not ("현금" or "계좌이체" or "카드" or "기타"))
            throw new DeskError("금액과 결제 수단을 확인하세요.");
        Row? member=string.IsNullOrWhiteSpace(cmd.Id)?null:Current(cmd.Id,cmd.Rev,"member");
        string? guest=Util.Clean(cmd.Guest);
        if((guest==null)==(member==null))throw new DeskError("한 분을 선택하거나 미등록 신청자 이름을 입력하세요.");
        if(cmd.Mode=="pay"){
            var enrollment=Current(cmd.RequestId??"",cmd.RequestRev??0,"request");
            if(member==null||member.Id!=enrollment.Link||Monthly(enrollment)||NeedsReview(enrollment))
                throw new DeskError("신청자와 접수 내역을 대조하세요. 정기 납부는 수납표에서 처리합니다.",409);
            if(amount<=0||amount>cmd.Due||cmd.Due!=enrollment.Amount-Paid(enrollment.Id))
                throw new DeskError("미납금이 달라졌습니다. 접수 내역을 다시 열어 주세요.",409);
            var payment=Payment(enrollment,amount,cmd.Day,cmd.Method);
            payment.PaperRef=cmd.PaperRef;payment.Note=cmd.Note;CheckReferences(payment);
            return ([payment],"간편 창구 입금");
        }
        var chosen=cmd.EventId!=null?Current(cmd.EventId,cmd.EventRev??0,"event"):null;
        bool gift=cmd.Mode=="gift";
        if(cmd.Mode is not ("gift" or "join")||gift&&chosen!=null||cmd.Paid<0||cmd.Paid>amount||gift&&cmd.Paid!=0)
            throw new DeskError("접수와 입금 항목을 확인하세요.");
        if(chosen!=null&&(amount!=chosen.Amount||string.CompareOrdinal(chosen.End??chosen.Day,cmd.Day)<0))
            throw new DeskError("금액이 변경되었거나 종료된 행사입니다. 행사 관리에서 확인하세요.",409);
        var kind=gift?"ledger":"request";
        string? title=chosen?.Name??Util.Clean(cmd.Name);
        string? category=chosen?.Category??cmd.Category;
        if(chosen==null&&(gift?category is not ("시주" or "불전" or "기타 수입"):
             category is not ("기도" or "축원" or "연등" or "인등" or "천도재" or "기타")))
            throw new DeskError("접수 구분을 선택하세요.");
        // Staff must see and acknowledge any same-day identical entry, including one
        // another desk saved between opening this form and submitting it.
        var similar=SimilarEntries(kind,cmd.Day,amount,member?.Id,guest,title,chosen?.Id,gift?"in":null).ToList();
        if(similar.Count>0){
            var seen=cmd.Picks??[];
            var verified=seen.Where(x=>x!=null).Select(x=>(x.Id,x.Rev)).ToHashSet();
            if(seen.Length!=similar.Count||similar.Any(x=>!verified.Contains((x.Id,x.Rev))))
                throw new DeskError("해당 날짜에 같은 이름과 금액으로 저장된 내역이 있습니다. 중복 입금인지 확인하고 다시 열어 주세요.",409);
        }
        var item=new Row{Id=Util.Id(),PaperRef=cmd.PaperRef,Kind=kind,Amount=amount,Name=title,Category=category,Day=cmd.Day,
            Link=member?.Id,Guest=guest,Note=cmd.Note,EventId=chosen?.Id,End=chosen?.End,
            Place=gift?null:cmd.Place,Intention=gift?null:cmd.Intention,
            Method=gift?cmd.Method:null,Flow=gift?"in":null};
        item.Normalize();CheckReferences(item);
        var list=new List<Row>{item};
        if(!gift&&cmd.Paid>0)list.Add(Payment(item,cmd.Paid,cmd.Day,cmd.Method) with {PaperRef=cmd.PaperRef});
        return (list,gift?"간편 창구 시주":"간편 창구 접수");
    }
}
