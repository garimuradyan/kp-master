
window.KP_APP_VERSION='v111-reload-same-page|v76-v74-plus-clear-contract-names';
var SURL='https://jjfkkvjkjnenwyuiznzv.supabase.co';
var SKEY='sb_publishable_GH0SGWZlueuHL_jWB4zY5Q_Z8BXdfpI';
// Открыт локально (localhost) — работаем с тестовой базой, а не с рабочей
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)){
  SURL='https://shwqnjnojvfpllsqrzph.supabase.co';
  SKEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNod3Fuam5vanZmcGxsc3FyenBoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMzkwMTQsImV4cCI6MjExMTYxNTAxNH0.RoLCcoQ5G6g8FyNihzPEYhLZhFg7ttm5aDPwGp9328U';
}
// Журнал ошибок: необработанные ошибки уходят боту, он пишет их в базу и уведомляет владельца
(function(){
  var URL_='https://late-wildflower-7e0e.gari1998vedimail-ru.workers.dev/log-error',sent=0,seen={};
  var IGNORE=/^(Script error\.?|ResizeObserver loop)/;
  function report(msg,src,line,stack){
    try{
      msg=String(msg||'');if(!msg||IGNORE.test(msg)||sent>=5)return;
      var k=msg+'|'+src+'|'+line;if(seen[k])return;seen[k]=1;sent++;
      var act=document.querySelector('.page.active');
      var body={message:msg.slice(0,500),source:String(src||'').split('/').pop().split('?')[0].slice(0,200),line:String(line||''),
        stack:String(stack||'').slice(0,2000),page:act?act.id.replace('page-',''):'',
        role:(typeof currentKeyData!=='undefined'&&currentKeyData&&typeof getCrmRole==='function')?getCrmRole():'',
        company_id:(typeof currentKeyId!=='undefined'&&currentKeyId)?String(currentKeyId):'',
        app_version:window.KP_APP_VERSION||'',user_agent:navigator.userAgent,url:location.origin+location.pathname};
      fetch(URL_,{method:'POST',mode:'no-cors',keepalive:true,body:JSON.stringify(body)}).catch(function(){});
    }catch(e){}
  }
  window.addEventListener('error',function(e){if(e&&e.message)report(e.message,e.filename,e.lineno,e.error&&e.error.stack);});
  window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;report((r&&r.message)||String(r),'','',r&&r.stack);});
  window.kpReportError=report;
})();
var sb=null;
if(window.kpDeviceInit)window.kpDeviceInit(SURL,SKEY);   // подпись запросов ключом устройства (device.js)
try{
  if(window.supabase&&window.supabase.createClient){sb=window.supabase.createClient(SURL,SKEY);}
}catch(e){console.error('Supabase init error',e);}
if(sb) window.sb=sb;
var currentKeyId=null,currentKeyData=null,currentEmployeeData=null;
var services=[],equipment=[],extraStages=[],priceItems=[],equipmentItems=[],settings={},historyData=[],contactsData=[],teamData=[],logoDataURL=null,quotePhotos=[];
var MAX_PHOTOS=6,MAX_PHOTO_MB=5;
var ALLOWED_TYPES=['image/jpeg','image/jpg','image/png','image/webp'];

function getStoredKey(){return localStorage.getItem('kp_access_key')||'';}
function rpcAuthParams(){return{p_key_id:currentKeyId,p_key:getStoredKey(),p_device_id:getDeviceId()};}
function rpcFailed(res){return res&&res.data&&res.data.ok===false;}
function rpcMsg(res,def){return(res&&res.data&&res.data.message)||(res&&res.error&&res.error.message)||def||'Ошибка';}


function daysLeft(exp){if(!exp)return 0;return Math.max(0,Math.ceil((new Date(exp)-new Date())/(864e5)));}

// ── Custom App Dialogs (replace browser confirm/prompt) ──────────────────
var _appConfirmCb=null,_appPromptCb=null;
function appConfirm(message,onOk,okLabel){
  var el=document.getElementById('appConfirmMsg');
  var btn=document.getElementById('appConfirmOkBtn');
  if(!el||!btn)return onOk&&onOk();
  el.textContent=message;
  btn.textContent=okLabel||'Подтвердить';
  _appConfirmCb=onOk;
  document.getElementById('appConfirmOverlay').classList.add('visible');
  setTimeout(function(){btn.focus();},60);
}
function appDialogCancel(){
  document.getElementById('appConfirmOverlay').classList.remove('visible');
  _appConfirmCb=null;
}
function appDialogOk(){
  document.getElementById('appConfirmOverlay').classList.remove('visible');
  var cb=_appConfirmCb;_appConfirmCb=null;
  if(cb)cb();
}
function appPrompt(label,onOk,defaultVal){
  var inp=document.getElementById('appPromptInput');
  var title=document.getElementById('appPromptTitle');
  if(!inp)return;
  if(title)title.textContent=label;
  inp.value=defaultVal||'';
  _appPromptCb=onOk;
  document.getElementById('appPromptOverlay').classList.add('visible');
  setTimeout(function(){inp.focus();inp.select();},60);
}
function appPromptCancel(){
  document.getElementById('appPromptOverlay').classList.remove('visible');
  _appPromptCb=null;
}
function appPromptOk(){
  document.getElementById('appPromptOverlay').classList.remove('visible');
  var val=document.getElementById('appPromptInput').value;
  var cb=_appPromptCb;_appPromptCb=null;
  if(cb)cb(val);
}
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){
    var co=document.getElementById('appConfirmOverlay');
    var po=document.getElementById('appPromptOverlay');
    if(co&&co.classList.contains('visible'))appDialogCancel();
    else if(po&&po.classList.contains('visible'))appPromptCancel();
  }
  if(e.key==='Enter'){
    var po=document.getElementById('appPromptOverlay');
    if(po&&po.classList.contains('visible'))appPromptOk();
  }
});

function getDeviceId(){
  var id=localStorage.getItem('kp_device_id');
  if(!id){id='dev_'+Math.random().toString(36).substr(2,9)+'_'+Date.now().toString(36);localStorage.setItem('kp_device_id',id);}
  return id;
}

window.addEventListener('DOMContentLoaded',function(){
  try{
    showPublicLanding();
    var empId=localStorage.getItem('kp_employee_id');
    if(empId){
      verifyEmployeeSession(empId,true);
    } else {
      var sk=localStorage.getItem('kp_access_key'),sid=localStorage.getItem('kp_key_id');
      if(sk&&sid) verifyKey(sk,parseInt(sid,10),true);
    }
    var keyInput=document.getElementById('keyInput');
    if(keyInput) keyInput.addEventListener('keydown',function(e){if(e.key==='Enter')doLogin();});
    var priceModal=document.getElementById('priceModal');
    if(priceModal) priceModal.addEventListener('click',function(e){if(e.target===this)closeModal();});
    var photoUrlInput=document.getElementById('photoUrlInput');
    if(photoUrlInput) photoUrlInput.addEventListener('keydown',function(e){if(e.key==='Enter')loadPhotoFromUrl();});
    if(typeof setupSignaturePad==='function') setupSignaturePad();
    var contractBody=document.getElementById('s-contract-body');
    if(contractBody && window.KP_DEFAULT_CONTRACT_BODY) contractBody.value=window.KP_DEFAULT_CONTRACT_BODY;
    var supplyContractBody=document.getElementById('s-supply-contract-body');
    if(supplyContractBody && window.KP_DEFAULT_SUPPLY_CONTRACT_BODY) supplyContractBody.value=window.KP_DEFAULT_SUPPLY_CONTRACT_BODY;
    var contractBodyB2B=document.getElementById('s-contract-body-b2b');
    if(contractBodyB2B && window.KP_DEFAULT_CONTRACT_BODY_B2B) contractBodyB2B.value=window.KP_DEFAULT_CONTRACT_BODY_B2B;
    if(typeof initPhoneMasks==='function') initPhoneMasks();
    window._kpBooted=true;
    if(!empId&&!(localStorage.getItem('kp_access_key')&&localStorage.getItem('kp_key_id')))kpRestoringOff();
    // сообщение, оставленное перед перезагрузкой при выходе («Вход закрыт или истёк…»)
    try{var am=sessionStorage.getItem('kp_auth_msg');if(am){sessionStorage.removeItem('kp_auth_msg');setAuthMsg(am,'var(--text2)');}}catch(e){}
  }catch(e){
    kpRestoringOff();
    console.error('Init error',e);
    setAuthMsg('Ошибка загрузки приложения. Обновите страницу.');
  }
});


// вход сохранён — пока проверяем его, вместо экрана входа крутится загрузка (класс ставит index.html)
function kpRestoringOff(){document.documentElement.classList.remove('kp-restoring');}
setTimeout(kpRestoringOff,15000);
function isLoggedIn(){
  return !!(currentKeyId && currentKeyData && currentKeyData.id);
}
function showPublicLanding(){
  var a=document.getElementById('authWrap');
  var p=document.getElementById('publicAboutWrap');
  var app=document.getElementById('appWrap');
  if(a)a.style.display='flex';
  if(p)p.style.display='block';
  if(app)app.style.display='none';
  if(window._kpBooted)kpRestoringOff();
}
function hidePublicLanding(){
  var p=document.getElementById('publicAboutWrap');
  if(p)p.style.display='none';
}
function scrollToLogin(){
  var el=document.getElementById('authWrap');
  if(el)el.scrollIntoView({behavior:'smooth',block:'start'});
}

async function doLogin(){
  try{
    var input=document.getElementById('keyInput');
    var key=(input?input.value:'').trim();
    if(!key){setAuthMsg('Введите ключ доступа');return;}
    if(!sb){setAuthMsg('Ошибка соединения. Обновите страницу и попробуйте снова.');return;}
    setAuthMsg('Проверяю...','var(--text2)');
    var res=await sb.rpc('kp_login',{p_key:key,p_device_id:getDeviceId()});
    if(res.data&&res.data.expired&&typeof kpAccessExpired==='function'){setAuthMsg('');kpAccessExpired(res.data);return;}
    if(res.data&&res.data.device&&typeof kpDeviceBusy==='function'){setAuthMsg('');kpDeviceBusy(res.data,doLogin);return;}
    if(res.error||rpcFailed(res)){console.error('kp_login response',res);setAuthMsg(rpcMsg(res,'Ключ не найден'));return;}
    var data=res.data&&res.data.key_data;
    if(!data||!data.id){setAuthMsg('Ошибка входа. Данные ключа не получены.');return;}
    localStorage.setItem('kp_access_key',key);
    localStorage.setItem('kp_key_id',data.id);
    currentKeyId=data.id;currentKeyData=data;
    showApp();
  }catch(e){
    console.error('Login error',e);
    setAuthMsg('Ошибка входа. Попробуйте обновить страницу.');
  }
}

async function verifyKey(key,keyId,silent){
  if(!sb){kpRestoringOff();if(!silent)setAuthMsg('Ошибка соединения. Обновите страницу.');return;}
  var res;
  try{res=await sb.rpc('kp_verify',{p_key:key,p_key_id:keyId,p_device_id:getDeviceId()});}
  catch(e){console.error('Verify error',e);kpRestoringOff();if(!silent)setAuthMsg('Ошибка проверки ключа');return;}
  if(res.error||rpcFailed(res)){
    showPublicLanding();
    if(res.error&&!(res.status>0))setAuthMsg('Нет связи с сервером. Проверьте интернет и обновите страницу.');
    else if(!silent||(res.data&&res.data.device)){setAuthMsg(rpcMsg(res,'Ошибка входа'));}
    return;
  }
  var data=res.data.key_data;
  currentKeyId=data.id;currentKeyData=data;
  showApp();
}

function setAuthMsg(msg,color){
  kpRestoringOff();
  var el=document.getElementById('authMsg');
  el.textContent=msg;el.style.color=color||'var(--danger)';
}

// Выход. В конце страница перезагружается: все разделы (оплаты, каталог, склад, чаты, закупки…) гарантированно
// забывают данные прошлого входа — следующий пользователь на этом устройстве увидит только своё.
function doLogout(msg){
  try{sessionStorage.removeItem('kp_page');if(msg)sessionStorage.setItem('kp_auth_msg',msg);}catch(e){}
  var bye=null;
  if(currentEmployeeData&&sb){try{bye=sb.rpc('kp_logout_session',rpcAuthParams());}catch(e){}}
  if(demoTimer){clearInterval(demoTimer);demoTimer=null;}
  localStorage.removeItem('kp_access_key');localStorage.removeItem('kp_key_id');
  localStorage.removeItem('kp_employee_id');localStorage.removeItem('kp_crm_role');
  currentKeyId=null;currentKeyData=null;currentEmployeeData=null;
  _kpQuotesRun++;window.kpQuotesLoading=false;
  _whItems=null;_whLoadRun++;
  _clearLocalCopies();if(typeof window.kpScheduleReset==='function')window.kpScheduleReset();
  window.kpDataReady=false;services=[];equipment=[];priceItems=[];equipmentItems=[];settings={};historyData=[];contactsData=[];teamData=[];logoDataURL=null;quotePhotos=[];
  showPublicLanding();
  document.getElementById('keyInput').value='';
  var eli=document.getElementById('empLoginInput');if(eli)eli.value='';
  var epi=document.getElementById('empPassInput');if(epi)epi.value='';
  setAuthMsg('');
  toggleAuthMode('key');
  window.scrollTo({top:0,left:0,behavior:'instant'});
  var go=function(){location.reload();},t=setTimeout(go,2000);
  if(bye&&bye.then)bye.then(function(){clearTimeout(t);go();},function(){clearTimeout(t);go();});else{clearTimeout(t);go();}
}

var demoTimer = null;

function showApp(){
  kpRestoringOff();
  hidePublicLanding();
  document.getElementById('authWrap').style.display='none';
  document.getElementById('appWrap').style.display='block';
  if(currentKeyData){
    var displayName=currentEmployeeData?currentEmployeeData.name:(currentKeyData.master_name||'');
    document.getElementById('masterName').textContent=displayName;
    // Счётчик дней — только директор (ключ), не сотрудник
    var dc=document.getElementById('daysCounter');
    if(dc){
      if(!currentEmployeeData&&!currentKeyData.is_admin){
        var dl=daysLeft(currentKeyData.expires_at);
        dc.style.display='';dc.textContent=dl+' дн.';dc.style.color=dl<=3?'var(--danger)':'var(--success)';
      } else {
        dc.style.display='none';
      }
    }
    if(currentKeyData.is_admin){
      document.getElementById('bnav-admin').style.display='';
    }
  }
  initRoleNav();
  // после входа — стартовый раздел роли: «Главная», а у кого её нет — свой рабочий раздел (склад, график…);
  // обновили страницу — остаёмся в том же разделе (запомнен на эту вкладку)
  var _fp=kpFirstAllowedPage(),_sp='';try{_sp=sessionStorage.getItem('kp_page')||'';}catch(e){}
  if(_sp&&document.getElementById('page-'+_sp)&&kpPageAllowed(_sp))_fp=_sp;
  if(typeof navTo==='function')navTo(_fp);else showPage(_fp,document.getElementById('bnav-'+_fp));
  if(typeof updateSidebarProfile==='function')updateSidebarProfile();
  loadUserData();
}

// Копий данных на устройстве не храним (решение владельца 09.12.2026): потерянный телефон не должен уносить базу клиентов.
// Пропала связь, когда программа уже открыта — остаётся на экране то, что уже загружено.
function _clearLocalCopies(){
  try{Object.keys(localStorage).forEach(function(k){if(/^kp_(offline|schedule)_/.test(k))localStorage.removeItem(k);});}catch(e){}
}
function _saveOfflineCache(){_clearLocalCopies();}   // старые копии прошлых версий — удалить

function _showOfflineBanner(show,text){
  var b=document.getElementById('offlineBanner');
  if(!b){
    b=document.createElement('div');
    b.id='offlineBanner';b.setAttribute('role','status');
    b.style.cssText='position:fixed;top:0;left:0;right:0;z-index:9998;background:#f59e0b;color:#fff;font-size:12px;font-weight:600;text-align:center;padding:5px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 10px;overflow-wrap:anywhere';
    b.innerHTML='<span></span><button type="button" style="border:1px solid #fff;background:transparent;color:#fff;border-radius:999px;padding:2px 10px;font:inherit;cursor:pointer">Повторить</button>';
    b.querySelector('button').onclick=function(){loadUserData();};
    document.body.prepend(b);
  }
  if(text)b.querySelector('span').textContent=text;
  b.style.display=show?'flex':'none';
}
// связь вернулась — подтянуть свежие данные
window.addEventListener('online',function(){var b=document.getElementById('offlineBanner');if(b&&b.style.display!=='none'&&isLoggedIn())loadUserData();});

// Возвращает SVG значок торта если у сотрудника ДР сегодня или завтра
function _empCakeHtml(name){
  if(!name||!teamData||!teamData.length)return'';
  var emp=teamData.find(function(e){return e.name&&e.name.trim()===name.trim()&&e.birthday;});
  if(!emp||!emp.birthday)return'';
  var bp=String(emp.birthday).split('-');if(bp.length<3)return'';
  var bm=parseInt(bp[1],10)-1,bd=parseInt(bp[2],10);
  var now=new Date();now.setHours(0,0,0,0);
  var tom=new Date(now);tom.setDate(tom.getDate()+1);
  var isToday=(now.getMonth()===bm&&now.getDate()===bd);
  var isTom=(tom.getMonth()===bm&&tom.getDate()===bd);
  if(!isToday&&!isTom)return'';
  var clr=isToday?'#a855f7':'#f59e0b';
  var title=isToday?'День рождения сегодня!':'День рождения завтра';
  return'<svg title="'+title+'" style="vertical-align:middle;margin-left:5px;cursor:default" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="'+clr+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2z"/><path d="M16 11V9a4 4 0 0 0-8 0v2"/><line x1="12" y1="11" x2="12" y2="21"/><path d="M8 7c0-1 .5-2 1.5-2.5S12 3 12 2c0 1-.5 2-1.5 2.5S8 6 8 7z"/></svg>';
}

function _applyUserData(d){
  settings=d.settings||{};applySettings();
  priceItems=(Array.isArray(d.price_items)&&d.price_items.length)?d.price_items:defaultPrices();
  equipmentItems=(settings&&Array.isArray(settings.equipmentItems)&&settings.equipmentItems.length)?settings.equipmentItems:defaultEquipmentItems();
  renderPriceList();renderEquipmentList();
  historyData=d.quotes||[];
  updateHistoryBadge();
  contactsData=d.contacts||[];
  teamData=d.team||[];
  renderContacts();
  if(typeof window.setScheduleJobsFromServer==='function'){
    window.setScheduleJobsFromServer(d.schedule_jobs||d.schedule||[]);
  }
  renderServices();renderEquipment();
  applyRoleDataFilters();
  if(typeof loadCatalogFromServer==='function')loadCatalogFromServer(true);
  // данные пришли — перерисовать открытую «Главную» (её открывают сразу после входа)
  if(typeof window.kpStatRefresh==='function')try{window.kpStatRefresh();}catch(e){}
}

// Действует ли ещё вход: true — да, false — сервер ответил «нет», null — связи нет
async function _kpSessionAlive(){
  var tok=getStoredKey()||'',r;
  try{
    r=tok.indexOf('S-')===0?await sb.rpc('kp_verify_session',{p_key_id:currentKeyId,p_key:tok,p_device_id:getDeviceId()})
                         :await sb.rpc('kp_verify',{p_key:tok,p_key_id:currentKeyId,p_device_id:getDeviceId()});
  }catch(e){return null;}
  if(!r||(r.error&&!(r.status>0)))return null;
  return !(r.error||rpcFailed(r));
}

async function loadUserData(){
  if(!isLoggedIn()){showPublicLanding();toast('Введите ключ доступа','error');return;}
  if(!currentKeyId)return;

  var res=await sb.rpc('kp_get_user_data',Object.assign(rpcAuthParams(),{p_quotes_limit:KP_QUOTES_FIRST}));
  if(res.error||rpcFailed(res)){
    // Сервер ответил отказом (сессия закрыта, доступ отозван, нет прав) — копию не показываем
    if(res.status>0||rpcFailed(res)){
      var alive=await _kpSessionAlive();
      if(alive===false){doLogout('Вход закрыт или истёк. Войдите заново.');return;}
      toast(rpcMsg(res,'Ошибка загрузки данных'),'error');
      return;
    }
    // Связи нет (запрос не дошёл до сервера): что уже загружено — остаётся на экране, копий с устройства не берём
    var had=(historyData&&historyData.length)||(window.getScheduleJobs&&getScheduleJobs().length);
    _showOfflineBanner(true,had?'Нет связи — показаны данные, загруженные ранее. Сохранить изменения сейчас нельзя.':'Нет связи — данные не загружены. Проверьте интернет.');
    return;
  }
  _showOfflineBanner(false);_clearLocalCopies();
  var prev=(historyData||[]).slice();
  _applyUserData(res.data);window.kpDataReady=true;
  loadTasksFromServer();loadWarehouseFromServer();
  var total=+res.data.quotes_total||0;
  if(total>historyData.length){
    // повторная загрузка: пока свежие догружаются, остаются видны прежние сделки (потом заменяются свежими)
    var seen={},old=new Set();historyData.forEach(function(h){seen[h.id]=1;});
    prev.forEach(function(h){if(!seen[h.id]){historyData.push(h);old.add(h);}});
    if(old.size)kpRefreshAfterQuotes();
    kpLoadRestQuotes(res.data,total,old);
  }else{_kpQuotesRun++;window.kpQuotesLoading=false;_saveOfflineCache(res.data);}
}

// Большая база: при входе база отдаёт последние KP_QUOTES_FIRST сделок — программа сразу готова к работе,
// остальные догружаются в фоне порциями по KP_QUOTES_PAGE и добавляются в historyData; потом открытый раздел пересчитывается.
var KP_QUOTES_FIRST=300,KP_QUOTES_PAGE=1000,_kpQuotesRun=0;
window.kpQuotesLoading=false;
async function kpLoadRestQuotes(data,total,old){
  var run=++_kpQuotesRun,offset=(data.quotes||[]).length,tries=0,fresh={};
  (data.quotes||[]).forEach(function(h){fresh[h.id]=1;});
  window.kpQuotesLoading=true;
  while(offset<total&&run===_kpQuotesRun){
    var r=await sb.rpc('kp_get_quotes_page',Object.assign(rpcAuthParams(),{p_offset:offset,p_limit:KP_QUOTES_PAGE}));
    if(run!==_kpQuotesRun)return;
    if(r.error||rpcFailed(r)){if(++tries>3)break;await new Promise(function(ok){setTimeout(ok,2000*tries);});continue;}
    var page=(r.data&&r.data.quotes)||[];
    if(!page.length)break;
    var at={};historyData.forEach(function(h,i){at[h.id]=i;});
    page.forEach(function(h){
      if(fresh[h.id])return;fresh[h.id]=1;
      var i=at[h.id];
      if(i==null){at[h.id]=historyData.length;historyData.push(h);}
      else if(old.has(historyData[i]))historyData[i]=h;   // прежняя копия → свежая из базы
    });
    offset+=page.length;
  }
  if(run!==_kpQuotesRun)return;
  window.kpQuotesLoading=false;
  // прежние сделки, которых в базе уже нет (удалены с другого устройства), убираем — если всё догрузилось
  if(offset>=total&&old.size)historyData=historyData.filter(function(h){return fresh[h.id]||!old.has(h);});
  if(offset<total)toast('Не все старые сделки загрузились — обновите страницу','error');
  data.quotes=historyData.slice();_saveOfflineCache(data);
  kpRefreshAfterQuotes();
}
function kpRefreshAfterQuotes(){
  updateHistoryBadge();
  try{renderContacts();}catch(e){}
  var a=document.querySelector('.page.active'),id=a?a.id.replace('page-',''):'';
  var fn={history:'renderHistory',deals:'renderDealsPage',kanban:'renderKanbanPage',service:'renderServicePage',accountant:'renderResultsPage'}[id];
  if(fn&&typeof window[fn]==='function'){try{window[fn]();}catch(e){}}
}

function applySettings(){
  // каждое поле — значение этой компании или пусто (не оставляем значения прошлого входа)
  var _sv=function(id,v){var el=document.getElementById(id);if(el)el.value=v==null?'':v;};
  _sv('s-company',settings.company);
  _sv('s-phone',settings.phone?stripDialCodeForInput(settings.phone):'');
  _sv('s-email',settings.email);_sv('s-city',settings.city);_sv('s-inn',settings.inn);
  if(typeof kpWorkDaysFill==='function') kpWorkDaysFill();
  _sv('s-requisites',settings.requisites);_sv('s-warranty',settings.warranty);_sv('s-signature',settings.signature);
  var _col=settings.color||(document.getElementById('s-color')||{}).defaultValue||'#0066ff';
  _sv('s-color',_col);var _ch=document.getElementById('colorHex');if(_ch)_ch.textContent=_col;
  if(document.getElementById('s-contract-body')) document.getElementById('s-contract-body').value = settings.contractBody || window.KP_DEFAULT_CONTRACT_BODY || '';
  if(document.getElementById('s-supply-contract-body')) document.getElementById('s-supply-contract-body').value = settings.supplyContractBody || window.KP_DEFAULT_SUPPLY_CONTRACT_BODY || '';
  if(document.getElementById('s-contract-body-b2b')) document.getElementById('s-contract-body-b2b').value = settings.contractBodyB2B || window.KP_DEFAULT_CONTRACT_BODY_B2B || '';
  if(settings.signatureImage) drawSavedSignature(settings.signatureImage);
  else if(signatureCanvas&&signatureCtx){signatureCtx.clearRect(0,0,signatureCanvas.width,signatureCanvas.height);signatureHasInk=false;}
  var _lw=document.getElementById('logoPreviewWrap');
  if(_lw&&_lw.dataset.empty==null)_lw.dataset.empty=_lw.innerHTML;   // как выглядит «логотипа нет»
  if(settings.logo){logoDataURL=settings.logo;if(_lw)_lw.innerHTML='<img src="'+logoDataURL+'" class="logo-preview">';}
  else{logoDataURL=null;if(_lw)_lw.innerHTML=_lw.dataset.empty||'';}
  KP_COMPANY_FIELDS.forEach(function(f){var el=document.getElementById(f[0]);if(el)el.value=settings[f[1]]||'';});
  if(typeof kpViewFill==='function')kpViewFill(settings);
  setLegalForm(settings.legalForm||'ip',true);
  renderStampPreview();
  _kpPayMethods=Array.isArray(settings.paymentMethods)?settings.paymentMethods.map(function(m){return{name:m.name||'',pct:m.pct==null||m.pct===0?'':m.pct,taxed:m.taxed!==false};}):[];
  renderPayMethods();
  if(typeof kpTaxRegFill==='function')kpTaxRegFill(settings);
  [['s-to-interval','toIntervalMonths'],['s-warranty-months','warrantyMonths'],['s-to-remind','toRemindDays']].forEach(function(x){var el=document.getElementById(x[0]);if(el)el.value=settings[x[1]]!=null&&settings[x[1]]!==''?settings[x[1]]:'';});
  var mdEl=document.getElementById('s-master-done');if(mdEl)mdEl.checked=!!settings.masterPayOnDone;
  var weEl=document.getElementById('s-warranty-extend');if(weEl){weEl.checked=!!settings.warrantyExtend;var wf=document.getElementById('srvExtFields');if(wf)wf.hidden=!weEl.checked;}
  [['s-warranty-max','warrantyMaxMonths'],['s-to-grace','toGraceDays']].forEach(function(x){var el=document.getElementById(x[0]);if(el)el.value=settings[x[1]]!=null&&settings[x[1]]!==''?settings[x[1]]:'';});
}

// ── Профиль компании и печать ──────────────────────────────────
var KP_COMPANY_FIELDS=[['s-kpp','kpp'],['s-ogrn','ogrn'],['s-legal-address','legalAddress'],['s-bank-account','bankAccount'],['s-bik','bik'],
  ['s-corr-account','corrAccount'],['s-bank-name','bankName'],['s-director-name','directorName'],['s-director-position','directorPosition'],['s-director-basis','directorBasis']];
var _legalForm='ip';
// способы оплаты компании (название + комиссия %)
var _kpPayMethods=[];
function renderPayMethods(){
  var w=document.getElementById('payMethodsList');if(!w)return;
  w.innerHTML=_kpPayMethods.length?_kpPayMethods.map(function(m,i){
    return '<div class="pm-row"><input class="fin-in" maxlength="40" placeholder="Название" value="'+esc(m.name)+'" data-kp-input="_kpPayMethods['+i+'].name=this.value"/>'+
      '<input class="fin-in pm-pct" type="number" min="0" max="100" step="0.1" placeholder="0" value="'+esc(m.pct)+'" data-kp-input="_kpPayMethods['+i+'].pct=this.value" aria-label="Комиссия, %"/><span>%</span>'+
      '<label class="pm-tax"><input type="checkbox"'+(m.taxed!==false?' checked':'')+' data-kp-change="_kpPayMethods['+i+'].taxed=this.checked"/> налог</label>'+
      '<button class="fin-x" data-kp-click="_kpPayMethods.splice('+i+',1);renderPayMethods()" aria-label="Удалить">×</button></div>';
  }).join(''):'<div class="settings-note">Пока не задано</div>';
}
function addPayMethod(){_kpPayMethods.push({name:'',pct:'',taxed:true});renderPayMethods();var l=document.querySelectorAll('#payMethodsList .pm-row input');if(l.length)l[l.length-2].focus();}

function setLegalForm(f,silent){
  if(['ip','ooo','self'].indexOf(f)<0)f='ip';
  _legalForm=f;
  var card=document.getElementById('companyCard');if(card)card.setAttribute('data-form',f);
  document.querySelectorAll('#legalFormSeg button').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-form')===f);});
  var lc=document.getElementById('l-company'),inp=document.getElementById('s-company');
  if(lc)lc.textContent=f==='ooo'?'Полное наименование':(f==='ip'?'Наименование (ИП и ФИО)':'ФИО');
  if(inp)inp.placeholder=f==='ooo'?'ООО «Климат Сервис»':(f==='ip'?'ИП Иванов Иван Иванович':'Иванов Иван Иванович');
  var lo=document.getElementById('l-ogrn');if(lo)lo.textContent=f==='ooo'?'ОГРН':'ОГРНИП';
  var og=document.getElementById('s-ogrn');if(og){og.maxLength=f==='ooo'?13:15;og.placeholder=f==='ooo'?'1237700000000':'320770000000000';}
  var inn=document.getElementById('s-inn');if(inn)inn.placeholder=f==='ooo'?'7700000000':'770000000000';
}
// печать: убираем белый фон, обрезаем поля, уменьшаем
function handleStamp(e){
  var file=e&&e.target&&e.target.files&&e.target.files[0];if(!file)return;
  if(!/^image\//.test(file.type)){toast('Нужна картинка: фото или скан печати','error');return;}
  if(file.size>15*1024*1024){toast('Файл слишком большой','error');return;}
  var r=new FileReader();
  r.onload=function(ev){
    var img=new Image();
    img.onload=function(){
      try{settings.stampImage=kpProcessStamp(img);renderStampPreview();saveSettings(false);toast('Печать загружена — сохраните настройки, если меняли другие поля','success');}
      catch(err){toast('Не удалось обработать картинку','error');}
      e.target.value='';
    };
    img.onerror=function(){toast('Не удалось открыть картинку','error');};
    img.src=ev.target.result;
  };
  r.readAsDataURL(file);
}
function kpProcessStamp(img){
  var max=900,w=img.naturalWidth,h=img.naturalHeight,k=Math.min(1,max/Math.max(w,h));
  w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
  var c=document.createElement('canvas');c.width=w;c.height=h;
  var ctx=c.getContext('2d');ctx.drawImage(img,0,0,w,h);
  var id=ctx.getImageData(0,0,w,h),d=id.data,i;
  // яркость бумаги — по краям снимка
  var edge=[];
  for(var x=0;x<w;x+=Math.max(1,Math.floor(w/60))){[0,h-1].forEach(function(y){var j=(y*w+x)*4;edge.push((d[j]+d[j+1]+d[j+2])/3);});}
  for(var y=0;y<h;y+=Math.max(1,Math.floor(h/60))){[0,w-1].forEach(function(xx){var j=(y*w+xx)*4;edge.push((d[j]+d[j+1]+d[j+2])/3);});}
  edge.sort(function(a,b){return a-b;});
  var paper=Math.max(150,edge[Math.floor(edge.length/2)]||235);
  var minX=w,minY=h,maxX=-1,maxY=-1;
  for(i=0;i<d.length;i+=4){
    var rr=d[i],gg=d[i+1],bb=d[i+2],mx=Math.max(rr,gg,bb),mn=Math.min(rr,gg,bb),lum=(rr+gg+bb)/3,sat=mx-mn;
    var aL=Math.min(1,Math.max(0,(paper-18-lum)/70)),aS=Math.min(1,Math.max(0,(sat-22)/45));
    var a=Math.max(aL,aS);
    d[i+3]=Math.round(a*255);
    if(a>0.25){var p=i/4,px=p%w,py=(p-px)/w;if(px<minX)minX=px;if(px>maxX)maxX=px;if(py<minY)minY=py;if(py>maxY)maxY=py;}
  }
  if(maxX<0)throw new Error('empty');
  ctx.putImageData(id,0,0);
  var pad=6;minX=Math.max(0,minX-pad);minY=Math.max(0,minY-pad);maxX=Math.min(w-1,maxX+pad);maxY=Math.min(h-1,maxY+pad);
  var cw=maxX-minX+1,ch=maxY-minY+1,out=360,k2=Math.min(1,out/Math.max(cw,ch));
  var o=document.createElement('canvas');o.width=Math.round(cw*k2);o.height=Math.round(ch*k2);
  o.getContext('2d').drawImage(c,minX,minY,cw,ch,0,0,o.width,o.height);
  return o.toDataURL('image/png');
}
function renderStampPreview(){
  var wrap=document.getElementById('stampPreviewWrap');if(!wrap)return;
  wrap.innerHTML=(settings&&settings.stampImage)?'<img src="'+settings.stampImage+'" alt="Печать">':'<div class="stamp-empty">Нажмите, чтобы загрузить печать</div>';
}
function clearStamp(){if(!settings||!settings.stampImage)return;settings.stampImage='';renderStampPreview();saveSettings(false);toast('Печать удалена','success');}
// реквизиты одной строкой для КП и документов
function kpCompanyIds(){
  var s=settings||{},f=s.legalForm||'ip';
  return [s.inn?'ИНН '+s.inn:'',(f==='ooo'&&s.kpp)?'КПП '+s.kpp:'',(f!=='self'&&s.ogrn)?(f==='ooo'?'ОГРН ':'ОГРНИП ')+s.ogrn:''].filter(Boolean).join(' · ');
}
function kpCompanyBank(){
  var s=settings||{};if(!s.bankAccount)return '';
  return 'р/с '+s.bankAccount+(s.bankName?' в '+s.bankName:'')+(s.bik?', БИК '+s.bik:'')+(s.corrAccount?', к/с '+s.corrAccount:'');
}
function kpCompanyFooter(){
  var s=settings||{};
  return [s.legalAddress,kpCompanyIds(),kpCompanyBank(),s.requisites].filter(Boolean).join(' · ');
}

function showPage(name,el){
  if(!isLoggedIn()){
    showPublicLanding();
    setAuthMsg('Введите ключ доступа, чтобы открыть рабочие разделы','var(--danger)');
    return;
  }
  if(!kpPageAllowed(name)){name=kpFirstAllowedPage();el=document.getElementById('bnav-'+name);}
  document.querySelectorAll('.page').forEach(function(p){p.classList.remove('active');});
  document.querySelectorAll('.bottom-nav-btn').forEach(function(b){b.classList.remove('active');});
  document.getElementById('page-'+name).classList.add('active');
  try{sessionStorage.setItem('kp_page',name);}catch(e){}
  var bnav=document.getElementById('bnav-'+name);
  if(bnav)bnav.classList.add('active');
  if(name==='history'){
    // Сброс фильтра-по-клиенту при ручной навигации (если не был установлен только что)
    if(typeof _historyFilter!=='undefined'&&!_historyFilter._keepClient){
      _historyFilter.clientName='';
      var lbl=document.getElementById('historyFilterLabel');if(lbl)lbl.style.display='none';
      var clrBtn=document.getElementById('historyClearBtn');
      if(clrBtn)clrBtn.style.display=(_historyFilter.q||_historyFilter.dateFrom||_historyFilter.dateTo||_historyFilter.status)?'':'none';
    }
    if(typeof _historyFilter!=='undefined')_historyFilter._keepClient=false;
    renderHistory();
  }
  if(name==='schedule'&&typeof renderSchedule==='function')renderSchedule();
  if(name==='settings'){renderPriceList();renderEquipmentList();setTimeout(resizeSignatureCanvas,50);if(typeof kpDiskRenderCard==='function')kpDiskRenderCard();if(typeof kpLeadsRenderCard==='function')kpLeadsRenderCard();if(typeof kpTelRenderCard==='function')kpTelRenderCard();if(typeof kpChatsRenderCard==='function')kpChatsRenderCard();if(typeof kpC1RenderCard==='function')kpC1RenderCard();if(typeof kpAuditRenderCard==='function')kpAuditRenderCard();}
  if(name==='files'&&typeof renderFilesPage==='function')renderFilesPage();
  if(name==='service'&&typeof renderServicePage==='function')renderServicePage();
  if(name==='admin')loadAdminData();
  if(name==='employees')loadEmployees();
  if(name==='deals'&&typeof renderDealsPage==='function')renderDealsPage();
  if(name==='master'&&typeof renderMasterPage==='function')renderMasterPage();
  if(name==='accountant'&&typeof renderResultsPage==='function')renderResultsPage();
  if(name==='mysalary'&&typeof renderMySalary==='function')renderMySalary();
  if(name==='warehouse'&&typeof renderWarehousePage==='function')renderWarehousePage();
  if(name==='catalog'&&typeof renderCatalog==='function'){renderCatalog();if(typeof loadCatalogFromServer==='function')loadCatalogFromServer();}
  window.scrollTo({top:0,behavior:'smooth'});
}

function nextStep(n){
  if(n===2&&!validateClient())return;
  if(n===3)buildPreview();
  jumpStep(n);
}

function jumpStep(n){
  if(n===2){if(typeof renderEquipment==='function')renderEquipment();if(typeof renderServices==='function')renderServices();}
  document.getElementById('section-client').style.display=n===1?'':'none';
  document.getElementById('section-services').style.display=n===2?'':'none';
  document.getElementById('section-preview').style.display=n===3?'':'none';
  [1,2,3].forEach(function(i){
    var el=document.getElementById('step'+i);
    el.classList.remove('active','done');
    if(i<n)el.classList.add('done');
    if(i===n)el.classList.add('active');
  });
  window.scrollTo({top:0,behavior:'smooth'});
}

function validateClient(){
  if(!document.getElementById('c-name').value.trim()){toast('Введите ФИО клиента','error');return false;}
  if(!document.getElementById('c-phone').value.trim()){toast('Введите телефон','error');return false;}
  return true;
}

var UNIT_OPTIONS=['шт.','м','п.м.','кг','л','км'];
function normalizeUnit(unit){
  var u=String(unit||'шт.').trim();
  if(u==='шт')u='шт.';
  if(u==='м.п.'||u==='м/п'||u==='пм'||u==='п. м.'||u==='п.м')u='п.м.';
  return UNIT_OPTIONS.indexOf(u)>=0?u:'шт.';
}
function unitSelectHtml(value,onchange){
  var current=normalizeUnit(value);
  return '<select class="unit-select" data-kp-change="'+onchange+'">'+UNIT_OPTIONS.map(function(u){return '<option value="'+esc(u)+'" '+(u===current?'selected':'')+'>'+esc(u)+'</option>';}).join('')+'</select>';
}
function addServiceRow(name,price,qty,unit,locked){services.push({name:name||'',price:clampMoneyValue(price),qty:clampQtyValue(qty),unit:normalizeUnit(unit),locked:!!locked});renderServices();}
function addEquipmentRow(name,price,qty,unit,locked){equipment.push({name:name||'',price:clampMoneyValue(price),qty:clampQtyValue(qty),unit:normalizeUnit(unit),locked:!!locked});renderEquipment();}
function removeEquipment(i){equipment.splice(i,1);renderEquipment();}
function removeService(i){services.splice(i,1);renderServices();}
// поле «Наименование» растёт по тексту — длинное название не обрезается (15.12.2026)
function kpSvcAutosize(root){
  (root||document).querySelectorAll('#section-services textarea.svc-name').forEach(function(t){
    if(!t.offsetParent)return;t.style.height='0px';t.style.height=(t.scrollHeight+2)+'px';
  });
}
document.addEventListener('input',function(e){var t=e.target;if(t&&t.classList&&t.classList.contains('svc-name')&&t.closest('#section-services')){t.style.height='0px';t.style.height=(t.scrollHeight+2)+'px';}});
window.addEventListener('resize',function(){clearTimeout(window._kpSvcRs);window._kpSvcRs=setTimeout(function(){kpSvcAutosize();},150);});
function renderServices(){
  var list=document.getElementById('servicesList');
  var titleEl=document.getElementById('worksCardTitleText');
  if(titleEl)titleEl.textContent=extraStages.length>0?' Этап 1':' Перечень работ';
  if(!services.length){list.innerHTML='<div class="empty-state" style="padding:24px"><div class="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg></div><p>Добавьте услуги</p></div>';renderExtraStages();return;}
  list.innerHTML=services.map(function(s,i){
    return'<div class="service-row" data-idx="'+i+'">'+
    '<textarea class="svc-name" rows="2" maxlength="120" placeholder="Наименование" data-kp-input="services['+i+'].name=this.value">'+esc(s.name)+'</textarea>'+
    '<span class="svc-ml svc-ml-p">Цена</span>'+'<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" value="'+s.price+'" data-kp-beforeinput="return limitNumericBeforeInput(event,this,8)" data-kp-paste="setTimeout(()=>clampMoneyInput(this),0)" data-kp-input="clampMoneyInput(this);services['+i+'].price=parseFloat(this.value)||0;recalc()">'+
    '<span class="svc-ml svc-ml-u">Ед.</span>'+(s.locked?'<div class="svc-unit-locked" title="Единица задана в прайсе">'+esc(normalizeUnit(s.unit))+'</div>':unitSelectHtml(s.unit,'services['+i+'].unit=this.value;recalc()'))+
    '<span class="svc-ml svc-ml-q">Кол-во</span>'+'<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="'+s.qty+'" data-kp-beforeinput="return limitNumericBeforeInput(event,this,4)" data-kp-paste="setTimeout(()=>clampQtyInput(this),0)" data-kp-input="clampQtyInput(this);services['+i+'].qty=parseFloat(this.value)||1;recalc()">'+
    '<div class="svc-total" id="svcTotal'+i+'" title="'+esc(fmt((parseFloat(s.price)||0)*(parseFloat(s.qty)||1)))+'">'+appMoneyHtml((parseFloat(s.price)||0)*(parseFloat(s.qty)||1))+'</div>'+
    '<div class="row-actions"><span class="drag-handle" title="Перетащить">⠿</span><button class="delete-btn" data-kp-click="removeService('+i+')">✕</button></div></div>';
  }).join('');
  _initSortable('servicesList', services, renderServices);
  renderExtraStages();
  setTimeout(function(){kpSvcAutosize();},0);
}

function renderEquipment(){
  var list=document.getElementById('equipmentList');
  if(!list)return;
  if(!equipment.length){list.innerHTML='<div class="empty-state" style="padding:20px"><div class="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><path d="M3 9h18M9 21V9"/></svg></div><p>Оборудование не добавлено</p></div>';recalc();return;}
  list.innerHTML=equipment.map(function(s,i){
    return'<div class="service-row equipment-row" data-idx="'+i+'">'+
    '<textarea class="svc-name" rows="2" maxlength="140" placeholder="Оборудование" data-kp-input="equipment['+i+'].name=this.value">'+esc(s.name)+'</textarea>'+
    '<span class="svc-ml svc-ml-p">Цена</span>'+'<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" value="'+s.price+'" data-kp-beforeinput="return limitNumericBeforeInput(event,this,8)" data-kp-paste="setTimeout(()=>clampMoneyInput(this),0)" data-kp-input="clampMoneyInput(this);equipment['+i+'].price=parseFloat(this.value)||0;recalc()">'+
    '<span class="svc-ml svc-ml-u">Ед.</span>'+(s.locked?'<div class="svc-unit-locked" title="Единица задана в прайсе">'+esc(normalizeUnit(s.unit))+'</div>':unitSelectHtml(s.unit,'equipment['+i+'].unit=this.value;recalc()'))+
    '<span class="svc-ml svc-ml-q">Кол-во</span>'+'<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="'+s.qty+'" data-kp-beforeinput="return limitNumericBeforeInput(event,this,4)" data-kp-paste="setTimeout(()=>clampQtyInput(this),0)" data-kp-input="clampQtyInput(this);equipment['+i+'].qty=parseFloat(this.value)||1;recalc()">'+
    '<div class="svc-total" id="eqTotal'+i+'" title="'+esc(fmt((parseFloat(s.price)||0)*(parseFloat(s.qty)||1)))+'">'+appMoneyHtml((parseFloat(s.price)||0)*(parseFloat(s.qty)||1))+'</div>'+
    '<div class="row-actions"><span class="drag-handle" title="Перетащить">⠿</span><button class="delete-btn" data-kp-click="removeEquipment('+i+')">✕</button></div></div>';
  }).join('');
  _initSortable('equipmentList', equipment, renderEquipment);
  recalc();
  setTimeout(function(){kpSvcAutosize();},0);
}


function renderExtraStages(){
  var container=document.getElementById('extraStagesContainer');
  if(!container)return;
  if(!extraStages.length){container.innerHTML='';recalc();return;}
  container.innerHTML=extraStages.map(function(stage,si){
    var stageNum=si+2;
    var rowsHtml=stage.items.length?stage.items.map(function(s,ri){
      var v=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);
      return'<div class="service-row" data-idx="'+ri+'">'+
      '<textarea class="svc-name" rows="2" maxlength="120" placeholder="Наименование" data-kp-input="extraStages['+si+'].items['+ri+'].name=this.value">'+esc(s.name)+'</textarea>'+
      '<span class="svc-ml svc-ml-p">Цена</span>'+'<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" value="'+s.price+'" data-kp-beforeinput="return limitNumericBeforeInput(event,this,8)" data-kp-paste="setTimeout(()=>clampMoneyInput(this),0)" data-kp-input="clampMoneyInput(this);extraStages['+si+'].items['+ri+'].price=parseFloat(this.value)||0;recalc()">'+
      '<span class="svc-ml svc-ml-u">Ед.</span>'+(s.locked?'<div class="svc-unit-locked" title="Единица задана в прайсе">'+esc(normalizeUnit(s.unit))+'</div>':unitSelectHtml(s.unit,'extraStages['+si+'].items['+ri+'].unit=this.value;recalc()'))+
      '<span class="svc-ml svc-ml-q">Кол-во</span>'+'<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="'+s.qty+'" data-kp-beforeinput="return limitNumericBeforeInput(event,this,4)" data-kp-paste="setTimeout(()=>clampQtyInput(this),0)" data-kp-input="clampQtyInput(this);extraStages['+si+'].items['+ri+'].qty=parseFloat(this.value)||1;recalc()">'+
      '<div class="svc-total" id="stg'+si+'r'+ri+'Total" title="'+esc(fmt(v))+'">'+appMoneyHtml(v)+'</div>'+
      '<div class="row-actions"><span class="drag-handle" title="Перетащить">⠿</span><button class="delete-btn" data-kp-click="removeStageRow('+si+','+ri+')">✕</button></div></div>';
    }).join(''):'<div class="empty-state" style="padding:24px"><div class="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg></div><p>Добавьте услуги</p></div>';
    return'<div class="stage-block">'+
    '<div class="stage-header">'+
    '<span class="stage-num">Этап '+stageNum+'</span>'+
    '<input class="stage-title-input" type="text" maxlength="60" placeholder="Название этапа" value="'+esc(stage.title)+'" data-kp-input="extraStages['+si+'].title=this.value">'+
    '<button class="delete-btn stage-remove-btn" data-kp-click="removeExtraStage('+si+')" title="Удалить этап">✕</button>'+
    '</div>'+
    '<div class="services-header"><span>Наименование</span><span>Цена</span><span>Ед.</span><span>Кол-во</span><span>Сумма</span><span></span></div>'+
    '<div class="services-list" data-stage-idx="'+si+'">'+rowsHtml+'</div>'+
    '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" data-kp-click="addStageRow('+si+')">+ Добавить строку</button><button class="btn btn-ghost btn-sm" data-kp-click="addFromPriceListToStage('+si+')"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="2" width="10" height="13" rx="1"/><path d="M6 2V1h4v1"/><line x1="5" y1="7" x2="11" y2="7"/><line x1="5" y1="10" x2="9" y2="10"/></svg> Из прайса</button></div>'+
    '</div>';
  }).join('');
  // Init Sortable on each stage's items list
  container.querySelectorAll('.services-list[data-stage-idx]').forEach(function(el){
    var si=parseInt(el.getAttribute('data-stage-idx'),10);
    if(window.Sortable&&el.children.length>0&&!el.children[0].classList.contains('empty-state')){
      Sortable.create(el,{handle:'.drag-handle',animation:150,ghostClass:'sortable-ghost',chosenClass:'sortable-chosen',
        onEnd:function(evt){
          var arr=extraStages[si].items;
          arr.splice(evt.newIndex,0,arr.splice(evt.oldIndex,1)[0]);
          renderExtraStages();
        }
      });
    }
  });
  recalc();
  setTimeout(function(){kpSvcAutosize();},0);
}
function addExtraStage(){
  extraStages.push({title:'',items:[]});
  var titleEl=document.getElementById('worksCardTitleText');
  if(titleEl)titleEl.textContent=' Этап 1';
  renderExtraStages();
}
function removeExtraStage(si){
  extraStages.splice(si,1);
  var titleEl=document.getElementById('worksCardTitleText');
  if(titleEl)titleEl.textContent=extraStages.length>0?' Этап 1':' Перечень работ';
  renderExtraStages();
}
function addStageRow(si){extraStages[si].items.push({name:'',price:0,qty:1,unit:'шт.',locked:false});renderExtraStages();}
function removeStageRow(si,ri){extraStages[si].items.splice(ri,1);renderExtraStages();}

function recalc(){
  var worksSub=services.reduce(function(s,x){return s+(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);},0);
  extraStages.forEach(function(stage,si){stage.items.forEach(function(x,ri){var v=(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);worksSub+=v;var el=document.getElementById('stg'+si+'r'+ri+'Total');if(el){el.innerHTML=appMoneyHtml(v);el.title=fmt(v);}});});
  var equipmentSub=equipment.reduce(function(s,x){return s+(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);},0);
  var sub=worksSub+equipmentSub;
  services.forEach(function(s,i){var el=document.getElementById('svcTotal'+i);var v=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);if(el){el.innerHTML=appMoneyHtml(v);el.title=fmt(v);}});
  equipment.forEach(function(s,i){var el=document.getElementById('eqTotal'+i);var v=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);if(el){el.innerHTML=appMoneyHtml(v);el.title=fmt(v);}});
  var dv=parseFloat(document.getElementById('discountVal').value)||0;
  var disc=getTotals().discount;
  kpDiscScopeRender(dv);
  var discountDisplay=document.getElementById('discountDisplay');
  if(dv>0){document.getElementById('discountRow').style.display='';if(discountDisplay){discountDisplay.innerHTML='−'+appMoneyHtml(disc);discountDisplay.title='−'+fmt(disc);}}
  else{document.getElementById('discountRow').style.display='none';}
  var prepay=parseFloat(document.getElementById('prepayVal')?document.getElementById('prepayVal').value:0)||0;
  var prepayDisplay=document.getElementById('prepayDisplay');
  if(prepay>0&&document.getElementById('prepayRow')){document.getElementById('prepayRow').style.display='';if(prepayDisplay){prepayDisplay.innerHTML='−'+appMoneyHtml(prepay);prepayDisplay.title='−'+fmt(prepay);}}
  else if(document.getElementById('prepayRow')){document.getElementById('prepayRow').style.display='none';}
  var eqRow=document.getElementById('equipmentTotalRow');if(eqRow)eqRow.style.display=equipmentSub>0?'':'none';
  var eqEl=document.getElementById('equipmentTotalDisplay');if(eqEl){eqEl.innerHTML=appMoneyHtml(equipmentSub);eqEl.title=fmt(equipmentSub);}
  var stageCont=document.getElementById('stageSubtotalsContainer');
  var worksLabelEl=document.getElementById('worksTotalLabel');
  if(stageCont){
    if(extraStages.length>0){
      var s1sub=services.reduce(function(s,x){return s+(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);},0);
      var sh='<div class="totals-row stage-subtotal-row"><span>Этап 1:</span><span>'+appMoneyHtml(s1sub)+'</span></div>';
      extraStages.forEach(function(stage,si){var stSub=stage.items.reduce(function(s,x){return s+(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);},0);sh+='<div class="totals-row stage-subtotal-row"><span>Этап '+(si+2)+(stage.title?' — '+stage.title:'')+':</span><span>'+appMoneyHtml(stSub)+'</span></div>';});
      stageCont.innerHTML=sh;
      if(worksLabelEl)worksLabelEl.textContent='Работы итого:';
    }else{stageCont.innerHTML='';if(worksLabelEl)worksLabelEl.textContent='Работы:';}
  }
  var workEl=document.getElementById('worksTotalDisplay');if(workEl){workEl.innerHTML=appMoneyHtml(worksSub);workEl.title=fmt(worksSub);}
  var subEl=document.getElementById('subtotalDisplay');if(subEl){subEl.innerHTML=appMoneyHtml(sub);subEl.title=fmt(sub);}
  var grandEl=document.getElementById('grandTotalDisplay');if(grandEl){var gv=Math.max(0,sub-disc-prepay);grandEl.innerHTML=appMoneyHtml(gv);grandEl.title=fmt(gv);}
}



function renderPriceList(){
  var list=document.getElementById('priceList');if(!list)return;
  list.innerHTML=priceItems.map(function(p,i){
    return'<div class="service-row settings-price-row" data-idx="'+i+'">'+
    '<label class="settings-price-cell settings-name-cell"><em class="settings-row-label">Услуга</em><input type="text" maxlength="120" placeholder="Услуга" value="'+esc(p.name)+'" data-kp-input="priceItems['+i+'].name=this.value"></label>'+
    '<label class="settings-price-cell settings-price-cell-price"><em class="settings-row-label">Цена</em><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" value="'+p.price+'" data-kp-beforeinput="return limitNumericBeforeInput(event,this,8)" placeholder="Цена" data-kp-input="clampMoneyInput(this);priceItems['+i+'].price=parseFloat(this.value)||0"></label>'+
    '<label class="settings-price-cell settings-price-cell-unit"><em class="settings-row-label">Ед.</em>'+unitSelectHtml(p.unit,'priceItems['+i+'].unit=this.value')+'</label>'+
    '<div class="row-actions"><span class="drag-handle" title="Перетащить">⠿</span><button class="delete-btn" data-kp-click="removePriceItem('+i+')">✕</button></div></div>';
  }).join('');
  _initSortable('priceList', priceItems, renderPriceList);
}
function addPriceItem(){priceItems.push({name:'',price:0,unit:'шт.'});renderPriceList();}
function removePriceItem(i){priceItems.splice(i,1);renderPriceList();}

function defaultQuoteServices(){return[];}

function defaultPrices(){return[
  {name:'Монтаж кондиционера до 2,5 кВт',price:4500,unit:'шт.'},
  {name:'Монтаж кондиционера 3,5 кВт',price:5500,unit:'шт.'},
  {name:'Монтаж кондиционера 5,0 кВт',price:7500,unit:'шт.'},
  {name:'Демонтаж кондиционера',price:2500,unit:'шт.'},
  {name:'Прокладка трассы',price:600,unit:'п.м.'},
  {name:'Штробление стены',price:1000,unit:'п.м.'},
  {name:'Установка дренажной помпы',price:2500,unit:'шт.'},
  {name:'Подключение к электросети',price:1500,unit:'шт.'},
  {name:'Заправка фреоном R-32',price:1800,unit:'кг'},
  {name:'Выезд мастера / диагностика',price:1000,unit:'шт.'}
];}

function defaultEquipmentItems(){return[
  {name:'Кондиционер настенный сплит-система 7 BTU',price:0,unit:'шт.'},
  {name:'Кондиционер настенный сплит-система 9 BTU',price:0,unit:'шт.'},
  {name:'Кондиционер настенный сплит-система 12 BTU',price:0,unit:'шт.'},
  {name:'Кондиционер настенный сплит-система 18 BTU',price:0,unit:'шт.'},
  {name:'Кондиционер настенный сплит-система 24 BTU',price:0,unit:'шт.'},
  {name:'Медная трасса 1/4–3/8 с утеплителем',price:0,unit:'п.м.'},
  {name:'Кронштейн наружного блока',price:0,unit:'компл.'},
  {name:'Дренажный шланг',price:0,unit:'п.м.'},
  {name:'Кабель межблочный',price:0,unit:'п.м.'},
  {name:'Дренажная помпа',price:0,unit:'шт.'}
];}
function renderEquipmentList(){
  var list=document.getElementById('equipmentPriceList');if(!list)return;
  list.innerHTML=equipmentItems.map(function(p,i){
    return'<div class="service-row settings-price-row" data-idx="'+i+'">'+
    '<label class="settings-price-cell settings-name-cell"><em class="settings-row-label">Оборудование</em><input type="text" maxlength="140" placeholder="Оборудование" value="'+esc(p.name)+'" data-kp-input="equipmentItems['+i+'].name=this.value"></label>'+
    '<label class="settings-price-cell settings-price-cell-price"><em class="settings-row-label">Цена</em><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" value="'+p.price+'" data-kp-beforeinput="return limitNumericBeforeInput(event,this,8)" placeholder="Цена" data-kp-input="clampMoneyInput(this);equipmentItems['+i+'].price=parseFloat(this.value)||0"></label>'+
    '<label class="settings-price-cell settings-price-cell-unit"><em class="settings-row-label">Ед.</em>'+unitSelectHtml(p.unit,'equipmentItems['+i+'].unit=this.value')+'</label>'+
    '<div class="row-actions"><span class="drag-handle" title="Перетащить">⠿</span><button class="delete-btn" data-kp-click="removeEquipmentItem('+i+')">✕</button></div></div>';
  }).join('');
  _initSortable('equipmentPriceList', equipmentItems, renderEquipmentList);
}
function addEquipmentItem(){equipmentItems.push({name:'',price:0,unit:'шт.'});renderEquipmentList();}
function removeEquipmentItem(i){equipmentItems.splice(i,1);renderEquipmentList();}


var priceModalTarget='services';
function addFromPriceList(){
  priceModalTarget='services';
  var mt=document.getElementById('modalPriceTitle');if(mt)mt.textContent='Выбрать из прайса работ';
  if(!priceItems.length){toast('Прайс пуст','error');return;}
  document.getElementById('modalPriceList').innerHTML=priceItems.map(function(p,i){
    return'<label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--surface2);border:1px solid var(--border);border-radius:8px;margin-bottom:6px;cursor:pointer;min-width:0">'+
    '<input type="checkbox" data-idx="'+i+'" style="width:16px;height:16px;flex-shrink:0;margin-top:2px">'+
    '<span style="flex:1;font-size:14px;word-break:break-word;min-width:0;overflow-wrap:break-word">'+esc(p.name)+'</span>'+
    '<span style="color:var(--accent);font-weight:700;white-space:nowrap;flex-shrink:0;margin-left:8px">'+fmt(p.price)+' / '+esc(normalizeUnit(p.unit))+'</span></label>';
  }).join('');
  document.getElementById('priceModal').style.display='flex';
}
function addFromEquipmentList(){
  priceModalTarget='equipment';
  var mt=document.getElementById('modalPriceTitle');if(mt)mt.textContent='Выбрать оборудование';
  if(!equipmentItems.length){toast('Список оборудования пуст','error');return;}
  document.getElementById('modalPriceList').innerHTML=equipmentItems.map(function(p,i){
    return'<label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--surface2);border:1px solid var(--border);border-radius:8px;margin-bottom:6px;cursor:pointer;min-width:0">'+
    '<input type="checkbox" data-idx="'+i+'" style="width:16px;height:16px;flex-shrink:0;margin-top:2px">'+
    '<span style="flex:1;font-size:14px;word-break:break-word;min-width:0;overflow-wrap:break-word">'+esc(p.name)+'</span>'+
    '<span style="color:var(--accent);font-weight:700;white-space:nowrap;flex-shrink:0;margin-left:8px">'+fmt(p.price)+' / '+esc(normalizeUnit(p.unit))+'</span></label>';
  }).join('');
  document.getElementById('priceModal').style.display='flex';
}
function closeModal(){document.getElementById('priceModal').style.display='none';}
function addFromPriceListToStage(si){
  priceModalTarget='stage_'+si;
  var mt=document.getElementById('modalPriceTitle');if(mt)mt.textContent='Выбрать из прайса работ';
  if(!priceItems.length){toast('Прайс пуст','error');return;}
  document.getElementById('modalPriceList').innerHTML=priceItems.map(function(p,i){
    return'<label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--surface2);border:1px solid var(--border);border-radius:8px;margin-bottom:6px;cursor:pointer;min-width:0">'+
    '<input type="checkbox" data-idx="'+i+'" style="width:16px;height:16px;flex-shrink:0;margin-top:2px">'+
    '<span style="flex:1;font-size:14px;word-break:break-word;min-width:0;overflow-wrap:break-word">'+esc(p.name)+'</span>'+
    '<span style="color:var(--accent);font-weight:700;white-space:nowrap;flex-shrink:0;margin-left:8px">'+fmt(p.price)+' / '+esc(normalizeUnit(p.unit))+'</span></label>';
  }).join('');
  document.getElementById('priceModal').style.display='flex';
}
function applyModalItems(){
  var isStage=priceModalTarget.indexOf('stage_')===0;
  var stageIdx=isStage?parseInt(priceModalTarget.slice(6),10):-1;
  document.querySelectorAll('#modalPriceList input:checked').forEach(function(cb){
    if(priceModalTarget==='equipment'){
      var e=equipmentItems[cb.dataset.idx];if(e)addEquipmentRow(e.name,e.price,1,normalizeUnit(e.unit),true);
    }else if(isStage){
      var p=priceItems[cb.dataset.idx];if(p&&extraStages[stageIdx])extraStages[stageIdx].items.push({name:p.name,price:clampMoneyValue(p.price),qty:1,unit:normalizeUnit(p.unit),locked:true});
    }else{
      var p=priceItems[cb.dataset.idx];if(p)addServiceRow(p.name,p.price,1,normalizeUnit(p.unit),true);
    }
  });
  if(isStage)renderExtraStages();
  closeModal();
}


async function saveSettings(showMsg){
  if(!isLoggedIn()){showPublicLanding();toast('Введите ключ доступа','error');return;}

  var _prevStamp=(settings&&settings.stampImage)||'';
  settings={
    company:document.getElementById('s-company').value,
    phone:getPhoneWithDialCode('s-phone'),
    email:document.getElementById('s-email').value,
    city:document.getElementById('s-city').value,
    inn:document.getElementById('s-inn').value,
    requisites:document.getElementById('s-requisites').value,
    warranty:document.getElementById('s-warranty').value,
    color:document.getElementById('s-color').value,
    signature:document.getElementById('s-signature').value,
    signatureImage:(typeof getSignatureImageForSave==='function' ? getSignatureImageForSave() : ((settings && settings.signatureImage) || '')),
    contractBody:document.getElementById('s-contract-body') ? document.getElementById('s-contract-body').value : '',
    contractBodyB2B:document.getElementById('s-contract-body-b2b') ? document.getElementById('s-contract-body-b2b').value : '',
    supplyContractBody:document.getElementById('s-supply-contract-body') ? document.getElementById('s-supply-contract-body').value : '',
    equipmentItems:(equipmentItems||[]).map(function(e){return{name:e.name,price:e.price,unit:e.unit};}),
    logo:logoDataURL,
    kpMgr:typeof kpViewRead==='function'?kpViewRead().kpMgr:!(settings&&settings.kpMgr===false),
    kpTpl:typeof kpViewRead==='function'?kpViewRead().kpTpl:((settings&&settings.kpTpl)||'d'),
    kpBanner:typeof kpViewRead==='function'?kpViewRead().kpBanner:((settings&&settings.kpBanner)||''),
    kpColor:typeof kpViewRead==='function'?kpViewRead().kpColor:((settings&&settings.kpColor)||''),
    kpColorLv:typeof kpViewRead==='function'?kpViewRead().kpColorLv:((settings&&settings.kpColorLv)||2),
    legalForm:_legalForm,
    stampImage:_prevStamp,
    paymentMethods:_kpPayMethods.filter(function(m){return m.name.trim();}).map(function(m){return{name:m.name.trim(),pct:Math.max(0,Math.min(100,parseFloat(m.pct)||0)),taxed:m.taxed!==false};}),
    taxReg:typeof kpTaxRegRead==='function'?kpTaxRegRead():(settings&&settings.taxReg)||null,
    taxPercent:typeof kpTaxRegPct==='function'?kpTaxRegPct():((settings&&settings.taxPercent)||0),
    masterPayOnDone:!!(document.getElementById('s-master-done')||{}).checked,
    warrantyExtend:!!(document.getElementById('s-warranty-extend')||{}).checked,
    workDays:typeof kpWorkDaysRead==='function'?kpWorkDaysRead().workDays:((settings&&settings.workDays)||null),
    holidays:typeof kpWorkDaysRead==='function'?kpWorkDaysRead().holidays:((settings&&settings.holidays)||[]),
    onboard:(settings&&settings.onboard)||null,
    stages:(settings&&settings.stages)||null
  };
  [['s-to-interval','toIntervalMonths',120],['s-warranty-months','warrantyMonths',240],['s-to-remind','toRemindDays',120],['s-warranty-max','warrantyMaxMonths',240],['s-to-grace','toGraceDays',120]].forEach(function(x){var el=document.getElementById(x[0]);var v=el?String(el.value).trim():'';settings[x[1]]=v===''?'':String(Math.max(0,Math.min(x[2],Math.round(parseFloat(v)||0))));});
  KP_COMPANY_FIELDS.forEach(function(f){var el=document.getElementById(f[0]);settings[f[1]]=el?String(el.value||'').trim():'';});
  var args=Object.assign(rpcAuthParams(),{p_settings:settings,p_items:(priceItems||[]).map(function(p){return{name:p.name,price:p.price,unit:p.unit};})});
  var res=await sb.rpc('kp_save_settings',args);
  if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка сохранения'),'error');return false;}
  if(showMsg)toast('Настройки сохранены ✓','success');
  return true;
}

function handleLogo(e){
  var file=e.target.files[0];if(!file)return;
  if(file.size>5*1024*1024){toast('Файл слишком большой','error');return;}
  var r=new FileReader();
  r.onload=function(ev){
    var img=new Image();
    img.onload=function(){
      var c=document.createElement('canvas'),max=200,w=img.naturalWidth,h=img.naturalHeight;
      if(w>h){h=Math.round(h*max/w);w=max;}else{w=Math.round(w*max/h);h=max;}
      c.width=w;c.height=h;
      var ctx=c.getContext('2d');ctx.clearRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
      logoDataURL=c.toDataURL('image/jpeg',0.6);
      document.getElementById('logoPreviewWrap').innerHTML='<img src="'+logoDataURL+'" class="logo-preview">';
      toast('Логотип загружен ✓','success');
    };
    img.src=ev.target.result;
  };
  r.readAsDataURL(file);
}
function clearLogo(){logoDataURL=null;document.getElementById('logoPreviewWrap').innerHTML='<div style="color:var(--text3);font-size:13px;display:flex;flex-direction:column;align-items:center;gap:8px"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><p>Нажмите для загрузки</p></div>';}

var signatureCanvas=null,signatureCtx=null,signatureDrawing=false,signatureHasInk=false;
function setupSignaturePad(){
  signatureCanvas=document.getElementById('signatureCanvas');
  if(!signatureCanvas)return;
  signatureCtx=signatureCanvas.getContext('2d');
  resizeSignatureCanvas();
  ['pointerdown','pointermove','pointerup','pointerleave','pointercancel'].forEach(function(ev){signatureCanvas.addEventListener(ev,handleSignaturePointer);});
  window.addEventListener('resize',function(){setTimeout(resizeSignatureCanvas,80);});
}
function resizeSignatureCanvas(){
  if(!signatureCanvas)return;
  var saved = settings && settings.signatureImage ? settings.signatureImage : (signatureHasInk ? signatureCanvas.toDataURL('image/png') : '');
  var rect=signatureCanvas.getBoundingClientRect();
  var ratio=Math.max(1,window.devicePixelRatio||1);
  var w=Math.max(320,Math.round((rect.width||640)*ratio)), h=Math.round(180*ratio);
  if(signatureCanvas.width!==w || signatureCanvas.height!==h){signatureCanvas.width=w;signatureCanvas.height=h;}
  signatureCtx=signatureCanvas.getContext('2d');
  signatureCtx.setTransform(1,0,0,1,0,0);
  signatureCtx.clearRect(0,0,signatureCanvas.width,signatureCanvas.height);
  signatureCtx.lineWidth=2.4*ratio;signatureCtx.lineCap='round';signatureCtx.lineJoin='round';signatureCtx.strokeStyle='#2563eb';
  if(saved) drawSavedSignature(saved);
}
function handleSignaturePointer(e){
  if(!signatureCtx)return;
  e.preventDefault();
  var p=getSignaturePoint(e);
  if(e.type==='pointerdown'){
    signatureDrawing=true;signatureHasInk=true;signatureCanvas.setPointerCapture&&signatureCanvas.setPointerCapture(e.pointerId);
    signatureCtx.beginPath();signatureCtx.moveTo(p.x,p.y);return;
  }
  if(e.type==='pointermove'&&signatureDrawing){signatureCtx.lineTo(p.x,p.y);signatureCtx.stroke();return;}
  if(e.type==='pointerup'||e.type==='pointerleave'||e.type==='pointercancel') signatureDrawing=false;
}
function getSignaturePoint(e){
  var rect=signatureCanvas.getBoundingClientRect();
  return {x:(e.clientX-rect.left)*(signatureCanvas.width/rect.width),y:(e.clientY-rect.top)*(signatureCanvas.height/rect.height)};
}
function clearSignaturePad(){
  if(!signatureCanvas||!signatureCtx)return;
  signatureCtx.clearRect(0,0,signatureCanvas.width,signatureCanvas.height);
  signatureHasInk=false;
  if(settings)settings.signatureImage='';
  toast('Подпись очищена','success');
}
function getSignatureImageForSave(){
  if(signatureCanvas && signatureHasInk) return signatureCanvas.toDataURL('image/png');
  return (settings && settings.signatureImage) || '';
}
function saveSignaturePad(){
  if(!signatureCanvas){toast('Поле подписи не найдено','error');return;}
  if(!signatureHasInk && !(settings&&settings.signatureImage)){toast('Сначала поставьте подпись','error');return;}
  settings.signatureImage=signatureCanvas.toDataURL('image/png');
  toast('Подпись сохранена ✓','success');
}
function drawSavedSignature(dataURL){
  if(!signatureCanvas||!signatureCtx||!dataURL)return;
  var img=new Image();
  img.onload=function(){
    signatureCtx.clearRect(0,0,signatureCanvas.width,signatureCanvas.height);
    var ratio=Math.min(signatureCanvas.width/img.width,signatureCanvas.height/img.height);
    var w=img.width*ratio,h=img.height*ratio;
    signatureCtx.drawImage(img,(signatureCanvas.width-w)/2,(signatureCanvas.height-h)/2,w,h);
    signatureHasInk=true;
  };
  img.src=dataURL;
}
function resetContractTemplate(){
  var el=document.getElementById('s-contract-body');
  if(!el)return;
  appConfirm('Вернуть стандартный текст договора?',function(){
    el.value=window.KP_DEFAULT_CONTRACT_BODY||'';
    toast('Стандартный договор восстановлен','success');
  });
}
function resetSupplyContractTemplate(){
  var el=document.getElementById('s-supply-contract-body');
  if(!el)return;
  appConfirm('Вернуть стандартный текст договора поставки оборудования?',function(){
    el.value=window.KP_DEFAULT_SUPPLY_CONTRACT_BODY||'';
    toast('Стандартный договор поставки восстановлен','success');
  });
}

var MAX_PHOTO_DIM=1200, MAX_PHOTO_KB=400;

function _compressPhoto(img,cb){
  var MAX=MAX_PHOTO_DIM,w=img.naturalWidth,h=img.naturalHeight;
  // Уменьшаем только если превышает лимит, маленькие не растягиваем
  if(w>MAX||h>MAX){if(w>h){h=Math.round(h*MAX/w);w=MAX;}else{w=Math.round(w*MAX/h);h=MAX;}}
  var c=document.createElement('canvas');
  c.width=w;c.height=h;
  c.getContext('2d').drawImage(img,0,0,w,h);
  // Итеративно снижаем качество пока не уложимся в MAX_PHOTO_KB
  var qualities=[0.85,0.75,0.65,0.50];
  var dataURL;
  for(var qi=0;qi<qualities.length;qi++){
    dataURL=c.toDataURL('image/jpeg',qualities[qi]);
    var kb=Math.round(dataURL.length*0.75/1024);
    if(kb<=MAX_PHOTO_KB) break;
  }
  cb(dataURL);
}

function renderPhotos(){
  var g=document.getElementById('photoGrid');
  document.getElementById('photoCount').textContent=quotePhotos.length+' / '+MAX_PHOTOS+' фото';
  document.getElementById('photoClearBtn').style.display=quotePhotos.length?'':'none';
  if(!quotePhotos.length){g.innerHTML='<div class="photo-empty">Фото пока не добавлены</div>';return;}
  g.innerHTML=quotePhotos.map(function(p,i){
    return'<div class="photo-card" data-idx="'+i+'">'
      +'<img src="'+p.dataURL+'">'
      +'<button class="photo-del" data-kp-click="removePhoto('+i+')">✕</button>'
    +'</div>';
  }).join('');
  if(window.Sortable){
    Sortable.create(g,{
      animation:150,
      ghostClass:'sortable-ghost',
      chosenClass:'sortable-chosen',
      onEnd:function(evt){
        if(evt.oldIndex===evt.newIndex) return;
        quotePhotos.splice(evt.newIndex,0,quotePhotos.splice(evt.oldIndex,1)[0]);
        renderPhotos();
      }
    });
  }
}
function removePhoto(i){quotePhotos.splice(i,1);renderPhotos();}
function clearAllPhotos(){appConfirm('Удалить все фото?',function(){quotePhotos=[];renderPhotos();});}
function loadPhotoFromUrl(){
  var url=document.getElementById('photoUrlInput').value.trim();
  if(!url){toast('Введите ссылку','error');return;}
  if(quotePhotos.length>=MAX_PHOTOS){toast('Максимум '+MAX_PHOTOS+' фото','error');return;}
  var urlWithCb=url+(url.indexOf('?')>=0?'&':'?')+'_cb='+Date.now();
  var img=new Image();img.crossOrigin='anonymous';
  img.onload=function(){
    try{
      _compressPhoto(img,function(dataURL){
        quotePhotos.push({dataURL:dataURL,name:'фото'});
        document.getElementById('photoUrlInput').value='';
        renderPhotos();toast('Фото добавлено ✓','success');
      });
    }catch(e){
      // Canvas blocked by CORS — store URL directly
      quotePhotos.push({dataURL:url,name:'фото'});
      document.getElementById('photoUrlInput').value='';
      renderPhotos();toast('Фото добавлено (внешняя ссылка) ✓','success');
    }
  };
  img.onerror=function(){
    // Try loading without CORS header as fallback
    var img2=new Image();
    img2.onload=function(){
      quotePhotos.push({dataURL:url,name:'фото'});
      document.getElementById('photoUrlInput').value='';
      renderPhotos();toast('Фото добавлено (внешняя ссылка) ✓','success');
    };
    img2.onerror=function(){toast('Не удалось загрузить фото по ссылке','error');};
    img2.src=url;
  };
  img.src=urlWithCb;
}
function loadPhotoFromFile(e){
  Array.from(e.target.files).forEach(function(file){
    if(ALLOWED_TYPES.indexOf(file.type)===-1){toast(file.name+': только JPG, PNG, WebP','error');return;}
    if(file.size>MAX_PHOTO_MB*1024*1024){toast(file.name+': превышает '+MAX_PHOTO_MB+' МБ','error');return;}
    if(quotePhotos.length>=MAX_PHOTOS){toast('Максимум '+MAX_PHOTOS+' фото','error');return;}
    var r=new FileReader();
    r.onload=function(ev){
      var img=new Image();
      img.onload=function(){
        _compressPhoto(img,function(dataURL){
          quotePhotos.push({dataURL:dataURL,name:file.name});
          renderPhotos();
        });
      };
      img.src=ev.target.result;
    };
    r.readAsDataURL(file);
  });
  e.target.value='';
}

function buildPreview(){
  normalizeLineItems();
  var c=getClientData(),t=getTotals();
  var today=new Date().toLocaleDateString('ru-RU'),num=kpDocNum(),color=settings.color||'#0066ff';
  var workRows=services.map(function(s){var total=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);return'<tr><td class="qp-name">'+esc(s.name)+'</td><td class="qp-money">'+moneyHtml(s.price)+'</td><td class="qp-unit">'+esc(normalizeUnit(s.unit))+'</td><td class="qp-qty">'+s.qty+'</td><td class="qp-money qp-total">'+kpDiscCell(s,total)+'</td></tr>';}).join('');
  var eqRows=equipment.map(function(s){var total=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);return'<tr><td class="qp-name">'+esc(s.name)+'</td><td class="qp-money">'+moneyHtml(s.price)+'</td><td class="qp-unit">'+esc(normalizeUnit(s.unit))+'</td><td class="qp-qty">'+s.qty+'</td><td class="qp-money qp-total">'+kpDiscCell(s,total)+'</td></tr>';}).join('');
  var tableHead='<table class="quote-preview-table" style="table-layout:fixed;width:100%"><colgroup><col><col style="width:82px"><col style="width:38px"><col style="width:38px"><col style="width:106px"></colgroup><thead style="background:'+color+'"><tr><th style="color:#fff;padding:7px">Наименование</th><th style="color:#fff;padding:7px;text-align:right">Цена</th><th style="color:#fff;padding:7px;text-align:center">Ед.</th><th style="color:#fff;padding:7px;text-align:center">Кол.</th><th style="color:#fff;padding:7px;text-align:right">Сумма</th></tr></thead><tbody>';
  var tableEnd='</tbody></table>';
  var hasEquipment = equipment.length > 0;
  var hasWorks = services.length > 0;
  var useStageLabels = extraStages.length > 0;
  var sectionLabel = function(title,top){return '<div class="quote-section-label" style="font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:1px;color:'+color+';margin:'+(top?'10px':'12px')+' 0 6px">'+title+'</div>';};
  var sections = '';
  if(hasEquipment) sections += sectionLabel('Оборудование',true)+tableHead+eqRows+tableEnd;
  if(hasWorks){var wl=useStageLabels?'Этап 1':(hasEquipment?'Работы':'');sections+=(wl?sectionLabel(wl,!hasEquipment):'')+tableHead+workRows+tableEnd;}
  extraStages.forEach(function(stage,si){if(!stage.items.length)return;var stLabel='Этап '+(si+2)+(stage.title?' — '+stage.title:'');var stRows=stage.items.map(function(s){var total=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);return'<tr><td class="qp-name">'+esc(s.name)+'</td><td class="qp-money">'+moneyHtml(s.price)+'</td><td class="qp-unit">'+esc(normalizeUnit(s.unit))+'</td><td class="qp-qty">'+s.qty+'</td><td class="qp-money qp-total">'+kpDiscCell(s,total)+'</td></tr>';}).join('');sections+=sectionLabel(stLabel,false)+tableHead+stRows+tableEnd;});
  if(!hasEquipment&&!hasWorks&&!extraStages.some(function(s){return s.items.length>0;})) sections = '<div class="empty-state" style="padding:20px"><p>Позиции не добавлены</p></div>';
  var h='<div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:12px;border-bottom:3px solid '+color+';margin-bottom:14px">'+
    '<div>'+(logoDataURL?'<img src="'+logoDataURL+'" style="max-height:52px;max-width:150px;object-fit:contain;display:block;margin-bottom:4px">':'')+
    (settings.company?'<div style="font-size:15px;font-weight:800;color:#111">'+esc(settings.company)+'</div>':'')+
    '<div style="font-size:11px;color:#666">'+[getPhoneWithDialCode('s-phone')||settings.phone,settings.email].filter(Boolean).join(' · ')+'</div>'+
    ([settings.city,kpCompanyIds()].filter(Boolean).length?'<div style="font-size:10px;color:#999">'+esc([settings.city,kpCompanyIds()].filter(Boolean).join(' · '))+'</div>':'')+
    '</div><div style="text-align:right"><div style="font-size:16px;font-weight:900;color:'+color+';line-height:1.2">КОММЕРЧЕСКОЕ<br/>ПРЕДЛОЖЕНИЕ</div><div style="font-size:10px;color:#888;margin-top:4px">№ '+num+' от '+today+'</div></div></div>'+
    '<div style="background:#f8fafc;border-radius:6px;padding:10px 14px;margin-bottom:14px;font-size:12px;max-width:100%;overflow:hidden;overflow-wrap:anywhere;word-break:break-word">'+
    '<div style="font-size:9px;text-transform:uppercase;letter-spacing:1px;color:#999;font-weight:700;margin-bottom:4px">Клиент</div>'+
    '<b>ФИО:</b> '+esc(c.name)+' &nbsp; <b>Тел:</b> '+esc(c.phone)+
    (c.email?' &nbsp; <b>Email:</b> '+esc(c.email):'')+
    (c.addr?'<br><b>Адрес:</b> '+esc(c.addr):'')+
    '</div>'+
    sections+
    '<div style="text-align:right"><div style="display:inline-block;min-width:210px">'+
    (t.equipmentSubtotal>0?'<div style="display:flex;justify-content:space-between;font-size:12px;color:#666;padding:3px 0"><span>Оборудование:</span><span class="qp-money">'+moneyHtml(t.equipmentSubtotal)+'</span></div>':'')+
    (function(){if(!extraStages.length)return'';var s1s=services.reduce(function(s,x){return s+(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);},0);var r='<div style="display:flex;justify-content:space-between;font-size:11px;color:#888;padding:2px 0 2px 6px"><span>Этап 1:</span><span class="qp-money">'+moneyHtml(s1s)+'</span></div>';extraStages.forEach(function(stage,si){var ss=stage.items.reduce(function(s,x){return s+(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);},0);r+='<div style="display:flex;justify-content:space-between;font-size:11px;color:#888;padding:2px 0 2px 6px"><span>Этап '+(si+2)+(stage.title?' — '+stage.title:'')+':</span><span class="qp-money">'+moneyHtml(ss)+'</span></div>';});return r;})()+
    (t.worksSubtotal>0&&(t.equipmentSubtotal>0||extraStages.length>0)?'<div style="display:flex;justify-content:space-between;font-size:12px;color:#666;padding:3px 0"><span>'+(extraStages.length>0?'Работы итого:':'Работы:')+'</span><span class="qp-money">'+moneyHtml(t.worksSubtotal)+'</span></div>':'')+
    '<div style="display:flex;justify-content:space-between;font-size:12px;color:#666;padding:3px 0"><span>Итого:</span><span class="qp-money">'+moneyHtml(t.subtotal)+'</span></div>'+
    (t.discount>0?'<div style="display:flex;justify-content:space-between;font-size:12px;color:#c00;padding:3px 0"><span>'+kpDiscLabel()+'</span><span class="qp-money">−'+moneyHtml(t.discount)+'</span></div>':'')+
    (t.prepay>0?'<div style="display:flex;justify-content:space-between;font-size:12px;color:#059669;padding:3px 0"><span>Предоплата:</span><span class="qp-money">−'+moneyHtml(t.prepay)+'</span></div>':'')+
    '<div style="display:flex;justify-content:space-between;font-size:16px;font-weight:900;color:'+color+';border-top:2px solid '+color+';padding-top:6px;margin-top:4px"><span>К ОПЛАТЕ:</span><span class="qp-money">'+moneyHtml(t.grand)+'</span></div></div></div>'+
    (c.notes?'<div data-wrap-fix="1" style="background:#fffbf0;border-left:3px solid #f0a020;padding:8px 12px;margin-top:10px;font-size:11px;overflow-wrap:anywhere;word-break:break-word;white-space:normal;max-width:100%;overflow:hidden"><b>Примечание:</b> '+esc(c.notes)+'</div>':'')+
    (settings.warranty?'<div data-wrap-fix="1" style="background:#f0f8ff;border-left:3px solid '+color+';padding:8px 12px;margin-top:10px;font-size:11px;color:#445;overflow-wrap:anywhere;word-break:break-word;white-space:normal">'+esc(settings.warranty)+'</div>':'')+
    (quotePhotos.length?'<div style="margin-top:14px;padding-top:10px;border-top:2px solid '+color+'"><div style="font-size:9px;font-weight:700;text-transform:uppercase;color:'+color+';margin-bottom:8px">Фото оборудования</div><div style="display:grid;grid-template-columns:repeat('+Math.min(quotePhotos.length,3)+',1fr);gap:6px">'+quotePhotos.map(function(p){return'<img src="'+p.dataURL+'" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:4px;border:1px solid #ddd">';}).join('')+'</div></div>':'')+
    '<div style="margin-top:14px;padding-top:10px;border-top:1px solid #eee;display:flex;justify-content:space-between;font-size:10px;color:#aaa">'+
    '<div>'+esc(kpCompanyFooter())+'</div>'+
    '<div>'+esc(settings.signature||'')+'</div></div>';
  document.getElementById('pdfPreview').innerHTML=h;
}

function printPDF(){
  if(!isLoggedIn()){showPublicLanding();toast('Введите ключ доступа','error');return;}

  normalizeLineItems();
  var c=getClientData(),t=getTotals();
  var today=new Date().toLocaleDateString('ru-RU'),num=kpDocNum(),color=settings.color||'#0066ff';
  var sRows=services.map(function(s,i){var total=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);
    return'<tr style="background:'+(i%2===0?'#fff':'#f8fafc')+'">'+
    '<td class="num-td">'+(i+1)+'</td><td class="name-td"><span class="clip-name">'+esc(s.name)+'</span></td>'+ 
    '<td class="money-td">'+moneyHtml(s.price)+'</td><td class="unit-td">'+esc(normalizeUnit(s.unit))+'</td><td class="qty-td">'+s.qty+'</td>'+ 
    '<td class="money-td sum-td" style="color:'+color+'">'+kpDiscCell(s,total)+'</td></tr>';
  }).join('');
  var eqRows=equipment.map(function(s,i){var total=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);
    return'<tr style="background:'+(i%2===0?'#fff':'#f8fafc')+'">'+
    '<td class="num-td">'+(i+1)+'</td><td class="name-td"><span class="clip-name">'+esc(s.name)+'</span></td>'+ 
    '<td class="money-td">'+moneyHtml(s.price)+'</td><td class="unit-td">'+esc(normalizeUnit(s.unit))+'</td><td class="qty-td">'+s.qty+'</td>'+ 
    '<td class="money-td sum-td" style="color:'+color+'">'+kpDiscCell(s,total)+'</td></tr>';
  }).join('');
  var pdfTableHead='<table><colgroup><col style="width:22px"><col><col style="width:78px"><col style="width:34px"><col style="width:28px"><col style="width:102px"></colgroup><thead><tr><th>#</th><th>Наименование</th><th>Цена</th><th>Ед.</th><th>Кол.</th><th>Сумма</th></tr></thead><tbody>';
  var pdfTableEnd='</tbody></table>';
  var hasPdfEquipment = equipment.length > 0;
  var hasPdfWorks = services.length > 0;
  var usePdfStageLabels = extraStages.length > 0;
  var pdfSections = '';
  if(hasPdfEquipment) pdfSections += '<div class="sec-title">Оборудование</div>'+pdfTableHead+eqRows+pdfTableEnd;
  if(hasPdfWorks){var pwl=usePdfStageLabels?'Этап 1':(hasPdfEquipment?'Работы':'');pdfSections+=(pwl?'<div class="sec-title">'+pwl+'</div>':'')+pdfTableHead+sRows+pdfTableEnd;}
  extraStages.forEach(function(stage,si){if(!stage.items.length)return;var stLabel='Этап '+(si+2)+(stage.title?' — '+stage.title:'');var stRows=stage.items.map(function(s,i){var total=(parseFloat(s.price)||0)*(parseFloat(s.qty)||1);return'<tr style="background:'+(i%2===0?'#fff':'#f8fafc')+'"><td class="num-td">'+(i+1)+'</td><td class="name-td"><span class="clip-name">'+esc(s.name)+'</span></td><td class="money-td">'+moneyHtml(s.price)+'</td><td class="unit-td">'+esc(normalizeUnit(s.unit))+'</td><td class="qty-td">'+s.qty+'</td><td class="money-td sum-td" style="color:'+color+'">'+kpDiscCell(s,total)+'</td></tr>';}).join('');pdfSections+='<div class="sec-title">'+stLabel+'</div>'+pdfTableHead+stRows+pdfTableEnd;});
  if(!hasPdfEquipment&&!hasPdfWorks&&!extraStages.some(function(s){return s.items.length>0;})) pdfSections = '<div style="padding:14px;border:1px solid #eee;border-radius:8px;color:#777">Позиции не добавлены</div>';
  var logoH=logoDataURL?'<img src="'+logoDataURL+'" style="max-height:50px;max-width:140px;object-fit:contain;display:block;margin-bottom:4px">':'';
  var masterH='';
  if(settings.company)masterH+='<div style="font-size:15px;font-weight:800;color:#111;margin-bottom:2px;word-break:normal;overflow-wrap:normal;white-space:normal;hyphens:none;word-break:keep-all;max-width:100%;overflow:hidden">'+esc(settings.company)+'</div>';
  var ct=[getPhoneWithDialCode('s-phone')||settings.phone,settings.email].filter(Boolean).join(' · ');if(ct)masterH+='<div style="font-size:11px;color:#555;word-break:normal;overflow-wrap:normal;white-space:normal;hyphens:none;word-break:keep-all;max-width:100%;overflow:hidden">'+ct+'</div>';
  var dt=esc([settings.city,kpCompanyIds()].filter(Boolean).join(' · '));if(dt)masterH+='<div style="font-size:10px;color:#888;word-break:normal;overflow-wrap:normal;white-space:normal;hyphens:none;word-break:keep-all;max-width:100%;overflow:hidden">'+dt+'</div>';
  var discH=t.discount>0?'<tr><td style="color:#444">'+kpDiscLabel()+'</td><td class="money-td" style="color:#c00">−'+moneyHtml(t.discount)+'</td></tr>':'';
  var prepayH=t.prepay>0?'<tr><td style="color:#059669">Предоплата:</td><td class="money-td" style="color:#059669">−'+moneyHtml(t.prepay)+'</td></tr>':'';
  var photosH='';
  if(quotePhotos.length){photosH='<div style="margin-top:18px;padding-top:12px;border-top:2px solid '+color+'"><div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:'+color+';margin-bottom:8px">Фото оборудования</div><div style="display:grid;grid-template-columns:repeat('+Math.min(quotePhotos.length,3)+',1fr);gap:8px;align-items:start">'+quotePhotos.map(function(p){return'<img src="'+p.dataURL+'" style="width:100%;height:auto;max-height:160px;object-fit:contain;border-radius:4px;border:1px solid #ddd;display:block">';}).join('')+'</div></div>';}
  var footer=esc(kpCompanyFooter());
  var pdfTitle='КП_'+safeFileName(c.name||'Клиент')+'_'+num;
  var html='<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no"><title>'+esc(pdfTitle)+'</title>'+
    '<style>'+
    '*{box-sizing:border-box;margin:0;padding:0}'+
    'html,body{width:100%;max-width:100%;overflow-x:hidden;background:#fff}'+
    'body{font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:12px;color:#222;padding:14px;word-break:break-word;overflow-wrap:anywhere}'+
    'body *{max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;word-break:break-word}'+
    '.hdr{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:12px;border-bottom:3px solid '+color+';margin-bottom:14px;overflow:hidden}'+'.hdr>div:first-child{min-width:0;max-width:58%;overflow:hidden;word-break:normal;overflow-wrap:normal;white-space:normal}'+'.hdr>div:last-child{flex:0 0 170px;max-width:170px;min-width:150px;text-align:right;word-break:normal;overflow-wrap:normal}'+
    '.hdr>div{min-width:0;word-break:normal;overflow-wrap:normal}'+
    '.kpt{text-align:right;font-size:15px;font-weight:900;color:'+color+';line-height:1.15;white-space:normal;word-break:normal;overflow-wrap:normal;hyphens:none;word-break:keep-all}'+
    '.cb{background:#f8fafc;border-radius:6px;padding:10px 12px;margin-bottom:14px;overflow:hidden}'+
    '.sec-title{font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:1px;color:'+color+';margin:10px 0 6px}'+
    '.cg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 12px;font-size:10.5px}'+
    '.cg>div{min-width:0;white-space:normal;overflow-wrap:anywhere;word-break:break-word}'+
    'table{width:100%;max-width:100%;border-collapse:collapse;margin-bottom:10px;table-layout:fixed;overflow:hidden}'+
    'thead tr{background:'+color+'}thead th{padding:7px 5px;color:#fff;font-size:9px;text-align:left;white-space:normal;overflow:hidden;vertical-align:middle;line-height:1.15}'+
    'thead th:nth-child(1){width:22px;text-align:center}'+
    'thead th:nth-child(2){width:auto}'+
    'thead th:nth-child(3){text-align:right;width:78px}'+
    'thead th:nth-child(4){text-align:center;width:34px;vertical-align:middle;white-space:nowrap;word-break:normal;overflow-wrap:normal}'+
    'thead th:nth-child(5){text-align:center;width:28px;vertical-align:middle;white-space:nowrap;word-break:normal;overflow-wrap:normal}thead th:nth-child(6){text-align:right;width:108px}'+
    'tbody td{padding:6px 5px;border-bottom:1px solid #eee;font-size:10.5px;white-space:normal;overflow:visible;text-overflow:clip;vertical-align:top}'+
    '.num-td{text-align:center!important;color:#888;width:22px!important}'+
    '.name-td{word-break:break-word;overflow-wrap:anywhere}'+
    '.clip-name{display:block;line-height:1.25;white-space:normal;overflow:visible}'+
    '.unit-td,.qty-td{text-align:center!important;font-size:10px;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important}'+
    '.money-td{text-align:right!important;font-weight:700;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;overflow:hidden!important}'+
    '.money-nowrap{display:inline-block;max-width:100%;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;line-height:1.05;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.35px}'+
    '.tot{display:flex;justify-content:flex-end;margin-bottom:12px;width:100%;overflow:hidden}.tot table{width:100%;max-width:330px;min-width:0;table-layout:fixed}'+
    '.tot td{padding:4px 0;font-size:11px;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;overflow:hidden}.tot td:first-child{width:110px}.tot td:last-child{text-align:right;padding-left:10px;width:220px}'+
    '.grand td{font-size:14px;font-weight:900;color:'+color+';border-top:2px solid '+color+';padding-top:8px}'+
    'a{color:inherit;text-decoration:none}'+
    '.ftr{margin-top:18px;padding-top:10px;border-top:1px solid #ddd;display:flex;justify-content:space-between;gap:10px;font-size:9px;color:#aaa;overflow:hidden}.ftr>div{min-width:0}'+
    '.pbtn{display:block;width:100%;padding:14px;margin-bottom:14px;background:'+color+';color:#fff;border:none;border-radius:8px;font-size:15px;font-weight:700;cursor:pointer}'+
    '@media(max-width:520px){body{padding:10px;font-size:10.5px}.hdr{gap:8px}.hdr>div:first-child{max-width:55%}.hdr>div:last-child{flex:0 0 148px;max-width:148px;min-width:148px}.kpt{font-size:12px;word-break:normal;overflow-wrap:normal;hyphens:none;word-break:keep-all}.cg{grid-template-columns:minmax(0,1fr);font-size:10px}thead th{font-size:8.5px;padding:6px 3px}tbody td{font-size:9.5px;padding:5px 3px}thead th:nth-child(3){width:72px}thead th:nth-child(4){width:32px}thead th:nth-child(5){width:26px}thead th:nth-child(6){width:98px}.money-nowrap{letter-spacing:-.45px}.tot table{max-width:210px}.grand td{font-size:13px}}'+
    '@media print{.pbtn{display:none}@page{size:A4;margin:0}html,body{background:#fff;margin:0!important;padding:0!important;overflow:visible}body::before,body::after{display:none!important}.print-sheet{padding:12mm 14mm}}'+
    '</style></head><body>'+
    '<button class="pbtn" data-kp-click="window.print()">Сохранить как PDF</button><div class="print-sheet">'+
    '<div class="hdr"><div>'+logoH+masterH+'</div>'+
    '<div><div class="kpt">КОММЕРЧЕСКОЕ<br/>ПРЕДЛОЖЕНИЕ</div><div style="font-size:10px;color:#888;text-align:right;margin-top:4px">№ '+num+' от '+today+'</div></div></div>'+
    '<div class="cb"><div style="font-size:9px;text-transform:uppercase;letter-spacing:1px;color:#999;font-weight:700;margin-bottom:6px">Клиент</div>'+
    '<div class="cg"><div><b>ФИО:</b> '+esc(c.name)+'</div><div><b>Тел:</b> '+esc(c.phone)+'</div>'+
    (c.email?'<div><b>Email:</b> '+esc(c.email)+'</div>':'<div></div>')+
    (c.city?'<div><b>Город:</b> '+esc(c.city)+'</div>':'<div></div>')+
    (c.addr?'<div style="grid-column:1/-1"><b>Адрес:</b> '+esc(c.addr)+'</div>':'')+
    '</div></div>'+
    pdfSections+
    '<div class="tot"><table>'+
    (t.equipmentSubtotal>0?'<tr><td style="color:#444">Оборудование:</td><td class="money-td">'+moneyHtml(t.equipmentSubtotal)+'</td></tr>':'')+
    (function(){if(!extraStages.length)return'';var s1s=services.reduce(function(s,x){return s+(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);},0);var r='<tr><td style="color:#444">Этап 1:</td><td class="money-td">'+moneyHtml(s1s)+'</td></tr>';extraStages.forEach(function(stage,si){var ss=stage.items.reduce(function(s,x){return s+(parseFloat(x.price)||0)*(parseFloat(x.qty)||1);},0);r+='<tr><td style="color:#444">Этап '+(si+2)+(stage.title?' — '+stage.title:'')+':</td><td class="money-td">'+moneyHtml(ss)+'</td></tr>';});return r;})()+
    (t.worksSubtotal>0&&(t.equipmentSubtotal>0||extraStages.length>0)?'<tr><td style="color:#444">'+(extraStages.length>0?'Работы итого:':'Работы:')+'</td><td class="money-td">'+moneyHtml(t.worksSubtotal)+'</td></tr>':'')+
    '<tr><td style="color:#444">Итого:</td><td class="money-td">'+moneyHtml(t.subtotal)+'</td></tr>'+discH+prepayH+'<tr class="grand"><td>К ОПЛАТЕ:</td><td class="money-td">'+moneyHtml(t.grand,'grand-money')+'</td></tr></table></div>'+
    (c.notes?'<div style="background:#fffbf0;border-left:3px solid #f0a020;padding:8px 12px;border-radius:3px;margin-top:10px;font-size:11px;overflow-wrap:anywhere;word-break:break-word;white-space:normal;max-width:100%;overflow:hidden"><b>Примечание:</b> '+esc(c.notes)+'</div>':'')+
    (settings.warranty?'<div style="background:#f0f8ff;border-left:3px solid '+color+';padding:8px 12px;border-radius:3px;margin-top:10px;font-size:11px;color:#445;overflow-wrap:anywhere;word-break:break-word;white-space:normal">'+esc(settings.warranty)+'</div>':'')+
    photosH+
    '<div class="ftr"><div>'+footer+'</div><div>'+esc(settings.signature||'')+'</div></div></div>'+
    '</body></html>';
  var w=(window.kpDocWin?kpDocWin():window.open('','_blank'));
  if(w){w.document.write(html);w.document.close();if(window.kpOn)kpOn.attach(w);try{w.document.title=pdfTitle;}catch(e){}}
  else toast('Разрешите всплывающие окна','error');
}

async function saveToHistory(){
  if(!isLoggedIn()){showPublicLanding();toast('Введите ключ доступа','error');return;}

  if(!validateClient()){nextStep(1);return;}
  var c=getClientData(),t=getTotals(),num=kpDraftNumFree()||generateQuoteNumber();
  var respName=currentEmployeeData?currentEmployeeData.name:(currentKeyData?(currentKeyData.master_name||''):'');
  var existingStatus = 'new';
  if(window._kpEditSourceId){
    var existingH = historyData.find(function(x){return x.id===window._kpEditSourceId;});
    if(existingH) existingStatus = existingH.status || 'new';
  }
  var editLog=[];
  if(window._kpEditSourceId){
    var prev=window._kpEditBaseLog||[];
    editLog=prev.concat([{name:respName,at:new Date().toISOString()}]);
    window._kpEditSourceId=null;window._kpEditBaseLog=null;
  }
  var entry={num:num,date:new Date().toLocaleDateString('ru-RU'),clientName:c.name,clientPhone:c.phone,total:t.total,prepay:t.prepay,servicesCount:services.length,services:JSON.parse(JSON.stringify(services)),equipment:JSON.parse(JSON.stringify(equipment)),extraStages:JSON.parse(JSON.stringify(extraStages)),client:Object.assign({},c),discount:{val:parseFloat(document.getElementById('discountVal').value)||0,type:document.getElementById('discountType').value,scope:kpDiscScope},responsible_name:respName,status:existingStatus};
  if(editLog.length)entry.edit_log=editLog;
  if(window.kpCf&&!kpCf.formApply(entry))return;
  var args=Object.assign(rpcAuthParams(),{p_client_name:c.name,p_client_phone:c.phone,p_total:t.total,p_data:entry});
  var res=await sb.rpc('kp_save_quote',args);
  if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка сохранения'),'error');return;}
  entry.id=res.data.id;if(res.data.num)entry.num=res.data.num;historyData.unshift(entry);window._kpLastSaved={num:entry.num,phone:c.phone||''};window._kpDraftNum=null;updateHistoryBadge();hideUpdateKpBtn();toast('КП сохранено ✓','success');
}

async function updateToHistory(){
  if(!isLoggedIn()){showPublicLanding();toast('Введите ключ доступа','error');return;}
  if(!window._kpEditSourceId){toast('Нет активного КП для перезаписи','error');return;}
  if(!validateClient()){nextStep(1);return;}
  var existingIdx=historyData.findIndex(function(x){return x.id===window._kpEditSourceId;});
  if(existingIdx<0){toast('КП не найдено в истории','error');return;}
  var existingH=historyData[existingIdx];
  var c=getClientData(),t=getTotals();
  var respName=currentEmployeeData?currentEmployeeData.name:(currentKeyData?(currentKeyData.master_name||''):'');
  var prev=window._kpEditBaseLog||[];
  var editLog=prev.concat([{name:respName,at:new Date().toISOString()}]);
  var entry=Object.assign({},existingH,{
    date:new Date().toLocaleDateString('ru-RU'),
    clientName:c.name,clientPhone:c.phone,
    total:t.total,prepay:t.prepay,servicesCount:services.length,
    services:JSON.parse(JSON.stringify(services)),
    equipment:JSON.parse(JSON.stringify(equipment)),
    extraStages:JSON.parse(JSON.stringify(extraStages)),
    client:Object.assign({},c),
    discount:{val:parseFloat(document.getElementById('discountVal').value)||0,type:document.getElementById('discountType').value,scope:kpDiscScope},
    responsible_name:respName,
    edit_log:editLog
  });
  if(window.kpCf&&!kpCf.formApply(entry))return;
  var oldId=window._kpEditSourceId;
  // правим ту же сделку (номер, связи с чатами, выездами и 1С остаются)
  var saveArgs=Object.assign(rpcAuthParams(),{p_quote_id:oldId,p_client_name:c.name,p_client_phone:c.phone,p_total:t.total,p_data:entry});
  var saveRes=await sb.rpc('kp_replace_quote',saveArgs);
  if(saveRes.error||rpcFailed(saveRes)){toast(rpcMsg(saveRes,'Ошибка сохранения'),'error');return;}
  entry.id=saveRes.data.id;if(saveRes.data.num)entry.num=saveRes.data.num;
  historyData.splice(existingIdx,1,entry);
  window._kpLastSaved={num:entry.num,phone:c.phone||''};
  window._kpEditSourceId=null;window._kpEditBaseLog=null;
  updateHistoryBadge();hideUpdateKpBtn();toast('КП перезаписано ✓','success');
}

// номер КП, которое сейчас открыто в редакторе (для привязки монтажа к сделке)
// номер для предпросмотра, PDF и документов: у открытого на правку КП — его номер,
// у только что сохранённого — сохранённый, у нового — один черновой номер до сохранения
function kpDocNum(){
  var c=typeof getClientData==='function'?getClientData():{};
  var n=kpCurrentQuoteNum(c);if(n)return n;
  if(!kpDraftNumFree())window._kpDraftNum=generateQuoteNumber();
  return window._kpDraftNum;
}
function kpDraftNumFree(){
  var d=window._kpDraftNum;if(!d)return '';
  return (historyData||[]).some(function(h){return h&&String(h.num)===String(d);})?'':d;
}
function kpCurrentQuoteNum(c){
  if(window._kpEditSourceId){var h=(historyData||[]).find(function(x){return x.id===window._kpEditSourceId;});if(h&&h.num)return String(h.num);}
  var l=window._kpLastSaved,d=function(p){return String(p||'').replace(/\D/g,'').slice(-10);};
  if(l&&c&&d(l.phone)&&d(l.phone)===d(c.phone))return String(l.num);
  return '';
}

function showUpdateKpBtn(){var b=document.getElementById('updateKpBtn');if(b)b.style.display='';}
function hideUpdateKpBtn(){var b=document.getElementById('updateKpBtn');if(b)b.style.display='none';}

var _historyFilter={q:'',dateFrom:'',dateTo:'',clientName:'',status:''};
var _historyPage=1;
var _historyPageSize=20;

function applyHistoryFilters(){
  var q=(document.getElementById('historySearchInput')||{}).value||'';
  var df=(document.getElementById('historyDateFrom')||{}).value||'';
  var dt=(document.getElementById('historyDateTo')||{}).value||'';
  var st=(document.getElementById('historyStatusFilter')||{}).value||'';
  _historyFilter.q=q.trim();
  _historyFilter.dateFrom=df;
  _historyFilter.dateTo=dt;
  _historyFilter.status=st;
  _historyPage=1;
  var clearBtn=document.getElementById('historyClearBtn');
  var hasFilter=_historyFilter.q||_historyFilter.dateFrom||_historyFilter.dateTo||_historyFilter.clientName||_historyFilter.status;
  if(clearBtn)clearBtn.style.display=hasFilter?'':'none';
  renderHistory();
}

function clearHistoryFilters(){
  _historyFilter={q:'',dateFrom:'',dateTo:'',clientName:'',status:''};
  var si=document.getElementById('historySearchInput');if(si)si.value='';
  var df=document.getElementById('historyDateFrom');if(df)df.value='';
  var dt=document.getElementById('historyDateTo');if(dt)dt.value='';
  var sf=document.getElementById('historyStatusFilter');if(sf)sf.value='';
  var clearBtn=document.getElementById('historyClearBtn');if(clearBtn)clearBtn.style.display='none';
  var lbl=document.getElementById('historyFilterLabel');if(lbl)lbl.style.display='none';
  renderHistory();
}

function setHistoryClientFilter(name){
  _historyFilter.clientName=name||'';
  var si=document.getElementById('historySearchInput');
  if(si){si.value='';} // очищаем текстовый поиск, фильтр по клиенту отдельно
  var clearBtn=document.getElementById('historyClearBtn');
  if(clearBtn)clearBtn.style.display=name?'':'none';
  var lbl=document.getElementById('historyFilterLabel');
  if(lbl){
    if(name){lbl.style.display='block';lbl.textContent='Фильтр: клиент «'+name+'»';}
    else{lbl.style.display='none';}
  }
  renderHistory();
}

function _getFilteredHistory(){
  var role=getCrmRole();
  var myName=currentEmployeeData?currentEmployeeData.name:(currentKeyData?(currentKeyData.master_name||''):'');
  var data=historyData;
  if(role==='master'&&myName)data=historyData.filter(function(h){return h.responsible_name===myName;});
  var q=(_historyFilter.q||'').toLowerCase();
  if(q){var qDigits=q.replace(/\D/g,'');data=data.filter(function(h){if((h.clientName||'').toLowerCase().indexOf(q)>-1)return true;if(String(h.num||'').indexOf(q)>-1)return true;if(qDigits.length>=4){var ph=(h.clientPhone||'').replace(/\D/g,'');if(ph&&ph.indexOf(qDigits)>-1)return true;}return false;});}
  if(_historyFilter.clientName)data=data.filter(function(h){return(h.clientName||'').toLowerCase()===_historyFilter.clientName.toLowerCase();});
  if(_historyFilter.status)data=data.filter(function(h){return(h.status||'new')===_historyFilter.status;});
  if(_historyFilter.dateFrom||_historyFilter.dateTo){
    data=data.filter(function(h){
      if(!h.date)return true;
      var parts=h.date.split('.');if(parts.length<3)return true;
      var d=parts[2]+'-'+parts[1]+'-'+parts[0];
      if(_historyFilter.dateFrom&&d<_historyFilter.dateFrom)return false;
      if(_historyFilter.dateTo&&d>_historyFilter.dateTo)return false;
      return true;
    });
  }
  return data;
}

function renderHistory(){
  var list=document.getElementById('historyList');
  var role=getCrmRole();
  var readOnly=!kpCanEditKP();
  var data=_getFilteredHistory();
  var hasFilter=(_historyFilter.q||'')||_historyFilter.clientName||_historyFilter.dateFrom||_historyFilter.dateTo;
  if(!data.length){
    list.innerHTML=hasFilter
      ?'<div class="empty-state"><div class="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></div><p>Ничего не найдено</p></div>'
      :'<div class="empty-state"><div class="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg></div><p>История пуста</p></div>';
    return;
  }
  var totalFiltered=data.length;
  var totalPages=Math.max(1,Math.ceil(totalFiltered/_historyPageSize));
  if(_historyPage>totalPages)_historyPage=totalPages;
  var pageData=data.slice((_historyPage-1)*_historyPageSize,_historyPage*_historyPageSize);

  var used=historyData.length;
  var counter=!currentKeyData.is_admin&&used?'<div style="margin-bottom:12px;font-size:12px;color:var(--text2);padding:4px 0">КП сохранено: <strong>'+used+'</strong></div>':'';
  // стадии — общий список компании (stages.js)

  // Bulk-панель
  var bulkBar=!readOnly?'<div id="historyBulkBar" style="display:none;align-items:center;gap:10px;padding:6px 16px 10px;flex-wrap:wrap">'+
    '<span id="historyBulkCount" style="font-size:13px;color:var(--text2)"></span>'+
    '<button class="btn btn-danger btn-sm" data-kp-click="deleteSelectedHistory()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg> Удалить выбранные</button>'+
    '<button class="btn btn-ghost btn-sm" data-kp-click="selectAllHistory()">Выбрать все</button>'+
    '<button class="btn btn-ghost btn-sm" data-kp-click="clearHistorySelection()">Снять выделение</button>'+
  '</div>':'';

  list.innerHTML=counter+bulkBar+pageData.map(function(h){
    var respBadge=h.responsible_name?'<span class="kp-resp-badge">'+esc(h.responsible_name)+'</span>':'';
    var editLog=h.edit_log&&h.edit_log.length?h.edit_log:null;
    var editHtml='';
    if(editLog){
      var last=editLog[editLog.length-1];
      var lastDate=last.at?new Date(last.at).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
      var logRows=editLog.map(function(e,i){var d=e.at?new Date(e.at).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'';return'<div class="kp-edit-row">'+(i+1)+'. '+esc(e.name||'—')+' — '+d+'</div>';}).join('');
      editHtml='<div class="kp-edit-wrap"><span class="kp-edit-last" data-kp-click="this.parentElement.classList.toggle(\'open\')">изм: '+esc(last.name||'—')+' '+lastDate+' ▸</span><div class="kp-edit-log">'+logRows+'</div></div>';
    }
    var stDef=kpSt(h.status);
    var stBadge=!readOnly
      ?'<span class="deal-st kp-st kp-status-btn" style="--st-c:'+stDef.c+'" data-kp-click="changeKpStatusInline('+h.id+',this)">'+esc(stDef.n)+' ▾</span>'
      :kpStBadge(h.status);
    var cb=!readOnly?'<input type="checkbox" class="history-cb" data-id="'+h.id+'" data-kp-change="toggleHistoryCheck(this)">':'';
    return'<div class="history-item" data-id="'+h.id+'">'+
    (cb?'<div class="history-cb-wrap">'+cb+'</div>':'')+
    '<div class="history-info">'+
    '<div class="history-name">'+esc(h.clientName)+respBadge+'</div>'+
    '<div class="history-meta"><span>№ '+h.num+'</span><span>'+h.date+'</span><span>'+esc(h.clientPhone)+'</span><span>'+h.servicesCount+' '+_plural(h.servicesCount,'услуга','услуги','услуг')+'</span>'+stBadge+'</div>'+editHtml+
    '</div>'+
    '<div class="history-amount">'+fmt(h.total)+'</div>'+
    '<div class="history-actions">'+
    (!readOnly?'<button class="btn btn-ghost btn-sm" title="Редактировать (загрузить)" data-kp-click="loadFromHistory('+h.id+')" style="display:flex;align-items:center;justify-content:center"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>':'')+
    (!readOnly?'<button class="btn btn-ghost btn-sm" title="Создать копию" data-kp-click="copyFromHistory('+h.id+')" style="display:flex;align-items:center;justify-content:center"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>':'')+
    (!readOnly?'<button class="btn btn-danger btn-sm" data-kp-click="deleteFromHistory('+h.id+')">✕</button>':'')+
    (readOnly?'<button class="btn btn-ghost btn-sm" data-kp-click="openHistoryPreview('+h.id+')">Просмотр</button>':'')+
    '</div></div>';
  }).join('');

  // Пагинация
  if(totalPages>1){
    var pages='<div class="history-pagination">';
    pages+='<button class="history-pg-btn" '+((_historyPage<=1)?'disabled':'')+' data-kp-click="gotoHistoryPage('+(_historyPage-1)+')">‹</button>';
    for(var pi=1;pi<=totalPages;pi++){
      if(pi===1||pi===totalPages||Math.abs(pi-_historyPage)<=1){
        pages+='<button class="history-pg-btn'+(pi===_historyPage?' active':'')+'" data-kp-click="gotoHistoryPage('+pi+')">'+pi+'</button>';
      } else if(Math.abs(pi-_historyPage)===2){
        pages+='<span class="history-pg-dots">…</span>';
      }
    }
    pages+='<button class="history-pg-btn" '+((_historyPage>=totalPages)?'disabled':'')+' data-kp-click="gotoHistoryPage('+(_historyPage+1)+')">›</button>';
    pages+='<span class="history-pg-info">'+totalFiltered+' КП</span>';
    pages+='</div>';
    list.insertAdjacentHTML('beforeend',pages);
  }
}

var _historySelectedIds=new Set();

function toggleHistoryCheck(cb){
  var id=parseInt(cb.dataset.id);
  if(cb.checked)_historySelectedIds.add(id);else _historySelectedIds.delete(id);
  _updateHistoryBulkBar();
}

function _updateHistoryBulkBar(){
  var bar=document.getElementById('historyBulkBar');
  if(!bar)return;
  var n=_historySelectedIds.size;
  bar.style.display=n?'flex':'none';
  var cnt=document.getElementById('historyBulkCount');
  if(cnt)cnt.textContent='Выбрано: '+n;
}

function clearHistorySelection(){
  _historySelectedIds.clear();
  document.querySelectorAll('.history-cb').forEach(function(cb){cb.checked=false;});
  _updateHistoryBulkBar();
}

function selectAllHistory(){
  // Выбираем все отфильтрованные КП (не только текущую страницу)
  var filtered=_getFilteredHistory();
  filtered.forEach(function(h){_historySelectedIds.add(h.id);});
  document.querySelectorAll('.history-cb').forEach(function(cb){
    cb.checked=true;
  });
  _updateHistoryBulkBar();
  toast('Выбрано '+filtered.length+' КП','info');
}

async function deleteSelectedHistory(){
  var ids=Array.from(_historySelectedIds);
  if(!ids.length)return;
  if(!confirm('Удалить '+ids.length+' КП? Директор сможет восстановить их из журнала в течение месяца.'))return;
  var failed=0;
  for(var i=0;i<ids.length;i++){
    var id=ids[i];
    if(sb&&typeof rpcAuthParams==='function'){
      var res=await sb.rpc('kp_delete_quote',Object.assign(rpcAuthParams(),{p_quote_id:id}));
      if(res.error||rpcFailed(res)){failed++;continue;}
    }
    historyData=historyData.filter(function(h){return h.id!==id;});
  }
  _historySelectedIds.clear();
  updateHistoryBadge();
  if(document.getElementById('page-analytics')&&document.getElementById('page-analytics').style.display!=='none')renderAnalyticsPage();
  renderHistory();
  toast(failed?'Удалено '+(ids.length-failed)+', ошибок '+failed:'Удалено '+ids.length+' КП',failed?'error':'success');
}

function gotoHistoryPage(p){
  _historyPage=p;
  _historySelectedIds.clear();
  renderHistory();
  document.getElementById('historyList').scrollIntoView({behavior:'smooth',block:'start'});
}

function exportHistoryCSV(){
  var data;
  if(_historySelectedIds&&_historySelectedIds.size>0){
    data=historyData.filter(function(h){return _historySelectedIds.has(h.id);});
  }else{
    data=_getFilteredHistory();
  }
  var _ch=window.kpCf?kpCf.csvHead('d'):[];
  var rows=[['№ КП','Дата','Клиент','Телефон','Услуг','Сумма','Статус','Ответственный'].concat(_ch)];
  data.forEach(function(h){
    rows.push([h.num||'',h.date||'',h.clientName||'',h.clientPhone||'',h.servicesCount||0,h.total||0,kpStName(h.status),h.responsible_name||''].concat(_ch.length?kpCf.csvVals('d',h.cf):[]));
  });
  var csv=rows.map(function(r){return r.map(function(c){return'"'+String(c).replace(/"/g,'""')+'"';}).join(';');}).join('\r\n');
  var bom='﻿';
  var blob=new Blob([bom+csv],{type:'text/csv;charset=utf-8;'});
  var url=URL.createObjectURL(blob);
  var a=document.createElement('a');
  a.href=url;a.download='history_kp_'+new Date().toISOString().slice(0,10)+'.csv';
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Экспорт готов ✓','success');
}

function changeKpStatusInline(id,el){
  var existing=document.getElementById('kpStatusDrop');
  if(existing){var wasFor=existing.dataset.forId;existing.remove();if(String(wasFor)===String(id))return;}
  var ST=kpStages();
  var drop=document.createElement('div');
  drop.id='kpStatusDrop';drop.dataset.forId=String(id);drop.className='kp-status-drop';
  drop.innerHTML=ST.map(function(s){return'<div class="kp-status-drop-item deal-st kp-st" style="--st-c:'+s.c+'" data-kp-click="setKpStatus('+id+',\''+kpJs(s.k)+'\')">'+esc(s.n)+'</div>';}).join('');
  document.body.appendChild(drop);
  var r=el.getBoundingClientRect();
  drop.style.top=(r.bottom+window.scrollY+4)+'px';
  drop.style.left=Math.min(r.left,window.innerWidth-160)+'px';
  setTimeout(function(){
    document.addEventListener('click',function closer(e){
      if(!drop.contains(e.target)&&e.target!==el){drop.remove();document.removeEventListener('click',closer);}
    });
  },10);
}

function setKpStatus(id,status){
  var drop=document.getElementById('kpStatusDrop');if(drop)drop.remove();
  var h=historyData.find(function(x){return x.id===id;});if(!h)return;
  h.status=status;
  renderHistory();
  if(document.getElementById('page-analytics')&&document.getElementById('page-analytics').style.display!=='none')renderAnalyticsPage();
  toast('Статус обновлён ✓','success');
  // Пробуем сохранить в БД тихо (функция может не поддерживаться)
  if(sb&&typeof rpcAuthParams==='function'){
    sb.rpc('kp_update_quote_status',Object.assign(rpcAuthParams(),{p_id:id,p_status:status}));
  }
}

function refreshNotifs(){
  var jobs=window.getScheduleJobs?window.getScheduleJobs():[];
  var list=document.getElementById('notifList');
  var dot=document.getElementById('notifDot');
  if(!list)return;
  var pad2=function(n){return String(n).padStart(2,'0');};
  var dk=function(d){return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());};
  var today=new Date();today.setHours(0,0,0,0);
  var tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);
  var todayKey=dk(today),tomorrowKey=dk(tomorrow);
  var VLAB={inspection:'Осмотр',first_stage:'Первый этап',second_stage:'Второй этап',one_stage:'Монтаж',route:'Закладка трассы',ready_route:'Монтаж на трассу',maintenance:'Тех. обслуживание',repair:'Ремонт',warranty:'Гарантия'};
  var notifs=[];
  (jobs||[]).forEach(function(j){
    var urgency=j.date===todayKey?'today':j.date===tomorrowKey?'tomorrow':null;
    if(!urgency)return;
    notifs.push({urgency:urgency,label:urgency==='today'?'Сегодня':'Завтра',client:j.clientName||'Клиент',type:VLAB[j.visitType]||j.visitType||'',time:j.start||'',id:j.id});
  });
  // Дни рождения контактов и сотрудников
  var _bdayTodayMD=pad2(today.getMonth()+1)+'-'+pad2(today.getDate());
  var _bdayTomMD=pad2(tomorrow.getMonth()+1)+'-'+pad2(tomorrow.getDate());
  function _checkBdayList(arr,typeLabel){
    if(!arr||!arr.length)return;
    arr.forEach(function(c){
      if(!c.birthday)return;
      var bp=String(c.birthday).split('-');if(bp.length<3)return;
      var bMD=bp[1]+'-'+bp[2];
      var urgency=bMD===_bdayTodayMD?'today':bMD===_bdayTomMD?'tomorrow':null;
      if(!urgency)return;
      notifs.push({urgency:urgency,label:urgency==='today'?'Сегодня':'Завтра',client:c.name||'',type:typeLabel,time:'',id:'b_'+c.id,isBirthday:true});
    });
  }
  if(typeof contactsData!=='undefined')_checkBdayList(contactsData,'День рождения (клиент)');
  // teamData — для всех пользователей (из kp_get_user_data); employeesData — только у директора
  var _empBdaySrc=(typeof employeesData!=='undefined'&&employeesData.length)?employeesData
    :(typeof teamData!=='undefined'?teamData:[]);
  _checkBdayList(_empBdaySrc,'День рождения (сотрудник)');
  notifs.sort(function(a,b){return a.urgency==='today'?-1:1;});
  if(!notifs.length){
    list.innerHTML='<div style="padding:20px;text-align:center;color:var(--text3);font-size:13px">Нет предстоящих визитов</div>';
    if(dot)dot.style.display='none';return;
  }
  if(dot)dot.style.display='';
  list.innerHTML=notifs.map(function(n){
    var clr=n.isBirthday?'#a855f7':n.urgency==='today'?'#ef4444':'#f59e0b';
    var icon=n.isBirthday
      ?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="'+clr+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/><line x1="12" y1="3" x2="12" y2="1"/><path d="M9 7c0-1.5 1.5-2 3-1s3 0 3-1"/></svg>'
      :n.urgency==='today'
        ?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="'+clr+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'
        :'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="'+clr+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
    var dest=n.isBirthday?'contacts':'schedule';
    return'<div class="notif-item" data-kp-click="navTo(\''+kpJs(dest)+'\')" style="cursor:pointer">'
      +'<div class="notif-icon" style="background:'+clr+'22">'+icon+'</div>'
      +'<div class="notif-body">'
      +'<div class="notif-title">'+n.label+': '+esc(n.client)+'</div>'
      +'<div class="notif-sub">'+(n.type||'')+(n.time?' · '+n.time:'')+'</div>'
      +'</div></div>';
  }).join('');
}

function openHistoryPreview(id){
  var h=historyData.find(function(x){return x.id===id;});if(!h)return;
  // Загружаем КП только для просмотра — без установки _kpEditSourceId
  loadFromHistory(id);
  // Блокируем все поля и кнопки действий
  setTimeout(function(){
    var wrap=document.getElementById('appWrap');
    if(!wrap)return;
    ['c-name','c-phone','c-email','c-addr','c-inn','discountVal','prepayVal'].forEach(function(id){
      var el=document.getElementById(id);if(el)el.setAttribute('readonly','');
    });
    var saveBtn=document.getElementById('saveKpBtn');
    if(saveBtn)saveBtn.style.display='none';
    var addServiceBtn=document.querySelector('.add-service-btn');
    if(addServiceBtn)addServiceBtn.style.display='none';
  },100);
  navTo('new');
  toast('Режим просмотра КП','info');
}

function loadFromHistory(id){
  var h=historyData.find(function(x){return x.id===id;});if(!h)return;
  window._kpEditSourceId=id;
  window._kpEditBaseLog=h.edit_log||[];window._kpLastSaved=null;window._kpDraftNum=null;
  document.getElementById('c-name').value=h.client.name||'';
  document.getElementById('c-phone').value=stripDialCodeForInput(h.client.phone||'');
  document.getElementById('c-email').value=h.client.email||'';
  document.getElementById('c-city').value=h.client.city||'';
  document.getElementById('c-addr').value=h.client.addr||'';
  document.getElementById('c-notes').value=h.client.notes||'';
  services=JSON.parse(JSON.stringify(h.services||[]));
  equipment=JSON.parse(JSON.stringify(h.equipment||[]));
  extraStages=JSON.parse(JSON.stringify(h.extraStages||[]));
  if(h.discount){document.getElementById('discountVal').value=h.discount.val||'';document.getElementById('discountType').value=h.discount.type||'percent';}kpDiscScope=h.discount&&h.discount.scope==='sel'?'sel':'all';
  if(document.getElementById('prepayVal'))document.getElementById('prepayVal').value=h.prepay>0?h.prepay:'';
  showPage('new',null);
  jumpStep(2);renderEquipment();renderServices();showUpdateKpBtn();toast('КП загружено ✓','success');
}

function copyFromHistory(id){
  var h=historyData.find(function(x){return x.id===id;});if(!h)return;
  // Reset edit tracking — this is a fresh copy, not an edit
  window._kpEditSourceId=null;window._kpEditBaseLog=null;window._kpLastSaved=null;window._kpDraftNum=null;
  document.getElementById('c-name').value=h.client.name||'';
  document.getElementById('c-phone').value=stripDialCodeForInput(h.client.phone||'');
  document.getElementById('c-email').value=h.client.email||'';
  document.getElementById('c-city').value=h.client.city||'';
  document.getElementById('c-addr').value=h.client.addr||'';
  document.getElementById('c-notes').value=h.client.notes||'';
  services=JSON.parse(JSON.stringify(h.services||[]));
  equipment=JSON.parse(JSON.stringify(h.equipment||[]));
  extraStages=JSON.parse(JSON.stringify(h.extraStages||[]));
  if(h.discount){document.getElementById('discountVal').value=h.discount.val||'';document.getElementById('discountType').value=h.discount.type||'percent';}kpDiscScope=h.discount&&h.discount.scope==='sel'?'sel':'all';
  if(document.getElementById('prepayVal'))document.getElementById('prepayVal').value=h.prepay>0?h.prepay:'';
  showPage('new',null);
  jumpStep(2);renderEquipment();renderServices();hideUpdateKpBtn();toast('Копия КП создана ✓','success');
}

async function deleteFromHistory(id){
  appConfirm('Удалить КП? Директор сможет восстановить его из журнала в течение месяца.',async function(){
    var args=Object.assign(rpcAuthParams(),{p_quote_id:id});
    var res=await sb.rpc('kp_delete_quote',args);
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка удаления'),'error');return;}
    historyData=historyData.filter(function(x){return x.id!==id;});
    updateHistoryBadge();renderHistory();
    if(document.getElementById('page-analytics')&&document.getElementById('page-analytics').style.display!=='none')renderAnalyticsPage();
  });
}

function updateHistoryBadge(){
  var el=document.getElementById('histBadge');
  el.textContent=historyData.length;
  el.style.background='var(--accent)';
}

function resetForm(){
  appConfirm('Начать новое КП?',function(){
    ['c-name','c-phone','c-email','c-city','c-addr','c-notes'].forEach(function(id){document.getElementById(id).value='';});
    if(typeof kpOrgFill==='function')kpOrgFill(null);
    document.getElementById('discountVal').value='';kpDiscScope='all';
    if(document.getElementById('prepayVal'))document.getElementById('prepayVal').value='';
    services=[];equipment=[];extraStages=[];quotePhotos=[];renderPhotos();jumpStep(1);renderEquipment();renderServices();
    window._kpEditSourceId=null;window._kpEditBaseLog=null;window._kpLastSaved=null;window._kpDraftNum=null;hideUpdateKpBtn();
    if(window.kpCf)kpCf.formReset();
  });
}

async function loadAdminData(){
  if(!isLoggedIn()){showPublicLanding();toast('Введите ключ доступа','error');return;}

  var res=await sb.rpc('kp_admin_data',rpcAuthParams());
  if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка загрузки'),'error');return;}
  var keys=res.data.keys||[];
  document.getElementById('statTotal').textContent=keys.filter(function(k){return!k.is_admin;}).length;
  document.getElementById('statActive').textContent=keys.filter(function(k){return k.is_active&&!k.is_admin&&daysLeft(k.expires_at)>0;}).length;
  document.getElementById('statBlocked').textContent=keys.filter(function(k){return(!k.is_active||daysLeft(k.expires_at)===0)&&!k.is_admin;}).length;
  document.getElementById('keysBody').innerHTML=keys.map(function(k){
    var dl=daysLeft(k.expires_at);
    var st;
    if(k.is_admin)st='<span class="status-badge status-admin">Админ</span>';
    else if(!k.is_active)st='<span class="status-badge status-blocked">✕ Заблокирован</span>';
    else if(dl===0)st='<span class="status-badge status-blocked">Истёк</span>';
    else if(dl<=3)st='<span class="status-badge" style="background:rgba(245,158,11,.12);color:var(--warn)">' + kpIco('warn') + '\u00a0'+dl+'\u00a0дн.</span>';
    else st='<span class="status-badge status-active">✓\u00a0'+dl+'\u00a0дн.</span>';
    var dev=k.device_id?'<span style="font-size:11px;color:var(--text3)">Привязан</span>':'<span style="font-size:11px;color:var(--success)">Свободен</span>';
    var lu=k.last_used?new Date(k.last_used).toLocaleDateString('ru-RU'):'—';
    var act='';
    if(!k.is_admin){
      act+='<div class="adm-act"><input type="number" min="1" placeholder="Дней" id="d_'+k.id+'" class="adm-days"> ';
      act+='<button class="btn btn-primary btn-sm" data-kp-click="addDays('+k.id+')">+Дней</button> ';
      act+='<button class="btn btn-ghost btn-sm" data-kp-click="kpPlanAdmin('+k.id+')">Тариф и разделы</button></div><div class="adm-act">';
      act+='<button class="btn btn-ghost btn-sm" title="Выдать новый ключ: старый перестанет работать" data-kp-click="kpAdmNewKey('+k.id+')">Новый ключ</button> ';
      act+='<button class="btn btn-ghost btn-sm" title="Привязать к Telegram — ключ появится в боте в «Мои ключи»" data-kp-click="setKeyTelegram('+k.id+',\''+kpJs(k.telegram_id||'')+'\')">TG'+(k.telegram_id?' ✓':'')+'</button> ';
      if(k.device_id)act+='<button class="btn btn-warn btn-sm" title="Отвязать устройство: войти можно будет с нового" data-kp-click="resetDevice('+k.id+')">Сброс</button> ';
      if(k.is_active)act+='<button class="btn btn-danger btn-sm" data-kp-click="blockKey('+k.id+')">Блок</button> ';
      else act+='<button class="btn btn-success btn-sm" data-kp-click="unblockKey('+k.id+')">Разблок</button> ';
      act+='<button class="btn btn-ghost btn-sm" data-kp-click="deleteKey('+k.id+')">Удалить</button></div>';
    } else act+='<button class="btn btn-warn btn-sm" data-kp-click="resetDevice('+k.id+')">Сброс устройства</button>';
    return'<tr>'+ 
      '<td><code style="font-size:12px;font-weight:700;color:var(--text3)" title="Ключ скрыт. Потерял ключ — «Новый ключ»">'+esc(k.key_hint||'скрыт')+'</code></td>'+ 
      '<td>'+esc(k.master_name||'—')+(k.is_admin?'':' <span class="pl-pill" data-plan-co="'+k.id+'" hidden></span>')+(k.telegram_id&&String(k.master_name||'').indexOf(String(k.telegram_id))<0?'<div style="font-size:11px;color:var(--text3)">TG: '+esc(String(k.telegram_id))+'</div>':'')+'</td>'+ 
      '<td>'+st+'</td><td>'+dev+'</td>'+ 
      '<td style="color:var(--text2);font-size:12px">'+lu+'</td>'+ 
      '<td><div class="adm-acts">'+act+'</div></td></tr>';
  }).join('');
  loadAdminErrors();
}

function setKeyTelegram(id,cur){
  appPrompt('Telegram ID клиента (число из бота, «Мои ключи»). Пусто — отвязать:',async function(val){
    val=String(val||'').trim();
    if(val&&!/^\d{5,15}$/.test(val)){toast('Telegram ID — это только цифры','error');return;}
    var args=Object.assign(rpcAuthParams(),{p_target_id:id,p_telegram_id:val?Number(val):null});
    var res=await sb.rpc('kp_admin_set_telegram',args);
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка'),'error');return;}
    toast(val?'Ключ привязан к Telegram ✓':'Привязка снята','success');loadAdminData();
  },cur||'');
}

async function loadAdminErrors(){
  var box=document.getElementById('adminErrorsList');if(!box)return;
  var res=await sb.rpc('kp_admin_errors',rpcAuthParams());
  if(res.error||rpcFailed(res)){box.textContent=rpcMsg(res,'Не удалось загрузить журнал');return;}
  var list=res.data.errors||[];
  var cnt=document.getElementById('adminErrorsCount');if(cnt)cnt.textContent=list.length?'('+list.length+')':'';
  if(!list.length){box.innerHTML='<div style="padding:8px 0;color:var(--success)">Ошибок нет ✓</div>';return;}
  box.innerHTML=list.map(function(e){
    var when=new Date(e.last_seen).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    var meta=[e.robot||'',when,e.count>1?('×'+e.count):'',e.page?('раздел «'+e.page+'»'):'',e.role||'',
      e.company?e.company:(e.company_id?('компания id '+e.company_id):''),e.source?(e.source):''].filter(Boolean).join(' · ');
    return '<div style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:8px">'+
      '<div style="display:flex;gap:8px;align-items:flex-start"><code style="flex:1;min-width:0;overflow-wrap:anywhere;color:var(--danger);font-size:12px">'+esc(e.message)+'</code>'+
      '<button class="btn btn-ghost btn-sm" title="Удалить запись" data-kp-click="clearAdminErrors('+e.id+')">✕</button></div>'+
      '<div style="font-size:11px;color:var(--text3);margin-top:4px">'+esc(meta)+'</div>'+
      (e.stack?'<details style="margin-top:6px"><summary style="font-size:11px;color:var(--text3);cursor:pointer">Подробности</summary>'+
        '<pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;margin:6px 0 0;color:var(--text2)">'+esc(e.stack)+'\n\n'+esc(e.user_agent||'')+'\n'+esc(e.url||'')+' '+esc(e.app_version||'')+'</pre></details>':'')+
    '</div>';
  }).join('');
}

function clearAdminErrors(id){
  var run=async function(){
    var res=await sb.rpc('kp_admin_errors_clear',Object.assign(rpcAuthParams(),{p_id:id||null}));
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка'),'error');return;}
    loadAdminErrors();
  };
  if(id)run();else appConfirm('Очистить весь журнал ошибок?',run);
}

async function addDays(id){
  var inp=document.getElementById('d_'+id);
  var days=parseInt(inp.value);
  if(!days||days<1){toast('Введите количество дней','error');return;}
  var args=Object.assign(rpcAuthParams(),{p_target_id:id,p_days:days});
  var res=await sb.rpc('kp_admin_add_days',args);
  if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка'),'error');return;}
  inp.value='';toast('+'+days+' дн. ✓','success');loadAdminData();
}

// ключи компаний в кабинете не показываются (migration_33); новый ключ — один раз, старый перестаёт работать
function kpAdmNewKey(id){
  appConfirm('Выдать компании новый ключ? Старый сразу перестанет работать, вход с устройства сбросится.',async function(){
    var res=await sb.rpc('kp_admin_new_key',Object.assign(rpcAuthParams(),{p_target:id}));
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка'),'error');return;}
    appPrompt('Новый ключ — покажется только сейчас. Скопируйте и отправьте клиенту:',function(){},res.data.key);
    setTimeout(function(){var i=document.getElementById('appPromptInput');if(i)i.select();},80);
    loadAdminData();
  },'Выдать');
}

async function addKey(){
  var key=document.getElementById('newKey').value.trim().toUpperCase();
  var name=document.getElementById('newName').value.trim();
  if(!key){toast('Введите ключ','error');return;}
  var args=Object.assign(rpcAuthParams(),{p_new_key:key,p_master_name:name||'Мастер'});
  var res=await sb.rpc('kp_admin_add_key',args);
  if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка: ключ уже существует?'),'error');return;}
  document.getElementById('newKey').value='';
  document.getElementById('newName').value='';
  toast('Ключ добавлен ✓','success');
  loadAdminData();
}

function genKey(){
  var chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var part=function(len){var s='';for(var i=0;i<len;i++)s+=chars[Math.floor(Math.random()*chars.length)];return s;};
  document.getElementById('newKey').value='KLIM-'+part(4)+'-'+part(6);
}

async function blockKey(id){
  appConfirm('Заблокировать ключ?',async function(){
    var args=Object.assign(rpcAuthParams(),{p_target_id:id,p_is_active:false});
    var res=await sb.rpc('kp_admin_set_active',args);
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка'),'error');return;}
    toast('Заблокирован','success');loadAdminData();
  });
}

async function unblockKey(id){
  var args=Object.assign(rpcAuthParams(),{p_target_id:id,p_is_active:true});
  var res=await sb.rpc('kp_admin_set_active',args);
  if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка'),'error');return;}
  toast('Разблокирован','success');loadAdminData();
}

async function resetDevice(id){
  appConfirm('Сбросить привязку устройства? Мастер сможет войти с нового устройства.',async function(){
    var args=Object.assign(rpcAuthParams(),{p_target_id:id});
    var res=await sb.rpc('kp_admin_reset_device',args);
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка'),'error');return;}
    toast('Устройство сброшено ✓','success');loadAdminData();
  });
}

async function deleteKey(id){
  appConfirm('Удалить ключ навсегда?',async function(){
    var args=Object.assign(rpcAuthParams(),{p_target_id:id});
    var res=await sb.rpc('kp_admin_delete_key',args);
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка'),'error');return;}
    toast('Ключ удалён','success');loadAdminData();
  });
}

function normalizeLineItems(){
  services=(Array.isArray(services)?services:[]).map(function(x){return {name:String((x&&x.name)||'').slice(0,120),price:clampMoneyValue(x&&x.price),qty:clampQtyValue(x&&x.qty),unit:normalizeUnit(x&&x.unit),locked:!!(x&&x.locked),disc:!!(x&&x.disc)||undefined};});
  equipment=(Array.isArray(equipment)?equipment:[]).map(function(x){return {name:String((x&&x.name)||'').slice(0,140),price:clampMoneyValue(x&&x.price),qty:clampQtyValue(x&&x.qty),unit:normalizeUnit(x&&x.unit),locked:!!(x&&x.locked),disc:!!(x&&x.disc)||undefined};});
  extraStages=(Array.isArray(extraStages)?extraStages:[]).map(function(st){return{title:String((st&&st.title)||'').slice(0,60),items:(Array.isArray(st&&st.items)?st.items:[]).map(function(x){return{name:String((x&&x.name)||'').slice(0,120),price:clampMoneyValue(x&&x.price),qty:clampQtyValue(x&&x.qty),unit:normalizeUnit(x&&x.unit),locked:!!(x&&x.locked),disc:!!(x&&x.disc)||undefined};})};});
}
function getClientData(){return{name:document.getElementById('c-name').value.trim(),phone:getPhoneWithDialCode('c-phone'),email:document.getElementById('c-email').value.trim(),city:document.getElementById('c-city').value.trim(),addr:document.getElementById('c-addr').value.trim(),notes:document.getElementById('c-notes').value.trim()};}
// Скидка «на весь КП» или «на выбранные позиции» (решение владельца 14.12.2026): у позиции disc:true, в КП discount.scope='sel'.
// Рубли делятся между отмеченными по их сумме. То же правило: finance.js (itemNet), база (kp_quote_disc), акт (field.js), 1С (приёмник).
var kpDiscScope='all';
function kpDiscItems(){var a=[];equipment.forEach(function(x){a.push(x);});services.forEach(function(x){a.push(x);});extraStages.forEach(function(st){(st.items||[]).forEach(function(x){a.push(x);});});return a;}
function kpDiscBase(){return kpDiscItems().reduce(function(s,x){return s+(x.disc?clampMoneyValue(x.price)*clampQtyValue(x.qty):0);},0);}
function kpDiscCell(s,total){var t=getTotals();if(t.discScope!=='sel'||!s.disc||!t.discK)return moneyHtml(total);
  return '<span style="display:block;text-decoration:line-through;color:#999;font-size:.85em">'+moneyHtml(total)+'</span>'+moneyHtml(total*(1-t.discK));}
function kpDiscLabel(){return getTotals().discScope==='sel'?'Скидка на отмеченные позиции:':'Скидка:';}
function kpDiscSet(scope){kpDiscScope=scope==='sel'?'sel':'all';recalc();}
function kpDiscPick(el){var a=kpDiscItems()[+el.dataset.i];if(a){if(el.checked)a.disc=true;else delete a.disc;}recalc();}
function kpDiscQuick(w){var eqN=equipment.length;kpDiscItems().forEach(function(x,i){var isEq=i<eqN;if(w==='none'||(w==='eq'&&!isEq)||(w==='wk'&&isEq))delete x.disc;else x.disc=true;});recalc();}
function kpDiscScopeRender(dv){
  var box=document.getElementById('discScopeBox');if(!box)return;
  if(!(dv>0)){box.innerHTML='';box.hidden=true;return;}
  box.hidden=false;
  var sel=kpDiscScope==='sel',h='<div class="disc-scope-seg" role="group" aria-label="На что скидка"><span>На что:</span><button type="button" class="'+(sel?'':'on')+'" data-kp-click="kpDiscSet(\'all\')">Весь КП</button><button type="button" class="'+(sel?'on':'')+'" data-kp-click="kpDiscSet(\'sel\')">Выбранные позиции</button></div>';
  if(sel){
    var items=kpDiscItems(),eqN=equipment.length,svN=services.length,i=0,groups=[];
    if(eqN)groups.push(['Оборудование',items.slice(0,eqN)]);
    if(svN)groups.push([extraStages.length?'Этап 1':'Работы',items.slice(eqN,eqN+svN)]);
    var off=eqN+svN;extraStages.forEach(function(st,si){var n=(st.items||[]).length;if(n)groups.push(['Этап '+(si+2)+(st.title?' — '+st.title:''),items.slice(off,off+n)]);off+=n;});
    h+='<div class="disc-scope-quick"><button type="button" class="fin-link" data-kp-click="kpDiscQuick(\'eq\')">Всё оборудование</button><button type="button" class="fin-link" data-kp-click="kpDiscQuick(\'wk\')">Все работы</button><button type="button" class="fin-link" data-kp-click="kpDiscQuick(\'none\')">Снять все</button></div>';
    var idx=0;
    h+=groups.map(function(g){return '<div class="disc-scope-g">'+esc(g[0])+'</div>'+g[1].map(function(x){var k=items.indexOf(x);
      return '<label class="ch-check disc-scope-it"><input type="checkbox" data-i="'+k+'"'+(x.disc?' checked':'')+' data-kp-change="kpDiscPick(this)"><span>'+esc(x.name||'Без названия')+'</span></label>';}).join('');}).join('');
    var n=items.filter(function(x){return x.disc;}).length;
    h+='<div class="disc-scope-hint">'+(n?'Со скидкой: '+n+' '+(n%10===1&&n%100!==11?'позиция':(n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'позиции':'позиций'))+'. Рубли делятся между ними по сумме.':'Отметьте позиции, на которые скидка.')+'</div>';
  }
  if(box.dataset.h!==h){box.innerHTML=h;box.dataset.h=h;}
}
function getTotals(){normalizeLineItems();var worksSub=services.reduce(function(s,x){return s+clampMoneyValue(x.price)*clampQtyValue(x.qty);},0);extraStages.forEach(function(stage){stage.items.forEach(function(x){worksSub+=clampMoneyValue(x.price)*clampQtyValue(x.qty);});});var equipmentSub=equipment.reduce(function(s,x){return s+clampMoneyValue(x.price)*clampQtyValue(x.qty);},0);var sub=worksSub+equipmentSub;var dv=clampMoneyValue(document.getElementById('discountVal').value)||0;var dt=document.getElementById('discountType').value;var sel=kpDiscScope==='sel',base=sel?kpDiscBase():sub;var disc=dv>0?(dt==='percent'?base*Math.min(dv,100)/100:Math.min(dv,base)):0;var prepay=Math.min(clampMoneyValue(document.getElementById('prepayVal')?document.getElementById('prepayVal').value:0)||0,sub);return{worksSubtotal:worksSub,equipmentSubtotal:equipmentSub,subtotal:sub,discount:disc,prepay:prepay,total:Math.max(0,sub-disc),grand:Math.max(0,sub-disc-prepay),discScope:sel?'sel':'all',discK:base>0?disc/base:0,discEq:sel&&base>0?equipment.reduce(function(s,x){return s+(x.disc?clampMoneyValue(x.price)*clampQtyValue(x.qty):0);},0)*disc/base:undefined};}
var MONEY_LIMIT=99999999;
var QTY_LIMIT=9999;
var MONEY_DIGITS=8;
var QTY_DIGITS=4;
function digitsToLimitedNumber(v,digits,fallback){
  var raw=String(v||'').replace(/[^0-9]/g,'');
  if(raw.length>digits)raw=raw.slice(0,digits);
  if(raw.length>1)raw=raw.replace(/^0+(?=\d)/,'');
  if(raw==='')return fallback||0;
  var n=parseInt(raw,10);
  return isFinite(n)?n:(fallback||0);
}
function clampMoneyValue(v){
  return digitsToLimitedNumber(v,MONEY_DIGITS,0);
}
function clampQtyValue(v){
  var n=digitsToLimitedNumber(v,QTY_DIGITS,1);
  return n<1?1:n;
}
function projectedNumericValue(el,e){
  var value=String(el.value||'');
  var start=typeof el.selectionStart==='number'?el.selectionStart:value.length;
  var end=typeof el.selectionEnd==='number'?el.selectionEnd:value.length;
  var data=e&&typeof e.data==='string'?e.data:'';
  return (value.slice(0,start)+data+value.slice(end)).replace(/[^0-9]/g,'');
}
function limitNumericBeforeInput(e,el,digits){
  if(!e||!el)return true;
  if(e.inputType&&e.inputType.indexOf('delete')===0)return true;
  if(typeof e.data==='string' && e.data!=='' && /\D/.test(e.data)){e.preventDefault();return false;}
  var next=projectedNumericValue(el,e);
  if(next.length>digits){e.preventDefault();return false;}
  return true;
}
function keepIntegerDigits(el,digits){
  if(!el)return;
  var raw=String(el.value||'').replace(/[^0-9]/g,'');
  if(raw.length>digits)raw=raw.slice(0,digits);
  if(raw.length>1)raw=raw.replace(/^0+(?=\d)/,'');
  el.value=raw;
}
function clampMoneyInput(el){
  keepIntegerDigits(el,MONEY_DIGITS);
}
function clampQtyInput(el){
  keepIntegerDigits(el,QTY_DIGITS);
}
function fmt(n){var v=Math.round(Number(n)||0);return v.toLocaleString('ru-RU')+' ₽';}
function moneyFontByText(txt){
  var len=String(txt||'').length;
  if(len>18)return 8.8;
  if(len>15)return 9.2;
  if(len>12)return 9.8;
  return 10.5;
}
function moneyHtml(n,cls){
  var txt=fmt(n);
  var safe=esc(txt).replace(/ /g,'&nbsp;');
  return '<span class="money-nowrap '+(cls||'')+'" title="'+esc(txt)+'" style="font-size:'+moneyFontByText(txt)+'px">'+safe+'</span>';
}
function appMoneyHtml(n){
  var txt=fmt(n);
  var safe=esc(txt).replace(/ /g,'&nbsp;');
  var fs=moneyFontByText(txt);
  if(fs<9)fs=9;
  return '<span class="app-money-nowrap" title="'+esc(txt)+'" style="font-size:'+fs+'px">'+safe+'</span>';
}
function safeFileName(s){
  return String(s||'').trim()
    .replace(/[\\/:*?"<>|]+/g,' ')
    .replace(/\s+/g,'_')
    .replace(/^_+|_+$/g,'') || 'Клиент';
}
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
/* Значение внутри data-kp-click="fn('…')": сначала строка JS, потом HTML-атрибут (аудит 16.12.2026). Любое не-константное значение в обработчике — только через kpJs. */
function kpJs(s){return String(s==null?'':s).replace(/[\\'"<>&\r\n\u2028\u2029]/g,function(c){return'\\u'+('000'+c.charCodeAt(0).toString(16)).slice(-4);});}
function generateQuoteNumber(){
  var d=new Date(),base=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'-'+pad(d.getHours())+pad(d.getMinutes()),num=base,i=2;
  // номер — ключ финансов сделки, поэтому не допускаем повторов
  var used={};(historyData||[]).forEach(function(h){if(h&&h.num)used[String(h.num)]=1;});
  while(used[num]){num=base+'-'+i;i++;}
  return num;
}
function pad(n){return String(n).padStart(2,'0');}
var toastTimer;
function toast(msg,type){var el=document.getElementById('toast');el.textContent=msg;el.className='show '+(type||'success');clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.classList.remove('show');},3000);}

// ── КОНТАКТЫ ─────────────────────────────────────────────────

var _selectedContactIds=new Set();

function _updateContactsBulkBar(){
  var bar=document.getElementById('contactsBulkBar');
  var cnt=document.getElementById('contactsBulkCount');
  var n=_selectedContactIds.size;
  if(bar)bar.style.display=n?'flex':'none';
  if(cnt)cnt.textContent=n+' выбрано';
  var selAll=document.getElementById('contactsSelectAll');
  if(selAll){var visible=document.querySelectorAll('#contactsTbody .contact-row').length;selAll.checked=visible>0&&n>=visible;selAll.indeterminate=n>0&&n<visible;}
}

function toggleSelectAllContacts(checked){
  document.querySelectorAll('#contactsTbody .contact-row-cb').forEach(function(cb){
    var id=parseInt(cb.dataset.id);cb.checked=checked;
    if(checked)_selectedContactIds.add(id);else _selectedContactIds.delete(id);
    var row=cb.closest('tr');if(row)row.classList.toggle('contact-row-selected',checked);
  });
  _updateContactsBulkBar();
}

function toggleContactCheck(cb){
  var id=parseInt(cb.dataset.id);
  if(cb.checked)_selectedContactIds.add(id);else _selectedContactIds.delete(id);
  var row=cb.closest('tr');if(row)row.classList.toggle('contact-row-selected',cb.checked);
  _updateContactsBulkBar();
}

function clearContactsSelection(){
  _selectedContactIds.clear();
  document.querySelectorAll('#contactsTbody .contact-row-cb').forEach(function(cb){cb.checked=false;});
  document.querySelectorAll('#contactsTbody .contact-row').forEach(function(r){r.classList.remove('contact-row-selected');});
  _updateContactsBulkBar();
}

async function deleteSelectedContacts(){
  var ids=Array.from(_selectedContactIds);
  if(!ids.length)return;
  appConfirm('Удалить '+ids.length+' клиент'+(ids.length===1?'а':ids.length>=2&&ids.length<=4?'ов':'ов')+'?',async function(){
    var failed=0;
    for(var i=0;i<ids.length;i++){
      var args=Object.assign(rpcAuthParams(),{p_contact_id:ids[i]});
      var res=await sb.rpc('kp_delete_contact',args);
      if(res.error||rpcFailed(res))failed++;
      else contactsData=contactsData.filter(function(c){return c.id!==ids[i];});
    }
    _selectedContactIds.clear();
    renderContacts(document.getElementById('contactsSearch').value);
    toast(failed?'Удалено '+(ids.length-failed)+', ошибок '+failed:'Удалено '+ids.length+' клиентов',failed?'error':'success');
  },'Удалить');
}

function exportSelectedContacts(){
  var ids=_selectedContactIds;
  var list=ids.size?contactsData.filter(function(c){return ids.has(c.id);}):contactsData;
  if(!list.length){toast('Нет контактов для экспорта','error');return;}
  var _ch=window.kpCf?kpCf.csvHead('c'):[];
  var rows=['sep=;\r\n'+_csvRow(['ФИО','Телефон','Email','Адрес','Заметки','Дата рождения'].concat(_ch))];
  list.forEach(function(c){rows.push(_csvRow([c.name||'',c.phone||'',c.email||'',c.address||'',c.notes||'',c.birthday||''].concat(_ch.length?kpCf.csvVals('c',c.cf):[])));});
  var blob=new Blob(['﻿'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='контакты_выбранные.csv';a.click();
}

// большая база: клиенты рисуются по 200, дальше — «Показать ещё»
var _contactsShown=200,_contactsQ='';
function contactsMore(){_contactsShown+=200;renderContacts(_contactsQ);}
function renderContacts(query){
  var tbody=document.getElementById('contactsTbody');
  var emptyRow=document.getElementById('contactsEmptyRow');
  var badge=document.getElementById('contactsBadge');
  if(!tbody)return;

  var q=(query||'').toLowerCase().trim();
  if(q!==_contactsQ){_contactsQ=q;_contactsShown=200;}
  var list=q?contactsData.filter(function(c){
    return (c.name||'').toLowerCase().indexOf(q)>-1||
           (c.phone||'').toLowerCase().indexOf(q)>-1||
           (c.email||'').toLowerCase().indexOf(q)>-1||
           (c.address||'').toLowerCase().indexOf(q)>-1;
  }):contactsData;
  if(window.kpCf)list=kpCf.filter('c',list);

  var n=contactsData.length;
  if(badge)badge.textContent=n+' '+(n===1?'клиент':(n>=2&&n<=4?'клиента':'клиентов'));

  Array.from(tbody.querySelectorAll('tr.contact-row,tr.contacts-more')).forEach(function(r){r.remove();});

  if(!list.length){
    if(emptyRow){
      emptyRow.style.display='';
      var hint=emptyRow.querySelector('span:last-child');
      if(hint)hint.textContent=q?'Ничего не найдено':'Нажмите «Добавить клиента» чтобы начать';
    }
    return;
  }
  if(emptyRow)emptyRow.style.display='none';

  // сколько КП у клиента: справочник по имени и телефону (раньше — каждый клиент × каждая сделка, на большой базе секунды)
  var kpCountMap={},_byN={},_byP={};
  historyData.forEach(function(h,i){
    var hn=(h.clientName||h.client&&h.client.name||'').toLowerCase().trim(),hp=(h.clientPhone||h.client&&h.client.phone||'').replace(/\D/g,'');
    if(hn)(_byN[hn]=_byN[hn]||[]).push(i);if(hp)(_byP[hp]=_byP[hp]||[]).push(i);
  });
  contactsData.forEach(function(c){
    var cn=(c.name||'').toLowerCase().trim(),cp=(c.phone||'').replace(/\D/g,''),seen={},cnt=0;
    ((cn&&_byN[cn])||[]).concat((cp&&_byP[cp])||[]).forEach(function(i){if(!seen[i]){seen[i]=1;cnt++;}});
    kpCountMap[c.id]=cnt;
  });

  var _now=new Date();_now.setHours(0,0,0,0);
  var _tom=new Date(_now);_tom.setDate(_tom.getDate()+1);
  var _BMONTHS=['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];

  list.slice(0,_contactsShown).forEach(function(c){
    var tr=document.createElement('tr');
    var isSel=_selectedContactIds.has(c.id);
    tr.className='contact-row'+(isSel?' contact-row-selected':'');
    var kpCnt=kpCountMap[c.id]||0;
    var kpBadge=kpCnt?'<span class="contact-kp-badge" data-kp-click="openContactKpModal('+c.id+')" title="Связанные КП">'+kpCnt+' КП</span>':'';
    var bdayCake='';var bdayLabel='';
    if(c.birthday){
      var bp=String(c.birthday).split('-');
      if(bp.length>=3){
        var bm=parseInt(bp[1],10)-1,bd=parseInt(bp[2],10);
        var isTodayB=(_now.getMonth()===bm&&_now.getDate()===bd);
        var isTomB=(_tom.getMonth()===bm&&_tom.getDate()===bd);
        var clrB=isTodayB?'#a855f7':isTomB?'#f59e0b':'';
        if(isTodayB||isTomB)bdayLabel='<span style="margin-left:5px;font-size:10px;color:'+clrB+';font-weight:600">'+bd+' '+_BMONTHS[bm]+(isTodayB?' — сегодня!':' — завтра')+'</span>';
        if(isTodayB||isTomB)bdayCake='<svg title="'+(isTodayB?'День рождения сегодня!':'День рождения завтра')+'" style="vertical-align:middle;margin-left:5px" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="'+clrB+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2z"/><path d="M16 11V9a4 4 0 0 0-8 0v2"/><line x1="12" y1="11" x2="12" y2="21"/><path d="M8 7c0-1 .5-2 1.5-2.5S12 3 12 2c0 1-.5 2-1.5 2.5S8 6 8 7z"/></svg>';
      }
    }
    tr.innerHTML=
      '<td class="contacts-td-check"><input type="checkbox" class="contact-row-cb" data-id="'+c.id+'" '+(isSel?'checked':'')+' data-kp-change="toggleContactCheck(this)"></td>'+
      '<td><span class="contact-name">'+esc(c.name)+'</span>'+kpBadge+bdayCake+bdayLabel+'</td>'+
      '<td>'+(c.phone?'<a href="tel:'+esc(c.phone)+'" class="contact-link">'+esc(c.phone)+'</a>':'<span class="contact-empty">—</span>')+'</td>'+
      '<td>'+(c.email?'<a href="mailto:'+esc(c.email)+'" class="contact-link">'+esc(c.email)+'</a>':'<span class="contact-empty">—</span>')+'</td>'+
      '<td><span class="contact-addr">'+(c.address?esc(c.address):'<span class="contact-empty">—</span>')+'</span></td>'+(window.kpCf?kpCf.cells('c',c.cf):'')+
      '<td><div class="contact-actions">'+
        '<button class="btn btn-ghost btn-sm" title="Создать КП" data-kp-click="newKpFromContact('+c.id+')">'+
          '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5L9 1z"/><polyline points="9 1 9 5 13 5"/><line x1="5" y1="9" x2="11" y2="9"/></svg>'+
          ' КП'+
        '</button>'+
        '<button class="btn btn-ghost btn-sm" title="Редактировать" data-kp-click="openContactModal('+c.id+')">'+
          '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2l3 3-9 9H2v-3L11 2z"/></svg>'+
        '</button>'+
        '<button class="btn btn-ghost btn-sm contact-delete-btn" title="Удалить" data-kp-click="deleteContact('+c.id+')">'+
          '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M3 4l1 10a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1l1-10"/></svg>'+
        '</button>'+
      '</div></td>';
    tbody.appendChild(tr);
  });
  if(list.length>_contactsShown){
    var more=document.createElement('tr');more.className='contacts-more';
    more.innerHTML='<td colspan="20"><button class="btn btn-ghost btn-sm" data-kp-click="contactsMore()">Показать ещё · осталось '+(list.length-_contactsShown)+'</button></td>';
    tbody.appendChild(more);
  }
}

function linkedToContact(h,c){
  var hn=(h.clientName||h.client&&h.client.name||'').toLowerCase().trim();
  var hp=(h.clientPhone||h.client&&h.client.phone||'').replace(/\D/g,'');
  var cn=(c.name||'').toLowerCase().trim();
  var cp=(c.phone||'').replace(/\D/g,'');
  if(cn&&hn===cn)return true;
  if(cp&&hp&&hp===cp)return true;
  return false;
}

function filterContacts(q){renderContacts(q);}

function openContactModal(idArg){
  var id=typeof idArg==='number'?idArg:null;
  var modal=document.getElementById('contactModal');
  var title=document.getElementById('contactModalTitle');
  document.getElementById('contactId').value=id||'';
  var c=id?contactsData.find(function(x){return x.id===id;}):null;
  if(title)title.textContent=c?'Редактировать клиента':'Новый клиент';
  document.getElementById('c-contact-name').value=c?c.name:'';
  document.getElementById('c-contact-phone').value=c?c.phone:'';
  document.getElementById('c-contact-email').value=c?c.email:'';
  document.getElementById('c-contact-address').value=c?c.address:'';
  document.getElementById('c-contact-notes').value=c?c.notes:'';
  document.getElementById('c-contact-birthday').value=c&&c.birthday?String(c.birthday).substring(0,10):'';
  modal.style.display='flex';
  setTimeout(function(){document.getElementById('c-contact-name').focus();},50);
}

function closeContactModal(){
  document.getElementById('contactModal').style.display='none';
}

async function saveContact(){
  var name=document.getElementById('c-contact-name').value.trim();
  if(!name){toast('Введите ФИО клиента','error');return;}
  var cid=parseInt(document.getElementById('contactId').value)||0;
  var data={
    name:name,
    phone:document.getElementById('c-contact-phone').value.trim(),
    email:document.getElementById('c-contact-email').value.trim(),
    address:document.getElementById('c-contact-address').value.trim(),
    notes:document.getElementById('c-contact-notes').value.trim(),
    birthday:document.getElementById('c-contact-birthday').value||null
  };
  if(window.kpCf){var _cf=kpCf.contactRead(cid);if(_cf===false)return;if(_cf)data.cf=_cf;}
  var args=Object.assign(rpcAuthParams(),{p_contact_id:cid||null,p_data:data});
  var res=await sb.rpc('kp_save_contact',args);
  if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка сохранения'),'error');return;}
  var newId=res.data.id;if(res.data.cf)data.cf=res.data.cf;
  if(cid){
    var idx=contactsData.findIndex(function(x){return x.id===cid;});
    if(idx>-1)contactsData[idx]=Object.assign({},contactsData[idx],{id:cid},data);
  }else{
    contactsData.unshift(Object.assign({id:newId,created_at:new Date().toISOString()},data));
  }
  closeContactModal();
  renderContacts(document.getElementById('contactsSearch').value);
  toast(cid?'Клиент обновлён':'Клиент добавлен','success');
}

async function deleteContact(id){
  appConfirm('Удалить этого клиента? Связанные КП не удаляются.',async function(){
    var args=Object.assign(rpcAuthParams(),{p_contact_id:id});
    var res=await sb.rpc('kp_delete_contact',args);
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка удаления'),'error');return;}
    contactsData=contactsData.filter(function(c){return c.id!==id;});
    renderContacts(document.getElementById('contactsSearch').value);
    toast('Клиент удалён','success');
  });
}

function openContactKpModal(contactId){
  var c=contactsData.find(function(x){return x.id===contactId;});
  if(!c)return;
  var modal=document.getElementById('contactKpModal');
  var title=document.getElementById('contactKpTitle');
  var list=document.getElementById('contactKpList');
  if(title)title.textContent='КП клиента: '+c.name;
  var linked=historyData.filter(function(h){return linkedToContact(h,c);});
  if(!linked.length){
    list.innerHTML='<div style="text-align:center;padding:16px 0">'
      +'<div style="color:var(--text3);font-size:14px;margin-bottom:12px">Нет сохранённых КП для этого клиента</div>'
      +'<button class="btn btn-primary btn-sm" data-kp-click="newKpFromContact('+contactId+')">+ Создать КП</button>'
      +'</div>';
  }else{
    list.innerHTML=linked.map(function(h){
      return '<div class="contact-kp-item" data-kp-click="openKpFromContact(\''+esc(String(h.id||''))+'\')" style="cursor:pointer">'+
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px">'+
          '<div>'+
            '<div style="font-weight:600;font-size:14px">'+esc(h.clientName||h.num||'КП')+'</div>'+
            '<div style="font-size:12px;color:var(--text3);margin-top:2px">'+esc(h.date||'')+(h.num?' &nbsp;·&nbsp; №'+esc(h.num):'')+'</div>'+
          '</div>'+
          '<div style="font-weight:700;font-size:14px;white-space:nowrap">'+fmt(h.total||0)+' ₽</div>'+
        '</div>'+
      '</div>';
    }).join('');
  }
  // Кнопка "Создать новое КП" — показываем когда есть КП (при пустом уже есть кнопка внутри списка)
  var newBtnWrap=document.getElementById('contactKpNewBtn');
  var newBtnEl=document.getElementById('contactKpNewBtnEl');
  if(newBtnWrap&&newBtnEl){
    if(linked.length){
      newBtnWrap.style.display='block';
      newBtnEl.onclick=function(){newKpFromContact(contactId);};
    }else{
      newBtnWrap.style.display='none';
    }
  }
  modal.style.display='flex';
}

function openKpFromContact(id){
  closeContactKpModal();
  var h=historyData.find(function(x){return String(x.id)===String(id);});
  if(!h)return;
  var clientName=h.clientName||'';
  // Ставим фильтр ДО showPage + флаг чтобы showPage не сбросил его
  _historyFilter.clientName=clientName;
  _historyFilter._keepClient=true;
  var bnav=document.getElementById('bnav-history');
  if(typeof showPage==='function')showPage('history',bnav||null);
  // Обновляем метку и кнопку сброса
  var lbl=document.getElementById('historyFilterLabel');
  if(lbl&&clientName){lbl.style.display='block';lbl.textContent='Фильтр: клиент «'+clientName+'»';}
  var clearBtn=document.getElementById('historyClearBtn');
  if(clearBtn)clearBtn.style.display='';
  // Скроллим к первому КП
  setTimeout(function(){
    var el=document.getElementById('historyList');
    if(el){var item=el.querySelector('.history-item');if(item)item.scrollIntoView({behavior:'smooth',block:'center'});}
  },150);
}

function openHistoryWithClientFilter(clientName){
  _historyFilter.clientName=clientName||'';
  _historyFilter._keepClient=true;
  var bnav=document.getElementById('bnav-history');
  if(typeof showPage==='function')showPage('history',bnav||null);
  var lbl=document.getElementById('historyFilterLabel');
  if(lbl&&clientName){lbl.style.display='block';lbl.textContent='Фильтр: клиент «'+clientName+'»';}
  var clearBtn=document.getElementById('historyClearBtn');
  if(clearBtn)clearBtn.style.display=clientName?'':'none';
}

function closeContactKpModal(){
  document.getElementById('contactKpModal').style.display='none';
}

function newKpFromContact(id){
  var c=contactsData.find(function(x){return x.id===id;});
  if(!c)return;
  closeContactKpModal();
  var bnav=document.getElementById('bnav-new');
  if(typeof showPage==='function')showPage('new',bnav||null);
  if(typeof resetForm==='function')resetForm();
  setTimeout(function(){
    var fn=document.getElementById('c-name');
    var fp=document.getElementById('c-phone');
    var fe=document.getElementById('c-email');
    var fa=document.getElementById('c-addr');
    var fnt=document.getElementById('c-notes');
    if(fn)fn.value=c.name||'';
    if(fp){fp.value=c.phone||'';if(typeof reformatPhoneField==='function')reformatPhoneField('c-phone');}
    if(fe)fe.value=c.email||'';
    if(fa)fa.value=c.address||'';
    if(fnt&&c.notes)fnt.value=c.notes;
  },50);
}

function openContactModalFromQuote(){
  openContactModal(null);
  setTimeout(function(){
    var name=document.getElementById('c-name');
    var phone=document.getElementById('c-phone');
    var email=document.getElementById('c-email');
    var addr=document.getElementById('c-addr');
    if(name)document.getElementById('c-contact-name').value=name.value.trim();
    if(phone){document.getElementById('c-contact-phone').value=phone.value.trim();reformatPhoneField('c-contact-phone');}
    if(email)document.getElementById('c-contact-email').value=email.value.trim();
    if(addr)document.getElementById('c-contact-address').value=addr.value.trim();
  },60);
}

function _csvRow(fields){
  return fields.map(function(v){return'"'+String(v||'').replace(/"/g,'""')+'"';}).join(';');
}

function exportContacts(){
  if(!contactsData.length){toast('Нет контактов для экспорта','error');return;}
  var _ch=window.kpCf?kpCf.csvHead('c'):[];
  var rows=['sep=;\r\n'+_csvRow(['ФИО','Телефон','Email','Адрес','Заметки'].concat(_ch))];
  contactsData.forEach(function(c){
    rows.push(_csvRow([c.name||'',c.phone||'',c.email||'',c.address||'',c.notes||''].concat(_ch.length?kpCf.csvVals('c',c.cf):[])));
  });
  var csv=rows.join('\r\n');
  var blob=new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='контакты.csv';a.click();
}

function downloadContactTemplate(){
  var _ch=window.kpCf?kpCf.csvHead('c'):[],_ce=_ch.map(function(){return '';});
  var csv='sep=;\r\n'+
    _csvRow(['ФИО','Телефон','Email','Адрес','Заметки'].concat(_ch))+'\r\n'+
    _csvRow(['Иванов Иван Иванович','+7 (999) 123-45-67','ivan@mail.ru','г. Москва ул. Примерная 1','VIP клиент'].concat(_ce))+'\r\n'+
    _csvRow(['Петрова Мария Сергеевна','+7 (916) 987-65-43','','г. Санкт-Петербург',''].concat(_ce));
  var blob=new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='шаблон_контакты.csv';a.click();
}

function importContacts(){
  var inp=document.getElementById('contactsImportInput');
  if(!inp){inp=document.createElement('input');inp.type='file';inp.id='contactsImportInput';inp.accept='.csv';inp.style.display='none';document.body.appendChild(inp);
    inp.addEventListener('change',function(){_processContactsImport(this.files[0]);this.value='';});
  }
  inp.click();
}

async function _processContactsImport(file){
  if(!file)return;
  var text=await file.text();
  if(text.charCodeAt(0)===0xFEFF)text=text.slice(1);
  var lines=text.split(/\r?\n/).filter(function(l){return l.trim();});
  // skip sep= hint line if present
  if(lines.length&&/^sep=/i.test(lines[0]))lines=lines.slice(1);
  if(lines.length<2){toast('Файл пустой или без данных','error');return;}
  // auto-detect delimiter: semicolon wins if header has more semicolons than commas
  var hdr=lines[0];
  var delim=(hdr.split(';').length>=hdr.split(',').length)?';':',';
  function parseRow(line){
    var cols=[],cur='',inQ=false;
    for(var i=0;i<line.length;i++){var ch=line[i];
      if(ch==='"'&&!inQ){inQ=true;}
      else if(ch==='"'&&inQ&&line[i+1]==='"'){cur+='"';i++;}
      else if(ch==='"'&&inQ){inQ=false;}
      else if(ch===delim&&!inQ){cols.push(cur);cur='';}
      else cur+=ch;
    }
    cols.push(cur);return cols;
  }
  var existingPhones=new Set(contactsData.map(function(c){return(c.phone||'').replace(/\D/g,'');}));
  var added=0,dupes=0,errors=0;
  for(var i=1;i<lines.length;i++){
    var cols=parseRow(lines[i]);
    var name=(cols[0]||'').trim();
    if(!name){errors++;continue;}
    var phone=(cols[1]||'').trim();
    var phoneDigits=phone.replace(/\D/g,'');
    if(phoneDigits&&existingPhones.has(phoneDigits)){dupes++;continue;}
    var data={name:name,phone:phone,email:(cols[2]||'').trim(),address:(cols[3]||'').trim(),notes:(cols[4]||'').trim()};
    if(window.kpCf){var _cfv=kpCf.fromRow('c',parseRow(lines[0]),cols);if(_cfv)data.cf=_cfv;}
    var args=Object.assign(rpcAuthParams(),{p_contact_id:null,p_data:data});
    var res=await sb.rpc('kp_save_contact',args);
    if(res.error||rpcFailed(res)){errors++;continue;}
    var newId=res.data&&res.data.id;
    if(res.data&&res.data.cf)data.cf=res.data.cf;
    contactsData.unshift(Object.assign({id:newId,created_at:new Date().toISOString()},data));
    if(phoneDigits)existingPhones.add(phoneDigits);
    added++;
  }
  renderContacts(document.getElementById('contactsSearch').value);
  var msg='Импорт завершён: добавлено '+added;
  if(dupes)msg+=', дублей пропущено '+dupes;
  if(errors)msg+=', ошибок '+errors;
  toast(msg,added>0?'success':'error');
}

// ── SORTABLE.JS REORDER ────────────────────────────────────
function _initSortable(containerId, arr, rerenderFn){
  if(!window.Sortable) return;
  var el=document.getElementById(containerId);
  if(!el) return;
  Sortable.create(el,{
    handle:'.drag-handle',
    animation:150,
    ghostClass:'sortable-ghost',
    chosenClass:'sortable-chosen',
    onEnd:function(evt){
      if(evt.oldIndex===evt.newIndex) return;
      arr.splice(evt.newIndex,0,arr.splice(evt.oldIndex,1)[0]);
      rerenderFn();
    }
  });
}

// ── PHONE MASKING ─────────────────────────────────────────────
var PHONE_MASKS={
  ru:'(###) ###-##-##',kz:'(###) ###-##-##',
  by:'(##) ###-##-##', ua:'(##) ###-##-##',
  us:'(###) ###-####', ca:'(###) ###-####',
  gb:'#### ######',    de:'### #######',
  fr:'# ## ## ## ##',  it:'### #### ###',
  es:'### ## ## ##',   pl:'## ### ## ##',
  tr:'### ### ## ##',  az:'## ### ## ##',
  ge:'## ### ####',    am:'## ### ###',
  _: '### ### ####'
};
var phoneItiMap={};

function _pmaxd(m){return (m.match(/#/g)||[]).length;}

function _pmask(digs,m){
  var r='',di=0;
  for(var i=0;i<m.length;i++){
    if(di>=digs.length)break;
    if(m[i]==='#'){r+=digs[di++];}else{r+=m[i];}
  }
  return r;
}

// Count digits in str before position pos
function _pdigbefore(str,pos){return str.slice(0,pos).replace(/\D/g,'').length;}

// Position in formatted string after n-th digit (1-based)
function _pposafter(fmt,n){
  if(n<=0)return 0;
  var c=0;
  for(var i=0;i<fmt.length;i++){if(/\d/.test(fmt[i])&&++c===n)return i+1;}
  return fmt.length;
}

function reformatPhoneField(id){
  var inp=document.getElementById(id);
  if(!inp)return;
  var iti=phoneItiMap[id];
  var mask=iti?PHONE_MASKS[(iti.getSelectedCountryData()||{}).iso2]||PHONE_MASKS._:PHONE_MASKS._;
  var d=inp.value.replace(/\D/g,'').slice(0,_pmaxd(mask));
  inp.value=_pmask(d,mask);
}
function getPhoneWithDialCode(id){
  var inp=document.getElementById(id);
  if(!inp)return'';
  var v=inp.value.trim();
  if(!v)return'';
  var iti=phoneItiMap[id];
  if(!iti)return v;
  var dc=(iti.getSelectedCountryData()||{}).dialCode||'';
  return dc?'+'+dc+' '+v:v;
}
function stripDialCodeForInput(phone){
  if(!phone)return'';
  return phone.replace(/^\+\d+\s/,'');
}

function initPhoneMask(id){
  if(!window.intlTelInput)return;
  var inp=document.getElementById(id);
  if(!inp||inp._phInit)return;
  inp._phInit=true;

  var iti=window.intlTelInput(inp,{
    initialCountry:'ru',
    preferredCountries:['ru','by','kz','ua'],
    separateDialCode:true,
    autoPlaceholder:'off'
  });
  phoneItiMap[id]=iti;
  var mask=PHONE_MASKS.ru;

  function curMask(){return PHONE_MASKS[(iti.getSelectedCountryData()||{}).iso2]||PHONE_MASKS._;}
  function fmt(digits){return _pmask(digits.slice(0,_pmaxd(mask)),mask);}
  function digits(){return inp.value.replace(/\D/g,'');}

  inp.placeholder=mask.replace(/#/g,'0');

  inp.addEventListener('countrychange',function(){
    mask=curMask();inp.value='';
    inp.placeholder=mask.replace(/#/g,'0');
  });

  inp.addEventListener('keydown',function(e){
    var s=inp.selectionStart,end=inp.selectionEnd;
    var digs=digits(),maxd=_pmaxd(mask);
    var db=_pdigbefore(inp.value,s),de=_pdigbefore(inp.value,end);

    if(e.key==='Backspace'){
      e.preventDefault();
      var nd;
      if(s!==end){nd=digs.slice(0,db)+digs.slice(de);}
      else if(db>0){nd=digs.slice(0,db-1)+digs.slice(db);}
      else return;
      var f=fmt(nd);inp.value=f;
      var p=_pposafter(f,s!==end?db:db-1);
      inp.setSelectionRange(p,p);
      return;
    }
    if(e.key==='Delete'){
      e.preventDefault();
      var nd;
      if(s!==end){nd=digs.slice(0,db)+digs.slice(de);}
      else if(db<digs.length){nd=digs.slice(0,db)+digs.slice(db+1);}
      else return;
      var f=fmt(nd);inp.value=f;
      var p=_pposafter(f,db);
      inp.setSelectionRange(p,p);
      return;
    }
    if(['ArrowLeft','ArrowRight','Tab','Home','End'].indexOf(e.key)>-1)return;
    if(e.ctrlKey||e.metaKey)return;
    if(!/^\d$/.test(e.key)){e.preventDefault();return;}
    // digit key — handle manually so cursor is always correct
    e.preventDefault();
    if(digs.length>=maxd&&s===end)return;
    var nd=(digs.slice(0,db)+e.key+digs.slice(de)).slice(0,maxd);
    var f=fmt(nd);inp.value=f;
    var p=_pposafter(f,db+1);
    inp.setSelectionRange(p,p);
  });

  inp.addEventListener('paste',function(e){
    e.preventDefault();
    var s=inp.selectionStart,end=inp.selectionEnd;
    var digs=digits();
    var db=_pdigbefore(inp.value,s),de=_pdigbefore(inp.value,end);
    var pasted=(e.clipboardData||window.clipboardData).getData('text').replace(/\D/g,'');
    var nd=(digs.slice(0,db)+pasted+digs.slice(de)).slice(0,_pmaxd(mask));
    var f=fmt(nd);inp.value=f;
    var p=_pposafter(f,Math.min(db+pasted.length,_pmaxd(mask)));
    inp.setSelectionRange(p,p);
  });

  // fallback for mobile/IME
  inp.addEventListener('input',function(){
    var cur=inp.selectionStart;
    var db=_pdigbefore(inp.value,cur);
    var nd=digits().slice(0,_pmaxd(mask));
    var f=fmt(nd);
    if(inp.value!==f){inp.value=f;var p=_pposafter(f,db);inp.setSelectionRange(p,p);}
  });

  inp.addEventListener('focus',function(){
    var nd=digits().slice(0,_pmaxd(mask));
    inp.value=fmt(nd);
    inp.placeholder=mask.replace(/#/g,'0');
    var w=inp.closest('.iti');if(w)w.classList.add('phone-focused');
  });
  inp.addEventListener('blur',function(){
    var w=inp.closest('.iti');if(w)w.classList.remove('phone-focused');
  });
}

function initPhoneMasks(){
  ['c-phone','s-phone','schPhone','c-contact-phone'].forEach(initPhoneMask);
}

// ================================================================
// Вход сотрудника
// ================================================================

function toggleAuthMode(mode){
  var kb=document.getElementById('authKeyBlock');
  var eb=document.getElementById('authEmpBlock');
  if(kb)kb.style.display=mode==='key'?'':'none';
  if(eb)eb.style.display=mode==='employee'?'':'none';
  setAuthMsg('');
}

async function doEmployeeLogin(){
  var loginEl=document.getElementById('empLoginInput');
  var passEl=document.getElementById('empPassInput');
  var login=(loginEl?loginEl.value:'').trim().toLowerCase();
  var pass=passEl?passEl.value:'';
  if(!login){setAuthMsg('Введите логин');return;}
  if(!pass){setAuthMsg('Введите пароль');return;}
  if(!sb){setAuthMsg('Ошибка соединения. Обновите страницу.');return;}
  setAuthMsg('Проверяю...','var(--text2)');
  var passHash;
  try{passHash=await sha256hex(pass);}catch(e){setAuthMsg('Ошибка хеширования');return;}
  var res;
  try{res=await sb.rpc('kp_employee_login',{p_login:login,p_pass_hash:passHash,p_fingerprint:getDeviceId()});}
  catch(e){setAuthMsg('Ошибка соединения');return;}
  if(res.data&&res.data.expired&&typeof kpAccessExpired==='function'){setAuthMsg('');kpAccessExpired(res.data);return;}
  if(res.data&&res.data.emp_device&&typeof kpEmpDeviceBusy==='function'){setAuthMsg('');kpEmpDeviceBusy(res.data,doEmployeeLogin);return;}
  if(res.error||rpcFailed(res)){setAuthMsg(rpcMsg(res,'Неверный логин или пароль'));return;}
  var emp=res.data.employee,comp=res.data.company;
  if(!emp||!comp){setAuthMsg('Ошибка входа');return;}
  currentEmployeeData=emp;
  currentKeyData=comp;
  currentKeyId=comp.id;
  localStorage.setItem('kp_employee_id',emp.id);
  if(!res.data.session){setAuthMsg('Ошибка входа');return;}
  localStorage.setItem('kp_access_key',res.data.session);
  localStorage.setItem('kp_key_id',String(comp.id));
  showApp();
}

async function verifyEmployeeSession(empId,silent){
  if(!sb){kpRestoringOff();if(!silent)setAuthMsg('Ошибка соединения.');return;}
  var tok=localStorage.getItem('kp_access_key')||'',kid=parseInt(localStorage.getItem('kp_key_id')||'0',10);
  var res=null;
  if(tok.indexOf('S-')===0&&kid){
    try{res=await sb.rpc('kp_verify_session',{p_key_id:kid,p_key:tok,p_device_id:getDeviceId()});}
    catch(e){kpRestoringOff();if(!silent)setAuthMsg('Ошибка проверки');return;}
  }
  if(res&&res.error&&!(res.status>0)){   // нет связи — вход не сбрасываем, просто просим повторить
    showPublicLanding();setAuthMsg('Нет связи с сервером. Проверьте интернет и обновите страницу.');return;
  }
  if(!res||res.error||rpcFailed(res)){
    localStorage.removeItem('kp_employee_id');localStorage.removeItem('kp_access_key');localStorage.removeItem('kp_key_id');
    showPublicLanding();
    if(!silent||tok)setAuthMsg('Сессия истекла. Войдите заново.','var(--text2)');
    return;
  }
  var emp=res.data.employee,comp=res.data.company;
  currentEmployeeData=emp;currentKeyData=comp;currentKeyId=comp.id;
  showApp();
}

// ================================================================
// Ролевая навигация
// ================================================================

var KP_ALL_PAGES=['dashboard','new','deals','contacts','history','schedule','analytics','tasks','kanban','files','calls','chats','master','accountant','service','warehouse','catalog','employees','settings','learn','about'];
var _crmRoleMap={
  director:   KP_ALL_PAGES,
  admin:      KP_ALL_PAGES,
  manager:    KP_ALL_PAGES,
  accountant: ['dashboard','deals','history','kanban','schedule','analytics','warehouse','catalog','contacts','tasks','accountant','learn','about'],
  warehouse:  ['warehouse','schedule','tasks','learn','about'],
  master:     ['schedule','mysalary','tasks','learn','about']
};
// superadmin и ключ компании — это владелец (директор)
function kpNormRole(r){return(r==='superadmin'||r==='director'||!r)?'director':r;}
function kpRoleCanEditKP(r){r=kpNormRole(r);return r==='director'||r==='admin'||r==='manager';}
function kpRoleCanEditWarehouse(r){return kpRoleCanEditKP(r)||kpNormRole(r)==='warehouse';}
function kpRoleCanManageEmployees(r){r=kpNormRole(r);return r==='director'||r==='admin';}
function kpCanEditKP(){return kpRoleCanEditKP(getCrmRole());}
function kpCanEditWarehouse(){return kpRoleCanEditWarehouse(getCrmRole());}
function kpPageAllowed(page,role){
  if(page==='admin')return !!(currentKeyData&&currentKeyData.is_admin&&!currentEmployeeData);
  return(_crmRoleMap[kpNormRole(role||getCrmRole())]||[]).indexOf(page)>-1;
}
function kpFirstAllowedPage(role){var l=_crmRoleMap[kpNormRole(role||getCrmRole())]||['about'];return l.indexOf('dashboard')>-1?'dashboard':l[0];}

function getCrmRole(){
  if(currentEmployeeData&&currentEmployeeData.role)return currentEmployeeData.role;
  if(currentKeyData&&currentKeyData.role)return currentKeyData.role;
  // ключ без роли = директор (полный доступ)
  if(currentKeyData&&!currentEmployeeData)return'director';
  return'manager';
}

function applyRoleNav(role){
  var isAdmin=!!(currentKeyData&&currentKeyData.is_admin&&!currentEmployeeData);
  document.querySelectorAll('.bottom-nav-btn[id^="bnav-"]').forEach(function(btn){
    var page=btn.id.replace('bnav-','');
    btn.style.display=(page==='admin'?isAdmin:kpPageAllowed(page,role))?'':'none';
  });
  document.querySelectorAll('.sidebar-nav-item[data-page]').forEach(function(item){
    var page=item.getAttribute('data-page');
    item.style.display=(page==='admin'?isAdmin:kpPageAllowed(page,role))?'':'none';
  });
  document.body.dataset.crmRole=role;
  document.body.classList.toggle('kp-ro-kp',!kpRoleCanEditKP(role));
  document.body.classList.toggle('kp-ro-wh',!kpRoleCanEditWarehouse(role));
  document.body.classList.toggle('kp-ro-emp',!kpRoleCanManageEmployees(role));
  // переключатель ролей — только директор ключом (не сотрудник)
  var sw=document.getElementById('roleSwitcher');
  if(sw){
    var showSw=(currentKeyData&&!currentKeyData.is_admin&&!currentEmployeeData&&(currentKeyData.role==='director'));
    sw.style.display=showSw?'':'none';
  }
  document.querySelectorAll('.rs-btn').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-role')===role);});
}

function setCrmRole(role){
  if(currentEmployeeData)return; // сотрудник не переключает роль
  try{localStorage.setItem('kp_crm_role',role);}catch(e){}
  applyRoleNav(role);
  // перейти на первую доступную страницу
  var first=kpFirstAllowedPage(role);
  var btn=document.getElementById('bnav-'+first);
  showPage(first,btn);
}

function initRoleNav(){
  var role=getCrmRole();
  applyRoleNav(role);
}

// ================================================================
// Раздел Сотрудники
// ================================================================

var employeesData=[];
// кнопки в списке сотрудников: в разметке только id, имя берём из данных (апостроф и любые символы — просто текст)
document.addEventListener('click',function(ev){
  var b=ev.target&&ev.target.closest&&ev.target.closest('[data-emp-act]');if(!b)return;
  var id=b.getAttribute('data-emp-id'),e=employeesData.filter(function(x){return String(x.id)===id;})[0];if(!e)return;
  var a=b.getAttribute('data-emp-act');
  if(a==='edit')openEmployeeForm(e);else if(a==='dev')kpEmpDevices(e.id);else if(a==='del')deleteEmployee(e.id,e.name);
});

async function sha256hex(str){
  var buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(function(b){return b.toString(16).padStart(2,'0');}).join('');
}

var ROLE_LABELS={director:'Директор',admin:'Администратор',manager:'Менеджер',accountant:'Бухгалтер',master:'Мастер',warehouse:'Складовщик'};
var ROLE_DEVICE_LIMITS={director:3,admin:2,manager:2,accountant:2,master:1};

async function loadEmployees(){
  if(!isLoggedIn())return;
  var list=document.getElementById('employeesList');
  if(list)list.innerHTML='<div style="padding:16px;text-align:center;color:var(--text3)">Загрузка...</div>';
  var res=await sb.rpc('kp_get_employees',rpcAuthParams());
  if(res.error||rpcFailed(res)){
    if(list)list.innerHTML='<div style="padding:16px;color:var(--danger)">'+esc(rpcMsg(res,'Ошибка загрузки'))+'</div>';
    return;
  }
  employeesData=res.data.employees||[];
  renderEmployees();
}

function renderEmployees(){
  var list=document.getElementById('employeesList');
  if(!list)return;
  if(!employeesData.length){
    list.innerHTML='<div class="empty-state" style="padding:24px"><div class="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div><p>Сотрудников нет. Нажмите «+ Добавить»</p></div>';
    return;
  }
  var _enow=new Date();_enow.setHours(0,0,0,0);
  var _etom=new Date(_enow);_etom.setDate(_etom.getDate()+1);
  var _EMONTHS=['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
  list.innerHTML='<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>ФИО</th><th>Логин</th><th>Роль</th><th>Устройства</th><th>Действия</th></tr></thead><tbody>'+
  employeesData.map(function(e){
    var devInfo=(e.active_devices||0)+' / '+(e.device_limit||1);
    var lastSeen=e.last_seen?new Date(e.last_seen).toLocaleDateString('ru'):'—';
    // Birthday badge
    var cakeHtml='';var bdayLabel='';
    if(e.birthday){
      var bp=String(e.birthday).split('-');
      if(bp.length>=3){
        var bm=parseInt(bp[1],10)-1,bd=parseInt(bp[2],10);
        var isTodayE=(_enow.getMonth()===bm&&_enow.getDate()===bd);
        var isTomE=(_etom.getMonth()===bm&&_etom.getDate()===bd);
        var clrE=isTodayE?'#a855f7':isTomE?'#f59e0b':'';
        bdayLabel='<div style="font-size:11px;color:'+(clrE||'var(--text3)')+';margin-top:1px">'+(isTodayE?kpIco('gift') + ' ':isTomE?kpIco('gift') + ' ':'')+bd+' '+_EMONTHS[bm]+(isTodayE?' — сегодня!':isTomE?' — завтра':'')+'</div>';
        if(isTodayE||isTomE)cakeHtml='<svg title="'+(isTodayE?'День рождения сегодня!':'День рождения завтра')+'" style="vertical-align:middle;margin-left:6px" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="'+clrE+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2z"/><path d="M16 11V9a4 4 0 0 0-8 0v2"/><line x1="12" y1="11" x2="12" y2="21"/><path d="M8 7c0-1 .5-2 1.5-2.5S12 3 12 2c0 1-.5 2-1.5 2.5S8 6 8 7z"/></svg>';
      }
    }
    return '<tr>'+
      '<td>'+esc(e.name)+cakeHtml+bdayLabel+'</td>'+
      '<td style="font-family:monospace;font-size:12px">'+esc(e.login)+'</td>'+
      '<td>'+esc(ROLE_LABELS[e.role]||e.role)+(e.role==='manager'?'<div style="font-size:11px;color:var(--text3);margin-top:1px">'+(e.money_all?'деньги: все':'деньги: свои')+'</div>':'')+'</td>'+
      '<td style="font-size:12px">'+devInfo+'<br><span style="color:var(--text3);font-size:10px">'+lastSeen+'</span>'+(e.dev_req?'<br><span class="pl-wait ed-pill">Просит замену</span>':'')+'</td>'+
      '<td><div style="display:flex;gap:4px;flex-wrap:wrap">'+
        '<button class="btn btn-ghost" style="font-size:11px;padding:3px 8px;display:inline-flex;align-items:center;gap:4px" data-emp-act="edit" data-emp-id="'+esc(e.id)+'" title="Редактировать"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>'+
        '<button class="btn btn-ghost" style="font-size:11px;padding:3px 8px;display:inline-flex;align-items:center;gap:4px" data-emp-act="dev" data-emp-id="'+esc(e.id)+'" title="Устройства сотрудника"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg> Устройства</button>'+
        '<button class="btn btn-ghost" style="font-size:11px;padding:3px 8px;color:var(--danger)" data-emp-act="del" data-emp-id="'+esc(e.id)+'" aria-label="Удалить сотрудника">✕</button>'+
      '</div></td>'+
    '</tr>';
  }).join('')+'</tbody></table></div>';
}

function openEmployeeForm(emp){
  var role=emp?(emp.role==='director'?'admin':emp.role):'manager';
  document.getElementById('empId').value=emp?emp.id:'';
  document.getElementById('empName').value=emp?emp.name:'';
  document.getElementById('empLogin').value=emp?emp.login:'';
  document.getElementById('empPass').value='';
  document.getElementById('empBirthday').value=emp&&emp.birthday?String(emp.birthday).substring(0,10):'';
  document.getElementById('empRole').value=role;
  var _em=document.getElementById('empMoney');if(_em)_em.value=emp&&emp.money_all?'all':'own';
  kpEmpMoneyShow(role);
  // sync radio buttons
  var radios=document.querySelectorAll('input[name="empRoleRadio"]');
  radios.forEach(function(r){r.checked=r.value===role;});
  document.getElementById('employeeModalTitle').textContent=emp?'Редактировать сотрудника':'Новый сотрудник';
  var hint=document.getElementById('empPassHint');
  if(hint)hint.textContent=emp?'(оставьте пустым — не менять)':'(обязательно при создании)';
  document.getElementById('empFormMsg').textContent='';
  kpEmpRules();
  document.getElementById('employeeModal').style.display='flex';
  // sync radio -> select on change
  document.querySelectorAll('input[name="empRoleRadio"]').forEach(function(r){
    r.onchange=function(){document.getElementById('empRole').value=this.value;kpEmpMoneyShow(this.value);};
  });
}

function kpEmpMoneyShow(role){var w=document.getElementById('empMoneyWrap');if(w)w.style.display=role==='manager'?'':'none';}

// Правила логина и пароля — подсказка под полем краснеет, пока правило не выполнено
function kpEmpRules(){
  var l=(document.getElementById('empLogin')||{}).value||'',p=(document.getElementById('empPass')||{}).value||'';
  var lr=document.getElementById('empLoginRule'),pr=document.getElementById('empPassRule');
  if(lr){var lb=l!==''&&(l.length<3||!/^[a-zA-Z0-9_\-]+$/.test(l));lr.classList.toggle('is-bad',lb);
    lr.textContent=l&&/[а-яё]/i.test(l)?'Только латинские буквы (английская раскладка), цифры, _ и -.':l&&/\s/.test(l)?'Логин пишется без пробелов.':l&&!/^[a-zA-Z0-9_\-]*$/.test(l)?'Только латинские буквы, цифры, _ и -.':'3–16 символов: латинские буквы, цифры, _ и -. Без пробелов и русских букв.';}
  if(pr){pr.classList.toggle('is-bad',p!==''&&p.length<6);pr.textContent=p&&p.length<6?'Минимум 6 символов.':'6–16 символов, любые буквы, цифры и знаки. Большие и маленькие буквы различаются.';}
}

function closeEmployeeForm(){
  document.getElementById('employeeModal').style.display='none';
}

async function saveEmployee(){
  var empId=document.getElementById('empId').value||null;
  var name=document.getElementById('empName').value.trim();
  var login=document.getElementById('empLogin').value.trim().toLowerCase();
  var pass=document.getElementById('empPass').value;
  var role=document.getElementById('empRole').value;
  var msgEl=document.getElementById('empFormMsg');
  if(!name){msgEl.textContent='Введите ФИО';return;}
  if(name.length<2){msgEl.textContent='ФИО слишком короткое (минимум 2 символа)';return;}
  if(!login){msgEl.textContent='Введите логин';return;}
  if(login.length<3){msgEl.textContent='Логин слишком короткий (минимум 3 символа)';return;}
  if(login.length>16){msgEl.textContent='Логин слишком длинный (максимум 16 символов)';return;}
  if(!/^[a-zA-Z0-9_\-]+$/.test(login)){msgEl.textContent='Логин может содержать только латинские буквы, цифры, _ и -';return;}
  if(!empId&&!pass){msgEl.textContent='Введите пароль';return;}
  if(pass&&pass.length<6){msgEl.textContent='Пароль слишком короткий (минимум 6 символов)';return;}
  if(pass&&pass.length>16){msgEl.textContent='Пароль слишком длинный (максимум 16 символов)';return;}
  var passHash=null;
  if(pass){
    try{passHash=await sha256hex(pass);}
    catch(e){msgEl.textContent='Ошибка хеширования пароля';return;}
  }
  var params=Object.assign({},rpcAuthParams(),{
    p_employee_id:empId||null,
    p_name:name,
    p_login:login,
    p_pass_hash:passHash,
    p_role:role,
    p_birthday:document.getElementById('empBirthday').value||null
  });
  var res=await sb.rpc('kp_save_employee',params);
  if(res.error||rpcFailed(res)){msgEl.textContent=rpcMsg(res,'Ошибка сохранения');return;}
  if(role==='manager'){
    var _mAll=(document.getElementById('empMoney')||{}).value==='all';
    var _old=empId&&employeesData.find(function(x){return x.id===empId;});
    if(!_old||!!_old.money_all!==_mAll){
      var mres=await sb.rpc('kp_set_money_all',Object.assign({},rpcAuthParams(),{p_employee_id:(res.data&&res.data.id)||empId,p_all:_mAll}));
      if(mres.error||rpcFailed(mres)){msgEl.textContent=rpcMsg(mres,'Не удалось сохранить доступ к деньгам');return;}
    }
  }
  closeEmployeeForm();
  toast('Сохранено','success');
  loadEmployees();
}

async function deleteEmployee(empId,name){
  appConfirm('Удалить сотрудника «'+name+'»?',async function(){
    var res=await sb.rpc('kp_delete_employee',Object.assign({},rpcAuthParams(),{p_employee_id:empId}));
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка удаления'),'error');return;}
    toast('Сотрудник удалён','success');
    loadEmployees();
  });
}

async function resetEmpDevices(empId){
  appConfirm('Сбросить все устройства этого сотрудника?',async function(){
    var res=await sb.rpc('kp_reset_employee_devices',Object.assign({},rpcAuthParams(),{p_employee_id:empId}));
    if(res.error||rpcFailed(res)){toast(rpcMsg(res,'Ошибка сброса'),'error');return;}
    toast('Устройства сброшены','success');
    loadEmployees();
  });
}

// ================================================================
// Страница Сделки
// ================================================================
var _dealsFilter='all',_dealsSearch='',_dealsActiveDeal=null;

// суммы в сделках — всегда точные, до рубля (без «1К ₽»)
function _fmtShort(n){
  if(!n&&n!==0)return'—';
  return fmt(n);
}

function _plural(n,one,few,many){
  n=Math.abs(+n||0)%100;var n1=n%10;
  if(n>10&&n<20)return many;
  if(n1===1)return one;
  if(n1>=2&&n1<=4)return few;
  return many;
}

// КП хранят дату строкой "ДД.ММ.ГГГГ", которую new Date() не разбирает
function _quoteDate(h){
  if(h.created_at){var c=new Date(h.created_at);if(!isNaN(c))return c;}
  var m=String(h.date||'').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if(m)return new Date(+m[3],+m[2]-1,+m[1]);
  return new Date(h.date||'');
}

function renderDealsPage(){
  var data=historyData||[];
  var now=new Date();
  var thisM=now.getMonth(),thisY=now.getFullYear();
  var prevM=thisM===0?11:thisM-1,prevY=thisM===0?thisY-1:thisY;
  var filtered=data.filter(function(h){
    if(_dealsFilter==='month'){var d=_quoteDate(h);return d.getMonth()===thisM&&d.getFullYear()===thisY;}
    if(_dealsFilter==='prev'){var d=_quoteDate(h);return d.getMonth()===prevM&&d.getFullYear()===prevY;}
    return true;
  });
  if(_dealsSearch){
    var q=_dealsSearch.toLowerCase();
    filtered=filtered.filter(function(h){
      return(h.clientName||'').toLowerCase().includes(q)||(h.clientPhone||'').includes(q)||(h.num||'').toLowerCase().includes(q)||((h.client&&h.client.addr)||'').toLowerCase().includes(q);
    });
  }
  if(window.kpCf)filtered=kpCf.filter('d',filtered);
  var totalSum=data.reduce(function(s,h){return s+(h.total||0);},0);
  var monthCount=data.filter(function(h){var d=_quoteDate(h);return d.getMonth()===thisM&&d.getFullYear()===thisY;}).length;
  var avg=data.length?Math.round(totalSum/data.length):0;
  var el=function(id){return document.getElementById(id);};
  if(el('crm-total-count'))el('crm-total-count').textContent=data.length;
  if(el('crm-total-sum'))el('crm-total-sum').textContent=_fmtShort(totalSum);
  if(el('crm-month-count'))el('crm-month-count').textContent=monthCount;
  if(el('crm-avg-sum'))el('crm-avg-sum').textContent=_fmtShort(avg);
  var tbody=el('dealsBody');
  if(!tbody)return;
  if(!filtered.length){tbody.innerHTML='<tr><td colspan="6" class="deals-empty">КП не найдены</td></tr>';return;}
  var _more=filtered.length-_dealsShown;
  tbody.innerHTML=filtered.slice(0,_dealsShown).map(function(h,i){
    var st=h.status||'new';
    var d=_quoteDate(h);
    var dateStr=isNaN(d)?'—':d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'2-digit'});
    return'<tr class="dt-row" data-kp-click="kpOpenDealById('+(+h.id||0)+')">'+'<td>'+(h.num||('#'+i))+'</td><td>'+esc(h.clientName||'—')+(h.source==='lead'?' <span class="kb-lead">заявка</span>':'')+(h.source==='lead'&&!h.responsible_name?' <span class="kb-lead kb-lead-free">свободна</span>':'')+'</td><td style="font-size:11px">'+esc((h.client&&h.client.addr)||h.clientAddress||'—')+'</td><td>'+_fmtShort(h.total||0)+'</td><td>'+kpStBadge(st)+'</td><td>'+dateStr+'</td>'+(window.kpCf?kpCf.cells('d',h.cf):'')+'</tr>';
  }).join('')+(_more>0?'<tr><td colspan="6" class="deals-empty"><button class="btn btn-ghost btn-sm" data-kp-click="kpDealsMore()">Показать ещё '+Math.min(100,_more)+' из '+_more+'</button></td></tr>':'')+(window.kpQuotesLoading?'<tr><td colspan="6" class="deals-empty">Загружаются более старые сделки…</td></tr>':'');
}

// большая база: сделки показываем порциями по 100, карточка открывается по id (не копией всей сделки в разметке)
var _dealsShown=100;
function kpDealsMore(){_dealsShown+=100;renderDealsPage();}
function kpOpenDealById(id){var h=(historyData||[]).find(function(x){return String(x.id)===String(id);});if(h)openDealPanel(h);}
function filterDeals(type,btn){
  _dealsShown=100;
  _dealsFilter=type;
  document.querySelectorAll('.deals-ftab').forEach(function(b){b.classList.remove('on');});
  if(btn)btn.classList.add('on');
  renderDealsPage();
}

function filterDealsSearch(val){_dealsSearch=val;_dealsShown=100;renderDealsPage();}

// Блоки разделов в карточке сделки (выезды, гарантия, склад, 1С, чаты, история, заявка).
// Раздел подключает свой блок один раз: kpDealBlock('имя', порядок, function(h, slot){…}).
// При каждом открытии карточка создаёт каждому блоку своё место в постоянном порядке,
// блок пишет только в него (позже — через kpDealSlot('имя')). Имя — ключ, поэтому блок не может повториться.
// Порядок меньше 0 — над строками сделки.
var _kpDealBlocks={};
function kpDealBlock(name,order,fn){_kpDealBlocks[name]={order:order,fn:fn};}
function kpDealSlot(name){return document.querySelector('#dpBody > .dp-slot[data-block="'+name+'"]');}
function _kpDealBlocksRun(h,body){
  if(!body||!h)return;
  var full=(window.historyData||[]).find(function(x){return String(x.id)===String(h.id);})||h,first=body.firstChild;
  Object.keys(_kpDealBlocks).sort(function(a,b){return _kpDealBlocks[a].order-_kpDealBlocks[b].order;}).forEach(function(k){
    var slot=document.createElement('div');slot.className='dp-slot';slot.setAttribute('data-block',k);
    if(_kpDealBlocks[k].order<0)body.insertBefore(slot,first);else body.appendChild(slot);
    try{_kpDealBlocks[k].fn(full,slot);}catch(e){console.error('Блок карточки сделки «'+k+'»:',e);}
  });
}

function openDealPanel(hJson){
  var h;
  try{h=typeof hJson==='string'?JSON.parse(hJson):hJson;}catch(e){return;}
  _dealsActiveDeal=h;
  var pn=document.getElementById('dpName');if(pn)pn.textContent=h.clientName||'Клиент';
  var sw=document.getElementById('dpStatusWrap');if(sw)sw.innerHTML=kpStBadge(h.status);kpStMark(h.status);
  var body=document.getElementById('dpBody');
  var editInfo='';
  if(h.edit_log&&h.edit_log.length){var el=h.edit_log[h.edit_log.length-1];var ed=el.at?new Date(el.at).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'2-digit'}):'';editInfo='<div class="dp-row"><span>Изменил:</span><span>'+esc(el.name||'—')+' '+ed+'</span></div>';}
  if(body)body.innerHTML='<div class="dp-row"><span>Телефон:</span><span>'+esc(h.clientPhone||'—')+'</span></div>'+
    '<div class="dp-row"><span>Адрес:</span><span>'+esc((h.client&&h.client.addr)||h.clientAddress||'—')+'</span></div>'+
    '<div class="dp-row"><span>Сумма:</span><span>'+_fmtShort(h.total||0)+'</span></div>'+
    (h.prepay>0?'<div class="dp-row"><span>Предоплата по КП:</span><span>'+_fmtShort(h.prepay)+'</span></div>':'')+
    '<div class="dp-row"><span>КП №:</span><span>'+esc(h.num||'—')+'</span></div>'+
    (h.responsible_name?'<div class="dp-row"><span>Ответственный:</span><span class="dp-resp">'+esc(h.responsible_name)+'</span></div>':'')+
    editInfo;
  _kpDealBlocksRun(h,body);
  var dp=document.getElementById('dealPanel');if(dp)dp.classList.add('open');
}

function closeDealPanel(){
  var dp=document.getElementById('dealPanel');if(dp)dp.classList.remove('open');
  _dealsActiveDeal=null;
}

function changeDealStatus(newStatus){
  if(!_dealsActiveDeal)return;
  _dealsActiveDeal.status=newStatus;
  if(historyData&&_dealsActiveDeal.id){var h=historyData.find(function(x){return x.id===_dealsActiveDeal.id;});if(h)h.status=newStatus;}
  var sw=document.getElementById('dpStatusWrap');if(sw)sw.innerHTML=kpStBadge(newStatus);kpStMark(newStatus);
  renderDealsPage();
}

// ================================================================
// Страница Мастер
// ================================================================
var _masterFilter='all';

function renderMasterPage(){
  var data=historyData||[];
  var fmtK=function(n){return fmt(n||0);};
  var now=new Date();
  var thisM=now.getMonth(),thisY=now.getFullYear();
  var mn=['Январе','Феврале','Марте','Апреле','Мае','Июне','Июле','Августе','Сентябре','Октябре','Ноябре','Декабре'];
  var getDate=function(h){return _quoteDate(h);};
  var monthData=data.filter(function(h){var d=getDate(h);return d.getMonth()===thisM&&d.getFullYear()===thisY;});
  var todayData=data.filter(function(h){return getDate(h).toDateString()===now.toDateString();});
  var doneMonth=monthData.filter(function(h){return h.status==='done';});
  var monthRev=monthData.reduce(function(s,h){return s+(h.total||0);},0);
  var setEl=function(id,v){var e=document.getElementById(id);if(e)e.textContent=v;};
  setEl('m-stat-today',todayData.length);
  setEl('m-stat-today-sub',todayData.length?'заявок на сегодня':'нет заявок');
  setEl('m-stat-done',doneMonth.length);
  setEl('m-stat-done-sub','в '+mn[thisM]);
  setEl('m-stat-rev',fmtK(monthRev));
  setEl('m-stat-rev-sub',mn[thisM]);
  setEl('m-stat-salary','—');
  _renderMasterList(data);
}

function _renderMasterList(data){
  var now=new Date();
  var filtered=data;
  if(_masterFilter==='today')filtered=data.filter(function(h){return _quoteDate(h).toDateString()===now.toDateString();});
  else if(_masterFilter==='upcoming')filtered=data.filter(function(h){return _quoteDate(h)>now;});
  var el=document.getElementById('masterJobsList');
  if(!el)return;
  if(!filtered.length){el.innerHTML='<div class="jobs-empty">Заявок нет</div>';return;}
  var groups={},order=[];
  filtered.forEach(function(h){
    var d=_quoteDate(h);
    var key=isNaN(d)?'—':d.toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
    if(!groups[key]){groups[key]=[];order.push(key);}
    groups[key].push(h);
  });
  el.innerHTML=order.map(function(day){
    var items=groups[day].map(function(h){
      var st=h.status||'new';
      return'<div class="job-card"><div class="job-card-top"><span class="job-name">'+esc(h.clientName||'Клиент')+'</span>'+kpStBadge(st)+'</div>'+'<div class="job-addr">'+esc((h.client&&h.client.addr)||h.clientAddress||'—')+'</div>'+'<div class="job-sum">'+_fmtShort(h.total||0)+'</div></div>';
    }).join('');
    return'<div class="jobs-day"><div class="jobs-day-lbl">'+esc(day)+'</div>'+items+'</div>';
  }).join('');
}

function filterMasterJobs(type,btn){
  _masterFilter=type;
  document.querySelectorAll('#page-master .deals-ftab').forEach(function(b){b.classList.remove('on');});
  if(btn)btn.classList.add('on');
  _renderMasterList(historyData||[]);
}

// ================================================================
// Страница Бухгалтер
// ================================================================

function renderAccountantPage(){
  var data=historyData||[];
  var fmtR=function(n){return Math.round(n||0).toLocaleString('ru-RU')+' ₽';};
  var now=new Date();
  var monthSet={};
  data.forEach(function(h){var d=_quoteDate(h);if(!isNaN(d)){var k=d.getFullYear()+'-'+(d.getMonth()+1);monthSet[k]={y:d.getFullYear(),m:d.getMonth()};}});
  monthSet[now.getFullYear()+'-'+(now.getMonth()+1)]={y:now.getFullYear(),m:now.getMonth()};
  var months=Object.values(monthSet);
  months.sort(function(a,b){return b.y-a.y||b.m-a.m;});
  var mn=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  var sel=document.getElementById('salPeriodSel');
  if(sel&&!sel.options.length){months.forEach(function(mo){var opt=document.createElement('option');opt.value=mo.y+'-'+mo.m;opt.textContent=mn[mo.m]+' '+mo.y;sel.appendChild(opt);});}
  var chosen=sel&&sel.value?sel.value.split('-').map(Number):null;
  var selY=chosen?chosen[0]:now.getFullYear(),selM=chosen?chosen[1]:now.getMonth();
  var periodData=data.filter(function(h){var d=_quoteDate(h);return d.getMonth()===selM&&d.getFullYear()===selY;});
  var team=(teamData||[]).filter(function(e){return e&&e.name;});
  var grid=document.getElementById('salGrid');
  if(!grid)return;
  if(!team.length){grid.innerHTML='<div class="wh-empty">Сотрудников пока нет. Добавьте их в разделе «Сотрудники».</div>';return;}
  grid.innerHTML=team.map(function(e){
    var own=periodData.filter(function(h){return (h.responsible_name||'').trim()===e.name.trim();});
    var sum=own.reduce(function(s,h){return s+(h.total||0);},0);
    var done=own.filter(function(h){return h.status==='done';}).length;
    var initials=e.name.trim().split(/\s+/).slice(0,2).map(function(w){return w.charAt(0).toUpperCase();}).join('');
    return'<div class="sal-card"><div class="sal-initials">'+esc(initials)+'</div><div class="sal-info"><div class="sal-name">'+esc(e.name)+'</div><div class="sal-role">'+esc(ROLE_LABELS[e.role]||e.role||'')+' · '+own.length+' КП · '+done+' выполн.</div></div><div class="sal-num">'+fmtR(sum)+'</div></div>';
  }).join('');
}


function exportSalaryReport(){toast('Экспорт отчёта — в разработке','info');}

// ================================================================
// Страница Склад
// ================================================================
var _whFilter='all',_whItems=null,_whOpType='in';

function _fmtWh(n){if(!n&&n!==0)return'—';return fmt(n);}

// Партии склада (migration_54): w.lots = [{q, p, at, o, d}] — сумма по партиям; цены разных партий — строкой под ценой
function kpWhSum(w){var l=Array.isArray(w&&w.lots)?w.lots:null;if(!l||!l.length)return (Number(w&&w.price)||0)*(Number(w&&w.q)||0);return l.reduce(function(s,x){return s+(Number(x.q)||0)*(Number(x.p)||0);},0);}
function kpWhLotsHtml(w){var l=Array.isArray(w&&w.lots)?w.lots.filter(function(x){return Number(x.q)>0;}):[];
  var diff=l.some(function(x){return (Number(x.p)||0)!==(Number(w.price)||0);})||l.some(function(x){return x.d;});if(l.length<2&&!diff)return '';
  return '<div class="wh-lots">'+l.map(function(x){return esc(String(Number(x.q)))+' × '+_fmtWh(Number(x.p)||0)+(x.d?' · под '+esc(String(x.d)):'');}).join('<br>')+'</div>';}
window.kpWhSum=kpWhSum;
function renderWarehousePage(){
  if(!_whItems){
    // склад этой компании ещё не загружен — ничего прежнего не показываем
    var setE=function(id,v){var e=document.getElementById(id);if(e)e.textContent=v;};
    setE('wh-stat-count','…');setE('wh-stat-sum','…');setE('wh-stat-shortage','…');
    var tb=document.getElementById('whBody');if(tb)tb.innerHTML='<tr><td colspan="9" class="wh-empty">Загружаю склад…</td></tr>';
    if(currentKeyId)loadWarehouseFromServer();
    return;
  }
  var low=_whItems.filter(function(w){return w.st==='low'||w.st==='out';}).length;
  var totalSum=_whItems.reduce(function(s,w){return s+kpWhSum(w);},0);
  var setEl=function(id,v){var e=document.getElementById(id);if(e)e.textContent=v;};
  setEl('wh-stat-count',_whItems.length);
  setEl('wh-stat-sum',_fmtWh(totalSum));
  setEl('wh-stat-shortage',low);
  _renderWhTable();
}

function _whStatus(st){
  if(st==='ok')return'<span class="wh-badge wh-ok"><svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="2 6 5 9 10 3"/></svg>В наличии</span>';
  if(st==='low')return'<span class="wh-badge wh-low"><svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="2" x2="6" y2="7"/><circle cx="6" cy="10" r=".8" fill="currentColor" stroke="none"/></svg>Мало</span>';
  return'<span class="wh-badge wh-out"><svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="2" y1="2" x2="10" y2="10"/><line x1="10" y1="2" x2="2" y2="10"/></svg>Нет</span>';
}

function _renderWhTable(){
  var search=(document.getElementById('whSearch')||{value:''}).value.toLowerCase();
  var items=_whItems.filter(function(w){
    var catOk=_whFilter==='all'||w.cat===_whFilter;
    var searchOk=!search||w.n.toLowerCase().indexOf(search)>-1||w.cat.toLowerCase().indexOf(search)>-1;
    return catOk&&searchOk;
  });
  var tbody=document.getElementById('whBody');
  if(!tbody)return;
  var totalFilt=items.reduce(function(s,w){return s+kpWhSum(w);},0);
  var foot=document.getElementById('wh-foot-total');
  if(foot)foot.textContent=_fmtWh(totalFilt);
  if(!items.length){tbody.innerHTML='<tr><td colspan="6" class="wh-empty">'+(_whItems.length?'Позиций не найдено':'Склад пуст. Нажмите «+ Приход», чтобы добавить товар')+'</td></tr>';return;}
  tbody.innerHTML=items.map(function(w){
    var pct=w.max?Math.min(100,Math.round(w.q/w.max*100)):100;
    return'<tr class="wh-row">'+
      '<td class="wh-name-cell"><div class="wh-item-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2 6l6-5 6 5v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6z"/></svg></div>'+esc(w.n)+'</td>'+
      '<td><span class="wh-cat-badge">'+esc(w.cat)+'</span></td>'+
      '<td><div class="wh-qty-wrap"><div class="wh-qty-bar"><div class="wh-qty-fill" style="width:'+pct+'%;background:'+(w.st==='ok'?'#16a34a':w.st==='low'?'#ea580c':'#dc2626')+'"></div></div><span class="wh-qty-num">'+w.q+'</span></div></td>'+
      '<td>'+_whStatus(w.st)+'</td>'+
      '<td class="ta-r wh-price">'+_fmtWh(w.price)+kpWhLotsHtml(w)+'</td>'+
      '<td class="ta-r wh-price">'+_fmtWh(kpWhSum(w))+'</td>'+
    '</tr>';
  }).join('');
}

function filterWH(cat,btn){
  _whFilter=cat;
  document.querySelectorAll('.wh-tab').forEach(function(b){b.classList.remove('on');});
  if(btn)btn.classList.add('on');
  _renderWhTable();
}

var _whOpTitles={
  in:{t:'Приход товара',s:'Добавить новые позиции или пополнить остатки',btn:'Оприходовать',qLbl:'Количество (прибыло)'},
  out:{t:'Расход / Списание',s:'Зафиксировать использование или списание товара',btn:'Списать',qLbl:'Количество (убыло)'},
  inv:{t:'Инвентаризация',s:'Скорректировать фактический остаток по результатам пересчёта',btn:'Сохранить остаток',qLbl:'Фактический остаток'},
};

function openWhOp(type){
  _whOpType=type;
  var cfg=_whOpTitles[type]||_whOpTitles.in;
  var setEl=function(id,v){var e=document.getElementById(id);if(e)e.textContent=v;};
  setEl('whOpTitle',cfg.t);setEl('whOpSub',cfg.s);setEl('whOpQtyLbl',cfg.qLbl);setEl('whOpSaveBtn',cfg.btn);
  ['whOpName','whOpQty','whOpPrice','whOpNote'].forEach(function(id){var e=document.getElementById(id);if(e)e.value='';});
  var msg=document.getElementById('whOpMsg');if(msg)msg.textContent='';
  var priceWrap=document.getElementById('whOpPriceWrap');
  if(priceWrap)priceWrap.style.display=type==='out'?'none':'';
  document.getElementById('whOpModal').style.display='flex';
}

function closeWhOp(){document.getElementById('whOpModal').style.display='none';}

function saveWhOp(){
  var n=document.getElementById('whOpName').value.trim();
  var cat=document.getElementById('whOpCat').value;
  var q=parseInt(document.getElementById('whOpQty').value)||0;
  var price=parseInt(document.getElementById('whOpPrice').value)||0;
  var msg=document.getElementById('whOpMsg');
  if(!n){msg.textContent='Введите наименование';return;}
  if(q<=0){msg.textContent='Введите количество';return;}
  if(!_whItems){msg.textContent='Склад ещё загружается — подождите пару секунд';if(currentKeyId)loadWarehouseFromServer();return;}
  var existing=_whItems.find(function(w){return w.n.toLowerCase()===n.toLowerCase();});
  if(_whOpType==='in'){
    if(existing){existing.q+=q;existing.mv='+'+q+' шт.';if(price)existing.price=price;}
    else{_whItems.push({id:Date.now(),n:n,cat:cat,q:q,max:q*3,price:price||0,mv:'+'+q+' шт.',st:'ok'});}
  } else if(_whOpType==='out'){
    if(!existing){msg.textContent='Товар не найден на складе';return;}
    existing.q=Math.max(0,existing.q-q);existing.mv='−'+q+' шт.';
  } else if(_whOpType==='inv'){
    if(existing){existing.q=q;existing.mv='Инв.';}
    else{_whItems.push({id:Date.now(),n:n,cat:cat,q:q,max:q*2,price:price||0,mv:'Инв.',st:'ok'});}
  }
  _whItems.forEach(function(w){w.st=w.q===0?'out':w.q<=Math.ceil(w.max*0.2)?'low':'ok';});
  closeWhOp();
  renderWarehousePage();
  saveWarehouseToServer();
  toast(_whOpType==='in'?'Товар оприходован':'Операция выполнена','success');
}

function toggleWhForm(show){if(show)openWhOp('in');}
function addWhItem(){saveWhOp();}

function applyRoleDataFilters(){
  var role = getCrmRole();
  // Задачи — автоматически фильтр "Мои" для мастера и складовщика
  if(role === 'master' || role === 'warehouse'){
    _taskFilter = 'mine';
    var mineBtn = document.querySelector('.task-filter-btn[data-kp-click*="mine"]');
    if(mineBtn){
      document.querySelectorAll('.task-filter-btn').forEach(function(b){b.classList.remove('active');});
      mineBtn.classList.add('active');
    }
  }
  // График — скрыть кнопку "+ Добавить выезд" для бухгалтера, складовщика и мастера
  // (вход по ключу владельца — роль superadmin — это директор: kpNormRole)
  var addBtn = document.getElementById('scheduleAddBtn');
  if(addBtn){
    var nr = kpNormRole(role), canAddSchedule = (nr === 'director' || nr === 'manager' || nr === 'admin');
    addBtn.style.display = canAddSchedule ? '' : 'none';
  }
}

var _whLoadRun=0;
async function loadWarehouseFromServer(){
  if(!sb||!currentKeyId)return;
  var run=++_whLoadRun,key=currentKeyId;
  var res=await sb.rpc('kp_load_warehouse',rpcAuthParams());
  if(run!==_whLoadRun||key!==currentKeyId)return;   // ответ опоздал: уже вышли или вошли в другую компанию
  if(res.error||rpcFailed(res))return;
  var items=res.data.items||[];
  if(typeof items==='string'){try{items=JSON.parse(items);}catch(e){items=[];}}
  if(!Array.isArray(items))items=[];
  _whItems=items;   // в том числе пустой склад
  if(document.getElementById('wh-stat-count'))renderWarehousePage();
}

async function saveWarehouseToServer(){
  if(!sb||!currentKeyId||!_whItems)return;
  var res=await sb.rpc('kp_save_warehouse',Object.assign(rpcAuthParams(),{p_items:JSON.stringify(_whItems)}));
  if(res.error||rpcFailed(res))toast('Склад не сохранён на сервере — изменения пропадут после перезагрузки','error');
}


/* ================================================================
   НОВЫЕ ФУНКЦИИ: Аналитика, Задачи, Канбан, Файлы, Звонки,
   Уведомления, Глобальный поиск
   НЕ меняем существующую логику — только добавляем.
================================================================ */

/* ── Навигация к новым страницам (render-хуки добавлены в navTo в index.html) ── */

/* ── Уведомления ─────────────────────────────────────────────── */
function toggleNotifPanel(){
  var panel = document.getElementById('notifPanel');
  if(!panel) return;
  panel.classList.toggle('open');
  if(panel.classList.contains('open')){
    document.addEventListener('click', closeNotifOnOutside);
  }
}
function closeNotifOnOutside(e){
  var panel = document.getElementById('notifPanel');
  var btn = document.getElementById('notifBtn');
  if(panel && !panel.contains(e.target) && e.target !== btn && !btn.contains(e.target)){
    panel.classList.remove('open');
    document.removeEventListener('click', closeNotifOnOutside);
  }
}
function clearNotifs(){
  var dot = document.getElementById('notifDot');
  if(dot) dot.style.display='none';
  var list = document.getElementById('notifList');
  if(list) list.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text3);font-size:13px">Нет новых уведомлений</div>';
}

/* ── Глобальный поиск ───────────────────────────────────────── */
function onGlobalSearch(val){
  var box = document.getElementById('globalSearchResults');
  if(!box) return;
  var q = (val||'').trim().toLowerCase();
  if(q.length < 2){box.style.display='none';box.innerHTML='';return;}

  var results = [];

  // КП (historyData)
  (historyData||[]).forEach(function(h){
    var haystack = [h.clientName,h.phone,h.address,(h.services||[]).map(function(s){return s.name;}).join(' ')].join(' ').toLowerCase();
    if(haystack.indexOf(q)!==-1){
      var svcName = (h.services&&h.services[0])?h.services[0].name:'';
      results.push({type:'kp',icon:kpIco('file'),label:h.clientName||'КП',sub:(h.phone?h.phone+' — ':'')+svcName,id:h.id});
    }
  });

  // Контакты (contactsData)
  (contactsData||[]).forEach(function(c){
    var haystack = [c.name,c.phone,c.email,c.address].join(' ').toLowerCase();
    if(haystack.indexOf(q)!==-1){
      results.push({type:'contact',icon:kpIco('user'),label:c.name||'Контакт',sub:[c.phone,c.email].filter(Boolean).join(' · '),id:c.id});
    }
  });

  // Расписание (scheduleJobs)
  var jobs = (typeof scheduleJobs!=='undefined'?scheduleJobs:[]);
  jobs.forEach(function(j){
    var haystack = [j.clientName,j.address,(j.works||[]).join(' '),j.note].join(' ').toLowerCase();
    if(haystack.indexOf(q)!==-1){
      results.push({type:'schedule',icon:kpIco('calendar'),label:j.clientName||'Задача',sub:(j.date||'')+(j.address?' — '+j.address:''),id:j.id});
    }
  });

  if(!results.length){
    box.innerHTML='<div class="gs-empty">Ничего не найдено</div>';
    box.style.display='';
    return;
  }

  var html = results.slice(0,12).map(function(r){
    return '<div class="gs-item" data-kp-click="onSearchResultClick(\''+kpJs(r.type)+'\',\''+kpJs(r.id)+'\')">'
      +'<div class="gs-icon">'+r.icon+'</div>'
      +'<div class="gs-text">'
        +'<div class="gs-label">'+esc(r.label)+'</div>'
        +(r.sub?'<div class="gs-sub">'+esc(r.sub)+'</div>':'')
      +'</div>'
      +'<span class="gs-type">'+(r.type==='kp'?'КП':r.type==='contact'?'Контакт':'Расписание')+'</span>'
    +'</div>';
  }).join('');
  box.innerHTML = html;
  box.style.display = '';
}

function closeGlobalSearch(){
  var box = document.getElementById('globalSearchResults');
  var inp = document.getElementById('globalSearchInput');
  if(box){box.style.display='none';box.innerHTML='';}
  if(inp) inp.value='';
}

function onSearchResultClick(type, id){
  closeGlobalSearch();
  if(type==='kp'){
    showPage('history');
    var h=(historyData||[]).find(function(x){return String(x.id)===String(id);});
    if(h) loadFromHistory(h.id);
  } else if(type==='contact'){
    showPage('contacts');
    setTimeout(function(){
      var inp=document.getElementById('contactsSearch');
      if(inp){inp.value='';inp.dispatchEvent(new Event('input'));}
    },100);
  } else if(type==='schedule'){
    showPage('schedule');
  }
}

// Закрываем поиск при клике вне
document.addEventListener('click',function(e){
  var wrap=document.getElementById('globalSearchWrap');
  if(wrap&&!wrap.contains(e.target)) closeGlobalSearch();
});

/* ── АНАЛИТИКА ───────────────────────────────────────────────── */
var _anPeriod = 'year';

function setAnPeriod(p, btn){
  _anPeriod = p;
  document.querySelectorAll('.an-tab').forEach(function(b){b.classList.remove('on');});
  if(btn) btn.classList.add('on');
  renderAnalyticsPage();
}

function renderAnalyticsPage(){
  var MONTHS = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
  var now = new Date();
  var data = historyData || [];

  // Populate responsible filter
  var respSel = document.getElementById('anRespFilter');
  if(respSel){
    var respNames = [];
    data.forEach(function(h){if(h.responsible_name&&respNames.indexOf(h.responsible_name)<0)respNames.push(h.responsible_name);});
    var curVal = respSel.value;
    respSel.innerHTML = '<option value="">Все сотрудники</option>' +
      respNames.map(function(n){return'<option value="'+esc(n)+'"'+(curVal===n?' selected':'')+'>'+esc(n)+'</option>';}).join('');
  }
  var respFilter = respSel ? respSel.value : '';

  // Date filter
  var periodStart = null;
  if(_anPeriod==='month') periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  else if(_anPeriod==='quarter') periodStart = new Date(now.getFullYear(), now.getMonth()-2, 1);
  else if(_anPeriod==='year') periodStart = new Date(now.getFullYear(), 0, 1);

  function inPeriod(h){
    if(!periodStart) return true;
    var d = _quoteDate(h);
    return !isNaN(d) && d >= periodStart;
  }

  var filtered = data.filter(function(h){
    return inPeriod(h) && (!respFilter || h.responsible_name===respFilter);
  });

  // Prev period for comparison
  var prevStart = null, prevEnd = null;
  if(_anPeriod==='month'){prevEnd=periodStart;prevStart=new Date(now.getFullYear(),now.getMonth()-1,1);}
  else if(_anPeriod==='quarter'){prevEnd=periodStart;prevStart=new Date(now.getFullYear(),now.getMonth()-5,1);}
  else if(_anPeriod==='year'){prevEnd=periodStart;prevStart=new Date(now.getFullYear()-1,0,1);}
  var prevFiltered = prevStart ? data.filter(function(h){
    var d=_quoteDate(h);return !isNaN(d)&&d>=prevStart&&d<prevEnd&&(!respFilter||h.responsible_name===respFilter);
  }) : [];

  function fmtMoney(n){return fmt(n||0);}
  function fmtShortNum(n){if(n>=1000000)return(n/1000000).toFixed(1)+'М';if(n>=1000)return Math.round(n/1000)+'К';return String(n);}
  function delta(cur,prev){if(!prev)return'';var d=cur-prev;var sign=d>0?'+':'';var pct=prev?Math.round(Math.abs(d)/prev*100):0;return'<span class="an-delta '+(d>=0?'pos':'neg')+'">'+sign+pct+'% к пред. периоду</span>';}

  var totalKp = filtered.length;
  var doneKp = filtered.filter(function(h){return h.status==='done';});
  var doneCnt = doneKp.length;
  var totalRev = doneKp.reduce(function(s,h){return s+(h.total||0);},0);
  var avgCheck = doneCnt ? Math.round(totalRev/doneCnt) : 0;
  var prevKp = prevFiltered.length;
  var prevDoneKp = prevFiltered.filter(function(h){return h.status==='done';});
  var prevRev = prevDoneKp.reduce(function(s,h){return s+(h.total||0);},0);

  function set(id,v){var e=document.getElementById(id);if(e)e.innerHTML=v;}
  set('an-total-kp', totalKp);
  set('an-total-kp-sub', delta(totalKp,prevKp));
  set('an-revenue', fmtMoney(totalRev));
  set('an-revenue-sub', delta(totalRev,prevRev));
  set('an-avg-check', fmtMoney(avgCheck));
  set('an-avg-sub', doneCnt?'по '+doneCnt+' выполненным':'нет данных');
  set('an-done', doneCnt);
  set('an-done-sub', totalKp?'<span class="an-delta pos">'+Math.round(doneCnt/totalKp*100)+'% конверсия</span>':'');
  set('an-contacts-cnt', (contactsData||[]).length);
  var newContacts = (contactsData||[]).filter(function(c){return periodStart&&new Date(c.created_at||'')>=periodStart;}).length;
  set('an-contacts-sub', periodStart&&newContacts?'+'+newContacts+' за период':'');

  // Monthly bars (last 6 or 12 months depending on period)
  var barCount = (_anPeriod==='year'||_anPeriod==='all') ? 12 : 6;
  var kpByMonth = [], revByMonth = [], barLabels = [];
  for(var bi=barCount-1;bi>=0;bi--){
    var bm = new Date(now.getFullYear(), now.getMonth()-bi, 1);
    barLabels.push(MONTHS[bm.getMonth()]+(bi===0||bm.getMonth()===0?'\''+(bm.getFullYear()%100):''));
    var monthKp = data.filter(function(h){var d=_quoteDate(h);return !isNaN(d)&&d.getMonth()===bm.getMonth()&&d.getFullYear()===bm.getFullYear()&&(!respFilter||h.responsible_name===respFilter);});
    kpByMonth.push(monthKp.length);
    revByMonth.push(monthKp.reduce(function(s,h){return s+(h.total||0);},0));
  }
  function renderBars(arrData, arrLabels, containerId, colorClass, fmtFn){
    var el = document.getElementById(containerId); if(!el) return;
    var maxV = Math.max.apply(null, arrData.concat([1]));
    el.innerHTML = arrData.map(function(v,i){
      var h = Math.max(4, Math.round(v/maxV*100));
      return '<div class="chart-bar-col">'
        +'<div class="chart-val">'+(v?fmtFn(v):'')+'</div>'
        +'<div class="chart-bar '+colorClass+'" style="height:'+h+'%"'+(v===0?' style="opacity:.25;height:4%"':'')+'></div>'
        +'<div class="chart-label">'+arrLabels[i]+'</div>'
        +'</div>';
    }).join('');
  }
  renderBars(kpByMonth, barLabels, 'chart-kp-bars', 'accent', function(v){return v;});
  renderBars(revByMonth, barLabels, 'chart-rev-bars', 'success', function(v){return fmtShortNum(v);});

  // Status breakdown
  var stDefs = kpStages(true).filter(function(s){return s.k!=='lost';}).map(function(s){return {k:s.k,l:esc(s.n),c:s.c};});
  var stCounts = {}; stDefs.forEach(function(s){stCounts[s.k]=0;});
  filtered.forEach(function(h){var k=kpStKey(h.status);if(stCounts[k]!==undefined)stCounts[k]++;});
  var stTotal = filtered.length||1;
  set('an-status-list', stDefs.map(function(s){
    var cnt=stCounts[s.k]; var pct=Math.round(cnt/stTotal*100);
    return '<div class="an-status-row">'
      +'<div class="an-status-name">'+s.l+'</div>'
      +'<div class="an-status-bar-wrap"><div class="an-status-bar" style="width:'+pct+'%;background:'+s.c+'"></div></div>'
      +'<div class="an-status-val">'+cnt+'<span class="an-status-pct"> '+pct+'%</span></div>'
      +'</div>';
  }).join(''));

  // By responsible
  var respMap = {};
  filtered.forEach(function(h){var n=h.responsible_name||'(не указан)';if(!respMap[n])respMap[n]={cnt:0,rev:0};respMap[n].cnt++;respMap[n].rev+=(h.total||0);});
  var respList = Object.keys(respMap).map(function(n){return{name:n,cnt:respMap[n].cnt,rev:respMap[n].rev};}).sort(function(a,b){return b.cnt-a.cnt;});
  var maxRespCnt = respList.length ? respList[0].cnt : 1;
  set('an-resp-list', respList.length ? respList.map(function(r){
    var pct=Math.round(r.cnt/maxRespCnt*100);
    return '<div class="an-resp-row">'
      +'<div class="an-resp-name">'+esc(r.name)+'</div>'
      +'<div class="an-resp-bar-wrap"><div class="an-resp-bar" style="width:'+pct+'%"></div></div>'
      +'<div class="an-resp-info">'+r.cnt+' КП · '+fmtMoney(r.rev)+'</div>'
      +'</div>';
  }).join('') : '<div style="color:var(--text3);font-size:13px;padding:8px 0">Нет данных</div>');

  // Top clients
  var clientMap = {};
  filtered.forEach(function(h){var n=h.clientName||'—';var p=h.clientPhone||'';var key=n+'|'+p;if(!clientMap[key])clientMap[key]={name:n,phone:p,cnt:0,rev:0};clientMap[key].cnt++;clientMap[key].rev+=(h.total||0);});
  var topClients = Object.keys(clientMap).map(function(k){return clientMap[k];}).sort(function(a,b){return b.rev-a.rev;}).slice(0,8);
  set('an-top-clients', topClients.length ?
    '<table class="an-clients-table"><thead><tr><th>#</th><th>Клиент</th><th>Телефон</th><th>КП</th><th>Сумма</th></tr></thead><tbody>'+
    topClients.map(function(c,i){return'<tr><td class="an-ct-num">'+(i+1)+'</td><td>'+esc(c.name)+'</td><td style="color:var(--text3);font-size:12px">'+esc(c.phone)+'</td><td class="an-ct-cnt">'+c.cnt+'</td><td class="an-ct-rev">'+fmtMoney(c.rev)+'</td></tr>';}).join('')+
    '</tbody></table>'
    : '<div style="color:var(--text3);font-size:13px;padding:12px 0">Нет данных за выбранный период</div>');
}

/* ── ЗАДАЧИ ──────────────────────────────────────────────────── */
var _tasks = [];
var _taskFilter = 'open';
var _taskModalPriority = 'mid';

async function loadTasksFromServer(){
  if(!sb||!currentKeyId) return;
  var res = await sb.rpc('kp_load_tasks', rpcAuthParams());
  if(res.error||rpcFailed(res)) return;
  var raw = res.data.tasks || [];
  _tasks = raw.map(function(t){
    return {id:t.id, title:t.title, assignee:t.assignee||'', due:t.due||'', priority:t.priority||'mid', done:!!t.done, created_by:t.created_by||'', created_at:t.created_at||''};
  });
  if(document.getElementById('tasks-list')) renderTasksList();
}

var PRIORITY_LABELS = {high:'Высокий', mid:'Средний', low:'Низкий'};
var PRIORITY_COLORS = {high:'#ef4444', mid:'#f59e0b', low:'#10b981'};

function renderTasksPage(){
  renderTasksList();
}

function renderTasksList(){
  var list = document.getElementById('tasks-list');
  if(!list) return;
  var me = currentEmployeeData ? currentEmployeeData.name : (currentKeyData ? (currentKeyData.master_name||'') : '');
  var now = new Date(); now.setHours(0,0,0,0);
  var filtered = _tasks.filter(function(t){
    if(_taskFilter === 'open') return !t.done;
    if(_taskFilter === 'done') return t.done;
    if(_taskFilter === 'mine') return !t.done && (t.assignee === me || t.created_by === me);
    if(_taskFilter === 'overdue') return !t.done && t.due && new Date(t.due) < now;
    return true;
  });
  if(!filtered.length){
    list.innerHTML = '<div style="padding:32px;text-align:center;color:var(--text3);font-size:13px">Задач нет</div>';
    return;
  }
  // Sort: open first, then by priority (high→mid→low), then by due date
  var pOrd = {high:0,mid:1,low:2};
  filtered.sort(function(a,b){
    if(a.done !== b.done) return a.done ? 1 : -1;
    var pd = (pOrd[a.priority]||1) - (pOrd[b.priority]||1);
    if(pd !== 0) return pd;
    if(a.due && b.due) return a.due < b.due ? -1 : 1;
    if(a.due) return -1;
    if(b.due) return 1;
    return 0;
  });
  list.innerHTML = filtered.map(function(t){
    var overdue = !t.done && t.due && new Date(t.due) < now;
    var dueStr = '';
    if(t.due){
      var d = new Date(t.due);
      dueStr = d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
    }
    var assigneePart = t.assignee
      ? '<span class="task-assignee-badge">'+esc(t.assignee)+_empCakeHtml(t.assignee)+'</span>'
      : '';
    var duePart = t.due
      ? '<span class="task-due-badge'+(overdue?' overdue':'')+'"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'+dueStr+'</span>'
      : '';
    var priColor = PRIORITY_COLORS[t.priority]||'#f59e0b';
    var priLabel = PRIORITY_LABELS[t.priority]||'';
    return '<div class="task-item'+(t.done?' task-done':'')+'" data-id="'+t.id+'">'
      + '<div class="task-check'+(t.done?' done':'')+'" data-kp-click="toggleTask('+t.id+')" title="'+(t.done?'Возобновить':'Выполнено')+'"></div>'
      + '<div class="task-body">'
        + '<div class="task-title'+(t.done?' done':'')+'">'+esc(t.title)+'</div>'
        + '<div class="task-meta-row">'
          + assigneePart
          + duePart
          + '<span class="task-pri-dot" style="background:'+priColor+'" title="'+priLabel+'"></span>'
          + '<span class="task-pri-label" style="color:'+priColor+'">'+priLabel+'</span>'
        + '</div>'
      + '</div>'
      + '<button class="task-del-btn" data-kp-click="deleteTask('+t.id+')" title="Удалить"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>'
    + '</div>';
  }).join('');
}

function toggleTask(id){
  var t = _tasks.find(function(x){return x.id===id;});
  if(!t) return;
  var newDone = !t.done;
  var disappears = !t.done && (_taskFilter === 'open' || _taskFilter === 'mine' || _taskFilter === 'overdue');
  function applyToggle(){
    t.done = newDone;
    renderTasksList();
    if(sb && currentKeyId)
      sb.rpc('kp_update_task', Object.assign(rpcAuthParams(), {p_task_id: id, p_done: newDone}));
  }
  if(disappears){
    var el = document.querySelector('.task-item[data-id="'+id+'"]');
    if(el){ el.classList.add('task-completing'); setTimeout(applyToggle, 320); return; }
  }
  applyToggle();
}

function deleteTask(id){
  _tasks = _tasks.filter(function(t){return t.id!==id;});
  renderTasksList();
  if(sb && currentKeyId)
    sb.rpc('kp_delete_task', Object.assign(rpcAuthParams(), {p_task_id: id}));
}

function filterTasks(f, btn){
  _taskFilter = f;
  document.querySelectorAll('.task-filter-btn').forEach(function(b){ b.classList.remove('active'); });
  if(btn) btn.classList.add('active');
  renderTasksList();
}

function selectTaskPriority(p, btn){
  _taskModalPriority = p;
  document.querySelectorAll('#taskPriorityPick .tpp-btn').forEach(function(b){b.classList.remove('on');});
  if(btn) btn.classList.add('on');
}

function openAddTaskModal(){
  var modal = document.getElementById('taskModal');
  if(!modal) return;
  document.getElementById('taskModalTitle').textContent = 'Новая задача';
  document.getElementById('taskTitleInput').value = '';
  document.getElementById('taskDueInput').value = '';
  _taskModalPriority = 'mid';
  document.querySelectorAll('#taskPriorityPick .tpp-btn').forEach(function(b){
    b.classList.toggle('on', b.dataset.p === 'mid');
  });
  // Populate assignee dropdown
  var sel = document.getElementById('taskAssigneeSelect');
  var me = currentEmployeeData ? currentEmployeeData.name : (currentKeyData ? (currentKeyData.master_name||'') : '');
  sel.innerHTML = '<option value="">— Не назначено —</option>';
  if(me) sel.innerHTML += '<option value="'+esc(me)+'" selected>'+esc(me)+' (я)</option>';
  var team = (employeesData && employeesData.length) ? employeesData : (teamData || []);
  if(team.length){
    team.forEach(function(e){
      if(e.name !== me) sel.innerHTML += '<option value="'+esc(e.name)+'">'+esc(e.name)+'</option>';
    });
  }
  modal.style.display = 'flex';
  setTimeout(function(){document.getElementById('taskTitleInput').focus();},60);
}

function closeTaskModal(){
  var modal = document.getElementById('taskModal');
  if(modal) modal.style.display = 'none';
}

async function saveTaskModal(){
  var title = (document.getElementById('taskTitleInput').value||'').trim();
  if(!title){toast('Введите название задачи','error');return;}
  var assignee = document.getElementById('taskAssigneeSelect').value;
  var due = document.getElementById('taskDueInput').value;
  var me = currentEmployeeData ? currentEmployeeData.name : (currentKeyData ? (currentKeyData.master_name||'') : '');
  var task = {
    id: Date.now(),
    title: title,
    assignee: assignee,
    due: due,
    priority: _taskModalPriority,
    created_by: me,
    created_at: new Date().toISOString(),
    done: false
  };
  _tasks.unshift(task);
  closeTaskModal();
  renderTasksList();
  toast('Задача создана');
  if(sb && currentKeyId){
    var res = await sb.rpc('kp_save_task', Object.assign(rpcAuthParams(), {
      p_title: title,
      p_assignee: assignee||'',
      p_due: due||'',
      p_priority: _taskModalPriority,
      p_created_by: me
    }));
    if(!res.error && !rpcFailed(res) && res.data && res.data.id){
      task.id = res.data.id;
    }
  }
}

/* ── КАНБАН ──────────────────────────────────────────────────── */
// стадии канбана — из общего списка компании (stages.js, kpStRefresh пересобирает при загрузке настроек)
var KB_COLS = kpKbCols();
var KB_STATUS_MAP = kpKbMap();

// Мягкие переносы для длинных русских слов (упрощённые правила П. Хмелёва): браузер на Windows не знает
// русских переносов и рвёт «Константинопольск|ий» без дефиса. Вход — уже экранированный текст (esc).
function kpHyph(s){
  var x='[йьъ]', g='[аеёиоуыэюя]', c='[бвгджзклмнпрстфхцчшщ]', l='[а-яё]';
  var R=[[x,l+l],[g+c,c+g],[c+g,c+g],[g+c,c+c+g],[g+c+c,c+c+g],[c+g,g+l]].map(function(p){return new RegExp('('+p[0]+')(?='+p[1]+')','gi');});
  return String(s).replace(/[А-Яа-яЁё]{8,}/g,function(w){
    R.forEach(function(re){w=w.replace(re,'$1­');});
    // не отрывать одну букву в начале и в конце слова
    return w.replace(/^([^­]?)­/,'$1').replace(/­([^­]?)$/,'$1');
  });
}
// в колонке канбана — последние 150 сделок, остальные через поиск в «Сделках» (иначе на большой базе тормозит)
var KB_SHOW = 150;
function renderKanbanPage(){
  var board = document.getElementById('kanban-board');
  if(!board) return;
  delete board.dataset.rendered;

  function fmtMoney(n){return n?fmt(n):'';}

  KB_COLS = kpKbCols(); KB_STATUS_MAP = kpKbMap();
  var colCards = {};
  KB_COLS.forEach(function(c){colCards[c.id]=[];});
  (historyData||[]).forEach(function(h){
    var col = KB_STATUS_MAP[h.status||'new'] || 'new';
    colCards[col].push(h);
  });
  // спрятанная стадия видна, пока в ней есть сделки
  var VIS = KB_COLS.filter(function(c){return !c.off || colCards[c.id].length;});
  // перенесённая карточка встаёт наверх своей новой колонки (до перезагрузки страницы)
  var kbTop = window._kbTop || {};
  Object.keys(colCards).forEach(function(k){
    colCards[k].sort(function(a,b){return (kbTop[b.id]||0)-(kbTop[a.id]||0);});
  });

  board.classList.toggle('kb-many', VIS.length > 8);   // много стадий — доска прокручивается, колонки не сжимаются
  board.innerHTML = VIS.map(function(col){
    var cards = colCards[col.id];
    var total = cards.reduce(function(s,h){return s+(h.total||0);},0);

    var cardsHTML = cards.slice(0, KB_SHOW).map(function(h){
      var desc = '';
      if(h.services&&h.services.length) desc = h.services[0].name||'';
      else if(h.equipment&&h.equipment.length) desc = h.equipment[0].name||'';
      var d = _quoteDate(h);
      var dateStr = isNaN(d)?'':d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
      // ответственный — инициалы в кружке (полное имя — при наведении), чтобы не обрезалось «Анна Смирн…»
      var rn = String(h.responsible_name||'').trim();
      var ini = rn.split(/\s+/).filter(Boolean).slice(0,2).map(function(w){return w.charAt(0);}).join('').toUpperCase();
      var resp = rn ? '<span class="kb-resp" title="'+esc(rn)+'">'+esc(ini)+'</span>' : '';
      var name = h.clientName||'Клиент';
      return '<div class="kanban-card"'
        +' data-id="'+h.id+'"'
        +' data-kp-click="kbOpenCard(\''+kpJs(h.id)+'\')">'
        +(h.source==='lead'?'<div class="kb-tags"><span class="kb-lead">заявка</span></div>':'')
        +'<div class="kanban-card-title" title="'+esc(name)+'">'+kpHyph(esc(name))+'</div>'
        +(desc?'<div class="kanban-card-sub" title="'+esc(desc)+'">'+kpHyph(esc(desc))+'</div>':'')
        +'<div class="kanban-card-footer">'
          +(h.total?'<span class="kb-amount">'+fmtMoney(h.total)+'</span>':'')
          +'<span class="kb-meta">'+resp+'<span class="kb-date">'+dateStr+'</span></span>'
        +'</div>'
      +'</div>';
    }).join('');

    return '<div class="kanban-col" id="kbcol-'+col.id+'" data-col="'+col.id+'" data-title="'+esc(col.title)+'" style="--kb-c:'+col.color+'">'
      +'<div class="kanban-col-header">'
        +'<div class="kb-col-head">'
          +'<span class="kanban-col-title" style="color:'+col.color+'">'+esc(col.title)+'</span>'
          +'<span class="kb-col-sum'+(total?'':' is-zero')+'">'+(total?fmtMoney(total):'0 ₽')+'</span>'
        +'</div>'
        +'<span class="kanban-col-count">'+cards.length+'</span>'
      +'</div>'
      +'<div class="kb-cards-wrap" data-col="'+col.id+'">'+(cardsHTML||'<div class="kb-empty">Нет сделок</div>')+'</div>'
      +(cards.length>KB_SHOW?'<div class="kb-more">ещё '+(cards.length-KB_SHOW)+' — ищите в «Сделках»</div>':'')
    +'</div>';
  }).join('');
  _initKanbanSortable();
  _renderKanbanMobile(colCards, fmtMoney, VIS);
}

var _kbMobileStage = 'new', _kbMoveOpen = null;

function kbSetStatus(id, newColId){
  var h = (historyData||[]).find(function(x){return String(x.id)===String(id);});
  if(!h || KB_STATUS_MAP[h.status||'new'] === newColId) return;
  var prev = h.status;
  h.status = newColId;
  renderKanbanPage();
  if(sb && h.id && typeof rpcAuthParams === 'function'){
    sb.rpc('kp_update_quote_status', Object.assign(rpcAuthParams(), {p_id: h.id, p_status: newColId})).then(function(res){
      if(res.error||rpcFailed(res)){h.status = prev; renderKanbanPage(); toast('Не удалось сменить стадию. Попробуйте ещё раз.','error');}
    });
  }
}

function _renderKanbanMobile(colCards, fmtMoney, VIS){
  VIS = VIS || KB_COLS;
  var box = document.getElementById('kanban-mobile');
  if(!box) return;
  var stage = VIS.find(function(c){return c.id===_kbMobileStage;}) || VIS[0];
  var cards = colCards[stage.id];
  var sum = cards.reduce(function(s,h){return s+(h.total||0);},0);
  var tabs = VIS.map(function(c){
    return '<button class="kbm-tab'+(c.id===stage.id?' on':'')+'" style="--kb-c:'+c.color+'" data-kp-click="kbMobileStage(\''+kpJs(c.id)+'\')">'
      +esc(c.title)+' <span class="kbm-tab-n">'+colCards[c.id].length+'</span></button>';
  }).join('');
  var list = cards.length ? cards.slice(0, KB_SHOW).map(function(h){
    var desc = '';
    if(h.services&&h.services.length) desc = h.services[0].name||'';
    else if(h.equipment&&h.equipment.length) desc = h.equipment[0].name||'';
    var d = _quoteDate(h);
    var meta = [h.responsible_name||'', isNaN(d)?'':d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'})].filter(Boolean).join(' · ');
    var open = String(_kbMoveOpen)===String(h.id);
    var menu = open ? '<div class="kbm-menu">'+KB_COLS.filter(function(c){return c.id!==stage.id && !c.off;}).map(function(c){
      return '<button class="kbm-move-to" style="--kb-c:'+c.color+'" data-kp-click="event.stopPropagation();kbSetStatus(\''+kpJs(h.id)+'\',\''+kpJs(c.id)+'\')">'+esc(c.title)+'</button>';
    }).join('')+'</div>' : '';
    return '<div class="kbm-card" data-kp-click="kbOpenCard(\''+kpJs(h.id)+'\')">'
      +'<div class="kbm-row"><span class="kbm-client">'+kpHyph(esc(h.clientName||'Клиент'))+'</span>'+(h.total?'<span class="kbm-sum">'+fmtMoney(h.total)+'</span>':'')+'</div>'
      +(desc?'<div class="kbm-desc">'+esc(desc)+'</div>':'')
      +'<div class="kbm-row"><span class="kbm-meta">'+esc(meta)+'</span>'
      +(kpCanEditKP()?'<button class="kbm-move" data-kp-click="event.stopPropagation();kbToggleMove(\''+kpJs(h.id)+'\')">Стадия '+(open?'▴':'▾')+'</button>':'')+'</div>'
      +menu+'</div>';
  }).join('') + (cards.length>KB_SHOW?'<div class="kb-more">ещё '+(cards.length-KB_SHOW)+' — ищите в «Сделках»</div>':'') : '<div class="kbm-empty">В этой стадии сделок нет</div>';
  box.innerHTML = '<div class="kbm-tabs">'+tabs+'</div>'
    +'<div class="kbm-head"><span>'+esc(stage.title)+' · '+cards.length+'</span><span>'+(sum?fmtMoney(sum):'')+'</span></div>'
    +'<div class="kbm-list">'+list+'</div>';
  var active = box.querySelector('.kbm-tab.on');
  if(active && active.scrollIntoView) active.scrollIntoView({block:'nearest', inline:'center'});
}

function kbMobileStage(id){ _kbMobileStage = id; _kbMoveOpen = null; renderKanbanPage(); }
function kbToggleMove(id){ _kbMoveOpen = String(_kbMoveOpen)===String(id) ? null : id; renderKanbanPage(); }

function kbOpenCard(id){
  var h = (historyData||[]).find(function(x){return String(x.id)===String(id);});
  if(!h) return;
  if(!kpCanEditKP()){if(typeof openHistoryPreview==='function')openHistoryPreview(h.id);return;}
  loadFromHistory(h.id);
}

function kbAddCard(colStatus){
  showPage('new', null);
  // Pre-set status for when it gets saved — stored temporarily
  window._kbNewCardStatus = colStatus;
}

// Перетаскивание карточек между колонками (компьютер и планшет; на телефоне — кнопка «Стадия»).
// Вся колонка — зона приёма: отпустили где угодно в колонке — карточка встаёт наверх этой колонки.
// Мышь — сразу после сдвига на 5px; палец — после удержания 0,3 с (иначе это прокрутка страницы).
function _initKanbanSortable(){
  var board=document.getElementById('kanban-board');
  if(!board || board._kbDnd) return;
  board._kbDnd=true;
  var st=null;   // {id, card, fromCol, x0, y0, dx0, dy0, clone, over, started, touch, timer}

  function colAt(x,y){
    var el=document.elementFromPoint(x,y);
    var col=el&&el.closest?el.closest('.kanban-col'):null;
    return col&&board.contains(col)?col:null;
  }
  function setOver(col){
    if(st.over===col) return;
    if(st.over) st.over.classList.remove('kb-over');
    st.over=col;
    if(col) col.classList.add('kb-over');
    st.clone.setAttribute('data-to', col ? (col===st.fromCol ? 'Здесь же — '+col.getAttribute('data-title') : '→ '+col.getAttribute('data-title')) : 'Отпустите — вернётся на место');
  }
  function begin(){
    var r=st.card.getBoundingClientRect();
    var c=st.card.cloneNode(true);
    c.classList.add('kb-lift');
    c.removeAttribute('data-kp-click');
    c.style.width=r.width+'px'; c.style.height=r.height+'px';
    c.style.left=r.left+'px'; c.style.top=r.top+'px';
    document.body.appendChild(c);
    st.clone=c; st.dx0=st.x0-r.left; st.dy0=st.y0-r.top; st.started=true;
    st.card.classList.add('kb-src');
    board.classList.add('kb-is-dragging');
    document.body.classList.add('kb-noselect');
    setOver(st.fromCol);
  }
  function move(x,y){
    st.x=x; st.y=y;
    st.clone.style.transform='translate3d('+(x-st.x0)+'px,'+(y-st.y0)+'px,0)';
    setOver(colAt(x,y));
    // край окна — прокручиваем страницу
    var H=window.innerHeight, edge=70, v=0;
    if(y<edge) v=-Math.ceil((edge-y)/5); else if(y>H-edge) v=Math.ceil((y-(H-edge))/5);
    st.vs=v;
    if(v && !st.raf) st.raf=requestAnimationFrame(autoScroll);
  }
  function autoScroll(){
    if(!st||!st.started||!st.vs){ if(st) st.raf=0; return; }
    window.scrollBy(0,st.vs);
    setOver(colAt(st.x,st.y));
    st.raf=requestAnimationFrame(autoScroll);
  }
  function flyTo(c,r,done){
    c.classList.add('kb-fly');
    c.style.transform='translate3d('+(r.left-parseFloat(c.style.left))+'px,'+(r.top-parseFloat(c.style.top))+'px,0)';
    var fin=false; function end(){ if(fin) return; fin=true; done(); }
    c.addEventListener('transitionend',end,{once:true});
    setTimeout(end,320);
  }
  function eatClick(e){ e.stopPropagation(); e.preventDefault(); }
  function finish(cancel){
    var s=st; st=null;
    if(!s) return;
    clearTimeout(s.timer);
    if(!s.started) return;
    cancelAnimationFrame(s.raf||0);
    board.classList.remove('kb-is-dragging');
    document.body.classList.remove('kb-noselect');
    if(s.over) s.over.classList.remove('kb-over');
    // щелчок сразу после перетаскивания не открывает сделку
    window.addEventListener('click',eatClick,true);
    setTimeout(function(){ window.removeEventListener('click',eatClick,true); },60);
    var to=cancel?null:s.over, toId=to&&to.getAttribute('data-col');
    if(to && toId!==s.fromCol.getAttribute('data-col')){
      var wrap=to.querySelector('.kb-cards-wrap');
      var first=wrap&&wrap.querySelector('.kanban-card');
      flyTo(s.clone,(first||wrap||to).getBoundingClientRect(),function(){
        s.clone.remove();
        window._kbTop=window._kbTop||{}; window._kbTop[s.id]=Date.now();
        kbSetStatus(s.id,toId);
        var el=document.querySelector('#kbcol-'+toId+' .kanban-card[data-id="'+s.id+'"]');
        if(el){el.classList.add('kb-landed');setTimeout(function(){el.classList.remove('kb-landed');},500);}
        else renderKanbanPage();   // смена стадии не прошла (например, «Отказ» без причины)
      });
    } else {
      flyTo(s.clone,s.card.getBoundingClientRect(),function(){
        s.clone.remove();
        s.card.classList.remove('kb-src');
      });
    }
  }

  board.addEventListener('pointerdown',function(e){
    if(st || !kpCanEditKP()) return;
    if(e.pointerType==='mouse' && e.button!==0) return;
    var card=e.target.closest('.kanban-card');
    if(!card || !board.contains(card)) return;
    var fromCol=card.closest('.kanban-col');
    st={id:card.getAttribute('data-id'),card:card,fromCol:fromCol,x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,started:false,touch:e.pointerType!=='mouse'};
    if(st.touch){
      // палец: держим 0,3 с — берём карточку; повели раньше — это прокрутка
      st.timer=setTimeout(function(){ if(st&&!st.started){ begin(); if(navigator.vibrate) navigator.vibrate(15); } },300);
    }
  });
  document.addEventListener('pointermove',function(e){
    if(!st) return;
    if(!st.started){
      var d=Math.abs(e.clientX-st.x0)+Math.abs(e.clientY-st.y0);
      if(st.touch){ if(d>8){ clearTimeout(st.timer); st=null; } return; }
      if(d<5) return;
      begin();
    }
    move(e.clientX,e.clientY);
  });
  // палец: пока карточка в руке — страница не прокручивается
  document.addEventListener('touchmove',function(e){ if(st&&st.started) e.preventDefault(); },{passive:false});
  document.addEventListener('pointerup',function(){ if(st) finish(false); });
  document.addEventListener('pointercancel',function(){ if(st) finish(true); });
  document.addEventListener('keydown',function(e){ if(st&&st.started&&e.key==='Escape') finish(true); });
  board.addEventListener('dragstart',function(e){ if(e.target.closest&&e.target.closest('.kanban-card')) e.preventDefault(); });
}

/* ── ФАЙЛЫ ───────────────────────────────────────────────────── */
var _files = [];

var _fileTypeIcons = {
  pdf: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>',
  doc: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>',
  xls: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/></svg>',
  img: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0891B2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>'
};

function renderFilesPage(){
  var grid = document.getElementById('files-grid');
  if(!grid || grid.dataset.rendered) return;
  grid.dataset.rendered = '1';
  grid.innerHTML = _files.map(function(f){
    return '<div class="file-card">'
      + '<div class="file-icon '+f.type+'">'+(_fileTypeIcons[f.type]||'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>')+'</div>'
      + '<div class="file-name">'+f.name+'</div>'
      + '<div class="file-meta">'+f.size+' · '+f.date+'</div>'
    + '</div>';
  }).join('');
}

function triggerFileUpload(){
  var input = document.getElementById('fileUploadInput');
  if(input) input.click();
}

function handleFileUpload(files){
  if(!files || !files.length) return;
  var grid = document.getElementById('files-grid');
  if(grid) delete grid.dataset.rendered;
  Array.prototype.forEach.call(files, function(f){
    var ext = f.name.split('.').pop().toLowerCase();
    var type = ext==='pdf'?'pdf': ext==='docx'||ext==='doc'?'doc': ext==='xlsx'||ext==='xls'?'xls': 'img';
    var size = f.size > 1048576 ? (f.size/1048576).toFixed(1)+' MB' : Math.round(f.size/1024)+' KB';
    var d = new Date();
    var date = d.getDate()+'.'+(d.getMonth()+1<10?'0':'')+(d.getMonth()+1)+'.'+d.getFullYear();
    _files.unshift({name:f.name,size:size,type:type,date:date});
  });
  renderFilesPage();
  if(typeof toast !== 'undefined') toast('Файл загружен', 'success');
}

/* ── ЗВОНКИ ──────────────────────────────────────────────────── */
var _calls = [
  {id:1,type:'in',name:'Иванов А.В.',phone:'+7 999 123-45-67',time:'10:34',date:'Сегодня',duration:'3:21'},
  {id:2,type:'out',name:'ООО Климат',phone:'+7 495 000-11-22',time:'09:15',date:'Сегодня',duration:'1:04'},
  {id:3,type:'sms',name:'Петров И.С.',phone:'+7 912 555-66-77',time:'Вчера',date:'Вчера',duration:'SMS'},
  {id:4,type:'missed',name:'Неизвестный',phone:'+7 926 888-00-11',time:'08:50',date:'Вчера',duration:'—'},
  {id:5,type:'in',name:'Смирнова Е.В.',phone:'+7 903 444-22-33',time:'16:40',date:'03.11',duration:'5:12'},
  {id:6,type:'out',name:'ТЦ Марс',phone:'+7 495 777-88-99',time:'11:00',date:'02.11',duration:'2:34'}
];

var _callFilter = 'all';
var _callIcons = {
  in:     '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.65 3.35 2 2 0 0 1 3.62 1h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  out:    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.65 3.35 2 2 0 0 1 3.62 1h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  sms:    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0891B2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  missed: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.65 3.35 2 2 0 0 1 3.62 1h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
};

function renderCallsPage(){
  renderCallsList();
}

function renderCallsList(){
  var list = document.getElementById('calls-list');
  if(!list) return;
  var filtered = _calls.filter(function(c){
    if(_callFilter === 'all') return true;
    return c.type === _callFilter;
  });
  if(!filtered.length){
    list.innerHTML = '<div style="padding:24px;text-align:center;color:var(--text3);font-size:13px">Нет записей</div>';
    return;
  }
  list.innerHTML = filtered.map(function(c){
    return '<div class="call-item">'
      + '<div class="call-icon '+c.type+'">'+_callIcons[c.type]+'</div>'
      + '<div class="call-body">'
        + '<div class="call-name">'+c.name+'</div>'
        + '<div class="call-phone">'+c.phone+'</div>'
      + '</div>'
      + '<div>'
        + '<div class="call-time">'+c.time+', '+c.date+'</div>'
        + '<div class="call-duration">'+c.duration+'</div>'
      + '</div>'
    + '</div>';
  }).join('');
}

function filterCalls(f, btn){
  _callFilter = f;
  document.querySelectorAll('.calls-filter .task-filter-btn').forEach(function(b){ b.classList.remove('active'); });
  if(btn) btn.classList.add('active');
  renderCallsList();
}

function openAddCallModal(){
  appPrompt('Имя / компания:',function(name){
    if(!name || !name.trim()) return;
    appPrompt('Телефон:',function(phone){
      var d = new Date();
      var time = d.getHours()+':'+('0'+d.getMinutes()).slice(-2);
      _calls.unshift({id:Date.now(),type:'out',name:name.trim(),phone:(phone||'—').trim(),time:time,date:'Сегодня',duration:'—'});
      renderCallsList();
    });
  });
}

