/* Шаг 11ж «Отзывы» (migration_46, приёмник reviewRun, страница r/).
   • Настройки → карточка «Отзывы»: включено, через сколько дней после акта, текст сообщения, ссылки Яндекс Карты / 2ГИС / Авито.
     Хранится в kp_conf.reviews (kp_conf_set — директор/админ).
   • #review-<id> (уведомление «Попросите отзыв» / «Оценка N★»): окно с текстом сообщения и кнопкой «Скопировать».
   • «Аналитика» → «Отзывы»: средняя оценка, отправлено / оценили, по мастерам, плохие оценки. */
(function () {
  'use strict';

  var DEF_TEXT = 'Здравствуйте! Спасибо, что выбрали {компания}. Оцените, пожалуйста, нашу работу — это займёт 10 секунд: {ссылка}';
  var ST = {sent: 'отправлено в чат', task: 'нужно отправить вручную', failed: 'не ушло в чат — отправьте вручную', 'new': 'готовится'};
  var conf = null, list = null, listAt = 0;

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function isStaff() { var r = role(); return r === 'director' || r === 'admin' || r === 'manager'; }
  function isBoss() { var r = role(); return r === 'director' || r === 'admin'; }
  function msg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function dmy(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }
  async function rpc(fn, args) {
    if (!window.sb || typeof rpcAuthParams !== 'function') return {ok: false, message: 'Нет связи'};
    try { var r = await sb.rpc(fn, Object.assign(rpcAuthParams(), args || {})); return (r && !r.error && r.data) ? r.data : {ok: false, message: 'Нет связи с сервером'}; }
    catch (e) { return {ok: false, message: 'Нет связи с сервером'}; }
  }
  async function loadList(force) {
    if (!force && list && Date.now() - listAt < 60000) return list;
    var r = await rpc('kp_review_list');
    if (r && r.ok) { list = r.items || []; listAt = Date.now(); }
    return list;
  }

  /* ── 1. Настройки → «Отзывы» ── */
  function C() {
    var c = (conf && conf.reviews) || {};
    return {on: c.on === true, days: c.days == null ? 1 : c.days, text: c.text || DEF_TEXT, ya: c.ya || '', gis: c.gis || '', avito: c.avito || ''};
  }
  async function settingsCard() {
    var pg = document.getElementById('page-settings'), after = document.getElementById('serviceCard');
    if (!pg || !after || !isStaff()) return;
    var card = document.getElementById('reviewsCard');
    if (!card) { card = document.createElement('div'); card.className = 'card'; card.id = 'reviewsCard'; after.parentNode.insertBefore(card, after.nextSibling); }
    if (!conf) { var r = await rpc('kp_conf_get'); if (r && r.ok) conf = r.conf || {}; }
    var c = C(), ro = !isBoss();
    card.innerHTML = '<div class="card-title">Отзывы клиентов</div>' +
      '<p class="settings-note">После подписанного акта клиенту в его чат (WhatsApp, Telegram, ВК, Max, Авито — каналы компании) уходит сообщение со ссылкой на оценку. ' +
      'Клиент отвечает на 3 вопроса: работа мастера, работа менеджера, порекомендует ли знакомым. Потом видит ссылки на Яндекс Карты, 2ГИС и Авито — при любых ответах. Оценка 1–3 или «не порекомендую» сразу приходит директору. Чата с клиентом нет — менеджеру придёт «Попросите отзыв» с готовым текстом.</p>' +
      '<label class="rv-on"><span class="ch-check"><input type="checkbox" id="rvOn"' + (c.on ? ' checked' : '') + (ro ? ' disabled' : '') + '></span><span>Просить отзыв автоматически (по умолчанию выключено)</span></label>' +
      '<div class="rv-grid">' +
      '<div class="field"><label for="rvDays">Через сколько дней после акта</label><input id="rvDays" type="number" min="0" max="30" step="1" value="' + E(c.days) + '"' + (ro ? ' disabled' : '') + '></div>' +
      '<div class="field"><label for="rvYa">Яндекс Карты — ссылка на отзывы</label><input id="rvYa" type="url" maxlength="500" placeholder="https://yandex.ru/maps/org/…/reviews" value="' + E(c.ya) + '"' + (ro ? ' disabled' : '') + '></div>' +
      '<div class="field"><label for="rvGis">2ГИС — ссылка на отзывы</label><input id="rvGis" type="url" maxlength="500" placeholder="https://2gis.ru/…/tab/reviews" value="' + E(c.gis) + '"' + (ro ? ' disabled' : '') + '></div>' +
      '<div class="field"><label for="rvAvito">Авито — ссылка на профиль</label><input id="rvAvito" type="url" maxlength="500" placeholder="https://www.avito.ru/user/…" value="' + E(c.avito) + '"' + (ro ? ' disabled' : '') + '></div>' +
      '</div><div class="field"><label for="rvText">Текст сообщения</label><textarea id="rvText" rows="3" maxlength="1000"' + (ro ? ' disabled' : '') + '></textarea>' +
      '<div class="fin-muted fin-small">Подставляется: {компания} — название из реквизитов, {имя} — имя клиента, {ссылка} — ссылка на оценку (обязательно).</div></div>' +
      '<div class="fld-err" id="rvErr"></div>' + (ro ? '<div class="fin-muted fin-small">Менять может директор или администратор.</div>' : '<button class="btn btn-primary btn-sm" data-rv-save>Сохранить</button>');
    document.getElementById('rvText').value = c.text;
  }
  async function saveSettings() {
    var er = document.getElementById('rvErr'); er.textContent = '';
    var v = function (id) { return String((document.getElementById(id) || {}).value || '').trim(); };
    var days = Math.round(num(v('rvDays')));
    if (days < 0 || days > 30) { er.textContent = 'Дней — от 0 до 30'; return; }
    var text = v('rvText') || DEF_TEXT;
    if (text.indexOf('{ссылка}') < 0) { er.textContent = 'В тексте должно быть {ссылка} — иначе клиент не сможет оценить'; return; }
    var out = {on: document.getElementById('rvOn').checked, days: days, text: text};
    var bad = '';
    [['rvYa', 'ya'], ['rvGis', 'gis'], ['rvAvito', 'avito']].forEach(function (p) { var u = v(p[0]); if (u && !/^https:\/\/[^\s<>"]+$/.test(u)) bad = bad || 'Ссылка должна начинаться с https://'; out[p[1]] = u; });
    if (bad) { er.textContent = bad; return; }
    var b = document.querySelector('[data-rv-save]'); if (b) b.disabled = true;
    var r = await rpc('kp_conf_set', {p_part: 'reviews', p_value: out});
    if (b) b.disabled = false;
    if (!r || !r.ok) { er.textContent = (r && r.message) || 'Не удалось сохранить'; return; }
    conf = conf || {}; conf.reviews = out; msg('Настройки отзывов сохранены');
  }

  /* ── 2. окно отзыва (#review-<id>) ── */
  function close() { var o = document.getElementById('rvOv'); if (o) o.remove(); }
  async function openReview(id) {
    close();
    var items = await loadList(true) || [], r = items.filter(function (x) { return String(x.id) === String(id); })[0];
    if (!r) { msg('Отзыв не найден', 'error'); return; }
    var ov = document.createElement('div'); ov.className = 'fld-sign-ov'; ov.id = 'rvOv';
    var st5 = function (n) { return n ? '<span class="rv-st">' + '★★★★★'.slice(0, n) + '<span class="rv-off">' + '★★★★★'.slice(n) + '</span></span>' : '<span class="fin-muted">—</span>'; };
    var REC = {yes: 'Да', maybe: 'Возможно', no: 'Нет'};
    ov.innerHTML = '<div class="fld-sign rv-dlg" role="dialog" aria-modal="true" aria-label="Отзыв клиента">' +
      '<div class="fld-sign-h"><b>Отзыв клиента</b><button class="fin-x" data-rv-close aria-label="Закрыть">×</button></div>' +
      '<div class="fin-row"><span>Клиент</span><span class="rv-v" id="rvCl"></span></div>' +
      (r.num ? '<div class="fin-row"><span>Сделка</span><span>' + E(r.num) + '</span></div>' : '') +
      (r.master ? '<div class="fin-row"><span>Мастер</span><span class="rv-v" id="rvMs"></span></div>' : '') +
      (r.date ? '<div class="fin-row"><span>Работы</span><span>' + E(dmy(r.date)) + '</span></div>' : '') +
      (r.rating ? '<div class="fin-row"><span>Работа мастера</span>' + st5(r.rateMaster) + '</div><div class="fin-row"><span>Работа менеджера</span>' + st5(r.rateManager) + '</div>' +
          '<div class="fin-row"><span>Порекомендует знакомым</span><span>' + (REC[r.recommend] || '—') + '</span></div><div class="sv-text" id="rvCm"></div>'
        : '<div class="fin-row"><span>Статус</span><span>' + E(ST[r.status] || r.status) + '</span></div>' +
          '<div class="cash-f"><span>Текст для клиента</span><div class="sv-text" id="rvTx"></div></div>' +
          '<div class="fin-actions"><button class="btn btn-primary btn-sm" data-rv-copy="' + E(r.id) + '">Скопировать текст</button></div>' +
          '<div class="fin-muted fin-small">Отправьте клиенту в WhatsApp или СМС. Когда он оценит, оценка появится здесь и в «Аналитике».</div>') +
      '</div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    document.getElementById('rvCl').textContent = r.client || '—';
    if (document.getElementById('rvMs')) document.getElementById('rvMs').textContent = r.master;
    if (document.getElementById('rvCm')) document.getElementById('rvCm').textContent = r.comment || 'Без комментария';
    if (document.getElementById('rvTx')) document.getElementById('rvTx').textContent = r.text;
  }
  async function copy(id) {
    var r = (list || []).filter(function (x) { return String(x.id) === String(id); })[0]; if (!r) return;
    try { await navigator.clipboard.writeText(r.text); msg('Текст скопирован'); }
    catch (e) { var t = document.getElementById('rvTx'); if (t) { var s = window.getSelection(), rg = document.createRange(); rg.selectNodeContents(t); s.removeAllRanges(); s.addRange(rg); } msg('Выделил текст — скопируйте его', 'error'); }
  }
  window.kpReviewGo = function (h) { var m = String(h || '').match(/^#review-(\d+)$/); if (m && isStaff()) openReview(m[1]); };

  /* ── 3. «Аналитика» → «Отзывы» ── */
  function span() {
    var p = window._anPeriod || 'year', n = new Date(), a = null;
    if (p === 'month') a = new Date(n.getFullYear(), n.getMonth(), 1);
    else if (p === 'quarter') a = new Date(n.getFullYear(), Math.floor(n.getMonth() / 3) * 3, 1);
    else if (p === 'year') a = new Date(n.getFullYear(), 0, 1);
    return a ? a.toISOString() : '0000';
  }
  function avg(a) { return a.length ? (Math.round(a.reduce(function (s, x) { return s + x; }, 0) / a.length * 10) / 10).toString().replace('.', ',') : '—'; }
  async function analytics() {
    var box = document.getElementById('stAn'); if (!box || !isStaff()) return;
    var items = await loadList(false); if (!items) return;
    var old = document.getElementById('rvAn'); if (old) old.remove();
    var from = span(), P = items.filter(function (x) { return String(x.at || '') >= from; });
    var rated = P.filter(function (x) { return x.rating; });
    var isBad = function (x) { return (x.rateMaster && x.rateMaster <= 3) || (x.rateManager && x.rateManager <= 3) || x.recommend === 'no'; };
    var bad = rated.filter(isBad), byM = {}, byG = {};
    rated.forEach(function (x) {
      if (x.rateMaster) (byM[x.master || 'Без мастера'] = byM[x.master || 'Без мастера'] || []).push(x.rateMaster);
      if (x.rateManager) (byG[x.manager || 'Без менеджера'] = byG[x.manager || 'Без менеджера'] || []).push(x.rateManager);
    });
    var rec = rated.filter(function (x) { return x.recommend; }), recYes = rec.filter(function (x) { return x.recommend === 'yes'; }).length;
    var tile = function (l, v) { return '<div class="wr-tile"><div class="wr-tl">' + l + '</div><div class="wr-tv">' + v + '</div></div>'; };
    var col = function (title, by, cls) {
      var ks = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length; });
      return '<div><div class="wr-h">' + title + '</div>' + (ks.length ? ks.map(function (m) {
        return '<div class="fin-row"><span class="' + cls + '" data-n="' + E(m) + '"></span><span>' + avg(by[m]) + ' ★ · ' + by[m].length + '</span></div>';
      }).join('') : '<div class="fin-muted fin-small">Оценок пока нет</div>') + '</div>';
    };
    var h = '<div class="st-card wr-an" id="rvAn"><div class="st-card-t">Отзывы<span>ответы клиентов после акта за период</span></div>';
    if (!P.length) h += '<div class="st-empty">За этот период просьб об отзыве не было</div>';
    else {
      h += '<div class="wr-tiles">' + tile('Мастера', avg(rated.filter(function (x) { return x.rateMaster; }).map(function (x) { return x.rateMaster; })) + ' ★') +
        tile('Менеджеры', avg(rated.filter(function (x) { return x.rateManager; }).map(function (x) { return x.rateManager; })) + ' ★') +
        tile('Порекомендуют', rec.length ? Math.round(recYes * 100 / rec.length) + '%' : '—') +
        tile('Попросили / ответили', P.length + ' / ' + rated.length) + tile('Плохих', bad.length) +
        tile('Отправить вручную', P.filter(function (x) { return !x.rating && (x.status === 'task' || x.status === 'failed'); }).length) + '</div>';
      h += '<div class="wr-cols">' + col('Мастера', byM, 'rv-m') + col('Менеджеры', byG, 'rv-m') + '</div>';
      h += '<div class="wr-h">Плохие отзывы</div>' + (bad.length ? bad.slice(0, 10).map(function (x) {
        return '<button type="button" class="fin-row rv-bad" data-rv-open="' + E(x.id) + '"><span class="rv-b" data-id="' + E(x.id) + '"></span><span>' +
          (x.rateMaster || '—') + ' / ' + (x.rateManager || '—') + ' ★</span></button>';
      }).join('') : '<div class="fin-muted fin-small">Плохих отзывов нет</div>');
    }
    box.insertAdjacentHTML('beforeend', h + '</div>');
    [].forEach.call(document.querySelectorAll('#rvAn .rv-m'), function (el) { el.textContent = el.getAttribute('data-n'); });
    [].forEach.call(document.querySelectorAll('#rvAn .rv-b'), function (el) {
      var x = bad.filter(function (b) { return String(b.id) === el.getAttribute('data-id'); })[0];
      if (x) el.textContent = (x.client || 'Клиент') + (x.comment ? ' — ' + x.comment : '');
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-rv-save],[data-rv-close],[data-rv-copy],[data-rv-open]');
    if (!t) return;
    if (t.hasAttribute('data-rv-save')) saveSettings();
    else if (t.hasAttribute('data-rv-close')) close();
    else if (t.hasAttribute('data-rv-copy')) copy(t.getAttribute('data-rv-copy'));
    else if (t.hasAttribute('data-rv-open')) openReview(t.getAttribute('data-rv-open'));
  });

  var who = '';
  (function hook() {
    var ok = true;
    if (typeof window.showPage === 'function' && !window.showPage.__rv) {
      var sp = window.showPage;
      window.showPage = function (p) {
        var r = sp.apply(this, arguments);
        var w = String(window.currentKeyId || '') + '|' + role(); if (w !== who) { who = w; conf = null; list = null; }
        if (p === 'settings') settingsCard();
        return r;
      };
      window.showPage.__rv = true;
    } else if (typeof window.showPage !== 'function') ok = false;
    var ra = window.renderAnalyticsPage;
    if (typeof ra === 'function' && (ra.__war || /stAn/.test(ra.toString()))) {
      if (!window.renderAnalyticsPage.__rv) {
        var orig = window.renderAnalyticsPage;
        window.renderAnalyticsPage = function () { var r = orig.apply(this, arguments); try { analytics(); } catch (x) {} return r; };
        window.renderAnalyticsPage.__rv = true;
      }
    } else ok = false;
    if (!ok) setTimeout(hook, 400);
  })();
})();
