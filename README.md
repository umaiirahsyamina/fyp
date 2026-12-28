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

## How it plays

There is no list of answers. The player works on the objects themselves: links, buttons, menus, a phone
keypad, a desk phone, things in the room, and things to say.

1. **Act.** An unsafe action shows what the attacker gains, costs time, and the player tries again.
2. **Prove it.** After a safe action the player marks what looked suspicious on the same screen. `decoys` are
   the normal things that should be left alone. Two tries; a wrong report costs 20 seconds.
3. **Get a clue.** Each attack solved gives a clue to one digit of the exit code (`codeClue`), answered by
   looking around the room. Clues are listed on the keypad and the Tab panel. A wrong code costs 15 seconds.

A small hint opens after 60 seconds on a step. A clearer one costs 30 seconds. Both are in `help`.
Day 1 lasts 12 minutes and Day 2 lasts 10. These numbers are in `src/core/rules.ts`; the steps are in
`src/data/scenarios.json`.

## Phones

The game detects a touch screen: left thumb walks, right thumb looks, a tap uses an object.
It works upright or sideways. To try your own copy on a phone on the same Wi-Fi, run
`npm run dev -- --host` and open the Network address it prints.

## Languages

The first screen lets the player choose English or Bahasa Melayu. To open the game in Malay, add
`?lang=ms` to the address (`?lang=en` for English). The choice is recorded with the results as the
event `language_set`. The voices stay in English; their subtitles are in Malay.

`src/data/ms.json` lists each English sentence with its Malay. To correct a translation, change the
text on the right. After changing or adding English wording, run `npm run check:malay`: it lists
what has no Malay yet. Until it has, the game shows the English.

The Malay survey is a direct translation, not a validated one. For the SUS there is a published,
validated Malay version for mobile apps (SKAMA): https://humanfactors.jmir.org/2018/2/e10308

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
| `src/data/ms.json` | The Bahasa Melayu wording |
| `src/core/` | Rules and scoring, the pausable clock, sound, settings, event log |
| `src/world/` | The office and pantry (built in code), characters, movement |
| `src/scenarios/` | Runs any scenario from `scenarios.json`, plus its 3D scenes |
| `src/ui/` | HUD, menus, quiz, survey, ending, personal results, thank-you |
| `public/assets/` | Characters, poster, voices, sound effects |

## Before the study

- `src/data/text.json`: the consent sheet is a placeholder. The game asks for a name, so your ethics approval must cover that.
- `src/data/quiz.json`: both quizzes are drafts to replace with validated items. Each has 6 questions; the last one
  covers ransomware and smishing together (`also`), so all seven attacks are asked about.
- `src/data/survey.json`: the MEEGA+ items are placeholders.

## The results page

After the survey the player sees their own quiz scores, which attacks fooled them and what to practise.
It comes last on purpose, so it cannot influence the second quiz or the survey. The wording is `results` in
`src/data/text.json`; the advice for each attack is its `debrief.lesson` in `src/data/scenarios.json`.
It lists every attack in `scenarios.json`, so a new one needs no change here.

## Collecting data

Without a server, events and the leaderboard stay in the player's own browser. Add
`?researcher=1` to the address to get a download button on the thank-you screen.

To collect everything in one place, run the analytics server from the `server/` folder
of the earlier `saerg` project, then build with its address:

```
VITE_API_URL=https://your-server.example npm run build
```

The server must also allow the address where the game is hosted.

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
