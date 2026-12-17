'use strict';
const fromKumgang=r=>!!r.sourceHash||/^(sindo|youngga|haengsa|suib|keumcld|chuck_memo|jeonggi_hs|sunab|ysgs|sujicd|hsjeobsu|yghs|hmaster|kg):/.test(r.external||'');
let sourceCode='',sourceCaution=false;
actions.compareSource=async()=>{
 const response=await api('source-id',{});
 sourceCode=response.code;sourceCaution=response.local||response.alternative;if(S.page==='bridge')paintPage();
};
actions.legacyList=kind=>go(kind,{filter:kind==='history'?'all':'legacy'});
function sourcePanel(){
 if(S.status.demo)return '<p class="note">연습 장부입니다. 실제 금강 자료를 불러오지 마세요.</p>';
 return `<div class="panel sourceLine">
  <span class="chip green">${ico('screen',22)}</span><div class="grow"><h2>이 PC의 금강 장부</h2>
  <p>${sourceCaution?'이 PC 안의 서버이거나 별도 설정이 있습니다. 코드가 같아도 장부는 따로 확인하세요.':S.status.installed?'각 창구의 코드를 비교하세요. 코드가 다르면 같은 장부인지 먼저 확인하세요.':'표준 설치 폴더에서 금강 설정을 찾지 못했습니다. 주 PC에서 백업 파일을 사용할 수 있습니다.'}</p></div>
  ${sourceCode?`<output class="sourceCode">${esc(sourceCode)}</output>`:''}
  ${S.status.admin&&S.status.installed?btn(S.status.bridgeOptions?.live?'금강 조회 열기':'금강 실시간 조회','liveStart','db','primary'):''}
  ${btn('여러 PC 대조','survey','people')}${S.status.installed?btn(sourceCode?'코드 다시 확인':'장부 코드 확인','compareSource','refresh'):''}${S.status.admin&&S.status.installed?btn('연결만 점검','checkInstalled','db','soft'):''}</div>`
}
function legacyCounts(){
 const stats=[['member','금강 신도','명','people'],['spirit','금강 영가','위','lotus'],['history','이전 내역','건','book']];
 return `<div class="panel legacyCounts">${stats.map(([kind,label,unit,icon])=>{
  const n=rows(kind).filter(fromKumgang).length;
  return `<button type="button" data-fn="legacyList" data-arg="${kind}">${ico(icon,22)}<span>${label}<b>${fmt(n)}<small>${unit}</small></b></span>${ico('right',16)}</button>`
 }).join('')}</div>`
}
function bridgeState(){
 const b=S.bridge,o=S.status.bridgeOptions||{},different=sourceCode&&b&&!b.code.startsWith('FILE')&&b.code!==sourceCode;
 const check=o.lastCheck;
 const summary=check?`<div class="note ${check.changed?'warn':''}" id="sourceCheck" role="status">
 <b>자동 확인　${esc(check.at)}</b>　${check.changed?'변경 사항을 반영하지 않았습니다.':'새 변경 사항이 없습니다.'}
 ${check.changed?`<p>추가 ${fmt(check.added)}건　변경 ${fmt(check.updated)}건　보류 ${fmt(check.held+check.skipped)}건　원본에서 찾지 못함 ${fmt(check.absent)}건</p>
 ${check.conflict?'대조가 필요해 자동 확인을 중지했습니다. ':''}‘지금 갱신’에서 최신 자료를 대조한 뒤 ‘해주에 반영’을 누르세요.`:''}</div>`:'';
 const paused=rows('history').filter(h=>h.sourceHeld).length;
 const warn=!!(S.sourceAttention||o.attention||o.issue);
 const caption=o.checking?'자동 확인 중':warn?'갱신 확인 필요':o.minutes?'자동 확인 · '+o.minutes+'분':b?.mode==='db'?'직접 갱신':'백업 파일';
 return (b?`<section class="panel bridgeStatus">
 <div><div class="bridgeLabel">${badge(caption,warn?'sand':'green')}<b>${b.mode==='db'?'금강 DB':'금강 SQL'} · ${esc(b.code)}</b></div>
 ${b.mode==='file'?`<p>SQL 백업 시각　<strong>${esc(b.dumpedAt||'날짜 표시 없음')}</strong>${b.fileId?'　·　파일 지문 '+esc(b.fileId):''}</p>`:''}
 <p>마지막 반영 자료를 읽은 시각　<strong>${esc(b.at)}</strong>　·　${esc(scopeLabel(b.scope))}${o.next?'　·　다음 확인 '+esc(o.next):''}</p>
 <p>추가 ${fmt(b.added)}건　갱신 ${fmt(b.updated)}건${b.linked?' (신도 연결 '+fmt(b.linked)+'명 포함)':''}　유지 ${fmt(b.same)}건　보류 ${fmt(b.held+b.skipped)}건　원본에서 찾지 못함 ${fmt(b.absent)}건</p></div>
 ${S.status.admin?`<div class="actions">${o.saved?btn('지금 갱신','bridgeRefresh','refresh','primary'):''}${overlapButton()}${o.minutes?btn('자동 확인 중지','bridgePause'):''}${o.saved?btn('연결 정보 지우기','bridgeForget','','subtle'):''}</div>`:''}
 </section>${summary}${warn&&!o.issue&&!check?.changed?'<p class="note warn">금강 갱신 확인 필요 · 창구는 마지막 반영분을 사용합니다. 이전 미납을 받기 전에 주 PC에서 원본을 다시 대조하세요.</p>':''}${paused?`<p class="note warn"><b>이전 행사 ${fmt(paused)}건 수납 보류</b>　주 PC에서 최신 행사 명단과 금액을 대조해 주세요. 보류된 접수는 확인 전까지 입금할 수 없습니다.</p>`:''}${S.status.admin?sourceInventory(b.coverage):''}`:'')+(o.issue?`<p class="note warn">${esc(o.issue)} 마지막으로 불러온 자료는 계속 사용할 수 있습니다.</p>`:'')+(different?'<p class="note warn">이 PC의 금강 코드와 해주에서 불러온 장부의 코드가 다릅니다. 담당자와 확인해 주세요.</p>':'')
}
function bridgeView(){
 const admin=S.status.admin;
 return pageHeading('전환 모드','금강장사 자료와 해주 장부를 한 화면에서 확인합니다.',admin?(!S.status.demo?btn('장부 관리','books','book'):'')+btn('해주 백업','backup','download'):'')+
 bridgeState()+sourcePanel()+livePanel()+
 `<section class="bridgeFlow panel">
  <div><span class="eyebrow">금강장사</span><h2>기존 자료 불러오기</h2><p>신도와 가족, 영가, 이전 행사와 회계 자료를 확인합니다. 금강 원본은 그대로 유지됩니다.</p>
   <div class="actions">${admin?(S.status.demo?btn('연습 파일 열기','import','upload'):btn('금강 DB 연결','bridgeConnect','db','primary')+btn('SQL 백업 열기','bridgeFile','upload')+btn('외장 백업 찾기','externalFolder','search','soft')+btn('백업끼리 대조','compareBackups','search')+btn('이 PC에서 찾기','knownBackup','','subtle')):goLink('주 PC 연결 확인','network')}</div></div>
  <span class="flowArrow">${ico('right',26)}</span>
  <div><span class="eyebrow">해주 종무실</span><h2>오늘부터 여기서 접수</h2><p>F2로 금강 신도를 찾아 새 접수와 입금을 기록하세요. 새 내역은 해주에만 저장됩니다.</p>
  <div class="actions">${btn('금강 신도 보기','legacyList','people','','member')}${btn('새 접수','new','plus','soft','request')}</div></div>
 </section>`+listPanel()+legacyCounts()+previousEventPanel()+carrySummary()+
 `<p class="note">${admin?'한 장부는 주 PC 한 대에서만 불러오세요. 다른 PC는 ‘PC 연결’에서 주 PC에 연결합니다.':'금강 자료는 주 PC에서 불러옵니다. 이 창구에서는 주 PC의 자료로 접수를 진행하세요.'} 금강의 이전 입출금은 해주 결산에 포함되지 않습니다. 같은 입금을 두 장부에 중복 입력하지 마세요.</p>`;
}
