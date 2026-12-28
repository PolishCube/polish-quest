importScripts('./release.js');

const root = self.registration.scope;
const prefix = 'polish-quest:' + root + ':';
const core = prefix + 'app:' + questRelease.id;
const speech = prefix + 'voice:' + questRelease.voiceId;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(core);
    // Do not block the first scene on the speech model. Only replace a complete release.
    await cache.addAll([...questRelease.core, 'release.js'].map(file =>
      new Request(new URL(file, root), {cache: 'no-cache'})));
    await self.skipWaiting();
  })());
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
    return range && /\.(ogg|mp3)$/.test(url.pathname) ? audioRange(hit, range) : hit;
  })());
});
