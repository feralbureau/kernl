# recon

## ассеты

| ассет | тип | заметки |
|---|---|---|
| kernl.uk | cloudflare pages + proxy | 59 kb spa, gsap, никакой серверной логики |
| kernl-api.00msingh0911.workers.dev | cloudflare worker | основной бекенд, json |
| mymusic-keys.00msingh0911.workers.dev | cloudflare worker | кейсервер, гейт |
| kernl.uk/api/* | отдельный бекенд на куках | discord бот рядом |
| kernl.uk/downloads/* | статика | установщики, не само приложение |
| discord.gg/2fYDv65uzr | discord | выдача ключей |
| discord.gg/EtE8CzZZtV | discord | второй инвайт, из бинаря |

## dns и хостинг

```
ns        maeve.ns.cloudflare.com, cory.ns.cloudflare.com
registrar nominet (.uk)
edge      cloudflare, cf-ray на каждом ответе
anycast   188.114.96.0 / 188.114.97.0
```

оба воркера на одном аккаунте `00msingh0911`. сабдомены из ct: только
kernl.uk и www.kernl.uk. pages.dev деплоев не нашел, `_worker.js` не отдается.

## что нашлось лишнего

`GET https://kernl.uk/api/health` открыт без авторизации и сливает архитектуру:

```json
{"ok":true,"database":true,"keyServer":true,
 "bot":{"reachable":true,"discordToken":true,"ownerConfigured":true}}
```

отсюда понятно что у них есть discord бот с живым токеном и настроенным owner.
сам бот наружу не смотрит, эндпоинта не нашел.

через `/v1/account/link` светится запись ключа:

```json
{"ok":true,"role":"normal","label":"Discord: lifemarried #1",
 "account":{"email":"...","linked":true,
            "keyId":"abcbd440-1bdb-4fd0-8a17-3432a7963b65",
            "keyHint":"7LTJ","keyRole":"normal","keyLabel":"Discord: lifemarried #1"}}
```

то есть видно discord хендл владельца ключа, uuid ключа, и что роль normal.

## робots и прочее

robots.txt закрывает /tests/ /backups/ /review/ /tools/. все четыре отдают 404,
ничего не утекло.

## сборка

`kernl-windows-setup.exe` это nsis, внутри tauri приложение `kernl.exe` 18.5 мб,
распаковывается через 7z. ищем строки, там видно:

```
https://kernl-api.00msingh0911.workers.dev/v1/update/windows
X-Access-Key
updater:set-access-key
updater:check-for-updates
discord:get-status
potoken:mint
https://kernl-signin.invalid/p/
```

`kernl-linux.AppImage` это electron. `resources/app.asar` 257 мб, внутри vite
бандл и весь node_modules. main процесс `dist-electron/main.js` 1.5 мб,
обфусцирован javascript obfuscator. распаковывается `tools/asar.mjs`.

package.json из линуксовой сборки:

```json
{"name":"@liner/client","version":"1.0.811","type":"module",
 "description":"kernl music player",
 "author":{"name":"hkamori","email":"CHANGE-ME@example.com"}}
```

и `resources/app-update.yml`:

```yaml
owner: CHANGE-ME
repo: desktop
provider: github
updaterCacheDirName: '@linerclient-updater'
```

это их косяк с ребрендингом. они взяли форк и не тронули манифесты.

## контракт клиента

основное из `accessStore`:

```
ACCESS_URL = https://mymusic-keys.00msingh0911.workers.dev
version    = 1.0811
release    = V1.0811
headers    = Authorization Bearer <key>, X-Device-Id, X-Kernl-Release, X-Liner-Token
```

логика проверки: `/v1/check`, если `preflight` в ответе то бросает signed_out,
если 401 или 403 то статус denied и плеер ставится на паузу.

из рендера, комната:

```js
Cm = 'liner:room'
Em() -> crypto.getRandomValues(6) маппится в алфавит из 32 символов
joinRoom: чистит ввод до [^A-Z0-9], минимум 4 символа
leaveRoom: POST /v1/sync/leave body {group: 'room:'+code}
```

из main процесса, ota:

```
updaterUrl       = LINER_UPDATER_URL или из конфига
publicKeyHex     = LINER_UPDATER_PUBLIC_KEY или встроенный
скачивает zip, считает sha256, потом ed25519 verify
кладет в userData/bundles, грузит index.html оттуда на следующем старте
```

подпись проверяется реально, `crypto.verify` с публичным ключом из spki. то есть
подменить бандл без приватного ключа нельзя. это единственное место где они
сделали все правильно.
