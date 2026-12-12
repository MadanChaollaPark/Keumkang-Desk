using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace KeumkangDesk;

internal sealed class DeskError(string message, int status=400) : Exception(message)
{
    public int Status { get; }=status;
}

internal static class Util
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        MaxDepth=25
    };
    public static string Id()=>Guid.NewGuid().ToString("N");
    public static string Secret()=>Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
    public static string Dig(string s)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
    public static bool Eq(string x, string y)=>CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(x),Encoding.UTF8.GetBytes(y));
    public static DateTime Now=>DateTime.UtcNow.AddHours(9);
    public static string Stamp()=>Now.ToString("yyyy-MM-dd HH:mm:ss",CultureInfo.InvariantCulture);
    public static string Today=>Now.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
    public static bool Date(string? s)=>DateOnly.TryParseExact(s,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
    public static bool IsId(string? s)=>Guid.TryParseExact(s,"N",out _);
    public static string? Clean(string? v,int size=120)
    {
        if(string.IsNullOrWhiteSpace(v))return null;
        v=v.Trim().Normalize();
        if(v.Length>size || v.Any(c=>char.IsControl(c) && c is not ('\n' or '\t' or '\r')))throw new DeskError($"입력 내용을 확인해 주세요. 최대 {size}자까지 쓸 수 있습니다.");
        return v;
    }
    public static string Lunar(DateTime day)
    {
        var cal=new KoreanLunisolarCalendar();
        if(day<cal.MinSupportedDateTime || day>cal.MaxSupportedDateTime)return "";
        var m=cal.GetMonth(day);
        int leap=cal.GetLeapMonth(cal.GetYear(day));
        return "음력 "+(m==leap?"윤":"")+(leap>0 && m>=leap?m-1:m)+"월 "+cal.GetDayOfMonth(day)+"일";
    }
}

// Shared record vocabulary for the desk, independent of any vendor schema.
internal sealed partial record Row
{
    public string Id {get;set;}="";
    public string Kind {get;set;}="";
    public long Rev {get;set;}
    public bool Deleted {get;set;}
    public string? Created {get;set;}
    public string? Updated {get;set;}
    public string? Author {get;set;}
    public string? Code {get;set;}
    public string? External {get;set;}
    public string? SourceHash {get;set;}
    public string? Name {get;set;}
    public string? Dharma {get;set;}
    public string? Phone {get;set;}
    public string? Land {get;set;}
    public string? Address {get;set;}
    public string? Zip {get;set;}
    public string? Link {get;set;}
    public string? Relation {get;set;}
    public string? Category {get;set;}
    public string? Calendar {get;set;}
    public string? Day {get;set;}
    public string? End {get;set;}
    public string? Time {get;set;}
    public string? Place {get;set;}
    public string? Note {get;set;}
    public string? Guest {get;set;}
    public string? Intention {get;set;}
    public string? EventId {get;set;}
    public string? SpiritId {get;set;}
    public string? RequestId {get;set;}
    public string? Flow {get;set;}
    public string? Method {get;set;}
    public string? State {get;set;}
    public string? VoidReason {get;set;}
    public long Amount {get;set;}
    public long? LegacyDue {get;set;}
    public string? LegacyAccount {get;set;}
    public string? LegacyClose {get;set;}
    public long OpeningPaid {get;set;}
    public string? OriginId {get;set;}
    public string? OriginHash {get;set;}
    public string? ReviewNote {get;set;}
    public bool? SourceHeld {get;set;}
    public void Normalize()
    {
        Name=Util.Clean(Name); Dharma=Util.Clean(Dharma,80); Phone=Util.Clean(Phone,40);
        Land=Util.Clean(Land,40);Address=Util.Clean(Address,400);Zip=Util.Clean(Zip,15);
        Relation=Util.Clean(Relation,50);Category=Util.Clean(Category,80);Calendar=Util.Clean(Calendar,10);
        Time=Util.Clean(Time,10);Place=Util.Clean(Place,140);Note=Util.Clean(Note,4000);
        Guest=Util.Clean(Guest);Intention=Util.Clean(Intention,1200);
        Link=Util.Clean(Link,32);EventId=Util.Clean(EventId,32);SpiritId=Util.Clean(SpiritId,32);RequestId=Util.Clean(RequestId,32);
        Flow=Util.Clean(Flow,15);Method=Util.Clean(Method,25);State=Util.Clean(State,15);
        Day=Util.Clean(Day,10);End=Util.Clean(End,10);
        if(Amount<0 || Amount>999999999999)throw new DeskError("금액은 0원 이상 1조 원 미만의 정수로 입력해 주세요.");
        if(Kind is not ("member" or "spirit" or "event" or "request" or "ledger" or "plan" or "office" or "history" or "memo" or "account" or "closing" or "receipt"))throw new DeskError("지원하지 않는 항목입니다.");
        if(Kind!="history" && Name==null)throw new DeskError("이름 또는 제목을 입력해 주세요.");
        if(Kind is "event" or "request" or "plan" or "ledger" or "memo" && !Util.Date(Day))throw new DeskError("날짜를 입력해 주세요.");
        if(Kind is "member" or "spirit" && Day!=null && !Util.Date(Day)){
            if(Calendar is not ("음력" or "윤달") || !System.Text.RegularExpressions.Regex.IsMatch(Day,@"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|30)$"))
                throw new DeskError("유효한 날짜를 입력해 주세요.");
        }
        if(End!=null && (!Util.Date(End)||string.CompareOrdinal(End,Day)<0))throw new DeskError("종료일은 시작일과 같거나 이후여야 합니다.");
        if(Time!=null && !TimeOnly.TryParseExact(Time,"HH:mm",CultureInfo.InvariantCulture,DateTimeStyles.None,out _))throw new DeskError("시간을 확인해 주세요.");
        if(Kind=="ledger" && (Amount<=0||Flow is not ("in" or "out")))throw new DeskError("수입과 지출을 구분하고 양수를 입력해 주세요.");
        if(Kind=="request" && Link==null && Guest==null)throw new DeskError("신청자를 선택하거나 직접 입력해 주세요.");
        if(Kind=="spirit" && Link==null && Guest==null)throw new DeskError("복위자를 선택하거나 직접 입력해 주세요.");
        if(Kind is "plan" or "request")State=State=="done"?"done":"open";
        if(Kind!="ledger")RequestId=null;
        if(Kind!="history"){SourceHeld=null;LegacyDue=null;LegacyAccount=null;LegacyClose=null;}
        else{LegacyAccount=Util.Clean(LegacyAccount,80);LegacyClose=Util.Clean(LegacyClose,20);}
        if(Kind=="memo"&&Link==null)throw new DeskError("상담 대상 신도를 확인하세요.");
        AnnualDates();MemberDetails();CatalogFields();PaperFields();EventFields();FinanceFields();BudgetFields();ReceiptFields();
        if(Kind!="request"){if(Kind!="plan"||Series?.StartsWith("49:")!=true)SpiritId=null;EventId=null;}
        if(Kind is "event" or "office" or "plan")Link=null;
    }
}
internal sealed record Entry(string Op,Row Row,long Paid=0,string? Method=null,string? Reason=null,string? Nonce=null,string? Day=null,bool AllowDuplicate=false,long? RequestRev=null,long? ExpectedDue=null,string? WorkingDay=null,long? SimilarRev=null);
internal sealed record Change(long Rev,string When,string Who,string Action,string Kind,string Id,string Code,string? Reason,string? Before);
internal sealed record Bundle(int Format,string At,string Instance,long Version,Row[] Rows,Change[] Audit,BridgeInfo? Bridge=null,string[]? Imports=null,SavedOperation[]? Operations=null);
internal sealed record ImportPlan(string Format,string Fingerprint,Row[] Rows,Dictionary<string,int> Counts,List<string> Warnings)
{
    public string? DumpedAt {get;init;}
    public bool Incomplete {get;init;}
    internal KumgangList? Directory {get;init;}
    internal int Unmapped {get;init;}
    internal int Uncertain {get;init;}
    internal int PartialDates {get;init;}
    public SourceCoverage? Coverage {get;init;}
    public Dictionary<string,string> HeadReview {get;init;}=new(StringComparer.Ordinal);
    public Dictionary<string,string> PriorKeys {get;init;}=new(StringComparer.Ordinal);
    public string? DatabaseTag {get;init;}
}
