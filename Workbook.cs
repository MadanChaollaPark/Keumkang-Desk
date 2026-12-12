using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Xml;
using System.Xml.Linq;

namespace KeumkangDesk;

// Read one visible sheet as values. Never start Excel, evaluate formulas, fetch
// external resources or unpack a path from a workbook onto the machine.
internal static class Workbook
{
    const string Broken="엑셀 파일의 내용이나 검사값이 맞지 않습니다. 정상적인 .xlsx 복사본을 선택하세요.";
    const string FirstMissing="첫 번째 시트를 확인할 수 없습니다. 신도 목록을 첫 탭에 두고 .xlsx 또는 CSV로 다시 저장하세요.";
    static void ReadPart(ZipArchive zip,string path,long cap,Action<XmlReader> parse)
    {
        var entry=zip.GetEntry(path)??throw new DeskError(FirstMissing);
        if(entry.Length>cap)throw new DeskError("엑셀 시트가 너무 큽니다. 필요한 항목을 CSV로 내보내세요.");
        using var source=entry.Open();
        using var payload=new ArchivePayload(source,Stream.Null,entry,Broken);
        using var reader=XmlReader.Create(payload,new XmlReaderSettings{
            DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=cap
        });
        parse(reader);
        while(reader.Read()){}
        payload.Verify();
    }

    // Excel keeps the original ZIP filename when the operator reorders tabs.
    static (string Sheet,string? Shared,bool Since1904) First(ZipArchive zip)
    {
        XElement Read(string path){
            XElement? element=null;
            ReadPart(zip,path,2*1024*1024,reader=>element=XElement.Load(reader));
            return element??throw new DeskError(FirstMissing);
        }
        var book=Read("xl/workbook.xml");
        var ns=book.Name.Namespace;
        var first=book.Element(ns+"sheets")?.Elements(ns+"sheet").FirstOrDefault()??throw new DeskError(FirstMissing);
        if(first.Attribute("state")?.Value is not (null or "visible"))
            throw new DeskError("첫 번째 탭이 숨김 상태입니다. 사용하실 목록만 표시한 복사본을 선택하세요.");
        var id=first.Attributes().FirstOrDefault(a=>a.Name.LocalName=="id")?.Value;
        var since1904=book.Element(ns+"workbookPr")?.Attribute("date1904")?.Value switch{
            "1" or "true"=>true,null or "0" or "false"=>false,_=>throw new DeskError("엑셀 날짜 기준을 확인할 수 없습니다.")
        };
        var rels=Read("xl/_rels/workbook.xml.rels");
        string? sheet=null,shared=null;
        foreach(var rel in rels.Elements().Where(e=>e.Name.LocalName=="Relationship")){
            string? type=rel.Attribute("Type")?.Value;
            bool chosen=!string.IsNullOrEmpty(id)&&rel.Attribute("Id")?.Value==id;
            if(!chosen&&type?.EndsWith("/sharedStrings",StringComparison.Ordinal)!=true)continue;
            if(rel.Attribute("TargetMode")?.Value is not (null or "Internal"))throw new DeskError(FirstMissing);
            string target=rel.Attribute("Target")?.Value??"";
            var path=target.StartsWith('/')?target[1..]:"xl/"+target;
            if(chosen){
                if(sheet!=null||type?.EndsWith("/worksheet",StringComparison.Ordinal)!=true||
                    !path.StartsWith("xl/worksheets/",StringComparison.Ordinal)||!path.EndsWith(".xml",StringComparison.Ordinal)||
                    path["xl/worksheets/".Length..].IndexOfAny(['/', '\\',':','%','#','?'])>=0)throw new DeskError(FirstMissing);
                sheet=path;
            }else{
                if(shared!=null||path!="xl/sharedStrings.xml")throw new DeskError(Broken);
                shared=path;
            }
        }
        return (sheet??throw new DeskError(FirstMissing),shared,since1904);
    }

    static int Column(string value,int line)
    {
        int n=0,k=0;
        foreach(var c in value){
            if(c<'A'||c>'Z')break;
            n=n*26+c-'A'+1;k++;
            if(n>250)throw new DeskError("엑셀 파일을 250열 이하로 줄여 주세요.");
        }
        if(n==0||!int.TryParse(value.AsSpan(k),NumberStyles.None,CultureInfo.InvariantCulture,out int index)||index!=line)
            throw new DeskError($"엑셀 {line}행의 셀 위치를 확인해 주세요.");
        return n-1;
    }
    static string TextOf(XElement item)
    {
        // Include rich text runs but exclude the separate pronunciation guide (rPh).
        var ns=item.Name.Namespace;
        return string.Concat(item.Elements().Select(x=>x.Name==ns+"t"?x.Value:x.Name==ns+"r"?x.Element(ns+"t")?.Value:null));
    }
    static string DateText(string s,int line,bool since1904)
    {
        var culture=CultureInfo.InvariantCulture;
        var error=new DeskError($"엑셀 {line}행의 날짜를 확인하세요. YYYY-MM-DD 형식으로 적어 주세요.");
        if(DateOnly.TryParseExact(s,"yyyyMMdd",culture,DateTimeStyles.None,out var plain))return plain.ToString("yyyy-MM-dd",culture);
        if(!decimal.TryParse(s,NumberStyles.Float,culture,out var serial)||serial!=decimal.Truncate(serial)||
            serial<0||serial>90000||!since1904&&serial is 0 or 60)throw error;
        var start=since1904?new DateOnly(1904,1,1):new DateOnly(1899,12,31);
        return start.AddDays((int)serial-(!since1904&&serial>60?1:0)).ToString("yyyy-MM-dd",culture);
    }
    static string Value(XElement cell,List<string> values,string? label,int line,bool since1904)
    {
        var ns=cell.Name.Namespace;
        if(cell.Element(ns+"f")!=null)throw new DeskError($"엑셀 {line}행에 수식이 있습니다. 수식 대신 값을 붙여넣고 다시 저장하세요.");
        string s=cell.Element(ns+"v")?.Value??"";
        switch(cell.Attribute("t")?.Value){
            case "s":
                if(!int.TryParse(s,out var pos)||pos<0||pos>=values.Count)throw new DeskError("엑셀 문자열을 해석할 수 없습니다.");
                return values[pos];
            case "inlineStr":
                return cell.Element(ns+"is") is { } inline?TextOf(inline):"";
            case "str":return s;
            case "d":
                if(label=="birth"&&DateTime.TryParseExact(s,["yyyy-MM-dd","yyyy-MM-dd'T'HH:mm:ss","yyyy-MM-dd'T'HH:mm:ss.FFFFFFF"],
                    CultureInfo.InvariantCulture,DateTimeStyles.None,out var date)&&date.TimeOfDay==TimeSpan.Zero)
                    return date.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
                throw new DeskError($"엑셀 {line}행의 날짜를 확인하세요.");
            case null:case "n":
                if(s=="")return "";
                if(label=="birth")return DateText(s,line,since1904);
                if(label is "phone" or "land" or "zip" or "code" or "축원번호")
                    throw new DeskError($"엑셀 {line}행의 번호에서 앞자리 0이 누락될 수 있습니다. 원본과 비교하고 텍스트 형식으로 적어 주세요.");
                return s;
            default:throw new DeskError($"엑셀 {line}행에 오류 또는 지원하지 않는 값이 있습니다. 문자와 숫자만 사용하세요.");
        }
    }

    public static string ConvertFirstSheet(byte[] content,List<int> sourceLines)
    {
        try{
            using var data=new MemoryStream(content,false);
            using var zip=new ZipArchive(data,ZipArchiveMode.Read);
            if(zip.Entries.Count>2500)throw new DeskError("시트가 너무 많습니다. 신도 목록만 CSV로 내보내세요.");
            if(zip.Entries.Select(x=>x.FullName).Distinct(StringComparer.OrdinalIgnoreCase).Count()!=zip.Entries.Count)
                throw new DeskError(Broken);
            var (sheet,shared,since1904)=First(zip);
            var values=new List<string>();
            if(shared!=null)ReadPart(zip,shared,32*1024*1024,reader=>{
                while(reader.Read()){
                    if(reader.NodeType!=XmlNodeType.Element||reader.Depth!=1||reader.LocalName!="si")continue;
                    using var sub=reader.ReadSubtree();values.Add(TextOf(XElement.Load(sub)));
                    if(values.Count>500000)throw new DeskError("엑셀 항목이 너무 많습니다. 목록을 나누어 주세요.");
                }
            });
            var csv=new StringBuilder();
            string[] columns=[];
            int line=0,count=0;
            ReadPart(zip,sheet,64*1024*1024,rows=>{
                bool inside=false;
                while(rows.Read()){
                    if(rows.Depth==1&&rows.LocalName=="sheetData")inside=rows.NodeType==XmlNodeType.Element&&!rows.IsEmptyElement;
                    if(!inside||rows.Depth!=2||rows.NodeType!=XmlNodeType.Element||rows.LocalName!="row")continue;
                    using var sub=rows.ReadSubtree();
                    var row=XElement.Load(sub);
                    if(row.Attribute("r")?.Value is { } number){
                        if(!int.TryParse(number,out var n)||n<=line||n>1048576)throw new DeskError("엑셀의 행 번호가 올바르지 않습니다.");
                        line=n;
                    }else line++;
                    var fields=new List<string>();
                    foreach(var cell in row.Elements(row.Name.Namespace+"c")){
                        int i=cell.Attribute("r")?.Value is { } location?Column(location,line):fields.Count;
                        if(i>=250||i<fields.Count)throw new DeskError($"엑셀 {line}행에 겹치거나 범위를 벗어난 열이 있습니다.");
                        while(fields.Count<i)fields.Add("");
                        // Phone, address and worker are excluded from the event reference view.
                        string? label=i<columns.Length?columns[i]:null;
                        if(columns.Length==16&&columns[1]=="행사명"&&columns[2]=="축원번호"){
                            if(i is 4 or 14 or 15)label=null;
                            if(i is 12 or 13)label="birth";
                        }
                        fields.Add(Value(cell,values,label,line,since1904));
                    }
                    if(fields.All(string.IsNullOrWhiteSpace))continue;
                    count++;
                    if(columns.Length==0){
                        var labels=fields.Select(Import.Header).ToArray();
                        if(!labels.Contains("name")&&!(labels.Contains("영가명")&&labels.Contains("복위명")&&labels.Contains("축원번호"))){
                            if(count<20)continue;
                            throw new DeskError("첫 시트의 열 제목에서 ‘이름’을 찾지 못했습니다.");
                        }
                        int width=Array.FindLastIndex(labels,s=>s!="")+1;
                        columns=labels[..width];
                    }
                    if(fields.Skip(columns.Length).Any(x=>!string.IsNullOrWhiteSpace(x)))
                        throw new DeskError($"엑셀 {line}행의 열 제목을 확인해 주세요.");
                    while(fields.Count<columns.Length)fields.Add("");
                    sourceLines.Add(line);
                    csv.AppendLine(string.Join(",",fields.Take(columns.Length).Select(v=>"\""+v.Replace("\"","\"\"")+"\"")));
                    if(csv.Length>50000000)throw new DeskError("엑셀 내용이 너무 큽니다. 목록을 나누어 주세요.");
                }
            });
            if(columns.Length==0)throw new DeskError("첫 시트에서 ‘이름’ 열을 찾을 수 없습니다.");
            return csv.ToString();
        }catch(Exception e)when(e is InvalidDataException or XmlException or IOException or NotSupportedException){
            throw new DeskError("엑셀 파일을 열 수 없습니다. 잠금이 없는 .xlsx 또는 CSV 복사본을 사용하세요.");
        }
    }
}
