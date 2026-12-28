// Serve successive releases to a real service worker in a disposable profile.
// The HTML marker lets us distinguish a changed cache from a changed page.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, webkit} = require('playwright');
const server = require('../tools/serve.cjs')();
const serve = server.listeners('request')[0];
const root = '/polish-quest/';
let release = 1, build = 1, broken = false;

server.removeListener('request',serve);
server.on('request',(req,res)=>{
  const file = new URL(req.url,'http://localhost').pathname.slice(root.length) || 'index.html';
  if (broken && file === 'game.css') return res.writeHead(503).end();
  if (!['index.html','release.js','app.js'].includes(file)) return serve(req,res);
  const source = fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  res.writeHead(200,{'Content-Type':file==='index.html'?'text/html':'text/javascript','Cache-Control':'max-age=600'});
  if (file === 'app.js') return res.end(source + '\nwindow.loadedCode = ' + build + ';');
  res.end(file==='index.html' ? source.replace('<body>', '<body data-build="'+build+'">') :
    source.replace(/"id": "[^"]+"/, '"id": "release-'+release+'"'));
});

async function run() {
  const browser = process.argv.includes('--webkit') ? await webkit.launch() : await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({hasTouch:true,viewport:{width:360,height:680},reducedMotion:'reduce'});
    const base = 'http://127.0.0.1:'+server.address().port+root;
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(25000);
    const waitForBuild = n=>page.waitForFunction(n=>
      document.body?.dataset.build === String(n) && window.loadedCode === n,n);
    const saves = ()=>page.evaluate(()=>({...localStorage}));
    const reconnect = ()=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
    const settings = ()=>page.tap('#settings');
    await page.goto(base);
    await waitForBuild(1);
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    assert.equal(await page.locator('#game-update').count(),0);
    await page.evaluate(async()=>{
      await caches.open('polish-quest:http://other.local/game/:kept');
      await caches.open('another-game:kept');
      localStorage.setItem('another-game','keep');
    });
    await page.tap('#settings');
    await page.tap('#auto-read');
    await page.tap('#save-voice');
    await page.getByText(/Ready offline, including speech/).waitFor();
    const voice = await page.evaluate(async()=> (await caches.keys()).find(k=>k.includes(':voice:')));
    await page.tap('.close');
    await page.tap('#begin');
    await page.tap('#switch');
    await page.fill('#typed','chleb');
    await page.press('#typed','Enter');
    await page.tap('#next');
    await page.fill('#typed','jab');
    assert.equal(JSON.parse((await saves())['polish-quest-v1']).learned,1);
    const before = await saves();
    release = build = 2;
    await reconnect();
    await page.locator('#game-update').waitFor();
    await page.getByText(/Finish your answer first/).waitFor();
    assert.equal(await page.inputValue('#typed'),'jab');
    await page.tap('#switch');
    await waitForBuild(2);
    assert.deepEqual(await saves(),before);
    const keys = await page.evaluate(()=>caches.keys());
    assert.ok(keys.includes('another-game:kept') && keys.includes('polish-quest:http://other.local/game/:kept'));
    assert.equal(keys.filter(k=>k.endsWith(':release-2')).length,1);
    assert.ok(!keys.some(k=>k.endsWith(':release-1')));
    await page.tap('#wordbook');
    assert.equal(await page.locator('li:not(.locked)').count(),1);
    await page.tap('.close');
    await page.tap('#settings');
    assert.equal(await page.isChecked('#auto-read'),false);
    await page.getByText(/Ready offline, including speech/).waitFor();
    assert.ok(await page.evaluate(async key=>(await (await caches.open(key)).keys()).length===2,voice));
    await page.tap('.close');
    console.log('PASS automatic update without losing progress or interrupting play');

    // A forced refresh replaces stale files even if the release ID is unchanged.
    await settings();
    build = 3;
    broken = true;
    await page.tap('#refresh-game');
    await page.getByText(/couldn.t refresh/i).waitFor();
    assert.equal(await page.evaluate(async()=> (await (await fetch('index.html')).text()).includes('data-build="2"')),true);
    assert.deepEqual(await saves(),before);
    broken = false;
    await page.tap('#refresh-game');
    await waitForBuild(3);
    assert.deepEqual(await saves(),before);
    console.log('PASS failed download preserves old files and retry repairs the offline copy');

    build = 4;
    await page.goto(base+'update.html');
    await waitForBuild(4);
    await page.waitForFunction(url=>location.href===url,base);
    assert.deepEqual(await saves(),before);
    await page.evaluate(()=>{ Storage.prototype.setItem = ()=>{throw new Error('full');}; });
    await page.tap('#settings');
    await page.tap('#sound');
    await page.tap('.close');
    release = build = 5;
    await reconnect();
    await page.locator('#game-update').getByText(/saving is unavailable/i).waitFor();
    await page.tap('#game-update button');
    assert.deepEqual(await saves(),before);
    assert.deepEqual(errors,[]);
    console.log('PASS recovery link and session-only save protection');
  } finally {await browser.close();}
}
server.listen(0,'127.0.0.1',()=>run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close()));
