# verdict

## straight answer

i did not find a zero day that takes their infra down with one packet. i went at
everything exposed from outside and everything inside the binaries. there is no
rce, no admin, no account takeover, no database access.

thats not because i stopped. its because the backend is small and written
carefully. parameterized queries, a working rate limiter, a platform whitelist,
jwt with no holes, roles on the server instead of in the token, sync locked for
personal groups, user enumeration off, no password reset at all because there is
barely a real account entity to begin with.

the one place they really fucked up is the crypto in the client. and thats not a
bug in the code, its a decision they cannot reverse.

## what actually works

in order of strength.

### 1. publish the chain

```
key + decryptor + three decrypted builds
```

this is not a crack leak, its zeroing out the paid gate entirely. after that
anyone gets the app with no key, no account, no discord. and they cannot answer
with a key rotation because the key is baked into every installed client, and
rotating it breaks updates for everyone.

this is the only irreversible hit available.

### 2. targeted room intercept

`tools/sync_pwn.js <CODE> <command>` writes a command into a room with no auth.
works if the code is known. its a real broken access control, just narrow.

### 3. availability pressure

`tools/avail_test.js`. the keyserver is the startup gate, it degrades and some 5xx
bleeds into real client checks. self heals, waf on top. fine as an argument in a
report, useless as a weapon.

## what does not work and is not worth trying

```
volumetric ddos          cf eats it, you get banned
dmca and abuse reports   tried, dead
key brute force          32 to the 8, the oracle exists but the space is too big
login brute force        10 attempts then 429
jwt forgery              the secret is out of reach
```

## one line conclusion

their security is fine, their drm is not. they are not paying for security, they
are paying because the key cannot be rotated. thats the whole problem.

## what i would do in their place

do not rotate the key, too late. move decryption to the server, serve the build
already decrypted for a specific session, keep the key only on the backend. but
thats a client rewrite and a full reinstall for the whole fleet, so for the
current install base its already moot.
