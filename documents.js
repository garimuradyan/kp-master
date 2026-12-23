(function(){
  var lastDocContext = null;

  window.openDocumentsModal = function(){
    if(typeof validateClient === 'function' && !validateClient()) return;
    if((!window.services || !services.length) && (!window.equipment || !equipment.length)){toast('Добавьте работы или оборудование для документов','error');return;}
    lastDocContext = buildDocumentContextFromCurrentQuote();
    var modal = document.getElementById('documentsModal');
    if(modal) modal.style.display = 'flex';
  };

  window.closeDocumentsModal = function(){
    var modal = document.getElementById('documentsModal');
    if(modal) modal.style.display = 'none';
  };

  window.printSelectedDocuments = function(){
    var contract = document.getElementById('docContractCheck') && document.getElementById('docContractCheck').checked;
    var act = document.getElementById('docActCheck') && document.getElementById('docActCheck').checked;
    var supplyContract = document.getElementById('docSupplyContractCheck') && document.getElementById('docSupplyContractCheck').checked;
    if(!contract && !act && !supplyContract){toast('Выберите договор или акт','error');return;}
    var ctx = lastDocContext || buildDocumentContextFromCurrentQuote();
    if(act && (!ctx.services || !ctx.services.length)){toast('Для акта добавьте хотя бы одну работу','error');return;}
    if(supplyContract && (!ctx.equipment || !ctx.equipment.length)){toast('Для договора поставки добавьте оборудование','error');return;}
    printDocumentsByTypes(ctx,{contract:contract,act:act,supplyContract:supplyContract});
    closeDocumentsModal();
  };

  // реквизиты компании для документов (из Настроек) — одни и те же для КП и для акта с выезда
  window.kpDocMaster = function(){
    var st = window.settings || {};
    var m = Object.assign({}, st);
    m.address = st.legalAddress || st.address || st.city || '';
    var bank = typeof kpCompanyBank === 'function' ? kpCompanyBank() : '';
    m.requisites = [bank, st.requisites].filter(Boolean).join('; ');
    var f = st.legalForm || 'ip';
    m.kpp = f === 'ooo' ? (st.kpp || '') : '';
    m.ogrn = f !== 'self' ? (st.ogrn || '') : '';
    m.ogrnLabel = f === 'ooo' ? 'ОГРН' : 'ОГРНИП';
    m.signer = f === 'ooo' && st.directorName ? ((st.directorPosition || 'Генеральный директор') + ' ' + st.directorName + (st.directorBasis ? ', действует на основании ' + st.directorBasis : '')) : '';
    return m;
  };

  window.buildDocumentContextFromCurrentQuote = function(){
    var c = typeof getClientData === 'function' ? getClientData() : {};
    var emailInput = document.getElementById('c-email');
    if(emailInput && !c.email) c.email = emailInput.value.trim();
    var t = typeof getTotals === 'function' ? getTotals() : {subtotal:0,discount:0,prepay:0,grand:0};
    return {
      client: c,
      master: kpDocMaster(),
      services: JSON.parse(JSON.stringify(window.services || [])),
      equipment: JSON.parse(JSON.stringify(window.equipment || [])),
      extraStages: JSON.parse(JSON.stringify(window.extraStages || [])),
      totals: Object.assign({}, t),
      today: new Date().toLocaleDateString('ru-RU'),
      num: typeof kpDocNum === 'function' ? kpDocNum() : String(Date.now()),
      color: (window.settings && settings.color) || '#0066ff',
      esc: typeof esc === 'function' ? esc : function(s){return String(s||'');},
      fmt: typeof fmt === 'function' ? fmt : function(n){return n+' ₽';}
    };
  };

  window.printDocumentsByTypes = function(ctx, types, win){
    var parts = [];
    if(types.contract && window.KP_DOCUMENT_TEMPLATES && KP_DOCUMENT_TEMPLATES.contract) parts.push(KP_DOCUMENT_TEMPLATES.contract(ctx));
    if(types.act && window.KP_DOCUMENT_TEMPLATES && KP_DOCUMENT_TEMPLATES.act) parts.push(KP_DOCUMENT_TEMPLATES.act(ctx));
    if(types.supplyContract && window.KP_DOCUMENT_TEMPLATES && KP_DOCUMENT_TEMPLATES.supplyContract) parts.push(KP_DOCUMENT_TEMPLATES.supplyContract(ctx));
    if(!parts.length){toast('Нет шаблонов документов','error');return;}
    var html = buildDocumentPrintHtml(ctx, parts.join(''));
    var w = win || (window.kpDocWin?kpDocWin():window.open('','_blank'));
    if(w){w.document.open();w.document.write(html);w.document.close();if(window.kpOn)kpOn.attach(w);try{w.document.title=docFileTitle(ctx,types);}catch(e){}
      var c=ctx.client||{};try{w.kpPdfMeta={name:c.name||'',phone:c.phone||'',num:ctx.num||'',addr:c.addr||''};}catch(e){}}
    else toast('Разрешите всплывающие окна','error');
  };

  window.kpPrintDocuments = function(ctx, types, win){ return window.printDocumentsByTypes(ctx, types, win); };
  // готовая страница документов (для сохранения в PDF)
  window.kpDocHtml = function(ctx, types){
    var T = window.KP_DOCUMENT_TEMPLATES || {}, parts = [];
    ['contract','act','supplyContract'].forEach(function(k){ if(types[k] && T[k]) parts.push(T[k](ctx)); });
    return parts.length ? buildDocumentPrintHtml(ctx, parts.join('')) : '';
  };

  // имя файла: «Договор_и_акт_Иван_Петров_D-104»
  function docFileTitle(ctx, types){
    var n=[];if(types.contract)n.push('Договор');if(types.act)n.push(n.length?'акт':'Акт');if(types.supplyContract)n.push(n.length?'договор_поставки':'Договор_поставки');
    return (n.length?n.join('_и_'):'Документы')+'_'+safeFileName(ctx.client&&ctx.client.name?ctx.client.name:'Клиент')+'_'+safeFileName(ctx.num);
  }
  function safeFileName(s){
    return String(s||'').trim()
      .replace(/[\\/:*?"<>|]+/g,' ')
      .replace(/\s+/g,'_')
      .replace(/^_+|_+$/g,'') || 'Клиент';
  }

  function buildDocumentPrintHtml(ctx, body){
    var docTitle='Документы_'+safeFileName(ctx.client&&ctx.client.name?ctx.client.name:'Клиент')+'_'+ctx.num;
    return '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no"><title>'+ctx.esc(docTitle)+'</title>'+docStyles(ctx.color)+'</head><body>'+(window.kpPdfBar?kpPdfBar(820):'<button class="pbtn" data-kp-click="window.print()">Сохранить как PDF</button>')+body+'</body></html>';
  }

  function docStyles(color){
    return '<style>'+ 
      '*{box-sizing:border-box}html,body{margin:0;background:#f3f4f6;color:#111;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}'+
      'body{padding:18px;font-size:12px;line-height:1.36}.pbtn{display:block;width:100%;max-width:820px;margin:0 auto 16px;padding:14px;border:0;border-radius:10px;background:'+color+';color:#fff;font-size:15px;font-weight:800;cursor:pointer}'+
      '.doc-page{width:100%;max-width:820px;margin:0 auto 18px;background:#fff;padding:34px 40px;border-radius:12px;box-shadow:0 8px 30px rgba(15,23,42,.12);page-break-after:always;overflow:hidden}'+
      '.doc-page:last-child{page-break-after:auto}.doc-topline{display:flex;justify-content:space-between;gap:16px;font-size:11px;color:#555;margin-bottom:8px}.doc-title{text-align:center;text-transform:none;letter-spacing:.1px;font-weight:900;font-size:17px;line-height:1.22;margin-bottom:14px}.doc-meta{text-align:center;color:#666;margin-bottom:14px}'+
      'h2{font-size:12.5px;margin:13px 0 6px;color:#111;text-align:center}p{margin:7px 0;overflow-wrap:anywhere}.doc-contract-body{white-space:pre-line;margin-top:8px;overflow-wrap:anywhere}.doc-contract-body::first-line{font-weight:900}table{width:100%;border-collapse:collapse;margin:10px 0 12px;table-layout:fixed}th{background:'+color+';color:#fff;font-size:10px;text-align:left;padding:6px 6px}td{border-bottom:1px solid #e5e7eb;padding:6px;font-size:10.5px;vertical-align:top;overflow-wrap:anywhere}.doc-money-cell{white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;overflow:hidden!important;text-align:right!important}.doc-money-nowrap{display:inline-block!important;max-width:100%!important;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;line-height:1.05!important;letter-spacing:-.55px!important;font-weight:800!important;color:inherit!important;text-decoration:none!important;font-variant-numeric:tabular-nums!important}.doc-total b .doc-money-nowrap{font-size:15px!important;color:'+color+'!important;text-decoration:none!important}a{color:inherit!important;text-decoration:none!important}th:nth-child(1),td:nth-child(1){width:30px;text-align:center}th:nth-child(3),td:nth-child(3){width:112px;text-align:right;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;overflow:hidden!important}th:nth-child(6),td:nth-child(6){width:124px;text-align:right;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;overflow:hidden!important}th:nth-child(4),td:nth-child(4){width:42px;text-align:center;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important}th:nth-child(5),td:nth-child(5){width:46px;text-align:center;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important}'+
      '.doc-total{display:flex;justify-content:flex-end;gap:18px;align-items:center;margin:8px 0 12px;font-size:13px}.doc-total-sub{margin:4px 0;font-size:12px;color:#444}.doc-total.doc-total-sub b,.doc-total.doc-total-sub b .doc-money-nowrap{font-size:13px!important;color:#111!important;letter-spacing:0!important}tr.doc-stage-row td,tr.doc-stage-row td:nth-child(1){background:#f3f6fb;font-size:11.5px;text-align:left!important;width:auto!important;padding-left:8px}.doc-total b{font-size:15px;color:'+color+'}.doc-sign-grid{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:16px}.doc-sign-grid>div{overflow-wrap:anywhere}.doc-sign-title{margin-top:12px;font-weight:700}.doc-sign-placeholder{margin-top:12px;color:#111}.doc-signature-img{display:block;max-width:170px;max-height:58px;object-fit:contain;margin-top:4px;position:relative;z-index:2}.doc-sign-wrap{position:relative;min-height:112px;margin-top:4px}.doc-sign-wrap .doc-signature-img{margin-top:0}.doc-sign-wrap{padding-top:4px}.doc-stamp-img{position:absolute;left:80px;top:-2px;width:112px;height:112px;object-fit:contain;z-index:1;opacity:.92}.compact br{line-height:1.25}'+
      '@media(max-width:640px){body{padding:10px}.doc-page{padding:22px 16px;border-radius:8px}.doc-title{font-size:15px}th,td{font-size:9px;padding:5px 3px}th:nth-child(3),td:nth-child(3){width:82px}th:nth-child(6),td:nth-child(6){width:92px}th:nth-child(4),td:nth-child(4){width:34px}th:nth-child(5),td:nth-child(5){width:36px}.doc-money-nowrap{letter-spacing:-.7px!important}.doc-sign-grid{grid-template-columns:1fr;gap:14px}.doc-topline{flex-direction:column;gap:2px}}'+
      '@media print{@page{size:A4;margin:0}html,body{background:#fff;margin:0!important;padding:0!important}.pbtn{display:none}body::before,body::after{display:none!important}.doc-page{max-width:none;margin:0;padding:12mm 12mm;box-shadow:none;border-radius:0;page-break-after:always;min-height:100vh}.doc-page:last-child{page-break-after:auto}}'+
      '/*V73_KP_LIKE_DOCUMENT_MONEY*/table{width:100%!important;max-width:100%!important;table-layout:fixed!important;border-collapse:collapse!important;}th{padding:7px 5px!important;line-height:1.15!important;vertical-align:middle!important;}td{padding:7px 5px!important;line-height:1.22!important;vertical-align:top!important;}th:nth-child(1),td:nth-child(1){width:28px!important;text-align:center!important;}th:nth-child(2),td:nth-child(2){width:auto!important;overflow-wrap:anywhere!important;word-break:break-word!important;}th:nth-child(3),td:nth-child(3){width:96px!important;text-align:right!important;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;}th:nth-child(4),td:nth-child(4){width:36px!important;text-align:center!important;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;}th:nth-child(5),td:nth-child(5){width:42px!important;text-align:center!important;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;}th:nth-child(6),td:nth-child(6){width:128px!important;text-align:right!important;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;}.doc-money-cell{white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;text-align:right!important;overflow:visible!important;text-decoration:none!important;}.doc-money-nowrap{display:inline-block!important;max-width:100%!important;white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important;line-height:1.05!important;font-weight:800!important;font-variant-numeric:tabular-nums!important;letter-spacing:-.35px!important;text-decoration:none!important;color:inherit!important;}.doc-total{display:flex!important;justify-content:flex-end!important;gap:18px!important;align-items:baseline!important;white-space:nowrap!important;overflow:visible!important;}.doc-total b{white-space:nowrap!important;display:inline-block!important;overflow:visible!important;color:\'+color+\'!important;font-size:15px!important;}.doc-total b .doc-money-nowrap{font-size:15px!important;color:\'+color+\'!important;letter-spacing:-.35px!important;}a,a:visited,a:hover,a:active{color:inherit!important;text-decoration:none!important;}a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;font-size:inherit!important;font-family:inherit!important;font-weight:inherit!important;}@media(max-width:640px){body{padding:10px!important}.doc-page{padding:22px 14px!important}th,td{font-size:9px!important;padding:5px 3px!important}th:nth-child(1),td:nth-child(1){width:24px!important}th:nth-child(3),td:nth-child(3){width:66px!important}th:nth-child(4),td:nth-child(4){width:28px!important}th:nth-child(5),td:nth-child(5){width:30px!important}th:nth-child(6),td:nth-child(6){width:80px!important}td:nth-child(2){hyphens:auto!important;-webkit-hyphens:auto!important}.doc-money-nowrap{letter-spacing:-.55px!important}.doc-total b .doc-money-nowrap{font-size:13px!important}}</style>';
  }

  /* ── Договор и акт из карточки сделки (решение владельца 14.12.2026: бухгалтер печатает, не открывая КП) ── */
  function dealDocCtx(h){
    var N = function(v){ var n = parseFloat(v); return isFinite(n) ? n : 0; };
    var Q = function(x){ var n = parseFloat(x && x.qty); return isFinite(n) && n > 0 ? n : 1; };
    var sum = function(l){ return (l || []).reduce(function(s, x){ return s + N(x && x.price) * Q(x); }, 0); };
    var st = [].concat.apply([], (h.extraStages || []).map(function(s){ return s && s.items || []; }));
    var w = sum(h.services) + sum(st), e = sum(h.equipment), sub = w + e;
    var rows = window.kpFin && kpFin.itemNet ? kpFin.itemNet(h) : [];
    var rev = rows.length ? rows.reduce(function(s, r){ return s + r.net; }, 0) : sub;
    var sel = h.discount && h.discount.scope === 'sel';
    var discEq = sel ? rows.filter(function(r){ return r.idx === -1; }).reduce(function(s, r){ return s + r.s - r.net; }, 0) : undefined;
    var prepay = Math.min(N(h.prepay), rev);
    var c = Object.assign({name: h.clientName || '', phone: h.clientPhone || ''}, h.client || {});
    return {
      client: c, master: kpDocMaster(),
      services: JSON.parse(JSON.stringify(h.services || [])),
      equipment: JSON.parse(JSON.stringify(h.equipment || [])),
      extraStages: JSON.parse(JSON.stringify(h.extraStages || [])),
      totals: {worksSubtotal: w, equipmentSubtotal: e, subtotal: sub, discount: Math.max(0, sub - rev), prepay: prepay,
               total: rev, grand: Math.max(0, rev - prepay), discScope: sel ? 'sel' : 'all', discEq: discEq},
      today: new Date().toLocaleDateString('ru-RU'), num: String(h.num || ''),
      color: (window.settings && settings.color) || '#0066ff',
      esc: typeof esc === 'function' ? esc : function(s){ return String(s || ''); },
      fmt: typeof fmt === 'function' ? fmt : function(n){ return n + ' ₽'; }
    };
  }
  function dealDocRole(){ var r = typeof getCrmRole === 'function' && typeof kpNormRole === 'function' ? kpNormRole(getCrmRole()) : ''; return r === 'director' || r === 'admin' || r === 'manager' || r === 'accountant'; }
  if(typeof window.kpDealBlock === 'function') kpDealBlock('docs', 35, function(h, slot){
    if(!(h && h.id && h.num && dealDocRole() && window.KP_DOCUMENT_TEMPLATES)) return;
    var hasW = (h.services || []).length || (h.extraStages || []).some(function(s){ return s && (s.items || []).length; });
    var hasE = (h.equipment || []).length;
    if(!hasW && !hasE) return;
    var b = function(t, l){ return '<button class="btn btn-ghost btn-sm" data-doc-deal="' + String(h.id).replace(/[^\w-]/g, '') + '" data-doc-type="' + t + '">' + l + '</button>'; };
    slot.innerHTML = '<div class="dp-fact dp-docs"><div class="dp-fact-h">Документы</div><div class="dp-docs-b">' +
      (hasW ? b('contract', 'Договор') : '') + (hasE ? b('supplyContract', 'Договор поставки') : '') + (hasW ? b('act', 'Акт') : '') + '</div></div>';
  });
  document.addEventListener('click', function(e){
    var el = e.target && e.target.closest ? e.target.closest('[data-doc-deal]') : null; if(!el) return;
    var h = (window.historyData || []).filter(function(x){ return String(x.id) === el.getAttribute('data-doc-deal'); })[0];
    if(!h){ toast('Сделка не найдена — обновите страницу', 'error'); return; }
    var t = {}; t[el.getAttribute('data-doc-type')] = true;
    window.printDocumentsByTypes(dealDocCtx(h), t);
  });

  window.addEventListener('DOMContentLoaded',function(){
    var modal = document.getElementById('documentsModal');
    if(modal) modal.addEventListener('click',function(e){if(e.target===modal)closeDocumentsModal();});
  });
})();
