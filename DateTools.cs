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
    // Some historical calendar entries cannot round-trip. Never print a
    // thirteenth lunar month or silently choose a different Gregorian date.
    internal static (int Year,int Month,int Day,bool Leap)? LunarParts(DateTime date,KoreanLunisolarCalendar cal)
    {
        var d=date.Date;
        if(d<cal.MinSupportedDateTime||d>cal.MaxSupportedDateTime)return null;
        try{
            int y=cal.GetYear(d),num=cal.GetMonth(d),day=cal.GetDayOfMonth(d),insertion=cal.GetLeapMonth(y);
            int m=insertion>0&&num>=insertion?num-1:num;
            if(m is <1 or >12||day is <1 or >30||cal.ToDateTime(y,num,day,0,0,0,0)!=d)return null;
            return (y,m,day,num==insertion);
        }catch(ArgumentOutOfRangeException){return null;}
    }
    static DateCell FromSolar(DateTime d,KoreanLunisolarCalendar cal)
    {
        string solar=Iso(d);
        if(LunarParts(d,cal) is not {} l)return new(solar,null,false);
        return new(solar,$"{l.Year:D4}-{l.Month:D2}-{l.Day:D2}",l.Leap);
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
            var value=cal.ToDateTime(y,index,d,0,0,0,0);
            if(LunarParts(value,cal)!=(y,m,d,calendar=="윤달"))
                throw new DeskError("이 음력 날짜는 변환을 확인할 수 없습니다. 양력으로 확인해 주세요.");
            return value;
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
    // Preserve the original weekly sequence numbers 1..7. The first day is
    // the date supplied, so day three and day one hundred are +2 and +99.
    internal static Ceremony[] Ceremonies(DateTime date)
    {
        if(date>new DateTime(9998,9,23))throw new DeskError("날짜 범위를 확인하세요.");
        string[] names=["초재","2재","3재","4재","5재","6재","49재"];
        Ceremony At(int no,string name,int inclusiveDay){
            var d=date.AddDays(inclusiveDay-1);
            return new Ceremony(no,name,Iso(d),Util.Lunar(d));
        }
        return [At(0,"반혼재",3),..names.Select((name,i)=>At(i+1,name,7*(i+1))),At(100,"100재",100)];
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
        var days=Ceremonies(date);
        return new {cell.Solar,cell.Lunar,cell.Leap,age,zodiac,steps=days[1..8],third=days[0],hundred=days[^1]};
    }
}
internal sealed partial class Store
{
    (List<Row>,string) ScheduleMemorial(Work cmd)
    {
        var spirit=Current(cmd.Id,cmd.Rev,"spirit");
        var day=DateTools.AsSolar(cmd.Day,cmd.Calendar);
        var schedule=DateTools.Ceremonies(day);
        var selected=cmd.Steps;
        if(selected==null||selected.Length is <1 or >9||selected.Any(x=>x is not (>=0 and <=7 or 100))||selected.Distinct().Count()!=selected.Length)
            throw new DeskError("추가할 재일을 한 번씩 선택하세요.");
        var series="49:"+spirit.Id+":"+day.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
        var used=rows.Values.Where(x=>x.Series==series&&!x.Deleted).Select(x=>x.Sequence).ToHashSet();
        var list=new List<Row>();
        foreach(var item in schedule.Where(x=>selected.Contains(x.No))){
            if(used.Contains(item.No))throw new DeskError("이미 등록한 재일이 있습니다. 일정표를 확인하고 남은 재일만 선택하세요.",409);
            list.Add(new Row{Kind="plan",Id=Util.Id(),Series=series,Sequence=item.No,Day=item.Day,Time=cmd.Time,Place=cmd.Place,
                SpiritId=spirit.Id,Name=spirit.Name+" · "+item.Name,Category=item.No is 0 or 100?item.Name:"49재",Note=Util.Clean(cmd.Reason,800)});
        }
        return (list,"재일 일정 등록");
    }
}
