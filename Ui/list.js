'use strict';
// A printed list has no reliable personal ID. Use it to look someone up
// while waiting for SQL. Each intake still begins in the actual desk book.
function listPanel(){
 const info=S.directory,admin=S.status.admin;
 if(S.status.demo||S.bridge||!info&&(!admin||rows('member').some(fromKumgang)))return '';
 const label=info?info.title+' · 임시 조회':'SQL 백업이 없고 엑셀만 있나요?';
 const detail=info?`${fmt(info.people)}명 · 축원번호 ${fmt(info.families)}개 · ${info.headsOnly?'대주만 표시 · ':''}${info.shared?'연결 창구에 공유':'주 PC만 조회'} · ${esc(info.until.slice(5,16))}까지`:
  '금강의 신도 리스트 또는 축원문 리스트를 한시적으로 조회합니다. 전화번호와 미납금은 확인할 수 없습니다.';
 const buttons=info?btn('명부 조회','listFind','search','primary')+(admin?btn('명부 닫기','listClose'):''):
  btn('엑셀 임시 조회','listOpen','file');
 return `<section class="panel sourceLine listPanel"><span class="chip green">${ico('people',22)}</span>
  <div class="grow"><h2>${esc(label)}</h2><p>${detail}</p></div>${buttons}</section>`
}
actions.listOpen=()=>{
 formLayer('금강 엑셀 임시 조회',`<p class="note">금강에서 <b>신도 리스트 → 전체보기 → Excel변환</b>으로 만든 사본을 사용하세요. 검색어와 작업자 필터를 해제하고 원본 건수를 확인하세요. 축원문 리스트에는 대주만 있습니다.</p>
 ${filePick('금강 명부 사본 · 100MB 이하','.xlsx,.csv,.tsv,.txt')}
 <p class="hint">.xls는 복사본을 .xlsx로 다시 저장하세요. 맨 앞 탭의 구분·축원번호·이름·주소·작업자 열을 그대로 두세요. 조회할 때 작업자 정보는 제외됩니다.</p>`,'미리 보기',async(data,form)=>{
   data.set('onlyList','yes');
   const p=await api('import',data);
   if(form.isConnected)listPreview(p,data)
 },'')
};
function listPreview(p,data){
 const d=p.directory;
 const examples=p.example.map(f=>`<tr>${cell(f.number)}${cell(f.members.map(m=>(m.head?'· ':'')+m.name).join(', ')+(f.total>f.members.length?' 외 '+fmt(f.total-f.members.length)+'명':''))}
 ${cell(f.unclear?'확인 필요':d.headsOnly?'대주만':fmt(f.total)+'명')}</tr>`).join('');
 formLayer('임시 명부 확인',`<h3>${esc(d.title)}　${fmt(d.people)}명 · 축원번호 ${fmt(d.families)}개</h3>
 <p class="note warn">${d.headsOnly?'대주만 있는 명부입니다. 가족 이름은 없습니다. ':''}전화번호·생일·미납금·입금 내역은 없습니다. <b>해주 신도나 거래로 일괄 등록되지 않습니다.</b></p>
 ${d.unclear?`<p class="hint">대주 표시나 동명이인, 주소를 확인할 가구가 ${fmt(d.unclear)}곳 있습니다. 명부에 있는 그대로 보여 드립니다.</p>`:''}
 <div class="scroll"><table><thead><tr><th>축원번호</th><th>이름 · 점은 대주 표시</th><th>구성</th></tr></thead><tbody>${examples}</tbody></table></div>
 <p class="hint">주 PC에서 최대 12시간 사용합니다. 해주를 종료하거나 금강 DB·SQL을 반영하면 닫힙니다. 백업에 포함되지 않으므로 원본을 따로 보관하세요.</p>
 ${p.replace?'<p class="note warn">현재 열려 있는 임시 명부를 닫고 교체합니다.</p>':''}
 <label class="agree"><input type="checkbox" name="share">등록된 창구에도 명부 조회 허용 · 이름과 주소가 보입니다. 연락처 가림 창구에는 주소가 보이지 않습니다.</label>
 <label class="agree"><input type="checkbox" required>이 사찰의 자료와 표시 건수를 확인했습니다. 조회용으로만 엽니다.</label>`,'임시 명부 열기',async(check,form)=>{
  data.set('version',p.version);data.set('fingerprint',p.fingerprint);data.set('reference','yes');data.set('confirm','yes');
  data.set('replace',p.replace||'');data.set('shareList',check.has('share')?'yes':'no');
  await api('import',data);
  if(!form.isConnected)return;
  closeLayer(true);await sync(true);draw();
  if(S.directory)actions.listFind()
 },'')
}
actions.listClose=async()=>{
 if(!S.directory||!confirm('이 명부를 모든 창구에서 닫을까요? 이미 입력한 해주 자료는 그대로 유지됩니다.'))return;
 await api('list-close',{id:S.directory.id});await sync(true);draw();toast('임시 명부를 닫았습니다.')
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
  const b=e.target.closest('button');if(!b||!box.isConnected||found.id!==S.directory?.id)return;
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
actions.listFind=()=>{
 const d=S.directory;if(!d)throw Error('주 PC에서 임시 명부를 다시 확인하세요.');
 const current=$('#counterFind')?.value||'';
 formLayer('임시 명부 조회',`<p class="hint" id="referenceStatus" data-reference-id="${esc(d.id)}">${esc(d.title)} · ${fmt(d.people)}명 · ${d.headsOnly?'대주만 · ':''}조회용</p>
 <p class="note">동명이인은 본인에게 다시 확인하세요. 전화번호와 미납금이 없는 명부입니다. 이미 등록한 분은 해주 번호를 눌러 선택하세요.</p>
 <div class="refQuery">${field('이름 전체 또는 축원번호','query',current,'search',{required:true,limit:120,attr:'autocomplete="off"'})}<button type="submit" class="btn primary">${ico('search')}조회</button></div>
 <div id="refHits" aria-live="polite"></div>`,'조회',async(data,form)=>{
   const box=$('#refHits'),query=data.get('query');
   box.replaceChildren();form.querySelector('.alert').hidden=true;
   await sync();
   if(!form.isConnected||S.directory?.id!==d.id)throw Error('임시 명부가 변경되었습니다. 다시 확인하세요.');
   const result=await api('list-find',{id:d.id,query});
   if(form.isConnected&&query===form.elements.query.value)showListFamilies(result,box)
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
  if(!marker.isConnected||marker.dataset.referenceId===S.directory?.id)return;
  closeLayer(true);draw();toast('임시 명부가 닫혔거나 변경되었습니다.')
 }catch{
  if(marker.isConnected){closeLayer(true);draw();toast('주 PC와 연결을 확인하세요.',true)}
 }
}
