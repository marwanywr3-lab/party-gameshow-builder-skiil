// Player phone: joins a room, sends answers, shows the question and countdown.
// URL params: ?code=ABCDE&mode=local|supabase
import { createClockSync } from '../shared/engine.js';
import { createLocalTransport } from '../shared/transport/local.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const code = (params.get('code') || '').toUpperCase();
const mode = params.get('mode') || 'local';

if (!code) {
  $('joinStatus').textContent = 'الرابط ناقص رمز الغرفة.';
  throw new Error('missing room code');
}

// Stable id per browser tab, so a reload rejoins as the same player.
const myId = sessionStorage.getItem('gameshow-id') || crypto.randomUUID();
sessionStorage.setItem('gameshow-id', myId);
let myName = sessionStorage.getItem('gameshow-name') || '';

const clock = createClockSync();
let transport;
let snapshot = null;
let answeredForIndex = -1;
let lastSnapshotAt = 0;

function send(msg) {
  transport?.send({ ...msg, id: myId });
}

function render() {
  if (!snapshot) return;
  const me = snapshot.players.find((p) => p.id === myId);
  if (!me && myName) send({ type: 'join', name: myName });

  $('board').replaceChildren(
    ...snapshot.players.map((p) => {
      const li = document.createElement('li');
      li.textContent = `${p.name} — ${p.score}`;
      return li;
    }),
  );

  const play = $('play');
  const q = snapshot.question;
  const showPlay = !!myName && !!q;
  play.hidden = !showPlay;
  $('join').hidden = showPlay || !!myName;
  if (!showPlay) return;

  $('category').textContent = q.category ?? '';
  $('prompt').textContent = q.prompt;

  const grid = $('choices');
  grid.replaceChildren();
  const inQuestion = snapshot.phase === 'question';
  const alreadyAnswered = answeredForIndex === snapshot.index;
  q.choices.forEach((text, i) => {
    const btn = document.createElement('button');
    btn.className = 'btn choice';
    btn.textContent = text;
    btn.disabled = !inQuestion || alreadyAnswered;
    if (snapshot.phase === 'reveal') {
      if (i === q.answerIndex) btn.classList.add('correct');
    }
    btn.onclick = () => {
      answeredForIndex = snapshot.index;
      send({ type: 'answer', choice: i });
      render();
    };
    grid.appendChild(btn);
  });

  let feedback = '';
  if (inQuestion && alreadyAnswered) feedback = 'تم إرسال إجابتك. انتظر الكشف.';
  if (snapshot.phase === 'reveal') {
    const r = snapshot.lastResult?.results?.[myId];
    feedback = r ? (r.correct ? `إجابة صحيحة +${r.points}` : 'إجابة خاطئة') : 'لم تجب على هذا السؤال';
  }
  if (snapshot.phase === 'finished') feedback = 'انتهت اللعبة. شكراً للمشاركة!';
  $('feedback').textContent = feedback;
}

function updateTimer() {
  if (!snapshot || snapshot.phase !== 'question' || !snapshot.deadline) {
    $('timer').textContent = '--';
    return;
  }
  const secs = Math.max(0, Math.ceil((snapshot.deadline - clock.serverNow()) / 1000));
  $('timer').textContent = String(secs);
}

function onMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'snapshot') {
    if (snapshot && msg.snapshot.seq < snapshot.seq) return; // ignore stale snapshots
    snapshot = msg.snapshot;
    lastSnapshotAt = Date.now();
    render();
  } else if (msg.type === 'pong' && msg.to === myId) {
    clock.onPong({ t0: msg.t0, hostNow: msg.hostNow });
  }
}

async function connect() {
  if (mode === 'supabase') {
    const { CONFIG } = await import('./config.js');
    const { createSupabaseTransport } = await import('../shared/transport/supabase.js');
    transport = await createSupabaseTransport({ url: CONFIG.supabaseUrl, anonKey: CONFIG.supabaseAnonKey, code });
  } else {
    transport = createLocalTransport(code);
  }
  transport.onMessage(onMessage);
  send({ type: 'hello' });
  if (myName) send({ type: 'join', name: myName });
  sendPing();
  $('joinStatus').textContent = '';
}

function sendPing() {
  send({ type: 'ping', t0: Date.now() });
}

$('joinBtn').onclick = () => {
  const name = $('name').value.trim();
  if (!name) return;
  myName = name.slice(0, 20);
  sessionStorage.setItem('gameshow-name', myName);
  send({ type: 'join', name: myName });
  $('join').hidden = true;
};

// Keep clock offset fresh and ask for a snapshot if the link went quiet.
setInterval(() => {
  updateTimer();
  if (transport) sendPing();
  if (snapshot && Date.now() - lastSnapshotAt > 5000) send({ type: 'hello' });
}, 1000);

connect().catch((err) => {
  $('joinStatus').textContent = `تعذر الاتصال: ${err.message}`;
});
