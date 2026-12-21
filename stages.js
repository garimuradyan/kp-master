/* Свои стадии сделки (пункт 29.1, migration_69, решение владельца 21.12.2026).
   Стадии компании — settings.stages [{k, n, c, p: 'f' воронка | 'w' работа | 'r' итог, off}].
   Особые: new (всегда первая), prog и done (ставят выезды), lost (с причиной) — только имя и цвет.
   Свои — ключи c1, c2, … Все разделы берут названия, цвета и порядок только отсюда (kpStages, kpSt…).
   Карточка «Стадии сделки» в «Настройках» — директор и администратор, остальные только смотрят. */
(function(){
  'use strict';

  var DEF=[{k:'new',n:'Новая',c:'#6366f1',p:'f'},{k:'sent',n:'КП отправлено',c:'#06b6d4',p:'f'},{k:'agree',n:'Согласование',c:'#f59e0b',p:'f'},
           {k:'prog',n:'В работе',c:'#fb6340',p:'w'},{k:'done',n:'Выполнено',c:'#10b981',p:'r'},{k:'lost',n:'Отказ',c:'#94a3b8',p:'r'}];
  var SYS={new:1,sent:1,agree:1,prog:1,done:1,lost:1};
  var LOCK={new:'first',prog:'auto',done:'auto',lost:'lost'};
  var COLORS=['#6366f1','#3b82f6','#06b6d4','#14b8a6','#10b981','#84cc16','#f59e0b','#fb6340','#ef4444','#ec4899','#a855f7','#94a3b8'];
  var PH={f:['Воронка','до начала работ'],w:['Работа','монтаж идёт'],r:['Итог','чем закончилось']};
  var MAX_OWN=20;

  function E(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function hex(c){return /^#[0-9a-f]{6}$/i.test(c||'')?c:'';}
  function defOf(k){for(var i=0;i<DEF.length;i++)if(DEF[i].k===k)return DEF[i];return null;}
  function okKey(k){return !!SYS[k]||/^c\d{1,4}$/.test(k);}

  // ровный список: «Новая» первая, потом воронка, работа, «Выполнено», «Отказ»; пропавшие особые — на место
  function norm(list){
    var src=Array.isArray(list)&&list.length?list:DEF,seen={},f=[],w=[],r={};
    src.forEach(function(s){
      if(!s||typeof s!=='object')return;var k=String(s.k||'');
      if(seen[k]||!okKey(k))return;seen[k]=1;
      var d=defOf(k)||{},p=k==='new'?'f':k==='prog'?'w':(k==='done'||k==='lost')?'r':(s.p==='w'?'w':'f');
      var o={k:k,n:String(s.n==null?'':s.n).trim().slice(0,30)||d.n||'Стадия',c:hex(s.c)||d.c||'#94a3b8',p:p,off:!!s.off&&!LOCK[k]};
      if(p==='r')r[k]=o;else(p==='w'?w:f).push(o);
    });
    DEF.forEach(function(d){if(seen[d.k])return;var o={k:d.k,n:d.n,c:d.c,p:d.p,off:false};if(o.p==='r')r[o.k]=o;else(o.p==='w'?w:f).push(o);});
    f.sort(function(a,b){return (a.k==='new'?0:1)-(b.k==='new'?0:1);});
    return f.concat(w,[r.done,r.lost]);
  }

  var cacheSrc,cacheList,cacheMap;
  function list(){
    var src=window.settings&&settings.stages;
    if(cacheList&&src===cacheSrc)return cacheList;
    cacheSrc=src;cacheList=norm(src);cacheMap={};
    var rk=0;cacheList.forEach(function(s){s.rank=s.p==='r'?(s.k==='done'?1000:-1):rk++;cacheMap[s.k]=s;});
    return cacheList;
  }
  function key(k){k=String(k||'new');if(k==='wait')k='agree';list();return cacheMap[k]?k:'new';}

  window.kpStages=function(all){return list().filter(function(s){return all||!s.off;});};
  window.kpSt=function(k){list();return cacheMap[key(k)];};
  window.kpStKey=key;
  window.kpStName=function(k){return kpSt(k).n;};
  window.kpStColor=function(k){return kpSt(k).c;};
  window.kpStRank=function(k){return kpSt(k).rank;};
  window.kpStWork=function(k){return kpSt(k).p==='w';};
  // место первой стадии «Работы» (клиент согласился) и стадии «КП отправлено»
  window.kpStWorkRank=function(){var x=list().filter(function(s){return s.p==='w';})[0];return x?x.rank:0;};
  window.kpStBadge=function(k,cls){var s=kpSt(k);return '<span class="deal-st kp-st'+(cls?' '+cls:'')+'" style="--st-c:'+s.c+'">'+E(s.n)+'</span>';};
  window.kpKbCols=function(){return list().map(function(s){return {id:s.k,title:s.n,color:s.c,off:s.off};});};
  window.kpKbMap=function(){var m={wait:'agree'};list().forEach(function(s){m[s.k]=s.k;});return m;};

  // общие списки для старого кода: KB_COLS, KB_STATUS_MAP, фильтр стадий в «Истории КП», кнопки в карточке сделки
  window.kpStRefresh=function(){
    window.KB_COLS=kpKbCols();window.KB_STATUS_MAP=kpKbMap();
    var sel=document.getElementById('historyStatusFilter');
    if(sel){var v=sel.value;sel.textContent='';
      var o=document.createElement('option');o.value='';o.textContent='Все стадии';sel.appendChild(o);
      kpStages().forEach(function(s){var x=document.createElement('option');x.value=s.k;x.textContent=s.n;sel.appendChild(x);});
      sel.value=[].some.call(sel.options,function(x){return x.value===v;})?v:'';}
    var row=document.getElementById('dpStRow');
    if(row)row.innerHTML=kpStages().map(function(s){
      return '<button class="dp-st-btn'+(s.k==='lost'?' dp-st-lost':'')+'" data-st="'+s.k+'" style="--st-c:'+s.c+'" data-kp-click="changeDealStatus(\''+s.k+'\')">'+E(s.n)+'</button>';}).join('');
    var d=window._dealsActiveDeal;if(d)kpStMark(d.status);
  };
  // текущая стадия сделки — выделена в ряду кнопок карточки
  window.kpStMark=function(k){k=key(k);[].forEach.call(document.querySelectorAll('#dpStRow .dp-st-btn'),function(b){b.classList.toggle('is-cur',b.dataset.st===k);});};

  /* ── карточка «Стадии сделки» в «Настройках» ── */
  var S=null,dirty=false,busy=false;
  function role(){var r=typeof getCrmRole==='function'?getCrmRole():'';r=document.body.dataset.crmRole||r;return typeof kpNormRole==='function'?kpNormRole(r):r;}
  function boss(){var r=role();return !r||r==='director'||r==='admin'||r==='superadmin';}
  function rpcP(x){return Object.assign(typeof rpcAuthParams==='function'?rpcAuthParams():{},x||{});}
  function msg(t,k){if(typeof toast==='function')toast(t,k||'success');}
  function counts(){var c={};(window.historyData||[]).forEach(function(h){if(h.spam)return;var k=key(h.status);c[k]=(c[k]||0)+1;});return c;}
  function savedKeys(){var m={};list().forEach(function(s){m[s.k]=1;});return m;}

  var I={
    eye:'<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    off:'<svg viewBox="0 0 24 24"><path d="M10.7 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5.1-1.5"/><path d="m2 2 20 20"/></svg>',
    del:'<svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
    lock:'<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    drag:'<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>'};

  function card(){
    var c=document.getElementById('stagesCard');if(c)return c;
    var page=document.getElementById('page-settings');if(!page)return null;
    c=document.createElement('div');c.className='card';c.id='stagesCard';
    var before=document.getElementById('diskCard')||document.getElementById('payMethodsCard');
    if(before&&before.parentNode===page)page.insertBefore(c,before);else page.appendChild(c);
    c.addEventListener('click',onClick);c.addEventListener('input',onInput);
    return c;
  }
  function row(s,i,ed,cnt){
    var tag=s.k==='new'?'первая':LOCK[s.k]==='auto'?'сама по выездам':s.k==='lost'?'с причиной':SYS[s.k]?'':'своя';
    var acts=(tag?'<span class="kst-tag'+(LOCK[s.k]==='auto'?' is-auto':'')+'">'+tag+'</span>':'')
      +(cnt?'<span class="kst-n">'+cnt+' '+plural(cnt,'сделка','сделки','сделок')+'</span>':'');
    if(ed){
      if(!LOCK[s.k])acts+='<button type="button" class="kst-ib" data-a="hide" data-i="'+i+'" title="'+(s.off?'Показать':'Спрятать')+'" aria-label="'+(s.off?'Показать':'Спрятать')+'">'+(s.off?I.off:I.eye)+'</button>';
      if(!SYS[s.k])acts+='<button type="button" class="kst-ib" data-a="del" data-i="'+i+'" title="Удалить" aria-label="Удалить">'+I.del+'</button>';
      if(LOCK[s.k])acts+='<span class="kst-ib is-lock" title="Особую стадию нельзя удалить">'+I.lock+'</span>';
    }
    var fixed=s.k==='new'||s.k==='done'||s.k==='lost';
    return '<div class="kst-row'+(s.off?' is-off':'')+'" data-i="'+i+'">'
      +'<span class="kst-drag'+(fixed||!ed?' is-fixed':'')+'">'+I.drag+'</span>'
      +'<button type="button" class="kst-dot" style="background:'+s.c+'" data-a="col" data-i="'+i+'" title="Цвет" aria-label="Цвет"'+(ed?'':' disabled')+'></button>'
      +'<input class="kst-nm" maxlength="30" data-i="'+i+'" value="'+E(s.n)+'" aria-label="Название стадии"'+(ed?'':' disabled')+'>'
      +'<span class="kst-acts">'+acts+'</span></div>';
  }
  function render(){
    var c=card();if(!c)return;
    if(!S)S=list().map(function(s){return {k:s.k,n:s.n,c:s.c,p:s.p,off:s.off};});
    var ed=boss(),cnt=counts(),h='<div class="card-title"><span class="icon">'+(typeof kpIco==='function'?kpIco('stages',14):'')+'</span>Стадии сделки</div>'
      +'<p class="settings-note">Порядок, названия и цвета стадий — для всей компании: в «Канбане», «Сделках», карточке сделки и «Аналитике». '
      +'Особые стадии (с замком) можно переименовать и перекрасить. «В работе» и «Выполнено» ставят выезды — сделка идёт только вперёд.'
      +(ed?'':' Менять стадии могут директор и администратор.')+'</p>';
    ['f','w','r'].forEach(function(p){
      h+='<div class="kst-ph">'+PH[p][0]+'<span>'+PH[p][1]+'</span></div><div class="kst-list" data-p="'+p+'">';
      S.forEach(function(s,i){if(s.p===p)h+=row(s,i,ed,cnt[s.k]||0);});
      h+='</div>';
      if(ed&&p!=='r')h+='<button type="button" class="fin-link kst-add" data-a="add" data-p="'+p+'">+ Добавить стадию</button>';
    });
    h+='<div class="kst-prev-t">Так стадии выглядят в карточке сделки</div><div class="kst-prev">'
      +S.filter(function(s){return !s.off;}).map(function(s){return '<span class="deal-st kp-st" style="--st-c:'+s.c+'">'+E(s.n||'—')+'</span>';}).join('')+'</div>';
    if(ed)h+='<div class="kst-foot"><button type="button" class="btn btn-ghost btn-sm" data-a="reset">Вернуть как было</button>'
      +'<button type="button" class="btn btn-primary btn-sm" data-a="save"'+(busy?' disabled':'')+'>Сохранить</button></div>';
    c.innerHTML=h;
    if(ed)sortable(c);
  }
  // перетаскивание: внутри «Воронки» и «Работы», свои стадии — и между ними; «Новая» всегда первая
  function sortable(c){
    if(!window.Sortable)return;
    c.querySelectorAll('.kst-list').forEach(function(el){
      if(el.dataset.p==='r')return;
      Sortable.create(el,{handle:'.kst-drag:not(.is-fixed)',draggable:'.kst-row',animation:150,group:{name:'kst',pull:function(to,from,item){var s=S[+item.dataset.i];return !!s&&!SYS[s.k];},put:true},
        ghostClass:'sortable-ghost',chosenClass:'sortable-chosen',
        onMove:function(ev){var t=ev.related&&S[+ev.related.dataset.i];return !(t&&t.k==='new'&&!ev.willInsertAfter);},
        onEnd:function(){
          var order=[];c.querySelectorAll('.kst-list').forEach(function(l){l.querySelectorAll('.kst-row').forEach(function(r){var s=S[+r.dataset.i];if(s){s.p=s.k==='prog'?'w':l.dataset.p==='r'?s.p:l.dataset.p;order.push(s);}});});
          S=norm(order).map(function(s){return {k:s.k,n:s.n,c:s.c,p:s.p,off:s.off};});dirty=true;render();
        }});
    });
  }
  function nextKey(){
    var m=0;function see(k){var x=/^c(\d{1,4})$/.exec(k||'');if(x)m=Math.max(m,+x[1]);}
    S.forEach(function(s){see(s.k);});list().forEach(function(s){see(s.k);});
    (window.historyData||[]).forEach(function(h){see(h.status);Object.keys(h.st_at||{}).forEach(see);});
    return m>=9999?null:'c'+(m+1);
  }
  function palette(btn,i){
    closePal();var r=btn.getBoundingClientRect(),p=document.createElement('div');p.className='kst-pal';p.id='kstPal';
    p.innerHTML=COLORS.map(function(c){return '<button type="button" style="background:'+c+'" data-c="'+c+'" aria-label="Цвет"></button>';}).join('');
    document.body.appendChild(p);
    var w=p.offsetWidth||176;p.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px';p.style.top=(r.bottom+6)+'px';
    p.addEventListener('click',function(e){var b=e.target.closest('[data-c]');if(!b)return;S[i].c=b.dataset.c;dirty=true;closePal();render();});
    setTimeout(function(){document.addEventListener('click',outPal);window.addEventListener('scroll',closePal,{passive:true});},0);
  }
  function outPal(e){var p=document.getElementById('kstPal');if(p&&!p.contains(e.target))closePal();}
  function closePal(){var p=document.getElementById('kstPal');if(p)p.remove();document.removeEventListener('click',outPal);window.removeEventListener('scroll',closePal);}

  function onInput(e){
    var t=e.target;if(!t.classList.contains('kst-nm'))return;
    var s=S[+t.dataset.i];if(!s)return;s.n=t.value;dirty=true;
    var prev=document.querySelectorAll('#stagesCard .kst-prev .kp-st'),vis=S.filter(function(x){return !x.off;}),j=vis.indexOf(s);
    if(j>=0&&prev[j])prev[j].textContent=t.value||'—';
  }
  function onClick(e){
    var b=e.target.closest('[data-a]');if(!b||!boss())return;
    var a=b.dataset.a,i=+b.dataset.i,s=S&&S[i];
    if(a==='col'&&s){e.stopPropagation();palette(b,i);return;}
    if(a==='hide'&&s){s.off=!s.off;dirty=true;render();
      if(s.off&&counts()[s.k])msg('В стадии «'+s.n+'» есть сделки — в «Канбане» она видна, пока они там');return;}
    if(a==='add'){
      if(S.filter(function(x){return !SYS[x.k];}).length>=MAX_OWN){msg('Своих стадий может быть не больше '+MAX_OWN,'error');return;}
      var k=nextKey();if(!k)return;var p=b.dataset.p,last=-1;S.forEach(function(x,j){if(x.p===p)last=j;});
      var used={};S.forEach(function(x){used[x.c]=1;});var col=COLORS.filter(function(c){return !used[c];})[0]||COLORS[S.length%COLORS.length];
      S.splice(last+1,0,{k:k,n:'Новая стадия',c:col,p:p,off:false});dirty=true;render();
      var inp=document.querySelector('#stagesCard .kst-nm[data-i="'+(last+1)+'"]');if(inp){inp.focus();inp.select();}
      return;}
    if(a==='del'&&s){delStage(i);return;}
    if(a==='reset'){S=null;dirty=false;render();return;}
    if(a==='save'){save();}
  }
  function clean(){
    var bad=S.filter(function(s){return !String(s.n||'').trim();})[0];
    if(bad){msg('Впишите название стадии','error');return null;}
    var seen={},dup=null;S.forEach(function(s){var n=String(s.n).trim().toLowerCase();if(seen[n])dup=s.n;seen[n]=1;});
    if(dup){msg('Две стадии называются «'+String(dup).trim()+'» — переименуйте одну','error');return null;}
    return norm(S).map(function(s){return {k:s.k,n:s.n,c:s.c,p:s.p,off:s.off};});
  }
  async function save(){
    var next=clean();if(!next||busy)return false;
    if(typeof saveSettings!=='function'||!window.settings)return false;
    busy=true;render();
    var prev=settings.stages;settings.stages=next;
    var ok=await saveSettings(false);
    busy=false;
    if(ok===false){settings.stages=prev;render();return false;}
    S=null;dirty=false;kpStRefresh();render();redraw();
    msg('Стадии сохранены ✓');return true;
  }
  function redraw(){
    var act=document.querySelector('.page.active');var id=act&&act.id;
    if(id==='page-kanban'&&typeof renderKanbanPage==='function')renderKanbanPage();
  }

  // удалить свою стадию: сделки в ней — сначала перенести (база считает все сделки компании)
  async function delStage(i){
    var s=S[i];if(!s||SYS[s.k])return;
    if(!savedKeys()[s.k]){S.splice(i,1);render();return;}
    var r=await sb.rpc('kp_stage_move',rpcP({p_from:s.k}));
    var d=r&&r.data;if(r.error||!d||d.ok===false){msg((d&&d.message)||'Нет связи. Попробуйте ещё раз.','error');return;}
    if(!d.count){S.splice(i,1);dirty=true;render();msg('Стадия убрана. Нажмите «Сохранить».');return;}
    moveDialog(s,d.count);
  }
  function plural(n,a,b,c){var m=n%10,h=n%100;return m===1&&h!==11?a:m>=2&&m<=4&&(h<10||h>=20)?b:c;}
  function moveDialog(s,n){
    var old=document.getElementById('kstDlg');if(old)old.remove();
    var opts=S.filter(function(x){return x.k!==s.k&&x.k!=='lost'&&!x.off;});
    var near=null;S.some(function(x){if(x===s)return true;if(x.k!=='lost'&&!x.off)near=x.k;return false;});   // по умолчанию — стадия перед удаляемой
    var w=document.createElement('div');w.className='kst-dlg-ov';w.id='kstDlg';
    w.innerHTML='<div class="kst-dlg" role="dialog" aria-modal="true" aria-labelledby="kstDlgT">'
      +'<div class="kst-dlg-t" id="kstDlgT">Удалить стадию «'+E(s.n)+'»?</div>'
      +'<p>В ней '+n+' '+plural(n,'сделка','сделки','сделок')+'. '+(n===1?'Куда её перенести?':'Куда их перенести?')+'</p>'
      +'<label class="kst-dlg-l"><span>Перенести в стадию</span><select id="kstDlgTo">'+opts.map(function(x){return '<option value="'+x.k+'"'+(x.k===near?' selected':'')+'>'+E(x.n)+'</option>';}).join('')+'</select></label>'
      +'<div class="kst-foot"><button type="button" class="btn btn-ghost btn-sm" data-d="no">Отмена</button><button type="button" class="btn btn-danger btn-sm" data-d="go">Перенести и удалить</button></div></div>';
    document.body.appendChild(w);
    function close(){w.remove();document.removeEventListener('keydown',esc);}
    function esc(e){if(e.key==='Escape')close();}
    document.addEventListener('keydown',esc);
    w.addEventListener('click',async function(e){
      if(e.target===w||e.target.closest('[data-d="no"]')){close();return;}
      var go=e.target.closest('[data-d="go"]');if(!go)return;
      var to=document.getElementById('kstDlgTo').value;go.disabled=true;
      var r=await sb.rpc('kp_stage_move',rpcP({p_from:s.k,p_to:to}));
      var d=r&&r.data;
      if(r.error||!d||d.ok===false){go.disabled=false;msg((d&&d.message)||'Не удалось перенести сделки','error');return;}
      var now=new Date().toISOString();
      (window.historyData||[]).forEach(function(h){if(h.status===s.k){h.status=to;h.st_at=h.st_at||{};h.st_at[to]=now;}});
      close();
      var j=S.indexOf(s);if(j>=0)S.splice(j,1);
      if(await save())msg('Сделки перенесены в «'+(opts.filter(function(x){return x.k===to;})[0]||{}).n+'», стадия удалена');
    });
  }

  // настройки загрузились или сохранены — пересобрать списки и карточку
  function hook(){
    var oA=window.applySettings;
    var oP=window.showPage;   // счётчики сделок в стадиях — по уже загруженным сделкам
    if(typeof oP==='function'&&!oP._kpSt){window.showPage=function(p){var r=oP.apply(this,arguments);if(p==='settings')render();return r;};window.showPage._kpSt=1;}
    if(typeof oA==='function'&&!oA._kpSt){window.applySettings=function(){var r=oA.apply(this,arguments);if(!dirty)S=null;kpStRefresh();render();return r;};window.applySettings._kpSt=1;}
  }
  document.addEventListener('DOMContentLoaded',function(){hook();kpStRefresh();});
})();
