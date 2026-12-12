namespace KeumkangDesk;

// The two administrator reports lack a person ID. A household number is not
// a member ID. Keep this index out of the book, journal, backups and sync pages.
internal sealed record ListEntry(string Number,string Name,string? Address,bool Head,bool Marked);
internal sealed record ListInfo(string Id,string Title,int People,int Families,int Unclear,bool HeadsOnly,bool Shared,string Until,string Kind="people",ListInfo[]? Other=null);
internal abstract class TemporaryReport
{
    internal abstract string Kind {get;}
    internal abstract string Title {get;}
    internal abstract ListInfo Info(bool share);
    internal abstract object Examples();
    internal abstract object Find(ListQuery request,bool masked);
}
internal sealed record ListQuery(string Id,string? Query=null,bool Family=false);
internal sealed record ListFamily(string Number,bool Unclear,ListEntry[] Entries);
internal sealed class KumgangList(bool headsOnly,ListFamily[] families,int people) : TemporaryReport
{
    internal override string Kind=>"people";
    internal override string Title=>headsOnly?"금강 축원문 리스트":"금강 신도 리스트";
    internal override ListInfo Info(bool share)=>new(Util.Id(),Title,people,families.Length,families.Count(f=>f.Unclear),
        headsOnly,share,Util.Now.AddHours(12).ToString("yyyy-MM-dd HH:mm:ss"));
    internal override object Examples()=>families.Take(4).Select(x=>Project(x,false,4)).ToArray();
    static object Project(ListFamily f,bool masked,int take)=>new{
        f.Number,f.Unclear,total=f.Entries.Length,
        members=f.Entries.Take(take).Select(x=>new {x.Name,x.Head,x.Marked,address=masked?null:x.Address}).ToArray()
    };
    internal override object Find(ListQuery request,bool masked){
        string text=Util.Clean(request.Query,120)??throw new DeskError("이름 전체 또는 축원번호를 입력하세요.");
        if(text.Any(char.IsControl))throw new DeskError("한 줄로 입력하세요.");
        bool Match(ListFamily f)=>string.Equals(f.Number,text,StringComparison.OrdinalIgnoreCase)||
            !request.Family&&f.Entries.Any(p=>p.Name==text);
        var selected=families.Where(Match).Take(26).ToArray();
        var result=new List<object>();
        int remaining=100;
        foreach(var group in selected.Take(25)){
            if(group.Entries.Length>remaining)break;
            result.Add(Project(group,masked,remaining));remaining-=group.Entries.Length;
        }
        return new {request.Id,masked,more=selected.Length>result.Count,families=result};
    }
}

internal static partial class Import
{
    static ImportPlan ReadList(string[] headers,IEnumerator<List<string>> csv,string digest,string format)
    {
        // Match the entire heading. A household, an event and a memorial
        // can all have the same number without identifying the same person.
        if(headers.Contains("영가명")||headers.Contains("행사명"))
            return ReadRegister(headers,csv,digest,format);
        bool heads=headers.Length==6;
        if(headers.Length is not (5 or 6)||headers[0] is not ("" or "구분")||headers[1]!="축원번호"||
            headers[2]!="name"||headers[3]!="address"||headers[^1]!="작업자"||heads&&headers[4]!="입력일")
            throw new DeskError("축원번호가 있는 자료는 금강 신도·축원문·기도·영가 리스트의 원래 열 순서로 열어 주세요. 다른 명단은 해주 CSV 양식을 사용하세요.");
        var people=new List<ListEntry>();
        int line=1;
        while(csv.MoveNext()){
            line++;
            var p=csv.Current;
            if(p.All(string.IsNullOrWhiteSpace))continue;
            if(p.Count!=headers.Length||p[0].Trim() is not ("" or "비"))throw new DeskError($"금강 명부 {line}행의 열과 구분을 확인하세요.");
            string? code=Util.Clean(p[1],48);
            string name=p[2].Trim();
            bool marked=name.StartsWith('.');
            if(marked&&!heads)name=name[1..].Trim();
            if(code==null||code.Any(c=>!char.IsLetterOrDigit(c)&&c is not ('-' or '_'))||
                string.IsNullOrEmpty(name)||name.StartsWith('.')||name.Any(char.IsControl))
                throw new DeskError($"금강 명부 {line}행의 축원번호와 이름을 확인하세요.");
            // Deliberately ignore 작업자 and 입력일. Neither identifies this person.
            people.Add(new ListEntry(code,Util.Clean(name)!,Util.Clean(p[3],400),heads||marked,p[0].Trim()=="비"));
            if(people.Count>150000)throw new DeskError("명부를 15만 명 이하로 나누어 주세요.");
        }
        if(people.Count==0)throw new DeskError("명부에 표시할 사람이 없습니다.");
        var families=new List<ListFamily>();
        foreach(var group in people.GroupBy(x=>x.Number,StringComparer.Ordinal)){
            var entries=group.OrderByDescending(p=>p.Head).ToArray();
            if(entries.Length>100)throw new DeskError("한 축원번호에 100명이 넘습니다. 여러 장부가 섞였는지 확인하세요.");
            bool unclear=entries.Count(p=>p.Head)!=1||entries.Select(p=>p.Name).Distinct().Count()!=entries.Length||
                entries.Any(p=>p.Address!=entries[0].Address);
            families.Add(new ListFamily(group.Key,unclear,entries));
        }
        var directory=new KumgangList(heads,families.ToArray(),people.Count);
        return new ImportPlan(format+" · "+directory.Title,digest,[],new(),[]){Directory=directory};
    }
}

internal sealed partial class Store
{
    // Session references expire on elapsed time even if the PC clock is changed.
    sealed record OpenDirectory(TemporaryReport Data,ListInfo Info,long Started);
    readonly Dictionary<string,OpenDirectory> references=new(StringComparer.Ordinal);
    OpenDirectory[] AvailableLists(bool admin){
        foreach(var entry in references.Values.ToArray()){
            if(Environment.TickCount64-entry.Started>=12*60*60*1000L)references.Remove(entry.Data.Kind);
        }
        return references.Values.Where(v=>admin||v.Info.Shared).OrderBy(v=>v.Info.Kind,StringComparer.Ordinal).ToArray();
    }
    ListInfo? DirectoryStatus(bool admin){
        var active=AvailableLists(admin);
        if(active.Length==0)return null;
        if(active.Length==1)return active[0].Info;
        return active[0].Info with{Other=active.Skip(1).Select(x=>x.Info).ToArray()};
    }
    internal void ForgetList(){lock(gate)references.Clear();}
    internal object OpenList(ImportPlan plan,bool confirm,long expected,string? replace,bool share){
        lock(gate){
            var list=plan.Directory??throw new DeskError("금강 명부를 선택하세요.");
            var prior=AvailableLists(true).FirstOrDefault(d=>d.Data.Kind==list.Kind)?.Info;
            if(bridge!=null||rows.Values.Any(r=>r.Kind=="member"&&r.External?.StartsWith("sindo:",StringComparison.Ordinal)==true))
                throw new DeskError("이미 금강 DB 또는 SQL 자료가 있습니다. 전환 모드에서 자료 범위를 확인하세요.",409);
            var display=list.Info(share);
            if(!confirm)return new {plan.Format,plan.Fingerprint,directory=display,replace=prior?.Id,version,example=list.Examples()};
            if(expected!=version||(prior?.Id??"")!=(replace??""))
                throw new DeskError("명부 또는 장부가 바뀌었습니다. 다시 미리 보고 열어 주세요.",409);
            references[list.Kind]=new OpenDirectory(list,display,Environment.TickCount64);
            return new {directory=display,version};
        }
    }
    internal object CloseList(ListQuery request){
        lock(gate){
            var open=AvailableLists(true).SingleOrDefault(d=>d.Info.Id==request.Id);
            if(open==null)throw new DeskError("이미 닫혔거나 다른 명부입니다. 다시 확인하세요.",409);
            references.Remove(open.Data.Kind);return new {closed=true};
        }
    }
    internal object SearchList(ListQuery request,bool admin,bool masked){
        TemporaryReport list;
        lock(gate){
            list=AvailableLists(admin).SingleOrDefault(d=>d.Info.Id==request.Id)?.Data
                ??throw new DeskError("사용할 수 있는 임시 명부가 없습니다. 주 PC에서 확인하세요.",409);
        }
        var results=list.Find(request,masked);
        lock(gate){
            if(!AvailableLists(admin).Any(d=>d.Info.Id==request.Id))throw new DeskError("명부가 바뀌었습니다. 다시 확인하세요.",409);
            return results;
        }
    }
}
