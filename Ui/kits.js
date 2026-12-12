'use strict';
// Desk folders are prepared by the primary on a drive it controls. Only
// non-secret preview fields are available to the browser at the counter.
function waitingDesk(){
 const t=S.status.seat;
 return `<div class="waitingCard">
 <section class="hero"><div class="scene"></div><div class="heroText"><div class="dateline">해주 종무실<i></i>창구 준비</div>
 <h1>주 PC에 먼저 연결하세요</h1><p>연결하기 전에는 접수와 입금을 받지 않습니다.</p></div></section>
 ${preparedBanner()}
 <section class="panel pad setupClient"><h2>연결이 안 될 때</h2>
 <p>담당자에게 주 PC의 공유 상태와 이 창구의 이름을 확인하세요. 초대 시간이 지났으면 새 초대 파일을 열어 주세요.</p>
 <div class="actions">${t.invalid?'':btn('새 초대 파일 열기','connect','upload','soft')}${btn('다시 확인','refresh','refresh')}</div>
 <details class="advanced"><summary>담당자 설정</summary><p>이 PC를 별도 주 PC로 준비할 때만 사용하세요. 다른 장부와 자동으로 합쳐지지 않습니다.</p>
 ${btn('이 PC의 별도 장부 사용','chooseLocalDesk','book')}</details></section></div>`
}
actions.chooseLocalDesk=()=>{
 formLayer('별도 장부 사용',`<p class="note warn">이 PC에서 받는 입금과 접수는 다른 PC의 장부에 나타나지 않습니다. 일반 창구라면 취소하고 주 PC에 연결하세요.</p>
  <p class="hint">이전 화면으로 돌아가려면 입력 전에 해주를 종료한 뒤 받은 창구 폴더에서 다시 여세요.</p>
  <label class="agree"><input type="checkbox" required name="standalone">같은 장부를 공유할 창구가 아닙니다. 이 PC에서 별도 장부를 사용합니다.</label>`,'별도 장부 열기',async d=>{
   if(!d.has('standalone'))return;
   await api('network',{op:'use-local',confirm:true});
   closeLayer(true);screenChannel?.postMessage('role');location.reload()
  })
};
function preparedBanner(){
 const t=S.status.seat;
 if(t.invalid)return `<p class="note warn">창구 폴더의 초대 파일을 확인할 수 없습니다. 담당자에게 새 파일을 요청하세요. ${btn('초대 파일 열기','connect','upload')}</p>`;
 return `<div class="launchLine panel"><span class="chip green">${ico('screen',23)}</span>
  <div class="grow"><h2>${esc(t.name)} · 연결 대기</h2><p>연결 전 점검에서 주 PC와 같은 해주 장부 번호인지 확인하세요.</p></div>
  ${btn('준비된 창구 연결','preparedDesk','screen','primary')}</div>`
}
actions.preparedDesk=()=>{
 const t=S.status.seat;
 if(!t||t.invalid)return actions.connect();
 formLayer('준비된 창구 연결',`<section id="preparedDesk">
  <h2>${esc(t.name)}</h2><p>${esc(deskRole(t))}</p>
  <p class="note">주 PC　<strong>${esc(t.address)}</strong>${t.sourceCode?'<br>금강 장부 코드　'+esc(t.sourceCode):''}
  ${t.until?'<br>초대 기한　'+esc(t.until)+' (한국 시간)':''}</p>
  <p>담당자가 알려 준 창구 이름과 주 PC 주소를 확인하세요. 연결 후에는 같은 신도와 금액이 보이는지 주 PC와 대조하세요.</p>
  <label class="agree"><input type="checkbox" name="approved" required>담당자에게 직접 받은 이 창구의 폴더가 맞습니다.</label>
  <label class="agree"><input type="checkbox" name="shortcut" checked>이 PC의 바탕화면에 해주 바로가기 만들기</label>
  ${invitationTestButton('seat')}
  </section>`,'주 PC에 연결',async d=>{
   if(!d.has('approved')||!await compareInvitation(t))return;
   await api('network',{op:'seat',id:t.id,confirm:true});
   if(d.has('shortcut')){
    try{await api('shortcut',{mode:t.counterOnly?'counter':'home',confirm:true})}
    catch{alert('주 PC에 연결했습니다. 바로가기는 만들지 못했습니다. 해주 실행 파일을 이 PC에 보관하세요.')}
   }
   closeLayer(true);screenChannel?.postMessage('role');location.reload()
  })
};
async function createDeskFolders(payload){
 const message=$('#batchRange');
 message.textContent='폴더를 선택하면 실행 파일과 초대 파일을 하나씩 저장하고 확인합니다. 창을 닫거나 드라이브를 빼지 마세요.';
 const result=await api('desk-folders',{...payload,op:'folders',confirm:true});
 if(result.cancelled){message.textContent='폴더 선택을 취소했습니다. 새 초대를 발급하지 않았습니다.';return}
 closeLayer(true);S.status=await api('status');draw();
 showLayer('창구 폴더 준비 완료',`<section id="kitResult">
  <h2>${esc(result.first)} ~ ${esc(result.last)} · ${fmt(result.count)}대</h2>
  <p>${esc(deskRole(payload))} · ${esc(result.architecture)}</p>
  <p class="note">저장한 폴더　<strong>${esc(result.folder)}</strong><br>주 PC　${esc(S.status.network.address)}　·　${esc(bookNumber())}<br>초대 기한　${esc(result.until)} (한국 시간)</p>
  <ol><li>주 PC의 해주를 켜 두세요. 먼저 한 창구에 해당 번호의 하위 폴더만 복사하세요.</li>
  <li>그 PC에서 <b>Haeju.exe</b>를 열고 이름과 주소를 확인한 뒤 연결하세요. 주 PC와 같은 신도, 같은 금액이 보이는지 확인하세요.</li>
  <li>나머지 PC도 한 곳에 한 폴더씩 전달하세요. 사용한 <b>Haeju-Join.kdesk</b> 파일은 폐기하세요.</li></ol>
  <p class="hint">전체 폴더를 공유하지 마세요. 다른 비트 버전이 필요한 PC에는 맞는 버전의 해주와 그 창구의 초대 파일만 전달하세요.</p>
  </section>`,'','narrow')
}

function invitationTestButton(mode){
 return `<div class="invitationTest">${btn('연결 전 점검','checkInvitation','refresh','soft',mode)}
 <p class="hint" id="invitationProbe" role="status">초대를 사용하지 않고 주 PC와 장부 번호를 먼저 확인할 수 있습니다.</p></div>`
}
document.addEventListener('change',e=>{
 if(e.target.matches('#utility [name=file]')&&$('#invitationProbe')){
  $('#utility [name=approved]').checked=false;
  const out=$('#invitationProbe');out.className='hint';out.textContent='직접 받은 파일인지 확인한 후 연결 전 점검을 할 수 있습니다.'
 }
});
actions.checkInvitation=async mode=>{
 const form=$('#utility'),result=$('#invitationProbe'),save=form.querySelector('[type=submit]');
 if(save.disabled||!form.reportValidity())return;
 const file=form.querySelector('[name=file]'),approve=form.elements.approved;
 save.disabled=true;approve.disabled=true;if(file)file.disabled=true;
 form.querySelector('.alert').hidden=true;
 result.className='hint';result.textContent='주 PC와 초대 파일을 확인하고 있습니다…';
 try{
  const input={op:mode==='seat'?'test-seat':'test-invitation',confirm:true};
  if(file){
   const item=file.files[0];
   if(!item||item.size>4096)throw Error('올바른 초대 파일을 선택하세요.');
   input.data=await item.text()
  }else input.id=S.status.seat.id;
  const t=await api('network',input);
  if(!result.isConnected)return;
  result.className='note';
  result.innerHTML=`<strong>연결 가능 · 해주 장부 ${esc(t.book)}</strong><br>${esc(t.name)} · ${esc(deskRole(t))}<br>주 PC의 ‘PC 연결’에 표시된 해주 장부 번호와 비교하세요. 아직 창구로 등록하지 않았습니다.`
 }catch(e){if(result.isConnected){result.className='note warn';result.textContent=e.message}}
 finally{if(result.isConnected){save.disabled=false;approve.disabled=false;if(file)file.disabled=false}}
};
