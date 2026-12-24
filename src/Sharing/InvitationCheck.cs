using System.Globalization;
using System.Text.Json;

namespace KeumkangDesk;

internal sealed partial class Sharing
{
    sealed record InvitationStatus(string Name,string Book,string Until,bool ViewOnly,bool CounterOnly,bool MaskContacts,string? SourceCode);

    // Never register a device, activate a token, read records or set a
    // last-seen stamp during inspection. The primary checks its own invitation.
    public object InspectInvitation(string auth)
    {
        lock(gate){
            if(host==null||!auth.StartsWith("Bearer ",StringComparison.Ordinal)||auth.Length!=71||
               !invites.TryGetValue(Util.Dig(auth[7..]),out var invite)||invite.Expires<=DateTime.UtcNow)
                throw new DeskError("초대 파일이 만료되었거나 이미 사용했습니다.",403);
            string book=localId[..4].ToUpperInvariant()+"-"+localId[4..8].ToUpperInvariant();
            string until=invite.Expires.AddHours(9).ToString("yyyy-MM-dd HH:mm:ss",CultureInfo.InvariantCulture);
            return new InvitationStatus(invite.Name,book,until,invite.ViewOnly,invite.CounterOnly,invite.MaskContacts,invite.SourceCode);
        }
    }

    async Task<object> TestInvitation(Ticket ticket)
    {
        try{
            using var http=CreateClient(ticket.Address,ticket.Thumbprint,ticket.Secret);
            using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(9));
            using var response=await http.PostAsync(ReleaseInfo.Route+"/api/invitation",null,timeout.Token);
            ReleaseInfo.Check(response);
            if(response.StatusCode==System.Net.HttpStatusCode.Forbidden)
                throw new DeskError("주 PC에 도착했지만 초대를 확인할 수 없습니다. 사용했거나 만료되었을 수 있습니다. 주 PC의 등록 목록을 확인한 뒤 새 초대를 요청하세요.",409);
            if(!response.IsSuccessStatusCode)throw ReleaseInfo.Different();
            var result=await response.Content.ReadFromJsonAsync<InvitationStatus>(Util.Json,timeout.Token);
            if(result==null||result.Name!=ticket.Name||result.ViewOnly!=ticket.ViewOnly||result.CounterOnly!=ticket.CounterOnly||
               result.MaskContacts!=ticket.MaskContacts||ticket.SourceCode!=result.SourceCode||
               ticket.Until!=null&&result.Until!=ticket.Until)
                throw new DeskError("창구 이름, 권한, 장부 코드 또는 기한이 주 PC가 만든 초대와 다릅니다. 담당자에게 새 파일을 요청하세요.",409);
            return result;
        }catch(HttpRequestException ex) when(ex.HttpRequestError==HttpRequestError.SecureConnectionError){
            throw new DeskError("초대 파일의 주 PC를 안전하게 확인하지 못했습니다. 두 PC의 날짜와 시각, 주 PC 주소를 확인하고 새 초대를 받으세요.",503);
        }catch(Exception ex) when(ex is HttpRequestException or TaskCanceledException){
            throw new DeskError("주 PC에 닿지 않았습니다. 같은 내부망인지 확인하고 주 PC의 해주에서 공유 중인 주소와 초대 주소를 대조하세요. 담당자에게 내부망 연결과 방화벽 설정 확인을 요청하세요.",503);
        }
    }
}
