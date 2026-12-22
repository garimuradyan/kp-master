// ================================================================
// Каталог: работы, оборудование, материалы. Импорт / экспорт / шаблоны.
// Здесь же — импорт и экспорт склада.
// ================================================================
(function(){
  'use strict';

  var CAT_TABS={
    works:{title:'Работы',file:'Работы',cols:[
      {k:'name',label:'Название',type:'text',req:true,cls:'cat-col-name',ex:['Монтаж сплит-системы до 3,5 кВт','Прокладка трассы сверх 3 м']},
      {k:'unit',label:'Ед. изм.',type:'unit',cls:'cat-col-unit',ex:['шт.','п.м.']},
      {k:'price',label:'Цена клиенту',type:'money',cls:'cat-col-money',ex:[15000,1500]},
      {k:'masterRate',label:'Ставка мастера',type:'money',cls:'cat-col-money',ex:[5000,500]}
    ]},
    equipment:{title:'Оборудование',file:'Оборудование',cols:[
      {k:'group',label:'Группа',type:'group',cls:'cat-col-group',ex:['Инверторные сплит-системы','Мульти-сплит системы']},
      {k:'brand',label:'Бренд',type:'text',cls:'cat-col-brand',ex:['Haier','Hisense']},
      {k:'name',label:'Модель / наименование',type:'text',req:true,cls:'cat-col-name',ex:['AS25S2SF3FA-W / 1U25S2SM3FA','2 x AMS-09UW4RMRKB00 / AMW2-14U4RGC']},
      {k:'unit',label:'Ед. изм.',type:'unit',cls:'cat-col-unit',ex:['шт.','компл.']},
      {k:'cost',label:'Закупка',type:'money',cls:'cat-col-money',ex:[38500,66128]},
      {k:'price',label:'Цена продажи',type:'money',cls:'cat-col-money',ex:[52900,89900]}
    ]},
    materials:{title:'Материалы',file:'Материалы',cols:[
      {k:'name',label:'Название',type:'text',req:true,cls:'cat-col-name',ex:['Медная трасса 1/4–3/8 с утеплителем','Кронштейн наружного блока']},
      {k:'unit',label:'Ед. изм.',type:'unit',cls:'cat-col-unit',ex:['п.м.','компл.']},
      {k:'cost',label:'Закупка',type:'money',cls:'cat-col-money',ex:[650,1700]},
      {k:'price',label:'Цена продажи',type:'money',cls:'cat-col-money',ex:[1200,2500]}
    ]}
  };
  var CAT_UNITS=['шт.','компл.','м','п.м.','кг','л','км','м²','ч'];

  var cat={works:[],equipment:[],materials:[]};
  var catTab='works', catLoaded=false, catLoading=null, saveTimer=null, saving=false, saveAgain=false;

  function canEdit(){
    if(document.body.classList.contains('kp-ro-kp'))return false;
    return typeof kpCanEditKP==='function'?kpCanEditKP():false;
  }
  // кладовщик не видит ставки мастеров
  function curRole(){return document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');}
  function visCols(cfg){return curRole()==='warehouse'?cfg.cols.filter(function(c){return c.k!=='masterRate';}):cfg.cols;}
  function allowed(){return typeof kpPageAllowed==='function'&&kpPageAllowed('catalog');}
  function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
  function escH(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function normUnit(u){
    u=String(u==null?'':u).trim().toLowerCase();
    if(!u)return 'шт.';
    var map={'шт':'шт.','штук':'шт.','штука':'шт.','pcs':'шт.','компл':'компл.','комплект':'компл.','к-т':'компл.','кмп':'компл.',
      'пм':'п.м.','п.м':'п.м.','п. м.':'п.м.','м.п.':'п.м.','м/п':'п.м.','мп':'п.м.','метр погонный':'п.м.',
      'метр':'м','метров':'м','м.':'м','кг.':'кг','килограмм':'кг','литр':'л','л.':'л','м2':'м²','кв.м':'м²','кв. м':'м²','час':'ч','ч.':'ч'};
    if(map[u])u=map[u];
    return CAT_UNITS.indexOf(u)>=0?u:'шт.';
  }
  function parseNum(v){
    if(v==null||v==='')return {ok:true,v:0};
    if(typeof v==='number')return isFinite(v)?{ok:v>=0,v:Math.round(v*100)/100}:{ok:false};
    var t=String(v).replace(/[\s ₽руб.р]/gi,'').replace(',','.');
    if(t==='')return {ok:true,v:0};
    var n=Number(t);
    return isFinite(n)&&n>=0?{ok:true,v:Math.round(n*100)/100}:{ok:false};
  }
  function normItem(tab,it){
    it=it||{};
    var o={id:it.id||uid(),name:String(it.name||'').trim(),unit:normUnit(it.unit),price:parseNum(it.price).v||0};
    if(tab==='works')o.masterRate=parseNum(it.masterRate).v||0;
    if(tab==='equipment'){o.group=String(it.group||'').trim();o.brand=String(it.brand||'').trim();o.cost=parseNum(it.cost).v||0;}
    if(tab==='materials')o.cost=parseNum(it.cost).v||0;
    return o;
  }
  // полное название оборудования для КП: «Бренд Модель»
  function eqTitle(e){
    var n=String(e.name||'').trim(),b=String(e.brand||'').trim();
    if(b&&n.toLowerCase().indexOf(b.toLowerCase())!==0)return b+' '+n;
    return n;
  }

  // Каталог → списки для конструктора КП
  function applyToKP(){
    if(typeof window.priceItems==='undefined')return;
    window.priceItems=cat.works.filter(function(w){return w.name;}).map(function(w){return{name:w.name,price:w.price,unit:w.unit};});
    window.equipmentItems=cat.equipment.filter(function(e){return e.name;}).map(function(e){return{name:eqTitle(e),price:e.price,unit:e.unit};});
    try{priceItems=window.priceItems;equipmentItems=window.equipmentItems;}catch(e){}
  }

  async function loadCatalogFromServer(force){
    if(!allowed()||typeof sb==='undefined'||!sb||!currentKeyId)return;
    if(catLoaded&&!force)return;
    if(catLoading)return catLoading;
    catLoading=(async function(){
      var res=await sb.rpc('kp_load_catalog',rpcAuthParams());
      catLoading=null;
      if(res.error||rpcFailed(res)){setStatus(rpcMsg(res,'Не удалось загрузить каталог'),true);return;}
      var d=res.data||{};
      ['works','equipment','materials'].forEach(function(t){
        cat[t]=(Array.isArray(d[t])?d[t]:[]).map(function(it){return normItem(t,it);});
      });
      catLoaded=true;
      applyToKP();
      updateCounts();
      if(isCatalogOpen())renderCatalog();
    })();
    return catLoading;
  }

  function isCatalogOpen(){var p=document.getElementById('page-catalog');return !!(p&&p.classList.contains('active'));}

  function setStatus(msg,err){
    var el=document.getElementById('catStatus');if(!el)return;
    el.textContent=msg||'';el.classList.toggle('err',!!err);
  }
  function updateCounts(){
    Object.keys(CAT_TABS).forEach(function(t){var el=document.getElementById('catCount-'+t);if(el)el.textContent=cat[t].length;});
  }

  function cellHtml(col,item,i,ro){
    var v=item[col.k];
    // связано с 1С: название и единица меняются в 1С
    var c1=(col.k==='name'||col.k==='unit'||col.k==='brand')&&typeof window.kpC1Locked==='function'&&window.kpC1Locked(item.id);
    var dis=ro||c1?' disabled'+(c1?' title="Связано с 1С — меняется в 1С"':''):'';
    var on=' data-i="'+i+'" data-k="'+col.k+'" data-kp-input="catCellInput(this)"';
    if(col.type==='unit'){
      var u=normUnit(v);
      return '<select'+dis+' data-i="'+i+'" data-k="unit" data-kp-change="catCellInput(this)" aria-label="'+col.label+'">'+CAT_UNITS.map(function(x){return '<option'+(x===u?' selected':'')+'>'+x+'</option>';}).join('')+'</select>';
    }
    if(col.type==='money'){
      return '<input class="num" inputmode="decimal" maxlength="12" value="'+(v?escH(v):'')+'" placeholder="0"'+dis+on+' aria-label="'+col.label+'">';
    }
    var extra=col.type==='group'?' list="catGroupList"':'';
    return '<input type="text" maxlength="160" value="'+escH(v)+'"'+extra+dis+on+' aria-label="'+col.label+'"'+(col.req?' placeholder="Обязательно"':'')+'>'+(c1&&col.k==='name'?'<span class="c1-tag" title="Связано с 1С">1С</span>':'');
  }

  function renderCatalog(){
    var head=document.getElementById('catHead'),body=document.getElementById('catBody');
    if(!head||!body)return;
    var cfg=CAT_TABS[catTab],ro=!canEdit();
    document.querySelectorAll('#catTabs .wh-tab').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-tab')===catTab);});
    head.innerHTML='<tr>'+visCols(cfg).map(function(c){return '<th class="'+c.cls+(c.type==='money'?' ta-r':'')+'">'+c.label+'</th>';}).join('')+(ro?'':'<th class="cat-col-del"></th>')+'</tr>';
    var q=String((document.getElementById('catSearch')||{}).value||'').trim().toLowerCase();
    var list=cat[catTab];
    var rows=[];
    list.forEach(function(it,i){
      if(q){
        var hay=[it.name,it.brand,it.group].join(' ').toLowerCase();
        if(hay.indexOf(q)<0)return;
      }
      rows.push('<tr class="wh-row">'+visCols(cfg).map(function(c){return '<td>'+cellHtml(c,it,i,ro)+'</td>';}).join('')+
        (ro?'':'<td><button class="cat-del" data-kp-click="catDelete('+i+')" title="Удалить" aria-label="Удалить строку">✕</button></td>')+'</tr>');
    });
    var colspan=visCols(cfg).length+(ro?0:1);
    if(!rows.length){
      var empty=list.length?'Ничего не найдено':(ro?'Список пока пуст':'Список пуст. Нажмите «+ Добавить» или загрузите файл через «Импорт» — шаблон можно скачать кнопкой «Шаблон».');
      rows.push('<tr><td class="cat-empty" colspan="'+colspan+'">'+empty+'</td></tr>');
    }
    body.innerHTML=rows.join('');
    updateCounts();
  }

  function catSetTab(t){if(!CAT_TABS[t])return;catTab=t;var s=document.getElementById('catSearch');if(s)s.value='';renderCatalog();}

  function catCellInput(el){
    if(!canEdit())return;
    var i=+el.getAttribute('data-i'),k=el.getAttribute('data-k'),it=cat[catTab][i];if(!it)return;
    var col=CAT_TABS[catTab].cols.filter(function(c){return c.k===k;})[0];
    if(col&&col.type==='money'){
      var p=parseNum(el.value);
      el.style.borderColor=p.ok?'':'var(--danger)';
      if(!p.ok)return;
      it[k]=p.v;
    }else if(k==='unit'){it.unit=normUnit(el.value);}
    else{it[k]=el.value;}
    scheduleSave();
  }

  function catAdd(){
    if(!canEdit())return;
    var s=document.getElementById('catSearch');if(s)s.value='';
    cat[catTab].unshift(normItem(catTab,{}));
    renderCatalog();
    var first=document.querySelector('#catBody tr:first-child input[data-k="'+(catTab==='equipment'?'group':'name')+'"]');
    if(first)first.focus();
  }
  function catDelete(i){
    if(!canEdit())return;
    var it=cat[catTab][i];if(!it)return;
    cat[catTab].splice(i,1);
    renderCatalog();scheduleSave();
    toast('Строка удалена'+(it.name?': '+it.name:''),'success');
  }

  function scheduleSave(){
    setStatus('Изменения сохраняются…');
    clearTimeout(saveTimer);
    saveTimer=setTimeout(saveCatalog,900);
  }
  async function saveCatalog(){
    if(!canEdit())return;
    if(saving){saveAgain=true;return;}
    saving=true;
    var payload={};
    ['works','equipment','materials'].forEach(function(t){
      payload[t]=cat[t].map(function(it){
        var o=normItem(t,it);o.name=String(it.name||'').trim();
        if(t==='equipment')o.title=eqTitle(o);
        return o;
      });
    });
    var res=await sb.rpc('kp_save_catalog',Object.assign(rpcAuthParams(),{p_works:payload.works,p_equipment:payload.equipment,p_materials:payload.materials}));
    saving=false;var good=!(res.error||rpcFailed(res));
    if(!good){setStatus(rpcMsg(res,'Не удалось сохранить каталог'),true);toast(rpcMsg(res,'Не удалось сохранить каталог'),'error');}
    else{
      applyToKP();
      var empty=cat[catTab].filter(function(x){return !String(x.name||'').trim();}).length;
      setStatus(empty?'Сохранено. Строк без названия: '+empty+' — в КП они не попадут.':'Сохранено');
    }
    if(saveAgain){saveAgain=false;return saveCatalog();}
    return good;
  }

  // ── Excel: загрузка библиотеки, чтение, запись ─────────────────
  var xlsxPromise=null;
  function loadXlsx(){
    if(window.XLSX)return Promise.resolve(window.XLSX);
    if(xlsxPromise)return xlsxPromise;
    xlsxPromise=new Promise(function(resolve,reject){
      var s=document.createElement('script');
      s.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
      s.integrity='sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT';s.crossOrigin='anonymous';
      s.onload=function(){window.XLSX?resolve(window.XLSX):reject(new Error('xlsx'));};
      s.onerror=function(){xlsxPromise=null;reject(new Error('xlsx'));};
      document.head.appendChild(s);
    });
    return xlsxPromise;
  }
  function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}

  async function writeXlsx(fileName,sheetName,rows,widths,note){
    try{
      var X=await loadXlsx();
      var ws=X.utils.aoa_to_sheet(rows);
      ws['!cols']=(widths||[]).map(function(w){return{wch:w};});
      var wb=X.utils.book_new();
      X.utils.book_append_sheet(wb,ws,sheetName);
      if(note){var ns=X.utils.aoa_to_sheet(note.map(function(l){return[l];}));ns['!cols']=[{wch:110}];X.utils.book_append_sheet(wb,ns,'Как заполнять');}
      X.writeFile(wb,fileName);
      return true;
    }catch(e){toast('Не удалось подготовить файл. Проверьте интернет и попробуйте ещё раз.','error');return false;}
  }
  // книга из нескольких листов: sheets = [{name, rows, widths}]
  async function writeBook(fileName,sheets){
    try{
      var X=await loadXlsx(),wb=X.utils.book_new();
      (sheets||[]).forEach(function(s){var ws=X.utils.aoa_to_sheet(s.rows||[[]]);ws['!cols']=(s.widths||[]).map(function(w){return{wch:w};});
        X.utils.book_append_sheet(wb,ws,String(s.name||'Лист').replace(/[\\\/?*\[\]:]/g,' ').slice(0,31));});
      X.writeFile(wb,fileName);
      return true;
    }catch(e){toast('Не удалось подготовить файл. Проверьте интернет и попробуйте ещё раз.','error');return false;}
  }
  async function readSheet(file){
    var X=await loadXlsx();
    var buf=await file.arrayBuffer();
    var wb=X.read(buf,{type:'array',codepage:65001});
    var ws=wb.Sheets[wb.SheetNames[0]];
    return X.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
  }
  function normHeader(h){return String(h||'').toLowerCase().replace(/\*/g,'').replace(/ё/g,'е').replace(/[\s.,()\/-]+/g,' ').trim();}
  // найти строку заголовков и сопоставить колонки
  function mapHeader(rows,cols){
    for(var r=0;r<Math.min(rows.length,10);r++){
      var row=rows[r]||[],map={},hit=0;
      row.forEach(function(cell,ci){
        var h=normHeader(cell);if(!h)return;
        cols.forEach(function(c){
          if(map[c.k]!=null)return;
          var names=[c.label].concat(c.aliases||[]).map(normHeader);
          if(names.some(function(n){return h===n||(n.length>3&&h.indexOf(n)===0);})){map[c.k]=ci;hit++;}
        });
      });
      var req=cols.filter(function(c){return c.req;});
      if(hit&&req.every(function(c){return map[c.k]!=null;}))return {row:r,map:map};
    }
    return null;
  }
  var ALIASES={name:['наименование','название','модель','товар','услуга','работа'],unit:['ед','единица','ед изм','единица измерения'],
    price:['цена','стоимость','цена продажи','цена клиенту','продажа'],cost:['закупка','закупочная цена','себестоимость','закуп'],
    masterRate:['ставка','ставка мастера','зп мастера','оплата мастеру'],group:['группа','категория','тип'],brand:['бренд','производитель','марка']};
  function colsWithAliases(cols){return cols.map(function(c){return Object.assign({},c,{aliases:ALIASES[c.k]||[]});});}

  // ── Каталог: шаблон / экспорт / импорт ──────────────────────────
  function catHeaderRow(cfg){return visCols(cfg).map(function(c){return c.label+(c.req?' *':'');});}
  function catWidths(cfg){return visCols(cfg).map(function(c){return c.k==='name'?46:(c.k==='group'?28:(c.type==='money'?16:12));});}
  function catNote(cfg){
    return ['Как заполнять шаблон «'+cfg.title+'»',
      '',
      '1. Не меняйте названия колонок в первой строке. Колонки, отмеченные *, обязательны.',
      '2. Одна строка — одна позиция. Примеры во второй и третьей строке замените своими данными или удалите.',
      '3. Цены пишите числом, без «₽» и пробелов можно и с ними: 15000, 15 000, 1500,50.',
      '4. Единицы измерения: '+CAT_UNITS.join(', ')+'. Если оставить пустым — будет «шт.».',
      '5. При загрузке позиции с тем же названием обновятся, новые — добавятся. Ничего не удаляется.',
      '6. Можно сохранять как .xlsx или .csv.'];
  }
  function catDownloadTemplate(){
    var cfg=CAT_TABS[catTab];
    var rows=[catHeaderRow(cfg)];
    [0,1].forEach(function(n){rows.push(visCols(cfg).map(function(c){return c.ex[n];}));});
    writeXlsx('Шаблон_Каталог_'+cfg.file+'.xlsx',cfg.title,rows,catWidths(cfg),catNote(cfg));
  }
  function catExport(){
    var cfg=CAT_TABS[catTab];
    var rows=[catHeaderRow(cfg)].concat(cat[catTab].map(function(it){return visCols(cfg).map(function(c){return it[c.k]==null?'':it[c.k];});}));
    writeXlsx('Каталог_'+cfg.file+'_'+today()+'.xlsx',cfg.title,rows,catWidths(cfg));
  }
  function catImportClick(){if(!canEdit())return;var inp=document.getElementById('catImportInput');if(inp){inp.value='';inp.click();}}

  async function catImportFile(ev){
    var file=ev&&ev.target&&ev.target.files&&ev.target.files[0];if(!file||!canEdit())return;
    var cfg=CAT_TABS[catTab],cols=colsWithAliases(visCols(cfg));
    setStatus('Читаю файл…');
    var rows;
    try{rows=await readSheet(file);}catch(e){setStatus('Не удалось прочитать файл. Сохраните его как .xlsx или .csv по шаблону.',true);return;}
    var hm=mapHeader(rows,cols);
    if(!hm){setStatus('Не нашёл колонку «'+cols.filter(function(c){return c.req;})[0].label+'». Скачайте шаблон и заполните его.',true);return;}
    var added=0,updated=0,bad=[];
    var keyOf=function(it){return (catTab==='equipment'?eqTitle(it):it.name).toLowerCase().replace(/\s+/g,' ').trim();};
    var index={};cat[catTab].forEach(function(it,i){index[keyOf(it)]=i;});
    for(var r=hm.row+1;r<rows.length;r++){
      var row=rows[r]||[];
      if(row.every(function(c){return String(c).trim()==='';}))continue;
      var obj={},err='';
      cols.forEach(function(c){
        var ci=hm.map[c.k];var raw=ci==null?'':row[ci];
        if(c.type==='money'){var p=parseNum(raw);if(!p.ok)err=err||('«'+c.label+'»: не число');obj[c.k]=p.ok?p.v:0;}
        else obj[c.k]=String(raw==null?'':raw).trim();
      });
      if(!obj.name)err=err||'нет названия';
      if(err){bad.push((r+1)+' ('+err+')');continue;}
      var item=normItem(catTab,obj),k=keyOf(item);
      if(index[k]!=null){
        var cur=cat[catTab][index[k]];
        cols.forEach(function(c){if(hm.map[c.k]!=null)cur[c.k]=item[c.k];});
        updated++;
      }else{cat[catTab].push(item);index[k]=cat[catTab].length-1;added++;}
    }
    renderCatalog();
    if(added||updated)await saveCatalog();
    var msg='Импорт: добавлено '+added+', обновлено '+updated+(bad.length?'. Пропущено строк: '+bad.length+' — '+bad.slice(0,6).join('; ')+(bad.length>6?'…':''):'');
    setStatus(msg,bad.length>0&&!(added||updated));
    toast('Добавлено '+added+', обновлено '+updated+(bad.length?', пропущено '+bad.length:''),bad.length&&!(added||updated)?'error':'success');
  }

  // ── Склад: шаблон / экспорт / импорт ────────────────────────────
  var WH_CATS=['Кондиционеры','Расходники','Инструменты'];
  var WH_COLS=[
    {k:'n',label:'Наименование',type:'text',req:true,aliases:['название','товар','модель']},
    {k:'cat',label:'Категория',type:'text',aliases:['группа','тип']},
    {k:'q',label:'Количество',type:'money',aliases:['кол-во','кол во','остаток','шт']},
    {k:'price',label:'Цена за единицу',type:'money',aliases:['цена','закупка','закупочная цена','стоимость']}
  ];
  function whNormCat(c){
    c=String(c||'').trim().toLowerCase();
    var hit=WH_CATS.filter(function(x){return x.toLowerCase()===c;})[0];
    if(hit)return hit;
    if(/инструм/.test(c))return 'Инструменты';
    if(/расход|материал|аксесс|комплект/.test(c))return 'Расходники';
    return 'Кондиционеры';
  }
  function whRows(){return window._whItems||(typeof _whItems!=='undefined'?_whItems:null);}
  function whDownloadTemplate(){
    var rows=[WH_COLS.map(function(c){return c.label+(c.req?' *':'');}),
      ['Haier AS25S2SF3FA-W / 1U25S2SM3FA','Кондиционеры',4,38500],
      ['Виброопоры Kernick AVS40','Расходники',20,550]];
    writeXlsx('Шаблон_Склад.xlsx','Склад',rows,[46,16,12,16],
      ['Как заполнять шаблон склада','','1. Не меняйте названия колонок в первой строке. «Наименование» обязательно.',
       '2. Категория: '+WH_CATS.join(', ')+'. Если пусто — «Кондиционеры».',
       '3. Количество и цену пишите числом.',
       '4. Позиция с тем же наименованием обновится (количество заменится на указанное в файле), новая — добавится.']);
  }
  function whExport(){
    var items=whRows()||[];
    var rows=[WH_COLS.map(function(c){return c.label;})].concat(items.map(function(w){return[w.n,w.cat,w.q,w.price];}));
    writeXlsx('Склад_'+today()+'.xlsx','Склад',rows,[46,16,12,16]);
  }
  function whImportClick(){
    if(typeof kpCanEditWarehouse==='function'&&!kpCanEditWarehouse())return;
    var inp=document.getElementById('whImportInput');if(inp){inp.value='';inp.click();}
  }
  async function whImportFile(ev){
    var file=ev&&ev.target&&ev.target.files&&ev.target.files[0];if(!file)return;
    if(typeof kpCanEditWarehouse==='function'&&!kpCanEditWarehouse())return;
    var rows;
    try{rows=await readSheet(file);}catch(e){toast('Не удалось прочитать файл. Сохраните его как .xlsx или .csv по шаблону.','error');return;}
    var hm=mapHeader(rows,WH_COLS);
    if(!hm){toast('Не нашёл колонку «Наименование». Скачайте шаблон и заполните его.','error');return;}
    var items=whRows();if(!items){toast('Склад ещё загружается, попробуйте через пару секунд','error');return;}
    var added=0,updated=0,bad=0;
    for(var r=hm.row+1;r<rows.length;r++){
      var row=rows[r]||[];
      if(row.every(function(c){return String(c).trim()==='';}))continue;
      var name=String(row[hm.map.n]==null?'':row[hm.map.n]).trim();
      var q=parseNum(hm.map.q!=null?row[hm.map.q]:0),pr=parseNum(hm.map.price!=null?row[hm.map.price]:0);
      if(!name||!q.ok||!pr.ok){bad++;continue;}
      var qty=Math.round(q.v);
      var cur=items.filter(function(w){return String(w.n||'').toLowerCase()===name.toLowerCase();})[0];
      if(cur){
        cur.q=qty;if(hm.map.price!=null)cur.price=pr.v;if(hm.map.cat!=null)cur.cat=whNormCat(row[hm.map.cat]);
        cur.max=Math.max(cur.max||0,qty);cur.mv='Импорт';updated++;
      }else{
        items.push({id:Date.now()+r,n:name,cat:whNormCat(hm.map.cat!=null?row[hm.map.cat]:''),q:qty,max:Math.max(qty*2,1),price:pr.v,mv:'Импорт',st:'ok'});
        added++;
      }
    }
    items.forEach(function(w){w.st=w.q===0?'out':w.q<=Math.ceil((w.max||0)*0.2)?'low':'ok';});
    if(typeof renderWarehousePage==='function')renderWarehousePage();
    if((added||updated)&&typeof saveWarehouseToServer==='function')await saveWarehouseToServer();
    toast('Склад: добавлено '+added+', обновлено '+updated+(bad?', пропущено строк '+bad:''),(added||updated)?'success':'error');
  }

  // экспорт в глобальную область (вызовы из разметки и app.js)
  Object.assign(window,{
    loadCatalogFromServer:loadCatalogFromServer,renderCatalog:renderCatalog,catSetTab:catSetTab,catCellInput:catCellInput,
    catAdd:catAdd,catDelete:catDelete,catDownloadTemplate:catDownloadTemplate,catExport:catExport,
    catImportClick:catImportClick,catImportFile:catImportFile,
    whDownloadTemplate:whDownloadTemplate,whExport:whExport,whImportClick:whImportClick,whImportFile:whImportFile,
    kpXlsx:{lib:loadXlsx,writeXlsx:writeXlsx,writeBook:writeBook,readSheet:readSheet,mapHeader:mapHeader,parseNum:parseNum},
    // колонки раздела каталога и ключ «та же позиция» — для переноса данных (import.js)
    kpCatalogCols:function(t){return colsWithAliases(visCols(CAT_TABS[t]));},
    kpCatalogKey:function(t,it){return (t==='equipment'?eqTitle(it):String(it.name||'')).toLowerCase().replace(/\s+/g,' ').trim();},
    kpCatalogEquipmentTitle:eqTitle,kpCatalogData:function(){return cat;},
    // правка каталога из других разделов (связь с 1С): fn(cat) меняет данные, потом сохраняем
    kpCatalogEdit:async function(fn){
      catLoaded=false;await loadCatalogFromServer(true);
      if(!catLoaded)return false;
      fn(cat);
      ['works','equipment','materials'].forEach(function(t){cat[t]=cat[t].map(function(it){return normItem(t,it);});});
      if(isCatalogOpen())renderCatalog();
      return (await saveCatalog())!==false;
    }
  });
})();
