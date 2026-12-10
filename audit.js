/* Шаг 9. Журнал действий.
   • Настройки → «Журнал действий» (директор, администратор): кто что сделал за месяц, фильтр по сотруднику и периоду,
     удалённую сделку можно восстановить (корзина хранит её месяц).
   • Сделка → «История»: действия по этой сделке (видят все, кто работает со сделками).
   Пишет сама база (триггеры migration_25), хранится всегда; здесь только показ. Подробностей КП журнал не хранит — только действия. */
(function(){
  'use strict';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function msg(res,def){return(res&&res.data&&res.data.message)||def;}
  function role(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return(r==='superadmin'||r==='director'||!r)?'director':r;}
  function isBoss(){var r=role();return r==='director'||r==='admin';}
  function canDeals(){var r=role();return isBoss()||r==='manager'||r==='accountant';}
  function toastMsg(t,k){if(typeof toast==='function')toast(t,k||'success');}
  function when(s){
    var d=new Date(s);if(isNaN(d))return '';
    var now=new Date(),y=new Date(now);y.setDate(y.getDate()-1);
    var hm=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
    if(d.toDateString()===now.toDateString())return 'сегодня '+hm;
    if(d.toDateString()===y.toDateString())return 'вчера '+hm;
    return String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+' '+hm;
  }
  var ICON={created:'＋',edited:kpIco('pen'),stage:'→',assigned:'⇄',deleted:'✕',restored:'↺',payment:'₽',fin_closed:'✓',fin_open:'↺',
            emp_add:'＋',emp_del:'✕',emp_role:'⇄',emp_code:kpIco('key'),emp_money:'₽',settings:kpIco('gear')};
  function row(i,withRestore){
    var cls=i.action==='deleted'?' au-del':i.action==='restored'?' au-ok':'';
    return '<div class="au-row'+cls+'"><span class="au-ico" aria-hidden="true">'+(ICON[i.action]||'•')+'</span>'+
      '<span class="au-txt"><b>'+esc(i.actor)+'</b> '+esc(i.title)+
      (withRestore&&i.inTrash?' <button class="btn btn-ghost btn-sm au-rest" onclick="kpAuditRestore('+(+i.quoteId)+',this)">Восстановить</button>':'')+
      '</span><span class="au-at">'+when(i.at)+'</span></div>';
  }

  /* ── Настройки → журнал ── */
  var flt={actor:'',days:7};
  async function renderCard(){
    var card=document.getElementById('auditCard'),body=document.getElementById('auditCardBody');
    if(!card||!body)return;
    if(!isBoss()){card.style.display='none';return;}
    card.style.display='';
    body.innerHTML='<div class="wh-empty">Загрузка…</div>';
    var res=await sb.rpc('kp_audit_list',Object.assign(rpcAuthParams(),{p_quote_id:null,p_actor:flt.actor,p_days:flt.days}));
    if(!ok(res)){body.innerHTML='<div class="wh-empty">'+esc(msg(res,'Не удалось загрузить журнал'))+'</div>';return;}
    var d=res.data,actors=(d.actors||[]).slice().sort();
    if(flt.actor&&actors.indexOf(flt.actor)<0)actors.unshift(flt.actor);
    var h='<div class="au-flt"><select onchange="kpAuditFilter(\'actor\',this.value)" aria-label="Сотрудник"><option value="">Все сотрудники</option>'+
      actors.map(function(a){return '<option'+(a===flt.actor?' selected':'')+'>'+esc(a)+'</option>';}).join('')+'</select>'+
      '<select onchange="kpAuditFilter(\'days\',this.value)" aria-label="Период">'+[[1,'Сегодня и вчера'],[7,'7 дней'],[31,'Месяц'],[365,'Год'],[0,'Всё время']].map(function(p){
        return '<option value="'+p[0]+'"'+(p[0]===flt.days?' selected':'')+'>'+p[1]+'</option>';}).join('')+'</select></div>';
    h+=(d.items||[]).length?'<div class="au-list">'+d.items.map(function(i){return row(i,true);}).join('')+'</div>'
      :'<div class="wh-empty">За этот период действий нет</div>';
    h+='<div class="fin-muted fin-small au-note">Журнал хранится всегда (показываются последние 500 записей за период). Удалённую сделку можно восстановить в течение месяца.</div>';
    body.innerHTML=h;
  }
  function filter(k,v){flt[k]=k==='days'?(isNaN(+v)?7:+v):v;renderCard();}
  async function restore(id,btn){
    if(!isBoss()||!id)return;
    if(btn){btn.disabled=true;btn.textContent='Восстанавливаю…';}
    var res=await sb.rpc('kp_trash_restore',Object.assign(rpcAuthParams(),{p_quote_id:id}));
    if(!ok(res)){toastMsg(msg(res,'Не удалось восстановить'),'error');if(btn){btn.disabled=false;btn.textContent='Восстановить';}return;}
    toastMsg('Сделка восстановлена');
    if(typeof loadUserData==='function'){try{await loadUserData();}catch(e){}}
    renderCard();
  }

  /* ── Сделка → «История» ── */
  var shown=null;
  function dealBlock(id){
    var body=document.getElementById('dpBody');
    var old=document.getElementById('dpAudit');if(old)old.remove();
    if(!body||!canDeals()||shown!==id)return;
    body.insertAdjacentHTML('beforeend','<div class="dp-fact au-deal" id="dpAudit"><button class="au-toggle" onclick="kpAuditDeal('+(+id)+')" aria-expanded="false">История сделки <span aria-hidden="true">›</span></button><div id="dpAuditList"></div></div>');
  }
  async function dealLoad(id){
    var box=document.getElementById('dpAuditList'),btn=document.querySelector('#dpAudit .au-toggle');
    if(!box)return;
    if(box.dataset.open==='1'){box.innerHTML='';box.dataset.open='';if(btn)btn.setAttribute('aria-expanded','false');return;}
    box.dataset.open='1';if(btn)btn.setAttribute('aria-expanded','true');
    box.innerHTML='<div class="fin-muted fin-small">Загрузка…</div>';
    var res=await sb.rpc('kp_audit_list',Object.assign(rpcAuthParams(),{p_quote_id:id,p_actor:'',p_days:0}));
    if(!ok(res)){box.innerHTML='<div class="fin-muted fin-small">'+esc(msg(res,'Не удалось загрузить'))+'</div>';return;}
    var items=res.data.items||[];
    box.innerHTML=items.length?'<div class="au-list">'+items.map(function(i){return row(i,false);}).join('')+'</div>'
      :'<div class="fin-muted fin-small">Действий пока нет</div>';
  }
  setTimeout(function hook(){
    if(typeof window.openDealPanel!=='function'){setTimeout(hook,500);return;}
    if(window.openDealPanel.__kpAudit)return;
    var orig=window.openDealPanel;
    window.openDealPanel=function(hJson){
      var r=orig.apply(this,arguments);
      try{var h=typeof hJson==='string'?JSON.parse(hJson):hJson;shown=h&&h.id||null;if(shown)setTimeout(function(){dealBlock(shown);},60);}catch(e){}
      return r;
    };
    Object.keys(orig).forEach(function(k){window.openDealPanel[k]=orig[k];});
    window.openDealPanel.__kpAudit=true;
  },1100);

  Object.assign(window,{kpAuditRenderCard:renderCard,kpAuditFilter:filter,kpAuditRestore:restore,kpAuditDeal:dealLoad});
})();
