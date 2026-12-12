'use strict';
const proofMoney=value=>BigInt(value||'0').toLocaleString('ko-KR')+'원';
function proofRows(p){
 const d=p.proof;
 const all=[
  ['신도 · 가구',fmt(d.people)+'명 · '+fmt(d.households)+'가구'],
  ['영가 · 복위자 미연결',fmt(d.spirits)+'위 · '+fmt(d.unlinked)+'위']
 ];
 if(p.reviewHeads)all.push(['대주 대조 필요',fmt(p.reviewHeads)+'가구']);
 if(p.scope!=='all')all.push(['읽기 범위',scopeLabel(p.scope)]);
 if(p.scope!=='people'&&p.scope!=='desk')all.push(
  ['이전 회계 · 최근 거래일',fmt(d.ledger)+'건 · '+(d.lastEntry||'날짜 없음')],
  ['금강 삭제 내역',fmt(d.deletedLedger)+'건 · 합계 제외'],
  ['구분된 수입 · 지출',proofMoney(d.income)+' · '+proofMoney(d.expense)]
 );
 if(p.scope!=='people')all.push(
  ['이전 행사 · 최근 시작일',fmt(d.events)+'건 · '+(d.lastEvent||'날짜 없음')],
  ['확인 가능한 미납',fmt(d.pending)+'건 · '+proofMoney(d.due)],
  ['신도 미연결 행사',fmt(d.missing)+'건'],
  ['금액 등 대조 필요',fmt(d.investigate)+'건']
 );
 return all
}
const proofCaption='불러온 원본 전체의 대조용 합계입니다. 금강에서 삭제했거나 날짜와 금액, 입출금 구분 등을 확인해야 하는 건은 합계에서 제외합니다. 이전 거래는 해주 결산에 더하지 않습니다.';
function sourceReport(p){
 if(!p.proof)return '';
 return `<section class="proofBox"><div class="slotStatus"><h3>반영 전 원본 확인</h3><span class="grow"></span><button type="button" class="btn mini" id="printProof">${ico('print')}대조표 인쇄</button></div>
 <dl class="proofNumbers">${proofRows(p).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
 ${p.scope==='people'?'':`<p class="hint">${proofCaption}</p>`}
 ${p.proof.investigate?`<p class="note warn">대조가 필요한 ${fmt(p.proof.investigate)}건은 반영 후 이전 자료 → 금액 대조에서 따로 확인하세요.</p>`:''}
 ${p.proof.lastEntry&&p.proof.lastEntry<offset(S.today,-7)?'<p class="note warn">가장 최근 거래일이 일주일보다 오래전입니다. 최신 백업이 맞는지 확인하세요.</p>':''}
 <h4>잘 아는 가구로 맞는 장부인지 확인하세요</h4>
 <div class="slotFilters"><input type="search" name="proofTerm" placeholder="이름, 불명, 금강 번호, 연락처" aria-label="미리 보기에서 신도 찾기" maxlength="70"><button type="button" class="btn soft" id="findProof">${ico('search')}가구 대조</button></div>
 <div id="proofFound" aria-live="polite"></div></section>`
}
function bindProof(p){
 if(!p.proof)return;
 const term=$('[name=proofTerm]'),button=$('#findProof'),result=$('#proofFound');
 $('#printProof').onclick=()=>paper('금강 자료 대조표',`<p>${esc(p.code)}　${esc(p.format)}　읽은 시각 ${esc(p.at)}　${p.fileId?'파일 지문 '+esc(p.fileId):''}</p>`+
  (!p.live?`<p>SQL 백업 완료 시각　${esc(p.dumpedAt||'표시 없음')}${p.priorDate?'　·　최근 원본 기준 '+esc(p.priorDate):''}
   ${p.earlier?'<br><b>더 오래된 사본입니다. 최신 백업인지 대조하세요.</b>':''}${p.incomplete?'<br><b>백업 완료 표시가 없습니다. 파일의 완전성을 확인하세요.</b>':''}</p>`:'')+
  gridPrint(['반영 전','원본에서 확인한 값'],proofRows(p))+
  `<p>${proofCaption}</p><p>예정 내역　추가 ${fmt(p.added)}건　갱신 ${fmt(p.updated)}건　보류 ${fmt(p.held+p.skipped)}건　원본에 없음 ${fmt(p.absent)}건</p><p>□ 같은 장부　　□ 가구 두 곳　　□ 최근 입금 날짜와 금액　　□ 기존 미납 내역</p><p>대조자 __________________　　 확인일 __________________</p>`,'listprint');
 term.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();button.click()}};
 button.onclick=async()=>{
  button.disabled=true;result.textContent='가구를 찾고 있습니다…';
  try{
   const q=term.value;
   const d=await api('bridge/inspect',{ticket:p.ticket,term:q});
   if(q!==term.value){result.textContent='검색어가 바뀌었습니다. 다시 대조하세요.';return}
   result.innerHTML=d.found.map(x=>`<article class="proofHit"><b>${esc(x.name)} ${esc(x.dharma)}</b>　${esc(x.external?.replace('sindo:',''))} ${x.phoneEnd?'· 끝자리 '+esc(x.phoneEnd):''}
    <p>대주 ${esc(x.head)}　·　가족 포함 ${fmt(x.people)}명　·　영가 ${fmt(x.spirits)}위</p>
    ${p.scope==='people'?'':`<p>가구 합계　행사 ${fmt(x.events)}건　미납 ${proofMoney(x.due)}　최근 거래 ${p.scope==='desk'?'대조 제외':esc(x.lastEntry||'없음')}　대조 필요 ${fmt(x.investigate)}건</p>`}</article>`).join('')||
      '<p class="hint">이 원본에서 신도를 찾지 못했습니다. 이전의 이름이나 번호도 확인하세요.</p>';
   if(d.more)result.insertAdjacentHTML('beforeend','<p class="hint">처음 10명만 표시합니다. 검색어를 더 입력하세요.</p>')
  }catch(e){result.textContent=e.message}finally{button.disabled=false;if(result.isConnected)result.scrollIntoView({block:'nearest'})}
 };
 term.oninput=()=>{result.replaceChildren()}
}
