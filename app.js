// The web edition saves the story first. Speech is a separate, optional download.
const QuestApp = (() => {
  const web = location.protocol === 'https:' || location.protocol === 'http:';
  const base = new URL('./', location.href).href;
  const prefix = 'polish-quest:' + base + ':';
  const cacheName = prefix + 'voice:' + questRelease.voiceId;
  const total = questRelease.voice.reduce((n,entry)=>n+entry.bytes,0);
  const size = (total / 1e6).toFixed(1) + ' MB';
  let ready = false, speechReady = false, installPrompt, saving = null;
  let status = 'Saving the story for offline play…';
  let detail = '';

  async function voiceCache() {
    try { return await caches.open(cacheName); }
    catch { return null; }
  }
  function draw() {
    const area = document.getElementById('offline');
    if (!area) return;
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const instructions = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      ? 'In Safari, use Share → Add to Home Screen.'
      : 'Use Install app or Add to Home screen in your browser menu.';
    const text = ready
      ? (speechReady ? 'Ready offline, including speech.' : 'Ready offline for typing and listening.')
      : status;
    area.innerHTML = '<h3>Offline play</h3><p role="status">' + text + '</p>' +
      (!speechReady ? '<button id="save-voice" class="text-button"' + (saving ? ' disabled' : '') + '>' +
        (saving ? 'Saving speech…' : 'Save speech for offline play · '+size) + '</button>' : '') +
      (detail ? '<p role="status">'+detail+'</p>' : '') +
      (standalone ? '' : installPrompt ? '<button class="text-button" id="install-app">Install Polish Quest</button>'
        : '<p>'+instructions+'</p>');
  }
  async function refresh() {
    if (!web) return;
    try {
      const keys = await caches.keys();
      ready = keys.includes(prefix+'app:'+questRelease.id) && !!navigator.serviceWorker?.controller;
      const voice = await voiceCache();
      const saved = voice ? (await voice.keys()).map(req=>req.url) : [];
      speechReady = questRelease.voice.every(v=>saved.includes(base+v.file));
    } catch { status = 'Offline storage unavailable in this browser.'; }
    draw();
  }

  // Read the binary once and transfer the same buffer to the recognition worker.
  // Cache completed downloads only. A full device can still play online.
  async function voiceFiles(signal, progress) {
    const cache = await voiceCache();
    const buffers = [];
    let received = 0, percent = -1;
    function count(n) {
      received += n;
      const next = Math.floor(received / total * 100);
      if (percent !== next) progress(next, size);
      percent = next;
    }
    for (const {file,bytes} of questRelease.voice) {
      const url = base + file;
      const hit = cache && await cache.match(url).catch(()=>null);
      if (hit) {
        const data = await hit.arrayBuffer();
        if (data.byteLength === bytes) {
          buffers.push(data);
          received += bytes;
          continue;
        }
      }
      count(0);
      const res = await fetch(url + '?v=' + questRelease.voiceId, {signal,cache:'no-store'});
      if (!res.ok) throw Error('download');
      const data = new Uint8Array(bytes);
      const reader = res.body.getReader();
      let offset = 0;
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        data.set(value, offset);
        offset += value.length;
        count(value.length);
      }
      if (offset !== bytes) throw Error('incomplete');
      if (cache) {
        await cache.put(url, new Response(data, {headers:{'Content-Type':res.headers.get('Content-Type') || 'application/octet-stream'}}))
          .catch(()=>{ detail = 'Insufficient offline storage. You can still speak while online.'; });
      }
      buffers.push(data.buffer);
    }
    await refresh();
    return buffers;
  }

  async function saveVoice() {
    if (saving) return;
    detail = '';
    saving = voiceFiles(undefined, percent => {
      detail = 'Saving speech · ' + percent + '%';
      draw();
    }).then(()=>{
      detail = speechReady ? '' : 'Speech could not be saved on this device.';
    }).catch(()=>{
      detail = 'Download interrupted. Connect to the internet and try again.';
    }).finally(()=>{ saving = null; draw(); });
    draw();
  }

  async function startUpdates({blocked, busy}) {
    try {
      const {watchUpdates} = await import('./updates.js');
      const updates = watchUpdates({
        blocked: () => saving ? 'Wait for speech to finish downloading.' : blocked(),
        busy
      });
      document.addEventListener('click', event => {
        const button = event.target.closest('#refresh-game');
        if (button) updates.refresh(button);
      });
      if (await updates.ready) return refresh();
    } catch { /* Keep typing and listening available without offline support. */ }
    status = 'Offline installation is unavailable here.';
    draw();
  }

  if (web) {
    window.addEventListener('beforeinstallprompt', e=>{
      e.preventDefault();
      installPrompt = e;
      draw();
    });
    window.addEventListener('appinstalled', ()=>{ installPrompt = null; draw(); });
    document.addEventListener('click', async e=>{
      if (e.target.closest('#save-voice')) saveVoice();
      if (e.target.closest('#install-app') && installPrompt) {
        const prompt = installPrompt;
        installPrompt = null;
        await prompt.prompt();
        draw();
      }
    });
    refresh();
  }
  return {web, draw, startUpdates, async loadSpeech(signal, progress) {
    if (saving) await saving;
    if (signal.aborted) throw Error('cancelled');
    return voiceFiles(signal, progress);
  }};
})();
