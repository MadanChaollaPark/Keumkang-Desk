using System.Globalization;
using System.Text;

namespace KeumkangDesk;

// Only the known installation is eligible. The web client cannot supply a file path.
internal sealed class SourceLocator(string? fixtureFolder)
{
    readonly string path=fixtureFolder is null?
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),"금강장사3.0","db.ini"):
        Path.Combine(fixtureFolder,"fixture.ini");
    readonly string redirected=fixtureFolder is null?
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"VirtualStore","Program Files (x86)","금강장사3.0","db.ini"):
        Path.Combine(fixtureFolder,"fixture-alt.ini");
    public bool Installed=>File.Exists(path);
    public bool Alternative=>File.Exists(redirected);
    internal static bool LocalOnly(string server)
    {
        string host=server.Trim().TrimEnd('.').Trim('[',']');
        if(host.Equals("localhost",StringComparison.OrdinalIgnoreCase)||host.EndsWith(".localhost",StringComparison.OrdinalIgnoreCase)||
            host.Equals(Environment.MachineName,StringComparison.OrdinalIgnoreCase))return true;
        if(!System.Net.IPAddress.TryParse(host,out var ip))return false;
        if(ip.IsIPv4MappedToIPv6)ip=ip.MapToIPv4();
        return System.Net.IPAddress.IsLoopback(ip)||ip.Equals(System.Net.IPAddress.Any)||ip.Equals(System.Net.IPAddress.IPv6Any);
    }
    internal static string SourceId(string server,uint port,string database)
    {
        return Util.Dig("haeju-source-v1\n"+server.Trim().TrimEnd('.').ToLowerInvariant()+"\n"+
            port.ToString(CultureInfo.InvariantCulture)+"\n"+database.Trim().Normalize());
    }
    public static string ShortCode(string id)=>id[..4]+"-"+id[4..8]+"-"+id[8..12];
    internal string? LocalCode()
    {
        if(!Installed||Alternative)return null;
        try{
            var address=ReadAddress();
            return LocalOnly(address.Server)?null:ShortCode(SourceId(address.Server,address.Port,address.Database));
        }catch(DeskError){return null;}
    }
    public object Compare()
    {
        var address=ReadAddress();
        return new {code=ShortCode(SourceId(address.Server,address.Port,address.Database)),local=LocalOnly(address.Server),alternative=Alternative};
    }
    public (string Server,uint Port,string Database) ReadAddress()
    {
        var values=Read("SERVER","PORT","DB");
        if(!uint.TryParse(values.GetValueOrDefault("PORT","3306"),out var port)||port is 0 or >65535 ||
            !values.TryGetValue("SERVER",out var server)||!values.TryGetValue("DB",out var database)||
            string.IsNullOrWhiteSpace(server)||string.IsNullOrWhiteSpace(database))
            throw new DeskError("금강 연결 정보가 비어 있거나 읽을 수 없습니다. 금강에서 만든 SQL 백업을 선택해 주세요.");
        return (server,port,database);
    }
    // Only called after the local operator chooses the installed source.
    internal SourceInput Connection()
    {
        var d=Read("SERVER","PORT","DB","UID","PWD");
        if(!uint.TryParse(d.GetValueOrDefault("PORT","3306"),out var port))throw new DeskError("금강 포트 번호를 확인해 주세요.");
        return new SourceInput{Server=d.GetValueOrDefault("SERVER",""),Port=port,Database=d.GetValueOrDefault("DB",""),
            User=d.GetValueOrDefault("UID",""),Password=d.GetValueOrDefault("PWD","")};
    }
    // A legacy connection is never an arbitrary address or a redirected installation.
    // Require the complete, unambiguous DB section used by the installed application.
    internal bool MatchesInstallation(SourceInput target)
    {
        if(Alternative||!System.Net.IPAddress.TryParse(target.Server,out var ip)||
           ip.AddressFamily!=System.Net.Sockets.AddressFamily.InterNetwork||ip.ToString()!=target.Server||
           ip.Equals(System.Net.IPAddress.Any)||ip.GetAddressBytes()[0]>=224)return false;
        try{
            var db=ReadSection("DB","SERVER","PORT","DB","UID","PWD");
            return db.Count==5&&db["SERVER"]==target.Server&&db["DB"]==target.Database&&
                db["UID"]==target.User&&db["PWD"]==target.Password&&
                db["PORT"]==target.Port.ToString(CultureInfo.InvariantCulture);
        }catch(DeskError){return false;}
    }
    // Only a hint about where an operator may find the standard external
    // backup menu. Never grant access, change a setting or invoke a backup.
    internal bool? ExternalBackup()
    {
        if(!Installed||Alternative)return null;
        try{
            var role=ReadSection("DB","MAINCOM").GetValueOrDefault("MAINCOM")?.Trim('"','\'');
            return string.IsNullOrWhiteSpace(role)?null:role is "main" or "aws";
        }catch(DeskError){return null;}
    }
    private Dictionary<string,string> Read(params string[] keys)=>ReadSection(null,keys);
    private Dictionary<string,string> ReadSection(string? section,params string[] keys)
    {
        try{
            var f=new FileInfo(path);
            if(!f.Exists || f.Length>65536 || f.Attributes.HasFlag(FileAttributes.ReparsePoint))
                throw new DeskError("이 PC의 표준 설치 폴더에 금강 설정이 없습니다. 주 PC에서 백업 파일을 사용할 수 있습니다.");
            var bytes=File.ReadAllBytes(path);
            string ini;
            if(bytes.Length>1 && bytes[0]==255 && bytes[1]==254)ini=Encoding.Unicode.GetString(bytes);
            else try{ini=new UTF8Encoding(false,true).GetString(bytes);}
            catch(DecoderFallbackException){
                Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
                ini=Encoding.GetEncoding(949,EncoderFallback.ExceptionFallback,DecoderFallback.ExceptionFallback).GetString(bytes);
            }
            var result=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
            bool inSection=section==null;
            foreach(var line in ini.TrimStart('\ufeff').Split('\n')){
                if(section!=null){
                    var part=line.Trim();
                    if(part.StartsWith('[')){
                        inSection=part.Equals("["+section+"]",StringComparison.OrdinalIgnoreCase);
                        continue;
                    }
                    if(!inSection)continue;
                }
                int equal=line.IndexOf('=');
                if(equal<=0)continue;
                var k=line[..equal].Trim();
                if(!keys.Contains(k,StringComparer.OrdinalIgnoreCase))continue;
                if(!result.TryAdd(k,line[(equal+1)..].Trim()))
                    throw new DeskError("연결 대상이 여러 개라서 자동 선택하지 않았습니다.");
            }
            return result;
        }catch(DeskError){throw;}
        catch{throw new DeskError("금강 설정을 읽지 못했습니다. 파일과 폴더 권한을 확인해 주세요.");}
    }
}
