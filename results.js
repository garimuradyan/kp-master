/* «Итоги»: сделки месяца (по дате монтажа), деньги (по дате оплаты: поступления, способы, кто должен), зарплата,
   общие расходы и чистая прибыль (директор). Менеджер видит деньги всей компании или только по своим сделкам — решает директор. */
(function(){
  'use strict';

  var tab='deals', month='', onlyOpen=false;
  var pay=null, payLoading=null, exp=null, editTerms=null, expTimer=null, adjTimers={};
  var MN=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];

  function E(s){return typeof esc==='function'?esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function N(v){var n=parseFloat(String(v==null?'':v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:0;}
  function money(n){return Math.round(n||0).toLocaleString('ru-RU')+' ₽';}
  function role(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return (r==='superadmin'||r==='director'||!r)?'director':r;}
  function isBoss(){var r=role();return r==='director'||r==='admin';}
  function canPayEdit(){var r=role();return r==='director'||r==='admin'||r==='accountant';}
  function isManager(){return role()==='manager';}
  function ownOnly(){return isManager()&&!!(window.kpFin&&kpFin.moneyAll&&!kpFin.moneyAll());}
  function me(){return String((window.currentEmployeeData&&currentEmployeeData.name)||'').trim();}
  function curMonth(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
  function prevMonth(m){var p=m.split('-').map(Number),y=p[0],mo=p[1]-1;if(mo<1){mo=12;y--;}return y+'-'+String(mo).padStart(2,'0');}
  function mLabel(m){var p=m.split('-');return MN[+p[1]-1]+' '+p[0];}
  function ok(res){return !(res.error||(typeof rpcFailed==='function'&&rpcFailed(res)))&&res.data&&res.data.ok!==false;}
  function J(v){if(typeof v==='string'){try{return JSON.parse(v);}catch(e){return null;}}return v;}

  /* ── данные ── */
  var adCache=null;
  function allDeals(){
    if(!window.kpFin)return [];
    if(adCache)return adCache;
    var fins=kpFin.all();
    var me0=me(),own=ownOnly();
    adCache=(window.historyData||[]).filter(function(q){return !own||String(q.responsible_name||'').trim()===me0;}).map(function(q){return kpFin.compute(q,fins[String(q.num)]);});
    setTimeout(function(){adCache=null;},0);
    return adCache;
  }
  // Строки месяца: сделка целиком или её часть (этап КП) — каждая часть идёт в свой месяц (решение владельца 14.12.2026)
  function partRow(c,p){
    var base=c.costs-c.masterTotal,k=base>0?(p.costs-p.masterPay)/base:0,o=Object.assign({},c);
    ['commission','purchase','materials','tax','other','transport','delivery'].forEach(function(f){o[f]=c[f]*k;});
    o.revenue=p.rev;o.profit=p.profit;o.paid=p.paid;o.debt=p.rev-p.paid;o.costs=p.costs;o.masterTotal=p.masterPay;
    o.masters=Object.keys(p.masters).map(function(n){return {name:n,pay:p.masters[n]};});
    o.montageDate=p.date;o.month=p.month;o.closed=p.closed;o.partName=p.name;o.partKey=p.key;o.part=p;
    return o;
  }
  function monthDeals(m){
    var out=[];
    allDeals().forEach(function(c){
      if(!c.parts||c.parts.length<2||c.parts[0].key==='all'){if(c.month===m)out.push(c);return;}
      c.parts.forEach(function(p){if(p.month===m)out.push(partRow(c,p));});
    });
    return out;
  }
  function months(){
    var s={};s[curMonth()]=1;
    allDeals().forEach(function(c){if(c.month)s[c.month]=1;(c.parts||[]).forEach(function(p){if(p.month)s[p.month]=1;});
      (c.jobPays||[]).forEach(function(x){if(/^\d{4}-\d{2}/.test(x.date))s[x.date.slice(0,7)]=1;});});
    return Object.keys(s).sort().reverse();
  }
  async function loadPayroll(force){
    if(pay&&!force)return pay;
    if(payLoading)return payLoading;
    payLoading=(async function(){
      var res=await sb.rpc('kp_load_payroll',rpcAuthParams());payLoading=null;
      if(!ok(res))return null;
      var d=res.data;pay={selfOnly:!!d.self_only,employees:J(d.employees)||[],terms:J(d.terms)||{},months:{}};
      (J(d.months)||[]).forEach(function(x){pay.months[x.employee_id+'|'+x.month]=x.data||{};});
      return pay;
    })();
    return payLoading;
  }
  async function loadExpenses(force){
    if(!canPayEdit())return null;   // бухгалтер — только чтение, для «Налога» (migration_60)
    if(exp&&!force)return exp;
    var res=await sb.rpc('kp_load_company_expenses',rpcAuthParams());
    if(!ok(res))return null;
    exp=J(res.data.months)||{};return exp;
  }

  /* ── зарплата ── */
  function tierPct(amount,terms){
    var tiers=(terms.tiers||[]).filter(function(t){return t&&t.pct!==''&&t.pct!=null;}).map(function(t){return {upTo:t.upTo===''||t.upTo==null?Infinity:N(t.upTo),pct:N(t.pct)};})
      .sort(function(a,b){return a.upTo-b.upTo;});
    if(!tiers.length||amount<=0)return 0;
    if(terms.tierMode==='progressive'){
      var sum=0,prev=0;
      tiers.forEach(function(t){if(amount>prev){sum+=(Math.min(amount,t.upTo)-prev)*t.pct/100;}prev=t.upTo;});
      return sum;
    }
    var hit=tiers.filter(function(t){return amount<=t.upTo;})[0]||tiers[tiers.length-1];
    return amount*hit.pct/100;
  }
  function payrollFor(e,m,deals){
    var t=(pay&&pay.terms[e.id])||{},adj=(pay&&pay.months[e.id+'|'+m])||{};
    var name=String(e.name||'').trim();
    var mine=deals.filter(function(c){return c.manager===name;});
    var own=mine.filter(function(c){return !t.onlyClosed||c.closed;}),wait=mine.filter(function(c){return t.onlyClosed&&!c.closed;});
    var val=function(c){return t.basis==='revenue'?c.revenue:c.profit;};
    var basis=own.reduce(function(s,c){return s+val(c);},0),waitBasis=wait.reduce(function(s,c){return s+val(c);},0);
    var pct=tierPct(basis,t);
    // ЗП мастера — по выездам этого месяца (выезд в месяц, когда он был, что бы ни было дальше со сделкой)
    var masterPay=0,ids={};
    allDeals().forEach(function(c){(c.jobPays||[]).forEach(function(x){if(x.name===name&&String(x.date).slice(0,7)===m){masterPay+=x.pay;ids[c.num+'|'+(x.id||x.date)]=1;}});});
    var montages=Object.keys(ids).length;
    var base=N(t.base),bonus=N(adj.bonus),ded=N(adj.deduction),adv=N(adj.advance),cashDed=N(adj.cashDed),cashAdd=N(adj.cashAdd);
    return {e:e,t:t,adj:adj,deals:own.length,basis:basis,pct:pct,wait:wait.length,waitBasis:waitBasis,base:base,masterPay:masterPay,montages:montages,bonus:bonus,ded:ded,adv:adv,cashDed:cashDed,cashAdd:cashAdd,
      accrued:base+pct+masterPay+bonus-ded+cashAdd-cashDed,toPay:base+pct+masterPay+bonus-ded-adv+cashAdd-cashDed};
  }

  /* ── отрисовка ── */
  function root(){return document.getElementById('resultsRoot');}
  async function render(){
    var r=root();if(!r)return;
    if(!window.kpFin){r.innerHTML='<div class="wh-empty">Финансы не загружены</div>';return;}
    if(!month)month=curMonth();
    r.innerHTML='<div class="wh-empty">Загружаю итоги…</div>';
    var okF=await kpFin.load(true);
    if(typeof loadCatalogFromServer==='function')await loadCatalogFromServer();
    if(!okF){r.innerHTML='<div class="wh-empty">Не удалось загрузить финансы. Проверьте интернет.</div>';return;}
    if(tab!=='deals'&&tab!=='cash')await loadPayroll(true);
    if(tab==='company'||tab==='tax'||tab==='close'){await loadPayroll(true);await loadExpenses(true);}
    if(canPayEdit()&&window.kpAcct)await kpAcct.load(true);
    draw();
  }
  function draw(){
    var r=root();if(!r)return;
    if(tab==='cash'&&!(canPayEdit()&&window.kpCashDraw))tab='deals';
    if(tab==='cash'){var tb=[['deals','Сделки'],['money','Деньги'],['pay','Зарплата']];if(isBoss())tb.push(['company','Компания']);tb.push(['cash','Деньги у мастеров']);tb.push(['tax','Налог <span class="beta-tag beta-tag-nav">Beta</span>']);tb.push(['recon','Сверка <span class="beta-tag beta-tag-nav">Beta</span>']);if(window.kpAcct)tb.push(['close','Закрытие месяца <span class="beta-tag beta-tag-nav">Beta</span>']);
      r.innerHTML='<div class="res-top"><div class="wh-tabs">'+tb.map(function(t){return '<button class="wh-tab'+(t[0]===tab?' on':'')+'" data-kp-click="resTab(\''+t[0]+'\')">'+t[1]+'</button>';}).join('')+'</div></div><div id="cashRoot"></div>';
      kpCashDraw(document.getElementById('cashRoot'));return;}
    var ms=tab==='money'||tab==='tax'||tab==='close'?payMonths():months();if(ms.indexOf(month)<0){ms.unshift(month);ms.sort().reverse();}
    var tabs=[['deals','Сделки'],['money','Деньги'],['pay',isManager()?'Моя зарплата':'Зарплата']];if(isBoss())tabs.push(['company','Компания']);if(canPayEdit()&&window.kpCashDraw)tabs.push(['cash','Деньги у мастеров']);
    if(canPayEdit()){tabs.push(['tax','Налог <span class="beta-tag beta-tag-nav">Beta</span>']);tabs.push(['recon','Сверка <span class="beta-tag beta-tag-nav">Beta</span>']);if(window.kpAcct)tabs.push(['close','Закрытие месяца <span class="beta-tag beta-tag-nav">Beta</span>']);}
    if(!tabs.some(function(t){return t[0]===tab;}))tab='deals';
    var top='<div class="res-top"><select class="emp-input res-month" data-kp-change="resSetMonth(this.value)" aria-label="Месяц">'+ms.map(function(m){return '<option value="'+m+'"'+(m===month?' selected':'')+'>'+mLabel(m)+'</option>';}).join('')+'</select>'+
      '<div class="wh-tabs">'+tabs.map(function(t){return '<button class="wh-tab'+(t[0]===tab?' on':'')+'" data-kp-click="resTab(\''+t[0]+'\')">'+t[1]+'</button>';}).join('')+'</div>'+(tab==='deals'?expBtn('resExportDeals'):tab==='money'?expBtn('resExportMoney'):tab==='pay'?expBtn('resExportPay'):tab==='tax'?expBtn('resExportTax'):tab==='close'?'<button class="btn btn-primary btn-sm res-exp" data-kp-click="resExportPack()">'+EXP_ICO+' Пакет за месяц</button>':'')+'</div>';
    if(tab==='recon')top=top.replace(/<select class="emp-input res-month"[\s\S]*?<\/select>/,'');
    var body=tab==='deals'?drawDeals():tab==='money'?drawMoney():tab==='pay'?drawPay():tab==='tax'?drawTax():tab==='recon'?drawRecon():tab==='close'?drawClose():drawCompany();
    var cl=window.kpAcct&&canPayEdit()&&(tab==='money'||tab==='pay'||tab==='company')?kpAcct.closedOf(month):null;
    if(cl)body='<div class="res-note res-locked">'+lockIco()+' '+E(mLabel(month))+' закрыт'+(cl.by?' · '+E(cl.by):'')+'. Оплаты, расходы и зарплату этого месяца менять нельзя — открыть месяц может директор во вкладке «Закрытие месяца».</div>'+body;
    r.innerHTML=top+body;
  }
  function tile(lbl,val,cls,sub){return '<div class="res-tile"><div class="res-tile-l">'+lbl+'</div><div class="res-tile-v '+(cls||'')+'">'+val+'</div>'+(sub?'<div class="res-tile-s">'+sub+'</div>':'')+'</div>';}

  function drawDeals(){
    var ds=monthDeals(month),prev=monthDeals(prevMonth(month));
    var rev=0,paid=0,debt=0,prof=0,closed=0;
    ds.forEach(function(c){rev+=c.revenue;paid+=c.paid;debt+=Math.max(0,c.debt);prof+=c.profit;if(c.closed)closed++;});
    var pprof=prev.reduce(function(s,c){return s+c.profit;},0);
    var diff=pprof?Math.round((prof-pprof)/Math.abs(pprof)*100):null;
    var noMont=allDeals().filter(function(c){return c.hasFin&&!c.month;}).length;
    var F0=kpFin.all(),drN=allDeals().filter(function(c){return c.closed&&kpFin.drift&&kpFin.drift(c.q,F0[c.num]);}).length;
    var html='<div class="res-tiles">'+tile('Выручка',money(rev),'',ds.length+' '+plural(ds.length,'сделка','сделки','сделок'))+tile('Получено',money(paid))+
      tile('Долги клиентов',money(debt),debt>0?'res-neg':'')+tile('Прибыль сделок',money(prof),prof>=0?'res-pos':'res-neg',diff==null?'':(diff>=0?'+':'')+diff+'% к '+mLabel(prevMonth(month)).toLowerCase())+'</div>';
    html+='<div class="res-note">Финансы закрыты: <b>'+closed+'</b> из '+ds.length+(ds.length-closed?' · <button class="fin-link" data-kp-click="resOnlyOpen()">'+(onlyOpen?'показать все':'показать незакрытые ('+(ds.length-closed)+')')+'</button>':'')+
      (drN?' · <span class="res-warn">'+drN+' '+plural(drN,'закрытая сделка изменилась','закрытые сделки изменились','закрытых сделок изменились')+' после закрытия — откройте, чтобы пересчитать или оставить</span>':'')+
      (noMont?' · <span class="res-warn">'+noMont+' '+plural(noMont,'сделка','сделки','сделок')+' с финансами без монтажа — в итоги не входят</span>':'')+'</div>';
    var list=(onlyOpen?ds.filter(function(c){return !c.closed;}):ds).sort(function(a,b){return String(b.montageDate).localeCompare(String(a.montageDate));});
    html+='<div class="res-card"><div class="res-table-wrap"><table class="wh-tbl res-tbl"><thead><tr><th>КП</th><th>Клиент</th><th>Монтаж</th><th>Менеджер</th><th class="ta-r">Сумма</th><th class="ta-r">Долг</th><th class="ta-r">Прибыль</th><th></th></tr></thead><tbody>'+
      (list.length?list.map(function(c){
        return '<tr class="wh-row res-click" data-kp-click="openDealFinance(\''+kpJs(c.num)+'\')"><td>'+E(c.num)+(c.partName?'<div class="fin-muted fin-small">'+E(c.partName)+'</div>':'')+'</td><td>'+E(c.q.clientName||'')+'</td><td>'+fmt(c.montageDate)+'</td><td>'+E(c.manager||'—')+'</td>'+
          '<td class="ta-r">'+money(c.revenue)+'</td><td class="ta-r '+(c.debt>0.5?'res-neg':'')+'">'+(c.debt>0.5?money(c.debt):'—')+'</td><td class="ta-r '+(c.profit>=0?'':'res-neg')+'">'+money(c.profit)+'</td>'+
          '<td>'+(c.closed&&kpFin.drift&&kpFin.drift(c.q,F0[c.num])?'<span class="res-badge res-badge-warn">изменилось</span>':c.closed?'<span class="res-badge res-badge-ok">закрыто</span>':'<span class="res-badge">открыто</span>')+'</td></tr>';
      }).join(''):'<tr><td colspan="8" class="wh-empty">В этом месяце монтажей по сделкам нет</td></tr>')+'</tbody></table></div></div>';

    // по менеджерам
    var by={};ds.forEach(function(c){var k=c.manager||'Без менеджера';by[k]=by[k]||{n:0,rev:0,prof:0};by[k].n++;by[k].rev+=c.revenue;by[k].prof+=c.profit;});
    var keys=Object.keys(by).sort(function(a,b){return by[b].rev-by[a].rev;});
    if(ownOnly())keys=keys.filter(function(k){return k===me();});
    html+='<div class="res-cols"><div class="res-card"><h4>'+(ownOnly()?'Мои сделки':'По менеджерам')+'</h4>'+(keys.length?keys.map(function(k){
      return '<div class="fin-row"><span>'+E(k)+' · '+by[k].n+'</span><span>'+money(by[k].rev)+' · прибыль '+money(by[k].prof)+'</span></div>';}).join(''):'<div class="fin-muted fin-small">Нет сделок</div>')+'</div>';
    if(!isManager()){
      var mb={};ds.forEach(function(c){c.masters.forEach(function(x){mb[x.name]=mb[x.name]||{n:0,pay:0};mb[x.name].n++;mb[x.name].pay+=x.pay;});});
      var mk=Object.keys(mb).sort();
      html+='<div class="res-card"><h4>По мастерам</h4>'+(mk.length?mk.map(function(k){return '<div class="fin-row"><span>'+E(k)+' · '+mb[k].n+' '+plural(mb[k].n,'монтаж','монтажа','монтажей')+'</span><span>ЗП '+money(mb[k].pay)+'</span></div>';}).join(''):'<div class="fin-muted fin-small">Нет монтажей</div>')+'</div>';
    }
    return html+'</div>';
  }

  function drawPay(){
    if(!pay)return '<div class="wh-empty">Не удалось загрузить зарплату</div>';
    var ds=monthDeals(month),edit=canPayEdit()&&!pay.selfOnly;
    var emps=pay.employees.slice().sort(function(a,b){return (a.role==='master')-(b.role==='master')||String(a.name).localeCompare(String(b.name),'ru');});
    if(!emps.length)return '<div class="wh-empty">Сотрудников нет. Добавьте их в разделе «Сотрудники».</div>';
    var rows=emps.map(function(e){return payrollFor(e,month,ds);});
    var total=rows.reduce(function(s,p){return s+p.toPay;},0);
    var html=pay.selfOnly?'':'<div class="res-note">Всего к выплате за '+mLabel(month).toLowerCase()+': <b>'+money(total)+'</b> · ЗП мастеров берётся из финансов сделок</div>';
    html+='<div class="res-pay-grid">'+rows.map(function(p){return payCard(p,edit);}).join('')+'</div>';
    return html;
  }
  function payCard(p,edit){
    var e=p.e,t=p.t,isM=e.role==='master',lbl=(window.ROLE_LABELS&&ROLE_LABELS[e.role])||e.role||'';
    var rows=[];
    if(p.base)rows.push(['Оклад',money(p.base)]);
    if(!isM&&p.wait)rows.push(['<span class="fin-muted">Ждут закрытия финансов: '+p.wait+' на '+money(p.waitBasis)+'</span>','<span class="fin-muted">не начислено</span>']);
    if(!isM&&(t.tiers||[]).length)rows.push(['% от '+(t.basis==='revenue'?'выручки':'прибыли')+' '+money(p.basis)+' ('+p.deals+' '+plural(p.deals,'сделка','сделки','сделок')+')',money(p.pct)]);
    if(p.masterPay||isM)rows.push(['Монтажи: '+p.montages,money(p.masterPay)]);
    if(p.cashAdd)rows.push(['Расходы мастера в ЗП','+'+money(p.cashAdd)]);
    if(p.cashDed)rows.push(['Удержано: деньги на руках','−'+money(p.cashDed)]);
    var id=e.id;
    var adj=edit?'<div class="res-adj">'+['bonus:Премия','deduction:Вычет','advance:Аванс'].map(function(x){var k=x.split(':');
        return '<label><span>'+k[1]+'</span><input class="fin-in" type="number" min="0" step="1" value="'+(p.adj[k[0]]||'')+'" placeholder="0" data-kp-input="resAdj(\''+kpJs(id)+'\',\''+k[0]+'\',this.value)"/></label>';}).join('')+
        '<label class="res-adj-note"><span>Комментарий</span><input class="fin-in" maxlength="120" value="'+E(p.adj.note||'')+'" data-kp-input="resAdj(\''+kpJs(id)+'\',\'note\',this.value)"/></label>'+
        '<label class="res-adj-date"><span>Дата выплаты</span><input class="fin-in" type="date" value="'+E(p.adj.paidAt||'')+'" data-kp-change="resAdj(\''+kpJs(id)+'\',\'paidAt\',this.value)"/></label></div>'
      :((p.bonus?'<div class="fin-row"><span>Премия</span><span>+'+money(p.bonus)+'</span></div>':'')+(p.ded?'<div class="fin-row"><span>Вычет</span><span>−'+money(p.ded)+'</span></div>':'')+(p.adv?'<div class="fin-row"><span>Аванс выплачен</span><span>−'+money(p.adv)+'</span></div>':'')+(p.adj.note?'<div class="fin-muted fin-small">'+E(p.adj.note)+'</div>':'')+(p.adj.paidAt?'<div class="fin-row"><span>Выплачено</span><span>'+fullDate(p.adj.paidAt)+'</span></div>':''));
    var termsHtml=editTerms===id?termsForm(e,t):'';
    var noTerms=!isM&&!p.base&&!(t.tiers||[]).length?'<div class="fin-muted fin-small">Условия оплаты не заданы</div>':'';
    return '<div class="res-card res-pay"><div class="res-pay-h"><div><b>'+E(e.name)+'</b><div class="fin-muted fin-small">'+E(lbl)+'</div></div>'+
      (edit&&!isM&&editTerms!==id?'<button class="fin-link" data-kp-click="resTerms(\''+kpJs(id)+'\')">Условия</button>':'')+'</div>'+termsHtml+noTerms+
      rows.map(function(r){return '<div class="fin-row"><span>'+r[0]+'</span><span>'+r[1]+'</span></div>';}).join('')+adj+
      '<div class="fin-row fin-strong res-topay"><span>К выплате</span><span id="resPay-'+id+'">'+money(p.toPay)+'</span></div></div>';
  }
  function termsForm(e,t){
    var tiers=(t.tiers&&t.tiers.length?t.tiers:[{upTo:'',pct:''}]);
    return '<div class="res-terms" id="resTermsForm">'+
      '<label><span>Оклад, ₽</span><input class="fin-in" id="rtBase" type="number" min="0" step="1" value="'+(t.base||'')+'" placeholder="0"/></label>'+
      '<label><span>Процент считать от</span><select class="fin-in" id="rtBasis"><option value="profit"'+(t.basis!=='revenue'?' selected':'')+'>прибыли сделок</option><option value="revenue"'+(t.basis==='revenue'?' selected':'')+'>выручки сделок</option></select></label>'+
      '<div class="res-tiers" id="rtTiers">'+tiers.map(tierRow).join('')+'</div>'+
      '<button class="fin-link" data-kp-click="resTierAdd()">+ ступень</button>'+
      '<label><span>Как считать ступени</span><select class="fin-in" id="rtMode"><option value="whole"'+(t.tierMode!=='progressive'?' selected':'')+'>процент достигнутой ступени — на всю сумму</option><option value="progressive"'+(t.tierMode==='progressive'?' selected':'')+'>по частям: каждая часть по своей ступени</option></select></label>'+
      '<label class="res-check"><input type="checkbox" id="rtClosed"'+(t.onlyClosed?' checked':'')+'/> учитывать только сделки с закрытыми финансами</label>'+
      '<div class="fin-muted fin-small">Последняя ступень без суммы «до» — это «свыше».</div>'+
      '<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-kp-click="resTerms(null)">Отмена</button><button class="btn btn-primary btn-sm" data-kp-click="resTermsSave(\''+kpJs(e.id)+'\')">Сохранить условия</button></div></div>';
  }
  function tierRow(t){return '<div class="res-tier"><span>до</span><input class="fin-in" type="number" min="0" step="1" value="'+(t.upTo==null?'':t.upTo)+'" placeholder="свыше"/><span>₽ —</span><input class="fin-in" type="number" min="0" max="100" step="0.1" value="'+(t.pct==null?'':t.pct)+'" placeholder="%"/><span>%</span><button class="fin-x" data-kp-click="this.parentNode.remove()" aria-label="Удалить ступень">×</button></div>';}

  function drawCompany(){
    var ds=monthDeals(month),prof=ds.reduce(function(s,c){return s+c.profit;},0);
    var rows=pay?pay.employees.map(function(e){return payrollFor(e,month,ds);}):[];
    // ЗП мастеров по сделкам уже вычтена в прибыли сделок; здесь — оклады, проценты, премии и вычеты
    var salaries=rows.reduce(function(s,p){return s+(p.accrued-p.masterPay);},0);
    var items=(exp&&exp[month])||[];
    var expSum=items.reduce(function(s,x){return s+N(x.amount);},0);
    var net=prof-salaries-expSum;
    var html='<div class="res-cols"><div class="res-card"><h4>Чистая прибыль · '+mLabel(month)+'</h4>'+
      '<div class="fin-row"><span>Прибыль сделок</span><span>'+money(prof)+'</span></div>'+
      '<div class="fin-row"><span>Зарплаты (оклады, проценты, премии)</span><span class="res-neg">−'+money(salaries)+'</span></div>'+
      '<div class="fin-row"><span class="fin-muted">ЗП мастеров уже вычтена в сделках</span><span class="fin-muted">'+money(rows.reduce(function(s,p){return s+p.masterPay;},0))+'</span></div>'+
      '<div class="fin-row"><span>Общие расходы</span><span class="res-neg" id="resExpSum">−'+money(expSum)+'</span></div>'+
      '<div class="fin-row fin-strong res-topay"><span>Чистая прибыль</span><span class="'+(net>=0?'res-pos':'res-neg')+'" id="resNet">'+money(net)+'</span></div></div>';
    html+='<div class="res-card"><h4>Общие расходы</h4><div class="fin-muted fin-small">Аренда, реклама, связь и т. п. На сделки и зарплаты не влияют. «Оплачено» — дата оплаты: по ней расход идёт в налог.</div><div id="resExpList">'+
      items.map(function(x,i){return '<div class="fin-line"><input class="fin-in" maxlength="80" placeholder="Статья" value="'+E(x.name||'')+'" data-kp-input="resExpSet('+i+',\'name\',this.value)"/><input class="fin-in" type="number" min="0" step="1" placeholder="0" value="'+(x.amount||'')+'" data-kp-input="resExpSet('+i+',\'amount\',this.value)"/><button class="fin-x" data-kp-click="resExpDel('+i+')" aria-label="Удалить">×</button></div>'+
        '<div class="fin-acct"><label class="fin-acct-d"><span>Оплачено</span><input class="fin-in" type="date" value="'+E(x.date||'')+'" data-kp-change="resExpSet('+i+',\'date\',this.value)"/></label>'+
        (isIP()?'<label class="res-check fin-acct-sf"><input type="checkbox"'+(x.contrib?' checked':'')+' data-kp-change="resExpSet('+i+',\'contrib\',this.checked)"/> Страховые взносы ИП за себя</label>':'')+'</div>';}).join('')+
      '</div><button class="fin-link fin-add" data-kp-click="resExpAdd()">+ Добавить расход</button>'+
      (items.length?'':'<button class="fin-link fin-add" data-kp-click="resExpCopy()">Перенести из '+mLabel(prevMonth(month)).toLowerCase()+'</button>')+
      '<div class="fin-muted fin-small" id="resExpStatus" aria-live="polite"></div></div></div>';
    return html;
  }


  /* ── деньги: по дате оплаты ── */
  function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function payRows(m){
    var rows=[];
    allDeals().forEach(function(c){
      var d=(c.hasFin&&kpFin.all()[c.num]&&kpFin.all()[c.num].data)||{};
      (d.payments||[]).forEach(function(p){
        var a=N(p.amount);if(!a)return;
        var dt=String(p.date||'').slice(0,10);if(m&&dt.slice(0,7)!==m)return;
        rows.push({date:dt,c:c,method:p.method||'Способ не указан',amount:a});
      });
    });
    return rows.sort(function(a,b){return String(b.date).localeCompare(String(a.date));});
  }
  function payMonths(){var s={};s[curMonth()]=1;payRows('').forEach(function(r){if(/^\d{4}-\d{2}/.test(r.date))s[r.date.slice(0,7)]=1;});return Object.keys(s).sort().reverse();}
  // кто должен: сделка выполнена, в работе или монтаж уже был, а оплачено меньше суммы (kpFin.owes)
  function debtors(){
    return allDeals().filter(function(c){return kpFin.owes(c.q,c);}).sort(function(a,b){return b.debt-a.debt;});
  }
  function methodPct(){var pm={};(window.kpFin&&kpFin.payMethods?kpFin.payMethods():[]).forEach(function(m){pm[m.name]=N(m.pct);});return pm;}
  function drawMoney(){
    var rows=payRows(month),pct=methodPctSafe();
    var by={},order=[],sum=0,com=0;
    rows.forEach(function(r){
      if(!by[r.method]){by[r.method]={amount:0,com:0,n:0};order.push(r.method);}
      var cm=r.amount*(pct[r.method]||0)/100;
      by[r.method].amount+=r.amount;by[r.method].com+=cm;by[r.method].n++;sum+=r.amount;com+=cm;
    });
    order.sort(function(a,b){return by[b].amount-by[a].amount;});
    var dl=debtors(),dsum=dl.reduce(function(s,c){return s+c.debt;},0);
    var html='<div class="res-tiles">'+tile('Поступило',money(sum),'',rows.length+' '+plural(rows.length,'оплата','оплаты','оплат'))+tile('Комиссии',money(com),com>0?'res-neg':'')+
      tile('На руки',money(sum-com),'res-pos')+tile('Долги клиентов',money(dsum),dsum>0?'res-neg':'','всего, за всё время')+'</div>';
    html+='<div class="res-note">'+(ownOnly()?'Только ваши сделки. ':'')+'Период — по дате оплаты, а не монтажа.</div>';
    html+='<div class="res-cols"><div class="res-card"><h4>По способам оплаты</h4>'+(order.length?order.map(function(k){
      return '<div class="fin-row"><span>'+E(k)+' · '+by[k].n+'</span><span>'+money(by[k].amount)+(by[k].com>0.5?' <span class="fin-muted">· комиссия '+money(by[k].com)+'</span>':'')+'</span></div>';
    }).join(''):'<div class="fin-muted fin-small">В этом месяце оплат нет</div>')+'</div>';
    html+='<div class="res-card"><h4>Кто должен</h4>'+(dl.length?dl.slice(0,30).map(function(c){
      return '<div class="fin-row res-click" data-kp-click="openDealFinance(\''+kpJs(c.num)+'\')"><span>КП '+E(c.num)+' · '+E(c.q.clientName||'')+(c.montageDate?' · монтаж '+fmt(c.montageDate):'')+'</span><span class="res-neg">'+money(c.debt)+'</span></div>';
    }).join('')+(dl.length>30?'<div class="fin-muted fin-small">и ещё '+(dl.length-30)+' — полный список в экспорте</div>':''):'<div class="fin-muted fin-small">Долгов нет</div>')+'</div></div>';
    html+='<div class="res-card"><div class="res-table-wrap"><table class="wh-tbl res-tbl"><thead><tr><th>Дата</th><th>КП</th><th>Клиент</th><th>Менеджер</th><th>Способ</th><th class="ta-r">Сумма</th></tr></thead><tbody>'+
      (rows.length?rows.map(function(r){
        return '<tr class="wh-row res-click" data-kp-click="openDealFinance(\''+kpJs(r.c.num)+'\')"><td>'+fmt(r.date)+'</td><td>'+E(r.c.num)+'</td><td>'+E(r.c.q.clientName||'')+'</td><td>'+E(r.c.manager||'—')+'</td><td>'+E(r.method)+'</td><td class="ta-r">'+money(r.amount)+'</td></tr>';
      }).join(''):'<tr><td colspan="6" class="wh-empty">В этом месяце оплат нет</td></tr>')+'</tbody></table></div></div>';
    return html;
  }
  function methodPctSafe(){try{return methodPct();}catch(e){return {};}}
  function resExportMoney(){
    if(!window.kpXlsx){toast('Экспорт недоступен','error');return;}
    var rows=payRows(month).slice().reverse(),pct=methodPctSafe();
    var out=[['Дата оплаты','КП','Клиент','Менеджер','Способ','Сумма','Комиссия']],s=0,c=0;
    rows.forEach(function(r){var cm=R(r.amount*(pct[r.method]||0)/100);s+=r.amount;c+=cm;out.push([fullDate(r.date),r.c.num,r.c.q.clientName||'',r.c.manager||'',r.method,R(r.amount),cm]);});
    out.push(['Итого','','','','',R(s),R(c)]);
    out.push([]);out.push(['Кто должен (на сегодня)','','','','','','']);
    out.push(['Монтаж','КП','Клиент','Менеджер','Сумма','Оплачено','Долг']);
    debtors().forEach(function(d){out.push([fullDate(d.montageDate),d.num,d.q.clientName||'',d.manager||'',R(d.revenue),R(d.paid),R(d.debt)]);});
    kpXlsx.writeXlsx('Деньги_'+month+'.xlsx','Деньги '+month,out,[12,10,26,18,18,12,12]);
  }

  /* ── «Налог» за месяц / квартал / год (режим и ставки — «Настройки» → «Оплата и налог», ставки по умолчанию — сайт ФНС) ──
     Доход — оплаты клиентов по дате оплаты (способы «без налога» не входят). Расходы (УСН «доходы минус расходы», ОСНО) —
     расходы сделок и этапов месяца без налога + общие расходы компании + оклады и проценты. Подсказка, не декларация. */
  var taxPer='q';
  function perMonths(){
    var y=+month.slice(0,4),m=+month.slice(5,7),a=taxPer==='m'?m:taxPer==='q'?Math.floor((m-1)/3)*3+1:1,b=taxPer==='m'?m:taxPer==='q'?a+2:12,out=[];
    for(var i=a;i<=b;i++)out.push(y+'-'+String(i).padStart(2,'0'));return out;
  }
  function perLabel(){var y=month.slice(0,4),m=+month.slice(5,7);return taxPer==='m'?mLabel(month):taxPer==='q'?['I','II','III','IV'][Math.floor((m-1)/3)]+' квартал '+y:y+' год';}
  function taxMonth(m){
    var pm={};(kpFin.payMethods?kpFin.payMethods():[]).forEach(function(x){if(x&&x.name)pm[x.name]=x;});
    var a={m:m,inc:0,taxed:0,fiz:0,org:0,exp:0,inCost:0,n:0};
    payRows(m).forEach(function(r){
      var t=!pm[r.method]||pm[r.method].taxed!==false,k=r.c.q.client&&r.c.q.client.kind;
      a.inc+=r.amount;a.n++;if(!t)return;a.taxed+=r.amount;if(k==='ip'||k==='org')a.org+=r.amount;else a.fiz+=r.amount;
    });
    var reg=curReg(),A0=A();
    a.contrib=0;a.vatIn=0;
    if(A0){a.contrib=A0.contribOf([m]);a.vatIn=A0.vatInOf([m],N(reg.vatOsno)||22);}
    if(A0&&kpAcct.cashMethod(reg)){a.exp=A0.expOf([m],true);return a;}   // кассовый метод: по датам оплаты (ст. 346.17 НК)
    var md=monthDeals(m);
    md.forEach(function(c){a.exp+=c.costs-c.tax;a.inCost+=c.purchase+c.materials;});
    a.exp+=((exp&&exp[m])||[]).reduce(function(s,x){return s+N(x.amount);},0);
    if(pay)a.exp+=pay.employees.reduce(function(s,e){var p=payrollFor(e,m,md);return s+Math.max(0,p.accrued-p.masterPay);},0);
    return a;
  }
  var TK=['inc','taxed','fiz','org','exp','inCost','n','contrib','vatIn'];
  function taxSum(list){var z={};TK.forEach(function(k){z[k]=0;});return list.reduce(function(s,a){TK.forEach(function(k){s[k]+=a[k]||0;});return s;},z);}
  function isIP(){return window.kpFin&&kpFin.isIP?kpFin.isIP():false;}
  function R2(n){return Math.round((n||0)*100)/100;}
  // реестр расходов для налога и закрытия месяца (acct.js) — один раз на отрисовку
  var acCache=null;
  function A(){
    if(!window.kpAcct||!kpAcct.data()||!window.kpFin)return null;
    if(acCache)return acCache;
    var y=+month.slice(0,4),ms=[];for(var i=-2;i<12;i++){var dt=new Date(y,i,1);ms.push(dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0'));}
    acCache=kpAcct.build({deals:allDeals(),exp:exp||{},months:pay?ms:[],payroll:function(m){var md=monthDeals(m);
      return pay.employees.map(function(e){var p=payrollFor(e,m,md);return {e:e,gross:p.accrued-p.cashAdd+p.cashDed,paidAt:p.adj.paidAt||''};});}});
    setTimeout(function(){acCache=null;},0);
    return acCache;
  }
  // НДФЛ ИП: по шкале на доход с начала года; за период — разница «на конец периода» минус «до начала периода» (ст. 224, 225 НК)
  function ndflYtd(reg,ms){
    var y=ms[0].slice(0,4),f=+ms[0].slice(5,7),l=+ms[ms.length-1].slice(5,7),vo=N(reg.vatOsno)||22;
    function base(to){if(to<1)return {inc:0,exp:0,b:0};var list=[];for(var i=1;i<=to;i++)list.push(taxMonth(y+'-'+String(i).padStart(2,'0')));var T=taxSum(list);
      var inc=T.taxed-T.taxed*vo/(100+vo),ex=reg.ipExp==='norm'?inc*0.2:Math.max(0,T.exp-T.vatIn);return {inc:inc,exp:ex,b:Math.max(0,inc-ex)};}
    var a=base(f-1),b=base(l);
    return {inc:b.inc,exp:b.exp,base:b.b,tax:kpFin.ndflOf(b.b,reg)-kpFin.ndflOf(a.b,reg),ytd:kpFin.ndflOf(b.b,reg)};
  }
  function taxOf(reg,a,months){
    var Rv=function(v,d){return v===''||v==null?d:N(v);},L=[],t=0,add=function(l,v){L.push({l:l,v:v});t+=v;};
    switch(reg.mode){
      case 'none':break;
      case 'usn15':var b=Math.max(0,a.taxed-a.exp),u=Rv(reg.usn,15);L.push({l:'Доходы',v:a.taxed,info:1});L.push({l:'Расходы',v:a.exp,info:1});add('УСН '+u+'% с '+money(b),b*u/100);
        if(taxPer==='y'){var mn=a.taxed*Rv(reg.usnMin,1)/100;if(mn>t){L.push({l:'Минимальный налог '+Rv(reg.usnMin,1)+'% от доходов больше — к уплате он',v:mn,info:1});t=mn;}}break;
      case 'usnvat':var v=Rv(reg.vat,5),nds=a.taxed*v/(100+v),u2=Rv(reg.usn,6);add('НДС '+v+'% в поступлениях',nds);add('УСН '+u2+'% с '+money(a.taxed-nds)+' (доходы без НДС)',(a.taxed-nds)*u2/100);break;
      case 'osno':var vo=Rv(reg.vatOsno,22),vOut=a.taxed*vo/(100+vo),vIn=a.vatIn||0,pr=Math.max(0,(a.taxed-vOut)-(a.exp-vIn)),pp=Rv(reg.profit,25);
        L.push({l:'НДС '+vo+'% в поступлениях',v:vOut,info:1});if(vIn)L.push({l:'Входящий НДС — поставщики с НДС, счёт-фактура получена',v:-vIn,info:1});
        add('НДС к уплате',Math.max(0,vOut-vIn));
        if(isIP()&&months&&months.length){var nd=ndflYtd(reg,months);
          L.push({l:'Доход с начала года без НДС',v:nd.inc,info:1});L.push({l:reg.ipExp==='norm'?'Расходы — 20% от дохода (ст. 221 НК)':'Расходы с начала года по документам',v:nd.exp,info:1});
          L.push({l:'НДФЛ с начала года по шкале с '+money(nd.base),v:nd.ytd,info:1});add('НДФЛ за период',nd.tax);}
        else add('Налог на прибыль '+pp+'% с прибыли '+money(pr),pr*pp/100);break;
      case 'npd':var f=Rv(reg.npdFiz,4),o=Rv(reg.npdOrg,6);add('С частных лиц '+money(a.fiz)+' × '+f+'%',a.fiz*f/100);add('С ИП и компаний '+money(a.org)+' × '+o+'%',a.org*o/100);break;
      case 'psn':var c=Rv(reg.patent,0),f0=reg.patentFrom,t0=reg.patentTo;
        if(c&&f0&&t0&&t0>=f0){var D0=new Date(f0),D1=new Date(t0),days=Math.round((D1-D0)/864e5)+1,inP=0;
          months.forEach(function(m){var a0=new Date(m+'-01'),a1=new Date(a0.getFullYear(),a0.getMonth()+1,0),s=a0>D0?a0:D0,e=a1<D1?a1:D1;if(e>=s)inP+=Math.round((e-s)/864e5)+1;});
          add('Патент '+money(c)+' за '+days+' дн., на период — '+inP+' дн.',c*inP/days);}
        else L.push({l:'Впишите стоимость и срок патента в «Настройках»',v:0,info:1});break;
      default:var u6=Rv(reg.usn,6),t6=a.taxed*u6/100;add('УСН '+u6+'% с '+money(a.taxed),t6);
        if(isIP()&&a.contrib>0.5){var cap=reg.staff===false?t6:t6*0.5,red=Math.min(a.contrib,cap);
          L.push({l:'Взносы ИП за себя уплачены',v:a.contrib,info:1});
          add('Уменьшение на взносы'+(reg.staff===false?' (без работников — на всю сумму)':' (есть работники — не больше 50% налога)'),-red);}
    }
    return {tax:t,lines:L};
  }
  function curReg(){return kpFin.taxReg(window.settings&&settings.taxReg?settings.taxReg:undefined);}
  function drawTax(){
    var reg=curReg(),ms=perMonths();
    var rows=ms.map(function(m){var a=taxMonth(m);a.t=taxOf(reg,a,[m]).tax;return a;});
    var T=taxSum(rows),res=taxOf(reg,T,ms),showExp=reg.mode==='usn15'||reg.mode==='osno';
    var seg='<div class="wh-tabs res-per">'+[['m','Месяц'],['q','Квартал'],['y','Год']].map(function(p){return '<button class="wh-tab'+(taxPer===p[0]?' on':'')+'" data-kp-click="resTaxPer(\''+p[0]+'\')">'+p[1]+'</button>';}).join('')+'</div>';
    var h=seg+'<div class="res-tiles">'+tile('Поступило от клиентов',money(T.inc),'',T.n+' '+plural(T.n,'оплата','оплаты','оплат'))+tile('Облагается',money(T.taxed),'',T.inc-T.taxed>0.5?'без налога: '+money(T.inc-T.taxed):'')+
      (showExp?tile('Расходы',money(T.exp)):'')+tile('Налог · '+perLabel(),money(res.tax),res.tax>0?'res-neg':'')+'</div>';
    h+='<div class="res-card"><h4>'+E(kpFin.TAX_MODES[reg.mode]||'')+'</h4>'+res.lines.map(function(x){return '<div class="fin-row'+(x.info?' fin-small':'')+'"><span'+(x.info?' class="fin-muted"':'')+'>'+E(x.l)+'</span><span'+(x.info?' class="fin-muted"':'')+'>'+money(x.v)+'</span></div>';}).join('')+
      '<div class="fin-row fin-strong res-topay"><span>Налог за период</span><span>'+money(res.tax)+'</span></div>';
    if(reg.mode==='npd'){var y=month.slice(0,4),yi=0;for(var i=1;i<=12;i++){var mm=y+'-'+String(i).padStart(2,'0');yi+=payRows(mm).reduce(function(s,r){return s+r.amount;},0);}
      var lim=N(reg.npdLimit)||2400000;h+='<div class="fin-row fin-small"><span class="fin-muted">Доход за '+y+' год / лимит самозанятого</span><span class="'+(yi>lim*0.8?'res-neg':'fin-muted')+'">'+money(yi)+' из '+money(lim)+'</span></div>';}
    var cm=window.kpAcct&&kpAcct.cashMethod(reg)&&A();
    h+='<div class="fin-muted fin-small">Режим и ставки — «Настройки» → «Оплата и налог». Это подсказка для бухгалтера, а не расчёт для декларации'+
      (cm?'; расходы — по правилам ст. 346.17 НК: после оплаты, зарплата — в день выплаты, оборудование клиента — когда оно оплачено поставщику и продано клиенту':showExp?'; расходы — по сделкам и этапам месяца, общим расходам и зарплатам (метод начисления)':'')+'.</div></div>';
    if(cm)h+=regCard(ms);
    h+='<div class="res-card"><div class="res-table-wrap"><table class="wh-tbl res-tbl"><thead><tr><th>Месяц</th><th class="ta-r">Поступило</th><th class="ta-r">Облагается</th>'+(showExp?'<th class="ta-r">Расходы</th>':'')+'<th class="ta-r">Налог</th></tr></thead><tbody>'+
      rows.map(function(a){return '<tr class="wh-row res-click" data-kp-click="resSetMonth(\''+kpJs(a.m)+'\');resTab(\'money\')"><td>'+mLabel(a.m)+'</td><td class="ta-r">'+money(a.inc)+'</td><td class="ta-r">'+money(a.taxed)+'</td>'+(showExp?'<td class="ta-r">'+money(a.exp)+'</td>':'')+'<td class="ta-r">'+money(a.t)+'</td></tr>';}).join('')+
      '</tbody></table></div><div class="fin-muted fin-small">Нажмите на месяц — откроются оплаты этого месяца.</div></div>';
    return h;
  }
  function resTaxPer(p){taxPer=p;draw();}
  function dd(s){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'.'+m[2]+'.'+m[1]:'';}
  // «Расходы по закону» за период: что признано, что ждёт и почему
  function regCard(ms){
    var A0=A();if(!A0)return '';
    var list=A0.inPeriod(ms).sort(function(a,b){return String(b.paidAt||b.soldAt).localeCompare(String(a.paidAt||a.soldAt));});
    var rec=list.reduce(function(s,r){return s+A0.recIn(r,ms);},0),wait=list.filter(function(r){return r.wait;});
    var h='<div class="res-card"><h4>Расходы по закону · '+E(perLabel())+'</h4><div class="res-tiles res-tiles-in">'+tile('В расходах',money(rec),'')+
      tile('Ждут',money(wait.reduce(function(s,r){return s+r.wait;},0)),wait.length?'res-neg':'',wait.length?wait.length+' '+plural(wait.length,'строка','строки','строк'):'')+'</div>';
    h+='<div class="res-table-wrap"><table class="wh-tbl res-tbl res-reg"><thead><tr><th>Что</th><th>Поставщик</th><th class="ta-r">Сумма</th><th>Оплачено</th><th>Продано клиенту</th><th class="ta-r">В расходах</th><th>Статус</th></tr></thead><tbody>'+
      (list.length?list.slice(0,150).map(function(r){var a=A0.recIn(r,ms),dl=r.rec.filter(function(e){return ms.indexOf(e.d.slice(0,7))>-1;}).map(function(e){return fmt(e.d);});
        return '<tr class="wh-row'+(r.deal?' res-click" data-kp-click="openDealFinance(\''+kpJs(r.deal)+'\')':'')+'"><td>'+E(r.what)+'<div class="fin-muted fin-small">'+E(r.doc||'')+'</div></td><td>'+E(r.supName||'—')+'</td><td class="ta-r">'+money(r.amount)+'</td>'+
          '<td>'+(r.paidAt?fmt(r.paidAt)+(r.fallback?' <span class="fin-muted">('+E(r.fallback)+')</span>':''):'—')+'</td><td>'+(r.S?(r.soldAt?fmt(r.soldAt):'ещё нет'):'не нужно')+'</td>'+
          '<td class="ta-r">'+(a>0.5?money(a):'—')+'</td><td>'+(r.wait?'<span class="res-badge res-badge-warn">'+E(r.why)+'</span>':'<span class="res-badge res-badge-ok">'+E(dl.join(', ')||'признан')+'</span>')+'</td></tr>';}).join('')
        :'<tr><td colspan="7" class="wh-empty">За период расходов нет</td></tr>')+'</tbody></table></div>'+
      (list.length>150?'<div class="fin-muted fin-small">Показаны 150 строк — полный список в пакете Excel («Закрытие месяца»).</div>':'')+
      '<div class="fin-muted fin-small">«Оплачено» поставщику вписывается в финансах сделки под строкой расхода или берётся само из оплат в «Закупках». Зарплата — «Дата выплаты» во вкладке «Зарплата».</div></div>';
    return h;
  }

  /* ── «Закрытие месяца»: проверка, закрыть / открыть, пакет Excel ── */
  function closeChecks(m){
    var A0=A(),D0=kpAcct.data()||{},reg=curReg(),out=[],ld=kpAcct.lastDay(m),inM=function(d){return String(d||'').slice(0,7)===m;};
    function add(lvl,t,items,hint){out.push({lvl:lvl,t:t,items:items||[],hint:hint||''});}
    var ds=monthDeals(m),openDone=ds.filter(function(c){return !c.closed&&(c.part?c.part.done:(c.jobs||[]).some(function(j){return kpAcct.doneDate(j);}));});
    add('warn','Сделки выполнены, финансы не закрыты',openDone.map(function(c){return {l:'КП '+c.num+' · '+(c.q.clientName||'')+(c.partName?' · '+c.partName:''),num:c.num};}),'Закройте финансы — итог зафиксируется для отчёта.');
    var noM=payRows(m).filter(function(r){return r.method==='Способ не указан';});
    add('err','Оплаты клиентов без способа оплаты',noM.map(function(r){return {l:fmt(r.date)+' · КП '+r.c.num+' · '+money(r.amount),num:r.c.num};}),'Нужно знать: наличные, безнал или перевод.');
    if(A0){
      var nd=A0.rows.filter(function(r){return r.noDate&&(r.P.some(function(p){return inM(p.d);})||(r.src==='deal'&&(inM(r.soldAt)||(!r.soldAt&&ds.some(function(c){return c.num===r.deal;})))));});
      add('err','Расходы без даты оплаты',nd.map(function(r){return {l:r.what+' · '+money(r.amount)+(r.deal?' · КП '+r.deal:''),num:r.deal};}),'Без даты оплаты расход не попадёт в налог нужного месяца.');
      var sal=A0.rows.filter(function(r){return r.src==='sal'&&!r.paidAt&&(r.month===m||r.month===prevMonth(m));});
      add('warn','Зарплата без даты выплаты',sal.map(function(r){return {l:r.what+' · '+money(r.amount)};}),'«Итоги» → «Зарплата» → «Дата выплаты».');
      if(reg.mode==='osno'){var nsf=A0.rows.filter(function(r){return r.vatSup&&r.P.some(function(p){return inM(p.d)&&p.sf===false;});});
        add('warn','Поставщикам с НДС заплатили без счёта-фактуры',nsf.map(function(r){return {l:r.supName+' · '+r.what+' · '+money(r.amount),num:r.deal};}),'Без счёта-фактуры вычета НДС нет (ст. 171, 172 НК) — запросите у поставщика.');}
      var noInn={};A0.rows.forEach(function(r){if(r.supName&&!r.inn&&r.P.some(function(p){return inM(p.d);}))noInn[r.supName]=1;});
      add('warn','Поставщики без ИНН',Object.keys(noInn).map(function(n){return {l:n};}),'«Закупки» → «Поставщики» — впишите ИНН.');
      var noSup=A0.rows.filter(function(r){return (r.src==='deal'||(r.src==='other'&&!r.fallback))&&!r.supName&&r.P.some(function(p){return inM(p.d);});});
      add('info','Расходы без поставщика',noSup.map(function(r){return {l:r.what+' · '+money(r.amount)+(r.deal?' · КП '+r.deal:''),num:r.deal};}),'Бухгалтеру нужен поставщик и его документ.');
      var paidNotSold=A0.rows.filter(function(r){return r.goods&&r.wait&&r.why==='ждёт продажи клиенту'&&r.paidAt&&r.paidAt<=ld;});
      add('info','Оборудование оплачено, но ещё не продано',paidNotSold.map(function(r){return {l:r.what+' · '+money(r.wait)+(r.deal?' · КП '+r.deal:''),num:r.deal};}),'В расходы попадёт в месяце продажи клиенту.');
    }
    var pend=(D0.cash||[]).filter(function(x){return x.kind==='expense'&&x.status==='pending'&&String(x.at)<=ld;});
    add('warn','Чеки мастеров ждут проверки',pend.map(function(x){return {l:(x.master||'')+' · '+money(x.amount)+(x.note?' · '+x.note:'')};}),'«Итоги» → «Деньги у мастеров».');
    var debt=[];(D0.orders||[]).forEach(function(o){var got=(o.items||[]).reduce(function(s,it){return s+N(it.got)*N(it.price);},0),pd=(o.pays||[]).filter(function(p){return String(p.date)<=ld;}).reduce(function(s,p){return s+N(p.amount);},0);
      if(got-pd>0.5)debt.push({l:'З-'+o.num+' · '+(o.supplier||'')+' · '+money(got-pd)});});
    add('info','Долг поставщикам (товар пришёл, не оплачен)',debt,'');
    var F0=kpFin.all(),dr=allDeals().filter(function(c){return c.closed&&kpFin.drift&&kpFin.drift(c.q,F0[c.num]);});
    add('warn','Закрытые сделки изменились после закрытия',dr.map(function(c){return {l:'КП '+c.num+' · '+(c.q.clientName||''),num:c.num};}),'Откройте сделку: «Пересчитать» или «Оставить как было».');
    var bal={};(D0.cash||[]).forEach(function(x){if(x.status!=='ok'||String(x.at)>ld)return;var sg=/^(client|advance|payout|tosalary)$/.test(x.kind)?1:-1;bal[x.master]=(bal[x.master]||0)+sg*N(x.amount);});
    add('info','Деньги компании у мастеров на '+dd(ld),Object.keys(bal).filter(function(k){return Math.abs(bal[k])>0.5;}).map(function(k){return {l:k+' · '+(bal[k]>0?'у мастера ':'должны мастеру ')+money(Math.abs(bal[k]))};}),'Сверьте с кассой.');
    return out;
  }
  function lockIco(){return typeof kpIco==='function'?kpIco('lock',14):'';}
  function drawClose(){
    var D0=kpAcct.data();if(!D0)return '<div class="wh-empty">Не удалось загрузить данные бухгалтерии. Проверьте интернет.</div>';
    var cl=kpAcct.closedOf(month),role=D0.role,reg=curReg(),a=taxMonth(month),tx=taxOf(reg,a,[month]).tax,ch=closeChecks(month);
    var bad=ch.filter(function(c){return c.lvl!=='info';}).reduce(function(s,c){return s+c.items.length;},0);
    var h='<div class="res-card res-close-h">'+(cl?'<div class="res-close-st">'+lockIco()+' <b>'+E(mLabel(month))+' закрыт</b> · '+E(new Date(cl.at).toLocaleDateString('ru-RU'))+(cl.by?' · '+E(cl.by):'')+'</div><div class="fin-muted fin-small">Оплаты, расходы, зарплату и деньги у мастеров этого месяца изменить нельзя.</div>'+
        (role==='owner'?'<button class="btn btn-ghost btn-sm" data-kp-click="resMonthClose(false)">Открыть месяц</button>':'<div class="fin-muted fin-small">Открыть месяц может только директор.</div>')
      :'<div class="res-close-st"><b>'+E(mLabel(month))+'</b> · открыт</div><div class="fin-muted fin-small">Проверьте замечания ниже, скачайте пакет для бухгалтера и закройте месяц — после этого его оплаты, расходы и зарплату никто не изменит. Открыть закрытый месяц может только директор.</div>'+
        (role==='owner'||role==='accountant'?'<button class="btn btn-primary btn-sm" data-kp-click="resMonthClose(true)">Закрыть месяц</button>':'<div class="fin-muted fin-small">Закрывают месяц директор или бухгалтер.</div>'))+'</div>';
    h+='<div class="res-tiles">'+tile('Поступило',money(a.inc),'',a.n+' '+plural(a.n,'оплата','оплаты','оплат'))+(reg.mode==='usn15'||reg.mode==='osno'?tile('Расходы',money(a.exp),'',kpAcct.cashMethod(reg)?'по датам оплаты':'по сделкам месяца'):'')+
      tile('Налог за месяц',money(tx),tx>0?'res-neg':'','подсказка')+tile('Замечания',String(bad),bad?'res-neg':'res-pos',bad?'поправьте до закрытия':'всё внесено')+'</div>';
    h+='<div class="res-card"><h4>Проверка месяца</h4>'+ch.map(function(c){
      var n=c.items.length,cls=!n?'res-badge-ok':c.lvl==='info'?'':'res-badge-warn';
      return '<details class="res-chk"'+(n&&c.lvl!=='info'?' open':'')+'><summary><span>'+E(c.t)+'</span><span class="res-badge '+cls+'">'+(n?n:'✓')+'</span></summary>'+
        (n?c.items.slice(0,40).map(function(x){return '<div class="fin-row fin-small'+(x.num?' res-click" data-kp-click="openDealFinance(\''+kpJs(x.num)+'\')':'')+'"><span>'+E(x.l)+'</span></div>';}).join('')+(n>40?'<div class="fin-muted fin-small">и ещё '+(n-40)+' — полный список в пакете Excel</div>':''):'<div class="fin-muted fin-small">Всё в порядке</div>')+
        (n&&c.hint?'<div class="fin-muted fin-small res-chk-hint">'+E(c.hint)+'</div>':'')+'</details>';}).join('')+'</div>';
    h+='<div class="res-card"><h4>Пакет для бухгалтера</h4><div class="fin-muted fin-small">Один файл Excel за '+E(mLabel(month).toLowerCase())+': поступления, расходы по закону, '+(/^usn/.test(reg.mode)?'книга учёта доходов и расходов (раздел I по приказу № 135н), ':'')+
      'реализация, зарплата, деньги у мастеров, долги, расчёт налога и замечания. CRM не заменяет бухгалтерскую программу и не сдаёт отчётность — она собирает всё, что знает о деньгах компании.</div>'+
      '<button class="btn btn-primary btn-sm" data-kp-click="resExportPack()">'+EXP_ICO+' Скачать пакет за месяц</button></div>';
    return h;
  }
  async function resMonthClose(on){
    if(on){var bad=closeChecks(month).filter(function(c){return c.lvl!=='info';}).reduce(function(s,c){return s+c.items.length;},0);
      if(!confirm((bad?'Есть замечания: '+bad+'. ':'')+'Закрыть '+mLabel(month).toLowerCase()+'? Оплаты, расходы и зарплату этого месяца больше нельзя будет изменить. Открыть месяц сможет только директор.'))return;}
    else if(!confirm('Открыть '+mLabel(month).toLowerCase()+'? Его снова можно будет менять.'))return;
    var res=await sb.rpc('kp_month_close_set',Object.assign(rpcAuthParams(),{p_month:month,p_close:!!on}));
    if(!ok(res)){toast((res.data&&res.data.message)||'Не получилось — проверьте интернет','error');return;}
    await kpAcct.load(true);draw();toast(on?'Месяц закрыт':'Месяц открыт','success');
  }
  function resExportPack(){
    if(!window.kpXlsx||!kpXlsx.writeBook){toast('Экспорт недоступен','error');return;}
    var A0=A(),D0=kpAcct.data()||{},reg=curReg(),m=month,ms=[m],vo=N(reg.vatOsno)||22,inM=function(d){return String(d||'').slice(0,7)===m;};
    var pm={};(kpFin.payMethods?kpFin.payMethods():[]).forEach(function(x){if(x&&x.name)pm[x.name]=x;});
    var cInn=function(q){var c=q.client||{},o=c.org||{};return String(o.inn||c.inn||'');};
    var sheets=[];
    // 1. поступления
    var inc=payRows(m).slice().reverse(),r1=[['Дата оплаты','КП','Клиент','ИНН клиента','Способ','Сумма','Облагается налогом']],s1=0;
    inc.forEach(function(r){var t=!pm[r.method]||pm[r.method].taxed!==false;s1+=r.amount;r1.push([dd(r.date),r.c.num,r.c.q.clientName||'',cInn(r.c.q),r.method,R2(r.amount),t?'да':'нет']);});
    r1.push(['Итого','','','','',R2(s1),'']);sheets.push({name:'Поступления',rows:r1,widths:[12,10,28,14,20,12,12]});
    // 2. расходы
    var r2=[['Дата оплаты','Поставщик','ИНН поставщика','Что','Документ','Сделка','Сумма','в т. ч. НДС','Оплачено','Продано клиенту','В расходах месяца','Статус']],s2=0;
    if(A0)A0.inPeriod(ms).forEach(function(r){var a=A0.recIn(r,ms);s2+=a;
      r2.push([dd(r.paidAt)+(r.fallback?' ('+r.fallback+')':''),r.supName||'',r.inn||'',r.what,r.doc||'',r.deal||'',R2(r.amount),r.vatSup?R2(r.amount*vo/(100+vo)):'',R2(r.paid),r.S?(r.soldAt?dd(r.soldAt):'ещё нет'):'не нужно',R2(a),r.wait?r.why:'признан']);});
    r2.push(['Итого в расходах месяца','','','','','','','','','',R2(s2),'']);
    r2.push([]);r2.push([kpAcct.cashMethod(reg)?'Расходы признаются по ст. 346.17 НК: после оплаты; оборудование клиента — после оплаты поставщику и продажи клиенту; зарплата — в день выплаты.':'Для вашего режима расходы в налоге считаются по сделкам месяца (метод начисления); этот лист — для сверки оплат.']);
    sheets.push({name:'Расходы',rows:r2,widths:[16,22,14,34,16,10,12,12,12,14,14,26]});
    // 3. КУДиР, раздел I (приказ Минфина № 135н) — только УСН
    if(/^usn/.test(reg.mode)){
      var ev=[];inc.forEach(function(r){if(pm[r.method]&&pm[r.method].taxed===false)return;ev.push({d:r.date,doc:dd(r.date)+', оплата по КП '+r.c.num,t:'Оплата от клиента '+(r.c.q.clientName||'')+' по КП '+r.c.num,inc:r.amount,exp:0});});
      if(reg.mode==='usn15'&&A0)A0.rows.forEach(function(r){r.rec.forEach(function(e){if(inM(e.d))ev.push({d:e.d,doc:dd(e.d)+', '+(r.doc||''),t:r.what+(r.supName?', '+r.supName:''),inc:0,exp:e.a});});});
      ev.sort(function(a,b){return String(a.d).localeCompare(String(b.d));});
      var r3=[['Книга учёта доходов и расходов · Раздел I. Доходы и расходы · '+mLabel(m)],['№ п/п','Дата и номер первичного документа','Содержание операции','Доходы, учитываемые при исчислении налоговой базы','Расходы, учитываемые при исчислении налоговой базы'],['1','2','3','4','5']],ti=0,te=0;
      ev.forEach(function(e,i){ti+=e.inc;te+=e.exp;r3.push([i+1,e.doc,e.t,e.inc?R2(e.inc):'',e.exp?R2(e.exp):'']);});
      r3.push(['','','Итого за '+mLabel(m).toLowerCase(),R2(ti),reg.mode==='usn15'?R2(te):'']);
      sheets.push({name:'КУДиР раздел I',rows:r3,widths:[8,30,52,20,20]});
      if(reg.mode==='usn6'&&isIP()&&A0){var r4=[['Книга учёта · Раздел IV. Страховые взносы, уменьшающие налог · '+mLabel(m)],['№ п/п','Дата и номер документа','Содержание','Взносы ИП за себя','Итого']],k4=0;
        A0.rows.forEach(function(r){if(r.src!=='contrib')return;r.rec.forEach(function(e){if(inM(e.d)){k4++;r4.push([k4,dd(e.d),r.what,R2(e.a),R2(e.a)]);}});});
        sheets.push({name:'КУДиР раздел IV',rows:r4,widths:[8,22,40,18,14]});}
    }
    // 4. реализация — выполненные сделки месяца
    var r5=[['Дата продажи (выезд «Готово» или подпись)','КП','Клиент','ИНН клиента','Сумма','в т. ч. НДС','Финансы']],s5=0,vr=reg.mode==='osno'?vo:reg.mode==='usnvat'?(N(reg.vat)||5):0;
    allDeals().forEach(function(c){var sd=kpAcct.saleDate(c);if(!inM(sd))return;s5+=c.revenue;r5.push([dd(sd),c.num,c.q.clientName||'',cInn(c.q),R2(c.revenue),vr?R2(c.revenue*vr/(100+vr)):'',c.closed?'закрыты':'открыты']);});
    r5.push(['Итого','','','',R2(s5),vr?R2(s5*vr/(100+vr)):'','']);sheets.push({name:'Реализация',rows:r5,widths:[18,10,28,14,12,12,10]});
    // 5. зарплата
    var r6=[['Сотрудник','Роль','Оклад','% с продаж','Монтажи','Премия','Вычет','Начислено','Аванс','Удержано: деньги на руках','Расходы мастера к возврату','К выплате','Дата выплаты']];
    if(pay)pay.employees.forEach(function(e){var p=payrollFor(e,m,monthDeals(m));if(!p.accrued&&!p.adv&&!p.base)return;
      r6.push([e.name,(window.ROLE_LABELS&&ROLE_LABELS[e.role])||e.role||'',R2(p.base),R2(p.pct),R2(p.masterPay),R2(p.bonus),R2(p.ded),R2(p.accrued-p.cashAdd+p.cashDed),R2(p.adv),R2(p.cashDed),R2(p.cashAdd),R2(p.toPay),dd(p.adj.paidAt)]);});
    r6.push([]);r6.push(['НДФЛ сотрудников и страховые взносы с зарплаты CRM не считает — их считает бухгалтер.']);
    sheets.push({name:'Зарплата',rows:r6,widths:[24,14,10,10,10,10,10,12,10,14,14,12,12]});
    // 6. деньги у мастеров
    var fd=m+'-01',ld=kpAcct.lastDay(m),mm={};
    (D0.cash||[]).forEach(function(x){if(x.status!=='ok')return;var o=mm[x.master]=mm[x.master]||{b0:0,client:0,advance:0,handover:0,expense:0,other:0};
      var sg=/^(client|advance|payout|tosalary)$/.test(x.kind)?1:-1,a=N(x.amount);
      if(String(x.at)<fd)o.b0+=sg*a;else if(String(x.at)<=ld){if(x.kind==='client')o.client+=a;else if(x.kind==='advance')o.advance+=a;else if(x.kind==='handover')o.handover+=a;else if(x.kind==='expense')o.expense+=a;else o.other+=sg*a;}});
    var r7=[['Мастер','На начало месяца','Получил от клиентов','Выдано компанией','Сдал в кассу','Расходы по чекам','Прочее (зарплата, удержания)','На конец месяца']];
    Object.keys(mm).sort().forEach(function(k){var o=mm[k],end=o.b0+o.client+o.advance-o.handover-o.expense+o.other;r7.push([k,R2(o.b0),R2(o.client),R2(o.advance),R2(o.handover),R2(o.expense),R2(o.other),R2(end)]);});
    r7.push([]);r7.push(['Плюс — деньги компании у мастера, минус — компания должна мастеру.']);
    sheets.push({name:'Деньги у мастеров',rows:r7,widths:[24,14,14,14,14,14,16,14]});
    // 7. долги
    var r8=[['Клиенты должны нам (на сегодня)'],['КП','Клиент','ИНН','Сумма','Оплачено','Долг']];
    allDeals().filter(function(c){return kpFin.owes(c.q,c);}).forEach(function(c){r8.push([c.num,c.q.clientName||'',cInn(c.q),R2(c.revenue),R2(c.paid),R2(c.debt)]);});
    r8.push([]);r8.push(['Мы должны поставщикам (на '+dd(ld)+')']);r8.push(['Заказ','Поставщик','ИНН','Пришло товара на','Оплачено','Долг']);
    (D0.orders||[]).forEach(function(o){var got=(o.items||[]).reduce(function(s,it){return s+N(it.got)*N(it.price);},0),pd=(o.pays||[]).filter(function(p){return String(p.date)<=ld;}).reduce(function(s,p){return s+N(p.amount);},0);
      if(Math.abs(got-pd)>0.5){var s=kpAcct.supOf(o.supplierId);r8.push(['З-'+o.num,o.supplier||'',s&&s.inn||'',R2(got),R2(pd),R2(got-pd)]);}});
    sheets.push({name:'Долги',rows:r8,widths:[12,28,14,16,14,14]});
    // 8. налог
    var tx=taxOf(reg,taxMonth(m),[m]),r9=[['Налог · '+mLabel(m)+' · '+(kpFin.TAX_MODES[reg.mode]||'')],['Строка','Сумма']];
    tx.lines.forEach(function(x){r9.push([x.l,R2(x.v)]);});r9.push(['Налог за месяц',R2(tx.tax)]);
    r9.push([]);r9.push(['Подсказка для бухгалтера, а не декларация. Режим и ставки — «Настройки» → «Оплата и налог».']);
    sheets.push({name:'Налог',rows:r9,widths:[70,16]});
    // 9. проверка
    var r10=[['Проверка','Что нашли','Что сделать']];
    closeChecks(m).forEach(function(c){if(!c.items.length){r10.push([c.t,'всё в порядке','']);return;}c.items.forEach(function(x,i){r10.push([i?'':c.t,x.l,i?'':c.hint]);});});
    sheets.push({name:'Проверка',rows:r10,widths:[42,60,50]});
    kpXlsx.writeBook('Закрытие_месяца_'+m+'.xlsx',sheets);
  }

  function resExportTax(){
    if(!window.kpXlsx){toast('Экспорт недоступен','error');return;}
    var reg=curReg(),ms=perMonths(),list=ms.map(taxMonth),out=[['Месяц','Поступило','Облагается','Расходы','Налог']];
    list.forEach(function(a){out.push([mLabel(a.m),R(a.inc),R(a.taxed),R(a.exp),R(taxOf(reg,a,[a.m]).tax)]);});
    var T=taxSum(list);out.push(['Итого: '+perLabel(),R(T.inc),R(T.taxed),R(T.exp),R(taxOf(reg,T,ms).tax)]);out.push([]);out.push(['Режим: '+(kpFin.TAX_MODES[reg.mode]||''),'','','','']);
    kpXlsx.writeXlsx('Налог_'+perLabel().replace(/\s+/g,'_')+'.xlsx','Налог',out,[26,14,14,14,14]);
  }

  /* ── «Сверка» с клиентом: начислено — по выполнению (этап — по своему выезду), оплачено — по датам оплат ── */
  var rc={key:'',from:'',to:''};
  function clientKey(q){var c=q.client||{},o=c.org||{},inn=String(o.inn||c.inn||'').replace(/\D/g,''),ph=String(q.clientPhone||c.phone||'').replace(/\D/g,'').slice(-10);return inn?'i'+inn:ph?'p'+ph:'n'+String(q.clientName||'').trim().toLowerCase();}
  function clientList(){
    var by={};allDeals().forEach(function(c){var k=clientKey(c.q);if(k==='n')return;var o=(c.q.client&&c.q.client.org)||{};
      by[k]=by[k]||{key:k,name:String(o.name||c.q.clientName||'Без имени'),hint:o.inn?'ИНН '+o.inn:(c.q.clientPhone||''),deals:[]};by[k].deals.push(c);});
    return Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return a.name.localeCompare(b.name,'ru');});
  }
  function rcLabel(c){return c.name+(c.hint?' · '+c.hint:'');}
  function rcRows(cl){
    var ev=[];
    cl.deals.forEach(function(c){
      if(kpFin.impIdle(c))return;
      var ps=c.parts||[],multi=ps.length>1;
      if(multi)ps.forEach(function(p){if(p.done&&p.date)ev.push({date:String(p.date).slice(0,10),doc:'Выполнено · КП '+c.num+' · '+p.name,acc:p.rev,paid:0});});
      else{var st=c.q.st_at||{},dn=(ps[0]&&ps[0].done)||c.q.status==='done',dt=c.montageDate||String(st.done||'').slice(0,10);
        if(dn&&dt)ev.push({date:String(dt).slice(0,10),doc:'Выполнено · КП '+c.num,acc:c.revenue,paid:0});}
      var d=(kpFin.all()[c.num]&&kpFin.all()[c.num].data)||{};
      (d.payments||[]).forEach(function(p){var a=N(p.amount);if(a)ev.push({date:String(p.date||'').slice(0,10),doc:'Оплата · КП '+c.num+(p.method?' · '+p.method:''),acc:0,paid:a});});
    });
    return ev.sort(function(a,b){return a.date.localeCompare(b.date)||(b.acc-a.acc);});
  }
  function rcCalc(){
    var cl=clientList().filter(function(c){return c.key===rc.key;})[0];if(!cl)return null;
    var ev=rcRows(cl),open=0,rows=[],acc=0,paid=0;
    ev.forEach(function(e){if(rc.from&&e.date<rc.from)open+=e.acc-e.paid;else if(!rc.to||e.date<=rc.to){rows.push(e);acc+=e.acc;paid+=e.paid;}});
    var bal=open;rows.forEach(function(e){bal+=e.acc-e.paid;e.bal=bal;});
    return {cl:cl,open:open,rows:rows,acc:acc,paid:paid,close:open+acc-paid};
  }
  function drawRecon(){
    if(!rc.from)rc.from=new Date().getFullYear()+'-01-01';if(!rc.to)rc.to=today();
    var list=clientList(),cur=list.filter(function(c){return c.key===rc.key;})[0];
    var h='<div class="res-card res-rc-top"><label class="res-rc-f res-rc-cl"><span>Клиент</span><input class="emp-input" list="resRcList" placeholder="Имя, телефон или ИНН" value="'+E(cur?rcLabel(cur):'')+'" data-kp-change="resRcPick(this.value)"/></label>'+
      '<datalist id="resRcList">'+list.map(function(c){return '<option value="'+E(rcLabel(c))+'">';}).join('')+'</datalist>'+
      '<label class="res-rc-f"><span>С</span><input class="emp-input" type="date" value="'+E(rc.from)+'" data-kp-change="resRcSet(\'from\',this.value)"/></label>'+
      '<label class="res-rc-f"><span>По</span><input class="emp-input" type="date" value="'+E(rc.to)+'" data-kp-change="resRcSet(\'to\',this.value)"/></label></div>';
    var r=rcCalc();
    if(!r)return h+'<div class="res-note">Выберите клиента — покажу начисления, оплаты и долг за период.</div>';
    h+='<div class="res-tiles">'+tile('Долг на '+fullDate(rc.from),money(r.open),r.open>0.5?'res-neg':'')+tile('Начислено',money(r.acc))+tile('Оплачено',money(r.paid))+
      tile((r.close<-0.5?'Переплата':'Долг')+' на '+fullDate(rc.to),money(Math.abs(r.close)),r.close>0.5?'res-neg':r.close<-0.5?'res-pos':'')+'</div>';
    h+='<div class="res-card"><div class="res-rc-act"><button class="btn btn-ghost btn-sm" data-kp-click="resExportRecon()">'+EXP_ICO+' Экспорт</button><button class="btn btn-primary btn-sm" data-kp-click="resPrintRecon()">Акт сверки</button></div>'+
      '<div class="res-table-wrap"><table class="wh-tbl res-tbl"><thead><tr><th>Дата</th><th>Документ</th><th class="ta-r">Начислено</th><th class="ta-r">Оплачено</th><th class="ta-r">Остаток</th></tr></thead><tbody>'+
      (r.rows.length?r.rows.map(function(e){return '<tr class="wh-row"><td>'+fullDate(e.date)+'</td><td>'+E(e.doc)+'</td><td class="ta-r">'+(e.acc?money(e.acc):'—')+'</td><td class="ta-r">'+(e.paid?money(e.paid):'—')+'</td><td class="ta-r">'+money(e.bal)+'</td></tr>';}).join('')
        :'<tr><td colspan="5" class="wh-empty">За период движений нет</td></tr>')+'</tbody></table></div>'+
      '<div class="fin-muted fin-small">Начислено — когда работы выполнены (этап КП — по своему выезду), оплачено — по датам оплат в «Финансах сделки».</div></div>';
    return h;
  }
  function resRcPick(v){var c=clientList().filter(function(x){return rcLabel(x)===v;})[0];rc.key=c?c.key:'';draw();}
  function resRcSet(k,v){rc[k]=v;draw();}
  function resExportRecon(){
    var r=rcCalc();if(!r||!window.kpXlsx){toast('Выберите клиента','error');return;}
    var out=[['Сверка: '+r.cl.name,'','','',''],['Период',fullDate(rc.from)+' — '+fullDate(rc.to),'','',''],[],['Дата','Документ','Начислено','Оплачено','Остаток'],['','Остаток на начало','','',R(r.open)]];
    r.rows.forEach(function(e){out.push([fullDate(e.date),e.doc,R(e.acc),R(e.paid),R(e.bal)]);});
    out.push(['','Итого',R(r.acc),R(r.paid),R(r.close)]);
    kpXlsx.writeXlsx('Сверка_'+r.cl.name.replace(/[^\wа-яё]+/gi,'_').slice(0,40)+'.xlsx','Сверка',out,[12,46,14,14,14]);
  }
  function resPrintRecon(){
    var r=rcCalc();if(!r){toast('Выберите клиента','error');return;}
    var m=typeof kpDocMaster==='function'?kpDocMaster():(window.settings||{}),us=m.company||'Исполнитель',them=r.cl.name;
    var tr=function(c){return '<tr>'+c.map(function(x,i){return '<td'+(i>1?' style="text-align:right;white-space:nowrap"':'')+'>'+x+'</td>';}).join('')+'</tr>';};
    var body='<h2 style="text-align:center;font-size:16px;margin:0 0 4px">Акт сверки взаимных расчётов</h2><div style="text-align:center;font-size:12px;margin-bottom:12px">за период с '+fullDate(rc.from)+' по '+fullDate(rc.to)+' между '+E(us)+' и '+E(them)+'</div>'+
      '<table style="width:100%;border-collapse:collapse;font-size:12px" border="1" cellpadding="5"><thead><tr><th>Дата</th><th>Документ</th><th>Начислено</th><th>Оплачено</th><th>Остаток</th></tr></thead><tbody>'+
      tr(['','Остаток на '+fullDate(rc.from),'','',money(r.open)])+r.rows.map(function(e){return tr([fullDate(e.date),E(e.doc),e.acc?money(e.acc):'',e.paid?money(e.paid):'',money(e.bal)]);}).join('')+
      tr(['','<b>Обороты за период</b>','<b>'+money(r.acc)+'</b>','<b>'+money(r.paid)+'</b>',''])+'</tbody></table>'+
      '<p style="font-size:12px;margin-top:12px"><b>По данным '+E(us)+' на '+fullDate(rc.to)+' '+(Math.abs(r.close)<0.5?'задолженности нет':r.close>0?'задолженность '+E(them)+' составляет '+money(r.close):'переплата '+E(them)+' составляет '+money(-r.close))+'.</b></p>'+
      '<table style="width:100%;margin-top:36px;font-size:12px"><tr><td style="width:50%;padding-right:20px;vertical-align:top">От '+E(us)+'<br><br>_____________________ '+E(m.signer||'')+'<br><span style="font-size:10px;color:#666">М.П.</span></td><td style="vertical-align:top">От '+E(them)+'<br><br>_____________________<br><span style="font-size:10px;color:#666">М.П.</span></td></tr></table>';
    var w=(window.kpDocWin?kpDocWin():window.open('','_blank'));if(!w){toast('Разрешите всплывающие окна','error');return;}
    w.document.open();w.document.write('<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Акт сверки</title><style>body{font-family:Arial,sans-serif;color:#111;max-width:800px;margin:24px auto;padding:0 16px}td,th{overflow-wrap:anywhere}@media print{body{margin:0}}</style></head><body>'+body+'</body></html>');w.document.close();setTimeout(function(){try{w.print();}catch(e){}},300);
  }

  /* ── экспорт в Excel ── */
  var EXP_ICO='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1v10M4 7l4 4 4-4"/><path d="M2 13h12"/></svg>';
  function expBtn(fn){return '<button class="btn btn-ghost btn-sm res-exp" data-kp-click="'+fn+'()">'+EXP_ICO+' Экспорт</button>';}
  function R(n){return Math.round(n||0);}
  function fullDate(s){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'.'+m[2]+'.'+m[1]:'';}
  function resExportDeals(){
    if(!window.kpXlsx){toast('Экспорт недоступен','error');return;}
    var ds=monthDeals(month).sort(function(a,b){return String(a.montageDate).localeCompare(String(b.montageDate));});
    if(ownOnly())ds=ds.filter(function(c){return c.manager===me();});
    if(!ds.length){toast('В этом месяце сделок нет','error');return;}
    var head=['Дата монтажа','КП','Клиент','Адрес','Менеджер','Мастер(а)','Сумма','Получено','Долг','Комиссия','Закуп','Материалы','Транспорт','Доставка','Налог','Прочее','ЗП мастеров','Прибыль','Финансы закрыты'];
    var rows=[head],t=new Array(head.length).fill(0);
    ds.forEach(function(c){
      var q=c.q||{};
      var r=[fullDate(c.montageDate),c.num+(c.partName?' · '+c.partName:''),q.clientName||'',(q.client&&q.client.addr)||q.clientAddress||'',c.manager||'',
        c.masters.map(function(x){return x.name;}).join(', '),R(c.revenue),R(c.paid),R(Math.max(0,c.debt)),R(c.commission),R(c.purchase),R(c.materials),
        R(c.transport),R(c.delivery),R(c.tax),R(c.other),R(c.masterTotal),R(c.profit),c.closed?'да':'нет'];
      for(var i=6;i<=17;i++)t[i]+=r[i];
      rows.push(r);
    });
    t[0]='Итого';t[1]=ds.length+' '+plural(ds.length,'сделка','сделки','сделок');for(var i=2;i<6;i++)t[i]='';t[18]='';
    rows.push(t);
    kpXlsx.writeXlsx('Итоги_сделки_'+month+'.xlsx','Сделки '+month,rows,[12,10,24,30,18,22,11,11,10,10,11,11,10,10,10,10,12,12,10]);
  }
  async function resExportPay(){
    if(!window.kpXlsx){toast('Экспорт недоступен','error');return;}
    if(!pay)await loadPayroll(true);
    if(!pay){toast('Не удалось загрузить зарплату','error');return;}
    var ds=monthDeals(month);
    var emps=pay.employees.slice().sort(function(a,b){return (a.role==='master')-(b.role==='master')||String(a.name).localeCompare(String(b.name),'ru');});
    var head=['Сотрудник','Роль','Оклад','База %','Сделок','Процент','Монтажи','ЗП за монтажи','Премия','Вычет','Аванс','К выплате','Комментарий'];
    var rows=[head],tot=0;
    emps.forEach(function(e){
      var p=payrollFor(e,month,ds),lbl=(window.ROLE_LABELS&&ROLE_LABELS[e.role])||e.role||'';
      tot+=p.toPay;
      rows.push([e.name||'',lbl,R(p.base),R(p.basis),p.deals,R(p.pct),p.montages,R(p.masterPay),R(p.bonus),R(p.ded),R(p.adv),R(p.toPay),p.adj.note||'']);
    });
    if(!pay.selfOnly)rows.push(['Итого','','','','','','','','','','',R(tot),'']);
    kpXlsx.writeXlsx((pay.selfOnly?'Моя_зарплата_':'Зарплата_')+month+'.xlsx','Зарплата '+month,rows,[24,14,11,12,8,11,9,13,10,10,10,12,30]);
  }

  /* ── действия ── */
  function resTab(t){tab=t;editTerms=null;render();}
  function resSetMonth(m){month=m;editTerms=null;draw();}
  function resOnlyOpen(){onlyOpen=!onlyOpen;draw();}
  function resTerms(id){editTerms=id;draw();}
  function resTierAdd(){var w=document.getElementById('rtTiers');if(w)w.insertAdjacentHTML('beforeend',tierRow({upTo:'',pct:''}));}
  async function resTermsSave(id){
    var tiers=[].map.call(document.querySelectorAll('#rtTiers .res-tier'),function(r){var i=r.querySelectorAll('input');return {upTo:i[0].value===''?null:N(i[0].value),pct:i[1].value===''?'':N(i[1].value)};}).filter(function(t){return t.pct!=='';});
    var terms={base:N(document.getElementById('rtBase').value),basis:document.getElementById('rtBasis').value,tiers:tiers,
      tierMode:document.getElementById('rtMode').value,onlyClosed:document.getElementById('rtClosed').checked};
    var res=await sb.rpc('kp_save_salary_terms',Object.assign(rpcAuthParams(),{p_employee_id:id,p_terms:terms}));
    if(!ok(res)){toast((res.data&&res.data.message)||'Не сохранено — проверьте интернет','error');return;}
    pay.terms[id]=terms;editTerms=null;draw();toast('Условия оплаты сохранены','success');
  }
  function resAdj(id,k,v){
    if(!pay)return;var key=id+'|'+month,a=pay.months[key]=Object.assign({},pay.months[key]||{});
    a[k]=k==='note'||k==='paidAt'?v:(v===''?'':Math.max(0,N(v)));
    var e=pay.employees.filter(function(x){return x.id===id;})[0];
    if(e){var p=payrollFor(e,month,monthDeals(month)),el=document.getElementById('resPay-'+id);if(el)el.textContent=money(p.toPay);}
    clearTimeout(adjTimers[key]);var m=month;
    adjTimers[key]=setTimeout(async function(){
      var res=await sb.rpc('kp_save_salary_month',Object.assign(rpcAuthParams(),{p_employee_id:id,p_month:m,p_data:pay.months[id+'|'+m]}));
      if(!ok(res))toast((res.data&&res.data.message)||'Начисление не сохранено','error');
    },700);
  }
  function expItems(){exp=exp||{};exp[month]=exp[month]||[];return exp[month];}
  function expSave(){
    var st=document.getElementById('resExpStatus');if(st)st.textContent='Сохраняю…';
    clearTimeout(expTimer);var m=month;
    expTimer=setTimeout(async function(){
      var res=await sb.rpc('kp_save_company_expenses',Object.assign(rpcAuthParams(),{p_month:m,p_items:(exp[m]||[]).filter(function(x){return x.name||N(x.amount);})}));
      var s=document.getElementById('resExpStatus');
      if(!ok(res)){if(s)s.textContent='Не сохранено — проверьте интернет';toast((res.data&&res.data.message)||'Расходы не сохранены','error');}
      else if(s)s.textContent='Сохранено';
    },700);
  }
  function expTotals(){
    var ds=monthDeals(month),prof=ds.reduce(function(s,c){return s+c.profit;},0);
    var sal=pay?pay.employees.reduce(function(s,e){var p=payrollFor(e,month,ds);return s+(p.accrued-p.masterPay);},0):0;
    var sum=expItems().reduce(function(s,x){return s+N(x.amount);},0),net=prof-sal-sum;
    var a=document.getElementById('resExpSum');if(a)a.textContent='−'+money(sum);
    var b=document.getElementById('resNet');if(b){b.textContent=money(net);b.className=net>=0?'res-pos':'res-neg';}
  }
  function resExpSet(i,k,v){var it=expItems()[i];if(!it)return;if(k==='contrib'&&!v){delete it.contrib;}else if(k==='date'&&!v){delete it.date;}else it[k]=k==='amount'?(v===''?'':Math.max(0,N(v))):v;expTotals();expSave();}
  function resExpAdd(){expItems().push({name:'',amount:''});draw();var l=document.querySelectorAll('#resExpList .fin-line input');if(l.length)l[l.length-2].focus();}
  function resExpDel(i){expItems().splice(i,1);draw();expSave();}
  function resExpCopy(){var p=(exp&&exp[prevMonth(month)])||[];if(!p.length){toast('В прошлом месяце расходов нет','error');return;}exp[month]=JSON.parse(JSON.stringify(p));draw();expSave();}

  function plural(n,a,b,c){var m=n%10,h=n%100;return m===1&&h!==11?a:(m>=2&&m<=4&&(h<10||h>=20)?b:c);}
  function fmt(s){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'.'+m[2]:'—';}

  window.kpResultsRefresh=function(){var p=document.getElementById('page-accountant');if(p&&p.classList.contains('active')&&!document.querySelector('#resultsRoot :focus'))draw();};
  Object.assign(window,{renderResultsPage:render,resTab:resTab,resSetMonth:resSetMonth,resOnlyOpen:resOnlyOpen,resTerms:resTerms,resTierAdd:resTierAdd,
    resTermsSave:resTermsSave,resAdj:resAdj,resExpSet:resExpSet,resExpAdd:resExpAdd,resExpDel:resExpDel,resExpCopy:resExpCopy,resExportDeals:resExportDeals,resExportPay:resExportPay,resExportMoney:resExportMoney,resTaxPer:resTaxPer,resExportTax:resExportTax,resMonthClose:resMonthClose,resExportPack:resExportPack,resRcPick:resRcPick,resRcSet:resRcSet,resExportRecon:resExportRecon,resPrintRecon:resPrintRecon});
})();
