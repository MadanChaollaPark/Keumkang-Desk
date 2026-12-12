namespace KeumkangDesk;

internal sealed partial class Store
{
    static string? SerialTable(string id)=>
        id.StartsWith("haengsa:id/",StringComparison.Ordinal)?"haengsa":
        id.StartsWith("keumcld:id/",StringComparison.Ordinal)?"keumcld":
        id.StartsWith("chuck_memo:id/",StringComparison.Ordinal)?"chuck_memo":null;

    // Only re-index this preview's lookup. The authoritative row changes in the
    // same transaction as the other reviewed records, without replacing its ID.
    static void AlignSerialNumbers(ImportPlan plan,Dictionary<string,Row> current)
    {
        if(current.Count==0)return;
        var known=new HashSet<string>(current.Keys.Select(SerialTable).OfType<string>(),StringComparer.Ordinal);
        if(known.Count>0){
            foreach(var item in plan.Rows){
                if(item.Kind!="history"||item.External is not { } key||current.ContainsKey(key)||SerialTable(key)!=null)continue;
                var table=item.Category switch{
                    "이전 행사"=>"haengsa","이전 일정"=>"keumcld","이전 축원"=>"chuck_memo",_=>null
                };
                if(table!=null&&known.Contains(table))
                    throw new DeskError($"{table} 표에 앞서 사용한 일련번호가 없는 새 항목이 있습니다. 같은 형식의 전체 백업으로 대조하세요.",409);
            }
        }
        if(plan.PriorKeys.Count==0)return;
        var replacements=new Dictionary<string,string>(StringComparer.Ordinal);
        foreach(var (key,prior) in plan.PriorKeys){
            if(current.ContainsKey(key)||!current.ContainsKey(prior))continue;
            if(!replacements.TryAdd(prior,key)||current.ContainsKey(prior+"/copy/2"))
                throw new DeskError("같은 이전 기록에 여러 일련번호가 대응합니다. 중복 자료를 확인하세요.",409);
        }
        foreach(var (prior,key) in replacements){
            current.Add(key,current[prior]);current.Remove(prior);
        }
    }
}
