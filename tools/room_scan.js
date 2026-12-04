const https = require("https");

const API = "kernl-api.00msingh0911.workers.dev";
const IPS = ["188.114.97.0", "188.114.96.0"];
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const N = parseInt(process.argv[2] || "3000", 10);
const CONC = parseInt(process.argv[3] || "60", 10);
const agent = new https.Agent({ keepAlive: true, maxSockets: CONC });

function randCode() {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHA[Math.floor(Math.random() * 32)];
  return s;
}

function probe(code, i) {
  return new Promise((res) => {
    const r = https.request({
      host: IPS[i % 2], servername: API, port: 443,
      path: "/v1/sync?group=room:" + code, method: "GET", agent, rejectUnauthorized: false,
      headers: { Host: API, "X-Device-Id": "dev_scan01" },
    }, (resp) => {
      let d = "";
      resp.on("data", c => d += c);
      resp.on("end", () => {
        let j = null;
        try { j = JSON.parse(d); } catch {}
        res({ s: resp.statusCode, code, dev: j && j.devices ? j.devices.length : 0, cmd: j && j.commands ? j.commands.length : 0 });
      });
    });
    r.on("error", () => res({ s: 0, code, dev: 0, cmd: 0 }));
    r.setTimeout(10000, () => r.destroy());
    r.end();
  });
}

(async () => {
  let idx = 0;
  const live = [];
  const codes = {};
  let done = 0;

  async function worker(i) {
    while (idx < N) {
      idx++;
      const r = await probe(randCode(), i);
      done++;
      codes[r.s] = (codes[r.s] || 0) + 1;
      if (r.dev > 0 || r.cmd > 0) live.push(r);
    }
  }

  const t0 = Date.now();
  await Promise.all(Array.from({ length: CONC }, (_, i) => worker(i)));
  console.log(JSON.stringify({ scanned: done, secs: ((Date.now() - t0) / 1000).toFixed(1), status: codes, live }, null, 1));
})();
