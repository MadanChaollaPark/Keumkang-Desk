'use strict';
function household(r){
 const id=r.link||r.id;
 return [find(id),...rows('member').filter(x=>x.link===id)].filter(Boolean)
}
const localTags=r=>(r.groups||'').split(',').map(t=>t.trim()).filter(Boolean);
const memberTags=r=>r.kumgangGroups?[...localTags(r),...r.kumgangGroups]:localTags(r);
const allGroups=()=>[...new Set(rows('member').flatMap(memberTags))].sort((a,b)=>a.localeCompare(b,'ko'));
function groupFilter(){
 const list=allGroups();if(!list.length)return '';
 return `<select class="tagSelector" data-range="group" aria-label="모임 선택">${opts([['','모든 모임'],...list],S.group||'')}</select>`
}
function potentialDuplicate(r){
 const digits=p=>(p||'').replace(/[^0-9]/g,'');
 const key=x=>String(x.name||'').replaceAll(' ','')+'|'+digits(x.phone);
 const prior=find(r.id);
 return digits(r.phone).length>=7&&(!prior||key(r)!==key(prior))&&rows('member').some(x=>x.id!==r.id&&key(x)===key(r))
}
function reviewContactChanges(form,editing){
 const post=form.elements.allowPost,address=form.elements.addressUnknown;
 post.disabled=address.checked;
 address.addEventListener('change',()=>{
  post.disabled=address.checked;
  if(post.disabled)post.checked=false
 });
 if(!editing)return;
 const affects={name:['allowText','allowPost','allowMail'],phone:['allowText'],zip:['allowPost'],address:['allowPost'],email:['allowMail']};
 form.addEventListener('input',e=>{
  const fields=affects[e.target.name];if(!Array.isArray(fields))return;
  let changed=false;
  for(const k of fields)if(form.elements[k].checked){form.elements[k].checked=false;changed=true}
  if(changed){
   form.querySelector('.memberExtras').open=true;
   form.querySelector('.contactHint').textContent='이름 또는 연락처가 달라져 관련 동의를 해제했습니다. 새 연락처의 동의를 확인한 경우 다시 선택하세요.'
  }
 })
}
function memberExtras(r){
 const check=(k,label)=>`<label><input type="checkbox" name="${k}" ${r[k]?'checked':''}>${label}</label>`;
 return `<details class="wide advanced memberExtras" ${r.groups||r.email||r.allowText||r.allowMail||r.allowPost?'open':''}>
  <summary>모임 · 등록일 · 이메일 · 수신 동의</summary>
  ${r.kumgangGroups?.length?`<p class="note">${esc(r.kumgangGroups.join(' / '))}　·　금강에서 읽은 가구별 모듬입니다. 아래에서 해주 모임을 별도로 관리하세요.</p>`:''}
 <div class="formgrid">${field('모임','groups',r.groups,'text',{wide:true,limit:220,placeholder:'쉼표로 구분 · 예시 보현회, 봉사단'})}
  ${field('등록일','since',r.since||(r.id?'':S.today),'date')}${field('태어난 시','birthTime',r.birthTime,'text',{limit:40})}
  ${field('이메일','email',r.email,'email',{limit:200,wide:true})}
  <div class="wide"><b>수신 동의</b><div class="checks">${check('allowPost','우편')}${check('allowText','문자')}${check('allowMail','이메일')}</div>
  <p class="hint contactHint">동의를 확인한 수단만 선택하세요. 선택한 정보로 연락 명단을 만듭니다.</p></div></div>
 </details>`
}
actions.newMemo=id=>edit('memo',{link:id});
actions.memoList=()=>{
 const list=rows('memo').slice().sort((a,b)=>(a.end||'9999').localeCompare(b.end||'9999')||b.rev-a.rev);
 const view=items=>items.length?`<div class="scroll"><table><thead><tr><th>기록일</th><th>신도명</th><th>구분</th><th>제목</th><th>다음 연락</th></tr></thead><tbody>
 ${items.slice(0,150).map(x=>`<tr data-fn="detail" data-arg="${x.id}">${cell(x.day)}${cell(person(x))}${cell(x.category)}<td>${rowButton(x)}</td><td>${x.end?badge(x.end,x.end<=S.today?'sand':'green'):'—'}</td></tr>`).join('')}</tbody></table></div><p class="hint">검색 결과 ${fmt(items.length)}건 · 최대 150건 표시</p>`:empty('표시할 상담 기록이 없습니다.','book','신도 상세에서 상담 추가를 누르세요.');
 showLayer('상담 기록',`<p class="note">주 PC 전용입니다. 다음 연락일이 가까운 순으로 표시합니다.</p><div class="filterrow">
 <input type="search" id="memoTerm" placeholder="신도명 · 제목 · 내용" aria-label="상담 검색"><label class="singleCheck"><input type="checkbox" id="memoDue">오늘까지 연락할 분</label></div>
 <div id="memoResults">${view(list)}</div>`,'','broad');
 const refresh=()=>{$('#memoResults').innerHTML=view(list.filter(x=>includes(x,$('#memoTerm').value)&&(!$('#memoDue').checked||x.end&&x.end<=S.today)))};
 $('#memoTerm').oninput=refresh;$('#memoDue').onchange=refresh
};
actions.household=id=>{
 const family=household(find(id)),head=family[0];
 const commands=family.map(r=>`<tr>${cell(r.code)}${cell(r.name)}${cell(r.link?r.relation||'가족':'대주')}${cell(r.address,'limit')}
  <td>${r.link?btn('대주로 변경','newHead','','mini',r.id)+btn('분가','splitFamily','','mini',r.id):badge('현재 대주','green')}</td></tr>`).join('');
 showLayer('가족 정리',`<p class="note">${esc(head.name)} 대주 · ${family.length}명　기존 접수와 입금은 각 신도에게 그대로 연결됩니다.</p>
 <div class="scroll"><table><thead><tr><th>신도번호</th><th>이름</th><th>관계</th><th>주소</th><th>업무</th></tr></thead><tbody>${commands}</tbody></table></div>`,
 btn('닫기','close')+btn('가족 주소 일괄 변경','familyAddress','people','soft',head.id),'broad')
};
actions.newHead=id=>familyChange(id,'head');
actions.splitFamily=id=>familyChange(id,'split');
actions.familyAddress=id=>familyChange(id,'address');
function familyChange(id,mode){
 const person=find(id),family=household(person),head=family[0],key=nonce();
 const revisions=Object.fromEntries(family.map(x=>[x.id,x.rev]));
 const labels={head:'대주 변경',split:'분가',address:'가족 주소 변경'};
 const instructions={
  head:'새 대주와 나머지 가족의 관계를 각각 입력하세요. 한 번에 변경됩니다.',
  split:'새 가구에 같이 들어갈 분만 선택하세요. 새 주소를 비우면 기존 주소가 남습니다. 주소가 바뀐 분은 우편 수신에 다시 동의해야 합니다.',
  address:'이 가구 전원의 주소와 집 전화를 함께 바꿉니다. 개별 주소를 먼저 확인하세요. 주소가 바뀐 분은 우편 수신에 다시 동의해야 합니다.'
 };
 const others=family.filter(x=>x.id!==id&&(mode!=='split'||x.id!==head.id));
 const relations=mode==='address'?'':others.map(x=>`<div class="relationRow">
  <label>${mode==='split'?`<input type="checkbox" data-family="${x.id}">`:''}<b>${esc(x.name)}</b> <small>${esc(x.link?x.relation||'가족':'기존 대주')}</small></label>
  ${field('새 대주와의 관계','relation-'+x.id,'','text',{required:true,limit:50,placeholder:'배우자, 자녀 등',attr:mode==='split'?'disabled':''})}
 </div>`).join('');
 const addr=mode==='address'?head:{};
 const address=mode==='head'?'':`<div class="formgrid">${field('우편번호','zip',addr.zip,'text',{limit:15})}${field('집 전화','land',addr.land,'tel',{limit:40})}
  ${field('새 주소','address',addr.address,'text',{required:mode==='address',limit:400,wide:true})}</div>`;
 formLayer(labels[mode],`<p class="note"><b>${mode==='address'?'대주':'새 대주'}　${esc(person.name)}</b><br>${instructions[mode]}</p>
  <div class="relations">${relations}</div>${address}${field('변경 사유','reason','','text',{required:true,limit:300})}
  <label class="agree"><input type="checkbox" required>대상과 변경 내용을 확인했습니다.</label>`,labels[mode]+' 실행',async d=>{
   const relations={};for(const x of others){const value=d.get('relation-'+x.id);if(value!=null)relations[x.id]=value}
   await workDone({op:'household',id,rev:person.rev,nonce:key,mode,revisions,relations,reason:d.get('reason'),address:d.get('address'),zip:d.get('zip'),land:d.get('land')},labels[mode]+'을 마쳤습니다.')
  },'');
 for(const box of $$('#utility [data-family]'))box.onchange=()=>{$('#field-relation-'+box.dataset.family).disabled=!box.checked};
}
