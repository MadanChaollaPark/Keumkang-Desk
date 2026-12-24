using System.Globalization;

namespace KeumkangDesk;

internal sealed partial class Work
{
    public int Months {get;set;}
    public long? EventRev {get;set;}
}

internal sealed partial class Store
{
    static bool Monthly(Row r)=>r.Kind=="request"&&r.Series?.StartsWith("month:",StringComparison.Ordinal)==true;
    static DateOnly MonthStart(Work cmd)
    {
        if(!DateOnly.TryParseExact(cmd.Day,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var first)||
            cmd.Months is <1 or >36||first.Year*12+first.Month+cmd.Months-1>9999*12+12)
            throw new DeskError("첫 납부일과 기간을 확인하세요. 1개월부터 36개월까지 등록할 수 있습니다.");
        return first;
    }
    (List<Row>,string) Subscribe(Work cmd)
    {
        var member=Current(cmd.Id,cmd.Rev,"member");
        var first=MonthStart(cmd);
        if(cmd.Amount is not long amount||amount<1||amount>999999999999)throw new DeskError("매월 납부 금액을 확인하세요.");
        var ev=cmd.EventId==null?null:Current(cmd.EventId,cmd.EventRev??0,"event");
        if(ev?.NumberFrom!=null)throw new DeskError("번호 배정이 필요한 행사는 개별 접수에서 번호를 지정하세요.");
        var title=Util.Clean(ev?.Name??cmd.Name)??throw new DeskError("정기 접수 제목을 입력하세요.");
        var used=rows.Values.Where(x=>!x.Deleted&&Monthly(x)&&x.Link==member.Id&&x.EventId==ev?.Id&&x.Name==title)
            .Select(x=>x.Day![..7]).ToHashSet();
        var series="month:"+Util.Id();var list=new List<Row>();
        for(int i=0;i<cmd.Months;i++){
            var day=first.AddMonths(i).ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
            if(used.Contains(day[..7]))throw new DeskError(day[..7]+"에 같은 신도와 제목으로 등록된 정기 접수가 있습니다.",409);
            var r=new Row{Kind="request",Id=Util.Id(),Name=title,Link=member.Id,EventId=ev?.Id,Series=series,Sequence=i+1,
                Day=day,Amount=amount,Category=ev?.Category??cmd.Category??"회비",Intention=cmd.Intention,Note=cmd.Note};
            r.Normalize();list.Add(r);
        }
        return (list,"정기 접수");
    }
    List<Row> SelectedMonths(Work cmd)
    {
        var root=Current(cmd.Id,cmd.Rev,"request");
        if(!Monthly(root)||cmd.Picks is not {Length:>=1 and <=36} q||q.Select(p=>p.Id).Distinct().Count()!=q.Length)
            throw new DeskError("한 정기 접수의 납부월을 중복 없이 선택하세요.");
        var selected=new List<Row>();
        foreach(var p in q){
            var r=Current(p.Id,p.Rev,"request");
            if(r.Series!=root.Series||r.Link!=root.Link||p.Balance!=r.Amount-Paid(r.Id)||p.Balance<=0)
                throw new DeskError("납부월 또는 남은 금액이 변경되었습니다. 수납표를 다시 열어 확인하세요.",409);
            selected.Add(r);
        }
        return selected.OrderBy(r=>r.Day,StringComparer.Ordinal).ToList();
    }
    (List<Row>,string) CollectMonths(Work cmd)
    {
        var selected=SelectedMonths(cmd);
        if(cmd.Paid<1||cmd.Paid>selected.Sum(r=>r.Amount-Paid(r.Id))||!Util.Date(cmd.PaymentDay))
            throw new DeskError("받은 금액과 입금일을 확인하세요. 선택한 회차의 남은 금액까지 입력할 수 있습니다.");
        var list=new List<Row>();long remaining=cmd.Paid;
        foreach(var r in selected){
            var take=Math.Min(r.Amount-Paid(r.Id),remaining);
            list.Add(Payment(r,take,cmd.PaymentDay,cmd.Method));remaining-=take;
            if(remaining==0)break;
        }
        return (list,"정기 수납");
    }
    (List<Row>,string) CancelMonths(Work cmd,bool admin)
    {
        Primary(admin);
        var selected=SelectedMonths(cmd);
        var reason=Util.Clean(cmd.Reason,300)??throw new DeskError("정기 접수 중단 사유를 적어 주세요.");
        var ids=selected.Select(r=>r.Id).ToHashSet();
        if(selected.Any(r=>Paid(r.Id)!=0||string.CompareOrdinal(r.Day,Util.Today)<=0)||
            rows.Values.Any(x=>!x.Deleted&&x.RenewedFrom!=null&&ids.Contains(x.RenewedFrom)))
            throw new DeskError("입금이나 갱신 내역이 없는 내일 이후 납부 건만 중단할 수 있습니다.");
        return (selected.Select(r=>r with{Deleted=true,VoidReason=reason}).ToList(),"정기 접수 중단");
    }
}
