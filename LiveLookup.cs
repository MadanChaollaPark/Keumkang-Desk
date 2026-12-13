using System.Globalization;
using MySqlConnector;
using Dict=System.Collections.Generic.Dictionary<string,string>;

namespace KeumkangDesk;

internal sealed record LiveQuestion(string? Id,string? Mode,string? Term,string? Pick=null);
internal sealed record LiveGroup(string Table,List<Dict> Rows,bool More);
internal sealed record LivePage(string At,bool Consistent,bool Legacy,List<LiveGroup> Groups);

internal static partial class MySqlSource
{
    // Search pages contain the minimum needed to distinguish a household. Even
    // the DB-to-main-PC leg receives only phone endings. No address or memos.
    static readonly Dictionary<string,string[]> FindColumns=new(){
        ["sindo2"]=["mcode","irum","birum","famiry","handphone","phone1"],
        ["sindo1"]=["mcode","daeju","handphone","phone1"],
        ["youngga"]=["mcode","yirum","birum","ygwoan"]
    };
    static readonly Dictionary<string,string[]> FamilyColumns=new(){
        ["sindo1"]=["mcode","daeju","handphone","phone1"],
        ["sindo2"]=["mcode","rcode","irum","birum","famiry","ox","handphone","phone1"],
        ["youngga"]=["mcode","yirum","birum","ygwoan","ibil"],
        ["haengsa"]=["mcode","hnum","irum","s_date","e_date","keum","misu","ibkeum"],
        ["sunab"]=["mcode","hnum","irum","sname","sny","keum","misu","ibkeum","hsjsno"],
        ["suib"]=["mcode","nalja","irum","keum","suji","del_gb","ghm","snm"]
    };
    static string SqlId(string id)=>"\u0060"+id+"\u0060";
    static string SqlText(string field)=>"TRIM(CAST(b."+SqlId(field)+" AS CHAR CHARACTER SET utf8mb4))";
    static string PhoneEnd(string field)=>
        "RIGHT(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE("+SqlText(field)+",'-',''),' ',''),'(',''),')',''),'.',''),4)";
    static bool PhoneField(string field)=>field is "handphone" or "phone1";
    static string[] LookupTables(string mode)=>mode switch{
        "family"=>["sindo1","sindo2","youngga","haengsa","sunab","suib"],
        "spirit"=>["youngga"],
        "name" or "number" or "phone"=>["sindo2","sindo1"],
        _=>throw new DeskError("금강 조회 방법을 선택하세요.")
    };
    sealed record LookupPlan(string Table,string[] Columns,string Sql,int Limit,string? Year);
    static LookupPlan? PlanLookup(ReadView view,string table,string mode,bool validate)
    {
        if(!view.Schema.TryGetValue(table,out var meta)||!meta.Fields.Contains("mcode")||
           !Necessary[table].All(meta.Fields.Contains))return null;
        bool family=mode=="family";
        var columns=(family?FamilyColumns:FindColumns)[table].Where(meta.Fields.Contains).ToList();
        var select=columns.Select(f=>PhoneField(f)?PhoneEnd(f):SqlText(f)).ToList();
        if(family&&(table is "haengsa" or "sunab")&&view.Schema.TryGetValue("hmaster",out var events)&&
           Necessary["hmaster"].All(events.Fields.Contains)){
            // Don't multiply payments when a legacy event number isn't unique.
            select.Add("(SELECT IF(COUNT(*)=1,MAX(CAST(h.h_title AS CHAR CHARACTER SET utf8mb4)),NULL) FROM "+
                SqlId(events.Name)+" h WHERE BINARY TRIM(CAST(h.hnum AS CHAR CHARACTER SET utf8mb4))=BINARY "+SqlText("hnum")+")");
            columns.Add("h_title");
        }
        var options=new List<string>();
        if(mode is "number" or "family"){
            options.Add("b.mcode=@term AND BINARY "+SqlText("mcode")+"=BINARY @term");
        }else if(mode=="phone"){
            foreach(string f in columns.Where(PhoneField))options.Add(PhoneEnd(f)+"=@term");
        }else{
            foreach(string f in columns.Where(x=>x is "irum" or "birum" or "yirum" or "daeju"))
                options.Add("LOCATE(@term,"+SqlText(f)+")>0");
        }
        if(options.Count==0)return null;
        string? year=table=="suib"?SourceScope.Year(view.Target.Scope):null;
        string filter="("+string.Join(" OR ",options)+")"+(year==null?"":" AND LEFT("+SqlText("nalja")+",4)=@year");
        string[] order=table switch{
            "haengsa"=>["s_date","num","hnum"],"suib"=>["nalja","num"],"sunab"=>["sny","hsjsno","hnum"],
            "youngga"=>["yirum","mcode","num"],"sindo2"=>["mcode","rcode","irum"],_=>["mcode"]
        };
        var by=order.Where(meta.Fields.Contains).Select(f=>"b."+SqlId(f)+(table is "haengsa" or "suib" or "sunab"?" DESC":"")).ToArray();
        int limit=!family?25:table is "sindo2" or "youngga"?60:20;
        string sql="SELECT "+string.Join(",",select)+" FROM "+SqlId(meta.Name)+" b WHERE "+filter+
            " ORDER BY "+string.Join(",",by)+" LIMIT "+(validate?0:limit+1).ToString(CultureInfo.InvariantCulture);
        return new(table,columns.ToArray(),sql,limit,year);
    }
    static async Task<LiveGroup> ReadGroup(ReadView view,LookupPlan plan,string term,CancellationToken ct)
    {
        await using var cmd=view.Db.CreateCommand();
        cmd.Transaction=view.Transaction;
        cmd.CommandTimeout=15;
        cmd.CommandText=plan.Sql;
        cmd.Parameters.AddWithValue("@term",term);
        if(plan.Year!=null)cmd.Parameters.AddWithValue("@year",plan.Year);
        await using var result=await cmd.ExecuteReaderAsync(System.Data.CommandBehavior.SequentialAccess,ct);
        var rows=new List<Dict>();
        int count=0;
        while(await result.ReadAsync(ct)){
            if(++count>plan.Limit)return new(plan.Table,rows,true);
            var row=new Dict();
            for(int i=0;i<plan.Columns.Length;i++){
                string column=plan.Columns[i];
                if(result.IsDBNull(i)){
                    if(column=="del_gb")row[column]="";
                    continue;
                }
                var raw=result.GetString(i).Trim();
                if(raw.Length>512||raw.Contains('\ufffd'))throw new DeskError("원본의 문자와 길이를 확인해 주세요. 일부 자료만 표시하지 않도록 조회를 중단했습니다.");
                if(PhoneField(column)&&(raw.Length!=4||!raw.All(char.IsAsciiDigit)))continue;
                if(raw!=""||column=="del_gb")row[column]=raw;
            }
            if(row.TryGetValue("mcode",out var code)&&code.Length<=64&&!code.Any(char.IsControl))rows.Add(row);
        }
        return new(plan.Table,rows,false);
    }
    // Run the exact search/detail projections with LIMIT 0 in the installed
    // source check. This validates dialect, visibility and encodings without
    // fetching a single business record.
    static async Task ValidateLookup(ReadView view,CancellationToken ct)
    {
        foreach(var mode in new[]{"name","number","phone","spirit","family"})
            foreach(var table in LookupTables(mode))
                if(PlanLookup(view,table,mode,true) is { } plan)
                    await ReadGroup(view,plan,"0000",ct);
    }
    internal static Task<LivePage> Lookup(SourceInput input,string mode,string term,CancellationToken cancel)
    {
        if(!input.EligibleInstalled)throw new DeskError("설치된 금강 장부를 다시 확인하세요.",409);
        return WithSource(input,cancel,28,async (view,ct)=>{
            var requested=LookupTables(mode);
            await Describe(view,mode=="family"?[..requested,"hmaster"]:requested,ct);
            var groups=new List<LiveGroup>();
            foreach(var table in requested){
                if(PlanLookup(view,table,mode,false) is not { } plan)continue;
                groups.Add(await ReadGroup(view,plan,term,ct));
            }
            if(groups.Count==0)throw new DeskError("이 방식에 필요한 금강 표나 열이 없습니다. 다른 조회 방법을 선택하세요.",409);
            return new LivePage(view.At,view.Consistent,view.Legacy,groups);
        });
    }
}
