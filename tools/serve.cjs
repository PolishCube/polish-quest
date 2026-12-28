// Exercise the same subpath as GitHub Pages without serving tests, credentials or source archives.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const {questRelease} = require('node:vm').runInNewContext(
  fs.readFileSync(path.join(root,'release.js'),'utf8')+'\nself;', {self:{}});
const files = new Set([...questRelease.core,...questRelease.voice.map(v=>v.file),'sw.js','release.js']);
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png',
  '.ogg':'audio/ogg','.mp3':'audio/mpeg','.ttf':'font/ttf','.txt':'text/plain','.bin':'application/octet-stream'};
module.exports = () => http.createServer((req,res) => {
  const {pathname} = new URL(req.url,'http://localhost');
  const base = '/polish-quest/';
  if (['/',base.slice(0,-1)].includes(pathname)) return res.writeHead(302,{Location:base}).end();
  const file = pathname.slice(base.length) || 'index.html';
  if (!pathname.startsWith(base) || !files.has(file)) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type':types[path.extname(file)],'Cache-Control':'no-cache'});
  fs.createReadStream(path.join(root,file)).pipe(res);
});
if (require.main === module) module.exports().listen(8080,'127.0.0.1',()=>{
  console.log('Open http://127.0.0.1:8080/polish-quest/');
});
