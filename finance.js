/* Финансы сделки: оплаты, расходы, списание со склада, ЗП мастеров, прибыль.
   Финансы привязаны к номеру КП. В месяц сделка попадает по дате монтажа. */
(function(){
  'use strict';

  var fins={};            // num -> {data, closed, closed_at, closed_by, updated_at, updated_by}
  var finLoaded=false, finLoading=null, canReopen=false;
  var cur=null;           // открытая сделка: {num, q, f}
  var saveTimer=null, saving=false, saveAgain=false, pickerOpen=false, linkOpen=false;

  var KIND={pre:'Предоплата',rest:'Остаток',extra:'Доплата'};
  var NOT_MONTAGE={inspection:1};
  var SERVICE_VISIT={maintenance:1,repair:1};
  var VISIT={inspection:'Осмотр',first_stage:'Первый этап',second_stage:'Второй этап',one_stage:'Монтаж',route:'Закладка трассы',ready_route:'Монтаж на трассу',maintenance:'ТО',repair:'Ремонт'};

  /* ── утилиты ── */
  function E(s){return typeof esc==='function'?esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function N(v){var n=parseFloat(String(v==null?'':v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:0;}
  function money(n){return Math.round(n||0).toLocaleString('ru-RU')+' ₽';}
  function digits(p){return String(p||'').replace(/\D/g,'').slice(-10);}
  function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function fmtDate(s){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'.'+m[2]+'.'+m[1].slice(2):'';}
  function role(){var r=typeof getCrmRole==='function'?getCrmRole():'';r=document.body.dataset.crmRole||r;return (r==='superadmin'||r==='director'||!r)?'director':r;}
  function canEdit(){var r=role();return r==='director'||r==='admin'||r==='manager'||r==='accountant';}
  function canWriteoff(){var r=role();return r==='director'||r==='admin'||r==='manager';}
  function quotes(){return window.historyData||[];}
  function jobsAll(){return typeof window.getScheduleJobs==='function'?(window.getScheduleJobs()||[]):[];}
  function st(){return window.settings||{};}
  function payMethods(){var m=st().paymentMethods;return Array.isArray(m)?m.filter(function(x){return x&&x.name;}):[];}
  function taxPct(){return N(st().taxPercent);}
  function catalog(){return typeof window.kpCatalogData==='function'?window.kpCatalogData():{works:[],equipment:[],materials:[]};}
  function findQuote(num){num=String(num);return quotes().filter(function(h){return String(h.num)===num;})[0]||null;}

  function lineSum(list){return (list||[]).reduce(function(s,x){return s+N(x.price)*(N(x.qty)||1);},0);}
  // сумма КП: стоимость минус скидка, предоплату не вычитаем (с migration_48 так же хранится и total)
  function quoteRevenue(q){
    if(!q)return 0;
    var sub=lineSum(q.services)+lineSum(q.equipment);
    (q.extraStages||[]).forEach(function(s){sub+=lineSum(s.items);});
    if(!sub)return N(q.total);
    var d=q.discount||{},dv=N(d.val),disc=dv>0?(d.type==='percent'?sub*Math.min(dv,100)/100:Math.min(dv,sub)):0;
    return Math.max(0,sub-disc);
  }

  /* ── монтажи сделки ── */
  function jobNum(j){return j&&j.quoteSnapshot&&j.quoteSnapshot.quoteNum?String(j.quoteSnapshot.quoteNum):'';}
  function dealJobs(q,f){
    var all=jobsAll(),ids=f&&f.data&&Array.isArray(f.data.jobIds)?f.data.jobIds.map(String):null;
    if(ids)return all.filter(function(j){return ids.indexOf(String(j.id))>-1;});
    var num=String(q.num),byNum=all.filter(function(j){return jobNum(j)===num;});
    if(byNum.length)return byNum;
    var ph=digits(q.clientPhone||(q.client&&q.client.phone));
    if(ph.length<10)return [];
    return all.filter(function(j){return !jobNum(j)&&!j.serviceOf&&digits(j.phone)===ph;});
  }
  function montageDate(jobs){
    // ТО и ремонт не сдвигают месяц монтажа, если в сделке есть монтажные выезды
    var d='',ds='';jobs.forEach(function(j){if(NOT_MONTAGE[j.visitType]||!j.date)return;if(SERVICE_VISIT[j.visitType]){if(j.date>ds)ds=j.date;}else if(j.date>d)d=j.date;});return d||ds;
  }
  function rateOf(name){
    var n=String(name||'').trim().toLowerCase(),w=(catalog().works||[]).filter(function(x){return String(x.name||'').trim().toLowerCase()===n;})[0];
    return w?N(w.masterRate):0;
  }
  function masterAuto(jobs){
    var by={},order=[];
    jobs.forEach(function(j){
      var m=String(j.assigned_master||'').trim();if(!m)return;
      if(st().masterPayOnDone&&!(j.field&&j.field.status==='done'))return;
      if(!by[m]){by[m]={name:m,auto:0,lines:[]};order.push(m);}
      // работы по факту (если мастер менял на выезде), иначе — по КП
      var its=(typeof window.kpFieldFact==='function'?window.kpFieldFact(j).items:j.items)||[];
      its.forEach(function(it){
        var r=rateOf(it.name),q=String(it.qty)==='0'?0:(N(it.qty)||1);if(!q)return;
        if(r){by[m].auto+=r*q;by[m].lines.push(it.name+(q!==1?' ×'+q:'')+' — '+Math.round(r*q).toLocaleString('ru-RU'));}
      });
    });
    return order.map(function(k){return by[k];});
  }

  /* ── расчёт ── */
  function compute(q,f){
    var d=(f&&f.data)||{};
    var jobs=dealJobs(q,f),mDate=montageDate(jobs);
    var revenue=d.revenue!=null&&d.revenue!==''?N(d.revenue):quoteRevenue(q);
    var pays=d.payments||[],paid=pays.reduce(function(s,p){return s+N(p.amount);},0);
    var pm={};payMethods().forEach(function(m){pm[m.name]=m;});
    var byMethod={},order=[],taxBase=0;
    pays.forEach(function(p){
      var a=N(p.amount);if(!a)return;
      var k=p.method||'Способ не указан',m=pm[p.method],pct=m?N(m.pct):0,taxed=!m||m.taxed!==false;
      if(!byMethod[k]){byMethod[k]={name:k,amount:0,commission:0,taxed:taxed};order.push(k);}
      byMethod[k].amount+=a;byMethod[k].commission+=a*pct/100;
      if(taxed)taxBase+=a;
    });
    var commission=order.reduce(function(s,k){return s+byMethod[k].commission;},0);
    taxBase+=Math.max(0,revenue-paid); // неоплаченный остаток пока считаем облагаемым
    var purchase=(d.purchase||[]).reduce(function(s,x){return s+N(x.cost)*(N(x.qty)||0);},0);
    var materials=(d.materials||[]).reduce(function(s,x){return s+N(x.cost)*N(x.qty);},0);
    var taxAuto=taxBase*taxPct()/100,tax=d.tax!=null&&d.tax!==''?N(d.tax):taxAuto;
    var other=(d.other||[]).reduce(function(s,x){return s+N(x.amount);},0);
    var transport=N(d.transport),delivery=N(d.delivery);
    var manual=d.masters||{};
    var masters=masterAuto(jobs);
    Object.keys(manual).forEach(function(n){if(!masters.some(function(m){return m.name===n;}))masters.push({name:n,auto:0,lines:[]});});
    masters.forEach(function(m){var v=manual[m.name];m.manual=v!=null&&v!==''?N(v):null;m.pay=m.manual!=null?m.manual:m.auto;});
    var masterTotal=masters.reduce(function(s,m){return s+m.pay;},0);
    var costs=commission+purchase+materials+tax+other+transport+delivery+masterTotal;
    return {num:String(q.num),q:q,revenue:revenue,paid:paid,debt:revenue-paid,commission:commission,byMethod:order.map(function(k){return byMethod[k];}),taxBase:taxBase,purchase:purchase,materials:materials,
      tax:tax,taxAuto:taxAuto,other:other,transport:transport,delivery:delivery,masters:masters,masterTotal:masterTotal,costs:costs,
      profit:revenue-costs,jobs:jobs,montageDate:mDate,month:mDate?mDate.slice(0,7):'',closed:!!(f&&f.closed),hasFin:!!f,
      manager:String(q.responsible_name||'').trim()};
  }

  /* ── сервер ── */
  var moneyAll=true;
  async function loadFinances(force){
    if(!window.sb||!window.currentKeyId)return false;
    if(finLoaded&&!force)return true;
    if(finLoading)return finLoading;
    finLoading=(async function(){
      var res=await sb.rpc('kp_load_finances',rpcAuthParams());
      finLoading=null;
      if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res)))return false;
      var d=res.data||{},list=d.deals;if(typeof list==='string'){try{list=JSON.parse(list);}catch(e){list=[];}}
      fins={};(list||[]).forEach(function(x){fins[String(x.num)]=x;});
      canReopen=!!d.can_reopen;moneyAll=d.money_all!==false;finLoaded=true;
      return true;
    })();
    return finLoading;
  }
  function payload(d){var c=JSON.parse(JSON.stringify(d||{}));delete c.materials;return c;}
  function scheduleSave(){
    if(!cur||cur.f.closed)return;
    setStatus('Сохраняю…');
    clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,700);
  }
  async function saveNow(){
    if(!cur)return;
    if(saving){saveAgain=true;return;}
    saving=true;var c=cur;
    var res=await sb.rpc('kp_save_deal_finance',Object.assign(rpcAuthParams(),{p_num:c.num,p_data:payload(c.f.data)}));
    saving=false;
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))){
      setStatus((res.data&&res.data.message)||'Не сохранено — проверьте интернет',true);
    }else{
      c.f.updated_at=new Date().toISOString();fins[c.num]=c.f;
      if(cur===c)setStatus('Сохранено');
      if(typeof window.kpResultsRefresh==='function')window.kpResultsRefresh();
    }
    if(saveAgain){saveAgain=false;saveNow();}
  }

  /* ── окно ── */
  function shell(){
    var ov=document.getElementById('finModal');if(ov)return ov;
    ov=document.createElement('div');ov.className='wh-op-overlay fin-overlay';ov.id='finModal';ov.style.display='none';
    ov.addEventListener('click',function(e){if(e.target===ov)closeDealFinance();});
    ov.innerHTML='<div class="wh-op-box fin-box" role="dialog" aria-labelledby="finTitle"><div id="finInner"></div></div>';
    document.body.appendChild(ov);return ov;
  }
  async function openDealFinance(num){
    var q=findQuote(num);
    if(!q){toast('Сделка не найдена','error');return;}
    if(!canEdit()){toast('Нет доступа к финансам','error');return;}
    shell().style.display='flex';
    document.getElementById('finInner').innerHTML='<div class="wh-empty">Загружаю финансы…</div>';
    if(typeof loadCatalogFromServer==='function')loadCatalogFromServer();
    var ok=await loadFinances(true);
    if(!ok){document.getElementById('finInner').innerHTML='<div class="wh-empty">Не удалось загрузить финансы. Проверьте интернет.</div>';return;}
    if(!moneyAll&&String(q.responsible_name||'').trim()!==String((window.currentEmployeeData&&currentEmployeeData.name)||'').trim()){
      document.getElementById('finInner').innerHTML='<div class="wh-empty">Финансы чужой сделки вам закрыты: директор открыл вам деньги только по вашим сделкам.</div><div class="lead-btns" style="justify-content:center"><button class="btn btn-ghost btn-sm" onclick="closeDealFinance()">Закрыть</button></div>';return;
    }
    var f=fins[String(q.num)]||{data:{},closed:false};
    f.data=f.data||{};
    if(!f.data.purchaseInit){ // закуп из оборудования КП по ценам каталога
      var ce=catalog().equipment||[],tt=typeof window.kpCatalogEquipmentTitle==='function'?window.kpCatalogEquipmentTitle:function(e){return e.name;};
      f.data.purchase=(q.equipment||[]).filter(function(e){return e&&e.name;}).map(function(e){
        var n=String(e.name).trim().toLowerCase(),hit=ce.filter(function(c){return tt(c).trim().toLowerCase()===n||String(c.name||'').trim().toLowerCase()===n;})[0];
        return {name:e.name,qty:N(e.qty)||1,cost:hit?N(hit.cost):0};
      });
      f.data.purchaseInit=true;
    }
    cur={num:String(q.num),q:q,f:f};pickerOpen=false;linkOpen=false;
    render();
    if(!fins[cur.num]&&!f.closed)scheduleSave();
  }
  function closeDealFinance(){
    if(saveTimer){clearTimeout(saveTimer);saveTimer=null;saveNow();}
    var ov=document.getElementById('finModal');if(ov)ov.style.display='none';
    cur=null;
  }
  function setStatus(t,err){var el=document.getElementById('finStatus');if(el){el.textContent=t;el.classList.toggle('fin-err',!!err);}}

  function inp(path,val,attrs,cls){return '<input class="fin-in'+(cls?' '+cls:'')+'" '+(attrs||'')+' value="'+E(val==null?'':val)+'" data-path="'+path+'" oninput="finSet(this)"'+(cur.f.closed?' disabled':'')+'/>';}
  function money0(path,val,ph){return inp(path,val,'type="number" inputmode="decimal" min="0" step="1" placeholder="'+E(ph==null?'0':ph)+'"');}

  function render(){
    var box=document.getElementById('finInner');if(!box||!cur)return;
    var q=cur.q,f=cur.f,d=f.data,c=compute(q,f),ro=f.closed;
    var addr=(q.client&&q.client.addr)||q.clientAddress||'';
    var methods=payMethods();
    var mOpts=function(sel){return '<option value="">—</option>'+methods.map(function(m){return '<option'+(m.name===sel?' selected':'')+'>'+E(m.name)+'</option>';}).join('')+(sel&&!methods.some(function(m){return m.name===sel;})?'<option selected>'+E(sel)+'</option>':'');};
    var del=function(list,i){return ro?'':'<button class="fin-x" onclick="finDel(\''+list+'\','+i+')" aria-label="Удалить">×</button>';};

    var pays=(d.payments||[]).map(function(p,i){
      return '<div class="fin-pay">'+inp('payments.'+i+'.date',p.date,'type="date"')+
        '<select class="fin-in" data-path="payments.'+i+'.kind" onchange="finSet(this)"'+(ro?' disabled':'')+'>'+Object.keys(KIND).map(function(k){return '<option value="'+k+'"'+(p.kind===k?' selected':'')+'>'+KIND[k]+'</option>';}).join('')+'</select>'+
        '<select class="fin-in" data-path="payments.'+i+'.method" onchange="finSet(this)"'+(ro?' disabled':'')+'>'+mOpts(p.method)+'</select>'+
        money0('payments.'+i+'.amount',p.amount)+del('payments',i)+'</div>';
    }).join('');
    var debt=c.debt>0.5?'<div class="fin-row fin-strong"><span class="fin-neg">Клиент должен ещё</span><span class="fin-neg">'+money(c.debt)+'</span></div>'
      :c.debt<-0.5?'<div class="fin-row fin-strong"><span>Переплата</span><span>'+money(-c.debt)+'</span></div>'
      :'<div class="fin-row fin-strong"><span class="fin-pos">Оплачено полностью</span><span class="fin-pos">'+money(c.paid)+'</span></div>';

    var purch=(d.purchase||[]).map(function(x,i){
      return '<div class="fin-line fin-pline">'+inp('purchase.'+i+'.name',x.name,'placeholder="Наименование" maxlength="120"')+
        inp('purchase.'+i+'.qty',x.qty,'type="number" min="0" step="1" title="Кол-во"','fin-qty')+
        money0('purchase.'+i+'.cost',x.cost)+del('purchase',i)+'</div>';
    }).join('');
    var gifts=d.giftIds||[];
    var mats=(d.materials||[]).map(function(x){
      var g=gifts.indexOf(String(x.whId))>-1;
      return '<div class="fin-row"><span>'+(g?'<span class="fin-pill">подарок</span> ':'')+E(x.name)+' × '+N(x.qty)+'</span><span class="fin-row-r">'+money(N(x.cost)*N(x.qty))+
        (ro||!canWriteoff()?'':' <button class="fin-link" onclick="finGift(\''+E(x.whId)+'\')">'+(g?'не подарок':'подарок')+'</button> <button class="fin-link" onclick="finReturn(\''+E(x.whId)+'\')" title="Вернуть 1 шт. на склад">вернуть 1</button>')+'</span></div>';
    }).join('');
    var picker='';
    if(pickerOpen&&!ro){
      var wh=(window._whItems||[]).filter(function(w){return N(w.q)>0;});
      picker='<div class="fin-picker">'+(wh.length?'<select class="fin-in" id="finWhSel">'+wh.map(function(w){return '<option value="'+E(w.id)+'">'+E(w.n)+' — '+N(w.q)+' шт. · '+money(w.price)+'</option>';}).join('')+'</select>'+
        '<input class="fin-in fin-qty" id="finWhQty" type="number" min="1" step="1" value="1"/><button class="btn btn-primary btn-sm" onclick="finWriteoff()">Списать</button>':'<span class="fin-muted">На складе нет остатков</span>')+
        '<button class="btn btn-ghost btn-sm" onclick="finPicker(false)">Отмена</button></div>';
    }
    var others=(d.other||[]).map(function(x,i){
      return '<div class="fin-line">'+inp('other.'+i+'.name',x.name,'placeholder="Расход" maxlength="80"')+money0('other.'+i+'.amount',x.amount)+del('other',i)+'</div>';
    }).join('');

    var jobsHtml=c.jobs.length?c.jobs.map(function(j){
      return '<div class="fin-row"><span>'+fmtDate(j.date)+' · '+E(VISIT[j.visitType]||'Выезд')+' · '+E(j.assigned_master||'мастер не назначен')+'</span>'+
        (ro?'':'<button class="fin-link" onclick="finUnlink(\''+E(j.id)+'\')">отвязать</button>')+'</div>';
    }).join(''):'<div class="fin-warn">Монтажа нет — сделка не попадёт в «Итоги», пока не будет монтажа в графике.</div>';
    var linkHtml='';
    if(linkOpen&&!ro){
      var ids=c.jobs.map(function(j){return String(j.id);});
      var cand=jobsAll().filter(function(j){return ids.indexOf(String(j.id))<0;}).sort(function(a,b){return String(b.date).localeCompare(String(a.date));}).slice(0,60);
      linkHtml='<div class="fin-picker">'+(cand.length?'<select class="fin-in" id="finJobSel">'+cand.map(function(j){return '<option value="'+E(j.id)+'">'+fmtDate(j.date)+' · '+E(j.clientName||'')+' · '+E(VISIT[j.visitType]||'')+'</option>';}).join('')+'</select><button class="btn btn-primary btn-sm" onclick="finLink()">Привязать</button>':'<span class="fin-muted">В графике нет других выездов</span>')+
        '<button class="btn btn-ghost btn-sm" onclick="finLinkOpen(false)">Отмена</button></div>';
    }
    var mastersHtml=c.masters.length?c.masters.map(function(m){
      var man=m.manual!=null;
      return '<div class="fin-master"><div class="fin-row"><span><b>'+E(m.name)+'</b>'+(man?' <span class="fin-pill">правка</span>':'')+'</span>'+
        '<span class="fin-row-r">'+(man?'<s class="fin-muted">'+money(m.auto)+'</s> ':'')+'<input class="fin-in fin-pay-in" type="number" min="0" step="1" placeholder="'+Math.round(m.auto)+'" value="'+(man?m.manual:'')+'" data-master="'+E(m.name)+'" oninput="finMaster(this)"'+(ro?' disabled':'')+' aria-label="ЗП '+E(m.name)+'"/></span></div>'+
        (m.lines.length?'<div class="fin-muted fin-small">По ставкам: '+E(m.lines.join(' · '))+'</div>':'<div class="fin-muted fin-small">Ставок в каталоге для этих работ нет — впишите сумму вручную.</div>')+'</div>';
    }).join(''):'<div class="fin-muted fin-small">Мастер появится, когда в привязанном монтаже назначен мастер.</div>';

    var head='<div class="wh-op-header"><div><div class="wh-op-title" id="finTitle">Финансы · КП '+E(q.num)+' · '+E(q.clientName||'Клиент')+'</div>'+
      '<div class="wh-op-sub">'+E([addr,q.responsible_name?'менеджер '+q.responsible_name:'',c.montageDate?'монтаж '+fmtDate(c.montageDate):''].filter(Boolean).join(' · '))+'</div></div>'+
      '<button class="emp-modal-close" onclick="closeDealFinance()" aria-label="Закрыть"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><line x1="2" y1="2" x2="14" y2="14"/><line x1="14" y1="2" x2="2" y2="14"/></svg></button></div>';
    var closedNote=ro?'<div class="fin-closed">Финансы закрыты'+(f.closed_by?' · '+E(f.closed_by):'')+(f.closed_at?' · '+new Date(f.closed_at).toLocaleDateString('ru-RU'):'')+'. Изменить может только директор или администратор, открыв их заново.</div>':'';
    var noMethods=!methods.length?'<div class="fin-muted fin-small">Способы оплаты и комиссии задаются в «Настройках» → «Оплата и налог».</div>':'';

    box.innerHTML=head+closedNote+
    '<div class="fin-grid">'+
      '<section class="fin-col"><h4>Деньги от клиента</h4>'+
        '<label class="fin-lbl">Сумма сделки <span class="fin-muted">(из КП: '+money(quoteRevenue(q))+')</span></label>'+money0('revenue',d.revenue,Math.round(quoteRevenue(q)))+
        '<div class="fin-sub">Оплаты</div>'+(pays||'<div class="fin-muted fin-small">Оплат пока нет</div>')+
        (ro?'':'<div class="fin-muted fin-small">Клиент платит частями разными способами — например часть наличными, часть картой — добавьте строку на каждую часть. Новая строка сразу предлагает оставшуюся сумму.</div>')+
        (ro?'':'<button class="fin-link fin-add" onclick="finAdd(\'payments\')">+ Добавить оплату</button>')+noMethods+
        '<div class="fin-sep"></div>'+debt+
        (c.byMethod.length>1||c.commission?c.byMethod.map(function(m){return '<div class="fin-row fin-small"><span class="fin-muted">'+E(m.name)+(m.taxed?'':' · без налога')+'</span><span>'+money(m.amount)+(m.commission?' · комиссия '+money(m.commission):'')+'</span></div>';}).join(''):'')+
        (c.commission?'<div class="fin-row"><span class="fin-muted">Комиссия за оплату, всего</span><span>'+money(c.commission)+'</span></div>':'')+
      '</section>'+
      '<section class="fin-col"><h4>Расходы сделки</h4>'+
        '<div class="fin-sub">Закуп оборудования <span class="fin-muted">(кол-во · цена закупки)</span></div>'+(purch||'<div class="fin-muted fin-small">В КП нет оборудования</div>')+
        (ro?'':'<button class="fin-link fin-add" onclick="finAdd(\'purchase\')">+ Строка закупа</button>')+
        '<div class="fin-sub">Материалы и подарки со склада</div>'+(mats||'<div class="fin-muted fin-small">Ничего не списано</div>')+picker+
        (ro||pickerOpen?'':(canWriteoff()?'<button class="fin-link fin-add" onclick="finPicker(true)">+ Списать со склада</button>':'<div class="fin-muted fin-small">Списывают менеджер, директор, администратор</div>'))+
        '<div class="fin-sub">Прочее</div>'+
        '<div class="fin-line"><span class="fin-lbl2">Бензин и машина</span>'+money0('transport',d.transport)+'</div>'+
        '<div class="fin-line"><span class="fin-lbl2">Доставка</span>'+money0('delivery',d.delivery)+'</div>'+
        '<div class="fin-line"><span class="fin-lbl2">Налог'+(taxPct()?' '+taxPct()+'% с '+money(c.taxBase):'')+'</span>'+money0('tax',d.tax,Math.round(c.taxAuto))+'</div>'+
        others+(ro?'':'<button class="fin-link fin-add" onclick="finAdd(\'other\')">+ Другой расход</button>')+
      '</section>'+
      '<section class="fin-col"><h4>Монтаж и зарплата мастеров</h4>'+jobsHtml+linkHtml+
        (ro||linkOpen?'':'<button class="fin-link fin-add" onclick="finLinkOpen(true)">+ Привязать выезд из графика</button>')+
        '<div class="fin-sep"></div>'+mastersHtml+
        '<div class="fin-profit"><div class="fin-muted fin-small">Прибыль сделки</div><div class="fin-profit-n '+(c.profit>=0?'fin-pos':'fin-neg')+'" id="finProfit">'+money(c.profit)+'</div>'+
        '<div class="fin-muted fin-small" id="finProfitSub">'+(c.revenue?Math.round(c.profit/c.revenue*100)+'% от суммы · ':'')+'расходы '+money(c.costs)+'</div></div>'+
      '</section>'+
    '</div>'+
    '<div class="fin-foot"><span class="fin-status" id="finStatus" aria-live="polite">'+(f.updated_by?'Изменил: '+E(f.updated_by):'')+'</span><div class="fin-actions">'+
      (ro?(canReopen?'<button class="btn btn-ghost" onclick="finClose(false)">Открыть заново</button>':''):'<button class="btn btn-primary" onclick="finClose(true)">Закрыть финансы</button>')+
    '</div></div>';
  }
  function refreshTotals(){ // без перерисовки полей, чтобы не терять фокус
    if(!cur)return;var c=compute(cur.q,cur.f);
    var p=document.getElementById('finProfit');if(p){p.textContent=money(c.profit);p.className='fin-profit-n '+(c.profit>=0?'fin-pos':'fin-neg');}
    var s=document.getElementById('finProfitSub');if(s)s.textContent=(c.revenue?Math.round(c.profit/c.revenue*100)+'% от суммы · ':'')+'расходы '+money(c.costs);
  }

  /* ── правка ── */
  function setPath(obj,path,val){
    var ks=path.split('.'),o=obj;
    for(var i=0;i<ks.length-1;i++){var k=ks[i];if(o[k]==null)o[k]=/^\d+$/.test(ks[i+1])?[]:{};o=o[k];}
    o[ks[ks.length-1]]=val;
  }
  function finSet(el){
    if(!cur||cur.f.closed)return;
    var path=el.getAttribute('data-path'),v=el.value;
    if(el.type==='number')v=v===''?(/^(revenue|tax)$/.test(path)?null:''):Math.max(0,N(v));
    setPath(cur.f.data,path,v);
    if(el.tagName==='SELECT'||/^(revenue|tax)$/.test(path)||/\.(amount)$/.test(path))softRender(el);
    else refreshTotals();
    scheduleSave();
  }
  function softRender(el){ // перерисовать блок «долг»/«комиссия», сохранив фокус
    var path=el&&el.getAttribute('data-path'),pos=el&&el.selectionStart;
    render();
    if(path){var n=document.querySelector('#finInner [data-path="'+path+'"]');if(n){n.focus();try{if(pos!=null)n.setSelectionRange(pos,pos);}catch(e){}}}
  }
  function finMaster(el){
    if(!cur||cur.f.closed)return;
    var m=el.getAttribute('data-master');cur.f.data.masters=cur.f.data.masters||{};
    if(el.value==='')delete cur.f.data.masters[m];else cur.f.data.masters[m]=Math.max(0,N(el.value));
    softRenderMaster(m);scheduleSave();
  }
  function softRenderMaster(m){
    var pos=document.activeElement&&document.activeElement.selectionStart;render();
    var n=document.querySelector('#finInner [data-master="'+CSS.escape(m)+'"]');if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}}
  }
  function finAdd(list){
    if(!cur||cur.f.closed)return;var d=cur.f.data;d[list]=d[list]||[];
    if(list==='payments'){
      var pm=payMethods(),c=compute(cur.q,cur.f),left=Math.round(Math.max(0,c.debt));
      var last=d.payments[d.payments.length-1];
      d.payments.push({date:last?last.date:today(),kind:d.payments.length?'rest':'pre',method:pm.length?pm[0].name:'',amount:left||''});
    }
    else if(list==='purchase')d.purchase.push({name:'',qty:1,cost:''});
    else d.other.push({name:'',amount:''});
    render();scheduleSave();
  }
  function finDel(list,i){if(!cur||cur.f.closed)return;(cur.f.data[list]||[]).splice(i,1);render();scheduleSave();}

  /* ── склад ── */
  async function finPicker(on){
    pickerOpen=!!on;
    if(on&&!(window._whItems&&window._whItems.length)&&typeof loadWarehouseFromServer==='function')await loadWarehouseFromServer();
    render();
  }
  async function writeoff(whId,qty){
    if(!cur)return;
    var res=await sb.rpc('kp_deal_writeoff',Object.assign(rpcAuthParams(),{p_num:cur.num,p_wh_id:String(whId),p_qty:qty}));
    var d=res.data||{};
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))||!d.ok){toast(d.message||'Не удалось — проверьте интернет','error');return false;}
    cur.f.data.materials=d.materials||[];fins[cur.num]=cur.f;
    var w=(window._whItems||[]).filter(function(x){return String(x.id)===String(whId);})[0];
    if(w){w.q=d.warehouse_q;w.st=w.q===0?'out':w.q<=Math.ceil((w.max||0)*0.2)?'low':'ok';}
    if(typeof renderWarehousePage==='function'&&document.getElementById('wh-stat-count'))renderWarehousePage();
    return true;
  }
  async function finWriteoff(){
    var s=document.getElementById('finWhSel'),q=Math.floor(N((document.getElementById('finWhQty')||{}).value));
    if(!s||q<1){toast('Укажите количество','error');return;}
    if(await writeoff(s.value,q)){pickerOpen=false;render();toast('Списано со склада','success');}
  }
  async function finReturn(whId){if(await writeoff(whId,-1)){render();toast('1 шт. возвращена на склад','success');}}
  function finGift(whId){
    if(!cur||cur.f.closed)return;var g=cur.f.data.giftIds=cur.f.data.giftIds||[],i=g.indexOf(String(whId));
    if(i>-1)g.splice(i,1);else g.push(String(whId));render();scheduleSave();
  }

  /* ── монтажи ── */
  function ensureJobIds(){var c=compute(cur.q,cur.f);if(!Array.isArray(cur.f.data.jobIds))cur.f.data.jobIds=c.jobs.map(function(j){return String(j.id);});}
  function finLinkOpen(on){linkOpen=!!on;render();}
  function finLink(){var s=document.getElementById('finJobSel');if(!s||!cur)return;ensureJobIds();if(cur.f.data.jobIds.indexOf(s.value)<0)cur.f.data.jobIds.push(s.value);linkOpen=false;render();scheduleSave();}
  function finUnlink(id){if(!cur)return;ensureJobIds();cur.f.data.jobIds=cur.f.data.jobIds.filter(function(x){return x!==String(id);});render();scheduleSave();}

  /* ── закрыть / открыть ── */
  async function finClose(on){
    if(!cur)return;
    if(saveTimer){clearTimeout(saveTimer);saveTimer=null;await saveNow();}
    var c=compute(cur.q,cur.f);
    if(on&&!c.montageDate&&!cur._warned){cur._warned=true;setStatus('Монтажа нет: сделка не попадёт в «Итоги». Нажмите ещё раз, чтобы всё равно закрыть.',true);return;}
    var res=await sb.rpc('kp_close_deal_finance',Object.assign(rpcAuthParams(),{p_num:cur.num,p_closed:!!on}));
    var d=res.data||{};
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))||!d.ok){toast(d.message||'Не удалось — проверьте интернет','error');return;}
    await loadFinances(true);
    var f=fins[cur.num];if(f){cur.f=f;f.data=f.data||{};}
    render();toast(on?'Финансы закрыты':'Финансы открыты заново','success');
    if(typeof window.kpResultsRefresh==='function')window.kpResultsRefresh();
  }

  window.kpFin={load:loadFinances,compute:compute,all:function(){return fins;},quoteRevenue:quoteRevenue,findQuote:findQuote,canReopen:function(){return canReopen;},moneyAll:function(){return moneyAll;},payMethods:payMethods};
  Object.assign(window,{openDealFinance:openDealFinance,closeDealFinance:closeDealFinance,finSet:finSet,finMaster:finMaster,finAdd:finAdd,finDel:finDel,
    finPicker:finPicker,finWriteoff:finWriteoff,finReturn:finReturn,finGift:finGift,finLinkOpen:finLinkOpen,finLink:finLink,finUnlink:finUnlink,finClose:finClose});
})();
