// Sonda do aluno para a medicao de RNFs (chamada por tests/nfr/measure.py).
//
// Abre a sala no Chrome com o player real do EduStream (hls.js) e, a cada quadro
// exibido (requestVideoFrameCallback), compara duas regioes da imagem: o minuto
// (canto superior esquerdo) e o segundo (canto inferior direito) desenhados pelo
// clockoverlay no transmissor. O instante em que a regiao muda, comparado com o
// relogio de parede que o transmissor gravou na imagem, da a latencia ponta a ponta.
// Tambem registra travamentos (evento "waiting"), quadros descartados e buffer.
//
// Uso: node player_latency.mjs <base> <email> <senha> <aula> <segundos> <saida.json>
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../front/package.json"));
const { chromium } = require("@playwright/test");

const [base, email, password, lessonId, seconds, out] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
  headless: true,
});
try {
  const context = await browser.newContext({
    baseURL: base,
    viewport: { width: 1440, height: 1000 },
  });
  const login = await context.request.post("/api/auth/login", {
    data: { email, password },
  });
  if (!login.ok()) throw new Error(`login falhou: ${login.status()}`);
  const page = await context.newPage();
  const opened = Date.now();
  await page.goto(`/#/aula/${lessonId}`);
  await page.waitForFunction(
    () => {
      const v = document.querySelector("video");
      return v && v.currentTime > 0 && !v.paused && v.readyState >= 3;
    },
    null,
    { timeout: 60000 },
  );
  const firstFrame = Date.now();

  await page.evaluate(() => {
    const v = document.querySelector("video");
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    // Regioes em coordenadas 320x180 (quadro 1280x720 reduzido 4x).
    const regions = { minute: [12, 26, 100, 64], second: [206, 92, 102, 60] };
    const previous = {};
    const lastEvent = {};
    const nfr = (window.__nfr = {
      events: [],
      frames: 0,
      waiting: 0,
      stalledMs: 0,
      buffer: [],
    });
    let waitStart = null;
    v.addEventListener("waiting", () => {
      nfr.waiting++;
      waitStart = performance.now();
    });
    v.addEventListener("playing", () => {
      if (waitStart !== null) nfr.stalledMs += performance.now() - waitStart;
      waitStart = null;
    });
    setInterval(() => {
      const b = v.buffered;
      if (b.length)
        nfr.buffer.push({
          wall: Date.now(),
          ahead: b.end(b.length - 1) - v.currentTime,
        });
    }, 1000);
    const tick = (now, meta) => {
      g.drawImage(v, 0, 0, canvas.width, canvas.height);
      const wall = performance.timeOrigin + (meta.expectedDisplayTime ?? now);
      for (const [name, [x, y, w, h]] of Object.entries(regions)) {
        const data = g.getImageData(x, y, w, h).data;
        const bits = new Uint8Array(w * h);
        for (let i = 0; i < bits.length; i++) bits[i] = data[i * 4] > 128 ? 1 : 0;
        const before = previous[name];
        if (before) {
          let diff = 0;
          for (let i = 0; i < bits.length; i++) diff += bits[i] !== before[i];
          // Mudanca de digito altera >5% da regiao; ruido de compressao fica abaixo.
          // Ignora reajustes do mesmo digito nos quadros seguintes (500 ms).
          if (diff > bits.length * 0.05 && !(wall - (lastEvent[name] ?? 0) < 500)) {
            nfr.events.push({ name, wall, diff: diff / bits.length });
            lastEvent[name] = wall;
          }
        }
        previous[name] = bits;
      }
      nfr.frames++;
      v.requestVideoFrameCallback(tick);
    };
    v.requestVideoFrameCallback(tick);
  });

  await page.waitForTimeout(Number(seconds) * 1000);
  const result = await page.evaluate(() => {
    const v = document.querySelector("video");
    const q = v.getVideoPlaybackQuality();
    return {
      ...window.__nfr,
      width: v.videoWidth,
      height: v.videoHeight,
      totalFrames: q.totalVideoFrames,
      droppedFrames: q.droppedVideoFrames,
    };
  });
  writeFileSync(
    out,
    JSON.stringify({ opened, firstFrame, seconds: Number(seconds), ...result }),
  );
} finally {
  await browser.close();
}
