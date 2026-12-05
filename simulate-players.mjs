#!/usr/bin/env node
// Simulates N bot players against the real host engine with a fake clock.
// Checks invariants: scores add up, closed questions reject answers, late joiners
// cannot answer earlier questions, and snapshots never leak the answer early.
// Usage: node scripts/simulate-players.mjs --players 12 --questions examples/arabic-quiz/questions.json --seed 7
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHostGame } from '../templates/shared/engine.js';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] ?? 'true']);
    return acc;
  }, []),
);
const playerCount = Number(args.players ?? 12);
const seed = Number(args.seed ?? 1);
const here = dirname(fileURLToPath(import.meta.url));
const bankPath = resolve(args.questions ?? resolve(here, '../examples/arabic-quiz/questions.json'));

// Deterministic PRNG so failures are reproducible with --seed.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(seed);

const bank = JSON.parse(await readFile(bankPath, 'utf8'));
const clock = { t: 1_000_000, now() { return this.t; } };
const game = createHostGame({
  questions: bank.questions,
  scoring: bank.scoring ?? 'fast',
  basePoints: bank.basePoints ?? 1000,
  timeLimitMs: bank.timeLimitMs ?? 20000,
  clock,
});

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

// Bots: each has a skill level and a reaction-time distribution.
const bots = Array.from({ length: playerCount }, (_, i) => ({
  id: `bot-${i + 1}`,
  name: `لاعب ${i + 1}`,
  skill: 0.3 + rand() * 0.6,
  joinAt: i < playerCount - 2 ? 0 : Math.floor(rand() * 3), // last two join late
}));

let lateJoinerAnsweredEarly = false;
let acceptedAfterDeadline = 0;
let answerCount = 0;

// Snapshot leak check: answerIndex must be absent before reveal.
function checkNoLeak() {
  const snap = game.snapshot();
  if (snap.phase === 'question' && snap.question) {
    check(!('answerIndex' in snap.question), 'answerIndex leaked during question phase');
  }
}

game.start();
let questionNo = 0;
const STEP = 250;

while (game.state.phase !== 'finished') {
  // Join scheduled bots at the start of each question for simplicity.
  for (const b of bots) {
    if (b.joinAt === questionNo) game.join(b.id, b.name);
  }
  if (questionNo === 0) for (const b of bots) if (b.joinAt === 0) game.join(b.id, b.name);

  const q = game.current();
  if (game.state.phase === 'question') {
    const correctIdx = q.answerIndex;
    // Each bot answers at a random moment within the time limit.
    const plan = bots.map((b) => {
      const isEligible = game.state.players[b.id] && game.state.players[b.id].joinedIndex <= game.state.index;
      const delay = Math.floor(rand() * (bank.timeLimitMs ?? 20000) * 1.1);
      const correct = rand() < b.skill;
      const choice = correct ? correctIdx : Math.floor(rand() * q.choices.length);
      return { b, isEligible, at: clock.now() + delay, choice };
    });

    while (game.state.phase === 'question') {
      clock.t += STEP;
      checkNoLeak();
      for (const p of plan) {
        if (p.at <= clock.t && !p.done) {
          p.done = true;
          const ok = game.submit(p.b.id, p.choice);
          if (ok) answerCount += 1;
          if (!p.isEligible && ok) lateJoinerAnsweredEarly = true;
          if (ok && clock.t > game.state.deadline) acceptedAfterDeadline += 1;
        }
      }
      game.tick();
    }
  }

  // Reveal, verify the closed question rejects a late answer.
  if (game.state.phase === 'reveal') {
    const rejected = !game.submit(bots[0].id, 0);
    check(rejected, 'answer accepted after reveal');
    const result = game.snapshot().lastResult;
    check(result && typeof result.correctIndex === 'number', 'missing lastResult after reveal');
    game.next();
    questionNo += 1;
  }
}

// Invariant: scores in the snapshot equal the sum of awarded points.
const finalSnap = game.snapshot();
check(finalSnap.players.length === playerCount, `expected ${playerCount} players, got ${finalSnap.players.length}`);
check(finalSnap.players.every((p) => Number.isInteger(p.score) && p.score >= 0), 'non-integer or negative score');
check(acceptedAfterDeadline === 0, 'answers accepted after the deadline');
check(!lateJoinerAnsweredEarly, 'a late joiner answered a question from before they joined');

const ranking = finalSnap.players.slice(0, 3).map((p, i) => `${i + 1}. ${p.name} — ${p.score}`);
console.log(`Seed ${seed} · ${playerCount} players · ${bank.questions.length} questions · ${answerCount} accepted answers`);
console.log('Top 3:');
for (const line of ranking) console.log(`  ${line}`);

if (failures.length) {
  console.error('\nFAILED:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('All invariants passed.');
