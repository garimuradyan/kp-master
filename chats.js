/* Шаг 8. Чаты с клиентами: Telegram (личный аккаунт через Telegram для бизнеса), WhatsApp и Max (Wazzup / Green API),
   ВКонтакте (сообщения сообщества), Авито, почта.
   • Раздел «Чаты»: список (Все / Мои / Без ответственного / Непрочитанные), поиск, переписка.
   • Меню сообщения (правая кнопка / долгое нажатие): ответить, переслать, реакция, изменить, удалить у клиента, копировать,
     закрепить, важное. Клиент видит только то, что уходит в мессенджер; заметки, закрепы и «важное» — только у нас.
   • Если клиент удалил или изменил сообщение — у нас оно остаётся с пометкой.
   • Заметки для коллег с @упоминаниями, шаблоны (свои у каждого + общие от директора), файлы (скрепка, вставка, перетаскивание).
   • Файлы сами сохраняются на диск компании (app:/Чаты/…).
   • Настройки → «Чаты»: подключение каналов, проверка, подпись сотрудника, «новый клиент → сделка».
   • Ссылка …/#chat-123 открывает чат (уведомления). */
(function(){
  var API=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?'http://localhost:8787':'https://api.kpmaster.online';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function msg(res,def){return(res&&res.data&&res.data.message)||def;}
  function role(){return typeof getCrmRole==='function'?kpNormRole(getCrmRole()):'';}
  function canSee(){var r=role();return r==='director'||r==='admin'||r==='manager';}
  function canManage(){var r=role();return r==='director'||r==='admin';}
  function rpc(fn,args){return sb.rpc(fn,Object.assign(rpcAuthParams(),args||{}));}
  async function post(path,body){
    try{
      var r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(Object.assign(rpcAuthParams(),body||{}))});
      return await r.json().catch(function(){return{ok:false,message:'Ошибка сервера'};});
    }catch(e){return{ok:false,message:'Нет связи с сервером чатов'};}
  }
  function copy(text,m){
    var done=function(){toast(m||'Скопировано','success');};
    try{navigator.clipboard.writeText(text).then(done,fallback);}catch(e){fallback();}
    function fallback(){var t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();try{document.execCommand('copy');done();}catch(e){}t.remove();}
  }
  function hm(iso){var d=new Date(iso);return isNaN(d)?'':d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});}
  function when(iso){
    var d=new Date(iso);if(isNaN(d))return '';
    var n=new Date();if(d.toDateString()===n.toDateString())return hm(iso);
    var y=new Date(n.getFullYear(),n.getMonth(),n.getDate()-1);if(d.toDateString()===y.toDateString())return 'вчера';
    return d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'});
  }
  function day(iso){
    var d=new Date(iso),n=new Date(),y=new Date(n.getFullYear(),n.getMonth(),n.getDate()-1);
    if(d.toDateString()===n.toDateString())return 'Сегодня';if(d.toDateString()===y.toDateString())return 'Вчера';
    return d.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:d.getFullYear()===n.getFullYear()?undefined:'numeric'});
  }
  function full(iso){var d=new Date(iso);return isNaN(d)?'':d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
  function size(b){b=Number(b)||0;return b>1048576?(b/1048576).toFixed(1)+' МБ':b>1024?Math.round(b/1024)+' КБ':b?b+' Б':'';}
  function linkify(t){
    return esc(t).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g,'<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  }

  /* ── Каналы ── */
  var CH={
    tg:{n:'Telegram',c:'#229ED9',p:'<path d="M21.5 4.5 2.8 11.7c-.9.4-.9 1.6.1 1.9l4.6 1.4 1.8 5.6c.2.7 1.1.9 1.6.4l2.6-2.4 4.8 3.5c.6.4 1.4.1 1.6-.6l3.3-15.6c.2-.9-.7-1.7-1.7-1.4z"/><path d="m8 14.9 9.6-7.4"/>'},
    wa:{n:'WhatsApp',c:'#25D366',p:'<path d="M3 21l1.6-4.7A8.5 8.5 0 1 1 8 19.6L3 21z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.2-1.9-1-1 .8a4 4 0 0 1-2.4-2.4l.8-1-1-1.9L9 9.5z"/>'},
    max:{n:'Max',c:'#7c3aed',p:'<path d="M4 18V7l8 7 8-7v11"/>'},
    vk:{n:'ВКонтакте',c:'#0077FF',p:'<path d="M3 7c.2 6 3.5 10 9 10h.5v-3.3c2 .2 3.4 1.6 4 3.3H19c-.8-2.6-2.7-4-3.8-4.6 1.2-.7 2.9-2.4 3.3-5.4h-2.2c-.5 1.9-2 3.6-3.8 3.8V7H10v6.4C8.4 13 6.4 11 6.3 7H3z"/>'},
    avito:{n:'Авито',c:'#00AAFF',p:'<circle cx="7" cy="7" r="3"/><circle cx="17" cy="8" r="2"/><circle cx="8" cy="17" r="2"/><circle cx="16.5" cy="16.5" r="3.5"/>'},
    mail:{n:'Почта',c:'#ea580c',p:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>'},
    test:{n:'Тестовый канал',c:'#737373',p:'<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/>'}
  };
  function chIcon(ch,sz){var x=CH[ch]||CH.test;sz=sz||14;
    return '<svg width="'+sz+'" height="'+sz+'" viewBox="0 0 24 24" fill="none" stroke="'+x.c+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+x.p+'</svg>';}
  var PROV={tgbiz:{n:'Telegram',ch:'tg',d:'Личный или рабочий аккаунт компании через «Telegram для бизнеса» (нужен Telegram Premium)'},
    wazzup:{n:'Wazzup',ch:'wa',d:'WhatsApp, Max и другие номера через сервис Wazzup — по подписке компании'},
    greenapi:{n:'Green API',ch:'wa',d:'WhatsApp или Max через сервис Green API — по подписке компании'},
    vk:{n:'ВКонтакте',ch:'vk',d:'Сообщения сообщества (от имени группы)'},
    avito:{n:'Авито',ch:'avito',d:'Чаты по объявлениям Авито (нужен тариф с API)'},
    mail:{n:'Почта',ch:'mail',d:'Любой почтовый ящик: Яндекс, Mail.ru, Gmail, почта на своём домене'},
    test:{n:'Тестовый канал',ch:'test',d:'Попробовать чаты без мессенджеров: пишете «от имени клиента» сами'}};
  // что канал умеет менять у клиента
  function can(ch,what){
    if(ch==='mail')return false;
    if(what==='react')return ch==='tg'||ch==='wa'||ch==='max'||ch==='test';
    if(what==='edit')return ch!=='avito';
    return true;
  }
  var EMOJI=['👍','❤️','😂','😮','😢','🙏','👌','🔥'];
  function avatar(c,sz){
    sz=sz||40;var nm=c.name||c.phone||c.handle||'?';
    var ini=nm.replace(/[^A-Za-zА-Яа-яЁё0-9 ]/g,'').trim().split(/\s+/).slice(0,2).map(function(w){return w.charAt(0);}).join('').toUpperCase()||'?';
    var h=0;for(var i=0;i<nm.length;i++)h=(h*31+nm.charCodeAt(i))%360;
    var img=c.avatar&&/^https:\/\//.test(c.avatar)?'<img src="'+esc(c.avatar)+'" alt="" loading="lazy" onerror="this.remove()">':'';
    return '<span class="ch-av" style="width:'+sz+'px;height:'+sz+'px;background:hsl('+h+',45%,88%);color:hsl('+h+',45%,30%)">'+ini+img
      +'<span class="ch-av-ch">'+chIcon(c.channel,12)+'</span></span>';
  }
  function title(c){return c.name||c.phone||c.handle||('Клиент из '+(CH[c.channel]||CH.test).n);}

  /* ════════ Раздел «Чаты» ════════ */
  var S={filter:'all',q:'',items:[],hits:[],me:'',loading:false,cur:null,d:null,msgs:[],more:false,mode:'client',reply:null,edit:null,files:[],tpl:null,sending:false};
  var stimer=null;
  async function loadList(){
    if(S.loading)return;S.loading=true;
    var res=await rpc('kp_chat_list',{p_filter:S.filter,p_q:S.q});
    S.loading=false;
    if(!ok(res)){var l=document.getElementById('chList');if(l)l.innerHTML='<div class="wh-empty">'+esc(msg(res,'Не удалось загрузить чаты'))+'</div>';return;}
    S.items=res.data.items||[];S.me=res.data.me||'';setBadge(res.data.unread);
    if(S.q.length>=2){var r2=await rpc('kp_chat_search',{p_q:S.q});S.hits=ok(r2)?(r2.data.items||[]):[];}else S.hits=[];
    drawList();
  }
  function render(){
    var root=document.getElementById('chatsRoot');if(!root)return;
    if(!canSee()){root.innerHTML='<div class="wh-empty">Нет доступа</div>';return;}
    if(!document.getElementById('chWrap'))frame();
    loadList();loadTpl();
    if(S.cur)openChat(S.cur,true);
  }
  function frame(){
    var root=document.getElementById('chatsRoot');
    var tabs=[['all','Все'],['mine','Мои'],['nobody','Без ответств.'],['unread','Непрочитанные'],['spam','Спам']];
    root.innerHTML='<div class="ch-wrap" id="chWrap"><aside class="ch-side">'
      +'<div class="ch-side-top"><div class="wh-tabs ch-tabs">'+tabs.map(function(t){return '<button class="wh-tab'+(t[0]===S.filter?' on':'')+'" data-f="'+t[0]+'" onclick="kpChatFilter(\''+t[0]+'\')">'+t[1]+'</button>';}).join('')+'</div>'
      +'<div class="contacts-search-wrap ch-search"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" class="contacts-search-icon"><circle cx="6.5" cy="6.5" r="4.5"/><line x1="10" y1="10" x2="14" y2="14"/></svg>'
      +'<input class="contacts-search-input" id="chSearch" type="text" placeholder="Имя, телефон, текст сообщения…" maxlength="60" value="'+esc(S.q)+'" oninput="kpChatSearch(this.value)"></div></div>'
      +'<div class="ch-list" id="chList"><div class="wh-empty">Загрузка…</div></div></aside>'
      +'<section class="ch-main" id="chMain"></section></div>';
    drawMain();
  }
  function drawList(){
    var l=document.getElementById('chList');if(!l)return;
    document.querySelectorAll('.ch-tabs .wh-tab').forEach(function(b){b.classList.toggle('on',b.dataset.f===S.filter);});
    var tb=document.querySelector('.ch-tabs'),on=tb&&tb.querySelector('.wh-tab.on');
    if(on&&tb.scrollWidth>tb.clientWidth)tb.scrollLeft=Math.max(0,on.offsetLeft-tb.offsetLeft-(tb.clientWidth-on.offsetWidth)/2);
    var html=S.items.map(function(c){
      return '<button class="ch-item'+(c.id===S.cur?' on':'')+(c.unread?' unread':'')+'" onclick="kpChatOpen('+Number(c.id)+')">'+avatar(c)
        +'<span class="ch-item-mid"><span class="ch-item-top"><b>'+esc(title(c))+'</b><span class="ch-item-time">'+when(c.lastAt)+'</span></span>'
        +'<span class="ch-item-text">'+(c.lastDir==='out'?'<span class="ch-you">Вы: </span>':c.lastDir==='note'?'<span class="ch-you">Заметка: </span>':'')+esc(c.lastText||'')+'</span>'
        +'<span class="ch-item-sub">'+(c.responsible?esc(c.responsible):'<span class="ch-nobody">без ответственного</span>')+(c.quoteNum?' · сделка '+esc(c.quoteNum):'')+'</span></span>'
        +(c.unread?'<span class="ch-unread">'+(c.unread>99?'99+':c.unread)+'</span>':'')+'</button>';
    }).join('');
    if(!S.items.length)html='<div class="wh-empty ch-empty-list">'+(S.q||S.filter!=='all'?'Ничего не найдено':'Чатов пока нет.<br>'+(canManage()?'<button class="btn btn-primary btn-sm" style="margin-top:10px" onclick="kpChatsSetup()">Подключить мессенджеры</button>':'Мессенджеры подключает директор или администратор в Настройках.'))+'</div>';
    if(S.hits.length)html+='<div class="ch-hits-h">Найдено в сообщениях</div>'+S.hits.map(function(h){
      return '<button class="ch-hit" onclick="kpChatOpen('+Number(h.chat)+','+Number(h.id)+')"><span>'+chIcon(h.channel)+' <b>'+esc(h.name||'Клиент')+'</b> · '+when(h.at)+'</span><span class="ch-item-text">'+mark(h.body,S.q)+'</span></button>';}).join('');
    l.innerHTML=html;
  }
  function mark(t,q){var e=esc(t);if(!q)return e;var i=e.toLowerCase().indexOf(esc(q).toLowerCase());if(i<0)return e;return e.slice(0,i)+'<mark>'+e.slice(i,i+esc(q).length)+'</mark>'+e.slice(i+esc(q).length);}

  /* ── Переписка ── */
  var opening=0;
  async function openChat(id,quiet,hl){
    id=Number(id);if(!id)return;
    var page=document.getElementById('page-chats');
    if(!page||!page.classList.contains('active')){if(typeof navTo==='function')navTo('chats');}
    if(!document.getElementById('chWrap'))frame();
    var fresh=S.cur!==id;
    if(fresh){S.cur=id;S.d=null;S.msgs=[];S.reply=null;S.edit=null;S.files=[];S.mode='client';drawMain();}
    var w=document.getElementById('chWrap');if(w)w.classList.add('ch-open');
    var my=++opening;
    var box=document.getElementById('chMsgs'),atBottom=!box||box.scrollHeight-box.scrollTop-box.clientHeight<80;
    var res=await rpc('kp_chat_get',{p_chat_id:id});
    if(my!==opening)return;
    if(!ok(res)){if(!quiet)toast(msg(res,'Чат не открылся'),'error');if(fresh){S.cur=null;drawMain();}return;}
    var wasUnread=S.d?0:Number(res.data.chat.unread||0);
    S.d=res.data;S.msgs=res.data.msgs||[];S.more=!!res.data.more;setBadge(res.data.unread);
    S.items.forEach(function(c){if(c.id===id){c.unread=0;Object.assign(c,res.data.chat,{unread:0});}});
    drawList();
    if(fresh||!document.getElementById('chMsgs'))drawMain();else{drawHead();drawMsgs();}
    if(fresh||atBottom)scrollEnd();
    if(hl)setTimeout(function(){jump(hl);},50);
    if(wasUnread&&S.d.conn&&S.d.conn.active)post('/chat/act',{chat_id:id,act:'read'});
    autoSave();
  }
  function scrollEnd(){var b=document.getElementById('chMsgs');if(b)b.scrollTop=b.scrollHeight;}
  function closeChat(){S.cur=null;S.d=null;var w=document.getElementById('chWrap');if(w)w.classList.remove('ch-open');drawList();drawMain();}
  function drawMain(){
    var m=document.getElementById('chMain');if(!m)return;
    if(!S.cur){m.innerHTML='<div class="ch-placeholder">'
      +'<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
      +'<div>Выберите чат слева</div><div class="settings-note">Все сообщения клиентов — из мессенджеров, Авито и почты — в одном месте.</div></div>';return;}
    m.innerHTML='<div class="ch-head" id="chHead"></div><div class="ch-pins" id="chPins"></div>'
      +'<div class="ch-msgs" id="chMsgs"><div class="wh-empty">Загрузка…</div></div><div class="ch-compose" id="chCompose"></div>'
      +'<div class="ch-drop" id="chDrop">Отпустите файлы — они прикрепятся к сообщению</div>';
    drawHead();drawMsgs();drawCompose();bindMain(m);
  }
  function drawHead(){
    var h=document.getElementById('chHead');if(!h)return;
    if(!S.d){h.innerHTML='<button class="ch-back" onclick="kpChatBack()" aria-label="Назад">‹</button>';return;}
    var c=S.d.chat,q=S.d.quote,people=S.d.people||[];
    var resp='<select class="ch-resp" onchange="kpChatAssign(this.value)" title="Ответственный за чат"><option value="">Ответственный: никто</option>'
      +people.map(function(p){return '<option value="'+esc(p)+'"'+(p===c.responsible?' selected':'')+'>'+esc(p)+(p===S.d.me?' (я)':'')+'</option>';}).join('')+'</select>';
    var deal=q?'<button class="btn btn-ghost btn-sm ch-deal" onclick="kpChatDeal('+Number(q.id)+')">Сделка '+esc(q.num||'')+(q.total?' · '+Math.round(q.total).toLocaleString('ru-RU')+' ₽':'')+'</button>'
      :'<button class="btn btn-primary btn-sm" onclick="kpChatLink(null)">Создать сделку</button><button class="btn btn-ghost btn-sm" onclick="kpChatLinkPick()">Привязать</button>';
    var sub=[(CH[c.channel]||CH.test).n+(c.connTitle?' · '+esc(c.connTitle):'')];
    if(c.phone)sub.push('<a href="tel:'+esc(c.phone.replace(/[^\d+]/g,''))+'" class="contact-link">'+esc(c.phone)+'</a>');
    if(c.handle)sub.push(/^(https?:\/\/|vk\.com\/)/.test(c.handle)?'<a href="'+esc(/^https?:/.test(c.handle)?c.handle:'https://'+c.handle)+'" target="_blank" rel="noopener" class="contact-link">'+esc(c.handle.replace(/^https?:\/\//,'').slice(0,40))+'</a>':esc(c.handle));
    h.innerHTML='<button class="ch-back" onclick="kpChatBack()" aria-label="Назад">‹</button>'+avatar(c,38)
      +'<div class="ch-head-mid"><b>'+esc(title(c))+'</b><span>'+sub.join(' · ')+'</span></div>'
      +'<div class="ch-head-acts">'+(c.spam?'':deal+resp)
      +'<button class="btn btn-ghost btn-sm ch-spam-btn" onclick="kpChatSpamAsk()">'+(c.spam?'Не спам':'Спам')+'</button></div>'
      +'<div class="ch-spam-box" id="chSpamBox"></div>';
    var p=document.getElementById('chPins'),pins=S.d.pinned||[];
    if(p)p.innerHTML=pins.length?pins.slice(-3).map(function(x){return '<button class="ch-pin" onclick="kpChatJump('+Number(x.id)+')"><span>' + kpIco('pin') + '</span><span class="ch-pin-t">'+esc(prev(x))+'</span></button>';}).join(''):'';
  }
  function prev(m){return (m.body||'').replace(/\s+/g,' ').slice(0,120)||((m.files||[])[0]?'Файл: '+m.files[0].name:'');}
  function byId(id){for(var i=0;i<S.msgs.length;i++)if(S.msgs[i].id===id)return S.msgs[i];return null;}
  function drawMsgs(){
    var b=document.getElementById('chMsgs');if(!b||!S.d)return;
    var html=S.more?'<div class="ch-more"><button class="btn btn-ghost btn-sm" onclick="kpChatOlder()">Показать раньше</button></div>':'';
    var lastDay='';
    if(!S.msgs.length)html+='<div class="wh-empty">Сообщений пока нет</div>';
    S.msgs.forEach(function(m){
      var d=day(m.at);if(d!==lastDay){html+='<div class="ch-day"><span>'+d+'</span></div>';lastDay=d;}
      html+=bubble(m);
    });
    b.innerHTML=html;
    loadThumbs(b);
  }
  var STATUS={queued:'<span class="ch-st" title="Отправляется">' + kpIco('clock') + '</span>',sent:'<span class="ch-st" title="Отправлено">✓</span>',
    delivered:'<span class="ch-st" title="Доставлено">✓✓</span>',read:'<span class="ch-st ch-st-read" title="Прочитано">✓✓</span>',
    failed:'<span class="ch-st ch-st-err" title="Не отправлено">' + kpIco('warn') + '</span>'};
  function bubble(m){
    var cls='ch-m ch-'+m.dir+(m.important?' ch-imp':'')+(m.clientDeletedAt||m.deletedAt?' ch-del':'');
    var body='';
    if(m.dir==='note')body+='<div class="ch-note-h">' + kpIco('lock') + ' Заметка для коллег — клиент не видит</div>';
    if(m.fwd)body+='<div class="ch-fwd">' + kpIco('forward') + ' Пересланное сообщение</div>';
    if(m.replyTo){var r=byId(m.replyTo);body+='<button class="ch-quote" onclick="kpChatJump('+Number(m.replyTo)+')"><b>'+(r?(r.dir==='in'?esc(title(S.d.chat)):esc(r.author||'Вы')):'Сообщение')+'</b><span>'+esc(r?prev(r):'выше в переписке')+'</span></button>';}
    if(m.subject&&S.d.chat.channel==='mail')body+='<div class="ch-subj">'+esc(m.subject)+'</div>';
    (m.files||[]).forEach(function(f,i){
      var img=/^image\//.test(f.mime||'')||/\.(jpe?g|png|gif|webp)$/i.test(f.name||'');
      body+=img?'<button class="ch-img" data-m="'+m.id+'" data-i="'+i+'" onclick="kpChatFile('+m.id+','+i+')"><span class="ch-img-ph">' + kpIco('image') + ' '+esc(f.name||'фото')+'</span></button>'
        :'<button class="ch-file" onclick="kpChatFile('+m.id+','+i+')"><span class="ch-file-ic">' + kpIco('file') + '</span><span><b>'+esc(f.name||'файл')+'</b><span>'+size(f.size)+(f.path?' · на диске':'')+'</span></span></button>';
    });
    var text=linkify(m.body||'');
    if(m.dir==='note'&&(m.mentions||[]).length)(m.mentions||[]).forEach(function(n){text=text.split('@'+esc(n)).join('<b class="ch-ment">@'+esc(n)+'</b>');});
    if(text)body+='<div class="ch-text">'+text+'</div>';
    var meta=[];
    if(m.important)meta.push('<span class="ch-flag">' + kpIco('alert') + ' важное</span>');
    if(m.pinned)meta.push('<span class="ch-flag">' + kpIco('pin') + '</span>');
    if(m.editedAt)meta.push('<button class="ch-mark" onclick="kpChatHistory('+m.id+')">'+(m.dir==='in'?'клиент изменил':'изменено')+'</button>');
    if(m.clientDeletedAt)meta.push('<span class="ch-mark ch-mark-del" title="'+esc(full(m.clientDeletedAt))+'">клиент удалил</span>');
    if(m.deletedAt)meta.push('<span class="ch-mark ch-mark-del" title="'+esc(full(m.deletedAt))+'">удалено у клиента</span>');
    if(m.dir!=='in'&&m.author)meta.push('<span class="ch-author">'+esc(m.author)+'</span>');
    meta.push('<span title="'+esc(full(m.at))+'">'+hm(m.at)+'</span>');
    if(m.dir==='out')meta.push(STATUS[m.status]||'');
    body+='<div class="ch-meta">'+meta.join(' ')+'</div>';
    if(m.status==='failed'&&m.error)body+='<div class="ch-err">'+esc(m.error)+' · <button class="fin-link" onclick="kpChatRetry('+m.id+')">Отправить ещё раз</button></div>';
    var re=m.reactions||{},rs=[re.client,re.staff].filter(Boolean);
    if(rs.length)body+='<div class="ch-reacts">'+rs.map(function(e){return '<span>'+esc(e)+'</span>';}).join('')+'</div>';
    return '<div class="'+cls+'" id="chm'+m.id+'" data-id="'+m.id+'"><div class="ch-bub">'+body+'</div><button class="ch-dots" data-id="'+m.id+'" aria-label="Действия">⋯</button></div>';
  }
  function jump(id){
    var el=document.getElementById('chm'+id);
    if(!el){toast('Сообщение выше — нажмите «Показать раньше»','success');return;}
    el.scrollIntoView({block:'center',behavior:'smooth'});el.classList.add('ch-hl');setTimeout(function(){el.classList.remove('ch-hl');},1600);
  }
  async function older(){
    if(!S.msgs.length)return;
    var b=document.getElementById('chMsgs'),h0=b?b.scrollHeight:0;
    var res=await rpc('kp_chat_get',{p_chat_id:S.cur,p_before_id:S.msgs[0].id});
    if(!ok(res))return;
    S.msgs=(res.data.msgs||[]).concat(S.msgs);S.more=!!res.data.more;drawMsgs();
    if(b)b.scrollTop=b.scrollHeight-h0;
  }

  /* ── Файлы: просмотр и сохранение на диск компании ── */
  var urls={};
  async function fileUrl(mid,i){
    var k=mid+':'+i;if(urls[k])return urls[k];
    var m=byId(mid),f=m&&(m.files||[])[i];if(!f)throw new Error('Файл не найден');
    if(f.path&&window.kpDisk){try{urls[k]=await kpDisk.href(f.path);return urls[k];}catch(e){}}
    var r=await fetch(API+'/chat/media',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(Object.assign(rpcAuthParams(),{msg_id:mid,idx:i}))});
    if(!r.ok){var j=await r.json().catch(function(){return{};});throw new Error(j.message||'Файл недоступен');}
    urls[k]=URL.createObjectURL(await r.blob());return urls[k];
  }
  function loadThumbs(root){
    root.querySelectorAll('.ch-img').forEach(function(btn){
      var mid=Number(btn.dataset.m),i=Number(btn.dataset.i);
      fileUrl(mid,i).then(function(u){btn.innerHTML='<img src="'+esc(u)+'" alt="">';}).catch(function(){});
    });
  }
  async function openFile(mid,i){
    var m=byId(mid),f=m&&(m.files||[])[i];if(!f)return;
    if(f.path&&window.kpDisk){kpDisk.open(f.path);return;}
    var w=window.open('','_blank');
    try{var u=await fileUrl(mid,i);if(w)w.location=u;else location.href=u;}
    catch(e){if(w)w.close();toast(e.message,'error');}
  }
  // новые файлы переписки — на диск компании (если он подключён)
  var saving={};
  // файлы переписки — в папку клиента: Клиенты/<клиент — телефон>/Переписка
  function chatDir(){var c=S.d.chat;return kpDisk.clientDir(c.name||c.handle||title(c),c.phone)+'/Переписка';}
  async function autoSave(){
    if(!window.kpDisk||!S.d)return;
    var todo=[];S.msgs.forEach(function(m){if(m.dir==='in')(m.files||[]).forEach(function(f,i){if(!f.path&&!saving[m.id+':'+i])todo.push([m,i]);});});
    if(!todo.length)return;
    var st;try{st=await kpDisk.status();}catch(e){return;}
    if(!st||!st.connected)return;
    var dir=chatDir();
    for(var x=0;x<todo.length&&x<10;x++){
      var m=todo[x][0],i=todo[x][1],k=m.id+':'+i;saving[k]=1;
      try{
        var r=await fetch(API+'/chat/media',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(Object.assign(rpcAuthParams(),{msg_id:m.id,idx:i}))});
        if(!r.ok)continue;
        var blob=await r.blob();if(!urls[k])urls[k]=URL.createObjectURL(blob);
        var path=await kpDisk.upload(dir,(m.files[i].name||'файл'),blob);
        var s2=await rpc('kp_chat_file_saved',{p_msg_id:m.id,p_idx:i,p_path:path});
        if(ok(s2))m.files[i].path=path;
      }catch(e){}
    }
  }
  async function saveSent(mid,files){
    if(!window.kpDisk||!files.length||!S.d)return;
    var st;try{st=await kpDisk.status();}catch(e){return;}
    if(!st||!st.connected)return;
    var dir=chatDir();
    for(var i=0;i<files.length;i++){
      try{urls[mid+':'+i]=URL.createObjectURL(files[i].blob);
        var path=await kpDisk.upload(dir,files[i].name,files[i].blob);
        await rpc('kp_chat_file_saved',{p_msg_id:mid,p_idx:i,p_path:path});}catch(e){}
    }
  }

  /* ── Поле ввода ── */
  function drawCompose(){
    var c=document.getElementById('chCompose');if(!c||!S.d)return;
    var conn=S.d.conn,live=conn&&conn.active;
    var html='';
    if(!live&&S.mode==='client')html+='<div class="ch-off">'+(conn?'Канал «'+esc(conn.title||PROV[conn.provider].n)+'» выключен в Настройках → Чаты — ответить клиенту нельзя.':'Канал этого чата удалён — ответить клиенту нельзя. Переписка сохранена.')+' Заметки для коллег писать можно.</div>';
    if(S.reply){var r=byId(S.reply);html+='<div class="ch-bar"><span><b>Ответ на:</b> '+esc(r?prev(r):'')+'</span><button onclick="kpChatCancel()" aria-label="Отменить">×</button></div>';}
    if(S.edit){var e=byId(S.edit);html+='<div class="ch-bar ch-bar-edit"><span><b>Изменить сообщение</b> — клиент увидит новый текст</span><button onclick="kpChatCancel()" aria-label="Отменить">×</button></div>';}
    if(S.files.length)html+='<div class="ch-files">'+S.files.map(function(f,i){return '<span class="ch-chip">' + kpIco('clip') + ' '+esc(f.name)+' <small>'+size(f.size)+'</small><button onclick="kpChatUnfile('+i+')" aria-label="Убрать">×</button></span>';}).join('')+'</div>';
    html+='<div class="ch-modes"><button class="ch-mode'+(S.mode==='client'?' on':'')+'" onclick="kpChatMode(\'client\')">Клиенту</button>'
      +'<button class="ch-mode ch-mode-note'+(S.mode==='note'?' on':'')+'" onclick="kpChatMode(\'note\')">' + kpIco('lock') + ' Заметка коллегам</button>'
      +'<span class="ch-modes-sp"></span><button class="ch-tool" onclick="kpChatTpl(event)" title="Шаблоны ответов">Шаблоны</button></div>'
      +'<div class="ch-input'+(S.mode==='note'?' ch-input-note':'')+'"><button class="ch-attach" onclick="kpChatAttach()" title="Прикрепить файл"'+(S.mode==='note'||S.edit?' disabled':'')+'>'
      +'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/></svg></button>'
      +'<textarea id="chText" rows="1" maxlength="4000" placeholder="'+(S.mode==='note'?'Заметка для коллег. @ — упомянуть сотрудника':window.matchMedia('(pointer:fine)').matches?'Сообщение клиенту… (Enter — отправить, Shift+Enter — новая строка)':'Сообщение клиенту…')+'"></textarea>'
      +'<button class="ch-send" id="chSend" onclick="kpChatSend()" title="Отправить"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/></svg></button></div>'
      +'<div class="ch-ment-pop" id="chMentPop"></div>';
    var keep=document.getElementById('chText'),val=keep?keep.value:'';
    c.innerHTML=html;
    var t=document.getElementById('chText');t.value=val;grow(t);
    t.addEventListener('input',function(){grow(t);mentions(t);});
    t.addEventListener('keydown',function(e){
      var pop=document.getElementById('chMentPop');
      if(pop&&pop.classList.contains('open')&&(e.key==='Enter'||e.key==='Tab')){var f=pop.querySelector('button');if(f){e.preventDefault();f.click();return;}}
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();send();}
      if(e.key==='Escape'&&(S.reply||S.edit)){cancel();}
    });
    t.addEventListener('paste',function(e){
      var fl=e.clipboardData&&e.clipboardData.files;if(fl&&fl.length&&S.mode==='client'&&!S.edit){e.preventDefault();addFiles(fl);}
    });
  }
  function grow(t){t.style.height='auto';t.style.height=Math.min(t.scrollHeight,160)+'px';}
  function mentions(t){
    var pop=document.getElementById('chMentPop');if(!pop)return;
    var m=S.mode==='note'&&t.value.slice(0,t.selectionStart).match(/(^|\s)@([^\s@]{0,20})$/);
    if(!m){pop.classList.remove('open');return;}
    var q=m[2].toLowerCase(),ppl=(S.d.people||[]).filter(function(p){return p!==S.d.me&&p.toLowerCase().indexOf(q)>=0;});
    if(!ppl.length){pop.classList.remove('open');return;}
    pop.innerHTML=ppl.slice(0,6).map(function(p){return '<button data-n="'+esc(p)+'">'+esc(p)+'</button>';}).join('');
    pop.classList.add('open');
    pop.querySelectorAll('button').forEach(function(b){b.onclick=function(){
      var pos=t.selectionStart,before=t.value.slice(0,pos).replace(/@([^\s@]{0,20})$/,'@'+b.dataset.n+' ');
      t.value=before+t.value.slice(pos);t.focus();t.setSelectionRange(before.length,before.length);pop.classList.remove('open');grow(t);};});
  }
  function bindMain(m){
    var cnt=0,drop=document.getElementById('chDrop');
    m.addEventListener('dragenter',function(e){if(!hasFiles(e))return;e.preventDefault();cnt++;if(drop)drop.classList.add('on');});
    m.addEventListener('dragover',function(e){if(hasFiles(e))e.preventDefault();});
    m.addEventListener('dragleave',function(){cnt=Math.max(0,cnt-1);if(!cnt&&drop)drop.classList.remove('on');});
    m.addEventListener('drop',function(e){if(!hasFiles(e))return;e.preventDefault();cnt=0;if(drop)drop.classList.remove('on');
      if(S.mode==='note'||S.edit){toast('Файлы можно отправить только клиенту','error');return;}addFiles(e.dataTransfer.files);});
    var box=document.getElementById('chMsgs');
    box.addEventListener('contextmenu',function(e){var el=e.target.closest('.ch-m');if(!el||e.target.closest('a'))return;e.preventDefault();menu(Number(el.dataset.id),e.clientX,e.clientY);});
    box.addEventListener('click',function(e){var d=e.target.closest('.ch-dots');if(!d)return;var r=d.getBoundingClientRect();menu(Number(d.dataset.id),r.left,r.bottom);});
    var lp=null;
    box.addEventListener('touchstart',function(e){var el=e.target.closest('.ch-m');if(!el)return;var t=e.touches[0];
      lp=setTimeout(function(){lp=null;if(navigator.vibrate)navigator.vibrate(15);menu(Number(el.dataset.id),t.clientX,t.clientY);},480);},{passive:true});
    ['touchend','touchmove','touchcancel'].forEach(function(n){box.addEventListener(n,function(){if(lp){clearTimeout(lp);lp=null;}},{passive:true});});
  }
  function hasFiles(e){return e.dataTransfer&&[].indexOf.call(e.dataTransfer.types||[],'Files')>=0;}
  async function addFiles(list){
    var arr=[].slice.call(list||[]);
    for(var i=0;i<arr.length;i++){
      var f=arr[i];
      if(S.files.length>=10){toast('Не больше 10 файлов за раз','error');break;}
      if(/^image\/(jpeg|png|webp|heic|heif)/i.test(f.type)&&f.size>1.5*1048576&&window.kpDisk)try{var b=await kpDisk.compressImage(f,2000,0.85);if(b!==f)f=new File([b],f.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'});}catch(e){}
      if(f.size>15*1048576){toast('«'+f.name+'» больше 15 МБ — отправьте ссылкой с диска','error');continue;}
      S.files.push({name:f.name||'файл',mime:f.type||'application/octet-stream',size:f.size,blob:f});
    }
    if(S.files.reduce(function(s,f){return s+f.size;},0)>20*1048576){toast('Слишком много сразу — не больше 20 МБ на сообщение','error');S.files=[];}
    drawCompose();var t=document.getElementById('chText');if(t)t.focus();
  }
  function b64(blob){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result).split(',')[1]||'');};r.onerror=rej;r.readAsDataURL(blob);});}
  function cancel(){S.reply=null;S.edit=null;var t=document.getElementById('chText');if(t&&t.dataset.edit){t.value='';delete t.dataset.edit;}drawCompose();}
  async function send(){
    if(S.sending||!S.d)return;
    var t=document.getElementById('chText'),text=(t&&t.value||'').trim(),id=S.cur;
    if(S.mode==='note'){
      if(!text)return;
      var men=(S.d.people||[]).filter(function(p){return text.indexOf('@'+p)>=0;});
      S.sending=true;var r=await rpc('kp_chat_note',{p_chat_id:id,p_text:text,p_mentions:men});S.sending=false;
      if(!ok(r)){toast(msg(r,'Заметка не сохранилась'),'error');return;}
      t.value='';grow(t);S.msgs.push(r.data.msg);drawMsgs();scrollEnd();
      if(men.length)toast('Заметка сохранена, '+men.join(', ')+' получ'+(men.length>1?'ат':'ит')+' уведомление','success');
      return;
    }
    if(!S.d.conn||!S.d.conn.active){toast('Канал недоступен — можно написать только заметку','error');return;}
    if(S.edit){
      if(!text)return;
      var mid=S.edit;S.sending=true;var r2=await post('/chat/act',{chat_id:id,act:'edit',data:{msg:mid,text:text}});S.sending=false;
      if(!r2.ok){toast(r2.message||'Не получилось изменить','error');return;}
      t.value='';S.edit=null;drawCompose();openChat(id,true);return;
    }
    if(!text&&!S.files.length)return;
    var files=S.files.slice(),reply=S.reply;
    S.sending=true;var btn=document.getElementById('chSend');if(btn)btn.disabled=true;
    var payload;
    try{payload=await Promise.all(files.map(async function(f){return{name:f.name,mime:f.mime,size:f.size,b64:await b64(f.blob)};}));}
    catch(e){S.sending=false;if(btn)btn.disabled=false;toast('Не удалось прочитать файл','error');return;}
    // сразу показываем «отправляется»
    var tmp={id:-Date.now(),dir:'out',body:text,files:files.map(function(f){return{name:f.name,mime:f.mime,size:f.size};}),replyTo:reply,author:S.d.me,status:'queued',at:new Date().toISOString(),reactions:{}};
    S.msgs.push(tmp);t.value='';grow(t);S.files=[];S.reply=null;drawCompose();drawMsgs();scrollEnd();
    var r3=await post('/chat/act',{chat_id:id,act:'send',data:{text:text,reply:reply,files:payload}});
    S.sending=false;var b2=document.getElementById('chSend');if(b2)b2.disabled=false;
    if(!r3.ok&&!r3.msg)toast(r3.message||'Не отправлено','error');
    var newId=r3.msg||0;
    if(newId&&files.length)saveSent(newId,files);
    if(S.cur===id)openChat(id,true);
  }
  async function retry(mid){
    var m=byId(mid);if(!m)return;
    if(m.files&&m.files.length&&!m.body){toast('Файлы прикрепите заново','error');return;}
    var r=await post('/chat/act',{chat_id:S.cur,act:'send',data:{text:m.body,reply:m.replyTo}});
    if(!r.ok)toast(r.message||'Снова не отправлено','error');
    openChat(S.cur,true);
  }

  /* ── Меню сообщения ── */
  function closeMenu(){var x=document.getElementById('chMenu');if(x)x.remove();}
  function menu(id,x,y){
    closeMenu();
    var m=byId(id);if(!m||id<0||!S.d)return;
    var ch=S.d.chat.channel,live=S.d.conn&&S.d.conn.active,ext=m.hasExt&&live&&m.dir!=='note';
    var mine=m.dir==='out'&&(m.author===S.d.me||canManage());
    var items=[];
    if(ext&&can(ch,'react'))items.push('<div class="ch-menu-emo">'+EMOJI.map(function(e){return '<button onclick="kpChatReact('+id+',\''+e+'\')">'+e+'</button>';}).join('')+'</div>');
    if(m.dir!=='note'&&live)items.push(['reply',kpIco('reply'),'Ответить с цитатой']);
    if(m.dir!=='note')items.push(['fwd',kpIco('forward'),'Переслать в другой чат']);
    if(m.body)items.push(['copy',kpIco('copy'),'Копировать текст']);
    if(ext&&mine&&!m.deletedAt&&can(ch,'edit')&&m.body)items.push(['edit',kpIco('pen'),'Изменить']);
    if(m.history&&m.history.length)items.push(['hist',kpIco('history'),'История изменений']);
    items.push(['pin',kpIco('pin'),m.pinned?'Открепить':'Закрепить']);
    items.push(['imp',kpIco('alert'),m.important?'Снять «важное»':'Отметить важным']);
    if(ext&&mine&&!m.deletedAt&&can(ch,'delete'))items.push(['del',kpIco('trash'),'Удалить у клиента','ch-menu-danger']);
    var el=document.createElement('div');el.id='chMenu';el.className='ch-menu';
    el.innerHTML=items.map(function(it){return typeof it==='string'?it:'<button class="'+(it[3]||'')+'" data-a="'+it[0]+'"><span>'+it[1]+'</span>'+it[2]+'</button>';}).join('')
      +(ext?'':'<div class="ch-menu-note">'+(m.dir==='note'?'Заметку видят только сотрудники':'Закреп и «важное» видны только сотрудникам')+'</div>');
    document.body.appendChild(el);
    var w=el.offsetWidth,h=el.offsetHeight;
    el.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';el.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px';
    el.addEventListener('click',function(e){var b=e.target.closest('button[data-a]');if(!b)return;closeMenu();act(b.dataset.a,id);});
    setTimeout(function(){document.addEventListener('pointerdown',function off(e){if(!e.target.closest('#chMenu')){closeMenu();document.removeEventListener('pointerdown',off,true);}},true);},0);
  }
  async function act(a,id){
    var m=byId(id);if(!m)return;
    var t=document.getElementById('chText');
    if(a==='reply'){S.reply=id;S.edit=null;S.mode='client';drawCompose();t=document.getElementById('chText');if(t)t.focus();}
    else if(a==='copy')copy(m.body||'');
    else if(a==='edit'){S.edit=id;S.reply=null;S.mode='client';S.files=[];drawCompose();t=document.getElementById('chText');if(t){t.value=m.body;t.dataset.edit='1';grow(t);t.focus();}}
    else if(a==='hist')showHistory(id);
    else if(a==='fwd')forward(id);
    else if(a==='pin'||a==='imp'){
      var r=await rpc('kp_chat_flag',{p_msg_id:id,p_flag:a==='pin'?'pinned':'important',p_on:a==='pin'?!m.pinned:!m.important});
      if(!ok(r)){toast(msg(r,'Не получилось'),'error');return;}
      openChat(S.cur,true);
    }
    else if(a==='del'){
      dlg('<h3>Удалить у клиента?</h3><p class="settings-note">Сообщение пропадёт у клиента в мессенджере. У нас оно останется с пометкой «удалено у клиента».</p>'
        +'<div class="lead-btns"><button class="btn btn-danger btn-sm" id="chDelYes">Удалить</button><button class="btn btn-ghost btn-sm" onclick="kpChatDlgClose()">Отмена</button></div>');
      document.getElementById('chDelYes').onclick=async function(){
        this.disabled=true;var r=await post('/chat/act',{chat_id:S.cur,act:'delete',data:{msg:id}});dlgClose();
        if(!r.ok){toast(r.message||'Не получилось удалить','error');return;}
        toast('Удалено у клиента','success');openChat(S.cur,true);
      };
    }
  }
  async function react(id,e){
    closeMenu();
    var m=byId(id);var cur=m&&m.reactions&&m.reactions.staff;
    var r=await post('/chat/act',{chat_id:S.cur,act:'react',data:{msg:id,emoji:cur===e?'':e}});
    if(!r.ok){toast(r.message||'Реакция не поставилась','error');return;}
    openChat(S.cur,true);
  }
  function showHistory(id){
    var m=byId(id);if(!m)return;
    var h=(m.history||[]).slice().reverse();
    dlg('<h3>История изменений</h3><div class="ch-hist"><div class="ch-hist-row"><b>Сейчас</b> · '+full(m.editedAt||m.at)+'<div>'+linkify(m.body||'—')+'</div></div>'
      +h.map(function(x){return '<div class="ch-hist-row"><b>Было</b> · '+full(x.at)+(x.by&&m.dir!=='in'?' · '+esc(x.by):'')+'<div>'+linkify(x.body||'—')+'</div></div>';}).join('')
      +'</div><div class="lead-btns"><button class="btn btn-ghost btn-sm" onclick="kpChatDlgClose()">Закрыть</button></div>');
  }
  function forward(id){
    var items=S.items.filter(function(c){return c.id!==S.cur;});
    dlg('<h3>Переслать в чат</h3><input class="contacts-search-input ch-dlg-search" id="chFwdQ" placeholder="Найти чат…" style="width:100%">'
      +'<div class="ch-pick" id="chFwdList"></div><p class="settings-note">Клиент получит сообщение от имени компании. Файлы тоже перешлются.</p>'
      +'<div class="lead-btns"><button class="btn btn-ghost btn-sm" onclick="kpChatDlgClose()">Отмена</button></div>');
    function draw(q){
      q=(q||'').toLowerCase();
      var l=document.getElementById('chFwdList');if(!l)return;
      var f=items.filter(function(c){return !q||(title(c)+' '+(c.phone||'')).toLowerCase().indexOf(q)>=0;});
      l.innerHTML=f.length?f.slice(0,30).map(function(c){return '<button data-id="'+c.id+'">'+avatar(c,30)+'<span><b>'+esc(title(c))+'</b><small>'+(CH[c.channel]||CH.test).n+'</small></span></button>';}).join(''):'<div class="wh-empty">Нет чатов</div>';
      l.querySelectorAll('button').forEach(function(b){b.onclick=async function(){
        b.disabled=true;var to=Number(b.dataset.id);
        var r=await post('/chat/act',{chat_id:to,act:'send',data:{fwd:id}});dlgClose();
        if(!r.ok&&!r.msg){toast(r.message||'Не переслано','error');return;}
        toast(r.ok?'Переслано':'Не переслано: '+(r.message||''),r.ok?'success':'error');
      };});
    }
    draw('');document.getElementById('chFwdQ').oninput=function(){draw(this.value);};
  }
  function dlg(html){
    dlgClose();var o=document.createElement('div');o.id='chDlg';o.className='ch-dlg-wrap';
    o.innerHTML='<div class="ch-dlg" role="dialog">'+html+'</div>';
    o.addEventListener('click',function(e){if(e.target===o)dlgClose();});
    document.body.appendChild(o);
    var i=o.querySelector('input,textarea');if(i&&window.matchMedia('(pointer:fine)').matches)i.focus();
  }
  function dlgClose(){var o=document.getElementById('chDlg');if(o)o.remove();}

  /* ── Сделка, ответственный ── */
  function openDeal(id){
    var tries=0;(function go(){
      if((window.historyData||[]).some(function(x){return String(x.id)===String(id);})){if(typeof kpLeadOpen==='function')kpLeadOpen(id);return;}
      ++tries;if(tries===1&&typeof loadUserData==='function')loadUserData();
      if(tries<20)setTimeout(go,300);else toast('Сделка не найдена — возможно, удалена','error');
    })();
  }
  async function link(qid){
    var r=await rpc('kp_chat_link',{p_chat_id:S.cur,p_quote_id:qid});
    if(!ok(r)){toast(msg(r,'Не получилось'),'error');return;}
    dlgClose();
    if(typeof loadUserData==='function')loadUserData();
    toast(qid?'Чат привязан к сделке':'Сделка создана в колонке «Новые»','success');
    openChat(S.cur,true);loadList();
  }
  function linkPick(){
    var all=(window.historyData||[]).slice(0,500);
    dlg('<h3>Привязать к сделке</h3><input class="contacts-search-input ch-dlg-search" id="chDealQ" placeholder="Номер, клиент или телефон…" style="width:100%">'
      +'<div class="ch-pick" id="chDealList"></div><div class="lead-btns"><button class="btn btn-ghost btn-sm" onclick="kpChatDlgClose()">Отмена</button></div>');
    var c=S.d.chat,dig=String(c.phone||'').replace(/\D/g,'').slice(-10);
    function draw(q){
      q=(q||'').toLowerCase();var l=document.getElementById('chDealList');if(!l)return;
      var f=all.filter(function(h){var s=((h.num||'')+' '+(h.clientName||'')+' '+(h.clientPhone||'')).toLowerCase();return q?s.indexOf(q)>=0||(q.replace(/\D/g,'').length>=4&&String(h.clientPhone||'').replace(/\D/g,'').indexOf(q.replace(/\D/g,''))>=0):true;});
      if(!q&&dig)f.sort(function(a,b){return (String(b.clientPhone||'').replace(/\D/g,'').slice(-10)===dig)-(String(a.clientPhone||'').replace(/\D/g,'').slice(-10)===dig);});
      l.innerHTML=f.length?f.slice(0,30).map(function(h){return '<button data-id="'+h.id+'"><span><b>'+esc(h.num||('№'+h.id))+' · '+esc(h.clientName||'без имени')+'</b><small>'+esc(h.clientPhone||'')+(h.total?' · '+Math.round(h.total).toLocaleString('ru-RU')+' ₽':'')+'</small></span></button>';}).join(''):'<div class="wh-empty">Сделок не найдено</div>';
      l.querySelectorAll('button').forEach(function(b){b.onclick=function(){link(Number(b.dataset.id));};});
    }
    draw('');document.getElementById('chDealQ').oninput=function(){draw(this.value);};
  }
  async function assign(name){
    var r=await rpc('kp_chat_assign',{p_chat_id:S.cur,p_name:name});
    if(!ok(r)){toast(msg(r,'Не получилось'),'error');openChat(S.cur,true);return;}
    toast(name?'Ответственный: '+name:'Ответственный снят','success');
    S.d.chat=Object.assign(S.d.chat,r.data.chat);loadList();
  }

  /* ── Спам: чат и его новая сделка скрываются, место в очереди возвращается ── */
  function spamAsk(){
    if(!S.d)return;
    var c=S.d.chat,box=document.getElementById('chSpamBox');if(!box)return;
    if(c.spam){spamSet(false,false);return;}
    if(box.innerHTML){box.innerHTML='';return;}
    var who=c.channel==='mail'&&c.handle?'с адреса '+c.handle:c.phone?'с номера '+c.phone:'из этого чата';
    box.innerHTML='<div class="lead-confirm">Отметить как спам? Чат и его новая сделка уйдут во вкладку «Спам», место в очереди вернётся менеджеру.'
      +'<label class="ch-check"><input type="checkbox" id="chSpamBlock" checked><span>Больше не принимать '+esc(who)+'</span></label>'
      +'<button class="btn btn-danger btn-sm" onclick="kpChatSpamGo()">Спам</button> <button class="btn btn-ghost btn-sm" onclick="kpChatSpamAsk()">Отмена</button></div>';
  }
  async function spamSet(on,block){
    var r=await rpc('kp_chat_spam',{p_chat_id:S.cur,p_spam:on,p_block:!!block});
    if(!ok(r)){toast(msg(r,'Не получилось'),'error');return;}
    if(on){toast(r.data.blocked?'Спам. Больше не принимаем — разблокировать можно в Настройках → Приём заявок → Чёрный список':'Отмечено как спам','success');closeChat();}
    else{toast('Чат возвращён из спама','success');openChat(S.cur,true);}
    loadList();
  }

  /* ── Шаблоны ── */
  var tplBusy=false;
  async function loadTpl(force){
    if(S.tpl&&!force||tplBusy)return;tplBusy=true;
    var r=await rpc('kp_chat_tpl_list');tplBusy=false;
    if(ok(r))S.tpl=r.data;
  }
  function fill(body){
    var c=S.d&&S.d.chat||{},first=String(c.name||'').trim().split(/\s+/)[0]||'';
    return String(body).replace(/\{имя\}/gi,first).replace(/\{менеджер\}/gi,(S.d&&S.d.me||'').split(' ')[0]).replace(/\{компания\}/gi,(window.currentKeyData&&currentKeyData.company_name)||'');
  }
  async function tplMenu(e){
    e.stopPropagation();closeMenu();
    await loadTpl();
    var items=(S.tpl&&S.tpl.items)||[];
    var el=document.createElement('div');el.id='chMenu';el.className='ch-menu ch-tpl-menu';
    el.innerHTML=(items.length?items.map(function(t,i){return '<button data-i="'+i+'"><span>'+(t.common?kpIco('building'):kpIco('user'))+'</span><span class="ch-tpl-t"><b>'+esc(t.title||t.body.slice(0,30))+'</b><small>'+esc(t.body.slice(0,80))+'</small></span></button>';}).join('')
      :'<div class="ch-menu-note">Шаблонов пока нет</div>')+'<button data-a="manage"><span>' + kpIco('gear') + '</span>Настроить шаблоны</button>';
    document.body.appendChild(el);
    var r=e.target.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight;
    el.style.left=Math.max(8,Math.min(r.right-w,innerWidth-w-8))+'px';el.style.top=Math.max(8,r.top-h-6)+'px';
    el.addEventListener('click',function(ev){var b=ev.target.closest('button');if(!b)return;closeMenu();
      if(b.dataset.a==='manage'){tplManage();return;}
      var t=items[Number(b.dataset.i)],ta=document.getElementById('chText');if(!t||!ta)return;
      ta.value=(ta.value?ta.value.replace(/\s*$/,' '):'')+fill(t.body);grow(ta);ta.focus();});
    setTimeout(function(){document.addEventListener('pointerdown',function off(ev){if(!ev.target.closest('#chMenu')){closeMenu();document.removeEventListener('pointerdown',off,true);}},true);},0);
  }
  function tplManage(edit){
    var d=S.tpl||{items:[],canCommon:false},items=d.items||[];
    var e=edit!=null?items.find(function(t){return t.id===edit;}):null;
    var row=function(t){var mine=!t.common||d.canCommon;
      return '<div class="ch-tpl-row"><span>'+(t.common?'<span class="ch-tag">общий</span> ':'')+'<b>'+esc(t.title||'Без названия')+'</b><small>'+esc(t.body.slice(0,140))+'</small></span>'
        +(mine?'<span class="ch-tpl-acts"><button class="fin-link" onclick="kpChatTplEdit('+t.id+')">Изменить</button><button class="fin-link ch-danger" onclick="kpChatTplDel('+t.id+')">Удалить</button></span>':'')+'</div>';};
    dlg('<h3>Шаблоны ответов</h3><p class="settings-note">Свои шаблоны видите только вы. Общие видят все менеджеры'+(d.canCommon?' — их меняете вы (директор или администратор).':' — их ведёт директор или администратор.')
      +' В тексте можно писать {имя} — подставится имя клиента, {менеджер} — ваше имя.</p>'
      +'<div class="ch-tpl-list">'+(items.length?items.map(row).join(''):'<div class="wh-empty">Пока пусто</div>')+'</div>'
      +'<div class="lead-label" style="margin-top:12px">'+(e?'Изменить шаблон':'Новый шаблон')+'</div>'
      +'<input class="contacts-search-input" id="chTplTitle" maxlength="60" placeholder="Название, например «Стоимость монтажа»" value="'+esc(e?e.title:'')+'" style="width:100%;margin-bottom:6px">'
      +'<textarea id="chTplBody" class="ch-tpl-body" maxlength="2000" rows="4" placeholder="Текст ответа">'+esc(e?e.body:'')+'</textarea>'
      +(d.canCommon?'<label class="ch-check"><input type="checkbox" id="chTplCommon"'+(e&&e.common?' checked':'')+'> Общий — для всех менеджеров</label>':'')
      +'<div class="lead-btns"><button class="btn btn-primary btn-sm" onclick="kpChatTplSave('+(e?e.id:'null')+')">Сохранить</button>'
      +(e?'<button class="btn btn-ghost btn-sm" onclick="kpChatTplEdit(null)">Новый</button>':'')+'<button class="btn btn-ghost btn-sm" onclick="kpChatDlgClose()">Закрыть</button></div>');
  }
  async function tplSave(id){
    var t=(document.getElementById('chTplTitle')||{}).value||'',b=(document.getElementById('chTplBody')||{}).value||'',c=document.getElementById('chTplCommon');
    if(!b.trim()){toast('Напишите текст шаблона','error');return;}
    var r=await rpc('kp_chat_tpl_save',{p_id:id,p_title:t,p_body:b,p_common:!!(c&&c.checked)});
    if(!ok(r)){toast(msg(r,'Не сохранилось'),'error');return;}
    S.tpl=r.data;tplManage();toast('Шаблон сохранён','success');
  }
  async function tplDel(id){
    var r=await rpc('kp_chat_tpl_del',{p_id:id});
    if(!ok(r)){toast(msg(r,'Не удалилось'),'error');return;}
    S.tpl=r.data;tplManage();
  }

  /* ── Счётчик непрочитанных в меню ── */
  function setBadge(n){
    n=Number(n)||0;
    document.querySelectorAll('.sidebar-nav-item[data-page="chats"]').forEach(function(b){
      var x=b.querySelector('.ch-nav-badge');
      if(!n){if(x)x.remove();return;}
      if(!x){x=document.createElement('span');x.className='ch-nav-badge';b.appendChild(x);}
      x.textContent=n>99?'99+':n;
    });
  }
  async function pollBadge(){
    if(!window.currentKeyId)return;
    var r=await rpc('kp_chat_unread');if(ok(r)&&r.data.can)setBadge(r.data.unread);
  }

  /* ── Живое обновление ── */
  var ltimer=null,btimer=null,pendingChat={};
  function onLive(p){
    p=p&&p.payload||p||{};
    var id=Number(p.chat)||0;
    var page=(document.querySelector('.page.active')||{}).id||'';
    if(id)pendingChat[id]=1;
    clearTimeout(ltimer);ltimer=setTimeout(function(){
      var ids=pendingChat;pendingChat={};
      if(page==='page-chats'||document.getElementById('page-chats')&&document.getElementById('page-chats').classList.contains('active')){
        loadList();if(S.cur&&ids[S.cur])openChat(S.cur,true);
      }else{clearTimeout(btimer);btimer=setTimeout(pollBadge,200);}
      dealBlockRefresh();
    },350);
  }
  var hooked=false;
  function hookLive(){
    if(hooked)return;
    var ch=window.kpLiveChannel;
    if(!ch||typeof ch.on!=='function'){setTimeout(hookLive,1500);return;}
    hooked=true;ch.on('broadcast',{event:'chat'},onLive);
  }
  document.addEventListener('visibilitychange',function(){
    if(document.hidden||!ready)return;
    var pg=document.getElementById('page-chats');
    if(pg&&pg.classList.contains('active')){loadList();if(S.cur)openChat(S.cur,true);}else pollBadge();
  });

  /* ── В карточке сделки: переписка с клиентом ── */
  var dealShown=null;
  async function dealBlock(id){
    dealShown=id;
    var r=await rpc('kp_chat_list',{p_quote_id:id});
    var body=document.getElementById('dpBody');
    if(!ok(r)||!body||dealShown!==id||!window._dealsActiveDeal||String(_dealsActiveDeal.id)!==String(id))return;
    var old=document.getElementById('dpChats');if(old)old.remove();
    var items=r.data.items||[];
    body.insertAdjacentHTML('beforeend','<div class="dp-fact dp-chats" id="dpChats"><div class="dp-fact-h">Переписка с клиентом</div>'
      +(items.length?items.map(function(c){return '<button class="dp-chat" onclick="kpChatFromDeal('+Number(c.id)+')">'+chIcon(c.channel)+'<span><b>'+esc((CH[c.channel]||CH.test).n)+'</b> · '+when(c.lastAt)
        +(c.unread?' <span class="ch-unread">'+c.unread+'</span>':'')+'<br><small>'+esc(c.lastText||'')+'</small></span></button>';}).join('')
        :'<span class="fin-muted fin-small">Чатов с этой сделкой нет. Чат привязывается в разделе «Чаты» → «Привязать».</span>')+'</div>');
  }
  function dealBlockRefresh(){var dp=document.getElementById('dealPanel');if(dp&&dp.classList.contains('open')&&dealShown)dealBlock(dealShown);}
  setTimeout(function hookDeal(){
    if(typeof window.openDealPanel!=='function'){setTimeout(hookDeal,500);return;}
    if(window.openDealPanel.__kpChat)return;
    var orig=window.openDealPanel;
    window.openDealPanel=function(hJson){
      var r=orig.apply(this,arguments);
      try{var h=typeof hJson==='string'?JSON.parse(hJson):hJson;if(h&&h.id&&canSee())dealBlock(h.id);}catch(e){}
      return r;
    };
    window.openDealPanel.__kpChat=true;
  },700);

  /* ── Ссылка #chat-123 ── */
  var pending=(location.hash.match(/^#chat-(\d+)$/)||[])[1]||null,ready=false;
  window.addEventListener('hashchange',function(){
    var m=location.hash.match(/^#chat-(\d+)$/);if(!m)return;
    pending=m[1];if(ready)openPending();
  });
  function openPending(){
    if(!pending)return;
    var id=Number(pending);pending=null;
    history.replaceState(null,'',location.pathname+location.search);
    openChat(id);
  }
  setTimeout(function wait(){
    if(!(window.currentKeyId&&document.body.dataset.crmRole&&window.sb)){setTimeout(wait,1500);return;}
    if(!canSee())return;
    ready=true;hookLive();pollBadge();openPending();
  },2000);

  /* ════════ Настройки → «Чаты» ════════ */
  var cf=null,form=null;
  var FIELDS={
    wazzup:[['apiKey','Ключ API Wazzup','password'],['channel','ID канала — только если в Wazzup несколько номеров, а нужен один','text']],
    greenapi:[['apiUrl','Адрес API (apiUrl из кабинета Green API)','text'],['instance','idInstance','text'],['apiToken','apiTokenInstance','password']],
    vk:[['group','ID сообщества (цифры)','text'],['groupToken','Ключ доступа сообщества','password']],
    avito:[['clientId','Client ID','text'],['clientSecret','Client Secret','password']],
    mail:[['login','Адрес почты','text'],['password','Пароль приложения (не обычный пароль от почты)','password'],['fromName','Имя отправителя, например «Климат-Сервис»','text'],
      ['host','IMAP-сервер — только если почта не Яндекс, Mail.ru, Gmail, Rambler','text'],['port','IMAP порт (обычно 993)','text'],['smtp','SMTP-сервер','text'],['smtpPort','SMTP порт (465 или 587)','text']]
  };
  function guide(p,c){
    var hook=c?'<code class="lead-code-inline">'+esc(API+'/chat/hook/'+p+'/'+c.token)+'</code>':'';
    if(p==='tgbiz'){
      var bot=cf.tgBot?'@'+esc(String(cf.tgBot).replace(/^@/,'')):'служебному боту КП Мастер';
      return '<ol><li>На аккаунте компании должен быть <b>Telegram Premium</b> (это условие Telegram для бизнес-функций).</li>'
        +'<li>С этого аккаунта отправьте '+bot+' код <b>'+esc(c&&c.info&&c.info.code||'— появится после сохранения')+'</b> — так мы поймём, чей аккаунт.</li>'
        +'<li>Telegram → <b>Настройки → Telegram для бизнеса → Чат-боты</b> → впишите '+bot+' и включите «Управление сообщениями».</li>'
        +'<li>Нажмите «Проверить». Клиенты пишут вам как обычно — на ваш аккаунт, бота они не видят.</li></ol>'
        +(cf.tgBot?'':'<p class="lead-warn">Служебный бот на сервере ещё не настроен — подключение заработает, когда его включат.</p>');
    }
    if(p==='wazzup')return '<ol><li>Зарегистрируйтесь на wazzup24.ru, подключите номер WhatsApp или Max и оплатите подписку.</li>'
      +'<li>Кабинет Wazzup → <b>Интеграции → API</b> → скопируйте ключ и вставьте выше → «Сохранить».</li><li>Нажмите «Проверить» — адрес для сообщений мы пропишем в Wazzup сами.</li></ol>';
    if(p==='greenapi')return '<ol><li>Кабинет green-api.com → создайте инстанс (WhatsApp или Max), отсканируйте QR-код телефоном.</li>'
      +'<li>Скопируйте <b>apiUrl</b>, <b>idInstance</b> и <b>apiTokenInstance</b> в поля выше → «Сохранить».</li><li>Нажмите «Проверить» — адрес для сообщений мы пропишем сами.</li></ol>';
    if(p==='vk')return '<ol><li>Сообщество → <b>Управление → Сообщения</b> → включите сообщения сообщества.</li>'
      +'<li><b>Управление → Работа с API → Ключи доступа</b> → создайте ключ с правами «Сообщения сообщества» и «Управление сообществом». Вставьте его и ID сообщества выше → «Сохранить».</li>'
      +'<li>Нажмите «Проверить» — мы сами пропишем Callback API.'+(hook?' Если не получится — во вкладке Callback API добавьте сервер с адресом '+hook+', версия API 5.199, включите типы «Входящее сообщение», «Исходящее сообщение», «Редактирование сообщения».':'')+'</li></ol>';
    if(p==='avito')return '<ol><li>Нужен тариф Авито с доступом к API (для компаний).</li><li>avito.ru/professionals/api → скопируйте <b>Client ID</b> и <b>Client Secret</b> выше → «Сохранить».</li>'
      +'<li>Нажмите «Проверить» — мы сами подпишемся на новые сообщения.</li></ol>';
    if(p==='mail')return '<ol><li>Создайте <b>пароль приложения</b> в настройках почты: Яндекс — «Безопасность → Пароли приложений», Mail.ru — «Безопасность → Пароли для внешних приложений», Gmail — «Безопасность → Пароли приложений» (нужна двухэтапная проверка).</li>'
      +'<li>В Яндексе и Mail.ru включите доступ по IMAP («Почтовые программы»).</li><li>Впишите адрес и пароль приложения → «Сохранить» → «Проверить».</li></ol>'
      +'<p>Письма уходят с вашего настоящего ящика через его сервер, поэтому не попадают в спам. Для почты на своём домене попросите того, кто настраивал почту, проверить записи SPF и DKIM.</p>'
      +'<p>Новые письма приходят в «Чаты» каждые 2 минуты. Старые письма не загружаются — только новые, начиная с подключения.</p>';
    if(p==='test')return '<p>Ничего настраивать не нужно. Кнопка «Написать от имени клиента» присылает сообщение как будто от клиента — так можно попробовать чаты, ответы, шаблоны и сделки.</p>';
    return '';
  }
  async function renderCard(){
    var card=document.getElementById('chatsCard'),box=document.getElementById('chatsCardBody');
    if(!card||!box)return;
    if(!window.currentKeyId||!document.body.dataset.crmRole){setTimeout(renderCard,1000);return;}
    if(!canManage()){card.style.display='none';return;}
    card.style.display='';
    if(!cf)box.innerHTML='<div class="wh-empty">Загрузка…</div>';
    var res=await rpc('kp_chat_conf_get');
    if(!ok(res)){box.innerHTML='<div class="wh-empty">'+esc(msg(res,'Не удалось загрузить настройки чатов'))+'</div>';return;}
    cf=res.data;drawCard();
  }
  function connState(c){
    if(!c.active)return '<span class="ch-cs ch-cs-off">выключен</span>';
    if(c.lastError)return '<span class="ch-cs ch-cs-err">'+esc(c.lastError)+'</span>';
    if(c.lastEventAt)return '<span class="ch-cs ch-cs-ok">работает · последнее событие '+esc(when(c.lastEventAt))+'</span>';
    return '<span class="ch-cs">ещё не проверен — нажмите «Проверить»</span>';
  }
  function drawCard(){
    var box=document.getElementById('chatsCardBody');if(!box||!cf)return;
    var s=cf.settings||{},html='';
    html+='<div class="ch-conns">'+(cf.conns.length?cf.conns.map(function(c){
      var pv=PROV[c.provider]||PROV.test,info=c.info||{};
      return '<div class="ch-conn"><div class="ch-conn-top">'+chIcon(pv.ch,18)+'<b>'+esc(c.title||pv.n)+'</b><span class="settings-note">'+esc(pv.n)+(info.account?' · '+esc(info.account):'')+' · чатов: '+Number(c.chats||0)+'</span></div>'
        +'<div>'+connState(c)+'</div>'
        +'<div class="lead-btns"><button class="btn btn-ghost btn-sm" onclick="kpChatConnCheck('+c.id+',this)">Проверить</button>'
        +'<button class="btn btn-ghost btn-sm" onclick="kpChatConnEdit('+c.id+')">Настроить</button>'
        +'<button class="btn btn-ghost btn-sm" onclick="kpChatConnToggle('+c.id+')">'+(c.active?'Выключить':'Включить')+'</button>'
        +(c.provider==='test'&&c.active?'<button class="btn btn-ghost btn-sm" onclick="kpChatTestMsg('+c.id+')">Написать от имени клиента</button>':'')
        +'<button class="btn btn-ghost btn-sm ch-danger" onclick="kpChatConnDel('+c.id+')">Удалить</button></div>'
        +'<div id="chConnX'+c.id+'"></div></div>';}).join(''):'<div class="settings-note">Пока ни одного канала. Добавьте первый — сообщения клиентов начнут приходить в раздел «Чаты».</div>')+'</div>';
    if(form)html+=formHtml();
    else html+='<div class="lead-label" style="margin-top:14px">Добавить канал</div><div class="ch-provs">'+Object.keys(PROV).map(function(p){var x=PROV[p];
      return '<button class="ch-prov" onclick="kpChatConnNew(\''+p+'\')">'+chIcon(x.ch,20)+'<span><b>'+esc(x.n)+'</b><small>'+esc(x.d)+'</small></span></button>';}).join('')+'</div>';
    html+='<div class="lead-label" style="margin-top:16px">Как работать</div>'
      +'<label class="ch-check"><input type="checkbox" '+(s.autoLead!==false?'checked':'')+' onchange="kpChatSet(\'autoLead\',this.checked)"> Новый клиент написал — сразу создать сделку в колонке «Новые»</label>'
      +'<label class="ch-check"><input type="checkbox" '+(s.sign?'checked':'')+' onchange="kpChatSet(\'sign\',this.checked)"> Подписывать сообщения клиенту именем сотрудника («— Ирина»)</label>'
      +'<p class="settings-note">Чаты видят директор, администраторы и менеджеры. Мастер, склад и бухгалтер чатов не видят. Если клиент удалит или изменит сообщение — у нас оно останется с пометкой.</p>';
    box.innerHTML=html;
  }
  function formHtml(){
    var c=form.id?cf.conns.find(function(x){return x.id===form.id;}):null,p=form.provider,pv=PROV[p];
    var f=FIELDS[p]||[],h='<div class="ch-form"><div class="lead-label">'+(c?'Настройки: ':'Новый канал: ')+esc(pv.n)+'</div>'
      +'<label class="tel-field"><span>Название (видно только сотрудникам)</span><input type="text" id="chcTitle" maxlength="60" value="'+esc(c?c.title:'')+'" placeholder="'+esc(pv.n+(p==='mail'?' — заявки':' — основной'))+'"></label>';
    if(f.length)h+='<div class="tel-fields">'+f.map(function(x){
      var filled=c&&c.filled&&c.filled[x[0]],pub=c&&c.pub&&c.pub[x[0]];
      var ph=x[2]==='password'?(filled?'сохранено — оставьте пустым, чтобы не менять':''):(pub?'':x[0]==='apiUrl'?'https://api.green-api.com':x[0]==='port'?'993':x[0]==='smtpPort'?'465':'');
      return '<label class="tel-field"><span>'+esc(x[1])+'</span><input type="'+x[2]+'" id="chcF_'+x[0]+'" autocomplete="off" value="'+esc(x[2]==='password'?'':(pub||''))+'" placeholder="'+esc(ph)+'"></label>';}).join('')+'</div>';
    h+='<details class="lead-guide" style="margin-top:10px" open><summary>Как подключить</summary><div class="lead-guide-body">'+guide(p,c)+'</div></details>';
    if(c&&c.info&&Array.isArray(c.info.channels)&&c.info.channels.length)h+='<div class="settings-note">Номера в Wazzup: '+c.info.channels.map(function(x){return esc((x.kind||'')+' '+(x.name||'')+' (ID '+(x.id||'')+')');}).join(', ')+'</div>';
    h+='<div class="lead-btns"><button class="btn btn-primary btn-sm" id="chcSave" onclick="kpChatConnSave()">Сохранить</button><button class="btn btn-ghost btn-sm" onclick="kpChatConnCancel()">Отмена</button></div></div>';
    return h;
  }
  async function connSave(){
    var p=form.provider,creds={};
    (FIELDS[p]||[]).forEach(function(x){var el=document.getElementById('chcF_'+x[0]);if(el&&el.value.trim())creds[x[0]]=el.value.trim();});
    var c=form.id?cf.conns.find(function(x){return x.id===form.id;}):null;
    var need={wazzup:['apiKey'],greenapi:['instance','apiToken'],vk:['group','groupToken'],avito:['clientId','clientSecret'],mail:['login','password']}[p]||[];
    var miss=need.filter(function(k){return !creds[k]&&!(c&&c.filled&&c.filled[k]);});
    if(miss.length){toast('Заполните обязательные поля','error');return;}
    if(p==='greenapi'&&!creds.apiUrl&&!(c&&c.filled&&c.filled.apiUrl))creds.apiUrl='https://api.green-api.com';
    if(p==='mail'&&creds.login&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(creds.login)){toast('Проверьте адрес почты','error');return;}
    var b=document.getElementById('chcSave');if(b){b.disabled=true;b.textContent='Сохраняю…';}
    var res=await rpc('kp_chat_conn_save',{p_id:form.id||null,p_provider:p,p_title:(document.getElementById('chcTitle')||{}).value||'',p_creds:creds,p_active:null});
    if(!ok(res)){toast(msg(res,'Не сохранилось'),'error');if(b){b.disabled=false;b.textContent='Сохранить';}return;}
    cf=res.data;var id=res.data.savedId;
    form=p==='tgbiz'&&!c?{id:id,provider:p}:null;     // Telegram: остаёмся в форме — там код для бота
    drawCard();toast('Сохранено','success');
    if(p!=='tgbiz')check(id);
  }
  async function check(id,btn){
    if(btn){btn.disabled=true;btn.textContent='Проверяю…';}
    var x=document.getElementById('chConnX'+id);if(x)x.innerHTML='<div class="settings-note">Проверяю подключение…</div>';
    var r=await post('/chat/check',{conn_id:id});
    toast(r.message||(r.ok?'Работает':'Не получилось'),r.ok?'success':'error');
    await renderCard();
    x=document.getElementById('chConnX'+id);if(x&&!r.ok)x.innerHTML='<div class="lead-warn settings-note">'+esc(r.message||'')+'</div>';
  }
  async function toggle(id){
    var c=cf.conns.find(function(x){return x.id===id;});if(!c)return;
    var res=await rpc('kp_chat_conn_save',{p_id:id,p_provider:c.provider,p_title:c.title,p_creds:{},p_active:!c.active});
    if(!ok(res)){toast(msg(res,'Не получилось'),'error');return;}
    cf=res.data;drawCard();
  }
  function del(id,yes){
    var x=document.getElementById('chConnX'+id);
    if(!yes){if(x)x.innerHTML='<div class="lead-confirm">Удалить канал? Переписка останется в «Чатах», но ответить по ней будет нельзя. <button class="btn btn-danger btn-sm" onclick="kpChatConnDel('+id+',true)">Удалить</button> <button class="btn btn-ghost btn-sm" onclick="this.closest(\'.lead-confirm\').remove()">Отмена</button></div>';return;}
    rpc('kp_chat_conn_del',{p_id:id}).then(function(res){if(!ok(res)){toast(msg(res,'Не удалилось'),'error');return;}cf=res.data;form=null;drawCard();toast('Канал удалён','success');});
  }
  async function setOpt(k,v){
    var o={};o[k]=v;var res=await rpc('kp_chat_settings_save',{p_settings:o});
    if(!ok(res)){toast(msg(res,'Не сохранилось'),'error');return;}
    cf=res.data;toast('Сохранено','success');
  }
  function testMsg(id){
    var c=cf.conns.find(function(x){return x.id===id;});if(!c)return;
    var x=document.getElementById('chConnX'+id);if(!x)return;
    x.innerHTML='<div class="ch-form"><div class="tel-fields"><label class="tel-field"><span>Клиент</span><input id="chtName" value="Тестовый клиент" maxlength="60"></label>'
      +'<label class="tel-field"><span>Телефон</span><input id="chtPhone" value="+7 900 123-45-67" maxlength="30"></label></div>'
      +'<label class="tel-field" style="margin-top:8px"><span>Сообщение</span><textarea id="chtText" rows="2" maxlength="1000">Здравствуйте! Сколько стоит установка кондиционера в однокомнатной квартире?</textarea></label>'
      +'<div class="lead-btns"><button class="btn btn-primary btn-sm" id="chtSend">Отправить как клиент</button><button class="btn btn-ghost btn-sm" onclick="this.closest(\'.ch-form\').remove()">Закрыть</button></div></div>';
    document.getElementById('chtSend').onclick=async function(){
      var name=document.getElementById('chtName').value.trim()||'Тестовый клиент',phone=document.getElementById('chtPhone').value.trim();
      var text=document.getElementById('chtText').value.trim();if(!text)return;
      this.disabled=true;
      try{
        var r=await fetch(API+'/chat/hook/test/'+c.token,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({chat:{id:'t-'+phone.replace(/\D/g,'')+'-'+name,name:name,phone:phone},text:text})});
        if(!r.ok)throw new Error();
        toast('Сообщение пришло — откройте раздел «Чаты»','success');
      }catch(e){toast('Сервер чатов не ответил','error');}
      this.disabled=false;
    };
  }

  Object.assign(window,{renderChatsPage:render,kpChatsRenderCard:renderCard,kpChatOpen:function(id,hl){openChat(id,false,hl);},kpChatBack:closeChat,
    kpChatFilter:function(f){S.filter=f;loadList();},kpChatSearch:function(v){S.q=v.trim();clearTimeout(stimer);stimer=setTimeout(loadList,350);},
    kpChatSpamAsk:spamAsk,kpChatSpamGo:function(){spamSet(true,(document.getElementById('chSpamBlock')||{}).checked);},kpChatOlder:older,kpChatJump:jump,kpChatFile:openFile,kpChatSend:send,kpChatRetry:retry,kpChatReact:react,kpChatHistory:showHistory,
    kpChatCancel:cancel,kpChatUnfile:function(i){S.files.splice(i,1);drawCompose();},
    kpChatMode:function(m){S.mode=m;if(m==='note'){S.edit=null;S.files=[];}drawCompose();var t=document.getElementById('chText');if(t)t.focus();},
    kpChatAttach:function(){var i=document.createElement('input');i.type='file';i.multiple=true;i.onchange=function(){addFiles(i.files);};i.click();},
    kpChatTpl:tplMenu,kpChatTplEdit:function(id){tplManage(id);},kpChatTplSave:tplSave,kpChatTplDel:tplDel,kpChatDlgClose:dlgClose,
    kpChatDeal:openDeal,kpChatLink:link,kpChatLinkPick:linkPick,kpChatAssign:assign,
    kpChatFromDeal:function(id){if(typeof closeDealPanel==='function')closeDealPanel();openChat(id);},
    kpChatsSetup:function(){if(typeof navTo==='function')navTo('settings');setTimeout(function(){var c=document.getElementById('chatsCard');if(c)c.scrollIntoView({behavior:'smooth',block:'start'});},300);},
    kpChatConnNew:function(p){form={id:null,provider:p};drawCard();},kpChatConnEdit:function(id){var c=cf.conns.find(function(x){return x.id===id;});if(c){form={id:id,provider:c.provider};drawCard();}},
    kpChatConnCancel:function(){form=null;drawCard();},kpChatConnSave:connSave,kpChatConnCheck:check,kpChatConnToggle:toggle,kpChatConnDel:del,kpChatSet:setOpt,kpChatTestMsg:testMsg});
})();
