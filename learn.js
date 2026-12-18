/* Пункт 15. «Обучение» — статьи с короткими роликами, частые вопросы, «С чего начать» и подсказки в разделах.
   Макет документы/макет_обучение.html («да» владельца 15.12.2026). Ролики снимает tools/learn_video/rec.py на учебной
   компании: learn/<id>.mp4 + learn/<id>.json (шаги ролика со временем — нажали на шаг, ролик перематывается).
   Каждая роль видит только свои статьи; директор и администратор переключают роль, чтобы показать сотруднику.
   Значок «?» в шапке раздела и строка «Впервые здесь?» — только новичкам (первые 30 дней, kp_learn_get), потом
   всё — в разделе «Обучение». Отметки «смотрел» и «помогло / нет» — в базе (migration_64, kp_learn_mark);
   поиск без результата — kp_learn_miss_add (владелец сервиса видит в кабинете, что ищут и не находят). */
(function(){
  'use strict';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function rawRole(){var r=document.body.dataset.crmRole||(typeof getCrmRole==='function'?getCrmRole():'');return(r==='superadmin'||r==='director'||!r)?'director':r;}
  // d — директор и администратор, m — менеджер, w — мастер, a — бухгалтер, s — склад
  var RCODE={director:'d',admin:'d',manager:'m',master:'w',accountant:'a',warehouse:'s'};
  var ROLES=[['d','Директор'],['m','Менеджер'],['w','Мастер'],['a','Бухгалтер'],['s','Склад']];
  function myCode(){return RCODE[rawRole()]||'m';}
  function isBoss(){return myCode()==='d';}

  var GROUPS=[['sales','Продажи','КП, сделки, клиенты'],['work','Работа','график, выезды, акт'],['money','Деньги','оплаты, зарплата, итоги'],
    ['stock','Склад','приход, списание, закупки'],['comm','Связь с клиентами','заявки, чаты, звонки'],['company','Компания','настройка, сотрудники, сервис']];

  /* Статьи: id (латиница — имя ролика learn/<id>.mp4), группа, кому, заголовок, подзаголовок, разделы («?» и «Открыть»),
     v:1 — есть ролик, шаги текстом (кнопки — как в программе). */
  var ARTS=[
    {id:'kp_new',g:'sales',r:'dm',t:'Как сделать КП за 3 минуты',s:'Клиент, работы из прайса, скидка, сохранить',p:['new'],v:1,steps:[
      'Меню → «Новое КП». Впишите имя и телефон клиента, адрес объекта','«Далее — Услуги»','Оборудование — «Из списка оборудования» или «Со склада»: отметьте нужное → «Добавить выбранное»',
      'Работы — «Из прайса»: монтаж, трасса, вакуумирование, цены подставятся сами','Количество меняйте прямо в строке — сумма пересчитается. Внизу — скидка и предоплата',
      '«Далее — Предпросмотр» — так КП увидит клиент','«Сохранить» — КП попадёт в «Сделки». Дальше — PDF клиенту или выезд в «График»']},
    {id:'kp_stages',g:'sales',r:'dm',t:'Этапы и оборудование в КП',s:'Этап 1, Этап 2 и итог по каждому',p:['new'],v:1,steps:[
      'В «Новом КП» на шаге «Услуги» — «Добавить этап»: у этапа свои работы (например, закладка трассы до ремонта и монтаж после)',
      'Оборудование идёт отдельным разделом. Внизу КП — итог по каждому разделу, потом «Итого» и «К оплате»',
      'Скидка — на всё КП или «на выбранные позиции»: отметьте позиции галочкой «скидка»',
      'При постановке выезда программа спросит, какие этапы везти, — у каждого этапа своя сумма, выезд и зарплата мастера']},
    {id:'deal_stages',g:'sales',r:'dma',t:'Стадии сделки и отказ',s:'Канбан, перетаскивание, причина отказа',p:['kanban','deals'],v:1,steps:[
      'Меню → «Канбан»: колонки — стадии от «Новые» до «Выполнено»','Перетащите карточку в другую колонку — стадия поменяется. На телефоне — кнопка «Стадия» в карточке',
      '«Отказ» — программа спросит причину; причины видны в «Аналитике»','Выезды двигают стадию сами: мастер выехал — «В работе», всё готово или подписан акт — «Выполнено»']},
    {id:'deal_card',g:'sales',r:'dma',t:'Карточка сделки: всё по клиенту',s:'Заявка, выезды, деньги, склад, чаты, история',p:['deals','history'],v:1,steps:[
      '«Сделки» → нажмите на сделку: откроется карточка','В ней — заявка, выезды, гарантия, склад и закупки, документы, 1С, переписка и история',
      '«Изменить КП» — правка той же сделки: номер и связи сохраняются','«Финансы сделки» — оплаты, расходы и зарплата по этой сделке']},
    {id:'docs',g:'sales',r:'dma',t:'PDF, договор и акт клиенту',s:'Один шаблон на всю программу',p:['deals','history'],v:1,steps:[
      'Карточка сделки → блок «Документы»: «Договор», «Договор поставки», «Акт» — откроются для печати или PDF',
      'Реквизиты берутся из «Настройки» → «Компания» и «Подпись и печать»','Тексты договоров меняются в «Настройках» — шаблоны договора на монтаж и договора поставки',
      'Акт клиент подписывает пальцем на выезде мастера — подписанный PDF сам ложится на диск компании']},
    {id:'client_org',g:'sales',r:'dm',t:'Договор для ИП и компании',s:'Реквизиты клиента по ИНН',p:['new'],steps:[
      'В «Новом КП» переключатель «Частное лицо / ИП / Компания»','Начните вводить ИНН или название — программа подскажет реквизиты, выберите строку',
      'Не нашлось — впишите реквизиты вручную, они сохранятся','Для ИП и компаний договор собирается из отдельного шаблона с реквизитами обеих сторон']},
    {id:'kp_view',g:'sales',r:'d',t:'Вид КП: 4 шаблона и своя шапка',s:'«Деловой», «Официальное письмо», «Спецификация», «Строгий»',p:['settings'],steps:[
      '«Настройки» → «Логотип и стиль»: выберите один из 4 шаблонов КП','Там же — своя картинка шапки КП (программа сама сожмёт её)','Шаблон один для просмотра, PDF и печати']},
    {id:'tasks',g:'sales',r:'dmwas',t:'Задачи и напоминания',s:'Себе и коллегам, с колокольчиком',p:['tasks'],v:1,steps:[
      'Меню → «Задачи» → «Новая задача»: что сделать, кому и к какому сроку','Исполнителю придёт уведомление в колокольчик и push','Просроченные задачи видны на «Главной» в «Что горит сегодня»']},

    {id:'visit_new',g:'work',r:'dm',t:'Поставить выезд мастеру',s:'Дата, вид работ, мастер, сделка',p:['schedule'],v:1,steps:[
      'Из сделки: «В график» — работы и сумма возьмутся из КП. Или «График» → «Добавить выезд»','Выберите дату, время, вид выезда и мастера',
      'Если у клиента несколько сделок — в поле «К какой сделке» выберите нужную или «Ни к какой» (отдельная работа)','«Сохранить» — мастеру придёт выезд в программу и в Telegram']},
    {id:'visit_map',g:'work',r:'dm',t:'Маршруты мастеров в Яндекс Картах',s:'Все адреса дня одной ссылкой',p:['schedule'],steps:[
      '«График» → кнопка «Маршруты»: выезды выбранного дня по мастерам',
      'У мастера — «Маршрут в Яндекс Картах»: все адреса дня по времени, Яндекс построит путь с пробками',
      'У каждого адреса — «Яндекс» и «2ГИС»: открыть этот адрес на карте',
      'В окне выезда под адресом — «Открыть адрес: Яндекс Карты · 2ГИС»',
      'Город из «Настроек» подставляется сам, квартира и этаж в ссылку не попадают']},
    {id:'load',g:'work',r:'dm',t:'Загрузка бригад',s:'Кто свободен на неделе',p:['schedule'],v:1,steps:[
      '«График» → «Загрузка»: неделя по мастерам — зелёный свободен, жёлтый частично, красный занят','Ниже — «Ближайшее окно» на нужный вид работ',
      'В новом выезде окончание ставится само по виду работ, программа предупредит о пересечении','Длительность выездов, рабочий день, выходные и отпуска мастеров — «Настройки» в «Загрузке» (директор и администратор)']},
    {id:'confirm',g:'work',r:'dm',t:'Подтверждение выездов накануне',s:'Клиент ждёт мастера? Отметки и напоминания',p:['schedule','settings'],steps:[
      '«График» → «Подтверждения»: выезды, которые подтверждаем сегодня — в последний рабочий день перед ними (воскресенье выходной — выезды на понедельник подтверждают в субботу)',
      'У каждого выезда видно, чей клиент и статус: «Не подтверждён», «Ждём ответа», «✓ Подтверждён», «Не дозвонились», «Отказ»',
      'Кнопки «Подтвердил», «Не дозвонился», «Отказ», «Перенос» (откроет выезд — поставьте новую дату), «Позвонить», «Написать»',
      'Если включена отправка, CRM сама пишет клиенту в его чат с компанией и просит ответить цифрой: 1 — всё в силе (выезд подтвердится сам), 2 — перенести, 3 — отменить (придёт ответственному в колокольчик). Ответил не цифрой — CRM вежливо попросит цифру',
      'Включает и настраивает директор: «Настройки» → «Подтверждение выездов» (время напоминаний, текст, видит ли менеджер всех клиентов). Рабочие дни — «Настройки» → «Компания»']},
    {id:'master_day',g:'work',r:'w',t:'Мои выезды и маршрут на день',s:'Адрес, телефон клиента, что сделать',p:['schedule'],v:1,steps:[
      '«График» → сегодня: ваши выезды по времени','Нажмите на выезд — адрес, телефон клиента, работы и оборудование','Внизу — «Мой маршрут»: адреса по порядку, «Маршрут» и «2ГИС» к каждому, «Весь день в Яндекс Картах»',
      'Новые и перенесённые выезды приходят в колокольчик и в Telegram (подключается на «Графике»)']},
    {id:'master_act',g:'work',r:'wdm',t:'На объекте: работы по факту, акт и подпись',s:'Фото, факт, подпись клиента пальцем',p:['schedule'],v:1,steps:[
      'В выезде «Выехал» — сделка перейдёт «В работу»','«Фото до» и «Фото после» — снимки сами уходят на диск компании',
      'Сделали больше или меньше, чем в КП, — отметьте «по факту», сумма сделки пересчитается после подписи','«Акт»: клиент расписывается пальцем → «Сохранить подписанный акт». Готово — «Готово»']},
    {id:'master_pay',g:'work',r:'wda',t:'Оплата от клиента и чеки',s:'Деньги компании у мастера',p:['schedule','accountant'],v:1,steps:[
      'В выезде «Оплата от клиента»: программа покажет, сколько получить с учётом работ по факту — оплата сразу попадёт в финансы сделки',
      '«График» → «У меня на руках»: сколько денег компании у вас','«Расход по чеку» — с фото чека, директор примет или отклонит','Директор и бухгалтер видят всё в «Итоги» → «Деньги у мастеров»']},
    {id:'survey',g:'work',r:'dmw',t:'Осмотр → КП',s:'Мастер отмечает работы, менеджер делает КП',p:['schedule'],steps:[
      'Менеджер ставит выезд вида «Осмотр»','Мастер на месте: «Заполнить осмотр» — работы из каталога (без цен), комментарий, голосовая заметка → «Отправить менеджеру»',
      'Менеджеру приходит «Осмотр готов»','В выезде «Сделать КП из осмотра» — работы встанут в новое КП с вашими ценами']},
    {id:'warranty',g:'work',r:'dmw',t:'Гарантийное обращение',s:'Кто монтировал, действует ли гарантия',p:['deals','service'],steps:[
      'Карточка сделки → «Гарантийное обращение»: программа покажет срок гарантии, кто монтировал и какое оборудование',
      'Отметьте жалобу → выезд «Гарантия» откроется в «Графике» тому же мастеру','После выезда мастер пишет причину и затраты: «Итог гарантии»','Сводка — «Аналитика» → «Гарантия»']},
    {id:'my_salary',g:'work',r:'w',t:'Моя зарплата',s:'Монтажи, премии и «К выплате»',p:['mysalary'],v:1,steps:[
      'Меню → «Моя зарплата»: месяц, монтажи и сумма за каждый','Премии, аванс и вычеты — от директора','Монтаж «по факту» считается после подписи клиента или «Готово»']},

    {id:'deal_fin',g:'money',r:'dma',t:'Оплаты и расходы по сделке',s:'Предоплата, остаток, способ оплаты',p:['deals','accountant'],v:1,steps:[
      'Карточка сделки → «Финансы сделки»','«Оплата»: дата, сумма, способ — долг клиента пересчитается сам','Расходы, материалы со склада и зарплата мастеров — в той же карточке',
      'Выезд не попал в сделку — «привязать сюда» в списке выездов']},
    {id:'close_fin',g:'money',r:'da',t:'Закрыть финансы и этапы',s:'Зафиксировать итог сделки',p:['deals','accountant'],steps:[
      '«Финансы сделки» → «Закрыть финансы»: итог сделки фиксируется для «Итогов» и зарплаты',
      'Если в КП несколько этапов — у каждого этапа своя кнопка «Закрыть этап»','Что-то поменялось после закрытия — программа покажет «изменилось после закрытия»: «Пересчитать» или «Оставить как было»']},
    {id:'results',g:'money',r:'da',t:'Итоги: деньги, зарплата, прибыль',s:'По месяцу монтажа и по датам оплат',p:['accountant'],v:1,steps:[
      'Меню → «Итоги»: сделки по месяцу монтажа, «Деньги» — по дате оплаты','«Зарплата»: оклады, проценты, монтажи мастеров, премии и вычеты','«Налог» и «Сверка» с клиентом — свои вкладки',
      'В каждой вкладке — «Экспорт» в Excel']},
    {id:'tax',g:'money',r:'da',t:'Налог и сверка с клиентом',s:'Подсказка по налогу, акт сверки',p:['accountant','settings'],steps:[
      'Режим налога и ставки — «Настройки» → «Оплата и налог»','«Итоги» → «Налог»: месяц, квартал или год. Это подсказка, не декларация',
      '«Итоги» → «Сверка»: клиент и период — начислено, оплачено, долг; «Акт сверки» — для печати и подписи']},
    {id:'close',g:'money',r:'da',t:'Закрытие месяца',s:'Проверка, пакет Excel, закрыть месяц',p:['accountant'],steps:[
      'Расходы в налог идут по дате оплаты: у закупа в «Финансах сделки» — поставщик и «Оплачено», у зарплаты — «Дата выплаты»',
      'Оборудование клиента попадает в расходы, когда оно оплачено поставщику и продано клиенту (ст. 346.17 НК)',
      '«Итоги» → «Закрытие месяца»: список замечаний — что поправить до закрытия',
      '«Скачать пакет за месяц» — один Excel: поступления, расходы, книга учёта доходов и расходов, зарплата, долги, налог',
      '«Закрыть месяц» — закрывают директор или бухгалтер; открыть закрытый месяц может только директор']},

    {id:'wh_in',g:'stock',r:'dsm',t:'Приход товара и загрузка из Excel',s:'Остатки, приход, шаблон',p:['warehouse'],v:1,steps:[
      'Меню → «Склад»: что есть, сколько и по какой цене','«Приход»: название, количество, цена закупки и накладная → «Оприходовать». Много позиций — «Шаблон», заполнить в Excel и «Импорт»',
      'Пришёл заказ поставщику — «Закупки» → заказ → «Принять товар» (можно частично)']},
    {id:'wh_off',g:'stock',r:'dms',t:'Списать материал в сделку',s:'Остаток уменьшится сам',p:['warehouse','deals'],steps:[
      'Карточка сделки → «Финансы сделки» → материалы со склада: выберите позицию и количество → «Списать»',
      'Списывается сначала партия под эту сделку, потом самые старые','Ошиблись — «вернуть»: товар вернётся на склад']},
    {id:'procure',g:'stock',r:'dms',t:'Закупки и «Запросить всё»',s:'Заказы поставщикам одним нажатием',p:['warehouse'],v:1,steps:[
      '«Склад» → «Поставщики»: кто что возит, менеджеры и их бренды','«Закупки» → «Запросить всё»: нехватка по сделкам «В работе» разложится по поставщикам — проверьте и отправьте',
      'Письмо уходит таблицей, имён клиентов поставщик не видит','Поставщик молчит дольше срока — придёт напоминание; пришло — «Принять товар»']},
    {id:'inventory',g:'stock',r:'ds',t:'Инвентаризация',s:'Пересчитать и поправить остатки',p:['warehouse'],steps:[
      '«Склад» → «Инвентаризация»: впишите, сколько есть на самом деле','Недостача списывается с самых старых партий, излишек — приходом по цене позиции']},

    {id:'leads',g:'comm',r:'dm',t:'Заявки с сайта и очередь менеджеров',s:'Кому отдавать новую заявку',p:['deals','settings'],steps:[
      '«Настройки» → «Приём заявок с сайта»: ссылка для формы на сайте или код для разработчика','Новая заявка — сделка в колонке «Новые» и уведомление',
      'Очередь: заявка уходит тому, кто дольше без обращения; не ответил вовремя — следующему','«Беру в работу» — заявка ваша. Спам — «Это спам»']},
    {id:'chats',g:'comm',r:'dm',t:'Чаты с клиентами',s:'Telegram, WhatsApp, Max, ВК, Авито, почта',p:['chats'],steps:[
      'Меню → «Чаты»: все сообщения клиентов в одном месте','Чат привязывается к сделке — переписка видна в карточке сделки',
      'Подключение каналов — «Настройки» → «Чаты с клиентами» (директор)','Сообщения не стираются: удалённое клиентом остаётся с пометкой']},
    {id:'calls',g:'comm',r:'dm',t:'Звонки и телефония',s:'Звонки в карточке клиента',p:['calls'],steps:[
      'Меню → «Звонки»: входящие, исходящие, пропущенные и записи','Подключение АТС — «Настройки» → «Телефония»: ключи из кабинета АТС, адрес для уведомлений, внутренние номера',
      'Пропущенные приходят в колокольчик']},
    {id:'reviews',g:'comm',r:'d',t:'Отзывы клиентов',s:'Оценка после подписанного акта',p:['settings','analytics'],steps:[
      '«Настройки» → «Отзывы клиентов»: включить, через сколько дней, текст и ссылки на Яндекс Карты, 2ГИС, Авито',
      'Клиент отвечает на 3 вопроса и видит ссылки на площадки','Плохая оценка сразу приходит директору; сводка — «Аналитика» → «Отзывы»']},

    {id:'setup',g:'company',r:'d',t:'Первая настройка компании',s:'Реквизиты, печать и подпись, налог',p:['settings'],v:1,steps:[
      '«Настройки» → «Компания»: название, ИНН, телефон, адрес — попадут в КП, договор и акт','«Подпись и печать» — картинка печати и подпись',
      '«Оплата и налог» — способы оплаты и налог, они нужны для «Итогов»','Нажмите «Сохранить» внизу карточки']},
    {id:'price',g:'company',r:'d',t:'Прайс: загрузить из Excel',s:'Работы, оборудование, материалы',p:['catalog'],v:1,steps:[
      '«Каталог» → «Шаблон» — скачается файл Excel с нужными колонками','Заполните шаблон: название, единица, цена','«Импорт» → выберите файл — позиции добавятся','«Экспорт» — выгрузить прайс обратно в Excel. Одну позицию — «Добавить», цену и название можно менять прямо в строке']},
    {id:'staff',g:'company',r:'d',t:'Сотрудники и их входы',s:'Роль, логин, пароль, права',p:['employees'],v:1,steps:[
      '«Сотрудники» → «+ Добавить»: ФИО, логин, пароль и роль → «Сохранить»','Сотрудник входит: «Я сотрудник компании» → логин и пароль','Галочки прав — что можно этому сотруднику; менеджеру — «деньги: все сделки или только свои»',
      'Забыл пароль — директор задаёт новый в карточке сотрудника']},
    {id:'push',g:'company',r:'dmwas',t:'Уведомления на телефон',s:'Колокольчик и push',p:['dashboard','schedule'],steps:[
      'Колокольчик вверху → шестерёнка: отметьте, какие уведомления присылать → «Включить на этом устройстве»','Браузер спросит разрешение — «Разрешить»',
      'iPhone: откройте сайт в Safari → «Поделиться» → «На экран Домой», запустите с экрана и включите уведомления там','«Проверить» пришлёт пробное уведомление']},
    {id:'tg_master',g:'company',r:'wd',t:'Telegram для мастера',s:'Выезды на телефон',p:['schedule'],steps:[
      '«График» → «Подключить Telegram» → в боте @KPpayment_bot «Старт»','Приходит: назначен, перенесён, изменён или отменён выезд. Адреса и данных клиента в Telegram нет — они в программе',
      'Отключить — «Отключить» на «Графике»']},
    {id:'c1',g:'company',r:'da',t:'Связь с 1С',s:'КП уходит в 1С по кнопке',p:['settings','deals'],steps:[
      'Нужна 1С с включённым OData — это делает ваш специалист по 1С','«Настройки» → «Связь с 1С»: адрес базы, логин и пароль пользователя 1С → «Проверить подключение»',
      '«Синхронизировать с 1С» — подтянутся организации и номенклатура','В сделке «Отправить в 1С» — счёт делают в 1С «на основании»']},
    {id:'disk',g:'company',r:'d',t:'Диск компании для файлов и фото',s:'Файлы только на вашем диске',p:['settings','files'],steps:[
      '«Настройки» → «Диск компании» → подключите диск','Фото с выездов, акты и документы сами раскладываются по папкам клиентов','У нас файлы не хранятся']},
    {id:'audit',g:'company',r:'d',t:'Журнал действий и удалённые сделки',s:'Кто что сделал, вернуть удалённое',p:['settings'],steps:[
      '«Настройки» → «Журнал действий»: кто, что и когда; фильтр по сотруднику и периоду','Удалённую сделку можно вернуть в течение месяца — «Восстановить» в журнале']},
    {id:'support',g:'company',r:'dmwas',t:'Поддержка',s:'Вопрос и доступ для поддержки',p:['about'],steps:[
      '«О сервисе» → «Поддержка»: напишите вопрос, ответ придёт туда же и в колокольчик','Посмотреть программу поддержка может только с вашего разрешения: «Настройки» → «Доступ поддержки» (директор)',
      'Каждое действие поддержки видно в «Журнале действий»']},
    {id:'billing',g:'company',r:'d',t:'Оплата доступа',s:'Продление и «только просмотр»',p:['about'],steps:[
      'Оплата и продление — в Telegram-боте @KPpayment_bot','Сколько дней осталось — счётчик вверху программы','После окончания оплаты 7 дней программа открыта только для просмотра — данные не пропадают']}
  ];
  var BYID={};ARTS.forEach(function(a){BYID[a.id]=a;});

  /* Частые вопросы: [вопрос, кому, шаги ответа, статья] */
  var FAQ=[
    ['Мастер не видит свой выезд','dm',['Проверьте, что в выезде выбран именно этот мастер («График» → выезд → «Мастер»)','Мастер должен войти под своим логином, а не под общим','Выезд на другой день — мастер листает «График» стрелками'],'visit_new'],
    ['Выезд не попал в финансы сделки','dma',['Если у клиента несколько сделок, программа не угадывает: откройте выезд и выберите сделку в поле «К какой сделке»','Или «Финансы сделки» → в списке выездов «привязать сюда»','Выезд считается только в одной сделке — при привязке он уйдёт из другой'],'deal_fin'],
    ['Клиент подписал акт, а сумма сделки не изменилась','dma',['Сумма пересчитывается по работам «по факту», если мастер их отметил в выезде','Проверьте выезд: отмечены ли работы по факту и сохранён ли подписанный акт','Если финансы сделки уже закрыты — там будет «изменилось после закрытия»: «Пересчитать»'],'master_act'],
    ['Как мастеру принять оплату наличными','dw',['Мастер в выезде нажимает «Оплата от клиента» и вписывает сумму','Оплата сразу попадает в финансы сделки, а деньги — на «У меня на руках» у мастера','Сдал деньги — директор или бухгалтер отмечают в «Итоги» → «Деньги у мастеров»'],'master_pay'],
    ['Почему предоплата не вычитается из суммы сделки','dma',['Сумма сделки — это стоимость минус скидка: сколько клиент платит всего','Предоплата — часть этой суммы, в КП клиенту она видна как «Предоплата / К оплате»','Что оплачено и сколько осталось — в «Финансах сделки»'],'deal_fin'],
    ['Как вернуть удалённую сделку','d',['«Настройки» → «Журнал действий»','Найдите удаление сделки → «Восстановить»','Удалённые сделки хранятся месяц'],'audit'],
    ['Почему зарплата мастера не появилась в «Итогах»','da',['Монтаж «по факту» считается после подписи клиента или «Готово»','Выезд должен быть в сделке — если нет, выберите сделку в окне выезда или «привязать сюда» в финансах','Зарплата идёт в месяц выезда'],'results'],
    ['Что значит «изменилось после закрытия»','da',['Финансы сделки закрыты, а потом поменялись КП, выезды или оплаты','«Пересчитать» — взять новые цифры','«Оставить как было» — сохранить закрытый итог'],'close_fin'],
    ['Как поменять пароль сотруднику','d',['«Сотрудники» → карточка сотрудника','Впишите новый пароль (6–16 символов) → «Сохранить»','Старый вход сотрудника закроется'],'staff'],
    ['Не приходят уведомления на телефон','dmwas',['Колокольчик → шестерёнка → «Включить на этом устройстве» и «Разрешить» в браузере','iPhone — только через значок на экране «Домой» (Safari → «Поделиться» → «На экран Домой»)','«Проверить» пришлёт пробное уведомление'],'push'],
    ['Почему программа только для просмотра','dmwas',['Закончилась оплата доступа — 7 дней программа открыта для просмотра, данные не пропадают','Продление — в Telegram-боте @KPpayment_bot','После оплаты всё снова работает'],'billing'],
    ['Как поменять вид КП','d',['«Настройки» → «Логотип и стиль»','Выберите один из 4 шаблонов и, если нужно, картинку шапки','Шаблон один для просмотра, PDF и печати'],'kp_view']
  ];

  /* «С чего начать» — директору новой компании; шаг отмечается сам по данным */
  var START=[
    ['setup','Заполнить реквизиты, печать и подпись',function(){var s=window.settings||{};return !!(String(s.company||'').trim()&&String(s.inn||'').trim());}],
    ['price','Загрузить прайс',function(){var c=typeof kpCatalogData==='function'?kpCatalogData():null;return !!c&&((c.works||[]).length+(c.equipment||[]).length+(c.materials||[]).length)>0;}],
    ['staff','Добавить сотрудников и выдать им входы',function(){return (empCount||0)>0;}],
    ['kp_new','Сделать первое КП',function(){return (window.historyData||[]).length>0;}],
    ['visit_new','Поставить выезд мастеру в «График»',function(){return typeof getScheduleJobs==='function'&&(getScheduleJobs()||[]).length>0;}]
  ];
  var empCount=null;

  var st={tab:'arts',q:'',role:'',art:'',marks:{},newbie:false,loaded:false,missT:null,lastMiss:''};
  var chapters={};   // id → [{t,text}] из learn/<id>.json

  function viewRole(){return isBoss()?(st.role||'d'):myCode();}
  // директор видит всё; сотрудник и «показать как видит» — только статьи своей роли
  function artsFor(code){return ARTS.filter(function(a){return a.r.indexOf(code)>-1||(code==='d'&&!st.role);});}
  function faqFor(code){return FAQ.filter(function(f){return f[1].indexOf(code)>-1||(code==='d'&&!st.role);});}
  function norm(s){return String(s||'').toLowerCase().replace(/ё/g,'е');}
  function match(text,q){q=norm(q).trim();if(!q)return true;var t=norm(text);return q.split(/\s+/).every(function(w){return t.indexOf(w)>-1;});}

  function api(fn,args){
    if(!window.sb||!window.currentKeyId||typeof rpcAuthParams!=='function')return Promise.resolve(null);
    return sb.rpc(fn,Object.assign(rpcAuthParams(),args||{})).then(function(r){return r&&r.data;}).catch(function(){return null;});
  }
  function load(){
    return api('kp_learn_get').then(function(d){
      if(d&&d.ok!==false){st.marks=d.marks||{};st.newbie=!!d.newbie;}
      st.loaded=true;
    });
  }
  function mark(id,what){
    var m=st.marks[id]=st.marks[id]||{};if(what==='seen'){if(m.seen)return;m.seen=true;}else m.helpful=(what==='yes');
    api('kp_learn_mark',{p_article:id,p_what:what});
  }

  var ICO_PLAY='<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
  function card(a){
    var m=st.marks[a.id]||{};
    return '<button class="lr-card" type="button" data-kp-click="kpLearnOpen(\''+a.id+'\')">'+
      '<span class="lr-card-t">'+esc(a.t)+'</span><span class="lr-card-s">'+esc(a.s)+'</span>'+
      '<span class="lr-card-f">'+(a.v?'<span class="lr-vid">'+ICO_PLAY+'ролик</span>':'<span class="lr-txt">по шагам</span>')+(m.seen?'<span class="lr-seen">✓ смотрели</span>':'')+'</span></button>';
  }

  function startHtml(){
    if(!isBoss()||st.q)return '';
    var done=START.filter(function(s){try{return s[2]();}catch(e){return false;}}).length;
    if(done===START.length&&!st.newbie)return '';
    var pct=Math.round(done*100/START.length);
    return '<div class="lr-start"><div class="lr-start-h"><b>С чего начать</b><span>'+done+' из '+START.length+'</span></div>'+
      '<div class="lr-bar" aria-hidden="true"><i style="width:'+pct+'%"></i></div><ol class="lr-start-l">'+START.map(function(s,i){
        var ok=false;try{ok=s[2]();}catch(e){}
        var a=BYID[s[0]];
        return '<li class="'+(ok?'ok':'')+'"><span class="lr-n" aria-hidden="true">'+(ok?'✓':(i+1))+'</span><span class="lr-start-t">'+esc(s[1])+'</span>'+
          (a?'<button class="btn btn-ghost btn-sm" type="button" data-kp-click="kpLearnOpen(\''+a.id+'\')">'+(a.v?'Смотреть':'Как')+'</button>':'')+'</li>';
      }).join('')+'</ol></div>';
  }

  function listHtml(){
    var code=viewRole(),list=artsFor(code).filter(function(a){return match(a.t+' '+a.s+' '+a.steps.join(' '),st.q);});
    if(!list.length)return '<div class="wh-empty">Ничего не нашлось. Посмотрите «Частые вопросы» или напишите в поддержку («О сервисе» → «Поддержка»).</div>';
    return GROUPS.map(function(g){
      var items=list.filter(function(a){return a.g===g[0];});if(!items.length)return '';
      return '<section class="lr-grp"><div class="lr-grp-h"><b>'+esc(g[1])+'</b><span>'+esc(g[2])+'</span></div><div class="lr-grid">'+items.map(card).join('')+'</div></section>';
    }).join('');
  }
  function faqHtml(){
    var code=viewRole(),list=faqFor(code).filter(function(f){return match(f[0]+' '+f[2].join(' '),st.q);});
    if(!list.length)return '<div class="wh-empty">Ничего не нашлось. Напишите вопрос в поддержку («О сервисе» → «Поддержка») — ответим и добавим сюда.</div>';
    return '<div class="kb-list lr-faq">'+list.map(function(f){
      var a=BYID[f[3]];
      return '<details class="kb-item"'+(st.q?' open':'')+'><summary>'+esc(f[0])+'</summary><ol>'+f[2].map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ol>'+
        (a?'<button class="btn btn-ghost btn-sm lr-faq-a" type="button" data-kp-click="kpLearnOpen(\''+a.id+'\')">Статья: '+esc(a.t)+'</button>':'')+'</details>';
    }).join('')+'</div>';
  }

  function render(){
    var root=document.getElementById('learnRoot');if(!root)return;
    if(st.art&&BYID[st.art]){root.innerHTML=artHtml(BYID[st.art]);wireVideo(BYID[st.art]);return;}
    var boss=isBoss();
    var h='<div class="lr-top"><input type="search" class="kb-search lr-search" id="lrSearch" placeholder="Поиск: предоплата, акт, мастер не видит выезд…" aria-label="Поиск по обучению" value="'+esc(st.q)+'" data-kp-input="kpLearnSearch(this.value)">'+
      '<div class="wh-tabs lr-tabs"><button class="wh-tab'+(st.tab==='arts'?' on':'')+'" type="button" data-kp-click="kpLearnTab(\'arts\')">Статьи</button>'+
      '<button class="wh-tab'+(st.tab==='faq'?' on':'')+'" type="button" data-kp-click="kpLearnTab(\'faq\')">Частые вопросы</button></div></div>'+
      (boss?'<div class="lr-roles"><span>Показать как видит:</span>'+ROLES.map(function(r){return '<button class="lr-role'+(viewRole()===r[0]?' on':'')+'" type="button" data-kp-click="kpLearnRole(\''+r[0]+'\')">'+esc(r[1])+'</button>';}).join('')+'</div>':'');
    h+='<div id="lrBody">'+bodyHtml()+'</div>';
    root.innerHTML=h;
  }
  function bodyHtml(){return st.tab==='faq'?faqHtml():(startHtml()+listHtml());}

  function artHtml(a){
    var m=st.marks[a.id]||{},g=GROUPS.filter(function(x){return x[0]===a.g;})[0]||['','',''];
    var page=(a.p||[]).filter(function(p){return typeof kpPageAllowed!=='function'||kpPageAllowed(p);})[0];
    var pageName=page?navName(page):'';
    var more=ARTS.filter(function(x){return x.g===a.g&&x.id!==a.id&&artsFor(viewRole()).indexOf(x)>-1;}).slice(0,3);
    return '<div class="lr-crumbs"><button class="lr-back" type="button" data-kp-click="kpLearnBack()">← Обучение</button><span>'+esc(g[1])+'</span></div>'+
      '<h2 class="lr-h">'+esc(a.t)+'</h2>'+
      '<div class="lr-art'+(a.v?'':' lr-art-text')+'">'+
        (a.v?'<div class="lr-player"><video id="lrVideo" class="lr-video" controls playsinline preload="metadata" src="learn/'+a.id+'.mp4?v='+LV+'"></video>'+
          '<div class="lr-note">Ролик снят на учебной компании, без настоящих клиентов.</div></div>':'')+
        '<div class="lr-steps"><ol id="lrSteps">'+stepsHtml(a)+'</ol>'+
          (page?'<button class="btn btn-primary btn-sm lr-go" type="button" data-kp-click="kpLearnGo(\''+page+'\')">Открыть «'+esc(pageName)+'»</button>':'')+
          '<div class="lr-vote"><span>Помогло?</span><button class="lr-v'+(m.helpful===true?' on':'')+'" type="button" data-kp-click="kpLearnVote(\'yes\')">Да</button>'+
          '<button class="lr-v'+(m.helpful===false?' on':'')+'" type="button" data-kp-click="kpLearnVote(\'no\')">Нет, непонятно</button></div>'+
          (m.helpful===false?'<div class="lr-vote-n">Спасибо — поправим статью. Можно задать вопрос в «О сервисе» → «Поддержка».</div>':'')+
        '</div></div>'+
      (more.length?'<div class="lr-more"><b>Ещё по теме</b><div class="lr-grid">'+more.map(card).join('')+'</div></div>':'');
  }
  // шаги: у ролика — его подписи со временем (нажали — перемотка), без ролика — текст статьи
  function stepsHtml(a){
    var ch=chapters[a.id];
    if(a.v&&ch&&ch.length)return ch.map(function(c,i){return '<li><button class="lr-step" type="button" data-kp-click="kpLearnSeek('+i+')"><span class="lr-t">'+fmtT(c.t)+'</span><span>'+esc(c.text)+'</span></button></li>';}).join('');
    return a.steps.map(function(x){return '<li>'+esc(x)+'</li>';}).join('');
  }
  function fmtT(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');}
  function wireVideo(a){
    if(!a.v)return;
    if(!chapters[a.id]){
      fetch('learn/'+a.id+'.json?v='+LV).then(function(r){return r.ok?r.json():null;}).then(function(j){
        if(!Array.isArray(j))return;chapters[a.id]=j;
        var ol=document.getElementById('lrSteps');if(ol&&st.art===a.id)ol.innerHTML=stepsHtml(a);
      }).catch(function(){});
    }
    var v=document.getElementById('lrVideo');if(!v)return;
    // сервер без перемотки (нет Accept-Ranges) — берём ролик целиком в память (≈1 МБ), тогда шаги перематывают
    v.addEventListener('loadedmetadata',function(){
      if(v.seekable.length||v.dataset.blob)return;v.dataset.blob='1';
      fetch(v.currentSrc).then(function(r){return r.ok?r.blob():null;}).then(function(bl){if(bl&&document.body.contains(v)){var t=v.currentTime;v.src=URL.createObjectURL(bl);v.currentTime=t;}}).catch(function(){});
    },{once:true});
    v.addEventListener('timeupdate',function(){
      var ch=chapters[a.id];if(!ch)return;var cur=0;for(var i=0;i<ch.length;i++)if(v.currentTime+0.2>=ch[i].t)cur=i;
      var ls=document.querySelectorAll('#lrSteps .lr-step');ls.forEach(function(b,i){b.classList.toggle('on',i===cur);});
    });
    v.addEventListener('ended',function(){mark(a.id,'seen');});
    v.addEventListener('play',function(){setTimeout(function(){if(!v.paused)mark(a.id,'seen');},8000);});
  }
  var LV='2';   // поднять после пересъёмки роликов, чтобы браузеры взяли новые

  function navName(p){var b=document.querySelector('.sidebar-nav-item[data-page="'+p+'"]');return b?String(b.textContent||'').replace(/\s+/g,' ').trim():p;}

  /* ── действия ── */
  function open(id){
    if(!BYID[id])return;
    closeHint();
    if(!document.getElementById('page-learn').classList.contains('active')&&typeof navTo==='function')navTo('learn');
    st.art=id;render();
    if(!BYID[id].v)mark(id,'seen');
    var p=document.getElementById('page-learn');if(p)p.scrollIntoView({block:'start'});window.scrollTo(0,0);
  }
  function back(){st.art='';render();}
  function tab(t){st.tab=t==='faq'?'faq':'arts';render();}
  function role(r){st.role=r;render();}
  function search(v){
    st.q=String(v||'');var b=document.getElementById('lrBody');if(b)b.innerHTML=bodyHtml();
    clearTimeout(st.missT);
    var q=st.q.trim();
    if(q.length>=3&&b&&b.querySelector('.wh-empty')){st.missT=setTimeout(function(){if(st.q.trim()===q&&q!==st.lastMiss){st.lastMiss=q;api('kp_learn_miss_add',{p_q:q});}},2500);}
  }
  function seek(i){
    var v=document.getElementById('lrVideo'),ch=chapters[st.art];if(!v||!ch||!ch[i])return;
    v.currentTime=ch[i].t;var p=v.play();if(p&&p.catch)p.catch(function(){});
  }
  function vote(w){if(!st.art)return;mark(st.art,w==='yes'?'yes':'no');render();}
  function go(p){if(typeof navTo==='function')navTo(p);}

  /* ── «?» в шапке раздела и «Впервые здесь?» — только новичкам ── */
  function who(){return (window.currentEmployeeData&&currentEmployeeData.id)||('k'+(window.currentKeyId||''));}
  function pageArts(p){var code=myCode();return ARTS.filter(function(a){return (a.p||[]).indexOf(p)>-1&&(code==='d'||a.r.indexOf(code)>-1);});}
  function hintBtns(){
    document.querySelectorAll('.lr-q').forEach(function(b){b.remove();});
    if(!st.newbie)return;
    document.querySelectorAll('.page').forEach(function(pg){
      var p=pg.id.replace('page-','');if(p==='learn'||!pageArts(p).length)return;
      var hd=pg.querySelector('.page-header');if(!hd)return;
      var b=document.createElement('button');b.type='button';b.className='lr-q';b.textContent='?';
      b.setAttribute('aria-label','Как работать в этом разделе');b.title='Как работать в этом разделе';
      b.setAttribute('data-kp-click',"kpLearnHint('"+p+"')");
      hd.appendChild(b);
    });
  }
  function closeHint(){var o=document.getElementById('lrHint');if(o)o.remove();}
  function hint(p){
    closeHint();var list=pageArts(p);if(!list.length)return;
    var o=document.createElement('div');o.id='lrHint';o.className='wh-op-overlay lr-hint-ov';
    o.innerHTML='<div class="wh-op-box lr-hint" role="dialog" aria-modal="true" aria-labelledby="lrHintT"><div class="lr-hint-h"><b id="lrHintT">Как работать в разделе «'+esc(navName(p))+'»</b>'+
      '<button class="fin-x" type="button" data-kp-click="kpLearnHintClose()" aria-label="Закрыть">×</button></div><div class="lr-hint-l">'+
      list.slice(0,4).map(function(a){return '<button class="lr-hint-i" type="button" data-kp-click="kpLearnOpen(\''+a.id+'\')"><span>'+esc(a.t)+'</span>'+(a.v?'<span class="lr-vid">'+ICO_PLAY+'ролик</span>':'')+'</button>';}).join('')+
      '</div><button class="btn btn-ghost btn-sm lr-hint-all" type="button" data-kp-click="kpLearnGo(\'learn\')">Все статьи и частые вопросы</button></div>';
    o.addEventListener('click',function(e){if(e.target===o)closeHint();});
    document.body.appendChild(o);
  }
  function stripKey(p){return 'kpLearnStrip_'+who()+'_'+p;}
  function strip(){
    var old=document.getElementById('lrStrip');if(old)old.remove();
    if(!st.newbie)return;
    var pg=document.querySelector('.page.active');if(!pg)return;
    var p=pg.id.replace('page-',''),a=pageArts(p).filter(function(x){return x.v;})[0];
    if(!a||p==='learn')return;
    var seen=true;try{seen=localStorage.getItem(stripKey(p))==='1';}catch(e){}
    if(seen||(st.marks[a.id]&&st.marks[a.id].seen))return;
    pg.insertAdjacentHTML('beforeend','<div class="lr-strip" id="lrStrip"><span>Впервые здесь? Посмотрите короткий ролик: <b>'+esc(a.t.charAt(0).toLowerCase()+a.t.slice(1))+'</b>.</span>'+
      '<button class="btn btn-primary btn-sm" type="button" data-kp-click="kpLearnStripGo(\''+p+'\',\''+a.id+'\')">Смотреть</button>'+
      '<button class="fin-x" type="button" data-kp-click="kpLearnStripX(\''+p+'\')" aria-label="Больше не показывать" title="Больше не показывать">×</button></div>');
  }
  function stripX(p){try{localStorage.setItem(stripKey(p),'1');}catch(e){}var s=document.getElementById('lrStrip');if(s)s.remove();}
  function stripGo(p,id){stripX(p);open(id);}

  /* ── кабинет владельца сервиса: что смотрят, где «непонятно», что ищут и не находят ── */
  async function adminCard(){
    var anchor=document.getElementById('adminBillCard');if(!anchor||!(window.currentKeyData&&currentKeyData.is_admin))return;
    var c=document.getElementById('adminLearnCard');
    if(!c){c=document.createElement('div');c.className='card';c.id='adminLearnCard';anchor.parentNode.insertBefore(c,anchor.nextSibling);}
    c.innerHTML='<div class="card-title">Обучение: что смотрят и что непонятно</div><div class="wh-empty">Загрузка…</div>';
    var d=await api('kp_admin_learn_stats');
    if(!d||d.ok===false){c.querySelector('.wh-empty').textContent='Не удалось загрузить';return;}
    var arts=(d.articles||[]),miss=(d.misses||[]);
    c.innerHTML='<div class="card-title">Обучение: что смотрят и что непонятно</div>'+
      '<table class="admin-table lr-stat"><thead><tr><th>Статья</th><th>Смотрели</th><th>Помогло</th><th>Непонятно</th></tr></thead><tbody>'+
      (arts.length?arts.map(function(x){var a=BYID[x.a];return '<tr><td>'+esc(a?a.t:x.a)+'</td><td>'+(+x.seen||0)+'</td><td>'+(+x.yes||0)+'</td><td>'+(+x.no||0)+'</td></tr>';}).join(''):'<tr><td colspan="4">Пока никто не смотрел</td></tr>')+
      '</tbody></table><div class="lr-stat-h">Ищут и не находят (90 дней)</div>'+
      (miss.length?'<table class="admin-table lr-stat"><thead><tr><th>Запрос</th><th>Сколько раз</th></tr></thead><tbody>'+miss.map(function(m){return '<tr><td>'+esc(m.q)+'</td><td>'+(+m.n||0)+'</td></tr>';}).join('')+'</tbody></table>':'<div class="wh-empty">Пока пусто</div>');
  }

  /* ── запуск ── */
  function after(name){
    setTimeout(function(){
      if(name==='learn'){if(!st.loaded)load().then(render);else render();}
      if(name==='admin')adminCard();
      strip();
    },60);
  }
  setTimeout(function wait(){
    if(!(window.currentKeyId&&document.body.dataset.crmRole)){setTimeout(wait,1500);return;}
    load().then(function(){
      hintBtns();strip();
      var pg=document.querySelector('.page.active');if(pg&&pg.id==='page-learn')render();
      if(isBoss())api('kp_get_employees').then(function(d){if(d&&d.ok!==false){empCount=(d.employees||[]).length;var p=document.querySelector('#page-learn.active');if(p&&!st.art)render();}});
    });
    var sp=window.showPage;
    if(typeof sp==='function'&&!sp.__kpLearn){
      window.showPage=function(name){var r=sp.apply(this,arguments);closeHint();after(name);return r;};
      Object.keys(sp).forEach(function(k){window.showPage[k]=sp[k];});window.showPage.__kpLearn=true;
    }
    var pg=document.querySelector('.page.active');if(pg)after(pg.id.replace('page-',''));
  },2500);

  Object.assign(window,{kpLearnOpen:open,kpLearnBack:back,kpLearnTab:tab,kpLearnRole:role,kpLearnSearch:search,kpLearnSeek:seek,kpLearnVote:vote,kpLearnGo:go,
    kpLearnHint:hint,kpLearnHintClose:closeHint,kpLearnStripX:stripX,kpLearnStripGo:stripGo,kpLearnRender:render,
    kpLearn:{arts:ARTS,faq:FAQ,byId:BYID}});
})();
