'use strict';
// Indexed text never leaves this tab. Each incoming revision replaces a record object,
// so its old WeakMap entries can be collected without keeping a second copy of the ledger.
const directIndex=new WeakMap(),identityIndex=new WeakMap();
let relationIndex=new WeakMap(),lastQuery,indexJob;
const folded=value=>String(value||'').toLowerCase().replace(/[\s()‐‑–—-]/g,'');
const fieldText=values=>values.filter(Boolean).map(folded).join('\u0001');
const initialLetters='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
function firstLetters(value){
 return (value||'').replace(/[가-힣]/g,s=>initialLetters[Math.floor((s.charCodeAt(0)-44032)/588)]).replace(/[\s-]/g,'')
}
function searchQuery(value){
 if(lastQuery?.raw===value)return lastQuery;
 const plain=value.normalize('NFC').trim(),q=folded(plain);
 const split=/^([가-힣ㄱ-ㅎ]{1,40})\s+(\d{4})$/.exec(plain);
 const suffix=split?.[2]||(/^\d{4}$/.test(q)?q:'');
 return lastQuery={raw:value,q,suffix,person:split?.[1]||'',initial:/^[ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ]{2,}$/.test(q)}
}
function resetRelations(){
 relationIndex=new WeakMap();lastQuery=null;
 if(indexJob!=null)window.cancelIdleCallback?.(indexJob);
 indexJob=null
}
function prepareSearch(){
 if(!window.requestIdleCallback||rows('member').length<500)return;
 const people=rows('member');let next=0;
 function slice(budget){
  if(people!==rows('member'))return;
  const limit=Math.min(people.length,next+900);
  while(next<limit&&budget.timeRemaining()>2){
   const r=people[next++];if(!directIndex.has(r))recordText(r)
  }
  indexJob=next<people.length?window.requestIdleCallback(slice):null
 }
 indexJob=window.requestIdleCallback(slice)
}
function recordText(r){
 let key=directIndex.get(r);
 if(key===undefined){
  key=fieldText([r.code,r.external,r.paperRef,r.name,r.dharma,r.phone,r.land,r.guest,r.address,r.zip,r.groups,r.kumgangGroups?.join(' '),
   r.affiliation,r.addressUnknown?'주소불명':'',r.email,r.category,r.place,r.note,r.accountNumber,r.legacyAccount,r.legacyEventNo,
   r.legacyEventType,r.legacyEventYear,r.intention,r.relation,r.day]);
  if(key.length<=1600)directIndex.set(r,key)
 }
 return key
}
function identityText(r){
 if(!r)return '';
 let key=identityIndex.get(r);
 if(!key){key={name:fieldText([r.name,r.dharma,r.phone,r.land,r.code,r.external]),initial:fieldText([firstLetters(r.name),firstLetters(r.dharma)])};identityIndex.set(r,key)}
 return key
}
function linkedMatch(r,term){
 if(!r.link&&!r.spiritId&&!r.participants?.length)return false;
 let people=relationIndex.get(r);
 if(!people){
  people=[r.link,r.spiritId,...(r.participants||[])].filter(Boolean).map(id=>identityText(find(id))).filter(Boolean);
  relationIndex.set(r,people)
 }
 const key=term.initial?'initial':'name';
 return people.some(x=>x[key].includes(term.q))
}
function phoneEnd(value){
 const digits=value?.replace(/\D/g,'')||'';
 return digits.length>=4?digits.slice(-4):''
}
function byPhone(r,term){
 if(!term.suffix||r.kind!=='member'||phoneEnd(r.phone)!==term.suffix&&phoneEnd(r.land)!==term.suffix)return false;
 if(!term.person)return true;
 return [r.name,r.dharma].some(v=>v&&(v.includes(term.person)||firstLetters(v).includes(term.person)))
}
function directMatch(r,term){
 if(term.person&&byPhone(r,term))return true;
 return term.initial?identityText(r).initial.includes(term.q):recordText(r).includes(term.q)
}
function includes(row,needle,direct=false){
 if(!needle)return true;
 const term=searchQuery(needle);
 return term.q!==''&&(directMatch(row,term)||!direct&&linkedMatch(row,term))
}
function matchPeople(kind,q,limit,ok=()=>true,suffixOnly=false){
 if(!q)return [];
 const term=searchQuery(q);if(!term.q)return [];
 const exact=[],phone=[],primary=[],others=[];
 for(const r of rows(kind)){
  if(!ok(r))continue;
  if(term.suffix&&byPhone(r,term)){
   if(phone.length<limit)phone.push(r);
   if(suffixOnly&&phone.length>=limit)break;
   continue
  }
  if(suffixOnly&&term.suffix)continue;
  if(directMatch(r,term)){
   if(!term.initial&&[r.name,r.code,r.dharma,r.phone,r.land,r.external?.replace(/^sindo:/,'')].some(v=>v&&folded(v)===term.q)){
    exact.push(r);if(exact.length>=limit)break
   }else if(primary.length<limit)primary.push(r)
  }else if(exact.length+primary.length+others.length<limit&&linkedMatch(r,term))others.push(r)
 }
 return [...exact,...phone,...primary,...others].slice(0,limit)
}
function suggestions(input){
 return input.id==='counterFind'?$('#counterMatches'):input.id==='lookup'?$('#hits'):input.closest('.lookup')?.querySelector('.matches')
}
function updateSuggestions(input){
 const box=suggestions(input);if(!box)return;
 input.setAttribute('aria-expanded',String(!box.hidden));input.removeAttribute('aria-activedescendant');
 if(box.hidden)return;
 for(const [i,button] of [...box.querySelectorAll('button')].entries()){
  button.id=input.id+'-result-'+i;button.setAttribute('role','option');button.setAttribute('aria-selected','false')
 }
 box.scrollTop=0
}
function hideSuggestions(input){
 if(!input)return;
 const box=suggestions(input);if(box){box.hidden=true;updateSuggestions(input)}
}
function keyboardLookup(event){
 const input=event.target;if(!input.matches?.('#lookup,#counterFind,[data-picker]'))return false;
 const box=suggestions(input);if(!box||box.hidden)return false;
 if(event.key==='Escape'){event.preventDefault();hideSuggestions(input);return true}
 const items=Array.from(box.querySelectorAll('button'));
 const current=items.findIndex(x=>x.getAttribute('aria-selected')==='true');
 if(event.key==='Enter'){
  if(current<0&&input.id==='lookup')return false;
  event.preventDefault();
  if(current>=0)items[current].click();
  else if(items.length===1)items[0].click();
  else if(items.length)items[0].focus();
  return true
 }
 if(!['ArrowDown','ArrowUp'].includes(event.key)||!items.length)return false;
 event.preventDefault();
 let n=current+(event.key==='ArrowDown'?1:-1);if(n<0)n=items.length-1;if(n>=items.length)n=0;
 items.forEach((b,i)=>b.setAttribute('aria-selected',String(i===n)));
 input.setAttribute('aria-activedescendant',items[n].id);
 items[n].scrollIntoView({block:'nearest'});return true
}

/* A read started when the desk was idle can finish while a name is being typed.
   Keep the query only in this book, page and customer session. Rebuild matches
   from the new rows rather than replaying a selection by position. */
const searchOwners=new WeakMap();
function tagSearchFields(){
 for(const el of document.querySelectorAll('#lookup,#counterFind,#filterTerm')){
  if(!searchOwners.has(el))searchOwners.set(el,{instance:S.instance,page:S.page,customer:S.counter})
 }
}
function sameSearch(el){
 const owner=searchOwners.get(el);
 return owner&&owner.instance===S.instance&&owner.page===S.page&&owner.customer===S.counter&&
  S.connected&&!S.revoked&&!S.status.seat&&!screenEnded
}
let composingSearch=null,redrawSearch=false;
document.addEventListener('compositionstart',e=>{
 if(searchOwners.has(e.target)){composingSearch=e.target;redrawSearch=false}
});
function endSearchInput(e){
 if(e.target!==composingSearch)return;
 const el=composingSearch;composingSearch=null;
 if(redrawSearch){
  redrawSearch=false;
  setTimeout(()=>{if(el.isConnected&&sameSearch(el))draw()},0)
 }
}
document.addEventListener('compositionend',endSearchInput);
document.addEventListener('focusout',endSearchInput);
function searchAtRedraw(){
 const el=searchOwners.has(document.activeElement)?document.activeElement:$('#counterFind');
 if(!el||!sameSearch(el))return;
 if(el===composingSearch){redrawSearch=true;return false}
 const box=el.id==='filterTerm'?null:suggestions(el);
 return {id:el.id,value:el.value,start:el.selectionStart,end:el.selectionEnd,direction:el.selectionDirection,
  active:el===document.activeElement,hidden:box?.hidden}
}
function resumeSearch(q){
 if(!q)return;
 const el=document.getElementById(q.id);if(!el||!sameSearch(el))return;
 if(q.id!=='filterTerm'){
  el.value=q.value;
  if(q.id==='counterFind')findCounterPerson(el);else globalResults(el);
  if(q.hidden)hideSuggestions(el)
 }
 if(!q.active||$('#layer').childElementCount)return;
 el.focus({preventScroll:true});
 if(q.start!=null)el.setSelectionRange(q.start,q.end,q.direction||'none')
}
