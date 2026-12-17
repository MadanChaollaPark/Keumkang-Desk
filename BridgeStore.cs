using Microsoft.Data.Sqlite;
using System.Text.Json;

namespace KeumkangDesk;

internal sealed record BridgeInfo(string Site,string Mode,string Scope,string At,string Applied,Dictionary<string,int> Counts,
    int Added,int Updated,int Same,int Held,int Absent,int Skipped,long Version)
{
    public string Code=>SourceLocator.ShortCode(Site);
    public int Linked {get;init;}
    public string? DumpedAt {get;init;}
    public string? LastDatedSource {get;init;}
    public string? DatabaseTag {get;init;}
    public string? FileId {get;init;}
    public SourceCoverage? Coverage {get;init;}
}
// Only counts and a timestamp leave a scheduled read. A fresh manual preview
// is required to obtain an application ticket, even for an uncontested change.
internal sealed record SourceCheck(string At,int Added,int Updated,int Held,int Skipped,int Absent,int CollectionsPaused,bool Conflict)
{
    public bool Changed=>Conflict||Added!=0||Updated!=0||CollectionsPaused!=0;
}
internal sealed record Difference(string Key,string Kind,string Reason,string? Before,string? Incoming,bool Selectable,string? Code)
{
    internal string? LocalId {get;init;}
    public bool Linkable=>LocalId!=null;
    public string[]? EmptyFields {get;init;}
    public bool ReviewHead {get;init;}
    public string? Household {get;init;}
}
internal sealed record BridgeBatch(LegacySnapshot Source,long Version,List<Row> Add,List<Row> Update,
    List<Difference> Problems,int Same,int Absent,int Skipped,Dictionary<string,int> MissingByKind)
{
    public const int IssueLimit=75;
    public Row[] BalanceHolds {get;init;}=[];
    public string? PriorDate {get;init;}
    public Dictionary<string,string> Matches {get;init;}=new(StringComparer.Ordinal);
    public PlannedMember[] Planned {get;init;}=[];
    // Recompute the complete set of changes under the write lock. A payment at
    // another counter can advance the ledger without changing any migration row.
    public bool SameProposedWrites(BridgeBatch next)=>
        Matches.Count==0&&next.Matches.Count==0&&Problems.Count==0&&next.Problems.Count==0&&Absent==0&&next.Absent==0&&Skipped==0&&next.Skipped==0&&
        PriorDate==next.PriorDate&&Same==next.Same&&Add.SequenceEqual(next.Add)&&Update.SequenceEqual(next.Update);
    public bool Earlier=>!Source.Live&&PriorDate!=null&&Source.Plan.DumpedAt!=null&&
        string.CompareOrdinal(Source.Plan.DumpedAt,PriorDate)<0;
    public bool ReviewDate=>!Source.Live&&(Source.Plan.Incomplete||Earlier)&&
        (Add.Count!=0||Update.Count!=0||Problems.Count!=0||Absent!=0);
    public object IssuePage(IssueQuery request)
    {
        var term=Util.Clean(request.Term,80);
        bool Matches(string? s)=>term==null||s?.Contains(term,StringComparison.OrdinalIgnoreCase)==true;
        var result=Problems.Where(x=>(!request.Selectable||x.Selectable)&&
            (Matches(x.Key)||Matches(x.Code)||Matches(x.Before)||Matches(x.Incoming)||Matches(x.Reason)||x.EmptyFields?.Any(Matches)==true)).ToArray();
        var pages=Math.Max(1,(result.Length+IssueLimit-1)/IssueLimit);
        if(request.Page<1||request.Page>pages)throw new DeskError("보류 목록의 쪽 번호를 확인하세요.");
        return new {request.Page,pages,total=result.Length,issues=result.Skip((request.Page-1)*IssueLimit).Take(IssueLimit)};
    }
    public object Present(string ticket)=>new {
        ticket,version=Version,format=Source.Plan.Format,at=Source.At,scope=Source.Scope,code=SourceLocator.ShortCode(Source.Site),live=Source.Live,
        Source.SessionRead,Source.LegacyTransport,Source.Plan.DumpedAt,Source.Plan.Incomplete,Source.Plan.Coverage,PriorDate,Earlier,ReviewDate,
        fileId=Source.Live?null:Source.Plan.Fingerprint[..12],consistent=Source.Consistent,counts=Source.Plan.Counts,warnings=Source.Plan.Warnings,total=Source.Plan.Rows.Length,
        balanceHolds=BalanceHolds.Length,added=Add.Count,updated=Update.Count,same=Same,absent=Absent,held=Problems.Count,skipped=Skipped,missingByKind=MissingByKind,
        issueLimit=IssueLimit,issues=Problems.Take(IssueLimit).ToArray(),proof=SourceProof.Report(Source.Plan.Rows),
        linkable=Problems.Count(x=>x.Linkable),reviewHeads=Source.Plan.HeadReview.Count,
        matches=Planned,
        example=Add.Select(x=>new {op="추가",x.Name,x.Kind,x.Day}).Concat(Update.Select(x=>new {op="갱신",x.Name,x.Kind,x.Day})).Take(10).ToArray()
    };
}

internal sealed partial class Store
{
    BridgeInfo? bridge;
    public BridgeInfo? SourceInfo{get{lock(gate)return bridge;}}
    static string HashContent(Row r)=>Util.Dig(JsonSerializer.Serialize(r with {
        Id="",Rev=0,Created=null,Updated=null,Author=null,Code=null,SourceHash=null,
        // A temporary collection hold must not change the digest of the last confirmed row.
        SourceHeld=null,ReviewNote=r.SourceHeld==true?null:r.ReviewNote,
        // These fields have no Kumgang source column in the supported projection.
        Groups=null,Email=null,AllowText=null,AllowMail=null,AllowPost=null,
        Category=r.Kind=="member"?null:r.Category
    },Util.Json));
    static Row KeepSupplements(Row incoming,Row old)
    {
        if(incoming.Kind!="member")return incoming;
        bool same=old.Name==incoming.Name;
        return incoming with {
            Groups=old.Groups,Email=old.Email,Category=old.Category,
            AllowText=same&&incoming.Phone==old.Phone?old.AllowText:null,
            AllowMail=same?old.AllowMail:null,
            AllowPost=same&&incoming.AddressUnknown!=true&&incoming.Address==old.Address&&incoming.Zip==old.Zip?old.AllowPost:null
        };
    }
    // Short exports can project fewer columns than yesterday's full dump.
    // A missing field and an intentional erasure look the same after mapping.
    // Require an explicit comparison for either, even on a scheduled refresh.
    static string[]? EmptyFields(Row? old,Row r)
    {
        if(old==null||r.Kind is not ("member" or "spirit"))return null;
        var names=new List<string>();
        void Check(string name,string? before,string? after){
            if(before!=null&&after==null)names.Add(name);
        }
        Check("휴대전화",old.Phone,r.Phone);Check("일반전화",old.Land,r.Land);
        Check("우편번호",old.Zip,r.Zip);Check("주소",old.Address,r.Address);
        Check("법명",old.Dharma,r.Dharma);Check("등록일",old.Since,r.Since);
        Check(r.Kind=="member"?"생년월일":"사망일",old.Day,r.Day);
        Check("태어난 시",old.BirthTime,r.BirthTime);
        if(r.Day==null)Check("매년 기념일",old.Annual,r.Annual);
        static bool LostCalendar(string? was,string? now)=>
            was is ("양력" or "음력" or "윤달")&&now is (null or "미확인");
        if(old.Day!=null&&LostCalendar(old.Calendar,r.Calendar)||
            old.Annual!=null&&r.Day==null&&LostCalendar(old.AnnualCalendar,r.AnnualCalendar))
            names.Add("양력·음력 구분");
        if(old.Relation!="대주")Check("관계",old.Relation,r.Relation);
        Check("신도 구분",old.Affiliation,r.Affiliation);
        if(r.Kind=="spirit"){
            Check("본관",old.Category,r.Category);Check("복위자 연결",old.Link,r.Link);
        }
        if(old.AddressUnknown==true&&r.AddressUnknown!=true)names.Add("주소불명 표시");
        if(old.KumgangGroups is {Length:>0}&&r.KumgangGroups is not {Length:>0})names.Add("금강 모듬");
        Check("메모",old.Note,r.Note);
        return names.Count==0?null:names.ToArray();
    }
    static string SummaryOf(Row r)
    {
        string content=string.Join(" · ",new[]{r.Name,r.Place,r.Guest,r.Dharma,r.Affiliation,r.Phone,r.Land,r.Zip,r.Address,r.AddressUnknown==true?"주소불명":null,r.Relation,r.Day,r.Category,r.Note}.Where(x=>!string.IsNullOrWhiteSpace(x)));
        return content.Length<=240?content:content[..238]+"…";
    }
    void WriteBridge(SqliteTransaction tx,BridgeInfo value,BookChecksum? checksum=null)
    {
        using var save=db.CreateCommand();save.Transaction=tx;
        string raw=JsonSerializer.Serialize(value,Util.Json);
        if(checksum!=null){
            save.CommandText="SELECT body FROM bridge WHERE id=1";
            if(save.ExecuteScalar() is string old)checksum.Toggle('B',old);
            checksum.Toggle('B',raw);
        }
        save.CommandText="INSERT OR REPLACE INTO bridge VALUES (1,$b)";
        save.Parameters.AddWithValue("$b",raw);save.ExecuteNonQuery();
    }
    static Row HoldBalance(Row previous)=>previous with {
        SourceHeld=true,ReviewNote="최근 금강 자료에서 확인하지 못했습니다. 전환 모드에서 행사 내역을 다시 불러오세요."
    };
    static bool CheckCollection(Row? r,HashSet<string> carried)=>
        r is {Kind:"history",Deleted:false,Category:"이전 행사",ReviewNote:null}&&
        (r.LegacyDue>0||carried.Contains(r.Id));
    HashSet<string> LinkedHistory()=>rows.Values.Where(r=>r is {Deleted:false,Kind:"request",OriginId:not null})
        .Select(r=>r.OriginId!).ToHashSet(StringComparer.Ordinal);
    // Preview never mutates cached rows. Every link is mapped before comparison so stable
    // identities survive changes in source order and local IDs stay valid on subsequent reads.
    public BridgeBatch Prepare(LegacySnapshot source,HashSet<string>? takeSource=null,Dictionary<string,string>? matches=null)
    {
        lock(gate){
            if(bridge!=null&&bridge.Site!=source.Site&&!bridge.Site.StartsWith("FILE",StringComparison.Ordinal))
                throw new DeskError("연결한 금강 장부와 코드가 다릅니다. 다른 원본은 별도 장부에서 확인하세요.",409);
            if(bridge?.DatabaseTag!=null&&source.Plan.DatabaseTag!=null&&bridge.DatabaseTag!=source.Plan.DatabaseTag)
                throw new DeskError("SQL에 기록된 장부 이름이 앞서 불러온 백업과 다릅니다. 다른 사무실 자료는 새 장부에서 확인하세요.",409);
            var current=rows.Values.Where(r=>r.External!=null).ToDictionary(r=>r.External!,StringComparer.Ordinal);
            AlignSerialNumbers(source.Plan,current);
            var incoming=new HashSet<string>(StringComparer.Ordinal);
            var ids=new Dictionary<string,string>();
            var add=new List<Row>();var update=new List<Row>();var problems=new List<Difference>();
            var excluded=new HashSet<string>();int same=0,skipped=0;
            matches??=new(StringComparer.Ordinal);
            var manual=rows.Values.Where(r=>r.Kind=="member"&&!r.Deleted&&r.Phone!=null&&(r.External==null||r.External.StartsWith("csv:")))
                .ToLookup(ContactKey,StringComparer.Ordinal);
            var candidates=manual.Count>0?new MemberMatches(rows.Values,source.Plan.Rows):null;
            int matchCount=0;
            var slots=rows.Values.Where(x=>x.Kind=="request"&&!x.Deleted&&x.EventId!=null&&x.Place!=null)
                .Select(x=>(Number:EventNo(Find(x.EventId)),Slot:PlaceKey(x.Place!),Record:x))
                .Where(x=>x.Number!=null).ToLookup(x=>(x.Number,x.Slot),x=>x.Record);
            int common=0,identicalNames=0;
            foreach(var r in source.Plan.Rows){
                if(r.External==null||!incoming.Add(r.External))
                    throw new DeskError("원본에서 같은 번호를 두 번 찾았습니다. 자료가 섞이지 않았는지 확인하세요.");
                var before=current.GetValueOrDefault(r.External);
                ids.Add(r.Id,before?.Id??matches.GetValueOrDefault(r.External)??r.Id);
                if(before?.Kind=="member"&&!before.Deleted){common++;if(before.Name==r.Name)identicalNames++;}
            }
            int previousMembers=current.Values.Count(r=>r.External!.StartsWith("sindo:")&&!r.Deleted);
            if(previousMembers>0 && (common==0 || (common>=3 && identicalNames==0)))
                throw new DeskError("이전 신도 번호와 대조할 수 없습니다. 다른 장부 또는 일부 파일일 수 있어 반영을 멈췄습니다.",409);
            foreach(var input in source.Plan.Rows){
                var key=input.External!;
                var old=current.GetValueOrDefault(key);
                var r=input with {Id=ids[input.Id],Link=input.Link==null?null:ids[input.Link],Code=old?.Code,Created=old?.Created};
                if(r.Link!=null&&excluded.Contains(r.Link)){
                    excluded.Add(r.Id);skipped++;continue;
                }
                try{r.Normalize();}catch(DeskError){
                    throw new DeskError($"금강 {key.Split(':')[0]} 자료의 글자 수나 형식이 맞지 않습니다. 원본을 점검 후 다시 확인하세요.");
                }
                r.SourceHash=HashContent(r);
                if(old?.SourceHash!=r.SourceHash&&source.Plan.HeadReview.TryGetValue(key,out var headWarning)&&
                    takeSource?.Contains(key)!=true){
                    excluded.Add(r.Id);
                    var duplicate=old==null&&r.Phone!=null?manual[ContactKey(r)].FirstOrDefault():null;
                    string caution=duplicate!=null?" 해주에 같은 이름과 휴대전화가 있어 별도 신도로 등록됩니다.":
                        old!=null?" 이 가구의 금강 변경 내용을 대조하세요.":"";
                    problems.Add(new(key,r.Kind,headWarning+caution,
                        old!=null?SummaryOf(old):duplicate!=null?SummaryOf(duplicate):"반영 전",
                        key.Replace("sindo:","")+" · "+SummaryOf(r),old?.Deleted!=true,old?.Code??duplicate?.Code){ReviewHead=true,EmptyFields=EmptyFields(old,r)});
                    continue;
                }
                if(r is {Kind:"history",Category:"이전 행사",LegacyEventNo:not null,Place:not null}&&
                    (old==null||old.SourceHash!=r.SourceHash)&&takeSource?.Contains(key)!=true&&
                    slots[(r.LegacyEventNo,PlaceKey(r.Place))].FirstOrDefault(x=>x.OriginId!=r.Id) is { } active){
                    problems.Add(new(key,r.Kind,"해주에서 이미 배정한 번호입니다. 금강 쪽을 선택하면 이전 자료에만 반영됩니다.",
                        SummaryOf(active),SummaryOf(r),true,active.Code));
                    continue;
                }
                if(old==null){
                    var duplicate=r.Kind=="member"&&r.Phone!=null?manual[ContactKey(r)].FirstOrDefault():null;
                    bool linkable=duplicate!=null&&candidates?.CanLink(duplicate,r)==true;
                    if(matches.ContainsKey(key)){
                        if(!linkable||duplicate!.Id!=r.Id||takeSource?.Contains(key)==true)
                            throw new DeskError("신도 연결 대상이 바뀌었습니다. 새로 대조하세요.",409);
                        update.Add(MatchPerson(duplicate,r));matchCount++;continue;
                    }
                    if(duplicate!=null&&takeSource?.Contains(key)!=true){
                        excluded.Add(r.Id);
                        problems.Add(new(key,r.Kind,linkable?"이름과 휴대전화가 일치합니다. 같은 분인지 확인하세요.":"같은 이름과 휴대전화가 이미 있습니다. 선택하면 별도 신도로 등록합니다.",
                            SummaryOf(duplicate),SummaryOf(r),true,duplicate.Code){
                            LocalId=linkable?duplicate.Id:null,Household=candidates?.Head(input)
                        });
                    }else add.Add(r);
                    continue;
                }
                if(old.Deleted){
                    excluded.Add(r.Id);problems.Add(new(key,r.Kind,"해주에서 취소한 항목입니다. 다시 추가하지 않습니다.",old.Name,r.Name,false,old.Code));
                    continue;
                }
                if(old.Kind!=r.Kind)throw new DeskError("금강 원본 번호가 기존 자료와 충돌합니다.",409);
                if(old.Kind=="history"&&old.Link!=r.Link&&SerialTable(key)!=null&&takeSource?.Contains(key)!=true){
                    problems.Add(new(key,r.Kind,"금강 일련번호가 같지만 연결할 신도가 바뀌었습니다. 명단과 금액을 대조하세요.",
                        SummaryOf(old)+" · "+(old.Link==null?"미연결":Find(old.Link)?.Code),
                        SummaryOf(r)+" · "+(r.Link==null?"미연결":Find(r.Link)?.Code??"새 신도"),true,old.Code));
                    continue;
                }
                // A locally edited record is deliberately left alone until the source also changes.
                if(old.SourceHash==r.SourceHash){
                    if(old.SourceHeld==true)update.Add(r);
                    else same++;
                    continue;
                }
                r=KeepSupplements(r,old);
                bool consentChange=r.AllowMail!=old.AllowMail||r.AllowText!=old.AllowText||r.AllowPost!=old.AllowPost;
                string consentWarning=consentChange?" 변경된 연락처의 수신 동의는 해제됩니다.":"";
                var empty=EmptyFields(old,r);
                if((old.Kind is "member" or "spirit")&&old.Name!=r.Name&&takeSource?.Contains(key)!=true){
                    excluded.Add(r.Id);
                    problems.Add(new(key,r.Kind,"원본 번호는 같지만 이름이 달라졌습니다. 같은 분인지 확인하세요."+consentWarning,
                        SummaryOf(old),SummaryOf(r),true,old.Code){EmptyFields=empty});
                    continue;
                }
                var local=HashContent(old);
                bool edited=local!=r.SourceHash&&old.SourceHash!=local;
                if((edited||consentChange||empty!=null)&&takeSource?.Contains(key)!=true){
                    string reason=edited?(old.SourceHash==null?"이전에 가져온 자료와 다릅니다.":"양쪽에서 변경했습니다."):
                        consentChange?"수신 동의가 있는 연락처가 바뀌었습니다.":"기존 정보가 비어 있습니다. 전체 백업인지 확인하세요.";
                    problems.Add(new(key,r.Kind,reason+consentWarning,
                        SummaryOf(old),SummaryOf(r),true,old.Code){EmptyFields=empty});
                }else update.Add(r);
            }
            if(matchCount!=matches.Count)throw new DeskError("연결 대상 가구를 반영할 수 없습니다. 대주부터 확인하세요.",409);
            var absent=current.Where(kv=>!kv.Value.Deleted&&(kv.Value.SourceHash!=null||kv.Value.Kind=="history")&&!incoming.Contains(kv.Key)&&
                    SourceScope.Covers(source.Scope,kv.Value)).Select(kv=>kv.Value).ToArray();
            // Missing, skipped or disputed registrations must stay searchable without
            // letting a cashier collect against the previous, unconfirmed snapshot.
            // A people-only pass neither sets nor clears this hold.
            var disputed=problems.Select(p=>p.Key).ToHashSet(StringComparer.Ordinal);
            var taken=LinkedHistory();
            // Use the aligned lookup key. When a backup first supplies serial
            // numbers, the stored external reference still contains the old key.
            var holds=source.Scope=="people"?Array.Empty<Row>():current.Where(kv=>
                CheckCollection(kv.Value,taken)&&
                (!incoming.Contains(kv.Key)||excluded.Contains(kv.Value.Id)||disputed.Contains(kv.Key)))
                .Select(kv=>HoldBalance(kv.Value)).ToArray();
            var changes=add.Concat(update).ToDictionary(x=>x.Id);
            Row? Final(string id)=>changes.GetValueOrDefault(id)??Find(id);
            foreach(var r in rows.Values.Where(x=>!x.Deleted&&!changes.ContainsKey(x.Id)).Concat(changes.Values)){
                if(r.Link==null)continue;
                var linked=Final(r.Link);
                if(linked?.Kind!="member"||r.Id==r.Link||r.Kind=="member"&&linked.Link!=null)
                    throw new DeskError("가족 관계가 충돌합니다. 대주와 가족의 연결을 확인하세요. 변경한 자료는 없습니다.",409);
            }
            return new BridgeBatch(source,version,add,update,problems,same,absent.Length,skipped,
                absent.GroupBy(r=>r.Kind).ToDictionary(g=>g.Key,g=>g.Count())){
                    Matches=matches,BalanceHolds=holds,
                    Planned=matches.Count==0?[]:update.Where(r=>r.External!=null&&matches.ContainsKey(r.External))
                        .Select(r=>new PlannedMember(r.External!,r.Code,r.Name,r.Relation,r.Link!=null,
                            r.Link==null?null:Final(r.Link)?.Name,PhoneDigits(r)[^4..],r.Day,r.Calendar)).ToArray(),
                    PriorDate=bridge?.LastDatedSource??(bridge?.Mode=="db"?bridge.At:null)
                };
        }
    }
    internal SourceCheck CheckScheduled(LegacySnapshot source)
    {
        // Keep the comparison and any collection interlock atomic with payments.
        // Never import a source row, clear a hold or advance BridgeInfo here.
        lock(gate){
            var batch=Prepare(source);
            bool conflict=source.Plan.HeadReview.Count>0||batch.Matches.Count>0||!source.Consistent||
                batch.Problems.Count>0||batch.Skipped>0||batch.Absent>0||source.Plan.Warnings.Any(x=>x.Contains("중복"));
            int paused=PauseUnverifiedCollections(batch);
            return new(source.At,batch.Add.Count,batch.Update.Count,batch.Problems.Count,batch.Skipped,batch.Absent,paused,conflict);
        }
    }
    int PauseUnverifiedCollections(BridgeBatch batch)
    {
        // Keep the existing amount, including when a changed balance is the
        // only difference. A cashier must not collect it before review.
        if(batch.Source.Scope=="people")return 0;
        var carried=LinkedHistory();
        var holds=batch.BalanceHolds.ToList();
        foreach(var row in batch.Update){
            var old=Find(row.Id);
            if(CheckCollection(old,carried)&&old!.SourceHash!=row.SourceHash)
                holds.Add(HoldBalance(old));
        }
        if(holds.Count==0)return 0;
        Checkpoint("auto");
        Commit(holds,"주 PC","금강 수납 보류");
        return holds.Count;
    }
    public object Apply(BridgeBatch preview,HashSet<string> takeSource,bool recheck=false)
    {
        lock(gate){
            if(bridge!=null&&bridge.Site!=preview.Source.Site&&!bridge.Site.StartsWith("FILE",StringComparison.Ordinal))
                throw new DeskError("미리 보기 후 장부가 바뀌었습니다. 최신 자료를 다시 확인하세요.",409);
            bool rechecked=false;
            if(version!=preview.Version){
                if(!recheck)throw new DeskError("미리 보기 후 장부가 바뀌었습니다. 최신 자료를 다시 확인하세요.",409);
                var updated=Prepare(preview.Source);
                if(takeSource.Count>0||!preview.SameProposedWrites(updated))
                    throw new DeskError("다른 창구의 입력으로 대조 결과가 달라졌습니다. 내용을 다시 확인하세요.",412);
                preview=updated;rechecked=true;
            }
            if(takeSource.Count>BridgeBatch.IssueLimit||takeSource.Count>0&&
                preview.Problems.Count(p=>p.Selectable&&takeSource.Contains(p.Key))!=takeSource.Count)
                throw new DeskError("대조할 항목을 다시 선택하세요.");
            var batch=takeSource.Count==0?preview:Prepare(preview.Source,takeSource,preview.Matches);
            var source=batch.Source;
            var list=batch.Add.Concat(batch.Update).Concat(batch.BalanceHolds).Select(x=>x with {}).ToList();
            string? checkpoint=null;
            if(list.Count>0&&rows.Count!=0)checkpoint=Checkpoint("bridge");
            // File write times and read times can postdate a stale copy. Only the SQL
            // dump footer or an actual DB read advances the latest dated source.
            string? date=source.Live?source.At:source.Plan.DumpedAt;
            var info=new BridgeInfo(source.Site,source.Live?"db":"file",source.Scope,source.At,Util.Stamp(),source.Plan.Counts,
                batch.Add.Count,batch.Update.Count,batch.Same,batch.Problems.Count,batch.Absent,batch.Skipped,version+list.Count){
                    Linked=batch.Matches.Count,DumpedAt=source.Plan.DumpedAt,Coverage=source.Plan.Coverage,
                    LastDatedSource=string.CompareOrdinal(date,batch.PriorDate)>0?date:batch.PriorDate,
                    DatabaseTag=source.Plan.DatabaseTag??bridge?.DatabaseTag,
                    FileId=source.Live?null:source.Plan.Fingerprint[..12]
                };
            Commit(list,"주 PC","금강 전환",transfer:info);
            return new {version,total=list.Count,info,checkpoint,rechecked};
        }
    }
}
