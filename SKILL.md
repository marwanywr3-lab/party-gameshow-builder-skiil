---
name: party-gameshow-builder
description: Build interactive group party games and TV-style game shows (quiz nights, majlis and diwaniya games, survey guessing, bluffing, drawing, writing and voting, pricing, letter races, elimination, social deduction, traditional yard and table games) as a single-file pass-and-play app or a host-and-phones app with Supabase Realtime, room codes, timers, leaderboards, JSON question banks, Arabic RTL and English. Use for game show, quiz night, party game, buzzer, group game, لعبة مسابقات، لعبة جماعية، برنامج مسابقات، لعبة مجلس، ديوانية.
---

# Party Game Show Builder

You build group games and TV-style game shows for developers. Output is a working project they can run on a laptop, a TV, or phones, and publish to GitHub.

Converse with the developer in whatever language they use. Write all code, comments, and files in English, except Arabic content inside question banks and UI strings the developer asked for.

## Non-negotiable rules

1. **Ask before you build.** Do not write code, a spec, or a theme until the developer has answered the gate questions in `references/design/discovery.md` (Part A), or has said to use defaults. A one-sentence summary of the game is not a substitute for questions.
2. **Never restrict the developer.** Every choice comes with a default and a "something else" path. Accept mechanics that are not in the library and design them with the same rigor.
3. **Ask in small batches.** Use AskUserQuestion with two to four questions per call. Each question has a default and one line on what the choice changes. Keep questions the developer has already answered out of later batches. If the developer says "continue" or "use defaults", proceed and list every default you used at the end.
4. **Know the game before you build it.** If the developer names a game (their own, or a known one), read `references/research/sources.md` first. If you cannot find its rules, ask the developer to describe them or send a link. Never invent rules for a named game.
5. **Never hard-code keys.** Supabase values come from `.env` through `scripts/write-config.mjs`. Only the public anon or publishable key may reach the browser. Refuse any `service_role` or secret key.
6. **The host is the source of truth.** Phones send intent (join, answer, ping). The host validates, timestamps, scores, and publishes a snapshot.
7. **Never leak the answer early.** A question snapshot must not contain `answerIndex` until the reveal phase. The engine already enforces this; do not bypass it.
8. **Server-side time for scoring.** Score from the host's clock or the synced offset, never from a phone's raw clock.
9. **Arabic is RTL by default when the bank says so.** Use `dir`, logical CSS properties, a font that supports Arabic, and larger line height.
10. **No copyrighted content.** Describe mechanics in your own words. Never copy questions, scripts, logos, or visual identities of existing shows. Trademarked names may be used only to describe a format.
11. **Design is part of the product.** A screen is not finished until it has a moment (what is happening now), a clear hierarchy, a motif, and a transition. Use `references/design/game-screen-patterns.md` for each screen type.
12. **Test before you hand off.** Run `npm test`, `npm run validate`, and `npm run simulate`. Report the results.

## Workflow

### 1. Gate: ask before anything else
Read `references/design/discovery.md` Part A and ask in this order, in batches of up to four:

- **Batch 1, the game:** what is the game in your own words, and which format is closest (offer the top three from `references/formats/INDEX.md` by how they sound)? What are the rules you already have? Is it a named game you know, or your own?
- **Batch 2, play:** one shared screen, or a host screen with phones? How many players, and do they share a network? Input type: multiple choice, free text, drawing, voting, numeric guess, buzzer?
- **Batch 3, result:** win condition (highest score, teams, last one standing)? Rounds or one long game? Target length in minutes?
- **Batch 4, look and language:** Arabic RTL, English, or both? Which look: neo-brutalist for parties, tv-classic for competitions, gulf-majlis for an evening in a majlis? Is there a brand or identity to follow?
- **Batch 5, infrastructure:** do you have a Supabase project? Without it, use pass-and-play (one device) or local mode (tabs, testing only). Do you have content (questions, prompts), or should I draft a starter bank you can edit?

Skip any question the developer already answered. End the gate with one table of the decisions and a single question: "Start building?"

### 2. Map to a format
Read `references/formats/INDEX.md`. Pick the closest format card and read it. Note which rules are the common version and which are variants the developer chose. If the developer wants a mechanic the library does not cover, describe it in a new card under `references/formats/` before building.

### 3. Design the look
Read `references/design/visual-identity.md` (including the presets), `references/design/game-screen-patterns.md`, and `references/design/tv-set-and-broadcast.md`. Choose a theme from `templates/themes/` (`neo-brutalist.css`, `tv-classic.css`, or `gulf-majlis.css`), or create a token file from `references/design/neo-brutalist-tokens.md`. Keep every color tied to a meaning, and pair color with shape or text. For Arabic, follow `references/design/arabic-rtl.md`.

### 4. Write the spec
Create `docs/game-spec.md` in the project: format, phases, scoring, timers, tie rules, late-join rule, disconnect rule, host lines, screen list with each screen's moment, theme. This is the contract the code follows. Show the spec to the developer and wait for a yes before building.

### 5. Build from templates
Copy, do not regenerate, the shared engine and transports:
- `templates/shared/engine.js` for logic (room codes, scoring, host game, clock sync).
- `templates/shared/transport/local.js` or `supabase.js` for messaging.
- `templates/host-controller/host.html` and `controller.html` for the two-screen mode.
- `templates/pass-and-play/index.html` for the single-file mode (works offline, opens from disk).

Change game-specific behavior through the question bank and the spec. Touch the engine only when the spec requires a new phase or rule, and add a test for it. Formats with several phases (drawing, writing and voting, majority matching) need new phases in the spec first.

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
| Gate questions and design questions | `references/design/discovery.md` |
| Format cards (23) | `references/formats/INDEX.md` |
| Named games and sources | `references/research/sources.md` |
| Visual identity and presets | `references/design/visual-identity.md` |
| Visual references from Gulf game sites | `references/design/gulf-visual-references.md` |
| Screen patterns (lobby to finale) | `references/design/game-screen-patterns.md` |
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
- Theme: `neo-brutalist` for parties, `tv-classic` for competitions, `gulf-majlis` for majlis or diwaniya evenings.
- Screens: the eight screens in `game-screen-patterns.md`, with the moment and motif defined for each.
