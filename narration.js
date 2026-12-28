'use strict';

// A cue marks the start of spoken Polish in the recording. Without a cue
// the written translation appears when the English reading finishes.
const storyPages = {
  bakery: {
    cue: 8.205,
    intro: {cue: 5.51},
    en: ['One loaf will make sandwiches for everyone at the picnic.', 'Ask for <em>bread</em> in Polish.'],
    pl: ['Jeden bochenek wystarczy na kanapki dla wszystkich na pikniku.', 'Poproś po polsku o <em>chleb</em>.']
  },
  loaf: {
    cue: 6.94,
    en: ['A loaf to share!', '“For Squirrel? Her favourite apples grow just down the lane!”'],
    pl: ['Bochenek dla wszystkich!', '„Dla Wiewiórki? Jej ulubione jabłka rosną tuż za zakrętem!”']
  },
  orchard: {
    cue: 7.515,
    intro: {cue: 3.155, en: 'Squirrel’s favourite treat!', pl: 'Ulubiony przysmak Wiewiórki!'},
    en: ['A shiny red apple is Squirrel’s favourite treat.', 'Ask for an <em>apple</em>.'],
    pl: ['Czerwone jabłko to ulubiony przysmak Wiewiórki.', 'Poproś o <em>jabłko</em>.']
  },
  apple: {
    cue: 6.67,
    en: ['A gift for Squirrel!', 'You hear a tiny voice. “I’m so thirsty!”'],
    pl: ['Prezent dla Wiewiórki!', 'Słyszysz cichutki głosik. „Tak mi się chce pić!”']
  },
  spring: {
    cue: 8.34,
    intro: {cue: 5.87},
    en: ['Fawn needs a drink. A magic word will wake the spring.', 'Say <em>water</em> in Polish.'],
    pl: ['Sarenka chce pić. Magiczne słowo obudzi źródełko.', 'Powiedz po polsku „<em>woda</em>”.']
  },
  water: {
    cue: 6.675,
    en: ['Fawn takes a drink!', '“Thank you! I know a shortcut to Owl’s tree.”'],
    pl: ['Sarenka pije wodę!', '„Dziękuję! Znam skrót do drzewa Sowy.”']
  },
  owl: {
    cue: 7.315,
    intro: {cue: 5.07},
    en: ['Fawn leads you to Owl at the old oak.', 'Ask Owl for the <em>key</em>.'],
    pl: ['Sarenka prowadzi cię do Sowy pod starym dębem.', 'Poproś Sowę o <em>klucz</em>.']
  },
  key: {
    cue: 6.86,
    en: ['The key is yours!', '“Turn it, then tell the door to open,” whispers Owl.'],
    pl: ['Masz już klucz!', '„Przekręć go, a potem powiedz drzwiom, żeby się otworzyły” – szepcze Sowa.']
  },
  door: {
    cue: 9.465,
    intro: {cue: 7.07},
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
  clues: {cue: 9.39},
  letter: {
    paragraphs: [2.35, 9.3, 15.9],
    en: [document.querySelector('#letter-title').textContent, document.querySelector('#letter-body').innerHTML],
    pl: ['Umiesz dochować tajemnicy?', `
      <p>Zróbmy Wiewiórce niespodziankę! O zachodzie słońca urządzimy jej urodzinowy piknik w tajemniczym ogrodzie.</p>
      <p>Przyniesiesz <b>chleb</b> dla wszystkich i <b>czerwone jabłko</b> dla Wiewiórki? To jej ulubiony przysmak!</p>
      <p>Pod starym dębem poczekam na ciebie z kluczem.</p>`]
  }
};

// Memory mode keeps the bilingual story and the written English task. Each
// short recording omits the Polish answer, even where it occurs in the clue.
for (const [id, page] of Object.entries(storyPages)) {
  if (!page.intro) continue;
  storyPages[id + '-intro'] = {
    cue: page.intro.cue,
    en: [page.intro.en || page.en[0], page.en[1]],
    pl: [page.intro.pl || page.pl[0], page.en[1]]
  };
}

// One media element keeps playback on the same user-activated channel on phones.
const Narrator = (() => {
  const player = document.querySelector('#narration');
  const controls = document.querySelector('#reader');
  const read = document.querySelector('#read');
  const languages = controls.querySelectorAll('[data-lang]');
  let scene, language, caption, active;

  function translate(lang) {
    if (language === lang) return;
    language = lang;
    for (const button of languages) button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    caption(lang, storyPages[scene][lang]);
  }
  function updateButton(button) {
    const playing = active?.button === button;
    const id = button.dataset.track || scene;
    button.querySelector('use').setAttribute('href', playing ? '#stop' : '#listen');
    button.querySelector('span').textContent = playing ? 'Stop' : button.dataset.label || 'Listen';
    button.title = playing ? 'Stop narration' : id === 'letter'
      ? 'Listen to Owl’s letter in English, then read it in Polish' : id === 'clues'
      ? 'Listen to the picnic clues in English, then Polish' : 'Listen in English, then Polish';
    button.setAttribute('aria-label', button.title);
    button.classList.toggle('reading', playing);
    button.style.removeProperty('--elapsed');
  }
  function stop() {
    if (!active) return;
    const {button, line} = active;
    clearTimeout(active.timeout);
    active = null;
    player.pause();
    line?.classList.remove('spoken');
    updateButton(button);
  }
  function play(onError, button = read, display = translate) {
    if (document.hidden) return;
    stop();
    const id = button.dataset.track || scene;
    const turn = active = {onError, button, display, page: storyPages[id]};
    display('en');
    if (id === 'letter') {
      const container = button === read ? document.querySelector('#invitation') : document.querySelector('#dialog-letter');
      turn.lines = container.querySelectorAll('h2, h3, p');
    }
    button.classList.remove('needs-tap');
    updateButton(button);
    // A browser can leave play() pending indefinitely when its media loader
    // loses the connection. Keep the written version and replay available.
    turn.timeout = setTimeout(() => {
      if (active === turn && !player.currentTime) fail(new Error('Audio stalled'));
    }, 10000);
    player.src = 'assets/narration/' + id + '.mp3';
    player.play().then(() => {
      if (active !== turn) return;
      clearTimeout(turn.timeout);
      turn.started = true;
      sync();
    }).catch(error => {
      if (active === turn) fail(error);
    });
  }
  function fail(error) {
    if (!active) return;
    const {button, onError} = active;
    stop();
    button.classList.add('needs-tap');
    onError(error);
  }
  player.addEventListener('error', () => { if (player.error) fail(player.error); });
  function sync() {
    if (!active?.started || !player.duration) return;
    const {page, button, lines} = active;
    const t = player.currentTime;
    if (page.cue != null) active.display(t >= page.cue ? 'pl' : 'en');
    if (lines) {
      const line = lines[page.paragraphs.filter(time => t >= time).length];
      if (line !== active.line) {
        active.line?.classList.remove('spoken');
        line?.classList.add('spoken');
        active.line = line;
      }
    }
    button.style.setProperty('--elapsed', (100*t/player.duration)+'%');
  }
  player.addEventListener('timeupdate', sync);
  player.addEventListener('ended', () => {
    if (!active || !player.ended) return;
    active.display('pl');
    stop();
  });

  return {
    show(id, display) {
      stop();
      scene = id;
      language = null;
      caption = display;
      read.classList.remove('needs-tap');
      read.hidden = false;
      translate('en');
      updateButton(read);
    },
    get reading() { return !!active; },
    get dialogReading() { return !!active && active.button !== read; },
    translate, play, stop
  };
})();
