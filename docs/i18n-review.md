# Tajik strings written for review

These tg strings were added in APP-12 (i18n key sync, audit A17) by the developer, not by a native speaker. Please have a Tajik speaker check them. Russian text is given next to each for context. English text for keys that were only missing in `en` is the key itself and is not listed.

Check key parity with `node scripts/check-i18n.mjs`.

## customer (`apps/customer/translations/tg.js`)

| Key | ru | tg |
|---|---|---|
| `darkTheme` | Тёмная тема | Мавзӯи торик |
| `networkError` | Нет связи. Проверьте интернет и попробуйте ещё раз | Алоқа нест. Интернетро санҷед ва аз нав кӯшиш кунед |
| `dsErrServer` | Не получилось. Попробуйте ещё раз чуть позже | Нашуд. Каме дертар аз нав кӯшиш кунед |
| `dsTryAgain` | Повторить | Аз нав кӯшиш кардан |
| `dsCrashTitle` | Экран не открылся | Саҳифа кушода нашуд |
| `dsCrashText` | Корзина и заказы не пропали. Нажмите «Повторить». | Сабад ва фармоишҳо гум нашудаанд. «Аз нав кӯшиш кардан»-ро пахш кунед. |
| `permanentDeleteMessage` | Аккаунт, адреса и избранное удалятся навсегда. Заказы, которые курьер ещё не забрал, отменятся. | Ҳисоб, суроғаҳо ва интихобшудаҳо барои ҳамеша нест мешаванд. Фармоишҳое, ки хаткашон ҳанӯз нагирифтааст, бекор мешаванд. |
| `accountDeactivated` | Аккаунт удалён | Ҳисоб нест карда шуд |
| `hoursUnavailable` | Часы недоступны | Соатҳо дастнорасанд |
| `dsCancelReason` | Причина: {{reason}} | Сабаб: {{reason}} |
| `scheduleNotAvailable` | Расписание недоступно | Ҷадвал дастнорас аст |
| `securityAndSettings` | Безопасность и настройки | Амният ва танзимот |
| `managePasswordLanguagePreferences` | Управляйте паролем, языком и настройками конфиденциальности | Рамз, забон ва танзимоти махфиятро идора кунед |
| `edit_name_subtitle` | Обновите имя, отображаемое в вашем аккаунте. | Номи дар ҳисоби шумо нишондодашавандаро нав кунед. |
| `changePasswordDescription` | Выберите надёжный пароль, чтобы защитить аккаунт. | Барои ҳифзи ҳисоб рамзи боэътимод интихоб кунед. |
| `oauthLoginDetected` | Обнаружен вход через {{provider}} | Воридшавӣ тавассути {{provider}} ошкор шуд |
| `oauthPasswordChangeMessage` | Пароль управляется через {{provider}}. Измените его в аккаунте {{provider}}. | Рамз тавассути {{provider}} идора мешавад. Онро дар ҳисоби {{provider}} тағйир диҳед. |
| `verification_code_msg` | Мы отправим код подтверждения на этот номер. | Мо рамзи тасдиқро ба ин рақам мефиристем. |
| `multiVendor` | Несколько продавцов | Якчанд фурӯшанда |
| `singleVendor` | Один продавец | Як фурӯшанда |
| `applePay` | Apple Pay | Apple Pay |
| `googlePay` | Google Pay | Google Pay |
| `payUsingApplePay` | Оплата через Apple Pay | Пардохт тавассути Apple Pay |
| `payUsingGooglePay` | Оплата через Google Pay | Пардохт тавассути Google Pay |
| `payUsingPaypal` | Оплата через PayPal | Пардохт тавассути PayPal |
| `cart` | Корзина | Сабад |
| `reorderNothing` | Из этого заказа сейчас ничего нет | Аз ин фармоиш ҳоло ҳеҷ чиз нест |
| `reorderStoreGone` | Это кафе или магазин сейчас недоступны | Ин қаҳвахона ё мағоза ҳоло дастрас нест |
| `yourItems` | Ваши товары | Маҳсулоти шумо |
| `yourCartIsEmpty` | Корзина пуста | Сабад холӣ аст |
| `emptyCartDescription` | Добавьте что-нибудь по душе, чтобы начать. | Барои оғоз чизеро, ки ба шумо маъқул аст, илова кунед. |
| `goToCheckout` | Перейти к оформлению | Гузариш ба расмикунӣ |
| `itemAddedToCart` | Товар добавлен в корзину | Маҳсулот ба сабад илова шуд |
| `out_of_stock_label` | Нет в наличии | Дар анбор нест |
| `viewVouchers` | Посмотреть промокоды | Дидани промокодҳо |
| `enterVoucher` | Введите промокод | Промокодро ворид кунед |
| `smallOrderFeeTitle` | Сбор за малый заказ | Ҳаққи фармоиши хурд |
| `deliveryDiscount` | Скидка на доставку | Тахфиф барои расонидан |
| `confirmNewPassword` | Подтвердите новый пароль | Рамзи навро тасдиқ кунед |
| `enterCurrentPassword` | Введите текущий пароль | Рамзи ҷорӣро ворид кунед |
| `enterNewPassword` | Введите новый пароль | Рамзи нав ворид кунед |
| `enterConfirmNewPassword` | Подтвердите новый пароль | Рамзи навро тасдиқ кунед |
| `incorrectPassword` | Текущий пароль неверный. | Рамзи ҷорӣ нодуруст аст. |
| `passwordMismatch` | Пароли не совпадают. | Рамзҳо мувофиқат намекунанд. |
| `passwordTooShort` | Пароль должен содержать не менее 6 символов. | Рамз бояд на камтар аз 6 аломат дошта бошад. |
| `success` | Успешно | Бомуваффақият |
| `ok` | ОК | Хуб |
| `errorOccurred` | Что-то пошло не так. Попробуйте ещё раз. | Чизе нодуруст шуд. Дубора кӯшиш кунед. |
| `defaultLanguage` | Язык по умолчанию | Забони пешфарз |
| `locationError` | Не удалось определить ваше местоположение. | Ҷойгиршавии шумо муайян карда нашуд. |
| `unableToGetLocation` | Не удалось получить ваше местоположение. | Ҷойгиршавии шуморо гирифтан имконнопазир аст. |
| `offlineTitle` | Вы не в сети | Шумо онлайн нестед |
| `offlineBadge` | Не в сети | Офлайн |
| `startShopping` | Начать покупки | Харидро оғоз кунед |
| `found` | найдено | ёфт шуд |
| `billed` | выставлен счёт | ҳисоб пешниҳод шуд |
| `thanksForUsing` | Спасибо, что пользуетесь приложением. | Ташаккур барои истифодаи барнома. |
| `isRTL` | false | false |
| `orderComment` | Комментарий к заказу | Шарҳ ба фармоиш |
| `addressRequired` | Укажите адрес | Суроғаро ворид кунед |
| `addressPlaceholder` | Улица, дом, квартира | Кӯча, хона, манзил |
| `landmarkTitle` | Ориентир / как найти | Нишона / чӣ тавр ёфтан |
| `landmarkPlaceholder` | Рядом с чем, этаж, цвет ворот, как пройти | Назди чӣ, ошёна, ранги дарвоза, чӣ тавр даромадан |
| `restaurantClosed` (ru changed, tg kept: still says "restaurant", needs a generic "merchant") | Заведение сейчас закрыто | Тарабхона муваққатан баста аст |
| `dsOrderForOther` | Заказ для другого человека | Фармоиш барои шахси дигар |
| `dsRecipient` | Получатель | Гиранда |
| `dsRecipientName` | Имя получателя | Номи гиранда |
| `dsRecipientPhone` | Телефон получателя | Телефони гиранда |
| `dsRecipientHint` | Курьер позвонит получателю. Оплата наличными при получении. | Курйер ба гиранда занг мезанад. Пардохт бо пули нақд ҳангоми гирифтан. |
| `dsRecipientNameRequired` | Укажите имя получателя | Номи гирандаро ворид кунед |
| `dsRecipientPhoneInvalid` | Укажите корректный номер телефона (7–15 цифр) | Рақами дурусти телефонро ворид кунед (7–15 рақам) |
| `dsUseLastRecipient` | Подставить прошлого получателя | Гиранди охиринро истифода баред |
| `dsRResend` | Отправить ещё раз | Боз фиристодан |
| `dsOtpTitle` | Введите код из SMS | Рамзи SMS-ро ворид кунед |
| `dsOtpSentTo` | Код из SMS отправляем на номер {{phone}} | Рамзи SMS-ро ба рақами {{phone}} мефиристем |
| `dsOtpChangeNumber` | Изменить номер | Иваз кардани рақам |
| `dsOtpResent` | Отправили код ещё раз | Рамзро боз фиристодем |
| `dsOtpNoCode` | Не приходит код? | Рамз намеояд? |
| `dsOtpCallUs` | Позвонить нам | Ба мо занг занед |
| `dsOtpWrong` | Код неверный. Проверьте SMS и введите ещё раз | Рамз нодуруст аст. SMS-ро санҷед ва боз ворид кунед |
| `dsOtpExpired` | Этот код уже не действует. Нажмите «Отправить ещё раз» | Мӯҳлати ин рамз гузашт. «Боз фиристодан»-ро пахш кунед |
| `dsOtpTooManyAttempts` | Слишком много неверных попыток. Нажмите «Отправить ещё раз» и введите новый код | Рамз аз ҳад зиёд нодуруст ворид шуд. «Боз фиристодан»-ро пахш карда, рамзи навро ворид кунед |
| `dsOtpTooManySends` | Вы запросили слишком много кодов. Подождите несколько минут | Шумо рамзҳои аз ҳад зиёд дархост кардед. Чанд дақиқа интизор шавед |
| `dsOtpRateLimited` | Слишком много попыток. Повторите через 15 минут | Кӯшишҳо аз ҳад зиёд шуданд. Баъди 15 дақиқа такрор кунед |
| `dsOtpOfflineVerify` | Нет интернета. Код не проверен | Интернет нест. Рамз санҷида нашуд |
| `dsOtpOfflineSend` | Нет интернета. Код не отправлен | Интернет нест. Рамз фиристода нашуд |
| `dsOtpServer` | Сервер не отвечает. Попробуйте ещё раз чуть позже | Сервер ҷавоб намедиҳад. Каме дертар боз кӯшиш кунед |
| `dsPickupReadyNotice` | Заказ готов, можно забирать | Фармоиш омода аст, гирифтан мумкин аст |
| `dsCourierArrived` | Курьер на месте | Курйер расид |
| `dsCourierNoAnswer` | Курьер не может до вас дозвониться | Курйер ба шумо занг зада наметавонад |
| `dsTomorrow` | Завтра | Пагоҳ |
| `dsByTime` | к {{time}} | то соати {{time}} |
| `dsTomorrowByTime` | завтра к {{time}} | пагоҳ то соати {{time}} |
| `dsDateByTime` | {{date}} к {{time}} | {{date}} то соати {{time}} |
| `dsAsap` | Как можно скорее | Ҳарчи зудтар |
| `dsScheduleFor` | Ко времени | Ба вақти муайян |
| `dsScheduleHint` | Выберите день и время доставки | Рӯз ва вақти расонидани фармоишро интихоб кунед |
| `dsScheduleNone` | Нет свободного времени: заведение не работает в ближайшие 7 дней | Вақти холӣ нест: муассиса дар 7 рӯзи наздик кор намекунад |
| `dsDeliverWhen` | Доставим {{when}} | Мерасонем {{when}} |
| `dsFreeDeliveryFrom` | Бесплатная доставка от {{amount}} | Расонидани ройгон аз {{amount}} |
| `dsFreeDeliveryAdd` | Добавьте ещё {{amount}} — и доставка бесплатна | Боз {{amount}} илова кунед — расонидан ройгон мешавад |
| `dsFree` | бесплатно | ройгон |
| `dsRunDelivery` | Доставка в {{area}} — рейсами | Расонидан ба {{area}} — бо рейсҳо |
| `dsRunPick` | Выберите рейс | Рейсро интихоб кунед |
| `dsRunNone` | Ближайших рейсов нет, оформить заказ сейчас нельзя | Рейси наздик нест, ҳозир фармоиш додан мумкин нест |
| `dsNoDelivery` | Сюда не доставляем | Ба ин суроға намерасонем |
| `dsDeliveryArea` | Район доставки: {{area}} | Минтақаи расонидан: {{area}} |
| `dsTrkScheduled` | Заведение приготовит заказ к назначенному времени | Муассиса фармоишро то вақти таъиншуда тайёр мекунад |
| `errandShopping` | Купи и привези | Харед ва биёр |
| `errandShoppingSub` | Продукты, аптека, базар | Хӯрока, дорухона, бозор |
| `errandParcel` | Посылка по городу | Бойгонӣ дар шаҳр |
| `errandParcelSub` | Передать вещь из точки А в точку Б | Чизро аз нуқтаи А ба нуқтаи Б мерасонем |
| `errandParcelOrder` | Посылка | Бойгонӣ |
| `errandWhatToBuy` | Что купить | Чӣ харидан лозим |
| `errandBuyHint` | Список: хлеб, молоко 1 л, 2 кг картошки… | Рӯйхат: нон, 1 л шир, 2 кг картошка… |
| `errandWhere` | Где купить (необязательно) | Аз куҷо харидан (ихтиёрӣ) |
| `errandWhereHint` | Магазин, базар, аптека | Мағоза, бозор, дорухона |
| `errandBudget` | Примерная сумма покупки (необязательно) | Маблағи тахминии харид (ихтиёрӣ) |
| `errandBudgetLimit` | Не больше {{max}} | На зиёда аз {{max}} |
| `errandBudgetTooBig` | Укажите сумму не больше {{max}} | Маблағро на зиёда аз {{max}} нишон диҳед |
| `errandDetailsRequired` | Опишите, что нужно (не меньше 3 символов) | Нависед, ки чӣ лозим аст (на кам аз 3 аломат) |
| `errandTo` | Куда доставить | Ба куҷо расонидан |
| `errandCommentHint` | Комментарий для курьера | Шарҳ барои курйер |
| `errandFee` | Доставка {{fee}} | Расонидан {{fee}} |
| `errandSend` | Отправить заявку | Фиристодани дархост |
| `errandCashNote` | Курьер купит за свои деньги. Вы платите наличными при получении: покупки по чеку + доставка. | Курйер аз пули худаш мехарад. Шумо ҳангоми гирифтан нақд пардохт мекунед: харид аз рӯи чек + расонидан. |
| `errandCashParcel` | Оплата доставки наличными курьеру. | Пардохти расонидан бо пули нақд ба курйер. |
| `errandForbidden` | Лекарства по рецепту, алкоголь и табак не возим. | Доруҳои бо дастур, машрубот ва тамокуро намебарем. |
| `errandWhatToSend` | Что передать | Чиро фиристодан |
| `errandSendHint` | Например: документы, небольшая коробка | Масалан: ҳуҷҷатҳо, қуттии хурд |
| `errandFrom` | Откуда забрать | Аз куҷо гирифтан |
| `errandFromAddress` | Адрес (улица, дом, ориентир) | Нишонӣ (кӯча, хона, нуқтаи ишора) |
| `errandPointPick` | Указать точку на карте | Нуқтаро дар харита нишон диҳед |
| `errandPointSet` | Точка на карте выбрана | Нуқта дар харита интихоб шуд |
| `errandPickTitle` | Точка на карте | Нуқта дар харита |
| `errandPickHint` | Передвиньте карту, чтобы метка встала на нужное место | Харитаро ҳаракат диҳед, то аломат ба ҷои лозимӣ равад |
| `errandPickConfirm` | Выбрать эту точку | Ин нуқтаро интихоб кардан |
| `errandPickupRequired` | Укажите, откуда забрать: адрес и точку на карте | Нишон диҳед, аз куҷо гирифтан: нишонӣ ва нуқта дар харита |
| `errandSamePlace` | Откуда и куда — одно и то же место. Выберите адрес получателя | Аз куҷо ва ба куҷо — як ҷой аст. Нишонии гирандаро интихоб кунед |
| `errandPayer` | Кто платит за доставку | Кӣ барои расонидан пардохт мекунад |
| `errandPayerSender` | Я (отправитель) | Ман (фиристанда) |
| `errandPayerRecipient` | Получатель | Гиранда |
| `errandRecipientPays` | Доставку оплачивает получатель | Расониданро гиранда пардохт мекунад |
| `errandPickup` | Забрать: {{address}} | Гирифтан: {{address}} |
| `errandSumPending` | Покупки по чеку + доставка {{fee}} | Харид аз рӯи чек + расонидан {{fee}} |
| `errandApprox` | примерно {{budget}} | тахминан {{budget}} |
| `errandSumDone` | Покупки {{purchase}} + доставка {{fee}} = к оплате {{total}} | Харид {{purchase}} + расонидан {{fee}} = барои пардохт {{total}} |
| `errandStPending` | Заявка отправлена | Дархост фиристода шуд |
| `errandStAccepted` | Заявка принята, ищем курьера | Дархост қабул шуд, курйер меҷӯем |
| `errandStAssignedShopping` | Курьер едет за покупками | Курйер барои харид рафт |
| `errandStAssignedParcel` | Курьер едет за посылкой | Курйер барои бойгонӣ рафт |
| `errandStPickedShopping` | Курьер везёт к вам | Курйер ба наздатон меорад |
| `errandStPickedParcel` | Курьер везёт посылку | Курйер бойгониро мебарад |
| `errandStepCourier` | Курьер выполняет заявку | Курйер дархостро иҷро мекунад |

## customer support (`apps/customer/translations/support.js`, new `tg` block; was falling back to ru)

| Key | tg |
|---|---|
| `tickets_fetch_error_message` | Ҳангоми боркунии муроҷиатҳои шумо хато рух дод. Баъдтар дубора кӯшиш кунед. |
| `your_customer_support_tickets_label` | Муроҷиатҳои шумо ба дастгирӣ 🎟️ |
| `in_progress_status_label` | Дар иҷро |
| `created_label` | Сохта шуд |
| `no_tickets_found_label` | Муроҷиат ёфт нашуд |
| `no_support_tickets_yet_message` | Шумо ҳанӯз ягон муроҷиат ба дастгирӣ накардаед. |
| `support_ticket_created_successfully` | Муроҷиати шумо бомуваффақият сохта шуд |
| `failed_to_create_support_ticket` | Муроҷиатро сохтан муяссар нашуд |
| `select_reason_for_inquiry` | Сабаби муроҷиатро интихоб кунед |
| `provide_order_idprovide_order_id` | Рақами фармоишро ворид кунед |
| `provide_title_for_inquiry` | Сарлавҳаи муроҷиатро ворид кунед |
| `provide_description_of_issue` | Тавсифи мушкилиро ворид кунед |
| `order_related_label` | Марбут ба фармоиш |
| `others_label` | Дигар |
| `still_need_help_label` | Ҳанӯз кӯмак лозим аст? |
| `support_team_available_message` | Дастаи дастгирии мо барои посух ба ҳама саволу мушкилоти шумо омода аст. |
| `chat_with_person_button` | Гуфтугӯ бо оператор |
| `support_modal_title` | Дастгирӣ |
| `hi_label` | Салом |
| `email_label` | Почтаи электронӣ |
| `whats_your_issue_about_label` | Муроҷиати шумо дар бораи чист? |
| `order_id_label` | Рақами фармоиш |
| `enter_order_id_placeholder` | Рақами фармоишро ворид кунед |
| `title_label` | Сарлавҳа |
| `enter_title_for_inquiry_placeholder` | Сарлавҳаи муроҷиатро ворид кунед |
| `tell_us_more_about_issue_label` | Дар бораи мушкил муфассалтар нависед |
| `describe_issue_in_detail_placeholder` | Мушкилиро муфассал тавсиф кунед... |
| `send_button` | Фиристодан |
| `failed_to_load_messages` | Паёмҳо бор нашуданд |
| `failed_to_send_message` | Паёмро фиристодан муяссар нашуд |
| `support_chat_title` | Чати дастгирӣ |
| `order_issue_title` | Мушкили фармоиш |
| `ticket_description_label` | Тавсифи муроҷиат |
| `no_messages_yet` | Ҳанӯз паём нест |
| `ticket_closed_cannot_send` | Ин муроҷиат баста шудааст. Паёми нав фиристода наметавонед. |
| `type_your_message_here_placeholder` | Паёми худро дар ин ҷо нависед... |

## courier (`apps/courier/languages/tg.js`)

| Key | ru | tg |
|---|---|---|
| `Rider app logo` | Логотип приложения курьера | Логотипи барномаи курьер |
| `View order details` | Посмотреть детали заказа | Дидани тафсилоти фармоиш |
| `Landmark` | Ориентир | Нишона |
| `Order comment` | Комментарий к заказу | Шарҳ ба фармоиш |
| `Phone setup` | Настройка телефона | Танзими телефон |
| `Phone setup intro` | Чтобы заказы и ваша геолокация работали при выключенном экране, один раз настройте телефон. | Барои он ки фармоишҳо ва мавқеи шумо ҳангоми хомӯш будани экран кор кунанд, телефонро як бор танзим кунед. |
| `Phone setup battery title` | Отключите ограничение батареи | Маҳдудияти батареяро хомӯш кунед |
| `Phone setup battery xiaomi` | Настройки > Приложения > Dastras > Экономия заряда > Нет ограничений. | Танзимот > Барномаҳо > Dastras > Сарфаи заряд > Бе маҳдудият. |
| `Phone setup battery tecno` | Настройки > Батарея > Управление батареей приложений > Dastras > Без ограничений (или «Разрешить фоновую работу»). | Танзимот > Батарея > Идораи батареяи барномаҳо > Dastras > Бе маҳдудият (ё «Кори паси саҳна иҷозат аст»). |
| `Phone setup battery samsung` | Настройки > Приложения > Dastras > Батарея > Без ограничений. Также уберите приложение из списка «Спящие приложения». | Танзимот > Барномаҳо > Dastras > Батарея > Бе маҳдудият. Ҳамчунин барномаро аз рӯйхати «Барномаҳои хобида» бароред. |
| `Phone setup battery huawei` | Настройки > Батарея > Запуск приложений > Dastras > Управлять вручную и включите все три переключателя. | Танзимот > Батарея > Оғози барномаҳо > Dastras > Идораи дастӣ ва ҳар се тугмаро фаъол кунед. |
| `Phone setup battery other` | Настройки > Приложения > Dastras > Батарея > Без ограничений. | Танзимот > Барномаҳо > Dastras > Батарея > Бе маҳдудият. |
| `Phone setup autostart title` | Разрешите автозапуск | Оғози худкорро иҷозат диҳед |
| `Phone setup autostart xiaomi` | Настройки > Приложения > Разрешения > Автозапуск > включите Dastras. | Танзимот > Барномаҳо > Иҷозатҳо > Оғози худкор > Dastras-ро фаъол кунед. |
| `Phone setup autostart tecno` | Настройки > Приложения > Автозапуск (или Phone Master > Автозапуск) > включите Dastras. | Танзимот > Барномаҳо > Оғози худкор (ё Phone Master > Оғози худкор) > Dastras-ро фаъол кунед. |
| `Phone setup autostart samsung` | У Samsung нет отдельного автозапуска: разрешите фоновую работу в настройках батареи. | Дар Samsung оғози худкори алоҳида нест: кори паси саҳнаро дар танзимоти батарея иҷозат диҳед. |
| `Phone setup autostart huawei` | Настройки > Приложения > Запуск приложений > Dastras > Управлять вручную > включите «Автозапуск». | Танзимот > Барномаҳо > Оғози барномаҳо > Dastras > Идораи дастӣ > «Оғози худкор»-ро фаъол кунед. |
| `Phone setup autostart other` | Если в настройках телефона есть пункт «Автозапуск», включите его для Dastras. | Агар дар танзимоти телефон «Оғози худкор» бошад, онро барои Dastras фаъол кунед. |
| `Phone setup recents title` | Закрепите приложение в недавних | Барномаро дар рӯйхати охирин қулф кунед |
| `Phone setup recents text` | Откройте список недавних приложений, нажмите на значок Dastras или меню и выберите «Заблокировать» (замок). Не смахивайте приложение во время доставки. | Рӯйхати барномаҳои охиринро кушоед, ба нишони Dastras ё меню пахш кунед ва «Қулф кардан»-ро интихоб кунед. Ҳангоми расонидан барномаро набандед. |
| `Phone setup location title` | Геолокация: «Разрешить всегда» | Мавқеъ: «Ҳамеша иҷозат диҳед» |
| `Phone setup location text` | Откройте настройки приложения > Геолокация и выберите «Разрешить всегда». | Танзимоти барномаро кушоед > Мавқеъ ва «Ҳамеша иҷозат диҳед»-ро интихоб кунед. |
| `Battery settings` | Настройки батареи | Танзимоти батарея |
| `App settings` | Настройки приложения | Танзимоти барнома |
| `Order returned to the office` | Заказ возвращён в офис | Фармоиш ба дафтар баргардонида шуд |
| `Order is ready, you can pick it up` | Заказ готов, можно забирать | Фармоиш тайёр аст, метавонед гиред |
| `Ready` | Готов | Тайёр |
| `I am here` | Я на месте | Ман дар ҷой ҳастам |
| `You have been here since` | Вы на месте с | Шумо аз ин вақт дар ҷой ҳастед |
| `Customer is not answering` | Клиент не отвечает | Муштарӣ ҷавоб намедиҳад |
| `Customer is not answering?` | Клиент не отвечает? | Муштарӣ ҷавоб намедиҳад? |
| `The customer will get an SMS and the office will be notified.` | Клиенту уйдёт SMS, офис получит сигнал. | Ба муштарӣ SMS меравад, дафтар огоҳ карда мешавад. |
| `The office is notified. Wait and call the office if the customer does not come out.` | Офис уведомлён. Подождите и позвоните в офис, если клиент не вышел. | Дафтар огоҳ карда шуд. Интизор шавед ва агар муштарӣ набарояд, ба дафтар занг занед. |
| `Give up the order` | Отказаться от заказа | Аз фармоиш даст кашидан |
| `Why are you giving up the order?` | Почему вы отказываетесь от заказа? | Чаро аз фармоиш даст мекашед? |
| `Describe the reason` | Опишите причину | Сабабро нависед |
| `Vehicle broke down` | Сломался транспорт | Нақлиёт вайрон шуд |
| `Too far` | Слишком далеко | Хеле дур аст |
| `Cannot make it in time` | Не успеваю | Намерасам |
| `Other` | Другое | Дигар |
| `Recipient` | Получатель | Гиранда |
| `Ordered by` | Заказал | Фармоишгар |
| `Phone order` | Заказ по звонку | Фармоиш тавассути занг |
| `The customer may not have the app, call them` | У клиента может не быть приложения — звоните | Мизоҷ шояд барнома надошта бошад, занг занед |
| `Call recipient` | Позвонить получателю | Ба гиранда занг задан |
| `The recipient pays` | Оплату принимает получатель | Пардохтро гиранда мекунад |
| `By phone` | По звонку | Тавассути занг |
| `For someone else` | Для другого человека | Барои каси дигар |
| `by {{time}}` | к {{time}} | то {{time}} |
| `tomorrow by {{time}}` | завтра к {{time}} | фардо то {{time}} |
| `{{date}} by {{time}}` | {{date}} к {{time}} | {{date}} то {{time}} |
| `Deliver {{when}}` | Доставить {{when}} | Расонидан {{when}} |
| `Rate the customer` | Оценить клиента | Ба муштарӣ баҳо додан |
| `Rate the restaurant` | Оценить заведение | Ба муассиса баҳо додан |
| `Rate the courier` | Оценить курьера | Ба курер баҳо додан |
| `Comment (optional)` | Комментарий (необязательно) | Эзоҳ (ихтиёрӣ) |
| `Send rating` | Отправить оценку | Баҳоро фиристодан |
| `Complain` | Пожаловаться | Шикоят кардан |
| `Who is the complaint about?` | На кого жалоба? | Шикоят аз кист? |
| `What happened?` | Что случилось? | Чӣ рӯй дод? |
| `Describe the problem (at least {{n}} characters)` | Опишите проблему (не менее {{n}} символов) | Мушкилотро шарҳ диҳед (на кам аз {{n}} аломат) |
| `Send complaint` | Отправить жалобу | Шикоятро фиристодан |
| `Complaint sent, the office will review it` | Жалоба отправлена, офис рассмотрит | Шикоят фиристода шуд, дафтар баррасӣ мекунад |
| `Customer` | Клиент | Муштарӣ |
| `Service` | Сервис | Хизмат |
| `Rude behavior` | Грубость | Муносибати дағалона |
| `Delay` | Задержка | Дер кардан |
| `Problem with the items` | Проблема с товарами | Мушкил бо маҳсулот |
| `Money issue` | Вопрос с деньгами | Масъалаи пул |
| `No show` | Не пришёл | Наомад |
| `Unsafe` | Небезопасно | Хатарнок |
| `Open` | Открыта | Кушода |
| `In progress` | В работе | Дар кор |
| `Closed` | Закрыта | Баста |
| `Customer rating` | Рейтинг клиента | Рейтинги муштарӣ |
| `My rating` | Мой рейтинг | Рейтинги ман |
| `{{n}} ratings` | Оценок: {{n}} | Шумораи баҳоҳо: {{n}} |
| `No ratings yet` | Оценок пока нет | Ҳоло баҳо нест |
| `My complaints` | Мои жалобы | Шикоятҳои ман |
| `No complaints` | Жалоб нет | Шикоят нест |
| `Office decision` | Решение офиса | Қарори дафтар |

## store (`apps/store/languages/tg.js`)

| Key | ru | tg |
|---|---|---|
| `Store app logo` | Логотип приложения магазина | Логотипи барномаи мағоза |
| `Your order is confirmed. We're waiting for a rider to accept and deliver your order.` | Заказ подтверждён. Ждём курьера, который примет и доставит его. | Фармоиш тасдиқ шуд. Мунтазири курьер ҳастем, то онро қабул карда расонад. |
| `Order Ready` | Заказ готов | Фармоиш тайёр аст |
| `Ready` | Готов | Тайёр |
| `Failed to mark order ready` | Не удалось отметить заказ готовым | Тайёр шудани фармоиш муяссар нашуд |
| `Share menu` | Поделиться меню | Менюро мубодила кунед |
| `Share menu description` | Ссылка на публичную страницу меню вашего заведения | Истинод ба саҳифаи оммавии менюи муассисаи шумо |
| `Recipient` | Получатель | Гиранда |
| `By phone` | По звонку | Тавассути занг |
| `by {{time}}` | к {{time}} | то {{time}} |
| `tomorrow by {{time}}` | завтра к {{time}} | фардо то {{time}} |
| `{{date}} by {{time}}` | {{date}} к {{time}} | {{date}} то {{time}} |
| `Deliver {{when}}` | Доставить {{when}} | Расонидан {{when}} |
| `Scheduled order: {{when}}` | Ко времени: {{when}} | Ба вақти муайян: {{when}} |
| `Waiting for time · {{when}}` | Ждёт времени · {{when}} | Интизори вақт · {{when}} |
| `Accept scheduled order` | Принять заказ ко времени | Қабули фармоиши ба вақт |
| `Start cooking when the 'Time to cook' notification arrives` | Начните готовить, когда придёт уведомление «Пора готовить» | Вақте ки огоҳинома «Вақти тайёр кардан» ояд, тайёр карданро оғоз кунед |
| `Rate the customer` | Оценить клиента | Ба муштарӣ баҳо додан |
| `Rate the courier` | Оценить курьера | Ба курер баҳо додан |
| `Comment (optional)` | Комментарий (необязательно) | Эзоҳ (ихтиёрӣ) |
| `Send rating` | Отправить оценку | Баҳоро фиристодан |
| `Not now` | Не сейчас | Ҳозир не |
| `Complain` | Пожаловаться | Шикоят кардан |
| `Who is the complaint about?` | На кого жалоба? | Шикоят аз кист? |
| `What happened?` | Что случилось? | Чӣ рӯй дод? |
| `Describe the problem (at least {{n}} characters)` | Опишите проблему (не менее {{n}} символов) | Мушкилотро шарҳ диҳед (на кам аз {{n}} аломат) |
| `Send complaint` | Отправить жалобу | Шикоятро фиристодан |
| `Complaint sent, the office will review it` | Жалоба отправлена, офис рассмотрит | Шикоят фиристода шуд, дафтар баррасӣ мекунад |
| `Courier` | Курьер | Курер |
| `Service` | Сервис | Хизмат |
| `Rude behavior` | Грубость | Муносибати дағалона |
| `Delay` | Задержка | Дер кардан |
| `Problem with the items` | Проблема с товарами | Мушкил бо маҳсулот |
| `Money issue` | Вопрос с деньгами | Масъалаи пул |
| `No show` | Не пришёл | Наомад |
| `Unsafe` | Небезопасно | Хатарнок |
| `Open` | Открыта | Кушода |
| `In progress` | В работе | Дар кор |
| `Closed` | Закрыта | Баста |
| `{{n}} ratings` | Оценок: {{n}} | Шумораи баҳоҳо: {{n}} |
| `No ratings yet` | Оценок пока нет | Ҳоло баҳо нест |
| `My complaints` | Мои жалобы | Шикоятҳои ман |
| `No complaints` | Жалоб нет | Шикоят нест |
| `Office decision` | Решение офиса | Қарори дафтар |
| `Reviews` | Отзывы | Шарҳҳо |
| `From couriers` | От курьеров | Аз курерҳо |
| `Our delivery` | Наша доставка | Расонидани мо |
| `Collect from customer: {{sum}}` | Получить с клиента: {{sum}} | Аз муштарӣ гирифтан: {{sum}} |
| `Landmark` | Ориентир | Нишона |
| `Call` | Позвонить | Занг задан |
| `Route` | Маршрут | Масир |
| `Handed to courier` | Передан курьеру | Ба курер дода шуд |
| `Order delivered to the customer?` | Заказ доставлен клиенту? | Фармоиш ба муштарӣ расонида шуд? |
| `Failed to mark order delivered` | Не удалось отметить заказ доставленным | Расонида шудани фармоиш қайд нашуд |
| `Delivery` | Доставка | Расонидан |
| `Own couriers` | Своими курьерами | Бо курерҳои худӣ |
| `Dastras couriers` | Курьерами Dastras | Бо курерҳои Dastras |
| `Owner` | Владелец | Соҳиб |
| `Staff member` | Сотрудник | Корманд |
| `This action is available to the owner` | Это действие доступно владельцу | Ин амал танҳо барои соҳиб дастрас аст |

## admin (`apps/admin/languages/tg.ts`)

| Key | ru | tg |
|---|---|---|
| `order.markReady` | Готов | Тайёр |
| `order.markArrived` | Курьер на месте | Курьер дар ҷой |
| `order.markNoAnswer` | Клиент не отвечает | Муштарӣ ҷавоб намедиҳад |
| `order.noAnswerAlert` | Клиент не отвечает курьеру | Муштарӣ ба курьер ҷавоб намедиҳад |
| `order.callCustomer` | Позвонить клиенту | Ба муштарӣ занг задан |
| `order.callCourier` | Позвонить курьеру | Ба курьер занг задан |
| `order.silent` | Заведение не принимает заказ | Муассиса фармоишро қабул намекунад |
| `order.callMerchant` | Позвонить в заведение | Ба муассиса занг задан |
| `order.setReady` | Заказ готов | Фармоиш тайёр аст |
| `order.setReadyConfirm` | Отметить заказ готовым к выдаче курьеру? | Қайд кунем, ки фармоиш барои додан ба курьер тайёр аст? |
| `orders.tagReady` | Готов | Тайёр |
| `orders.tagArrived` | На месте | Дар ҷой |
| `orders.tagNoAnswer` | Не отвечает | Ҷавоб намедиҳад |
| `neworder.button` | Новый заказ | Фармоиши нав |
| `neworder.title` | Новый заказ | Фармоиши нав |
| `neworder.customer` | Клиент | Муштарӣ |
| `neworder.phone` | Телефон | Телефон |
| `neworder.find` | Найти | Ёфтан |
| `neworder.lookupFailed` | Не удалось найти клиента. Проверьте связь и повторите. | Муштарӣ ёфт нашуд. Алоқаро санҷед ва бори дигар кӯшиш кунед. |
| `neworder.noName` | Без имени | Бе ном |
| `neworder.ordersCount` | Заказов: {{n}} | Шумораи фармоишҳо: {{n}} |
| `neworder.savedAddresses` | Сохранённые адреса | Суроғаҳои захирашуда |
| `neworder.lastOrders` | Прошлые заказы | Фармоишҳои пештара |
| `neworder.sameAsLast` | Как в прошлый раз | Мисли дафъаи пеш |
| `neworder.newCustomer` | Клиента с таким номером нет — укажите имя, аккаунт создастся сам. | Муштарӣ бо ин рақам нест — ном нависед, ҳисоб худаш сохта мешавад. |
| `neworder.name` | Имя | Ном |
| `neworder.merchant` | Заведение | Муассиса |
| `neworder.chosen` | Выбрано: {{name}} | Интихобшуда: {{name}} |
| `neworder.merchantClosed` | Закрыто или не принимает заказы | Пӯшида аст ё фармоиш қабул намекунад |
| `neworder.changeMerchant` | Сменить заведение? Корзина будет очищена. | Муассисаро иваз мекунед? Сабад тоза мешавад. |
| `neworder.change` | Сменить | Иваз кардан |
| `neworder.items` | Блюда | Хӯрокҳо |
| `neworder.menuError` | Не удалось загрузить меню. | Меню боргирӣ нашуд. |
| `neworder.menuEmpty` | В меню нет блюд | Дар меню хӯрок нест |
| `neworder.outOfStock` | Нет в наличии | Нест |
| `neworder.from` | от | аз |
| `neworder.variation` | Вариант | Навъ |
| `neworder.required` | Обязательно: от {{min}} до {{max}} | Ҳатмӣ: аз {{min}} то {{max}} |
| `neworder.optional` | Необязательно, до {{max}} | Ҳатмӣ нест, то {{max}} |
| `neworder.chooseAddon` | Выберите добавки: {{title}} | Иловаҳоро интихоб кунед: {{title}} |
| `neworder.itemNote` | Комментарий к блюду | Ёддошт ба хӯрок |
| `neworder.quantity` | Количество | Миқдор |
| `neworder.less` | Меньше | Камтар |
| `neworder.more` | Больше | Бештар |
| `neworder.addToCart` | Добавить · {{price}} | Илова кардан · {{price}} |
| `neworder.cart` | Корзина | Сабад |
| `neworder.cartEmpty` | Корзина пуста | Сабад холӣ аст |
| `neworder.remove` | Убрать | Хориҷ кардан |
| `neworder.delivery` | Доставка | Расонидан |
| `neworder.toAddress` | Доставка по адресу | Расонидан ба суроға |
| `neworder.pickup` | Самовывоз | Худ мегирад |
| `neworder.address` | Адрес | Суроға |
| `neworder.details` | Ориентир | Ишора |
| `neworder.pin` | Точка на карте | Нуқта дар харита |
| `neworder.pinHint` | Перетащите булавку или коснитесь карты | Сӯзанро кашед ё харитаро ламс кунед |
| `neworder.pinMissing` | Коснитесь карты, чтобы поставить точку доставки | Харитаро ламс кунед, то нуқтаи расонидан гузошта шавад |
| `neworder.otherRecipient` | Получает другой человек | Шахси дигар мегирад |
| `neworder.recipientName` | Имя получателя | Номи гиранда |
| `neworder.recipientPhone` | Телефон получателя | Телефони гиранда |
| `neworder.comment` | Комментарий к заказу | Ёддошт ба фармоиш |
| `neworder.summary` | Итого | Ҳамагӣ |
| `neworder.itemsSum` | Сумма блюд | Маблағи хӯрокҳо |
| `neworder.total` | Итого | Ҳамагӣ |
| `neworder.serverTotal` | Доставку и итоговую сумму посчитает сервер | Нархи расонидан ва маблағи умумиро сервер ҳисоб мекунад |
| `neworder.submit` | Оформить заказ | Фармоишро қабул кардан |
| `neworder.missing` | Не хватает: {{list}} | Намерасад: {{list}} |
| `neworder.networkError` | Нет связи. Нажмите ещё раз — повторный заказ не создастся. | Алоқа нест. Боз пахш кунед — фармоиши дубора сохта намешавад. |
| `neworder.placed` | Заказ {{id}} оформлен | Фармоиши {{id}} қабул шуд |
| `neworder.openOrder` | Открыть заказ | Кушодани фармоиш |
| `neworder.issue.phone` | телефон клиента | телефони муштарӣ |
| `neworder.issue.name` | имя клиента | номи муштарӣ |
| `neworder.issue.restaurant` | заведение | муассиса |
| `neworder.issue.cart` | блюда | хӯрокҳо |
| `neworder.issue.address` | адрес | суроға |
| `neworder.issue.pin` | точка на карте | нуқта дар харита |
| `neworder.issue.recipientPhone` | телефон получателя | телефони гиранда |
| `sched.title` | Когда доставить | Кай расонидан |
| `sched.asap` | Как можно скорее | Ҳарчи зудтар |
| `sched.atTime` | Ко времени | Ба вақти муайян |
| `sched.tag` | Ко времени | Ба вақти муайян |
| `sched.waiting` | Ждёт времени | Интизори вақт |
| `sched.today` | к {{time}} | то соати {{time}} |
| `sched.tomorrow` | завтра к {{time}} | пагоҳ то соати {{time}} |
| `sched.date` | {{date}} к {{time}} | {{date}} то соати {{time}} |
| `sched.dayToday` | Сегодня | Имрӯз |
| `sched.dayTomorrow` | Завтра | Пагоҳ |
| `sched.noSlots` | В ближайшие 7 дней заведение не работает | Дар 7 рӯзи наздик муассиса кор намекунад |
| `neworder.issue.time` | время доставки | вақти расонидан |

## customer: courier rating and complaints (`apps/customer/translations/tg.js`)

| Key | ru | tg |
|---|---|---|
| `rtRateCourier` | Оцените курьера | Курьерро баҳо диҳед |
| `rtCourierComment` | Комментарий курьеру (необязательно) | Шарҳ барои курьер (ихтиёрӣ) |
| `rtAlreadyRated` | Ваша оценка: {{stars}} из 5 | Баҳои шумо: {{stars}} аз 5 |
| `cmpButton` | Пожаловаться | Шикоят кардан |
| `cmpTitle` | Жалоба | Шикоят |
| `cmpAbout` | На кого жалоба? | Шикоят аз кӣ? |
| `cmpAbout_RESTAURANT` | Заведение | Муассиса |
| `cmpAbout_RIDER` | Курьер | Курьер |
| `cmpAbout_PLATFORM` | Сервис | Хидмат |
| `cmpCategory` | Что случилось? | Чӣ рӯй дод? |
| `cmpCat_RUDE` | Грубость | Дурушти |
| `cmpCat_LATE` | Опоздание | Дер расид |
| `cmpCat_ITEMS` | Не то или не всё привезли | Нодуруст ё нопурра овард |
| `cmpCat_MONEY` | Проблема с деньгами | Мушкилӣ бо пул |
| `cmpCat_NO_SHOW` | Не приехал | Наомад |
| `cmpCat_UNSAFE` | Небезопасно | Номуносиб |
| `cmpCat_OTHER` | Другое | Дигар |
| `cmpText` | Опишите, что произошло | Тавсиф кунед, чӣ рӯй дод |
| `cmpTextHint` | Не менее {{count}} символов | Ақаллан {{count}} аломат |
| `cmpSubmit` | Отправить жалобу | Фиристодани шикоят |
| `cmpSent` | Жалоба отправлена, офис рассмотрит | Шикоят фиристода шуд, офис баррасӣ мекунад |
| `cmpDone` | Готово | Тайёр |
| `cmpMine` | Мои жалобы | Шикоятҳои ман |
| `cmpNone` | Жалоб пока нет | Ҳоло шикоят нест |
| `cmpOrder` | Заказ {{id}} | Фармоиши {{id}} |
| `cmpStatusOpen` | На рассмотрении | Дар баррасӣ |
| `cmpStatusClosed` | Рассмотрена | Баррасӣ шуд |
| `cmpResolution` | Решение офиса | Қарори офис |
| `nav.complaints` | Жалобы | Шикоятҳо |
| `nav.reviews` | Отзывы | Баҳогузориҳо |
| `feedback.complaints` | Жалобы | Шикоятҳо |
| `feedback.reviews` | Отзывы | Баҳогузориҳо |
| `feedback.open` | Открытые | Кушода |
| `feedback.closed` | Закрытые | Басташуда |
| `feedback.statusOpen` | Открыта | Кушода |
| `feedback.statusClosed` | Закрыта | Баста |
| `feedback.emptyComplaints` | Жалоб нет | Шикоят нест |
| `feedback.emptyReviews` | Отзывов нет | Баҳогузорӣ нест |
| `feedback.complaint` | Жалоба | Шикоят |
| `feedback.from` | От | Аз |
| `feedback.about` | На | Нисбат ба |
| `feedback.order` | Заказ | Фармоиш |
| `feedback.openOrder` | Открыть заказ | Кушодани фармоиш |
| `feedback.callAuthor` | Позвонить автору | Занг задан ба муаллиф |
| `feedback.callTarget` | Позвонить тому, на кого жалоба | Занг задан ба касе, ки аз ӯ шикоят шудааст |
| `feedback.resolution` | Решение | Қарор |
| `feedback.resolutionPlaceholder` | Что решили по жалобе | Оид ба шикоят чӣ қарор шуд |
| `feedback.closeComplaint` | Закрыть жалобу | Бастани шикоят |
| `feedback.closedBy` | Закрыл: {{name}}, {{time}} | Бастааст: {{name}}, {{time}} |
| `feedback.closedAt` | Закрыто {{time}} | Баста шуд {{time}} |
| `feedback.targetAll` | Все | Ҳама |
| `feedback.targetRider` | Курьеры | Курьерҳо |
| `feedback.targetCustomer` | Клиенты | Муштариён |
| `feedback.targetRestaurant` | Заведения | Муассисаҳо |
| `feedback.lowOnly` | Только низкие (≤ 2) | Танҳо пасттарин (≤ 2) |
| `feedback.hide` | Скрыть | Пинҳон кардан |
| `feedback.restore` | Вернуть | Баргардонидан |
| `feedback.hidden` | Скрыт | Пинҳон |
| `feedback.hiddenNote` | Не входит в рейтинг | Ба рейтинг дохил намешавад |
| `feedback.author` | Автор | Муаллиф |
| `feedback.subject` | О ком | Дар бораи кӣ |
| `feedback.courierRating` | Рейтинг курьера | Рейтинги курьер |
| `feedback.customerRating` | Рейтинг клиента | Рейтинги муштарӣ |
| `feedback.courierViewRating` | Глазами курьеров | Аз назари курьерҳо |
| `feedback.noRating` | Нет оценок | Баҳо нест |
| `feedback.noComment` | Без комментария | Бе шарҳ |
| `feedback.role.customer` | Клиент | Муштарӣ |
| `feedback.role.rider` | Курьер | Курьер |
| `feedback.role.restaurant` | Заведение | Муассиса |
| `feedback.role.platform` | Платформа | Платформа |
| `feedback.category.RUDE` | Грубость | Дағалӣ |
| `feedback.category.LATE` | Опоздание | Дер кардан |
| `feedback.category.ITEMS` | Состав заказа | Таркиби фармоиш |
| `feedback.category.MONEY` | Деньги | Пул |
| `feedback.category.NO_SHOW` | Не явился | Наомад |
| `feedback.category.UNSAFE` | Небезопасно | Ноамн |
| `feedback.category.OTHER` | Другое | Дигар |

## admin and courier: delivery areas and runs (`apps/admin/languages/tg.ts`, `apps/courier/languages/tg.js`)

| Key | ru | tg |
|---|---|---|
| `order.freeDelivery` (admin) | Доставка бесплатная (за счёт сервиса: {{sum}}) | Расонидан ройгон (аз ҳисоби хидмат: {{sum}}) |
| `neworder.free` (admin) | Бесплатно | Ройгон |
| `neworder.area` (admin) | Область: {{title}} | Минтақа: {{title}} |
| `neworder.freeFrom` (admin) | Бесплатно от {{sum}} | Ройгон аз {{sum}} |
| `neworder.outOfZone` (admin) | Адрес вне зоны доставки | Суроға берун аз минтақаи расонидан аст |
| `neworder.runsHint` (admin) | В {{area}} возим рейсами: {{times}} | Ба {{area}} бо рейсҳо мебарем: {{times}} |
| `neworder.noRuns` (admin) | Ближайших рейсов нет | Рейсҳои наздик нест |
| `neworder.issue.delivery` (admin) | зона доставки | минтақаи расонидан |
| `Delivery area` (courier) | Зона доставки | Минтақаи расонидан |

## admin: courier cash and transfers (`apps/admin/languages/tg.ts`)

| Key | ru | tg |
|---|---|---|
| `riders.cashHeld` (admin) | На руках: {{sum}} | Дар даст: {{sum}} |
| `riders.cashButton` (admin) | Наличные | Пули нақд |
| `order.payment` (admin) | Оплата | Пардохт |
| `order.payTransfer` (admin) | Перевод | Интиқол |
| `order.transferPENDING` (admin) | на проверке | дар санҷиш |
| `order.transferCONFIRMED` (admin) | подтверждён | тасдиқ шуд |
| `order.transferREJECTED` (admin) | отклонён | рад шуд |
| `order.markTransfer` (admin) | Оплачен переводом (предоплата) | Бо интиқол пардохт шуд (пешпардохт) |
| `order.markTransferConfirm` (admin) | Отметить заказ как оплаченный переводом? | Фармоишро ҳамчун бо интиқол пардохтшуда қайд мекунед? |
| `order.unmarkTransfer` (admin) | Снять отметку | Нишонро бардоштан |
| `order.unmarkTransferConfirm` (admin) | Снять отметку об оплате переводом? | Нишони пардохти интиқолро мебардоред? |
| `order.transferNote` (admin) | Примечание (необязательно) | Эзоҳ (ихтиёрӣ) |
| `cash.title` (admin) | Наличные | Пули нақд |
| `cash.held` (admin) | На руках | Дар даст |
| `cash.today` (admin) | Собрано сегодня | Имрӯз ҷамъ шуд |
| `cash.pending` (admin) | Переводы на проверке | Интиқолҳо дар санҷиш |
| `cash.limit` (admin) | Лимит | Ҳад |
| `cash.noLimit` (admin) | без лимита | бе ҳад |
| `cash.limitReached` (admin) | Лимит достигнут: новые заказы недоступны | Ба ҳад расид: фармоишҳои нав дастнорасанд |
| `cash.history` (admin) | Сдача в офис | Супориш ба идора |
| `cash.historyEmpty` (admin) | Сдач пока не было | Ҳоло супориш набуд |
| `cash.receivedBy` (admin) | принял(а): {{name}} | қабул кард: {{name}} |
| `cash.recent` (admin) | Последние заказы | Фармоишҳои охирин |
| `cash.recentEmpty` (admin) | Доставленных заказов пока нет | Фармоиши расонидашуда ҳоло нест |
| `cash.accept` (admin) | Принять наличные | Қабули пули нақд |
| `cash.acceptTitle` (admin) | Принять наличные от курьера | Қабули пули нақд аз курьер |
| `cash.amount` (admin) | Сумма | Маблағ |
| `cash.note` (admin) | Примечание (необязательно) | Эзоҳ (ихтиёрӣ) |
| `cash.acceptConfirm` (admin) | Принять | Қабул кардан |
| `cash.invalid` (admin) | Введите сумму больше нуля | Маблағро аз сифр зиёд ворид кунед |
| `cash.tooMuch` (admin) | Больше, чем у курьера на руках | Аз он ки курьер дар даст дорад зиёд аст |
| `cash.nothing` (admin) | У курьера нет наличных на руках | Курьер пули нақд дар даст надорад |
| `transfers.title` (admin) | Переводы | Интиқолҳо |
| `transfers.button` (admin) | Переводы | Интиқолҳо |
| `transfers.PENDING` (admin) | На проверке | Дар санҷиш |
| `transfers.CONFIRMED` (admin) | Подтверждённые | Тасдиқшуда |
| `transfers.REJECTED` (admin) | Отклонённые | Радшуда |
| `transfers.empty` (admin) | Переводов нет | Интиқол нест |
| `transfers.courier` (admin) | Курьер: {{name}} | Курьер: {{name}} |
| `transfers.confirm` (admin) | Подтвердить | Тасдиқ кардан |
| `transfers.reject` (admin) | Отклонить | Рад кардан |
| `transfers.confirmTitle` (admin) | Подтвердить перевод? | Интиқолро тасдиқ мекунед? |
| `transfers.rejectTitle` (admin) | Отклонить перевод? | Интиқолро рад мекунед? |
| `transfers.note` (admin) | Примечание (необязательно) | Эзоҳ (ихтиёрӣ) |
## customer: venue delivery and payment by transfer (`apps/customer/translations/tg.js`)

| Key | ru | tg |
|---|---|---|
| `dsOwnDelivery` | Доставляет заведение | Муассиса худаш мерасонад |
| `dsOwnCourier` | Заказ везёт курьер заведения | Фармоишро курьери муассиса меорад |
| `dsTrkOwnOnWay` | Курьер заведения в пути. | Курьери муассиса дар роҳ аст. |
| `dsCallVenue` | Позвонить в заведение | Занг задан ба муассиса |
| `dsTransferHint` | Курьеру можно оплатить наличными или переводом по QR | Ба курьер бо пули нақд ё бо интиқол тавассути QR пардохт кардан мумкин аст |
| `dsTransferTitle` | Оплата переводом | Пардохт бо интиқол |
| `dsTransferAccount` | Номер кошелька | Рақами ҳамён |
| `dsTransferRecipient` | Получатель | Қабулкунанда |
| `dsTransferAmount` | Сумма к переводу | Маблағи интиқол |
| `dsTransferCopy` | Скопировать номер | Нусхабардории рақам |
| `dsTransferPending` | Оплата переводом: проверяется | Пардохт бо интиқол: санҷида мешавад |
| `dsTransferConfirmed` | Оплачено переводом | Бо интиқол пардохт шуд |
| `dsTransferRejected` | Перевод не подтверждён — оплатите курьеру наличными | Интиқол тасдиқ нашуд — ба курьер бо пули нақд пардохт кунед |
## courier: cash and payment by transfer (`apps/courier/languages/tg.js`)

| Key | ru | tg |
|---|---|---|
| `Cash on hand` | Наличные | Пули нақд |
| `Hand in to the office` | Сдать в офис | Ба дафтар супоридан |
| `Collected today` | Собрано сегодня | Имрӯз ҷамъ шуд |
| `Transfers being checked` | Переводы на проверке | Интиқолҳо дар санҷиш |
| `Cash limit: {{limit}}` | Лимит наличных: {{limit}} | Ҳадди пули нақд: {{limit}} |
| `Cash limit is almost reached` | Лимит наличных почти исчерпан | Ҳадди пули нақд қариб ба охир расид |
| `Hand in cash to the office to take new orders` | Сдайте наличные в офис, чтобы брать новые заказы | Барои гирифтани фармоишҳои нав пули нақдро ба дафтар супоред |
| `Hand-in history` | История сдачи | Таърихи супоридан |
| `No hand-ins yet` | Сдач пока нет | Ҳоло супоридан нест |
| `Received by {{name}}` | Принял: {{name}} | Қабул кард: {{name}} |
| `Last delivered orders` | Последние доставленные заказы | Фармоишҳои охирини расонидашуда |
| `Paid in cash` | Оплата наличными | Пардохт бо пули нақд |
| `Paid by transfer` | Оплачено переводом | Бо интиқол пардохт шуд |
| `Could not load the cash data` | Не удалось загрузить данные по наличным | Маълумот дар бораи пули нақд бор нашуд |
| `The customer pays by transfer` | Клиент платит переводом | Мизоҷ бо интиқол пардохт мекунад |
| `Let the customer scan the code` | Покажите код клиенту для сканирования | Рамзро барои скан кардан ба мизоҷ нишон диҳед |
| `Wallet number` | Номер кошелька | Рақами ҳамён |
| `Tap the number to copy or share` | Нажмите на номер, чтобы скопировать или отправить | Барои нусха гирифтан ё фиристодан ба рақам зер кунед |
| `Amount to pay` | Сумма к оплате | Маблағи пардохт |
| `The customer has transferred` | Клиент перевёл | Мизоҷ интиқол кард |
| `Cancel the transfer mark` | Отменить отметку | Бекор кардани аломат |
| `Paid by transfer, being checked` | Оплачено переводом · на проверке | Бо интиқол пардохт шуд · дар санҷиш |
| `Transfer confirmed` | Перевод подтверждён | Интиқол тасдиқ шуд |
| `Transfer rejected` | Перевод отклонён | Интиқол рад шуд |
| `Do not take cash` | Наличные не брать | Пули нақд нагиред |
| `The amount is recorded to you as cash` | Сумма записана вам как наличные | Маблағ ба шумо ҳамчун пули нақд сабт шуд |
| `The office did not confirm the transfer, take cash` | Офис не подтвердил перевод — возьмите наличные | Дафтар интиқолро тасдиқ накард — пули нақд гиред |

## admin: merchants with their own delivery (`apps/admin/languages/tg.ts`)

| Key | ru | tg |
|---|---|---|
| `order.ownDelivery` (admin) | Доставка заведения | Расонидани муассиса |
| `order.ownDeliveryHint` (admin) | Деньги с клиента получает заведение | Пулро аз муштарӣ худи муассиса мегирад |
| `order.markDelivered` (admin) | Отметить доставленным | Қайд кардан ҳамчун расонидашуда |
| `order.markDeliveredConfirm` (admin) | Отметить заказ доставленным? Заведение могло забыть нажать. | Фармоишро расонидашуда қайд кунем? Муассиса шояд фаромӯш карда бошад. |
| `order.sentOut` (admin) | Отдан курьеру заведения | Ба курйери муассиса дода шуд |
| `order.sentOutConfirm` (admin) | Отметить, что заведение отправило заказ со своим курьером? | Қайд кунем, ки муассиса фармоишро бо курйери худ фиристод? |
| `merchants.ownDelivery` (admin) | Своя доставка | Расонидани худӣ |
| `mform.ownDelivery` (admin) | Возит своими курьерами | Бо курьерҳои худаш мебарад |
| `mform.ownDeliveryFee` (admin) | Цена своей доставки | Нархи расонидани худӣ |
| `mform.ownDeliveryFeeHint` (admin) | Пусто — цена платформы | Холӣ — нархи платформа |
| `neworder.ownDeliveryHint` (admin) | Доставит само заведение | Худи муассиса мерасонад |

## courier: errands, buy and bring and parcels (`apps/courier/languages/tg.js`)

| Key | ru | tg |
|---|---|---|
| `Buy and bring` | Купи и привези | Харед ва биёред |
| `Parcel` | Посылка | Бастаи почта |
| `Shopping list` | Список покупок | Рӯйхати харид |
| `Parcel details` | Описание посылки | Тавсифи баста |
| `Approximate amount` | Примерная сумма | Маблағи тахминӣ |
| `Where to buy` | Где купить | Аз куҷо харидан |
| `Buy anywhere convenient` | Купить где удобно | Дар ҷои қулай харидан |
| `Shopping` | Покупки | Харид |
| `delivery` | доставка | расонидан |
| `You pay for the shopping with your own money, the customer returns it with the delivery. Only the delivery goes to the company cash.` | Покупку оплачиваете своими деньгами, клиент вернёт их вместе с доставкой. В кассу компании сдаётся только доставка. | Харидро бо пули худатон пардохт мекунед, муштарӣ онро якҷоя бо пули расонидан бармегардонад. Ба хазинаи ширкат танҳо пули расонидан супорида мешавад. |
| `Sender pays` | Платит отправитель | Фиристанда пардохт мекунад |
| `Recipient pays` | Платит получатель | Гиранда пардохт мекунад |
| `Purchase amount from the receipt` | Сумма покупки по чеку | Маблағи харид аз рӯи чек |
| `Update the amount` | Обновить сумму | Навсозии маблағ |
| `Save the amount` | Сохранить сумму | Нигоҳ доштани маблағ |
| `The amount is more than the limit of {{max}}` | Сумма больше предела {{max}} | Маблағ аз ҳадди {{max}} зиёд аст |
| `Enter an amount greater than zero` | Введите сумму больше нуля | Маблағро аз сифр зиёд ворид кунед |
| `Enter the purchase amount first, then you can mark the order as delivered` | Сначала введите сумму покупки, потом можно отметить заказ доставленным | Аввал маблағи харидро ворид кунед, баъд фармоишро ҳамчун расонидашуда қайд кунед |
## admin: errands «Купи и привези» and parcels (`apps/admin/languages/tg.ts`)

| Key | ru | tg |
| --- | --- | --- |
| `errand.title` (admin) | Поручение | Супориш |
| `errand.kind.SHOPPING`, `errand.mode.SHOPPING` (admin) | Купи и привези | Харид ва расонидан |
| `errand.kind.PARCEL`, `errand.mode.PARCEL` (admin) | Посылка | Баста |
| `errand.mode.FOOD` (admin) | Еда | Хӯрок |
| `errand.forbidden` (admin) | Лекарства по рецепту, алкоголь и табак не возим | Доруҳои бо нусхаи духтур, машрубот ва тамокуро намебарем |
| `errand.whatShopping` (admin) | Что купить | Чӣ харидан лозим |
| `errand.whatParcel` (admin) | Что передать | Чӣ расонидан лозим |
| `errand.buyAt` (admin) | Где купить | Аз куҷо харидан |
| `errand.pickupFrom` (admin) | Откуда забрать | Аз куҷо гирифтан |
| `errand.pickupPin` (admin) | Точка забора на карте | Нуқтаи гирифтан дар харита |
| `errand.budget` (admin) | Примерная сумма покупки | Маблағи тахминии харид |
| `errand.budgetMax` (admin) | Не больше {{sum}} | Аз {{sum}} зиёд не |
| `errand.purchase` (admin) | Покупка | Харид |
| `errand.payer` (admin) | Кто платит | Кӣ пардохт мекунад |
| `errand.payerOf.SENDER` (admin) | Отправитель | Фиристанда |
| `errand.payerOf.RECIPIENT`, `errand.recipient` (admin) | Получатель | Қабулкунанда |
| `errand.noPurchase` (admin) | Курьер ещё не ввёл сумму покупки | Курйер маблағи харидро ҳанӯз надохил кардааст |
| `errand.collect` (admin) | Взять с клиента | Аз муштарӣ гирифтан |
| `neworder.issue.details` (admin) | что купить или передать | чӣ харидан ё расонидан лозим |
| `neworder.issue.pickup` (admin) | откуда забрать | аз куҷо гирифтан |
| `neworder.issue.pickupPin` (admin) | точка забора на карте | нуқтаи гирифтан дар харита |
| `neworder.issue.budget` (admin) | сумма покупки | маблағи харид |
| `neworder.issue.payer` (admin) | кто платит | кӣ пардохт мекунад |

## courier: FAQ for couriers and rating after delivery (`apps/courier/languages/tg.js`)

| Key | ru | tg |
|---|---|---|
| `faq1` | Как взять заказ? | Чӣ тавр фармоиш гирифтан мумкин аст? |
| `faq1Description` | Откройте вкладку «Главная», выберите заказ в разделе «Новые заказы» и нажмите «Принять заказ». Офис тоже может назначить заказ вам. Принятые заказы находятся в разделе «В обработке». | Ҷадвали «Асосӣ»-ро кушоед, дар «Фармоишҳои нав» фармоишро интихоб кунед ва «Қабул кардани фармоиш»-ро пахш кунед. Идора низ метавонад фармоишро ба шумо диҳад. Фармоишҳои қабулшуда дар «Дар иҷро» ҳастанд. |
| `faq2` | Как сдать наличные? | Чӣ тавр пули нақдро супорам? |
| `faq2Description` | Привезите собранные наличные в офис. Офис запишет сумму, и ваши наличные на руках уменьшатся. При достижении лимита новые заказы недоступны, пока вы не сдадите наличные; смотрите «Наличные» в меню. | Пули нақди ҷамъкардаро ба идора биёред. Идора маблағро сабт мекунад ва пули нақди шумо кам мешавад. Вақте ки ҳад расад, то супоридани пули нақд фармоиши нав гирифтан мумкин нест; дар меню «Пули нақд»-ро бинед. |
| `faq3` | Как связаться с офисом или клиентом? | Чӣ тавр бо идора ё муштарӣ тамос гирифтан мумкин аст? |
| `faq3Description` | В меню откройте «Помощь» и нажмите «Написать в офис» или «Позвонить в офис». В заказе можно позвонить клиенту или написать ему. | Дар меню «Кӯмак»-ро кушоед ва «Ба дафтар нависед» ё «Ба дафтар занг занед»-ро пахш кунед. Дар фармоиш ба муштарӣ занг задан ё навиштан мумкин аст. |
| `faq4` | Что делать, если клиент не отвечает? | Агар муштарӣ ҷавоб надиҳад, чӣ кор кунам? |
| `faq4Description` | Сначала позвоните и напишите клиенту. Затем нажмите «Клиент не отвечает» в заказе: клиент получит SMS, а офис получит уведомление. | Аввал ба муштарӣ занг занед ва нависед. Баъд дар фармоиш «Муштарӣ ҷавоб намедиҳад»-ро пахш кунед: муштарӣ SMS мегирад ва идора огоҳ мешавад. |
| `faq5` | Как получить заработанные деньги? | Чӣ тавр пули ба даст овардаамро мегирам? |
| `faq5Description` | Заработок виден на вкладке «Заработок». Чтобы вывести его, отправьте запрос на вкладке «Кошелек»; офис выплатит деньги после того, как вы сдадите наличные, которые у вас на руках. | Даромад дар ҷадвали «Даромад» намоён аст. Барои гирифтан дар ҷадвали «Ҳамён» дархост фиристед; идора пас аз он, ки пули нақди дар дасти шумо буда супорида шуд, пардохт мекунад. |
| `Rate` | Оценить | Баҳо додан |
| `Order not found` (courier) | Заказ не найден | Фармоиш ёфт нашуд |
| `Back to orders` (courier) | К заказам | Ба фармоишҳо |
| `Try again` (courier) | Повторить | Дубора кӯшиш кунед |
| `order.distanceNoLocation` (admin) | нет геопозиции | ҷойгиршавӣ нест |
| `order.distanceStale` (admin) | геопозиция устарела | ҷойгиршавӣ кӯҳна шудааст |

## store: payment method labels (`apps/store/languages/tg.js`)

| Key | ru | tg |
|---|---|---|
| `Payment method: COD` | Наличными при получении | Нақд ҳангоми гирифтан |
| `Payment method: TRANSFER` | Банковский перевод | Гузариш ба ҳисоб |

## customer: order retry after a lost connection (`apps/customer/translations/tg.js`)

| Key | ru | tg |
|---|---|---|
| `orderConnectionLost` | Связь прервалась. Нажмите кнопку ещё раз, ничего не меняя — второго заказа не будет. | Алоқа қатъ шуд. Чизеро тағйир надода, тугмаро боз пахш кунед — фармоиши дуюм намешавад. |
