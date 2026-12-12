using System.Globalization;

namespace KeumkangDesk;

internal sealed record InspectSource(string Ticket,string? Term);

// Counts refer to the staged projection, before any local conflicts are resolved.
internal static class SourceProof
{
    static bool UsableDue(Row r)=>r.Category=="이전 행사"&&r.ReviewNote==null&&r.LegacyDue>0&&r.LegacyDue<=r.Amount;
    static string Total(IEnumerable<Row> rows,Func<Row,long> amount)=>rows.Sum(amount).ToString(CultureInfo.InvariantCulture);
    static string? LastDay(IEnumerable<Row> records)=>records.Select(r=>r.Day).Max(StringComparer.Ordinal);
    public static object Report(Row[] data)
    {
        var people=data.Where(r=>r.Kind=="member").ToList();
        var spirits=data.Where(r=>r.Kind=="spirit").ToList();
        var history=data.Where(r=>r.Kind=="history").ToList();
        var ledger=history.Where(r=>r.Category=="이전 회계").ToList();
        var events=history.Where(r=>r.Category=="이전 행사").ToList();
        var pending=events.Where(UsableDue).ToList();
        return new{
            people=people.Count,households=people.Count(x=>x.Link==null),spirits=spirits.Count,unlinked=spirits.Count(x=>x.Link==null),
            deletedLedger=history.Count(r=>r.Category=="금강 삭제 내역"),
            lastEntry=LastDay(ledger.Where(x=>x.ReviewNote==null)),lastEvent=LastDay(events),events=events.Count,
            pending=pending.Count,due=Total(pending,r=>r.LegacyDue!.Value),ledger=ledger.Count,
            income=Total(ledger.Where(r=>r.Flow=="in"&&r.ReviewNote==null),r=>r.Amount),
            expense=Total(ledger.Where(r=>r.Flow=="out"&&r.ReviewNote==null),r=>r.Amount),
            investigate=history.Count(r=>r.ReviewNote!=null),unknown=ledger.Count(r=>r.Flow==null),
            missing=events.Count(r=>r.Link==null)
        };
    }
    static string Simple(string? value)=>string.Concat((value??"").Where(c=>!char.IsWhiteSpace(c)&&c!='-'));
    public static object Lookup(Row[] data,string? term)
    {
        var q=Simple(Util.Clean(term,70));
        if(q.Length==0)throw new DeskError("신도 이름, 불명, 금강 번호 또는 전화번호를 입력하세요.");
        var hits=data.Where(x=>x.Kind=="member"&&new[]{x.Name,x.Dharma,x.External,x.Phone,x.Land}.Any(v=>Simple(v).Contains(q,StringComparison.OrdinalIgnoreCase)))
            .Take(11).ToList();
        var roots=hits.Take(10).Select(x=>x.Link??x.Id).ToHashSet();
        var families=data.Where(r=>r.Kind=="member"&&roots.Contains(r.Link??r.Id)).ToLookup(r=>r.Link??r.Id);
        var persons=families.SelectMany(x=>x).Select(x=>x.Id).ToHashSet();
        var related=data.Where(x=>(x.Kind is "spirit" or "history")&&x.Link!=null&&persons.Contains(x.Link)).ToLookup(x=>x.Link);
        var found=hits.Take(10).Select(r=>{
            var family=families[r.Link??r.Id].ToList();
            var records=family.SelectMany(x=>related[x.Id]).ToList();
            var phone=Simple(r.Phone);
            return new{r.Name,r.External,r.Dharma,phoneEnd=phone.Length>=4?phone[^4..]:null,
                head=family.FirstOrDefault(x=>x.Link==null)?.Name,people=family.Count,spirits=records.Count(x=>x.Kind=="spirit"),
                lastEntry=LastDay(records.Where(x=>x.Category=="이전 회계"&&x.ReviewNote==null)),events=records.Count(x=>x.Category=="이전 행사"),
                due=Total(records.Where(UsableDue),x=>x.LegacyDue!.Value),investigate=records.Count(x=>x.ReviewNote!=null)};
        }).ToArray();
        return new{found,more=hits.Count>10};
    }
}
