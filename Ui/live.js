'use strict';
// Offers are kept by a local click handler. No connection settings, login
// values or live results go into storage, URLs or the paired-desk state.
function bindLiveOffer(root,check){
 const launch=root.querySelector('[data-live-offer]');
 if(launch&&check.offer)launch.onclick=()=>showLiveOffer(check)
}
function displaySourceCheck(result,check){
 result.innerHTML=sourceCheckResult(check);bindLiveOffer(result,check);result.scrollIntoView({block:'nearest'})
}
function liveLabel(live){
 return `<p class="note ${live.legacy?'warn':''}"><b>${live.legacy?'기존 금강 방식 · 암호화 안 됨':'보안 연결'}</b>　장부 ${esc(live.code)}<br>
 ${esc(scopeLabel(live.scope))} · ${esc(live.until)}까지 · 주 PC의 해주 종료 또는 로그아웃 시 끝납니다.</p>`
}
function liveChoices(live){
 if(live.desk)return '';
 return `<div class="actions">${S.status.network.hosting?btn('창구 조회 허용 · '+(live.desks?.length||0)+'대','liveShare','screen'):''}${!S.status.bridgeOptions?.saved?btn(S.bridge?'금강에서 다시 읽기':'해주에 가져오기 전 대조','livePreview','refresh','soft'):''}${btn('범위 변경','bridgeConnect','db')}${btn('조회 종료','liveEnd','','subtle')}</div>`
}
function livePanel(){
 const net=S.status.network;
 if(!S.status.admin&&net.client&&!net.viewOnly&&!net.counterOnly&&!net.maskContacts&&net.bookCheck!=='different')return `<section class="panel sourceLine">
 <div class="grow"><h2>주 PC의 금강 원본</h2><p>주 PC에서 이 창구를 허용한 동안만 조회합니다. 금강과 해주 장부를 수정하지 않습니다.</p></div>
 ${btn('금강 실시간 조회','liveDeskStart','db','primary')}</section>`;
 const current=S.status.bridgeOptions?.live;
 if(!S.status.admin||!current)return '';
 return `<section class="panel sourceLine livePanel">
  <div class="grow"><h2>금강 실시간 조회 · 읽기 전용</h2>
  <p>${current.legacy?'암호화 안 됨 · ':''}${esc(current.code)} · ${esc(current.until)}까지<br>해주 장부는 직접 대조해 반영할 때만 바뀝니다.</p></div>
  ${liveChoices(current)}</section>`
}
function showLiveOffer(check){
 const o=check.offer;
 formLayer(o.legacy?'기존 금강 방식으로 연결':'금강 실시간 조회',
  `<p class="note">이 PC의 금강 설정 · 장부 <b>${esc(o.code)}</b><br>${esc(scopeLabel(o.scope))}</p>
  ${o.legacy?`<p class="note warn"><b>이 서버는 연결을 암호화하지 않습니다.</b><br>전송 중 신도·수납 정보가 노출되거나 변조될 수 있고, 서버 신원도 확인할 수 없습니다. 보호된 네트워크에서만 사용하세요. 안전한 경로가 없다면 SQL 백업을 사용하세요.</p>`:''}
  <p>먼저 표 구성과 읽기 권한만 확인합니다. 금강에 쓰지 않으며, 해주에서 입력한 접수와 수납은 해주에만 남습니다.</p>
  <p class="hint">최대 8시간 동안 이 주 PC에서만 조회합니다. 다른 창구는 따로 허용해야 합니다. 자동 확인하지 않으며, 연결 허용은 저장하지 않습니다.</p>
  ${o.legacy?'<label class="agree"><input name="risk" type="checkbox" required>암호화되지 않은 연결의 위험을 이해하고 이 장부의 읽기 전용 조회를 허용합니다.</label>':''}
  <div class="actions">${btn('범위 변경','bridgeConnect','db')}${btn('SQL 백업 열기','bridgeFile','upload')}</div>`,
  '연결하고 표 확인',async(d,form)=>{
    const send=form.querySelector('[type=submit]');send.textContent='표 확인 중…';
    try{
     const result=await api('bridge/live-open',{ticket:o.ticket,confirmRisk:d.has('risk')});
     if(!form.isConnected){
      if(result.live)await api('bridge/live-close',{id:result.live.id});
      return
     }
     if(!result.live){
      showLayer('연결 확인 필요',sourceCheckResult(result.check),btn('닫기','close')+btn('범위 변경','bridgeConnect','db','primary'),'narrow');
      return
     }
     S.status.bridgeOptions.live=result.live;
     if(S.page==='bridge')paintPage();
     showLiveDesk(result.live,result.check)
    }finally{send.textContent='연결하고 표 확인'}
  })
}
actions.liveStart=async()=>{
 const active=S.status.bridgeOptions?.live;
 if(active)return showLiveDesk(active);
 showLayer('금강 실시간 조회','<p id="liveChecking" class="note">이 PC에 설치된 금강의 연결을 확인합니다. 아직 신도와 거래를 읽지 않습니다.</p>');
 const slot=$('#liveChecking');
 const check=await api('bridge/check',{installed:true,scope:S.bridge?.scope||'all'});
 if(!slot.isConnected)return;
 if(check.offer)return showLiveOffer(check);
 showLayer('금강 연결 점검',sourceCheckResult(check),btn('닫기','close')+btn('금강 DB 연결','bridgeConnect','db','primary'),'narrow')
};
function showLiveDesk(live,check){
 showLayer('금강 실시간 조회',`${liveLabel(live)}
  ${liveFindForm(live)}
  ${check?`<details class="advanced"><summary>인식한 표 ${check.tables.length}개 · 연결 점검 내역</summary>${sourceCheckResult(check)}</details>`:''}
  ${!live.desk&&live.large?'<p class="note warn">행 수가 많아 대조 한도인 20만 행을 넘을 수 있습니다. 범위 변경에서 창구 우선 또는 신도·가족·영가를 선택할 수 있습니다.</p>':''}
  ${!live.consistent?'<p class="note warn">일부 표가 읽는 사이에 바뀔 수 있습니다. 입력을 멈춘 후 대조하세요.</p>':''}
  <p>${live.desk?'주 PC를 통해 금강에서 직접 읽었습니다. 새로 입력하는 접수와 수납은 해주에만 저장됩니다.':'해주에 가져오려면 최신 자료를 읽고 대조하세요. 직접 반영할 때까지 해주 장부와 다른 창구에는 변화가 없습니다.'}</p>
  ${liveChoices(live)}`,btn('닫기','close'),'broad','liveFind');
 bindLiveFind(live);watchLiveAccess(live)
}
actions.livePreview=async()=>{
 const live=S.status.bridgeOptions?.live;
 if(!live)return actions.liveStart();
 showLayer('금강 자료 대조',`<div id="liveReading">${liveLabel(live)}<p>금강에서 현재 자료를 읽고 있습니다. 아직 해주에 반영하지 않았습니다.</p></div>`);
 const area=$('#liveReading');
 try{await readBridge('live-preview',{id:live.id},area)}
 catch(e){
  if(!area.isConnected)return;
  area.innerHTML=`<p>해주에는 마지막으로 반영한 자료가 남아 있습니다.</p>${btn('범위 변경','bridgeConnect','db')} ${btn('SQL 백업 열기','bridgeFile','upload')}`;
  problem(e);await refreshBridge()
 }
};
actions.liveEnd=async()=>{
 const live=S.status.bridgeOptions?.live;
 if(live)await api('bridge/live-close',{id:live.id});
 closeLayer(true);await refreshBridge();toast('금강 조회를 종료했습니다. 이미 반영한 자료는 그대로입니다.')
};
