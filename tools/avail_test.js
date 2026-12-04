const https = require("https");

const HOST = "mymusic-keys.00msingh0911.workers.dev";
const IPS = ["188.114.97.0", "188.114.96.0"];
const KEY = process.env.KERNL_KEY || "8EVW-7LTJ";
const AT = process.env.KERNL_TOKEN || "";
const agent = new https.Agent({ keepAlive: true, maxSockets: 64 });
let rr = 0;

function call(path, method, body) {
  return new Promise((res) => {
    const bl = body ? Buffer.byteLength(body) : 0;
    const headers = {
      Host: HOST,
      "Content-Type": "application/json",
      "X-Kernl-Release": "V1.0811",
      "X-Device-Id": "dev_avail01",
      Authorization: "Bearer " + KEY,
    };
    if (AT) headers["X-Liner-Token"] = AT;
    if (bl) headers["Content-Length"] = bl;
    const r = https.request({ host: IPS[rr++ % 2], servername: HOST, port: 443, path, method, agent, rejectUnauthorized: false, headers },
      (resp) => {
        let d = "";
        resp.on("data", c => d += c);
        resp.on("end", () => res({ s: resp.statusCode, t: d.slice(0, 90) }));
      });
    r.on("error", e => res({ s: 0, e: e.code }));
    r.setTimeout(15000, () => r.destroy());
    if (body) r.write(body);
    r.end();
  });
}

(async () => {
  const N = parseInt(process.argv[2] || "4000", 10);
  const CONC = parseInt(process.argv[3] || "64", 10);
  let started = 0;
  let done = 0;
  const codes = {};
  const body = "{}";

  function one() {
    started++;
    call("/v1/account/link", "POST", body).then((r) => {
      done++;
      codes[r.s] = (codes[r.s] || 0) + 1;
    });
  }

  const pump = setInterval(() => {
    while (started - done < CONC && started < N) one();
  }, 1);

  const probes = [];
  const probeTimer = setInterval(async () => { probes.push(await call("/v1/check", "POST", "{}")); }, 500);

  await new Promise((resolve) => {
    const iv = setInterval(() => {
      if (done >= N || (started >= N && done >= started)) {
        clearInterval(iv);
        clearInterval(pump);
        resolve();
      }
    }, 200);
  });

  clearInterval(probeTimer);
  await new Promise((r) => setTimeout(r, 500));

  const after = [];
  for (let i = 0; i < 5; i++) after.push(await call("/v1/check", "POST", "{}"));

  const cnt = (arr) => arr.reduce((a, r) => (a[r.s] = (a[r.s] || 0) + 1, a), {});
  console.log(JSON.stringify({
    flood: { sent: done, codes },
    duringProbes: { n: probes.length, codes: cnt(probes), sample: probes.slice(0, 4) },
    after: cnt(after),
  }, null, 1));
  process.exit(0);
})();
