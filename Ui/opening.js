'use strict';
function bookNumber(){
 if(!S.instance||!S.connected)return '장부 연결 확인 필요';
 const id=S.instance.slice(0,8).toUpperCase();
 return '해주 장부 '+id.slice(0,4)+'-'+id.slice(4)
}
const openingSeats=new Map();
function officeSummary(c,status,seats){
 const net=status.network,peers=net.peers||[],active=peers.filter(x=>x.recent).length;
 const warnings=peers.filter(p=>p.versionMismatch).length,pending=peers.filter(p=>p.pendingSave).length;
 const different=peers.filter(p=>p.bookCheck==='different').length,unknown=peers.filter(p=>p.bookCheck!=='different'&&p.bookCheck!=='match').length;
 const date=s=>(s||'').slice(0,10),b=c.source,backup=c.portable;
 const items=[];
 const check=(title,ok,message,action='')=>items.push({title,ok,message,action});
 check('장부 검사',c.integrity,`기록 ${fmt(c.rows)}건 · 변경 이력 ${fmt(c.version)}건. 최근 거래일 ${c.recentPayment||'없음'}`);
 check('오늘의 입력',!c.pending&&(!c.closedThrough||c.closedThrough<c.today),
  c.pending?'주 PC에 저장 여부를 확인할 건이 있습니다.':c.closedThrough?c.closedThrough+'까지 마감했습니다.':'이 장부에는 마감한 기간이 없습니다.',c.pending?'lastCounter':'');
 check('사찰 정보',c.office,c.office?'사찰명이 등록되어 있습니다. 인쇄 전에 정확한지 확인하세요.':'인쇄물에 사용할 사찰 정보를 등록하세요.','office');
 const bytes=n=>n>=1073741824?(n/1073741824).toFixed(1)+' GB':fmt(Math.ceil(n/1048576))+' MB';
 check('저장 공간',c.available>c.bytes*2,`장부 ${bytes(c.bytes)} · 여유 ${bytes(c.available)}. 장부 두 배 분량을 기준으로 표시합니다.`);
 const mixed=warnings||different;
 const masked=peers.filter(p=>p.maskContacts).length,editors=peers.filter(p=>!p.counterOnly&&!p.viewOnly).length;
 const exact=seats===1?!net.hosting&&!peers.length:net.hosting&&active===seats-1&&peers.length===seats-1;
 check('창구 연결',!!exact&&!warnings,`주 PC ${net.hosting?'공유 중':'공유 안 함'} · 최근 90초 ${active}대 연결 · ${peers.length}대 등록 · 창구 목표 ${seats-1}대. 연락처 가림 ${masked}대 · 연락처 공개 ${peers.length-masked}대 · 기존 자료 수정 가능 ${editors}대.${warnings?' 버전 확인 '+warnings+'대.':''}`,'network');
 check('창구 저장 대조',!pending, pending?`마지막 연결 때 저장 확인 중 ${pending}대. 해당 창구에서 대조하고 새로 고침하세요.`:'최근 전송된 상태에 미확인 건이 없습니다. 꺼진 창구는 직접 확인하세요.','network');
 check('금강 장부 구분',!mixed&&!unknown&&exact,peers.length?`다른 코드 ${different}대 · 미확인 ${unknown}대. 각 창구와 같은 해주 장부 번호인지 대조하세요.`:seats===1?'한 대만 사용할 장부입니다.':'먼저 여러 PC 대조로 같은 금강 장부인지 확인하세요.','bridge');
 const conflicts=b?b.held+b.absent+b.skipped+b.reviewed+(b.heldBalances||0)+(b.sourceIssues||0):0;
 const origin=b?.mode==='db'?b.at:b?.dumpedAt;
 const summary=b?`${b.mode==='db'?'DB 확인':'백업 생성'} ${origin||'시각 미상'} · ${scopeLabel(b.scope)}. 표 미확인 ${b.unseen??'미상'} · 범위 제외 ${b.excluded??'미상'} · 자료 범위 점검 ${b.sourceIssues??'미확인'}.
보류 ${b.held} · 원본에서 안 보임 ${b.absent} · 제외 ${b.skipped} · 수납 보류 ${b.heldBalances||0} · 미납 대조 ${b.reviewed}건.${b.incomplete?' 일부 자료를 확인하지 못했습니다.':''}${b.earlier?' 이전에 읽은 자료보다 날짜가 오래됐습니다.':''}${origin>c.checkedAt?' 원본 날짜가 미래입니다.':''}`:
  '이전 자료 미연결. 새 거래만 기록할 경우 기존 미납을 추정해 받지 마세요.';
 check('금강 전환',!!b&&b.sourceIssues!=null&&!b.incomplete&&!b.earlier&&!conflicts&&date(origin)===c.today&&origin<=c.checkedAt&&!status.bridgeOptions?.attention,
  summary+(status.bridgeOptions?.attention?' 최근 연결 점검에 실패했습니다.':''),'bridge');
 check('이 PC의 복구 사본',c.local.current,c.local.state==='ok'?c.local.at+' · '+fmt(c.local.rows)+'건 · '+(c.local.current?'현재 이력과 일치':'사본 이후 변경 있음'):
  c.local.state==='none'?'이 PC에서 복구 사본을 만들지 않았습니다.':'최근 사본을 확인하지 못했습니다. 기존 파일을 보존하세요.','recoverySettings');
 const repeat=status.repeat;
 if(repeat?.warning)check('반복 백업',false,repeat.warning,'savePortable');
 else if(repeat?.active)check('반복 백업',repeat.current,repeat.minutes+'분 간격 · 마지막 확인 '+repeat.checked+' · '+(repeat.current?'사본과 이력 일치':'다음 저장 전 변경 있음'),'showRepeat');
 const receipt=backup.receipt;
 check('폴더 백업 확인',!!(backup.checkedCopy&&backup.today&&backup.current&&receipt?.otherDriveLetter),
  receipt?`${receipt.at} 기준 · ${backup.current?'변경 이력 일치':'백업 이후 변경 있음'} · ${receipt.otherDriveLetter?'다른 드라이브 문자. 별도 장치인지 확인하세요.':'같은 드라이브. 다른 장치에 저장하세요.'}`:
   backup.warning||'폴더에 저장 · 검증 이력이 없습니다. 내려받은 파일은 따로 확인하세요.','savePortable');
 return items
}
const openLabels={showRepeat:'백업 관리',bridge:'전환 모드',lastCounter:'저장 확인',savePortable:'백업 검증',office:'사찰 정보',network:'연결 현황',recoverySettings:'복구 사본'};
function drawOpening(c,status,seats){
 const items=officeSummary(c,status,seats),attention=items.filter(x=>!x.ok).length;
 const action=key=>['bridge','network'].includes(key)?goLink(openLabels[key],key):key?btn(openLabels[key],key,'','mini'):'';
 const row=x=>`<article class="openingRow ${x.ok?'':'needs'}"><div>${badge(x.ok?'확인':'확인 필요',x.ok?'green':'sand')}<b>${esc(x.title)}</b></div><p>${esc(x.message)}</p><div>${action(x.action)}</div></article>`;
 showLayer('업무 전 점검',`<div class="openingHead">
 <div><b>${esc(bookNumber())}　·　확인 필요 ${attention}개</b>
 <p class="hint">${esc(c.checkedAt)} 기준　해주 ${esc(status.release)} · ${esc(status.architecture)}</p></div>
 <label>이 장부의 PC 수 · 주 PC 포함 <select id="openingSeats">${Array.from({length:51},(_,i)=>`<option value="${i+1}" ${seats===i+1?'selected':''}>${i+1}대</option>`).join('')}</select></label>
 </div>
 <div id="openingRows">${items.map(row).join('')}</div>
 <p class="note">점검 시점의 기록입니다. 금강 서버에 접속하지 않습니다. 실제 장비에서 같은 가구와 최근 입금, 프린터, 별도 백업 파일을 직접 대조하세요.</p>`,
 btn('닫기','close')+`<button id="saveChecks" type="button" class="btn">점검 결과 저장</button>`+btn('다시 점검','checkOffice','refresh','primary'),'broad');
 $('#openingSeats').onchange=e=>{
  const n=Number(e.target.value);openingSeats.set(S.instance,n);drawOpening(c,status,n)
 };
 $('#saveChecks').onclick=()=>{
  // Exclude names, record numbers, financial amounts, paths and network addresses.
  const report=['해주 종무실 · 업무 전 점검',c.checkedAt+' · '+status.release+' · '+status.architecture,'주 PC 포함 '+seats+'대 · 확인 필요 '+attention+'개','',
   ...items.map(x=>`[${x.ok?'확인':'확인 필요'}] ${x.title}　${x.message}`),'','수동 대조　□ 가구와 원장　□ 프린터　□ 별도 장치의 백업　□ 창구별 조회'];
  textFile('\ufeff'+report.join('\r\n'),'Haeju-check-'+c.today+'.txt','text/plain;charset=utf-8')
 }
}
actions.checkOffice=async()=>{
 if(S.status.demo||!S.status.admin)return;
 showLayer('업무 전 점검','<p id="openingBusy">장부와 변경 이력을 대조하고 최근 복구 사본을 열어 확인하는 중입니다.</p>');
 const busy=$('#openingBusy');
 try{
  const result=await api('office-check',{}),status=await api('status');
  if(!busy.isConnected)return;
  if(!status.admin||status.book.id!==S.status.book.id)throw Error('사용 중인 장부를 다시 확인하세요.');
  S.status=status;drawOpening(result,status,openingSeats.get(S.instance)||20)
 }catch(e){
  if(!busy.isConnected)return;
  busy.innerText='점검을 끝내지 못했습니다. 원래 장부와 백업은 지우지 마세요.';problem(e)
 }
};
