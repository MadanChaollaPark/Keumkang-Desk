namespace KeumkangDesk;

internal sealed partial class Store
{
    // Only the most recent version of a row is needed. A later edit moves its
    // revision past the cursor, so edits and deletions during startup are picked
    // up on a subsequent page. A client publishes the result after the final page.
    Row[]? ordered;
    static bool Visible(Row row,bool admin)=>admin||row.Kind is not ("memo" or "receipt");
    static Row ForDesk(Row row,bool admin,bool maskContacts)
    {
        if(admin)return row;
        if(row.Deleted)return new Row{Id=row.Id,Kind=row.Kind,Rev=row.Rev,Deleted=true};
        return maskContacts?CounterView(row):row;
    }
    public object SyncPage(long since,string? from,bool admin,int limit,bool maskContacts=false,bool attention=false)
    {
        if(limit is <1 or >4000)throw new DeskError("한 번에 읽을 수 있는 양은 1 ~ 4,000건입니다.");
        lock(gate){
            bool reset=from!=instance||since<0||since>version;
            long cursor=reset?0:since;
            var list=new List<Row>();bool more=false;
            if(cursor<version){
                if(ordered==null){
                    var items=rows.Values.ToArray();
                    Array.Sort(items,(a,b)=>a.Rev.CompareTo(b.Rev));ordered=items;
                }
                int lo=0,hi=ordered.Length;
                while(lo<hi){
                    int mid=lo+(hi-lo)/2;
                    if(ordered[mid].Rev<=cursor)lo=mid+1;else hi=mid;
                }
                for(int i=lo;i<ordered.Length;i++){
                    var row=ordered[i];
                    if(!Visible(row,admin)||reset&&row.Deleted)continue;
                    if(list.Count==limit){more=true;break;}
                    list.Add(ForDesk(row,admin,maskContacts));
                }
            }
            return new {instance,version=more?list[^1].Rev:version,through=version,reset,more,bridge,sourceAttention=attention&&bridge!=null,PositionWarning,directory=DirectoryStatus(admin),rows=list,
                today=Util.Today,lunar=Util.Lunar(Util.Now)};
        }
    }
}
