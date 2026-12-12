'use strict';
const otherBook=()=>!!S.status.book&&S.status.book.id!=='main';
function bookBanner(){
 return `<div class="noticeLine separateBook">${ico('book',18)}<span class="badge sand">별도 장부</span><b>${esc(S.status.book.name)}</b>
 <span class="grow">기본 장부와 합쳐지지 않습니다.</span>${btn('장부 관리','books','','mini')}</div>`
}
actions.books=async()=>{
 const data=await api('books');
 showLayer('이 PC의 장부 관리',`<p class="note">장부마다 자료, 백업, 연결 설정이 따로 저장됩니다. 금강 장부가 서로 다르거나 해주 백업을 별도로 복원할 때 사용하세요.</p>
 <p>여러 창구가 같은 자료를 쓰려면 주 PC 한 곳만 공유하고 나머지 창구에서는 초대 파일을 여세요.</p>
 <div class="relList bookRows">${data.books.map(b=>`<div class="slotStatus"><b>${esc(b.name)}</b><span class="grow"></span>${b.id===data.current?badge('현재 장부','green'):btn('다른 창에 열기','switchBook','book','mini',b.id)}</div>`).join('')}</div>
 <p class="hint">새 창의 상단에서 장부 이름을 확인하세요. 이미 열어 둔 창과 입력 중인 내역은 그대로 유지됩니다. 한 PC에서 여러 장부를 동시에 공유할 수 없습니다.</p>`,
 btn('닫기','close')+'<span class="grow"></span>'+btn('빈 장부 만들기','newBook','plus','primary'))
};
actions.switchBook=async id=>{
 const data=await api('books',{op:'open',id});closeLayer(true);
 toast(data.opened?data.name+'을 다른 창에 엽니다.':'장부를 확인했습니다.')
};
actions.newBook=target=>{
 formLayer('빈 장부 만들기',`<p class="note warn">현재 장부는 계속 열려 있습니다. 별도 창에서 열리는 빈 장부에 필요한 사본만 불러오세요. 여기에 적은 이름은 장부 구분에만 사용됩니다.</p>
 ${field('장부 이름','name','','text',{limit:24,required:true,placeholder:'예: 외부 백업 확인용'})}
 ${select('새 창에서 할 일','target',target||'setup',[['setup','처음 설정'],['bridge','다른 금강 자료 확인'],['restore','해주 백업 복원']])}`,
 '만들고 열기',async d=>{
  const result=await api('books',{op:'new',name:d.get('name'),target:d.get('target')});
  closeLayer(true);toast(result.opened?result.name+'을 열었습니다. 상단 장부 이름을 확인하세요.':'별도 장부를 만들었습니다.')
 })
};
