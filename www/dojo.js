// SPDX-License-Identifier: AGPL-3.0-or-later
// Combat Man: the Dojo. Karate and Jiu-Jitsu, learned by sound: lessons with a teacher, drills, and
// bouts (Karate point fighting) or matches (Jiu-Jitsu rolling). The front ends show it as tabs.
// Mixed Martial Arts (mma.js, 1.6.0) plugs in here: a session with an "engine" of its own is played by that.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
var DOJO = (function () {
var K = typeof KO !== "undefined" ? KO : require("./boxing.js");

function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
function sayEv(t, who, urgent) { return { say: t, who: who || "trainer", urgent: !!urgent }; }
function sndEv(n, pan, vol) { return { sound: n, pan: pan || 0, vol: vol === undefined ? 1 : vol }; }
function pick(r, list) { return list[Math.floor(r() * list.length) % list.length]; }

var ARTS = {
  karate: { name: "Karate", teacher: "Sensei", skill: "kicks", belts: ["white", "yellow", "orange", "green", "blue", "brown", "black"], stripes: 2,
    bout: "point-fighting bout", bouts: "Bouts", about: "Kicks, punches and blocks, at kicking distance. Bouts are won on points." },
  jiujitsu: { name: "Jiu-Jitsu", teacher: "Professor", skill: "grappling", belts: ["white", "blue", "purple", "brown", "black"], stripes: 3,
    bout: "match", bouts: "Matches", about: "Fighting on the ground: positions, escapes, and submissions. Matches are won by a tap or on points." }
};

// ---- Your skills, belts and records, kept in the career -----------------------------------------------------
function fix(c) {
  if (!c) return c;
  if (typeof c.kicks !== "number") c.kicks = 20;
  if (typeof c.grappling !== "number") c.grappling = 20;
  c.dojo = c.dojo || {};
  Object.keys(ARTS).forEach(function (a) {
    var d = c.dojo[a] = c.dojo[a] || {};
    ["belt", "stripes", "wins", "losses", "draws"].forEach(function (k) { d[k] = d[k] || 0; });
    d.lessons = d.lessons || {}; d.drills = d.drills || {};
  });
  return c;
}
function beltName(art, n) { var b = ARTS[art].belts; return b[clamp(n, 0, b.length - 1)]; }
function rank(c, art) {
  var d = fix(c).dojo[art], A = ARTS[art];
  return cap(beltName(art, d.belt)) + " belt" + (d.belt < A.belts.length - 1 ? ", " + d.stripes + " of " + A.stripes + " stripes" : "");
}
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function gainSkill(c, art, n) { var k = ARTS[art].skill; c[k] = clamp(c[k] + n, 1, 99); return c[k]; }
function lessonsPassed(c, art) { var n = 0; LESSONS[art].forEach(function (l) { if (fix(c).dojo[art].lessons[l.id]) n++; }); return n; }
function mmaOpen(c) { return lessonsPassed(c, "karate") >= 1 && lessonsPassed(c, "jiujitsu") >= 1; }
function profileLines(c) {
  fix(c);
  return Object.keys(ARTS).map(function (a) {
    var d = c.dojo[a];
    return ARTS[a].name + ": " + rank(c, a) + ". " + cap(ARTS[a].skill) + " " + c[ARTS[a].skill] + ". Lessons passed: " + lessonsPassed(c, a) + " of " + LESSONS[a].length + ". " +
      ARTS[a].bouts + ": " + d.wins + " won, " + d.losses + " lost" + (d.draws ? ", " + d.draws + " drawn" : "") + ".";
  });
}
function tabText(c, art) {
  fix(c);
  var d = c.dojo[art], A = ARTS[art];
  return A.name + ". " + A.about + " You: " + rank(c, art) + ". " + cap(A.skill) + " " + c[A.skill] + ". " + d.wins + " won, " + d.losses + " lost.";
}

// ---- Keys --------------------------------------------------------------------------------------------------
// Letters only mean something in the Dojo. Arrows block (Karate) or move (Jiu-Jitsu).
var KEYS = { j: "punch", f: "front", d: "side", h: "round", a: "armbar", g: "triangle", k: "kimura", n: "choke", q: "tap", s: "status" };
var NAMES = { punch: "J", front: "F", side: "D", round: "H", armbar: "A", triangle: "G", kimura: "K", choke: "N", tap: "Q",
  blockHigh: "the Up arrow", blockMid: "the Left or Right arrow", blockLow: "the Down arrow",
  up: "the Up arrow", down: "the Down arrow", left: "the Left arrow", right: "the Right arrow", lr: "the Left or Right arrow", finish: "Space", status: "S" };
// With "Fight with just the arrow keys" on: what each arrow does when nothing is coming at you.
var NAMES_ARROWS = { punch: "the Down arrow", front: "the Left arrow", side: "the Right arrow", round: "the Up arrow",
  armbar: "the Right arrow", triangle: "the Right arrow", kimura: "the Right arrow", choke: "the Right arrow", tap: "the Down arrow", finish: "any arrow" };
var KARATE_ARROW = { up: "round", left: "front", right: "side", down: "punch" };
var KARATE_BLOCK = { up: "blockHigh", left: "blockMid", right: "blockMid", down: "blockLow" };
var SUBS = ["armbar", "triangle", "kimura", "choke"];
var SUB_NAMES = { armbar: "armbar", triangle: "triangle choke", kimura: "kimura", choke: "rear-naked choke" };
function keyName(s, a) { if (s && s.names) return (s.arrows && s.namesArrows[a]) || s.names[a] || a; return (s && s.arrows && NAMES_ARROWS[a]) || NAMES[a] || a; }
function fill(s, text) { return String(text).replace(/\{(\w+)\}/g, function (m, a) { return keyName(s, a); }); }

// ---- What comes at you, and the right answer ---------------------------------------------------------------
var ATTACKS = {
  karate: {
    high: { cue: "cue_high", right: ["blockHigh"], pts: 1, name: "a punch to the head", word: "a punch to the head: block high, {blockHigh}" },
    mid: { cue: "cue_straight", right: ["blockMid"], pts: 1, name: "a punch to the body", word: "a punch to the body: middle block, {blockMid}" },
    front: { cue: "cue_front", right: ["blockMid"], pts: 2, name: "a front kick", word: "a front kick: middle block, {blockMid}" },
    round: { cue: "cue_round", side: true, right: ["blockHigh"], pts: 3, name: "a roundhouse kick to the head", word: "a roundhouse kick: block high, {blockHigh}" },
    low: { cue: "cue_low", right: ["blockLow"], pts: 1, name: "a low kick", word: "a low kick: block low, {blockLow}" }
  },
  jiujitsu: {
    passL: { cue: "cue_slide", pan: -0.85, right: ["left"], name: "a guard pass from your left", word: "a pass from your left: {left}" },
    passR: { cue: "cue_slide", pan: 0.85, right: ["right"], name: "a guard pass from your right", word: "a pass from your right: {right}" },
    sweep: { cue: "cue_rumble", right: ["down"], name: "a sweep", word: "a sweep: keep your base, {down}" },
    sub: { cue: "cue_squeeze", right: ["up"], name: "a submission", word: "a submission: escape with {up}" }
  }
};
var KARATE_MOVES = {
  punch: { name: "reverse punch", pts: 1, time: 0.45, snd: "hit_jab", words: "a punch, one point" },
  front: { name: "front kick", pts: 2, time: 0.8, snd: "kick", words: "a front kick to the body, two points" },
  side: { name: "side kick", pts: 2, time: 0.85, snd: "kick", words: "a side kick to the body, two points" },
  round: { name: "roundhouse kick", pts: 3, time: 0.95, snd: "kick", words: "a roundhouse kick to the head, three points" }
};

// ---- Lessons: step by step, like the boxing tutorial. {name} in a text becomes the key for that move. ---------
var LESSONS = {
  karate: [
    { id: "k1", name: "Stance and kicks", steps: [
      { say: "Welcome to the dojo. I am your sensei. In karate we bow in before we train. Press Space when you are ready.", want: ["space"], ok: "Osu! Let's begin." },
      { say: "Stand side on, hands up, weight on the balls of your feet. Karate is fought at kicking distance, farther out than boxing. First, the reverse punch, straight from the back hand. Press {punch}.", want: ["punch"], ok: "Good. A clean punch scores one point." },
      { say: "The front kick: lift the knee, then snap the foot straight out into his stomach. Press {front}.", want: ["front"], ok: "Strong. A kick to the body scores two points." },
      { say: "The side kick: turn your hip, and drive your heel out sideways, like a piston. Press {side}.", want: ["side"], ok: "Good side kick. Two points." },
      { say: "The roundhouse kick: turn on your standing foot, and swing your shin around to his head. It is the hardest to land, and it scores the most: three points. Press {round}.", want: ["round"], ok: "Beautiful. Three points." },
      { say: "Now put them together: a punch, then a front kick. Press {punch}, then {front}.", want: ["punch"], then: ["front"], ok: "Punch and kick. That is karate." },
      { say: "That is your first lesson. Train on the pads in the drills. Next time, we learn to block. Osu!", done: true }
    ] },
    { id: "k2", name: "Blocks", steps: [
      { say: "Today, blocks. In karate you block with your arms: up high, across the middle, or down low. Every strike makes its own sound before it lands. Press Space to begin.", want: ["space"] },
      { say: "This high, bright snap is a punch to your face. Block high: press {blockHigh}.", sound: "cue_high", want: ["blockHigh"], ok: "Rising block. Good.", wrong: "A punch to the head: block high, {blockHigh}." },
      { say: "This sharp snap straight ahead is a punch to your body. Block across the middle: press {blockMid}.", sound: "cue_straight", want: ["blockMid"], ok: "Middle block. Good.", wrong: "A punch to the body: middle block, {blockMid}." },
      { say: "This thrusting whoosh is a front kick, straight at your stomach. Middle block again: {blockMid}.", sound: "cue_front", want: ["blockMid"], ok: "You swept the kick aside.", wrong: "A front kick: middle block, {blockMid}." },
      { say: "This wide swoosh swings around from one side: a roundhouse kick to your head. Block high: {blockHigh}.", sound: "cue_round", pan: -0.8, want: ["blockHigh"], ok: "You blocked the roundhouse!", wrong: "A roundhouse kick: block high, {blockHigh}." },
      { say: "This low swish along the floor is a kick at your legs. Block low: press {blockLow}.", sound: "cue_low", want: ["blockLow"], ok: "Low block. Good.", wrong: "A low kick: block low, {blockLow}." },
      { say: "Now six strikes, mixed. Listen, and block each one.", practice: 6 },
      { say: "Your blocks are getting sharp. Next lesson: counters and point fighting. Osu!", done: true }
    ] },
    { id: "k3", name: "Counters and point fighting", steps: [
      { say: "In point fighting the referee stops the bout after every clean technique and gives points: a punch one, a kick to the body two, a kick to the head three. First to eight points wins, or the most points when time runs out. Press Space.", want: ["space"] },
      { say: "The best moment to score is right after you block: he is open, and he cannot block back in time. Block this punch, then punch back at once with {punch}.", sound: "cue_straight", want: ["blockMid"], then: ["punch", "front", "side", "round"], ok: "Block and counter. That scores.", wrong: "First the middle block, {blockMid}, then punch." },
      { say: "Again, with a kick. Block his roundhouse high, then answer with your own roundhouse, {round}.", sound: "cue_round", pan: 0.8, want: ["blockHigh"], then: ["round", "front", "side", "punch"], ok: "Three points. Osu!", wrong: "Block high first, {blockHigh}, then kick." },
      { say: "During a bout, {status} tells you the score and the time. Press {status}.", want: ["status"], ok: "In a bout, you would hear the score now." },
      { say: "Last, eight strikes. Block every one.", practice: 8 },
      { say: "You are ready for your first bout. Win bouts to earn stripes and new belts. Osu!", done: true }
    ] }
  ],
  jiujitsu: [
    { id: "j1", name: "Positions", steps: [
      { say: "Welcome to jiu-jitsu. I am your professor. Here we fight on the ground, and you win by making him tap out, or on points. Press Space when you are ready.", want: ["space"], ok: "Let's roll." },
      { say: "The first position is the guard: one fighter on his back, legs wrapped around the other. You are on top, inside his guard. Get past his legs: that is a guard pass, three points. Press {up}.", want: ["up"], ok: "You passed. Now you are in side control, chest to chest across him." },
      { say: "From side control, climb up and sit on his chest: the mount, four points. Press {up}.", want: ["up"], ok: "The mount. The best place to be." },
      { say: "When he turns away from the mount, take his back: hooks in, arm across his neck. Four points. Press {up}.", want: ["up"], ok: "You have his back." },
      { say: "On top in his guard, he will try to sweep you over. This low rumble means a sweep is coming. Post your hand and keep your base: press {down}.", sound: "cue_rumble", want: ["down"], ok: "Good base. He could not sweep you.", wrong: "A sweep: keep your base with {down}." },
      { say: "From the bottom, in your own guard, you can sweep him too, and come up on top for two points. Press {up}.", want: ["up"], ok: "Sweep! You are on top." },
      { say: "During a match, {status} tells you the position, the points and the time. Press {status}.", want: ["status"], ok: "In a match, you would hear it all now." },
      { say: "That is the map of jiu-jitsu: guard, side control, mount, and the back. Next lesson: escapes.", done: true }
    ] },
    { id: "j2", name: "Escapes", steps: [
      { say: "When he is on top, you escape by moving your hips. This sliding sound, from your left, is a guard pass coming. Frame with your arm and shrimp toward it: press {left}.", sound: "cue_slide", pan: -0.85, want: ["left"], ok: "You kept your guard.", wrong: "A pass from your left: {left}." },
      { say: "Now from your right. Press {right}.", sound: "cue_slide", pan: 0.85, want: ["right"], ok: "Good hips.", wrong: "A pass from your right: {right}." },
      { say: "If he pins you in side control, shrimp away and put your guard back: press {lr}.", want: ["left", "right"], ok: "Guard recovered." },
      { say: "If he mounts you, bridge: drive your hips up hard and roll him over. Press {down}.", want: ["down"], ok: "Bridge and roll! You are on top now." },
      { say: "If he takes your back, turn in toward him and face him again. Press {lr}.", want: ["left", "right"], ok: "You turned in. Safe." },
      { say: "Now six moves, mixed: passes from either side, and sweeps. Listen, and answer each one.", practice: 6, kinds: ["passL", "passR", "sweep"] },
      { say: "Good escapes win matches. Next lesson: submissions, and the tap.", done: true }
    ] },
    { id: "j3", name: "Submissions and the tap", steps: [
      { say: "A submission is a joint lock or a choke. When it is tight, he taps out, and you win. From your guard, the armbar: hold his arm and lift your hips. Press {armbar}.", want: ["armbar"], ok: "Armbar." },
      { say: "The triangle choke, also from your guard: your legs lock around his neck and one arm. Press {triangle}.", want: ["triangle"], ok: "Triangle." },
      { say: "The kimura: you turn his arm up behind his back. It works from your guard or from side control. Press {kimura}.", want: ["kimura"], ok: "Kimura." },
      { say: "From his back, the rear-naked choke. Press {choke}.", want: ["choke"], ok: "Rear-naked choke." },
      { say: "A submission takes a moment to lock in. Listen: the tone rises as you squeeze. Press {finish} at the very top to finish it.", wind: true, want: ["finish"], ok: "He taps! Well done." },
      { say: "When he tries a submission on you, you hear this squeezing creak. Escape at once: pull your arm out, or posture up. Press {up}.", sound: "cue_squeeze", want: ["up"], ok: "You escaped.", wrong: "A submission: escape with {up}." },
      { say: "If you are caught and cannot escape, tap out: tap him or the mat. There is no shame in tapping. It is how we train safely, every day. Press {tap}.", want: ["tap"], ok: "Good. You live to roll again." },
      { say: "Last, six moves, mixed, with submissions. Answer each one.", practice: 6, kinds: ["passL", "passR", "sweep", "sub"] },
      { say: "Now you are ready to roll. Win matches to earn stripes and new belts.", done: true }
    ] }
  ]
};
var DEFAULT_KINDS = { karate: ["high", "mid", "front", "round", "low"], jiujitsu: ["passL", "passR", "sweep", "sub"] };

// ---- Drills ------------------------------------------------------------------------------------------------
var DRILLS = {
  karate: [
    { id: "pads", name: "Kicks on the pads", about: "Sensei calls a technique. Do it fast: {punch} punch, {front} front kick, {side} side kick, {round} roundhouse kick." },
    { id: "blocks", name: "Blocking drill", about: "Sensei strikes at you, faster and faster. Block each one: {blockHigh} high, {blockMid} middle, {blockLow} low." }
  ],
  jiujitsu: [
    { id: "shrimp", name: "Shrimping on the beat", about: "Slide your hips from side to side. Each slide comes from the left or the right: press {left} or {right} to match it, on the beat." },
    { id: "squeeze", name: "Finishing the choke", about: "Squeeze the choke on the dummy as the tone rises, and press {finish} at the very top." }
  ]
};
var PAD_CALLS = [["Punch!", "punch"], ["Front kick!", "front"], ["Side kick!", "side"], ["Roundhouse!", "round"]];
function drillOf(art, id) { var l = DRILLS[art] || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
function lessonOf(art, id) { var l = LESSONS[art] || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }

// ---- A session: one lesson, drill, bout or match ------------------------------------------------------------
// kind: "lesson", "drill" or "bout" (a Jiu-Jitsu bout is a match). opts.arrows: fight with just the arrow keys.
function newSession(c, art, kind, id, opts) {
  opts = opts || {}; fix(c);
  var s = { c: c, art: art, kind: kind, id: id || "", arrows: !!opts.arrows, rng: K.makeRng(opts.seed || (Date.now() & 0x7fffffff) || 1),
    t: 0, over: false, phase: "intro", wait: 0, score: 0, tries: 0, good: 0, len: opts.len || (kind === "drill" ? 30 : art === "karate" ? 120 : 240), summary: "", result: null };
  s.title = kind === "lesson" ? ARTS[art].name + " lesson: " + lessonOf(art, id).name : kind === "drill" ? drillOf(art, id).name : ARTS[art].name + " " + ARTS[art].bout;
  return s;
}
function costsSession(kind) { return kind !== "lesson"; }
function start(s) { if (s.engine) return s.engine.start(s); return s.kind === "lesson" ? lessonStart(s) : s.kind === "drill" ? drillStart(s) : s.art === "karate" ? boutStart(s) : rollStart(s); }
function tick(s, dt, busy) { if (s.over) return []; if (s.engine) return s.engine.tick(s, dt, busy); return s.kind === "lesson" ? lessonTick(s, dt, busy) : s.kind === "drill" ? drillTick(s, dt) : s.art === "karate" ? boutTick(s, dt, busy) : rollTick(s, dt, busy); }
function key(s, a) {
  if (s.over) return [];
  if (s.engine) return s.engine.key(s, a);
  if (a === "status") return [sayEv(status(s), "help", true)].concat(s.kind === "lesson" ? lessonKey(s, a) : []);
  return s.kind === "lesson" ? lessonKey(s, a) : s.kind === "drill" ? drillKey(s, a) : s.art === "karate" ? boutKey(s, a) : rollKey(s, a);
}
// The arrows: blocks (Karate) or moves (Jiu-Jitsu). With "just the arrow keys" on, they also attack.
function arrow(s, dir) {
  if (s.over || !KARATE_BLOCK[dir]) return [];
  if (s.engine) return s.engine.arrow(s, dir);
  var cands = arrowChoices(s, dir);
  if (s.kind === "lesson") {
    var st = lessonStep(s);
    if (s.phase === "wait") {
      var list = s.stage === 1 ? st.then : st.want;
      for (var i = 0; i < cands.length; i++) if ((list || []).indexOf(cands[i]) >= 0) return lessonKey(s, cands[i]);
      // Just the arrows: any arrow goes on, or asks for the status, when that is what the step wants.
      if (s.arrows && s.stage === 0) { if (st.want.indexOf("space") >= 0) return lessonKey(s, "space"); if (st.want.indexOf("status") >= 0) return key(s, "status"); }
    }
    if (s.phase === "wind") return lessonKey(s, s.arrows ? "finish" : cands[0]);
    if (s.phase !== "wait" && s.phase !== "practice") return lessonKey(s, "space");
    return lessonKey(s, cands[0]);
  }
  if (s.kind === "drill") {
    if (s.phase === "intro") return drillKey(s, "space");
    if (s.id === "pads") return s.arrows ? drillKey(s, KARATE_ARROW[dir]) : [];
    if (s.id === "squeeze") return s.arrows ? drillKey(s, "finish") : [];
    return drillKey(s, cands[0]);
  }
  if (s.art === "karate") return boutKey(s, s.attack || !s.arrows ? KARATE_BLOCK[dir] : KARATE_ARROW[dir]);
  return rollArrow(s, dir);
}
function arrowChoices(s, dir) {
  if (s.art === "karate") return s.arrows ? [KARATE_BLOCK[dir], KARATE_ARROW[dir]] : [KARATE_BLOCK[dir]];
  var c = [dir];
  if (s.arrows && dir === "right") c = c.concat(SUBS);
  if (s.arrows && dir === "down") c.push("tap");
  return c;
}
function status(s) {
  if (s.engine) return s.engine.status(s);
  if (s.kind === "lesson") return s.title + ". Step " + (s.step + 1) + " of " + s.lesson.steps.length + ".";
  if (s.kind === "drill") return s.title + ". " + Math.max(0, Math.ceil(s.len - s.t)) + " seconds left. Score " + Math.round(s.score) + " of " + s.tries + ".";
  var left = Math.max(0, Math.round(s.len - s.clock)), time = Math.floor(left / 60) + " minutes " + (left % 60) + " seconds left.";
  if (s.art === "karate") return "You " + s.you + ", him " + s.them + ". First to " + s.goal + ". " + time;
  return "You are " + POS[s.pos].words + ". Points: you " + s.you + ", him " + s.them + ". " + time;
}
function keysFor(s) { return s && s.keys ? s.keys : KEYS; }
function buttons(s) {
  if (s.engine) return s.engine.buttons(s);
  var b = function (action, label) { return { action: action, label: label + " (" + keyName(s, action) + ")" }; };
  var list;
  if (s.art === "karate") list = [b("punch", "Punch"), b("front", "Front kick"), b("side", "Side kick"), b("round", "Roundhouse kick"),
    { action: "blockHigh", label: "High block (Up)" }, { action: "blockMid", label: "Middle block (Left or Right)" }, { action: "blockLow", label: "Low block (Down)" }];
  else list = [{ action: "up", label: "Pass, sweep or advance (Up)" }, { action: "down", label: "Base or bridge (Down)" }, { action: "left", label: "Frame and shrimp left (Left)" }, { action: "right", label: "Frame and shrimp right (Right)" },
    b("armbar", "Armbar"), b("triangle", "Triangle"), b("kimura", "Kimura"), b("choke", "Rear-naked choke"), b("tap", "Tap out")];
  list.push({ action: "space", label: (s.kind === "drill" && s.phase === "intro" ? "Begin" : s.art === "jiujitsu" ? "Go on, or finish" : "Go on") + " (Space)" });
  list.push(b("status", "Status"));
  if (s.kind === "lesson") list.push({ action: "repeat", label: "Repeat (R)" });
  return list;
}

// ---- Lessons --------------------------------------------------------------------------------------------------
function lessonStep(s) { return s.lesson.steps[s.step]; }
function lessonStart(s) { s.lesson = lessonOf(s.art, s.id); s.step = 0; s.good = 0; s.tries = 0; return lessonSay(s); }
function lessonSay(s) {
  var st = lessonStep(s), ev = [sayEv(fill(s, st.say), "trainer", true)];
  s.count = 0; s.stage = 0; s.phase = "listen"; s.wait = 0.6; s.wind = null; s.goodStep = 0;
  if (st.done) { s.over = true; ev.push(sndEv("bell", 0, 0.6)); lessonPassed(s); return ev; }
  if (st.practice) { s.practice = { left: st.practice, next: 0, att: null }; s.phase = "practice"; s.tries += st.practice; }
  return ev;
}
function lessonPassed(s) {
  if (s.passed) { s.passed(s); return; }
  var c = s.c, d = c.dojo[s.art], first = !d.lessons[s.id], k = ARTS[s.art].skill;
  d.lessons[s.id] = true; s.result = "passed";
  if (first) gainSkill(c, s.art, 2);
  s.summary = "Lesson passed: " + s.lesson.name + "." + (first ? " " + cap(k) + " goes up by 2, to " + c[k] + "." : "") + (s.tries ? " You answered " + s.good + " of " + s.tries + " strikes." : "") +
    (mmaOpen(c) && first ? " Mixed Martial Arts is open to you now." : "");
}
function windStep(s, dt, ev) {
  s.wind.t += dt; var band = Math.floor(Math.min(1, s.wind.t / s.wind.len) * 8);
  if (band !== s.wind.band) { s.wind.band = band; ev.push({ tone: band / 8 }); }
}
function windQuality(w) { return 1 - Math.abs(1 - w.t / w.len) * 3; }
function lessonTick(s, dt, busy) {
  var st = lessonStep(s), ev = [];
  s.t += dt;
  if (busy && s.phase !== "practice" && s.phase !== "wind") return ev;
  if (s.phase === "listen") { s.wait -= dt; if (s.wait <= 0) { s.phase = st.wind ? "wind" : "wait"; if (st.sound) ev.push(sndEv(st.sound, st.pan || 0, 1)); if (st.wind) s.wind = { t: 0, len: 1.8, band: -1 }; } return ev; }
  if (s.phase === "next") { s.wait -= dt; if (s.wait <= 0) { s.step++; return lessonSay(s); } return ev; }
  if (s.phase === "wind") {
    windStep(s, dt, ev);
    if (s.wind.t > s.wind.len + 0.5) { s.wind = null; s.phase = "listen"; s.wait = 2.5; ev.push(sndEv("whiff", 0, 0.5), sayEv("Too late: he slipped out. Again. Press at the very top of the tone.", "trainer", true)); }
    return ev;
  }
  if (s.phase === "practice") {
    var p = s.practice, A;
    if (busy && !p.att) return ev;
    if (!p.att && s.t >= p.next) {
      if (p.left <= 0) { s.phase = "next"; s.wait = 0.3; return [sayEv("You answered " + s.goodStep + " of " + st.practice + ". " + (s.goodStep >= st.practice * 0.6 ? "Excellent!" : "Keep at it in the drills."), "trainer")]; }
      var kind = pick(s.rng, st.kinds || DEFAULT_KINDS[s.art]); A = ATTACKS[s.art][kind];
      var pan = A.pan !== undefined ? A.pan : A.side ? pick(s.rng, [-0.8, 0.8]) : 0;
      p.att = { kind: kind, at: s.t + 1.4, done: false }; p.left--;
      return [sndEv(A.cue, pan, 1)];
    }
    if (p.att && s.t > p.att.at + 0.25) {
      var a = p.att; p.att = null; p.next = s.t + 1.6; A = ATTACKS[s.art][a.kind];
      if (!a.done) return [sndEv("hit_body", 0, 0.6), sayEv("Too late. That was " + fill(s, A.word) + ".", "trainer", true)];
    }
  }
  return ev;
}
var LESSON_ACTIONS = /^(punch|front|side|round|blockHigh|blockMid|blockLow|up|down|left|right|armbar|triangle|kimura|choke|tap|space|status|finish)$/;
function isAction(s, a) { return s.names ? a in s.names : LESSON_ACTIONS.test(a); }
function lessonKey(s, a) {
  var st = lessonStep(s), ev = [];
  if (a === "repeat") { if (s.phase === "practice" || s.phase === "next") return ev; s.phase = "listen"; s.wait = 0.4; s.wind = null; return [sayEv(fill(s, st.say), "trainer", true)]; }
  if (s.phase === "practice") {
    var p = s.practice; if (!p.att || p.att.done) return ev;
    var A = ATTACKS[s.art][p.att.kind]; p.att.done = true;
    if (A.right.indexOf(a) >= 0) { s.good++; s.goodStep++; return [sndEv(A.ok || (s.art === "karate" ? "block" : "whiff"), 0, 0.8), sayEv("Good!", "trainer", true)]; }
    return [sndEv("hit_body", 0, 0.7), sayEv("Not that. That was " + fill(s, A.word) + ".", "trainer", true)];
  }
  if (s.phase === "wind") {
    if (a !== "finish" && a !== "space" && SUBS.indexOf(a) < 0) return ev;
    var q = windQuality(s.wind), early = s.wind.t < s.wind.len * 0.8; s.wind = null;
    if (q > 0.75) { s.phase = "next"; s.wait = 0.4; return [sndEv("tap", 0, 0.9), sayEv(st.ok, "trainer", true)]; }
    s.phase = "listen"; s.wait = 2.5;
    return [sndEv("whiff", 0, 0.5), sayEv(early ? "Too early: he is not locked in yet. Again. Wait for the very top of the tone." : "A little late. Again.", "trainer", true)];
  }
  if (s.phase !== "wait") return ev;
  if (s.stage === 1) {
    if (st.then.indexOf(a) >= 0) { s.phase = "next"; s.wait = 0.4; return [sndEv(st.snd2 || (KARATE_MOVES[a] ? KARATE_MOVES[a].snd : "hit_heavy"), 0, 0.9), sayEv(st.ok, "trainer", true)]; }
    if (isAction(s, a)) return [sayEv(st.next ? fill(s, st.next) : s.art === "karate" ? fill(s, "Now counter: {punch}, {front}, {side} or {round}.") : "Now finish it.", "trainer", true)];
    return ev;
  }
  if (st.want.indexOf(a) >= 0) {
    s.count++;
    var snd = st.snd ? sndEv(st.snd, 0, 0.9) : KARATE_MOVES[a] ? sndEv(KARATE_MOVES[a].snd === "kick" ? "kick" : "mitt", 0, 1) : /^block/.test(a) ? sndEv("block", 0, 0.9) : SUBS.indexOf(a) >= 0 || a === "tap" ? sndEv("tap", 0, 0.7)
      : /^(up|down|left|right)$/.test(a) ? sndEv("mat", 0, 0.7) : sndEv("click", 0, 0.6);
    if (st.then) { s.stage = 1; return [snd]; }
    s.phase = "next"; s.wait = 0.4;
    return st.ok ? [snd, sayEv(st.ok, "trainer", true)] : [snd];
  }
  if (isAction(s, a)) return [sndEv("trip", 0, 0.3), sayEv(fill(s, st.wrong || "Not quite. Listen again: press R to repeat."), "trainer", true)];
  return ev;
}

// ---- Drills -----------------------------------------------------------------------------------------------------
function drillStart(s) {
  var D = drillOf(s.art, s.id); s.phase = "intro"; s.beat = s.id === "shrimp" ? 0.95 : s.id === "blocks" ? 1.9 : 0; s.next = 0; s.side = -1;
  return [sayEv(D.name + ". " + fill(s, D.about) + " Thirty seconds. Press " + (s.arrows ? "any arrow or Space" : "Space") + " to begin.", "trainer")];
}
function drillTick(s, dt) {
  var ev = [], r = s.rng;
  if (s.phase === "intro") return ev;
  s.t += dt;
  if (s.t >= s.len) return drillEnd(s);
  if (s.id === "pads") {
    if (!s.call && s.t >= s.next) { s.call = pick(r, PAD_CALLS); s.callAt = s.t; s.tries++; ev.push(sayEv(s.call[0], "trainer", true)); }
    if (s.call && s.t - s.callAt > 2.4) { s.call = null; s.next = s.t + 0.6; ev.push(sndEv("whiff", 0, 0.4)); }
  } else if (s.id === "blocks") {
    if (!s.att && s.t >= s.next) {
      var kind = pick(r, DEFAULT_KINDS.karate), A = ATTACKS.karate[kind];
      s.att = { kind: kind, at: s.t + Math.max(0.7, s.beat * 0.6), done: false }; s.tries++;
      ev.push(sndEv(A.cue, A.side ? pick(r, [-0.8, 0.8]) : 0, 1));
    }
    if (s.att && s.t > s.att.at) { if (!s.att.done) ev.push(sndEv("hit_body", 0, 0.6)); s.att = null; s.next = s.t + s.beat * 0.5; s.beat = Math.max(1.1, s.beat * 0.96); }
  } else if (s.id === "shrimp") {
    if (s.t >= s.next) { s.side = s.rng() < 0.7 ? -s.side : s.side; ev.push(sndEv("cue_slide", s.side * 0.85, 0.9)); s.cue = s.next; s.cueSide = s.side; s.next += s.beat; s.beat = Math.max(0.6, s.beat * 0.985); s.tries++; s.hit = false; }
  } else if (s.id === "squeeze") {
    if (!s.wind) { s.wind = { t: 0, len: 1.3 + r() * 0.7, band: -1 }; s.tries++; }
    windStep(s, dt, ev);
    if (s.wind.t > s.wind.len + 0.5) { s.wind = null; ev.push(sndEv("whiff", 0, 0.5)); }
  }
  return ev;
}
function drillKey(s, a) {
  var r = s.rng;
  if (s.phase === "intro") { if (a === "space" || a === "finish" || s.arrows) { s.phase = "go"; s.t = 0; s.next = 0.8; return [sndEv("bell", 0, 0.6)]; } return []; }
  if (s.id === "pads" && s.call) {
    if (a === s.call[1]) { var fast = s.t - s.callAt < 1.2; s.score += fast ? 1 : 0.5; s.call = null; s.next = s.t + 0.5 + r() * 0.6; return [sndEv(a === "punch" ? "mitt" : "kick", 0, 1)]; }
    if (KARATE_MOVES[a]) { var asked = s.call[0].replace("!", "").toLowerCase(); s.call = null; s.next = s.t + 0.8; return [sndEv("trip", 0, 0.4), sayEv("No: " + asked + ".", "trainer", true)]; }
  }
  if (s.id === "blocks" && s.att && !s.att.done && /^block/.test(a)) {
    s.att.done = true;
    if (ATTACKS.karate[s.att.kind].right.indexOf(a) >= 0) { s.score++; return [sndEv("block", 0, 0.9)]; }
    return [sndEv("hit_body", 0, 0.7)];
  }
  if (s.id === "shrimp" && (a === "left" || a === "right")) {
    var side = a === "left" ? -1 : 1;
    if (side === s.cueSide && Math.abs(s.t - s.cue) < 0.38 && !s.hit) { s.hit = true; s.score++; return [sndEv("mat", side * 0.5, 0.6)]; }
    return [sndEv("trip", 0, 0.5)];
  }
  if (s.id === "squeeze" && s.wind && (a === "finish" || a === "space" || a === "choke")) {
    var q = windQuality(s.wind); s.wind = null;
    if (q > 0.75) { s.score++; return [sndEv("tap", 0, 0.9)]; }
    return [sndEv("whiff", 0, 0.5)];
  }
  return [];
}
function drillEnd(s) {
  var c = s.c, D = drillOf(s.art, s.id), d = c.dojo[s.art], k = ARTS[s.art].skill;
  s.over = true;
  var pct = s.tries ? s.score / s.tries : 0, n = pct > 0.8 ? 3 : pct > 0.55 ? 2 : pct > 0.25 ? 1 : 0;
  if (c.gear.indexOf("coach") >= 0 && n) n++;
  gainSkill(c, s.art, n); c.energy = Math.max(0, c.energy - 1);
  d.drills[s.id] = Math.max(d.drills[s.id] || 0, Math.round(pct * 100)); s.result = "done";
  s.summary = D.name + ": " + Math.round(pct * 100) + " percent. " + (n ? cap(k) + " goes up by " + n + ", to " + c[k] + "." : "No gain this time.") + " Training sessions left before your next fight: " + c.energy + ".";
  return [sndEv("bell", 0, 0.6), sayEv(s.summary, "trainer")];
}

// ---- Opponents ----------------------------------------------------------------------------------------------------
function opponent(s) {
  var d = s.c.dojo[s.art], lvl = clamp(24 + d.belt * 13 + (s.rng() * 10 - 5), 15, 95);
  var o = K.newOpponent(s.rng, lvl, {});
  return { name: o.name, skill: Math.round(lvl), belt: clamp(d.belt + (s.rng() < 0.3 ? 1 : 0), 0, ARTS[s.art].belts.length - 1) };
}
function endBout(s, result, how) {
  var c = s.c, d = c.dojo[s.art], A = ARTS[s.art], k = A.skill, lines = [];
  s.over = true; s.result = result; s.how = how; s.attack = null; s.lock = null; s.mine = null;
  if (result === "you") {
    d.wins++; gainSkill(c, s.art, 2);
    if (d.belt < A.belts.length - 1) { d.stripes++; if (d.stripes >= A.stripes) { d.stripes = 0; d.belt++; lines.push("Promotion! You earn your " + beltName(s.art, d.belt) + " belt!"); } else lines.push("You earn a stripe on your belt: " + d.stripes + " of " + A.stripes + "."); }
  } else if (result === "them") { d.losses++; gainSkill(c, s.art, 1); } else { d.draws++; gainSkill(c, s.art, 1); }
  c.energy = Math.max(0, c.energy - 1);
  var head = result === "you" ? "You win" : result === "them" ? "You lose" : "A draw";
  s.summary = head + (how ? " by " + how : "") + ", " + s.you + " to " + s.them + ". " + lines.join(" ") + " " + cap(k) + " is " + c[k] + ". Training sessions left before your next fight: " + c.energy + ".";
  return [sndEv("bell_end", 0, 0.8), sayEv(s.summary, "ref")];
}

// ---- Karate point fighting ----------------------------------------------------------------------------------------
function boutStart(s) {
  s.opp = opponent(s); s.you = 0; s.them = 0; s.clock = 0; s.goal = 8; s.phase = "ready"; s.wait = 3; s.attack = null; s.next = 0; s.busyUntil = 0; s.counterUntil = 0;
  return [sndEv("bell", 0, 0.7), sayEv("Point fighting. You, " + rank(s.c, "karate").replace(/,.*/, "") + ", against " + s.opp.name + ", " + beltName("karate", s.opp.belt) + " belt. First to " + s.goal +
    " points, or the most points in " + Math.round(s.len / 60) + " minutes. Bow. Fight!", "ref", true)];
}
function boutTick(s, dt, busy) {
  var ev = [], r = s.rng, o = s.opp;
  s.t += dt;
  if (s.phase === "ready") { if (busy) return ev; s.wait -= dt; if (s.wait <= 0) { s.phase = "go"; s.next = s.t + 1.2 + r() * 2.2; } return ev; }
  s.clock += dt;
  if (s.clock >= s.len) return endBout(s, s.you > s.them ? "you" : s.them > s.you ? "them" : "draw", "points");
  if (!s.attack && s.t >= s.next) {
    var kind = pick(r, ["mid", "mid", "high", "front", "front", "round", "low"]), A = ATTACKS.karate[kind], win = s.counterBack ? 0.7 : clamp(1.15 - o.skill / 130, 0.6, 1.05);
    s.counterBack = false;
    s.attack = { kind: kind, at: s.t + win, pan: A.side ? pick(r, [-0.8, 0.8]) : 0 };
    ev.push(sndEv(A.cue, s.attack.pan, 1));
  }
  if (s.attack && s.t >= s.attack.at) {
    var a = s.attack, B = ATTACKS.karate[a.kind]; s.attack = null; s.next = s.t + 1 + r() * 1.2;
    return ev.concat(point(s, "them", B.pts, B.name));
  }
  return ev;
}
function point(s, who, pts, what) {
  var ev = [sndEv(who === "you" ? (/punch/.test(what) ? "hit_jab" : "kick") : (/punch/.test(what) ? "hit_head" : "kick"), who === "you" ? 0.3 : -0.3, 1)];
  if (who === "you") s.you += pts; else s.them += pts;
  ev.push(sayEv("Stop! " + (who === "you" ? "Your point: " : s.opp.name.split(" ")[0] + "'s point: ") + what + ", " + pts + (pts === 1 ? " point" : " points") + ". " + scoreWords(s) + ".", "ref", true));
  if (s.you >= s.goal || s.them >= s.goal) return ev.concat(endBout(s, s.you >= s.goal ? "you" : "them", "points"));
  s.phase = "ready"; s.wait = 1.8; s.attack = null;
  return ev;
}
function scoreWords(s) { return s.you === s.them ? s.you + " all" : (s.you > s.them ? "You lead " : "He leads ") + Math.max(s.you, s.them) + " to " + Math.min(s.you, s.them); }
function boutKey(s, a) {
  var r = s.rng, o = s.opp;
  if (s.phase === "ready") return [];
  if (/^block/.test(a)) {
    if (!s.attack || s.attack.tried) return [sndEv("whiff", 0, 0.25)];
    s.attack.tried = true;
    if (ATTACKS.karate[s.attack.kind].right.indexOf(a) >= 0) {
      s.attack = null; s.good++;
      if (r() < 0.2 + o.skill / 200) { s.next = s.t + 0.25; s.counterBack = true; s.counterUntil = 0; }   // he follows with a second strike
      else { s.next = s.t + 1.2 + r() * 1.6; s.counterUntil = s.t + 1.1; }
      return [sndEv("block", 0, 0.9)];
    }
    return [sndEv("trip", 0, 0.3)];
  }
  var M = KARATE_MOVES[a]; if (!M) return [];
  if (s.t < s.busyUntil) return [];
  s.busyUntil = s.t + M.time;
  var skill = a === "punch" ? (s.c.speed + s.c.kicks) / 2 : s.c.kicks;
  // A fighter who is waiting for you is hard to score on. Right after you block him, he is open.
  var countering = s.t < s.counterUntil, guard = clamp(0.72 + o.skill / 220 - skill / 230 + (a === "round" ? 0.08 : 0), 0.3, 0.92);
  if (countering) { guard *= clamp(0.55 + (o.skill - skill) / 250, 0.3, 0.8); s.counterUntil = 0; }
  if (s.attack && s.attack.at - s.t < 0.35) guard = Math.min(0.92, guard + 0.25);    // too late: he is already striking
  if (r() < guard) {
    // Blocked. Walking in on a fighter who is ready gets you caught: he times you with a punch.
    if (!countering && !s.attack && r() < 0.22 + o.skill / 260) return [sndEv("block", 0.2, 0.7)].concat(point(s, "them", 1, "a counter punch as you came in"));
    // Or he answers at once with a strike, which you must block.
    if (!s.attack && r() < 0.3 + o.skill / 250) { s.next = s.t + 0.15; s.counterBack = true; }
    return [sndEv("block", 0.2, 0.7)];
  }
  s.attack = null; s.next = s.t + 1.5;
  return point(s, "you", M.pts, M.name);
}

// ---- Jiu-Jitsu rolling ------------------------------------------------------------------------------------------
// Your position. "up" is your way forward from it; "esc" is your way out of a bad one; "his" is what he tries.
var POS = {
  guard: { words: "on your back, with him in your guard", up: { to: "inguard", pts: 2, name: "a sweep" }, subs: ["armbar", "triangle", "kimura"], his: ["passL", "passR", "passL", "passR"] },
  inguard: { words: "on top, inside his guard", up: { to: "side", pts: 3, name: "a guard pass" }, subs: [], his: ["sweep", "sweep", "sub"] },
  side: { words: "on top, in side control", up: { to: "mount", pts: 4, name: "the mount" }, subs: ["kimura"], his: ["sweep"] },
  mount: { words: "on top, in the mount", up: { to: "back", pts: 4, name: "his back" }, subs: ["armbar"], his: ["sweep"] },
  back: { words: "on his back, with your hooks in", subs: ["choke"], his: ["passL", "passR"] },
  sidebot: { words: "on the bottom, pinned in his side control", esc: { keys: ["left", "right"], to: "guard", name: "You shrimp out and put your guard back." }, subs: [], his: ["passL", "passR", "sub"] },
  mounted: { words: "on the bottom, and he has the mount", esc: { keys: ["down"], to: "inguard", name: "Bridge and roll! You come up on top." }, subs: [], his: ["passL", "passR", "sub"] },
  backbot: { words: "with him on your back", esc: { keys: ["left", "right"], to: "guard", name: "You turn in and face him." }, subs: [], his: ["sub", "sub"] }
};
// What his move does when it gets through: [your new position, his points, words].
var HIS_MOVES = {
  guard: { passL: ["sidebot", 3, "He passes your guard: three points."], passR: ["sidebot", 3, "He passes your guard: three points."] },
  inguard: { sweep: ["guard", 2, "He sweeps you over: two points."] },
  side: { sweep: ["guard", 0, "He escapes and gets his guard back."] },
  mount: { sweep: ["guard", 0, "He bridges and rolls you. You are on your back now."] },
  back: { passL: ["guard", 0, "He turns in and faces you."], passR: ["guard", 0, "He turns in and faces you."] },
  sidebot: { passL: ["mounted", 4, "He mounts you: four points."], passR: ["mounted", 4, "He mounts you: four points."] },
  mounted: { passL: ["backbot", 4, "He takes your back: four points."], passR: ["backbot", 4, "He takes your back: four points."] }
};
var HIS_SUBS = { inguard: ["armbar", "triangle"], sidebot: ["kimura"], mounted: ["armbar"], backbot: ["choke"] };
function rollStart(s) {
  s.opp = opponent(s); s.you = 0; s.them = 0; s.clock = 0; s.pos = "inguard"; s.phase = "ready"; s.wait = 3; s.attack = null; s.next = 0; s.busyUntil = 0; s.lock = null; s.mine = null;
  return [sndEv("bell", 0, 0.7), sayEv("A jiu-jitsu match. You, " + rank(s.c, "jiujitsu").replace(/,.*/, "") + ", against " + s.opp.name + ", " + beltName("jiujitsu", s.opp.belt) + " belt. " +
    Math.round(s.len / 60) + " minutes. Win by a tap, or on points. You start on top, inside his guard. Shake hands. Combat!", "ref", true)];
}
function rollTick(s, dt, busy) {
  var ev = [], r = s.rng, o = s.opp;
  s.t += dt;
  if (s.phase === "ready") { if (busy) return ev; s.wait -= dt; if (s.wait <= 0) { s.phase = "go"; s.next = s.t + 2 + r() * 1.5; } return ev; }
  s.clock += dt;
  if (s.lock) {
    s.lock.t += dt; var band = Math.floor(Math.min(1, s.lock.t / s.lock.len) * 8);
    if (band !== s.lock.band) { s.lock.band = band; ev.push({ tone: band / 8 }); }
    if (s.lock.t >= s.lock.len) { ev.push(sndEv("tap", 0, 0.9), sayEv("He has it locked. You tap.", "ref", true)); return ev.concat(endBout(s, "them", "submission, a " + SUB_NAMES[s.lock.name])); }
    return ev;
  }
  if (s.mine) {
    windStep(s.mine, dt, ev);
    if (s.mine.wind.t > s.mine.wind.len + 0.5) { s.mine = null; s.next = s.t + 1.5; ev.push(sndEv("whiff", 0, 0.5), sayEv("He slips out of it.", "pbp", true)); }
    return ev;
  }
  if (s.clock >= s.len) return endBout(s, s.you > s.them ? "you" : s.them > s.you ? "them" : "draw", "points");
  if (!s.attack && s.t >= s.next) {
    var kind = pick(r, POS[s.pos].his), A = ATTACKS.jiujitsu[kind], win = s.quick ? 0.8 : clamp(1.4 - o.skill / 160, 0.75, 1.3);
    s.quick = false;
    s.attack = { kind: kind, at: s.t + win };
    ev.push(sndEv(A.cue, A.pan || 0, 1));
  }
  if (s.attack && s.t >= s.attack.at) {
    var a = s.attack; s.attack = null; s.next = s.t + 1.4 + r() * 1.6 - o.skill / 150;
    if (a.kind === "sub") {
      var subs = HIS_SUBS[s.pos] || ["kimura"], name = pick(r, subs);
      s.lock = { name: name, t: 0, len: 2.4, band: -1, need: Math.round(5 + o.skill / 12), got: 0, last: -9 };
      return ev.concat([sndEv("cue_squeeze", 0, 1), sayEv("He locks in a " + SUB_NAMES[name] + "! Fight out of it: " + keyName(s, "up") + ", again and again, or tap with " + keyName(s, "tap") + ".", "pbp", true)]);
    }
    var m = (HIS_MOVES[s.pos] || {})[a.kind];
    if (m) { s.pos = m[0]; s.them += m[1]; ev.push(sndEv("mat", 0, 0.9), sayEv(m[2] + (m[1] ? " " + scoreWords(s) + "." : ""), "pbp", true)); }
  }
  return ev;
}
function rollArrow(s, dir) {
  if (s.phase === "ready") return rollKey(s, "space");
  if (s.lock) return rollKey(s, dir === "down" && s.arrows ? "tap" : dir === "up" ? "up" : "none");
  if (s.mine) return s.arrows ? rollKey(s, "finish") : [];
  if (!s.attack && s.arrows && dir === "right" && POS[s.pos].subs.length) return rollKey(s, POS[s.pos].subs[0]);
  return rollKey(s, dir);
}
function rollKey(s, a) {
  var r = s.rng, o = s.opp, g = s.c.grappling, P = POS[s.pos];
  if (s.phase === "ready") { if (a === "space") s.wait = Math.min(s.wait, 0.2); return []; }
  if (a === "tap") {
    if (!s.lock && !s.attack) return [sayEv("Tap only when you are caught.", "help", true)];
    return [sndEv("tap", 0, 0.9)].concat(endBout(s, "them", "submission (you tapped)"));
  }
  if (s.lock) {
    if (a !== "up" || s.t - s.lock.last < 0.18) return [];
    s.lock.last = s.t; s.lock.got += clamp(1 + (g - o.skill) / 60, 0.6, 1.5);
    if (s.lock.got >= s.lock.need) { s.lock = null; s.next = s.t + 2; return [sndEv("mat", 0, 0.8), sayEv("You fight out of it!", "pbp", true)]; }
    return [sndEv("cloth", 0, 0.5)];
  }
  if (s.mine) {
    if (a !== "finish" && a !== "space" && a !== s.mine.name) return [];
    var q = windQuality(s.mine.wind), name = s.mine.name, bonus = { back: 0.18, mount: 0.1, side: 0.05 }[s.pos] || 0; s.mine = null;
    var chance = q > 0.75 ? clamp(0.1 + (g - o.skill) / 110 + bonus, 0.05, 0.75) : 0.03;
    if (r() < chance) { s.good++; return [sndEv("tap", 0, 0.9), sayEv("He taps! A " + SUB_NAMES[name] + "!", "ref", true)].concat(endBout(s, "you", "submission, a " + SUB_NAMES[name])); }
    s.next = s.t + 1.5;
    // Going for a submission and missing it gives up position.
    var LOSE = { guard: ["sidebot", 3, " He passes your guard as you let go: three points."], mount: ["inguard", 0, " He escapes the mount."], back: ["guard", 0, " He turns in and faces you."], side: ["inguard", 0, " He gets his guard back."] };
    var lost = LOSE[s.pos] && r() < 0.4 ? LOSE[s.pos] : null;
    if (lost) { s.pos = lost[0]; s.them += lost[1]; }
    return [sndEv("whiff", 0, 0.5), sayEv((q > 0.75 ? "He fights out of the " + SUB_NAMES[name] + "." : "Not tight enough: finish at the very top of the tone. He gets out.") + (lost ? lost[2] : ""), "pbp", true)];
  }
  if (a === "finish" || a === "space") return [];
  if (s.attack && /^(up|down|left|right)$/.test(a)) {
    if (s.attack.tried) return [];
    s.attack.tried = true;
    // The right answer usually works; against a stronger man it sometimes is not enough.
    if (ATTACKS.jiujitsu[s.attack.kind].right.indexOf(a) >= 0 && r() < clamp(0.8 + (g - o.skill) / 150, 0.55, 0.97)) { s.attack = null; s.good++; s.next = s.t + 1.6 + r() * 1.5; return [sndEv("cloth", 0, 0.7), sayEv(pick(r, ["Stopped it.", "Good defense.", "Nothing doing."]), "pbp")]; }
    return [sndEv("trip", 0, 0.3)];
  }
  if (s.t < s.busyUntil) return [];
  if (SUBS.indexOf(a) >= 0) {
    if (P.subs.indexOf(a) < 0) return [sayEv(cap(SUB_NAMES[a]) + " does not work from here. You are " + P.words + "." + (P.subs.length ? " Try " + P.subs.map(function (x) { return SUB_NAMES[x] + " (" + keyName(s, x) + ")"; }).join(" or ") + "." : ""), "help", true)];
    s.busyUntil = s.t + 2.5; s.attack = null;
    s.mine = { name: a, wind: { t: 0, len: 1.5 + r() * 0.7, band: -1 } };
    return [sndEv("cloth", 0, 0.7), sayEv("You go for the " + SUB_NAMES[a] + ".", "pbp", true)];
  }
  if (a === "up" && P.up) {
    s.busyUntil = s.t + 1.2;
    if (r() < clamp(0.32 + (g - o.skill) / 120, 0.12, 0.8)) { s.pos = P.up.to; s.you += P.up.pts; s.next = Math.max(s.next, s.t + 1.8); return [sndEv("mat", 0, 0.9), sayEv(cap(P.up.name) + "! " + P.up.pts + " points. " + scoreWords(s) + ".", "pbp", true)]; }
    if (r() < 0.3) { s.next = s.t + 0.2; s.quick = true; }   // he answers at once
    return [sndEv("cloth", 0, 0.5), sayEv("He stops it.", "pbp")];
  }
  if (P.esc && P.esc.keys.indexOf(a) >= 0) {
    s.busyUntil = s.t + 1.2;
    if (r() < clamp(0.38 + (g - o.skill) / 120, 0.12, 0.8)) { s.pos = P.esc.to; s.next = Math.max(s.next, s.t + 1.8); return [sndEv("mat", 0, 0.8), sayEv(P.esc.name, "pbp", true)]; }
    return [sndEv("cloth", 0, 0.5), sayEv("Still stuck. Keep moving your hips.", "pbp")];
  }
  if (/^(up|down|left|right)$/.test(a)) return [sndEv("cloth", 0, 0.3)];
  return [];
}

// A whole bout or match played by a simple plan, for tests.
function autoPlay(s, plan) {
  var n = 0; start(s);
  while (!s.over && n++ < 200000) {
    tick(s, 0.05, false);
    if (s.phase === "ready" || s.phase === "intro") key(s, "space");
    plan(s, n);
  }
  return s;
}

return {
  ARTS: ARTS, LESSONS: LESSONS, DRILLS: DRILLS, ATTACKS: ATTACKS, POS: POS, KEYS: KEYS,
  fix: fix, rank: rank, beltName: beltName, profileLines: profileLines, tabText: tabText, lessonsPassed: lessonsPassed, mmaOpen: mmaOpen,
  plain: { start: lessonStart, tick: lessonTick, key: lessonKey, step: lessonStep }, keysFor: keysFor, windStep: windStep, windQuality: windQuality, SUB_NAMES: SUB_NAMES,
  newSession: newSession, costsSession: costsSession, start: start, tick: tick, key: key, arrow: arrow, status: status, buttons: buttons, keyName: keyName, autoPlay: autoPlay
};
})();
if (typeof module !== "undefined") module.exports = DOJO;
