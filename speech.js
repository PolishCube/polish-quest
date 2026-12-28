// All speech recognition happens in the bundled Vosk worker. Nothing is recorded to disk.
const PolishSpeech = (() => {
  const grammar = JSON.stringify([
    'chleb', 'jabłko', 'woda', 'klucz', 'otwórz', 'otwórz się', 'otwórz drzwi',
    'proszę', 'poproszę', 'proszę o', 'chcę', 'daj mi', 'to jest', 'dzień dobry', 'dziękuję',
    'wodę', 'sezamie otwórz się',
    'ser', 'kawa', 'sok', 'mleko', 'bułka', 'masło', 'dom', 'kot', 'pies', 'mama',
    'tak', 'nie', 'cześć', 'drzewo', 'chmura', 'jabłka', 'wody', 'zamknij', '[unk]'
  ]);
  let loading, session;

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = url;
      el.onload = () => { el.remove(); resolve(); };
      el.onerror = () => { el.remove(); reject(new Error('script')); };
      document.head.append(el);
    });
  }

  async function localArchive() {
    if (!window.Vosk) await loadScript('assets/speech/vosk.js');
    let archive;
    window.polishArchive = chunks => {
      // Each chunk except the last encodes a whole number of base64 triples.
      const length = chunks.reduce((n, chunk) => n + chunk.length / 4 * 3, 0);
      const padding = chunks.at(-1).match(/=*$/)[0].length;
      const bytes = new Uint8Array(length - padding);
      let offset = 0;
      for (const data of chunks) {
        if (bytes.setFromBase64) {
          offset += bytes.subarray(offset).setFromBase64(data).written;
        } else {
          const part = atob(data);
          for (let i = 0; i < part.length; i++) bytes[offset++] = part.charCodeAt(i);
        }
      }
      archive = bytes.buffer;
    };
    try { await loadScript('assets/speech/polish.js'); }
    finally { delete window.polishArchive; }
    if (!archive) throw new Error('model');
    return archive;
  }

  async function loadModel(s) {
    let archive;
    if (QuestApp.web) {
      const [worker, modelData] = await QuestApp.loadSpeech(s.download.signal, (percent, size) => {
        if (session === s) s.phase('downloading', percent, size);
      });
      if (session !== s) throw Error('cancelled');
      s.phase('loading');
      if (!window.Vosk) {
        const url = URL.createObjectURL(new Blob([worker], {type:'text/javascript'}));
        try { await loadScript(url); }
        finally { URL.revokeObjectURL(url); }
      }
      archive = modelData;
    } else archive = await localArchive();
    if (session !== s) throw Error('cancelled');
    const model = new Vosk.Model(archive, -1);
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(failed, 30000);
      function failed() {
        clearTimeout(timeout);
        model.terminate();
        reject(new Error('model'));
      }
      model.on('load', message => {
        if (!message.result) return failed();
        clearTimeout(timeout);
        resolve(model);
      });
      model.addEventListener('error', () => {
        if (!model.ready) failed();
      }, {once: true});
    });
  }

  function releaseMic(s) {
    s.stream?.getTracks().forEach(track => track.stop());
    s.source?.disconnect();
    s.input?.disconnect();
    if (s.context && s.context.state !== 'closed') s.context.close().catch(() => {});
  }

  function cancel() {
    if (!session) return;
    const s = session;
    session = null;
    s.download.abort();
    if (!s.ready && loading === s.load) loading = null;
    clearTimeout(s.timer);
    s.recognizer?.remove();
    releaseMic(s);
  }

  function finish(s) {
    if (session !== s || s.checking) return;
    s.checking = true;
    clearTimeout(s.timer);
    releaseMic(s);
    s.phase('checking');
    s.recognizer.retrieveFinalResult();
    s.timer = setTimeout(() => s.complete(''), 1800);
  }

  // A worklet forwards mono samples without sending microphone sound to the speakers.
  async function tapMicrophone(context, send) {
    if (context.audioWorklet) {
      const source = `class Microphone extends AudioWorkletProcessor {
        constructor() {
          super();
          this.batch = new Float32Array(2048);
          this.cursor = 0;
        }
        process(inputs) {
          const samples = inputs[0][0];
          if (samples) for (const sample of samples) {
            this.batch[this.cursor++] = sample;
            if (this.cursor === this.batch.length) {
              this.port.postMessage(this.batch);
              this.cursor = 0;
            }
          }
          return true;
        }
      }
      registerProcessor('microphone', Microphone);`;
      const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
      try {
        await context.audioWorklet.addModule(url);
        const input = new AudioWorkletNode(context, 'microphone');
        input.port.onmessage = e => send(e.data);
        return input;
      } catch {
        // Some browsers restrict worklet modules on local files.
      } finally { URL.revokeObjectURL(url); }
    }
    const input = context.createScriptProcessor(2048, 1, 1);
    input.onaudioprocess = event => send(event.inputBuffer.getChannelData(0));
    return input;
  }

  async function listen({phase, result, error, level}) {
    cancel();
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      return error('Use Chrome or Edge with microphone access, or type your answer.');
    }
    const s = session = {phase, download:new AbortController()};
    function fail(message) {
      if (session !== s) return;
      cancel();
      error(message);
    }
    s.complete = text => {
      if (session !== s) return;
      cancel();
      result(text);
    };
    try {
      phase('loading');
      s.context = new AudioContext();
      const resumed = s.context.resume().catch(()=>{});
      // Download and initialise before opening the microphone, especially on mobile data.
      if (!loading) loading = loadModel(s);
      s.load = loading;
      let model;
      try { model = await s.load; }
      catch {
        return fail(QuestApp.web
          ? 'Couldn’t load speech. Check your connection and retry, or type your answer.'
          : 'The offline listener could not load. Try again or type your answer.');
      }
      if (session !== s) return;
      s.ready = true;
      phase('starting');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true}
      });
      if (session !== s) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      s.stream = stream;
      stream.getAudioTracks()[0].onended = () => {
        if (!s.checking) fail('Microphone disconnected. Reconnect it or type your answer.');
      };
      phase('loading');
      await resumed;
      if (session !== s) return;
      const rate = s.context.sampleRate;
      s.recognizer = new model.KaldiRecognizer(rate, grammar);
      s.recognizer.on('result', ({result}) => {
        const text = result?.text?.trim() || '';
        if (text || s.checking) s.complete(text);
      });
      s.recognizer.on('error', () => fail('Couldn’t check that word. Please try again.'));
      s.input = await tapMicrophone(s.context, samples => {
        if (session !== s || s.checking) return;
        let power = 0;
        for (const n of samples) power += n * n;
        level(Math.min(1, Math.sqrt(power / samples.length) * 12));
        s.recognizer.acceptWaveformFloat(samples, rate);
      });
      if (session !== s) return;
      s.source = s.context.createMediaStreamSource(stream);
      s.source.connect(s.input).connect(s.context.destination);
      phase('listening');
      s.timer = setTimeout(() => finish(s), 8000);
    } catch (e) {
      const reason = {
        NotAllowedError: 'Microphone blocked. Allow it in your browser or type your answer.',
        NotFoundError: 'No microphone found. Connect one or type your answer.',
        NotReadableError: 'Microphone unavailable. Close other recording apps or type your answer.'
      };
      fail(reason[e.name] || 'Couldn’t start the microphone. Try again or type your answer.');
    }
  }
  return {listen, cancel, finish: () => session?.recognizer && finish(session)};
})();
