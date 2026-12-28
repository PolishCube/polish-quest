// Repackage the unmodified Polish model and vosk-browser 0.0.8 for direct file:// play.
// Usage: node pack-voice.cjs <folder containing model.tar.gz and package/dist/vosk.js>
const fs = require('node:fs');
const path = require('node:path');
const source = process.argv[2];
const dest = path.join(__dirname, '../assets/speech');
const original = fs.readFileSync(path.join(source, 'package/dist/vosk.js'), 'utf8');
const encoded = original.split(/[^a-zA-Z0-9+/=]+/).find(chunk => chunk.length > 1000000);
let worker = Buffer.from(encoded, 'base64').toString('utf8');
// A file: worker cannot fetch a blob URL from another opaque origin.
// Transfer the archive bytes to the worker and cache only in memory.
for (const [from, to] of [
  ['modelUrl.replace(/[\\W]/g, "_")', '"polish"'],
  ['new URL(modelUrl, location.href.replace(/^blob:/, ""))', 'modelUrl'],
  ['downloadAndExtract(fullModelUrl.toString(), modelPath)', 'downloadAndExtract(fullModelUrl, modelPath)'],
  ['let response=yield fetch(url);', 'let response=new Response(url,{headers:{"Content-Length":url.byteLength}});'],
  ['this.model.delete();', 'if (this.model) this.model.delete();'],
  ['this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);', ''],
]) {
  if (!worker.includes(from)) throw new Error('Unexpected worker version');
  worker = worker.replace(from, to);
}
const header = '// vosk-browser 0.0.8, Apache-2.0. Modified for Polish Quest: transfer archive bytes, no IndexedDB, safe cleanup. See tools/pack-voice.cjs.\n';
const client = original.replace(/modelUrl: this.modelUrl,\s*}\);/, 'modelUrl: this.modelUrl }, [this.modelUrl]);');
if (client === original) throw new Error('Unexpected model loader');
fs.writeFileSync(path.join(dest, 'vosk.js'), header + client.replace(encoded, Buffer.from(worker).toString('base64')));

const model = fs.readFileSync(path.join(source, 'model.tar.gz'));
const out = fs.createWriteStream(path.join(dest, 'polish.js'));
out.write('// vosk-model-small-pl-0.22, Alpha Cephei, Apache-2.0. Base64 tar.gz for offline loading.\nwindow.polishArchive([\n');
const chunkSize = 3 * 128 * 1024;
for (let i = 0; i < model.length; i += chunkSize) {
  out.write(JSON.stringify(model.subarray(i, i + chunkSize).toString('base64')) + ',\n');
}
out.end(']);\n');
