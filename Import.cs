using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Dict=System.Collections.Generic.Dictionary<string,string>;

namespace KeumkangDesk;

// Parses a small data-only subset of mysqldump text. No database engine receives the input.
internal static partial class Import
{
    static readonly string[] Tables=["sindo1","sindo2","youngga","hmaster","haengsa","suib"];
    static readonly Dictionary<string,HashSet<string>> Fields=new(){
        ["sindo1"]=new("mcode daeju phone1 handphone ddd zcode juso bunji dong bigo nalja".Split()),
        ["sindo2"]=new("mcode rcode irum birum famiry yy mm dd pm handphone phone1 bigo ox".Split()),
        ["youngga"]=new("mcode rcode num yirum birum bon ygwoan ibil sex bgwoan".Split()),
        ["hmaster"]=new("hnum h_title".Split()),
        ["haengsa"]=new("mcode rcode hnum hcode s_date e_date hsjsno irum keum misu gido bigo".Split()),
        ["suib"]=new("mcode rcode nalja ghm snm irum bigo keum num si_gb".Split())
    };
    static string V(Dict d, params string[] keys){
        foreach(string k in keys)if(d.TryGetValue(k,out string? s)&&!string.IsNullOrWhiteSpace(s))return s.Trim();
        return "";
    }
    static string Join(params string?[] parts)=>string.Join(" ",parts.Where(x=>!string.IsNullOrWhiteSpace(x)).Distinct());
    static string? Date(string value){
        string s=value.Trim().Replace(".","-").Replace("/","-");
        if(s.Length>=10 && Util.Date(s[..10]))return s[..10];
        return DateOnly.TryParseExact(s,["yyyyMMdd","yyyy-M-d"],CultureInfo.InvariantCulture,DateTimeStyles.None,out var dt)?dt.ToString("yyyy-MM-dd"):null;
    }
    static string? Birth(Dict d){
        var yr=V(d,"yy");
        if(yr.Length!=4 || !int.TryParse(V(d,"mm"),out var m) || !int.TryParse(V(d,"dd"),out var day))return null;
        return Date($"{yr}-{m:D2}-{day:D2}");
    }
    public static ImportPlan Parse(byte[] bytes,string format)
    {
        if(bytes.Length==0 || bytes.Length>100*1024*1024)throw new DeskError("크기가 100MB 이하인 SQL 또는 CSV 파일을 선택하세요.");
        string data,encoding="UTF-8";
        if(format=="xlsx"){data=Workbook.ConvertFirstSheet(bytes);encoding="첫 시트";}
        else try{data=new UTF8Encoding(false,true).GetString(bytes);}
        catch(DecoderFallbackException){
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);encoding="CP949";
            try{data=Encoding.GetEncoding(949,EncoderFallback.ExceptionFallback,DecoderFallback.ExceptionFallback).GetString(bytes);}
            catch(DecoderFallbackException){throw new DeskError("한글 인코딩을 읽지 못했습니다. UTF-8 파일로 저장해 주세요.");}
        }
        data=data.TrimStart('\ufeff');
        if(data.Contains('\0'))throw new DeskError("텍스트 파일만 지원합니다. 압축 파일은 먼저 풀어 주세요.");
        var warnings=new List<string>();
        var records=new List<Row>();
        string digest=Convert.ToHexString(SHA256.HashData(bytes));
        var counts=new Dictionary<string,int>();
        if(format is "csv" or "xlsx"){
            var csv=ReadCsv(data).GetEnumerator();
            if(!csv.MoveNext())throw new DeskError("CSV 파일에 내용이 없습니다.");
            var keys=csv.Current.Select(s=>s.Trim().ToLowerInvariant()).ToArray();
            if(!keys.Any(x=>x is "이름" or "성명" or "신도명" or "name" or "irum"))throw new DeskError("첫 행에 ‘이름’ 열이 있어야 합니다. 예시 양식을 참고해 주세요.");
            int line=1;
            while(csv.MoveNext()){
                line++;
                var parts=csv.Current;
                if(parts.All(string.IsNullOrWhiteSpace))continue;
                if(parts.Count!=keys.Length)throw new DeskError($"CSV {line}행의 열 개수가 다릅니다.");
                var d=new Dict();
                for(int k=0;k<keys.Length;k++)d[keys[k]]=parts[k].Trim();
                string name=V(d,"이름","성명","신도명","name","irum");
                if(name=="")throw new DeskError($"CSV {line}행의 이름이 비었습니다.");
                var birth=V(d,"생년월일","생일","birth","day");
                if(birth!="" && !Util.Date(birth) && Date(birth)==null)throw new DeskError($"CSV {line}행의 생년월일은 YYYY-MM-DD 형식으로 작성해 주세요.");
                string phone=V(d,"휴대전화","휴대폰","연락처","전화번호","phone","handphone");
                string code=V(d,"번호","신도번호","신도코드","code");
                records.Add(new Row{Kind="member",Id=Util.Id(),External="csv:"+(code!=""?code:digest[..16]+":"+line),
                    Name=name,Dharma=V(d,"법명","불명","dharma","birum"),Phone=phone.TrimStart('\''),
                    Land=V(d,"집전화","land").TrimStart('\''),Address=V(d,"주소","address","juso"),Zip=V(d,"우편번호","zip"),
                    Day=Date(birth),Calendar=V(d,"음양","달력","calendar"),Note=V(d,"비고","메모","note"),Category=V(d,"성별","category")});
                if(records.Count>150000)throw new DeskError("한 번에 15만 건 이하로 나누어 주세요.");
            }
            counts["csv"]=records.Count;
            warnings.Add("신도번호 또는 이름과 휴대전화가 같은 기존 신도는 건너뜁니다. 가족 관계는 등록 후 연결해 주세요.");
        }else if(format=="sql"){
            var tables=ReadSql(data);
            foreach(var item in tables)if(item.Value.Count>0)counts[item.Key]=item.Value.Count;
            var heads=new Dictionary<string,string>();var people=new Dictionary<string,string>();
            int skipped=0,unknown=0;
            var families=tables["sindo2"].ToLookup(x=>V(x,"mcode"));
            var addresses=tables["sindo1"].Where(x=>V(x,"mcode")!="").GroupBy(x=>V(x,"mcode")).ToDictionary(g=>g.Key,g=>g.First());
            foreach(string id in addresses.Keys.Concat(families.Select(g=>g.Key)).Distinct()){
                var address=addresses.GetValueOrDefault(id)??new Dict();
                var list=families[id].Where(x=>V(x,"irum")!="").ToList();
                if(id==""){skipped+=list.Count;continue;}
                var head=list.FirstOrDefault(x=>V(x,"irum")==V(address,"daeju"))??list.FirstOrDefault(x=>V(x,"famiry") is "본인" or "대주");
                if(head==null && V(address,"daeju")!=""){
                    head=new Dict{{"irum",V(address,"daeju")},{"rcode","head"}};
                    list.Insert(0,head);
                }
                if(head==null && list.Count>0){head=list[0];unknown++;}
                if(head==null){skipped++;continue;}
                string headId=Util.Id();
                heads[id]=headId;
                int seq=0;
                foreach(var person in list.OrderBy(x=>x==head?0:1)){
                    bool isHead=person==head;seq++;
                    string rid=V(person,"rcode"); if(rid=="")rid="row"+seq;
                    var uid=isHead?headId:Util.Id();
                    people[id+"/"+rid]=uid;
                    var p=V(person,"handphone");
                    string memo=Join(V(person,"bigo"),isHead?V(address,"bigo"):"");
                    string pm=V(person,"pm");
                    string? birthday=Birth(person);
                    if(V(person,"yy")!="")memo=Join(memo,"[이전 생일 "+V(person,"yy")+"."+V(person,"mm")+"."+V(person,"dd")+" "+pm+"]");
                    records.Add(new Row{Id=uid,Kind="member",Name=V(person,"irum"),External="sindo:"+id+"/"+rid,
                        Link=isHead?null:headId,Relation=isHead?"대주":V(person,"famiry"),Dharma=V(person,"birum"),Day=birthday,
                        Calendar=pm is "음력" or "음"?"음력":pm is "양력" or "양"?"양력":"미확인",
                        Phone=p!=""?p:isHead?V(address,"handphone"):null,Land=V(person,"phone1")!=""?V(person,"phone1"):isHead?Join(V(address,"ddd"),V(address,"phone1")):null,
                        Zip=V(address,"zcode"),Address=Join(V(address,"juso")!=""?V(address,"juso"):V(address,"dong"),V(address,"bunji")),
                        Note=memo});
                }
            }
            string? Match(Dict d){
                var id=V(d,"mcode");
                return people.GetValueOrDefault(id+"/"+V(d,"rcode"))??heads.GetValueOrDefault(id);
            }
            foreach(var d in tables["youngga"]){
                if(V(d,"yirum")==""){skipped++;continue;}
                string n=V(d,"num","rcode");var link=Match(d);
                records.Add(new Row{Kind="spirit",Id=Util.Id(),Name=V(d,"yirum"),Category=V(d,"bon"),Relation=V(d,"ygwoan"),
                    Day=Date(V(d,"ibil")),Dharma=V(d,"birum"),Link=link,Guest=link==null?"복위자 미확인":null,
                    External="youngga:"+V(d,"mcode")+"/"+n+"/"+Util.Dig(V(d,"yirum")+"|"+V(d,"ibil"))[..10],
                    Note=Join(V(d,"bgwoan"),V(d,"ibil")==""?"":"[이전 기일 "+V(d,"ibil")+"]")});
            }
            var events=tables["hmaster"].GroupBy(d=>V(d,"hnum")).ToDictionary(g=>g.Key,g=>V(g.First(),"h_title"));
            foreach(var table in new[]{"haengsa","suib"}){
                int ordinal=0;
                foreach(var d in tables[table]){
                    bool money=table=="suib";ordinal++;
                    var title=money?V(d,"ghm","snm"):events.GetValueOrDefault(V(d,"hnum"));
                    var key=money?V(d,"num"):V(d,"hsjsno")+"/"+V(d,"hnum")+"/"+V(d,"rcode");
                    var amount=V(d,"keum");string misu=V(d,"misu");
                    var day=V(d,"nalja","s_date");
                    records.Add(new Row{Kind="history",Id=Util.Id(),Link=Match(d),Category=money?"이전 회계":"이전 행사",
                        External=table+":"+key+"/"+Util.Dig(V(d,"mcode")+"|"+day+"|"+amount+"|"+ordinal)[..15],
                        Guest=V(d,"irum"),Name=string.IsNullOrWhiteSpace(title)?(money?"이전 입출금":"이전 행사"):title,
                        Day=Date(day),Note=Join(V(d,"bigo"),V(d,"gido"),"이전 금액 "+amount,misu==""?"":"미납 "+misu,day)});
                }
            }
            if(skipped>0)warnings.Add($"이름이나 번호가 없는 항목 {skipped}건을 제외했습니다.");
            if(unknown>0)warnings.Add($"대주가 불분명한 {unknown}가구는 첫 등록자를 대주로 표시합니다.");
            warnings.Add("신도·가족·영가의 주요 항목만 변환합니다. 생일 구분과 복위 관계는 확인해 주세요. 기존 회계·행사는 조회 전용으로 보관하며 새 결산에 합산하지 않습니다.");
        }else throw new DeskError("SQL 또는 CSV 형식을 선택해 주세요.");
        if(records.Count==0)throw new DeskError("가져올 수 있는 행이 없습니다. 표 이름과 파일 형식을 확인해 주세요.");
        return new ImportPlan(format.ToUpperInvariant()+" · "+encoding,digest,records.ToArray(),counts,warnings);
    }
    static IEnumerable<List<string>> ReadCsv(string text){
        char delim=text.Split('\n',2)[0].Contains('\t')?'\t':',';
        var row=new List<string>();var value=new StringBuilder();bool quote=false;
        for(int i=0;i<text.Length;i++){
            char c=text[i];
            if(c=='"'){
                if(quote && i+1<text.Length && text[i+1]=='"'){value.Append('"');i++;}
                else quote=!quote;
            }else if(!quote && (c==delim || c is '\n' or '\r')){
                row.Add(value.ToString());value.Clear();
                if(row.Count>250)throw new DeskError("CSV 열이 너무 많습니다.");
                if(c!=delim){if(c=='\r' && i+1<text.Length && text[i+1]=='\n')i++;yield return row;row=new();}
            }else value.Append(c);
        }
        if(quote)throw new DeskError("CSV 따옴표가 닫히지 않았습니다.");
        if(row.Count>0 || value.Length>0){row.Add(value.ToString());yield return row;}
    }
    static readonly Regex Start=new(@"(?im)^[\t ]*(?:(?<create>CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?)|INSERT\s+(?:IGNORE\s+)?INTO\s+)(?:\x60?\w+\x60?\.)?\x60?(?<name>sindo1|sindo2|youngga|hmaster|haengsa|suib)\x60?(?=\s|\()", RegexOptions.CultureInvariant,TimeSpan.FromSeconds(15));
    static Dictionary<string,List<Dict>> ReadSql(string text)
    {
        var tables=Tables.ToDictionary(t=>t,t=>new List<Dict>());
        var cols=new Dictionary<string,string[]>();
        int i=0,count=0;
        void Ws(){while(i<text.Length && char.IsWhiteSpace(text[i]))i++;}
        bool Eat(char c){Ws();if(i>=text.Length||text[i]!=c)return false;i++;return true;}
        string Piece(bool definition=false){
            Ws();var b=new StringBuilder();int level=0;char quote='\0';
            for(;i<text.Length;i++){
                char c=text[i];
                if(quote!='\0'){
                    if(c=='\\' && i+1<text.Length){
                        char next=text[++i];b.Append(next switch {'n'=>'\n','t'=>'\t','r'=>'\r','0'=>' ',_=>next});continue;
                    }
                    if(c==quote){
                        if(i+1<text.Length && text[i+1]==quote){i++;b.Append(c);continue;}
                        quote='\0';continue;
                    }
                    if(b.Length<65536)b.Append(c);
                }else if(c is '\'' or '"' or '\x60')quote=c;
                else if((c==','||c==')') && level==0)break;
                else{
                    if(c=='(')level++;if(c==')')level--;
                    if(b.Length<65536)b.Append(c);
                }
            }
            var value=b.ToString().Trim();
            return !definition && value.Equals("NULL",StringComparison.OrdinalIgnoreCase)?"":value;
        }
        while(i<text.Length){
            var match=Start.Match(text,i);if(!match.Success)break;i=match.Index+match.Length;
            var table=match.Groups["name"].Value.ToLowerInvariant();bool definition=match.Groups["create"].Success;
            string[]? names=null;
            if(Eat('(')){
                var keys=new List<string>();
                do{
                    var part=Piece(true);
                    var k=part.Split((char[]?)null,StringSplitOptions.RemoveEmptyEntries).FirstOrDefault()?.ToLowerInvariant()??"";
                    if(k is not ("primary" or "key" or "constraint" or "unique" or "fulltext" or "foreign" or "check" or "spatial"))keys.Add(k);
                }while(Eat(','));
                if(!Eat(')'))throw new DeskError("표 정의가 완전하지 않습니다. 원본 SQL 백업을 확인해 주세요.");
                names=keys.ToArray();
            }
            if(definition){if(names!=null)cols[table]=names;continue;}
            names??=cols.GetValueOrDefault(table);
            if(names==null || names.Length==0)throw new DeskError($"{table} 열 이름을 확인할 수 없습니다. CREATE TABLE이 포함된 SQL 백업이 필요합니다.");
            Ws();
            if(!text.AsSpan(i).StartsWith("values",StringComparison.OrdinalIgnoreCase))throw new DeskError($"지원하지 않는 {table} 입력 형식입니다.");
            i+=6;
            do{
                if(!Eat('('))throw new DeskError($"{table} 행이 완전하지 않습니다.");
                var d=new Dict();int index=0;
                do{
                    var v=Piece();
                    if(index<names.Length && Fields[table].Contains(names[index]))d[names[index]]=v;
                    index++;
                }while(Eat(','));
                if(!Eat(')') || index!=names.Length)throw new DeskError($"{table} 열 개수가 일치하지 않습니다. 가져오기를 중단했습니다.");
                tables[table].Add(d);
                if(++count>200000)throw new DeskError("20만 행 이하로 나누어 가져와 주세요.");
            }while(Eat(','));
            if(!Eat(';'))throw new DeskError("완료되지 않은 SQL 구문입니다. 원본 백업을 확인해 주세요.");
        }
        return tables;
    }
}
