# Hosts-Magisk

Лёгкий редактор **systemless hosts** для Magisk / KernelSU / APatch с WebUI
(KsuWebUI). По умолчанию — блокировка домена через `0.0.0.0`, отдельная
вкладка — перенаправление домена на любой IP.

## Что умеет

- **Блокировка** — вводите домен, он уходит в `0.0.0.0`.
- **Перенаправление** — домен → произвольный IPv4/IPv6 (локальный сервер, NAS и т.п.).
- **Списки** — обе вкладки показывают текущие записи, их можно удалять.
- **Массовый импорт** — вставка списка строками (`домен` или `ip домен`).
- **Поддомены** — галочка добавляет частые поддомены (`www`, `m`, `api`…);
  точные поддомены указываются вручную или списком.
- **Живое применение** — правится файл модуля `hosts`, поэтому изменения
  обычно видны сразу; если bind-mount ещё не активен, WebUI предложит
  применить вручную или перезагрузиться.
- Работает без интернета и без внешних библиотек.

## Установка

1. Скачайте `Hosts-Magisk-*.zip` из [релизов](https://github.com/Pro228099/Hosts-Magisk/releases).
2. Установите zip в Magisk / KernelSU / APatch.
3. Перезагрузите устройство (нужно, чтобы смонтировался `hosts`).
4. Откройте модуль в **KsuWebUI** (или в менеджере, который умеет `webroot`).

Модуль сам создаёт стандартный systemless-hosts
(`/data/adb/modules/hosts/system/etc/hosts`), если его нет. Если он уже есть
(например, включён в Magisk), редактор работает с ним и ничего не дублирует.

## Как это работает

- Записи хранятся прямо в `hosts`-файле между маркерами:

  ```
  # >>> hosts_magisk >>>
  0.0.0.0 ads.example.com
  10.0.0.5 nas.example.lan
  # <<< hosts_magisk <<<
  ```

- Всё, что вне маркеров, не трогается: `localhost` и чужие записи сохраняются.
- Блокировка определяется по IP: `0.0.0.0` и `::` — вкладка «Блокировка»,
  остальные IP — «Перенаправление».
- Запись идёт **на месте** (без замены inode), чтобы bind-mount Magisk
  продолжал показывать изменения без перезагрузки.
- Если systemless hosts отключён в менеджере, WebUI покажет предупреждение и
  кнопку «Включить».

## Поддомены и страницы

`hosts` — это список точных имён, без wildcard и путей. Поэтому:

- `ads.example.com` блокируется как обычный домен.
- `*.example.com` — звёздочка отбрасывается, блокируется `example.com`.
  Настоящего wildcard нет: поддомены нужно добавлять явно. Галочка
  «добавить частые поддомены» дописывает 83 частых имён:
  `www m mobile wap api cdn static img images media assets app ads ad adsrv adserver tracking tracker analytics telemetry beacon beacons pixel stats metrics secure login account auth sso mail smtp imap pop webmail files download downloads upload uploads store shop pay payment checkout blog news forum support help docs wiki dev test staging beta admin panel dashboard portal video stream live tv music play search maps chat ws socket push notify gateway edge origin proxy vpn remote ns1 ns2 dns mx`
  — это не все поддомены.
- `https://example.com/page` — берётся только домен `example.com`, путь
  игнорируется. Отдельную страницу через `hosts` заблокировать нельзя.

Настоящая блокировка `*.домен` и путей требует локального DNS-прокси
(например, dnsmasq с `address=/example.com/0.0.0.0`), это уже другой модуль.

## Ограничения

- `hosts` влияет только на разрешение имён. Приложения, которые ходят на
  IP напрямую или используют свой DoH/DoT, это не обойдёт.
- Для блокировки по IPv6 добавьте запись `:: домен` на вкладке
  «Перенаправление».

## Обновление

- **Кнопка «Обновить» в Magisk / KernelSU / APatch** появляется сама, когда в
  `update.json` указан `versionCode` больше установленного — это тот же
  механизм, что у Vector. Менеджер сам скачивает zip и ставит модуль.
- **Кнопка Action (⚡)** (Magisk 28+) запускает `action.sh`: проверяет
  `update.json`, скачивает zip и ставит его через `magisk --install-module`,
  `ksud module install` или `apd module install`. Если в системе нет
  загрузчика с HTTPS (`curl`/`wget`), откроется страница релиза.
- Чтобы выпустить обновление, поднимите `version`/`versionCode` в
  `module/module.prop` и `update.json` — CI создаст тег и релиз.

## Удаление

Удалите модуль в менеджере. Файл `hosts` и созданный `hosts`-модуль
остаются, чтобы блокировки продолжали работать. Конфиг редактора
(`/data/adb/hosts_magisk`) удаляется автоматически.

## Сборка и тесты

```sh
sh tests/test_hostsctl.sh          # логика hostsctl на временном дереве
node --check module/webroot/app.js
node tests/test_ui.js              # валидация/парсинг из WebUI
shellcheck -s sh module/bin/hostsctl module/*.sh scripts/build.sh
sh scripts/build.sh                # Hosts-Magisk-<version>.zip
```

CI (`.github/workflows/build.yml`) гоняет тесты на каждый push/PR. При push в
`main`, если тега с текущей `version` ещё нет, собирается zip и создаётся
релиз. Чтобы выпустить новую версию, поднимите
`version`/`versionCode` в `module/module.prop` и синхронно `update.json`.

## Структура

```
module/
  module.prop          метаданные модуля
  customize.sh         установщик: права + создание hosts
  post-fs-data.sh      восстановление hosts после перезагрузки
  uninstall.sh         удаление конфига редактора
  bin/hostsctl         вся логика (POSIX sh)
  webroot/             WebUI: index.html, style.css, app.js
tests/                 тесты shell и JS
scripts/build.sh       сборка zip
update.json            апдейтер Magisk
```

## Лицензия

MIT, см. [LICENSE](LICENSE).
