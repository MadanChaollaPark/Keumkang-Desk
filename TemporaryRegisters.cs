using System.Globalization;
using System.Text.RegularExpressions;

namespace KeumkangDesk;

// These exported reports have display values, not stable record identities.
// Retain only the fields used for a lookup. Never use them to collect a debt.
internal sealed record RegisterLine(string Number,string Name,string? Holder,string? Receipt,string[] Values,bool Check);
internal sealed class TemporaryRegister(string kind,string[] labels,RegisterLine[] lines) : TemporaryReport
{
    internal override string Kind=>kind;
    internal override string Title=>kind=="prayer"?"금강 기도 리스트":"금강 영가 리스트";
    internal override ListInfo Info(bool share)=>new(Util.Id(),Title,lines.Length,lines.Select(x=>x.Number).Distinct().Count(),
        lines.Count(x=>x.Check),false,share,Util.Now.AddHours(12).ToString("yyyy-MM-dd HH:mm:ss",CultureInfo.InvariantCulture),kind);
    internal override object Examples()=>new{labels,rows=lines.Take(4).Select(x=>new{x.Values,x.Check})};
    internal override object Find(ListQuery request,bool masked){
        string term=Util.Clean(request.Query,120)??throw new DeskError("이름 전체 또는 축원번호를 입력하세요.");
        if(term.Any(char.IsControl))throw new DeskError("한 줄로 입력하세요.");
        static bool Equal(string? a,string b)=>string.Equals(a,b,StringComparison.OrdinalIgnoreCase);
        var matched=lines.Where(x=>Equal(x.Number,term)||!request.Family&&
            (x.Name==term||x.Holder==term||Equal(x.Receipt,term))).Take(51).ToArray();
        return new {request.Id,kind,labels,more=matched.Length>50,
            rows=matched.Take(50).Select(x=>new{x.Values,x.Check}).ToArray()};
    }
}

internal static partial class Import
{
    static readonly string[] PrayerHeading=["구분","행사명","축원번호","name","phone","접수번호","등번호","회비구분","동참금","입금액","미납금","회비","시작일","만료일","작업자","address"];
    static readonly string[] SpiritHeading=["망","복위와관계","본","category","영가명","행","복위명","복위","작업자","축원번호"];
    static ImportPlan ReadRegister(string[] headers,IEnumerator<List<string>> csv,string digest,string format)
    {
        bool prayer=headers.SequenceEqual(PrayerHeading);
        if(!prayer&&!(headers.Length is 10 or 11&&headers.Take(10).SequenceEqual(SpiritHeading)&&(headers.Length==10||headers[10]=="")))
            throw new DeskError("금강 기도 리스트 또는 영가 리스트의 원래 열과 순서를 확인하세요. 원본의 항목을 바꾸지 않은 사본을 사용하세요.");
        string[] labels=prayer?["이름","축원번호","행사명","접수번호","등번호","시작일","만료일","동참금","입금액","미납금","회비구분","회비","구분"]:
            ["영가명","축원번호","복위명","복위와관계","본","성별","망","행","복위"];
        var rows=new List<RegisterLine>();
        int num=1;
        while(csv.MoveNext()){
            num++;
            var p=csv.Current;
            if(p.All(string.IsNullOrWhiteSpace))continue;
            // The last blank display column in the memorial report has no data.
            if(p.Count!=headers.Length||!prayer&&p.Count==11&&!string.IsNullOrWhiteSpace(p[10]))
                throw new DeskError($"명부 {num}행의 열 개수와 빈칸을 확인하세요.");
            string Field(int i,int size=120){
                string value=Util.Clean(p[i],size)??"";
                if(value.Any(char.IsControl))throw new DeskError($"명부 {num}행에 줄바꿈이 있습니다.");
                return value;
            }
            string number=Field(prayer?2:9,48),name=Field(prayer?3:4);
            if(prayer&&name.StartsWith('.'))name=name[1..].Trim();
            if(number.Length==0||number.Any(c=>!char.IsLetterOrDigit(c)&&c is not ('-' or '_'))||name.Length==0||name.StartsWith('.'))
                throw new DeskError($"명부 {num}행의 축원번호와 이름을 확인하세요.");
            if(prayer){
                string title=Field(1,220),receipt=Field(5,64);
                if(title.Length==0)throw new DeskError($"기도 리스트 {num}행의 행사명을 확인하세요.");
                string cost=Field(8,40),paid=Field(9,40),due=Field(10,40),status=Field(11,20);
                static long? Money(string value){
                    if(!Regex.IsMatch(value,@"\A(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:[.]0+)?\s*원?\z"))return null;
                    var digits=value.Split('.')[0].TrimEnd('원').TrimEnd().Replace(",","");
                    return long.TryParse(digits,NumberStyles.None,CultureInfo.InvariantCulture,out long v)&&v<=999999999999?v:null;
                }
                var c=Money(cost);var a=Money(paid);var b=Money(due);
                bool check=c==null||a==null||b==null||c!=a+b||status=="완납"&&b!=0||status=="미납"&&b==0;
                rows.Add(new(number,name,null,receipt,
                    [name,number,title,receipt,Field(6,64),Field(12,40),Field(13,40),cost,paid,due,Field(7,40),status,Field(0,30)],check));
            }else{
                string holder=Field(6);
                rows.Add(new(number,name,holder,null,
                    [name,number,holder,Field(1),Field(2),Field(3,30),Field(0,30),Field(5),Field(7,30)],holder.Length==0));
            }
            if(rows.Count>150000)throw new DeskError("한 번에 15만 건 이하로 나누어 주세요.");
        }
        if(rows.Count==0)throw new DeskError("조회할 자료가 없습니다. 금강에서 전체보기와 필터를 확인하세요.");
        var register=new TemporaryRegister(prayer?"prayer":"spirit",labels,rows.ToArray());
        return new ImportPlan(format+" · "+register.Title,digest,[],new(),[]){Directory=register};
    }
}
