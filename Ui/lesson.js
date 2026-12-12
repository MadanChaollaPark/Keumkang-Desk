'use strict';
// Guided practice uses the normal counter and its actual save path in the
// separate sample profile. Never infer the profile from a URL or a button.
function lesson(){
 return S.status.demo&&S.page==='counter'&&S.lesson?.instance===S.instance?S.lesson:null
}
function lessonButton(){
 if(S.status.demo)return btn('창구 연습 시작','startLesson','book','soft');
 return S.status.sandbox?'':btn('창구 연습','explainLesson','book')
}
actions.explainLesson=()=>{
 if(S.status.demo||S.status.sandbox)return;
 showLayer('창구 연습',`<p class="note">새 창에서 가상 신도와 연습용 장부로 진행합니다. 실제 이름이나 전화번호는 입력하지 마세요.</p>
 <div class="how"><h3>접수와 나머지 금액 받기</h3><ol>
  <li>연습 전화번호 끝자리로 신청자를 찾습니다.</li>
  <li>10만 원 중 오늘 받은 3만 원만 기록합니다.</li>
  <li>같은 분을 다시 찾아 나머지 7만 원을 받습니다.</li>
 </ol><p>연습이 끝나면 <b>연습용 자료</b> 탭을 닫고 이 화면으로 돌아오세요.</p></div>`,
 btn('닫기','close')+btn('연습 장부 따로 열기','openLesson','right','primary'))
};
actions.openLesson=async()=>{
 if(S.status.demo||S.status.sandbox)return;
 await api('practice-counter',{});closeLayer(true);toast('새 창에 연습용 장부를 엽니다. 이 화면은 실제 장부입니다.')
};
function prepareLesson(){
 if(!S.status.demo||!S.connected||S.page!=='counter')return false;
 if(S.status.counterWatch?.pending){
  toast('미처 확인하지 못한 연습 내역이 있습니다. 마지막 저장 확인을 먼저 누르세요.',true);return false
 }
 const member=rows('member').find(r=>r.name==='김서윤'&&r.phone?.replace(/\D/g,'')==='01000001000');
 if(!member){toast('연습용 김서윤 신도를 찾지 못했습니다. 실제 개인정보는 입력하지 마세요.',true);return false}
 const names=new Set(rows('request').filter(r=>r.link===member.id).map(r=>r.name));
 let n=1;while(names.has('창구 연습 '+n))n++;
 S.lesson={instance:S.instance,id:member.id,title:'창구 연습 '+n,request:'',paid:false};
 return true
}
actions.startLesson=()=>{
 if(!S.status.demo||!closeLayer())return;
 S.lesson=null;go('counter');if(prepareLesson())paintPage();$('#counterFind')?.focus({preventScroll:true})
};
actions.stopLesson=()=>{
 if(!S.status.demo||!closeLayer())return;
 S.lesson=null;go('counter');toast('현재 연습용 장부입니다. 실제 업무는 이 탭을 닫고 원래 화면에서 진행하세요.')
};
function lessonBanner(step,title,body,controls=''){
 return `<aside class="lesson" role="status"><div><span>창구 연습　${esc(step)}</span><h3>${esc(title)}</h3><p>${esc(body)}</p></div>${controls}</aside>`
}
function lessonGuide(person,done){
 const l=lesson();if(!l)return '';
 const stop=btn('안내 끄기','stopLesson','x');
 if(l.paid)return lessonBanner('완료','3만 원과 7만 원을 받아 미납금이 없습니다.','수입 10만 원이 연습 장부에 자동으로 기록됐습니다. 회계에 또 입력하지 마세요. 실제 업무를 시작하려면 이 연습 탭을 닫으세요.',
   `<div class="actions">${btn('다시 연습','startLesson','refresh','soft')}${stop}</div>`);
 if(done&&l.request)return lessonBanner('4 / 6','받은 돈 3만 원과 미납금 7만 원을 확인하세요.','‘다음 분 접수’를 누르세요. 같은 분이 나중에 다시 오신 상황을 연습합니다.',stop);
 if(!person)return lessonBanner(l.request?'5 / 6':'1 / 6',l.request?'김서윤 님을 다시 찾으세요.':'숫자 1000을 입력하고 김서윤 님을 누르세요.',
  l.request?'전화번호 끝자리 1000으로 찾으세요. 이번에는 남은 7만 원을 받습니다.':'연습용 자료입니다. 실제 이름이나 전화번호는 입력하지 마세요.',stop);
 if(person.id!==l.id)return lessonBanner('다시 찾기','다른 분을 선택했습니다.','‘다른 분 찾기’를 누르고 김서윤 님과 전화 끝번호 1000을 확인하세요.',stop);
 if(l.request)return lessonBanner('5 / 6','아래 ‘'+l.title+'’ 옆의 입금을 누르세요.','남은 7만 원만 받습니다. 새로 접수하면 안 됩니다.',stop);
 return lessonBanner('2 / 6','신청자를 확인하고 ‘기도 · 행사 접수’를 누르세요.','김서윤 님, 전화 끝번호 1000이 맞는지 확인하세요.',stop)
}
function lessonEntry(member,mode,target){
 const l=lesson();if(!l)return '';
 if(l.paid)throw Error('이미 연습을 마쳤습니다. 다시 연습을 눌러 주세요.');
 if(member.id!==l.id)throw Error('다른 분 찾기에서 전화번호 끝자리 1000으로 김서윤 님을 찾아보세요.');
 if(!l.request&&mode!=='join')throw Error('먼저 기도 · 행사 접수를 눌러 주세요.');
 if(l.request&&(mode!=='pay'||target?.id!==l.request))throw Error('‘'+l.title+'’의 미납금 7만 원 옆에 있는 입금을 눌러 주세요.');
 return l.request?lessonBanner('6 / 6','‘미납금 전액’을 누르고 70,000원을 확인하세요.','결제 수단은 현금으로 두고 ‘금액 확인’을 누르세요.'):
  lessonBanner('3 / 6','동참금에 100000을 입력하고 ‘3만 원’을 누르세요.','나머지는 그대로 두세요. 지금 받은 금액이 30,000원이면 ‘금액 확인’을 누르세요.')
}
function lessonReview(cmd){
 const l=lesson();if(!l)return '';
 if(cmd.id!==l.id||cmd.method!=='현금')throw Error('이번 연습은 김서윤 님, 현금으로 진행합니다.');
 if(!l.request){
  if(cmd.mode!=='join'||cmd.eventId||cmd.name!==l.title||cmd.category!=='기도'||cmd.amount!==100000||cmd.paid!==30000)
   throw Error('직접 입력 · 개별 기도에서 ‘'+l.title+'’, 동참금 100000, 받은 금액 30000을 확인하세요.')
 }else if(cmd.mode!=='pay'||cmd.requestId!==l.request||cmd.due!==70000||cmd.amount!==70000)
  throw Error('남은 70,000원을 전액 입금하세요.');
 return lessonBanner(l.request?'6 / 6':'3 / 6',l.request?'받은 금액 70,000원, 남은 미납 0원':'받은 금액 30,000원, 남은 미납 70,000원',
 '김서윤 님과 금액이 맞으면 확인란에 체크하고 ‘확인하고 저장’을 누르세요. 연습 장부에만 저장합니다.')
}
function lessonSaved(cmd,result){
 const l=lesson();if(!l||cmd.id!==l.id)return;
 if(cmd.mode==='join'&&cmd.name===l.title&&cmd.amount===100000&&cmd.paid===30000)l.request=result.id;
 else if(cmd.mode==='pay'&&cmd.requestId===l.request&&cmd.amount===70000)l.paid=true
}
