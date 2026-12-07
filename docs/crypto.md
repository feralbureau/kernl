# crypto

## payload format

all four builds are served in the same container. i took the java class
`KernlCrypt` out of the apk and rewrote it in node.

```
offset  size  what
0       8     KERNLIPA
8       1     version, 2 = chunked gcm
9       12    base nonce
21      ...   body, chunks
```

`chunkLen` is not a separate field, it sits in the last 4 bytes of the base nonce,
so `header[17..20]` as le32. the same value goes into the nonce.

```
chunk = chunkLen bytes ciphertext + 16 byte tag
nonce = base[0..7] ++ be32(index)
aad   = one byte, 1 if the chunk is last, else 0
```

the last chunk is short, thats why aad exists, to tell the end apart.

check: `blob[0..8] == KERNLIPA`. if not, its not their container.
version 1 was different, ios is still on version 1, so that one is not opened.

## the key

the key is not sent over the network and not derived from the access key. it sits
in the client as two byte arrays, and the master key is the xor.

```
A = 66d1409c27bf11565cca6ca13ef3ca50f22e792013dea410eae709ac73aa4b90
B = 211cee45d3322b6e357b71cf6b8b75eb7ab143f596d0cfd5e33d0de9493267e0

KEY = 47cdaed9f48d3a3869b11d6e5578bfbb889f3ad5850e6bc509da04453a982c70
```

32 bytes, aes-256-gcm. static, shared across all builds and all clients.

that means:

```
one build -> key -> every build
you dont need an access key to decrypt, only to download
the key cannot be rotated without breaking every installed client
```

## how to verify

```
node tools/decrypt.js enc-android.bin out-android.apk
node tools/decrypt.js enc-linux.bin out-linux.AppImage
node tools/decrypt.js enc-windows.bin out-windows.exe
```

the script prints the key, version, chunkLen and the first bytes after decryption.
the apk should start with `PK`, the exe with `MZ`, the appimage with `\x7fELF`.

## what this actually means

its not encryption, its obfuscation with extra steps. aes-gcm is fine on its own,
but a static key inside the client turns it into a lock with the key already in
the keyhole.

their claim implies the build cannot be obtained without access. in reality you
need one download, once, and after that no key is needed at all, not for
decryption, not for repacking.

and the main bit, this is not a bug that gets patched. the key is already in the
hands of every installed client. changing it breaks updates for everyone.
