/* Шаг 10. Связь с 1С (по желанию компании).
   • Настройки → «1С»: подключение (адрес базы, пользователь и пароль для OData), «Проверить подключение»,
     «Синхронизировать с 1С» (только по кнопке), правила «как ваша компания ведёт 1С», «Проверить на примере».
   • Окно сопоставления каталога с номенклатурой 1С: совпало / только в 1С / только у нас; экспорт, импорт, шаблон.
   • Сделка → блок «1С»: «Отправить в 1С» (КП или счёт — по настройке), статусы «счёт выставлен / оплачен», «Открыть в 1С».
   • Каталог: у связанных с 1С позиций название и единица меняются в 1С. */
(function(){
  'use strict';
  var API=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?'http://localhost:8787':'https://api.kpmaster.online';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function msg(res,def){return(res&&res.data&&res.data.message)||def;}
  function role(){return typeof getCrmRole==='function'?kpNormRole(getCrmRole()):'';}
  function canManage(){var r=role();return r==='director'||r==='admin';}
  function canSend(){var r=role();return r==='director'||r==='admin'||r==='manager';}
  function rpc(fn,args){return sb.rpc(fn,Object.assign(rpcAuthParams(),args||{}));}
  async function post(path,body){
    try{
      var r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(Object.assign(rpcAuthParams(),body||{}))});
      return await r.json().catch(function(){return{ok:false,message:'Ошибка сервера'};});
    }catch(e){return{ok:false,message:'Нет связи с сервером'};}
  }
  function money(v){return(Math.round((Number(v)||0)*100)/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';}
  function dt(iso){var d=new Date(iso);return isNaN(d)?'':d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
  function day(iso){var d=new Date(String(iso||'').slice(0,10)+'T12:00:00');return isNaN(d)?'':d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric'});}
  function num1c(n){return String(n||'').replace(/^0+(?=\d)/,'')||'—';}
  function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
  var STAGES=[['new','Новые'],['sent','КП отправлено'],['agree','Согласование'],['prog','В работе'],['done','Выполнено']];
  var DEF={docKind:'kp',showStatus:true,autoStage:false,stageInvoice:'agree',stagePaid:'prog',findBy:['phone','inn','email'],
    phoneIn:{field:true,name:true,full:false,comment:false},nameTpl:'{ФИО} / {телефон}',addrTo:'Тема',matchBy:'article',validDays:5};
  function S(){return Object.assign({},DEF,(cf&&cf.settings)||{});}

  /* ── одинаковый с сервером отпечаток КП: изменилось ли оно после отправки ── */
  function low(s){return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[«»"'.,()\/\\\-–—_]+/g,' ').replace(/\s+/g,' ').trim();}
  function n0(v){var n=Number(v);return isFinite(n)?n:0;}
  function m2(v){return Math.round(n0(v)*100)/100;}
  function lines(d){
    var L=[];
    function add(x){var name=String(x&&x.name||'').trim();if(!name)return;var q=Math.max(0,n0(x.qty||1)),p=Math.max(0,n0(x.price));if(!q)return;L.push({name:name,qty:q,price:p});}
    (d.services||[]).forEach(add);
    (d.extraStages||[]).forEach(function(s){(s&&s.items||[]).forEach(add);});
    (d.equipment||[]).forEach(add);
    var sub=L.reduce(function(s,l){return s+l.price*l.qty;},0),dv=n0(d.discount&&d.discount.val);
    var disc=dv>0?(d.discount.type==='percent'?sub*Math.min(dv,100)/100:Math.min(dv,sub)):0;
    return{lines:L,total:m2(sub-disc)};
  }
  function hash(d){
    var r=lines(d),s=r.lines.map(function(l){return[low(l.name),l.qty,l.price].join('|');}).join(';')+'#'+r.total,h=5381;
    for(var i=0;i<s.length;i++)h=(Math.imul(h,33)^s.charCodeAt(i))>>>0;
    return h.toString(36);
  }

  /* ════════ состояние связи ════════ */
  var cf=null,cfLoading=null,linked={};
  async function loadConf(force){
    if(cf&&!force)return cf;
    if(cfLoading)return cfLoading;
    cfLoading=(async function(){
      var res=await rpc('kp_c1_get');cfLoading=null;
      if(!ok(res))return null;
      cf=res.data;
      if(cf.enabled)loadMap();
      return cf;
    })();
    return cfLoading;
  }
  async function loadMap(){
    var res=await rpc('kp_c1_map_get');if(!ok(res))return;
    linked={};
    (res.data.rows||[]).forEach(function(r){if(r.ref&&r.mode==='link')linked[r.itemId]=r;});
    mapRows=res.data.rows||[];
    if(typeof renderCatalog==='function'){var p=document.getElementById('page-catalog');if(p&&p.classList.contains('active'))renderCatalog();}
  }
  var mapRows=[];

  /* ════════ Настройки → «1С» ════════ */
  var lastTry=null,checkInfo=null,busy={};
  async function renderCard(){
    var card=document.getElementById('c1Card'),box=document.getElementById('c1CardBody');
    if(!card||!box)return;
    if(!window.currentKeyId||!document.body.dataset.crmRole){setTimeout(renderCard,1000);return;}
    if(!canManage()){card.style.display='none';return;}
    card.style.display='';
    if(!cf)box.innerHTML='<div class="wh-empty">Загрузка…</div>';
    var c=await loadConf(true);
    if(!c){box.innerHTML='<div class="wh-empty">Не удалось загрузить настройки 1С</div>';return;}
    draw();
  }
  function opt(list,cur,empty){return(empty!=null?'<option value="">'+esc(empty)+'</option>':'')+list.map(function(x){return '<option value="'+esc(x[0])+'"'+(String(x[0])===String(cur)?' selected':'')+'>'+esc(x[1])+'</option>';}).join('');}
  function guideHtml(){
    return '<ol><li>Попросите бухгалтера или того, кто обслуживает 1С, открыть доступ для программ. В 1С:Фреш: <b>Администрирование → Синхронизация данных → «Настройка стандартного интерфейса OData»</b>. Там создайте отдельного пользователя (например «crm») с паролем и отметьте галочками:'
      +'<br>Справочники: <i>Организации, Номенклатура, Контрагенты, Договоры контрагентов, Классификатор единиц измерения, Типы цен номенклатуры, Виды номенклатуры, Валюты, Виды контактной информации</i>;'
      +'<br>Документы: <i>Коммерческое предложение, Счёт покупателю, Поступление на расчётный счёт, Приходный кассовый ордер, Оплата платёжной картой</i>;'
      +'<br>Регистр сведений: <i>Цены номенклатуры</i>.</li>'
      +'<li>Скопируйте адрес базы из браузера — например <code class="lead-code-inline">https://1cfresh.com/a/ea/1234567/ru/</code> — и вставьте выше вместе с логином и паролем этого пользователя.</li>'
      +'<li>Нажмите «Сохранить и проверить». Пароль хранится на нашем сервере и сотрудникам не показывается.</li>'
      +'<li>Сначала попробуйте на копии или пробной базе — так спокойнее.</li></ol>';
  }
  function draw(){
    var box=document.getElementById('c1CardBody');if(!box||!cf)return;
    var s=S(),m=cf.meta||{},h='';
    var state=!cf.exists?'<span class="c1-st">не подключено</span>':!cf.enabled?'<span class="c1-st c1-st-off">выключено</span>'
      :cf.lastError?'<span class="c1-st c1-st-err">'+esc(cf.lastError)+'</span>':'<span class="c1-st c1-st-ok">подключено</span>';
    // подключение
    h+='<div class="c1-sec"><div class="c1-sec-h">Подключение '+state+'</div>'
      +'<div class="tel-fields">'
      +'<label class="tel-field"><span>Программа 1С</span><select id="c1Prog"><option>Бухгалтерия предприятия 3.0</option><option disabled>УНФ, УТ, КА — добавим по запросу</option></select></label>'
      +'<label class="tel-field"><span>Адрес базы 1С</span><input type="url" id="c1Url" autocomplete="off" maxlength="300" placeholder="https://1cfresh.com/a/ea/1234567/ru/" value="'+esc(cf.url||'')+'"></label>'
      +'<label class="tel-field"><span>Пользователь 1С для программ (OData)</span><input type="text" id="c1Login" autocomplete="off" maxlength="100" value="'+esc(cf.login||'')+'"></label>'
      +'<label class="tel-field"><span>Пароль этого пользователя</span><input type="password" id="c1Pass" autocomplete="new-password" maxlength="200" placeholder="'+(cf.hasPassword?'сохранён — оставьте пустым, чтобы не менять':'')+'"></label>'
      +'</div><div class="lead-btns"><button class="btn btn-primary btn-sm" id="c1SaveConn" onclick="kpC1SaveConn()">'+(cf.exists?'Сохранить и проверить':'Подключить 1С')+'</button>'
      +(cf.exists?'<button class="btn btn-ghost btn-sm" onclick="kpC1Check(this)">Проверить подключение</button>'
        +'<button class="btn btn-ghost btn-sm" onclick="kpC1Toggle()">'+(cf.enabled?'Выключить':'Включить')+'</button>'
        +'<button class="btn btn-ghost btn-sm ch-danger" onclick="kpC1Forget()">Удалить подключение</button>':'')+'</div>';
    if(checkInfo)h+=checkInfo;
    h+='<details class="lead-guide"'+(cf.exists?'':' open')+'><summary>Как подключить</summary><div class="lead-guide-body">'+guideHtml()+'</div></details></div>';
    if(!cf.exists){box.innerHTML=h;return;}
    // синхронизация
    var r=cf.lastResult||{};
    h+='<div class="c1-sec"><div class="c1-sec-h">Синхронизация</div>'
      +'<div class="lead-btns"><button class="btn btn-primary btn-sm" id="c1SyncBtn" onclick="kpC1Sync()"'+(cf.enabled?'':' disabled')+'>Синхронизировать с 1С</button>'
      +(cf.lastSyncAt?'<span class="settings-note">последняя: '+esc(dt(cf.lastSyncAt))+'</span>':'<span class="settings-note">ещё не было</span>')+'</div>'
      +(cf.lastSyncAt?'<div class="c1-box">Из 1С: организаций '+n0(r.orgs)+', позиций номенклатуры '+n0(r.items)+(r.changed?', изменилось у нас '+r.changed:'')
        +'<br>Отправлено в 1С новых позиций: '+n0(r.sent)+(cf.waiting?' · ждут отправки: '+cf.waiting:'')
        +'<br>Связано с 1С позиций каталога: '+n0(cf.mapCount)+(r.pending?' · <span class="c1-warn">ждут решения: '+r.pending+'</span>':'')
        +(r.newIn1c?'<br>В 1С есть позиций, которых нет в каталоге КП Мастер: '+n0(r.newIn1c):'')
        +' · <a href="#" onclick="kpC1OpenMatch();return false">открыть сопоставление</a></div>':'')
      +'<div class="settings-note">Автоматически ничего не синхронизируется — только по этой кнопке. Новые позиции из КП Мастер уходят в 1С тоже по ней.</div></div>';
    // правила
    var orgs=(m.orgs||[]).map(function(o){return[o.ref,o.name];}),pts=(m.priceTypes||[]).map(function(o){return[o.ref,o.name];}),grs=(m.groups||[]).map(function(o){return[o.ref,o.name];});
    var hint='';
    if(m.hints&&m.hints.total){
      var hi=m.hints;
      if(hi.slash>=50&&!s.phoneIn.name)hint='У '+hi.slash+'% ваших контрагентов телефон записан в названии после «/». Искать телефон там? <a href="#" onclick="kpC1Hint(\'name\');return false">Да</a>';
      else if(hi.field>=50&&!s.phoneIn.field)hint='У '+hi.field+'% контрагентов телефон в поле «Телефон». Искать там? <a href="#" onclick="kpC1Hint(\'field\');return false">Да</a>';
      else if(hi.comment>=30&&!s.phoneIn.comment)hint='У '+hi.comment+'% контрагентов телефон в комментарии. Искать там? <a href="#" onclick="kpC1Hint(\'comment\');return false">Да</a>';
      if(hi.slash>=50&&!/\{телефон\}/.test(s.nameTpl))hint+=(hint?'<br>':'')+'Новых контрагентов называть как у вас: «ФИО / телефон»? <a href="#" onclick="kpC1Hint(\'tpl\');return false">Да</a>';
    }
    var fb=(s.findBy||[]).join(',');
    h+='<div class="c1-sec"><div class="c1-sec-h">Как ваша компания ведёт 1С</div>'
      +(hint?'<div class="c1-hint">Подсказка: '+hint+'</div>':'')
      +(orgs.length?'':'<div class="settings-note">Списки организаций, видов цен и групп появятся после «Проверить подключение».</div>')
      +'<div class="c1-rules">'
      +'<label class="c1-r"><span>Организация по умолчанию</span><select id="c1rOrg">'+opt(orgs,s.org,orgs.length?null:'—')+'</select></label>'
      +'<label class="c1-r"><span>Цена-подсказка из 1С</span><select id="c1rPrice">'+opt(pts,s.priceType,'не брать цены из 1С')+'</select></label>'
      +'<label class="c1-r"><span>Что создавать в 1С</span><select id="c1rDoc">'+opt([['kp','Коммерческое предложение'],['invoice','Счёт покупателю']],s.docKind)+'</select></label>'
      +'<label class="c1-r"><span>Срок действия КП, дней</span><input type="number" id="c1rDays" min="1" max="90" value="'+esc(s.validDays)+'"></label>'
      +'<label class="c1-r"><span>Искать клиента в 1С</span><select id="c1rFind">'+opt([['phone,inn,email','по телефону → ИНН → почте'],['inn,phone,email','по ИНН → телефону → почте'],['phone,inn,email,name','по телефону → ИНН → почте → ФИО'],['name,phone','по ФИО → телефону']],fb)+'</select></label>'
      +'<div class="c1-r"><span>Где в 1С телефон клиента</span><div class="c1-checks">'
        +[['field','поле «Телефон»'],['name','в названии'],['full','в полном наименовании'],['comment','в комментарии']].map(function(x){
          return '<label class="ch-check"><input type="checkbox" id="c1rPh_'+x[0]+'"'+(s.phoneIn[x[0]]?' checked':'')+'> '+x[1]+'</label>';}).join('')+'</div></div>'
      +'<label class="c1-r"><span>Название нового контрагента</span><input type="text" id="c1rTpl" maxlength="80" value="'+esc(s.nameTpl)+'"><small>{ФИО} {телефон} {адрес} {email}</small></label>'
      +'<label class="c1-r"><span>Группа новых контрагентов</span><select id="c1rGroup">'+opt(grs,s.group,'без группы')+'</select></label>'
      +'<label class="c1-r"><span>Адрес объекта писать в</span><select id="c1rAddr">'+opt([['Тема','Тема'],['Комментарий','Комментарий'],['none','никуда']],s.addrTo)+'</select></label>'
      +'<label class="c1-r"><span>Сопоставлять позиции по</span><select id="c1rMatch">'+opt([['article','артикулу, потом названию'],['code','коду 1С, потом названию'],['name','названию'],['manual','только вручную']],s.matchBy)+'</select></label>'
      +'<label class="c1-r c1-r-wide"><span></span><span class="ch-check"><input type="checkbox" id="c1rShow"'+(s.showStatus?' checked':'')+'> Показывать в сделке, выставлен ли в 1С счёт и оплачен ли он</span></label>'
      +'<label class="c1-r c1-r-wide"><span></span><span class="ch-check"><input type="checkbox" id="c1rAuto"'+(s.autoStage?' checked':'')+' onchange="kpC1AutoToggle(this)"> Сделка сама переходит на этап</span></label>'
      +'<div id="c1rStages" class="c1-rules-sub"'+(s.autoStage?'':' style="display:none"')+'>'
        +'<label class="c1-r"><span>Счёт выставлен →</span><select id="c1rStInv">'+opt(STAGES,s.stageInvoice,'не менять')+'</select></label>'
        +'<label class="c1-r"><span>Оплачен →</span><select id="c1rStPaid">'+opt(STAGES,s.stagePaid,'не менять')+'</select></label></div>'
      +'<div class="c1-r"><span>Кто может отправлять в 1С</span><span class="settings-note">директор, администратор, менеджеры</span></div>'
      +'</div><div class="lead-btns"><button class="btn btn-primary btn-sm" onclick="kpC1SaveRules(this)">Сохранить правила</button></div></div>';
    // проверить на примере
    h+='<div class="c1-sec"><div class="c1-sec-h">Проверить на примере</div>'
      +'<div class="lead-btns"><input type="text" id="c1TryIn" class="c1-try-in" placeholder="Телефон клиента или № сделки"><button class="btn btn-ghost btn-sm" onclick="kpC1Try(this)">Проверить</button>'
      +'<span class="settings-note">в 1С ничего не записывается</span></div>'+(lastTry||'')+'</div>';
    box.innerHTML=h;
  }
  function rulesFromForm(){
    var s=S(),v=function(id){var el=document.getElementById(id);return el?el.value:'';};
    if(!document.getElementById('c1rOrg'))return s;
    s.org=v('c1rOrg');s.priceType=v('c1rPrice');s.docKind=v('c1rDoc')||'kp';
    s.validDays=Math.max(1,Math.min(90,parseInt(v('c1rDays'),10)||5));
    s.findBy=(v('c1rFind')||'phone,inn,email').split(',');
    s.phoneIn={};['field','name','full','comment'].forEach(function(k){var el=document.getElementById('c1rPh_'+k);s.phoneIn[k]=!!(el&&el.checked);});
    s.nameTpl=v('c1rTpl').trim()||DEF.nameTpl;s.group=v('c1rGroup');s.addrTo=v('c1rAddr')||'Тема';s.matchBy=v('c1rMatch')||'article';
    s.showStatus=!!(document.getElementById('c1rShow')||{}).checked;s.autoStage=!!(document.getElementById('c1rAuto')||{}).checked;
    s.stageInvoice=v('c1rStInv');s.stagePaid=v('c1rStPaid');
    return s;
  }
  async function save(fields){
    var a=Object.assign({p_url:cf.url||'',p_login:cf.login||'',p_password:'',p_settings:S(),p_enabled:!!cf.enabled},fields||{});
    var res=await rpc('kp_c1_save',a);
    if(!ok(res)){toast(msg(res,'Не удалось сохранить'),'error');return false;}
    return true;
  }
  async function saveConn(){
    var url=(document.getElementById('c1Url')||{}).value.trim(),login=(document.getElementById('c1Login')||{}).value.trim(),pass=(document.getElementById('c1Pass')||{}).value;
    if(!/^https:\/\/\S+\.\S+/.test(url)){toast('Адрес 1С должен начинаться с https://','error');return;}
    if(!login){toast('Укажите пользователя 1С','error');return;}
    if(!pass&&!cf.hasPassword){toast('Укажите пароль пользователя 1С','error');return;}
    var b=document.getElementById('c1SaveConn');if(b){b.disabled=true;b.textContent='Сохраняю…';}
    var done=await save({p_url:url,p_login:login,p_password:pass,p_settings:rulesFromForm(),p_enabled:cf.exists?!!cf.enabled:true});
    if(b){b.disabled=false;}
    if(!done){draw();return;}
    await loadConf(true);draw();
    await check();
  }
  async function check(btn){
    if(busy.check)return;busy.check=true;
    if(btn){btn.disabled=true;btn.textContent='Проверяю…';}
    checkInfo='<div class="c1-box">Проверяю связь с 1С…</div>';draw();
    var r=await post('/c1/check');
    busy.check=false;
    if(!r.ok){checkInfo='<div class="c1-box c1-box-err">'+esc(r.message||'Не удалось проверить')+'</div>';}
    else{
      checkInfo='<div class="c1-box c1-box-ok">Связь с 1С есть. Организаций: '+r.orgs+', видов цен: '+r.priceTypes+'. Документ «Коммерческое предложение»: '+(r.kp?'найден':'<b>не найден</b>')+'.'
        +(r.missing&&r.missing.length?'<br><span class="c1-warn">Не открыт доступ в OData: '+r.missing.map(esc).join(', ')+'. Без них часть функций не заработает — отметьте их в 1С (см. «Как подключить»).</span>':'')+'</div>';
    }
    await loadConf(true);draw();
  }
  async function toggle(){
    if(!cf)return;
    if(cf.enabled&&!confirm('Выключить связь с 1С? Отправка в 1С из сделок станет недоступна. Настройки и связи сохранятся.'))return;
    if(await save({p_enabled:!cf.enabled})){toast(cf.enabled?'Связь с 1С выключена':'Связь с 1С включена','success');await loadConf(true);draw();}
  }
  async function forget(){
    if(!confirm('Удалить подключение к 1С? Удалятся адрес, пароль, правила и связи позиций с номенклатурой 1С. В самой 1С и в сделках ничего не удалится.'))return;
    var res=await rpc('kp_c1_forget');
    if(!ok(res)){toast(msg(res,'Ошибка'),'error');return;}
    checkInfo=null;lastTry=null;linked={};toast('Подключение к 1С удалено','success');await loadConf(true);draw();
  }
  async function saveRules(btn){
    if(btn){btn.disabled=true;}
    var s=rulesFromForm(),done=await save({p_settings:s});
    if(btn)btn.disabled=false;
    if(done){toast('Правила сохранены','success');await loadConf(true);draw();}
  }
  async function hint(k){
    var s=rulesFromForm();
    if(k==='tpl')s.nameTpl='{ФИО} / {телефон}';else{s.phoneIn=s.phoneIn||{};s.phoneIn[k]=true;}
    if(await save({p_settings:s})){await loadConf(true);draw();}
  }
  async function tryIt(btn){
    var v=(document.getElementById('c1TryIn')||{}).value.trim();
    if(!v){toast('Введите телефон или № сделки','error');return;}
    var q=(window.historyData||[]).find(function(x){return String(x.num)===v||String(x.id)===v;});
    if(btn){btn.disabled=true;btn.textContent='Проверяю…';}
    var r=await post('/c1/try',q?{quote_id:q.id}:{phone:v});
    if(btn){btn.disabled=false;btn.textContent='Проверить';}
    if(!r.ok){lastTry='<div class="c1-box c1-box-err">'+esc(r.message||'Ошибка')+'</div>';draw();return;}
    var BY={phone:'по телефону',inn:'по ИНН',email:'по почте',name:'по ФИО'};
    var h='<div class="c1-box">';
    if(r.kontr)h+='Найден контрагент: <b>'+esc(r.kontr.name)+'</b> ('+(BY[r.kontr.by]||'')+')';
    else if(r.choose)h+='Нашлось несколько контрагентов — менеджер выберет при отправке: '+r.choose.map(function(x){return '<b>'+esc(x.name)+'</b>';}).join(', ');
    else h+='Контрагент не найден — будет создан: <b>'+esc(r.create||'')+'</b>';
    if(r.deal){
      if(r.deal.error)h+='<br><span class="c1-warn">'+esc(r.deal.error)+'</span>';
      else h+='<br>В 1С уйдёт: '+esc(r.deal.doc)+' · от '+esc(r.deal.org)+(r.deal.topic?' · Тема: '+esc(r.deal.topic):'')+' · строк: '+r.deal.lines+' · '+money(r.deal.sum)
        +(r.deal.discount?' (скидка '+money(r.deal.discount)+' разложена по строкам)':'')
        +(r.deal.missing&&r.deal.missing.length?'<br><span class="c1-warn">Нет в 1С: '+r.deal.missing.map(esc).join(', ')+' — при отправке предложим создать.</span>':'');
    }
    lastTry=h+'</div>';draw();
  }

  /* ════════ Синхронизация и сопоставление ════════ */
  var sync=null;
  async function doSync(quiet){
    if(busy.sync)return;busy.sync=true;
    var b=document.getElementById('c1SyncBtn');if(b){b.disabled=true;b.textContent='Синхронизирую…';}
    var r=await post('/c1/sync');
    busy.sync=false;
    if(b){b.disabled=false;b.textContent='Синхронизировать с 1С';}
    if(!r.ok){toast(r.message||'Не удалось синхронизировать','error');await loadConf(true);draw();return;}
    sync=r;
    // 1С главная: название, единица и цена связанных позиций берутся из 1С
    var upd=(r.updates||[]).length;
    if(upd&&typeof window.kpCatalogEdit==='function'){
      await window.kpCatalogEdit(function(cat){
        r.updates.forEach(function(u){
          var it=(cat[u.tab]||[]).find(function(x){return String(x.id)===String(u.itemId);});if(!it)return;
          if(u.name!==undefined)it.name=u.name;
          if(u.unit!==undefined)it.unit=u.unit;
          if(u.price!==undefined)it.price=u.price;
        });
      });
    }
    await loadConf(true);await loadMap();draw();
    // окно открываем сами, только если нужно решение по нашим позициям; «есть ещё в 1С» — ссылкой в итоге
    var pend=(r.suggest||[]).length+(r.ours||[]).length;
    toast('Синхронизировано'+(upd?': обновлено позиций '+upd:'')+(r.result&&r.result.sent?', отправлено в 1С '+r.result.sent:''),'success');
    if(r.sendError)toast(r.sendError,'error');
    if(pend&&quiet!==true)openMatch();
  }
  function shell(){
    var ov=document.getElementById('c1Modal');if(ov)return ov;
    ov=document.createElement('div');ov.className='wh-op-overlay c1-overlay';ov.id='c1Modal';ov.style.display='none';
    ov.addEventListener('click',function(e){if(e.target===ov)closeModal();});
    ov.innerHTML='<div class="wh-op-box c1-mbox" role="dialog"><div id="c1Inner"></div></div>';
    document.body.appendChild(ov);return ov;
  }
  function closeModal(){var ov=document.getElementById('c1Modal');if(ov)ov.style.display='none';}
  var TABN={works:'Работы',equipment:'Оборудование',materials:'Материалы'};
  async function openMatch(){
    if(!sync){
      shell().style.display='flex';
      document.getElementById('c1Inner').innerHTML='<div class="wh-empty">Получаю данные из 1С…</div>';
      var r=await post('/c1/sync');
      if(!r.ok){document.getElementById('c1Inner').innerHTML='<div class="wh-empty">'+esc(r.message||'Ошибка')+'</div>';return;}
      sync=r;
    }
    shell().style.display='flex';drawMatch();
  }
  function c1Options(sel){
    return '<option value="">— выберите позицию 1С —</option>'+(sync.all1c||[]).map(function(x){return '<option value="'+esc(x.ref)+'"'+(x.ref===sel?' selected':'')+'>'+esc(x.name+(x.art&&x.name.indexOf(x.art)<0?' ['+x.art+']':''))+'</option>';}).join('');
  }
  function drawMatch(){
    var r=sync,h='<div class="c1-mhead"><b>Сопоставление с 1С</b><button class="modal-close c1-x" onclick="kpC1Close()" aria-label="Закрыть">✕</button></div>'
      +'<div class="c1-mtools"><button class="btn btn-ghost btn-sm" onclick="kpC1MapExport()">Экспорт</button>'
      +'<button class="btn btn-ghost btn-sm" onclick="kpC1MapImport()">Импорт</button><button class="btn btn-ghost btn-sm" onclick="kpC1MapTemplate()">Скачать шаблон</button></div>';
    h+='<div class="c1-chips"><span class="c1-chip c1-chip-ok">Связано '+Object.keys(linked).length+'</span><span class="c1-chip c1-chip-ok">Совпало '+(r.suggest||[]).length+'</span>'
      +'<span class="c1-chip c1-chip-acc">Только в 1С '+(r.only1c||[]).length+'</span><span class="c1-chip c1-chip-warn">Только у нас '+(r.ours||[]).length+'</span></div>';
    if((r.ours||[]).length){
      h+='<div class="c1-g c1-warn">Только в КП Мастер — решите по каждой</div><table class="admin-table c1-tbl"><thead><tr><th>Позиция у нас</th><th>Что делать</th></tr></thead><tbody>'
        +r.ours.map(function(o,i){return '<tr><td data-label="Позиция">'+esc(o.name)+' <small class="fin-muted">'+esc(TABN[o.tab]||'')+'</small></td><td data-label="Что делать"><select id="c1o'+i+'" onchange="kpC1OursMode('+i+',this.value)">'
          +'<option value="create">Создать в 1С</option><option value="link">Связать с позицией 1С…</option><option value="skip">Не отправлять в 1С</option><option value="">Решить потом</option></select>'
          +'<select id="c1ol'+i+'" class="c1-link-sel" style="display:none">'+c1Options('')+'</select></td></tr>';}).join('')+'</tbody></table>';
    }
    if((r.suggest||[]).length){
      h+='<div class="c1-g c1-ok">Совпало (по артикулу или названию) — проверьте</div><table class="admin-table c1-tbl"><thead><tr><th>У нас</th><th>В 1С</th></tr></thead><tbody>'
        +r.suggest.map(function(o,i){return '<tr><td data-label="У нас"><label class="ch-check"><input type="checkbox" id="c1s'+i+'" checked> <span>'+esc(o.name)+'</span></label></td><td data-label="В 1С"><select id="c1sl'+i+'" class="c1-link-sel">'+c1Options(o.ref)+'</select></td></tr>';}).join('')+'</tbody></table>';
    }
    if((r.only1c||[]).length){
      h+='<div class="c1-g c1-acc">Только в 1С — отметьте, что добавить в каталог КП Мастер</div><div class="c1-mtools"><button class="btn btn-ghost btn-sm" onclick="kpC1All(true)">Отметить все</button><button class="btn btn-ghost btn-sm" onclick="kpC1All(false)">Снять все</button></div>'
        +'<table class="admin-table c1-tbl"><thead><tr><th>Позиция 1С</th><th>Куда</th></tr></thead><tbody>'
        +r.only1c.map(function(o,i){return '<tr><td data-label="Позиция 1С"><label class="ch-check"><input type="checkbox" class="c1-add" id="c1a'+i+'"> <span>'+esc(o.name)+' <small class="fin-muted">'+esc(o.c1Unit||'')+(o.price?' · '+money(o.price):'')+'</small></span></label></td>'
          +'<td data-label="Куда"><select id="c1at'+i+'">'+opt([['works','Работы'],['equipment','Оборудование'],['materials','Материалы']],o.service?'works':'equipment')+'</select></td></tr>';}).join('')+'</tbody></table>';
    }
    if((r.gone||[]).length)h+='<div class="c1-box c1-box-err">В 1С удалены или помечены на удаление: '+r.gone.map(function(x){return esc(x.name);}).join(', ')+'. Свяжите их заново или уберите из каталога.</div>';
    if(!(r.ours||[]).length&&!(r.suggest||[]).length&&!(r.only1c||[]).length)h+='<div class="wh-empty">Все позиции сопоставлены.</div>';
    h+='<div class="lead-btns c1-mfoot"><button class="btn btn-primary btn-sm" id="c1Apply" onclick="kpC1Apply()">Применить</button><button class="btn btn-ghost btn-sm" onclick="kpC1Close()">Закрыть</button></div>';
    document.getElementById('c1Inner').innerHTML=h;
  }
  function oursMode(i,v){var el=document.getElementById('c1ol'+i);if(el)el.style.display=v==='link'?'':'none';}
  function allAdd(on){document.querySelectorAll('.c1-add').forEach(function(x){x.checked=on;});}
  function c1Item(ref){return(sync.all1c||[]).find(function(x){return x.ref===ref;})||{};}
  async function apply(){
    var r=sync,rows=[],adds=[],creates=0,bad=0;
    (r.ours||[]).forEach(function(o,i){
      var v=(document.getElementById('c1o'+i)||{}).value;
      if(v==='create'){rows.push({itemId:o.itemId,tab:o.tab,name:o.name,mode:'create'});creates++;}
      else if(v==='skip')rows.push({itemId:o.itemId,tab:o.tab,name:o.name,mode:'skip'});
      else if(v==='link'){var ref=(document.getElementById('c1ol'+i)||{}).value;if(!ref){bad++;return;}var x=c1Item(ref);rows.push({itemId:o.itemId,tab:o.tab,name:o.name,mode:'link',ref:ref,c1Name:x.name,c1Unit:x.c1Unit,c1Art:x.art});}
    });
    if(bad){toast('Выберите позицию 1С для «Связать»','error');return;}
    (r.suggest||[]).forEach(function(o,i){
      if(!(document.getElementById('c1s'+i)||{}).checked)return;
      var ref=(document.getElementById('c1sl'+i)||{}).value;if(!ref)return;var x=c1Item(ref);
      rows.push({itemId:o.itemId,tab:o.tab,name:o.name,mode:'link',ref:ref,c1Name:x.name,c1Unit:x.c1Unit,c1Art:x.art});
    });
    (r.only1c||[]).forEach(function(o,i){
      if(!(document.getElementById('c1a'+i)||{}).checked)return;
      var tab=(document.getElementById('c1at'+i)||{}).value||'works',id=uid();
      adds.push({tab:tab,item:{id:id,name:o.name,unit:o.unit,price:o.price||0}});
      rows.push({itemId:id,tab:tab,name:o.name,mode:'link',ref:o.ref,c1Name:o.name,c1Unit:o.c1Unit,c1Art:o.art});
    });
    if(!rows.length){closeModal();return;}
    var b=document.getElementById('c1Apply');if(b){b.disabled=true;b.textContent='Сохраняю…';}
    if(adds.length&&typeof window.kpCatalogEdit==='function'){
      var okCat=await window.kpCatalogEdit(function(cat){adds.forEach(function(a){cat[a.tab]=cat[a.tab]||[];cat[a.tab].push(a.item);});});
      if(okCat===false){if(b){b.disabled=false;b.textContent='Применить';}toast('Не удалось добавить позиции в каталог','error');return;}
    }
    var res=await rpc('kp_c1_map_save',{p_rows:rows});
    if(b){b.disabled=false;b.textContent='Применить';}
    if(!ok(res)){toast(msg(res,'Не удалось сохранить сопоставление'),'error');return;}
    toast('Сопоставление сохранено'+(adds.length?', добавлено в каталог: '+adds.length:''),'success');
    sync=null;closeModal();await loadMap();await loadConf(true);draw();
    if(creates)await doSync(true);
  }
  /* экспорт / импорт / шаблон сопоставления */
  var MAP_COLS=[{k:'itemId',label:'ID позиции КП Мастер'},{k:'tab',label:'Раздел'},{k:'name',label:'Позиция в КП Мастер'},{k:'mode',label:'Действие'},{k:'ref',label:'GUID номенклатуры 1С'},{k:'c1Name',label:'Название в 1С'}];
  var MODE_RU={link:'связать',create:'создать в 1С',skip:'не отправлять'};
  function modeFrom(v){v=String(v||'').toLowerCase();return /созд/.test(v)?'create':/не /.test(v)?'skip':/удал|убра/.test(v)?'delete':'link';}
  function tabFrom(v){v=String(v||'').toLowerCase();return /обор/.test(v)?'equipment':/матер/.test(v)?'materials':'works';}
  async function mapExport(){
    var X=window.kpXlsx;if(!X)return;
    var cat=typeof window.kpCatalogData==='function'?window.kpCatalogData():{},title=window.kpCatalogEquipmentTitle||function(e){return e.name;};
    var by={};mapRows.forEach(function(m){by[m.itemId]=m;});
    var rows=[MAP_COLS.map(function(c){return c.label;})];
    ['works','equipment','materials'].forEach(function(t){(cat[t]||[]).forEach(function(it){
      var m=by[it.id]||{},name=t==='equipment'?title(it):it.name;
      rows.push([it.id,TABN[t],name,m.mode?MODE_RU[m.mode]:'',m.ref||'',m.c1Name||'']);delete by[it.id];});});
    Object.keys(by).forEach(function(k){var m=by[k];rows.push([m.itemId,TABN[m.tab]||'',m.name,MODE_RU[m.mode]||'',m.ref||'',m.c1Name||'']);});
    await X.writeXlsx('Сопоставление с 1С.xlsx','Сопоставление',rows,[18,14,48,16,40,48]);
  }
  async function mapTemplate(){
    var X=window.kpXlsx;if(!X)return;
    await X.writeXlsx('Шаблон — сопоставление с 1С.xlsx','Сопоставление',[MAP_COLS.map(function(c){return c.label;}),
      ['','Работы','Продувка трассы азотом','связать','0a1b2c3d-1111-2222-3333-444455556666','Продувка трассы азотом'],
      ['','Работы','Демонтаж кондиционера','создать в 1С','',''],['','Работы','Выезд замерщика','не отправлять','','']],[18,14,48,16,40,48],
      ['Как заполнять:','Проще всего — нажать «Экспорт», поправить файл и загрузить его через «Импорт».','ID позиции — из экспорта; если пусто, позиция ищется в каталоге по названию.',
       'Действие: «связать» (нужен GUID номенклатуры 1С из экспорта), «создать в 1С», «не отправлять», «убрать» — удалить связь.',
       'GUID и название 1С видны в экспорте после синхронизации.']);
  }
  function mapImport(){
    var inp=document.createElement('input');inp.type='file';inp.accept='.xlsx,.xls,.csv';
    inp.onchange=async function(){
      var f=inp.files&&inp.files[0];if(!f)return;
      try{
        var X=window.kpXlsx,rows=await X.readSheet(f);
        var hm=X.mapHeader(rows,[{k:'itemId',label:'ID позиции КП Мастер',aliases:['id']},{k:'tab',label:'Раздел'},{k:'name',label:'Позиция в КП Мастер',aliases:['позиция','название']},
          {k:'mode',label:'Действие'},{k:'ref',label:'GUID номенклатуры 1С',aliases:['guid','ref']},{k:'c1Name',label:'Название в 1С'}]);
        if(!hm||hm.map.name==null){toast('Не нашёл колонку «Позиция в КП Мастер». Скачайте шаблон.','error');return;}
        var cat=typeof window.kpCatalogData==='function'?window.kpCatalogData():{},title=window.kpCatalogEquipmentTitle||function(e){return e.name;};
        var out=[],bad=0;
        for(var i=hm.row+1;i<rows.length;i++){
          var row=rows[i]||[],g=function(k){return hm.map[k]!=null?String(row[hm.map[k]]==null?'':row[hm.map[k]]).trim():'';};
          var name=g('name');if(!name)continue;
          var tab=tabFrom(g('tab')),id=g('itemId'),mode=modeFrom(g('mode')),ref=g('ref').toLowerCase();
          if(!g('mode'))continue;
          if(!id){var hit=['works','equipment','materials'].map(function(t){return(cat[t]||[]).filter(function(x){return low(t==='equipment'?title(x):x.name)===low(name);}).map(function(x){return{t:t,x:x};});}).reduce(function(a,b){return a.concat(b);},[])[0];
            if(hit){id=hit.x.id;tab=hit.t;}else id='name:'+low(name).slice(0,110);}
          if(mode==='link'&&!/^[0-9a-f-]{36}$/.test(ref)){bad++;continue;}
          out.push({itemId:id,tab:tab,name:name,mode:mode,ref:ref,c1Name:g('c1Name')});
        }
        if(!out.length){toast('В файле нет строк с действием'+(bad?' (без GUID: '+bad+')':''),'error');return;}
        var res=await rpc('kp_c1_map_save',{p_rows:out});
        if(!ok(res)){toast(msg(res,'Не удалось загрузить'),'error');return;}
        toast('Загружено связей: '+res.data.saved+(bad?', пропущено без GUID: '+bad:''),'success');
        sync=null;closeModal();await loadMap();await loadConf(true);draw();
      }catch(e){toast('Не удалось прочитать файл','error');}
    };
    inp.click();
  }

  /* ════════ Каталог: позиции, связанные с 1С ════════ */
  function locked(id){return !!(cf&&cf.enabled&&linked[id]);}

  /* ════════ Сделка → блок «1С» ════════ */
  var dealShown=null;
  function findDeal(id){return(window.historyData||[]).find(function(x){return String(x.id)===String(id);});}
  function stLine(okv,text,wait){return '<div class="c1-step"><span class="c1-dot '+(okv?'c1-dot-ok':wait?'c1-dot-wait':'')+'">'+(okv?'✓':wait?'…':'')+'</span><span>'+text+'</span></div>';}
  async function dealBlock(id){
    var c=await loadConf();
    var body=document.getElementById('dpBody');
    var old=document.getElementById('dpC1');if(old)old.remove();
    if(!c||!c.enabled||!body||dealShown!==id)return;
    var h=findDeal(id);if(!h)return;
    var s=S(),x=h.c1,orgs=(c.meta&&c.meta.orgs)||[],html='';
    var docName=s.docKind==='invoice'?'Счёт':'КП';
    if(!x||!x.ref){
      var miss=0,byName={};
      mapRows.forEach(function(m){if(m.ref||m.mode==='skip')byName[low(m.name)]=1;});
      lines(h).lines.forEach(function(l){if(!byName[low(l.name)])miss++;});
      html+=(orgs.length>1?'<label class="c1-from"><span>От кого</span><select id="c1Org">'+opt(orgs.map(function(o){return[o.ref,o.name];}),s.org)+'</select></label>':'')
        +(miss?'<div class="c1-warn c1-small">Позиций ещё нет в 1С: '+miss+' — при отправке предложим создать</div>':'')
        +'<button class="btn btn-primary btn-sm c1-wbtn" id="c1SendBtn" onclick="kpC1Send('+Number(h.id)+')">Отправить в 1С</button>';
    }else{
      var inv=x.kind==='invoice'?{num:x.num,date:x.date,link:x.link}:x.invoice;
      html+=stLine(true,(x.kind==='invoice'?'Счёт':'КП')+' № '+esc(num1c(x.num))+' от '+esc(day(x.date))+' · '+money(x.sum));
      if(s.showStatus){
        if(x.kind!=='invoice')html+=inv?stLine(true,'Счёт № '+esc(num1c(inv.num))+' · '+esc(day(inv.date))+(inv.guess?' <small class="fin-muted">(найден по сумме)</small>':'')):stLine(false,'<span class="fin-muted">Счёт — ещё не выставлен</span>',true);
        html+=x.paid?stLine(true,'Оплачен'+(x.paidSum?' · '+money(x.paidSum):'')):stLine(false,'<span class="fin-muted">Оплата — '+(x.paidSum?'частично: '+money(x.paidSum):'ждём')+'</span>',true);
      }
      if(x.deleted)html+='<div class="c1-box c1-box-err">Документ в 1С помечен на удаление</div>';
      html+='<div class="c1-small fin-muted">Контрагент: '+esc(x.kontr&&x.kontr.name||'')+(x.orgName?' · от '+esc(x.orgName):'')+'</div>';
      var changed=hash(h)!==x.hash;
      if(changed&&(inv||x.kind==='invoice'))html+='<div class="c1-box c1-box-warn">КП изменено после отправки, а счёт уже выставлен — правьте в 1С</div>';
      else if(changed)html+='<div class="c1-box c1-box-warn">КП изменено после отправки в 1С</div><button class="btn btn-primary btn-sm c1-wbtn" onclick="kpC1Send('+Number(h.id)+')">Обновить '+docName+' в 1С</button>';
      var link=(inv&&inv.link)||x.link;
      html+='<div class="lead-btns">'+(link?'<a class="btn btn-ghost btn-sm" href="'+esc(link)+'" target="_blank" rel="noopener">Открыть в 1С</a>':'')
        +'<button class="btn btn-ghost btn-sm" id="c1StBtn" onclick="kpC1Status('+Number(h.id)+')">Обновить статус</button></div>'
        +(x.checkedAt?'<div class="c1-small fin-muted">проверено '+esc(dt(x.checkedAt))+'</div>':'');
    }
    body.insertAdjacentHTML('beforeend','<div class="dp-fact c1-deal" id="dpC1"><div class="dp-fact-h">1С</div>'+html+'</div>');
  }
  function refreshDeal(){var dp=document.getElementById('dealPanel');if(dp&&dp.classList.contains('open')&&dealShown)dealBlock(dealShown);}
  function applyDeal(id,r){
    var h=findDeal(id);
    if(h){h.c1=Object.assign({},h.c1||{},r.c1||{});if(r.status)h.status=r.status;}
    if(r.status&&typeof renderKanbanPage==='function')try{renderKanbanPage();}catch(e){}
    refreshDeal();
  }
  async function send(id,extra){
    var h=findDeal(id);if(!h)return;
    var orgSel=document.getElementById('c1Org');
    var b=document.getElementById('c1SendBtn');if(b){b.disabled=true;b.textContent='Отправляю…';}
    var r=await post('/c1/send',Object.assign({quote_id:id,org:orgSel?orgSel.value:''},extra||{}));
    if(b){b.disabled=false;b.textContent='Отправить в 1С';}
    if(r.ok){
      applyDeal(id,r);closeModal();
      toast((r.updated?'Обновлено в 1С':'Отправлено в 1С')+(r.c1&&r.c1.num?': № '+num1c(r.c1.num):'')+(r.kontrCreated?' · создан контрагент':''),'success');
      if(r.status){var st=STAGES.find(function(x){return x[0]===r.status;});if(st)toast('Сделка перешла на этап «'+st[1]+'»','success');}
      loadMap();
      return;
    }
    if(r.code==='missing'){
      shell().style.display='flex';
      document.getElementById('c1Inner').innerHTML='<div class="c1-mhead"><b>Этих позиций нет в 1С</b><button class="modal-close c1-x" onclick="kpC1Close()" aria-label="Закрыть">✕</button></div>'
        +'<ul class="c1-list">'+r.items.map(function(n){return '<li>'+esc(n)+'</li>';}).join('')+'</ul>'
        +'<div class="settings-note">Создадим их в номенклатуре 1С (работы — как услуги, остальное — как товары) и отправим '+(S().docKind==='invoice'?'счёт':'КП')+'.</div>'
        +'<div class="lead-btns c1-mfoot"><button class="btn btn-primary btn-sm" id="c1MissBtn" onclick="kpC1SendMore('+id+',{create_missing:true},this)">Создать в 1С и отправить</button><button class="btn btn-ghost btn-sm" onclick="kpC1Close()">Отмена</button></div>';
      pending={create_missing:true};
      return;
    }
    if(r.code==='choose'){
      shell().style.display='flex';
      document.getElementById('c1Inner').innerHTML='<div class="c1-mhead"><b>Кого выбрать в 1С?</b><button class="modal-close c1-x" onclick="kpC1Close()" aria-label="Закрыть">✕</button></div>'
        +'<div class="settings-note">Нашлось контрагентов: '+r.list.length+'</div><div class="c1-choose">'
        +r.list.map(function(k,i){return '<label class="c1-opt"><input type="radio" name="c1k" value="'+esc(k.ref)+'" data-name="'+esc(k.name)+'"'+(i===0?' checked':'')+'><span>'+esc(k.name)+(k.inn?' <small class="fin-muted">ИНН '+esc(k.inn)+'</small>':'')+'</span></label>';}).join('')
        +'<label class="c1-opt"><input type="radio" name="c1k" value="new"><span>Создать нового</span></label></div>'
        +'<div class="lead-btns c1-mfoot"><button class="btn btn-primary btn-sm" onclick="kpC1Chosen('+id+',this)">Отправить</button><button class="btn btn-ghost btn-sm" onclick="kpC1Close()">Отмена</button></div>';
      return;
    }
    if(r.code==='locked'){toast(r.message,'error');status(id);return;}
    toast(r.message||'Не удалось отправить в 1С','error');
  }
  var pending={};
  async function sendMore(id,extra,btn){
    if(btn){btn.disabled=true;btn.textContent='Отправляю…';}
    pending=Object.assign({},pending,extra||{});
    await send(id,pending);
    if(btn&&document.body.contains(btn)){btn.disabled=false;}
  }
  async function chosen(id,btn){
    var el=document.querySelector('input[name="c1k"]:checked');if(!el)return;
    var extra=el.value==='new'?{kontr_new:true}:{kontr_ref:el.value,kontr_name:el.getAttribute('data-name')};
    await sendMore(id,extra,btn);
    pending={};
  }
  async function status(id){
    var b=document.getElementById('c1StBtn');if(b){b.disabled=true;b.textContent='Проверяю…';}
    var r=await post('/c1/status',{quote_id:id});
    if(b){b.disabled=false;b.textContent='Обновить статус';}
    if(!r.ok){toast(r.message||'Не удалось проверить','error');return;}
    applyDeal(id,r);
    if(r.status){var st=STAGES.find(function(x){return x[0]===r.status;});if(st)toast('Сделка перешла на этап «'+st[1]+'»','success');}
  }
  setTimeout(function hookDeal(){
    if(typeof window.openDealPanel!=='function'){setTimeout(hookDeal,500);return;}
    if(window.openDealPanel.__kpC1)return;
    var orig=window.openDealPanel;
    window.openDealPanel=function(hJson){
      var r=orig.apply(this,arguments);
      try{var h=typeof hJson==='string'?JSON.parse(hJson):hJson;dealShown=h&&h.id||null;if(dealShown&&canSend()){pending={};dealBlock(dealShown);}}catch(e){}
      return r;
    };
    Object.keys(orig).forEach(function(k){window.openDealPanel[k]=orig[k];});
    window.openDealPanel.__kpC1=true;
  },900);
  setTimeout(function wait(){
    if(!(window.currentKeyId&&document.body.dataset.crmRole&&window.sb)){setTimeout(wait,1500);return;}
    if(canSend())loadConf();
  },2500);

  Object.assign(window,{kpC1RenderCard:renderCard,kpC1SaveConn:saveConn,kpC1Check:check,kpC1Toggle:toggle,kpC1Forget:forget,kpC1SaveRules:saveRules,
    kpC1Hint:hint,kpC1Try:tryIt,kpC1Sync:doSync,kpC1OpenMatch:openMatch,kpC1Close:closeModal,kpC1OursMode:oursMode,kpC1All:allAdd,kpC1Apply:apply,
    kpC1MapExport:mapExport,kpC1MapImport:mapImport,kpC1MapTemplate:mapTemplate,kpC1Locked:locked,kpC1Send:send,kpC1SendMore:sendMore,kpC1Chosen:chosen,
    kpC1Status:status,kpC1AutoToggle:function(el){var b=document.getElementById('c1rStages');if(b)b.style.display=el.checked?'':'none';},kpC1Hash:hash});
})();
