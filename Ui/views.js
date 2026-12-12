'use strict';
// Number sums are for bounded commands only (maximum 500 rows). Use exactSum for display across a book.
const sum=(items,f=x=>x.amount)=>items.reduce((s,x)=>s+Number(f(x)||0),0);
const dateValue=x=>x.day||'';
const rowButton=(r,label,cl='cellname')=>`<button type="button" class="${cl}" data-fn="detail" data-arg="${r.id}">${esc(label||r.name)}</button>`;
function paymentStatus(r){if(scheduled(r))return badge('납부 예정','blue');if(needsReview(r))return badge('대조 필요','sand');return r.amount===0?badge('무료'):balance(r)===0?badge('완납','green'):paid(r)>0?badge('일부 납부','blue'):badge('미납','sand')}
function stateBadge(r){return r.state==='done'?badge('완료'):badge('진행 중','green')}
function stats(items,cl=''){
 return `<div class="stats ${cl}">${items.map(([title,count,unit,icon,color,action])=>`<${action?'button type="button" data-fn="'+action+'"':'div'} class="stat"><span class="chip ${color}">${ico(icon,21)}</span><span><span class="statname">${title}</span><strong>${fmt(count)}<small>${unit}</small></strong></span></${action?'button':'div'}>`).join('')}</div>`
}
actions.members=()=>go('member');
function recentTable(items){
 return `<div class="scroll"> <table class="compact"><thead><tr><th>신청자</th><th>접수 내용</th><th class="num">동참금</th><th>납부 상태</th><th></th></tr></thead><tbody>
 ${items.map(r=>`<tr data-fn="detail" data-arg="${r.id}"><td>${rowButton(r,person(r))}</td><td>${esc(r.name)}</td><td class="num">${won(r.amount)}</td><td>${paymentStatus(r)}</td><td class="arrow">${ico('right',16)}</td></tr>`).join('')}</tbody></table>${items.length?'':empty('오늘 접수한 내역이 없습니다.','checklist','기도나 행사 신청을 받으면 이곳에 표시됩니다.')}</div>`
}
function dayItems(day){
 return agendaItems(day)
}
function agenda(day,limit=30){
 const items=dayItems(day);
 return items.length?`<div class="timeline">${items.slice(0,limit).map((r,i)=>`<div class="slot ${r.state==='done'?'done':''}"><time>${esc(r.time||'종일')}</time><span class="dot ${r.kind==='event'?'orange':''}"></span><button type="button" data-fn="detail" data-arg="${r.id}"><b>${esc(r.name)}</b><small>${esc(r.place||labels[r.kind])}</small></button>${r.kind==='plan'?tool(r.state==='done'?'완료 취소':'일정 완료','complete','check',r.id):''}</div>`).join('')}</div>`:empty('등록된 일정이 없습니다.','calendar')
}
function homeView(){
 const t=S.today,today=rows('request').filter(r=>r.day===t),income=rows('ledger').filter(x=>x.day===t&&x.flow==='in'),due=rows('request').filter(x=>currentDue(x)>0);
 const memberCount=rows('member').length;
 const shortcuts=[['member','addUser','신도 등록'],['spirit','lotus','영가 등록'],['event','flame','행사 등록'],['income','up','수입 입력'],['expense','down','지출 입력'],['plan','calendar','일정 추가']];
 const qs=`<div class="shortcuts">${shortcuts.map(([kind,icon,t])=>btn(t,'new',icon,'',kind)).join('')}</div>`;
 return `<section class="hero"><div class="scene"></div><div class="heroText"><div class="dateline">${koreanDate(t)}<i></i>${esc(S.lunar)}</div>
 <h1>오늘의 종무</h1><div class="actions"><button type="button" class="btn primary" data-go="counter">${ico('screen')}간편 창구</button>${btn('기도 · 행사 접수','new','plus','','request')}${btn('신도 등록','new','addUser','','member')}<button type="button" class="btn bridgeEntry" data-go="bridge">${ico('bridge')}전환 모드</button></div></div></section>
 ${setupBanner()}
 ${stats([['오늘 접수',today.length,'건','checklist','green','todayRequests'],['오늘 수입',exactSum(income),'원','wallet','blue','todayLedger'],['미납 접수',due.length,'건','clock','sand','outstanding'],['등록 신도',memberCount,'명','people','lilac','members']])}
 <div class="dash"><section class="panel"><div class="panelHead"><h2>오늘 접수 내역<span class="number">${today.length}</span></h2>${goLink('전체 보기','request')}</div>${recentTable(today.slice(0,6))}</section>
 <section class="panel today"><div class="panelHead"><h2>오늘 일정</h2>${tool('일정 추가','new','plus','plan')}</div>${agenda(t,5)}<div class="footlink">${goLink('달력 보기','plan')}</div></section></div>
 <section class="quick"><h2>자주 쓰는 업무</h2>${qs}</section>
 ${db.size&&!S.status.demo?`<div class="setupFooter">${goLink('처음 설정 · 창구 점검','setup')}</div>`:''}`
}
const listDefs={
 member:['신도 · 가족','신도 등록','member',['신도번호','이름 / 불명','가족 관계','휴대전화','생년월일','주소',''],[['all','전체'],['heads','대주'],['family','가족'],['registered','신도'],['visitor','비신도'],['unknownAddress','주소불명'],['birth','이달 생일'],['legacy','금강 자료']]],
 spirit:['영가 관리','영가 등록','spirit',['영가번호','영가명','복위자','관계','기일','위패 위치',''],[['all','전체'],['anniv','이달 기일'],['legacy','금강 자료']]],
 request:['기도 · 행사 접수','새 접수','request',['접수일','신청자','기도 · 행사명','동참금','입금액','남은 금액','납부 상태',''],[['all','전체'],['due','미납 있음'],['monthly','정기'],['future','납부 예정'],['review','대조 필요'],['paid','완납'],['open','진행 중'],['done','완료']]],
 event:['행사 관리','행사 등록','event',['행사명','구분','진행 기간','장소','기준 금액','신청 인원',''],[['all','전체'],['running','진행 중'],['future','예정'],['past','종료']]],
 ledger:['시주 · 회계','수입 입력','income',['거래일','구분','계정과목','거래 내용','신도 / 거래처','입금 수단','금액',''],[['all','전체'],['in','수입'],['out','지출']]],
 history:['이전 자료','','',['날짜','분류','신도명','항목','기록',''],[['all','전체'],['pendingLegacy','이전 미납'],['reviewLegacy','금액 대조'],['이전 행사','이전 행사'],['금강 행사 설정','행사 설정'],['이전 접수표','접수표'],['이전 영가 동참','영가 동참'],['금강 계정과목','계정과목'],['금강 예산','예산'],['이전 회계','이전 회계'],['금강 삭제 내역','삭제 내역'],['이전 수납','이전 수납'],['이전 정기납부','이전 정기납부'],['이전 일정','이전 일정'],['이전 축원','이전 축원']]]
};
const moneyCell=v=>`<td class="num">${won(v)}</td>`;
const cell=(v,cl='')=>`<td class="${cl}" title="${esc(v)}">${val(v)}</td>`;
function listRow(r){
 const n=`<td>${rowButton(r)}${r.affiliation==='비신도'?' '+badge('비신도','sand'):''}${r.dharma?`<small class="sub">${esc(r.dharma)}</small>`:''}</td>`;
 let td='',op=tool('상세 보기','detail','right',r.id);
 switch(r.kind){
  case 'member': td=cell(r.code,'code')+n+cell(r.link?person(r)+' · '+(r.relation||'가족'):'대주')+cell(r.phone||r.land)+cell(r.day)+cell(r.addressUnknown?'주소불명':r.address,'limit');break;
  case 'spirit': td=cell(r.code,'code')+n+cell(person(r))+cell(r.relation)+cell(r.day)+cell(r.place); op=tool('위패 인쇄','print','print',r.id)+op;break;
  case 'request': td=cell(r.day)+`<td>${rowButton(r,person(r))}</td>`+cell(r.name)+moneyCell(r.amount)+moneyCell(paid(r))+`<td class="num ${currentDue(r)?'unpaid':''}">${won(balance(r))}</td><td>${paymentStatus(r)}</td>`;op=monthly(r)?btn('수납표','monthSheet','','mini',r.id)+op:(balance(r)&&!needsReview(r)?btn('입금','pay','','mini',r.id):'')+op;break;
  case 'event': td=n+cell(r.category)+cell(r.day+(r.end?' ~ '+r.end:''))+cell(r.place)+moneyCell(r.amount)+cell(rows('request').filter(x=>x.eventId===r.id).length+'명');op=btn('접수','eventRequest','','mini',r.id)+op;break;
  case 'ledger': td=cell(r.day)+`<td>${r.flow==='out'?badge('지출','sand'):badge('수입','green')}</td>`+cell(r.category)+n+cell(person(r))+cell(r.method)+`<td class="num ${r.flow==='out'?'unpaid':'gain'}">${r.flow==='out'?'−':'+'}${won(r.amount)}</td>`;op=tool('확인증 인쇄','print','print',r.id)+op;break;
  case 'history':td=cell(r.day)+cell(r.category)+cell(person(r))+n+cell(r.note,'limit');op=(r.reviewNote?badge('금액 대조','sand'):carried.has(r.id)?badge('이어받음','green'):r.category==='금강 행사 설정'&&S.status.admin?btn('행사 열기','startPrevious','calendar','mini',r.id):canCarry(r)?btn('미납 '+won(r.legacyDue),'carry','','mini',r.id):'')+op;break
 }
 return `<tr data-fn="detail" data-arg="${r.id}">${td}<td class="last">${op}</td></tr>`
}
function filtered(ignoreTabs=false){
 return rows(S.page).filter(r=>{
  if(S.page==='history'&&S.event&&r.legacyEventNo!==S.event)return false;
  if(S.page==='request'&&S.event&&r.eventId!==S.event)return false;
  if(S.page==='member'&&S.group&&!memberTags(r).includes(S.group))return false;
  if(!includes(r,S.search) || S.when && r.day!==S.when || S.start && r.day<S.start || S.end && r.day>S.end)return false;
  if(ignoreTabs)return true;
  switch(S.filter){
   case 'all':return true;case 'legacy':return fromKumgang(r);case 'visitor':return r.affiliation==='비신도';case 'registered':return r.affiliation==='신도';case 'unknownAddress':return r.addressUnknown;case 'heads':return !r.link;case 'family':return !!r.link;
   case 'birth':case 'anniv':return inThisMonth(r);
   case 'due':return currentDue(r)>0;case 'monthly':return monthly(r);case 'future':return r.kind==='event'?r.day>S.today:scheduled(r);case 'review':return needsReview(r);case 'pendingLegacy':return canCarry(r);case 'reviewLegacy':return !!r.reviewNote;case 'paid':return balance(r)===0;case 'open':case 'done':return r.state===S.filter;
   case 'running':return r.day<=S.today&&(r.end||r.day)>=S.today;case 'past':return (r.end||r.day)<S.today;
   case 'in':case 'out':return r.flow===S.filter;
   default:return r.category===S.filter
  }
 }).sort((a,b)=>['ledger','request','event','history'].includes(S.page)?dateValue(b).localeCompare(dateValue(a))||b.rev-a.rev:b.rev-a.rev)
}
function pageHeading(title,subtitle,buttons=''){return `<div class="heading"><div><h1>${esc(title)}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div><div class="actions">${buttons}</div></div>`}
function listView(){
 const [title,action,kind,cols,tabs]=listDefs[S.page];
 let right=btn('목록 인쇄','printList','print')+(S.status.admin?btn('CSV','csv','download'):'');
 if(S.page==='event'&&eventMasters().length)right+=btn('금강 행사 보기','pastEvents','bridge','soft');
 if(S.page==='spirit')right+=btn('위패 모아 인쇄','spiritPapers','print','soft');
 if(S.page==='request')right+=btn('축원 · 등표','prayerPapers','print','soft')+btn('정기 접수','subscribe','calendar');
 if(S.page==='member'&&S.status.admin)right+=btn('모임 · 연락','contacts','people','soft')+btn('상담 기록','memoList','book');
 if(S.page==='ledger'&&S.status.admin)right+=btn('확인서 대장','receiptBook','file');
 if(S.page==='ledger')right+=btn('결산 · 계표','finance','book','soft')+btn('지출 입력','new','down','','expense');
 if(action)right+=btn(action,'new','plus','primary',kind);
 let date=S.page==='member'?groupFilter():'';
 if(S.page==='history'){
  const choices=rows('history').filter(x=>x.category==='금강 행사 설정').sort((a,b)=>byPlace.compare(b.legacyEventYear||'',a.legacyEventYear||'')||byPlace.compare(a.name,b.name));
  if(choices.length)date=`<select class="tagSelector" data-range="event" aria-label="금강 행사 선택">${opts([['','금강 모든 행사'],...choices.map(x=>[x.legacyEventNo,[x.legacyEventYear,x.name,'('+x.legacyEventNo+')'].filter(Boolean).join(' ')])],S.event)}</select>`
 }
 if(S.page==='request')date=eventFilter()+`<input type="date" aria-label="접수일" data-range="when" value="${esc(S.when)}">${btn('오늘','todayRequests','','mini')}`;
 if(S.page==='ledger')date=`<input type="date" aria-label="시작일" data-range="start" value="${esc(S.start)}"><span>–</span><input type="date" aria-label="종료일" data-range="end" value="${esc(S.end)}">${btn('오늘','todayLedger','','mini')}${btn('이번 달','monthLedger','','mini')}`;
 const hints={history:'이전 장부에서 가져온 조회 전용 기록입니다. 새 결산에 합산되지 않습니다.',ledger:'수입과 지출을 확인하고 기간별로 결산합니다.',member:'신도와 가족을 한 가구로 연결해 관리합니다.',request:'접수부터 입금, 미납 확인과 축원문 인쇄까지 처리합니다.',spirit:'복위자와 영가 정보를 연결하고 위패를 인쇄합니다.',event:'행사를 먼저 만들면 접수할 때 기준 금액과 기간을 불러옵니다.'};
 let html=pageHeading(title,hints[S.page],right);
 if(S.page==='ledger')html+=financeLink();
 html+=`<div id="totals">${totals()}</div><section class="panel registry"><div class="filters"><div class="tabs">${tabs.map(([v,k])=>`<button type="button" data-fn="filter" data-arg="${v}" class="${S.filter===v?'selected':''}">${k}</button>`).join('')}</div>
 <div class="filterrow"><div class="search">${ico('search')}<input type="search" placeholder="현재 목록 검색" aria-label="현재 목록 검색" id="filterTerm" value="${esc(S.search)}"></div>${date}${btn('초기화','clearFilters','refresh','subtle')}</div></div>
 <div id="results">${listContents()}</div></section>`;
 return html
}
function totals(){
 if(!['ledger','request'].includes(S.page))return '';
 const all=filtered(true);
 if(S.page==='ledger'){
  const income=exactSum(all.filter(x=>x.flow==='in')),expense=exactSum(all.filter(x=>x.flow==='out'));
  return stats([['기간 수입',income,'원','up','green'],['기간 지출',expense,'원','down','sand'],['수지 차액',income-expense,'원','wallet','blue']],'three')
 }
 return stats([['동참금 합계',exactSum(all),'원','coins','blue'],['입금액 합계',exactSum(all,paid),'원','up','green'],['현재 미납 합계',exactSum(all,currentDue),'원','clock','sand']],'three')
}
function listBody(){if($('#results')){$('#totals').innerHTML=totals();$('#results').innerHTML=listContents()}}
function listContents(){
 const data=filtered(),cols=listDefs[S.page][3];
 const size=25,pages=Math.max(1,Math.ceil(data.length/size));S.pageIndex=Math.min(S.pageIndex,pages-1);
 const page=data.slice(S.pageIndex*size,(S.pageIndex+1)*size);
 return `<div class="scroll"><table><thead><tr>${cols.map(c=>`<th class="${/금액|동참금|입금액|미납금/.test(c)?'num':''}">${c}</th>`).join('')}</tr></thead><tbody>${page.map(listRow).join('')}</tbody></table></div>
 ${data.length===0?empty('표시할 내역이 없습니다.','search','새 항목을 등록하거나 검색 조건을 변경하세요.'):''}
 <div class="pagebar"><span>총 <b>${fmt(data.length)}</b>건</span><div>${S.pageIndex>0?tool('이전 페이지','pager','left',S.pageIndex-1):''}<b>${S.pageIndex+1}</b> / ${pages} ${S.pageIndex<pages-1?tool('다음 페이지','pager','right',S.pageIndex+1):''}</div></div>`
}
function calendarView(){
 const first=localDate(S.month+'-01');const base=offset(iso(first),-first.getDay());
 let grid=['일','월','화','수','목','금','토'].map(w=>`<div class="dow">${w}</div>`).join('');
 for(let i=0;i<42;i++){
  const day=offset(base,i),items=dayItems(day);
  grid+=`<button type="button" class="datebox ${day===S.picked?'picked':''} ${day===S.today?'now':''} ${day.startsWith(S.month)?'':'outside'}" data-fn="pickDay" data-arg="${day}"><span class="calNums"><b>${Number(day.slice(-2))}</b>${moonCaption(day)}</span>${items.slice(0,2).map(x=>`<small class="${x.kind}">${esc(x.name)}</small>`).join('')}${items.length>2?'<span>+'+(items.length-2)+'</span>':''}</button>`
 }
 return pageHeading('일정 관리','양력 날짜 아래에 음력이 표시됩니다. 윤달과 기일은 등록한 구분을 따릅니다.',btn(S.showDates?'생일 · 기일 숨기기':'생일 · 기일 보기','showDates','people')+btn('음양력 변환','convertDay','calendar')+btn('재일 계산','memorial','calendar')+btn('월간 인쇄','printMonth','print')+btn('일정 추가','new','plus','primary','plan'))+
 `<div class="planning"><section class="panel"><div class="panelHead"><h2>${first.getFullYear()}년 ${first.getMonth()+1}월</h2><div class="actions">${tool('이전 달','month','left','-1')}${btn('오늘','month','','mini','0')}${tool('다음 달','month','right','1')}</div></div><div class="calendar">${grid}</div></section><section class="panel today"><div class="panelHead"><h2>${smDate(S.picked)} 일정</h2>${tool('이 날짜에 일정 추가','new','plus','plan')}</div>${agenda(S.picked)}</section></div>`
}
