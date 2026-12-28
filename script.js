const $ = id => document.getElementById(id);
const svg = $('clock');
const CX = 724, CY = 550;   // pivot (centre of the green hub) in artwork pixels
// box: where the hand sits in the artwork, base: the angle it was drawn at, len: reach from the pivot
const HANDS = {
  hour:   { box: [716, 528, 900, 668],   base: 120, len: 200 },
  minute: { box: [674, 293, 772, 539], base: 0,   len: 260 }
};
// time = minutes past 12:00 (0-719), the only source for both hands and the display
const state = { time: 240, questions: [], index: 0, drag: null, run: 0, lastReplay: 0 };
const player = new Audio();
let chimes;

for (const [name, { box }] of Object.entries(HANDS)) {
  const [x1, y1, x2, y2] = box;
  Object.entries({ x: x1, y: y1, width: x2 - x1, height: y2 - y1 })
    .forEach(([k, v]) => $(name).setAttribute(k, v));
}

// seven-segment digits, drawn in a 42 x 62 cell
const SEG = {
  a: '3,0 39,0 31,8 11,8', g: '4,31 10,27 32,27 38,31 32,35 10,35', d: '11,54 31,54 39,62 3,62',
  f: '0,3 8,11 8,26 0,30', b: '42,3 42,30 34,26 34,11', e: '0,32 8,36 8,51 0,59', c: '42,32 42,59 34,51 34,36'
};
const DIGITS = ['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abcdfg'];

function updateDigitalDisplay() {
  const hour = Math.floor(state.time / 60) || 12;
  const text = `${hour}:${String(state.time % 60).padStart(2, '0')}`;
  let x = 0, out = '';
  for (const ch of text) {
    if (ch === ':') {
      out += `<path d="M${x + 3} 16h10v10h-10zM${x + 3} 38h10v10h-10z"/>`;
      x += 28;
    } else {
      out += [...DIGITS[ch]].map(s => `<polygon points="${SEG[s]}" transform="translate(${x})"/>`).join('');
      x += 51;
    }
  }
  const width = x - 9;
  const scale = Math.min(1, 208 / width);
  $('digits').innerHTML = out;
  $('digits').setAttribute('transform', `translate(${CX - width * scale / 2} 669) scale(${scale} 1)`);
  svg.setAttribute('aria-label', `Clock showing ${text}`);
}

function setTime(time) {
  state.time = ((time % 720) + 720) % 720;
  const angles = { hour: state.time / 2, minute: (state.time % 60) * 6 };
  for (const name in HANDS)
    $(name).setAttribute('transform', `rotate(${angles[name] - HANDS[name].base} ${CX} ${CY})`);
  updateDigitalDisplay();
}

// pointer position relative to the pivot: angle clockwise from 12, and distance
function pointer(e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const dx = p.x - CX, dy = p.y - CY;
  return { angle: (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, r: Math.hypot(dx, dy) };
}

function handAt({ angle, r }) {
  const hit = name => {
    const hand = name === 'hour' ? state.time / 2 : (state.time % 60) * 6;
    const diff = (angle - hand) * Math.PI / 180;
    return r > 30 && r < HANDS[name].len + 25 && Math.cos(diff) > 0 && Math.abs(r * Math.sin(diff)) < 55;
  };
  const hour = hit('hour'), minute = hit('minute');
  if (hour && minute) return r < 170 ? 'hour' : 'minute';   // overlapping: inner part is the hour hand
  return hour ? 'hour' : minute ? 'minute' : null;
}

function handleHandPointerDown(e) {
  const hand = handAt(pointer(e));
  if (!hand || state.drag || state.locked) return;
  state.drag = { hand, id: e.pointerId };
  svg.setPointerCapture(e.pointerId);
  e.preventDefault();
}

function handleHandPointerMove(e) {
  if (!state.drag) { svg.style.cursor = handAt(pointer(e)) ? 'grab' : ''; return; }
  if (e.pointerId !== state.drag.id) return;
  const { angle, r } = pointer(e);
  if (r < 30) return;   // dead zone at the hub
  if (state.drag.hand === 'hour') return setTime(Math.round(angle * 2));
  // shortest way round, so crossing 12 carries the hour forward or back
  const diff = ((Math.round(angle / 6) - state.time % 60 + 90) % 60) - 30;
  setTime(state.time + diff);
}

function handleHandPointerUp(e) {
  if (state.drag && e.pointerId === state.drag.id) {
    state.drag = null;
    checkAnswer();   // on release, so sweeping past the answer does not count
  }
}

// only times with their own minute clip; there is also no 11 oclock.mp3
function createQuestionPool() {
  const pool = [];
  for (let hour = 1; hour <= 12; hour++)
    for (let minute = 0; minute < 60; minute += 5)
      if (!(hour === 11 && minute === 0)) pool.push({ hour, minute });
  return pool;
}

// Fisher-Yates, then take the first n (no repeats)
function shuffleWithoutReplacement(list, n) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, n);
}

// 1:00 = "1 oclock"; 1:05 = "1" + "05"
function clipsFor({ hour, minute }) {
  const clips = ['set the clock to.mp3'];
  if (minute === 0) clips.push(`oclock/${hour} oclock.mp3`);
  else clips.push(`hours/${hour}.mp3`, `Minutes/${String(minute).padStart(2, '0')}.mp3`);
  return clips.map(c => encodeURI(`assets/AUDIOS/${c}`));
}

const toTime = ({ hour, minute }) => (hour % 12) * 60 + minute;

// correct answer: chime, 1 second pause, then the next question on its own
function checkAnswer() {
  if (state.time !== toTime(state.questions[state.index])) return;
  state.locked = true;   // no dragging or replay until the next question starts
  state.run++;           // stop the question audio if it is still playing
  player.pause();
  chime();
  setTimeout(() => {
    state.locked = false;
    if (state.index < 9) { state.index++; return showQuestion(); }
    $('game').hidden = true;   // after question 10, back to the start image
    $('start').hidden = false;
  }, 1600);   // about 0.6 s of chime + 1 s pause
}

// short rising three-note "correct" sound, generated so no extra file is needed
function chime() {
  [523, 659, 784].forEach((freq, i) => {
    const osc = chimes.createOscillator(), gain = chimes.createGain();
    const t = chimes.currentTime + i * 0.12;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(gain).connect(chimes.destination);
    osc.start(t);
    osc.stop(t + 0.35);
  });
}

function playClip(src) {
  return new Promise(resolve => {
    player.onended = resolve;
    player.onerror = () => { console.error('Could not load', src); resolve(); };
    player.src = src;
    player.play().catch(err => { console.error('Could not play', src, err); resolve(); });
  });
}

async function playQuestion(question) {
  const run = ++state.run;   // a newer run cancels this one
  player.pause();
  for (const src of clipsFor(question)) {
    await playClip(src);
    if (run !== state.run) return;
  }
}

function showQuestion() {
  playQuestion(state.questions[state.index]);
}

function startGame() {
  state.questions = shuffleWithoutReplacement(createQuestionPool(), 10);
  // the clock starts at 4:00, so that cannot be the first question
  if (toTime(state.questions[0]) === 240) state.questions.reverse();
  chimes ||= new AudioContext();
  chimes.resume();
  state.index = 0;
  $('start').hidden = true;
  $('game').hidden = false;
  setTime(240);
  showQuestion();
}

function replayCurrentQuestion() {
  if (state.locked || Date.now() - state.lastReplay < 500) return;
  state.lastReplay = Date.now();
  playQuestion(state.questions[state.index]);
}

$('start').addEventListener('click', startGame);
$('replay').addEventListener('click', replayCurrentQuestion);
svg.addEventListener('pointerdown', handleHandPointerDown);
svg.addEventListener('pointermove', handleHandPointerMove);
svg.addEventListener('pointerup', handleHandPointerUp);
svg.addEventListener('pointercancel', handleHandPointerUp);
setTime(state.time);
