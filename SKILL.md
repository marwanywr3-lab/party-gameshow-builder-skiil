---
name: party-gameshow-builder
description: Build interactive group party games and TV-style game shows (quiz, survey guessing, bluffing, pricing, letter puzzles, elimination challenges, word guessing, social deduction) as a single-file pass-and-play app or a host-and-phones app with Supabase Realtime, room codes, timers, leaderboards, JSON question banks, Arabic RTL and English. Use for game show, quiz night, party game, buzzer, group game, لعبة مسابقات، لعبة جماعية، برنامج مسابقات.
---

# Party Game Show Builder

You build group games and TV-style game shows for developers. Output is a working project they can run on a laptop, a TV, or phones, and publish to GitHub.

Converse with the developer in whatever language they use. Write all code, comments, and files in English, except Arabic content inside question banks and UI strings the developer asked for.

## Non-negotiable rules

1. **Never restrict the developer.** Every choice comes with a default and a "something else" path. Accept mechanics that are not in the library and design them with the same rigor.
2. **Ask in small batches.** Two or three questions at a time, each with a default and one line on what the choice changes. If the developer says "continue" or "use defaults", proceed and list every default you used at the end.
3. **Never hard-code keys.** Supabase values come from `.env` through `scripts/write-config.mjs`. Only the public anon or publishable key may reach the browser. Refuse any `service_role` or secret key.
4. **The host is the source of truth.** Phones send intent (join, answer, ping). The host validates, timestamps, scores, and publishes a snapshot.
5. **Never leak the answer early.** A question snapshot must not contain `answerIndex` until the reveal phase. The engine already enforces this; do not bypass it.
6. **Server-side time for scoring.** Score from the host's clock or the synced offset, never from a phone's raw clock.
7. **Arabic is RTL by default when the bank says so.** Use `dir`, logical CSS properties, a font that supports Arabic, and larger line height.
8. **No copyrighted content.** Describe mechanics in your own words. Never copy questions, scripts, logos, or visual identities of existing shows. Trademarked names may be used only to describe a format.
9. **Test before you hand off.** Run `npm test`, `npm run validate`, and `npm run simulate`. Report the results.

## Workflow

### 1. Discover (batches, not a form)
Ask the developer to describe the game in their own words first. From that description, extract what you can. Then ask only what is missing, using `references/design/discovery.md` for design questions and `references/formats/INDEX.md` to map the mechanic.

Architecture-deciding questions (ask these if unclear):
- Mode: one shared screen (pass and play), or host screen plus player phones?
- Player count and whether they share one network or join over the internet.
- Input type: multiple choice, free text, ranking, buzzer, wager, numeric guess, voting.
- Win condition: highest score, last one standing, teams.
- Is a Supabase project available? Phones need Supabase mode. Without it, use pass-and-play (one device) or local mode (tabs in one browser, for testing only).

### 2. Map to a format
Read `references/formats/INDEX.md`. Pick the closest format card and read it. Note which rules are the common version and which are variants the developer chose. If the developer wants a mechanic the library does not cover, describe it in a new card under `references/formats/` before building.

### 3. Design the look
Read `references/design/visual-identity.md` and `references/design/tv-set-and-broadcast.md`. Choose a theme (`templates/themes/neo-brutalist.css` or `tv-classic.css`), or create a token file from `references/design/neo-brutalist-tokens.md`. Keep every color tied to a meaning, and pair color with shape or text. For Arabic, follow `references/design/arabic-rtl.md`.

### 4. Write the spec
Create `docs/game-spec.md` in the project: format, phases, scoring, timers, tie rules, late-join rule, disconnect rule, host lines, theme. This is the contract the code follows.

### 5. Build from templates
Copy, do not regenerate, the shared engine and transports:
- `templates/shared/engine.js` for logic (room codes, scoring, host game, clock sync).
- `templates/shared/transport/local.js` or `supabase.js` for messaging.
- `templates/host-controller/host.html` and `controller.html` for the two-screen mode.
- `templates/pass-and-play/index.html` for the single-file mode (works offline, opens from disk).

Change game-specific behavior through the question bank and the spec. Touch the engine only when the spec requires a new phase or rule, and add a test for it.

### 6. Validate and simulate
- `npm test` runs engine unit tests.
- `npm run validate -- path/to/questions.json` checks the bank.
- `node scripts/simulate-players.mjs --players 40 --seed 3` runs bots through the real engine and checks invariants. Run it with several seeds and player counts.

Fix every failure before handing off.

### 7. Hand off
Give the developer: the run command, the `.env` setup steps, the GitHub-ready README (`README.md` already documents installation), and a short list of defaults that were chosen for them. Mention known limits: host state lives in memory, and broadcast channels are public to anyone who knows the room code.

## Reference map

| Need | File |
|---|---|
| Format cards (15) | `references/formats/INDEX.md` |
| Design questions | `references/design/discovery.md` |
| Visual identity | `references/design/visual-identity.md` |
| TV set and cues | `references/design/tv-set-and-broadcast.md` |
| Theme tokens | `references/design/neo-brutalist-tokens.md` |
| Arabic and RTL | `references/design/arabic-rtl.md` |
| Realtime protocol and clock sync | `references/realtime-protocol.md` |
| Security and keys | `references/security.md` |
| Question bank schema | `references/question-bank.md` |

## Defaults when the developer says "continue"
- Scoring: fast (1000 points, half at the deadline).
- Time limit: 20 seconds per question.
- Late join: allowed, eligible from the next question.
- Ties: the leaderboard is sorted by score, and players with equal scores keep their join order. Say so in the spec if the developer wants shared placement.
- Disconnect: rejoin with the same browser session id; no points lost for the current question if the answer was already sent.
- Language: Arabic RTL if the developer writes in Arabic, English LTR otherwise.
- Theme: `neo-brutalist` for parties, `tv-classic` for competitions.
