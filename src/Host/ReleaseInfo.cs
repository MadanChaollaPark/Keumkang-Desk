using System.Runtime.InteropServices;

namespace KeumkangDesk;

// The version travels in the route itself. A previous host can never process
// a write intended for this version, even on an already paired Windows PC.
internal static class ReleaseInfo
{
    internal static readonly string Version=typeof(ReleaseInfo).Assembly.GetName().Version!.ToString(3);
    internal static readonly string Route="/haeju-"+Version;
    internal const string Header="X-Haeju-Version";
    internal static readonly string Arch=RuntimeInformation.ProcessArchitecture.ToString().ToLowerInvariant();
    internal static DeskError Different()=>new("주 PC와 창구의 해주 버전이 다릅니다. 모든 PC에서 시계 옆 해주를 종료하고 "+Version+" 버전으로 다시 여세요. 같은 버전으로 연결한 뒤 원장을 확인하세요.",426);
    internal static void Check(HttpResponseMessage response)
    {
        if(!response.Headers.TryGetValues(Header,out var list)||list.FirstOrDefault()!=Version)throw Different();
    }
}
