'use strict';
const codeStatus=value=>value==='match'?'일치':value==='different'?'다름':'미확인';
const codeBadge=value=>badge(codeStatus(value),value==='match'?'green':value==='different'?'sand':'');
const homeButton=(title,page,icon,cl='')=>`<button type="button" class="btn ${cl}" data-go="${page}">${ico(icon)}${esc(title)}</button>`;
function setupBanner(){
 if(S.status.demo)return '';
 if(S.status.network.client){
  if(S.status.network.bookCheck==='different')return `<p class="note warn">연결할 때 이 PC와 주 PC의 금강 장부 코드가 달랐습니다. 접수 전 같은 장부인지 확인하세요. ${goLink('연결 정보','network')}</p>`;
  return ''
 }
 if(db.size||S.status.network.hosting)return '';
 if(S.status.seat)return preparedBanner();
 return `<div class="launchLine panel"><span class="chip green">${ico('settings',23)}</span><div class="grow"><h2>처음에는 주 PC 한 대만 준비하세요</h2><p>다른 창구는 초대 파일로 연결하면 같은 장부를 봅니다.</p></div>
 <div class="actions">${homeButton('처음 설정','setup','book','soft')}${btn('초대 파일 열기','connect','upload')}</div></div>`
}
function deskProgress(net){
 if(net.client)return `<section class="setupClient panel launchLine"><span class="chip green">${ico('screen',24)}</span>
 <div class="grow"><h2>${esc(S.status.operatorName)} · ${S.connected?'주 PC 사용 중':'주 PC 연결 확인 필요'}</h2>
 <p>처음 등록할 때 금강 장부 코드　${codeBadge(net.bookCheck)}　${net.bookCheck==='different'?'다른 장부일 수 있습니다. 접수 전에 꼭 확인하세요.':'가구와 금액도 대조하세요.'}</p></div>
 ${btn('연결 확인','testDesk','refresh')}</section>`;
 if(!net.hosting)return `<p class="setupClient hint">${goLink('처음 설정과 창구 점검','setup')}</p>`;
 const pending=net.peers.filter(p=>p.pendingSave).map(p=>p.name);
 const peers=net.peers,online=peers.filter(p=>p.recent).length,changed=peers.filter(p=>p.bookCheck==='different').length;
 return `<section class="panel setupClient deskProgress"><div class="seatCounts">
  <div><span>주 PC 포함</span><strong>${peers.length+1}<small> 대 등록</small></strong></div>
  <div><span>90초 이내 연결한 창구</span><strong>${online}<small> / ${peers.length}대</small></strong></div>
  <div><span>금강 코드 다름</span><strong>${changed}<small> 대</small></strong></div>
  <div><span>코드 미확인</span><strong>${peers.filter(p=>!['different','match'].includes(p.bookCheck)).length}<small> 대</small></strong></div></div>
 <div class="slotStatus"><small class="grow">등록 시점의 설정 비교입니다. 최근 연결 시간은 화면을 열어 둔 상태에 따라 달라집니다.</small>${btn('창구 점검표','printDesks','print','mini')}</div>
 ${pending.length?`<p class="note warn" id="deskPending">마지막 연결 때 저장 확인 중　${esc(pending.join(', '))}. 해당 창구에서 마지막 저장 확인을 마친 뒤 새로 고침하세요.</p>`:''}
 ${changed?'<p class="note warn">코드가 다른 창구는 주 PC와 같은 장부를 사용해야 하는지 다시 확인하세요.</p>':''}</section>`
}
actions.testDesk=async()=>{
 S.status=await api('status');await sync(true);draw();
 toast('주 PC 장부에 연결했습니다. 신도 '+fmt(rows('member').length)+'명 · 접수 '+fmt(rows('request').length)+'건')
};
actions.openSetup=()=>go('setup');
function setupStep(n,title,body,buttons,done=false){
 return `<section class="setupStep"><span class="stepNumber ${done?'ready':''}">${done?ico('check'):n}</span><div class="grow"><h3>${esc(title)}</h3><p>${body}</p><div class="actions">${buttons}</div></div></section>`
}
function setupView(){
 const net=S.status.network,s=rows('member').length,r=rows('request').length,b=S.bridge;
 if(S.status.demo)return homeView();
 const hosting=net.hosting,client=net.client;
 return pageHeading('처음 설정','한 장부를 쓰는 창구끼리만 연결하세요. 다른 사찰의 자료는 따로 보관합니다.',homeButton('오늘의 종무','home','home')+btn('종이 접수','paperMenu','book')+btn('창구 점검표','printDesks','print'))+
 `<div class="panel launchLine setupGuide"><span class="chip green">${ico('db',24)}</span><div class="grow">
 <h2>${esc(client?S.status.operatorName+' · 연결 창구':hosting?'주 PC · 공유 중':'이 PC의 해주 장부')}</h2>
 <p>해주 ${esc(S.status.release)} · ${esc(bookNumber())}　신도 ${fmt(s)}명 · 접수 ${fmt(r)}건 · ${b?'금강 최종 확인 '+esc(b.at):'금강 자료를 아직 연결하지 않았습니다.'}</p></div>
 ${!client?btn('업무 전 점검','checkOffice','check','primary'):''}${btn('바탕화면 바로가기','shortcut','screen','soft',client?'counter':'home')}${!S.status.sandbox?btn('연습 장부 열기','practice','book'):''}</div>
 <div class="guideColumns">${client?'':`<section class="panel setupBody"><span class="eyebrow">자료를 보관할 한 대</span><h2>주 PC</h2>
 ${setupStep(1,'사찰과 원본을 확인하세요','기존 프로그램과 백업 원본은 그대로 두세요. 금강이 실행되는 PC에서 가장 최근 거래일과 낯익은 가구를 먼저 적어 두면 좋습니다.',btn('사찰 정보','office','settings')+homeButton('전환 모드','bridge','bridge','soft'),!!office().name)}
 ${setupStep(2,'금강 자료를 한 번만 불러오세요','외장 드라이브의 금강 SQL 백업 사본을 선택하거나 읽기 전용 연결을 사용하세요. 미리 보기에서 가구와 금액을 확인한 뒤 반영하세요.',btn('SQL 백업 열기','bridgeFile','upload','primary')+btn('외장 백업 찾기','externalFolder','search')+btn('금강 DB 연결','bridgeConnect','db'),!!b)}
 ${setupStep(3,'직원들이 사용할 창구를 초대하세요','공유를 켠 뒤 여러 대 초대에서 2번부터 19개를 만들 수 있습니다. 주 PC는 업무 시간 동안 켜 두세요.',hosting?btn('여러 대 초대','batchInvite','people','soft')+homeButton('연결 현황','network','screen'):btn('공유 시작','startShare','screen','soft'),hosting&&net.peers.length>0)}
 ${setupStep(4,'첫 업무 전과 하루 마감 후 백업하세요','해주에서 저장한 .kdb 파일은 다른 드라이브에 복사하고 비밀번호는 별도로 보관하세요.',btn('폴더에 저장 · 검증','savePortable','db','soft')+btn('해주 백업','backup','download')+homeButton('자료 관리','data','db'))}</section>`}
 <section class="panel setupBody"><span class="eyebrow">나머지 창구</span><h2>접수 PC</h2>
 ${setupStep(1,'장부가 같은지 비교하세요','금강이 설치돼 있으면 각 PC의 전환 모드에서 장부 코드 확인을 누르세요. 코드는 연결 설정만 비교합니다. 실제 가구 자료도 확인하세요.',homeButton('전환 모드','bridge','bridge'))}
 ${setupStep(2,'이 PC의 초대 파일만 사용하세요','주 PC에서 배정받은 .kdesk 파일 한 개가 필요합니다. 등록 후 폐기하세요. 이 컴퓨터에 SQL 자료를 다시 넣을 필요가 없습니다.',hosting?homeButton('주 PC 연결 관리','network','screen'):client?btn('연결 확인','testDesk','refresh'):btn('초대 파일 열기','connect','upload','primary'),client&&S.connected)}
 ${setupStep(3,'F2로 신도를 먼저 찾으세요','동명이인은 휴대전화와 신도번호를 확인하세요. 기도 접수에서 지금 받은 금액을 적으면 회계에 한 번만 반영됩니다.',homeButton('신도 조회','member','people')+homeButton('기도 · 행사','request','checklist'))}
 <div class="note warn"><b>기존 서버가 열리지 않을 때</b><p>최근 백업을 구하지 못했으면 우선 주 PC 한 곳에서 새 업무만 접수하세요. 이전 미납은 대조가 끝난 뒤 이어받으세요. 새 기록은 금강으로 전송되지 않습니다.</p></div></section></div>`
}
actions.printDesks=()=>{
 const net=S.status.network,peers=[...(net.peers||[])].sort((a,b)=>byPlace.compare(a.name,b.name));
 const lines=[['01','주 PC','관리자',net.hosting?'공유 중':net.client?'주 PC 대조':'',S.bridge?.code||'','□']];
 for(let i=0;i<Math.max(19,peers.length);i++){
  const p=peers[i];
  lines.push([String(i+2).padStart(2,'0'),p?.name||'',p?.viewOnly?'조회':p?.maskContacts?'간편 · 가림':p?.counterOnly?'간편':p?'입력':'',p?.recent?'최근 연결':p?'등록':'',p?codeStatus(p.bookCheck):'','□'])
 }
 paper('해주 창구 점검표',`<p>${net.hosting||net.client?esc(S.today):'날짜　20　　년　　월　　일'}　·　${esc(office().name||'사찰 ______________')}　　담당자 __________________</p>
 <p>한 장부마다 주 PC는 한 대입니다. 각 창구에서 F2로 같은 신도를 조회한 뒤 확인란에 표시하세요. 초대 파일 번호는 지정된 창구 이름과 대조하세요.</p>`+
 gridPrint(['순번','창구 이름','권한','연결','장부 코드','조회 확인'],lines)+
 '<p>코드가 다른 창구는 같은 장부인지 다시 확인하세요. 사용한 초대 파일과 압축 파일은 안전하게 정리하세요. 하루를 마치면 주 PC에서 백업하세요.</p>','listprint')
};

actions.shortcut=mode=>{
 if(S.status.demo)return;
 formLayer('바탕화면 바로가기',`<p class="note">이 PC에서 해주를 시작할 화면을 선택하세요. 창구 직원은 ‘간편 창구’로 바로 들어갈 수 있습니다.</p>
 ${select('바로 열 화면','mode',mode||'counter',[['counter','간편 창구 · 검색과 접수'],['home','종무실 · 전체 메뉴']])}
 <p class="hint">이 Windows 계정의 해주 폴더에 실행 파일을 복사하고 바탕화면에 바로가기를 만듭니다. 금강과 장부는 그대로 둡니다. 공유 설정이나 초대 파일을 복사하지 않습니다.</p>
 <p class="hint">새 버전을 받은 경우 새 Haeju.exe를 실행한 뒤 여기서 같은 바로가기를 다시 만드세요. 이미 실행 중이면 먼저 해주를 종료하세요.</p>`,'바로가기 만들기',async d=>{
  const result=await api('shortcut',{mode:d.get('mode'),confirm:true});
  showLayer('바로가기를 만들었습니다',`<p class="note">바탕화면에서 <b>${esc(result.label)}</b> 아이콘을 두 번 누르세요. 이 PC의 현재 해주 장부가 열립니다.</p>`,btn('확인','close','check','primary'),'narrow')
 })
};

function offlineView(){
 const net=S.status.network;
 return `<section class="panel offlineDesk">
 <div class="chip sand">${ico('screen',25)}</div>
 <span class="eyebrow">${esc(S.status.operatorName)}　·　주 PC ${esc(net.address)}</span>
 <h1>${S.releaseMismatch?'해주 버전을 맞춰 주세요':S.revoked?'창구 등록을 확인하세요':'주 PC 연결을 기다리고 있습니다'}</h1>
 <p>${S.releaseMismatch?'이 PC는 해주 '+esc(S.status.release)+'입니다. 주 PC와 창구의 해주를 종료하고 같은 버전으로 다시 여세요. 이전 바로가기도 새로 만드세요.':S.revoked?'주 PC에서 창구 등록을 확인하고 새 초대 파일을 받으세요.':'주 PC에서 해주가 실행 중이고 공유가 켜져 있는지 확인하세요. 이 화면을 열어 두면 자동으로 다시 연결합니다.'}</p>
 <div class="actions">${btn('다시 연결','retry','refresh','primary')}${btn('빈 접수 양식 인쇄','blankForms','print')}${goLink('PC 연결 설정','network')}</div>
 <p class="note warn">종이에 먼저 기록하세요. 저장 여부를 모르는 거래는 연결이 돌아온 뒤 기존 접수와 입금 내역을 먼저 확인하세요. 다른 장부에 다시 입력하지 마세요.</p>
 ${S.revoked||S.releaseMismatch?'':`<div>주 PC의 네트워크 주소만 바뀌었나요? ${btn('주소 변경','moveHost','screen','subtle')}</div>`}</section>`
}
actions.moveHost=()=>{
 const net=S.status.network;
 if(!net.client)return;
 formLayer('주 PC 주소 변경',`<p class="note">원래 연결한 주 PC에서 ‘PC 연결’을 열어 현재 주소를 확인하세요. 기존 창구의 등록 정보가 일치할 때만 변경합니다.</p>
 ${field('주 PC에 표시된 새 주소','address',net.address,'text',{required:true,limit:15,attr:'inputmode="decimal" autocomplete="off"'})}
 <p class="hint">주 PC가 그대로이고 주소만 바뀐 경우에 사용하세요. 장부나 초대 파일을 다시 복사할 필요가 없습니다.</p>`,'확인하고 연결',async d=>{
  await api('network',{op:'move',address:d.get('address').trim()});
  closeLayer(true);S.status=await api('status');await sync(true);draw();toast('같은 주 PC에 다시 연결했습니다.')
 })
};
function shiftPanel(){
 const s=S.status.shift||{};
 return `<section class="launchLine shiftPanel"><span class="chip green">${ico('screen',22)}</span>
 <div class="grow"><h3>${s.hours?'자동 절전 방지 중　·　'+esc(s.until)+'까지':'근무 중 주 PC가 자동 절전되지 않도록 설정할 수 있습니다'}</h3>
 <p class="hint">${s.hours?'공유나 해주를 종료하면 이 기능도 종료됩니다.':'주 PC가 잠자기 상태가 되면 다른 창구의 작업이 중단됩니다.'} 화면 잠금은 그대로 유지됩니다.</p></div>
 ${s.hours?btn('절전 방지 해제','stopShift','x'):btn('자동 절전 방지','chooseShift','screen','soft')}</section>`
}
async function changeShift(hours){
 const result=await api('shift',{hours});
 S.status.shift=result;closeLayer(true);draw();
 toast(result.hours?'주 PC에 '+result.hours+'시간 동안 자동 절전 방지를 요청했습니다.':'자동 절전 방지를 해제했습니다.')
}
actions.chooseShift=()=>{
 if(!S.status.network.hosting)return;
 formLayer('주 PC 자동 절전 방지',`<p class="note">근무 중에만 사용하세요. 전원을 연결하고 노트북 덮개는 열어 두세요.</p>
 ${select('오늘 사용할 시간','shiftHours','8',['2','4','8','12'].map(v=>[v,v+'시간']))}
 <p class="hint">주 PC의 Windows에 자동 절전 방지를 요청합니다. 화면 잠금, 전원 설정과 화면 로그아웃 시간은 바뀌지 않습니다. 직접 절전하거나 덮개를 닫거나 전원이 꺼지면 다른 창구의 작업이 중단될 수 있습니다.</p>
 <p>시간이 끝나거나 공유를 중지하거나 해주를 종료하면 요청을 해제합니다. 공유 기능은 지정한 시간이 끝난 뒤에도 유지됩니다.</p>`,
 '절전 방지 시작',d=>changeShift(Number(d.get('shiftHours'))))
};
actions.stopShift=()=>changeShift(0);
