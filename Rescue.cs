using System.Diagnostics;
using System.Security.Cryptography;

namespace KeumkangDesk;

internal sealed record RescueChoice(string Name,bool Confirm=false,string? Fingerprint=null);

// A broken book is never opened or repaired in place. Only the Windows user who
// created a safety copy can unwrap it, from one fixed source into a fresh book.
internal sealed partial class Books
{
    public BookRef? RecoverySource {get;private init;}
    string SafetyFolder()
    {
        var source=Get(RecoverySource?.Id??"");
        var parent=source.Id==Default?primary:Path.Combine(Root,source.Id);
        var folder=Path.Combine(parent,"safety");
        if(File.GetAttributes(parent).HasFlag(FileAttributes.ReparsePoint)||
            Directory.Exists(folder)&&File.GetAttributes(folder).HasFlag(FileAttributes.ReparsePoint))throw Missing();
        return folder;
    }
    public object Recover(Store store,RescueChoice? action)
    {
        if(RecoverySource==null||RecoverySource.Id==Current.Id||!store.Restorable)
            throw new DeskError("새로 만든 빈 복구 장부에서만 확인하세요.",409);
        var folder=SafetyFolder();
        if(action==null)return Store.ListCopies(folder);
        return store.RecoverCopy(folder,action);
    }
    public Books? Rescue()
    {
        BookRef? book=null;
        if(!quiet){
            var choices=All().Where(b=>b.Id!=Current.Id).ToList();
            using var form=new Form{
                Text="해주 · 장부 복구",FormBorderStyle=FormBorderStyle.FixedDialog,
                MinimizeBox=false,MaximizeBox=false,StartPosition=FormStartPosition.CenterScreen,
                Font=new Font("맑은 고딕",10),ClientSize=new Size(552,330),AutoScaleMode=AutoScaleMode.Dpi,
                AutoScaleDimensions=new SizeF(96,96),BackColor=Color.White
            };
            form.Controls.Add(new Label{Location=new Point(24,18),Size=new Size(504,95),Text=
                Current.Name+" 폴더를 그대로 두고 다른 장부를 엽니다.\n\n주 PC는 먼저 모든 창구의 입력을 멈추세요. 연결 PC라면 새로 복원하지 말고 주 PC의 장부와 초대 상태를 확인하세요."});
            var fresh=new Button{Text="새 복구 장부에서 사본과 백업 확인",Location=new Point(24,118),Size=new Size(504,43),DialogResult=DialogResult.Yes};
            form.Controls.Add(fresh);
            form.Controls.Add(new Label{Text="이미 복구했다면 사용할 장부를 선택하세요.",Location=new Point(24,182),Size=new Size(500,27)});
            var existing=new ComboBox{Location=new Point(24,212),Width=504,DropDownStyle=ComboBoxStyle.DropDownList,DisplayMember=nameof(BookRef.Name),DataSource=choices};
            form.Controls.Add(existing);
            var select=new Button{Text="선택한 장부 열기",Location=new Point(222,266),Size=new Size(175,40),DialogResult=DialogResult.OK,Enabled=choices.Count>0};
            var cancel=new Button{Text="취소",Location=new Point(409,266),Size=new Size(119,40),DialogResult=DialogResult.Cancel};
            form.Controls.AddRange([select,cancel]);form.CancelButton=cancel;form.AcceptButton=cancel;
            switch(form.ShowDialog()){
                case DialogResult.OK:book=existing.SelectedItem as BookRef;if(book==null)return null;break;
                case DialogResult.Yes:break;
                default:return null;
            }
        }
        if(book!=null)return new Books(primary,book.Id,quiet);
        var dest=New($"복구 {Util.Now:yyyyMMdd-HHmmss} {Util.Id()[..4]}");
        return new Books(primary,dest.Id,quiet){RecoverySource=Current};
    }
    public void OfferRecovery(string explanation)
    {
        var answer=MessageBox.Show(explanation+"\n\n다른 장부를 열거나 별도 장부에서 복구 사본과 백업을 확인할까요?",
            "해주 · 원본 장부 보존",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2);
        if(answer!=DialogResult.Yes)return;
        var start=new ProcessStartInfo(Environment.ProcessPath!){UseShellExecute=false,CreateNoWindow=true};
        start.ArgumentList.Add("--data");start.ArgumentList.Add(primary);
        start.ArgumentList.Add("--book");start.ArgumentList.Add(Current.Id);
        start.ArgumentList.Add("--rescue");
        try{using var process=Process.Start(start);}
        catch{MessageBox.Show("복구 창을 열 수 없습니다. 해주 실행 파일과 폴더 권한을 확인하세요.","해주 종무실");}
    }
}

internal sealed partial class Store
{
    public bool Restorable
    {
        get{
            lock(gate){
                if(version!=0||bridge!=null||!Empty)return false;
                using var q=db.CreateCommand();
                q.CommandText="SELECT NOT EXISTS(SELECT 1 FROM imports) AND NOT EXISTS(SELECT 1 FROM processed) AND NOT EXISTS(SELECT 1 FROM local_counter)";
                return Convert.ToInt32(q.ExecuteScalar())==1;
            }
        }
    }
    internal object RecoverCopy(string folder,RescueChoice command)
    {
        var name=command.Name;
        if(name==null||!ValidCopy.IsMatch(name)||name!=Path.GetFileName(name))throw new DeskError("목록의 사본을 다시 선택하세요.");
        var path=Path.Combine(folder,name);
        BookSafety.Plain(path);
        if(!File.Exists(path))throw new DeskError("사본을 찾을 수 없습니다. 목록을 다시 확인하세요.");
        using var stream=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.Read);
        if(stream.Length is <80 or >536870912)throw new DeskError("복구 사본의 크기를 확인하세요.");
        var fingerprint=Convert.ToHexString(SHA256.HashData(stream));
        if(command.Confirm&&!Util.Eq(fingerprint,command.Fingerprint??""))
            throw new DeskError("미리 보기한 사본과 다릅니다. 다시 확인하세요.",409);
        var bundle=OpenCheckpoint(path);
        return RestoreBundle(bundle,fingerprint,command.Confirm);
    }
}
