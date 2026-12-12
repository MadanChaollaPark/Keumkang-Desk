'use strict';
function repeatSettings(plan){
 if(plan?.active)return `<p class="note">${plan.minutes}분 간격 반복 백업이 실행 중입니다. 여기서는 사본 하나만 더 저장하며 반복 백업 위치나 비밀번호는 바뀌지 않습니다.</p>`;
 return `${select('반복 백업 · 선택','every','0',[['0','지금 한 번만'],['5','5분마다'],['15','15분마다'],['30','30분마다'],['60','1시간마다']])}
 <div id="repeatNotice" hidden>
  <p class="note">최대 12시간 동안 같은 폴더에서 마지막 백업을 확인합니다. 변경이 있으면 새 파일을 저장하고 다시 열어 봅니다. 예전 파일은 자동으로 지우지 않습니다.</p>
  <label class="agree"><input type="checkbox" name="repeatConfirmed" disabled>이 폴더와 비밀번호를 반복 사용합니다. 드라이브를 연결해 두고 여유 공간을 확인했습니다.</label>
  <p class="hint">해주를 종료하면 반복 백업이 끝납니다. 비밀번호는 설정 파일에 저장하지 않습니다. 업무를 마치고 마지막 사본을 확인한 뒤 드라이브를 분리하세요.</p>
 </div>`
}
function bindRepeatSettings(){
 const every=$('#field-every');if(!every)return;
 every.onchange=()=>{
  const on=Number(every.value)>0,check=$('#repeatNotice [name=repeatConfirmed]');
  $('#repeatNotice').hidden=!on;check.required=on;check.disabled=!on;check.checked=false
 }
}
function repeatNote(plan){
 if(plan?.warning)return `<p class="note warn" role="alert">${esc(plan.warning)}</p>`;
 if(!plan?.active)return '';
 return `<p class="note" id="repeatActive">반복 백업 중 · ${plan.minutes}분마다 변경 확인<br>
 최근 파일 확인　${esc(plan.checked)}<br>${plan.next?'다음 확인 예정　'+esc(plan.next):'예약한 확인을 모두 마쳤습니다.'}<br>
 종료 예정　${esc(plan.until)} (해주 종료 시 즉시 종료)</p>`
}
function repeatBanner(){
 const p=S.status.repeat;
 if(!S.status.admin||!p)return '';
 if(p.warning)return `<div class="note warn" role="alert" id="repeatProblem">${esc(p.warning)} ${btn('새 백업','savePortable','db','mini')}</div>`;
 if(!p.active||!['home','data','setup'].includes(S.page))return '';
 return `<div id="repeatBanner" class="panel launchLine"><span class="chip green">${ico('db',22)}</span>
 <div class="grow"><h3>반복 백업 중 · ${p.minutes}분 간격</h3>
 <p>${p.current?'저장한 시점의 이력과 일치':'최근 사본 이후 변경 있음'} · ${p.next?'다음 확인 '+esc(p.next):'종료 예정 '+esc(p.until)}${p.otherDriveLetter?'':' · 장부와 같은 드라이브'}</p></div>
 ${btn('반복 백업 관리','showRepeat','settings','soft')}</div>`
}
actions.showRepeat=async()=>{
 S.status=await api('status');draw();
 const p=S.status.repeat;
 if(!p?.active)return showLayer('반복 백업',repeatNote(p)||'<p class="note">진행 중인 반복 백업이 없습니다.</p>',btn('닫기','close')+btn('폴더에 저장 · 검증','savePortable','db','primary'),'narrow');
 showLayer('반복 백업 관리',repeatNote(p)+
  `<p class="note ${p.current?'':'warn'}">${p.current?'마지막 반복 백업과 현재 장부의 변경 이력이 같습니다.':'백업 뒤에 변경된 내용이 있습니다. 입력을 마친 후 지금 확인 · 저장을 누르세요.'}</p>
  <p>마지막 반복 백업 저장　${esc(p.last)}</p>
  <p class="hint">${p.otherDriveLetter?'별도 장치에 저장되었는지 확인하세요.':'장부와 같은 드라이브입니다. 다른 장치에 사본을 따로 보관하세요.'} 지난 사본을 옮기거나 지우면 다음 확인 때 반복 저장이 멈춥니다. 창을 닫거나 로그아웃해도 해주가 실행 중이면 계속됩니다.</p>`,
  btn('반복 종료','stopRepeat','','dangerText',p.id)+'<span class="grow"></span>'+btn('닫기','close')+btn('지금 확인 · 저장','repeatNow','refresh','primary',p.id),'')
};
async function repeatAction(id,op){
 const form=$('#repeatActive');if(!form)return;
 const result=await api('backup-repeat',{id,op});
 S.status.repeat=result.repeat;draw();
 if(!form.isConnected)return;
 if(!result.repeat?.active){
  closeLayer(true);
  if(result.repeat?.warning)return showLayer('백업 확인 필요',repeatNote(result.repeat),btn('닫기','close')+btn('새 백업','savePortable','db','primary'),'narrow');
  return toast('반복 백업을 종료했습니다. 전에 만든 백업은 보관합니다.')
 }
 await actions.showRepeat();toast(result.repeat.current?'현재 장부와 저장한 백업을 확인했습니다.':'확인하는 동안 추가 변경이 있습니다. 마감 전에 다시 저장하세요.')
}
actions.repeatNow=id=>repeatAction(id,'now');
actions.stopRepeat=id=>{
 const caution=S.status.repeat?.current?'':'최근 사본 이후 변경된 내용이 있습니다. ';
 if(confirm(caution+'반복 백업을 종료할까요? 기존 파일은 삭제되지 않습니다.'))return repeatAction(id,'stop')
};
