# api

three separate backends. all on cloudflare. below is the full map of what i
confirmed with live requests.

## 1. main worker

`https://kernl-api.00msingh0911.workers.dev`

### auth

```
POST /v1/auth/register
body  {email, password, username, accessKey}
resp  201 {accessToken, refreshToken} + profile
      key binds to the account permanently, second time returns KEY_DENIED
      username is required, 3..30, only a-z 0-9 _
      400 INVALID_USERNAME if missing
      400 INVALID_INPUT if password is under 8
```

```
POST /v1/auth/login
body  {email, password}
resp  200 {accessToken, refreshToken}
      401 INVALID_CREDENTIALS
      bcrypt always runs, about 300 ms cpu per attempt
      limit is 10 attempts per ip, then 429
      x-forwarded-for is ignored, faking cf-connecting-ip gives 403 from cf
      email is lowercased, an array in email is also swallowed
```

```
POST /v1/auth/refresh   {refreshToken}   401 INVALID_REFRESH_TOKEN on garbage
POST /v1/auth/logout                     204
GET  /v1/auth/*                         405 for the four that exist, 404 for the rest
```

there is no password reset, no oauth, no magic link, no email verification, no
session list. those paths do not exist, i went through all of them.

### profile

```
GET  /v1/me
resp {id, email, username, displayName, avatarUrl, bio,
      isPublic, showActivity, showHistory, showLikedTracks,
      participateLeaderboards}

GET  /v1/users/{id}      profile + email, the leak
GET  /v1/users/search?q= always [], enumeration is off
GET  /v1/users           404
```

id format is `usr_` plus 18 base64url chars. random, not enumerable.

### updates and install

```
GET /v1/update/{platform}/file
header X-Access-Key: <key>
resp   encrypted build, content-type application/octet-stream
       no key 403 KEY_INVALID
       empty or garbage 401 UNAUTHORIZED
       platform not in the list -> 404 Unknown platform
       no rate limit, range ignored, cache-control no-store
       HEAD 405, POST/PUT 405
```

platform: android, windows, linux, ios.

### presence and sync

```
POST /v1/presence/heartbeat
body  {platform, userId, username}
resp  204 instantly
      accepts ANY userId, so you can fake presence for someone else

GET  /v1/sync?group=<group>
resp  {now, devices:[], commands:[]}
      group = "room:ABC123" or "acct:usr_xxx"
      room: returns data with no auth at all
      acct: 401 without auth, 403 NOT_YOUR_ACCOUNT with a foreign jwt

GET  /v1/sync/last
POST /v1/sync/command   {group, target, command}
POST /v1/sync/leave     {group}
```

commands are short lived, bodies over roughly 100 kb get 413 PAYLOAD_TOO_LARGE.
so a storage bomb through sync does not work.

```
GET /v1/explore/popular  {"items":[]}
```

## 2. keyserver

`https://mymusic-keys.00msingh0911.workers.dev`

### required headers

```
Authorization: Bearer <access key>
X-Liner-Token: <account jwt>
X-Device-Id: <anything>
X-Kernl-Release: V1.0811
```

both the key and the token are needed. the role comes from the key record on the
server, not from the token.

### endpoints

```
GET  /v1/check
POST /v1/check
resp 200 {ok, role, label, messages:[], account:{email, linked,
          keyId, keyHint, keyRole, keyLabel}}
     403 {code:"update_required"} if the version is below minimum
     404 {code:"not_found"} if the version is not in the list
     401/403 {code:"KEY_INVALID"} if the key is bad
```

`/v1/check` is a global kill switch. if they raise the minimum version, the whole
installed base gets 403 at once and the client disables itself with a message
that the version no longer works. without admin access it is out of reach, but
the mechanic is there.

```
GET  /v1/keys        403 "Normal keys cant see other keys."
POST /v1/keys        403 "Only admins can make keys."
                     body null gives 500 server, unhandled exception

POST /v1/usage       accepts {listenMs, plays} of any shape
                     huge, negative, strings, all 200 {ok:true}
                     zero validation

POST /v1/account/link  links key to account, idempotent
                       body ignored, returns the key record like check

POST /v1/messages/read {ids:[...]} 200 {ok:true}
```

## 3. site api

`https://kernl.uk/api/*`

```
GET /api/health   open
{"ok":true,"database":true,"keyServer":true,
 "bot":{"reachable":true,"discordToken":true,"ownerConfigured":true}}
```

everything else:

```
401 {"code":"UNAUTHORIZED","message":"Please sign in."}
```

cookies `__Host-ka_at`, `__Host-ka_rt`, `__Host-ka_rm`, `__Host-ka_dev`, all
http-only secure same-site.

any POST, from any origin and referer:

```
403 {"code":"FORBIDDEN","message":"Refused."}
```

thats either turnstile or a csrf guard. csp is strict, `script-src self sha256...`,
`connect-src self`.

bypasses that did not work: `x-original-url`, `x-rewrite-url`, `x-forwarded-for`,
`x-real-ip`, `x-forwarded-host`, `cf-connecting-ip`, `x-admin`, `x-user-id`,
normalization `/api/health/../keys`, `..%2f`, `%2e`, `//`, `%2f`, `%00`,
uppercased paths. all 401.

## diagram

```
            ┌──────────────┐
            │   client     │
            └──┬────────┬──┘
               │        │
   /v1/check   │        │  /v1/auth /v1/me /v1/update /v1/sync
               v        v
      ┌─────────────┐  ┌─────────────┐
      │  keyserver  │  │  main       │
      │ mymusic-keys│  │  kernl-api  │
      └──────┬──────┘  └──────┬──────┘
             │                │
             v                v
        ┌─────────────────────────┐
        │  d1 / kv in their acct  │
        └─────────────────────────┘

      kernl.uk      -> spa + /api on cookies
      kernl.uk/api  -> separate backend + discord bot
```
