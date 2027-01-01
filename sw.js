// PDF67頁頁順 — 離線支援
// 每次更新網站時，改掉下面的版本字串，使用者下次開啟就會拿到新版。
const VERSION = 'pdf67-v6.1-2027-01-01-2210';
const SHELL = ['./', './index.html', './manifest.webmanifest', './THIRD-PARTY-LICENSES.txt', './favicon.ico', './icon-16.png', './icon-24.png', './icon-32.png', './icon-48.png', './icon-64.png', './icon-128.png', './icon-256.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const LIB_CACHE = 'pdf67-libs-3';   // CDN 上的元件網址都有固定版本號，下載一次即可長期使用
const SHARED = 'pdf67-shared';   // 從手機「分享」收到的檔案，暫存到工具讀取為止
const CDN = /(^|\.)(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== LIB_CACHE && k !== SHARED).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  // 從其他 App「分享」過來的檔案：只存在這台裝置，不會上傳
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share-target')) { e.respondWith(receiveShare(req)); return; }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 離線版 zip 與版本資訊：直接上網拿，不存快取
  if (url.origin === self.location.origin && /\.zip$|version\.json$/.test(url.pathname)) return;

  // 工具本身：有網路就拿最新版，沒網路才用快取
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req)
        .then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then(m => m || caches.match('./index.html')))
    );
    return;
  }

  // 程式元件（pdf.js、pdf-lib、OCR 等）：先用快取
  if (CDN.test(url.hostname)) {
    e.respondWith(caches.open(LIB_CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
  }
});

async function receiveShare(req) {
  try {
    const files = (await req.formData()).getAll('files').filter(f => f && typeof f !== 'string' && f.size);
    await caches.delete(SHARED);
    const c = await caches.open(SHARED);
    await Promise.all(files.map((f, i) => c.put(`./shared-file/${String(i).padStart(3, '0')}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || '') } }))));
  } catch (err) { console.error(err); }
  return Response.redirect('./?shared=1', 303);
}
