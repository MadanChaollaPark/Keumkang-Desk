using System.Net.Mail;

namespace KeumkangDesk;

internal sealed partial record Row
{
    public string? Affiliation {get;set;}
    public string[]? KumgangGroups {get;set;}
    public bool? AddressUnknown {get;set;}
    public string? Groups {get;set;}
    public string? Since {get;set;}
    public string? BirthTime {get;set;}
    public string? Email {get;set;}
    public bool? AllowText {get;set;}
    public bool? AllowPost {get;set;}
    public bool? AllowMail {get;set;}
    internal void MemberDetails(){
        if(Kind!="member"){
            Affiliation=null;KumgangGroups=null;AddressUnknown=null;
            Groups=null;Since=null;BirthTime=null;Email=null;AllowText=AllowPost=AllowMail=null;
            return;
        }
        Affiliation=Util.Clean(Affiliation,8);
        if(Affiliation is not (null or "신도" or "비신도"))throw new DeskError("신도 구분을 확인하세요.");
        if(AddressUnknown!=true)AddressUnknown=null;
        if(AddressUnknown==true&&AllowPost==true)throw new DeskError("주소불명을 해제하고 우편 주소를 확인하세요.");
        if(KumgangGroups!=null&&(KumgangGroups.Length>10||KumgangGroups.Any(t=>Util.Clean(t,110)==null)))
            throw new DeskError("금강 모듬 이름을 확인하세요.");
        Groups=Util.Clean(Groups,220);
        if(Groups!=null){
            var tags=Groups.Split([',','，','\r','\n'],StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries)
                .Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            if(tags.Length>12||tags.Any(t=>t.Length>40))throw new DeskError("모임은 12개까지, 이름은 40자 이내로 입력해 주세요.");
            Groups=tags.Length>0?string.Join(", ",tags):null;
        }
        BirthTime=Util.Clean(BirthTime,40);Email=Util.Clean(Email,200);Since=Util.Clean(Since,10);
        if(Since!=null&&!Util.Date(Since))throw new DeskError("등록일을 확인하세요.");
        if(Email!=null&&(!MailAddress.TryCreate(Email,out var mail)||mail.Address!=Email||Email.Any(char.IsControl)))
            throw new DeskError("이메일 주소를 확인하세요.");
        if(AllowText!=true)AllowText=null;if(AllowMail!=true)AllowMail=null;if(AllowPost!=true)AllowPost=null;
        if(AllowText==true&&Phone==null||AllowPost==true&&Address==null||AllowMail==true&&Email==null)
            throw new DeskError("수신을 선택한 연락처와 주소를 입력하세요.");
    }
}
internal sealed partial class Work
{
    public string? Mode {get;set;}
    public Dictionary<string,long>? Revisions {get;set;}
    public Dictionary<string,string>? Relations {get;set;}
    public string? Address {get;set;}
    public string? Zip {get;set;}
    public string? Land {get;set;}
}

internal sealed partial class Store
{
    static string? DuplicateKey(Row r)
    {
        if(r.Kind!="member"||r.Phone==null||r.Name==null)return null;
        var digits=new string(r.Phone.Where(char.IsAsciiDigit).ToArray());
        return digits.Length<7?null:r.Name.Replace(" ","")+"|"+digits;
    }
    (List<Row>,string) Household(Work cmd,bool admin)
    {
        Primary(admin);
        var selected=Current(cmd.Id,cmd.Rev,"member");
        var oldHead=selected.Link==null?selected:Find(selected.Link);
        if(oldHead==null||oldHead.Link!=null)throw new DeskError("가족 대표를 확인하세요.");
        var household=rows.Values.Where(x=>!x.Deleted&&x.Kind=="member"&&(x.Id==oldHead.Id||x.Link==oldHead.Id))
            .ToDictionary(x=>x.Id);
        if(cmd.Revisions==null||cmd.Revisions.Count!=household.Count||household.Any(x=>cmd.Revisions.GetValueOrDefault(x.Key)!=x.Value.Rev))
            throw new DeskError("가족 구성이나 연락처가 변경되었습니다. 최신 가족 목록을 다시 여세요.",409);
        if(Util.Clean(cmd.Reason,300)==null)throw new DeskError("변경 사유를 기록하세요.");
        var list=new List<Row>();
        void Move(Row record,string address)
        {
            var zip=Util.Clean(cmd.Zip,15);
            if(address!=record.Address||zip!=record.Zip)record.AllowPost=null;
            record.Address=address;record.Zip=zip;record.Land=cmd.Land;
        }
        if(cmd.Mode=="address"){
            var address=Util.Clean(cmd.Address,400)??throw new DeskError("공통 주소를 입력하세요.");
            foreach(var r in household.Values){var moved=r with {};Move(moved,address);list.Add(moved);}
            return (list,"가족 주소 변경");
        }
        if(cmd.Mode is not ("head" or "split")||selected.Link==null)throw new DeskError("기존 가족 중 새 대주가 될 분을 선택하세요.");
        var rel=cmd.Relations??new();
        if(rel.ContainsKey(selected.Id)||rel.Keys.Any(k=>!household.ContainsKey(k))||
            cmd.Mode=="head"&&rel.Count!=household.Count-1||cmd.Mode=="split"&&rel.ContainsKey(oldHead.Id))
            throw new DeskError("가족 구성과 새 대주와의 관계를 확인하세요.");
        list.Add(selected with {Link=null,Relation="대주"});
        foreach(var pair in rel){
            string relationship=Util.Clean(pair.Value,50)??throw new DeskError("새 대주와의 관계를 적어 주세요.");
            if(relationship=="대주")throw new DeskError("한 가구의 대주는 한 분만 선택할 수 있습니다.");
            list.Add(household[pair.Key] with {Link=selected.Id,Relation=relationship});
        }
        if(cmd.Mode=="split"&&!string.IsNullOrWhiteSpace(cmd.Address))
            foreach(var r in list)Move(r,Util.Clean(cmd.Address,400)!);
        return (list,cmd.Mode=="head"?"대주 변경":"분가");
    }
}
