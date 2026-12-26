// The sheep at Psalm's gate (views/index.php): each one is a code change, and some are wolves in disguise.
(() => {
  const canvas = document.getElementById('gate_field');
  const ctx = canvas.getContext('2d');
  const log = document.getElementById('gate_log');
  const mergedCount = document.getElementById('gate_merged');
  const backCount = document.getElementById('gate_back');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const colors = { bg: '#fff', ink: '#000', red: '#c42020' };
  // # outline, o wool, x face. Two frames differ only in the legs.
  const body = [
    '....#####.......',
    '..##ooooo##.....',
    '.#ooooooooo####.',
    '#oooooooooo#xx##',
    '#ooooooooooxx.x#',
    '#ooooooooooxxxx#',
    '#oooooooooo#xx#.',
    '.#ooooooooo###..',
    '..#########.....',
  ];
  const legs = [['..##....##......', '..##....##......', '..##....##......'], ['...##..##.......', '..##....##......', '.##......##.....']];
  const wolfBody = [
    '...............#..#...',
    '...............##.##..',
    '......#..#..#.######..',
    '.....############o###.',
    '....##################',
    '...##############.....',
    '..##################..',
    '.##.###########.......',
    '##..##########........',
    '##..###....###........',
    '#...##......##........',
  ];
  const wolfLegs = [['....##.......##.......', '...##.........##......', '...#...........#......'], ['.....##....##.........', '......##..##..........', '......#....#..........']];
  const issues = ['TaintedSql', 'PossiblyNullArgument', 'UndefinedMethod', 'TaintedHardcodedSecret', 'InvalidArrayOffset', 'TaintedLlmPrompt'];

  let scale, W, H, gate, ground, sheep = [], serial = 1, tick = 0, merged = 0, back = 0, visible = false;

  function size() {
    const before = gate;
    scale = Math.round(canvas.clientHeight / 90);
    W = canvas.width = Math.ceil(canvas.clientWidth / scale);
    H = canvas.height = Math.ceil(canvas.clientHeight / scale);
    gate = Math.round(W * 0.6);
    ground = H - 16;
    // everyone keeps their place relative to the gate, so none skips the check
    if (before !== undefined) for (const s of sheep) { s.x += gate - before; s.home += gate - before; }
  }

  // Sheep walk in line behind `first`, or behind the last one still off screen
  function add(n, first) {
    for (let i = 0; i < n; i++) {
      const x = first !== undefined && !i ? first : Math.min(first ?? 0, ...sheep.map((s) => s.x)) - 24 - Math.random() * 8;
      const id = serial++;
      // 4 wolves in every 12, unevenly spaced
      sheep.push({ id, x, row: id % 3, dir: 1, wolf: (id * 7) % 12 < 4, state: 'walk', wait: 0, hop: 0 });
    }
  }

  function dither(x, y, w, h, step = 2) {
    ctx.fillStyle = colors.ink;
    for (let j = 0; j < h; j++) for (let i = (j % 2) * (step / 2); i < w; i += step) ctx.fillRect(x + i, y + j, 1, 1);
  }

  const topOf = (s) => ground - 11 - s.row * 7;
  // back to front, wolves last so that nothing hides them
  const layers = () => [...sheep].sort((a, b) => (a.caught ?? 0) - (b.caught ?? 0) || b.row - a.row);

  function drawSheep(s) {
    const y = topOf(s) - Math.round(Math.sin(s.hop / 14 * Math.PI) * 5);
    const moving = s.state === 'walk';
    // caught: flickers between sheep and wolf, then stays a wolf
    const red = s.caught && (s.wait < 22 || s.wait % 8 < 4);
    const gait = moving ? Math.floor(tick / (red ? 4 : 7) + s.id) % 2 : 0;
    const rows = red ? [...wolfBody, ...wolfLegs[gait]] : [...body, ...legs[gait]];
    rows.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === '.') return;
      ctx.fillStyle = c === 'o' ? colors.bg : red ? colors.red : colors.ink;
      ctx.fillRect(Math.round(s.x) + (s.dir > 0 ? i : row.length - 1 - i), y + 12 - rows.length + j, 1, 1);
    }));
  }

  function draw() {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, W, H);
    // hills, then main's meadow
    for (let x = 0; x < W; x++) {
      const hill = Math.round(ground - 34 - Math.sin(x / 47) * 9 - Math.sin(x / 19 + 2) * 4);
      ctx.fillStyle = colors.ink;
      ctx.fillRect(x, hill, 1, 1);
      for (let y = hill + 1; y < ground - 24; y++) if ((x + y * 2) % 5 === 0 && y % 2) ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, ground - 25, W, H);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(0, ground - 25, W, 1);
    dither(gate + 6, ground - 24, W - gate - 6, H - ground + 24, 6);
    // fence along the far side, gate posts in front
    ctx.fillStyle = colors.ink;
    for (let x = gate % 14; x < W; x += 14) if (Math.abs(x - gate) > 8) ctx.fillRect(x, ground - 34, 2, 12);
    ctx.fillRect(0, ground - 31, gate - 6, 1); ctx.fillRect(gate + 10, ground - 31, W, 1);
    ctx.fillRect(0, ground - 27, gate - 6, 1); ctx.fillRect(gate + 10, ground - 27, W, 1);
    ctx.fillRect(gate - 4, ground - 46, 4, 24);
    for (const s of layers()) drawSheep(s);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(gate + 4, ground - 38, 5, 50);
    // sign with Psalm's squiggle
    ctx.fillStyle = colors.bg;
    ctx.fillRect(gate - 20, ground - 62, 46, 17);
    ctx.strokeStyle = colors.ink;
    ctx.strokeRect(gate - 19.5, ground - 61.5, 45, 16);
    ctx.fillStyle = colors.ink;
    ['###..###..##..#...#...#', '#..#.#...#..#.#...##.##', '###..##..####.#...#.#.#', '#......#.#..#.#...#...#', '#....###.#..#.###.#...#'].forEach((row, j) => [...row].forEach((c, i) => c === '#' && ctx.fillRect(gate - 9 + i, ground - 59 + j, 1, 1)));
    ctx.fillStyle = colors.red;
    for (let i = 0; i < 23; i++) ctx.fillRect(gate - 9 + i, ground - 50 + [0, 1, 2, 1][i % 4], 1, 1);
  }

  function step() {
    tick++;
    for (const s of sheep) {
      if (s.hop) s.hop--;
      if (s.wait > 0) { s.wait--; continue; }
      if (s.x >= s.home) { s.state = 'graze'; continue; }
      s.state = 'walk';
      if (s.caught) s.dir = -1;
      const before = s.x;
      s.x += s.caught ? -1.98 : 0.504;
      if (s.dir > 0 && before < gate - 18 && s.x >= gate - 18) {
        s.wait = s.wolf ? 60 : 26;
        s.state = 'check';
        if (s.wolf) {
          s.caught = true;
          if (audio && !still.matches) alarm(audio);
          log.innerHTML = `Change ${s.id} is a wolf: <b>${issues[back % issues.length]}</b>, sent back`;
          backCount.textContent = ++back;
        } else {
          s.home = gate + 16 + Math.random() * (W - gate - 36);
          mergedCount.textContent = ++merged;
          log.textContent = `Change ${s.id}: 0 issues, through`;
        }
      }
    }
    // the meadow holds only so many: the oldest wander off
    const grazing = sheep.filter((s) => s.state === 'graze');
    if (grazing.length > (W - gate) / 11) grazing[0].home = Infinity;
    sheep = sheep.filter((s) => s.x < W + 20 && !(s.caught && s.x < -24));
  }

  const busy = () => sheep.some((s) => s.state !== 'graze' || s.hop);

  // A bleat is a buzzing voice, a throat that shakes it, and vowel formants.
  // The disguised wolf gets the pitch and the shake wrong, then slips into a growl.
  const voices = {
    sheep: { says: 'Baa.', pitch: [290, 345, 285], length: 0.75, shake: 9, vowel: [780, 1350, 2700], drive: 1 },
    fake: { says: 'Baa... grr?', pitch: [175, 235, 70], length: 1.15, shake: 5, vowel: [520, 1000, 1900], drive: 5 },
    wolf: { says: 'Grrr!', pitch: [85, 105, 62], length: 0.9, shake: 24, vowel: [380, 850, 1700], drive: 9 },
  };
  function bleat(audio, { pitch, length, shake, vowel, drive }, tune = 1) {
    const now = audio.currentTime + 0.01, end = now + length;
    const throat = new OscillatorNode(audio, { type: 'sawtooth', frequency: pitch[0] * tune });
    throat.frequency.linearRampToValueAtTime(pitch[1] * tune, now + length * 0.25);
    throat.frequency.exponentialRampToValueAtTime(pitch[2] * tune, end);
    const shaker = new OscillatorNode(audio, { frequency: shake });
    const tremble = new GainNode(audio, { gain: 0.6 });
    shaker.connect(new GainNode(audio, { gain: 0.4 })).connect(tremble.gain);
    shaker.connect(new GainNode(audio, { gain: pitch[0] * 0.05 })).connect(throat.frequency);
    const curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * drive) / Math.tanh(drive));
    const volume = new GainNode(audio, { gain: 0 });
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(0.5, now + 0.07);
    volume.gain.setValueAtTime(0.5, end - 0.2);
    volume.gain.linearRampToValueAtTime(0, end);
    throat.connect(new WaveShaperNode(audio, { curve })).connect(tremble);
    vowel.forEach((frequency, i) => tremble.connect(new BiquadFilterNode(audio, { type: 'bandpass', frequency, Q: 5 })).connect(new GainNode(audio, { gain: [1, 0.7, 0.3][i] })).connect(volume));
    volume.connect(audio.destination);
    for (const osc of [throat, shaker]) { osc.start(now); osc.stop(end); }
  }

  // Wolf detected: three quick 8-bit blips, the last one a tritone down
  function alarm(audio) {
    const now = audio.currentTime + 0.01;
    [[0, 880, 0.06], [0.08, 880, 0.06], [0.16, 622, 0.16]].forEach(([at, frequency, length]) => {
      const osc = new OscillatorNode(audio, { type: 'square', frequency });
      const volume = new GainNode(audio, { gain: 0.05 });
      volume.gain.setValueAtTime(0.05, now + at + length * 0.6);
      volume.gain.linearRampToValueAtTime(0, now + at + length);
      osc.connect(volume).connect(audio.destination);
      osc.start(now + at);
      osc.stop(now + at + length);
    });
  }

  function sheepAt(e) {
    const x = e.offsetX / canvas.clientWidth * W, y = e.offsetY / canvas.clientHeight * H;
    return layers().reverse().find((s) => x > s.x - 2 && x < s.x + (s.caught ? 24 : 18) && y > topOf(s) - 3 && y < topOf(s) + 14);
  }
  // Created by the first click: browsers allow no sound before it
  let audio;
  function unmute() {
    audio ??= new AudioContext();
    audio.resume();
  }
  canvas.onpointermove = (e) => { canvas.style.cursor = sheepAt(e) ? 'pointer' : ''; };
  canvas.onclick = (e) => {
    const s = sheepAt(e);
    if (!s) return;
    const voice = voices[s.caught ? 'wolf' : s.wolf ? 'fake' : 'sheep'];
    unmute();
    bleat(audio, voice, 1 + (s.id % 5 - 2) * 0.06);
    if (!still.matches) { s.hop = 14; play(); }
    log.textContent = `Change ${s.id}: “${voice.says}”`;
  };

  // Steps follow the clock, not the frames, so 60 and 120 Hz screens show the same speed
  const STEPS_PER_SECOND = 96;
  let running = false, last, due = 0;
  function frame(now) {
    if (!visible || still.matches || !busy()) { running = false; return; }
    // a tab that comes back from the background carries on where it was
    due += Math.min(now - (last ?? now), 100) / 1000 * STEPS_PER_SECOND;
    last = now;
    const steps = Math.floor(due);
    due -= steps;
    if (steps) {
      for (let i = 0; i < steps; i++) step();
      draw();
    }
    requestAnimationFrame(frame);
  }
  // Frames are requested only while the field is on screen and somebody moves
  function play() {
    if (running) return;
    running = true;
    last = undefined;
    requestAnimationFrame(frame);
  }

  size();
  add(12, gate - 34);
  // without motion: stop at the first wolf on its way back
  if (still.matches) while (!sheep.some((s) => s.dir < 0 && s.x < gate - 40)) step();

  // also draws the first scene. The field has no size while the expanded playground hides it
  new ResizeObserver(() => { if (canvas.clientHeight) { size(); draw(); } }).observe(canvas);
  new IntersectionObserver((entries) => { visible = entries.at(-1).isIntersecting; play(); }).observe(canvas);
  still.addEventListener('change', play);
  document.getElementById('gate_more').onclick = () => {
    unmute();
    add(5);
    if (still.matches) { while (busy()) step(); draw(); } else play();
  };
})();
