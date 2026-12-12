'use strict';
// This is a worksheet. No cash counts are sent back to the application or kept between uses.
const cashDelta=t=>BigInt(t.cashIn)-BigInt(t.cashOut);
function countWon(input){
 const s=input.trim();
 if(!s)return null;
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s)||s.replaceAll(',','').length>19)return false;
 return BigInt(s.replaceAll(',',''))
}
function handoverNumbers(desk,values){
 const cash=cashDelta(desk.totals),opening=countWon(values.opening),actual=countWon(values.actual);
 const bad=actual===false||opening===false,need=desk.totals.cashIn!=='0'||desk.totals.cashOut!=='0'||values.actual.trim()!==''||opening>0n;
 const delta=bad||opening===null||actual===null?null:actual-opening-cash;
 const status=bad?'숫자 확인':delta===null?(need?'미확인':'현금 없음'):delta===0n?'일치':(delta>0n?'+':'')+exactWon(delta);
 return {cash,opening,actual,bad,need,delta,status};
}
function cashDetails(data,values){
 const rows=data.desks.map(d=>({...d,...handoverNumbers(d,values.get(d.name))}));
 const different=rows.filter(r=>r.delta!=null&&r.delta!==0n).length;
 const unchecked=rows.filter(r=>r.bad||r.need&&r.delta==null).length,done=rows.filter(r=>r.delta===0n).length;
 const summary=`현금 증감 ${exactWon(cashDelta(data.totals))}　·　일치 ${done}곳　·　차이 ${different}곳　·　미확인 ${unchecked}곳`;
 const pending=rows.filter(r=>r.pending),inactive=data.day===data.today?rows.filter(r=>!r.paper&&!r.recent):[];
 const uncertain=rows.reduce((sum,r)=>sum+r.other,0);
 const notes=[];
 if(rows.some(r=>r.paper))notes.push('종이 접수는 종이에 적힌 창구 번호로 따로 모았습니다. PC 접수와 현금이 겹치지 않게 나눠 세세요.');
 if(pending.length)notes.push(`저장 결과 확인 필요　${pending.map(d=>d.name).join(', ')}. 해당 창구에서 먼저 확인하세요.`);
 if(inactive.length)notes.push(`최근 연결을 확인하지 못한 창구 ${inactive.length}곳이 있습니다. 종이 접수와 저장 여부를 직접 확인하세요.`);
 if(uncertain)notes.push(`기타 또는 결제 수단 미지정 ${fmt(uncertain)}건은 현금에 넣지 않았습니다. 거래 원장과 대조하세요.`);
 return {rows,different,unchecked,done,summary,notes}
}
const cashFootnote='거래일 기준 해주 장부입니다. 금강 이전 회계와 취소 건은 제외합니다. 창구 이름을 다시 사용했다면 같은 이름의 거래가 합쳐집니다.';
function cashPrint(data,details){
 const lines=details.rows.map(r=>[r.name+(r.pending?' (저장 확인)':''),fmt(r.totals.count),precise(r.totals.cashIn),precise(r.totals.cashOut),r.opening==null?'':precise(r.opening),r.actual==null?'':precise(r.actual),r.status,'']);
 paper('창구별 현금 대조표',`<h3>${esc(data.day)}　·　${esc(bookNumber())}</h3>
 <p>${esc(data.at)} 기준　·　취소 ${fmt(data.voids)}건 제외　·　단위 원</p>
 <p><b>${esc(details.summary)}</b></p>${details.notes.map(x=>`<p>${esc(x)}</p>`).join('')}
 ${gridPrint(['창구','전체 건','현금 수입','현금 지출','준비금','실제 현금','차이','확인'],lines)}
 <p>차이 = 실제 현금 − 준비금 − 현금 수입 + 현금 지출　·　중간에 인계한 현금도 실제 현금에 포함하세요.</p>
 <p>${cashFootnote}　현금 대조용이며 마감이나 입금 처리를 하지 않습니다.</p>
 <p>검토 __________________　　 인계 __________________　　 인수 __________________</p>`,'cashReport')
}
actions.handover=()=>{
 if(!S.status.admin||isPriorBook())return;
 const bookId=S.instance,day=book.period==='day'&&book.anchor&&book.anchor<=S.today?book.anchor:S.today;
 showLayer('창구별 현금 대조',`<div id="cashDesk">
 <div class="cashBar">${field('대조할 거래일','cashDay',day,'date',{required:true,attr:`max="${S.today}"`})}
 <button type="button" class="btn" id="cashRead">장부 다시 확인</button></div>
 <p class="hint">직원에게 잠시 입력을 멈춰 달라고 하세요. 준비금은 시작할 때 가진 현금입니다. 실제 현금에는 중간에 인계한 돈도 포함하세요. 준비금이 없으면 0을 적으세요.</p>
 <div id="cashNotice" role="alert" hidden class="note warn"></div>
 <div id="cashContent" aria-live="polite"></div>
 <p class="hint">${cashFootnote} 여기 적은 금액은 이 창을 닫으면 사라집니다. 거래와 마감 상태는 바뀌지 않습니다.</p></div>`,
 btn('닫기','close')+'<button id="cashPrint" type="button" class="btn primary" disabled>다시 확인 후 인쇄</button>','broad');
 const el=$('#cashDesk'),when=$('#field-cashDay'),box=$('#cashContent'),notice=$('#cashNotice'),readButton=$('#cashRead'),printButton=$('#cashPrint');
 const values=new Map();let data=null,busy=false,invalid=false;
 const warn=(s,bad=false)=>{notice.innerText=s;notice.hidden=!s;invalid=bad};
 function compute(){
  const result=cashDetails(data,values);
  $('#cashSummary').innerText=result.summary;
  result.rows.forEach((row,i)=>{
   const out=$('#cashDiff'+i);out.innerText=row.status;
   out.className=row.bad||row.delta!=null&&row.delta!==0n?'unpaid':row.delta===0n?'gain':'';
  });
  return result
 }
 function drawCash(){
  for(const d of data.desks)if(!values.has(d.name))values.set(d.name,{opening:'0',actual:''});
  const details=cashDetails(data,values);
  const input=(d,i,key,label)=>`<label><span>${label}</span><input aria-label="${esc(d.name+' '+label)}" inputmode="numeric" maxlength="25" autocomplete="off" data-amount="${key}" data-index="${i}" value="${esc(values.get(d.name)[key])}" placeholder="원"></label>`;
  box.innerHTML=`<p class="hint">${esc(data.at)} 기준 · ${esc(bookNumber())} · 거래 ${fmt(data.totals.count)}건 · 취소 ${fmt(data.voids)}건 제외${data.closedThrough>=data.day?' · 마감한 기간':''}</p>
   ${details.notes.map(x=>`<p class="note warn">${esc(x)}</p>`).join('')}
   <p id="cashSummary"></p>
   ${data.desks.length?'':empty('이날 해주에 입력한 거래가 없습니다.')}
   ${data.desks.map((d,i)=>`<div class="cashLine">
    <div><b>${esc(d.name)}</b> · ${fmt(d.totals.count)}건
    <small>현금 수입 ${exactWon(d.totals.cashIn)} · 현금 지출 ${exactWon(d.totals.cashOut)}</small>
    ${d.other?`<small>수단 확인 ${d.other}건</small>`:''}${d.pending?'<b class="unpaid">저장 확인 필요</b>':''}</div>
    ${input(d,i,'opening','준비금')}${input(d,i,'actual','실제 현금')}
    <div><small>현금 차이</small><b id="cashDiff${i}"></b></div></div>`).join('')}`;
  compute()
 }
 box.oninput=e=>{
  const {index,amount}=e.target.dataset;if(!amount)return;
  values.get(data.desks[Number(index)].name)[amount]=e.target.value;S.dirty=true;
  const current=compute();
  if(invalid&&!current.rows.some(r=>r.bad))warn('')
 };
 const load=async print=>{
  if(busy||!when.reportValidity())return;
  if(data&&data.day!==when.value&&S.dirty&&!confirm('날짜를 바꾸면 입력한 현금 확인 값이 지워집니다. 다른 날짜를 열까요?')){
   when.value=data.day;return
  }
  busy=true;when.disabled=readButton.disabled=printButton.disabled=true;box.inert=true;warn('');
  try{
   const next=await api('handover',{day:when.value});
   if(!el.isConnected||S.instance!==bookId)return;
   const dayChanged=!data||data.day!==next.day;
   if(dayChanged){values.clear();S.dirty=false}
   const changed=!dayChanged&&(data.last!==next.last||data.closedThrough!==next.closedThrough||
     data.desks.length!==next.desks.length||data.desks.some((d,i)=>d.name!==next.desks[i].name||d.pending!==next.desks[i].pending||d.recent!==next.desks[i].recent));
   data=next;drawCash();
   if(changed){warn('거래 또는 창구 상태가 바뀌었습니다. 금액과 저장 여부를 다시 대조한 후 인쇄하세요.');return}
   if(print&&!dayChanged&&data.desks.length){
    const details=compute();
    if(details.rows.some(r=>r.bad)){warn('숫자와 쉼표를 확인하세요. 원 단위 정수만 입력합니다.',true);return}
    cashPrint(data,details)
   }
  }catch(e){if(el.isConnected){if(data)when.value=data.day;warn(e.message+' 장부를 다시 확인하세요.')}}finally{
   busy=false;when.disabled=readButton.disabled=false;box.inert=false;printButton.disabled=!data?.desks.length
  }
 };
 readButton.onclick=()=>load(false);printButton.onclick=()=>load(true);
 when.onchange=()=>{if(when.validity.valid)load(false)};
 load(false)
};
