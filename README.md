# Day One at Nexora (SAERG)

A first-person 3D escape room for the browser. Two days, seven attacks (six social
engineering attacks and ransomware), a quiz before and after, and a short survey.

## Run it

Needs Node.js (LTS).

```
npm install
npm run dev      # play while you edit
npm test         # scoring, days, endings, badges, name rules, content checks
npm run build    # finished website in dist/
```

Some hosts do not serve `.glb` models. `npm run build:share` makes `dist-share/`, the same
game with the characters packed into one JSON file. The shared link uses that version.

`dist/` uses relative addresses, so it works on GitHub Pages or any web host.

## Open it in VS Code

1. In VS Code press Ctrl+Shift+P (Cmd+Shift+P on a Mac), choose **Git: Clone**, and paste this repository's address.
2. Sign in to GitHub when asked, choose a folder, then **Open**.
3. In Terminal > New Terminal run `npm install` once, then `npm run dev`, and open the address it prints.
4. To save changes to GitHub: Source Control (Ctrl+Shift+G), write a message, **Commit**, then **Sync Changes**.

## Phones

The game detects a touch screen: left thumb walks, right thumb looks, a tap uses an object.
It works upright or sideways. To try your own copy on a phone on the same Wi-Fi, run
`npm run dev -- --host` and open the Network address it prints.

## Tension

`src/core/tension.ts` turns time left, breaches and hesitation into one level that drives the
heartbeat, drone, dark screen edge, unsteady view, light flicker and warnings. Players can choose
**Low** under Pause > Settings. Lights never flash more than three times a second.

## Voices

The voices in `public/assets/audio/voice/` are computer-made. Each character has a voice designed from a
written description (age, job, mood, Malaysian English accent); no real person was copied. The scripts are in
`scripts/voices/`: `cast.py` describes the voices, `script.py` holds the lines. The first recordings are in
`assets-source/voice-original/`. To go back, or to use your own, copy an `.mp3` with the same name
over the file. Keep `subtitle` in `src/data/voice.json` the same as what is said.

## Where things are

| Folder | What is in it |
|---|---|
| `src/data/` | All wording: scenarios, quizzes, survey, voice subtitles, screen text |
| `src/core/` | Rules and scoring, the pausable clock, sound, settings, event log |
| `src/world/` | The office and pantry (built in code), characters, movement |
| `src/scenarios/` | Runs any scenario from `scenarios.json`, plus its 3D scenes |
| `src/ui/` | HUD, menus, quiz, survey, ending, thank-you |
| `results-sheet/` | The Google Sheet script that collects results, and how to set it up |
| `public/assets/` | Characters, poster, voices, sound effects |

## Before the study

- `src/data/text.json`: the consent sheet is a placeholder. The game asks for a name and saves results in Google Sheets, so your ethics approval must cover both.
- `src/data/quiz.json`: both quizzes are drafts to replace with validated items.
- `src/data/survey.json`: the MEEGA+ items are placeholders.

## Collecting data

Every player's quiz answers, choices and feedback go to a private Google Sheet. Set it up once,
in about 10 minutes, with [results-sheet/SETUP.md](results-sheet/SETUP.md), then put its web app
address in `src/data/study.json`.

- The `Players` tab has one row per player, ready for SPSS or Excel. `Events` has everything they did.
- An answer waits in the player's browser until the sheet confirms it. The thank-you screen says
  when everything is saved.
- `npm run dev` and `?debug=1` never send, so your own tests stay out of the study.
- While the address is empty, results stay in each player's browser. `?researcher=1` adds a download
  button to the thank-you screen.
- Players must use the game on a normal web host. The preview link on claude.ai blocks sending.

## Testing links

`?debug=1` shows the frame rate and position. `&speed=3` runs the game clock faster, and
`&start=` jumps to: `tutorial`, `phishing`, `baiting`, `tailgating`, `ransomware`, `exit1`, `day2`,
`smishing`, `vishing`, `shoulderSurfing`, `exit2`, `ending`.

## Credits

- Daniel: "company employee" (https://sketchfab.com/3d-models/company-employee-ce4765710ce34e9598acb6ef58b37675)
  by alyzaak (https://sketchfab.com/alyzaak), licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)
- Aina: Ready Player Me avatar.
- Animations: Ready Player Me Animation Library (https://github.com/readyplayerme/animation-library),
  licensed for use with Ready Player Me avatars. Check its terms before publishing, because Daniel and the courier are not Ready Player Me avatars.
- Voices: made with Qwen3-TTS 1.7B (Apache-2.0).
- 3D engine: Babylon.js (Apache-2.0).
