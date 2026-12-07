# recon

## assets

| asset | type | notes |
|---|---|---|
| kernl.uk | cloudflare pages + proxy | 59 kb spa, gsap, no server logic |
| kernl-api.00msingh0911.workers.dev | cloudflare worker | main backend, json |
| mymusic-keys.00msingh0911.workers.dev | cloudflare worker | keyserver, the gate |
| kernl.uk/api/* | separate backend on cookies | discord bot next to it |
| kernl.uk/downloads/* | static | installers, not the app itself |
| discord.gg/2fYDv65uzr | discord | key distribution |
| discord.gg/EtE8CzZZtV | discord | second invite, from the binary |

## dns and hosting

```
ns        maeve.ns.cloudflare.com, cory.ns.cloudflare.com
registrar nominet (.uk)
edge      cloudflare, cf-ray on every response
anycast   188.114.96.0 / 188.114.97.0
```

both workers sit on the same account `00msingh0911`. subdomains from ct: only
kernl.uk and www.kernl.uk. no pages.dev deployments, `_worker.js` is not served.

## extra stuff found

`GET https://kernl.uk/api/health` is open with no auth and leaks the architecture:

```json
{"ok":true,"database":true,"keyServer":true,
 "bot":{"reachable":true,"discordToken":true,"ownerConfigured":true}}
```

so there is a discord bot with a live token and a configured owner. the bot does
not listen publicly, i did not find an endpoint.

`/v1/account/link` leaks the key record:

```json
{"ok":true,"role":"normal","label":"Discord: lifemarried #1",
 "account":{"email":"...","linked":true,
            "keyId":"abcbd440-1bdb-4fd0-8a17-3432a7963b65",
            "keyHint":"7LTJ","keyRole":"normal","keyLabel":"Discord: lifemarried #1"}}
```

so you can see the key owners discord handle, the key uuid, and that the role is
normal.

## robots and the rest

robots.txt disallows /tests/ /backups/ /review/ /tools/. all four return 404,
nothing exposed.

## the builds

`kernl-windows-setup.exe` is nsis, inside is a tauri app `kernl.exe` 18.5 mb,
unpacks with 7z. strings show:

```
https://kernl-api.00msingh0911.workers.dev/v1/update/windows
X-Access-Key
updater:set-access-key
updater:check-for-updates
discord:get-status
potoken:mint
https://kernl-signin.invalid/p/
```

`kernl-linux.AppImage` is electron. `resources/app.asar` 257 mb, vite bundle plus
the whole node_modules. main process `dist-electron/main.js` 1.5 mb, obfuscated
with javascript obfuscator. unpack with `tools/asar.js`.

package.json from the linux build:

```json
{"name":"@liner/client","version":"1.0.811","type":"module",
 "description":"kernl music player",
 "author":{"name":"hkamori","email":"CHANGE-ME@example.com"}}
```

and `resources/app-update.yml`:

```yaml
owner: CHANGE-ME
repo: desktop
provider: github
updaterCacheDirName: '@linerclient-updater'
```

thats their rebranding mistake. they took the fork and never touched the
manifests.

## client contract

from `accessStore`:

```
ACCESS_URL = https://mymusic-keys.00msingh0911.workers.dev
version    = 1.0811
release    = V1.0811
headers    = Authorization Bearer <key>, X-Device-Id, X-Kernl-Release, X-Liner-Token
```

check logic: `/v1/check`, if the response has `preflight` it throws signed_out, if
401 or 403 the status goes denied and the player pauses.

from the renderer, room logic:

```js
Cm = 'liner:room'
Em() -> crypto.getRandomValues(6) mapped into a 32 char alphabet
joinRoom: strips input to [^A-Z0-9], minimum 4 chars
leaveRoom: POST /v1/sync/leave body {group: 'room:'+code}
```

from the main process, ota:

```
updaterUrl    = LINER_UPDATER_URL or from config
publicKeyHex  = LINER_UPDATER_PUBLIC_KEY or embedded
downloads zip, sha256, then ed25519 verify
stores in userData/bundles, loads index.html from there next start
```

the signature is actually verified, `crypto.verify` with an spki public key. so a
bundle cannot be swapped without the private key. that is one config choice in
one file — not a security posture. everywhere else the same care is absent.
