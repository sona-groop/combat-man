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
var VERSION = "1.10.0";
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
// The crowd answers (1.10.0): fan events follow the crowd's own switch and volume, and there is no crowd at sparring.
function fanEv(f, n, vol) { return f.sparring ? [] : [{ sound: n, pan: 0, vol: vol === undefined ? 1 : vol, fan: true }]; }
// The voice of the one who is hit, for big punches and body shots: him (grunt), or you (hurt).
function painEv(snd, mine, pan) { return /^hit_(heavy|body)$/.test(snd) ? [sndEv(mine ? "hurt" : "grunt", pan, snd === "hit_heavy" ? 0.9 : 0.6)] : []; }
// Punch sounds come in several versions (hit_head, hit_head_2, ...): a different one each time.
var VARIED = { hit_jab: 6, hit_head: 6, hit_heavy: 6, hit_body: 6, block: 3, whiff: 3 };
function hitEv(r, n, pan, vol) { var k = VARIED[n] ? Math.floor(r() * VARIED[n]) : 0; return sndEv(n + (k ? "_" + (k + 1) : ""), pan, vol); }
// Which landing sound: by the punch, and by how hard it really hit (force is the same scale as before 1.3.0).
function landSound(kind, force) { return PUNCHES[kind].body ? "hit_body" : force > 4.8 ? "hit_heavy" : kind === "jab" ? "hit_jab" : "hit_head"; }

// ---- Levels of play: from simple to advanced ------------------------------------------------------------
var LEVELS = {
  Rookie: { warn: 1.05, gap: [1.7, 2.7], feint: 0, combo: 0, distance: false, hints: true, dmgIn: 0.7, name: "Rookie: slow warnings, spoken hints, no footwork" },
  Pro: { warn: 0.72, gap: [1.2, 2.1], feint: 0.08, combo: 0.15, distance: true, hints: false, dmgIn: 1, name: "Pro: distance, body shots and energy" },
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
// belt: what the last fight is for. belts: every fight has a belt of its own (1.9.0).
var CIRCUITS = [
  { id: "amateur", name: "the amateur circuit", rounds: 4, purse: 150, fights: 5, levels: [24, 40], belt: "amateur circuit title" },
  { id: "city", name: "the city championship", rounds: 6, purse: 300, fights: 4, levels: [34, 47], belt: "city title" },
  { id: "regional", name: "the regional circuit", rounds: 6, purse: 600, fights: 5, levels: [38, 56], belt: "regional circuit title" },
  { id: "tournament", name: "the Knockout Cup tournament", rounds: 8, purse: 1200, fights: 3, levels: [50, 60], belt: "Knockout Cup", stages: ["the quarterfinal", "the semifinal", "the final"] },
  { id: "national", name: "the national rankings", rounds: 10, purse: 2500, fights: 6, levels: [54, 70], belt: "national rankings title" },
  { id: "continental", name: "the continental circuit", rounds: 12, purse: 6000, fights: 5, levels: [66, 78], belt: "continental circuit title" },
  { id: "international", name: "the international circuit", rounds: 12, purse: 8000, fights: 5, levels: [72, 83], belt: "international title" },
  { id: "world", name: "the world title", rounds: 12, purse: 12000, fights: 4, levels: [76, 90], belt: "the world championship" },
  { id: "undisputed", name: "the road to undisputed champion", rounds: 12, purse: 18000, fights: 4, levels: [82, 91], belts: ["Golden Crown belt", "Iron Eagle belt", "Diamond Star belt", "undisputed championship of the world"] },
  { id: "second", name: "the heavier weight class", rounds: 12, purse: 24000, fights: 5, levels: [80, 93], belt: "world championship in a second weight class" }
];
var CHAMP_PURSE = 30000;   // for every title defense
var VENUES = ["the Eastside Rec Center", "the Union Hall Arena", "the Old Market Hall", "the Harbor Pavilion", "the Riverside Fairgrounds", "the Grand Coliseum", "the Summit Dome", "the Skyline Arena", "the Crown Garden", "the Desert Palace", "the Royal Stadium"];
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
  var c = { version: 3, name: name || "Kid Sona", stance: stance === "southpaw" ? "southpaw" : "orthodox", power: 40, speed: 40, stamina: 40, defense: 40, chin: 45, footwork: 40,
    money: 200, energy: 3, wins: 0, losses: 0, draws: 0, kos: 0, circuit: 0, fightInCircuit: 0, gear: [], history: [], belts: [], drills: {}, challenges: {}, goals: {}, totals: {}, prizes: {}, status: 0, allWins: 0, quickWins: 0, robe: "", defenses: 0, bonusMet: 0, opponents: [], seed: seed || 4242 };
  fillOpponents(c, rng, used);
  return c;
}
// The boxers of every circuit, harder as you go. Those who are there already stay.
function onCircuit(c, i) { return c.opponents.filter(function (o) { return o.circuit === i; }); }
function fillOpponents(c, rng, used) {
  CIRCUITS.forEach(function (ci, i) {
    for (var k = onCircuit(c, i).length; k < ci.fights; k++) c.opponents.push(Object.assign(newOpponent(rng, ci.levels[0] + (ci.levels[1] - ci.levels[0]) * k / Math.max(1, ci.fights - 1), used), { circuit: i }));
  });
}
// Older careers get the new circuits and boxers. Before 1.7.0 there were four circuits (version 1), and before 1.9.0 five (version 2).
// Each old circuit moves to its new place. Whoever has passed the place of a new circuit already keeps that lead, and gets its belt.
// A world champion goes on with the road to undisputed champion.
function moreFights(c) {
  function move(to, fresh) {   // to: the new place of each old circuit, and of a career that was finished. fresh: the new circuits, first to last.
    var up = function (o) { if (o && typeof o.circuit === "number") o.circuit = to[Math.min(o.circuit, to.length - 1)]; };
    c.opponents.forEach(up); c.history.forEach(up); up(c);
    fresh.forEach(function (n) { if (c.circuit > n.at && c.belts.length >= n.at) c.belts.splice(n.at, 0, n.belt); });
  }
  if (!(c.version >= 2)) move([0, 1, 2, 4, 5], [{ at: 3, belt: CIRCUITS[5].belt }]);
  if ((c.goals || {}).belts5) c.goals.world1 = true;   // that achievement was the world title until 1.9.0
  move([0, 2, 4, 5, 7, 8], [1, 3, 6].map(function (i) { return { at: i, belt: CIRCUITS[i].belt }; }));
  c.challenger = null;
  var used = {}; c.opponents.forEach(function (o) { used[o.name] = 1; });
  fillOpponents(c, makeRng((c.seed || 4242) + 313), used); c.version = 3;
}
function isObj(x) { return !!x && typeof x === "object" && !Array.isArray(x); }
function fixCareer(c) {
  if (!isObj(c) || !Array.isArray(c.opponents) || typeof c.power !== "number") return null;
  ["gear", "history", "belts"].forEach(function (k) { if (!Array.isArray(c[k])) c[k] = []; });
  ["drills", "challenges", "goals", "totals", "prizes"].forEach(function (k) { if (!isObj(c[k])) c[k] = {}; });
  if (typeof c.defenses !== "number") c.defenses = 0;
  if (typeof c.bonusMet !== "number") c.bonusMet = 0;
  if (typeof c.status !== "number") c.status = 0;
  if (!(c.version >= 3)) moreFights(c);
  return c;
}
// After the last circuit: a new challenger for every title defense, a little stronger each time.
function titleChallenger(c) {
  if (!isObj(c.challenger)) {
    var used = {}, n = c.defenses || 0; c.opponents.forEach(function (o) { used[o.name] = 1; });
    c.challenger = Object.assign(newOpponent(makeRng((c.seed || 4242) + 977 * (n + 1)), Math.min(95, 81 + 2 * n), used), { circuit: CIRCUITS.length - 1 });
  }
  return c.challenger;
}
function nextOpponent(c) { if (careerOver(c)) return titleChallenger(c); return onCircuit(c, c.circuit)[c.fightInCircuit] || null; }
function careerOver(c) { return c.circuit >= CIRCUITS.length; }   // every title is won; from here on, title defenses
// The belt your next career fight is for, or "" when it is not a title fight.
function titleAt(c) {
  if (careerOver(c)) return "world championship";
  var ci = CIRCUITS[c.circuit], i = c.fightInCircuit; return ci.belts ? ci.belts[i] || "" : i === ci.fights - 1 ? ci.belt : "";
}
function theBelt(b) { return /^the /.test(b) ? b : "the " + b; }
function fightLabel(c) { var o = nextOpponent(c), b = titleAt(c); return careerOver(c) ? "Defend your title against " + o.name : "Fight " + o.name + (b ? ", for " + theBelt(b) : ""); }
// What comes next in the career, in words, for the home page.
function nextText(c) {
  var o = nextOpponent(c), champ = careerOver(c), ci = CIRCUITS[Math.min(c.circuit, CIRCUITS.length - 1)], b = trainerGoal(c), belt = titleAt(c), stage = ci.stages && ci.stages[c.fightInCircuit];
  return (champ ? "You are the world champion in two weight classes, with " + count(c.defenses || 0, "title defense") + "! Next title defense: " : belt ? "Title fight, for " + theBelt(belt) + ": " : "Next fight: ") + o.name + ", " + o.nick + ", " + aStyle(o) + ". " + ci.rounds + " rounds " +
    (champ ? "for your belt" : "on " + ci.name + ", " + (stage ? stage + ", " : "") + "fight " + (c.fightInCircuit + 1) + " of " + ci.fights) + ". Your trainer's challenge: " + b.about + " It pays $" + bonusPay(c) + " extra.";
}
function count(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
function aStyle(o) { var n = STYLES[o.style].name; return (/^[aeiou]/.test(n) ? "an " : "a ") + n; }
function losses(n) { return n + (n === 1 ? " loss" : " losses"); }
function record(c) { return count(c.wins, "win") + ", " + losses(c.losses) + (c.draws ? ", " + c.draws + " draws" : "") + ", " + c.kos + " by knockout"; }
function profile(c) {
  var s = ["power", "speed", "stamina", "defense", "chin", "footwork"].map(function (k) { return cap(k) + " " + c[k]; }).join(". ");
  return [c.name + ", a " + c.stance + " boxer. Record: " + record(c) + ".", s + ".", "Money: $" + c.money + ". Gym sessions left before your next fight: " + c.energy + ".",
    c.gear.length ? "Your gear: " + c.gear.map(function (g) { return gearItem(g).name; }).join(", ") + "." : "No special gear yet.",
    (c.belts.length ? "Belts: " + c.belts.join(", ") + "." : "No belts yet.") + (c.defenses ? " Title defenses: " + c.defenses + "." : ""),
    "Special fights done: " + challengesDone(c) + " of " + CHALLENGES.length + ". Achievements: " + goalsDone(c) + " of " + GOALS.length + ". Your status: " + statusText(c) + ". Prizes: " + prizesWon(c) + " of " + PRIZES.length + ". Trainer's challenges met: " + (c.bonusMet || 0) + "."];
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
var THROW = { stam: 12, dmg: 27, small: 6, his: 20, wait: 12 };   // picking him up: what it costs, what a slam and a weak drop do, and the seconds before you can lift again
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
    combo: [], comboUntil: 0, lift: null, liftWait: 0, grabWait: 6, stats: { throws: 0, slams: 0, slamDowns: 0, tossed: 0, looseFrom: 0, slips: 0, ducks: 0, leans: 0, blocks: 0, counters: 0, taken: 0, clinches: 0, combos: 0, bestCombo: 0, run: 0, bestRun: 0, last: "", lastCounter: false, thrown: {}, landed: {} }
  };
  if (!f.L.distance) f.distance = 0;
  if (f.sparring) { f.roundLen = 60; }
  f.dodgeArrows = !!opts.dodgeArrows; f.throws = !!opts.throws; f.grabby = 1;   // throws: both boxers may pick each other up
  if (opts.challenge && challenge(opts.challenge)) { f.challenge = challenge(opts.challenge); f.throws = !!f.challenge.throws; if (f.challenge.set) f.challenge.set(f); }
  // A fight of the career itself: your trainer sets a small goal, for extra pay.
  else if (!f.sparring && opp === nextOpponent(c)) { f.bonus = trainerGoal(c); f.bonusPay = bonusPay(c); f.titleFor = titleAt(c); }
  return f;
}
function fightStart(f) {
  var o = f.opp, c = f.career, ev = [{ crowd: f.sparring ? 0 : 0.5 }];
  if (f.sparring) { ev.push(sayEv("Sparring in the gym. One light round with your partner, " + o.name + ". Headgear on. Work on your defense.", "trainer")); f.phase = "prebell"; f.wait = 1; return ev; }
  ev.push({ music: "walkout" });
  ev.push(sayEv("Ladies and gentlemen, welcome to " + f.venue + "! The main event of the evening, " + f.rounds + " rounds of boxing!" + (f.titleFor ? " And this is a title fight, for " + theBelt(f.titleFor) + "!" : ""), "ring"));
  ev.push(sayEv("In the blue corner, with a record of " + count(o.wins, "win") + " and " + losses(o.losses) + ", " + o.name + "... " + o.nick + "!", "ring"));
  ev.push(sayEv("And in the red corner, " + robeText(c) + "with a record of " + count(c.wins, "win") + " and " + losses(c.losses) + ", " + c.name + "!", "ring"));
  ev.push(sayEv("Our opponent tonight is " + aStyle(o) + ", fighting " + o.stance + ". " + STYLES[o.style].talk, "trainer"));
  if (f.challenge) ev.push(sayEv("Your challenge: " + f.challenge.name + ". " + f.challenge.about + " It does not count on your record.", "trainer"));
  if (f.bonus) ev.push(sayEv("My challenge for you tonight: " + f.bonus.about + " That is worth $" + f.bonusPay + " extra.", "trainer"));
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
  if (f.lift) return ev.concat(liftTick(f, dt));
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
  f.nextAttack = f.t + 2.5; f.attack = null; f.lift = null; f.grabWait = f.t + 6;
  ev.push(sayEv(f.sparring ? "Go ahead, touch gloves and work." : "Round " + f.round + "!", f.sparring ? "trainer" : "ring"), sayEv("Box!", "ref", true));
  if (f.L.distance) { f.distance = 1; ev.push(sndEv("steps", 0, 0.5)); }
  ev = ev.concat(fanEv(f, "cheer", 0.6));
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
  // He tries to pick you up: brawlers and swarmers like it most.
  if (f.throws && f.distance === 0 && f.t >= f.grabWait && b.stam > 25 && r() < { brawler: 0.3, swarmer: 0.24, counter: 0.18, outboxer: 0.12 }[f.opp.style] * f.grabby) return ev.concat(telegraph(f, "grab", false));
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
  if (kind === "grab") {
    f.attack = { kind: "grab", side: 0, at: f.t + Math.max(0.7, f.L.warn * 1.35), warnedAt: f.t }; f.grabWait = f.t + 12 / f.grabby;
    return [sndEv("cue_grab", 0, 1)].concat(f.L.hints ? [sayEv("Grab! Duck.", "help", true)] : []);
  }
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
  if (f.attack.kind === "grab") return grabLands(f);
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
    y.counterUntil = f.t + 0.7; f.stats[y.def === "duck" ? "ducks" : "slips"]++; if (y.def === "lean") f.stats.leans++;
    ev.push(hitEv(r, "whiff", a.side * 0.7, 0.8));
    if (r() < 0.35) ev.push(sayEv(r.pick(["Makes him miss!", "Slipped it beautifully.", "Nothing there!", "Great defense."]), "pbp"));
    if (!f.L.hints && r() < 0.15) ev.push(sayEv("Counter now!", "trainer"));
  } else {
    var dmg = DMG * P.dmg * (0.55 + b.s.power / 110) * STYLES[f.opp.style].power * mult * f.L.dmgIn * (b.stam < 20 ? 0.6 : 1) * (1.25 - y.s.chin / 250) * (f.sparring ? 0.5 : 1);
    if (blocked) { f.stats.blocks++; y.stam = clamp(y.stam - 2, 0, 100); ev.push(hitEv(r, "block", a.side * 0.6, 0.9)); }
    else { f.stats.taken++; f.stats.run = 0; var snd = landSound(a.kind, dmg * 0.5 / DMG); ev.push(hitEv(r, snd, a.side * 0.6, 1), { crowd: 0.75 }); ev = ev.concat(painEv(snd, true, 0), snd === "hit_heavy" && y.hp - dmg > 0 ? fanEv(f, "ooh", 0.5) : []); }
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
// ---- Picking each other up, and throwing (1.7.0) ----
// A lift is a rising tone. Yours: press at the very top to slam him. His: get loose before the top.
function grabLands(f) {
  var y = f.you, b = f.them, r = f.rng; f.attack = null; b.stam = clamp(b.stam - 6, 0, 100); b.busyUntil = f.t + 0.5; f.nextAttack = f.t + 1;
  var away = f.distance > 0;
  if (away || y.def === "duck" || (y.def && r() < 0.5)) {
    y.counterUntil = f.t + 1; f.stats.looseFrom++; if (y.def === "duck") f.stats.ducks++; else if (y.def) f.stats.slips++;
    return [sndEv(away ? "whiff" : "mat", 0, 0.8), sayEv(away ? "He grabs at nothing. You are too far away." : y.def === "duck" ? r.pick(["You drop your weight. He can't lift you!", "Too heavy! He lets go."]) : "He grabs, and you slip away.", "pbp", true)];
  }
  if (r() < 0.1 + clamp((y.s.power - b.s.power) / 300, 0, 0.2)) return [sndEv("cloth", 0, 0.6), sayEv("He grabs you, but he can't lift you.", "pbp", true)];
  y.block = false; f.combo = [];
  f.lift = { by: "them", t: 0, len: 3, band: -1, got: 0, last: -9, need: Math.round((6 + b.s.power / 14 + (100 - y.stam) / 25) * { Rookie: 0.65, Pro: 1, Champion: 1.25 }[f.level]) };
  return [sndEv("clinch", 0, 1), sayEv("He picks you up! Get loose: Space, again and again!", "pbp", true), { crowd: 1 }];
}
function liftTick(f, dt) {
  var L = f.lift, ev = [], band; L.t += dt; band = Math.floor(Math.min(1, L.t / L.len) * 8);
  if (band !== L.band) { L.band = band; ev.push({ tone: band / 8 }); }
  if (L.by === "them" && L.t >= L.len) return ev.concat(slamDown(f, false));
  if (L.by === "you" && L.t > L.len + 0.5) { f.lift = null; f.nextAttack = f.t + 1.2; ev.push(sndEv("whiff", 0, 0.5), sayEv("Too late. He slips out of your arms.", "pbp", true)); }
  return ev;
}
function liftKey(f, a) {
  var L = f.lift, y = f.you;
  if (L.by === "you") return /^(throw|space|go|blockOn|blockToggle)$/.test(a) ? slamDown(f, true) : [];
  if (a === "blockOff" || f.t - L.last < 0.1) return [];
  L.last = f.t; L.got += clamp(1 + (y.s.power - f.them.s.power) / 150, 0.7, 1.4);
  if (L.got < L.need) return [sndEv("cloth", 0, 0.5)];
  f.lift = null; f.nextAttack = f.t + 1.4; f.stats.looseFrom++; y.counterUntil = f.t + 1;
  return [sndEv("steps", 0, 0.8), { crowd: 0.9 }, sayEv("You wriggle loose, and land on your feet!", "pbp", true)];
}
// Down he goes, or down you go.
function slamDown(f, mine) {
  var y = f.you, b = f.them, from = mine ? y : b, to = mine ? b : y, r = f.rng, L = f.lift, q = 1 - Math.abs(1 - L.t / L.len) * 3, top = !mine || q > 0.75;
  var dmg = DMG * (mine ? (top ? THROW.dmg : THROW.small) : THROW.his * f.L.dmgIn) * (0.55 + from.s.power / 110) * (1.25 - to.s.chin / 250) * (f.sparring ? 0.4 : 1);
  f.lift = null; hurt(f, to, dmg, dmg * 1.2); from.thrown++; from.landed++; from.roundLanded += top ? 2 : 0.5; from.dmg += dmg; from.roundDmg += dmg;
  if (mine) { f.stats.throws++; if (top) f.stats.slams++; f.stats.last = "throw"; f.stats.lastCounter = false; f.stats.run++; f.stats.bestRun = Math.max(f.stats.bestRun, f.stats.run); } else { f.stats.tossed++; f.stats.taken++; f.stats.run = 0; }
  if (f.L.distance) f.distance = 1;
  b.busyUntil = f.t + (mine ? 1.4 : 0.6); f.nextAttack = f.t + 2; if (!mine) y.busyUntil = f.t + 0.5;
  var ev = [hitEv(r, top ? "takedown" : "mat", 0, 1), { crowd: top ? 1 : 0.8 }]; if (top) ev.push(sndEv("thud", 0, 0.9), sndEv(mine ? "grunt" : "hurt", 0, 0.8));
  if (mine && top && to.hp > 0) ev = ev.concat(fanEv(f, "cheer", 0.7));
  ev.push(sayEv(!mine ? "He throws you to the canvas!" : top ? r.pick(["What a throw! He lands flat on his back!", "He slams him to the canvas!", "Up, over, and down! What a slam!"]) : "He drops him. Not much of a throw. Wait for the very top of the tone.", "pbp", true));
  if (to.hp <= 0) { if (mine) f.stats.slamDowns++; return ev.concat(knockdown(f, to)); }
  ev.push(sayEv(mine ? "He gets up again. Box!" : "Up you get. Box!", "ref"));
  return ev;
}
// You reach for him: easier right after he misses, and when he is tired.
function grabHim(f) {
  var y = f.you, b = f.them, r = f.rng;
  if (!f.throws) return [sayEv(f.challenge ? "No picking up in this special fight. Just boxing." : "Throws are turned off in Settings.", "help", true)];
  if (f.t < y.busyUntil) return [];
  if (f.distance > 0 && f.L.distance) return [sayEv("Get close first. Step in with " + stepKey(f) + ".", "help", true)];
  if (f.t < f.liftWait) return [sayEv("Not yet. Catch your breath before you lift again.", "help", true)];
  if (y.stam < THROW.stam) return [sndEv("tired", 0, 0.5), sayEv("Too tired to lift him. " + energyMeter(y), "help", true)];
  var counter = f.t < y.counterUntil, chance = clamp(0.3 + (y.s.power - b.s.power) / 160 + (counter ? 0.3 : 0) + (100 - b.stam) / 400 - (f.level === "Champion" ? 0.08 : 0), 0.08, 0.85);
  y.block = false; y.stam -= THROW.stam; y.busyUntil = f.t + 0.8; f.liftWait = f.t + THROW.wait; f.combo = [];
  if (r() < chance) {
    y.counterUntil = 0; f.attack = null; f.lift = { by: "you", t: 0, len: 1.4 + r() * 0.7, band: -1 };
    return [sndEv("clinch", 0, 0.9), sndEv("strain", 0, 0.8), { crowd: 0.9 }, sayEv("You pick him up! Slam him at the top of the tone!", "pbp", true)];
  }
  return [sndEv("cloth", 0, 0.6), sayEv(r.pick(["He pushes your arms away.", "You can't lift him.", "He keeps his feet on the ground."]), "pbp")];
}
// ---- Your punches and your defense ----
function fightKey(f, a) {
  var ev = [], y = f.you, b = f.them, r = f.rng;
  if (f.over) return ev;
  if (a === "status") return [sayEv(fightStatus(f), "help", true)];
  if (f.phase === "down") return getUpKey(f, a);
  if (f.phase !== "round") { if (a === "space" || a === "go") f.wait = 0; return ev; }
  if (f.lift) return liftKey(f, a);
  if (a === "throw") return grabHim(f);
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
    f.stats.clinches++; f.attack = null; f.nextAttack = f.t + 2.5; y.hp = clamp(y.hp + 3, 0, 100); y.stam = clamp(y.stam + 6, 0, 100);
    if (f.L.distance) f.distance = 1;
    return [sndEv("clinch", 0, 0.7), sayEv("They're tied up.", "pbp"), sayEv("Break!", "ref", true)];
  }
  var P = PUNCHES[a]; if (!P) return ev;
  if (f.t < y.busyUntil) return ev;
  if (y.stam < P.stam) return [sndEv("tired", 0, 0.5), sayEv("Too tired to punch. Block and breathe. " + energyMeter(y), "help", true)];
  y.block = false; y.thrown++; f.stats.thrown[a] = (f.stats.thrown[a] || 0) + 1; y.stam -= P.stam * (1.2 - y.s.stamina / 250);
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
  f.stats.last = a; f.stats.lastCounter = counter; f.stats.run++; f.stats.bestRun = Math.max(f.stats.bestRun, f.stats.run);
  if (f.combo.length >= 3) { f.stats.bestCombo = Math.max(f.stats.bestCombo, f.combo.length); if (!f.combo.counted) { f.combo.counted = true; f.stats.combos++; } }
  var snd = landSound(a, dmg * 0.5 / DMG); ev.push(hitEv(r, snd, pan, 1), { crowd: 0.8 });
  ev = ev.concat(painEv(snd, false, pan * 0.5)); if (snd === "hit_heavy" && b.hp > 0) ev = ev.concat(fanEv(f, "ooh", 0.5));
  if (counter && r() < 0.6) ev.push(sayEv(r.pick(["What a counter!", "Beautiful counter " + P.name + "!", "Makes him pay!"]), "pbp"));
  else if (f.combo.length >= 3 && r() < 0.5) ev.push(sayEv("A " + f.combo.length + "-punch combination!", "pbp"));
  else if (dmg * 0.5 / DMG > 5.5 && r() < 0.6) ev.push(sayEv(r.pick(["Big " + P.name + "!", "Oh, he felt that " + P.name + "!", "A thudding " + P.name + "!"]), "pbp"));
  if (b.hp <= 0) return ev.concat(knockdown(f, b));
  if (b.hp < 30 && !f.themHurt) { f.themHurt = true; ev.push(sayEv("He's hurt! He's in trouble!", "pbp", true), { crowd: 1 }); ev = ev.concat(fanEv(f, "cheer", 0.6)); }
  return ev;
}
// ---- Knockdowns ----
function knockdown(f, who) {
  var ev = [sndEv("thud", 0, 1), { crowd: 1 }];
  who.kd++; who.kdTotal++; if (!f.firstDown) f.firstDown = who.mine ? "you" : "them"; f.attack = null; f.you.block = false; f.you.def = null;
  f.lift = null; f.attack = null; f.phase = "down"; f.down = who; f.count = 0; f.countNext = f.t + 1.6; f.getUp = 0;
  f.need = Math.round(clamp(6 + who.kdTotal * 4 + who.kd * 3 - who.s.chin / 15, 4, 26));
  ev.push(sayEv(who.mine ? "Down goes " + who.s.name.split(" ")[0] + "! You're down!" : "Down goes " + who.s.name.split(" ")[0] + "!", "pbp", true));
  if (who.mine) ev.push(sayEv("Get up! Press Space again and again to get up before ten!", "help", true));
  if (who.kd >= 3 && !f.sparring) { f.down = null; return ev.concat(stopFight(f, who === f.you ? "them" : "you", "TKO", "three knockdowns in the round")); }
  ev = ev.concat(who.mine ? fanEv(f, "ooh", 1) : fanEv(f, "cheer_big", 0.8));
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
  return [sayEv((who.mine ? "You beat the count!" : who.s.name.split(" ")[0] + " beats the count!") + " He's up at " + f.count + "!", "pbp", true), sayEv("Box!", "ref", true), { crowd: 0.9 }].concat(fanEv(f, "cheer", 0.6));
}
function stopFight(f, winner, how, why) {
  var ev = [sndEv("bell_end", 0, 1), { crowd: 1 }].concat(fanEv(f, "cheer_big", 1));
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
  f.attack = null; f.lift = null; y.block = false; y.def = null;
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
  if (f.stats.tossed) tips.push("He is throwing you around. When you hear that growl, duck, so he can't lift you.");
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
    ev = ev.concat(fanEv(f, "cheer_big", 0.9)); ev.push({ crowd: 1 }, { music: f.result === "you" ? "victory" : "defeat" });
  } else { f.result = "draw"; f.how = "draw"; ev.push(sayEv("The scorecards read " + read + ". This fight is a draw!", "ring", true)); }
  return ev.concat(finish(f));
}
// The fight is over: the record, the purse, the next step.
function finish(f) {
  var c = f.career, ev = [], o = f.opp;
  f.over = true;
  var acc = f.you.thrown ? Math.round(100 * f.you.landed / f.you.thrown) : 0;
  f.summary = "You landed " + f.you.landed + " of " + f.you.thrown + " punches, " + acc + " percent. He landed " + f.them.landed + " of " + f.them.thrown + ". Knockdowns: you scored " + f.them.kdTotal + ", and went down " + f.you.kdTotal + "." + (f.stats.throws || f.stats.tossed ? " Throws: you threw him " + times(f.stats.throws) + ", and he threw you " + times(f.stats.tossed) + "." : "");
  if (f.sparring) { gain(c, "defense", 1); gain(c, "footwork", 1); f.summary += " Good sparring: defense and footwork up by 1."; ev.push(sayEv("Good work today. " + f.summary, "trainer")); return ev; }
  if (f.challenge) return ev.concat(challengeFinish(f));
  if (f.quick) return ev.concat(withRewards(f, { quick: true }));
  var ci = CIRCUITS[c.circuit] || CIRCUITS[CIRCUITS.length - 1];
  var champ = careerOver(c), belt = champ ? "" : titleAt(c);
  var purse = Math.round((champ ? CHAMP_PURSE : ci.purse) * (f.result === "you" ? 1 : f.result === "draw" ? 0.6 : 0) * (f.how === "KO" || f.how === "TKO" ? 1.25 : 1));
  c.money += purse; c.energy = 3;
  if (f.result === "you") { c.wins++; if (f.how === "KO" || f.how === "TKO") c.kos++; if (champ) { c.defenses = (c.defenses || 0) + 1; c.challenger = null; } else c.fightInCircuit++; } else if (f.result === "them") c.losses++; else c.draws++;
  c.history.push({ opp: o.name, result: f.result, how: f.how, round: f.round, circuit: Math.min(c.circuit, CIRCUITS.length - 1) });
  addTotals(c, f);
  var lines = [(purse ? "Your purse: $" + purse + ". " : "The winner takes the purse. ") + f.summary];
  if (f.bonus) {
    if (f.bonus.goal(f)) { c.money += f.bonusPay; c.bonusMet = (c.bonusMet || 0) + 1; f.bonusMet = true; lines.push("You met your trainer's challenge: " + f.bonus.about + " $" + f.bonusPay + " extra!"); }
    else lines.push("Your trainer's challenge was not met this time: " + f.bonus.about);
  }
  if (champ) lines.push(f.result === "you" ? "You keep your world title! That is " + count(c.defenses, "title defense") + "." : f.result === "draw" ? "A draw, so you keep your title. He wants another try." : "He beat you tonight, but your contract gives you a rematch before the belt changes hands. Train hard!");
  else if (f.result === "you" && belt) {
    f.belt = belt; c.belts.push(belt);
    var done = c.fightInCircuit >= ci.fights; if (done) { c.circuit++; c.fightInCircuit = 0; }
    var up = done && CIRCUITS[c.circuit];
    lines.push((ci.id === "world" ? "You are the champion of the world!" : ci.id === "second" ? "You are a world champion in two weight classes! What a career! Now defend your title: new challengers are waiting." : "You win " + theBelt(belt) + "!") +
      (up ? " Next stop: " + up.name + ", with " + up.rounds + "-round fights." : done ? "" : " " + count(ci.fights - c.fightInCircuit, "belt") + " to go."));
    ev.push({ music: "victory" });
  } else if (f.result === "them") lines.push("You'll get a rematch. Train hard, and come back stronger.");
  f.summary = lines.join(" ");
  return ev.concat(withRewards(f, { career: true, cost: (champ ? CHAMP_PURSE : ci.purse) / 4, title: f.belt || (champ && f.result === "you") }));
}
// The last words of a fight: the prize for a win, the achievements, and their sound. f.rewards is said again on the page after the fight.
function withRewards(f, o) {
  o.stopped = f.how === "KO" || f.how === "TKO"; o.lost = f.result === "them" && !f.challengeMet;   // a challenge can be met without winning
  var w = rewards(f.career, f.rng, f.result === "you", o); f.rewards = w.text;
  if (w.text) f.summary += " " + w.text;
  return w.ev.concat([sayEv(f.summary, "color")]);
}
function times(n) { return n === 1 ? "once" : n === 2 ? "twice" : n + " times"; }
function gain(c, stat, n) { c[stat] = clamp((c[stat] || 20) + n, 1, 99); }
// 1.8.0: the energy meter, said whenever you are too tired. (The number is b.stam; the stat called stamina decides how fast it comes back.)
function energyMeter(b) { return "Energy meter: " + Math.max(0, Math.floor(b.stam)) + " of 100."; }
function fightStatus(f) {
  var y = f.you, b = f.them, left = Math.max(0, Math.round(f.roundLen - f.clock));
  return (f.lift ? (f.lift.by === "you" ? "You have him in the air! " : "He has you in the air! ") : "") + "Round " + f.round + " of " + f.rounds + ", " + left + " seconds left. Your health " + Math.round(y.hp) + ", energy " + Math.round(y.stam) + ". His health " + Math.round(b.hp) + ", energy " + Math.round(b.stam) + ". You are " + distWords(f) + "." + (f.challenge ? " Challenge: " + f.challenge.left(f) : f.bonus ? " Your trainer's challenge: " + f.bonus.left(f) : "");
}
// The on-screen buttons for a fight. The number and order stay the same.
function fightButtons(f) {
  var down = f.phase === "down", held = f.lift && f.lift.by === "them";
  return [
    { action: down || held ? "space" : "jab", label: down ? "Get up! (Space, again and again)" : held ? "Get loose! (Space, again and again)" : "Jab (J)" }, { action: "cross", label: "Right hand (K)" }, { action: "hook", label: "Left hook (U)" },
    { action: "hook2", label: "Right hook (I)" }, { action: "upper", label: "Uppercut (O)" }, { action: "body", label: "Body shot (M)" },
    { action: "slipL", label: "Slip left (Left)" }, { action: "slipR", label: "Slip right (Right)" }, { action: "duck", label: "Duck (Down)" }, { action: "lean", label: f.dodgeArrows ? "Lean back (Up)" : "Lean back (Shift)" },
    { action: "blockToggle", label: f.dodgeArrows ? (f.you.block ? "Stop blocking" : "Block (Down, when a body shot comes)") : f.you.block ? "Stop blocking (Space)" : "Block (hold Space)" }, { action: "forward", label: f.dodgeArrows ? "Step in (Page Up)" : "Step in (Up)" }, { action: "back", label: "Step back (Page Down)" },
    { action: "clinch", label: "Clinch (C)" }, { action: "throw", label: f.lift && f.lift.by === "you" ? "Slam him! (P)" : "Pick him up and throw (P)" }, { action: "status", label: "Status (S)" }
  ];
}
// A whole fight played by two computer boxers, for tests: "you" press keys by a simple plan.
function autoFight(c, opp, level, seed, skill, opts) {
  var f = newFight(c, opp, Object.assign({ level: level, seed: seed, roundLen: 60 }, opts || {})), r = makeRng(seed + 7), n = 0;
  f.quick = !!opp.quick;
  fightStart(f);
  while (!f.over && n++ < 200000) {
    fightTick(f, 0.05, false);
    if (f.phase === "between" || f.phase === "prebell") f.wait = 0;
    if (f.phase === "down" && f.down && f.down.mine && r() < 0.5) fightKey(f, "space");
    if (f.phase !== "round") continue;
    if (f.lift) { if (f.lift.by === "you" ? f.lift.t / f.lift.len >= 0.94 && r() < 0.3 + skill : r() < 0.1 + 0.15 * skill) fightKey(f, "space"); continue; }
    if (f.throws && !f.attack && f.distance === 0 && f.t > f.liftWait && f.you.stam > 40 && r() < 0.02) { fightKey(f, "throw"); continue; }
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
var GROUPS = [
  { id: "first", name: "First steps", about: "Easy fights to begin with." },
  { id: "defense", name: "Defense", about: "Make him miss, and block." },
  { id: "punches", name: "Punch school", about: "One kind of punch at a time." },
  { id: "combos", name: "Combinations", about: "Punches in a row, and busy, careful hands." },
  { id: "knockout", name: "Knockout artist", about: "End it early." },
  { id: "odds", name: "Against the odds", about: "Something is wrong from the first bell." },
  { id: "styles", name: "Every style", about: "Beat every kind of boxer, and left-handers too." },
  { id: "purist", name: "Special rules", about: "Win with one hand tied behind your back, so to speak." },
  { id: "distance", name: "Go the distance", about: "Long fights, to the final bell." },
  { id: "throws", name: "Pick him up and throw him", about: "Fights where throwing is what counts. Take the throwing lesson first." },
  { id: "world", name: "World class", about: "The best boxers there are. Train a lot first." }
];
// Short ways to write the goals below. A boxer with a chin of 96 is hard to knock out, so there is time for the goal.
function thrown(f, k) { return f.stats.thrown[k] || 0; }
function only(f, kinds) { return Object.keys(f.stats.thrown).every(function (k) { return kinds.indexOf(k) >= 0; }); }
function misses(f) { return f.stats.slips + f.stats.ducks; }
function hooks(f) { return landed(f, "hook") + landed(f, "hook2"); }
function kinds(f) { return Object.keys(PUNCHES).filter(function (k) { return landed(f, k); }).length; }
function percent(f) { return f.you.thrown ? Math.round(100 * f.you.landed / f.you.thrown) : 0; }
function lostRounds(f) { return f.scores[0].filter(function (r) { return r[1] > r[0]; }).length; }
function winLeft() { return "Win the fight."; }
// A goal that counts to a number: value(f) reaches need, and you are still standing at the end.
function reach(value, need, words) { return { goal: function (f) { return value(f) >= need && standing(f); }, left: function (f) { return words + ": " + value(f) + " of " + need + "."; } }; }
function winWith(ok, words) { return { goal: function (f) { return won(f) && ok(f); }, left: words }; }
function special(id, group, name, about, opp, rounds, money, stat, goal, more) { return Object.assign({ id: id, group: group, name: name, about: about, opp: opp, rounds: rounds, money: money, stat: stat }, goal, more || {}); }
var WIN = { goal: won, left: winLeft };
var KNOCKOUT = { goal: byKO, left: function () { return "Knock him out."; } };
var CHALLENGES = [
  { id: "firstko", group: "first", name: "First knockout", about: "Knock out an easy opponent. Two rounds.", opp: { lvl: 20, style: "brawler" }, rounds: 2, money: 200, stat: "power",
    goal: byKO, left: function (f) { return "Knock him out."; } },
  { id: "makemiss", group: "defense", name: "Make him miss", about: "Make him miss 12 punches: slip, duck and lean. You must still be standing at the end. Two rounds.", opp: { lvl: 32, style: "swarmer", chin: 96 }, rounds: 2, money: 250, stat: "defense",
    goal: function (f) { return f.stats.slips + f.stats.ducks >= 12 && standing(f); }, left: function (f) { return "He has missed " + (f.stats.slips + f.stats.ducks) + " of 12."; } },
  { id: "jabmaster", group: "punches", name: "Jab master", about: "Land at least 20 jabs, and still be standing at the end. Three rounds against an out-boxer with a strong chin.", opp: { lvl: 32, style: "outboxer", chin: 96 }, rounds: 3, money: 300, stat: "speed",
    goal: function (f) { return standing(f) && landed(f, "jab") >= 20; }, left: function (f) { return "Jabs landed: " + landed(f, "jab") + " of 20."; } },
  { id: "counter", group: "punches", name: "Counter king", about: "Land 6 counters: make him miss, then punch right away. Three rounds against a counter-puncher.", opp: { lvl: 36, style: "counter" }, rounds: 3, money: 350, stat: "speed",
    goal: function (f) { return f.stats.counters >= 6; }, left: function (f) { return "Counters: " + f.stats.counters + " of 6."; } },
  { id: "body", group: "punches", name: "Body snatcher", about: "Land at least 12 body shots, and still be standing at the end. Three rounds against a brawler with a strong chin.", opp: { lvl: 36, style: "brawler", chin: 96 }, rounds: 3, money: 350, stat: "power",
    goal: function (f) { return standing(f) && landed(f, "body") >= 12; }, left: function (f) { return "Body shots landed: " + landed(f, "body") + " of 12."; } },
  { id: "untouchable", group: "defense", name: "Untouchable", about: "Win a one-round fight, and get hit cleanly no more than 12 times. Blocked punches do not count.", opp: { lvl: 34, style: "outboxer" }, rounds: 1, money: 400, stat: "defense",
    goal: function (f) { return won(f) && f.stats.taken <= 12; }, left: function (f) { return "Clean hits on you: " + f.stats.taken + ". No more than 12."; } },
  { id: "southpaw", group: "styles", name: "Southpaw puzzle", about: "Beat a left-handed boxer. His hooks come from the other side. Four rounds.", opp: { lvl: 38, style: "counter", stance: "southpaw" }, rounds: 4, money: 450, stat: "footwork",
    goal: won, left: function (f) { return "Win the fight."; } },
  { id: "speed", group: "knockout", name: "First-round knockout", about: "Knock him out before the first bell. One round of three minutes.", opp: { lvl: 28, style: "swarmer" }, rounds: 1, roundLen: 180, money: 500, stat: "power",
    goal: byKO, left: function (f) { return "Knock him out in this round."; } },
  { id: "comeback", group: "odds", name: "Comeback", about: "You start the fight already hurt, with 55 health. Win anyway. Three rounds.", opp: { lvl: 35, style: "brawler" }, rounds: 3, money: 600, stat: "chin",
    set: function (f) { f.you.hp = 55; f.you.stam = 70; }, goal: won, left: function (f) { return "Win the fight."; } },
  { id: "chin", group: "odds", name: "Iron chin", about: "A huge puncher with little else. Win, and do not go down once. Four rounds.", opp: { lvl: 38, style: "brawler", power: 84, speed: 32, defense: 28 }, rounds: 4, money: 700, stat: "chin",
    goal: function (f) { return won(f) && f.you.kdTotal === 0; }, left: function (f) { return f.you.kdTotal ? "You went down. This one is lost, but finish the fight." : "Win, and stay on your feet."; } },
  { id: "storm", group: "distance", name: "Survive the storm", about: "A world-class swarmer. You do not have to win: just be standing at the final bell. Four rounds.", opp: { lvl: 68, style: "swarmer" }, rounds: 4, money: 900, stat: "stamina",
    goal: standing, left: function (f) { return "Be standing at the final bell."; } },
  { id: "legend", group: "world", name: "The legend", about: "The hardest fight in the game: a world champion at his best. Win. Six rounds.", opp: { lvl: 88, style: "counter", chin: 90 }, rounds: 6, money: 2500, stat: "power",
    goal: won, left: function (f) { return "Win the fight."; } },
  // New in 1.7.0. Always add at the end: the place in this list decides who the opponent is.
  special("firstwin", "first", "First win", "Win a two-round fight, any way you can.", { lvl: 20, style: "outboxer" }, 2, 150, "stamina", WIN),
  special("tenjabs", "first", "Ten jabs", "Land 10 jabs in two rounds, and still be standing at the end.", { lvl: 22, style: "counter", chin: 96 }, 2, 150, "speed", reach(function (f) { return landed(f, "jab"); }, 10, "Jabs landed")),
  special("onfeet", "first", "Stay on your feet", "Two rounds, and do not go down once. You do not have to win.", { lvl: 26, style: "swarmer" }, 2, 200, "chin",
    { goal: function (f) { return f.you.kdTotal === 0 && standing(f); }, left: function (f) { return f.you.kdTotal ? "You went down. This one is lost, but finish the fight." : "Stay on your feet."; } }),
  special("leather", "first", "Lots of leather", "Land 25 punches of any kind in two rounds, and still be standing at the end.", { lvl: 24, style: "brawler", chin: 96 }, 2, 200, "power", reach(function (f) { return f.you.landed; }, 25, "Punches landed")),
  special("mixitup", "first", "Mix it up", "Land every one of your six punches at least once: jab, right hand, left hook, right hook, uppercut and body shot. Three rounds.", { lvl: 26, style: "brawler", chin: 96 }, 3, 250, "footwork", reach(kinds, 6, "Kinds of punches landed")),

  special("duckseason", "defense", "Duck season", "Duck under 5 punches, and still be standing at the end. He loves his hooks. Three rounds.", { lvl: 32, style: "brawler", chin: 96 }, 3, 300, "defense", reach(function (f) { return f.stats.ducks; }, 5, "Punches ducked")),
  special("slipslide", "defense", "Slip and slide", "Slip or lean away from 10 punches, and still be standing at the end. Three rounds against an out-boxer.", { lvl: 34, style: "outboxer", chin: 96 }, 3, 300, "footwork", reach(function (f) { return f.stats.slips; }, 10, "Punches slipped")),
  special("wall", "defense", "The wall", "Block 8 punches, and still be standing at the end. Three rounds against a swarmer.", { lvl: 36, style: "swarmer", chin: 96 }, 3, 350, "chin", reach(function (f) { return f.stats.blocks; }, 8, "Punches blocked")),
  special("ghost", "defense", "Ghost", "One round of one minute. Get hit cleanly no more than 5 times, and land at least 3 punches yourself.", { lvl: 34, style: "swarmer", chin: 96 }, 1, 400, "defense",
    { goal: function (f) { return standing(f) && f.stats.taken <= 5 && f.you.landed >= 3; }, left: function (f) { return "Clean hits on you: " + f.stats.taken + ", no more than 5. Punches landed: " + f.you.landed + " of 3."; } }, { roundLen: 60 }),

  special("righthand", "punches", "Right hand man", "Land 10 right hands, and still be standing at the end. Three rounds.", { lvl: 34, style: "swarmer", chin: 96 }, 3, 350, "power", reach(function (f) { return landed(f, "cross"); }, 10, "Right hands landed")),
  special("hookcity", "punches", "Hook city", "Land 10 hooks, left or right, and still be standing at the end. Three rounds.", { lvl: 34, style: "outboxer", chin: 96 }, 3, 350, "power", reach(hooks, 10, "Hooks landed")),
  special("uppercuts", "punches", "Uppercut class", "Land 5 uppercuts, and still be standing at the end. Three rounds.", { lvl: 34, style: "brawler", chin: 96 }, 3, 350, "power", reach(function (f) { return landed(f, "upper"); }, 5, "Uppercuts landed")),

  special("onetwothree", "combos", "One, two, three", "Land 3 combinations of three quick punches, and still be standing at the end. Three rounds.", { lvl: 32, style: "brawler", chin: 96 }, 3, 300, "speed", reach(function (f) { return f.stats.combos; }, 3, "Combinations")),
  special("fiveinrow", "combos", "Five in a row", "Throw five quick punches in one combination, and land the last one. Three rounds.", { lvl: 34, style: "outboxer", chin: 96 }, 3, 350, "stamina", reach(function (f) { return f.stats.bestCombo; }, 5, "Longest combination")),
  special("onewaystreet", "combos", "One-way street", "Land 8 punches in a row without being hit cleanly in between. Three rounds.", { lvl: 34, style: "counter", chin: 96 }, 3, 400, "defense", reach(function (f) { return f.stats.bestRun; }, 8, "Best run")),
  special("busyhands", "combos", "Busy hands", "Throw 90 punches in three rounds of two minutes, and still be standing at the end.", { lvl: 34, style: "swarmer", chin: 96 }, 3, 400, "stamina", reach(function (f) { return f.you.thrown; }, 90, "Punches thrown"), { roundLen: 120 }),
  special("sharpshooter", "combos", "Sharpshooter", "Throw at least 30 punches and land 35 percent of them. Punch right after he misses: counters land more often. Three rounds.", { lvl: 30, style: "swarmer", chin: 96 }, 3, 450, "speed",
    { goal: function (f) { return standing(f) && f.you.thrown >= 30 && percent(f) >= 35; }, left: function (f) { return "Punches thrown: " + f.you.thrown + ", at least 30. Landed: " + percent(f) + " percent of 35."; } }),
  special("everything", "combos", "Everything you have", "Land 3 of each: jabs, right hands, hooks, uppercuts and body shots. Four rounds.", { lvl: 36, style: "brawler", chin: 96 }, 4, 500, "power",
    reach(function (f) { return [landed(f, "jab"), landed(f, "cross"), hooks(f), landed(f, "upper"), landed(f, "body")].filter(function (n) { return n >= 3; }).length; }, 5, "Kinds finished")),

  special("minuteman", "knockout", "One-minute man", "Knock him out in one round of one minute. He is tired and has a weak chin.", { lvl: 20, style: "brawler", chin: 15, defense: 15 }, 1, 400, "power", KNOCKOUT, { roundLen: 60, set: function (f) { f.them.hp = 55; f.them.stam = 50; } }),
  special("bodystop", "knockout", "Body stopper", "Knock him out, and make the last punch a body shot. Four rounds.", { lvl: 28, style: "swarmer", chin: 30 }, 4, 500, "power",
    { goal: function (f) { return byKO(f) && f.stats.last === "body"; }, left: function () { return "Knock him out with a body shot last."; } }),
  special("walkinto", "knockout", "Walk into it", "Knock him out with a counter: make him miss, and finish him right away. Four rounds.", { lvl: 28, style: "brawler", chin: 30 }, 4, 550, "speed",
    { goal: function (f) { return byKO(f) && f.stats.lastCounter; }, left: function () { return "Knock him out with a counter as the last punch."; } }),
  special("threedown", "knockout", "Three times down", "Knock him down three times in one fight. Six rounds.", { lvl: 32, style: "brawler", chin: 60 }, 6, 600, "power", reach(function (f) { return f.them.kdTotal; }, 3, "Knockdowns")),
  special("earlynight", "knockout", "Early night", "Knock out a good boxer before the end of round three.", { lvl: 50, style: "outboxer", chin: 60 }, 3, 700, "power", KNOCKOUT),

  special("shortbreath", "odds", "Short of breath", "You start with only 10 energy, and your stamina stat is cut in half. Pace yourself and win. Three rounds.", { lvl: 32, style: "swarmer" }, 3, 600, "stamina", WIN, { set: function (f) { f.you.stam = 10; f.you.s.stamina = Math.round(f.you.s.stamina / 2); } }),
  special("softhands", "odds", "Sore hands", "Your hands hurt: your power is cut in half. Win on skill. Four rounds.", { lvl: 34, style: "outboxer" }, 4, 650, "speed", WIN, { set: function (f) { f.you.s.power = Math.round(f.you.s.power / 2); } }),
  special("behind", "odds", "Behind on the cards", "The judges gave him the first two rounds. The fight starts at round 3 of 6. Win it.", { lvl: 36, style: "outboxer" }, 6, 700, "stamina", WIN,
    { set: function (f) { f.round = 3; f.scores.forEach(function (card) { card.push([9, 10], [9, 10]); }); } }),
  special("glass", "odds", "Glass chin", "Your chin is as weak as it gets tonight. Do not get caught, and win. Three rounds.", { lvl: 32, style: "brawler" }, 3, 750, "defense", WIN, { set: function (f) { f.you.s.chin = 1; } }),

  special("beatbrawler", "styles", "Bull fighter", "Beat a strong brawler. Four rounds.", { lvl: 48, style: "brawler" }, 4, 500, "defense", WIN),
  special("beatoutboxer", "styles", "Cut off the ring", "Beat a quick out-boxer. Four rounds.", { lvl: 48, style: "outboxer" }, 4, 500, "footwork", WIN),
  special("beatcounter", "styles", "Chess match", "Beat a clever counter-puncher. Four rounds.", { lvl: 48, style: "counter" }, 4, 500, "speed", WIN),
  special("beatswarmer", "styles", "Hold your ground", "Beat a swarmer who never stops. Four rounds.", { lvl: 48, style: "swarmer" }, 4, 500, "stamina", WIN),
  special("southpawbrawler", "styles", "Left-handed thunder", "Beat a left-handed brawler with heavy hooks. Six rounds.", { lvl: 48, style: "brawler", stance: "southpaw", power: 70 }, 6, 800, "chin", WIN),

  special("onlyjabs", "purist", "Only jabs", "Win, and throw nothing but jabs. Three rounds.", { lvl: 26, style: "brawler" }, 3, 500, "speed", winWith(function (f) { return only(f, ["jab"]); }, function (f) { return only(f, ["jab"]) ? "Win with jabs only." : "You threw another punch. This one is lost, but finish the fight."; })),
  special("downstairs", "purist", "Downstairs only", "Win, and throw nothing but body shots. Three rounds.", { lvl: 28, style: "swarmer" }, 3, 550, "power", winWith(function (f) { return only(f, ["body"]); }, function (f) { return only(f, ["body"]) ? "Win with body shots only." : "You threw another punch. This one is lost, but finish the fight."; })),
  special("handsdown", "purist", "Hands down", "Win without blocking one punch. Slip, duck and lean instead. Three rounds.", { lvl: 32, style: "outboxer" }, 3, 600, "footwork", winWith(function (f) { return !f.stats.blocks; }, function (f) { return f.stats.blocks ? "You blocked a punch. This one is lost, but finish the fight." : "Win without blocking."; })),
  special("nojab", "purist", "Leave the jab at home", "Win, and do not throw one jab. Three rounds.", { lvl: 34, style: "outboxer" }, 3, 600, "power", winWith(function (f) { return !thrown(f, "jab"); }, function (f) { return thrown(f, "jab") ? "You threw a jab. This one is lost, but finish the fight." : "Win without a jab."; })),
  special("peace", "purist", "Peaceful boxer", "Do not throw one punch, and be standing at the final bell. Two rounds of two minutes.", { lvl: 30, style: "swarmer" }, 2, 650, "defense",
    { goal: function (f) { return standing(f) && !f.you.thrown; }, left: function (f) { return f.you.thrown ? "You threw a punch. This one is lost, but finish the fight." : "No punches. Be standing at the final bell."; } }, { roundLen: 120 }),
  special("firstdown", "purist", "First man down", "The first boxer to go down loses. Knock him down before he knocks you down. Six rounds.", { lvl: 34, style: "brawler", chin: 40 }, 6, 700, "chin",
    { goal: function (f) { return f.them.kdTotal > 0 && f.firstDown === "them"; }, left: function (f) { return !f.firstDown ? "Nobody has gone down yet." : f.firstDown === "them" ? "You did it: he went down first." : "You went down first. This one is lost, but finish the fight."; } }),

  special("decision", "distance", "On the cards", "Win by the judges' decision, not by knockout. Four rounds.", { lvl: 36, style: "counter", chin: 96 }, 4, 500, "stamina",
    winWith(function (f) { return /decision/.test(f.how); }, function () { return "Win on the judges' cards."; })),
  special("cleansweep", "distance", "Clean sweep", "Win, and do not lose one round on the first judge's card. Four rounds.", { lvl: 34, style: "outboxer" }, 4, 700, "footwork", winWith(function (f) { return !lostRounds(f); }, function (f) { return "Rounds lost: " + lostRounds(f) + ". None allowed."; })),
  special("eight", "distance", "Eight rounds", "Win a fight of eight rounds.", { lvl: 42, style: "swarmer", chin: 85 }, 8, 900, "stamina", WIN),
  special("fresh", "distance", "Fresh legs", "Win a six-round fight, and finish with at least 30 energy.", { lvl: 40, style: "counter" }, 6, 900, "stamina", winWith(function (f) { return f.you.stam >= 30; }, function (f) { return "Win, with 30 stamina at the end. You have " + Math.round(f.you.stam) + "."; })),
  special("marathon", "distance", "The marathon", "Twelve rounds against a man who will not go away. Win.", { lvl: 50, style: "swarmer", chin: 96, stamina: 95 }, 12, 1500, "stamina", WIN),

  special("contender", "world", "The contender", "Beat the number one contender. Six rounds.", { lvl: 64, style: "brawler" }, 6, 1200, "power", WIN),
  special("undefeated", "world", "The undefeated", "He has never lost a fight. Be the first to beat him. Eight rounds.", { lvl: 72, style: "outboxer", losses: 0, wins: 31 }, 8, 1500, "footwork", WIN),
  special("lefty", "world", "The left-handed master", "Beat a world-class left-handed counter-puncher. Eight rounds.", { lvl: 78, style: "counter", stance: "southpaw" }, 8, 1800, "defense", WIN),
  special("giant", "world", "The giant", "The hardest puncher in the world. Win. Six rounds.", { lvl: 80, style: "brawler", power: 97, speed: 60 }, 6, 2000, "chin", WIN),
  special("whirlwind", "world", "The whirlwind", "The fastest hands in the world. Win. Eight rounds.", { lvl: 84, style: "swarmer", speed: 97 }, 8, 2200, "speed", WIN),

  special("firstlift", "throws", "Up and over", "Pick him up and throw him once, and still be standing at the end. Two rounds.", { lvl: 22, style: "swarmer", chin: 96 }, 2, 250, "power", reach(function (f) { return f.stats.throws; }, 1, "Throws"), { throws: true }),
  special("threethrows", "throws", "Three times over", "Throw him 3 times, and still be standing at the end. Three rounds.", { lvl: 30, style: "brawler", chin: 96 }, 3, 450, "power", reach(function (f) { return f.stats.throws; }, 3, "Throws"), { throws: true }),
  special("verytop", "throws", "At the very top", "Slam him twice at the very top of the tone, and still be standing at the end. Three rounds.", { lvl: 32, style: "counter", chin: 96 }, 3, 500, "stamina", reach(function (f) { return f.stats.slams; }, 2, "Perfect slams"), { throws: true }),
  special("letmego", "throws", "Let me go", "He grabs at you all night. Get away from 5 grabs, and still be standing at the end. Three rounds.", { lvl: 32, style: "swarmer", chin: 96 }, 3, 500, "defense", reach(function (f) { return f.stats.looseFrom; }, 5, "Grabs escaped"), { throws: true, set: function (f) { f.grabby = 4; } }),
  special("feetdown", "throws", "Feet on the ground", "Win, and do not let him throw you even once. Three rounds.", { lvl: 34, style: "brawler" }, 3, 650, "footwork", winWith(function (f) { return !f.stats.tossed; }, function (f) { return f.stats.tossed ? "He threw you. This one is lost, but finish the fight." : "Win without being thrown."; }), { throws: true, set: function (f) { f.grabby = 3; } }),
  special("slamdown", "throws", "Slam and count", "Knock him down with a throw. He comes in tired and sore from his last fight. Four rounds.", { lvl: 32, style: "outboxer", chin: 30 }, 4, 650, "power", reach(function (f) { return f.stats.slamDowns; }, 1, "Knockdowns by a throw"), { throws: true, set: function (f) { f.them.hp = 60; } }),
  special("strongman", "throws", "The strongman", "He used to lift horses in a circus. Beat him. Six rounds.", { lvl: 58, style: "brawler", power: 88, speed: 45 }, 6, 1200, "chin", WIN, { throws: true, set: function (f) { f.grabby = 2.5; } })
];
function challenge(id) { for (var i = 0; i < CHALLENGES.length; i++) if (CHALLENGES[i].id === id) return CHALLENGES[i]; return null; }
// The opponent for a challenge: the same name and boxer every time you try it.
function challengeOpponent(id) {
  var ch = challenge(id); if (!ch) return null;
  var rng = makeRng(7000 + CHALLENGES.indexOf(ch) * 131), o = newOpponent(rng, ch.opp.lvl, {});
  ["style", "stance", "power", "speed", "stamina", "defense", "chin", "wins", "losses"].forEach(function (k) { if (ch.opp[k] !== undefined) o[k] = ch.opp[k]; });
  o.circuit = ch.opp.lvl > 75 ? 7 : ch.opp.lvl > 55 ? 4 : ch.opp.lvl > 35 ? 2 : 0;
  return o;
}
// Quick fights, off the record: by strength, or by style and about as good as you.
var QUICK = [
  { id: "easy", name: "An easy opponent", lvl: 30, circuit: 2 }, { id: "tough", name: "A tough opponent", lvl: 55, circuit: 4 }, { id: "world", name: "A world-class opponent", lvl: 80, circuit: 7 },
  { id: "brawler", name: "A brawler, about as good as you", style: "brawler" }, { id: "outboxer", name: "An out-boxer, about as good as you", style: "outboxer" },
  { id: "counter", name: "A counter-puncher, about as good as you", style: "counter" }, { id: "swarmer", name: "A swarmer, about as good as you", style: "swarmer" },
  { id: "southpaw", name: "A left-hander, about as good as you", stance: "southpaw" }, { id: "surprise", name: "Surprise me: anyone at all" }
];
function quickOpponent(c, id, rng) {
  var q = QUICK.filter(function (x) { return x.id === id; })[0] || QUICK[0], lvl = q.lvl || (q.style || q.stance ? clamp((c.power + c.speed + c.stamina + c.defense + c.chin + c.footwork) / 6, 24, 88) : rng.range(24, 88)), o = newOpponent(rng, lvl, {});
  if (q.style) o.style = q.style; if (q.stance) o.stance = q.stance;
  o.circuit = q.circuit || (lvl > 70 ? 7 : lvl > 50 ? 4 : 2); return o;
}
function challengesDone(c) { var n = 0; CHALLENGES.forEach(function (ch) { if ((c.challenges || {})[ch.id]) n++; }); return n; }
function groupOf(id) { return GROUPS.filter(function (g) { return g.id === id; })[0] || null; }
function groupList(id) { return CHALLENGES.filter(function (ch) { return ch.group === id; }); }
// The Challenges page: one line for each group, with how many are done.
function groupLines(c) {
  return GROUPS.map(function (g, i) {
    var list = groupList(g.id), n = list.filter(function (ch) { return (c.challenges || {})[ch.id]; }).length;
    return { id: g.id, label: (i + 1) + ". " + g.name + ": " + (n === list.length ? "all " + n + " done" : n + " of " + list.length + " done") + ". " + g.about };
  });
}
// One group, or every special fight when no group is given: one line each.
function challengeLines(c, group) {
  return (group ? groupList(group) : CHALLENGES).map(function (ch, i) { return { id: ch.id, label: (i + 1) + ". " + ch.name + ((c.challenges || {})[ch.id] ? ", done" : ", reward $" + ch.money + " and " + ch.stat + " up by 2") + ". " + ch.about }; });
}

// ---- Your trainer's challenge: a small goal in every fight of the career, for extra pay (1.7.0) ---------------------
var TRAINER_GOALS = [
  { id: "jabs", about: "Land 10 jabs.", value: function (f) { return landed(f, "jab"); }, need: 10, words: "Jabs landed" },
  { id: "misses", about: "Make him miss 8 punches.", value: misses, need: 8, words: "Misses" },
  { id: "bodies", about: "Land 5 body shots.", value: function (f) { return landed(f, "body"); }, need: 5, words: "Body shots landed" },
  { id: "counters", about: "Land 3 counters.", value: function (f) { return f.stats.counters; }, need: 3, words: "Counters" },
  { id: "rights", about: "Land 5 right hands.", value: function (f) { return landed(f, "cross"); }, need: 5, words: "Right hands landed" },
  { id: "hooks", about: "Land 6 hooks.", value: hooks, need: 6, words: "Hooks landed" },
  { id: "uppers", about: "Land 3 uppercuts.", value: function (f) { return landed(f, "upper"); }, need: 3, words: "Uppercuts landed" },
  { id: "combos", about: "Land 3 combinations of three quick punches.", value: function (f) { return f.stats.combos; }, need: 3, words: "Combinations" },
  { id: "blocks", about: "Block 5 punches.", value: function (f) { return f.stats.blocks; }, need: 5, words: "Punches blocked" },
  { id: "drop", about: "Knock him down.", value: function (f) { return f.them.kdTotal; }, need: 1, words: "Knockdowns" },
  { id: "run", about: "Land 5 punches in a row without being hit cleanly in between.", value: function (f) { return f.stats.bestRun; }, need: 5, words: "Best run" },
  { id: "allsix", about: "Land every one of your six punches at least once.", value: kinds, need: 6, words: "Kinds of punches landed" },
  { id: "upright", about: "Do not go down once.", goal: function (f) { return !f.you.kdTotal; }, left: function (f) { return f.you.kdTotal ? "You went down, so this one is lost." : "Stay on your feet."; } }
].map(function (t) {
  return t.goal ? t : { id: t.id, about: t.about, goal: function (f) { return t.value(f) >= t.need; }, left: function (f) { return t.words + ": " + t.value(f) + " of " + t.need + "."; } };
});
// The same goal until the fight is over, then another one.
function trainerGoal(c) { return TRAINER_GOALS[((c.seed || 0) + (c.history || []).length * 5) % TRAINER_GOALS.length]; }
function bonusPay(c) { return Math.round((careerOver(c) ? CHAMP_PURSE : CIRCUITS[c.circuit].purse) / 4); }

// ---- Achievements: they count by themselves, over everything you do (1.7.0). In the code they are "goals". -----------------------------------------
function addTotals(c, f) {
  if (!isObj(c.totals)) c.totals = {};
  var t = c.totals, s = f.stats, add = function (k, n) { t[k] = (t[k] || 0) + n; };
  add("landed", f.you.landed); add("misses", misses(f)); add("blocks", s.blocks); add("counters", s.counters); add("combos", s.combos); add("downs", f.them.kdTotal); add("hooks", hooks(f));
  ["jab", "cross", "upper", "body"].forEach(function (k) { add(k, landed(f, k)); });
  add("throws", s.throws);
  if (f.result === "you" && !f.you.kdTotal) add("upright", 1);
  if (f.result === "you" && f.you.kdTotal) add("offfloor", 1);
}
function total(k) { return function (c) { return (c.totals || {})[k] || 0; }; }
function past(c, ok) { return (c.history || []).filter(ok).length; }
function isKO(h) { return h.result === "you" && (h.how === "KO" || h.how === "TKO"); }
function bestRow(ok) { return function (c) { var n = 0, best = 0; (c.history || []).forEach(function (h) { n = ok(h) ? n + 1 : 0; best = Math.max(best, n); }); return best; }; }
function wonIt(h) { return h.result === "you"; }
function lowest(c) { return Math.min(c.power, c.speed, c.stamina, c.defense, c.chin, c.footwork); }
function highest(c) { return Math.max(c.power, c.speed, c.stamina, c.defense, c.chin, c.footwork); }
// The things you can win for your prize case. A robe can be worn into the ring, and the announcer tells everyone.
var PRIZES = [
  ["mug", "a coffee mug with your face on it"], ["towel", "a towel signed by your corner"], ["poster", "your first fight poster"], ["bobble", "a bobblehead of you, with a head that is much too big"], ["whistle", "a referee's old whistle"],
  ["stool", "the wobbly stool from your corner"], ["bucket", "a lucky spit bucket, washed, twice"], ["laces", "a pair of golden glove laces"], ["ticket", "a framed ticket from a sold-out night"], ["cap", "a trainer's cap that smells of liniment"],
  ["socks", "lucky socks that nobody may wash"], ["photo", "a photo with the ring announcer"], ["bell", "a little brass bell"], ["card", "your own trading card"], ["bag", "a gym bag with your name on it"], ["duck", "a rubber duck with boxing gloves"],
  ["bluerobe", "a plain blue robe", 1], ["bathrobe", "a fluffy hotel bathrobe", 1]
].map(function (x) { return { id: x[0], name: x[1], rank: "common", robe: !!x[2] }; }).concat([
  ["gloves", "a champion's old gloves, signed"], ["scorecard", "a judge's scorecard from a title fight"], ["statue", "a bronze statue of your best punch"], ["key", "the key to the city"], ["mic", "the ring announcer's microphone"],
  ["canvas", "a piece of canvas from a famous knockout"], ["song", "a walkout song written about you"], ["leopardrobe", "a leopard-spotted robe", 1], ["silverrobe", "a silver robe that rustles like rain", 1], ["dragonrobe", "a red robe with a dragon on the back", 1]
].map(function (x) { return { id: x[0], name: x[1], rank: "rare", robe: !!x[2] }; }), [
  ["goldgloves", "a pair of solid gold gloves"], ["bronco", "a stubborn old racehorse named Uppercut"], ["museum", "your own corner in the boxing museum"], ["street", "a street named after you"], ["goldrobe", "a golden robe with your name in diamonds", 1], ["lionrobe", "the lion robe of the first world champion", 1]
].map(function (x) { return { id: x[0], name: x[1], rank: "legendary", robe: !!x[2] }; }));

var GOALS = [], category = "career";
// One kind of goal, in steps: each step is [how many, name, money].
function goalSteps(id, stat, value, about, steps) { steps.forEach(function (st) { GOALS.push({ cat: category, id: id + st[0], name: st[1], about: about.replace("#", st[0]), need: st[0], value: value, money: st[2], stat: stat }); }); }
goalSteps("wins", "stamina", function (c) { return c.wins; }, "Career wins: #.", [[1, "On the board", 100], [3, "Prospect", 200], [5, "Rising star", 400], [10, "Ten up", 1000], [15, "Veteran", 2000], [20, "Hall of fame", 3000], [30, "All-time great", 6000], [45, "Nobody left to beat", 10000]]);
goalSteps("kos", "power", function (c) { return c.kos; }, "Career knockouts: #.", [[1, "Lights out", 150], [3, "Heavy hands", 300], [6, "Knockout king", 800], [10, "Wrecking ball", 1500], [15, "Most feared", 3000]]);
goalSteps("belts", "defense", function (c) { return c.belts.length; }, "Belts won: #.", [[1, "First belt", 300], [2, "Two belts", 800], [3, "Three belts", 2000], [4, "Four belts", 3000], [5, "A belt for every weekday", 3500], [8, "Out of wall space", 6000], [13, "Every belt there is", 15000]]);
function holds(id) { var ci = CIRCUITS.filter(function (x) { return x.id === id; })[0], b = ci.belts ? ci.belts[ci.belts.length - 1] : ci.belt; return function (c) { return c.belts.indexOf(b) >= 0 ? 1 : 0; }; }
goalSteps("cup", "speed", holds("tournament"), "Win the Knockout Cup tournament.", [[1, "Cup winner", 1200]]);
goalSteps("world", "defense", holds("world"), "Win the world title.", [[1, "Champion of the world", 5000]]);
goalSteps("undisputed", "power", holds("undisputed"), "Win every belt in your weight class.", [[1, "No arguments", 10000]]);
goalSteps("second", "stamina", holds("second"), "Win the world title in a second weight class.", [[1, "Two-division champion", 12000]]);
goalSteps("defenses", "chin", function (c) { return c.defenses || 0; }, "World title defenses: #.", [[1, "Still the champion", 2000], [3, "Long live the king", 4000], [5, "Dynasty", 6000], [10, "Untouched throne", 12000]]);
goalSteps("row", "footwork", bestRow(wonIt), "Career wins in a row: #.", [[3, "Hot streak", 300], [5, "On fire", 700], [10, "Unstoppable", 2500]]);
goalSteps("korow", "power", bestRow(isKO), "Knockouts in a row: #.", [[2, "Back to back", 300], [4, "Do not blink", 1200]]);
goalSteps("roundone", "speed", function (c) { return past(c, function (h) { return isKO(h) && h.round === 1; }); }, "Career knockouts in round one: #.", [[1, "Quick work", 400], [3, "Leave your coat on", 1500]]);
goalSteps("cards", "stamina", function (c) { return past(c, function (h) { return wonIt(h) && /decision/.test(h.how); }); }, "Career wins on the judges' cards: #.", [[1, "The judges like you", 200], [4, "Ring general", 900]]);
category = "punches";
goalSteps("landed", "speed", total("landed"), "Punches landed in career fights: #.", [[100, "Hundred club", 200], [500, "Five hundred", 1000], [1000, "A thousand punches", 2500]]);
goalSteps("jab", "speed", total("jab"), "Jabs landed in career fights: #.", [[50, "Good jab", 200], [200, "Great jab", 1000]]);
goalSteps("cross", "power", total("cross"), "Right hands landed in career fights: #.", [[25, "Straight right", 200], [100, "Right on time", 1000]]);
goalSteps("hooks", "power", total("hooks"), "Hooks landed in career fights: #.", [[25, "Hooked", 200], [100, "Off the hook", 1000]]);
goalSteps("upper", "power", total("upper"), "Uppercuts landed in career fights: #.", [[10, "Going up", 200], [50, "Top floor", 1000]]);
goalSteps("bodyshots", "stamina", total("body"), "Body shots landed in career fights: #.", [[25, "Body work", 200], [100, "Rib collector", 1000]]);
goalSteps("counters", "defense", total("counters"), "Counters landed in career fights: #.", [[10, "Make him pay", 250], [50, "Counter master", 1200]]);
goalSteps("misses", "footwork", total("misses"), "Punches you made miss in career fights: #.", [[50, "Hard to hit", 250], [250, "Smoke", 1500]]);
goalSteps("blocks", "defense", total("blocks"), "Punches blocked in career fights: #.", [[25, "Good guard", 200]]);
goalSteps("downs", "power", total("downs"), "Knockdowns scored in career fights: #.", [[5, "Timber", 300], [20, "Lumberjack", 1500]]);
goalSteps("upright", "chin", total("upright"), "Career wins without going down: #.", [[5, "Solid", 800]]);
goalSteps("offfloor", "chin", total("offfloor"), "Career wins after being knocked down: #.", [[1, "Off the floor", 500]]);
goalSteps("throws", "power", total("throws"), "Men picked up and thrown in career fights: #.", [[1, "Up you go", 200], [10, "Baggage handler", 800], [40, "Human crane", 2500]]);
category = "training";
goalSteps("trainer", "footwork", function (c) { return c.bonusMet || 0; }, "Trainer's challenges met: #.", [[3, "Good listener", 300], [8, "Star pupil", 1200]]);
goalSteps("special", "stamina", challengesDone, "Special fights done: #.", [[10, "Challenge taker", 500], [30, "Halfway there", 2000], [CHALLENGES.length, "Every last one", 10000]]);
goalSteps("allround", "footwork", lowest, "Every one of your stats at #.", [[60, "All-round boxer", 1000]]);
goalSteps("topstat", "stamina", highest, "One of your stats at #.", [[90, "World-class talent", 1500]]);
// Training, prizes: achievements outside the boxing career.
function goodDrills(c) { return Object.keys(c.drills || {}).filter(function (k) { return c.drills[k] >= 90; }).length; }
function lessonsTaken(c) { return (c.tutorial ? 1 : 0) + (c.throwTutorial ? 1 : 0); }
function prizesWon(c) { return PRIZES.filter(function (p) { return (c.prizes || {})[p.id]; }).length; }
category = "training";
goalSteps("lessons", "defense", lessonsTaken, "Lessons finished with your trainer: #.", [[2, "Eager to learn", 200]]);
goalSteps("drills", "speed", goodDrills, "Different drills done at 90 percent or better: #.", [[3, "Sharp", 300], [4, "Perfectionist", 2000]]);
category = "prizes";
goalSteps("allwins", "stamina", function (c) { return c.allWins || 0; }, "Wins of any kind, quick fights and challenges too: #.", [[5, "Winner", 150], [25, "Habit of winning", 700], [100, "Hundred wins", 5000]]);
goalSteps("quickwins", "speed", function (c) { return c.quickWins || 0; }, "Quick fights won: #.", [[3, "Just for fun", 150], [15, "Weekend warrior", 800]]);
goalSteps("prizes", "chin", prizesWon, "Prizes in your prize case: #.", [[1, "First trophy", 100], [10, "Collector", 700], [20, "Museum", 2000], [PRIZES.length, "Everything there is", 8000]]);
category = "last";
goalSteps("everything", "power", function (c) { return goalsDone(c); }, "Every other achievement: #.", [[GOALS.length, "Living legend", 20000]]);

// Medals and points: the more an achievement pays, the better its medal.
var MEDALS = { bronze: 10, silver: 25, gold: 50, platinum: 100 };
function medal(g) { return g.cat === "last" ? "platinum" : g.money >= 2000 ? "gold" : g.money >= 500 ? "silver" : "bronze"; }
var CATEGORIES = [
  { id: "career", name: "Boxing career" }, { id: "punches", name: "Punches and defense" },
  { id: "training", name: "Training" }, { id: "prizes", name: "Wins and prizes" }, { id: "last", name: "The last one" }
];
var RANKS = [[0, "Newcomer"], [40, "Local hero"], [150, "Crowd favorite"], [350, "Contender"], [650, "Star"], [1000, "Superstar"], [1500, "Legend"]];
// Your status: one score. Wins and medals raise it, and every loss lowers it, down to nothing. Its name is what people call you.
function statusName(c) { var p = c.status || 0, r = RANKS[0][1]; RANKS.forEach(function (x) { if (p >= x[0]) r = x[1]; }); return r; }
function statusText(c) { return statusName(c) + ", " + count(c.status || 0, "point"); }
// Changes the score, and tells it. n is how many points up or down.
function moveStatus(c, n) {
  var was = statusName(c), had = c.status || 0; c.status = Math.max(0, had + n); var d = c.status - had, now = statusName(c);
  return (d > 0 ? "Your status goes up by " + d : d < 0 ? "You lose " + count(-d, "status point") : "You have no status left to lose") + (now === was ? "." : d > 0 ? ", and you are a " + now + " now!" : ", and drop from " + was + " to " + now + ".");
}
function achievementText(c) {
  var p = c.status || 0, next = RANKS.filter(function (x) { return x[0] > p; })[0], n = { bronze: 0, silver: 0, gold: 0, platinum: 0 };
  GOALS.forEach(function (g) { if ((c.goals || {})[g.id]) n[medal(g)]++; });
  return "Your status: " + statusName(c) + ", with " + count(p, "point") + "." + (next ? " Next: " + next[1] + ", at " + next[0] + " points." : "") + " " + goalsDone(c) + " of " + GOALS.length + " achievements: " + n.bronze + " bronze, " + n.silver + " silver, " + n.gold + " gold" + (n.platinum ? ", and the platinum one" : "") + ".";
}
function categoryLines(c) {
  return CATEGORIES.map(function (k, i) { var l = GOALS.filter(function (g) { return g.cat === k.id; }), n = l.filter(function (g) { return (c.goals || {})[g.id]; }).length; return { id: k.id, name: k.name, label: (i + 1) + ". " + k.name + ": " + n + " of " + l.length + " done" }; });
}
function goalLine(c, g) { return cap(medal(g)) + ": " + g.name + ". " + g.about + " You have " + Math.min(g.value(c), g.need) + ". Reward $" + g.money + " and " + g.stat + " up by 1."; }
// The three open achievements you are closest to.
function nearestGoals(c) {
  return GOALS.filter(function (g) { return !(c.goals || {})[g.id] && g.cat !== "last"; }).map(function (g, i) { return { g: g, i: i, part: g.value(c) / g.need }; }).sort(function (a, b) { return b.part - a.part || a.g.money - b.g.money || a.i - b.i; }).slice(0, 3).map(function (x) { return goalLine(c, x.g); });
}

// ---- Prizes: something for every win (1.7.0) -------------------------------------------------------------------------------
var PRIZES_ON = true;
function setPrizes(on) { PRIZES_ON = !!on; }   // for tests that count money
function pickPrize(c, rng, o) {
  var x = rng() * 100, rank = o.title ? (x < 50 ? "legendary" : "rare") : o.career ? (x < 10 ? "legendary" : x < 40 ? "rare" : "common") : x < 3 ? "legendary" : x < 20 ? "rare" : "common";
  var order = [rank, "common", "rare", "legendary"];
  for (var i = 0; i < order.length; i++) { var l = PRIZES.filter(function (p) { return p.rank === order[i] && !(c.prizes || {})[p.id]; }); if (l.length) return rng.pick(l); }
  return null;
}
// After a win: a thing for the prize case, money, a training session, or a stat. o: career, title, stopped (a knockout or a tap), quick.
function winPrize(c, rng, o) {
  if (!isObj(c.prizes)) c.prizes = {};
  c.allWins = (c.allWins || 0) + 1; if (o.quick) c.quickWins = (c.quickWins || 0) + 1;
  var thing = o.title || rng() < (o.career ? 0.6 : 0.35) + (o.stopped ? 0.15 : 0) ? pickPrize(c, rng, o) : null;
  if (thing) { c.prizes[thing.id] = 1; return "You win a prize: " + thing.name + "! " + (thing.rank === "legendary" ? "That one is legendary. " : thing.rank === "rare" ? "That is a rare one. " : "") + (thing.robe ? "You can wear it into the ring: choose it in your prize case. " : "") + "Your prize case has " + prizesWon(c) + " of " + PRIZES.length + "."; }
  var r = rng();
  if (r < 0.25) { c.energy = Math.min(5, c.energy + 1); return "You win a prize: a free training session. You have " + c.energy + " now."; }
  if (r < (o.career ? 0.5 : 0.35)) { var k = rng.pick(["power", "speed", "stamina", "defense", "chin", "footwork"]); gain(c, k, 1); return "You win a prize: a session with a famous trainer. Your " + k + " goes up by 1, to " + c[k] + "."; }
  var m = Math.round((o.career ? rng.range(100, 400) * (1 + c.circuit) : rng.range(40, 150)) / 10) * 10; c.money += m;
  return "You win a prize: $" + m + " from " + rng.pick(["a happy sponsor", "the crowd's raffle", "a glove company", "the promoter"]) + ".";
}
// Every win pays money, too. A career win has its purse already; the others pay prize money, half as much again for a knockout or a tap.
function winMoney(c, rng, o) {
  if (o.career) return "";
  var m = Math.round(rng.range(100, 200) * (o.stopped ? 1.5 : 1) / 10) * 10; c.money += m;
  return "You win $" + m + " in prize money, and have $" + c.money + " now. ";
}
// A loss costs money, for the doctor and the bets on you, but never more than you have.
function lossMoney(c, rng, o) {
  var m = Math.min(Math.max(0, c.money), o.cost ? Math.round(o.cost / 10) * 10 : Math.round(rng.range(50, 100) / 10) * 10); c.money -= m;
  return (m ? "The loss costs you $" + m + ". You have $" + c.money + " left." : "You have no money left to lose.") + " ";
}
// What every fight ends with: the money and the prize when you won, and the achievements you reached. The text, and the sound that goes with it.
function rewards(c, rng, won, o) {
  if (!PRIZES_ON) return { text: "", ev: [] };
  o = o || {};
  var pts = o.title ? 40 : o.career ? 20 : 5;
  var prize = won ? winMoney(c, rng, o) + winPrize(c, rng, o) + " " + moveStatus(c, pts) : o.lost ? lossMoney(c, rng, o) + moveStatus(c, o.career ? -20 : -5) : "", news = goalNews(c), text = [prize, news].filter(Boolean).join(" ");
  return { text: text, ev: news || won ? [sndEv(news ? "achievement" : "prize", 0, 0.9)] : [] };
}
// The prize case: what you have, what is still out there, and the robes you can wear.
function prizeLines(c) {
  var own = PRIZES.filter(function (p) { return (c.prizes || {})[p.id]; }), left = function (r) { return PRIZES.filter(function (p) { return p.rank === r && !(c.prizes || {})[p.id]; }).length; };
  return { text: own.length + " of " + PRIZES.length + " prizes." + (own.length < PRIZES.length ? " Still to find: " + left("common") + " common, " + left("rare") + " rare, and " + left("legendary") + " legendary. Every win brings a prize; career wins, knockouts and titles bring the best ones." : " You have them all!"),
    own: own.map(function (p) { return cap(p.name) + ", " + p.rank + "."; }), robes: own.filter(function (p) { return p.robe; }) };
}
function wear(c, id) { var p = PRIZES.filter(function (x) { return x.id === id && x.robe; })[0]; c.robe = p && (c.prizes || {})[id] ? id : ""; return c.robe ? "You will wear " + p.name + " into the ring." : "No robe. Just you and your gloves."; }
function robeText(c) { var p = c.robe && PRIZES.filter(function (x) { return x.id === c.robe; })[0]; return p ? "wearing " + p.name + ", " : ""; }
function goalsDone(c) { return GOALS.filter(function (g) { return (c.goals || {})[g.id]; }).length; }
// Gives the reward for every goal reached since the last time, and tells about it. Empty when there is nothing new.
function goalNews(c) {
  if (!isObj(c.goals)) c.goals = {};
  var got = [], money = 0, again = true;
  while (again) {   // a reward can finish another goal
    again = false;
    GOALS.forEach(function (g) { if (!c.goals[g.id] && g.value(c) >= g.need) { c.goals[g.id] = true; c.money += g.money; money += g.money; gain(c, g.stat, 1); got.push(g); again = true; } });
  }
  if (!got.length) return "";
  return (got.length === 1 ? "Achievement! " : got.length + " achievements! ") + got.map(function (g) { return g.name + ", " + medal(g); }).join("; ") + ". You earn $" + money + ", and " +
    (got.length === 1 ? "your " + got[0].stat + " goes up by 1." : "a stat goes up by 1 for each.") + " " + moveStatus(c, got.reduce(function (n, g) { return n + MEDALS[medal(g)]; }, 0));
}
// One page of achievements: what is still open first, then what is done.
function goalLines(c, cat) {
  var open = [], done = [];
  GOALS.forEach(function (g) {
    if (cat && g.cat !== cat) return;
    if ((c.goals || {})[g.id]) done.push(cap(medal(g)) + ": " + g.name + ", done. " + g.about); else open.push(goalLine(c, g));
  });
  return { open: open, done: done };
}
// The question before a profile is deleted.
function deleteText(c) {
  return "Delete " + c.name + "? This removes your boxer for good: the record of " + record(c) + ", $" + c.money + ", your gear and belts, your challenges, and your achievements and prizes. It cannot be undone. Your settings stay.";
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
  return withRewards(f, {});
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
  { say: "During a fight, S tells you the round, the clock, and both boxers' health and energy. Press S.", want: ["status"], ok: "In a fight you'd hear it all now." },
  { say: "When you're hurt, C clinches: you hold on, and the referee breaks you up. It buys you a breather. Press C.", want: ["clinch"], ok: "Good. Use it when you're in trouble." },
  { say: "On Pro and Champion, distance matters. The Up arrow steps in close, and Page Down steps back. Hooks and uppercuts only land up close. Press the Up arrow.", want: ["forward"], ok: "You're in close.",
    sayD: "On Pro and Champion, distance matters. Page Up steps in close, and Page Down steps back. Hooks and uppercuts only land up close. Press Page Up." },
  { say: "Now let's put it together, slowly. I'll throw six punches at you. Listen for each warning and make me miss.", practice: 6, ok: "" },
  { say: "That's everything! Remember: listen, make him miss, then counter. Watch your energy. Your trainer will help between rounds, and F1 has all the keys. When you want more, there is a second lesson on the home screen, key 0: how to pick a man up, and throw him. Let's go win some fights!", done: true }
];
// The second lesson: picking a man up, and throwing him. sayD: dodging with the arrows; sayA: fighting with just the arrows.
var THROW_TUTORIAL = [
  { say: "Today I teach you something they don't teach in other gyms: how to pick a man up, and throw him. Press Space when you're ready.", want: ["space", "blockOn", "go"],
    sayA: "Today I teach you something they don't teach in other gyms: how to pick a man up, and throw him. Press any arrow when you're ready." },
  { say: "You have to be close to him. Step in with the Up arrow.", want: ["forward"], ok: "Now you can reach him.", wrong: "Step in first, with the Up arrow.",
    sayD: "You have to be close to him. Step in with Page Up.", wrongD: "Step in first, with Page Up.", sayA: "You have to be close to him. In a fight, you step in by yourself. Press the Up arrow.", wrongA: "Press the Up arrow." },
  { say: "Get your arms around him, and lift. Press P.", want: ["throw"], snd: "clinch", ok: "Up he goes!", wrong: "Press P to pick him up.",
    sayA: "Get your arms around him, and lift. Press the Down arrow twice, quickly.", wrongA: "The Down arrow, twice, quickly." },
  { say: "Now he's in the air, and you hear a tone rise. At the very top, press P or Space, and slam him. Too early is only a small bump. Too late, and he slips out.", wind: true, want: ["throw", "space", "blockOn"], snd: "takedown", ok: "What a throw! They heard that outside!",
    sayA: "Now he's in the air, and you hear a tone rise. At the very top, press any arrow, and slam him. Too early is only a small bump. Too late, and he slips out." },
  { say: "He won't let you grab him just like that. The best time is right after he misses. Slip this jab, then press P at once.", sound: "cue_straight", pan: 0, want: ["slipL", "slipR"], then: ["throw"], next: "You slipped it. Now grab him: press P.", snd2: "takedown_2", ok: "He missed, and he flew. Beautiful!", wrong: "First slip, with the Left or Right arrow. Then grab him.",
    sayA: "He won't let you grab him just like that. The best time is right after he misses. Slip this jab, then press the Down arrow twice, quickly.", nextA: "You slipped it. Now grab him: the Down arrow, twice, quickly." },
  { say: "He can do it to you, too. Listen: this low growl that jumps up is a man reaching around you. Duck, and drop your weight, so he can't lift you: press the Down arrow. Blocking doesn't help.", sound: "cue_grab", pan: 0, want: ["duck"], snd: "mat", ok: "Too heavy for him!", wrong: "For a grab, duck with the Down arrow." },
  { say: "And if he does lift you, the tone rises, and at the top he throws you. Get loose before that: press Space again and again. Try it: five times.", want: ["space", "blockOn"], times: 5, snd: "cloth", ok: "You're loose, and back on your feet!",
    sayA: "And if he does lift you, the tone rises, and at the top he throws you. Get loose before that: press any arrow again and again. Try it: five times." },
  { say: "Now six, mixed. Listen for the growl, and make him miss.", practice: 6, kinds: ["grab", "jab", "grab", "hook", "upper"], ok: "" },
  { say: "That's how you throw a man. It costs a lot of strength, so you can't do it again and again: wait for the right moment. It works best on a tired man, and when you have more power than he does. There are seven special fights for it, under Challenges. Now go and throw somebody!", done: true, flag: "throwTutorial" }
];
// which: "throw" for the second lesson. arrows: fighting with just the arrow keys.
function newTutorial(c, dodgeArrows, which, arrows) { return { steps: which === "throw" ? THROW_TUTORIAL : TUTORIAL, which: which || "", arrows: !!arrows, c: c, dodgeArrows: !!dodgeArrows, step: 0, t: 0, phase: "say", wait: 0, count: 0, stage: 0, rng: makeRng(Date.now() & 0x7fffffff), over: false, practice: null, good: 0 }; }
function tutorialStart(x) { x.step = 0; return tutStep(x); }
function tutStep(x) {
  var s = x.steps[x.step], ev = [sayEv(tutSay(x, s), "trainer", true)];
  x.count = 0; x.stage = 0; x.phase = "listen"; x.wait = 0.6;
  if (s.done) { x.over = true; x.c[s.flag || "tutorial"] = true; ev.push(sndEv("bell", 0, 0.8)); return ev; }
  if (s.practice) { x.practice = { left: s.practice, next: 0, att: null }; x.phase = "practice"; }
  return ev;
}
function tutorialTick(x, dt, busy) {
  var ev = [], s = x.steps[x.step];
  if (x.over) return ev;
  x.t += dt;
  if (x.phase === "wind") {
    var w = x.wind, band; w.t += dt; band = Math.floor(Math.min(1, w.t / w.len) * 8); if (band !== w.band) { w.band = band; ev.push({ tone: band / 8 }); }
    if (w.t > w.len + 0.5) { x.phase = "listen"; x.wait = 2; ev.push(sndEv("whiff", 0, 0.5), sayEv("Too late: he slipped out. Again. Press at the very top of the tone.", "trainer", true)); }
    return ev;
  }
  if (busy && x.phase !== "practice") return ev;
  if (x.phase === "listen") { x.wait -= dt; if (x.wait <= 0) { x.phase = s.wind ? "wind" : "wait"; if (s.wind) x.wind = { t: 0, len: 1.8, band: -1 }; if (s.sound) ev.push(sndEv(s.sound, s.pan || 0, 1)); } return ev; }
  if (x.phase === "next") { x.wait -= dt; if (x.wait <= 0) { x.step++; return tutStep(x); } return ev; }
  if (x.phase === "practice") {
    var p = x.practice;
    if (busy && !p.att) return ev;
    if (!p.att && x.t >= p.next) {
      if (p.left <= 0) { x.phase = "next"; x.wait = 0.3; return [sayEv("You made me miss " + x.good + " of " + s.practice + ". " + (x.good >= 4 ? "Excellent!" : "Keep practicing in the gym's sparring."), "trainer")]; }
      var kind = x.rng.pick(s.kinds || ["jab", "cross", "hook", "hook2", "upper", "body"]), side = kind === "hook" ? -1 : kind === "hook2" ? 1 : 0;
      var cue = kind === "grab" ? "cue_grab" : kind === "jab" || kind === "cross" ? "cue_straight" : kind === "upper" ? "cue_upper" : kind === "body" ? "cue_body" : "cue_hook";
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
function tutWord(k) { return k === "grab" ? "a grab: duck, so he can't lift you" : k === "jab" || k === "cross" ? "a straight punch: slip it" : k === "upper" ? "an uppercut: lean back" : k === "body" ? "a body shot: block" : "a hook: duck"; }
function tutRight(k, a) { return k === "grab" ? a === "duck" : (k === "jab" || k === "cross") ? (a === "slipL" || a === "slipR" || a === "blockOn") : k === "upper" ? (a === "lean" || a === "blockOn") : k === "body" ? a === "blockOn" : (a === "duck" || a === "blockOn"); }
// ---- Arrows only: fight with just the four arrow keys ----------------------------------------------------
// When a punch is coming: Left and Right slip, Down ducks a hook or blocks a body shot, Up leans back.
// Otherwise: Up jab (Up twice quickly: jab, then uppercut), Right right hand, Left left hook, Down body shot.
// Too far away? You step in by yourself. Knocked down? Any arrow helps you up.
var ARROW_OFFENSE = { up: "jab", right: "cross", left: "hook", down: "body" };
var ARROW_DEFENSE = { up: "lean", right: "slipR", left: "slipL", down: "duck" };
var ARROW_FITS = { up: ["jab", "upper", "lean", "forward"], right: ["cross", "hook2", "slipR"], left: ["hook", "slipL"], down: ["body", "duck", "blockOn", "back"] };
// Down twice, quickly: pick him up.
function downTwice(x, dir) { var yes = dir === "down" && x.t - (x.lastDown === undefined ? -9 : x.lastDown) < 0.4; x.lastDown = dir === "down" && !yes ? x.t : -9; return yes; }
function arrowFits(list, dir) { var ok = ARROW_FITS[dir] || []; for (var i = 0; i < (list || []).length; i++) if (ok.indexOf(list[i]) >= 0) return list[i]; return null; }
function arrowPunch(x, dir) { var p = ARROW_OFFENSE[dir]; if (dir === "up" && x.t - (x.lastUp === undefined ? -9 : x.lastUp) < 0.35) p = "upper"; if (dir === "up") x.lastUp = x.t; return p; }
function fightArrow(f, dir) {
  if (f.over || !ARROW_OFFENSE[dir]) return [];
  if (f.phase !== "round" || f.lift) return fightKey(f, "space");
  var y = f.you;
  if (f.attack || (f.feinting && f.t < f.feinting)) {
    if (dir === "down" && f.attack && f.attack.kind === "body") { y.block = true; y.blockUntil = f.t + 0.7; return [sndEv("guard", 0, 0.4)]; }
    return fightKey(f, ARROW_DEFENSE[dir]);
  }
  if (f.throws && downTwice(f, dir) && f.t >= f.liftWait) {
    var step = f.L.distance && f.distance > 0 ? fightKey(f, "forward") : []; y.busyUntil = 0;
    return step.concat(f.distance > 0 && f.L.distance ? [] : fightKey(f, "throw"));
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
  var s = x.steps[x.step];
  if (x.phase === "practice") { var att = x.practice.att; return tutorialKey(x, dir === "down" && att && att.kind === "body" ? "blockOn" : ARROW_DEFENSE[dir]); }
  if (x.phase !== "wait") return tutorialKey(x, "space");
  if ((x.stage === 1 ? s.then : s.want).indexOf("throw") >= 0) return dir !== "down" ? tutorialKey(x, "body") : downTwice(x, dir) ? tutorialKey(x, "throw") : [];
  if (x.arrows && s.times) return tutorialKey(x, "space");
  var a = x.stage === 1 ? arrowFits(s.then, dir) : arrowFits(s.want, dir);
  return tutorialKey(x, a || (x.step === 0 ? "space" : ARROW_OFFENSE[dir]));
}
// ---- Dodge with the arrow keys only (a setting) ----------------------------------------------------------
// Punches stay on J K U I O M. Left and Right slip, Down ducks (or blocks a body shot that is coming), Up leans back.
// Shift and Space no longer dodge or block during a round; Page Up steps in, Page Down steps back.
function stepKey(f) { return f.dodgeArrows ? "Page Up" : "the Up arrow"; }
function fightDodge(f, dir) {
  if (f.over || !ARROW_DEFENSE[dir]) return [];
  if (f.phase !== "round" || f.lift) return fightKey(f, "space");
  var y = f.you;
  if (dir === "down" && f.attack && f.attack.kind === "body") { y.block = true; y.blockUntil = f.t + 0.7; return [sndEv("guard", 0, 0.4)]; }
  return fightKey(f, ARROW_DEFENSE[dir]);
}
function tutorialDodge(x, dir) {
  if (x.over || !ARROW_DEFENSE[dir]) return [];
  var s = x.steps[x.step], a = ARROW_DEFENSE[dir];
  if (x.phase === "practice") { var att = x.practice.att; if (dir === "down" && att && att.kind === "body") a = "blockOn"; }
  else if (dir === "down" && s.sound === "cue_body") a = "blockOn";
  return tutorialKey(x, a);
}
function tutSay(x, s) { return (x.arrows && s.sayA) || (x.dodgeArrows && s.sayD) || s.say; }
function tutWrong(x, s) { return (x.arrows && s.wrongA) || (x.dodgeArrows && s.wrongD) || s.wrong; }
function tutorialKey(x, a) {
  var s = x.steps[x.step], ev = [];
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
  if (x.phase === "wind") {
    if (s.want.indexOf(a) < 0) return ev;
    var q = 1 - Math.abs(1 - x.wind.t / x.wind.len) * 3;
    if (q > 0.75) { x.phase = "next"; x.wait = 0.4; return [sndEv(s.snd, 0, 1), sayEv(s.ok, "trainer", true)]; }
    x.phase = "listen"; x.wait = 2;
    return [sndEv("mat", 0, 0.6), sayEv((x.wind.t < x.wind.len ? "Too early. Again. " : "A little late. Again. ") + "Wait for the very top of the tone.", "trainer", true)];
  }
  if (x.phase !== "wait") return ev;
  if (x.stage === 1) {
    if (s.then.indexOf(a) >= 0) { x.phase = "next"; x.wait = 0.4; return [sndEv(s.snd2 || "hit_heavy", 0, 0.9), sayEv(s.ok, "trainer", true)]; }
    return [sayEv((x.arrows && s.nextA) || s.next || "Now punch: J, K, U, I, O or M.", "trainer", true)];
  }
  if (s.want.indexOf(a) >= 0) {
    x.count++;
    var snd = s.snd ? sndEv(s.snd, 0, 0.9) : /^(jab|cross|hook|hook2|upper|body)$/.test(a) ? sndEv("mitt", 0, 1) : a === "blockOn" ? sndEv(s.sound ? "block" : "getup", 0, 0.9) : sndEv(/slip|duck|lean/.test(a) ? "whiff" : "click", 0, 0.8);
    if (s.times && x.count < s.times) return [snd];
    if (s.then) { x.stage = 1; return [snd]; }
    x.phase = "next"; x.wait = 0.4;
    return s.ok ? [snd, sayEv(s.ok, "trainer", true)] : [snd];
  }
  if (/^(jab|cross|hook|hook2|upper|body|slipL|slipR|duck|lean|blockOn|space|status|clinch|throw|forward|back)$/.test(a)) return [sndEv("trip", 0, 0.3), sayEv(tutWrong(x, s) || "Not quite. Listen again: press R to repeat.", "trainer", true)];
  return ev;
}
function tutorialButtons(x) {
  if (x.which === "throw") return [{ action: "throw", label: "Pick him up and throw (P)" }, { action: "forward", label: x.dodgeArrows ? "Step in (Page Up)" : "Step in (Up)" }, { action: "slipL", label: "Slip left (Left)" }, { action: "slipR", label: "Slip right (Right)" },
    { action: "duck", label: "Duck (Down)" }, { action: "lean", label: x.dodgeArrows ? "Lean back (Up)" : "Lean back (Shift)" }, { action: "space", label: "Go on, or get loose (Space)" }, { action: "repeat", label: "Repeat (R)" }];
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
  "Your punches: J jab, K right hand, U left hook, I right hook, O uppercut, M body shot. Punches thrown quickly together make a combination. Every punch costs energy; a tired boxer hits softly. Hold Space to block. C clinches when you are hurt. S tells the round, the clock, and both boxers' health and energy.",
  "Pick him up and throw him: when you are close, press P. It works best right after he misses, on a tired man, and when you have more power than he does. Once he is in the air a tone rises: press P or Space at the very top to slam him, which hurts more than any punch. Too early is only a small bump, and too late he slips out. It costs a lot of energy, and you need about twelve seconds before the next one. He can throw you, too. A low growl that jumps up means he is reaching around you: duck with the Down arrow, so he can't lift you. Blocking does not help. If he has you in the air, press Space again and again to get loose before the tone reaches the top. The lesson for it is key 0 on the home screen. You can turn throws off in Settings, for boxing with punches only.",
  "Your career: " + CIRCUITS.reduce(function (n, x) { return n + x.fights; }, 0) + " fights on " + CIRCUITS.length + " circuits: " + CIRCUITS.map(function (x) { return x.name.replace("the ", "") + ", " + x.fights; }).join("; ") + ". The last fight of a circuit is a title fight: win it, and you win its belt and move up. The Knockout Cup is a tournament: a quarterfinal, a semifinal and a final. On the road to undisputed champion every fight is for a belt. There are " + CIRCUITS.reduce(function (n, x) { return n + (x.belts || [x.belt]).length; }, 0) + " belts to win. The home screen tells you which fight is next.",
  "Distance (Pro and Champion): up close, at mid range, or out of range. Only the jab and the right hand reach from mid range. Up arrow steps in, Page Down steps back.",
  "Knocked down? Press Space again and again before the referee counts to ten. Three knockdowns in one round is a technical knockout. If both are still standing at the final bell, three judges score every round.",
  "Rookie, Pro and Champion. Rookie has slow warnings and your trainer calls every punch. Pro adds distance and energy. Champion has fast punches, feints and combinations.",
  "Challenges, key 9 on the home screen. There are " + CHALLENGES.length + " special fights in " + GROUPS.length + " groups, from first steps to world class, each with a goal, like a first-round knockout, 12 misses, 20 jabs, winning while already hurt, or throwing a man three times. The first time you meet a goal you earn money and a stat goes up by 2. They do not count on your record, and you can try them again and again.",
  "Achievements, key A on the home screen: " + GOALS.length + " of them, for boxing, training, and prizes, like 10 wins, 500 punches landed, or 10 throws. They count by themselves. Each one is a bronze, silver, gold or platinum medal, pays money, and raises a stat by 1. Medals raise your status. The page tells you which three you are closest to.",
  "Prizes: every fight you win brings money and a prize, in the career, and in quick fights and challenges too. A career win pays its purse; every other win pays 100 to 300 dollars. The prize can be more money, a training session, a better stat, or one of " + PRIZES.length + " things for your prize case, common, rare or legendary. Career wins, knockouts and titles bring the best ones. Robes can be worn into the ring: choose one in the prize case.",
  "Losing: every fight you lose costs money and status. A career loss pays no purse, and costs a quarter of what the purse was. Any other loss costs 50 to 100 dollars. You never lose more than you have. Sparring costs nothing, and neither does a challenge you meet without winning.",
  "Your status: one score, from Newcomer to Legend. A career win gives 20 points, a title 40, and any other win 5. Medals give 10 to 100. A career loss takes 20 points away, and any other loss 5, so you can drop back down.",
  "Your trainer's challenge: every career fight has one, like landing 10 jabs or not going down. The home screen tells you which. Meet it and you earn a quarter of the purse extra, win or lose. S in the fight tells how far you are.",
  "After the world title, the career goes on. First you go after the other champions' belts, to be the undisputed champion. Then you move up to a heavier weight class, for a second world title. After that, defend your title against new challengers, each a little stronger, as many times as you like.",
  "Delete my profile, on the home screen: removes your boxer with the record, money, gear, belts, challenges, achievements and prizes. It asks first. Your settings stay. Then you can make a new boxer.",
  "Between fights: three gym sessions. The speed bag builds speed, the heavy bag power, the jump rope stamina, the mitts defense, and sparring footwork. Rest when you are out of sessions. Spend your purses in the shop on gear.",
  "Two lessons with your trainer, on the home screen. Key 8 is the tutorial: every sound and key, step by step. It is offered before your first fight. Key 0 is the second lesson: how to pick a man up, and throw him.",
  "Fight with just the arrow keys: turn it on in Settings. When a punch is coming, Left and Right slip, Down ducks a hook or blocks a body shot, and Up leans back from an uppercut. Otherwise Up is a jab, Up twice quickly a jab and an uppercut, Right a right hand, Left a left hook, and Down a body shot. Down twice quickly picks him up; then any arrow slams him at the top of the tone, or gets you loose when he has you. If you are too far away, you step in by yourself, and when you are down, any arrow helps you up. It works in the gym and the tutorial too.",
  "Dodge with the arrow keys only: turn it on in Settings. Your punches stay on J, K, U, I, O and M. Left and Right slip, Down ducks a hook, or blocks a body shot when one is coming, and Up leans back from an uppercut. Shift and Space no longer dodge or block. Page Up steps in and Page Down steps back. Space still gets you up and starts the next round.",
  "The announcers' voice, in Settings: the AI voices, a different one for each job; your screen reader's voice, so the calls come through Linda, NVDA, JAWS, Narrator or TalkBack; or the computer's own voice.",
  "Keys anywhere: F1 help, F2 app voice, F3 sounds, F4 crowd, Escape back. Every key also has a button."
].join("\n\n");

return {
  VERSION: VERSION, NAME: NAME, LEVELS: LEVELS, STYLES: STYLES, CIRCUITS: CIRCUITS, titleAt: titleAt, fightLabel: fightLabel, GEAR: GEAR, PUNCHES: PUNCHES, DRILLS: DRILLS, HELP_TEXT: HELP_TEXT,
  makeRng: makeRng, newCareer: newCareer, fixCareer: fixCareer, nextOpponent: nextOpponent, careerOver: careerOver, nextText: nextText, deleteText: deleteText, TRAINER_GOALS: TRAINER_GOALS, trainerGoal: trainerGoal, GROUPS: GROUPS, groupLines: groupLines, GOALS: GOALS, PRIZES: PRIZES, CATEGORIES: CATEGORIES, setPrizes: setPrizes, rewards: rewards, prizeLines: prizeLines, prizesWon: prizesWon, wear: wear, robeText: robeText, medal: medal, statusName: statusName, statusText: statusText, count: count, losses: losses, achievementText: achievementText, categoryLines: categoryLines, nearestGoals: nearestGoals, goalsDone: goalsDone, goalNews: goalNews, goalLines: goalLines, record: record, profile: profile, buy: buy, rest: rest, gearItem: gearItem, newOpponent: newOpponent,
  setDamage: setDamage, CHALLENGES: CHALLENGES, challenge: challenge, challengeOpponent: challengeOpponent, challengeLines: challengeLines, challengesDone: challengesDone,
    fightArrow: fightArrow, drillArrow: drillArrow, tutorialArrow: tutorialArrow, fightDodge: fightDodge, tutorialDodge: tutorialDodge,
  newFight: newFight, fightStart: fightStart, fightTick: fightTick, fightKey: fightKey, fightStatus: fightStatus, energyMeter: energyMeter, fightButtons: fightButtons, autoFight: autoFight,
  newDrill: newDrill, drillStart: drillStart, drillTick: drillTick, drillKey: drillKey, drillButtons: drillButtons,
  QUICK: QUICK, quickOpponent: quickOpponent, TUTORIAL: TUTORIAL, THROW_TUTORIAL: THROW_TUTORIAL, newTutorial: newTutorial, tutorialStart: tutorialStart, tutorialTick: tutorialTick, tutorialKey: tutorialKey, tutorialButtons: tutorialButtons
};
})();
if (typeof module !== "undefined") module.exports = KO;
