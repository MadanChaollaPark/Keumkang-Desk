'use strict';
const latestClosing=()=>rows('closing').slice().sort((a,b)=>b.day.localeCompare(a.day))[0];
const precise=value=>BigInt(value||0).toLocaleString('ko-KR');
const exactWon=n=>precise(n)+'원';
const exactSum=(items,value=x=>x.amount)=>items.reduce((total,row)=>total+BigInt(value(row)||0),0n);
const flowName=v=>v==='in'?'수입':v==='out'?'지출':'미확인';
function accountOptions(flow){
 const extra=rows('account').filter(x=>x.flow===(flow||'in')&&x.state==='active').sort((a,b)=>byPlace.compare(a.accountNumber,b.accountNumber));
 return [...(flow==='out'?expenses:incomes),...extra.map(x=>['#'+x.accountNumber,x.accountNumber+'　'+x.name])]
}
const accountLabel=r=>[r.accountNumber||r.legacyAccount,r.kind==='history'?r.name:r.category].filter(Boolean).join(' · ')||'미분류';
function financeLink(){
 const last=latestClosing();
 return last?`<div class="noticeLine">${ico('check',17)} <b>${esc(last.day)}까지 마감</b> <span>마감한 기간은 거래를 변경할 수 없습니다.</span><span class="grow"></span>${btn('마감표','closeHistory','book','mini')}</div>`:''
}
const book={source:'haeju',period:'month',anchor:'',start:'',end:'',group:'account',page:0};
const reportGroups=[['account','계정과목'],['method','결제 수단'],['day','일별'],['month','월별'],['year','연도별'],['operator','창구별'],['journal','거래 원장']];
const bookGroup=()=>reportGroups.find(x=>x[0]===book.group)[1];
const isPriorBook=()=>book.source==='previous';
function bookRange(){
 const d=book.anchor||S.today;
 if(book.period==='day')return [d,d];
 if(book.period==='year')return [d.slice(0,4)+'-01-01',d.slice(0,4)+'-12-31'];
 if(book.period==='month'){
  const last=localDate(d);last.setMonth(last.getMonth()+1,0);
  return [d.slice(0,8)+'01',iso(last)]
 }
 return [book.start||'',book.end||'']
}
function financeNumbers(records,previous=null){
 let count=0,i=0n,o=0n,ic=0n,oc=0n;
 for(const r of records){
  const n=BigInt(r.amount);count++;
  if(r.flow==='in'){i+=n;if(r.method==='현금')ic+=n}
  else if(r.flow==='out'){o+=n;if(r.method==='현금')oc+=n}
 }
 return {previous,count,income:String(i),expense:String(o),cashIn:String(ic),cashOut:String(oc)}
}
function financeStats(t){
 const items=[['수입',t.income,'up','green'],['지출',t.expense,'down','sand'],['수지 차액',BigInt(t.income)-BigInt(t.expense),'wallet','blue'],['현금 증감',BigInt(t.cashIn)-BigInt(t.cashOut),'coins','lilac']];
 return `<div class="stats moneyStats">${items.map(([k,n,i,c])=>`<div class="stat"><span class="chip ${c}">${ico(i,21)}</span><span><span class="statname">${k}</span><strong>${precise(n)}<small>원</small></strong></span></div>`).join('')}</div>`
}
function financeReport(){
 const [start,end]=bookRange(),prior=isPriorBook();
 const src=prior?rows('history').filter(x=>x.category==='이전 회계'):rows('ledger');
 const removed=prior?rows('history').filter(x=>x.category==='금강 삭제 내역'&&(!x.day||((!start||x.day>=start)&&(!end||x.day<=end)))).length:0;
 const review=src.filter(x=>!x.day||((!start||x.day>=start)&&(!end||x.day<=end)&&(x.reviewNote||!x.flow)));
 const entries=src.filter(x=>x.day&&!x.reviewNote&&x.flow&&(!start||x.day>=start)&&(!end||x.day<=end));
 const summary=financeNumbers(entries);
 let headers,list;
 if(book.group==='journal'){
  headers=['거래일','구분','계정과목','내용','신도 / 거래처','수단','금액'];
  list=entries.sort((a,b)=>b.day.localeCompare(a.day)||b.rev-a.rev).map(r=>({r,values:[r.day,flowName(r.flow),accountLabel(r),prior?r.external:r.name,person(r),r.method||'미확인',exactWon(r.amount)]}))
 }else{
  const key=r=>({account:accountLabel(r),method:r.method||'미확인',operator:prior?'금강 원본':r.author||'미확인',day:r.day,month:r.day.slice(0,7),year:r.day.slice(0,4)})[book.group];
  const res=new Map();
  for(const item of entries){
   const k=key(item);if(!res.has(k))res.set(k,[]);res.get(k).push(item)
  }
  headers=[bookGroup(),'건수','수입','지출','수지 차액','현금 증감'];
  list=[...res].sort(([a],[b])=>byPlace.compare(a,b)).map(([key,group])=>{
   const t=financeNumbers(group);
   return {group,values:[key,fmt(t.count),exactWon(t.income),exactWon(t.expense),exactWon(BigInt(t.income)-BigInt(t.expense)),exactWon(BigInt(t.cashIn)-BigInt(t.cashOut))]}
  })
 }
 const title=(prior?'금강 이전 회계':'해주 회계')+' · '+bookGroup()+' 계표';
 return {start,end,summary,review,removed,entries,headers,list,title,caption:(start||'처음')+' ~ '+(end||'마지막')+' · '+fmt(entries.length)+'건'+(prior&&ledgerScopeNote()?' · '+ledgerScopeNote():'')}
}
function financeView(){
 const prior=isPriorBook(),report=financeReport(),{start,end,title,caption,headers,list,summary:t,review,removed}=report;
 const right=btn('거래 목록','bookReturn','wallet')+btn('예산 대비 실적','budgets','book')+btn('계정과목','accounts','grid')+btn('마감표','closeHistory','book')+
  (!prior&&S.status.admin?btn('창구별 현금 대조','handover','coins','soft')+btn('마감하기','closeBook','check','primary'):'');
 const source=`<select data-book="source" aria-label="결산 장부">${opts([['haeju','해주 장부'],['previous','금강 이전 회계']],book.source)}</select>`;
 const period=`<div class="tabs">${[['day','일 결산'],['month','월 결산'],['year','연 결산'],['range','기간 지정']].map(([value,label])=>`<button type="button" class="${value===book.period?'selected':''}" data-fn="bookPeriod" data-arg="${value}">${label}</button>`).join('')}</div>`;
 const date=(key,label,value)=>`<input type="date" data-book="${key}" aria-label="${label}" value="${esc(value)}">`;
 const dates=book.period==='range'?date('start','결산 시작일',start)+' ~ '+date('end','결산 종료일',end)+btn('전체 기간','allPeriod','','mini'):date('anchor','결산 기준일',book.anchor||S.today)+btn('오늘 기준','bookToday','calendar','mini');
 const pageSize=30,pages=Math.max(1,Math.ceil(list.length/pageSize)),startIndex=Math.min(book.page,pages-1)*pageSize;
 const rowsHtml=list.slice(startIndex,startIndex+pageSize).map((x,j)=>`<tr data-fn="${x.r?'detail':'bookDrill'}" data-arg="${x.r?.id??startIndex+j}">${x.values.map((value,k)=>{
  const amount=k>=(x.r?6:2),tone=!x.r&&k===2?'gain':!x.r&&k===3?'unpaid':'';
  return `<td class="${amount?'num ':''}${tone}">${!k?`<button type="button" class="cellname" data-fn="${x.r?'detail':'bookDrill'}" data-arg="${x.r?.id??startIndex+j}">${esc(value)}</button>`:esc(value)}</td>`
 }).join('')}</tr>`).join('');
 return pageHeading('회계 결산','기준일이 속한 기간을 선택하고 계표에서 각 항목의 거래를 확인하세요.',right)+
 `<div class="panel financeFilter">${source}${period}<span class="grow"></span>${dates}</div>`+
 (prior?`<div class="note warn">금강 원본의 이전 자료만 집계합니다. 해주에서 받은 돈은 포함하지 않습니다. 금강 삭제 내역 ${fmt(removed)}건, 대조 필요 ${fmt(review.length)}건을 제외했습니다. ${btn('원본 대조','previousCheck','book','mini')}</div>`:financeLink())+
 (start&&end&&start>end?'<p class="note warn">종료일을 시작일 이후로 변경하세요.</p>':'')+
 financeStats(t)+`<section class="panel registry reportCard"><div class="panelHead"><div><h2>${esc(title)}</h2><small>${esc(caption)}</small></div><div class="actions">${overlapButton()}${btn('인쇄','printBook','print') }${S.status.admin?btn('CSV','csvBook','download'):''}</div></div>
 <div class="tabs">${reportGroups.filter(([k])=>!prior||k!=='operator').map(([k,label])=>`<button type="button" class="${book.group===k?'selected':''}" data-fn="bookGroup" data-arg="${k}">${label}</button>`).join('')}</div>
 <div class="scroll"><table><thead><tr>${headers.map((x,i)=>`<th class="${i>=(book.group==='journal'?6:2)?'num':''}">${x}</th>`).join('')}</tr></thead><tbody>${rowsHtml}</tbody></table></div>
 ${list.length?'':empty('선택한 기간의 거래가 없습니다.','book','다른 기준일이나 장부를 선택하세요.')}
 <div class="pagebar"><small>현금 수입 ${exactWon(t.cashIn)} · 현금 지출 ${exactWon(t.cashOut)}</small><div class="tabs">${startIndex?btn('이전','bookPage','','mini','-1'):''} ${Math.floor(startIndex/pageSize)+1} / ${pages} ${startIndex+pageSize<list.length?btn('다음','bookPage','','mini','1'):''}</div></div></section>`
}
function resetBook(){book.page=0;paintPage()}
document.addEventListener('change',e=>{
 const k=e.target.dataset.book;if(!k||!['source','anchor','start','end'].includes(k)||S.page!=='finance')return;
 book[k]=e.target.value;
 if(k==='source'&&book.group==='operator'&&isPriorBook())book.group='account';
 resetBook()
});
actions.finance=()=>{book.source='haeju';book.period='month';book.anchor=S.today;book.group='account';book.page=0;go('finance')};
actions.bookReturn=()=>go('ledger');
actions.previousCheck=()=>go('history',{filter:'reviewLegacy'});
actions.bookPeriod=k=>{if(k==='range')[book.start,book.end]=bookRange();book.period=k;resetBook()};
actions.allPeriod=()=>{book.start='';book.end='';resetBook()};
actions.bookGroup=k=>{book.group=k;resetBook()};
actions.bookToday=()=>{book.anchor=S.today;resetBook()};
actions.bookPage=delta=>{book.page=Math.max(0,book.page+Number(delta));paintPage()};
actions.bookDrill=i=>{
 const item=financeReport().list[Number(i)];if(!item?.group)return;
 const list=item.group;
 showLayer('거래 내역 · '+item.values[0],`<p class="note">${fmt(list.length)}건 · 수입 ${esc(item.values[2])} · 지출 ${esc(item.values[3])}</p>
 <div class="scroll"><table><thead><tr><th>거래일</th><th>항목</th><th>신도 / 거래처</th><th>구분</th><th class="num">금액</th></tr></thead>
 <tbody>${list.slice(0,300).map(r=>`<tr data-fn="detail" data-arg="${r.id}">${cell(r.day)}<td>${rowButton(r)}</td>${cell(person(r))}${cell(flowName(r.flow))}${moneyCell(r.amount)}</tr>`).join('')}</tbody></table></div>${list.length>300?'<p class="hint">처음 300건을 표시합니다. 자세한 내역은 거래 원장에서 기간을 좁혀 확인하세요.</p>':''}`,'','largeModal')
};
function closeFigures(t){
 return [['거래 건수',fmt(t.count)+'건'],['수입',exactWon(t.income)],['지출',exactWon(t.expense)],['수지 차액',exactWon(BigInt(t.income)-BigInt(t.expense))],['현금 수입',exactWon(t.cashIn)],['현금 지출',exactWon(t.cashOut)],['현금 증감',exactWon(BigInt(t.cashIn)-BigInt(t.cashOut))]]
}
actions.printBook=()=>{
 const r=financeReport();if(!r.list.length||r.list.length>1000)throw Error('인쇄할 항목을 1 ~ 1,000개로 줄여 주세요.');
 paper(r.title,`<p>${esc(r.caption)}${isPriorBook()?' · 금강 삭제 내역 '+r.removed+'건, 확인 필요 '+r.review.length+'건 제외':''}</p>`+gridPrint(r.headers,r.list.map(x=>x.values))+'<h3>합계</h3>'+gridPrint(['구분','금액'],closeFigures(r.summary)),'listprint')
};
actions.csvBook=()=>{
 if(!S.status.admin)return;
 const r=financeReport();textFile(csvText([[r.title,r.caption],...(isPriorBook()?[['금강 삭제 내역 제외 건수',r.removed],['확인 필요 제외 건수',r.review.length]]:[]),r.headers,...r.list.map(x=>x.values),[],...closeFigures(r.summary)]),filename(isPriorBook()?'금강_계표':'해주_계표')+'.csv','text/csv')
};

actions.accounts=()=>{
 const list=rows('account').slice().sort((a,b)=>byPlace.compare(a.accountNumber,b.accountNumber));
 showLayer('계정과목 관리',`<p class="note">코드가 있는 과목은 주 PC에서 추가합니다. 사용을 중지해도 이전 거래는 보존됩니다.</p>
 <div class="scroll"><table><thead><tr><th>코드</th><th>구분</th><th>과목명</th><th>상태</th><th></th></tr></thead><tbody>${list.map(r=>`<tr>${cell(r.accountNumber)}${cell(flowName(r.flow))}${cell(r.name)}
 <td>${r.state==='active'?badge('사용','green'):badge('중지')}</td><td>${S.status.admin?btn(r.state==='active'?'사용 중지':'다시 사용','toggleAccount','','mini',r.id):''}</td></tr>`).join('')}</tbody></table></div>
 ${list.length?'':empty('추가한 계정과목이 없습니다.','grid')}
 <h3>기본 수입 과목</h3><p class="hint">${incomes.join(' · ')}</p><h3>기본 지출 과목</h3><p class="hint">${expenses.join(' · ')}</p>`,
 btn('닫기','close')+'<span class="grow"></span>'+(S.status.admin?btn('과목 등록','newAccount','plus','primary'):''),'largeModal')
};
actions.newAccount=id=>{
 const key=nonce(),prior=find(id);
 formLayer('계정과목 등록',(prior?'<p class="note">금강의 계정과목을 불러왔습니다. 구분, 코드와 이름을 확인한 뒤 해주 장부에 등록하세요.</p>':'')+select('구분','flow',prior?.flow||'in',[['in','수입'],['out','지출']])+
 field('계정 코드','accountNumber',prior?.legacyAccount||'','text',{required:true,limit:20,placeholder:'예: 101-01'})+
 field('계정과목 이름','name',prior?.name||'','text',{required:true,limit:80,placeholder:'예: 대웅전 불사'}),
 '등록',async d=>{
  await workDone({op:'createAccount',nonce:key,flow:d.get('flow'),name:d.get('name'),accountNumber:d.get('accountNumber')},'계정과목을 추가했습니다.',false);actions.accounts()
 })
};
actions.toggleAccount=async id=>{
 const a=find(id);if(!a||!confirm(a.accountNumber+' · '+a.name+' 과목을 '+(a.state==='active'?'사용 중지':'다시 사용')+'할까요?'))return;
 await workDone({op:'setAccount',id,rev:a.rev,mode:a.state==='active'?'retired':'active',nonce:nonce()},'계정과목 상태를 변경했습니다.',false);actions.accounts()
};
function tallyFields(t){return `<dl class="proofNumbers">${closeFigures(t).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`}
function periodName(t,day){return (t.previous?offset(t.previous,1):'장부 시작')+' ~ '+day}
actions.closeBook=()=>{
 if(!S.status.admin||isPriorBook())return;
 const key=nonce(),rev=S.version,last=latestClosing()?.day||null;
 if(last&&last>=S.today)return toast('오늘까지 마감했습니다.');
 let t;
 const suggested=bookRange()[1];
 const cutoff=suggested&&suggested<S.today&&(!last||suggested>last)?suggested:S.today;
 formLayer('회계 마감',`<p class="note warn">해주 장부만 마감합니다. 이 날짜까지 모든 PC의 입금·수입·지출 입력과 취소가 잠깁니다.</p>
 ${field('마감할 마지막 날','day',cutoff,'date',{required:true,attr:`max="${S.today}" ${last?'min="'+offset(last,1)+'"':''}`})}
 <div id="closeTotals"></div>
 ${field('마감 메모','note','','area',{limit:300,lines:2,placeholder:'현금과 통장 대조 결과 등'})}
 <label class="agree"><input type="checkbox" name="checked" required>거래일과 계표, 실제 돈의 이동을 대조했습니다.</label>`,'마감 확정',async d=>{
  if(!t?.count)throw Error('마감할 거래가 없습니다.');
  await workDone({op:'closeLedger',nonce:key,day:d.get('day'),rev,totals:t,note:d.get('note')},'마감했습니다.',false);actions.closeHistory()
 },'');
 const review=()=>{
  const day=$('#field-day').value;
  t=financeNumbers(rows('ledger').filter(x=>(!last||x.day>last)&&x.day<=day),last);
  $('#closeTotals').innerHTML=`<h3>${esc(periodName(t,day))}</h3>`+tallyFields(t);
  $('[name=checked]').checked=false
 };
 $('#field-day').oninput=review;review()
};
actions.closeHistory=()=>{
 const list=rows('closing').slice().sort((a,b)=>b.day.localeCompare(a.day));
 showLayer('회계 마감표',list.length?list.map((r,index)=>`<section class="closeItem"><div class="slotStatus"><b>${esc(periodName(r.closed,r.day))}</b><span class="grow"></span>${btn('인쇄','printClosing','print','mini',r.id)}
 ${S.status.admin&&!index?btn('마감 해제','reopenLedger','','mini dangerText',r.id):''}</div>
 <p class="hint">${esc(r.code)} · ${esc(r.updated)} · ${esc(r.author)}</p>${tallyFields(r.closed)}
 ${r.note?`<p>${esc(r.note)}</p>`:''}</section>`).join(''):empty('아직 마감한 기간이 없습니다.','book','주 PC의 결산 화면에서 마감할 수 있습니다.'),'','largeModal')
};
actions.printClosing=id=>{
 const r=find(id);
 paper('마감 확인표',`<h3>${esc(periodName(r.closed,r.day))}</h3><p>${esc(r.code)} · ${esc(r.updated)} · ${esc(r.author)}</p>`+gridPrint(['구분','합계'],closeFigures(r.closed))+`<p>${esc(r.note)}</p><p>확인자 ___________________　　 결재 ___________________</p>`)
};
actions.reopenLedger=id=>{
 const r=find(id),key=nonce();
 formLayer('회계 마감 해제',`<p class="note warn">${esc(periodName(r.closed,r.day))}의 거래를 다시 입력하거나 취소할 수 있게 됩니다. 사유가 기록됩니다.</p>`+field('해제 사유','reason','','area',{required:true,limit:300})+
 '<label class="agree"><input type="checkbox" required>정정 후 다시 마감하겠습니다.</label>','마감 해제',async d=>{
  await workDone({op:'reopenLedger',nonce:key,id,rev:r.rev,reason:d.get('reason')},'마감을 해제했습니다.',false);actions.closeHistory()
 })
};
