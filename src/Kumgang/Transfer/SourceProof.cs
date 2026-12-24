using System.Globalization;

namespace KeumkangDesk;

internal sealed record InspectSource(string Ticket,string? Term=null,string? Day=null,string? Amount=null,int Page=1);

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
    static string? Suffix(string? value)
    {
        if(string.IsNullOrEmpty(value))return null;
        var digits=string.Concat(value.Where(char.IsAsciiDigit));
        return digits.Length>=4?digits[^4..]:null;
    }
    static string? Serial(Row row)
    {
        if(row.External is not { } ext||!ext.StartsWith("suib:",StringComparison.Ordinal))return null;
        var number=ext[5..];
        return number.Length is >0 and <=20 && number.All(char.IsAsciiDigit)?number:null;
    }
    static string? Account(Row row)
    {
        var code=row.LegacyAccount;
        return code is {Length:>0 and <=20}&&code.All(c=>char.IsAsciiLetterOrDigit(c)||c is '-' or '.')?code:null;
    }
    // Confirmation by day shows only the source serial, account code, method,
    // direction and amount. The staging ticket never exposes raw rows or notes.
    public static object Inspect(Row[] data,InspectSource request)
    {
        if(request.Day==null)return Lookup(data,request.Term);
        if(!Util.Date(request.Day)||request.Page<1||request.Page>20000)throw new DeskError("대조할 거래일과 페이지를 확인하세요.");
        long? filter=null;
        if(!string.IsNullOrWhiteSpace(request.Amount)){
            var amount=request.Amount.Trim();
            if(amount.Length>12||!long.TryParse(amount,NumberStyles.None,CultureInfo.InvariantCulture,out long value))
                throw new DeskError("대조할 금액은 원 단위 숫자만 입력하세요.");
            filter=value;
        }
        var today=data.Where(r=>r.Kind=="history"&&r.Day==request.Day&&r.Category is "이전 회계" or "금강 삭제 내역").ToList();
        var active=today.Where(r=>r.Category=="이전 회계"&&r.ReviewNote==null&&r.Flow is "in" or "out").ToList();
        var matching=active.Where(r=>filter==null||r.Amount==filter).ToList();
        const int count=12;
        int pages=Math.Max(1,(matching.Count+count-1)/count),page=Math.Min(request.Page,pages);
        var list=matching.OrderByDescending(r=>Serial(r)?.Length??0).ThenByDescending(Serial,StringComparer.Ordinal)
            .ThenBy(r=>r.External,StringComparer.Ordinal).Skip((page-1)*count).Take(count)
            .Select(r=>new{serial=Serial(r),account=Account(r),r.Method,r.Flow,r.Amount}).ToArray();
        return new{
            day=request.Day,page,pages,matched=matching.Count,count=active.Count,
            excluded=today.Count-active.Count,deleted=today.Count(r=>r.Category=="금강 삭제 내역"),
            income=Total(active.Where(r=>r.Flow=="in"),r=>r.Amount),
            expense=Total(active.Where(r=>r.Flow=="out"),r=>r.Amount),list
        };
    }
    public static object Lookup(Row[] data,string? term)
    {
        var raw=Util.Clean(term,70)??"";
        var q=Simple(raw);
        if(q.Length==0)throw new DeskError("신도 이름, 불명, 금강 번호 또는 전화번호를 입력하세요.");
        var parts=raw.Split(' ',StringSplitOptions.RemoveEmptyEntries);
        var suffix=parts.Length>0?parts[^1]:"";
        var four=suffix.Length==4&&suffix.All(char.IsAsciiDigit);
        var prefix=four?Simple(raw[..^4]):"";
        IEnumerable<Row> members=data.Where(x=>x.Kind=="member");
        static bool Has(string? text,string needle)=>Simple(text).Contains(needle,StringComparison.OrdinalIgnoreCase);
        if(four){
            var byPhone=members.Where(x=>(Suffix(x.Phone)==suffix||Suffix(x.Land)==suffix)&&
                (prefix==""||Has(x.Name,prefix)||Has(x.Dharma,prefix)));
            // A four-digit household number may also be an exact registry code.
            if(prefix=="")byPhone=byPhone.Concat(members.Where(x=>x.External?.StartsWith("sindo:"+suffix+"/",StringComparison.Ordinal)==true&&
                Suffix(x.Phone)!=suffix&&Suffix(x.Land)!=suffix));
            members=byPhone;
        }else members=members.Where(x=>Has(x.Name,q)||Has(x.Dharma,q)||Has(x.External,q)||Has(x.Phone,q)||Has(x.Land,q));
        var hits=members.Take(11).ToList();
        var roots=hits.Take(10).Select(x=>x.Link??x.Id).ToHashSet();
        var families=data.Where(r=>r.Kind=="member"&&roots.Contains(r.Link??r.Id)).ToLookup(r=>r.Link??r.Id);
        var persons=families.SelectMany(x=>x).Select(x=>x.Id).ToHashSet();
        var related=data.Where(x=>(x.Kind is "spirit" or "history")&&x.Link!=null&&persons.Contains(x.Link)).ToLookup(x=>x.Link);
        var found=hits.Take(10).Select(r=>{
            var family=families[r.Link??r.Id].ToList();
            var records=family.SelectMany(x=>related[x.Id]).ToList();
            var ledger=records.Where(x=>x.Category=="이전 회계"&&x.ReviewNote==null).ToList();
            var last=LastDay(ledger);
            var mobile=Suffix(r.Phone);var land=Suffix(r.Land);
            return new{r.Name,r.External,r.Dharma,phoneEnd=mobile,landEnd=land==mobile?null:land,
                head=family.FirstOrDefault(x=>x.Link==null)?.Name,people=family.Count,spirits=records.Count(x=>x.Kind=="spirit"),
                lastEntry=last,lastIncome=Total(ledger.Where(x=>x.Day==last&&x.Flow=="in"),x=>x.Amount),
                lastExpense=Total(ledger.Where(x=>x.Day==last&&x.Flow=="out"),x=>x.Amount),events=records.Count(x=>x.Category=="이전 행사"),
                due=Total(records.Where(UsableDue),x=>x.LegacyDue!.Value),investigate=records.Count(x=>x.ReviewNote!=null)};
        }).ToArray();
        return new{found,more=hits.Count>10};
    }
}
