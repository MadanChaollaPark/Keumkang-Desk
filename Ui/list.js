'use strict';
// A printed list has no reliable personal ID. Use it to look someone up
// while waiting for SQL. Each intake still begins in the actual desk book.
function tempLists(d=S.directory){return d?[d,...(d.other||[])]:[]}
function listKey(d){return d?[d.id,...(d.other||[]).map(x=>x.id)].join('|'):''}
function activeList(id){return tempLists().find(x=>x.id===id)}
function tempListButton(d){
 return btn(d.kind==='people'?'금강 임시 명부 조회':d.kind==='prayer'?'금강 기도 조회':'금강 영가 조회','listFind','search','soft',d.id)
}
function counterListButtons(){
 if(!S.directory)return '';
 const only=tempLists().length===1&&S.directory.kind==='people';
 return `<div class="refCounter">${tempLists().map(tempListButton).join('')}<small>${only?(S.directory.headsOnly?'대주만 · ':'')+'전화·미납금 없음':'임시 조회용 · 수납 전 원장 확인'}</small></div>`
}
function listPanel(){
 const admin=S.status.admin;
 if(S.status.demo||S.bridge||!S.directory&&(!admin||rows('member').some(fromKumgang)))return '';
 const current=tempLists().map(info=>{
  const detail=`${fmt(info.people)}${info.kind==='people'?'명':'건'} · 축원번호 ${fmt(info.families)}개 · ${info.headsOnly?'대주만 표시 · ':''}${info.shared?'연결 창구에 공유':'주 PC만 조회'} · ${esc(info.until.slice(5,16))}까지`;
  return `<section class="panel sourceLine listPanel"><span class="chip green">${ico('people',22)}</span>
   <div class="grow"><h2>${esc(info.title)} · 임시 조회</h2><p>${detail}</p></div>
   ${btn('명부 조회','listFind','search','primary',info.id)}${admin?btn('명부 닫기','listClose','','',info.id):''}</section>`
 }).join('');
 if(!admin)return current;
 return current+`<section class="panel sourceLine listPanel"><span class="chip green">${ico('file',22)}</span>
  <div class="grow"><h2>${S.directory?'다른 금강 명부 열기':'SQL 백업이 없고 엑셀만 있나요?'}</h2>
  <p>신도 또는 축원문 명부 한 개와 기도·영가 리스트를 각각 열어 조회합니다. 해주에 거래를 만들지 않습니다.</p></div>
  ${btn('엑셀 임시 조회','listOpen','file')}</section>`
}
actions.listOpen=()=>{
 formLayer('금강 엑셀 임시 조회',`<p class="note">금강에서 <b>신도 리스트 · 축원문 리스트 · 기도 리스트 · 영가 리스트</b> 중 하나를 열고 <b>전체보기 → Excel변환</b>으로 만든 사본을 사용하세요. 검색어와 작업자 필터, 행사명과 기간을 확인하세요.</p>
 ${filePick('금강 명부 사본 · 100MB 이하','.xlsx,.csv,.tsv,.txt')}
 <p class="hint">.xls는 복사본을 .xlsx로 다시 저장하세요. 맨 앞 탭의 열 제목과 순서를 그대로 두세요. 조회할 때 작업자 정보는 제외됩니다. 사찰이 다른 파일은 섞지 마세요.</p>`,'미리 보기',async(data,form)=>{
   data.set('onlyList','yes');
   const p=await api('import',data);
   if(form.isConnected)listPreview(p,data)
 },'')
};
async function openReference(p,data,check,form){
 data.set('version',p.version);data.set('fingerprint',p.fingerprint);data.set('reference','yes');data.set('confirm','yes');
 data.set('replace',p.replace||'');data.set('shareList',check.has('share')?'yes':'no');
 const answer=await api('import',data);
 if(!form.isConnected)return;
 closeLayer(true);await sync(true);draw();
 if(activeList(answer.directory.id))actions.listFind(answer.directory.id)
}
function registerRows(result,prayer){
 const more=result.more?'<p class="note warn">같은 검색어의 첫 50건만 보입니다. 축원번호 또는 접수번호를 확인하세요.</p>':'';
 if(!result.rows.length)return empty('이 목록에서 찾지 못했습니다.','search','전체 이름이나 원본의 축원번호를 입력하세요.');
 return more+result.rows.map(r=>`<article class="refFamily registerLine">
 <div class="refHead"><b>${esc(r.values[0])}</b>　${badge('축원번호 '+r.values[1])}${r.check?badge(prayer?'금액 대조 필요':'복위명 확인 필요','sand'):''}</div>
 <dl class="fields">${result.labels.slice(2).map((k,i)=>`<div><dt>${esc(k)}</dt><dd>${esc(r.values[i+2]||'—')}</dd></div>`).join('')}</dl>
 </article>`).join('')
}
function registerWarning(prayer){
 return prayer?'엑셀에 표시된 금액과 구분을 그대로 보여 드립니다. 최신 입금과 취소 여부를 원장에서 확인하기 전에는 미납금을 받지 마세요.':'복위명과 영가명의 동명이인을 원본과 대조하세요. 기일이나 가족 관계를 자동으로 등록하지 않습니다.'
}
function registerPreview(p,data){
 const d=p.directory,prayer=d.kind==='prayer';
 formLayer('금강 엑셀 확인',`<h3>${esc(d.title)}　${fmt(d.people)}건 · 축원번호 ${fmt(d.families)}개</h3>
 <p class="note warn">${registerWarning(prayer)} <b>조회 전용이며 장부와 백업에 추가하지 않습니다.</b></p>
 ${d.unclear?`<p class="note warn">${prayer?'금액이 비었거나 합계·구분을 대조해야 하는':'복위명이 없는'} 행이 ${fmt(d.unclear)}건 있습니다.</p>`:''}
 <p class="hint">주 PC 프로그램을 닫거나 금강 DB·SQL을 반영하면 종료됩니다. 최대 12시간 열어 둡니다. 목록끼리 자동으로 연결하지 않습니다.</p>
 ${p.replace?`<p class="note warn">현재 ${esc(d.title)}를 이 파일로 교체합니다. 다른 종류의 명부는 유지됩니다.</p>`:''}
 <label class="agree"><input type="checkbox" name="share">연결 창구에 이 목록 조회 허용 · ${prayer?'이름과 행사별 금액':'영가명과 복위명, 관계'}이 보입니다. 작업자·휴대전화·주소는 제외합니다.</label>
 <label class="agree"><input type="checkbox" required>이 사찰의 자료와 기간, 표시 건수를 원본과 확인했습니다.</label>
 <h3>자료 예시</h3>${registerRows(p.example,prayer)}`,'임시 명부 열기',(check,form)=>openReference(p,data,check,form),'')
}
function listPreview(p,data){
 const d=p.directory;
 if(d.kind!=='people')return registerPreview(p,data);
 const examples=p.example.map(f=>`<tr>${cell(f.number)}${cell(f.members.map(m=>(m.head?'· ':'')+m.name).join(', ')+(f.total>f.members.length?' 외 '+fmt(f.total-f.members.length)+'명':''))}
 ${cell(f.unclear?'확인 필요':d.headsOnly?'대주만':fmt(f.total)+'명')}</tr>`).join('');
 formLayer('임시 명부 확인',`<h3>${esc(d.title)}　${fmt(d.people)}명 · 축원번호 ${fmt(d.families)}개</h3>
 <p class="note warn">${d.headsOnly?'대주만 있는 명부입니다. 가족 이름은 없습니다. ':''}전화번호·생일·미납금·입금 내역은 없습니다. <b>해주 신도나 거래로 일괄 등록되지 않습니다.</b></p>
 ${d.unclear?`<p class="hint">대주 표시나 동명이인, 주소를 확인할 가구가 ${fmt(d.unclear)}곳 있습니다. 명부에 있는 그대로 보여 드립니다.</p>`:''}
 <div class="scroll"><table><thead><tr><th>축원번호</th><th>이름 · 점은 대주 표시</th><th>구성</th></tr></thead><tbody>${examples}</tbody></table></div>
 <p class="hint">주 PC에서 최대 12시간 사용합니다. 해주를 종료하거나 금강 DB·SQL을 반영하면 닫힙니다. 백업에 포함되지 않으므로 원본을 따로 보관하세요.</p>
 ${p.replace?'<p class="note warn">현재 열려 있는 임시 명부를 닫고 교체합니다.</p>':''}
 <label class="agree"><input type="checkbox" name="share">등록된 창구에도 명부 조회 허용 · 이름과 주소가 보입니다. 연락처 가림 창구에는 주소가 보이지 않습니다.</label>
 <label class="agree"><input type="checkbox" required>이 사찰의 자료와 표시 건수를 확인했습니다. 조회용으로만 엽니다.</label>`,'임시 명부 열기',(check,form)=>openReference(p,data,check,form),'')
}
actions.listClose=async id=>{
 const d=activeList(id);if(!d||!confirm(d.title+'를 모든 창구에서 닫을까요? 이미 입력한 해주 자료는 그대로 유지됩니다.'))return;
 await api('list-close',{id});await sync(true);draw();toast('임시 명부를 닫았습니다.')
};
function existingListPerson(person){
 return `<button class="btn" type="button" data-list-person="${esc(person.id)}">${esc(person.name)} · ${esc(person.code)}${phoneEnd(person.phone)?' · '+esc(phoneEnd(person.phone)):''}</button>`
}
function showListFamilies(found,box){
 const candidates=new Map();
 const current=new Map();
 for(const r of rows('member')){
  if(!current.has(r.name))current.set(r.name,[]);
  current.get(r.name).push(r)
 }
 box.innerHTML=(found.more?'<p class="note warn">일부만 보입니다. 정확한 축원번호로 다시 조회하세요.</p>':'')+
 (found.families.length?found.families.map(f=>`<article class="refFamily">
  <div class="refHead"><b>축원번호 ${esc(f.number)}</b>${badge(fmt(f.total)+'명')}${f.unclear?badge('대주·동명이인·주소 확인','sand'):''}</div>
  ${found.masked?'<small>주소 가림</small>':f.members.every(m=>m.address===f.members[0].address)?`<p>${esc(f.members[0].address||'주소 없음')}</p>`:''}
  ${f.members.map(m=>{
   const same=current.get(m.name)||[],key=String(candidates.size);candidates.set(key,m.name);
   return `<div class="refPerson"><div><strong>${esc(m.name)}</strong>${m.head?badge('대주 표시','green'):''}${m.marked?badge('비','sand'):''}
    ${!found.masked&&!f.members.every(x=>x.address===f.members[0].address)?`<small>${esc(m.address||'주소 없음')}</small>`:''}</div>
    <div class="actions">${same.length?`<small>해주 동명 ${fmt(same.length)}명</small>${same.slice(0,5).map(existingListPerson).join('')}`:''}
    ${!S.status.network.viewOnly&&!f.unclear?`<button type="button" class="btn soft" data-list-new="${key}">새 신도 등록</button>`:''}</div></div>`
  }).join('')}</article>`).join(''):empty('명부에서 찾지 못했습니다.','search','필터가 없는 전체 명부인지 확인하고 이름 전체나 축원번호를 입력하세요.'));
 box.onclick=e=>{
  const b=e.target.closest('button');if(!b||!box.isConnected||!activeList(found.id))return;
  if(b.dataset.listPerson){
   const existing=find(b.dataset.listPerson);if(!existing)return;
   closeLayer(true);
   if(S.page==='counter')actions.counterChoose(existing.id);else details(existing.id);
   return
  }
  const name=candidates.get(b.dataset.listNew);if(!name)return;
  if(!confirm(name+' 님의 이름과 연락처를 본인에게 확인했으며, 해주에 아직 등록되지 않은 분인가요?\n이름만 입력해 드립니다. 휴대전화를 기록하면 나중에 금강 자료와 대조할 수 있습니다.'))return;
  closeLayer(true);edit('member',{name});$('#field-phone')?.focus();
 }
}
actions.listFind=id=>{
 const d=id?activeList(id):S.directory;if(!d)throw Error('주 PC에서 임시 명부를 다시 확인하세요.');
 const current=$('#counterFind')?.value||'';
 const people=d.kind==='people',prayer=d.kind==='prayer';
 const hint=people?'동명이인은 본인에게 다시 확인하세요. 전화번호와 미납금이 없는 명부입니다. 이미 등록한 분은 해주 번호를 눌러 선택하세요.':registerWarning(prayer);
 const label=people?'이름 전체 또는 축원번호':prayer?'이름 전체 · 축원번호 · 접수번호':'영가명 전체 · 복위명 전체 · 축원번호';
 formLayer('임시 명부 조회',`<p class="hint" id="referenceStatus" data-reference-id="${esc(d.id)}">${esc(d.title)} · ${fmt(d.people)}${people?'명':'건'} · ${d.headsOnly?'대주만 · ':''}조회용</p>
 <p class="note ${people?'':'warn'}">${esc(hint)}</p>
 <div class="refQuery">${field(label,'query',current,'search',{required:true,limit:120,attr:'autocomplete="off"'})}<button type="submit" class="btn primary">${ico('search')}조회</button></div>
 <div id="refHits" aria-live="polite"></div>`,'조회',async(data,form)=>{
   const box=$('#refHits'),query=data.get('query');
   box.replaceChildren();form.querySelector('.alert').hidden=true;
   await sync();
   if(!form.isConnected||!activeList(d.id))throw Error('임시 명부가 변경되었습니다. 다시 확인하세요.');
   const result=await api('list-find',{id:d.id,query});
   if(form.isConnected&&query===form.elements.query.value&&activeList(d.id)){
    if(people)showListFamilies(result,box);else box.innerHTML=registerRows(result,prayer)
   }
 },'');
 $('#utility footer [type=submit]').remove();
 $('#field-query').oninput=()=>{$('#refHits').replaceChildren();$('#refHits').onclick=null};
 $('#field-query').select()
};
async function checkReference(){
 const marker=$('#referenceStatus');
 if(!marker||screenEnded||S.revoked)return;
 try{
  await sync();
  if(!marker.isConnected||activeList(marker.dataset.referenceId))return;
  closeLayer(true);draw();toast('임시 명부가 닫혔거나 변경되었습니다.')
 }catch{
  if(marker.isConnected){closeLayer(true);draw();toast('주 PC와 연결을 확인하세요.',true)}
 }
}
