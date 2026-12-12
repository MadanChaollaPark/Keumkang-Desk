'use strict';
const needsReview=r=>Boolean(r?.originId&&r.kind==='request'&&(!find(r.originId)||find(r.originId)?.sourceHeld||find(r.originId)?.sourceHash!==r.originHash));
const canCarry=r=>!!r&&r.kind==='history'&&r.category==='이전 행사'&&!r.reviewNote&&r.legacyDue>0&&r.legacyDue<=r.amount&&!carried.has(r.id);
function carrySummary(){
 const pending=rows('history').filter(canCarry),review=rows('request').filter(needsReview);
 return pending.length||review.length?`<div class="panel sourceLine">
  <span class="chip sand">${ico('coins',22)}</span><div class="grow"><h2>이전 미납 이어받기</h2>
  <p>금강 미납 ${fmt(pending.length)}건 · ${exactWon(exactSum(pending,r=>r.legacyDue))}　해주 대조 필요 ${fmt(review.length)}건</p></div>
  ${review.length?btn('대조 필요','mustReview','refresh'):''}${pending.length?btn('이전 미납 보기','legacyDue','book','soft'):''}</div>`:''
}
actions.legacyDue=()=>go('history',{filter:'pendingLegacy'});
actions.mustReview=()=>go('request',{filter:'review'});
async function workDone(payload,message,open=true){
 const result=await api('work',payload);
 closeLayer(true);await sync(true);draw();toast(message);
 if(open&&find(result.id))details(result.id);
 return result
}
actions.carry=id=>{
 const r=find(id);if(!canCarry(r))return details(id);
 const key=nonce();
 const master=r.legacyEventNo?eventMasters().find(x=>x.legacyEventNo===r.legacyEventNo):null;
 const assigned=master&&carried.get(master.id);
 const detailsHtml=`<div class="note"><b>${esc(person(r))} · ${esc(r.name)}</b><br>동참금 ${won(r.amount)}　기존 수납 ${won(r.amount-r.legacyDue)}　미납금 <b>${won(r.legacyDue)}</b></div>`;
 const missing=!r.link?picker('신청자 찾기','link','member','')+field('신청자 직접 입력','guest',r.guest,'text',{wide:true}):'';
 formLayer('금강 미납 이어받기',detailsHtml+balanceSourceCare()+`<p>기존 수납액은 해주 수입에 더하지 않습니다. 이어받은 다음 실제로 받은 금액만 입금하세요.</p>
 <div class="formgrid">${missing}${!r.day?field('이전 접수일','day','','date',{required:true,wide:true}):''}
 ${select('해주 행사 연결 (선택)','eventId',assigned?.id||'',[['','별도 접수'],...rows('event').map(e=>[e.id,e.name+' · '+e.day])],true)}</div>
 <label class="agree"><input required type="checkbox">원본과 금액이 맞습니다. 이후 입금은 해주에서만 처리합니다.</label>`,'이어받기',async d=>{
  if(!r.link&&!d.get('link')&&!d.get('guest')?.trim())throw Error('신청자를 지정해 주세요.');
  const counter=S.page==='counter'&&!!r.link&&counterPerson()?.id===r.link;
  await workDone({op:'carry',id,rev:r.rev,nonce:key,day:d.get('day'),amount:r.amount,due:r.legacyDue,link:d.get('link')||null,guest:d.get('guest')||null,eventId:d.get('eventId')||null},counter?'이어받았습니다. 미납금 입금에서 지금 받은 금액만 입력하세요.':'이전 미납을 이어받았습니다.',!counter)
 },'')
};
actions.reconcile=id=>{
 const r=find(id),o=find(r.originId),key=nonce();if(!o)return;
 if(o.sourceHeld)return toast('전환 모드에서 금강 행사 자료를 먼저 확인하세요.');
 formLayer('미납 대조',`<p class="note">${esc(person(r))} · ${esc(r.name)}<br>금강 동참금 ${won(o.amount)}　금강 미납 ${o.legacyDue==null?'미확인':won(o.legacyDue)}<br>해주에서 실제 받은 금액 <b>${won(localPaid(r))}</b></p>
 <p>두 장부를 대조한 뒤 현재 실제 남은 금액을 입력하세요. 수입 거래는 그대로 두고 이전 수납분만 조정합니다.</p>
 <div class="formgrid">${field('동참금 총액','amount',r.amount,'money',{required:true,min:1})}${field('현재 실제 미납금','due','','money',{required:true})}
 ${field('대조 근거','reason','','area',{limit:300,wide:true,required:true})}</div>
 <label class="agree"><input type="checkbox" required>금강과 해주 양쪽에서 같은 금액을 중복 수납하지 않았는지 확인했습니다.</label>`,'대조 완료',async d=>{
  await workDone({op:'reconcile',nonce:key,id,rev:r.rev,originRev:o.rev,amount:Number(d.get('amount')),due:Number(d.get('due')),reason:d.get('reason')},'미납금을 대조했습니다.')
 },'')
};
actions.importAgenda=id=>{
 const r=find(id),key=nonce();
 formLayer('이전 일정 이어받기',`<p class="note">${esc(r.name)} · ${esc(r.day||'날짜 확인 필요')}</p>${r.day?'':field('날짜','day',S.today,'date',{required:true})}<p>해주 일정표에 한 번만 추가합니다.</p>`,'일정에 추가',d=>workDone({op:'agenda',id,rev:r.rev,nonce:key,day:d.get('day')},'일정에 추가했습니다.'))
};
actions.priorPrayer=id=>{
 const source=find(id);
 edit('request',{link:source.link,guest:source.guest,category:'축원',name:'축원',intention:source.note?.slice(0,1200),day:S.today})
};
