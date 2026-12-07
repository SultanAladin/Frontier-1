import puppeteer from 'puppeteer-core';

const url = process.argv[2] || 'http://127.0.0.1:8000/';
const out = process.argv[3] || '/tmp/shot.png';
const waitMs = Number(process.argv[4] || 4000);

const browser = await puppeteer.launch({
  executablePath: '/tmp/chromium',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-gpu-sandbox',
    '--ignore-gpu-blocklist',
    '--window-size=1280,720',
  ],
  env: { ...process.env, LD_LIBRARY_PATH: '/tmp/nssstub' },
  protocolTimeout: 180000,
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
page.on('console', (m) => console.log('PAGE:', m.type(), m.text().slice(0, 400)));
page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 800)));
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
await new Promise((r) => setTimeout(r, waitMs));
const info = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  return {
    webgl2: !!gl,
    renderer: gl ? gl.getParameter(gl.RENDERER) : null,
    title: document.title,
    frames: window.__frameCount || 0,
  };
});
console.log('INFO', JSON.stringify(info));
await page.screenshot({ path: out });
await browser.close();
