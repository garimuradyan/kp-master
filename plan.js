/* Тариф «Мастер» / «Компания» и разделы программы (пункт 29.3, migration_73, решение владельца 21.12.2026;
   макет документы/макет_разделы_вкл_выкл.html).
   • Разделы включает только владелец сервиса (кабинет → «Тариф и разделы»). Компания видит «О сервисе» → «Ваш тариф»
     и просит «Подключить» (kp_access_mod_request).
   • Выключенный раздел: нет в меню, нет его карточек в «Настройках» и блоков в карточке сделки, функции раздела
     на сервер не уходят (база всё равно отказывает — kp_mod_guard).
   • «Мастер»: сотрудников нет, в «Графике» нет поля «Мастер» и загрузки бригад, «Главная» — последние КП и ближайшие выезды. */
(function () {
  'use strict';
  var MODS = ['deals', 'tasks', 'leads', 'chats', 'calls', 'service', 'fin', 'analytics', 'c1', 'stock', 'files', 'd3'];
  var MM = ['chats', 'calls', 'd3'];   // что можно подключить тарифу «Мастер» (kp_mods_master в базе)
  var D3_READY = false;                 // 3D ещё не встроена в программу: компании раздел не показываем, владельцу — с пометкой
  var NAME = {deals: 'Сделки и канбан', tasks: 'Задачи', leads: 'Заявки с сайта', chats: 'Чаты', calls: 'Звонки',
    service: 'ТО и гарантия', fin: 'Итоги и финансы', analytics: 'Аналитика', c1: 'Связь с 1С', stock: 'Склад и закупки', files: 'Файлы', d3: '3D-планировка'};
  var DESC = {deals: 'Сделки по стадиям, канбан, ответственные', tasks: 'Задачи сотрудникам и напоминания',
    leads: 'Приём заявок с сайта и очередь менеджеров', chats: 'Telegram, WhatsApp, ВК, Авито и почта в одном окне',
    calls: 'Телефония: звонки из программы, история и записи', service: 'Плановое обслуживание и гарантийные случаи',
    fin: 'Финансы сделок, зарплата, налог, деньги у мастеров', analytics: 'Воронка, источники клиентов, скорость ответа',
    c1: 'КП и клиенты в 1С', stock: 'Остатки, списание в сделку, заказы поставщикам', files: 'Фото и документы на диске компании',
    d3: 'Макет помещения с блоками, трассой и штробой для клиента'};
  var ICO = {deals: 'deals', tasks: 'tasks', leads: 'site', chats: 'chats', calls: 'calls', service: 'service', fin: 'accountant',
    analytics: 'analytics', c1: 'c1', stock: 'warehouse', files: 'files', d3: 'd3'};
  var PAGE = {deals: 'deals', kanban: 'deals', tasks: 'tasks', chats: 'chats', calls: 'calls', service: 'service',
    accountant: 'fin', mysalary: 'fin', analytics: 'analytics', master: 'analytics', warehouse: 'stock', files: 'files', employees: 'employees'};
  var BLOCK = {c1: 'c1', chats: 'chats', lead: 'leads', procure: 'stock', warranty: 'service'};
  var GROUPS = [['Продажи', ['deals', 'tasks', 'leads']], ['Связь с клиентами', ['chats', 'calls']], ['Работы', ['service', 'd3']],
    ['Деньги', ['fin', 'analytics', 'c1']], ['Склад', ['stock']], ['Компания', ['files']]];
  var NEED_DEALS = ['leads', 'analytics'];

  var P = null;   // {plan, on:{раздел:bool}, open:[раздел…]}
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function $(id) { return document.getElementById(id); }
  function note(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  var BETA = {d3: true};   // пометку снимать только по слову владельца
  function nm(m) { return esc(NAME[m]) + (BETA[m] ? ' <span class="beta-tag">Beta</span>' : ''); }
  function isAdm() { return !!(window.currentKeyData && currentKeyData.is_admin && !window.currentEmployeeData); }
  function on(m) {
    if (isAdm()) return true;
    if (!P) return m !== 'd3';
    if (m === 'employees') return P.plan !== 'master';
    if (m === 'd3') return !!(P.on && P.on.d3 === true);   // 3D — только с разрешения владельца сервиса
    return !P.on || P.on[m] !== false;
  }
  function plan() { return P && !isAdm() ? P.plan : 'company'; }
  function boss() {
    var r = typeof getCrmRole === 'function' ? getCrmRole() : '';
    return !window.currentEmployeeData || r === 'admin' || r === 'director';
  }
  function ui(k) {   // значок раздела — как в меню (uistyle.js)
    var u = typeof window.kpUiIco === 'function' ? window.kpUiIco(k) : null;
    return '<span class="pl-ic g-' + (u ? u.grp : 'company') + '">' + (u ? u.svg : '') + '</span>';
  }
  function plural(n, a, b, c) { n = Math.abs(n) % 100; var m = n % 10; if (n > 10 && n < 20) return c; if (m > 1 && m < 5) return b; if (m === 1) return a; return c; }
  function dRu(s) { if (!s) return ''; var d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString('ru-RU'); }

  // функция сайта → раздел (то же правило, что kp_fn_mod в базе)
  function fnMod(fn) {
    fn = String(fn || '');
    if (/^kp_chat_/.test(fn)) return 'chats';
    if (/^kp_d3_/.test(fn)) return 'd3';
    if (/^kp_(call_|calls_|tel_)/.test(fn)) return 'calls';
    if (/^kp_c1_/.test(fn)) return 'c1';
    if (/^kp_(lead_|leads_|rr_)/.test(fn)) return 'leads';
    if (/^kp_(load_tasks|save_task|delete_task|update_task)$/.test(fn)) return 'tasks';
    if (/^kp_(load_finances|save_deal_finance|close_deal_finance|fin_|load_payroll|save_salary_|my_salary|cash_|load_company_expenses|save_company_expenses|month_close_set|acct_data|set_money_all|job_due)/.test(fn)) return 'fin';
    if (/^kp_(load_warehouse|save_warehouse|warehouse_|deal_writeoff|order_|supplier_|purchase_data|reserve_set)/.test(fn)) return 'stock';
    if (/^kp_(service_list|save_deal_service)$/.test(fn)) return 'service';
    return '';
  }

  /* ── блоки карточки сделки выключенных разделов не рисуются ── */
  if (typeof window.kpDealBlock === 'function') {
    var db = window.kpDealBlock;
    window.kpDealBlock = function (name, order, fn) {
      var m = BLOCK[name];
      return db.call(this, name, order, m ? function (h, slot) { if (!on(m)) { if (slot) slot.hidden = true; return; } return fn.apply(this, arguments); } : fn);
    };
  }

  /* ── запросы выключенных разделов на сервер не уходят ── */
  function wrapRpc() {
    if (!window.sb || sb.__kpPlan) return !!(window.sb && sb.__kpPlan);
    var orig = sb.rpc;
    sb.rpc = function (fn, args) {
      var m = fnMod(fn);
      if (m && !on(m)) return Promise.resolve({data: {ok: false, off: true, message: 'Раздел «' + NAME[m] + '» не подключён'}, error: null});
      return orig.apply(this, arguments);
    };
    sb.__kpPlan = true;
    return true;
  }

  /* ── меню ── */
  function hookNav() {
    if (typeof window.kpPageAllowed !== 'function' || window.kpPageAllowed.__kpPlan) return;
    var pa = window.kpPageAllowed;
    window.kpPageAllowed = function (page) {
      var m = PAGE[page];
      if (m && !on(m)) return false;
      return pa.apply(this, arguments);
    };
    window.kpPageAllowed.__kpPlan = true;
  }

  function cacheKey() { return 'kp_plan_' + (window.currentKeyId || ''); }
  function apply() {
    var b = document.body; if (!b) return;
    b.classList.toggle('kp-plan-master', plan() === 'master');
    MODS.forEach(function (m) { b.classList.toggle('kp-off-' + m, !on(m)); });
    hookNav();
    if (typeof applyRoleNav === 'function' && typeof getCrmRole === 'function' && window.currentKeyData) applyRoleNav(getCrmRole());
    var cur = document.querySelector('.page.active'), id = cur && cur.id ? cur.id.replace(/^page-/, '') : '';
    if (id && typeof kpPageAllowed === 'function' && !kpPageAllowed(id) && typeof kpFirstAllowedPage === 'function' && typeof showPage === 'function') {
      var f = kpFirstAllowedPage(); showPage(f, document.getElementById('bnav-' + f));
    }
    hookDash(); schedTweak(); tariffCard();
    if (id === 'dashboard' && typeof window.renderDashboard === 'function') { try { window.renderDashboard(); } catch (e) {} }
  }
  function setPlan(x) {
    if (!x || typeof x !== 'object') return;
    P = {plan: x.plan === 'master' ? 'master' : 'company', on: x.on || {}, open: Array.isArray(x.open) ? x.open : []};
    try { localStorage.setItem(cacheKey(), JSON.stringify(P)); } catch (e) {}
    apply();
  }
  function fromCache() {
    if (P || !window.currentKeyId) return;
    try { var c = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); if (c && c.plan) { P = c; apply(); } } catch (e) {}
  }

  /* ── «График» у тарифа «Мастер»: без поля «Мастер» ── */
  function schedTweak() {
    var s = $('schMaster'), f = s && s.closest('.field');
    if (f) f.classList.add('pl-master-f');
  }

  /* ── «Главная» без сделок: последние КП и ближайшие выезды ── */
  function hookDash() {
    if (typeof window.renderDashboard !== 'function' || window.renderDashboard.__kpPlan) return;
    var rd = window.renderDashboard;
    window.renderDashboard = function () {
      if (on('deals')) { var box0 = $('plDash'); if (box0) box0.remove(); var st = $('stDash'); if (st) st.hidden = false; return rd.apply(this, arguments); }
      simpleDash();
    };
    window.renderDashboard.__kpPlan = true;
  }
  function simpleDash() {
    var page = $('page-dashboard'); if (!page) return;
    var st = $('stDash'); if (st) st.hidden = true;
    Array.prototype.slice.call(page.children).forEach(function (c) {   // старые карточки «Главной» из app.js — как это делает stats.js
      if (!c.classList.contains('page-header') && !c.classList.contains('jr-dash-note') && c.id !== 'stDash' && c.id !== 'plDash') c.remove();
    });
    var box = $('plDash');
    if (!box) { box = document.createElement('div'); box.id = 'plDash'; page.appendChild(box); }
    var sub = page.querySelector('.page-header-sub'); if (sub) sub.textContent = 'Последние КП и ближайшие выезды';
    var qd = function (h) { var d = typeof _quoteDate === 'function' ? _quoteDate(h) : new Date(h.created_at || 0); return d && !isNaN(d) ? d : null; };
    var Q = (window.historyData || []).filter(function (h) { return !h.spam; }).slice().sort(function (a, b) {
      return ((qd(b) || 0) - (qd(a) || 0)) || ((+b.id || 0) - (+a.id || 0));
    }).slice(0, 6);
    var t = new Date(), td = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    var J = (typeof window.getScheduleJobs === 'function' ? (getScheduleJobs() || []) : []).filter(function (j) { return j.date && j.date >= td; })
      .sort(function (a, b) { return (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')); }).slice(0, 6);
    var money = function (n) { return typeof fmt === 'function' ? fmt(n || 0) : Math.round(n || 0).toLocaleString('ru-RU') + ' ₽'; };
    var day = function (d) {
      var x = new Date(d + 'T00:00:00'), tm = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
      if (d === td) return 'Сегодня';
      if (x.toDateString() === tm.toDateString()) return 'Завтра';
      return x.toLocaleDateString('ru-RU', {weekday: 'short', day: 'numeric', month: 'short'});
    };
    var VT = {inspection: 'Осмотр', first_stage: 'Первый этап', second_stage: 'Второй этап', one_stage: 'Монтаж', route: 'Закладка трассы',
      ready_route: 'Монтаж на трассу', maintenance: 'ТО', repair: 'Ремонт', warranty: 'Гарантия'};
    var qHtml = Q.length ? Q.map(function (h) {
      var d = qd(h);
      return '<div class="st-rec" data-kp-click="kpOpenDealById(' + (+h.id || 0) + ')"><div><b>' + esc(h.clientName || 'Клиент') + '</b><span>№ ' + esc(h.num || '') +
        (d ? ' · ' + d.toLocaleDateString('ru-RU', {day: 'numeric', month: 'short'}) : '') + '</span></div><div class="st-rec-r"><b>' + (h.total ? money(h.total) : '') + '</b></div></div>';
    }).join('') : '<div class="st-empty">КП пока нет</div>';
    var jHtml = J.length ? J.map(function (j) {
      return '<div class="st-rec" data-kp-click="navTo(\'schedule\')"><div><b>' + esc(j.clientName || 'Клиент') + '</b><span>' + esc(day(j.date)) + (j.start ? ' · ' + esc(String(j.start).slice(0, 5)) : '') +
        (j.address ? ' · ' + esc(j.address) : '') + '</span></div><div class="st-rec-r">' + esc(VT[j.visitType] || 'Выезд') + '</div></div>';
    }).join('') : '<div class="st-empty">Выездов не запланировано</div>';
    box.innerHTML = '<div class="pl-dash-acts"><button type="button" class="btn btn-primary" data-kp-click="navTo(\'new\')">Новое КП</button>' +
      '<button type="button" class="btn btn-ghost" data-kp-click="navTo(\'schedule\')">Открыть график</button></div>' +
      '<div class="st-grid2 st-wide"><div class="st-card"><div class="st-card-t">Ближайшие выезды</div>' + jHtml + '</div>' +
      '<div class="st-card"><div class="st-card-t">Последние КП</div>' + qHtml + '</div></div>';
  }

  /* ══════════ «О сервисе» → «Ваш тариф» ══════════ */
  function tariffCard() {
    var page = $('page-about'), help = $('helpSection');
    var sec = $('tariffSection');
    if (!page || !window.currentKeyData || isAdm() || !P) { if (sec) sec.hidden = true; return; }
    if (!sec) {
      sec = document.createElement('section'); sec.className = 'about-v21-section'; sec.id = 'tariffSection';
      if (help && help.parentNode === page) page.insertBefore(sec, help); else page.appendChild(sec);
      sec.addEventListener('click', onTariffClick);
    }
    sec.hidden = false;
    var master = plan() === 'master', b = boss(), open = P.open || [];
    var exp = currentKeyData.expires_at ? dRu(currentKeyData.expires_at) : '';
    var row = function (k, ic, name, desc, right, beta) {
      return '<div class="pl-row' + (k ? ' pl-row-' + k : '') + '">' + ui(ic) + '<div class="pl-tx"><b>' + esc(name) + (beta ? ' <span class="beta-tag">Beta</span>' : '') + '</b>' + (desc ? '<span>' + esc(desc) + '</span>' : '') + '</div><div class="pl-r">' + right + '</div></div>';
    };
    var okR = '<span class="pl-ok">✓ Подключено</span>';
    var ask = function (m, label) {
      if (open.indexOf(m) > -1) return '<span class="pl-wait">Заявка отправлена</span>';
      return b ? '<button type="button" class="btn ' + (m === 'company' ? 'btn-primary' : 'btn-ghost') + ' btn-sm" data-pl-ask="' + m + '">' + esc(label || 'Подключить') + '</button>' : '<span class="pl-muted">Подключает директор</span>';
    };
    var h = '<div class="pl-card"><div class="pl-head"><h2>Ваш тариф: ' + (master ? 'Мастер' : 'Компания') + '</h2>' +
      '<p class="pl-s">' + (exp ? 'Доступ до ' + esc(exp) + '. ' : '') + (master ? 'Программой пользуетесь вы один.' : 'С сотрудниками, ролями и правами.') +
      ' Нужно больше — нажмите «Подключить», мы свяжемся.</p></div>';
    h += row('', 'new', 'КП, договор и акт, клиенты, прайс', '', okR) + row('', 'schedule', 'График выездов', master ? 'Свои выезды, акт с подписью клиента на объекте' : 'Выезды мастеров, подтверждение, маршруты', okR);
    if (!master) h += row('', 'employees', 'Сотрудники', 'Роли, права, замещение', okR);
    (master ? MM : MODS).filter(function (m) { return m !== 'd3' || D3_READY; }).forEach(function (m) { h += row('', ICO[m], NAME[m], DESC[m], on(m) ? okR : ask(m), BETA[m]); });
    if (master) h += row('up', 'employees', 'Сотрудники, сделки, финансы, склад, аналитика', 'Только в тарифе «Компания»', ask('company', 'Перейти на тариф «Компания»'));
    if (master) h += '<div id="plDev">' + devHtml() + '</div>';
    sec.innerHTML = h + '</div>';
    if (master && !DV) loadDev();
  }

  /* ── «Мастер»: свои устройства — один компьютер и один телефон (migration_75) ── */
  var DV = null, dvAt = 0;
  var DICO = {pc: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect class="f" x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect class="f" x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>'};
  var DNAME = {pc: 'Компьютер', phone: 'Телефон'};
  function dtRu(s) {
    var d = new Date(s); if (isNaN(d)) return '';
    return d.toLocaleDateString('ru-RU') + ' в ' + d.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
  }
  function raz(n) { return n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'раза' : 'раз'; }
  function devRows(dv, right) {
    return ['pc', 'phone'].map(function (k) {
      var d = (dv.items || []).filter(function (x) { return x.kind === k; })[0];
      return '<div class="pl-row"><span class="pl-ic g-company">' + DICO[k] + '</span><div class="pl-tx"><b>' + DNAME[k] + '</b><span>' +
        (d ? esc(d.name || 'Устройство') + ' · был в CRM ' + esc(dtRu(d.seen)) : 'Не привязан — займёт первый, с которого войдут') + '</span></div><div class="pl-r">' + right(d, k) + '</div></div>';
    }).join('');
  }
  function devHtml() {
    if (!DV) return '';
    return '<div class="pl-grp">Ваши устройства</div>' + devRows(DV, function (d) { return d && d.me ? '<span class="pl-ok">Это устройство</span>' : ''; }) +
      '<p class="pl-s pl-dev-n">Тариф «Мастер» — один компьютер и один телефон. Сменили устройство — войдите с нового и нажмите «Заменить». Новые устройства — без ограничения, вернуть уже заменённое можно ' + (+DV.max || 5) + ' ' + raz(+DV.max || 5) + ' за 30 дней.' + '</p>';
  }
  async function loadDev() {
    if (Date.now() - dvAt < 3000) return; dvAt = Date.now();
    var r = await sb.rpc('kp_my_devices', rpcAuthParams()), d = r && r.data;
    if (!r || r.error || !d || !d.ok) return;
    DV = d; var b = $('plDev'); if (b) b.innerHTML = devHtml();
  }

  // вход с третьего устройства (app.js, doLogin): что занято и «Заменить»; retry — войти ещё раз
  function kpDeviceBusy(r, retry) {
    if (r.emp_device) { window.kpEmpDeviceBusy(r, retry); return; }   // сотрудник — devices.js
    var ph = r.kind === 'phone', w = ph ? 'телефон' : 'компьютер';
    var h = '<div class="acc-t">Уже привязан другой ' + w + '</div>' +
      '<p class="acc-s">На тарифе «Мастер» доступ работает на одном компьютере и одном телефоне. Другой браузер на том же устройстве считается новым.</p>' +
      '<div class="pl-row"><span class="pl-ic g-company">' + DICO[ph ? 'phone' : 'pc'] + '</span><div class="pl-tx"><b>Сейчас привязан: ' + esc(r.old || 'другое устройство') + '</b>' +
      (r.old_seen ? '<span>Был в CRM ' + esc(dtRu(r.old_seen)) + '</span>' : '') + '</div></div>' +
      '<p class="acc-s pl-dev-n">' + (r.swap ? 'Можно заменить его на это устройство' + (r.name ? ' (' + esc(r.name) + ')' : '') + '. На старом вход сразу закроется.' +
        (r.back ? ' Это устройство уже заменяли раньше: вернуть его можно ещё\u00a0' + (+r.left || 0) + ' ' + raz(+r.left || 0) + ' за 30 дней.' : '')
        : 'Это устройство уже несколько раз заменяли и возвращали. Доступ рассчитан на одного человека. Если это ошибка, напишите в поддержку.') + '</p>' +
      '<div class="acc-err" hidden></div><div class="acc-acts acc-end"><button type="button" class="btn btn-ghost" data-pl-dx>' + (r.swap ? 'Отмена' : 'Понятно') + '</button>' +
      (r.swap ? '<button type="button" class="btn btn-primary" data-pl-ds>Заменить</button>' : '') + '</div>';
    var ov = window.kpAccDlg('plDevBusy', h);
    ov.querySelector('[data-pl-dx]').onclick = function () { window.kpAccClose('plDevBusy'); };
    var s = ov.querySelector('[data-pl-ds]');
    if (s) s.onclick = async function () {
      s.disabled = true;
      var x = null; try { x = await sb.rpc('kp_device_swap', {p_token: r.swap, p_device_id: getDeviceId()}); } catch (e) {}
      var d = x && x.data;
      if (!d || !d.ok) { s.disabled = false; var er = ov.querySelector('.acc-err'); er.textContent = (d && d.message) || 'Нет связи с сервером. Попробуйте ещё раз.'; er.hidden = false; return; }
      window.kpAccClose('plDevBusy'); retry();
    };
  }
  async function onTariffClick(e) {
    var bt = e.target.closest && e.target.closest('[data-pl-ask]'); if (!bt) return;
    var m = bt.getAttribute('data-pl-ask');
    var title = m === 'company' ? 'Перейти на тариф «Компания»?' : 'Подключить «' + NAME[m] + '»?';
    var go = async function () {
      bt.disabled = true;
      var r = await sb.rpc('kp_access_mod_request', Object.assign(rpcAuthParams(), {p_mod: m}));
      bt.disabled = false;
      var d = r && r.data;
      if (!r || r.error || !d || d.ok === false) { note((d && d.message) || 'Не удалось отправить заявку', 'error'); return; }
      if (P.open.indexOf(m) < 0) P.open.push(m);
      tariffCard();
      note('Заявка отправлена — мы свяжемся с вами');
    };
    if (typeof appConfirm === 'function') appConfirm(title + ' Отправим заявку — мы свяжемся и подключим. Компанию и контакты уже знаем.', go, 'Отправить заявку');
    else if (confirm(title)) go();
  }
  function goTariff() {
    if (typeof navTo === 'function') navTo('about');
    setTimeout(function () { var s = $('tariffSection'); if (s && !s.hidden) s.scrollIntoView({block: 'start', behavior: 'smooth'}); }, 250);
  }
  function hashGo() {
    if (location.hash !== '#tariff') return;
    if (!window.currentKeyData || !P) { setTimeout(hashGo, 400); return; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    goTariff();
  }
  window.addEventListener('hashchange', hashGo);

  /* ══════════ Кабинет владельца сервиса: «Тариф и разделы» ══════════ */
  var plans = {};
  async function loadPlans() {
    if (!isAdm() || !window.sb) return;
    var r = await sb.rpc('kp_admin_plans', rpcAuthParams());
    if (r && !r.error && r.data && r.data.ok) plans = r.data.plans || {};
    pills();
  }
  function pills() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-plan-co]'), function (el) {
      var p = plans[el.getAttribute('data-plan-co')];
      el.textContent = 'Мастер';   // «Компания» — обычный случай, помечаем только «Мастер»
      el.className = 'pl-pill pl-pill-m';
      el.hidden = p !== 'master';
    });
  }
  var A = null;   // открытое окно: {company, name, plan, mods, staff, req}
  async function kpPlanAdmin(company, req) {
    var r = await sb.rpc('kp_admin_plan_get', Object.assign(rpcAuthParams(), {p_company: +company}));
    var d = r && r.data;
    if (!r || r.error || !d || d.ok === false) { note((d && d.message) || 'Не удалось загрузить', 'error'); return; }
    A = {company: +company, name: d.name, plan: d.plan, mods: Object.assign({}, d.mods || {}), staff: d.staff || [], open: (d.info && d.info.open) || [], dev: d.devices || null, was: d.plan};
    MODS.forEach(function (m) { if (typeof A.mods[m] !== 'boolean') A.mods[m] = m !== 'd3' && d.plan !== 'master'; });
    admDraw();
  }
  function admOn(m) {
    if (A.plan === 'master') return MM.indexOf(m) > -1 && A.mods[m] === true;
    if (m === 'd3') return A.mods.d3 === true;
    return A.mods[m] !== false;
  }
  function admDraw() {
    var D = window.kpAccDlg; if (typeof D !== 'function') return;
    var master = A.plan === 'master';
    var sw = function (m) {
      var can = !master || MM.indexOf(m) > -1;
      if (!can) return '<span class="pl-muted">—</span>';
      var v = admOn(m);
      return '<button type="button" class="pl-sw' + (v ? ' on' : '') + '" role="switch" aria-checked="' + v + '" aria-label="' + esc(NAME[m]) + '" data-pl-sw="' + m + '"></button>';
    };
    var row = function (m) {
      var need = !master && m === 'deals' ? 'нужен для: Аналитика, Заявки с сайта' : !master && NEED_DEALS.indexOf(m) > -1 ? 'включит «Сделки и канбан»' :
        m === 'fin' && !master ? 'роль «Бухгалтер»' : m === 'stock' && !master ? 'роль «Склад»' : m === 'd3' && !D3_READY ? 'появится у компании, когда встроим 3D' : '';
      var wait = A.open.indexOf(m) > -1 ? '<em class="pl-tag pl-tag-w">просят подключить</em>' : '';
      var dim = master && MM.indexOf(m) < 0;
      return '<div class="pl-row' + (dim ? ' pl-dim' : '') + '">' + ui(ICO[m]) + '<div class="pl-tx"><b>' + nm(m) + '</b><span>' + esc(DESC[m]) + '</span>' +
        (need ? '<em class="pl-tag">' + esc(need) + '</em>' : '') + wait + '</div><div class="pl-r">' + sw(m) + '</div></div>';
    };
    var h = '<div class="acc-t">' + esc(A.name) + '</div><p class="acc-s">Тариф и разделы. Меняете только вы — компания видит результат в «О сервисе» → «Ваш тариф».</p>' +
      '<div class="pl-seg" role="radiogroup" aria-label="Тариф">' +
      '<button type="button" role="radio" aria-checked="' + master + '" class="' + (master ? 'on' : '') + '" data-pl-plan="master"><b>Мастер</b><span>один человек, без сотрудников</span></button>' +
      '<button type="button" role="radio" aria-checked="' + !master + '" class="' + (!master ? 'on' : '') + '" data-pl-plan="company"><b>Компания</b><span>с сотрудниками</span></button></div>' +
      (A.open.indexOf('company') > -1 ? '<div class="pl-note">Компания просит перейти на тариф «Компания».</div>' : '') +
      '<div class="pl-grp">Всегда включено</div>' +
      '<div class="pl-row">' + ui('new') + '<div class="pl-tx"><b>КП, договор и акт, клиенты, прайс, настройки</b></div><div class="pl-r"><span class="pl-muted">всегда</span></div></div>' +
      '<div class="pl-row">' + ui('schedule') + '<div class="pl-tx"><b>График выездов</b><span>' + (master ? 'Без поля «Мастер» — все выезды его' : 'С мастерами и разделом «Мастер»') + '</span></div><div class="pl-r"><span class="pl-muted">всегда</span></div></div>' +
      (master ? '' : '<div class="pl-row">' + ui('employees') + '<div class="pl-tx"><b>Сотрудники</b><span>Роли, права, замещение</span></div><div class="pl-r"><span class="pl-muted">всегда</span></div></div>');
    if (master) {
      h += '<div class="pl-grp">Можно подключить мастеру</div>' + MM.map(row).join('') + admDev() + '<div class="pl-grp">Только у тарифа «Компания»</div>';
      MODS.filter(function (m) { return MM.indexOf(m) < 0; }).forEach(function (m) { h += row(m); });
    } else {
      GROUPS.forEach(function (g) { h += '<div class="pl-grp">' + g[0] + '</div>' + g[1].map(row).join(''); });
    }
    h += '<div class="acc-err" hidden></div><div class="acc-acts acc-end pl-foot"><button type="button" class="btn btn-ghost" data-pl-x>Отмена</button>' +
      '<button type="button" class="btn btn-primary" data-pl-save>Сохранить</button></div>';
    var ov = $('plAdm');
    if (ov) ov.querySelector('.acc-dlg').innerHTML = '<button type="button" class="acc-x" aria-label="Закрыть">×</button>' + h;
    else ov = D('plAdm', h, true);
    ov.querySelector('.acc-x').onclick = function () { window.kpAccClose('plAdm'); };
    if (!ov.__pl) { ov.__pl = true; ov.addEventListener('click', admClick); }
  }
  function admDev() {   // устройства мастера: отвязать может только владелец сервиса
    if (A.was !== 'master' || !A.dev) return '<div class="pl-grp">Устройства</div><p class="pl-s pl-dev-n">Один компьютер и один телефон — привяжутся сами при первом входе.</p>';
    return '<div class="pl-grp">Устройства</div>' + devRows(A.dev, function (d, k) { return d ? '<button type="button" class="btn btn-ghost btn-sm" data-pl-un="' + k + '">Отвязать</button>' : ''; }) +
      '<p class="pl-s pl-dev-n">Замен за 30 дней: ' + (+A.dev.swaps || 0) + ', из них возвратов прежнего: ' + (+A.dev.backs || 0) + (A.dev.denied ? '. Пытались войти с других устройств: ' + A.dev.denied : '') + '.</p>';
  }
  async function admUnbind(k) {
    var r = await sb.rpc('kp_admin_device_reset', Object.assign(rpcAuthParams(), {p_company: A.company, p_kind: k})), d = r && r.data;
    if (!r || r.error || !d || d.ok === false) { admErr((d && d.message) || 'Не удалось отвязать'); return; }
    A.dev = d.devices; admDraw(); note(DNAME[k] + ' отвязан — место займёт следующий вход');
  }
  function admErr(t) { var e = document.querySelector('#plAdm .acc-err'); if (e) { e.textContent = t || ''; e.hidden = !t; } }
  function admClick(e) {
    var b = e.target.closest && e.target.closest('button'); if (!b || !A) return;
    if (b.hasAttribute('data-pl-plan')) {
      var p = b.getAttribute('data-pl-plan'); if (p === A.plan) return;
      if (p === 'master' && A.staff.length) {
        admSub('<div class="acc-t">Нельзя перевести на тариф «Мастер»</div><p class="acc-s">У компании ' + A.staff.length + ' ' +
          plural(A.staff.length, 'сотрудник', 'сотрудника', 'сотрудников') + ' — а на тарифе «Мастер» сотрудников нет. Сначала компания удаляет сотрудников (их входы перестанут работать).</p>' +
          staffList(A.staff) + '<div class="acc-acts acc-end"><button type="button" class="btn btn-primary" data-pl-back>Понятно</button></div>');
        return;
      }
      A.plan = p;
      if (p === 'company') MODS.forEach(function (m) { if (MM.indexOf(m) < 0) A.mods[m] = true; });
      admDraw(); return;
    }
    if (b.hasAttribute('data-pl-sw')) {
      var m = b.getAttribute('data-pl-sw'), v = !admOn(m);
      A.mods[m] = v;
      if (A.plan === 'company') {
        if (v && NEED_DEALS.indexOf(m) > -1 && A.mods.deals === false) { A.mods.deals = true; note('Включили и «Сделки и канбан» — без них «' + NAME[m] + '» не работает'); }
        if (!v && m === 'deals') NEED_DEALS.forEach(function (x) { if (A.mods[x] !== false) { A.mods[x] = false; note('Выключили и «' + NAME[x] + '» — без сделок не работает'); } });
      }
      admDraw(); return;
    }
    if (b.hasAttribute('data-pl-un')) {   // второе нажатие подтверждает
      if (!b.__sure) { b.__sure = true; b.textContent = 'Точно отвязать?'; return; }
      b.disabled = true; admUnbind(b.getAttribute('data-pl-un')); return;
    }
    if (b.hasAttribute('data-pl-x')) { window.kpAccClose('plAdm'); return; }
    if (b.hasAttribute('data-pl-back')) { admDraw(); return; }
    if (b.hasAttribute('data-pl-save')) { admSave(false, b); return; }
    if (b.hasAttribute('data-pl-force')) { admSave(true, b); }
  }
  function staffList(s) {
    var RL = {admin: 'Администратор', manager: 'Менеджер', master: 'Мастер', accountant: 'Бухгалтер', warehouse: 'Склад', director: 'Директор'};
    return '<div class="pl-staff">' + s.map(function (x) { return '<div><b>' + esc(x.name) + '</b><span>' + esc(RL[x.role] || x.role) + '</span></div>'; }).join('') + '</div>';
  }
  function admSub(html) { var ov = $('plAdm'); if (ov) ov.querySelector('.acc-dlg').innerHTML = '<button type="button" class="acc-x" aria-label="Закрыть">×</button>' + html; ov.querySelector('.acc-x').onclick = function () { window.kpAccClose('plAdm'); }; }
  async function admSave(force, btn) {
    btn.disabled = true; admErr('');
    var mods = {};
    MODS.forEach(function (m) { if (A.plan === 'company' || MM.indexOf(m) > -1) mods[m] = admOn(m); });
    var r = await sb.rpc('kp_admin_plan_set', Object.assign(rpcAuthParams(), {p_company: A.company, p_plan: A.plan, p_mods: mods, p_force: !!force}));
    btn.disabled = false;
    var d = r && r.data;
    if (d && d.code === 'roles') {
      var names = d.staff.map(function (x) { return x.role === 'accountant' ? 'fin' : 'stock'; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (x) { return '«' + NAME[x] + '»'; });
      admSub('<div class="acc-t">Выключить ' + names.join(' и ') + '?</div><p class="acc-s">Эти сотрудники работают в разделе по роли. Пока раздел выключен, они не смогут войти — увидят «Раздел вашей роли отключён, обратитесь к директору». Директору придёт уведомление.</p>' +
        staffList(d.staff) + '<div class="pl-ok-note">Данные раздела сохранятся — включите, и всё будет на месте.</div>' +
        '<div class="acc-acts acc-end"><button type="button" class="btn btn-ghost" data-pl-back>Отмена</button><button type="button" class="btn btn-primary" data-pl-force>Выключить</button></div>');
      return;
    }
    if (d && d.code === 'staff') { admErr(d.message); return; }
    if (!r || r.error || !d || d.ok === false) { admErr((d && d.message) || 'Не удалось сохранить'); return; }
    plans[String(A.company)] = A.plan; pills();
    window.kpAccClose('plAdm');
    note('Тариф и разделы сохранены ✓');
    if (typeof window.kpAccAdmReload === 'function') window.kpAccAdmReload();
  }

  /* ── подключение ── */
  function hook() {
    var ready = typeof window._applyUserData === 'function' && typeof window.kpPageAllowed === 'function' && window.sb;
    if (!ready) { setTimeout(hook, 300); return; }
    wrapRpc(); hookNav(); hookDash();
    if (!window._applyUserData.__kpPlan) {
      var ad = window._applyUserData;
      window._applyUserData = function (d) {
        fromCache();
        var r = ad.apply(this, arguments);
        if (d && d.plan) setPlan(d.plan);
        return r;
      };
      window._applyUserData.__kpPlan = true;
    }
    if (typeof window.loadAdminData === 'function' && !window.loadAdminData.__kpPlan) {
      var la = window.loadAdminData;
      window.loadAdminData = async function () { var r = await la.apply(this, arguments); loadPlans(); return r; };
      window.loadAdminData.__kpPlan = true;
    }
    if (typeof window.doLogout === 'function' && !window.doLogout.__kpPlan) {
      var lo = window.doLogout;
      window.doLogout = function () { P = null; DV = null; dvAt = 0; apply(); return lo.apply(this, arguments); };
      window.doLogout.__kpPlan = true;
    }
    fromCache(); hashGo();
  }
  hook();
  document.addEventListener('click', function (e) {   // окно выезда открыли — спрятать поле «Мастер» у тарифа «Мастер»
    if (e.target.closest && e.target.closest('[data-kp-click^="openScheduleModal"]')) setTimeout(schedTweak, 50);
  }, true);

  window.kpModOn = on;
  window.kpDeviceBusy = kpDeviceBusy;
  window.kpPlanIs = function (p) { return plan() === p; };
  window.kpPlanDash = simpleDash;
  window.kpPlanAdmin = kpPlanAdmin;
  window.kpPlanTariff = goTariff;
})();
