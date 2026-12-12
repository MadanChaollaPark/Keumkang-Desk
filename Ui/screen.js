'use strict';
let screenEnded=false,screenWatch=false,screenActive=false;
const screenChannel=token&&'BroadcastChannel' in window?new BroadcastChannel('haeju-screen-'+token.slice(-16)):null;
function endScreen(){
 if(screenEnded)return;
 screenEnded=true;S.dirty=false;
 sessionStorage.removeItem('deskSession');screenChannel?.close();
 db.clear();received.clear();carried.clear();
 document.body.replaceChildren();location.replace('/signed-out.html')
}
function setScreenTimer(n){
 S.status.idleMinutes=n;
 if(!n)screenActive=false
}
if(screenChannel)screenChannel.onmessage=ev=>{
 if(ev.data==='end')endScreen();
 if(ev.data==='revoked')deskRevoked(false);
 if(ev.data?.type==='timer')setScreenTimer(ev.data.minutes);
 if(ev.data==='role'){S.dirty=false;location.reload()}
};
function watchScreen(){
 if(screenWatch)return;screenWatch=true;
 for(const name of ['keydown','pointerdown','wheel','input'])document.addEventListener(name,ev=>{
  if(ev.isTrusted&&!document.hidden)screenActive=true
 },{capture:true,passive:true});
 let busy=false,alerted=false;
 const check=async()=>{
  if(screenEnded||busy||!S.status.idleMinutes)return;
  busy=true;const op=screenActive?'active':'status';screenActive=false;
  try{
   const status=await api('screen',{op});setScreenTimer(status.minutes);
   if(status.minutes&&status.left<=60&&!alerted){
    alerted=true;toast('1분 안에 이 PC의 화면이 자동 로그아웃됩니다. 계속 작업하려면 화면을 클릭하세요.',true)
   }else if(status.left>60)alerted=false
  }catch{}finally{busy=false}
 };
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 setInterval(check,10000)
}
actions.screenOptions=()=>{
 formLayer('이 PC 화면 관리',`<p class="note">화면에서 로그아웃하면 이 PC에 열린 같은 장부의 창이 닫힙니다. 다른 PC의 접수와 주 PC 공유는 계속됩니다.</p>
 <p>다시 열 때는 해주 아이콘을 더블클릭하세요. 자리를 비울 때는 Windows 키와 L을 함께 눌러 컴퓨터도 잠그세요.</p>
 ${select('조작이 없으면 자동 로그아웃','idleMinutes',String(S.status.idleMinutes||0),[['0','사용 안 함'],['5','5분'],['10','10분'],['15','15분'],['30','30분'],['60','1시간']])}
 <p class="hint">이 PC의 이 장부에 적용합니다. 자동 로그아웃 때 저장하지 않은 입력 내용은 사라집니다.</p>
 <button type="button" class="btn dangerText" data-fn="endSession">${ico('logout')}지금 화면 로그아웃</button>`,'시간 설정 저장',async d=>{
  const t=await api('screen',{op:'set',minutes:Number(d.get('idleMinutes'))});setScreenTimer(t.minutes);
  screenChannel?.postMessage({type:'timer',minutes:t.minutes});closeLayer(true);toast(t.minutes?t.minutes+'분 후 자동 로그아웃합니다.':'자동 로그아웃을 껐습니다.')
 })
};
actions.endSession=async()=>{
 if(!confirm('이 PC의 해주 화면에서 로그아웃할까요? 다른 창에서 저장하지 않은 입력 내용도 사라집니다.'))return;
 await api('screen',{op:'end'});screenChannel?.postMessage('end');endScreen()
};
