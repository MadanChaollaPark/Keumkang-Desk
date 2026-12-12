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
 const digits=(r.phone||r.land||'').replace(/\D/g,'');
 return [r.code,r.dharma,r.link?'대주 '+person(r):'대주',digits.length>=4?'전화 끝번호 '+digits.slice(-4):''].filter(Boolean).join(' · ')
}
function counterPage(){
 if(!S.counter||S.counter.instance!==S.instance)resetCounter();
 const c=S.counter,r=counterPerson(),read=S.status.network.viewOnly;
 const stage=c.done?3:r?2:1;
 const top=`<div class="counterTop"><div><div class="eyebrow">${esc(S.status.operatorName||'주 PC')}　·　${esc(koreanDate(S.today))}</div><h1>간편 창구</h1></div>
 <div class="actions">${stage>1?btn('처음으로','counterReset','refresh'):(S.status.demo?'':btn('바로가기','shortcut','screen','','counter'))+btn('종이 접수','paperMenu','book')}${goLink('오늘의 종무','home')}</div></div>
 <ol class="counterSteps">${['신청자 찾기','업무와 금액 확인','저장 완료'].map((s,i)=>`<li class="${stage===i+1?'here':stage>i+1?'passed':''}" ${stage===i+1?'aria-current="step"':''}><b>${i+1}</b>${s}</li>`).join('')}</ol>`;
 const wrap=body=>`<div class="counterPage">${top}${paperWork()}${body}</div>`;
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
 <div class="counterHelp"><p>${read?'조회만 가능한 창구입니다.':'아직 장부에 없는 분인가요?'}</p><div class="actions">${read?'':btn('신도 등록','new','addUser','','member')+btn('이름만 입력','counterGuest','plus','soft')}</div></div>
 </section>`);
 const pending=r.guest?[]:rows('request').filter(t=>t.link===r.id&&balance(t)>0&&!scheduled(t));
 return wrap(`<section class="panel counterBox">
 <div class="counterName"><span class="chip green">${ico('people',23)}</span><div class="grow"><h2>${esc(r.name)}</h2><p>${esc(counterCaption(r))}</p></div>
 ${r.id?btn('상세 정보','detail','book','',r.id):''}${btn('다른 분 찾기','counterReset','search')}</div>
 ${read?'<p class="note">조회만 가능한 창구입니다.</p>':`<div class="counterJobs">
 <button type="button" data-fn="counterJoin">${ico('flame',27)}<span><strong>기도 · 행사 접수</strong><small>신청과 입금을 함께 저장</small></span>${ico('right')}</button>
 <button type="button" data-fn="counterGift">${ico('wallet',27)}<span><strong>시주 받기</strong><small>시주 · 불전 수입 입력</small></span>${ico('right')}</button>
 </div>`}
 ${r.id?`<div class="counterDue"><h3>미납금 입금　${badge(fmt(pending.length)+'건','sand')}</h3>
 ${pending.length?pending.map(t=>`<div class="dueCard"><div class="grow">${rowButton(t)}<p>${esc(t.day)} · ${esc(t.code)}${t.place?' · '+esc(t.place)+'번':''}</p></div><strong>${won(balance(t))}</strong>
 ${read||needsReview(t)?btn(needsReview(t)?'대조 필요':'상세 보기','detail','book','',t.id):monthly(t)?btn('수납표','monthSheet','calendar','',t.id):btn('입금','counterPay','coins','primary',t.id)}</div>`).join(''):'<p class="note">현재 해주에 입금할 미납금이 없습니다.</p>'}
 </div>`:''}</section>`)
}
function findCounterPerson(input){
 const q=input.value.trim(),out=$('#counterMatches');
 out.hidden=!q;if(!q){out.replaceChildren();updateSuggestions(input);return}
 const matches=matchPeople('member',q,10);
 out.innerHTML=matches.map(r=>`<button type="button" data-fn="counterChoose" data-arg="${r.id}"><b>${esc(r.name)}</b>
  <span>${esc(counterCaption(r))}</span>${ico('right',18)}</button>`).join('')||
  '<p class="note">일치하는 신도가 없습니다. 다른 이름이나 번호로 찾아보세요.</p>';
 updateSuggestions(input)
}
actions.counterReset=()=>{go('counter');$('#counterFind')?.focus()};
actions.counterChoose=id=>{
 if(!find(id))return;
 S.counter={instance:S.instance,id,paper:S.counter?.paper};paintPage();$('#page').focus({preventScroll:true})
};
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
 const heading=join?'기도 · 행사 접수':gift?'시주 받기':'미납금 입금';
 const slip=S.counter?.paper,workingDay=slip?.day||S.today;
 const available=rows('event').filter(e=>(e.end||e.day)>=workingDay).sort((a,b)=>a.day.localeCompare(b.day));
 const amount=prev?.amount??(target?balance(target):'');
 const choices=gift?['시주','불전','기타 수입']:['기도','축원','연등','인등','천도재','기타'];
 const html=`<div class="counterIdentity"><h3>${esc(member.name)}</h3><span>${esc(counterCaption(member))}</span></div>
 <div class="formgrid">
 ${join?select('행사 선택','quickEvent',prev?.eventId||'',[['','직접 입력 · 개별 기도'],...available.map(r=>[r.id,r.name+' · '+r.day+' · '+won(r.amount)])],true):''}
 ${target?`<p class="note wide"><b>${esc(target.name)}　${esc(target.code)}</b><br>남은 미납금　${won(balance(target))}</p>`:
  select('구분','category',prev?.category||choices[0],choices)+field(gift?'시주 내용':'접수 내용','name',prev?.name||choices[0],'text',{required:true})}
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
   }else if(reset){f.category.value=choices[0];f.name.value=choices[0];f.amount.value=''}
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
function reviewCounter(heading,member,cmd){
 const {mode,amount,name,method,day,paid:deposit}=cmd,received=mode==='join'?deposit:amount;
 const remaining=mode==='join'?amount-received:mode==='pay'?cmd.due-amount:0;
 const related=mode==='pay'?[]:rows(mode==='gift'?'ledger':'request').filter(r=>r.day===day&&r.amount===amount&&
   (r.link||'')===cmd.id&&(r.guest||null)===cmd.guest&&r.name===name&&r.eventId===cmd.eventId&&!r.requestId&&(mode!=='gift'||r.flow==='in'));
 const summary=[['신청자',member.name],['내용',name],['날짜',day],...(mode==='join'?[['동참금',won(amount)]]:[]),
  ['지금 받은 금액',won(received)+(received?' · '+method:'')],...(mode==='gift'?[]:[['남은 미납',won(remaining)]])];
 if(cmd.paperRef)summary.unshift(['종이 접수번호',cmd.paperRef]);
 if(cmd.place)summary.push(['배정할 번호',cmd.place]);
 if(cmd.intention)summary.push(['축원 내용',cmd.intention]);
 if(cmd.note)summary.push(['메모',cmd.note]);
 const duplicate=related.length?`<p class="note warn">이 날짜에 같은 내용과 금액으로 저장된 내역이 ${fmt(related.length)}건 있습니다. ${esc(related.slice(0,4).map(x=>x.code).join(', '))}</p>
  <label class="agree"><input type="checkbox" name="additional" required>이미 저장한 내역과 다른 건임을 확인했습니다.</label>`:'';
 cmd.picks=related.map(x=>({id:x.id,rev:x.rev}));
 formLayer(heading+' 확인',`<div class="counterCheck">${summary.map(([k,v])=>`<span>${esc(k)}</span><b>${esc(v)}</b>`).join('')}</div>${duplicate}
 <label class="agree"><input name="confirmed" type="checkbox" required>신청자와 실제로 받은 금액이 맞습니다.</label>
 <button id="counterEdit" class="btn" type="button">${ico('edit')}다시 입력</button>`,'확인하고 저장',async(d,form)=>{
  const back=form.querySelector('#counterEdit');back.disabled=true;
  let result;
  try{result=await api('work',cmd)}
  catch(err){
   if(!err.status||err.status>=500){
    throw Error('저장 여부를 확인하지 못했습니다. 새로 입력하지 마세요. 연결 후 이 화면에서 같은 저장 버튼을 다시 누르면 이전 요청 번호로 확인합니다.')
   }
   back.disabled=false;throw err
  }
  if(form.isConnected)closeLayer(true);
  S.counter={instance:S.instance,paper:S.counter?.paper,done:{id:result.id,code:result.code,person:member.name,label:name,received}};
  try{await sync(true)}catch{}
  if(S.page==='counter')draw();else toast('저장되었습니다. 거래 목록을 확인하세요.')
 },'counterEntry');
 S.dirty=true;
 $('#counterEdit').onclick=()=>counterEntry(mode,find(cmd.requestId),cmd)
}
