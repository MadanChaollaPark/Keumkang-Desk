namespace KeumkangDesk;

// Created only in the explicitly selected practice profile.
internal static class Sample
{
    public static void Seed(Store db)
    {
        string Date(int n=0)=>Util.Now.AddDays(n).ToString("yyyy-MM-dd");
        string Add(Row r,long paid=0,string method="현금"){
            db.Save(new Entry("save",r,paid,method,Nonce:Util.Id(),Day:Date()),"연습 자료",true);
            return r.Id;
        }
        Add(new Row{Kind="office",Name="연화사",Address="연습용 사찰"});
        string[] names=["김서윤","이도현","정연화","한지우","최보현","박선우","유정희","서지훈","오수진","이은영","강선재","문지호","남하늘","윤소담","송은채","김민호"];
        string[] dharma=["보련화","원명","지혜심","청운","보현심","도원","자비행","무진","혜안","정화","일심","지명","수월","해인","정심","원광"];
        var ids=new List<string>();
        for(int i=0;i<names.Length;i++){
            ids.Add(Add(new Row{Kind="member",Name=names[i],Dharma=dharma[i],Phone="010-0000-"+(1000+i),Link=i==1?ids[0]:null,
                Relation=i==1?"배우자":"대주",Day=$"{1964+i:0000}-{(i%12+1):00}-{(i+3):00}",Calendar=i%2==0?"음력":"양력",
                Address=new[]{"서울 종로구","경기 고양시","인천 서구","서울 은평구"}[i%4]+" 연습로 "+(i+1)+"길"}));
        }
        var spirit=Add(new Row{Kind="spirit",Name="김정수",Link=ids[0],Relation="부",Day="2022-03-01",Calendar="양력",Category="김해"});
        var event1=Add(new Row{Kind="event",Name="백일기도",Category="기도",Amount=100000,Day=Date(),End=Date(99),Place="대웅전"});
        var event2=Add(new Row{Kind="event",Name="가족 연등",Category="연등",Amount=150000,Day=Date(),End=Date(30),Place="대웅전"});
        Add(new Row{Kind="request",Name="백일기도",Link=ids[3],Day=Date(),End=Date(99),Amount=100000,EventId=event1,Category="기도",Intention="가족의 건강과 평안"},100000);
        Add(new Row{Kind="request",Name="가족 연등",Link=ids[4],Day=Date(),End=Date(30),Amount=150000,EventId=event2,Category="연등",Place="가-12"},50000,"계좌이체");
        Add(new Row{Kind="request",Name="영가 천도재",Link=ids[0],SpiritId=spirit,Day=Date(),Amount=200000,Category="영가",Intention="극락왕생"});
        Add(new Row{Kind="request",Name="약사기도",Link=ids[5],Day=Date(),Amount=50000,Category="기도",State="done"},50000);
        Add(new Row{Kind="request",Name="가족 연등",Link=ids[2],Day=Date(),End=Date(30),Amount=150000,EventId=event2,Category="연등",Place="가-13"},150000,"계좌이체");
        Add(new Row{Kind="request",Name="학업 성취 기도",Link=ids[1],Day=Date(),Amount=30000,Category="축원"},30000);
        Add(new Row{Kind="request",Name="백일기도",Link=ids[7],Day=Date(),End=Date(99),Amount=100000,EventId=event1,Category="기도"},100000);
        Add(new Row{Kind="ledger",Name="대웅전 불사 시주",Link=ids[9],Day=Date(),Amount=150000,Flow="in",Method="현금",Category="시주"});
        Add(new Row{Kind="ledger",Name="공양간 식재료",Day=Date(),Amount=64000,Flow="out",Method="카드",Category="공양비"});
        Add(new Row{Kind="plan",Day=Date(),Time="06:00",Name="새벽 예불",Place="대웅전",State="done"});
        Add(new Row{Kind="plan",Day=Date(),Time="10:30",Name="사시 불공",Place="대웅전"});
        Add(new Row{Kind="plan",Day=Date(),Time="14:00",Name="신도회 정기 모임",Place="교육관"});
        Add(new Row{Kind="plan",Day=Date(),Time="18:00",Name="저녁 예불",Place="대웅전"});
        Add(new Row{Kind="plan",Day=Date(1),Time="10:00",Name="정기 법회",Place="법당"});
        Add(new Row{Kind="plan",Day=Date(3),Time="13:00",Name="공양 봉사",Place="공양간"});
    }
}
