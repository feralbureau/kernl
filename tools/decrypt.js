const fs = require("fs");
const crypto = require("crypto");

const A = Buffer.from("66d1409c27bf11565cca6ca13ef3ca50f22e792013dea410eae709ac73aa4b90", "hex");
const B = Buffer.from("211cee45d3322b6e357b71cf6b8b75eb7ab143f596d0cfd5e33d0de9493267e0", "hex");
const KEY = Buffer.alloc(32);
for (let i = 0; i < 32; i++) KEY[i] = A[i] ^ B[i];

function be32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0, 0);
  return b;
}

function decrypt(blob) {
  if (blob.subarray(0, 8).toString("latin1") !== "KERNLIPA") throw new Error("bad magic");
  const version = blob[8];
  const baseNonce = blob.subarray(9, 21);
  const chunkLen = blob.readUInt32LE(17);
  if (chunkLen <= 0 || chunkLen > 67108864) throw new Error("bad chunkLen " + chunkLen);
  const body = blob.subarray(21);
  const out = [];
  let off = 0;
  let idx = 0;
  const frame = chunkLen + 16;
  while (off < body.length) {
    const take = Math.min(frame, body.length - off);
    const isLast = take < frame;
    const ct = body.subarray(off, off + take);
    const nonce = Buffer.concat([baseNonce.subarray(0, 8), be32(idx)]);
    const aad = Buffer.from([isLast ? 1 : 0]);
    const d = crypto.createDecipheriv("aes-256-gcm", KEY, nonce);
    d.setAAD(aad);
    d.setAuthTag(ct.subarray(ct.length - 16));
    const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
    out.push(pt);
    off += take;
    idx++;
    if (isLast) break;
  }
  return { version, chunkLen, plaintext: Buffer.concat(out) };
}

const [inp, outp] = process.argv.slice(2);
if (!inp || !outp) {
  console.error("usage: node decrypt.js <in> <out>");
  process.exit(1);
}
const blob = fs.readFileSync(inp);
const r = decrypt(blob);
fs.writeFileSync(outp, r.plaintext);
console.log("key      = " + KEY.toString("hex"));
console.log("version  = " + r.version + "  chunkLen = " + r.chunkLen);
console.log("[+] " + inp + " -> " + outp + "  " + blob.length + " -> " + r.plaintext.length + " bytes");
console.log("magic    = " + r.plaintext.subarray(0, 4).toString("hex") + " (" + r.plaintext.subarray(0, 2).toString("latin1") + ")");
