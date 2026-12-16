/* Инвентаризация склада: пересчёт всех позиций, разница по учёту, проведение одной операцией и журнал */
(function(){
  'use strict';

  var facts={};          // id позиции -> фактический остаток (число) ; нет ключа = не пересчитывали
  var invCat='all', invSearch='', invView='count', confirming=false, busy=false, logCache=null, openLog=null;

  function items(){return window._whItems||[];}
  function E(s){return typeof esc==='function'?esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function money(n){return Math.round(n||0).toLocaleString('ru-RU')+' ₽';}
  function draftKey(){return 'kp_inv_draft_'+(window.currentKeyId||'');}
  function saveDraft(){try{localStorage.setItem(draftKey(),JSON.stringify(facts));}catch(e){}}
  function loadDraft(){try{var d=JSON.parse(localStorage.getItem(draftKey())||'{}');return d&&typeof d==='object'?d:{};}catch(e){return {};}}
  function clearDraft(){try{localStorage.removeItem(draftKey());}catch(e){}}
  function canEdit(){return typeof kpCanEditWarehouse==='function'?kpCanEditWarehouse():true;}

  function ensureIds(){
    var seen={};
    items().forEach(function(w,i){
      if(w.id==null||seen[w.id])w.id=Date.now()+i+Math.floor(Math.random()*1000);
      seen[w.id]=1;
    });
  }
  function cats(){
    var s={};items().forEach(function(w){if(w.cat)s[w.cat]=1;});
    return Object.keys(s).sort();
  }
  function visible(){
    var q=invSearch.toLowerCase();
    return items().filter(function(w){
      return (invCat==='all'||w.cat===invCat)&&(!q||String(w.n||'').toLowerCase().indexOf(q)>-1);
    }).sort(function(a,b){return String(a.cat).localeCompare(String(b.cat),'ru')||String(a.n).localeCompare(String(b.n),'ru');});
  }
  function hasFact(w){return Object.prototype.hasOwnProperty.call(facts,w.id);}

  function summary(){
    var r={total:items().length,counted:0,matched:0,changes:[],shQty:0,shSum:0,plQty:0,plSum:0};
    items().forEach(function(w){
      if(!hasFact(w))return;
      r.counted++;
      var was=Number(w.q)||0,fact=facts[w.id],diff=fact-was,price=Number(w.price)||0;
      if(diff===0){r.matched++;return;}
      r.changes.push({n:w.n,cat:w.cat,was:was,fact:fact,diff:diff,price:price});
      if(diff<0){r.shQty+=-diff;r.shSum+=-diff*price;}else{r.plQty+=diff;r.plSum+=diff*price;}
    });
    return r;
  }

  /* ── разметка ── */
  function shell(){
    var ov=document.getElementById('whInvModal');
    if(ov)return ov;
    ov=document.createElement('div');
    ov.className='wh-op-overlay wh-inv-overlay';ov.id='whInvModal';ov.style.display='none';
    ov.addEventListener('click',function(e){if(e.target===ov)closeWhInv();});
    ov.innerHTML=
      '<div class="wh-op-box wh-inv-box" role="dialog" aria-labelledby="whInvTitle">'+
        '<div class="wh-op-header">'+
          '<div><div class="wh-op-title" id="whInvTitle">Инвентаризация</div>'+
          '<div class="wh-op-sub">Пересчитайте товар и впишите фактический остаток. Пустое поле — позиция не пересчитывалась и не изменится.</div></div>'+
          '<button class="emp-modal-close" data-kp-click="closeWhInv()" aria-label="Закрыть"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><line x1="2" y1="2" x2="14" y2="14"/><line x1="14" y1="2" x2="2" y2="14"/></svg></button>'+
        '</div>'+
        '<div class="wh-inv-tabs"><button class="wh-tab on" data-v="count" data-kp-click="whInvView(\'count\')">Пересчёт</button><button class="wh-tab" data-v="log" data-kp-click="whInvView(\'log\')">Журнал</button></div>'+
        '<div id="whInvBody"></div>'+
        '<input type="file" id="whInvFile" accept=".xlsx,.xls,.csv" style="display:none" data-kp-change="whInvImport(event)"/>'+
      '</div>';
    document.body.appendChild(ov);
    return ov;
  }

  function render(){
    var body=document.getElementById('whInvBody');if(!body)return;
    document.querySelectorAll('#whInvModal .wh-inv-tabs .wh-tab').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-v')===invView);});
    if(invView==='log'){renderLog(body);return;}
    if(!items().length){body.innerHTML='<div class="wh-empty wh-inv-empty">Склад пуст — пересчитывать нечего. Сначала добавьте товар через «Приход» или «Импорт».</div>';return;}
    var cs=cats();
    body.innerHTML=
      '<div class="wh-inv-controls">'+
        '<select class="emp-input wh-inv-cat" data-kp-change="whInvSetCat(this.value)"><option value="all">Все категории</option>'+
          cs.map(function(c){return '<option'+(c===invCat?' selected':'')+' value="'+E(c)+'">'+E(c)+'</option>';}).join('')+'</select>'+
        '<input class="emp-input wh-inv-search" placeholder="Поиск..." value="'+E(invSearch)+'" data-kp-input="whInvSetSearch(this.value)" maxlength="60"/>'+
        '<div class="wh-inv-ctl-btns">'+
          '<button class="btn btn-ghost btn-sm" data-kp-click="whInvSheet()" title="Скачать лист пересчёта Excel, чтобы заполнить на складе">Лист пересчёта</button>'+
          '<button class="btn btn-ghost btn-sm" data-kp-click="document.getElementById(\'whInvFile\').value=\'\';document.getElementById(\'whInvFile\').click()" title="Загрузить заполненный лист пересчёта">Загрузить лист</button>'+
          '<button class="btn btn-ghost btn-sm" data-kp-click="whInvFillMatched()" title="Для непересчитанных позиций в списке поставить факт = по учёту">Остальное сошлось</button>'+
        '</div>'+
      '</div>'+
      '<div class="wh-inv-table-wrap"><table class="wh-tbl wh-inv-tbl"><thead><tr>'+
        '<th>Наименование</th><th>Категория</th><th class="ta-r">По учёту</th><th class="ta-r">Факт</th><th class="ta-r">Разница</th><th class="ta-r">Сумма</th>'+
      '</tr></thead><tbody id="whInvRows"></tbody></table></div>'+
      '<div class="wh-inv-foot" id="whInvFoot"></div>';
    renderRows();renderFoot();
  }

  function rowHtml(w){
    var f=hasFact(w),diff=f?facts[w.id]-(Number(w.q)||0):0;
    var cls=!f?'':diff<0?'wh-inv-minus':diff>0?'wh-inv-plus':'wh-inv-ok';
    return '<tr class="wh-row '+cls+'" data-id="'+E(w.id)+'">'+
      '<td class="wh-inv-name">'+E(w.n)+'</td>'+
      '<td><span class="wh-cat-badge">'+E(w.cat||'')+'</span></td>'+
      '<td class="ta-r wh-inv-num">'+(Number(w.q)||0)+'</td>'+
      '<td class="ta-r"><input class="wh-inv-input" type="number" inputmode="numeric" min="0" step="1" placeholder="—" value="'+(f?facts[w.id]:'')+'" data-kp-input="whInvFact(\''+kpJs(w.id)+'\',this.value)" aria-label="Факт: '+E(w.n)+'"/></td>'+
      '<td class="ta-r wh-inv-num wh-inv-diff">'+(!f?'':diff===0?'✓':(diff>0?'+':'−')+Math.abs(diff))+'</td>'+
      '<td class="ta-r wh-inv-num wh-inv-sum">'+(!f||diff===0?'':(diff>0?'+':'−')+money(Math.abs(diff)*(Number(w.price)||0)))+'</td>'+
    '</tr>';
  }
  function renderRows(){
    var tb=document.getElementById('whInvRows');if(!tb)return;
    var v=visible();
    tb.innerHTML=v.length?v.map(rowHtml).join(''):'<tr><td colspan="6" class="wh-empty">Ничего не найдено</td></tr>';
  }
  function renderFoot(){
    var el=document.getElementById('whInvFoot');if(!el)return;
    var s=summary();
    var stats='<div class="wh-inv-stats">'+
      '<span>Пересчитано <b>'+s.counted+'</b> из '+s.total+'</span>'+
      '<span>Сошлось <b>'+s.matched+'</b></span>'+
      '<span class="wh-inv-minus-t">Недостача <b>'+s.shQty+' шт · '+money(s.shSum)+'</b></span>'+
      '<span class="wh-inv-plus-t">Излишек <b>'+s.plQty+' шт · '+money(s.plSum)+'</b></span>'+
    '</div>';
    var acts;
    if(confirming){
      acts='<div class="wh-inv-confirm"><div>'+
        (s.changes.length?'Остатки изменятся у <b>'+s.changes.length+'</b> '+plural(s.changes.length,'позиции','позиций','позиций')+'. Провести инвентаризацию?':'Расхождений нет — остатки не изменятся, в журнал запишется, что всё сошлось. Провести?')+'</div>'+
        '<div class="wh-inv-actions"><button class="btn btn-ghost" data-kp-click="whInvConfirm(false)">Назад</button>'+
        '<button class="btn btn-primary" id="whInvApplyBtn" data-kp-click="whInvApply()"'+(busy?' disabled':'')+'>'+(busy?'Сохраняю…':'Да, провести')+'</button></div></div>';
    }else{
      acts='<div class="wh-inv-actions">'+
        (s.counted?'<button class="btn btn-ghost" data-kp-click="whInvReset()">Очистить</button>':'')+
        '<button class="btn btn-ghost" data-kp-click="closeWhInv()">Закрыть</button>'+
        '<button class="btn btn-primary" data-kp-click="whInvConfirm(true)"'+(s.counted?'':' disabled title="Впишите факт хотя бы по одной позиции"')+'>Провести</button></div>';
    }
    el.innerHTML=stats+acts;
  }
  function plural(n,a,b,c){var m=n%10,h=n%100;return m===1&&h!==11?a:(m>=2&&m<=4&&(h<10||h>=20)?b:c);}

  /* ── журнал ── */
  async function loadLog(){
    if(!window.sb||!window.currentKeyId)return [];
    var res=await sb.rpc('kp_load_warehouse_log',rpcAuthParams());
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res)))return null;
    var l=res.data&&res.data.log;if(typeof l==='string'){try{l=JSON.parse(l);}catch(e){l=[];}}
    return Array.isArray(l)?l:[];
  }
  function fmtDate(s){var d=new Date(s);return isNaN(d)?'':d.toLocaleDateString('ru-RU')+' '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});}
  async function renderLog(body){
    if(logCache===null){
      body.innerHTML='<div class="wh-empty">Загружаю журнал…</div>';
      var l=await loadLog();
      if(l===null){body.innerHTML='<div class="wh-empty">Не удалось загрузить журнал. Проверьте интернет.</div>';return;}
      logCache=l;
      if(invView!=='log')return;
    }
    if(!logCache.length){body.innerHTML='<div class="wh-empty wh-inv-empty">Инвентаризаций ещё не было.</div>';return;}
    body.innerHTML='<div class="wh-inv-log">'+logCache.map(function(r){
      var d=r.data||{},ch=d.changes||[],open=openLog===r.id;
      return '<div class="wh-inv-log-item'+(open?' open':'')+'">'+
        '<button class="wh-inv-log-head" data-kp-click="whInvToggleLog('+Number(r.id)+')">'+
          '<span class="wh-inv-log-date">'+fmtDate(r.created_at)+'</span>'+
          '<span class="wh-inv-log-who">'+E(r.author)+'</span>'+
          '<span>пересчитано '+(d.counted||0)+(d.category&&d.category!=='all'?' · '+E(d.category):'')+'</span>'+
          '<span class="wh-inv-minus-t">−'+money(d.shortageSum)+'</span>'+
          '<span class="wh-inv-plus-t">+'+money(d.surplusSum)+'</span>'+
        '</button>'+
        (open?'<div class="wh-inv-log-body">'+(ch.length?'<table class="wh-tbl"><thead><tr><th>Наименование</th><th class="ta-r">Было</th><th class="ta-r">Стало</th><th class="ta-r">Разница</th><th class="ta-r">Сумма</th></tr></thead><tbody>'+
          ch.map(function(c){return '<tr><td>'+E(c.n)+'</td><td class="ta-r">'+c.was+'</td><td class="ta-r">'+c.fact+'</td><td class="ta-r '+(c.diff<0?'wh-inv-minus-t':'wh-inv-plus-t')+'">'+(c.diff>0?'+':'−')+Math.abs(c.diff)+'</td><td class="ta-r">'+(c.diff>0?'+':'−')+money(Math.abs(c.diff)*(c.price||0))+'</td></tr>';}).join('')+
          '</tbody></table>':'<div class="wh-inv-log-ok">Всё сошлось, остатки не менялись.</div>')+'</div>':'')+
      '</div>';
    }).join('')+'</div>';
  }

  /* ── действия ── */
  function openWhInv(){
    if(!window._whItems){toast('Склад ещё загружается, попробуйте через пару секунд','error');if(typeof loadWarehouseFromServer==='function')loadWarehouseFromServer();return;}
    if(!canEdit()){toast('Нет прав на инвентаризацию','error');return;}
    ensureIds();
    facts=loadDraft();
    // убрать черновик для позиций, которых больше нет
    var ids={};items().forEach(function(w){ids[w.id]=1;});
    Object.keys(facts).forEach(function(k){if(!ids[k]||typeof facts[k]!=='number')delete facts[k];});
    invCat='all';invSearch='';invView='count';confirming=false;busy=false;logCache=null;openLog=null;
    shell().style.display='flex';
    render();
  }
  function closeWhInv(){var ov=document.getElementById('whInvModal');if(ov)ov.style.display='none';}
  function whInvView(v){invView=v;confirming=false;if(v==='log')logCache=null;render();}
  function whInvSetCat(v){invCat=v;renderRows();}
  function whInvSetSearch(v){invSearch=v;renderRows();}
  function whInvFact(id,val){
    var w=items().filter(function(x){return String(x.id)===String(id);})[0];if(!w)return;
    var t=String(val).trim();
    if(t===''){delete facts[w.id];}
    else{var n=Math.floor(Number(t));if(!isFinite(n)||n<0)return;facts[w.id]=n;}
    saveDraft();confirming=false;
    // обновить только строку и итог, чтобы не терять фокус
    var tr=document.querySelector('#whInvRows tr[data-id="'+CSS.escape(String(w.id))+'"]');
    if(tr){
      var f=hasFact(w),diff=f?facts[w.id]-(Number(w.q)||0):0;
      tr.className='wh-row '+(!f?'':diff<0?'wh-inv-minus':diff>0?'wh-inv-plus':'wh-inv-ok');
      tr.querySelector('.wh-inv-diff').textContent=!f?'':diff===0?'✓':(diff>0?'+':'−')+Math.abs(diff);
      tr.querySelector('.wh-inv-sum').textContent=!f||diff===0?'':(diff>0?'+':'−')+money(Math.abs(diff)*(Number(w.price)||0));
    }
    renderFoot();
  }
  function whInvFillMatched(){
    var n=0;visible().forEach(function(w){if(!hasFact(w)){facts[w.id]=Number(w.q)||0;n++;}});
    saveDraft();renderRows();renderFoot();
    toast(n?'Отмечено «сошлось»: '+n:'Все позиции в списке уже пересчитаны','success');
  }
  function whInvReset(){facts={};clearDraft();confirming=false;renderRows();renderFoot();}
  function whInvConfirm(on){confirming=!!on;renderFoot();}

  async function whInvApply(){
    if(busy)return;
    if(!canEdit()){toast('Нет прав на инвентаризацию','error');return;}
    var s=summary();if(!s.counted)return;
    busy=true;renderFoot();
    var before=JSON.parse(JSON.stringify(items()));
    items().forEach(function(w){
      if(!hasFact(w))return;
      var fact=facts[w.id];
      if(fact!==(Number(w.q)||0)){w.q=fact;w.mv='Инв.';w.max=Math.max(Number(w.max)||0,fact);}
      w.st=w.q===0?'out':w.q<=Math.ceil((w.max||0)*0.2)?'low':'ok';
    });
    var log={date:new Date().toISOString(),category:invCat,counted:s.counted,matched:s.matched,total:s.total,
      shortageQty:s.shQty,shortageSum:Math.round(s.shSum),surplusQty:s.plQty,surplusSum:Math.round(s.plSum),changes:s.changes};
    var ok=false;
    try{
      // p_base — склад, с которого начинали: база поменяет только пересчитанное, чужие приходы за это время сохранятся
      var res=await sb.rpc('kp_warehouse_inventory',Object.assign(rpcAuthParams(),{p_items:items(),p_log:log,p_base:window._whBase||before}));
      ok=!res.error&&!(typeof rpcFailed==='function'&&rpcFailed(res));
      if(ok&&res.data&&Array.isArray(res.data.items)){
        window._whItems.length=0;res.data.items.forEach(function(w){window._whItems.push(w);});
        window._whBase=JSON.parse(JSON.stringify(res.data.items));
      }
    }catch(e){ok=false;}
    busy=false;
    if(!ok){
      window._whItems.length=0;before.forEach(function(w){window._whItems.push(w);});
      confirming=false;renderFoot();
      toast('Инвентаризация не сохранена — проверьте интернет и попробуйте ещё раз. Введённые цифры сохранены.','error');
      return;
    }
    facts={};clearDraft();confirming=false;
    if(typeof renderWarehousePage==='function')renderWarehousePage();
    toast(s.changes.length?'Инвентаризация проведена: исправлено позиций '+s.changes.length:'Инвентаризация проведена: всё сошлось','success');
    invView='log';logCache=null;render();
  }

  /* ── лист пересчёта (Excel) ── */
  var SHEET_COLS=[
    {k:'n',label:'Наименование',req:true,aliases:['название','товар','модель']},
    {k:'cat',label:'Категория',aliases:['группа']},
    {k:'q',label:'По учёту',aliases:['учет','остаток','количество']},
    {k:'fact',label:'Факт',req:true,aliases:['фактически','фактический остаток','пересчет']}
  ];
  function whInvSheet(){
    var X=window.kpXlsx;if(!X){toast('Excel ещё загружается, попробуйте ещё раз','error');return;}
    var v=visible();
    var rows=[SHEET_COLS.map(function(c){return c.label;})].concat(v.map(function(w){return [w.n,w.cat||'',Number(w.q)||0,hasFact(w)?facts[w.id]:''];}));
    var d=new Date(),ds=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    X.writeXlsx('Инвентаризация_'+ds+'.xlsx','Пересчёт',rows,[46,16,12,12],
      ['Лист пересчёта','','1. Пересчитайте товар и впишите количество в колонку «Факт».',
       '2. Если позицию не пересчитывали — оставьте «Факт» пустым, её остаток не изменится.',
       '3. Не меняйте наименования — по ним строки сопоставляются со складом.',
       '4. Загрузите файл кнопкой «Загрузить лист» в окне инвентаризации, проверьте разницу и нажмите «Провести».']);
  }
  async function whInvImport(ev){
    var file=ev&&ev.target&&ev.target.files&&ev.target.files[0];if(!file)return;
    var X=window.kpXlsx;if(!X)return;
    var rows;
    try{rows=await X.readSheet(file);}catch(e){toast('Не удалось прочитать файл. Сохраните его как .xlsx.','error');return;}
    var hm=X.mapHeader(rows,SHEET_COLS);
    if(!hm){toast('Нужны колонки «Наименование» и «Факт». Скачайте лист пересчёта и заполните его.','error');return;}
    var byName={};items().forEach(function(w){byName[String(w.n||'').trim().toLowerCase()]=w;});
    var got=0,unknown=[],bad=[];
    for(var r=hm.row+1;r<rows.length;r++){
      var row=rows[r]||[];
      var name=String(row[hm.map.n]==null?'':row[hm.map.n]).trim();
      var raw=row[hm.map.fact];
      if(!name||raw===''||raw==null)continue;
      var p=X.parseNum(raw);
      if(!p.ok){bad.push(r+1);continue;}
      var w=byName[name.toLowerCase()];
      if(!w){unknown.push(name);continue;}
      facts[w.id]=Math.floor(p.v);got++;
    }
    saveDraft();confirming=false;invView='count';render();
    var msg='Из листа взято позиций: '+got;
    if(unknown.length)msg+='. Нет на складе: '+unknown.slice(0,3).join(', ')+(unknown.length>3?' и ещё '+(unknown.length-3):'');
    if(bad.length)msg+='. Ошибка в числе, строки: '+bad.slice(0,5).join(', ');
    toast(msg,got&&!unknown.length&&!bad.length?'success':(got?'success':'error'));
  }
  function whInvToggleLog(id){openLog=openLog===id?null:id;render();}

  Object.assign(window,{openWhInv:openWhInv,closeWhInv:closeWhInv,whInvView:whInvView,whInvSetCat:whInvSetCat,
    whInvSetSearch:whInvSetSearch,whInvFact:whInvFact,whInvFillMatched:whInvFillMatched,whInvReset:whInvReset,
    whInvConfirm:whInvConfirm,whInvApply:whInvApply,whInvSheet:whInvSheet,whInvImport:whInvImport,whInvToggleLog:whInvToggleLog});
})();
