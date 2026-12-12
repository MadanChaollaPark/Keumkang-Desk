'use strict';
const petitionLabel=r=>r.kind==='spirit'?r.name:person(r);
const rosterMembers=r=>r.participants?r.participants.map(find).filter(Boolean):[find(r.link)].filter(Boolean);
const participantText=r=>r.participants?r.participants.map(id=>find(id)?.name).filter(Boolean).join(' · '):person(r);
const selectedSpirit=r=>r.kind==='spirit'?r:find(r.spiritId);
const practiceStamp=()=>S.status.demo?'<small class="practiceStamp">연습용</small>':'';
function showSheets(html){
 $('#paper').innerHTML=`<article class="customSheets">${html}</article>`;
 document.body.classList.add('printing');window.print()
}
function cutPages(list,size,cl,render,skip=0){
 const cells=Array(skip).fill(null).concat(list),pages=[];
 for(let i=0;i<cells.length;i+=size){
  pages.push(`<section class="cutPage ${cl}">${cells.slice(i,i+size).map(x=>x?render(x):'<div></div>').join('')}</section>`)
 }
 return pages.join('')
}
function petition(r,settings){
 const people=rosterMembers(r),spirit=selectedSpirit(r),applicant=find(r.link);
 const description=people.map(p=>[p.relation,p.name,p.dharma,...(settings.birth?[p.calendar,p.day,p.birthTime]:[])].filter(Boolean).join('　'));
 return `<section class="petitionSheet">
  <header>${practiceStamp()}<span>${esc(office().name||'')}</span><span>${esc([r.code,r.place?'제 '+r.place+'호':''].filter(Boolean).join('　'))}</span></header>
  <h1>축원문</h1><h2>${esc(r.name)}</h2><p>${esc([r.day,r.end].filter(Boolean).join(' ~ '))}</p>
  ${settings.address&&applicant?.address?`<p>${esc(applicant.address)}</p>`:''}
  <h3>신청자　${esc(person(r))}</h3>
  ${spirit?`<p>영가　${esc([spirit.category,spirit.name].filter(Boolean).join('　'))}</p>`:''}
  ${description.map(t=>`<p>${esc(t)}</p>`).join('')}
  <div class="petitionText">${esc(r.intention)}</div>
 </section>`
}
function lanternTag(r){
 const spirit=selectedSpirit(r);
 const names=participantText(r);
 const inscription=spirit?[spirit.name,'영가'].filter(Boolean).join(' '):names;
 const long=inscription.length>15||r.name.length>20;
 return `<section class="lanternTag ${long?'smallLetters':''}">${practiceStamp()}
  <header><b>${esc(r.place||r.code)}</b><span>${esc(office().name)}</span></header>
  <h3>${esc(r.name)}</h3><strong>${esc(inscription)}</strong>
  <p>${esc(spirit?'복위 '+person(r):[r.day,r.end].filter(Boolean).join(' ~ '))}</p>
 </section>`
}
function tabletLabel(r){
 const x=selectedSpirit(r),desc=[x.category,x.name,'영가'].filter(Boolean).join(' ');
 return `<section class="tabletBlock">${practiceStamp()}
 <div class="${desc.length>12?'tabletSmall':'tabletName'}">${esc(desc)}</div><p>복위　${esc(person(x))}</p>
 <small>${esc(r.place||x.place||'')}</small></section>`
}
function prayerSummary(list){
 const grouped=new Map(),key=r=>r.eventId||'category:'+(r.category||'')+'|'+r.name;
 for(const r of list){const k=key(r);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r)}
 function summary(label,g){
  const members=new Set(),spirit=new Set();let guests=0;
  for(const r of g){if(r.link)for(const m of rosterMembers(r))members.add(m.id);else guests++;if(r.spiritId)spirit.add(r.spiritId)}
  return [label,g.length,members.size,guests,spirit.size,g.filter(x=>x.state==='done').length,exactWon(exactSum(g)),exactWon(exactSum(g,paid)),exactWon(exactSum(g,currentDue))]
 }
 const groups=[...grouped].map(([k,g])=>summary(find(k)?.name||g[0].name,g));
 groups.push(summary('전체',list));
 paper('축원 집계표',gridPrint(['행사 · 기도','접수','신도','비회원 건','영가','완료','약정','입금','현재 미납'],groups)+
 '<p>신도와 영가는 같은 번호를 한 번만 셉니다. 미등록 신청자는 접수 건수로 셉니다. 현재 미납은 납부일이 오지 않은 정기 접수를 제외합니다.</p>','listprint')
}
function prayerPrint(list,mode,settings){
 if(!list.length)throw Error('인쇄하거나 낭독할 기록을 선택하세요.');
 if(list.length>500)throw Error('한 번에 500건까지 인쇄할 수 있습니다. 행사나 날짜로 범위를 좁혀 주세요.');
 if(mode==='summary')return prayerSummary(list);
 if(mode==='roll')return paper('축원 명부',gridPrint(['번호','기도 · 행사','신청자 · 동참자','영가','기간','축원 내용'],
  list.map(r=>[r.place||r.code,r.name,participantText(r),find(r.spiritId)?.name,[r.day,r.end].filter(Boolean).join(' ~ '),r.intention])),'listprint');
 if(mode==='prayer')return showSheets(list.map(r=>petition(r,settings)).join(''));
 if(mode==='lantern'){
  if(list.some(x=>(x.place||x.code).length>15||(office().name||'').length>19||x.name.length>36||(selectedSpirit(x)?selectedSpirit(x).name.length>30||person(x).length>24:participantText(x).length>38)))
   throw Error('등표 공간보다 긴 문구가 있습니다. 이름, 번호와 행사명을 확인하거나 축원 명부를 인쇄하세요.');
  return showSheets(cutPages(list,8,'tagGrid',lanternTag))
 }
 if(mode==='tablet'){
  if(list.some(x=>!selectedSpirit(x)))throw Error('관련 영가가 없는 접수가 있습니다. 영가가 연결된 접수만 선택하세요.');
  if(list.some(x=>[selectedSpirit(x).category,selectedSpirit(x).name,'영가'].join(' ').length>23||person(selectedSpirit(x)).length>21||(x.place||selectedSpirit(x).place||'').length>21))
   throw Error('위패 공간보다 문구가 깁니다. 인쇄할 영가명, 본관과 복위자를 확인하세요.');
  return showSheets(cutPages(list,2,'tabletGrid',tabletLabel))
 }
}
actions.prayerPapers=()=>paperChooser(filtered(),'축원 · 등표 관리');
actions.eventPapers=id=>paperChooser(rows('request').filter(x=>x.eventId===id),'축원 · '+find(id).name);
actions.spiritPapers=()=>paperChooser(filtered(),'영가 위패 모아 인쇄',true);
function paperChooser(input,title,spirits=false){
 const data=sortByPlace(input),picks=new Set(),limit=40;let matches=[],page=0;
 const categories=[...new Set(data.map(r=>r.category).filter(Boolean))].sort((a,b)=>byPlace.compare(a,b));
 const output=spirits?[['tablet','위패 · 한 장에 2위']]:[['roll','축원 명부'],['summary','축원 집계표'],['prayer','축원문 · 접수별로'],['lantern','등표 · 한 장에 8개'],['tablet','위패 · 한 장에 2위']];
 showLayer(title,`<p class="hint">현재 목록 ${fmt(data.length)}건을 번호순으로 표시합니다. 인쇄하거나 낭독할 기록을 선택하세요.</p>
 <div class="slotFilters"><input type="search" id="petitionTerm" aria-label="인쇄 대상 검색" placeholder="이름, 번호, 축원 내용 검색">
 <select id="petitionCategory" aria-label="인쇄 대상 구분">${opts([['','모든 구분'],...categories],'')}</select>
 ${spirits?'':`<select aria-label="진행 상태" id="petitionState">${opts([['','전체 상태'],['open','진행 중'],['done','완료'],['spirit','영가 연결'],['written','축원 있음']],'')}</select>`}</div>
 <div class="choicePanel"><div class="slotStatus"><label class="singleCheck"><input id="allPetitions" type="checkbox">검색 결과 전체</label><span class="grow"></span>
 <span id="petitionPages"></span><button class="btn mini" id="petitionPrev" type="button">이전</button><button class="btn mini" id="petitionNext" type="button">다음</button></div>
 <div class="petitionRows"></div></div>
 <div class="choiceSummary"><b id="petitionTotal" aria-live="polite"></b><span class="grow"></span><button class="btn mini" type="button" id="clearPetitions">선택 지우기</button></div>
 ${select('인쇄 서식','paperType',output[0][0],output)}
 <div class="checks" id="paperOptions" hidden><label><input type="checkbox" id="paperAddress">주소 포함</label><label><input type="checkbox" id="paperBirth">생년월일과 시 포함</label></div>
 <p class="hint">A4 세로 · 배율 100%를 권장합니다. 인쇄 미리 보기에서 글자와 용지 배치를 먼저 확인하세요.</p>`,
 btn('닫기','close')+'<span class="grow"></span>'+(!spirits&&S.status.admin?'<button type="button" id="petitionEdit" class="btn">축원 일괄 변경</button>':'')+
 '<button type="button" class="btn soft" id="readPetitions">'+ico('screen')+'법회 낭독</button>'+
 '<button type="button" class="btn primary" id="printPetitions">'+ico('print')+'선택 인쇄</button>','largeModal');
 const selected=()=>data.filter(x=>picks.has(x.id));
 function score(){
  const n=matches.filter(x=>picks.has(x.id)).length;
  $('#allPetitions').checked=n>0&&n===matches.length;$('#allPetitions').indeterminate=n>0&&n<matches.length;
  $('#allPetitions').disabled=matches.length===0;
  $('#petitionTotal').textContent='대상 '+fmt(matches.length)+'건　·　선택 '+fmt(picks.size)+'건';
  $('#printPetitions').disabled=$('#readPetitions').disabled=picks.size===0;
  if($('#petitionEdit'))$('#petitionEdit').disabled=picks.size===0
 }
 function render(){
  const view=matches.slice(page*limit,(page+1)*limit);
  $('.petitionRows').innerHTML=view.map(r=>`<label class="singleCheck"><input type="checkbox" value="${r.id}" ${picks.has(r.id)?'checked':''}><b>${esc(r.place||r.code)}</b><span>${esc(petitionLabel(r))}<small>${esc(spirits?'복위 '+person(r):r.name)}</small></span>
  <span>${esc(spirits?[r.category,r.day].filter(Boolean).join(' · '):r.intention||'')}<small>${esc(spirits?'':find(r.spiritId)?.name)}</small></span>${spirits?'':stateBadge(r)}</label>`).join('')||empty('해당하는 기록이 없습니다.','file');
  $('.petitionRows').scrollTop=0;
  $('#petitionPages').textContent=(page+1)+' / '+Math.max(1,Math.ceil(matches.length/limit));
  $('#petitionPrev').disabled=!page;$('#petitionNext').disabled=(page+1)*limit>=matches.length;score()
 }
 function filter(){
  const q=$('#petitionTerm').value.trim(),status=$('#petitionState')?.value,cat=$('#petitionCategory').value;
  matches=data.filter(r=>includes(r,q)&&(!cat||r.category===cat)&&(!status||r.state===status||status==='written'&&r.intention||status==='spirit'&&r.spiritId));
  picks.clear();page=0;render()
 }
 $('#petitionTerm').oninput=filter;$('#petitionCategory').onchange=filter;if(!spirits)$('#petitionState').onchange=filter;
 $('.petitionRows').onchange=ev=>{if(ev.target.checked)picks.add(ev.target.value);else picks.delete(ev.target.value);score()};
 $('#petitionPrev').onclick=()=>{page--;render()};$('#petitionNext').onclick=()=>{page++;render()};
 $('#clearPetitions').onclick=()=>{picks.clear();render()};
 $('#allPetitions').onchange=ev=>{if(ev.target.checked&&matches.length>500){problem(Error('먼저 목록을 500건 이하로 좁혀 주세요.'));score();return}
  for(const x of matches)if(ev.target.checked)picks.add(x.id);else picks.delete(x.id);render()};
 $('#field-paperType').onchange=ev=>$('#paperOptions').hidden=ev.target.value!=='prayer';
 $('#readPetitions').onclick=async ev=>{
  const trigger=ev.currentTarget;trigger.disabled=true;
  try{await openRecital(selected(),trigger)}catch(e){problem(e)}finally{trigger.disabled=picks.size===0}
 };
 $('#printPetitions').onclick=()=>{
  try{prayerPrint(selected(),$('#field-paperType').value,{address:$('#paperAddress').checked,birth:$('#paperBirth').checked})}catch(e){problem(e)}
 };
 if($('#petitionEdit'))$('#petitionEdit').onclick=()=>{
  if(picks.size>200)return problem(Error('축원 변경은 200건 이내로 선택하세요.'));
  bulkPrayer(selected())
 };
 filter()
}
function bulkPrayer(selected){
 const key=nonce();
 formLayer('축원 일괄 변경',`<p class="note">${fmt(selected.length)}건　·　${esc(selected.slice(0,4).map(r=>r.place||r.code).join(', '))}${selected.length>4?' 외':''}<br>접수 금액과 입금 내역은 그대로 둡니다.</p>
 ${select('변경 방법','mode','append',[['append','축원 내용 뒤에 추가'],['replace','기존 축원 내용 교체'],['done','기도 완료 처리'],['open','진행 중으로 변경']])}
 ${field('공통 축원 내용','intention','','area',{limit:1200,lines:4})}
 ${field('변경 사유','reason','','text',{limit:300,required:true})}
 <label class="agree"><input type="checkbox" required>선택한 접수와 변경 방법을 확인했습니다.</label>`,'변경 저장',async d=>{
  await workDone({op:'prayers',nonce:key,mode:d.get('mode'),reason:d.get('reason'),intention:d.get('intention'),
    picks:selected.map(r=>({id:r.id,rev:r.rev}))},'변경을 저장했습니다.',false)
 });
 $('#field-mode').onchange=ev=>$('#field-intention').closest('label').hidden=['done','open'].includes(ev.target.value)
}
