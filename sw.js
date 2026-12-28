importScripts('./release.js');

const root = self.registration.scope;
const prefix = 'polish-quest:' + root + ':';
const core = prefix + 'app:' + questRelease.id;
const speech = prefix + 'voice:' + questRelease.voiceId;

// addAll replaces the listed files in one batch. A failed request leaves
// the previous offline game intact, including during a manual refresh.
async function downloadGame() {
  const cache = await caches.open(core);
  await cache.addAll([...questRelease.core, 'release.js'].map(file =>
    new Request(new URL(file, self.registration.scope), {cache:'reload'})));
}

self.addEventListener('install', event => {
  event.waitUntil(downloadGame().then(() => self.skipWaiting()));
});

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'refresh-game' || !port || !event.source?.url?.startsWith(self.registration.scope)) return;
  event.waitUntil(downloadGame().then(
    () => port.postMessage('refreshed'),
    () => port.postMessage('failed')
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== core && name !== speech) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function audioRange(response, range) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  if (!match || !(match[1] || match[2])) return response;
  const file = await response.blob();
  const first = match[1] ? Number(match[1]) : Math.max(0, file.size - Number(match[2]));
  const last = match[1] && match[2] ? Math.min(file.size-1, Number(match[2])) : file.size-1;
  if (first > last) return new Response(null, {status:416, headers:{'Content-Range':'bytes */'+file.size}});
  return new Response(file.slice(first,last+1), {status:206, headers:{
    'Content-Type': file.type || 'audio/ogg',
    'Content-Length': String(last-first+1),
    'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes '+first+'-'+last+'/'+file.size
  }});
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(root)) return;
  const url = new URL(req.url);
  url.search = '';
  if (url.href === root) url.pathname += 'index.html';
  // The speech loader manages its own cache, including download progress and cancellation.
  if (!questRelease.core.includes(url.href.slice(root.length)) && url.href !== root+'release.js') return;
  event.respondWith((async () => {
    const hit = await (await caches.open(core)).match(url);
    if (!hit) return fetch(req);
    const range = req.headers.get('Range');
    if (range && /\.(ogg|mp3)$/.test(url.pathname)) return audioRange(hit, range);
    // Cache Storage owns the offline copy. Prevent a second copy in the
    // browser's memory cache from outliving a same-version repair.
    const headers = new Headers(hit.headers);
    headers.set('Cache-Control', 'no-store');
    if (headers.has('Content-Encoding')) {
      headers.delete('Content-Encoding');
      headers.delete('Content-Length');
    }
    return new Response(hit.body, {headers});
  })());
});
