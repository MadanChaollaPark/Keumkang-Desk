using System.Globalization;

namespace KeumkangDesk;

internal sealed record CalendarInput(string Day,string Calendar);
internal sealed record DateCell(string Solar,string? Lunar,bool Leap);
internal sealed record Ceremony(int No,string Name,string Day,string Lunar);
internal sealed partial class Work
{
    public string? Calendar {get;set;}
    public string? Time {get;set;}
    public string? Place {get;set;}
    public int[]? Steps {get;set;}
}
internal sealed partial record Row
{
    public string? Annual {get;set;}
    public string? AnnualCalendar {get;set;}
    public string? Series {get;set;}
    public int? Sequence {get;set;}
    internal void AnnualDates()
    {
        if(Kind is not ("spirit" or "member")){Annual=null;AnnualCalendar=null;return;}
        if(Calendar!=null&&Calendar is not ("음력" or "윤달" or "양력" or "미확인"))Calendar="미확인";
        Annual=Util.Clean(Annual,5);
        if(Annual==null){AnnualCalendar=null;return;}
        if(Annual.Length==4&&Annual.All(char.IsAsciiDigit))Annual=Annual[..2]+"-"+Annual[2..];
        if(AnnualCalendar is not ("양력" or "음력" or "윤달" or "미확인"))AnnualCalendar=Calendar??"미확인";
        if(!DateTools.ValidMonthDay(Annual,AnnualCalendar))throw new DeskError("매년 챙길 날짜는 월-일 형식으로 입력해 주세요. 예를 들어 03-06입니다.");
    }
}

internal static class DateTools
{
    static string Iso(DateTime d)=>d.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
    internal static bool ValidMonthDay(string value,string calendar)
    {
        if(value.Length!=5||value[2]!='-'||!int.TryParse(value[..2],NumberStyles.None,CultureInfo.InvariantCulture,out int m)||
            !int.TryParse(value[3..],NumberStyles.None,CultureInfo.InvariantCulture,out int d)||m is <1 or >12||d<1)return false;
        return d<=(calendar is "음력" or "윤달"?30:calendar=="미확인"?31:DateTime.DaysInMonth(2000,m));
    }
    static DateCell FromSolar(DateTime d,KoreanLunisolarCalendar cal)
    {
        string solar=Iso(d);
        if(d<cal.MinSupportedDateTime||d>cal.MaxSupportedDateTime)return new(solar,null,false);
        int y=cal.GetYear(d),num=cal.GetMonth(d),insertion=cal.GetLeapMonth(y);
        int m=insertion>0&&num>=insertion?num-1:num;
        return new(solar,$"{y:D4}-{m:D2}-{cal.GetDayOfMonth(d):D2}",num==insertion);
    }
    internal static DateTime AsSolar(string? day,string? calendar)
    {
        var cal=new KoreanLunisolarCalendar();
        if(day is {Length:8}&&day.All(char.IsAsciiDigit))day=day[..4]+"-"+day[4..6]+"-"+day[6..];
        if(calendar=="양력"&&DateTime.TryParseExact(day,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var date))return date;
        if(calendar is not ("음력" or "윤달")||day==null||day.Length!=10||day[4]!='-'||
            !int.TryParse(day[..4],NumberStyles.None,CultureInfo.InvariantCulture,out int y)||!ValidMonthDay(day[5..],calendar))
            throw new DeskError("날짜와 양력·음력 구분을 확인하세요.");
        try{
            int m=int.Parse(day[5..7]),d=int.Parse(day[8..]);
            int intercalary=cal.GetLeapMonth(y);
            if(calendar=="윤달"&&intercalary!=m+1)throw new DeskError("해당 해의 윤달과 일치하지 않습니다.");
            int index=calendar=="윤달"||intercalary>0&&m>=intercalary?m+1:m;
            return cal.ToDateTime(y,index,d,0,0,0,0);
        }catch(ArgumentOutOfRangeException){throw new DeskError("해당 음력 날짜가 없거나 변환 가능한 범위를 벗어났습니다.");}
    }
    public static object Month(string month)
    {
        if(!DateTime.TryParseExact(month+"-01","yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var start)||start.Year is 1 or 9999)
            throw new DeskError("확인할 달을 선택하세요.");
        var cal=new KoreanLunisolarCalendar();
        start=start.AddDays(-(int)start.DayOfWeek);
        return new {month,days=Enumerable.Range(0,42).Select(i=>FromSolar(start.AddDays(i),cal)).ToArray()};
    }
    internal static Ceremony[] Seven(DateTime date)
    {
        if(date>new DateTime(9999,10,31))throw new DeskError("날짜 범위를 확인하세요.");
        string[] names=["초재","2재","3재","4재","5재","6재","49재"];
        return names.Select((name,i)=>{
            var d=date.AddDays(7*(i+1)-1);
            return new Ceremony(i+1,name,Iso(d),Util.Lunar(d));
        }).ToArray();
    }
    public static object ConvertDay(CalendarInput input)
    {
        var date=AsSolar(input.Day,input.Calendar);
        var cal=new KoreanLunisolarCalendar();
        var cell=FromSolar(date,cal);
        var now=Util.Now.Date;
        int? age=null;
        if(date<=now)age=now.Year-date.Year-(now<date.AddYears(now.Year-date.Year)?1:0);
        string? zodiac=null;
        if(cell.Lunar!=null){
            string[] signs=["쥐","소","호랑이","토끼","용","뱀","말","양","원숭이","닭","개","돼지"];
            zodiac=signs[(cal.GetYear(date)-4)%12];
        }
        return new {cell.Solar,cell.Lunar,cell.Leap,age,zodiac,steps=Seven(date)};
    }
}
internal sealed partial class Store
{
    (List<Row>,string) ScheduleMemorial(Work cmd)
    {
        var spirit=Current(cmd.Id,cmd.Rev,"spirit");
        var day=DateTools.AsSolar(cmd.Day,cmd.Calendar);
        var schedule=DateTools.Seven(day);
        var selected=cmd.Steps;
        if(selected==null||selected.Length is <1 or >7||selected.Any(x=>x is <1 or >7)||selected.Distinct().Count()!=selected.Length)
            throw new DeskError("추가할 재일을 한 번씩 선택하세요.");
        var series="49:"+spirit.Id+":"+day.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
        var used=rows.Values.Where(x=>x.Series==series&&!x.Deleted).Select(x=>x.Sequence).ToHashSet();
        var list=new List<Row>();
        foreach(var item in schedule.Where(x=>selected.Contains(x.No))){
            if(used.Contains(item.No))throw new DeskError("이미 등록한 재일이 있습니다. 일정표를 확인하고 남은 재일만 선택하세요.",409);
            list.Add(new Row{Kind="plan",Id=Util.Id(),Series=series,Sequence=item.No,Day=item.Day,Time=cmd.Time,Place=cmd.Place,
                SpiritId=spirit.Id,Name=spirit.Name+" · "+item.Name,Category="49재",Note=Util.Clean(cmd.Reason,800)});
        }
        return (list,"49재 일정 등록");
    }
}
