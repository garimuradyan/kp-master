// Вид коммерческого предложения (решение владельца 14.12.2026, макет документы/макет_настройки_вид_КП.html):
// 4 шаблона — d «Деловой», o «Официальное письмо», p «Спецификация», s «Строгий»; своя картинка для шапки.
// Настройки компании: settings.kpTpl (d|o|p|s, по умолчанию d), settings.kpBanner (data:image/jpeg, сжимается здесь).
// Один и тот же HTML — в окне просмотра (шаг 3, iframe), в PDF и при печати. Цвета — только чёрный и серый.
(function () {
  'use strict';
  var TPLS = [
    ['d', 'Деловой', 'Как у дилеров оборудования: реквизиты слева, номер и менеджер справа.'],
    ['o', 'Официальное письмо', 'Как письмо на бланке: «Исх. №», «Заказчику», подпись и М.П.'],
    ['p', 'Спецификация', 'Компактно, чтобы влезало на один лист. Все данные сторон сеткой.'],
    ['s', 'Строгий', 'Крупный заголовок, подписи разделов слева, много воздуха.']
  ];
  var MINI = {
    d: '<div class="row"><div class="box"><div class="d" style="width:70%"></div><div class="l" style="width:90%"></div></div><div class="box r"><div class="d"></div><div class="l"></div><div class="l"></div></div></div><div class="l" style="width:55%;margin-top:6%"></div><div class="l" style="width:45%"></div><div class="t"><div class="h"></div><div class="l"></div><div class="l"></div><div class="l"></div></div><div class="t"><div class="h"></div><div class="l"></div><div class="l"></div></div><div class="box r" style="margin-top:auto"><div class="l"></div><div class="h"></div><div class="d"></div></div>',
    o: '<div class="row"><div class="d" style="width:40%;flex:none"></div><div class="l" style="width:40%;flex:none"></div></div><div class="h"></div><div class="row"><div class="l" style="flex:none;width:28%"></div><div class="box" style="flex:none;width:35%"><div class="l"></div><div class="l"></div></div></div><div class="d c" style="width:50%"></div><div class="l c" style="width:70%"></div><div class="t"><div class="h"></div><div class="l"></div><div class="l"></div><div class="l"></div></div><div class="row" style="margin-top:auto"><div class="l"></div><div class="h" style="margin-top:2px"></div><div class="l"></div></div>',
    p: '<div class="row"><div class="d" style="width:45%;flex:none"></div><div class="box r"><div class="d"></div><div class="l"></div></div></div><div class="row" style="margin-top:4%"><div class="l"></div><div class="l"></div><div class="l"></div><div class="l"></div></div><div class="row"><div class="l"></div><div class="l"></div><div class="l"></div><div class="l"></div></div><div class="t"><div class="d" style="width:40%"></div><div class="h"></div><div class="l"></div><div class="l"></div></div><div class="t"><div class="d" style="width:40%"></div><div class="h"></div><div class="l"></div></div><div class="row" style="margin-top:auto"><div class="box"><div class="l"></div><div class="l"></div></div><div class="box"><div class="l"></div><div class="h"></div><div class="d"></div></div></div>',
    s: '<div class="row"><div class="d" style="width:45%;flex:none"></div><div class="box r"><div class="l"></div><div class="l"></div></div></div><div class="d" style="height:9px;width:85%;margin-top:6%"></div><div class="row"><div class="l" style="flex:none;width:20%"></div><div class="box"><div class="l"></div><div class="l"></div></div></div><div class="t"><div class="d" style="width:50%"></div><div class="h"></div><div class="l"></div><div class="l"></div></div><div class="t"><div class="d" style="width:50%"></div><div class="h"></div><div class="l"></div></div><div class="box r" style="margin-top:auto"><div class="l"></div><div class="h"></div><div class="d"></div></div>'
  };

  function e(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function R(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₽'; }
  // ── цвет КП (решение владельца 21.12.2026, макет документы/макет_цвета_КП.html): settings.kpColor (#rrggbb, пусто — чёрно-серый),
  // settings.kpColorLv: 1 только суммы, 2 суммы и заголовки (по умолчанию), 3 фирменный. Расположение шаблонов не меняется — только цвет.
  var PAL = [['', 'Чёрно-серый'], ['#1f5fbf', 'Синий'], ['#0b7a86', 'Бирюзовый'], ['#13795b', 'Изумрудный'], ['#b5491a', 'Терракота'], ['#8e2340', 'Бордо'], ['#4338ca', 'Индиго'], ['#8a6510', 'Золото']];
  var LVS = [[1, 'Только суммы', '«К оплате» и итоги разделов'], [2, 'Суммы и заголовки', '+ названия разделов, «К оплате» в плашке'], [3, 'Фирменный', '+ полоса сверху, заголовок, шапка таблиц']];
  function colOk(c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : ''; }
  function lvOk(v) { v = parseInt(v, 10); return v >= 1 && v <= 3 ? v : 2; }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function hx(a) { return '#' + a.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function lum(a) { a = a.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  // слишком светлый цвет — темнее, пока цифры на белом (и белые цифры на плашке) не будут читаться (контраст ≥ 4.6)
  function colSafe(c) { var a = rgb(c), n = 0; while (1.05 / (lum(a) + 0.05) < 4.6 && n < 40) { a = a.map(function (v) { return v * 0.92; }); n++; } return hx(a); }
  function colTint(c, k) { return hx(rgb(c).map(function (v) { return 255 - (255 - v) * k; })); }
  function colCss(c, lv) {
    c = colOk(c); if (!c) return ''; lv = lvOk(lv);
    var k = colSafe(c), r = '.tot .f span:last-child,.tot div.it span:last-child,.d .sub td.cs,.o h3 .nw,.p h3 .nw,.s .sec .nw{color:' + k + '}.tot .f{border-top-color:' + k + '!important}';
    if (lv >= 2) r += '.d h3,.o h3,.p h3,.s .sec{color:' + k + '}.d th,.o th,.p th,.s th{border-bottom-color:' + k + '!important}' +
      '.tot .f{background:' + k + ';color:#fff!important;border-top:0!important;border-radius:6px;padding:9px 12px!important;margin-top:8px!important}.tot .f span:last-child{color:#fff}';
    if (lv >= 3) r += '.page{border-top:6px solid ' + k + '}.d .box div:first-child,.o h1,.p .hd .t b,.s h1,.d .co .nm,.o .rq .nm,.p .hd .nm,.s .hd .nm{color:' + k + '}' +
      '.d th,.o th,.p th,.s th{background:' + colTint(k, 0.09) + '}.s th{padding-left:6px}.o .rq{border-bottom-color:' + k + '}';
    return r + '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}';
  }
  function tplOf(s) { var t = s && s.kpTpl; return /^[dops]$/.test(t || '') ? t : 'd'; }

  // ── CSS документа (из утверждённого макета, вариант «меньше линий») ──
  var CSS = '*{box-sizing:border-box;margin:0;padding:0}' +
    'html,body{background:#fff}body{font-family:"PT Sans",Arial,Helvetica,sans-serif;color:#111}' +
    '.page{max-width:794px;margin:0 auto;background:#fff;font-size:12.5px;line-height:1.45;color:#111}' +
    '.page *{overflow-wrap:anywhere}.nw{white-space:nowrap;font-variant-numeric:tabular-nums;overflow-wrap:normal!important}' +
    '.ban{height:180px;background:#ddd center 35%/cover no-repeat}.logo{display:block;max-height:52px;max-width:200px;width:auto;object-fit:contain}' +
    'table{width:100%;border-collapse:collapse;table-layout:fixed}th{white-space:nowrap;overflow-wrap:normal!important;text-align:left;font-weight:700}' +
    '.c1{width:32px;text-align:center}.cp{width:92px;text-align:right}.cu{width:44px;text-align:center}.cq{width:42px;text-align:center}.cs{width:104px;text-align:right}' +
    'th.cp,th.cs{text-align:right}th.cu,th.cq,th.c1{text-align:center}' +
    '.old{display:block;text-decoration:line-through;color:#888;font-size:.88em}' +
    '.phs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:8px}.phs img{width:100%;aspect-ratio:4/3;object-fit:cover;border:1px solid #d0d0d0;display:block}.o .phs,.p .phs{margin-top:18px}' +
    '.in{padding:0 52px}.pre{white-space:pre-line}' +
    // 1. Деловой
    '.d .top{display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:24px;padding:34px 52px 0;align-items:start}' +
    '.d .co .nm{font-size:17px;font-weight:700;margin-top:8px}.d .co .nm:first-child{margin-top:0}.d .co .rq{font-size:11px;color:#555;line-height:1.55;margin-top:2px}' +
    '.d .box div{display:grid;grid-template-columns:80px minmax(0,1fr);font-size:11.5px}.d .box div:first-child{display:block;font-weight:700;padding:0 0 4px;font-size:15px}' +
    '.d .box span{padding:2px 0;color:#555}.d .box b{padding:2px 0;font-weight:400}' +
    '.d .cl{margin:26px 0 0;display:grid;grid-template-columns:110px minmax(0,1fr)}.d .cl span{padding:2px 0;color:#555;font-size:11.5px}.d .cl b{padding:2px 0;font-weight:400}' +
    '.d h3{font-size:13px;margin:24px 0 6px}.d th{font-size:11px;padding:6px;border-bottom:1px solid #111}.d td{padding:7px 6px;vertical-align:top}' +
    '.d .sub td{font-weight:700;border-top:1px solid #d9d9d6}' +
    '.tot div>span:first-child{min-width:0;overflow-wrap:anywhere}.tot div>span.nw{flex:0 0 auto}.tot div.it{font-weight:700;border-top:1px solid #d9d9d6;margin-top:4px;padding-top:6px}' +
    '.d .tot{width:340px;max-width:100%;margin:18px 0 0 auto}.d .tot div{display:flex;justify-content:space-between;gap:12px;padding:3px 0}' +
    '.d .tot .f{border-top:1px solid #111;margin-top:6px;padding:8px 0 0;font-weight:700;font-size:15px}' +
    '.d .terms{margin-top:22px;font-size:12px}.d .terms .pre{margin-top:5px}' +
    '.d .sig{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px;font-size:12px;align-items:start}.d .sig .l{border-bottom:1px solid #111;height:26px;margin:6px 0 3px}.d .sig small{color:#666;font-size:10.5px}' +
    '.d .ft{margin:28px 52px 0;padding:10px 0 26px;font-size:10.5px;color:#777}' +
    // 2. Официальное письмо
    '.o .rq{padding:30px 52px 10px;font-size:10.5px;color:#444;border-bottom:1px solid #111;display:flex;justify-content:space-between;gap:20px;align-items:flex-end}' +
    '.o .rq>div{min-width:0}.o .rq .nm{font-size:18px;font-weight:700;color:#111;margin-bottom:3px}.o .rq .r{text-align:right}' +
    '.o .hd{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:22px;font-size:12px}.o .to{justify-self:end;max-width:260px}.o .to b{display:block}' +
    '.o h1{text-align:center;font-size:17px;font-weight:700;letter-spacing:1px;margin:30px 0 2px}.o .sub0{text-align:center;color:#555;font-size:12px}' +
    '.o p{margin-top:16px;text-indent:28px;font-size:13px;line-height:1.6}.o h3{font-size:12.5px;margin:20px 0 6px}' +
    '.o th{font-size:11px;padding:6px 5px;border-bottom:1px solid #111}.o td{padding:6px 5px;vertical-align:top}' +
    '.o .tot{width:340px;max-width:100%;margin:16px 0 0 auto}.o .tot div{display:flex;justify-content:space-between;gap:12px;padding:3px 0}' +
    '.o .tot .f{border-top:1px solid #111;margin-top:4px;padding-top:7px;font-weight:700;font-size:14px}' +
    '.o .terms{margin-top:14px}.o .terms .pre{margin-top:5px}.o .terms b{font-weight:700}' +
    '.o .sig{display:grid;grid-template-columns:1fr 160px 1fr;gap:24px 16px;margin-top:40px;align-items:end;font-size:12.5px}' +
    '.o .sig .l{border-bottom:1px solid #111;height:22px}.o .sig .a{padding-bottom:17px}.o .sig small{display:block;text-align:center;color:#777;font-size:10px;margin-top:2px}.o .ft{height:30px}' +
    // 3. Спецификация
    '.p .hd{display:flex;justify-content:space-between;gap:20px;align-items:flex-end;padding:32px 52px 14px}.p .hd>div{min-width:0}' +
    '.p .hd .nm{font-size:15px;font-weight:700}.p .hd .t{text-align:right}.p .hd .t b{display:block;font-size:18px}.p .hd .t span{font-size:11.5px;color:#555}' +
    '.p .meta{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}.p .meta div{padding:9px 12px 9px 0;font-size:12px}' +
    '.p .meta i{display:block;font-style:normal;font-size:10px;color:#777}.p .meta .w2{grid-column:span 2}' +
    '.p h3{display:flex;justify-content:space-between;gap:10px;font-size:13px;margin:22px 0 4px}' +
    '.p th{font-size:10.5px;color:#666;font-weight:400;padding:6px;border-bottom:1px solid #111}.p td{padding:5px 6px;vertical-align:top}' +
    '.p .bt{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:30px;margin-top:20px;align-items:start}' +
    '.p .tot div{display:flex;justify-content:space-between;gap:12px;padding:3px 0}.p .tot .f{border-top:1px solid #111;font-weight:700;font-size:14px;padding:8px 0 0}' +
    '.p .terms{font-size:11.5px;color:#333}.p .terms .pre{margin-top:4px}.p .terms b{display:block;color:#111}' +
    '.p .sig{display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;margin-top:34px;font-size:11px;color:#555}.p .sig div{border-top:1px solid #111;padding-top:5px}.p .ft{height:30px}' +
    // 4. Строгий
    '.s .hd{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;padding:40px 52px 0;align-items:end}' +
    '.s .hd .nm{font-size:19px;font-weight:700}.s .hd .rq{font-size:11px;color:#666;margin-top:4px;line-height:1.55}.s .hd .r{font-size:11px;color:#666;text-align:right;line-height:1.55}' +
    '.s h1{font-size:30px;font-weight:700;letter-spacing:-.3px;margin:26px 0 0;line-height:1.1}' +
    '.s .blk{display:grid;grid-template-columns:130px minmax(0,1fr);gap:16px;padding:8px 0;margin-top:22px}.s .blk+.blk{margin-top:0}' +
    '.s .lab{font-size:10.5px;color:#777}.s .kv .w2{grid-column:1/-1}.s .kv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 18px}.s .kv i{display:block;font-style:normal;font-size:10.5px;color:#777}' +
    '.s .sec{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;font-weight:700;margin:22px 0 8px}' +
    '.s th{font-size:10.5px;color:#777;font-weight:400;padding:0 0 5px;border-bottom:1px solid #111}.s td{padding:6px 0;vertical-align:top}' +
    '.s .tot div{display:flex;justify-content:space-between;gap:12px;padding:3px 0}.s .tot .f{border-top:1px solid #111;margin-top:5px;padding-top:7px;font-size:16px;font-weight:700}' +
    '.s .nt .pre+.pre{margin-top:5px}.wish{margin-top:28px;font-size:12px}.s .wish{margin:0 0 26px}.s .sig{display:grid;grid-template-columns:1fr 1fr;gap:20px;font-size:11px;color:#666}.s .sig div{border-top:1px solid #111;padding-top:24px}.s .ft{height:30px}' +
    // телефон и узкое окно
    '@media(max-width:600px){' +
    '.in,.d .top,.o .rq,.p .hd,.s .hd{padding-left:16px;padding-right:16px}.d .ft{margin-left:16px;margin-right:16px}' +
    '.d .top,.o .hd,.p .bt,.s .hd{grid-template-columns:minmax(0,1fr)}.o .to{justify-self:start}.s .hd .r{text-align:left}' +
    '.o .rq,.p .hd{flex-direction:column;align-items:flex-start}.o .rq .r,.p .hd .t{text-align:left}' +
    '.p .meta{grid-template-columns:1fr 1fr}.p .meta .w2{grid-column:1/-1}.d .tot,.o .tot{width:100%}' +
    '.d .sig,.p .sig,.s .sig{grid-template-columns:1fr;gap:22px}.o .sig{grid-template-columns:76px 80px 1fr;gap:24px 12px}' +
    '.s .blk{grid-template-columns:minmax(0,1fr);gap:6px}.s .kv{grid-template-columns:minmax(0,1fr)}.s h1{font-size:24px}' +
    '.ban{height:120px}table{font-size:11px}th{font-size:10px!important}.d th,.d td,.o th,.o td,.p th,.p td{padding-left:3px;padding-right:3px}.c1{width:20px}.cu{width:30px}.cp{width:68px}.cq{width:28px}.cs{width:84px}.phs{grid-template-columns:repeat(2,minmax(0,1fr))}}';
  var PRINT_CSS = 'html,body{background:#cdcdca}body{padding:16px 8px 40px}.page{box-shadow:0 12px 40px rgba(0,0,0,.18)}' +
    '.pbtn{display:block;width:100%;max-width:794px;margin:0 auto 12px;padding:13px;background:#111;color:#fff;border:0;border-radius:8px;font:700 15px "PT Sans",Arial;cursor:pointer}' +
    '@media print{.pbtn{display:none}@page{size:A4;margin:10mm 0}html,body{background:#fff!important;padding:0!important}.page{box-shadow:none;max-width:none}' +
    'tr,.tot,.sig,.terms,.blk,.phs{break-inside:avoid}h3,.sec{break-after:avoid}.ban{-webkit-print-color-adjust:exact;print-color-adjust:exact}}';
  var FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=PT+Sans:wght@400;700&display=swap">';

  // ── данные документа ──
  function lineRows(list, discK, sel) {
    return (list || []).map(function (x) {
      var p = Number(x.price) || 0, q = Number(x.qty) || 1, sum = p * q;
      var cell = (sel && x.disc && discK) ? '<span class="old nw">' + R(sum) + '</span><span class="nw">' + R(sum * (1 - discK)) + '</span>' : '<span class="nw">' + R(sum) + '</span>';
      return { n: x.name || '', u: typeof normalizeUnit === 'function' ? normalizeUnit(x.unit) : (x.unit || ''), q: q, p: p, sum: sum, cell: cell };
    });
  }
  function fromForm() {
    if (typeof normalizeLineItems === 'function') normalizeLineItems();
    var s = settings || {}, c = getClientData(), t = getTotals();
    var sel = t.discScope === 'sel', k = t.discK || 0, G = [];
    var useSt = extraStages.length > 0;
    if (equipment.length) G.push({ t: 'Оборудование', rows: lineRows(equipment, k, sel) });
    if (services.length) G.push({ t: useSt ? 'Этап 1' : 'Работы', rows: lineRows(services, k, sel) });
    extraStages.forEach(function (st, i) { if (st.items && st.items.length) G.push({ t: 'Этап ' + (i + 2) + (st.title ? ' — ' + st.title : ''), rows: lineRows(st.items, k, sel) }); });
    G.forEach(function (g) { g.sum = g.rows.reduce(function (a, r) { return a + r.sum; }, 0); });
    var dv = parseFloat((document.getElementById('discountVal') || {}).value) || 0, dt = (document.getElementById('discountType') || {}).value;
    var tot = [];
    // итог по каждому разделу отдельно (оборудование, этап 1, этап 2…), потом общий — как в прежнем КП (просьба владельца 15.12.2026)
    if (G.length > 1) G.forEach(function (g) { tot.push([g.t, g.sum]); });
    tot.push(['Итого', t.subtotal]);
    if (t.discount > 0) tot.push([sel ? 'Скидка на отмеченные позиции' : ('Скидка' + (dt === 'percent' && dv ? ' ' + dv + '%' : '')), -t.discount]);
    if (t.prepay > 0) tot.push(['Предоплата', -t.prepay]);
    var mgr = '';
    if (window._kpEditSourceId && typeof historyData !== 'undefined') { var h = historyData.find(function (x) { return x.id === window._kpEditSourceId; }); if (h) mgr = h.responsible_name || ''; }
    if (!mgr && typeof currentEmployeeData !== 'undefined' && currentEmployeeData) mgr = currentEmployeeData.name || '';
    if (s.kpMgr === false || roleName(mgr)) mgr = '';
    var phone = (typeof getPhoneWithDialCode === 'function' && getPhoneWithDialCode('s-phone')) || s.phone || '';
    var org = c.kind && c.kind !== 'person' && c.org ? c.org : null;
    return {
      company: s.company || '', ids: typeof kpCompanyIds === 'function' ? kpCompanyIds() : '', inn: s.inn || '',
      contacts: [phone, s.email, s.city].filter(Boolean), phone: phone, email: s.email || '',
      footer: typeof kpCompanyFooter === 'function' ? kpCompanyFooter() : '',
      by: signer(s), sign: s.signature || '',
      logo: typeof logoDataURL !== 'undefined' ? logoDataURL : null, banner: s.kpBanner || '',
      num: kpDocNum(), date: new Date().toLocaleDateString('ru-RU'), mgr: mgr,
      client: org ? (org.name || c.name) : c.name, clientSub: org ? [org.inn ? 'ИНН ' + org.inn : '', c.name && c.name !== org.name ? 'Контакт: ' + c.name : ''].filter(Boolean).join(' · ') : '',
      clientPhone: c.phone || '', clientEmail: c.email || '', addr: [c.city, c.addr].filter(Boolean).join(', '),
      obj: window.kpCf ? kpCf.kpRows() : [],
      groups: G, tot: tot, grand: t.grand, hasEq: equipment.length > 0, hasWk: services.length > 0 || G.length > (equipment.length ? 1 : 0),
      notes: c.notes || '', warranty: s.warranty || '',
      photos: (typeof quotePhotos !== 'undefined' ? quotePhotos : []).map(function (p) { return p.dataURL; }).filter(Boolean)
    };
  }
  function sample() {
    var s = settings || {};
    var G = [
      { t: 'Оборудование', rows: [['Сплит-система, 9 000 BTU', 'шт.', 2, 32900], ['Кронштейн для наружного блока', 'шт.', 2, 1500]] },
      { t: 'Этап 1', rows: [['Закладка трассы до 3 м', 'шт.', 2, 8000], ['Штробление стены', 'м', 4, 900]] },
      { t: 'Этап 2 — Монтаж блоков', rows: [['Монтаж внутреннего и наружного блоков', 'шт.', 2, 6500], ['Вакуумирование и пуск', 'шт.', 2, 1500]] }
    ].map(function (g) { var rows = g.rows.map(function (r) { return { n: r[0], u: r[1], q: r[2], p: r[3], sum: r[2] * r[3], cell: '<span class="nw">' + R(r[2] * r[3]) + '</span>' }; }); return { t: g.t, rows: rows, sum: rows.reduce(function (a, r) { return a + r.sum; }, 0) }; });
    var eq = G[0].sum, wk = G[1].sum + G[2].sum, sub = eq + wk, dsc = Math.round(sub * 0.05), pre = 30000;
    var phone = s.phone || '+7 900 000-00-00';
    return {
      company: s.company || 'Ваша компания', ids: typeof kpCompanyIds === 'function' ? kpCompanyIds() : '', inn: s.inn || '',
      contacts: [phone, s.email, s.city].filter(Boolean), phone: phone, email: s.email || '',
      footer: typeof kpCompanyFooter === 'function' ? kpCompanyFooter() : '', by: signer(s), sign: s.signature || '',
      logo: typeof logoDataURL !== 'undefined' ? logoDataURL : null, banner: s.kpBanner || '',
      num: 'ПРИМЕР-1', date: new Date().toLocaleDateString('ru-RU'), mgr: cur.mgr ? 'Анна Иванова' : '',
      client: 'Иванов Сергей Петрович', clientSub: '', clientPhone: '+7 900 555-12-34', clientEmail: '', addr: 'ул. Примерная, д. 1, кв. 1',
      groups: G, tot: G.map(function (g) { return [g.t, g.sum]; }).concat([['Итого', sub], ['Скидка 5%', -dsc], ['Предоплата', -pre]]), grand: sub - dsc - pre, hasEq: true, hasWk: true,
      notes: 'Второй этап выполняем после окончания ремонта, дату согласуем заранее.', warranty: s.warranty || 'Гарантия на монтажные работы — 2 года.', photos: []
    };
  }

  // ── шаблоны ──
  function head() { return '<thead><tr><th class="c1">№</th><th>Наименование</th><th class="cp">Цена</th><th class="cu">Ед.</th><th class="cq">Кол.</th><th class="cs">Сумма</th></tr></thead>'; }
  function rows(g) { return g.rows.map(function (r, j) { return '<tr><td class="c1">' + (j + 1) + '</td><td>' + e(r.n) + '</td><td class="cp nw">' + R(r.p) + '</td><td class="cu">' + e(r.u) + '</td><td class="cq">' + e(r.q) + '</td><td class="cs">' + r.cell + '</td></tr>'; }).join(''); }
  function totH(d) { return d.tot.map(function (x) { return '<div' + (x[0] === 'Итого' ? ' class="it"' : '') + '><span>' + e(x[0]) + '</span><span class="nw">' + (x[1] < 0 ? '−' + R(-x[1]) : R(x[1])) + '</span></div>'; }).join('') + '<div class="f"><span>К оплате</span><span class="nw">' + R(d.grand) + '</span></div>'; }
  function ban(d) { return d.banner ? '<div class="ban" style="background-image:url(\'' + d.banner + '\')"></div>' : ''; }
  function logo(d) { return d.logo ? '<img class="logo" src="' + d.logo + '" alt="">' : ''; }
  function nameOrLogo(d) { return d.logo ? logo(d) : '<div class="nm">' + e(d.company) + '</div>'; }
  function photos(d) { return d.photos.length ? '<div class="phs">' + d.photos.map(function (p) { return '<img src="' + p + '" alt="">'; }).join('') + '</div>' : ''; }
  function sub0(d) { return d.hasEq && d.hasWk ? 'на поставку оборудования и выполнение работ' : d.hasEq ? 'на поставку оборудования' : 'на выполнение работ'; }
  function empty(d) { return d.groups.length ? '' : '<p style="margin-top:20px;color:#777">Позиции не добавлены</p>'; }
  function rq(d) { return [d.ids].filter(Boolean).map(e).join('') + (d.ids && d.contacts.length ? '<br>' : '') + e(d.contacts.join(' · ')); }
  function mi(l, v, cls) { return v ? '<div' + (cls ? ' class="' + cls + '"' : '') + '><i>' + l + '</i>' + v + '</div>' : ''; }
  // поля сделки «Показывать клиенту в КП» (cfields.js) — в блоке заказчика каждого шаблона
  function objD(d) { return (d.obj || []).map(function (r) { return '<span>' + e(r[0]) + '</span><b>' + e(r[1]) + '</b>'; }).join(''); }
  function objO(d) { return (d.obj || []).map(function (r) { return '<br>' + e(r[0]) + ': ' + e(r[1]); }).join(''); }
  function objM(d) { return (d.obj || []).map(function (r) { return mi(e(r[0]), e(r[1])); }).join(''); }
  // документ подписывает компания, а не менеджер (решение владельца 23.12.2026): у ООО — руководитель, иначе — название компании
  function signer(s) { return (s.legalForm === 'ooo' && s.directorName ? [s.directorPosition, s.directorName].filter(Boolean).join(' ') : s.company) || ''; }
  // вход по ключу компании, названному ролью («Администратор»), — это не имя менеджера
  function roleName(n) { var L = typeof ROLE_LABELS !== 'undefined' ? ROLE_LABELS : {}; return Object.keys(L).some(function (k) { return L[k] === String(n || '').trim(); }); }
  // одно название во всех шаблонах: «Примечание» = текст из КП + «Гарантия / условия» из настроек
  function note(d) { return [d.notes, d.warranty].filter(Boolean).map(function (t) { return '<div class="pre">' + e(t) + '</div>'; }).join(''); }
  function wish(d) { return d.sign ? '<div class="wish">' + e(d.sign) + '</div>' : ''; }

  var V = {
    d: function (d) {
      return ban(d) + '<div class="d"><div class="top"><div class="co">' + logo(d) + (d.company ? '<div class="nm">' + e(d.company) + '</div>' : '') + '<div class="rq">' + rq(d) + '</div></div>' +
        '<div class="box"><div>Коммерческое предложение</div><div><span>Номер</span><b>' + e(d.num) + '</b></div><div><span>Дата</span><b>' + e(d.date) + '</b></div>' +
        (d.mgr ? '<div><span>Менеджер</span><b>' + e(d.mgr) + (d.phone ? '<br><span class="nw" style="padding:0;color:#111">' + e(d.phone) + '</span>' : '') + '</b></div>' : '') + '</div></div>' +
        '<div class="in"><div class="cl"><span>Заказчик</span><b>' + e(d.client) + (d.clientSub ? '<br><small>' + e(d.clientSub) + '</small>' : '') + '</b>' +
        (d.clientPhone ? '<span>Телефон</span><b class="nw">' + e(d.clientPhone) + '</b>' : '') + (d.clientEmail ? '<span>Эл. почта</span><b>' + e(d.clientEmail) + '</b>' : '') +
        (d.addr ? '<span>Адрес объекта</span><b>' + e(d.addr) + '</b>' : '') + objD(d) + '</div>' + empty(d) +
        d.groups.map(function (g) { return '<h3>' + e(g.t) + '</h3><table>' + head() + '<tbody>' + rows(g) + '<tr class="sub"><td></td><td colspan="4">Итого по разделу</td><td class="cs nw">' + R(g.sum) + '</td></tr></tbody></table>'; }).join('') +
        '<div class="tot">' + totH(d) + '</div>' +
        (note(d) ? '<div class="terms"><b>Примечание</b>' + note(d) + '</div>' : '') +
        (d.photos.length ? '<div class="terms"><b>Фото оборудования</b>' + photos(d) + '</div>' : '') +
        wish(d) + '<div class="sig"><div>Исполнитель<div class="l"></div><small>' + e(d.by || 'подпись') + '</small></div><div>Заказчик<div class="l"></div><small>' + e(d.client || 'подпись') + '</small></div></div></div>' +
        '<div class="ft">' + e([d.company, d.footer].filter(Boolean).join(' · ')) + '</div></div>';
    },
    o: function (d) {
      return ban(d) + '<div class="o"><div class="rq"><div>' + nameOrLogo(d) + '</div><div class="r">' + rq(d) + '</div></div>' +
        '<div class="in"><div class="hd"><div>Исх. № ' + e(d.num) + '<br>от ' + e(d.date) + (d.mgr ? '<br>Менеджер: ' + e(d.mgr) : '') + '</div><div class="to">Заказчику:<b>' + e(d.client) + '</b>' +
        (d.clientSub ? e(d.clientSub) + '<br>' : '') + (d.clientPhone ? '<span class="nw">' + e(d.clientPhone) + '</span><br>' : '') + e(d.addr) + objO(d) + '</div></div>' +
        '<h1>КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ</h1><div class="sub0">' + sub0(d) + '</div>' +
        '<p>Направляем расчёт стоимости ' + (d.hasEq && d.hasWk ? 'оборудования и работ' : d.hasEq ? 'оборудования' : 'работ') + ' по вашему объекту.</p>' + empty(d) +
        d.groups.map(function (g) { return '<h3>' + e(g.t) + ' — <span class="nw">' + R(g.sum) + '</span></h3><table>' + head() + '<tbody>' + rows(g) + '</tbody></table>'; }).join('') +
        '<div class="tot">' + totH(d) + '</div>' +
        (note(d) ? '<div class="terms"><div><b>Примечание</b></div>' + note(d) + '</div>' : '') + photos(d) + wish(d) +
        '<div class="sig"><div class="a">Исполнитель</div><div><div class="l"></div><small>подпись · М.П.</small></div><div class="a">' + e(d.by) + '</div>' +
        '<div class="a">Заказчик</div><div><div class="l"></div><small>подпись' + (d.clientSub ? ' · М.П.' : '') + '</small></div><div class="a">' + e(d.client) + '</div></div><div class="ft"></div></div></div>';
    },
    p: function (d) {
      return ban(d) + '<div class="p"><div class="hd"><div>' + nameOrLogo(d) + '</div><div class="t"><b>Коммерческое предложение</b><span>№ ' + e(d.num) + ' от ' + e(d.date) + '</span></div></div>' +
        '<div class="in"><div class="meta">' + mi('Исполнитель', e(d.company)) + mi('Телефон', d.phone ? '<span class="nw">' + e(d.phone) + '</span>' : '') +
        (d.mgr ? mi('Менеджер', e(d.mgr)) : mi('Эл. почта', e(d.email))) + mi('ИНН', e(d.inn)) + '</div><div class="meta">' +
        mi('Заказчик', e(d.client) + (d.clientSub ? '<br><small>' + e(d.clientSub) + '</small>' : '')) + mi('Телефон', d.clientPhone ? '<span class="nw">' + e(d.clientPhone) + '</span>' : '') + mi('Адрес объекта', e(d.addr), 'w2') + objM(d) + '</div>' + empty(d) +
        d.groups.map(function (g) { return '<h3><span>' + e(g.t) + '</span><span class="nw">' + R(g.sum) + '</span></h3><table>' + head() + '<tbody>' + rows(g) + '</tbody></table>'; }).join('') +
        '<div class="bt"><div class="terms">' + (note(d) ? '<b>Примечание</b>' + note(d) : '') + '</div><div class="tot">' + totH(d) + '</div></div>' + photos(d) + wish(d) +
        '<div class="sig"><div>' + e(['Исполнитель', d.by].filter(Boolean).join(' · ')) + '</div><div>Заказчик · ' + e(d.client) + '</div><div>Дата</div></div><div class="ft"></div></div></div>';
    },
    s: function (d) {
      return ban(d) + '<div class="s"><div class="hd"><div>' + logo(d) + (d.company ? '<div class="nm" style="margin-top:' + (d.logo ? '8px' : '0') + '">' + e(d.company) + '</div>' : '') + '<div class="rq">' + e(d.ids) + '</div></div><div class="r">' + d.contacts.map(e).join('<br>') + '</div></div>' +
        '<div class="in"><h1>Коммерческое предложение</h1>' +
        '<div class="blk"><div class="lab">Документ</div><div class="kv">' + mi('Номер', e(d.num)) + mi('Дата', e(d.date)) + (d.mgr ? mi('Менеджер', e(d.mgr)) + mi('Телефон', d.phone ? '<span class="nw">' + e(d.phone) + '</span>' : '') : '') + '</div></div>' +
        '<div class="blk"><div class="lab">Заказчик</div><div class="kv">' + mi(d.clientSub ? 'Организация' : 'Имя', e(d.client) + (d.clientSub ? '<br><small>' + e(d.clientSub) + '</small>' : '')) + mi('Телефон', d.clientPhone ? '<span class="nw">' + e(d.clientPhone) + '</span>' : '') + mi('Адрес объекта', e(d.addr), 'w2') + objM(d) + '</div></div>' + empty(d) +
        d.groups.map(function (g, i) { return '<div class="sec"><span>' + (i < 9 ? '0' : '') + (i + 1) + '</span><span>' + e(g.t) + '</span><span class="nw">' + R(g.sum) + '</span></div><table>' + head() + '<tbody>' + rows(g) + '</tbody></table>'; }).join('') +
        '<div class="blk" style="margin-top:22px"><div class="lab">Итог</div><div class="tot">' + totH(d) + '</div></div>' +
        (note(d) ? '<div class="blk"><div class="lab">Примечание</div><div class="nt">' + note(d) + '</div></div>' : '') +
        (d.photos.length ? '<div class="blk"><div class="lab">Фото</div>' + photos(d) + '</div>' : '') +
        '<div class="blk"><div class="lab">Подписи</div><div>' + wish(d) + '<div class="sig"><div>' + e(['Исполнитель', d.by].filter(Boolean).join(' · ')) + '</div><div>Заказчик · ' + e(d.client) + '</div></div></div></div><div class="ft"></div></div></div>';
    }
  };
  function pageHtml(d, tpl) { return '<div class="page">' + V[tpl](d) + '</div>'; }
  function docHtml(d, tpl, title, forPrint) {
    return '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">' +
      '<title>' + e(title || 'Коммерческое предложение') + '</title>' + FONT + '<style>' + CSS + colCss(d.kc !== undefined ? d.kc : (settings || {}).kpColor, d.kl !== undefined ? d.kl : (settings || {}).kpColorLv) + (forPrint ? PRINT_CSS : 'body{padding:0}') + '</style></head><body>' +
      (forPrint ? (window.kpPdfBar ? kpPdfBar(794) : '<button class="pbtn" data-kp-click="window.print()">Сохранить как PDF</button>') : '') + pageHtml(d, tpl) + '</body></html>';
  }

  // окно просмотра в форме КП (шаг 3): документ в iframe, высота по содержимому
  function fitFrame(f) {
    try { var dd = f.contentDocument; if (!dd || !dd.body) return; f.style.height = Math.max(200, dd.documentElement.scrollHeight) + 'px'; } catch (x) { }
  }
  function showIn(box, html) {
    box.innerHTML = '';
    box.classList.add('kpv-host');
    var f = document.createElement('iframe');
    f.className = 'kpv-frame'; f.title = 'Коммерческое предложение';
    f.onload = function () { fitFrame(f); setTimeout(function () { fitFrame(f); }, 400); setTimeout(function () { fitFrame(f); }, 1500); };
    f.srcdoc = html;
    box.appendChild(f);
  }
  window.buildPreview = function () {
    var box = document.getElementById('pdfPreview'); if (!box) return;
    showIn(box, docHtml(fromForm(), tplOf(settings), '', false));
  };
  window.addEventListener('resize', function () { var f = document.querySelector('#pdfPreview .kpv-frame'); if (f) fitFrame(f); });

  window.printPDF = function () {
    if (typeof isLoggedIn === 'function' && !isLoggedIn()) { if (typeof showPublicLanding === 'function') showPublicLanding(); toast('Введите ключ доступа', 'error'); return; }
    var d = fromForm();
    var title = 'КП_' + (typeof safeFileName === 'function' ? safeFileName(getClientData().name || 'Клиент') : 'Клиент') + '_' + d.num;
    var w = (window.kpDocWin?kpDocWin():window.open('','_blank'));
    if (!w) { toast('Разрешите всплывающие окна', 'error'); return; }
    w.document.write(docHtml(d, tplOf(settings), title, true)); w.document.close(); if (window.kpOn) kpOn.attach(w);
    try { w.document.title = title; } catch (x) { }
    var c = getClientData() || {};
    try { w.kpPdfMeta = {name: c.name || '', phone: c.phone || '', num: d.num || '', addr: c.addr || ''}; } catch (x) { }
  };

  // ── блок в «Настройках» → «Логотип и стиль» ──
  var cur = { tpl: 'd', banner: '', color: '', lv: 2, mgr: true, filled: false };
  function box() { return document.getElementById('kpViewBox'); }
  function render() {
    var b = box(); if (!b) return;
    b.innerHTML = '<div class="kpv-set">' +
      '<div class="kpv-t">Вид коммерческого предложения</div><div class="kpv-sub">Так КП увидит клиент — в окне просмотра, в PDF и при печати. Цены и расчёт от вида не зависят.</div>' +
      '<div class="kpv-lbl">Шаблон</div><div class="kpv-tpls">' + TPLS.map(function (t) {
        var on = cur.tpl === t[0];
        return '<button type="button" class="kpv-tp' + (on ? ' on' : '') + '" data-kpv-tpl="' + t[0] + '" aria-pressed="' + on + '"><div class="kpv-mini">' + MINI[t[0]] + '</div><b><span>' + t[1] + '</span><i>' + (on ? '✓' : '') + '</i></b><small>' + t[2] + '</small></button>';
      }).join('') + '</div>' +
      '<div class="kpv-lbl">Цвет</div><div class="kpv-sw">' + PAL.map(function (p) {
        var on = cur.color === p[0];
        return '<button type="button" class="kpv-c' + (p[0] ? '' : ' bw') + (on ? ' on' : '') + '" data-kpv-col="' + (p[0] || 'none') + '" title="' + p[1] + '" aria-label="' + p[1] + '" aria-pressed="' + on + '"' + (p[0] ? ' style="background:' + p[0] + '"' : '') + '></button>';
      }).join('') + (function () { var own = cur.color && !PAL.some(function (p) { return p[0] === cur.color; });
        return '<label class="kpv-c own' + (own ? ' on' : '') + '" title="Свой цвет"' + (own ? ' style="background:' + cur.color + '"' : '') + '><input type="color" id="kpvColorInput" value="' + (cur.color || '#2563eb') + '" aria-label="Свой цвет"></label>'; })() + '</div>' +
      '<div class="kpv-cname">' + colName() + (typeof logoDataURL !== 'undefined' && logoDataURL ? ' <button type="button" class="kpv-link" data-kpv-logo="1">Взять цвет с логотипа</button>' : '') + '</div>' +
      '<div class="kpv-lbl">Сколько цвета</div><div class="kpv-lv">' + LVS.map(function (x) {
        var on = cur.lv === x[0];
        return '<button type="button" class="kpv-l' + (on ? ' on' : '') + '" data-kpv-lv="' + x[0] + '" aria-pressed="' + on + '"' + (cur.color ? '' : ' disabled') + '><b>' + x[1] + '</b><span>' + x[2] + '</span></button>';
      }).join('') + '</div>' +
      '<div class="kpv-lbl">Менеджер</div><label class="res-check"><input type="checkbox" id="kpvMgr"' + (cur.mgr ? ' checked' : '') + '> Показывать в КП имя менеджера</label>' +
      '<div class="kpv-lbl">Картинка для шапки <span>(необязательно)</span></div><div class="kpv-upl"><div>' +
      '<div class="kpv-zone' + (cur.banner ? ' has' : '') + '" data-kpv-up="1" role="button" tabindex="0"' + (cur.banner ? ' style="background-image:url(\'' + cur.banner + '\')"' : '') + '>' + (cur.banner ? '' : 'Нажмите, чтобы загрузить<br>широкое фото или баннер компании') + '</div>' +
      '<input type="file" accept="image/*" id="kpvBannerInput" hidden>' +
      '<div class="kpv-btns"><button type="button" class="btn btn-ghost btn-sm" data-kpv-up="1">Загрузить</button>' + (cur.banner ? '<button type="button" class="btn btn-ghost btn-sm" data-kpv-rm="1">Удалить</button>' : '') + '</div></div>' +
      '<div class="kpv-hint"><b>Как лучше:</b> широкая картинка, примерно 2000 × 500 — фото ваших работ, офиса или фирменный баннер. Программа сама её сожмёт.<br><br><b>Не загружена</b> — КП начинается сразу с названия (или логотипа) компании, без фона.</div></div>' +
      '<div class="kpv-note">Логотип берётся из этого же блока выше. Цвет — только в КП, договор и акт остаются чёрно-белыми. Изменения вступят в силу после «Сохранить настройки».</div>' +
      '<div class="kpv-btns" style="margin-top:12px"><button type="button" class="btn btn-primary btn-sm" data-kpv-pv="1">Посмотреть пример КП</button></div></div>';
  }
  function colName() {
    if (!cur.color) return 'Как сейчас: чёрный и серый';
    var p = PAL.filter(function (x) { return x[0] === cur.color; })[0], k = colSafe(cur.color);
    return p ? p[1] : 'Свой цвет' + (k !== cur.color ? ' — в КП будет чуть темнее, чтобы суммы читались' : '');
  }
  // основной цвет логотипа: самые частые насыщенные пиксели (белый, серый и прозрачный не считаются)
  function logoColor(cb) {
    var img = new Image();
    img.onload = function () {
      try {
        var W = 64, H = Math.max(1, Math.round(64 * img.naturalHeight / Math.max(1, img.naturalWidth))), c = document.createElement('canvas'); c.width = W; c.height = H;
        var x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H); var px = x.getImageData(0, 0, W, H).data, B = {};
        for (var i = 0; i < px.length; i += 4) {
          var r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          if (a < 200 || mx - mn < 40 || mx > 245 && mn > 200) continue;
          var key = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4); (B[key] = B[key] || [0, 0, 0, 0]); B[key][0] += r; B[key][1] += g; B[key][2] += b; B[key][3]++;
        }
        var best = null; Object.keys(B).forEach(function (k) { if (!best || B[k][3] > best[3]) best = B[k]; });
        cb(best ? hx([best[0] / best[3], best[1] / best[3], best[2] / best[3]]) : '');
      } catch (e) { cb(''); }
    };
    img.onerror = function () { cb(''); };
    img.src = logoDataURL;
  }
  window.kpViewFill = function (s) { cur.tpl = tplOf(s); cur.banner = (s && s.kpBanner) || ''; cur.color = colOk(s && s.kpColor); cur.lv = lvOk(s && s.kpColorLv); cur.mgr = !(s && s.kpMgr === false); cur.filled = true; render(); };
  // настройки ещё не показывались — сохраняем как было (не стираем картинку)
  window.kpViewRead = function () { if (!cur.filled) { var s = settings || {}; return { kpTpl: tplOf(s), kpBanner: s.kpBanner || '', kpColor: colOk(s.kpColor), kpColorLv: lvOk(s.kpColorLv), kpMgr: s.kpMgr !== false }; } return { kpTpl: cur.tpl, kpBanner: cur.banner || '', kpColor: cur.color, kpColorLv: cur.lv, kpMgr: cur.mgr }; };

  function loadBanner(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('Нужна картинка (JPG, PNG, WEBP)', 'error'); return; }
    if (file.size > 15 * 1024 * 1024) { toast('Файл больше 15 МБ — выберите поменьше', 'error'); return; }
    var r = new FileReader();
    r.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var W = 1600, H = 400, sw = img.naturalWidth, sh = img.naturalHeight;
        if (sw < 400) { toast('Картинка слишком маленькая — нужна шириной от 800 пикселей', 'error'); return; }
        // обрезаем по центру до 4:1 (как в шапке), чтобы не хранить лишнее
        var k = Math.max(W / sw, H / sh), cw = W / k, ch = H / k, cx = (sw - cw) / 2, cy = (sh - ch) * 0.35;
        var c = document.createElement('canvas'); c.width = W; c.height = H;
        var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
        ctx.drawImage(img, cx, cy, cw, ch, 0, 0, W, H);
        var q = 0.72, url = c.toDataURL('image/jpeg', q);
        while (url.length > 260000 && q > 0.4) { q -= 0.08; url = c.toDataURL('image/jpeg', q); }
        cur.banner = url; render(); toast('Картинка загружена — не забудьте «Сохранить настройки»', 'success');
      };
      img.onerror = function () { toast('Не удалось открыть картинку', 'error'); };
      img.src = ev.target.result;
    };
    r.readAsDataURL(file);
  }
  function showSample() {
    var d = sample(); d.banner = cur.banner; d.kc = cur.color; d.kl = cur.lv;
    var w = (window.kpDocWin?kpDocWin():window.open('','_blank'));
    if (!w) { toast('Разрешите всплывающие окна', 'error'); return; }
    w.document.write(docHtml(d, cur.tpl, 'Пример КП', true)); w.document.close(); if (window.kpOn) kpOn.attach(w);
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('[data-kpv-tpl],[data-kpv-up],[data-kpv-rm],[data-kpv-pv],[data-kpv-col],[data-kpv-lv],[data-kpv-logo]');
    if (!t || !box() || !box().contains(t)) return;
    if (t.dataset.kpvTpl) { cur.tpl = t.dataset.kpvTpl; render(); }
    else if (t.dataset.kpvUp) { var i = document.getElementById('kpvBannerInput'); if (i) i.click(); }
    else if (t.dataset.kpvRm) { cur.banner = ''; render(); }
    else if (t.dataset.kpvPv) showSample();
    else if (t.dataset.kpvCol) { cur.color = t.dataset.kpvCol === 'none' ? '' : colOk(t.dataset.kpvCol); render(); }
    else if (t.dataset.kpvLv) { cur.lv = lvOk(t.dataset.kpvLv); render(); }
    else if (t.dataset.kpvLogo) logoColor(function (c) { if (!c) { toast('На логотипе нет яркого цвета — выберите цвет сами', 'error'); return; } cur.color = c; render(); });
  });
  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.dataset && ev.target.dataset.kpvUp && box() && box().contains(ev.target)) { ev.preventDefault(); ev.target.click(); }
  });
  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.id === 'kpvMgr') { cur.mgr = ev.target.checked; return; }
    if (ev.target && ev.target.id === 'kpvColorInput') { cur.color = colOk(ev.target.value); render(); return; }
    if (ev.target && ev.target.id === 'kpvBannerInput') { loadBanner(ev.target.files && ev.target.files[0]); ev.target.value = ''; }
  });
  if (document.readyState !== 'loading') render(); else document.addEventListener('DOMContentLoaded', render);
})();
