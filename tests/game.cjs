// Run with Node and Playwright. A temporary Chrome profile and a synthetic input stream
// keep tests independent of saved games and physical recording devices.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const fs = require('node:fs');
const { chromium, webkit, devices } = require('playwright');
const root = path.resolve(__dirname, '..');
const output = path.join(__dirname, 'bin');
const words = ['chleb', 'jablko', 'woda', 'klucz', 'otworz'];
const flag = name => process.argv.includes('--' + name);
const pictures = flag('pictures');
const live = process.argv.find(s=>s.startsWith('https://'));
const web = flag('web') || live;

async function run() {
  let server;
  if (web && !live) {
    server = require('../tools/serve.cjs')();
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  }
  const url = live || (web ? 'http://127.0.0.1:'+server.address().port+'/polish-quest/' :
    pathToFileURL(path.join(root,'index.html')).href);
  // A fresh regular profile supports Chrome's install checks. Incognito cannot install apps.
  const browser = await (flag('webkit') ? webkit : chromium).launchPersistentContext('',{
    ...(flag('webkit') ? {} : {channel:'chrome'}),
    ...(web ? devices['Pixel 7'] : {viewport:{width:1440,height:900}}),
    reducedMotion:'reduce'
  });
  try {
    const page = browser.pages()[0] || await browser.newPage();
    const errors = [];
    page.on('pageerror', e => {errors.push(e.message); console.error(e.message);});
    page.on('console', m => {if (m.type() === 'error') console.error(m.text().slice(0,270));});
    page.on('request', r => {if (/^https?:/.test(r.url()) && !r.url().startsWith(url)) errors.push('External request ' + r.url());});
    page.setDefaultTimeout(9500);
    await page.addInitScript(() => {
      window.denied = true;
      const devices = navigator.mediaDevices || {};
      if (!navigator.mediaDevices) Object.defineProperty(navigator,'mediaDevices',{value:devices});
      Object.defineProperty(devices, 'getUserMedia', {configurable:true, value:async () => {
        if (window.denied) throw new DOMException('No permission', 'NotAllowedError');
        const context = window.testSource ??= new AudioContext();
        await context.resume();
        const dest = context.createMediaStreamDestination();
        window.testDest = dest;
        return dest.stream;
      }});
    });
    await page.goto(url,{timeout:60000});
    const $ = s => page.locator(s);
    const click = s => $(s).click();
    async function capture(name, width, height) {
      if (width) await page.setViewportSize({width,height});
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(img => img.decode()));
      });
      if (pictures) await page.screenshot({path:path.join(output,name+'.png'),scale:'css'});
      // The decorative ribbon tails deliberately extend beyond the banner. Measure its text and controls.
      const overflow = await page.evaluate(() => [...document.querySelectorAll('#game button, #place, #goal, #answer, #typed, #story, #invitation')].filter(el => {
        const b=el.getBoundingClientRect();
        return b.x<0 || b.y<0 || b.right>innerWidth+1 || b.bottom>innerHeight+1 || el.scrollWidth>el.clientWidth+2;
      }).map(el=>el.id||el.className));
      if (overflow.length) errors.push('Overflow in '+name+': '+overflow.join());
    }
    async function waitForAudio(scene) {
      await page.waitForFunction(name=>{
        const el=document.querySelector('#narration');
        return el.currentSrc.endsWith('/narration/'+name+'.mp3') && el.currentTime>0 && !el.paused && !el.muted && el.volume>0;
      },scene);
    }
    // WebKit can expose ended before dispatching the event that restores Listen.
    const waitForEnding = () => page.waitForFunction(()=>
      document.querySelector('#narration').ended && !document.querySelector('#read.reading'));
    async function checkLetter(auto) {
      if (!auto) await click('#read');
      await waitForAudio('letter');
      assert.equal(await $('#invitation').getAttribute('lang'),'en');
      assert.match(await $('#invitation').innerText(),/Can you keep a secret/);
      assert.equal(await $('#letter-body p').count(),3);
      await capture('letter-start',390,844);
      await $('#narration').evaluate(el=>{el.playbackRate=4;});
      await page.waitForSelector('#letter-body p:nth-child(2).spoken');
      assert.match(await $('#invitation').innerText(),/surprise Squirrel with a birthday picnic/);
      assert.match(await $('#invitation').innerText(),/old oak with the key/);
      await capture('letter-mid',390,844);
      await page.waitForSelector('#letter-body p:last-child.spoken');
      await waitForEnding();
      assert.equal(await $('#read').innerText(),'Listen');
      assert.equal(await $('#invitation .spoken').count(),0);
      assert.match(await $('#invitation').innerText(),/Umiesz dochować tajemnicy/);
      assert.match(await $('#invitation').innerText(),/z kluczem/);
      assert.ok(await $('#begin').isVisible());
      await capture('letter-after',320,568);
      await click('[data-lang="en"]');
      await $('#narration').evaluate(el=>{el.playbackRate=1;});
      console.log('Full letter through every paragraph, translation, and manual continuation passed.');
    }
    assert.ok(await $('#read').isVisible());
    await page.waitForFunction(()=>document.querySelector('#read.needs-tap') || document.querySelector('#narration').currentTime>0);
    const autoplay = await $('#read.reading').count() > 0;
    console.log('Opening playback:',autoplay ? 'automatic' : 'tap required');
    if (flag('narrate')) await checkLetter(autoplay);
    else if (autoplay) await click('#read');
    await capture('start');
    assert.match(await $('#invitation').innerText(),/surprise Squirrel with a birthday picnic/);
    assert.equal(await $('#speak').count(),0);
    assert.ok(await $('#letter').isHidden());
    assert.match(await $('#read').getAttribute('aria-label'),/Owl’s letter/);
    await click('#read');
    await waitForAudio('letter');
    await click('[data-lang="pl"]');
    assert.ok(await $('#narration').evaluate(el=>el.paused));
    assert.equal(await $('#invitation .spoken').count(),0);
    assert.match(await $('#invitation').innerText(),/Umiesz dochować tajemnicy/);
    await capture('letter-pl',390,844);
    await capture('letter-small-pl',320,568);
    await click('[data-lang="en"]');
    if (web) {
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:90000});
      assert.ok(await page.evaluate(()=>performance.getEntriesByType('resource').every(r=>!r.name.includes('polish.bin')&&!r.name.includes('vosk.js'))));
      assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL),url+'sw.js');
      if (!flag('webkit')) {
        const cdp = await page.context().newCDPSession(page);
        const result=await cdp.send('Page.getInstallabilityErrors');
        console.log('Installability:', result.installabilityErrors);
        assert.deepEqual(result.installabilityErrors, []);
      }
      await click('#settings');
      await page.waitForFunction(()=>document.querySelector('#offline').textContent.includes('Ready offline for typing'));
      await capture('web-offline');
      if (flag('save')) {
        await click('#save-voice');
        await page.waitForFunction(()=>document.querySelector('#offline').textContent.includes('including speech'),null,{timeout:120000});
      }
      await click('.close');
    }
    const sizes = [[1280,720],[1024,768],[820,1180],[430,932],[390,844],[360,640],[320,568],[844,390],[667,375],[568,320],[540,400]];
    for (const [w,h] of sizes) await capture('invitation'+w,w,h);
    // Enter the bakery while the opening is still playing.
    await click('#read');
    await waitForAudio('letter');
    await click('#begin');
    await waitForAudio('bakery');
    assert.equal(await $('#place').innerText(),'The Bakery');
    assert.match(await $('#story').innerText(),/One loaf/);
    await click('#read');
    assert.ok(await $('#narration').evaluate(el=>el.paused));
    for (const [w,h] of sizes) {
      await capture('screen'+w,w,h);
    }
    await page.setViewportSize(web ? {width:393,height:727} : {width:1366,height:768});
    async function checkPlan(n) {
      await click('#letter');
      assert.equal(await $('#plan li').count(),5);
      assert.equal(await $('#plan .checked').count(),n);
      assert.equal(await $('#plan [aria-current="step"]').count(),n===5 ? 0 : 1);
      await capture('plan'+n);
      await click('.close');
    }
    await checkPlan(0);
    console.log('Illustrations loaded, local Polish voice available:',await page.evaluate(()=>window.speechSynthesis?.getVoices().some(v=>v.localService && /^pl/i.test(v.lang))));
    await click('#read');
    await click('#speak');
    assert.ok(await $('#narration').evaluate(el=>el.paused));
    await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes(
      window.AudioContext ? 'blocked' : 'type your answer'),null,{timeout:web?120000:12000});
    // The rejection must leave typing available.
    await capture('permission');
    if (web) {
      const info=await page.evaluate(async ()=>{
        const result={};
        for (const name of await caches.keys()) {
          const cache=await caches.open(name);
          let bytes=0;
          for (const request of await cache.keys()) {
            bytes += (await (await cache.match(request)).arrayBuffer()).byteLength;
          }
          result[name]=bytes;
        }
        return result;
      });
      console.log('Offline bytes:',info);
      if (flag('online')) {
        console.log('Continuing with the origin available.');
      } else if (flag('webkit') && server) {
        // Playwright WebKit on Windows can reject even cached navigations in
        // offline mode. Cut the only origin instead and verify a cache miss.
        server.close();
        server.closeAllConnections();
      } else await page.context().setOffline(true);
      await page.reload({waitUntil:'load'});
      await page.waitForSelector('#speak');
      if (!flag('online')) assert.equal(await page.evaluate(async()=>{
        try {await fetch('./unavailable-probe.txt');return false;} catch {return true;}
      }),true);
      const range = await page.evaluate(async()=>{
        const r=await fetch('assets/voice/chleb.ogg',{headers:{Range:'bytes=0-1'}});
        return [r.status,(await r.arrayBuffer()).byteLength];
      });
      assert.deepEqual(range,[206,2]);
      assert.deepEqual(await page.evaluate(async()=>{
        const r=await fetch('assets/narration/door.mp3',{headers:{Range:'bytes=0-7'}});
        return [r.status,(await r.arrayBuffer()).byteLength];
      }),[206,8]);
      await click('#settings');
      await page.waitForFunction(()=>document.querySelector('#offline').textContent.includes('including speech'));
      await click('.close');
      if (!flag('online')) console.log('Origin unavailable. All following checks run offline.');
    }
    async function checkStory(scene, auto = true) {
      if (!flag('narrate')) return;
      if (!auto) await click('#read');
      await waitForAudio(scene);
      assert.equal(await $('#goal').getAttribute('lang'),'en',scene);
      const english=await $('#goal').innerText();
      assert.equal(await $('#read').innerText(),'Stop');
      await $('#narration').evaluate(el=>{el.playbackRate=4;});
      await page.waitForSelector('#goal[lang="pl"]');
      assert.notEqual(await $('#goal').innerText(),english,scene);
      assert.equal(await $('[data-lang="pl"]').getAttribute('aria-pressed'),'true');
      await waitForEnding();
      assert.equal(await $('#read').innerText(),'Listen');
      const saved=page.viewportSize();
      await capture(scene+'-pl',320,568);
      await capture(scene+'-pl-wide',667,375);
      await page.setViewportSize(saved);
      await click('#read');
      assert.equal(await $('#goal').innerText(),english);
      await click('[data-lang="pl"]');
      assert.ok(await $('#narration').evaluate(el=>el.paused));
      await click('[data-lang="en"]');
      console.log(scene,'English, Polish, replay and text controls passed.');
    }
    if (flag('narrate')) {
      await click('#letter');
      await click('[data-track="letter"]');
      await waitForAudio('letter');
      await $('#narration').evaluate(el=>{el.playbackRate=4;});
      await page.waitForSelector('#dialog-letter p.spoken');
      await capture('envelope-reading');
      await page.waitForSelector('#translation[open]');
      assert.match(await $('#translation').innerText(),/Umiesz dochować tajemnicy/);
      await click('[data-track="clues"]');
      await waitForAudio('clues');
      assert.match(await $('#clues').innerText(),/A loaf to share/);
      await $('#narration').evaluate(el=>{el.playbackRate=4;});
      await page.waitForSelector('#clues[lang="pl"]');
      assert.match(await $('#clues').innerText(),/Czerwone jabłko/);
      await capture('envelope-clues');
      await click('[data-track="letter"]');
      await waitForAudio('letter');
      assert.ok(await $('#clues').isHidden());
      await click('.close');
      await page.waitForFunction(()=>document.querySelector('#narration').paused);
      assert.equal(await $('#place').innerText(),'The Bakery');
      console.log('Envelope replay, separate bilingual picnic clues and close passed.');
      await click('#settings');
      await click('#auto-read');
      await click('.close');
      await page.reload();
      assert.ok(await $('#narration').evaluate(el=>el.paused && !el.currentSrc));
      await checkStory('bakery',false);
      await click('#settings');
      assert.equal(await $('#auto-read').isChecked(),false);
      await click('#auto-read');
      await click('.close');
      await click('#read');
      await click('#answer .speaker');
      assert.ok(await $('#narration').evaluate(el=>el.paused));
    }
    await click('#switch');
    await $('#typed').fill('bread');
    await checkPlan(0);
    assert.equal(await $('#typed').inputValue(),'bread');
    await $('#typed').press('Enter');
    assert.equal(await $('#next').count(),0);
    await capture('typed');
    for (let i=0;i<words.length;i++) {
      const reason = await $('#story').innerText();
      assert.ok(reason.length>10);
      await $('#typed').fill(i===0 ? 'Poproszę CHLEB!' : words[i]);
      await $('#typed').press('Enter');
      await $('#next').waitFor();
      await checkStory(['loaf','apple','water','key','opened'][i]);
      if(i===0) { await page.reload(); await $('#next').waitFor(); }
      assert.notEqual(await $('#story').innerText(),reason);
      await checkPlan(i+1);
      await capture('reward'+i);
      await click('#next');
      await checkStory(['orchard','spring','owl','door','birthday'][i]);
      await capture('scene'+(i+1));
      if(i===0) await click('#switch');
      if(i===3) {
        await capture('door-large-phone',412,915);
        await capture('door-phone',390,844);
        if(!web) await page.setViewportSize({width:1366,height:768});
      }
    }
    assert.equal(await $('.complete').count(),1);
    assert.equal(await $('#goal').innerText(),'Happy birthday, Squirrel!');
    assert.match(await $('#picture').getAttribute('src'),/birthday\.webp/);
    await capture('birthday-small',320,568);
    await capture('birthday-wide',844,390);
    await capture('birthday',393,727);
    await click('#wordbook');
    assert.equal(await $('li:not(.locked)').count(),5);
    await capture('book');
    if (flag('voice')) {
      for (let i=0;i<5;i++) {
        await click('li [data-voice="' + i + '"]');
        const clip = await $('li [data-voice="' + i + '"]').evaluate(button=>button.audio.src);
        assert.ok(clip.endsWith('/voice/'+words[i]+'.mp3'));
        await page.waitForFunction(()=>!document.querySelector('.playing'));
        const fallback = await $('#dialog-notice').isVisible();
        assert.ok(!fallback, 'Could not play word ' + i);
        console.log(words[i], fallback ? 'written pronunciation' : 'pronunciation played');
      }
    }
    await page.keyboard.press('Escape');
    await click('#challenge');
    const places = ['bakery','orchard','spring','owl','door'];
    const polish = ['chleb','jabłko','woda','klucz','otwórz'];
    for (const [i, place] of places.entries()) {
      await waitForAudio(place+'-intro');
      assert.ok(await $('#read').isVisible());
      assert.ok(await $('#hint').isVisible());
      assert.equal(await $('#answer strong').count(),0);
      const task = await $('#goal').innerText();
      assert.equal(await $('#story').getAttribute('lang'),'en');
      if (!i) {
        await click('#switch');
        await $('#typed').fill('c');
        await waitForAudio(place+'-intro');
        await $('#typed').clear();
      }
      if (flag('narrate')) {
        await $('#narration').evaluate(el=>{el.playbackRate=4;});
        await page.waitForSelector('#story[lang="pl"]');
        await waitForEnding();
      } else await click('[data-lang="pl"]');
      assert.equal(await $('#goal').innerText(),task);
      assert.equal(await $('#goal').getAttribute('lang'),'en');
      assert.ok(!(await $('#story').innerText()).toLowerCase().includes(polish[i]));
      await capture('memory-'+place,320,568);
      await click('#read');
      await waitForAudio(place+'-intro');
      if (!i) await checkPlan(0);
      await click('#hint');
      await waitForAudio(place);
      assert.equal(await $('#answer strong').innerText(),polish[i]);
      if (i < places.length-1) {
        await $('#typed').fill(words[i]);
        await $('#typed').press('Enter');
        await click('#next');
      }
    }
    console.log('All five memory arrivals, replay, typing and full readings after reveal passed.');
    await click('#settings');
    await click('#memory');
    await click('#sound');
    await capture('settings',375,667);
    await click('#restart');
    await click('#back');
    await click('#restart');
    await click('#confirm');
    if (flag('narrate')) await checkLetter(true);
    await page.setViewportSize(web ? {width:393,height:727} : {width:1280,height:800});
    await click('#begin');
    assert.equal(await $('#answer strong').innerText(),'chleb');
    console.log('Typed route, retry, save, dialogs, recall and reset passed.');
    if (flag('voice')) {
      await page.evaluate(()=>{window.denied=false;});
      async function sample(file) {
        const data=fs.readFileSync(file).toString('base64');
        await click('#speak');
        await page.waitForFunction(()=>document.querySelector('#notice').textContent.startsWith('Listening'),null,{timeout:35000});
        await page.evaluate(async data=>{
          const source = testSource.createBufferSource();
          source.buffer = await testSource.decodeAudioData(Uint8Array.from(atob(data), c=>c.charCodeAt(0)).buffer);
          source.connect(testDest);
          source.start(testSource.currentTime + .3);
        }, data);
        await page.waitForFunction(()=>!document.querySelector('#speak.active'));
        assert.ok(await page.evaluate(()=>testDest.stream.getTracks().every(t=>t.readyState==='ended')));
        console.log(path.basename(file),await $('#goal').innerText(),await $('#notice').textContent());
      }
      const clip = n=>path.join(root,'assets/voice',words[n]+'.ogg');
      await click('#speak');
      await page.waitForFunction(()=>document.querySelector('#notice').textContent.startsWith('Listening'),null,{timeout:35000});
      await click('#speak');
      await page.waitForFunction(()=>!document.querySelector('#speak.active'));
      assert.equal(await $('#next').count(),0,'Silence passed');
      await click('#speak');
      await page.waitForFunction(()=>document.querySelector('#notice').textContent.startsWith('Listening'));
      await click('#wordbook');
      assert.ok(await page.evaluate(()=>testDest.stream.getTracks().every(t=>t.readyState==='ended')));
      await page.keyboard.press('Escape');
      await sample(clip(2));
      assert.equal(await $('#next').count(),0);
      for (let i=0;i<4;i++) {
        await sample(clip(i));
        await $('#next').waitFor();
        await click('#next');
      }
      await sample(process.env.POLISH_OPEN_WAV || path.join(root,'assets/voice/otworz.mp3'));
      await $('#next').waitFor();
      await click('#next');
      assert.equal(await $('.complete').count(),1);
      await click('#again');
      await $('#begin').waitFor();
      await click('#wordbook');
      assert.equal(await $('li:not(.locked)').count(),5);
      await click('.close');
      console.log('Local microphone pipeline and release passed.');
    }
    // A saved game from before the invitation still resumes with the same reward.
    await page.evaluate(()=>localStorage.setItem('polish-quest-v1',JSON.stringify({index:2,won:true,learned:4})));
    await page.reload();
    assert.match(await $('#begin').innerText(),/Continue quest/);
    await click('#begin');
    assert.equal(await $('#next').innerText(),'Follow Fawn');
    await checkPlan(3);
    await click('#wordbook');
    assert.equal(await $('li:not(.locked)').count(),4);
    console.log('Invitation, picnic checklist, birthday and saved game upgrade passed.');
    assert.deepEqual(errors,[]);
    console.log('All checks passed.');
  } finally {await browser.close();server?.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
