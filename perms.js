/* Шаг 9а: галочки доступа сотрудника, замещение, «Принимаю новые / Пауза».
   Права проверяет база (migration_34/35); здесь — только что показывать. */
(function(){
  'use strict';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function msg(res,d){return (res&&res.data&&res.data.message)||(res&&res.error&&res.error.message)||d;}

  // как в базе: kp_perm_defaults
  var DEF={
    manager:{others:true,money:false,chats:true,calls:true,warehouse:true,catalog:true,analytics:true,excel:true,employees:true,settings:true},
    accountant:{warehouse:true,catalog:true,contacts:true,excel:true},
    warehouse:{schedule:true},
    master:{others:false}
  };
  var LBL={
    manager:[['others','Видит сделки, заявки и чаты других менеджеров','Чтобы ответить клиенту вместо коллеги'],['money','Видит деньги компании','Оплаты, долги, прибыль. Без галочки — только по своим сделкам'],
      ['chats','Чаты'],['calls','Звонки'],['warehouse','Склад'],['catalog','Каталог и цены'],['analytics','Итоги компании'],['excel','Выгрузка в Excel'],
      ['employees','Сотрудники — только смотреть'],['settings','Настройки — только смотреть']],
    accountant:[['warehouse','Склад'],['catalog','Каталог и цены'],['contacts','Контакты'],['excel','Выгрузка в Excel']],
    warehouse:[['schedule','Видит график выездов']],
    master:[['others','Видит выезды других мастеров']]
  };
  var BASE={manager:'Свои сделки и КП, график, задачи.',accountant:'Финансы, итоги, сделки (смотреть), задачи.',warehouse:'Склад и задачи.',
    master:'Свои выезды и задачи. Склад, деньги и клиенты — никогда.',admin:'Администратор видит и меняет всё.'};
  // раздел → галочка (для роли)
  var PAGE={
    manager:{chats:'chats',calls:'calls',warehouse:'warehouse',catalog:'catalog',analytics:'analytics',employees:'employees',settings:'settings'},
    accountant:{warehouse:'warehouse',catalog:'catalog',contacts:'contacts'},
    warehouse:{schedule:'schedule'}
  };

  /* ── Мои галочки (из kp_get_user_data) ── */
  window.kpPerms=null;
  function myRole(){return window.currentEmployeeData&&currentEmployeeData.role?kpNormRole(currentEmployeeData.role):'';}
  function kpHas(p){var r=myRole();if(!r||r==='director'||r==='admin'||!window.kpPerms)return true;return window.kpPerms[p]!==false;}
  window.kpHas=kpHas;

  function applyMine(){
    var r=myRole(),b=document.body;
    b.classList.toggle('kp-no-excel',!kpHas('excel'));
    b.classList.toggle('kp-ro-set',r==='manager');
    if(typeof applyRoleNav==='function'&&typeof getCrmRole==='function')applyRoleNav(getCrmRole());
    var cur=document.querySelector('.page.active');
    var id=cur&&cur.id?cur.id.replace(/^page-/,''):'';
    if(id&&typeof kpPageAllowed==='function'&&!kpPageAllowed(id)&&typeof kpFirstAllowedPage==='function'&&typeof showPage==='function'){
      var f=kpFirstAllowedPage();showPage(f,document.getElementById('bnav-'+f));
    }
    rrMine();
  }

  function hook(){
    if(typeof window._applyUserData!=='function'||typeof window.kpPageAllowed!=='function'||typeof window.openEmployeeForm!=='function'){setTimeout(hook,300);return;}
    if(window._applyUserData.__kpPerms)return;
    var ad=window._applyUserData;
    window._applyUserData=function(d){
      window.kpPerms=d&&d.perms&&typeof d.perms==='object'?d.perms:null;
      var r=ad.apply(this,arguments);
      try{applyMine();}catch(e){}
      return r;
    };
    window._applyUserData.__kpPerms=true;

    var pa=window.kpPageAllowed;
    window.kpPageAllowed=function(page,role){
      if(!pa.apply(this,arguments))return false;
      var r=myRole();
      if(!r||(role&&kpNormRole(role)!==r))return true;   // директор смотрит «глазами роли» — без галочек
      var p=(PAGE[r]||{})[page];
      return p?kpHas(p):true;
    };
    var fa=window.kpFirstAllowedPage;
    window.kpFirstAllowedPage=function(role){
      var l=(window._crmRoleMap||{})[kpNormRole(role||getCrmRole())]||['about'];
      var a=l.filter(function(p){return window.kpPageAllowed(p,role);});
      return a.indexOf('dashboard')>-1?'dashboard':(a[0]||fa.apply(this,arguments));
    };

    // старый выбор «Деньги компании» — теперь галочкой в блоке доступа
    window.kpEmpMoneyShow=function(){var w=document.getElementById('empMoneyWrap');if(w)w.style.display='none';};

    var of=window.openEmployeeForm;
    window.openEmployeeForm=function(emp){
      of.apply(this,arguments);
      cur=emp||null;
      var role=emp?(emp.role==='director'?'admin':emp.role):'manager';
      vals=startVals(role,emp);
      drawBox(role);
      document.querySelectorAll('input[name="empRoleRadio"]').forEach(function(x){
        var h=x.onchange;
        x.onchange=function(){if(h)h.apply(this,arguments);vals=startVals(this.value,cur&&cur.role===this.value?cur:null);drawBox(this.value);};
      });
    };
    var sv=window.saveEmployee;
    window.saveEmployee=async function(){
      var role=(document.getElementById('empRole')||{}).value||'';
      var login=((document.getElementById('empLogin')||{}).value||'').trim().toLowerCase();
      var id=(document.getElementById('empId')||{}).value||'';
      var want=Object.assign({},vals);
      await sv.apply(this,arguments);
      var m=document.getElementById('employeeModal');
      if(!m||m.style.display!=='none'||!DEF[role])return;          // форма не сохранилась
      if(!id){
        var all=await sb.rpc('kp_get_employees',rpcAuthParams());
        var e=ok(all)&&(all.data.employees||[]).find(function(x){return x.login===login;});
        id=e&&e.id;
      }
      if(!id)return;
      var res=await sb.rpc('kp_emp_perms_save',Object.assign({},rpcAuthParams(),{p_employee_id:id,p_perms:want}));
      if(!ok(res))toast('Доступ не сохранён: '+msg(res,'ошибка'),'error');
      else if(typeof loadEmployees==='function')loadEmployees();
    };

    var re=window.renderEmployees;
    window.renderEmployees=function(){
      re.apply(this,arguments);
      // пометки в списке: замещение и изменённый доступ
      var rows=document.querySelectorAll('#employeesList tbody tr');
      (window.employeesData||[]).forEach(function(e,i){
        var td=rows[i]&&rows[i].children[2];if(!td)return;
        var bits=[];
        (e.subst||[]).forEach(function(s){bits.push('замещает '+esc(s.name)+' до '+fmtD(s.until));});
        var n=Object.keys(e.perms||{}).filter(function(k){return k!=='money';}).length;
        if(n&&DEF[e.role])bits.push('доступ изменён');
        if(bits.length)td.insertAdjacentHTML('beforeend','<div class="perm-note">'+bits.join('<br>')+'</div>');
      });
    };
    window.renderEmployees.__kpPerms=true;

    if(window.kpPerms===null&&window.currentEmployeeData){/* данные уже пришли до подключения */}
    setTimeout(rrMine,2500);
  }

  /* ── Блок «Доступ» в карточке сотрудника ── */
  var cur=null,vals={};
  function startVals(role,emp){
    var d=DEF[role];if(!d)return {};
    var v=Object.assign({},d,emp&&emp.perms||{});
    if(role==='manager')v.money=!!(emp&&emp.money_all);
    return v;
  }
  function fmtD(s){var p=String(s||'').slice(0,10).split('-');return p.length===3?p[2]+'.'+p[1]+'.'+p[0]:'';}
  function ensureBox(){
    var b=document.getElementById('empPermBox');if(b)return b;
    var w=document.getElementById('empMoneyWrap');if(!w)return null;
    w.insertAdjacentHTML('afterend','<div class="emp-field" id="empPermBox"></div>');
    return document.getElementById('empPermBox');
  }
  function drawBox(role){
    var b=ensureBox();if(!b)return;
    var list=LBL[role];
    var h='<div class="perm-head"><span class="emp-label">Доступ</span>'
      +(list?'<button type="button" class="fin-link" data-kp-click="kpPermDefault()">По умолчанию</button>':'')+'</div>'
      +'<div class="emp-hint" style="margin-top:0">'+esc(BASE[role]||'')+'</div>';
    if(list){
      h+='<div class="perm-list">'+list.map(function(x){
        return '<label class="ch-check"><input type="checkbox" data-perm="'+x[0]+'"'+(vals[x[0]]?' checked':'')+' data-kp-change="kpPermSet(this)">'
          +'<span>'+esc(x[1])+(x[2]?'<span class="perm-sub">'+esc(x[2])+'</span>':'')+'</span></label>';
      }).join('')+'</div>';
    }
    if(role==='manager')h+=substHtml();
    b.innerHTML=h;
  }
  window.kpPermSet=function(el){vals[el.getAttribute('data-perm')]=!!el.checked;};
  window.kpPermDefault=function(){
    var role=(document.getElementById('empRole')||{}).value||'';
    vals=Object.assign({},DEF[role]||{});drawBox(role);
  };

  /* ── Замещение (сразу сохраняется) ── */
  function substHtml(){
    var h='<div class="perm-head" style="margin-top:12px"><span class="emp-label">Замещение</span></div>';
    if(!cur||!cur.id)return h+'<div class="emp-hint" style="margin-top:0">Сначала сохраните сотрудника.</div>';
    var others=(window.employeesData||[]).filter(function(e){return e.role==='manager'&&e.id!==cur.id;});
    var list=(cur.subst||[]).map(function(s){
      return '<div class="perm-subst-row"><span>Замещает <b>'+esc(s.name)+'</b> до '+fmtD(s.until)+'</span>'
        +'<button type="button" class="fin-link" data-kp-click="kpSubstDel(\''+kpJs(s.for)+'\')">Снять</button></div>';
    }).join('');
    if(!others.length)return h+list+'<div class="emp-hint" style="margin-top:0">Других менеджеров нет.</div>';
    var t=new Date(),mx=new Date();mx.setFullYear(mx.getFullYear()+1);
    function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
    return h+list
      +'<div class="perm-subst-add"><span>'+esc(cur.name)+' замещает</span>'
      +'<select class="emp-input" id="substFor">'+others.map(function(e){return '<option value="'+esc(e.id)+'">'+esc(e.name)+'</option>';}).join('')+'</select>'
      +'<span>до</span><input class="emp-input" type="date" id="substUntil" min="'+iso(t)+'" max="'+iso(mx)+'">'
      +'<button type="button" class="btn btn-ghost btn-sm" data-kp-click="kpSubstAdd()">Добавить</button></div>'
      +'<div class="emp-hint">Видит сделки, заявки, чаты и звонки коллеги и получает его уведомления. Само закончится после даты. Пока коллегу замещают, новые заявки по очереди ему не идут.</div>';
  }
  async function substSave(forId,until){
    var res=await sb.rpc('kp_emp_subst_save',Object.assign({},rpcAuthParams(),{p_employee_id:cur.id,p_for:forId,p_until:until}));
    if(!ok(res)){toast(msg(res,'Не удалось сохранить замещение'),'error');return;}
    var all=await sb.rpc('kp_get_employees',rpcAuthParams());
    if(ok(all)){window.employeesData=employeesData=all.data.employees||[];var n=employeesData.find(function(x){return x.id===cur.id;});if(n)cur=n;}
    drawBox('manager');
    if(typeof renderEmployees==='function')renderEmployees();
    toast(until?'Замещение добавлено':'Замещение снято','success');
  }
  window.kpSubstAdd=function(){
    var f=(document.getElementById('substFor')||{}).value,u=(document.getElementById('substUntil')||{}).value;
    if(!f||!u){toast('Выберите сотрудника и дату','error');return;}
    substSave(f,u);
  };
  window.kpSubstDel=function(f){substSave(f,null);};

  /* ── «Принимаю новые / Пауза» у менеджера в очереди ── */
  var rr=null;
  async function rrMine(){
    if(myRole()!=='manager'||!window.sb){rrDraw();return;}
    var res=await sb.rpc('kp_rr_me',rpcAuthParams());
    rr=ok(res)?res.data:null;rrDraw();
  }
  function rrDraw(){
    var hdr=document.querySelector('#page-deals .page-header-row');if(!hdr)return;
    var b=document.getElementById('rrToggle');
    if(!rr||!rr.queue){if(b)b.remove();return;}
    if(!b){hdr.insertAdjacentHTML('beforeend','<button type="button" id="rrToggle" class="btn btn-sm rr-toggle" data-kp-click="kpRrToggle()"></button>');b=document.getElementById('rrToggle');}
    var p=!!rr.paused;
    b.classList.toggle('rr-paused',p);
    b.textContent=p?'Пауза — новые не идут':'Принимаю новые';
    b.title=p?'Нажмите, чтобы снова получать новые заявки по очереди':'Нажмите, чтобы взять паузу: новые заявки пойдут коллегам';
  }
  window.kpRrToggle=async function(){
    if(!rr)return;
    var res=await sb.rpc('kp_rr_pause',Object.assign({},rpcAuthParams(),{p_employee_id:null,p_paused:!rr.paused}));
    if(!ok(res)){toast(msg(res,'Не удалось'),'error');return;}
    rr.paused=res.data.paused;rrDraw();
    toast(rr.paused?'Пауза: новые заявки пойдут коллегам':'Снова принимаете новые заявки','success');
  };
  window.kpRrRefresh=rrMine;

  hook();
})();
