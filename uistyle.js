/* «Оформление» (решение владельца 18.12.2026, макет документы/макет_окно_оформление.html, migration_68).
   Каждый человек сам выбирает тему (светлая/тёмная) и вид иконок меню: 1 — линия, 2 — двухтоновые (по умолчанию),
   3 — цветные плашки (цвет группы). Выбор — в базе (kp_ui_get/kp_ui_set, на любом устройстве) и в localStorage
   (kpmaster-theme, kp_ic) — чтобы при загрузке страница сразу была в нужном виде (boot.js ставит класс kp-ic-N).
   Иконки меню рисует этот файл (ICO), группа раздела даёт цвет плашки (GRP — как GROUPS в navgroups.js).
   Новый раздел меню — добавить ему иконку в ICO и группу в GRP. LF. */
(function () {
  'use strict';
  var ICO = {
    dashboard: '<rect class="f" x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect class="f" x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    'new': '<path class="f" d="M12.5 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8.5L20 7.5V11"/><path d="M14 2v6h6"/><path d="M18.4 13.6a1.9 1.9 0 0 1 2.7 2.7L15.5 22H13v-2.5z"/>',
    deals: '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/><path class="f" stroke="none" d="M8.5 20.5 2 14 3 4h8l-3.8 3.8a1 1 0 0 0 0 1.4 1 1 0 0 0 1.4 0l1.7-1.7a3 3 0 0 1 4.2 0l3.9 3.9a1 1 0 0 1-3 3 1 1 0 0 1-3 3 1 1 0 0 1-3 3z"/>',
    kanban: '<rect class="f" x="3" y="3" width="18" height="18" rx="2.5"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
    history: '<path d="M14 2H6a2 2 0 0 0-2 2v5"/><path d="M14 2l6 6v12a2 2 0 0 1-2 2h-4"/><path d="M14 2v6h6"/><circle class="f" cx="8" cy="16" r="6"/><path d="M8 13.5V16l1.6 1.2"/>',
    contacts: '<rect class="f" x="3" y="4" width="18" height="18" rx="2.5"/><path d="M8 2v3M16 2v3"/><circle cx="12" cy="11.5" r="3"/><path d="M17 19a5 5 0 0 0-10 0"/>',
    tasks: '<path d="m3 6 2 2 4-4"/><path d="m3 13 2 2 4-4"/><path d="M13 6h8"/><path d="M13 13h8"/><path d="M13 20h8"/><rect class="f" x="3" y="18" width="4" height="4" rx="1"/>',
    chats: '<path class="f" d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>',
    calls: '<path class="f" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/><path d="M14.05 2a9 9 0 0 1 8 7.94"/><path d="M14.05 6A5 5 0 0 1 18 10"/>',
    schedule: '<rect class="f" x="3" y="4" width="18" height="18" rx="2.5"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" stroke-width="2.4"/>',
    master: '<path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path class="f" d="M14 6a6 6 0 0 1 6 6v3H4v-3a6 6 0 0 1 6-6"/><rect x="2" y="15" width="20" height="4" rx="1"/>',
    mysalary: '<path class="f" d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    service: '<path class="f" d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    accountant: '<rect class="f" x="4" y="2" width="16" height="20" rx="2.5"/><path d="M8 6h8"/><path d="M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M8 18h.01M12 18h.01" stroke-width="2.4"/><path d="M16 14v4"/>',
    analytics: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path class="f" stroke="none" d="M7 13l3-3 4 4 5-5v12H7z"/><path d="m7 13 3-3 4 4 5-5"/>',
    warehouse: '<path class="f" d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12M6 14h12"/><path d="M6 22V10h12v12"/>',
    catalog: '<path class="f" d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    employees: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle class="f" cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    files: '<path class="f" d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
    d3: '<path class="f" d="M12 2.5 21 7.3v9.4l-9 4.8-9-4.8V7.3z"/><path d="M3 7.3l9 4.9 9-4.9M12 12.2v9.3"/>',
    settings: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle class="f" cx="17" cy="17" r="3"/><circle class="f" cx="7" cy="7" r="3"/>',
    learn: '<path class="f" d="M21.42 10.92a1 1 0 0 0-.02-1.84L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.83l8.57 3.91a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    journal: '<path class="f" d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5"/><path d="M10 6h8v4h-8z"/>',
    about: '<circle class="f" cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01" stroke-width="2.4"/>',
    admin: '<path class="f" d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.67a1 1 0 0 0 1.52-.3z"/><path d="M5 21h14"/>'
  };
  var GRP = {
    dashboard: 'sales', 'new': 'sales', deals: 'sales', kanban: 'sales', history: 'sales', contacts: 'sales', tasks: 'sales',
    chats: 'comm', calls: 'comm',
    schedule: 'work', master: 'work', mysalary: 'work', service: 'work', d3: 'work',
    accountant: 'money', analytics: 'money',
    warehouse: 'stock', catalog: 'stock'
  };
  // значки карточек «Настроек» (решение владельца 21.12.2026, макет документы/макет_шапки_разделов.html):
  // у карточки со своим разделом меню — его значок и цвет группы, у остальных — свои в том же стиле
  var SET_ICO = {
    company: '<path class="f" d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4M10 10h4M10 14h4M10 18h4"/>',
    style: '<path class="f" d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".6"/><circle cx="17.5" cy="10.5" r=".6"/><circle cx="6.5" cy="12.5" r=".6"/><circle cx="8.5" cy="7.5" r=".6"/>',
    sign: '<path d="m15 5 4 4"/><path class="f" d="M21.17 6.81a1 1 0 0 0-3.99-3.98L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>',
    contract: '<path class="f" d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h6"/><path d="M8 13h8M8 17h5"/>',
    supply: '<path class="f" d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h4"/><path d="M14 2v5h6v3"/><path d="M8 13h3"/><path d="m17 13 4 2v4l-4 2-4-2v-4z"/><path d="m13 15 4 2 4-2M17 17v4"/>',
    fields: '<rect class="f" x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/>',
    site: '<circle class="f" cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    move: '<path class="f" d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M8 13.5h8"/><path d="m13 10.5 3 3-3 3"/>',
    c1: '<path d="M12 22v-5"/><path d="M9 8V2M15 8V2"/><path class="f" d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>'
  };
  // начало названия карточки → [значок, группа]
  var SET_CARDS = [['Компания', 'company', 'company'], ['Логотип и стиль', 'style', 'company'], ['Подпись и печать', 'sign', 'company'],
    ['Шаблон договора на монтаж', 'contract', 'company'], ['Шаблон договора поставки', 'supply', 'company'], ['Стадии сделки', 'kanban', 'sales'],
    ['Свои поля', 'fields', 'sales'], ['Диск компании', 'files', 'company'], ['Приём заявок', 'site', 'sales'], ['Телефония', 'calls', 'comm'],
    ['Чаты', 'chats', 'comm'], ['Связь с 1С', 'c1', 'money'], ['Перенос данных', 'move', 'company'], ['Журнал действий', 'history', 'company'], ['Оплата и налог', 'accountant', 'money'],
    ['ТО и гарантия', 'service', 'work'], ['Прайс', 'catalog', 'stock']];
  // кабинет «Админ»: значки карточек, у которых своего нет
  var ADM_ICO = {
    news: '<path class="f" d="m3 11 18-6v14L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    err: '<path class="f" d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'
  };
  var ADM_CARDS = [['Заявки', 'site', 'sales'], ['Обращения в поддержку', 'chats', 'comm'], ['Оплаты', 'accountant', 'money'], ['Обучение', 'learn', 'company'],
    ['Новости', 'news', 'comm'], ['Климат-журнал', 'journal', 'company'], ['Журнал ошибок', 'err', 'work']];
  var DEF_IC = 2;

  function svg(p) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>'; }
  // значок раздела для других окон (plan.js — «Ваш тариф», «Тариф и разделы»)
  window.kpUiIco = function (k) { return {svg: svg(ICO[k] || SET_ICO[k] || ''), grp: GRP[k] || (k === 'site' ? 'sales' : k === 'c1' ? 'money' : 'company')}; };
  function getIc() { var v = parseInt(localStorage.getItem('kp_ic'), 10); return v >= 1 && v <= 3 ? v : DEF_IC; }
  function getTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }

  function setIc(v) {
    var h = document.documentElement;
    h.classList.remove('kp-ic-1', 'kp-ic-2', 'kp-ic-3');
    h.classList.add('kp-ic-' + v);
    try { localStorage.setItem('kp_ic', String(v)); } catch (e) {}
  }
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('kpmaster-theme', t); } catch (e) {}
    // графики «Главной» и «Аналитики» берут цвета темы при отрисовке
    var pg = document.querySelector('.page.active'), id = pg ? pg.id : '';
    if (id === 'page-dashboard' && typeof window.renderDashboard === 'function') { try { window.renderDashboard(); } catch (e) {} }
    if (id === 'page-analytics' && typeof window.renderAnalyticsPage === 'function') { try { window.renderAnalyticsPage(); } catch (e) {} }
  }

  /* иконки в меню: заменяем старый значок раздела на новый (один раз) */
  function decorate() {
    var nav = document.querySelector('.sidebar-nav');
    if (!nav) return;
    Array.prototype.forEach.call(nav.querySelectorAll('.sidebar-nav-item[data-page]'), function (b) {
      var p = b.getAttribute('data-page');
      if (!ICO[p] || b.querySelector('.kp-ni')) return;
      var old = b.querySelector(':scope > svg');
      var s = document.createElement('span');
      s.className = 'kp-ni g-' + (GRP[p] || 'company');
      s.innerHTML = svg(ICO[p]);
      if (old) b.replaceChild(s, old); else b.insertBefore(s, b.firstChild);
    });
  }

  /* шапки разделов: тот же значок, что в меню (решение владельца 21.12.2026) */
  function heads() {
    Array.prototype.forEach.call(document.querySelectorAll('.page[id^="page-"] .page-header'), function (h) {
      var pg = h.closest('.page'), key = pg && pg.id.slice(5), t = h.querySelector('.page-header-title');
      if (!t || !ICO[key] || h.querySelector('.kp-ph')) return;
      var old = t.querySelector('svg'); if (old) old.remove();
      var sub = h.querySelector('.page-header-sub');
      var row = document.createElement('div'); row.className = 'kp-ph';
      var ic = document.createElement('span'); ic.className = 'kp-hi g-' + (GRP[key] || 'company'); ic.innerHTML = svg(ICO[key]);
      var tx = document.createElement('div'); tx.className = 'kp-ph-tx';
      t.parentNode.insertBefore(row, t);
      row.appendChild(ic); row.appendChild(tx); tx.appendChild(t);
      if (sub && sub.parentNode === row.parentNode) tx.appendChild(sub);
      h.classList.add('kp-ph-on');
    });
  }
  /* значки карточек: один стиль и размер по всей программе, цвет группы раздела */
  function cards() {
    Array.prototype.forEach.call(document.querySelectorAll('#page-admin .card-title'), function (t) {
      if (t.querySelector('.icon')) return;
      var tt = (t.textContent || '').trim(), m = ADM_CARDS.filter(function (c) { return tt.indexOf(c[0]) === 0; })[0];
      if (!m) return;
      var i = document.createElement('span'); i.className = 'icon kp-ci g-' + m[2];
      i.innerHTML = svg(ICO[m[1]] || SET_ICO[m[1]] || ADM_ICO[m[1]]);
      t.insertBefore(i, t.firstChild);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.card-title > .icon:not(.kp-ci)'), function (i) {
      var pg = i.closest('.page'), key = pg ? pg.id.slice(5) : '', grp = GRP[key] || 'company';
      if (key === 'settings') {
        var tt = (i.parentNode.textContent || '').trim();
        var m = SET_CARDS.filter(function (c) { return tt.indexOf(c[0]) === 0; })[0];
        if (m) { i.innerHTML = svg(ICO[m[1]] || SET_ICO[m[1]]); grp = m[2]; }
      }
      i.classList.add('kp-ci', 'g-' + grp);
    });
  }
  var _dq = 0;
  function deco() { if (_dq) return; _dq = requestAnimationFrame(function () { _dq = 0; heads(); cards(); }); }

  /* сервер */
  function api(fn, args) {
    if (!window.sb || !window.currentKeyId || typeof rpcAuthParams !== 'function') return Promise.resolve(null);
    return sb.rpc(fn, Object.assign(rpcAuthParams(), args || {})).then(function (r) { return r && r.data; }).catch(function () { return null; });
  }
  function load() {
    api('kp_ui_get').then(function (d) {
      var u = d && d.ok !== false && d.ui;
      if (!u) return;
      if (u.theme === 'light' || u.theme === 'dark') { if (u.theme !== getTheme()) setTheme(u.theme); }
      if (u.ic >= 1 && u.ic <= 3) setIc(u.ic);
      paint();
    });
  }
  function save(part) {
    api('kp_ui_set', { p_ui: part }).then(function (d) {
      if (d && d.ok === false && typeof toast === 'function') toast(d.message || 'Не удалось сохранить оформление', 'error');
    });
  }

  /* окно «Оформление» */
  var SAMPLE = [['sales', 'deals'], ['comm', 'chats'], ['work', 'schedule'], ['money', 'accountant']];
  function sample(v) {
    return '<div class="kp-ap-smp kp-ap-s' + v + '">' + SAMPLE.map(function (k) {
      return '<span class="kp-ni g-' + k[0] + '">' + svg(ICO[k[1]]) + '</span>';
    }).join('') + '</div>';
  }
  function themeSmp(t) {
    return '<div class="kp-ap-th kp-ap-th-' + t + '"><div class="a"><i></i><i></i><i></i><i></i></div><div class="b"><i></i><i></i></div></div>';
  }
  function opt(kind, val, inner, name, sub, tag) {
    return '<button type="button" class="kp-ap-opt" data-k="' + kind + '" data-v="' + val + '" data-kp-click="kpAppearSet(\'' + kind + '\',\'' + val + '\')">' +
      '<span class="kp-ap-ok">✓</span>' + inner +
      '<span class="kp-ap-txt"><span class="kp-ap-name">' + name + '</span>' + (tag ? '<span class="kp-ap-tag">' + tag + '</span>' : '') +
      (sub ? '<span class="kp-ap-sub">' + sub + '</span>' : '') + '</span></button>';
  }
  function build() {
    var ov = document.createElement('div');
    ov.className = 'kp-ap-ov'; ov.id = 'kpAppear'; ov.hidden = true;
    ov.setAttribute('data-kp-click', 'if(event.target===this)kpAppearClose()');
    ov.innerHTML = '<div class="kp-ap-box" role="dialog" aria-label="Оформление">' +
      '<div class="kp-ap-head"><div class="kp-ap-title">Оформление</div><button type="button" class="kp-ap-x" aria-label="Закрыть" data-kp-click="kpAppearClose()">✕</button></div>' +
      '<div class="kp-ap-body">' +
        '<div class="kp-ap-lbl">Тема</div><div class="kp-ap-grid kp-ap-two">' +
          opt('theme', 'light', themeSmp('l'), 'Светлая') + opt('theme', 'dark', themeSmp('d'), 'Тёмная') +
        '</div>' +
        '<div class="kp-ap-lbl">Иконки меню</div><div class="kp-ap-grid kp-ap-three">' +
          opt('ic', '1', sample(1), 'Линия', 'Строго и спокойно') +
          opt('ic', '2', sample(2), 'Двухтоновые', 'С лёгкой заливкой', 'по умолчанию') +
          opt('ic', '3', sample(3), 'Цветные плашки', 'Свой цвет у группы') +
        '</div>' +
      '</div>' +
      '<div class="kp-ap-foot"><div class="kp-ap-note">Видно только вам. Сохраняется для всех ваших устройств.</div>' +
      '<button type="button" class="btn btn-primary" data-kp-click="kpAppearClose()">Готово</button></div></div>';
    document.body.appendChild(ov);
    return ov;
  }
  function paint() {
    var ov = document.getElementById('kpAppear');
    if (!ov) return;
    var cur = { theme: getTheme(), ic: String(getIc()) };
    Array.prototype.forEach.call(ov.querySelectorAll('.kp-ap-opt'), function (o) {
      var on = cur[o.getAttribute('data-k')] === o.getAttribute('data-v');
      o.classList.toggle('sel', on);
      o.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  window.kpAppearOpen = function () {
    var m = document.getElementById('sidebarProfileMenu'); if (m) m.style.display = 'none';
    var ov = document.getElementById('kpAppear') || build();
    paint();
    ov.hidden = false;
    document.addEventListener('keydown', esc);
  };
  window.kpAppearClose = function () {
    var ov = document.getElementById('kpAppear'); if (ov) ov.hidden = true;
    document.removeEventListener('keydown', esc);
  };
  function esc(e) { if (e.key === 'Escape') window.kpAppearClose(); }
  window.kpAppearSet = function (kind, val) {
    if (kind === 'theme' && (val === 'light' || val === 'dark')) {
      if (val !== getTheme()) setTheme(val);
      save({ theme: val });
    } else if (kind === 'ic' && /^[123]$/.test(val)) {
      setIc(+val);
      save({ ic: +val });
    }
    paint();
  };

  /* после входа — выбор человека из базы; старый переключатель темы тоже сохраняет выбор */
  function hook() {
    if (typeof window.showApp === 'function' && !window.showApp.__kpUi) {
      var orig = window.showApp;
      window.showApp = function () { var r = orig.apply(this, arguments); decorate(); load(); return r; };
      window.showApp.__kpUi = true;
    }
    if (typeof window.toggleTheme === 'function' && !window.toggleTheme.__kpUi) {
      var tt = window.toggleTheme;
      window.toggleTheme = function () { var r = tt.apply(this, arguments); save({ theme: getTheme() }); return r; };
      window.toggleTheme.__kpUi = true;
    }
  }

  function init() {
    setIc(getIc());
    decorate();
    hook();
    var nav = document.querySelector('.sidebar-nav');
    if (nav && window.MutationObserver) new MutationObserver(decorate).observe(nav, { childList: true });
    deco();
    if (window.MutationObserver) new MutationObserver(deco).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
