using System.Globalization;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Dict=System.Collections.Generic.Dictionary<string,string>;

namespace KeumkangDesk;

internal static partial class Import
{
    internal const long ArchiveLimit=512L*1024*1024;
    const int LineLimit=32*1024*1024;
    static readonly Regex UseDb=new(@"(?i)^\s*USE\s+\x60?(?<db>[\w-]+)\x60?\s*;\s*$",RegexOptions.CultureInvariant);
    internal static string DatabaseIdentity(string name)=>Util.Dig("haeju-db:"+name.Trim().ToLowerInvariant());
    sealed class DumpStats(string scope)
    {
        string? owner;
        public string? DatabaseTag=>owner==null?null:DatabaseIdentity(owner);
        public string Scope=>scope;
        public string? Year {get;}=SourceScope.Year(scope);
        public int Rows;
        public SourceInventory Inventory {get;}=new();
        public bool Relevant(string value)
        {
            if(Applies(value))return true;
            if(value.StartsWith("INSERT",StringComparison.OrdinalIgnoreCase)||value.StartsWith("REPLACE",StringComparison.OrdinalIgnoreCase))
                Inventory.OtherStatements++;
            return false;
        }
        public bool HasHeader;
        public bool Complete;
        public string? When;
        public static DeskError Mixed()=>new("완료 표시 뒤에 다른 자료가 있거나 백업이 여러 개입니다. 장부별로 한 번에 만든 사본을 선택하세요.");
        public void Comment(string line)
        {
            if(line.StartsWith("-- MySQL dump")||line.StartsWith("-- MariaDB dump")){
                if(HasHeader||Complete||Rows>0)throw Mixed();
                HasHeader=true;
            }
            const string current="-- Current Database:";
            if(line.StartsWith(current,StringComparison.OrdinalIgnoreCase))Owner(line[current.Length..].Trim().Trim('\x60'));
            if(line.StartsWith("-- Host:",StringComparison.OrdinalIgnoreCase)){
                const string key="Database:";
                int start=line.LastIndexOf(key,StringComparison.OrdinalIgnoreCase);
                if(start>=0)Owner(line[(start+key.Length)..].Trim().Trim('\x60'));
            }
            const string done="-- Dump completed on ";
            if(line.StartsWith(done,StringComparison.Ordinal)||line.TrimEnd()=="-- Dump completed"){
                if(Complete)throw Mixed();
                Complete=true;
                if(line.Length<=done.Length)return;
                // MariaDB can space-pad a single-digit hour. Normalize just that
                // field so older morning copies still require a date review.
                string value=line[done.Length..].Trim();
                if(value.Length==19 && value[10]==' ' && value[11]==' ')value=value[..11]+"0"+value[12..];
                else if(value.Length==18 && value[10]==' ' && value[12]==':')value=value[..11]+"0"+value[11..];
                if(DateTime.TryParseExact(value,"yyyy-MM-dd HH:mm:ss",
                    CultureInfo.InvariantCulture,DateTimeStyles.None,out var stamp))
                    When=stamp.ToString("yyyy-MM-dd HH:mm:ss",CultureInfo.InvariantCulture);
            }
        }
        public void Owner(string name)
        {
            if(name.Length==0)return;
            if(owner!=null&&owner!=name)throw new DeskError("한 파일 안에 서로 다른 장부가 있습니다. 장부별로 나눈 백업을 사용하세요.");
            owner=name;
        }
    }

    // No path from an archive is ever extracted. Only the selected SQL text is streamed.
    public static ImportPlan ReadBackup(Stream raw,string filename,string scope)
    {
        if(!SourceScope.Valid(scope))throw new DeskError("불러올 자료 범위를 선택하세요.");
        if(!raw.CanSeek||raw.Length<=0||raw.Length>ArchiveLimit)throw new DeskError("크기가 512MB 이하인 금강 백업을 선택하세요.");
        try{
            raw.Position=0;var digest=Convert.ToHexString(SHA256.HashData(raw));
            ImportPlan Read(Encoding encoding,string label)
            {
                raw.Position=0;
                string extension=Path.GetExtension(filename).ToLowerInvariant();
                if(extension==".zip"&&(raw.Length<22||raw.ReadByte()!=0x50||raw.ReadByte()!=0x4b)||
                    extension==".gz"&&(raw.Length<18||raw.ReadByte()!=0x1f||raw.ReadByte()!=0x8b))
                    throw new DeskError("올바른 압축 백업이 아닙니다. 원본 SQL 파일을 사용하세요.");
                raw.Position=0;
                using var zip=extension==".zip"?new ZipArchive(raw,ZipArchiveMode.Read,true):null;
                using var gz=extension==".gz"?new GZipStream(raw,CompressionMode.Decompress,true):null;
                ZipArchiveEntry? sql=null;
                if(zip!=null){
                    if(zip.Entries.Count>2048)throw new DeskError("압축 파일 안의 항목이 너무 많습니다. SQL 백업 하나를 선택하세요.");
                    var candidates=zip.Entries.Where(e=>e.Name.EndsWith(".sql",StringComparison.OrdinalIgnoreCase)).ToArray();
                    if(candidates.Length!=1)throw new DeskError("ZIP 파일에 SQL 백업이 정확히 하나 있어야 합니다. 사용할 장부의 SQL을 따로 선택하세요.");
                    sql=candidates[0];
                    if(sql.Length>ArchiveLimit)throw new DeskError("압축을 푼 SQL이 512MB를 넘습니다.");
                }
                if(extension is not (".sql" or ".gz" or ".zip"))throw new DeskError("금강 SQL, SQL.GZ 또는 ZIP 백업을 선택하세요.");
                using var entry=sql?.Open();
                Stream input=entry??(Stream?)gz??raw;
                using var payload=entry!=null||gz!=null?new ArchivePayload(input,raw,sql):null;
                using var reader=new StreamReader(payload??input,encoding,true,32768,true);
                var columns=new Dictionary<string,string[]>();var tables=NewTables();var stats=new DumpStats(scope);
                foreach(var statement in Statements(reader,stats)){
                    if(stats.Complete)throw DumpStats.Mixed();
                    if(statement.StartsWith("USE",StringComparison.OrdinalIgnoreCase)){
                        var used=UseDb.Match(statement);
                        if(!used.Success)throw new DeskError("백업에 있는 장부 이름을 구분하지 못했습니다.");
                        stats.Owner(used.Groups["db"].Value);continue;
                    }
                    ParseStatement(statement,tables,columns,stats);
                }
                payload?.Verify();
                var notes=new List<string>();
                if(stats.HasHeader&&!stats.Complete)notes.Add("백업 완료 표시가 없습니다. 일부만 저장된 파일인지 원본과 대조하세요.");
                if(stats.When!=null)notes.Add($"SQL에 기록된 백업 완료 시각　{stats.When}");
                if(!tables["sindo1"].Any()&&!tables["sindo2"].Any())notes.Add("신도 원본이 없는 자료입니다. 신도와의 연결을 확인하세요.");
                if(SourceScope.Description(scope) is { } scopeNote)notes.Add(scopeNote);
                label=reader.CurrentEncoding.CodePage switch{1200 or 1201=>"UTF-16",12000 or 12001=>"UTF-32",65001=>"UTF-8",_=>label};
                var mapped=MapLegacy(tables,"SQL"+(zip!=null?" · ZIP":gz!=null?" · GZIP":"")+" · "+label,digest,notes);
                return mapped with {
                    DumpedAt=stats.When,Incomplete=stats.HasHeader&&!stats.Complete,DatabaseTag=stats.DatabaseTag,Coverage=stats.Inventory.Report(mapped,scope)
                };
            }
            try{return Read(new UTF8Encoding(false,true),"UTF-8");}
            catch(DecoderFallbackException){
                Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
                return Read(Encoding.GetEncoding(949,EncoderFallback.ExceptionFallback,DecoderFallback.ExceptionFallback),"CP949");
            }
        }catch(DeskError){throw;}
        catch(DecoderFallbackException){throw new DeskError("백업의 한글 인코딩을 확인할 수 없습니다. UTF-8 또는 CP949 파일을 선택하세요.");}
        catch(Exception ex) when(ex is InvalidDataException or ArgumentOutOfRangeException or NotSupportedException){throw new DeskError("압축 파일이 손상되었거나 잠겨 있습니다. 원본 SQL 파일을 사용하세요.");}
        catch(IOException){throw new DeskError("백업 파일을 끝까지 읽지 못했습니다. 복사본을 확인하세요.");}
    }

    static IEnumerable<string> Lines(TextReader reader)
    {
        char[] chars=new char[32768];var b=new StringBuilder();long total=0;bool afterCr=false;
        while(true){
            int count=reader.Read(chars,0,chars.Length);
            if(count==0)break;
            if((total+=count)>ArchiveLimit)throw new DeskError("압축을 푼 자료가 너무 큽니다. 장부를 나누어 주세요.");
            if(Array.IndexOf(chars,'\0',0,count)>=0)throw new DeskError("금강 SQL 텍스트 파일을 선택하세요.");
            if(Array.IndexOf(chars,'\ufffd',0,count)>=0)throw new DeskError("한글을 복원할 수 없는 문자가 있습니다. 원본 백업의 문자 인코딩을 확인하세요.");
            int offset=0;
            while(offset<count){
                if(afterCr){
                    afterCr=false;
                    if(chars[offset]=='\n'&&++offset==count)break;
                }
                int split=chars.AsSpan(offset,count-offset).IndexOfAny('\n','\r');
                int end=split<0?count:offset+split;
                if(b.Length+end-offset>LineLimit)throw new DeskError("한 줄이 32MB를 넘습니다. SQL 백업을 작은 단위로 나누세요.");
                b.Append(chars,offset,end-offset);
                if(split>=0){afterCr=chars[end]=='\r';yield return b.ToString();b.Clear();}
                offset=end+1;
            }
        }
        if(b.Length>0)yield return b.ToString();
    }
    // Recognize complete statements outside quotes. Ignore comments, triggers, routines,
    // database administration commands and tables outside the business allowlist.
    static IEnumerable<string> Statements(TextReader reader,DumpStats stats)
    {
        var part=new StringBuilder();char quoted='\0';bool block=false,custom=false,discard=false;
        foreach(var line in Lines(reader)){
            if(quoted=='\0'&&!block&&part.Length==0&&!discard){
                var left=line.TrimStart();
                if(left.StartsWith("DELIMITER ",StringComparison.OrdinalIgnoreCase)||left.StartsWith("DELIMITER\t",StringComparison.OrdinalIgnoreCase)){
                    custom=left[9..].Trim()!=";";continue;
                }
                if(custom)continue;
                if(left.StartsWith("-- ")){
                    stats.Comment(left);
                    continue;
                }
            }
            for(int i=0;i<line.Length;i++){
                char c=line[i],next=i+1<line.Length?line[i+1]:'\0';
                if(block){
                    if(c=='*'&&next=='/'){block=false;i++;}
                    continue;
                }
                if(quoted!='\0'){
                    if(!discard)part.Append(c);
                    if(c=='\\'&&next!='\0'||c==quoted&&next==quoted){if(!discard)part.Append(next);i++;}
                    else if(c==quoted)quoted='\0';
                    continue;
                }
                if(c=='#'||c=='-'&&next=='-'&&(i+2>=line.Length||char.IsWhiteSpace(line[i+2])))break;
                if(c=='/'&&next=='*'){if(part.Length>0)part.Append(' ');block=true;i++;continue;}
                if(part.Length==0&&char.IsWhiteSpace(c))continue;
                if(c is '\'' or '"' or '\x60')quoted=c;
                if(c==';'){
                    if(!discard&&part.Length!=0){
                        part.Append(';');var value=part.ToString();
                        if(stats.Relevant(value))yield return value;
                    }
                    part.Clear();discard=false;continue;
                }
                if(discard)continue;
                part.Append(c);
                if(part.Length==1024&&!stats.Relevant(part.ToString())){discard=true;part.Clear();}
            }
            if(part.Length>LineLimit)throw new DeskError("한 SQL 구문이 32MB를 넘습니다. 작은 단위의 백업을 사용하세요.");
            if(part.Length>0)part.Append('\n');
        }
        if(quoted!='\0'||block||custom||discard||part.Length!=0)
            throw new DeskError("SQL 백업이 중간에 끊겼습니다. 끝까지 저장된 백업 파일을 사용하세요.");
    }
}
