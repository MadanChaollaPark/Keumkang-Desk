'use strict';
const contactKinds={group:'모임 관리',post:'우편 라벨',text:'문자 명단',mail:'이메일 명단'};
function contactsFor(list,kind,single){
 const target={post:'address',text:'phone',mail:'email'},consent={post:'allowPost',text:'allowText',mail:'allowMail'};
 if(kind==='group')return {items:list,skip:0,repeated:0};
 const items=[],used=new Set();let skip=0,repeated=0;
 const sorted=list.slice().sort((a,b)=>Number(!!a.link)-Number(!!b.link)||a.rev-b.rev);
 for(const x of sorted){
  if(!x[consent[kind]]||!x[target[kind]]||kind==='post'&&x.addressUnknown){skip++;continue}
  let key=x[target[kind]].toLowerCase().replace(/\s+/g,'');
  if(kind==='post')key=(x.link||x.id)+' '+key;
  if(kind==='text'){
   key=key.replace(/[^0-9]/g,'');
   if(key.length<7||key.length>15){skip++;continue}
  }
  if(single&&used.has(key)){repeated++;continue}
  used.add(key);items.push(x)
 }
 items.sort((a,b)=>byPlace.compare(kind==='post'?a.zip||'':a.name,kind==='post'?b.zip||'':b.name)||a.rev-b.rev);
 return {items,skip,repeated}
}
function labelText(x){
 return `<div class="postalAddress">${practiceStamp()}<div>${esc(x.address)}</div><strong>${esc(x.name)} 귀하</strong><b>${esc(x.zip)}</b></div>`
}
function contactColumns(kind,items){
 if(kind==='text')return [['이름','휴대전화'],...items.map(x=>[x.name,x.phone])];
 if(kind==='mail')return [['이름','이메일'],...items.map(x=>[x.name,x.email])];
 return [['받는 분','우편번호','주소'],...items.map(x=>[x.name,x.zip,x.address])]
}
actions.contacts=()=>{
 if(!S.status.admin||S.page!=='member')return;
 const base=filtered(),chosen=new Set(),limit=45;let list=[],page=0;
 const org=S.instance,version=S.version;
 const tags=allGroups();
 const kind=()=>$('#contactKind').value;
 const picked=()=>list.filter(x=>chosen.has(x.id));
 showLayer('모임 · 연락 명단',`<p class="note">신도 목록의 검색 결과 ${fmt(base.length)}명을 대상으로 합니다. 우편, 문자, 이메일은 해당 수단에 동의한 분만 표시합니다. 자동으로 발송하지 않습니다.</p>
 <div class="slotFilters"><select id="contactKind" aria-label="작업 선택">${opts(Object.entries(contactKinds),'group')}</select>
 <select id="contactGroup" aria-label="연락할 모임">${opts([['','현재 검색 결과'],...tags],'')}</select>
 <input id="contactQuery" type="search" placeholder="성명, 불명, 연락처 검색" aria-label="대상자 검색"></div>
 <label class="singleCheck" id="uniqueBox" hidden><input type="checkbox" id="contactUnique" checked><span id="uniqueLabel"></span></label>
 <div id="contactFilterStats" class="hint"></div>
 <div class="choicePanel"><div class="slotStatus"><label class="singleCheck"><input type="checkbox" id="contactAll">검색 결과 전체</label>
 <span class="grow"></span><span id="contactPage"></span><button type="button" class="btn mini" id="contactBack">이전</button><button type="button" class="btn mini" id="contactNext">다음</button></div>
 <div id="deliveryList"></div></div><div class="slotStatus" id="contactActions"><b id="contactCount"></b><span class="grow"></span><button id="contactNone" type="button" class="btn mini">선택 지우기</button></div>
 <div id="contactGrouping" class="slotFilters"><select id="groupOp" aria-label="모임 작업">${opts([['join','모임에 추가'],['leave','모임에서 제외']],'join')}</select>
 <input type="text" list="contactTags" id="contactName" maxlength="40" placeholder="모임 선택 또는 새 이름" aria-label="모임 이름">
 <datalist id="contactTags">${opts(tags.filter(t=>!t.startsWith('금강 모듬 ')),'')}</datalist></div>
 <div id="postalPanel" hidden>${select('라벨 시작 위치 · A4 한 장에 12칸','startAt','0',Array.from({length:12},(_,i)=>[String(i),String(i+1)+'번째 칸']))}</div>
 <p class="hint" id="contactsHint"></p>`,
 btn('닫기','close')+'<span class="grow"></span><button type="button" class="btn" id="contactLabels" hidden>'+ico('print')+'라벨 인쇄</button><button type="button" class="btn primary" id="contactDo"></button>','largeModal');
 function totals(){
  const size=chosen.size;$('#contactAll').checked=size>0&&size===list.length;$('#contactAll').indeterminate=size>0&&size<list.length;
  $('#contactCount').textContent='선택 '+fmt(size)+'명';
  $('#contactDo').disabled=!size;$('#contactLabels').disabled=!size;$('#contactAll').disabled=!list.length
 }
 function render(){
  const section=list.slice(page*limit,(page+1)*limit),k=kind();
  $('#deliveryList').innerHTML=section.map(x=>`<label class="singleCheck"><input type="checkbox" value="${x.id}" ${chosen.has(x.id)?'checked':''}>
  <b>${esc(x.name)}</b><small>${esc(x.code)}</small>
  <span>${esc(k==='group'?memberTags(x).join(', ')||'모임 없음':k==='text'?x.phone:k==='mail'?x.email:[x.zip,x.address].filter(Boolean).join(' '))}</span></label>`).join('')||
   empty(k==='group'?'대상이 없습니다.':'조건에 맞는 수신 동의자가 없습니다.','people','신도 상세에서 모임이나 동의 여부를 확인하세요.');
  $('#deliveryList').scrollTop=0;$('#contactPage').textContent=(page+1)+' / '+Math.max(1,Math.ceil(list.length/limit));
  $('#contactBack').disabled=page===0;$('#contactNext').disabled=(page+1)*limit>=list.length;totals()
 }
 function filter(){
  chosen.clear();page=0;
  const k=kind(),group=$('#contactGroup').value,q=$('#contactQuery').value.trim();
  const available=base.filter(x=>(!group||memberTags(x).includes(group))&&includes(x,q));
  const {items,skip,repeated}=contactsFor(available,k,$('#contactUnique').checked);list=items;
  $('#contactGrouping').hidden=k!=='group';$('#postalPanel').hidden=$('#contactLabels').hidden=k!=='post';$('#uniqueBox').hidden=k==='group';
  $('#uniqueLabel').textContent=k==='post'?'같은 가구의 같은 주소는 한 통만 · 동의한 대주 우선':'같은 연락처는 한 번만 포함';
  $('#contactFilterStats').textContent='대상 '+fmt(items.length)+'명'+(k!=='group'?' · 미동의 또는 연락처 누락 '+fmt(skip)+'명 · 중복 제외 '+fmt(repeated)+'명':'');
  $('#contactDo').textContent=k==='group'?'모임 변경':'선택 CSV 저장';
  $('#contactsHint').textContent=k==='group'?'해주 모임만 변경합니다. 금강 모듬은 가구별로 대주 한 분에게 표시합니다. 한 번에 500명까지 가능합니다.':'선택한 수단에 필요한 항목만 저장합니다. 개인 연락처가 담긴 파일은 사용 후 안전하게 정리하세요.';
  render()
 }
 $('#contactQuery').oninput=filter;$('#contactKind').onchange=filter;$('#contactUnique').onchange=filter;
 $('#contactGroup').onchange=()=>{$('#contactName').value=$('#contactGroup').value;filter()};
 $('#contactAll').onchange=e=>{if(e.target.checked)for(const x of list)chosen.add(x.id);else chosen.clear();render()};
 $('#contactNone').onclick=()=>{chosen.clear();render()};
 $('#deliveryList').onchange=ev=>{if(ev.target.checked)chosen.add(ev.target.value);else chosen.delete(ev.target.value);totals()};
 $('#contactNext').onclick=()=>{page++;render()};$('#contactBack').onclick=()=>{page--;render()};
 async function run(output){
  const k=kind(),items=picked();if(!items.length)throw Error('대상자를 선택하세요.');
  const mode=$('#groupOp').value,name=$('#contactName').value.trim(),startAt=Number($('#field-startAt').value);
  if(k==='group'){
   if(items.length>500)throw Error('모임 변경은 한 번에 500명까지 가능합니다.');
   if(!name)throw Error('모임 이름을 선택하거나 입력하세요.');
   if(!confirm('선택한 '+items.length+'명을 ‘'+name+'’ 모임'+(mode==='join'?'에 추가':'에서 제외')+'할까요?'))return;
   const result=await workDone({op:'group',nonce:nonce(),mode,name,picks:items.map(x=>({id:x.id,rev:x.rev}))},'모임을 변경했습니다.',false);
   toast(fmt(result.total)+'명의 모임을 변경했습니다.');return
  }
  const latest=await api('state?since='+version+'&instance='+encodeURIComponent(org));
  if(latest.reset||latest.instance!==org||latest.rows.some(x=>x.kind==='member')){
   closeLayer(true);await sync(true);draw();throw Error('신도 또는 수신 동의가 바뀌었습니다. 최신 자료에서 연락 명단을 다시 선택하세요.')
  }
  if(!$('#deliveryList')||k!==kind()||items.length!==chosen.size||items.some(x=>!chosen.has(x.id)))return;
  if(output==='print'){
   if(k!=='post'||items.length>600)throw Error('우편 라벨은 한 번에 600명까지 선택하세요.');
   if(items.some(x=>x.name.length>16||x.address.length>85))throw Error('긴 주소나 이름은 라벨 칸을 넘을 수 있습니다. 해당 건은 CSV에서 확인하세요.');
   showSheets(cutPages(items,12,'postalGrid',labelText,startAt))
  }else textFile(csvText(contactColumns(k,items)),filename(contactKinds[k].replaceAll(' ','_'))+'.csv','text/csv')
 }
 const click=output=>async ev=>{
  const button=ev.currentTarget;button.disabled=true;
  try{await run(output)}catch(e){problem(e)}finally{if(button.isConnected)button.disabled=!chosen.size}
 };
 $('#contactLabels').onclick=click('print');$('#contactDo').onclick=click('csv');filter()
};
