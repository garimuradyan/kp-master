/* Диск компании (шаг 3).
 * Файлы компании лежат на её диске, у нас — только пути. Директор подключает диск один раз.
 * Яндекс Диск: доступ только к папке «Приложения/КП Мастер» (scope cloud_api:disk.app_folder).
 * Тестовый диск (mock) — только на localhost: файлы хранятся в этом браузере, чтобы проверить интерфейс.
 */
(function(){
  // ID приложения из oauth.yandex.ru (одно на весь сервис, не на компанию).
  var YA_CLIENT_ID = '';
  var YA_API = 'https://cloud-api.yandex.net/v1/disk';
  var IS_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function E(s){return typeof esc==='function'?esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ok(res){return res&&!res.error&&res.data&&res.data.ok!==false;}
  function msg(res,d){return (res&&res.data&&res.data.message)||d;}
  function role(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return (r==='superadmin'||r==='director'||!r)?'director':r;}

  /* ── возврат с oauth.yandex.ru: #access_token=…&state=… ── */
  (function captureOAuth(){
    var h=location.hash||'';
    if(h.indexOf('access_token=')<0)return;
    var p={};h.slice(1).split('&').forEach(function(kv){var i=kv.indexOf('=');if(i>0)p[decodeURIComponent(kv.slice(0,i))]=decodeURIComponent(kv.slice(i+1));});
    try{
      var want=sessionStorage.getItem('kp_disk_state');
      if(p.state&&want&&p.state===want)sessionStorage.setItem('kp_disk_pending',JSON.stringify({token:p.access_token,expires:+p.expires_in||0}));
      sessionStorage.removeItem('kp_disk_state');
    }catch(e){}
    history.replaceState(null,'',location.pathname+location.search);
  })();
  (function finishOAuth(){
    var pend=null;try{pend=JSON.parse(sessionStorage.getItem('kp_disk_pending')||'null');}catch(e){}
    if(!pend)return;
    var tries=0,t=setInterval(async function(){
      if(++tries>120){clearInterval(t);return;}
      if(!window.sb||!window.currentKeyId||typeof rpcAuthParams!=='function')return;
      clearInterval(t);
      try{sessionStorage.removeItem('kp_disk_pending');}catch(e){}
      var login='';
      try{var r=await fetch(YA_API+'/',{headers:{Authorization:'OAuth '+pend.token}});if(r.ok){var j=await r.json();login=(j.user&&(j.user.login||j.user.display_name))||'';}}catch(e){}
      var res=await sb.rpc('kp_disk_connect',Object.assign(rpcAuthParams(),{p_provider:'yandex',p_token:pend.token,p_login:login,p_expires_in:pend.expires||null}));
      if(ok(res)){status=null;toast('Яндекс Диск подключён'+(login?': '+login:''),'success');renderCard();}
      else toast(msg(res,'Не удалось подключить диск'),'error');
    },500);
  })();

  /* ── состояние и токен ── */
  var status=null,tok=null;
  async function getStatus(force){
    if(status&&!force)return status;
    var res=await sb.rpc('kp_disk_status',rpcAuthParams());
    status=ok(res)?res.data:{connected:false,error:true};
    return status;
  }
  async function getToken(){
    if(tok)return tok;
    var res=await sb.rpc('kp_disk_token',rpcAuthParams());
    if(!ok(res))throw new Error(msg(res,'Диск компании не подключён'));
    tok={provider:res.data.provider,token:res.data.token};return tok;
  }
  function clean(name){return String(name||'файл').replace(/[\\\/:*?"<>|#%]+/g,'_').replace(/\s+/g,' ').trim().slice(0,120)||'файл';}

  /* ── Яндекс Диск ── */
  async function yaFetch(path,opt){
    var t=await getToken();
    var r=await fetch(YA_API+path,Object.assign({},opt,{headers:Object.assign({Authorization:'OAuth '+t.token},(opt&&opt.headers)||{})}));
    if(r.status===401){tok=null;throw new Error('Доступ к диску истёк. Директору нужно переподключить диск в настройках.');}
    return r;
  }
  var ya={
    mkdirs:async function(dir){
      var parts=dir.replace(/^app:\//,'').split('/').filter(Boolean),cur='app:';
      for(var i=0;i<parts.length;i++){cur+='/'+parts[i];var r=await yaFetch('/resources?path='+encodeURIComponent(cur),{method:'PUT'});if(!r.ok&&r.status!==409)throw new Error('Не удалось создать папку на диске');}
    },
    upload:async function(dir,name,blob){
      await ya.mkdirs(dir);
      var path=dir+'/'+name;
      var r=await yaFetch('/resources/upload?overwrite=false&path='+encodeURIComponent(path));
      if(r.status===409){path=dir+'/'+Date.now()+'_'+name;r=await yaFetch('/resources/upload?overwrite=false&path='+encodeURIComponent(path));}
      if(r.status===507)throw new Error('На диске компании закончилось место');
      if(!r.ok)throw new Error('Диск не принял файл');
      var up=await r.json();
      var put=await fetch(up.href,{method:'PUT',body:blob});
      if(!put.ok&&put.status!==201&&put.status!==202)throw new Error('Не удалось загрузить файл на диск');
      return path;
    },
    list:async function(dir){
      var r=await yaFetch('/resources?limit=500&sort=-created&fields=_embedded.items.name,_embedded.items.path,_embedded.items.type,_embedded.items.size,_embedded.items.created,_embedded.items.mime_type&path='+encodeURIComponent(dir));
      if(r.status===404)return [];
      if(!r.ok)throw new Error('Не удалось открыть папку на диске');
      var j=await r.json();
      return ((j._embedded&&j._embedded.items)||[]).map(function(x){return {name:x.name,path:x.path.replace(/^disk:\/Приложения\/[^\/]+/,'app:'),type:x.type==='dir'?'dir':'file',size:x.size||0,created:x.created,mime:x.mime_type||''};});
    },
    href:async function(path){
      var r=await yaFetch('/resources/download?path='+encodeURIComponent(path));
      if(!r.ok)throw new Error('Файл не найден на диске');
      return (await r.json()).href;
    },
    remove:async function(path){
      var r=await yaFetch('/resources?permanently=false&path='+encodeURIComponent(path),{method:'DELETE'});
      if(!r.ok&&r.status!==404)throw new Error('Не удалось удалить файл');
    }
  };

  /* ── тестовый диск в браузере (только localhost) ── */
  var mockDb=null;
  function idb(){
    if(mockDb)return mockDb;
    mockDb=new Promise(function(res,rej){var o=indexedDB.open('kp_mock_disk',1);o.onupgradeneeded=function(){o.result.createObjectStore('f',{keyPath:'path'});};o.onsuccess=function(){res(o.result);};o.onerror=function(){rej(o.error);};});
    return mockDb;
  }
  function tx(mode,fn){return idb().then(function(db){return new Promise(function(res,rej){var t=db.transaction('f',mode),s=t.objectStore('f'),out=fn(s);t.oncomplete=function(){res(out instanceof IDBRequest?out.result:out);};t.onerror=function(){rej(t.error);};});});}
  var hrefCache={};
  var mock={
    upload:async function(dir,name,blob){
      var path=dir+'/'+name;
      var ex=await tx('readonly',function(s){return s.get(path);});
      if(ex)path=dir+'/'+Date.now()+'_'+name;
      await tx('readwrite',function(s){s.put({path:path,dir:dir,name:path.split('/').pop(),size:blob.size,mime:blob.type||'',created:new Date().toISOString(),blob:blob});});
      return path;
    },
    list:async function(dir){
      var all=await tx('readonly',function(s){return s.getAll();});
      var dirs={},files=[];
      (all||[]).forEach(function(f){
        if(f.dir===dir)files.push({name:f.name,path:f.path,type:'file',size:f.size,created:f.created,mime:f.mime});
        else if(f.dir.indexOf(dir+'/')===0){var sub=f.dir.slice(dir.length+1).split('/')[0];dirs[sub]=dirs[sub]||f.created;}
      });
      return Object.keys(dirs).map(function(n){return {name:n,path:dir+'/'+n,type:'dir',created:dirs[n]};}).concat(files.sort(function(a,b){return String(b.created).localeCompare(String(a.created));}));
    },
    href:async function(path){
      if(hrefCache[path])return hrefCache[path];
      var f=await tx('readonly',function(s){return s.get(path);});
      if(!f)throw new Error('Файл не найден');
      return (hrefCache[path]=URL.createObjectURL(f.blob));
    },
    remove:async function(path){
      var all=await tx('readonly',function(s){return s.getAll();});
      await tx('readwrite',function(s){(all||[]).forEach(function(f){if(f.path===path||f.dir===path||f.dir.indexOf(path+'/')===0)s.delete(f.path);});});
    }
  };

  async function drv(){var t=await getToken();return t.provider==='mock'?mock:ya;}

  /* ── сжатие фото перед загрузкой ── */
  function compressImage(file,max,q){
    max=max||1600;q=q||0.82;
    if(!/^image\/(jpeg|png|webp|heic|heif)/i.test(file.type||''))return Promise.resolve(file);
    return new Promise(function(res){
      var url=URL.createObjectURL(file),img=new Image();
      img.onload=function(){
        var w=img.naturalWidth,h=img.naturalHeight,k=Math.min(1,max/Math.max(w,h));
        var c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function(b){res(b&&b.size<file.size?b:file);},'image/jpeg',q);
      };
      img.onerror=function(){URL.revokeObjectURL(url);res(file);};
      img.src=url;
    });
  }

  var api={
    status:getStatus,
    reset:function(){status=null;tok=null;},
    clean:clean,
    // папка клиента: «Клиенты/Иванов Иван — 8-903-000-00-00». Всё по клиенту лежит в одном месте.
    clientDir:function(name,phone){
      var d=String(phone||'').replace(/\D/g,'').slice(-10),ph=d.length===10?'8-'+d.slice(0,3)+'-'+d.slice(3,6)+'-'+d.slice(6,8)+'-'+d.slice(8):'';
      var n=clean(String(name||'').trim()||'Клиент');
      return 'app:/Клиенты/'+(ph&&n.indexOf(ph)<0?n+' — '+ph:n);
    },
    // папка сделки внутри клиента: «КП-123 ул. Примерная 1»
    dealDir:function(name,phone,num,addr){
      var t=(num?'КП-'+num:'Без КП')+(addr?' '+String(addr).replace(/[,.]+/g,' ').replace(/\s+/g,' ').trim().slice(0,60):'');
      return api.clientDir(name,phone)+'/'+clean(t);
    },
    compressImage:compressImage,
    upload:async function(dir,name,blob){return (await drv()).upload(dir,clean(name),blob);},
    list:async function(dir){dir=String(dir||'app:').replace(/\/+$/,'');var d=await drv();return d.list(d===ya&&dir==='app:'?'app:/':dir);},
    href:async function(path){return (await drv()).href(path);},
    remove:async function(path){return (await drv()).remove(path);},
    open:async function(path){
      var w=window.open('','_blank');
      try{var h=await api.href(path);if(w)w.location=h;else location.href=h;}
      catch(e){if(w)w.close();toast(e.message||'Не удалось открыть файл','error');}
    }
  };
  window.kpDisk=api;

  /* ── карточка «Диск компании» в настройках ── */
  var DISK_ICO='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10.5 4 3.5h8l2 7"/><rect x="2" y="10.5" width="12" height="3" rx="1"/><line x1="11" y1="12" x2="11.01" y2="12"/></svg>';
  async function renderCard(){
    var box=document.getElementById('diskCardBody');if(!box)return;
    box.innerHTML='<div class="fin-muted fin-small">Проверяю подключение…</div>';
    var s=await getStatus(true);
    var manage=s.can_manage;
    if(s.connected){
      var who=s.provider==='mock'?'Тестовый диск (только в этом браузере)':'Яндекс Диск'+(s.login?' · '+E(s.login):'');
      box.innerHTML='<div class="disk-state disk-on"><b>'+who+'</b><div class="fin-muted fin-small">Подключил '+E(s.connected_by||'')+(s.connected_at?' · '+new Date(s.connected_at).toLocaleDateString('ru-RU'):'')+'. Фото с выездов, подписи клиентов и раздел «Файлы» сохраняются в папку «Приложения / КП Мастер».</div></div>'+
        (manage?'<div class="fin-actions"><button class="btn btn-ghost btn-sm" onclick="navTo(\'files\')">Открыть файлы</button><button class="btn btn-ghost btn-sm" onclick="kpDiskDisconnect()">Отключить диск</button></div>':'');
      return;
    }
    if(!manage){box.innerHTML='<div class="disk-state">Диск компании не подключён. Подключить может директор или администратор.</div>';return;}
    box.innerHTML='<div class="disk-state">Диск не подключён. Фото с выездов и файлы сохранять некуда.</div>'+
      '<div class="fin-actions">'+(YA_CLIENT_ID?'<button class="btn btn-primary btn-sm" onclick="kpDiskConnectYandex()">Подключить Яндекс Диск</button>':'<span class="fin-muted fin-small">Подключение Яндекс Диска ещё не настроено в программе.</span>')+
      (IS_LOCAL?'<button class="btn btn-ghost btn-sm" onclick="kpDiskConnectMock()">Тестовый диск (только этот компьютер)</button>':'')+'</div>';
  }
  function connectYandex(){
    var st=Math.random().toString(36).slice(2)+Date.now().toString(36);
    try{sessionStorage.setItem('kp_disk_state',st);}catch(e){}
    location.href='https://oauth.yandex.ru/authorize?response_type=token&force_confirm=yes&client_id='+encodeURIComponent(YA_CLIENT_ID)+
      '&redirect_uri='+encodeURIComponent(location.origin+location.pathname)+'&state='+encodeURIComponent(st);
  }
  async function connectMock(){
    if(!IS_LOCAL)return;
    var res=await sb.rpc('kp_disk_connect',Object.assign(rpcAuthParams(),{p_provider:'mock',p_token:'mock-local',p_login:'этот браузер'}));
    if(ok(res)){api.reset();toast('Тестовый диск подключён','success');renderCard();}else toast(msg(res,'Ошибка'),'error');
  }
  async function disconnect(){
    if(!confirm('Отключить диск компании? Файлы на диске останутся, но сотрудники не смогут добавлять новые, пока диск не подключат снова.'))return;
    var res=await sb.rpc('kp_disk_disconnect',rpcAuthParams());
    if(ok(res)){api.reset();toast('Диск отключён','success');renderCard();}else toast(msg(res,'Ошибка'),'error');
  }

  /* ── раздел «Файлы» ── */
  var fDir='app:/Файлы';
  function fmtSize(n){return n>1048576?(n/1048576).toFixed(1)+' МБ':Math.max(1,Math.round((n||0)/1024))+' КБ';}
  function canDelete(){var r=role();return r==='director'||r==='admin'||r==='manager';}
  function crumbs(){
    var parts=fDir.replace(/^app:\/?/,'').split('/').filter(Boolean),acc='app:';
    return '<div class="disk-crumbs"><button class="fin-link" onclick="kpFilesGo(\'app:\')">Диск</button>'+parts.map(function(p){acc+='/'+p;return ' / <button class="fin-link" onclick="kpFilesGo(\''+E(acc).replace(/'/g,"\\'")+'\')">'+E(p)+'</button>';}).join('')+'</div>';
  }
  async function renderFiles(){
    var root=document.getElementById('filesRoot');if(!root)return;
    root.innerHTML='<div class="wh-empty">Загружаю…</div>';
    var s=await getStatus(true);
    if(!s.connected){
      root.innerHTML='<div class="wh-empty">Диск компании не подключён.'+(s.can_manage?' <button class="fin-link" onclick="navTo(\'settings\')">Подключить в настройках</button>':' Попросите директора подключить его в настройках.')+'</div>';return;
    }
    var items;
    try{items=await api.list(fDir);}catch(e){root.innerHTML='<div class="wh-empty">'+E(e.message)+'</div>';return;}
    var html='<div class="contacts-toolbar io-toolbar"><div class="contacts-toolbar-actions">'+crumbs()+
      '<button class="btn btn-primary btn-sm" onclick="document.getElementById(\'kpFilesInput\').click()">+ Загрузить</button>'+
      '<input type="file" id="kpFilesInput" multiple hidden onchange="kpFilesUpload(this.files);this.value=\'\'"/></div></div>';
    html+='<div class="res-card"><div class="res-table-wrap"><table class="wh-tbl disk-tbl"><thead><tr><th>Название</th><th class="ta-r">Размер</th><th>Добавлен</th><th></th></tr></thead><tbody>'+
      (items.length?items.map(function(x){
        var p=E(x.path).replace(/'/g,"\\'");
        return '<tr class="wh-row"><td>'+(x.type==='dir'?'<button class="fin-link" onclick="kpFilesGo(\''+p+'\')">' + kpIco('folder') + ' '+E(x.name)+'</button>':'<button class="fin-link" onclick="kpDisk.open(\''+p+'\')">'+E(x.name)+'</button>')+'</td>'+
          '<td class="ta-r">'+(x.type==='dir'?'':fmtSize(x.size))+'</td><td>'+(x.created?new Date(x.created).toLocaleDateString('ru-RU'):'')+'</td>'+
          '<td class="ta-r">'+(canDelete()?'<button class="fin-x" onclick="kpFilesDel(\''+p+'\')" aria-label="Удалить">×</button>':'')+'</td></tr>';
      }).join(''):'<tr><td colspan="4" class="wh-empty">Здесь пока пусто</td></tr>')+'</tbody></table></div></div>'+
      '<div class="fin-muted fin-small">Файлы хранятся на диске компании'+(s.provider==='yandex'?' (Яндекс Диск, папка «Приложения / КП Мастер»)':'')+'. Удалённые файлы попадают в корзину диска.</div>';
    root.innerHTML=html;
  }
  async function filesUpload(list){
    if(!list||!list.length)return;
    var n=0;
    for(var i=0;i<list.length;i++){
      var f=list[i];
      if(f.size>200*1048576){toast('«'+f.name+'» больше 200 МБ — пропущен','error');continue;}
      try{toast('Загружаю «'+f.name+'»…','success');await api.upload(fDir==='app:'?'app:/Файлы':fDir,f.name,f);n++;}
      catch(e){toast(e.message||'Ошибка загрузки','error');break;}
    }
    if(n)toast('Загружено файлов: '+n,'success');
    renderFiles();
  }
  async function filesDel(path){
    if(!confirm('Удалить «'+path.split('/').pop()+'»? Он попадёт в корзину диска.'))return;
    try{await api.remove(path);toast('Удалено','success');}catch(e){toast(e.message,'error');}
    renderFiles();
  }

  Object.assign(window,{kpDiskRenderCard:renderCard,kpDiskConnectYandex:connectYandex,kpDiskConnectMock:connectMock,kpDiskDisconnect:disconnect,
    renderFilesPage:renderFiles,kpFilesGo:function(d){fDir=d;renderFiles();},kpFilesUpload:filesUpload,kpFilesDel:filesDel,KP_DISK_ICO:DISK_ICO});
})();
