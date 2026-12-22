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
      '<p class="acc-s">' + (renew ? 'Напишите, как вас найти, — мы свяжемся и продлим доступ.'
        : 'Оставьте данные компании — мы свяжемся с вами и откроем доступ.') + '</p>' +
      '<form class="acc-form" novalidate autocomplete="on">' +
      '<div class="acc-f acc-org-f"><label for="accQ">' + (renew ? 'Компания или ИНН' : 'ИНН или название компании') + ' <i>*</i></label>' +
        '<input id="accQ" maxlength="120" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="accList" placeholder="Например, 7701234567">' +
        '<div class="corg-list" id="accList" role="listbox" hidden></div>' +
        '<div class="acc-hint" id="accHint">Выберите фирму из списка — реквизиты подставятся сами.</div></div>' +
      '<div class="acc-org" id="accOrg" hidden></div>' +
      '<div class="acc-f" id="accNameF" hidden><label for="accName">Название компании <i>*</i></label><input id="accName" maxlength="200" placeholder="ООО «…» или ИП …"></div>' +
      '<div class="acc-f"' + (renew ? ' hidden' : '') + '><span class="acc-lbl2" id="accPlanL">Как вы работаете <i>*</i></span>' +
        '<div class="acc-plan" role="radiogroup" aria-labelledby="accPlanL">' +
        '<button type="button" role="radio" aria-checked="false" data-acc-plan="master"><b>Работаю сам</b><span>В программе только\u00a0я</span></button>' +
        '<button type="button" role="radio" aria-checked="false" data-acc-plan="company"><b>Компания с сотрудниками</b><span>Менеджеры, мастера, склад</span></button></div></div>' +
      '<div class="acc-row acc-one" id="accWhoRow"' + (renew ? ' hidden' : '') + '>' +
        '<div class="acc-f"><label for="accContact">Как к вам обращаться <i>*</i></label><input id="accContact" maxlength="80" autocomplete="name"></div>' +
        '<div class="acc-f" id="accStaffF" hidden><label for="accStaff">Сотрудников</label><select id="accStaff"><option value="">—</option><option>до 5</option><option>6–10</option><option>больше 10</option></select></div>' +
      '</div>' +
      '<div class="acc-row' + (renew ? ' acc-one' : '') + '">' +
        '<div class="acc-f"><label for="accPhone">Телефон <i>*</i></label><input id="accPhone" type="tel" maxlength="30" autocomplete="tel" placeholder="+7"></div>' +
        '<div class="acc-f"' + (renew ? ' hidden' : '') + '><label for="accEmail">Почта <i>*</i></label><input id="accEmail" type="email" maxlength="120" autocomplete="email"></div>' +
      '</div>' +
      '<div class="acc-f"' + (renew ? ' hidden' : '') + '><label for="accComment">Комментарий</label><textarea id="accComment" maxlength="1000" rows="2" placeholder="Например, сколько бригад, чем сейчас пользуетесь"></textarea></div>' +
      '<div class="acc-hp" aria-hidden="true"><label>Сайт<input id="accHp" tabindex="-1" autocomplete="off"></label></div>' +
      '<label class="acc-chk ch-check"' + (renew ? ' hidden' : '') + '><input type="checkbox" id="accConsent"><span>Согласен на обработку персональных данных по <a href="./privacy.html" target="_blank" rel="noopener">политике конфиденциальности</a></span></label>' +
      '<div class="acc-err" hidden></div>' +
      '<button type="submit" class="btn btn-primary acc-full" id="accSend">' + (renew ? 'Отправить' : 'Отправить заявку') + '</button>' +
      (renew ? '<p class="acc-hint acc-after">Помните данные для входа? <button type="button" class="acc-link" id="accToLogin">Продлить по ним</button> — сразу увидите сроки и цены.</p>' : '') +
      '</form>');
    ov.querySelectorAll('[data-acc-plan]').forEach(function (b) { b.addEventListener('click', function () { setPlan(ov, b.getAttribute('data-acc-plan')); }); });
    if (tariff === 'big') { setPlan(ov, 'company'); $('accStaff').value = 'больше 10'; }
    ov.dataset.kind = kind; ov.dataset.tariff = TARIFF[tariff] ? tariff : '';
    if (renew) $('accToLogin').addEventListener('click', function () { close('accDlg'); kpRenewLogin(); });
    var q = $('accQ');
    q.addEventListener('input', function () { org = null; $('accOrg').hidden = true; schedule(q.value); });
    q.addEventListener('keydown', keys);
    q.addEventListener('blur', function () { setTimeout(function () { show(false); manual(); }, 150); });
    ov.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); send(ov); });
    setTimeout(function () { q.focus(); }, 30);
  }

  function setPlan(ov, v) {   // «Работаю сам / Компания с сотрудниками» (migration_73)
    ov.dataset.plan = v;
    ov.querySelectorAll('[data-acc-plan]').forEach(function (b) { var on = b.getAttribute('data-acc-plan') === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    $('accStaffF').hidden = v !== 'company';
    $('accWhoRow').classList.toggle('acc-one', v !== 'company');
    if (v !== 'company') $('accStaff').value = '';
    err(ov, '');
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
    var dk = $('accDlg'); $(dk && dk.dataset.kind === 'renew' ? 'accPhone' : 'accContact').focus();
  }

  async function send(ov) {
    var q = $('accQ').value.trim(), nm = ($('accName').value || '').trim();
    var digits = q.replace(/\s/g, '');
    var p = {kind: ov.dataset.kind, contact: $('accContact').value.trim(), phone: $('accPhone').value.trim(), email: $('accEmail').value.trim(),
      staff: ov.dataset.plan === 'company' ? $('accStaff').value : '', plan: ov.dataset.plan || '', comment: $('accComment').value.trim(), consent: $('accConsent').checked, hp: $('accHp').value,
      t: Date.now() - openedAt};
    if (ov.dataset.tariff) { p.tariff = TARIFF[ov.dataset.tariff]; if (MONTHS[ov.dataset.tariff]) p.months = MONTHS[ov.dataset.tariff]; }
    if (org) { Object.assign(p, {org: org.name, inn: org.inn, kpp: org.kpp, ogrn: org.ogrn, city: org.city, addr: org.addr, boss: org.boss}); }
    else if (/^\d{10}(\d{2})?$/.test(digits)) { p.inn = digits; p.org = nm; }
    else p.org = q;
    var rn = p.kind === 'renew';   // продление без входа: только компания и телефон
    var bad = !p.org || p.org.length < 2 ? ['Укажите компанию', /^\d+$/.test(digits) && !org ? 'accName' : 'accQ']
      : !p.plan && !rn ? ['Выберите, как вы работаете', null]
      : !p.contact && !rn ? ['Как к вам обращаться?', 'accContact']
      : p.phone.replace(/\D/g, '').length < 10 ? ['Проверьте телефон', 'accPhone']
      : !rn && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(p.email) ? ['Проверьте почту', 'accEmail']
      : !p.consent && !rn ? ['Нужно согласие на обработку персональных данных', 'accConsent'] : null;
    if (bad) { err(ov, bad[0]); var el = bad[1] ? $(bad[1]) : ov.querySelector('[data-acc-plan]'); if (el) el.focus(); return; }
    err(ov, '');
    var b = $('accSend'); b.disabled = true; b.textContent = 'Отправляем…';
    var res = null;
    try {
      var r = await fetch(API + '/access/request', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(p)});
      res = await r.json();
    } catch (e) { res = {ok: false, message: 'Нет связи. Проверьте интернет и отправьте ещё раз.'}; }
    if (!$('accSend')) return;
    if (res && res.ok) { okView(ov, 'Заявка отправлена', 'Спасибо! Мы с вами свяжемся.'); return; }
    b.disabled = false; b.textContent = ov.dataset.kind === 'renew' ? 'Отправить' : 'Отправить заявку';
    err(ov, (res && res.message) || 'Не удалось отправить. Попробуйте ещё раз.');
  }

  /* ══════════ Продление: своё окно (пункт 33, migration_72; макет документы/макет_продление_доступа.html) ══════════
     Компанию узнаём по тем же данным, по которым входят: сейчас ключ, после 9в — логин и пароль. Окно одно:
     из программы (kp_access_renew_state / kp_access_renew), с экрана входа — по пропуску продления 'R-…'
     (kp_access_renew_auth / _info / _send; пропуск выдают и kp_login / kp_employee_login, когда доступ закончился). */
  function boss() {
    if (!window.currentKeyData || currentKeyData.is_admin || window.kpSupportMode) return false;
    var e = window.currentEmployeeData;
    return !e || e.role === 'admin' || e.role === 'director';
  }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return (m === 1 && h !== 11) ? a : (m >= 2 && m <= 4 && (h < 10 || h >= 20)) ? b : c; }
  function expState(exp) {
    if (!exp) return null;
    var d = new Date(exp); if (isNaN(d)) return null;
    var dl = Math.ceil((d - Date.now()) / 864e5);
    if (dl <= 0) return ['r', 'Доступ закончился ' + dRu(exp)];
    if (dl <= 7) return ['y', 'Доступ до ' + dRu(exp) + ' · ' + plural(dl, 'остался', 'осталось', 'осталось') + ' ' + dl + ' ' + dayWord(dl)];
    return ['g', 'Доступ до ' + dRu(exp)];
  }
  function phoneOk(v) { var n = String(v || '').replace(/\D/g, '').length; return n >= 10 && n <= 15; }
  function mailOk(v) { return !v || /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v); }

  // d — что база знает о компании (kp_access_renew_ctx); opt: {title, send: async (p) → {ok, message, expired_tok}}
  function renewView(ov, d, opt) {
    var tf = (d.tariffs || []).filter(function (t) { return t && t.name; });
    var co = d.company || {}, c = d.contact || {}, st = expState(d.expires);
    var best = -1, bm = Infinity;
    tf.forEach(function (t, i) { var m = +t.months || 0; if (m > 1 && t.amount / m < bm) { bm = t.amount / m; best = i; } });
    var sel = 0; tf.forEach(function (t, i) { if (d.tariff && t.name === d.tariff) sel = i; });
    if (d.tariff === TARIFF.big) sel = 'big';
    var ended = st && st[0] === 'r';
    var h = '<button type="button" class="acc-x" aria-label="Закрыть">×</button>' +
      '<div class="acc-t">' + esc(opt.title) + '</div>' +
      '<p class="acc-s">Выберите срок — пришлём счёт.' + (ended ? ' Все данные сохранены.' : '') + '</p>' +
      (d.open ? '<div class="acc-note">Заявка уже отправлена ' + dRu(d.at) + ' — мы с вами свяжемся. Можно изменить срок и отправить ещё раз.</div>' : '') +
      '<div class="acc-co"><span class="acc-co-ic">' + ico('building', 22) + '</span><div class="acc-co-tx"><b>' + esc(co.name || 'Ваша компания') + '</b>' +
        ((co.inn || co.city) ? '<span>' + esc([co.inn ? 'ИНН ' + co.inn : '', co.city].filter(Boolean).join(' · ')) + '</span>' : '') +
        (st ? '<em class="acc-st s-' + st[0] + '">' + esc(st[1]) + '</em>' : '') + '</div></div>' +
      '<div class="acc-lbl">Срок</div><div class="acc-tf" id="accTerm">' +
        tf.map(function (t, i) {
          var m = +t.months || 0;
          return '<button type="button" data-i="' + i + '"' + (sel === i ? ' class="on"' : '') + '>' + (i === best ? '<i>выгоднее всего</i>' : '') +
            '<b>' + esc(t.name) + '</b><span>' + rub(t.amount) + (m > 1 ? ' · ' + rub(t.amount / m) + '/мес' : '') + '</span></button>';
        }).join('') +
        '<button type="button" data-i="big" class="acc-tf-wide' + (sel === 'big' ? ' on' : '') + '"><b>' + TARIFF.big + '</b><span>индивидуально</span></button>' +
      '</div>' +
      '<div class="acc-lbl">Куда прислать счёт</div>' +
      '<div class="acc-who" id="accWho"></div>' +
      '<div id="accWhoEd" hidden>' +
        '<div class="acc-f"><label for="accRName">Контакт</label><input id="accRName" maxlength="80" autocomplete="name"></div>' +
        '<div class="acc-row">' +
          '<div class="acc-f"><label for="accRPhone">Телефон <i>*</i></label><input id="accRPhone" type="tel" maxlength="30" autocomplete="tel"></div>' +
          '<div class="acc-f"><label for="accREmail">Почта</label><input id="accREmail" type="email" maxlength="120" autocomplete="email"></div>' +
        '</div>' +
        '<div class="acc-f"><label for="accRComment">Комментарий</label><textarea id="accRComment" maxlength="1000" rows="2" placeholder="Например, нужен счёт на другое юр. лицо"></textarea></div>' +
      '</div>' +
      '<div class="acc-sum" id="accSum"></div>' +
      '<div class="acc-err" hidden></div>' +
      '<button type="button" class="btn btn-primary acc-full" id="accRSend">Запросить счёт</button>' +
      (ended ? '<div class="acc-safe">' + CHECK + '<span>Сделки, клиенты, график — всё на месте. После оплаты откроется как было.</span></div>'
        : d.expires ? '<p class="acc-hint acc-after">Новый срок начнётся с ' + dRu(d.expires) + ' — оплаченные дни не теряются.</p>' : '');
    var box = ov.querySelector('.acc-dlg');
    box.innerHTML = h;
    box.querySelector('.acc-x').addEventListener('click', function () { close(ov.id); });
    $('accRName').value = c.name || ''; $('accRPhone').value = c.phone || ''; $('accREmail').value = c.email || '';
    function who() {
      var w = $('accWho'), ed = !$('accWhoEd').hidden;
      w.hidden = ed;
      if (ed) return;
      var row = function (l, v) { return v ? '<span>' + l + '</span><b>' + esc(v) + '</b>' : ''; };
      w.innerHTML = row('Контакт', $('accRName').value.trim()) + row('Телефон', $('accRPhone').value.trim()) + row('Почта', $('accREmail').value.trim()) +
        '<button type="button" class="acc-link" id="accWhoEdit">Изменить</button>';
      $('accWhoEdit').addEventListener('click', function () { $('accWhoEd').hidden = false; who(); $('accRPhone').focus(); });
    }
    if (!phoneOk(c.phone)) $('accWhoEd').hidden = false;   // телефона в «Настройках» нет — сразу поля
    who();
    var seg = $('accTerm');
    function sum() {
      var on = seg.querySelector('.on'), i = on ? on.getAttribute('data-i') : '', t = tf[+i];
      $('accSum').innerHTML = i === 'big' || !t ? '<span>Стоимость — индивидуально, мы с вами свяжемся</span>'
        : '<span>К оплате за ' + esc(String(t.name).replace(/^1 месяц$/, 'месяц')) + '</span><b>' + rub(t.amount) + '</b>';
    }
    if (!seg.querySelector('.on')) { var f0 = seg.querySelector('button'); if (f0) f0.classList.add('on'); }
    seg.addEventListener('click', function (e) {
      var bt = e.target.closest('button'); if (!bt) return;
      seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === bt); });
      sum();
    });
    sum();
    $('accRSend').addEventListener('click', async function () {
      var on = seg.querySelector('.on'), i = on ? on.getAttribute('data-i') : '';
      var t = i === 'big' ? {name: TARIFF.big} : tf[+i] || {};
      var p = {tariff: t.name || '', months: t.months || null, contact: $('accRName').value.trim(), phone: $('accRPhone').value.trim(),
        email: $('accREmail').value.trim(), comment: $('accRComment').value.trim()};
      var bad = !phoneOk(p.phone) ? ['Проверьте телефон', 'accRPhone'] : !mailOk(p.email) ? ['Проверьте почту', 'accREmail'] : null;
      if (bad) { $('accWhoEd').hidden = false; who(); err(ov, bad[0]); $(bad[1]).focus(); return; }
      err(ov, '');
      var b = $('accRSend'); b.disabled = true; b.textContent = 'Отправляем…';
      var res = null;
      try { res = await opt.send(p); } catch (e) { res = {ok: false, message: 'Нет связи. Проверьте интернет и отправьте ещё раз.'}; }
      if (!$('accRSend')) return;
      if (res && res.ok) {
        okView(ov, 'Заявка отправлена', 'Пришлём счёт' + (p.email ? ' на ' + p.email : '') + ' и свяжемся по телефону ' + p.phone.replace(/[\s-]/g, function (c) { return c === '-' ? '\u2011' : '\u00a0'; }) + '. После оплаты доступ продлится.');
        renewBar(); return;
      }
      if (res && res.expired_tok) { kpRenewLogin(); return; }
      b.disabled = false; b.textContent = 'Запросить счёт';
      err(ov, (res && res.message) || 'Не удалось отправить. Попробуйте ещё раз.');
    });
  }
  function staffView(ov, d) {
    ov.querySelector('.acc-dlg').innerHTML = '<button type="button" class="acc-x" aria-label="Закрыть">×</button>' +
      '<div class="acc-t">Доступ компании закончился</div>' +
      '<p class="acc-s">' + esc(d.company || '') + (d.expires ? ' · с ' + dRu(d.expires) : '') + '</p>' +
      '<p class="acc-s">Продлить может директор или администратор. Мы уже напомнили им в CRM.</p>' +
      '<button type="button" class="btn btn-ghost acc-full" data-acc="close">Понятно</button>';
    ov.querySelector('.acc-x').addEventListener('click', function () { close(ov.id); });
    ov.querySelector('[data-acc="close"]').addEventListener('click', function () { close(ov.id); });
  }
  function rpcData(r) { return r && !r.error && r.data ? r.data : {ok: false, message: r && r.error ? 'Нет связи. Попробуйте ещё раз.' : ''}; }
  function viaTok(tok) {
    return function (p) { return sb.rpc('kp_access_renew_send', {p_tok: tok, p: p}).then(rpcData); };
  }

  // из программы
  async function kpRenewOpen() {
    if (!boss()) { note('Продлить доступ может директор или администратор', 'error'); return; }
    var ov = dlg('accRenew', '<div class="acc-t">Продлить доступ</div><p class="acc-s">Загрузка…</p>');
    var d = rpcData(await sb.rpc('kp_access_renew_state', rpcAuthParams()));
    if (!$('accRenew')) return;
    if (!d.ok) { ov.querySelector('.acc-s').textContent = d.message || 'Не удалось загрузить. Попробуйте ещё раз.'; return; }
    renewView(ov, d, {title: 'Продлить доступ', send: function (p) { return sb.rpc('kp_access_renew', Object.assign(rpcAuthParams(), {p: p})).then(rpcData); }});
  }

  // вход с верными данными, а доступ закончился (app.js: doLogin, doEmployeeLogin)
  async function kpAccessExpired(r) {
    r = r || {};
    var ov = dlg('accRenew', '<div class="acc-t">Доступ закончился</div><p class="acc-s">Загрузка…</p>');
    if (r.staff || !r.renew) { staffView(ov, r); return; }
    var d = rpcData(await sb.rpc('kp_access_renew_info', {p_tok: r.renew}));
    if (!$('accRenew')) return;
    if (!d.ok) { ov.querySelector('.acc-s').textContent = d.message || 'Не удалось загрузить. Попробуйте ещё раз.'; return; }
    renewView(ov, d, {title: 'Доступ закончился', send: viaTok(r.renew)});
  }

  // «Продлить доступ» под входом: те же данные, что для входа (сейчас ключ или логин сотрудника; после 9в — логин и пароль)
  function kpRenewLogin() {
    var emp = !!($('authEmpBlock') && $('authEmpBlock').style.display !== 'none');
    var ov = dlg('accRenew',
      '<div class="acc-t">Продление доступа</div>' +
      '<p class="acc-s">Введите данные, по которым входите в CRM, — покажем вашу компанию и сроки. В программу при этом не входим.</p>' +
      '<div class="acc-tabs2" role="tablist"><button type="button" data-m="key">Ключ доступа</button><button type="button" data-m="emp">Логин и пароль</button></div>' +
      '<form class="acc-form" novalidate>' +
      '<div data-b="key"><div class="acc-f"><label for="accLKey">Ключ доступа</label><input id="accLKey" maxlength="120" autocomplete="off" spellcheck="false" placeholder="KLIM-2025-XXX"></div></div>' +
      '<div data-b="emp"><div class="acc-f"><label for="accLLogin">Логин</label><input id="accLLogin" maxlength="16" autocomplete="off" autocapitalize="none" placeholder="логин латиницей"></div>' +
        '<div class="acc-f"><label for="accLPass">Пароль</label><input id="accLPass" type="password" maxlength="16" autocomplete="off"></div></div>' +
      '<div class="acc-err" hidden></div>' +
      '<button type="submit" class="btn btn-primary acc-full" id="accLGo">Продолжить</button>' +
      '<p class="acc-hint acc-after"><button type="button" class="acc-link" id="accLNo">Не могу войти</button></p>' +
      '</form>');
    function mode(m) {
      ov.querySelectorAll('.acc-tabs2 button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === m); b.setAttribute('aria-selected', b.getAttribute('data-m') === m ? 'true' : 'false'); });
      ov.querySelectorAll('[data-b]').forEach(function (b) { b.hidden = b.getAttribute('data-b') !== m; });
      ov.dataset.m = m; err(ov, '');
      setTimeout(function () { var f = $(m === 'key' ? 'accLKey' : 'accLLogin'); if (f && !f.value) f.focus(); else if (m === 'emp') $('accLPass').focus(); }, 30);
    }
    ov.querySelector('.acc-tabs2').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) mode(b.getAttribute('data-m')); });
    $('accLKey').value = (($('keyInput') || {}).value || '').trim();
    $('accLLogin').value = (($('empLoginInput') || {}).value || '').trim();
    $('accLPass').value = ($('empPassInput') || {}).value || '';
    mode(emp ? 'emp' : 'key');
    $('accLNo').addEventListener('click', function () { close('accRenew'); kpAccessOpen('renew'); });
    ov.querySelector('form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var m = ov.dataset.m, a = {p_key: null, p_login: null, p_pass_hash: null};
      if (m === 'key') {
        a.p_key = $('accLKey').value.trim();
        if (!a.p_key) { err(ov, 'Введите ключ доступа'); $('accLKey').focus(); return; }
      } else {
        a.p_login = $('accLLogin').value.trim().toLowerCase();
        var pw = $('accLPass').value;
        if (!a.p_login) { err(ov, 'Введите логин'); $('accLLogin').focus(); return; }
        if (!pw) { err(ov, 'Введите пароль'); $('accLPass').focus(); return; }
        try { a.p_pass_hash = await sha256hex(pw); } catch (er) { err(ov, 'Не удалось проверить пароль'); return; }
      }
      err(ov, '');
      var b = $('accLGo'); b.disabled = true; b.textContent = 'Проверяем…';
      var d = rpcData(await sb.rpc('kp_access_renew_auth', a));
      if (!$('accLGo')) return;
      b.disabled = false; b.textContent = 'Продолжить';
      if (d.ok && d.token) { renewView(ov, d, {title: 'Продление доступа', send: viaTok(d.token)}); return; }
      if (d.staff) { staffView(ov, d); return; }
      err(ov, d.message || 'Не удалось проверить. Попробуйте ещё раз.');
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
  var KIND = {trial: 'Пробный', renew: 'Продление', mod: 'Подключение'};
  var PLAN = {master: 'работает сам', company: 'с сотрудниками'};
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
        var sub = [x.inn ? 'ИНН ' + x.inn : '', x.city, PLAN[x.plan] && x.kind === 'trial' ? PLAN[x.plan] : '', x.staff ? x.staff + ' сотр.' : '', x.kind === 'mod' ? '' : x.tariff].filter(Boolean).join(' · ');
        return '<tr' + (A.open === x.id ? ' class="acc-on"' : '') + '><td>' + esc(dtRu(x.at)) + (x.repeats ? '<small>ещё ' + x.repeats + ' раз</small>' : '') + '</td>' +
          '<td><span class="acc-pill p-kind">' + KIND[x.kind] + '</span>' + (x.kind === 'mod' ? '<small>' + esc(x.tariff) + '</small>' : '') + '</td>' +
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
    if (x.kind === 'mod') return x.company ? '<button type="button" class="btn btn-primary btn-sm" data-acc-plan-co="' + x.company + '">Тариф и разделы</button>' : '';
    return x.company ? '' : '<button type="button" class="btn btn-primary btn-sm" data-acc-grant="' + x.id + '">Выдать доступ</button>';
  }
  function detail(x) {
    var row = function (l, v) { return v ? '<span>' + l + '</span><b>' + esc(v) + '</b>' : ''; };
    var st = x.status;
    var pl = x.plan === 'master' ? 'master' : 'company';
    return '<div class="acc-det" id="accDet"><h4>' + esc(x.org) + ' · ' + KIND[x.kind].toLowerCase() + '</h4><div class="acc-dl">' +
      row('ИНН / КПП', [x.inn, x.kpp].filter(Boolean).join(' / ')) + row('ОГРН', x.ogrn) + row('Руководитель', x.boss) + row('Адрес', x.addr) +
      row('Контакт', [x.contact, x.phone, x.email].filter(Boolean).join(' · ')) + row('Как работает', x.kind === 'trial' ? PLAN[x.plan] : '') + row('Сотрудников', x.staff) +
      row(x.kind === 'renew' ? 'Срок' : x.kind === 'mod' ? 'Просит' : 'Интересует тариф', x.tariff) + row('Комментарий', x.comment) +
      (x.kind === 'mod' && x.company_plan ? row('Тариф сейчас', x.company_plan === 'master' ? 'Мастер' : 'Компания') : '') +
      (x.company ? row('Компания в CRM', (x.company_name || '') + ' (№' + x.company + ')' + (x.expires ? ', доступ до ' + dRu(x.expires) : '')) : '') +
      row('Оставили ещё раз', x.repeats ? x.repeats + ' раз, последний ' + dtRu(x.repeat_at) : '') +
      '<span>Заметка</span><textarea id="accNote" rows="2" maxlength="1000" placeholder="Ваша заметка — видите только вы">' + esc(x.note || '') + '</textarea></div>' +
      '<div class="acc-acts">' +
      (st !== 'call' && st !== 'done' ? '<button type="button" class="btn btn-ghost btn-sm" data-acc-st="call">Связался</button>' : '') +
      (st !== 'no' && st !== 'done' ? '<button type="button" class="btn btn-ghost btn-sm" data-acc-st="no">Отказ</button>' : '') +
      (st === 'no' || st === 'done' ? '<button type="button" class="btn btn-ghost btn-sm" data-acc-st="new">Вернуть в новые</button>' : '') +
      (x.kind !== 'trial' && st !== 'done' ? '<button type="button" class="btn btn-ghost btn-sm" data-acc-st="done">Готово</button>' : '') +
      (x.kind === 'mod' && x.company && st !== 'done' ? '<button type="button" class="btn btn-primary btn-sm" data-acc-plan-co="' + x.company + '">Тариф и разделы</button>' : '') +
      (x.kind === 'renew' && st !== 'done' ? '<button type="button" class="btn btn-primary btn-sm" data-acc-renew="' + x.id + '">Продлить</button>' : '') +
      '</div>' +
      (x.kind === 'trial' && !x.company && st !== 'no' ? '<div class="acc-grant" id="accGrant">' +
        '<div class="acc-gf"><span>Тариф</span><div class="acc-seg2" data-acc-g="plan">' +
          '<button type="button" class="' + (pl === 'master' ? 'on' : '') + '" data-v="master">Мастер</button><button type="button" class="' + (pl === 'company' ? 'on' : '') + '" data-v="company">Компания</button></div></div>' +
        '<div class="acc-gf"><span>Срок пробного доступа</span><div class="acc-seg2" data-acc-g="days">' +
          '<button type="button" data-v="7">7 дней</button><button type="button" class="on" data-v="14">14 дней</button><button type="button" data-v="30">30 дней</button></div></div>' +
        '<button type="button" class="btn btn-primary" data-acc-grant="' + x.id + '">Выдать доступ</button>' +
        (x.plan ? '<p class="acc-g-hint">Тариф подставлен из заявки — решаете вы.</p>' : '') + '</div>' : '') +
      '</div>';
  }
  function byId(id) { return A.items.filter(function (x) { return x.id === id; })[0]; }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-acc-tab')) { A.tab = b.getAttribute('data-acc-tab'); admRender(); return; }
    if (b.hasAttribute('data-acc-open')) { var id = +b.getAttribute('data-acc-open'); A.open = A.open === id ? null : id; admRender(); if (A.open) scrollDet(); return; }
    if (b.hasAttribute('data-acc-st')) { setStatus(A.open, b.getAttribute('data-acc-st')); return; }
    if (b.hasAttribute('data-acc-grant')) { grant(+b.getAttribute('data-acc-grant')); return; }
    if (b.hasAttribute('data-acc-plan-co')) { if (typeof window.kpPlanAdmin === 'function') kpPlanAdmin(+b.getAttribute('data-acc-plan-co')); return; }
    var sg = b.closest('.acc-seg2');
    if (sg) { sg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); return; }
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
    var gv = function (g, d) { var b = A.open === id && document.querySelector('#accGrant [data-acc-g="' + g + '"] .on'); return b ? b.getAttribute('data-v') : d; };
    var sel = +gv('days', 14), pl = gv('plan', x.plan === 'master' ? 'master' : 'company');
    var ask = 'Создать компанию «' + x.org + '» на тарифе «' + (pl === 'master' ? 'Мастер' : 'Компания') + '» и выдать пробный доступ на ' + sel + ' ' + dayWord(sel) + '? Ключ покажется один раз.';
    var go = async function () {
      var r = await sb.rpc('kp_admin_access_grant', Object.assign(rpcAuthParams(), {p_id: id, p_days: sel, p_plan: pl}));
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
  // напоминание сотрудникам «доступ закончился» (kp_access_staff_alert): #renew — окно продления
  function renewHash() {
    if (location.hash !== '#renew') return;
    history.replaceState(null, '', location.pathname + location.search);
    var n = 0;
    (function wait() {   // ждём, чем кончится вход: программа открылась или виден экран входа
      var aw = $('authWrap');
      if (window.currentKeyData) { if (boss()) kpRenewOpen(); return; }
      if (aw && aw.offsetParent && !document.documentElement.classList.contains('kp-restoring') && n > 2) { kpRenewLogin(); return; }
      if (++n < 40) setTimeout(wait, 400);
    })();
  }
  renewHash();
  window.addEventListener('hashchange', renewHash);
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

  Object.assign(window, {kpAccDlg: dlg, kpAccClose: close, kpAccAdmReload: function () { if (A.loaded) admLoad(); }, kpAccessOpen: kpAccessOpen, kpRenewOpen: kpRenewOpen, kpRenewLogin: kpRenewLogin, kpAccessExpired: kpAccessExpired, kpAccReqGo: kpAccReqGo});
})();
