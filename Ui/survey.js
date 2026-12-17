'use strict';
// The reports stay in the selected tab. They do not carry an address, a secret,
// a business record or authorization to join a book. Never upload their contents.
const surveySeat=n=>String(n).padStart(2,'0');
const surveyLabel=info=>info.source==='network'?info.code:info.source==='local'?'이 PC 안의 서버':info.source==='uncertain'?'설정 재확인':'설정 없음';
const surveyTime=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value)&&checkSurveyDate(value.slice(0,10));
function checkSurveyDate(day){
 const date=new Date(day+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day
}
function surveyValid(report){
 const shape=(object,keys)=>object&&typeof object==='object'&&!Array.isArray(object)&&Object.keys(object).every(k=>keys.includes(k));
 if(!shape(report,['version','desk','data'])||![1,2].includes(report.version)||!Number.isInteger(report.desk)||report.desk<1||report.desk>20)return false;
 const data=report.data;
 const keys=['source','code','seen','copies','latest'];
 if(report.version===2)keys.push('windows','app','release','externalBackup');
 if(!shape(data,keys)||!surveyTime(data.seen)||!Number.isInteger(data.copies)||data.copies<0||data.copies>30)return false;
 if(report.version===2&&(!['x64','x86','arm64'].includes(data.windows)||!['x64','x86'].includes(data.app)||
    data.windows==='x86'&&data.app!=='x86'||typeof data.release!=='string'||!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(data.release)))return false;
 if(data.externalBackup!==undefined&&(typeof data.externalBackup!=='boolean'||!['local','network'].includes(data.source)))return false;
 if(data.copies?!surveyTime(data.latest):data.latest!==undefined)return false;
 if(data.source==='network')return typeof data.code==='string'&&/^[A-F0-9]{4}(-[A-F0-9]{4}){2}$/.test(data.code);
 return ['local','uncertain','none'].includes(data.source)&&data.code===undefined
}
function listSurvey(reports){
 const known=new Map(),codes=new Map();
 for(const {desk,data} of [...reports].sort((a,b)=>a.desk-b.desk)){
  if(known.has(desk))throw Error(surveySeat(desk)+'번 점검표가 두 개입니다. 최신 파일 하나만 선택하세요.');
  known.set(desk,data);
  if(data.source!=='network')continue;
  if(!codes.has(data.code))codes.set(data.code,[]);
  codes.get(data.code).push(desk)
 }
 const labels=new Map(),groups=[];
 for(const [code,seats] of codes){
  const label=String.fromCharCode(65+groups.length);
  labels.set(code,label);
  groups.push({label,code,seats})
 }
 const lines=Array.from({length:20},(_,i)=>{
  const id=surveySeat(i+1),data=known.get(i+1);
  if(!data)return [id,'','미점검','','','','□'];
  return [id,labels.get(data.code)||'별도 대조',surveyLabel(data),data.latest?.slice(0,16)||'발견 안 됨',data.seen.slice(0,16),data.windows||'미확인','□']
 });
 const review=reports.filter(x=>x.data.source!=='network').length;
 const notices=[];
 const mention=(ok,tip)=>{
  const seats=Array.from(known).filter(([,d])=>ok(d)).map(([id])=>surveySeat(id));
  if(seats.length)notices.push(seats.join(' · ')+'번 PC　'+tip)
 };
 mention(d=>d.windows==='x86','32비트 Windows입니다. 해주 x86이 필요합니다. x64 주 PC에서 만든 창구 폴더라면 해당 폴더의 Haeju.exe만 같은 버전의 x86 파일로 바꾸고 초대 파일은 그대로 두세요.');
 mention(d=>!d.windows,'예전 점검표입니다. Windows 종류를 확인하거나 새 점검표를 만드세요.');
 mention(d=>d.windows==='arm64','ARM64입니다. 이 환경에서는 실제 창구를 열기 전 연습으로 작동을 확인하세요.');
 mention(d=>d.release&&d.release!==S.status.release,'주 PC와 점검 때의 해주 버전이 다릅니다. 모든 창구를 주 PC와 같은 버전으로 맞추세요.');
 const likely=Array.from(known).filter(([,d])=>d.externalBackup===true).map(([n])=>surveySeat(n));
 const exports=likely.length?'외부백업 후보 PC　'+likely.join(' · '):'외부백업 후보 미확인';
 return {groups,lines,notices,exports,summary:`점검 ${reports.length} / 20대　·　서버 설정 ${codes.size}종　·　별도 대조 ${review}대`}
}
const surveyColumns=['PC','묶음','금강 장부 코드','최근 백업 후보','점검 시각','Windows','대조'];
const surveyNote='같은 코드는 서버 주소와 장부 이름 등 설정이 같다는 뜻입니다. 같은 장부인지는 최근 거래일과 아는 가구, 금액을 직접 대조하세요. 백업 후보는 파일 수정 시각만 확인했습니다.';
actions.survey=async()=>{
 if(S.status.demo)return;
 const info=await api('survey',{});
 if(!surveyValid({version:2,desk:1,data:info}))throw Error('이 PC의 점검 결과를 확인할 수 없습니다.');
 const numbers=Array.from({length:20},(_,i)=>[surveySeat(i+1),surveySeat(i+1)+'번 PC']);
 const review=info.source==='network'?'':'<p class="note warn">이 PC는 다른 PC와 자동으로 묶지 않습니다. 금강에서 사용한 장부를 따로 확인하세요.</p>';
 showLayer('여러 PC 대조',`<p class="note">주 PC에 연결하기 <b>전</b>에 사용합니다. 금강 서버에 접속하지 않으며 장부에 기록하지 않습니다.</p>
 <section class="surveyBlock">
 <h3>1　각 PC에서 점검표를 저장하세요</h3>
 <p>이 PC　<b>${esc(surveyLabel(info))}</b>　·　${info.latest?'최근 백업 후보 '+esc(info.latest):'기본 폴더에서 백업 후보를 찾지 못했습니다.'}</p>${review}
 <p class="hint">${info.externalBackup===true?'<b>외부백업 후보 PC</b>　':''}Windows ${esc(info.windows)} · 해주 ${esc(info.release)} ${esc(info.app)}</p>
 <div class="surveySave">${select('점검할 PC 번호','surveyDesk','',[['','번호 선택'],...numbers])}
 <button type="button" id="surveySave" class="btn soft">${ico('download')}이 PC 점검표 저장</button></div>
 <p class="hint">PC 번호, 설정 구분과 코드, 점검 시각, Windows 종류, 해주 버전과 종류, 외부백업 설정 여부, 백업 후보 수와 최근 수정 시각만 저장합니다. 파일에 사찰 이름, 서버 주소, 비밀번호와 신도 정보는 없습니다.</p>
 </section><section class="surveyBlock">
 <h3>2　주 PC에서 점검표를 함께 여세요</h3>
 <p>번호가 서로 다른 점검표를 최대 20개까지 한 번에 고르세요. 파일은 이 화면에서만 읽습니다.</p>
 <label class="field wide"><span>해주 점검표 모음 (.hcheck)</span><input id="surveyInput" type="file" multiple accept=".hcheck"></label>
 <div id="surveyReview" aria-live="polite"></div>
 </section>`,btn('닫기','close')+'<button type="button" class="btn primary" id="surveyPrint" disabled>'+ico('print')+'대조표 인쇄</button>','broad');
 const field=$('#field-surveyDesk'),choose=$('#surveyInput'),reviewBox=$('#surveyReview'),print=$('#surveyPrint');
 const alert=$('#layer .alert');
 $('#surveySave').onclick=()=>{
  if(!field.value){field.focus();toast('이 컴퓨터의 번호를 먼저 선택하세요.',true);return}
  const report={version:2,desk:Number(field.value),data:info};
  if(!surveyValid(report)){toast('PC 번호를 확인하세요.',true);return}
  textFile(JSON.stringify(report),'Haeju-'+surveySeat(report.desk)+'.hcheck','application/json');
  toast('다운로드에서 점검표를 확인하고 주 PC에 모아 주세요.')
 };
 let report=null;
 const notice=`<p class="note warn">${esc(surveyNote)}</p>`;
 choose.onchange=async()=>{
  const files=[...choose.files];
  report=null;reviewBox.replaceChildren();print.disabled=true;alert.hidden=true;
  if(!files.length)return;
  choose.disabled=true;
  try{
   if(files.length>20)throw Error('한 번에 최대 20대까지 확인합니다.');
   const reports=[];
   for(const f of files){
    let data;
    if(/\.hcheck$/i.test(f.name)&&f.size>0&&f.size<=1024){
     try{data=JSON.parse(await f.text())}catch{}
    }
    if(!surveyValid(data))throw Error('올바른 해주 점검표(.hcheck)만 선택하세요. 다른 파일이나 손상된 점검표가 섞여 있습니다.');
    reports.push(data)
   }
   report=listSurvey(reports);
   reviewBox.innerHTML=`<h3>${esc(report.summary)}</h3>
    <p class="note surveyExport"><b>${esc(report.exports)}</b><br>묶음별로 후보 PC의 금강 자료백업 → 외부백업을 확인하세요. 설정에 따른 후보입니다. 후보가 없으면 기존 주 PC에서 확인하세요.</p>
    <div class="surveyGroups">${report.groups.map(g=>`<div><b>묶음 ${g.label}</b>　${esc(g.seats.map(surveySeat).join(' · '))}번 PC</div>`).join('')}</div>
    ${report.notices.map(t=>`<p class="note warn surveyArch">${esc(t)}</p>`).join('')}
    ${notice}<div class="scroll">${gridPrint(surveyColumns,report.lines)}</div>`;
   print.disabled=false;reviewBox.scrollIntoView({block:'start'})
  }catch(e){alert.innerText=e.message;alert.hidden=false;alert.scrollIntoView({block:'nearest'})}
  finally{choose.disabled=false;choose.value=''}
 };
 print.onclick=()=>{
  if(report)paper('금강 장부 대조표',`<p>${esc(report.summary)}<br>${esc(report.exports)}　·　금강에서 메뉴 확인</p>${gridPrint(surveyColumns,report.lines)}<p>${esc(surveyNote)} Windows x86은 32비트 창구용 해주를 사용하세요.</p>`,'listprint surveyPaper')
 }
};
