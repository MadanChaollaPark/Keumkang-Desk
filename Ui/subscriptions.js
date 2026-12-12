'use strict';
const monthly=r=>r?.kind==='request'&&r.series?.startsWith('month:');
const scheduled=r=>monthly(r)&&r.day>S.today&&balance(r)>0;
const currentDue=r=>scheduled(r)?0:balance(r);
const monthlyRows=r=>rows('request').filter(x=>x.series===r.series).sort((a,b)=>a.sequence-b.sequence);
actions.subscribe=id=>{
 const key=nonce(),member=find(id),linked=rows('event').filter(x=>!x.numberFrom);
 formLayer('정기 접수',`<p class="note">회비나 정기 불사를 납부월별로 등록합니다. 실제 입금은 수납표에서 따로 처리합니다.</p>
 <div class="formgrid">
 ${picker('납부 신도 찾기','link','member',member?.id)}
 ${select('등록 행사 (번호 배정이 없는 행사)','eventId','',[['','직접 입력'],...linked.map(x=>[x.id,x.name+' · '+x.day])],true)}
 ${field('접수 제목','name','정기 회비','text',{required:true})}
 ${select('구분','category','회비',kinds)}
 ${field('첫 납부일','day',S.today,'date',{required:true})}
 ${field('개월 수','months',12,'number',{required:true,attr:'min="1" max="36" step="1"'})}
 ${field('매월 납부 금액','amount','','money',{min:1,required:true,wide:true})}
 ${field('축원 내용','intention','','area',{wide:true,limit:1200,lines:2})}
 </div><p id="subscriptionPreview" class="note"></p>
 <span class="hint">해당 날짜가 없는 달은 말일에 납부합니다. 납부일이 오지 않은 금액은 미납 합계에서 제외합니다.</span>`,
 '등록하고 수납표 열기',async d=>{
  const person=find(d.get('link')),ev=linked.find(x=>x.id===d.get('eventId'));
  if(!person)throw Error('납부 신도를 검색하고 목록에서 선택하세요.');
  const result=await workDone({op:'subscribe',nonce:key,id:person.id,rev:person.rev,eventId:ev?.id,eventRev:ev?.rev,
   name:d.get('name'),category:d.get('category'),amount:Number(d.get('amount')),months:Number(d.get('months')),day:d.get('day'),intention:d.get('intention')},'정기 접수를 등록했습니다.',false);
  actions.monthSheet(result.id)
 },'');
 function preview(){
  const day=$('#field-day').value,n=Number($('#field-months').value),a=Number($('#field-amount').value);
  const el=$('#subscriptionPreview');
  if(!day||!Number.isInteger(n)||n<1||n>36||a<1){el.textContent='첫 납부일과 개월 수, 매월 납부할 금액을 입력하세요.';return}
  let first=localDate(day),last=localDate(day);
  last.setMonth(first.getMonth()+n,0);last.setDate(Math.min(first.getDate(),last.getDate()));
  el.textContent=day+' ~ '+iso(last)+'　·　'+n+'개월　합계 '+won(n*a)
 }
 $('#field-eventId').onchange=ev=>{
  const item=linked.find(x=>x.id===ev.target.value);
  if(item){$('#field-name').value=item.name;$('#field-category').value=item.category||'회비';$('#field-amount').value=item.amount||''}
  $('#field-name').readOnly=!!item;$('#field-category').disabled=!!item;preview()
 };
 $('#utility').addEventListener('input',preview);preview()
};
actions.monthSheet=id=>{
 const r=find(id);if(!monthly(r))return;
 const all=monthlyRows(r),due=all.filter(x=>currentDue(x)>0),canWrite=!S.status.network.viewOnly&&!S.status.network.counterOnly;
 const amount=sum(all),current=sum(due,balance),upcoming=sum(all.filter(scheduled),balance);
 const stamp=person(r)+' · '+r.name;
 const summary=`<div class="slotStatus"><b>${esc(stamp)}</b><span class="grow"></span>${badge('현재 미납 '+won(current),'sand')}${badge('납부 예정 '+won(upcoming),'blue')}</div>
 <p class="hint">총 ${all.length}회　·　약정 ${won(amount)}　·　입금 ${won(sum(all,paid))}</p>`;
 const table=`<div class="scroll monthTable"><table><thead><tr><th>회차</th><th>납부일</th><th class="num">납부액</th><th class="num">입금액</th><th class="num">남은 금액</th><th>상태</th></tr></thead>
 <tbody>${all.map(x=>`<tr data-fn="detail" data-arg="${x.id}"><td>${rowButton(x,x.sequence+'회')}</td><td>${esc(x.day)}</td>${moneyCell(x.amount)}${moneyCell(paid(x))}${moneyCell(balance(x))}<td>${paymentStatus(x)}</td></tr>`).join('')}</tbody></table></div>`;
 const canCancel=S.status.admin&&all.some(x=>x.day>S.today&&!paid(x));
 showLayer('월별 수납표',summary+table+'<p class="hint">해당 월을 누르면 상세 내역과 개별 입금을 볼 수 있습니다.</p>',
 btn('닫기','close')+'<span class="grow"></span>'+(canCancel?btn('향후 중단','endMonths','','dangerText',id):'')+btn('수납표 인쇄','printMonths','print','',id)+
 (canWrite&&current+upcoming>0?btn('여러 달 입금','payMonths','coins','primary',id):''),'largeModal')
};
actions.printMonths=id=>{
 const r=find(id),all=monthlyRows(r);
 paper('월별 수납표',`<h3>${esc(person(r))}　${esc(r.name)}</h3><p>${esc(S.today)} 기준　·　현재 미납 ${won(sum(all,currentDue))}　·　향후 잔액 ${won(sum(all.filter(scheduled),balance))}</p>`+
 gridPrint(['회차','납부일','납부액','입금액','남은 금액','구분'],all.map(x=>[x.sequence,x.day,won(x.amount),won(paid(x)),won(balance(x)),scheduled(x)?'예정':balance(x)?'미납':'완납'])),'listprint')
};
actions.payMonths=id=>monthWork(id,false);
actions.endMonths=id=>monthWork(id,true);
function monthWork(id,stop){
 const r=find(id),key=nonce(),source=monthlyRows(r).filter(x=>stop?x.day>S.today&&!paid(x):balance(x));
 const balances=new Map(source.map(x=>[x.id,balance(x)]));
 if(!source.length)return actions.monthSheet(id);
 const picks=()=>source.filter(x=>$('#pickMonth-'+x.id).checked).map(x=>({id:x.id,rev:x.rev,balance:balances.get(x.id)}));
 formLayer(stop?'향후 정기 접수 중단':'여러 달 입금',`<p class="note">${esc(person(r))}　·　${esc(r.name)}<br>${stop?'아직 납부일이 오지 않고 입금이 없는 회차만 중단합니다.':'선택한 달 중 가장 이른 납부일부터 차례로 입금합니다. 납부일 전에도 미리 받을 수 있습니다.'}</p>
 <div class="choicePanel"><div class="slotStatus"><label class="singleCheck"><input id="selectAllMonths" type="checkbox">모두 선택</label><span class="grow"></span><b id="pickedTotal"></b></div>
 <div id="pickMonths">${source.map(x=>`<label class="singleCheck"><input type="checkbox" id="pickMonth-${x.id}" ${!stop&&x.day<=S.today?'checked':''}>${x.sequence}회　${esc(x.day)} ${paymentStatus(x)}<span class="grow"></span>${won(balances.get(x.id))}</label>`).join('')}</div></div>
 ${stop?field('중단 사유','reason','','area',{limit:300,required:true}):`<div class="formgrid">${field('지금 받은 금액','paid','','money',{required:true,min:1,wide:true,max:35999999999964})}${field('입금일','paymentDay',S.today,'date',{required:true})}${select('결제 수단','method','현금',paymentWays)}</div>`}
 <label class="agree"><input type="checkbox" name="confirmed" required>${stop?'선택한 회차를 취소하고 중단 이력을 남깁니다.':'선택한 납부월과 받은 금액을 확인했습니다.'}</label>`,stop?'선택 회차 중단':'입금 저장',async d=>{
  const chosen=picks();if(!chosen.length)throw Error('처리할 회차를 선택하세요.');
  await workDone({op:stop?'cancelMonths':'collectMonths',nonce:key,id,rev:r.rev,picks:chosen,paid:Number(d.get('paid')||0),method:d.get('method'),paymentDay:d.get('paymentDay'),reason:d.get('reason')},stop?'정기 접수를 중단했습니다.':'입금을 저장했습니다.',false);
  const next=monthlyRows(r)[0];if(next)actions.monthSheet(next.id)
 },'');
 const summarize=()=>{
  const selected=picks(),total=sum(selected,x=>x.balance);
  $('#pickedTotal').textContent=selected.length+'회 · '+won(total);
  $('#selectAllMonths').checked=selected.length===source.length;$('#selectAllMonths').indeterminate=selected.length>0&&selected.length<source.length;
  if(!stop){$('#field-paid').value=total||'';$('#field-paid').max=total}
  $('[name=confirmed]').checked=false
 };
 $('#selectAllMonths').onchange=e=>{$$('#pickMonths input').forEach(x=>x.checked=e.target.checked);summarize()};
 $('#pickMonths').onchange=summarize;
 if(!stop)$('#field-paid').oninput=()=>{$('[name=confirmed]').checked=false};
 summarize()
}
