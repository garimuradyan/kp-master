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
  // Режим налога компании (решение владельца 14.12.2026; ставки — с сайта ФНС, вписывает компания): settings.taxReg.
  // Нет taxReg — старая настройка «Налог, % от суммы» = УСН «доходы» с этой ставкой. Та же формула — во вкладке «Налог» (results.js).
  var TAX_MODES={usn6:'УСН «доходы»',usn15:'УСН «доходы минус расходы»',usnvat:'УСН с НДС 5% / 7%',osno:'ОСНО: НДС + налог на прибыль (НДФЛ)',npd:'Самозанятый (НПД)',psn:'Патент',none:'Без налога'};
  function taxReg(src){
    var r=src&&typeof src==='object'?src:null;
    if(!r)return {mode:'usn6',usn:src==null?taxPct():N(src)};
    return Object.assign({mode:'usn6'},r);
  }
  // o: {base — облагаемые поступления (с неоплаченным остатком), rev — сумма сделки, costs — расходы без налога, inCost — закуп и материалы, kind — клиент}
  function taxCalc(reg,o){
    var R=function(v,d){return v===''||v==null?d:N(v);},b=Math.max(0,o.base),out={tax:0,lines:[]};
    var add=function(l,v){out.lines.push({l:l,v:v});out.tax+=v;};
    switch(reg.mode){
      case 'none':case 'psn':break;
      case 'usn15':var pb=Math.max(0,o.rev-o.costs);add('УСН '+R(reg.usn,15)+'% с '+money(pb)+' (доходы − расходы)',pb*R(reg.usn,15)/100);break;
      case 'usnvat':var v=R(reg.vat,5),nds=b*v/(100+v);add('НДС '+v+'% в поступлениях',nds);add('УСН '+R(reg.usn,6)+'% с '+money(b-nds),(b-nds)*R(reg.usn,6)/100);break;
      case 'osno':   // входящий НДС — только по расходам у поставщиков «с НДС» со счётом-фактурой (ст. 171, 172 НК)
        var vo=R(reg.vatOsno,22),vOut=b*vo/(100+vo),vIn=Math.max(0,o.inVat||0)*vo/(100+vo);
        add('НДС '+vo+'% к уплате'+(vIn?' (с продаж '+money(vOut)+' − входящий '+money(vIn)+')':''),Math.max(0,vOut-vIn));
        var pr=Math.max(0,(o.rev-o.rev*vo/(100+vo))-(o.costs-vIn));
        if(isIP()){var t0=ndflScale(reg)[0].pct;add('НДФЛ '+t0+'% с '+money(pr)+' (ИП; по шкале за год — «Итоги» → «Налог»)',pr*t0/100);}
        else add('Налог на прибыль '+R(reg.profit,25)+'% с '+money(pr),pr*R(reg.profit,25)/100);break;
      case 'npd':var fz=o.kind!=='ip'&&o.kind!=='org',np=fz?R(reg.npdFiz,4):R(reg.npdOrg,6);add('НПД '+np+'% ('+(fz?'частное лицо':'ИП / компания')+')',b*np/100);break;
      default:add('УСН '+R(reg.usn,6)+'% с '+money(b),b*R(reg.usn,6)/100);
    }
    return out;
  }
  function isIP(){return (st().legalForm||'ip')==='ip';}
  // НДФЛ ИП на ОСНО — шкала ст. 224 п. 1 НК (с 2025 года, проверено на nalog.gov.ru 18.12.2026): ставка выше порога — только с превышения
  var NDFL_DEF=[{upTo:2400000,pct:13},{upTo:5000000,pct:15},{upTo:20000000,pct:18},{upTo:50000000,pct:20},{upTo:'',pct:22}];
  function ndflScale(reg){
    var s=reg&&Array.isArray(reg.ndfl)?reg.ndfl.filter(function(t){return t&&t.pct!==''&&t.pct!=null;}):[];
    if(!s.length)s=NDFL_DEF;
    return s.map(function(t){return {upTo:t.upTo===''||t.upTo==null?Infinity:N(t.upTo),pct:N(t.pct)};}).sort(function(a,b){return a.upTo-b.upTo;});
  }
  function ndflOf(base,reg){var sum=0,prev=0;ndflScale(reg).forEach(function(t){if(base>prev)sum+=(Math.min(base,t.upTo)-prev)*t.pct/100;prev=t.upTo;});return sum;}
  function catalog(){return typeof window.kpCatalogData==='function'?window.kpCatalogData():{works:[],equipment:[],materials:[]};}
  function findQuote(num){num=String(num);return quotes().filter(function(h){return String(h.num)===num;})[0]||null;}

  // Позиции КП с суммой после скидки (net). Скидка — на весь КП или только на отмеченные позиции
  // (discount.scope='sel', у позиции disc:true; рубли делятся по сумме отмеченных). То же в базе — kp_quote_items_net.
  // idx — этап: 0 работы, -1 оборудование, 1..n доп. этапы (как в окне выбора этапов графика).
  function itemNet(q){
    var rows=[];function add(list,idx){(list||[]).forEach(function(x){if(x)rows.push({idx:idx,s:N(x.price)*(N(x.qty)||1),d:!!x.disc});});}
    add(q.services,0);add(q.equipment,-1);(q.extraStages||[]).forEach(function(s,i){add(s&&s.items,i+1);});
    var d=q.discount||{},sel=d.scope==='sel',dv=N(d.val),base=0;
    rows.forEach(function(r){if(!sel||r.d)base+=r.s;});
    var disc=dv>0?(d.type==='percent'?base*Math.min(dv,100)/100:Math.min(dv,base)):0,k=base?disc/base:0;
    rows.forEach(function(r){r.net=r.s-((!sel||r.d)?r.s*k:0);});
    return rows;
  }
  // сумма КП: стоимость минус скидка, предоплату не вычитаем (с migration_48 так же хранится и total)
  function quoteRevenue(q){
    if(!q)return 0;
    var rows=itemNet(q),sub=rows.reduce(function(s,r){return s+r.s;},0);
    if(!sub)return N(q.total);
    return Math.max(0,rows.reduce(function(s,r){return s+r.net;},0));
  }
  // Части сделки (решение владельца 14.12.2026): у КП с доп. этапами каждый этап — своя часть: свой месяц, ЗП, закрытие.
  // Без доп. этапов — одна часть «вся сделка», всё как раньше.
  function partsOf(q){
    var rows=itemNet(q),net={};rows.forEach(function(r){net[r.idx]=(net[r.idx]||0)+r.net;});
    var ex=q.extraStages||[];
    if(!ex.some(function(s){return s&&(s.items||[]).length;}))return [{key:'all',idx:null,name:'Вся сделка'}];
    var out=[];
    [0,-1].concat(ex.map(function(s,i){return i+1;})).forEach(function(i){
      if(!(i in net))return;
      var t=i>0?String((ex[i-1]||{}).title||'').trim():'';
      out.push({key:String(i),idx:i,name:i===0?'Этап 1':i===-1?'Оборудование':'Этап '+(i+1)+(t?' — '+t:''),rev0:Math.max(0,net[i])});
    });
    return out;
  }
  function jobStages(j){var s=j&&j.quoteSnapshot&&j.quoteSnapshot.selectedStages;return Array.isArray(s)?s.map(Number):null;}
  function jobDone(j){return !!(j&&j.field&&(j.field.signature||j.field.status==='done'));}

  /* ── монтажи сделки ── */
  function jobNum(j){return j&&j.quoteSnapshot&&j.quoteSnapshot.quoteNum?String(j.quoteSnapshot.quoteNum):'';}
  // Один выезд — одна сделка (то же правило в базе: kp_my_salary, kp_deal_snap, kp_save_deal_finance).
  // Ручная привязка (jobIds сделки) главнее номера КП; по телефону — только если у клиента одно КП.
  var ownCache=null;
  function owners(){
    if(ownCache)return ownCache;
    var tk={},ph={};
    Object.keys(fins).forEach(function(n){var ids=fins[n]&&fins[n].data&&fins[n].data.jobIds;if(Array.isArray(ids))ids.forEach(function(id){tk[String(id)]=n;});});
    quotes().forEach(function(h){if(!h||h.spam||!h.num)return;var p=digits(h.clientPhone||(h.client&&h.client.phone));if(p.length<10)return;(ph[p]=ph[p]||{})[String(h.num)]=1;});
    ownCache={tk:tk,ph:ph};setTimeout(function(){ownCache=null;},0);
    return ownCache;
  }
  function phoneNums(p){var o=owners().ph[p];return o?Object.keys(o):[];}
  function phoneJob(j){return !jobNum(j)&&!j.serviceOf;}
  function qPhone(q){return digits(q.clientPhone||(q.client&&q.client.phone));}
  // в какой сделке сейчас выезд ('' — ни в какой)
  function jobOwner(j){
    var o=owners(),n=o.tk[String(j.id)];if(n)return n;
    n=jobNum(j);
    if(n){var f=fins[n];return f&&f.data&&Array.isArray(f.data.jobIds)?'':n;}
    if(j.serviceOf)return '';
    var ns=phoneNums(digits(j.phone));return ns.length===1?ns[0]:'';
  }
  function dealJobs(q,f){
    var all=jobsAll(),ids=f&&f.data&&Array.isArray(f.data.jobIds)?f.data.jobIds.map(String):null;
    if(ids)return all.filter(function(j){return ids.indexOf(String(j.id))>-1;});
    var num=String(q.num),tk=owners().tk,free=all.filter(function(j){var t=tk[String(j.id)];return !t||t===num;});
    var byNum=free.filter(function(j){return jobNum(j)===num;});
    if(byNum.length)return byNum;
    var ph=qPhone(q);
    if(ph.length<10||phoneNums(ph).length!==1)return [];
    return free.filter(function(j){return phoneJob(j)&&digits(j.phone)===ph;});
  }
  function montageDate(jobs){
    // ТО и ремонт не сдвигают месяц монтажа, если в сделке есть монтажные выезды
    var d='',ds='';jobs.forEach(function(j){if(NOT_MONTAGE[j.visitType]||!j.date)return;if(SERVICE_VISIT[j.visitType]){if(j.date>ds)ds=j.date;}else if(j.date>d)d=j.date;});return d||ds;
  }
  function rateOf(name){
    var n=String(name||'').trim().toLowerCase(),w=(catalog().works||[]).filter(function(x){return String(x.name||'').trim().toLowerCase()===n;})[0];
    return w?N(w.masterRate):0;
  }
  // ЗП мастера за один выезд по ставкам каталога (null — выезд не в зарплату: нет мастера или «только после Готово»)
  function jobPay(j){
    var m=String(j.assigned_master||'').trim();if(!m)return null;
    if(st().masterPayOnDone&&!(j.field&&j.field.status==='done'))return null;
    // работы по факту — только когда они окончательные (клиент подписал или выезд «Готово»), как и сумма сделки
    // (kp_job_fact_apply); до этого — по КП. Иначе ЗП выросла бы раньше суммы сделки.
    var its=(jobDone(j)&&typeof window.kpFieldFact==='function'?window.kpFieldFact(j).items:j.items)||[];
    var o={id:String(j.id),date:String(j.date||''),name:m,pay:0,lines:[]};
    its.forEach(function(it){
      var r=rateOf(it.name),q=String(it.qty)==='0'?0:(N(it.qty)||1);if(!q)return;
      if(r){o.pay+=r*q;o.lines.push(it.name+(q!==1?' ×'+q:'')+' — '+Math.round(r*q).toLocaleString('ru-RU'));}
    });
    return o;
  }
  function masterAuto(jobs){
    var by={},order=[];
    jobs.map(jobPay).filter(Boolean).forEach(function(o){
      if(!by[o.name]){by[o.name]={name:o.name,auto:0,lines:[]};order.push(o.name);}
      by[o.name].auto+=o.pay;by[o.name].lines=by[o.name].lines.concat(o.lines);
    });
    return order.map(function(k){return by[k];});
  }

  /* ── расчёт ── */
  // Закрытые финансы считаются по снимку, сделанному базой при закрытии (f.snap, migration_53): выручка, ЗП мастеров,
  // дата монтажа, налог и комиссии — чтобы смена мастера, ставок или настроек не меняла закрытый итог.
  // live=true — посчитать по текущим данным (для пометки «изменилось после закрытия»).
  function compute(q,f,live){
    var d=(f&&f.data)||{},sn=!live&&f&&f.closed&&f.snap?f.snap:null;
    var jobs=dealJobs(q,f),mDate=sn?String(sn.mdate||''):montageDate(jobs);
    var revenue=sn?N(sn.revenue):quoteRevenue(q);   // сумма — всегда из КП (округлить — скидкой в КП)
    var pays=d.payments||[],paid=pays.reduce(function(s,p){return s+N(p.amount);},0);
    var pm={};(sn&&Array.isArray(sn.pm)?sn.pm:payMethods()).forEach(function(m){if(m&&m.name)pm[m.name]=m;});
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
    var materials=(d.materials||[]).reduce(function(s,x){return s+(x.sum!=null?N(x.sum):N(x.cost)*N(x.qty));},0); // sum — точно по партиям склада
    var other=(d.other||[]).reduce(function(s,x){return s+N(x.amount);},0);
    var transport=N(d.transport),delivery=N(d.delivery);
    var manual=d.masters||{};
    var masters=sn?Object.keys(sn.masters||{}).map(function(n){return {name:n,auto:N(sn.masters[n]),lines:[],fixed:true};}):masterAuto(jobs);
    Object.keys(manual).forEach(function(n){if(!masters.some(function(m){return m.name===n;}))masters.push({name:n,auto:0,lines:[]});});
    masters.forEach(function(m){var v=manual[m.name];m.manual=v!=null&&v!==''?N(v):null;m.pay=m.manual!=null?m.manual:m.auto;});
    var masterTotal=masters.reduce(function(s,m){return s+m.pay;},0);
    // налог — по режиму компании (закрытая сделка — по режиму и ставкам из снимка)
    var reg=sn?taxReg(sn.taxReg||(sn.taxPct!=null?N(sn.taxPct):0)):taxReg(st().taxReg);
    var inVat=(d.purchase||[]).reduce(function(s,x){return s+(lineVat(x)?N(x.cost)*(N(x.qty)||0):0);},0)+(d.other||[]).reduce(function(s,x){return s+(lineVat(x)?N(x.amount):0);},0);
    var tc=taxCalc(reg,{base:taxBase,rev:revenue,costs:commission+purchase+materials+other+transport+delivery+masterTotal,inCost:purchase+materials,inVat:inVat,kind:q.client&&q.client.kind});
    var taxAuto=tc.tax,tax=d.tax!=null&&d.tax!==''?N(d.tax):taxAuto;
    var costs=commission+purchase+materials+tax+other+transport+delivery+masterTotal;
    var jp=payByJob(jobs,sn,masters,mDate);
    var c={num:String(q.num),q:q,revenue:revenue,paid:paid,debt:revenue-paid,commission:commission,byMethod:order.map(function(k){return byMethod[k];}),taxBase:taxBase,purchase:purchase,materials:materials,
      tax:tax,taxAuto:taxAuto,taxLines:tc.lines,taxMode:reg.mode,other:other,transport:transport,delivery:delivery,masters:masters,masterTotal:masterTotal,costs:costs,
      profit:revenue-costs,jobs:jobs,montageDate:mDate,month:mDate?mDate.slice(0,7):'',closed:!!(f&&f.closed),hasFin:!!f,
      manager:String(q.responsible_name||'').trim(),fixed:!!sn,jobPays:jp};
    c.parts=dealParts(q,f,c,live);
    return c;
  }
  // ЗП мастеров по выездам: в зарплату месяца, когда был выезд (решение владельца 14.12.2026).
  // Ручная сумма директора по мастеру делится между его выездами по ставкам (или вся — на его последний выезд).
  function payByJob(jobs,sn,masters,mDate){
    var jp;
    if(sn)jp=Array.isArray(sn.jobs)?sn.jobs.map(function(x){return {id:String(x.id),date:String(x.dt||''),name:String(x.m||''),pay:N(x.p)};}):null;
    else jp=jobs.map(jobPay).filter(Boolean);
    if(!jp)return masters.map(function(m){return {id:'',date:mDate,name:m.name,pay:m.pay};}); // старый снимок без выездов — весь в месяц монтажа
    masters.forEach(function(m){
      if(m.manual==null)return;
      var mine=jp.filter(function(x){return x.name===m.name;}),auto=mine.reduce(function(s,x){return s+x.pay;},0);
      if(auto>0)mine.forEach(function(x){x.pay=x.pay*m.manual/auto;});
      else{mine.forEach(function(x){x.pay=0;});
        var last=mine.slice().sort(function(a,b){return String(b.date).localeCompare(String(a.date));})[0];
        if(last)last.pay=m.manual;else jp.push({id:'',date:mDate,name:m.name,pay:m.manual});}
    });
    return jp;
  }
  // Части сделки: сумма (позиции этапа после скидки), выезды, месяц, ЗП мастеров, доля расходов, оплачено, закрыта ли.
  // Закуп оборудования — в часть «Оборудование», остальные расходы — по доле суммы. Оплаты закрывают части по порядку.
  // Закрытый этап считается по снимку базы (f.snap.parts[ключ], kp_close_deal_finance с p_part).
  function dealParts(q,f,c,live){
    var ps=partsOf(q),single=ps.length===1&&ps[0].key==='all',sp=(!live&&f&&f.snap&&f.snap.parts)||{};
    var mj=c.jobs.filter(function(j){return !NOT_MONTAGE[j.visitType];});
    var byId={};c.jobs.forEach(function(j){byId[String(j.id)]=j;});
    var revSum=0;
    ps.forEach(function(p){
      p.jobs=single?mj:mj.filter(function(j){var s=jobStages(j);return !s||s.indexOf(p.idx)>-1;});
      p.done=p.jobs.some(jobDone);
      p.date=single?c.montageDate:montageDate(p.jobs);
      p.rev=single?c.revenue:p.rev0;revSum+=p.rev;
      p.masterPay=0;p.masters={};
    });
    if(!single&&c.fixed&&revSum>0)ps.forEach(function(p){p.rev=p.rev*c.revenue/revSum;}); // вся сделка закрыта старым снимком
    revSum=ps.reduce(function(s,p){return s+p.rev;},0);
    c.jobPays.forEach(function(x){
      var j=byId[x.id],s=j?jobStages(j):null,list=single||!s?ps:ps.filter(function(p){return s.indexOf(p.idx)>-1;});
      if(!list.length)list=ps;
      var t=list.reduce(function(a,p){return a+p.rev;},0);
      list.forEach(function(p){var a=t>0?x.pay*p.rev/t:x.pay/list.length;p.masterPay+=a;p.masters[x.name]=(p.masters[x.name]||0)+a;});
    });
    var eq=ps.filter(function(p){return p.idx===-1;})[0],rest=c.costs-c.masterTotal-(eq?c.purchase:0);
    ps.forEach(function(p){p.costs=(revSum>0?rest*p.rev/revSum:rest/ps.length)+(p===eq?c.purchase:0)+p.masterPay;});
    // закрытые этапы — по снимку
    ps.forEach(function(p){
      var s=sp[p.key];p.closed=c.closed||!!s;p.closedAt=s&&s.at||'';p.closedBy=s&&s.by||'';
      if(s){p.costs+=-p.masterPay+N(s.pay);p.rev=N(s.revenue);p.masterPay=N(s.pay);p.masters=s.masters||{};p.date=String(s.mdate||p.date||'');}
      p.profit=p.rev-p.costs;p.month=p.date?String(p.date).slice(0,7):'';
    });
    var left=c.paid;
    ps.slice().sort(function(a,b){return String(a.date||'9999').localeCompare(String(b.date||'9999'));}).forEach(function(p){p.paid=Math.max(0,Math.min(p.rev,left));left-=p.paid;});
    return ps;
  }
  // Что изменилось после закрытия: null — ничего (или директор решил «оставить как было» при тех же цифрах)
  function drift(q,f){
    if(!f||!f.closed||!f.snap)return null;
    var a=compute(q,f),b=compute(q,f,true),ch=[];
    [['revenue','Сумма сделки'],['masterTotal','Зарплата мастеров'],['tax','Налог'],['commission','Комиссия за оплату'],['profit','Прибыль']].forEach(function(k){
      if(Math.abs(a[k[0]]-b[k[0]])>0.5)ch.push({l:k[1],a:a[k[0]],b:b[k[0]]});});
    if(a.month!==b.month)ch.push({l:'Месяц в «Итогах»',a:a.month,b:b.month,m:true});
    if(!ch.length)return null;
    var sig=JSON.stringify([Math.round(b.revenue),Math.round(b.masterTotal),Math.round(b.tax),Math.round(b.commission),b.month]);
    if(f.snap.keep&&f.snap.keep.sig===sig)return null;
    return {ch:ch,sig:sig};
  }

  /* ── «Настройки» → «Оплата и налог»: режим налога и ставки ── */
  // Ставки по умолчанию и подсказки — с сайта ФНС (nalog.gov.ru, npd.nalog.ru), проверено 14.12.2026. Компания вписывает свои (регион может снизить УСН).
  var TAX_FIELDS={
    usn6:[['usn','Ставка УСН, %',6,'6% — общая ставка; закон региона может снизить до 1%'],['staff','ИП: есть наёмные работники',null,'']],
    usn15:[['usn','Ставка УСН, %',15,'15% — общая ставка; закон региона может установить от 5 до 15%'],['usnMin','Минимальный налог, % от доходов за год',1,'1% — если за год налог меньше, платится минимальный']],
    usnvat:[['usn','Ставка УСН, %',6,'6% «доходы»'],['vat','Ставка НДС, %',5,'5% — доходы в 2026 от 20 до 272,5 млн ₽; 7% — от 272,5 до 490,5 млн ₽. Входящий НДС к вычету не принимается']],
    osno:[['vatOsno','Ставка НДС, %',22,'22% — общая ставка (10% — льготные товары). Входящий НДС к вычету — по поставщикам с галочкой «Работает с НДС» («Закупки» → «Поставщики»)'],['profit','Налог на прибыль (ООО), %',25,'25% — общая ставка'],['ndfl','НДФЛ ИП',null,''],['ipExp','Расходы ИП',null,'']],
    npd:[['npdFiz','С частных лиц, %',4,'4% — с доходов от физических лиц'],['npdOrg','С ИП и компаний, %',6,'6% — с доходов от ИП и юрлиц'],['npdLimit','Лимит дохода за год, ₽',2400000,'2,4 млн ₽ — сверх лимита режим НПД применять нельзя']],
    psn:[['patent','Стоимость патента за год, ₽','','Сумма из расчёта патента (6% от потенциального дохода по закону региона). В сделках налог 0'],['patentFrom','Патент действует с',null,''],['patentTo','по',null,'']],
    none:[]
  };
  var _trMode='usn6',_trVals={};
  function trRender(){
    var box=document.getElementById('taxRegBox');if(!box)return;
    var f=TAX_FIELDS[_trMode]||[];
    box.innerHTML='<div class="tax-reg-h">Налог</div><div class="field"><label for="trMode">Режим налога</label><select id="trMode">'+
      Object.keys(TAX_MODES).map(function(k){return '<option value="'+k+'"'+(k===_trMode?' selected':'')+'>'+E(TAX_MODES[k])+'</option>';}).join('')+'</select></div>'+
      '<div class="tax-reg-f">'+f.map(function(x){
        var v=_trVals[x[0]];
        if(x[0]==='staff')return '<label class="res-check tax-reg-wide"><input type="checkbox" data-tr="staff"'+(v===false?'':' checked')+'/> ИП: есть наёмные работники — налог уменьшается на страховые взносы не больше чем на 50% (без работников — на всю сумму взносов, ст. 346.21 НК)</label>';
        if(x[0]==='ndfl'){var sc=Array.isArray(v)&&v.length?v:NDFL_DEF;
          return '<div class="tax-reg-wide tax-ndfl"><div class="tax-reg-sub">ИП: НДФЛ по шкале — доход за год нарастающим итогом (ст. 224 НК)</div><div id="trNdfl">'+sc.map(ndflRow).join('')+'</div>'+
            '<div class="tax-reg-hint">С 2025 года: 13% до 2,4 млн ₽, 15% — до 5 млн, 18% — до 20 млн, 20% — до 50 млн, 22% — свыше. Ставка выше порога — только с превышения. Последняя строка без суммы — «свыше».</div></div>';}
        if(x[0]==='ipExp')return '<div class="field tax-reg-wide"><label for="trIpExp">ИП: расходы для НДФЛ (ст. 221 НК)</label><select id="trIpExp" data-tr="ipExp"><option value="fact"'+(v!=='norm'?' selected':'')+'>по документам — фактические расходы</option><option value="norm"'+(v==='norm'?' selected':'')+'>20% от дохода — если документов нет</option></select><div class="tax-reg-hint">Совмещать нельзя. Декларация 3-НДФЛ — до 30 апреля следующего года.</div></div>';
        if(x[0]==='patentFrom'||x[0]==='patentTo')return '<div class="field"><label>'+E(x[1])+'</label><input type="date" data-tr="'+x[0]+'" value="'+E(v||'')+'"/></div>';
        return '<div class="field"><label>'+E(x[1])+'</label><input type="number" min="0" step="'+(x[0]==='npdLimit'||x[0]==='patent'?'1':'0.1')+'" data-tr="'+x[0]+'" value="'+E(v==null?'':v)+'" placeholder="'+E(x[2]==null?'':x[2])+'"/>'+(x[3]?'<div class="tax-reg-hint">'+E(x[3])+'</div>':'')+'</div>';
      }).join('')+'</div>'+
      '<div class="settings-note tax-reg-note">Ставки по умолчанию — с сайта ФНС (проверено 14.12.2026). Пустое поле — берётся ставка по умолчанию. Режим и ставки, которые действуют у вас, уточните у бухгалтера. Закрытые сделки считаются по режиму на момент закрытия.</div>';
    var s=document.getElementById('trMode');if(s)s.onchange=function(){trCollect();_trMode=this.value;trRender();};
  }
  function ndflRow(t){return '<div class="tax-ndfl-row"><span>до</span><input type="number" min="0" step="1" data-nd="upTo" value="'+E(t.upTo==null?'':t.upTo)+'" placeholder="свыше" aria-label="Порог дохода, ₽"/><span>₽ —</span><input type="number" min="0" max="100" step="0.1" data-nd="pct" value="'+E(t.pct==null?'':t.pct)+'" aria-label="Ставка, %"/><span>%</span></div>';}
  function trCollect(){
    document.querySelectorAll('#taxRegBox [data-tr]').forEach(function(el){var k=el.getAttribute('data-tr');_trVals[k]=el.type==='checkbox'?el.checked:(el.tagName==='SELECT'||el.type==='date'?el.value:(el.value===''?'':Math.max(0,N(el.value))));});
    var nd=document.getElementById('trNdfl');
    if(nd)_trVals.ndfl=[].map.call(nd.querySelectorAll('.tax-ndfl-row'),function(r){var u=r.querySelector('[data-nd="upTo"]').value,p=r.querySelector('[data-nd="pct"]').value;return {upTo:u===''?'':Math.max(0,N(u)),pct:p===''?'':Math.max(0,N(p))};}).filter(function(t){return t.pct!=='';});
  }
  window.kpTaxRegFill=function(s){var r=taxReg(s&&s.taxReg?s.taxReg:(s&&s.taxPercent!=null?N(s.taxPercent):0));_trMode=TAX_MODES[r.mode]?r.mode:'usn6';_trVals=Object.assign({},r);delete _trVals.mode;if(!(s&&s.taxReg)&&!N(s&&s.taxPercent))_trVals.usn='';trRender();};
  window.kpTaxRegRead=function(){trCollect();var o={mode:_trMode};(TAX_FIELDS[_trMode]||[]).forEach(function(x){var v=_trVals[x[0]];if(v!==''&&v!=null)o[x[0]]=v;});return o;};
  window.kpTaxRegPct=function(){var r=window.kpTaxRegRead();return r.mode==='usn6'||r.mode==='usn15'||r.mode==='usnvat'?(r.usn!=null?N(r.usn):(r.mode==='usn15'?15:6)):0;};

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
      if(!sups)await loadSups();
      return true;
    })();
    return finLoading;
  }
  function payload(d){var c=JSON.parse(JSON.stringify(d||{}));delete c.materials;delete c.revenue;return c;}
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
      var mv=(res.data&&res.data.moved)||[],my=Array.isArray(c.f.data.jobIds)?c.f.data.jobIds.map(String):[];
      mv.forEach(function(n){var o=fins[String(n)];if(o&&o.data&&Array.isArray(o.data.jobIds))o.data.jobIds=o.data.jobIds.filter(function(x){return my.indexOf(String(x))<0;});});
      ownCache=null;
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
    await loadSups();
    if(!ok){document.getElementById('finInner').innerHTML='<div class="wh-empty">Не удалось загрузить финансы. Проверьте интернет.</div>';return;}
    if(!moneyAll&&String(q.responsible_name||'').trim()!==String((window.currentEmployeeData&&currentEmployeeData.name)||'').trim()){
      document.getElementById('finInner').innerHTML='<div class="wh-empty">Финансы чужой сделки вам закрыты: директор открыл вам деньги только по вашим сделкам.</div><div class="lead-btns" style="justify-content:center"><button class="btn btn-ghost btn-sm" data-kp-click="closeDealFinance()">Закрыть</button></div>';return;
    }
    var f=fins[String(q.num)]||{data:{},closed:false};
    f.data=f.data||{};
    var synced=!f.closed&&syncPurchase(q,f);
    cur={num:String(q.num),q:q,f:f};pickerOpen=false;linkOpen=false;
    render();
    if((!fins[cur.num]||synced)&&!f.closed)scheduleSave();
  }
  // поставщики для строк расходов (дата оплаты и поставщик — для налога: УСН признаёт расход после оплаты, ст. 346.17 НК)
  var sups=null;
  async function loadSups(){
    try{var r=await sb.rpc('kp_supplier_names',rpcAuthParams());if(r&&r.data&&r.data.ok)sups=r.data.list||[];}catch(e){}
    if(!sups)sups=[];
  }
  function lineVat(x){var s=x&&x.sup?supById(x.sup):null;return !!(s&&s.vat&&x.sf!==false);}
  function supById(id){return (sups||[]).filter(function(s){return String(s.id)===String(id);})[0]||null;}
  function acctRow(list,i,x){
    var s=supById(x.sup),dis=canEdit()?'':' disabled';
    return '<div class="fin-acct"><select class="fin-in" data-list="'+list+'" data-i="'+i+'" data-k="sup" data-kp-change="finAcct(this)" aria-label="Поставщик"'+dis+'>'+
      '<option value="">Поставщик — не указан</option>'+(sups||[]).map(function(o){return '<option value="'+E(o.id)+'"'+(String(o.id)===String(x.sup||'')?' selected':'')+'>'+E(o.name)+'</option>';}).join('')+'</select>'+
      '<label class="fin-acct-d"><span>Оплачено</span><input class="fin-in" type="date" value="'+E(x.paidAt||'')+'" data-list="'+list+'" data-i="'+i+'" data-k="paidAt" data-kp-change="finAcct(this)"'+dis+'/></label>'+
      (s&&s.vat?'<label class="res-check fin-acct-sf"><input type="checkbox" data-list="'+list+'" data-i="'+i+'" data-k="sf" data-kp-change="finAcct(this)"'+(x.sf===false?'':' checked')+dis+'/> Счёт-фактура получена</label>':'')+'</div>';
  }
  var acctBusy=Promise.resolve();
  function finAcct(el){
    if(!cur)return;
    var list=el.getAttribute('data-list'),i=+el.getAttribute('data-i'),k=el.getAttribute('data-k'),x=(cur.f.data[list]||[])[i];if(!x)return;
    var v=k==='sf'?el.checked:el.value;
    if(k==='sf'){if(v)delete x.sf;else x.sf=false;}else if(v===''){delete x[k];}else x[k]=k==='sup'?+v:v;
    if(k==='sup')render();
    if(!cur.f.closed){scheduleSave();return;}
    // закрытые финансы: дату оплаты, поставщика и счёт-фактуру можно дописать — на суммы они не влияют
    var num=cur.num,line={list:list,i:i,sup:x.sup||null,paidAt:x.paidAt||'',sf:x.sf!==false};
    acctBusy=acctBusy.then(async function(){
      setStatus('Сохраняю…');
      var r=await sb.rpc('kp_fin_acct_set',Object.assign(rpcAuthParams(),{p_num:num,p_lines:[line]}));
      var d=r&&r.data;
      if(!d||d.ok===false){setStatus((d&&d.message)||'Не сохранилось',true);toast((d&&d.message)||'Не сохранилось','error');}else setStatus('Сохранено');
    });
  }
  function closeDealFinance(){
    if(saveTimer){clearTimeout(saveTimer);saveTimer=null;saveNow();}
    var ov=document.getElementById('finModal');if(ov)ov.style.display='none';
    cur=null;
  }
  function setStatus(t,err){var el=document.getElementById('finStatus');if(el){el.textContent=t;el.classList.toggle('fin-err',!!err);}}

  function inp(path,val,attrs,cls){return '<input class="fin-in'+(cls?' '+cls:'')+'" '+(attrs||'')+' value="'+E(val==null?'':val)+'" data-path="'+path+'" data-kp-input="finSet(this)"'+(cur.f.closed?' disabled':'')+'/>';}
  function money0(path,val,ph){return inp(path,val,'type="number" inputmode="decimal" min="0" step="1" placeholder="'+E(ph==null?'0':ph)+'"');}

  function render(){
    var box=document.getElementById('finInner');if(!box||!cur)return;
    var q=cur.q,f=cur.f,d=f.data,c=compute(q,f),ro=f.closed;
    var addr=(q.client&&q.client.addr)||q.clientAddress||'';
    var methods=payMethods();
    var mOpts=function(sel){return '<option value="">—</option>'+methods.map(function(m){return '<option'+(m.name===sel?' selected':'')+'>'+E(m.name)+'</option>';}).join('')+(sel&&!methods.some(function(m){return m.name===sel;})?'<option selected>'+E(sel)+'</option>':'');};
    var del=function(list,i){return ro?'':'<button class="fin-x" data-kp-click="finDel(\''+kpJs(list)+'\','+i+')" aria-label="Удалить">×</button>';};

    var pays=(d.payments||[]).map(function(p,i){
      return '<div class="fin-pay">'+inp('payments.'+i+'.date',p.date,'type="date"')+
        '<select class="fin-in" data-path="payments.'+i+'.kind" data-kp-change="finSet(this)"'+(ro?' disabled':'')+'>'+Object.keys(KIND).map(function(k){return '<option value="'+k+'"'+(p.kind===k?' selected':'')+'>'+KIND[k]+'</option>';}).join('')+'</select>'+
        '<select class="fin-in" data-path="payments.'+i+'.method" data-kp-change="finSet(this)"'+(ro?' disabled':'')+'>'+mOpts(p.method)+'</select>'+
        money0('payments.'+i+'.amount',p.amount)+del('payments',i)+'</div>';
    }).join('');
    var debt=c.debt>0.5?'<div class="fin-row fin-strong"><span class="fin-neg">Клиент должен ещё</span><span class="fin-neg">'+money(c.debt)+'</span></div>'
      :c.debt<-0.5?'<div class="fin-row fin-strong"><span>Переплата</span><span>'+money(-c.debt)+'</span></div>'
      :'<div class="fin-row fin-strong"><span class="fin-pos">Оплачено полностью</span><span class="fin-pos">'+money(c.paid)+'</span></div>';

    var purch=(d.purchase||[]).map(function(x,i){
      if(N(x.qty)<=0&&N(x.whQty)>0)return '<div class="fin-muted fin-small fin-pdone">'+E(x.name)+' — '+N(x.whQty)+' шт. взято со склада, расход учтён в «Материалах со склада».</div>';
      if(x.kp)return '<div class="fin-line fin-pline">'+inp('purchase.'+i+'.name',x.name,'readonly title="Из КП — меняется в самом КП"')+
        inp('purchase.'+i+'.qty',x.qty,'type="number" readonly title="Количество из КП"','fin-qty')+
        money0('purchase.'+i+'.cost',x.cost)+'</div>'+(N(x.cost)>0&&N(x.qty)>0?acctRow('purchase',i,x):'')+
        (N(x.whQty)>0?'<div class="fin-muted fin-small">'+N(x.whQty)+' шт. взято со склада — расход учтён в «Материалах со склада».</div>':'');
      return '<div class="fin-line fin-pline">'+inp('purchase.'+i+'.name',x.name,'placeholder="Наименование" maxlength="120"')+
        inp('purchase.'+i+'.qty',x.qty,'type="number" min="0" step="1" title="Кол-во"','fin-qty')+
        money0('purchase.'+i+'.cost',x.cost)+del('purchase',i)+'</div>'+(N(x.cost)>0&&N(x.qty)>0?acctRow('purchase',i,x):'')+
        (N(x.whQty)>0?'<div class="fin-muted fin-small">'+N(x.whQty)+' шт. взято со склада — расход учтён в «Материалах со склада».</div>':'');
    }).join('');
    var gifts=d.giftIds||[];
    var mats=(d.materials||[]).map(function(x){
      var g=gifts.indexOf(String(x.whId))>-1;
      return '<div class="fin-row"><span>'+(g?'<span class="fin-pill">подарок</span> ':'')+E(x.name)+' × '+N(x.qty)+lotsTxt(x)+'</span><span class="fin-row-r">'+money(x.sum!=null?N(x.sum):N(x.cost)*N(x.qty))+
        (ro||!canWriteoff()?'':' <button class="fin-link" data-kp-click="finGift(\''+kpJs(x.whId)+'\')">'+(g?'не подарок':'подарок')+'</button> <button class="fin-link" data-kp-click="finReturn(\''+kpJs(x.whId)+'\')" title="Вернуть 1 шт. на склад">вернуть 1</button>')+'</span></div>';
    }).join('');
    var picker='';
    if(pickerOpen&&!ro){
      var wh=(window._whItems||[]).filter(function(w){return N(w.q)>0;});
      picker='<div class="fin-picker">'+(wh.length?'<select class="fin-in" id="finWhSel" data-kp-change="finWhLinkFill()">'+wh.map(function(w){return '<option value="'+E(w.id)+'">'+E(w.n)+' — '+N(w.q)+' шт. · '+money(nextPrice(w))+'</option>';}).join('')+'</select>'+
        '<input class="fin-in fin-qty" id="finWhQty" type="number" min="1" step="1" value="1"/><button class="btn btn-primary btn-sm" data-kp-click="finWriteoff()">Списать</button>':'<span class="fin-muted">На складе нет остатков</span>')+
        '<button class="btn btn-ghost btn-sm" data-kp-click="finPicker(false)">Отмена</button>'+
        (wh.length?'<div class="fin-wo-warn" id="finWoWarn" hidden></div>':'')+(wh.length?'<div class="fin-link-row" id="finWhLinkRow" hidden><label class="fin-small" for="finWhLink">Это тот же товар, что в закупе?</label><select class="fin-in" id="finWhLink"></select></div>':'')+'</div>';
    }
    if(pickerOpen&&!ro)setTimeout(finWhLinkFill,0);
    var others=(d.other||[]).map(function(x,i){
      return '<div class="fin-line">'+inp('other.'+i+'.name',x.name,'placeholder="Расход" maxlength="80"')+money0('other.'+i+'.amount',x.amount)+del('other',i)+'</div>'+(N(x.amount)>0?acctRow('other',i,x):'');
    }).join('');

    var jobsHtml=c.jobs.length?c.jobs.map(function(j){
      return '<div class="fin-row"><span>'+fmtDate(j.date)+' · '+E(VISIT[j.visitType]||'Выезд')+' · '+E(j.assigned_master||'мастер не назначен')+'</span>'+
        (ro?'':'<button class="fin-link" data-kp-click="finUnlink(\''+kpJs(j.id)+'\')">отвязать</button>')+'</div>';
    }).join(''):'<div class="fin-warn">Монтажа нет — сделка не попадёт в «Итоги», пока не будет монтажа в графике.</div>';
    var linkHtml='',myIds=c.jobs.map(function(j){return String(j.id);}),phc=qPhone(q);
    // выезды клиента без номера КП, когда КП у клиента несколько: сами никуда не попадают — менеджер выбирает сделку
    var loose=(!ro&&phc.length>=10&&phoneNums(phc).length>1)?jobsAll().filter(function(j){
      return phoneJob(j)&&digits(j.phone)===phc&&!owners().tk[String(j.id)]&&myIds.indexOf(String(j.id))<0;}):[];
    if(loose.length)linkHtml+='<div class="fin-loose"><div class="fin-small">У клиента несколько сделок, а '+(loose.length>1?'эти выезды':'этот выезд')+' без номера КП — программа не знает, к какой сделке '+(loose.length>1?'они относятся':'он относится')+'. Если сюда — привяжите:</div>'+
      loose.map(function(j){return '<div class="fin-row"><span>'+fmtDate(j.date)+' · '+E(VISIT[j.visitType]||'Выезд')+' · '+E(j.assigned_master||'мастер не назначен')+'</span><button class="fin-link" data-job-id="'+E(j.id)+'" data-kp-click="finLinkJob(this.dataset.jobId)">привязать сюда</button></div>';}).join('')+'</div>';
    if(linkOpen&&!ro){
      var cand=jobsAll().filter(function(j){return myIds.indexOf(String(j.id))<0;}).sort(function(a,b){
        var ma=phc.length>=10&&digits(a.phone)===phc?1:0,mb=phc.length>=10&&digits(b.phone)===phc?1:0;
        return (mb-ma)||String(b.date).localeCompare(String(a.date));}).slice(0,60);
      linkHtml+='<div class="fin-picker">'+(cand.length?'<select class="fin-in" id="finJobSel" data-kp-change="finLinkHint()">'+cand.map(function(j){var o=jobOwner(j);return '<option value="'+E(j.id)+'">'+fmtDate(j.date)+' · '+E(j.clientName||'')+' · '+E(VISIT[j.visitType]||'')+(o?' · в сделке '+E(o):'')+'</option>';}).join('')+'</select><button class="btn btn-primary btn-sm" id="finLinkBtn" data-kp-click="finLink()">Привязать</button>':'<span class="fin-muted">В графике нет других выездов</span>')+
        '<button class="btn btn-ghost btn-sm" data-kp-click="finLinkOpen(false)">Отмена</button><div class="fin-wo-warn" id="finLinkWarn" hidden></div></div>';
      setTimeout(finLinkHint,0);
    }
    var mastersHtml=c.masters.length?c.masters.map(function(m){
      var man=m.manual!=null;
      return '<div class="fin-master"><div class="fin-row"><span><b>'+E(m.name)+'</b>'+(man?' <span class="fin-pill">правка</span>':'')+'</span>'+
        '<span class="fin-row-r">'+(man?'<s class="fin-muted">'+money(m.auto)+'</s> ':'')+'<input class="fin-in fin-pay-in" type="number" min="0" step="1" placeholder="'+Math.round(m.auto)+'" value="'+(man?m.manual:'')+'" data-master="'+E(m.name)+'" data-kp-input="finMaster(this)"'+(ro?' disabled':'')+' aria-label="ЗП '+E(m.name)+'"/></span></div>'+
        (m.fixed?'<div class="fin-muted fin-small">Зафиксировано при закрытии финансов.</div>':m.lines.length?'<div class="fin-muted fin-small">По ставкам: '+E(m.lines.join(' · '))+'</div>':'<div class="fin-muted fin-small">Ставок в каталоге для этих работ нет — впишите сумму вручную.</div>')+'</div>';
    }).join(''):'<div class="fin-muted fin-small">Мастер появится, когда в привязанном монтаже назначен мастер.</div>';

    var head='<div class="wh-op-header"><div><div class="wh-op-title" id="finTitle">Финансы · КП '+E(q.num)+' · '+E(q.clientName||'Клиент')+'</div>'+
      '<div class="wh-op-sub">'+E([addr,q.responsible_name?'менеджер '+q.responsible_name:'',c.montageDate?'монтаж '+fmtDate(c.montageDate):''].filter(Boolean).join(' · '))+'</div></div>'+
      '<button class="emp-modal-close" data-kp-click="closeDealFinance()" aria-label="Закрыть"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><line x1="2" y1="2" x2="14" y2="14"/><line x1="14" y1="2" x2="2" y2="14"/></svg></button></div>';
    var closedNote=ro?'<div class="fin-closed">Финансы закрыты'+(f.closed_by?' · '+E(f.closed_by):'')+(f.closed_at?' · '+new Date(f.closed_at).toLocaleDateString('ru-RU'):'')+'. Итог зафиксирован: изменить может только директор или администратор, открыв их заново.</div>':'';
    var dr=ro?drift(q,f):null;
    if(dr)closedNote+='<div class="fin-drift"><b>Изменилось после закрытия.</b> В «Итогах» и зарплате пока считается то, что было при закрытии.'+
      dr.ch.map(function(x){return '<div class="fin-row fin-small"><span>'+E(x.l)+'</span><span>'+(x.m?E(mName(x.a))+' → '+E(mName(x.b)):money(x.a)+' → '+money(x.b))+'</span></div>';}).join('')+
      (canReopen?'<div class="fin-drift-b"><button class="btn btn-primary btn-sm" data-kp-click="finRecalc()">Пересчитать</button><button class="btn btn-ghost btn-sm" data-kp-click="finKeep()">Оставить как было</button></div>'
        :'<div class="fin-muted fin-small">Пересчитать или оставить решает директор или администратор.</div>')+'</div>';
    var partsHtml='';
    if(c.parts.length>1){   // этапы сделки: у каждого свой месяц, ЗП и закрытие (решение владельца 14.12.2026)
      partsHtml='<div class="fin-parts"><h4>Этапы сделки</h4><div class="res-table-wrap"><table class="wh-tbl fin-parts-tbl"><thead><tr><th>Этап</th><th class="ta-r">Сумма</th><th>Выезд</th><th class="ta-r">ЗП мастеров</th><th class="ta-r">Оплачено</th><th>Финансы</th><th></th></tr></thead><tbody>'+
        c.parts.map(function(p){
          var j=p.jobs.slice().sort(function(a,b){return String(b.date).localeCompare(String(a.date));})[0];
          var jt=j?fmtDate(j.date)+(j.assigned_master?' · '+E(j.assigned_master):'')+(jobDone(j)?' ✓':''):'<span class="fin-muted">не назначен</span>';
          var stt=p.closed?'<span class="res-badge res-badge-ok">закрыто</span>':p.done?'<span class="res-badge">выполнен</span>':'<span class="res-badge res-badge-warn">ждёт выезда</span>';
          var btn=ro?'':p.closed?(canReopen?'<button class="fin-link" data-part="'+E(p.key)+'" data-kp-click="finClosePart(this.dataset.part,false)">открыть заново</button>':'')
            :'<button class="btn btn-primary btn-sm" data-part="'+E(p.key)+'" data-kp-click="finClosePart(this.dataset.part,true)"'+(p.done?'':' disabled title="Сначала выезд по этому этапу с «Готово»"')+'>Закрыть этап</button>';
          return '<tr><td>'+E(p.name)+'</td><td class="ta-r">'+money(p.rev)+'</td><td>'+jt+'</td><td class="ta-r">'+money(p.masterPay)+'</td><td class="ta-r">'+money(p.paid)+'</td><td>'+stt+'</td><td class="ta-r">'+btn+'</td></tr>';
        }).join('')+'</tbody></table></div><div class="fin-muted fin-small">Каждый этап идёт в «Итоги» и зарплату своего месяца. Оплаты закрывают этапы по порядку. Закрытый этап больше не меняется; закрыты все — закрыта вся сделка.</div></div>';
    }
    var noMethods=!methods.length?'<div class="fin-muted fin-small">Способы оплаты и комиссии задаются в «Настройках» → «Оплата и налог».</div>':'';

    box.innerHTML=head+closedNote+partsHtml+
    '<div class="fin-grid">'+
      '<section class="fin-col"><h4>Деньги от клиента</h4>'+
        '<div class="fin-row fin-strong"><span>Сумма сделки</span><span>'+money(c.revenue)+'</span></div>'+
        '<div class="fin-muted fin-small">'+(c.fixed?'Зафиксирована при закрытии финансов.':'Из КП. Округлить или уступить — скидкой в КП, тогда сумма везде будет одна.')+'</div>'+
        '<div class="fin-sub">Оплаты</div>'+(pays||'<div class="fin-muted fin-small">Оплат пока нет</div>')+
        (ro?'':'<div class="fin-muted fin-small">Клиент платит частями разными способами — например часть наличными, часть картой — добавьте строку на каждую часть. Новая строка сразу предлагает оставшуюся сумму.</div>')+
        (ro?'':'<button class="fin-link fin-add" data-kp-click="finAdd(\'payments\')">+ Добавить оплату</button>')+noMethods+
        '<div class="fin-sep"></div>'+debt+
        (c.byMethod.length>1||c.commission?c.byMethod.map(function(m){return '<div class="fin-row fin-small"><span class="fin-muted">'+E(m.name)+(m.taxed?'':' · без налога')+'</span><span>'+money(m.amount)+(m.commission?' · комиссия '+money(m.commission):'')+'</span></div>';}).join(''):'')+
        (c.commission?'<div class="fin-row"><span class="fin-muted">Комиссия за оплату, всего</span><span>'+money(c.commission)+'</span></div>':'')+
      '</section>'+
      '<section class="fin-col"><h4>Расходы сделки</h4>'+
        '<div class="fin-sub">Закуп оборудования <span class="fin-muted">(кол-во · цена закупки)</span></div>'+
        ((d.purchase||[]).some(function(x){return x.kp;})?'<div class="fin-muted fin-small">Оборудование и количество — из КП, цену закупки можно поправить.</div>':'')+(purch||'<div class="fin-muted fin-small">В КП нет оборудования</div>')+
        (ro?'':'<button class="fin-link fin-add" data-kp-click="finAdd(\'purchase\')">+ Строка закупа</button>')+
        ((d.purchase||[]).some(function(x){return N(x.cost)>0&&N(x.qty)>0;})?'<div class="fin-muted fin-small">«Оплачено» — когда заплатили поставщику: для налога расход на оборудование клиента считается после оплаты поставщику и продажи клиенту (ст. 346.17 НК). Заказ через «Закупки» заполняет это сам.</div>':'')+
        '<div class="fin-sub">Материалы и подарки со склада</div>'+(mats||'<div class="fin-muted fin-small">Ничего не списано</div>')+picker+
        (ro||pickerOpen?'':(canWriteoff()?'<button class="fin-link fin-add" data-kp-click="finPicker(true)">+ Списать со склада</button>':'<div class="fin-muted fin-small">Списывают менеджер, директор, администратор</div>'))+
        '<div class="fin-sub">Прочее</div>'+
        '<div class="fin-line"><span class="fin-lbl2">Бензин и машина</span>'+money0('transport',d.transport)+'</div>'+
        '<div class="fin-line"><span class="fin-lbl2">Доставка</span>'+money0('delivery',d.delivery)+'</div>'+
        '<div class="fin-line"><span class="fin-lbl2">Налог · '+E(TAX_MODES[c.taxMode]||'')+'</span>'+money0('tax',d.tax,Math.round(c.taxAuto))+'</div>'+
        (c.taxLines.length?'<div class="fin-tax-lines">'+c.taxLines.map(function(x){return '<div class="fin-row fin-small"><span class="fin-muted">'+E(x.l)+'</span><span class="fin-muted">'+money(x.v)+'</span></div>';}).join('')+'</div>':'')+
        others+(ro?'':'<button class="fin-link fin-add" data-kp-click="finAdd(\'other\')">+ Другой расход</button>')+
      '</section>'+
      '<section class="fin-col"><h4>Монтаж и зарплата мастеров</h4>'+jobsHtml+linkHtml+
        (ro||linkOpen?'':'<button class="fin-link fin-add" data-kp-click="finLinkOpen(true)">+ Привязать выезд из графика</button>')+
        '<div class="fin-sep"></div>'+mastersHtml+
        '<div class="fin-profit"><div class="fin-muted fin-small">Прибыль сделки</div><div class="fin-profit-n '+(c.profit>=0?'fin-pos':'fin-neg')+'" id="finProfit">'+money(c.profit)+'</div>'+
        '<div class="fin-muted fin-small" id="finProfitSub">'+(c.revenue?Math.round(c.profit/c.revenue*100)+'% от суммы · ':'')+'расходы '+money(c.costs)+'</div></div>'+
      '</section>'+
    '</div>'+
    '<div class="fin-foot"><span class="fin-status" id="finStatus" aria-live="polite">'+(f.updated_by?'Изменил: '+E(f.updated_by):'')+'</span><div class="fin-actions">'+
      (ro?(canReopen?'<button class="btn btn-ghost" data-kp-click="finClose(false)">Открыть заново</button>':''):'<button class="btn btn-primary" data-kp-click="finClose(true)">Закрыть финансы</button>')+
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
      // дата — сегодня: по дате оплаты деньги попадают в месяц «Итогов» и «Главной» (поменять можно вручную)
      d.payments.push({date:today(),kind:d.payments.length?'rest':'pre',method:pm.length?pm[0].name:'',amount:left||''});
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
    render();finWhLinkFill();
  }
  async function writeoff(whId,qty){
    var my=cur;if(!my)return;   // карточку могут закрыть, пока ждём ответа
    var res=await sb.rpc('kp_deal_writeoff',Object.assign(rpcAuthParams(),{p_num:my.num,p_wh_id:String(whId),p_qty:qty}));
    var d=res.data||{};
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))||!d.ok){toast(d.message||'Не удалось — проверьте интернет','error');return false;}
    my.f.data.materials=d.materials||[];fins[my.num]=my.f;
    var w=(window._whItems||[]).filter(function(x){return String(x.id)===String(whId);})[0];
    if(w){w.q=d.warehouse_q;if(Array.isArray(d.warehouse_lots))w.lots=d.warehouse_lots;w.st=w.q===0?'out':w.q<=Math.ceil((w.max||0)*0.2)?'low':'ok';}
    if(typeof renderWarehousePage==='function'&&document.getElementById('wh-stat-count'))renderWarehousePage();
    return true;
  }
  // Списание со склада и «Закуп оборудования» — один товар не считаем дважды: если списанное — тот же товар, что строка
  // закупа (оборудование из КП), строка закупа уменьшается на списанное (whId/whQty — чтобы «вернуть» восстановило).
  function nm(x){return String(x||'').trim().toLowerCase().replace(/\s+/g,' ');}
  // «Закуп оборудования» = оборудование КП, пока финансы не закрыты: изменили КП — изменился закуп.
  // Строки из КП помечены kp:true; цену, вписанную руками, не трогаем; строки, добавленные руками, не трогаем.
  // Взятое со склада (whQty) из закупа вычитается — расход уже в «Материалах со склада».
  function kpEquip(q){var m={},order=[];(q.equipment||[]).forEach(function(e){if(!e||!e.name)return;var k=nm(e.name);if(!m[k]){m[k]={name:String(e.name).trim(),qty:0};order.push(k);}m[k].qty+=N(e.qty)||1;});return {m:m,order:order};}
  function syncPurchase(q,f){
    var d=f.data,before=JSON.stringify(d.purchase||[]),kp=kpEquip(q),list=(d.purchase||[]).slice();
    var ce=catalog().equipment||[],tt=typeof window.kpCatalogEquipmentTitle==='function'?window.kpCatalogEquipmentTitle:function(e){return e.name;};
    function catCost(n){var k=nm(n),hit=ce.filter(function(c){return nm(tt(c))===k||nm(c.name)===k;})[0];return hit?N(hit.cost):0;}
    if(!list.some(function(x){return x.kp;}))list.forEach(function(x){if(kp.m[nm(x.name)])x.kp=true;}); // старые строки: что совпало с КП — из КП
    var seen={};
    list=list.filter(function(x){
      if(!x.kp)return true;
      var k=nm(x.name),e=kp.m[k];
      if(!e||seen[k]){if(N(x.whQty)>0){x.qty=0;return true;}return false;} // убрали из КП — строку убрать (взятое со склада остаётся пометкой)
      seen[k]=true;x.qty=Math.max(0,e.qty-N(x.whQty));if(!N(x.cost))x.cost=catCost(x.name);return true;
    });
    kp.order.forEach(function(k){if(!seen[k]){var e=kp.m[k];list.push({name:e.name,qty:e.qty,cost:catCost(e.name),kp:true});}});
    d.purchase=list;d.purchaseInit=true;
    return JSON.stringify(list)!==before;
  }
  function lotsTxt(x){var l=(x.lots||[]).filter(function(o){return N(o.q)>0;});if(l.length<2)return '';
    return '<span class="fin-muted fin-small fin-lots">'+l.map(function(o){return N(o.q)+' × '+money(o.p);}).join(', ')+'</span>';}
  function nextPrice(w){var l=(w.lots||[]).filter(function(o){return N(o.q)>0;}),d=cur&&cur.num;var m=l.filter(function(o){return String(o.d||'')===String(d);})[0]||l.filter(function(o){return !o.d;})[0]||l[0];return m?N(m.p):N(w.price);}
  function linkCands(whId){
    var w=(window._whItems||[]).filter(function(x){return String(x.id)===String(whId);})[0],d=cur&&cur.f.data||{};
    var lines=(d.purchase||[]).map(function(x,i){return {i:i,x:x};}).filter(function(o){return N(o.x.qty)>0&&o.x.name;});
    var exact=w?lines.filter(function(o){return nm(o.x.name)===nm(w.n);}):[];
    return {w:w,lines:lines,exact:exact};
  }
  function finWhLinkFill(){
    var s=document.getElementById('finWhSel'),row=document.getElementById('finWhLinkRow'),sel=document.getElementById('finWhLink');if(!s||!row||!sel)return;
    var c=linkCands(s.value);
    if(!c.lines.length||c.exact.length===1){row.hidden=true;sel.innerHTML='<option value="'+(c.exact.length?c.exact[0].i:'none')+'"></option>';return;}
    row.hidden=false;
    sel.innerHTML='<option value="">— выберите —</option>'+c.lines.map(function(o){return '<option value="'+o.i+'">Да, это «'+E(o.x.name)+'» ('+N(o.x.qty)+' шт.)</option>';}).join('')+'<option value="none">Нет, отдельный расход</option>';
  }
  async function finWriteoff(){
    var s=document.getElementById('finWhSel'),q=Math.floor(N((document.getElementById('finWhQty')||{}).value)),ln=document.getElementById('finWhLink');
    if(!s||q<1){toast('Укажите количество','error');return;}
    var lv=ln?ln.value:'none';
    if(lv===''){toast('Укажите, тот же ли это товар, что в закупе','error');ln.focus();return;}
    var my=cur,whId=s.value;
    // в КП меньше, чем будет взято со склада — предупредить (второе нажатие — списать всё равно)
    var w=(window._whItems||[]).filter(function(x){return String(x.id)===String(whId);})[0],pl=lv!=='none'&&my.f.data.purchase?my.f.data.purchase[+lv]:null;
    var ke=kpEquip(my.q).m[nm(pl?pl.name:(w&&w.n))],had=((my.f.data.materials||[]).filter(function(x){return String(x.whId)===String(whId);})[0]||{}).qty;
    var wk=whId+':'+q;
    if(ke&&N(had)+q>ke.qty&&my._warnWo!==wk){
      my._warnWo=wk;
      var st=document.getElementById('finWoWarn');if(st){st.hidden=false;st.textContent='В КП '+ke.qty+' шт., со склада будет '+(N(had)+q)+' шт. Если так и нужно (например, замена брака) — нажмите «Списать» ещё раз.';}
      return;
    }
    my._warnWo=null;
    if(await writeoff(whId,q)){
      var line=lv!=='none'&&my.f.data.purchase?my.f.data.purchase[+lv]:null;
      if(line){var n=Math.min(q,N(line.qty));line.qty=N(line.qty)-n;line.whId=String(whId);line.whQty=N(line.whQty)+n;if(cur===my)scheduleSave();}
      pickerOpen=false;render();toast(line?'Списано со склада — вместо строки закупа, расход один':'Списано со склада','success');
    }
  }
  async function finReturn(whId){
    var my=cur;
    if(await writeoff(whId,-1)){
      var line=(my.f.data.purchase||[]).filter(function(x){return String(x.whId)===String(whId)&&N(x.whQty)>0;})[0];
      if(line){line.qty=N(line.qty)+1;line.whQty=N(line.whQty)-1;if(cur===my)scheduleSave();}
      render();toast('1 шт. возвращена на склад','success');
    }
  }
  function finGift(whId){
    if(!cur||cur.f.closed)return;var g=cur.f.data.giftIds=cur.f.data.giftIds||[],i=g.indexOf(String(whId));
    if(i>-1)g.splice(i,1);else g.push(String(whId));render();scheduleSave();
  }

  /* ── монтажи ── */
  function ensureJobIds(){var c=compute(cur.q,cur.f);if(!Array.isArray(cur.f.data.jobIds))cur.f.data.jobIds=c.jobs.map(function(j){return String(j.id);});}
  function finLinkOpen(on){linkOpen=!!on;render();}
  function jobById(id){return jobsAll().filter(function(j){return String(j.id)===String(id);})[0]||null;}
  // выезд уже в другой сделке — привязка переносит его сюда (база уберёт его из той сделки)
  function finLinkHint(){
    var s=document.getElementById('finJobSel'),w=document.getElementById('finLinkWarn'),b=document.getElementById('finLinkBtn');if(!s||!w||!cur)return;
    var j=jobById(s.value),o=j?jobOwner(j):'';
    if(o&&o!==cur.num){
      var fo=fins[o];
      w.textContent=fo&&fo.closed?'Этот выезд в сделке '+o+', финансы которой закрыты. Сначала откройте их там.':'Этот выезд сейчас в сделке '+o+'. Он перейдёт в эту сделку и уберётся из той — один выезд считается только в одной сделке.';
      w.hidden=false;if(b)b.textContent='Перенести сюда';
    }else{w.hidden=true;if(b)b.textContent='Привязать';}
  }
  function finLinkJob(id){
    if(!cur||cur.f.closed)return;id=String(id);
    var j=jobById(id),o=j?jobOwner(j):'';
    if(o&&o!==cur.num&&fins[o]&&fins[o].closed){toast('Выезд в сделке '+o+', финансы которой закрыты','error');return;}
    ensureJobIds();if(cur.f.data.jobIds.indexOf(id)<0)cur.f.data.jobIds.push(id);
    ownCache=null;linkOpen=false;render();scheduleSave();
  }
  function finLink(){var s=document.getElementById('finJobSel');if(s)finLinkJob(s.value);}
  function finUnlink(id){if(!cur)return;ensureJobIds();cur.f.data.jobIds=cur.f.data.jobIds.filter(function(x){return x!==String(id);});ownCache=null;render();scheduleSave();}

  // Привязка из окна выезда (schedule.js, поле «К какой сделке») — то же, что «привязать сюда» в финансах сделки:
  // список jobIds сделки, база (kp_save_deal_finance) сама уберёт выезд из другой сделки. off=true — отвязать.
  async function bindJob(num,id,off){
    num=String(num);id=String(id);
    if(!canEdit())return {ok:false,msg:'нет доступа к финансам'};
    if(!(await loadFinances(true)))return {ok:false,msg:'не удалось загрузить финансы, проверьте интернет'};
    var q=findQuote(num);if(!q)return {ok:false,msg:'сделка '+num+' не найдена'};
    if(!moneyAll&&String(q.responsible_name||'').trim()!==String((window.currentEmployeeData&&currentEmployeeData.name)||'').trim())return {ok:false,msg:'финансы сделки '+num+' вам закрыты'};
    var f=fins[num]||{data:{},closed:false};f.data=f.data||{};
    if(f.closed)return {ok:false,msg:'финансы сделки '+num+' закрыты'};
    var j=jobById(id),o=j?jobOwner(j):'';
    if(!off&&o&&o!==num&&fins[o]&&fins[o].closed)return {ok:false,msg:'выезд в сделке '+o+', финансы которой закрыты'};
    if(!Array.isArray(f.data.jobIds))f.data.jobIds=compute(q,f).jobs.map(function(x){return String(x.id);});
    if(off)f.data.jobIds=f.data.jobIds.filter(function(x){return x!==id;});
    else if(f.data.jobIds.indexOf(id)<0)f.data.jobIds.push(id);
    var res=await sb.rpc('kp_save_deal_finance',Object.assign(rpcAuthParams(),{p_num:num,p_data:payload(f.data)}));
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res)))return {ok:false,msg:(res.data&&res.data.message)||'не сохранено, проверьте интернет'};
    f.updated_at=new Date().toISOString();fins[num]=f;
    var mv=(res.data&&res.data.moved)||[];
    mv.forEach(function(n){var x=fins[String(n)];if(x&&x.data&&Array.isArray(x.data.jobIds))x.data.jobIds=x.data.jobIds.filter(function(y){return y!==id;});});
    ownCache=null;
    if(typeof window.kpResultsRefresh==='function')window.kpResultsRefresh();
    return {ok:true};
  }

  function mName(m){if(!m)return 'без месяца';var M=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];return M[+m.slice(5,7)-1]+' '+m.slice(0,4);}
  async function finRecalc(){
    var my=cur;if(!my)return;
    var res=await sb.rpc('kp_close_deal_finance',Object.assign(rpcAuthParams(),{p_num:my.num,p_closed:true,p_recalc:true}));
    var d=res.data||{};
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))||!d.ok){toast(d.message||'Не удалось — проверьте интернет','error');return;}
    await loadFinances(true);var f=fins[my.num];if(f){my.f=f;f.data=f.data||{};}
    if(cur===my)render();toast('Пересчитано по текущим данным','success');
    if(typeof window.kpResultsRefresh==='function')window.kpResultsRefresh();
  }
  async function finKeep(){
    var my=cur;if(!my)return;var dr=drift(my.q,my.f);if(!dr){render();return;}
    var res=await sb.rpc('kp_fin_keep',Object.assign(rpcAuthParams(),{p_num:my.num,p_live:{sig:dr.sig}}));
    var d=res.data||{};
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))||!d.ok){toast(d.message||'Не удалось — проверьте интернет','error');return;}
    await loadFinances(true);var f=fins[my.num];if(f){my.f=f;f.data=f.data||{};}
    if(cur===my)render();toast('Оставлено как было при закрытии','success');
    if(typeof window.kpResultsRefresh==='function')window.kpResultsRefresh();
  }

  /* ── закрыть / открыть ── */
  async function finClose(on){
    var my=cur;if(!my)return;   // пока ждём ответа, карточку могут закрыть (cur станет null) — работаем со своей сделкой
    if(saveTimer){clearTimeout(saveTimer);saveTimer=null;await saveNow();}
    var c=compute(my.q,my.f);
    if(on&&!c.montageDate&&!my._warned){my._warned=true;if(cur===my)setStatus('Монтажа нет: сделка не попадёт в «Итоги». Нажмите ещё раз, чтобы всё равно закрыть.',true);return;}
    // закрывают после того, как мастер всё отметил: незавершённый выезд может ещё поменять сумму и зарплату
    var open=on?c.jobs.filter(function(j){return !(j.field&&(j.field.signature||j.field.status==='done'));}):[];
    if(open.length&&!my._warnedJobs){my._warnedJobs=true;var j0=open[0];
      if(cur===my)setStatus('Не завершён выезд '+fmtDate(j0.date)+(j0.assigned_master?' ('+j0.assigned_master+')':'')+(open.length>1?' и ещё '+(open.length-1):'')+' — после него сумма и зарплата могут измениться. Нажмите ещё раз, чтобы всё равно закрыть.',true);return;}
    var res=await sb.rpc('kp_close_deal_finance',Object.assign(rpcAuthParams(),{p_num:my.num,p_closed:!!on}));
    var d=res.data||{};
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))||!d.ok){toast(d.message||'Не удалось — проверьте интернет','error');return;}
    await loadFinances(true);
    var f=fins[my.num];if(f){my.f=f;f.data=f.data||{};}
    if(cur===my)render();toast(on?'Финансы закрыты':'Финансы открыты заново','success');
    if(typeof window.kpResultsRefresh==='function')window.kpResultsRefresh();
  }

  async function finClosePart(key,on){
    var my=cur;if(!my)return;
    if(saveTimer||!fins[my.num]){clearTimeout(saveTimer);saveTimer=null;await saveNow();}
    var res=await sb.rpc('kp_close_deal_finance',Object.assign(rpcAuthParams(),{p_num:my.num,p_closed:!!on,p_part:String(key)}));
    var d=res.data||{};
    if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))||!d.ok){toast(d.message||'Не удалось — проверьте интернет','error');return;}
    await loadFinances(true);
    var f=fins[my.num];if(f){my.f=f;f.data=f.data||{};}
    if(cur===my)render();toast(on?(f&&f.closed?'Этап закрыт — закрыты все этапы, финансы сделки закрыты':'Этап закрыт'):'Этап открыт заново','success');
    if(typeof window.kpResultsRefresh==='function')window.kpResultsRefresh();
  }

  // Должен ли клиент сейчас (одно правило для «Главной» и «Итогов»): работа выполнена, идёт или монтаж уже был.
  // Отказ — не долг; предоплата, ещё не внесённая до начала работ, — тоже не долг.
  // Сделка перенесена из другой CRM, а выездов и оплат у нас по ней нет — в деньгах не участвует (решение владельца 22.12.2026).
  function impIdle(c){return !!(c&&c.q&&c.q.imp&&!c.paid&&!(c.jobs&&c.jobs.length));}
  function owes(q,c){
    if(impIdle(c))return false;
    var st=(q&&q.status)||'new';if(st==='lost'||!c||!(c.debt>0.5))return false;
    var t=new Date(),td=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
    return st==='done'||(window.kpStWork?kpStWork(st):st==='prog')||!!(c.montageDate&&c.montageDate<=td);
  }
  window.finRecalc=finRecalc;window.finKeep=finKeep;
  window.kpFin={isIP:isIP,ndflOf:ndflOf,ndflScale:ndflScale,lineVat:lineVat,supById:supById,sups:function(){return sups||[];},load:loadFinances,compute:compute,taxReg:taxReg,taxCalc:taxCalc,TAX_MODES:TAX_MODES,itemNet:itemNet,partsOf:partsOf,owes:owes,impIdle:impIdle,drift:drift,all:function(){return fins;},quoteRevenue:quoteRevenue,findQuote:findQuote,bindJob:bindJob,jobOwner:function(j){ownCache=null;return jobOwner(j);},canEdit:canEdit,canReopen:function(){return canReopen;},moneyAll:function(){return moneyAll;},payMethods:payMethods};
  Object.assign(window,{openDealFinance:openDealFinance,closeDealFinance:closeDealFinance,finSet:finSet,finMaster:finMaster,finAdd:finAdd,finDel:finDel,
    finPicker:finPicker,finWriteoff:finWriteoff,finReturn:finReturn,finGift:finGift,finLinkOpen:finLinkOpen,finLink:finLink,finLinkJob:finLinkJob,finLinkHint:finLinkHint,finUnlink:finUnlink,finClose:finClose,finClosePart:finClosePart,finWhLinkFill:finWhLinkFill,finAcct:finAcct});
})();
