# Set up the results sheet

Do this once, on a computer. It is free. You need a Google account; use the one your ethics
application names as the place where data is stored.

1. Open [sheets.new](https://sheets.new) and name the sheet, for example **Nexora study results**.
   Do not share it with anyone who should not see players' names.
2. Choose **Extensions > Apps Script**. Delete the few lines shown there.
3. Copy everything in [Code.gs](Code.gs), paste it there, and press **Save** (the disk icon).
4. Choose **Deploy > New deployment**. Press the gear next to "Select type" and choose **Web app**. Set:
   - **Execute as**: Me
   - **Who has access**: Anyone (not "Anyone with a Google account")
5. Press **Deploy**, then **Authorize access**, and choose your account. Google warns that it has not
   verified the app, because you just made it yourself: press **Advanced**, then **Go to … (unsafe)**,
   then **Allow**. The script can only use this one sheet.
6. Copy the **Web app** address. It starts with `https://script.google.com/` and ends with `/exec`.
7. Check it: open the address in a private window. It should say
   `The Nexora results sheet is ready.` If it asks you to sign in, "Who has access" is not **Anyone**.
   Some university accounts do not offer **Anyone**. Then use a personal Google account, if your
   ethics approval allows it.
8. Put the address in `src/data/study.json`, between the quotes after `"resultsUrl":`. Run `npm test`,
   which checks the address, then build and publish the game.
9. Play the published game once to the end. The thank-you screen should say "Your answers are saved",
   and your row should appear in **Players** when you reload the sheet.

## During the study

- **Players** is rebuilt each time you open or reload the sheet, or with
  **Nexora study > Update the Players sheet**. Do your analysis in a copy, because edits there are replaced.
- To export for SPSS or Excel: open **Players**, then **File > Download**.
- To remove your test, or a player who withdraws: delete their rows in **Events**, then reload.
- Before sharing data with anyone, delete the `name` column in a copy. The `code` column still tells players apart.

## What the columns in Players mean

| Column | Meaning |
|---|---|
| `completed` | `yes` when the player submitted the feedback form |
| `pre_score`, `post_score`, `gain` | Quiz marks out of 12, and the difference |
| `phishing_first_choice` | The first decision that counted: `safe`, `partly` or `unsafe`. The same for each attack |
| `phishing_evidence` | Clues proved on the first try, for example `2/3` |
| `phishing_seconds`, `_breaches`, `_flags_found`, `_reported` | Time to that first decision, breaches, red flags found, reported or not |
| `A1`, `B1`, … | 1 = right, 0 = wrong. `A1_answer` is the option chosen, counting from 1 |
| `sus_1` to `sus_10`, `sus_score` | SUS answers (1 to 5) and the standard score (0 to 100) |
| `meega_1`, …, `open_1`, `open_2` | The other survey answers, in the order of `survey.json` |

Only a player's first game counts here. Replays are kept in **Events**, marked `yes` under `replay`.

## If you change Code.gs later

Paste the new version, then **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**.
This keeps the same address. "New deployment" would give a different one.
