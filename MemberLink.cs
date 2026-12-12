namespace KeumkangDesk;

// A desk can take new work in an empty book before a source backup is found.
// Propose a match only for one unambiguous, independently entered person.
// The server, never a client-supplied row ID, determines the destination.
internal sealed record MatchRequest(string Ticket,string[]? Keys);
internal sealed record PlannedMember(string Key,string? Code,string? Name,string? Relation,bool Family,string? Household,string LastFour,string? Day,string? Calendar);

internal sealed partial class Store
{
    static string PhoneDigits(Row person)=>new((person.Phone??"").Where(char.IsAsciiDigit).ToArray());
    static string ContactKey(Row person)=>person.Name?.Trim()+"|"+PhoneDigits(person);
    sealed class MemberMatches
    {
        readonly Dictionary<string,int> localCounts=new(StringComparer.Ordinal),incomingCounts=new(StringComparer.Ordinal);
        readonly HashSet<string> parents=new(StringComparer.Ordinal);
        readonly Dictionary<string,string> heads=new(StringComparer.Ordinal);
        public MemberMatches(IEnumerable<Row> current,IEnumerable<Row> incoming)
        {
            foreach(var row in current){
                if(row.Deleted||row.Kind!="member")continue;
                if(row.Link!=null)parents.Add(row.Link);
                if(row.Phone==null)continue;
                var key=ContactKey(row);
                localCounts[key]=localCounts.GetValueOrDefault(key)+1;
            }
            foreach(var row in incoming){
                if(row.Kind!="member")continue;
                if(row.Link==null)heads[row.Id]=row.Name??"";
                if(row.Phone==null)continue;
                var key=ContactKey(row);
                incomingCounts[key]=incomingCounts.GetValueOrDefault(key)+1;
            }
        }
        public string? Head(Row input)=>input.Link==null?null:heads.GetValueOrDefault(input.Link);
        public bool CanLink(Row current,Row source)
        {
            if(current.Link!=null||current.External!=null||current.SourceHash!=null||current.Deleted||
                current.Kind!="member"||source.Kind!="member"||current.Name!=source.Name||
                source.Link!=null&&parents.Contains(current.Id))return false;
            string digits=PhoneDigits(current);
            if(digits.Length is not (10 or 11)||!digits.StartsWith("01",StringComparison.Ordinal)||
                !"016789".Contains(digits[2])||digits[3..].Distinct().Count()<2)return false;
            string key=ContactKey(current);
            if(key!=ContactKey(source)||localCounts.GetValueOrDefault(key)!=1||incomingCounts.GetValueOrDefault(key)!=1)return false;
            if(current.Dharma!=null&&source.Dharma!=null&&current.Dharma!=source.Dharma)return false;
            if(current.AllowPost==true&&source.AddressUnknown==true)return false;
            if(current.Day!=null&&source.Day!=null&&current.Day!=source.Day)return false;
            var a=current.Day?[5..]??current.Annual;var b=source.Day?[5..]??source.Annual;
            var ac=current.Day==null?current.AnnualCalendar:current.Calendar;
            var bc=source.Day==null?source.AnnualCalendar:source.Calendar;
            if(a!=null&&b!=null&&(a!=b||ac is not (null or "미확인")&&bc is not (null or "미확인")&&ac!=bc))return false;
            return CombineNotes(current.Note,source.Note)?.Length is not >4000;
        }
    }
    static string? CombineNotes(string? local,string? source)=>
        local==null?source:source==null||source==local?local:local+"\n[금강] "+source;
    static Row MatchPerson(Row local,Row source)
    {
        // Keep every existing reference, including payments, memos, printed receipts
        // and offline slip numbers. SourceHash describes the incoming view only.
        bool address=local.Address!=null||local.Zip!=null||local.AddressUnknown==true;
        bool ownDate=local.Day!=null||local.Annual!=null;
        var merged=local with {
            External=source.External,SourceHash=source.SourceHash,
            Link=source.Link,Relation=source.Link!=null?source.Relation:local.Relation??source.Relation,
            Dharma=local.Dharma??source.Dharma,Land=local.Land??source.Land,
            Address=address?local.Address:source.Address,Zip=address?local.Zip:source.Zip,
            AddressUnknown=address?local.AddressUnknown:source.AddressUnknown,
            Affiliation=local.Affiliation??source.Affiliation,Since=local.Since??source.Since,
            KumgangGroups=source.KumgangGroups,BirthTime=local.BirthTime??source.BirthTime,
            Day=ownDate?local.Day:source.Day,Calendar=ownDate?local.Calendar:source.Calendar,
            Annual=ownDate?local.Annual:source.Annual,AnnualCalendar=ownDate?local.AnnualCalendar:source.AnnualCalendar,
            Note=CombineNotes(local.Note,source.Note)
        };
        merged.Normalize();return merged;
    }
    public BridgeBatch PlanMatches(BridgeBatch snapshot,string[]? keys)
    {
        lock(gate){
            if(snapshot.Version!=version)throw new DeskError("장부가 바뀌었습니다. 연결할 분을 다시 확인하세요.",412);
            if(keys==null||keys.Length==0||keys.Length+snapshot.Matches.Count>BridgeBatch.IssueLimit)
                throw new DeskError("연결할 분의 수를 확인하세요.");
            var chosen=keys.ToHashSet(StringComparer.Ordinal);
            var targets=new Dictionary<string,string>(snapshot.Matches,StringComparer.Ordinal);
            foreach(var issue in snapshot.Problems){
                if(issue.LocalId!=null&&chosen.Contains(issue.Key)&&!targets.TryAdd(issue.Key,issue.LocalId))
                    throw new DeskError("이미 연결을 선택한 분입니다.");
            }
            if(targets.Count!=keys.Length+snapshot.Matches.Count||targets.Values.Distinct().Count()!=targets.Count)
                throw new DeskError("미리 보기에서 같은 분인지 확인할 수 있는 항목만 선택하세요.");
            return Prepare(snapshot.Source,matches:targets);
        }
    }
}
