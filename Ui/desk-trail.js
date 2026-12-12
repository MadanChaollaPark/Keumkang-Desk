'use strict';
// Only one-way confirmation tags go to the primary, and only on explicit
// comparison. Keep old station times and numbers on the workstation.
const shortBookLabel=id=>id? (id.slice(0,4)+'-'+id.slice(4,8)).toUpperCase():'';
actions.trail=()=>{
 const book=S.instance;
 formLayer('이 창구 저장 대조',`<p class="note">주 PC를 교체했거나 이전 백업을 복원했다면 창구마다 확인하세요. 이 PC가 저장을 확인한 내역을 현재 장부와 비교합니다.</p>
 <div class="formgrid">${field('이 창구에서 요청한 날짜','trailDay',S.today,'date',{required:true})}
 <div class="field"><span>현재 해주 장부</span><b>${esc(shortBookLabel(book))}</b></div></div>
 <p class="hint">이 PC에 남은 최근 5,000건 중 해당 날짜의 간편 창구와 일반 신규 접수·수입·지출을 확인합니다. 행사 일괄 등록, 정기 수납, 변경 작업 등은 별도로 원장과 대조하세요. 접수일과 요청한 날짜가 다를 수 있습니다.</p>
 <p class="hint">대조할 때 현재 주 PC에 확인용 지문만 보냅니다. 이 PC에 남긴 확인 정보는 해주 백업에 포함되지 않습니다.</p>
 <div id="trailReport" aria-live="polite"></div>`,'저장 대조',async(data,form)=>{
  const output=$('#trailReport'),day=data.get('trailDay');
  output.replaceChildren();form.querySelector('.alert').hidden=true;
  if(!day||!form.isConnected)return;
  const local=await api('desk-receipts',{day});
  if(!form.isConnected||form.elements.trailDay.value!==day)return;
  let version,results=[];
  for(let at=0;at<local.entries.length;at+=250){
   output.textContent=`${fmt(at)} / ${fmt(local.entries.length)}건 대조 중`;
   const tags=local.entries.slice(at,at+250).map(e=>e.tag);
   const batch=await api('check-receipts',{tags});
   if(!form.isConnected||form.elements.trailDay.value!==day)return;
   if(batch.instance!==book||version!=null&&version!==batch.version||batch.results.length!==tags.length){
    output.replaceChildren();throw Error('대조 중 장부가 바뀌었습니다. 다시 대조해 주세요.')
   }
   version=batch.version;results.push(...batch.results)
  }
  await sync();
  if(!form.isConnected||form.elements.trailDay.value!==day)return;
  if(S.instance!==book){output.replaceChildren();throw Error('장부가 바뀌었습니다. 대조표를 다시 여세요.')}
  renderTrail(output,local,results,version)
 },'largeModal');
 $('#field-trailDay').oninput=()=>{$('#trailReport').replaceChildren()}
};
function renderTrail(output,local,proofs,version){
 let pending=local.pending?`<p class="note warn">미확인 요청이 따로 있습니다. ${btn('마지막 저장 확인','lastCounter','search')}</p>`:'';
 if(local.limited)pending+='<p class="note warn">이 창구에 남은 5,000건만 확인합니다. 가장 이른 날짜는 일부일 수 있습니다.</p>';
 if(!local.entries.length){
  output.innerHTML=pending+empty('이 날짜에 남은 저장 확인 정보가 없습니다.','book','거래가 없었다는 뜻은 아닙니다. 원장을 확인하세요.');return
 }
 const numbers=new Set([...rows('ledger'),...rows('request')].map(x=>x.code));
 let missing=0,cancelled=0,confirmed=0;
 const items=local.entries.map((note,i)=>{
  const p=proofs[i];
  const different=p.found&&note.code&&note.code!==p.code;
  const absent=!p.found||different;
  const result=absent?different?'번호 불일치':note.code&&numbers.has(note.code)?'같은 번호 · 확인 필요':'확인 안 됨':p.cancelled?'취소 있음':'일치';
  if(absent)missing++;else if(p.cancelled)cancelled++;else confirmed++;
  return {priority:absent?0:p.cancelled?1:2,fields:[note.at.slice(11),note.book,note.code||'—',result,
   absent?'—':p.paymentCode&&p.paymentCode!==p.code?p.code+' / '+p.paymentCode:p.code,
   absent?'—':p.spent!=null?'지출 '+won(p.spent):won(p.received)]}
 }).sort((a,b)=>a.priority-b.priority);
 const head=['창구 시각','원래 장부','기존 번호','대조 결과','현재 장부 번호','저장 당시 금액'];
 const total=`확인 정보 ${fmt(items.length)}건　·　일치 ${fmt(confirmed)}건　·　취소 있음 ${fmt(cancelled)}건　·　확인 필요 ${fmt(missing)}건`;
 const caution=missing?'같은 번호가 다른 거래에 쓰였거나 백업에 확인 정보가 없을 수 있습니다. 미확인 건은 다시 입력하지 말고 원래 장부와 실제 받은 금액, 출력물부터 대조하세요.':
  '저장 당시의 결과입니다. 취소와 수정 내역은 주 PC에서 확인하세요. 모든 거래를 포함하는 결산 자료는 아닙니다.';
 const place=`${local.day}　·　${S.status.operatorName||'주 PC'}　·　현재 장부 ${shortBookLabel(S.instance)}　·　변경 번호 ${version}`;
 const lines=items.map(x=>x.fields);
 output.innerHTML=pending+`<div class="note ${missing?'warn':''}" id="trailTotals"><strong>${esc(total)}</strong><p>${esc(caution)}</p></div>
  <div class="actions"><button type="button" id="trailPrint" class="btn">${ico('print')}대조표 인쇄</button></div>
  <div id="trailRows" class="scroll"></div><div id="trailPages" class="actions"></div>`;
 const display=page=>{
  const start=page*100,count=Math.ceil(items.length/100);
  $('#trailRows').innerHTML=gridPrint(head,lines.slice(start,start+100));
  const steps=$('#trailPages');
  steps.innerHTML=count<=1?'':`<button type="button" data-step="-1" class="btn" ${page?'':'disabled'}>이전</button> ${page+1} / ${count} <button type="button" data-step="1" class="btn" ${page<count-1?'':'disabled'}>다음</button>`;
  steps.onclick=e=>{if(e.target.dataset.step)display(page+Number(e.target.dataset.step))};
  $('#trailPrint').textContent=items.length>100?'현재 쪽 인쇄':'대조표 인쇄';
  $('#trailPrint').onclick=()=>paper('이 창구 저장 대조',`<p>${esc(place)}　·　${page+1} / ${count}쪽</p><p>${esc(total)}</p><p>${esc(caution)}</p>`+gridPrint(head,lines.slice(start,start+100))+'<p>실제 수납 대조일 ______________　확인자 ____________________</p>','listprint')
 };
 display(0);
 output.scrollIntoView({block:'nearest'})
}
