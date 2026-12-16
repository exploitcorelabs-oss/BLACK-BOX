# BLACK BOX: The Northstar Incident

A browser-based incident response investigation game. Teams play an incident response team at **Northstar Health**, a fictional clinic where patient appointments were altered overnight. They work through simulated emails, sign-in records, staff schedules, access logs and chat messages to find out what happened and recommend a response.

This is a safe, fictional training game. It does not connect to any real system, use real credentials or patient data, send email, or perform any real cyber operation. All names, systems and addresses are made up, and domains use the reserved `.example` top-level domain.

## Running the game

There is no build step and there are no dependencies. Any of these work:

- Open `index.html` directly in a modern browser.
- Or serve the folder, for example `python3 -m http.server 8000` and open <http://localhost:8000>.
- Or host the folder on any static host (GitHub Pages, Netlify, an internal web server).

Progress is saved in the browser's `localStorage`, so a refresh keeps the team name, current stage, answers, hints and start time. Use **Reset** in the header (with a confirmation step) to start over on that device.

## Game flow

1. Enter a team name.
2. Read or skip the four-scene story briefing (it can be reopened at any time from the header).
3. Read the mission screen and start the 90-minute countdown.
4. Solve six sequential stages. Each unlocks only after the previous one is answered correctly:
   1. **Spot the bait**: a suspicious email.
   2. **Who signed in?**: shift schedule and sign-in log.
   3. **Where did the account go?**: system map and access events.
   4. **What changed?**: change log and staff chat.
   5. **What should happen first?**: pick the three best response actions.
   6. **Final report**: a short structured incident report, partly pre-filled from earlier answers.
5. Submit the final flag.
6. See the score, the intended solution and the debrief, then play again if desired.

The timer creates urgency but never stops a team from finishing. After it reaches zero it counts overtime.

## Scoring (out of 100)

| Item | Points |
| --- | --- |
| Stage 1 | 10 |
| Stage 2 | 15 |
| Stage 3 | 15 |
| Stage 4 | 15 |
| Stage 5 | 20 |
| Stage 6, final report (3 per correct field) | 15 |
| Correct final flag | 10 |
| Each hint | −2, at most −12 in total |

The score never drops below zero.

## Sound

All sound effects are synthesised live with the Web Audio API, so there are no audio files to download. Correct answers, wrong answers, hints, stage unlocks and timer milestones each have their own sound, a few faint "anomaly" sounds play at random during the investigation, and capturing the flag plays a deliberately strange sequence. Sound can be switched off from the header, and the choice is remembered.

## Project structure

```
index.html            Page shell, header and dialogs
css/styles.css        All styles (dark navy, cyan and amber theme; responsive; reduced-motion aware)
js/game-content.js    ALL game content: story, evidence, questions, accepted answers, hints, scoring, flag, debrief
js/sound.js           Synthesised sound effects
js/app.js             Game logic, rendering, timer, scoring and persistence
```

## Instructor notes

- **Changing the content or the flag.** Everything an instructor may want to change is in `js/game-content.js`. The flag is `flag.answer` near the top of that file. Flag matching ignores capitalisation and surrounding whitespace, but the text itself must match exactly.
- **Answers are visible to anyone who looks.** This MVP checks answers and the flag in the browser, so a player can read them with the browser's developer tools or by opening `js/game-content.js`. That is acceptable for a classroom or practice session. **A public competition should validate answers and flags on a server**, keeping them out of the code sent to players, and should rate-limit submissions.
- **Accessibility.** All controls work with the keyboard, focus is clearly visible, screen changes and feedback are announced to screen readers, and animations are disabled for players who prefer reduced motion.
- **Resetting between sessions.** On shared machines, press **Reset** (or **Play again** at the end) before the next team starts.
