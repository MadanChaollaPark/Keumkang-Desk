'use strict';
function resetCounter(){
 S.counter={instance:S.instance}
}
function counterPerson(){
 const c=S.counter;
 if(!c||c.instance!==S.instance)return null;
 if(c.guest)return {name:c.guest,guest:true};
 return find(c.id)
}
function counterCaption(r){
 if(r.guest===true)return '이름 직접 입력';
 const mobile=phoneEnd(r.phone),land=phoneEnd(r.land);
 return [r.code,r.dharma,r.link?'대주 '+person(r):'대주',mobile?'전화 끝번호 '+mobile:'',land&&land!==mobile?'집전화 끝번호 '+land:''].filter(Boolean).join(' · ')
}
function counterPage(){
 if(!S.counter||S.counter.instance!==S.instance)resetCounter();
 const c=S.counter,r=counterPerson(),read=S.status.network.viewOnly;
 const stage=c.done?3:r?2:1;
 const top=`<div class="counterTop"><div><div class="eyebrow">${esc(S.status.operatorName||'주 PC')}　·　${esc(koreanDate(S.today))}</div><h1>간편 창구</h1>${S.status.network.counterOnly?'<p class="hint">신규 신도와 접수·수납을 등록합니다. 수정과 취소는 담당자에게 문의하세요.</p>':''}${S.status.network.maskContacts?'<p class="hint">연락처 가림 · 전화 끝 네 자리와 신도번호로 확인하세요. 동명이인은 주 PC에 문의하세요.</p>':''}</div>
 <div class="actions">${stage>1?btn('처음으로','counterReset','refresh'):(S.status.demo?'':btn('바로가기','shortcut','screen','','counter'))+btn('종이 접수','paperMenu','book')}${S.status.counterWatch&&!S.status.counterWatch.pending&&stage===1?btn('마지막 저장 확인','lastCounter','book'):''}${goLink('오늘의 종무','home')}</div></div>
 <ol class="counterSteps">${['신청자 찾기','업무와 금액 확인','저장 완료'].map((s,i)=>`<li class="${stage===i+1?'here':stage>i+1?'passed':''}" ${stage===i+1?'aria-current="step"':''}><b>${i+1}</b>${s}</li>`).join('')}</ol>`;
 const wrap=body=>`<div class="counterPage">${top}${paperWork()}${lessonGuide(r,c.done)}${body}</div>`;
 if(!S.connected)return wrap(`<section class="panel counterBox">${empty('주 PC에 연결할 수 없습니다.','screen','저장 여부를 확인할 때까지 다시 입력하지 마세요.')}${btn('다시 연결','refresh','refresh','primary')}</section>`);
 if(c.done){
  const saved=find(c.done.id);
  const payment=saved?.kind==='ledger'?saved:saved&&c.done.received?rows('ledger').find(x=>x.requestId===saved.id&&x.rev===saved.rev+1):null;
  return wrap(`<section class="panel counterBox counterComplete">
   <span class="counterSeal">${ico('check',33)}</span><h2>${saved?'저장했습니다':'저장 번호를 확인하세요'}</h2>
   <p>${esc(c.done.person)} · ${esc(c.done.label)}　<strong>${esc(saved?.code||c.done.code)}</strong></p>
   <div class="counterCheck"><span>받은 금액</span><b>${won(c.done.received)}</b>
    ${saved?.kind==='request'?`<span>미납금</span><b>${won(balance(saved))}</b>${saved.place?`<span>배정 번호</span><b>${esc(saved.place)}</b>`:''}`:''}
    ${saved?.requestId&&find(saved.requestId)?`<span>남은 금액</span><b>${won(balance(find(saved.requestId)))}</b>`:''}
   </div>${!saved?'<p class="note warn">이미 저장된 건입니다. 다시 입력하지 말고 주 PC에서 내역을 확인하세요.</p>':''}
   <div class="actions">${saved?btn('상세 보기','detail','book','',saved.id):''}${payment?btn('확인증 인쇄','print','print','',payment.id):''}${c.paper?btn('대조표','sheetReport','book')+btn('다음 줄 옮기기','enterSheet','right','primary'):btn('다음 분 접수','counterReset','right','primary')}</div>
  </section>`)
 }
 if(!r)return wrap(`<section class="panel counterBox">
 <h2>어느 분이 오셨나요?</h2><p>이름, 불명, 초성 또는 전화번호 끝 네 자리를 입력하세요.</p>
 <div class="counterSearch">${ico('search',25)}<input type="search" id="counterFind" role="combobox" aria-label="간편 창구 신청자 찾기" aria-controls="counterMatches" aria-expanded="false" aria-autocomplete="list" autocomplete="off" placeholder="이름 또는 1234"></div>
 <div id="counterMatches" role="listbox" aria-label="신청자 후보" hidden></div>
 ${S.directory?`<div class="refCounter">${btn('금강 임시 명부 조회','listFind','search','soft')}<small>${S.directory.headsOnly?'대주만 · ':''}전화·미납금 없음</small></div>`:''}
 <div class="counterHelp"><p>${read?'조회만 가능한 창구입니다.':'아직 장부에 없는 분인가요?'}</p><div class="actions">${read?'':btn('신도 등록',S.status.network.counterOnly?'counterSignup':'new','addUser','','member')+btn('이름만 입력','counterGuest','plus','soft')}</div></div>
 ${!lesson()&&!c.paper&&(S.status.demo||!S.status.sandbox)?`<div class="lessonStart">${lessonButton()}</div>`:''}
 </section>`);
 const previous=r.id&&!S.status.demo?previousCounterItems(r.id):null;
 const pending=r.guest?[]:rows('request').filter(t=>t.link===r.id&&(needsReview(t)||balance(t)>0&&!scheduled(t)));
 return wrap(`<section class="panel counterBox">
 <div class="counterName"><span class="chip green">${ico('people',23)}</span><div class="grow"><h2>${esc(r.name)}</h2><p>${esc(counterCaption(r))}</p></div>
 ${r.id?btn('상세 정보','detail','book','',r.id):''}${btn('다른 분 찾기','counterReset','search')}</div>
 ${previousCounter(r,previous)}
 ${read?'<p class="note">조회만 가능한 창구입니다.</p>':`<div class="counterJobs">
 <button type="button" data-fn="counterJoin">${ico('flame',27)}<span><strong>기도 · 행사 접수</strong><small>신청과 입금을 함께 저장</small></span>${ico('right')}</button>
 <button type="button" data-fn="counterGift">${ico('wallet',27)}<span><strong>시주 받기</strong><small>시주 · 불전 수입 입력</small></span>${ico('right')}</button>
 </div>`}
 ${r.id?`<div class="counterDue"><h3>미납금 입금　${badge(fmt(pending.length)+'건','sand')}</h3>
 ${pending.length?pending.map(t=>`<div class="dueCard"><div class="grow">${rowButton(t)}<p>${esc(t.day)} · ${esc(t.code)}${t.originId?' · 금강 이월':''}${t.place?' · '+esc(t.place)+'번':''}</p></div><strong>${needsReview(t)?'금강 변경':won(balance(t))}</strong>
 ${read||needsReview(t)?btn(needsReview(t)?'대조 필요':'상세 보기','detail','book','',t.id):monthly(t)?btn('수납표','monthSheet','calendar','',t.id):btn('입금','counterPay','coins','primary',t.id)}</div>`).join(''):previous?.open.length||previous?.held.length?'<p class="note warn">금강 미납 확인에서 원본을 대조하세요. 미납 이어받기를 마치면 여기에 입금 버튼이 표시됩니다.</p>':'<p class="note">현재 해주에 입금할 미납금이 없습니다.</p>'}
 </div>`:''}</section>`)
}
function findCounterPerson(input){
 const q=input.value.trim(),out=$('#counterMatches');
 out.hidden=!q;if(!q){out.replaceChildren();updateSuggestions(input);return}
 const matches=matchPeople('member',q,11,undefined,true);
 out.innerHTML=matches.slice(0,10).map(r=>`<button type="button" data-fn="counterChoose" data-arg="${r.id}"><b>${esc(r.name)}</b>
  <span>${esc(counterCaption(r))}</span>${ico('right',18)}</button>`).join('')||
  '<p class="note">일치하는 신도가 없습니다. 다른 이름이나 번호로 찾아보세요.</p>';
 if(matches.length>10)out.insertAdjacentHTML('afterbegin','<p class="note">10명까지만 표시합니다. 이름과 끝번호를 함께 입력해 보세요. 예) 김서윤 1000</p>');
 updateSuggestions(input)
}
actions.counterReset=()=>{go('counter');$('#counterFind')?.focus()};
actions.counterChoose=id=>{
 if(!find(id))return;
 S.counter={instance:S.instance,id,paper:S.counter?.paper};paintPage();$('#page').focus({preventScroll:true})
};
actions.counterSignup=()=>{if(S.status.network.counterOnly)actions.new('member')};
actions.counterGuest=()=>formLayer('이름만 입력',`<p class="note">신도 등록 없이 이번 접수에만 이름을 적습니다. 미납금을 나중에 받을 때는 기도 · 행사 접수 목록에서 이름으로 찾으세요.</p>${field('신청자 이름','guest','','text',{required:true})}`,'계속',async d=>{
 const guest=d.get('guest').trim();if(!guest)throw Error('이름을 입력하세요.');
 S.counter={instance:S.instance,guest,paper:S.counter?.paper};closeLayer(true);paintPage()
});
actions.counterJoin=()=>counterEntry('join');
actions.counterGift=()=>counterEntry('gift');
actions.counterPay=id=>counterEntry('pay',find(id));

function counterEntry(mode,target=null,prev=null){
 const member=counterPerson(),join=mode==='join',gift=mode==='gift';
 if(S.status.network.viewOnly||!member||!join&&!gift&&!target)return;
 const coaching=lessonEntry(member,mode,target);
 if(coaching)$('#message').className='';
 const heading=join?'기도 · 행사 접수':gift?'시주 받기':'미납금 입금';
 const slip=S.counter?.paper,workingDay=slip?.day||S.today;
 const available=rows('event').filter(e=>(e.end||e.day)>=workingDay).sort((a,b)=>a.day.localeCompare(b.day));
 const amount=prev?.amount??(target?balance(target):'');
 const choices=gift?['시주','불전','기타 수입']:['기도','축원','연등','인등','천도재','기타'];
 const html=`${coaching}<div class="counterIdentity"><h3>${esc(member.name)}</h3><span>${esc(counterCaption(member))}</span></div>
 <div class="formgrid">
 ${join?select('행사 선택','quickEvent',prev?.eventId||'',[['','직접 입력 · 개별 기도'],...available.map(r=>[r.id,r.name+' · '+r.day+' · '+won(r.amount)])],true):''}
 ${priorPaymentNote(target)}
 ${target?`<p class="note wide"><b>${esc(target.name)}　${esc(target.code)}</b><br>남은 미납금　${won(balance(target))}</p>`:
  select('구분','category',prev?.category||choices[0],choices)+field(gift?'시주 내용':'접수 내용','name',prev?.name||lesson()?.title||choices[0],'text',{required:true})}
 ${field(join?'동참금':'지금 받은 금액','amount',amount,'money',{required:true,min:join?0:1,max:target?balance(target):undefined})}
 ${join?field('지금 받은 금액','paid',prev?.paid??'','money',{required:true,placeholder:'미납이면 0'}):select('결제 수단','method',prev?.method||'현금',paymentWays)}
 <div class="wide counterKeys">${(join||target?[[join?'동참금 전액':'미납금 전액','all']]:[]).concat([['1만 원','10000'],['3만 원','30000'],['5만 원','50000'],['10만 원','100000']],join?[['전액 미납','0']]:[])
   .map(([text,value])=>`<button type="button" class="btn" data-quick="${value}">${text}</button>`).join('')}</div>
 ${join?select('결제 수단','method',prev?.method||'현금',paymentWays)+field('등번호 · 위패 번호','place',prev?.place||'','text',{placeholder:'선택 사항'})+
  field('축원 내용','intention',prev?.intention||'','area',{wide:true,limit:1200,lines:2}):''}
 ${field('메모','note',prev?.note||'','text',{wide:true,limit:400,placeholder:'선택 사항'})}</div>
 <p class="note counterPreview" id="quickPreview" aria-live="polite"></p>`;
 formLayer(heading,html,'금액 확인',async d=>{
  const e=find(d.get('quickEvent'));
  const amount=Number(d.get('amount')),paid=Number(d.get('paid')||0);
  if(paid>amount)throw Error('받은 금액이 동참금을 넘었습니다.');
  const cmd={op:'counter',nonce:nonce(),mode,day:workingDay,paperRef:slip?.code,amount,paid,method:d.get('method'),
   id:member.id||'',rev:member.rev||0,guest:member.guest?member.name:null,
   eventId:e?.id,eventRev:e?.rev,requestId:target?.id,requestRev:target?.rev,due:target?balance(target):undefined,
   category:e?.category||d.get('category'),name:(e?.name||target?.name||d.get('name')||'').trim(),place:d.get('place')?.trim()||null,
   intention:d.get('intention'),note:d.get('note')};
  if(!cmd.name)throw Error('내용을 입력하세요.');
  reviewCounter(heading,member,cmd)
 },'broad counterEntry');
 const form=$('#utility'),f=form.elements;
 function refresh(){
  const value=Number(f.amount.value||0),payment=join?Number(f.paid.value||0):value;
  const rest=join?value-payment:target?balance(target)-payment:0;
  $('#quickPreview').textContent=rest<0?'입금액이 너무 큽니다. 금액을 확인하세요.':`받은 금액 ${won(payment)}${gift?'':'　·　남은 금액 '+won(rest)}`
 }
 if(join){
  function choose(reset){
   const e=find(f.quickEvent.value);
   f.name.readOnly=f.amount.readOnly=!!e;f.category.disabled=!!e;
   if(e){
    if(![...f.category.options].some(o=>o.value===e.category))f.category.add(new Option(e.category||'행사',e.category||'행사'));
    f.category.value=e.category||'행사';f.name.value=e.name;f.amount.value=e.amount;
   }else if(reset){f.category.value=choices[0];f.name.value=lesson()?.title||choices[0];f.amount.value=''}
   if(reset){f.place.value='';f.paid.value=''}
   f.place.placeholder=e?.numberFrom?'비우면 자동으로 빈 번호 배정':'선택 사항';refresh()
  }
  f.quickEvent.onchange=()=>choose(true);choose(false)
 }
 if(!target)f.category.onchange=()=>{if(!f.name.value||choices.includes(f.name.value))f.name.value=f.category.value};
 form.querySelectorAll('[data-quick]').forEach(b=>b.onclick=()=>{
  const x=b.dataset.quick;
  (join?f.paid:f.amount).value=x==='all'?(join?f.amount.value:balance(target)):x;S.dirty=true;refresh()
 });
 form.addEventListener('input',refresh);refresh();if(prev)S.dirty=true
}
function similarEntries(item){
 const text=v=>String(v||'').trim().normalize();
 const name=text(item.name),guest=text(item.guest);
 return rows(item.kind).filter(r=>r.day===item.day&&r.amount===item.amount&&
  (r.link||'')===(item.link||'')&&(r.guest||'')===guest&&r.name===name&&
  (r.eventId||'')===(item.eventId||'')&&(item.kind!=='ledger'||r.flow===item.flow))
}
function reviewCounter(heading,member,cmd){
 const {mode,amount,name,method,day,paid:deposit}=cmd,received=mode==='join'?deposit:amount;
 const remaining=mode==='join'?amount-received:mode==='pay'?cmd.due-amount:0;
 const related=mode==='pay'?[]:similarEntries({kind:mode==='gift'?'ledger':'request',day,amount,name,
  link:cmd.id,guest:cmd.guest,eventId:cmd.eventId,flow:mode==='gift'?'in':undefined});
 const summary=[['신청자',member.name],['내용',name],['날짜',day],...(mode==='join'?[['동참금',won(amount)]]:[]),
  ['지금 받은 금액',won(received)+(received?' · '+method:'')],...(mode==='gift'?[]:[['남은 미납',won(remaining)]])];
 const carriedRequest=mode==='pay'&&find(cmd.requestId);
 if(carriedRequest?.originId)summary.splice(2,0,['금강 이월 · 이전 수납',won(carriedRequest.openingPaid)],['해주에서 받은 금액',won(localPaid(carriedRequest))]);
 if(cmd.paperRef)summary.unshift(['종이 접수번호',cmd.paperRef]);
 if(cmd.place)summary.push(['배정할 번호',cmd.place]);
 if(cmd.intention)summary.push(['축원 내용',cmd.intention]);
 if(cmd.note)summary.push(['메모',cmd.note]);
 const duplicate=related.length?`<p class="note warn">이 날짜에 같은 내용과 금액으로 저장된 내역이 ${fmt(related.length)}건 있습니다. ${esc(related.slice(0,4).map(x=>x.code).join(', '))}</p>
  <label class="agree"><input type="checkbox" name="additional" required>이미 저장한 내역과 다른 건임을 확인했습니다.</label>`:'';
 cmd.picks=related.map(x=>({id:x.id,rev:x.rev}));
 const coaching=lessonReview(cmd);
 formLayer(heading+' 확인',`${coaching}<div class="counterCheck">${summary.map(([k,v])=>`<span>${esc(k)}</span><b>${esc(v)}</b>`).join('')}</div>${duplicate}
 <label class="agree"><input name="confirmed" type="checkbox" required>신청자와 실제로 받은 금액이 맞습니다.</label>
 <button id="counterEdit" class="btn" type="button">${ico('edit')}다시 입력</button>`,'확인하고 저장',async(d,form)=>{
  const back=form.querySelector('#counterEdit');back.disabled=true;
  let result;
  const retry=S.status.counterWatch?.pending&&S.status.counterWatch.nonce===cmd.nonce;
  try{await updateCounterWatch('begin',cmd.nonce)}
  catch(err){
   back.disabled=false;
   try{S.status=await api('status');counterWatchBanner()}catch{}
   throw Error(err.status===409?err.message:'이 PC에서 확인 번호를 보관하지 못해 전송을 중지했습니다. 주 PC와 연결을 확인하세요.')
  }
  try{result=await api('work',cmd)}
  catch(err){
   if(!err.status||err.status>=500||retry){
    throw Error('저장 여부를 확인하지 못했습니다. 새로 입력하지 마세요. 연결 후 이 화면의 같은 저장 버튼으로 확인하세요. 창을 닫았다면 ‘마지막 저장 확인’을 누르세요.')
   }
   if([400,403,409,413,422,426].includes(err.status)){try{await updateCounterWatch('dismiss',cmd.nonce,true)}catch{}}
   back.disabled=false;throw err
  }
  try{await updateCounterWatch('confirmed',cmd.nonce,false,result.code)}catch{}
  if(form.isConnected)closeLayer(true);
  if(result.voided){await actions.lastCounter();return}
  lessonSaved(cmd,result);
  S.counter={instance:S.instance,paper:S.counter?.paper,done:{id:result.id,code:result.code,person:member.name,label:name,received}};
  try{await sync(true)}catch{}
  if(S.page==='counter')draw();else toast('저장되었습니다. 거래 목록을 확인하세요.')
 },'counterEntry');
 S.dirty=true;
 $('#counterEdit').onclick=()=>counterEntry(mode,find(cmd.requestId),cmd)
}

// Keep a request number on the desk, never a copy of a pending form. The
// confirmation path only reads the receipt associated with the original nonce.
async function updateCounterWatch(op,nonce,reviewed=false,code){
 const status=await api('counter-watch',{op,nonce,reviewed,code});
 S.status.counterWatch=status.marker||null;counterWatchBanner()
}
function counterWatchBanner(){
 $('#counterWatchBanner')?.remove();
 const mark=S.status?.counterWatch;
 if(!mark?.pending||!S.connected)return;
 $('#page')?.insertAdjacentHTML('afterbegin',`<div class="counterWatch note warn" role="status" id="counterWatchBanner">
  <div><strong>이 창구에서 저장을 확인할 건이 있습니다</strong>
  <p>${esc(mark.at)}　·　새로 입력하지 말고 먼저 주 PC에서 저장 번호를 확인하세요.</p></div>
  ${btn('마지막 저장 확인','lastCounter','search','primary')}</div>`)
}
actions.lastCounter=async()=>{
 S.status=await api('status');counterWatchBanner();
 const mark=S.status.counterWatch;
 if(!mark){toast('이 창구에 남아 있는 확인 번호가 없습니다.');return}
 const same=mark.book===S.instance;
 let proof=null;
 if(same)proof=await api('work',{op:'lookupCounter',nonce:mark.nonce});
 else if(!S.status.network?.viewOnly){
  // A previously paired counter must not disclose its old book ID or operation ID
  // to another host. A matching restored proof is indexed on the primary.
  const raw=new TextEncoder().encode('haeju-counter-v1|'+mark.book+'|'+mark.nonce);
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
  const restoreTag=Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
  proof=await api('work',{op:'lookupCounter',nonce:nonce(),restoreTag})
 }
 if(proof?.found){
  try{await sync(true)}catch{}
  const saved=find(proof.id),wasPayment=proof.kind==='ledger',expense=proof.spent!=null;
  const detail=`<p class="note ${proof.cancelled?'warn':''}">${proof.cancelled?'저장된 기록의 일부 또는 전부가 취소되었습니다. 주 PC에서 처리 내역을 확인하세요.':'주 PC에서 저장 번호를 확인했습니다. 같은 건을 다시 입력하지 마세요.'}</p>
   ${same?'':'<p class="note warn" id="restoredCounter">복원 장부에서 원래 저장 번호를 찾았습니다. 장부가 바뀌었으므로 원장과 실제 수납을 대조하고 확인하세요.</p>'}
   <div class="counterCheck" id="lastCounterProof">
    <span>저장 시각</span><b>${esc(proof.at)}</b>
    <span>${expense?'지출번호':wasPayment?'수납번호':'접수번호'}</span><b>${esc(proof.code)}</b>
    ${!wasPayment&&proof.paymentCode?`<span>수납번호</span><b>${esc(proof.paymentCode)}</b>`:''}
    ${saved?`<span>내용</span><b>${esc(person(saved))} · ${esc(saved.name)}</b>`:''}
    <span>${expense?'지출 금액':'받은 금액'}</span><b>${won(proof.spent??proof.received)}</b></div>
   <p class="hint">저장 당시의 결과입니다. 조회해도 새 거래가 생기지 않습니다.</p>`;
  showLayer('마지막 저장 확인',detail,(saved?btn('상세 보기','detail','book','',saved.id):'')+(S.status.network.viewOnly?'':btn('이 창구 저장 대조','trail','checklist'))+
   `<button class="btn primary" id="acknowledgeCounter" type="button">확인 완료</button>`,'narrow');
  const ack=$('#acknowledgeCounter');
  ack.onclick=async()=>{
   ack.disabled=true;
   try{await updateCounterWatch(same?'confirmed':'restored',mark.nonce,!same,proof.code);if(ack.isConnected){closeLayer(true);draw()}}
   catch(e){if(ack.isConnected)problem(e)}finally{ack.disabled=false}
  };return
 }
 const warning=same?'아직 주 PC가 확인해 준 저장 번호가 없습니다. 처리 중일 수 있습니다. 잠시 후 다시 조회하고 원장에서 신청자, 시각과 금액을 직접 대조하세요.':'확인 번호를 받은 장부와 현재 장부가 다릅니다. 원래 주 PC 또는 확인된 원장에서 실제 저장 내역을 대조하세요. 이전 버전이나 저장 전의 백업에는 확인 번호가 없습니다.';
 formLayer('주 PC 대조 필요',`<p class="note warn" id="counterUnresolved">${esc(warning)}</p>
 <p>이 창구에서 요청한 시각　<b>${esc(mark.at)}</b></p>
 <p>저장되지 않았다고 단정할 수 없습니다. 중복 입력하지 마세요.</p>
 ${same?btn('다시 조회','lastCounter','refresh','soft'):''}${S.status.network.viewOnly?'':btn('이 창구 저장 대조','trail','checklist')}
 <label class="agree"><input type="checkbox" required name="manualReview">주 PC의 원장과 받은 금액을 확인했습니다. 이 창구의 알림만 지웁니다.</label>`,
 '대조 후 알림 닫기',async(d,form)=>{
   if(!d.has('manualReview'))return;
   await updateCounterWatch('dismiss',mark.nonce,true);
   if(form.isConnected){closeLayer(true);draw();toast('알림을 닫았습니다. 장부는 그대로입니다.')}
 })
};
