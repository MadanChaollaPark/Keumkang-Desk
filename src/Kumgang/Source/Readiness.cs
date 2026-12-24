using System.Text.Json;

namespace KeumkangDesk;

// A connectivity check selects schema metadata only. No source records are copied.
internal sealed record Readiness(bool Ready,string Message,string[] Tables,bool Consistent,string At)
{
    public string[] Unavailable {get;init;}=[];
    public string[] Incompatible {get;init;}=[];
    public string? Connection {get;init;}
    public LiveOffer? Offer {get;init;}
    public bool Large {get;init;}
    internal (string Site,string Login,bool Legacy)? InstalledMatch {get;init;}
    internal static async Task<Readiness> Check(SourceInput input,SourceLocator locator,CancellationToken ct,BridgeInfo? prior=null)
    {
        SourceInput? target=null;
        try{
            target=input.Resolve(locator);
            if(prior!=null&&((!prior.Site.StartsWith("FILE",StringComparison.Ordinal)&&prior.Site!=target.Site())||
                (prior.DatabaseTag!=null&&prior.DatabaseTag!=Import.DatabaseIdentity(target.Database))))
                throw new DeskError("연결한 원본과 다른 장부입니다. 설정과 장부 코드를 확인하세요. 서버에 접속하지 않았습니다.",409);
            var source=await MySqlSource.Read(target,ct,schemaOnly:true);
            bool ready=source.Incompatible.Length==0;
            string caption=!ready?"연결했지만 필요한 열이 다른 표가 있습니다. 읽을 범위와 백업 버전을 확인하세요.":
                source.Consistent?"읽기 전용 연결을 확인했습니다.":"연결했습니다. 금강의 입력을 잠시 멈추고 건수를 대조하세요.";
            return new(ready,caption,source.Plan.Counts.Keys.ToArray(),source.Consistent,source.At){
                InstalledMatch=ready&&target.EligibleInstalled?(target.Site(),target.LoginTag(),false):null,
                Large=source.Large,
                Connection=source.LegacyTransport?"legacy":target.LocalPlain?"loopback":string.IsNullOrEmpty(target.Pin)?"tls":"pin",
                Unavailable=source.Unavailable,Incompatible=source.Incompatible
            };
        }catch(DeskError error){
            return new(false,error.Message,[],false,Util.Stamp()){
                InstalledMatch=error.NoTls&&target?.EligibleInstalled==true&&!target.AllowInstalledLegacy&&string.IsNullOrEmpty(target.Pin)?(target.Site(),target.LoginTag(),true):null
            };
        }
    }
    internal static async Task<int> Report(SourceLocator locator,string? file,bool legacy)
    {
        try{
            if(file!=null&&(File.Exists(file)||!Path.GetExtension(file).Equals(".json",StringComparison.OrdinalIgnoreCase)))return 2;
            var result=await Check(new SourceInput{Installed=true,AllowInstalledLegacy=legacy},locator,CancellationToken.None);
            if(result.Connection=="legacy")result=result with {Message="기존 금강 방식 · 암호화되지 않은 연결입니다. "+result.Message};
            if(file==null)System.Windows.Forms.MessageBox.Show(result.Message,"해주 · 금강 연결 점검");
            else{
                using var stream=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None);
                JsonSerializer.Serialize(stream,result,Util.Json);
            }
            return result.Ready?0:3;
        }catch{return 1;}
    }
}
