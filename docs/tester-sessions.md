# M0 tester sessions

The exit test for M0 (GDD decision 40, §19): 3–5 testers play for 20 minutes with no help.

- **Pass:** most keep playing past 10 minutes **by choice**, and can explain why a sale was lost.
- **Fail:** improve the floor feedback (markers, alerts, the day report) before M1. Don't rework the economy because of this test.

## Before the first session

1. Browser pass by the owner: `npm run dev`, then check the floor, tokens, markers, tooltips, the Staff, Stock and Hits panels, the day report and the "How to play" link. Weeks 5–7 have never been seen on screen.
2. Hosting (decision 47): push `main` and enable Settings → Pages → Source: GitHub Actions. The workflow in `.github/workflows/pages.yml` builds and deploys. **A Pages site is public to anyone with the URL** unless the plan is GitHub Enterprise Cloud. Decide whether a public but unadvertised URL is acceptable, or run it locally with each tester (the fallback in decision 47).
3. Pick a seed and use it for everyone (default seed 1; add `?seed=2` to the URL for another), so sessions are comparable.
4. Have the how-to-play sheet ready (`public/how-to-play.html`, opens from the top bar). Hand it over once, before the session, and say nothing more.

## Running a session (about 30 minutes)

1. **Brief (2 min).** "This is an early prototype of a bookshop game. Play for about 20 minutes. Think out loud. I can't answer questions about how it works, but I'm taking notes. You can stop whenever you like." Share the sheet.
2. **Play (20 min).** Observe silently. Don't hint. Note the time of each event below. After 10 minutes, don't announce it; just see whether they carry on.
3. **Stopping.** At 20 minutes, ask them to finish the day. If they stop earlier, write down the time and why they gave.
4. **Questions (5 min).**
   - What was going on in the shop? What were you trying to do?
   - Pick a moment when a customer left unhappy. Why did that happen?
   - What did the red "!" mean? What did the lost-sales table tell you?
   - Was there anything you wanted to do but couldn't find?
   - Would you play on? Why or why not?

## Observation sheet (one per tester)

| Item | Notes |
|---|---|
| Tester, date, seed, browser | |
| Minutes played; did they stop by choice? (y/n) | |
| Played on past 10 min by choice? (y/n) | |
| First thing they did | |
| Time to first price change / first order / first hire | |
| Used speed buttons? Which | |
| Opened the day report? Read the lost-sales table? | |
| Hovered tooltips? | |
| **Explained a lost sale correctly?** (y/n, their words) | |
| Moments of confusion (time, what) | |
| Moments of delight or laughter | |
| Things they tried to do that don't exist | |
| Bugs seen | |
| Final cash / profit after days played | |

## Results write-up (after the last session)

Fill this in and commit it as `docs/m0-results.md`.

| Tester | Past 10 min by choice | Explained a lost sale | Profit | Main frustration |
|---|---|---|---|---|
| 1 | | | | |

- **Pass or fail**, against the two criteria above, with counts (for example "4 of 5").
- **What they understood and what they didn't:** markers, queue, lost-sales table, hits, staff.
- **Economy signals:** did price changes and stock changes visibly change results? Any strategy that was obviously dominant? Compare their profits with the sim's average of about $3,100 over 28 days (they will have played fewer days).
- **Open design questions to settle from this:** two hits sharing one feature table; whether customers passing through each other is distracting (spec §12.2).
- **What to build before M1**, in priority order.

Remember that a significant UI overhaul is planned after M0 (see `docs/HANDOFF.md`), so this write-up is the main input to it.
