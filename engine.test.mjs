import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createHostGame,
  createRoomCode,
  computePoints,
  validateQuestion,
  createClockSync,
  ROOM_ALPHABET,
} from '../templates/shared/engine.js';

const Q = [
  { id: 'q1', prompt: 'A?', choices: ['x', 'y', 'z'], answerIndex: 1 },
  { id: 'q2', prompt: 'B?', choices: ['p', 'q'], answerIndex: 0 },
];

function makeClock(t = 1000) {
  return { t, now() { return this.t; } };
}

test('room codes use only the unambiguous alphabet', () => {
  for (let i = 0; i < 200; i++) {
    const code = createRoomCode(6);
    assert.equal(code.length, 6);
    for (const ch of code) assert.ok(ROOM_ALPHABET.includes(ch), `bad char ${ch}`);
  }
  assert.ok(!ROOM_ALPHABET.includes('0') && !ROOM_ALPHABET.includes('O'));
});

test('fast scoring: full points at 0ms, half at the deadline, clamped', () => {
  assert.equal(computePoints({ basePoints: 1000, timeLimitMs: 20000, elapsedMs: 0 }), 1000);
  assert.equal(computePoints({ basePoints: 1000, timeLimitMs: 20000, elapsedMs: 20000 }), 500);
  assert.equal(computePoints({ basePoints: 1000, timeLimitMs: 20000, elapsedMs: 99999 }), 500);
  assert.equal(computePoints({ basePoints: 1000, timeLimitMs: 20000, elapsedMs: -5 }), 1000);
});

test('accuracy scoring ignores speed', () => {
  assert.equal(computePoints({ basePoints: 800, timeLimitMs: 10000, elapsedMs: 9000, scoring: 'accuracy' }), 800);
});

test('validateQuestion catches bad shapes', () => {
  assert.deepEqual(validateQuestion(Q[0]), []);
  assert.ok(validateQuestion({ id: 'x', prompt: 'p', choices: ['a'], answerIndex: 0 }).length > 0);
  assert.ok(validateQuestion({ id: 'x', prompt: 'p', choices: ['a', 'b'], answerIndex: 5 }).length > 0);
  assert.ok(validateQuestion({ id: 'x', prompt: 'p', choices: ['a', ' '], answerIndex: 0 }).length > 0);
});

test('createHostGame rejects an invalid bank', () => {
  assert.throws(() => createHostGame({ questions: [{ id: 'bad' }] }));
  assert.throws(() => createHostGame({ questions: [] }));
});

test('full round: join, answer, reveal, score, finish', () => {
  const clock = makeClock();
  const game = createHostGame({ questions: Q, timeLimitMs: 10000, clock });
  assert.equal(game.join('a', 'Ali'), true);
  assert.equal(game.join('b', 'Bo'), true);
  assert.equal(game.start(), true);

  clock.t += 2000;
  assert.equal(game.submit('a', 1), true); // correct after 2s
  assert.equal(game.submit('b', 0), true); // wrong
  assert.equal(game.submit('a', 1), false, 'second answer rejected');

  assert.equal(game.reveal(), true);
  const snap = game.snapshot();
  assert.equal(snap.phase, 'reveal');
  assert.equal(snap.question.answerIndex, 1);
  assert.equal(snap.players[0].name, 'Ali');
  assert.equal(snap.players[0].score, 900); // 1000 * (1 - 0.2/2)

  assert.equal(game.next(), true);
  assert.equal(game.state.index, 1);
  game.reveal();
  game.next();
  assert.equal(game.snapshot().phase, 'finished');
});

test('answers after the deadline are rejected; tick() closes the question', () => {
  const clock = makeClock();
  const game = createHostGame({ questions: Q, timeLimitMs: 5000, clock });
  game.join('a', 'Ali');
  game.start();
  clock.t += 5001;
  assert.equal(game.submit('a', 1), false);
  assert.equal(game.tick(), true);
  assert.equal(game.state.phase, 'reveal');
});

test('snapshot never contains answerIndex during the question phase', () => {
  const clock = makeClock();
  const game = createHostGame({ questions: Q, clock });
  game.join('a', 'Ali');
  game.start();
  assert.equal('answerIndex' in game.snapshot().question, false);
});

test('late joiners cannot answer the current question', () => {
  const clock = makeClock();
  const game = createHostGame({ questions: Q, clock });
  game.join('a', 'Ali');
  game.start();
  game.join('late', 'Late');
  assert.equal(game.submit('late', 0), false);
  game.reveal();
  game.next();
  assert.equal(game.submit('late', 0), true, 'eligible from the next question');
});

test('joining with an empty or long name is sanitized', () => {
  const game = createHostGame({ questions: Q, clock: makeClock() });
  assert.equal(game.join('a', '   '), false);
  game.join('a', 'x'.repeat(50));
  assert.equal(game.snapshot().players[0].name.length, 20);
});

test('clock sync estimates the host offset from a ping/pong pair', () => {
  let local = 10_100; // time when the pong arrives
  const sync = createClockSync(() => local);
  // Ping sent at 9950, pong received at 10100, so the local mid-point is 10025.
  // The host clock is 500ms ahead at that moment, so hostNow is 10525.
  sync.onPong({ t0: 9_950, hostNow: 10_525 });
  local = 20_000;
  assert.equal(sync.serverNow(), 20_000 + 500);
});
