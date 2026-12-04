# api

три отдельных бекенда. все на cloudflare. ниже полная разметка что я подтвердил
живыми запросами.

## 1. основной воркер

`https://kernl-api.00msingh0911.workers.dev`

### авторизация

```
POST /v1/auth/register
body  {email, password, username, accessKey}
resp  201 {accessToken, refreshToken} + профиль
      ключ биндится к аккаунту навсегда, повторно KEY_DENIED
      username обязателен, 3..30, только a-z 0-9 _
      400 INVALID_USERNAME если не дать
      400 INVALID_INPUT если пароль короче 8
```

```
POST /v1/auth/login
body  {email, password}
resp  200 {accessToken, refreshToken}
      401 INVALID_CREDENTIALS
      bcrypt прогоняется всегда, около 300 мс cpu на попытку
      лимит 10 попыток на ip, дальше 429
      x-forwarded-for игнорируется, подмена cf-connecting-ip дает 403 от cf
      email приводится к lower, массив в email тоже жует
```

```
POST /v1/auth/refresh   {refreshToken}   401 INVALID_REFRESH_TOKEN на мусор
POST /v1/auth/logout                     204
GET  /v1/auth/*                         405 для четырех существующих, 404 для остального
```

никакого сброса пароля, oauth, magic link, верификации почты, списка сессий нет.
этих путей физически не существует, я перебрал.

### профиль

```
GET  /v1/me
resp {id, email, username, displayName, avatarUrl, bio,
      isPublic, showActivity, showHistory, showLikedTracks,
      participateLeaderboards}

GET  /v1/users/{id}      профиль + email, лик
GET  /v1/users/search?q= всегда [], перечисление выключено
GET  /v1/users           404
```

id формат `usr_` + 18 символов base64url. случайные, перебрать нельзя.

### апдейты и установка

```
GET /v1/update/{platform}/file
header X-Access-Key: <key>
resp   зашифрованный билд, content-type application/octet-stream
       без ключа 403 KEY_INVALID
       пусто или мусор 401 UNAUTHORIZED
       платформа не из списка -> 404 Unknown platform
       лимита нет, range игнорируется, cache-control no-store
       HEAD 405, POST/PUT 405
```

platform: android, windows, linux, ios.

### присутствие и синк

```
POST /v1/presence/heartbeat
body  {platform, userId, username}
resp  204 мгновенно
      принимает ЛЮБОЙ userId, то есть можно врать за другого

GET  /v1/sync?group=<group>
resp  {now, devices:[], commands:[]}
      group = "room:ABC123" или "acct:usr_xxx"
      room: без авторизации отдает данные
      acct: без авторизации 401, с чужим jwt 403 NOT_YOUR_ACCOUNT

GET  /v1/sync/last
POST /v1/sync/command   {group, target, command}
POST /v1/sync/leave     {group}
```

команды живут недолго, тела больше примерно 100 кб отбиваются 413
PAYLOAD_TOO_LARGE. то есть сторадж бомба через синк не выйдет.

```
GET  /v1/explore/popular  {"items":[]}
```

## 2. кейсервер

`https://mymusic-keys.00msingh0911.workers.dev`

### обязательные заголовки

```
Authorization: Bearer <access key>
X-Liner-Token: <jwt аккаунта>
X-Device-Id: <что угодно>
X-Kernl-Release: V1.0811
```

нужны оба, ключ и токен. роль берется из записи ключа на сервере, не из токена.

### эндпоинты

```
GET  /v1/check
POST /v1/check
resp 200 {ok, role, label, messages:[], account:{email, linked,
          keyId, keyHint, keyRole, keyLabel}}
     403 {code:"update_required"} если версия ниже минимума
     404 {code:"not_found"} если версии нет в списке
     401/403 {code:"KEY_INVALID"} если ключ плохой
```

`/v1/check` это глобальный киллсвич. если они поднимут минимальную версию,
весь парк установок разом получит 403 и клиент сам себя выключит с текстом
что версия больше не работает. без нашего админа это недоступно, но механика
вот она.

```
GET  /v1/keys        403 "Normal keys cant see other keys."
POST /v1/keys        403 "Only admins can make keys."
                     на body null отдает 500 server, необработанное исключение

POST /v1/usage       принимает {listenMs, plays} любого вида
                     огромные, отрицательные, строки, все 200 {ok:true}
                     валидации ноль

POST /v1/account/link  линкует ключ к аккаунту, идемпотентный
                       тело игнорируется, отдает запись ключа как в check

POST /v1/messages/read {ids:[...]} 200 {ok:true}
```

## 3. сайтовый апи

`https://kernl.uk/api/*`

```
GET /api/health   открыт
{"ok":true,"database":true,"keyServer":true,
 "bot":{"reachable":true,"discordToken":true,"ownerConfigured":true}}
```

все остальное:

```
401 {"code":"UNAUTHORIZED","message":"Please sign in."}
```

куки `__Host-ka_at`, `__Host-ka_rt`, `__Host-ka_rm`, `__Host-ka_dev`, все
http-only secure same-site.

любой POST, с любого origin и referer:

```
403 {"code":"FORBIDDEN","message":"Refused."}
```

это либо turnstile либо csrf guard. csp строгий, `script-src self sha256...`,
`connect-src self`.

обходы которые не сработали: `x-original-url`, `x-rewrite-url`,
`x-forwarded-for`, `x-real-ip`, `x-forwarded-host`, `cf-connecting-ip`,
`x-admin`, `x-user-id`, нормализация `/api/health/../keys`, `..%2f`, `%2e`,
`//`, `%2f`, `%00`, uppercased пути. все 401.

## схема

```
            ┌──────────────┐
            │  клиент      │
            └──┬────────┬──┘
               │        │
   /v1/check   │        │  /v1/auth /v1/me /v1/update /v1/sync
               v        v
      ┌─────────────┐  ┌─────────────┐
      │ кейсервер   │  │ основной    │
      │ mymusic-keys│  │ kernl-api   │
      └──────┬──────┘  └──────┬──────┘
             │                │
             v                v
        ┌─────────────────────────┐
        │  d1 / kv в их аккаунте  │
        └─────────────────────────┘

      kernl.uk      -> spa + /api на куках
      kernl.uk/api  -> отдельный бекенд + discord бот
```
