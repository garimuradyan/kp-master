/* Шаг 11г «Карта в „Графике“» (migration_45, приёмник /geo/locate).
   • Директор / админ / менеджер: кнопка «Карта» в «Графике» — выезды выбранного дня на карте OpenStreetMap
     (Leaflet грузится только при открытии), у каждого мастера свой цвет, номера по времени, примерные км.
     Координаты адреса находит приёмник (DaData) и хранит в выезде (data.geo) — второй раз не ищем.
   • Новый выезд: после ввода адреса — подсказка «Рядом в этот день: мастер — адрес (0,4 км)», кнопка «Поставить ему».
   • Мастер: «Мой маршрут на день» — адреса по порядку, «Маршрут» к каждому и весь день в Яндекс Картах / Навигаторе. */
(function () {
  'use strict';

  var API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://localhost:8787' : 'https://api.kpmaster.online';
  // подпись карты без флага (по умолчанию Leaflet 1.9 ставит флаг перед своим названием)
  var LF_PREFIX = '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>';
  var LJS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', LJS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
  var LCSS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css', LCSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
  var COLORS = ['#2563eb', '#d9480f', '#0f9d58', '#9333ea', '#c2185b', '#0891b2', '#b45309', '#4b5563'];
  var VL = {inspection: 'Осмотр', first_stage: 'Первый этап', second_stage: 'Второй этап', one_stage: 'Монтаж', route: 'Трасса', ready_route: 'Монтаж на трассу', maintenance: 'ТО', repair: 'Ремонт', warranty: 'Гарантия'};
  var lib = null, map = null, layer = null, busy = false, asked = {}, week = false;
  var WDN = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  function plus(k, n) { var m = String(k).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return k; var d = new Date(+m[1], +m[2] - 1, +m[3] + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function wdn(k) { var m = String(k).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? WDN[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] : ''; }
  function rangeJobs(a, b) { return jobs().filter(function (j) { return j.date >= a && j.date <= b && addr(j); }).sort(function (x, y) { return (x.date + (x.start || '')).localeCompare(y.date + (y.start || '')); }); }
  async function geoFill(list) {
    var need = list.filter(function (j) { return /^\d+$/.test(String(j.id)) && !geoOk(j) && !geoMiss(j) && !asked[j.id + '|' + addr(j)]; }).slice(0, 40);
    if (!need.length) return null;
    need.forEach(function (j) { asked[j.id + '|' + addr(j)] = 1; });
    var r = await locate(need.map(function (j) { return {id: String(j.id), a: addr(j)}; }));
    if (r && r.ok) (r.items || []).forEach(function (x) {
      var j = jobs().filter(function (y) { return String(y.id) === String(x.id); })[0];
      if (j) j.geo = x.miss ? {miss: true, a: x.a} : {lat: x.lat, lon: x.lon, a: x.a};
    });
    return r;
  }

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function isStaff() { var r = role(); return r === 'director' || r === 'admin' || r === 'manager'; }
  function me() { return String((window.currentEmployeeData && currentEmployeeData.name) || '').trim(); }
  function jobs() { return window.getScheduleJobs ? getScheduleJobs() : []; }
  function day() { return window.kpScheduleDay ? kpScheduleDay() : ''; }
  function d2(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] : ''; }
  function addr(j) { return String(j.address || '').trim(); }
  function geoOk(j) { var g = j.geo; return g && !g.miss && g.a === addr(j) && isFinite(g.lat) && isFinite(g.lon); }
  function geoMiss(j) { var g = j.geo; return g && g.miss && g.a === addr(j); }
  function dayJobs(d) { return jobs().filter(function (j) { return j.date === d && addr(j); }).sort(function (a, b) { return String(a.start || '').localeCompare(String(b.start || '')); }); }
  function km(a, b) {
    var R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
    var x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }
  function fkm(v) { return v < 1 ? (Math.round(v * 10) / 10).toString().replace('.', ',') + ' км' : Math.round(v) + ' км'; }
  function city() { var s = window.settings || {}; return String(s.city || '').trim(); }
  function open() { try { return localStorage.getItem('kp_sch_map') === '1'; } catch (e) { return false; } }
  function setOpen(v) { try { localStorage.setItem('kp_sch_map', v ? '1' : '0'); } catch (e) {} }
  // для маршрута нужен только дом: квартира, подъезд, этаж, домофон и примечания отрезаем (как в приёмнике)
  function clean(a) {
    var s = String(a || '').replace(/\s+/g, ' ').trim();
    var cut = s.search(/(?:^|[\s,.;(])(?:кв\.?|квартира|комн\.?|комната|под\.?|подъезд|подьезд|п-д|эт\.?|этаж|домофон|код|офис|оф\.?|пом\.?|помещение|секция|блок-секция|вход|въезд|ориентир|напротив|рядом|тел\.?)(?=[\s\d.,:№-]|$)/i);
    if (cut > 0) s = s.slice(0, cut);
    return s.replace(/[\s,.;:-]+$/, '').trim() || String(a || '').trim();
  }
  function yaRoute(list) { var c = city(); return 'https://yandex.ru/maps/?rtt=auto&rtext=~' + list.map(function (a) { a = clean(a); return encodeURIComponent(c && a.toLowerCase().indexOf(c.toLowerCase()) < 0 ? c + ', ' + a : a); }).join('~'); }

  async function locate(items) {
    if (!items.length) return {ok: true, items: []};
    try {
      var r = await fetch(API + '/geo/locate', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(Object.assign({}, rpcAuthParams(), {city: city(), items: items}))});
      return await r.json();
    } catch (e) { return {ok: false, code: 'net'}; }
  }
  function loadLib() {
    if (window.L) return Promise.resolve(true);
    if (lib) return lib;
    lib = new Promise(function (res) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = LCSS; l.integrity = LCSS_SRI; l.crossOrigin = 'anonymous'; document.head.appendChild(l);
      var s = document.createElement('script'); s.src = LJS; s.integrity = LJS_SRI; s.crossOrigin = 'anonymous';
      s.onload = function () { res(true); }; s.onerror = function () { lib = null; res(false); };
      document.head.appendChild(s);
    });
    return lib;
  }

  /* ── карточка «Карта дня» / «Мой маршрут» ── */
  function ensureCard() {
    var lay = document.querySelector('#page-schedule .schedule-layout'); if (!lay) return null;
    var c = document.getElementById('schMapCard');
    if (!c) { c = document.createElement('div'); c.id = 'schMapCard'; c.className = 'card sch-map-card'; lay.parentNode.insertBefore(c, lay.nextSibling); }
    var tb = document.querySelector('#page-schedule .schedule-toolbar');
    if (tb && !document.getElementById('schMapBtn') && isStaff()) {
      tb.insertAdjacentHTML('beforeend', '<button class="btn btn-ghost btn-sm" id="schMapBtn" data-map-toggle aria-pressed="false">' + kpIco('map') + ' Карта</button>');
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

  function drawMaster(c) {
    var d = day(), list = dayJobs(d).filter(function (j) { return j.assigned_master === me(); });
    c.innerHTML = '<div class="card-title">Мой маршрут на ' + E(d2(d)) + '</div>' + (list.length ?
      list.map(function (j, i) {
        return '<div class="sch-map-row"><span class="sch-map-n">' + (i + 1) + '</span><span class="sch-map-a">' + E(j.start || '') + ' · ' + E(VL[j.visitType] || 'Выезд') + ' · ' + E(addr(j)) + '</span>' +
          '<a class="fin-link" href="' + E(yaRoute([addr(j)])) + '" target="_blank" rel="noopener">Маршрут</a></div>';
      }).join('') + (list.length > 1 ? '<a class="btn btn-ghost btn-sm sch-map-all" href="' + E(yaRoute(list.map(addr))) + '" target="_blank" rel="noopener">Весь день в Яндекс Картах</a>' : '')
      : '<div class="fin-muted fin-small">В этот день выездов с адресом нет</div>');
  }

  async function drawStaff(c) {
    var d = day(), list = week ? rangeJobs(d, plus(d, 6)) : dayJobs(d);
    var need = list.filter(function (j) { return /^\d+$/.test(String(j.id)) && !geoOk(j) && !geoMiss(j) && !asked[j.id + '|' + addr(j)]; });
    if (!c.querySelector('#schMap')) {
      c.innerHTML = '<div class="sch-map-head"><div class="card-title"><span id="schMapTtl">Карта дня</span> <span class="fin-muted fin-small" id="schMapDay"></span></div>' +
        '<div class="sch-map-seg" role="group" aria-label="Период карты"><button type="button" class="btn btn-ghost btn-sm" data-map-week="0">День</button><button type="button" class="btn btn-ghost btn-sm" data-map-week="1">Неделя</button></div></div>' +
        '<div class="sch-map-wrap"><div id="schMap" class="sch-map" role="region" aria-label="Карта выездов"></div><div id="schMapList" class="sch-map-list"></div></div>' +
        '<div class="fin-muted fin-small" id="schMapNote"></div>';
      map = null;
    }
    document.getElementById('schMapDay').textContent = week ? d2(d) + ' – ' + d2(plus(d, 6)) : d2(d);
    document.getElementById('schMapTtl').textContent = week ? 'Карта недели' : 'Карта дня';
    [].forEach.call(c.querySelectorAll('[data-map-week]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-map-week') === (week ? '1' : '0'))); });
    if (need.length && !busy) {
      busy = true;
      need.forEach(function (j) { asked[j.id + '|' + addr(j)] = 1; });
      document.getElementById('schMapNote').textContent = 'Ищу адреса на карте: ' + need.length + '…';
      var r = await locate(need.slice(0, 40).map(function (j) { return {id: String(j.id), a: addr(j)}; }));
      busy = false;
      if (r && r.ok) (r.items || []).forEach(function (x) {
        var j = jobs().filter(function (y) { return String(y.id) === String(x.id); })[0];
        if (j) j.geo = x.miss ? {miss: true, a: x.a} : {lat: x.lat, lon: x.lon, a: x.a};
      });
      else document.getElementById('schMapNote').textContent = r && r.code === 'off' ? 'Поиск адресов не подключён (нет ключа DaData у сервера)' : r && r.code === 'limit' ? 'Лимит поиска адресов на сегодня исчерпан' : 'Не удалось найти адреса — проверьте интернет';
      if (r && r.ok) return drawStaff(c);
    }
    var ok = await loadLib();
    if (!ok) { document.getElementById('schMapNote').textContent = 'Карта не загрузилась — проверьте интернет'; return; }
    var el = document.getElementById('schMap'); if (!el) return;
    if (!map || map.getContainer() !== el) {
      map = L.map(el, {scrollWheelZoom: false});
      map.attributionControl.setPrefix(LF_PREFIX);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(map);
      layer = L.layerGroup().addTo(map);
    }
    layer.clearLayers();
    var by = {}, order = [], pts = [];
    list.forEach(function (j) { var m = j.assigned_master || 'Без мастера'; if (!by[m]) { by[m] = []; order.push(m); } by[m].push(j); });
    var html = '', miss = 0;
    order.forEach(function (m, mi) {
      var col = COLORS[mi % COLORS.length], dist = 0, byDay = {};
      by[m].filter(geoOk).forEach(function (j) { (byDay[j.date] = byDay[j.date] || []).push(j); });
      Object.keys(byDay).forEach(function (k) {
        var g = byDay[k];
        for (var i = 1; i < g.length; i++) dist += km(g[i - 1].geo, g[i].geo) * 1.3;
        if (g.length > 1) L.polyline(g.map(function (j) { return [j.geo.lat, j.geo.lon]; }), {color: col, weight: 3, dashArray: '6 5', opacity: .8}).addTo(layer);
      });
      html += '<div class="sch-map-m" style="--c:' + col + '"><span class="sch-map-dot"></span><b>' + E(m) + '</b> · ' + by[m].length + ' ' + (by[m].length === 1 ? 'выезд' : by[m].length < 5 ? 'выезда' : 'выездов') + (dist && !week ? ' · ~' + fkm(dist) : '') + '</div>';
      by[m].forEach(function (j, i) {
        var has = geoOk(j); if (!has) miss++;
        var lab = week ? wdn(j.date) : String(i + 1);
        html += '<button type="button" class="sch-map-row sch-map-btn" data-map-job="' + E(j.id) + '"><span class="sch-map-n" style="background:' + col + '">' + lab + '</span><span class="sch-map-a">' + (week ? E(d2(j.date)) + ' ' : '') + E(j.start || '') + ' ' + E(VL[j.visitType] || '') + ' · ' + E(addr(j)) + (has ? '' : ' <i class="fin-muted">— нет на карте</i>') + '</span></button>';
        if (has) {
          var mk = L.marker([j.geo.lat, j.geo.lon], {icon: L.divIcon({className: 'sch-pin', html: '<span style="background:' + col + '">' + lab + '</span>', iconSize: [26, 26], iconAnchor: [13, 13]})})
            .bindPopup('<b>' + (week ? E(wdn(j.date) + ' ' + d2(j.date)) + ' ' : '') + E(j.start || '') + ' ' + E(VL[j.visitType] || '') + '</b><br>' + E(j.clientName || '') + '<br>' + E(addr(j)) + '<br>' + E(m)).addTo(layer);
          mk._kpJob = j.id; pts.push([j.geo.lat, j.geo.lon]);
        }
      });
    });
    document.getElementById('schMapList').innerHTML = html || '<div class="fin-muted fin-small">' + (week ? 'На этой неделе' : 'В этот день') + ' выездов с адресом нет</div>';
    var note = document.getElementById('schMapNote');
    if (!busy) note.textContent = miss ? 'Нет на карте: ' + miss + ' — адрес не найден, уточните его в выезде (город, улица, дом).' : (list.length ? (week ? 'На значках — день недели. Видно, кому и в какой день по пути новый адрес.' : 'Км — примерно, по прямой с запасом на дороги.') : '');
    setTimeout(function () {
      map.invalidateSize();
      if (pts.length > 1) map.fitBounds(pts, {padding: [30, 30], maxZoom: 15});
      else if (pts.length) map.setView(pts[0], 14);
      else map.setView([55.75, 37.62], 9);
    }, 50);
  }

  /* ── «Подобрать день по карте» в окне выезда ── */
  var pk = {map: null, days: 14, a: '', x: null};
  function pickBtn() {
    var a = document.getElementById('schAddress'); if (!a) return null;
    var h = document.getElementById('schPickRow');
    if (!h) {
      h = document.createElement('div'); h.id = 'schPickRow'; h.className = 'sch-pick-row';
      h.innerHTML = '<button type="button" class="btn btn-ghost btn-sm" data-map-pick>' + kpIco('map') + ' Подобрать день по карте</button>';
      a.parentNode.appendChild(h);
    }
    h.hidden = !isStaff();
    return h;
  }
  function pickClose() { var o = document.getElementById('mapPickOv'); if (o) o.remove(); pk.map = null; }
  function masterColors(list) {
    var ms = [], src = (window.employeesData && employeesData.length) ? employeesData : (window.teamData || []);
    src.forEach(function (e) { if (e.role === 'master' && e.name && ms.indexOf(e.name) < 0) ms.push(e.name); });
    list.forEach(function (j) { if (j.assigned_master && ms.indexOf(j.assigned_master) < 0) ms.push(j.assigned_master); });
    var c = {}; ms.forEach(function (m, i) { c[m] = COLORS[i % COLORS.length]; });
    return c;
  }
  async function openPick() {
    var a = String((document.getElementById('schAddress') || {}).value || '').trim();
    if (a.length < 5) { if (typeof toast === 'function') toast('Сначала впишите адрес', 'error'); return; }
    pickClose();
    pk.a = a; pk.x = null;
    var ov = document.createElement('div'); ov.className = 'fld-sign-ov map-pick-ov'; ov.id = 'mapPickOv';
    ov.innerHTML = '<div class="fld-sign map-pick" role="dialog" aria-modal="true" aria-label="Подобрать день по карте">' +
      '<div class="fld-sign-h"><b>Подобрать день по карте</b><button class="fin-x" data-map-pclose aria-label="Закрыть">×</button></div>' +
      '<div class="map-pick-top"><span class="map-pick-a"><span class="map-pick-star">★</span> <span id="mapPickAddr"></span></span>' +
      '<span class="sch-map-seg" role="group" aria-label="Период">' + [7, 14, 21].map(function (d) {
        return '<button type="button" class="btn btn-ghost btn-sm" data-map-pdays="' + d + '" aria-pressed="' + (d === pk.days) + '">' + (d / 7) + ' нед.</button>';
      }).join('') + '</span></div>' +
      '<div class="map-pick-wrap"><div id="mapPick" class="sch-map map-pick-map" role="region" aria-label="Карта выездов"></div><div id="mapPickList" class="sch-map-list"></div></div>' +
      '<div class="fin-muted fin-small" id="mapPickNote">Ищу адреса…</div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) pickClose(); });
    document.body.appendChild(ov);
    document.getElementById('mapPickAddr').textContent = a;
    var r = await locate([{id: '0', a: a}]);
    var x = r && r.ok && (r.items || [])[0];
    pk.x = x && !x.miss ? x : null;
    drawPick(r && !r.ok ? r.code : '');
  }
  async function drawPick(code) {
    var note = document.getElementById('mapPickNote'); if (!note) return;
    var t = new Date(), from = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    var id = String((document.getElementById('scheduleEditId') || {}).value || '');
    var pool = rangeJobs(from, plus(from, pk.days - 1)).filter(function (j) { return j.assigned_master && String(j.id) !== id; });
    for (var n = 0; n < 3; n++) { var g = await geoFill(pool); if (!g || !g.ok) break; }
    if (!document.getElementById('mapPick')) return;
    var ok = await loadLib();
    if (!ok) { note.textContent = 'Карта не загрузилась — проверьте интернет'; return; }
    var el = document.getElementById('mapPick'); if (!el) return;
    if (!pk.map) {
      pk.map = L.map(el, {scrollWheelZoom: true});
      pk.map.attributionControl.setPrefix(LF_PREFIX);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(pk.map);
      pk.layer = L.layerGroup().addTo(pk.map);
    }
    pk.layer.clearLayers();
    var col = masterColors(pool), pts = [], x = pk.x;
    var rows = pool.filter(geoOk).map(function (j) { return {j: j, k: x ? km(x, j.geo) : null}; });
    if (x) rows.sort(function (p, q) { return p.k - q.k; });
    rows.forEach(function (o) {
      var j = o.j, c = col[j.assigned_master] || COLORS[0], dd = String(j.date).slice(8, 10).replace(/^0/, '');
      var mk = L.marker([j.geo.lat, j.geo.lon], {icon: L.divIcon({className: 'sch-pin', html: '<span style="background:' + c + '">' + dd + '</span>', iconSize: [26, 26], iconAnchor: [13, 13]})})
        .bindPopup('<b>' + E(wdn(j.date) + ' ' + d2(j.date)) + (j.start ? ' в ' + E(j.start) : '') + '</b><br>' + E(j.assigned_master) + '<br>' + E(addr(j)) +
          (o.k != null ? '<br>до нового адреса ' + fkm(o.k) : '') + '<br><button type="button" class="btn btn-primary btn-sm map-put" data-map-put="' + E(j.id) + '">Поставить сюда</button>').addTo(pk.layer);
      mk._kpJob = j.id; pts.push([j.geo.lat, j.geo.lon]);
    });
    if (x) {
      L.marker([x.lat, x.lon], {zIndexOffset: 1000, icon: L.divIcon({className: 'sch-pin map-pick-new', html: '<span>★</span>', iconSize: [32, 32], iconAnchor: [16, 16]})})
        .bindPopup('<b>Новый выезд</b><br>' + E(pk.a)).addTo(pk.layer);
    }
    var used = {}; rows.forEach(function (o) { used[o.j.assigned_master] = 1; });
    var legend = Object.keys(used).map(function (m) { return '<span class="map-pick-lg" style="--c:' + col[m] + '"><span class="sch-map-dot"></span><b></b></span>'; }).join('');
    var list = document.getElementById('mapPickList');
    list.innerHTML = (legend ? '<div class="map-pick-legend">' + legend + '</div>' : '') + (rows.length ? rows.map(function (o) {
      var j = o.j, c = col[j.assigned_master] || COLORS[0];
      return '<div class="sch-map-row"><span class="sch-map-n" style="background:' + c + '">' + String(j.date).slice(8, 10).replace(/^0/, '') + '</span>' +
        '<button type="button" class="sch-map-a map-pick-go" data-map-job="' + E(j.id) + '">' + E(wdn(j.date) + ' ' + d2(j.date)) + ' · <b></b> — ' + E(addr(j)) + (o.k != null ? ' <i class="fin-muted">' + fkm(o.k) + '</i>' : '') + '</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-map-put="' + E(j.id) + '">Сюда</button></div>';
    }).join('') : '<div class="fin-muted fin-small">Выездов с мастером на этот срок нет</div>');
    var lb = list.querySelectorAll('.map-pick-lg b'); Object.keys(used).forEach(function (m, i) { lb[i].textContent = m; });
    var nb = list.querySelectorAll('.map-pick-go b'); rows.forEach(function (o, i) { nb[i].textContent = o.j.assigned_master; });
    var miss = pool.filter(function (j) { return !geoOk(j); }).length;
    note.textContent = (!x ? (code === 'off' ? 'Поиск адресов не подключён. ' : 'Новый адрес не нашёлся на карте — уточните город, улицу и дом. ') : 'Звезда — новый адрес, цифра на значке — число месяца, цвет — мастер. Нажмите на выезд → «Поставить сюда». ') +
      (miss ? 'Без точки на карте: ' + miss + '.' : '');
    setTimeout(function () {
      if (!pk.map) return;
      pk.map.invalidateSize();
      var all = pts.concat(x ? [[x.lat, x.lon]] : []);
      if (x) pk.map.setView([x.lat, x.lon], 12);
      else if (all.length > 1) pk.map.fitBounds(all, {padding: [30, 30], maxZoom: 14});
      else if (all.length) pk.map.setView(all[0], 13);
      else pk.map.setView([55.75, 37.62], 9);
    }, 60);
  }
  function putTo(id) {
    var j = jobs().filter(function (y) { return String(y.id) === String(id); })[0]; if (!j) return;
    var s = document.getElementById('schMaster'), m = j.assigned_master;
    if (s) { if (![].some.call(s.options, function (o) { return o.value === m; })) s.add(new Option(m, m)); s.value = m; }
    var dt = document.getElementById('schDate'); if (dt) { dt.value = j.date; dt.dispatchEvent(new Event('change', {bubbles: true})); }
    if (s) s.dispatchEvent(new Event('change', {bubbles: true}));
    pickClose();
    if (typeof toast === 'function') toast('Поставлено: ' + wdn(j.date) + ' ' + d2(j.date) + ', ' + m + ' — проверьте время');
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-map-toggle],[data-map-job],[data-map-week],[data-map-pick],[data-map-pclose],[data-map-pdays],[data-map-put]');
    if (!t) return;
    if (t.hasAttribute('data-map-toggle')) { setOpen(!open()); render(); }
    else if (t.hasAttribute('data-map-job')) {
      var id = t.getAttribute('data-map-job'), M = t.closest('#mapPickOv') ? pk.map : map, LY = t.closest('#mapPickOv') ? pk.layer : layer;
      if (M && LY) LY.eachLayer(function (l) { if (l._kpJob && String(l._kpJob) === id) { M.setView(l.getLatLng(), 15); l.openPopup(); } });
    } else if (t.hasAttribute('data-map-week')) { week = t.getAttribute('data-map-week') === '1'; render(); }
    else if (t.hasAttribute('data-map-pick')) openPick();
    else if (t.hasAttribute('data-map-pclose')) pickClose();
    else if (t.hasAttribute('data-map-pdays')) {
      pk.days = +t.getAttribute('data-map-pdays');
      [].forEach.call(document.querySelectorAll('[data-map-pdays]'), function (b) { b.setAttribute('aria-pressed', String(b === t)); });
      drawPick();
    } else if (t.hasAttribute('data-map-put')) putTo(t.getAttribute('data-map-put'));
  });

  (function hook() {
    if (typeof window.renderSchedule !== 'function') { setTimeout(hook, 400); return; }
    if (window.renderSchedule.__map) return;
    var orig = window.renderSchedule;
    window.renderSchedule = function () { var r = orig.apply(this, arguments); try { render(); } catch (e) {} return r; };
    window.renderSchedule.__map = true;
    var pg = document.getElementById('page-schedule'); if (pg && pg.classList.contains('active')) render();
  })();
  var _om = null;
  (function hookModal() {
    if (typeof window.openScheduleModal !== 'function') { setTimeout(hookModal, 400); return; }
    if (window.openScheduleModal.__map) return;
    _om = window.openScheduleModal;
    window.openScheduleModal = function () { var r = _om.apply(this, arguments); pickBtn(); return r; };
    window.openScheduleModal.__map = true;
  })();
})();
