/* Бухгалтер (Beta): расходы по правилам НК, проверка месяца, закрытие месяца и пакет Excel для бухгалтера.
   Законы (сверено с nalog.gov.ru 18.12.2026):
   • УСН — доходы по дате оплаты (ст. 346.17 п. 1 НК); расходы после оплаты (п. 2): материалы и прочее — в день оплаты,
     зарплата — в день выплаты (письмо ФНС 06.03.2026 № ЕА-36-3/1723@), товар для перепродажи (оборудование клиента) —
     когда он и оплачен поставщику, и продан клиенту;
   • ИП на ОСНО — НДФЛ по шкале ст. 224 п. 1 НК, расходы по документам или 20% дохода (ст. 221 НК);
   • НДС к вычету — по счёту-фактуре поставщика-плательщика НДС (ст. 171, 172 НК);
   • книга учёта доходов и расходов — форма приказа Минфина № 135н.
   Это подсказка бухгалтеру, а не декларация. Здесь — только расчёт; вкладки рисует results.js. */
(function(){
  'use strict';

  var D=null, loading=null;
  function N(v){var n=parseFloat(String(v==null?'':v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:0;}
  function nm(x){return String(x||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');}
  function d10(s){var m=String(s||'').match(/^\d{4}-\d{2}-\d{2}/);return m?m[0]:'';}
  function R2(n){return Math.round((n||0)*100)/100;}
  function lastDay(m){var p=m.split('-').map(Number);return m+'-'+String(new Date(p[0],p[1],0).getDate()).padStart(2,'0');}

  async function load(force){
    if(D&&!force)return D;
    if(loading)return loading;
    loading=(async function(){
      try{
        var r=await sb.rpc('kp_acct_data',rpcAuthParams());
        var d=r&&r.data;if(typeof d==='string'){try{d=JSON.parse(d);}catch(e){d=null;}}
        D=d&&d.ok!==false?d:null;
      }catch(e){D=null;}
      loading=null;return D;
    })();
    return loading;
  }
  function data(){return D;}
  function supOf(id){if(id==null||id==='')return null;return ((D&&D.suppliers)||[]).filter(function(s){return String(s.id)===String(id);})[0]||null;}
  function closedOf(m){return ((D&&D.closed)||[]).filter(function(x){return x.month===m;})[0]||null;}

  // продажа клиенту (реализация) — первый выезд с подписью клиента или «Готово»; у КП с этапами — выезд этапа «Оборудование»
  function doneDate(j){
    var f=j&&j.field;if(!(f&&(f.signature||f.status==='done')))return '';
    return d10(f.signature&&f.signature.at)||d10(f.doneAt)||d10(j.date);
  }
  function saleDate(c){
    var eq=(c.parts||[]).filter(function(p){return p.idx===-1;})[0];
    var js=eq&&eq.jobs&&eq.jobs.length?eq.jobs:(c.jobs||[]).filter(function(j){return j.visitType!=='inspection';});
    var ds=js.map(doneDate).filter(Boolean).sort();
    return ds[0]||'';
  }
  function kpEq(c,n){var k=nm(n);return (c.q.equipment||[]).some(function(e){return e&&nm(e.name)===k;});}

  // Строка реестра расходов. P — оплаты [{d,a,sf}], S — продажи [{d,a}] (только у товара), признано rec = min(оплачено, продано) по датам.
  function mk(r){
    var amt=r.amount,P=(r.P||[]).filter(function(p){return p.d&&p.a>0.004;}).sort(function(a,b){return a.d.localeCompare(b.d);});
    var S=r.S?r.S.filter(function(s){return s.d&&s.a>0.004;}).sort(function(a,b){return a.d.localeCompare(b.d);}):null;
    var rec=[],done=0,cp=0,cs=0;
    if(!S){P.forEach(function(p){var a=Math.min(p.a,amt-done);if(a>0.004){rec.push({d:p.d,a:a});done+=a;}});}
    else{
      var ds={};P.concat(S).forEach(function(x){ds[x.d]=1;});
      Object.keys(ds).sort().forEach(function(d){
        P.forEach(function(p){if(p.d===d)cp+=p.a;});S.forEach(function(s){if(s.d===d)cs+=s.a;});
        var nr=Math.min(cp,cs,amt);if(nr-done>0.004){rec.push({d:d,a:nr-done});done=nr;}
      });
    }
    var paid=Math.min(amt,P.reduce(function(s,p){return s+p.a;},0)),sold=S?Math.min(amt,S.reduce(function(s,x){return s+x.a;},0)):null;
    r.P=P;r.S=S;r.rec=rec;r.recSum=done;r.paid=paid;r.sold=sold;
    r.paidAt=P.length?P[P.length-1].d:'';r.soldAt=S&&S.length?S[0].d:'';
    r.wait=amt-done>0.5?amt-done:0;
    r.why=!r.wait?'':r.pending?r.pending:paid<amt-0.5?(r.noPay||(r.goods?'ждёт оплаты поставщику':'ждёт оплаты')):'ждёт продажи клиенту';
    var s=r.sup;r.supName=s?s.name:(r.supName||'');r.inn=s&&s.inn||'';r.vatSup=!!(s&&s.vat);
    return r;
  }

  /* ctx: {deals — kpFin.compute всех сделок, payroll(m) — [{e, gross, paidAt}], exp — общие расходы {месяц:[...]}, months — месяцы ведомости} */
  function build(ctx){
    var rows=[],deals=ctx.deals||[],byNum={},F=kpFin.all(),eqNames={},covered={};
    deals.forEach(function(c){byNum[c.num]=c;(c.q.equipment||[]).forEach(function(e){if(e&&e.name)eqNames[nm(e.name)]=1;});});
    var pm={};(kpFin.payMethods?kpFin.payMethods():[]).forEach(function(x){if(x&&x.name)pm[x.name]=N(x.pct);});

    // 1. оплаты поставщикам по заказам «Закупок» — делятся по позициям заказа
    ((D&&D.orders)||[]).forEach(function(o){
      var s=supOf(o.supplierId),items=(o.items||[]).filter(function(it){return it&&N(it.price)*N(it.qty)>0;});
      var tot=items.reduce(function(a,it){return a+N(it.price)*N(it.qty);},0);if(!tot)return;
      items.forEach(function(it){
        var val=N(it.price)*N(it.qty),k=val/tot,c=it.deal?byNum[String(it.deal)]:null;
        if(c)covered[c.num+'|'+nm(it.n)]=1;
        var P=(o.pays||[]).map(function(p){return {d:d10(p.date),a:N(p.amount)*k,sf:p.sf!==false};});
        var goods=c?kpEq(c,it.n):!!eqNames[nm(it.n)],S=null;
        if(goods){
          S=[];
          if(c){var sd=saleDate(c);if(sd)S.push({d:sd,a:val});}
          else deals.forEach(function(dc){   // со склада в сделку: партии этого заказа (lots.o = номер заказа)
            var fd=F[dc.num]&&F[dc.num].data;
            ((fd&&fd.materials)||[]).forEach(function(x){if(nm(x.name)!==nm(it.n))return;
              (x.lots||[]).forEach(function(l){if(String(l.o)===String(o.num)){var sd=saleDate(dc);if(sd)S.push({d:sd,a:N(l.q)*N(it.price)});}});});
          });
        }
        rows.push(mk({src:'order',what:String(it.n||''),doc:'заказ З-'+o.num,order:o.num,sup:s,supName:o.supplier,deal:c?c.num:(it.deal?String(it.deal):''),amount:val,goods:goods,P:P,S:S}));
      });
    });

    deals.forEach(function(c){
      var fd=(F[c.num]&&F[c.num].data)||{},sd=saleDate(c),md=d10(c.montageDate);
      // 2. «Закуп оборудования» сделки, оплаченный не через «Закупки»: оборудование клиента — товар для перепродажи
      (fd.purchase||[]).forEach(function(x){
        var v=N(x.cost)*(N(x.qty)||0);if(v<=0.004||covered[c.num+'|'+nm(x.name)])return;
        rows.push(mk({src:'deal',what:String(x.name||''),doc:'КП '+c.num,sup:supOf(x.sup),deal:c.num,amount:v,goods:true,noDate:!x.paidAt,
          P:x.paidAt?[{d:d10(x.paidAt),a:v,sf:x.sf!==false}]:[],S:sd?[{d:sd,a:v}]:[],noPay:x.paidAt?'':'нет даты оплаты поставщику'}));
      });
      // 3. со склада: партии из заказов уже в п. 1; склад, пополненный руками, — по дате монтажа (дата оплаты неизвестна)
      (fd.materials||[]).forEach(function(x){
        var lots=x.lots||[],free=lots.length?lots.filter(function(l){return !l.o;}).reduce(function(s,l){return s+N(l.q)*N(l.p);},0):(x.sum!=null?N(x.sum):N(x.cost)*N(x.qty));
        if(free<=0.004)return;
        var g=kpEq(c,x.name);
        rows.push(mk({src:'mat',what:String(x.name||'')+' (со склада)',doc:'КП '+c.num,deal:c.num,amount:free,goods:g,fallback:'дата монтажа',
          P:md?[{d:md,a:free}]:[],S:g?(sd?[{d:sd,a:free}]:[]):null,noPay:'нет монтажа — нет даты'}));
      });
      // 4. другие расходы сделки
      (fd.other||[]).forEach(function(x){
        var v=N(x.amount);if(v<=0.004)return;var dt=d10(x.paidAt)||md;
        rows.push(mk({src:'other',what:String(x.name||'Расход'),doc:'КП '+c.num,sup:supOf(x.sup),deal:c.num,amount:v,noDate:!x.paidAt,fallback:!x.paidAt&&md?'дата монтажа':'',
          P:dt?[{d:dt,a:v,sf:x.sf!==false}]:[],noPay:'нет даты оплаты'}));
      });
      [['transport','Бензин и машина'],['delivery','Доставка']].forEach(function(t){
        var v=N(fd[t[0]]);if(v<=0.004)return;
        rows.push(mk({src:'other',what:t[1],doc:'КП '+c.num,deal:c.num,amount:v,fallback:'дата монтажа',P:md?[{d:md,a:v}]:[],noPay:'нет монтажа — нет даты'}));
      });
      // 5. комиссия за приём оплаты — в день оплаты клиента
      (fd.payments||[]).forEach(function(p){
        var a=N(p.amount)*(pm[p.method]||0)/100;if(a<=0.004||!d10(p.date))return;
        rows.push(mk({src:'com',what:'Комиссия за оплату: '+p.method,doc:'КП '+c.num,deal:c.num,amount:a,P:[{d:d10(p.date),a:a}]}));
      });
    });

    // 6. чеки мастеров (принятые — расход в день покупки)
    ((D&&D.cash)||[]).forEach(function(m){
      if(m.kind!=='expense'||(m.status!=='ok'&&m.status!=='pending'))return;
      var a=N(m.amount);if(a<=0.004)return;
      rows.push(mk({src:'cash',what:'Чек мастера '+(m.master||'')+(m.note?': '+m.note:''),doc:m.deal?'КП '+m.deal:'чек',deal:m.deal||'',amount:a,
        P:m.status==='ok'?[{d:d10(m.at),a:a}]:[],pending:m.status==='pending'?'чек ждёт проверки':''}));
    });

    // 7. зарплата — в день выплаты (без «расходов мастера в ЗП»: они уже в чеках)
    (ctx.months||[]).forEach(function(m){
      (ctx.payroll?ctx.payroll(m):[]).forEach(function(p){
        if(p.gross<=0.5)return;
        rows.push(mk({src:'sal',what:'Зарплата за '+mName(m)+' — '+p.e.name,doc:'ведомость '+m,emp:p.e.name,month:m,amount:p.gross,
          P:p.paidAt?[{d:d10(p.paidAt),a:p.gross}]:[],noPay:'нет даты выплаты'}));
      });
    });

    // 8. общие расходы компании и взносы ИП «за себя»
    Object.keys(ctx.exp||{}).forEach(function(m){
      ((ctx.exp[m])||[]).forEach(function(x){
        var v=N(x.amount);if(v<=0.004)return;var dt=d10(x.date)||lastDay(m);
        rows.push(mk({src:x.contrib?'contrib':'exp',what:String(x.name||(x.contrib?'Страховые взносы ИП':'Расход')),doc:'расходы компании',amount:v,noDate:!x.date,fallback:x.date?'':'дата не указана — конец месяца',
          P:[{d:dt,a:v}]}));
      });
    });

    var vo=N((curReg().vatOsno))||22;
    function inPer(d,ms){return ms.indexOf(String(d).slice(0,7))>-1;}
    var api={rows:rows,
      // признано расходами в месяцах ms (без взносов ИП — они отдельно)
      expOf:function(ms,withContrib){return rows.reduce(function(s,r){if(r.src==='contrib'&&!withContrib)return s;return s+r.rec.reduce(function(a,e){return a+(inPer(e.d,ms)?e.a:0);},0);},0);},
      contribOf:function(ms){return rows.reduce(function(s,r){return s+(r.src==='contrib'?r.rec.reduce(function(a,e){return a+(inPer(e.d,ms)?e.a:0);},0):0);},0);},
      // входящий НДС — по оплатам поставщикам «с НДС», у которых получен счёт-фактура
      vatInOf:function(ms,rate){var k=(rate||vo)/(100+(rate||vo));return rows.reduce(function(s,r){if(!r.vatSup)return s;
        return s+r.P.reduce(function(a,p){return a+(p.sf!==false&&inPer(p.d,ms)?p.a*k:0);},0);},0);},
      inPeriod:function(ms){return rows.filter(function(r){return r.rec.some(function(e){return inPer(e.d,ms);})||(r.wait&&(r.P.some(function(p){return inPer(p.d,ms);})||(r.S||[]).some(function(s){return inPer(s.d,ms);})));});},
      recIn:function(r,ms){return r.rec.reduce(function(a,e){return a+(inPer(e.d,ms)?e.a:0);},0);},
      saleDate:saleDate};
    return api;
  }
  function curReg(){return kpFin.taxReg(window.settings&&settings.taxReg?settings.taxReg:undefined);}
  // кассовый метод: УСН «доходы минус расходы» и ИП на ОСНО (для ООО на ОСНО — метод начисления, считается по сделкам месяца)
  function cashMethod(reg){reg=reg||curReg();return reg.mode==='usn15'||(reg.mode==='osno'&&kpFin.isIP());}
  var MN=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
  function mName(m){return MN[+String(m).slice(5,7)-1]+' '+String(m).slice(0,4);}

  window.kpAcct={load:load,data:data,build:build,closedOf:closedOf,supOf:supOf,cashMethod:cashMethod,saleDate:saleDate,doneDate:doneDate,mName:mName,lastDay:lastDay};
})();
