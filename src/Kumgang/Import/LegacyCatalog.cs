using Dict=System.Collections.Generic.Dictionary<string,string>;

namespace KeumkangDesk;

internal sealed partial record Row
{
    public string? LegacyEventNo {get;set;}
    public string? LegacyEventType {get;set;}
    public string? LegacyEventYear {get;set;}
    internal void CatalogFields()
    {
        if(Kind!="history"){LegacyEventNo=LegacyEventType=LegacyEventYear=null;return;}
        LegacyEventNo=Util.Clean(LegacyEventNo,60);
        LegacyEventType=Util.Clean(LegacyEventType,30);
        LegacyEventYear=Util.Clean(LegacyEventYear,12);
    }
}

internal static partial class Import
{
    // Templates, registration headers and participant lists are reference records.
    // Only a distinct haengsa item can supply an opening balance.
    internal static Dictionary<string,string> ReadEventCatalog(Dictionary<string,List<Dict>> tables,List<Row> records,
        List<string> warnings,Func<Dict,string?,string?> match,Func<string,string,Dict,string> unique)
    {
        var titles=new Dictionary<string,string>();
        int invalid=0;
        foreach(var g in tables["hmaster"].GroupBy(d=>V(d,"hnum"))){
            var d=g.First();var name=V(d,"h_title");
            if(g.Key==""||g.Count()!=1||name==""){invalid++;continue;}
            string? kind=V(d,"h_class").TrimStart('0') switch {
                "1"=>"행사","2"=>"인등","3"=>"연등","4"=>"영가","5"=>"불사","6"=>"회비",_=>null
            };
            titles.Add(g.Key,name);
            var amount=V(d,"keum");var price=LegacyMoney(amount);
            records.Add(new Row{Kind="history",Id=Util.Id(),Category="금강 행사 설정",Name=name,
                LegacyEventType=kind,LegacyEventYear=V(d,"yy"),LegacyEventNo=g.Key,
                External=unique("hmaster",Part(g.Key),d),Amount=price??0,
                Note=Join(V(d,"yy"),kind,V(d,"gubun_na"),V(d,"period"),V(d,"bigo"),
                    amount!=""&&price==null?"[기준 금액 확인 필요 "+amount+"]":null)});
        }
        if(invalid>0)warnings.Add($"행사번호 중복 또는 이름이 누락된 행사 설정 {invalid}종은 제외했습니다. 해당 접수는 개별 내역에서 확인하세요.");
        foreach(var d in tables["sujicd"].Where(d=>V(d,"ghm")!=""&&V(d,"mcd")!="").OrderBy(Fingerprint,StringComparer.Ordinal)){
            string? flow=V(d,"suji") switch {"1"=>"in","2"=>"out",_=>null};
            records.Add(new Row{Kind="history",Id=Util.Id(),Category="금강 계정과목",Name=V(d,"mcd"),
                LegacyAccount=V(d,"ghm"),External=unique("sujicd",Id(d,"suji","ghm"),d),
                Flow=flow,Note=Join(V(d,"gcd_1"),V(d,"hcd_1"),V(d,"bigo"))});
        }
        ReadBudgets(tables,records,warnings,unique);
        foreach(var d in tables["hsjeobsu"].OrderBy(Fingerprint,StringComparer.Ordinal)){
            string no=V(d,"hsjsno"),eventNo=V(d,"hnum");
            string name=titles.GetValueOrDefault(eventNo)??"이전 접수표";
            records.Add(new Row{Kind="history",Id=Util.Id(),Category="이전 접수표",Name=name,
                External=unique("hsjeobsu",no!=""?Id(d,"hnum","mcode","hsjsno"):"",d),
                Guest=V(d,"sname"),Link=match(d,V(d,"sname")),LegacyEventNo=eventNo,
                Note=Join(no!=""?"접수번호 "+no:null,V(d,"sname"),V(d,"sny"),
                    V(d,"keum")!=""?"[원본 동참금 "+V(d,"keum")+"]":null,
                    V(d,"misu")!=""?"[원본 미납 "+V(d,"misu")+"]":null,"개별 내역과 중복될 수 있어 합산 제외")});
        }
        foreach(var d in tables["yghs"].Where(d=>V(d,"yirum")!="").OrderBy(Fingerprint,StringComparer.Ordinal)){
            var day=Date(V(d,"s_date"));var end=Date(V(d,"e_date"));string no=V(d,"hnum");
            var key=V(d,"num","ycode")==""?"":Id(d,"hnum","mcode","rcode","num","ycode","hcode");
            records.Add(new Row{Kind="history",Id=Util.Id(),Category="이전 영가 동참",Name=V(d,"yirum"),
                Day=day,End=day!=null&&string.CompareOrdinal(end,day)>=0?end:null,LegacyEventNo=no,
                External=unique("yghs",key,d),Link=match(d,V(d,"birum")),Guest=V(d,"birum"),Place=V(d,"hcode"),
                Note=Join(titles.GetValueOrDefault(no),V(d,"ygyy"),V(d,"mang"),V(d,"bgwoan"),V(d,"bon"),
                    V(d,"mangend"),V(d,"ygwoan"),V(d,"birum"))});
        }
        return titles;
    }
}
