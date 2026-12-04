/* Шаг 9. «Как работать» — короткая справка под роль сотрудника («О сервисе» сверху).
   Директор и администратор переключают роли и видят, что видит каждый. Новый сотрудник один раз видит
   полоску «Как работать в КП Мастер — 1 минута» (закрывается крестиком, запоминается на этом устройстве). */
(function(){
  'use strict';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function role(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return(r==='superadmin'||r==='director'||!r)?'director':r;}
  var ROLES=[['director','Директор и администратор'],['manager','Менеджер'],['master','Мастер'],['accountant','Бухгалтер'],['warehouse','Склад']];
  // [что сделать, где это]
  var HELP={
    director:[
      ['Первая настройка','Настройки: реквизиты, печать, подпись, способы оплаты и налог'],
      ['Прайс','Каталог: работы, оборудование, материалы. Есть «Скачать шаблон» и загрузка из Excel'],
      ['Сотрудники и входы','Сотрудники → «Добавить»: роль, логин и пароль. Менеджеру — «деньги: все или только свои»'],
      ['Заявки, звонки, чаты','Настройки → «Заявки», «Телефония», «Чаты» — подключаются по желанию'],
      ['Деньги и прибыль','Итоги: сделки по месяцу монтажа, «Деньги» по дате оплаты, зарплата, чистая прибыль'],
      ['Кто что сделал','Настройки → «Журнал действий». Удалённую сделку можно вернуть в течение месяца'],
      ['Файлы и фото','Хранятся на диске вашей компании: Настройки → «Диск компании»']
    ],
    manager:[
      ['Новое КП','«Новое КП»: клиент → услуги и оборудование → КП. Документы для клиента — «Сформировать PDF»'],
      ['Сделки','Сделки: этапы от «Новая» до «Выполнено». Нажмите на сделку — карточка со всем по клиенту'],
      ['Выезд мастера','В сделке или в Графике: дата, мастер, адрес. Мастер получит выезд на телефон'],
      ['Оплаты','Сделка → «Финансы сделки»: предоплата, остаток, способ оплаты'],
      ['Переписка','Чаты: все сообщения клиентов в одном месте, чат привязывается к сделке'],
      ['Заявки и звонки','Новые заявки с сайта и звонки сами становятся сделками — проверьте «Новые»'],
      ['Задачи','Задачи: напоминания себе и коллегам, колокольчик подскажет']
    ],
    master:[
      ['Мои выезды','График → сегодня. Там адрес, телефон клиента и что сделать'],
      ['Фото до и после','В выезде кнопки «Фото до» и «Фото после» — снимки сами уходят на диск компании'],
      ['Работы по факту','Сделали больше или меньше, чем в КП — отметьте в выезде, сумма пересчитается'],
      ['Акт с подписью','В выезде «Акт»: клиент расписывается пальцем → «Сохранить подписанный акт»'],
      ['Уведомления','Новые выезды приходят в Telegram и в колокольчик']
    ],
    accountant:[
      ['Деньги','Итоги → «Деньги»: что пришло за месяц, по каким способам, кто должен'],
      ['Оплаты по сделке','Сделка → «Финансы сделки»: внести оплату, расходы, закрыть финансы'],
      ['Зарплата','Итоги → «Зарплата»: оклад, проценты, монтажи мастеров, премии и вычеты'],
      ['Выгрузка','В каждой вкладке Итогов кнопка «Экспорт» — файл Excel'],
      ['Склад и закупки','Склад: остатки, приход и списание материалов']
    ],
    warehouse:[
      ['Остатки','Склад: что есть, сколько и где'],
      ['Приход','Склад → «Приход»: поступление от поставщика. Можно загрузить из Excel по шаблону'],
      ['Списание на сделку','Материалы на сделку списываются из «Финансы сделки» — остаток на складе уменьшится сам'],
      ['Инвентаризация','Склад → «Инвентаризация»: пересчитать и поправить остатки'],
      ['Выезды','График: какие выезды и что для них собрать']
    ]
  };
  var cur='';
  function mine(){var r=role();return r==='admin'?'director':(HELP[r]?r:'manager');}
  function render(){
    var root=document.getElementById('helpRoot');if(!root)return;
    var me=mine(),boss=me==='director';
    if(!cur||!boss)cur=me;
    var h='<div class="help-head"><h2>Как работать</h2>'+(boss?'<div class="wh-tabs help-tabs">'+ROLES.map(function(r){
        return '<button class="wh-tab'+(r[0]===cur?' on':'')+'" onclick="kpHelpRole(\''+r[0]+'\')">'+esc(r[1])+'</button>';}).join('')+'</div>'
      :'<div class="help-role">'+esc((ROLES.filter(function(r){return r[0]===cur;})[0]||[])[1]||'')+'</div>')+'</div>';
    h+='<div class="help-grid">'+(HELP[cur]||[]).map(function(x,i){
      return '<div class="help-card"><span class="help-n" aria-hidden="true">'+(i+1)+'</span><div><b>'+esc(x[0])+'</b><p>'+esc(x[1])+'</p></div></div>';
    }).join('')+'</div>';
    root.innerHTML=h;
  }
  function setRole(r){cur=r;render();}

  /* ── один раз новому сотруднику ── */
  function seenKey(){var who=(window.currentEmployeeData&&currentEmployeeData.id)||('k'+(window.currentKeyId||''));return 'kpHelpSeen_'+who;}
  function banner(){
    var old=document.getElementById('helpBanner');
    var seen=true;try{seen=localStorage.getItem(seenKey())==='1';}catch(e){}
    if(seen||document.getElementById('obBanner')){if(old)old.remove();return;}
    var host=document.querySelector('.page.active');if(!host||host.id==='page-about'){if(old)old.remove();return;}
    if(old&&old.parentNode===host)return;
    if(old)old.remove();
    host.insertAdjacentHTML('afterbegin','<div class="ob-banner" id="helpBanner"><span>Как работать в КП Мастер — 1 минута</span><span class="lead-btns" style="margin:0"><button class="btn btn-primary btn-sm" onclick="kpHelpOpen()">Посмотреть</button><button class="btn btn-ghost btn-sm" onclick="kpHelpDismiss()" aria-label="Больше не показывать">✕</button></span></div>');
  }
  function dismiss(){try{localStorage.setItem(seenKey(),'1');}catch(e){}var b=document.getElementById('helpBanner');if(b)b.remove();}
  function openHelp(){dismiss();if(typeof navTo==='function')navTo('about');setTimeout(function(){render();var s=document.getElementById('helpSection');if(s)s.scrollIntoView({block:'start'});},200);}

  setTimeout(function wait(){
    if(!(window.currentKeyId&&document.body.dataset.crmRole)){setTimeout(wait,1500);return;}
    render();
    // директору сначала мастер первого входа; полоска справки — для остальных и для давно работающих директоров
    setTimeout(banner,1500);
    var sp=window.showPage;
    if(typeof sp==='function'&&!sp.__kpHelp){window.showPage=function(name){var r=sp.apply(this,arguments);if(name==='about')render();setTimeout(banner,80);return r;};Object.keys(sp).forEach(function(k){window.showPage[k]=sp[k];});window.showPage.__kpHelp=true;}
  },3000);

  Object.assign(window,{kpHelpRender:render,kpHelpRole:setRole,kpHelpOpen:openHelp,kpHelpDismiss:dismiss});
})();
