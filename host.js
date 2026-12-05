// Host screen: owns the game state, publishes snapshots, drives the timer.
// URL params:  ?mode=local|supabase  &bank=path/to/questions.json  &code=ABCDE
import { createHostGame, createRoomCode } from '../shared/engine.js';
import { createLocalTransport } from '../shared/transport/local.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const mode = params.get('mode') || 'local';
const bankUrl = params.get('bank') || '../../examples/arabic-quiz/questions.json';
const code = (params.get('code') || createRoomCode(5)).toUpperCase();

const bank = await (await fetch(bankUrl)).json();
const clock = { now: () => Date.now() };
const game = createHostGame({
  questions: bank.questions,
  scoring: bank.scoring ?? 'fast',
  basePoints: bank.basePoints ?? 1000,
  timeLimitMs: bank.timeLimitMs ?? 20000,
  clock,
});

let transport;
if (mode === 'supabase') {
  const { CONFIG } = await import('./config.js');
  const { createSupabaseTransport } = await import('../shared/transport/supabase.js');
  transport = await createSupabaseTransport({ url: CONFIG.supabaseUrl, anonKey: CONFIG.supabaseAnonKey, code });
} else {
  transport = createLocalTransport(code);
}

$('title').textContent = bank.title ?? 'برنامج المسابقات';
$('code').textContent = code;
const joinBase = new URL('controller.html', location.href);
joinBase.search = `?code=${code}&mode=${mode}`;
$('joinUrl').textContent = joinBase.toString();
$('status').textContent = `الوضع: ${mode}`;

let lastSentSeq = -1;

function publish() {
  transport.send({ type: 'snapshot', snapshot: game.snapshot() });
  lastSentSeq = game.state.seq;
  render();
}

function render() {
  const snap = game.snapshot();
  const q = game.current();
  $('category').textContent = q?.category ?? '';
  $('prompt').textContent = q ? q.prompt : 'اضغط "ابدأ" للبدء';

  const list = $('choices');
  list.replaceChildren();
  if (q) {
    q.choices.forEach((text, i) => {
      const li = document.createElement('li');
      li.textContent = text;
      if (snap.phase === 'reveal' && i === q.answerIndex) li.classList.add('correct');
      list.appendChild(li);
    });
  }

  $('answered').textContent =
    snap.phase === 'question' ? `أجاب ${snap.answeredCount} من ${snap.players.length}` : '';

  $('players').replaceChildren(
    ...snap.players.map((p) => {
      const li = document.createElement('li');
      li.textContent = p.name;
      return li;
    }),
  );
  $('board').replaceChildren(
    ...snap.players.map((p) => {
      const li = document.createElement('li');
      li.textContent = `${p.name} — ${p.score}`;
      return li;
    }),
  );

  $('start').disabled = snap.phase !== 'lobby';
  $('reveal').disabled = snap.phase !== 'question';
  $('next').disabled = snap.phase !== 'reveal';
}

function updateTimer() {
  const { phase, deadline } = game.snapshot();
  if (phase === 'question' && deadline) {
    const secs = Math.max(0, Math.ceil((deadline - clock.now()) / 1000));
    $('timer').textContent = String(secs);
  } else {
    $('timer').textContent = phase === 'finished' ? 'انتهت اللعبة' : '--';
  }
}

transport.onMessage((msg) => {
  if (!msg || typeof msg !== 'object') return;
  switch (msg.type) {
    case 'join':
      if (game.join(msg.id, msg.name)) publish();
      break;
    case 'answer':
      if (game.submit(msg.id, msg.choice)) publish();
      break;
    case 'ping':
      transport.send({ type: 'pong', to: msg.id, t0: msg.t0, hostNow: clock.now() });
      break;
    case 'hello':
      transport.send({ type: 'snapshot', snapshot: game.snapshot() });
      break;
    default:
      break;
  }
});

$('start').onclick = () => game.start() && publish();
$('reveal').onclick = () => game.reveal() && publish();
$('next').onclick = () => game.next() && publish();

setInterval(() => {
  if (game.tick()) publish();
  updateTimer();
}, 250);

render();
publish();
