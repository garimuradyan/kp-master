/* Ключ устройства (migration_76, решение владельца 23.12.2026). Подключён ДО app.js.
   Браузер создаёт пару RSA-OAEP, закрытый ключ неизвлекаемый; база присылает секрет подписи, зашифрованный этим ключом, —
   он сразу становится неизвлекаемым ключом HMAC (IndexedDB). Прочитать или скопировать их со страницы нельзя.
   Каждый запрос, где есть p_device_id / p_fingerprint, уходит с подписью «D1.<номер>.<время>.<hmac>» — подставляет обёртка fetch,
   разделам программы об этом знать не нужно. Ключ меняется раз в час; старше суток база не принимает.
   Подпись наружу не отдавать: никаких window.… с ключом или функцией подписи. LF. */
(function () {
  'use strict';
  var HOUR = 3600e3, F = window.fetch.bind(window), C = window.crypto && crypto.subtle;
  var URL_ = '', KEY = '', mem = null, dbp = null, clk = null, readyP = null;
  var HOSTS = /^https:\/\/([a-z0-9]+\.supabase\.co|api\.kpmaster\.online)\/|^http:\/\/(localhost|127\.0\.0\.1):8787\//;
  var enc = function (s) { return new TextEncoder().encode(s); };
  var hex = function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''); };
  var unb = function (s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

  /* ── хранилище ── */
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, no) {
      var r = indexedDB.open('kp_device', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('k'); };
      // хранилище занято (данные сайта чистят в другой вкладке): не висеть и не заводить новое устройство, а сказать, что делать
      var t = setTimeout(function () { dbp = null; var e = new Error('Браузер занят и не отдаёт ключ входа. Закройте все вкладки CRM и откройте её снова.'); e.kp = true; no(e); }, 6000);
      r.onsuccess = function () {
        clearTimeout(t); var d = r.result;
        d.onversionchange = function () { d.close(); dbp = null; };   // не мешать очистке данных сайта
        d.onclose = function () { dbp = null; };
        ok(d);
      };
      r.onerror = function () { clearTimeout(t); dbp = null; no(r.error); };
    });
    return dbp;
  }
  async function get() {
    try {
      var d = await db();
      return await new Promise(function (ok, no) { var q = d.transaction('k').objectStore('k').get('cur'); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { no(q.error); }; });
    } catch (e) { if (e && e.kp) throw e; return mem; }
  }
  async function put(v) {
    mem = v;
    try {
      var d = await db();
      await new Promise(function (ok, no) {
        var t = d.transaction('k', 'readwrite'); if (v) t.objectStore('k').put(v, 'cur'); else t.objectStore('k').delete('cur');
        t.oncomplete = ok; t.onerror = t.onabort = function () { no(t.error); };
      });
    } catch (e) {}
  }

  async function rpc(fn, a) {
    var r = await F(URL_ + '/rest/v1/rpc/' + fn, {method: 'POST', headers: {apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(a)});
    if (!r.ok) throw new TypeError('kp device ' + r.status);
    return r.json();
  }
  async function mac(k, s) { return hex(await C.sign('HMAC', k, enc(s))); }
  function unwrap(priv, b64) { return C.unwrapKey('raw', unb(b64), priv, {name: 'RSA-OAEP'}, {name: 'HMAC', hash: 'SHA-256', length: 256}, false, ['sign']); }

  /* ── часы сервера: на ПК время может быть любым ── */
  function setClock(now) { clk = {d: Date.now(), p: performance.now(), off: now - Date.now()}; }
  function clockOk() { return clk && Math.abs((Date.now() - clk.d) - (performance.now() - clk.p)) < 15000; }

  async function enroll() {
    if (!C) { var ec = new Error('Браузер не поддерживает защищённый вход. Обновите браузер.'); ec.kp = true; throw ec; }
    var kp = await C.generateKey({name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, false, ['wrapKey', 'unwrapKey']);
    var n = (await C.exportKey('jwk', kp.publicKey)).n.replace(/-/g, '+').replace(/_/g, '/');
    var old = null; try { old = localStorage.getItem('kp_device_id'); } catch (e) {}
    var r = await rpc('kp_device_enroll', {p_n: hex(unb(n + '==='.slice((n.length + 3) % 4))), p_old: old});
    if (!r.ok) { var er = new Error(r.message); er.kp = true; throw er; }
    setClock(r.now);
    await put({id: r.id, gen: 1, priv: kp.privateKey, sec: await unwrap(kp.privateKey, r.key), at: Date.now()});
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}   // чтобы браузер сам не стёр ключ
  }
  async function d1(st) { var ts = String(Math.round(Date.now() + clk.off)); return 'D1.' + st.id + '.' + ts + '.' + await mac(st.sec, 'D1.' + st.id + '.' + ts); }
  async function roll(st) {
    var r = await rpc('kp_device_roll', {p_device_id: await d1(st)});
    if (!r.ok) return false;
    st.next = {gen: r.gen, sec: await unwrap(st.priv, r.key)};
    await put(st);   // сначала сохранить, потом подтвердить: обрыв связи не оставит без ключа
    var o = await rpc('kp_device_roll_ok', {p_id: st.id, p_gen: r.gen, p_sig: await mac(st.next.sec, 'N.' + st.id + '.' + r.gen)});
    if (o.ok) await promote(st);
    return o.ok;
  }
  async function promote(st) { await put({id: st.id, gen: st.next.gen, priv: st.priv, sec: st.next.sec, at: Date.now()}); }

  function lock(f) { return navigator.locks && navigator.locks.request ? navigator.locks.request('kp_device', f) : f(); }
  function boot() {
    return lock(async function () {
      var st = await get();
      if (!st) { await enroll(); return; }
      var ts = String(Math.round(Date.now() + (clk ? clk.off : 0)));
      var h = await rpc('kp_device_hello', {p_id: st.id, p_ts: ts, p_sig: await mac(st.sec, 'H.' + st.id + '.' + ts)});
      setClock(h.now);
      if (!h.known) { await put(null); await enroll(); return; }
      if (st.next && st.next.gen === h.gen) { await promote(st); st = await get(); }
      if (h.age > 3600) await roll(st);
    });
  }
  function ready() {
    if (readyP && (!clk || clockOk())) return readyP;
    readyP = boot().catch(function (e) { readyP = null; throw e; });
    return readyP;
  }
  async function sign() {
    if (!URL_) throw new Error('kpDevice');
    await ready();
    var st = await get(); if (!st) { readyP = null; await ready(); st = await get(); }
    return d1(st);
  }
  setInterval(function () {
    if (!readyP || document.hidden) return;
    ready().then(get).then(function (st) {
      if (st && Date.now() - st.at > HOUR) return lock(async function () { var s = await get(); if (s && Date.now() - s.at > HOUR && !(await roll(s))) readyP = null; });
    }).catch(function () {});
  }, 300000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && readyP) get().then(function (st) { if (!st || Date.now() - st.at > HOUR) { readyP = null; ready().catch(function () {}); } }); });

  var RE = /"(p_device_id|p_fingerprint)":(?:"[^"\\]*"|null)/;
  window.fetch = function (u, o) {
    var url = typeof u === 'string' ? u : u && (u.url || u.href) || '';
    if (!o || typeof o.body !== 'string' || !HOSTS.test(url) || !RE.test(o.body)) return F(u, o);
    return sign().then(function (s) { return F(u, Object.assign({}, o, {body: o.body.replace(RE, '"$1":"' + s + '"')})); }, function (e) {
      if (!e || !e.kp) throw e instanceof TypeError ? e : new TypeError('Failed to fetch');   // нет связи — как обычный сбой сети
      return new Response(JSON.stringify({ok: false, message: e.message}), {status: 200, headers: {'Content-Type': 'application/json'}});   // понятная причина от базы
    });
  };
  window.kpDeviceInit = function (url, key) { if (URL_) return; URL_ = url; KEY = key; ready().catch(function () {}); };
})();
