'use strict';
actions.help=()=>showLayer('사용 안내',`
 <p class="note">${S.status.demo?'연습 전용 화면입니다. 실제 개인정보를 입력하지 마세요.':'금강 자료는 전환 모드에서 확인하세요. 새 접수와 입금은 해주 장부에만 기록합니다.'}</p>
 <div class="how"><h3>접수할 때</h3><ol>
 <li><b>먼저 검색</b>　F2를 누르고 이름이나 전화번호를 적으세요. 같은 이름은 연락처와 신도번호로 구분합니다.</li>
 <li><b>신규 등록</b>　찾는 분이 없으면 신도 등록을 누릅니다. 한 가족은 대주를 먼저 등록하고 상세 화면에서 가족 추가를 누르세요.</li>
 <li><b>기도 접수</b>　신청자를 고른 뒤 접수 내용과 동참금, 지금 받은 금액을 구분해 입력합니다. 입금한 금액은 수입에 자동 반영됩니다.</li>
 <li><b>추가 입금</b>　기도 · 행사 접수에서 미납 있음을 누른 후 해당 건의 입금을 선택하세요. 시주 · 회계에 다시 입력하지 마세요.</li>
 <li><b>인쇄와 취소</b>　상세 화면에서 인쇄합니다. 거래를 잘못 기록했다면 주 PC에서 사유와 함께 취소 후 다시 입력하세요.</li></ol>
 ${lessonButton()}<h3>여러 대에서 사용할 때</h3>
 <p>자료를 보관할 주 PC 한 대에서만 기존 장부를 가져오세요. 다른 PC는 PC 연결에서 초대 파일을 열어야 같은 장부를 봅니다. 공유 중에는 주 PC를 켜 두세요.</p>
 <h3>하루를 마칠 때</h3><p>주 PC에서 오늘 입출금을 확인한 뒤 자료 관리 → 백업 저장을 선택합니다. 다운로드한 .kdb 파일과 비밀번호를 따로 보관하세요.</p>
 <p>창을 닫아도 해주는 켜져 있습니다. Windows 알림 영역에서 연꽃 아이콘을 우클릭하면 종료할 수 있습니다.</p><p class="hint">해주보살, 해주새요!　·　해주 종무실</p></div>`,
 btn('닫기','close')+btn('화면 로그아웃','screenOptions','logout')+(!S.status.demo?btn('처음 설정','openSetup','settings'):'')+(!S.status.demo&&!S.status.sandbox?btn('연습 장부 열기','practice','book','primary'):''));
actions.practice=async()=>{await api('practice',{});closeLayer(true);toast('별도의 연습 장부를 엽니다.')};
function download(blob,name){
 const link=document.createElement('a'),url=URL.createObjectURL(blob);link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
const textFile=(text,name,type='text/plain')=>download(new Blob([text],{type:type+';charset=utf-8'}),name);
const filename=label=>'해주_'+(otherBook()?S.status.book.name.replaceAll(' ','_')+'_':'')+label+'_'+S.today;
function csvText(records){
 return '\ufeff'+records.map(array=>array.map(v=>{
  let s=String(v??'');if(typeof v==='string'&&/^\s*[=+\-@\t\r]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n')
}
function exportRows(){
 const definitions={
  member:[['신도번호','이름','불명','휴대전화','집전화','주소','우편번호','관계','대주','생년월일','음양','성별','비고','이전번호','별도 생일','생일 구분','모임','등록일','태어난 시','이메일','우편 수신','문자 수신','이메일 수신','신도 구분','주소 상태','금강 가구 모듬'],r=>[r.code,r.name,r.dharma,r.phone,r.land,r.address,r.zip,r.relation,find(r.link)?.name,r.day,r.calendar,r.category,r.note,r.external,r.annual,r.annualCalendar,r.groups,r.since,r.birthTime,r.email,r.allowPost?'동의':'',r.allowText?'동의':'',r.allowMail?'동의':'',r.affiliation,r.addressUnknown?'주소불명':'',r.kumgangGroups?.join(' / ')]],
  spirit:[['영가번호','영가명','불명','복위자','본관','관계','기일','음양','위패 위치','비고','별도 제사일','제사일 구분'],r=>[r.code,r.name,r.dharma,person(r),r.category,r.relation,r.day,r.calendar,r.place,r.note,r.annual,r.annualCalendar]],
  request:[['접수번호','접수일','신청자','구분','내용','종료일','동참금','입금액','미납금','등번호','영가명','축원 내용','비고','금강 수납분','해주 수납분','대조 필요','정기 회차','납부 예정 잔액','종이 접수번호'],r=>[r.code,r.day,person(r),r.category,r.name,r.end,r.amount,paid(r),currentDue(r),r.place,find(r.spiritId)?.name,r.intention,r.note,r.openingPaid||0,localPaid(r),needsReview(r)?'확인':'',monthly(r)?r.sequence:'',scheduled(r)?balance(r):0,r.paperRef]],
  event:[['행사번호','행사명','구분','시작일','종료일','장소','기준 금액','비고'],r=>[r.code,r.name,r.category,r.day,r.end,r.place,r.amount,r.note]],
  ledger:[['거래번호','거래일','구분','계정 코드','계정과목','거래 내용','신도 / 거래처','입금 수단','금액','접수번호','비고','처리자','종이 접수번호'],r=>[r.code,r.day,r.flow==='in'?'수입':'지출',r.accountNumber,r.category,r.name,person(r),r.method,r.amount,find(r.requestId)?.code,r.note,r.author,r.paperRef]],
  history:[['날짜','분류','신도명','항목','기록','원본 금액','이전 미납금','금강 번호','해주 연결','입출금','계정 코드','이전 결산','금액 대조'],r=>[r.day,r.category,person(r),r.name,r.note,r.amount,r.legacyDue,r.external,carried.get(r.id)?.code,r.flow==='in'?'수입':r.flow==='out'?'지출':'',r.legacyAccount,r.legacyClose,r.reviewNote]]
 };
 const [heading,item]=definitions[S.page];return [heading,...filtered().map(item)]
}
actions.csv=()=>{if(S.status.admin)textFile(csvText(exportRows()),filename(labels[S.page])+'.csv','text/csv')};
actions.template=()=>textFile(csvText([['신도번호','이름','불명','휴대전화','집전화','주소','우편번호','생년월일','음양','성별','비고']]),'신도_가져오기_양식.csv','text/csv');
function card(icon,title,body,actions){return `<div class="panel support"><span class="chip green">${ico(icon,22)}</span><h2>${title}</h2><p>${body}</p><div class="actions">${actions}</div></div>`}
function dataView(){
 const view=pageHeading('자료 관리','이 장부의 자료를 확인하고 별도 파일로 보관합니다.',S.status.admin?(!S.status.demo?btn('장부 관리','books','book','soft'):'')+btn('사찰 정보','office','settings'):'');
 if(!S.status.admin)return view+empty('자료 가져오기와 백업은 주 PC에서 진행하세요.','screen');
 return view+(S.status.copies?.warning?`<p class="note warn">${esc(S.status.copies.warning)}</p>`:'')+stats([['신도',rows('member').length,'명','people','green'],['영가',rows('spirit').length,'위','lotus','blue'],['접수',rows('request').length,'건','checklist','sand'],['회계 기록',rows('ledger').length,'건','book','lilac']])+
 `<div class="supportGrid">
 ${card('upload','신도 자료 가져오기','금강장사 SQL 백업 또는 신도 엑셀·CSV 파일의 내용을 미리 확인합니다. 원본 파일은 변경하지 않습니다.',btn('파일 선택','import','upload','primary')+btn('CSV 양식','template','download'))}
 ${card('db','장부 백업','현재 장부와 변경 이력을 비밀번호로 암호화해 .kdb 파일로 저장합니다. 외장 드라이브 등 별도 장소에 보관하세요.',(S.status.demo?'':btn('폴더에 저장 · 검증','savePortable','db','primary'))+btn('백업 내려받기','backup','download','soft'))}
 ${card('refresh','장부 복원','해주 또는 금강 종무실의 .kdb 파일을 빈 장부에 복원합니다. 기존 장부를 덮어쓰지 않습니다.',btn('백업 파일 확인','restore','refresh'))}
 ${card('book','복구 사본','이 PC의 Windows 사용자 계정으로 보호합니다. 전환이나 가져오기 전 사본과 하루 사본을 별도 백업으로 바꿀 수 있습니다.',btn('사본 보기','copies','book')+(S.status.demo?'':btn('사본 관리','recoverySettings','settings')))}
 ${card('clock','변경 이력','최근 등록, 수정 및 취소 내역과 작업한 PC를 확인합니다. 취소한 거래는 잔액에서 제외됩니다.',btn('이력 보기','audit','clock'))}
 </div><p class="hint">${S.status.demo?'현재 연습 장부입니다. 실제 자료를 가져오지 마세요.':'저장 위치 · 이 PC의 사용자 폴더 안에 있는 KeumkangDesk 장부입니다. Windows 알림 영역의 연꽃 아이콘에서 자료 폴더를 열 수 있습니다.'}</p>`
}
function networkView(){
 const net=S.status.network;
 let s=pageHeading('PC 연결','이 PC의 해주 '+S.status.release+' · '+S.status.architecture+'　'+bookNumber()+'　모든 PC의 버전을 맞춰 주세요.',btn('새로 고침','refresh','refresh'));
 if(S.status.demo)return s+empty('연습 모드에서는 다른 PC에 연결하지 않습니다.','screen');
 s+=deskProgress(net);
 const older=(net.peers||[]).filter(p=>p.versionMismatch).map(p=>p.name);
 if(S.releaseMismatch||older.length)s+=`<p class="note warn" id="releaseMismatch"><b>해주 버전 확인　${esc(older.join(', '))}</b><br>시계 옆 아이콘에서 해주를 종료하고 주 PC와 같은 버전으로 다시 여세요. 이전 바로가기도 새로 만드세요.</p>`;
 if(net.issue)s+=`<p class="note warn">${esc(net.issue)}${btn('공유 설정 해제','stopShare')}</p>`;
 if(net.client)return s+`<div class="panel pad"><h2>${esc(S.status.operatorName)} · ${deskRole(net)}</h2><p>주 PC 주소 ${esc(net.address)} · 이 PC는 주 PC의 장부를 사용합니다. 연결을 해제하면 이 컴퓨터의 별도 장부로 돌아갑니다.</p><div class="actions">${btn('주 PC 주소 변경','moveHost','screen','soft')}${btn('연결 해제','disconnect','x','dangerText')}</div></div>`;
 if(net.hosting)return s+`<div class="panel pad">
  <div class="heading"><div><h2>주 PC에서 장부 공유 중</h2><p>${esc(net.address)} · TCP ${net.port} · 등록된 PC ${net.peers.length}대 · 남은 초대 ${net.waiting||0}개</p></div>
   <div class="actions">${btn('공유 중지','stopShare')}${btn('한 대 초대','invite','plus')}${btn('여러 대 초대','batchInvite','people','primary')}</div></div>
  <p class="note">여러 대 초대에서는 창구별로 다른 파일을 한 번에 만듭니다. 각 PC에 지정한 파일 하나만 전달하세요. 주 PC를 끄면 다른 창구에서 접수할 수 없습니다.</p>
  ${shiftPanel()}
  ${net.waiting?`<div class="inlineActs">${btn('남은 초대 취소','withdraw','','subtle')}</div>`:''}
  ${net.peers.length?`<div class="scroll"><table><thead><tr><th>PC 이름</th><th>권한</th><th>장부 코드</th><th>해주 버전</th><th>최근 연결</th><th>관리</th></tr></thead><tbody>${net.peers.map(p=>`<tr>${cell(p.name)}${cell(deskRole(p))}<td>${codeBadge(p.bookCheck)}</td><td title="등록 ${esc(p.date)}">${p.versionMismatch?badge('갱신 필요','sand'):esc(p.release||'확인 전')}</td><td>${p.pendingSave?badge('저장 확인 중','sand'):p.recent?badge('최근 연결','green'):''} ${esc(p.seen||'연결 대기')}</td><td>${btn('등록 취소','revoke','','mini',p.id)}</td></tr>`).join('')}</tbody></table></div>`:empty('아직 연결된 PC가 없습니다.','screen')}</div>`;
 return s+`<div class="supportGrid">${card('db','이 PC를 주 PC로 사용','이 컴퓨터의 장부를 다른 직원과 공유합니다. 자료를 보관할 컴퓨터 한 대에서만 시작하세요.',btn('공유 시작','startShare','link','primary'))}
 ${card('screen','다른 주 PC에 연결','주 PC가 만든 초대 파일을 여세요. 연결 중에는 주 PC의 자료만 보입니다. 각 PC의 별도 장부는 자동으로 합쳐지지 않습니다.',btn('초대 파일 열기','connect','upload'))}</div>
 <div class="panel pad"><h2>여러 PC에서 사용하기</h2><ol><li>신뢰할 수 있는 사내 네트워크에서 주 PC 한 대만 공유를 켭니다.</li><li>주 PC에서 창구별로 초대 파일을 만들고 해당 직원에게만 전달합니다.</li><li>각 PC에서 프로그램을 실행하고 <b>PC 연결 → 초대 파일 열기</b>를 선택합니다.</li><li>연결 후에는 주 PC에서만 전체 백업과 회계 내역 취소가 가능합니다. 모든 등록 PC에서 신도 정보와 거래 내역을 볼 수 있습니다. 상담 기록은 주 PC에서만 볼 수 있습니다.</li></ol><p class="hint">포트 ${net.port}를 인터넷에 공개하지 마세요. 공유를 중지하면 다른 PC는 이 장부에 접근할 수 없습니다.</p></div>`
}
function formLayer(title,body,button,action,cl='narrow'){
 showLayer(title,body,submitButtons(button),cl,'utility');
 $('#utility').onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget,el=form.querySelector('[type=submit]');if(el.disabled)return;el.disabled=true;
  try{await action(new FormData(form),form)}catch(err){problem(err)}finally{el.disabled=false}
 }
}
const filePick=(label,ext)=>`<label class="field"><span>${label}</span><input type="file" accept="${ext}" name="file" required></label>`;
const passwordField=(label,key)=>field(label,key,'','password',{required:true,limit:200,attr:'minlength="8" autocomplete="new-password"'});
actions.backup=()=>formLayer('장부 백업',`<p class="note">비밀번호가 없으면 복원할 수 없습니다. 파일과 비밀번호를 따로 보관하세요.</p>${passwordField('백업 비밀번호 · 8자 이상','password')}${passwordField('비밀번호 확인','again')}`,'백업 내려받기',async d=>{
 if(d.get('password')!==d.get('again'))throw Error('비밀번호가 일치하지 않습니다.');
 const blob=await api('backup',{password:d.get('password')},true);
 download(blob,filename('장부')+'.kdb');closeLayer(true);toast('다운로드 폴더에서 백업 파일을 확인해 주세요.')
});
function omittedRows(p){
 if(!p.omitted?.length)return '';
 return `<section id="skipReview" class="note ${p.held?'warn':''}">
 <h3>전체 ${fmt(p.counts.csv)}행 중 ${fmt(p.total)}명 추가 · ${fmt(p.held)}행 보류 · ${fmt(p.skip)}행 중복</h3>
 <p>원본의 제목 줄을 포함한 행 번호입니다. CSV에서 여러 줄인 칸은 한 행으로 셉니다. 보류한 자료는 저장하지 않습니다. 아래 목록을 받아 원본과 대조한 후 수정한 행만 다시 가져오세요.</p>
 ${p.omitted.map(g=>`<p><b>${g.held?'보류':'중복'} ${fmt(g.lines.length)}건</b>　${esc(g.reason)}<br>${g.lines.slice(0,12).join(', ')}행${g.lines.length>12?' 외 '+fmt(g.lines.length-12)+'건':''}</p>`).join('')}
 <button type="button" id="skipList" class="btn soft">${ico('download')}제외 목록 저장 · 행 번호와 사유</button></section>`
}
function bindOmitted(p){
 const link=$('#skipList');if(!link)return;
 link.onclick=()=>{
  const lines=p.omitted.flatMap(g=>g.lines.map(n=>[n,g.held?'보류':'중복',g.reason])).sort((a,b)=>a[0]-b[0]);
  textFile(csvText([['원본 행','처리','사유'],...lines]),filename('가져오기_제외')+'.csv','text/csv')
 }
}
function transfer(op){
 const restoring=op==='restore',transition=!restoring&&!S.status.demo;
 const isBackup=file=>transition&&/\.(sql|zip|gz)$/i.test(file?.name||'');
 if(S.status.demo&&!confirm('연습 장부입니다. 실제 개인정보를 가져오지 마세요. 연습을 계속할까요?'))return;
 const desc=restoring?'장부를 바꾸지 않고 백업 무결성, 거래 합계와 기준일을 확인합니다. 복원하려면 공유하지 않는 빈 장부가 필요합니다.':'신도 CSV·탭 구분 텍스트(.tsv, .txt) 또는 엑셀 첫 시트(.xlsx)는 100MB까지 열 수 있습니다. UTF-8, CP949 또는 BOM이 있는 UTF-16을 지원합니다. .xls는 복사본을 .xlsx로 다시 저장하세요. 전화·우편·신도번호의 앞자리 0을 확인한 뒤 텍스트로 저장하세요. '+(transition?'금강 SQL 백업(.sql, .gz, .zip)은 512MB까지 전환 모드에서 대조합니다.':'연습 SQL(.sql)은 100MB까지 열 수 있습니다.');
 formLayer(restoring?'장부 복원':'기존 자료 가져오기',`<p class="note">${desc}</p>${restoring&&S.status.rescue?rescueBanner():''}${filePick('파일 선택',restoring?'.kdb':transition?'.csv,.tsv,.txt,.xlsx,.xls,.sql,.zip,.gz':'.sql,.csv,.tsv,.txt,.xlsx')}${restoring?passwordField('백업 비밀번호','password'):transition?'<div id="sqlOptions"></div>':''}`,'미리 보기',async(data,form)=>{
   if(isBackup(data.get('file'))){
    if(!form.querySelector('#field-scope'))throw Error('파일을 다시 선택하고 금강 자료 범위를 확인하세요.');
    return submitBackup(data,form)
   }
   const preview=await api(op,data),counts=preview.added||preview.counts||{};
   if(!form.isConnected)return;
   if(preview.directory){listPreview(preview,data);return}
   const can=restoring?preview.empty&&!S.status.network.hosting:preview.total>0;
   let html=`<p class="note">${esc(preview.format||preview.at)} · ${fmt(preview.total)}건 ${preview.skip?' · 중복 '+preview.skip+'건 제외':''}</p>
    <dl class="fields">${Object.entries(counts).map(([k,v])=>`<div><dt>${esc(labels[k]||k)}</dt><dd>${fmt(v)}건</dd></div>`).join('')}</dl>
    ${omittedRows(preview)}
    ${(preview.warnings||[]).map(x=>`<p class="hint">${esc(x)}</p>`).join('')}
    ${preview.example?.length?`<table><thead><tr><th>구분</th><th>이름 / 항목</th><th>불명</th><th>날짜</th></tr></thead><tbody>${preview.example.map(x=>`<tr>${cell(labels[x.kind])}${cell(x.name)}${cell(x.dharma)}${cell(x.day?[x.day,x.calendar].filter(Boolean).join(' '):'')}</tr>`).join('')}</tbody></table>`:''}`;
   if(restoring)html+=backupProof(preview);
   if(!can){showLayer('파일 확인',html+`<p class="note warn">${restoring?'점검을 마쳤습니다. 이 장부에는 복원하지 않았습니다. 복원할 때는 공유하지 않는 빈 해주 장부를 사용하세요.':'추가할 새 자료가 없습니다.'}</p>`,btn('닫기','close')+(restoring&&!S.status.demo?btn('빈 장부 따로 열기','newBook','plus','primary','restore'):''));bindOmitted(preview);return}
   if(preview.held)html+=`<label class="agree"><input type="checkbox" required name="holdOthers">보류 ${fmt(preview.held)}행은 제외하고 신규 ${fmt(preview.total)}명만 반영합니다.</label>`;
   html+=`<label class="agree"><input type="checkbox" required>${restoring?'이 백업을 빈 장부에 복원합니다.':'현재 장부에 표시된 자료를 추가합니다. 원본과 건수를 확인했습니다.'}</label>`;
   formLayer('반영 전 확인',html,restoring?'복원 실행':'가져오기 실행',async(checked,confirmation)=>{
    if(checked.has('holdOthers'))data.set('holdOthers','yes');else data.delete('holdOthers');
    data.set('confirm','yes');data.set('fingerprint',preview.fingerprint||'');data.set('version',preview.version??0);
    const result=await api(op,data);if(confirmation.isConnected)closeLayer(true);
    if(restoring)S.status=await api('status');
    await sync(true);draw();
    toast(fmt(result.total)+'건을 반영했습니다.'+(result.held?' '+fmt(result.held)+'행은 보류했습니다.':''))
   },'');
   bindOmitted(preview)
 });
 if(transition){
  const picker=$('#utility input[type=file]'),options=$('#sqlOptions');
  picker.onchange=()=>{options.innerHTML=isBackup(picker.files[0])?backupOptions():''}
 }
}
actions.import=()=>transfer('import');actions.restore=()=>transfer('restore');
actions.audit=async()=>{
 const log=await api('history');
 showLayer('최근 변경 이력',log.length?`<p class="hint">최근 250건까지 표시합니다.</p><div class="scroll"><table><thead><tr><th>일시</th><th>PC</th><th>작업</th><th>번호</th><th>사유</th></tr></thead><tbody>${log.map(x=>`<tr>${cell(x.when)}${cell(x.who)}${cell(labels[x.kind]+' '+x.action)}${cell(x.code)}${cell(x.reason,'limit')}</tr>`).join('')}</tbody></table></div>`:empty('아직 변경 내역이 없습니다.'),'','broad')
};
async function changeNetwork(payload){
 const data=await api('network',payload);closeLayer(true);
 if(['connect','disconnect'].includes(payload.op)){screenChannel?.postMessage('role');location.reload();return}
 S.status=await api('status');draw();return data
}
actions.startShare=()=>{
 const net=S.status.network;
 if(!net.addresses.length)throw Error('사용 가능한 사내 네트워크 주소가 없습니다.');
 formLayer('주 PC 공유 시작',`<p class="note">선택한 네트워크의 ${net.port}번 포트에서 등록한 PC의 연결을 받습니다. Windows 방화벽은 자동 변경하지 않습니다.</p>${select('사내 네트워크 주소','address',net.addresses[0],net.addresses)}
 <label class="agree"><input type="checkbox" required>신뢰하는 내부망이며 다른 PC의 장부 열람과 입력을 허용합니다.</label>`,'공유 시작',d=>changeNetwork({op:'start',address:d.get('address')}))
};
actions.invite=()=>formLayer('새 PC 초대',field('직원 또는 창구 이름','name','','text',{required:true,limit:30,placeholder:'예: 접수 2번 창구'})+inviteRole()+'<p class="hint">초대 파일은 한 번만 사용할 수 있습니다. 등록 후에는 파일을 폐기하세요.</p>','초대 파일 저장',async d=>{
 const data=await changeNetwork({op:'invite',name:d.get('name'),...selectedRole(d)});textFile(data.ticket,'종무실_초대_'+d.get('name').replace(/[^\w가-힣 ]/g,'')+'.kdesk');toast('초대 파일을 15분 안에 사용하세요.')
});
actions.connect=()=>formLayer('주 PC에 연결',filePick('초대 파일 (.kdesk)','.kdesk')+'<p class="hint">한 창구에 배정된 .kdesk 파일 하나만 사용하세요. 사용을 마친 파일은 폐기하세요.</p><label class="agree"><input type="checkbox" required name="approved">주 PC에서 직접 전달받은 파일입니다. 이 PC의 장부는 따로 유지됩니다.</label>'+invitationTestButton('file'),'연결',async d=>{
 if(d.get('file').size>4096)throw Error('올바른 초대 파일을 선택하세요.');
 const text=await d.get('file').text();let ticket;
 try{ticket=JSON.parse(text)}catch{throw Error('초대 파일을 다시 선택하세요.')}
 if(rows('ledger').length||rows('request').length){
  if(!confirm('이 PC에 기존 접수 '+fmt(rows('request').length)+'건, 거래 '+fmt(rows('ledger').length)+'건이 있습니다. 연결하면 해당 내역은 별도 보관되고 자동으로 합쳐지지 않습니다. 이 PC에서 주 PC 장부로 전환할까요?'))return
 }
 if(!await compareInvitation(ticket))return;
 await changeNetwork({op:'connect',data:text})
});
async function compareInvitation(ticket){
 if(S.status.installed&&ticket?.sourceCode&&/^[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/.test(ticket.sourceCode)){
  const source=await api('source-id',{}).catch(()=>null);
  const code=source?.local||source?.alternative?'개별 대조 필요':source?.code||'확인 불가';
  if(code!==ticket.sourceCode&&!confirm('금강 장부 코드가 다릅니다. 이 PC는 '+code+', 주 PC는 '+ticket.sourceCode+'입니다. 두 곳이 서로 다른 사찰이면 취소하세요. 같은 장부를 사용하실 건가요?'))return false;
 }
 return true
}
actions.revoke=id=>{if(confirm('이 PC의 등록을 취소할까요? 다시 연결하려면 새 초대 파일이 필요합니다.'))return changeNetwork({op:'revoke',id})};
actions.stopShare=()=>{if(confirm('공유를 중지하면 다른 PC는 장부에 연결할 수 없습니다. 중지할까요?'))return changeNetwork({op:'stop'})};
actions.disconnect=()=>{if(confirm('주 PC 연결을 해제하고 이 PC의 별도 장부로 돌아갈까요? 다시 연결하려면 주 PC에서 등록 취소 후 새 초대가 필요합니다.'))return changeNetwork({op:'disconnect'})};
function paper(title,body,klass=''){
 const org=office();
 $('#paper').innerHTML=`<article class="${klass}">${S.status.demo?'<b>연습용 · 실제 증빙으로 사용할 수 없습니다.</b>':''}<h1>${esc(title)}</h1>${body}${['tablet','receiptDoc'].includes(klass)?'':`<footer>${esc([org.name,org.address,org.phone].filter(Boolean).join('  ·  '))}</footer>`}</article>`;
 document.body.classList.add('printing');window.print()
}
window.addEventListener('afterprint',()=>{document.body.classList.remove('printing');$('#paper').replaceChildren()});
function gridPrint(headers,values){
 return `<table><thead><tr>${headers.map(k=>'<th>'+esc(k)+'</th>').join('')}</tr></thead><tbody>${values.map(v=>'<tr>'+v.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')}</tbody></table>`
}
actions.printList=()=>{
 const [cols,...lines]=exportRows();
 if(!lines.length)throw Error('인쇄할 항목이 없습니다.');
 if(lines.length>1000)throw Error('기간이나 검색 조건으로 인쇄 범위를 1,000건 이하로 줄여 주세요.');
 const hide=['메모','비고','이전번호','우편번호','축원 내용','집전화','접수번호','영가명','성별','음양','처리자'];
 const project=list=>list.filter((_,i)=>!hide.includes(cols[i])||S.page==='spirit'&&cols[i]==='영가명');
 const totals=S.page==='ledger'?`<p>수입 ${won(exactSum(filtered().filter(r=>r.flow==='in')))} · 지출 ${won(exactSum(filtered().filter(r=>r.flow==='out')))}</p>`:'';
 paper(listDefs[S.page][0],`<p>${esc([S.when,S.start,S.end].filter(Boolean).join(' ~ '))} · 총 ${lines.length}건</p>${totals}${gridPrint(project(cols),lines.map(project))}`,'listprint')
};
actions.print=id=>{
 const r=find(id);
 if(r.kind==='spirit')return paper('위패',`<div class="tabletborder"><div>${esc([r.category,r.name,'영가'].filter(Boolean).join(' '))}</div><small>복위 ${esc(person(r))}</small></div>`,'tablet');
 if(r.kind==='request'){
   const applicant=find(r.link),spirit=find(r.spiritId);
   const family=r.participants?r.participants.map(find).filter(Boolean):applicant?rows('member').filter(p=>p.id===(applicant.link||applicant.id)||p.link===(applicant.link||applicant.id)).sort((a,b)=>Number(!!a.link)-Number(!!b.link)):[];
   return paper('축원문',`<div class="prayer"><p>${esc(r.day)} ${esc(r.end?' ~ '+r.end:'')}</p><h2>${esc(r.name)}</h2><p>${esc(applicant?.address)}</p><h3>신청자　${esc(person(r))}</h3>
   ${spirit?'<p>영가　'+esc(spirit.name)+'</p>':''}${family.map(p=>`<p>${esc([p.relation,p.name,p.dharma,p.calendar,p.day].filter(Boolean).join('　'))}</p>`).join('')}<div>${esc(r.intention)}</div></div>`)
 }
 if(r.kind==='ledger')return paper(r.flow==='in'?'입금 확인증':'지출 확인증',`<p>${esc(r.code)}　${esc(r.day)}</p>${gridPrint(['항목','내용'],[['신도 / 거래처',person(r)],['내역',r.name],['구분',r.category],['금액',won(r.amount)],['결제 수단',r.method]])}<p>내부 확인용입니다. 세액공제용 기부금영수증으로 사용할 수 없습니다.</p>`);
 if(r.kind==='member'){
  const family=rows('member').filter(p=>p.id===(r.link||r.id)||p.link===(r.link||r.id)).sort((a,b)=>Number(!!a.link)-Number(!!b.link));
  return paper('신도 가족 명부',gridPrint(['관계','이름','불명','생년월일','연락처'],family.map(p=>[p.relation,p.name,p.dharma,p.day,p.phone||p.land])))
 }
 if(r.kind==='event')return paper(r.name+' · 접수 명단',gridPrint(['신청자','접수일','등번호','동참금','남은 금액'],sortByPlace(rows('request').filter(x=>x.eventId===id)).map(x=>[person(x),x.day,x.place,won(x.amount),won(balance(x))])))
};

function deskRole(peer){return peer.viewOnly?'조회 전용':peer.maskContacts?'간편 접수 입력 · 연락처 가림':peer.counterOnly?'간편 접수 입력':'조회 및 입력'}
function selectedRole(form){
 const v=form.get('access');
 if(!['write','counter','masked','view'].includes(v))throw Error('창구 권한을 선택하세요.');
 return {viewOnly:v==='view',counterOnly:v==='counter'||v==='masked',maskContacts:v==='masked'}
}
function roleAdvice(value){
 const help={
  masked:'신도 등록과 간편 접수·수납을 할 수 있습니다. 전화 끝 네 자리만 공유하며 주소·이메일·생일·기일·메모·축원 내용은 보내지 않습니다.',
  counter:'신도 등록과 간편 접수·수납을 할 수 있습니다. 전체 연락처와 주소도 볼 수 있습니다.',
  view:'내용을 바꿀 수 없지만 전체 연락처와 주소를 볼 수 있습니다.',
  write:'기존 자료를 수정하고 접수·회계를 입력할 수 있습니다. 전체 연락처와 주소도 볼 수 있습니다.'
 };
 return `<b>${value==='masked'?'연락처 가림':'연락처 공개'}</b>　${esc(help[value])} 모든 권한에서 이름, 가족 관계와 금액이 보입니다.`
}
function inviteRole(){
 return select('창구 권한','access','masked',[['masked','간편 접수 입력 · 연락처 가림'],['counter','간편 접수 입력'],['view','조회 전용'],['write','조회 및 입력']])+
  `<div id="roleAdvice" class="note wide" aria-live="polite">${roleAdvice('masked')}</div>`
}
document.addEventListener('change',e=>{
 if(e.target.id!=='field-access'||!$('#roleAdvice'))return;
 const advice=$('#roleAdvice');
 advice.classList.toggle('warn',e.target.value!=='masked');
 advice.innerHTML=roleAdvice(e.target.value);
 const agreement=$('#utility .agree input[type=checkbox]');if(agreement)agreement.checked=false
});
actions.batchInvite=()=>{
 formLayer('여러 대 초대',`<p class="note">주 PC를 1번으로 정했다면 2번부터 19개를 만드세요. 각 창구의 초대는 한 번만 사용할 수 있습니다.</p>
  <div class="formgrid">
  ${field('창구 이름','name','접수','text',{required:true,limit:24})}${inviteRole()}
  ${field('시작 번호','start',2,'number',{required:true,attr:'min="1" max="999"'})}${field('초대할 PC 수','count',19,'number',{required:true,attr:'min="1" max="49"'})}
  ${select('준비할 자료','package','zip',[['zip','초대 파일만 · ZIP'],['kit','창구별 폴더 · 해주 포함']])}
  ${select('초대 파일 유효 시간','minutes','60',[['15','15분'],['60','1시간'],['120','2시간']])}
  </div><p id="batchRange" class="hint"></p>
  <label class="agree"><input type="checkbox" required>각 창구에 지정한 파일 또는 폴더만 전달합니다. 같은 이름으로 다시 만들면 이전의 미사용 초대가 취소됩니다.</label>`,
  '초대 파일 만들기',async d=>{
   const payload={op:'batch',name:d.get('name'),minutes:Number(d.get('minutes')),start:Number(d.get('start')),count:Number(d.get('count')),...selectedRole(d)};
   if(d.get('package')==='kit')return createDeskFolders(payload);
   const blob=await api('network',payload,true);
   download(blob,filename('창구초대')+'.zip');closeLayer(true);S.status=await api('status');draw();
   toast('초대 파일 '+payload.count+'개를 압축해 저장했습니다.')
  },'');
 const range=()=>{const el=$('#utility').elements;const start=Number(el.start.value),count=Number(el.count.value);
  const full=el.package.value==='kit';
  $('#batchRange').textContent='창구 번호　'+start+'번 ~ '+(start+count-1)+'번　·　총 '+count+'대'+
   (full?'　·　'+S.status.architecture+' 실행 파일 포함, 약 '+fmt(count*70)+' MB. 담당자 전용 드라이브를 선택하세요.':'　·　압축은 주 PC에서만 풀어 주세요.');
  $('#utility [type=submit]').textContent=full?'창구별 폴더 만들기':'초대 파일 만들기'
 };
 $('#utility').addEventListener('input',range);range()
};
actions.withdraw=()=>{if(confirm('아직 사용하지 않은 초대를 모두 취소할까요? 이미 등록한 PC는 계속 연결됩니다.'))return changeNetwork({op:'withdraw'})};
