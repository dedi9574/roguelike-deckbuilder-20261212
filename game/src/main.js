// Emberfall Deck — an original roguelike deckbuilder.
// Cross a branching map of rooms, fight turn-based card battles against
// enemies whose next move (their intent) is always shown, and build your
// deck from rewards, rests and shops until you face the Ashen Warden.
// All art is drawn in canvas code; all sound is WebAudio oscillators.

const W = 1280, H = 480;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let seed = (parseInt(params.get('seed') || '7', 10) || 7) >>> 0;

// ---------- seeded RNG ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(seed);
const ri = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- cards ----------
const CARDS = {
  slash:   { name: 'Ember Slash', cost: 1, type: 'Attack', target: true,  icon: '⚔', color: '#e2583e', dmg: [6, 9],    text: d => `Deal ${d.dmg} damage.` },
  jab:     { name: 'Spark Jab',   cost: 0, type: 'Attack', target: true,  icon: '✦', color: '#e2583e', dmg: [3, 5],    text: d => `Deal ${d.dmg} damage. Free and quick.` },
  maul:    { name: 'Cinder Maul', cost: 2, type: 'Attack', target: true,  icon: '⚒', color: '#c73e2e', dmg: [14, 19],  text: d => `Deal ${d.dmg} damage.` },
  twin:    { name: 'Twin Embers', cost: 1, type: 'Attack', target: true,  icon: '♨', color: '#e2583e', dmg: [4, 6], hits: 2, text: d => `Deal ${d.dmg} damage twice.` },
  flare:   { name: 'Flare Arc',   cost: 1, type: 'Attack', target: false, icon: '☀', color: '#d97b2f', dmg: [5, 8], all: true, text: d => `Deal ${d.dmg} damage to ALL enemies.` },
  pierce:  { name: 'Glass Pierce',cost: 1, type: 'Attack', target: true,  icon: '◆', color: '#b04a8a', dmg: [7, 10], vuln: [2, 3], text: d => `Deal ${d.dmg}. Apply ${d.vuln} Exposed (+50% damage taken).` },
  bell:    { name: 'Final Bell',  cost: 2, type: 'Attack', target: true,  icon: '♫', color: '#8a5fc0', dmg: [10, 15], draw: [1, 2], text: d => `Deal ${d.dmg} damage. Draw ${d.draw}.` },
  guard:   { name: 'Ash Guard',   cost: 1, type: 'Skill',  target: false, icon: '🛡', color: '#3e7ea6', block: [5, 8],  text: d => `Gain ${d.block} Block.` },
  brace:   { name: 'Stone Brace', cost: 2, type: 'Skill',  target: false, icon: '⬢', color: '#3e7ea6', block: [11, 16], text: d => `Gain ${d.block} Block.` },
  veil:    { name: 'Smoke Veil',  cost: 1, type: 'Skill',  target: false, icon: '☁', color: '#4a9a8a', block: [7, 10], draw: [1, 1], text: d => `Gain ${d.block} Block. Draw ${d.draw}.` },
  kindle:  { name: 'Kindle',      cost: 0, type: 'Skill',  target: false, icon: '✧', color: '#4a9a8a', draw: [2, 3], exhaust: true, text: d => `Draw ${d.draw} cards. Exhaust.` },
  wind:    { name: 'Second Wind', cost: 0, type: 'Skill',  target: false, icon: '➤', color: '#4a9a8a', energy: [1, 1], draw: [0, 1], exhaust: true, text: d => `Gain ${d.energy} Energy.${d.draw ? ` Draw ${d.draw}.` : ''} Exhaust.` },
  broth:   { name: 'Warm Broth',  cost: 1, type: 'Skill',  target: false, icon: '♥', color: '#5f9a4a', heal: [6, 10], exhaust: true, text: d => `Heal ${d.heal} HP. Exhaust.` },
  dampen:  { name: 'Dampen',      cost: 1, type: 'Skill',  target: true,  icon: '☂', color: '#6a6ab0', weak: [2, 3], block: [3, 5], text: d => `Apply ${d.weak} Weak (attacks -25%). Gain ${d.block} Block.` },
  offering:{ name: 'Ash Offering',cost: 0, type: 'Skill',  target: false, icon: '♱', color: '#8a5fc0', energy: [2, 2], draw: [2, 3], loseHp: [3, 3], exhaust: true, text: d => `Lose ${d.loseHp} HP. Gain ${d.energy} Energy, draw ${d.draw}. Exhaust.` },
  rally:   { name: 'Lantern Rally',cost: 1, type: 'Power', target: false, icon: '♨', color: '#c9a227', strength: [2, 3], text: d => `POWER: your attacks deal +${d.strength} this fight.` },
  ward:    { name: 'Ember Ward',  cost: 1, type: 'Power',  target: false, icon: '✿', color: '#c9a227', plating: [3, 5], text: d => `POWER: gain ${d.plating} Block each turn.` },
  thorn:   { name: 'Thorn Coat',  cost: 1, type: 'Power',  target: false, icon: '♣', color: '#c9a227', thorns: [3, 5], text: d => `POWER: attackers take ${d.thorns} damage.` },
};
const REWARD_POOL = ['maul', 'twin', 'flare', 'pierce', 'bell', 'brace', 'veil', 'kindle', 'wind', 'broth', 'dampen', 'offering', 'rally', 'ward', 'thorn', 'slash', 'guard'];
function cardVals(inst) {
  const def = CARDS[inst.id], u = inst.up ? 1 : 0, v = { ...def };
  for (const k of ['dmg', 'block', 'draw', 'energy', 'heal', 'weak', 'vuln', 'strength', 'plating', 'thorns', 'loseHp'])
    if (Array.isArray(def[k])) v[k] = def[k][u];
  v.text = def.text(v);
  v.displayName = def.name + (inst.up ? '+' : '');
  return v;
}
const mkCard = (id, up = false) => ({ id, up });

// ---------- enemies ----------
const ENEMIES = {
  imp:    { name: 'Cinder Imp',   hp: [24, 30], shape: 'imp',    body: '#a63d2a', accent: '#ffb347', moves: [['attack', 7], ['attack', 9], ['guard', 6], ['curse', 0]] },
  hound:  { name: 'Thorn Hound',  hp: [30, 38], shape: 'hound',  body: '#5c6e3a', accent: '#cfe08a', moves: [['attack', 8], ['attack', 6], ['buff', 2], ['attack', 11]] },
  moth:   { name: 'Lantern Moth', hp: [22, 28], shape: 'moth',   body: '#7a5fa0', accent: '#ffe9a3', moves: [['curse', 0], ['attack', 6], ['guard', 8], ['attack', 8]] },
  golem:  { name: 'Moss Golem',   hp: [44, 54], shape: 'golem',  body: '#4a6e5c', accent: '#9ad1a3', moves: [['guard', 10], ['attack', 12], ['attack', 9], ['buff', 2]] },
  wraith: { name: 'Glass Wraith', hp: [34, 42], shape: 'wraith', body: '#5a7ea6', accent: '#cfeaff', moves: [['attack', 10], ['curse', 0], ['attack', 7], ['guard', 7]] },
  knight: { name: 'Rust Knight',  hp: [58, 68], shape: 'knight', body: '#8a5a3a', accent: '#ffd28a', moves: [['attack', 13], ['guard', 12], ['buff', 3], ['attack', 10]] },
  matriarch: { name: 'Thorn Matriarch', hp: [72, 82], shape: 'hound', body: '#6e3a5c', accent: '#ff9ad1', moves: [['attack', 12], ['curse', 0], ['buff', 3], ['attack', 15]] },
  warden: { name: 'The Ashen Warden', hp: [118, 118], shape: 'warden', body: '#3a2e4a', accent: '#ff7a4a', moves: [['attack', 14], ['guard', 14], ['buff', 3], ['attack', 18], ['curse', 0]] },
};
function makeEnemy(id, floor) {
  const d = ENEMIES[id];
  const hp = ri(d.hp[0], d.hp[1]) + floor * 2;
  return { id, name: d.name, shape: d.shape, body: d.body, accent: d.accent, moves: d.moves,
           hp, maxHp: hp, block: 0, strength: 0, vuln: 0, intent: null, flash: 0, x: 0, y: 0 };
}
function rollIntent(e) {
  const [kind, v] = pick(e.moves);
  e.intent = { kind, v: kind === 'attack' ? v + e.strength : v };
}

// ---------- audio ----------
let audioCtx = null, muted = false;
function beep(freq, dur = 0.09, type = 'triangle', vol = 0.05) {
  if (muted || SHOT) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sound is optional */ }
}
const sfx = {
  card: () => beep(520, 0.07), hit: () => beep(150, 0.13, 'sawtooth', 0.06),
  block: () => beep(300, 0.1, 'square', 0.035), heal: () => { beep(660, 0.12); setTimeout(() => beep(880, 0.14), 90); },
  gold: () => beep(990, 0.09, 'sine', 0.05), turn: () => beep(392, 0.1),
  win: () => [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.18), i * 130)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.2), i * 150)),
};

// ---------- game state ----------
let S = null;
function newRun() {
  rng = mulberry32(seed);
  S = {
    screen: 'map', hp: 72, maxHp: 72, gold: 80,
    deck: [mkCard('slash'), mkCard('slash'), mkCard('slash'), mkCard('slash'),
           mkCard('guard'), mkCard('guard'), mkCard('guard'),
           mkCard('jab'), mkCard('kindle'), mkCard('brace')],
    map: genMap(), current: null, visited: new Set(), floor: 0,
    battlesWon: 0, cardsPlayed: 0, showDeck: false, message: '',
    battle: null, reward: null, shop: null, eventText: '', endWin: false,
  };
  S.message = 'Choose a room on the left to begin your climb.';
}
function genMap() {
  const floors = 8, nodes = [];
  const rowY = [128, 238, 348];
  for (let f = 0; f < floors; f++) {
    const rows = f === floors - 1 ? [1] : [0, 1, 2];
    for (const r of rows) {
      let type;
      if (f === floors - 1) type = 'boss';
      else if (f === 0) type = 'battle';
      else if (f === floors - 2 && r === 1) type = 'rest';
      else {
        const roll = rng();
        type = roll < 0.52 ? 'battle' : roll < 0.64 && f >= 2 ? 'elite'
             : roll < 0.76 ? 'rest' : roll < 0.87 && f >= 1 ? 'shop' : roll < 0.97 ? 'event' : 'battle';
      }
      nodes.push({ id: `${f}-${r}`, floor: f, row: r, type, x: 105 + f * 152, y: rowY[r] + ri(-14, 14), edges: [] });
    }
  }
  const at = (f, r) => nodes.find(n => n.floor === f && n.row === r);
  for (const n of nodes) {
    if (n.floor >= floors - 1) continue;
    const nextRows = n.floor === floors - 2 ? [1] : [0, 1, 2].filter(r => Math.abs(r - n.row) <= 1);
    shuffle(nextRows);
    const count = n.floor === floors - 2 ? 1 : ri(1, 2);
    for (const r of nextRows.slice(0, count)) n.edges.push(at(n.floor + 1, r).id);
  }
  // every node past floor 0 must be reachable from somewhere
  for (const n of nodes) {
    if (n.floor === 0) continue;
    if (!nodes.some(p => p.edges.includes(n.id))) {
      const prev = nodes.filter(p => p.floor === n.floor - 1)
        .sort((a, b) => Math.abs(a.row - n.row) - Math.abs(b.row - n.row))[0];
      prev.edges.push(n.id);
    }
  }
  return nodes;
}
const nodeById = id => S.map.find(n => n.id === id);
function reachable() {
  if (!S.current) return S.map.filter(n => n.floor === 0).map(n => n.id);
  return nodeById(S.current).edges;
}

// ---------- battle ----------
function startBattle(node) {
  const floor = node.floor;
  let ids;
  if (node.type === 'boss') ids = ['warden'];
  else if (node.type === 'elite') ids = [pick(['knight', 'matriarch'])];
  else {
    const pool = floor < 2 ? ['imp', 'hound', 'moth'] : ['imp', 'hound', 'moth', 'golem', 'wraith'];
    const count = floor === 0 ? 2 : ri(2, 3);
    ids = Array.from({ length: count }, () => pick(pool));
  }
  const enemies = ids.map(id => makeEnemy(id, floor));
  enemies.forEach((e, i) => {
    e.x = enemies.length === 1 ? 900 : 720 + i * (340 / Math.max(1, enemies.length - 1));
    e.y = 186; rollIntent(e);
  });
  S.battle = {
    node, enemies, drawPile: shuffle([...S.deck]), hand: [], discard: [], exhaust: [],
    energy: 3, maxEnergy: 3, block: 0, strength: 0, plating: 0, thorns: 0,
    weak: 0, turn: 1, selected: -1, busy: false, log: [`${enemies.map(e => e.name).join(' and ')} block the way!`],
  };
  drawCards(5);
  S.screen = 'battle';
}
function drawCards(n) {
  const b = S.battle;
  for (let i = 0; i < n; i++) {
    if (b.drawPile.length === 0) {
      if (b.discard.length === 0) return;
      b.drawPile = shuffle(b.discard); b.discard = [];
      log('Discard shuffled back into your deck.');
    }
    if (b.hand.length < 10) b.hand.push(b.drawPile.pop());
  }
}
function log(msg) {
  const b = S.battle;
  b.log.push(msg);
  if (b.log.length > 4) b.log.shift();
}
let floaters = [], particles = [];
function floatText(x, y, text, color = '#ffd28a') {
  floaters.push({ x, y, text, color, t: 0 });
}
function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, sp = 40 + rng() * 130;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: 0, color });
  }
}
function damageEnemy(e, raw) {
  const b = S.battle;
  let dmg = raw + b.strength;
  if (b.weak > 0) dmg = Math.floor(dmg * 0.75);
  if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(e.block, dmg);
  e.block -= blocked; dmg -= blocked;
  e.hp -= dmg; e.flash = 0.25;
  floatText(e.x, e.y - 95, dmg > 0 ? `-${dmg}` : 'BLOCKED', dmg > 0 ? '#ff9a7a' : '#9ad1ff');
  burst(e.x, e.y - 30, e.accent);
  sfx.hit();
  if (e.hp <= 0) log(`${e.name} crumbles into ash.`);
}
function damagePlayer(raw) {
  const b = S.battle;
  const blocked = Math.min(b.block, raw);
  b.block -= blocked;
  const dmg = raw - blocked;
  S.hp -= dmg;
  floatText(165, 120, dmg > 0 ? `-${dmg} HP` : 'BLOCKED', dmg > 0 ? '#ff7a7a' : '#9ad1ff');
  burst(165, 190, '#ffb347');
  if (dmg > 0) sfx.hit(); else sfx.block();
}
function playCard(index, target) {
  const b = S.battle, inst = b.hand[index];
  if (!inst || b.busy) return;
  const v = cardVals(inst);
  if (v.cost > b.energy) { log('Not enough Energy for that card.'); beep(180, 0.1, 'square', 0.04); return; }
  if (v.target && !target) { b.selected = index; return; }
  b.energy -= v.cost;
  b.hand.splice(index, 1);
  b.selected = -1;
  S.cardsPlayed++;
  sfx.card();
  if (v.dmg) {
    const hits = v.hits || 1;
    for (let h = 0; h < hits; h++) {
      if (v.all) b.enemies.filter(e => e.hp > 0).forEach(e => damageEnemy(e, v.dmg));
      else if (target.hp > 0) damageEnemy(target, v.dmg);
    }
  }
  if (v.vuln && target) { target.vuln += v.vuln; floatText(target.x, target.y - 118, 'EXPOSED', '#ff9ad1'); }
  if (v.weak && target) { target.strength -= 0; target.weak = (target.weak || 0) + v.weak; floatText(target.x, target.y - 118, 'WEAK', '#b0b0ff'); }
  if (v.block) { b.block += v.block; floatText(165, 105, `+${v.block} BLOCK`, '#9ad1ff'); sfx.block(); }
  if (v.heal) { S.hp = Math.min(S.maxHp, S.hp + v.heal); floatText(165, 105, `+${v.heal} HP`, '#9ae08a'); sfx.heal(); }
  if (v.loseHp) { S.hp -= v.loseHp; floatText(165, 105, `-${v.loseHp} HP`, '#ff7a7a'); }
  if (v.energy) { b.energy += v.energy; floatText(90, 300, `+${v.energy} ENERGY`, '#ffe9a3'); }
  if (v.strength) { b.strength += v.strength; log(`Lantern Rally: attacks +${b.strength}.`); }
  if (v.plating) { b.plating += v.plating; log(`Ember Ward: +${b.plating} Block each turn.`); }
  if (v.thorns) { b.thorns += v.thorns; log(`Thorn Coat: attackers take ${b.thorns}.`); }
  if (v.draw) drawCards(v.draw);
  (v.exhaust ? b.exhaust : b.discard).push(inst);
  log(`Played ${v.displayName}.`);
  checkBattleEnd();
}
function endTurn() {
  const b = S.battle;
  if (!b || b.busy) return;
  b.busy = true; b.selected = -1;
  b.discard.push(...b.hand); b.hand = [];
  sfx.turn();
  const foes = b.enemies.filter(e => e.hp > 0);
  foes.forEach((e, i) => {
    setTimeout(() => {
      if (S.hp <= 0) return;
      e.block = 0;
      const it = e.intent;
      if (it.kind === 'attack') {
        let dmg = it.v;
        if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
        log(`${e.name} attacks for ${dmg}.`);
        damagePlayer(dmg);
        if (b.thorns > 0 && e.hp > 0) { e.hp -= b.thorns; floatText(e.x, e.y - 95, `-${b.thorns} thorns`, '#9ae08a'); }
      } else if (it.kind === 'guard') {
        e.block += it.v; floatText(e.x, e.y - 95, `+${it.v} BLOCK`, '#9ad1ff'); sfx.block();
        log(`${e.name} guards (${it.v} Block).`);
      } else if (it.kind === 'buff') {
        e.strength += it.v; floatText(e.x, e.y - 95, `+${it.v} STRENGTH`, '#ffd28a');
        log(`${e.name} grows stronger (+${it.v}).`);
      } else {
        b.weak += 2; floatText(165, 105, 'WEAKENED', '#b0b0ff');
        log(`${e.name} curses you: Weak for 2 turns.`);
      }
      if (e.weak > 0) e.weak--;
      if (e.vuln > 0) e.vuln--;
      rollIntent(e);
      if (i === foes.length - 1) setTimeout(startPlayerTurn, 420);
      checkBattleEnd();
    }, 380 * (i + 1));
  });
  if (foes.length === 0) checkBattleEnd();
}
function startPlayerTurn() {
  const b = S.battle;
  if (!b || S.screen !== 'battle' || S.hp <= 0) return;
  b.turn++; b.energy = b.maxEnergy; b.block = b.plating; b.busy = false;
  if (b.weak > 0) b.weak--;
  drawCards(5);
  log(`Turn ${b.turn}: your move.`);
}
function checkBattleEnd() {
  const b = S.battle;
  if (!b || S.screen !== 'battle') return;
  if (S.hp <= 0) { S.hp = 0; endRun(false); return; }
  if (b.enemies.every(e => e.hp <= 0)) {
    S.battlesWon++;
    const node = b.node;
    S.current = node.id; S.visited.add(node.id); S.floor = node.floor + 1;
    if (node.type === 'boss') { endRun(true); return; }
    const goldWon = node.type === 'elite' ? ri(45, 65) : ri(18, 32);
    S.gold += goldWon;
    const pool = shuffle([...REWARD_POOL]);
    S.reward = { cards: pool.slice(0, 3).map(id => mkCard(id, node.type === 'elite' && rng() < 0.4)), gold: goldWon, elite: node.type === 'elite' };
    S.battle = null;
    S.screen = 'reward';
    sfx.win(); sfx.gold();
  }
}
function endRun(win) {
  S.endWin = win; S.screen = 'end'; S.battle = null;
  if (win) sfx.win(); else sfx.lose();
}
function enterNode(node) {
  S.floor = node.floor;
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') startBattle(node);
  else if (node.type === 'rest') { S.pendingNode = node; S.screen = 'rest'; }
  else if (node.type === 'shop') {
    S.pendingNode = node;
    const pool = shuffle([...REWARD_POOL]);
    S.shop = { items: pool.slice(0, 3).map(id => ({ card: mkCard(id), price: ri(45, 80), sold: false })), healPrice: 35 };
    S.screen = 'shop';
  } else {
    S.pendingNode = node;
    S.eventText = pick([
      'A buried shrine hums under the ash. Its bowl is full of warm coins — and something is breathing below.',
      'A moth the size of a dog offers to trade: your blood for its hoard, or a prayer for your wounds.',
      'An old keeper\'s cache, sealed with wax. Breaking it will hurt. Leaving it might hurt more, later.',
    ]);
    S.screen = 'event';
  }
}
function finishRoom(msg) {
  const node = S.pendingNode;
  if (node) { S.current = node.id; S.visited.add(node.id); S.floor = node.floor + 1; }
  S.pendingNode = null;
  S.message = msg || 'Choose your next room.';
  S.screen = 'map';
}

// ---------- drawing helpers ----------
let buttons = [], clickables = [], mouse = { x: -1, y: -1 }, time = 0;
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size = 16, color = '#f3e5cf', align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size, color, lineH = 15) {
  ctx.font = `${size}px Georgia, serif`; ctx.fillStyle = color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); yy += lineH; line = ''; }
    line += w + ' ';
  }
  ctx.fillText(line.trim(), x, yy);
  return yy;
}
function button(x, y, w, h, label, action, opts = {}) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = opts.disabled ? '#3a3238' : hover ? '#8a4a2a' : (opts.color || '#5c3524');
  rr(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = opts.disabled ? '#555' : '#ffb347'; ctx.lineWidth = hover ? 2.5 : 1.5; ctx.stroke();
  text(label, x + w / 2, y + h / 2, opts.size || 17, opts.disabled ? '#999' : '#ffe9c9', 'center', true);
  if (!opts.disabled) buttons.push({ x, y, w, h, action });
}
const ASH = Array.from({ length: 90 }, (_, i) => ({ x: (i * 137) % W, y: (i * 89) % H, s: 1 + (i % 3), p: i * 0.7 }));
function background(top = '#241420', bottom = '#120b10') {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // ruined skyline
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 14; i++) {
    const bw = 70 + ((i * 53) % 60), bh = 90 + ((i * 97) % 150);
    ctx.fillRect(i * 96 - 10, 330 - bh, bw, bh + 150);
  }
  // ground
  ctx.fillStyle = 'rgba(20,12,10,0.85)'; ctx.fillRect(0, 318, W, H - 318);
  ctx.strokeStyle = 'rgba(255,150,80,0.25)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 318); ctx.lineTo(W, 318); ctx.stroke();
  // drifting ash / embers
  for (const a of ASH) {
    const x = (a.x + time * 14 + Math.sin(time + a.p) * 8) % W;
    const y = (a.y + time * 9) % H;
    ctx.fillStyle = a.s === 3 ? 'rgba(255,160,80,0.8)' : 'rgba(230,210,190,0.45)';
    ctx.beginPath(); ctx.arc(x, y, a.s, 0, 7); ctx.fill();
  }
}
function topBar() {
  ctx.fillStyle = 'rgba(10,6,10,0.75)'; ctx.fillRect(0, 0, W, 40);
  text(`♥ HP ${S.hp}/${S.maxHp}`, 18, 21, 18, S.hp <= 18 ? '#ff7a7a' : '#ffb3a3', 'left', true);
  text(`◉ ${S.gold} gold`, 190, 21, 17, '#ffd28a', 'left', true);
  text(`▦ Deck: ${S.deck.length} cards  (D)`, 320, 21, 16, '#cfe0ff');
  text(`Floor ${Math.min(S.floor + 1, 8)} / 8`, 560, 21, 16, '#d8c9b0');
  text(muted ? '🔇 M' : '🔊 M', 1215, 21, 15, '#d8c9b0', 'center');
  buttons.push({ x: 300, y: 2, w: 230, h: 36, action: () => { S.showDeck = !S.showDeck; } });
  buttons.push({ x: 1185, y: 2, w: 60, h: 36, action: () => { muted = !muted; } });
}
function drawCard(inst, x, y, w = 118, h = 150, opts = {}) {
  const v = cardVals(inst);
  const hover = opts.hover;
  ctx.save();
  if (opts.angle) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate(opts.angle); ctx.translate(-w / 2, -h / 2); x = 0; y = 0; }
  ctx.shadowColor = opts.selected ? '#ffd28a' : 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = opts.selected || hover ? 18 : 6;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#3a2a33'); g.addColorStop(1, '#211722');
  ctx.fillStyle = g; rr(x, y, w, h, 10); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = opts.selected ? '#ffd28a' : v.color; ctx.lineWidth = opts.selected ? 3.5 : 2.2; rr(x, y, w, h, 10); ctx.stroke();
  // art band
  ctx.fillStyle = v.color; ctx.globalAlpha = 0.28; rr(x + 6, y + 30, w - 12, 44, 7); ctx.fill(); ctx.globalAlpha = 1;
  text(v.icon, x + w / 2, y + 53, 30, '#ffe9c9', 'center');
  // cost orb
  ctx.fillStyle = opts.unaffordable ? '#7a2a2a' : '#2a5c8a';
  ctx.beginPath(); ctx.arc(x + 15, y + 15, 13, 0, 7); ctx.fill();
  ctx.strokeStyle = '#cfeaff'; ctx.lineWidth = 1.6; ctx.stroke();
  text(String(v.cost), x + 15, y + 16, 16, '#fff', 'center', true);
  text(v.displayName, x + w / 2 + 8, y + 16, v.displayName.length > 12 ? 11.5 : 13.5, '#ffe9c9', 'center', true);
  text(v.type.toUpperCase(), x + w / 2, y + 84, 10.5, v.color, 'center', true);
  wrap(v.text, x + w / 2, y + 103, w - 14, 12, '#e8dcc4', 14.5);
  if (opts.unaffordable) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(x, y, w, h, 10); ctx.fill(); }
  ctx.restore();
}
function drawPlayer(x, y, block) {
  const bob = Math.sin(time * 2) * 3;
  ctx.save(); ctx.translate(x, y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 88, 52, 12, 0, 0, 7); ctx.fill();
  // cloak
  ctx.fillStyle = '#2e4a5c';
  ctx.beginPath(); ctx.moveTo(-34, 86); ctx.quadraticCurveTo(-40, 0, -16, -46);
  ctx.quadraticCurveTo(0, -60, 16, -46); ctx.quadraticCurveTo(40, 0, 34, 86);
  ctx.quadraticCurveTo(0, 74, -34, 86); ctx.fill();
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.stroke();
  // hood + face
  ctx.fillStyle = '#1c2f3c'; ctx.beginPath(); ctx.arc(0, -44, 21, 0, 7); ctx.fill();
  ctx.fillStyle = '#f0c8a0'; ctx.beginPath(); ctx.arc(0, -40, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#33241a';
  ctx.beginPath(); ctx.arc(-5, -42, 2.2, 0, 7); ctx.arc(5, -42, 2.2, 0, 7); ctx.fill();
  // scarf
  ctx.fillStyle = '#e2583e'; rr(-16, -28, 32, 10, 5); ctx.fill();
  // lantern arm
  ctx.strokeStyle = '#f0c8a0'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(24, -6); ctx.lineTo(52, 16); ctx.stroke();
  const glow = ctx.createRadialGradient(58, 34, 2, 58, 34, 52);
  glow.addColorStop(0, 'rgba(255,200,110,0.85)'); glow.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(58, 34, 52, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2.5; rr(46, 20, 24, 30, 4); ctx.stroke();
  ctx.fillStyle = '#ffd28a'; ctx.beginPath(); ctx.arc(58, 35, 7 + Math.sin(time * 6) * 1.2, 0, 7); ctx.fill();
  ctx.restore();
  if (block > 0) {
    ctx.fillStyle = '#2a5c8a'; ctx.beginPath(); ctx.arc(x - 52, y - 52, 17, 0, 7); ctx.fill();
    ctx.strokeStyle = '#cfeaff'; ctx.stroke();
    text(`⛨${block}`, x - 52, y - 51, 13, '#fff', 'center', true);
  }
}
function drawEnemy(e) {
  const bob = Math.sin(time * 2.2 + e.x) * 3;
  ctx.save(); ctx.translate(e.x, e.y + bob);
  const flash = e.flash > 0;
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 86, 56, 12, 0, 0, 7); ctx.fill();
  const body = flash ? '#ffffff' : e.body, acc = e.accent;
  ctx.fillStyle = body; ctx.strokeStyle = acc; ctx.lineWidth = 2;
  if (e.shape === 'imp') {
    ctx.beginPath(); ctx.ellipse(0, 30, 36, 48, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-24, -8); ctx.lineTo(-44, -44); ctx.lineTo(-8, -26); ctx.fill();
    ctx.beginPath(); ctx.moveTo(24, -8); ctx.lineTo(44, -44); ctx.lineTo(8, -26); ctx.fill();
    ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(-13, 8, 5, 0, 7); ctx.arc(13, 8, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-14, 34); ctx.quadraticCurveTo(0, 46, 14, 34); ctx.stroke();
  } else if (e.shape === 'hound') {
    ctx.beginPath(); ctx.ellipse(0, 42, 58, 34, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-52, 8, 26, 22, -0.4, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = acc; ctx.lineWidth = 4;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-30 + i * 16, 14); ctx.lineTo(-36 + i * 16, -14 - (i % 2) * 8); ctx.stroke(); }
    ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(-60, 2, 4.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-74 + i * 9, 22); ctx.lineTo(-70 + i * 9, 32); ctx.lineTo(-66 + i * 9, 22); ctx.fill(); }
    ctx.fillStyle = body; ctx.fillRect(-42, 66, 11, 22); ctx.fillRect(28, 66, 11, 22);
  } else if (e.shape === 'moth') {
    ctx.fillStyle = body; ctx.globalAlpha = 0.85;
    const flap = Math.sin(time * 7 + e.x) * 10;
    ctx.beginPath(); ctx.ellipse(-48, -6 - flap, 46, 24, -0.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(48, -6 - flap, 46, 24, 0.6, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.ellipse(0, 30, 20, 50, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(0, 6, 11, 0, 7); ctx.fill();
    ctx.strokeStyle = acc; ctx.beginPath(); ctx.moveTo(-6, -16); ctx.quadraticCurveTo(-26, -42, -38, -40);
    ctx.moveTo(6, -16); ctx.quadraticCurveTo(26, -42, 38, -40); ctx.stroke();
  } else if (e.shape === 'golem') {
    rr(-46, -34, 92, 112, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = acc; ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.ellipse(-24, -30, 26, 12, 0.4, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffe9a3'; ctx.beginPath(); ctx.arc(-16, 2, 5, 0, 7); ctx.arc(16, 2, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.moveTo(-30, 40); ctx.lineTo(-6, 58); ctx.lineTo(18, 44); ctx.stroke();
    ctx.fillStyle = body; rr(-72, 0, 24, 66, 10); ctx.fill(); rr(48, 0, 24, 66, 10); ctx.fill();
  } else if (e.shape === 'wraith') {
    ctx.globalAlpha = 0.88;
    ctx.beginPath(); ctx.moveTo(-36, 84); ctx.quadraticCurveTo(-46, -30, 0, -56);
    ctx.quadraticCurveTo(46, -30, 36, 84);
    for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(27 - i * 18, 66, 18 - i * 18, 84);
    ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#0e1620'; ctx.beginPath(); ctx.ellipse(-13, -18, 6, 10, 0, 0, 7); ctx.ellipse(13, -18, 6, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(0, 22, 8, 0, 7); ctx.fill();
  } else { // knight / warden
    const big = e.shape === 'warden' ? 1.18 : 1;
    ctx.scale(big, big);
    ctx.beginPath(); ctx.moveTo(-38, 86); ctx.lineTo(-30, -20); ctx.quadraticCurveTo(0, -36, 30, -20); ctx.lineTo(38, 86); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = flash ? '#fff' : '#4a3a30'; rr(-22, -72, 44, 44, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = acc; ctx.fillRect(-16, -52, 32, 6);
    ctx.beginPath(); ctx.moveTo(0, -72); ctx.quadraticCurveTo(6, -102, 26, -96); ctx.quadraticCurveTo(10, -84, 8, -70); ctx.fill();
    ctx.strokeStyle = '#d8d8e0'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(40, 30); ctx.lineTo(74, -28); ctx.stroke();
    ctx.strokeStyle = acc; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-18, 8); ctx.lineTo(18, 8); ctx.moveTo(0, -14); ctx.lineTo(0, 52); ctx.stroke();
  }
  ctx.restore();
  // name + HP bar
  text(e.name, e.x, e.y + 104, 15, '#ffe9c9', 'center', true);
  const bw = 118;
  ctx.fillStyle = '#2a1a1a'; rr(e.x - bw / 2, e.y + 114, bw, 13, 6); ctx.fill();
  ctx.fillStyle = e.hp / e.maxHp > 0.35 ? '#c73e2e' : '#ff5a3e';
  if (e.hp > 0) { rr(e.x - bw / 2, e.y + 114, bw * Math.max(0, e.hp / e.maxHp), 13, 6); ctx.fill(); }
  text(`${Math.max(0, e.hp)}/${e.maxHp}`, e.x, e.y + 121, 11.5, '#fff', 'center', true);
  const tags = [];
  if (e.block > 0) tags.push(`🛡 Block ${e.block}`);
  if (e.strength > 0) tags.push(`▲ Str +${e.strength}`);
  if (e.vuln > 0) tags.push(`◆ Exposed ${e.vuln}`);
  if (e.weak > 0) tags.push(`☂ Weak ${e.weak}`);
  if (tags.length) text(tags.join('   '), e.x, e.y + 140, 12.5, '#ffd28a', 'center', true);
  // (tags sit below the HP bar; battle layout keeps the hand clear of them)
  // intent bubble — the heart of the genre, always visible
  if (e.hp > 0 && e.intent) {
    const it = e.intent;
    const label = it.kind === 'attack' ? `⚔ ATTACK ${it.v}` : it.kind === 'guard' ? `🛡 GUARD ${it.v}`
      : it.kind === 'buff' ? `▲ GROW +${it.v}` : '☠ CURSE: Weak';
    const col = it.kind === 'attack' ? '#e2583e' : it.kind === 'guard' ? '#3e7ea6' : it.kind === 'buff' ? '#c9a227' : '#8a5fc0';
    ctx.font = 'bold 15px Georgia, serif';
    const tw = ctx.measureText(label).width + 30;
    const bx = e.x - tw / 2, by = e.y - 128 + Math.sin(time * 3 + e.x) * 2;
    ctx.fillStyle = 'rgba(16,10,16,0.92)'; rr(bx, by, tw, 30, 15); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2.2; rr(bx, by, tw, 30, 15); ctx.stroke();
    ctx.fillStyle = 'rgba(16,10,16,0.92)';
    ctx.beginPath(); ctx.moveTo(e.x - 7, by + 29); ctx.lineTo(e.x + 7, by + 29); ctx.lineTo(e.x, by + 40); ctx.closePath(); ctx.fill();
    text(label, e.x, by + 16, 15, '#fff', 'center', true);
    text('intent', e.x, by - 9, 10, 'rgba(255,233,201,0.65)', 'center');
  }
}

// ---------- screens ----------
function drawTitle() {
  background('#2c1830', '#120b10');
  text('EMBERFALL DECK', 70, 92, 58, '#ffd28a', 'left', true);
  text('a roguelike deckbuilder in a city of warm ash', 74, 132, 19, '#e8c9a3');
  const lines = [
    '◆  Cross a branching map of rooms: battles, elites,',
    '      rests, a shop, strange events — and the Warden.',
    '▦  Build your deck from card rewards after every fight.',
    '⚔  Read each enemy\'s INTENT before you spend Energy.',
    '♥  One life. If your HP hits zero, the run ends.',
  ];
  lines.forEach((l, i) => text(l, 74, 176 + i * 27, 16.5, '#e8dcc4'));
  button(74, 330, 250, 54, '▶  START THE CLIMB', () => { newRun(); sfx.card(); }, { size: 19 });
  text('Click cards to play · 1–5 select · Space ends turn · D deck · M mute', 74, 412, 14, 'rgba(232,220,196,0.75)');
  text(`seed ${seed} — add ?seed=123 to replay a run`, 74, 438, 13, 'rgba(232,220,196,0.55)');
  // sample hand + intent enemy on the right
  const sample = [mkCard('slash'), mkCard('guard'), mkCard('rally'), mkCard('flare')];
  sample.forEach((c, i) => drawCard(c, 620 + i * 128, 308, 118, 150, { angle: (i - 1.5) * 0.045 }));
  text('YOUR HAND — 3 ⚡ ENERGY EACH TURN', 845, 292, 14, '#ffd28a', 'center', true);
  const demo = makeEnemy('imp', 0); demo.x = 1125; demo.y = 176; demo.hp = 27; demo.maxHp = 30;
  demo.intent = { kind: 'attack', v: 9 };
  drawEnemy(demo);
  drawPlayer(745, 162, 8);
  // mini map strip, clear of the demo enemy's intent bubble
  const kinds = ['⚔', '♥', '★', '$', '?', '⚔', '♥', '♛'];
  kinds.forEach((k, i) => {
    const x = 655 + i * 48, y = 58 + (i % 2) * 15;
    if (i > 0) { ctx.strokeStyle = 'rgba(255,180,100,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x - 48, 58 + ((i - 1) % 2) * 15); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = i === 7 ? '#7a2a3a' : '#3a2a33'; ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.stroke();
    text(k, x, y + 1, 15, '#ffe9c9', 'center', true);
  });
  text('MAP OF ROOMS → THE ASHEN WARDEN', 823, 22, 13, '#ffd28a', 'center', true);
}
const NODE_STYLE = {
  battle: ['⚔', 'BATTLE', '#e2583e'], elite: ['★', 'ELITE', '#c9a227'], rest: ['♥', 'REST', '#5f9a4a'],
  shop: ['$', 'SHOP', '#3e7ea6'], event: ['?', 'EVENT', '#8a5fc0'], boss: ['♛', 'BOSS', '#ff5a6e'],
};
function drawMap() {
  background('#201626', '#100a12');
  topBar();
  text('THE ASH ROAD — choose your next room', 640, 66, 24, '#ffd28a', 'center', true);
  text(S.message, 640, 92, 15.5, '#e8dcc4', 'center');
  const reach = reachable();
  // paths
  for (const n of S.map) for (const id of n.edges) {
    const m = nodeById(id);
    const active = S.current === n.id || (!S.current && n.floor === 0);
    ctx.strokeStyle = S.visited.has(n.id) && S.visited.has(id) ? 'rgba(255,210,138,0.9)'
      : active && reach.includes(id) ? 'rgba(255,180,100,0.85)' : 'rgba(200,180,160,0.28)';
    ctx.lineWidth = active && reach.includes(id) ? 3 : 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.quadraticCurveTo((n.x + m.x) / 2, (n.y + m.y) / 2 - 12, m.x, m.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  // start marker
  text('YOU', 34, 238, 13, '#ffd28a', 'center', true);
  drawPlayerMini(34, 262);
  for (const n of S.map) {
    const [icon, label, col] = NODE_STYLE[n.type];
    const isReach = reach.includes(n.id), isVisited = S.visited.has(n.id), isCurrent = S.current === n.id;
    const r = n.type === 'boss' ? 34 : 27;
    if (isReach) {
      const pulse = 6 + Math.sin(time * 4) * 3;
      ctx.strokeStyle = 'rgba(255,210,138,0.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(n.x, n.y, r + pulse, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = isVisited ? '#4a3a2a' : '#2c1e2e';
    ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = isCurrent ? '#ffd28a' : col; ctx.lineWidth = isCurrent ? 4 : 2.5; ctx.stroke();
    text(isVisited && !isCurrent ? '✓' : icon, n.x, n.y + 1, n.type === 'boss' ? 28 : 22, isVisited ? '#c9b896' : '#ffe9c9', 'center', true);
    text(label, n.x, n.y + r + 13, 11.5, isReach ? '#ffd28a' : 'rgba(232,220,196,0.75)', 'center', true);
    if (isReach) clickables.push({ x: n.x - r, y: n.y - r, w: r * 2, h: r * 2, action: () => { sfx.card(); enterNode(n); } });
  }
  // legend
  const legend = '⚔ battle    ★ elite (better reward)    ♥ rest / upgrade    $ shop    ? event    ♛ boss — beat him to end the run';
  text(legend, 640, 456, 14.5, 'rgba(232,220,196,0.85)', 'center');
}
function drawPlayerMini(x, y) {
  ctx.fillStyle = '#2e4a5c'; ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd28a'; ctx.beginPath(); ctx.arc(x + 10, y + 8, 5, 0, 7); ctx.fill();
}
function drawBattle() {
  background('#2c1a20', '#140c10');
  topBar();
  const b = S.battle;
  text((b.node.type === 'boss' ? '♛ THE ASHEN WARDEN' : b.node.type === 'elite' ? '★ ELITE FIGHT' : '⚔ BATTLE') + ` · Turn ${b.turn}`,
       880, 21, 17, '#ffd28a', 'center', true);
  drawPlayer(165, 205, b.block);
  text('YOU — Lantern-Keeper', 165, 312, 14.5, '#ffe9c9', 'center', true);
  const tags = [];
  if (b.strength) tags.push(`▲ Str +${b.strength}`);
  if (b.plating) tags.push(`✿ Ward ${b.plating}`);
  if (b.thorns) tags.push(`♣ Thorns ${b.thorns}`);
  if (b.weak) tags.push(`☂ Weak ${b.weak}`);
  if (tags.length) text(tags.join('  '), 165, 92, 13.5, '#ffd28a', 'center', true);
  // player HP bar
  ctx.fillStyle = '#2a1a1a'; rr(95, 322, 140, 13, 6); ctx.fill();
  ctx.fillStyle = '#5f9a4a'; rr(95, 322, 140 * Math.max(0, S.hp / S.maxHp), 13, 6); ctx.fill();
  text(`${S.hp}/${S.maxHp} HP`, 165, 329, 11.5, '#fff', 'center', true);
  for (const e of b.enemies) if (e.hp > 0) drawEnemy(e);
  // log
  ctx.fillStyle = 'rgba(10,6,10,0.6)'; rr(292, 48, 292, 74, 8); ctx.fill();
  b.log.slice(-4).forEach((l, i) => text(l, 304, 62 + i * 17, 12.5, i === b.log.length - 1 ? '#ffe9c9' : 'rgba(232,220,196,0.65)'));
  // energy orb
  const eg = ctx.createRadialGradient(84, 392, 4, 84, 392, 46);
  eg.addColorStop(0, '#ffe9a3'); eg.addColorStop(0.55, '#e2583e'); eg.addColorStop(1, '#7a2a1a');
  ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(84, 392, 42, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd28a'; ctx.lineWidth = 2.5; ctx.stroke();
  text(`${b.energy}/${b.maxEnergy}`, 84, 386, 24, '#fff', 'center', true);
  text('⚡ ENERGY', 84, 410, 12, '#fff', 'center', true);
  // draw + discard piles (the deck, made visible)
  drawPile(168, 392, b.drawPile.length, 'DRAW DECK', '#3e7ea6');
  drawPile(1128, 392, b.discard.length, 'DISCARD', '#6a5a4a');
  if (b.exhaust.length) text(`exhausted ${b.exhaust.length}`, 1128, 452, 11.5, 'rgba(232,220,196,0.6)', 'center');
  // hand
  const n = b.hand.length, cw = 118, gap = Math.min(126, n > 1 ? 760 / n : 126);
  const startX = 640 - (gap * (n - 1) + cw) / 2;
  b.hand.forEach((inst, i) => {
    const v = cardVals(inst);
    const x = startX + i * gap;
    const hover = mouse.x >= x && mouse.x <= x + cw && mouse.y >= 334 && mouse.y <= 478;
    const y = 334 - (hover || b.selected === i ? 16 : 0);
    drawCard(inst, x, y, cw, 144, { selected: b.selected === i, hover, unaffordable: v.cost > b.energy });
    text(String(i + 1), x + cw - 12, y + 14, 12, 'rgba(255,233,201,0.7)', 'center', true);
    clickables.push({ x, y, w: cw, h: 144, action: () => clickCard(i) });
  });
  if (b.selected >= 0) text('Choose a target enemy →', 640, 306, 16, '#ffd28a', 'center', true);
  for (const e of b.enemies) if (e.hp > 0)
    clickables.push({ x: e.x - 62, y: e.y - 80, w: 124, h: 190, action: () => {
      if (b.selected >= 0) playCard(b.selected, e);
    } });
  button(1148, 300, 118, 48, b.busy ? '…' : 'END TURN ▸', () => endTurn(), { size: 15, disabled: b.busy });
  text('Space', 1207, 362, 11.5, 'rgba(232,220,196,0.6)', 'center');
}
function drawPile(x, y, count, label, col) {
  for (let i = 2; i >= 0; i--) {
    ctx.fillStyle = '#241722'; rr(x - 30 + i * 3, y - 42 - i * 3, 60, 84, 7); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.8; rr(x - 30 + i * 3, y - 42 - i * 3, 60, 84, 7); ctx.stroke();
  }
  text('▦', x, y - 8, 30, col, 'center');
  text(String(count), x, y + 18, 19, '#fff', 'center', true);
  text(label, x, y + 56, 11.5, '#e8dcc4', 'center', true);
}
function clickCard(i) {
  const b = S.battle, inst = b.hand[i];
  if (!inst || b.busy) return;
  const v = cardVals(inst);
  if (v.cost > b.energy) { log('Not enough Energy for that card.'); beep(180, 0.1, 'square', 0.04); return; }
  if (v.target) {
    const alive = b.enemies.filter(e => e.hp > 0);
    if (b.selected === i && alive.length === 1) playCard(i, alive[0]);
    else { b.selected = b.selected === i ? -1 : i; sfx.card(); }
  } else playCard(i, null);
}
function drawReward() {
  background('#241a2c', '#120b10'); topBar();
  text('VICTORY!', 640, 84, 40, '#ffd28a', 'center', true);
  text(`You loot ${S.reward.gold} gold${S.reward.elite ? ' from the elite' : ''}. Add one card to your deck:`, 640, 126, 17, '#e8dcc4', 'center');
  S.reward.cards.forEach((c, i) => {
    const x = 640 - 300 + i * 210 - 75;
    const hover = mouse.x >= x && mouse.x <= x + 150 && mouse.y >= 160 && mouse.y <= 350;
    drawCard(c, x, hover ? 150 : 160, 150, 190, { hover });
    clickables.push({ x, y: 150, w: 150, h: 190, action: () => {
      S.deck.push(c); sfx.gold();
      S.current = S.current; // node already recorded at battle end
      S.message = `${cardVals(c).displayName} added to your deck (${S.deck.length} cards). Choose your next room.`;
      S.screen = 'map';
    } });
  });
  button(565, 392, 150, 44, 'Skip card', () => { S.message = 'You leave the cards in the ash. Choose your next room.'; S.screen = 'map'; });
}
function drawRest() {
  background('#1c2a1e', '#0e120c'); topBar();
  text('♥ A QUIET HEARTH', 640, 90, 34, '#b8e0a3', 'center', true);
  const heal = Math.floor(S.maxHp * 0.3);
  text(`Warm stones, no enemies. Rest, or sharpen a card by lantern-light.  (HP ${S.hp}/${S.maxHp})`, 640, 132, 16.5, '#e8dcc4', 'center');
  drawPlayer(640, 232, 0);
  button(330, 360, 270, 52, `♥ Rest: heal ${heal} HP`, () => {
    S.hp = Math.min(S.maxHp, S.hp + heal); sfx.heal();
    finishRoom(`You rest and recover ${heal} HP. Choose your next room.`);
  }, { size: 16 });
  const upgradable = S.deck.filter(c => !c.up);
  button(680, 360, 270, 52, '⚒ Upgrade a random card', () => {
    if (upgradable.length) {
      const c = pick(upgradable); c.up = true; sfx.gold();
      finishRoom(`${CARDS[c.id].name} upgraded to ${CARDS[c.id].name}+! Choose your next room.`);
    } else finishRoom('Every card already shines. Choose your next room.');
  }, { size: 16 });
}
function drawShop() {
  background('#1a2432', '#0c1016'); topBar();
  text('$ THE ASH PEDDLER', 640, 80, 34, '#9ad1ff', 'center', true);
  text(`"Cards for gold, keeper. No refunds in the ash."   You have ${S.gold} gold.`, 640, 118, 16, '#e8dcc4', 'center');
  S.shop.items.forEach((item, i) => {
    const x = 640 - 300 + i * 210 - 75;
    if (item.sold) { text('SOLD', x + 75, 250, 22, 'rgba(232,220,196,0.5)', 'center', true); return; }
    drawCard(item.card, x, 150, 150, 190, { unaffordable: S.gold < item.price });
    button(x + 15, 356, 120, 40, `Buy · ${item.price}g`, () => {
      if (S.gold < item.price) return;
      S.gold -= item.price; item.sold = true; S.deck.push(item.card); sfx.gold();
    }, { size: 15, disabled: S.gold < item.price });
  });
  button(180, 356, 190, 44, `♥ Heal 15 · ${S.shop.healPrice}g`, () => {
    if (S.gold < S.shop.healPrice || S.hp >= S.maxHp) return;
    S.gold -= S.shop.healPrice; S.hp = Math.min(S.maxHp, S.hp + 15); sfx.heal();
  }, { size: 15, disabled: S.gold < S.shop.healPrice || S.hp >= S.maxHp });
  button(920, 356, 180, 44, 'Leave shop ▸', () => finishRoom('The peddler tips his hat. Choose your next room.'));
}
function drawEvent() {
  background('#2a1c30', '#120b14'); topBar();
  text('? A STRANGE FIND', 640, 92, 34, '#d8b0ff', 'center', true);
  wrap(S.eventText, 640, 150, 760, 18, '#e8dcc4', 26);
  button(215, 280, 260, 66, 'Dig: +45 gold, -6 HP', () => {
    S.gold += 45; S.hp = Math.max(1, S.hp - 6); sfx.gold();
    finishRoom('You dig out 45 gold and a nasty cut. Choose your next room.');
  }, { size: 16 });
  button(510, 280, 260, 66, 'Pray: heal 14 HP', () => {
    S.hp = Math.min(S.maxHp, S.hp + 14); sfx.heal();
    finishRoom('A warm calm mends you (+14 HP). Choose your next room.');
  }, { size: 16 });
  button(805, 280, 260, 66, 'Take a cursed card', () => {
    const c = mkCard(pick(['bell', 'offering', 'maul']), true);
    S.deck.push(c); S.hp = Math.max(1, S.hp - 4); sfx.card();
    finishRoom(`${cardVals(c).displayName} joins your deck — it cost 4 HP. Choose your next room.`);
  }, { size: 16 });
  text('Choose one. The ash does not wait.', 640, 392, 14.5, 'rgba(232,220,196,0.7)', 'center');
}
function drawEnd() {
  background(S.endWin ? '#2c2414' : '#241016', '#100a0c'); topBar();
  text(S.endWin ? '♛ THE WARDEN FALLS!' : '☠ THE ASH KEEPS YOU', 640, 88, 44, S.endWin ? '#ffd28a' : '#ff9a8a', 'center', true);
  text(S.endWin ? 'Dawn breaks over Emberfall. Your lantern still burns.' : 'Your deck scatters on the ash road. The next keeper will find it.',
       640, 132, 17, '#e8dcc4', 'center');
  const score = S.battlesWon * 100 + S.floor * 60 + S.gold + S.deck.length * 5 + (S.endWin ? 500 : 0);
  const stats = [
    ['Battles won', S.battlesWon], ['Floors cleared', S.floor], ['Cards in deck', S.deck.length],
    ['Cards played', S.cardsPlayed], ['Gold carried', S.gold], ['HP remaining', Math.max(0, S.hp)],
  ];
  stats.forEach(([k, v], i) => {
    const x = 300 + (i % 3) * 240, y = 186 + Math.floor(i / 3) * 52;
    text(String(v), x + 90, y, 26, '#ffd28a', 'center', true);
    text(k, x + 90, y + 24, 13, 'rgba(232,220,196,0.8)', 'center');
  });
  text(`SCORE  ${score}`, 640, 316, 24, '#ffe9c9', 'center', true);
  // final deck, fanned
  S.deck.slice(0, 8).forEach((c, i) => drawCard(c, 330 + i * 82, 352, 96, 122, { angle: (i - 3.5) * 0.05 }));
  text('YOUR FINAL DECK', 640, 344, 12.5, 'rgba(255,210,138,0.85)', 'center', true);
  button(1010, 380, 220, 52, '↻ NEW RUN (R)', () => { seed = (seed + 1) >>> 0; newRun(); }, { size: 17 });
}
function drawDeckOverlay() {
  ctx.fillStyle = 'rgba(8,5,10,0.88)'; ctx.fillRect(0, 0, W, H);
  text(`YOUR DECK — ${S.deck.length} cards`, 640, 52, 26, '#ffd28a', 'center', true);
  const counts = {};
  for (const c of S.deck) { const k = c.id + (c.up ? '+' : ''); counts[k] = (counts[k] || 0) + 1; }
  const entries = Object.entries(counts).sort();
  entries.forEach(([k, n], i) => {
    const up = k.endsWith('+'), id = up ? k.slice(0, -1) : k;
    const x = 90 + (i % 8) * 142, y = 86 + Math.floor(i / 8) * 196;
    if (y > 300) return;
    drawCard(mkCard(id, up), x, y, 128, 162);
    ctx.fillStyle = '#c9a227'; ctx.beginPath(); ctx.arc(x + 118, y + 12, 15, 0, 7); ctx.fill();
    text(`×${n}`, x + 118, y + 13, 14, '#241722', 'center', true);
  });
  button(565, 428, 150, 40, 'Close (D)', () => { S.showDeck = false; });
}

// ---------- shot scenes (deterministic screenshots) ----------
function setupShot() {
  newRun();
  if (SHOT === 'start') { S.screen = 'title'; return; }
  if (SHOT === 'battle') {
    const node = S.map.find(n => n.floor === 2 && n.type === 'battle') || S.map[6];
    startBattle({ ...node, type: 'battle', floor: 2 });
    const b = S.battle;
    b.enemies = [makeEnemy('imp', 2), makeEnemy('hound', 2), makeEnemy('moth', 2)];
    b.enemies[0].x = 720; b.enemies[1].x = 890; b.enemies[2].x = 1060;
    b.enemies.forEach(e => { e.y = 186; });
    b.enemies[0].intent = { kind: 'attack', v: 9 };
    b.enemies[1].intent = { kind: 'buff', v: 2 };
    b.enemies[2].intent = { kind: 'curse', v: 0 };
    b.enemies[1].hp = Math.floor(b.enemies[1].maxHp * 0.62);
    b.enemies[1].vuln = 2;
    b.hand = [mkCard('slash'), mkCard('guard'), mkCard('flare'), mkCard('rally', true), mkCard('pierce')];
    b.drawPile = S.deck.slice(0, 7); b.discard = [mkCard('jab'), mkCard('kindle')];
    b.energy = 3; b.block = 8; b.turn = 3;
    b.log = ['Thorn Hound is Exposed (+50% damage).', 'You gained 8 Block.', 'Turn 3: read the intents, then strike.'];
    S.hp = 54; S.gold = 112; S.floor = 2;
    S.screen = 'battle';
    return;
  }
  if (SHOT === 'map') {
    // walk a plausible path so visited / current / reachable all show
    let cur = S.map.find(n => n.floor === 0 && n.row === 1);
    S.visited.add(cur.id);
    for (let f = 0; f < 3; f++) {
      cur = nodeById(cur.edges[0]);
      S.visited.add(cur.id);
    }
    S.current = cur.id; S.floor = cur.floor + 1;
    S.hp = 51; S.gold = 138;
    S.deck.push(mkCard('flare'), mkCard('rally'), mkCard('veil', true));
    S.message = 'The Warden waits at the end of the road. Choose your next room.';
    S.screen = 'map';
    return;
  }
  if (SHOT === 'end') {
    S.endWin = true; S.battlesWon = 9; S.floor = 8; S.cardsPlayed = 64;
    S.hp = 23; S.gold = 96;
    S.deck.push(mkCard('flare'), mkCard('rally', true), mkCard('maul'), mkCard('veil'), mkCard('thorn'));
    S.screen = 'end';
    return;
  }
  S.screen = 'title';
}

// ---------- input ----------
function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousemove', ev => { mouse = canvasPos(ev); });
canvas.addEventListener('click', ev => {
  const p = canvasPos(ev); mouse = p;
  // cards / nodes / enemies first (they sit above panels), then buttons
  for (const c of [...clickables].reverse())
    if (p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) { c.action(); return; }
  for (const b of [...buttons].reverse())
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
});
window.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (k === 'm') { muted = !muted; return; }
  if (!S) return;
  if (k === 'd' && S.screen !== 'title') { S.showDeck = !S.showDeck; return; }
  if (S.showDeck) { if (k === 'escape') S.showDeck = false; return; }
  if (S.screen === 'title' && (k === 'enter' || k === ' ')) { newRun(); return; }
  if (S.screen === 'end' && k === 'r') { seed = (seed + 1) >>> 0; newRun(); return; }
  if (S.screen === 'battle') {
    if (k >= '1' && k <= '9') clickCard(parseInt(k, 10) - 1);
    else if (k === ' ' || k === 'enter') { ev.preventDefault(); endTurn(); }
    else if (k === 'escape') S.battle.selected = -1;
  }
});

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!SHOT) time += dt; else time = 1.25;
  buttons = []; clickables = [];
  if (!S) { S = { screen: 'title' }; }
  if (S.screen === 'title') drawTitle();
  else if (S.screen === 'map') drawMap();
  else if (S.screen === 'battle') drawBattle();
  else if (S.screen === 'reward') drawReward();
  else if (S.screen === 'rest') drawRest();
  else if (S.screen === 'shop') drawShop();
  else if (S.screen === 'event') drawEvent();
  else if (S.screen === 'end') drawEnd();
  if (S.showDeck && S.deck) { buttons = buttons.filter(() => false); clickables = []; drawDeckOverlay(); }
  // particles + floaters
  if (!SHOT) {
    for (const p of particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
    particles = particles.filter(p => p.t < 0.6);
    for (const f of floaters) { f.t += dt; f.y -= 42 * dt; }
    floaters = floaters.filter(f => f.t < 1.1);
    if (S.battle) for (const e of S.battle.enemies) if (e.flash > 0) e.flash -= dt;
  }
  for (const p of particles) { ctx.globalAlpha = 1 - p.t / 0.6; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const f of floaters) text(f.text, f.x, f.y, 19, f.color, 'center', true);
  requestAnimationFrame(frame);
}
if (SHOT) setupShot();
requestAnimationFrame(frame);
