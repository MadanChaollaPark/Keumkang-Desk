'use strict';
// Read-only comparison across the two ledgers. Names, phone numbers, household
// membership and coincident amounts cannot establish that two people are the same.
function overlapButton(){
 if(!S.status.admin||!S.bridge&&!rows('history').some(r=>r.category==='이전 회계'))return '';
 return btn('두 장부 입금 대조','overlap','search','soft')
}
function incomePairs(start,end){
 const groups=new Map();let legacy=0,unlinked=0,priorCount=0,localCount=0;
 const inRange=day=>day&&(!start||start<=day)&&(!end||day<=end);
 const key=r=>r.link+'|'+r.day;
 for(const item of rows('ledger')){
  if(item.flow!=='in'||!inRange(item.day))continue;
  const member=find(item.link);
  if(member?.kind!=='member'){unlinked++;continue}
  localCount++;
  const id=key(item);
  if(!groups.has(id))groups.set(id,{member,day:item.day,local:[],prior:[]});
  groups.get(id).local.push(item)
 }
 for(const item of rows('history')){
  if(item.category!=='이전 회계'||item.flow==='out'||item.day&&!inRange(item.day))continue;
  if(item.flow!=='in'||item.reviewNote||item.amount<=0||!item.day||find(item.link)?.kind!=='member'){legacy++;continue}
  priorCount++;
  groups.get(key(item))?.prior.push(item)
 }
 const list=[];
 for(const g of groups.values()){
  if(!g.prior.length)continue;
  const amounts=new Set(g.prior.map(x=>x.amount));
  g.same=g.local.some(x=>amounts.has(x.amount));g.a=exactSum(g.prior);g.b=exactSum(g.local);
  g.candidate=g.same||g.a===g.b;
  g.label=g.same?'같은 입금액 있음':g.candidate?'하루 합계 같음':'같은 날 입금';
  list.push(g)
 }
 list.sort((a,b)=>Number(b.candidate)-Number(a.candidate)||b.day.localeCompare(a.day)||byPlace.compare(a.member.code,b.member.code));
 return {list,legacy,unlinked,priorCount,localCount}
}
function evidenceLines(g,key,from=0){
 const items=g[key],other=key==='prior'?g.local:g.prior;
 const label=key==='prior'?'금강 이전 회계':'해주 수입',total=key==='prior'?g.a:g.b;
 const size=30,part=items.slice(from,from+size);
 const common=new Set(other.map(x=>x.amount));
 return `<h3>${label} · ${fmt(items.length)}건 · ${exactWon(total)}</h3>
  <div class="scroll"><table><thead><tr><th>해주 번호</th><th>항목</th><th>수단</th><th class="num">입금액</th></tr></thead>
  <tbody>${part.map(x=>`<tr><td>${rowButton(x,x.code)}</td>${cell(x.name)}${cell(x.method||'미확인')}<td class="num">${common.has(x.amount)?badge('양쪽 금액','sand')+' ':''}${exactWon(x.amount)}</td></tr>`).join('')}</tbody></table></div>
  ${items.length>size?`<div class="pagebar"><button class="btn mini" type="button" data-line="${from-size}" ${from?'':'disabled'}>앞 내역</button>
  <span>${fmt(from+1)} ~ ${fmt(from+part.length)} / ${fmt(items.length)}</span>
  <button class="btn mini" type="button" data-line="${from+size}" ${from+size>=items.length?'disabled':''}>뒤 내역</button></div>`:''}`
}
function evidencePair(g,index){
 return `<details class="overlapPair" data-pair="${index}"><summary>${badge(g.label,g.candidate?'sand':'')}<b>${esc(g.day)}　${esc(g.member.name)}</b>　${esc(g.member.code)}
  <span>금강 ${exactWon(g.a)} · 해주 ${exactWon(g.b)}</span></summary>
  <section data-side="prior">${evidenceLines(g,'prior')}</section><section data-side="local">${evidenceLines(g,'local')}</section></details>`
}
actions.overlap=async()=>{
 if(!S.status.admin)return;
 const instance=S.instance;
 showLayer('두 장부 입금 대조',`<div id="overlap">
 <p class="note warn">같은 신도에게 연결된 같은 날짜의 입금만 대조합니다. 금액이 같아도 별도 시주일 수 있습니다. 원장과 확인서를 대조하세요. 이 화면은 거래를 합치거나 취소하지 않습니다.</p>
 <div class="formgrid">${field('거래 시작일','overlapFrom','','date')}${field('거래 종료일','overlapTo','','date')}
 ${field('이름 또는 해주 신도번호','overlapWho','','search')}${select('표시 범위','overlapView','match',[['match','같은 금액 또는 같은 하루 합계'],['all','금액이 달라도 같은 날 모두']])}</div>
 <div id="overlapSummary" aria-live="polite"></div>
 <div id="overlapHits"></div>
 </div>`,btn('닫기','close')+'<button id="overlapRead" class="btn" type="button">다시 대조</button><button id="overlapPrint" class="btn primary" type="button" disabled>이 쪽 인쇄</button>','broad');
 const panel=$('#overlap'),box=$('#overlapHits'),overview=$('#overlapSummary'),readButton=$('#overlapRead'),printButton=$('#overlapPrint');
 let result,version,offset=0,section=[],visible=[],loading=false,caption='';
 const size=15;
 box.onclick=e=>{
  const button=e.target.closest('[data-line]');if(!button||button.disabled)return;
  const target=button.closest('section'),g=section[Number(button.closest('[data-pair]').dataset.pair)];
  target.innerHTML=evidenceLines(g,target.dataset.side,Number(button.dataset.line));target.scrollIntoView({block:'start'})
 };
 function drawPairs(reset=true){
  panel.parentNode.querySelector('.alert').hidden=true;if(reset)offset=0;
  const term=$('#field-overlapWho').value.trim().normalize().toLowerCase(),all=$('#field-overlapView').value==='all';
  visible=(result?.list||[]).filter(x=>(all||x.candidate)&&(!term||x.member.name.toLowerCase().includes(term)||x.member.code.toLowerCase().includes(term)));
  section=visible.slice(offset,offset+size);printButton.disabled=loading||!section.length;
  if(!result){box.replaceChildren();overview.replaceChildren();return}
  const note=ledgerScopeNote()||(!S.bridge?'연결 정보가 없는 이전 자료입니다. 원본 범위를 확인하세요.':'');
  const b=S.bridge;
  caption=(result.from||'처음')+' ~ '+(result.to||'최근')+' · '+(all?'같은 날 모두':'금액 일치')+' · '+(term?'검색 결과 · ':'')+fmt(visible.length)+'묶음';
  overview.innerHTML=`<p class="hint">${esc(caption)} · 신도 한 명의 하루를 한 묶음으로 셉니다. 날짜를 알 수 없는 금강 입금도 비교 제외 건수에 들어갑니다.</p>
  <p class="hint">금강 수입 ${fmt(result.priorCount)}건 · 해주 수입 ${fmt(result.localCount)}건 대조　|　비교 제외　금강 ${fmt(result.legacy)}건 · 해주 미연결 ${fmt(result.unlinked)}건</p>
  <p class="hint">${b?'금강 마지막 읽기 '+esc(b.at)+' · ':''}해주 변경 이력 ${fmt(version)}건 기준</p>
  ${note?`<p class="note warn">${esc(note)}</p>`:''}
  ${b&&(b.absent||b.skipped||b.held)?'<p class="note warn">금강에서 빠졌거나 보류된 자료가 있어 이전 상태가 포함될 수 있습니다.</p>':''}`;
  if(!section.length){box.innerHTML=empty('조건에 맞는 입금 묶음이 없습니다.','search','금강 원본 범위, 해주 신도 연결, 일자와 동명이인을 따로 확인하세요.');return}
  box.innerHTML=section.map(evidencePair).join('')+`<div class="pagebar">
   <button type="button" class="btn mini" id="pairPrev" ${offset?'':'disabled'}>이전</button>
   <span>${fmt(offset+1)} ~ ${fmt(offset+section.length)} / ${fmt(visible.length)}</span>
   <button type="button" class="btn mini" id="pairNext" ${offset+size<visible.length?'':'disabled'}>다음</button></div>`;
  const step=n=>{offset+=n;drawPairs(false);overview.scrollIntoView({block:'start'})};
  $('#pairPrev').onclick=()=>step(-size);$('#pairNext').onclick=()=>step(size)
 }
 function group(){
  const from=$('#field-overlapFrom').value,to=$('#field-overlapTo').value;
  if(from&&to&&from>to){result=null;drawPairs();problem(Error('거래 기간을 확인하세요.'));return}
  version=S.version;result={...incomePairs(from,to),from,to};drawPairs()
 }
 async function load(print){
  if(loading)return;
  loading=true;printButton.disabled=readButton.disabled=true;panel.inert=true;
  try{
   await sync();
   if(!panel.isConnected||S.instance!==instance||!S.status.admin)return;
   if(!print||version!==S.version){
    group();
    if(print)problem(Error('장부가 바뀌어 다시 대조했습니다. 원장과 비교한 뒤 인쇄하세요.'));
    return
   }
   const line=section.map(g=>[g.day,g.member.code,g.label,fmt(g.prior.length)+'건',precise(g.a),fmt(g.local.length)+'건',precise(g.b)]);
   paper('두 장부 입금 대조표',`<p>${esc(bookNumber())} · ${esc(caption)} · ${offset+1} ~ ${offset+section.length}번째</p>
    <p>해주 이력 ${fmt(version)}건 기준 · 단위 원 · 연결된 신도와 날짜 기준입니다. 원본 범위와 누락, 동명이인을 따로 확인하세요.</p>
    ${gridPrint(['거래일','신도번호','확인 사항','금강','금강 합계','해주','해주 합계'],line)}
    <p>내부 대조용입니다. 같은 금액이 두 번 수납되었다는 뜻은 아닙니다. 원장과 실제 입금을 대조하기 전에는 취소하지 마세요.</p>`,'listprint')
  }catch(e){if(panel.isConnected){result=null;drawPairs();problem(e)}}
  finally{loading=false;readButton.disabled=false;printButton.disabled=!section.length;panel.inert=false}
 }
 $('#field-overlapFrom').onchange=group;$('#field-overlapTo').onchange=group;
 $('#field-overlapWho').oninput=()=>drawPairs();$('#field-overlapView').onchange=()=>drawPairs();
 readButton.onclick=()=>load(false);printButton.onclick=()=>load(true);await load(false)
};
