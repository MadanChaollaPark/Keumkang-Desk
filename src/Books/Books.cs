using System.Diagnostics;
using System.Text;

namespace KeumkangDesk;

internal sealed record BookRef(string Id,string Name);
internal sealed record BookAction(string Op,string? Name=null,string? Id=null,string? Target=null);

// Named workspaces have independent databases, backup histories and pairing settings.
// Only generated identifiers can be opened. A browser request cannot supply a path.
internal sealed partial class Books
{
    const string Default="main";
    readonly string primary;
    readonly bool quiet;
    string Root=>Path.Combine(primary,"books");
    public BookRef Current {get;}
    public string Folder {get;}
    public Books(string home,string? id,bool headless)
    {
        primary=Path.TrimEndingDirectorySeparator(Path.GetFullPath(home));quiet=headless;
        Current=Get(id??Default);
        Folder=Current.Id==Default?primary:Path.Combine(Root,Current.Id);
    }
    static DeskError Missing()=>new("장부 이름을 확인할 수 없습니다. 기본 장부의 자료 관리에서 별도 장부를 확인하세요.");
    static string ValidName(string? name)
    {
        var label=Util.Clean(name,24);
        if(label==null||label.Any(c=>char.IsControl(c)||"\\/:*?\"<>|".Contains(c)))throw new DeskError("장부에 쓸 짧은 이름을 입력하세요. 경로나 특수문자는 사용할 수 없습니다.");
        return label;
    }
    void CheckRoot()
    {
        if(Directory.Exists(Root)&&File.GetAttributes(Root).HasFlag(FileAttributes.ReparsePoint))throw Missing();
    }
    BookRef Get(string id)
    {
        if(id==Default)return new(Default,"기본 장부");
        if(!Util.IsId(id)||id!=id.ToLowerInvariant())throw Missing();
        CheckRoot();
        var dir=new DirectoryInfo(Path.Combine(Root,id));
        var file=new FileInfo(Path.Combine(dir.FullName,"label.txt"));
        if(!dir.Exists||dir.Attributes.HasFlag(FileAttributes.ReparsePoint)||!file.Exists||file.Length>160||
            file.Attributes.HasFlag(FileAttributes.ReparsePoint))throw Missing();
        return new(id,ValidName(File.ReadAllText(file.FullName)));
    }
    BookRef[] All()
    {
        var list=new List<BookRef>{Get(Default)};
        CheckRoot();
        if(Directory.Exists(Root)){
            foreach(var folder in new DirectoryInfo(Root).EnumerateDirectories().Where(x=>Util.IsId(x.Name)).OrderBy(x=>x.CreationTimeUtc)){
                if(folder.Attributes.HasFlag(FileAttributes.ReparsePoint))continue;
                try{list.Add(Get(folder.Name));}catch(DeskError){}
            }
        }
        return list.ToArray();
    }
    public object ListBooks()=>new {current=Current.Id,books=All()};
    BookRef New(string? title)
    {
        string label=ValidName(title);
        using var mutex=new Mutex(false,"Local\\Haeju-library-"+Util.Dig(primary.ToUpperInvariant())[..28]);
        try{
            if(!mutex.WaitOne(5000))throw new DeskError("다른 장부가 설정 중입니다. 잠시 후 다시 시도하세요.",409);
        }catch(AbandonedMutexException){}
        try{
            var list=All();
            if(list.Length>=50)throw new DeskError("이 PC에 등록된 장부가 50개입니다. 다른 주 PC를 사용하세요.");
            if(list.Any(x=>string.Equals(x.Name,label,StringComparison.OrdinalIgnoreCase)))throw new DeskError("같은 이름의 장부가 있습니다. 이름을 구분해 주세요.",409);
            Directory.CreateDirectory(Root);CheckRoot();
            var id=Util.Id();var child=Path.Combine(Root,id);
            Directory.CreateDirectory(child);
            using(var f=new FileStream(Path.Combine(child,"label.txt"),FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                f.Write(Encoding.UTF8.GetBytes(label));f.Flush(true);
            }
            return Get(id);
        }finally{mutex.ReleaseMutex();}
    }
    public object Handle(BookAction req)
    {
        var book=req.Op switch{"new"=>New(req.Name),"open"=>Get(req.Id??""),_=>throw new DeskError("장부 작업을 확인하세요.")};
        if(book.Id==Current.Id)throw new DeskError("이미 열려 있는 장부입니다.");
        if(!quiet){
            var start=new ProcessStartInfo(Environment.ProcessPath!){UseShellExecute=false,CreateNoWindow=true};
            start.ArgumentList.Add("--data");start.ArgumentList.Add(primary);
            start.ArgumentList.Add("--book");start.ArgumentList.Add(book.Id);
            if(req.Target=="restore")start.ArgumentList.Add("--restore");
            else if(req.Target=="bridge")start.ArgumentList.Add("--transition");
            else if(req.Op=="new")start.ArgumentList.Add("--setup");
            try{using var p=Process.Start(start);}
            catch{throw new DeskError("새 창을 열 수 없습니다. 장부 관리에서 다시 여세요.");}
        }
        return new {book.Id,book.Name,opened=!quiet};
    }
}
