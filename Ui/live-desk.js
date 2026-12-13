'use strict';
actions.liveShare=async()=>{
 const status=await api('status'),active=status.bridgeOptions?.live;
 if(!status.admin||!active||!status.network.hosting)throw Error('주 PC의 금강 조회와 PC 공유를 먼저 시작하세요.');
 if(active.id!==S.status.bridgeOptions?.live?.id){await refreshBridge();throw Error('금강 조회가 달라졌습니다. 연결을 다시 확인하세요.')}
 S.status=status;
 const eligible=status.network.peers.filter(p=>!p.viewOnly&&!p.counterOnly&&!p.maskContacts&&p.bookCheck!=='different');
 const granted=new Set(active.desks||[]);
 if(!eligible.length&&!granted.size){
  return showLayer('금강 조회 허용','<p class="note">허용할 일반 창구가 없습니다. PC 연결에서 같은 장부의 창구를 먼저 확인하세요.</p><p>간편 접수, 연락처 가림, 조회 전용 또는 장부 불일치 창구는 선택할 수 없습니다.</p>',btn('닫기','close'),'narrow')
 }
 const entries=eligible.map(p=>`<label class="agree"><input type="checkbox" name="desks" value="${esc(p.id)}" ${granted.has(p.id)?'checked':''}><span>${esc(p.name)}
 <small>${p.bookCheck==='match'?'장부 코드 일치':'장부 코드 미확인'} · ${p.recent?'최근 연결':'접속 확인 필요'}</small></span></label>`).join('');
 formLayer('창구별 금강 조회 허용',`${liveLabel(active)}
 <p>선택한 일반 창구만 주 PC를 통해 신도·가족과 읽을 범위의 이전 내역을 봅니다. 창구로 금강 계정이나 비밀번호를 보내지 않습니다.</p>
 <p class="hint">간편 접수, 연락처 가림, 조회 전용, 다른 장부 창구는 제외합니다. 새로 연결한 PC에는 별도로 허용해야 합니다.</p>
 <div class="actions"><button class="btn" type="button" id="allLive">일반 창구 모두 선택</button>
 <button class="btn" type="button" id="noLive">모두 해제</button><strong id="liveTotal" aria-live="polite"></strong></div>
 <div class="livePeers">${entries}</div>
 <label class="agree" id="ackShare"><input type="checkbox" name="confirm">선택한 창구가 같은 장부를 사용하며 금강 원본을 조회해도 되는지 확인했습니다.</label>
 <p class="hint">아무 창구도 선택하지 않고 적용하면 창구 조회가 모두 끝납니다. 주 PC의 조회와 해주 장부는 유지됩니다.</p>`,
 '선택 적용',async(d,form)=>{
  const desks=d.getAll('desks');
  await api('bridge/live-share',{id:active.id,desks,confirm:d.has('confirm')});
  if(form.isConnected)closeLayer(true);
  await refreshBridge();toast(desks.length?desks.length+'개 창구에서 금강 원본을 조회할 수 있습니다.':'모든 창구의 금강 조회를 종료했습니다.')
 },'');
 const peers=[...document.querySelectorAll('.livePeers input')],ack=$('#ackShare'),check=ack.querySelector('input');
 const tally=()=>{
  const n=peers.filter(p=>p.checked).length;
  $('#liveTotal').textContent=n+'대 선택';ack.hidden=n===0;check.required=n>0;check.checked=false
 };
 const all=on=>{peers.forEach(p=>p.checked=on);tally()};
 $('#allLive').onclick=()=>all(true);$('#noLive').onclick=()=>all(false);
 peers.forEach(p=>p.onchange=tally);tally()
};
actions.liveDeskStart=async()=>{
 showLayer('금강 실시간 조회','<p class="note" id="liveDeskWait">주 PC에서 이 창구의 조회 허용 여부를 확인합니다.</p>');
 const holder=$('#liveDeskWait');
 const result=await api('live-desk',{mode:'status'});
 if(!holder.isConnected)return;
 if(!result.live){
  holder.textContent='주 PC의 전환 모드에서 금강 실시간 조회를 시작한 뒤, ‘창구 조회 허용’에서 이 PC를 선택하세요. 기존 해주 업무는 계속할 수 있습니다.';
  return
 }
 showLiveDesk({...result.live,desk:true})
};
// Recheck permission, never records. Close an old result on withdrawal,
// change of source session, logout, lost connection or an expired grant.
function watchLiveAccess(live){
 const form=$('#liveFind');
 let busy=false;
 const finish=()=>{
  clearInterval(loop);document.removeEventListener('visibilitychange',check)
 };
 async function check(){
  if(!form.isConnected){finish();return}
  if(busy)return;busy=true;
  try{
   const now=live.desk?(await api('live-desk',{mode:'status'})).live:(await api('status')).bridgeOptions?.live;
   if(now?.id===live.id)return
  }catch{}
  finally{busy=false}
  finish();
  if(form.isConnected){closeLayer(true);toast('금강 원본 조회를 닫았습니다. 연결과 조회 허용 상태를 다시 확인하세요.',true)}
 }
 const loop=setInterval(check,8000);
 document.addEventListener('visibilitychange',check)
}
