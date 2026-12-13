'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const fmt=n=>(typeof n==='bigint'?n:Number(n||0)).toLocaleString('ko-KR'),won=n=>fmt(n)+'원';
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const localDate=d=>new Date(d+'T12:00:00'),offset=(d,n)=>{let x=localDate(d);x.setDate(x.getDate()+n);return iso(x)};
const koreanDate=day=>localDate(day).toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'});
const smDate=d=>d?Number(d.slice(5,7))+'월 '+Number(d.slice(8))+'일':'—';
const labels={member:'신도',spirit:'영가',request:'접수',event:'행사',plan:'일정',ledger:'회계',office:'사찰 정보',history:'이전 자료',memo:'상담 기록',account:'계정과목',closing:'회계 마감',receipt:'수납 확인서'};
const sections=[
 ['home','home','오늘의 종무'],['member','people','신도 · 가족'],['spirit','lotus','영가 관리'],
 ['request','checklist','기도 · 행사 접수'],['event','flame','행사 관리'],['ledger','wallet','시주 · 회계'],['plan','calendar','일정 관리'],
 ['bridge','bridge','전환 모드'],['history','book','이전 자료'],['data','db','자료 관리'],['network','screen','PC 연결']
];
const subPages={counter:['간편 창구','home'],setup:['처음 설정','home'],finance:['회계 결산','ledger']};
const actions={},db=new Map(),groups={},received=new Map(),carried=new Map();
const S={version:-1,instance:'',today:iso(new Date()),lunar:'',page:'home',filter:'all',search:'',pageIndex:0,when:'',month:'',picked:'',start:'',end:'',detail:null,layout:'modern',status:{network:{}},connected:false,dirty:false,loading:false};
const rows=kind=>groups[kind]||[],find=id=>db.get(id),office=()=>rows('office')[0]||{},person=r=>find(r.link)?.name||r.guest||'—',localPaid=r=>received.get(r.id)||0,paid=r=>localPaid(r)+(r.openingPaid||0),balance=r=>Math.max(0,r.amount-paid(r));
const val=(v,other='—')=>v?esc(v):other;
const nonce=()=>crypto.randomUUID().replaceAll('-','');
const badge=(v,color='')=>`<span class="badge ${color}">${esc(v)}</span>`;
const empty=(title,icon='file',msg='')=>`<div class="empty">${ico(icon,30)}<b>${esc(title)}</b>${msg?`<small>${esc(msg)}</small>`:''}</div>`;
function btn(title,action,icon='',cl='',arg=''){return `<button type="button" class="btn ${cl}" data-fn="${action}" data-arg="${esc(arg)}">${icon?ico(icon):''}${esc(title)}</button>`}
function tool(title,action,icon,arg=''){return `<button type="button" class="tool" title="${esc(title)}" aria-label="${esc(title)}" data-fn="${action}" data-arg="${esc(arg)}">${ico(icon)}</button>`}
function goLink(title,p){return `<button type="button" class="textbtn" data-go="${p}">${esc(title)}${ico('right',14)}</button>`}
function statusMark(text){let el=$('#live');if(el){el.textContent=text;el.closest('.live').classList.toggle('off',!S.connected)}}
const initialRoute=new URLSearchParams(location.search).get('open');
const token=location.hash.slice(1)||sessionStorage.getItem('deskSession')||'';
history.replaceState(null,'',location.pathname);
if(token)sessionStorage.setItem('deskSession',token);
let mood='kg.ui',toastTimer;
try{S.layout=localStorage.getItem(mood)==='classic'?'classic':'modern'}catch{}
async function api(path,data,blob=false){
 const headers={Authorization:'Bearer '+token,'X-Desk-Instance':S.instance};let body=data;
 if(data && !(data instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(data)}
 let res;
 try{res=await fetch('/api/'+path,{method:data?'POST':'GET',headers,body,signal:AbortSignal.timeout(path==='desk-folders'?600000:/^(bridge|import|restore|backup|copies|recover|office-check)/.test(path)?210000:60000)})}catch(e){throw Error('연결이 중단되었습니다. 종무실 프로그램과 주 PC의 상태를 확인해 주세요.')}
 if(!res.ok){if(res.status===401)endScreen();let err;try{err=await res.json()}catch{}throw Object.assign(Error(err?.error||'요청에 실패했습니다. 다시 시도해 주세요.'),{status:res.status})}
 return blob?res.blob():res.json()
}
function toast(text,error=false){
 const el=$('#message');el.textContent=text;el.className=error?'show error':'show';clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='',error?5500:3000);
}
function problem(e){
 const dialog=$('#layer .alert');
 if(dialog){dialog.innerText=e.message;dialog.hidden=false;dialog.scrollIntoView({block:'nearest'})}
 else toast(e.message||String(e),true)
}
function indexRows(){
 resetRelations();
 for(const k of Object.keys(groups))delete groups[k];received.clear();carried.clear();
 for(const r of db.values()){
  (groups[r.kind]??=[]).push(r);
  if(r.originId)carried.set(r.originId,r);
  if(r.kind==='ledger' && r.requestId)received.set(r.requestId,(received.get(r.requestId)||0)+r.amount)
 }
 for(let k in groups)groups[k].sort((a,b)=>b.rev-a.rev);
 buildDates();prepareSearch();
}
async function readStatePages(){
 let cursor=S.version,instance=S.instance,first=true,reset=false,changes=[];
 for(let pages=0;pages<1000;pages++){
  const response=await api('state?limit=2000&since='+cursor+'&instance='+encodeURIComponent(instance));
  if(!first&&(response.reset||response.instance!==instance||response.version<cursor))
    throw Error('다른 장부로 변경되었습니다. 새로 고침 후 다시 확인하세요.');
  if(first){reset=response.reset;instance=response.instance;first=false}
  for(const item of response.rows)changes.push(item);
  if(!response.more)return {...response,reset,rows:changes};
  if(!response.rows.length||!response.reset&&response.version<=cursor)throw Error('자료를 이어 읽을 수 없습니다. 다시 연결하세요.');
  cursor=response.version;
  const label='자료를 여는 중 · '+fmt(changes.length)+'건';
  const loading=$('#page .loading');if(loading)loading.textContent=label;
  statusMark(label)
 }
 throw Error('변경 중인 자료가 많아 읽기를 멈췄습니다. 다시 시도하세요.')
}
function deskRevoked(broadcast=true){
 if(S.revoked||screenEnded||!S.status.network.client)return;
 S.revoked=true;S.connected=false;S.dirty=false;
 closeLayer(true);db.clear();S.instance='';S.version=-1;S.bridge=null;S.directory=null;
 S.search='';S.detail=null;resetCounter();indexRows();S.page='network';
 $('#paper').replaceChildren();$('#message').textContent='';frame();
 $('#page').innerHTML='<div class="panel pad"><h2>연결이 해제되었습니다</h2><p>주 PC에서 새 초대 파일을 받아 연결하세요.</p>'+goLink('PC 연결 설정','network')+'</div>';
 if(broadcast)screenChannel?.postMessage('revoked')
}
// A cashier can stay on a form for a long time. Check access without replacing
// the form or its revision numbers. Only an explicit refusal closes it.
let checkingDesk=false;
async function checkDeskAccess(){
 if(checkingDesk||screenEnded||!S.status.network.client||S.revoked||!S.instance)return;
 checkingDesk=true;
 try{await api('pairing')}
 catch(e){if(e.status===403)deskRevoked()}
 finally{checkingDesk=false}
}
let queue=Promise.resolve();
function sync(force=false){
 const next=async()=>{
  if(S.revoked&&S.status.network.client)throw Error('주 PC에서 새 초대 파일을 받으세요.');
  let response;
  try{response=await readStatePages()}
  catch(e){
   const wasConnected=S.connected;S.releaseMismatch=e.status===426;
   S.connected=false;statusMark('연결 끊김');
   if(e.status===403&&S.status.network.client){
    deskRevoked()
   }else if(S.status.network.client&&wasConnected&&!S.dirty&&!$('#layer').childElementCount){
    draw()
   }
   throw e
  }
  if(S.revoked||screenEnded)return false;
  const changed=force||listKey(S.directory)!==listKey(response.directory)||S.positionWarning!==response.positionWarning||S.sourceAttention!==response.sourceAttention||S.bridge?.applied!==response.bridge?.applied||response.reset||response.version!==S.version||S.today!==response.today||!S.connected;
  S.connected=true;S.revoked=false;S.releaseMismatch=false;
  if(response.reset)db.clear();
  for(const r of response.rows){if(r.deleted)db.delete(r.id);else db.set(r.id,r)}
  S.instance=response.instance;S.version=response.version;S.bridge=response.bridge;S.sourceAttention=response.sourceAttention;S.directory=response.directory;S.positionWarning=response.positionWarning;S.today=response.today;S.lunar=response.lunar;
  if(changed){indexRows();S.month||=S.today.slice(0,7);S.picked||=S.today;await ensureCalendar(S.today.slice(0,7))}
  statusMark(S.status.seat?'주 PC 연결 대기':S.status.network.client?'주 PC 연결됨':S.status.network.hosting?'공유 중':'이 PC에 저장');
  return changed
 };
 queue=queue.catch(()=>{}).then(next);return queue;
}
function sizeButton(){
 return `<button type="button" class="sizeBtn" data-fn="reading" aria-pressed="${!!S.large}" aria-label="큰 글씨" title="큰 글씨 켜기 또는 끄기"><b aria-hidden="true">가</b><span>큰 글씨</span></button>`
}
let savingSize=Promise.resolve();
actions.reading=()=>{
 const large=S.large=!S.large;
 document.documentElement.classList.toggle('readLarge',large);
 $$('.sizeBtn').forEach(b=>b.setAttribute('aria-pressed',large));
 savingSize=savingSize.then(()=>api('reading',{large})).catch(()=>toast('글씨 크기를 저장하지 못했습니다.',true));
};
function layoutButtons(){
 return `<div class="switcher" role="group" aria-label="화면 전환">
  <button type="button" data-fn="layout" data-arg="classic" aria-pressed="${S.layout==='classic'}">${ico('classic',15)}클래식</button>
  <button type="button" data-fn="layout" data-arg="modern" aria-pressed="${S.layout==='modern'}">${ico('grid',15)}모던</button></div>${sizeButton()}`
}
actions.layout=next=>{
 S.layout=next;document.documentElement.dataset.layout=next;
 try{localStorage.setItem(mood,next)}catch{}
 api('layout',{layout:next}).catch(()=>toast('화면 설정을 저장하지 못했습니다.',true));
 $$('.switcher button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.arg===next));
 document.body.classList.remove('menu-open');
};
function frame(){
 document.documentElement.dataset.layout=S.layout;
 document.documentElement.classList.toggle('readLarge',!!S.large);
 const net=S.status.network;
 document.documentElement.classList.toggle('viewOnly',!!net.viewOnly||!!net.counterOnly);
 document.documentElement.classList.toggle('limitedCounter',!!net.counterOnly);
 const menu=([k,i,n])=>`<button type="button" data-go="${k}" class="navItem ${(S.page===k||subPages[S.page]?.[1]===k)?'active':''}">${ico(i,20)}<span>${n}</span></button>`;
 $('#nav').innerHTML=`<div class="navset">${sections.slice(0,7).map(menu).join('')}</div><div class="navset minor">${sections.slice(7).map(menu).join('')}</div>`;
 $('#railEnd').innerHTML=`<div class="profile"> <button type="button" class="vmark" data-fn="office" title="사찰 정보">${ico('lotus',23)}</button><div><b>${esc(office().name||'우리 사찰')}</b><button type="button" class="plain live" data-go="network"><i></i><span id="live">확인 중</span></button></div>${tool('사찰 정보','office','settings')}</div>`;
 $('#bar').innerHTML=`<div class="mobilemenu">${tool('메뉴','menu','menu')}</div><div class="search global">${ico('search',20)}<input id="lookup" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="hits" placeholder="이름, 초성, 불명, 전화번호로 검색" autocomplete="off" aria-label="신도 통합 검색"><kbd>F2</kbd><div id="hits" role="listbox" aria-label="신도 검색 결과" hidden></div></div><div class="headend">${S.status.demo?badge('연습용 자료','sand'):net.viewOnly?badge('조회 전용','sand'):net.counterOnly?badge(net.maskContacts?'연락처 가림':'간편 접수 입력','sand'):''}${layoutButtons()}<div class="divider"></div>${tool('새로 고침','refresh','refresh')}${tool('화면 로그아웃','screenOptions','logout')}<div class="operator" title="이 PC 이름 · 해주 ${esc(S.status.release)} ${esc(S.status.architecture)}">${ico('screen',17)}${esc(S.status.seat?'연결 대기':S.status.operatorName||'주 PC')}</div></div>`;
 statusMark(!S.connected?'연결 끊김':net.client?'주 PC 연결됨':net.hosting?'공유 중':'이 PC에 저장')
 if(S.status.seat||S.page==='counter'||net.client&&!S.connected)$('#bar .global').outerHTML=`<div class="counterHeader">${ico('lotus',22)}<span>${esc(office().name||'해주 종무실')}</span></div>`;
 $('#bar .divider').insertAdjacentHTML('afterend',tool('사용 안내','help','help'));
 document.documentElement.classList.toggle('practice',!!S.status.demo);
 document.documentElement.classList.toggle('waitingDesk',!!S.status.seat);
 if(S.status.seat){
  $('#rail').hidden=true;$('#nav').replaceChildren();
  $('#bar .mobilemenu')?.remove()
 }else $('#rail').hidden=false;
}
function draw(){
 const query=searchAtRedraw();if(query===false)return;
 frame();paintPage();resumeSearch(query);
 document.title=(S.status.seat?'[창구 연결 대기] ':S.status.demo?'[연습] ':otherBook()?'['+S.status.book.name+'] ':'')+(sections.find(x=>x[0]===S.page)?.[2]||subPages[S.page]?.[0]||'')+' · 해주 종무실 '+S.status.release;
}
function paintPage(){
 const body=$('#page');
 if(S.status.seat){body.innerHTML=waitingDesk();return}
 if(!S.connected&&S.status.network.client&&S.page!=='network'){body.innerHTML=offlineView();return}
 if(S.page==='home')body.innerHTML=homeView();
 else if(S.page==='counter')body.innerHTML=counterPage();
 else if(S.page==='setup')body.innerHTML=setupView();
 else if(S.page==='plan')body.innerHTML=calendarView();
 else if(S.page==='finance')body.innerHTML=financeView();
 else if(S.page==='data')body.innerHTML=dataView();
 else if(S.page==='bridge')body.innerHTML=bridgeView();
 else if(S.page==='network')body.innerHTML=networkView();
 else body.innerHTML=listView();
 counterWatchBanner();
 const repeat=repeatBanner();if(repeat)body.insertAdjacentHTML('afterbegin',repeat);
 if(otherBook())body.insertAdjacentHTML('afterbegin',bookBanner());
 if(S.positionWarning)body.insertAdjacentHTML('afterbegin',`<p role="alert" class="note warn">${esc(S.positionWarning)}</p>`);
 if(S.detail && !find(S.detail))S.detail=null;
 tagSearchFields();
}
function go(p,opt={}){
 if(!sections.some(v=>v[0]===p)&&!Object.hasOwn(subPages,p))return;
 if(!closeLayer())return;
 document.body.classList.remove('menu-open');
 if(p!=='counter')S.lesson=null;
 resetCounter();Object.assign(S,{page:p,pageIndex:0,event:'',group:'',filter:'all',when:'',search:'',detail:null,start:'',end:'',picked:S.today,month:S.today.slice(0,7)},opt);
 draw();window.scrollTo(0,0);$('#page').focus({preventScroll:true})
}
function globalResults(input){
 const needle=input.value.trim(),out=$('#hits');out.hidden=!needle;
 if(needle)out.innerHTML=matchPeople('member',needle,7).map(r=>`<button type="button" data-fn="detail" data-arg="${r.id}"><b>${esc(r.name)}</b><span>${esc([r.dharma,r.phone||r.code,r.link?person(r)+'의 가족':''].filter(Boolean).join(' · '))}</span></button>`).join('')||`<p>검색 결과가 없습니다.</p>${btn('새 신도 등록','new','plus','soft','member')}`
 updateSuggestions(input)
}
actions.refresh=async()=>{S.status=await api('status');await sync(true);draw();toast('최신 자료를 불러왔습니다.')};
actions.menu=()=>document.body.classList.toggle('menu-open');
actions.office=()=>S.status.admin?edit('office',office()):toast('사찰 정보는 주 PC에서 변경합니다.');
actions.filter=k=>{S.filter=k;S.pageIndex=0;paintPage()};
actions.pager=k=>{S.pageIndex=Math.max(0,+k);listBody();$('#page').scrollIntoView({block:'start'})};
actions.pickDay=k=>{S.picked=k;paintPage()};
actions.month=async k=>{let d=localDate(S.month+'-01');d.setMonth(d.getMonth()+Number(k));const month=k==='0'?S.today.slice(0,7):iso(d).slice(0,7);await ensureCalendar(month);if(S.page!=='plan')return;S.month=month;S.picked=month===S.today.slice(0,7)?S.today:month+'-01';paintPage()};
actions.todayRequests=()=>go('request',{when:S.today});
actions.todayLedger=()=>go('ledger',{start:S.today,end:S.today});
actions.outstanding=()=>go('request',{filter:'due'});
actions.monthLedger=()=>{S.start=S.today.slice(0,7)+'-01';S.end=S.today;S.pageIndex=0;paintPage()};
actions.clearFilters=()=>go(S.page);
actions.retry=async()=>{S.status=await api('status');await sync(true);draw()};
actions.new=(kind)=>edit(kind);
actions.pay=id=>{const r=find(id);if(needsReview(r))return details(id);edit('ledger',{requestId:id,name:r.name,link:r.link,guest:r.guest,category:r.category,amount:balance(r),flow:'in'})};
actions.void=id=>voidForm(find(id));
actions.complete=async id=>{
 const r=find(id);await api('save',{op:'save',nonce:nonce(),row:{...r,state:r.state==='done'?'open':'done'}});
 await sync(true);closeLayer(true);draw();toast(r.state==='done'?'진행 중으로 변경했습니다.':'완료했습니다.')
};
document.addEventListener('click',async e=>{
 let el=e.target.closest('button,[data-go],[data-fn]');
 if(!e.target.closest('.global')||el?.dataset.fn==='detail')hideSuggestions($('#lookup'))
 if(!e.target.closest('#rail,.mobilemenu'))document.body.classList.remove('menu-open');
 if(!el||el.disabled)return;
 if(el.dataset.go){go(el.dataset.go);return}
 const fn=actions[el.dataset.fn];if(!fn)return;
 try{const p=fn(el.dataset.arg,el);if(p instanceof Promise){el.disabled=true;try{await p}finally{el.disabled=false}}}catch(err){problem(err)}
});
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='lookup')globalResults(t);
 if(t.id==='counterFind')findCounterPerson(t);
 if(t.id==='filterTerm'){S.search=t.value;S.pageIndex=0;listBody()}
 if(t.closest('#layer form')&&!t.closest('#liveFind')&&!t.matches('[name=proofTerm],#proofDay,#proofAmount,#issueTerm,#issueActionable'))S.dirty=true;
 if(t.dataset.picker!==undefined)pickerInput(t)
});
document.addEventListener('change',e=>{
 const t=e.target;if(t.dataset.range){S[t.dataset.range]=t.value;S.pageIndex=0;listBody()}
 if(t.id==='eventInput')selectEvent(t.value);
 if(t.name==='flow')ledgerCategories(t.value);
 if(t.name==='link' && t.closest('select'))S.dirty=true;
});
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229||keyboardLookup(e))return;
 if(e.key==='Escape'){if($('#layer').childElementCount){e.preventDefault();closeLayer()}else{hideSuggestions($('#lookup'));document.body.classList.remove('menu-open')}}
 if(e.key==='F2' && !$('#layer').childElementCount){e.preventDefault();const entry=$('#counterFind')||$('#lookup');entry?.select();entry?.focus()}
 if(e.key==='Enter' && e.target.id==='lookup'){e.preventDefault();if(e.target.value.trim())go('member',{search:e.target.value.trim()})}
 if(e.key==='Tab' && $('#layer').childElementCount){
   let nodes=$$('#layer input:not([type=hidden]),#layer button,#layer textarea,#layer select').filter(x=>!x.disabled && x.offsetParent);
   if(e.shiftKey && e.target===nodes[0]){e.preventDefault();nodes.at(-1)?.focus()}
   if(!e.shiftKey && e.target===nodes.at(-1)){e.preventDefault();nodes[0]?.focus()}
 }
});
window.addEventListener('beforeunload',e=>{if(S.dirty){e.preventDefault();e.returnValue=''}});
window.addEventListener('DOMContentLoaded',async()=>{
 if(!token){endScreen();return}
 try{
  S.status=await api('status');S.large=!!S.status.large;S.layout=S.status.layout||'modern';watchScreen();
  if(!S.status.demo)S.page=initialRoute==='bridge'?'bridge':initialRoute==='join'?'network':initialRoute==='setup'?'setup':initialRoute==='restore'?'data':'home';
  if(initialRoute==='counter'||!initialRoute&&S.status.network.counterOnly)S.page='counter';
  await sync();if(S.status.demo&&initialRoute==='counter')prepareLesson();
  draw();if(initialRoute==='restore'&&S.status.admin&&!S.status.demo&&!S.status.seat)actions.restore();
  if(S.status.seat&&!S.status.seat.invalid)actions.preparedDesk();
  else if(initialRoute==='join'&&!S.status.demo&&!S.status.network.client&&!S.status.network.hosting)actions.connect()
 }catch(e){
  if(S.revoked)return;
  frame();
  if(S.status.network.client)paintPage();
  else $('#page').innerHTML=`<div class="panel pad"><h2>연결을 확인해 주세요</h2><p>${esc(e.message)}</p>${btn('다시 연결','retry','refresh','primary')} ${goLink('PC 연결 설정','network')}</div>`
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkDeskAccess();checkReference()}});
 setInterval(async()=>{
   if(document.hidden||screenEnded||S.revoked)return;
   if($('#referenceStatus')){await checkReference();return}
   if(S.loading||S.dirty||$('#layer').childElementCount||document.activeElement?.matches('input,select,textarea')){
    await checkDeskAccess();return
   }
   S.loading=true;
   try{
    let different=false;
    const repeat=JSON.stringify(S.status.repeat);
    if(S.status.admin&&['bridge','network','setup'].includes(S.page)){
     const property=S.page==='bridge'?'bridgeOptions':'network';const prev=JSON.stringify(S.status[property]),shift=S.status.shift?.until;
     S.status=await api('status');different=prev!==JSON.stringify(S.status[property])||shift!==S.status.shift?.until;
    }else if(S.status.admin&&!S.status.demo&&(S.status.repeat||['home','data'].includes(S.page)))S.status=await api('status');
    if(await sync()||different||repeat!==JSON.stringify(S.status.repeat))draw()
   }catch{}finally{S.loading=false}
 },12000)
});
