# Расширения OWHome

[OWHome для Mac](https://github.com/PerchikKirill/openwrt-home#ru-mac) показывает состояние домашней сети без расширений. Выберите нужные функции и скачайте подписанные файлы из [последнего выпуска](https://github.com/PerchikKirill/openwrt-home-modules/releases/latest).

| Расширение | Что добавляет | Скачать |
| --- | --- | --- |
| [Фильтр рекламы](adblock/) | Фильтрация DNS и личный список блокировок | [1.1.3 · .owh](https://github.com/PerchikKirill/openwrt-home-modules/releases/latest/download/home.adfilter.owh) |
| [SQM](sqm/) | Управление очередями и задержкой под нагрузкой | [1.1.1 · .owh](https://github.com/PerchikKirill/openwrt-home-modules/releases/latest/download/home.sqm.owh) |
| [Telegram](telegram/) | Уведомления о состоянии сети | [1.3.0 · .owh](https://github.com/PerchikKirill/openwrt-home-modules/releases/latest/download/home.telegram.owh) |
| [Мобильная панель](mobile/) | Доступ с iPhone в домашней сети | [1.3.1 · .owh](https://github.com/PerchikKirill/openwrt-home-modules/releases/latest/download/home.mobile.owh) |

## Установка на Mac

1. [Проверьте требования к роутеру](https://github.com/PerchikKirill/openwrt-home#ru-support) и подключитесь к нему из OWHome.
2. Откройте **Расширения → Выбрать архивы** и выберите файлы `.owh` без распаковки. В версии 0.3.3 используйте установку из файлов. Кнопка GitHub в этой версии ещё обращается к старым адресам.
3. Проверьте издателя и разрешения каждого пакета. Для изменения настроек роутера приложение отдельно запросит подтверждение.

Для обновления выберите подписанный файл с большей версией. Откат доступен во вкладке **Установленные**. Отключение модуля на Mac сохраняет уже применённые настройки роутера.

Отпечаток SHA-256 ключа издателя `home` — `68acc91487b7c88f45d596931f78921a4d3ff5599e67d829ddd46c97d90fa5e0`. Контрольные суммы файлов находятся в `SHA256SUMS` в выпуске.

## Разработка

Каждая папка содержит исходники панели, манифест и сценарий сборки. Версии модулей независимы. В стабильный выпуск включаются четыре актуальных архива с постоянными именами `home.<имя>.owh`. Для подписи официального модуля нужен ключ издателя. Для собственного расширения начните с [примера SDK](https://github.com/PerchikKirill/openwrt-home/tree/main/examples/resources) и [руководства](https://github.com/PerchikKirill/openwrt-home/blob/main/docs/extensions.md).

## Лицензия

Код и документация проекта доступны по [лицензии MIT](LICENSE). Сторонние компоненты распространяются на условиях своих лицензий.

Права на [название и логотип OWHome](BRANDING.md) остаются у Кирилла (PerchikKirill).
