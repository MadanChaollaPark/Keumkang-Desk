using Microsoft.Data.Sqlite;
using System.Globalization;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace KeumkangDesk;

internal sealed partial class Store : IDisposable
{
    readonly object gate=new();
    readonly SqliteConnection db;
    readonly Dictionary<string,Row> rows=new();
    readonly Dictionary<string,int> counters=new();
    readonly Dictionary<string,long> paymentTotals=new();
    long version;
    string instance;
    public string Folder {get;}
    internal static readonly Dictionary<string,string> Prefixes = new(){
        ["member"]="S",["spirit"]="Y",["plan"]="D",["request"]="R",["event"]="H",["ledger"]="A",["office"]="T",["history"]="V",["memo"]="M",["account"]="K",["closing"]="C",["receipt"]="G"
    };
    public Store(string folder,bool demo)
    {
        Folder=folder;
        Directory.CreateDirectory(folder);
        var path=Path.Combine(folder,"desk.sqlite3");
        var identity=Path.Combine(folder,"book.id");
        string mode=demo?"practice":"office";
        var existing=BookSafety.Inspect(folder,mode);
        db=new SqliteConnection(new SqliteConnectionStringBuilder{DataSource=path,Pooling=false,DefaultTimeout=5,
            Mode=existing?SqliteOpenMode.ReadWrite:SqliteOpenMode.ReadWriteCreate}.ToString());
        try{
        db.Open();
        using var init=db.CreateCommand();
        init.CommandText="PRAGMA trusted_schema=OFF; PRAGMA locking_mode=EXCLUSIVE";
        init.ExecuteNonQuery();
        var previous=existing?PreviousSchema(identity):0;
        hasChecksum=previous>=5;
        init.CommandText="""
            PRAGMA journal_mode=WAL;
            PRAGMA synchronous=FULL;
            PRAGMA trusted_schema=OFF;
            PRAGMA foreign_keys=ON;
            CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK(id=1), instance TEXT NOT NULL, format INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS item(id TEXT PRIMARY KEY, rev INTEGER NOT NULL UNIQUE, body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS audit(rev INTEGER PRIMARY KEY, data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS processed(nonce TEXT PRIMARY KEY, ref TEXT NOT NULL, fingerprint TEXT);
            CREATE TABLE IF NOT EXISTS local_counter(slot INTEGER PRIMARY KEY CHECK(slot=1), book TEXT NOT NULL, nonce TEXT NOT NULL, stamp TEXT NOT NULL, pending INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS local_confirmed(tag TEXT PRIMARY KEY, stamp TEXT NOT NULL, code TEXT, book TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS counter_proof(nonce TEXT PRIMARY KEY, ref TEXT NOT NULL, payment TEXT, stamp TEXT NOT NULL, paid INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS restored_counter(tag TEXT PRIMARY KEY, nonce TEXT NOT NULL UNIQUE, origin TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS imports(digest TEXT PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS bridge(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL);
            INSERT OR IGNORE INTO meta VALUES (1,lower(hex(randomblob(16))),1);
            """;
        init.ExecuteNonQuery();
        if(existing){
            init.CommandText="SELECT count(*) FROM pragma_table_info('processed') WHERE name='fingerprint'";
            if(Convert.ToInt32(init.ExecuteScalar())!=1){
                if(previous>=4)throw BookSafety.Corrupt();
                init.CommandText="ALTER TABLE processed ADD COLUMN fingerprint TEXT";
                init.ExecuteNonQuery();
            }
        }
        using var check=db.CreateCommand();
        check.CommandText="PRAGMA quick_check;";
        if(check.ExecuteScalar()?.ToString()!="ok")throw new DeskError("자료 파일 점검에 실패했습니다. 원본 파일을 보존하세요.");
        check.CommandText="SELECT instance FROM meta WHERE id=1 AND format IN (1,2,3,4,5,6)";
        instance=check.ExecuteScalar()?.ToString()??throw new DeskError("지원하지 않는 자료 버전입니다.");
        check.CommandText="SELECT body FROM bridge WHERE id=1";
        if(check.ExecuteScalar() is string info)bridge=JsonSerializer.Deserialize<BridgeInfo>(info,Util.Json);
        check.CommandText="SELECT id,rev,body FROM item";
        using(var read=check.ExecuteReader()){
            while(read.Read()){
                var row=JsonSerializer.Deserialize<Row>(read.GetString(2),Util.Json);
                if(row==null||!Util.IsId(row.Id)||row.Id!=read.GetString(0)||row.Rev<1||row.Rev!=read.GetInt64(1)||
                    !CheckCode(row)||rows.ContainsKey(row.Id))throw BookSafety.Corrupt();
                AddToCache(row);
            }
        }
        ValidateActiveStore();
        FinishUpgrade(identity,mode,existing,previous);
        }catch(DeskError){db.Dispose();throw;}
        catch(SqliteException ex) when(ex.SqliteErrorCode is 5 or 6){
            db.Dispose();throw new DeskError("장부가 사용 중입니다. 이전 해주를 종료한 뒤 다시 여세요.");
        }catch{db.Dispose();throw BookSafety.Corrupt();}
    }
    void AddToCache(Row row)
    {
        ordered=null;
        if(rows.GetValueOrDefault(row.Id) is {Kind:"ledger",Deleted:false,RequestId:not null} old)
            paymentTotals[old.RequestId]=paymentTotals.GetValueOrDefault(old.RequestId)-old.Amount;
        rows[row.Id]=row;
        if(row is {Kind:"ledger",Deleted:false,RequestId:not null})
            paymentTotals[row.RequestId]=paymentTotals.GetValueOrDefault(row.RequestId)+row.Amount;
        version=Math.Max(version,row.Rev);
        if(row.Code?.Length>1 && int.TryParse(row.Code.AsSpan(1),out var no))counters[row.Kind]=Math.Max(no,counters.GetValueOrDefault(row.Kind));
    }
    public bool Empty {get{lock(gate)return rows.Count==0;}}
    public string Instance=>instance;
    public object State(long since, string? from,bool admin=true,bool maskContacts=false)
    {
        lock(gate){
            var reset=from!=instance || since<0 || since>version;
            IEnumerable<Row> data=reset?rows.Values.Where(x=>!x.Deleted):since==version?Array.Empty<Row>():rows.Values.Where(x=>x.Rev>since);
            if(!admin)data=data.Where(x=>Visible(x,false)).Select(x=>ForDesk(x,false,maskContacts));
            return new {instance,version,reset,bridge,PositionWarning,directory=DirectoryStatus(admin),rows=data.ToArray(),today=Util.Today,lunar=Util.Lunar(Util.Now)};
        }
    }
    public Change[] History(int take=250)
    {
        lock(gate){
            using var c=db.CreateCommand();
            c.CommandText="SELECT data FROM audit ORDER BY rev DESC LIMIT $take";
            c.Parameters.AddWithValue("$take",take);
            var list=new List<Change>();
            using var read=c.ExecuteReader();
            while(read.Read()){
                var change=JsonSerializer.Deserialize<Change>(read.GetString(0),Util.Json)!;
                list.Add(take<0?change:change with {Before=null});
            }
            return list.ToArray();
        }
    }
    internal Row? Find(string? id)=>id!=null && rows.TryGetValue(id,out var v)&& !v.Deleted?v:null;
    internal long Paid(string id)=>(Find(id)?.OpeningPaid??0)+LocalPaid(id);
    internal long LocalPaid(string id)=>paymentTotals.GetValueOrDefault(id);
    void CheckReferences(Row r)
    {
        if(r.Link!=null && (Find(r.Link)?.Kind!="member" || r.Id==r.Link))throw new DeskError("선택한 신도를 다시 확인해 주세요.");
        if(r.Kind=="member" && r.Link!=null){
            if(Find(r.Link)!.Link!=null)throw new DeskError("가족은 대주에게 연결해 주세요.");
            if(rows.Values.Any(x=>x.Kind=="member" && !x.Deleted && x.Link==r.Id))throw new DeskError("가족이 연결된 대주는 다른 가족으로 이동할 수 없습니다.");
        }
        if(r.EventId!=null && Find(r.EventId)?.Kind!="event")throw new DeskError("행사를 다시 선택해 주세요.");
        if(r.SpiritId!=null && Find(r.SpiritId)?.Kind!="spirit")throw new DeskError("영가를 다시 선택해 주세요.");
        CheckEvent(r);
        if(r.Kind=="request"){
            if(Paid(r.Id)>r.Amount)throw new DeskError("이미 받은 금액보다 작습니다. 먼저 입금 내역을 정정해 주세요.");
        }
        if(r.Kind=="ledger" && r.RequestId!=null){
            var req=Find(r.RequestId);
            if(req?.Kind!="request" || r.Flow!="in")throw new DeskError("유효한 접수 내역이 없습니다.");
            if(NeedsReview(req))throw new DeskError("금강 원본이 갱신되었습니다. 주 PC에서 대조 후 입금해 주세요.",409);
            if(Paid(req.Id)+r.Amount>req.Amount)throw new DeskError("미납액을 초과했습니다. 최신 내역을 다시 확인해 주세요.",409);
            r.Link=req.Link;r.Guest=req.Guest;r.Name=req.Name;r.Category=req.Category??"동참금";
        }
        if(r.Kind=="office" && rows.Values.Any(x=>x.Kind=="office" && x.Id!=r.Id && !x.Deleted))throw new DeskError("사찰 설정이 이미 존재합니다. 새로 고침해 주세요.",409);
    }
    public object Save(Entry input,string actor,bool admin)
    {
        lock(gate){
            if(!Util.IsId(input.Nonce))throw new DeskError("요청 번호 오류입니다.");
            string fingerprint=Fingerprint("save",input);
            if(Repeated(input.Nonce!,fingerprint) is {} prior)return prior;
            var r=input.Row??throw new DeskError("저장할 내용이 없습니다.");
            if(input.WorkingDay!=null&&input.WorkingDay!=Util.Today)
                throw new DeskError("주 PC의 날짜가 바뀌었습니다. 입력한 날짜와 입금일을 다시 확인하세요. 아직 저장하지 않았습니다.",412);
            if(r.Kind is "history" or "account" or "closing" or "receipt" || (!admin && r.Kind is "office" or "memo"))throw new DeskError("변경할 수 없는 항목입니다.",403);
            var old=Find(r.Id);
            if(r.Id!="" && (old==null || r.Rev!=old.Rev || old.Kind!=r.Kind))throw new DeskError("다른 PC에서 변경한 내역입니다. 창을 닫고 새로 고침 후 다시 확인해 주세요.",409);
            var list=new List<Row>();
            if(input.Op=="void"){
                if(old==null || old.Kind=="office")throw new DeskError("취소할 수 없습니다.");
                if(Monthly(old)&&!admin)throw new DeskError("정기 접수 취소는 주 PC에서만 가능합니다.",403);
                if(old.Kind=="ledger"&&admin&&IssuedFor(old.Id) is { } receipt)
                    throw new DeskError("수납 확인서 "+receipt.Code+"에 포함된 거래입니다. 먼저 발급대장에서 확인서를 취소하세요.",409);
                if(old.Kind=="ledger" && !admin)throw new DeskError("회계 내역 취소는 주 PC에서만 가능합니다.",403);
                if(rows.Values.Any(x=>!x.Deleted && (x.Link==r.Id || x.RequestId==r.Id || x.EventId==r.Id || x.SpiritId==r.Id || x.OriginId==r.Id || x.Participants?.Contains(r.Id)==true || x.RenewedFrom==r.Id)))
                    throw new DeskError("연결된 가족, 영가, 접수 또는 입금 내역이 있습니다. 연결 내역부터 확인해 주세요.");
                var reason=Util.Clean(input.Reason,300)??throw new DeskError("취소 사유를 적어 주세요.");
                list.Add(old with {Deleted=true,VoidReason=reason});
            }
            else if(input.Op=="save"){
                if(r.Id=="" && r.Rev!=0)throw new DeskError("신규 항목을 확인해 주세요.");
                if(old?.Kind=="ledger")throw new DeskError("회계 내역은 취소 후 다시 입력해 주세요.");
                r.Id=old?.Id??Util.Id();r.Code=old?.Code;r.Created=old?.Created;r.External=old?.External;r.SourceHash=old?.SourceHash;r.KumgangGroups=old?.KumgangGroups;r.PaperRef=old?.PaperRef;
                r.OpeningPaid=old?.OpeningPaid??0;r.OriginId=old?.OriginId;r.OriginHash=old?.OriginHash;r.ReviewNote=old?.ReviewNote;
                r.Series=old?.Series;r.Sequence=old?.Sequence;r.Participants=old?.Participants;r.RenewedFrom=old?.RenewedFrom;
                if(r.Kind=="plan")r.SpiritId=old?.SpiritId;
                if(old!=null&&Monthly(old)&&(old.Name!=r.Name||old.Day!=r.Day||old.Amount!=r.Amount||old.Link!=r.Link||
                    old.EventId!=r.EventId||old.Category!=r.Category||old.SpiritId!=r.SpiritId||old.Place!=r.Place))
                    throw new DeskError("정기 접수의 신도, 납부일과 금액은 바꿀 수 없습니다. 수납표에서 확인하세요.");
                if(old is {Kind:"request",OriginId:not null}&&(old.Amount!=r.Amount||old.Link!=r.Link))
                    throw new DeskError("이어받은 접수의 금액과 신청자는 미납 대조에서 확인하세요.");
                r.Deleted=false;r.VoidReason=null;
                r.Normalize();
                if(!input.AllowDuplicate&&DuplicateKey(r) is string proposed&&(old==null||DuplicateKey(old)!=proposed)&&
                    rows.Values.Any(x=>!x.Deleted&&x.Id!=r.Id&&DuplicateKey(x)==proposed))
                    throw new DeskError("같은 이름과 휴대전화로 등록된 신도가 있습니다. 기존 신도를 확인하세요.",409);
                if(old is {Kind:"request"}&&(old.Link!=r.Link||old.Guest!=r.Guest)&&(old.OriginId!=null||Paid(old.Id)>0))
                    throw new DeskError("기존 수납과 신청자를 분리할 수 없습니다. 신청자를 정정하려면 주 PC에서 원장과 수납을 먼저 대조하세요.",409);
                if(r.Kind=="ledger"&&r.RequestId!=null){
                    if(input.RequestRev==null||input.ExpectedDue==null)
                        throw new DeskError("입금 전 확인한 미납액이 없습니다. 모든 창구의 해주 버전을 맞추고 입금 창을 다시 열어 주세요.",409);
                    var request=Current(r.RequestId,input.RequestRev.Value,"request");
                    if(input.ExpectedDue.Value!=request.Amount-Paid(request.Id))
                        throw new DeskError("다른 창구의 입금이나 정정으로 미납액이 달라졌습니다. 내역을 다시 열고 실제 받은 금액을 대조하세요.",409);
                }
                CheckReferences(r);
                if(old==null)ReviewSimilar(r,input.SimilarRev);
                list.Add(r);
                if(input.Paid!=0){
                    if(old!=null || r.Kind!="request" || input.Paid<0 || input.Paid>r.Amount || !Util.Date(input.Day))
                        throw new DeskError("입금액과 입금일을 확인해 주세요.");
                    list.Add(Payment(r,input.Paid,input.Day,input.Method));
                }
            }else throw new DeskError("처리 종류가 올바르지 않습니다.");
            Commit(list,actor,input.Op=="void"?"취소":old==null?"등록":"수정",input.Nonce,fingerprint:fingerprint,
                counter:input.Op=="save"&&old==null&&r.Kind is "request" or "ledger");
            return new {id=list[0].Id,code=list[0].Code,version};
        }
    }
    void Commit(List<Row> list,string actor,string action,string? nonce=null,string? digest=null,BridgeInfo? transfer=null,string? reason=null,bool counter=false,string? fingerprint=null)
    {
        if(list.Count>1&&list.Select(r=>r.Id).Distinct(StringComparer.Ordinal).Count()!=list.Count)
            throw new DeskError("한 번에 같은 항목을 여러 번 변경할 수 없습니다. 최신 자료에서 다시 대조하세요.",409);
        if(rows.Count+list.Count(r=>!rows.ContainsKey(r.Id))>500000)
            throw new DeskError("50만 건을 넘어 복구할 수 없는 변경입니다. 현재 장부를 백업하고 별도 장부를 사용하세요.");
        GuardPosting(list);
        var next=new Dictionary<string,int>(counters);
        var v=version;
        using var tx=db.BeginTransaction();
        var checksum=LoadChecksum(tx);
        using var prior=db.CreateCommand();prior.Transaction=tx;
        prior.CommandText="SELECT body FROM item WHERE id=$id";
        prior.Parameters.Add("$id",SqliteType.Text);
        using var set=db.CreateCommand();set.Transaction=tx;
        set.CommandText="INSERT INTO item(id, rev, body) VALUES($id,$rev,$body) ON CONFLICT(id) DO UPDATE SET rev=excluded.rev, body=excluded.body;";
        set.Parameters.Add("$id",SqliteType.Text);set.Parameters.Add("$rev",SqliteType.Integer);set.Parameters.Add("$body",SqliteType.Text);
        using var log=db.CreateCommand();log.Transaction=tx;
        log.CommandText="INSERT INTO audit(rev,data) VALUES($rev,$body)";
        log.Parameters.Add("$rev",SqliteType.Integer);log.Parameters.Add("$body",SqliteType.Text);
        string stamp=Util.Stamp();
        foreach(var r in list){
            if(r.Code==null){
                var n=next.GetValueOrDefault(r.Kind)+1;
                next[r.Kind]=n;
                r.Code=Prefixes[r.Kind]+n.ToString("D6",CultureInfo.InvariantCulture);
            }
            r.Created??=stamp;r.Updated=stamp;r.Author=actor;r.Rev=++v;
            var old=Find(r.Id);
            var entryAction=transfer!=null&&old is {Kind:"member",External:null}&&r.External!=null?"금강 신도 연결":action;
            var c=new Change(v,stamp,actor,entryAction,r.Kind,r.Id,r.Code,reason??r.VoidReason,old==null?null:JsonSerializer.Serialize(old,Util.Json));
            if(old!=null){
                prior.Parameters["$id"].Value=r.Id;
                if(prior.ExecuteScalar() is not string previous)throw BookSafety.Corrupt();
                checksum.Toggle('I',previous);
            }
            string item=JsonSerializer.Serialize(r,Util.Json),change=JsonSerializer.Serialize(c,Util.Json);
            checksum.Toggle('I',item);checksum.Toggle('A',change);
            set.Parameters["$id"].Value=r.Id;set.Parameters["$rev"].Value=v;set.Parameters["$body"].Value=item;
            set.ExecuteNonQuery();
            log.Parameters["$rev"].Value=v;log.Parameters["$body"].Value=change;log.ExecuteNonQuery();
        }
        if(nonce!=null){
            if(fingerprint==null)throw new InvalidOperationException();
            using var c=db.CreateCommand();c.Transaction=tx;c.CommandText="INSERT INTO processed(nonce,ref,fingerprint) VALUES($n,$ref,$fingerprint)";
            c.Parameters.AddWithValue("$fingerprint",fingerprint);
            c.Parameters.AddWithValue("$n",nonce);c.Parameters.AddWithValue("$ref",list[0].Id);c.ExecuteNonQuery();
            checksum.Processed(nonce,list[0].Id,fingerprint);
            if(counter)RecordCounterProof(tx,nonce,stamp,list,checksum);
        }
        if(digest!=null){
            using var c=db.CreateCommand();c.Transaction=tx;c.CommandText="INSERT INTO imports VALUES($d)";
            c.Parameters.AddWithValue("$d",digest);c.ExecuteNonQuery();
            checksum.Toggle('F',digest);
        }
        MarkCurrent(tx);
        if(transfer!=null)WriteBridge(tx,transfer,checksum);
        WriteChecksum(tx,checksum,v);
        CommitWithPosition(tx,v);
        if(transfer!=null){bridge=transfer;reference=null;}
        foreach(var r in list)AddToCache(r);
    }
    public object Import(ImportPlan plan,string actor,bool confirm,long expected)
    {
        lock(gate){
            if(plan.Directory!=null)throw new DeskError("임시 명부는 별도 조회로 열어 주세요.");
            if(plan.Incomplete&&confirm)throw new DeskError("완료 표시가 없는 백업입니다. 전환 모드에서 날짜와 자료를 대조한 다음 확인하세요.",409);
            if(plan.HeadReview.Count>0)throw new DeskError("금강 대주 표시를 확인해야 합니다. 전환 모드에서 가구를 대조한 뒤 반영하세요.",409);
            if(bridge!=null&&plan.Format.StartsWith("SQL",StringComparison.Ordinal))
                throw new DeskError("금강 자료가 연결되어 있습니다. 전환 모드에서 SQL 백업을 갱신하세요.",409);
            using var q=db.CreateCommand();q.CommandText="SELECT 1 FROM imports WHERE digest=$key";q.Parameters.AddWithValue("$key",plan.Fingerprint);
            if(q.ExecuteScalar()!=null)throw new DeskError("이미 가져온 파일입니다. 중복 반영하지 않았습니다.");
            var existing=rows.Values.Where(x=>x.External!=null).ToDictionary(x=>x.External!,StringComparer.Ordinal);
            AlignSerialNumbers(plan,existing);
            var oldExt=existing.ToDictionary(x=>x.Key,x=>x.Value.Id,StringComparer.Ordinal);
            var byKey=new Dictionary<string,string>();
            static string MemberKey(Row x)=> (x.Name??"").Trim()+"|"+new string((x.Phone??"").Where(char.IsDigit).ToArray());
            foreach(var r in rows.Values)if(!r.Deleted && r.Kind=="member" && r.Phone!=null)byKey.TryAdd(MemberKey(r),r.Id);
            var add=new List<Row>();var ids=new Dictionary<string,string>();
            int skip=0;
            foreach(var r in plan.Rows){
                string? id=null;
                if(r.External!=null)oldExt.TryGetValue(r.External,out id);
                if(id==null && r.Kind=="member" && r.Phone!=null && r.External?.StartsWith("csv:")==true)byKey.TryGetValue(MemberKey(r),out id);
                if(id!=null){ids[r.Id]=id;skip++;continue;}
                r.Normalize();add.Add(r);
                if(r.External!=null)oldExt[r.External]=r.Id;
                if(r.Kind=="member" && r.Phone!=null)byKey.TryAdd(MemberKey(r),r.Id);
            }
            var currentMembers=new HashSet<string>(rows.Values.Where(x=>!x.Deleted && x.Kind=="member").Select(x=>x.Id));
            foreach(var x in add)if(x.Kind=="member")currentMembers.Add(x.Id);
            foreach(var x in add){
                if(x.Link!=null && ids.TryGetValue(x.Link,out var alt))x.Link=alt;
                if(x.Link!=null && (!currentMembers.Contains(x.Link) || x.Id==x.Link))throw new DeskError("연결된 신도가 삭제되었거나 중복되어 가져올 수 없습니다.");
            }
            var preview=new {plan.Format,plan.Fingerprint,plan.Counts,plan.Warnings,skip,total=add.Count,added=add.GroupBy(x=>x.Kind).ToDictionary(g=>g.Key,g=>g.Count()),version,
                example=add.Take(8).Select(x=>new{x.Kind,x.Name,x.Dharma,x.Day,link=x.Link!=null}).ToArray()};
            if(!confirm)return preview;
            if(expected!=version)throw new DeskError("미리 보기 후 다른 변경이 생겼습니다. 다시 확인해 주세요.",409);
            if(add.Count==0)throw new DeskError("가져올 새 자료가 없습니다.");
            if(rows.Count>0)Checkpoint("import");
            Commit(add,actor,"가져오기",digest:plan.Fingerprint);
            if(plan.Format.StartsWith("SQL",StringComparison.Ordinal))reference=null;
            return new {total=add.Count,version,skip};
        }
    }
    public byte[] Backup(string password)
    {
        Bundle bundle;
        lock(gate)bundle=Snapshot();
        CheckBundle(bundle);
        return Vault.Pack(bundle,password);
    }
    public object Restore(byte[] data,string password,bool confirm)
    {
        Bundle b=Vault.Read(data,password);
        return RestoreBundle(b,Convert.ToHexString(SHA256.HashData(data)),confirm);
    }
    object RestoreBundle(Bundle b,string fingerprint,bool confirm)
    {
        CheckBundle(b);
        if(!confirm)return BackupSummary(b,fingerprint,Restorable);
        lock(gate){
            if(!Restorable)throw new DeskError("이미 자료가 있는 장부에는 복원할 수 없습니다. 빈 장부를 사용해 주세요.",409);
            using var tx=db.BeginTransaction();
            using var c=db.CreateCommand();c.Transaction=tx;
            c.CommandText="INSERT INTO item(id,rev,body) VALUES($id,$rev,$body)";
            c.Parameters.Add("$id",SqliteType.Text);c.Parameters.Add("$rev",SqliteType.Integer);c.Parameters.Add("$body",SqliteType.Text);
            foreach(var r in b.Rows){
                c.Parameters["$id"].Value=r.Id;c.Parameters["$rev"].Value=r.Rev;c.Parameters["$body"].Value=JsonSerializer.Serialize(r,Util.Json);c.ExecuteNonQuery();
            }
            c.Parameters.Clear();c.CommandText="INSERT INTO audit VALUES($rev,$body)";
            c.Parameters.Add("$rev",SqliteType.Integer);c.Parameters.Add("$body",SqliteType.Text);
            foreach(var a in b.Audit){c.Parameters["$rev"].Value=a.Rev;c.Parameters["$body"].Value=JsonSerializer.Serialize(a,Util.Json);c.ExecuteNonQuery();}
            MarkCurrent(tx);
            RestoreOperations(tx,b.Operations,b.Instance);
            if(b.Bridge!=null)WriteBridge(tx,b.Bridge);
            if(b.Imports!=null){
                c.Parameters.Clear();c.CommandText="INSERT OR IGNORE INTO imports VALUES($digest)";c.Parameters.Add("$digest",SqliteType.Text);
                foreach(var d in b.Imports){c.Parameters["$digest"].Value=d;c.ExecuteNonQuery();}
            }
            WriteChecksum(tx,ScanChecksum(tx),b.Version);
            CommitWithPosition(tx,b.Version);
            bridge=b.Bridge;reference=null;
            foreach(var r in b.Rows)AddToCache(r);
            return new {total=b.Rows.Length,version};
        }
    }
    public void Dispose(){lock(gate)db.Dispose();}
}
internal static class Vault
{
    static readonly byte[] Legacy="KGDESK01"u8.ToArray();
    static readonly byte[] Magic="HAEJUK02"u8.ToArray();
    static byte[] MakeKey(string password,byte[] salt){
        if(string.IsNullOrWhiteSpace(password) || password.Length<8 || password.Length>200)throw new DeskError("백업 비밀번호는 8자 이상 200자 이내로 입력해 주세요.");
        return Rfc2898DeriveBytes.Pbkdf2(password,salt,600000,HashAlgorithmName.SHA256,32);
    }
    internal static byte[] Pack(Bundle b,string password)
    {
        var salt=RandomNumberGenerator.GetBytes(16);var nonce=RandomNumberGenerator.GetBytes(12);var key=MakeKey(password,salt);
        try{
            using var packed=new MemoryStream();
            using(var zipped=new GZipStream(packed,CompressionLevel.Fastest,true))
            using(var bounded=new SizeGuard(zipped))JsonSerializer.Serialize(bounded,b,Util.Json);
            if(packed.Length>Import.ArchiveLimit-52)throw new DeskError("백업 파일이 512MB를 넘습니다. 장부 크기를 확인하세요.");
            var body=packed.GetBuffer().AsSpan(0,(int)packed.Length);
            var result=new byte[52+body.Length];
            Magic.CopyTo(result,0);salt.CopyTo(result,8);nonce.CopyTo(result,24);
            using var enc=new AesGcm(key,16);
            enc.Encrypt(nonce,body,result.AsSpan(52),result.AsSpan(36,16),Magic);
            return result;
        }finally{CryptographicOperations.ZeroMemory(key);}
    }
    internal static Bundle Read(byte[] data,string password)
    {
        bool old=data.Length>52&&data.AsSpan(0,8).SequenceEqual(Legacy);
        if(data.Length<=52 || !old&&!data.AsSpan(0,8).SequenceEqual(Magic))throw new DeskError("해주 또는 금강 종무실의 .kdb 백업 파일을 선택해 주세요.");
        var key=MakeKey(password,data[8..24]);
        try{
            var plain=new byte[data.Length-52];
            using var dec=new AesGcm(key,16);
            dec.Decrypt(data.AsSpan(24,12),data.AsSpan(52),data.AsSpan(36,16),plain,old?Legacy:Magic);
            using var stream=new MemoryStream(plain,false);
            using var inflated=old?null:new GZipStream(stream,CompressionMode.Decompress);
            using var limited=new SizeGuard((Stream?)inflated??stream);
            return JsonSerializer.Deserialize<Bundle>(limited,Util.Json)??throw new DeskError("비어 있는 백업입니다.");
        }catch(Exception e) when(e is CryptographicException or InvalidDataException or JsonException){throw new DeskError("비밀번호가 다르거나 파일이 손상되었습니다.");}
        finally{CryptographicOperations.ZeroMemory(key);}
    }
}
