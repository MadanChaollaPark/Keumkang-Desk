namespace KeumkangDesk;

internal sealed partial class Store
{
    (List<Row>,string) ChangeGroup(Work cmd,bool admin)
    {
        Primary(admin);
        if(cmd.Mode is not ("join" or "leave")||cmd.Picks is not {Length:>=1 and <=500} picks||
          picks.Select(x=>x.Id).Distinct().Count()!=picks.Length)throw new DeskError("변경할 신도를 중복 없이 1 ~ 500명 선택하세요.");
        var name=Util.Clean(cmd.Name,40);
        if(name==null||name.IndexOfAny([',','，','\n','\r','\t'])>=0)throw new DeskError("쉼표 없이 한 개의 모임 이름을 적으세요.");
        var joined=cmd.Mode=="join";var list=new List<Row>();
        foreach(var p in picks){
            var r=Current(p.Id,p.Rev,"member");
            var tags=(r.Groups??"").Split(',',StringSplitOptions.RemoveEmptyEntries|StringSplitOptions.TrimEntries).ToList();
            bool Same(string value)=>string.Equals(value,name,StringComparison.OrdinalIgnoreCase);
            if(tags.Any(Same)==joined)continue;
            if(joined)tags.Add(name);else tags.RemoveAll(Same);
            var next=r with{Groups=string.Join(", ",tags)};
            next.Normalize();list.Add(next);
        }
        if(list.Count==0)throw new DeskError("선택한 신도의 모임이 이미 요청한 상태입니다.");
        return (list,joined?"모임 등록":"모임 해제");
    }
}
