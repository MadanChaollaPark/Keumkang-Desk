using System.Text;

namespace KeumkangDesk;

internal sealed record Candidate(string Id,string Location,string At,long Bytes);
internal sealed record PickBackup(string Id,string Scope="all",bool FromFolder=false,bool Installed=false,string? Compared=null,bool Confirm=false);

// The usual search checks known locations only. Other folders require a native selection.
internal sealed class BackupPicker(string? fixtureFolder)
{
    public FolderPicker External {get;}=new(fixtureFolder);
    IEnumerable<(string Folder,string Label)> Locations()
    {
        if(fixtureFolder!=null){yield return(Path.Combine(fixtureFolder,"backup"),"연습용 백업 폴더");yield break;}
        var app=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),"금강장사3.0");
        var redirected=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"VirtualStore","Program Files (x86)","금강장사3.0");
        foreach(var dir in new[]{app,redirected}){
            var configured=Configured(dir);
            if(configured!=null)yield return(configured,"금강 지정 폴더");
            yield return(Path.Combine(dir,"backup"),"금강 백업 폴더");
            yield return(dir,"금강 설치 폴더");
        }
    }
    static string? Configured(string dir)
    {
        try{
            var f=new FileInfo(Path.Combine(dir,"path.ini"));
            if(!f.Exists||f.Length>65536||f.Attributes.HasFlag(FileAttributes.ReparsePoint))return null;
            var bytes=File.ReadAllBytes(f.FullName);string data;
            if(bytes.Length>1&&bytes[0]==255&&bytes[1]==254)data=Encoding.Unicode.GetString(bytes);
            else try{data=new UTF8Encoding(false,true).GetString(bytes);}
            catch(DecoderFallbackException){
                Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
                data=Encoding.GetEncoding(949).GetString(bytes);
            }
            foreach(var line in data.Split('\n')){
                var fields=line.Split('=',2);
                if(fields.Length!=2||!fields[0].Trim().Equals("BACKUP_PATH",StringComparison.OrdinalIgnoreCase))continue;
                string path=fields[1].Trim().Trim('"');
                if(!Path.IsPathFullyQualified(path)||path.Length<3||path[1]!=':'||!char.IsAsciiLetter(path[0]))return null;
                if(new DriveInfo(path[..3]).DriveType is not (DriveType.Fixed or DriveType.Removable))return null;
                return Path.GetFullPath(path);
            }
        }catch{}
        return null;
    }
    List<(Candidate Info,FileInfo File)> Files()
    {
        var allowed=new List<(Candidate Info,FileInfo File)>();
        var visited=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach(var (folder,place) in Locations()){
            try{
                var dir=new DirectoryInfo(folder);
                if(!visited.Add(dir.FullName)||!FolderPicker.PlainLocal(dir.FullName))continue;
                foreach(var file in dir.EnumerateFiles("backup_*",SearchOption.TopDirectoryOnly)){
                    if(file.Attributes.HasFlag(FileAttributes.ReparsePoint)||file.Length==0||
                        !new[]{".sql",".sql.gz",".zip"}.Any(s=>file.Name.EndsWith(s,StringComparison.OrdinalIgnoreCase)))continue;
                    string id=Util.Dig(file.FullName+"|"+file.Length+"|"+file.LastWriteTimeUtc.Ticks);
                    allowed.Add((new(id,place,file.LastWriteTimeUtc.AddHours(9).ToString("yyyy-MM-dd HH:mm:ss"),file.Length),file));
                }
            }catch(IOException){}catch(UnauthorizedAccessException){}
        }
        return allowed.OrderByDescending(x=>x.Info.At).Take(30).ToList();
    }
    public Candidate[] List()=>Files().Select(x=>x.Info).ToArray();
    public ImportPlan Open(PickBackup choice)
    {
        try{
            var file=choice.FromFolder?External.GetFile(choice.Id):Files().FirstOrDefault(x=>x.Info.Id==choice.Id).File;
            if(file==null)throw new DeskError("선택한 백업이 변경되었거나 더 이상 열 수 없습니다. 목록을 새로 고치세요.",409);
            using var input=file.Open(FileMode.Open,FileAccess.Read,FileShare.Read);
            return Import.ReadBackup(input,file.Name,choice.Scope);
        }catch(Exception e) when(e is IOException or UnauthorizedAccessException){throw new DeskError("백업 파일을 읽을 수 없습니다. 저장이 끝난 후 다시 선택하세요.");}
    }
}
