using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Security.Cryptography;

namespace KeumkangDesk;

internal sealed record ShortcutCommand(string Mode,bool Confirm=false);

// Explicit per-user installation only. No registry entries, startup tasks or
// arbitrary targets. Only the running Haeju binary is copied, never its folder.
internal sealed partial class Books
{
    readonly object shortcuts=new();
    public object Shortcut(ShortcutCommand request)
    {
        if(!request.Confirm||request.Mode is not ("home" or "counter"))throw new DeskError("바로가기를 만들 화면을 선택하세요.");
        lock(shortcuts){
            try{
                var root=quiet?Path.Combine(primary,"shortcut-test"):Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"KeumkangDesk");
                var desktop=quiet?Path.Combine(root,"Desktop"):Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                if(!quiet&&!Path.GetFullPath(Path.Combine(root,"office")).Equals(primary,StringComparison.OrdinalIgnoreCase))
                    throw new DeskError("별도 경로로 실행한 경우 원래 실행 파일을 사용하세요.");
                if(quiet)Directory.CreateDirectory(desktop);
                if(string.IsNullOrEmpty(desktop)||!FolderPicker.PlainLocal(desktop)||!FolderPicker.PlainLocal(root))
                    throw new DeskError("이 PC의 바탕화면 폴더를 확인할 수 없습니다. Haeju.exe를 직접 실행하세요.");
                string mode=request.Mode,extra=Current.Id==Default?"":" · "+Current.Name+"-"+Current.Id[..5];
                string label=(mode=="home"?"해주 종무실":"해주 간편 창구")+extra;
                string args=((mode=="counter"?"--counter":"")+(Current.Id==Default?"":" --book "+Current.Id)).Trim();
                string file=Path.Combine(desktop,label+".lnk"),appRoot=Path.Combine(root,"apps");
                Directory.CreateDirectory(appRoot);
                if(!FolderPicker.PlainLocal(appRoot))throw new IOException();
                string marker=Path.Combine(appRoot,"link-"+Current.Id+"-"+mode+".sha256");
                bool replacing=File.Exists(file);
                if(replacing){
                    var mark=new FileInfo(marker);
                    if(new FileInfo(file) is not {Length:<1048576} link||link.Attributes.HasFlag(FileAttributes.ReparsePoint)||
                       !mark.Exists||mark.Attributes.HasFlag(FileAttributes.ReparsePoint)||mark.Length!=64||
                       !Util.Eq(Digest(file),File.ReadAllText(marker)))throw new DeskError("같은 이름의 다른 바로가기가 있습니다. 기존 이름을 먼저 바꾸세요.",409);
                }
                var target=LocalBinary(appRoot);
                string staged=Path.Combine(desktop,".Haeju-"+Util.Id()+".lnk");
                string pending=marker+"."+Util.Id()+".tmp";
                try{
                    WriteLink(staged,target,args);
                    string digest=Digest(staged);
                    File.WriteAllText(pending,digest);
                    File.Move(staged,file,replacing);
                    File.Move(pending,marker,true);
                }finally{
                    if(File.Exists(staged))File.Delete(staged);
                    if(File.Exists(pending))File.Delete(pending);
                }
                return new {label,mode};
            }catch(DeskError){throw;}
            catch{throw new DeskError("바로가기를 만들 수 없습니다. 저장 공간과 바탕화면 폴더를 확인하거나 Haeju.exe를 직접 여세요.");}
        }
    }
    static string Digest(string path){
        using var file=File.OpenRead(path);
        return Convert.ToHexString(SHA256.HashData(file));
    }
    string LocalBinary(string root)
    {
        string running=Environment.ProcessPath??throw new IOException();
        if(!Path.GetFileName(running).Equals("Haeju.exe",StringComparison.OrdinalIgnoreCase))
            throw new DeskError("배포용 파일 이름을 Haeju.exe로 유지하세요.");
        // A development host depends on adjacent DLLs. Exercise the link in
        // its isolated folder, but never install such a host on a user desktop.
        if(File.Exists(Path.ChangeExtension(running,".dll"))){
            if(quiet)return running;
            throw new DeskError("단일 배포 파일 Haeju.exe로 실행해 주세요.");
        }
        var hash=Digest(running);
        var dest=Path.Combine(root,hash[..20]);
        Directory.CreateDirectory(dest);
        if(!FolderPicker.PlainLocal(dest))throw new IOException();
        string file=Path.Combine(dest,"Haeju.exe");
        if(!File.Exists(file)){
            string temp=Path.Combine(dest,Util.Id()+".tmp");
            try{
                File.Copy(running,temp,false);
                if(!Util.Eq(hash,Digest(temp)))throw new IOException();
                File.Move(temp,file,false);
            }finally{if(File.Exists(temp))File.Delete(temp);}
        }
        if(File.GetAttributes(file).HasFlag(FileAttributes.ReparsePoint)||!Util.Eq(hash,Digest(file)))throw new IOException();
        return file;
    }
    static void WriteLink(string file,string target,string args){
        Exception? problem=null;
        var sta=new Thread(()=>{
            object? obj=null;
            try{
                obj=Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046"),true)!)!;
                var item=(IShellLinkW)obj;
                item.SetPath(target);
                item.SetWorkingDirectory(Path.GetDirectoryName(target)!);
                item.SetArguments(args);
                item.SetDescription("해주 종무실 · 이 Windows 계정의 해주 장부 열기");
                item.SetIconLocation(target,0);
                ((IPersistFile)obj).Save(file,true);
            }catch(Exception ex){problem=ex;}
            finally{if(obj!=null&&Marshal.IsComObject(obj))Marshal.FinalReleaseComObject(obj);}
        }){IsBackground=true};
        sta.SetApartmentState(ApartmentState.STA);sta.Start();sta.Join();
        if(problem!=null)throw new IOException("Shortcut creation failed",problem);
    }
    // Shell32 IShellLinkW vtable. Unused methods reserve their native slots.
    [ComImport,Guid("000214F9-0000-0000-C000-000000000046"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellLinkW
    {
        void GetPath(); void GetIDList(); void SetIDList(); void GetDescription();
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string text);
        void GetWorkingDirectory();
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string path);
        void GetArguments();
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string args);
        void GetHotKey(); void SetHotKey(); void GetShowCmd(); void SetShowCmd(); void GetIconLocation();
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path,int index);
        void SetRelativePath(); void Resolve();
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string path);
    }
}
