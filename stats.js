/* «Главная» (что горит сегодня + показатели месяца) и «Аналитика» (воронка, источники, скорость ответа,
   отказы, сезонность). Графики — Chart.js, грузится с cdn.jsdelivr.net только при открытии этих разделов.
   Стадия «Отказ»: при переходе спрашиваем причину (kp_update_quote_status, p_reason; migration_36).
   Деньги — по датам оплат из «Финансов сделки» (kpFin), как в «Итогах»; менеджер без галочки «деньги» видит только свои. */
(function(){
  'use strict';

  var CH_URL='https://cdn.jsdelivr.net/npm/chart.js@4.6.3/dist/chart.umd.min.js';
  var chLoad=null, charts={}, finAsked=false, hotOpen='';
  var MN=['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
  // стадии компании (stages.js): [ключ, название, цвет, часть f|w|r, спрятана]
  function ST(){return kpStages(true).map(function(s){return [s.k,s.n,s.c,s.p,s.off];});}
  var VISIT={inspection:'Осмотр',first_stage:'Первый этап',second_stage:'Второй этап',one_stage:'Монтаж',route:'Закладка трассы',ready_route:'Монтаж на трассу',maintenance:'ТО',repair:'Ремонт'};
  var CHAT={tg:'Telegram',wa:'WhatsApp',max:'Max',vk:'ВКонтакте',avito:'Авито',mail:'Почта'};
  var LOST_DEF=['Дорого','Выбрал другую компанию','Не дозвонились, пропал','Передумал, отложил','Нет технической возможности','Другое'];

  /* ── утилиты ── */
  function E(s){return typeof esc==='function'?esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function N(v){var n=parseFloat(String(v==null?'':v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:0;}
  function money(n){return Math.round(n||0).toLocaleString('ru-RU')+' ₽';}
  function short(n){n=n||0;var a=Math.abs(n);if(a>=1e6)return (n/1e6).toFixed(a>=1e7?0:1).replace('.',',').replace(',0','')+' млн';if(a>=1e3)return Math.round(n/1e3)+' тыс.';return String(Math.round(n));}
  function role(){var r=typeof getCrmRole==='function'?getCrmRole():'';r=document.body.dataset.crmRole||r;return (r==='superadmin'||r==='director'||!r)?'director':r;}
  function isBoss(){var r=role();return r==='director'||r==='admin';}
  function me(){return String((window.currentEmployeeData&&currentEmployeeData.name)||'').trim();}
  function quotes(){return (window.historyData||[]).filter(function(h){return !h.spam;});}
  function respOf(h){return String(h.responsible_name||'').trim();}
  function dk(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function mk(d){return dk(d).slice(0,7);}
  function D(v){if(!v)return null;var d=new Date(v);return isNaN(d)?null:d;}
  function created(h){var d=typeof _quoteDate==='function'?_quoteDate(h):D(h.created_at);return d&&!isNaN(d)?d:null;}
  function stAt(h,k){return D(h.st_at&&h.st_at[k]);}
  function status(h){return kpStKey(h.status);}
  function doneDate(h){return stAt(h,'done')||created(h);}
  function lostDate(h){return D(h.lost&&h.lost.at)||stAt(h,'lost')||created(h);}
  function ago(d){var m=Math.max(0,Math.round((Date.now()-d)/60000));if(m<60)return m+' мин';var h=Math.round(m/60);if(h<48)return h+' ч';return Math.round(h/24)+' дн';}
  function dur(min){if(min<60)return Math.round(min)+' мин';if(min<60*48)return (min/60).toFixed(1).replace('.',',').replace(',0','')+' ч';return Math.round(min/1440)+' дн';}
  function canMoney(){var r=role();return (r==='director'||r==='admin'||r==='accountant'||r==='manager')&&(!window.kpModOn||kpModOn('fin'));}
  function fins(){return window.kpFin?kpFin.all():{};}
  function dark(){return document.documentElement.getAttribute('data-theme')==='dark';}
  function css(v,f){var x=getComputedStyle(document.documentElement).getPropertyValue(v).trim();return x||f;}
  function th(){return {text:css('--text2','#525252'),muted:css('--text3','#737373'),grid:dark()?'rgba(255,255,255,.07)':'#e8edf5',surface:css('--surface','#fff'),ink:css('--text','#171717')};}
  function lostReasons(){var s=(window.settings&&settings.lostReasons)||null;return Array.isArray(s)&&s.length?s:LOST_DEF;}
  function sourceOf(h){
    if(h.imp)return 'Перенос';
    if(h.source==='call')return 'Звонки';
    if(h.source==='lead'){var L=h.lead||{};if(L.test)return '';var s=String(L.source||'');
      if(s.indexOf('chat_')===0)return CHAT[s.slice(5)]||'Чаты';return 'Сайт';}
    // КП составлено вручную, но клиент до этого писал, звонил или оставлял заявку (migration_49)
    var o=h.origin;if(o&&o.kind==='call')return 'Звонки';if(o&&o.kind==='chat')return CHAT[o.ch]||'Чаты';if(o&&o.kind==='site')return 'Сайт';
    return 'Вручную';
  }
  function scoped(h){ // что показывать на «Главной»: директору — всё, менеджеру — своё и свободные заявки
    if(isBoss()||role()==='accountant')return true;
    var r=respOf(h);return !r||r===me();
  }
  function ownOnly(h){if(isBoss()||role()==='accountant')return true;return respOf(h)===me();}

  /* ── Chart.js ── */
  function loadChart(){
    if(window.Chart)return Promise.resolve(true);
    if(chLoad)return chLoad;
    chLoad=new Promise(function(ok){var s=document.createElement('script');s.src=CH_URL;s.integrity='sha384-15+MaZPOQzB6LgzespevqKOM2SRE6r5627BhWsFOtm0OQQS0adbw35Gsmt3mxPVE';s.crossOrigin='anonymous';s.async=true;
      s.onload=function(){ok(true);};s.onerror=function(){chLoad=null;ok(false);};document.head.appendChild(s);});
    return chLoad;
  }
  var shadow={id:'kpShadow',beforeDatasetsDraw:function(c,a,o){var x=c.ctx;x.save();x.shadowColor=o.color||'rgba(37,99,235,.28)';x.shadowBlur=o.blur==null?14:o.blur;x.shadowOffsetY=o.y==null?8:o.y;},afterDatasetsDraw:function(c){c.ctx.restore();}};
  function vgrad(col,a1,a2){return function(ctx){var c=ctx.chart,a=c.chartArea;if(!a)return col;var g=c.ctx.createLinearGradient(0,a.top,0,a.bottom);g.addColorStop(0,hexA(col,a1));g.addColorStop(1,hexA(col,a2));return g;};}
  function hgrad(c1,c2){return function(ctx){var c=ctx.chart,a=c.chartArea;if(!a)return c2;var g=c.ctx.createLinearGradient(a.left,0,a.right,0);g.addColorStop(0,c1);g.addColorStop(1,c2);return g;};}
  function bgrad(c1,c2){return function(ctx){var c=ctx.chart,a=c.chartArea;if(!a)return c2;var g=c.ctx.createLinearGradient(0,a.top,0,a.bottom);g.addColorStop(0,c1);g.addColorStop(1,c2);return g;};}
  function hexA(h,a){h=h.replace('#','');var n=parseInt(h,16);return 'rgba('+(n>>16&255)+','+(n>>8&255)+','+(n&255)+','+a+')';}
  function draw(id,cfg){
    var cv=document.getElementById(id);if(!cv||!window.Chart)return;
    if(charts[id]){try{charts[id].destroy();}catch(e){}}
    charts[id]=new Chart(cv,cfg);
  }
  function baseOpts(t,fmt){
    // отступы: линии, точки и тень не касаются рамки карточки (просьба владельца 15.12.2026)
    return {responsive:true,maintainAspectRatio:false,animation:{duration:700,easing:'easeOutQuart'},layout:{padding:{top:12,right:14,bottom:2,left:4}},
      plugins:{legend:{display:false},tooltip:{backgroundColor:dark()?'#262626':'#0f1f3d',padding:10,cornerRadius:10,displayColors:false,
        callbacks:{label:function(i){return fmt?fmt(i.raw,i):String(i.raw);}}}},
      scales:{x:{grid:{display:false},border:{display:false},ticks:{color:t.muted,font:{size:11}}},
              y:{grid:{color:t.grid},border:{display:false},beginAtZero:true,grace:'8%',ticks:{color:t.muted,font:{size:11},maxTicksLimit:5,precision:0,callback:function(v){return fmt?short(v):v;}}}}};
  }
  function spark(id,data,col){
    draw(id,{type:'line',data:{labels:data.map(function(_,i){return i;}),datasets:[{data:data,borderColor:col,borderWidth:2,tension:.42,pointRadius:0,fill:true,backgroundColor:vgrad(col,.32,0)}]},
      options:{responsive:true,maintainAspectRatio:false,animation:{duration:600},layout:{padding:{top:6,right:3,bottom:3,left:3}},plugins:{legend:{display:false},tooltip:{enabled:false}},scales:{x:{display:false},y:{display:false,beginAtZero:true,grace:'10%'}},elements:{line:{capBezierPoints:true}}}});
  }
  function area(id,labels,data,col,fmt,extra){
    var t=th(),o=baseOpts(t,fmt);o.plugins.kpShadow={color:hexA(col,.35)};
    if(extra)o.plugins.tooltip.callbacks.afterLabel=extra;
    draw(id,{type:'line',plugins:[shadow],data:{labels:labels,datasets:[{data:data,borderColor:col,borderWidth:3,tension:.42,fill:true,
      pointRadius:3,pointHoverRadius:6,pointBackgroundColor:t.surface,pointBorderColor:col,pointBorderWidth:2,backgroundColor:vgrad(col,.38,0)}]},options:o});
  }
  function hbars(id,labels,data,c1,c2,fmt){
    var t=th(),o=baseOpts(t,fmt);o.indexAxis='y';o.plugins.kpShadow={color:hexA(c2,.3),blur:10,y:5};
    o.scales={x:{grid:{color:t.grid},border:{display:false},beginAtZero:true,ticks:{color:t.muted,font:{size:11},maxTicksLimit:5,callback:function(v){return fmt?(fmt===dur?dur(v):short(v)):v;}}},
              y:{grid:{display:false},border:{display:false},ticks:{color:t.text,font:{size:12}}}};
    draw(id,{type:'bar',plugins:[shadow],data:{labels:labels,datasets:[{data:data,backgroundColor:hgrad(c1,c2),borderRadius:8,borderSkipped:false,barThickness:18,minBarLength:4}]},options:o});
  }
  function vbars(id,labels,data,c1,c2,fmt,extra){
    var t=th(),o=baseOpts(t,fmt);o.plugins.kpShadow={color:hexA(c2,.3),blur:12,y:6};
    if(extra)o.plugins.tooltip.callbacks.afterLabel=extra;
    draw(id,{type:'bar',plugins:[shadow],data:{labels:labels,datasets:[{data:data,backgroundColor:bgrad(c1,c2),borderRadius:10,borderSkipped:false,maxBarThickness:38}]},options:o});
  }
  function donut(id,labels,data,cols,center,sub,opt){
    var t=th();opt=opt||{};
    draw(id,{type:'doughnut',plugins:[shadow,{id:'kpCenter',afterDraw:function(c){var x=c.ctx,a=c.chartArea,cx=(a.left+a.right)/2,cy=(a.top+a.bottom)/2;
        x.save();x.textAlign='center';x.fillStyle=t.ink;x.font='600 22px system-ui,sans-serif';x.fillText(center,cx,cy+4);
        x.font='12px system-ui,sans-serif';x.fillStyle=t.muted;x.fillText(sub,cx,cy+22);x.restore();}}],
      data:{labels:labels,datasets:[{data:data,backgroundColor:function(ctx){var cl=cols[ctx.dataIndex]||'#94a3b8',c=ctx.chart,a=c.chartArea;if(!a)return cl;var g=c.ctx.createLinearGradient(0,a.top,0,a.bottom);g.addColorStop(0,hexA(cl,.7));g.addColorStop(1,cl);return g;},
        borderWidth:3,borderColor:t.surface,borderRadius:6,hoverOffset:8}]},
      options:{responsive:true,maintainAspectRatio:false,cutout:'66%',animation:{duration:700},layout:{padding:16},
        plugins:{kpShadow:{color:'rgba(15,31,61,.22)',blur:12,y:6},legend:{display:false},
          tooltip:{backgroundColor:dark()?'#262626':'#0f1f3d',padding:10,cornerRadius:10,callbacks:{label:opt.tip||function(i){return ' '+i.label+': '+i.raw;}}}},
        onClick:opt.click?function(e,el){if(el&&el.length)opt.click(el[0].index);}:undefined,
        onHover:opt.click?function(e,el){var cv=e.native&&e.native.target;if(cv)cv.style.cursor=el&&el.length?'pointer':'default';}:undefined}});
  }
  function legend(labels,data,cols){
    var tot=data.reduce(function(s,v){return s+v;},0)||1;
    return '<div class="st-legend">'+labels.map(function(l,i){return '<span><i style="background:'+cols[i]+'"></i>'+E(l)+' <b>'+data[i]+'</b> <em>'+Math.round(data[i]/tot*100)+'%</em></span>';}).join('')+'</div>';
  }

  /* ── деньги из «Финансов сделки» ── */
  function ensureFin(after){
    if(!window.kpFin||finAsked)return;
    finAsked=true;
    kpFin.load().then(function(){after();}).catch(function(){});
  }
  function byNum(){var m={};(window.historyData||[]).forEach(function(h){m[String(h.num)]=h;});return m;}
  function payments(filter){ // [{date:Date, amount, q}]
    var out=[],qm=byNum(),F=fins();
    Object.keys(F).forEach(function(num){var q=qm[num];if(!q||q.spam)return;if(filter&&!filter(q))return;
      ((F[num].data||{}).payments||[]).forEach(function(p){var a=N(p.amount),d=D(p.date);if(a&&d)out.push({date:d,amount:a,q:q});});});
    return out;
  }
  function sumPay(list,from,to){return list.reduce(function(s,p){return s+(p.date>=from&&p.date<to?p.amount:0);},0);}
  function debtList(filter){
    if(!window.kpFin)return [];
    var F=fins(),out=[];
    quotes().forEach(function(q){
      if(filter&&!filter(q))return;var st=status(q);if(st==='lost')return;
      var f=F[String(q.num)];if(!f&&st!=='done'&&!kpStWork(st))return;
      var c=kpFin.compute(q,f);
      if(kpFin.owes?kpFin.owes(q,c):(c.debt>0.5&&(kpStWork(st)||st==='done')))out.push({q:q,debt:c.debt});
    });
    return out.sort(function(a,b){return b.debt-a.debt;});
  }

  /* ── «Главная» ── */
  function hotData(){
    var now=new Date(),t0=new Date(now.getFullYear(),now.getMonth(),now.getDate()),r=role(),Q=quotes().filter(scoped);
    var res=[];
    if(r!=='accountant'){
      var leads=Q.filter(function(h){return h.source==='lead'&&status(h)==='new'&&!(h.lead&&h.lead.taken_at)&&!(h.lead&&h.lead.test);})
        .map(function(h){return {h:h,d:D(h.lead&&h.lead.receivedAt)||created(h)||now};}).sort(function(a,b){return a.d-b.d;});
      res.push({k:'leads',ic:'inbox',col:'#2563eb',n:leads.length,l:'Заявок без ответа',s:leads.length?'самая старая — '+ago(leads[0].d):'все разобраны',
        items:leads.slice(0,12).map(function(x){return {id:x.h.id,a:x.h.clientName||x.h.clientPhone||'Клиент',b:sourceOf(x.h)+(x.h.responsible_name?' · '+x.h.responsible_name:' · свободна'),c:ago(x.d)};})});
    }
    var me0=me(),tasks=(window._tasks||[]).filter(function(x){return !x.done&&x.due&&new Date(x.due)<t0&&(isBoss()||x.assignee===me0||x.created_by===me0);});
    res.push({k:'tasks',ic:'alarm',col:'#ef4444',n:tasks.length,l:'Просроченных задач',s:tasks.length?'нужно закрыть или перенести':'всё в срок',go:'tasks'});
    if(r!=='accountant'){
      var jobs=typeof window.getScheduleJobs==='function'?(getScheduleJobs()||[]):[],td=dk(now),tm=dk(new Date(now.getTime()+864e5));
      var jt=jobs.filter(function(j){return j.date===td;}).sort(function(a,b){return String(a.time||'').localeCompare(String(b.time||''));}),jm=jobs.filter(function(j){return j.date===tm;}).length;
      res.push({k:'jobs',ic:'truck',col:'#0891b2',n:jt.length,l:'Выездов сегодня',s:'завтра — '+jm,
        items:jt.slice(0,12).map(function(j){return {go:'schedule',a:(j.time?String(j.time).slice(0,5)+' · ':'')+(j.clientName||'Клиент'),b:(VISIT[j.visitType]||'Выезд')+(j.assigned_master?' · '+j.assigned_master:' · мастер не назначен'),c:''};})});
    }
    if(canMoney()&&window.kpFin){
      var debts=debtList(scoped),sum=debts.reduce(function(s,x){return s+x.debt;},0);
      res.push({k:'debts',ic:'cash',col:'#f59e0b',n:sum?money(sum):'0',l:'Клиенты должны',s:debts.length?debts.length+' '+plural(debts.length,'сделка','сделки','сделок'):'долгов нет',
        items:debts.slice(0,12).map(function(x){return {id:x.q.id,a:x.q.clientName||'Клиент',b:'№ '+(x.q.num||'')+(x.q.responsible_name?' · '+x.q.responsible_name:''),c:money(x.debt)};})});
    }
    if(r!=='accountant'){
      var lim=Date.now()-3*864e5,hang=Q.filter(function(h){return status(h)==='sent';}).map(function(h){return {h:h,d:stAt(h,'sent')||created(h)};})
        .filter(function(x){return x.d&&x.d.getTime()<lim;}).sort(function(a,b){return a.d-b.d;});
      res.push({k:'hang',ic:'hourglass',col:'#7c3aed',n:hang.length,l:'КП без ответа > 3 дней',s:hang.length?'пора перезвонить':'все на связи',
        items:hang.slice(0,12).map(function(x){return {id:x.h.id,a:x.h.clientName||'Клиент',b:'№ '+(x.h.num||'')+' · '+money(x.h.total||0),c:ago(x.d)};})});
    }
    return res;
  }
  function plural(n,a,b,c){n=Math.abs(n)%100;var m=n%10;if(n>10&&n<20)return c;if(m>1&&m<5)return b;if(m===1)return a;return c;}
  var ICON={
    inbox:'<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    alarm:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3L2 6M22 6l-3-3"/>',
    truck:'<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    cash:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    hourglass:'<path d="M6 2h12M6 22h12M7 2c0 5 10 5 10 10S7 17 7 22M17 2c0 5-10 5-10 10s10 5 10 10"/>',
    money:'<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    check:'<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    pct:'<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    receipt:'<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 3 2V2l-3 2-3-2-3 2-3-2-3 2z"/><path d="M8 8h8M8 12h8"/>',
    file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    user:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>'
  };
  function ico(k,col){return '<span class="st-ico" style="--c:'+col+'"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(ICON[k]||'')+'</svg></span>';}

  function monthStats(filter){ // по месяцам: последние 7 (включая текущий)
    var now=new Date(),M=[],pays=canMoney()?payments(filter):[],Q=quotes().filter(filter);
    for(var i=6;i>=0;i--){var a=new Date(now.getFullYear(),now.getMonth()-i,1),b=new Date(now.getFullYear(),now.getMonth()-i+1,1);M.push({a:a,b:b,l:MN[a.getMonth()],rev:sumPay(pays,a,b),done:0,doneSum:0,made:0,adv:0});}
    Q.forEach(function(h){var c=created(h),st=status(h);
      M.forEach(function(m){if(c&&c>=m.a&&c<m.b&&hasKP(h)){m.made++;if(won(h))m.adv++;}});
      if(st==='done'){var d=doneDate(h);M.forEach(function(m){if(d&&d>=m.a&&d<m.b){m.done++;m.doneSum+=N(h.total);}});}});
    return M;
  }
  function delta(cur,prev,lab){
    lab=lab||'прошлый период';
    if(!prev&&!cur)return '<span class="st-d">как и за '+E(lab)+'</span>';
    if(!prev)return '<span class="st-d">за '+E(lab)+' было 0</span>';
    var p=Math.round((cur-prev)/Math.abs(prev)*100),up=p>=0;
    return '<span class="st-d '+(up?'up':'dn')+'">'+(p>=0?'▲ ':'▼ ')+Math.abs(p)+'%</span> <span class="st-d">к '+E(lab)+'</span>';
  }
  var MNg=['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
  // такой же отрезок в прошлом: a..b (b — начало завтрашнего дня) → pa..pb той же длины, не дальше начала текущего
  function sameSpan(a,b,pa){ // тот же день календаря: 7 дек → 7 ноя (31 мар → 28/29 фев)
    var t=new Date(b.getFullYear(),b.getMonth(),b.getDate()-1),k=(a.getFullYear()-pa.getFullYear())*12+a.getMonth()-pa.getMonth(),
        last=new Date(t.getFullYear(),t.getMonth()-k+1,0).getDate(),pb=new Date(t.getFullYear(),t.getMonth()-k,Math.min(t.getDate(),last)+1);
    return pb>a?a:pb;
  }
  function spanLabel(pa,pb){
    var e=new Date(pb.getFullYear(),pb.getMonth(),pb.getDate()-1),y=new Date().getFullYear(),
        ys=e.getFullYear()!==y?' '+e.getFullYear():'';
    if(pa.getMonth()===e.getMonth()&&pa.getFullYear()===e.getFullYear())
      return (pa.getDate()===e.getDate()?String(e.getDate()):pa.getDate()+'–'+e.getDate())+' '+MNg[e.getMonth()]+ys;
    return pa.getDate()+' '+MNg[pa.getMonth()]+' – '+e.getDate()+' '+MNg[e.getMonth()]+ys;
  }
  function rangeStats(filter,a,b,pays){
    var r={rev:sumPay(pays,a,b),done:0,doneSum:0,made:0,adv:0};
    quotes().filter(filter).forEach(function(h){var c=created(h);if(inP(c,a,b)&&hasKP(h)){r.made++;if(won(h))r.adv++;}
      if(status(h)==='done'&&inP(doneDate(h),a,b)){r.done++;r.doneSum+=N(h.total);}});
    return r;
  }
  function kpiCard(id,ic,col,label,val,dl){
    // ноль — бледная карточка (решение владельца 15.12.2026): глаз сразу видит, где есть цифры
    var z=/^0(?:[\s\u00a0]*(?:₽|%))?$/.test(String(val).replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim());
    if(z&&/как и за/.test(dl))dl='<span class="st-d">пока нет</span>';
    return '<div class="st-kpi'+(z?' is-zero':'')+'">'+'<div class="st-kpi-top">'+ico(ic,col)+'<span>'+E(label)+'</span></div>'
      +'<div class="st-kpi-v">'+val+'</div><div class="st-kpi-s">'+dl+'</div><div class="st-spark"><canvas id="'+id+'"></canvas></div></div>';
  }

  function renderDashboard(){
    var page=document.getElementById('page-dashboard');if(!page)return;
    if(window.kpModOn&&!kpModOn('deals')&&typeof window.kpPlanDash==='function')return kpPlanDash();   // без «Сделок» — простая «Главная» (plan.js)
    var pd=document.getElementById('plDash');if(pd)pd.remove();
    var box=document.getElementById('stDash');if(box)box.hidden=false;
    if(!box){
      Array.prototype.slice.call(page.children).forEach(function(c){if(!c.classList.contains('page-header'))c.remove();});
      box=document.createElement('div');box.id='stDash';page.appendChild(box);
      var t=page.querySelector('.page-header-title');if(t&&t.lastChild&&t.lastChild.nodeType===3)t.lastChild.nodeValue='Главная';
      var s=page.querySelector('.page-header-sub');if(s)s.textContent='Что важно сегодня и как идёт месяц';
    }
    ensureFin(renderIfOpen);
    var hot=hotData().filter(function(x){return !window.kpModOn||(x.k!=='leads'||kpModOn('leads'))&&(x.k!=='tasks'||kpModOn('tasks'));});
    var hotHtml='<div class="st-hot">'+hot.map(function(x){
      var on=hotOpen===x.k;
      return '<button class="st-hot-tile'+(x.n&&x.n!=='0'?' is-on':'')+(on?' open':'')+'" style="--c:'+x.col+'" data-kp-click="kpStatHot(\''+kpJs(x.k)+'\')">'
        +ico(x.ic,x.col)+'<div class="st-hot-n">'+x.n+'</div><div class="st-hot-l">'+E(x.l)+'</div><div class="st-hot-s">'+E(x.s)+'</div></button>';
    }).join('')+'</div>';
    var op=hot.filter(function(x){return x.k===hotOpen;})[0],listHtml='';
    if(op&&op.items){
      listHtml='<div class="st-hot-list">'+(op.items.length?op.items.map(function(it){
        var click=it.id?'kpOpenDealById('+(+it.id||0)+')':'navTo(\''+(it.go||'deals')+'\')';
        return '<div class="st-hot-row" data-kp-click="'+click+'"><div><b>'+E(it.a)+'</b><span>'+E(it.b)+'</span></div><em>'+E(it.c)+'</em></div>';
      }).join(''):'<div class="st-empty">Пусто — всё хорошо</div>')+'</div>';
    }
    var r=role(),showMoney=canMoney(),M=monthStats(scoped),nw=new Date(),ma=new Date(nw.getFullYear(),nw.getMonth(),1),mb=new Date(nw.getFullYear(),nw.getMonth(),nw.getDate()+1),mpa=new Date(nw.getFullYear(),nw.getMonth()-1,1),mpb=sameSpan(ma,mb,mpa),lab=spanLabel(mpa,mpb),pays0=showMoney?payments(scoped):[],c=rangeStats(scoped,ma,mb,pays0),p=rangeStats(scoped,mpa,mpb,pays0);
    var kpis='';
    if(r!=='accountant'||showMoney){
      kpis='<div class="st-kpis">'
        +(showMoney?kpiCard('stsp1','money','#2563eb','Поступило за месяц',money(c.rev),delta(c.rev,p.rev,lab)):'')
        +kpiCard('stsp2','check','#16a34a','Сделок выполнено',String(c.done),delta(c.done,p.done,lab))
        +kpiCard('stsp3','pct','#ea580c','КП → в работу',(c.made?Math.round(c.adv/c.made*100):0)+'%',delta(c.made?c.adv/c.made:0,p.made?p.adv/p.made:0,lab))
        +kpiCard('stsp4','receipt','#7c3aed','Средний чек',money(c.done?c.doneSum/c.done:0),delta(c.done?c.doneSum/c.done:0,p.done?p.doneSum/p.done:0,lab))
        +'</div>';
    }
    var recent=quotes().filter(scoped).slice().sort(function(a,b){return (created(b)||0)-(created(a)||0)||(+b.id||0)-(+a.id||0);}).slice(0,6);
    var stL={};ST().forEach(function(s){stL[s[0]]=s;});
    var recHtml=recent.length?recent.map(function(h){var s=stL[status(h)]||ST()[0],d=created(h);
      return '<div class="st-rec" data-kp-click="kpOpenDealById('+(+h.id||0)+')"><div><b>'+E(h.clientName||'Клиент')+'</b><span>№ '+E(h.num||'')+(d?' · '+d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'}):'')+'</span></div>'
        +'<div class="st-rec-r"><i style="background:'+s[2]+'"></i>'+E(s[1])+'<b>'+(h.total?money(h.total):'')+'</b></div></div>';}).join(''):'<div class="st-empty">Сделок пока нет</div>';
    // сделки в работе сейчас: незакрытые по стадиям (менеджеру — только свои)
    var PIPE=ST().filter(function(x){return x[3]!=='r';}),pc={},ps={},pTot=0,pSum=0;PIPE.forEach(function(x){pc[x[0]]=0;ps[x[0]]=0;});
    quotes().filter(ownOnly).forEach(function(h){var k=status(h);if(pc[k]==null)return;pc[k]++;ps[k]+=N(h.total);pTot++;pSum+=N(h.total);});
    PIPE=PIPE.filter(function(x){return !x[4]||pc[x[0]];});
    var pipeHtml=pTot?'<div class="st-ch" style="height:190px"><canvas id="stDashPipe" role="img" aria-label="Сделки в работе по стадиям"></canvas></div>'
      +'<div class="st-pipe">'+PIPE.map(function(x){return '<div class="st-pipe-row" data-kp-click="kpStatStage(\''+x[0]+'\')"><i style="background:'+x[2]+'"></i><span>'+E(x[1])+'</span><b>'+pc[x[0]]+'</b><em>'+(ps[x[0]]?money(ps[x[0]]):'—')+'</em></div>';}).join('')+'</div>'
      :'<div class="st-empty">Открытых сделок нет</div>';
    box.innerHTML='<div class="st-sec-t">Что горит сегодня</div>'+hotHtml+listHtml+kpis
      +'<div class="st-grid2 st-wide">'
        +'<div class="st-card"><div class="st-card-t">'+(showMoney?'Поступления по месяцам':'Выполненные сделки по месяцам')+'</div><div class="st-ch" style="height:250px"><canvas id="stDashRev" role="img" aria-label="График по месяцам"></canvas></div></div>'
        +'<div class="st-card"><div class="st-card-t">Сделки в работе сейчас<span class="st-card-sum">'+(pSum?money(pSum):'')+'</span></div>'+pipeHtml+'</div>'
      +'</div>'
      +'<div class="st-card"><div class="st-card-t">Последние сделки</div>'+recHtml+'</div>';
    loadChart().then(function(ok){
      if(!ok||!document.getElementById('stDashRev'))return;
      if(showMoney)spark('stsp1',M.map(function(m){return m.rev;}),'#2563eb');
      spark('stsp2',M.map(function(m){return m.done;}),'#16a34a');
      spark('stsp3',M.map(function(m){return m.made?Math.round(m.adv/m.made*100):0;}),'#ea580c');
      spark('stsp4',M.map(function(m){return m.done?m.doneSum/m.done:0;}),'#7c3aed');
      if(pTot)donut('stDashPipe',PIPE.map(function(x){return x[1];}),PIPE.map(function(x){return pc[x[0]];}),PIPE.map(function(x){return x[2];}),String(pTot),plural(pTot,'сделка','сделки','сделок'),
        {tip:function(i){var k=PIPE[i.dataIndex][0];return ' '+i.label+': '+pc[k]+' · '+money(ps[k]);},click:function(ix){kpStatStage(PIPE[ix][0]);}});
      if(showMoney)area('stDashRev',M.map(function(m){return m.l;}),M.map(function(m){return m.rev;}),'#2563eb',function(v){return money(v);});
      else vbars('stDashRev',M.map(function(m){return m.l;}),M.map(function(m){return m.done;}),'#4ade80','#16a34a',null);
    });
  }
  function kpStatStage(id){
    navTo('kanban');
    setTimeout(function(){if(typeof kbMobileStage==='function'&&window.innerWidth<=768)kbMobileStage(id);
      var c=document.getElementById('kbcol-'+id);if(c&&c.offsetParent)c.scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'});},80);
  }
  function kpStatHot(k){
    if(k==='tasks'){navTo('tasks');setTimeout(function(){var b=document.querySelector('.task-filter-btn[data-kp-click*="overdue"]');if(b&&typeof filterTasks==='function')filterTasks('overdue',b);},50);return;}
    hotOpen=hotOpen===k?'':k;renderDashboard();
  }

  /* ── «Аналитика» ── */
  function period(){
    var p=window._anPeriod||'year',n=new Date(),a=null,b=new Date(n.getFullYear(),n.getMonth(),n.getDate()+1),pa=null,pb=null;
    if(p==='month'){a=new Date(n.getFullYear(),n.getMonth(),1);pa=new Date(n.getFullYear(),n.getMonth()-1,1);}
    else if(p==='quarter'){var q=Math.floor(n.getMonth()/3)*3;a=new Date(n.getFullYear(),q,1);pa=new Date(n.getFullYear(),q-3,1);}
    else if(p==='year'){a=new Date(n.getFullYear(),0,1);pa=new Date(n.getFullYear()-1,0,1);}
    if(a)pb=sameSpan(a,b,pa);
    return {a:a||new Date(2000,0,1),b:b,pa:pa,pb:pb,all:!a,lab:a?spanLabel(pa,pb):''};
  }
  function inP(d,a,b){return !!d&&d>=a&&d<b;}
  function hasKP(h){return N(h.total)>0||maxRank(h)>=kpStRank('sent');}   // КП составлено (как во второй ступени воронки)
  function won(h){return maxRank(h)>=kpStWorkRank();}                    // клиент согласился: сделка дошла до «В работе»
  function maxRank(h){var st=status(h);if(st!=='lost')return kpStRank(st);var m=0;Object.keys(h.st_at||{}).forEach(function(k){var r=kpStRank(k);if(r>m)m=r;});return m;}

  // скорость ответа в чатах считает база по переписке (kp_chat_speed, migration_50); ответ держим минуту
  var chatSp={key:'',at:0,data:null,want:''};
  function chatSpeed(P,rf){
    var r=role();if(r!=='director'&&r!=='admin'&&r!=='manager')return {ok:false};
    var key=P.a.getTime()+'|'+P.b.getTime()+'|'+rf;
    if(chatSp.key===key&&Date.now()-chatSp.at<60000)return chatSp.data;
    if(chatSp.want!==key&&window.sb&&typeof rpcAuthParams==='function'){
      chatSp.want=key;
      sb.rpc('kp_chat_speed',Object.assign(rpcAuthParams(),{p_from:P.a.toISOString(),p_to:P.b.toISOString(),p_resp:rf})).then(function(res){
        if(chatSp.want!==key)return;chatSp.want='';chatSp.key=key;chatSp.at=Date.now();
        chatSp.data=res&&!res.error&&res.data&&res.data.ok?res.data:{ok:false};renderIfOpen();
      },function(){if(chatSp.want===key)chatSp.want='';});
    }
    return chatSp.key===key?chatSp.data:null;
  }
  function renderAnalyticsPage(){
    var page=document.getElementById('page-analytics');if(!page)return;
    var respSel=document.getElementById('anRespFilter');
    if(respSel){var names={};(window.historyData||[]).forEach(function(h){var r=respOf(h);if(r)names[r]=1;});var cur=respSel.value;
      respSel.innerHTML='<option value="">Все сотрудники</option>'+Object.keys(names).sort().map(function(n){return '<option value="'+E(n)+'"'+(cur===n?' selected':'')+'>'+E(n)+'</option>';}).join('');}
    var rf=respSel?respSel.value:'';
    var box=document.getElementById('stAn');
    if(!box){
      var bar=page.querySelector('.an-filter-bar');
      Array.prototype.slice.call(page.children).forEach(function(c){if(!c.classList.contains('page-header')&&c!==bar)c.remove();});
      box=document.createElement('div');box.id='stAn';page.appendChild(box);
    }
    ensureFin(renderIfOpen);
    var flt=function(h){return !rf||respOf(h)===rf;};
    var P=period(),Q=quotes().filter(flt),showMoney=canMoney(),pays=showMoney?payments(flt):[];
    var made=Q.filter(function(h){return inP(created(h),P.a,P.b);}),madeP=P.pa?Q.filter(function(h){return inP(created(h),P.pa,P.pb);}):[];
    var done=Q.filter(function(h){return status(h)==='done'&&inP(doneDate(h),P.a,P.b);}),doneP=P.pa?Q.filter(function(h){return status(h)==='done'&&inP(doneDate(h),P.pa,P.pb);}):[];
    var rev=sumPay(pays,P.a,P.b),revP=P.pa?sumPay(pays,P.pa,P.pb):0;
    var doneSum=done.reduce(function(s,h){return s+N(h.total);},0),doneSumP=doneP.reduce(function(s,h){return s+N(h.total);},0);
    var avg=done.length?doneSum/done.length:0,avgP=doneP.length?doneSumP/doneP.length:0;
    var conv=function(L){L=L.filter(hasKP);return L.length?Math.round(L.filter(won).length/L.length*100):0;};
    var cv=conv(made),cvP=conv(madeP);
    var contacts=window.contactsData||[],nc=contacts.filter(function(c){return inP(D(c.created_at),P.a,P.b);}).length,ncP=P.pa?contacts.filter(function(c){return inP(D(c.created_at),P.pa,P.pb);}).length:0;
    var dl=function(c,p){return P.all?'<span class="st-d">за всё время</span>':delta(c,p,P.lab);};

    // по месяцам: 12 последних
    var now=new Date(),MS=[];
    for(var i=11;i>=0;i--){var a=new Date(now.getFullYear(),now.getMonth()-i,1),b=new Date(now.getFullYear(),now.getMonth()-i+1,1);
      MS.push({a:a,b:b,l:MN[a.getMonth()]+(a.getMonth()===0||i===11?" '"+String(a.getFullYear()).slice(2):''),rev:sumPay(pays,a,b),made:0,kp:0,adv:0,done:0,doneSum:0});}
    Q.forEach(function(h){var c=created(h),d=status(h)==='done'?doneDate(h):null,kp=hasKP(h),adv=kp&&won(h);MS.forEach(function(m){if(inP(c,m.a,m.b)){m.made++;if(kp)m.kp++;if(adv)m.adv++;}if(inP(d,m.a,m.b)){m.done++;m.doneSum+=N(h.total);}});});

    // воронка (по сделкам, созданным в периоде)
    var F=fins(),rS=kpStRank('sent'),steps=[['Обращения',made.length]];
    kpStages().forEach(function(s){if(s.p!=='f'||s.k==='new')return;   // воронка — по порядку стадий компании
      steps.push([s.k==='sent'?'КП составлено':s.n,made.filter(function(h){return maxRank(h)>=s.rank||(s.rank<=rS&&hasKP(h));}).length]);});
    var w0=kpStages(true).filter(function(s){return s.p==='w';})[0];
    steps.push([w0?w0.n:'В работе',made.filter(won).length],[kpStName('done'),made.filter(function(h){return status(h)==='done';}).length]);
    if(showMoney&&window.kpFin)steps.push(['Оплачено',made.filter(function(h){if(status(h)!=='done')return false;var f=F[String(h.num)];if(!f)return false;var c=kpFin.compute(h,f);return c.revenue>0&&c.debt<=0.5;}).length]);
    var FC=[['#60a5fa','#2563eb'],['#818cf8','#4f46e5'],['#a78bfa','#7c3aed'],['#f472b6','#db2777'],['#4ade80','#16a34a'],['#34d399','#047857']];
    var top=steps[0][1]||1;
    var funnel='<div class="st-funnel">'+steps.map(function(s,i){var w=Math.max(18,Math.round(s[1]/top*100)),pc=i?Math.round(s[1]/(steps[i-1][1]||1)*100):100;
      return '<div class="st-fn-row"><div class="st-fn-l">'+E(s[0])+'</div><div class="st-fn-bar" style="width:'+w+'%;background:linear-gradient(180deg,'+FC[i%FC.length][0]+','+FC[i%FC.length][1]+');--sh:'+FC[i%FC.length][1]+'"><b>'+s[1]+'</b></div>'
        +(i?'<em>'+pc+'%</em>':'<em></em>')+'</div>';}).join('')+'</div>';

    // стадии
    var stc={};ST().forEach(function(s){stc[s[0]]=0;});made.forEach(function(h){var s=status(h);if(stc[s]!=null)stc[s]++;});
    var STA=ST().filter(function(s){return !s[4]||stc[s[0]];});
    // источники
    var src={};made.forEach(function(h){var s=sourceOf(h);if(s)src[s]=(src[s]||0)+1;});
    var srcK=Object.keys(src).sort(function(x,y){return src[y]-src[x];});
    // скорость ответа
    // только заявки с сайта: у них точно известно, когда пришла заявка. У сделки из звонка нет времени обращения,
    // а сделку из чата менеджер создаёт сам, уже переписываясь с клиентом, — время её создания не время обращения.
    // Заявки без ответа не выбрасываем молча: их число показывается рядом.
    var sp={},spWait=0;Q.forEach(function(h){if(h.source!=='lead')return;var L=h.lead||{};if(L.test||L.chatId||String(L.source||'').indexOf('chat_')===0)return;
      var got=D(L.receivedAt)||created(h);if(!inP(got,P.a,P.b))return;
      var ans=[D(L.taken_at)].concat(Object.keys(h.st_at||{}).filter(function(k){return k!=='new';}).map(function(k){return stAt(h,k);})).filter(Boolean).sort(function(x,y){return x-y;})[0];
      if(!ans){if(status(h)==='new')spWait++;return;}if(ans<got)return;var r=respOf(h)||'Без ответственного';(sp[r]=sp[r]||[]).push((ans-got)/60000);});
    var spK=Object.keys(sp).map(function(k){var a=sp[k].slice().sort(function(x,y){return x-y;});return {n:k,v:a[Math.floor(a.length/2)],c:a.length};}).sort(function(x,y){return x.v-y.v;});
    var spAll=[];Object.keys(sp).forEach(function(k){spAll=spAll.concat(sp[k]);});spAll.sort(function(x,y){return x-y;});
    var cs=chatSpeed(P,rf),csR=cs&&cs.ok?(cs.rows||[]):[];
    // отказы
    var lost=Q.filter(function(h){return status(h)==='lost'&&inP(lostDate(h),P.a,P.b);}),lr={};
    lost.forEach(function(h){var r=(h.lost&&h.lost.reason)||'Не указана';lr[r]=(lr[r]||0)+1;});
    var lrK=Object.keys(lr).sort(function(x,y){return lr[y]-lr[x];}),lostSum=lost.reduce(function(s,h){return s+N(h.total);},0);
    // сезонность: этот год и прошлый
    var y=now.getFullYear(),sea=[[],[]];for(var m=0;m<12;m++){[y,y-1].forEach(function(yy,j){var a=new Date(yy,m,1),b=new Date(yy,m+1,1);
      sea[j].push(showMoney?sumPay(pays,a,b):Q.filter(function(h){return status(h)==='done'&&inP(doneDate(h),a,b);}).reduce(function(s,h){return s+N(h.total);},0));});}
    // по менеджерам
    var rm={};made.forEach(function(h){var n=respOf(h)||'Не указан';rm[n]=rm[n]||{c:0,d:0,s:0};rm[n].c++;});
    done.forEach(function(h){var n=respOf(h)||'Не указан';rm[n]=rm[n]||{c:0,d:0,s:0};rm[n].d++;rm[n].s+=N(h.total);});
    var rmK=Object.keys(rm).sort(function(x,y){return rm[y].s-rm[x].s||rm[y].c-rm[x].c;}).slice(0,12);
    // топ клиентов
    var cm={};made.forEach(function(h){if(status(h)==='lost'||!(N(h.total)>0))return;var ph=String(h.clientPhone||'').replace(/\D/g,'').slice(-10),k=ph.length===10?'p'+ph:'n'+String(h.clientName||'—').trim().toLowerCase();
      cm[k]=cm[k]||{n:h.clientName||'—',p:h.clientPhone||'',c:0,s:0};cm[k].c++;cm[k].s+=N(h.total);});
    var tc=Object.keys(cm).map(function(k){return cm[k];}).sort(function(x,y){return y.s-x.s;}).slice(0,8);

    var stCols=STA.map(function(s){return s[2];}),stData=STA.map(function(s){return stc[s[0]];});
    var srcCols=['#2563eb','#16a34a','#f59e0b','#7c3aed','#ec4899','#06b6d4','#ea580c','#64748b','#0d9488'];
    box.innerHTML='<div class="st-kpis st-kpis6">'
        +kpiCard('ansp1','file','#6366f1','Обращений',String(made.length),dl(made.length,madeP.length))
        +(showMoney?kpiCard('ansp2','money','#2563eb','Поступило денег',money(rev),dl(rev,revP)):'')
        +kpiCard('ansp3','receipt','#7c3aed','Средний чек',money(avg),dl(avg,avgP))
        +kpiCard('ansp4','check','#16a34a','Сделок выполнено',String(done.length),dl(done.length,doneP.length))
        +kpiCard('ansp5','pct','#ea580c','КП → в работу',cv+'%',dl(cv,cvP))
        +kpiCard('ansp6','user','#ec4899','Новых клиентов',String(nc),dl(nc,ncP))
      +'</div>'
      +'<div class="st-grid2 st-wide">'
        +'<div class="st-card"><div class="st-card-t">'+(showMoney?'Поступления по месяцам':'Выполненные сделки по месяцам')+'<span>наведите на точку — там и число обращений</span></div><div class="st-ch" style="height:250px"><canvas id="anRev" role="img" aria-label="Выручка по месяцам"></canvas></div></div>'
        +'<div class="st-card"><div class="st-card-t">Воронка продаж<span>сделки, созданные за период</span></div>'+(made.length?funnel:'<div class="st-empty">Нет сделок за период</div>')+'</div>'
      +'</div>'
      +'<div class="st-grid2">'
        +'<div class="st-card"><div class="st-card-t">Сделки по стадиям</div>'+(made.length?'<div class="st-ch" style="height:190px"><canvas id="anSt" role="img" aria-label="Сделки по стадиям"></canvas></div>'+legend(STA.map(function(s){return s[1];}),stData,stCols):'<div class="st-empty">Нет данных</div>')+'</div>'
        +'<div class="st-card"><div class="st-card-t">Откуда клиенты</div>'+(srcK.length?'<div class="st-ch" style="height:190px"><canvas id="anSrc" role="img" aria-label="Источники клиентов"></canvas></div>'+legend(srcK,srcK.map(function(k){return src[k];}),srcCols):'<div class="st-empty">Нет данных</div>')+'</div>'
      +'</div>'
      +'<div class="st-grid2">'
        +'<div class="st-card"><div class="st-card-t">Скорость ответа на заявки с сайта'+(spAll.length||spWait?'<span>'+(spAll.length?'обычно — '+dur(spAll[Math.floor(spAll.length/2)]):'')+(spAll.length&&spWait?' · ':'')+(spWait?'без ответа — '+spWait:'')+'</span>':'')+'</div>'
          +(spK.length?'<div class="st-ch" style="height:'+Math.max(150,spK.length*34+40)+'px"><canvas id="anSpeed" role="img" aria-label="Скорость ответа по менеджерам"></canvas></div>':'<div class="st-empty">Появится, когда менеджеры начнут брать заявки в работу</div>')+'</div>'
        +(cs&&!cs.ok?'':'<div class="st-card"><div class="st-card-t">Скорость ответа в чатах'+(cs&&(cs.n||cs.wait)?'<span>'+(cs.n?'обычно — '+dur(N(cs.med)):'')+(cs.n&&cs.wait?' · ':'')+(cs.wait?'без ответа — '+cs.wait:'')+'</span>':'')+'</div>'
          +(!cs?'<div class="st-empty">Считаем…</div>':csR.length?'<div class="st-ch" style="height:'+Math.max(150,csR.length*34+40)+'px"><canvas id="anChatSpeed" role="img" aria-label="Скорость ответа в чатах по сотрудникам"></canvas></div>':'<div class="st-empty">Появится, когда клиенты напишут в подключённые чаты и вы ответите</div>')+'</div>')
      +'</div>'
      +'<div class="st-grid2">'
        +'<div class="st-card"><div class="st-card-t">Причины отказов'+(lost.length?'<span>'+lost.length+' '+plural(lost.length,'сделка','сделки','сделок')+(lostSum?' на '+money(lostSum):'')+'</span>':'')+'</div>'
          +(lrK.length?'<div class="st-ch" style="height:'+Math.max(150,lrK.length*34+40)+'px"><canvas id="anLost" role="img" aria-label="Причины отказов"></canvas></div>':'<div class="st-empty">Отказов нет. Когда сделку переводят в «Отказ», программа спросит причину</div>')+'</div>'
        +'<div class="st-card"><div class="st-card-t">Сезонность<span><i class="st-dot" style="background:#2563eb"></i>'+y+' <i class="st-dot st-dash"></i>'+(y-1)+'</span></div><div class="st-ch" style="height:'+Math.max(190,lrK.length*34+40)+'px"><canvas id="anSea" role="img" aria-label="Этот год и прошлый по месяцам"></canvas></div></div>'
      +'</div>'
      +'<div class="st-grid2">'
        +'<div class="st-card"><div class="st-card-t">По менеджерам<span>сумма выполненных сделок</span></div>'+(rmK.length?'<div class="st-ch" style="height:240px"><canvas id="anMgr" role="img" aria-label="Выполненные сделки по менеджерам"></canvas></div>':'<div class="st-empty">Нет данных</div>')+'</div>'
        +'<div class="st-card"><div class="st-card-t">Топ клиентов<span>сумма сделок без отказов</span></div>'+(tc.length?'<table class="an-clients-table wh-tbl"><thead><tr><th>#</th><th>Клиент</th><th>Телефон</th><th>Сделок</th><th>Сумма</th></tr></thead><tbody>'
          +tc.map(function(c,i){return '<tr><td class="an-ct-num">'+(i+1)+'</td><td>'+E(c.n)+'</td><td class="an-ct-ph">'+E(c.p)+'</td><td class="an-ct-cnt">'+c.c+'</td><td class="an-ct-rev">'+money(c.s)+'</td></tr>';}).join('')+'</tbody></table>':'<div class="st-empty">Нет данных за период</div>')+'</div>'
      +'</div>';

    loadChart().then(function(ok){
      if(!ok||!document.getElementById('stAn'))return;
      var t=th();
      if(showMoney)spark('ansp2',MS.slice(-7).map(function(m){return m.rev;}),'#2563eb');
      spark('ansp1',MS.slice(-7).map(function(m){return m.made;}),'#6366f1');
      spark('ansp3',MS.slice(-7).map(function(m){return m.done?m.doneSum/m.done:0;}),'#7c3aed');
      spark('ansp4',MS.slice(-7).map(function(m){return m.done;}),'#16a34a');
      spark('ansp5',MS.slice(-7).map(function(m){return m.kp?Math.round(m.adv/m.kp*100):0;}),'#ea580c');
      spark('ansp6',MS.slice(-7).map(function(m){var a=m.a,b=m.b;return contacts.filter(function(c){return inP(D(c.created_at),a,b);}).length;}),'#ec4899');
      var labs=MS.map(function(m){return m.l;});
      if(showMoney)area('anRev',labs,MS.map(function(m){return m.rev;}),'#2563eb',function(v){return money(v);},function(i){var m=MS[i.dataIndex];return 'Обращений: '+m.made+' · выполнено: '+m.done;});
      else vbars('anRev',labs,MS.map(function(m){return m.done;}),'#4ade80','#16a34a',null,function(i){return 'Обращений: '+MS[i.dataIndex].made;});
      if(made.length)donut('anSt',STA.map(function(s){return s[1];}),stData,stCols,String(made.length),plural(made.length,'сделка','сделки','сделок'));
      if(srcK.length){var srcN=srcK.reduce(function(t,k){return t+src[k];},0);donut('anSrc',srcK,srcK.map(function(k){return src[k];}),srcCols.slice(0,srcK.length),String(srcN),plural(srcN,'обращение','обращения','обращений'));}
      if(csR.length)hbars('anChatSpeed',csR.map(function(x){return x.n;}),csR.map(function(x){return Math.round(N(x.v));}),'#a5b4fc','#4f46e5',dur);
      if(spK.length)hbars('anSpeed',spK.map(function(x){return x.n;}),spK.map(function(x){return Math.round(x.v);}),'#93c5fd','#2563eb',dur);
      if(lrK.length)hbars('anLost',lrK,lrK.map(function(k){return lr[k];}),'#cbd5e1','#64748b',null);
      var so=baseOpts(t,showMoney?function(v){return money(v);}:function(v){return money(v);});
      so.plugins.kpShadow={color:'rgba(37,99,235,.3)'};so.plugins.tooltip.displayColors=true;
      so.plugins.tooltip.callbacks.label=function(i){return ' '+(i.datasetIndex?y-1:y)+': '+money(i.raw);};so.interaction={mode:'index',intersect:false};
      draw('anSea',{type:'line',plugins:[shadow],data:{labels:MN,datasets:[
        {data:sea[0].map(function(v,i){return i>now.getMonth()?null:v;}),borderColor:'#2563eb',borderWidth:3,tension:.42,fill:true,backgroundColor:vgrad('#2563eb',.28,0),pointRadius:3,pointBackgroundColor:t.surface,pointBorderColor:'#2563eb',pointBorderWidth:2},
        {data:sea[1],borderColor:'#a78bfa',borderWidth:2,borderDash:[6,5],tension:.42,fill:false,pointRadius:0}]},options:so});
      if(rmK.length)vbars('anMgr',rmK,rmK.map(function(k){return rm[k].s;}),'#60a5fa','#1d4ed8',function(v){return money(v);},function(i){var x=rm[rmK[i.dataIndex]];return 'Обращений: '+x.c+' · выполнено: '+x.d;});
    });
  }

  function renderIfOpen(){
    var d=document.getElementById('page-dashboard'),a=document.getElementById('page-analytics');
    if(d&&d.classList.contains('active'))renderDashboard();
    if(a&&a.classList.contains('active'))renderAnalyticsPage();
  }

  /* ── «Отказ»: причина ── */
  function findQ(id){return (window.historyData||[]).find(function(x){return String(x.id)===String(id);});}
  function askLost(h,done){
    var old=document.getElementById('stLostBox');if(old)old.remove();
    var rs=lostReasons(),w=document.createElement('div');w.id='stLostBox';w.className='st-modal-bg';
    w.innerHTML='<div class="st-modal" role="dialog" aria-label="Причина отказа"><div class="st-modal-t">Почему клиент отказался?</div>'
      +'<div class="st-modal-s">'+E(h.clientName||'Клиент')+(h.num?' · № '+E(h.num):'')+'</div>'
      +'<div class="st-reasons">'+rs.map(function(r,i){return '<label class="st-reason"><input type="radio" name="stLostR" value="'+E(r)+'"'+(i?'':' checked')+'><span>'+E(r)+'</span></label>';}).join('')+'</div>'
      +'<input id="stLostNote" class="st-in" maxlength="150" placeholder="Комментарий (необязательно)">'
      +'<div class="st-modal-b"><button class="btn btn-ghost btn-sm" data-x="0">Отмена</button><button class="btn btn-primary btn-sm" data-x="1">В «Отказ»</button></div></div>';
    document.body.appendChild(w);
    function close(v){w.remove();done(v);}
    w.addEventListener('click',function(e){
      if(e.target===w)return close(null);
      var b=e.target.closest&&e.target.closest('[data-x]');if(!b)return;
      if(b.getAttribute('data-x')==='0')return close(null);
      var r=(w.querySelector('input[name=stLostR]:checked')||{}).value||'',n=(document.getElementById('stLostNote').value||'').trim();
      close(n?(r&&r!=='Другое'?r+': '+n:n):r);
    });
  }
  function stamp(h,st){h.st_at=h.st_at||{};if((h.status||'new')!==st)h.st_at[st]=new Date().toISOString();if(st!=='lost')delete h.lost;}
  function saveStatus(h,st,reason,after){
    var prev=h.status,prevLost=h.lost,prevAt=h.st_at?Object.assign({},h.st_at):null;
    stamp(h,st);h.status=st;if(st==='lost')h.lost={reason:reason||'Не указана',at:new Date().toISOString()};
    if(after)after();
    if(!window.sb||typeof rpcAuthParams!=='function'||!h.id)return;
    var p=Object.assign(rpcAuthParams(),{p_id:h.id,p_status:st});if(st==='lost')p.p_reason=reason||'';
    sb.rpc('kp_update_quote_status',p).then(function(res){
      if(res.error||(typeof rpcFailed==='function'&&rpcFailed(res))){h.status=prev;h.lost=prevLost;h.st_at=prevAt;if(after)after();
        if(typeof toast==='function')toast('Не удалось сменить стадию. Попробуйте ещё раз.','error');}
    });
  }
  function refreshLists(){
    if(typeof renderKanbanPage==='function'&&document.getElementById('kanban-board'))renderKanbanPage();
    if(typeof renderHistory==='function')try{renderHistory();}catch(e){}
    if(typeof renderDealsPage==='function')try{renderDealsPage();}catch(e){}
    renderIfOpen();
  }

  function wrap(){
    var oKb=window.kbSetStatus,oKp=window.setKpStatus,oDeal=window.changeDealStatus;
    if(oKb)window.kbSetStatus=function(id,col){
      var h=findQ(id);if(!h)return;
      if(col!=='lost'){if((KB_STATUS_MAP[h.status||'new']||'new')!==col)stamp(h,col);return oKb(id,col);}
      if(h.status==='lost')return;
      askLost(h,function(r){if(r==null){renderKanbanPage();return;}saveStatus(h,'lost',r,refreshLists);});
    };
    if(oKp)window.setKpStatus=function(id,st){
      var h=findQ(id);
      if(st!=='lost'||!h){if(h)stamp(h,st);return oKp(id,st);}
      var drop=document.getElementById('kpStatusDrop');if(drop)drop.remove();
      askLost(h,function(r){if(r==null)return;saveStatus(h,'lost',r,refreshLists);if(typeof toast==='function')toast('Сделка в «Отказе»','success');});
    };
    if(oDeal)window.changeDealStatus=function(st){ // раньше стадия из карточки сделки не сохранялась в базе
      var d=window._dealsActiveDeal;if(!d)return;
      if(typeof kpCanEditKP==='function'&&!kpCanEditKP()){if(typeof toast==='function')toast('Нет прав менять стадию','error');return;}
      var h=findQ(d.id)||d;
      var go=function(r){saveStatus(h,st,r,function(){d.status=h.status;oDeal(h.status);});};
      if(st==='lost')askLost(h,function(r){if(r!=null)go(r);});else go('');
    };
  }

  /* ── подключение ── */
  window.renderDashboard=renderDashboard;
  window.renderAnalyticsPage=renderAnalyticsPage;
  window.kpStatHot=kpStatHot;
  window.kpStatStage=kpStatStage;
  window.kpStatRefresh=renderIfOpen;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wrap);else wrap();
  // тема поменялась — перерисовать графики под неё
  new MutationObserver(function(){renderIfOpen();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
})();
