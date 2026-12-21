/* Новости владельца сервиса и режим «только чтение» (migration_27).
   • Компании: полоса сверху с непрочитанной новостью (кнопка «Прочитано» или «Ознакомлен» — для изменений условий у директора),
     архив — «О сервисе» → «Новости КП Мастер». Доставка в колокольчик и push делает база (kp_notify, вид 'news').
   • Оплата кончилась: ещё 7 дней «только чтение» — красная полоса, любые сохранения база отклоняет (READ_ONLY),
     здесь ошибки сохранения заменяются понятным текстом.
   • Кабинет владельца сервиса (Админ): карточка «Новости компаниям» — написать, кому, нужна ли отметка, кто ознакомился. */
(function(){
  'use strict';
  var KIND={news:'Новость',terms:'Изменение условий',maintenance:'Плановые работы'};
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function msg(res,def){return(res&&res.data&&res.data.message)||def;}
  function toastMsg(t,k){if(typeof toast==='function')toast(t,k||'success');}
  function isEmp(){return !!window.currentEmployeeData;}
  function isAdminKey(){return !!(window.currentKeyData&&currentKeyData.is_admin);}
  function dateRu(s){var d=new Date(s);return isNaN(d)?'':d.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});}
  function nl(s){return esc(s).replace(/\n/g,'<br>');}

  var st={items:[],readonly:false,until:null,loaded:false},roFailAt=0;

  /* ── только чтение: понятная ошибка вместо «Ошибка сохранения» ── */
  var READ_FNS=/^kp_(get_|load_|news_|audit_list|verify|notif_list|notif_read|chat_list|chat_msgs|leads?_list|tel_list|admin_data|check)/;
  function wrapRpc(){
    if(!window.sb||sb.__kpRo)return false;
    var orig=sb.rpc.bind(sb);
    sb.rpc=function(fn,args){
      var p=orig(fn,args);
      if(!st.readonly||READ_FNS.test(String(fn)))return p;
      return Promise.resolve(p).then(function(r){
        if(r&&(r.error||(r.data&&r.data.ok===false))){roFailAt=Date.now();if(r.data)r.data.message=roText();}
        return r;
      });
    };
    sb.__kpRo=true;
    // свои тексты ошибок в разделах («Не удалось сменить стадию») — заменить на причину, если только что база отказала из-за режима
    var ot=window.toast;
    if(typeof ot==='function'&&!ot.__kpRo){window.toast=function(t,k){if(st.readonly&&k==='error'&&Date.now()-roFailAt<5000)t=roText();return ot.call(this,t,k);};window.toast.__kpRo=true;}
    return true;
  }
  function graceLeft(){
    if(!st.until)return 0;
    return Math.max(0,Math.ceil((new Date(st.until).getTime()+7*864e5-Date.now())/864e5));
  }
  function roText(){return 'Доступ только для чтения — '+(isEmp()?'попросите директора продлить оплату':'продлите оплату, и всё сразу заработает');}

  /* ── полосы сверху ── */
  function bar(){
    var host=document.querySelector('.page.active');
    var ro=document.getElementById('roBanner'),nb=document.getElementById('newsBanner');
    if(!host||!window.currentKeyId){if(ro)ro.remove();if(nb)nb.remove();return;}
    if(st.readonly){
      var n=graceLeft();
      var h='<div class="ob-banner ro-banner" id="roBanner" role="alert"><span><b>Оплата закончилась — только просмотр и выгрузка'+(n?' ещё '+n+' '+days(n):'')+'.</b> '+
        (isEmp()?'Попросите директора продлить оплату.':'Продлите оплату — всё сразу заработает.')+'</span>'+
        (isEmp()&&!(window.currentEmployeeData&&currentEmployeeData.role==='admin')?'':'<button type="button" class="btn btn-primary btn-sm" data-kp-click="kpRenewOpen()">Продлить доступ</button>')+'</div>';
      if(!ro||ro.parentNode!==host){if(ro)ro.remove();host.insertAdjacentHTML('afterbegin',h);}
    }else if(ro)ro.remove();
    var it=st.items.filter(function(x){return !x.read;})[0];
    if(it&&host.id!=='page-about'){
      var hh='<div class="ob-banner news-banner'+(it.kind==='terms'?' news-terms':'')+'" id="newsBanner" data-id="'+it.id+'"><span><b>КП Мастер: '+esc(it.title)+'</b> '+
        '<a href="#" data-kp-click="kpNewsOpen();return false">подробнее</a></span><span class="lead-btns" style="margin:0">'+
        '<button class="btn '+(it.needAck?'btn-primary':'btn-ghost')+' btn-sm" data-kp-click="kpNewsAck('+Number(it.id)+')">'+(it.needAck?'Ознакомлен':'Прочитано')+'</button></span></div>';
      if(!nb||nb.parentNode!==host||nb.dataset.id!==String(it.id)){if(nb)nb.remove();var after=document.getElementById('roBanner');
        if(after&&after.parentNode===host)after.insertAdjacentHTML('afterend',hh);else host.insertAdjacentHTML('afterbegin',hh);}
    }else if(nb)nb.remove();
  }
  function days(n){var m=n%10,c=n%100;return (m===1&&c!==11)?'день':(m>=2&&m<=4&&(c<10||c>=20))?'дня':'дней';}

  /* ── архив в «О сервисе» ── */
  function renderArchive(){
    var root=document.getElementById('newsRoot');if(!root)return;
    var sec=document.getElementById('newsSection');
    if(!st.items.length){if(sec)sec.hidden=true;return;}
    if(sec)sec.hidden=false;
    root.innerHTML='<div class="help-head"><h2>Новости КП Мастер</h2></div><div class="news-list">'+st.items.map(function(x){
      return '<div class="news-item'+(x.read?'':' news-unread')+'"><div class="news-meta"><span class="news-kind news-k-'+esc(x.kind)+'">'+esc(KIND[x.kind]||'Новость')+'</span>'+
        '<span>'+dateRu(x.at)+'</span></div><b>'+esc(x.title)+'</b>'+(x.body?'<p>'+nl(x.body)+'</p>':'')+
        (!x.read?'<button class="btn '+(x.needAck?'btn-primary':'btn-ghost')+' btn-sm" data-kp-click="kpNewsAck('+Number(x.id)+')">'+(x.needAck?'Ознакомлен':'Прочитано')+'</button>':
          (x.needAck?'<span class="fin-muted fin-small">Вы ознакомились</span>':''))+'</div>';
    }).join('')+'</div>';
  }

  async function load(){
    if(!window.currentKeyId||isAdminKey())return;
    var res=await sb.rpc('kp_news_list',rpcAuthParams());
    if(!ok(res))return;
    st.items=res.data.items||[];st.readonly=!!res.data.readonly;st.until=res.data.expires_at;st.loaded=true;
    document.body.classList.toggle('kp-ro',st.readonly);
    bar();renderArchive();
  }
  async function ack(id){
    var res=await sb.rpc('kp_news_ack',Object.assign(rpcAuthParams(),{p_id:id}));
    if(!ok(res)){toastMsg(msg(res,'Не удалось отметить'),'error');return;}
    st.items.forEach(function(x){if(x.id===id)x.read=true;});
    bar();renderArchive();
  }
  function openNews(){
    if(typeof navTo==='function')navTo('about');else if(typeof showPage==='function')showPage('about');
    setTimeout(function(){renderArchive();var s=document.getElementById('newsSection');if(s&&!s.hidden)s.scrollIntoView({block:'start'});},200);
  }

  /* ── кабинет владельца сервиса ── */
  var adm={companies:[],items:[]};
  async function admLoad(){
    var card=document.getElementById('adminNewsCard');if(!card)return;
    if(!isAdminKey()){card.style.display='none';return;}
    card.style.display='';
    var res=await sb.rpc('kp_admin_news_list',rpcAuthParams());
    var body=document.getElementById('adminNewsBody');
    if(!ok(res)){body.innerHTML='<div class="wh-empty">'+esc(msg(res,'Не удалось загрузить'))+'</div>';return;}
    adm.companies=res.data.companies||[];adm.items=res.data.items||[];
    admRender();
  }
  function admRender(){
    var body=document.getElementById('adminNewsBody');if(!body)return;
    var h='<div class="news-form">'+
      '<div class="field"><label for="nwKind">Что это</label><select id="nwKind"><option value="news">Новость</option><option value="terms">Изменение условий</option><option value="maintenance">Плановые работы</option></select></div>'+
      '<div class="field"><label for="nwRoles">Кому в компании</label><select id="nwRoles"><option value="boss">Только директорам и администраторам</option><option value="all">Всем сотрудникам</option></select></div>'+
      '<div class="field span2"><label for="nwTitle">Заголовок</label><input id="nwTitle" maxlength="120" placeholder="С 1 марта новые тарифы"/></div>'+
      '<div class="field span2"><label for="nwBody">Текст</label><textarea id="nwBody" rows="4" maxlength="3000" placeholder="Что меняется и с какой даты"></textarea></div>'+
      '<div class="span2"><div class="news-lbl">Каким компаниям</div><div class="news-comp"><label><input type="radio" name="nwAll" value="all" checked data-kp-change="kpNewsAdmAll(true)"/> Всем компаниям</label>'+
        '<label><input type="radio" name="nwAll" value="some" data-kp-change="kpNewsAdmAll(false)"/> Выбрать компании</label></div>'+
        '<div id="nwCompBox" class="news-pick" hidden><div class="news-pick-top"><input id="nwCompQ" type="search" placeholder="Найти компанию" autocomplete="off" data-kp-input="kpNewsPickFind(this.value)"/>'+
        '<button type="button" class="btn btn-ghost btn-sm" data-kp-click="kpNewsPickAll(true)">Отметить все</button><button type="button" class="btn btn-ghost btn-sm" data-kp-click="kpNewsPickAll(false)">Снять</button>'+
        '<span id="nwCompCnt" class="news-pick-cnt"></span></div>'+
        '<div id="nwCompList" class="news-comp-list" data-kp-change="kpNewsPickCount()">'+adm.companies.map(function(c){return '<label class="ch-check" data-n="'+esc(String(c.name||'').toLowerCase())+'"><input type="checkbox" value="'+Number(c.id)+'"/> '+esc(c.name||('#'+c.id))+'</label>';}).join('')+
        (adm.companies.length?'':'<div class="fin-muted">Компаний пока нет</div>')+'</div></div></div>'+
      '<label class="news-ack-chk span2"><input type="checkbox" id="nwAck"/> Нужна отметка «Ознакомлен» от директора (для изменения условий — подтверждение, что предупредили)</label>'+
      '<div class="span2"><button class="btn btn-primary" data-kp-click="kpNewsAdmSend(this)">Отправить</button></div></div>';
    h+=adm.items.length?'<div class="news-list news-adm-list">'+adm.items.map(function(x){
      var who=(x.roles==='boss'?'директорам':'всем сотрудникам')+' · '+(x.companies&&x.companies.length?'выбранных компаний: '+x.companies.length:'все компании')+' · отправлено: '+(x.sentTo||0);
      var ack=x.needAck?'<div class="news-ack">Ознакомились: '+(x.acked||[]).length+' из '+((x.acked||[]).length+(x.pending||[]).length)+
        ((x.pending||[]).length?'<br><span class="fin-muted">Ещё нет: '+esc((x.pending||[]).join(', '))+'</span>':'')+'</div>':
        ((x.acked||[]).length?'<div class="news-ack fin-muted">Прочитали в компаниях: '+(x.acked||[]).length+'</div>':'');
      return '<div class="news-item"><div class="news-meta"><span class="news-kind news-k-'+esc(x.kind)+'">'+esc(KIND[x.kind]||'Новость')+'</span><span>'+dateRu(x.at)+'</span>'+
        '<button class="fin-x" aria-label="Убрать новость" data-kp-click="kpNewsAdmDel('+Number(x.id)+')">×</button></div><b>'+esc(x.title)+'</b>'+
        (x.body?'<p>'+nl(x.body)+'</p>':'')+'<div class="fin-muted fin-small">'+esc(who)+'</div>'+ack+'</div>';
    }).join('')+'</div>':'<div class="wh-empty">Новостей пока нет</div>';
    body.innerHTML=h;
    var k=document.getElementById('nwKind');if(k)k.onchange=function(){var a=document.getElementById('nwAck');if(a&&this.value==='terms')a.checked=true;};
  }
  function admAll(all){var b=document.getElementById('nwCompBox');if(b)b.hidden=all;if(!all){pickCount();var q=document.getElementById('nwCompQ');if(q)q.focus();}}
  function pickCount(){var l=document.getElementById('nwCompList'),c=document.getElementById('nwCompCnt');if(!l||!c)return;
    c.textContent='Выбрано: '+l.querySelectorAll('input:checked').length+' из '+l.querySelectorAll('input').length;}
  function pickFind(q){q=String(q||'').trim().toLowerCase();document.querySelectorAll('#nwCompList label').forEach(function(x){x.hidden=!!q&&x.getAttribute('data-n').indexOf(q)<0;});}
  // «Отметить все» / «Снять» — только среди найденных, если что-то вписано в поиск
  function pickAll(on){document.querySelectorAll('#nwCompList label:not([hidden]) input').forEach(function(i){i.checked=on;});pickCount();}
  async function admSend(btn){
    var t=(document.getElementById('nwTitle').value||'').trim();
    if(!t){toastMsg('Напишите заголовок','error');document.getElementById('nwTitle').focus();return;}
    var some=document.querySelector('input[name="nwAll"][value="some"]').checked;
    var comps=some?[].map.call(document.querySelectorAll('#nwCompList input:checked'),function(i){return Number(i.value);}):null;
    if(some&&!comps.length){toastMsg('Отметьте компании','error');return;}
    btn.disabled=true;
    var res=await sb.rpc('kp_admin_news_save',Object.assign(rpcAuthParams(),{p_kind:document.getElementById('nwKind').value,p_title:t,
      p_body:document.getElementById('nwBody').value,p_roles:document.getElementById('nwRoles').value,p_companies:comps,p_need_ack:document.getElementById('nwAck').checked}));
    btn.disabled=false;
    if(!ok(res)){toastMsg(msg(res,'Не удалось отправить'),'error');return;}
    toastMsg('Отправлено компаниям: '+res.data.sent_to);
    admLoad();
  }
  function admDel(id){
    var go=async function(){var r=await sb.rpc('kp_admin_news_delete',Object.assign(rpcAuthParams(),{p_id:id}));if(!ok(r)){toastMsg(msg(r,'Ошибка'),'error');return;}admLoad();};
    if(typeof appConfirm==='function')appConfirm('Убрать новость? Компании её больше не увидят.',go);else go();
  }

  /* ── запуск ── */
  var lastKey=null;
  setInterval(function(){
    wrapRpc();
    var k=window.currentKeyId||null;
    if(k!==lastKey){lastKey=k;st={items:[],readonly:false,until:null,loaded:false};bar();if(k)setTimeout(load,1500);}
  },1000);
  setInterval(function(){if(window.currentKeyId&&!isAdminKey())load();},10*60*1000);
  setTimeout(function hook(){
    var sp=window.showPage;
    if(typeof sp!=='function'){setTimeout(hook,500);return;}
    if(!sp.__kpNews){window.showPage=function(name){var r=sp.apply(this,arguments);setTimeout(bar,90);if(name==='about')renderArchive();return r;};
      Object.keys(sp).forEach(function(x){window.showPage[x]=sp[x];});window.showPage.__kpNews=true;}
    var la=window.loadAdminData;
    if(typeof la==='function'&&!la.__kpNews){window.loadAdminData=function(){var r=la.apply(this,arguments);admLoad();return r;};window.loadAdminData.__kpNews=true;}
  },1200);

  Object.assign(window,{kpNewsLoad:load,kpNewsAck:ack,kpNewsOpen:openNews,kpNewsAdmAll:admAll,kpNewsPickFind:pickFind,kpNewsPickAll:pickAll,kpNewsPickCount:pickCount,kpNewsAdmSend:admSend,kpNewsAdmDel:admDel,kpNewsAdmLoad:admLoad,kpReadOnly:function(){return st.readonly;}});
})();
