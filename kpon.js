/* kpon.js — обработчики событий без встроенного кода (пункт 15в, 16.12.2026).
 *
 * Вместо onclick="…" в разметке пишем data-kp-click="…" (так же data-kp-change, data-kp-input …).
 * Браузер такой атрибут не выполняет, поэтому правило безопасности страницы (CSP) запрещает
 * встроенный код целиком: подсунутый в страницу <img onerror=…> или onclick=… не сработает.
 *
 * Текст атрибута разбирает этот файл — маленький разборщик, без eval/new Function. Понимает то,
 * что встречается в программе: вызовы fn('a', 1, this, event), a.b.c(), x[i].y = this.value,
 * return …, if(…) …, ! && || === !== + -, ()=>…, {ключ: значение}. Имена берутся из window
 * (глобальные функции и var программы); служебные имена (eval, Function, constructor …) запрещены.
 *
 * Обработчик запускается на самом элементе (как встроенный), в фазе цели: event.stopPropagation()
 * останавливает событие для родителей, return false — отменяет действие по умолчанию.
 * Окна печати (window.open + document.write) наследуют правило страницы: после записи вызвать
 * kpOn.attach(w) — тогда data-kp-click="window.print()" работает и там.
 * Концы строк — LF.
 */
(function () {
  'use strict';
  var TYPES = ['click', 'dblclick', 'change', 'input', 'beforeinput', 'paste', 'keydown', 'keyup', 'submit',
    'toggle', 'error', 'load', 'focus', 'blur', 'focusin', 'focusout', 'mousedown', 'contextmenu'];
  var BAD = {eval: 1, Function: 1, constructor: 1, __proto__: 1, prototype: 1, __defineGetter__: 1, __defineSetter__: 1,
    __lookupGetter__: 1, __lookupSetter__: 1, setInterval: 1, importScripts: 1, execScript: 1, globalThis: 1,
    sb: 1, supabase: 1, fetch: 1, XMLHttpRequest: 1, WebSocket: 1, localStorage: 1, sessionStorage: 1, indexedDB: 1,
    cookie: 1, opener: 1, parent: 1, top: 1, frames: 1, postMessage: 1,
    // дороги от элемента/события к окну и адресу страницы
    ownerDocument: 1, defaultView: 1, view: 1, contentWindow: 1, contentDocument: 1, getRootNode: 1,
    self: 1, window: 1, document: 1, location: 1, call: 1, apply: 1, bind: 1};
  // Разрешённые имена: функции и переменные, которые вызывают кнопки программы. Список собирает
  // tools/kpon_allow.py из кода — после новой кнопки с новой функцией запустить его. Остальные
  // глобальные функции и объекты страницы из обработчика недоступны.
  var ALLOW = /*ALLOW*/{"fn":["addDays","addEquipmentRow","addExtraStage","addFromEquipmentList","addFromPriceList","addFromPriceListToStage","addKey","addPayMethod","addScheduleEquipmentFromSelect","addScheduleItemFromSelect","addServiceRow","addStageRow","appDialogCancel","appDialogOk","appPromptCancel","appPromptOk","applyHistoryFilters","applyModalItems","blockKey","catAdd","catCellInput","catDelete","catDownloadTemplate","catExport","catImportClick","catImportFile","catSetTab","changeDealStatus","changeKpStatusInline","changeScheduleEquipmentQty","changeScheduleItemQty","clampMoneyInput","clampQtyInput","clearAdBanner","clearAdminErrors","clearAllPhotos","clearContactsSelection","clearHistoryFilters","clearHistorySelection","clearLogo","clearSignaturePad","clearStamp","closeContactKpModal","closeContactModal","closeDealFinance","closeDealPanel","closeDocumentsModal","closeEmployeeForm","closeGlobalSearch","closeModal","closeScheduleModal","closeSidebar","closeStagePickerOverlay","closeTaskModal","closeWhInv","closeWhOp","confirmStagePicker","contactsMore","copyFromHistory","deleteContact","deleteFromHistory","deleteKey","deleteScheduleJob","deleteScheduleJobFromModal","deleteSelectedContacts","deleteSelectedHistory","deleteTask","doEmployeeLogin","doLogin","doLogout","downloadContactTemplate","exportContacts","exportHistoryCSV","exportSelectedContacts","filterContacts","filterDeals","filterDealsSearch","filterMasterJobs","filterModalItems","filterTasks","filterWH","finAcct","finAdd","finClose","finClosePart","finDel","finGift","finKeep","finLink","finLinkHint","finLinkJob","finLinkOpen","finMaster","finPicker","finRecalc","finReturn","finSet","finUnlink","finWhLinkFill","finWriteoff","genKey","goScheduleMonth","gotoHistoryPage","handleLogo","handleStamp","importContacts","kbMobileStage","kbOpenCard","kbSetStatus","kbToggleMove","kpAccessOpen","kpActOpen","kpActSave","kpAdmNewKey","kpAppearClose","kpAppearOpen","kpAppearSet","kpAuditDeal","kpAuditFilter","kpAuditRestore","kpBillAdd","kpBillCancel","kpBillExport","kpBillOpen","kpBillPrev","kpBillRefund","kpBillRefundSave","kpBillTariff","kpC1All","kpC1Apply","kpC1AutoToggle","kpC1Check","kpC1Chosen","kpC1Close","kpC1Forget","kpC1Hint","kpC1MapExport","kpC1MapImport","kpC1MapTemplate","kpC1OpenMatch","kpC1OursMode","kpC1SaveConn","kpC1SaveRules","kpC1Send","kpC1SendMore","kpC1Status","kpC1Sync","kpC1Toggle","kpC1Try","kpCallDial","kpCallOpenDeal","kpCallPlay","kpCallPopClose","kpCallStop","kpCallToDeal","kpCallsExport","kpCallsFilter","kpCallsMore","kpCallsSearch","kpCallsSetup","kpCashCancel","kpCashChip","kpCashClose","kpCashDays","kpCashExpense","kpCashExpenseSave","kpCashMyHistory","kpCashOp","kpCashOpSave","kpCashPay","kpCashPaySave","kpCashPhoto","kpCashResolve","kpChatAssign","kpChatAttach","kpChatBack","kpChatCancel","kpChatConnCancel","kpChatConnCheck","kpChatConnDel","kpChatConnEdit","kpChatConnNew","kpChatConnSave","kpChatConnToggle","kpChatDeal","kpChatDlgClose","kpChatFile","kpChatFilter","kpChatFromDeal","kpChatHistory","kpChatJump","kpChatLink","kpChatLinkPick","kpChatMode","kpChatOlder","kpChatOpen","kpChatReact","kpChatRetry","kpChatSearch","kpChatSend","kpChatSet","kpChatSpamAsk","kpChatSpamGo","kpChatTestMsg","kpChatTpl","kpChatTplDel","kpChatTplEdit","kpChatTplSave","kpChatUnfile","kpChatsSetup","kpDealsMore","kpDiscPick","kpDiscQuick","kpDiscSet","kpDiskConnectMock","kpDiskConnectYandex","kpDiskDisconnect","kpEmpRules","kpFactClose","kpFactOpen","kpFactOwn","kpFactOwnAdd","kpFactQty","kpFactSave","kpFieldAct","kpFieldGallery","kpFieldPhoto","kpFieldPhotoDel","kpFieldSign","kpFieldSignClear","kpFieldSignClose","kpFieldSignDel","kpFieldSignSave","kpFieldStatus","kpFilesDel","kpFilesGo","kpFilesUpload","kpHelpDismiss","kpHelpOpen","kpHelpRole","kpKbSearch","kpLeadCopy","kpLeadGuide","kpLeadOpen","kpLeadRotate","kpLeadRrOpen","kpLeadRrResume","kpLeadSave","kpLeadSpam","kpLeadSpamAsk","kpLeadTake","kpLeadTest","kpLeadUnblock","kpLearnBack","kpLearnGo","kpLearnHintClose","kpLearnOpen","kpLearnRole","kpLearnSearch","kpLearnSeek","kpLearnStripGo","kpLearnStripX","kpLearnTab","kpLearnVote","kpMySalMonth","kpNewsAck","kpNewsAdmAll","kpNewsAdmDel","kpNewsAdmSend","kpNewsOpen","kpNewsPickAll","kpNewsPickCount","kpNewsPickFind","kpNotifOpen","kpNotifPref","kpNotifPushOff","kpNotifPushOn","kpNotifReadAll","kpNotifTest","kpNotifView","kpObEmp","kpObFinish","kpObGo","kpObImport","kpObLater","kpObMove","kpObNext","kpObOpen","kpObOpen2","kpObPage","kpOpenDealById","kpPermDefault","kpPermSet","kpPlanAdmin","kpRenewLogin","kpRenewOpen","kpRrToggle","kpSavePdf","kpStatHot","kpStatStage","kpSubstAdd","kpSubstDel","kpSupportClose","kpSupportEnter","kpSupportExit","kpSupportOpen","kpSupportReply","kpSupportSend","kpSupportThread","kpTelCopy","kpTelGuide","kpTelProv","kpTelRotate","kpTelSave","kpTelTest","kpTgLink","kpTgUnlink","limitNumericBeforeInput","loadAdminErrors","loadFromHistory","loadPhotoFromFile","loadPhotoFromUrl","loadScheduleQuote","navTo","newKpFromContact","nextStep","onGlobalSearch","onSearchResultClick","openAddTaskModal","openContactKpModal","openContactModal","openContactModalFromQuote","openDealFinance","openDocumentsModal","openEmployeeForm","openHistoryPreview","openKpFromContact","openScheduleModal","openScheduleModalFromQuote","openScheduleMonthPicker","openWhInv","openWhOp","parseFloat","printPDF","printSelectedDocuments","recalc","removeEquipment","removeEquipmentItem","removeExtraStage","removePhoto","removePriceItem","removeScheduleEquipment","removeScheduleItem","removeService","removeStageRow","renderAnalyticsPage","renderCatalog","renderPayMethods","resAdj","resExpAdd","resExpCopy","resExpDel","resExpSet","resExportDeals","resExportMoney","resExportPack","resExportPay","resExportRecon","resExportTax","resMonthClose","resOnlyOpen","resPrintRecon","resRcPick","resRcSet","resSetMonth","resTab","resTaxPer","resTerms","resTermsSave","resTierAdd","resetContractTemplate","resetContractTemplateB2B","resetDevice","resetForm","resetSupplyContractTemplate","saveAdBanner","saveContact","saveEmployee","saveScheduleJob","saveSettings","saveSignaturePad","saveTaskModal","saveToHistory","saveWhOp","schDealRefresh","selectAllHistory","selectScheduleDate","selectTaskPriority","setAnPeriod","setKeyTelegram","setKpStatus","setLegalForm","setScheduleMonthFromInput","setScheduleToday","setTimeout","showPage","srvAssign","srvEdit","srvExport","srvFilter","srvOpenJob","srvSave","srvSearch","toggleAuthMode","toggleContactCheck","toggleHistoryCheck","toggleNotifPanel","toggleProfileMenu","toggleSelectAllContacts","toggleSidebar","toggleStagePickerItem","toggleTask","unblockKey","updateToHistory","whDownloadTemplate","whExport","whImportClick","whImportFile","whInvApply","whInvConfirm","whInvFact","whInvFillMatched","whInvImport","whInvReset","whInvSetCat","whInvSetSearch","whInvSheet","whInvToggleLog","whInvView"],"obj":{"_dealsActiveDeal":["num"],"_kpPayMethods":["#","splice"],"_whFilter":[],"equipment":["#"],"equipmentItems":["#"],"extraStages":["#"],"kpDisk":["open"],"priceItems":["#"],"services":["#"]}}/*END*/;
  var FN = {}, OBJ = {};
  ALLOW.fn.forEach(function (n) { FN[n] = 1; });
  Object.keys(ALLOW.obj).forEach(function (n) { OBJ[n] = {}; ALLOW.obj[n].forEach(function (m) { OBJ[n][m] = 1; }); });
  var WIN_OK = {print: 1, close: 1}, DOC_OK = {getElementById: 1};

  /* ── разбор ── */
  function lex(s) {
    var t = [], i = 0, n = s.length, c, m;
    var re = /\s+|(\d+(?:\.\d+)?)|([A-Za-z_$][\w$]*)|(===|!==|==|!=|=>|&&|\|\||[()[\]{}.,;:=!+\-<>?])|(['"])/y;
    while (i < n) {
      re.lastIndex = i; m = re.exec(s);
      if (!m) throw new Error('символ «' + s[i] + '»');
      i = re.lastIndex;
      if (m[1]) t.push({k: 'num', v: parseFloat(m[1])});
      else if (m[2]) t.push({k: 'id', v: m[2]});
      else if (m[3]) t.push({k: 'op', v: m[3]});
      else if (m[4]) {
        var q = m[4], out = '';
        for (;;) {
          if (i >= n) throw new Error('строка не закрыта');
          c = s[i++];
          if (c === q) break;
          if (c !== '\\') { out += c; continue; }
          c = s[i++];
          if (c === 'u') { out += String.fromCharCode(parseInt(s.substr(i, 4), 16)); i += 4; }
          else if (c === 'x') { out += String.fromCharCode(parseInt(s.substr(i, 2), 16)); i += 2; }
          else out += ({n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0'})[c] || c;
        }
        t.push({k: 'str', v: out});
      }
    }
    return t;
  }

  function parse(src) {
    var t = lex(src), p = 0;
    function peek(v) { var x = t[p]; return x && (v === undefined || (x.k === 'op' || x.k === 'id') && x.v === v) ? x : null; }
    function eat(v) { if (!peek(v)) throw new Error('ожидалось «' + v + '»'); return t[p++]; }
    function program(end) {
      var body = [];
      while (p < t.length && !(end && peek(end))) { if (peek(';')) { p++; continue; } body.push(stmt()); }
      return {k: 'prog', body: body};
    }
    function stmt() {
      if (peek('{')) { p++; var b = program('}'); eat('}'); return b; }
      if (peek('if')) {
        p++; eat('('); var c = expr(); eat(')'); var a = stmt(), e = null;
        if (peek(';') && t[p + 1] && t[p + 1].v === 'else') p++;
        if (peek('else')) { p++; e = stmt(); }
        return {k: 'if', c: c, a: a, e: e};
      }
      if (peek('return')) { p++; return {k: 'ret', v: p < t.length && !peek(';') && !peek('}') ? expr() : null}; }
      var x = expr();
      if (peek('=')) { p++; if (x.k !== 'id' && x.k !== 'mem') throw new Error('присваивание не туда'); return {k: 'set', l: x, r: expr()}; }
      return x;
    }
    function expr() {
      var c = or();
      if (peek('?')) { p++; var a = expr(); eat(':'); return {k: 'cond', c: c, a: a, b: expr()}; }
      return c;
    }
    function bin(next, ops) {
      return function () {
        var l = next();
        while (t[p] && t[p].k === 'op' && ops.indexOf(t[p].v) >= 0) { var o = t[p++].v; l = {k: 'bin', o: o, l: l, r: next()}; }
        return l;
      };
    }
    var unary = function () {
      if (peek('!')) { p++; return {k: 'not', v: unary()}; }
      if (peek('-')) { p++; return {k: 'neg', v: unary()}; }
      return postfix();
    };
    var add = bin(unary, ['+', '-']), cmp = bin(add, ['<', '>']), eq = bin(cmp, ['===', '!==', '==', '!=']);
    var and = bin(eq, ['&&']), or = bin(and, ['||']);
    function postfix() {
      var x = primary();
      for (;;) {
        if (peek('.')) { p++; var nm = t[p++]; if (!nm || nm.k !== 'id') throw new Error('имя после точки'); x = {k: 'mem', o: x, n: {k: 'lit', v: nm.v}}; }
        else if (peek('[')) { p++; var ix = expr(); eat(']'); x = {k: 'mem', o: x, n: ix}; }
        else if (peek('(')) { p++; var a = []; while (!peek(')')) { a.push(expr()); if (!peek(')')) eat(','); } p++; x = {k: 'call', f: x, a: a}; }
        else return x;
      }
    }
    function primary() {
      var x = t[p++];
      if (!x) throw new Error('обрыв');
      if (x.k === 'num' || x.k === 'str') return {k: 'lit', v: x.v};
      if (x.k === 'id') {
        if (x.v === 'true') return {k: 'lit', v: true};
        if (x.v === 'false') return {k: 'lit', v: false};
        if (x.v === 'null') return {k: 'lit', v: null};
        if (x.v === 'undefined') return {k: 'lit', v: undefined};
        return {k: 'id', v: x.v};
      }
      if (x.v === '(') {
        if (peek(')') && t[p + 1] && t[p + 1].v === '=>') { p += 2; return {k: 'fn', b: peek('{') ? (p++, (function () { var b = program('}'); eat('}'); return b; })()) : {k: 'ret', v: expr()}}; }
        var e = expr(); eat(')'); return e;
      }
      if (x.v === '{') {
        var props = [];
        while (!peek('}')) {
          var key = t[p++]; if (!key || (key.k !== 'id' && key.k !== 'str')) throw new Error('ключ объекта');
          eat(':'); props.push([key.v, expr()]); if (!peek('}')) eat(',');
        }
        p++; return {k: 'obj', p: props};
      }
      throw new Error('неожиданно «' + x.v + '»');
    }
    var prog = program();
    if (p < t.length) throw new Error('лишнее «' + t[p].v + '»');
    return prog;
  }

  /* ── выполнение ── */
  var RET = {};
  function name(n) { if (BAD[n]) throw new Error('имя «' + n + '» запрещено'); return n; }
  function look(c, n) {
    if (n === 'this') return c.self;
    if (n === 'event') return c.ev;
    if (n === 'window') return c.win;
    if (n === 'document') return c.win.document;
    name(n);
    if (!FN[n] && !OBJ[n]) throw new Error('«' + n + '» нет в списке разрешённых (tools/kpon_allow.py)');
    if (n in window) return window[n];
    throw new Error('нет «' + n + '»');
  }
  // имя свойства: запрещённые — никогда; у окна, документа и объектов программы — только те, что в списке
  function key(c, node) {
    var k = name(String(ev(c, node.n))), o = node.o;
    if (o.k === 'id') {
      if (o.v === 'window') { if (!WIN_OK[k]) throw new Error('window.' + k + ' запрещено'); }
      else if (o.v === 'document') { if (!DOC_OK[k]) throw new Error('document.' + k + ' запрещено'); }
      else if (o.v !== 'this' && o.v !== 'event') {
        var allow = OBJ[o.v];
        if (!allow || !(allow[k] || (allow['#'] && /^\d+$/.test(k)))) throw new Error(o.v + '.' + k + ' нет в списке');
      }
    }
    return k;
  }
  function ev(c, x) {
    switch (x.k) {
      case 'lit': return x.v;
      case 'id': return look(c, x.v);
      case 'mem': var o = ev(c, x.o), k = key(c, x); return o == null ? undefined : o[k];
      case 'call':
        var self, f;
        if (x.f.k === 'mem') { self = ev(c, x.f.o); f = self == null ? undefined : self[key(c, x.f)]; }
        else { self = undefined; f = ev(c, x.f); }
        if (typeof f !== 'function') throw new Error('не функция: ' + (x.f.k === 'id' ? x.f.v : (x.f.n && x.f.n.v) || '?'));
        if (f === window.setTimeout && x.a.length && x.a[0].k !== 'fn') throw new Error('setTimeout только с функцией');
        return f.apply(self, x.a.map(function (a) { return ev(c, a); }));
      case 'not': return !ev(c, x.v);
      case 'neg': return -ev(c, x.v);
      case 'bin':
        if (x.o === '&&') { var l = ev(c, x.l); return l && ev(c, x.r); }
        if (x.o === '||') { var l2 = ev(c, x.l); return l2 || ev(c, x.r); }
        var a = ev(c, x.l), b = ev(c, x.r);
        switch (x.o) {
          case '===': return a === b; case '!==': return a !== b;
          case '==': return a == b; case '!=': return a != b; // eslint-disable-line eqeqeq
          case '+': return a + b; case '-': return a - b; case '<': return a < b; case '>': return a > b;
        }
        throw new Error('оператор ' + x.o);
      case 'cond': return ev(c, x.c) ? ev(c, x.a) : ev(c, x.b);
      case 'obj': var r = {}; x.p.forEach(function (kv) { r[name(kv[0])] = ev(c, kv[1]); }); return r;
      case 'fn': return function () { try { run(c, x.b); } catch (e) { if (e !== RET) throw e; } return c.ret; };
      case 'set':
        var v = ev(c, x.r);
        if (x.l.k === 'id') { var n = name(x.l.v); if (!OBJ[n] || !(n in window)) throw new Error('«' + n + '» менять нельзя'); window[n] = v; return v; }
        var o2 = ev(c, x.l.o); o2[key(c, x.l)] = v; return v;
      case 'if': if (ev(c, x.c)) run(c, x.a); else if (x.e) run(c, x.e); return;
      case 'ret': c.ret = x.v ? ev(c, x.v) : undefined; throw RET;
      case 'prog': x.body.forEach(function (s) { run(c, s); }); return;
    }
    throw new Error('узел ' + x.k);
  }
  function run(c, x) { return ev(c, x); }

  var cache = new Map();
  function compiled(src) {
    var a = cache.get(src);
    if (!a) { a = parse(src); if (cache.size > 3000) cache.clear(); cache.set(src, a); }
    return a;
  }
  function exec(src, self, e, win) {
    var c = {self: self, ev: e, win: win || window, ret: undefined};
    try { run(c, compiled(src)); } catch (err) {
      if (err !== RET) { console.error('kpOn: «' + src.slice(0, 120) + '» — ' + (err && err.message || err)); return; }
    }
    return c.ret;
  }

  /* ── события ── */
  function attach(win) {
    var doc = win.document, pending = [];
    function fire(e) {
      var attr = 'data-kp-' + e.type, stop = false;
      var path = e.composedPath ? e.composedPath() : [e.target];
      var orig = e.stopPropagation;
      e.stopPropagation = function () { stop = true; orig.call(e); };
      try {
        for (var i = 0; i < path.length; i++) {
          var el = path[i];
          if (!el || el.nodeType !== 1) { if (el === doc) break; continue; }
          var src = el.getAttribute(attr);
          if (src != null && src !== '') {
            try { Object.defineProperty(e, 'currentTarget', {value: el, configurable: true}); } catch (x) {}
            if (exec(src, el, e, win) === false) e.preventDefault();
          }
          if (stop || !e.bubbles) break;
        }
      } finally {
        delete e.stopPropagation;
        try { delete e.currentTarget; } catch (x) {}
      }
    }
    TYPES.forEach(function (type) {
      // в фазе погружения ставим одноразовый обработчик на саму цель — он сработает в фазе цели,
      // даже если по пути кто-то остановит всплытие (как было со встроенными onclick)
      doc.addEventListener(type, function (e) {
        var tg = e.target;
        // убрать хвосты событий, которые так и не дошли до цели (их обход уже закончен)
        pending = pending.filter(function (q) { if (q.e.eventPhase !== 0) return true; q.el.removeEventListener(q.type, q.fn); return false; });
        if (!tg || tg.nodeType !== 1) { if (tg && tg.nodeType === 3 && tg.parentElement) tg = tg.parentElement; else return; }
        // есть ли вообще обработчик по пути
        var has = false, path = e.composedPath ? e.composedPath() : [tg];
        for (var i = 0; i < path.length && !has; i++) if (path[i] && path[i].nodeType === 1 && path[i].hasAttribute('data-kp-' + type)) has = true;
        if (!has) return;
        var fn = function (e2) {
          if (e2 !== e) return;
          tg.removeEventListener(type, fn); pending = pending.filter(function (q) { return q.fn !== fn; });
          fire(e);
        };
        pending.push({el: tg, type: type, fn: fn, e: e});
        tg.addEventListener(type, fn);
      }, true);
    });
  }

  attach(window);
  // проверка без запуска: что из текста обработчика не пройдёт по списку (для проверки разделов)
  function check(src) {
    var bad = [], c = {self: null, ev: null, win: window};
    (function walk(x) {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (x.k === 'id' && ['this', 'event', 'window', 'document'].indexOf(x.v) < 0) { try { look(c, x.v); } catch (e) { bad.push(e.message); } }
      if (x.k === 'mem' && x.n.k === 'lit') { try { key(c, x); } catch (e) { bad.push(e.message); } }
      if (x.k === 'id' || x.k === 'lit') return;
      for (var k in x) if (k !== 'k') walk(x[k]);
    })(compiled(src));
    return bad;
  }
  window.kpOn = {attach: attach, exec: exec, parse: parse, check: check};
})();
