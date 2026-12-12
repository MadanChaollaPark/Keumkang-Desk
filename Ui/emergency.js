'use strict';
const seatLabel=n=>String(n).padStart(2,'0'),lineLabel=n=>String(n).padStart(3,'0');
const sheetId=(day,seat,line)=>day.replaceAll('-','')+'-'+seatLabel(seat)+'-'+lineLabel(line);
const seatList=Array.from({length:20},(_,i)=>[seatLabel(i+1),seatLabel(i+1)+'번 창구']);
function paperWork(){
 const p=S.counter?.paper;
 if(!p)return '';
 return `<div class="note paperBanner"><b>종이 접수 ${esc(p.code)}</b>　${esc(p.day)} · ${seatLabel(p.seat)}번 창구 · ${lineLabel(p.line)}번 줄
 <span class="grow"></span>${S.counter.done?'':btn('종이 접수 끝내기','counterReset','x','mini')}</div>`
}
actions.paperMenu=()=>{
 const disabled=S.status.network.viewOnly;
 showLayer('비상 접수 · 종이 장부',`<p class="note">주 PC나 사내 연결이 끊기면 종이 장부에 먼저 기록하세요. 연결이 돌아온 뒤 한 사람이 한 줄씩 옮기세요.</p>
 <div class="sheetWays">
 <button type="button" data-fn="blankForms">${ico('print',22)}<span><b>빈 양식 인쇄</b>창구별 10줄씩 미리 준비합니다.</span>${ico('right')}</button>
 ${disabled?'':`<button type="button" data-fn="enterSheet">${ico('edit',22)}<span><b>종이 한 줄 옮기기</b>날짜와 창구, 줄 번호를 확인하고 접수합니다.</span>${ico('right')}</button>`}
 ${disabled?'':`<button type="button" data-fn="trail">${ico('book',22)}<span><b>이 창구 저장 대조</b>백업 복원 후 빠진 건을 확인합니다.</span>${ico('right')}</button>`}
 <button type="button" data-fn="sheetReport">${ico('checklist',22)}<span><b>옮긴 내역 대조</b>종이 번호별 금액과 결제 수단을 확인합니다.</span>${ico('right')}</button>
 </div><p class="hint">이미 저장했는지 불분명한 건은 기존 거래부터 찾으세요. 창구마다 한 날짜에 같은 줄 번호를 두 번 쓰지 마세요.</p>`)
};
actions.enterSheet=()=>{
 const last=S.counter?.paper,seat=last?.seat||'01',line=last&&S.counter?.done?Math.min(999,Number(last.line)+1):last?.line||1;
 formLayer('종이 접수번호 확인',`<p class="note">종이에 쓴 실제 접수일과 인쇄된 창구 번호, 줄 번호를 입력하세요. 이미 옮긴 번호는 다시 쓸 수 없습니다.</p>
 <div class="formgrid">${field('접수일','paperDay',last?.day||S.today,'date',{required:true,wide:true,attr:'max="'+esc(S.today)+'"'})}
 ${select('창구','seat',seatLabel(seat),seatList)}${field('줄 번호','line',line,'number',{required:true,attr:'min="1" max="999" step="1"'})}</div>
 <div id="paperCheck" class="note" aria-live="polite"></div>`,'이 번호로 시작',async()=>{
  const p=read();
  if(!p.day||p.day>S.today||!p.line||p.line>999)throw Error('날짜와 줄 번호를 확인하세요.');
  await sync(true);
  if(existing(p))throw Error('이미 옮긴 번호입니다. 저장된 내역과 대조하세요.');
  closeLayer(true);go('counter');S.counter.paper=p;paintPage();$('#counterFind')?.focus()
 });
 const form=$('#utility'),f=form.elements;
 function read(){
  const day=f.paperDay.value,seat=f.seat.value,line=Number(f.line.value);
  return {day,seat,line,code:sheetId(day,seat,line)}
 }
 function existing(p){return rows('request').find(r=>r.paperRef===p.code)||rows('ledger').find(r=>r.paperRef===p.code)}
 function check(){
  const p=read(),found=existing(p),el=$('#paperCheck');
  el.classList.toggle('warn',!!found);
  el.innerHTML=`<b>${esc(p.code)}</b>　${found?'이미 옮긴 내역　'+esc(found.code):'종이와 번호를 대조하세요.'}`;
  form.querySelector('[type=submit]').disabled=!!found
 }
 form.addEventListener('input',check);check()
};
actions.blankForms=()=>{
 formLayer('비상 접수 양식 인쇄',`<div class="formgrid">
 ${select('시작 창구','seat','01',seatList)}
 ${field('창구 수','seats',20,'number',{required:true,attr:'min="1" max="20"'})}
 ${field('창구별 첫 장','first',1,'number',{required:true,attr:'min="1" max="99"'})}
 ${field('창구당 장수','sheets',1,'number',{required:true,attr:'min="1" max="20"'})}
 </div><p class="note">한 장에 10줄이 있습니다. 같은 날 양식이 더 필요하면 다음 장 번호부터 인쇄하세요. 용지를 나누기 전 창구 번호를 확인하세요.</p><p class="hint">A4 세로 · 배율 100% · 브라우저 머리글과 바닥글 끄기</p>`,'인쇄',async d=>{
  const [seat,count,first,sheets]=['seat','seats','first','sheets'].map(k=>Number(d.get(k)));
  if(seat+count>21||first+sheets>100||count*sheets>100)throw Error('20번 창구, 99번째 장 이내로 한 번에 100장까지 인쇄하세요.');
  let html='';
  for(let s=seat;s<seat+count;s++)for(let i=first;i<first+sheets;i++)html+=emergencySheet(s,i);
  showSheets(html)
 })
};
function emergencySheet(seat,index){
 const first=(index-1)*10+1,number=seatLabel(seat);
 return `<section class="emergencySheet"><header><b>해주 종무실　·　비상 접수 기록지</b><strong>${number}번 창구　${index}장</strong></header>
 <p class="sheetWho">접수일　20　　 년　　 월　　 일　　기록자 ______________　　확인자 ______________</p>
 <p>한 건에 한 줄만 사용하세요. 신도번호를 모르면 이름과 전화 끝 네 자리만 쓰세요.<br>
 새 접수는 동참금과 받은 금액을 모두 적고, 받지 않은 경우 받은 금액에 0을 쓰세요.</p>
 <table><thead><tr><th>줄</th><th>신청자<br>번호 또는 이름</th><th>종류 · 내용<br>행사명 / 등번호</th><th>동참금<br>(원)</th><th>받은 금액<br>(원)</th><th>수단</th><th>입력</th></tr></thead>
 <tbody>${Array.from({length:10},(_,i)=>`<tr><th>${lineLabel(first+i)}</th><td></td><td></td><td></td><td></td><td></td><td>□</td></tr>`).join('')}</tbody></table>
 <div class="sheetCount"><b>접수 ______건</b><b>현금 ____________원</b><b>전체 받은 금액 ______________원</b></div>
 <p><b>해주에 옮길 때</b>　간편 창구 → 종이 접수 → 종이 한 줄 옮기기에서 접수일과 <b>${number}번 창구</b>, 줄 번호를 선택하세요.
 저장 후 입력 칸에 표시하고, 마지막에 ‘옮긴 내역 대조’로 합계를 확인하세요.</p>
 <small>${practiceStamp()}　내부 대조용 · 영수증으로 사용할 수 없습니다. 명단이 보이지 않도록 보관하고 담당자에게 전달하세요.</small>
 </section>`
}

actions.sheetReport=async()=>{
 const book=S.instance,initial=S.counter?.paper;
 await sync(true);if(book!==S.instance)throw Error('연결한 장부가 달라졌습니다. 다시 여세요.');
 showLayer('종이 접수 대조표',`<div class="formgrid">${field('기록한 날짜','sheetDay',initial?.day||S.today,'date',{required:true})}
 ${select('대조할 창구','sheetSeat',initial?.seat||'',[['','전체 창구'],...seatList])}</div>
 <p class="hint">저장한 접수와 첫 입금을 한 줄로 묶었습니다. 취소된 거래는 합계에 포함하지 않습니다. 인쇄물의 건수, 현금과 전체 수납액을 비교하세요.</p>
 <div id="sheetTotals" class="note"></div><div class="scroll" id="sheetRecords"></div>`,
 btn('닫기','close')+'<span class="grow"></span>'+btn('다시 조회','sheetReport','refresh')+'<button type="button" class="btn primary" id="printSheetReport">'+ico('print')+'대조표 인쇄</button>','largeModal');
 const day=$('#field-sheetDay'),seat=$('#field-sheetSeat'),print=$('#printSheetReport');
 function drawReport(){
  const prefix=day.value.replaceAll('-','')+'-'+seat.value,matched=new Map();
  for(const kind of ['request','ledger'])for(const row of rows(kind)){
   if(!row.paperRef?.startsWith(prefix))continue;
   const item=matched.get(row.paperRef)||{};item[kind]=row;matched.set(row.paperRef,item)
  }
  const payments=[...matched.values()].map(x=>x.ledger).filter(Boolean);
  const totals=`접수 ${fmt(matched.size)}건　·　현금 ${exactWon(exactSum(payments.filter(x=>x.method==='현금')))}　·　전체 받은 금액 ${exactWon(exactSum(payments))}`;
  const data=[...matched.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([code,{request:r,ledger:t}])=>{
   const item=r||t;
   return {id:item.id,list:[code.slice(9),item.code,person(item),item.name,r?won(r.amount):'—',won(t?.amount||0),t?.method||'—',item.author]}
  });
  const head=['창구-줄','해주 번호','신청자','내용','동참금','받은 금액','수단','입력자'];
  const lines=data.map(x=>x.list);
  $('#sheetTotals').textContent=totals;
  $('#sheetRecords').innerHTML=data.length?gridPrint(head,lines.slice(0,200))+(data.length>200?'<p>처음 200건을 표시합니다. 창구를 좁혀 주세요.</p>':''):empty('옮긴 종이 기록이 없습니다.','book');
  print.disabled=!data.length||data.length>1000;
  print.onclick=()=>paper('종이 접수 대조표',`<p>${esc(day.value)}　${esc(seat.value?seat.value+'번 창구':'전체 창구')}</p><p>${totals}</p>`+gridPrint(head,lines)+'<p>원본 대조일 ______________　확인자 ____________________</p>','listprint')
 }
 day.onchange=drawReport;seat.onchange=drawReport;drawReport()
};
