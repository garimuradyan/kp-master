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
  function allDeals(){
    if(!window.kpFin)return [];
    var fins=kpFin.all();
    var me0=me(),own=ownOnly();
    return (window.historyData||[]).filter(function(q){return !own||String(q.responsible_name||'').trim()===me0;}).map(function(q){return kpFin.compute(q,fins[String(q.num)]);});
  }
  function monthDeals(m){return allDeals().filter(function(c){return c.month===m;});}
  function months(){
    var s={};s[curMonth()]=1;allDeals().forEach(function(c){if(c.month)s[c.month]=1;});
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
    if(!isBoss())return null;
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
    var own=deals.filter(function(c){return c.manager===name&&(!t.onlyClosed||c.closed);});
    var basis=own.reduce(function(s,c){return s+(t.basis==='revenue'?c.revenue:c.profit);},0);
    var pct=tierPct(basis,t);
    var masterPay=0,montages=0;
    deals.forEach(function(c){c.masters.forEach(function(x){if(x.name===name){masterPay+=x.pay;montages++;}});});
    var base=N(t.base),bonus=N(adj.bonus),ded=N(adj.deduction),adv=N(adj.advance),cashDed=N(adj.cashDed),cashAdd=N(adj.cashAdd);
    return {e:e,t:t,adj:adj,deals:own.length,basis:basis,pct:pct,base:base,masterPay:masterPay,montages:montages,bonus:bonus,ded:ded,adv:adv,cashDed:cashDed,cashAdd:cashAdd,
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
    if(tab==='company'){await loadPayroll(true);await loadExpenses(true);}
    draw();
  }
  function draw(){
    var r=root();if(!r)return;
    if(tab==='cash'&&!(canPayEdit()&&window.kpCashDraw))tab='deals';
    if(tab==='cash'){var tb=[['deals','Сделки'],['money','Деньги'],['pay','Зарплата']];if(isBoss())tb.push(['company','Компания']);tb.push(['cash','Деньги у мастеров']);
      r.innerHTML='<div class="res-top"><div class="wh-tabs">'+tb.map(function(t){return '<button class="wh-tab'+(t[0]===tab?' on':'')+'" onclick="resTab(\''+t[0]+'\')">'+t[1]+'</button>';}).join('')+'</div></div><div id="cashRoot"></div>';
      kpCashDraw(document.getElementById('cashRoot'));return;}
    var ms=tab==='money'?payMonths():months();if(ms.indexOf(month)<0){ms.unshift(month);ms.sort().reverse();}
    var tabs=[['deals','Сделки'],['money','Деньги'],['pay',isManager()?'Моя зарплата':'Зарплата']];if(isBoss())tabs.push(['company','Компания']);if(canPayEdit()&&window.kpCashDraw)tabs.push(['cash','Деньги у мастеров']);
    if(!tabs.some(function(t){return t[0]===tab;}))tab='deals';
    var top='<div class="res-top"><select class="emp-input res-month" onchange="resSetMonth(this.value)" aria-label="Месяц">'+ms.map(function(m){return '<option value="'+m+'"'+(m===month?' selected':'')+'>'+mLabel(m)+'</option>';}).join('')+'</select>'+
      '<div class="wh-tabs">'+tabs.map(function(t){return '<button class="wh-tab'+(t[0]===tab?' on':'')+'" onclick="resTab(\''+t[0]+'\')">'+t[1]+'</button>';}).join('')+'</div>'+(tab==='deals'?expBtn('resExportDeals'):tab==='money'?expBtn('resExportMoney'):tab==='pay'?expBtn('resExportPay'):'')+'</div>';
    var body=tab==='deals'?drawDeals():tab==='money'?drawMoney():tab==='pay'?drawPay():drawCompany();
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
    html+='<div class="res-note">Финансы закрыты: <b>'+closed+'</b> из '+ds.length+(ds.length-closed?' · <button class="fin-link" onclick="resOnlyOpen()">'+(onlyOpen?'показать все':'показать незакрытые ('+(ds.length-closed)+')')+'</button>':'')+
      (drN?' · <span class="res-warn">'+drN+' '+plural(drN,'закрытая сделка изменилась','закрытые сделки изменились','закрытых сделок изменились')+' после закрытия — откройте, чтобы пересчитать или оставить</span>':'')+
      (noMont?' · <span class="res-warn">'+noMont+' '+plural(noMont,'сделка','сделки','сделок')+' с финансами без монтажа — в итоги не входят</span>':'')+'</div>';
    var list=(onlyOpen?ds.filter(function(c){return !c.closed;}):ds).sort(function(a,b){return String(b.montageDate).localeCompare(String(a.montageDate));});
    html+='<div class="res-card"><div class="res-table-wrap"><table class="wh-tbl res-tbl"><thead><tr><th>КП</th><th>Клиент</th><th>Монтаж</th><th>Менеджер</th><th class="ta-r">Сумма</th><th class="ta-r">Долг</th><th class="ta-r">Прибыль</th><th></th></tr></thead><tbody>'+
      (list.length?list.map(function(c){
        return '<tr class="wh-row res-click" onclick="openDealFinance(\''+E(c.num)+'\')"><td>'+E(c.num)+'</td><td>'+E(c.q.clientName||'')+'</td><td>'+fmt(c.montageDate)+'</td><td>'+E(c.manager||'—')+'</td>'+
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
    if(!isM&&(t.tiers||[]).length)rows.push(['% от '+(t.basis==='revenue'?'выручки':'прибыли')+' '+money(p.basis)+' ('+p.deals+' '+plural(p.deals,'сделка','сделки','сделок')+')',money(p.pct)]);
    if(p.masterPay||isM)rows.push(['Монтажи: '+p.montages,money(p.masterPay)]);
    if(p.cashAdd)rows.push(['Расходы мастера в ЗП','+'+money(p.cashAdd)]);
    if(p.cashDed)rows.push(['Удержано: деньги на руках','−'+money(p.cashDed)]);
    var id=e.id;
    var adj=edit?'<div class="res-adj">'+['bonus:Премия','deduction:Вычет','advance:Аванс'].map(function(x){var k=x.split(':');
        return '<label><span>'+k[1]+'</span><input class="fin-in" type="number" min="0" step="1" value="'+(p.adj[k[0]]||'')+'" placeholder="0" oninput="resAdj(\''+id+'\',\''+k[0]+'\',this.value)"/></label>';}).join('')+
        '<label class="res-adj-note"><span>Комментарий</span><input class="fin-in" maxlength="120" value="'+E(p.adj.note||'')+'" oninput="resAdj(\''+id+'\',\'note\',this.value)"/></label></div>'
      :((p.bonus?'<div class="fin-row"><span>Премия</span><span>+'+money(p.bonus)+'</span></div>':'')+(p.ded?'<div class="fin-row"><span>Вычет</span><span>−'+money(p.ded)+'</span></div>':'')+(p.adv?'<div class="fin-row"><span>Аванс выплачен</span><span>−'+money(p.adv)+'</span></div>':'')+(p.adj.note?'<div class="fin-muted fin-small">'+E(p.adj.note)+'</div>':''));
    var termsHtml=editTerms===id?termsForm(e,t):'';
    var noTerms=!isM&&!p.base&&!(t.tiers||[]).length?'<div class="fin-muted fin-small">Условия оплаты не заданы</div>':'';
    return '<div class="res-card res-pay"><div class="res-pay-h"><div><b>'+E(e.name)+'</b><div class="fin-muted fin-small">'+E(lbl)+'</div></div>'+
      (edit&&!isM&&editTerms!==id?'<button class="fin-link" onclick="resTerms(\''+id+'\')">Условия</button>':'')+'</div>'+termsHtml+noTerms+
      rows.map(function(r){return '<div class="fin-row"><span>'+r[0]+'</span><span>'+r[1]+'</span></div>';}).join('')+adj+
      '<div class="fin-row fin-strong res-topay"><span>К выплате</span><span id="resPay-'+id+'">'+money(p.toPay)+'</span></div></div>';
  }
  function termsForm(e,t){
    var tiers=(t.tiers&&t.tiers.length?t.tiers:[{upTo:'',pct:''}]);
    return '<div class="res-terms" id="resTermsForm">'+
      '<label><span>Оклад, ₽</span><input class="fin-in" id="rtBase" type="number" min="0" step="1" value="'+(t.base||'')+'" placeholder="0"/></label>'+
      '<label><span>Процент считать от</span><select class="fin-in" id="rtBasis"><option value="profit"'+(t.basis!=='revenue'?' selected':'')+'>прибыли сделок</option><option value="revenue"'+(t.basis==='revenue'?' selected':'')+'>выручки сделок</option></select></label>'+
      '<div class="res-tiers" id="rtTiers">'+tiers.map(tierRow).join('')+'</div>'+
      '<button class="fin-link" onclick="resTierAdd()">+ ступень</button>'+
      '<label><span>Как считать ступени</span><select class="fin-in" id="rtMode"><option value="whole"'+(t.tierMode!=='progressive'?' selected':'')+'>процент достигнутой ступени — на всю сумму</option><option value="progressive"'+(t.tierMode==='progressive'?' selected':'')+'>по частям: каждая часть по своей ступени</option></select></label>'+
      '<label class="res-check"><input type="checkbox" id="rtClosed"'+(t.onlyClosed?' checked':'')+'/> учитывать только сделки с закрытыми финансами</label>'+
      '<div class="fin-muted fin-small">Последняя ступень без суммы «до» — это «свыше».</div>'+
      '<div class="fin-actions"><button class="btn btn-ghost btn-sm" onclick="resTerms(null)">Отмена</button><button class="btn btn-primary btn-sm" onclick="resTermsSave(\''+e.id+'\')">Сохранить условия</button></div></div>';
  }
  function tierRow(t){return '<div class="res-tier"><span>до</span><input class="fin-in" type="number" min="0" step="1" value="'+(t.upTo==null?'':t.upTo)+'" placeholder="свыше"/><span>₽ —</span><input class="fin-in" type="number" min="0" max="100" step="0.1" value="'+(t.pct==null?'':t.pct)+'" placeholder="%"/><span>%</span><button class="fin-x" onclick="this.parentNode.remove()" aria-label="Удалить ступень">×</button></div>';}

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
    html+='<div class="res-card"><h4>Общие расходы</h4><div class="fin-muted fin-small">Аренда, реклама, связь и т. п. На сделки и зарплаты не влияют.</div><div id="resExpList">'+
      items.map(function(x,i){return '<div class="fin-line"><input class="fin-in" maxlength="80" placeholder="Статья" value="'+E(x.name||'')+'" oninput="resExpSet('+i+',\'name\',this.value)"/><input class="fin-in" type="number" min="0" step="1" placeholder="0" value="'+(x.amount||'')+'" oninput="resExpSet('+i+',\'amount\',this.value)"/><button class="fin-x" onclick="resExpDel('+i+')" aria-label="Удалить">×</button></div>';}).join('')+
      '</div><button class="fin-link fin-add" onclick="resExpAdd()">+ Добавить расход</button>'+
      (items.length?'':'<button class="fin-link fin-add" onclick="resExpCopy()">Перенести из '+mLabel(prevMonth(month)).toLowerCase()+'</button>')+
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
      return '<div class="fin-row res-click" onclick="openDealFinance(\''+E(c.num)+'\')"><span>КП '+E(c.num)+' · '+E(c.q.clientName||'')+(c.montageDate?' · монтаж '+fmt(c.montageDate):'')+'</span><span class="res-neg">'+money(c.debt)+'</span></div>';
    }).join('')+(dl.length>30?'<div class="fin-muted fin-small">и ещё '+(dl.length-30)+' — полный список в экспорте</div>':''):'<div class="fin-muted fin-small">Долгов нет</div>')+'</div></div>';
    html+='<div class="res-card"><div class="res-table-wrap"><table class="wh-tbl res-tbl"><thead><tr><th>Дата</th><th>КП</th><th>Клиент</th><th>Менеджер</th><th>Способ</th><th class="ta-r">Сумма</th></tr></thead><tbody>'+
      (rows.length?rows.map(function(r){
        return '<tr class="wh-row res-click" onclick="openDealFinance(\''+E(r.c.num)+'\')"><td>'+fmt(r.date)+'</td><td>'+E(r.c.num)+'</td><td>'+E(r.c.q.clientName||'')+'</td><td>'+E(r.c.manager||'—')+'</td><td>'+E(r.method)+'</td><td class="ta-r">'+money(r.amount)+'</td></tr>';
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

  /* ── экспорт в Excel ── */
  var EXP_ICO='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1v10M4 7l4 4 4-4"/><path d="M2 13h12"/></svg>';
  function expBtn(fn){return '<button class="btn btn-ghost btn-sm res-exp" onclick="'+fn+'()">'+EXP_ICO+' Экспорт</button>';}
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
      var r=[fullDate(c.montageDate),c.num,q.clientName||'',(q.client&&q.client.addr)||q.clientAddress||'',c.manager||'',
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
    a[k]=k==='note'?v:(v===''?'':Math.max(0,N(v)));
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
  function resExpSet(i,k,v){var it=expItems()[i];if(!it)return;it[k]=k==='amount'?(v===''?'':Math.max(0,N(v))):v;expTotals();expSave();}
  function resExpAdd(){expItems().push({name:'',amount:''});draw();var l=document.querySelectorAll('#resExpList .fin-line input');if(l.length)l[l.length-2].focus();}
  function resExpDel(i){expItems().splice(i,1);draw();expSave();}
  function resExpCopy(){var p=(exp&&exp[prevMonth(month)])||[];if(!p.length){toast('В прошлом месяце расходов нет','error');return;}exp[month]=JSON.parse(JSON.stringify(p));draw();expSave();}

  function plural(n,a,b,c){var m=n%10,h=n%100;return m===1&&h!==11?a:(m>=2&&m<=4&&(h<10||h>=20)?b:c);}
  function fmt(s){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'.'+m[2]:'—';}

  window.kpResultsRefresh=function(){var p=document.getElementById('page-accountant');if(p&&p.classList.contains('active')&&!document.querySelector('#resultsRoot :focus'))draw();};
  Object.assign(window,{renderResultsPage:render,resTab:resTab,resSetMonth:resSetMonth,resOnlyOpen:resOnlyOpen,resTerms:resTerms,resTierAdd:resTierAdd,
    resTermsSave:resTermsSave,resAdj:resAdj,resExpSet:resExpSet,resExpAdd:resExpAdd,resExpDel:resExpDel,resExpCopy:resExpCopy,resExportDeals:resExportDeals,resExportPay:resExportPay,resExportMoney:resExportMoney});
})();
