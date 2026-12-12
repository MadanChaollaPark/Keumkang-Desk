'use strict';
function previousCounterItems(id){
 const open=[],held=[];
 for(const r of rows('history')){
  if(r.link!==id||r.category!=='이전 행사'||carried.has(r.id))continue;
  if(canCarry(r))open.push(r);
  else if(r.reviewNote)held.push(r)
 }
 return {open,held}
}
function previousStamp(){
 const b=S.bridge;
 if(!b)return '금강 자료 확인 전';
 if(b.mode==='file')return b.dumpedAt?'금강 백업 기준 '+b.dumpedAt:'금강 백업 날짜 미확인 · 읽은 시각 '+b.at;
 return '금강 DB 마지막 읽기 '+b.at
}
function balanceSourceCare(){
 const b=S.bridge;
 if(!b)return '';
 const when=b.mode==='db'?b.at:b.dumpedAt;
 const reason=S.sourceAttention?'금강 갱신 확인 필요':b.scope==='people'||!b.counts?.haengsa?
  '최근 반영에 금강 행사가 없습니다':!when?'금강 백업 날짜 미확인':b.lastDatedSource&&when<b.lastDatedSource?
  '이전보다 오래된 금강 자료':when.slice(0,10)!==S.today?'오늘 확인한 금강 자료가 아닙니다':'';
 if(!reason)return '';
 return `<p class="note warn wide sourceAttention"><b>${esc(reason)}</b>　이전 미납은 담당자와 원본을 대조한 뒤 받으세요.</p>`
}
function previousCounter(member,previous){
 if(!member?.id||S.status.demo)return '';
 const b=S.bridge,{open,held}=previous,hasItems=open.length||held.length;
 let note='';
 if(!b)note='이전 납부와 미납은 담당자에게 확인하세요.';
 else if(!fromKumgang(member))note='이 분은 금강 신도 번호에 연결되지 않았습니다.';
 else if(b.scope==='people'||!b.counts?.haengsa)note='최근 불러온 자료에 금강 행사 내역이 없습니다.';
 else if(b.held||b.absent||b.skipped)note='보류되거나 빠진 기록이 있어 이전 금액을 대조해야 합니다.';
 else if(b.scope!=='all')note=scopeLabel(b.scope);
 const title=open.length?'금강 미납 '+fmt(open.length)+'건 · '+exactWon(exactSum(open,r=>r.legacyDue)):'금강 행사 대조 필요';
 return `<section class="counterSource ${hasItems?'withPrevious':''}">
  <div class="grow">${hasItems?`<h3>${esc(title)}${held.length?'　'+badge('대조 '+fmt(held.length)+'건','sand'):''}</h3>
   <p class="sourceCare">해주에 새로 접수하지 마세요. 이전 미납은 원장과 대조한 뒤 이어받아야 합니다.</p>`:''}
   ${hasItems||rows('request').some(r=>r.originId&&r.link===member.id)?balanceSourceCare():''}
   <p>${esc(previousStamp())}${note?'　·　'+esc(note):''}</p></div>
  <div class="actions">${hasItems?btn('금강 미납 확인','previousCounter','book','soft',member.id):''}
   ${btn('납부 내역','statement','wallet','',member.id)}</div>
 </section>`
}
actions.previousCounter=id=>{
 const member=counterPerson();if(!member||member.id!==id||S.status.demo)return;
 const {open,held}=previousCounterItems(id),list=[...open,...held];
 const restricted=S.status.network.viewOnly||S.status.network.counterOnly;
 const pages=Math.max(1,Math.ceil(list.length/15));
 const render=index=>{
  const lines=list.slice(index*15,index*15+15);
  showLayer('금강 미납 확인',`<p class="note"><b>${esc(member.name)}</b>　${esc(counterCaption(member))}<br>${esc(previousStamp())}</p>${balanceSourceCare()}
   <p class="note warn">${restricted?'담당자에게 아래 금강 내역 번호를 알려 주세요. 주 PC에서 대조해 이어받은 뒤 이 창구에서 새로 고침을 누르세요.':
    '이전 접수일과 금액을 원장과 대조하세요. 이어받기를 마친 후 실제로 받은 돈만 해주 미납금에 입금하세요.'}</p>
   ${lines.map(r=>`<section class="dueCard"><div class="grow"><b>${esc(r.name)}</b>
    <p>내역 번호 ${esc(r.code)}　·　${esc(r.day||'날짜 미확인')}${r.place?'　·　'+esc(r.place)+'번':''}</p>
    <p>${r.reviewNote?esc(r.reviewNote):'동참금 '+won(r.amount)+'　·　이전 수납 '+won(r.amount-r.legacyDue)}</p></div>
    <strong>${r.reviewNote?'대조 필요':won(r.legacyDue)}</strong>
    ${btn('원본 보기','detail','book','',r.id)}
    ${!restricted&&canCarry(r)?btn('미납 이어받기','carry','right','primary',r.id):''}</section>`).join('')||empty('현재 이어받을 미납이 없습니다.')}
    ${pages>1?`<div class="pagebar"><button class="btn mini" id="carryBack" type="button" ${index?'':'disabled'}>이전</button> ${index+1} / ${pages} <button class="btn mini" id="carryForward" type="button" ${index+1<pages?'':'disabled'}>다음</button></div>`:''}`,
   btn('창구로 돌아가기','close')+btn('납부 내역','statement','wallet','',id),'broad counterPrior');
  if(pages>1){
   $('#carryBack').onclick=()=>render(index-1);
   $('#carryForward').onclick=()=>render(index+1)
  }
 };
 render(0)
};
function priorPaymentNote(target){
 if(!target?.originId)return '';
 return `${balanceSourceCare()}<p class="note wide">금강에서 이어받은 접수입니다. 동참금 ${won(target.amount)} 중 이전 수납분 ${won(target.openingPaid)}, 해주에서 받은 금액 ${won(localPaid(target))}입니다. 지금 받은 돈만 입력하세요.</p>`
}
