'use strict';
// Local display only. The reader projects names into its own deck. No money,
// addresses, dates of birth, private memos or telephone fields are copied.
function recitalText(value,max){
 const chars=Array.from((value||'').replace(/\s+/g,' ').trim());
 const blocks=[];
 while(chars.length){
  let n=Math.min(chars.length,max);
  if(n<chars.length){
   const space=chars.slice(0,n).lastIndexOf(' ');
   if(space>max*.62)n=space+1
  }
  blocks.push(chars.splice(0,n).join('').trim())
 }
 return blocks
}
function readingRecord(r){
 const spirit=selectedSpirit(r),dead=!!spirit;
 const participants=rosterMembers(r);
 const applicant=find(r.link);
 const links=[r,applicant,...participants,spirit].filter(Boolean);
 if(r.spiritId&&!spirit||r.link&&!applicant||r.participants?.length>participants.length||needsReview(r))
  throw Error('명단에 대조가 필요한 접수가 있습니다. 연결 신도와 금강 원본을 먼저 확인하세요.');
 const names=dead?[/영가$/.test(spirit.name)?spirit.name:spirit.name+' 영가']:participants.length?participants.map(m=>m.name):[r.guest||'무명'];
 return {dead,names,label:dead?'망축':'생축',place:r.place||'',title:r.kind==='spirit'?'영가 추모':r.name,
  intention:r.intention||'',versions:links.map(x=>[x.id,x.rev])}
}
function readingSlides(items,type,intention){
 const slides=[];
 for(const [i,x] of items.entries()){
  if(type==='living'&&x.dead||type==='spirit'&&!x.dead)continue;
  const groups=recitalText(x.names.join('　·　'),46),words=intention?recitalText(x.intention,66):[];
  const count=Math.max(1,groups.length,words.length);
  for(let p=0;p<count;p++)slides.push({label:x.label,title:x.title,place:x.place,number:i+1,page:p+1,count,
   name:groups[p]||(groups.length===1?groups[0]:'축원'),text:words[p]||''})
 }
 return slides
}
async function openRecital(list,trigger){
 if(!list.length||list.length>500)throw Error('낭독할 명단을 1 ~ 500건 선택하세요.');
 const parent=trigger.closest('.modal'),org=S.instance;
 await sync(true);
 if(!parent?.isConnected)return;
 if(org!==S.instance||list.some(r=>r.rev!==find(r.id)?.rev))throw Error('명단이 변경되었습니다. 선택 창을 다시 열어 주세요.');
 const records=list.map(readingRecord);
 const stage=document.createElement('section');
 stage.className='recital';stage.tabIndex=-1;stage.setAttribute('role','dialog');
 stage.setAttribute('aria-label','법회 낭독');stage.setAttribute('aria-modal','true');
 parent.hidden=true;$('#layer').append(stage);
 const abort=new AbortController(),options={signal:abort.signal};
 let slides=[],index=0,hidden=false,timer=0,seconds=0,interval=0,checking=false,closed=false,active=false,stale=false;
 const part=q=>stage.querySelector(q);
 const hasLiving=records.some(r=>!r.dead),hasDead=records.some(r=>r.dead);
 const mode=[['all','모두 낭독'],...(hasLiving?[['living','생축만']]:[]),...(hasDead?[['spirit','망축만']]:[])];
 const startFocus=()=>stage.focus({preventScroll:true});
 const stop=()=>{
  clearTimeout(timer);timer=0;
  if(part('#recitalAuto'))part('#recitalAuto').textContent='자동 시작'
 };
 function finish(){
  if(closed)return;
  closed=true;stop();clearInterval(interval);abort.abort();watch.disconnect();
  if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});
  stage.remove();parent.hidden=false;
  if(parent.isConnected){
   if(stale){closeLayer(true);draw();toast('명단을 새로 확인해 주세요.',true)}
   else trigger.focus({preventScroll:true})
  }
 }
 const watch=new MutationObserver(()=>{if(!stage.isConnected)finish()});
 watch.observe($('#layer'),{childList:true});
 const top=()=>`<div class="readBar"><div class="readBrand">${ico('lotus',30)} 해주 · 법회 낭독${S.status.demo?' · 연습용':''}</div>
 <div><button type="button" id="recitalFull">전체 화면</button><button type="button" id="recitalExit">낭독 종료</button></div></div>`;
 function toolbar(){
  part('#recitalExit').onclick=finish;
  const full=part('#recitalFull');
  full.hidden=!document.fullscreenEnabled;
  full.textContent=document.fullscreenElement===stage?'창으로':'전체 화면';
  full.onclick=async()=>{
   try{if(document.fullscreenElement===stage)await document.exitFullscreen();else await stage.requestFullscreen()}
   catch{full.textContent='창 모드 사용';full.disabled=true}
  }
 }
 function setup(){
  const toggle=records.some(x=>x.intention);
  stage.innerHTML=top()+`<div class="recitalReady">
   <img src="lotus.svg" width="58" height="58" alt="">
   <h2>법회 낭독 준비</h2>
   <p>선택한 ${fmt(records.length)}건 중 생축 ${fmt(records.filter(r=>!r.dead).length)}건 · 망축 ${fmt(records.filter(r=>r.dead).length)}건</p>
   <div><label>낭독 구분<select id="recitalMode">${opts(mode,'all')}</select></label>
   <label>자동 넘김 간격<select id="recitalTime">${opts([['10','10초'],['20','20초'],['30','30초'],['45','45초']],'20')}</select></label></div>
   ${toggle?'<label class="readAgree"><input type="checkbox" id="recitalWords"> 축원 내용도 표시 · 개인정보가 없는지 먼저 확인하세요.</label>':''}
   <p class="readNotice">행사명, 번호와 이름을 표시합니다. 공개할 수 있는 명단만 사용하세요. 금액과 연락처는 표시하지 않습니다.</p>
   <button type="button" class="readPrimary" id="recitalStart">낭독 시작</button>
   <small>← → 이동　·　B 가리기　·　자동 넘김은 시작 후 선택</small></div>`;
  part('#recitalStart').onclick=()=>{
   if(stale)return;
   slides=readingSlides(records,part('#recitalMode').value,!!part('#recitalWords')?.checked);
   seconds=Number(part('#recitalTime').value);
   active=true;mount()
  };
  toolbar();startFocus()
 }
 function mount(){
  stage.innerHTML=top()+`<article id="recitalPage" aria-live="polite"></article>
   <div class="readTools"><button type="button" id="recitalBack">← 이전</button>
   <span id="recitalCount"></span><button type="button" id="recitalNext">다음 →</button>
   <button type="button" id="recitalAuto">자동 시작</button>
   <button type="button" class="readPrimary" id="recitalHide">화면 가리기 · B</button></div>`;
  toolbar();
  part('#recitalBack').onclick=()=>move(-1);part('#recitalNext').onclick=()=>move(1);
  part('#recitalHide').onclick=()=>cover(!hidden);
  part('#recitalAuto').onclick=()=>{if(timer)stop();else run()};
  paint();startFocus()
 }
 function paint(){
  const current=slides[index],panel=part('#recitalPage');if(!panel)return;
  stage.classList.toggle('covered',hidden);
  const size=current.name.length+current.text.length;
  panel.className=size>52||current.name.length>22?'compactRead':'';
  panel.innerHTML=hidden?`<div class="coverSeal">${ico('lotus',96)}<p>${stale?'명단 확인 필요 · 낭독을 종료해 주세요':'잠시 가립니다'}</p></div>`:
   `<div class="readingLabel">${esc(current.label)}　·　${esc(current.title)}${current.place?'　·　'+esc(current.place)+(/^\d+$/.test(current.place)?'번':''):''}</div>
    <h1>${esc(current.name)}</h1>${current.text?'<p>'+esc(current.text)+'</p>':''}
    ${current.count>1?`<small>이어서 읽기　${current.page} / ${current.count}</small>`:''}`;
  panel.scrollTop=0;
  part('#recitalCount').textContent=(index+1)+' / '+slides.length;
  part('#recitalHide').textContent=hidden?'다시 보기 · B':'화면 가리기 · B';
  part('#recitalHide').disabled=stale;
  part('#recitalBack').disabled=hidden||index===0;
  part('#recitalNext').disabled=part('#recitalAuto').disabled=hidden||index===slides.length-1;
  if(index===slides.length-1)stop()
 }
 function cover(value){
  if(!active||stale&&!value)return;
  stop();hidden=value;paint();startFocus()
 }
 function move(step){
  if(hidden||!active)return;
  stop();index=Math.max(0,Math.min(slides.length-1,index+step));paint();startFocus()
 }
 function run(){
  if(hidden||closed||index===slides.length-1)return;
  part('#recitalAuto').textContent='자동 중지 · '+seconds+'초';
  timer=setTimeout(()=>{
   timer=0;if(hidden||closed||!stage.isConnected)return;
   const panel=part('#recitalPage');
   if(panel.scrollTop+panel.clientHeight<panel.scrollHeight-4){
    panel.scrollBy({top:Math.floor(panel.clientHeight*.8),behavior:'instant'})
   }else{index++;paint()}
   run()
  },seconds*1000)
 }
 document.addEventListener('keydown',e=>{
  if(!stage.isConnected||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  const key=e.key;
  if(!active&&key!=='Escape')return;
  if(key==='Escape'){if(!active)finish();else cover(true)}
  else if(e.code==='KeyB')cover(!hidden);
  else if(key==='ArrowRight'||key==='PageDown'||key===' '&&e.target===stage)move(1);
  else if(key==='ArrowLeft'||key==='PageUp')move(-1);
  else return;
  e.preventDefault();e.stopImmediatePropagation()
 },{...options,capture:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cover(true)},options);
 document.addEventListener('fullscreenchange',()=>{
  if(!stage.isConnected)return;
  toolbar();if(document.fullscreenElement!==stage)cover(true)
 },options);
 interval=setInterval(async()=>{
  if(checking||stale||closed||document.hidden)return;
  checking=true;
  try{
   await sync();
   if(closed)return;
   stale=org!==S.instance||records.some(r=>r.versions.some(([id,rev])=>find(id)?.rev!==rev));
   if(stale){if(active)cover(true);else finish()}
  }catch{if(!closed&&active)cover(true)}
  finally{checking=false}
 },12000);
 setup()
}
