using Dict=System.Collections.Generic.Dictionary<string,string>;

namespace KeumkangDesk;

internal sealed partial record Row
{
    // Adopted plans belong to the local chart. Previous plans are separate
    // reference rows and can never issue a receipt or change the cash ledger.
    public Dictionary<string,long>? Budgets {get;set;}
    public string? BudgetYear {get;set;}
    internal static bool PlanYear(string? year)=>year is {Length:4}&&year.All(char.IsAsciiDigit)&&int.TryParse(year,out var n)&&n is >=1900 and <=2199;
    internal void BudgetFields()
    {
        if(Kind!="account")Budgets=null;
        if(Budgets!=null&&Budgets.Any(p=>!PlanYear(p.Key)||p.Value is <0 or >999999999999))
            throw new DeskError("예산 연도와 금액을 확인하세요.");
        if(Kind!="history"||Category!="금강 예산")BudgetYear=null;
        else if(!PlanYear(BudgetYear))throw new DeskError("금강 예산 연도를 확인하세요.");
    }
}

internal sealed partial class Work
{
    public string? BudgetYear {get;set;}
}
internal sealed partial class Store
{
    (List<Row>,string) Budget(Work cmd,bool admin)
    {
        Primary(admin);
        var account=Current(cmd.Id,cmd.Rev,"account");
        if(account.State!="active")throw new DeskError("사용을 중지한 계정과목은 예산을 변경할 수 없습니다.",409);
        if(!Row.PlanYear(cmd.BudgetYear))throw new DeskError("예산 연도는 1900년부터 2199년까지입니다.");
        var year=cmd.BudgetYear!;
        if(string.CompareOrdinal(LatestClosing()?.Day,year+"-12-31")>=0)
            throw new DeskError("연말까지 마감한 연도의 예산은 변경할 수 없습니다.",409);
        var plan=account.Budgets==null?new Dictionary<string,long>():new Dictionary<string,long>(account.Budgets);
        bool known=plan.TryGetValue(year,out var prior);
        if(known&&Util.Clean(cmd.Reason,300)==null)throw new DeskError("확정했던 예산을 변경하는 이유를 적어 주세요.");
        if(cmd.Mode=="remove"){
            if(!known||cmd.Amount!=null)throw new DeskError("해제할 예산을 다시 확인하세요.");
            plan.Remove(year);
        }else if(cmd.Mode=="set"&&cmd.Amount is long amount){
            if(known&&amount==prior)throw new DeskError("이전 예산과 금액이 같습니다.");
            plan[year]=amount;
        }else throw new DeskError("예산을 등록하거나 해제할 항목을 확인하세요.");
        var op=cmd.Mode=="remove"?"예산 해제":known?"예산 변경":"예산 등록";
        return ([account with{Budgets=plan.Count==0?null:plan}],year+"년 "+op);
    }
}

internal static partial class Import
{
    static void ReadBudgets(Dictionary<string,List<Dict>> tables,List<Row> records,List<string> warnings,Func<string,string,Dict,string> unique)
    {
        if(tables["ysgs"].Count==0)return;
        // ysgs carries an account code but usually no direction or name.
        // Require a single leaf account for the code before using the plan.
        var chart=records.Where(r=>r.Category=="금강 계정과목"&&r.LegacyAccount!=null).ToLookup(r=>r.LegacyAccount!);
        int invalid=0,duplicate=0,review=0;
        foreach(var group in tables["ysgs"].GroupBy(d=>(Year:V(d,"yyyy"),Code:V(d,"ghm")))){
            var (year,code)=group.Key;
            if(!Row.PlanYear(year)||string.IsNullOrWhiteSpace(code)||code.Length>80){invalid+=group.Count();continue;}
            if(group.Count()!=1){duplicate+=group.Count();continue;}
            var d=group.First();string text=V(d,"keum_ys");
            if(text=="")continue;
            var value=LegacyMoney(text);
            var account=chart[code].Count()==1?chart[code].First():null;
            var issue=value==null?"예산 금액 확인 필요":account?.Flow==null?"예산 계정과목 확인 필요":null;
            if(issue!=null)review++;
            records.Add(new Row{Kind="history",Id=Util.Id(),Category="금강 예산",Name=account?.Name??"과목 확인 필요",
                LegacyAccount=code,BudgetYear=year,External=unique("ysgs",Id(d,"yyyy","ghm"),d),
                Flow=account?.Flow,Amount=value??0,ReviewNote=issue,
                Note=Join(year+"년",code,"금강 예산",text.Length>80?"금액 원본 확인":text,"거래 합산 제외")});
        }
        if(invalid>0)warnings.Add($"연도나 계정 코드가 잘못된 금강 예산 {invalid}건은 제외했습니다.");
        if(duplicate>0)warnings.Add($"같은 연도와 계정 코드가 중복된 금강 예산 {duplicate}건은 제외했습니다.");
        if(review>0)warnings.Add($"금강 예산 {review}건은 금액이나 계정과목을 확인하기 전까지 예산 합계에서 제외합니다.");
    }
}
