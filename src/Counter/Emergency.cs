using System.Text.RegularExpressions;

namespace KeumkangDesk;

internal sealed partial class Work
{
    public string? PaperRef {get;set;}
}

internal sealed partial record Row
{
    public string? PaperRef {get;set;}
    internal static void CheckPaper(string? reference,string? day)
    {
        if(reference==null)return;
        if(reference.Length!=15||!Regex.IsMatch(reference,@"\A[0-9]{8}-(0[1-9]|1[0-9]|20)-(?!000)[0-9]{3}\z")||
           !Util.Date(day)||reference[..8]!=day!.Replace("-","")||string.CompareOrdinal(day,Util.Today)>0)
            throw new DeskError("종이 접수 날짜와 번호를 확인하세요. 미래 날짜, 20번을 넘는 창구, 000번 줄은 사용할 수 없습니다.");
    }
    internal void PaperFields()
    {
        if(Kind is not ("request" or "ledger")){PaperRef=null;return;}
        CheckPaper(PaperRef,Day);
    }
}

internal sealed partial class Store
{
    void CheckCounterDay(Work cmd)
    {
        if(cmd.PaperRef==null){
            if(cmd.Day!=Util.Today)throw new DeskError("날짜가 바뀌었습니다. 오늘 날짜를 확인한 뒤 다시 시작해 주세요.",409);
            return;
        }
        Row.CheckPaper(cmd.PaperRef,cmd.Day);
        var first=rows.Values.FirstOrDefault(r=>r.PaperRef==cmd.PaperRef);
        if(first!=null)throw new DeskError("이미 사용한 종이 접수번호입니다. "+first.Code+
            (first.Deleted?" 취소 내역을 확인하세요. 다른 번호로 다시 옮기지 마세요.":" 내역을 대조하세요."),409);
    }
    // A sheet row can identify one registration, a single payment, or a registration
    // with its initial payment. Cancelled row numbers stay reserved after recovery.
    static bool ValidPaperReferences(Row[] records)
    {
        foreach(var group in records.Where(x=>x.PaperRef!=null).GroupBy(x=>x.PaperRef)){
            foreach(var item in group){
                if(item.Kind is not ("request" or "ledger")||item.Kind=="ledger"&&item.Flow!="in")return false;
                Row.CheckPaper(item.PaperRef,item.Day);
            }
            if(group.Count()==1)continue;
            if(group.Count()!=2||group.FirstOrDefault(x=>x.Kind=="request") is not { } request||
               group.FirstOrDefault(x=>x.Kind=="ledger") is not { } ledger||ledger.RequestId!=request.Id)return false;
        }
        return true;
    }
}
