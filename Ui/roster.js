'use strict';
const eventMasters=()=>rows('history').filter(r=>r.category==='금강 행사 설정'&&r.legacyEventNo);
const priorRows=m=>m?.category==='금강 행사 설정'?rows('history').filter(r=>r.category==='이전 행사'&&r.legacyEventNo===m.legacyEventNo):[];
const rosterSlot=v=>/^\d+$/.test(v)&&Number(v)<=2147483647?String(Number(v)):v?.toUpperCase();
const rosterDebt=r=>r.kind==='history'?r.reviewNote?0:r.legacyDue||0:balance(r);
function occupiedNumbers(e){
 const map=new Map();
 const set=r=>{
  const n=Number(r.place);
  if(/^\d+$/.test(r.place)&&n>=e.numberFrom&&n<=e.numberTo)map.set(n,r)
 };
 if(e.originId)priorRows(find(e.originId)).forEach(set);
 for(const r of rows('request'))if(r.eventId===e.id)set(r);
 return map
}
function previousEventPanel(){
 const count=eventMasters().length;
 if(!count)return '';
 return `<div class="panel sourceLine">
 <span class="chip green">${ico('calendar',22)}</span><div class="grow"><h2>금강 행사 · 접수 명단</h2>
 <p>행사 설정 ${fmt(count)}개　·　${S.status.admin?'진행할 행사만 열어 이전 번호를 보호하고 명단을 선택하세요.':'주 PC에서 이어받은 행사는 행사 관리에서 계속 접수할 수 있습니다.'}</p></div>
 ${btn('금강 행사 보기','pastEvents','calendar','soft')}</div>`
}
actions.pastEvents=()=>go('history',{filter:'금강 행사 설정'});
actions.startPrevious=id=>{
 const m=find(id);if(!S.status.admin||m?.category!=='금강 행사 설정')return;
 const linked=carried.get(id);if(linked)return details(linked.id);
 const list=priorRows(m),key=nonce(),dates=list.map(x=>x.day).filter(Boolean).sort();
 const from=dates[0]||'',end=list.map(x=>x.end).filter(Boolean).sort().at(-1)||'';
 const numbers=list.map(x=>x.place).filter(Boolean),onlyNumbers=numbers.filter(x=>/^\d+$/.test(x)&&Number(x)>0).map(Number);
 const name=[m.legacyEventYear,m.name,'금강 번호 '+m.legacyEventNo].filter(Boolean).join(' · ');
 formLayer('금강 행사 이어받기',`<p class="note"><b>${esc(name)}</b><br>접수 ${fmt(list.length)}건 · 사용한 번호 ${fmt(numbers.length)}건
 ${onlyNumbers.length?' · 숫자 중 가장 큰 번호 '+fmt(onlyNumbers.reduce((n,k)=>Math.max(n,k),0)):''}</p>
 <p>해주에 이 행사를 한 번만 만듭니다. 금강에서 쓰는 번호는 명단을 이어받기 전에도 보호됩니다. 날짜와 번호 범위를 확인하세요.</p>
 <div class="formgrid">
 ${field('행사명','name',m.name,'text',{required:true})}${select('분류','category',m.legacyEventType||'행사',kinds)}
 ${field('시작일','day',from,'date',{required:true})}${field('종료일','end',from&&end>=from?end:'','date')}
 ${field('새 접수 기준 금액','amount',m.amount,'money',{required:true})}${field('장소','place','','text',{limit:140})}
 ${numberRangeFields({})}${field('행사 비고','note',m.note||'','area',{wide:true,limit:4000})}</div>
 <label class="agree"><input type="checkbox" required>실제 진행할 행사입니다. 접수와 입금은 해주 한 곳에서 처리합니다.</label>`,'행사 열기',async d=>{
  const result=await workDone({op:'openPreviousEvent',nonce:key,id:m.id,rev:m.rev,name:d.get('name'),category:d.get('category'),amount:Number(d.get('amount')),
    day:d.get('day'),end:d.get('end'),place:d.get('place'),note:d.get('note'),numberFrom:Number(d.get('numberFrom'))||null,numberTo:Number(d.get('numberTo'))||null},
   '행사를 열었습니다. 이전 접수 명단을 확인하세요.',false);
  if(list.length)actions.previousRoster(result.id);else details(result.id)
 },'broad')
};
function rosterRecords(e){
 const list=sortByPlace(priorRows(find(e.originId))),busy=new Set(),count=new Map();
 for(const r of rows('request'))if(r.eventId===e.id&&r.place)busy.add(rosterSlot(r.place));
 for(const r of list)if(r.place){const k=rosterSlot(r.place);count.set(k,(count.get(k)||0)+1)}
 function state(r){
  if(carried.has(r.id))return '이미 연결';
  if(r.reviewNote||r.legacyDue==null||r.legacyDue<0||r.legacyDue>r.amount)return '금액 대조';
  if(!find(r.link))return '신도 확인';
  if(!r.day)return '접수일 확인';
  if(r.place&&(busy.has(rosterSlot(r.place))||count.get(rosterSlot(r.place))>1))return '번호 중복';
  if(e.numberFrom&&(!r.place||!/^\d+$/.test(r.place)||Number(r.place)<e.numberFrom||Number(r.place)>e.numberTo))return '번호 확인';
  return ''
 }
 return list.map(r=>({r,hold:state(r)}))
}
actions.previousRoster=id=>{
 const e=find(id);if(!S.status.admin||!e?.originId)return;
 const data=rosterRecords(e),selected=new Map(),key=nonce(),size=40;
 let show=data,page=0;
 formLayer('금강 접수 명단 이어받기',`<div class="slotStatus"><h3>${esc(e.name)}</h3>${badge('이전 '+fmt(data.length)+'건','green')}<span class="grow"></span>${btn('행사 상세','detail','calendar','mini',id)}</div>
 <p class="note">이전 수납액은 해주 수입에 넣지 않습니다. 금강장사와 대조한 접수만 선택하세요. 신도, 접수일, 금액, 번호가 맞지 않는 내역은 보류됩니다.</p>
 <div class="slotFilters">
 <input type="search" id="rosterSearch" aria-label="금강 접수 검색" placeholder="이름, 금강 번호, 등번호">
 <select id="rosterStatus" aria-label="이어받기 상태">${opts([['all','모든 접수'],['ready','이어받을 수 있음'],['due','이전 미납'],['check','확인 필요'],['linked','이미 연결']],'all')}</select></div>
 <div class="slotStatus"><label class="singleCheck"><input type="checkbox" id="rosterAll">이 쪽 모두 선택</label>
 <button type="button" id="rosterNone" class="btn mini">선택 지우기</button><span class="grow"></span>
 <button type="button" class="btn mini" id="rosterBack">이전</button><b id="rosterPage"></b><button type="button" class="btn mini" id="rosterNext">다음</button></div>
 <div class="scroll rosterTable"><table><thead><tr><th>신청자</th><th>등번호</th><th>접수일</th><th class="num">동참금</th><th class="num">이전 수납</th><th class="num">미납</th><th>상태</th></tr></thead><tbody id="rosterRows"></tbody></table></div>
 <p id="rosterTotals" class="note" aria-live="polite"></p>
 <label class="agree"><input type="checkbox" name="rosterVerified" required>기존 해주 접수와 중복되지 않으며 금액을 확인했습니다. 한 번에 500건까지 이어받습니다.</label>`,
 '선택한 명단 이어받기',async()=>{
  const items=[...selected.values()];
  if(!items.length||items.length>500)throw Error('이어받을 접수를 1 ~ 500건 선택하세요.');
  await workDone({op:'continueRoster',nonce:key,id:e.id,rev:e.rev,amount:sum(items),due:sum(items,r=>r.legacyDue),
    picks:items.map(r=>({id:r.id,rev:r.rev}))},fmt(items.length)+'건을 연결했습니다. 이전 수납액은 해주 수입에 추가되지 않았습니다.',false);
  details(id)
 },'largeModal');
 const pageItems=()=>show.slice(page*size,(page+1)*size);
 const eligible=()=>pageItems().filter(x=>!x.hold).map(x=>x.r);
 const toggle=(r,on)=>{if(on)selected.set(r.id,r);else selected.delete(r.id)};
 const redrawTotals=()=>{
  const picks=[...selected.values()],all=eligible(),total=exactSum(picks),due=exactSum(picks,r=>r.legacyDue);
  const box=$('#rosterAll'),n=all.filter(r=>selected.has(r.id)).length;
  box.indeterminate=n>0&&n<all.length;box.checked=all.length>0&&n===all.length;box.disabled=!all.length;
  $('#rosterTotals').textContent=`선택 ${fmt(picks.length)}건　·　동참금 ${won(total)}　·　이전 수납 ${won(total-due)}　·　미납 ${won(due)}`;
  $('#utility [name=rosterVerified]').checked=false
 };
 const drawRows=()=>{
  const n=Math.max(1,Math.ceil(show.length/size));
  $('#rosterPage').textContent=`${fmt(show.length)}건　${page+1} / ${n}쪽`;
  $('#rosterBack').disabled=page===0;$('#rosterNext').disabled=page+1>=n;
  $('#rosterRows').innerHTML=pageItems().map(({r,hold})=>{
   const money=r.legacyDue!=null&&!r.reviewNote;
   return `<tr><td><label class="singleCheck"><input type="checkbox" data-roster="${esc(r.id)}" ${hold?'disabled':''} ${selected.has(r.id)?'checked':''}>${esc(person(r))}</label></td>
   ${cell(r.place)}${cell(r.day)}${moneyCell(r.amount)}${money?moneyCell(r.amount-r.legacyDue)+moneyCell(r.legacyDue):'<td>대조</td><td>대조</td>'}
   <td>${hold?badge(hold,'sand'):badge('가능','green')}</td></tr>`
  }).join('')||'<tr><td colspan="7">조건에 맞는 이전 접수가 없습니다.</td></tr>';
  $('.rosterTable').scrollTop=0;redrawTotals()
 };
 const narrow=()=>{
  const q=$('#rosterSearch').value.trim(),s=$('#rosterStatus').value;
  show=data.filter(({r,hold})=>includes(r,q)&&(s==='all'||s==='ready'&&!hold||s==='due'&&!hold&&r.legacyDue>0||s==='check'&&hold&&hold!=='이미 연결'||s==='linked'&&hold==='이미 연결'));
  page=0;drawRows()
 };
 $('#rosterRows').onchange=event=>{const row=eligible().find(r=>r.id===event.target.dataset.roster);if(row){toggle(row,event.target.checked);redrawTotals()}};
 $('#rosterAll').onchange=event=>{for(const r of eligible())toggle(r,event.target.checked);drawRows()};
 $('#rosterNone').onclick=()=>{selected.clear();drawRows()};
 $('#rosterBack').onclick=()=>{page--;drawRows()};$('#rosterNext').onclick=()=>{page++;drawRows()};
 $('#rosterSearch').oninput=narrow;$('#rosterSearch').onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};$('#rosterStatus').onchange=narrow;
 drawRows()
};
