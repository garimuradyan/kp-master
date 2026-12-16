/* Шаг 11б «Предварительный осмотр» (migration_43, kp_job_survey).
   Мастер на выезде «Осмотр»: работы из каталога компании (те же, что в КП, но без цен) + комментарий
   (можно надиктовать микрофоном клавиатуры) + голосовые заметки (файлы — на диск компании) → «Отправить менеджеру».
   Менеджер получает уведомление, открывает осмотр и жмёт «Сделать КП из осмотра»: работы встают в новое КП
   с ценами каталога, оборудование он добавляет сам. Фото — не обязательны (обычные «Фото до» в выезде). */
(function () {
  'use strict';

  var ed = null, busy = false, rec = null, hrefs = {};
  var VTYPE = {inspection: 'Осмотр'};

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function N(v) { var n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function me() { return String((window.currentEmployeeData && currentEmployeeData.name) || '').trim(); }
  function isStaff() { var r = role(); return r === 'director' || r === 'admin' || r === 'manager'; }
  function canEdit(j) { var r = role(); if (isStaff()) return true; return r === 'master' && !!me() && j.assigned_master === me(); }
  function canSee(j) { return canEdit(j) || role() === 'accountant'; }
  function job(id) { return (window.getScheduleJobs ? getScheduleJobs() : []).filter(function (x) { return String(x.id) === String(id); })[0]; }
  function sv(j) { return (j && j.field && j.field.survey) || null; }
  function dt(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('ru-RU', {day: '2-digit', month: '2-digit'}) + ' ' + d.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'}); }
  function mmss(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function low(s) { return String(s || '').trim().toLowerCase(); }
  function works() { return (window.priceItems || []).filter(function (p) { return p && String(p.name || '').trim(); }); }
  function msg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function err(t) { var e = document.getElementById('svErr'); if (e) e.textContent = t || ''; }

  async function save(id, data, send) {
    var r;
    try { r = await sb.rpc('kp_job_survey', Object.assign(rpcAuthParams(), {p_job_id: +id, p_data: data, p_send: !!send})); }
    catch (e) { return {ok: false, message: 'Нет связи с сервером'}; }
    if (!r || r.error || !r.data) return {ok: false, message: 'Нет связи с сервером'};
    if (r.data.ok) { var j = job(id); if (j) j.field = r.data.field; if (window.kpScheduleRerender) kpScheduleRerender(); }
    return r.data;
  }

  /* ── кнопка и сводка в карточке выезда ── */
  function wrap() {
    if (typeof window.kpFieldBlock !== 'function') return false;
    if (window.kpFieldBlock.__survey) return true;
    var orig = window.kpFieldBlock;
    var w = function (j) {
      var h = orig(j);
      try {
        if (!h || !/^\d+$/.test(String(j.id || '')) || j.visitType !== 'inspection' || !canSee(j)) return h;
        var s = sv(j), id = String(j.id);
        var lbl = s && s.sentAt ? kpIco('clipboard') + ' Осмотр ✓ отправлен' : s ? kpIco('clipboard') + ' Осмотр (черновик)' : kpIco('clipboard') + ' Заполнить осмотр';
        if (!canEdit(j) && !s) return h;
        var btn = '<button class="btn btn-ghost btn-sm" data-sv-open="' + E(id) + '">' + (canEdit(j) ? lbl : kpIco('clipboard') + ' Осмотр') + '</button>';
        h = h.replace('<div class="fld-tools">', '<div class="fld-tools">' + btn);
        if (s && s.sentAt && isStaff()) {
          var n = (s.items || []).length, v = (s.voices || []).length;
          var line = '<div class="sv-sum"><span>Осмотр от ' + E(s.sentBy || s.by || 'мастера') + ' · ' + dt(s.sentAt) +
            (n ? ' · работ: ' + n : '') + (v ? ' · голосовых: ' + v : '') + '</span>' +
            (typeof kpCanEditKP === 'function' && kpCanEditKP() ? '<button class="fin-link" data-sv-kp="' + E(id) + '">Сделать КП из осмотра</button>' : '') + '</div>';
          h = h.replace(/<\/div>$/, line + '</div>');
        }
      } catch (e) {}
      return h;
    };
    w.__survey = true;
    window.kpFieldBlock = w;
    if (window.kpScheduleRerender) kpScheduleRerender();
    return true;
  }

  /* ── окно осмотра ── */
  function openSv(id) {
    var j = job(id); if (!j) { msg('Выезд не найден — обновите «График»', 'error'); return; }
    var s = sv(j) || {};
    ed = {id: String(id), items: JSON.parse(JSON.stringify(s.items || [])), voices: JSON.parse(JSON.stringify(s.voices || [])),
      text: s.text || '', q: '', ro: !canEdit(j), sent: !!s.sentAt};
    close();
    var ov = document.createElement('div'); ov.className = 'fld-sign-ov'; ov.id = 'svOv';
    ov.innerHTML = '<div class="fld-sign fld-fact sv-dlg" role="dialog" aria-modal="true" aria-label="Осмотр">' +
      '<div class="fld-sign-h"><b>Осмотр</b><button class="fin-x" data-sv-close aria-label="Закрыть">×</button></div>' +
      '<div class="fin-muted fin-small">' + E(j.clientName || '') + (j.address ? ' · ' + E(j.address) : '') +
      (s.sentAt ? ' · отправлен ' + dt(s.sentAt) + (s.sentBy ? ' (' + E(s.sentBy) + ')' : '') : '') + '</div>' +
      '<div id="svBody"></div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    draw();
  }
  function close() { stopRec(true); var o = document.getElementById('svOv'); if (o) o.remove(); }

  function frequent() {
    var cnt = {}, names = {};
    (window.getScheduleJobs ? getScheduleJobs() : []).forEach(function (j) {
      ((sv(j) || {}).items || []).forEach(function (x) { var k = low(x.name); if (!k) return; cnt[k] = (cnt[k] || 0) + 1; names[k] = x; });
    });
    var have = {}; ed.items.forEach(function (x) { have[low(x.name)] = 1; });
    var cat = {}; works().forEach(function (p) { cat[low(p.name)] = p; });
    return Object.keys(cnt).filter(function (k) { return !have[k] && cat[k]; })
      .sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 6).map(function (k) { return cat[k]; });
  }

  function draw() {
    var b = document.getElementById('svBody'); if (!b || !ed) return;
    var h = '<div class="fld-fh">Работы' + (ed.ro ? '' : ' — из вашего каталога') + '</div>';
    h += ed.items.length ? ed.items.map(function (x, i) {
      var ctl = ed.ro ? '<b class="fld-q">' + E(x.qty) + '</b>' :
        '<button class="fld-qb" data-sv-q="' + i + '" data-d="-1" aria-label="Меньше">−</button><b class="fld-q">' + E(x.qty) + '</b>' +
        '<button class="fld-qb" data-sv-q="' + i + '" data-d="1" aria-label="Больше">+</button>';
      return '<div class="fld-frow"><div class="fld-fname">' + E(x.name) + '<div class="fin-muted fin-small">' + E(x.unit || 'шт.') + '</div></div><div class="fld-fq">' + ctl + '</div></div>';
    }).join('') : '<div class="fin-muted fin-small">' + (ed.ro ? 'Работы не отмечены' : 'Пока ничего — найдите работу ниже') + '</div>';
    if (!ed.ro) {
      h += '<div class="sv-find"><input class="fin-in" id="svQ" maxlength="60" placeholder="Найти работу: трасса, штроба, альпинист…" aria-label="Найти работу" value="' + E(ed.q) + '">' +
        '<div class="sv-res" id="svRes"></div></div>';
      var fr = frequent();
      if (fr.length) h += '<div class="sv-often"><span class="fin-muted fin-small">Часто:</span>' + fr.map(function (p) {
        return '<button type="button" class="sv-chip" data-sv-add="' + E(p.name) + '">+ ' + E(p.name) + '</button>';
      }).join('') + '</div>';
      if (!works().length) h += '<div class="fin-muted fin-small">В каталоге нет работ — напишите всё в комментарии.</div>';
    }
    h += '<div class="fld-fh">Комментарий для менеджера</div>';
    h += ed.ro ? '<div class="sv-text">' + (ed.text ? E(ed.text) : '<span class="fin-muted">Нет комментария</span>') + '</div>' :
      '<textarea class="fin-in sv-ta" id="svText" maxlength="4000" rows="5" placeholder="Комнаты, площадь, где наружный блок, щиток, пожелания клиента…">' + E(ed.text) + '</textarea>' +
      '<div class="fin-muted fin-small">Можно надиктовать — микрофон на клавиатуре телефона.</div>';
    h += '<div class="fld-fh">Голосовые заметки</div><div id="svVoices">' + (ed.voices.length ? ed.voices.map(function (v, i) {
      return '<div class="sv-voice"><span class="sv-vl">' + kpIco('mic') + ' ' + mmss(v.sec) + (v.by ? ' · ' + E(v.by) : '') + '</span>' +
        '<audio controls preload="none" data-sv-audio="' + E(v.path) + '"></audio>' +
        (ed.ro ? '' : '<button class="fin-x" data-sv-vdel="' + i + '" aria-label="Убрать заметку">×</button>') + '</div>';
    }).join('') : '<div class="fin-muted fin-small">' + (ed.ro ? 'Нет' : 'Когда долго объяснять — просто наговорите') + '</div>') + '</div>';
    if (!ed.ro) h += '<button type="button" class="btn btn-ghost btn-sm sv-rec" id="svRec" data-sv-rec>' + (rec ? kpIco('stop') + ' Остановить · ' + mmss(rec.sec) : kpIco('mic') + ' Записать голосовую заметку') + '</button>';
    h += '<div class="fld-err" id="svErr"></div><div class="fin-actions">';
    var j = job(ed.id);
    if (isStaff() && typeof kpCanEditKP === 'function' && kpCanEditKP() && (ed.items.length || ed.text || ed.voices.length))
      h += '<button class="btn btn-ghost btn-sm" data-sv-kp="' + E(ed.id) + '">Сделать КП из осмотра</button>';
    if (!ed.ro) h += '<button class="btn btn-ghost btn-sm" data-sv-save="0">Сохранить</button>' +
      (role() === 'master' || !ed.sent ? '<button class="btn btn-primary btn-sm" data-sv-save="1">' + (ed.sent ? 'Отправить ещё раз' : 'Отправить менеджеру') + '</button>' : '');
    else h += '<button class="btn btn-ghost btn-sm" data-sv-close>Закрыть</button>';
    b.innerHTML = h + '</div>';
    var qi = document.getElementById('svQ');
    if (qi) { qi.oninput = function () { ed.q = qi.value; results(); }; results(); }
    var ta = document.getElementById('svText'); if (ta) ta.oninput = function () { ed.text = ta.value; };
    loadAudio();
  }
  function results() {
    var box = document.getElementById('svRes'); if (!box) return;
    var q = low(ed.q);
    if (!q) { box.innerHTML = ''; return; }
    var have = {}; ed.items.forEach(function (x) { have[low(x.name)] = 1; });
    var list = works().filter(function (p) { return low(p.name).indexOf(q) > -1; }).slice(0, 8);
    box.innerHTML = list.length ? list.map(function (p) {
      return '<button type="button" class="sv-r" data-sv-add="' + E(p.name) + '"><span>' + E(p.name) + '</span><span class="fin-muted fin-small">' + (have[low(p.name)] ? '+1' : E(p.unit || 'шт.')) + '</span></button>';
    }).join('') : '<div class="fin-muted fin-small">Не нашли — напишите в комментарии</div>';
  }
  async function loadAudio() {
    var els = document.querySelectorAll('#svVoices audio[data-sv-audio]');
    for (var i = 0; i < els.length; i++) {
      var a = els[i], p = a.getAttribute('data-sv-audio');
      if (a.src) continue;
      try { a.src = hrefs[p] || (hrefs[p] = await kpDisk.href(p)); } catch (e) { a.replaceWith(Object.assign(document.createElement('span'), {className: 'fin-muted fin-small', textContent: 'файл не найден'})); }
    }
  }
  function add(name) {
    var p = works().filter(function (x) { return low(x.name) === low(name); })[0]; if (!p) return;
    var ex = ed.items.filter(function (x) { return low(x.name) === low(p.name); })[0];
    if (ex) ex.qty = Math.min(9999, N(ex.qty) + 1); else ed.items.push({name: String(p.name).trim(), unit: p.unit || 'шт.', qty: 1});
    ed.q = ''; draw();
    var qi = document.getElementById('svQ'); if (qi) qi.focus();
  }
  function qty(i, d) {
    var x = ed.items[i]; if (!x) return;
    x.qty = Math.max(0, Math.min(9999, N(x.qty) + d));
    if (x.qty <= 0) ed.items.splice(i, 1);
    draw();
  }

  /* ── голосовая заметка ── */
  async function startRec() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { err('Этот браузер не умеет записывать звук. Надиктуйте текст микрофоном клавиатуры.'); return; }
    if (!window.kpDisk) { err('Диск недоступен'); return; }
    var st = await kpDisk.status().catch(function () { return {}; });
    if (!st.connected) { err('Диск компании не подключён — голосовую сохранить некуда. Директор подключает его в настройках.'); return; }
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); }
    catch (e) { err('Нет доступа к микрофону. Разрешите его в настройках браузера.'); return; }
    var type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); })[0] || '';
    var mr = new MediaRecorder(stream, type ? {mimeType: type} : undefined), chunks = [];
    rec = {mr: mr, stream: stream, sec: 0, t0: Date.now(), cancel: false, id: ed.id};
    mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = function () {
      var r = rec; rec = null; stream.getTracks().forEach(function (t) { t.stop(); });
      if (r && r.tick) clearInterval(r.tick);
      if (!r || r.cancel || !chunks.length) { draw(); return; }
      upload(new Blob(chunks, {type: mr.mimeType || type || 'audio/webm'}), r);
    };
    mr.start(1000);
    rec.tick = setInterval(function () {
      if (!rec) return; rec.sec = Math.round((Date.now() - rec.t0) / 1000);
      var b = document.getElementById('svRec'); if (b) b.innerHTML = kpIco('stop') + ' Остановить · ' + mmss(rec.sec);
      if (rec.sec >= 300) stopRec(false);
    }, 500);
    err(''); draw();
  }
  function stopRec(cancel) { if (!rec) return; rec.cancel = !!cancel; try { rec.mr.stop(); } catch (e) {} }
  async function upload(blob, r) {
    var j = job(r.id); if (!j) return;
    var ext = /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
    var qs = j.quoteSnapshot || {};
    var dir = kpDisk.dealDir(j.clientName, j.phone, qs.quoteNum || '', j.address) + '/Выезды/' + (j.date || 'без даты') + ' ' + (VTYPE[j.visitType] || 'Выезд') + ' #' + j.id;
    var b = document.getElementById('svRec'); if (b) { b.disabled = true; b.textContent = 'Сохраняю на диск…'; }
    try {
      var path = await kpDisk.upload(dir, 'голос_' + new Date().toTimeString().slice(0, 8).replace(/:/g, '-') + '.' + ext, blob, j.id);
      if (ed && ed.id === String(r.id)) {
        ed.voices.push({path: path, sec: r.sec, at: new Date().toISOString(), by: me() || ''});
        var res = await save(r.id, payload(), false);   // сразу в выезд, чтобы заметка не потерялась
        if (!res.ok) err(res.message || 'Не удалось сохранить');
        draw(); msg('Голосовая заметка сохранена');
      }
    } catch (e) { err(e.message || 'Не удалось загрузить на диск'); draw(); }
  }

  function payload() { return {items: ed.items.map(function (x) { return {name: x.name, unit: x.unit, qty: N(x.qty)}; }), text: ed.text, voices: ed.voices}; }
  async function doSave(send) {
    if (!ed || busy) return;
    if (rec) { err('Сначала остановите запись'); return; }
    busy = true;
    var btns = document.querySelectorAll('#svOv [data-sv-save]'); [].forEach.call(btns, function (x) { x.disabled = true; });
    var r = await save(ed.id, payload(), send);
    busy = false; [].forEach.call(btns, function (x) { x.disabled = false; });
    if (!r.ok) { err(r.message || 'Не удалось сохранить'); return; }
    close(); msg(send ? 'Осмотр отправлен менеджеру' : 'Осмотр сохранён');
  }

  /* ── КП из осмотра ── */
  function makeKp(id) {
    var j = job(id), s = sv(j);
    if (!j || !s) { msg('Осмотр не найден', 'error'); return; }
    var go = function () {
      close();
      var cat = {}; works().forEach(function (p) { cat[low(p.name)] = p; });
      var set = function (k, v) { var el = document.getElementById(k); if (el) el.value = v || ''; };
      set('c-name', j.clientName); set('c-phone', typeof stripDialCodeForInput === 'function' ? stripDialCodeForInput(j.phone || '') : j.phone);
      set('c-email', ''); set('c-city', ''); set('c-addr', j.address);
      set('c-notes', s.text ? 'Осмотр ' + String(j.date || '').split('-').reverse().join('.') + (s.sentBy ? ' (' + s.sentBy + ')' : '') + ': ' + s.text : '');
      set('discountVal', ''); set('prepayVal', '');
      if (typeof kpOrgFill === 'function') kpOrgFill(null);
      var miss = 0;
      services = (s.items || []).map(function (x) {
        var p = cat[low(x.name)]; if (!p) miss++;
        return {name: x.name, price: clampMoneyValue(p ? p.price : 0), qty: clampQtyValue(x.qty), unit: normalizeUnit((p && p.unit) || x.unit), locked: false};
      });
      equipment = []; extraStages = []; quotePhotos = [];
      window._kpEditSourceId = null; window._kpEditBaseLog = null; window._kpLastSaved = null; window._kpDraftNum = null; window._kpFromSurvey = String(j.id);
      if (typeof hideUpdateKpBtn === 'function') hideUpdateKpBtn();
      if (typeof renderPhotos === 'function') renderPhotos();
      showPage('new', null); jumpStep(2); renderEquipment(); renderServices();
      msg(miss ? 'Работы из осмотра в КП. ' + miss + ' нет в каталоге — проставьте цену' : 'Работы из осмотра в КП — добавьте оборудование', miss ? 'error' : 'success');
    };
    if (typeof appConfirm === 'function') appConfirm('Начать новое КП из осмотра? Несохранённое КП в форме будет заменено.', go); else go();
  }

  /* ── ссылка из уведомления: #survey-123 ── */
  function goHash(h) {
    var id = (String(h || '').match(/^#survey-(\d+)$/) || [])[1]; if (!id) return;
    var tries = 0, t = setInterval(function () {
      if (++tries > 120) { clearInterval(t); return; }
      var j = job(id); if (!j || typeof navTo !== 'function') return;
      clearInterval(t);
      navTo('schedule');
      if (j.date && window.selectScheduleDate) selectScheduleDate(j.date);
      setTimeout(function () { openSv(id); }, 300);
    }, 250);
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-sv-open],[data-sv-kp],[data-sv-close],[data-sv-q],[data-sv-add],[data-sv-vdel],[data-sv-rec],[data-sv-save]');
    if (!t) return;
    if (t.hasAttribute('data-sv-open')) openSv(t.getAttribute('data-sv-open'));
    else if (t.hasAttribute('data-sv-kp')) makeKp(t.getAttribute('data-sv-kp'));
    else if (t.hasAttribute('data-sv-close')) close();
    else if (!ed) return;
    else if (t.hasAttribute('data-sv-q')) qty(+t.getAttribute('data-sv-q'), +t.getAttribute('data-d'));
    else if (t.hasAttribute('data-sv-add')) add(t.getAttribute('data-sv-add'));
    else if (t.hasAttribute('data-sv-vdel')) { ed.voices.splice(+t.getAttribute('data-sv-vdel'), 1); draw(); }
    else if (t.hasAttribute('data-sv-rec')) { if (rec) stopRec(false); else startRec(); }
    else if (t.hasAttribute('data-sv-save')) doSave(t.getAttribute('data-sv-save') === '1');
  });

  (function hook() { if (!wrap()) setTimeout(hook, 400); })();
  if (/^#survey-\d+$/.test(location.hash)) { var h0 = location.hash; history.replaceState(null, '', location.pathname + location.search); goHash(h0); }

  Object.assign(window, {kpSurveyOpen: openSv, kpSurveyMakeKp: makeKp, kpSurveyGo: goHash});
})();
