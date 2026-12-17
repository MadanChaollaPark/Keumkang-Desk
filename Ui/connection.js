'use strict';
const sourceNames={sindo1:'가구',sindo2:'신도',youngga:'영가',modum:'모듬',hmaster:'행사 설정',hsjeobsu:'행사 접수표',yghs:'영가 동참',sujicd:'계정과목',ysgs:'연간 예산',haengsa:'행사 접수',suib:'이전 회계',sunab:'수납',jeonggi_hs:'정기납부',keumcld:'일정',chuck_memo:'축원'};
async function refreshBridge(){
 S.status=await api('status');await sync(true);draw()
}
async function readBridge(route,payload,form){
 const button=form?.querySelector('[type=submit]');
 const initial=button?.innerHTML;
 if(button)button.textContent='금강 자료를 읽는 중…';
 try{
  const p=await api('bridge/'+route,payload);
  if(form&&!form.isConnected){await api('bridge/cancel',{ticket:p.ticket});return}
  reviewBridge(p,route==='refresh')
 }finally{if(button?.isConnected)button.innerHTML=initial}
}
function sourceFormInput(data){
 const installed=data.get('source')==='installed';
 const input={installed,scope:chosenScope(data),localPlain:data.has('localPlain'),pin:data.get('pin')};
 if(!installed)Object.assign(input,{server:data.get('server'),port:Number(data.get('port')),user:data.get('user'),password:data.get('password'),database:data.get('database')});
 return input
}
function sourceCheckResult(c){
 const names=xs=>xs.map(x=>esc(sourceNames[x]||x)).join(' · ');
 const kind={tls:'인증서와 주소 확인',pin:'인증서 지문 확인',loopback:'이 PC 내부 연결',legacy:'기존 금강 방식 · 암호화 안 됨'}[c.connection];
 return `<p class="note ${c.ready?'':'warn'}">${kind?'<b>'+kind+'</b>　':''}${esc(c.message)}</p>
  ${c.tables.length?`<p><b>인식한 표　${c.tables.length}개</b>　${names(c.tables)}</p>`:''}
  ${c.incompatible?.length?`<p class="note warn"><b>필수 열 불일치</b>　${names(c.incompatible)}</p>`:''}
  ${c.unavailable?.length?`<p class="hint"><b>표 없음 또는 권한 없음</b>　${names(c.unavailable)}</p>`:''}
  <p class="hint">${esc(c.at)} 기준 · 신도와 거래 내역을 읽지 않았습니다. 금강과 해주 장부는 그대로입니다.</p>
  ${c.offer?'<button type="button" class="btn primary" data-live-offer>'+(c.offer.legacy?'기존 금강 방식 검토':'실시간 조회 시작')+'</button>':''}
  ${!c.ready?sourceFallback():''}`
}
function sourceFallback(){
 return `<section class="note"><b>기존 자료가 필요할 때</b>
 <p>기존 주 PC의 금강에서 자료백업 → 외부백업을 실행하고 완성된 SQL 파일을 복사해 오세요. 백업을 적용한 뒤에는 해주 한 곳에서만 수납하세요.</p>
 <div class="actions">${btn('SQL 백업 열기','bridgeFile','upload','soft')}${btn('외장 백업 찾기','externalFolder','search')}${btn('이 PC에서 찾기','knownBackup','search')}${!S.bridge?btn('엑셀 임시 조회','listOpen','file'):''}</div></section>`
}
actions.bridgeConnect=()=>{
 const present=S.status.installed;
 const choices=[...(present?[['installed','이 PC의 금강 설정 사용']]:[]),['manual','직접 입력 · 읽기 전용 계정']];
 const scope=backupScope();
 const manual=field('서버 주소','server','','text',{required:true,limit:253,attr:'autocomplete="off"'})+
  field('포트','port','3306','number',{required:true,attr:'min="1" max="65535" step="1"'})+
  field('장부 이름','database','','text',{required:true,wide:true,limit:64})+
  field('읽기 전용 계정','user','','text',{required:true,attr:'autocomplete="off"'})+
  field('비밀번호','password','','password',{required:true,limit:1024,attr:'autocomplete="new-password"'});
 formLayer('금강 DB 연결',`<p class="note">금강에서 읽기만 합니다. 새 접수와 입금은 해주에 저장됩니다. 미리 보기에서 장부와 건수를 대조한 뒤 반영하세요.</p>
  <div class="formgrid">${select('연결 방법','source',present?'installed':'manual',choices)}${scope}</div>
  <p class="hint" id="fromInstalled">이 PC의 금강장사 설정으로 원래 서버에 연결합니다. 계정 정보는 이 화면과 공유 PC에 표시되지 않습니다.</p>
  <fieldset class="formgrid manualSource" id="manualSource">${manual}</fieldset>
  <details class="advanced"><summary>서버 인증서 · 이 PC의 복사본</summary>
   <p class="hint">기본값은 서버 인증서와 이름을 확인하는 TLS입니다. 담당자가 별도로 확인해 준 인증서 지문이 있을 때만 입력하세요.</p>
   ${field('서버 인증서 SHA-256 지문','pin','','text',{limit:110,placeholder:'기본 인증서를 사용할 때는 비워 두세요.'})}
   <label class="agree"><input type="checkbox" name="localPlain">이 PC에서만 실행되는 복사본입니다. 127.0.0.1 또는 ::1에만 암호화 예외를 허용합니다.</label>
  </details>
  <p class="hint">관리자가 새 TLS 주소를 제공했다면 ‘직접 입력’에서 전용 읽기 계정으로 확인하세요.</p>
  <button type="button" class="btn soft" id="checkSourceForm">이 설정으로 연결만 점검</button>
  <div id="sourceResult" aria-live="polite"></div>`,'연결하고 미리 보기',async(data,form)=>{
   const result=form.querySelector('#sourceResult');result.replaceChildren();
   try{
    const input=sourceFormInput(data),at=revision;
    if(input.installed&&!input.localPlain&&!input.pin){
     const check=await api('bridge/check',input);
     if(!form.isConnected||revision!==at)return;
     if(!check.ready){
      if(check.offer?.legacy)showLiveOffer(check);
      else displaySourceCheck(result,check);
      return
     }
    }
    await readBridge('preview',input,form)
   }
   catch(e){if(!form.isConnected)return;result.innerHTML=sourceFallback();throw e}
  },'');
 const mode=$('#field-source');
 const toggle=()=>{const local=mode.value==='installed';$('#manualSource').disabled=local;$('#manualSource').hidden=local;$('#fromInstalled').hidden=!local};
 mode.onchange=toggle;toggle();
 const form=$('#utility'),button=$('#checkSourceForm'),answer=$('#sourceResult'),submit=form.querySelector('[type=submit]');
 let revision=0;
 const reset=()=>{revision++;answer.replaceChildren();form.querySelector('.alert').hidden=true};
 form.addEventListener('input',reset);form.addEventListener('change',reset);
 button.onclick=async()=>{
  if(button.disabled||submit.disabled||!form.reportValidity())return;
  reset();const at=revision;button.disabled=submit.disabled=true;
  answer.textContent='연결과 표 구성만 확인하고 있습니다…';
  try{
   const check=await api('bridge/check',sourceFormInput(new FormData(form)));
   if(form.isConnected&&revision===at){displaySourceCheck(answer,check)}
  }catch(e){if(form.isConnected&&revision===at){answer.replaceChildren();problem(e)}}
  finally{button.disabled=submit.disabled=false}
 }
};
function backupOptions(){
 return `${backupScope()}
 <p class="hint">.sql 또는 .sql.gz 파일과 SQL 백업 하나가 들어 있는 ZIP을 사용할 수 있습니다. 영수증 PDF와 설치 폴더에는 금강 장부가 없을 수 있습니다.</p>
 ${S.status.installed&&!S.bridge?'<label class="agree"><input type="checkbox" name="installed" value="yes">이 PC의 금강 설정과 같은 장부의 백업입니다. 이 PC의 장부 코드를 연결합니다.</label>':''}
 ${S.bridge?' <label class="agree"><input type="checkbox" required>이전에 연결한 장부와 같은 곳에서 받은 백업입니다.</label>':''}
 <p class="hint">신도 명단 엑셀이나 CSV 파일은 자료 관리에서 불러오세요.</p>
 ${btn('백업끼리 대조','compareBackups','search','soft')}`
}
function submitBackup(data,form){
 data.set('scope',chosenScope(data));data.delete('scopeYear');return readBridge('file',data,form)
}
actions.bridgeFile=()=>{
 formLayer('금강 SQL 백업 열기',`<p class="note">금강에서 만든 SQL 백업의 복사본을 선택하세요. 원본 파일은 실행하거나 변경하지 않습니다. 새 백업을 같은 방법으로 갱신할 수 있습니다.</p>
 ${filePick('금강 SQL 백업 · 512MB 이하','.sql,.zip,.gz')}${backupOptions()}`,'미리 보기',submitBackup)
};
actions.bridgeRefresh=async()=>{
 showLayer('금강 DB 갱신',`<p class="note" id="checking">저장된 설정으로 최신 자료를 읽고 있습니다. 현재 해주 장부는 그대로입니다.</p>`);
 const progress=$('#checking');
 try{await readBridge('refresh',{},progress)}
 catch(e){if(progress.isConnected){progress.textContent='불러오지 못했습니다. 새 접수는 해주에서 계속할 수 있습니다. 이전 미납은 원본을 대조하세요.';problem(e);await refreshBridge()}}
};
actions.bridgeForget=async()=>{
 if(!confirm('저장한 금강 연결 정보를 이 PC에서 지울까요? 자동 확인은 멈추고 이미 불러온 장부와 새 접수는 남습니다.'))return;
 await api('bridge/forget',{});await refreshBridge();toast('연결 설정을 지웠습니다. 장부는 그대로입니다.')
};
actions.bridgePause=async()=>{
 await api('bridge/pause',{});await refreshBridge();toast('자동 확인을 중지했습니다.')
};
function plannedMembers(p){
 if(!p.matches?.length)return '';
 return `<section id="plannedMembers" class="matchedMembers">
  <h3>신도 연결 미리 보기 · ${fmt(p.matches.length)}명</h3>
  <p>아직 반영하지 않았습니다. 해주 신도번호와 기존 접수·수납은 그대로 둡니다. 금강의 가족과 이전 내역을 연결하고, 해주의 빈 항목을 보충합니다. 서로 다른 비고는 함께 남깁니다.</p>
  <div class="scroll"><table><thead><tr><th>해주 신도번호</th><th>이름</th><th>전화 끝자리</th><th>생일</th><th>금강 번호</th><th>금강 가구</th></tr></thead>
  <tbody>${p.matches.map(m=>`<tr>${cell(m.code)}${cell(m.name)}${cell(m.lastFour)}${cell(m.day?m.day+' '+(m.calendar||''):'—')}${cell(m.key.replace(/^sindo:/,''))}${cell(m.family?(m.household||'대주')+' · '+(m.relation||'가족'):'대주')}</tr>`).join('')}</tbody></table></div>
  <button type="button" id="clearMatches" class="btn">연결 선택 초기화</button>
 </section>`
}
function issuePanel(p){
 if(!p.held)return '';
 return `<section id="issuePanel"><h3>양쪽 자료 대조 · 보류 ${fmt(p.held)}건</h3>
 <p>금강으로 바꿀 항목만 선택하세요. 선택하지 않은 경우 해주 기록을 그대로 둡니다. 한 번에 ${p.issueLimit}건까지 선택할 수 있습니다.</p>
 ${p.linkable?`<p class="note">해주에 먼저 등록한 신도 ${fmt(p.linkable)}명이 금강과 같은 이름과 휴대전화를 사용합니다. 생일과 가족을 확인한 뒤 같은 분만 연결하세요. 확실하지 않으면 보류합니다.</p>`:''}
 <div class="slotFilters">
 <input type="search" aria-label="보류 항목 찾기" maxlength="80" id="issueTerm" placeholder="이름, 번호 또는 보류 사유">
 <button id="issueSearch" type="button" class="btn soft">찾기</button><button id="issueReset" type="button" class="btn">전체 보기</button></div>
 <label class="agree"><input type="checkbox" id="issueActionable">선택할 수 있는 항목만 보기</label>
 <div class="slotStatus issueNav"><button id="issuePrev" type="button" class="btn mini">이전</button><b id="issuePage" aria-live="polite"></b>
 <button id="issueNext" type="button" class="btn mini">다음</button><span class="grow"></span><b id="issueCount" aria-live="polite"></b></div>
 <div class="conflictList" tabindex="0" aria-label="보류 목록"></div>
 <div class="note" id="prepareMatches" hidden>
 <b id="matchSelected" aria-live="polite"></b><p>아래 버튼으로 바뀔 명단을 먼저 확인하세요. 계산 후 다른 보류 항목은 다시 선택합니다.</p>
 <div class="actions"><button id="matchPreview" type="button" class="btn primary">신도 연결 미리 보기</button><button type="button" class="btn" id="unpickMatches">선택 해제</button></div>
 </div></section>`
}
function bindIssues(p,accepted,refresh){
 async function revise(keys){
  const form=$('#utility');if(!form||form.inert)return;
  form.inert=true;
  try{
   let changed=false,updated;
   try{updated=await api(keys?'bridge/match':'bridge/review',{ticket:p.ticket,keys})}
   catch(e){
    if(e.status!==412||!form.isConnected)throw e;
    changed=true;updated=await api('bridge/review',{ticket:p.ticket})
   }
   if(!form.isConnected){await api('bridge/cancel',{ticket:updated.ticket});return}
   reviewBridge(updated,refresh,changed);
   if(!changed)($('#plannedMembers')||$('#issuePanel'))?.scrollIntoView({block:'start'})
  }catch(e){if(form.isConnected)problem(e)}finally{form.inert=false}
 }
 const reset=$('#clearMatches');if(reset)reset.onclick=()=>revise();
 if(!p.held)return;
 const panel=$('#issuePanel'),list=panel.querySelector('.conflictList'),prev=$('#issuePrev'),next=$('#issueNext'),term=$('#issueTerm'),count=$('#issueCount'),filter=$('#issueActionable');
 let index=1,query='',selectable=false;
 const draft=new Set(),form=panel.closest('form'),submit=form.querySelector('[type=submit]');
 const showCount=()=>{
  count.textContent=`금강으로 변경 ${fmt(accepted.size)}건`;
  $('#prepareMatches').hidden=!draft.size;
  $('#matchSelected').textContent=`같은 분으로 연결할 신도 ${fmt(draft.size)}명`;
  submit.disabled=!!draft.size;submit.textContent=draft.size?'신도 연결 미리 보기 필요':'해주에 반영'
 };
 $('#matchPreview').onclick=()=>revise([...draft]);
 $('#unpickMatches').onclick=()=>{draft.clear();for(const x of list.querySelectorAll('[name=match]'))x.checked=false;showCount()};
 function paint(d){
  index=d.page;prev.disabled=index===1;next.disabled=index===d.pages;
  $('#issuePage').textContent=`${fmt(index)} / ${fmt(d.pages)}쪽 · ${fmt(d.total)}건`;
  list.innerHTML=d.issues.map(v=>`<article class="conflict">
   <b>${esc(labels[v.kind])}　${esc(v.code||v.key)} · ${esc(v.reason)}</b>
   ${v.emptyFields?.length?`<p class="note warn"><b>금강 쪽을 선택하면 지워지는 항목</b>　${esc(v.emptyFields.join(' · '))}</p>`:''}
   <p>해주　${esc(v.before)}</p><p>금강　${esc(v.incoming)}</p>
   ${v.linkable?`<p>금강 번호　${esc(v.key.replace(/^sindo:/,''))}　·　${v.household?'대주 '+esc(v.household)+'의 가족':'가구 대주'}</p>
    <label class="agree matchOption"><input type="checkbox" name="match" value="${esc(v.key)}" ${draft.has(v.key)?'checked':''}>같은 분으로 연결 · 해주 신도번호와 접수 유지</label>`:''}
   ${v.selectable?`<label class="agree"><input name="accept" value="${esc(v.key)}" type="checkbox" ${accepted.has(v.key)?'checked':''}>${v.reviewHead?'금강 원본과 가족을 대조했습니다. 표시된 분을 대주로 반영합니다.':v.linkable?'다른 분입니다. 별도 신도로 등록합니다.':'이 항목은 금강 쪽 내용을 반영합니다.'}</label>`:''}
  </article>`).join('')||'<p class="hint">조건에 맞는 보류 항목이 없습니다.</p>';
  list.scrollTop=0;showCount()
 }
 list.onchange=e=>{
  const input=e.target;if(!['accept','match'].includes(input.name))return;
  const matching=input.name==='match',target=matching?draft:accepted;
  if(input.checked&&target.size+(matching?p.matches.length:0)>=p.issueLimit){input.checked=false;toast('한 번에 '+p.issueLimit+'건까지 선택할 수 있습니다.',true);return}
  if(input.checked){
   target.add(input.value);(matching?accepted:draft).delete(input.value);
   for(const other of input.closest('.conflict').querySelectorAll('input'))if(other!==input)other.checked=false
  }else target.delete(input.value);
  showCount();form.elements.verified.checked=false;if(form.elements.confirmMatches)form.elements.confirmMatches.checked=false
 };
 async function loadPage(page,search=false){
  if(panel.inert)return;
  const q=search?term.value:query,only=search?filter.checked:selectable;
  panel.inert=true;
  try{
   const d=await api('bridge/issues',{ticket:p.ticket,page,term:q,selectable:only});
   if(!panel.isConnected)return;
   query=q;selectable=only;term.value=q;filter.checked=only;paint(d)
  }catch(e){term.value=query;filter.checked=selectable;if(panel.isConnected)problem(e)}
  finally{panel.inert=false}
 }
 $('#issueSearch').onclick=()=>loadPage(1,true);
 $('#issueReset').onclick=()=>{term.value='';filter.checked=false;loadPage(1,true)};
 term.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();loadPage(1,true)}};
 filter.onchange=()=>loadPage(1,true);
 prev.onclick=()=>loadPage(index-1);next.onclick=()=>loadPage(index+1);
 paint({issues:p.issues,page:1,pages:Math.ceil(p.held/p.issueLimit),total:p.held})
}
function reviewBridge(p,refresh,changed=false){
 const accepted=new Set();
 const refreshChoice=S.status.bridgeOptions||{};
 let html=`${changed?'<p class="note warn" id="recheckAlert" role="alert">그 사이 해주 장부가 바뀌었습니다. 같은 금강 자료로 다시 대조했습니다. 아직 반영한 내용은 없습니다. 보류 및 변경 내역을 다시 확인하세요.</p>':''}<p class="note" data-bridge-ticket="${esc(p.ticket)}">${esc(p.format)}　<b>${esc(p.code)}</b>　·　${esc(p.at)}에 읽음${p.fileId?'　·　파일 지문 '+esc(p.fileId):''}</p>
 ${!p.live?`<p class="note ${p.reviewDate?'warn':''}">SQL 백업 완료　<strong>${esc(p.dumpedAt||'날짜 표시 없음')}</strong>${p.priorDate?'　·　최근 원본 기준 '+esc(p.priorDate):''}
 ${p.earlier?'<br>더 오래된 사본입니다. 반영하면 금강에서 바꾼 내용이 이전 상태로 돌아갈 수 있습니다. 최신 사본을 먼저 확인하세요.':''}${p.incomplete?'<br>백업 완료 표시가 없습니다. 파일이 끝까지 저장됐는지 확인하세요.':''}</p>`:''}
 <div class="compareCounts">${[['추가',p.added],['갱신',p.updated],['유지',p.same],['보류',p.held+p.skipped],['원본에 없음',p.absent]].map(([k,n])=>`<div>${k}<strong>${fmt(n)}</strong></div>`).join('')}</div>
 <p class="hint">금강에서 확인한 원본 행 수　${Object.entries(p.counts).map(([k,n])=>esc(sourceNames[k]||k)+' '+fmt(n)).join(' · ')}</p>
 ${sourceInventory(p.coverage)}
 ${sourceReport(p)}
 ${p.scope==='desk'||p.scope.startsWith('year-')?`<p class="note warn"><b>${esc(scopeLabel(p.scope))}</b>　금강의 과거 회계 내역 일부가 이번 대조에 포함되지 않습니다. 이미 가져온 다른 연도와 해주의 수납은 유지합니다.</p>`:''}
 ${p.scope==='people'?'<p class="note">신도·가족·영가를 선택했습니다. 이전 행사와 회계 자료는 변경하지 않습니다.</p>':''}
 ${p.balanceHolds?`<p class="note warn"><b>이전 행사 ${fmt(p.balanceHolds)}건의 수납을 보류합니다.</b> 이번 자료에서 확인되지 않은 접수입니다. 전체 백업에서 같은 행사 자료를 확인하면 다시 입금할 수 있습니다. 금액이 달라진 경우 주 PC에서 미납 대조가 필요합니다.</p>`:''}
 ${p.absent?`<p class="note warn">원본에서 찾지 못한 ${fmt(p.absent)}건은 해주에 보존합니다. 다른 장부나 일부 자료인지 확인하세요.</p>`:''}
 ${plannedMembers(p)}
 ${issuePanel(p)}
 ${p.skipped?`<p class="note warn">보류 항목과 연결된 ${fmt(p.skipped)}건은 선택에 따라 함께 반영되거나 보류됩니다.</p>`:''}
 ${p.example.length?`<div class="scroll compareTable"><table><thead><tr><th>처리</th><th>분류</th><th>이름 / 항목</th><th>날짜</th></tr></thead>
 <tbody>${p.example.map(r=>`<tr>${cell(r.op)}${cell(labels[r.kind])}${cell(r.name)}${cell(r.day)}</tr>`).join('')}</tbody></table></div>`:''}
 ${p.warnings.map(x=>`<p class="hint">${esc(humanWarning(x))}</p>`).join('')}
 ${p.sessionRead?`<p class="note ${p.legacyTransport?'warn':''}"><b>${p.legacyTransport?'기존 금강 방식 · 암호화 안 됨':'이번 실행에서만 연결'}</b>　지금 확인한 시점의 자료입니다. 변경을 다시 읽을 때는 ‘금강에서 다시 읽기’를 누르세요. 연결 저장과 자동 확인은 꺼져 있습니다.</p>`:''}
 ${p.live&&!p.sessionRead?`<div class="refreshOptions">
  <label class="agree"><input name="remember" type="checkbox" ${refresh?'checked':''}>이 Windows 계정에 연결 설정 저장 · 다음에는 ‘지금 갱신’으로 열기</label>
  ${p.consistent?select('해주가 실행 중일 때','minutes',String(refresh?refreshChoice.minutes||0:0),[['0','직접 갱신'],['5','5분마다 자동 확인'],['15','15분마다 자동 확인'],['30','30분마다 자동 확인'],['60','1시간마다 자동 확인']]):'<p class="hint">원본을 대조한 다음 직접 갱신해 주세요.</p>'}
  <p class="hint">자동 확인은 변경 건수만 알려 줍니다. 자료는 ‘지금 갱신’에서 대조한 뒤 ‘해주에 반영’을 눌러야 바뀝니다. 달라지거나 확인되지 않은 이전 행사의 수납은 그때까지 보류합니다.</p></div>`:''}
 ${p.reviewDate?'<label class="agree"><input name="checkedDate" type="checkbox" required>이 백업의 시각과 완전성을 원본과 대조했습니다. 이 사본의 변경 내용을 사용합니다.</label>':''}
 ${p.matches.length?'<label class="agree"><input name="confirmMatches" type="checkbox" required>연결 예정인 신도번호와 금강의 가구를 각각 확인했습니다. 같은 분의 내역을 연결합니다.</label>':''}
 <label class="agree"><input name="verified" type="checkbox" required>같은 장부인지 확인했습니다. 금강 원본을 그대로 두고 해주에 반영합니다.</label>`;
 formLayer('금강 자료 대조',html,'해주에 반영',async(d,form)=>{
   const params={ticket:p.ticket,recheck:true,confirmMatches:d.has('confirmMatches'),checkedDate:d.has('checkedDate'),remember:d.has('remember'),accept:[...accepted],minutes:Number(d.get('minutes')||0)};
   const button=form.querySelector('[type=submit]');button.textContent='확인하고 저장 중…';
   let response;
   try{response=await api('bridge/apply',params)}
   catch(e){
    if(e.status!==412||!form.isConnected)throw e;
    const revised=await api('bridge/review',{ticket:p.ticket});
    if(form.isConnected)reviewBridge(revised,refresh,true);
    else await api('bridge/cancel',{ticket:revised.ticket});
    return
   }finally{button.textContent='해주에 반영'}
   if(form.isConnected)form.querySelector('[data-bridge-ticket]')?.removeAttribute('data-bridge-ticket');
   try{await refreshBridge()}catch{
    if(form.isConnected)closeLayer(true);
    toast('자료를 반영했습니다. 화면 갱신이 지연되어 새로 고침이 필요합니다.',true);
    return
   }
   if(form.isConnected)closeLayer(true);
   toast(response.warning||fmt(response.result.total)+'건을 반영했습니다. '+(response.result.rechecked?'다른 창구 입력과도 대조했습니다.':'금강 원본은 그대로입니다.'),!!response.warning)
 },'broad');
 bindProof(p);bindIssues(p,accepted,refresh);
 const remember=$('#utility input[name=remember]'),minutes=$('#field-minutes');
 if(remember&&minutes){const toggle=()=>{minutes.disabled=!remember.checked;if(!remember.checked)minutes.value='0'};remember.onchange=toggle;toggle()}
}
actions.copies=async()=>{
 const all=await api('copies');
 if(!all.length)return showLayer('복구 사본',empty('저장된 사본이 없습니다.','book','기존 자료가 있을 때 금강 변경을 반영하기 전에 사본을 만듭니다.'));
 const choices=all.map(x=>{
  const f=x.name,tag=({auto:'자동 확인 전',day:'하루 백업',bridge:'금강 전환 전',manual:'직접 저장',import:'가져오기 전',upgrade:'업데이트 전'})[f.split('-')[2]];
  return [f,`${f.slice(0,4)}-${f.slice(4,6)}-${f.slice(6,8)} ${f.slice(9,11)}:${f.slice(11,13)}:${f.slice(13,15)} · ${tag} · ${fmt(Math.ceil(x.bytes/1024))} KB`]
 });
 formLayer('복구 사본',`<p class="note">사본을 새 비밀번호로 암호화해 내려받습니다. 현재 장부는 그대로입니다. 비어 있는 해주 장부에서만 복원할 수 있습니다.</p>
 ${select('저장 시각 · 최근 100건','copy',choices[0][0],choices)}
 ${passwordField('새 비밀번호 · 8자 이상','password')}${passwordField('비밀번호 확인','again')}`,'백업 내려받기',async d=>{
  if(d.get('password')!==d.get('again'))throw Error('비밀번호가 일치하지 않습니다.');
  const blob=await api('copies',{name:d.get('copy'),password:d.get('password')},true);
  download(blob,filename('복구사본')+'.kdb');closeLayer(true);toast('복구 사본을 백업 파일로 저장했습니다.')
 })
};

actions.checkInstalled=async()=>{
 showLayer('금강 연결 점검','<p class="note" id="probe">보안 연결과 표 구성을 확인합니다. 신도와 거래 내역은 불러오지 않습니다.</p>');
 const area=$('#probe');
 const check=await api('bridge/check',{installed:true});
 if(!area.isConnected)return;
 showLayer('금강 연결 점검',sourceCheckResult(check),btn('닫기','close')+btn('금강 DB 연결','bridgeConnect','db',check.ready?'primary':''),'narrow');
 bindLiveOffer($('#layer'),check)
};

function humanWarning(text){
 const label=String(text).match(/^([A-Za-z0-9_]+) 표/);
 return label&&sourceNames[label[1]]?text.replace(label[1],sourceNames[label[1]]):text
}
function scopeLabel(value){
 if(/^year-\d{4}$/.test(value))return '창구 업무 + 금강 회계 ('+value.slice(5)+'년)';
 return value==='desk'?'창구 우선 · 이전 회계 제외':value==='people'?'신도·가족·영가만':'지원하는 모든 표'
}
function ledgerScopeNote(){
 const b=S.bridge;
 if(!b)return '';
 const info=S.sourceAttention?'금강 갱신 확인 필요 · 마지막 반영분을 사용합니다. ':'';
 if(b.scope!=='all')return info+'마지막 금강 읽기 범위는 ‘'+scopeLabel(b.scope)+'’입니다. 이전 회계에 빠진 기간이 있을 수 있습니다.';
 if(!b.counts?.suib)return info+'마지막 금강 읽기에서 이전 회계 행을 확인하지 못했습니다. 원본과 대조하세요.';
 return info.trim()
}
function backupScope(){
 const current=S.bridge?.scope||'all',year=/^year-\d{4}$/.test(current)?current.slice(5):'';
 return select('읽을 자료','scope',year?'year':current,[['all','지원하는 모든 표'],['desk','창구 우선 · 이전 회계 제외'],['year','창구 업무 + 이전 회계 연도 지정'],['people','신도 · 가족 · 영가만']])+
 `<div class="scopeYear wide" id="scopeYear" ${year?'':'hidden'}>${field('이전 회계 대상 연도','scopeYear',year||S.today.slice(0,4),'number',{required:true,attr:'min="1900" max="2199" step="1" '+(year?'':'disabled')})}
 <p class="hint">금강 회계는 이 연도만 읽습니다. 신도·행사·미납 등 다른 자료는 연도와 관계없이 읽습니다. 전에 반영한 다른 연도는 보존합니다.</p></div>`
}
function chosenScope(data){
 const scope=data.get('scope');
 if(scope!=='year')return scope;
 const year=data.get('scopeYear');
 if(!/^\d{4}$/.test(year)||Number(year)<1900||Number(year)>2199)throw Error('이전 회계 연도를 네 자리로 입력하세요.');
 return 'year-'+year
}
document.addEventListener('change',e=>{
 if(e.target.id!=='field-scope'||!$('#scopeYear'))return;
 const annual=e.target.value==='year';$('#scopeYear').hidden=!annual;$('#field-scopeYear').disabled=!annual
});
actions.knownBackup=()=>findBackups(false);
actions.configuredBackup=()=>findBackups(true);
async function findBackups(configured){
 const files=await api('bridge/backups'+(configured?'?configured=1':''));
 const detail=configured?'이번 검색에만 금강 path.ini에 지정된 폴더를 사용했습니다.':'금강 기본 폴더만 확인했습니다. path.ini에 지정된 폴더는 따로 찾을 수 있습니다.';
 const other=configured?btn('기본 폴더만 찾기','knownBackup','search'):btn('path.ini 지정 폴더 찾기','configuredBackup','search');
 if(!files.length)return showLayer('금강 백업 찾기',`<p class="note warn">${esc(detail)} backup_ 파일을 찾지 못했습니다.</p>
 <ol class="how"><li>외장 드라이브에 저장한 사본이나 기존 주 PC에서 만든 금강 SQL 백업을 확인하세요.</li>
 <li>아직 금강이 열리면 자료백업 메뉴에서 외부백업을 선택하세요. 일부 PC에서만 이 기능이 열립니다.</li>
 <li>새 폴더에 복사한 백업을 선택하세요. ‘복구’는 기존 장부에 영향을 줄 수 있습니다.</li></ol>
 <p class="hint">다른 폴더는 자동으로 열지 않습니다. 파일을 직접 선택할 수 있습니다.</p>`,other+btn('외장 백업 찾기','externalFolder','search')+btn('SQL 백업 열기','bridgeFile','upload','primary'));
 backupList(files,false,detail,configured,other)
}
actions.externalFolder=async()=>{
 showLayer('외장 백업 찾기',`<p class="note" id="selectFolder">Windows 창에서 금강 백업을 복사한 폴더를 선택하세요. 하위 폴더에서 backup_ 으로 시작하는 SQL, SQL.GZ, ZIP 파일을 찾습니다.</p>
 <p class="hint">PC 바깥으로 자료를 보내지 않습니다. 파일을 고르고 ‘미리 보기’를 눌러야 내용을 읽습니다.</p>`);
 const active=$('#selectFolder');
 let result;
 try{result=await api('bridge/folder',{})}
 catch(e){if(active.isConnected)problem(e);return}
 if(!active.isConnected)return;
 if(result.cancelled){closeLayer(true);return}
 const limited=result.partial?'일부 폴더를 확인하지 못했거나 검색 범위가 넓습니다. 백업에 가까운 폴더로 다시 선택해 주세요.':'';
 if(!result.files.length)return showLayer('외장 백업 찾기',`<p class="note warn">선택한 폴더에서 금강 백업 이름과 일치하는 파일을 찾지 못했습니다. ${limited}</p>
 <p>다른 이름으로 저장한 SQL 사본은 ‘SQL 백업 열기’로 직접 선택할 수 있습니다. 금강 프로그램만 복사한 경우에는 별도의 SQL 백업이 필요합니다.</p>`,btn('다른 폴더 찾기','externalFolder','search')+btn('SQL 백업 열기','bridgeFile','upload','primary'));
 backupList(result.files,true,`선택한 폴더에서 백업 후보 ${fmt(result.count)}개를 찾았습니다. ${limited}`)
};
// Reveal only the selected candidates. A slower reply for an older selection
// cannot enable confirmation for the new one.
function bindBackupPaths(selected,fromFolder,configured){
 const form=$('#utility'),paths=$('#backupPaths'),allow=form.elements.allow;
 let revision=0;
 async function update(){
  const current=++revision,files=selected();
  allow.checked=false;allow.disabled=true;paths.textContent='';
  if(!files.length||files.length>6)return;
  paths.textContent='백업 위치 확인 중…';
  try{
   const locations=await Promise.all(files.map(f=>api('bridge/location',{id:f.id,fromFolder,configured})));
   if(!form.isConnected||current!==revision)return;
   files.forEach((file,i)=>{file.reviewedLocation=locations[i]});
   paths.textContent=locations.map(l=>l.source+'\n'+l.path).join('\n\n');
   allow.disabled=false
  }catch(err){if(form.isConnected&&current===revision)paths.textContent=err.message}
 }
 form.addEventListener('change',e=>{if(e.target.name==='candidate')update()});
 update()
}
function backupList(files,fromFolder,detail,configured=false,other=''){
 const choices=files.map(f=>[f.id,f.at+'　·　'+f.location+'　·　'+fmt(Math.ceil(f.bytes/1024))+' KB']);
 formLayer('금강 백업 찾기',`<p class="note">${esc(detail)} 수정 시각이 최근인 30개까지 표시합니다. 실제 백업 날짜와 내용은 미리 보기에서 확인해 주세요.</p>
  ${select('수정 시각 · 위치 · 크기','candidate',choices[0][0],choices)}
  <p id="backupPaths" class="note" role="status"></p>${backupScope()}
  ${S.status.installed&&!S.bridge?'<label class="agree"><input type="checkbox" name="installed" value="yes">이 PC의 금강 설정과 같은 장부임을 확인했습니다. 장부 코드를 연결합니다.</label>':''}
  <label class="agree"><input type="checkbox" name="allow" required>위치와 출처를 확인했습니다. ${S.bridge?'앞서 연결한 장부와 같은 곳에서 받은 백업입니다.':'이 사찰의 금강 백업을 선택했습니다.'} 내용을 먼저 확인합니다.</label>
  <div class="actions">${other}${files.length>1?'<button type="button" class="btn soft" id="compareList">백업끼리 대조</button>':''}${btn('다른 폴더 찾기','externalFolder','search','subtle')}${btn('SQL 백업 열기','bridgeFile','upload','subtle')}</div>`,'미리 보기',
  (d,form)=>{
   if(!d.has('allow'))throw Error('선택한 백업의 위치와 출처를 확인하세요.');
   return readBridge('pick',{id:d.get('candidate'),scope:chosenScope(d),fromFolder,configured,confirm:true,installed:d.has('installed')},form)
  },'');
 bindBackupPaths(()=>[files[$('#field-candidate').selectedIndex]],fromFolder,configured);
 $('#field-candidate').onchange=()=>{for(const box of $$('#utility [type=checkbox]'))box.checked=false};
 if($('#compareList'))$('#compareList').onclick=()=>chooseCopies(files,fromFolder,configured)
};

// This inventory describes only the supported tables. Column counts are
// structural information and never include values or unknown field names.
function sourceInventory(c){
 if(!c||!Array.isArray(c.tables))return '';
 const list=c.tables;
 const count=state=>list.filter(t=>t.state===state).length;
 const status={read:'읽음',empty:'해당 행 없음',excluded:'범위 제외',unseen:'확인 안 됨'};
 const detail=t=>t.state==='excluded'?'이번 범위 밖':t.state==='unseen'?'표가 없거나 읽지 못함':[
    t.mixed?'행별 항목 다름':'',t.missing.length?'확인할 열 '+t.missing.join(', '):'',
    t.otherColumns?'대상 밖 '+fmt(t.otherColumns)+'열':''
   ].filter(Boolean).join(' · ')||'—';
 return `<details class="sourceCoverage"><summary>자료 범위 점검　읽음 ${count('read')}개 표 · 확인 안 됨 ${count('unseen')}개 · 범위 제외 ${count('excluded')}개</summary>
 <p>해주가 지원하는 ${list.length}개 표의 선택 범위입니다. 신도와 가구처럼 합쳐서 사용하는 표가 있어 원본 행 수와 해주 기록 수가 다를 수 있습니다.</p>
 <p class="note ${c.issues?'warn':''}">이름·번호 누락으로 제외 ${fmt(c.unmapped)}건 · 관계 확인 ${fmt(c.uncertain)}건 · 생일 확인 ${fmt(c.partialDates)}건. 다른 표의 입력 구문 ${fmt(c.otherStatements)}개는 가져오지 않았습니다.</p>
 <div class="scroll"><table><thead><tr><th>업무</th><th>금강 표</th><th>상태</th><th>원본 행</th><th>사용 열</th><th>확인할 내용</th></tr></thead>
 <tbody>${list.map(t=>`<tr>${cell(sourceNames[t.table]||t.table)}${cell(t.table)}${cell(status[t.state]||'확인 필요')}${cell(t.state==='read'||t.state==='empty'?fmt(t.rows):'—')}${cell(t.columns.length?fmt(t.columns.length):'—')}${cell(detail(t))}</tr>`).join('')}</tbody></table></div>
 <p class="hint">사용 열은 확인한 업무용 열의 개수입니다. 표 이름, 권한, 백업 범위를 원본 관리자와 대조하세요. 이 표만으로 모든 자료의 변환을 보장하지 않습니다.</p>
 </details>`
}
