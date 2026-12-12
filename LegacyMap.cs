using System.Globalization;
using Dict=System.Collections.Generic.Dictionary<string,string>;

namespace KeumkangDesk;

// A projection of selected business columns. Both file and live reads use the same mapper.
internal static partial class Import
{
    static string? Annual(Dict d,string calendar)
    {
        var mm=V(d,"mm");var dd=V(d,"dd");
        if(mm==""||dd=="")return null;
        var value=mm.PadLeft(2,'0')+"-"+dd.PadLeft(2,'0');
        return DateTools.ValidMonthDay(value,calendar)?value:null;
    }
    static string CalendarKind(string value)=>value switch{
        "양력" or "양"=>"양력","음력" or "음"=>"음력","윤" or "윤달" or "윤월"=>"윤달",_=>"미확인"
    };
    static string? LegacyDay(string value,string calendar)
    {
        if(Date(value) is { } valid)return valid;
        var s=value.Replace(".","").Replace("-","").Replace("/","");
        if(calendar is "음력" or "윤달" && s.Length==8 && int.TryParse(s[..4],out var y)&&y>0 &&
            int.TryParse(s[4..6],out var m)&&m is >=1 and <=12 &&int.TryParse(s[6..],out var d)&&d is >=1 and <=30)
            return $"{y:D4}-{m:D2}-{d:D2}";
        return null;
    }
    static long? LegacyMoney(string s)
    {
        if(s.Contains(',')&&!System.Text.RegularExpressions.Regex.IsMatch(s,@"\A[+-]?[0-9]{1,3}(,[0-9]{3})+(\.[0-9]+)?\z"))return null;
        return decimal.TryParse(s.Replace(",",""),NumberStyles.AllowDecimalPoint|NumberStyles.AllowLeadingSign,
            CultureInfo.InvariantCulture,out var n)&&decimal.Truncate(n)==n&&n>=0&&n<1000000000000?(long)n:null;
    }
    static string Part(string s)=>s.Replace("%","%25").Replace("/","%2F");
    static string Id(Dict d,params string[] fields)=>string.Join("/",fields.Select(k=>Part(V(d,k))));
    static string Fingerprint(Dict d)=>Util.Dig(string.Join("\u001f",d.OrderBy(x=>x.Key,StringComparer.Ordinal)
        .Select(x=>x.Key+"="+x.Value.Trim())))[..24];
    // In the legacy family table a dot marks the head, independently of the
    // display name or the order of relative numbers. Never settle contradictory
    // markers by silently picking the first person with a matching name.
    static Dict? HeadOf(List<Dict> people,Dict address,out string? review)
    {
        review=null;
        var marked=people.Where(p=>V(p,"ox")==".").ToArray();
        var name=V(address,"daeju");
        var names=people.Where(p=>V(p,"irum")==name).ToArray();
        bool Role(Dict d)=>V(d,"famiry") is "본인" or "대주";
        if(marked.Length==1){
            if(name!=""&&name!=V(marked[0],"irum"))
                review="금강의 대주 표시와 주소록의 대주 이름이 다릅니다.";
            return marked[0];
        }
        if(marked.Length>1)review="금강 가족에서 두 명 이상에게 대주 표시가 있습니다.";
        if(names.Length==1)return names[0];
        if(names.Length>1){
            var same=names.Where(Role).ToArray();
            if(same.Length==1)return same[0];
            review??="금강 가족에 대주와 같은 이름이 여러 명 있습니다.";
            return names[0];
        }
        var roles=people.Where(Role).ToArray();
        if(roles.Length>1)review??="금강 가족에 대주 또는 본인으로 적힌 분이 여러 명 있습니다.";
        if(roles.Length>0&&name!="")review??="금강의 가족관계와 주소록의 대주 이름이 다릅니다.";
        return roles.FirstOrDefault();
    }
    internal static ImportPlan MapLegacy(Dictionary<string,List<Dict>> tables,string format,string digest,List<string>? warnings=null)
    {
        warnings??=new();
        var records=new List<Row>();
        var counts=tables.Where(x=>x.Value.Count>0).ToDictionary(x=>x.Key,x=>x.Value.Count);
        var heads=new Dictionary<string,string>();var people=new Dictionary<string,string>();
        var named=new Dictionary<(string,string),string?>();
        var byId=new Dictionary<string,string>();
        int skipped=0,unknown=0,partial=0,missing=0,uncertain=0;
        var headReview=new Dictionary<string,string>(StringComparer.Ordinal);
        // Kumgang assigns the ten 모듬 switches to an entire household.
        // Represent each once, on the head, separately from locally managed groups.
        var modum=tables["modum"].GroupBy(d=>V(d,"hnum").TrimStart('0')).ToDictionary(g=>g.Key,g=>g.Count()==1?V(g.First(),"mdtit"):"");
        string[]? SourceGroups(Dict address){
            var result=new List<string>();
            foreach(int i in Enumerable.Range(1,10)){
                if(V(address,"mdsw"+i)!="1")continue;
                var label=modum.GetValueOrDefault(i.ToString(CultureInfo.InvariantCulture));
                result.Add("금강 모듬 "+i+(label is {Length:>0 and <=90}?" · "+label:""));
            }
            return result.Count==0?null:result.ToArray();
        }
        var families=tables["sindo2"].ToLookup(x=>V(x,"mcode"));
        var addressGroups=tables["sindo1"].Where(x=>V(x,"mcode")!="").GroupBy(x=>V(x,"mcode")).ToList();
        if(addressGroups.Any(g=>g.Count()>1))throw new DeskError("금강 대주 번호가 중복됩니다. 다른 사찰 자료가 함께 들어 있는지 확인하세요.");
        var addresses=addressGroups.ToDictionary(g=>g.Key,g=>g.First());
        foreach(string id in addresses.Keys.Concat(families.Select(g=>g.Key)).Distinct().Order(StringComparer.Ordinal)){
            var address=addresses.GetValueOrDefault(id)??new Dict();
            var list=families[id].Where(x=>V(x,"irum")!="").OrderBy(x=>V(x,"rcode"),StringComparer.Ordinal).ToList();
            skipped+=families[id].Count()-list.Count;
            if(id==""){skipped+=list.Count;continue;}
            var head=HeadOf(list,address,out var review);
            if(head==null && V(address,"daeju")!=""){
                head=new Dict{{"irum",V(address,"daeju")},{"rcode","head"}};
                list.Insert(0,head);
            }
            if(head==null && list.Count>0){
                head=list[0];unknown++;
                if(list.Count>1)review??="금강 가족 중 대주를 특정할 표시가 없습니다.";
            }
            if(head==null){skipped++;continue;}
            string headId=Util.Id();heads[id]=headId;
            foreach(var person in list.OrderBy(x=>x==head?0:1)){
                bool main=person==head;
                var rid=V(person,"rcode");
                if(rid==""){rid="missing-"+Util.Dig(Id(person,"irum","yy","mm","dd"))[..14];missing++;}
                var uid=main?headId:Util.Id();var key=Part(id)+"/"+Part(rid);
                if(main&&review!=null)headReview.Add("sindo:"+key,review);
                if(!people.TryAdd(key,uid))throw new DeskError("금강 가족 번호가 중복됩니다. 번호를 확인한 후 한 장부씩 불러오세요.");
                var name=V(person,"irum");byId.Add(uid,name);
                if(!named.TryAdd((id,name),uid))named[(id,name)]=null;
                string memo=Join(V(person,"bigo"),main?V(address,"bigo"):"");
                string pm=V(person,"pm"),calendar=CalendarKind(pm);
                string? birthday=Birth(person);
                if(birthday==null && V(person,"yy")!=""){
                    birthday=LegacyDay(V(person,"yy")+V(person,"mm").PadLeft(2,'0')+V(person,"dd").PadLeft(2,'0'),calendar);
                    if(birthday==null)partial++;
                }
                if(V(person,"yy")!="")memo=Join(memo,"[이전 생일 "+V(person,"yy")+"."+V(person,"mm")+"."+V(person,"dd")+" "+pm+"]");
                if(V(person,"stime")!="")memo=Join(memo,"[태어난 시 "+V(person,"stime")+"]");
                var affiliation=V(address,"gubun") is {Length:>0} household?household:V(person,"gubun");
                records.Add(new Row{Id=uid,Kind="member",Name=name,External="sindo:"+key,
                    Affiliation=affiliation switch{"1"=>"신도","2"=>"비신도",_=>null},
                    AddressUnknown=V(address,"addbm")=="1"?true:null,KumgangGroups=main?SourceGroups(address):null,
                    Since=main?Date(V(address,"nalja")):null,BirthTime=V(person,"stime"),
                    Link=main?null:headId,Relation=main?"대주":V(person,"famiry"),Dharma=V(person,"birum"),Day=birthday,
                    Annual=birthday==null?Annual(person,calendar):null,AnnualCalendar=birthday==null?calendar:null,
                    Calendar=calendar,Phone=V(person,"handphone") is {Length:>0} p?p:main?V(address,"handphone"):null,
                    Land=V(person,"phone1") is {Length:>0} l?l:main?Join(V(address,"ddd"),V(address,"phone1")):null,
                    Zip=V(address,"zcode"),Address=Join(V(address,"juso","dong"),V(address,"bunji")),Note=memo});
            }
        }
        string? Match(Dict d,string? expected=null){
            var id=V(d,"mcode");
            people.TryGetValue(Id(d,"mcode","rcode"),out var known);
            if(!string.IsNullOrWhiteSpace(expected)){
                if(known!=null&&byId[known]==expected)return known;
                if(named.TryGetValue((id,expected),out var exact)&&exact!=null)return exact;
                uncertain++;return null;
            }
            if(known!=null)return known;
            if(V(d,"rcode")!=""){uncertain++;return null;}
            return heads.GetValueOrDefault(id);
        }
        var occurrence=new Dictionary<string,int>();
        string Unique(string table,string primary,Dict d){
            string v=table+":"+primary;
            if(primary.Trim('/')==""){v="kg:"+table+"/row/"+Fingerprint(d);missing++;}
            int n=occurrence.GetValueOrDefault(v)+1;occurrence[v]=n;
            if(n==1)return v;
            // A non-unique natural key must not overwrite a different entry.
            if(table is "suib" or "youngga" && primary.Trim('/')!="")throw new DeskError($"{table}의 고유 번호가 중복됩니다. 장부 범위를 확인해 주세요.");
            missing++;return v+"/copy/"+n;
        }
        var priorKeys=new Dictionary<string,string>(StringComparer.Ordinal);
        string ReferenceKey(string table,string primary,Dict fields)
        {
            // A place, date or note can change. Prefer the original record serial
            // when the table actually exposes it. Also compute the pre-serial
            // projection once, solely to reconcile a previous import in place.
            if(table is not ("haengsa" or "keumcld" or "chuck_memo"))return Unique(table,primary,fields);
            string column=table=="haengsa"?"num":"no";
            string serial=V(fields,column).TrimStart('0');
            if(serial==""||serial.Length>30||!serial.All(char.IsAsciiDigit))return Unique(table,primary,fields);
            string key=table+":id/"+(table=="haengsa"?Part(V(fields,"hnum"))+"/":"")+serial;
            string prior=primary.Trim('/')!=""?table+":"+primary:
                "kg:"+table+"/row/"+Fingerprint(fields.Where(x=>x.Key!=column).ToDictionary(x=>x.Key,x=>x.Value));
            if(!priorKeys.TryAdd(key,prior))throw new DeskError($"{table} 표의 일련번호가 중복됩니다. 한 장부의 원본 백업인지 확인하세요.");
            return key;
        }
        foreach(var d in tables["youngga"]){
            if(V(d,"yirum")==""){skipped++;continue;}
            var link=Match(d,V(d,"birum"));
            var n=V(d,"num")!=""?Id(d,"mcode","num"):"";
            var calendar=CalendarKind(V(d,"pm"));
            records.Add(new Row{Kind="spirit",Id=Util.Id(),Name=V(d,"yirum"),Category=V(d,"bon"),Relation=V(d,"bgwoan","ygwoan"),
                Day=LegacyDay(V(d,"ibil"),calendar),Calendar=Annual(d,calendar)==null?calendar:"미확인",
                Annual=Annual(d,calendar),AnnualCalendar=calendar,Link=link,Guest=link==null?(V(d,"birum")==""?"복위자 미확인":V(d,"birum")):null,
                External=Unique("youngga",n,d),Note=Join(V(d,"mang"),V(d,"sex"),V(d,"mangend"),
                    V(d,"ygwoan")==""?"":"[영가와의 관계 "+V(d,"ygwoan")+"]",
                    V(d,"ibil")==""?"":"[이전 사망일 "+V(d,"ibil")+"]",
                    V(d,"mm")==""?"":"[기일 "+V(d,"mm")+"월 "+V(d,"dd")+"일 "+V(d,"pm")+"]")});
        }
        var events=ReadEventCatalog(tables,records,warnings,Match,Unique);
        foreach(var table in new[]{"haengsa","suib","keumcld","chuck_memo","jeonggi_hs","sunab"}){
            foreach(var d in tables[table].OrderBy(Fingerprint,StringComparer.Ordinal)){
                var title=table switch{
                    "suib"=>V(d,"mcd","ghm","snm"),"keumcld"=>V(d,"head"),"chuck_memo"=>"축원 메모",
                    _=>events.GetValueOrDefault(V(d,"hnum"))??V(d,"sname")
                };
                string category=table switch{
                    "suib" when V(d,"del_gb")=="2"=>"금강 삭제 내역",
                    "suib"=>"이전 회계","keumcld"=>"이전 일정","chuck_memo"=>"이전 축원",
                    "jeonggi_hs"=>"이전 정기납부","sunab"=>"이전 수납",_=>"이전 행사"
                };
                string primary=table switch{
                    "suib"=>Part(V(d,"num")),
                    "haengsa" when V(d,"hsjsno","hcode")!=""=>Id(d,"mcode","rcode","hnum","hsjsno","hcode"),
                    "sunab" or "jeonggi_hs" when V(d,"hsjsno")!=""=>Id(d,"mcode","rcode","hnum","hsjsno","sny"),
                    _=>""
                };
                string amount=V(d,"keum"),misu=V(d,"misu"),day=V(d,"nalja","s_date");
                var price=LegacyMoney(amount);var due=LegacyMoney(misu);
                var ibkeum=V(d,"ibkeum");
                string? flow=table=="suib"?V(d,"suji") switch{"1"=>"in","2"=>"out",_=>null}:null;
                string? issue=table switch{
                    "suib" when d.ContainsKey("del_gb")&&V(d,"del_gb") is not ("1" or "2")=>"금강 삭제 구분 확인 필요",
                    "suib" when price==null=>"금액 확인 필요",
                    "suib" when flow==null=>"입출금 구분 확인 필요",
                    "haengsa" when price==null||due==null||due>price=>"동참금과 미납금 확인 필요",
                    "haengsa" when ibkeum!=""&&LegacyMoney(ibkeum)!=price-due=>"동참금과 입금액·미납금 합계 불일치",
                    _=>null
                };
                var dayValue=Date(day);var endValue=Date(V(d,"e_date"));
                string? method=table!="suib"?null:V(d,"si_gb") switch{"2"=>"현금","3"=>"카드","4"=>"통장1","5"=>"통장2",_=>null};
                var months=table!="jeonggi_hs"?"":string.Join(" ",Enumerable.Range(1,12).Where(i=>V(d,"m"+i)!="").Select(i=>i+"월 "+V(d,"m"+i)));
                var link=Match(d,V(d,"irum"));
                if(issue==null&&table=="suib"&&dayValue==null)issue="거래일 확인 필요";
                if(category=="금강 삭제 내역")issue=null; // A retained reference, never an active ledger row.
                records.Add(new Row{Kind="history",Id=Util.Id(),Link=link,Category=category,
                    Flow=flow,ReviewNote=issue,LegacyAccount=table=="suib"?V(d,"ghm"):null,
                    LegacyClose=table=="suib"?V(d,"settle") switch{"O"=>"결산","X"=>"미결산",_=>null}:null,
                    External=ReferenceKey(table,primary,d),Guest=V(d,"irum"),Name=string.IsNullOrWhiteSpace(title)?category:title,
                    LegacyEventNo=V(d,"hnum"),Intention=table=="haengsa"&&V(d,"gido").Length<=1200?V(d,"gido"):null,
                    Day=dayValue,End=string.CompareOrdinal(endValue,dayValue)>=0?endValue:null,Amount=price??0,LegacyDue=due,Place=V(d,"hcode"),Method=method,
                    Note=Join(V(d,"bigo","memo"),V(d,"gido"),amount==""?"":"이전 금액 "+amount,misu==""?"":"미납 "+misu,
                        V(d,"ibkeum")==""?"":"입금 "+V(d,"ibkeum"),method,day,months,V(d,"del_gb")==""?"":"[원본 구분 "+V(d,"del_gb")+"]")});
            }
        }
        if(records.Count==0)throw new DeskError("가져올 수 있는 자료가 없습니다. 금강 장부와 표 형식을 확인해 주세요.");
        if(skipped>0)warnings.Add($"이름이나 번호가 없는 항목 {skipped}건을 제외했습니다.");
        if(headReview.Count>0)warnings.Add($"대주 확인이 필요한 가구가 {headReview.Count}곳입니다. 원본과 대조한 뒤 맞는 가구만 선택하세요.");
        if(unknown>0)warnings.Add($"대주가 불분명한 {unknown}가구는 첫 등록자를 대주로 표시합니다.");
        if(missing>0)warnings.Add($"고유 번호가 불충분한 {missing}건은 변경 후 중복될 수 있습니다. 반영 전 대조하세요.");
        if(uncertain>0)warnings.Add($"이름이 일치하지 않거나 동명이인인 {uncertain}건은 자동으로 연결하지 않았습니다.");
        if(partial>0)warnings.Add($"생일을 확인해야 하는 신도 {partial}명은 원본 표기를 메모에 보관합니다.");
        warnings.Add("신도·가족·영가의 주요 항목을 변환합니다. 생일 구분과 복위 관계를 확인하세요. 이전 내역은 조회용이며 새 결산에 합산하지 않습니다.");
        return new ImportPlan(format,digest,records.ToArray(),counts,warnings){HeadReview=headReview,PriorKeys=priorKeys,Unmapped=skipped,Uncertain=uncertain+unknown,PartialDates=partial};
    }
}
