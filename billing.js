/* Учёт оплат за КП Мастер (migration_28) — только кабинет владельца сервиса (ключ is_admin).
   • Итоги: деньги за месяц, платят сейчас, кончается за 7 дней, с демо перешли, ушли, вернулись.
   • Столбики «деньги по месяцам» за год.
   • «Внести оплату»: тариф подставляет сумму и срок, видно «было до → станет до». Продление делает база.
   • Компании: статус, доступ до, сколько заплатили; по кнопке — история, отмена ошибочной оплаты,
     расчёт возврата по оферте (п. 4.7: прошедшие месяцы по цене месяца, из остатка — плата за отказ).
   • Выгрузка всех оплат в Excel. */
(function(){
  'use strict';
  var DAY=86400000;
  var b={conf:null,companies:[],payments:[],open:null,refund:null};
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(r){return r&&!r.error&&r.data&&r.data.ok!==false;}
  function msg(r,d){return(r&&r.data&&r.data.message)||d;}
  function toastMsg(t,k){if(typeof toast==='function')toast(t,k||'success');}
  function isAdminKey(){return !!(window.currentKeyData&&currentKeyData.is_admin);}
  function rub(n){return Math.round(Number(n)||0).toLocaleString('ru-RU')+' ₽';}
  function dRu(s){if(!s)return '—';var d=new Date(s);return isNaN(d)?'—':d.toLocaleDateString('ru-RU');}
  function iso(d){var z=new Date(d.getTime()-d.getTimezoneOffset()*60000);return z.toISOString().slice(0,10);}
  function addPeriod(d,m,days){var x=new Date(d);x.setMonth(x.getMonth()+(m||0));x.setDate(x.getDate()+(days||0));return x;}
  var MON=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
  function live(p){return !p.canceled;}
  function net(p){return live(p)?(Number(p.amount)||0)-(Number(p.refund)||0):0;}

  /* ── статус компании ── */
  function info(c){
    var ps=b.payments.filter(function(p){return p.key===c.id&&live(p);}).sort(function(a,x){return new Date(a.start)-new Date(x.start);});
    var total=ps.reduce(function(s,p){return s+net(p);},0);
    var exp=c.expires?new Date(c.expires):null,now=Date.now(),returned=false;
    for(var i=1;i<ps.length;i++)if(new Date(ps[i].start)-new Date(ps[i-1].expAfter)>DAY)returned=true;
    var st;
    if(!ps.length)st=exp&&exp>now?'demo':'gone-demo';
    else if(!exp||exp<=now)st='gone';
    else if(exp-now<=7*DAY)st='ending';
    else st='paying';
    return{ps:ps,total:total,status:st,returned:returned};
  }
  var ST={demo:['Демо','bill-st-demo'],'gone-demo':['Демо кончилось','bill-st-off'],gone:['Ушла','bill-st-off'],ending:['Кончается','bill-st-end'],paying:['Платит','bill-st-pay']};

  async function load(){
    var card=document.getElementById('adminBillCard');if(!card)return;
    if(!isAdminKey()){card.style.display='none';return;}
    card.style.display='';
    var r=await sb.rpc('kp_admin_billing',rpcAuthParams());
    var body=document.getElementById('adminBillBody');
    if(!ok(r)){body.innerHTML='<div class="wh-empty">'+esc(msg(r,'Не удалось загрузить оплаты'))+'</div>';return;}
    b.conf=r.data.conf||{};b.companies=r.data.companies||[];b.payments=r.data.payments||[];
    render();
  }

  function stats(){
    var now=new Date(),m0=now.getFullYear()*12+now.getMonth();
    var cur=0,prev=0;
    b.payments.forEach(function(p){var d=new Date(p.paid);var m=d.getFullYear()*12+d.getMonth();if(m===m0)cur+=net(p);else if(m===m0-1)prev+=net(p);});
    var n={paying:0,ending:0,demo:0,converted:0,gone:0,returned:0};
    b.companies.forEach(function(c){var i=info(c);
      if(i.status==='paying'||i.status==='ending')n.paying++;
      if(i.status==='ending')n.ending++;
      if(i.status==='demo')n.demo++;
      if(i.ps.length&&c.demo)n.converted++;
      if(i.status==='gone')n.gone++;
      if(i.returned)n.returned++;
    });
    var diff=cur-prev;
    return '<div class="bill-stats">'+
      tile('Деньги в этом месяце',rub(cur),prev||cur?(diff>=0?'+':'−')+rub(Math.abs(diff))+' к прошлому':'')+
      tile('Платят сейчас',n.paying,n.ending?'<span class="bill-warn">кончается за 7 дней: '+n.ending+'</span>':'')+
      tile('На демо',n.demo,'с демо перешли: '+n.converted)+
      tile('Ушли',n.gone,'вернулись: '+n.returned)+'</div>';
  }
  function tile(l,v,s){return '<div class="bill-tile"><div class="bill-tl">'+l+'</div><div class="bill-tv">'+v+'</div><div class="bill-ts">'+(s||'&nbsp;')+'</div></div>';}

  function chart(){
    var now=new Date(),cols=[],max=0;
    for(var i=11;i>=0;i--){var d=new Date(now.getFullYear(),now.getMonth()-i,1);cols.push({y:d.getFullYear(),m:d.getMonth(),v:0});}
    b.payments.forEach(function(p){var d=new Date(p.paid);cols.forEach(function(c){if(c.y===d.getFullYear()&&c.m===d.getMonth())c.v+=net(p);});});
    cols.forEach(function(c){if(c.v>max)max=c.v;});
    if(!max)return '<div class="bill-chart-empty fin-muted">Столбики по месяцам появятся после первой оплаты</div>';
    return '<div class="bill-chart" role="img" aria-label="Деньги по месяцам за год">'+cols.map(function(c){
      var h=Math.round(c.v/max*100);
      return '<div class="bill-col" title="'+MON[c.m]+' '+c.y+': '+rub(c.v)+'"><div class="bill-cv">'+(c.v?Math.round(c.v/1000)+'к':'')+'</div>'+
        '<div class="bill-bar" style="height:'+Math.max(h,c.v?3:0)+'%"></div><div class="bill-cm">'+MON[c.m]+'</div></div>';
    }).join('')+'</div>';
  }

  function form(){
    var t=b.conf.tariffs||[],ms=b.conf.methods||[];
    var comps=b.companies.slice().sort(function(a,x){return String(a.name).localeCompare(String(x.name),'ru');});
    return '<div class="bill-form"><div class="news-lbl span2">Внести оплату</div>'+
      '<div class="field span2"><label for="bfComp">Компания</label><select id="bfComp" data-kp-change="kpBillPrev()"><option value="">— выберите —</option>'+
        comps.map(function(c){return '<option value="'+Number(c.id)+'">'+esc(c.name||('#'+c.id))+' (№'+Number(c.id)+')</option>';}).join('')+'</select></div>'+
      '<div class="field"><label for="bfTariff">Тариф</label><select id="bfTariff" data-kp-change="kpBillTariff()">'+
        t.map(function(x,i){return '<option value="'+i+'">'+esc(x.name)+' — '+rub(x.amount)+'</option>';}).join('')+'<option value="own">Своя сумма и срок</option></select></div>'+
      '<div class="field"><label for="bfAmount">Сумма, ₽</label><input id="bfAmount" type="number" min="0" step="1" inputmode="numeric" data-kp-input="kpBillPrev()"/></div>'+
      '<div class="field"><label for="bfMonths">Месяцев</label><input id="bfMonths" type="number" min="0" step="1" inputmode="numeric" data-kp-input="kpBillPrev()"/></div>'+
      '<div class="field"><label for="bfDays">Дней (бонус)</label><input id="bfDays" type="number" min="0" step="1" inputmode="numeric" value="0" data-kp-input="kpBillPrev()"/></div>'+
      '<div class="field"><label for="bfMethod">Как оплатили</label><select id="bfMethod">'+ms.map(function(x){return '<option>'+esc(x)+'</option>';}).join('')+'</select></div>'+
      '<div class="field"><label for="bfDate">Дата оплаты</label><input id="bfDate" type="date" value="'+iso(new Date())+'"/></div>'+
      '<div class="field span2"><label for="bfNote">Заметка</label><input id="bfNote" maxlength="300" placeholder="Например: перевод от Иванова, чек №…"/></div>'+
      '<div class="span2 bill-prev" id="bfPrev"></div>'+
      '<div class="span2 bill-form-foot"><button class="btn btn-primary" data-kp-click="kpBillAdd(this)">Внести и продлить доступ</button>'+
        '<span class="fin-muted fin-small">Не забудьте выбить чек в «Мой налог»</span></div></div>';
  }

  function table(){
    var rows=b.companies.map(function(c){return{c:c,i:info(c)};});
    var ord={ending:0,paying:1,demo:2,gone:3,'gone-demo':4};
    rows.sort(function(a,x){return ord[a.i.status]-ord[x.i.status]||x.i.total-a.i.total;});
    if(!rows.length)return '<div class="wh-empty">Компаний пока нет</div>';
    return '<div class="bill-tbl-wrap"><table class="admin-table bill-tbl"><thead><tr><th>Компания</th><th>Статус</th><th>Доступ до</th><th>Оплачено</th><th></th></tr></thead><tbody>'+
      rows.map(function(r){var c=r.c,s=ST[r.i.status];
        var row='<tr><td><b>'+esc(c.name||'—')+'</b> <span class="fin-muted fin-small">№'+Number(c.id)+'</span></td>'+
          '<td><span class="bill-st '+s[1]+'">'+s[0]+'</span>'+(r.i.returned?' <span class="bill-st bill-st-back">вернулась</span>':'')+'</td>'+
          '<td>'+dRu(c.expires)+'</td><td class="bill-num">'+(r.i.total?rub(r.i.total):'—')+'</td>'+
          '<td><button class="btn btn-ghost btn-sm" data-kp-click="kpBillOpen('+Number(c.id)+')">'+(b.open===c.id?'Скрыть':'Оплаты')+'</button></td></tr>';
        if(b.open===c.id)row+='<tr class="bill-open-row"><td colspan="5">'+hist(c,r.i)+'</td></tr>';
        return row;
      }).join('')+'</tbody></table></div>';
  }

  function hist(c,i){
    var all=b.payments.filter(function(p){return p.key===c.id;});
    if(!all.length)return '<div class="fin-muted">Оплат ещё не было</div>';
    return '<div class="bill-hist">'+all.map(function(p){
      var term=(p.months?p.months+' мес.':'')+(p.days?(p.months?' + ':'')+p.days+' дн.':'');
      var h='<div class="bill-pay'+(p.canceled?' bill-canceled':'')+'"><div><b>'+rub(p.amount)+'</b> · '+dRu(p.paid)+' · '+esc(term)+' · '+esc(p.method||'')+
        '<div class="fin-muted fin-small">Период: '+dRu(p.start)+' — '+dRu(p.expAfter)+(p.note?' · '+esc(p.note):'')+'</div>'+
        (p.canceled?'<div class="fin-muted fin-small">Отменена '+dRu(p.canceled)+'</div>':'')+
        (p.refund!=null?'<div class="bill-warn fin-small">Возврат '+rub(p.refund)+' от '+dRu(p.refundAt)+'</div>':'')+'</div>';
      if(!p.canceled){
        h+='<div class="bill-pay-act">'+(p.refund==null&&new Date(p.expAfter)>new Date()?'<button class="btn btn-ghost btn-sm" data-kp-click="kpBillRefund('+Number(p.id)+')">Посчитать возврат</button>':'')+
          '<button class="btn btn-ghost btn-sm" data-kp-click="kpBillCancel('+Number(p.id)+')">Отменить (ошибка)</button></div>';
      }
      h+='</div>';
      if(b.refund===p.id)h+=refundBox(p);
      return h;
    }).join('')+'</div>';
  }

  /* расчёт возврата по оферте, п. 4.7 */
  function refundCalc(p){
    var mp=Number(b.conf.month_price)||0,fee=Number(b.conf.refund_fee)||0,amount=Number(p.amount)||0;
    var start=new Date(p.start).getTime(),now=Date.now();
    var used=now<=start?0:Math.ceil((now-start)/(30*DAY));
    if(p.months<=1&&!p.days)return{used:used,usedSum:amount,rest:0,fee:0,back:0,note:'Тариф на 1 месяц не возвращается'};
    var usedSum=Math.min(amount,used*mp),rest=Math.max(0,amount-usedSum),f=Math.round(rest*fee/100);
    return{used:used,usedSum:usedSum,rest:rest,fee:f,back:Math.floor(rest-f),note:''};
  }
  function refundBox(p){
    var r=refundCalc(p);
    return '<div class="bill-refund"><div class="news-lbl">Возврат по заявлению</div>'+
      '<div class="bill-calc">Оплачено: <b>'+rub(p.amount)+'</b><br>'+
      'Прошло месяцев: <b>'+r.used+'</b> × '+rub(b.conf.month_price)+' = '+rub(r.usedSum)+'<br>'+
      'Остаток: '+rub(r.rest)+' − плата за отказ '+Number(b.conf.refund_fee)+'% ('+rub(r.fee)+')<br>'+
      'К возврату: <b>'+rub(r.back)+'</b>'+(r.note?'<br><span class="bill-warn">'+esc(r.note)+'</span>':'')+'</div>'+
      '<div class="bill-form"><div class="field"><label for="brAmount">Сумма возврата, ₽</label><input id="brAmount" type="number" min="0" step="1" value="'+r.back+'"/></div>'+
      '<div class="field"><label for="brDate">Дата возврата</label><input id="brDate" type="date" value="'+iso(new Date())+'"/></div>'+
      '<label class="news-ack-chk span2"><input type="checkbox" id="brClose" checked/> Закрыть доступ компании сейчас</label>'+
      '<div class="span2 bill-form-foot"><button class="btn btn-primary btn-sm" data-kp-click="kpBillRefundSave('+Number(p.id)+',this)">Записать возврат</button>'+
      '<button class="btn btn-ghost btn-sm" data-kp-click="kpBillRefund(0)">Отмена</button>'+
      '<span class="fin-muted fin-small">Деньги переводите сами; в «Мой налог» — сторнировать чек</span></div></div></div>';
  }

  function render(){
    var body=document.getElementById('adminBillBody');if(!body)return;
    body.innerHTML=stats()+chart()+form()+
      '<div class="bill-list-head"><div class="news-lbl">Компании</div><button class="btn btn-ghost btn-sm" data-kp-click="kpBillExport()">Выгрузить оплаты в Excel</button></div>'+table();
    tariff();
  }

  function tariff(){
    var s=document.getElementById('bfTariff');if(!s)return;
    var t=(b.conf.tariffs||[])[s.value];
    if(t){document.getElementById('bfAmount').value=t.amount;document.getElementById('bfMonths').value=t.months;document.getElementById('bfDays').value=0;}
    prev();
  }
  function prev(){
    var el=document.getElementById('bfPrev');if(!el)return;
    var id=Number(document.getElementById('bfComp').value),c=b.companies.filter(function(x){return x.id===id;})[0];
    if(!c){el.innerHTML='<span class="fin-muted">Выберите компанию — покажу, до какого числа продлится доступ</span>';return;}
    var m=+document.getElementById('bfMonths').value||0,d=+document.getElementById('bfDays').value||0;
    var old=c.expires?new Date(c.expires):null,base=old&&old>new Date()?old:new Date();
    var w=tooBig(m,d,base);
    el.innerHTML='Доступ: было до <b>'+(old?dRu(old):'—')+'</b>'+(old&&old<=new Date()?' (уже кончился, считаем с сегодня)':'')+
      ' → станет до <b>'+(m||d?dRu(addPeriod(base,m,d)):'—')+'</b>'+(w?'<div class="bill-warn">'+esc(w)+'</div>':'');
  }
  // защита от лишнего нуля: та же граница, что в базе (migration_32)
  var MAXD=3650;
  function tooBig(m,d,base){
    if(m>60||d>MAXD)return 'Слишком большой срок: не больше 60 месяцев и 3650 дней. Проверьте, нет ли лишнего нуля';
    if((m||d)&&addPeriod(base||new Date(),m,d)>new Date(Date.now()+(MAXD+1)*DAY))return 'Доступ выйдет дальше 10 лет от сегодня — проверьте срок. Неверную дату «было до» исправьте кнопкой «Дата» в списке компаний';
    return '';
  }
  async function add(btn){
    var id=Number(document.getElementById('bfComp').value);
    if(!id){toastMsg('Выберите компанию','error');return;}
    var amount=document.getElementById('bfAmount').value,m=+document.getElementById('bfMonths').value||0,d=+document.getElementById('bfDays').value||0;
    if(amount===''||+amount<0){toastMsg('Укажите сумму','error');return;}
    if(!m&&!d){toastMsg('Укажите срок','error');return;}
    var cc=b.companies.filter(function(x){return x.id===id;})[0],ce=cc&&cc.expires?new Date(cc.expires):null;
    var big=tooBig(m,d,ce&&ce>new Date()?ce:new Date());if(big){toastMsg(big,'error');return;}
    var ts=document.getElementById('bfTariff'),t=(b.conf.tariffs||[])[ts.value];
    btn.disabled=true;
    var r=await sb.rpc('kp_admin_pay_add',Object.assign(rpcAuthParams(),{p_company:id,p_amount:+amount,p_months:m,p_days:d,
      p_tariff:t&&+t.amount===+amount&&+t.months===m&&!d?t.name:'Своя сумма',p_method:document.getElementById('bfMethod').value,
      p_paid_at:document.getElementById('bfDate').value||null,p_note:document.getElementById('bfNote').value}));
    btn.disabled=false;
    if(!ok(r)){toastMsg(msg(r,'Не удалось внести оплату'),'error');return;}
    toastMsg('Оплата внесена, доступ до '+dRu(r.data.expires));
    b.open=id;load();
  }
  function open(id){b.open=b.open===id?null:id;b.refund=null;var w=document.querySelector('.bill-tbl-wrap');if(w)w.outerHTML=table();}
  function refund(id){b.refund=id||null;var w=document.querySelector('.bill-tbl-wrap');if(w)w.outerHTML=table();}
  function cancel(id){
    var go=async function(){var r=await sb.rpc('kp_admin_pay_cancel',Object.assign(rpcAuthParams(),{p_id:id}));
      if(!ok(r)){toastMsg(msg(r,'Не удалось отменить'),'error');return;}toastMsg('Оплата отменена, срок доступа уменьшен');load();};
    if(typeof appConfirm==='function')appConfirm('Отменить оплату? Это для ошибочных записей: срок доступа компании уменьшится на этот период.',go,'Отменить оплату');else go();
  }
  async function refundSave(id,btn){
    var a=document.getElementById('brAmount').value;
    if(a===''||+a<0){toastMsg('Укажите сумму возврата','error');return;}
    btn.disabled=true;
    var r=await sb.rpc('kp_admin_pay_refund',Object.assign(rpcAuthParams(),{p_id:id,p_amount:+a,p_refund_at:document.getElementById('brDate').value||null,
      p_close:document.getElementById('brClose').checked}));
    btn.disabled=false;
    if(!ok(r)){toastMsg(msg(r,'Не удалось записать возврат'),'error');return;}
    toastMsg('Возврат записан');b.refund=null;load();
  }
  function exportXlsx(){
    var X=window.kpXlsx;if(!X){toastMsg('Excel ещё загружается, попробуйте ещё раз','error');return;}
    var rows=[['Дата оплаты','Компания','№','Сумма','Месяцев','Дней','Тариф','Как оплатили','С','По','Возврат','Дата возврата','Отменена','Заметка']];
    b.payments.forEach(function(p){rows.push([dRu(p.paid),p.company||'',p.key||'',Number(p.amount)||0,p.months||0,p.days||0,p.tariff||'',p.method||'',
      dRu(p.start),dRu(p.expAfter),p.refund!=null?Number(p.refund):'',p.refundAt?dRu(p.refundAt):'',p.canceled?dRu(p.canceled):'',p.note||'']);});
    X.writeXlsx('Оплаты_КП_Мастер_'+iso(new Date())+'.xlsx','Оплаты',rows,[12,28,6,10,8,6,14,16,12,12,10,12,12,30]);
  }

  /* ── список компаний: «+Дней» с подсказкой «станет до», минус — убавить, кнопка «Дата» ── */
  function compOf(id){return b.companies.filter(function(x){return x.id===id;})[0]||null;}
  function daysCalc(id,n){
    var c=compOf(id),old=c&&c.expires?new Date(c.expires):null,now=new Date(),nexp;
    if(n>0)nexp=new Date((old&&old>now?old:now).getTime()+n*DAY);
    else{nexp=new Date((old||now).getTime()+n*DAY);if(nexp<now)nexp=now;}
    return {c:c,old:old,nexp:nexp};
  }
  function daysErr(n,x){
    if(!n||isNaN(n))return 'Введите количество дней (с минусом — убавить)';
    if(n>MAXD||n<-MAXD)return 'Не больше 3650 дней за раз — проверьте, нет ли лишнего нуля';
    if(x.nexp>new Date(Date.now()+(MAXD+1)*DAY))return 'Получится дальше 10 лет от сегодня. Поставьте нужную дату кнопкой «Дата»';
    return '';
  }
  function daysHint(id){
    var inp=document.getElementById('d_'+id),h=document.getElementById('dh_'+id);if(!inp||!h)return;
    var v=inp.value.trim();if(!v){h.textContent='';h.className='bill-dhint';return;}
    var n=parseInt(v,10),x=daysCalc(id,n),e=daysErr(n,x);
    h.className='bill-dhint'+(e?' bad':'');
    h.textContent=e||('станет до '+dRu(x.nexp));
  }
  async function addDaysSafe(id){
    var inp=document.getElementById('d_'+id);if(!inp)return;
    var n=parseInt(inp.value,10),x=daysCalc(id,n),e=daysErr(n,x);
    if(e){toastMsg(e,'error');daysHint(id);return;}
    var name=x.c?(x.c.name||('№'+id)):('№'+id);
    var go=async function(){
      var r=await sb.rpc('kp_admin_add_days',Object.assign(rpcAuthParams(),{p_target_id:id,p_days:n}));
      if(!ok(r)){toastMsg(msg(r,'Ошибка'),'error');return;}
      inp.value='';toastMsg('Доступ до '+dRu(r.data.expires));loadAdminData();
    };
    var t='«'+name+'»: доступ был до '+(x.old?dRu(x.old):'—')+' → станет до '+dRu(x.nexp)+' ('+(n>0?'+':'')+n+' дн.). Верно?';
    if(typeof appConfirm==='function')appConfirm(t,go,n>0?'Продлить':'Убавить');else go();
  }
  function parseRu(s){
    var m=String(s||'').trim().match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/);if(!m)return null;
    var d=new Date(+m[3],+m[2]-1,+m[1]);
    return d.getDate()===+m[1]&&d.getMonth()===+m[2]-1?d:null;
  }
  function setDate(id){
    var c=compOf(id),old=c&&c.expires?new Date(c.expires):null;
    appPrompt('«'+(c&&c.name||('№'+id))+'»: доступ до какого числа? Формат ДД.ММ.ГГГГ (сейчас: '+(old?dRu(old):'—')+')',async function(v){
      var d=parseRu(v);
      if(!d){toastMsg('Дата в формате ДД.ММ.ГГГГ, например 31.12.2027','error');return;}
      var today=new Date();today.setHours(0,0,0,0);
      if(d<today||d>new Date(today.getTime()+MAXD*DAY)){toastMsg('Дата: от сегодня до 10 лет вперёд','error');return;}
      var r=await sb.rpc('kp_admin_set_expiry',Object.assign(rpcAuthParams(),{p_target:id,p_date:iso(d)}));
      if(!ok(r)){toastMsg(msg(r,'Не удалось поставить дату'),'error');return;}
      toastMsg('Доступ до '+dRu(r.data.expires));loadAdminData();
    },old&&old<new Date(Date.now()+MAXD*DAY)?dRu(old):dRu(new Date(Date.now()+30*DAY)));
  }
  function decorateKeys(){
    var body=document.getElementById('keysBody');if(!body)return;
    body.querySelectorAll('input[id^="d_"]').forEach(function(inp){
      if(inp.dataset.kpGuard)return;inp.dataset.kpGuard='1';
      var id=Number(inp.id.slice(2));
      inp.min='-3650';inp.max='3650';inp.title='Сколько дней добавить. С минусом — убавить';
      inp.addEventListener('input',function(){daysHint(id);});
      var btn=inp.nextElementSibling;while(btn&&btn.tagName!=='BUTTON')btn=btn.nextElementSibling;
      if(btn){
        var db=document.createElement('button');db.className='btn btn-ghost btn-sm';db.type='button';db.textContent='Дата';
        db.title='Поставить точную дату «доступ до» — чтобы исправить ошибку';db.onclick=function(){setDate(id);};
        btn.after(' ',db);
      }
      var h=document.createElement('div');h.className='bill-dhint';h.id='dh_'+id;
      inp.parentNode.insertBefore(h,inp);
    });
  }

  setTimeout(function hook(){
    var la=window.loadAdminData;
    if(typeof la!=='function'){setTimeout(hook,500);return;}
    window.addDays=addDaysSafe;
    var kb=document.getElementById('keysBody');
    if(kb&&!kb.__kpGuard){kb.__kpGuard=true;new MutationObserver(decorateKeys).observe(kb,{childList:true});decorateKeys();}
    if(!la.__kpBill){var w=function(){var r=la.apply(this,arguments);load();return r;};Object.keys(la).forEach(function(k){w[k]=la[k];});w.__kpBill=true;window.loadAdminData=w;}
  },1500);

  Object.assign(window,{kpBillLoad:load,kpBillTariff:tariff,kpBillPrev:prev,kpBillAdd:add,kpBillOpen:open,kpBillRefund:refund,
    kpBillCancel:cancel,kpBillRefundSave:refundSave,kpBillExport:exportXlsx,kpBillSetDate:setDate});
})();
