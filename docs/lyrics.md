# lyrics

their backend does not serve lyrics

```
GET /v1/tracks/dQw4w9WgXcQ/lyrics
-> 404 {"code":"LYRICS_NOT_FOUND","message":"Lyrics come from LRCLIB in the app."}

GET /v1/tracks/dQw4w9WgXcQ
-> 404 {"code":"NOT_FOUND","message":"Songs are looked up in the app."}
```

that is their own server pointing at lrclib

## sources

```
lrclib       https://lrclib.net/api/search + /api/get
             header Lrclib-Client: kernl (personal music app)

lyricsplus   https://lyricsplus.binimum.org/v2/lyrics/get?title=&artist=&duration=&source=
             source Apple, NetEase, KuGou, YouTube Music

yt music     https://music.youtube.com/youtubei/v1/browse
             ANDROID_MUSIC 7.27.52, tab MUSIC_PAGE_TYPE_TRACK_LYRICS, timedLyricsData

genius       link out only, nothing scraped
```

all public, no key, no account

## resolver

```
Promise.allSettled([
  lrclib(track),
  ytMusic(trackId),
  lyricsplus apple,
  lyricsplus rich
])

score quality.total, word sync beats line sync beats plain
duration delta over 1.5s drops the score
tiebreak, provider polaris mono or binimum loses
top 2 kept, best first
miss cache in localStorage kernl:lyrics-misses, 259200000 ms, max 600 entries
```

## live check

```
curl "https://lrclib.net/api/get?track_name=Never%20Gonna%20Give%20You%20Up&artist_name=Rick%20Astley" -H "Lrclib-Client: kernl (personal music app)"

curl "https://lyricsplus.binimum.org/v2/lyrics/get?title=Never%20Gonna%20Give%20You%20Up&artist=Rick%20Astley&source=Apple"
```

both 200 with no auth

## trail

client still calls `/v1/tracks/{id}/lyrics` on their worker with a bearer token

```
original app   client -> own api /v1/tracks/{id}/lyrics -> server cache
kernl fork     client -> own api /v1/tracks/{id}/lyrics -> 404
                        -> lrclib + lyricsplus + yt music
```

endpoint does not exist on their backend, it 404s with a message
resolver, scoring, provider names and cache key are all client side and all still there
same as package.json author hkamori and app-update.yml owner CHANGE-ME
