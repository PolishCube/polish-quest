// Convert the local Vosk archive into a grammar-only edition for the web app.
// Run after pack-voice.cjs. The original file:// version is left in place.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'assets/speech');
const source = fs.readFileSync(path.join(dir, 'polish.js'), 'utf8');
const base64 = source.slice(source.indexOf('[') + 1, source.lastIndexOf(']')).replace(/[\s",]/g, '');
const tar = zlib.gunzipSync(Buffer.from(base64, 'base64'));
const game = fs.readFileSync(path.join(root, 'speech.js'), 'utf8');
const grammar = game.match(/const grammar = JSON\.stringify\(\[([\s\S]*?)\]\)/)[1];
const wanted = new Set(['<eps>', '<s>', '</s>', '#0', '!SIL']);
for (const term of grammar.matchAll(/'([^']+)'/g)) {
  for (const word of term[1].split(' ')) wanted.add(word);
}

function int32(value) {
  const b = Buffer.alloc(4);
  b.writeInt32LE(value);
  return b;
}
function int64(value) {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(BigInt(value));
  return b;
}
function string(value) {
  const b = Buffer.from(value);
  return Buffer.concat([int32(b.length), b]);
}

function grammarOnly(data) {
  // Vosk builds its graph from the phrase list on every new KaldiRecognizer.
  // For that mode the only required part of Gr.fst is the output symbol table.
  // Preserve its original IDs, which also occur in the unmodified HCLr graph.
  const symbolMagic = int32(0x7eb2fb74);
  const start = data.indexOf(symbolMagic, data.indexOf(symbolMagic) + 4);
  if (start < 0 || data.readInt32LE(0) !== 0x7eb2fdd6) throw Error('Unexpected Vosk model');
  let p = start + 8 + data.readInt32LE(start + 4);
  const nextId = data.readBigInt64LE(p);
  const count = Number(data.readBigInt64LE(p + 8));
  p += 16;
  const words = [];
  for (let i=0; i<count; i++) {
    const size = data.readInt32LE(p);
    const word = data.toString('utf8', p+4, p+4+size);
    if (wanted.delete(word)) words.push(data.subarray(p, p+12+size));
    p += 12 + size;
  }
  if (wanted.size) console.warn('Not in the original dictionary:', [...wanted]);
  if (words.length < 30) throw Error('Incomplete command vocabulary');
  // OpenFst VectorFst, standard arcs, version 2. One final state with no arcs.
  return Buffer.concat([
    int32(0x7eb2fdd6), string('vector'), string('standard'), int32(2), int32(2),
    int64(3), int64(0), int64(1), int64(0),
    symbolMagic, string('Polish Quest'), int64(nextId), int64(words.length), ...words,
    int32(0), int64(0)
  ]);
}

let packed;
for (let p=0; p+512<tar.length;) {
  const header = tar.subarray(p,p+512);
  const size = parseInt(header.toString('ascii',124,136),8);
  const end = p + 512 + Math.ceil(size / 512) * 512;
  if (header.toString('utf8',0,100).split('\0')[0] === 'model/graph/Gr.fst') {
    const fst = grammarOnly(tar.subarray(p+512,p+512+size));
    header.write(fst.length.toString(8).padStart(11,'0')+'\0',124);
    header.fill(32,148,156);
    const sum = header.reduce((a,b)=>a+b,0);
    header.write(sum.toString(8).padStart(6,'0')+'\0 ',148);
    packed = zlib.gzipSync(Buffer.concat([
      tar.subarray(0,p+512), fst, Buffer.alloc((512-fst.length%512)%512), tar.subarray(end)
    ]), {level:9});
    break;
  }
  p = end;
}
if (!packed) throw Error('Missing language graph');
fs.writeFileSync(path.join(dir, 'polish.bin'), packed);
console.log('Grammar-only Vosk archive, bytes:', packed.length);
