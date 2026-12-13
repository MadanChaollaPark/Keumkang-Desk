using System.Diagnostics;
using System.Globalization;

namespace KeumkangDesk;

internal sealed record ScreenCommand(string Op,int Minutes=0);

// One local browser session per Windows profile, independent of LAN credentials.
// Polling for shared data does not count as a desk operator being present.
internal sealed class LocalSession
{
    readonly object gate=new();
    readonly string path;
    string token=Util.Secret();
    int timeout;
    long touched=Stopwatch.GetTimestamp();
    public LocalSession(string folder)
    {
        path=Path.Combine(folder,"idle-minutes.txt");
        if(File.Exists(path)&&int.TryParse(File.ReadAllText(path),out var n)&&Valid(n))timeout=n;
    }
    static bool Valid(int n)=>n is 0 or 5 or 10 or 15 or 30 or 60;
    double Left()=>timeout*60-Stopwatch.GetElapsedTime(touched).TotalSeconds;
    long generation;
    public long Generation {get{lock(gate){Expire();return generation;}}}
    void Renew(){token=Util.Secret();touched=Stopwatch.GetTimestamp();generation++;}
    void Expire(){if(timeout>0&&Left()<=0)Renew();}
    public string Open()
    {
        lock(gate){
            Expire();touched=Stopwatch.GetTimestamp();return token;
        }
    }
    public int Minutes {get{lock(gate)return timeout;}}
    public void Check(string header)
    {
        lock(gate){
            Expire();
            if(!Util.Eq("Bearer "+token,header))throw new DeskError("이 창의 연결이 만료되었습니다. 해주 아이콘을 다시 열어 주세요.",401);
        }
    }
    public object Handle(string header,ScreenCommand command)
    {
        lock(gate){
            Check(header);
            switch(command.Op){
                case "end":Renew();return new {ended=true};
                case "status":break;
                case "set":
                    if(!Valid(command.Minutes))throw new DeskError("자동 로그아웃 시간을 확인해 주세요.");
                    var next=path+"."+Util.Id();
                    File.WriteAllText(next,command.Minutes.ToString(CultureInfo.InvariantCulture));
                    File.Move(next,path,true);timeout=command.Minutes;touched=Stopwatch.GetTimestamp();break;
                case "active":touched=Stopwatch.GetTimestamp();break;
                default:throw new DeskError("화면 설정 요청을 확인해 주세요.");
            }
            return new {minutes=timeout,left=timeout==0?0:Math.Max(0,(int)Math.Ceiling(Left()))};
        }
    }
}
