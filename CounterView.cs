namespace KeumkangDesk;

internal sealed partial class Store
{
    // This projection is selected by the primary's stored invitation. It applies
    // to full and incremental reads, including calls made outside the browser.
    // Include only fields needed to identify an applicant and show desk activity.
    // Names, household relationships, transaction titles and amounts stay visible.
    static Row CounterView(Row r)
    {
        static string? LastFour(string? value){
            if(value==null)return null;
            var digits=new string(value.Where(char.IsAsciiDigit).ToArray());
            return digits.Length>=4?"•••• "+digits[^4..]:null;
        }
        bool person=r.Kind is "member" or "spirit";
        return new Row{
            Id=r.Id,Kind=r.Kind,Rev=r.Rev,Code=r.Code,Created=r.Created,Updated=r.Updated,Author=r.Author,
            Name=r.Name,Dharma=r.Dharma,Link=r.Link,Relation=r.Relation,Guest=r.Guest,
            Phone=r.Kind=="member"?LastFour(r.Phone):null,Land=r.Kind=="member"?LastFour(r.Land):null,
            Day=person?null:r.Day,End=person?null:r.End,Time=person?null:r.Time,Place=person?null:r.Place,
            State=r.State,Category=r.Category,EventId=r.EventId,SpiritId=r.SpiritId,RequestId=r.RequestId,
            Flow=r.Flow,Method=r.Method,Amount=r.Amount,OpeningPaid=r.OpeningPaid,
            OriginId=r.OriginId,OriginHash=r.OriginHash,SourceHash=r.SourceHash,SourceHeld=r.SourceHeld,
            ReviewNote=r.ReviewNote==null?null:"대조 기록",LegacyDue=r.LegacyDue,LegacyEventNo=r.LegacyEventNo,
            LegacyEventType=r.LegacyEventType,LegacyEventYear=r.LegacyEventYear,LegacyAccount=r.LegacyAccount,
            LegacyClose=r.LegacyClose,NumberFrom=r.NumberFrom,NumberTo=r.NumberTo,Participants=r.Participants,
            Series=r.Series,Sequence=r.Sequence,RenewedFrom=r.RenewedFrom,PaperRef=r.PaperRef,
            Closed=r.Closed,AccountNumber=r.AccountNumber,Budgets=r.Budgets,BudgetYear=r.BudgetYear
        };
    }
}
