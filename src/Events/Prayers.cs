namespace KeumkangDesk;

internal sealed partial class Store
{
    (List<Row>,string) PrayerUpdate(Work cmd,bool admin)
    {
        Primary(admin);
        if(cmd.Picks is not {Length:>=1 and <=200} picks||picks.Select(x=>x.Id).Distinct().Count()!=picks.Length)
            throw new DeskError("접수를 중복 없이 1 ~ 200건 선택하세요.");
        var text=Util.Clean(cmd.Intention,1200);
        if(cmd.Mode is "append" or "replace"&&text==null)throw new DeskError("축원 내용을 입력하세요.");
        var note=Util.Clean(cmd.Reason,300)??throw new DeskError("변경 사유를 입력하세요.");
        var list=new List<Row>();
        foreach(var pick in picks){
            var current=Current(pick.Id,pick.Rev,"request");
            if(NeedsReview(current))throw new DeskError("금강 원본 대조가 필요한 접수가 있습니다. 해당 건을 제외하거나 먼저 대조하세요.",409);
            var next=cmd.Mode switch{
                "append"=>current with {Intention=string.IsNullOrWhiteSpace(current.Intention)?text:current.Intention+"\n"+text},
                "replace"=>current with {Intention=text},
                "done" or "open"=>current with {State=cmd.Mode},
                _=>throw new DeskError("축원 변경 방법을 선택하세요.")
            };
            next.Normalize();list.Add(next);
        }
        return (list,cmd.Mode is "open" or "done"?"기도 진행 변경":"축원 일괄 변경");
    }
}
