# Hosts-Magisk (2026-12-05)

- Magisk/KSU/APatch модуль: редактор systemless hosts + WebUI в KsuWebUI.
  Репо `Pro228099/Hosts-Magisk` (PUBLIC, git **sha-256**). id `hosts_magisk`.
- Правит файл модуля `hosts` (`/data/adb/modules/hosts/system/etc/hosts`); если
  его нет — создаёт стандартный hosts-модуль (как `add_hosts_module`). Записи
  между маркерами `# >>> hosts_magisk >>>` / `# <<< hosts_magisk <<<`;
  блок = IP `0.0.0.0`/`::`, остальные IP — перенаправление.
- **Писать файл только `cat tmp > target`, НЕ `mv`**: иначе меняется inode и
  bind-mount Magisk не видит правки до перезагрузки.
- WebUI: `module/webroot/{index.html,style.css,app.js}`, без сборки и CDN.
  Мост: `ksu.exec(cmd, '{}', cbName)` (KernelSU) или `ksu.exec(cmd, cbName)`
  (старый KsuWebUI); 2-й/3-й аргумент — ИМЯ глобальной функции. Автодетект:
  сначала 3 арг, потом 2.
- CSS: `.panel{display:flex}` перебивает `[hidden]` → нужен
  `[hidden]{display:none!important}`, иначе видны все вкладки/пустой баннер.
- В sh `valid_domain` НЕ должна использовать переменную `d` — она глобальная и
  затирала tmp-dir в `import` (ловилось тестом). Так же `valid_ip` → `vip`.
- **«sha-256» у пользователя = формат git-репо, НЕ фича.** SHA-256 из модуля
  убран (UI, `sha256` команда, SHA256SUMS в релизе).
- hosts не умеет wildcard и пути. Есть `add block-subs <домен>`: база + 83
  частых поддоменов (`www m mobile api cdn static img images media assets app`).
  В UI галочка «добавить частые поддомены», `*.` отбрасывается, путь из ссылки
  игнорируется; в интерфейсе есть пояснение, что это не wildcard.
- Тесты: `sh tests/test_hostsctl.sh` (68), `node tests/test_ui.js` (31),
  `shellcheck -s sh`, `actionlint`, headless chromium с mock `ksu`.
- **Обновление — НЕ в WebUI** (пользователь поправил): нужна кнопка в самом
  менеджере. Native Update = `updateJson`; Magisk/KSU показывают её только
  если `versionCode` в update.json БОЛЬШЕ установленного. Плюс `action.sh`
  (Action ⚡) → `hostsctl update-action`: качает update.json/zip через
  curl/wget/busybox, ставит `magisk --install-module` / `ksud module install` /
  `apd module install`; если HTTPS-загрузчика нет — открывает релиз.
  v1.1.0 / versionCode 10100.
- Релиз: CI на push в main; тег = `version` из module.prop (v1.0.0); zip
  `Hosts-Magisk-<version>.zip`; update.json синхронизирован.
- **`actions/checkout@v4` НЕ работает с sha256-репо**: падает
  `fatal: couldn't find remote ref <64hex>`. Замена — ручной
  `git clone --depth=1 --branch ...` с `x-access-token:${GITHUB_TOKEN}`;
  для PR — `git fetch origin refs/pull/N/merge`; наличие тега проверять
  через API `/git/ref/tags/<tag>`, а не локальным `git rev-parse`.
- v1.0.0 опубликован (release + asset 15372 б), CI зелёный, в zip 83 поддомена.

---

# Notifications-magisk (2026-12-03)

- Magisk/KSU/APatch module: расписание DND и звонка по дням/времени, WebUI в
  KsuWebUI (`webroot/`, мост `ksu.exec(cmd, callbackName)` — второй аргумент
  именно ИМЯ глобальной функции, не JS-функция).
- Код: `module/bin/lib.sh` (логика, тесты), `ctl.sh tick|status|restore`,
  `scheduler.sh` (цикл 20 c, pid, oom_score_adj -1000), `service.sh`.
- Конфиг: `/data/adb/notifications_scheduler/config` — строки
  `rule=вкл|дни|HH:MM|HH:MM|dnd|ringer`; dnd 0/1/2/3 = не менять/priority/none/alarms,
  ringer 0/1/2 = не менять/silent/vibrate. Состояние `state` хранит saved raw.
- DND: `cmd notification set_dnd` API 30+, иначе
  `service call notification <tx> s16 "android" i32 <filter>`; tx по API:
  26-27=49, 28=58, 29=70, 30=84, 31-32=86, 33-34=88, 35=90, 36=94.
- Ringer: `cmd audio set-ringer-mode` API 33+, иначе
  `service call audio <tx> i32 <raw> s16 "notifications_scheduler"`; tx:
  24-27=14, 28=18, 29=27, 30=32, 31-32=33, 33=35, 34-35=42, 36=49.
- Тесты: `sh tests/test_ctl.sh` (51), `shellcheck -s sh`, `node --check
  module/webroot/app.js`, `actionlint`. UI проверял headless Chromium с mock ksu.
- Релиз: CI на push в main, `updateJson` → raw main/update.json, versionCode =
  major*10000+minor*100+patch; zip без META-INF (для app-установки хватает).

---

# project memory — Telegram (snake-assembler влит сюда)

## Telegram-монорепо (текущий репозиторий, 2026-11-28)
- `Pro228099/Telegram` (private): `bot/` (tg-bot) + `proxy/` (tg-proxy —
  WEB-relay для Telegram Desktop, `t.me/webproxy`). Ниже — старая память по
  змейке: проект влит в этот репо, APK-часть сейчас не активна.
- **Привязать прокси к Telegram ID на уровне протокола нельзя**: WEB-клиент
  передаёт только `secret` и производный `?bridge=` HMAC(secret, host);
  MTProto внутри E2E, TG ID/username нигде нет. Единственная граница доступа —
  персональный секрет (bearer-токен, его можно передать другому).
- Уже реализовано: KV `PROXY_KEYS` `proxy:keys` = `{users:[{tgId,secret}]}`;
  бот выдаёт секрет только владельцу/списку; воркер кладёт keyId секрета в
  bootstrap/session-токен и этим секретом переподписывает lane. Отзыв:
  bridge → decoy, session 404, новый lane 403 (кэш cfg 30 c); уже открытые
  lane доживают до закрытия.
- Слабые места per-ID модели: общий `SECRET` как вечный fallback и у владельца
  нет своей записи; KEYS.md с живыми ключами лежит в git (и в истории).

---

# snake-assembler (архив)

Змейка на чистом ассемблере AArch64 + доставка APK через Cloudflare/Telegram.
Репо: Pro228099/snake-assembler (private). Владелец: Pro228099 (@pro228099_bot).

## Суть
- **APK без Java вообще**: манифест `android:hasCode="false"`, платформа грузит
  `lib/arm64-v8a/libsnake.so` и сама зовёт `ANativeActivity_onCreate`. В APK нет dex.
- `src/game.s` — правила, ЧИСТАЯ логика, ни одного `svc`. `src/android.s` — мост
  к платформе (колбэки, поток, ввод, софт-рендер). `tests/harness.s` — тесты на asm.
- Тесты: `./scripts/test.sh` → 23 проверки под qemu (ядро, чистая логика).
  `./scripts/test-shim.sh` → 64 проверки + 3 self-check (платформенный шим).
- Тот же `game.s` идёт и в тесты, и в APK — поэтому логику реально проверить.

## UI: меню, настройки, проигрыш (v1.1.0, коммит b36f921)
- **Русский текст — свой шрифт 5x7 в `src/android.s`** (`font_glyphs`): строки —
  массивы ИНДЕКСОВ глифов, `0xff` = конец, `draw_text` ничего не декодирует.
  Платформа шрифта не даёт. Экраны — таблица `row_labels_*` (указатели): новая
  опция = указатель + счётчик, без новых веток в рендере и вводе.
- Экраны: MENU (СТАРТ/НАСТРОЙКИ), SETTINGS (СКОРОСТЬ, ПОЛЕ, НАЗАД), оверлей
  проигрыша (ИГРА ОКОНЧЕНА, счёт, рекорд, ЗАНОВО/В МЕНЮ). SELECT=109 → в меню.
- ПОЛЕ: 3 пресета МАЛО 16x20 / ОБЫЧНО 20x24 / БОЛЬШОЕ 24x30, дефолт ОБЫЧНО (1).
- **Баг:** `render` брал размер клетки от `BOARD_W/BOARD_H`, а `game_init` — от
  пресета → ПОЛЕ меняло логику, но не картинку. Фикс: `render` читает `S_W/S_H`
  из живой `g_state`. Грабля при фиксе: `w9` держал `adrp`-цель `g_state`, а его
  переиспользовали под делитель → `udiv` на 0. НЕ переиспользовать адресный
  регистр после `adrp`/`ldr` (тот же урок, что в HUD-баге).
- Шим: `head_pixels()` обратно пропорционален пресету (поле на портрете
  ограничено шириной, меняется размер клетки). Мок `mock.c` БОЛЬШЕ НЕ
  free/realloc при resize — один буфер, иначе SIGSEGV из игрового потока.

## Баги, которые компилятор пропускает, а устройство нет
Разбор каждого с полным кодом — в `2026-11-09.md` и `2026-11-10.md`.
0. **`AMotionEvent_getAxisValue` — ТРИ аргумента.** Звали с двумя → краш на любом
   геймпаде. Индекс 0 держит `axis_value()` (обёртка), мок его ПРОВЕРЯЕТ.
1. **`ANativeActivity.callbacks` НЕЛЬЗЯ перезаписывать** — платформа вызывает
   через ИНЛАЙН-член. Симптом: чёрный экран, не краш. Брать `ldr x20,[x19,#0]` и
   писать ЗАПИСИ в таблицу, не сам указатель.
2. **`onSaveInstanceState` обязан вернуть NULL и `*outSize=0`** — иначе `free(activity)`.
3. **`AMotionEvent_getX/getY` → float** (s0) → `fcvtzs`.
4. **`x30` (LR) сохранять в каждой нелистовой функции**, иначе `ret` уходит по
   последнему `bl` (segfault/цикл). Искать: `qemu-aarch64-static -d in_asm -D log`.
5. **DT_NEEDED обязателен** — линковать со стабами, `--no-as-needed --no-undefined`;
   `build-apk.sh` проверяет readelf-ом.
6. **Таблицы указателей (`.quad symbol`) НЕЛЬЗЯ в `.rodata`** — `.rodata` делит
   R+E LOAD-сегмент, `R_AARCH64_RELATIVE` туда не применить → линк пишет
   **DT_TEXTREL**, а Android-линкер отказывается грузить такую библиотеку при
   targetSdk ≥ 23 (для minSdk 23+ extractNativeLibs=false): APK ставится и
   падает на запуске. v1.0.8 (падал) имел TEXTREL, v1.0.6 (работал) — нет.
   Виноваты новые `row_labels_*`/`speed_labels`/`board_labels`. Лечить:
   `.section .data.rel.ro,"aw",%progbits` (loader перезаписывает relocations,
   потом снова RO) и вернуть `.section .rodata` для `.word`-таблиц после.
   Проверка: `readelf -dW lib.so | grep TEXTREL` — должно быть ПУСТО.
   `build-apk.sh` теперь валит сборку на TEXTREL (рядом с проверкой DT_NEEDED).
   Диагностика (шейп, который сработал): сравнить `readelf -dW` старую и новую
   `.so` из РЕЛИЗНЫХ APK (не из своей сборки!) — флаг ловится сразу.

## ABI, выверенные по заголовкам
- `ANativeActivity`: callbacks=0, vm=8, env=16, clazz=24, internalDataPath=32,
  externalDataPath=40, sdkVersion=48, instance=56, assetManager=64, obbPath=72
- Callbacks (по 8): onStart=0, onResume=8, onSaveInstanceState=16, onPause=24, onStop=32,
  onDestroy=40, onWindowFocusChanged=48, onNativeWindowCreated=56, ...Resized=64,
  ...RedrawNeeded=72, ...Destroyed=80, onInputQueueCreated=88, ...Destroyed=96,
  onContentRectChanged=104, onConfigurationChanged=112, onLowMemory=120
- `ANativeWindow_Buffer`: width=0, height=4, stride=8, format=12, bits=16
- `ANativeWindow_lock(win, buf, rect)` → 0 при успехе; `unlockAndPost(win)`

## Ассемблерные грабли (ловились многократно)
- `strh/ldrh Wd, [Xn, Wm, lsl #1]` — НЕЛЬЗЯ. Регистровое смещение только 64-битное:
  `[Xn, Xm, lsl #1]`.
- `mov wN, #0x...` не берёт большие константы → `ldr wN, =0x...` или `mov wN, #-N`
  (например 424242 = -19774 как signed imm16).
- `mov w0, x19` не существует (несовпадение ширины) → `mov x0, x19`.
- `fill_rect`/вспомогательные функции затирают w7..w10 → состояние циклов держать
  в callee-saved (x19..) или на стеке.
- qemu пишет core-дампы (`qemu_harness_*.core`, 8 МБ) — они попадали в коммит.
  В `.gitignore` добавлены `*.core`.

## Сборка
- Локально: `aarch64-linux-gnu-gcc` + `qemu-user-static` (apt) — хватает для
  `scripts/test.sh` и `scripts/test-shim.sh`.
- APK локально собрать МОЖНО без Android Studio (рецепт с прямыми zip-ссылками
  dl.google.com, build-tools_r34 + platform-34, `openjdk-21-jre-headless`) — но в
  этом контейнере SDK нет, поэтому APK собирает CI.
- **Проверить на устройстве отсюда невозможно** — ввод и рендер проверяет шим.

## Ввод: геймпад (2026-11-08, детали в `2026-11-09.md`)
- Крестовина/кнопки — **key**-события, стики — **motion**, источник `JOYSTICK`
  (0x01000000) или `GAMEPAD` (0x400). Путать с пальцем НЕЛЬЗЯ: у motion-события
  геймпада координаты — положения осей, не точка касания (прочтёшь как тап →
  x=0 → «тап в углу»). В `do_motion` сначала `AInputEvent_getSource`.
- Оси: левый X/Y, правый Z(11)/RZ(14), крестовина HAT_X(15)/HAT_Y(16). Мёртвая
  зона 0.6 (`JOY_DEADZONE=600`).
- **Защёлка `g_joy_latch` обязательна**: стик в покое шлёт позицию каждый кадр и
  без защёлки перебивает крестовину/буквы (змейка не повернёт второй раз).
- Буквы `W/A/S/D`=51/29/47/32. Направление (ключ/стик/свайп) идёт через общий
  `steer`: `MODE_READY` → `game_start`, потом `game_set_dir`.
- Кнопки: `A/X/Y/L1/R1/Start` → подтверждение, `B/Select/L2/R2` → рестарт. Курки
  у части геймпадов — ОСИ (LTRIGGER=17/RTRIGGER=18 = BRAKE/GAS).

## Иконка приложения (2026-11-08)
- Два слоя, как требует Android 8+: `art/icon.svg` → `ic_launcher.png` (48dp,
  API<26) и `art/icon-foreground.svg` → `ic_launcher_foreground.png` (108dp,
  знак в безопасной зоне 66/108); `mipmap-anydpi-v26/ic_launcher.xml` = adaptive.
- **Рисовать «в край» нельзя** — маска показывает только 66 из 108dp.
- `build-apk.sh` делает `aapt2 compile --dir android/res` перед `link`, иначе
  иконка и строки не попадут в APK.

## Доставка
CI → APK → `scripts/upload-apk.sh` → POST `/admin/apk` на воркере (секрет
`X-Upload-Secret`) → KV → бот отдаёт `sendDocument`.
- Воркер: `https://tg-dice-bot.nikeforbs.workers.dev` (subdomain `nikeforbs`),
  webhook `.../webhook`. KV namespace `APKS` = `1e3346c2d34f47898268352987b7fed9`,
  ключи `apk:snakessembler` / `apk:snakessembler:meta`.
- **С 2026-11-14 (коммит 532360c) КАЖДЫЙ пуш в main = релиз.** Один job в
  `.github/workflows/build.yml` сам находит последний тег `v*`, бампает patch,
  создаёт и пушит тег, собирает APK, делает GitHub Release и публикует в KV с
  `publish=true`. Тестовых сборок БОЛЬШЕ НЕТ — владелец получает APK в чат сразу,
  и в KV всегда свежий релиз. Тег создаётся в ТОМ ЖЕ job, а не отдельным: тег,
  запушенный дефолтным `GITHUB_TOKEN`, НЕ триггерит новый run. PR только собирает
  и тестирует (`version=0.0.0-pr.N`, ничего не публикует). Проверено: 532360c →
  v1.0.7, `published:true notified:true`, ассет 226641 б.
- `upload-apk.sh` принимает 4-й аргумент `publish` (true/false); `false` = воркер
  только пересылает файл владельцу, KV не трогает. Сейчас всегда `true`.
- **APK доставляется В ЧАТ БОТА, не по URL**: `GET /` воркера всегда JSON, `/snake`
  не роут, `/admin/apk` — только POST. Проверять раздачу командой боту, не curl-ом.
- Репо приватный → ассеты релиза по `browser_download_url` дают «Not Found»;
  качать через API: `/repos/.../releases/assets/<id>` с `Accept: application/octet-stream`.
- Проверка доставки без устройства: скачать APK из KV через CF API
  (`/accounts/<acc>/storage/kv/namespaces/<ns>/values/apk:snakessembler`),
  сверить sha256 с ассетом релиза и убедиться, что внутри `libsnake.so` есть фикс
  (`ldr x20, [x19]` в `onCreate`, никакого `str x?, [x19]`).

## Статус
`v1.1.0` (b36f921, ещё не тег): меню/настройки/проигрыш по-русски, свой шрифт,
3 пресета ПОЛЕ, фикс размера клетки в `render`. Core 23/0, shim 64/0, CI зелёный,
APK 226641 б ушёл владельцу (publish=false, run 0.1.37). Детали — `2026-11-14.md`.
Ранее: `v1.0.6` графика (8b37e42, `2026-11-10.md`), `v1.0.5` фикс краша геймпада
(1d2291e, `2026-11-09.md`), `v1.0.4` геймпад/WASD/иконка (b3b8896).
- Иконка — PNG в пяти плотностях: APK вырос 53659 → 222545 б. Если размер
  критичен, оставить `mipmap-xxhdpi`/`xxxhdpi`, остальное Android отмасштабирует.
- APK локально не собрать (нет aapt2/zipalign/apksigner/ANDROID_JAR) — собирает CI.

## CI: что ломалось (проверено на живых раннерах)
0. `qemu-user-static` теперь **виртуальный пакет** на раннере → `apt-get install`
   падает «no installation candidate» ДО тестов. Ставим с фолбэками
   (`|| qemu-user-binfmt || qemu-user`) + шаг «Resolve qemu binary» пишет `QEMU=`
   в `$GITHUB_ENV` (на случай только динамического `qemu-aarch64`).
1. `android-actions/setup-android@v3` падает всегда: `sdkmanager tools` → пакет удалён Google.
   Экшен убран; SDK на раннере уже есть, sdkmanager находится через
   `ls -d "$ANDROID_HOME"/cmdline-tools/*/bin/sdkmanager | tail -1`.
2. Шаблон `build/snake-*.apk` матчил промежуточный `snake-aligned.apk` → два файла →
   `basename: extra operand`, мусорное имя игры, `400 unknown game` от воркера,
   и промежуточный файл в ассетах релиза. Промежуточный переименован в `aligned.apk`,
   имя APK задаётся явно, релиз использует `gh release upload --clobber` при существующем теге.
   **Не глобить `snake-*.apk`.**
3. Проверка подписи: SHA-256 сертификата = `289d0545d0b4bbea84caa391fe6b7d53377ab5a46b1436247ca9234b178bcc36`
   (ключ в секретах `KEYSTORE_BASE64`). Обновления поверх работают только при том же ключе.
