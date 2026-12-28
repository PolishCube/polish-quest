# Polish Quest

[Play Polish Quest](https://polishcube.github.io/polish-quest/) in your browser. Owl needs your help to surprise Squirrel with a birthday picnic. Speak five Polish words to get bread for sandwiches, find Squirrel’s favourite apple and help your friends reach the secret garden before sunset.

## Install on a phone

1. Open the game online. In Chrome on Android, choose **Install app** or **Add to Home screen**. On iPhone or iPad, open the link in Safari and choose **Share → Add to Home Screen**.
2. Launch from the home-screen icon while online. The game saves about **6.9 MB** for the story, typing and listening.
3. Tap **Tap to speak** or choose **Settings → Save speech for offline play** to download another **36.5 MB**. Wait for **Ready offline, including speech** in Settings before switching to airplane mode.

The complete offline copy is about **43.4 MB**. Transfer size and device storage can differ. The speech files stay on demand until you start the microphone or save them in Settings. If the device clears its cache, reconnect once to download them again.

## Play

1. Read Owl’s letter and choose **To the bakery**. Tap the envelope during play to reread the letter and check your picnic plan.
2. Tap the speaker beside the Polish word to hear it.
3. Choose **Tap to speak** and allow microphone access. The first attempt takes a moment while the Polish speech model loads. Wait for **Listening** and say the word once. The game checks automatically after a pause. You can also press **Finish**.
4. Watch the scene change and follow each new clue. Choose **Surprise!** once the garden door opens.

| Place | What to say | Meaning |
| --- | --- | --- |
| Bakery | **chleb** | bread |
| Orchard | **jabłko** | apple |
| Forest spring | **woda** | water |
| Wise owl | **klucz** | key |
| Magic door | **otwórz** or **otwórz się** | open or open up |

Use **Type instead** and press Enter to play without a mic. You can leave out Polish accent marks. Use **Wordbook** to review words and **Settings** to hide answers, toggle sound effects or restart. The book survives a restart. After the picnic, choose **Try from memory** for a second trip.

## Speech and progress

The first four examples use recorded voices. The door command uses a local Polish system voice when available. If it is missing, the speaker shows a written guide. See [credits](credits.html) for sources and licences.

The listener checks a small Polish vocabulary locally. It may confuse similar sounds. It does not give a pronunciation score. The microphone stops after each attempt and when you switch away. The game does not store or upload voice recordings. It saves progress and preferences in browser storage when available. The installed app, another browser and the original Windows copy may each have separate saves.

## Development

Run `node tools/serve.cjs` from the repository root and open [the local game](http://127.0.0.1:8080/polish-quest/). The website runs from the root of `main` on GitHub Pages. Run `node tools/release.cjs` after edits and commit the updated `release.js`. Verify it with `node tools/release.cjs --check`. The service worker caches the story separately so changes to the game leave the same speech files in place.

With Node, Playwright and Chrome available, run `node tests/game.cjs --web --voice`. This starts a local server, checks installability, disconnects the browser and uses the included recordings through a simulated microphone. Add `--save` to download speech through Settings, `--pictures` for screenshots or supply the public HTTPS URL to test a deployment. To exercise the last voice prompt too, set `POLISH_OPEN_WAV` to a local recording of **otwórz**.

The web files are already built. To reproduce them, unpack [vosk-browser 0.0.8](https://registry.npmjs.org/vosk-browser/-/vosk-browser-0.0.8.tgz) in a work folder. Unpack [vosk-model-small-pl-0.22](https://alphacephei.com/vosk/models/vosk-model-small-pl-0.22.zip) there, rename the extracted model folder to `model`, and archive it with `tar -czf model.tar.gz model`. Run `node tools/pack-voice.cjs <work-folder>`. This creates the worker and the optional local-only archive used when opening index.html from disk. Then run `node tools/web-voice.cjs` to replace the dictation graph with the game's vocabulary and pack the compact web model. Repeat the latter step if you add new words to the grammar in `speech.js`. Regenerate the release manifest last.

[Art sources and prompts](ART.md) document the scene pairs and inventory artwork.
