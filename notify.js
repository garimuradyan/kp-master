/* Свои уведомления КП Мастер (шаг 7): колокольчик в шапке + push на телефон и компьютер. Без Telegram.
   • Лента событий: пропущенный звонок, новая заявка, мне назначили задачу / сделку, пора ТО, закончился доступ.
   • Под лентой — прежние напоминания (выезды сегодня / завтра, дни рождения) из refreshNotifs().
   • Шестерёнка в колокольчике: какие уведомления присылать push-ом и кнопка «Включить на этом устройстве».
   • Нажатие на уведомление (в колокольчике или push) открывает звонок / сделку / задачи. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  var st={items:[],unread:0,prefs:{},role:'',vapid:''},view='feed',loaded=false,busy=false,remind=false;
  var KINDS=[['call','Пропущенные звонки'],['lead','Новые заявки с сайта'],['chat','Сообщения в чатах'],['assigned','Мне назначили задачу или сделку'],['field','Мастер изменил работы на выезде'],['survey','Мастер прислал осмотр'],['review','Попросить отзыв у клиента'],['review_bad','Плохая оценка клиента'],['purchase','Пришёл товар под сделку'],['confirm','Подтверждение выездов'],['service','Пора ТО у клиента'],['access','Закончился доступ к программе'],['support','Ответы поддержки']];
  var ICON={call:['ti-phone-x','#dc2626'],lead:['ti-world','#16a34a'],chat:['ti-message','#0891b2'],assigned:['ti-checklist','#2563eb'],field:['ti-tool','#7c3aed'],survey:['ti-clipboard-list','#7c3aed'],review:['ti-star','#d97706'],review_bad:['ti-star','#dc2626'],purchase:['ti-truck','#0d9488'],confirm:['ti-calendar-check','#2563eb'],service:['ti-tool','#d97706'],access:['ti-lock','#dc2626'],support:['ti-help','#0d9488'],news:['ti-speakerphone','#2563eb'],security:['ti-shield','#dc2626']};
  var SVG={
    call:'<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/><line x1="23" y1="1" x2="17" y2="7"/><line x1="17" y1="1" x2="23" y2="7"/>',
    lead:'<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    chat:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    assigned:'<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    service:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    survey:'<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="15" y2="16"/>',
    confirm:'<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><polyline points="9 15.5 11 17.5 15 13.5"/>',
    review:'<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    review_bad:'<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    purchase:'<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    field:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    access:'<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    news:'<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
    security:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    support:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'
  };
  function icon(kind){var c=(ICON[kind]||ICON.assigned)[1];return '<div class="notif-icon" style="background:'+c+'1f"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="'+c+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(SVG[kind]||SVG.assigned)+'</svg></div>';}
  function ago(iso){
    var s=Math.max(0,(Date.now()-new Date(iso))/1000);
    if(s<60)return 'только что';if(s<3600)return Math.floor(s/60)+' мин назад';
    if(s<86400)return Math.floor(s/3600)+' ч назад';
    var d=new Date(iso);return d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  }
  function isStaff(){return st.role==='owner'||st.role==='admin'||st.role==='manager';}
  function kinds(){return KINDS.filter(function(k){return k[0]==='access'?st.role==='owner':(k[0]==='call'||k[0]==='lead'||k[0]==='field'||k[0]==='survey'||k[0]==='review'||k[0]==='review_bad'||k[0]==='purchase'||k[0]==='confirm'||k[0]==='chat')?isStaff():true;});}

  /* ── Каркас колокольчика (один раз) ── */
  function frame(){
    var p=document.getElementById('notifPanel');if(!p||p.dataset.kp)return;
    p.dataset.kp='1';
    // панель перерисовывается внутри — щелчок не должен считаться «мимо панели»
    p.addEventListener('click',function(e){e.stopPropagation();});
    p.innerHTML='<div class="notif-panel-header"><span class="np-title">Уведомления</span>'
      +'<span class="np-acts"><span data-kp-click="kpNotifReadAll()">Прочитать все</span>'
      +'<button class="np-gear" data-kp-click="kpNotifView(\'prefs\')" title="Какие уведомления присылать" aria-label="Настройки уведомлений"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button></span></div>'
      +'<div id="notifFeed"></div>'
      +'<div class="np-remind"><div class="np-label">Напоминания</div><div id="notifList"></div></div>';
    if(typeof window._kpOrigRefreshNotifs==='function')window._kpOrigRefreshNotifs();
  }
  function dot(){
    var d=document.getElementById('notifDot');if(!d)return;
    d.style.display=st.unread>0||remind?'':'none';
    d.textContent=st.unread>0?(st.unread>9?'9+':String(st.unread)):'';
    d.classList.toggle('notif-dot-num',st.unread>0);
  }
  function draw(){
    frame();dot();
    var f=document.getElementById('notifFeed'),r=document.querySelector('#notifPanel .np-remind');if(!f)return;
    var acts=document.querySelector('#notifPanel .np-acts>span');
    if(view==='prefs'){if(r)r.style.display='none';if(acts)acts.style.display='none';f.innerHTML=prefsHtml();pushState();return;}
    if(r)r.style.display='';if(acts)acts.style.display=st.unread?'':'none';
    if(!loaded){f.innerHTML='<div class="np-empty">Загрузка…</div>';return;}
    f.innerHTML=st.items.length?st.items.map(function(n){
      return '<div class="notif-item'+(n.read?'':' np-unread')+'" data-kp-click="kpNotifOpen('+Number(n.id)+')">'+icon(n.kind)
        +'<div class="notif-body"><div class="notif-title">'+esc(n.title)+'</div><div class="notif-sub">'+esc(n.body)+'</div><div class="notif-time">'+ago(n.at)+'</div></div></div>';
    }).join(''):'<div class="np-empty">Новых событий нет. Здесь появятся пропущенные звонки, заявки и задачи для вас.</div>';
  }
  async function load(){
    if(!window.sb||!window.currentKeyId||busy)return;busy=true;
    var res=await sb.rpc('kp_notif_list',rpcAuthParams());busy=false;
    if(!ok(res))return;
    st=res.data;loaded=true;draw();
  }

  /* ── Открыть событие ── */
  function openHash(h){
    if(h==='#news'&&typeof kpNewsOpen==='function'){kpNewsOpen();return;}
    if(h==='#support'&&typeof kpSupportChatOpen==='function'){kpSupportChatOpen();return;}
    if(/^#cash/.test(String(h||''))&&typeof kpCashGo==='function'){kpCashGo(h);return;}
    if(/^#survey-\d+$/.test(String(h||''))&&typeof kpSurveyGo==='function'){kpSurveyGo(h);return;}
    if(/^#review-\d+$/.test(String(h||''))&&typeof kpReviewGo==='function'){kpReviewGo(h);return;}
    if(/^#purchase-\d+$/.test(String(h||''))&&typeof kpPurchaseGo==='function'){kpPurchaseGo(h);return;}
    if(h==='#confirm'&&typeof kpConfirmGo==='function'){kpConfirmGo();return;}
    if(/^#accreq-\d+$/.test(String(h||''))&&typeof kpAccReqGo==='function'){kpAccReqGo(h);return;}
    if(/^#empdev-/.test(String(h||''))&&typeof kpEmpDevGo==='function'){kpEmpDevGo(h);return;}
    var m=String(h||'').match(/^#(lead|call|task|chat)-(\d+)$/);if(!m)return;
    var id=Number(m[2]);
    if(m[1]==='lead'){
      if(typeof kpLeadOpen!=='function')return;
      var tries=0;(function go(){
        if((window.historyData||[]).some(function(x){return String(x.id)===String(id);})){kpLeadOpen(id);return;}
        ++tries;
        if(tries===1&&typeof kpLeadPoll==='function')kpLeadPoll(true);
        if(tries===4&&typeof loadUserData==='function')loadUserData();   // сделку передали только что — подтянуть свежий список
        if(tries<20)setTimeout(go,300);else toast('Сделка не найдена — возможно, удалена','error');
      })();
    }else if(m[1]==='call'){location.hash='#call-'+id;}
    else if(m[1]==='chat'){if(typeof kpChatOpen==='function')kpChatOpen(id);else location.hash='#chat-'+id;}
    else if(m[1]==='task'){if(typeof loadTasksFromServer==='function')loadTasksFromServer();if(typeof navTo==='function')navTo('tasks');}
  }
  async function openItem(id){
    var n=st.items.find(function(x){return x.id===id;});
    var p=document.getElementById('notifPanel');if(p)p.classList.remove('open');
    if(n&&!n.read){n.read=true;st.unread=Math.max(0,st.unread-1);dot();sb.rpc('kp_notif_read',Object.assign(rpcAuthParams(),{p_id:id})).then(function(){});}
    if(n)openHash(n.url);
  }
  async function readAll(){
    st.items.forEach(function(n){n.read=true;});st.unread=0;draw();
    var res=await sb.rpc('kp_notif_read',Object.assign(rpcAuthParams(),{p_id:null}));
    if(ok(res)){st.unread=res.data.unread;dot();}
  }

  /* ── Настройки и push ── */
  var isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  var standalone=window.matchMedia&&matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  var pushOK='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
  function prefsHtml(){
    return '<div class="np-prefs"><button class="fin-link" data-kp-click="kpNotifView(\'feed\')">← Назад</button>'
      +'<div class="np-label" style="margin-top:8px">Присылать push-уведомления</div>'
      +kinds().map(function(k){return '<label class="np-row"><span>'+esc(k[1])+'</span><input type="checkbox" '+(st.prefs[k[0]]!==false?'checked':'')
        +' data-kp-change="kpNotifPref(\''+k[0]+'\',this.checked)"></label>';}).join('')
      +'<p class="np-note">В колокольчике события видны всегда — эти галочки только про всплывающие уведомления.</p>'
      +'<div id="npPush"></div></div>';
  }
  async function pushState(){
    var box=document.getElementById('npPush');if(!box)return;
    if(!st.vapid){box.innerHTML='';return;}
    if(isIOS&&!standalone){
      box.innerHTML='<div class="np-warn"><b>iPhone / iPad:</b> уведомления приходят, только если открыть программу с экрана «Домой».<br>'
        +'В Safari нажмите «Поделиться» <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>'
        +' → «На экран «Домой»», откройте КП Мастер с новой иконки и включите уведомления здесь.</div>';return;}
    if(!pushOK){box.innerHTML='<div class="np-warn">Этот браузер не умеет показывать уведомления. Откройте программу в Chrome, Edge, Яндекс.Браузере или Safari.</div>';return;}
    if(Notification.permission==='denied'){box.innerHTML='<div class="np-warn">Уведомления запрещены в настройках браузера. Разрешите их для этого сайта (значок замка слева от адреса) и обновите страницу.</div>';return;}
    var sub=null;try{var reg=await navigator.serviceWorker.getRegistration('/');sub=reg&&await reg.pushManager.getSubscription();}catch(e){}
    box.innerHTML=sub&&Notification.permission==='granted'
      ?'<div class="np-on">✓ Уведомления включены на этом устройстве</div><div class="np-btns"><button class="btn btn-ghost btn-sm" data-kp-click="kpNotifTest()">Проверить</button><button class="btn btn-ghost btn-sm" data-kp-click="kpNotifPushOff()">Выключить</button></div>'
      :'<button class="btn btn-primary btn-sm np-wide" data-kp-click="kpNotifPushOn()">Включить на этом устройстве</button>';
  }
  async function swReg(){
    if(!('serviceWorker' in navigator))return null;
    try{return await navigator.serviceWorker.register('/sw.js',{scope:'/'});}catch(e){return null;}
  }
  function key(b){var s=b.replace(/-/g,'+').replace(/_/g,'/');s+='==='.slice((s.length+3)%4);return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0);});}
  async function pushOn(){
    try{
      var perm=await Notification.requestPermission();
      if(perm!=='granted'){toast('Без разрешения браузера уведомления не придут','error');pushState();return;}
      var reg=await swReg();if(!reg){toast('Браузер не дал включить уведомления','error');return;}
      await navigator.serviceWorker.ready;
      var sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key(st.vapid)});
      var res=await sb.rpc('kp_push_subscribe',Object.assign(rpcAuthParams(),{p_sub:sub.toJSON(),p_ua:navigator.userAgent.slice(0,200)}));
      if(!ok(res)){toast((res&&res.data&&res.data.message)||'Не удалось включить','error');return;}
      toast('Уведомления включены на этом устройстве','success');
    }catch(e){toast('Не удалось включить уведомления: '+(e&&e.message||e),'error');}
    pushState();
  }
  async function pushOff(){
    try{
      var reg=await navigator.serviceWorker.getRegistration('/'),sub=reg&&await reg.pushManager.getSubscription();
      if(sub){await sb.rpc('kp_push_unsubscribe',Object.assign(rpcAuthParams(),{p_endpoint:sub.endpoint}));await sub.unsubscribe();}
      toast('Уведомления на этом устройстве выключены','success');
    }catch(e){}
    pushState();
  }
  // уведомление на этом устройстве прямо из браузера — проверить, что разрешение и показ работают
  async function testLocal(){
    try{var reg=await navigator.serviceWorker.getRegistration('/');
      await reg.showNotification('КП Мастер',{body:'Так будут выглядеть уведомления',icon:'/icon-192.png',badge:'/icon-badge.png',tag:'kp-test'});
    }catch(e){toast('Не получилось показать уведомление','error');}
  }
  async function setPref(k,v){
    st.prefs[k]=v;var o={};o[k]=v;
    var res=await sb.rpc('kp_notif_prefs_save',Object.assign(rpcAuthParams(),{p_prefs:o}));
    if(ok(res))st.prefs=res.data.prefs;else toast('Не удалось сохранить','error');
  }

  /* ── Живое обновление ── */
  var hooked=false;
  async function hookLive(waited){
    if(hooked)return;
    var ch=window.kpLiveChannel;
    if(ch&&typeof ch.on==='function'){hooked=true;ch.on('broadcast',{event:'notif'},onLive);return;}
    var r=typeof getCrmRole==='function'?kpNormRole(getCrmRole()):'';
    var leadsMakesIt=r==='director'||r==='admin'||r==='manager'||r==='accountant';
    if(leadsMakesIt&&waited<20){setTimeout(function(){hookLive(waited+1);},1000);return;}
    // мастеру и складу канал не создаёт никто — открываем сами
    var res=await sb.rpc('kp_live_channel',rpcAuthParams());
    if(!ok(res)||!res.data.channel||typeof sb.channel!=='function')return;
    hooked=true;
    window.kpLiveChannel=sb.channel(res.data.channel,{config:{broadcast:{self:false}}}).on('broadcast',{event:'notif'},onLive).subscribe();
  }
  var ltimer=null;
  function onLive(){clearTimeout(ltimer);ltimer=setTimeout(load,300);}
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&loaded)load();});
  if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',function(e){if(e.data&&e.data.kpOpen){openHash(e.data.kpOpen);load();}});

  // напоминания (выезды, дни рождения) — прежняя функция, но точку на колокольчике ставят только новые события
  setTimeout(function hookOld(){
    if(typeof window.refreshNotifs!=='function'){setTimeout(hookOld,500);return;}
    if(window.refreshNotifs.__kp)return;
    window._kpOrigRefreshNotifs=window.refreshNotifs;
    window.refreshNotifs=function(){frame();var r=window._kpOrigRefreshNotifs.apply(this,arguments);
      var d=document.getElementById('notifDot');remind=!!(d&&d.style.display!=='none');dot();return r;};
    window.refreshNotifs.__kp=true;
    window.clearNotifs=readAll;
  },300);

  // ссылка #lead-… / #task-… при уже открытой программе (#call-… обрабатывает calls.js)
  window.addEventListener('hashchange',function(){
    if(/^#(lead|task)-\d+$/.test(location.hash)){var h=location.hash;history.replaceState(null,'',location.pathname+location.search);openHash(h);}
  });
  var pendingTask=/^#task-\d+$/.test(location.hash)?location.hash:'';
  setTimeout(function wait(){
    if(!(window.currentKeyId&&document.body.dataset.crmRole&&window.sb)){setTimeout(wait,1500);return;}
    frame();load();hookLive(0);
    // если push уже был включён — обновим подписку (браузер иногда меняет её)
    if(pushOK&&Notification.permission==='granted')swReg().then(function(reg){
      if(!reg)return;reg.pushManager.getSubscription().then(function(sub){
        if(sub)sb.rpc('kp_push_subscribe',Object.assign(rpcAuthParams(),{p_sub:sub.toJSON(),p_ua:navigator.userAgent.slice(0,200)})).then(function(){});});});
    if(pendingTask){history.replaceState(null,'',location.pathname+location.search);openHash(pendingTask);}
  },1800);

  Object.assign(window,{kpNotifLoad:load,kpNotifOpen:openItem,kpNotifReadAll:readAll,kpNotifPref:setPref,kpNotifPushOn:pushOn,kpNotifPushOff:pushOff,kpNotifTest:testLocal,
    kpNotifView:function(v){view=v;draw();}});
})();
