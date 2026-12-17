using System.Data;
using System.Security.Cryptography;
using System.Text;
using MySqlConnector;
using Dict=System.Collections.Generic.Dictionary<string,string>;

namespace KeumkangDesk;

// Serialized only to a Windows-protected local setting if the operator explicitly opts in.
// Never return this object, a connector exception, or a connection string to a browser.
internal sealed class SourceInput
{
    public bool Installed {get;set;}
    public int Minutes {get;set;}
    public SourceCheck? PendingCheck {get;set;}
    public string Server {get;set;}="";
    public uint Port {get;set;}=3306;
    public string Database {get;set;}="";
    public string User {get;set;}="";
    public string Password {get;set;}="";
    public string? Pin {get;set;}
    public string Scope {get;set;}="all";
    public bool LocalPlain {get;set;}
    public string? ExpectedSite {get;set;}
    // Neither permission nor eligibility can be supplied by JSON or restored from disk.
    internal bool AllowInstalledLegacy {get;set;}
    internal string? ExpectedLogin {get;init;}
    internal string? SessionId {get;init;}
    internal string LoginTag()=>Util.Dig(Site()+"\n"+User);
    internal bool EligibleInstalled {get;private set;}
    internal bool SessionReadApproved {get;private set;}
    public SourceInput Resolve(SourceLocator local)
    {
        var resolved=Installed?local.Connection():(SourceInput)MemberwiseClone();
        resolved.Pin=(Pin??"").Replace(":","").Replace(" ","").ToUpperInvariant();
        resolved.Scope=Scope;resolved.LocalPlain=LocalPlain;
        resolved.Server=Util.Clean(resolved.Server,253)??"";
        resolved.Database=Util.Clean(resolved.Database,64)??"";
        resolved.User=Util.Clean(resolved.User,100)??"";
        if(resolved.Port is 0 or >65535 || resolved.Server.Any(c=>c is ',' or ';' or '/' or '\\' or '%' or '[' or ']' ||char.IsWhiteSpace(c)) ||
            Uri.CheckHostName(resolved.Server) is UriHostNameType.Unknown or UriHostNameType.Basic ||
            resolved.Database.Length==0||resolved.User.Length==0||string.IsNullOrEmpty(resolved.Password)||resolved.Password.Length>1024 ||
            !SourceScope.Valid(Scope))
            throw new DeskError("금강 서버, 포트, 장부 이름과 읽기 전용 계정 정보를 확인해 주세요.");
        if(resolved.Pin!=""&&(resolved.Pin.Length!=64||!resolved.Pin.All(Uri.IsHexDigit)))
            throw new DeskError("서버 인증서의 SHA-256 지문은 64자리 16진수입니다.");
        if(LocalPlain&&(resolved.Server is not ("127.0.0.1" or "::1")||resolved.Pin!=""))
            throw new DeskError("암호화 예외는 이 PC의 127.0.0.1 또는 ::1 서버에만 적용됩니다. 외부 서버에는 인증서가 필요합니다.");
        if(ExpectedSite!=null&&ExpectedSite!=resolved.Site())
            throw new DeskError("저장한 장부와 금강 연결 대상이 다릅니다. 전환을 중지하고 장부 코드를 확인해 주세요.",409);
        if(ExpectedLogin!=null&&!Util.Eq(ExpectedLogin,resolved.LoginTag()))
            throw new DeskError("금강 연결 계정이 달라졌습니다. 연결을 다시 점검하세요.",409);
        resolved.EligibleInstalled=Installed&&!LocalPlain&&Minutes==0&&
            string.IsNullOrEmpty(Server)&&string.IsNullOrEmpty(Database)&&string.IsNullOrEmpty(User)&&
            string.IsNullOrEmpty(Password)&&Port==3306&&local.MatchesInstallation(resolved);
        if(((AllowInstalledLegacy||SessionId!=null)&&!resolved.EligibleInstalled)||(AllowInstalledLegacy&&!string.IsNullOrEmpty(Pin)))
            throw new DeskError("기존 금강 방식은 이 PC에 설치한 금강의 단일 DB 설정에서만 사용할 수 있습니다. 설정과 장부를 다시 확인하세요.",409);
        resolved.AllowInstalledLegacy=AllowInstalledLegacy;
        resolved.SessionReadApproved=SessionId!=null&&AllowInstalledLegacy&&resolved.EligibleInstalled;
        return resolved;
    }
    public string Site()=>SourceLocator.SourceId(Server,Port,Database);
}
internal sealed record LegacySnapshot(ImportPlan Plan,string Site,string Scope,string At,bool Live,bool Consistent)
{
    public bool LegacyTransport {get;init;}
    internal bool SessionRead {get;init;}
    internal bool Large {get;init;}
    public string[] Unavailable {get;init;}=[];
    public string[] Incompatible {get;init;}=[];
}

internal static partial class MySqlSource
{
    const int RowLimit=200000;
    const long TextLimit=80L*1024*1024;
    internal static readonly Dictionary<string,string[]> Necessary=new(){
        ["sindo1"]=["mcode","daeju"],["sindo2"]=["mcode","irum"],["youngga"]=["mcode","yirum"],["modum"]=["hnum","mdtit"],
        ["ysgs"]=["ghm","yyyy","keum_ys"],
        ["sujicd"]=["ghm","suji","mcd"],["hsjeobsu"]=["hsjsno","hnum","mcode"],["yghs"]=["hnum","mcode","yirum"],
        ["hmaster"]=["hnum","h_title"],["haengsa"]=["mcode","hnum"],["suib"]=["nalja","keum"],
        ["keumcld"]=["nalja","memo"],["chuck_memo"]=["mcode","memo"],
        ["sunab"]=["hnum","mcode"],["jeonggi_hs"]=["mcode","hnum"]
    };
    sealed record ReadView(SourceInput Target,MySqlConnection Db,MySqlTransaction Transaction,
        string[] Tables,Dictionary<string,(string Name,HashSet<string> Fields)> Schema,
        bool Consistent,bool Legacy,long Estimate,string At);
    internal static Task<LegacySnapshot> Read(SourceInput input,CancellationToken cancel,bool schemaOnly=false)=>
        WithSource(input,cancel,165,(view,ct)=>Snapshot(view,ct,schemaOnly));
    static async Task<T> WithSource<T>(SourceInput input,CancellationToken cancel,int seconds,Func<ReadView,CancellationToken,Task<T>> operation)
    {
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(cancel);
        deadline.CancelAfter(TimeSpan.FromSeconds(seconds));
        try{
            // Each approved session already made a strict TLS check against this
            // exact installation. Negotiate on one socket per read from now on.
            // Preferred still verifies a certificate whenever TLS is advertised.
            if(input.SessionReadApproved)return await Run(input,deadline.Token,operation,true);
            // An independent check, including the CLI check, starts in strict mode.
            try{return await Run(input,deadline.Token,operation,false);}
            catch(DeskError error) when(error.NoTls&&input.AllowInstalledLegacy&&input.EligibleInstalled){
                return await Run(input,deadline.Token,operation,true);
            }
        }catch(DeskError){throw;}
        catch(OperationCanceledException) when(cancel.IsCancellationRequested){throw;}
        catch(MySqlException ex) when(ex.Number is 1044 or 1045 or 1142 or 1143 or 1227 or 1698){
            throw new DeskError("금강 장부에 읽기 권한이 없습니다. 계정과 접근 권한을 확인하거나 SQL 백업을 사용하세요.",403);
        }catch(MySqlException ex) when(ex.Number==1049){
            throw new DeskError("지정한 장부를 찾지 못했습니다. 장부 이름을 확인해 주세요.");
        }catch(MySqlException ex) when(ex.Number==1064){
            throw new DeskError("이 서버는 읽기 전용 전환 방식을 지원하지 않습니다. 금강에서 만든 SQL 백업을 사용하세요.");
        }catch(OperationCanceledException){
            throw new DeskError("읽기 시간이 초과되었습니다. 신도·영가만 불러오거나 백업 파일을 사용하세요.",504);
        }catch(Exception ex) when(TransportIssue(ex)){
            throw new DeskError("금강 서버의 보안 연결 또는 인증서를 확인할 수 없습니다. 보안 확인을 생략하지 말고 금강 SQL 백업을 사용하세요.",503);
        }catch(Exception){
            throw new DeskError("금강 서버와 연결하지 못했습니다. 서버 상태와 인증서를 확인하세요. SQL 백업을 열어도 됩니다. 해주 장부는 유지됩니다.",503);
        }
    }
    static DeskError TransportFailure(Exception ex,bool pinned,System.Net.Security.SslPolicyErrors? rejected)
    {
        if(rejected!=null){
            if(pinned)return new DeskError("금강 서버의 인증서 지문이 일치하지 않습니다. 연결을 중단했습니다. 관리자에게 별도 경로로 지문을 확인하거나 SQL 백업을 여세요.",503);
            bool name=rejected.Value.HasFlag(System.Net.Security.SslPolicyErrors.RemoteCertificateNameMismatch);
            bool trust=rejected.Value.HasFlag(System.Net.Security.SslPolicyErrors.RemoteCertificateChainErrors);
            string cause=(name,trust) switch{
                (true,true)=>"인증서의 서버 이름과 발급 경로를 모두 확인할 수 없습니다.",
                (true,_)=>"서버 주소와 인증서의 이름이 일치하지 않습니다.",
                (_,true)=>"인증서 발급 경로나 유효 기간을 확인할 수 없습니다.",
                _=>"서버 인증서를 확인할 수 없습니다."
            };
            return new DeskError("금강 서버가 TLS에 응답했지만 "+cause+" 관리자에게 올바른 주소와 인증서를 요청하거나 SQL 백업을 여세요.",503);
        }
        for(Exception? err=ex;err!=null;err=err.InnerException){
            if(err is MySqlException {ErrorCode:MySqlErrorCode.UnableToConnectToHost,Message:"Server does not support SSL"})
                return new DeskError("금강 서버가 암호화 연결(TLS)을 제공하지 않습니다. 자동으로 연결하지 않았습니다. 관리자에게 TLS 지원 주소를 요청하거나 금강에서 만든 SQL 백업을 여세요.",503){
                    NoTls=!pinned
                };
            if(err.Message.Contains("specified TLS versions",StringComparison.OrdinalIgnoreCase))
                return new DeskError("금강 서버와 이 PC의 TLS 버전이 맞지 않습니다. 관리자에게 최신 TLS 지원을 요청하거나 SQL 백업을 여세요.",503);
        }
        return new DeskError("금강 서버의 보안 연결 또는 인증서를 확인할 수 없습니다. 보안 확인을 생략하지 말고 금강 SQL 백업을 사용하세요.",503);
    }
    static bool TransportIssue(Exception ex)
    {
        for(Exception? e=ex;e!=null;e=e.InnerException){
            if(e is System.Security.Authentication.AuthenticationException||e.Message.Contains("ssl",StringComparison.OrdinalIgnoreCase)||
                e.Message.Contains("tls",StringComparison.OrdinalIgnoreCase)||e.Message.Contains("certificate",StringComparison.OrdinalIgnoreCase))return true;
        }
        return false;
    }
    static async Task<T> Run<T>(SourceInput input,CancellationToken ct,Func<ReadView,CancellationToken,Task<T>> operation,bool retryInstalled)
    {
        bool pinned=!string.IsNullOrEmpty(input.Pin);
        var config=new MySqlConnectionStringBuilder{
            Server=input.Server,Port=input.Port,Database=input.Database,UserID=input.User,Password=input.Password,
            Pooling=false,AllowPublicKeyRetrieval=false,AllowLoadLocalInfile=false,AllowUserVariables=false,
            ServerRedirectionMode=MySqlServerRedirectionMode.Disabled,
            ConnectionTimeout=10,DefaultCommandTimeout=55,CancellationTimeout=-1,ConnectionProtocol=MySqlConnectionProtocol.Sockets,
            PersistSecurityInfo=false, SslMode=input.LocalPlain?MySqlSslMode.Disabled:retryInstalled?MySqlSslMode.Preferred:MySqlSslMode.Required
        };
        await using var db=new MySqlConnection(config.ConnectionString);
        // Require either a matching operator-verified certificate fingerprint
        // or a clean OS chain AND host name. Do not delegate an exception for
        // self-signed certificates to the server's authentication protocol.
        bool verified=false;
        System.Net.Security.SslPolicyErrors? rejected=null;
        if(!input.LocalPlain)db.RemoteCertificateValidationCallback=(_,cert,_,errors)=>{
            verified=cert!=null&&(pinned?Util.Eq(cert.GetCertHashString(HashAlgorithmName.SHA256),input.Pin!):
                errors==System.Net.Security.SslPolicyErrors.None);
            if(!verified)rejected=errors;
            return verified;
        };
        try{await db.OpenAsync(ct);}
        catch(Exception e) when(!input.LocalPlain&&(rejected!=null||TransportIssue(e))){
            throw TransportFailure(e,pinned,rejected);
        }
        bool legacy=retryInstalled&&!verified&&rejected==null;
        if(!input.LocalPlain&&!verified&&!legacy)throw new System.Security.Authentication.AuthenticationException("Certificate not verified.");
        // Read-only is enforced server-side as well as by the fixed SELECT statements below.
        await using var tx=await db.BeginTransactionAsync(IsolationLevel.RepeatableRead,true,ct);
        var wanted=Import.Fields.Keys.Where(t=>SourceScope.Table(input.Scope,t)).ToArray();
        var schema=new Dictionary<string,(string Name,HashSet<string> Fields)>();
        bool consistent=true;
        long estimate=0;
        var date=Util.Stamp();
        // Identify supported base tables. Never open an unlisted name or a view.
        var filter=" WHERE TABLE_SCHEMA=DATABASE() AND LOWER(TABLE_NAME) IN ("+
            string.Join(",",wanted.Select((_,i)=>"@t"+i))+")";
        {
            await using var meta=db.CreateCommand();
            meta.Transaction=tx;
            meta.CommandText="SELECT TABLE_NAME,ENGINE,TABLE_ROWS FROM information_schema.TABLES"+filter+" AND TABLE_TYPE='BASE TABLE'";
            for(int i=0;i<wanted.Length;i++)meta.Parameters.AddWithValue("@t"+i,wanted[i]);
            await using var read=await meta.ExecuteReaderAsync(ct);
            while(await read.ReadAsync(ct)){
                var table=read.GetString(0);var name=table.ToLowerInvariant();
                if(!wanted.Contains(name)||!table.All(c=>char.IsAsciiLetterOrDigit(c)||c=='_'))continue;
                if(!schema.TryAdd(name,(table,new HashSet<string>(StringComparer.Ordinal))))
                    throw new DeskError("이름이 유사한 표가 여러 개입니다. SQL 백업을 확인하세요.");
                if(!read.IsDBNull(2)&&!(name=="suib"&&SourceScope.Year(input.Scope)!=null))
                    estimate+=Math.Min(RowLimit,Math.Max(0,read.GetInt64(2)));
                if(read.IsDBNull(1)||!read.GetString(1).Equals("InnoDB",StringComparison.OrdinalIgnoreCase))consistent=false;
            }
        }
        if(!schema.ContainsKey("sindo1")&&!schema.ContainsKey("sindo2"))
            throw new DeskError("금강 신도 장부를 찾지 못했습니다. 장부와 읽기 권한을 확인하세요.");
        var view=new ReadView(input,db,tx,wanted,schema,consistent,legacy,estimate,date);
        var response=await operation(view,ct);
        if(tx.Connection!=null)await tx.RollbackAsync(ct);
        ct.ThrowIfCancellationRequested();
        return response;
    }
    // Ask only for headers of the tables used by this operation. A database-wide
    // column catalogue scan can require on-disk temporary tables on older servers.
    // Every wildcard is permanently limited to zero rows. Each actual record read
    // below is a fixed projection. Recheck on each transaction to catch changes.
    static async Task Describe(ReadView view,string[] required,CancellationToken ct)
    {
        var entries=required.Where(view.Schema.ContainsKey).Select(k=>view.Schema[k]).ToArray();
        if(entries.Length==0)return;
        static DeskError Changed()=>new("금강 표 구성이 바뀌었습니다. 연결과 자료 범위를 다시 확인하세요.",409);
        async Task Headers(bool restricted)
        {
            await using var meta=view.Db.CreateCommand();
            meta.Transaction=view.Transaction;
            meta.CommandText=string.Join(";",entries.Select(t=>restricted?
                "SHOW COLUMNS FROM "+SqlId(t.Name):"SELECT * FROM "+SqlId(t.Name)+" LIMIT 0"));
            await using var read=await meta.ExecuteReaderAsync(CommandBehavior.SequentialAccess,ct);
            for(int i=0;i<entries.Length;i++){
                if(i!=0&&!await read.NextResultAsync(ct))throw Changed();
                var fields=entries[i].Fields;
                fields.Clear();
                if(restricted){
                    if(!read.GetName(0).Equals("Field",StringComparison.OrdinalIgnoreCase))throw Changed();
                    while(await read.ReadAsync(ct))fields.Add(read.GetString(0).ToLowerInvariant());
                }else{
                    if(await read.ReadAsync(ct))throw Changed();
                    for(int j=0;j<read.FieldCount;j++)fields.Add(read.GetName(j).ToLowerInvariant());
                }
                if(fields.Count==0)throw Changed();
            }
            if(await read.NextResultAsync(ct))throw Changed();
        }
        try{await Headers(false);}
        catch(MySqlException e) when(e.Number is 1142 or 1143){
            // Column-specific grants can forbid a wildcard even with LIMIT 0.
            // Request only the names visible to this very same restricted user.
            await Headers(true);
        }
    }
    static async Task<LegacySnapshot> Snapshot(ReadView view,CancellationToken ct,bool schemaOnly)
    {
        var (input,db,tx,wanted,schema,consistent,legacy,estimate,date)=view;
        await Describe(view,wanted,ct);
        var tables=Import.NewTables();
        var notes=new List<string>();
        if(legacy)notes.Add("기존 금강 방식 · 이 연결은 암호화되지 않아 전송 중 자료가 노출되거나 바뀔 수 있습니다. 금강 원본과 대조하세요.");
        if(!consistent)notes.Add("일부 표는 읽는 도중 바뀔 수 있습니다. 금강 입력을 멈춘 뒤 건수를 대조하세요. 자동 반영은 중지됩니다.");
        if(schemaOnly){
            var match=new Dictionary<string,int>();
            foreach(var key in wanted){
                if(!schema.TryGetValue(key,out var fields)||!Necessary[key].All(fields.Fields.Contains))continue;
                var projection=Projection(key,fields.Fields);
                await using var check=db.CreateCommand();
                check.Transaction=tx;
                // Test SELECT permission, names and character conversion without reading any rows.
                check.CommandText="SELECT "+projection.Sql+" FROM \u0060"+fields.Name+"\u0060 LIMIT 0";
                await using var empty=await check.ExecuteReaderAsync(ct);
                match[key]=projection.Columns.Length;
            }
            if(input.EligibleInstalled)await ValidateLookup(view,ct);
            return new LegacySnapshot(new ImportPlan("금강 DB 점검","",[],match,notes),input.Site(),input.Scope,date,true,consistent){
                LegacyTransport=legacy,Large=estimate>RowLimit*3/4,
                Unavailable=wanted.Where(t=>!schema.ContainsKey(t)).ToArray(),
                Incompatible=wanted.Where(t=>schema.ContainsKey(t)&&!match.ContainsKey(t)).ToArray()
            };
        }
        if(SourceScope.Description(input.Scope) is { } scopeNote)notes.Add(scopeNote);
        var inventory=new SourceInventory();
        int total=0;long length=0;
        foreach(var t in wanted){
            if(!schema.TryGetValue(t,out var table)){
                notes.Add($"{t} 표가 없거나 열람 권한이 없어 제외했습니다.");continue;
            }
            if(!Necessary[t].All(table.Fields.Contains))
                throw new DeskError($"{t} 표의 필수 열이 다릅니다. SQL 백업의 버전을 확인하세요.");
            // Project only known business columns. No views, SQL file contents or input identifiers.
            inventory.Describe(t,table.Fields,true);
            var (columns,select)=Projection(t,table.Fields);
            await using var cmd=db.CreateCommand();cmd.Transaction=tx;
            string filter="";
            if(t=="suib"&&SourceScope.Year(input.Scope) is { } year){
                filter=" WHERE LEFT(TRIM(CAST(\u0060nalja\u0060 AS CHAR)),4)=@year";
                cmd.Parameters.AddWithValue("@year",year);
            }
            cmd.CommandText="SELECT "+select+" FROM \u0060"+table.Name+"\u0060"+filter+" LIMIT "+(RowLimit-total+1).ToString(System.Globalization.CultureInfo.InvariantCulture);
            await using var read=await cmd.ExecuteReaderAsync(CommandBehavior.SequentialAccess,ct);
            while(await read.ReadAsync(ct)){
                if(++total>RowLimit)throw new DeskError(SourceScope.TooMany);
                var d=new Dict();
                for(int i=0;i<columns.Length;i++){
                    if(read.IsDBNull(i)){if(columns[i]=="del_gb")d[columns[i]]="";continue;}
                    var value=read.GetString(i);
                    if(value.Length>65535||(length+=value.Length)>TextLimit)throw new DeskError("선택한 자료가 너무 큽니다. 신도·영가만 읽거나 SQL 백업을 사용하세요.");
                    if(value.Contains('\ufffd'))throw new DeskError($"{t} 표의 한글 문자 변환을 확인해 주세요. 반영하지 않았습니다.");
                    d[columns[i]]=value;
                }
                tables[t].Add(d);
            }
        }
        await tx.RollbackAsync(ct);
        ct.ThrowIfCancellationRequested();
        var site=input.Site();
        var plan=Import.MapLegacy(tables,"금강 DB · 읽기 전용",Util.Dig(site+"|"+date+"|"+Util.Id()),notes)
            with {DatabaseTag=Import.DatabaseIdentity(input.Database)};
        return new LegacySnapshot(plan with {Coverage=inventory.Report(plan,input.Scope)},site,input.Scope,date,true,consistent){LegacyTransport=legacy};
    }
    static (string[] Columns,string Sql) Projection(string table,HashSet<string> fields)
    {
        var columns=Import.Fields[table].Where(fields.Contains).Order(StringComparer.Ordinal).ToArray();
        return (columns,string.Join(",",columns.Select(x=>"CAST(\u0060"+x+"\u0060 AS CHAR CHARACTER SET utf8mb4)")));
    }
}
