/* Тема, профиль в меню и прочие общие функции страницы — вынесено из index.html (пункт 15в, 16.12.2026: встроенные <script> запрещены правилом страницы). LF. */
function toggleTheme(){
  var t=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
  document.documentElement.setAttribute('data-theme',t);
  localStorage.setItem('kpmaster-theme',t);
  var lbl=document.getElementById('sidebarThemeLabel');
  if(lbl)lbl.textContent=t==='dark'?'Светлая тема':'Тёмная тема';
}
function updateSidebarProfile(){
  var ROLE_LABELS_S={director:'Директор',admin:'Администратор',manager:'Менеджер',accountant:'Бухгалтер',master:'Мастер',warehouse:'Складовщик'};
  var name='',role='director';
  if(typeof currentEmployeeData!=='undefined'&&currentEmployeeData){
    name=currentEmployeeData.name||'';role=currentEmployeeData.role||'manager';
  } else if(typeof currentKeyData!=='undefined'&&currentKeyData){
    name=currentKeyData.master_name||'';role='director';
  }
  var initials=(name||'').trim().split(/\s+/).slice(0,2).map(function(w){return w[0]||'';}).join('').toUpperCase()||'??';
  var el=document.getElementById('sidebarAvatar');if(el)el.textContent=initials;
  var en=document.getElementById('sidebarProfileName');if(en)en.textContent=name||ROLE_LABELS_S[role]||role;
  var er=document.getElementById('sidebarProfileRole');if(er)er.textContent=ROLE_LABELS_S[role]||role;
}
function toggleProfileMenu(){
  var menu=document.getElementById('sidebarProfileMenu');
  var profile=document.getElementById('sidebarProfile');
  if(!menu)return;
  var open=menu.style.display==='none';
  menu.style.display=open?'':'none';
  if(profile)profile.classList.toggle('open',open);
  if(open){
    document.addEventListener('click',function closeMenu(e){
      if(!document.getElementById('sidebarProfile').contains(e.target)){
        menu.style.display='none';
        if(profile)profile.classList.remove('open');
        document.removeEventListener('click',closeMenu);
      }
    });
  }
}
function toggleSidebar(){
  var s=document.getElementById('appSidebar');
  var o=document.getElementById('sidebarOverlay');
  if(!s)return;
  var open=s.classList.toggle('open');
  if(o)o.classList.toggle('open',open);
  document.body.classList.toggle('sidebar-open',open);
}
function closeSidebar(){
  var s=document.getElementById('appSidebar');
  var o=document.getElementById('sidebarOverlay');
  if(s)s.classList.remove('open');
  if(o)o.classList.remove('open');
  document.body.classList.remove('sidebar-open');
}
function navTo(page){
  var bnav=document.getElementById('bnav-'+page);
  if(typeof showPage==='function') showPage(page, bnav||null);
  document.querySelectorAll('.sidebar-nav-item').forEach(function(el){el.classList.remove('active')});
  var active=document.querySelector('.sidebar-nav-item[data-page="'+page+'"]');
  if(active)active.classList.add('active');
  closeSidebar();
  if(page==='dashboard')renderDashboard();
  if(page==='analytics'&&typeof renderAnalyticsPage==='function')renderAnalyticsPage();
  if(page==='tasks'&&typeof renderTasksPage==='function')renderTasksPage();
  if(page==='kanban'&&typeof renderKanbanPage==='function')renderKanbanPage();
  if(page==='files'&&typeof renderFilesPage==='function')renderFilesPage();
  if(page==='calls'&&typeof renderCallsPage==='function')renderCallsPage();
  if(page==='chats'&&typeof renderChatsPage==='function')renderChatsPage();
}
function renderDashboard(){
  if(typeof historyData==='undefined')return;
  var clients=new Set(historyData.map(function(h){return(h.clientName||'').trim()}).filter(Boolean));
  var budget=historyData.reduce(function(s,h){return s+(parseFloat(h.total)||0);},0);
  var addrs=new Set(historyData.map(function(h){return h.client&&h.client.addr?h.client.addr.trim():''}).filter(Boolean));
  var svcs=new Set();
  historyData.forEach(function(h){if(h.services)h.services.forEach(function(s){if(s&&s.name)svcs.add(s.name);});});
  var setEl=function(id,v){var e=document.getElementById(id);if(e)e.textContent=v;};
  var fmt2=typeof fmt==='function'?fmt:function(n){return Number(n).toLocaleString('ru-RU')+' ₽';};
  var esc2=typeof esc==='function'?esc:function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');};
  setEl('dash-clients',clients.size);
  setEl('dash-budget',fmt2(budget));
  setEl('dash-addresses',addrs.size);
  setEl('dash-services',svcs.size);

  // ── Помесячная таблица ───────────────────────────────────────
  var _MN=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  var monthMap={};
  historyData.forEach(function(h){
    var d=h.date||h.created_at||'';
    var m=null,y=null;
    if(d){
      var parts=d.split(/[.\-\/]/);
      if(parts.length>=3){
        // формат DD.MM.YYYY или YYYY-MM-DD
        if(parts[0].length===4){y=parseInt(parts[0]);m=parseInt(parts[1])-1;}
        else{y=parseInt(parts[2]);m=parseInt(parts[1])-1;}
      }
    }
    if(m===null||m<0||m>11||!y)return;
    var key=y+'-'+(m<9?'0':'')+(m+1);
    if(!monthMap[key])monthMap[key]={y:y,m:m,count:0,sum:0,clients:new Set()};
    monthMap[key].count++;
    monthMap[key].sum+=parseFloat(h.total)||0;
    if(h.clientName)monthMap[key].clients.add((h.clientName||'').trim());
  });
  var months=Object.keys(monthMap).sort().reverse(); // новые сверху
  var nowY=new Date().getFullYear();
  var yearEl=document.getElementById('dashMonthYear');
  if(yearEl)yearEl.textContent=months.length?months[0].split('-')[0]+' — '+months[months.length-1].split('-')[0]:'';
  var mt=document.getElementById('dashMonthTable');
  if(!mt)return;
  if(!months.length){mt.innerHTML='<div style="color:var(--text3);font-size:14px;padding:4px 0">Нет данных</div>';}
  else{
    var rows=months.map(function(key){
      var r=monthMap[key];
      var avg=r.count?Math.round(r.sum/r.count):0;
      var isCur=(r.y===new Date().getFullYear()&&r.m===new Date().getMonth());
      return'<tr'+(isCur?' class="dash-month-cur"':'')+'>'
        +'<td><b>'+_MN[r.m]+'</b> <span style="color:var(--text3);font-size:12px">'+r.y+'</span></td>'
        +'<td style="text-align:center">'+r.count+'</td>'
        +'<td style="text-align:center">'+r.clients.size+'</td>'
        +'<td style="text-align:right">'+fmt2(r.sum)+'</td>'
        +'<td style="text-align:right;color:var(--text3)">'+fmt2(avg)+'</td>'
        +'</tr>';
    }).join('');
    mt.innerHTML='<table class="dash-table"><thead><tr>'
      +'<th>Месяц</th><th style="text-align:center">КП</th><th style="text-align:center">Клиентов</th><th style="text-align:right">Сумма</th><th style="text-align:right">Ср. чек</th>'
      +'</tr></thead><tbody>'+rows+'</tbody></table>';
  }

  // ── Последние КП ─────────────────────────────────────────────
  var list=document.getElementById('dashRecentList');
  if(!list)return;
  var last5=historyData.slice(0,5);
  if(!last5.length){list.innerHTML='<div style="color:var(--text3);font-size:14px;padding:4px 0">История пуста</div>';return;}
  list.innerHTML='<table class="dash-table"><thead><tr><th>Клиент</th><th>Дата</th><th>Услуг</th><th>Сумма</th></tr></thead><tbody>'+
    last5.map(function(h){
      return'<tr><td>'+esc2(h.clientName||'—')+'</td><td>'+esc2(h.date||'—')+'</td><td>'+esc2(h.servicesCount||0)+'</td><td>'+fmt2(h.total)+'</td></tr>';
    }).join('')+'</tbody></table>';
}
function applyAdBanner(txt,url){
  txt=(txt||'').trim();url=(url||'').trim();
  var strip=document.getElementById('adStrip');
  if(!strip)return;
  if(url){
    strip.innerHTML='<img src="'+url+'" style="max-height:72px;max-width:100%;border-radius:6px;object-fit:contain" data-kp-error="this.style.display=\'none\'">'+(txt?'<span style="margin-left:12px;font-size:13px">'+txt+'</span>':'');
    strip.style.display='flex';
  }else if(txt){
    strip.textContent=txt;strip.style.display='flex';
  }else{
    strip.innerHTML='';strip.style.display='none';
  }
  var prev=document.getElementById('adBannerPreview');
  var prevStrip=document.getElementById('adBannerPreviewStrip');
  if(prev&&prevStrip){
    if(url){prevStrip.innerHTML='<img src="'+url+'" style="max-height:72px;max-width:100%;border-radius:6px;object-fit:contain">'+(txt?'<span style="margin-left:12px;font-size:13px">'+txt+'</span>':'');}
    else if(txt){prevStrip.textContent=txt;}
    else{prevStrip.innerHTML='';}
    prev.style.display=(txt||url)?'block':'none';
  }
}
async function loadAdBanner(){
  if(!window.sb)return;
  try{
    var res=await window.sb.rpc('kp_get_banner');
    if(res&&res.data){
      var d=res.data;applyAdBanner(d.text,d.url);
      var inpT=document.getElementById('adBannerInput');if(inpT)inpT.value=d.text||'';
      var inpU=document.getElementById('adBannerUrl');if(inpU)inpU.value=d.url||'';
    }
  }catch(e){console.warn('Banner load error',e);}
}
async function saveAdBanner(){
  if(!window.sb){if(typeof toast==='function')toast('Supabase не готов','error');return;}
  var txt=(document.getElementById('adBannerInput')||{}).value||'';
  var url=(document.getElementById('adBannerUrl')||{}).value||'';
  txt=txt.trim();url=url.trim();
  var args=Object.assign(typeof rpcAuthParams==='function'?rpcAuthParams():{},{p_banner_text:txt,p_banner_url:url});
  try{
    var res=await window.sb.rpc('kp_save_banner',args);
    if(res&&res.data&&res.data.ok===false){if(typeof toast==='function')toast(res.data.message||'Ошибка','error');return;}
    applyAdBanner(txt,url);
    if(typeof toast==='function')toast((txt||url)?'Баннер сохранён':'Баннер скрыт','success');
  }catch(e){if(typeof toast==='function')toast('Ошибка сохранения','error');console.error(e);}
}
async function clearAdBanner(){
  var inpT=document.getElementById('adBannerInput');var inpU=document.getElementById('adBannerUrl');
  if(inpT)inpT.value='';if(inpU)inpU.value='';
  if(!window.sb)return;
  var args=Object.assign(typeof rpcAuthParams==='function'?rpcAuthParams():{},{p_banner_text:'',p_banner_url:''});
  try{await window.sb.rpc('kp_save_banner',args);}catch(e){console.error(e);}
  applyAdBanner('','');
  if(typeof toast==='function')toast('Баннер скрыт','success');
}
function filterModalItems(q){
  var list=document.getElementById('modalPriceList');
  if(!list)return;
  var val=(q||'').trim().toLowerCase();
  Array.from(list.children).forEach(function(el){
    var match=!val||el.textContent.toLowerCase().indexOf(val)!==-1;
    el.classList.toggle('modal-item-hidden',!match);
  });
}
document.addEventListener('DOMContentLoaded',function(){
  var adminBtn=document.getElementById('bnav-admin');
  var sidebarAdminBtn=document.getElementById('sidebar-bnav-admin');
  if(adminBtn&&sidebarAdminBtn){
    var obs=new MutationObserver(function(){
      sidebarAdminBtn.style.display=adminBtn.style.display;
    });
    obs.observe(adminBtn,{attributes:true,attributeFilter:['style']});
  }
  [['deals','sidebar-bnav-deals'],['master','sidebar-bnav-master'],['accountant','sidebar-bnav-accountant'],['warehouse','sidebar-bnav-warehouse'],['employees','sidebar-bnav-employees']].forEach(function(pair){
    var src=document.getElementById('bnav-'+pair[0]);
    var dst=document.getElementById(pair[1]);
    if(src&&dst){
      new MutationObserver(function(){dst.style.display=src.style.display;}).observe(src,{attributes:true,attributeFilter:['style']});
    }
  });
  var appWrap=document.getElementById('appWrap');
  if(appWrap){
    var appObs=new MutationObserver(function(){
      if(appWrap.style.display!=='none')loadAdBanner();
    });
    appObs.observe(appWrap,{attributes:true,attributeFilter:['style']});
  }
  var priceList=document.getElementById('modalPriceList');
  if(priceList){
    var searchObs=new MutationObserver(function(){
      var inp=document.getElementById('modalSearchInput');
      if(inp)inp.value='';
    });
    searchObs.observe(priceList,{childList:true});
  }
});
