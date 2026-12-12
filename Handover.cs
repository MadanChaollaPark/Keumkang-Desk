namespace KeumkangDesk;

internal sealed record HandoverRequest(string Day);
internal sealed record ShiftStation(string Name,bool? Pending,bool Recent);
internal sealed partial class Sharing
{
    internal ShiftStation[] ShiftStations()
    {
        lock(gate){
            string since=Util.Now.AddSeconds(-90).ToString("yyyy-MM-dd HH:mm:ss",System.Globalization.CultureInfo.InvariantCulture);
            return config.Peers.Where(p=>!p.ViewOnly).Select(p=>new ShiftStation(p.Name,
                pendingAtDesk.TryGetValue(p.Id,out var pending)?pending:null,
                seen.TryGetValue(p.Id,out var last)&&string.CompareOrdinal(last,since)>=0)).ToArray();
        }
    }
}

internal sealed partial class Store
{
    // One read under the posting lock. Denominations and physical counts never leave the local dialog.
    public object Handover(string day,ShiftStation[] peers)
    {
        lock(gate){
            var today=Util.Today;
            if(!Util.Date(day)||string.CompareOrdinal(day,today)>0)throw new DeskError("오늘까지의 거래일을 선택하세요.");
            var all=rows.Values.Where(r=>r.Kind=="ledger"&&r.Day==day).ToArray();
            var active=all.Where(r=>!r.Deleted).ToArray();
            // Paper slips can be transcribed by a different desk after an outage.
            // Use a reserved label so their cash never moves into the typist's drawer.
            var grouped=active.ToLookup(x=>x.PaperRef is {} paper?"종이 · "+paper.Substring(9,2)+"번":x.Author??"창구명 미확인",StringComparer.Ordinal);
            var desks=new Dictionary<string,ShiftStation>(StringComparer.Ordinal);
            if(day==today){
                desks.Add("주 PC",new("주 PC",LastCounter()?.Pending==true,true));
                foreach(var station in peers)desks[station.Name]=station;
            }
            foreach(var group in grouped)desks.TryAdd(group.Key,new(group.Key,null,false));
            var report=desks.Values.OrderBy(x=>x.Name=="주 PC"?0:1).ThenBy(x=>x.Name,StringComparer.Ordinal)
                .Select(d=>{
                    var entries=grouped[d.Name];
                    return new {d.Name,d.Pending,d.Recent,paper=d.Name.StartsWith("종이 · ",StringComparison.Ordinal),totals=PeriodTotals.CountRows(entries,null),
                        other=entries.Count(x=>x.Method is not ("현금" or "계좌이체" or "카드"))};
                }).ToArray();
            return new {day,today,at=Util.Stamp(),closedThrough=LatestClosing()?.Day,
                last=all.Length>0?all.Max(x=>x.Rev):0,voids=all.Length-active.Length,
                totals=PeriodTotals.CountRows(active,null),desks=report};
        }
    }
}
