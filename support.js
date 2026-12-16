/* Поддержка (migration_31).
   • Настройки → «Доступ поддержки» (директор, администратор): открыть доступ на 24 часа / 3 дня, закрыть сейчас, история входов.
   • Кабинет владельца сервиса: у компании с открытым доступом кнопка «Войти (поддержка)»; вход временным пропуском P-…,
     сверху красная полоса «Режим поддержки … Выйти». Всё, что делает поддержка, — в журнале компании.
   • «О сервисе» → «Поддержка»: чат с владельцем сервиса (у каждого сотрудника своя переписка); в кабинете — «Обращения». */
(function(){
  'use strict';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function msg(res,def){return(res&&res.data&&res.data.message)||def;}
  function toastMsg(t,k){if(typeof toast==='function')toast(t,k||'success');}
  function rpc(fn,extra){return sb.rpc(fn,Object.assign(rpcAuthParams(),extra||{}));}
  function key(){try{return localStorage.getItem('kp_access_key')||'';}catch(e){return '';}}
  function inSupport(){return key().indexOf('P-')===0;}
  function isAdminCab(){return !!(window.currentKeyData&&currentKeyData.is_admin);}
  function role(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return(r==='superadmin'||r==='director'||!r)?'director':r;}
  function isBoss(){var r=role();return r==='director'||r==='admin';}
  function dt(s){var d=new Date(s);if(isNaN(d))return '';return d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});}
  function nl(s){return esc(s).replace(/\n/g,'<br>');}
  var BACK='kp_support_back';

  /* ── режим поддержки: вход по пропуску P- ── */
  var prevVerify=window.verifyKey;
  window.verifyKey=async function(k,kid,silent){
    if(String(k||'').indexOf('P-')!==0)return prevVerify.apply(this,arguments);
    var res;try{res=await sb.rpc('kp_support_verify',{p_key_id:kid,p_key:k,p_device_id:getDeviceId()});}catch(e){res=null;}
    if(!ok(res)){restoreAdmin('Доступ поддержки закрыт или истёк');return;}
    currentKeyId=res.data.key_data.id;currentKeyData=res.data.key_data;currentEmployeeData=null;
    window.kpSupportUntil=res.data.until;
    showApp();bar();
  };
  var prevLogout=window.doLogout;
  window.doLogout=function(){if(inSupport()){exitSupport();return;}return prevLogout.apply(this,arguments);};

  function bar(){
    var b=document.getElementById('kpSupBar');
    if(!inSupport()){if(b)b.remove();document.body.classList.remove('kp-sup-mode');return;}
    if(!b){b=document.createElement('div');b.id='kpSupBar';b.className='kp-sup-bar';b.setAttribute('role','status');document.body.appendChild(b);}
    document.body.classList.add('kp-sup-mode');
    b.innerHTML='<span><b>Режим поддержки</b> · '+esc((window.currentKeyData&&currentKeyData.master_name)||'')+
      (window.kpSupportUntil?' · до '+esc(dt(kpSupportUntil)):'')+' · все действия видны компании в журнале</span>'+
      '<button class="btn btn-sm" data-kp-click="kpSupportExit()">Выйти</button>';
  }
  function restoreAdmin(note){
    var back=null;try{back=JSON.parse(localStorage.getItem(BACK)||'null');}catch(e){}
    try{localStorage.removeItem(BACK);localStorage.removeItem('kp_employee_id');}catch(e){}
    if(back&&back.key){localStorage.setItem('kp_access_key',back.key);localStorage.setItem('kp_key_id',String(back.id));}
    else{localStorage.removeItem('kp_access_key');localStorage.removeItem('kp_key_id');}
    if(note)try{sessionStorage.setItem('kpSupNote',note);}catch(e){}
    location.reload();
  }
  async function exitSupport(){
    try{await rpc('kp_support_exit');}catch(e){}
    restoreAdmin('');
  }
  async function enter(id){
    var res=await rpc('kp_admin_support_enter',{p_target:id});
    if(!ok(res)){toastMsg(msg(res,'Не удалось войти'),'error');return;}
    try{
      localStorage.setItem(BACK,JSON.stringify({key:key(),id:currentKeyId}));
      localStorage.removeItem('kp_employee_id');
      localStorage.setItem('kp_access_key',res.data.session);localStorage.setItem('kp_key_id',String(id));
    }catch(e){toastMsg('Браузер не дал сохранить вход','error');return;}
    location.reload();
  }

  /* ── кабинет владельца: кнопки «Войти (поддержка)» ── */
  async function decorate(){
    if(!isAdminCab()||inSupport())return;
    var res=await rpc('kp_admin_support_list');if(!ok(res))return;
    var open={};(res.data.open||[]).forEach(function(o){open[o.id]=o.until;});
    document.querySelectorAll('#keysBody tr').forEach(function(tr){
      var b=tr.querySelector('button[data-kp-click^="addDays("]');if(!b)return;
      var id=+String(b.getAttribute('data-kp-click')).replace(/\D+/g,' ').trim().split(' ')[0];
      var old=tr.querySelector('.kp-sup-enter');if(old)old.remove();
      if(!open[id])return;
      b.parentNode.insertAdjacentHTML('afterbegin','<button class="btn btn-sm kp-sup-enter" title="Компания открыла доступ поддержке до '+esc(dt(open[id]))+'" data-kp-click="kpSupportEnter('+id+')">Войти (поддержка)</button> ');
    });
    inbox();
  }

  /* ── Настройки → «Доступ поддержки» ── */
  function settingsCard(){
    var anchor=document.getElementById('auditCard');
    if(!anchor||isAdminCab())return null;
    var c=document.getElementById('kpSupCard');
    if(!c){c=document.createElement('div');c.className='card';c.id='kpSupCard';anchor.parentNode.insertBefore(c,anchor);}
    return c;
  }
  async function renderSettings(){
    var c=settingsCard();if(!c)return;
    if(!isBoss()||inSupport()){c.style.display='none';return;}
    c.style.display='';
    c.innerHTML='<div class="card-title"><span class="icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></span> Доступ поддержки</div><div class="wh-empty">Загрузка…</div>';
    var res=await rpc('kp_support_state');
    if(!ok(res)){c.innerHTML='<div class="card-title"><span class="icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></span> Доступ поддержки</div><p class="kp-sec-hint">'+esc(msg(res,'Не удалось загрузить'))+'</p>';return;}
    var d=res.data,u=d.until;
    var h='<div class="card-title"><span class="icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></span> Доступ поддержки</div>'+
      '<p class="kp-sec-hint">Поддержка КП Мастер не видит данные вашей компании. Если нужна помощь внутри программы — откройте доступ на время. '+
      'Всё, что сделает поддержка, будет в «Журнале действий», о входе придёт уведомление. Закрыть можно в любой момент.</p>'+
      '<div class="kp-sup-state '+(u?'on':'off')+'">'+(u?'Открыт до <b>'+esc(dt(u))+'</b>':'Закрыт')+'</div>'+
      '<div class="kp-sec-row">'+(u?'<button class="btn btn-danger btn-sm" data-kp-click="kpSupportClose()">Закрыть доступ сейчас</button>'+
        '<button class="btn btn-ghost btn-sm" data-kp-click="kpSupportOpen(24)">Продлить на 24 часа</button>':
        '<button class="btn btn-primary btn-sm" data-kp-click="kpSupportOpen(24)">Открыть на 24 часа</button>'+
        '<button class="btn btn-ghost btn-sm" data-kp-click="kpSupportOpen(72)">Открыть на 3 дня</button>')+'</div>';
    if((d.history||[]).length)h+='<details class="kp-sup-hist"><summary>История ('+d.history.length+')</summary>'+
      d.history.map(function(x){return '<div><span>'+esc(dt(x.at))+'</span> <b>'+esc(x.actor)+'</b> '+esc(x.title)+'</div>';}).join('')+'</details>';
    c.innerHTML=h;
  }
  async function openAccess(hours){
    var res=await rpc('kp_support_open',{p_hours:hours});
    if(!ok(res)){toastMsg(msg(res,'Не удалось'),'error');return;}
    toastMsg('Доступ поддержке открыт до '+dt(res.data.until));renderSettings();
  }
  function closeAccess(){
    var go=async function(){var res=await rpc('kp_support_close');if(!ok(res)){toastMsg(msg(res,'Не удалось'),'error');return;}toastMsg('Доступ поддержке закрыт');renderSettings();};
    if(typeof appConfirm==='function')appConfirm('Закрыть доступ поддержке? Если поддержка сейчас в программе, её сразу выкинет.',go,'Закрыть');else go();
  }

  /* ── чат с поддержкой (компания) ── */
  function chatHost(){
    var sec=document.querySelector('#page-about .about-v21-support-section');if(!sec)return null;
    var r=document.getElementById('supChatRoot');
    if(!r){r=document.createElement('div');r.id='supChatRoot';r.className='sup-chat';sec.appendChild(r);sec.classList.add('sup-has-chat');}
    var tg=sec.querySelector('.about-v21-support-link');if(tg){if(window.currentKeyId&&!isAdminCab()&&!inSupport())tg.style.setProperty('display','none','important');else tg.style.removeProperty('display');}
    return r;
  }
  async function renderChat(){
    var r=chatHost();if(!r)return;
    if(!window.currentKeyId||isAdminCab()||inSupport()){r.innerHTML='';r.hidden=true;return;}
    r.hidden=false;
    var res=await rpc('kp_support_chat');
    if(!ok(res)){r.innerHTML='<p class="kp-sec-hint">'+esc(msg(res,'Чат недоступен'))+'</p>';return;}
    var m=res.data.messages||[];
    r.innerHTML='<div class="sup-msgs" id="supMsgs">'+(m.length?m.map(bubble).join(''):
        '<div class="sup-empty">Напишите вопрос — ответ придёт сюда и в колокольчик. Ваши данные поддержка не видит; если нужно посмотреть программу, откройте доступ в Настройках → «Доступ поддержки».</div>')+'</div>'+
      '<div class="sup-send"><textarea id="supText" rows="2" maxlength="4000" placeholder="Ваш вопрос…" aria-label="Сообщение в поддержку"></textarea>'+
      '<button class="btn btn-primary btn-sm" data-kp-click="kpSupportSend(this)">Отправить</button></div>';
    var box=document.getElementById('supMsgs');if(box)box.scrollTop=box.scrollHeight;
    unreadDot(0);
  }
  function bubble(x){return '<div class="sup-msg'+(x.mine?' mine':'')+'"><div class="sup-meta">'+esc(x.mine?x.author:'Поддержка КП Мастер')+' · '+esc(dt(x.at))+'</div><div>'+nl(x.text)+'</div></div>';}
  async function send(btn){
    var t=document.getElementById('supText');if(!t)return;var v=t.value.trim();if(!v){t.focus();return;}
    if(btn)btn.disabled=true;
    var res=await rpc('kp_support_send',{p_text:v});
    if(btn)btn.disabled=false;
    if(!ok(res)){toastMsg(msg(res,'Не удалось отправить'),'error');return;}
    t.value='';toastMsg('Отправлено — ответим здесь');renderChat();
  }
  function unreadDot(n){
    var a=document.querySelector('[id="bnav-about"]');if(!a)return;
    var d=a.querySelector('.sup-dot');
    if(n>0){if(!d){d=document.createElement('span');d.className='sup-dot';d.setAttribute('aria-label','Ответ поддержки');a.appendChild(d);}}
    else if(d)d.remove();
  }
  async function checkUnread(){
    if(!window.currentKeyId||isAdminCab()||inSupport())return;
    var res=await rpc('kp_support_unread');if(ok(res))unreadDot(+res.data.unread||0);
  }
  function openChat(){if(typeof navTo==='function')navTo('about');setTimeout(function(){renderChat();var s=document.getElementById('supChatRoot');if(s)s.scrollIntoView({block:'center'});},300);}

  /* ── кабинет владельца: обращения ── */
  var thr=null;
  function inboxCard(){
    var anchor=document.getElementById('adminBillCard')||document.getElementById('adminNewsCard');if(!anchor)return null;
    var c=document.getElementById('adminSupCard');
    if(!c){c=document.createElement('div');c.className='card';c.id='adminSupCard';anchor.parentNode.insertBefore(c,anchor);}
    return c;
  }
  async function inbox(){
    var c=inboxCard();if(!c||!isAdminCab()||inSupport())return;
    var res=await rpc('kp_admin_support_inbox');
    if(!ok(res)){c.innerHTML='<div class="card-title">Обращения в поддержку</div><p class="kp-sec-hint">'+esc(msg(res,'Не удалось загрузить'))+'</p>';return;}
    var t=res.data.threads||[],un=t.reduce(function(s,x){return s+(+x.unread||0);},0);
    var h='<div class="card-title">Обращения в поддержку'+(un?' <span class="sup-badge">'+un+'</span>':'')+'</div>';
    if(!t.length)h+='<div class="wh-empty">Обращений пока нет. Компании пишут из «О сервисе» → «Поддержка».</div>';
    else h+='<div class="sup-threads">'+t.map(function(x){
      var on=thr&&thr.c===x.company&&thr.w===x.who;
      return '<button class="sup-thread'+(on?' on':'')+(x.unread?' unread':'')+'" data-kp-click="kpSupportThread('+(+x.company)+',\''+kpJs(x.who)+'\')">'+
        '<b>'+esc(x.companyName)+'</b> · '+esc(x.author||'')+(x.unread?' <span class="sup-badge">'+x.unread+'</span>':'')+
        '<small>'+esc(x.lastSupport?'Вы: ':'')+esc(x.last||'')+' · '+esc(dt(x.at))+'</small></button>';}).join('')+'</div>';
    h+='<div id="adminSupThread"></div>';
    c.innerHTML=h;
    if(thr)thread(thr.c,thr.w);
  }
  async function thread(cid,who){
    thr={c:cid,w:who};
    var box=document.getElementById('adminSupThread');if(!box)return;
    document.querySelectorAll('.sup-thread').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-kp-click')==="kpSupportThread("+cid+",'"+who+"')");});
    var res=await rpc('kp_admin_support_thread',{p_target:cid,p_who:who});
    if(!ok(res)){box.innerHTML='<p class="kp-sec-hint">'+esc(msg(res,'Не удалось'))+'</p>';return;}
    var m=res.data.messages||[];
    box.innerHTML='<div class="sup-msgs" id="adminSupMsgs">'+m.map(function(x){
      return '<div class="sup-msg'+(x.mine?' mine':'')+'"><div class="sup-meta">'+esc(x.mine?'Вы':x.author)+' · '+esc(dt(x.at))+'</div><div>'+nl(x.text)+'</div></div>';}).join('')+'</div>'+
      '<div class="sup-send"><textarea id="adminSupText" rows="2" maxlength="4000" placeholder="Ответ…" aria-label="Ответ компании"></textarea>'+
      '<button class="btn btn-primary btn-sm" data-kp-click="kpSupportReply(this)">Ответить</button></div>';
    var b=document.getElementById('adminSupMsgs');if(b)b.scrollTop=b.scrollHeight;
  }
  async function reply(btn){
    var t=document.getElementById('adminSupText');if(!t||!thr)return;var v=t.value.trim();if(!v){t.focus();return;}
    if(btn)btn.disabled=true;
    var res=await rpc('kp_admin_support_reply',{p_target:thr.c,p_who:thr.w,p_text:v});
    if(btn)btn.disabled=false;
    if(!ok(res)){toastMsg(msg(res,'Не удалось'),'error');return;}
    toastMsg('Ответ отправлен');inbox();
  }

  /* ── подключение ── */
  setTimeout(function wait(){
    if(!(window.currentKeyId&&document.body.dataset.crmRole&&window.sb)){setTimeout(wait,1200);return;}
    bar();
    try{var n=sessionStorage.getItem('kpSupNote');if(n){sessionStorage.removeItem('kpSupNote');toastMsg(n,'error');}}catch(e){}
    var sp=window.showPage;
    if(typeof sp==='function'&&!sp.__kpSup){
      window.showPage=function(name){var r=sp.apply(this,arguments);
        if(name==='settings')renderSettings();if(name==='about')renderChat();if(name==='admin')setTimeout(decorate,800);return r;};
      Object.keys(sp).forEach(function(k){window.showPage[k]=sp[k];});window.showPage.__kpSup=true;
    }
    var la=window.loadAdminData;
    if(typeof la==='function'&&!la.__kpSup){var w=function(){var r=la.apply(this,arguments);Promise.resolve(r).then(decorate);return r;};
      Object.keys(la).forEach(function(k){w[k]=la[k];});w.__kpSup=true;window.loadAdminData=w;}
    if(isAdminCab())decorate();
    checkUnread();setInterval(checkUnread,120000);
    var act=document.querySelector('.page.active');
    if(act&&act.id==='page-settings')renderSettings();
    if(act&&act.id==='page-about')renderChat();
    if(location.hash==='#support')openChat();
  },2000);

  Object.assign(window,{kpSupportEnter:enter,kpSupportExit:exitSupport,kpSupportOpen:openAccess,kpSupportClose:closeAccess,
    kpSupportSend:send,kpSupportChatOpen:openChat,kpSupportThread:thread,kpSupportReply:reply,kpSupportInbox:inbox,kpSupportSettings:renderSettings});
})();
