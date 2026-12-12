namespace KeumkangDesk;

// The year option bounds only the old cash ledger. Households, registrations,
// open balances and all other desk records are loaded exactly as in a full read.
internal static class SourceScope
{
    public static string? Year(string? scope)=>
        scope is {Length:9}&&scope.StartsWith("year-",StringComparison.Ordinal)&&
        scope[5..].All(char.IsAsciiDigit)&&int.TryParse(scope[5..],out int y)&&y is >=1900 and <=2199?scope[5..]:null;
    public static bool Valid(string? scope)=>scope is "all" or "people" or "desk"||Year(scope)!=null;
    public static bool Table(string scope,string table)=>scope switch{
        "people"=>table is "sindo1" or "sindo2" or "youngga" or "modum",
        "desk"=>table!="suib",
        _=>true
    };
    public static bool Covers(string scope,Row row)
    {
        if(scope=="people")return row.Kind is "member" or "spirit";
        if(row.Category is not ("이전 회계" or "금강 삭제 내역"))return true;
        if(scope=="desk")return false;
        return Year(scope) is not { } year||row.Day?.StartsWith(year,StringComparison.Ordinal)==true;
    }
    public static string? Description(string scope)=>scope switch{
        "people"=>"신도·가족·영가만 선택해 다른 표는 읽지 않았습니다.",
        "desk"=>"창구 우선으로 읽었습니다. 금강 이전 회계와 삭제 내역은 이번 읽기에서 제외했습니다.",
        _=>Year(scope) is { } y?$"이전 회계와 금강 삭제 내역은 거래일이 {y}년으로 시작하는 항목만 읽었습니다. 다른 연도와 거래일이 없는 항목은 제외합니다. 신도·행사·미납 등 나머지 자료는 연도와 관계없이 읽습니다.":null
    };
    public const string TooMany="선택한 자료가 20만 행을 넘습니다. ‘읽을 자료’에서 창구 우선, 이전 회계 연도 지정 또는 신도·가족·영가만 선택하세요.";
}
