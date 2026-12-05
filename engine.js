// Pure game logic shared by the host and the controllers.
// No DOM, no network. The host is the single source of truth.

export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

export function createRoomCode(length = 5, random = Math.random) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[Math.floor(random() * ROOM_ALPHABET.length)];
  }
  return code;
}

/**
 * Fast scoring: full base points at the first instant, half at the deadline.
 * Accuracy scoring: base points regardless of speed.
 */
export function computePoints({ basePoints, timeLimitMs, elapsedMs, scoring = 'fast' }) {
  if (scoring === 'accuracy') return basePoints;
  const ratio = Math.min(Math.max(elapsedMs / timeLimitMs, 0), 1);
  return Math.round(basePoints * (1 - ratio / 2));
}

export function validateQuestion(q) {
  const errors = [];
  if (!q || typeof q !== 'object') return ['question must be an object'];
  if (!q.id) errors.push('missing id');
  if (!q.prompt || typeof q.prompt !== 'string') errors.push('missing prompt');
  if (!Array.isArray(q.choices) || q.choices.length < 2) {
    errors.push('choices must be an array with at least 2 items');
  } else if (q.choices.length > 6) {
    errors.push('choices must have at most 6 items');
  } else if (q.choices.some((c) => typeof c !== 'string' || c.trim() === '')) {
    errors.push('every choice must be a non-empty string');
  }
  const max = Array.isArray(q.choices) ? q.choices.length - 1 : -1;
  if (!Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex > max) {
    errors.push('answerIndex out of range');
  }
  return errors;
}

const MAX_NAME = 20;

/**
 * Host-side game. Create it once on the host device and call the methods from
 * incoming messages. Every mutating method returns true when state changed.
 */
export function createHostGame({
  questions,
  scoring = 'fast',
  basePoints = 1000,
  timeLimitMs = 20000,
  allowLateJoin = true,
  clock = { now: () => Date.now() },
}) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error('questions must be a non-empty array');
  }
  questions.forEach((q, i) => {
    const errors = validateQuestion(q);
    if (errors.length) throw new Error(`Question #${i + 1} (${q?.id ?? '?'}): ${errors.join(', ')}`);
  });

  const state = {
    phase: 'lobby', // lobby | question | reveal | finished
    index: -1,
    players: {},
    answers: {},
    startedAt: null,
    deadline: null,
    lastResult: null,
    seq: 0,
  };

  const bump = () => { state.seq += 1; };

  function startQuestion(i) {
    if (i >= questions.length) {
      state.phase = 'finished';
      state.answers = {};
      state.lastResult = null;
      bump();
      return true;
    }
    state.index = i;
    state.phase = 'question';
    state.answers = {};
    state.lastResult = null;
    state.startedAt = clock.now();
    state.deadline = state.startedAt + timeLimitMs;
    bump();
    return true;
  }

  const api = {
    get state() { return state; },

    join(id, name) {
      if (!id || typeof name !== 'string' || name.trim() === '') return false;
      if (state.phase !== 'lobby' && !allowLateJoin) return false;
      const clean = name.trim().slice(0, MAX_NAME);
      if (state.players[id]) {
        if (state.players[id].name === clean) return false;
        state.players[id].name = clean;
      } else {
        // A late joiner is eligible from the next question onward.
        const joinedIndex = state.index + 1;
        state.players[id] = { id, name: clean, score: 0, joinedIndex };
      }
      bump();
      return true;
    },

    start() {
      if (state.phase !== 'lobby') return false;
      return startQuestion(0);
    },

    submit(id, choice) {
      if (state.phase !== 'question') return false;
      const now = clock.now();
      if (now > state.deadline) return false;
      const player = state.players[id];
      if (!player || player.joinedIndex > state.index) return false;
      if (state.answers[id]) return false;
      const q = questions[state.index];
      if (!Number.isInteger(choice) || choice < 0 || choice >= q.choices.length) return false;
      state.answers[id] = { choice, at: now };
      bump();
      return true;
    },

    reveal() {
      if (state.phase !== 'question') return false;
      const q = questions[state.index];
      const results = {};
      for (const [id, answer] of Object.entries(state.answers)) {
        const correct = answer.choice === q.answerIndex;
        const points = correct
          ? computePoints({
              basePoints,
              timeLimitMs,
              elapsedMs: answer.at - state.startedAt,
              scoring,
            })
          : 0;
        if (correct) state.players[id].score += points;
        results[id] = { correct, points };
      }
      state.lastResult = { correctIndex: q.answerIndex, results };
      state.phase = 'reveal';
      bump();
      return true;
    },

    next() {
      if (state.phase !== 'reveal') return false;
      return startQuestion(state.index + 1);
    },

    /** Call on an interval on the host. Closes the question when time is up. */
    tick() {
      if (state.phase === 'question' && clock.now() >= state.deadline) {
        return api.reveal();
      }
      return false;
    },

    /** Full question including the answer. Host device only. */
    current() {
      return state.index >= 0 ? questions[state.index] : null;
    },

    /** Public snapshot. Never contains answerIndex before the reveal. */
    snapshot() {
      const q = state.index >= 0 ? questions[state.index] : null;
      const showQuestion = q && state.phase !== 'finished';
      let question = null;
      if (showQuestion) {
        question = {
          id: q.id,
          prompt: q.prompt,
          choices: q.choices,
          category: q.category ?? null,
          media: q.media ?? null,
        };
        if (state.phase === 'reveal') question.answerIndex = q.answerIndex;
      }
      return {
        seq: state.seq,
        phase: state.phase,
        serverNow: clock.now(),
        index: state.index,
        total: questions.length,
        question,
        deadline: state.phase === 'question' ? state.deadline : null,
        answeredCount: Object.keys(state.answers).length,
        lastResult: state.phase === 'reveal' ? state.lastResult : null,
        players: Object.values(state.players)
          .map((p) => ({ id: p.id, name: p.name, score: p.score }))
          .sort((a, b) => b.score - a.score),
      };
    },
  };

  return api;
}

/**
 * Controller-side clock sync. Host replies to a ping with its own clock,
 * we estimate the offset assuming symmetric latency.
 */
export function createClockSync(localNow = () => Date.now()) {
  let offset = 0;
  return {
    onPong({ t0, hostNow }) {
      const t1 = localNow();
      const mid = (t0 + t1) / 2;
      offset = hostNow - mid;
    },
    serverNow() { return localNow() + offset; },
    get offset() { return offset; },
  };
}
