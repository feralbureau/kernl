const https = require("https");

const HOST = "mymusic-keys.00msingh0911.workers.dev";
const IPS = ["188.114.97.0", "188.114.96.0"];
const KEY = process.env.KERNL_KEY || "8EVW-7LTJ";
const AT = process.env.KERNL_TOKEN || "";
let rr = 0;

function req(path, method = "GET", body = null, extra = {}) {
  return new Promise((res) => {
    const headers = {
      Host: HOST,
      "Content-Type": "application/json",
      Authorization: "Bearer " + KEY,
      "X-Device-Id": "dev_probe01",
      "X-Kernl-Release": "V1.0811",
      ...extra,
    };
    if (AT) headers["X-Liner-Token"] = AT;
    if (body) headers["Content-Length"] = Buffer.byteLength(body);
    const r = https.request({ host: IPS[rr++ % 2], servername: HOST, port: 443, path, method, rejectUnauthorized: false, headers },
      (resp) => {
        let d = "";
        resp.on("data", c => d += c);
        resp.on("end", () => res({ path, method, s: resp.statusCode, t: d.slice(0, 400) }));
      });
    r.on("error", e => res({ path, method, s: 0, e: e.code }));
    r.setTimeout(15000, () => r.destroy());
    if (body) r.write(body);
    r.end();
  });
}

(async () => {
  const out = {};

  out["check"] = await req("/v1/check", "GET");
  out["check v0"] = await req("/v1/check", "GET", null, { "X-Kernl-Release": "V0.0001" });
  out["check v9"] = await req("/v1/check", "GET", null, { "X-Kernl-Release": "V9.9999" });

  out["keys get"] = await req("/v1/keys");
  out["keys post"] = await req("/v1/keys", "POST", "{}");
  out["keys post null"] = await req("/v1/keys", "POST", "null");

  out["usage"] = await req("/v1/usage", "POST", JSON.stringify({ listenMs: 600000, plays: 1 }));
  out["usage huge"] = await req("/v1/usage", "POST", JSON.stringify({ listenMs: 999999999999, plays: 1000000 }));
  out["usage neg"] = await req("/v1/usage", "POST", JSON.stringify({ listenMs: -1, plays: -5 }));
  out["usage str"] = await req("/v1/usage", "POST", JSON.stringify({ listenMs: "x" }));

  out["link"] = await req("/v1/account/link", "POST", "{}");
  out["link role"] = await req("/v1/account/link", "POST", JSON.stringify({ role: "admin", keyRole: "admin" }));
  out["link again"] = await req("/v1/account/link", "POST", "{}");

  console.log(JSON.stringify(out, null, 1));
})();
