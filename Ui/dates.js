'use strict';
const monthCache=new Map(),solarCalendar=new Map(),dayGroups=new Map(),yearGroups=new Map();
S.showDates=true;
async function ensureCalendar(month){
 if(monthCache.has(month))return;
 const m=await api('calendar?month='+encodeURIComponent(month));
 const keys=new Set();
 for(const cell of m.days){
  solarCalendar.set(cell.solar,cell);
  if(cell.solar.startsWith(month))for(const k of annualKeys(cell.solar))keys.add(k)
 }
 monthCache.set(month,keys)
}
function annualKeys(day){
 const keys=['양력'+day.slice(5)],cell=solarCalendar.get(day);
 if(cell?.lunar)keys.push((cell.leap?'윤달':'음력')+cell.lunar.slice(5));
 return keys
}
function anniversaryKey(r){
 const date=r.annual||r.day?.slice(5),calendar=r.annual?r.annualCalendar:r.calendar||'양력';
 return date&&calendar!=='미확인'?calendar+date:null
}
function inThisMonth(r){return monthCache.get(S.today.slice(0,7))?.has(anniversaryKey(r))||false}
function buildDates(){
 dayGroups.clear();yearGroups.clear();
 for(const r of [...rows('plan'),...rows('event')]){
  if(!dayGroups.has(r.day))dayGroups.set(r.day,[]);
  dayGroups.get(r.day).push(r)
 }
 for(const items of dayGroups.values())items.sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
 for(const kind of ['spirit','member'])for(const r of rows(kind)){
  const k=anniversaryKey(r);if(!k)continue;
  if(!yearGroups.has(k))yearGroups.set(k,[]);
  yearGroups.get(k).push(r);
 }
}
function agendaItems(day){
 const list=[...(dayGroups.get(day)||[])];
 if(S.page==='plan'&&S.showDates)for(const k of annualKeys(day))for(const r of yearGroups.get(k)||[]){
  const note=r.kind==='member'?'생일':'기일';
  list.push({id:r.id,kind:r.kind,name:r.name+' · '+note,place:k.slice(0,2)+' '+k.slice(2)+(r.kind==='spirit'?' · 복위 '+person(r):'')})
 }
 return list
}
function moonText(cell){return cell?.lunar?(cell.leap?'윤':'음')+' '+Number(cell.lunar.slice(5,7))+'.'+Number(cell.lunar.slice(8)):''}
function moonCaption(day){
 const value=moonText(solarCalendar.get(day));
 return value?`<em class="moon">${esc(value)}</em>`:''
}
actions.showDates=()=>{S.showDates=!S.showDates;paintPage()};
actions.printMonth=()=>{
 const lines=[];
 for(let day=S.month+'-01';day.startsWith(S.month);day=offset(day,1)){
  for(const r of agendaItems(day))lines.push([day,moonText(solarCalendar.get(day)),r.time||'종일',r.name,r.place||''])
 }
 if(!lines.length)throw Error('이 달에 인쇄할 일정이 없습니다.');
 if(lines.length>2000)throw Error('생일과 기일을 숨겨 인쇄 범위를 줄여 주세요.');
 paper(S.month+' 일정표',gridPrint(['날짜','음력','시간','일정','장소 / 안내'],lines))
};
function dayEntry(row){
 const val=row?.calendar||'양력';
 return `<div class="formgrid">${field('날짜','day',row?.day||S.picked||S.today,'text',{required:true,limit:10,attr:'inputmode="numeric"',placeholder:'YYYY-MM-DD'})}
 ${field('달력 구분','calendar',val,'select',{required:true,list:[['','구분 선택'],'양력','음력','윤달']})}</div>`
}
function dateResult(result){
 return `<dl class="fields dateResult">
 <div><dt>양력</dt><dd>${esc(koreanDate(result.solar))}</dd></div><div><dt>음력</dt><dd>${result.leap?'윤달 ':''}${esc(result.lunar||'변환 범위 밖')}</dd></div>
 ${result.age!=null?`<div><dt>오늘 기준</dt><dd>만 ${fmt(result.age)}세</dd></div>`:''}
 ${result.zodiac?`<div><dt>음력 연도</dt><dd>${esc(result.zodiac)}띠</dd></div>`:''}</dl>`
}
actions.convertDay=id=>{
 const r=find(id);
 formLayer('음양력 변환',`<p class="note">${r?esc(r.name)+' · ':''}기존 장부의 날짜는 바뀌지 않습니다. 윤달은 따로 선택해 주세요.</p>${dayEntry(r)}<div id="converted" role="status"></div>`,'날짜 확인',async(d,form)=>{
  const result=await api('calendar',Object.fromEntries(d));
  if(!form.isConnected)return;
  S.dirty=false;form.querySelector('.alert').hidden=true;
  $('#converted').innerHTML=dateResult(result)+`<div class="inlineActs">${btn('이 날짜의 일정','jumpDay','calendar','soft',result.solar)}</div>`
 },'');
 $('#utility').addEventListener('input',()=>{$('#converted').replaceChildren()})
};
actions.jumpDay=async day=>{
 const month=day.slice(0,7);await ensureCalendar(month);
 go('plan',{picked:day,month})
};
let schedulePrint;
actions.memorial=id=>{
 const r=find(id);
 formLayer('49재 날짜 계산',`<p class="note"><b>${esc(r.name)}</b> · 사망일을 첫날로 계산합니다. 매년 제사일과 다를 수 있으니 사망일과 양력·음력을 확인하세요.</p>${dayEntry(r)}`,
 '재일 미리 보기',async(d,form)=>{
  const values=Object.fromEntries(d),calc=await api('calendar',values);
  if(!form.isConnected)return;
  const group='49:'+r.id+':'+calc.solar;
  const existing=rows('plan').filter(x=>x.series===group);
  schedulePrint={name:r.name,solar:calc.solar,steps:calc.steps,person:person(r)};
  const key=nonce();
  const html=`<p class="note">${esc(r.name)} · 복위 ${esc(person(r))}<br>사망일 ${esc(koreanDate(calc.solar))}부터 일곱째 날마다 계산한 일정입니다.</p>
  <div class="memorialDays">${calc.steps.map(x=>{
   const saved=existing.find(y=>y.sequence===x.no);
   return `<label><input type="checkbox" name="step" value="${x.no}" ${saved?'disabled':'checked'}><b>${esc(x.name)}</b><span>${esc(koreanDate(x.day))}</span><small>${saved?'이미 등록 · '+esc(saved.day):esc(x.lunar)}</small></label>`
  }).join('')}</div>
  <div class="formgrid">${field('시간','time','','time')}${field('장소','place','','text',{limit:140})}${field('일정 메모','reason','','area',{limit:800,wide:true})}</div>
  <div class="inlineActs">${btn('계산한 날짜 인쇄','printMemorial','print')}</div>`;
  formLayer('49재 일정 선택',html,'선택한 재일 추가',async data=>{
   const steps=data.getAll('step').map(Number);
   if(!steps.length)throw Error('등록할 재일을 선택하세요.');
   const payload={op:'memorial',id:r.id,rev:r.rev,nonce:key,...values,steps,time:data.get('time'),place:data.get('place'),reason:data.get('reason')};
   const result=await workDone(payload,steps.length+'개 일정을 추가했습니다.',false);
   await actions.jumpDay(find(result.id).day)
  },'')
 },'')
};
actions.printMemorial=()=>{
 const m=schedulePrint;
 paper('49재 일정표',`<p>영가 ${esc(m.name)}　복위 ${esc(m.person)}　사망일 ${esc(m.solar)}</p>`+
   gridPrint(['재일','양력','음력'],m.steps.map(x=>[x.name,koreanDate(x.day),x.lunar]))+'<p>사망일을 첫날로 계산한 날짜입니다. 확정한 시각과 장소는 일정표를 확인하세요.</p>')
};
