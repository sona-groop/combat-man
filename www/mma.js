// SPDX-License-Identifier: AGPL-3.0-or-later
// Combat Man: Mixed Martial Arts (1.6.0). Lessons with a coach, sparring, and fights in a cage by sound:
// punches, kicks, takedowns, the cage wall and the ground, with a career and challenges of their own.
// It plugs into the Dojo (dojo.js): a session here has this file as its "engine".
// Copyright (C) 2026 Carol and Josh (jhdrummer3). All fighters and shows are made up.
"use strict";
var MMA = (function () {
var K = typeof KO !== "undefined" ? KO : require("./boxing.js");
var D = typeof DOJO !== "undefined" ? DOJO : require("./dojo.js");

function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function sayEv(t, who, urgent) { return { say: t, who: who || "pbp", urgent: !!urgent }; }
function sndEv(n, pan, vol) { return { sound: n, pan: pan || 0, vol: vol === undefined ? 1 : vol }; }
var VERSIONS = { hit_jab: 3, hit_head: 3, hit_heavy: 3, hit_body: 3, block: 3, whiff: 3, kick: 3, takedown: 3, cage: 2 };
function hitEv(s, n, pan, vol) { var k = VERSIONS[n] ? Math.floor(s.rng() * VERSIONS[n]) : 0; return sndEv(n + (k ? "_" + (k + 1) : ""), pan, vol); }
function first(b) { return b.name.split(" ")[0]; }

// ---- Fighters and the career ----------------------------------------------------------------------------------
// w: how often he does each thing on his feet. The numbers after it shift his skills from his level.
var STYLES = {
  striker: { name: "striker", w: { straight: 4, hook: 3, upper: 1, body: 1, low: 3, front: 2, round: 2, shoot: 0.4 }, power: 8, kicks: 10, grappling: -16, gnp: 1, sub: 0.4, talk: "He wants to keep it standing. Check his kicks, and take him down." },
  wrestler: { name: "wrestler", w: { straight: 3, hook: 3, upper: 0.5, body: 0.5, low: 1, front: 0.5, round: 0.3, shoot: 5 }, power: 4, kicks: -14, grappling: 10, gnp: 1.5, sub: 0.4, talk: "He will shoot for your legs all night. Listen for that low rush of feet, and sprawl." },
  jiujitsu: { name: "jiu-jitsu expert", w: { straight: 3, hook: 1.5, upper: 0.5, body: 0.5, low: 2, front: 1, round: 0.7, shoot: 3 }, power: -10, kicks: -4, grappling: 16, gnp: 0.6, sub: 1.8, talk: "He is dangerous on the ground, even from his back. Keep it standing, and hurt him there." },
  allround: { name: "all-rounder", w: { straight: 4, hook: 2.5, upper: 1, body: 1, low: 2, front: 1.5, round: 1, shoot: 2 }, power: 2, kicks: 2, grappling: 2, gnp: 1, sub: 1, talk: "He does everything well. Stay sharp, and mix it up." }
};
var ORGS = [
  { id: "regional", name: "the regional cage show", rounds: 3, purse: 500, fights: 3, levels: [24, 40], belt: "the regional cage title", venue: "the Ironworks Hall" },
  { id: "national", name: "the national rankings", rounds: 3, purse: 2500, fights: 4, levels: [42, 66], belt: "the number one contender's spot", venue: "the Riverside Arena" },
  { id: "world", name: "the world cage title", rounds: 5, purse: 15000, fights: 1, levels: [80, 80], belt: "the world cage championship", venue: "the Titan Dome" }
];
function newFighter(rng, lvl, used, style) {
  var o = K.newOpponent(rng, lvl, used || {}), st = style || rng.pick(Object.keys(STYLES)), T = STYLES[st];
  o.style = st; o.level = Math.round(lvl);
  o.power = clamp(o.power + T.power, 10, 99);
  ["kicks", "grappling"].forEach(function (k) { o[k] = Math.round(clamp(lvl + rng.range(-6, 6) + T[k], 10, 99)); });
  return o;
}
function fix(c) {
  if (!c) return c;
  D.fix(c);
  var m = c.mma = c.mma || {};
  ["wins", "losses", "draws", "kos", "subs", "org", "fight"].forEach(function (k) { m[k] = m[k] || 0; });
  m.belts = m.belts || []; m.history = m.history || []; m.lessons = m.lessons || {}; m.challenges = m.challenges || {};
  if (!m.opponents || !m.opponents.length) {
    var rng = K.makeRng((c.seed || 1) + 991), used = {}, kinds = Object.keys(STYLES), n = 0; m.opponents = [];
    ORGS.forEach(function (O, i) {
      for (var k = 0; k < O.fights; k++) m.opponents.push(Object.assign(newFighter(rng, O.levels[0] + (O.levels[1] - O.levels[0]) * k / Math.max(1, O.fights - 1), used, kinds[n++ % kinds.length]), { org: i }));
    });
  }
  return c;
}
function isOpen(c) { return D.mmaOpen(c); }
function champion(c) { return fix(c).mma.org >= ORGS.length; }
function nextOpponent(c) { var m = fix(c).mma, i = 0; for (var k = 0; k < m.org && k < ORGS.length; k++) i += ORGS[k].fights; return champion(c) ? null : m.opponents[i + m.fight]; }
function record(c) { var m = fix(c).mma; return m.wins + " wins, " + m.losses + " losses" + (m.draws ? ", " + m.draws + " draws" : "") + ", " + m.kos + " by knockout, " + m.subs + " by submission"; }
function lessonsPassed(c) { var m = fix(c).mma; return LESSONS.filter(function (l) { return m.lessons[l.id]; }).length; }
function nextText(c) {
  if (champion(c)) return "You are the world cage champion! Defend your name in the challenges.";
  var o = nextOpponent(c), O = ORGS[o.org];
  return "Next cage fight: " + o.name + ", " + o.nick + ", a" + (/^[aeiou]/.test(STYLES[o.style].name) ? "n " : " ") + STYLES[o.style].name + ". " + O.rounds + " rounds, " + O.name + ".";
}
function profileLines(c) {
  fix(c); if (!isOpen(c)) return ["Mixed Martial Arts: not open yet. Pass the first Karate lesson and the first Jiu-Jitsu lesson."];
  var m = c.mma;
  return ["Mixed Martial Arts: " + record(c) + ". Lessons passed: " + lessonsPassed(c) + " of " + LESSONS.length + ". Cage challenges done: " + challengesDone(c) + " of " + CHALLENGES.length + "."]
    .concat(m.belts.length ? ["In the cage you have won " + m.belts.join(", and ") + "."] : [])
    .concat(m.history.slice(-10).map(function (h) { return "Cage: " + (h.result === "you" ? "won" : h.result === "them" ? "lost" : "drew") + " against " + h.opp + " by " + h.how + " in round " + h.round + "."; }));
}
function tabText(c) {
  if (!isOpen(c)) return "Mixed Martial Arts puts boxing, karate and jiu-jitsu together, in a cage. To open it, pass the first Karate lesson and the first Jiu-Jitsu lesson.";
  return "Mixed Martial Arts. Boxing, karate and jiu-jitsu together, in a cage. You: " + record(c) + ". " + nextText(c) + (lessonsPassed(c) < LESSONS.length ? " Take the lessons first: they teach every sound and key." : "");
}

// The choices on the tab, in order, under their headings. Both front ends show the same ones.
function menu(c) {
  fix(c); var m = c.mma, o = nextOpponent(c), list = [];
  if (o) list.push({ head: "Your next cage fight", kind: "fight", id: "", label: "Fight " + o.name + ": " + ORGS[o.org].name + ", " + ORGS[o.org].rounds + " rounds" });
  LESSONS.forEach(function (l, i) { list.push({ head: "Lessons with your coach", kind: "lesson", id: l.id, label: "Lesson " + (i + 1) + ": " + l.name + (m.lessons[l.id] ? " (passed)" : "") }); });
  list.push({ head: "Training", kind: "spar", id: "", label: "Cage sparring: one light round, builds Kicks and Grappling" });
  challengeLines(c).forEach(function (l, i) { list.push({ head: "Cage challenges", kind: "challenge", id: l.id, label: (i + 1) + ". " + l.label }); });
  return list;
}

// ---- Keys --------------------------------------------------------------------------------------------------------
// The punches are the boxing keys, the submissions the Jiu-Jitsu keys. K is the right hand on your feet, the kimura on the ground.
var KEYS = { j: "jab", k: "cross", u: "hook", i: "hook2", o: "upper", m: "body", l: "low", f: "front", h: "round", t: "takedown", c: "clinch", e: "getup",
  a: "armbar", g: "triangle", n: "choke", q: "tap", s: "status" };
var NAMES = { jab: "J", cross: "K", hook: "U", hook2: "I", upper: "O", body: "M", low: "L", front: "F", round: "H", takedown: "T", clinch: "C", getup: "E", knee: "M", pound: "J",
  armbar: "A", triangle: "G", kimura: "K", choke: "N", tap: "Q", status: "S", finish: "Space", space: "Space",
  up: "the Up arrow", down: "the Down arrow", left: "the Left arrow", right: "the Right arrow", lr: "the Left or Right arrow" };
var NAMES_ARROWS = { jab: "the Up arrow", cross: "the Right arrow", low: "the Left arrow", takedown: "the Down arrow", round: "the Up arrow twice, quickly", front: "the Right arrow twice, quickly", clinch: "the Left arrow twice, quickly",
  knee: "the Up arrow", pound: "the Right arrow", getup: "the Down arrow", armbar: "the Left arrow", triangle: "the Left arrow", kimura: "the Left arrow", choke: "the Left arrow", tap: "the Down arrow", finish: "any arrow", space: "any arrow", status: "any arrow" };
var ARROW_STAND = { up: "jab", right: "cross", left: "low", down: "takedown" };
var ARROW_TWICE = { up: "round", right: "front", left: "clinch" };
var ARROW_CAGE = { up: "knee", right: "upper", down: "takedown", left: "getup" };
var SUBS = ["armbar", "triangle", "kimura", "choke"];
function n(s, a) { return D.keyName(s, a); }

// ---- What comes at you ---------------------------------------------------------------------------------------------
// Three answers on your feet: Left or Right gets out of the way of straight things, Down gets low, Up covers high.
var ATTACKS = {
  straight: { cue: "cue_straight", right: ["left", "right"], dmg: 6, snd: "hit_head", name: "a straight punch", hint: "Straight! Slip.", ok: "whiff", word: "a straight punch: slip with {lr}" },
  hook: { cue: "cue_hook", side: true, right: ["down"], dmg: 9, snd: "hit_head", name: "a hook", hint: "Hook! Duck.", ok: "whiff", word: "a hook: duck, {down}" },
  upper: { cue: "cue_upper", right: ["up"], dmg: 11, snd: "hit_heavy", name: "an uppercut", hint: "Uppercut! Up.", ok: "whiff", word: "an uppercut: lean back, {up}" },
  body: { cue: "cue_body", right: ["down"], dmg: 6, snd: "hit_body", body: true, name: "a body shot", hint: "Body! Down.", ok: "block", word: "a body shot: block it, {down}" },
  low: { cue: "cue_low", right: ["down"], dmg: 5, snd: "kick", legs: true, kick: true, name: "a leg kick", hint: "Leg kick! Check it, Down.", ok: "block", word: "a leg kick: check it, {down}" },
  front: { cue: "cue_front", right: ["left", "right"], dmg: 8, snd: "kick", body: true, kick: true, name: "a kick to the body", hint: "Body kick! Step aside.", ok: "whiff", word: "a kick to the body: step aside with {lr}" },
  round: { cue: "cue_round", side: true, right: ["up"], dmg: 15, snd: "kick", kick: true, name: "a head kick", hint: "Head kick! Up.", ok: "block", word: "a head kick: hands up, {up}" },
  shoot: { cue: "cue_shoot", right: ["down"], name: "a takedown", hint: "Takedown! Sprawl, Down.", ok: "mat", word: "a takedown: sprawl, {down}" },
  passL: { cue: "cue_slide", pan: -0.85, right: ["left"], name: "a pass from your left", hint: "Left!", ok: "cloth", word: "a pass from your left: {left}" },
  passR: { cue: "cue_slide", pan: 0.85, right: ["right"], name: "a pass from your right", hint: "Right!", ok: "cloth", word: "a pass from your right: {right}" },
  sweep: { cue: "cue_rumble", right: ["down"], name: "a sweep", hint: "He's moving! Down.", ok: "mat", word: "he is trying to get out from under you: keep your weight down, {down}" },
  sub: { cue: "cue_squeeze", right: ["up"], name: "a submission", hint: "Submission! Up.", ok: "cloth", word: "a submission: pull out, {up}" },
  pound: { cue: "cue_gnp", right: ["up"], dmg: 7, snd: "hit_head", name: "a punch from above", hint: "Cover! Up.", ok: "block", word: "a punch from above: cover up, {up}" }
};
D.ATTACKS.mma = ATTACKS;
var STRIKES = {
  jab: { name: "jab", dmg: 4, stam: 2, time: 0.3, land: 0.6, snd: "hit_jab" }, cross: { name: "right hand", dmg: 8, stam: 4, time: 0.45, land: 0.48, snd: "hit_head" },
  hook: { name: "left hook", dmg: 10, stam: 4.5, time: 0.5, land: 0.42, snd: "hit_head", pan: -0.5 }, hook2: { name: "right hook", dmg: 10, stam: 4.5, time: 0.5, land: 0.42, snd: "hit_head", pan: 0.5 },
  upper: { name: "uppercut", dmg: 12, stam: 5.5, time: 0.55, land: 0.36, snd: "hit_heavy" }, body: { name: "body shot", dmg: 6, stam: 3.5, time: 0.4, land: 0.52, snd: "hit_body", body: true },
  low: { name: "leg kick", dmg: 5, stam: 4, time: 0.6, land: 0.56, snd: "kick", kick: true, legs: true }, front: { name: "kick to the body", dmg: 9, stam: 6, time: 0.75, land: 0.42, snd: "kick", kick: true, body: true },
  round: { name: "head kick", dmg: 18, stam: 8, time: 0.95, land: 0.24, snd: "kick", kick: true },
  knee: { name: "knee to the body", dmg: 7, stam: 4, time: 0.6, land: 0.6, snd: "hit_body", body: true }
};
var DMG = 0.135;    // for five-minute rounds; shorter rounds hit a little harder, so a fight is still decided

// ---- Lessons: the coach puts it all together, on the Dojo's lesson engine --------------------------------------------
var LESSONS = [
  { id: "m1", name: "Kicks, and defense on your feet", steps: [
    { say: "Welcome to the cage. I am your coach. Boxing, karate and jiu-jitsu: from today, they are one thing. Press {space} when you are ready.", want: ["space"], ok: "Good. Hands up." },
    { say: "Your punches are the ones you know. Start with the jab: press {jab}.", want: ["jab"], snd: "hit_jab", ok: "Good jab." },
    { say: "Now the leg kick. Chop your shin into his thigh. Enough of those, and he cannot stand. Press {low}.", want: ["low"], snd: "kick", ok: "He felt that one." },
    { say: "The kick to the body takes his wind away. Press {front}.", want: ["front"], snd: "kick_2", ok: "Right in the ribs." },
    { say: "And the head kick. It is hard to land, and it ends fights. Press {round}.", want: ["round"], snd: "kick_3", ok: "Lights out!" },
    { say: "Defense is all on the arrows, and there are only three answers. First: this snap from straight ahead is a straight punch. Slip it with {lr}.", sound: "cue_straight", want: ["left", "right"], snd: "whiff", ok: "He missed.", wrong: "Straight things: get out of the way, {lr}." },
    { say: "The same answer for a kick to your body, this thrusting whoosh. Step aside: {lr}.", sound: "cue_front", want: ["left", "right"], snd: "whiff_2", ok: "Good feet.", wrong: "A kick to the body: step aside, {lr}." },
    { say: "Second answer: get low. This swoosh from one side is a hook. Duck: {down}.", sound: "cue_hook", pan: -0.9, want: ["down"], snd: "whiff_3", ok: "Under it.", wrong: "A hook: duck, {down}." },
    { say: "This low thump is a body shot. Low again: your elbows block it. Press {down}.", sound: "cue_body", want: ["down"], snd: "block", ok: "Blocked.", wrong: "A body shot: {down}." },
    { say: "This swish along the floor is a leg kick. Low again: lift your shin, and check it with {down}.", sound: "cue_low", want: ["down"], snd: "block_2", ok: "Checked. That hurt him more than you.", wrong: "A leg kick: check it, {down}." },
    { say: "Third answer: up. This rising whoop is an uppercut. Lean back: {up}.", sound: "cue_upper", want: ["up"], snd: "whiff", ok: "Out of reach.", wrong: "An uppercut: {up}." },
    { say: "And this wide swoosh is a head kick. Hands up high: {up}.", sound: "cue_round", pan: 0.9, want: ["up"], snd: "block_3", ok: "You blocked it!", wrong: "A head kick: hands up, {up}." },
    { say: "Now six, mixed. Listen, and answer each one.", practice: 6, kinds: ["straight", "front", "hook", "body", "low", "upper", "round"] },
    { say: "That is fighting on your feet. When you make him miss, hit back at once: that one hurts most. Next lesson: takedowns and the cage.", done: true }
  ] },
  { id: "m2", name: "Takedowns, the sprawl, and the cage", steps: [
    { say: "Today, wrestling. A takedown: change levels, shoot in on his legs, and drive. The best time is right after he misses. Press {takedown}.", want: ["takedown"], snd: "takedown", ok: "Down he goes!" },
    { say: "He will shoot at you, too. Listen: a fast, low rush of feet. Sprawl: throw your legs back, and drop your weight on him. Press {down}.", sound: "cue_shoot", want: ["down"], snd: "mat", ok: "Sprawl! He got nothing.", wrong: "A takedown: sprawl, {down}." },
    { say: "Tie him up and walk him into the fence. Press {clinch}, and hear the cage rattle.", want: ["clinch"], snd: "cage", ok: "He is stuck on the cage." },
    { say: "Against the cage, he cannot back away. Drive your knee into his body: {knee}.", want: ["knee", "body"], snd: "hit_body", ok: "Good knee." },
    { say: "Takedowns work better there, too. Take him down off the cage: {takedown}.", want: ["takedown"], snd: "takedown_2", ok: "Slammed him!" },
    { say: "When he presses you against the cage, turn him, and break away: {getup}.", sound: "cage_2", want: ["getup"], snd: "steps", ok: "You are off the fence.", wrong: "Break away with {getup}." },
    { say: "The same key gets you up from the ground. If you are on your back and do not like it, stand up: {getup}.", want: ["getup"], snd: "getup", ok: "Back on your feet." },
    { say: "Now six, mixed, with takedowns. Answer each one.", practice: 6, kinds: ["shoot", "straight", "shoot", "hook", "round", "low"] },
    { say: "Good. Next lesson: what to do once you are on the ground.", done: true }
  ] },
  { id: "m3", name: "Ground and pound, and submissions", steps: [
    { say: "You took him down, and you are on top, in his guard. Now you may do what jiu-jitsu does not allow: hit him. That is ground and pound. Press {pound}.", want: ["pound", "jab"], snd: "hit_heavy", ok: "Big shot from the top." },
    { say: "The better your position, the harder you hit. Get past his legs to side control, then the mount, then his back: {up}.", want: ["up"], snd: "mat", ok: "You passed. Now your punches land clean." },
    { say: "This rumble under you means he is trying to sweep you, or to stand up. Keep your weight on him: {down}.", sound: "cue_rumble", want: ["down"], snd: "mat", ok: "He is not going anywhere.", wrong: "Weight down: {down}." },
    { say: "On your back, this falling whoosh is a punch coming down at you. Cover up: {up}.", sound: "cue_gnp", want: ["up"], snd: "block", ok: "Blocked it.", wrong: "Cover up: {up}." },
    { say: "Submissions are the ones you learned. From your guard, or from the mount, the armbar: {armbar}.", want: ["armbar"], snd: "cloth", ok: "You have the arm." },
    { say: "Listen to the tone rise as you pull. Finish it at the very top: {finish}.", wind: true, want: ["finish"], ok: "He taps! That is a win." },
    { say: "This squeezing creak is a submission on you. Pull out at once: {up}. If it locks, press {up} again and again.", sound: "cue_squeeze", want: ["up"], snd: "cloth", ok: "You are out.", wrong: "Pull out: {up}." },
    { say: "And if you are caught, tap. Every champion has. Press {tap}.", want: ["tap"], snd: "tap", ok: "You fight again next month, with both arms." },
    { say: "In a fight, the S key tells you the round, the time, where you are, and how you both feel. For now, press {status}.", want: ["status"], ok: "In a fight, you would hear it all now." },
    { say: "Last, eight, mixed, all on the ground.", practice: 8, kinds: ["pound", "passL", "passR", "sweep", "sub", "pound"] },
    { say: "Three rounds, five for a title. You win by knockout, when the referee stops it, by a tap, or on the judges' cards. You are ready. The cage is yours.", done: true }
  ] }
];
D.LESSONS.mma = LESSONS;

// ---- A session: a lesson, a sparring round, a career fight, or a challenge ----------------------------------------------
function newSession(c, kind, id, opts) {
  opts = opts || {}; fix(c);
  var s = { engine: api, art: "mma", c: c, kind: kind, id: id || "", arrows: !!opts.arrows, keys: KEYS, names: NAMES, namesArrows: NAMES_ARROWS, passed: lessonPassed,
    rng: K.makeRng(opts.seed || (Date.now() & 0x7fffffff) || 1), t: 0, over: false, phase: "intro", wait: 0, score: 0, tries: 0, good: 0, summary: "", result: null };
  if (kind === "lesson") { s.len = 300; s.title = "Mixed Martial Arts lesson: " + LESSONS.filter(function (l) { return l.id === id; })[0].name; return s; }
  var ch = kind === "challenge" ? challenge(id) : null, o = opts.opponent || (ch ? challengeOpponent(id) : kind === "spar" ? newFighter(s.rng, clamp((c.kicks + c.grappling) / 2 + 4, 24, 80)) : nextOpponent(c));
  var O = ORGS[o.org] || ORGS[0];
  s.level = K.LEVELS[opts.level] ? opts.level : "Rookie"; s.L = K.LEVELS[s.level];
  s.opp = o; s.challenge = ch; s.org = O;
  s.rounds = ch ? ch.rounds : kind === "spar" ? 1 : O.rounds; s.len = kind === "spar" ? 120 : opts.roundLen || 300; s.round = 1; s.clock = 0;
  s.you = fighter(c.name, c); s.them = fighter(o.name, o);
  s.pos = "stand"; s.hold = null; s.attack = null; s.next = 0; s.lock = null; s.mine = null; s.still = 0; s.scores = [[], [], []];
  s.stats = { sprawls: 0, takedowns: 0, low: 0, counters: 0, subsTried: 0, taken: 0 };
  s.title = kind === "spar" ? "Cage sparring" : c.name + " against " + o.name + ", in the cage";
  if (ch && ch.set) ch.set(s);
  return s;
}
function fighter(name, x) {
  return { name: name, power: x.power, speed: x.speed, stamina: x.stamina, defense: x.defense, chin: x.chin, kicks: x.kicks, grappling: x.grappling,
    hp: 100, stam: 100, legs: 100, kd: 0, thrown: 0, landed: 0, busyUntil: 0, counterUntil: 0, rd: 0, rl: 0, rc: 0, rt: 0, rk: 0 };
}
function lessonPassed(s) {
  var c = s.c, m = fix(c).mma, firstTime = !m.lessons[s.id];
  m.lessons[s.id] = true; s.result = "passed";
  if (firstTime) { gain(c, "kicks", 1); gain(c, "grappling", 1); }
  s.summary = "Lesson passed: " + s.lesson.name + "." + (firstTime ? " Kicks and Grappling go up by 1, to " + c.kicks + " and " + c.grappling + "." : "") + " You answered " + s.good + " of " + s.tries + " attacks.";
}
function gain(c, k, x) { c[k] = clamp(c[k] + x, 1, 99); }
function costsSession(kind) { return kind === "spar"; }

// ---- Where the fight is ------------------------------------------------------------------------------------------------
// up: your way forward. subs: what you can lock on from there. his: what he does there. pound: how hard punches from the top land.
var POS = {
  stand: { words: "both on your feet" },
  cage: { words: "tied up against the cage" },
  guard: { words: "on your back, with him in your guard", bottom: true, up: { to: "inguard", say: "You sweep him, and come up on top!" }, subs: ["armbar", "triangle", "kimura"], his: ["passL", "passR", "pound", "pound"], hisPound: 0.75 },
  sidebot: { words: "on the bottom, pinned under side control", bottom: true, esc: { keys: ["left", "right"], to: "guard", say: "You shrimp out, and get your guard back." }, subs: [], his: ["passL", "passR", "sub", "pound"], hisPound: 0.95 },
  mounted: { words: "on the bottom, and he has the mount", bottom: true, esc: { keys: ["down"], to: "inguard", say: "Bridge and roll! You come up on top." }, subs: [], his: ["pound", "pound", "sub", "passL"], hisPound: 1.25 },
  backbot: { words: "with him on your back", bottom: true, esc: { keys: ["left", "right"], to: "guard", say: "You turn in, and face him." }, subs: [], his: ["sub", "sub", "pound"], hisPound: 0.9 },
  inguard: { words: "on top, inside his guard", up: { to: "side", say: "You pass his guard, to side control!" }, subs: [], his: ["sweep", "sub", "sweep"], pound: 0.75 },
  side: { words: "on top, in side control", up: { to: "mount", say: "You take the mount!" }, subs: ["kimura"], his: ["sweep"], pound: 0.95 },
  mount: { words: "on top, in the mount", up: { to: "back", say: "He turns, and you take his back!" }, subs: ["armbar"], his: ["sweep"], pound: 1.25 },
  back: { words: "on his back, with your hooks in", subs: ["choke"], his: ["passL", "passR"], pound: 0.9 }
};
var HIS_SUBS = { inguard: ["armbar", "triangle"], sidebot: ["kimura"], mounted: ["armbar"], backbot: ["choke"] };
var HIS_PASS = { guard: ["sidebot", "He passes your guard, to side control."], sidebot: ["mounted", "He takes the mount."], mounted: ["backbot", "He takes your back."], back: ["guard", "He turns in, and lands in your guard."] };
function ground(s) { return s.pos !== "stand" && s.pos !== "cage"; }
function bottom(s) { return !!POS[s.pos].bottom; }
function go(s, pos) { s.pos = pos; s.hold = null; s.attack = null; s.still = 0; s.next = Math.max(s.next, s.t + 1.3); }

// ---- The fight ------------------------------------------------------------------------------------------------------------
function start(s) {
  if (s.kind === "lesson") return D.plain.start(s);
  var o = s.opp, c = s.c, m = c.mma; s.phase = "prebell"; s.wait = 1;
  if (s.kind === "spar") return [{ crowd: 0 }, sayEv("Sparring in the cage, one light round, with your partner " + o.name + ", a" + (/^[aeiou]/.test(STYLES[o.style].name) ? "n " : " ") + STYLES[o.style].name + ". Easy power, good technique.", "trainer")];
  return [{ crowd: 0.5 }, { music: "walkout" },
    sayEv("Ladies and gentlemen, welcome to " + s.org.venue + "! " + s.rounds + " rounds of mixed martial arts, in the cage!", "ring"),
    sayEv("Fighting out of the blue corner, " + (s.challenge ? "" : "with " + o.wins + " wins and " + o.losses + " losses, ") + o.name + "... " + o.nick + "!", "ring"),
    sayEv("And out of the red corner, " + (s.challenge ? "" : "with " + m.wins + " wins and " + m.losses + " losses, ") + c.name + "!", "ring"),
    sayEv("He is a" + (/^[aeiou]/.test(STYLES[o.style].name) ? "n " : " ") + STYLES[o.style].name + ". " + STYLES[o.style].talk + (s.challenge ? " Your challenge: " + s.challenge.name + ". " + s.challenge.about + " It does not count on your record." : ""), "trainer")];
}
function startRound(s) {
  s.phase = "round"; s.clock = 0; s.ten = false; s.pos = "stand"; s.hold = null; s.attack = null; s.lock = null; s.mine = null; s.still = 0; s.next = s.t + 2.4;
  [s.you, s.them].forEach(function (b) { b.rd = b.rl = b.rc = b.rt = b.rk = 0; b.busyUntil = 0; b.counterUntil = 0; });
  return [sndEv("bell", 0, 1), sayEv(s.kind === "spar" ? "Touch gloves, and work." : "Round " + s.round + "!", s.kind === "spar" ? "trainer" : "ring"), sayEv("Fight!", "ref", true)];
}
function pickKind(s) {
  var r = s.rng, T = STYLES[s.opp.style];
  if (ground(s)) {
    var l = POS[s.pos].his, w = l.map(function (k) { return k === "sub" ? T.sub : k === "pound" ? T.gnp : 1; }), sum = w.reduce(function (a, b) { return a + b; }, 0), x = r() * sum;
    for (var i = 0; i < l.length; i++) { x -= w[i]; if (x <= 0) return l[i]; } return l[0];
  }
  if (s.pos === "cage") return s.hold === "them" ? r.pick(["body", "body", "upper", "shoot"]) : r.pick(["body", "upper", "hook"]);
  var ks = Object.keys(T.w), tot = 0; ks.forEach(function (k) { tot += T.w[k]; }); var y = r() * tot;
  for (var j = 0; j < ks.length; j++) { y -= T.w[ks[j]]; if (y <= 0) return ks[j]; } return "straight";
}
function tick(s, dt, busy) {
  if (s.kind === "lesson") return D.plain.tick(s, dt, busy);
  var ev = [], r = s.rng, y = s.you, b = s.them;
  s.t += dt;
  if (s.phase !== "round") {
    if (busy) return ev;
    s.wait -= dt; if (s.wait > 0) return ev;
    return s.phase === "decision" ? decision(s) : startRound(s);
  }
  s.clock += dt;
  [y, b].forEach(function (f) { f.stam = clamp(f.stam + dt * 4 * (0.6 + f.stamina / 200), 0, 100); });
  if (ground(s)) { (bottom(s) ? b : y).rc += dt; s.still += dt; } else if (s.pos === "cage") { (s.hold === "you" ? y : b).rc += dt * 0.5; s.still += dt; }
  if (s.lock) return ev.concat(lockTick(s, dt));
  if (s.mine) {
    D.windStep(s.mine, dt, ev);
    if (s.mine.wind.t > s.mine.wind.len + 0.5) { s.mine = null; s.next = s.t + 1.5; ev.push(sndEv("whiff", 0, 0.5), sayEv("He slips out of it.", "pbp", true)); }
    return ev;
  }
  if (s.clock >= s.len) return ev.concat(endRound(s));
  if (s.len - s.clock <= 10 && !s.ten) { s.ten = true; ev.push(sndEv("clap10", 0, 0.9), sayEv("Ten seconds!", "color")); }
  // Nothing happening: the referee puts them back in the middle.
  if (!s.attack && s.still > (s.pos === "cage" ? 14 : 24)) { go(s, "stand"); return ev.concat([sayEv(r.pick(["Not enough action. Stand up! Back to the middle.", "Break! Back to the middle."]), "ref", true), sndEv("steps", 0, 0.6)]); }
  if (s.attack && s.t >= s.attack.at) { var k = s.attack; s.attack = null; s.next = Math.max(s.next, s.t + gap(s)); return ev.concat(hisMove(s, k)); }
  if (!s.attack && s.t >= s.next) {
    var kind = pickKind(s), A = ATTACKS[kind], pan = A.pan !== undefined ? A.pan : A.side ? r.pick([-0.9, 0.9]) : 0;
    var warn = s.quick ? 0.75 : clamp(s.L.warn * 1.4 * (1.15 - b.speed / 250), 0.6, 1.5); s.quick = false;
    s.attack = { kind: kind, side: pan < 0 ? -1 : pan > 0 ? 1 : 0, at: s.t + warn };
    ev.push(sndEv(A.cue, pan, 1)); if (s.L.hints) ev.push(sayEv(A.hint, "help", true));
  } else if (s.kind !== "spar" && r() < dt * 0.012) ev.push(sayEv(r.pick(["The crowd is on its feet!", "What a pace!", "This cage is no place to rest."]), "color"));
  return ev;
}
function gap(s) { var r = s.rng; return r.range(s.L.gap[0], s.L.gap[1]) * 1.05 * (1.2 - s.them.speed / 250) * (s.them.stam < 30 ? 1.5 : 1) * (ground(s) ? 1.15 : 1); }
function damage(s, from, to, dmg, mult) { return DMG * Math.pow(300 / s.len, 0.45) * dmg * (0.55 + from.power / 110) * mult * (1.25 - to.chin / 250) * (from.stam < 20 ? 0.6 : 1) * (s.kind === "spar" ? 0.4 : 1); }
function hurt(s, from, to, A, d) {
  from.landed++; from.rl++; from.rd += d; s.still = 0;
  if (A.legs) { to.legs = clamp(to.legs - d * 2.2, 0, 100); to.hp = clamp(to.hp - d * 0.35, 1, 100); }
  else { to.hp = clamp(to.hp - d * (A.body ? 0.8 : 1), 0, 100); if (A.body) to.stam = clamp(to.stam - d * 1.8, 0, 100); }
}
// His attack gets through, because it was not answered.
function hisMove(s, k) {
  var r = s.rng, y = s.you, b = s.them, A = ATTACKS[k.kind], ev = [];
  if (A.dmg) {
    b.thrown++; b.stam = clamp(b.stam - 3, 0, 100);
    if (r() < 0.1 + y.defense / 500) return [hitEv(s, "whiff", k.side * 0.7, 0.7)];       // he can miss by himself
    var d = damage(s, b, y, A.dmg, s.L.dmgIn * (k.kind === "pound" ? POS[s.pos].hisPound || 0.8 : 1) * (A.kick ? 0.7 + b.kicks / 170 : 1));
    hurt(s, b, y, A, d); s.stats.taken++;
    ev.push(hitEv(s, A.snd, k.side * 0.6, 1), { crowd: 0.75 });
    if (d > 6 || r() < 0.3) ev.push(sayEv(r.pick([cap(A.name) + " lands!", "You're hit by " + A.name + "."]), "pbp"));
    return ev.concat(after(s, y, b, A));
  }
  if (k.kind === "shoot") {
    if (s.pos === "stand" && r() < 0.3) { s.pos = "cage"; s.hold = "them"; s.still = 0; s.next = s.t + 1.5; return [hitEv(s, "cage", 0, 1), sayEv("He drives you into the cage! Break away with " + n(s, "getup") + ".", "pbp", true)]; }
    b.rt++; go(s, r() < 0.3 ? "sidebot" : "guard");
    return [hitEv(s, "takedown", 0, 1), { crowd: 0.9 }, sayEv("He takes you down! You are " + POS[s.pos].words + ".", "pbp", true)];
  }
  if (k.kind === "passL" || k.kind === "passR") { var p = HIS_PASS[s.pos]; if (!p) return ev; go(s, p[0]); return [sndEv("mat", 0, 0.9), sayEv(p[1], "pbp", true)]; }
  if (k.kind === "sweep") {
    if (r() < 0.5) { go(s, "stand"); return [sndEv("getup", 0, 0.6), sayEv(first(b) + " gets back to his feet.", "pbp", true)]; }
    go(s, "guard"); return [sndEv("mat", 0, 0.9), sayEv("He rolls you over! You are on your back, with him in your guard.", "pbp", true)];
  }
  if (k.kind === "sub") {
    if (r() > clamp(0.2 + (b.grappling - y.grappling) / 260 + (100 - y.hp) / 500, 0.08, 0.5)) return [sndEv("cloth", 0, 0.6), sayEv("He is looking for a submission.", "pbp")];
    var name = r.pick(HIS_SUBS[s.pos] || ["kimura"]);
    s.lock = { name: name, t: 0, len: 3.6, band: -1, need: Math.round(3 + b.grappling / 20 + (100 - y.stam) / 50), got: 0, last: -9 }; s.still = 0;
    return [sndEv("cue_squeeze", 0, 1), sayEv("He locks in " + aSub(name) + "! Fight out: " + n(s, "up") + ", again and again, or tap with " + n(s, "tap") + ".", "pbp", true), { crowd: 1 }];
  }
  return ev;
}
function aSub(name) { var x = D.SUB_NAMES[name]; return (/^[aeiou]/.test(x) ? "an " : "a ") + x; }
function lockTick(s, dt) {
  var ev = [], L = s.lock; L.t += dt; var band = Math.floor(Math.min(1, L.t / L.len) * 8);
  if (band !== L.band) { L.band = band; ev.push({ tone: band / 8 }); }
  if (L.t >= L.len) return ev.concat([sndEv("tap", 0, 0.9), sayEv("It is locked in. You tap.", "pbp", true)], finish(s, "them", "submission", aSub(L.name)));
  return ev;
}
// After someone is hit: hurt, down, or stopped.
function after(s, to, from, A) {
  var r = s.rng, mine = to === s.you, ev = [];
  if (to.legs <= 0) { if (s.kind === "spar") { to.legs = 40; return ev; } return finish(s, mine ? "them" : "you", "TKO", "leg kicks"); }
  if (to.hp > 0) {
    // One perfect head kick or uppercut can still end it.
    if (!ground(s) && s.kind !== "spar" && /head kick|uppercut|hook/.test(A.name) && r() < clamp(0.004 + (from.power - to.chin) / 4000 + (100 - to.hp) / 3500, 0.001, 0.05) * (/head/.test(A.name) ? 2.5 : 1)) { to.hp = 0; to.kd = Math.max(1, to.kd); }
  }
  if (to.hp > 0) {
    if (to.hp < 28 && !to.warned) { to.warned = true; ev.push(sayEv(mine ? "You're hurt! Defend, or tie him up with " + n(s, "clinch") + "!" : "He's hurt! Go get him!", mine ? "trainer" : "pbp", true)); if (mine) ev.push(sndEv("heartbeat", 0, 0.8)); else ev.push({ crowd: 1 }); }
    if (to.legs < 35 && !to.limp) { to.limp = true; ev.push(sayEv(mine ? "Your leg is going. Check those kicks!" : "He is limping! Keep kicking that leg.", "trainer")); }
    return ev;
  }
  if (s.kind === "spar") { to.hp = 45; return [sayEv("Easy! It's only sparring. Breathe, and go again.", "trainer", true)]; }
  if (ground(s)) return finish(s, mine ? "them" : "you", "TKO", "ground and pound");
  to.kd++; to.rk++; s.attack = null; s.mine = null;
  ev.push(sndEv("thud", 0, 1), { crowd: 1 });
  if (to.kd > 1 || r() < clamp(0.45 + (55 - to.chin) / 160 + (A.name === "head kick" || A.name === "a head kick" ? 0.35 : 0), 0.15, 0.9)) return ev.concat(finish(s, mine ? "them" : "you", "KO", A.name.replace(/^an? /, "")));
  to.hp = mine ? 22 : 16; go(s, mine ? "guard" : "inguard"); s.next = s.t + 1.6;
  return ev.concat([sayEv(mine ? "You're down! He jumps on you. Cover up with " + n(s, "up") + ", and survive!" : "Down goes " + first(to) + "! You jump on him. Finish it: " + n(s, "pound") + "!", "pbp", true)]);
}

// ---- Your moves -------------------------------------------------------------------------------------------------------------
var LIVE = /^(up|down|left|right)$/;
function key(s, a) {
  if (a === "status") return [sayEv(status(s), "help", true)].concat(s.kind === "lesson" ? D.plain.key(s, a) : []);
  if (s.kind === "lesson") {
    var st = D.plain.step(s), want = s.stage === 1 ? st.then : st.want;
    if (a === "cross" && want && want.indexOf("kimura") >= 0) a = "kimura";
    return D.plain.key(s, a);
  }
  if (s.phase !== "round") { if (a === "space" || a === "finish") s.wait = 0; return []; }
  var r = s.rng, y = s.you, b = s.them, P = POS[s.pos];
  if (a === "tap") {
    if (!s.lock && !(s.attack && s.attack.kind === "sub")) return [sayEv("Tap only when you are caught.", "help", true)];
    return [sndEv("tap", 0, 0.9)].concat(finish(s, "them", "submission", "you tapped"));
  }
  if (s.lock) {
    if (a !== "up" || s.t - s.lock.last < 0.16) return [];
    s.lock.last = s.t; s.lock.got += clamp(1 + (y.grappling - b.grappling) / 70, 0.6, 1.5);
    if (s.lock.got >= s.lock.need) { s.lock = null; s.next = s.t + 2; s.still = 0; return [sndEv("mat", 0, 0.8), { crowd: 0.9 }, sayEv("You fight out of it!", "pbp", true)]; }
    return [sndEv("cloth", 0, 0.5)];
  }
  if (s.mine) return a === "finish" || a === "space" || a === s.mine.name || (a === "cross" && s.mine.name === "kimura") ? squeeze(s) : [];
  if (a === "finish" || a === "space") return [];
  if (LIVE.test(a) && s.attack) return defend(s, a);
  if (ground(s)) return groundKey(s, a);
  if (LIVE.test(a)) return [sndEv("slip", a === "left" ? -0.6 : a === "right" ? 0.6 : 0, 0.3)];
  if (s.t < y.busyUntil) return [];
  if (s.pos === "cage" && a === "body") a = "knee";
  if (a === "takedown") return shoot(s);
  if (a === "clinch") return clinch(s);
  if (a === "getup") {
    if (s.pos !== "cage") return [sayEv("You are on your feet already.", "help", true)];
    y.busyUntil = s.t + 0.9;
    if (s.hold === "you" || r() < clamp(0.5 + (y.grappling - b.grappling) / 130, 0.2, 0.9)) { go(s, "stand"); return [sndEv("steps", 0, 0.7), sayEv("You break away. Back in the middle.", "pbp", true)]; }
    return [hitEv(s, "cage", 0, 0.6), sayEv("He holds you there.", "pbp")];
  }
  if (SUBS.indexOf(a) >= 0) return [sayEv("Submissions are for the ground. Take him down first, with " + n(s, "takedown") + ".", "help", true)];
  return STRIKES[a] ? strike(s, a) : [];
}
function defend(s, a) {
  var r = s.rng, y = s.you, k = s.attack, A = ATTACKS[k.kind];
  if (k.tried) return [];
  k.tried = true;
  if (A.right.indexOf(a) < 0) return [sndEv("trip", 0, 0.3)];
  var g = k.kind === "shoot" || (!A.dmg && ground(s)), edge = g ? y.grappling - s.them.grappling : y.defense - s.them.speed;
  if (r() > clamp(0.88 + edge / 160, 0.62, 0.98)) return [sndEv("trip", 0, 0.3)];      // the right answer, but he is too good
  s.attack = null; s.good++; s.next = s.t + gap(s); y.counterUntil = s.t + 1.1; s.still = Math.max(0, s.still - 4);
  if (k.kind === "shoot") s.stats.sprawls++;
  if (k.kind === "low") { s.them.legs = clamp(s.them.legs - 2, 1, 100); }
  var ev = [hitEv(s, A.ok, k.side * 0.7, 0.85)];
  if (k.kind === "shoot") ev.push(sayEv(r.pick(["Sprawl! He gets nothing.", "You stuff the takedown!"]), "pbp"));
  else if (r() < 0.25) ev.push(sayEv(r.pick(["Good defense!", "Nothing there!", "You saw that coming."]), "pbp"));
  return ev;
}
function tired(s, cost) { return s.you.stam < cost ? [sndEv("tired", 0, 0.5), sayEv("Too tired. Defend, and breathe.", "help", true)] : null; }
function strike(s, a) {
  var r = s.rng, y = s.you, b = s.them, A = STRIKES[a], t = tired(s, A.stam), ev = []; if (t) return t;
  var counter = s.t < y.counterUntil, close = s.pos === "cage";
  if (close && A.kick) return [sayEv("Too close to kick. Use knees, " + n(s, "knee") + ", or short punches.", "help", true)];
  y.thrown++; y.stam -= A.stam * (1.2 - y.stamina / 250); y.busyUntil = s.t + A.time * (1.25 - y.speed / 220); y.counterUntil = 0; s.still = Math.max(0, s.still - 2);
  y.last = (y.last || []).concat(a).slice(-3);
  var skill = A.kick ? y.kicks : y.speed, same = y.last.length === 3 && y.last.every(function (x) { return x === a; });
  var land = A.land * (0.72 + skill / 190) / (0.75 + b.defense / 200) * (counter ? 1.5 : 1) * (same ? 0.65 : 1) * (b.stam < 20 ? 1.2 : 1) * (b.legs < 35 ? 1.15 : 1) * (s.level === "Rookie" ? 1.12 : 1);
  if (r() > Math.min(0.92, land)) {
    // A slow kick can be caught.
    if (A.kick && !A.legs && r() < 0.1 + (b.grappling - y.kicks) / 300) { b.rt++; go(s, "guard"); return [hitEv(s, "takedown", 0, 1), sayEv("He catches your leg, and puts you on your back!", "pbp", true)]; }
    var bl = r() < 0.55; ev.push(hitEv(s, bl ? "block" : "whiff", A.pan || 0, 0.8));
    if (r() < 0.2) ev.push(sayEv(bl ? "Blocked." : r.pick(["Misses.", "Just short."]), "pbp"));
    return ev;
  }
  var d = damage(s, y, b, A.dmg, (counter ? 1.6 : 1) * (A.kick ? 0.7 + y.kicks / 170 : 1)); hurt(s, y, b, A, d);
  if (a === "low") s.stats.low++; if (counter) s.stats.counters++;
  ev.push(hitEv(s, A.snd, A.pan || 0, 1), { crowd: 0.8 });
  if (counter && r() < 0.6) ev.push(sayEv(r.pick(["What a counter!", "He pays for that miss!"]), "pbp")); else if (r() < (d > 7 ? 0.7 : 0.18)) ev.push(sayEv(r.pick(["Big " + A.name + "!", "The " + A.name + " lands!"]), "pbp"));
  return ev.concat(after(s, b, y, A));
}
function shoot(s) {
  var r = s.rng, y = s.you, b = s.them, t = tired(s, 8); if (t) return t;
  var counter = s.t < y.counterUntil, ch = clamp(0.4 + (y.grappling - b.grappling) / 110 + (counter ? 0.2 : 0) + (s.pos === "cage" && s.hold === "you" ? 0.15 : 0) + (b.legs < 40 ? 0.1 : 0) + (b.stam < 30 ? 0.1 : 0), 0.08, 0.9);
  y.stam -= 8; y.busyUntil = s.t + 1.2; y.counterUntil = 0;
  if (r() < ch) { y.rt++; s.stats.takedowns++; var to = r() < 0.25 + y.grappling / 300 ? "side" : "inguard"; go(s, to); return [hitEv(s, "takedown", 0, 1), { crowd: 0.9 }, sayEv(r.pick(["Takedown!", "You take him down!", "Down he goes!"]) + " You are " + POS[to].words + ".", "pbp", true)]; }
  if (r() < 0.25) { s.next = s.t + 0.3; s.quick = true; }
  return [sndEv("mat", 0, 0.7), sayEv(r.pick(["He sprawls.", "He stuffs it."]), "pbp")];
}
function clinch(s) {
  var r = s.rng, y = s.you, b = s.them;
  if (s.pos === "cage" && s.hold === "you") return [sayEv("You have him on the cage. Knees: " + n(s, "knee") + ". Takedown: " + n(s, "takedown") + ".", "help", true)];
  y.busyUntil = s.t + 1; y.stam = clamp(y.stam - 3, 0, 100);
  if (r() < clamp(0.55 + (y.grappling - b.grappling) / 130, 0.2, 0.9)) { var was = s.pos; s.pos = "cage"; s.hold = "you"; s.still = 0; s.attack = null; s.next = s.t + 2; return [hitEv(s, "cage", 0, 1), sndEv("clinch", 0, 0.5), sayEv(was === "cage" ? "You turn him around! Now his back is on the cage." : "You press him into the cage!", "pbp", true)]; }
  return [sndEv("clinch", 0, 0.4), sayEv("He keeps you off.", "pbp")];
}
function groundKey(s, a) {
  var r = s.rng, y = s.you, b = s.them, P = POS[s.pos];
  if (a === "cross" && P.subs.indexOf("kimura") >= 0) a = "kimura";
  if (s.t < y.busyUntil) return [];
  if (SUBS.indexOf(a) >= 0) {
    if (P.subs.indexOf(a) < 0) return [sayEv(cap(D.SUB_NAMES[a]) + " does not work from here. You are " + P.words + "." + (P.subs.length ? " Try " + P.subs.map(function (x) { return D.SUB_NAMES[x] + ", " + n(s, x); }).join(", or ") + "." : ""), "help", true)];
    if (s.t < (y.subWait || 0)) return [sayEv("Not yet. Settle in first.", "help", true)];
    y.busyUntil = s.t + 2.4; s.attack = null; y.stam = clamp(y.stam - 6, 0, 100); s.stats.subsTried++; s.still = 0;
    s.mine = { name: a, wind: { t: 0, len: 1.5 + r() * 0.7, band: -1 } };
    return [sndEv("cloth", 0, 0.7), { crowd: 0.9 }, sayEv("You go for the " + D.SUB_NAMES[a] + "!", "pbp", true)];
  }
  if (a === "getup") {
    y.busyUntil = s.t + 1.2;
    if (!bottom(s) || r() < clamp(0.34 + (y.grappling - b.grappling) / 130 - (s.pos === "guard" ? 0 : 0.15), 0.08, 0.8)) { go(s, "stand"); return [sndEv("getup", 0, 0.6), sayEv(P.bottom ? "You get back to your feet!" : "You stand up, and let him up.", "pbp", true)]; }
    return [sndEv("cloth", 0, 0.5), sayEv("He keeps you down.", "pbp")];
  }
  if (STRIKES[a] && !STRIKES[a].kick || a === "pound") {
    if (bottom(s)) return [sayEv("You can't hit hard from the bottom. " + (P.subs.length ? "Go for a submission, sweep with " + n(s, "up") + ", or get up with " + n(s, "getup") + "." : "Get out first, with " + (s.pos === "mounted" ? n(s, "down") : n(s, "lr")) + "."), "help", true)];
    var t = tired(s, 4); if (t) return t;
    y.thrown++; y.stam -= 4.5 * (1.2 - y.stamina / 250); y.busyUntil = s.t + 0.6;
    if (r() > clamp(0.42 + (y.grappling - b.grappling) / 200 + (P.pound - 0.75) * 0.5, 0.2, 0.85)) return [hitEv(s, "block", 0, 0.7)];
    var A = { name: "punches on the ground" }, d = damage(s, y, b, 8.5, P.pound); hurt(s, y, b, A, d);
    return [hitEv(s, d > 5.5 ? "hit_heavy" : "hit_head", r.range(-0.3, 0.3), 1), { crowd: 0.8 }].concat(r() < 0.25 ? [sayEv(r.pick(["Ground and pound!", "Big shots from the top!", "He has to do something down there!"]), "pbp")] : [], after(s, b, y, A));
  }
  var step = a === "up" && P.up ? P.up : P.esc && P.esc.keys.indexOf(a) >= 0 ? P.esc : null;
  if (step) {
    y.busyUntil = s.t + 1.1; y.stam = clamp(y.stam - 3, 0, 100);
    if (r() < clamp(0.36 + (y.grappling - b.grappling) / 120 + (100 - b.stam) / 500, 0.12, 0.85)) { go(s, step.to); return [sndEv("mat", 0, 0.9), sayEv(step.say, "pbp", true)]; }
    if (r() < 0.25) { s.next = s.t + 0.25; s.quick = true; }
    return [sndEv("cloth", 0, 0.5), sayEv(P.esc ? "Still stuck. Keep moving." : "He stops it.", "pbp")];
  }
  if (LIVE.test(a)) return [sndEv("cloth", 0, 0.3)];
  if (a === "takedown" || a === "clinch" || (STRIKES[a] && STRIKES[a].kick)) return [sayEv("You are on the ground, " + P.words + ".", "help", true)];
  return [];
}
function squeeze(s) {
  var r = s.rng, y = s.you, b = s.them, name = s.mine.name, q = D.windQuality(s.mine.wind); s.mine = null; s.next = s.t + 1.5;
  var bonus = { back: 0.2, mount: 0.12, side: 0.06 }[s.pos] || 0;
  var ch = q > 0.75 ? clamp(0.01 + (y.grappling - b.grappling) / 330 + bonus * 0.3 + (100 - b.stam) / 1600 + (100 - b.hp) / 480, 0.02, 0.5) : 0.03;
  if (r() < ch) {
    if (s.kind === "spar") return [sndEv("tap", 0, 0.9), sayEv("He taps! Good. Let it go, and stand up.", "trainer", true)].concat(function () { go(s, "stand"); return []; }());
    return [sndEv("tap", 0, 0.9), sayEv("He taps! He taps!", "pbp", true)].concat(finish(s, "you", "submission", aSub(name)));
  }
  var LOSE = { guard: ["sidebot", " He passes your guard as you let go."], mount: ["inguard", " He gets his guard back."], back: ["guard", " He turns in, and he is on top."], side: ["inguard", " He gets his guard back."] };
  var l = LOSE[s.pos] && r() < 0.45 ? LOSE[s.pos] : null; if (l) go(s, l[0]);
  y.subWait = s.t + 14;
  return [sndEv("whiff", 0, 0.5), sayEv((q > 0.75 ? "He fights out of the " + D.SUB_NAMES[name] + "." : "Not tight enough. Finish at the very top of the tone.") + (l ? l[1] : ""), "pbp", true)];
}
// The arrows defend, or move on the ground. With "just the arrow keys" on, they also attack.
function arrow(s, dir) {
  var twice = s.lastDir === dir && s.t - s.lastAt < 0.4; s.lastDir = twice ? null : dir; s.lastAt = s.t;
  if (s.kind === "lesson") {
    var st = D.plain.step(s), list = (s.phase === "wait" && (s.stage === 1 ? st.then : st.want)) || [];
    if (s.phase === "wait") {
      if (list.indexOf(dir) >= 0) return D.plain.key(s, dir);
      if (s.arrows) {
        if (twice && list.indexOf(ARROW_TWICE[dir]) >= 0) return D.plain.key(s, ARROW_TWICE[dir]);
        for (var k in ARROW_TWICE) if (k === dir && list.indexOf(ARROW_TWICE[k]) >= 0) return [];              // the first of two
        if (list.indexOf("space") >= 0) return D.plain.key(s, "space"); if (list.indexOf("status") >= 0) return key(s, "status");
        var name = list.filter(function (x) { return NAMES_ARROWS[x] === "the " + cap(dir) + " arrow"; })[0]; if (name) return D.plain.key(s, name);
      }
      return D.plain.key(s, dir);
    }
    if (s.phase === "wind") return s.arrows ? D.plain.key(s, "finish") : [];
    return D.plain.key(s, dir);
  }
  if (s.phase !== "round") return s.arrows ? key(s, "space") : [];
  if (s.lock) return key(s, s.arrows && dir === "down" ? "tap" : dir);
  if (s.mine) return s.arrows ? key(s, "finish") : [];
  if (s.attack || !s.arrows) return key(s, dir);
  if (s.pos === "stand") {
    if (twice && ARROW_TWICE[dir]) { s.you.busyUntil = 0; return key(s, ARROW_TWICE[dir]); }
    return key(s, ARROW_STAND[dir]);
  }
  if (s.pos === "cage") return key(s, ARROW_CAGE[dir]);
  var P = POS[s.pos];
  if (dir === "left" && P.subs.length) return key(s, P.subs[0]);
  if (dir === "right" && !P.bottom) return key(s, "pound");
  if (dir === "down" && s.pos !== "mounted") return key(s, "getup");
  return key(s, dir);
}

// ---- The end of a round, the judges, the end of the fight ----------------------------------------------------------------------
function judge(s, j) {
  var r = s.rng, pts = function (f, o) { return f.rd + f.rl * 0.6 + f.rc * 0.12 + f.rt * 3 + o.rk * 8 + r.range(-1, 1) * (j + 1); }, a = pts(s.you, s.them), b = pts(s.them, s.you);
  if (Math.abs(a - b) < 0.8) return [10, 10];
  var low = Math.abs(a - b) > 45 ? 8 : 9; return a > b ? [10, low] : [low, 10];
}
function endRound(s) {
  var y = s.you, b = s.them, ev = [sndEv("bell", 0, 1)]; s.attack = null; s.mine = null; s.lock = null;
  for (var j = 0; j < 3; j++) s.scores[j].push(judge(s, j));
  if (s.kind === "spar") return ev.concat(sparEnd(s));
  if (s.round >= s.rounds) { s.phase = "decision"; s.wait = 1.5; ev.push(sayEv("That is the end of the fight! We go to the judges.", "pbp")); return ev; }
  [y, b].forEach(function (f) { f.hp = clamp(f.hp + 14 + f.chin / 12, 0, 100); f.stam = clamp(f.stam + 45, 0, 100); f.legs = clamp(f.legs + 6, 0, 100); if (f.hp > 45) f.warned = false; });
  s.round++; s.phase = "between"; s.wait = 4;
  var m = s.scores[0][s.scores[0].length - 1];
  ev.push(sayEv("End of round " + (s.round - 1) + ". " + (m[0] > m[1] ? "A good round for you." : m[0] < m[1] ? "That round looked like his." : "A close round."), "color"), sayEv(advice(s), "trainer"), sayEv("Press " + n(s, "space") + " when you are ready for round " + s.round + ".", "help"));
  return ev;
}
function advice(s) {
  var y = s.you, b = s.them, tips = [];
  if (y.legs < 45) tips.push("Your leg is hurt. Check those kicks with the Down arrow.");
  if (b.legs < 50) tips.push("His leg is nearly gone. Keep kicking it.");
  if (b.rt > 0) tips.push("Sprawl when you hear his feet rush in, with the Down arrow.");
  if (y.stam < 60) tips.push("Breathe. Pick your shots.");
  if (b.grappling + 10 < y.grappling && y.rt === 0) tips.push("You wrestle better than he does. Take him down.");
  if (s.opp.style === "jiujitsu" && y.rt > 0) tips.push("Careful on the ground with him. Hit, and get out.");
  tips.push(s.rng.pick(["Make him miss, then hit him.", "Mix it up: hands, legs, takedowns.", "You're doing fine. Stay calm."]));
  return "Your coach: " + tips.slice(0, 2).join(" ");
}
function decision(s) {
  var cards = s.scores.map(function (rs) { return rs.reduce(function (a, x) { return [a[0] + x[0], a[1] + x[1]]; }, [0, 0]); });
  var me = cards.filter(function (c) { return c[0] > c[1]; }).length, him = cards.filter(function (c) { return c[1] > c[0]; }).length, read = cards.map(function (c) { return Math.max(c[0], c[1]) + " to " + Math.min(c[0], c[1]); }).join(", ");
  if (me < 2 && him < 2) return [sayEv("The judges have it " + read + ". This fight is a draw!", "ring", true)].concat(finish(s, "draw", "draw"));
  var how = me === 3 || him === 3 ? "unanimous decision" : "split decision", w = me >= 2 ? s.you : s.them;
  return [sayEv("The judges have it " + read + ". Your winner, by " + how + "... " + w.name + "!", "ring", true)].concat(finish(s, me >= 2 ? "you" : "them", how));
}
function sparEnd(s) {
  var c = s.c; s.over = true; s.result = "done"; gain(c, "kicks", 1); gain(c, "grappling", 1); c.energy = Math.max(0, c.energy - 1);
  s.summary = "Good round. You landed " + s.you.landed + " of " + s.you.thrown + ", and answered " + s.good + " of his attacks. Kicks " + c.kicks + ", Grappling " + c.grappling + ", each up by 1. Training sessions left before your next fight: " + c.energy + ".";
  return [{ crowd: 0 }, sayEv(s.summary, "trainer")];
}
var HOW = { KO: "knockout", TKO: "technical knockout" };
function finish(s, result, how, why) {
  var c = s.c, m = c.mma, o = s.opp, y = s.you, b = s.them, ev = [], stopped = /^(KO|TKO|submission)$/.test(how), lines = [];
  s.over = true; s.phase = "over"; s.result = result; s.how = how; s.why = why || ""; s.attack = null; s.lock = null; s.mine = null;
  var words = (HOW[how] || how) + (why ? ", " + why : "");
  ev.push(sndEv("bell_end", 0, 1), { crowd: 1 });
  if (stopped) { if (how === "TKO") ev.push(sayEv("Stop! That's enough!", "ref", true)); ev.push(sayEv("It's all over! " + (result === "you" ? y : b).name + " wins by " + words + ", in round " + s.round + "!", "pbp", true)); }
  if (result !== "draw") ev.push({ music: result === "you" ? "victory" : "defeat" });
  lines.push((result === "you" ? "You win by " : result === "them" ? "You lose by " : "The fight ends in a ") + (result === "draw" ? "draw" : words) + ". You landed " + y.landed + " of " + y.thrown + ", he landed " + b.landed + ". Takedowns: " + s.stats.takedowns + ". Sprawls: " + s.stats.sprawls + ".");
  if (s.challenge) lines.push(challengeEnd(s));
  else {
    var O = ORGS[m.org] || ORGS[ORGS.length - 1], purse = Math.round(O.purse * (result === "you" ? 1 : result === "draw" ? 0.6 : 0.4) * (stopped && result === "you" ? 1.25 : 1));
    c.money += purse; c.energy = 3; lines.push("Your purse: $" + purse + ".");
    m.history.push({ opp: o.name, result: result, how: HOW[how] || how, round: s.round });
    if (result === "you") {
      m.wins++; if (HOW[how]) m.kos++; if (how === "submission") m.subs++; m.fight++; gain(c, "kicks", 1); gain(c, "grappling", 1);
      if (m.fight >= O.fights) { m.belts.push(O.belt); m.org++; m.fight = 0; lines.push("You win " + O.belt + "! " + (m.org >= ORGS.length ? "You are the champion of the world, in the cage!" : "Next: " + ORGS[m.org].name + ", " + ORGS[m.org].rounds + " rounds a fight.")); }
    } else if (result === "them") { m.losses++; lines.push("You'll get a rematch. Train, and come back stronger."); } else { m.draws++; lines.push("You will fight him again."); }
  }
  s.summary = lines.join(" "); ev.push(sayEv(s.summary, "color"));
  return ev;
}
function status(s) {
  if (s.kind === "lesson") return s.title + ". Step " + (s.step + 1) + " of " + s.lesson.steps.length + ".";
  var y = s.you, b = s.them, left = Math.max(0, Math.round(s.len - s.clock)), sick = function (f) { return f.legs < 60 ? ", legs " + Math.round(f.legs) : ""; };
  return "Round " + s.round + " of " + s.rounds + ", " + (left >= 60 ? Math.floor(left / 60) + " minutes " : "") + left % 60 + " seconds left. You are " + (s.pos === "cage" ? (s.hold === "you" ? "holding him against the cage" : "pressed against the cage") : POS[s.pos].words) +
    ". Your health " + Math.round(y.hp) + ", stamina " + Math.round(y.stam) + sick(y) + ". His health " + Math.round(b.hp) + ", stamina " + Math.round(b.stam) + sick(b) + "." + (s.challenge ? " Challenge: " + s.challenge.left(s) : "");
}
// The number and the order of the buttons never change, so the focus stays where it is.
function buttons(s) {
  var B = function (action, label) { return { action: action, label: label + " (" + NAMES[action].replace(/^the (\w+) arrow$/, "$1") + ")" }; };
  return [B("jab", "Jab, or punch from the top"), { action: "cross", label: "Right hand, or kimura (K)" }, B("hook", "Left hook"), B("hook2", "Right hook"), B("upper", "Uppercut"), { action: "body", label: "Body shot, or knee (M)" },
    B("low", "Leg kick"), B("front", "Body kick"), B("round", "Head kick"), B("takedown", "Takedown"), B("clinch", "Press him to the cage"), B("getup", "Get up, or break away"),
    { action: "left", label: "Slip or shrimp left (Left)" }, { action: "right", label: "Slip or shrimp right (Right)" }, { action: "down", label: "Duck, check, sprawl, weight down (Down)" }, { action: "up", label: "Cover high, or advance (Up)" },
    B("armbar", "Armbar"), B("triangle", "Triangle"), B("choke", "Rear-naked choke"), B("tap", "Tap out"), { action: "space", label: "Go on, or finish (Space)" }, B("status", "Status")]
    .concat(s.kind === "lesson" ? [{ action: "repeat", label: "Repeat (R)" }] : []);
}

// ---- Challenges -------------------------------------------------------------------------------------------------------------------
function won(s) { return s.result === "you"; }
function standing(s) { return !(s.result === "them" && /KO|submission/.test(s.how)); }
var CHALLENGES = [
  { id: "taptap", name: "Tap, tap, tap", about: "Win by submission. Three rounds against a striker who is lost on the ground.", lvl: 28, style: "striker", rounds: 3, money: 400, stat: "grappling", goal: function (s) { return won(s) && s.how === "submission"; }, left: function () { return "Make him tap."; } },
  { id: "chop", name: "Chop the tree", about: "Land 12 leg kicks, and still be standing at the end. Three rounds.", lvl: 32, style: "allround", chin: 90, rounds: 3, money: 400, stat: "kicks", goal: function (s) { return s.stats.low >= 12 && standing(s); }, left: function (s) { return "Leg kicks landed: " + s.stats.low + " of 12."; } },
  { id: "wall", name: "The wall", about: "Sprawl 6 takedowns by a wrestler. Three rounds.", lvl: 34, style: "wrestler", chin: 90, rounds: 3, money: 450, stat: "grappling", goal: function (s) { return s.stats.sprawls >= 6; }, left: function (s) { return "Sprawls: " + s.stats.sprawls + " of 6."; } },
  { id: "slam", name: "Takedown artist", about: "Take him down 4 times. Three rounds.", lvl: 32, style: "striker", chin: 96, rounds: 3, money: 450, stat: "grappling", goal: function (s) { return s.stats.takedowns >= 4; }, left: function (s) { return "Takedowns: " + s.stats.takedowns + " of 4."; } },
  { id: "pound", name: "Ground and pound", about: "Win by stopping him with punches on the ground. Three rounds.", lvl: 32, style: "allround", chin: 88, rounds: 3, money: 500, stat: "power", goal: function (s) { return won(s) && s.how === "TKO" && s.why === "ground and pound"; }, left: function () { return "Stop him on the ground."; } },
  { id: "hurt", name: "Down, not out", about: "You start hurt, with 50 health and a bad leg. Win anyway. Three rounds.", lvl: 32, style: "allround", rounds: 3, money: 700, stat: "chin", set: function (s) { s.you.hp = 50; s.you.legs = 60; }, goal: won, left: function () { return "Win the fight."; } },
  { id: "titan", name: "The titan", about: "The hardest cage fight in the game: five rounds with a champion who does everything. Win.", lvl: 88, style: "allround", rounds: 5, money: 3000, stat: "power", goal: won, left: function () { return "Win the fight."; } }
];
function challenge(id) { return CHALLENGES.filter(function (x) { return x.id === id; })[0] || null; }
function challengeOpponent(id) { var ch = challenge(id); return Object.assign(newFighter(K.makeRng(9100 + CHALLENGES.indexOf(ch) * 173), ch.lvl, {}, ch.style), { org: ch.lvl > 75 ? 2 : 0 }, ch.chin ? { chin: ch.chin } : {}); }
function challengesDone(c) { var m = fix(c).mma; return CHALLENGES.filter(function (x) { return m.challenges[x.id]; }).length; }
function challengeLines(c) { var m = fix(c).mma; return CHALLENGES.map(function (x) { return { id: x.id, label: x.name + (m.challenges[x.id] ? ", done" : ", reward $" + x.money + " and " + x.stat + " up by 2") + ". " + x.about }; }); }
function challengeEnd(s) {
  var c = s.c, ch = s.challenge, met = ch.goal(s), firstTime = met && !c.mma.challenges[ch.id]; s.met = met;
  if (!met) return "Challenge not met: " + ch.name + ". " + ch.left(s) + " Try again any time.";
  if (firstTime) { c.mma.challenges[ch.id] = true; c.money += ch.money; gain(c, ch.stat, 2); }
  return "Challenge complete: " + ch.name + "!" + (firstTime ? " You earn $" + ch.money + ", and your " + ch.stat + " goes up by 2, to " + c[ch.stat] + "." : " You had already done this one, so there is no reward this time.") + " Cage challenges done: " + challengesDone(c) + " of " + CHALLENGES.length + ".";
}

// A whole fight by a simple player, for tests. skill: how often he answers right. plan: what he likes to do.
function autoFight(s, skill, plan) {
  var r = K.makeRng((s.rng() * 1e9) | 0), i = 0, seen = {}; plan = plan || "mix"; start(s);
  while (!s.over && i++ < 400000) {
    tick(s, 0.05, false);
    if (s.over) break;
    if (s.phase !== "round") { key(s, "space"); continue; }
    if (s.lock) { if (r() < 0.12 + 0.15 * skill) key(s, "up"); continue; }
    if (s.mine) { if (s.mine.wind.t / s.mine.wind.len >= 0.97 && r() < 0.3 + skill) key(s, "finish"); continue; }
    if (s.attack) { if (s.attack.at - s.t < 0.3 && !s.attack.tried) { if (r() < skill * 0.6) key(s, ATTACKS[s.attack.kind].right[0]); } continue; }
    if ((plan === "pound" || plan === "slam") && r() < 0.1) { key(s, s.pos === "stand" || s.pos === "cage" ? r.pick(["jab", "takedown"]) : POS[s.pos].bottom ? "getup" : plan === "slam" ? "getup" : r.pick(["up", "jab", "jab"])); continue; }
    if (plan === "pound" || plan === "slam" || plan === "nothing" || r() > 0.03 + 0.07 * skill) continue;
    var P = POS[s.pos];
    if (s.pos === "cage") key(s, r.pick(["body", "upper", "takedown", "getup"]));
    else if (s.pos === "stand") key(s, plan === "strike" ? r.pick(["jab", "cross", "hook", "low", "front", "round"]) : plan === "wrestle" || plan === "submit" ? r.pick(["jab", "takedown", "takedown"]) : r.pick(["jab", "jab", "cross", "hook", "low", "low", "front", "round", "takedown"]));
    else if (P.bottom) key(s, P.subs.length && r() < (plan === "submit" ? 0.6 : 0.2) ? r.pick(P.subs) : P.esc ? P.esc.keys[0] : r() < 0.5 ? "getup" : "up");
    else key(s, plan === "strike" ? "getup" : P.subs.length && (plan === "submit" || r() < 0.15) ? P.subs[0] : r() < (plan === "submit" ? 0.9 : 0.3) && P.up ? "up" : "jab");
  }
  return s;
}

var api = {
  STYLES: STYLES, ORGS: ORGS, KEYS: KEYS, NAMES: NAMES, NAMES_ARROWS: NAMES_ARROWS, ATTACKS: ATTACKS, STRIKES: STRIKES, LESSONS: LESSONS, POS: POS, CHALLENGES: CHALLENGES,
  fix: fix, isOpen: isOpen, champion: champion, nextOpponent: nextOpponent, record: record, nextText: nextText, profileLines: profileLines, tabText: tabText, lessonsPassed: lessonsPassed,
  challenge: challenge, challengeOpponent: challengeOpponent, challengesDone: challengesDone, challengeLines: challengeLines, newFighter: newFighter,
  menu: menu, newSession: newSession, costsSession: costsSession, start: start, tick: tick, key: key, arrow: arrow, status: status, buttons: buttons, autoFight: autoFight
};
return api;
})();
if (typeof module !== "undefined") module.exports = MMA;
