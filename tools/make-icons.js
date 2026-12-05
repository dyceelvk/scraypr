const { chromium } = require("playwright");
const fs = require("fs");

const LOGO = fs.readFileSync("/home/user/scraypr/public/sportykit-logo.svg", "utf8")
  .replace(/^<\?xml[^>]*>/, "");

/** Full-bleed graphite square with the crimson mark inside the safe zone. */
function page(size, markScale) {
  const inner = Math.round(size * markScale);
  const pad = Math.round((size - inner) / 2);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;padding:0;background:#070B1E;}
    #tile{width:${size}px;height:${size}px;background:#070B1E;display:flex;align-items:center;justify-content:center;}
    #mark{width:${inner}px;height:${inner}px;margin:${pad}px;}
    #mark svg{width:100%;height:100%;display:block;}
  </style></head><body><div id="tile"><div id="mark">${LOGO}</div></div></body></html>`;
}

(async () => {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const jobs = [
    ["apple-touch-icon.png", 180, 0.66],
    ["icon-192.png", 192, 0.72],
    ["icon-512.png", 512, 0.72],
    ["icon-512-maskable.png", 512, 0.56],
    ["icon-180-maskable.png", 180, 0.56],
  ];
  for (const [name, size, scale] of jobs) {
    const ctx = await browser.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    await p.setContent(page(size, scale), { waitUntil: "load" });
    await p.waitForTimeout(120);
    const out = `/home/user/scraypr/public/icons/${name}`;
    await p.screenshot({ path: out, omitBackground: false, clip: { x: 0, y: 0, width: size, height: size } });
    console.log(name, size, fs.statSync(out).size, "bytes");
    await ctx.close();
  }
  await browser.close();
})();
