namespace KeumkangDesk;

internal sealed partial record Row
{
    public string[]? ReceiptLines {get;set;}
    public string? Issuer {get;set;}
    public int? PrintCount {get;set;}
    internal void ReceiptFields()
    {
        if(Kind!="receipt"){ReceiptLines=null;Issuer=null;PrintCount=null;return;}
        Issuer=Util.Clean(Issuer,640);
        if(ReceiptLines is not {Length:>=1 and <=250} lines||lines.Distinct().Count()!=lines.Length||lines.Any(x=>!Util.IsId(x))||
            Issuer==null||!Util.Date(Day)||State is not ("issued" or "cancelled")||Amount<=0||PrintCount is not >=0||
            Category is not ("시주금" or "기부금")||(State=="cancelled"&&string.IsNullOrWhiteSpace(VoidReason)))
            throw new DeskError("확인서의 발급 내역을 확인하세요.");
    }
}

internal sealed partial class Store
{
    Row? IssuedFor(string transaction)=>rows.Values.FirstOrDefault(x=>!x.Deleted&&x.Kind=="receipt"&&x.State=="issued"&&
        x.ReceiptLines!.Contains(transaction));
    (List<Row>,string) Receipt(Work cmd,bool admin)
    {
        Primary(admin);
        if(cmd.Op!="issueReceipt"){
            var r=Current(cmd.Id,cmd.Rev,"receipt");
            if(r.State!="issued")throw new DeskError("취소한 확인서입니다.",409);
            if(cmd.Op=="printReceipt")return ([r with{PrintCount=checked(r.PrintCount!.Value+1)}],"확인서 출력 요청");
            var reason=Util.Clean(cmd.Reason,300)??throw new DeskError("발급 취소 사유를 입력하세요.");
            return ([r with{State="cancelled",VoidReason=reason}],"확인서 발급 취소");
        }
        if(cmd.Picks is not {Length:>=1 and <=250} picks||picks.Select(x=>x.Id).Distinct().Count()!=picks.Length)
            throw new DeskError("수입 거래를 중복 없이 1 ~ 250건 선택하세요.");
        var org=rows.Values.SingleOrDefault(x=>x.Kind=="office"&&!x.Deleted)??throw new DeskError("먼저 사찰 정보를 등록해 주세요.");
        if(cmd.OriginRev!=org.Rev)throw new DeskError("사찰 정보가 변경되었습니다. 발급 정보를 다시 확인하세요.",409);
        var list=picks.Select(x=>Current(x.Id,x.Rev,"ledger")).OrderBy(x=>x.Day,StringComparer.Ordinal).ThenBy(x=>x.Rev).ToArray();
        var donor=list[0].Link;
        if(list.Any(x=>x.Flow!="in"||x.Link!=donor||string.CompareOrdinal(x.Day,Util.Today)>0)||donor==null&&list.Length!=1)
            throw new DeskError("한 신도의 오늘까지 수입 거래를 선택하세요. 미등록 거래는 한 건씩만 발급할 수 있습니다.");
        string name;
        if(donor!=null){
            var member=Current(donor,cmd.Rev,"member");
            if(member.Id!=cmd.Id)throw new DeskError("선택한 신도와 거래의 신도가 다릅니다.");
            name=member.Name!;
        }else{
            name=Util.Clean(list[0].Guest)??Util.Clean(cmd.Name)??throw new DeskError("확인서에 표시할 납부자 이름을 입력하세요.");
        }
        var issued=rows.Values.Where(r=>!r.Deleted&&r.Kind=="receipt"&&r.State=="issued").SelectMany(x=>x.ReceiptLines!).ToHashSet();
        if(list.Any(x=>issued.Contains(x.Id)))throw new DeskError("이미 발급한 거래가 포함되어 있습니다. 발급대장부터 확인하세요.",409);
        var total=list.Sum(x=>x.Amount);
        if(total!=cmd.Amount||total>=1000000000000)throw new DeskError("선택한 수입 금액을 확인하세요. 한 확인서의 한도는 1조 원 미만입니다.");
        var doc=new Row{Kind="receipt",Id=Util.Id(),Day=Util.Today,Category=cmd.Category,Name=name,Link=donor,State="issued",
            Amount=total,ReceiptLines=list.Select(x=>x.Id).ToArray(),Issuer=string.Join(" · ",new[]{org.Name,org.Address,org.Phone}.Where(x=>!string.IsNullOrEmpty(x))),
            PrintCount=0,Note=Util.Clean(cmd.Note,300)};
        doc.Normalize();
        return ([doc],"수납 확인서 발급");
    }
    static bool ValidReceipts(Row[] all)
    {
        var index=all.ToDictionary(x=>x.Id);var issued=new HashSet<string>();
        foreach(var r in all.Where(r=>r.Kind=="receipt")){
            if(r.Deleted||r.ReceiptLines==null||r.ReceiptLines.Length!=1&&r.Link==null)return false;
            long amount=0;
            foreach(var id in r.ReceiptLines){
                if(!index.TryGetValue(id,out var x)||x.Kind!="ledger"||x.Flow!="in"||x.Link!=r.Link||
                    r.State=="issued"&&(x.Deleted||!issued.Add(id)))return false;
                amount+=x.Amount;
            }
            if(amount!=r.Amount)return false;
        }
        return true;
    }
}
