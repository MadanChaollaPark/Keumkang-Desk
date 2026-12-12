using System.Globalization;
using System.Text.RegularExpressions;

namespace KeumkangDesk;

internal sealed record PeriodTotals(string? Previous,int Count,string Income,string Expense,string CashIn,string CashOut)
{
    internal static PeriodTotals CountRows(IEnumerable<Row> entries,string? previous)
    {
        int count=0;long incoming=0,outgoing=0,cashIn=0,cashOut=0;
        foreach(var row in entries){
            count++;
            if(row.Flow=="in"){
                incoming=checked(incoming+row.Amount);
                if(row.Method=="현금")cashIn=checked(cashIn+row.Amount);
            }else{
                outgoing=checked(outgoing+row.Amount);
                if(row.Method=="현금")cashOut=checked(cashOut+row.Amount);
            }
        }
        string Digits(long value)=>value.ToString(CultureInfo.InvariantCulture);
        return new(previous,count,Digits(incoming),Digits(outgoing),Digits(cashIn),Digits(cashOut));
    }
}

internal sealed partial record Row
{
    public string? AccountNumber {get;set;}
    public PeriodTotals? Closed {get;set;}
    internal void FinanceFields()
    {
        if(Kind is "account" or "ledger"){
            AccountNumber=Util.Clean(AccountNumber,20)?.ToUpperInvariant();
            if(AccountNumber!=null&&!Regex.IsMatch(AccountNumber,@"\A[A-Z0-9][A-Z0-9.-]{0,19}\z"))throw new DeskError("계정 코드는 영문·숫자로 시작하여 영문, 숫자, 마침표와 하이픈으로 입력하세요.");
            if(Kind=="account"&&(AccountNumber==null||Flow is not ("in" or "out")||State is not ("active" or "retired")||Name!.Length>80))
                throw new DeskError("계정 코드, 과목명과 수입·지출 구분을 확인하세요.");
        }else AccountNumber=null;
        if(Kind=="closing"){
            if(!Util.Date(Day)||Closed==null||Closed.Count<0||Closed.Previous!=null&&(!Util.Date(Closed.Previous)||string.CompareOrdinal(Closed.Previous,Day)>=0))
                throw new DeskError("마감 일자와 이전 마감 일자를 확인하세요.");
        }else Closed=null;
    }
}

internal sealed partial class Work
{
    public string? Flow {get;set;}
    public string? AccountNumber {get;set;}
    public PeriodTotals? Totals {get;set;}
}

internal sealed partial class Store
{
    Row? LatestClosing()=>rows.Values.Where(x=>!x.Deleted&&x.Kind=="closing").MaxBy(x=>x.Day,StringComparer.Ordinal);
    // This must guard all writers under gate, including payments inside batch commands and voids.
    void GuardPosting(List<Row> list)
    {
        if(!list.Any(r=>r.Kind=="ledger"))return;
        var closed=LatestClosing()?.Day;
        var chart=rows.Values.Where(x=>!x.Deleted&&x.Kind=="account").ToDictionary(x=>x.AccountNumber!,StringComparer.OrdinalIgnoreCase);
        foreach(var row in list.Where(x=>x.Kind=="ledger")){
            if(closed!=null&&string.CompareOrdinal(row.Day,closed)<=0)
                throw new DeskError(closed+"까지 마감했습니다. 이 기간의 거래는 주 PC에서 마감을 해제한 후에만 입력하거나 취소할 수 있습니다.",409);
            if(row.Deleted||row.AccountNumber==null)continue;
            if(!chart.TryGetValue(row.AccountNumber,out var account)||account.Flow!=row.Flow||account.State!="active")
                throw new DeskError("계정과목을 사용할 수 없습니다. 최신 목록에서 다시 선택하세요.",409);
            row.Category=account.Name;
        }
    }
    (List<Row>,string) CreateAccount(Work cmd,bool admin)
    {
        Primary(admin);
        var account=new Row{Id=Util.Id(),Kind="account",Name=cmd.Name,AccountNumber=cmd.AccountNumber,State="active",Flow=cmd.Flow};
        account.Normalize();
        if(rows.Values.Any(r=>r.Kind=="account"&&(r.AccountNumber==account.AccountNumber||
           r.Flow==account.Flow&&string.Equals(r.Name,account.Name,StringComparison.OrdinalIgnoreCase))))
            throw new DeskError("같은 코드 또는 과목명이 이미 있습니다. 중지된 과목도 확인하세요.",409);
        return ([account],"계정과목 등록");
    }
    (List<Row>,string) SetAccount(Work cmd,bool admin)
    {
        Primary(admin);
        var account=Current(cmd.Id,cmd.Rev,"account");
        var next=cmd.Mode is "active" or "retired"?cmd.Mode:throw new DeskError("과목의 사용 여부를 확인하세요.");
        if(next==account.State)throw new DeskError("이미 적용했습니다.",409);
        return ([account with{State=next}],next=="active"?"계정과목 재개":"계정과목 중지");
    }
    (List<Row>,string) CloseLedger(Work cmd,bool admin)
    {
        Primary(admin);
        var last=LatestClosing()?.Day;
        if(!Util.Date(cmd.Day)||string.CompareOrdinal(cmd.Day,Util.Today)>0||last!=null&&string.CompareOrdinal(last,cmd.Day)>=0)
            throw new DeskError("이전 마감 다음 날부터 오늘까지의 날짜를 선택하세요.");
        var entries=rows.Values.Where(r=>!r.Deleted&&r.Kind=="ledger"&&string.CompareOrdinal(r.Day,last)>0&&string.CompareOrdinal(r.Day,cmd.Day)<=0);
        var totals=PeriodTotals.CountRows(entries,last);
        if(totals.Count==0)throw new DeskError("이 기간에 마감할 거래가 없습니다.");
        if(cmd.Totals!=totals||entries.Any(r=>r.Rev>cmd.Rev)||rows.Values.Any(r=>r.Deleted&&r.Kind=="ledger"&&r.Rev>cmd.Rev&&
            string.CompareOrdinal(r.Day,last)>0&&string.CompareOrdinal(r.Day,cmd.Day)<=0))
            throw new DeskError("마감 대상 거래가 변경되었습니다. 결산표를 다시 열고 확인하세요.",409);
        var row=new Row{Id=Util.Id(),Kind="closing",Name=cmd.Day+" 마감",Day=cmd.Day,Note=Util.Clean(cmd.Note,300),Closed=totals};
        return ([row],"회계 마감");
    }
    (List<Row>,string) ReopenLedger(Work cmd,bool admin)
    {
        Primary(admin);
        var last=Current(cmd.Id,cmd.Rev,"closing");
        if(last.Id!=LatestClosing()?.Id)throw new DeskError("가장 최근 마감부터 해제할 수 있습니다.",409);
        var reason=Util.Clean(cmd.Reason,300)??throw new DeskError("마감 해제 사유를 적어 주세요.");
        return ([last with{Deleted=true,VoidReason=reason}],"마감 해제");
    }
    static bool ConsistentLedger(IEnumerable<Row> active)
    {
        var numbers=new Dictionary<string,Row>(StringComparer.OrdinalIgnoreCase);
        foreach(var item in active.Where(r=>r.Kind=="account"))if(item.AccountNumber==null||!numbers.TryAdd(item.AccountNumber,item))return false;
        var entries=active.Where(r=>r.Kind=="ledger").OrderBy(r=>r.Day,StringComparer.Ordinal).ToList();
        foreach(var r in entries)if(r.AccountNumber!=null&&(!numbers.TryGetValue(r.AccountNumber,out var a)||a.Name!=r.Category||a.Flow!=r.Flow))return false;
        string? prev=null;int offset=0;
        foreach(var item in active.Where(r=>r.Kind=="closing").OrderBy(r=>r.Day,StringComparer.Ordinal)){
            int start=offset;
            while(offset<entries.Count&&string.CompareOrdinal(entries[offset].Day,item.Day)<=0)offset++;
            if(start==offset||PeriodTotals.CountRows(entries.GetRange(start,offset-start),prev)!=item.Closed)return false;
            prev=item.Day;
        }
        return true;
    }
}
