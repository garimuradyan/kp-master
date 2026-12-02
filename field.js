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
      return can?'<button class="fld-step'+(on?' on':'')+(cur?' cur':'')+'" onclick="kpFieldStatus(\''+id+'\',\''+(cur?'':s[0])+'\')"'+(busy[j.id]?' disabled':'')+' aria-pressed="'+cur+'">'+s[1]+(at?' <small>'+at+'</small>':'')+'</button>'
                :'<span class="fld-step'+(on?' on':'')+(cur?' cur':'')+'">'+s[1]+(at?' <small>'+at+'</small>':'')+'</span>';
    }).join('')+'</div>';
    var tools=[];
    if(can){
      tools.push('<button class="btn btn-ghost btn-sm" onclick="kpFieldPhoto(\''+id+'\',\'before\')">📷 Фото до'+(nb?' · '+nb:'')+'</button>');
      tools.push('<button class="btn btn-ghost btn-sm" onclick="kpFieldPhoto(\''+id+'\',\'after\')">📷 Фото после'+(na?' · '+na:'')+'</button>');
      tools.push('<button class="btn btn-ghost btn-sm" onclick="kpFieldSign(\''+id+'\')">✍ '+(f.signature?'Подпись ✓':'Подпись клиента')+'</button>');
    }
    if(photos.length)tools.push('<button class="fin-link" onclick="kpFieldGallery(\''+id+'\')">'+(open[j.id]?'Скрыть фото':'Показать фото ('+photos.length+')')+'</button>');
    tools.push('<button class="fin-link" onclick="kpFieldAct(\''+id+'\')">Акт</button>');
    html+='<div class="fld-tools">'+tools.join('')+'</div>';
    if(f.signature)html+='<div class="fin-muted fin-small">Подписал '+E(f.signature.signer||'клиент')+' · '+dt(f.signature.at)+'</div>';
    if(open[j.id]&&photos.length)setTimeout(function(){fillGallery(j.id);},0);
    if(open[j.id]&&photos.length)html+='<div class="fld-gallery" id="fldGal-'+E(j.id)+'">'+['before','after'].map(function(k){
      var list=photos.filter(function(p){return p.kind===k;});if(!list.length)return '';
      return '<div class="fld-gal-h">'+(k==='before'?'До':'После')+'</div><div class="fld-gal-row">'+list.map(function(p){
        var pp=q(p.path);
        return '<div class="fld-ph"><button class="fld-ph-img" data-path="'+E(p.path)+'" onclick="kpDisk.open(\''+pp+'\')" aria-label="Открыть фото"></button>'+
          (can?'<button class="fin-x" onclick="kpFieldPhotoDel(\''+id+'\',\''+pp+'\')" aria-label="Убрать фото">×</button>':'')+'</div>';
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

  function jobDir(j){
    return 'app:/Выезды/'+(j.date||'без даты')+' '+kpDisk.clean(j.clientName||'клиент')+' #'+j.id;
  }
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
          var path=await kpDisk.upload(jobDir(j),(kind==='before'?'до':'после')+'_'+stamp+'_'+(i+1)+'.jpg',blob);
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

  /* ── подпись клиента ── */
  var pad=null;
  function sign(id){
    var j=job(id);if(!j)return;
    var f=j.field||{};
    var ov=document.createElement('div');ov.className='fld-sign-ov';ov.id='fldSignOv';
    ov.innerHTML='<div class="fld-sign" role="dialog" aria-modal="true" aria-label="Подпись клиента">'+
      '<div class="fld-sign-h"><b>Подпись клиента</b><button class="fin-x" onclick="kpFieldSignClose()" aria-label="Закрыть">×</button></div>'+
      '<div class="fin-muted fin-small">Выезд: '+E(j.clientName||'')+', '+E((j.date||'').split('-').reverse().join('.'))+'. Клиент расписывается пальцем. Если подписывает на бумаге — можно пропустить.</div>'+
      '<canvas id="fldSignCv" class="fld-sign-cv" width="600" height="260"></canvas>'+
      '<label class="fld-sign-name"><span>Фамилия клиента</span><input class="fin-in" id="fldSignName" maxlength="80" value="'+E((f.signature&&f.signature.signer)||j.clientName||'')+'"/></label>'+
      '<div class="fin-actions">'+(f.signature?'<button class="btn btn-ghost btn-sm" onclick="kpFieldSignDel(\''+q(id)+'\')">Удалить подпись</button>':'')+
      '<button class="btn btn-ghost btn-sm" onclick="kpFieldSignClear()">Очистить</button><button class="btn btn-primary btn-sm" id="fldSignSave" onclick="kpFieldSignSave(\''+q(id)+'\')">Сохранить подпись</button></div></div>';
    document.body.appendChild(ov);
    var cv=document.getElementById('fldSignCv'),ctx=cv.getContext('2d'),drawing=false,last=null;
    pad={cv:cv,dirty:false};
    ctx.lineWidth=2.6;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#1a237e';
    function pt(e){var r=cv.getBoundingClientRect();return {x:(e.clientX-r.left)*cv.width/r.width,y:(e.clientY-r.top)*cv.height/r.height};}
    cv.addEventListener('pointerdown',function(e){drawing=true;last=pt(e);cv.setPointerCapture(e.pointerId);e.preventDefault();});
    cv.addEventListener('pointermove',function(e){if(!drawing)return;var p=pt(e);ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();last=p;pad.dirty=true;e.preventDefault();});
    ['pointerup','pointercancel','pointerleave'].forEach(function(t){cv.addEventListener(t,function(){drawing=false;});});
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
      var path=await kpDisk.upload(jobDir(j),'подпись_клиента_'+Date.now()+'.png',blob);
      await act(id,'signature',{path:path,signer:(document.getElementById('fldSignName')||{}).value||''});
      signClose();toast('Подпись сохранена','success');
    }catch(e){toast(e.message||'Не удалось сохранить подпись','error');if(btn)btn.disabled=false;}
  }
  async function signDel(id){
    if(!confirm('Удалить подпись клиента из выезда?'))return;
    try{await act(id,'signature_del',{});signClose();}catch(e){toast(e.message,'error');}
  }

  /* ── акт выполненных работ (печать) ── */
  async function actDoc(id){
    var j=job(id);if(!j)return;
    var w=window.open('','_blank');if(!w){toast('Разрешите всплывающие окна для печати акта','error');return;}
    w.document.write('<p style="font-family:sans-serif">Готовлю акт…</p>');
    var s=window.settings||{},f=j.field||{},signSrc='';
    if(f.signature&&window.kpDisk){try{signSrc=await kpDisk.href(f.signature.path);}catch(e){}}
    var items=(j.items||[]).filter(function(x){return x&&x.name;}),eq=(j.equipment||[]).filter(function(x){return x&&x.name;});
    function rows(list){return list.map(function(x,i){return '<tr><td>'+(i+1)+'</td><td>'+E(x.name)+'</td><td style="text-align:right">'+E(x.qty||1)+' '+E(x.unit||'шт.')+'</td></tr>';}).join('');}
    var d=j.date?j.date.split('-').reverse().join('.'):new Date().toLocaleDateString('ru-RU');
    var html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Акт — '+E(j.clientName||'')+'</title><style>'+
      'body{font:14px/1.45 Arial,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}h1{font-size:20px;margin:18px 0 6px}'+
      'table{width:100%;border-collapse:collapse;margin:8px 0 14px}td,th{border:1px solid #999;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f2f2f2}'+
      '.muted{color:#555}.sig{display:flex;gap:40px;margin-top:28px}.sig>div{flex:1}.line{border-bottom:1px solid #111;height:60px;display:flex;align-items:flex-end}'+
      '.line img{max-height:70px;max-width:100%}@media print{button{display:none}}</style></head><body>'+
      '<div><b>'+E(s.company||'')+'</b>'+(s.phone?' · '+E(s.phone):'')+'</div>'+
      '<h1>Акт выполненных работ</h1><div class="muted">от '+d+'</div>'+
      '<p><b>Заказчик:</b> '+E(j.clientName||'')+(j.phone?', '+E(j.phone):'')+'<br><b>Адрес:</b> '+E(j.address||'—')+'<br><b>Мастер:</b> '+E(j.assigned_master||'—')+'</p>'+
      (items.length?'<b>Выполненные работы</b><table><tr><th>№</th><th>Наименование</th><th>Кол-во</th></tr>'+rows(items)+'</table>':'')+
      (eq.length?'<b>Установленное оборудование</b><table><tr><th>№</th><th>Наименование</th><th>Кол-во</th></tr>'+rows(eq)+'</table>':'')+
      '<p>Работы выполнены в полном объёме и в срок. Заказчик претензий по объёму, качеству и срокам не имеет.</p>'+
      '<div class="sig"><div>Исполнитель<div class="line"></div><div class="muted">'+E(j.assigned_master||'')+'</div></div>'+
      '<div>Заказчик<div class="line">'+(signSrc?'<img src="'+E(signSrc)+'" alt="Подпись заказчика">':'')+'</div><div class="muted">'+E((f.signature&&f.signature.signer)||j.clientName||'')+(f.signature?' · подписано '+dt(f.signature.at):'')+'</div></div></div>'+
      '<p style="margin-top:28px"><button onclick="print()">Печать</button></p></body></html>';
    w.document.open();w.document.write(html);w.document.close();
  }

  /* ── Telegram для мастера: уведомления о выездах ── */
  var BOT='KPpayment_bot',tgState=null;
  async function tgBanner(){
    var host=document.getElementById('page-schedule');if(!host||role()!=='master')return;
    var el=document.getElementById('fldTg');
    if(!tgState){var res=await sb.rpc('kp_tg_status',rpcAuthParams());tgState=ok(res)?res.data:{employee:false};}
    if(!tgState.employee){if(el)el.remove();return;}
    if(!el){el=document.createElement('div');el.id='fldTg';el.className='fld-tg';var hdr=host.querySelector('.page-header');host.insertBefore(el,hdr?hdr.nextSibling:host.firstChild);}
    el.innerHTML=tgState.linked?'<span>🔔 Уведомления о выездах приходят в Telegram</span><button class="fin-link" onclick="kpTgUnlink()">Отключить</button>'
      :'<span>Получайте в Telegram, когда вам назначают, переносят или отменяют выезд</span><button class="btn btn-primary btn-sm" onclick="kpTgLink()">Подключить Telegram</button>';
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
    kpFieldSign:sign,kpFieldSignClose:signClose,kpFieldSignClear:signClear,kpFieldSignSave:signSave,kpFieldSignDel:signDel,kpFieldAct:actDoc,
    kpTgLink:tgLink,kpTgUnlink:tgUnlink,kpTgBanner:tgBanner});
})();
