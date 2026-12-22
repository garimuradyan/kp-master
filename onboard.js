/* Шаг 9. Мастер первого входа — только для новой компании и только директору/администратору.
   Шаги: компания → печать и подпись → прайс → сотрудники → «создайте первое КП».
   Шаг отмечается сам, когда данные есть. «Позже» — окно закрывается, на главных экранах висит полоска
   «Настройка компании: N из 5 · Продолжить». Отметка «пройдено» хранится в настройках компании (settings.onboard). */
(function(){
  'use strict';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function role(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return(r==='superadmin'||r==='director'||!r)?'director':r;}
  function isBoss(){var r=role();return r==='director'||r==='admin';}
  function S(){return window.settings||{};}
  function val(id){var e=document.getElementById(id);return e?String(e.value||'').trim():'';}
  var empCount=null,step=0,shownThisVisit=false;
  var STEPS=[
    {t:'Компания',d:'Название, ИНН, телефон — попадут в КП, договор и акт.'},
    {t:'Печать и подпись',d:'Ставятся в КП, договор и акт автоматически.'},
    {t:'Прайс',d:'Работы, оборудование и материалы с ценами — из них собирается КП.'},
    {t:'Сотрудники',d:'Менеджеры, мастера, бухгалтер — каждому свой вход.'},
    {t:'Готово',d:'Можно делать первое КП.'}
  ];
  function catCount(){var c=typeof kpCatalogData==='function'?kpCatalogData():null;return c?((c.works||[]).length+(c.equipment||[]).length+(c.materials||[]).length):0;}
  function done(i){
    var s=S();
    if(i===0)return !!(String(s.company||'').trim()&&String(s.inn||'').trim());
    if(i===1)return !!(s.stampImage||s.signatureImage);
    if(i===2)return catCount()>0;
    if(i===3)return (window.kpPlanIs&&kpPlanIs('master'))||(empCount||0)>0;
    return false;
  }
  function doneCount(){var n=0;for(var i=0;i<4;i++)if(done(i))n++;return n;}
  // новая компания: ещё ни одного КП и не заполнено название — у действующих мастер не появляется
  function active(){
    var s=S();
    if(!isBoss()||!window.currentKeyId||(s.onboard&&s.onboard.done))return false;
    if(window.currentKeyData&&currentKeyData.is_admin)return false;   // кабинет владельца сервиса — не компания
    if(s.onboard&&s.onboard.started)return true;
    return !String(s.company||'').trim()&&!((window.historyData||[]).length);
  }
  async function loadEmp(){
    try{var r=await sb.rpc('kp_get_employees',rpcAuthParams());if(r&&r.data&&r.data.ok!==false)empCount=(r.data.employees||[]).length;}catch(e){}
  }
  async function mark(o){
    window.settings=window.settings||{};settings.onboard=Object.assign({},settings.onboard||{},o);
    if(typeof saveSettings==='function')await saveSettings(false);
  }

  /* ── окно ── */
  function shell(){
    var ov=document.getElementById('obModal');if(ov)return ov;
    ov=document.createElement('div');ov.className='wh-op-overlay ob-overlay';ov.id='obModal';ov.style.display='none';
    ov.innerHTML='<div class="wh-op-box ob-box" role="dialog" aria-modal="true" aria-labelledby="obTitle"><div id="obInner"></div></div>';
    document.body.appendChild(ov);return ov;
  }
  function draw(){
    var h='<div class="ob-head"><b id="obTitle">Настроим программу под вашу компанию</b><span class="ob-step">шаг '+(step+1)+' из 5</span></div>'+
      '<div class="ob-bar">'+STEPS.map(function(x,i){return '<span class="'+(i<=step?'on':'')+'"></span>';}).join('')+'</div>'+
      '<ol class="ob-list">'+STEPS.map(function(x,i){
        var ok=done(i);
        return '<li class="'+(i===step?'cur':'')+(ok?' ok':'')+'"><button data-kp-click="kpObGo('+i+')"><span class="ob-mark" aria-hidden="true">'+(ok?'✓':i+1)+'</span>'+esc(x.t)+'</button></li>';
      }).join('')+'</ol><div class="ob-body">'+body()+'</div>'+
      '<div class="ob-foot"><button class="btn btn-ghost btn-sm" data-kp-click="kpObLater()">Позже</button>'+
      (step<4?'<button class="btn btn-ghost btn-sm" data-kp-click="kpObGo('+(step+1)+')">Пропустить шаг</button><button class="btn btn-primary btn-sm" data-kp-click="kpObNext(this)">Дальше</button>'
             :'<button class="btn btn-primary btn-sm" data-kp-click="kpObFinish()">Создать первое КП</button>')+'</div>';
    document.getElementById('obInner').innerHTML=h;
  }
  function body(){
    var s=S(),x=STEPS[step],h='<p class="ob-d">'+esc(x.d)+'</p>';
    if(step===0){
      var ph=val('s-phone');
      h+='<div class="ob-grid">'+
        '<label>Название (ИП или ООО)<input id="obCompany" maxlength="200" value="'+esc(s.company||val('s-company'))+'" placeholder="ИП Иванов Иван Иванович"></label>'+
        '<label>ИНН<input id="obInn" inputmode="numeric" maxlength="12" value="'+esc(s.inn||val('s-inn'))+'" placeholder="770000000000"></label>'+
        '<label>Телефон<input id="obPhone" inputmode="tel" maxlength="20" value="'+esc(ph)+'" placeholder="(900) 000-00-00"></label>'+
        '<label>Город<input id="obCity" maxlength="80" value="'+esc(s.city||val('s-city'))+'" placeholder="Москва"></label></div>'+
        '<div class="ob-wd"><span class="ob-wd-l">Рабочие дни компании</span>'+(typeof kpWorkDaysHtml==='function'?kpWorkDaysHtml('ob'):'')+'<span class="fin-muted fin-small">По ним CRM напоминает подтвердить выезды: в последний рабочий день перед выездом.</span></div>'+
        '<div class="fin-muted fin-small">Банк, КПП, адрес и директора можно дописать позже в Настройках → «Реквизиты».</div>';
    }else if(step===1){
      h+='<div class="ob-items">'+
        '<div class="ob-item"><span>'+(s.stampImage?'✓ Печать загружена':'Печать — картинка PNG или фото на белом фоне')+'</span><button class="btn btn-ghost btn-sm" data-kp-click="document.getElementById(\'stampInput\').click()">'+(s.stampImage?'Заменить':'Загрузить печать')+'</button></div>'+
        '<div class="ob-item"><span>'+(s.signatureImage?'✓ Подпись есть':'Подпись — рисуется пальцем или мышкой')+'</span><button class="btn btn-ghost btn-sm" data-kp-click="kpObOpen(\'signatureCanvas\')">'+(s.signatureImage?'Изменить':'Нарисовать')+'</button></div>'+
        '<div class="ob-item"><span>'+(window.logoDataURL||s.logo?'✓ Логотип есть':'Логотип — по желанию')+'</span><button class="btn btn-ghost btn-sm" data-kp-click="document.getElementById(\'logoInput\').click()">Загрузить</button></div></div>';
    }else if(step===2){
      var n=catCount();
      h+='<div class="ob-items"><div class="ob-item"><span>'+(n?'✓ В каталоге позиций: '+n:'Каталог пока пустой')+'</span></div></div>'+
        '<div class="lead-btns"><button class="btn btn-ghost btn-sm" data-kp-click="catDownloadTemplate()">Скачать шаблон</button>'+
        '<button class="btn btn-ghost btn-sm" data-kp-click="kpObImport()">Загрузить из Excel</button>'+
        '<button class="btn btn-ghost btn-sm" data-kp-click="kpObPage(\'catalog\')">Заполнить вручную</button></div>'+
        '<div class="fin-muted fin-small">Скачайте шаблон, вставьте свой прайс и загрузите обратно.</div>'+
        '<div class="ob-items ob-move"><div class="ob-item"><span>Работали в amoCRM, Битрикс24 или Excel? Перенесите клиентов и сделки</span><button class="btn btn-ghost btn-sm" data-kp-click="kpObMove()">Перенести</button></div></div>';
    }else if(step===3&&window.kpPlanIs&&kpPlanIs('master')){   // тариф «Мастер»: сотрудников нет (migration_73)
      h+='<div class="ob-items"><div class="ob-item"><span>✓ Вы работаете один — тариф «Мастер»</span></div></div>'+
        '<div class="fin-muted fin-small">Все выезды в «Графике» — ваши. Понадобятся сотрудники — «О сервисе» → «Ваш тариф» → «Перейти на тариф «Компания»».</div>';
    }else if(step===3){
      h+='<div class="ob-items"><div class="ob-item"><span>'+(empCount?'✓ Сотрудников: '+empCount:'Пока работаете один')+'</span>'+
        '<button class="btn btn-ghost btn-sm" data-kp-click="kpObEmp()">Добавить сотрудника</button></div></div>'+
        '<div class="fin-muted fin-small">Каждому — свой логин и пароль. Мастер видит только свои выезды, менеджер — сделки и КП.</div>';
    }else{
      h+='<div class="ob-items">'+STEPS.slice(0,4).map(function(x,i){return '<div class="ob-item"><span>'+(done(i)?'✓ ':'— ')+esc(x.t)+'</span>'+(done(i)?'':'<button class="btn btn-ghost btn-sm" data-kp-click="kpObGo('+i+')">Вернуться</button>')+'</div>';}).join('')+'</div>'+
        '<div class="fin-muted fin-small">Подсказки по работе — в «О сервисе» → «Как работать».</div>';
    }
    return h;
  }
  async function open(at){
    shell().style.display='flex';
    if(empCount==null)await loadEmp();
    if(typeof loadCatalogFromServer==='function'&&!catCount()){try{await loadCatalogFromServer();}catch(e){}}
    if(typeof at==='number')step=at;else{step=0;while(step<4&&done(step))step++;}
    draw();
    if(!(S().onboard&&S().onboard.started))mark({started:true});
  }
  // печать/подпись/прайс могли добавить в другом окне — обновляем отметки, пока мастер открыт
  var lastSig='';
  setInterval(function(){
    var ov=document.getElementById('obModal');if(!ov||ov.style.display==='none'||step===0)return;
    var s=S(),sig=[!!s.stampImage,!!s.signatureImage,!!(window.logoDataURL||s.logo),catCount(),empCount].join('|');
    if(sig!==lastSig){lastSig=sig;draw();}
  },1500);
  function hide(){var ov=document.getElementById('obModal');if(ov)ov.style.display='none';banner();}
  function go(i){step=Math.max(0,Math.min(4,i));draw();}
  async function next(btn){
    if(step===0){
      var c=val('obCompany'),inn=val('obInn').replace(/\D/g,'');
      if(!c){toast('Введите название компании','error');return;}
      if(inn&&inn.length!==10&&inn.length!==12){toast('ИНН — 10 или 12 цифр','error');return;}
      var set=function(id,v){var e=document.getElementById(id);if(e)e.value=v;};
      set('s-company',c);set('s-inn',inn);set('s-city',val('obCity'));
      var ph=val('obPhone');if(ph)set('s-phone',ph);
      var wd=typeof kpWorkDaysPick==='function'?kpWorkDaysPick('ob'):null;
      if(!wd&&document.querySelector('input[data-wd="ob"]')){toast('Отметьте хотя бы один рабочий день','error');return;}
      if(wd){window.settings=window.settings||{};settings.workDays=wd;[].slice.call(document.querySelectorAll('input[data-wd="s"]')).forEach(function(x){x.checked=wd.indexOf(+x.value)>=0;});}
      if(btn){btn.disabled=true;btn.textContent='Сохраняю…';}
      await saveSettings(false);
    }
    go(step+1);
  }
  async function finish(){await mark({done:true});hide();if(typeof navTo==='function')navTo('new');var b=document.getElementById('obBanner');if(b)b.remove();toast('Готово! Создайте первое КП','success');}
  function later(){hide();}
  function page(p){hide();if(typeof navTo==='function')navTo(p);}
  function openAt(id){hide();if(typeof navTo==='function')navTo('settings');setTimeout(function(){var e=document.getElementById(id);if(e)e.scrollIntoView({block:'center'});},500);}
  function importXls(){hide();if(typeof navTo==='function')navTo('catalog');setTimeout(function(){if(typeof catImportClick==='function')catImportClick();},400);}
  function move(){hide();if(typeof kpImpOpen==='function')kpImpOpen();}
  function emp(){hide();if(typeof navTo==='function')navTo('employees');setTimeout(function(){if(typeof openEmployeeForm==='function')openEmployeeForm(null);},400);}

  /* ── полоска «Настройка компании: N из 5» ── */
  function banner(){
    var old=document.getElementById('obBanner');
    if(!active()){if(old)old.remove();return;}
    var n=doneCount(),h='<div class="ob-banner" id="obBanner"><span>Настройка компании: <b>'+n+' из 5</b></span><button class="btn btn-primary btn-sm" data-kp-click="kpObOpen2()">Продолжить</button></div>';
    var host=document.querySelector('.page.active');if(!host)return;
    if(old&&old.parentNode===host){old.outerHTML=h;return;}
    if(old)old.remove();
    host.insertAdjacentHTML('afterbegin',h);
  }
  async function check(){
    if(!active()){banner();return;}
    if(empCount==null)await loadEmp();
    banner();
    if(!shownThisVisit){
      shownThisVisit=true;
      var seen=false;try{seen=sessionStorage.getItem('kpObSeen')==='1';sessionStorage.setItem('kpObSeen','1');}catch(e){}
      if(!seen)open();
    }
  }
  // следим за сменой раздела и загрузкой данных
  setTimeout(function wait(){
    // ждём данных компании: до загрузки settings пустые и старая компания выглядела бы новой
    if(!(window.currentKeyId&&document.body.dataset.crmRole&&window.sb&&window.settings&&window.kpDataReady)){setTimeout(wait,1500);return;}
    check();
    var sp=window.showPage;
    if(typeof sp==='function'&&!sp.__kpOb){window.showPage=function(){var r=sp.apply(this,arguments);setTimeout(banner,50);return r;};Object.keys(sp).forEach(function(k){window.showPage[k]=sp[k];});window.showPage.__kpOb=true;}
  },2500);

  Object.assign(window,{kpObOpen2:function(){open();},kpObGo:go,kpObNext:next,kpObFinish:finish,kpObLater:later,kpObPage:page,kpObOpen:openAt,kpObImport:importXls,kpObEmp:emp,kpObMove:move,kpObBanner:banner,kpOnboardOpen:open});
})();
