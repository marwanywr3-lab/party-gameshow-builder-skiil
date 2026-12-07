# party-gameshow-builder

An open-source **skill for Claude Code and OpenAI Codex** that helps developers build group party games and TV-style game shows: quizzes, survey guessing, bluffing, pricing games, letter puzzles, elimination challenges, word guessing, and social deduction.

The skill brings three things:

- **A format library:** 23 game formats, each with the flow, default rules, edge cases, and variants. It covers TV game shows (Family Feud-style survey guessing, Price Is Right-style pricing, Millionaire-style ladders, Jeopardy-style boards, Wheel of Fortune-style letter puzzles), party games (Fibbage-style bluffing, Quiplash-style writing and voting, Drawful-style drawing, Mafia-style social deduction), and Gulf and Arabic formats (category quizzes with lifelines, host-projected trivia packs, letter races, and traditional yard and table games).
- **Ready templates:** a shared game engine, a host screen, player phones, and a single-file pass-and-play app. Everything runs without a build step.
- **Design guidance:** a gate of questions before any build, visual identity presets (Gulf Majlis, Neo-Brutalist, TV Classic, Night Lamp, Field Day), screen patterns from lobby to finale, TV-set cues, and Arabic right-to-left typography.

Arabic (RTL) and English are both supported. The skill asks about the game before it builds: format, players, screen, rules, look, and language. You can answer "use defaults" at any time.

## What you get

| Mode | Needs | Best for |
|---|---|---|
| Pass & Play | A browser only. Opens from disk. | One screen, one device, friends in a room |
| Local | Two tabs in the same browser | Testing the host and player screens without a server |
| Host + phones (Supabase) | A free Supabase project | Players on their own phones, over the internet |

Features across modes: room codes, live timers, a live leaderboard, JSON question banks, and a host-authoritative engine that rejects late or duplicate answers.

## Quick start

Requirements: Node.js 18 or newer, and a modern browser.

```bash
git clone https://github.com/<your-user>/party-gameshow-builder.git
cd party-gameshow-builder

npm test                       # engine unit tests
npm run validate               # checks the sample question bank
npm run simulate               # 12 bots play a full game and invariants are checked
```

### Pass & Play (no server)

Open `templates/pass-and-play/index.html` in a browser, add players, and load a question bank JSON such as `examples/arabic-quiz/questions.json`.

### Host + player screens, local mode (testing)

Local mode uses `BroadcastChannel`, which only connects tabs of the **same browser on the same device**. It is for testing the screens without a server. Phones need Supabase mode.

```bash
npx serve .            # or: python3 -m http.server 8080
```

Open `http://localhost:8080/templates/host-controller/host.html?mode=local` in one tab, copy the join link shown on the page, and open it in a second tab.

### Host + phones, Supabase mode

1. Create a free project at supabase.com.
2. Copy the project URL and the **public** anon or publishable key.
3. Create `.env` from the template and fill in only the public values:

   ```bash
   cp .env.example .env
   ```

4. Generate the browser config (git-ignored):

   ```bash
   npm run config
   ```

5. Serve the folder and open `host.html?mode=supabase`. Players join from `controller.html?code=ROOM&mode=supabase`.

Never put a `service_role` or secret key in `.env`. The config script refuses to write one.

## Install the skill

### Claude Code

Personal (available in all your projects):

```bash
git clone https://github.com/<your-user>/party-gameshow-builder.git ~/.claude/skills/party-gameshow-builder
```

Project only (committed to one repository):

```bash
mkdir -p .claude/skills
git clone https://github.com/<your-user>/party-gameshow-builder.git .claude/skills/party-gameshow-builder
```

Start Claude Code and ask for a game, for example "build a survey-guessing game for my family". To confirm the skill is loaded, run `/skills`.

### OpenAI Codex

Codex reads skills from `~/.agents/skills/` (all projects) or `.agents/skills/` inside a repository. Each skill is a folder that contains `SKILL.md`.

```bash
# all projects
git clone https://github.com/<your-user>/party-gameshow-builder.git ~/.agents/skills/party-gameshow-builder

# or this repository only
mkdir -p .agents/skills
git clone https://github.com/<your-user>/party-gameshow-builder.git .agents/skills/party-gameshow-builder
```

If your Codex version does not pick up skills, add a line to `AGENTS.md` in your repository:

```markdown
For party or game-show projects, follow .agents/skills/party-gameshow-builder/SKILL.md.
```

## Repository layout

```
party-gameshow-builder/
├── SKILL.md                     # the skill: workflow, rules, defaults
├── references/
│   ├── formats/                 # 23 game-format cards + INDEX.md
│   ├── design/                  # discovery questions, identity presets, screen patterns, TV cues, Arabic RTL
│   ├── research/sources.md      # named games, what the sources said, what is still unknown
│   ├── realtime-protocol.md     # messages, clock sync, lifecycle
│   ├── security.md              # keys, what is and is not protected
│   └── question-bank.md         # JSON schema
├── templates/
│   ├── shared/engine.js         # pure game logic (no DOM, no network)
│   ├── shared/transport/        # local (BroadcastChannel) and Supabase Realtime
│   ├── host-controller/         # host screen, player phone, config example
│   ├── pass-and-play/index.html # single-file offline game
│   └── themes/                  # neo-brutalist, tv-classic, and gulf-majlis tokens
├── examples/                    # Arabic quiz and a bluffing round
├── scripts/                     # validate, simulate, write-config
└── tests/                       # node:test unit tests for the engine
```

## Question banks

A bank is a JSON file. Minimal example:

```json
{
  "title": "My quiz",
  "rtl": true,
  "scoring": "fast",
  "basePoints": 1000,
  "timeLimitMs": 20000,
  "questions": [
    { "id": "q1", "prompt": "…", "choices": ["A", "B", "C", "D"], "answerIndex": 2 }
  ]
}
```

Full schema: `references/question-bank.md`. Validate with `npm run validate -- path/to/bank.json`.

## Security notes

- The Supabase key in the browser is the **public** key. Its safety comes from what the project allows, not from secrecy.
- The host decides scores and timing, so a phone cannot change the result by altering its clock or sending extra answers.
- Broadcast channels are reachable by anyone who knows the room code. Do not use this skill for games that need confidentiality against other players. See `references/security.md`.

## Known limits

- The host's state lives in memory. Reloading the host screen ends the game.
- Realtime delivery depends on the network. Clock sync reduces timing error but cannot remove it.
- The themes name Arabic fonts such as Noto Kufi Arabic but do not load them. Install the font on the device, or host it yourself, for consistent Arabic typography offline.

## Contributing

Add a format card in `references/formats/` using the same structure as the existing cards: idea, flow, default rules, edge cases, variants, and a build note. Add tests for any engine change. Run `npm test` before opening a pull request.

Please do not add copyrighted questions, logos, or visual identities of existing shows.

## License

MIT. See `LICENSE`.
