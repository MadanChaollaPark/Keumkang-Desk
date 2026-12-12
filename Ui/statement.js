'use strict';
// Receipts are derived from actual income entries. Do not count a request's
// opening credit, other participants or historical payment schedules as cash.
const statementKinds={local:'해주 수입',prior:'금강 수입',due:'해주 미납',carry:'인수 전 금강 미납',future:'납부 예정',review:'원본 대조'};
function statementData(personId,scope,from,to){
 const primary=find(personId);
 if(!primary||primary.kind!=='member')throw Error('신도를 다시 선택해 주세요.');
 if(from&&to&&from>to)throw Error('기간의 시작일과 종료일을 확인하세요.');
 const people=scope==='family'?household(primary):[primary];
 const ids=new Set(people.map(m=>m.id));
 const lines=[];
 function put(record,kind,amount,description,method){
  const m=find(record.link);
  if(!m||!ids.has(m.id))return;
  if(record.day&&((from&&from>record.day)||(to&&to<record.day)))return;
  lines.push({record,kind,amount,values:[record.day||'일자 미확인',m.name+' · '+m.code,statementKinds[kind],description,method,amount==null?'대조 필요':exactWon(amount)]})
 }
 for(const x of rows('ledger')){
  if(x.flow==='in'&&ids.has(x.link))put(x,'local',x.amount,x.name,x.method||'미확인')
 }
 for(const x of rows('request')){
  if(!ids.has(x.link))continue;
  if(needsReview(x))put(x,'review',null,x.name,'금강 변경');
  else if(balance(x)>0)put(x,scheduled(x)?'future':'due',balance(x),x.name,x.originId?'인수 후 잔액':scheduled(x)?'예정':'현재 잔액')
 }
 for(const x of rows('history')){
  if(!ids.has(x.link))continue;
  if(x.category==='이전 회계'){
   if(!x.flow||x.reviewNote||!x.day)put(x,'review',null,x.name,'금강 회계');
   else if(x.flow==='in')put(x,'prior',x.amount,x.name,x.method||'미확인')
  }else if(x.category==='이전 행사'&&!carried.has(x.id)){
   if(x.reviewNote||!x.day)put(x,'review',null,x.name,'금강 행사');
   else if(canCarry(x))put(x,'carry',x.legacyDue,x.name,'인수 전')
  }
 }
 lines.sort((a,b)=>(b.record.day||'').localeCompare(a.record.day||'')||b.record.rev-a.record.rev);
 const buckets=Object.entries(statementKinds).map(([kind,label])=>{
  const items=lines.filter(x=>x.kind===kind);
  return {kind,label,count:items.length,value:kind==='review'?fmt(items.length)+'건':exactWon(exactSum(items))}
 });
 return {primary,people,lines,buckets,
  stamp:JSON.stringify([S.instance,S.today,people.map(x=>[x.id,x.rev]),lines.map(x=>[x.record.id,x.record.rev,x.kind,x.amount])])}
}
actions.statement=id=>{
 const member=find(id);if(!member||member.kind!=='member')return;
 const family=household(member),head=family[0];
 showLayer('개인 · 가족 납부 내역',`<div class="statementName"><h3>${esc(member.name)} <small>${esc(member.code)}</small></h3>
 <span>대주 ${esc(head.name)}　·　${fmt(family.length)}명</span></div>
 <div class="slotFilters statementFilters">
 <select id="statementWho" aria-label="조회 대상"><option value="self">본인만</option>${family.length>1?'<option value="family">가족 전체</option>':''}</select>
 <input id="statementFrom" type="date" aria-label="시작일"><span>~</span><input id="statementTo" type="date" aria-label="종료일">
 <button type="button" class="btn mini" id="statementYear">올해</button><button type="button" class="btn mini" id="statementAll">전체 기간</button></div>
 ${ledgerScopeNote()?`<p class="note warn">${esc(ledgerScopeNote())}</p>`:''}
 <section id="statementResults"></section>
 <p class="hint">수입은 입금일, 미납과 예정은 접수일 기준입니다. 미납은 지금 남은 금액입니다. 신청자 기준으로 한 번만 계산하며, 인수 전 수납액과 일정을 해주 수입에 더하지 않습니다. 금강 삭제 거래는 제외합니다.</p>`,
 btn('신도 상세','detail','left','',id)+'<span class="grow"></span>'+
 (S.status.admin?'<button type="button" class="btn" id="statementExport">CSV</button><button type="button" class="btn soft" id="statementPrint">납부 내역 인쇄</button>':'')+
 btn('닫기','close'),'largeModal');
 const area=$('#statementResults'),who=$('#statementWho'),from=$('#statementFrom'),to=$('#statementTo');
 const headers=['날짜','신도 · 번호','구분','내용','수단 / 상태','금액'];
 let model,mode='',page=0;
 const capacity=45;
 const range=()=>!from.value&&!to.value?'전체 기간':[from.value||'처음',to.value||'마지막'].join(' ~ ');
 const result=()=>statementData(id,who.value,from.value,to.value);
 const filteredLines=()=>model.lines.filter(x=>!mode||x.kind===mode);
 function render(){
  const lines=filteredLines(),last=Math.max(1,Math.ceil(lines.length/capacity));
  page=Math.max(0,Math.min(last-1,page));
  area.innerHTML=`<div class="statementCards">${model.buckets.map(x=>`<button type="button" data-bucket="${x.kind}" aria-pressed="${mode===x.kind}"><span>${esc(x.label)}</span><strong>${esc(x.value)}</strong></button>`).join('')}</div>
   <div class="slotStatus"><button type="button" data-bucket="" class="btn mini" aria-pressed="${!mode}">전체 보기</button>
   <b>${esc(statementKinds[mode]||'모든 내역')} · ${fmt(lines.length)}건</b><span class="grow"></span>
   <button type="button" class="btn mini" id="statementPrev" ${page?'':'disabled'}>이전</button>${page+1} / ${last}
   <button type="button" class="btn mini" id="statementNext" ${page+1<last?'':'disabled'}>다음</button></div>
   ${lines.length?`<div class="scroll"><table><thead><tr>${headers.map(c=>'<th>'+esc(c)+'</th>').join('')}</tr></thead><tbody>
   ${lines.slice(page*capacity,(page+1)*capacity).map(x=>`<tr data-fn="detail" data-arg="${x.record.id}">${x.values.map((v,i)=>i===3?'<td>'+rowButton(x.record,v)+'</td>':cell(v,i===5?'num':'')).join('')}</tr>`).join('')}</tbody></table></div>`:empty('해당 내역이 없습니다.','book')}
   <p class="hint">항목을 누르면 상세 내용을 확인할 수 있습니다. 날짜가 없는 대조 항목은 모든 기간에 포함합니다.</p>`;
  area.querySelectorAll('[data-bucket]').forEach(el=>el.onclick=()=>{mode=mode===el.dataset.bucket?'':el.dataset.bucket;page=0;render()});
  $('#statementPrev').onclick=()=>{page--;render()};$('#statementNext').onclick=()=>{page++;render()}
 }
 function refresh(){
  try{
   model=result();
   if(model.primary.rev!==member.rev||household(model.primary)[0]?.rev!==head.rev)throw Error('신도 정보가 변경되었습니다. 신도 상세에서 다시 열어 주세요.');
   page=0;mode='';render()
  }
  catch(e){model=null;area.innerHTML='<p class="note warn">'+esc(e.message)+'</p>'}
 }
 who.onchange=from.onchange=to.onchange=refresh;
 $('#statementYear').onclick=()=>{from.value=S.today.slice(0,4)+'-01-01';to.value=S.today.slice(0,4)+'-12-31';refresh()};
 $('#statementAll').onclick=()=>{from.value='';to.value='';refresh()};
 async function exportReport(button,print){
  if(!model||!area.isConnected||!S.status.admin)return;
  button.disabled=true;
  try{
   const before=model.stamp;
   await sync(true);
   if(!area.isConnected||!S.status.admin)return;
   if(!S.connected||result().stamp!==before){refresh();throw Error('납부 내역이 바뀌었습니다. 다시 확인해 주세요.')}
   const records=filteredLines();if(!records.length||print&&records.length>1000)throw Error('내역이 없거나 인쇄 범위가 1,000건을 넘습니다. 기간을 조정하세요.');
   const title='납부 내역 · '+(statementKinds[mode]||'전체');
   const subject=who.value==='family'?model.people[0]:model.primary;
   const person=(who.value==='family'?'가족 전체 · 대주 ':'')+subject.name+' '+subject.code;
   const subtitle=person+'　·　'+range()+'　·　조회일 '+S.today;
   const sums=model.buckets.filter(x=>!mode||mode===x.kind).map(x=>[x.label,x.value]);
   const note='내부 대조용입니다. 영수증이 아닙니다. 입금일 기준 수입과 접수일 기준 현재 잔액을 구분합니다. '+ledgerScopeNote();
   if(print)paper(title,`<p>${esc(subtitle)}</p>${gridPrint(['항목','합계'],sums)}<p>${esc(note)}</p>${gridPrint(headers,records.map(x=>x.values))}`,'listprint');
   else textFile(csvText([[title],[subtitle],[note],...sums,[],headers,...records.map(x=>x.values)]),filename('납부_내역')+'.csv','text/csv')
  }catch(e){problem(e)}
  finally{button.disabled=false}
 }
 if(S.status.admin){
  $('#statementExport').onclick=e=>exportReport(e.currentTarget,false);
  $('#statementPrint').onclick=e=>exportReport(e.currentTarget,true)
 }
 refresh()
};
