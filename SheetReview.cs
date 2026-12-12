namespace KeumkangDesk;

internal sealed partial class Store
{
    // A name by itself or a note in the phone column is never a contact match.
    static string? SheetContact(Row person)
    {
        if(person.Phone==null||person.Phone.Any(c=>!char.IsAsciiDigit(c)&&!char.IsWhiteSpace(c)&&c is not ('+' or '-' or '(' or ')' or '.')))return null;
        var digits=PhoneDigits(person);
        if(digits.StartsWith("82",StringComparison.Ordinal)&&person.Phone.StartsWith('+'))digits="0"+digits[2..].TrimStart('0');
        if(digits.Length is <7 or >15||digits.All(c=>c==digits[0])||digits.EndsWith("00000000",StringComparison.Ordinal))return null;
        return person.Name+"|"+digits;
    }
    static bool SameDetails(Row a,Row b)=>
        a.Name==b.Name&&(a.Phone==b.Phone||SheetContact(a) is {} key&&key==SheetContact(b))&&a.Land==b.Land&&
        a.Address==b.Address&&a.Zip==b.Zip&&a.Day==b.Day&&a.Calendar==b.Calendar&&a.Dharma==b.Dharma&&
        a.Category==b.Category&&a.Note==b.Note;

    // Called with gate held, once for preview and again for a version-bound confirmation.
    // Inspect the entire sheet before choosing any row. A later conflict holds the first row too.
    object ImportSheet(ImportPlan plan,string actor,bool confirm,long expected,bool holdOthers)
    {
        if(confirm&&expected!=version)throw new DeskError("미리 보기 후 다른 변경이 생겼습니다. 다시 확인해 주세요.",409);
        var lines=plan.Sheet!;
        var localCodes=new Dictionary<string,Row>(StringComparer.Ordinal);
        var localContacts=new Dictionary<string,Row?>(StringComparer.Ordinal);
        foreach(var r in rows.Values){
            if(r.Kind!="member")continue;
            if(r.External?.StartsWith("csv:",StringComparison.Ordinal)==true)localCodes.Add(r.External,r);
            if(!r.Deleted&&SheetContact(r) is {} phone&&!localContacts.TryAdd(phone,r))localContacts[phone]=null;
        }
        var codes=new Dictionary<string,int>(StringComparer.Ordinal);
        var contacts=new Dictionary<string,int>(StringComparer.Ordinal);
        var conflicts=new HashSet<string>(StringComparer.Ordinal);
        var ambiguous=new HashSet<string>(StringComparer.Ordinal);
        bool SameSource(int i,int j)=>lines[i].HasCode==lines[j].HasCode&&
            (!lines[i].HasCode||plan.Rows[i].External==plan.Rows[j].External)&&SameDetails(plan.Rows[i],plan.Rows[j]);
        for(int i=0;i<lines.Length;i++){
            var r=plan.Rows[i];
            if(!codes.TryAdd(r.External!,i)&&!SameSource(i,codes[r.External!]))conflicts.Add(r.External!);
            if(SheetContact(r) is {} key&&!contacts.TryAdd(key,i)&&!SameSource(i,contacts[key]))ambiguous.Add(key);
        }
        var added=new List<Row>();
        var groups=new Dictionary<(bool Held,string Reason),List<int>>();
        int held=0,skip=0;
        void Omit(int index,bool hold,string why){
            if(!groups.TryGetValue((hold,why),out var ids))groups[(hold,why)]=ids=new();
            ids.Add(lines[index].Number);
            if(hold)held++;else skip++;
        }
        for(int i=0;i<lines.Length;i++){
            var r=plan.Rows[i];var key=SheetContact(r);
            if(conflicts.Contains(r.External!)){Omit(i,true,"파일에서 같은 번호에 서로 다른 정보가 있습니다.");continue;}
            if(key!=null&&ambiguous.Contains(key)){Omit(i,true,"파일에서 이름과 휴대전화가 같지만 번호나 내용이 다릅니다.");continue;}
            Row? contact=null;
            if(key!=null&&localContacts.TryGetValue(key,out contact)&&contact==null){
                Omit(i,true,"해주에 이름과 휴대전화가 같은 분이 여러 명입니다.");continue;
            }
            if(localCodes.TryGetValue(r.External!,out var known)){
                if(known.Deleted)Omit(i,true,"삭제한 신도와 번호가 같습니다.");
                else if(contact!=null&&contact.Id!=known.Id)Omit(i,true,"번호와 연락처가 서로 다른 신도를 가리킵니다.");
                else if(!SameDetails(r,known))Omit(i,true,"기존 번호와 일치하지만 신도 정보가 다릅니다.");
                else Omit(i,false,"기존 번호와 정보가 같습니다.");
                continue;
            }
            if(contact!=null){
                if(lines[i].HasCode||!SameDetails(r,contact))Omit(i,true,"해주의 신도와 이름과 휴대전화가 같지만 번호나 내용이 다릅니다.");
                else Omit(i,false,"기존 신도와 이름, 휴대전화, 내용이 같습니다.");
                continue;
            }
            if(codes[r.External!]!=i||key!=null&&contacts[key]!=i){Omit(i,false,"파일 안에서 같은 행이 반복되었습니다.");continue;}
            added.Add(r);
        }
        if(!confirm)return new {plan.Format,plan.Fingerprint,plan.Counts,plan.Warnings,version,held,skip,total=added.Count,
            added=new {member=added.Count},omitted=groups.Select(g=>new {g.Key.Held,g.Key.Reason,lines=g.Value}).ToArray(),
            example=added.Take(8).Select(r=>new {r.Kind,r.Name,r.Dharma,r.Day,r.Calendar}).ToArray()};
        if(held>0&&!holdOthers)throw new DeskError("보류할 행을 원본에서 확인하고 추가할 자료만 반영해 주세요.",409);
        if(added.Count==0)throw new DeskError("가져올 새 자료가 없습니다.");
        if(rows.Count>0)Checkpoint("import");
        Commit(added,actor,"가져오기",digest:plan.Fingerprint);
        return new {total=added.Count,held,skip,version};
    }
}
