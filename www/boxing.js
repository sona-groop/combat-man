// SPDX-License-Identifier: AGPL-3.0-or-later
// Combat Man: the heart of the game. Boxers, the career, the gym drills, the shop,
// and every fight, punch by punch, with the announcers' words.
// The Linux, Windows and Android apps all use this same file.
// Copyright (C) 2026 Carol and Josh (jhdrummer3). All boxers are made up.
//
// A fight or a drill is driven by three calls, and answers with a list of events:
//   start(x)               -> events
//   tick(x, dt, busy)      -> events   (busy: the announcers are still talking)
//   key(x, action)         -> events
// Events: { sound, pan, vol }  { say, who, urgent }  { crowd: level }  { music: name }
"use strict";
var KO = (function () {
var VERSION = "1.6.0";
var NAME = "Combat Man";
// How hard punches hurt. Lower means longer fights: 1.3.0 lowered it from 0.5 so fights go more rounds.
var DMG = 0.36;
function setDamage(x) { DMG = x; }

function makeRng(seed) {
  var a = (seed >>> 0) || 1;
  var r = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = function (l) { return l[Math.floor(r() * l.length)]; };
  r.range = function (lo, hi) { return lo + r() * (hi - lo); };
  return r;
}
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function sayEv(t, who, urgent) { return { say: t, who: who || "pbp", urgent: !!urgent }; }
function sndEv(n, pan, vol) { return { sound: n, pan: pan || 0, vol: vol === undefined ? 1 : vol }; }
// Punch sounds come in three versions (hit_head, hit_head_2, hit_head_3): a different one each time.
var VARIED = { hit_jab: 1, hit_head: 1, hit_heavy: 1, hit_body: 1, block: 1, whiff: 1 };
function hitEv(r, n, pan, vol) { var k = VARIED[n] ? Math.floor(r() * 3) : 0; return sndEv(n + (k ? "_" + (k + 1) : ""), pan, vol); }
// Which landing sound: by the punch, and by how hard it really hit (force is the same scale as before 1.3.0).
function landSound(kind, force) { return PUNCHES[kind].body ? "hit_body" : force > 4.8 ? "hit_heavy" : kind === "jab" ? "hit_jab" : "hit_head"; }

// ---- Levels of play: from simple to advanced ------------------------------------------------------------
var LEVELS = {
  Rookie: { warn: 1.05, gap: [1.7, 2.7], feint: 0, combo: 0, distance: false, hints: true, dmgIn: 0.7, name: "Rookie: slow warnings, spoken hints, no footwork" },
  Pro: { warn: 0.72, gap: [1.2, 2.1], feint: 0.08, combo: 0.15, distance: true, hints: false, dmgIn: 1, name: "Pro: distance, body shots and stamina" },
  Champion: { warn: 0.5, gap: [0.9, 1.7], feint: 0.18, combo: 0.32, distance: true, hints: false, dmgIn: 1.2, name: "Champion: fast punches, feints and combinations" }
};

// ---- Boxers ------------------------------------------------------------------------------------------------
var FIRST = ["Rocco", "Dante", "Marcus", "Hector", "Jamal", "Ivan", "Tommy", "Luis", "Kenji", "Andre", "Bo", "Cyrus", "Eddie", "Felix", "Gus", "Hank", "Isaac", "Javier", "Kofi", "Leon",
  "Manny", "Nate", "Omar", "Pete", "Quentin", "Ray", "Sal", "Tyrone", "Vince", "Wes", "Xander", "Yuri", "Zeke", "Abel", "Bruno", "Carlos", "Darnell", "Emilio", "Frankie", "Gio"];
var LAST = ["Stone", "Rivera", "Brooks", "Kane", "Delgado", "Novak", "Price", "Okoro", "Santos", "Mercer", "Hale", "Fuentes", "Grady", "Ibarra", "Jansen", "Kovac", "Lowe", "Moreno", "Nash", "Ortiz",
  "Pike", "Quinn", "Reyes", "Sharpe", "Torres", "Vega", "Ward", "Young", "Zane", "Bishop", "Cruz", "Duran", "Ellis", "Flynn", "Garza", "Holt"];
var NICKS = ["the Hammer", "Lightning", "the Wall", "Iron", "the Surgeon", "Thunder", "Smooth", "the Bull", "Hurricane", "the Professor", "Bad News", "the Cobra", "Mad Dog", "the Saint", "Rocket", "the Machine"];
var STYLES = {
  brawler: { name: "brawler", aggr: 1.3, power: 1.2, defense: 0.85, hooks: 0.45, body: 0.2, talk: "He loves to stand and trade. Stay low and make him miss." },
  outboxer: { name: "out-boxer", aggr: 0.85, power: 0.9, defense: 1.15, hooks: 0.15, body: 0.1, talk: "He works behind the jab and stays at range. Get inside." },
  counter: { name: "counter-puncher", aggr: 0.7, power: 1.05, defense: 1.25, hooks: 0.3, body: 0.15, talk: "He waits for you to miss. Throw short and keep your hands up." },
  swarmer: { name: "swarmer", aggr: 1.45, power: 1.0, defense: 0.9, hooks: 0.35, body: 0.35, talk: "He comes forward throwing combinations. Slip, duck, and counter." }
};
var CIRCUITS = [
  { id: "amateur", name: "the amateur circuit", rounds: 4, purse: 150, fights: 3, levels: [24, 40] },
  { id: "regional", name: "the regional circuit", rounds: 6, purse: 600, fights: 3, levels: [38, 56] },
  { id: "national", name: "the national rankings", rounds: 10, purse: 2500, fights: 3, levels: [54, 72] },
  { id: "world", name: "the world title", rounds: 12, purse: 12000, fights: 2, levels: [70, 90] }
];
var VENUES = ["the Eastside Rec Center", "the Union Hall Arena", "the Harbor Pavilion", "the Grand Coliseum", "the Summit Dome", "the Crown Garden"];
function newOpponent(rng, lvl, used) {
  var name; do { name = rng.pick(FIRST) + " " + rng.pick(LAST); } while (used[name]); used[name] = 1;
  var st = rng.pick(Object.keys(STYLES)), r = function () { return Math.round(clamp(lvl + rng.range(-12, 12), 15, 99)); };
  return { name: name, nick: rng.pick(NICKS), style: st, power: r(), speed: r(), stamina: r(), defense: r(), chin: r(), footwork: r(), wins: Math.max(0, Math.round(lvl / 4 + rng.range(-3, 6))), losses: Math.round(rng.range(0, 5)), stance: rng() < 0.25 ? "southpaw" : "orthodox" };
}

// ---- Your career --------------------------------------------------------------------------------------------
var GEAR = [
  { id: "gloves", name: "Pro fight gloves", price: 400, about: "More power in every punch.", stat: "power", add: 6 },
  { id: "shoes", name: "Ring shoes", price: 300, about: "Quicker feet.", stat: "footwork", add: 6 },
  { id: "mouthguard", name: "Custom mouthguard", price: 250, about: "A better chin.", stat: "chin", add: 6 },
  { id: "wraps", name: "Gel hand wraps", price: 200, about: "Faster hands.", stat: "speed", add: 5 },
  { id: "rope", name: "Speed rope", price: 150, about: "Better stamina from every drill.", stat: "stamina", add: 4 },
  { id: "coach", name: "A veteran trainer", price: 3000, about: "Every gym session teaches you more.", stat: null, add: 0 },
  { id: "camp", name: "A mountain training camp", price: 8000, about: "Big gains before a title fight.", stat: "stamina", add: 10 }
];
function newCareer(name, stance, seed) {
  var rng = makeRng(seed || 4242), used = {};
  var c = { version: 1, name: name || "Kid Sona", stance: stance === "southpaw" ? "southpaw" : "orthodox", power: 40, speed: 40, stamina: 40, defense: 40, chin: 45, footwork: 40,
    money: 200, energy: 3, wins: 0, losses: 0, draws: 0, kos: 0, circuit: 0, fightInCircuit: 0, gear: [], history: [], belts: [], drills: {}, challenges: {}, opponents: [], seed: seed || 4242 };
  CIRCUITS.forEach(function (ci, i) {
    for (var k = 0; k < ci.fights; k++) c.opponents.push(Object.assign(newOpponent(rng, ci.levels[0] + (ci.levels[1] - ci.levels[0]) * k / Math.max(1, ci.fights - 1), used), { circuit: i }));
  });
  return c;
}
function fixCareer(c) { if (!c || !c.opponents || typeof c.power !== "number") return null; c.gear = c.gear || []; c.drills = c.drills || {}; c.history = c.history || []; c.belts = c.belts || []; c.challenges = c.challenges || {}; return c; }
function nextOpponent(c) { var idx = 0; for (var i = 0; i < c.circuit; i++) idx += CIRCUITS[i].fights; return c.opponents[idx + c.fightInCircuit] || null; }
function careerOver(c) { return c.circuit >= CIRCUITS.length; }
function record(c) { return c.wins + " wins, " + c.losses + " losses" + (c.draws ? ", " + c.draws + " draws" : "") + ", " + c.kos + " by knockout"; }
function profile(c) {
  var s = ["power", "speed", "stamina", "defense", "chin", "footwork"].map(function (k) { return cap(k) + " " + c[k]; }).join(". ");
  return [c.name + ", a " + c.stance + " boxer. Record: " + record(c) + ".", s + ".", "Money: $" + c.money + ". Gym sessions left before your next fight: " + c.energy + ".",
    c.gear.length ? "Your gear: " + c.gear.map(function (g) { return gearItem(g).name; }).join(", ") + "." : "No special gear yet.",
    c.belts.length ? "Belts: " + c.belts.join(", ") + "." : "No belts yet."];
}
function gearItem(id) { for (var i = 0; i < GEAR.length; i++) if (GEAR[i].id === id) return GEAR[i]; return null; }
function buy(c, id) {
  var g = gearItem(id); if (!g) return "That is not in the shop.";
  if (c.gear.indexOf(id) >= 0) return "You already have it.";
  if (c.money < g.price) return "That costs $" + g.price + ". You have $" + c.money + ".";
  c.money -= g.price; c.gear.push(id); if (g.stat) c[g.stat] = clamp(c[g.stat] + g.add, 1, 99);
  return "";
}
function rest(c) { c.energy = 3; return "You rest for a week. You are fresh, with 3 gym sessions before your next fight."; }

// ---- The fight ------------------------------------------------------------------------------------------------
var PUNCHES = {
  jab: { name: "jab", dmg: 4, stam: 2.5, reach: 1, speed: 0.22, land: 0.62 },
  cross: { name: "right hand", dmg: 8, stam: 4.5, reach: 1, speed: 0.32, land: 0.5 },
  hook: { name: "left hook", dmg: 10, stam: 5, reach: 0, speed: 0.36, land: 0.46 },
  hook2: { name: "right hook", dmg: 10, stam: 5, reach: 0, speed: 0.38, land: 0.45 },
  upper: { name: "uppercut", dmg: 12, stam: 6, reach: 0, speed: 0.4, land: 0.4 },
  body: { name: "body shot", dmg: 6, stam: 4, reach: 0, speed: 0.3, land: 0.55, body: true }
};
function fighterOf(src, mine) {
  var p = { name: src.name, power: src.power, speed: src.speed, stamina: src.stamina, defense: src.defense, chin: src.chin, footwork: src.footwork };
  return { info: src, s: p, mine: !!mine, hp: 100, stam: 100, kd: 0, kdTotal: 0, landed: 0, thrown: 0, dmg: 0, roundLanded: 0, roundDmg: 0, busyUntil: 0, def: null, defUntil: 0, recoverUntil: 0, block: false, counterUntil: 0, last: [] };
}
function newFight(c, opp, opts) {
  opts = opts || {};
  var lv = LEVELS[opts.level] ? opts.level : "Rookie", ci = CIRCUITS[opp.circuit || 0] || CIRCUITS[0];
  var f = {
    rng: makeRng(opts.seed || (Date.now() & 0x7fffffff)), level: lv, L: LEVELS[lv], career: c, opp: opp, sparring: !!opts.sparring,
    you: fighterOf({ name: c.name, power: c.power, speed: c.speed, stamina: c.stamina, defense: c.defense, chin: c.chin, footwork: c.footwork }, true), them: fighterOf(opp, false),
    rounds: opts.rounds || (opts.challenge && challenge(opts.challenge) ? challenge(opts.challenge).rounds : opts.sparring ? 1 : ci.rounds), roundLen: (opts.challenge && challenge(opts.challenge) && challenge(opts.challenge).roundLen) || opts.roundLen || 120, round: 1, clock: 0, t: 0, phase: "intro", wait: 0.5,
    distance: 1, attack: null, nextAttack: 3, count: 0, countNext: 0, down: null, getUp: 0, need: 0, scores: [[], [], []], over: false, result: null, how: "", venue: opts.venue || VENUES[(opp.circuit || 0) + 1] || VENUES[0],
    combo: [], comboUntil: 0, stats: { slips: 0, ducks: 0, blocks: 0, counters: 0, taken: 0, landed: {} }
  };
  if (!f.L.distance) f.distance = 0;
  if (f.sparring) { f.roundLen = 60; }
  f.dodgeArrows = !!opts.dodgeArrows;
  if (opts.challenge && challenge(opts.challenge)) { f.challenge = challenge(opts.challenge); if (f.challenge.set) f.challenge.set(f); }
  return f;
}
function fightStart(f) {
  var o = f.opp, c = f.career, ev = [{ crowd: f.sparring ? 0 : 0.5 }];
  if (f.sparring) { ev.push(sayEv("Sparring in the gym. One light round with your partner, " + o.name + ". Headgear on. Work on your defense.", "trainer")); f.phase = "prebell"; f.wait = 1; return ev; }
  ev.push({ music: "walkout" });
  ev.push(sayEv("Ladies and gentlemen, welcome to " + f.venue + "! The main event of the evening, " + f.rounds + " rounds of boxing!", "ring"));
  ev.push(sayEv("In the blue corner, with a record of " + o.wins + " wins and " + o.losses + " losses, " + o.name + "... " + o.nick + "!", "ring"));
  ev.push(sayEv("And in the red corner, with a record of " + c.wins + " wins and " + c.losses + " losses, " + c.name + "!", "ring"));
  ev.push(sayEv("Our opponent tonight is a " + STYLES[o.style].name + ", fighting " + o.stance + ". " + STYLES[o.style].talk, "trainer"));
  if (f.challenge) ev.push(sayEv("Your challenge: " + f.challenge.name + ". " + f.challenge.about + " It does not count on your record.", "trainer"));
  f.phase = "prebell"; f.wait = 1;
  return ev;
}
// ---- Time passing in a fight ----
function fightTick(f, dt, busy) {
  var ev = [];
  if (f.over) return ev;
  f.t += dt;
  if (f.you.blockUntil && f.t > f.you.blockUntil) { f.you.block = false; f.you.blockUntil = 0; }
  if (f.phase === "down") return ev.concat(countTick(f, dt));
  if (f.phase !== "round") {
    if (busy) return ev;
    if (f.wait > 0) { f.wait -= dt; if (f.wait > 0) return ev; }
    if (f.phase === "prebell") return ev.concat(startRound(f));
    if (f.phase === "between") return ev.concat(startRound(f));
    if (f.phase === "decision") return ev.concat(decision(f));
    return ev;
  }
  f.clock += dt;
  // Stamina comes back slowly; less while blocking.
  [f.you, f.them].forEach(function (b) { b.stam = clamp(b.stam + dt * (b.block ? 2.2 : 4.5) * (0.6 + b.s.stamina / 200), 0, 100); });
  if (f.you.def && f.t > f.you.defUntil) { f.you.def = null; f.you.recoverUntil = f.t + 0.22; }
  // The opponent's punch lands?
  if (f.attack && f.t >= f.attack.at) ev = ev.concat(attackLands(f));
  // The opponent decides what to do next.
  if (!f.attack && f.t >= f.nextAttack && f.t >= f.them.busyUntil) ev = ev.concat(aiChoose(f));
  // Ten seconds left.
  if (f.roundLen - f.clock <= 10 && !f.tenWarned) { f.tenWarned = true; ev.push(sndEv("clap10", 0, 0.9), sayEv("Ten seconds left in the round!", "color")); }
  if (f.clock >= f.roundLen) return ev.concat(endRound(f));
  if (!f.sparring && f.rng() < dt * 0.02) ev.push(sayEv(f.rng.pick(["The crowd is on its feet!", "What a pace in this round!", "Both men working hard in there."]), "color"));
  return ev;
}
function startRound(f) {
  var ev = [sndEv("bell", 0, 1)];
  f.phase = "round"; f.clock = 0; f.tenWarned = false; f.you.kd = 0; f.them.kd = 0; f.you.roundLanded = 0; f.them.roundLanded = 0; f.you.roundDmg = 0; f.them.roundDmg = 0;
  f.nextAttack = f.t + 2.5; f.attack = null;
  ev.push(sayEv(f.sparring ? "Go ahead, touch gloves and work." : "Round " + f.round + "!", f.sparring ? "trainer" : "ring"), sayEv("Box!", "ref", true));
  if (f.L.distance) { f.distance = 1; ev.push(sndEv("steps", 0, 0.5)); }
  return ev;
}
function distWords(f) { return ["up close", "at mid range", "out of range"][f.distance]; }
// The opponent: move, feint, or throw.
function aiChoose(f) {
  var r = f.rng, b = f.them, st = STYLES[f.opp.style], ev = [];
  var gap = r.range(f.L.gap[0], f.L.gap[1]) / st.aggr * (b.stam < 30 ? 1.5 : 1) * (1.2 - b.s.speed / 250);
  f.nextAttack = f.t + gap;
  // Footwork: an out-boxer backs off, a swarmer closes in.
  if (f.L.distance && r() < 0.35) {
    var want = f.opp.style === "outboxer" ? 1 + (r() < 0.4 ? 1 : 0) : f.opp.style === "swarmer" || f.opp.style === "brawler" ? 0 : r() < 0.5 ? 0 : 1;
    if (want !== f.distance) { f.distance = want; return [sndEv("steps", r.range(-0.4, 0.4), 0.6), sayEv(f.them.s.name.split(" ")[0] + (want > 0 ? " backs away." : " steps in close."), "help")]; }
  }
  if (f.distance === 2) { f.distance = 1; return [sndEv("steps", 0, 0.6)]; }
  var kind;
  var t = r();
  if (f.distance === 1) kind = t < 0.7 ? "jab" : "cross";
  else kind = t < st.hooks ? (r() < 0.5 ? "hook" : "hook2") : t < st.hooks + st.body ? "body" : t < st.hooks + st.body + 0.15 ? "upper" : r() < 0.5 ? "jab" : "cross";
  var feint = r() < f.L.feint;
  return ev.concat(telegraph(f, kind, feint));
}
// The warning sound, then the punch lands a moment later.
function sideOf(f, kind) {
  var south = f.opp.stance === "southpaw";
  if (kind === "hook") return south ? 1 : -1;   // his left hook comes from your right... from the pitcher's view: your left side
  if (kind === "hook2") return south ? -1 : 1;
  return 0;
}
function telegraph(f, kind, feint) {
  var P = PUNCHES[kind], side = sideOf(f, kind), warn = f.L.warn * (1.15 - f.them.s.speed / 250) * (kind === "jab" ? 0.8 : 1);
  var cue = kind === "jab" || kind === "cross" ? "cue_straight" : kind === "upper" ? "cue_upper" : kind === "body" ? "cue_body" : "cue_hook";
  var ev = [sndEv(cue, side * 0.9, 0.9)];
  if (f.L.hints && !feint) ev.push(sayEv(kind === "jab" || kind === "cross" ? "Straight! Slip or block." : kind === "upper" ? "Uppercut! Lean back." : kind === "body" ? "Body! Block." : "Hook from the " + (side < 0 ? "left" : "right") + "! Duck.", "help", true));
  if (feint) { f.them.busyUntil = f.t + 0.5; f.feinting = f.t + warn; return ev; }
  f.attack = { kind: kind, side: side, at: f.t + warn, warnedAt: f.t };
  // A combination: another punch right behind this one.
  if (f.rng() < f.L.combo) f.attack.combo = f.rng.pick(kind === "jab" ? ["cross", "hook"] : ["hook2", "body", "jab"]);
  return ev;
}
function attackLands(f) {
  var a = f.attack, P = PUNCHES[a.kind], y = f.you, b = f.them, r = f.rng, ev = [];
  f.attack = null; b.thrown++;
  var mult = 1, dodged = false, blocked = false, words = "";
  var straight = a.kind === "jab" || a.kind === "cross";
  if (y.def === "slipL" || y.def === "slipR") {
    var slipSide = y.def === "slipL" ? -1 : 1;
    if (straight) dodged = true;
    else if (a.kind === "hook" || a.kind === "hook2") { if (slipSide === a.side) mult = 1.35; else dodged = r() < 0.5; }
    else if (a.kind === "body") dodged = r() < 0.4;
    else mult = 0.8;
  } else if (y.def === "duck") {
    if (a.kind === "hook" || a.kind === "hook2") dodged = true; else if (a.kind === "upper") mult = 1.7; else if (straight) dodged = r() < 0.55; else mult = 1.1;
  } else if (y.def === "lean") {
    if (a.kind === "upper") dodged = true; else if (straight) dodged = r() < 0.45; else if (a.kind === "body") mult = 1.1;
  } else if (y.block) { blocked = true; mult = a.kind === "upper" ? 0.45 : a.kind === "body" ? 0.3 : 0.25; }
  if (dodged) {
    y.counterUntil = f.t + 0.7; f.stats[y.def === "duck" ? "ducks" : y.def === "lean" ? "slips" : "slips"]++;
    ev.push(hitEv(r, "whiff", a.side * 0.7, 0.8));
    if (r() < 0.35) ev.push(sayEv(r.pick(["Makes him miss!", "Slipped it beautifully.", "Nothing there!", "Great defense."]), "pbp"));
    if (!f.L.hints && r() < 0.15) ev.push(sayEv("Counter now!", "trainer"));
  } else {
    var dmg = DMG * P.dmg * (0.55 + b.s.power / 110) * STYLES[f.opp.style].power * mult * f.L.dmgIn * (b.stam < 20 ? 0.6 : 1) * (1.25 - y.s.chin / 250) * (f.sparring ? 0.5 : 1);
    if (blocked) { f.stats.blocks++; y.stam = clamp(y.stam - 2, 0, 100); ev.push(hitEv(r, "block", a.side * 0.6, 0.9)); }
    else { f.stats.taken++; ev.push(hitEv(r, landSound(a.kind, dmg * 0.5 / DMG), a.side * 0.6, 1), { crowd: 0.75 }); }
    hurt(f, y, dmg, P.body ? dmg * 1.6 : dmg * 0.3);
    b.landed += blocked ? 0 : 1; b.roundLanded += blocked ? 0.3 : 1; b.dmg += dmg; b.roundDmg += dmg;
    if (!blocked && dmg * 0.5 / DMG > 5) ev.push(sayEv(r.pick(["Big " + P.name + " lands!", "Ooh, a hard " + P.name + "!", "He's caught by the " + P.name + "!"]), "pbp"));
    if (y.hp <= 0) return ev.concat(knockdown(f, y));
    if (!blocked && y.hp < 30 && !f.hurtWarned) { f.hurtWarned = true; ev.push(sayEv("You're hurt! Block, or clinch with C!", "trainer", true), sndEv("heartbeat", 0, 0.8)); }
  }
  b.busyUntil = f.t + 0.35;
  if (a.combo && b.stam > 15) ev = ev.concat(telegraph(f, a.combo, false));
  else if (f.nextAttack < f.t + 0.6) f.nextAttack = f.t + 0.6;
  return ev;
}
function hurt(f, who, dmg, stamDmg) { who.hp = clamp(who.hp - dmg, 0, 100); who.stam = clamp(who.stam - stamDmg, 0, 100); }
// ---- Your punches and your defense ----
function fightKey(f, a) {
  var ev = [], y = f.you, b = f.them, r = f.rng;
  if (f.over) return ev;
  if (a === "status") return [sayEv(fightStatus(f), "help", true)];
  if (f.phase === "down") return getUpKey(f, a);
  if (f.phase !== "round") { if (a === "space" || a === "go") f.wait = 0; return ev; }
  if (a === "blockToggle") a = y.block ? "blockOff" : "blockOn";
  if (a === "blockOn") { y.block = true; return [sndEv("guard", 0, 0.4)]; }
  if (a === "blockOff") { y.block = false; return ev; }
  if (a === "slipL" || a === "slipR" || a === "duck" || a === "lean") {
    if (f.t < y.recoverUntil || y.def) return [sndEv("tired", 0, 0.3)];
    y.def = a; y.defUntil = f.t + 0.45 + y.s.footwork / 1000; y.block = false;
    if (y.stam < 8) { y.defUntil = f.t + 0.2; }
    y.stam = clamp(y.stam - 1.5, 0, 100);
    return [sndEv(a === "duck" ? "duck" : "slip", a === "slipL" ? -0.7 : a === "slipR" ? 0.7 : 0, 0.6)];
  }
  if (a === "forward" || a === "back") {
    if (!f.L.distance) return [sayEv("On Rookie, your footwork is automatic.", "help", true)];
    var d = clamp(f.distance + (a === "forward" ? -1 : 1), 0, 2);
    if (d === f.distance) return [sayEv(a === "forward" ? "You are already up close." : "You are already out of range.", "help", true)];
    f.distance = d; y.stam = clamp(y.stam - 1, 0, 100); return [sndEv("steps", 0, 0.6), sayEv("You are " + distWords(f) + ".", "help", true)];
  }
  if (a === "clinch") {
    if (f.distance > 0 && f.L.distance) return [sayEv("Get close first.", "help", true)];
    f.attack = null; f.nextAttack = f.t + 2.5; y.hp = clamp(y.hp + 3, 0, 100); y.stam = clamp(y.stam + 6, 0, 100);
    if (f.L.distance) f.distance = 1;
    return [sndEv("clinch", 0, 0.7), sayEv("They're tied up.", "pbp"), sayEv("Break!", "ref", true)];
  }
  var P = PUNCHES[a]; if (!P) return ev;
  if (f.t < y.busyUntil) return ev;
  if (y.stam < P.stam) return [sndEv("tired", 0, 0.5), sayEv("Too tired to punch. Block and breathe.", "help", true)];
  y.block = false; y.thrown++; y.stam -= P.stam * (1.2 - y.s.stamina / 250);
  y.busyUntil = f.t + P.speed * (1.25 - y.s.speed / 220);
  var pan = a === "hook" ? -0.5 : a === "hook2" ? 0.5 : 0;
  if (f.L.distance && P.reach < f.distance) { ev.push(hitEv(r, "whiff", pan, 0.7)); if (r() < 0.4) ev.push(sayEv(f.distance === 2 ? "You're out of range. Step in with " + stepKey(f) + "." : "Too far for a " + P.name + ". Step in, or jab.", "help", true)); return ev; }
  // Combination bonus: punches thrown quickly one after another.
  if (f.t > f.comboUntil) f.combo = []; f.combo.push(a); f.comboUntil = f.t + 0.9;
  var counter = f.t < y.counterUntil;
  var repeat = y.last.length >= 2 && y.last.every(function (x) { return x === a; });
  y.last.push(a); if (y.last.length > 3) y.last.shift();
  var land = 0.62 * P.land * (0.75 + y.s.speed / 200) / (0.75 + b.s.defense / 200) / STYLES[f.opp.style].defense * (counter ? 1.5 : 1) * (repeat ? 0.65 : 1) * (b.stam < 20 ? 1.2 : 1) * (f.level === "Rookie" ? 1.15 : 1);
  if (f.attack && f.attack.at - f.t < 0.15) land *= 1.3;   // trading at the same moment
  if (r() > Math.min(0.92, land)) {
    var blockIt = r() < 0.55;
    ev.push(hitEv(r, blockIt ? "block" : "whiff", pan, 0.8));
    if (r() < 0.25) ev.push(sayEv(blockIt ? "Blocked." : r.pick(["Misses.", "He slips it.", "Just short."]), "pbp"));
    if (!blockIt && STYLES[f.opp.style] === STYLES.counter && !f.attack && r() < 0.4) ev = ev.concat(telegraph(f, r.pick(["cross", "hook"]), false));
    return ev;
  }
  var combo = f.combo.length >= 3 ? 1.25 : 1;
  var dmg = DMG * P.dmg * (0.55 + y.s.power / 110) * (counter ? 1.6 : 1) * combo * (y.stam < 20 ? 0.6 : 1) * (1.25 - b.s.chin / 250) * (f.sparring ? 0.5 : 1);
  hurt(f, b, dmg, P.body ? dmg * 1.8 : dmg * 0.3);
  y.landed++; y.roundLanded++; y.dmg += dmg; y.roundDmg += dmg;
  if (counter) { f.stats.counters++; y.counterUntil = 0; }
  f.stats.landed[a] = (f.stats.landed[a] || 0) + 1;
  ev.push(hitEv(r, landSound(a, dmg * 0.5 / DMG), pan, 1), { crowd: 0.8 });
  if (counter && r() < 0.6) ev.push(sayEv(r.pick(["What a counter!", "Beautiful counter " + P.name + "!", "Makes him pay!"]), "pbp"));
  else if (f.combo.length >= 3 && r() < 0.5) ev.push(sayEv("A " + f.combo.length + "-punch combination!", "pbp"));
  else if (dmg * 0.5 / DMG > 5.5 && r() < 0.6) ev.push(sayEv(r.pick(["Big " + P.name + "!", "Oh, he felt that " + P.name + "!", "A thudding " + P.name + "!"]), "pbp"));
  if (b.hp <= 0) return ev.concat(knockdown(f, b));
  if (b.hp < 30 && !f.themHurt) { f.themHurt = true; ev.push(sayEv("He's hurt! He's in trouble!", "pbp", true), { crowd: 1 }); }
  return ev;
}
// ---- Knockdowns ----
function knockdown(f, who) {
  var ev = [sndEv("thud", 0, 1), { crowd: 1 }];
  who.kd++; who.kdTotal++; f.attack = null; f.you.block = false; f.you.def = null;
  f.phase = "down"; f.down = who; f.count = 0; f.countNext = f.t + 1.6; f.getUp = 0;
  f.need = Math.round(clamp(6 + who.kdTotal * 4 + who.kd * 3 - who.s.chin / 15, 4, 26));
  ev.push(sayEv(who.mine ? "Down goes " + who.s.name.split(" ")[0] + "! You're down!" : "Down goes " + who.s.name.split(" ")[0] + "!", "pbp", true));
  if (who.mine) ev.push(sayEv("Get up! Press Space again and again to get up before ten!", "help", true));
  if (who.kd >= 3 && !f.sparring) { f.down = null; return ev.concat(stopFight(f, who === f.you ? "them" : "you", "TKO", "three knockdowns in the round")); }
  if (f.sparring) { f.down = null; f.phase = "round"; who.hp = 40; return ev.concat([sayEv("Easy, easy. That's sparring. Shake it off.", "trainer")]); }
  return ev;
}
function countTick(f, dt) {
  var ev = [], who = f.down;
  if (!who) return ev;
  if (f.t < f.countNext) return ev;
  f.count++; f.countNext = f.t + 1.0;
  if (f.count <= 10) ev.push(sayEv(String(f.count), "ref", true));
  if (!who.mine) {
    // Does he get up?
    var chance = clamp(0.3 + who.s.chin / 400 - who.kdTotal * 0.08, 0.05, 0.55) * (f.count >= 5 ? 1.4 : 0.6);
    if (f.count >= 3 && f.count < 10 && f.rng() < chance) return ev.concat(standUp(f, who));
  }
  if (f.count >= 10) return ev.concat(stopFight(f, who.mine ? "them" : "you", "KO", "a ten count"));
  return ev;
}
function getUpKey(f, a) {
  var who = f.down; if (!who || !who.mine || (a !== "space" && a !== "go" && a !== "blockOn")) return [];
  f.getUp++;
  var ev = [sndEv("getup", 0, 0.3)];
  if (f.getUp >= f.need && f.count >= 2) return ev.concat(standUp(f, who));
  return ev;
}
function standUp(f, who) {
  who.hp = clamp(25 + who.s.chin / 4 - who.kdTotal * 5, 15, 55); who.stam = Math.max(who.stam, 40);
  f.phase = "round"; f.down = null; f.nextAttack = f.t + 2.2; f.hurtWarned = false; f.themHurt = false;
  return [sayEv((who.mine ? "You beat the count!" : who.s.name.split(" ")[0] + " beats the count!") + " He's up at " + f.count + "!", "pbp", true), sayEv("Box!", "ref", true), { crowd: 0.9 }];
}
function stopFight(f, winner, how, why) {
  var ev = [sndEv("bell_end", 0, 1), { crowd: 1 }];
  f.over = false; f.phase = "over"; f.result = winner; f.how = how;
  var w = winner === "you" ? f.you : f.them;
  ev.push(sayEv("It's all over! " + w.s.name + " wins by " + (how === "KO" ? "knockout" : "technical knockout") + " in round " + f.round + "!", "pbp", true));
  ev.push({ music: winner === "you" ? "victory" : "defeat" });
  return ev.concat(finish(f));
}
// ---- The end of a round, and the corner ----
function judgeRound(f, j) {
  var y = f.you, b = f.them, r = f.rng;
  var ys = y.roundLanded * 1 + y.roundDmg * 0.15 + r.range(-1.2, 1.2) * (j + 1) * 0.5, bs = b.roundLanded * 1 + b.roundDmg * 0.15 + r.range(-1.2, 1.2) * (j + 1) * 0.5;
  var you = 10, them = 10;
  if (Math.abs(ys - bs) < 0.8) { /* even */ } else if (ys > bs) them = 9; else you = 9;
  you -= y.kd; them -= b.kd;
  if (y.kd && !b.kd) { you = Math.min(you, 8); them = 10; } if (b.kd && !y.kd) { them = Math.min(them, 8); you = 10; }
  return [you, them];
}
function endRound(f) {
  var ev = [sndEv("bell", 0, 1)], y = f.you, b = f.them;
  f.attack = null; y.block = false; y.def = null;
  for (var j = 0; j < 3; j++) f.scores[j].push(judgeRound(f, j));
  if (f.round >= f.rounds) { f.phase = "decision"; f.wait = 1.5; ev.push(sayEv("That's the final bell! We go to the judges' scorecards.", "pbp")); return ev; }
  // The corner: rest, and advice.
  y.hp = clamp(y.hp + 18 + y.s.chin / 10, 0, 100); y.stam = clamp(y.stam + 45, 0, 100);
  b.hp = clamp(b.hp + 18 + b.s.chin / 10, 0, 100); b.stam = clamp(b.stam + 45, 0, 100);
  f.round++; f.phase = "between"; f.wait = 4;
  var mine = f.scores[0][f.scores[0].length - 1];
  ev.push(sayEv("End of round " + (f.round - 1) + ". " + (mine[0] > mine[1] ? "A good round for you." : mine[0] < mine[1] ? "That round looked like his." : "A close round."), "color"));
  ev.push(sayEv(cornerAdvice(f), "trainer"));
  if (!f.sparring && f.rng() < 0.6) ev.push(sndEv("ringcard", 0, 0.5));
  ev.push(sayEv("Press Space when you are ready for round " + f.round + ".", "help"));
  return ev;
}
function cornerAdvice(f) {
  var y = f.you, b = f.them, st = f.stats, r = f.rng, tips = [];
  if (y.hp < 45) tips.push("You took a lot in there. Keep your hands up and move your head.");
  if (y.stam < 40) tips.push("You're breathing hard. Don't load up on every punch. Use the jab.");
  if (b.hp < 45) tips.push("He's hurt! Go to the body, then upstairs.");
  if (st.counters < 1 && f.round > 2) tips.push("Make him miss, then counter right away. That's where the points are.");
  if (y.thrown < f.round * 8) tips.push("You need to let your hands go. Throw more.");
  if (f.opp.style === "outboxer" && f.distance > 0) tips.push("Cut off the ring. Step in with " + stepKey(f) + " and work inside.");
  if (f.opp.style === "brawler") tips.push("When he loads up on the hook, duck it and come back with an uppercut.");
  tips.push(r.pick(["Breathe. You're doing fine.", "Stay patient. Your chance is coming.", "Jab, jab, then the right hand."]));
  return "Your trainer in the corner: " + tips.slice(0, 2).join(" ");
}
function decision(f) {
  var ev = [], cards = f.scores.map(function (rs) { return rs.reduce(function (a, s) { return [a[0] + s[0], a[1] + s[1]]; }, [0, 0]); });
  var youWin = cards.filter(function (c) { return c[0] > c[1]; }).length, themWin = cards.filter(function (c) { return c[1] > c[0]; }).length;
  f.phase = "over";
  var read = cards.map(function (c) { return Math.max(c[0], c[1]) + " to " + Math.min(c[0], c[1]); }).join(", ");
  if (youWin >= 2 || themWin >= 2) {
    f.result = youWin >= 2 ? "you" : "them";
    var unanimous = youWin === 3 || themWin === 3;
    f.how = unanimous ? "unanimous decision" : "split decision";
    var w = f.result === "you" ? f.you : f.them;
    ev.push(sayEv("Ladies and gentlemen, we go to the scorecards. " + read + ". For the winner by " + f.how + "... " + w.s.name + "!", "ring", true));
    ev.push({ crowd: 1 }, { music: f.result === "you" ? "victory" : "defeat" });
  } else { f.result = "draw"; f.how = "draw"; ev.push(sayEv("The scorecards read " + read + ". This fight is a draw!", "ring", true)); }
  return ev.concat(finish(f));
}
// The fight is over: the record, the purse, the next step.
function finish(f) {
  var c = f.career, ev = [], o = f.opp;
  f.over = true;
  var acc = f.you.thrown ? Math.round(100 * f.you.landed / f.you.thrown) : 0;
  f.summary = "You landed " + f.you.landed + " of " + f.you.thrown + " punches, " + acc + " percent. He landed " + f.them.landed + " of " + f.them.thrown + ". Knockdowns: you scored " + f.them.kdTotal + ", and went down " + f.you.kdTotal + ".";
  if (f.sparring) { gain(c, "defense", 1); gain(c, "footwork", 1); f.summary += " Good sparring: defense and footwork up by 1."; ev.push(sayEv("Good work today. " + f.summary, "trainer")); return ev; }
  if (f.challenge) return ev.concat(challengeFinish(f));
  if (f.quick) { ev.push(sayEv(f.summary, "color")); return ev; }
  var ci = CIRCUITS[c.circuit] || CIRCUITS[CIRCUITS.length - 1];
  var purse = Math.round(ci.purse * (f.result === "you" ? 1 : f.result === "draw" ? 0.6 : 0.4) * (f.how === "KO" || f.how === "TKO" ? 1.25 : 1));
  c.money += purse; c.energy = 3;
  if (f.result === "you") { c.wins++; if (f.how === "KO" || f.how === "TKO") c.kos++; c.fightInCircuit++; } else if (f.result === "them") c.losses++; else c.draws++;
  c.history.push({ opp: o.name, result: f.result, how: f.how, round: f.round, circuit: c.circuit });
  var lines = ["Your purse: $" + purse + ". " + f.summary];
  if (f.result === "you" && c.fightInCircuit >= ci.fights) {
    var belt = ci.id === "world" ? "the world championship" : ci.name.replace("the ", "") + " title";
    c.belts.push(belt); c.circuit++; c.fightInCircuit = 0;
    lines.push(c.circuit >= CIRCUITS.length ? "You are the champion of the world! What a career!" : "You win " + belt + "! Next stop: " + CIRCUITS[c.circuit].name + ", with " + CIRCUITS[c.circuit].rounds + "-round fights.");
    ev.push({ music: "victory" });
  } else if (f.result === "them") lines.push("You'll get a rematch. Train hard, and come back stronger.");
  ev.push(sayEv(lines.join(" "), "color"));
  return ev;
}
function gain(c, stat, n) { c[stat] = clamp(c[stat] + n, 1, 99); }
function fightStatus(f) {
  var y = f.you, b = f.them, left = Math.max(0, Math.round(f.roundLen - f.clock));
  return "Round " + f.round + " of " + f.rounds + ", " + left + " seconds left. Your health " + Math.round(y.hp) + ", stamina " + Math.round(y.stam) + ". His health " + Math.round(b.hp) + ", stamina " + Math.round(b.stam) + ". You are " + distWords(f) + "." + (f.challenge ? " Challenge: " + f.challenge.left(f) : "");
}
// The on-screen buttons for a fight. The number and order stay the same.
function fightButtons(f) {
  var down = f.phase === "down";
  return [
    { action: down ? "space" : "jab", label: down ? "Get up! (Space, again and again)" : "Jab (J)" }, { action: "cross", label: "Right hand (K)" }, { action: "hook", label: "Left hook (U)" },
    { action: "hook2", label: "Right hook (I)" }, { action: "upper", label: "Uppercut (O)" }, { action: "body", label: "Body shot (M)" },
    { action: "slipL", label: "Slip left (Left)" }, { action: "slipR", label: "Slip right (Right)" }, { action: "duck", label: "Duck (Down)" }, { action: "lean", label: f.dodgeArrows ? "Lean back (Up)" : "Lean back (Shift)" },
    { action: "blockToggle", label: f.dodgeArrows ? (f.you.block ? "Stop blocking" : "Block (Down, when a body shot comes)") : f.you.block ? "Stop blocking (Space)" : "Block (hold Space)" }, { action: "forward", label: f.dodgeArrows ? "Step in (Page Up)" : "Step in (Up)" }, { action: "back", label: "Step back (Page Down)" },
    { action: "clinch", label: "Clinch (C)" }, { action: "status", label: "Status (S)" }
  ];
}
// A whole fight played by two computer boxers, for tests: "you" press keys by a simple plan.
function autoFight(c, opp, level, seed, skill) {
  var f = newFight(c, opp, { level: level, seed: seed, roundLen: 60 }), r = makeRng(seed + 7), n = 0;
  f.quick = !!opp.quick;
  fightStart(f);
  while (!f.over && n++ < 200000) {
    fightTick(f, 0.05, false);
    if (f.phase === "between" || f.phase === "prebell") f.wait = 0;
    if (f.phase === "down" && f.down && f.down.mine && r() < 0.5) fightKey(f, "space");
    if (f.phase !== "round") continue;
    if (f.attack && f.attack.at - f.t < 0.25 && !f.you.def && r() < skill) {
      var k = f.attack.kind, act = k === "jab" || k === "cross" ? (r() < 0.5 ? "slipL" : "slipR") : k === "upper" ? "lean" : k === "body" ? "blockOn" : "duck";
      fightKey(f, act); if (act === "blockOn") { fightTick(f, 0.3, false); fightKey(f, "blockOff"); }
    }
    if (r() < 0.05 * skill + 0.01) fightKey(f, f.distance > 0 && r() < 0.5 && f.L.distance ? "forward" : r.pick(["jab", "jab", "cross", "hook", "hook2", "body", "upper"]));
  }
  return f;
}

// ---- Challenges: special fights with a goal, and a reward the first time you meet it (1.3.0) --------------------
// opp: the opponent's strength (15 to 99), style and stance; set: changes before the bell; goal(f): met or not, at the end.
// They do not count on your record. You keep your level of play (Rookie, Pro or Champion).
function won(f) { return f.result === "you"; }
function byKO(f) { return won(f) && (f.how === "KO" || f.how === "TKO"); }
function standing(f) { return !(f.result === "them" && /KO/.test(f.how)); }
function landed(f, k) { return f.stats.landed[k] || 0; }
var CHALLENGES = [
  { id: "firstko", name: "First knockout", about: "Knock out an easy opponent. Two rounds.", opp: { lvl: 20, style: "brawler" }, rounds: 2, money: 200, stat: "power",
    goal: byKO, left: function (f) { return "Knock him out."; } },
  { id: "makemiss", name: "Make him miss", about: "Make him miss 12 punches: slip, duck and lean. You must still be standing at the end. Two rounds.", opp: { lvl: 32, style: "swarmer", chin: 96 }, rounds: 2, money: 250, stat: "defense",
    goal: function (f) { return f.stats.slips + f.stats.ducks >= 12 && standing(f); }, left: function (f) { return "He has missed " + (f.stats.slips + f.stats.ducks) + " of 12."; } },
  { id: "jabmaster", name: "Jab master", about: "Land at least 20 jabs, and still be standing at the end. Three rounds against an out-boxer with a strong chin.", opp: { lvl: 32, style: "outboxer", chin: 96 }, rounds: 3, money: 300, stat: "speed",
    goal: function (f) { return standing(f) && landed(f, "jab") >= 20; }, left: function (f) { return "Jabs landed: " + landed(f, "jab") + " of 20."; } },
  { id: "counter", name: "Counter king", about: "Land 6 counters: make him miss, then punch right away. Three rounds against a counter-puncher.", opp: { lvl: 36, style: "counter" }, rounds: 3, money: 350, stat: "speed",
    goal: function (f) { return f.stats.counters >= 6; }, left: function (f) { return "Counters: " + f.stats.counters + " of 6."; } },
  { id: "body", name: "Body snatcher", about: "Land at least 12 body shots, and still be standing at the end. Three rounds against a brawler with a strong chin.", opp: { lvl: 36, style: "brawler", chin: 96 }, rounds: 3, money: 350, stat: "power",
    goal: function (f) { return standing(f) && landed(f, "body") >= 12; }, left: function (f) { return "Body shots landed: " + landed(f, "body") + " of 12."; } },
  { id: "untouchable", name: "Untouchable", about: "Win a one-round fight, and get hit cleanly no more than 12 times. Blocked punches do not count.", opp: { lvl: 34, style: "outboxer" }, rounds: 1, money: 400, stat: "defense",
    goal: function (f) { return won(f) && f.stats.taken <= 12; }, left: function (f) { return "Clean hits on you: " + f.stats.taken + ". No more than 12."; } },
  { id: "southpaw", name: "Southpaw puzzle", about: "Beat a left-handed boxer. His hooks come from the other side. Four rounds.", opp: { lvl: 38, style: "counter", stance: "southpaw" }, rounds: 4, money: 450, stat: "footwork",
    goal: won, left: function (f) { return "Win the fight."; } },
  { id: "speed", name: "First-round knockout", about: "Knock him out before the first bell. One round of three minutes.", opp: { lvl: 28, style: "swarmer" }, rounds: 1, roundLen: 180, money: 500, stat: "power",
    goal: byKO, left: function (f) { return "Knock him out in this round."; } },
  { id: "comeback", name: "Comeback", about: "You start the fight already hurt, with 55 health. Win anyway. Three rounds.", opp: { lvl: 35, style: "brawler" }, rounds: 3, money: 600, stat: "chin",
    set: function (f) { f.you.hp = 55; f.you.stam = 70; }, goal: won, left: function (f) { return "Win the fight."; } },
  { id: "chin", name: "Iron chin", about: "A huge puncher with little else. Win, and do not go down once. Four rounds.", opp: { lvl: 38, style: "brawler", power: 84, speed: 32, defense: 28 }, rounds: 4, money: 700, stat: "chin",
    goal: function (f) { return won(f) && f.you.kdTotal === 0; }, left: function (f) { return f.you.kdTotal ? "You went down. This one is lost, but finish the fight." : "Win, and stay on your feet."; } },
  { id: "storm", name: "Survive the storm", about: "A world-class swarmer. You do not have to win: just be standing at the final bell. Four rounds.", opp: { lvl: 68, style: "swarmer" }, rounds: 4, money: 900, stat: "stamina",
    goal: standing, left: function (f) { return "Be standing at the final bell."; } },
  { id: "legend", name: "The legend", about: "The hardest fight in the game: a world champion at his best. Win. Six rounds.", opp: { lvl: 88, style: "counter", chin: 90 }, rounds: 6, money: 2500, stat: "power",
    goal: won, left: function (f) { return "Win the fight."; } }
];
function challenge(id) { for (var i = 0; i < CHALLENGES.length; i++) if (CHALLENGES[i].id === id) return CHALLENGES[i]; return null; }
// The opponent for a challenge: the same name and boxer every time you try it.
function challengeOpponent(id) {
  var ch = challenge(id); if (!ch) return null;
  var rng = makeRng(7000 + CHALLENGES.indexOf(ch) * 131), o = newOpponent(rng, ch.opp.lvl, {});
  ["style", "stance", "power", "speed", "defense", "chin"].forEach(function (k) { if (ch.opp[k] !== undefined) o[k] = ch.opp[k]; });
  o.circuit = ch.opp.lvl > 75 ? 3 : ch.opp.lvl > 55 ? 2 : ch.opp.lvl > 35 ? 1 : 0;
  return o;
}
function challengesDone(c) { var n = 0; CHALLENGES.forEach(function (ch) { if ((c.challenges || {})[ch.id]) n++; }); return n; }
// The list for the Challenges page: one line each.
function challengeLines(c) {
  return CHALLENGES.map(function (ch, i) { return { id: ch.id, label: (i + 1) + ". " + ch.name + ((c.challenges || {})[ch.id] ? ", done" : ", reward $" + ch.money + " and " + ch.stat + " up by 2") + ". " + ch.about }; });
}
function challengeFinish(f) {
  var c = f.career, ch = f.challenge, met = ch.goal(f), first = met && !(c.challenges || {})[ch.id];
  c.challenges = c.challenges || {};
  f.challengeMet = met;
  var line = met ? "Challenge complete: " + ch.name + "!" : "Challenge not met: " + ch.name + ". " + ch.left(f) + " Try again any time.";
  if (first) { c.challenges[ch.id] = true; c.money += ch.money; gain(c, ch.stat, 2); line += " You earn $" + ch.money + ", and your " + ch.stat + " goes up by 2, to " + c[ch.stat] + "."; }
  else if (met) line += " You had already done this one, so there is no reward this time.";
  line += " Challenges done: " + challengesDone(c) + " of " + CHALLENGES.length + ".";
  if (met && challengesDone(c) === CHALLENGES.length && first) line += " You have done every challenge! What a fighter!";
  f.summary += " " + line;
  return [sayEv(f.summary, "color")];
}

// ---- The gym: drills you play in real time ----------------------------------------------------------------------
var DRILLS = {
  speedbag: { name: "Speed bag", stat: "speed", about: "Hit the bag on the beat: press Space each time you hear the tap. The beat gets faster." },
  heavybag: { name: "Heavy bag", stat: "power", about: "Wind up as the tone rises. Press Space at the very top for a full-power shot." },
  rope: { name: "Jump rope", stat: "stamina", about: "The rope swishes past your left side, then your right. Press Left arrow or Right arrow to match each swish." },
  mitts: { name: "Mitt work with your trainer", stat: "defense", about: "Your trainer calls a move: jab, hook, duck, slip. Do it fast. J jab, U hook, Down duck, Left or Right slip." },
  sparring: { name: "Sparring", stat: "footwork", about: "One light round with a partner. Defense and footwork go up." }
};
var MITT_CALLS = [["Jab!", "jab"], ["Right hand!", "cross"], ["Hook!", "hook"], ["Duck!", "duck"], ["Slip left!", "slipL"], ["Slip right!", "slipR"], ["Uppercut!", "upper"], ["Body!", "body"]];
function newDrill(c, id, seed) {
  var d = { id: id, c: c, rng: makeRng(seed || (Date.now() & 0x7fffffff)), t: 0, score: 0, tries: 0, over: false, phase: "intro", wait: 0.5, beat: 0.75, next: 0, side: -1, len: 30 };
  return d;
}
function drillStart(d) { var D = DRILLS[d.id]; d.phase = "intro"; d.wait = 0.3; return [sayEv(D.name + ". " + D.about + " Thirty seconds. Press Space to begin.", "trainer")]; }
function drillTick(d, dt, busy) {
  var ev = [], r = d.rng;
  if (d.over) return ev;
  if (d.phase === "intro") return ev;
  d.t += dt;
  if (d.t >= d.len) return drillEnd(d);
  if (d.id === "speedbag") {
    if (d.t >= d.next) { ev.push(sndEv("bagtap", r.range(-0.2, 0.2), 0.8)); d.cue = d.next; d.next += d.beat; d.beat = Math.max(0.32, d.beat * 0.985); d.tries++; d.hit = false; }
  } else if (d.id === "rope") {
    if (d.t >= d.next) { d.side = -d.side; ev.push(sndEv("rope", d.side * 0.85, 0.9)); d.cue = d.next; d.cueSide = d.side; d.next += d.beat; d.beat = Math.max(0.42, d.beat * 0.99); d.tries++; d.hit = false; }
  } else if (d.id === "heavybag") {
    if (!d.wind) { d.wind = { t: 0, len: r.range(1.2, 1.8) }; d.tries++; }
    d.wind.t += dt; var band = Math.floor(Math.min(1, d.wind.t / d.wind.len) * 8);
    if (band !== d.band) { d.band = band; ev.push({ tone: band / 8 }); }
    if (d.wind.t > d.wind.len + 0.5) { d.wind = null; d.band = -1; ev.push(sndEv("whiff", 0, 0.5)); }
  } else if (d.id === "mitts") {
    if (!d.call && d.t >= d.next) { d.call = r.pick(MITT_CALLS); d.callAt = d.t; d.tries++; ev.push(sayEv(d.call[0], "trainer", true)); }
    if (d.call && d.t - d.callAt > 2.2) { d.call = null; d.next = d.t + 0.6; ev.push(sndEv("whiff", 0, 0.4)); }
  }
  return ev;
}
function drillKey(d, a) {
  var ev = [], r = d.rng;
  if (d.over) return ev;
  if (d.phase === "intro") { if (a === "space" || a === "go" || a === "blockOn") { d.phase = "go"; d.t = 0; d.next = 0.8; return [sndEv("bell", 0, 0.6)]; } return ev; }
  if (d.id === "speedbag" && (a === "space" || a === "blockOn")) {
    var off = Math.min(Math.abs(d.t - d.cue), Math.abs(d.t - d.next));
    if (off < d.beat * 0.22 && !d.hit) { d.hit = true; d.score++; return [sndEv("bagtap", 0, 1)]; }
    return [sndEv("thud", 0, 0.3)];
  }
  if (d.id === "rope" && (a === "slipL" || a === "slipR")) {
    var side = a === "slipL" ? -1 : 1, off2 = Math.abs(d.t - d.cue);
    if (side === d.cueSide && off2 < 0.32 && !d.hit) { d.hit = true; d.score++; return [sndEv("hop", side * 0.5, 0.7)]; }
    return [sndEv("trip", 0, 0.6)];
  }
  if (d.id === "heavybag" && (a === "space" || a === "blockOn") && d.wind) {
    var k = d.wind.t / d.wind.len, q = 1 - Math.abs(1 - k) * 3;
    d.wind = null; d.band = -1;
    if (q > 0.75) { d.score++; return [hitEv(r, "hit_heavy", 0, 1), sayEv(r.pick(["Boom!", "Now that's power!", "Bag's swinging!"]), "trainer")]; }
    return [hitEv(r, "hit_head", 0, 0.6)];
  }
  if (d.id === "mitts" && d.call) {
    var want = d.call[1];
    if (a === want) { var fast = d.t - d.callAt < 1.0; d.score += fast ? 1 : 0.5; d.call = null; d.next = d.t + r.range(0.5, 1.1); return [sndEv(/slip|duck/.test(a) ? "whiff" : "mitt", 0, 1), fast ? sndEv("click", 0, 0.3) : { crowd: 0 }]; }
    if (/^(jab|cross|hook|hook2|upper|body|duck|slipL|slipR)$/.test(a)) { var asked = d.call[0].replace("!", "").toLowerCase(); d.call = null; d.next = d.t + 0.8; return [sndEv("trip", 0, 0.4), sayEv("No, " + asked + ".", "trainer", true)]; }
  }
  return ev;
}
function drillEnd(d) {
  var c = d.c, D = DRILLS[d.id];
  d.over = true;
  var pct = d.tries ? d.score / d.tries : 0;
  var gainN = pct > 0.8 ? 3 : pct > 0.55 ? 2 : pct > 0.25 ? 1 : 0;
  if (c.gear.indexOf("coach") >= 0 && gainN) gainN++;
  if (d.id === "rope" && c.gear.indexOf("rope") >= 0 && gainN) gainN++;
  gain(c, D.stat, gainN); c.energy = Math.max(0, c.energy - 1);
  c.drills[d.id] = Math.max(c.drills[d.id] || 0, Math.round(pct * 100));
  d.summary = D.name + ": " + Math.round(pct * 100) + " percent. " + (gainN ? cap(D.stat) + " goes up by " + gainN + ", to " + c[D.stat] + "." : "No gain this time. Try again after a rest.") + " Gym sessions left before your fight: " + c.energy + ".";
  return [sndEv("bell", 0, 0.6), sayEv(d.summary, "trainer")];
}
function drillButtons(d) {
  if (d.id === "rope") return [{ action: "slipL", label: "Left (Left arrow)" }, { action: "slipR", label: "Right (Right arrow)" }];
  if (d.id === "mitts") return [{ action: "jab", label: "Jab (J)" }, { action: "cross", label: "Right hand (K)" }, { action: "hook", label: "Hook (U)" }, { action: "upper", label: "Uppercut (O)" }, { action: "body", label: "Body (M)" }, { action: "duck", label: "Duck (Down)" }, { action: "slipL", label: "Slip left (Left)" }, { action: "slipR", label: "Slip right (Right)" }];
  return [{ action: "space", label: d.phase === "intro" ? "Begin (Space)" : d.id === "heavybag" ? "Punch at the top (Space)" : "Hit on the beat (Space)" }];
}


// ---- The tutorial: your trainer teaches you, one step at a time, before your first fight ---------------------
// Each step says what to do (and plays the sound, if there is one), then waits for the right key.
var TUTORIAL = [
  { say: "Welcome to the gym! I'm your trainer, and I'll teach you everything before your first fight. Put on headphones if you can: punches come from the left, the right, or straight ahead. Press Space when you're ready.", want: ["space", "blockOn", "go"] },
  { say: "First, your punches. Press J to throw a jab: quick and straight.", want: ["jab"], ok: "Nice jab!" },
  { say: "Press K for your right hand: harder, and a little slower.", want: ["cross"], ok: "Good right hand!" },
  { say: "U throws a left hook, and I throws a right hook. Hooks only land up close. Press U or I.", want: ["hook", "hook2"], ok: "That's a hook." },
  { say: "O is the uppercut, your hardest punch, from underneath. Press O.", want: ["upper"], ok: "Uppercut!" },
  { say: "M is a body shot. Body shots wear him out. Press M.", want: ["body"], ok: "To the body. Good." },
  { say: "Now defense. Every punch he throws makes a warning sound first. Listen. This sharp snap straight ahead means a jab or a right hand is coming. Slip it: press the Left arrow or the Right arrow.", sound: "cue_straight", pan: 0, want: ["slipL", "slipR"], ok: "Slipped it!", wrong: "For a straight punch, slip with Left or Right arrow." },
  { say: "This swoosh comes from one side. It's a hook. This one comes from your left. Duck under it: press the Down arrow.", sound: "cue_hook", pan: -0.9, want: ["duck"], ok: "Ducked it!", wrong: "For a hook, duck with the Down arrow." },
  { say: "Another hook, from your right this time. Duck.", sound: "cue_hook", pan: 0.9, want: ["duck"], ok: "Good!", wrong: "A hook: Down arrow to duck." },
  { say: "This rising whoop is an uppercut. Never duck an uppercut: you'd walk right into it. Lean back: press Shift.", sound: "cue_upper", pan: 0, want: ["lean"], ok: "Leaned away from it!", wrong: "For an uppercut, lean back with Shift.",
    sayD: "This rising whoop is an uppercut. Never duck an uppercut: you'd walk right into it. Lean back: press the Up arrow.", wrongD: "For an uppercut, lean back with the Up arrow." },
  { say: "This low thump is a body shot. Block it: press Space. In a fight you hold Space down to keep your guard up.", sound: "cue_body", pan: 0, want: ["blockOn", "space"], ok: "Blocked!", wrong: "For a body shot, block with Space.",
    sayD: "This low thump is a body shot. Block it: press the Down arrow. When a body shot is coming, Down blocks it instead of ducking.", wrongD: "For a body shot, block with the Down arrow." },
  { say: "Here's the secret of boxing: make him miss, then punch right away. That's a counter, and it hits much harder. Slip this jab, then press J at once.", sound: "cue_straight", pan: 0, want: ["slipL", "slipR"], then: ["jab", "cross", "hook", "hook2", "upper", "body"], ok: "Beautiful counter!", wrong: "First slip with Left or Right arrow, then punch." },
  { say: "If you get knocked down, the referee counts to ten. Press Space again and again to get back up before ten. Try it: press Space five times.", want: ["space", "blockOn"], times: 5, ok: "You're up!" },
  { say: "During a fight, S tells you the round, the clock, and both boxers' health and stamina. Press S.", want: ["status"], ok: "In a fight you'd hear it all now." },
  { say: "When you're hurt, C clinches: you hold on, and the referee breaks you up. It buys you a breather. Press C.", want: ["clinch"], ok: "Good. Use it when you're in trouble." },
  { say: "On Pro and Champion, distance matters. The Up arrow steps in close, and Page Down steps back. Hooks and uppercuts only land up close. Press the Up arrow.", want: ["forward"], ok: "You're in close.",
    sayD: "On Pro and Champion, distance matters. Page Up steps in close, and Page Down steps back. Hooks and uppercuts only land up close. Press Page Up." },
  { say: "Now let's put it together, slowly. I'll throw six punches at you. Listen for each warning and make me miss.", practice: 6, ok: "" },
  { say: "That's everything! Remember: listen, make him miss, then counter. Watch your stamina. Your trainer will help between rounds, and F1 has all the keys. Let's go win some fights!", done: true }
];
function newTutorial(c, dodgeArrows) { return { c: c, dodgeArrows: !!dodgeArrows, step: 0, t: 0, phase: "say", wait: 0, count: 0, stage: 0, rng: makeRng(Date.now() & 0x7fffffff), over: false, practice: null, good: 0 }; }
function tutorialStart(x) { x.step = 0; return tutStep(x); }
function tutStep(x) {
  var s = TUTORIAL[x.step], ev = [sayEv(tutSay(x, s), "trainer", true)];
  x.count = 0; x.stage = 0; x.phase = "listen"; x.wait = 0.6;
  if (s.done) { x.over = true; x.c.tutorial = true; ev.push(sndEv("bell", 0, 0.8)); return ev; }
  if (s.practice) { x.practice = { left: s.practice, next: 0, att: null }; x.phase = "practice"; }
  return ev;
}
function tutorialTick(x, dt, busy) {
  var ev = [], s = TUTORIAL[x.step];
  if (x.over) return ev;
  x.t += dt;
  if (busy && x.phase !== "practice") return ev;
  if (x.phase === "listen") { x.wait -= dt; if (x.wait <= 0) { x.phase = "wait"; if (s.sound) ev.push(sndEv(s.sound, s.pan || 0, 1)); } return ev; }
  if (x.phase === "next") { x.wait -= dt; if (x.wait <= 0) { x.step++; return tutStep(x); } return ev; }
  if (x.phase === "practice") {
    var p = x.practice;
    if (busy && !p.att) return ev;
    if (!p.att && x.t >= p.next) {
      if (p.left <= 0) { x.phase = "next"; x.wait = 0.3; return [sayEv("You made me miss " + x.good + " of " + s.practice + ". " + (x.good >= 4 ? "Excellent!" : "Keep practicing in the gym's sparring."), "trainer")]; }
      var kind = x.rng.pick(["jab", "cross", "hook", "hook2", "upper", "body"]), side = kind === "hook" ? -1 : kind === "hook2" ? 1 : 0;
      var cue = kind === "jab" || kind === "cross" ? "cue_straight" : kind === "upper" ? "cue_upper" : kind === "body" ? "cue_body" : "cue_hook";
      p.att = { kind: kind, at: x.t + 1.3, done: false }; p.left--;
      return [sndEv(cue, side * 0.9, 1)];
    }
    if (p.att && x.t > p.att.at + 0.2) {
      var a = p.att; p.att = null; p.next = x.t + 1.6;
      if (!a.done) return [sndEv("hit_head", 0, 0.7), sayEv("Too late. That was " + tutWord(a.kind) + ".", "trainer", true)];
    }
  }
  return ev;
}
function tutWord(k) { return k === "jab" || k === "cross" ? "a straight punch: slip it" : k === "upper" ? "an uppercut: lean back" : k === "body" ? "a body shot: block" : "a hook: duck"; }
function tutRight(k, a) { return (k === "jab" || k === "cross") ? (a === "slipL" || a === "slipR" || a === "blockOn") : k === "upper" ? (a === "lean" || a === "blockOn") : k === "body" ? a === "blockOn" : (a === "duck" || a === "blockOn"); }
// ---- Arrows only: fight with just the four arrow keys ----------------------------------------------------
// When a punch is coming: Left and Right slip, Down ducks a hook or blocks a body shot, Up leans back.
// Otherwise: Up jab (Up twice quickly: jab, then uppercut), Right right hand, Left left hook, Down body shot.
// Too far away? You step in by yourself. Knocked down? Any arrow helps you up.
var ARROW_OFFENSE = { up: "jab", right: "cross", left: "hook", down: "body" };
var ARROW_DEFENSE = { up: "lean", right: "slipR", left: "slipL", down: "duck" };
var ARROW_FITS = { up: ["jab", "upper", "lean", "forward"], right: ["cross", "hook2", "slipR"], left: ["hook", "slipL"], down: ["body", "duck", "blockOn", "back"] };
function arrowFits(list, dir) { var ok = ARROW_FITS[dir] || []; for (var i = 0; i < (list || []).length; i++) if (ok.indexOf(list[i]) >= 0) return list[i]; return null; }
function arrowPunch(x, dir) { var p = ARROW_OFFENSE[dir]; if (dir === "up" && x.t - (x.lastUp === undefined ? -9 : x.lastUp) < 0.35) p = "upper"; if (dir === "up") x.lastUp = x.t; return p; }
function fightArrow(f, dir) {
  if (f.over || !ARROW_OFFENSE[dir]) return [];
  if (f.phase !== "round") return fightKey(f, "space");
  var y = f.you;
  if (f.attack || (f.feinting && f.t < f.feinting)) {
    if (dir === "down" && f.attack && f.attack.kind === "body") { y.block = true; y.blockUntil = f.t + 0.7; return [sndEv("guard", 0, 0.4)]; }
    return fightKey(f, ARROW_DEFENSE[dir]);
  }
  var p = arrowPunch(f, dir), ev = [];
  if (f.L.distance && PUNCHES[p].reach < f.distance) ev = ev.concat(fightKey(f, "forward"));
  return ev.concat(fightKey(f, p));
}
function drillArrow(d, dir) {
  if (d.over || !ARROW_OFFENSE[dir]) return [];
  if (d.phase === "intro" || d.id === "speedbag" || d.id === "heavybag") return drillKey(d, "space");
  if (d.id === "rope") return dir === "left" || dir === "right" ? drillKey(d, dir === "left" ? "slipL" : "slipR") : [];
  if (d.id === "mitts" && d.call) { var want = d.call[1]; return drillKey(d, /^(duck|slipL|slipR)$/.test(want) ? ARROW_DEFENSE[dir] : arrowPunch(d, dir)); }
  return [];
}
function tutorialArrow(x, dir) {
  if (x.over || !ARROW_OFFENSE[dir]) return [];
  var s = TUTORIAL[x.step];
  if (x.phase === "practice") { var att = x.practice.att; return tutorialKey(x, dir === "down" && att && att.kind === "body" ? "blockOn" : ARROW_DEFENSE[dir]); }
  if (x.phase !== "wait") return tutorialKey(x, "space");
  var a = x.stage === 1 ? arrowFits(s.then, dir) : arrowFits(s.want, dir);
  return tutorialKey(x, a || (x.step === 0 ? "space" : ARROW_OFFENSE[dir]));
}
// ---- Dodge with the arrow keys only (a setting) ----------------------------------------------------------
// Punches stay on J K U I O M. Left and Right slip, Down ducks (or blocks a body shot that is coming), Up leans back.
// Shift and Space no longer dodge or block during a round; Page Up steps in, Page Down steps back.
function stepKey(f) { return f.dodgeArrows ? "Page Up" : "the Up arrow"; }
function fightDodge(f, dir) {
  if (f.over || !ARROW_DEFENSE[dir]) return [];
  if (f.phase !== "round") return fightKey(f, "space");
  var y = f.you;
  if (dir === "down" && f.attack && f.attack.kind === "body") { y.block = true; y.blockUntil = f.t + 0.7; return [sndEv("guard", 0, 0.4)]; }
  return fightKey(f, ARROW_DEFENSE[dir]);
}
function tutorialDodge(x, dir) {
  if (x.over || !ARROW_DEFENSE[dir]) return [];
  var s = TUTORIAL[x.step], a = ARROW_DEFENSE[dir];
  if (x.phase === "practice") { var att = x.practice.att; if (dir === "down" && att && att.kind === "body") a = "blockOn"; }
  else if (dir === "down" && s.sound === "cue_body") a = "blockOn";
  return tutorialKey(x, a);
}
function tutSay(x, s) { return (x.dodgeArrows && s.sayD) || s.say; }
function tutorialKey(x, a) {
  var s = TUTORIAL[x.step], ev = [];
  if (x.over) return ev;
  if (a === "repeat") { x.phase = "listen"; x.wait = 0.4; return [sayEv(tutSay(x, s), "trainer", true)]; }
  // Dodging with the arrows only: Space and Shift do not defend against a punch.
  if (x.dodgeArrows && a === "space" && (s.sound || x.phase === "practice")) return x.phase === "wait" ? [sndEv("trip", 0, 0.3), sayEv(s.wrongD || s.wrong, "trainer", true)] : ev;
  if (a === "space" && x.step === 0) a = "blockOn";
  if (x.phase === "practice") {
    var p = x.practice; if (!p.att || p.att.done) return ev;
    p.att.done = true;
    if (tutRight(p.att.kind, a)) { x.good++; return [sndEv("whiff", 0, 0.8), sayEv("Good!", "trainer", true)]; }
    return [sndEv("hit_head", 0, 0.7), sayEv("Not that. That was " + tutWord(p.att.kind) + ".", "trainer", true)];
  }
  if (x.phase !== "wait") return ev;
  if (x.stage === 1) {
    if (s.then.indexOf(a) >= 0) { x.phase = "next"; x.wait = 0.4; return [sndEv("hit_heavy", 0, 0.9), sayEv(s.ok, "trainer", true)]; }
    return [sayEv("Now punch: J, K, U, I, O or M.", "trainer", true)];
  }
  if (s.want.indexOf(a) >= 0) {
    x.count++;
    var snd = /^(jab|cross|hook|hook2|upper|body)$/.test(a) ? sndEv("mitt", 0, 1) : a === "blockOn" ? sndEv(s.sound ? "block" : "getup", 0, 0.9) : sndEv(/slip|duck|lean/.test(a) ? "whiff" : "click", 0, 0.8);
    if (s.times && x.count < s.times) return [snd];
    if (s.then) { x.stage = 1; return [snd]; }
    x.phase = "next"; x.wait = 0.4;
    return s.ok ? [snd, sayEv(s.ok, "trainer", true)] : [snd];
  }
  if (/^(jab|cross|hook|hook2|upper|body|slipL|slipR|duck|lean|blockOn|space|status|clinch|forward|back)$/.test(a)) return [sndEv("trip", 0, 0.3), sayEv((x.dodgeArrows && s.wrongD) || s.wrong || "Not quite. Listen again: press R to repeat.", "trainer", true)];
  return ev;
}
function tutorialButtons(x) {
  if (x.dodgeArrows) return [{ action: "jab", label: "Jab (J)" }, { action: "cross", label: "Right hand (K)" }, { action: "hook", label: "Left hook (U)" }, { action: "upper", label: "Uppercut (O)" }, { action: "body", label: "Body shot (M)" },
    { action: "slipL", label: "Slip left (Left)" }, { action: "slipR", label: "Slip right (Right)" }, { action: "duck", label: "Duck (Down)" }, { action: "lean", label: "Lean back (Up)" }, { action: "blockOn", label: "Block a body shot (Down)" }, { action: "space", label: "Go on (Space)" },
    { action: "status", label: "Status (S)" }, { action: "clinch", label: "Clinch (C)" }, { action: "forward", label: "Step in (Page Up)" }, { action: "repeat", label: "Repeat (R)" }];
  return [{ action: "jab", label: "Jab (J)" }, { action: "cross", label: "Right hand (K)" }, { action: "hook", label: "Left hook (U)" }, { action: "upper", label: "Uppercut (O)" }, { action: "body", label: "Body shot (M)" },
    { action: "slipL", label: "Slip left (Left)" }, { action: "slipR", label: "Slip right (Right)" }, { action: "duck", label: "Duck (Down)" }, { action: "lean", label: "Lean back (Shift)" }, { action: "blockOn", label: "Block, or go on (Space)" },
    { action: "status", label: "Status (S)" }, { action: "clinch", label: "Clinch (C)" }, { action: "forward", label: "Step in (Up)" }, { action: "repeat", label: "Repeat (R)" }];
}
var HELP_TEXT = [
  NAME + " " + VERSION + ": a boxing career, from your first amateur bout to a world title, called by AI announcers. For blind and sighted players. Use headphones: you hear your opponent's punches coming from the left, the right, or straight on.",
  "Fighting. Every punch he throws gives a warning sound first, then lands a moment later. A sharp snap straight ahead is a jab or right hand: slip it with the Left or Right arrow, or block. A swoosh from one side is a hook: duck it with the Down arrow. A rising whoop is an uppercut: lean back with Shift. A low thump is a body shot: block it. Make him miss, and your next punch is a counter that hits much harder.",
  "Your punches: J jab, K right hand, U left hook, I right hook, O uppercut, M body shot. Punches thrown quickly together make a combination. Every punch costs stamina; a tired boxer hits softly. Hold Space to block. C clinches when you are hurt. S tells the round, the clock, and both boxers' health and stamina.",
  "Distance (Pro and Champion): up close, at mid range, or out of range. Only the jab and the right hand reach from mid range. Up arrow steps in, Page Down steps back.",
  "Knocked down? Press Space again and again before the referee counts to ten. Three knockdowns in one round is a technical knockout. If both are still standing at the final bell, three judges score every round.",
  "Rookie, Pro and Champion. Rookie has slow warnings and your trainer calls every punch. Pro adds distance and stamina. Champion has fast punches, feints and combinations.",
  "Challenges, key 9 on the home screen: twelve special fights, each with a goal, like a first-round knockout, 12 misses, 20 jabs, or winning while already hurt. The first time you meet a goal you earn money and a stat goes up by 2. They do not count on your record, and you can try them again and again.",
  "Between fights: three gym sessions. The speed bag builds speed, the heavy bag power, the jump rope stamina, the mitts defense, and sparring footwork. Rest when you are out of sessions. Spend your purses in the shop on gear.",
  "The Dojo, key 0 on the home screen, has tabs for Karate, Jiu-Jitsu and Mixed Martial Arts. Each has three lessons with a teacher, two drills, and bouts or matches against other students. In Karate: J punch, F front kick, D side kick, H roundhouse kick, and the arrows block: Up high, Left or Right in the middle, Down low. Score right after you block. In Jiu-Jitsu the arrows move: Up passes, sweeps or moves up a position, Down keeps your base or bridges, Left and Right shrimp and frame against passes. A armbar, G triangle, K kimura, N rear-naked choke, each from its own position; finish it at the top of the rising tone. When he locks one on you, press Up again and again to fight out, or Q to tap. Lessons raise Kicks and Grappling, drills and bouts use training sessions, and wins earn stripes and new belts. Fighting with just the arrow keys works here too: in Karate, when a strike is coming the arrows block, and otherwise Up is a roundhouse kick, Left a front kick, Right a side kick and Down a punch; in Jiu-Jitsu, Right goes for the submission that works from where you are, any arrow finishes it, and Down taps out when you are caught.",
  "Mixed Martial Arts, the third tab of the Dojo, opens when you have passed the first Karate and the first Jiu-Jitsu lesson. Three lessons with a coach teach it, then come cage fights: three rounds of five minutes, five rounds for the world title. The punches are the boxing keys: J, K, U, I, O and M. L is a leg kick, F a kick to the body, H a head kick, T a takedown, C ties him up against the cage, and E breaks away or gets you up from the ground. The arrows defend: Left or Right slips a straight punch or a kick to the body, Down ducks a hook, blocks a body shot, checks a leg kick and sprawls against a takedown, and Up gets you away from an uppercut or a head kick. On the ground, Up moves you to a better position or covers you, J punches from the top, and A, G, K and N are the submissions, finished at the top of the rising tone with Space. If he locks one on you, press Up again and again, or Q to tap. There is a career of its own, from a regional cage show to the world cage title, sparring, and seven cage challenges.",
  "Mixed Martial Arts with just the arrow keys: standing, Up is a jab, Right a right hand, Left a leg kick and Down a takedown; press twice quickly for a head kick, Up, a body kick, Right, or the cage, Left. Against the cage, Up is a knee, Right an uppercut, Down a takedown, and Left breaks away. On the ground, Up moves you up, Left goes for a submission, Right punches from the top, and Down gets you up. When something is coming at you, the arrows defend.",
  "The tutorial on the home screen teaches every sound and key, step by step, with your trainer. It is offered before your first fight.",
  "Fight with just the arrow keys: turn it on in Settings. When a punch is coming, Left and Right slip, Down ducks a hook or blocks a body shot, and Up leans back from an uppercut. Otherwise Up is a jab, Up twice quickly a jab and an uppercut, Right a right hand, Left a left hook, and Down a body shot. If you are too far away, you step in by yourself, and when you are down, any arrow helps you up. It works in the gym and the tutorial too.",
  "Dodge with the arrow keys only: turn it on in Settings. Your punches stay on J, K, U, I, O and M. Left and Right slip, Down ducks a hook, or blocks a body shot when one is coming, and Up leans back from an uppercut. Shift and Space no longer dodge or block. Page Up steps in and Page Down steps back. Space still gets you up and starts the next round.",
  "The announcers' voice, in Settings: the AI voices, a different one for each job; your screen reader's voice, so the calls come through Linda, NVDA, JAWS, Narrator or TalkBack; or the computer's own voice.",
  "Keys anywhere: F1 help, F2 app voice, F3 sounds, F4 crowd, Escape back. Every key also has a button."
].join("\n\n");

return {
  VERSION: VERSION, NAME: NAME, LEVELS: LEVELS, STYLES: STYLES, CIRCUITS: CIRCUITS, GEAR: GEAR, PUNCHES: PUNCHES, DRILLS: DRILLS, HELP_TEXT: HELP_TEXT,
  makeRng: makeRng, newCareer: newCareer, fixCareer: fixCareer, nextOpponent: nextOpponent, careerOver: careerOver, record: record, profile: profile, buy: buy, rest: rest, gearItem: gearItem, newOpponent: newOpponent,
  setDamage: setDamage, CHALLENGES: CHALLENGES, challenge: challenge, challengeOpponent: challengeOpponent, challengeLines: challengeLines, challengesDone: challengesDone,
    fightArrow: fightArrow, drillArrow: drillArrow, tutorialArrow: tutorialArrow, fightDodge: fightDodge, tutorialDodge: tutorialDodge,
  newFight: newFight, fightStart: fightStart, fightTick: fightTick, fightKey: fightKey, fightStatus: fightStatus, fightButtons: fightButtons, autoFight: autoFight,
  newDrill: newDrill, drillStart: drillStart, drillTick: drillTick, drillKey: drillKey, drillButtons: drillButtons,
  TUTORIAL: TUTORIAL, newTutorial: newTutorial, tutorialStart: tutorialStart, tutorialTick: tutorialTick, tutorialKey: tutorialKey, tutorialButtons: tutorialButtons
};
})();
if (typeof module !== "undefined") module.exports = KO;
