/* Страница оценки клиента (шаг 11ж, migration_46). Ссылка: kpmaster.online/r/#<token>.
   Без входа: kp_review_get / kp_review_rate. Ссылки на Яндекс Карты / 2ГИС / Авито — всем, при любой оценке. */
(function () {
  'use strict';
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var URL_ = LOCAL ? 'https://shwqnjnojvfpllsqrzph.supabase.co' : 'https://jjfkkvjkjnenwyuiznzv.supabase.co';
  var KEY = LOCAL
    ? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNod3Fuam5vanZmcGxsc3FyenBoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMzkwMTQsImV4cCI6MjExMTYxNTAxNH0.RoLCcoQ5G6g8FyNihzPEYhLZhFg7ttm5aDPwGp9328U'
    : 'sb_publishable_GH0SGWZlueuHL_jWB4zY5Q_Z8BXdfpI';
  var token = (location.hash || '').replace(/^#/, '').trim().toLowerCase(), info = null;
  var st = {m: 0, g: 0, rec: '', step: 1, noMgr: false};
  function $(id) { return document.getElementById(id); }
  function show(id) { ['load', 'bad', 'form', 'done'].forEach(function (x) { $(x).hidden = x !== id; }); }
  async function rpc(fn, args) {
    var r = await fetch(URL_ + '/rest/v1/rpc/' + fn, {method: 'POST', headers: {apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(args)});
    if (!r.ok) throw new Error('net');
    return r.json();
  }
  function dmy(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; }
  function links() {
    var box = $('links'); box.textContent = '';
    var l = (info && info.links) || [];
    $('doneSub').textContent = l.length ? 'Будем благодарны, если оставите отзыв и здесь:' : 'Ваши ответы помогут нам работать лучше.';
    l.forEach(function (x) {
      if (!/^https:\/\//.test(x.u || '')) return;
      var a = document.createElement('a'); a.className = 'btn'; a.href = x.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = x.t;
      box.appendChild(a);
    });
  }
  function go(n) {
    st.step = n; $('err').textContent = '';
    ['s1', 's2', 's3'].forEach(function (x, i) { $(x).hidden = i + 1 !== n; });
    [].forEach.call(document.querySelectorAll('.steps span'), function (sp, i) { sp.classList.toggle('on', i < n); });
    $('stepn').textContent = 'Шаг ' + n + ' из 3';
    $('back').hidden = n === 1;
  }
  function paint(box) {
    var v = st[box.dataset.k];
    [].forEach.call(box.children, function (b, i) { b.classList.toggle('on', i < v); b.setAttribute('aria-checked', String(i + 1 === v)); });
  }
  function stars(box) {
    for (var i = 1; i <= 5; i++) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = '★'; b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', i + ' из 5'); b.dataset.v = i;
      b.addEventListener('click', function () {
        st[box.dataset.k] = +this.dataset.v; paint(box);
        if (box.dataset.k === 'g') st.noMgr = false;
        setTimeout(function () { go(box.dataset.k === 'm' ? 2 : 3); }, 250);
      });
      box.appendChild(b);
    }
    paint(box);
  }
  async function start() {
    if (!/^[0-9a-f]{16}$/.test(token)) { show('bad'); return; }
    try { info = await rpc('kp_review_get', {p_token: token}); } catch (e) { info = null; }
    if (!info || !info.ok) { show('bad'); return; }
    if (info.rated) { links(); show('done'); return; }
    $('co').textContent = info.company || 'Оцените нашу работу';
    $('who').textContent = info.date ? 'Работы ' + dmy(info.date) : '';
    if (info.master) $('q1').textContent = 'Как поработал мастер ' + info.master + '?';
    if (info.manager) $('q2').textContent = 'Как с вами работал менеджер ' + info.manager + '?';
    [].forEach.call(document.querySelectorAll('.stars'), stars);
    show('form'); go(1);
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-rec],[data-skip],#back');
    if (!t) return;
    if (t.hasAttribute('data-rec')) {
      st.rec = t.getAttribute('data-rec'); $('err').textContent = '';
      [].forEach.call(document.querySelectorAll('[data-rec]'), function (b) { b.classList.toggle('on', b === t); b.setAttribute('aria-checked', String(b === t)); });
    } else if (t.hasAttribute('data-skip')) { st.g = 0; st.noMgr = true; paint(document.querySelector('.stars[data-k="g"]')); go(3); }
    else if (t.id === 'back') go(st.step - 1);
  });
  $('form').addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!st.m) { go(1); $('err').textContent = 'Оцените работу мастера'; return; }
    if (!st.g && !st.noMgr) { go(2); $('err').textContent = 'Оцените работу менеджера'; return; }
    if (!st.rec) { $('err').textContent = 'Выберите ответ: Да, Возможно или Нет'; return; }
    var b = $('send'); b.disabled = true; $('err').textContent = '';
    var r;
    try { r = await rpc('kp_review_rate', {p_token: token, p_master: st.m, p_manager: st.g || null, p_recommend: st.rec, p_comment: $('txt').value}); } catch (x) { r = null; }
    b.disabled = false;
    if (!r) { $('err').textContent = 'Нет связи — попробуйте ещё раз'; return; }
    if (!r.ok && !/уже получена/.test(r.message || '')) { $('err').textContent = r.message || 'Не удалось отправить'; return; }
    links(); show('done');
  });
  start();
})();
