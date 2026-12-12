using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Dict=System.Collections.Generic.Dictionary<string,string>;

namespace KeumkangDesk;

// Parses a small data-only subset of mysqldump text. No database engine receives the input.
internal static partial class Import
{
    internal static readonly Dictionary<string,HashSet<string>> Fields=new(){
        ["sindo1"]=new("mcode daeju phone1 handphone ddd zcode juso bunji dong bigo nalja gubun addbm mdsw1 mdsw2 mdsw3 mdsw4 mdsw5 mdsw6 mdsw7 mdsw8 mdsw9 mdsw10".Split()),
        ["sindo2"]=new("mcode rcode irum birum famiry yy mm dd pm stime handphone phone1 bigo ox gubun".Split()),
        ["youngga"]=new("mcode rcode num yirum birum bon ygwoan ibil sex bgwoan pm mm dd mang mangend ycnt".Split()),
        ["modum"]=new("hnum mdtit".Split()),
        ["hmaster"]=new("hnum h_title keum h_class period yy gubun_cd gubun_na bigo".Split()),
        ["ysgs"]=new("ghm yyyy keum_ys".Split()),
        ["sujicd"]=new("ghm suji gcd_1 hcd_1 mcd bigo".Split()),
        ["hsjeobsu"]=new("hsjsno hnum mcode sname sny keum misu".Split()),
        ["yghs"]=new("hnum mcode ycode ygyy hcode rcode num yirum birum bon bgwoan ygwoan mang mangend s_date e_date".Split()),
        ["haengsa"]=new("num mcode rcode hnum hcode s_date e_date hsjsno irum keum misu ibkeum gido bigo hsyy".Split()),
        ["suib"]=new("mcode rcode nalja ghm snm mcd suji settle irum bigo keum num si_gb hnum del_gb".Split()),
        ["keumcld"]=new("no nalja head memo".Split()),
        ["chuck_memo"]=new("no mcode nalja memo".Split()),
        ["jeonggi_hs"]=new("mcode rcode hnum irum keum misu sname hsjsno sny ibkeum m1 m2 m3 m4 m5 m6 m7 m8 m9 m10 m11 m12".Split()),
        ["sunab"]=new("mcode rcode hnum irum keum misu sname hsjsno sny ibkeum".Split())
    };
    internal static Dictionary<string,List<Dict>> NewTables()=>Fields.Keys.ToDictionary(t=>t,t=>new List<Dict>());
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
    internal static string Header(string key)=>key.Trim().ToLowerInvariant() switch{
        "이름" or "성명" or "신도명" or "name" or "irum"=>"name",
        "생년월일" or "생일" or "birth" or "day"=>"birth",
        "휴대전화" or "휴대폰" or "연락처" or "전화번호" or "phone" or "handphone"=>"phone",
        "집전화" or "land"=>"land",
        "번호" or "신도번호" or "신도코드" or "code"=>"code",
        "법명" or "불명" or "dharma" or "birum"=>"dharma",
        "주소" or "address" or "juso"=>"address",
        "우편번호" or "zip"=>"zip",
        "음양" or "달력" or "calendar"=>"calendar",
        "비고" or "메모" or "note"=>"note",
        "성별" or "category"=>"category",
        var label=>label
    };
    public static ImportPlan Parse(byte[] bytes,string format)
    {
        if(bytes.Length==0 || bytes.Length>100*1024*1024)throw new DeskError("크기가 100MB 이하인 SQL 또는 CSV 파일을 선택하세요.");
        if(format=="xls")throw new DeskError("이전 엑셀 형식(.xls)입니다. 원본은 보관하고 복사본을 엑셀에서 .xlsx로 다시 저장하세요.");
        if(format=="sql"){using var source=new MemoryStream(bytes,false);return ReadBackup(source,"source.sql","all");}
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
            var keys=csv.Current.Select(Header).ToArray();
            if(keys.Where(x=>x!="").GroupBy(x=>x).Any(g=>g.Count()>1))
                throw new DeskError("같은 항목의 열 제목이 두 개 이상입니다. 한 열만 남겨 주세요.");
            if(keys.Contains("축원번호"))return ReadList(keys,csv,digest,format.ToUpperInvariant()+" · "+encoding);
            if(!keys.Contains("name"))throw new DeskError("첫 행에 ‘이름’ 열이 있어야 합니다. 예시 양식을 참고해 주세요.");
            int line=1;
            while(csv.MoveNext()){
                line++;
                var parts=csv.Current;
                if(parts.All(string.IsNullOrWhiteSpace))continue;
                if(parts.Count!=keys.Length)throw new DeskError($"CSV {line}행의 열 개수가 다릅니다.");
                var d=new Dict();
                for(int k=0;k<keys.Length;k++)d[keys[k]]=parts[k].Trim();
                string name=V(d,"name");
                if(name=="")throw new DeskError($"CSV {line}행의 이름이 비었습니다.");
                var birth=V(d,"birth");
                if(birth!="" && !Util.Date(birth) && Date(birth)==null)throw new DeskError($"CSV {line}행의 생년월일은 YYYY-MM-DD 형식으로 작성해 주세요.");
                string phone=V(d,"phone");
                string code=V(d,"code");
                records.Add(new Row{Kind="member",Id=Util.Id(),External="csv:"+(code!=""?code:digest[..16]+":"+line),
                    Name=name,Dharma=V(d,"dharma"),Phone=phone.TrimStart('\''),
                    Land=V(d,"land").TrimStart('\''),Address=V(d,"address"),Zip=V(d,"zip"),
                    Day=Date(birth),Calendar=V(d,"calendar"),Note=V(d,"note"),Category=V(d,"category")});
                if(records.Count>150000)throw new DeskError("한 번에 15만 건 이하로 나누어 주세요.");
            }
            counts["csv"]=records.Count;
            warnings.Add("신도번호 또는 이름과 휴대전화가 같은 기존 신도는 건너뜁니다. 가족 관계는 등록 후 연결해 주세요.");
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
    static readonly string BusinessTable=@"(?:\x60?(?<owner>[\w-]+)\x60?\s*\.\s*)?\x60?(?<name>"+string.Join("|",Fields.Keys.Select(Regex.Escape))+@")\x60?(?=\s|\(|;|$)";
    static readonly Regex Start=new(@"(?i)\A\s*(?:(?<create>CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?)|(?:INSERT|REPLACE)\s+(?:(?:LOW_PRIORITY|DELAYED|HIGH_PRIORITY)\s+)?(?:IGNORE\s+)?(?:INTO\s+)?)"+BusinessTable,
        RegexOptions.CultureInvariant,TimeSpan.FromSeconds(2));
    static readonly Regex Mutation=new(@"(?i)\A\s*(?:(?:UPDATE\s+(?:LOW_PRIORITY\s+)?(?:IGNORE\s+)?)|(?<clear>DELETE\s+(?:LOW_PRIORITY\s+)?(?:QUICK\s+)?(?:IGNORE\s+)?FROM\s+|TRUNCATE\s+(?:TABLE\s+)?|DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?)|(?:LOAD\s+DATA\s+[\s\S]{0,900}?\s+INTO\s+TABLE\s+))"+BusinessTable,
        RegexOptions.CultureInvariant,TimeSpan.FromSeconds(2));
    static bool Applies(string value)=>Start.IsMatch(value)||Mutation.IsMatch(value)||
        value.Length>3&&value.StartsWith("USE",StringComparison.OrdinalIgnoreCase)&&char.IsWhiteSpace(value[3]);
    static void ParseStatement(string text,Dictionary<string,List<Dict>> tables,Dictionary<string,string[]> cols,DumpStats stats)
    {
        int i=0;
        void Ws(){while(i<text.Length && char.IsWhiteSpace(text[i]))i++;}
        bool Eat(char c){Ws();if(i>=text.Length||text[i]!=c)return false;i++;return true;}
        string Piece(bool definition=false,bool selected=false){
            Ws();var b=new StringBuilder();int level=0;char quote='\0';
            void Put(char c){
                if(!selected&&!definition)return;
                if(b.Length>=65535){
                    if(selected)throw new DeskError("금강 자료에 65,535자를 초과한 항목이 있습니다. 잘린 값으로 대조할 수 없습니다.");
                    return;
                }
                b.Append(c);
            }
            if(selected&&i<text.Length){
                if(text.AsSpan(i).StartsWith("0x",StringComparison.OrdinalIgnoreCase))
                    throw new DeskError("이진 형식의 값은 확인할 수 없습니다. 텍스트 형식으로 저장한 SQL을 사용하세요.");
                if(text[i] is '_' or 'N' or 'n' or 'X' or 'x' or 'B' or 'b'){
                    int begin=i;
                    while(i<text.Length&&(text[i]=='_'||char.IsAsciiLetterOrDigit(text[i])))i++;
                    int end=i;
                    Ws();
                    if(i<text.Length&&text[i] is '\'' or '"'){
                        var prefix=text[begin..end].ToLowerInvariant();
                        if(prefix is not ("n" or "_euckr" or "_cp949" or "_utf8" or "_utf8mb3" or "_utf8mb4"))
                            throw new DeskError("문자 형식을 확인할 수 없는 SQL 값이 있습니다. 문자로 저장한 백업을 사용하세요.");
                    }else i=begin;
                }
            }
            bool literal=i<text.Length&&text[i] is '\'' or '"';
            for(;i<text.Length;i++){
                char c=text[i];
                if(quote!='\0'){
                    if(c=='\\' && i+1<text.Length){
                        char next=text[++i];Put(next switch {'n'=>'\n','t'=>'\t','r'=>'\r','0'=>' ',_=>next});continue;
                    }
                    if(c==quote){
                        if(i+1<text.Length && text[i+1]==quote){i++;Put(c);continue;}
                        quote='\0';continue;
                    }
                    Put(c);
                }else if(c is '\'' or '"' or '\x60')quote=c;
                else if((c==','||c==')') && level==0)break;
                else{
                    if(c=='('&&selected)throw new DeskError("SQL 계산식이 담긴 자료는 읽을 수 없습니다. 값이 저장된 전체 백업을 선택하세요.");
                    if(c=='(')level++;if(c==')')level--;
                    Put(c);
                }
            }
            var value=b.ToString().Trim();
            return !definition && !literal && value.Equals("NULL",StringComparison.OrdinalIgnoreCase)?"":value;
        }
        var mutation=Mutation.Match(text);
        if(mutation.Success){
            var affected=mutation.Groups["name"].Value.ToLowerInvariant();
            if(!SourceScope.Table(stats.Scope,affected))return;
            if(mutation.Groups["clear"].Success&&tables[affected].Count==0)return;
            throw new DeskError($"{affected} 표의 별도 변경 구문이 있습니다. 전체 백업 파일의 최종 내역을 확인할 수 없습니다.");
        }
        while(i<text.Length){
            var match=Start.Match(text,i);if(!match.Success)break;i=match.Index+match.Length;
            stats.Owner(match.Groups["owner"].Value);
            var table=match.Groups["name"].Value.ToLowerInvariant();
            if(!SourceScope.Table(stats.Scope,table))return;
            bool definition=match.Groups["create"].Success;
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
            if(definition){if(names!=null){cols[table]=names;stats.Inventory.Describe(table,names);}return;}
            names??=cols.GetValueOrDefault(table);
            if(names==null || names.Length==0)throw new DeskError($"{table} 열 이름을 확인할 수 없습니다. CREATE TABLE이 포함된 SQL 백업이 필요합니다.");
            if(names.Length>4096||names.Distinct().Count()!=names.Length)throw new DeskError($"{table} 표의 열 이름이 중복되거나 너무 많습니다.");
            stats.Inventory.Describe(table,names,true);
            Ws();
            if(!text.AsSpan(i).StartsWith("value",StringComparison.OrdinalIgnoreCase))throw new DeskError($"지원하지 않는 {table} 입력 형식입니다.");
            i+=5;if(i<text.Length&&text[i] is 'S' or 's')i++;
            do{
                if(!Eat('('))throw new DeskError($"{table} 행이 완전하지 않습니다.");
                var d=new Dict();int index=0;
                do{
                    bool use=index<names.Length&&Fields[table].Contains(names[index]);
                    var v=Piece(selected:use);
                    if(use)d[names[index]]=v;
                    index++;
                }while(Eat(','));
                if(!Eat(')') || index!=names.Length)throw new DeskError($"{table} 열 개수가 일치하지 않습니다. 가져오기를 중단했습니다.");
                if(table=="suib"&&stats.Year is { } year&&!V(d,"nalja").StartsWith(year,StringComparison.Ordinal))continue;
                tables[table].Add(d);
                if(++stats.Rows>200000)throw new DeskError(SourceScope.TooMany);
            }while(Eat(','));
            if(!Eat(';'))throw new DeskError("완료되지 않은 SQL 구문입니다. 원본 백업을 확인해 주세요.");
        }
    }
}
