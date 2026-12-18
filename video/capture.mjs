// High-definition capture of the demo: CDP screencast frames (Retina 2x) + the page's own audio + a timeline of events.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "fs";

const OUT = process.argv[2];
mkdirSync(`${OUT}/frames`, { recursive: true });

const tapAudio = () => {
  const orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode) {
      const ctx = dest.context;
      if (!ctx.__tap) {
        const tap = ctx.createMediaStreamDestination();
        const rec = new MediaRecorder(tap.stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 160000 });
        const chunks = [];
        rec.ondataavailable = (e) => chunks.push(e.data);
        rec.start(250);
        ctx.__tap = tap;
        window.__audio = { rec, chunks, start: Date.now() };
      }
      orig.call(this, ctx.__tap);
    }
    return orig.call(this, dest, ...rest);
  };
};

const browser = await chromium.launch({ headless: false, args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio", "--window-position=-4000,0"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await context.addInitScript(tapAudio);
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

const frames = [];
const writes = [];
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  const i = frames.length;
  frames.push(metadata.timestamp);
  writes.push(Promise.resolve(writeFileSync(`${OUT}/frames/${String(i).padStart(6, "0")}.jpg`, Buffer.from(data, "base64"))));
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});

const events = [];
const t0 = Date.now() / 1000;
const mark = (name) => events.push({ name, t: Date.now() / 1000 - t0 });
const pause = (ms) => page.waitForTimeout(ms);

await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 2880, maxHeight: 1800, everyNthFrame: 1 });
await page.goto("http://localhost:4173/");
mark("home");
await pause(4000);
await page.getByRole("button", { name: "Start the demo" }).click();
mark("report");
await pause(7500);
await page.getByRole("button", { name: "Call Robert" }).click();
mark("call");
await pause(3000);
await page.getByRole("button", { name: "Pick up" }).click();
mark("pickup");

// One event per new turn in the conversation, to cut the call precisely.
let turns = 0;
const poll = setInterval(async () => {
  const n = await page.locator("section").first().locator("p.font-mono.uppercase").count().catch(() => turns);
  if (n > turns) {
    for (let k = turns; k < n; k++) mark(`turn${k}`);
    turns = n;
  }
}, 100);
await page.getByRole("button", { name: /Call ended/ }).waitFor({ timeout: 180000 });
clearInterval(poll);
mark("ended");
await pause(3500);
await page.getByRole("button", { name: /Call ended/ }).click();
mark("actions");
await pause(3500);
await page.getByRole("button", { name: "Send by text" }).click();
mark("sms");
await pause(1500);
await page.getByRole("button", { name: /Mon 18 Dec/ }).click();
await pause(600);
await page.getByRole("button", { name: "Book this slot" }).click();
mark("booked");
await pause(2500);
await page.getByRole("button", { name: "Analytics" }).click();
mark("analytics");
await pause(5000);
await page.mouse.wheel(0, 700);
mark("analytics_scroll");
await pause(4000);
mark("end");

const { audio, audioStart } = await page.evaluate(async () => {
  const a = window.__audio;
  await new Promise((r) => { a.rec.onstop = r; a.rec.stop(); });
  const buf = await new Blob(a.chunks).arrayBuffer();
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return { audio: btoa(s), audioStart: a.start };
});
await cdp.send("Page.stopScreencast");
await Promise.all(writes);
writeFileSync(`${OUT}/audio.webm`, Buffer.from(audio, "base64"));
writeFileSync(`${OUT}/timeline.json`, JSON.stringify({ t0, audioStart: audioStart / 1000 - t0, frames: frames.map((f) => f - t0), events }, null, 1));
await browser.close();
console.log(frames.length, "frames;", events.map((e) => `${e.name}@${e.t.toFixed(1)}`).join(" "));
