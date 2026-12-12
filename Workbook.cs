using System.IO.Compression;
using System.Text;
using System.Xml;
using System.Xml.Linq;

namespace KeumkangDesk;

// Converts the first worksheet's cell values to the same controlled CSV input as text files.
// Never opens Excel, follows external links, evaluates formulas or extracts files to disk.
internal static class Workbook
{
    static XmlReader Reader(ZipArchiveEntry entry,long cap)
    {
        if(entry.Length>cap)throw new DeskError("엑셀 시트가 너무 큽니다. 필요한 항목을 CSV로 내보내세요.");
        return XmlReader.Create(entry.Open(),new XmlReaderSettings{
            DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=cap,CloseInput=true
        });
    }
    static int Column(string? value)
    {
        int n=0;if(value==null)return -1;
        foreach(var c in value){if(c<'A'||c>'Z')break;n=n*26+c-'A'+1;if(n>250)throw new DeskError("엑셀 파일을 250열 이하로 줄여 주세요.");}
        return n-1;
    }
    static string Value(XElement node,string tag)=>string.Concat(node.Descendants().Where(x=>x.Name.LocalName==tag).Select(x=>x.Value));
    public static string ConvertFirstSheet(byte[] content)
    {
        try{
            using var data=new MemoryStream(content,false);
            using var zip=new ZipArchive(data,ZipArchiveMode.Read);
            if(zip.Entries.Count>2500)throw new DeskError("시트가 너무 많습니다. 신도 목록만 CSV로 내보내세요.");
            var sheet=zip.GetEntry("xl/worksheets/sheet1.xml")??throw new DeskError("첫 번째 시트를 찾을 수 없습니다. CSV로 저장해 주세요.");
            var values=new List<string>();
            var shared=zip.GetEntry("xl/sharedStrings.xml");
            if(shared!=null){
                using var reader=Reader(shared,32*1024*1024);
                while(reader.Read()){
                    if(reader.NodeType!=XmlNodeType.Element||reader.LocalName!="si")continue;
                    using var sub=reader.ReadSubtree();values.Add(Value(XElement.Load(sub),"t"));
                    if(values.Count>500000)throw new DeskError("엑셀 항목이 너무 많습니다. 목록을 나누어 주세요.");
                }
            }
            using var rows=Reader(sheet,64*1024*1024);
            int width=0,count=0;
            var csv=new StringBuilder();
            int[] dateCols=[],telephoneCols=[];
            while(rows.Read()){
                if(rows.NodeType!=XmlNodeType.Element || rows.LocalName!="row")continue;
                using var sub=rows.ReadSubtree();
                var cells=XElement.Load(sub).Elements().Where(x=>x.Name.LocalName=="c");
                var fields=new List<string>();count++;
                foreach(var cell in cells){
                    int i=Column(cell.Attribute("r")?.Value);if(i<0)i=fields.Count;
                    if(i>=250)throw new DeskError("엑셀 파일에 열이 너무 많습니다.");
                    while(fields.Count<=i)fields.Add("");
                    if(cell.Elements().Any(x=>x.Name.LocalName=="f"))throw new DeskError($"엑셀 {count}행에 수식이 있습니다. 수식 대신 값을 붙여넣고 다시 저장하세요.");
                    var type=cell.Attribute("t")?.Value;
                    string s=Value(cell,"v");
                    if(type=="s"){
                        if(!int.TryParse(s,out var pos)||pos<0||pos>=values.Count)throw new DeskError("엑셀 문자열을 해석할 수 없습니다.");
                        s=values[pos];
                    }else if(type=="inlineStr")s=Value(cell,"t");
                    else if(string.IsNullOrEmpty(type)||type=="n"){
                        if(dateCols.Contains(i)&&int.TryParse(s,out var day)&&day>=61&&day<=90000)
                            s=DateTime.FromOADate(day).ToString("yyyy-MM-dd");
                        if(telephoneCols.Contains(i)&&s.Length>0&&!s.StartsWith('0'))throw new DeskError($"엑셀 {count}행의 연락처에서 앞자리 0이 누락될 수 있습니다. 전화번호를 텍스트 형식으로 확인하세요.");
                    }
                    fields[i]=s;
                }
                if(fields.All(string.IsNullOrWhiteSpace))continue;
                if(width==0){
                    if(!fields.Any(x=>x.Trim().ToLowerInvariant() is "이름" or "성명" or "신도명" or "name" or "irum")){
                        if(count<20)continue;
                        throw new DeskError("첫 시트의 열 제목에서 ‘이름’을 찾지 못했습니다.");
                    }
                    width=fields.Count;
                    dateCols=Enumerable.Range(0,width).Where(i=>fields[i].Trim() is "생년월일" or "생일" or "birth" or "day").ToArray();
                    telephoneCols=Enumerable.Range(0,width).Where(i=>fields[i].Trim() is "휴대전화" or "휴대폰" or "전화번호" or "연락처" or "집전화" or "phone" or "land").ToArray();
                }
                if(fields.Skip(width).Any(x=>!string.IsNullOrWhiteSpace(x)))throw new DeskError($"엑셀 {count}행의 열 제목을 확인해 주세요.");
                while(fields.Count<width)fields.Add("");
                csv.AppendLine(string.Join(",",fields.Take(width).Select(v=>"\""+v.Replace("\"","\"\"")+"\"")));
                if(csv.Length>50000000)throw new DeskError("엑셀 내용이 너무 큽니다. 목록을 나누어 주세요.");
            }
            return csv.ToString();
        }catch(Exception e)when(e is InvalidDataException or XmlException or IOException){
            throw new DeskError("엑셀 파일을 열 수 없습니다. 잠금이 없는 .xlsx 또는 CSV 복사본을 사용하세요.");
        }
    }
}
