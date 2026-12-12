'use strict';
function backupProof(p){
 if(!p.finance)return '';
 const t=p.finance,local=rows('ledger');
 const line=(k,v)=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`;
 const proof=[['사찰명',p.name||'미입력'],['변경 이력',fmt(p.version)+'건'],['최근 거래일',p.last||'없음'],['마감일',p.closing||'없음'],
 ['수입',exactWon(t.income)],['지출',exactWon(t.expense)],
 ['저장 확인 번호',p.protectedRequests==null?'이전 형식 · 제외':fmt(p.protectedRequests)+'건'],
 ['접수 · 거래 저장 근거',p.counterProofs==null?'원장과 대조':fmt(p.counterProofs)+'건'],['금강 자료 확인일',p.sourceAt||'없음'],['파일 지문',p.fingerprint.slice(0,16)]];
 return `<p class="note">백업 해독과 장부 검사를 통과했습니다. 이 파일이 가장 최근에 저장한 장부인지 확인하세요.</p>
 <dl class="proofNumbers">${proof.map(([k,v])=>line(k,v)).join('')}</dl>
 ${!p.empty?`<p class="hint">현재 장부　수입 ${exactWon(exactSum(local.filter(x=>x.flow==='in')))} · 지출 ${exactWon(exactSum(local.filter(x=>x.flow==='out')))} · 거래 ${fmt(local.length)}건</p>`:''}`
}
actions.recoverySettings=async()=>{
 const prefs=(await api('status')).copies,files=await api('copies');
 if(!prefs||!S.status.admin)return;
 const daily=files.find(f=>f.name.includes('-day-'));
 const n=daily?.name;
 showLayer('이 PC의 복구 사본',`<p class="note">저장한 Windows 사용자 계정에서만 열립니다. 컴퓨터나 디스크가 고장 날 경우를 위해 다른 드라이브에도 비밀번호가 있는 해주 백업을 저장하세요.</p>
 <h3>직접 저장</h3><p>지금의 장부와 변경 이력을 한 번 저장하고 파일을 다시 읽어 확인합니다.</p>
 <div class="actions">${btn('지금 사본 만들기','newCheckpoint','plus','soft')}${btn('사본 보기','copies','book')}</div>
 <h3>하루 사본　${prefs.enabled?badge('사용 중','green'):badge('꺼짐')}</h3>
 <p>주 PC의 해주가 실행 중일 때 그날 처음 확인한 비어 있지 않은 장부를 보관합니다. 하루 사본은 최근 7개를 유지합니다. 직접 저장과 금강 전환 전 사본은 그대로 둡니다.</p>
 ${daily?`<p class="hint">최근 하루 사본　${esc(n.slice(0,4)+'-'+n.slice(4,6)+'-'+n.slice(6,8))}</p>`:''}
 ${prefs.warning?`<p class="note warn">${esc(prefs.warning)}</p>`:''}
 <div class="actions">${btn(prefs.enabled?'하루 사본 끄기':'하루 사본 켜기','dailyCopies','clock','',prefs.enabled?'disable':'enable')}</div>`,
 btn('닫기','close')+'<span class="grow"></span>'+btn('해주 백업','backup','download','primary'))
};
actions.newCheckpoint=async()=>{
 await api('recovery',{op:'manual'});toast('현재 장부의 사본을 저장하고 확인했습니다.');await actions.recoverySettings()
};
actions.dailyCopies=async op=>{
 if(op==='enable'&&!confirm('매일 자동으로 사본을 만들까요? 하루 사본이 7개를 넘으면 오래된 하루 사본부터 교체합니다.'))return;
 await api('recovery',{op});S.status=await api('status');await actions.recoverySettings();draw()
};

function rescueBanner(){
 return `<section class="stepBox"><h3>${esc(S.status.rescue.name)}의 복구 사본</h3>
 <p>이 PC의 같은 Windows 계정에 남은 사본을 찾을 수 있습니다. 원래 장부는 그대로 둡니다.</p>
 ${btn('이 PC의 사본 찾기','rescueList','book','soft')}
 <h3>다른 드라이브의 백업 파일</h3></section>`
}
actions.rescueList=async()=>{
 const files=await api('recover-copy');
 if(!files.length){
  showLayer('저장된 사본이 없습니다','<p class="note">다른 드라이브에 저장한 해주 백업 파일(.kdb)을 확인하세요. 연결 창구라면 주 PC에서 복구하세요.</p>',btn('백업 파일 선택','restore','refresh','primary'));
  return
 }
 const types={manual:'직접 저장',day:'하루 사본',auto:'자동 갱신 전',bridge:'전환 전',import:'가져오기 전',upgrade:'버전 갱신 전'};
 const choices=files.map(({name,bytes})=>{
  const [d,t,type]=name.split('-');
  return [name,`${d.slice(0,4)}.${d.slice(4,6)}.${d.slice(6)}　${t.slice(0,2)}:${t.slice(2,4)}:${t.slice(4)}　${types[type]} · ${fmt(Math.ceil(bytes/1024))} KB`]
 });
 formLayer('이 PC의 복구 사본',`<p class="note">${esc(S.status.rescue.name)}의 최근 사본 ${fmt(files.length)}개입니다. 먼저 저장 시각과 금액을 확인하세요.</p>${select('저장 시각 · 사본 종류','name',files[0].name,choices,true)}`,'사본 확인',async d=>{
  const name=d.get('name'),proof=await api('recover-copy',{name});
  if(!proof.empty)throw Error('빈 복구 장부에서만 복원하세요.');
  formLayer('사본 복원 전 확인',`<p class="note">${esc(proof.at)} · ${fmt(proof.total)}건 → ${esc(S.status.book.name)}</p>
   ${backupProof(proof)}
   <p class="note warn">저장 시각 이후의 접수와 입금은 포함되지 않습니다. 모든 창구의 입력을 멈추고 원장과 수납 기록을 대조하세요. 복구 후에는 창구를 새로 연결해야 합니다.</p>
   <label class="agree"><input type="checkbox" required>사찰과 금액을 확인했습니다. 이 사본을 새 장부에 복원합니다.</label>`,'새 장부에 복원',async()=>{
   const result=await api('recover-copy',{name,confirm:true,fingerprint:proof.fingerprint});
   closeLayer(true);S.status=await api('status');await sync(true);draw();
   showLayer('새 장부에 복원했습니다',`<p class="note">${esc(S.status.book.name)} · ${fmt(result.total)}건</p>
   <ol><li>사본을 저장한 시각 이후의 입금과 취소를 대조하세요.</li><li>백업을 다른 드라이브에 저장하고 새 장부의 바로가기를 만드세요.</li><li>주 PC에서 새 초대를 발급해 창구를 한 대씩 연결하세요.</li></ol>`,
   btn('닫기','close')+btn('백업 저장','backup','download','primary'))
  },'')
 },'')
};
