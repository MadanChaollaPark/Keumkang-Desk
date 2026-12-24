using System.Globalization;
using System.Runtime.InteropServices;

namespace KeumkangDesk;

internal sealed record ShiftCommand(int? Hours);
internal sealed record ShiftStatus(int Hours,string? Until=null);

// A single opt-in request belongs to one worker thread. When that thread exits,
// Windows also releases its request. No power scheme, display or lock settings
// are changed. Headless integration tests never call the Windows power API.
internal sealed class SharingShift(bool simulation) : IDisposable
{
    const uint Continuous=0x80000000, SystemRequired=0x00000001;
    [DllImport("kernel32.dll")]
    static extern uint SetThreadExecutionState(uint requested);
    readonly object gate=new();
    Thread? worker;
    ManualResetEventSlim? stop;
    ShiftStatus state=new(0);
    bool disposed;
    public ShiftStatus Status()
    {
        lock(gate){
            if(worker!=null&&!worker.IsAlive)Release();
            return state;
        }
    }
    void Release()
    {
        stop?.Set();
        worker?.Join();
        stop?.Dispose();
        stop=null;worker=null;state=new(0);
    }
    public ShiftStatus Change(int? hours)
    {
        if(hours is not (0 or 2 or 4 or 8 or 12))throw new DeskError("공유를 유지할 시간을 고르세요.");
        lock(gate){
            if(disposed)throw new DeskError("종무실을 종료하고 있습니다.",409);
            Release();
            if(hours==0)return state;
            var duration=TimeSpan.FromHours(hours.Value);
            var signal=stop=new ManualResetEventSlim();
            var started=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            worker=new Thread(()=>{
                bool acquired=false;
                try{
                    acquired=simulation||SetThreadExecutionState(Continuous|SystemRequired)!=0;
                    started.TrySetResult(acquired);
                    if(acquired)signal.Wait(duration);
                }catch{started.TrySetResult(false);}
                finally{
                    if(acquired&&!simulation)try{SetThreadExecutionState(Continuous);}catch{}
                }
            }){IsBackground=true,Name="Haeju shared office shift"};
            try{worker.Start();}
            catch{worker=null;Release();throw new DeskError("자동 절전 방지를 시작할 수 없습니다.");}
            if(!started.Task.GetAwaiter().GetResult()){
                Release();
                throw new DeskError("Windows에서 자동 절전 방지 요청을 받지 못했습니다. 주 PC의 전원 설정을 확인하세요.");
            }
            return state=new(hours.Value,Util.Now.Add(duration).ToString("yyyy-MM-dd HH:mm",CultureInfo.InvariantCulture));
        }
    }
    public void Dispose(){lock(gate){disposed=true;Release();}}
}
