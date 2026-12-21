/* Пробный доступ и продление по заявке (пункт 30, migration_70, решение владельца 21.12.2026;
   макет документы/макет_заявки_доступ.html).
   • Сайт: kpAccessOpen('trial'|'renew', тариф) — окно заявки: ИНН или название с подсказками (приёмник /access/party,
     DaData; ключ только на сервере), имя, телефон и почта (обязательно), согласие. Отправка — /access/request.
   • Программа: kpRenewOpen() — «Продлить доступ» (директор и администратор): срок из тарифов кабинета, телефон, почта.
     Кнопки: счётчик дней, полоса «доступ заканчивается», полоса «только чтение» (news.js), «О сервисе».
   • Кабинет владельца сервиса: карточка «Заявки» — статусы, заметка, «Выдать доступ» (ключ и готовое сообщение
     для клиента), «Продлить» (заполняет форму «Оплаты»). Ссылки на Telegram-бота на сайте больше нет. */
(function () {
  'use strict';
  var API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://localhost:8787' : 'https://api.kpmaster.online';
  var TARIFF = {'1m': '1 месяц', '3m': '3 месяца', '6m': '6 месяцев', '12m': '12 месяцев', big: 'Больше 10 сотрудников'};
  var MONTHS = {'1m': 1, '3m': 3, '6m': 6, '12m': 12};

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function $(id) { return document.getElementById(id); }
  function note(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function dRu(s) { if (!s) return '—'; var d = new Date(s); return isNaN(d) ? '—' : d.toLocaleDateString('ru-RU'); }
  function dtRu(s) {
    var d = new Date(s); if (isNaN(d)) return '';
    return d.toLocaleDateString('ru-RU', {day: '2-digit', month: '2-digit'}) + ' ' + d.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
  }
  function rub(n) { return Math.round(Number(n) || 0).toLocaleString('ru-RU') + ' ₽'; }
  function ico(n, s) { return typeof kpIco === 'function' ? kpIco(n, s || 16) : ''; }
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

  /* ── окно ── */
  function dlg(id, html, wide) {
    close(id);
    var ov = document.createElement('div');
    ov.className = 'acc-ov'; ov.id = id;
    ov.innerHTML = '<div class="acc-dlg' + (wide ? ' acc-wide' : '') + '" role="dialog" aria-modal="true">' +
      '<button type="button" class="acc-x" aria-label="Закрыть">×</button>' + html + '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(id); });
    ov.querySelector('.acc-x').addEventListener('click', function () { close(id); });
    document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(id); document.removeEventListener('keydown', k); } });
    document.body.classList.add('acc-lock');
    return ov;
  }
  function close(id) {
    var o = $(id); if (o) o.remove();
    if (!document.querySelector('.acc-ov')) document.body.classList.remove('acc-lock');
  }
  function okView(ov, title, text) {
    ov.querySelector('.acc-dlg').innerHTML = '<div class="acc-ok"><div class="acc-ok-ic">' + CHECK + '</div>' +
      '<div class="acc-t">' + esc(title) + '</div><p class="acc-s">' + esc(text) + '</p>' +
      '<button type="button" class="btn btn-ghost acc-full" data-acc="close">Закрыть</button></div>';
    ov.querySelector('[data-acc="close"]').addEventListener('click', function () { close(ov.id); });
  }
  function err(ov, t) { var e = ov.querySelector('.acc-err'); if (e) { e.textContent = t || ''; e.hidden = !t; } }

  /* ══════════ Заявка с сайта ══════════ */
  var org = null, items = [], sel = -1, timer = 0, reqNo = 0, openedAt = 0;

  function kpAccessOpen(kind, tariff) {
    kind = kind === 'renew' ? 'renew' : 'trial';
    org = null; items = []; sel = -1; openedAt = Date.now();
    var renew = kind === 'renew';
    var ov = dlg('accDlg',
      '<div class="acc-t">' + (renew ? 'Продление доступа' : 'Пробный доступ к CRM') + '</div>' +
      '<p class="acc-s">' + (renew ? 'Доступ закончился? Оставьте данные компании — мы свяжемся с вами и продлим доступ.'
        : 'Оставьте данные компании — мы свяжемся с вами и откроем доступ.') + '</p>' +
      '<form class="acc-form" novalidate autocomplete="on">' +
      '<div class="acc-f acc-org-f"><label for="accQ">ИНН или название компании <i>*</i></label>' +
        '<input id="accQ" maxlength="120" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="accList" placeholder="Например, 7701234567">' +
        '<div class="corg-list" id="accList" role="listbox" hidden></div>' +
        '<div class="acc-hint" id="accHint">Выберите фирму из списка — реквизиты подставятся сами.</div></div>' +
      '<div class="acc-org" id="accOrg" hidden></div>' +
      '<div class="acc-f" id="accNameF" hidden><label for="accName">Название компании <i>*</i></label><input id="accName" maxlength="200" placeholder="ООО «…» или ИП …"></div>' +
      '<div class="acc-row">' +
        '<div class="acc-f"><label for="accContact">Как к вам обращаться <i>*</i></label><input id="accContact" maxlength="80" autocomplete="name"></div>' +
        '<div class="acc-f"><label for="accStaff">Сотрудников в компании</label><select id="accStaff"><option value="">—</option><option>до 5</option><option>6–10</option><option>больше 10</option></select></div>' +
      '</div>' +
      '<div class="acc-row">' +
        '<div class="acc-f"><label for="accPhone">Телефон <i>*</i></label><input id="accPhone" type="tel" maxlength="30" autocomplete="tel" placeholder="+7"></div>' +
        '<div class="acc-f"><label for="accEmail">Почта <i>*</i></label><input id="accEmail" type="email" maxlength="120" autocomplete="email"></div>' +
      '</div>' +
      '<div class="acc-f"><label for="accComment">Комментарий</label><textarea id="accComment" maxlength="1000" rows="2" placeholder="' +
        (renew ? 'Например, на какой срок продлить' : 'Например, сколько бригад, чем сейчас пользуетесь') + '"></textarea></div>' +
      '<div class="acc-hp" aria-hidden="true"><label>Сайт<input id="accHp" tabindex="-1" autocomplete="off"></label></div>' +
      '<label class="acc-chk ch-check"><input type="checkbox" id="accConsent"><span>Согласен на обработку персональных данных по <a href="./privacy.html" target="_blank" rel="noopener">политике конфиденциальности</a></span></label>' +
      '<div class="acc-err" hidden></div>' +
      '<button type="submit" class="btn btn-primary acc-full" id="accSend">Отправить заявку</button>' +
      '</form>');
    if (tariff === 'big') $('accStaff').value = 'больше 10';
    ov.dataset.kind = kind; ov.dataset.tariff = TARIFF[tariff] ? tariff : '';
    var q = $('accQ');
    q.addEventListener('input', function () { org = null; $('accOrg').hidden = true; schedule(q.value); });
    q.addEventListener('keydown', keys);
    q.addEventListener('blur', function () { setTimeout(function () { show(false); manual(); }, 150); });
    ov.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); send(ov); });
    setTimeout(function () { q.focus(); }, 30);
  }

  function manual() {   // фирму не выбрали: ИНН цифрами — нужно название отдельно
    var v = ($('accQ') || {}).value || '';
    var f = $('accNameF'); if (!f) return;
    f.hidden = !!org || !/^\d{10}(\d{2})?$/.test(v.replace(/\s/g, ''));
  }
  function hint(t, bad) {
    var h = $('accHint'); if (!h) return;
    h.hidden = !!org && !t;
    h.textContent = t || 'Выберите фирму из списка — реквизиты подставятся сами.';
    h.classList.toggle('bad', !!bad);
  }
  function schedule(text) {
    clearTimeout(timer);
    var t = String(text || '').trim();
    if (t.length < 3) { items = []; show(false); hint(''); manual(); return; }
    timer = setTimeout(function () { lookup(t); }, 400);
  }
  async function lookup(t) {
    var my = ++reqNo, res = null;
    hint('Ищем…');
    try {
      var r = await fetch(API + '/access/party', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({query: t})});
      res = await r.json();
    } catch (e) { res = {ok: false}; }
    if (my !== reqNo || !$('accQ')) return;
    var dg = /^\d+$/.test(t.replace(/\s/g, ''));
    var miss = function (a) { return a + (dg ? ' — впишите название компании ниже.' : ' — заявка уйдёт с этим названием.'); };
    if (!res || !res.ok) { items = []; show(false); hint(miss('Поиск сейчас недоступен'), true); manual(); return; }
    items = res.items || []; sel = -1;
    if (!items.length) { show(false); hint(miss('Не нашли в справочнике'), true); manual(); return; }
    hint(''); render(); show(true);
  }
  function render() {
    var list = $('accList'); if (!list) return;
    list.innerHTML = items.map(function (it, i) {
      return '<div class="corg-item' + (i === sel ? ' on' : '') + '" role="option" data-i="' + i + '">' +
        '<div class="corg-item-n">' + esc(it.name) + '</div>' +
        '<div class="corg-item-s">' + esc([it.inn ? 'ИНН ' + it.inn : '', it.city || ''].filter(Boolean).join(' · ')) + '</div></div>';
    }).join('');
    list.querySelectorAll('.corg-item').forEach(function (el) {
      el.addEventListener('pointerdown', function (e) { e.preventDefault(); pick(+el.getAttribute('data-i')); });
    });
  }
  function show(on) {
    var list = $('accList'), q = $('accQ'); if (!list) return;
    list.hidden = !(on && items.length);
    q.setAttribute('aria-expanded', list.hidden ? 'false' : 'true');
  }
  function keys(e) {
    var list = $('accList'); if (!list || list.hidden) return;
    if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter' && sel >= 0) { pick(sel); e.preventDefault(); }
    else if (e.key === 'Escape') { show(false); e.stopPropagation(); }
  }
  function pick(i) {
    var it = items[i]; if (!it) return;
    org = it; show(false); hint('');
    $('accQ').value = it.inn || it.name;
    var o = $('accOrg');
    o.innerHTML = CHECK + '<div><b>' + esc(it.name) + '</b><span>' +
      esc([it.city, it.boss ? (it.post ? it.post.toLowerCase() + ' ' : '') + it.boss : ''].filter(Boolean).join(' · ')) + '</span></div>';
    o.hidden = false; manual();
    if (!$('accContact').value && it.boss && it.type === 'ip') $('accContact').value = String(it.boss).split(' ')[1] || '';
    $('accContact').focus();
  }

  async function send(ov) {
    var q = $('accQ').value.trim(), nm = ($('accName').value || '').trim();
    var digits = q.replace(/\s/g, '');
    var p = {kind: ov.dataset.kind, contact: $('accContact').value.trim(), phone: $('accPhone').value.trim(), email: $('accEmail').value.trim(),
      staff: $('accStaff').value, comment: $('accComment').value.trim(), consent: $('accConsent').checked, hp: $('accHp').value,
      t: Date.now() - openedAt};
    if (ov.dataset.tariff) { p.tariff = TARIFF[ov.dataset.tariff]; if (MONTHS[ov.dataset.tariff]) p.months = MONTHS[ov.dataset.tariff]; }
    if (org) { Object.assign(p, {org: org.name, inn: org.inn, kpp: org.kpp, ogrn: org.ogrn, city: org.city, addr: org.addr, boss: org.boss}); }
    else if (/^\d{10}(\d{2})?$/.test(digits)) { p.inn = digits; p.org = nm; }
    else p.org = q;
    var bad = !p.org || p.org.length < 2 ? ['Укажите компанию', /^\d+$/.test(digits) && !org ? 'accName' : 'accQ']
      : !p.contact ? ['Как к вам обращаться?', 'accContact']
      : p.phone.replace(/\D/g, '').length < 10 ? ['Проверьте телефон', 'accPhone']
      : !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(p.email) ? ['Проверьте почту', 'accEmail']
      : !p.consent ? ['Нужно согласие на обработку персональных данных', 'accConsent'] : null;
    if (bad) { err(ov, bad[0]); var el = $(bad[1]); if (el) el.focus(); return; }
    err(ov, '');
    var b = $('accSend'); b.disabled = true; b.textContent = 'Отправляем…';
    var res = null;
    try {
      var r = await fetch(API + '/access/request', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(p)});
      res = await r.json();
    } catch (e) { res = {ok: false, message: 'Нет связи. Проверьте интернет и отправьте ещё раз.'}; }
    if (!$('accSend')) return;
    if (res && res.ok) { okView(ov, 'Заявка отправлена', 'Спасибо! Мы с вами свяжемся.'); return; }
    b.disabled = false; b.textContent = 'Отправить заявку';
    err(ov, (res && res.message) || 'Не удалось отправить. Попробуйте ещё раз.');
  }

  /* ══════════ Продление из программы ══════════ */
  function boss() {
    if (!window.currentKeyData || currentKeyData.is_admin || window.kpSupportMode) return false;
    var e = window.currentEmployeeData;
    return !e || e.role === 'admin';
  }

  async function kpRenewOpen() {
    if (!boss()) { note('Продлить доступ может директор', 'error'); return; }
    var ov = dlg('accRenew', '<div class="acc-t">Продлить доступ</div><p class="acc-s">Загрузка…</p>');
    var r = await sb.rpc('kp_access_renew_state', rpcAuthParams());
    if (!$('accRenew')) return;
    var d = (r && r.data) || {};
    var tf = (d.tariffs || []).filter(function (t) { return t && t.name; });
    var s = window.settings || {};
    var name = s.company || currentKeyData.master_name || '';
    var exp = currentKeyData.expires_at;
    ov.querySelector('.acc-dlg').innerHTML = '<button type="button" class="acc-x" aria-label="Закрыть">×</button>' +
      '<div class="acc-t">Продлить доступ</div>' +
      '<p class="acc-s">' + esc(name) + (exp ? ' · доступ до ' + dRu(exp) : '') + '</p>' +
      (d.open ? '<div class="acc-note">Заявка уже отправлена ' + dRu(d.at) + ' — мы с вами свяжемся. Можно отправить ещё раз с другими данными.</div>' : '') +
      '<div class="acc-f"><label>Срок</label><div class="acc-seg" id="accTerm">' +
        tf.map(function (t, i) {
          return '<button type="button" data-i="' + i + '"' + ((d.tariff ? d.tariff === t.name : i === 0) ? ' class="on"' : '') + '>' + esc(t.name) + '<small>' + rub(t.amount) + '</small></button>';
        }).join('') +
        '<button type="button" data-i="big"' + (d.tariff === TARIFF.big ? ' class="on"' : '') + '>Больше 10 сотрудников<small>индивидуально</small></button>' +
      '</div></div>' +
      '<div class="acc-row">' +
        '<div class="acc-f"><label for="accRPhone">Телефон для связи <i>*</i></label><input id="accRPhone" type="tel" maxlength="30" autocomplete="tel"></div>' +
        '<div class="acc-f"><label for="accREmail">Почта</label><input id="accREmail" type="email" maxlength="120" autocomplete="email"></div>' +
      '</div>' +
      '<div class="acc-f"><label for="accRComment">Комментарий</label><textarea id="accRComment" maxlength="1000" rows="2"></textarea></div>' +
      '<div class="acc-err" hidden></div>' +
      '<button type="button" class="btn btn-primary acc-full" id="accRSend">Отправить заявку</button>' +
      '<p class="acc-hint acc-after">Мы пришлём счёт и продлим доступ после оплаты.</p>';
    ov.querySelector('.acc-x').addEventListener('click', function () { close('accRenew'); });
    var seg = $('accTerm');
    if (!seg.querySelector('.on')) { var f0 = seg.querySelector('button'); if (f0) f0.classList.add('on'); }
    seg.addEventListener('click', function (e) {
      var bt = e.target.closest('button'); if (!bt) return;
      seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === bt); });
    });
    $('accRPhone').value = s.phone || '';
    $('accREmail').value = s.email || '';
    $('accRSend').addEventListener('click', async function () {
      var on = seg.querySelector('.on'), i = on ? on.getAttribute('data-i') : '';
      var t = i === 'big' ? {name: TARIFF.big} : tf[+i] || {};
      var p = {tariff: t.name || '', months: t.months || null, phone: $('accRPhone').value.trim(), email: $('accREmail').value.trim(),
        comment: $('accRComment').value.trim(), contact: window.currentEmployeeData ? currentEmployeeData.name : ''};
      if (p.phone.replace(/\D/g, '').length < 10) { err(ov, 'Проверьте телефон'); $('accRPhone').focus(); return; }
      if (p.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(p.email)) { err(ov, 'Проверьте почту'); $('accREmail').focus(); return; }
      err(ov, '');
      var b = $('accRSend'); b.disabled = true; b.textContent = 'Отправляем…';
      var res = await sb.rpc('kp_access_renew', Object.assign(rpcAuthParams(), {p: p}));
      if (!$('accRSend')) return;
      if (res && !res.error && res.data && res.data.ok) { okView(ov, 'Заявка отправлена', 'Спасибо! Мы с вами свяжемся.'); renewBar(); return; }
      b.disabled = false; b.textContent = 'Отправить заявку';
      err(ov, (res && res.data && res.data.message) || 'Не удалось отправить. Попробуйте ещё раз.');
    });
  }

  // полоса «доступ заканчивается» — за 7 дней и меньше (после конца оплаты свою полосу показывает news.js)
  function renewBar() {
    var host = document.querySelector('.page.active'), old = $('accRenewBar');
    var dl = window.currentKeyData && typeof daysLeft === 'function' ? daysLeft(currentKeyData.expires_at) : 99;
    var hide = false; try { hide = sessionStorage.getItem('kp_renew_bar') === new Date().toDateString(); } catch (e) {}
    if (!host || !boss() || dl > 7 || dl <= 0 || hide || $('roBanner')) { if (old) old.remove(); return; }
    var h = '<div class="ob-banner acc-renew-bar" id="accRenewBar"><span>Доступ заканчивается через <b>' + dl + ' ' + dayWord(dl) +
      '</b> — ' + dRu(currentKeyData.expires_at) + '</span><span class="lead-btns" style="margin:0">' +
      '<button type="button" class="btn btn-primary btn-sm" data-acc-bar="go">Продлить доступ</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-acc-bar="x" aria-label="Скрыть до завтра">✕</button></span></div>';
    if (!old || old.parentNode !== host) { if (old) old.remove(); host.insertAdjacentHTML('afterbegin', h); }
  }
  function dayWord(n) { var m = n % 10, c = n % 100; return (m === 1 && c !== 11) ? 'день' : (m >= 2 && m <= 4 && (c < 10 || c >= 20)) ? 'дня' : 'дней'; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-acc-bar]'); if (!b) return;
    if (b.getAttribute('data-acc-bar') === 'go') kpRenewOpen();
    else { try { sessionStorage.setItem('kp_renew_bar', new Date().toDateString()); } catch (er) {} var x = $('accRenewBar'); if (x) x.remove(); }
  });

  function decorate() {
    var dc = $('daysCounter');
    if (dc && !dc.__acc) {
      dc.__acc = true;
      dc.addEventListener('click', function () { if (boss()) kpRenewOpen(); });
    }
    if (dc) { dc.classList.toggle('acc-click', boss()); dc.title = boss() ? 'Продлить доступ' : ''; }
    var ab = $('accAboutRenew'); if (ab) ab.hidden = !boss();
    var an = $('accAboutNote'); if (an) an.hidden = boss();
    renewBar();
  }

  /* ══════════ Кабинет: «Заявки» ══════════ */
  var A = {items: [], tab: 'new', open: null, loaded: false};
  var ST = {new: ['Новая', 'p-new'], call: ['Связался', 'p-call'], done: ['Готово', 'p-ok'], no: ['Отказ', 'p-no']};
  function isAdm() { return !!(window.currentKeyData && currentKeyData.is_admin); }

  function card() {
    var c = $('adminAccCard');
    if (c) return c;
    var page = $('page-admin'), st = $('adminStats');
    if (!page || !st) return null;
    st.insertAdjacentHTML('afterend', '<div class="card" id="adminAccCard"><div class="card-title acc-ct">Заявки <span class="acc-badge" id="accBadge" hidden></span></div>' +
      '<p class="acc-sub">Пробный доступ с сайта и продление из программы. Новая заявка приходит в колокольчик, push и коротким сообщением в Telegram.</p>' +
      '<div id="adminAccBody"><div class="wh-empty">Загрузка…</div></div></div>');
    c = $('adminAccCard');
    c.addEventListener('click', onClick);
    c.addEventListener('change', function (e) { if (e.target.id === 'accNote') saveNote(); });
    return c;
  }
  async function admLoad() {
    if (!isAdm() || !card()) return;
    var r = await sb.rpc('kp_admin_access_list', rpcAuthParams());
    if (!r || r.error || !r.data || r.data.ok === false) { $('adminAccBody').innerHTML = '<div class="wh-empty">Не удалось загрузить заявки</div>'; return; }
    A.items = r.data.items || []; A.loaded = true;
    admRender();
    if (A.pending) { var id = A.pending; A.pending = null; goTo(id); }
  }
  function cnt(s) { return A.items.filter(function (x) { return s === 'all' || x.status === s; }).length; }
  function admRender() {
    var body = $('adminAccBody'); if (!body) return;
    var n = cnt('new'), bd = $('accBadge');
    if (bd) { bd.hidden = !n; bd.textContent = n + ' ' + (n === 1 ? 'новая' : 'новых'); }
    var tabs = [['new', 'Новые'], ['call', 'Связался'], ['done', 'Готово'], ['no', 'Отказ'], ['all', 'Все']];
    var op = byId(A.open);
    if (op && A.tab !== 'all' && op.status !== A.tab) A.tab = op.status;   // открытая заявка сменила статус — идём за ней
    var list = A.items.filter(function (x) { return A.tab === 'all' || x.status === A.tab; });
    var h = '<div class="acc-tabs">' + tabs.map(function (t) {
      return '<button type="button" class="' + (A.tab === t[0] ? 'on' : '') + '" data-acc-tab="' + t[0] + '">' + t[1] + '<i>' + cnt(t[0]) + '</i></button>';
    }).join('') + '</div>';
    if (!list.length) h += '<div class="wh-empty">' + (A.items.length ? 'Здесь пусто' : 'Заявок пока нет') + '</div>';
    else h += '<div class="acc-tbl-wrap"><table class="admin-table acc-tbl"><thead><tr><th>Когда</th><th>Вид</th><th>Компания</th><th>Контакт</th><th>Статус</th><th></th></tr></thead><tbody>' +
      list.map(function (x) {
        var sub = [x.inn ? 'ИНН ' + x.inn : '', x.city, x.staff ? x.staff + ' сотр.' : '', x.tariff].filter(Boolean).join(' · ');
        return '<tr' + (A.open === x.id ? ' class="acc-on"' : '') + '><td>' + esc(dtRu(x.at)) + (x.repeats ? '<small>ещё ' + x.repeats + ' раз</small>' : '') + '</td>' +
          '<td><span class="acc-pill p-kind">' + (x.kind === 'renew' ? 'Продление' : 'Пробный') + '</span></td>' +
          '<td><b class="acc-org-n">' + esc(x.org) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</td>' +
          '<td>' + esc(x.contact || '—') + '<small>' + esc([x.phone, x.email].filter(Boolean).join(' · ')) + '</small></td>' +
          '<td><span class="acc-pill ' + ST[x.status][1] + '">' + ST[x.status][0] + '</span></td>' +
          '<td><div class="acc-acts">' + mainBtn(x) + '<button type="button" class="btn btn-ghost btn-sm" data-acc-open="' + x.id + '">' + (A.open === x.id ? 'Свернуть' : 'Открыть') + '</button></div></td></tr>';
      }).join('') + '</tbody></table></div>';
    var cur = A.items.filter(function (x) { return x.id === A.open; })[0];
    if (cur) h += detail(cur);
    body.innerHTML = h;
  }
  function mainBtn(x) {
    if (x.status === 'done' || x.status === 'no') return '';
    if (x.kind === 'renew') return '<button type="button" class="btn btn-primary btn-sm" data-acc-renew="' + x.id + '">Продлить</button>';
    return x.company ? '' : '<button type="button" class="btn btn-primary btn-sm" data-acc-grant="' + x.id + '">Выдать доступ</button>';
  }
  function detail(x) {
    var row = function (l, v) { return v ? '<span>' + l + '</span><b>' + esc(v) + '</b>' : ''; };
    var st = x.status;
    return '<div class="acc-det" id="accDet"><h4>' + esc(x.org) + ' · ' + (x.kind === 'renew' ? 'продление' : 'пробный доступ') + '</h4><div class="acc-dl">' +
      row('ИНН / КПП', [x.inn, x.kpp].filter(Boolean).join(' / ')) + row('ОГРН', x.ogrn) + row('Руководитель', x.boss) + row('Адрес', x.addr) +
      row('Контакт', [x.contact, x.phone, x.email].filter(Boolean).join(' · ')) + row('Сотрудников', x.staff) +
      row(x.kind === 'renew' ? 'Срок' : 'Интересует тариф', x.tariff) + row('Комментарий', x.comment) +
      (x.company ? row('Компания в CRM', (x.company_name || '') + ' (№' + x.company + ')' + (x.expires ? ', доступ до ' + dRu(x.expires) : '')) : '') +
      row('Оставили ещё раз', x.repeats ? x.repeats + ' раз, последний ' + dtRu(x.repeat_at) : '') +
      '<span>Заметка</span><textarea id="accNote" rows="2" maxlength="1000" placeholder="Ваша заметка — видите только вы">' + esc(x.note || '') + '</textarea></div>' +
      '<div class="acc-acts">' +
      (st !== 'call' && st !== 'done' ? '<button type="button" class="btn btn-ghost btn-sm" data-acc-st="call">Связался</button>' : '') +
      (st !== 'no' && st !== 'done' ? '<button type="button" class="btn btn-ghost btn-sm" data-acc-st="no">Отказ</button>' : '') +
      (st === 'no' || st === 'done' ? '<button type="button" class="btn btn-ghost btn-sm" data-acc-st="new">Вернуть в новые</button>' : '') +
      (x.kind === 'renew' && st !== 'done' ? '<button type="button" class="btn btn-ghost btn-sm" data-acc-st="done">Готово</button>' : '') +
      (x.kind === 'trial' && !x.company && st !== 'no' ? '<span class="acc-grant"><select id="accDays" aria-label="Срок пробного доступа"><option value="7">7 дней</option><option value="14" selected>14 дней</option><option value="30">30 дней</option></select>' +
        '<button type="button" class="btn btn-primary btn-sm" data-acc-grant="' + x.id + '">Выдать доступ</button></span>' : '') +
      (x.kind === 'renew' && st !== 'done' ? '<button type="button" class="btn btn-primary btn-sm" data-acc-renew="' + x.id + '">Продлить</button>' : '') +
      '</div></div>';
  }
  function byId(id) { return A.items.filter(function (x) { return x.id === id; })[0]; }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-acc-tab')) { A.tab = b.getAttribute('data-acc-tab'); admRender(); return; }
    if (b.hasAttribute('data-acc-open')) { var id = +b.getAttribute('data-acc-open'); A.open = A.open === id ? null : id; admRender(); if (A.open) scrollDet(); return; }
    if (b.hasAttribute('data-acc-st')) { setStatus(A.open, b.getAttribute('data-acc-st')); return; }
    if (b.hasAttribute('data-acc-grant')) { grant(+b.getAttribute('data-acc-grant')); return; }
    if (b.hasAttribute('data-acc-renew')) { renewPay(+b.getAttribute('data-acc-renew')); }
  }
  function scrollDet() { var d = $('accDet'); if (d) d.scrollIntoView({block: 'nearest', behavior: 'smooth'}); }
  async function setStatus(id, st) {
    var r = await sb.rpc('kp_admin_access_set', Object.assign(rpcAuthParams(), {p_id: id, p_status: st, p_note: null}));
    if (!r || r.error || !r.data || r.data.ok === false) { note((r && r.data && r.data.message) || 'Не удалось сохранить', 'error'); return; }
    var x = byId(id); if (x) x.status = st;
    admRender();
  }
  async function saveNote() {
    var id = A.open, v = $('accNote').value;
    var r = await sb.rpc('kp_admin_access_set', Object.assign(rpcAuthParams(), {p_id: id, p_status: null, p_note: v}));
    if (!r || r.error || !r.data || r.data.ok === false) { note('Заметка не сохранилась', 'error'); return; }
    var x = byId(id); if (x) x.note = v;
    note('Заметка сохранена ✓');
  }
  function grant(id) {
    var x = byId(id); if (!x) return;
    var sel = A.open === id && $('accDays') ? +$('accDays').value : 14;
    var ask = 'Создать компанию «' + x.org + '» и выдать пробный доступ на ' + sel + ' ' + dayWord(sel) + '? Ключ покажется один раз.';
    var go = async function () {
      var r = await sb.rpc('kp_admin_access_grant', Object.assign(rpcAuthParams(), {p_id: id, p_days: sel}));
      if (!r || r.error || !r.data || r.data.ok === false) { note((r && r.data && r.data.message) || 'Не удалось выдать доступ', 'error'); return; }
      keyView(x, r.data.key, r.data.expires);
      if (typeof loadAdminData === 'function') loadAdminData(); else admLoad();
    };
    if (typeof appConfirm === 'function') appConfirm(ask, go, 'Выдать доступ'); else if (confirm(ask)) go();
  }
  function keyView(x, key, exp) {
    var msg = 'Здравствуйте' + (x.contact ? ', ' + x.contact : '') + '! Доступ к CRM КП Мастер открыт до ' + dRu(exp) + '.\n' +
      'Вход: kpmaster.online → «Войти» → поле «Ключ доступа»\nВаш ключ: ' + key + '\n' +
      'Ключ привязывается к первому устройству, на котором вы войдёте.';
    var ov = dlg('accKey', '<div class="acc-t">Доступ выдан</div>' +
      '<p class="acc-s">' + esc(x.org) + ' · до ' + dRu(exp) + '. Ключ показывается только сейчас — отправьте его клиенту.</p>' +
      '<div class="acc-key">' + esc(key) + '</div>' +
      '<div class="acc-f"><label for="accMsg">Сообщение для клиента</label><textarea id="accMsg" rows="5" readonly>' + esc(msg) + '</textarea></div>' +
      '<div class="acc-acts acc-end"><button type="button" class="btn btn-ghost" data-k="close">Готово</button>' +
      '<button type="button" class="btn btn-primary" data-k="copy">Скопировать сообщение</button></div>');
    ov.querySelector('[data-k="close"]').addEventListener('click', function () { close('accKey'); });
    ov.querySelector('[data-k="copy"]').addEventListener('click', function () {
      var t = $('accMsg');
      var done = function () { note('Сообщение скопировано ✓'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).then(done, function () { t.select(); document.execCommand('copy'); done(); });
      else { t.select(); document.execCommand('copy'); done(); }
    });
  }
  function renewPay(id) {
    var x = byId(id); if (!x) return;
    var c = $('adminBillCard'), comp = $('bfComp');
    if (!c || !comp) { note('Карточка «Оплаты» ещё загружается', 'error'); return; }
    if (x.company && comp.querySelector('option[value="' + Number(x.company) + '"]')) comp.value = String(x.company);
    var tf = $('bfTariff');
    if (tf && x.tariff) {
      var o = [].filter.call(tf.options, function (op) { return op.textContent.indexOf(x.tariff + ' —') === 0; })[0];
      tf.value = o ? o.value : 'own';
      if (typeof kpBillTariff === 'function') kpBillTariff();
    } else if (typeof kpBillPrev === 'function') kpBillPrev();
    var n = $('bfNote'); if (n && !n.value) n.value = 'Заявка на продление от ' + dRu(x.at);
    c.scrollIntoView({block: 'start', behavior: 'smooth'});
    note(x.company ? 'Проверьте сумму и нажмите «Внести и продлить доступ», потом «Готово» в заявке' : 'Выберите компанию — заявка оставлена без входа');
  }
  function goTo(id) {
    var x = byId(id); if (!x) { note('Заявка не найдена', 'error'); return; }
    A.tab = x.status; A.open = id; admRender();
    var c = $('adminAccCard'); if (c) c.scrollIntoView({block: 'start'});
    setTimeout(scrollDet, 300);
  }
  // колокольчик / кнопка «Открыть» из Telegram: #accreq-<id>
  function kpAccReqGo(h) {
    var m = String(h || '').match(/^#accreq-(\d+)$/); if (!m) return;
    if (!isAdm()) return;
    if (typeof navTo === 'function') navTo('admin');
    A.pending = +m[1];
    if (A.loaded) { var id = A.pending; A.pending = null; admLoad().then(function () { goTo(id); }); }
  }
  var pendingHash = /^#accreq-\d+$/.test(location.hash) ? location.hash : '';
  if (pendingHash) history.replaceState(null, '', location.pathname + location.search);
  window.addEventListener('hashchange', function () {
    if (/^#accreq-\d+$/.test(location.hash)) { var h = location.hash; history.replaceState(null, '', location.pathname + location.search); kpAccReqGo(h); }
  });

  /* ── подключение ── */
  setTimeout(function hook() {
    var la = window.loadAdminData, sp = window.showPage;
    if (typeof la !== 'function' || typeof sp !== 'function') { setTimeout(hook, 400); return; }
    if (!la.__kpAcc) { var w = function () { var r = la.apply(this, arguments); admLoad(); return r; }; Object.keys(la).forEach(function (k) { w[k] = la[k]; }); w.__kpAcc = true; window.loadAdminData = w; }
    if (!sp.__kpAcc) { var s2 = function () { var r = sp.apply(this, arguments); setTimeout(decorate, 0); return r; }; Object.keys(sp).forEach(function (k) { s2[k] = sp[k]; }); s2.__kpAcc = true; window.showPage = s2; }
    (function wait() {
      if (window.currentKeyData) { decorate(); if (pendingHash && isAdm()) { kpAccReqGo(pendingHash); pendingHash = ''; } }
      else setTimeout(wait, 700);
    })();
  }, 600);

  Object.assign(window, {kpAccessOpen: kpAccessOpen, kpRenewOpen: kpRenewOpen, kpAccReqGo: kpAccReqGo});
})();
