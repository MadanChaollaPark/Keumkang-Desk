using System.Text.Json;

namespace KeumkangDesk;

// A connectivity check selects schema metadata only. No source records are copied.
internal sealed record Readiness(bool Ready,string Message,string[] Tables,bool Consistent,string At)
{
    internal static async Task<Readiness> Check(SourceInput input,SourceLocator locator,CancellationToken ct)
    {
        try{
            var source=await MySqlSource.Read(input.Resolve(locator),ct,schemaOnly:true);
            string caption=source.Consistent?"읽기 전용 연결을 확인했습니다.":"연결했습니다. 금강의 입력을 잠시 멈추고 건수를 대조하세요.";
            return new(true,caption,source.Plan.Counts.Keys.ToArray(),source.Consistent,source.At);
        }catch(DeskError error){return new(false,error.Message,[],false,Util.Stamp());}
    }
    internal static async Task<int> Report(SourceLocator locator,string? file)
    {
        try{
            if(file!=null&&(File.Exists(file)||!Path.GetExtension(file).Equals(".json",StringComparison.OrdinalIgnoreCase)))return 2;
            var result=await Check(new SourceInput{Installed=true},locator,CancellationToken.None);
            if(file==null)System.Windows.Forms.MessageBox.Show(result.Message,"해주 · 금강 연결 점검");
            else{
                using var stream=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None);
                JsonSerializer.Serialize(stream,result,Util.Json);
            }
            return result.Ready?0:3;
        }catch{return 1;}
    }
}
