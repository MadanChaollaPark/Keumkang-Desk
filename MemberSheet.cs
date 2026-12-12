using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace KeumkangDesk;

internal readonly record struct SheetLine(int Number,bool HasCode);

internal static partial class Import
{
    // A BOM is a declaration. Never silently salvage a damaged UTF file as CP949.
    static (string Text,string Name) DecodeSheet(byte[] bytes)
    {
        try{
            if(bytes is [0xff,0xfe,..])return (new UnicodeEncoding(false,true,true).GetString(bytes,2,bytes.Length-2),"UTF-16 LE");
            if(bytes is [0xfe,0xff,..])return (new UnicodeEncoding(true,true,true).GetString(bytes,2,bytes.Length-2),"UTF-16 BE");
            if(bytes is [0xef,0xbb,0xbf,..])return (new UTF8Encoding(false,true).GetString(bytes,3,bytes.Length-3),"UTF-8");
            try{return (new UTF8Encoding(false,true).GetString(bytes),"UTF-8");}
            catch(DecoderFallbackException){
                Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
                return (Encoding.GetEncoding(949,EncoderFallback.ExceptionFallback,DecoderFallback.ExceptionFallback).GetString(bytes),"CP949");
            }
        }catch(DecoderFallbackException){throw new DeskError("한글 인코딩을 읽지 못했습니다. 원본에서 UTF-8로 다시 내보내 주세요.");}
    }

    static string? SheetBirth(string value,string? calendar)
    {
        if(value=="")return null;
        string s=value.Replace('.','-').Replace('/','-');
        if(s.Length==8&&s.All(char.IsAsciiDigit))s=s[..4]+"-"+s[4..6]+"-"+s[6..];
        if(calendar is "음력" or "윤달"){
            var parts=s.Split('-');
            if(parts.Length==3&&parts[0].Length==4&&parts[1].Length is 1 or 2&&parts[2].Length is 1 or 2&&parts.All(p=>p.All(char.IsAsciiDigit))){
                string date=parts[0]+"-"+parts[1].PadLeft(2,'0')+"-"+parts[2].PadLeft(2,'0');
                _=DateTools.AsSolar(date,calendar);
                return date;
            }
        }else if(DateOnly.TryParseExact(s,"yyyy-M-d",CultureInfo.InvariantCulture,DateTimeStyles.None,out var day))
            return day.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
        throw new DeskError("생년월일은 YYYY-MM-DD 형식으로 작성하고 음양을 확인하세요.");
    }

    static ImportPlan ReadMemberSheet(byte[] bytes,string format)
    {
        if(format is not ("xlsx" or "csv" or "tsv" or "txt"))throw new DeskError("신도 CSV, 탭 구분 텍스트 또는 엑셀(.xlsx)을 선택해 주세요.");
        var sourceLines=new List<int>();
        bool book=format=="xlsx";
        var (data,encoding)=book?(Workbook.ConvertFirstSheet(bytes,sourceLines),"첫 시트"):DecodeSheet(bytes);
        if(data.Contains('\0'))throw new DeskError("일반 텍스트가 아닙니다. 파일 형식과 문자 인코딩을 확인하세요.");
        var warnings=new List<string>();
        var records=new List<Row>();var lines=new List<SheetLine>();
        string digest=Convert.ToHexString(SHA256.HashData(bytes));
        string label=format.ToUpperInvariant()+" · "+encoding;
        using var csv=ReadCsv(data).GetEnumerator();
        if(!csv.MoveNext())throw new DeskError("명부에 내용이 없습니다.");
        var keys=csv.Current.Select(Header).ToArray();
        if(keys.Where(x=>x!="").GroupBy(x=>x).Any(g=>g.Count()>1))
            throw new DeskError("같은 항목의 열 제목이 두 개 이상입니다. 한 열만 남겨 주세요.");
        if(keys.Contains("축원번호"))return ReadList(keys,csv,digest,label);
        if(!keys.Contains("name"))throw new DeskError("첫 행에 ‘이름’ 열이 있어야 합니다. 예시 양식을 참고해 주세요.");
        bool[] used=keys.Select(k=>k is "name" or "birth" or "phone" or "land" or "code" or "dharma" or "address" or "zip" or "calendar" or "note" or "category").ToArray();
        var omitted=new SortedSet<int>();
        int record=1,unclassified=0,possibleMissingZero=0;
        while(csv.MoveNext()){
            record++;
            var parts=csv.Current;
            if(parts.All(string.IsNullOrWhiteSpace))continue;
            int line=book?sourceLines[record-1]:record;
            try{
                if(parts.Count!=keys.Length)throw new DeskError("열 개수가 첫 행과 다릅니다.");
                var d=new Dictionary<string,string>();
                for(int k=0;k<keys.Length;k++){
                    if(used[k])d[keys[k]]=parts[k].Trim();
                    else if(!string.IsNullOrWhiteSpace(parts[k]))omitted.Add(k+1);
                }
                string name=V(d,"name");
                if(name=="")throw new DeskError("이름이 비었습니다.");
                string birth=V(d,"birth"),code=V(d,"code"),phone=V(d,"phone").TrimStart('\''),land=V(d,"land").TrimStart('\'');
                string? calendar=V(d,"calendar") switch{
                    "양" or "양력"=>"양력","음" or "음력"=>"음력","윤" or "윤달" or "윤음력"=>"윤달",
                    "" when birth==""=>null,_=>"미확인"
                };
                if(calendar=="미확인")unclassified++;
                if(code.Length>120||code.Any(char.IsControl))throw new DeskError("신도번호는 줄바꿈 없이 120자 이내로 적어 주세요.");
                if(Regex.IsMatch(phone,@"^10[0-9]{8}$"))possibleMissingZero++;
                foreach(var id in new[]{phone,land,code,V(d,"zip")})
                    if(Regex.IsMatch(id,@"^[+-]?[0-9]+(?:[.,][0-9]+)?[eE][+-]?[0-9]+$"))
                        throw new DeskError("번호가 지수로 표시됩니다. 원본에서 앞자리 0까지 확인한 텍스트를 사용하세요.");
                var r=new Row{Kind="member",Id=Util.Id(),External="csv:"+(code!=""?code:digest[..16]+":"+record),
                    Name=name,Dharma=V(d,"dharma"),Phone=phone,Land=land,Address=V(d,"address"),Zip=V(d,"zip"),
                    Day=SheetBirth(birth,calendar),Calendar=calendar,Note=V(d,"note"),Category=V(d,"category")};
                r.Normalize();records.Add(r);lines.Add(new(line,code!=""));
            }catch(DeskError e){throw new DeskError($"명부 {line}행을 확인하세요. {e.Message}");}
            if(records.Count>150000)throw new DeskError("한 번에 15만 건 이하로 나누어 주세요.");
        }
        if(records.Count==0)throw new DeskError("명부에서 가져올 수 있는 행이 없습니다. 첫 행과 자료를 확인해 주세요.");
        if(omitted.Count>0)warnings.Add($"내용이 있어도 반영하지 않는 열이 {omitted.Count}개 있습니다. 왼쪽부터 {string.Join(", ",omitted.Take(12))}번째 열{(omitted.Count>12?" 등":"")}입니다. CSV 양식과 원본을 대조하세요.");
        if(unclassified>0)warnings.Add($"음양 구분이 없거나 불명확한 {unclassified}건은 ‘미확인’으로 둡니다. 생일 명단을 만들기 전에 확인하세요.");
        if(possibleMissingZero>0)warnings.Add($"휴대전화 {possibleMissingZero}건은 앞자리 0이 누락됐을 수 있습니다. 원본과 대조하세요. 해주가 임의로 숫자를 붙이지 않습니다.");
        warnings.Add("기존 신도를 덮어쓰지 않습니다. 기존 번호가 없고 연락처를 확인할 수 없는 동명이인은 별도 등록됩니다. 가족 관계는 등록 후 연결해 주세요.");
        return new ImportPlan(label,digest,records.ToArray(),new(){{"csv",records.Count}},warnings){Sheet=lines.ToArray()};
    }

    // Use the first delimiter outside a quoted header. A tab in a quoted title isn't a separator.
    static char Separator(string text)
    {
        bool quoted=false;
        foreach(char c in text){
            if(c=='"')quoted=!quoted;
            else if(!quoted){
                if(c is ',' or '\t')return c;
                if(c is '\r' or '\n')break;
            }
        }
        return ',';
    }

    static IEnumerable<List<string>> ReadCsv(string text)
    {
        char delim=Separator(text);
        var row=new List<string>();var value=new StringBuilder();
        bool quoted=false,closed=false;int record=1;
        for(int i=0;i<text.Length;i++){
            char c=text[i];
            if(quoted){
                if(c!='"')value.Append(c);
                else if(i+1<text.Length&&text[i+1]=='"'){value.Append('"');i++;}
                else{quoted=false;closed=true;}
            }else if(c==delim||c is '\n' or '\r'){
                row.Add(value.ToString());value.Clear();closed=false;
                if(row.Count>250||row.Count==250&&c==delim)throw new DeskError("명부 열이 너무 많습니다. 최대 250열까지 읽습니다.");
                if(c!=delim){
                    if(c=='\r'&&i+1<text.Length&&text[i+1]=='\n')i++;
                    yield return row;row=new();record++;
                }
            }else if(closed){
                if(c!=' ')throw new DeskError($"명부 {record}행에 닫는 따옴표 뒤의 글자가 있습니다.");
            }else if(c=='"'){
                if(value.Length>0&&!string.IsNullOrWhiteSpace(value.ToString()))throw new DeskError($"명부 {record}행의 따옴표 위치를 확인하세요.");
                value.Clear();quoted=true;
            }else value.Append(c);
            if(value.Length>1000000)throw new DeskError($"명부 {record}행의 한 칸이 너무 큽니다.");
        }
        if(quoted)throw new DeskError($"명부 {record}행의 따옴표가 닫히지 않았습니다.");
        if(row.Count>0||value.Length>0||closed){row.Add(value.ToString());yield return row;}
    }
}
