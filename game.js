'use strict';

const stages = [
  {
    name: 'The Bakery', before: 'bakery', after: 'loaf', item: 'bread',
    scene: 'A smiling baker offers you a warm loaf.', reaction: 'The baker winks and gives you a thumbs-up.',
    task: 'Bread for the sandwiches',
    word: 'chleb', english: 'bread', guide: 'khlep', clip: 'chleb',
    tip: 'Start with the “ch” in Scottish “loch”. The final b sounds like p.',
    next: 'To the orchard'
  },
  {
    name: 'The Orchard', before: 'orchard', after: 'apple', item: 'fruit',
    scene: 'A farmer holds out a shiny red apple.', reaction: 'The farmer waves goodbye.',
    task: 'A birthday apple for Squirrel',
    word: 'jabłko', english: 'apple', guide: 'YAP-koh', clip: 'jablko',
    tip: 'Say the j like the y in “yes”. Many speakers say this word as two quick beats.',
    next: 'Find the voice'
  },
  {
    name: 'The Forest Spring', before: 'spring', after: 'water', item: 'drop',
    scene: 'A thirsty fawn stands by a dry stone spring.', reaction: 'The fountain fills with water and the fawn drinks.',
    task: 'Water for Fawn',
    word: 'woda', english: 'water', guide: 'VOH-dah', clip: 'woda',
    tip: 'Polish w sounds like English v. Keep both vowels short.',
    next: 'Follow Fawn'
  },
  {
    name: 'The Wise Owl', before: 'owl', after: 'key', item: 'gold-key',
    scene: 'An owl in spectacles carries a gold key.', reaction: 'The owl points you down a woodland path.',
    task: 'The key to the garden',
    word: 'klucz', english: 'key', guide: 'klooch', clip: 'klucz',
    tip: 'The u sounds like “oo” in “moon”. End with the ch in “cheese”.',
    next: 'To the door'
  },
  {
    name: 'The Magic Door', before: 'door', after: 'opened', item: 'portal',
    scene: 'Golden light shines from a locked door in an ancient tree.', reaction: 'The door opens onto a sunlit garden.',
    task: 'Open the magic door',
    word: 'otwórz', english: 'open!', guide: 'OT-foosh', clip: 'otworz',
    tip: 'Say “ot” as in “hot”, then “foosh”. You can also say “otwórz się” for “open up”.',
    next: 'Surprise!'
  }
];

const $ = selector => document.querySelector(selector);
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const art = name => 'assets/art/' + name + '.webp';
const key = 'polish-quest-v1';
const game = $('#game');
const modal = $('#modal');
const actions = $('#actions');
const answer = $('#answer');
const total = stages.length;
const initial = {started: false, index: 0, won: false, learned: 0, recall: false, sound: true, narrate: true};
let state = {...initial};
let progressSaved = true;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved && Number.isInteger(saved.index) && saved.index >= 0 && saved.index <= total) {
    state.index = saved.index;
    // Older saves can read the invitation once, then continue from their last scene.
    state.started = saved.started === true || saved.index === total;
    state.won = saved.won === true && saved.index < total;
    state.recall = saved.recall === true;
    state.sound = saved.sound !== false;
    state.narrate = saved.narrate !== false;
    state.learned = Math.max(saved.index + Number(state.won),
      Number.isInteger(saved.learned) ? Math.min(total, saved.learned) : 0);
  }
} catch { progressSaved = false; }

function save() {
  try { localStorage.setItem(key, JSON.stringify(state)); progressSaved = true; }
  catch { progressSaved = false; }
}

let typing = false, hint = false, phase = '', playing = null, timer, effects;
const current = () => stages[state.index];

function notice(message = '', persist = false) {
  clearTimeout(timer);
  const el = modal.open ? $('#dialog-notice') : $('#notice');
  el.textContent = message;
  el.hidden = !message;
  if (!persist && message) timer = setTimeout(() => { el.hidden = true; }, 5500);
}

function stopVoice() {
  Narrator.stop();
  if (!playing) return;
  playing.classList.remove('playing');
  playing.audio?.pause();
  playing = null;
  window.speechSynthesis?.cancel();
}

function playWord(index, button) {
  stopVoice();
  stopListening();
  notice();
  const stage = stages[index];
  playing = button;
  button.classList.add('playing');
  const clear = () => {
    if (playing === button) { playing = null; button.classList.remove('playing'); }
  };
  const unavailable = () => {
    if (playing !== button) return;
    clear();
    notice('Try “' + stage.guide + '”. ' + stage.tip);
  };
  function synthesize() {
    if (playing !== button) return;
    const synth = window.speechSynthesis;
    if (!synth) return unavailable();
    const match = synth.getVoices().find(v => v.localService && /^pl\b/i.test(v.lang));
    if (!match) return unavailable();
    const voice = new SpeechSynthesisUtterance(stage.word);
    voice.lang = 'pl-PL';
    voice.rate = .83;
    voice.voice = match;
    voice.onend = clear;
    voice.onerror = unavailable;
    synth.speak(voice);
  }
  const audio = new Audio('assets/voice/' + stage.clip + '.mp3');
  button.audio = audio;
  audio.onended = clear;
  audio.play().catch(synthesize);
}

// A short, non-musical glass ping for successful actions.
function ping() {
  if (!state.sound || !window.AudioContext) return;
  try {
    effects ??= new AudioContext();
    effects.resume().catch(() => {});
    const time = effects.currentTime;
    for (const [freq, peak, duration] of [[920, .085, .63], [2310, .026, .32], [3775, .008, .2]]) {
      const osc = effects.createOscillator(), gain = effects.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(peak, time + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
      osc.connect(gain).connect(effects.destination);
      osc.start(time);
      osc.stop(time + duration);
    }
  } catch { /* An unavailable sound device doesn't interrupt a quest. */ }
}

function speaker(index) {
  return `<button class="speaker" data-voice="${index}" aria-label="Hear the Polish word for ${stages[index].english}" title="Listen">${icon('listen')}</button>`;
}

function drawProgress() {
  $('#progress span').textContent = !state.started ? 'A birthday picnic' :
    current() ? 'Quest ' + (state.index + 1) + ' of ' + total : 'All quests complete';
  $('.trail').innerHTML = stages.map((_, i) => {
    const cls = i < state.index + Number(state.won) ? 'filled' : i === state.index ? 'here' : '';
    return `<i class="${cls}"></i>`;
  }).join('');
}

function drawAnswer() {
  if (!state.started) return answer.replaceChildren();
  const stage = current();
  if (!stage) {
    answer.innerHTML = '<span class="ending"></span>';
  } else if (state.recall && !hint && !state.won) {
    answer.innerHTML = `<button id="hint" class="text-button">${icon('spark')}Show word</button>${speaker(state.index)}`;
  } else {
    answer.innerHTML = `<strong lang="pl">${stage.word}</strong>${speaker(state.index)}<span class="guide">${stage.guide}</span>`;
  }
}

function drawActions() {
  const stage = current();
  if (!state.started) {
    const label = state.index || state.won ? 'Continue quest' : 'To the bakery';
    actions.innerHTML = `<img src="${art('basket')}" alt=""><button class="primary" id="begin">${label}${icon('arrow')}</button>`;
  } else if (!stage) {
    actions.innerHTML = `<button class="primary" id="again">${icon('replay')}Play again</button>
      <button class="text-button" id="challenge">${icon('spark')}Try from memory</button>`;
  } else if (state.won) {
    actions.innerHTML = `<button class="primary" id="next">${stage.next}${icon('arrow')}</button>`;
  } else if (typing) {
    actions.innerHTML = `<form id="try"><input id="typed" type="text" lang="pl" aria-label="Polish word" maxlength="65" spellcheck="false"
      placeholder="Type in Polish" autocomplete="off" autocapitalize="off" autocorrect="off" enterkeyhint="done" required>
      <button class="primary" title="Check answer" aria-label="Check answer">${icon('tick')}</button></form>
      <button class="text-button" id="switch">${icon('mic')}Use microphone</button>`;
  } else {
    actions.innerHTML = `<button class="primary" id="speak">${icon('mic')}Tap to speak</button>
      <button class="text-button" id="switch">${icon('keyboard')}Type instead</button>`;
  }
}

function readStory(button, display) {
  stopVoice();
  stopListening();
  notice();
  Narrator.play(error => {
    if (error.name === 'NotAllowedError') {
      if (state.started) notice('Tap Listen to start the narration.');
    } else notice('Audio unavailable. Tap Listen to retry or use EN and PL to read.');
  }, button, display);
}

function showStory() {
  const stage = current();
  const id = !state.started ? 'letter' : !stage ? 'birthday' : state.won ? stage.after : stage.before;
  const testing = !!stage && state.started && !state.won && state.recall && !hint;
  Narrator.show(testing ? id + '-intro' : id, (lang, [first, second]) => {
    if (id === 'letter') {
      $('#invitation').lang = lang;
      $('#letter-title').textContent = first;
      $('#letter-body').innerHTML = second;
      $('#place').textContent = lang === 'en' ? 'A letter from Owl' : 'List od Sowy';
      return;
    }
    $('#place').textContent = stage?.name || 'The Secret Garden';
    $('#story').lang = lang;
    $('#goal').lang = testing ? 'en' : lang;
    $('#goal').innerHTML = !stage || state.won ? first : second;
    $('#story').textContent = !stage ? '' : state.won ? second : first;
    if (!stage) {
      $('.ending').lang = lang;
      $('.ending').textContent = second;
    }
  });
}

function render(animate = false) {
  const stage = current();
  const opening = !state.started;
  const picture = opening ? 'letter' : stage?.before || 'birthday';
  hint = false;
  notice();
  drawProgress();
  game.classList.toggle('opening', opening);
  game.classList.toggle('won', !opening && state.won);
  game.classList.toggle('complete', !stage);
  game.classList.toggle('typing', typing && !!stage && !state.won);
  $('#invitation').hidden = !opening;
  $('#letter').hidden = opening;
  $('#card').setAttribute('aria-labelledby', opening ? 'letter-title' : 'goal');
  $('#scene').setAttribute('aria-label', opening ? 'Owl swoops over the village with a sealed letter in his beak.'
    : stage ? (state.won ? stage.reaction : stage.scene)
    : 'Squirrel hugs her birthday apple at a picnic with Owl, Fawn and Rabbit.');
  $('#scene').style.setProperty('--wings', 'url("' + art(picture) + '")');
  if (!animate) {
    $('#picture').src = art(picture);
    $('#reward').src = art(opening ? stage.before : stage?.after || picture);
    if (!opening && stage) new Image().src = art(stages[state.index + 1]?.before || 'birthday');
  }
  $('#ribbon > svg use').setAttribute('href', opening ? '#mail' : '#pin');
  $('#item').src = art(stage?.item || 'basket');
  if (state.won) $('#goal').after($('#story'));
  else $('#goal').before($('#story'));
  drawAnswer();
  drawActions();
  showStory();
  if (animate) celebrate();
  if (state.narrate) readStory();
}

function celebrate() {
  ping();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const prize = $('#prize');
  const sparks = Array.from({length: 18}, (_, i) => {
    const angle = i * Math.PI / 9;
    const radius = 68 + (i % 4) * 26;
    return `<i style="--x:${Math.cos(angle)*radius}px;--y:${Math.sin(angle)*radius}px;--d:${i % 6 * .035}s">${icon('spark')}</i>`;
  }).join('');
  prize.innerHTML = `<img src="${$('#item').src}" alt="">${sparks}`;
  prize.onanimationend = e => { if (e.animationName === 'award') prize.replaceChildren(); };
}

function normalized(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replaceAll('ł', 'l').replace(/[^a-z]+/g, ' ').trim();
}
function matches(text) {
  const target = normalized(current().word);
  const attempt = normalized(text);
  const choices = [target, target + ' ' + target, 'prosze ' + target, target + ' prosze'];
  if (target === 'otworz') {
    choices.push('otworz sie', 'otworz drzwi', 'otworz sie prosze', 'sezamie otworz sie', 'prosze otworz drzwi');
  } else {
    const object = target === 'woda' ? 'wode' : target;
    choices.push('poprosze ' + object, 'prosze o ' + object, 'chce ' + object, 'daj mi ' + object,
      'to jest ' + target, object + ' prosze');
  }
  return choices.includes(attempt);
}

function check(text, spoken) {
  if (state.won || !current()) return;
  stopVoice();
  if (matches(text)) {
    state.won = true;
    state.learned = Math.max(state.learned, state.index + 1);
    save();
    render(true);
    $('#next').focus({preventScroll: true});
    return;
  }
  const unknown = !text || text.includes('[unk]');
  const feedback = spoken
    ? (unknown ? 'I didn’t catch that. Tap to speak and try again.' : 'I heard “' + text + '”. Try again!')
    : 'Try again. You can leave out Polish accent marks.';
  notice(feedback);
  $('#typed')?.select();
}

function setPhase(value, percent, size) {
  phase = value;
  const speak = $('#speak');
  if (!speak) return;
  const messages = {
    downloading: 'Downloading speech · ' + percent + '% of ' + size,
    starting: 'Allow microphone access when your browser asks.',
    loading: 'Getting the Polish listener ready…',
    listening: 'Listening… Say the Polish word now.',
    checking: 'Checking your word…'
  };
  notice(messages[value], true);
  speak.classList.toggle('active', !!value);
  speak.innerHTML = value ? icon('stop') + (value === 'listening' ? 'Finish' : 'Cancel') : icon('mic') + 'Tap to speak';
  speak.style.removeProperty('--level');
}
function stopListening() {
  PolishSpeech.cancel();
  if (phase) setPhase('');
}
function speak() {
  if (phase === 'listening') return PolishSpeech.finish();
  if (phase) return stopListening();
  stopVoice();
  PolishSpeech.listen({
    phase: setPhase,
    level: n => $('#speak')?.style.setProperty('--level', n.toFixed(2)),
    result: text => { setPhase(''); check(text, true); },
    error: message => { setPhase(''); notice(message, true); }
  });
}

function showDialog(title, html) {
  stopListening();
  stopVoice();
  notice();
  $('#dialog-notice').hidden = true;
  $('#modal-title').textContent = title;
  $('#content').innerHTML = html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  $('.close').focus({preventScroll: true});
}

function showBook() {
  const rows = stages.map((s, i) => {
    if (i >= state.learned) return `<li class="locked">${icon('lock')}<span>Quest ${i+1}</span></li>`;
    return `<li><img src="${art(s.item)}" alt="">
      <div><b lang="pl">${s.word}</b><span>${s.english}</span></div>${speaker(i)}</li>`;
  }).join('');
  const intro = state.learned ? `You’ve collected ${state.learned} of ${total} words. Tap a speaker to listen.` :
    'Complete a quest to add the Polish word here.';
  showDialog('Wordbook', `<p>${intro}</p><ol>${rows}</ol>`);
}

function showLetter() {
  const completed = state.index + Number(state.won);
  const tasks = stages.map((stage, i) => {
    const done = i < completed;
    const current = i === completed ? ' aria-current="step"' : '';
    return `<li${current}><img src="${art(stage.item)}" alt=""><span>${stage.task}</span>
      <span role="img" aria-label="${done ? 'Done' : 'To do'}" class="box${done ? ' checked' : ''}">${done ? icon('tick') : ''}</span></li>`;
  }).join('');
  showDialog('Owl’s letter', `
    <div class="letter-controls">
      <button class="text-button" data-track="letter" data-label="Listen to letter">${icon('listen')}<span>Listen to letter</span></button>
      <button class="text-button" data-track="clues" data-label="Picnic clues">${icon('listen')}<span>Picnic clues</span></button>
    </div>
    <div id="clues" hidden></div>
    <div id="dialog-letter" class="letter-copy" lang="en"><h3>${storyPages.letter.en[0]}</h3>${storyPages.letter.en[1]}</div>
    <details id="translation" lang="pl"><summary>List po polsku</summary>
      <h3>${storyPages.letter.pl[0]}</h3>${storyPages.letter.pl[1]}</details>
    <h3>Picnic plan · ${completed} of ${total}</h3><ol id="plan">${tasks}</ol>`);
}

function readFromEnvelope(button) {
  if (button.classList.contains('reading')) return Narrator.stop();
  const clues = $('#clues');
  clues.hidden = button.dataset.track !== 'clues';
  readStory(button, lang => {
    if (button.dataset.track === 'letter') {
      $('#translation').open = lang === 'pl';
    } else if (clues.lang !== lang) {
      clues.lang = lang;
      clues.innerHTML = `<h3>${storyPages.apple[lang][0]}</h3>
        <p class="clue"><img src="${art('bread')}" alt="">${storyPages.loaf[lang][0]}</p>
        <p class="clue"><img src="${art('fruit')}" alt="">${storyPages.orchard[lang][0]}</p>`;
    }
  });
}

function settings() {
  showDialog('Settings & help', `
    <div class="setting"><label for="auto-read">Read aloud automatically</label><input id="auto-read" type="checkbox" role="switch" ${state.narrate ? 'checked' : ''}></div>
    <div class="setting"><label for="memory">Hide Polish answers</label><input id="memory" type="checkbox" role="switch" ${state.recall ? 'checked' : ''}></div>
    <div class="setting"><label for="sound">Sound effects</label><input id="sound" type="checkbox" role="switch" ${state.sound ? 'checked' : ''}></div>
    ${QuestApp.web ? '<div id="offline"></div><button class="text-button" id="refresh-game">Refresh game files</button>' : ''}
    <h3>How to play</h3>
    <p>Help Owl surprise Squirrel on her birthday. During the quest, tap the envelope to see the picnic plan.</p>
    <p>Tap Listen to hear Owl’s letter in English. Its Polish translation follows on screen. Choose EN or PL to read at your own pace, then head to the bakery when you’re ready.</p>
    <p>Each place and the picnic clues in the envelope play in English, then Polish. With answers hidden, you’ll hear a clue when you arrive. Choose Show word for the full reading and the Polish answer.</p>
    <p>Tap the speaker to hear a word, then tap the microphone. When you see “Listening”, say the word in Polish.</p>
    <p>The microphone stops after one try. Speech is checked on this device. You can also type without accent marks.</p>
    ${state.started && current() && (!state.recall || hint || state.won) ? `<h3>Pronunciation tip</h3><p>${current().tip}</p>` : ''}
    <button class="text-button" id="restart">${icon('replay')}Restart the adventure</button>
    <a href="credits.html" target="_blank" rel="noopener">Credits</a>`);
  QuestApp.draw();
}

function restart(recall, skipLetter = false) {
  if (modal.open) modal.close();
  stopVoice();
  stopListening();
  $('#prize').replaceChildren();
  state.started = skipLetter;
  state.index = 0;
  state.won = false;
  state.recall = recall;
  typing = false;
  save();
  render();
}

document.addEventListener('click', e => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
  }
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.lang) {
    stopVoice();
    stopListening();
    notice();
    Narrator.translate(button.dataset.lang);
    return;
  }
  if (button.classList.contains('close')) return modal.close();
  if (button.dataset.track) return readFromEnvelope(button);
  if (button.hasAttribute('data-voice')) return playWord(Number(button.dataset.voice), button);
  switch (button.id) {
    case 'read':
      if (Narrator.reading) Narrator.stop();
      else readStory();
      break;
    case 'begin':
      state.started = true;
      save();
      render();
      ($('#next') || $('#speak')).focus({preventScroll: true});
      break;
    case 'letter': showLetter(); break;
    case 'wordbook': showBook(); break;
    case 'settings': settings(); break;
    case 'hint':
      hint = true;
      drawAnswer();
      showStory();
      if (state.narrate) readStory();
      break;
    case 'speak': speak(); break;
    case 'switch':
      stopListening();
      notice();
      typing = !typing;
      game.classList.toggle('typing', typing);
      drawActions();
      (typing ? $('#typed') : $('#speak')).focus({preventScroll: true});
      break;
    case 'next':
      stopVoice();
      $('#prize').replaceChildren();
      state.index++;
      state.won = false;
      save();
      render();
      if (typing && current()) $('#typed').focus({preventScroll: true});
      if (!current()) celebrate();
      break;
    case 'again': restart(false); break;
    case 'challenge': restart(true, true); break;
    case 'restart':
      showDialog('Restart quest?', `<p>You’ll return to Owl’s letter. Your wordbook will keep all the words you’ve collected.</p>
        <div class="confirm"><button class="text-button" id="back">Go back</button><button class="primary" id="confirm">Restart</button></div>`);
      break;
    case 'back': settings(); break;
    case 'confirm': restart(state.recall); break;
  }
});

modal.addEventListener('change', e => {
  if (e.target.id === 'memory') {
    hint = false;
    state.recall = e.target.checked;
    drawAnswer();
    showStory();
  } else if (e.target.id === 'auto-read') {
    state.narrate = e.target.checked;
  } else if (e.target.id === 'sound') {
    state.sound = e.target.checked;
    ping();
  }
  save();
});
modal.addEventListener('close', () => {
  // A restart can already be playing the opening by the time this event arrives.
  if (Narrator.dialogReading || (playing && modal.contains(playing))) stopVoice();
  $('#dialog-notice').hidden = true;
});
actions.addEventListener('submit', e => {
  e.preventDefault();
  check($('#typed').value, false);
});
document.addEventListener('keydown', e => {
  if (modal.open || e.repeat) return;
  if (e.key === 'Escape') {
    stopListening();
    stopVoice();
    notice();
    if (typing && $('#typed')) $('#switch').click();
  } else if (e.code === 'Space' && !e.target.closest('button,input,a') && $('#speak')) {
    e.preventDefault();
    speak();
  }
});
function quiet() {
  stopListening();
  stopVoice();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(); });
window.addEventListener('pagehide', quiet);
window.speechSynthesis?.getVoices();
for (let i = 0; i < 23; i++) {
  const mote = document.createElement('i');
  mote.style.cssText = `left:${Math.random() * 100}%;top:${8 + Math.random() * 82}%;animation-delay:-${Math.random() * 10}s;animation-duration:${5+Math.random()*6}s`;
  $('#motes').append(mote);
}
render();
if (QuestApp.web) QuestApp.startUpdates({
  blocked: () => {
    if (!progressSaved) return 'Saving is unavailable. Keep this game open.';
    if ($('#typed')?.value) return 'Finish your answer first.';
    if (phase) return 'Finish speaking first.';
    return '';
  },
  busy: () => !!playing || Narrator.reading
});
