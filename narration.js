'use strict';

// Each recording includes both languages. The cue is the start of the Polish
// section in seconds, so the captions track the audio even after buffering.
const storyPages = {
  bakery: {
    cue: 7.845,
    en: ['One loaf will make sandwiches for everyone at the picnic.', 'Ask for <em>bread</em> in Polish.'],
    pl: ['Jeden bochenek wystarczy na kanapki dla wszystkich na pikniku.', 'Poproś po polsku o <em>chleb</em>.']
  },
  loaf: {
    cue: 6.94,
    en: ['A loaf to share!', '“For Squirrel? Her favourite apples grow just down the lane!”'],
    pl: ['Bochenek dla wszystkich!', '„Dla Wiewiórki? Jej ulubione jabłka rosną tuż za zakrętem!”']
  },
  orchard: {
    cue: 7.155,
    en: ['A shiny red apple is Squirrel’s favourite treat.', 'Ask for an <em>apple</em>.'],
    pl: ['Czerwone jabłko to ulubiony przysmak Wiewiórki.', 'Poproś o <em>jabłko</em>.']
  },
  apple: {
    cue: 6.67,
    en: ['A gift for Squirrel!', 'You hear a tiny voice. “I’m so thirsty!”'],
    pl: ['Prezent dla Wiewiórki!', 'Słyszysz cichutki głosik. „Tak mi się chce pić!”']
  },
  spring: {
    cue: 7.98,
    en: ['Fawn needs a drink. A magic word will wake the spring.', 'Say <em>water</em> in Polish.'],
    pl: ['Sarenka chce pić. Magiczne słowo obudzi źródełko.', 'Powiedz po polsku „<em>woda</em>”.']
  },
  water: {
    cue: 6.675,
    en: ['Fawn takes a drink!', '“Thank you! I know a shortcut to Owl’s tree.”'],
    pl: ['Sarenka pije wodę!', '„Dziękuję! Znam skrót do drzewa Sowy.”']
  },
  owl: {
    cue: 6.955,
    en: ['Fawn leads you to Owl at the old oak.', 'Ask Owl for the <em>key</em>.'],
    pl: ['Sarenka prowadzi cię do Sowy pod starym dębem.', 'Poproś Sowę o <em>klucz</em>.']
  },
  key: {
    cue: 6.86,
    en: ['The key is yours!', '“Turn it, then tell the door to open,” whispers Owl.'],
    pl: ['Masz już klucz!', '„Przekręć go, a potem powiedz drzwiom, żeby się otworzyły” – szepcze Sowa.']
  },
  door: {
    cue: 9.105,
    en: ['Click! The key turns. Now the door is listening for a Polish word.', 'Tell the door to <em>open</em>.'],
    pl: ['Klik! Klucz się obraca. Teraz drzwi czekają na polskie słowo.', 'Powiedz do drzwi „<em>otwórz</em>”.']
  },
  opened: {
    cue: 6.605,
    en: ['The door swings open!', '“Shh!” whispers Owl. “Here comes Squirrel!”'],
    pl: ['Drzwi otwierają się na oścież!', '„Ciii!” – szepcze Sowa. „Idzie Wiewiórka!”']
  },
  birthday: {
    cue: 8.965,
    en: ['Happy birthday, Squirrel!', '“My favourite!” Squirrel hugs her apple as Owl passes the sandwiches around.'],
    pl: ['Wszystkiego najlepszego, Wiewiórko!', '„Moje ulubione!” Wiewiórka przytula jabłko, a Sowa rozdaje wszystkim kanapki.']
  },
  letter: {
    cue: 9.39,
    en: [document.querySelector('#letter-title').textContent, document.querySelector('#letter-body').innerHTML],
    pl: ['Umiesz dochować tajemnicy?', `
      <p>Zróbmy Wiewiórce niespodziankę! O zachodzie słońca urządzimy jej urodzinowy piknik w tajemniczym ogrodzie.</p>
      <p>Przyniesiesz <b>chleb</b> dla wszystkich i <b>czerwone jabłko</b> dla Wiewiórki? To jej ulubiony przysmak!</p>
      <p>Pod starym dębem poczekam na ciebie z kluczem do ogrodu.</p>`]
  }
};

// One media element keeps playback on the same user-activated channel on phones.
const Narrator = (() => {
  const player = document.querySelector('#narration');
  const controls = document.querySelector('#reader');
  const read = document.querySelector('#read');
  const languages = controls.querySelectorAll('[data-lang]');
  let scene, language, caption, active;

  function translate(lang, force = false) {
    if (!force && language === lang) return;
    language = lang;
    for (const button of languages) button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    caption(lang, storyPages[scene][lang], !!active?.started);
  }
  function updateButton() {
    read.querySelector('use').setAttribute('href', active ? '#stop' : '#listen');
    read.querySelector('span').textContent = active ? 'Stop' : 'Listen';
    read.title = active ? 'Stop narration' : scene === 'letter'
      ? 'Listen to the picnic clues in English, then Polish' : 'Listen in English, then Polish';
    read.setAttribute('aria-label', read.title);
    read.classList.toggle('reading', !!active);
    read.style.removeProperty('--elapsed');
  }
  function stop() {
    if (!active) return;
    const previous = active.previous;
    clearTimeout(active.timeout);
    active = null;
    player.pause();
    if (scene === 'letter') translate(previous, true);
    updateButton();
  }
  function play(onError) {
    if (document.hidden || controls.hidden || read.hidden) return;
    stop();
    const turn = active = {onError, previous: language};
    if (scene !== 'letter') translate('en');
    read.classList.remove('needs-tap');
    updateButton();
    // A browser can leave play() pending indefinitely when its media loader
    // loses the connection. Keep the written version and replay available.
    turn.timeout = setTimeout(() => {
      if (active === turn && !player.currentTime) fail(new Error('Audio stalled'));
    }, 10000);
    player.src = 'assets/narration/' + scene + '.mp3';
    player.play().then(() => {
      if (active !== turn) return;
      clearTimeout(turn.timeout);
      turn.started = true;
      // Keep the full letter visible until its spoken clues actually start.
      if (scene === 'letter') translate('en', true);
    }).catch(error => {
      if (active === turn) fail(error);
    });
  }
  function fail(error) {
    if (!active) return;
    const report = active.onError;
    stop();
    read.classList.add('needs-tap');
    report(error);
  }
  player.addEventListener('error', () => { if (player.error) fail(player.error); });
  function sync() {
    if (!active?.started || !player.duration) return;
    translate(player.currentTime >= storyPages[scene].cue ? 'pl' : 'en');
    read.style.setProperty('--elapsed', (100*player.currentTime/player.duration)+'%');
  }
  player.addEventListener('timeupdate', sync);
  player.addEventListener('ended', () => {
    if (!active || !player.ended) return;
    translate('pl');
    stop();
  });

  return {
    show(id, hide, display) {
      stop();
      scene = id;
      language = null;
      caption = display;
      read.classList.remove('needs-tap');
      read.hidden = !storyPages[id].cue;
      controls.hidden = hide;
      translate('en');
      updateButton();
    },
    get reading() { return !!active; },
    translate, play, stop
  };
})();
