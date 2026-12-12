using System.Diagnostics;

namespace KeumkangDesk;

// Only an explicit Windows folder selection grants access. The browser cannot
// send paths. Headless tests can see one isolated fixture directory only.
internal sealed class FolderPicker(string? fixtureFolder)
{
    sealed record Choice(Candidate Info,string FileName,DateTime Modified);
    readonly object gate=new();
    Choice[] matches=[];
    DateTime expires;
    int busy;
    internal static Task<string?> Choose(string title="금강 백업을 복사한 폴더나 외장 드라이브를 선택해 주세요.",bool create=false)
    {
        var result=new TaskCompletionSource<string?>(TaskCreationOptions.RunContinuationsAsynchronously);
        var thread=new Thread(()=>{
            try{
                using var dialog=new FolderBrowserDialog{
                    Description=title,
                    UseDescriptionForTitle=true,ShowNewFolderButton=create,AddToRecent=false
                };
                using var owner=new Form{ShowInTaskbar=false,Opacity=0,TopMost=true,StartPosition=FormStartPosition.CenterScreen};
                owner.Show();
                result.TrySetResult(dialog.ShowDialog(owner)==DialogResult.OK?dialog.SelectedPath:null);
            }catch{result.TrySetException(new DeskError("폴더 선택 창을 열 수 없습니다. Windows 권한과 폴더를 확인하세요."));}
        }){IsBackground=true};
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return result.Task;
    }
    internal static bool PlainLocal(string folder){
        if(!Path.IsPathFullyQualified(folder)||folder.Length<3||folder[1]!=':'||!char.IsAsciiLetter(folder[0]))return false;
        if(new DriveInfo(folder[..3]).DriveType is not (DriveType.Fixed or DriveType.Removable))return false;
        for(DirectoryInfo? d=new(folder);d!=null;d=d.Parent)
            if(!d.Exists||d.Attributes.HasFlag(FileAttributes.ReparsePoint))return false;
        return true;
    }
    static string Id(FileInfo file)=>Util.Dig(file.FullName+"|"+file.Length+"|"+file.LastWriteTimeUtc.Ticks);
    public async Task<object> Find(CancellationToken cancel)
    {
        if(Interlocked.Exchange(ref busy,1)!=0)throw new DeskError("폴더 선택 창이 이미 열려 있습니다.",409);
        try{
            lock(gate)matches=[];
            string? folder=fixtureFolder==null?await Choose():Path.Combine(fixtureFolder,"selected");
            cancel.ThrowIfCancellationRequested();
            if(folder==null||fixtureFolder!=null&&!Directory.Exists(folder))return new {cancelled=true};
            if(!PlainLocal(folder))throw new DeskError("이 PC 또는 외장 드라이브의 실제 폴더를 선택하세요. 네트워크나 연결 폴더는 먼저 로컬에 복사하세요.");
            var start=Stopwatch.StartNew();
            var options=new EnumerationOptions{IgnoreInaccessible=false,AttributesToSkip=FileAttributes.ReparsePoint|FileAttributes.System|FileAttributes.Hidden};
            var queue=new Queue<(DirectoryInfo Dir,int Depth)>();
            queue.Enqueue((new DirectoryInfo(folder),0));
            var found=new List<Choice>();
            int seen=0;
            bool partial=false;
            while(queue.TryDequeue(out var item)){
                cancel.ThrowIfCancellationRequested();
                if(seen>=50000||start.Elapsed.TotalSeconds>12){partial=true;break;}
                try{
                    if(item.Dir.Attributes.HasFlag(FileAttributes.ReparsePoint))continue;
                    foreach(var entry in item.Dir.EnumerateFileSystemInfos("*",options)){
                        if(++seen>=50000||start.Elapsed.TotalSeconds>12){partial=true;break;}
                        if(entry is DirectoryInfo child){
                            if(item.Depth<10)queue.Enqueue((child,item.Depth+1));
                            else partial=true;
                            continue;
                        }
                        if(entry is not FileInfo file||file.Length==0||
                            !file.Name.StartsWith("backup_",StringComparison.OrdinalIgnoreCase)||
                            !new[]{".sql",".sql.gz",".zip"}.Any(s=>file.Name.EndsWith(s,StringComparison.OrdinalIgnoreCase)))continue;
                        var relative=Path.GetRelativePath(folder,file.FullName);
                        if(relative.Length>95)relative="…"+relative[^94..];
                        var info=new Candidate(Id(file),relative,file.LastWriteTimeUtc.AddHours(9).ToString("yyyy-MM-dd HH:mm:ss"),file.Length);
                        found.Add(new(info,file.FullName,file.LastWriteTimeUtc));
                    }
                }catch(IOException){partial=true;}catch(UnauthorizedAccessException){partial=true;}
            }
            var list=found.OrderByDescending(x=>x.Modified).ThenBy(x=>x.Info.Location).Take(30).ToArray();
            lock(gate){matches=list;expires=DateTime.UtcNow.AddMinutes(10);}
            return new {cancelled=false,partial,count=found.Count,files=list.Select(x=>x.Info)};
        }catch(Exception e) when(e is IOException or UnauthorizedAccessException or ArgumentException){
            throw new DeskError("선택한 폴더를 열 수 없습니다. 외장 드라이브를 다시 확인하세요.");
        }finally{Volatile.Write(ref busy,0);}
    }
    public FileInfo? GetFile(string id)
    {
        Choice? found;
        lock(gate){
            if(DateTime.UtcNow>expires)matches=[];
            found=matches.FirstOrDefault(x=>x.Info.Id==id);
        }
        if(found==null)return null;
        var file=new FileInfo(found.FileName);
        if(!PlainLocal(file.DirectoryName!)||!file.Exists||file.Attributes.HasFlag(FileAttributes.ReparsePoint)||Id(file)!=id)return null;
        return file;
    }
}
