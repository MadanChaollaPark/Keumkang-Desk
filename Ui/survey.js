'use strict';
// The reports stay in the selected tab. They do not carry an address, a secret,
// a business record or authorization to join a book. Never upload their contents.
const surveySeat=n=>String(n).padStart(2,'0');
const surveyLabel=info=>info.source==='network'?info.code:info.source==='local'?'이 PC 안의 서버':info.source==='uncertain'?'설정 재확인':'설정 없음';
const surveyTime=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value);
function surveyValid(report){
 const shape=(object,keys)=>object&&typeof object==='object'&&!Array.isArray(object)&&Object.keys(object).every(k=>keys.includes(k));
 if(!shape(report,['version','desk','data'])||report.version!==1||!Number.isInteger(report.desk)||report.desk<1||report.desk>20)return false;
 const data=report.data;
 if(!shape(data,['source','code','seen','copies','latest'])||!surveyTime(data.seen)||!Number.isInteger(data.copies)||data.copies<0||data.copies>30)return false;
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
  if(!data)return [id,'','미점검','','','□'];
  return [id,labels.get(data.code)||'별도 대조',surveyLabel(data),data.latest?.slice(0,16)||'발견 안 됨',data.seen.slice(0,16),'□']
 });
 const review=reports.filter(x=>x.data.source!=='network').length;
 return {groups,lines,summary:`점검 ${reports.length} / 20대　·　서버 설정 ${codes.size}종　·　별도 대조 ${review}대`}
}
const surveyColumns=['PC','묶음','금강 장부 코드','최근 백업 후보','점검 시각','대조'];
const surveyNote='같은 코드는 서버 주소와 장부 이름 등 설정이 같다는 뜻입니다. 같은 장부인지는 최근 거래일과 아는 가구, 금액을 직접 대조하세요. 백업 후보는 파일 수정 시각만 확인했습니다.';
actions.survey=async()=>{
 if(S.status.demo)return;
 const info=await api('survey',{});
 if(!surveyValid({version:1,desk:1,data:info}))throw Error('이 PC의 점검 결과를 확인할 수 없습니다.');
 const numbers=Array.from({length:20},(_,i)=>[surveySeat(i+1),surveySeat(i+1)+'번 PC']);
 const review=info.source==='network'?'':'<p class="note warn">이 PC는 다른 PC와 자동으로 묶지 않습니다. 금강에서 사용한 장부를 따로 확인하세요.</p>';
 showLayer('여러 PC 대조',`<p class="note">주 PC에 연결하기 <b>전</b>에 사용합니다. 금강 서버에 접속하지 않으며 장부에 기록하지 않습니다.</p>
 <section class="surveyBlock">
 <h3>1　각 PC에서 점검표를 저장하세요</h3>
 <p>이 PC　<b>${esc(surveyLabel(info))}</b>　·　${info.latest?'최근 백업 후보 '+esc(info.latest):'지정 폴더에서 백업 후보를 찾지 못했습니다.'}</p>${review}
 <div class="surveySave">${select('점검할 PC 번호','surveyDesk','',[['','번호 선택'],...numbers])}
 <button type="button" id="surveySave" class="btn soft">${ico('download')}이 PC 점검표 저장</button></div>
 <p class="hint">PC 번호, 설정 구분과 코드, 점검 시각, 백업 후보 수와 최근 수정 시각만 저장합니다. 파일에 사찰 이름, 서버 주소, 비밀번호와 신도 정보는 없습니다.</p>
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
  const report={version:1,desk:Number(field.value),data:info};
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
    <div class="surveyGroups">${report.groups.map(g=>`<div><b>묶음 ${g.label}</b>　${esc(g.seats.map(surveySeat).join(' · '))}번 PC</div>`).join('')}</div>
    ${notice}<div class="scroll">${gridPrint(surveyColumns,report.lines)}</div>`;
   print.disabled=false;reviewBox.scrollIntoView({block:'start'})
  }catch(e){alert.innerText=e.message;alert.hidden=false;alert.scrollIntoView({block:'nearest'})}
  finally{choose.disabled=false;choose.value=''}
 };
 print.onclick=()=>{
  if(report)paper('금강 장부 대조표',`<p>${esc(report.summary)}</p>${gridPrint(surveyColumns,report.lines)}<p>${esc(surveyNote)}</p>`,'listprint surveyPaper')
 }
};
