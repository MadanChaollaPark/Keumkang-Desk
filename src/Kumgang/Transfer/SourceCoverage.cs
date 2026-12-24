namespace KeumkangDesk;

// Only names on the business allowlist can leave the reader. Unknown column
// names, credentials, unsupported table names and data are never retained here.
internal sealed record TableRead(string Table,string State,int Rows,string[] Columns,int OtherColumns,
    string[] Missing,bool Mixed=false);
internal sealed record SourceCoverage(TableRead[] Tables,int OtherStatements,int Unmapped,int Uncertain,int PartialDates)
{
    public int Issues=>Unmapped+Uncertain+PartialDates+Tables.Count(t=>t.Mixed||t.State=="read"&&t.Missing.Length>0);
}

internal sealed class SourceInventory
{
    sealed class Selection
    {
        public readonly HashSet<string> Columns=new(StringComparer.Ordinal);
        public int Others;
        public bool Mixed;
        public bool Inserts;
    }
    readonly Dictionary<string,Selection> seen=new();
    internal int OtherStatements;
    public void Describe(string table,IEnumerable<string> keys,bool insert=false)
    {
        if(!seen.TryGetValue(table,out var record))seen[table]=record=new Selection();
        if(!insert&&record.Inserts)return;
        var known=Import.Fields[table];
        var fields=new HashSet<string>(StringComparer.Ordinal);
        int others=0;
        foreach(var word in keys){
            if(known.Contains(word))fields.Add(word);else others++;
        }
        if(!record.Inserts){record.Columns.Clear();record.Others=0;}
        else if(!record.Columns.SetEquals(fields))record.Mixed=true;
        record.Columns.UnionWith(fields);record.Inserts|=insert;
        record.Others=Math.Max(record.Others,others);
    }
    public SourceCoverage Report(ImportPlan plan,string scope)
    {
        var tables=new List<TableRead>();
        foreach(var key in Import.Fields.Keys){
            if(!SourceScope.Table(scope,key)){tables.Add(new(key,"excluded",0,[],0,[]));continue;}
            if(!seen.TryGetValue(key,out var meta)){tables.Add(new(key,"unseen",0,[],0,[]));continue;}
            var missing=MySqlSource.Necessary[key].Where(k=>!meta.Columns.Contains(k)).ToArray();
            int count=plan.Counts.GetValueOrDefault(key);
            tables.Add(new(key,count>0?"read":"empty",count,meta.Columns.Order(StringComparer.Ordinal).ToArray(),meta.Others,missing,meta.Mixed));
        }
        return new(tables.ToArray(),OtherStatements,plan.Unmapped,plan.Uncertain,plan.PartialDates);
    }
}
