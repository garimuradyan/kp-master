/* ТО и гарантия (шаг 5).
 * Директор и администратор видят всех клиентов, менеджер — только свои сделки (фильтрует сервер).
 * За N дней до ТО менеджеру сделки ставится задача (сервер, один раз на дату). Клиенту ничего не отправляем.
 */
(function(){
  var data=null,filter='soon',search='',editNum=null,loading=false;

  function E(s){return typeof esc==='function'?esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function role(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return (r==='superadmin'||r==='director'||!r)?'director':r;}
  function allowed(){var r=role();return r==='director'||r==='admin'||r==='manager';}
  function d2(s){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'.'+m[2]+'.'+m[1]:'—';}
  function days(a,b){return Math.round((Date.parse(a)-Date.parse(b))/864e5);}
  function q(s){return String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'");}
  function plural(n,a,b,c){var m=n%10,h=n%100;return m===1&&h!==11?a:(m>=2&&m<=4&&(h<10||h>=20)?b:c);}

  async function load(makeTasks){
    var res=await sb.rpc('kp_service_list',Object.assign(rpcAuthParams(),{p_make_tasks:!!makeTasks}));
    if(!ok(res))return null;
    data=res.data;
    if(data.tasks_made>0){
      if(typeof loadTasksFromServer==='function')loadTasksFromServer();
      toast('Поставлено задач «Пора ТО»: '+data.tasks_made,'success');
    }
    return data;
  }

  function kind(r){
    var t=data.today,rem=(data.defaults&&data.defaults.remindDays)||14;
    if(r.unfinished)return 'unfinished';
    if(r.cfg&&r.cfg.off)return 'off';
    if(r.plannedTo)return 'planned';
    if(!r.nextTo)return 'none';
    var dd=days(r.nextTo,t);
    if(dd<0)return 'late';
    if(dd<=rem)return 'soon';
    return 'later';
  }
  function stageText(r){
    var first=r.stageKind==='route'?'Трасса заложена':'Первый этап',second=r.stageKind==='route'?'монтаж на готовую трассу':'второй этап';
    return first+' '+d2(r.stageDone)+(r.finishPlanned?', '+second+' назначен на '+d2(r.finishPlanned):', '+second+' не сделан');
  }
  function warrantyNote(r){
    var w=r.warranty||{};
    if(w.state==='manual')return 'задана вручную';
    if(w.state==='extended')return 'продлена после ТО '+d2(w.lastExt);
    if(w.state==='max')return 'максимум по договору'+(w.lastExt?' (ТО '+d2(w.lastExt)+')':'');
    if(w.state==='broken')return 'не продлена — ТО просрочено';
    return '';
  }
  function warrantyEnds(r){if(!r.warrantyUntil)return false;var dd=days(r.warrantyUntil,data.today);return dd>=0&&dd<=60;}

  async function render(){
    var root=document.getElementById('serviceRoot');if(!root)return;
    if(!allowed()){root.innerHTML='<div class="wh-empty">Раздел доступен директору, администратору и менеджерам</div>';return;}
    if(loading)return;loading=true;
    root.innerHTML='<div class="wh-empty">Загружаю…</div>';
    var d=await load(true);loading=false;
    if(!d){root.innerHTML='<div class="wh-empty">Не удалось загрузить. Проверьте интернет.</div>';return;}
    draw();
  }

  function draw(){
    var root=document.getElementById('serviceRoot');if(!root||!data)return;
    var rows=data.rows||[],isMgr=role()==='manager';
    var cnt={late:0,soon:0,planned:0,war:0,unfinished:0};
    rows.forEach(function(r){var k=kind(r);if(cnt[k]!=null)cnt[k]++;if(warrantyEnds(r))cnt.war++;});
    var list=rows.filter(function(r){
      var k=kind(r);
      if(filter==='soon'&&k!=='late'&&k!=='soon')return false;
      if(filter==='planned'&&k!=='planned')return false;
      if(filter==='warranty'&&!warrantyEnds(r))return false;
      if(filter==='unfinished'&&k!=='unfinished')return false;
      if(search){var s=(r.client+' '+r.phone+' '+r.address+' '+r.num+' '+r.manager).toLowerCase();if(s.indexOf(search)<0)return false;}
      return true;
    });
    var tabs=[['soon','Пора ТО',cnt.late+cnt.soon],['planned','Назначено',cnt.planned],['warranty','Гарантия кончается',cnt.war],['unfinished','Монтаж не завершён',cnt.unfinished],['all','Все',rows.length]];
    var df=data.defaults||{};
    var html='<div class="res-tiles">'+
      '<div class="res-tile"><div class="res-tile-l">ТО просрочено</div><div class="res-tile-v '+(cnt.late?'res-neg':'')+'">'+cnt.late+'</div></div>'+
      '<div class="res-tile"><div class="res-tile-l">ТО в ближайшие '+(df.remindDays||14)+' дн.</div><div class="res-tile-v">'+cnt.soon+'</div></div>'+
      '<div class="res-tile"><div class="res-tile-l">ТО назначено</div><div class="res-tile-v res-pos">'+cnt.planned+'</div></div>'+
      '<div class="res-tile"><div class="res-tile-l">Гарантия кончается за 60 дн.</div><div class="res-tile-v">'+cnt.war+'</div></div></div>';
    html+='<div class="contacts-toolbar io-toolbar"><div class="contacts-toolbar-actions">'+
      '<div class="wh-tabs">'+tabs.map(function(t){return '<button class="wh-tab'+(t[0]===filter?' on':'')+'" data-kp-click="srvFilter(\''+t[0]+'\')">'+t[1]+(t[2]?' · '+t[2]:'')+'</button>';}).join('')+'</div>'+
      '<div class="contacts-search-wrap"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="contacts-search-icon"><circle cx="6.5" cy="6.5" r="4.5"/><line x1="10" y1="10" x2="14" y2="14"/></svg>'+
      '<input class="contacts-search-input" id="srvSearch" type="text" placeholder="Клиент, телефон, адрес…" maxlength="60" value="'+E(search)+'" data-kp-input="srvSearch(this.value)"/></div>'+
      '<button class="btn btn-ghost btn-sm" data-kp-click="srvExport()"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1v10M4 7l4 4 4-4"/><path d="M2 13h12"/></svg> Экспорт</button>'+
      '</div></div>';
    html+='<div class="res-card"><div class="res-table-wrap"><table class="wh-tbl srv-tbl"><thead><tr><th>Клиент</th><th>КП</th><th>Установка</th><th>Последнее ТО</th><th>Следующее ТО</th><th>Гарантия до</th>'+(isMgr?'':'<th>Менеджер</th>')+'<th></th></tr></thead><tbody>'+
      (list.length?list.map(function(r){return row(r,isMgr);}).join(''):'<tr><td colspan="8" class="wh-empty">'+(rows.length?'Здесь пусто':'Пока нет сделок с монтажом. Установка считается по последнему монтажному выезду сделки.')+'</td></tr>')+
      '</tbody></table></div></div>'+
      '<div class="fin-muted fin-small">По умолчанию: ТО каждые '+(df.intervalMonths||'—')+' мес., гарантия '+(df.warrantyMonths||'—')+' мес., напоминание за '+(df.remindDays||0)+' дн. Меняется в Настройках → «ТО и гарантия». Клиенту ничего не отправляется автоматически.</div>';
    root.innerHTML=html;
    var s=document.getElementById('srvSearch');if(s&&search){s.focus();s.setSelectionRange(s.value.length,s.value.length);}
  }

  function badge(r){
    var k=kind(r),t=data.today;
    if(k==='unfinished')return '<span class="res-badge srv-soon">'+E(stageText(r))+'</span>';
    if(k==='off')return '<span class="res-badge">ТО не нужно</span>';
    if(k==='planned')return '<span class="res-badge res-badge-ok">назначено '+d2(r.plannedTo).slice(0,5)+'</span>';
    if(k==='none')return '—';
    var dd=days(r.nextTo,t);
    if(k==='late')return d2(r.nextTo)+' <span class="res-badge srv-late">просрочено '+(-dd)+' дн.</span>';
    if(k==='soon')return d2(r.nextTo)+' <span class="res-badge srv-soon">'+(dd===0?'сегодня':'через '+dd+' '+plural(dd,'день','дня','дней'))+'</span>';
    return d2(r.nextTo);
  }
  function row(r,isMgr){
    var n=r.num,wd=r.warrantyUntil?days(r.warrantyUntil,data.today):0;
    var html='<tr class="wh-row"><td><b>'+E(r.client||'—')+'</b>'+(r.phone?'<div class="fin-muted fin-small srv-ph">'+E(r.phone)+'</div>':'')+(r.address?'<div class="fin-muted fin-small">'+E(r.address)+'</div>':'')+'</td>'+
      '<td>'+E(r.num)+'</td><td>'+(r.unfinished?'<span class="fin-muted">не завершён</span>':d2(r.install))+'</td><td>'+d2(r.lastTo)+'</td><td>'+badge(r)+'</td>'+
      '<td>'+(r.warrantyUntil?d2(r.warrantyUntil):'—')+(r.warrantyUntil&&wd<0?' <span class="res-badge">истекла</span>':'')+(warrantyNote(r)?'<div class="fin-muted fin-small'+((r.warranty||{}).state==='broken'?' srv-warn':'')+'">'+E(warrantyNote(r))+'</div>':'')+'</td>'+(isMgr?'':'<td>'+E(r.manager||'—')+'</td>')+
      '<td class="srv-act">'+(r.unfinished?'':r.plannedTo?'<button class="fin-link" data-kp-click="srvOpenJob(\''+kpJs(r.plannedJob)+'\',\''+kpJs(r.plannedTo)+'\')">Открыть выезд</button>':'<button class="btn btn-primary btn-sm" data-kp-click="srvAssign(\''+kpJs(n)+'\')">Назначить ТО</button>')+
      '<button class="fin-link" data-kp-click="srvEdit(\''+kpJs(n)+'\')">Настроить</button></td></tr>';
    if(editNum===r.num)html+='<tr class="srv-edit-row"><td colspan="8">'+editForm(r)+'</td></tr>';
    return html;
  }
  function editForm(r){
    var c=r.cfg||{},df=data.defaults||{};
    return '<div class="srv-edit">'+
      '<label><span>ТО каждые, мес.</span><input class="fin-in" id="srvInt" type="number" min="0" max="120" placeholder="'+(df.intervalMonths||'')+'" value="'+(c.intervalMonths!=null?c.intervalMonths:'')+'"/></label>'+
      '<label><span>Гарантия, мес.</span><input class="fin-in" id="srvWar" type="number" min="0" max="240" placeholder="'+(df.warrantyMonths||'')+'" value="'+(c.warrantyMonths!=null?c.warrantyMonths:'')+'"/></label>'+
      '<label><span>Следующее ТО</span><input class="fin-in" id="srvNext" type="date" value="'+E(c.nextDate||'')+'"/></label>'+
      '<label><span>Дата установки</span><input class="fin-in" id="srvInst" type="date" value="'+E(c.installDate||'')+'" placeholder="'+E(r.install||'')+'"/></label>'+
      '<label class="srv-note"><span>Заметка</span><input class="fin-in" id="srvNote" maxlength="300" value="'+E(c.note||'')+'" placeholder="Например: клиент просил звонить после 18:00"/></label>'+
      '<label><span>Гарантия до (вручную)</span><input class="fin-in" id="srvWarUntil" type="date" value="'+E(c.warrantyUntil||'')+'"/></label>'+
      ((window.settings||{}).warrantyExtend?'<label class="res-check"><input type="checkbox" id="srvNoExt"'+(c.noExtend?' checked':'')+'/> Не продлевать гарантию этому клиенту</label>':'')+
      '<label class="res-check"><input type="checkbox" id="srvOff"'+(c.off?' checked':'')+'/> ТО этому клиенту не нужно</label>'+
      '<div class="fin-muted fin-small">Пустые поля — как в настройках компании. '+(r.unfinished?'Монтаж ещё не завершён: если он на самом деле закончен, укажите дату установки — от неё пойдут гарантия и ТО.':'Дата установки по умолчанию — последний завершающий монтаж: '+d2(r.install)+'.')+'</div>'+
      '<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-kp-click="srvEdit(null)">Отмена</button><button class="btn btn-primary btn-sm" data-kp-click="srvSave(\''+kpJs(r.num)+'\')">Сохранить</button></div></div>';
  }

  async function save(num){
    function v(id){var el=document.getElementById(id);return el?String(el.value).trim():'';}
    var p={off:!!(document.getElementById('srvOff')||{}).checked,note:v('srvNote')};
    if(v('srvInt')!=='')p.intervalMonths=String(Math.max(0,Math.round(+v('srvInt')||0)));
    if(v('srvWar')!=='')p.warrantyMonths=String(Math.max(0,Math.round(+v('srvWar')||0)));
    if(v('srvNext'))p.nextDate=v('srvNext');
    if(v('srvInst'))p.installDate=v('srvInst');
    if(v('srvWarUntil'))p.warrantyUntil=v('srvWarUntil');
    var ne=document.getElementById('srvNoExt');if(ne)p.noExtend=ne.checked;
    var res=await sb.rpc('kp_save_deal_service',Object.assign(rpcAuthParams(),{p_num:num,p_data:p}));
    if(!ok(res)){toast((res&&res.data&&res.data.message)||'Не удалось сохранить','error');return;}
    editNum=null;toast('Сохранено','success');
    await load(false);draw();
  }

  function assign(num){
    var r=(data.rows||[]).filter(function(x){return x.num===num;})[0];if(!r)return;
    var cat=typeof window.kpCatalogData==='function'?window.kpCatalogData():{works:[]};
    var w=(cat.works||[]).filter(function(x){return /(^|\s)ТО(\s|$)|техническ\w* обслуживан/i.test(x.name||'');})[0];
    var items=w?[{name:w.name,price:w.price||0,qty:1,unit:w.unit||'шт.'}]:[];
    var date=r.nextTo&&r.nextTo>data.today?r.nextTo:data.today;
    if(typeof navTo==='function')navTo('schedule');
    setTimeout(function(){
      if(!window.kpSchedulePrefill){toast('График не загружен','error');return;}
      kpSchedulePrefill({visitType:'maintenance',clientName:r.client,phone:r.phone,address:r.address,serviceOf:r.num,date:date,items:items,
        notes:'ТО по сделке '+r.num+(r.cfg&&r.cfg.note?'. '+r.cfg.note:'')});
      if(!items.length)toast('Добавьте работу «ТО» из прайса и выберите мастера','success');
    },150);
  }
  function openJob(id,date){
    if(typeof navTo==='function')navTo('schedule');
    setTimeout(function(){if(window.selectScheduleDate)selectScheduleDate(date);setTimeout(function(){var el=document.getElementById('sjob-'+id);if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.classList.add('sjob-hl');setTimeout(function(){el.classList.remove('sjob-hl');},2500);}},250);},100);
  }

  function exportXlsx(){
    if(!window.kpXlsx||!data){toast('Экспорт недоступен','error');return;}
    var isMgr=role()==='manager';
    var head=['Клиент','Телефон','Адрес','КП','Установка','Последнее ТО','Следующее ТО','Статус','Гарантия до'].concat(isMgr?[]:['Менеджер']).concat(['Заметка']);
    var st={unfinished:'монтаж не завершён',late:'просрочено',soon:'скоро',planned:'назначено',later:'',none:'',off:'ТО не нужно'};
    var rows=[head].concat((data.rows||[]).map(function(r){
      return [r.client||'',r.phone||'',r.address||'',r.num,d2(r.install),r.lastTo?d2(r.lastTo):'',r.plannedTo?d2(r.plannedTo):(r.nextTo?d2(r.nextTo):''),r.unfinished?stageText(r):(st[kind(r)]||''),r.warrantyUntil?d2(r.warrantyUntil)+(warrantyNote(r)?' ('+warrantyNote(r)+')':''):'']
        .concat(isMgr?[]:[r.manager||'']).concat([(r.cfg&&r.cfg.note)||'']);
    }));
    kpXlsx.writeXlsx('ТО_и_гарантия_'+data.today+'.xlsx','ТО и гарантия',rows,[24,18,32,12,12,13,13,12,12].concat(isMgr?[]:[18]).concat([30]));
  }

  // раз в день при входе — поставить задачи «Пора ТО», даже если раздел не открывали
  setTimeout(function wait(){
    if(!(window.currentKeyId&&document.body.dataset.crmRole&&window.sb)){setTimeout(wait,1500);return;}
    if(!allowed())return;
    var k='kp_to_tasks_'+window.currentKeyId,today=new Date().toISOString().slice(0,10);
    try{if(localStorage.getItem(k)===today)return;localStorage.setItem(k,today);}catch(e){}
    load(true);
  },4000);

  Object.assign(window,{renderServicePage:render,srvFilter:function(f){filter=f;editNum=null;draw();},srvSearch:function(v){search=String(v||'').trim().toLowerCase();draw();},
    srvEdit:function(n){editNum=n;draw();},srvSave:save,srvAssign:assign,srvOpenJob:openJob,srvExport:exportXlsx});
})();
