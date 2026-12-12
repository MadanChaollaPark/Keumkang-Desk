using System.Globalization;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace KeumkangDesk;

// Offline only. No database login, browser, persistent book, LAN connection,
// host name, backup contents, file names or installation paths in the result.
internal sealed record SurveyInfo(string Source,string? Code,string Seen,int Copies,string? Latest,string Windows,string App,string Release,bool? ExternalBackup);
internal sealed record DeskReport(int Version,int Desk,SurveyInfo Data);
internal static class OfficeSurvey
{
    public static SurveyInfo Inspect(SourceLocator locator,BackupPicker picker)
    {
        var source="none";string? code=null;
        if(locator.Alternative)source="uncertain";
        else if(locator.Installed){
            try{
                var (host,port,database)=locator.ReadAddress();
                if(SourceLocator.LocalOnly(host))source="local";
                else{
                    source="network";
                    code=SourceLocator.ShortCode(SourceLocator.SourceId(host,port,database));
                }
            }catch(DeskError){source="uncertain";}
        }
        var copies=picker.List();
        return new SurveyInfo(source,code,Util.Stamp(),copies.Length,copies.FirstOrDefault()?.At,
            RuntimeInformation.OSArchitecture.ToString().ToLowerInvariant(),ReleaseInfo.Arch,ReleaseInfo.Version,source is "network" or "local"?locator.ExternalBackup():null);
    }
    static void Save(SurveyInfo info,int desk,string target)
    {
        if(desk is <1 or >20||!Path.GetExtension(target).Equals(".hcheck",StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException();
        byte[] bytes=JsonSerializer.SerializeToUtf8Bytes(new DeskReport(2,desk,info),Util.Json);
        using var stream=new FileStream(target,FileMode.CreateNew,FileAccess.Write,FileShare.None);
        stream.Write(bytes);
    }
    public static int Run(string? folder,bool quiet,string? target,string? desk)
    {
        if(quiet!=(folder!=null)||quiet&&target==null)return 2;
        try{
            var info=Inspect(new SourceLocator(folder),new BackupPicker(folder));
            if(target!=null){
                if(!int.TryParse(desk,NumberStyles.None,CultureInfo.InvariantCulture,out int n))return 2;
                Save(info,n,target);
                return 0;
            }
            Show(info);
            return 0;
        }catch{
            if(!quiet&&target==null)System.Windows.Forms.MessageBox.Show("점검표를 만들지 못했습니다. 해주 전환 모드에서 여러 PC 대조를 눌러 주세요.","해주 · PC 점검");
            return 1;
        }
    }
    static void Show(SurveyInfo info)
    {
        System.Windows.Forms.Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        System.Windows.Forms.Application.EnableVisualStyles();
        System.Windows.Forms.Application.SetCompatibleTextRenderingDefault(false);
        var green=Color.FromArgb(21,101,80);
        using var text=new Font("Malgun Gothic",11);
        using var title=new Font(text.FontFamily,16,FontStyle.Bold);
        using var strong=new Font(text,FontStyle.Bold);
        using var icon=Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        using var form=new Form{
            Text="해주 종무실  ·  금강 장부 점검",Font=text,StartPosition=FormStartPosition.CenterScreen,Icon=icon,
            MaximizeBox=false,MinimizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog,
            AutoScaleMode=AutoScaleMode.Dpi,AutoScaleDimensions=new SizeF(96,96),BackColor=Color.White,
            ClientSize=new Size(568,460),ForeColor=Color.FromArgb(29,57,50)
        };
        void Line(string value,int y,int h,Font? font=null,Color? ink=null){
            form.Controls.Add(new Label{Text=value,Location=new Point(28,y),Size=new Size(515,h),
                AutoEllipsis=true,Font=font??text,ForeColor=ink??form.ForeColor,UseMnemonic=false});
        }
        var state=info.Source switch{
            "network"=>"금강 장부 코드    "+info.Code,
            "local"=>"이 PC 안의 서버입니다. 다른 PC와 따로 확인하세요.",
            "uncertain"=>"설정 확인이 필요합니다. 장부를 따로 대조하세요.",
            _=>"이 PC에서 금강 표준 설정을 찾지 못했습니다."
        };
        Line("해주   /   연결 전 점검",22,40,title,green);
        Line($"Windows {info.Windows}   ·   해주 {info.Release} {info.App}\n금강 서버에 접속하지 않고 설정과 백업 날짜를 확인합니다.",76,58);
        Line(state,146,34,strong);
        Line(info.Latest==null?"지정 폴더에서 백업 후보를 찾지 못했습니다.":
            "최근 백업 후보    "+info.Latest+"    ·    내용 미확인",179,34);
        Line(info.ExternalBackup==true?"외부백업 후보입니다. 금강의 자료백업 메뉴를 확인하세요.":"외부백업은 금강의 기존 주 PC에서 먼저 확인하세요.",215,34,strong,green);
        Line("이 PC에 붙인 번호를 고르세요.",270,34,strong);
        var number=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(30,314),Width=116,Font=strong};
        for(int n=1;n<=20;n++)number.Items.Add(n.ToString("00")+"번 PC");
        var save=new Button{Text="점검표 저장",Location=new Point(163,308),Size=new Size(195,44),
            FlatStyle=FlatStyle.Flat,BackColor=green,ForeColor=Color.White,Enabled=false,Font=strong};
        var close=new Button{Text="닫기",Location=new Point(375,308),Size=new Size(160,44),DialogResult=DialogResult.Cancel};
        form.Controls.AddRange([number,save,close]);form.AcceptButton=save;form.CancelButton=close;
        Line("점검표만 모아 주 PC의 전환 모드 → 여러 PC 대조에서 여세요.\n장부 내용, 계정, 비밀번호와 파일 경로는 저장하지 않습니다.",380,63);
        number.SelectedIndexChanged+=(_,_)=>save.Enabled=number.SelectedIndex>=0;
        save.Click+=(_,_)=>{
            int seat=number.SelectedIndex+1;
            if(seat<1)return;
            using var dialog=new SaveFileDialog{Title="점검표를 모을 폴더 선택",Filter="해주 PC 점검표 (*.hcheck)|*.hcheck",
                DefaultExt="hcheck",FileName=$"Haeju-{seat:00}.hcheck",RestoreDirectory=true,AddToRecent=false,
                InitialDirectory=Path.GetDirectoryName(Environment.ProcessPath),OverwritePrompt=false};
            if(dialog.ShowDialog(form)!=DialogResult.OK)return;
            try{Save(info,seat,dialog.FileName);}
            catch{System.Windows.Forms.MessageBox.Show(form,"파일 이름이 겹치거나 쓸 수 없습니다. 번호를 확인하고 다른 이름으로 저장하세요.","해주 · 점검표");return;}
            System.Windows.Forms.MessageBox.Show(form,$"{seat:00}번 PC 점검표를 저장했습니다.","해주 · 점검표");
            form.Close();
        };
        form.ShowDialog();
    }
}
