'use strict';
const byPlace=new Intl.Collator('ko',{numeric:true,sensitivity:'base'});
const sortByPlace=items=>items.slice().sort((a,b)=>byPlace.compare(a.place||'￿',b.place||'￿')||a.rev-b.rev);
const eventOptions=(except='')=>rows('event').filter(e=>e.id!==except).map(e=>[e.id,e.name+' · '+e.day]);
function eventFilter(){
 if(!rows('event').length)return '';
 return `<select class="tagSelector" data-range="event" aria-label="행사 선택">${opts([['','모든 행사'],...eventOptions()],S.event)}</select>`
}
actions.eventList=id=>go('request',{event:id});
function numberRangeFields(r){
 const config={attr:'min="1" max="999999" step="1" inputmode="numeric"',placeholder:'선택 사항'};
 return field('시작 번호','numberFrom',r.numberFrom,'number',config)+field('끝 번호','numberTo',r.numberTo,'number',config)+
 '<small class="wide hint">등번호나 위패 번호가 있는 행사라면 범위를 적어 주세요. 접수할 때 번호를 비워 두면 가장 작은 빈 번호를 배정합니다.</small>'
}
function updateSlotHint(e){
 const input=$('#field-place');if(!input)return;
 input.placeholder=e?.numberFrom?e.numberFrom+' ~ '+e.numberTo+'  ·  비우면 자동 배정':'';
 input.closest('label').querySelector('span').textContent=e?.numberFrom?'번호 · 빈칸은 자동 배정':'등번호 / 위패 번호'
}
function eventRequest(e,place=''){
 edit('request',{eventId:e.id,category:e.category,name:e.name,amount:e.amount,day:S.today,end:e.end>=S.today?e.end:'',place})
}
actions.slots=id=>{
 const e=find(id);if(!e?.numberFrom)return;
 const first=e.numberFrom,last=e.numberTo,count=last-first+1;
 const map=occupiedNumbers(e);
 let page=0,size=80,list=[];
 showLayer('번호표 · '+e.name,`<div class="slotStatus"><b>${fmt(first)} ~ ${fmt(last)}번</b>${badge('배정 '+fmt(map.size),'green')}${badge('빈 번호 '+fmt(count-map.size),'sand')}<span class="grow"></span>${btn('다시 조회','refreshSlots','refresh','mini',id)}</div>
 <div class="slotFilters"><input id="slotSearch" type="search" aria-label="번호 또는 신청자 검색" placeholder="번호 또는 신청자 검색"><select id="slotState" aria-label="배정 상태">${opts([['all','모든 번호'],['open','빈 번호'],['taken','배정된 번호'],['due','미납 있음']],'all')}</select></div>
 <p class="hint">${(S.status.network.viewOnly||S.status.network.counterOnly)?'배정된 번호를 누르면 접수 내역을 볼 수 있습니다.':'빈 번호를 누르면 접수 화면이 열립니다. 저장을 마치면 번호가 확정됩니다.'}</p><div class="slotGrid" id="slotGrid"></div>
 <div class="slotPager"><button type="button" id="slotPrev" class="btn mini">이전</button><span id="slotPage" aria-live="polite"></span><button type="button" id="slotNext" class="btn mini">다음</button></div>`,
 btn('행사로','detail','book','',id)+'<span class="grow"></span><button type="button" id="printSlots" class="btn">'+ico('print')+'번호표 인쇄</button>'+btn('일괄 접수','enroll','people','primary',id),'largeModal');
 const drawPage=()=>{
  const pages=Math.max(1,Math.ceil(list.length/size));
  $('#slotPrev').disabled=page===0;$('#slotNext').disabled=page+1>=pages;
  $('#slotPage').textContent=fmt(list.length)+'건　'+(page+1)+' / '+pages;
  $('#slotGrid').innerHTML=list.slice(page*size,page*size+size).map(n=>{
   const r=map.get(n);
   return `<button type="button" class="eventSlot ${!r?'free':r.kind==='history'?'reserved':balance(r)?'debt':'taken'}" ${!r&&(S.status.network.viewOnly||S.status.network.counterOnly)?'disabled':''} data-place="${n}"><b>${n}</b><span>${r?esc(person(r)):'빈 번호'}</span><small>${r?r.kind==='history'?'금강 번호':balance(r)?'미납':'완납':'　'}</small></button>`
  }).join('')||'<p class="hint">해당 번호가 없습니다.</p>'
 };
 function filter(){
  const q=$('#slotSearch').value.trim(),mode=$('#slotState').value;list=[];page=0;
  for(let n=first;n<=last;n++){
   const r=map.get(n);
   if(mode==='open'&&r||mode==='taken'&&!r||mode==='due'&&(!r||!rosterDebt(r)))continue;
   if(q&&!String(n).includes(q)&&(!r||!includes(r,q)))continue;
   list.push(n)
  }
  drawPage()
 }
 $('#slotSearch').oninput=filter;$('#slotState').onchange=filter;
 $('#slotPrev').onclick=()=>{page--;drawPage()};$('#slotNext').onclick=()=>{page++;drawPage()};
 $('#slotGrid').onclick=ev=>{
  const place=ev.target.closest('button')?.dataset.place;if(!place)return;
  const r=map.get(Number(place));if(r)details(r.id);else if(!(S.status.network.viewOnly||S.status.network.counterOnly))eventRequest(e,place)
 };
 $('#printSlots').onclick=()=>{
  if(!list.length||list.length>1000)return problem(Error('검색 조건으로 1 ~ 1,000개 번호를 선택하세요.'));
  paper(e.name+' · 번호표',gridPrint(['번호','신청자','접수일','금액','미납'],list.map(n=>{const r=map.get(n);return r?[n,(r.kind==='history'?'[금강] ':'')+person(r),r.day,won(r.amount),r.reviewNote&&r.kind==='history'?'대조':won(rosterDebt(r))]:[n,'빈 번호','','','']})),'listprint')
 };
 filter()
};
actions.refreshSlots=async id=>{await sync(true);draw();actions.slots(id)};
function enrollmentKey(r){
 if(r.spiritId)return 's'+r.spiritId;
 if(r.participants?.length>1)return 'f'+[...r.participants].sort().join(',');
 return r.link?'m'+r.link:'g'+(r.guest||'')
}
actions.enroll=id=>{
 const e=find(id);if(!e)return;
 const key=nonce(),checked=new Map();let matches=[],mode='each',page=0;
 const limit=40;
 const previous=eventOptions(id),groups=allGroups();
 const enrolled=rows('request').filter(r=>r.eventId===id);
 let reviewed=[];
 formLayer('일괄 접수 · '+e.name,`<div class="formgrid">
 ${select('접수 방법','mode','each',[['each','신도별 한 건씩'],['family','한 가족이 함께 한 건'],['spirits','영가별 한 건씩'],['renew','이전 행사에서 갱신']])}
 ${field('접수일','day',S.today,'date',{required:true})}</div>
 <div class="slotFilters"><input id="enrollSearch" type="search" autocomplete="off" placeholder="이름, 불명, 연락처 검색" aria-label="대상 검색">
 <select id="enrollGroup" aria-label="모임" ${groups.length?'':'hidden'}>${opts([['','모든 모임'],...groups],'')}</select>
 <select id="enrollPrev" aria-label="갱신할 행사" hidden>${opts(previous,previous[0]?.[0])}</select></div>
 <div class="choicePanel">
 <div class="slotStatus"><label class="singleCheck"><input type="checkbox" id="enrollAll">이 화면 모두 선택</label><span class="grow"></span><span id="enrollCount"></span>
 <button type="button" class="btn mini" id="enrollBack">이전</button><button type="button" class="btn mini" id="enrollNext">다음</button></div>
 <div id="enrollList"></div></div>
 <div class="choiceSummary"><div id="enrollChips"></div><button type="button" id="enrollClear" class="btn mini">선택 지우기</button></div>
 <div id="representative" hidden></div>
 <div class="formgrid">${field('한 건당 동참금','amount',e.amount||0,'money',{required:true})}
 ${field('한 건당 지금 받은 금액','paid',0,'money',{required:true})}
 ${select('결제 수단','method','현금',paymentWays)}${field('입금일','paymentDay',S.today,'date',{required:true})}
 ${field('공통 축원 내용','intention','','area',{wide:true,limit:1200,lines:2,placeholder:'갱신할 때 이 칸을 비우면 이전 축원 내용을 유지합니다.'})}</div>
 <p id="enrollTotal" class="note" aria-live="polite"></p>
 <div id="enrollReview" aria-live="polite" hidden></div>
 <label class="agree"><input type="checkbox" name="checked" required>선택한 대상과 금액을 확인했습니다. 이전 입금액은 옮기지 않습니다.</label>`,
 '일괄 접수하기',async d=>{
  if(!checked.size||checked.size>200)throw Error('한 번에 1 ~ 200명까지 선택해 주세요.');
  if(reviewed.length&&!d.has('additional'))throw Error('기존 내역과 별도 접수인지 확인하세요.');
  await workDone({op:'enroll',nonce:key,id,rev:e.rev,mode,enrollReview:reviewed.length?reviewed:undefined,day:d.get('day'),paymentDay:d.get('paymentDay'),amount:Number(d.get('amount')),paid:Number(d.get('paid')),method:d.get('method'),link:d.get('link')||null,intention:d.get('intention'),picks:[...checked.values()].map(r=>({id:r.id,rev:r.rev}))},'접수와 입금을 함께 저장했습니다.',false);
  details(e.id)
 },'largeModal');
 const label=r=>r.kind==='request'?person(r):r.name;
 const selected=()=>matches.slice(page*limit,page*limit+limit);
 const score=()=>{
  const n=mode==='family'?Number(checked.size>0):checked.size;
  $('#enrollTotal').textContent='선택 '+checked.size+'건　접수 '+n+'건　동참금 합계 '+won(n*Number($('#field-amount').value))+'　입금 합계 '+won(n*Number($('#field-paid').value))+(e.numberFrom?'　· 번호 자동 배정':'');
  const day=$('#field-day').value,amount=Number($('#field-amount').value);
  const keys=new Set(mode==='family'?(n?[enrollmentKey({participants:[...checked.keys()],link:$('#field-link')?.value})]:[]):
   [...checked.values()].map(r=>mode==='each'?'m'+r.id:mode==='spirits'?'s'+r.id:enrollmentKey(r)));
  const existing=keys.size?enrolled.filter(r=>r.day===day&&r.amount===amount&&keys.has(enrollmentKey(r))):[];
  reviewed=existing.map(r=>r.rev);
  const panel=$('#enrollReview');panel.hidden=!existing.length;
  panel.innerHTML=existing.length?`<div class="note warn"><strong>같은 행사·날짜·금액의 기존 접수 ${fmt(existing.length)}건</strong>
   <p>새로 접수하지 않을 분은 위에서 선택을 해제하세요.</p>
   <ul>${existing.map(r=>`<li>${esc(person(r))} · ${esc(r.code)}${r.place?' · '+esc(r.place)+'번':''}${r.spiritId?' · '+esc(find(r.spiritId)?.name):''}</li>`).join('')}</ul></div>
   <label class="agree"><input name="additional" type="checkbox" required>위 내역과 별개로 추가 접수하고 입금할 건입니다.</label>`:'';
  $('#utility [name=checked]').checked=false
 };
 function review(){
  const arr=[...checked.values()];
  $('#enrollChips').innerHTML=arr.map(r=>`<button type="button" data-remove="${r.id}">${esc(label(r))} ${ico('x',12)}</button>`).join('')||'<small>대상을 선택해 주세요. 한 번에 최대 200건</small>';
  const current=$('#field-link')?.value;
  $('#representative').hidden=mode!=='family'||!arr.length;
  $('#representative').innerHTML=mode==='family'&&arr.length?select('대표 신청자 · 같은 가구 안에서 한 명','link',current,arr.map(r=>[r.id,r.name+' · '+r.code])):'';
  const visible=selected(),node=$('#enrollAll');
  const count=visible.filter(r=>checked.has(r.id)).length;
  node.checked=count>0&&count===visible.length;node.indeterminate=count>0&&count<visible.length;node.disabled=!visible.length;
  score()
 }
 function drawPage(){
  $('#enrollCount').textContent=fmt(matches.length)+'건 · '+(page+1)+' / '+Math.max(1,Math.ceil(matches.length/limit));
  $('#enrollBack').disabled=page===0;$('#enrollNext').disabled=(page+1)*limit>=matches.length;
  $('#enrollList').innerHTML=selected().map(r=>`<label class="singleCheck"><input type="checkbox" value="${r.id}" ${checked.has(r.id)?'checked':''}><b>${esc(label(r))}</b><span>${esc([r.code,r.kind==='member'?r.phone||r.dharma:r.kind==='spirit'?person(r):r.place,r.kind==='member'?(r.link?person(r)+'의 가족':'대주'):r.kind==='request'?find(r.spiritId)?.name:''].filter(Boolean).join(' · '))}</span></label>`).join('')||'<p class="hint">선택 가능한 대상이 없습니다.</p>';
  $('#enrollList').scrollTop=0;review()
 }
 function filter(){
  const q=$('#enrollSearch').value.trim(),group=$('#enrollGroup').value,prev=$('#enrollPrev').value;
  const renewed=new Set(rows('request').filter(x=>x.eventId===id&&x.renewedFrom).map(x=>x.renewedFrom));
  matches=rows(mode==='spirits'?'spirit':mode==='renew'?'request':'member').filter(r=>(r.kind!=='member'||!group||memberTags(r).includes(group))&&(mode!=='renew'||r.eventId===prev&&!renewed.has(r.id))&&includes(r,q));
  page=0;drawPage()
 }
 $('#field-mode').onchange=ev=>{
  mode=ev.target.value;checked.clear();$('#enrollGroup').hidden=!groups.length||mode==='spirits'||mode==='renew';
  $('#enrollPrev').hidden=mode!=='renew';$('#enrollSearch').value='';filter()
 };
 $('#enrollSearch').oninput=filter;$('#enrollSearch').onkeydown=ev=>{if(ev.key==='Enter')ev.preventDefault()};
 $('#enrollGroup').onchange=filter;$('#enrollPrev').onchange=()=>{checked.clear();filter()};
 $('#enrollAll').onchange=ev=>{
  const visible=selected();for(const r of visible)if(ev.target.checked)checked.set(r.id,r);else checked.delete(r.id);
  drawPage()
 };
 $('#enrollList').onchange=ev=>{
  const id=ev.target.value;if(ev.target.checked)checked.set(id,selected().find(x=>x.id===id));else checked.delete(id);review()
 };
 $('#enrollClear').onclick=()=>{checked.clear();drawPage()};
 $('#enrollChips').onclick=ev=>{const b=ev.target.closest('[data-remove]');if(b){checked.delete(b.dataset.remove);drawPage()}};
 $('#enrollNext').onclick=()=>{page++;drawPage()};$('#enrollBack').onclick=()=>{page--;drawPage()};
 $('#field-paid').oninput=score;$('#field-amount').oninput=score;$('#field-day').oninput=score;
 $('#representative').onchange=score;$('#field-method').onchange=score;$('#field-paymentDay').oninput=score;
 filter()
};
