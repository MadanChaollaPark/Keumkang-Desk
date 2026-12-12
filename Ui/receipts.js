'use strict';
const receiptNotice='내부 수납 확인용입니다. 세액공제용 기부금영수증으로 사용할 수 없습니다.';
const issuedReceipt=id=>rows('receipt').find(x=>x.state==='issued'&&x.receiptLines.includes(id));
function receiptLink(id){
 const receipt=issuedReceipt(id);
 return receipt?btn('확인서 '+receipt.code,'showReceipt','file','',receipt.id):btn('수납 확인서 발급','singleReceipt','file','',id)
}
actions.receiptBook=()=>{
 if(!S.status.admin)return;
 const list=rows('receipt');
 showLayer('수납 확인서 발급대장',`<p class="note">${receiptNotice}<br>개별 수입 거래나 신도 상세에서 발급할 수도 있습니다.</p>
 <div class="slotFilters"><input type="search" aria-label="납부자 또는 확인서 번호 검색" id="receiptTerm" placeholder="납부자 또는 확인서 번호">
 <select id="receiptState" aria-label="발급 상태">${opts([['all','전체 상태'],['issued','발급'],['cancelled','취소']],'all')}</select>
 <select id="receiptYear" aria-label="발급 연도">${opts([['','전체 연도'],...new Set(list.map(r=>r.day.slice(0,4)))],'')}</select></div>
 <p id="receiptTotals" class="hint"></p><div id="issuedList"></div>`,
 btn('닫기','close')+'<span class="grow"></span>'+btn('대장 인쇄','printReceiptBook','print')+btn('신도 선택 후 발급','pickDonor','plus','primary'),'largeModal');
 const values=()=>list.filter(r=>(!$('#receiptYear').value||r.day.startsWith($('#receiptYear').value))&&
  ($('#receiptState').value==='all'||$('#receiptState').value===r.state)&&includes(r,$('#receiptTerm').value.trim()));
 const render=()=>{
  const filtered=values(),current=filtered.filter(r=>r.state==='issued');
  $('#receiptTotals').textContent='조회 '+fmt(filtered.length)+'건 · 발급 유효 '+fmt(current.length)+'건 · 유효 합계 '+exactWon(exactSum(current));
  $('#issuedList').innerHTML=!filtered.length?empty('조회된 발급 내역이 없습니다.','file'):`<div class="scroll"><table><thead><tr><th>번호</th><th>발급일</th><th>납부자</th><th>구분</th><th class="num">금액</th><th>상태</th></tr></thead><tbody>
  ${filtered.slice(0,250).map(r=>`<tr data-fn="showReceipt" data-arg="${r.id}"><td><button type="button" class="cellname" data-fn="showReceipt" data-arg="${r.id}">${esc(r.code)}</button></td>
  ${cell(r.day)}${cell(r.name)}${cell(r.category)}${moneyCell(r.amount)}<td>${r.state==='issued'?badge('발급','green'):badge('취소','sand')}</td></tr>`).join('')}</tbody></table></div>${filtered.length>250?'<p class="hint">처음 250건을 표시합니다. 이름이나 번호를 검색하세요.</p>':''}`
 };
 $('#receiptTerm').oninput=render;$('#receiptYear').onchange=render;$('#receiptState').onchange=render;
 actions.printReceiptBook=()=>{
  const filtered=values();if(!filtered.length||filtered.length>1000)throw Error('인쇄 범위를 1 ~ 1,000건으로 조정하세요.');
  paper('수납 확인서 발급대장',`<p>${esc($('#receiptTotals').textContent)}</p>`+gridPrint(['번호','발급일','납부자','구분','금액','상태','인쇄 요청'],filtered.map(x=>[x.code,x.day,x.name,x.category,won(x.amount),x.state==='issued'?'발급':'취소',x.printCount])),'listprint')
 };
 render()
};
actions.pickDonor=()=>{
 formLayer('납부자 찾기',picker('신도 이름, 번호, 연락처','link','member')+'<p class="hint">미등록 납부자는 시주 · 회계에서 해당 수입 거래를 열어 발급하세요.</p>','거래 선택',d=>{
  if(!d.get('link'))throw Error('검색 결과에서 신도를 선택하세요.');
  actions.memberReceipt(d.get('link'))
 })
};
actions.memberReceipt=id=>issueReceipt(find(id));
actions.singleReceipt=id=>{
 const tx=find(id);if(!tx)return;
 issueReceipt(find(tx.link),tx)
};
function issueReceipt(member,one){
 if(!S.status.admin)return;
 const org=office();
 if(!org.name)return showLayer('사찰 정보를 먼저 입력하세요','<p class="note">확인서에는 발급 당시의 사찰 정보가 표시됩니다. 등록을 마친 뒤 수납 확인서를 다시 선택하세요.</p>',btn('닫기','close')+btn('사찰 정보','office','settings','primary'),'narrow');
 const used=new Set(rows('receipt').filter(x=>x.state==='issued').flatMap(x=>x.receiptLines));
 const current=rows('ledger').filter(x=>(one?x.id===one.id:x.link===member?.id)&&x.flow==='in'&&x.day<=S.today&&!used.has(x.id))
 .sort((a,b)=>b.day.localeCompare(a.day)||b.rev-a.rev);
 if(!current.length)return showLayer('수납 확인서 발급',empty('발급 가능한 수입 거래가 없습니다.','file','오늘까지의 거래 중 기존 확인서에 포함되지 않은 거래만 발급합니다.'),btn('닫기','close')+btn('확인서 대장','receiptBook','file','primary'),'narrow');
 const donor=member?.name||one?.guest;
 const key=nonce(),years=[...new Set(current.map(r=>r.day.slice(0,4)))];
 const selected=()=>current.filter(x=>$('#docLine-'+x.id)?.checked);
 formLayer('수납 확인서 발급',`<p class="note">${receiptNotice}<br>발급처　<b>${esc(org.name)}</b>　·　발급일 ${S.today}</p><div class="formgrid">
 ${field('납부자','name',donor||'','text',{required:true,readonly:!!donor})}${select('구분','category','시주금',['시주금','기부금'])}</div>
 <div class="slotFilters">${select('거래 연도','year',years[0],years)}
 <label class="singleCheck"><input type="checkbox" id="docAll">조회 결과 모두 선택</label><span class="grow"></span><b id="docAmount"></b></div>
 <div class="choicePanel"><div id="docRows"></div></div>
 ${field('인쇄할 내용 (선택)','note','','area',{limit:300,lines:2,placeholder:'주민등록번호 등 민감한 정보는 적지 마세요.'})}
 <label class="agree"><input type="checkbox" name="confirmed" required>납부자와 실제 수입 거래를 확인했습니다.</label>`,
 '발급대장에 등록',async d=>{
  const entries=selected();
  if(!entries.length||entries.length>250)throw Error('한 번에 1 ~ 250건까지 선택할 수 있습니다.');
  const result=await workDone({op:'issueReceipt',nonce:key,originRev:org.rev,id:member?.id||'',rev:member?.rev||0,
   name:d.get('name'),category:d.get('category'),note:d.get('note'),amount:sum(entries),picks:entries.map(r=>({id:r.id,rev:r.rev}))},'확인서를 등록했습니다.',false);
  actions.showReceipt(result.id)
 },'largeModal');
 const total=()=>{
  const list=selected(),n=$$('#docRows input').length;
  $('#docAmount').textContent=fmt(list.length)+'건　'+exactWon(exactSum(list));
  $('#docAll').checked=list.length===n;$('#docAll').indeterminate=list.length>0&&list.length<n;
  $('[name=confirmed]').checked=false
 };
 function show(){
  const yr=$('#field-year').value;
  $('#docRows').innerHTML=current.filter(x=>x.day.startsWith(yr)).map(x=>`<label class="singleCheck"><input type="checkbox" id="docLine-${x.id}" ${one?'checked':''}>${esc(x.day)}　${esc(x.name)}<small>${esc(x.code+' · '+(x.method||''))}</small><span class="grow"></span><b>${won(x.amount)}</b></label>`).join('');
  total()
 }
 $('#docRows').onchange=total;$('#field-year').onchange=show;
 $('#docAll').onchange=ev=>{$$('#docRows input').forEach(el=>el.checked=ev.target.checked);total()};
 show()
}
function receiptBody(r,print=false){
 const entries=r.receiptLines.map(find).filter(Boolean);
 return `<header class="docHead"><b>${esc(r.code)}</b><span>발급일 ${esc(r.day)}　${r.state==='cancelled'?'발급 취소':print&&r.printCount>1?'재출력 '+r.printCount+'회차':''}</span></header>
 <div class="docPay"><h3>납부자　${esc(r.name)}</h3><strong>합계　${won(r.amount)}</strong></div>
 <div class="scroll">${gridPrint(['납부일','거래 번호','내용','수단','수납 금액'],entries.map(x=>[x.day,x.code,x.name,x.method,won(x.amount)]))}</div>
 ${entries.length<r.receiptLines.length?'<p class="note warn">발급 취소 후 정정한 거래가 포함되어 있습니다. 위 합계는 발급 당시의 금액입니다.</p>':''}
 ${r.note?`<p class="docNote">${esc(r.note)}</p>`:''}
 <p class="docIssuer">${esc(r.issuer)}</p><p class="hint">${receiptNotice}</p>`
}
actions.showReceipt=id=>{
 const r=find(id);if(!r||r.kind!=='receipt'||!S.status.admin)return;
 showLayer(r.category+' 수납 확인서',receiptBody(r)+
 (r.state==='issued'?`<p class="hint">출력 요청 ${fmt(r.printCount)}회 · 인쇄 창을 열 때마다 요청 횟수를 기록합니다.</p>`:`<p class="note warn">취소일 ${esc(r.updated)}　·　${esc(r.voidReason)}</p>`),
 btn('발급대장','receiptBook','book')+'<span class="grow"></span>'+(r.state==='issued'?btn('발급 취소','cancelReceipt','','dangerText',id)+btn(r.printCount?'다시 인쇄':'확인서 인쇄','printReceipt','print','primary',id):btn('닫기','close')),'largeModal')
};
actions.printReceipt=async id=>{
 const prev=find(id);
 await workDone({op:'printReceipt',nonce:nonce(),id,rev:prev.rev},'출력 요청을 기록했습니다.',false);
 const r=find(id);if(r.state!=='issued')throw Error('이미 취소된 확인서입니다.');
 actions.showReceipt(id);
 paper(r.category+' 수납 확인서',receiptBody(r,true),'receiptDoc')
};
actions.cancelReceipt=id=>{
 const r=find(id),key=nonce();
 formLayer('수납 확인서 발급 취소',`<p class="note warn">${esc(r.code)} · ${esc(r.name)} · ${won(r.amount)}<br>발급 내역만 취소합니다. 원래 수입 거래는 그대로 남습니다.</p>${field('취소 사유','reason','','area',{required:true,limit:300})}`,
 '발급 취소',async d=>{
  await workDone({op:'cancelReceipt',nonce:key,id,rev:r.rev,reason:d.get('reason')},'발급을 취소했습니다.',false);actions.showReceipt(id)
 })
};
