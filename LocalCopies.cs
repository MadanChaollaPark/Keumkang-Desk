using System.Globalization;
using System.Security.Cryptography;

namespace KeumkangDesk;

internal sealed record CopyChoice(string Op);

internal sealed partial class Store
{
    string DailySetting=>Path.Combine(Folder,"daily-copies.txt");
    string? finishedDay;
    DateTime nextDayCheck;
    volatile string? copyWarning;

    internal object CopySettings()=>new {enabled=File.Exists(DailySetting),warning=copyWarning,today=finishedDay==Util.Today};
    internal object ChooseCopies(CopyChoice cmd)
    {
        switch(cmd.Op){
            case "manual":
                if(Empty)throw new DeskError("아직 보관할 자료가 없습니다.");
                return new {name=Checkpoint("manual")};
            case "enable":
                File.WriteAllText(DailySetting,"7");
                finishedDay=null;nextDayCheck=DateTime.MinValue;copyWarning=null;
                break;
            case "disable":
                if(File.Exists(DailySetting))File.Delete(DailySetting);
                copyWarning=null;break;
            default:throw new DeskError("복구 사본 설정을 확인하세요.");
        }
        return CopySettings();
    }
    // Called by the primary under the management gate. Only explicitly enabled
    // rolling daily copies made by this profile are eligible for replacement.
    internal void DailyCopy()
    {
        if(DateTime.UtcNow<nextDayCheck||finishedDay==Util.Today||!File.Exists(DailySetting)||Empty)return;
        nextDayCheck=DateTime.UtcNow.AddMinutes(10);
        try{
            string date=Util.Today;
            if(File.ReadAllText(DailySetting)!="7")throw new IOException();
            var stored=Checkpoint("day",true);
            if(!stored.StartsWith(date.Replace("-",""),StringComparison.Ordinal))return;
            finishedDay=date;
            copyWarning=null;
            var root=new DirectoryInfo(Copies);
            if(root.Attributes.HasFlag(FileAttributes.ReparsePoint))throw new IOException();
            var days=root.EnumerateFiles("*-day-*.hsafe",SearchOption.TopDirectoryOnly)
                .Where(f=>ValidCopy.IsMatch(f.Name)&&!f.Attributes.HasFlag(FileAttributes.ReparsePoint))
                .OrderByDescending(f=>f.Name,StringComparer.Ordinal).ToList();
            foreach(var old in days.Skip(7)){
                if(old.DirectoryName!=root.FullName||old.Name==stored)continue;
                var copy=OpenCheckpoint(old.FullName);
                if(copy.Instance==instance&&copy.At.CompareTo(date)<0)old.Delete();
            }
        }catch{copyWarning="하루 복구 사본을 확인하지 못했습니다. 장부 백업을 다른 드라이브에 저장하세요.";}
    }
    internal static void CheckBundle(Bundle b)
    {
        if(b.Format is not (1 or 2 or 3)||b.Rows==null||b.Audit==null||b.Rows.Length>500000||b.Audit.LongLength!=b.Version||
            b.Rows.Any(x=>x==null||!Util.IsId(x.Id)||x.Kind==null||!Prefixes.ContainsKey(x.Kind)||x.Rev<1||x.Rev>b.Version||x.Code==null)||
            b.Rows.Select(r=>r.Id).Distinct().Count()!=b.Rows.Length||b.Rows.Select(r=>r.Code).Distinct().Count()!=b.Rows.Length)
            throw new DeskError("백업의 형식이나 크기를 확인하세요. 복원은 50만 건까지 지원합니다.");
        VerifyContents(b);
        CheckOperations(b);
    }
    static object BackupSummary(Bundle b,byte[] data,bool empty)
    {
        var items=b.Rows.Where(x=>!x.Deleted).ToList();
        var ledger=items.Where(x=>x.Kind=="ledger").ToList();
        return new{b.At,b.Version,total=b.Rows.Length,empty,
            protectedRequests=b.Operations?.Length,counterProofs=b.Operations?.Count(s=>s.Counter!=null),
            fingerprint=Convert.ToHexString(SHA256.HashData(data)),
            counts=items.GroupBy(x=>x.Kind).ToDictionary(g=>g.Key,g=>g.Count()),
            name=items.SingleOrDefault(x=>x.Kind=="office")?.Name,
            closing=items.Where(x=>x.Kind=="closing").Select(x=>x.Day).Max(StringComparer.Ordinal),
            last=ledger.Select(x=>x.Day).Max(StringComparer.Ordinal),
            finance=PeriodTotals.CountRows(ledger,null),
            source=b.Bridge?.Code,sourceAt=b.Bridge?.At,sourceMode=b.Bridge?.Mode};
    }
}
