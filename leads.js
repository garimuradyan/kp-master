/* Шаг 6. Заявки с сайтов и магазинов.
   • Настройки → «Приём заявок с сайта»: секретная ссылка, код для сайта, кому отдавать заявки, инструкции, журнал.
   • Раз в минуту программа спрашивает новые заявки → всплывает уведомление, заявка появляется в «Сделках» и «Канбане».
   • Карточка сделки: что пришло с сайта (состав, комментарий, страница, метки) и кнопка «Взять себе».
   • Ссылка …/#lead-123 открывает сделку. */
(function(){
  var API=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?'http://localhost:8787':'https://api.kpmaster.online';
  var st=null,busy=false,openGuide='';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function canManage(){return typeof kpRoleCanManageEmployees==='function'&&kpRoleCanManageEmployees(getCrmRole());}
  function canSee(){var r=typeof getCrmRole==='function'?kpNormRole(getCrmRole()):'';return r==='director'||r==='admin'||r==='manager'||r==='accountant';}
  function link(){return st?API+'/lead/'+st.token:'';}
  function snippet(){return st?'<script src="'+API+'/f.js" data-key="'+st.token+'" async></'+'script>':'';}
  function copy(text,msg){
    var done=function(){toast(msg||'Скопировано','success');};
    try{navigator.clipboard.writeText(text).then(done,function(){fallback();});}catch(e){fallback();}
    function fallback(){var t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();try{document.execCommand('copy');done();}catch(e){}t.remove();}
  }
  var SRC={tilda:'Tilda',woocommerce:'WooCommerce',insales:'InSales',shopscript:'Shop-Script',bitrix:'Битрикс',form:'форма сайта',site:'сайт',test:'проверка'};
  function srcName(s){return SRC[s]||s||'сайт';}
  function prettyPhone(d){d=String(d||'');return d.length===11&&d[0]==='7'?'+7 '+d.slice(1,4)+' '+d.slice(4,7)+'-'+d.slice(7,9)+'-'+d.slice(9):'+'+d;}
  function fmtTime(iso){var d=new Date(iso);return isNaN(d)?'':d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}

  /* ── Инструкции по площадкам ── */
  function guides(){
    var L='<code class="lead-code-inline">'+esc(link())+'</code>';
    var C='<code class="lead-code-inline">'+esc(snippet())+'</code>';
    return [
      ['any','Любой сайт (формы «Заказать звонок», «Рассчитать»)',
        '<ol><li>Скопируйте код ниже и вставьте его на все страницы сайта перед <code>&lt;/body&gt;</code> (обычно это делается в настройках сайта: «Код в подвале», «Счётчики», «HTML-код»).</li>'
        +'<li>Отправьте любую форму на сайте с телефоном — заявка появится в «Сделках» в течение минуты.</li></ol>'
        +'<p>Код сам находит формы с телефоном или почтой и не мешает их работе: письма вам приходят как раньше. Форму, которую не нужно присылать, отметьте атрибутом <code>data-kp-ignore</code>.</p>'+C],
      ['tilda','Tilda',
        '<ol><li>Tilda → Настройки сайта → <b>Формы</b> → <b>Webhook</b>.</li><li>В поле «Адрес» вставьте ссылку: '+L+' и нажмите «Добавить». Tilda отправит проверку — программа ответит «ok».</li>'
        +'<li>Откройте каждую форму и корзину на страницах → Контент → «Сервисы приёма данных» → отметьте Webhook → «Опубликовать».</li></ol>'
        +'<p>Из корзины придут товары, количество и сумма; из формы — имя, телефон, комментарий и остальные поля.</p>'],
      ['wp','WordPress и WooCommerce',
        '<p><b>Заказы WooCommerce:</b> WooCommerce → Настройки → Дополнительно → <b>Вебхуки</b> → «Добавить». Тема — «Заказ создан», URL доставки — '+L+', версия API — WP REST API v3 → «Сохранить».</p>'
        +'<p><b>Формы (Contact Form 7, Elementor, WPForms и др.):</b> вставьте код из пункта «Любой сайт» в подвал сайта (например, плагином «Insert Headers and Footers») — формы с телефоном начнут приходить сами.</p>'],
      ['shopscript','Shop-Script (Webasyst)',
        '<p><b>Заказы из корзины — плагин «КП Мастер»:</b></p><ol><li><a href="files/kpmaster-shop-script-plugin.zip" download>Скачайте плагин</a> и распакуйте папку <code>kpmaster</code> в <code>wa-apps/shop/plugins/</code> на хостинге.</li>'
        +'<li>В файл <code>wa-config/apps/shop/plugins.php</code> добавьте строку <code>&#39;kpmaster&#39; =&gt; true,</code> (или установите плагин через «Инсталлер → Плагины → Загрузить»).</li>'
        +'<li>Магазин → Плагины → «КП Мастер — заказы в CRM» → вставьте ссылку '+L+' → «Сохранить».</li></ol>'
        +'<p>Каждый новый заказ придёт сделкой: покупатель, телефон, почта, адрес, товары, сумма и номер заказа.</p>'
        +'<p><b>Формы «Заказать звонок» и «Купить в 1 клик»:</b> вставьте код из пункта «Любой сайт» в шаблон <code>index.html</code> темы перед <code>&lt;/body&gt;</code>.</p>'],
      ['bitrix','1С-Битрикс',
        '<p><b>Формы:</b> вставьте код из пункта «Любой сайт» в шаблон сайта перед <code>&lt;/body&gt;</code> (Настройки → Шаблоны сайтов → footer).</p>'
        +'<p><b>Заказы интернет-магазина:</b> программист добавляет в <code>/local/php_interface/init.php</code> обработчик события <code>OnSaleOrderSaved</code>, который отправляет POST с JSON <code>{"name","phone","email","comment","items":[{"name","qty","price"}],"total"}</code> на адрес '+L+'.</p>'],
      ['insales','InSales',
        '<ol><li>Бэк-офис → Настройки → <b>Вебхуки</b> (или «Приложения → Разработчикам → Вебхуки»).</li><li>Добавьте вебхук: событие «Создание заказа» (<code>orders/create</code>), формат JSON, адрес '+L+'.</li></ol>'],
      ['dev','Для программиста (свой сайт, CRM, бот)',
        '<p>POST на '+L+' — JSON, form-data или x-www-form-urlencoded. Поля:</p>'
        +'<pre class="lead-pre">{\n  "name": "Анна", "phone": "+7 912 345-67-89", "email": "a@mail.ru",\n  "address": "ул. Ленина 1", "comment": "Позвоните после 18:00",\n  "items": [{"name": "Haier Flexis 25", "qty": 1, "price": 52900}],\n  "total": 52900, "page": "https://site.ru/cart"\n}</pre>'
        +'<p>Обязательно — телефон или почта. Ответ <code>{"ok":true,"id":…}</code>. Повтор той же заявки за 30 минут не создаёт вторую сделку. Не больше 30 заявок в час с одного адреса.</p>'
        +'<p>Из своего кода на странице, где уже стоит код из «Любой сайт»: <code>kpLead({name, phone, comment})</code>.</p>'],
      ['avito','Авито',
        '<p>Сообщения и звонки с Авито подключаются в разделе «Чаты» (следующий этап). Там же они будут превращаться в сделки.</p>']
    ];
  }

  /* ── Карточка в настройках ── */
    async function renderCard(){
    var card=document.getElementById('leadsCard'),box=document.getElementById('leadsCardBody');
    if(!card||!box)return;
    if(!window.currentKeyId||!document.body.dataset.crmRole){setTimeout(renderCard,1000);return;}  // вход ещё не завершён
    if(!canManage()){card.style.display='none';return;}
    card.style.display='';
    if(!st)box.innerHTML='<div class="wh-empty">Загрузка…</div>';
    var res=await sb.rpc('kp_lead_inbox_get',rpcAuthParams());
    if(!ok(res)){box.innerHTML='<div class="wh-empty">'+esc((res&&res.data&&res.data.message)||'Не удалось загрузить настройки заявок')+'</div>';return;}
    st=res.data;draw();
  }
  function draw(){
    var box=document.getElementById('leadsCardBody');if(!box||!st)return;
    var s=st.settings||{},people=st.people||[];
    var assign=s.assign||'';
    var log=(st.log||[]).map(function(l){
      var cls={error:'lead-log-err',blocked:'lead-log-err',spam:'lead-log-err',repeat:'lead-log-rep'}[l.status]||'lead-log-ok';
      var tag={error:'не принята',blocked:'чёрный список',spam:'спам',repeat:'повтор'}[l.status]||'сделка';
      if(l.status==='spam'&&l.quoteId)return '<div class="lead-log-row"><span class="lead-log-time">'+fmtTime(l.at)+'</span><span class="lead-log-tag '+cls+'">'+tag+'</span>'
        +'<span class="lead-log-main">'+esc(l.client||'—')+' · '+esc(srcName(l.source))+'</span><button class="fin-link" onclick="kpLeadSpam('+Number(l.quoteId)+',false)">Не спам</button></div>';
      return '<div class="lead-log-row"><span class="lead-log-time">'+fmtTime(l.at)+'</span><span class="lead-log-tag '+cls+'">'+tag+'</span>'
        +'<span class="lead-log-main">'+esc(l.client||'—')+' · '+esc(srcName(l.source))+'<br><span class="lead-log-msg">'+esc(l.message||'')+'</span></span>'
        +(l.quoteId?'<button class="fin-link" onclick="kpLeadOpen('+Number(l.quoteId)+')">Открыть</button>':'')+'</div>';
    }).join('')||'<div class="lead-empty">Заявок пока не было. Нажмите «Отправить тестовую заявку», чтобы проверить.</div>';
    var g=guides().map(function(x){
      return '<details class="lead-guide"'+(openGuide===x[0]?' open':'')+' ontoggle="kpLeadGuide(\''+x[0]+'\',this.open)"><summary>'+esc(x[1])+'</summary><div class="lead-guide-body">'+x[2]+'</div></details>';
    }).join('');
    box.innerHTML=
      '<div class="lead-label">Ваша ссылка для заявок</div>'
      +'<div class="lead-code" id="leadLink">'+esc(link())+'</div>'
      +'<div class="lead-btns"><button class="btn btn-ghost btn-sm" onclick="kpLeadCopy(\'link\')">Копировать ссылку</button>'
      +'<button class="btn btn-ghost btn-sm" onclick="kpLeadCopy(\'code\')">Копировать код для сайта</button>'
      +'<button class="btn btn-primary btn-sm" id="leadTestBtn" onclick="kpLeadTest()">Отправить тестовую заявку</button></div>'
      +'<div class="lead-label" style="margin-top:14px">Кому отдавать новые заявки</div>'
      +'<div class="lead-assign">'
      +'<label><input type="radio" name="leadAssign" value=""'+(assign===''?' checked':'')+' onchange="kpLeadSave()"> Никому — менеджеры берут сами кнопкой «Взять себе»</label>'
      +'<label><input type="radio" name="leadAssign" value="one"'+(assign==='one'?' checked':'')+' onchange="kpLeadSave()"> Всегда одному: <select id="leadPerson" onchange="kpLeadSave()"'+(people.length?'':' disabled')+'>'
        +(people.length?people.map(function(p){return '<option'+(p===s.person?' selected':'')+'>'+esc(p)+'</option>';}).join(''):'<option>нет менеджеров</option>')+'</select></label>'
      +'<label><input type="radio" name="leadAssign" value="round"'+(assign==='round'?' checked':'')+' onchange="kpLeadSave()"> По очереди между менеджерами</label>'
      +'</div>'+(assign==='round'?rrBlock(s):'')
      +'<p class="settings-note" style="margin:6px 0 0">Если клиент уже обращался — заявка уйдёт менеджеру, который вёл его раньше.</p>'
      +'<p class="settings-note" style="margin:4px 0 0">Новая заявка сразу появляется в «Сделках» и «Канбане» и всплывает уведомлением у всех, у кого открыта программа.</p>'
      +'<div class="lead-label" style="margin-top:14px">Как подключить</div>'+g
      +'<div class="lead-label" style="margin-top:14px">Последние заявки</div><div class="lead-log">'+log+'</div>'
      +'<div class="lead-label" style="margin-top:14px">Чёрный список</div>'
      +((st.blocks||[]).length?'<div class="lead-log">'+st.blocks.map(function(x){
          return '<div class="lead-log-row"><span class="lead-log-tag lead-log-err">'+(x.kind==='phone'?'телефон':x.kind==='email'?'почта':'чат')+'</span><span class="lead-log-main">'
            +esc(x.kind==='phone'?prettyPhone(x.value):x.value)+(x.note?' · '+esc(x.note):'')+'<br><span class="lead-log-msg">'+esc(x.by||'')+' · '+fmtTime(x.at)+'</span></span>'
            +'<button class="fin-link" onclick="kpLeadUnblock(\''+esc(x.kind)+'\',\''+esc(x.value)+'\')">Разблокировать</button></div>';}).join('')+'</div>'
        :'<div class="lead-empty" style="padding:0">Пусто. Сюда попадают телефоны, почты и чаты, когда сотрудник отмечает заявку или чат «Спам» с галочкой «больше не принимать».</div>')
      +'<div class="lead-rotate"><button class="fin-link" onclick="kpLeadRotate(false)">Сменить ссылку</button> <span class="settings-note">— если ссылку узнали посторонние и шлют спам.</span><span id="leadRotateConfirm"></span></div>';
  }
  /* ── Очередь: у сайта и у каждого подключения чатов своя (люди, порядок, время на ответ) ── */
  var PROVN={tgbiz:'Telegram',wazzup:'WhatsApp / Max (Wazzup)',greenapi:'WhatsApp / Max (Green API)',vk:'ВКонтакте',avito:'Авито',mail:'Почта',test:'Тестовый канал'};
  var rrOpen={};
  function rrConf(s,q){
    if(q==='site')return {on:s.rr_site!==false,members:s.rr_members,timeout:Number(s.rr_timeout)||0};
    var c=(s.rr_ch||{})[q.slice(1)]||{};
    return {on:!!c.on,members:c.members,timeout:Number(c.timeout)||0};
  }
  function rrSection(s,q,title,sub,off){
    var cf=rrConf(s,q),qq=st.queue||[];
    var isIn=function(m){return !Array.isArray(cf.members)||cf.members.indexOf(m.id)>-1;};
    var last=function(m){return (m.last||{})[q]||'';};
    var order=qq.slice().sort(function(x,y){var a=last(x),b=last(y);if(!a&&b)return -1;if(a&&!b)return 1;if(a!==b)return a<b?-1:1;return x.name<y.name?-1:1;});
    var free=order.filter(function(m){return isIn(m)&&!m.paused&&!m.away;});
    var next=cf.on&&free.length?free[0].id:'';
    var rows=qq.map(function(m){
      var tag=!isIn(m)?'':m.away?'<span class="rr-tag rr-away">в отпуске до '+fmtDay(m.away)+'</span>':m.paused?'<span class="rr-tag rr-pause">пауза</span>':m.id===next?'<span class="rr-tag rr-next">следующий</span>':'';
      return '<label class="ch-check rr-row"><input type="checkbox" data-rrm="'+esc(m.id)+'"'+(isIn(m)?' checked':'')+' onchange="kpLeadSave()"><span>'+esc(m.name)+' '+tag
        +(last(m)?'<span class="rr-last">последнее: '+fmtTime(last(m))+'</span>':'')+'</span>'
        +(m.paused?'<button type="button" class="fin-link" onclick="kpLeadRrResume(\''+esc(m.id)+'\');return false">Снять паузу</button>':'')+'</label>';
    }).join('')||'<div class="lead-empty" style="padding:0">Менеджеров нет — добавьте в «Сотрудниках».</div>';
    var opts=[0,5,10,15,30,60,120,240].map(function(v){return '<option value="'+v+'"'+(v===cf.timeout?' selected':'')+'>'+(v?v+' мин':'не передавать')+'</option>';}).join('');
    var state=cf.on?'по очереди'+(cf.timeout?' · '+cf.timeout+' мин':''):'не раздаются';
    return '<details class="rr-sec" data-rrq="'+esc(q)+'"'+(rrOpen[q]?' open':'')+' ontoggle="kpLeadRrOpen(\''+esc(q)+'\',this.open)">'
      +'<summary><span class="rr-sec-t">'+esc(title)+(sub?' <span class="rr-sec-sub">'+esc(sub)+'</span>':'')+'</span><span class="rr-sec-st'+(cf.on?' on':'')+'">'+state+'</span></summary>'
      +'<div class="rr-sec-body">'
      +(off?'<div class="settings-note" style="margin:0 0 6px">Подключение выключено в Настройках → Чаты.</div>':'')
      +'<label class="ch-check"><input type="checkbox" data-rron'+(cf.on?' checked':'')+' onchange="kpLeadSave()"><span>Раздавать по очереди</span></label>'
      +'<div class="rr-timeout"><span>Не ответил за</span><select data-rrt onchange="kpLeadSave()">'+opts+'</select><span>— передать следующему</span></div>'
      +'<div class="lead-label" style="margin-top:8px">Кто в очереди</div><div class="rr-list">'+rows+'</div>'
      +'</div></details>';
  }
  function rrBlock(s){
    var conns=st.conns||[];
    return '<div class="rr-box">'
      +'<p class="settings-note" style="margin:0 0 8px">У каждого источника своя очередь: свои люди, свой порядок и своё время на ответ.</p>'
      +rrSection(s,'site','Заявки с сайта','',false)
      +conns.map(function(c){return rrSection(s,'c'+c.id,c.title||PROVN[c.provider]||'Чат',c.title?(PROVN[c.provider]||''):'',!c.active);}).join('')
      +(conns.length?'':'<p class="settings-note" style="margin:6px 0 0">Чаты подключаются в Настройках → Чаты — после этого у каждого появится своя очередь.</p>')
      +'<p class="settings-note" style="margin:8px 0 0">В очередь чатов попадает только новый клиент (написал впервые). «Ответил» — нажал «Беру в работу», сменил стадию или написал клиенту. '
      +'Никто не взял — обращение становится свободным, вам придёт уведомление. Следующим получает тот, кто дольше всех без нового обращения в этой очереди; '
      +'кто на паузе или в отпуске — пропускается. Постоянный клиент уходит своему менеджеру. Спам не занимает очередь. Звонки распределяет АТС.</p>'
      +'</div>';
  }
  function fmtDay(s){var p=String(s||'').slice(0,10).split('-');return p.length===3?p[2]+'.'+p[1]:'';}
  async function rrResume(id){
    var res=await sb.rpc('kp_rr_pause',Object.assign(rpcAuthParams(),{p_employee_id:id,p_paused:false}));
    if(ok(res)){toast('Пауза снята','success');renderCard();}else toast((res&&res.data&&res.data.message)||'Не удалось','error');
  }
  async function save(){
    var a=(document.querySelector('input[name="leadAssign"]:checked')||{}).value||'';
    var person=(document.getElementById('leadPerson')||{}).value||'';
    var p={assign:a,person:person,notifyOwner:false},o=(st&&st.settings)||{};
    ['rr_site','rr_timeout','rr_members','rr_ch'].forEach(function(k){if(k in o)p[k]=o[k];});
    document.querySelectorAll('.rr-sec').forEach(function(sec){
      var q=sec.getAttribute('data-rrq'),on=!!(sec.querySelector('[data-rron]')||{}).checked,t=Number((sec.querySelector('[data-rrt]')||{}).value)||0;
      var mem=Array.prototype.map.call(sec.querySelectorAll('input[data-rrm]:checked'),function(x){return x.getAttribute('data-rrm');});
      if(q==='site'){p.rr_site=on;p.rr_timeout=t;p.rr_members=mem;}
      else{p.rr_ch=p.rr_ch||{};p.rr_ch[q.slice(1)]={on:on,timeout:t,members:mem};}
    });
    var res=await sb.rpc('kp_lead_inbox_save',Object.assign(rpcAuthParams(),{p_settings:p}));
    if(ok(res)){st.settings=res.data.settings;toast('Сохранено','success');if(a==='round')renderCard();else draw();}
    else{toast((res&&res.data&&res.data.message)||'Не удалось сохранить','error');draw();}
  }
  function rotate(confirmed){
    var c=document.getElementById('leadRotateConfirm');
    if(!confirmed){if(c)c.innerHTML='<div class="lead-confirm">Старая ссылка и код на сайте перестанут работать — их нужно будет заменить везде. <button class="btn btn-danger btn-sm" onclick="kpLeadRotate(true)">Сменить</button> <button class="btn btn-ghost btn-sm" onclick="document.getElementById(\'leadRotateConfirm\').innerHTML=\'\'">Отмена</button></div>';return;}
    sb.rpc('kp_lead_inbox_rotate',rpcAuthParams()).then(function(res){
      if(ok(res)){st.token=res.data.token;draw();toast('Ссылка заменена. Обновите её на сайте.','success');}
      else toast('Не удалось сменить ссылку','error');
    });
  }
  async function sendTest(){
    if(busy||!st)return;busy=true;
    var b=document.getElementById('leadTestBtn');if(b){b.disabled=true;b.textContent='Отправляю…';}
    try{
      var r=await fetch(link()+'?src=test',{method:'POST',headers:{'Content-Type':'text/plain'},
        body:JSON.stringify({name:'Тестовая заявка',phone:'+7 900 000-00-00',comment:'Проверка приёма заявок из настроек',items:[{name:'Кондиционер (пример)',qty:1,price:45000}],page:location.origin,test:true})});
      var j=await r.json().catch(function(){return{};});
      if(j.ok){toast(j.repeat?'Тест принят (повтор за 30 мин — дописан в ту же сделку)':'Тестовая заявка пришла — смотрите «Сделки»','success');await poll(true);}
      else toast('Заявка не принята: '+(j.code||r.status),'error');
    }catch(e){toast('Нет связи с сервером заявок','error');}
    busy=false;await renderCard();
  }

  /* ── Новые заявки раз в минуту ── */
  var lastId=null,timer=null;
  function maxId(){var m=0;(window.historyData||[]).forEach(function(h){var n=Number(h&&h.id)||0;if(n>m)m=n;});return m;}
  async function poll(silent){
    if(!window.sb||!window.currentKeyId||!canSee())return;
    if(lastId===null)lastId=maxId();
    var res=await sb.rpc('kp_leads_since',Object.assign(rpcAuthParams(),{p_since_id:lastId}));
    if(!ok(res))return;
    var list=res.data.leads||[];if(!list.length)return;
    var added=[];
    list.forEach(function(h){
      lastId=Math.max(lastId,Number(h.id)||0);
      if(!window.historyData)return;
      var ex=historyData.find(function(x){return String(x.id)===String(h.id);});
      if(ex)Object.assign(ex,h);else{historyData.unshift(h);added.push(h);}
    });
    if(!added.length)return;
    if(typeof updateHistoryBadge==='function')updateHistoryBadge();
    var page=(document.querySelector('.page.active')||{}).id||'';
    if(page==='page-kanban'&&typeof renderKanbanPage==='function')renderKanbanPage();
    if(page==='page-deals'&&typeof renderDealsPage==='function')renderDealsPage();
    if(page==='page-history'&&typeof renderHistory==='function')renderHistory();
    if(!silent){
      var h=added[0];
      toast(added.length>1?'Новые заявки с сайта: '+added.length:'Новая заявка: '+(h.clientName||'клиент')+(h.total?' · '+Math.round(h.total).toLocaleString('ru-RU')+' ₽':''),'success');
    }
  }
  // Без опроса по таймеру: база сама сообщает «пришла заявка №…» в живой канал компании (Supabase Realtime).
  // Запрос за данными — только когда заявка действительно пришла, при подключении и при возврате на вкладку.
  var live=null;
  async function startLive(){
    if(timer)return;timer=true;
    document.addEventListener('visibilitychange',function(){if(!document.hidden)poll(true);});
    if(!canSee())return;
    var res=await sb.rpc('kp_live_channel',rpcAuthParams());
    if(!ok(res)||!res.data.channel||typeof sb.channel!=='function'){poll(true);return;}
    live=sb.channel(res.data.channel,{config:{broadcast:{self:false}}})
      .on('broadcast',{event:'lead'},function(){poll(false);})
      .subscribe(function(status){if(status==='SUBSCRIBED')poll(true);});
    window.kpLiveChannel=live;
  }

  /* ── Открыть сделку (из журнала и по ссылке #lead-…) ── */
  function openLead(id){
    var h=(window.historyData||[]).find(function(x){return String(x.id)===String(id);});
    if(!h){toast('Сделка не найдена — возможно, удалена','error');return false;}
    if(typeof navTo==='function')navTo('deals');
    setTimeout(function(){if(typeof openDealPanel==='function')openDealPanel(h);},200);
    return true;
  }
  var pending=(location.hash.match(/^#lead-(\d+)$/)||[])[1]||null;
  if(pending){
    var tries=0,t=setInterval(function(){
      if(++tries>240){clearInterval(t);return;}
      if(!window.historyData||!window.currentKeyId||typeof navTo!=='function')return;
      var h=historyData.find(function(x){return String(x.id)===pending;});
      if(!h){if(tries%8===0)poll(true);return;}
      clearInterval(t);history.replaceState(null,'',location.pathname+location.search);openLead(pending);
    },250);
  }

  /* ── Блок заявки в карточке сделки ── */
  function dealBlock(h){
    if(!h||h.source!=='lead'||!h.lead)return '';
    var L=h.lead,items=(L.items||[]).map(function(x){return esc(x.name)+' × '+esc(x.qty)+(x.price?' — '+Math.round(x.price).toLocaleString('ru-RU')+' ₽':'');}).join('<br>');
    var utm=L.utm&&Object.keys(L.utm).length?Object.keys(L.utm).map(function(k){return esc(k.replace(/^utm_/,''))+': '+esc(L.utm[k]);}).join(', '):'';
    var rep=(L.repeats||[]).length;
    var me=window.currentEmployeeData&&currentEmployeeData.name||'';
    var take=!h.responsible_name&&typeof kpCanEditKP==='function'&&kpCanEditKP()
      ?'<button class="btn btn-primary btn-sm" onclick="kpLeadTake('+Number(h.id)+')">Взять себе</button>'
      :(me&&h.responsible_name===me&&L.rr_at&&!L.taken_at&&!L.rr_gave_up&&(h.status||'new')==='new'
        ?'<button class="btn btn-primary btn-sm" onclick="kpLeadTake('+Number(h.id)+')">Беру в работу</button><span class="rr-wait">иначе заявка уйдёт следующему</span>':'');
    return '<div class="dp-lead"><div class="dp-lead-head">'+(L.test?'Тестовая заявка':'Заявка')+' · '+esc(srcName(L.source))+(L.receivedAt?' · '+fmtTime(L.receivedAt):'')+'</div>'
      +(items?'<div class="dp-lead-row">'+items+'</div>':'')
      +(L.comment?'<div class="dp-lead-row dp-lead-comment">'+esc(L.comment).replace(/\n/g,'<br>')+'</div>':'')
      +(h.client&&h.client.email?'<div class="dp-lead-row">'+esc(h.client.email)+'</div>':'')
      +(L.site||L.page?'<div class="dp-lead-row dp-lead-muted">'+esc(L.site||L.page)+'</div>':'')
      +(utm?'<div class="dp-lead-row dp-lead-muted">Реклама: '+utm+'</div>':'')
      +(rep?'<div class="dp-lead-row dp-lead-muted">Клиент отправил заявку ещё '+rep+' раз(а)</div>':'')
      +(!h.responsible_name?'<div class="dp-lead-row lead-warn">Ответственного нет</div>':'')
      +'<div class="dp-lead-acts">'+take
      +(typeof kpCanEditKP==='function'&&kpCanEditKP()?'<button class="btn btn-ghost btn-sm dp-lead-spam" onclick="kpLeadSpamAsk('+Number(h.id)+')">Спам</button>':'')
      +'</div><div id="dpSpamBox"></div></div>';
  }
  async function take(id){
    var res=await sb.rpc('kp_lead_take',Object.assign(rpcAuthParams(),{p_id:id}));
    var h=(window.historyData||[]).find(function(x){return String(x.id)===String(id);});
    if(ok(res)){
      if(h){h.responsible_name=res.data.responsible;if(h.lead)h.lead.taken_at=new Date().toISOString();}
      toast('Заявка ваша','success');
    }else{
      if(h&&res&&res.data&&res.data.responsible)h.responsible_name=res.data.responsible;
      toast((res&&res.data&&res.data.message)||'Не удалось взять заявку','error');
    }
    if(h&&typeof openDealPanel==='function')openDealPanel(h);
    if(typeof renderDealsPage==='function'&&document.getElementById('page-deals')&&document.getElementById('page-deals').classList.contains('active'))renderDealsPage();
  }

  // встраиваемся в карточку сделки, не переписывая её
  setTimeout(function hook(){
    if(typeof window.openDealPanel!=='function'){setTimeout(hook,500);return;}
    if(window.openDealPanel.__kpLead)return;
    var orig=window.openDealPanel;
    window.openDealPanel=function(hJson){
      orig.apply(this,arguments);
      var h;try{h=typeof hJson==='string'?JSON.parse(hJson):hJson;}catch(e){return;}
      if(h&&h.id){var full=(window.historyData||[]).find(function(x){return String(x.id)===String(h.id);});if(full)h=full;}
      var body=document.getElementById('dpBody');
      if(body&&h&&h.source==='lead')body.insertAdjacentHTML('afterbegin',dealBlock(h));
    };
    window.openDealPanel.__kpLead=true;
  },300);

  setTimeout(function wait(){if(window.currentKeyId&&document.body.dataset.crmRole&&window.sb)startLive();else setTimeout(wait,1500);},2000);

  // спам не показываем в сделках и канбане
  function dropSpam(){if(window.historyData&&historyData.some(function(h){return h&&h.spam;}))historyData=window.historyData=historyData.filter(function(h){return !(h&&h.spam);});}
  setTimeout(function hookData(){
    if(typeof window._applyUserData!=='function'){setTimeout(hookData,500);return;}
    if(window._applyUserData.__kpLead)return;
    var orig=window._applyUserData;
    window._applyUserData=function(){dropSpam();var r=orig.apply(this,arguments);dropSpam();
      var p=(document.querySelector('.page.active')||{}).id||'';
      if(p==='page-kanban'&&typeof renderKanbanPage==='function')renderKanbanPage();
      return r;};
    window._applyUserData.__kpLead=true;dropSpam();
  },300);

  /* ── Спам и чёрный список ── */
  function spamAsk(id){
    var box=document.getElementById('dpSpamBox');if(!box)return;
    box.innerHTML='<div class="lead-confirm">Отметить заявку как спам? Она уберётся из сделок и не займёт очередь менеджеров.'
      +'<label class="lead-check" style="margin:4px 0 0;width:100%"><input type="checkbox" id="dpSpamBlock" checked> Больше не принимать заявки с этого телефона и почты</label>'
      +'<button class="btn btn-danger btn-sm" onclick="kpLeadSpam('+Number(id)+',true)">Это спам</button> <button class="btn btn-ghost btn-sm" onclick="document.getElementById(\'dpSpamBox\').innerHTML=\'\'">Отмена</button></div>';
  }
  async function spam(id,on){
    var block=on&&!!(document.getElementById('dpSpamBlock')||{}).checked;
    var res=await sb.rpc('kp_lead_spam',Object.assign(rpcAuthParams(),{p_id:id,p_spam:!!on,p_block:block}));
    if(!ok(res)){toast((res&&res.data&&res.data.message)||'Не удалось','error');return;}
    if(on){
      historyData=window.historyData=(window.historyData||[]).filter(function(x){return String(x.id)!==String(id);});
      if(typeof closeDealPanel==='function')closeDealPanel();
      toast(res.data.blocked?'Спам. Отправитель заблокирован':'Отмечено как спам','success');
    }else{
      var r2=await sb.rpc('kp_leads_since',Object.assign(rpcAuthParams(),{p_since_id:id-1}));
      var h=ok(r2)&&(r2.data.leads||[]).find(function(x){return String(x.id)===String(id);});
      if(h&&window.historyData&&!historyData.some(function(x){return String(x.id)===String(id);}))historyData.unshift(h);
      toast('Заявка возвращена в сделки','success');
    }
    var p=(document.querySelector('.page.active')||{}).id||'';
    if(p==='page-kanban'&&typeof renderKanbanPage==='function')renderKanbanPage();
    if(p==='page-deals'&&typeof renderDealsPage==='function')renderDealsPage();
    if(p==='page-settings')renderCard();
  }
  async function unblock(kind,value){
    var res=await sb.rpc('kp_lead_unblock',Object.assign(rpcAuthParams(),{p_kind:kind,p_value:value}));
    if(ok(res)){toast('Разблокировано','success');renderCard();}else toast('Не удалось','error');
  }

  Object.assign(window,{kpLeadSpamAsk:spamAsk,kpLeadSpam:spam,kpLeadUnblock:unblock,kpLeadsRenderCard:renderCard,kpLeadSave:save,kpLeadRotate:rotate,kpLeadTest:sendTest,kpLeadOpen:openLead,kpLeadTake:take,kpLeadRrResume:rrResume,kpLeadRrOpen:function(q,o){rrOpen[q]=o;},
    kpLeadPoll:poll,kpLeadGuide:function(id,open){if(open)openGuide=id;else if(openGuide===id)openGuide='';},
    kpLeadCopy:function(w){copy(w==='code'?snippet():link(),w==='code'?'Код скопирован — вставьте его на сайт':'Ссылка скопирована');}});
})();
