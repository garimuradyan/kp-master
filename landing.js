/* Карусель и окна на экране входа — вынесено из index.html (пункт 15в, 16.12.2026: встроенные <script> запрещены правилом страницы). LF. */
(function(){
  var CARD_W=340,GAP=14,STEP=CARD_W+GAP,STIFFNESS=330,DAMPING=30;
  var outer=document.getElementById('lpCarouselOuter');
  if(!outer)return;
  var track=document.getElementById('lpCarouselTrack');
  var dotsEl=document.getElementById('lpDots');
  var cards=Array.prototype.slice.call(track.querySelectorAll('.lp-feat-card'));
  var N=cards.length,current=0,springPos=0,springVel=0,targetPos=0,rafId=null,lastTime=null;
  function applyT(x){track.style.transform='translateX('+x+'px)';cards.forEach(function(c,i){var d=(x-(-i*STEP))/STEP;c.style.transform='rotateY('+Math.max(-90,Math.min(90,d*90))+'deg)';});}
  function animate(now){if(!lastTime)lastTime=now;var dt=Math.min((now-lastTime)/1000,0.05);lastTime=now;var f=-STIFFNESS*(springPos-targetPos);springVel+=(f-DAMPING*springVel)*dt;springPos+=springVel*dt;applyT(springPos);if(Math.abs(springPos-targetPos)>0.1||Math.abs(springVel)>0.5){rafId=requestAnimationFrame(animate);}else{springPos=targetPos;springVel=0;applyT(springPos);rafId=null;lastTime=null;}}
  function springTo(x){targetPos=x;if(!rafId){lastTime=null;rafId=requestAnimationFrame(animate);}}
  function goTo(idx){current=Math.max(0,Math.min(N-1,idx));springTo(-current*STEP);dotsEl.querySelectorAll('span').forEach(function(d,i){d.classList.toggle('active',i===current);});}
  for(var i=0;i<N;i++){var d=document.createElement('span');if(i===0)d.classList.add('active');(function(idx){d.onclick=function(){goTo(idx);};})(i);dotsEl.appendChild(d);}
  var isDragging=false,startX=0,startSpring=0;
  outer.addEventListener('mousedown',function(e){isDragging=true;startX=e.clientX;startSpring=springPos;if(rafId){cancelAnimationFrame(rafId);rafId=null;}outer.classList.add('grabbing');e.preventDefault();});
  outer.addEventListener('mousemove',function(e){if(!isDragging)return;var x=startSpring+(e.clientX-startX);x=Math.max(-(N-1)*STEP-40,Math.min(40,x));springPos=x;applyT(x);});
  function endDrag(e){if(!isDragging)return;isDragging=false;outer.classList.remove('grabbing');var diff=(e.clientX||startX)-startX;if(diff<-50)goTo(current+1);else if(diff>50)goTo(current-1);else goTo(current);}
  outer.addEventListener('mouseup',endDrag);outer.addEventListener('mouseleave',endDrag);
  var tX=0,tSp=0;
  outer.addEventListener('touchstart',function(e){tX=e.touches[0].clientX;tSp=springPos;if(rafId){cancelAnimationFrame(rafId);rafId=null;}},{passive:true});
  outer.addEventListener('touchmove',function(e){var x=tSp+(e.touches[0].clientX-tX);x=Math.max(-(N-1)*STEP-40,Math.min(40,x));springPos=x;applyT(x);},{passive:true});
  outer.addEventListener('touchend',function(e){var diff=e.changedTouches[0].clientX-tX;if(diff<-50)goTo(current+1);else if(diff>50)goTo(current-1);else goTo(current);});
  applyT(0);
})();

(function(){
  var CARDS=[
    {tag:'Продажи',tagStyle:'background:#fff7ed;color:#ea580c',icon:'<svg viewBox="0 0 24 24"><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="12" y2="17"/></svg>',title:'Коммерческие предложения',desc:'Оформляйте КП прямо с телефона за 3–5 минут. Менеджер выбирает работы и оборудование из готового прайса, указывает количество — система сама считает итог, скидку и предоплату.',items:['Выбор позиций из прайса компании — работы и оборудование','Автоматический расчёт суммы, скидки и предоплаты','Поддержка нескольких позиций в одном КП','Отправка клиенту: ссылка или PDF','История всех КП по каждому клиенту','Статусы КП: черновик, отправлено, согласовано']},
    {tag:'Документы',tagStyle:'background:#f5f3ff;color:#7c3aed',icon:'<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15l2 2 4-4"/></svg>',title:'Документы в один клик',desc:'Договор и акт формируются автоматически на основе данных из КП. Не нужно переносить информацию вручную — реквизиты компании и клиента подставляются сами.',items:['Договор на монтаж или сервисное обслуживание','Акт выполненных работ с перечнем позиций из КП','Автоподстановка реквизитов компании и клиента','Для юр. лиц: ИНН, КПП, юридический адрес','Для физ. лиц: ФИО и контактные данные','Скачивание документа в формате PDF']},
    {tag:'Команда',tagStyle:'background:#dcfce7;color:#16a34a',icon:'<svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',title:'Команда и роли',desc:'В системе 5 ролей с разными уровнями доступа. Директор видит всё и управляет командой. Менеджер работает с клиентами и КП. Мастер видит только свои выезды.',items:['Директор — полный доступ, управление командой и настройками','Менеджер — клиенты, КП, документы','Мастер — только свои выезды и задачи','Бухгалтер — просмотр финансовых документов','Оператор — приём и распределение заявок','До 10 сотрудников включая директора на компанию']},
    {tag:'Клиенты',tagStyle:'background:#eff6ff;color:#2563eb',icon:'<svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',title:'База клиентов',desc:'Все контакты компании в одном месте. Карточка клиента хранит контактные данные и полную историю взаимодействий — ни одно КП и ни один договор не потеряется.',items:['Карточка клиента: имя, телефон, адрес, комментарий','Физические лица и юридические лица с реквизитами','История всех КП и документов по клиенту','Быстрый поиск по имени или номеру телефона','Фильтрация по типу клиента и дате','Создание нового КП прямо из карточки клиента']},
    {tag:'Выезды',tagStyle:'background:#fff7ed;color:#ea580c',icon:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',title:'График выездов',desc:'Все монтажи и сервисные визиты отображаются в общем календаре. Выезд создаётся прямо из КП — адрес и данные клиента переносятся автоматически.',items:['Создание выезда из КП в один клик','Назначение мастера и дата выезда','Просмотр расписания по дням и неделям','Мастер видит свои задачи на сегодня и ближайшие дни','Статусы: запланирован, в работе, выполнен','Адрес объекта подставляется автоматически из КП']},
    {tag:'Доступ',tagStyle:'background:#dcfce7;color:#16a34a',icon:'<svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',title:'Любое устройство',desc:'Система работает в браузере — ничего устанавливать не нужно. Открывайте с телефона на объекте, с планшета в офисе или с компьютера. Сессия сохраняется — не нужно входить каждый раз.',items:['Работает в любом браузере: Chrome, Safari, Firefox','Адаптирован для телефона, планшета и компьютера','Вход по логину и паролю','Сессия сохраняется после закрытия вкладки','Ограничение устройств по роли: 1–3 одновременно','Директор может сбросить сессию сотрудника']}
  ];
  var overlay=document.getElementById('lpModalOverlay');
  var closeBtn=document.getElementById('lpModalClose');
  function openModal(idx){var d=CARDS[idx];document.getElementById('lpModalIcon').innerHTML=d.icon;var tag=document.getElementById('lpModalTag');tag.textContent=d.tag;tag.setAttribute('style',d.tagStyle);document.getElementById('lpModalTitle').textContent=d.title;document.getElementById('lpModalDesc').textContent=d.desc;var ul=document.getElementById('lpModalList');ul.innerHTML='';d.items.forEach(function(item){var li=document.createElement('li');li.textContent=item;ul.appendChild(li);});overlay.classList.add('open');document.body.style.overflow='hidden';}
  function closeModal(){overlay.classList.remove('open');document.body.style.overflow='';}
  closeBtn.addEventListener('click',closeModal);
  overlay.addEventListener('click',function(e){if(e.target===overlay)closeModal();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeModal();});
  document.querySelectorAll('.lp-feat-card-btn').forEach(function(btn,i){btn.addEventListener('click',function(e){e.stopPropagation();openModal(i);});});
})();

(function(){
  var tabs=document.querySelectorAll('.lp-ptab');
  tabs.forEach(function(tab){tab.addEventListener('click',function(){var t=tab.getAttribute('data-lptab');tabs.forEach(function(x){x.classList.remove('active');});tab.classList.add('active');document.querySelectorAll('.lp-ppanel').forEach(function(p){p.classList.remove('active');});document.getElementById('lp-panel-'+t).classList.add('active');});});
})();
