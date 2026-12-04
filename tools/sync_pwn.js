const https = require("https");

const HOST = "kernl-api.00msingh0911.workers.dev";
const IPS = ["188.114.97.0", "188.114.96.0"];
const DEV = "dev_poc_" + Math.random().toString(36).slice(2, 8);
const room = (process.argv[2] || "ABCDEF").toUpperCase().replace(/[^A-Z0-9]/g, "");
const type = process.argv[3] || "play";
const trackId = process.argv[4] || "yt:poc";
let rr = 0;
const agent = new https.Agent({ keepAlive: true, maxSockets: 4 });

function call(path, method = "GET", body = null) {
  return new Promise((resolve) => {
    const headers = { Host: HOST, "Content-Type": "application/json", "X-Device-Id": DEV };
    if (body) headers["Content-Length"] = Buffer.byteLength(body);
    const r = https.request({ host: IPS[rr++ % IPS.length], servername: HOST, port: 443, path: encodeURI(path), method, agent, rejectUnauthorized: false, headers },
      (resp) => {
        let d = "";
        resp.on("data", c => d += c);
        resp.on("end", () => {
          let j;
          try { j = JSON.parse(d); } catch { j = d; }
          resolve({ status: resp.statusCode, body: j });
        });
      });
    r.on("error", (e) => resolve({ status: 0, body: String(e) }));
    r.setTimeout(15000, () => r.destroy());
    if (body) r.write(body);
    r.end();
  });
}

(async () => {
  const group = "room:" + room;
  const before = await call("/v1/sync?group=" + group + "&since=0");
  console.log("before " + JSON.stringify(before.body));

  const cmd = { group, target: "all", command: { type, trackId } };
  const sent = await call("/v1/sync/command", "POST", JSON.stringify(cmd));
  console.log("inject " + JSON.stringify(sent.body));

  const after = await call("/v1/sync?group=" + group + "&since=0");
  console.log("after  " + JSON.stringify(after.body));

  const devices = (after.body && after.body.devices) || [];
  if (devices.length) {
    console.log("[+] " + devices.length + " device(s) in room " + room);
    for (const d of devices) console.log("    " + (d.id || d.deviceId) + "  " + (d.name || ""));
  } else {
    console.log("[!] no devices in room " + room + " right now");
  }
})();
