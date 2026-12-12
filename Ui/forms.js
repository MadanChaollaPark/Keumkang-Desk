'use strict';
let returnFocus,editor=null;
const formTypes={member:'신도',spirit:'영가',request:'기도 · 행사 접수',event:'행사',ledger:'거래',plan:'일정',office:'사찰 정보',memo:'상담 기록'};
const kinds=['기도','축원','연등','인등','영가','천도재','불사','행사','회비','기타'];
const incomes=['시주','불전','동참금','기도','축원','연등','인등','영가','불사','회비','기타 수입'];
const expenses=['공양비','소모품비','행사비','시설 관리','인건비','공과금','기타 지출'];
const paymentWays=['현금','계좌이체','카드','기타'];
const opts=(choices,current)=>choices.map(v=>{const [value,label]=Array.isArray(v)?v:[v,v];return `<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`}).join('');
function field(label,key,value='',type='text',cfg={}){
 const attr=`name="${key}" id="field-${key}" ${cfg.required?'required':''} ${cfg.readonly?'readonly':''} ${cfg.attr||''}`;
 const common=`placeholder="${esc(cfg.placeholder||'')}" maxlength="${cfg.limit||120}"`;
 let input=`<input type="${type}" ${attr} ${common} value="${esc(value)}">`;
 if(type==='area')input=`<textarea ${attr} rows="${cfg.lines||3}" ${common}>${esc(value)}</textarea>`;
 if(type==='select')input=`<select ${attr}>${opts(cfg.list||[],value)}</select>`;
 if(type==='money')input=`<div class="currency"><input type="number" min="${cfg.min??0}" step="1" max="${cfg.max??999999999999}" inputmode="numeric" ${attr} value="${esc(value)}"><span>원</span></div>`;
 return `<label class="field ${cfg.wide?'wide':''}"><span>${label}${cfg.required?'<em>필수</em>':''}</span>${input}${cfg.hint?`<small>${esc(cfg.hint)}</small>`:''}</label>`
}
const select=(label,key,value,list,wide=false)=>field(label,key,value,'select',{list,wide});
const noteField=r=>field('비고','note',r.note,'area',{limit:4000,wide:true,placeholder:'추가로 남길 내용'});
function showLayer(title,body,footer='',cl='',formId=''){
 if(!$('#layer').childElementCount)returnFocus=document.activeElement;
 S.dirty=false;
 $('#shell').inert=true;document.body.classList.add('overlay');
 $('#layer').innerHTML=`<section class="modal ${cl}" role="dialog" aria-modal="true" aria-labelledby="window-title"><div class="modalHead"><h2 id="window-title">${esc(title)}</h2><div>${layoutButtons()}${tool('닫기','close','x')}</div></div><${formId?'form id="'+formId+'"':'div'} class="modalWrap" autocomplete="off"><div class="modalBody">${body}<div class="alert" role="alert" hidden></div></div><footer>${footer||btn('닫기','close')}</footer></${formId?'form':'div'}></section>`;
 const target=$('#layer [autofocus],#layer input:not([type=hidden]):not([readonly]),#layer textarea')||$('#layer [data-fn=close]');target?.focus({preventScroll:true})
}
function closeLayer(force=false){
 if(!$('#layer').childElementCount)return true;
 if(!force&&S.dirty&&!confirm('저장하지 않은 입력 내용이 있습니다. 닫을까요?'))return false;
 const last=$('#layer [data-bridge-ticket]')?.dataset.bridgeTicket;
 if(last)api('bridge/cancel',{ticket:last}).catch(()=>{});
 $('#layer').replaceChildren();document.body.classList.remove('overlay');$('#shell').inert=false;S.dirty=false;editor=null;
 if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});return true
}
actions.close=()=>closeLayer();
function submitButtons(text='저장',icon='check'){return btn('취소','close')+`<button class="btn primary" type="submit">${ico(icon)}${esc(text)}</button>`}
function picker(label,key,kind,value,heads=false,exclude=''){
 let current=find(value);
 return `<div class="field wide lookup"><label for="pick-${key}">${label}</label><div class="picker">
 <input type="hidden" name="${key}" value="${esc(value)}"><input type="text" id="pick-${key}" role="combobox" aria-controls="matches-${key}" aria-expanded="false" aria-autocomplete="list" data-picker="${kind}" data-heads="${heads}" data-exclude="${exclude}" value="${current?esc(current.name+' · '+current.code):''}" placeholder="이름, 번호 또는 연락처로 찾아서 선택" autocomplete="off">
 ${tool('선택 지우기','clearPicker','x',key)}</div><div id="matches-${key}" role="listbox" aria-label="${esc(label)} 결과" class="matches" hidden></div></div>`
}
function pickerInput(input){
 const box=input.closest('.lookup'),out=box.querySelector('.matches'),q=input.value.trim();
 box.querySelector('input[type=hidden]').value='';
 if(!q){hideSuggestions(input);return}
 const list=matchPeople(input.dataset.picker,q,10,x=>x.id!==input.dataset.exclude && (input.dataset.heads!=='true'||!x.link));
 out.innerHTML=list.map(r=>`<button type="button" data-fn="choose" data-arg="${r.id}"><b>${esc(r.name)}</b><span>${esc(r.dharma)} · ${esc(r.phone||r.code)} ${esc(r.address||'')}</span></button>`).join('')||'<p>일치하는 기록이 없습니다. 이름을 직접 입력할 수도 있습니다.</p>';out.hidden=false;updateSuggestions(input)
}
actions.clearPicker=key=>{let input=$('#pick-'+key);input.value='';pickerInput(input);input.focus();S.dirty=true};
actions.choose=(id,b)=>{
 const box=b.closest('.lookup'),input=box.querySelector('[data-picker]'),r=find(id);
 input.value=r.name+' · '+r.code;box.querySelector('input[type=hidden]').value=r.id;
 hideSuggestions(input);input.focus({preventScroll:true});
 if(r.kind==='member' && $('#field-guest'))$('#field-guest').value='';
 if(r.kind==='spirit' && $('#record [name=link]') && !$('#record [name=link]').value && find(r.link)){
  const member=find(r.link);$('#record [name=link]').value=r.link;$('#pick-link').value=member.name+' · '+member.code
 }
 S.dirty=true
};
function selectEvent(id){
 const e=find(id);updateSlotHint(e);if(!e)return;
 const form=$('#record');for(const key of ['name','category','end','amount'])if(form.elements[key])form.elements[key].value=e[key]||'';
 if(e.day>S.today)form.elements.day.value=e.day;
 if(e.end && e.end<S.today)form.elements.day.value=e.day;
}
function ledgerCategories(flow){
 if(editor?.kind!=='ledger' || editor.requestId)return;
 $('#field-category').innerHTML=opts(accountOptions(flow),'')
}
function edit(kind,v={}){
 if(!v)return;
 const isNew=!v.id,req=kind==='request';
 if(kind==='income'||kind==='expense'){v={flow:kind==='income'?'in':'out',...v};kind='ledger'}
 const r={kind,...v};editor=r;
 let title=formTypes[kind]+(kind==='office'||req&&isNew?'':isNew?' 등록':' 수정');
 if(kind==='ledger')title=r.requestId?'미납금 입금':r.flow==='out'?'지출 입력':'수입 입력';
 let html='',submit='저장';
 const personLink=(caption='신청자')=>picker(caption+' 찾기','link','member',r.link)+field(caption+' 직접 입력','guest',r.guest,'text',{wide:true,placeholder:'등록된 신도가 아닐 때 이름 입력'});
 if(kind==='member'||kind==='spirit'){
  const spirit=kind==='spirit';
  if(!spirit && r.link && !r.id)title='가족 등록';
  html=field(spirit?'영가명':'이름','name',r.name,'text',{required:true})+field('불명','dharma',r.dharma);
  if(!spirit)html+=field('휴대전화','phone',r.phone,'tel',{limit:40,placeholder:'010-0000-0000'})+field('집 전화','land',r.land,'tel',{limit:40});
  html+=field(spirit?'기일':'생년월일','day',r.day,'text',{placeholder:'YYYY-MM-DD',limit:10,attr:'inputmode="numeric"'})+
       select('달력 구분','calendar',r.calendar||'양력',['양력','음력','윤달','미확인']);
  if(spirit)html+=field('본관','category',r.category)+field('위패 위치','place',r.place)+personLink('복위자')+field('복위자와의 관계','relation',r.relation,'text',{wide:true});
  else html+=select('성별','category',r.category||'',[['','미입력'],'여','남'])+
    select('신도 구분','affiliation',r.affiliation||'',[['','미입력'],'신도','비신도'])+
    field('우편번호','zip',r.zip,'text',{limit:15})+field('주소','address',r.address,'text',{limit:400,wide:true})+
    `<label class="wide singleCheck"><input type="checkbox" name="addressUnknown" ${r.addressUnknown?'checked':''}>주소불명 · 우편 명단에서 제외</label>`+
    picker('가족으로 연결할 대주 (선택)','link','member',r.link,true,r.id||'')+
    field('대주와의 관계','relation',r.relation,'text',{wide:true,placeholder:'대주를 선택한 경우 배우자, 자녀 등 입력'});
  html+=field(spirit?'매년 제사일 (별도)':'매년 생일 (별도)','annual',r.annual,'text',{limit:5,placeholder:'MM-DD',hint:'다른 날에 챙기거나 연도를 모를 때 입력'})+
    select('별도 날짜 구분','annualCalendar',r.annualCalendar||r.calendar||'양력',['양력','음력','윤달','미확인']);
  if(!spirit)html+=memberExtras(r);
  html+=noteField(r)
 }
 if(kind==='memo'){
  const subject=find(r.link);
  html=`<p class="note wide">${esc(subject?.name)} · ${esc(subject?.code)}　주 PC에서만 볼 수 있습니다.</p>`+
   field('기록 제목','name',r.name,'text',{required:true,wide:true})+select('구분','category',r.category||'상담',['상담','방문','전화','심방','기타'])+
   field('기록일','day',r.day||S.today,'date',{required:true})+field('다음 연락일 (선택)','end',r.end,'date',{wide:true})+
   field('상담 내용','note',r.note,'area',{required:true,limit:4000,wide:true,lines:5});
 }
 const openPayment=kind==='ledger'&&r.requestId?find(r.requestId):null;
 const observed=openPayment?{requestRev:openPayment.rev,expectedDue:balance(openPayment)}:{};
 const lockApplicant=req&&!isNew&&(r.originId||paid(r)>0);
 if(req||kind==='event'){
  if(req)html+=(lockApplicant?`<div class="note wide" id="paidApplicant">신청자　<b>${esc(person(r))}</b><br>수납 또는 이전 장부와 연결되어 신청자를 변경할 수 없습니다.</div>`:personLink())+
   `<label class="field wide"><span>등록된 행사 선택</span><select name="eventId" id="eventInput">${opts([['','별도 접수 · 직접 입력'],...rows('event').map(e=>[e.id,e.name+' · '+e.day])],r.eventId)}</select></label>`;
  html+=field(req?'접수 내용':'행사명','name',r.name,'text',{required:true,placeholder:'예: 백일기도'})+
   select('구분','category',r.category||'기도',kinds)+
   field(req?'접수일':'시작일','day',r.day||S.today,'date',{required:true})+field('종료일','end',r.end,'date')+
   field(req?'동참금':'기준 금액','amount',r.amount??0,'money',{required:true,readonly:!!r.originId})+
   field(req?'등번호 / 위패 번호':'장소','place',r.place);
  if(!req)html+=numberRangeFields(r);
  if(req && isNew)html+=field('지금 받은 금액','paid',0,'money',{required:true,hint:'나머지는 미납으로 관리됩니다.'})+select('입금 수단','method','현금',paymentWays);
  if(req)html+=picker('관련 영가 (선택)','spiritId','spirit',r.spiritId)+field('축원 내용','intention',r.intention,'area',{wide:true,limit:1200,placeholder:'축원문에 넣을 내용을 적어 주세요.'});
  html+=noteField(r);submit=req&&isNew?'접수 저장':'저장'
 }
 if(kind==='ledger'){
  const base=openPayment;
  if(base){
   html=`${priorPaymentNote(base)}<div class="note wide">${esc(person(base))} · ${esc(base.name)}<br>남은 금액 <b>${won(balance(base))}</b></div>`;submit='입금 저장'
  }else html=select('입출금','flow',r.flow||'in',[['in','수입'],['out','지출']])+select('계정과목','category',r.category||'',accountOptions(r.flow))+
     field('거래 내용','name',r.name,'text',{required:true,wide:true,placeholder:'예: 대웅전 시주'})+personLink('신도 / 거래처');
  html+=field('금액','amount',r.amount,'money',{required:true,min:1,max:base?balance(base):undefined})+field('거래일','day',S.today,'date',{required:true})+
   select('입금 수단','method',r.method||'현금',paymentWays,true)+noteField(r)
 }
 if(kind==='plan')html=field('일정명','name',r.name,'text',{required:true,wide:true})+field('날짜','day',r.day||(S.page==='plan'?S.picked:S.today),'date',{required:true})+
   field('시간','time',r.time,'time')+field('장소','place',r.place,'text',{wide:true})+noteField(r);
 if(kind==='office')html=field('사찰명','name',r.name,'text',{required:true,wide:true})+field('전화번호','phone',r.phone,'tel',{wide:true})+field('주소','address',r.address,'text',{wide:true,limit:400})+
  '<p class="wide hint">사찰 정보는 인쇄물에 사용됩니다.</p>';
 if(kind==='ledger'&&latestClosing())html='<p class="note wide">'+esc(latestClosing().day)+'까지 마감했습니다. 이후 날짜만 입력할 수 있습니다.</p>'+html;
 showLayer(title,`<div class="formgrid">${html}</div>`,submitButtons(submit),'','record');
 const form=$('#record'),requestNonce=nonce(),formBook=S.instance;let workingDay=S.today;
 if(kind==='member')reviewContactChanges(form,!isNew);
 if(req)updateSlotHint(find(r.eventId));
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  const submit=form.querySelector('[type=submit]');if(submit.disabled)return;submit.disabled=true;
  try{
    const fields=Object.fromEntries(new FormData(form));
    for(const t of form.querySelectorAll('[data-picker]')){
      const target=t.closest('.lookup').querySelector('[type=hidden]');
      if(!target.value && t.value.trim()){
        if(!(target.name==='link' && fields.guest))throw Error('검색한 항목을 목록에서 선택하세요. 미등록 신도라면 검색어를 지우고 직접 입력해 주세요.')
      }
    }
    const paid=Number(fields.paid||0);delete fields.paid;
    if(kind==='ledger'&&fields.category?.startsWith('#')){
     const code=fields.category.slice(1),account=rows('account').find(x=>x.accountNumber===code);
     if(!account)throw Error('계정과목을 확인하세요.');
     fields.accountNumber=code;fields.category=account.name
    }
    if('amount' in fields)fields.amount=Number(fields.amount);
    if(kind==='event')for(const key of ['numberFrom','numberTo'])fields[key]=fields[key]?Number(fields[key]):null;
    if(fields.day&&/^\d{8}$/.test(fields.day))fields.day=fields.day.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
    if(fields.link&&fields.guest)throw Error('신도 선택과 이름 직접 입력 중 한 가지를 사용하세요.');
    if(kind==='member' && !fields.link)fields.relation='대주';
    if(kind==='member')for(const key of ['allowText','allowPost','allowMail','addressUnknown'])fields[key]=form.elements[key].checked||null;
    const row={...r,...fields};
    let allowDuplicate=false;
    if(kind==='member'&&potentialDuplicate(row)){
      allowDuplicate=confirm('같은 이름과 휴대전화로 등록된 신도가 있습니다. 다른 분임을 확인하셨나요? 확인을 누르면 별도로 등록합니다.');
      if(!allowDuplicate)return;
    }
    if(kind==='request' && paid>row.amount)throw Error('동참금보다 큰 금액을 받을 수 없습니다.');
    const tracked=isNew&&(req||kind==='ledger');
    let similarRev;
    if(tracked&&!row.requestId&&row.amount>0){
     await sync();
     if(!form.isConnected)return;
     if(S.instance!==formBook)throw Error('열려 있는 장부가 바뀌었습니다. 저장하지 않았습니다. 장부와 신청자를 다시 확인하세요.');
     const related=similarEntries(row);
     if(related.length){
      const codes=related.slice(0,4).map(x=>x.code).join(', ');
      if(!confirm(`${row.day} · ${row.name} · ${won(row.amount)}\n같은 내용과 금액의 내역이 ${fmt(related.length)}건 있습니다.\n${codes}\n\n실제로 별개인 건만 추가하세요. 새 건으로 저장할까요?`))return;
      similarRev=related[0].rev
     }
    }
    const operation={op:'save',row,nonce:requestNonce,allowDuplicate,paid,similarRev,method:fields.method,
      day:tracked?workingDay:S.today,workingDay:tracked?workingDay:undefined,...observed};
    const result=tracked?await verifiedEntry(form,operation):await api('save',operation);
    if(!result)return;
    if(!form.isConnected){toast('저장을 확인했습니다. '+result.code);return}
    closeLayer(true);
    try{await sync(true);draw()}catch{toast('저장 완료 · '+result.code+'　새로 고침 후 원장을 확인하세요.');return}
    toast((result.repeated?'이미 처리했습니다. ':'저장했습니다. ')+result.code);
    if(result.voided)return;
    if(kind==='member'&&isNew&&S.page==='counter')actions.counterChoose(result.id);
    else if(kind!=='office')details(result.id)
  }catch(e){
   if(e.status===412&&form.isConnected){
    try{
     await sync(true);
     if(form.isConnected){workingDay=S.today;reviewNewDay(form,workingDay,req)}
    }catch{problem(Error('주 PC에서 오늘 날짜를 확인할 수 없습니다. 연결 후 다시 확인하세요.'));return}
   }
   problem(e)
  }finally{submit.disabled=false}
 })
}
function voidForm(r){
 if(!r)return;
 showLayer('내역 취소',`<p class="note warn">${esc(r.name)} · ${esc(r.code)}<br>취소 후 목록과 합계에서 제외됩니다. 취소 이력은 보관합니다.</p>${field('취소 사유','reason','','area',{required:true,limit:300})}`,submitButtons('취소 처리','trash'),'narrow','voidform');
 $('#voidform').onsubmit=async e=>{
  e.preventDefault();const el=e.currentTarget;const submit=el.querySelector('[type=submit]');submit.disabled=true;
  try{await api('save',{op:'void',row:r,reason:el.elements.reason.value,nonce:nonce()});closeLayer(true);await sync(true);draw();toast('취소 처리했습니다.')}
  catch(err){problem(err)}finally{submit.disabled=false}
 }
}
function details(id){
 const r=find(id);if(!r)return toast('다른 PC에서 변경된 항목입니다.',true);
 let items=[],extra='',commands=[],right=[],links='';
 const heading=(r.kind==='request'?'접수':labels[r.kind])+' 상세';
 const named=(k,v)=>{if(v)items.push([k,v])};
 const relate=(label,group)=>{
   if(!group.length)return;
   links+=`<h3 class="relTitle">${label} · ${group.length}</h3><div class="relList">${group.slice(0,40).map(x=>`<button type="button" data-fn="detail" data-arg="${x.id}"><b>${esc(x.kind==='request'&&r.kind==='event'?person(x):x.name)}</b><span>${esc([x.relation,x.day,x.amount?won(x.amount):'',x.kind==='request'?(scheduled(x)?'예정 ':'미납 ')+won(balance(x)):''].filter(Boolean).join(' · '))}</span>${ico('right',15)}</button>`).join('')}</div>`;
 };
 if(r.kind==='member'||r.kind==='spirit'){
   named('불명',r.dharma);
   if(r.kind==='member'){
    commands.push(btn('납부 내역','statement','wallet','soft',id));
    named('휴대전화',r.phone);named('집 전화',r.land);named('성별',r.category);named('주소',[r.zip,r.address].filter(Boolean).join(' '));
    named('신도 구분',r.affiliation);if(r.addressUnknown)named('주소 상태','주소불명 · 우편 제외');
    named('금강 모듬',r.kumgangGroups?.join(' / '));named('모임',r.groups);named('등록일',r.since);named('이메일',r.email);named('태어난 시',r.birthTime);
    named('수신 동의',[r.allowPost?'우편':'',r.allowText?'문자':'',r.allowMail?'이메일':''].filter(Boolean).join(' · ')||'선택 없음');
    if(S.status.admin){
      if(household(r).length>1)commands.push(btn('가족 정리','household','people','',id));
      if(rows('ledger').some(x=>x.link===id&&x.flow==='in'))commands.push(btn('수납 확인서','memberReceipt','file','',id));
      commands.push(btn('상담 추가','newMemo','book','',id));
      relate('상담 기록',rows('memo').filter(x=>x.link===id));
    }
    named('생년월일',r.day?[r.day,r.calendar].filter(Boolean).join(' '):null);
    named('가족 관계',r.link?person(r)+' · '+(r.relation||'가족'):'대주');
    if(!r.link)commands.push(btn('가족 추가','family','addUser','',r.id));else relate('대주',[find(r.link)].filter(Boolean));
    commands.push(btn('정기 접수','subscribe','calendar','',id));
    commands.push(btn('영가 추가','spiritFor','lotus','',id),btn('시주','donate','wallet','',id));
    relate('가족',rows('member').filter(x=>x.link===(r.link||id)&&x.id!==id));
    relate('영가',rows('spirit').filter(x=>x.link===id));
    relate('기도 · 행사',rows('request').filter(x=>x.link===id||x.participants?.includes(id)));relate('시주 · 회계',rows('ledger').filter(x=>x.link===id));relate('이전 자료',rows('history').filter(x=>x.link===id));
   }else{
    named('복위자',person(r));named('복위자와의 관계',r.relation);named('본관',r.category);named('기일',r.day?[r.day,r.calendar].filter(Boolean).join(' '):null);named('위패 위치',r.place);
    relate('관련 접수',rows('request').filter(x=>x.spiritId===id))
   }
   if(r.annual)named('매년 챙길 날',r.annual+' · '+(r.annualCalendar||'미확인'));
   if(r.day)commands.push(btn('음양력 변환','convertDay','calendar','',r.id));
   if(r.kind==='spirit'){
    const scheduledDays=memorialPlans(id);
    commands.push(btn('49재 · 100재 일정','memorial','calendar','',r.id));
    if(scheduledDays.length)commands.push(btn('등록 재일표 인쇄','printSavedMemorial','print','',r.id));
    relate('재일 일정',scheduledDays)
   }
   right.push(btn('기도 접수','requestFor','plus','primary',id))
 }else{
   named('날짜',r.day);named(r.kind==='memo'?'다음 연락':'종료일',r.end);named('시간',r.time);named('구분',r.category);named(r.kind==='request'?'번호':'장소',r.place);
   if(r.kind==='request'){
    named('신청자',person(r));named('관련 영가',find(r.spiritId)?.name);named('동참금',won(r.amount));named('입금액',won(paid(r)));named(scheduled(r)?'예정 잔액':'미납액',won(balance(r)));named('축원 내용',r.intention);
    if(monthly(r)){named('정기 납부',r.sequence+'회차');commands.push(btn('월별 수납표','monthSheet','calendar','soft',id))}
    if(r.participants)relate('함께 접수한 가족',r.participants.map(find).filter(Boolean));
    if(r.renewedFrom)relate('갱신 전 접수',[find(r.renewedFrom)].filter(Boolean));
    if(r.eventId)relate('등록 행사',[find(r.eventId)].filter(Boolean));
    if(r.originId){
     named('금강 수납분',won(r.openingPaid));named('해주 수납분',won(localPaid(r)));named('미납 대조',r.reviewNote);
     if(find(r.originId)?.sourceHeld)extra+='<p class="note warn">최근 금강 자료에서 이 행사를 확인하지 못해 입금을 보류했습니다. 주 PC의 전환 모드에서 행사 자료를 다시 불러오세요.</p>';
     else if(needsReview(r))extra+='<p class="note warn">이전 접수가 변경되어 입금을 잠시 멈췄습니다. 주 PC에서 미납 대조를 진행하세요.</p>';
     if(S.status.admin&&!find(r.originId)?.sourceHeld)commands.push(btn('미납 대조','reconcile','refresh','',id));
     relate('금강 원본',[find(r.originId)].filter(Boolean))
    }
    if(balance(r)&&!needsReview(r))right.push(btn('입금','pay','coins','primary',id));
    relate('입금 내역',rows('ledger').filter(x=>x.requestId===id))
   }
   if(r.kind==='plan'&&r.spiritId)relate('연결 영가',[find(r.spiritId)].filter(Boolean));
   if(r.kind==='ledger'){
    named('계정 코드',r.accountNumber);named('거래처 / 신도',person(r));named(r.flow==='out'?'지출액':'수입액',won(r.amount));named('결제 수단',r.method);
    if(S.status.admin&&r.flow==='in')commands.push(receiptLink(id));
    if(r.requestId)relate('접수 내역',[find(r.requestId)].filter(Boolean))
   }
   if(r.kind==='history'){
    named('금강 행사번호',r.legacyEventNo);named('행사 분류',r.legacyEventType);named('행사 연도',r.legacyEventYear);
    named('이전 신도',person(r));named('원본 금액',r.amount?won(r.amount):'');named('이전 미납금',r.legacyDue!=null?won(r.legacyDue):'');
    named('이전 수단',r.method);named('입출금',r.flow==='in'?'수입':r.flow==='out'?'지출':null);
    named('계정 코드',r.legacyAccount);named('이전 결산',r.legacyClose);named('금액 대조',r.reviewNote);named('금강 번호',r.external);
    if(r.category==='금강 예산')commands.push(btn('예산 대비 실적','budgets','book','',id));
    if(r.category==='금강 계정과목'&&S.status.admin&&r.flow&&r.legacyAccount)commands.push(btn('해주 계정과목으로 등록','newAccount','book','',id));
    if(carried.has(id))relate('해주에서 이어받은 내역',[carried.get(id)]);
    else if(r.category==='금강 행사 설정'&&S.status.admin)right.push(btn('행사 이어받기','startPrevious','calendar','primary',id));
    else if(canCarry(r))right.push(btn('미납 이어받기','carry','bridge','primary',id));
    else if(r.category==='이전 일정')right.push(btn('일정으로 추가','importAgenda','calendar','primary',id));
    else if(r.category==='이전 축원')commands.push(btn('축원 접수','priorPrayer','plus','',id))
   }
   if(r.kind==='event'){
    named('기준 금액',won(r.amount));const entries=rows('request').filter(x=>x.eventId===id);named('입금 합계',won(exactSum(entries,paid)));named('미납 합계',won(exactSum(entries,currentDue)));if(entries.some(scheduled))named('향후 납부 예정',won(exactSum(entries.filter(scheduled),balance)));
    if(r.originId){
     const m=find(r.originId);named('금강 행사번호',m?.legacyEventNo);
     if(S.status.admin)commands.push(btn('금강 명단 이어받기','previousRoster','bridge','soft',id));
     if(m)relate('금강 행사 설정',[m])
    }
    if(r.numberFrom){
     named('번호 범위',r.numberFrom+' ~ '+r.numberTo);
     named('빈 번호',fmt(r.numberTo-r.numberFrom+1-occupiedNumbers(r).size)+'개');
     commands.push(btn('번호표','slots','grid','soft',id))
    }
    commands.push(btn('일괄 접수','enroll','people','',id),btn('접수 목록','eventList','checklist','',id),btn('축원 · 등표','eventPapers','print','',id));
    relate('접수 내역',sortByPlace(entries));right.push(btn('행사 접수','eventRequest','plus','primary',id))
   }
   if(r.state)commands.push(btn(r.state==='done'?'진행으로 변경':'완료 처리','complete','check','',id));
 }
 if(r.external && r.external.startsWith('sindo:'))named('이전 신도번호',r.external.slice(6));
 named('종이 접수번호',r.paperRef);named('비고',r.note);named('최종 변경',[r.updated,r.author].join(' · '));
 if(r.link&&r.kind!=='member'&&find(r.link))relate('연결 신도',[find(r.link)]);
 if(['spirit','member','request','ledger','event'].includes(r.kind))commands.push(btn(r.kind==='spirit'?'위패 인쇄':r.kind==='request'?'축원문':'인쇄','print','print','',id));
 if(!monthly(r)&&!['ledger','history'].includes(r.kind))right.unshift(btn('수정','edit','edit','',id));
 if(r.kind!=='history' && (r.kind!=='ledger'&&!monthly(r)||S.status.admin))right.unshift(btn('내역 취소','void','','dangerText',id));
 const content=`<div class="summary"><div><small>${esc(r.code)}</small><h2>${esc(r.name)}</h2></div><div>${r.kind==='request'?paymentStatus(r):''}${r.state?stateBadge(r):''}</div></div><dl class="fields">${items.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${commands.length?`<div class="inlineActs">${commands.join('')}</div>`:''}${links}${extra}`;
 showLayer(heading,content,btn('닫기','close')+'<span class="grow"></span>'+right.join(''),'profileModal')
}
Object.assign(actions,{
 detail:details,
 edit:id=>edit(find(id).kind,find(id)),
 family:id=>edit('member',{link:id,address:find(id)?.address,zip:find(id)?.zip,land:find(id)?.land}),
 spiritFor:id=>edit('spirit',{link:id}),
 donate:id=>edit('ledger',{flow:'in',link:id,category:'시주',name:'시주'}),
 requestFor:id=>{const x=find(id);edit('request',x.kind==='spirit'?{link:x.link,guest:x.guest,spiritId:id,category:'영가'}:{link:id})},
 eventRequest:id=>eventRequest(find(id))
})

// An ambiguous network response must lead to a status check. Re-entering a
// changed amount must never stand in for confirmation of the original save.
async function verifiedEntry(form,operation){
 const key=operation.nonce;
 try{await updateCounterWatch('begin',key)}
 catch(e){
  try{S.status=await api('status');counterWatchBanner()}catch{}
  throw Error(e.status===409?e.message:'이 PC에 저장 확인 번호를 남길 수 없어 전송하지 않았습니다. 주 PC 연결을 확인하세요.')
 }
 let result;
 try{result=await api('save',operation)}
 catch(e){
  if([400,403,409,412,413,422,426].includes(e.status)){
   try{await updateCounterWatch('dismiss',key,true)}catch{}
   throw e
  }
  if(form.isConnected){
   showLayer('저장 확인 필요',`<p class="note warn">주 PC의 응답을 확인하지 못했습니다. 같은 금액을 새로 입력하지 마세요.</p>
   <p>연결이 돌아오면 마지막 저장 확인에서 원래 요청을 조회하세요. 조회만으로 새 거래가 발생하지 않습니다.</p>`,
    btn('닫기','close')+btn('마지막 저장 확인','lastCounter','search','primary'),'narrow')
  }else counterWatchBanner();
  return null
 }
 try{await updateCounterWatch('confirmed',key,false,result.code)}catch{}
 if(result.repeated&&form.isConnected){await actions.lastCounter();return null}
 return result
}

function reviewNewDay(form,day,request){
 form.querySelector('#dayReview')?.remove();
 form.querySelector('.formgrid').insertAdjacentHTML('afterbegin',`<div class="note warn wide" id="dayReview">
  <b>주 PC 기준 오늘　${esc(day)}</b>
  <p>${request?'접수일은 입력한 날짜를 유지합니다. 지금 받은 금액은 오늘 입금으로 기록합니다.':'현재 입력한 거래일은 그대로입니다. 실제 거래일을 확인하세요.'}</p>
  <button type="button" class="btn" id="useCurrentDay">${request?'접수일':'거래일'}을 오늘로 맞추기</button>
  <label class="agree"><input type="checkbox" id="confirmWorkingDay" required>기록할 날짜를 확인했습니다.</label>
 </div>`);
 const dayField=form.elements.day,checked=$('#confirmWorkingDay');
 $('#useCurrentDay').onclick=()=>{dayField.value=day;checked.checked=false};
 dayField.addEventListener('input',()=>{checked.checked=false})
}
