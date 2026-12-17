/* Маршруты в «Графике» (решение владельца 17.12.2026: своей карты и поиска адресов через сторонние сервисы нет).
   Адреса никуда не отправляются: это обычные ссылки, сотрудник сам открывает Яндекс Карты или 2ГИС.
   • Директор / админ / менеджер: кнопка «Маршруты» — выезды выбранного дня по мастерам, у каждого мастера
     «Маршрут в Яндекс Картах» (все адреса дня по времени), у каждого адреса — «Яндекс» и «2ГИС».
   • Мастер: «Мой маршрут на день» — адреса по порядку, «Маршрут» и «2ГИС» к каждому, весь день в Яндекс Картах.
   • Окно выезда: под адресом — «Открыть в Яндекс Картах / 2ГИС».
   Своя карта (OpenStreetMap на нашем сервере) — после переезда; Яндекс / 2ГИС по лицензии — после продаж. */
(function () {
  'use strict';

  var VL = {inspection: 'Осмотр', first_stage: 'Первый этап', second_stage: 'Второй этап', one_stage: 'Монтаж', route: 'Трасса', ready_route: 'Монтаж на трассу', maintenance: 'ТО', repair: 'Ремонт', warranty: 'Гарантия'};

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function isStaff() { var r = role(); return r === 'director' || r === 'admin' || r === 'manager'; }
  function me() { return String((window.currentEmployeeData && currentEmployeeData.name) || '').trim(); }
  function jobs() { return window.getScheduleJobs ? getScheduleJobs() : []; }
  function day() { return window.kpScheduleDay ? kpScheduleDay() : ''; }
  function d2(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] : ''; }
  function addr(j) { return String(j.address || '').trim(); }
  function dayJobs(d) { return jobs().filter(function (j) { return j.date === d && addr(j); }).sort(function (a, b) { return String(a.start || '').localeCompare(String(b.start || '')); }); }
  function city() { var s = window.settings || {}; return String(s.city || '').trim(); }
  function open() { try { return localStorage.getItem('kp_sch_map') === '1'; } catch (e) { return false; } }
  function setOpen(v) { try { localStorage.setItem('kp_sch_map', v ? '1' : '0'); } catch (e) {} }
  function plural(n) { return n === 1 ? 'выезд' : n > 1 && n < 5 ? 'выезда' : 'выездов'; }
  // для карты нужен только дом: квартира, подъезд, этаж, домофон и примечания отрезаем
  function clean(a) {
    var s = String(a || '').replace(/\s+/g, ' ').trim();
    var cut = s.search(/(?:^|[\s,.;(])(?:кв\.?|квартира|комн\.?|комната|под\.?|подъезд|подьезд|п-д|эт\.?|этаж|домофон|код|офис|оф\.?|пом\.?|помещение|секция|блок-секция|вход|въезд|ориентир|напротив|рядом|тел\.?)(?=[\s\d.,:№-]|$)/i);
    if (cut > 0) s = s.slice(0, cut);
    return s.replace(/[\s,.;:-]+$/, '').trim() || String(a || '').trim();
  }
  // перед адресом — город компании из «Настроек», если его в адресе нет
  function full(a) { var c = city(); a = clean(a); return c && a.toLowerCase().indexOf(c.toLowerCase()) < 0 ? c + ', ' + a : a; }
  // маршрут от того места, где сейчас человек, через все адреса по порядку
  function yaRoute(list) { return 'https://yandex.ru/maps/?rtt=auto&rtext=~' + list.map(function (a) { return encodeURIComponent(full(a)); }).join('~'); }
  function yaPlace(a) { return 'https://yandex.ru/maps/?text=' + encodeURIComponent(full(a)); }
  function gisPlace(a) { return 'https://2gis.ru/search/' + encodeURIComponent(full(a)); }
  function link(href, text, cls) { return '<a class="' + (cls || 'fin-link') + '" href="' + E(href) + '" target="_blank" rel="noopener noreferrer">' + text + '</a>'; }

  /* ── карточка «Маршруты» / «Мой маршрут» ── */
  function ensureCard() {
    var lay = document.querySelector('#page-schedule .schedule-layout'); if (!lay) return null;
    var c = document.getElementById('schMapCard');
    if (!c) { c = document.createElement('div'); c.id = 'schMapCard'; c.className = 'card sch-map-card'; lay.parentNode.insertBefore(c, lay.nextSibling); }
    var tb = document.querySelector('#page-schedule .schedule-toolbar');
    if (tb && !document.getElementById('schMapBtn') && isStaff()) {
      tb.insertAdjacentHTML('beforeend', '<button class="btn btn-ghost btn-sm" id="schMapBtn" data-map-toggle aria-pressed="false">' + kpIco('map') + ' Маршруты</button>');
    }
    return c;
  }
  function render() {
    var c = ensureCard(); if (!c) return;
    if (role() === 'master') { c.hidden = false; drawMaster(c); return; }
    var b = document.getElementById('schMapBtn');
    if (!isStaff() || !open()) { c.hidden = true; if (b) b.setAttribute('aria-pressed', 'false'); return; }
    if (b) b.setAttribute('aria-pressed', 'true');
    c.hidden = false;
    drawStaff(c);
  }
  function row(j, i, master) {
    return '<div class="sch-map-row"><span class="sch-map-n">' + (i + 1) + '</span><span class="sch-map-a">' +
      (j.start ? E(j.start) + ' · ' : '') + E(VL[j.visitType] || 'Выезд') + ' · ' + E(addr(j)) + '</span>' +
      '<span class="sch-map-ln">' + (master ? link(yaRoute([addr(j)]), 'Маршрут') : link(yaPlace(addr(j)), 'Яндекс')) + link(gisPlace(addr(j)), '2ГИС') + '</span></div>';
  }

  function drawMaster(c) {
    var d = day(), list = dayJobs(d).filter(function (j) { return j.assigned_master === me(); });
    c.innerHTML = '<div class="card-title">Мой маршрут на ' + E(d2(d)) + '</div>' + (list.length ?
      list.map(function (j, i) { return row(j, i, true); }).join('') +
      (list.length > 1 ? link(yaRoute(list.map(addr)), kpIco('map') + ' Весь день в Яндекс Картах', 'btn btn-ghost btn-sm sch-map-all') : '')
      : '<div class="fin-muted fin-small">В этот день выездов с адресом нет. Выберите в календаре день с выездами — здесь появится маршрут каждого мастера в Яндекс Картах и кнопки «Яндекс» / «2ГИС» у каждого адреса.</div>');
  }

  function drawStaff(c) {
    var d = day(), list = dayJobs(d), by = {}, order = [];
    list.forEach(function (j) { var m = j.assigned_master || 'Без мастера'; if (!by[m]) { by[m] = []; order.push(m); } by[m].push(j); });
    var html = '<div class="card-title">Маршруты на ' + E(d2(d)) + '</div>';
    if (!list.length) html += '<div class="fin-muted fin-small">В этот день выездов с адресом нет. Выберите в календаре день с выездами — здесь появится маршрут мастеров в Яндекс Картах и кнопки «Яндекс» / «2ГИС» у каждого адреса.</div>';
    order.forEach(function (m) {
      var g = by[m];
      html += '<div class="sch-map-m"><span class="sch-map-who"><b>' + E(m) + '</b> · ' + g.length + ' ' + plural(g.length) + '</span>' +
        link(yaRoute(g.map(addr)), kpIco('map') + ' Маршрут в Яндекс Картах', 'btn btn-ghost btn-sm') + '</div>' +
        g.map(function (j, i) { return row(j, i, false); }).join('');
    });
    if (list.length) html += '<div class="fin-muted fin-small sch-map-note">Маршрут откроется в Яндекс Картах: адреса по времени, пробки и время в пути. Адреса никуда не отправляются — это обычная ссылка.</div>';
    c.innerHTML = html;
  }

  /* ── окно выезда: «Открыть в Яндекс Картах / 2ГИС» под адресом ── */
  function addrRow() {
    var a = document.getElementById('schAddress'); if (!a) return;
    var h = document.getElementById('schPickRow');
    if (!h) {
      h = document.createElement('div'); h.id = 'schPickRow'; h.className = 'sch-pick-row';
      a.parentNode.appendChild(h);
      a.addEventListener('input', fillRow);
    }
    fillRow();
  }
  function fillRow() {
    var a = document.getElementById('schAddress'), h = document.getElementById('schPickRow'); if (!a || !h) return;
    var v = String(a.value || '').trim();
    h.hidden = v.length < 5;
    h.innerHTML = v.length < 5 ? '' : '<span class="fin-muted fin-small">Открыть адрес:</span>' + link(yaPlace(v), 'Яндекс Карты') + link(gisPlace(v), '2ГИС');
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-map-toggle]');
    if (t) { setOpen(!open()); render(); }
  });

  (function hook() {
    if (typeof window.renderSchedule !== 'function') { setTimeout(hook, 400); return; }
    if (window.renderSchedule.__map) return;
    var orig = window.renderSchedule;
    window.renderSchedule = function () { var r = orig.apply(this, arguments); try { render(); } catch (e) {} return r; };
    window.renderSchedule.__map = true;
    var pg = document.getElementById('page-schedule'); if (pg && pg.classList.contains('active')) render();
  })();
  (function hookModal() {
    if (typeof window.openScheduleModal !== 'function') { setTimeout(hookModal, 400); return; }
    if (window.openScheduleModal.__map) return;
    var om = window.openScheduleModal;
    window.openScheduleModal = function () { var r = om.apply(this, arguments); try { addrRow(); } catch (e) {} return r; };
    window.openScheduleModal.__map = true;
  })();
})();
