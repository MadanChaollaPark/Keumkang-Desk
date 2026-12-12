using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace KeumkangDesk;

internal sealed partial class Sharing
{
    readonly Dictionary<string,string> seen=new();
    static string DeskName(string? value,int size)
    {
        var name=Util.Clean(value,size);
        if(name==null||name=="주 PC"||!Regex.IsMatch(name,@"^[\p{L}\p{N} ._()\-]+$",RegexOptions.CultureInvariant))
            throw new DeskError("주 PC와 구분되는 창구 이름을 적어 주세요. 한글, 영문과 숫자를 사용할 수 있습니다.");
        return name;
    }
    static void ValidateAccess(NetAction a)
    {
        if(a.ViewOnly&&a.CounterOnly||a.MaskContacts&&!a.CounterOnly)
            throw new DeskError("창구 권한을 다시 선택하세요. 연락처 가림은 간편 접수 입력 창구에만 설정할 수 있습니다.");
    }
    public byte[] CreateBatch(NetAction a,string? sourceCode)
    {
        lock(gate){
            if(host==null||IsClient)throw new DeskError("주 PC에서 공유를 켠 후에 초대하세요.",403);
            if(a.Start is <1 or >999||a.Count is <1 or >49||a.Start+a.Count>1000||a.Minutes is not (15 or 60 or 120))
                throw new DeskError("창구 시작 번호, 초대 수와 사용 시간을 확인하세요.");
            ValidateAccess(a);
            var prefix=DeskName(a.Name,24);
            var names=Enumerable.Range(a.Start,a.Count).Select(i=>prefix+" "+i.ToString("D2")).ToArray();
            if(config.Peers.Any(x=>names.Contains(x.Name)))throw new DeskError("등록된 이름과 겹칩니다. 다른 시작 번호를 선택하세요.",409);
            var old=invites.Where(x=>x.Value.Expires<=DateTime.UtcNow||names.Contains(x.Value.Name)).Select(x=>x.Key).ToArray();
            if(config.Peers.Length+invites.Count-old.Length+names.Length>50)throw new DeskError("사용하지 않는 초대를 취소해 주세요.");
            var prepared=new Dictionary<string,Invite>();
            var expiry=DateTime.UtcNow.AddMinutes(a.Minutes);
            using var data=new MemoryStream();
            using(var zip=new ZipArchive(data,ZipArchiveMode.Create,true,Encoding.UTF8)){
                for(int i=0;i<names.Length;i++){
                    string secret=Util.Secret();
                    prepared.Add(Util.Dig(secret),new Invite(names[i],expiry,a.ViewOnly,a.CounterOnly,a.MaskContacts));
                    var ticket=new Ticket(config.Address!,fingerprint!,secret,names[i],sourceCode,a.ViewOnly,a.CounterOnly,ReleaseInfo.Version,a.MaskContacts);
                    using var str=zip.CreateEntry($"Haeju-{a.Start+i:D2}.kdesk",CompressionLevel.NoCompression).Open();
                    JsonSerializer.Serialize(str,ticket,Util.Json);
                }
                using var guide=new StreamWriter(zip.CreateEntry("Readme.txt").Open(),new UTF8Encoding(true));
                guide.WriteLine("해주 종무실 · 창구 초대");
                guide.WriteLine($"등록 기한　{expiry.AddHours(9):yyyy-MM-dd HH:mm:ss} (한국 시간)");
                guide.WriteLine($"창구　{names[0]} ~ {names[^1]} / {(a.ViewOnly?"조회 전용":a.MaskContacts?"간편 접수 입력 · 연락처 가림":a.CounterOnly?"간편 접수 입력":"조회 및 입력")}");
                if(sourceCode!=null)guide.WriteLine($"금강 장부 코드　{sourceCode}");
                guide.WriteLine("압축 파일은 주 PC에서만 여세요. 각 PC에 해당 번호의 .kdesk 파일 하나만 전달합니다.");
                guide.WriteLine("해주 실행 → PC 연결 → 초대 파일 열기 → 해당 창구 파일 선택 → 연결");
                guide.WriteLine("창구 이름과 장부를 확인하세요. 연결 뒤 초대 파일은 폐기합니다. 파일을 인터넷에 올리지 마세요.");
            }
            foreach(var k in old)invites.Remove(k);
            foreach(var item in prepared)invites.Add(item.Key,item.Value);
            return data.ToArray();
        }
    }
}
