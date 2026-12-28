# Polish Quest

[Play Polish Quest](https://polishcube.github.io/polish-quest/) in your browser. Owl needs your help to surprise Squirrel with a birthday picnic. Speak five Polish words to get bread for sandwiches, find Squirrel’s favourite apple and help your friends reach the secret garden before sunset.

## Install on a phone

1. Open the game online. In Chrome on Android, choose **Install app** or **Add to Home screen**. On iPhone or iPad, open the link in Safari and choose **Share → Add to Home Screen**.
2. Launch from the home-screen icon while online. The game saves about **10.1 MB** for the illustrated story, narration, typing and word recordings.
3. Tap **Tap to speak** or choose **Settings → Save speech for offline play** to download another **36.5 MB**. Wait for **Ready offline, including speech** in Settings before switching to airplane mode.

The complete offline copy is about **46.6 MB**. Transfer size and device storage can differ. The speech recognition files stay on demand until you start the microphone or save them in Settings. If the device clears its cache, reconnect once to download them again.

## Updating the game

Open the game online. It checks for updates at launch, when you return or reconnect, and every 15 minutes while visible. A notice appears before the game reloads. You can finish your answer or recording or choose **Later**. If progress could not be saved, the game stays open.

If you still see an older version, choose **Settings → Refresh game files**. For older installations without this button, open the [update page](https://polishcube.github.io/polish-quest/update.html) in the same browser. A refresh keeps your quest, Wordbook, preferences and downloaded speech when the speech model is unchanged. Leave the browser’s site data intact. A failed download leaves the previous offline copy available.

## Play

1. Tap **Listen** to hear Owl’s full letter in English. The current paragraph lights up as you listen, then the Polish translation appears on screen. The letter stays open until you choose **To the bakery**. Use **EN** and **PL** to read at your own pace.
2. Listen to the scene in English, then Polish. The text switches with the recording. Tap the speaker beside the Polish word to hear just that word.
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

Tap the envelope during play to replay the letter, listen to the picnic clues or check your progress. The picnic clues, five challenges, five rewards and birthday ending each have a bilingual recording. **Stop** interrupts the reading. **Listen** starts it again from English. If your browser pauses automatic playback, tap the highlighted **Listen** button. Turn off **Read aloud automatically** in Settings to play on demand. Starting the microphone stops the narration.

In memory mode, each place opens with a clue in English, then Polish. The task stays on screen in English so you can recall the Polish word yourself. **Listen** replays the clue. **Show word** reveals the answer and makes the full recording available. Switching to typing keeps the narration playing. All five word examples are recorded and work offline. See [credits](credits.html) for sources and licences.

The listener checks a small Polish vocabulary locally. It may confuse similar sounds. It does not give a pronunciation score. The microphone stops after each attempt and when you switch away. The game does not store or upload voice recordings. It saves progress and preferences in browser storage when available. The installed app, another browser and the original Windows copy may each have separate saves.

## Development

Run `node tools/serve.cjs` from the repository root and open [the local game](http://127.0.0.1:8080/polish-quest/). The website runs from the root of `main` on GitHub Pages. Run `node tools/release.cjs` after edits and commit the updated `release.js`. Verify it with `node tools/release.cjs --check`. The service worker caches the story separately so changes to the game leave the same speech files in place.

With Node, Playwright and Chrome available, run `node tests/game.cjs --web --voice --narrate`. This starts a local server, checks installability, disconnects the browser and tests every scene recording, language change, replay and word through a simulated microphone. Add `--save` to download speech recognition through Settings, `--pictures` for screenshots or supply the public HTTPS URL to test a deployment. To try another recording of **otwórz**, set `POLISH_OPEN_WAV` to its local path.

Run `node tests/updates.cjs` with Chrome or add `--webkit` to simulate an update during play, a failed download, a manual refresh and a storage failure in a temporary browser profile.

The web files are already built. To reproduce them, unpack [vosk-browser 0.0.8](https://registry.npmjs.org/vosk-browser/-/vosk-browser-0.0.8.tgz) in a work folder. Unpack [vosk-model-small-pl-0.22](https://alphacephei.com/vosk/models/vosk-model-small-pl-0.22.zip) there, rename the extracted model folder to `model`, and archive it with `tar -czf model.tar.gz model`. Run `node tools/pack-voice.cjs <work-folder>`. This creates the worker and the optional local-only archive used when opening index.html from disk. Then run `node tools/web-voice.cjs` to replace the dictation graph with the game's vocabulary and pack the compact web model. Repeat the latter step if you add new words to the grammar in `speech.js`. Regenerate the release manifest last.

[Art sources and prompts](ART.md) document the scene pairs and inventory artwork.
