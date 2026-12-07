# verdict

## summary

No RCE, no admin access, no account takeover, no database access was obtained.

The auth and session model is minimal. There is no real account entity, no
password reset, and user enumeration is disabled. Query handling is
parameterized. The rate limiter is active. JWTs carry no role claims; roles are
resolved server-side.

The failure is the DRM key in the client. It is static, it is in the shipped
build, and it cannot be rotated without breaking updates for the installed
fleet.

## issues

### 1. static AES key in the client (critical)

The key and decryptor are in the build. Recovered and published with three
decrypted releases. Paid gate is bypassed for anyone with the key: no account,
no Discord, no licence check. Key rotation is not viable — the key is embedded in
every installed client, and rotating it breaks the update path for the existing
fleet.

### 2. room command endpoint has no access control (medium)

`POST /v1/sync/command` accepts `{group, target, command}` and does not check
membership on the room. A known room code is sufficient. Room codes are 32^6
(~1.07e9) combinations, so this is limited to codes that are known or guessed.

### 3. keyserver returns 5xx under load (low)

The keyserver is the startup gate. Under load it degrades and returns 5xx into
client checks. It recovers on its own; a WAF is in front.

## not exploitable

```
volumetric DDoS         absorbed by cloudflare
DMCA / abuse            no effect
key brute force         32^8, oracle exists, search space not feasible
login brute force       10 attempts then 429
JWT forgery             signing secret not recovered
```

These are defaults from the framework and hosting, not hardening by the vendor.

## priority

1. The static AES key. This is the only finding that removes the paid gate and
   has no rotation fix. Everything else is narrow or recoverable.
