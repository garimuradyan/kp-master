/* Выезд мастера с телефона (шаг 4): статусы, фото до/после, подпись клиента, акт.
 * Фото и подпись — на диск компании (kpDisk), в выезде хранятся только пути.
 * Фото и подпись не обязательны для «Готово».
 */
(function(){
  var STEPS=[['on_way','Выехал'],['on_site','На месте'],['done','Готово']];
  var LBL={on_way:'Выехал',on_site:'На месте',done:'Готово'};
  var open={};   // jobId -> галерея раскрыта
  var busy={};
  var hrefs={};  // путь на диске -> ссылка для просмотра

  function E(s){return typeof esc==='function'?esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function role(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return (r==='superadmin'||r==='director'||!r)?'director':r;}
  function me(){return String((window.currentEmployeeData&&currentEmployeeData.name)||'').trim();}
  function canAct(j){var r=role();if(r==='director'||r==='admin'||r==='manager')return true;return r==='master'&&!!me()&&j.assigned_master===me();}
  function job(id){return (window.getScheduleJobs?getScheduleJobs():[]).filter(function(x){return String(x.id)===String(id);})[0];}
  function tm(iso){if(!iso)return '';var d=new Date(iso);return isNaN(d)?'':d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});}
  function dt(iso){if(!iso)return '';var d=new Date(iso);return isNaN(d)?'':d.toLocaleDateString('ru-RU')+' '+tm(iso);}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function q(id){return String(id).replace(/'/g,"\\'");}

  async function act(id,action,payload){
    var res=await sb.rpc('kp_job_field',Object.assign(rpcAuthParams(),{p_job_id:+id,p_action:action,p_payload:payload||{}}));
    if(!ok(res))throw new Error((res&&res.data&&res.data.message)||'Не удалось сохранить');
    var j=job(id);if(j)j.field=res.data.field;
    if(window.kpScheduleRerender)kpScheduleRerender();
    return res.data.field;
  }

  /* ── блок в карточке выезда ── */
  function block(j){
    if(!/^\d+$/.test(String(j.id||'')))return '';
    var f=j.field||{},st=f.status||'',can=canAct(j),id=q(j.id);
    var photos=f.photos||[],nb=photos.filter(function(p){return p.kind==='before';}).length,na=photos.length-nb;
    var idx=STEPS.map(function(s){return s[0];}).indexOf(st);
    var html='<div class="fld'+(st==='done'?' fld-done':'')+'">';
    html+='<div class="fld-steps" role="group" aria-label="Статус выезда">'+STEPS.map(function(s,i){
      var on=i<=idx,cur=i===idx;
      var at=cur?tm(f.statusAt):'';
      return can?'<button class="fld-step'+(on?' on':'')+(cur?' cur':'')+'" data-kp-click="kpFieldStatus(\''+kpJs(id)+'\',\''+(cur?'':s[0])+'\')"'+(busy[j.id]?' disabled':'')+' aria-pressed="'+cur+'">'+s[1]+(at?' <small>'+at+'</small>':'')+'</button>'
                :'<span class="fld-step'+(on?' on':'')+(cur?' cur':'')+'">'+s[1]+(at?' <small>'+at+'</small>':'')+'</span>';
    }).join('')+'</div>';
    var tools=[];
    if(can){
      tools.push('<button class="btn btn-ghost btn-sm" data-kp-click="kpFieldPhoto(\''+kpJs(id)+'\',\'before\')">' + kpIco('camera') + ' Фото до'+(nb?' · '+nb:'')+'</button>');
      tools.push('<button class="btn btn-ghost btn-sm" data-kp-click="kpFieldPhoto(\''+kpJs(id)+'\',\'after\')">' + kpIco('camera') + ' Фото после'+(na?' · '+na:'')+'</button>');
      tools.push('<button class="btn btn-ghost btn-sm" data-kp-click="kpFactOpen(\''+kpJs(id)+'\')">' + kpIco('receipt') + ' '+(factChanged(j)?'Работы по факту ✓':'Работы на объекте')+'</button>');
      tools.push('<button class="btn btn-ghost btn-sm" data-kp-click="kpFieldSign(\''+kpJs(id)+'\')">' + kpIco('pen') + ' '+(f.signature?'Подпись ✓':'Подпись клиента')+'</button>');
    }
    if(photos.length)tools.push('<button class="fin-link" data-kp-click="kpFieldGallery(\''+kpJs(id)+'\')">'+(open[j.id]?'Скрыть фото':'Показать фото ('+photos.length+')')+'</button>');
    var acts=actsOf(j),last=acts[0];
    if(last)tools.push('<button class="fin-link" data-kp-click="kpActOpen(\''+kpJs(id)+'\')">' + kpIco('file') + ' '+(last.kind==='corrected'?'Исправленный акт':'Подписанный акт')+' (PDF)</button>');
    else if(f.signature&&can)tools.push('<button class="fin-link" data-kp-click="kpActSave(\''+kpJs(id)+'\',\'signed\')">' + kpIco('file') + ' Сохранить подписанный акт</button>');
    tools.push('<button class="fin-link" data-kp-click="kpFieldAct(\''+kpJs(id)+'\')">' + kpIco('eye') + ' '+(last?'Акт с текущими данными':'Посмотреть акт')+'</button>');
    html+='<div class="fld-tools">'+tools.join('')+'</div>';
    html+=factSummary(j);
    if(f.signature)html+='<div class="fin-muted fin-small">Подписал '+E(f.signature.signer||'клиент')+' · '+dt(f.signature.at)+'</div>';
    if(open[j.id]&&photos.length)setTimeout(function(){fillGallery(j.id);},0);
    if(open[j.id]&&photos.length)html+='<div class="fld-gallery" id="fldGal-'+E(j.id)+'">'+['before','after'].map(function(k){
      var list=photos.filter(function(p){return p.kind===k;});if(!list.length)return '';
      return '<div class="fld-gal-h">'+(k==='before'?'До':'После')+'</div><div class="fld-gal-row">'+list.map(function(p){
        var pp=p.path;
        return '<div class="fld-ph"><button class="fld-ph-img" data-path="'+E(p.path)+'" data-kp-click="kpDisk.open(\''+kpJs(pp)+'\')" aria-label="Открыть фото"></button>'+
          (can?'<button class="fin-x" data-kp-click="kpFieldPhotoDel(\''+kpJs(id)+'\',\''+kpJs(pp)+'\')" aria-label="Убрать фото">×</button>':'')+'</div>';
      }).join('')+'</div>';
    }).join('')+'</div>';
    return html+'</div>';
  }

  async function fillGallery(id){
    var g=document.getElementById('fldGal-'+id);if(!g||!window.kpDisk)return;
    var els=g.querySelectorAll('.fld-ph-img');
    for(var i=0;i<els.length;i++){
      var el=els[i];if(el.dataset.loaded)continue;
      try{var h=hrefs[el.dataset.path]||(hrefs[el.dataset.path]=await kpDisk.href(el.dataset.path));el.style.backgroundImage='url("'+h.replace(/"/g,'%22')+'")';el.dataset.loaded='1';}
      catch(e){el.textContent='нет файла';}
    }
  }
  function rerenderGalleries(){Object.keys(open).forEach(function(id){if(open[id])fillGallery(id);});}

  async function setStatus(id,st){
    if(busy[id])return;busy[id]=1;
    try{await act(id,'status',{status:st});toast(st?'Статус: '+LBL[st]:'Статус снят','success');}
    catch(e){toast(e.message,'error');}
    busy[id]=0;if(window.kpScheduleRerender)kpScheduleRerender();rerenderGalleries();
  }

  // Клиенты/<клиент — телефон>/<КП-номер адрес>/Выезды/<дата вид #id> — фото и подпись; …/Документы — акты
  var VTYPE={inspection:'Осмотр',first_stage:'Первый этап',second_stage:'Второй этап',one_stage:'Монтаж',route:'Закладка трассы',ready_route:'Монтаж на трассу',maintenance:'ТО',repair:'Ремонт',warranty:'Гарантия'};
  function dealDir(j){var qs=j.quoteSnapshot||{};return kpDisk.dealDir(j.clientName,j.phone,qs.quoteNum||'',j.address);}
  function jobDir(j){
    return dealDir(j)+'/Выезды/'+(j.date||'без даты')+' '+(VTYPE[j.visitType]||'Выезд')+' #'+j.id;
  }
  function docDir(j){return dealDir(j)+'/Документы';}
  async function ensureDisk(){
    if(!window.kpDisk){toast('Диск недоступен','error');return false;}
    var s=await kpDisk.status();
    if(!s.connected){toast('Диск компании не подключён — фото и подпись сохранить некуда. Директор подключает его в настройках.','error');return false;}
    return true;
  }

  function photo(id,kind){
    var inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.multiple=true;
    inp.onchange=async function(){
      var files=[].slice.call(inp.files||[]);if(!files.length)return;
      if(!(await ensureDisk()))return;
      var j=job(id);if(!j)return;
      var n=0,stamp=new Date().toTimeString().slice(0,8).replace(/:/g,'-');
      toast('Загружаю фото: '+files.length+'…','success');
      for(var i=0;i<files.length;i++){
        try{
          var blob=await kpDisk.compressImage(files[i]);
          var path=await kpDisk.upload(jobDir(j),(kind==='before'?'до':'после')+'_'+stamp+'_'+(i+1)+'.jpg',blob,j.id);
          await act(id,'photo_add',{path:path,kind:kind,name:files[i].name});n++;
        }catch(e){toast(e.message||'Ошибка загрузки фото','error');break;}
      }
      if(n){toast('Фото сохранено: '+n,'success');open[id]=true;if(window.kpScheduleRerender)kpScheduleRerender();rerenderGalleries();}
    };
    inp.click();
  }
  async function photoDel(id,path){
    if(!confirm('Убрать фото из выезда? Файл останется на диске компании.'))return;
    try{await act(id,'photo_del',{path:path});}catch(e){toast(e.message,'error');}
    rerenderGalleries();
  }
  function gallery(id){open[id]=!open[id];if(window.kpScheduleRerender)kpScheduleRerender();if(open[id])fillGallery(id);}

  /* ── работы по факту: мастер меняет на объекте (до подписи клиента) ── */
  function N(v){var n=parseFloat(String(v==null?'':v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:0;}
  function qn(v){return v===''||v==null?1:N(v);}
  function key(x){return String(x.name||'').trim().toLowerCase()+'|'+N(x.price);}
  function fmtR(n){return Math.round(n).toLocaleString('ru-RU')+' ₽';}
  function planOf(j){return {items:j.items||[],equipment:j.equipment||[]};}
  function factOf(j){var f=j.field&&j.field.fact;return f?{items:f.items||[],equipment:f.equipment||[]}:planOf(j);}
  function sumOf(o){return [].concat(o.items||[],o.equipment||[]).reduce(function(s,x){return s+N(x.price)*qn(x.qty);},0);}
  function factChanged(j){
    if(!(j.field&&j.field.fact))return false;
    var a={},b={};
    [].concat(planOf(j).items,planOf(j).equipment).forEach(function(x){if(x&&x.name)a[key(x)]=(a[key(x)]||0)+qn(x.qty);});
    [].concat(factOf(j).items,factOf(j).equipment).forEach(function(x){if(x&&x.name)b[key(x)]=(b[key(x)]||0)+qn(x.qty);});
    return Object.keys(Object.assign({},a,b)).some(function(k){return (a[k]||0)!==(b[k]||0);});
  }
  function diffLines(j){
    var res=[];
    ['items','equipment'].forEach(function(kind){
      var a={},b={},meta={};
      planOf(j)[kind].forEach(function(x){if(!x||!x.name)return;a[key(x)]=(a[key(x)]||0)+qn(x.qty);meta[key(x)]=x;});
      factOf(j)[kind].forEach(function(x){if(!x||!x.name)return;b[key(x)]=(b[key(x)]||0)+qn(x.qty);meta[key(x)]=x;});
      Object.keys(meta).forEach(function(k){var d=(b[k]||0)-(a[k]||0);if(d)res.push({x:meta[k],d:d});});
    });
    return res;
  }
  function factSig(j){var m={};[].concat(factOf(j).items,factOf(j).equipment).forEach(function(x){if(x&&x.name)m[key(x)]=(m[key(x)]||0)+qn(x.qty);});return Object.keys(m).sort().map(function(k){return k+'='+m[k];}).join(';');}
  function canFact(j){var f=j.field||{},r=role();return canAct(j)&&(!f.signature||r==='director'||r==='admin');}

  var ed=null;   // открытый редактор
  function factOpen(id){
    var j=job(id);if(!j)return;
    var plan=planOf(j),src=factOf(j),pq={};
    ['items','equipment'].forEach(function(kind){plan[kind].forEach(function(x){if(x&&x.name)pq[kind+'|'+key(x)]=(pq[kind+'|'+key(x)]||0)+qn(x.qty);});});
    function rows(kind){
      var list=JSON.parse(JSON.stringify(src[kind]||[])).filter(function(x){return x&&x.name;});
      // позиции КП, которых нет в факте (старый факт) — показываем с нулём
      plan[kind].forEach(function(x){if(x&&x.name&&!list.some(function(y){return key(y)===key(x);}))list.push(Object.assign({},x,{qty:0}));});
      return list.map(function(x){return {name:x.name,price:N(x.price),unit:x.unit||'шт.',qty:qn(x.qty),custom:!!x.custom,was:pq[kind+'|'+key(x)]||0};});
    }
    ed={id:id,items:rows('items'),equipment:rows('equipment'),plan0:sumOf(plan),ro:!canFact(j)};
    var ov=document.createElement('div');ov.className='fld-sign-ov';ov.id='fldFactOv';
    ov.innerHTML='<div class="fld-sign fld-fact" role="dialog" aria-modal="true" aria-label="Работы на объекте">'+
      '<div class="fld-sign-h"><b>Работы на объекте</b><button class="fin-x" data-kp-click="kpFactClose()" aria-label="Закрыть">×</button></div>'+
      '<div class="fin-muted fin-small">'+E(j.clientName||'')+(j.address?' · '+E(j.address):'')+'. '+(ed.ro?'Клиент уже подписал — изменить может директор или администратор.':'Отметьте, что сделано на самом деле. Клиент увидит новую сумму при подписи.')+'</div>'+
      '<div id="fldFactBody"></div></div>';
    document.body.appendChild(ov);
    factDraw();
  }
  function factRow(kind,x,i){
    var badge=x.was===0?' <span class="fld-badge new">новое</span>':x.qty===0?' <span class="fld-badge off">не делали</span>':x.qty!==x.was?' <span class="fld-badge chg">изменено</span>':'';
    var ctl=ed.ro?'<b class="fld-q">'+x.qty+'</b>':'<button class="fld-qb" data-kp-click="kpFactQty(\''+kpJs(kind)+'\','+i+',-1)" aria-label="Меньше">−</button><b class="fld-q">'+x.qty+'</b><button class="fld-qb" data-kp-click="kpFactQty(\''+kpJs(kind)+'\','+i+',1)" aria-label="Больше">+</button>';
    return '<div class="fld-frow'+(x.qty===0?' off':'')+'"><div class="fld-fname">'+E(x.name)+badge+
      '<div class="fin-muted fin-small">'+fmtR(x.price)+' / '+E(x.unit)+(x.was?' · по КП '+x.was:'')+'</div></div><div class="fld-fq">'+ctl+'</div></div>';
  }
  function factDraw(){
    var b=document.getElementById('fldFactBody');if(!b||!ed)return;
    var now=sumOf({items:ed.items,equipment:ed.equipment});
    var opt=function(list){return (list||[]).map(function(p,i){return '<option value="'+i+'">'+E(p.name)+' — '+fmtR(N(p.price))+'</option>';}).join('');};
    var html='<div class="fld-fh">Работы</div>'+(ed.items.length?ed.items.map(function(x,i){return factRow('items',x,i);}).join(''):'<div class="fin-muted fin-small">Нет работ</div>')+
      '<div class="fld-fh">Оборудование</div>'+(ed.equipment.length?ed.equipment.map(function(x,i){return factRow('equipment',x,i);}).join(''):'<div class="fin-muted fin-small">Нет оборудования</div>');
    if(!ed.ro){
      html+='<div class="fld-fadd">'+
        '<select class="fin-in" id="fldAddPrice" aria-label="Работа из прайса"><option value="">+ Работа из прайса…</option>'+opt(window.priceItems)+'</select>'+
        '<select class="fin-in" id="fldAddEq" aria-label="Оборудование из списка"><option value="">+ Оборудование из списка…</option>'+opt(window.equipmentItems)+'</select>'+
        '<button class="btn btn-ghost btn-sm" data-kp-click="kpFactOwn()">+ Своя позиция</button></div>'+
        '<div class="fld-fown" id="fldOwn" hidden>'+
          '<input class="fin-in" id="fldOwnName" maxlength="200" placeholder="Что сделали (например, замена дренажной помпы)">'+
          '<div class="fld-fown-r"><input class="fin-in" id="fldOwnPrice" type="number" min="0" inputmode="decimal" placeholder="Цена, ₽">'+
          '<input class="fin-in" id="fldOwnUnit" maxlength="20" placeholder="шт." value="шт.">'+
          '<select class="fin-in" id="fldOwnKind"><option value="items">Работа</option><option value="equipment">Оборудование</option></select>'+
          '<button class="btn btn-primary btn-sm" data-kp-click="kpFactOwnAdd()">Добавить</button></div>'+
          '<div class="fld-err" id="fldOwnErr"></div></div>';
    }
    html+='<div class="fld-ftot"><span>Итого</span><span>'+(Math.round(now)!==Math.round(ed.plan0)?'<s class="fin-muted">'+fmtR(ed.plan0)+'</s> → ':'')+'<b>'+fmtR(now)+'</b></span></div>';
    html+='<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-kp-click="kpFactClose()">'+(ed.ro?'Закрыть':'Отмена')+'</button>'+
      (ed.ro?'':'<button class="btn btn-primary btn-sm" id="fldFactSave" data-kp-click="kpFactSave()">Сохранить</button>')+'</div>';
    b.innerHTML=html;
    var sp=document.getElementById('fldAddPrice'),se=document.getElementById('fldAddEq');
    if(sp)sp.onchange=function(){var p=(window.priceItems||[])[+sp.value];if(p)factAdd('items',p);};
    if(se)se.onchange=function(){var p=(window.equipmentItems||[])[+se.value];if(p)factAdd('equipment',p);};
  }
  function factAdd(kind,p,custom){
    var x={name:String(p.name||'').trim(),price:N(p.price),unit:p.unit||'шт.',qty:1,custom:!!custom,was:0};
    var ex=ed[kind].filter(function(y){return key(y)===key(x);})[0];
    if(ex)ex.qty+=1;else ed[kind].push(x);
    factDraw();
  }
  function factQty(kind,i,d){
    var x=ed&&ed[kind][i];if(!x)return;
    x.qty=Math.max(0,Math.min(9999,x.qty+d));
    if(x.qty===0&&x.was===0)ed[kind].splice(i,1);
    factDraw();
  }
  function factOwn(){var o=document.getElementById('fldOwn');if(o){o.hidden=!o.hidden;var n=document.getElementById('fldOwnName');if(n&&!o.hidden)n.focus();}}
  function factOwnAdd(){
    var n=(document.getElementById('fldOwnName')||{}).value||'',pr=(document.getElementById('fldOwnPrice')||{}).value,
        u=(document.getElementById('fldOwnUnit')||{}).value||'шт.',k=(document.getElementById('fldOwnKind')||{}).value||'items',err=document.getElementById('fldOwnErr');
    if(!n.trim()){err.textContent='Впишите, что сделали';return;}
    if(pr===''||!(N(pr)>=0)){err.textContent='Укажите цену';return;}
    factAdd(k,{name:n,price:pr,unit:u},true);
  }
  function factClose(){var o=document.getElementById('fldFactOv');if(o)o.remove();ed=null;}
  async function factSave(){
    if(!ed)return;var btn=document.getElementById('fldFactSave');if(btn)btn.disabled=true;
    var strip=function(list){return list.filter(function(x){return x.qty>0||x.was>0;}).map(function(x){return {name:x.name,price:x.price,qty:x.qty,unit:x.unit,custom:x.custom};});};
    var id=ed.id,j0=job(id),wasSigned=!!(j0&&j0.field&&j0.field.signature),before=j0?factSig(j0):'';
    try{
      await act(id,'fact',{items:strip(ed.items),equipment:strip(ed.equipment)});factClose();toast('Работы по факту сохранены','success');
      var j1=job(id);
      if(wasSigned&&j1&&factSig(j1)!==before)actSave(id,'corrected');
    }
    catch(e){toast(e.message,'error');if(btn)btn.disabled=false;}
  }
  function factSummary(j){
    if(!factChanged(j))return '';
    return '<div class="fld-fsum"><b>По факту:</b> '+diffLines(j).map(function(r){return (r.d>0?'+':'−')+Math.abs(r.d)+' '+E(r.x.unit||'шт.')+' '+E(r.x.name);}).join(', ')+
      ' · <s class="fin-muted">'+fmtR(sumOf(planOf(j)))+'</s> → <b>'+fmtR(sumOf(factOf(j)))+'</b></div>';
  }

  /* ── подпись клиента ── */
  var pad=null;
  function sign(id){
    var j=job(id);if(!j)return;
    var f=j.field||{};
    var ov=document.createElement('div');ov.className='fld-sign-ov';ov.id='fldSignOv';
    ov.innerHTML='<div class="fld-sign" role="dialog" aria-modal="true" aria-label="Подпись клиента">'+
      '<div class="fld-sign-h"><b>Подпись клиента</b><button class="fin-x" data-kp-click="kpFieldSignClose()" aria-label="Закрыть">×</button></div>'+
      '<div class="fin-muted fin-small">Выезд: '+E(j.clientName||'')+', '+E((j.date||'').split('-').reverse().join('.'))+'. Клиент расписывается пальцем. Если подписывает на бумаге — можно пропустить.</div>'+signFact(j)+
      '<canvas id="fldSignCv" class="fld-sign-cv" width="600" height="260"></canvas>'+
      '<label class="fld-sign-name"><span>Фамилия клиента</span><input class="fin-in" id="fldSignName" maxlength="80" value="'+E((f.signature&&f.signature.signer)||j.clientName||'')+'"/></label>'+
      '<div class="fin-actions">'+(f.signature?'<button class="btn btn-ghost btn-sm" data-kp-click="kpFieldSignDel(\''+kpJs(id)+'\')">Удалить подпись</button>':'')+
      '<button class="btn btn-ghost btn-sm" data-kp-click="kpFieldSignClear()">Очистить</button><button class="btn btn-primary btn-sm" id="fldSignSave" data-kp-click="kpFieldSignSave(\''+kpJs(id)+'\')">Сохранить подпись</button></div></div>';
    document.body.appendChild(ov);
    var cv=document.getElementById('fldSignCv'),ctx=cv.getContext('2d'),drawing=false,last=null;
    pad={cv:cv,dirty:false};
    ctx.lineWidth=2.6;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#1a237e';
    function pt(e){var r=cv.getBoundingClientRect();return {x:(e.clientX-r.left)*cv.width/r.width,y:(e.clientY-r.top)*cv.height/r.height};}
    cv.addEventListener('pointerdown',function(e){drawing=true;last=pt(e);cv.setPointerCapture(e.pointerId);e.preventDefault();});
    cv.addEventListener('pointermove',function(e){if(!drawing)return;var p=pt(e);ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();last=p;pad.dirty=true;e.preventDefault();});
    ['pointerup','pointercancel','pointerleave'].forEach(function(t){cv.addEventListener(t,function(){drawing=false;});});
  }
  // что подписывает клиент: изменения на выезде и итог по факту
  function signFact(j){
    var lines=diffLines(j);
    return '<div class="fld-signfact">'+(lines.length?'<div class="fin-muted fin-small">Изменения на выезде</div>'+lines.map(function(r){
        return '<div>'+(r.d>0?'+':'−')+Math.abs(r.d)+' '+E(r.x.unit||'шт.')+' '+E(r.x.name)+' <span class="fin-muted">('+(r.d>0?'+':'−')+fmtR(Math.abs(r.d*N(r.x.price)))+')</span></div>';}).join(''):'')+
      '<div class="fld-ftot"><span>Итого по факту</span><span>'+(lines.length?'<s class="fin-muted">'+fmtR(sumOf(planOf(j)))+'</s> → ':'')+'<b>'+fmtR(sumOf(factOf(j)))+'</b></span></div>'+
      '<div class="fin-muted fin-small">Подписывая, клиент соглашается с работами и суммой по факту.</div></div>';
  }
  function signClose(){var o=document.getElementById('fldSignOv');if(o)o.remove();pad=null;}
  function signClear(){if(!pad)return;pad.cv.getContext('2d').clearRect(0,0,pad.cv.width,pad.cv.height);pad.dirty=false;}
  async function signSave(id){
    if(!pad||!pad.dirty){toast('Клиент ещё не расписался','error');return;}
    if(!(await ensureDisk()))return;
    var j=job(id);if(!j)return;
    var btn=document.getElementById('fldSignSave');if(btn)btn.disabled=true;
    try{
      var blob=await new Promise(function(r){pad.cv.toBlob(r,'image/png');});
      var dataUrl=pad.cv.toDataURL('image/png');
      var path=await kpDisk.upload(jobDir(j),'подпись_клиента_'+Date.now()+'.png',blob,j.id);
      await act(id,'signature',{path:path,signer:(document.getElementById('fldSignName')||{}).value||''});
      signClose();toast('Подпись сохранена','success');
      actSave(id,'signed',dataUrl);
    }catch(e){toast(e.message||'Не удалось сохранить подпись','error');if(btn)btn.disabled=false;}
  }
  async function signDel(id){
    if(!confirm('Удалить подпись клиента из выезда?'))return;
    try{await act(id,'signature_del',{});signClose();}catch(e){toast(e.message,'error');}
  }

  /* ── акт выполненных работ: тот же шаблон, что при создании КП (реквизиты, подпись директора, печать) + подпись клиента ── */
  // данные для общего шаблона акта; o.signSrc — подпись клиента (картинка), o.corrected — исправлено после подписи
  function actCtx(j,o){
    o=o||{};
    var f=j.field||{};
    var fa=factOf(j),live=function(l){return (l||[]).filter(function(x){return x&&x.name&&qn(x.qty)>0;}).map(function(x){return {name:x.name,price:N(x.price),qty:qn(x.qty),unit:x.unit||'шт.'};});};
    var items=live(fa.items),eq=live(fa.equipment);
    var day=o.corrected?new Date():(f.signature&&f.signature.at?new Date(f.signature.at):(j.date?new Date(j.date+'T12:00:00'):new Date()));
    var qs=j.quoteSnapshot||{};
    return {
      client:{name:j.clientName||'',phone:j.phone||'',addr:j.address||'',email:(qs.client&&qs.client.email)||'',city:(qs.client&&qs.client.city)||''},
      master:kpDocMaster(),services:items,equipment:eq,
      totals:{worksSubtotal:sumOf({items:items}),equipmentSubtotal:sumOf({equipment:eq}),discount:jobDiscount(j,sumOf({items:items,equipment:eq}),[].concat(items,eq)),discScope:((j.quoteSnapshot||{}).discount||{}).scope||'all'},
      today:day.toLocaleDateString('ru-RU'),
      num:qs.quoteNum||f.dealNum||((window.historyData||[]).filter(function(h){return f.dealId&&String(h.id)===String(f.dealId);})[0]||{}).num||String(j.id),
      color:(window.settings&&settings.color)||'#0066ff',
      esc:E,fmt:typeof fmt==='function'?fmt:fmtR,
      clientSign:!o.corrected&&o.signSrc?{src:o.signSrc,signer:(f.signature&&f.signature.signer)||j.clientName||''}:null,
      correctedNote:o.corrected?'Исправлено после подписи клиента ('+new Date().toLocaleDateString('ru-RU')+'). Нужна повторная подпись заказчика.':'',
      onlyEq:!items.length&&eq.length
    };
  }
  // скидка КП на этот выезд: процент — от суммы выезда; рублями — доля по сумме выезда в сумме КП
  // скидка только на отмеченные позиции КП (disc:true): позиции выезда узнаём по названию
  function selDiscount(j,d,v,list){
    var qs=j.quoteSnapshot||{},f=j.field||{};
    var h=(window.historyData||[]).filter(function(x){return (f.dealId&&String(x.id)===String(f.dealId))||(qs.quoteNum&&String(x.num)===String(qs.quoteNum));})[0];
    var all=[].concat((h||qs).services||qs.originalServices||[],(h||qs).equipment||qs.originalEquipment||[],[].concat.apply([],((h||qs).extraStages||qs.originalExtraStages||[]).map(function(st){return st.items||[];})));
    var flag={},base=0;all.forEach(function(x){if(x&&x.disc){flag[String(x.name||'').trim().toLowerCase()]=1;base+=N(x.price)*qn(x.qty);}});
    if(!(base>0))return 0;
    var k=d.type==='percent'?Math.min(v,100)/100:Math.min(v,base)/base;
    return Math.round(list.reduce(function(s,x){return s+(flag[String(x.name||'').trim().toLowerCase()]?N(x.price)*qn(x.qty)*k:0);},0));
  }
  function jobDiscount(j,sum,list){
    var qs=j.quoteSnapshot||{},d=qs.discount||{},v=N(d.val);
    if(!(v>0)||!(sum>0))return 0;
    if(d.scope==='sel')return selDiscount(j,d,v,list||[]);
    if(d.type==='percent')return Math.round(sum*Math.min(v,100)/100);
    var base=N(qs.totals&&qs.totals.subtotal),f=j.field||{};
    if(!(base>0)){
      var h=(window.historyData||[]).filter(function(x){return (f.dealId&&String(x.id)===String(f.dealId))||(qs.quoteNum&&String(x.num)===String(qs.quoteNum));})[0];
      if(h)base=sumOf({items:[].concat(h.services||[],[].concat.apply([],(h.extraStages||[]).map(function(st){return st.items||[];}))),equipment:h.equipment||[]});
    }
    return Math.round(base>0?Math.min(v,base)*Math.min(1,sum/base):Math.min(v,sum));
  }
  function docReady(){return window.KP_DOCUMENT_TEMPLATES&&typeof window.kpPrintDocuments==='function'&&typeof window.kpDocMaster==='function';}
  // подпись клиента с диска → картинка внутри документа (чтобы она попала в PDF)
  async function signData(j){
    var f=j.field||{};if(!f.signature||!window.kpDisk)return '';
    try{var h=await kpDisk.href(f.signature.path);
      try{var b=await (await fetch(h)).blob();return await new Promise(function(r){var fr=new FileReader();fr.onload=function(){r(fr.result);};fr.onerror=function(){r(h);};fr.readAsDataURL(b);});}
      catch(e){return h;}
    }catch(e){return '';}
  }
  // «Акт сейчас»: собрать по текущим данным и открыть для печати
  async function actDoc(id){
    var j=job(id);if(!j)return;
    if(!docReady()){toast('Шаблон акта не загрузился — обновите страницу','error');return;}
    var w=window.open('','_blank');if(!w){toast('Разрешите всплывающие окна для печати акта','error');return;}
    w.document.write('<p style="font-family:sans-serif">Готовлю акт…</p>');
    var f=j.field||{},corrected=!!(f.signature&&actsOf(j)[0]&&actsOf(j)[0].kind==='corrected');
    var ctx=actCtx(j,{signSrc:corrected?'':await signData(j),corrected:corrected});
    kpPrintDocuments(ctx,ctx.onlyEq?{supplyContract:true}:{act:true},w);
  }

  /* ── готовый акт PDF на диске компании (подписанный и исправленные) ── */
  function actsOf(j){return ((j.field&&j.field.acts)||[]).slice().sort(function(a,b){return String(b.at).localeCompare(String(a.at));});}
  var libs=null;
  function loadLibs(){
    if(window.jspdf&&window.html2canvas)return Promise.resolve();
    if(libs)return libs;
    function add(src,sri){return new Promise(function(res,rej){var sc=document.createElement('script');sc.src=src;sc.integrity=sri;sc.crossOrigin='anonymous';sc.onload=res;sc.onerror=function(){rej(new Error('Не загрузилась библиотека PDF — проверьте интернет'));};document.head.appendChild(sc);});}
    libs=Promise.all([add('https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js','sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3'),add('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js','sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H')]).catch(function(e){libs=null;throw e;});
    return libs;
  }
  // страница документа → PDF A4 (каждый лист документа — отдельные страницы)
  async function htmlToPdf(html){
    await loadLibs();
    var fr=document.createElement('iframe');
    fr.setAttribute('aria-hidden','true');
    fr.style.cssText='position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden';
    document.body.appendChild(fr);
    try{
      await new Promise(function(res){fr.onload=res;fr.srcdoc=html.replace('</head>','<style>.pbtn{display:none!important}html,body{background:#fff!important;padding:0!important;margin:0!important}.doc-page{box-shadow:none!important;border-radius:0!important;max-width:none!important;margin:0!important;padding:40px 44px!important}</style></head>');});
      var doc=fr.contentDocument;
      await Promise.all([].map.call(doc.images,function(im){return im.complete?0:new Promise(function(r){im.onload=im.onerror=r;});}));
      var pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait'}),first=true;
      var pages=doc.querySelectorAll('.doc-page');
      for(var i=0;i<pages.length;i++){
        var cv=await window.html2canvas(pages[i],{scale:2,useCORS:true,backgroundColor:'#ffffff',windowWidth:794});
        var pw=210,ph=297,ih=cv.height*pw/cv.width,img=cv.toDataURL('image/jpeg',0.92);
        for(var y=0;y<ih-0.5;y+=ph){if(!first)pdf.addPage();first=false;pdf.addImage(img,'JPEG',0,-y,pw,ih);}
      }
      return pdf.output('blob');
    }finally{fr.remove();}
  }
  // kind: signed — с подписью клиента; corrected — исправлен после подписи, подписи клиента нет
  async function actSave(id,kind,signSrc){
    var j=job(id);if(!j)return;
    if(!docReady()){toast('Шаблон акта не загрузился — обновите страницу','error');return;}
    if(!(await ensureDisk()))return;
    toast(kind==='corrected'?'Сохраняю исправленный акт на диск…':'Сохраняю подписанный акт на диск…','success');
    try{
      var ctx=actCtx(j,{signSrc:kind==='signed'?(signSrc||await signData(j)):'',corrected:kind==='corrected'});
      var html=kpDocHtml(ctx,ctx.onlyEq?{supplyContract:true}:{act:true});
      var blob=await htmlToPdf(html);
      var t=new Date(),hm=String(t.getHours()).padStart(2,'0')+'-'+String(t.getMinutes()).padStart(2,'0');
      var name='Акт_'+kpDisk.clean(String(ctx.num))+(kind==='corrected'?'_исправленный_'+t.toISOString().slice(0,10)+'_'+hm:'')+'.pdf';
      var path=await kpDisk.upload(docDir(j),name,blob,j.id);
      await act(id,'act_pdf',{path:path,kind:kind});
      toast(kind==='corrected'?'Исправленный акт сохранён на диске компании (без подписи клиента)':'Подписанный акт сохранён на диске компании','success');
    }catch(e){toast((e&&e.message)||'Не удалось сохранить акт PDF','error');}
  }
  function actOpen(id){var j=job(id),a=j&&actsOf(j)[0];if(a)kpDisk.open(a.path);}

  /* ── Telegram для мастера: уведомления о выездах ── */
  var BOT='KPpayment_bot',tgState=null;
  async function tgBanner(){
    var host=document.getElementById('page-schedule');if(!host||role()!=='master')return;
    var el=document.getElementById('fldTg');
    if(!tgState){var res=await sb.rpc('kp_tg_status',rpcAuthParams());tgState=ok(res)?res.data:{employee:false};}
    if(!tgState.employee){if(el)el.remove();return;}
    if(!el){el=document.createElement('div');el.id='fldTg';el.className='fld-tg';var hdr=host.querySelector('.page-header');host.insertBefore(el,hdr?hdr.nextSibling:host.firstChild);}
    el.innerHTML=tgState.linked?'<span>' + kpIco('bell') + ' Уведомления о выездах приходят в Telegram</span><button class="fin-link" data-kp-click="kpTgUnlink()">Отключить</button>'
      :'<span>Получайте в Telegram, когда вам назначают, переносят или отменяют выезд</span><button class="btn btn-primary btn-sm" data-kp-click="kpTgLink()">Подключить Telegram</button>';
  }
  async function tgLink(){
    var w=window.open('','_blank');
    var res=await sb.rpc('kp_tg_link_start',rpcAuthParams());
    if(!ok(res)){if(w)w.close();toast((res&&res.data&&res.data.message)||'Ошибка','error');return;}
    var url='https://t.me/'+BOT+'?start=emp_'+res.data.code;
    if(w)w.location=url;else location.href=url;
    toast('Нажмите «Старт» в Telegram, затем вернитесь сюда','success');
    tgState=null;setTimeout(tgBanner,20000);
  }
  async function tgUnlink(){
    var res=await sb.rpc('kp_tg_unlink',rpcAuthParams());
    if(ok(res)){tgState=null;tgBanner();toast('Уведомления в Telegram отключены','success');}
  }

  /* ── в карточке сделки: что поменялось на выездах (было по КП → стало по факту) ── */
  kpDealBlock('field', 10, function(h,slot){
      try{
      var ch=(h&&h.fieldChanges)||[],body=slot;
      var acts=[];(window.getScheduleJobs?getScheduleJobs():[]).forEach(function(j){
        var f=j.field||{};if(!(f.acts&&f.acts.length))return;
        if(String(f.dealId||'')===String(h.id)||(j.quoteSnapshot&&String(j.quoteSnapshot.quoteNum||'')===String(h.num||'')&&h.num))
          actsOf(j).forEach(function(a){acts.push(a);});
      });
      if(body&&acts.length)body.insertAdjacentHTML('beforeend','<div class="dp-fact"><div class="dp-fact-h">Акты на диске компании</div>'+acts.map(function(a){
        return '<button class="fin-link" style="text-align:left" data-kp-click="kpDisk.open(\''+kpJs(a.path)+'\')">' + kpIco('file') + ' '+(a.kind==='corrected'?'Исправленный (без подписи клиента)':'Подписанный клиентом')+' · '+dt(a.at)+'</button>';}).join('')+'</div>');
      if(body&&ch.length){
        var orig0=h.kpOriginal&&h.kpOriginal.total!=null?Number(h.kpOriginal.total):null;
        body.insertAdjacentHTML('beforeend','<div class="dp-fact"><div class="dp-fact-h">Изменения на выезде</div>'+ch.map(function(c){
          return '<div class="dp-fact-row"><div>'+E(c.lines||'')+'</div><div class="fin-muted fin-small">'+E(c.by||c.master||'')+' · '+dt(c.at)+' · '+
            (Number(c.diff)>=0?'+':'−')+fmtR(Math.abs(Number(c.diff)||0))+'</div></div>';
        }).join('')+(orig0!=null?'<div class="fin-muted fin-small">По КП было: '+fmtR(orig0)+' · сейчас: '+fmtR(Number(h.total)||0)+'</div>':'')+'</div>');
      }
    }catch(e){}
  });

  /* ── ссылка из Telegram: …/#job-123 открывает выезд ── */
  var pendingJob=(location.hash.match(/^#job-(\d+)$/)||[])[1]||null;
  if(pendingJob){
    var tries=0,t=setInterval(function(){
      if(++tries>240){clearInterval(t);return;}
      var j=job(pendingJob);if(!j||typeof navTo!=='function')return;
      clearInterval(t);
      history.replaceState(null,'',location.pathname+location.search);
      navTo('schedule');
      if(j.date&&window.selectScheduleDate)selectScheduleDate(j.date);
      setTimeout(function(){var el=document.getElementById('sjob-'+j.id);if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.classList.add('sjob-hl');setTimeout(function(){el.classList.remove('sjob-hl');},2500);}},300);
    },250);
  }
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-page="schedule"],#bnav-schedule');if(b)setTimeout(tgBanner,300);});
  setTimeout(function wait(){if(window.currentKeyId&&document.body.dataset.crmRole){tgBanner();}else setTimeout(wait,1000);},1500);

  Object.assign(window,{kpFieldBlock:block,kpFieldStatus:setStatus,kpFieldPhoto:photo,kpFieldPhotoDel:photoDel,kpFieldGallery:gallery,
    kpFieldSign:sign,kpFieldSignClose:signClose,kpFieldSignClear:signClear,kpFieldSignSave:signSave,kpFieldSignDel:signDel,kpFieldAct:actDoc,kpActSave:actSave,kpActOpen:actOpen,kpActsOf:actsOf,
    kpFactOpen:factOpen,kpFactClose:factClose,kpFactQty:factQty,kpFactOwn:factOwn,kpFactOwnAdd:factOwnAdd,kpFactSave:factSave,kpFieldFact:factOf,
    kpTgLink:tgLink,kpTgUnlink:tgUnlink,kpTgBanner:tgBanner});
})();
