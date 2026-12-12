'use strict';
const budgetColumns=['구분','계정 코드','과목','예산','실적','실적 − 예산'];
const budgetTable=r=>[flowName(r.flow),r.number||'코드 없음',r.name,r.plan==null?'미편성':precise(r.plan),precise(r.actual),r.plan==null?'—':precise(r.actual-r.plan)];
function annualBudget(year,prior){
 const lines=new Map(),key=(flow,number)=>flow+'|'+(number||'');
 let review=0;
 if(prior){
  for(const r of rows('history')){
   if(r.category!=='금강 예산'||r.budgetYear!==year)continue;
   if(!r.flow||!r.legacyAccount||r.reviewNote){review++;continue}
   const name=key(r.flow,r.legacyAccount);
   if(lines.has(name)){lines.get(name).plan=null;review++;continue}
   lines.set(name,{flow:r.flow,number:r.legacyAccount,name:r.name,plan:BigInt(r.amount),actual:0n,ref:r})
  }
 }else{
  for(const r of rows('account')){
   const plan=r.budgets?.[year];
   lines.set(key(r.flow,r.accountNumber),{flow:r.flow,number:r.accountNumber,name:r.name,plan:plan==null?null:BigInt(plan),actual:0n,ref:r})
  }
 }
 for(const r of rows(prior?'history':'ledger')){
  if(prior&&r.category!=='이전 회계'||r.day&&!r.day.startsWith(year+'-'))continue;
  if(!r.day||r.reviewNote||!r.flow){review++;continue}
  const number=(prior?r.legacyAccount:r.accountNumber)||'';
  const id=key(r.flow,number);
  if(!lines.has(id))lines.set(id,{flow:r.flow,number,name:number?'예산 없는 과목':'계정 코드 미지정',plan:null,actual:0n});
  lines.get(id).actual+=BigInt(r.amount)
 }
 const list=[...lines.values()].filter(x=>x.actual!==0n||x.plan!=null||x.ref?.state==='active')
  .sort((a,b)=>a.flow.localeCompare(b.flow)||Number(!a.number)-Number(!b.number)||byPlace.compare(a.number,b.number));
 const totals=['in','out'].map(flow=>{
  const group=list.filter(r=>r.flow===flow);
  const planned=group.filter(r=>r.plan!=null),other=group.filter(r=>r.plan==null);
  return {flow,plan:exactSum(planned,r=>r.plan),actual:exactSum(planned,r=>r.actual),other:exactSum(other,r=>r.actual),count:planned.length}
 });
 return {list,totals,review}
}
function showAnnualBudget(year,prior){
 const thisYear=Number(S.today.slice(0,4)),years=new Set([year]);
 for(let i=-3;i<=3;i++)years.add(String(thisYear+i));
 for(const r of rows('account'))for(const value of Object.keys(r.budgets||{}))years.add(value);
 for(const r of rows('history')){
  if(r.category==='금강 예산'&&r.budgetYear)years.add(r.budgetYear);
  if(r.category==='이전 회계'&&r.day)years.add(r.day.slice(0,4))
 }
 for(const r of rows('ledger'))if(r.day)years.add(r.day.slice(0,4));
 const {list,totals,review}=annualBudget(year,prior);
 const editable=!prior&&S.status.admin&&!(latestClosing()?.day>=year+'-12-31');
 const title=(prior?'금강':'해주')+'　'+year+'년 예산 대비 실적';
 const caption=prior?`금강에서 읽은 자료만 표시합니다. 삭제된 내역은 제외했습니다. 거래일이 없거나 계정·금액 등 확인이 필요한 ${fmt(review)}건은 합계에서 제외했습니다.`:'해주에서 기록한 거래만 표시합니다. 계정 코드가 없는 창구 수납은 미편성에 포함됩니다.';
 const totalsHead=['구분','예산','편성 과목 실적','미편성 실적','전체 실적'];
 const summarized=totals.map(x=>[flowName(x.flow),x.count?precise(x.plan):'미편성',precise(x.actual),precise(x.other),precise(x.actual+x.other)]);
 const home=`<div class="budgetHead">${select('장부','planSource',prior?'prior':'haeju',[['haeju','해주 장부'],['prior','금강 이전 자료']])}
 ${select('연도','planYear',year,[...years].filter(yr=>/^\d{4}$/.test(yr)).sort().reverse())}</div>`;
 const line=r=>{
  const edit=editable&&r.ref?.state==='active'?btn(r.plan==null?'편성':'변경','planEdit','edit','mini',r.ref.id):
   r.ref?.state==='retired'?badge('중지'):prior&&r.ref?btn('원본','detail','book','mini',r.ref.id):'';
  const over=r.plan!=null&&r.flow==='out'&&r.actual>r.plan;
  return `<tr>${budgetTable(r).map((v,k)=>`<td class="${k>=3?'num':''}">${esc(v)}${k===5&&over?badge('초과','sand'):''}</td>`).join('')}<td>${edit}</td></tr>`
 };
 const lead=prior?'금강의 예산을 해주로 자동 반영하지 않습니다. 이전 회계를 일부만 읽었다면 연간 실적도 일부만 표시됩니다.':
  !S.status.admin?'예산은 주 PC에서 관리합니다.':!editable?'연말까지 마감한 연도입니다. 예산을 변경할 수 없습니다.':'계정과목 옆의 편성을 누르세요. 예산이 0원인 과목과 미편성 과목은 따로 표시됩니다.';
 const pageSize=40,totalPages=Math.max(1,Math.ceil(list.length/pageSize));
 showLayer('예산 대비 실적',home+`<p class="note">${esc(lead)}</p>
 <div class="scroll budgetTotal">${gridPrint(totalsHead,summarized)}</div><p class="hint">${esc(caption)}</p>
 <div class="scroll budgetRows"><table><thead><tr>${budgetColumns.map((s,i)=>`<th class="${i>=3?'num':''}">${s}</th>`).join('')}<th></th></tr></thead><tbody></tbody></table></div>
 ${list.length?'':empty('이 연도에 표시할 과목이 없습니다.','grid',prior?'금강 계정과목·예산·이전 회계 자료와 읽은 범위를 확인하세요.':'계정과목을 등록하면 연간 예산을 편성할 수 있습니다.')}
 <div class="pagebar" id="budgetPages"></div>`,
 btn('닫기','close')+'<span class="grow"></span>'+(!prior&&S.status.admin?btn('계정과목','accounts','grid'):'')+
 (list.length?'<button type="button" id="planPrint" class="btn">'+ico('print')+'인쇄</button>'+(S.status.admin?'<button type="button" id="planExport" class="btn">'+ico('download')+'CSV</button>':''):''),'largeModal');
 const render=n=>{
  $('.budgetRows tbody').innerHTML=list.slice(n*pageSize,(n+1)*pageSize).map(line).join('');
  const controls=$('#budgetPages');
  controls.innerHTML=`<span>${fmt(list.length)}개 과목　·　금액 단위 원</span><span>${n>0?'<button type="button" class="btn mini" id="planPrev">이전</button>':''} ${n+1} / ${totalPages} ${n+1<totalPages?'<button type="button" class="btn mini" id="planNext">다음</button>':''}</span>`;
  if(n>0)$('#planPrev').onclick=()=>render(n-1);
  if(n+1<totalPages)$('#planNext').onclick=()=>render(n+1);
  if(editable)for(const el of $$('.budgetRows [data-fn=planEdit]')){
   const item=list.find(x=>x.ref?.id===el.dataset.arg);
   el.onclick=()=>editPlan(item.ref,year)
  }
 };
 render(0);
 $('#field-planSource').onchange=e=>showAnnualBudget(year,e.target.value==='prior');
 $('#field-planYear').onchange=e=>showAnnualBudget(e.target.value,prior);
 if($('#planPrint'))$('#planPrint').onclick=()=>{
  if(list.length>2500){toast('인쇄할 과목이 2,500개를 넘습니다. 주 PC에서 CSV를 사용하세요.',true);return}
  paper(title,`<p>${esc(caption)}　·　단위 원</p>`+gridPrint(totalsHead,summarized)+gridPrint(budgetColumns,list.map(budgetTable)),'listprint')
 };
 if($('#planExport'))$('#planExport').onclick=()=>{
  const records=list.map(r=>[flowName(r.flow),r.number,r.name,r.plan?.toString()??'',r.actual.toString(),r.plan==null?'':String(r.actual-r.plan)]);
  textFile(csvText([[title],[caption],totalsHead,...summarized,[],budgetColumns,...records]),filename((prior?'금강':'해주')+'_'+year+'_예산')+'.csv','text/csv')
 }
}
actions.budgets=id=>{
 const old=id?find(id):null;
 showAnnualBudget(old?.budgetYear||(book.anchor||S.today).slice(0,4),old?.category==='금강 예산'||isPriorBook())
};
function editPlan(account,year){
 if(!S.status.admin||account?.state!=='active')return;
 const plan=account.budgets?.[year],known=plan!=null;
 const ref=rows('history').filter(r=>r.category==='금강 예산'&&!r.reviewNote&&r.flow===account.flow&&r.legacyAccount===account.accountNumber&&r.budgetYear===year);
 const key=nonce();
 const note=ref.length===1?`<p class="hint">같은 코드의 금강 예산　${esc(ref[0].name)} · ${won(ref[0].amount)}<br>금강 예산은 참고용입니다. 양쪽 장부의 범위를 확인하세요.</p>`:'';
 formLayer(year+'년 예산 '+(known?'변경':'편성'),`<p class="note">${flowName(account.flow)}　${esc(account.accountNumber)} · ${esc(account.name)}${known?'　현재 '+won(plan):''}</p>${note}
 <div class="formgrid">${field('해주 연간 예산','planAmount',known?plan:'','money',{wide:true,required:true})}
 ${known?field('변경 사유','planReason','','text',{required:true,limit:300,wide:true})+'<label class="agree wide"><input type="checkbox" name="removePlan">이 연도의 예산 편성을 해제합니다. 거래는 그대로 유지됩니다.</label>':''}</div>`,
 '예산 저장',async d=>{
  const remove=!!d.get('removePlan');
  await workDone({op:'budget',id:account.id,rev:account.rev,nonce:key,budgetYear:year,mode:remove?'remove':'set',amount:remove?null:Number(d.get('planAmount')),reason:d.get('planReason')},remove?'예산 편성을 해제했습니다.':'예산을 저장했습니다.',false);
  showAnnualBudget(year,false)
 });
 if(known)$('[name=removePlan]').onchange=e=>{$('#field-planAmount').disabled=e.target.checked}
}
