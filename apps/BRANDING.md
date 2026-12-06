# Брендинг Dastras: заглушки, которые нужно заменить

Логотипа Dastras пока нет. Все картинки ниже сгенерированы как заглушки
(буква «D» на тёмно-синем фоне, зелёный акцент `#55C271`, фон `#0B1225`).
Заменять файлы нужно с тем же именем, форматом и размером. Конфиги менять не надо.

## Иконки приложений (PNG, без прозрачности для iOS)

| Файл | Размер | Назначение |
|---|---|---|
| `customer/assets/icon.png` | 1024x1024 | иконка iOS/Android, adaptive foreground (фон `#000000`) |
| `customer/assets/appIcon.png` | 216x216 | иконка внутри приложения |
| `courier/lib/assets/images/icon.png` | 1024x1024 | иконка курьера (app.config `icon`) |
| `courier/lib/assets/images/appIcon.png` | 216x216 | Android adaptive foreground курьера (фон `#ffffff`) и иконка iOS |
| `store/lib/assets/images/icon.png` | 1024x1024 | иконка магазина |
| `store/lib/assets/images/appIcon.png` | 216x216 | Android adaptive foreground магазина |
| `customer/targets/widget/Assets.xcassets/AppIcon.appiconset/*.png` | 20..1024 (имена содержат размер) | набор иконок виджета Live Activity, пересобрать из мастер-иконки |

Для adaptive foreground логотип держать в центральных ~66% кадра.

## Анимированный сплэш (JS-компонент AnimatedSplash, во всех трёх приложениях)

Каталоги: `customer/src/components/Splash/assets/`,
`courier/lib/ui/useable-components/splash/assets/`,
`store/lib/ui/useable-components/splash/assets/`.

| Файл | Размер | Назначение |
|---|---|---|
| `pin.png` | 632x834, прозрачный фон | знак (пин) в центре сплэша |
| `wordmarkWhite.png` | 461x77, прозрачный фон | надпись «Dastras» для тёмной темы |
| `wordmarkNavy.png` | 461x77, прозрачный фон | надпись «Dastras» для светлой темы |
| `glow.png` | 512x512 | свечение (нейтральное зелёное, можно оставить) |

Нативный сплэш (`splashTransparent.png`, 96x96) только заливает фон, логотипа в нём нет.

## Экраны приложения (customer)

| Файл | Размер | Назначение |
|---|---|---|
| `customer/src/assets/images/logo.png` | 701x509, прозрачный фон | логотип на экране «Подписка» |
| `customer/assets/Group1000003768.png` | 43x48, прозрачный фон | маркер на карте (экран текущей геопозиции) |

## Виджет Live Activity (iOS, customer)

| Файл | Размер | Назначение |
|---|---|---|
| `customer/targets/widget/enatega-logo.png` и `Assets.xcassets/EnategaLogo.imageset/enatega-logo{,@2x,@3x}.png` | 512x512, прозрачный фон | логотип на плашке заказа (в имени файла осталось «enatega», это внутреннее имя ассета) |

## Не уверены / проверить дизайнеру

- `customer/src/assets/images/location.png` (620x595): оранжевый пин с «клош» на карте. Похоже на
  общий значок еды, а не на логотип Enatega; оставлен.
- `customer/assets/not-icon.png`, `courier/lib/assets/{home,rest,rider}_icon.png`,
  `RiderLogin.png`, иллюстрации и GIF: общие, без бренда, оставлены.
- Ссылка на магазин в `customer/src/components/Update/ForceUpdate.js`: для iOS пока поиск App Store
  по слову Dastras, для Android пакет `tj.dastras.customer`. Подставить реальные ссылки после публикации.
