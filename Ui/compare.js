'use strict';
// File references live only as long as the dialog. Read one at a time and
// discard the full projection on the primary between comparisons.
actions.compareBackups=()=>chooseCopies();
function chooseCopies(found=null,fromFolder=false,configured=false){
 const picker=found?`<div class="compareNames">${found.map((f,i)=>`<label class="agree"><input type="checkbox" name="candidate" value="${i}"><span>${esc(f.location)} <small>${esc(f.at)} · ${fmt(Math.ceil(f.bytes/1024))} KB</small></span></label>`).join('')}</div>`:
  '<label class="field"><span>금강 백업 사본 2 ~ 6개 · 파일마다 최대 512 MB</span><input type="file" required multiple accept=".sql,.gz,.zip" name="copies"></label>';
 formLayer('백업끼리 대조',`<p class="note">수정 시각은 파일을 복사한 시각일 수 있습니다. SQL에 적힌 완료 시각과 마지막 거래일을 살펴보세요. 파일을 하나씩 읽고 대조하며 장부에는 넣지 않습니다.</p>
  ${picker}${found?'<p id="backupPaths" class="note" role="status"></p>':''}
  <p class="hint">${found?'같은 폴더 목록에서 2 ~ 6개를 고르세요.':'같은 폴더에서 Ctrl을 누른 채로 파일을 여러 개 선택하세요. SQL, SQL.GZ 또는 SQL 한 개가 든 ZIP을 사용합니다.'}</p>
  ${backupScope()}
  <label class="agree"><input type="checkbox" required name="allow">출처를 확인하고 대조할 권한이 있는 금강 백업만 골랐습니다.</label>
  <p class="hint" role="status" id="comparingCopies"></p>`,'내용 대조',async (data,form)=>{
   const chosen=found?data.getAll('candidate').map(i=>found[Number(i)]):data.getAll('copies');
   if(chosen.length<2||chosen.length>6)throw Error('같이 확인할 백업을 2 ~ 6개 선택하세요.');
   if(!data.has('allow'))throw Error('대조할 백업의 위치와 출처를 확인하세요.');
   const scope=chosenScope(data),label=$('#field-scope').selectedOptions[0].textContent;
   const choices=chosen.map((file,i)=>({file,fromFolder,configured,index:i+1,scope,
    name:found?file.reviewedLocation.source+' · '+file.reviewedLocation.path:file.name,
    when:found?file.at:new Date(file.lastModified+9*3600000).toISOString().slice(0,19).replace('T',' ')}));
   const progress=$('#comparingCopies');
   for(const box of form.querySelectorAll('input,select'))box.disabled=true;
   for(const a of choices){
    if(!form.isConnected)return;
    progress.textContent='대조 중　'+a.index+' / '+choices.length+'　'+a.name;
    try{a.result=await api('bridge/compare-'+(found?'pick':'file'),comparisonBody(a))}
    catch(error){a.error=error.message}
   }
   if(form.isConnected)comparedCopies(choices,scope.startsWith('year-')?label+' · '+scope.slice(-4)+'년':label)
  },'');
 if(found)bindBackupPaths(()=>$$('#utility [name=candidate]:checked').map(box=>found[Number(box.value)]),fromFolder,configured);
 $('#utility').addEventListener('change',e=>{if(e.target.name!=='allow')$('#utility [name=allow]').checked=false})
}
function comparisonBody(a,use=false,installed=false){
 const compared=use?a.result.proof:undefined;
 if(a.file.id)return {id:a.file.id,fromFolder:a.fromFolder,configured:a.configured,scope:a.scope,confirm:true,compared,installed};
 const form=new FormData();
 form.set('file',a.file);form.set('scope',a.scope);
 if(installed)form.set('installed','yes');
 if(use)form.set('compared',compared);else form.set('compare','yes');
 return form
}
function comparedCopies(choices,scopeLabel){
 const byBook=new Map(),byFile=new Map();
 const day=a=>a.result?.dumpedAt||'';
 for(const a of choices){
  const r=a.result;if(!r)continue;
  if(r.databaseGroup&&!byBook.has(r.databaseGroup))byBook.set(r.databaseGroup,String.fromCharCode(65+byBook.size));
  if(!byFile.has(r.proof))byFile.set(r.proof,[]);
  byFile.get(r.proof).push(a.index)
 }
 const limited=choices[0].scope!=='all',peopleOnly=choices[0].scope==='people';
 const withLedger=!['people','desk'].includes(choices[0].scope);
 const card=a=>{
  const r=a.result;
  const title=`<h3>${a.index}. ${esc(a.name)}</h3><p class="hint">파일 수정　${esc(a.when)} (한국 시간)</p>`;
  if(!r)return `<article class="copyCard rejected">${title}<p class="note warn">${esc(a.error||'파일을 읽을 수 없습니다.')}</p></article>`;
  const group=byBook.get(r.databaseGroup),same=byFile.get(r.proof).filter(n=>n!==a.index);
  const warning=[r.different?'현재 해주에 연결된 금강 장부와 이름이 다름':'',r.incomplete?'완료 표시 없음':'',
   !r.people?'신도 없음':'',r.review?'원본 대조 필요 '+fmt(r.review)+'건':'',r.reviewHeads?'대주 확인 필요':'',
   r.issues?'자료 범위 확인 필요':'',r.lastEntry>S.today?'미래 거래일 확인':''].filter(Boolean);
  const messages=[group?'장부 이름 '+group:'장부 이름 미확인',same.length?'파일 '+same.join(', ')+'번과 같은 사본':'',r.format].filter(Boolean);
  return `<article class="copyCard" data-copy="${a.index}">${title}
   <p class="hint">${esc(messages.join(' · '))}</p>
   <dl><dt>SQL 완료 시각</dt><dd>${esc(r.dumpedAt||'표시 없음')}</dd>
   <dt>확인한 마지막 거래일</dt><dd>${withLedger?esc(r.lastEntry||'확인 안 됨'):'범위 밖'}</dd>
   <dt>신도 · 가구</dt><dd>${fmt(r.people)}명 · ${fmt(r.families)}가구</dd>
   <dt>이전 행사 · 회계</dt><dd>${peopleOnly?'범위 밖':fmt(r.events)+'건'} · ${withLedger?fmt(r.ledger)+'건':'범위 밖'}</dd></dl>
   ${warning.length?'<p class="note warn">'+esc(warning.join(' · '))+'</p>':''}
   ${r.different?'':`<label class="agree"><input type="radio" required name="chosen" value="${a.index}">이 사본을 미리 보기</label>`}</article>`
 };
 const sorted=choices.slice().sort((a,b)=>day(b).localeCompare(day(a)));
 const canChoose=choices.some(a=>a.result&&!a.result.different);
 const html=`<p class="note">SQL 완료 시각 순 · ${esc(scopeLabel)}${limited?' (일부 자료만 대조)':''}<br>
  완료 시각과 마지막 거래일, 가구 수를 원본과 대조하세요. 파일이 최신이어도 일부만 저장되었을 수 있습니다. 거래일은 금액 대조가 필요한 내역과 삭제 내역을 제외한 날짜입니다.</p>
  <p class="hint">A, B 등 같은 글자는 장부 이름이 같다는 뜻입니다. 같은 서버나 같은 사찰인지는 따로 확인하세요.</p>
  ${byBook.size>1?'<p class="note warn">장부 이름이 서로 다릅니다. 사찰과 장부를 확인하고 다른 곳의 자료를 섞지 마세요.</p>':''}
  <div id="compareResults" class="compareResults">${sorted.map(card).join('')}</div>`;
 if(!canChoose)return showLayer('백업 대조 결과',html,btn('닫기','close')+btn('다시 대조','compareBackups','refresh','primary'),'broad');
 formLayer('백업 대조 결과',html+
  (S.status.installed&&!S.bridge?'<label class="agree"><input type="checkbox" name="installed">이 PC의 금강 설정과 같은 장부임을 확인했습니다. 장부 코드를 연결합니다.</label>':'')+
  '<label class="agree"><input type="checkbox" name="verified" required>선택한 사본은 이 장부와 같은 사찰의 자료입니다. 내용을 먼저 확인합니다.</label>',
  '선택한 사본 미리 보기',async (data,form)=>{
   const a=choices[Number(data.get('chosen'))-1];
   if(!a?.result||a.result.different)throw Error('미리 볼 사본을 선택하세요.');
   await readBridge(a.file.id?'pick':'file',comparisonBody(a,true,data.has('installed')),form)
  },'broad');
 $('#utility').addEventListener('change',e=>{if(e.target.name==='chosen')for(const box of $$('#utility [type=checkbox]'))box.checked=false})
}
