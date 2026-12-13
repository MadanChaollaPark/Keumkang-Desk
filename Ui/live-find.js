'use strict';
// The browser keeps one search page only while this private dialog is open.
// No background lookups. Request bodies go to the authenticated desktop API.
function liveFindForm(live){
 return `<section class="liveFind">
  <h3>금강 원본에서 찾기</h3>
  <p class="hint">찾기를 누를 때마다 금강의 현재 자료를 읽습니다. 해주에 저장하지 않습니다.</p>
  <div class="liveBar">
   ${select('조회 기준','liveMode','name',[['name','이름 · 법명'],['phone','전화 끝 4자리'],['number','가구번호'],['spirit','영가명 · 법명']])}
   ${field('검색어','liveTerm','','text',{limit:64,required:true,attr:'autocomplete="off" autofocus',placeholder:'두 글자 이상 입력'})}
   <button type="submit" class="btn primary">${ico('search')}금강에서 찾기</button>
  </div>
  <div id="liveOutput" role="region" aria-label="금강 조회 결과" aria-live="polite"></div>
 </section>`
}
function liveTime(result){
 return `<div class="liveTime"><b>금강 원본 · 읽기 전용</b> <span>${esc(result.at)} 조회${result.legacy?' · 암호화 안 됨':''}</span></div>
 ${result.consistent?'':'<p class="note warn">조회 도중 일부 표가 바뀔 수 있습니다. 원본을 대조하세요.</p>'}`
}
const livePerson=row=>row.irum||row.daeju||row.yirum||'이름 없음';
const liveSuffix=row=>[...new Set([row.handphone,row.phone1].filter(Boolean))].map(v=>'•••• '+v).join(' / ');
const liveWon=value=>/^\d{1,12}(?:\.0+)?$/.test(value??'')?fmt(Number(value))+'원':(value?'확인 필요':'');
function liveTable(headers,rows){
 return `<div class="scroll liveData"><table><thead><tr>${headers.map(v=>`<th scope="col">${esc(v)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(row=>`<tr>${row.map(value=>`<td>${value?esc(value):'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
function liveSections(result){
 const parts=[];
 const tables={
  sindo1:['가구',['가구번호','대주','전화 끝자리'],r=>[r.mcode,r.daeju,liveSuffix(r)]],
  sindo2:['신도 · 가족',['번호','이름','법명','관계','전화 끝자리'],r=>[r.rcode,r.irum,r.birum,r.ox==='.'?'대주':r.famiry,liveSuffix(r)]],
  youngga:['영가',['영가명','법명','관계','기일 원문'],r=>[r.yirum,r.birum,r.ygwoan,r.ibil]],
  haengsa:['행사 접수',['시작일','행사 · 번호','이름','동참금','미납'],r=>[r.s_date,r.h_title||r.hnum,r.irum,liveWon(r.keum),liveWon(r.misu)]],
  sunab:['수납 기록',['연도','행사 · 번호','이름','입금','미납'],r=>[r.sny,r.h_title||r.hnum,r.irum||r.sname,liveWon(r.ibkeum),liveWon(r.misu)]],
  suib:['입출금',['거래일','구분','이름','항목 · 코드','금액'],r=>[r.nalja,r.del_gb==='2'?'삭제 내역':('del_gb' in r&&r.del_gb!=='1')?'상태 확인':r.suji==='1'?'수입':r.suji==='2'?'지출':'구분 확인',r.irum,r.snm||r.ghm,liveWon(r.keum)]]
 };
 for(const group of result.groups){
  if(!tables[group.table])continue;
  const [title,headers,project]=tables[group.table];
  parts.push(`<section><h4>${esc(title)} <span>${fmt(group.rows.length)}건${group.more?' 표시 · 일부만 조회':''}</span></h4>
   ${group.rows.length?liveTable(headers,group.rows.map(project)):'<p class="hint">해당 가구의 기록이 없습니다.</p>'}</section>`)
 }
 return parts.join('')
}
function bindLiveFind(live){
 const form=$('#liveFind'),mode=$('#field-liveMode'),term=$('#field-liveTerm'),out=$('#liveOutput'),send=form.querySelector('[type=submit]');
 let revision=0;
 const reset=()=>{
  revision++;out.replaceChildren();form.querySelector('.alert').hidden=true;
  term.placeholder=mode.value==='phone'?'숫자 네 자리':mode.value==='number'?'앞자리 0 포함':'두 글자 이상 입력';
  term.inputMode=mode.value==='phone'?'numeric':'text'
 };
 mode.onchange=()=>{term.value='';reset();term.focus()};term.oninput=reset;
 const run=async payload=>{
  if(send.disabled)return;
  form.querySelector('.alert').hidden=true;
  const at=++revision;
  send.disabled=true;out.innerHTML='<p class="hint">금강에서 확인하는 중…</p>';
  try{
   const data=await api(live.desk?'live-desk':'bridge/live-find',{id:live.id,...payload});
   if(at===revision&&form.isConnected)return data
  }catch(e){
   if(at!==revision||!form.isConnected)return;
   if(live.desk&&e.status===403){closeLayer(true);toast('금강 원본 조회 권한을 확인하세요.',true);return}
   out.innerHTML='<p class="note warn">지금 확인하지 못했습니다. 해주 장부는 그대로입니다. 연결과 조회 시간을 확인한 후 다시 검색하세요.</p>';
   problem(e)
  }finally{send.disabled=false}
 };
 function showHits(result){
  const seen=new Set(),matches=[];
  for(const group of result.groups)for(const row of group.rows){
   const key=JSON.stringify([row.mcode,livePerson(row)]);
   if(group.table==='sindo1'&&seen.has(key))continue;
   seen.add(key);matches.push(row)
  }
  out.innerHTML=liveTime(result)+
   (result.groups.some(g=>g.more)?'<p class="note warn">일부 결과만 표시합니다. 가구번호나 전화 끝자리로 범위를 좁히세요.</p>':'')+
   (matches.length?`<div class="liveHits">${matches.map((r,i)=>`<button type="button" data-live-index="${i}">
    <span><b>${esc(livePerson(r))}</b> ${esc([r.birum,r.famiry||r.ygwoan||(r.daeju?'대주':'')].filter(Boolean).join(' · '))}</span>
    <span>가구 ${esc(r.mcode)}</span><span>${esc(liveSuffix(r))}</span><span>가구 보기 ${ico('right',16)}</span></button>`).join('')}</div>`:
    '<p class="note">일치하는 금강 자료가 없습니다. 조회 기준과 띄어쓰기를 확인하세요.</p>');
  out.querySelectorAll('[data-live-index]').forEach(button=>button.onclick=()=>family(matches[Number(button.dataset.liveIndex)]))
 }
 async function family(hit){
  const result=await run({mode:'family',pick:hit.pick});if(!result)return;
  out.innerHTML=liveTime(result)+`<div class="liveHeading"><h3>가구 ${esc(hit.mcode)} · ${esc(livePerson(hit))}</h3>
   <button class="btn soft" type="button" id="liveReload">${ico('refresh')}원본 다시 조회</button></div>
   <p class="hint">${esc(scopeLabel(live.scope))} · 가구번호로 연결된 표만 표시합니다. 행사·수납·입출금이 겹칠 수 있습니다. 합산하거나 중복 수납하지 마세요.</p>
   ${liveSections(result)}<button type="button" class="btn" id="liveAgain">검색 결과 다시 찾기</button>`;
  $('#liveReload').onclick=()=>family(hit);$('#liveAgain').onclick=()=>form.requestSubmit();
  out.querySelector('.liveTime').scrollIntoView({block:'start'})
 }
 form.onsubmit=async e=>{
  e.preventDefault();
  const result=await run({mode:mode.value,term:term.value});if(result)showHits(result)
 }
}
