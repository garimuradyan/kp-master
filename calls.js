/* Шаг 7. Телефония.
   • Раздел «Звонки»: журнал входящих / исходящих / пропущенных, поиск, запись разговора, «В сделку», «Перезвонить».
   • Входящий звонок → карточка клиента всплывает у того, кому звонят (история, сделки, кнопка «В сделку»).
   • Настройки → «Телефония»: какая АТС, ключи, адрес для уведомлений, внутренние номера сотрудников, инструкции.
   • Звонок в один клик: на компьютере ссылка с телефоном звонит через АТС (сначала звонит ваш телефон, потом клиенту).
   • Ссылка …/#call-123 открывает звонок (для будущих push-уведомлений). */
(function(){
  var API=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?'http://localhost:8787':'https://api.kpmaster.online';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function msg(res,def){return(res&&res.data&&res.data.message)||def;}
  function role(){return typeof getCrmRole==='function'?kpNormRole(getCrmRole()):'';}
  function canSee(){var r=role();return r==='director'||r==='admin'||r==='manager';}
  function canManage(){var r=role();return r==='director'||r==='admin';}
  function myName(){return window.currentEmployeeData?currentEmployeeData.name:((window.currentKeyData&&currentKeyData.master_name)||'').replace(/\s*TG:\d+/,'')||'Директор';}
  function fmtTime(iso){
    var d=new Date(iso);if(isNaN(d))return '';
    var t=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}),n=new Date(),y=new Date(n.getFullYear(),n.getMonth(),n.getDate()-1);
    if(d.toDateString()===n.toDateString())return 'сегодня '+t;
    if(d.toDateString()===y.toDateString())return 'вчера '+t;
    return d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'})+' '+t;
  }
  function fmtDur(s){s=Number(s)||0;if(!s)return '—';var m=Math.floor(s/60);return(m?m+' мин ':'')+(s%60)+' с';}
  function copy(text,m){
    var done=function(){toast(m||'Скопировано','success');};
    try{navigator.clipboard.writeText(text).then(done,fallback);}catch(e){fallback();}
    function fallback(){var t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();try{document.execCommand('copy');done();}catch(e){}t.remove();}
  }
  async function post(path,body){
    try{
      var r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(Object.assign(rpcAuthParams(),body||{}))});
      return await r.json().catch(function(){return{ok:false,message:'Ошибка сервера'};});
    }catch(e){return{ok:false,message:'Нет связи с сервером телефонии'};}
  }
  var ICON={
    in:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 2 16 8 22 8"/><line x1="23" y1="1" x2="16" y2="8"/><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    out:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 7 23 1 17 1"/><line x1="16" y1="8" x2="23" y2="1"/><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    missed:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="23" y1="1" x2="17" y2="7"/><line x1="17" y1="1" x2="23" y2="7"/><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>'
  };
  var STATUS={ringing:'звонит',talk:'идёт разговор',done:'',missed:'пропущен'};
  function kindOf(c){return c.direction==='out'?'out':c.status==='missed'?'missed':'in';}

  /* ── Можно ли звонить из программы ── */
  var tel={provider:'',canDial:false};
  async function loadStatus(){
    if(!canSee())return;
    var res=await sb.rpc('kp_tel_status',rpcAuthParams());
    if(ok(res))tel={provider:res.data.provider||'',canDial:!!res.data.canDial};
  }
  var dialing=false;
  async function dial(phone){
    if(dialing)return;
    if(!tel.canDial){location.href='tel:'+String(phone).replace(/[^\d+]/g,'');return;}
    dialing=true;toast('Звоним через АТС: сначала зазвонит ваш телефон, снимите трубку — дальше наберётся клиент','success');
    var r=await post('/tel/dial',{phone:phone});dialing=false;
    if(!r.ok)toast(r.message||'Не удалось позвонить','error');
    else if(r.test)toast('Тестовая АТС: звонок «прошёл» — смотрите журнал','success');
  }
  // на компьютере ссылки tel: звонят через АТС; на телефоне — обычный набор
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest&&e.target.closest('a[href^="tel:"]');
    if(!a||!tel.canDial||!window.matchMedia('(pointer:fine)').matches)return;
    e.preventDefault();dial(decodeURIComponent(a.getAttribute('href').slice(4)));
  },true);

  /* ── Журнал ── */
  var list=[],filter='all',search='',more=false,loading=false,stimer=null,player=null;
  async function load(append){
    if(loading)return;loading=true;
    var before=append&&list.length?list[list.length-1].id:null;
    var res=await sb.rpc('kp_calls_list',Object.assign(rpcAuthParams(),{p_filter:filter,p_before_id:before,p_search:search}));
    loading=false;
    if(!ok(res)){var root=document.getElementById('callsRoot');if(root)root.innerHTML='<div class="wh-empty">'+esc(msg(res,'Не удалось загрузить звонки'))+'</div>';return;}
    tel.provider=res.data.provider||'';tel.canDial=!!res.data.canDial;
    var got=res.data.calls||[];
    list=append?list.concat(got):got;more=got.length>=50;
    draw();
  }
  function render(){
    var root=document.getElementById('callsRoot');if(!root)return;
    if(!canSee()){root.innerHTML='<div class="wh-empty">Нет доступа</div>';return;}
    if(!list.length)root.innerHTML='<div class="wh-empty">Загрузка…</div>';
    load(false);
  }
  function row(c){
    var k=kindOf(c),who=c.contact&&c.contact.name&&c.contact.name!==c.phone?c.contact.name:'';
    var st=STATUS[c.status]||'';
    if((c.status==='ringing'||c.status==='talk')&&Date.now()-new Date(c.startedAt)>3600000)st='';  // АТС не прислала конец звонка
    var deal=c.quoteId?'<button class="fin-link" data-kp-click="kpCallOpenDeal('+Number(c.quoteId)+')">Открыть сделку</button>'
      :(c.deals&&c.deals.length?'<button class="fin-link" data-kp-click="kpCallOpenDeal('+Number(c.deals[0].id)+')">Сделка '+esc(c.deals[0].num||'')+'</button>'
        :'<button class="fin-link" data-kp-click="kpCallToDeal('+Number(c.id)+')">В сделку</button>');
    return '<tr id="callRow'+Number(c.id)+'"><td><span class="call-ic call-ic-'+k+'" title="'+(k==='in'?'Входящий':k==='out'?'Исходящий':'Пропущенный')+'">'+ICON[k]+'</span>'
      +'<span class="call-who">'+(who?'<b>'+esc(who)+'</b><br>':'')+(c.phone?'<a href="tel:'+esc(c.phone.replace(/[^\d+]/g,''))+'" class="contact-link">'+esc(c.phone)+'</a>':'<span class="contact-empty">номер скрыт</span>')
      +(st?' <span class="call-st call-st-'+esc(c.status)+'">'+st+'</span>':'')+'</span></td>'
      +'<td>'+(c.status==='ringing'&&(c.ringing||[]).length?'<span class="settings-note">звонит:</span> '+esc(c.ringing.join(', ')):esc(c.employee||(c.ext?'доб. '+c.ext:'—')))+'</td>'
      +'<td class="call-num">'+fmtTime(c.startedAt)+'</td>'
      +'<td class="call-num">'+fmtDur(c.duration)+'</td>'
      +'<td class="call-acts">'+(c.hasRecord?'<button class="fin-link" data-kp-click="kpCallPlay('+Number(c.id)+')">▶ Запись</button>':'')+deal+'</td></tr>';
  }
  function draw(){
    var root=document.getElementById('callsRoot');if(!root)return;
    var tabs=[['all','Все'],['missed','Пропущенные'],['in','Входящие'],['out','Исходящие']];
    var head='';
    if(!tel.provider)head='<div class="lead-tg"><span><b>Телефония не подключена.</b><br>Подключите АТС — звонки будут сами попадать сюда, а при входящем звонке всплывёт карточка клиента.</span>'
      +(canManage()?'<button class="btn btn-primary btn-sm" data-kp-click="kpCallsSetup()">Подключить</button>':'<span class="settings-note">Подключает директор или администратор в Настройках.</span>')+'</div>';
    var html=head+'<div class="contacts-toolbar io-toolbar"><div class="contacts-toolbar-actions">'
      +'<div class="wh-tabs">'+tabs.map(function(t){return '<button class="wh-tab'+(t[0]===filter?' on':'')+'" data-kp-click="kpCallsFilter(\''+t[0]+'\')">'+t[1]+'</button>';}).join('')+'</div>'
      +'<div class="contacts-search-wrap"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="contacts-search-icon"><circle cx="6.5" cy="6.5" r="4.5"/><line x1="10" y1="10" x2="14" y2="14"/></svg>'
      +'<input class="contacts-search-input" id="callsSearch" type="text" placeholder="Телефон, клиент, сотрудник…" maxlength="60" value="'+esc(search)+'" data-kp-input="kpCallsSearch(this.value)"/></div>'
      +'<button class="btn btn-ghost btn-sm" data-kp-click="kpCallsExport()"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1v10M4 7l4 4 4-4"/><path d="M2 13h12"/></svg> Экспорт</button>'
      +'</div></div>'
      +'<div id="callsPlayer"></div>'
      +'<div class="res-card"><div class="res-table-wrap"><table class="wh-tbl calls-tbl"><thead><tr><th>Клиент</th><th>Сотрудник</th><th>Когда</th><th>Разговор</th><th></th></tr></thead><tbody>'
      +(list.length?list.map(row).join(''):'<tr><td colspan="5" class="wh-empty">'+(search||filter!=='all'?'Ничего не найдено':tel.provider?'Звонков пока не было':'Здесь будут звонки после подключения АТС')+'</td></tr>')
      +'</tbody></table></div></div>'
      +(more?'<div style="text-align:center;margin-top:10px"><button class="btn btn-ghost btn-sm" data-kp-click="kpCallsMore()">Показать ещё</button></div>':'');
    var had=document.activeElement&&document.activeElement.id==='callsSearch';
    root.innerHTML=html;
    if(player)showPlayer(player.id,player.url);
    if(had){var s=document.getElementById('callsSearch');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length);}}
  }
  function showPlayer(id,url){
    var box=document.getElementById('callsPlayer');if(!box)return;
    var c=list.find(function(x){return x.id===id;})||{};
    player={id:id,url:url};
    box.innerHTML='<div class="call-player"><span>Запись: '+esc(c.phone||'')+' · '+fmtTime(c.startedAt)+'</span><audio controls autoplay src="'+esc(url)+'"></audio>'
      +'<button class="fin-link" data-kp-click="kpCallStop()">Закрыть</button></div>';
  }
  async function play(id){
    toast('Загружаю запись…','success');
    var r=await post('/tel/rec',{call_id:id});
    if(!r.ok||!r.url){toast(r.message||'Запись недоступна','error');return;}
    if(!document.getElementById('callsPlayer')){window.open(r.url,'_blank');return;}
    showPlayer(id,r.url);
  }
  function exportCsv(){
    var rows=[['Дата','Направление','Статус','Телефон','Клиент','Сотрудник','Внутр. номер','Линия','Длительность, с']];
    list.forEach(function(c){rows.push([new Date(c.startedAt).toLocaleString('ru-RU'),c.direction==='out'?'исходящий':'входящий',
      {ringing:'звонит',talk:'разговор',done:'состоялся',missed:'пропущен'}[c.status]||c.status,c.phone,(c.contact&&c.contact.name)||'',c.employee,c.ext,c.line,c.duration]);});
    var csv='﻿'+rows.map(function(r){return r.map(function(v){v=String(v==null?'':v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(';');}).join('\r\n');
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download='звонки_'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove();
    toast(list.length?'Выгружено звонков: '+list.length+' (что на экране)':'Список пуст','success');
  }

  /* ── Сделки ── */
  function addDeal(d){
    if(!d||!d.id||!window.historyData)return;
    var ex=historyData.find(function(x){return String(x.id)===String(d.id);});
    if(ex)Object.assign(ex,d);else historyData.unshift(d);
    if(typeof updateHistoryBadge==='function')updateHistoryBadge();
  }
  function openDeal(id){
    if(typeof kpLeadOpen==='function')return kpLeadOpen(id);
    toast('Откройте сделку в разделе «Сделки»','success');
  }
  async function toDeal(id){
    var res=await sb.rpc('kp_call_to_deal',Object.assign(rpcAuthParams(),{p_id:id}));
    if(!ok(res)){toast(msg(res,'Не удалось создать сделку'),'error');return;}
    addDeal(res.data.deal);
    list.forEach(function(c){if(c.id===id)c.quoteId=res.data.id;});
    if(pop&&pop.call.id===id){pop.call.quoteId=res.data.id;drawPop();}
    toast(res.data.existed?'Сделка уже есть — открываю':'Сделка создана в колонке «Новые»','success');
    closePop();openDeal(res.data.id);
  }

  /* ── Всплывающая карточка звонка ── */
  var pop=null,popTimer=null;
  function closePop(){pop=null;clearTimeout(popTimer);var el=document.getElementById('callPop');if(el)el.remove();}
  function drawPop(){
    if(!pop)return;
    var c=pop.call,el=document.getElementById('callPop');
    if(!el){el=document.createElement('div');el.id='callPop';el.className='call-pop';document.body.appendChild(el);}
    var k=kindOf(c),who=c.contact&&c.contact.name&&c.contact.name!==c.phone?c.contact.name:'';
    var title=c.status==='ringing'?(c.direction==='out'?'Исходящий звонок':'Входящий звонок'):c.status==='talk'?'Идёт разговор':c.status==='missed'?'Пропущенный звонок':'Звонок завершён';
    var deals=(c.deals||[]).slice(0,3).map(function(d){
      return '<button class="call-pop-deal" data-kp-click="kpCallOpenDeal('+Number(d.id)+')"><b>'+esc(d.num||('№'+d.id))+'</b>'
        +(d.total?' · '+Math.round(d.total).toLocaleString('ru-RU')+' ₽':'')+(d.responsible?'<br><span>'+esc(d.responsible)+'</span>':'')+'</button>';}).join('');
    el.className='call-pop call-pop-'+esc(c.status);
    el.innerHTML='<div class="call-pop-head"><span class="call-ic call-ic-'+k+'">'+ICON[k]+'</span><span>'+title+(c.line?' · на '+esc(c.line):'')+'</span>'
      +'<button class="call-pop-x" data-kp-click="kpCallPopClose()" aria-label="Закрыть">×</button></div>'
      +'<div class="call-pop-name">'+(who?esc(who):'Новый клиент')+'</div>'
      +'<div class="call-pop-phone">'+esc(c.phone||'номер скрыт')+(c.employee?' · '+esc(c.employee):'')+'</div>'
      +(deals?'<div class="call-pop-label">Сделки клиента</div><div class="call-pop-deals">'+deals+'</div>':'<div class="call-pop-label">Раньше не обращался</div>')
      +'<div class="call-pop-acts">'
      +(c.quoteId?'<button class="btn btn-primary btn-sm" data-kp-click="kpCallOpenDeal('+Number(c.quoteId)+')">Открыть сделку</button>'
        :'<button class="btn btn-primary btn-sm" data-kp-click="kpCallToDeal('+Number(c.id)+')">'+(deals?'Новая сделка':'В сделку')+'</button>')
      +(c.status==='missed'&&c.phone?'<button class="btn btn-ghost btn-sm" data-kp-click="kpCallDial(\''+kpJs(c.phone)+'\')">Перезвонить</button>':'')
      +'</div>';
  }
  var missedSeen={};
  async function showCall(id,force){
    var res=await sb.rpc('kp_call_get',Object.assign(rpcAuthParams(),{p_id:id}));
    if(!ok(res))return;
    // трубку взял другой — у остальных карточка исчезает
    if(!force&&!res.data.forMe){if(pop&&pop.call.id===id)closePop();return;}
    if(!force&&res.data.call.status==='missed'&&!(pop&&pop.call.id===id)&&missedSeen[id])return;
    missedSeen[id]=true;
    pop={call:res.data.call};drawPop();
    clearTimeout(popTimer);
    // закончился — карточка уходит сама через минуту (если не пропущен: пропущенный ждёт, пока закроют)
    if(pop.call.status==='done')popTimer=setTimeout(closePop,60000);
  }

  /* ── События в реальном времени ── */
  var rtimer=null;
  function onEvent(p){
    p=p&&p.payload||p||{};
    var id=Number(p.id)||0;if(!id)return;
    if(p.status==='ringing'||p.status==='missed'||(pop&&pop.call.id===id))showCall(id,false);
    var page=(document.querySelector('.page.active')||{}).id||'';
    if(page==='page-calls'){clearTimeout(rtimer);rtimer=setTimeout(function(){load(false);},400);}
  }
  var hooked=false;
  function hookLive(){
    if(hooked)return;
    var ch=window.kpLiveChannel;
    if(!ch||typeof ch.on!=='function'){setTimeout(hookLive,1500);return;}
    hooked=true;ch.on('broadcast',{event:'call'},onEvent);
  }

  /* ── Ссылка #call-123 ── */
  var pending=(location.hash.match(/^#call-(\d+)$/)||[])[1]||null,ready=false;
  window.addEventListener('hashchange',function(){
    var m=location.hash.match(/^#call-(\d+)$/);if(!m)return;
    pending=m[1];if(ready)openPending();
  });
  function openPending(){
    if(!pending)return;
    var id=Number(pending);pending=null;
    history.replaceState(null,'',location.pathname+location.search);
    if(typeof navTo==='function')navTo('calls');
    showCall(id,true);
  }

  setTimeout(function wait(){
    if(!(window.currentKeyId&&document.body.dataset.crmRole&&window.sb)){setTimeout(wait,1500);return;}
    if(!canSee())return;
    ready=true;loadStatus();hookLive();openPending();
  },2000);

  /* ════════ Настройки → «Телефония» ════════ */
  var st=null,draft=null,guideOpen='';
  var PROV=[['','Не подключена'],['mango','Манго Офис'],['zadarma','Задарма'],['novofon','Новофон'],['webhook','Другая АТС (вебхук)'],['test','Тестовая АТС — попробовать без АТС']];
  var FIELDS={mango:[['api_key','Уникальный код вашей АТС'],['api_salt','Ключ для создания подписи']],
    zadarma:[['key','Key (ключ API)'],['secret','Secret (секрет API)']],novofon:[['key','Key (ключ API)'],['secret','Secret (секрет API)'],['api_base','Адрес API — только если поддержка дала другой']]};
  function hookUrl(p){
    if(!st)return '';
    var seg=p==='mango'?'mango':p==='zadarma'?'zadarma':p==='novofon'?'novofon':'hook';
    return API+'/tel/'+seg+'/'+st.token;
  }
  function guide(p,url){
    var U='<code class="lead-code-inline">'+esc(url)+'</code>';
    if(p==='mango')return '<ol><li>Личный кабинет Манго Офис → <b>Интеграции</b> → <b>API Коннектор</b> (если раздела нет — попросите поддержку Манго подключить «API Коннектор», он бесплатный).</li>'
      +'<li>Скопируйте оттуда «Уникальный код вашей АТС» и «Ключ для создания подписи» в поля выше и нажмите «Сохранить».</li>'
      +'<li>В поле «Адрес внешней системы» вставьте: '+U+' и сохраните в Манго.</li>'
      +'<li>Ниже впишите внутренние номера сотрудников (как в Манго: 101, 102…).</li><li>Для прослушивания записей включите в Манго запись разговоров.</li></ol>';
    if(p==='zadarma'||p==='novofon'){var n=p==='zadarma'?'Задарма':'Новофон';
      return '<ol><li>Личный кабинет '+n+' → <b>Настройки</b> → <b>Интеграции и API</b> → раздел «Ключи и API»: скопируйте <b>Key</b> и <b>Secret</b> в поля выше → «Сохранить».</li>'
      +'<li>Там же — «Уведомления о звонках в АТС»: вставьте адрес '+U+' во все поля событий (начало звонка, ответ, завершение, исходящие, запись) и сохраните. '+n+' сама проверит адрес.</li>'
      +'<li>Ниже впишите внутренние номера сотрудников (100, 101…).</li><li>Для записей включите запись разговоров в настройках АТС.</li></ol>';}
    if(p==='webhook')return '<p>Для любой другой АТС (Билайн, МТС, Телфин, Asterisk и т. д.) или интегратора: АТС или ваш программист отправляет POST на адрес '+U+' — JSON или форма, можно массивом.</p>'
      +'<pre class="lead-pre">{\n  "call_id": "уникальный id звонка",\n  "event": "incoming | unring | answered | hangup | missed",\n  "direction": "in | out",\n  "phone": "+7 912 345-67-89",\n  "ext": "101",\n  "duration": 65,\n  "record_url": "https://…/record.mp3"\n}</pre>'
      +'<p>Звонить из программы через такую АТС нельзя — только принимать журнал и карточки.</p>';
    if(p==='test')return '<p>АТС не нужна: кнопки ниже присылают ненастоящий звонок. Так можно посмотреть журнал, всплывающую карточку и «В сделку». Кнопка «Позвонить» на компьютере тоже «звонит» понарошку.</p>';
    return '';
  }
  async function renderCard(){
    var card=document.getElementById('telCard'),box=document.getElementById('telCardBody');
    if(!card||!box)return;
    if(!window.currentKeyId||!document.body.dataset.crmRole){setTimeout(renderCard,1000);return;}
    if(!canManage()){card.style.display='none';return;}
    card.style.display='';
    if(!st)box.innerHTML='<div class="wh-empty">Загрузка…</div>';
    var res=await sb.rpc('kp_tel_get',rpcAuthParams());
    if(!ok(res)){box.innerHTML='<div class="wh-empty">'+esc(msg(res,'Не удалось загрузить настройки телефонии'))+'</div>';return;}
    st=res.data;draft=null;drawCard();
  }
  function drawCard(){
    var box=document.getElementById('telCardBody');if(!box||!st)return;
    var p=draft?draft.provider:st.provider,same=p===st.provider;
    var byName={};Object.keys(st.extMap||{}).forEach(function(e){byName[st.extMap[e]]=e;});
    var html='<div class="lead-label">Ваша АТС</div><select id="telProv" class="tel-select" data-kp-change="kpTelProv(this.value)">'
      +PROV.map(function(x){return '<option value="'+x[0]+'"'+(x[0]===p?' selected':'')+'>'+esc(x[1])+'</option>';}).join('')+'</select>';
    if(!same&&st.provider)html+='<p class="settings-note lead-warn" style="margin:6px 0 0">При сохранении ключи прежней АТС сотрутся.</p>';
    var f=FIELDS[p]||[];
    if(f.length)html+='<div class="tel-fields">'+f.map(function(x){
      var filled=same&&st.filled&&st.filled[x[0]];
      return '<label class="tel-field"><span>'+esc(x[1])+'</span><input type="'+(x[0]==='api_base'?'text':'password')+'" id="telF_'+x[0]+'" autocomplete="off" placeholder="'
        +(filled?(x[0]==='api_base'?esc(st.base):'сохранено — оставьте пустым, чтобы не менять'):'')+'"></label>';}).join('')+'</div>';
    if(p){
      var url=hookUrl(p);
      html+='<div class="lead-label" style="margin-top:14px">'+(p==='test'?'Адрес тестовой АТС':'Адрес для уведомлений о звонках')+'</div>'
        +'<div class="lead-code">'+esc(url)+'</div>'
        +'<div class="lead-btns"><button class="btn btn-ghost btn-sm" data-kp-click="kpTelCopy()">Копировать адрес</button></div>'
        +'<details class="lead-guide" style="margin-top:10px"'+(guideOpen===p?' open':'')+' data-kp-toggle="kpTelGuide(this.open)"><summary>Как подключить</summary><div class="lead-guide-body">'+guide(p,url)+'</div></details>';
      var people=st.people||[];
      html+='<div class="lead-label" style="margin-top:14px">Внутренние номера сотрудников</div>'
        +'<p class="settings-note" style="margin:0 0 8px">Чей номер — тому всплывает карточка входящего звонка. С этого же номера программа звонит клиентам по кнопке «Позвонить».</p>'
        +'<div class="tel-ext">'+people.map(function(n,i){
          return '<label class="tel-ext-row"><span>'+esc(n)+(i===0?' <span class="settings-note">(директор)</span>':'')+'</span><input type="text" inputmode="numeric" maxlength="20" data-name="'+esc(n)+'" class="tel-ext-in" value="'+esc(byName[n]||'')+'" placeholder="—"></label>';}).join('')+'</div>';
    }
    html+='<div class="lead-btns" style="margin-top:14px"><button class="btn btn-primary btn-sm" id="telSaveBtn" data-kp-click="kpTelSave()">Сохранить</button></div>';
    if(same&&p==='test')html+='<div class="lead-label" style="margin-top:14px">Проверка</div><div class="lead-btns">'
      +'<button class="btn btn-ghost btn-sm" data-kp-click="kpTelTest(\'in\')">Входящий звонок</button>'
      +'<button class="btn btn-ghost btn-sm" data-kp-click="kpTelTest(\'missed\')">Пропущенный звонок</button>'
      +'<button class="btn btn-ghost btn-sm" data-kp-click="kpCallDial(\'+7 900 000-00-00\')">Исходящий из программы</button></div>';
    if(same&&p&&p!=='test'){
      html+='<div class="tel-state">'+(st.lastEventAt?'Последнее событие от АТС: '+fmtTime(st.lastEventAt):'От АТС ещё ничего не приходило — проверьте адрес для уведомлений.')
        +(st.lastError?'<br><span class="lead-warn">'+esc(st.lastError)+'</span>':'')+'</div>';
    }
    if(same&&p)html+='<div class="lead-rotate"><button class="fin-link" data-kp-click="kpTelRotate(false)">Сменить адрес</button> <span class="settings-note">— если адрес узнали посторонние.</span><span id="telRotateConfirm"></span></div>';
    box.innerHTML=html;
  }
  function setProv(v){draft={provider:v};drawCard();}
  async function save(){
    var p=(document.getElementById('telProv')||{}).value||'';
    var creds={};(FIELDS[p]||[]).forEach(function(x){var el=document.getElementById('telF_'+x[0]);if(el&&el.value.trim())creds[x[0]]=el.value.trim();});
    var map={},dup='';
    document.querySelectorAll('.tel-ext-in').forEach(function(el){
      var e=el.value.trim();if(!e)return;
      if(!/^[0-9A-Za-z_*#.-]{1,20}$/.test(e)){dup='Номер «'+e+'» — только цифры';return;}
      if(map[e])dup='Номер '+e+' указан у двоих: '+map[e]+' и '+el.dataset.name;
      map[e]=el.dataset.name;
    });
    if(dup){toast(dup,'error');return;}
    if((p==='mango'&&(!creds.api_key&&!(p===st.provider&&st.filled.api_key)||!creds.api_salt&&!(p===st.provider&&st.filled.api_salt)))
      ||((p==='zadarma'||p==='novofon')&&(!creds.key&&!(p===st.provider&&st.filled.key)||!creds.secret&&!(p===st.provider&&st.filled.secret)))){
      toast('Заполните оба ключа из личного кабинета АТС','error');return;}
    var b=document.getElementById('telSaveBtn');if(b){b.disabled=true;b.textContent='Сохраняю…';}
    var res=await sb.rpc('kp_tel_save',Object.assign(rpcAuthParams(),{p_provider:p,p_creds:creds,p_ext_map:map,p_settings:{}}));
    if(!ok(res)){toast(msg(res,'Не удалось сохранить'),'error');if(b){b.disabled=false;b.textContent='Сохранить';}return;}
    st=res.data;draft=null;drawCard();loadStatus();
    toast(p?'Сохранено':'Телефония отключена','success');
  }
  function rotate(confirmed){
    var c=document.getElementById('telRotateConfirm');
    if(!confirmed){if(c)c.innerHTML='<div class="lead-confirm">Старый адрес перестанет работать — новый нужно будет вставить в настройки АТС. <button class="btn btn-danger btn-sm" data-kp-click="kpTelRotate(true)">Сменить</button> <button class="btn btn-ghost btn-sm" data-kp-click="document.getElementById(\'telRotateConfirm\').innerHTML=\'\'">Отмена</button></div>';return;}
    sb.rpc('kp_tel_rotate',rpcAuthParams()).then(function(res){
      if(ok(res)){renderCard();toast('Адрес заменён. Вставьте новый в настройки АТС.','success');}else toast('Не удалось','error');
    });
  }
  // «Тестовая АТС»: ненастоящий звонок на ваш внутренний номер
  // «Тестовая АТС»: ненастоящий звонок «всем сразу» — карточка у всех, у кого вписан номер; отвечаете вы
  async function test(kind){
    if(!st)return;
    var me=myName(),mine='',all=Object.keys(st.extMap||{});
    all.forEach(function(e){if(st.extMap[e]===me)mine=e;});
    if(!mine)toast('Впишите свой внутренний номер и сохраните — тогда карточка звонка всплывёт у вас','error');
    var id='test-'+Date.now(),phone='+7 9'+String(Math.floor(Math.random()*1e9)).padStart(9,'0');
    var url=hookUrl('test');
    var send=function(ev){return fetch(url,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(Object.assign({call_id:id,direction:'in',phone:phone},ev))}).catch(function(){});};
    if(all.length){for(var i=0;i<all.length;i++)await send({event:'incoming',ext:all[i]});}else await send({event:'incoming'});
    toast(kind==='missed'?'Звонит тестовый клиент всем, у кого вписан номер… через 6 секунд звонок станет пропущенным'
      :'Звонит тестовый клиент всем, у кого вписан номер… через 4 секунды ответите «вы», ещё через 8 — разговор закончится','success');
    if(kind==='missed'){setTimeout(function(){send({event:'missed'});},6000);return;}
    setTimeout(function(){send({event:'answered',ext:mine||all[0]||''});},4000);
    setTimeout(function(){send({event:'hangup',duration:8});},12000);
  }

  Object.assign(window,{renderCallsPage:render,kpTelRenderCard:renderCard,kpCallDial:dial,kpCallPlay:play,kpCallToDeal:toDeal,kpCallOpenDeal:function(id){closePop();openDeal(id);},
    kpCallPopClose:closePop,kpCallStop:function(){player=null;var b=document.getElementById('callsPlayer');if(b)b.innerHTML='';},
    kpCallsFilter:function(f){filter=f;list=[];draw();load(false);},kpCallsMore:function(){load(true);},kpCallsExport:exportCsv,
    kpCallsSearch:function(v){search=v.trim();clearTimeout(stimer);stimer=setTimeout(function(){load(false);},350);},
    kpCallsSetup:function(){if(typeof navTo==='function')navTo('settings');setTimeout(function(){var c=document.getElementById('telCard');if(c)c.scrollIntoView({behavior:'smooth',block:'start'});},300);},
    kpTelProv:setProv,kpTelSave:save,kpTelRotate:rotate,kpTelTest:test,kpTelGuide:function(o){var p=(document.getElementById('telProv')||{}).value||'';guideOpen=o?p:'';},
    kpTelCopy:function(){var p=(document.getElementById('telProv')||{}).value||'';copy(hookUrl(p),'Адрес скопирован — вставьте его в настройки АТС');}});
})();
