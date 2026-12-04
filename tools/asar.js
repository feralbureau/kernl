const fs = require("fs");
const path = require("path");

const ASAR = process.argv[2];
const OUT = process.argv[3];
const FILTER = process.argv[4] || null;

if (!ASAR) {
  console.error("usage: node asar.js <app.asar> <outdir> [pathfilter|--list]");
  process.exit(1);
}

const fd = fs.openSync(ASAR, "r");
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const headerSize = head.readUInt32LE(12);
const hbuf = Buffer.alloc(headerSize);
fs.readSync(fd, hbuf, 0, headerSize, 16);
const root = JSON.parse(hbuf.toString("utf8"));
const baseOffset = 8 + headerSize;

const files = [];
function walk(node, prefix) {
  for (const [name, val] of Object.entries(node.files || {})) {
    const p = prefix ? prefix + "/" + name : name;
    if (val.files) walk(val, p);
    else if (val.link) files.push({ p, link: val.link });
    else files.push({ p, size: val.size, offset: Number(val.offset) });
  }
}
walk(root, "");

if (FILTER === "--list") {
  for (const f of files) console.log((f.size || 0) + "\t" + f.p);
  console.log("total " + files.length);
  process.exit(0);
}
if (!OUT) {
  console.error("outdir required");
  process.exit(1);
}

let n = 0;
for (const f of files) {
  if (FILTER && !f.p.includes(FILTER)) continue;
  const dest = path.join(OUT, f.p.replace(/[\\/]/g, path.sep));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (f.link) {
    try { fs.symlinkSync(f.link, dest); } catch {}
    continue;
  }
  if (f.size > 50 * 1024 * 1024) continue;
  const buf = Buffer.alloc(f.size);
  fs.readSync(fd, buf, 0, f.size, baseOffset + f.offset);
  fs.writeFileSync(dest, buf);
  n++;
}
fs.closeSync(fd);
console.log("extracted " + n + " files to " + OUT);
