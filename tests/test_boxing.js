// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Tests for the game rules (www/boxing.js). Run: node tests/test_boxing.js
"use strict";
const assert = require("assert"), KO = require("../www/boxing.js");
let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log("ok   " + name); } catch (e) { console.log("FAIL " + name + "\n" + e.stack); process.exitCode = 1; } }

test("a new career has opponents for every circuit, harder as you go", () => {
  const c = KO.newCareer("Test Kid", "orthodox", 5);
  assert.strictEqual(c.opponents.length, KO.CIRCUITS.reduce((n, ci) => n + ci.fights, 0));
  const avg = o => (o.power + o.speed + o.defense + o.chin) / 4;
  assert(avg(c.opponents[0]) < avg(c.opponents[c.opponents.length - 1]));
  assert.strictEqual(KO.nextOpponent(c), c.opponents[0]);
  assert(KO.profile(c).length === 5);
});
test("fights end the way boxing fights end, and good defense wins", () => {
  const out = { Rookie: [], Pro: [], Champion: [] };
  for (const lv of Object.keys(out)) for (let i = 0; i < 40; i++) {
    for (const skill of [0.9, 0.15]) {
      const c = KO.newCareer("Kid", "orthodox", 100 + i), opp = Object.assign({}, c.opponents[2], { quick: true });
      const f = KO.autoFight(c, opp, lv, 1000 + i * 7, skill);
      assert(f.over, "fight ended"); assert(["you", "them", "draw"].includes(f.result));
      out[lv].push({ skill, win: f.result === "you", how: f.how, rounds: f.round });
    }
  }
  for (const lv in out) {
    const good = out[lv].filter(x => x.skill > 0.5), poor = out[lv].filter(x => x.skill < 0.5);
    const gw = good.filter(x => x.win).length / good.length, pw = poor.filter(x => x.win).length / poor.length;
    const kos = out[lv].filter(x => /KO/.test(x.how)).length / out[lv].length, dec = out[lv].filter(x => /decision|draw/.test(x.how)).length / out[lv].length;
    console.log("     " + lv + ": good defense wins " + Math.round(gw * 100) + "%, poor defense wins " + Math.round(pw * 100) + "%, knockouts " + Math.round(kos * 100) + "%, decisions " + Math.round(dec * 100) + "%");
    assert(gw > pw + 0.2, lv + ": defense should matter");
    assert(kos > 0.05 && dec > 0.05, lv + ": both knockouts and decisions happen");
  }
});
test("a fight by hand: warning, slip, counter", () => {
  const c = KO.newCareer("Kid", "orthodox", 9), f = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 3 });
  KO.fightStart(f); f.phase = "prebell"; f.wait = 0; KO.fightTick(f, 0.01, false);
  assert.strictEqual(f.phase, "round");
  let ev = [];
  for (let i = 0; i < 400 && !f.attack; i++) ev = ev.concat(KO.fightTick(f, 0.02, false));
  assert(f.attack, "he throws a punch");
  assert(ev.some(e => /^cue_/.test(e.sound || "")), "a warning sound");
  assert(ev.some(e => e.who === "help"), "on Rookie, a spoken hint");
  const k = f.attack.kind, act = k === "jab" || k === "cross" ? "slipL" : k === "upper" ? "lean" : k === "body" ? "blockOn" : "duck";
  KO.fightKey(f, act);
  const hp = f.you.hp; while (f.attack) KO.fightTick(f, 0.02, false);
  if (act !== "blockOn") { assert.strictEqual(f.you.hp, hp, "dodged"); assert(f.t < f.you.counterUntil, "counter window open"); }
  const landedBefore = f.you.landed; KO.fightKey(f, "jab");
  assert(f.you.thrown >= 1); void landedBefore;
});
test("knocked down: press Space to beat the count", () => {
  const c = KO.newCareer("Kid", "orthodox", 9), f = KO.newFight(c, c.opponents[0], { level: "Pro", seed: 4 });
  KO.fightStart(f); f.phase = "prebell"; f.wait = 0; KO.fightTick(f, 0.01, false);
  f.you.hp = 1; f.attack = { kind: "cross", side: 0, at: f.t };
  KO.fightTick(f, 0.01, false);
  assert.strictEqual(f.phase, "down");
  for (let i = 0; i < 40; i++) { KO.fightKey(f, "space"); KO.fightTick(f, 0.1, false); if (f.phase !== "down") break; }
  assert.strictEqual(f.phase, "round", "back up");
  assert(f.you.hp > 10);
});
test("the career moves on after wins, with purses and belts", () => {
  const c = KO.newCareer("Kid", "orthodox", 11);
  for (let i = 0; i < 3; i++) {
    const f = KO.newFight(c, KO.nextOpponent(c), { level: "Rookie", seed: 50 + i }); KO.fightStart(f);
    f.phase = "round"; f.them.hp = 0; f.result = null;
    const ev = KO.fightKey(f, "status"); void ev;
    f.round = 1; f.over = false;
    // A knockout win.
    f.down = f.them; f.phase = "down"; f.count = 9; f.countNext = 0; f.them.s.chin = 0; f.them.kdTotal = 9;
    KO.fightTick(f, 0.01, false); KO.fightTick(f, 1.1, false);
    assert(f.over && f.result === "you", "won " + f.result);
  }
  assert.strictEqual(c.wins, 3); assert.strictEqual(c.kos, 3); assert.strictEqual(c.circuit, 1); assert(c.belts.length === 1 && c.money > 200);
});
test("gym drills: speed bag on the beat raises speed", () => {
  const c = KO.newCareer("Kid", "orthodox", 1), d = KO.newDrill(c, "speedbag", 2), before = c.speed;
  KO.drillStart(d); KO.drillKey(d, "space");
  while (!d.over) { const ev = KO.drillTick(d, 0.01, false); if (ev.some(e => e.sound === "bagtap")) { KO.drillTick(d, 0.03, false); KO.drillKey(d, "space"); } }
  assert(c.speed > before, "speed up"); assert.strictEqual(c.energy, 2);
});
test("gym drills: heavy bag, rope and mitts", () => {
  const c = KO.newCareer("Kid", "orthodox", 1);
  for (const id of ["heavybag", "rope", "mitts"]) {
    const d = KO.newDrill(c, id, 3); KO.drillStart(d); KO.drillKey(d, "space");
    let n = 0; while (!d.over && n++ < 10000) {
      const ev = KO.drillTick(d, 0.02, false);
      if (id === "heavybag" && d.wind && d.wind.t >= d.wind.len) KO.drillKey(d, "space");
      if (id === "rope" && ev.some(e => e.sound === "rope")) KO.drillKey(d, d.cueSide < 0 ? "slipL" : "slipR");
      if (id === "mitts" && d.call) KO.drillKey(d, d.call[1]);
    }
    assert(d.over && /percent/.test(d.summary), id); assert(!/^No gain/.test(d.summary.split(". ")[1]), id + ": " + d.summary);
  }
});
test("the shop and rest", () => {
  const c = KO.newCareer("Kid", "orthodox", 1); c.money = 500;
  assert.strictEqual(KO.buy(c, "gloves"), ""); assert.strictEqual(c.power, 46); assert.strictEqual(c.money, 100);
  assert(/costs/.test(KO.buy(c, "shoes"))); assert(/already/.test(KO.buy(c, "gloves")));
  c.energy = 0; KO.rest(c); assert.strictEqual(c.energy, 3);
});
test("buttons keep their number and place", () => {
  const c = KO.newCareer("Kid", "orthodox", 1), f = KO.newFight(c, c.opponents[0], {});
  const n = KO.fightButtons(f).length; f.phase = "down"; assert.strictEqual(KO.fightButtons(f).length, n);
});
test("the tutorial: every step waits for the right key, and the practice counts", () => {
  const c = KO.newCareer("Kid", "orthodox", 1), x = KO.newTutorial(c);
  let ev = KO.tutorialStart(x); assert(/Welcome to the gym/.test(ev[0].say));
  const answer = { jab: "jab", cross: "cross", hook: "hook", upper: "upper", body: "body" };
  let guard = 0, wrongSeen = false;
  while (!x.over && guard++ < 20000) {
    ev = KO.tutorialTick(x, 0.05, false);
    if (x.phase === "wait") {
      const s = KO.TUTORIAL[x.step];
      if (!wrongSeen && s.wrong) { const w = KO.tutorialKey(x, "jab"); wrongSeen = w.some(e => e.say === s.wrong); }
      for (let i = 0; i < (s.times || 1); i++) KO.tutorialKey(x, s.want[0]);
      if (s.then) KO.tutorialKey(x, s.then[0]);
    }
    if (x.phase === "practice" && x.practice.att && !x.practice.att.done && x.practice.att.at - x.t < 0.5) {
      const k = x.practice.att.kind; KO.tutorialKey(x, k === "jab" || k === "cross" ? "slipL" : k === "upper" ? "lean" : k === "body" ? "blockOn" : "duck");
    }
  }
  assert(x.over && c.tutorial === true, "finished"); assert(wrongSeen, "a wrong key gets a hint"); assert.strictEqual(x.good, 6, "made him miss all six");
});
test("arrows only: defense, punches, the uppercut, stepping in, and a whole fight", () => {
  const c = KO.newCareer("Kid", "orthodox", 21);
  // Each defense against its punch.
  const want = { jab: "left", cross: "right", hook: "down", hook2: "down", upper: "up", body: "down" };
  for (const kind of Object.keys(want)) {
    const f = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 5 }); KO.fightStart(f); f.phase = "round"; f.t = 1;
    f.attack = { kind, side: 0, at: f.t + 0.5, warnedAt: f.t }; const hp = f.you.hp;
    f.nextAttack = 99; while (f.attack && f.attack.at - f.t > 0.25) KO.fightTick(f, 0.02, false);
    KO.fightArrow(f, want[kind]); for (let i = 0; i < 60 && f.attack; i++) KO.fightTick(f, 0.02, false);
    if (kind === "body") assert(hp - f.you.hp < 2.5, "body shot blocked with Down");
    else assert.strictEqual(f.you.hp, hp, kind + " dodged with " + want[kind]);
  }
  // Punches, and Up twice for the uppercut.
  const f = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 6 }); KO.fightStart(f); f.phase = "round"; f.t = 1; f.nextAttack = 99;
  KO.fightArrow(f, "up"); assert.deepStrictEqual(f.you.last.slice(-1), ["jab"]);
  f.t += 0.3; f.you.busyUntil = 0; KO.fightArrow(f, "up"); assert.deepStrictEqual(f.you.last.slice(-1), ["upper"], "Up twice quickly is an uppercut");
  f.t += 1; f.you.busyUntil = 0; KO.fightArrow(f, "right"); assert.deepStrictEqual(f.you.last.slice(-1), ["cross"]);
  f.t += 1; f.you.busyUntil = 0; KO.fightArrow(f, "down"); assert.deepStrictEqual(f.you.last.slice(-1), ["body"]);
  // On Pro, out of range: you step in by yourself.
  const p = KO.newFight(c, c.opponents[0], { level: "Pro", seed: 7 }); KO.fightStart(p); p.phase = "round"; p.t = 1; p.distance = 2; p.nextAttack = 99;
  KO.fightArrow(p, "left"); assert(p.distance < 2, "stepped in");
  // A whole fight with only the arrows, by a careful player.
  const w = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 8, roundLen: 30 }); KO.fightStart(w);
  let last = 0;
  for (let i = 0; i < 200000 && !w.over; i++) {
    if (w.phase === "down" && w.down && w.down.mine) KO.fightArrow(w, "up");
    else if (w.attack && !w.you.def && w.attack.at - w.t < 0.3) KO.fightArrow(w, want[w.attack.kind]);
    else if (!w.attack && w.phase === "round" && w.t - last > 0.6) { last = w.t; KO.fightArrow(w, ["up", "right", "left", "down"][i % 4]); }
    KO.fightTick(w, 0.02, false);
  }
  assert(w.over, "the fight ended"); console.log("     arrows only: " + (w.result === "you" ? "won" : w.result === "them" ? "lost" : "a draw") + " by " + w.how + ", landed " + w.you.landed + " of " + w.you.thrown);
});
test("arrows only: the gym drills and the tutorial", () => {
  const c = KO.newCareer("Kid", "orthodox", 3);
  const d = KO.newDrill(c, "speedbag", 2), before = c.speed; KO.drillStart(d); KO.drillArrow(d, "up");
  while (!d.over) { const ev = KO.drillTick(d, 0.01, false); if (ev.some(e => e.sound === "bagtap")) { KO.drillTick(d, 0.03, false); KO.drillArrow(d, "down"); } }
  assert(c.speed > before, "speed bag with arrows");
  const m = KO.newDrill(c, "mitts", 4); KO.drillStart(m); KO.drillArrow(m, "up");
  const dir = { jab: "up", cross: "right", hook: "left", body: "down", duck: "down", slipL: "left", slipR: "right" };
  for (let i = 0; i < 4000 && !m.over; i++) { KO.drillTick(m, 0.02, false); if (m.call && m.t - m.callAt > 0.2 && m.call[1] !== "upper") KO.drillArrow(m, dir[m.call[1]]); else if (m.call && m.call[1] === "upper" && m.t - m.callAt > 0.2) { KO.drillArrow(m, "up"); m.t += 0.1; KO.drillArrow(m, "up"); } }
  assert(m.over && m.score >= 3, "mitts with arrows: " + m.score);
  const x = KO.newTutorial(KO.newCareer("Kid", "orthodox", 1)); KO.tutorialStart(x);
  const defense = { jab: "left", cross: "right", hook: "down", hook2: "down", upper: "up", body: "down" };
  for (let g = 0; !x.over && g < 20000; g++) {
    KO.tutorialTick(x, 0.05, false);
    if (x.phase === "wait") {
      const s = KO.TUTORIAL[x.step], fits = a => ({ jab: "up", lean: "up", forward: "up", cross: "right", slipR: "right", hook: "left", slipL: "left", body: "down", duck: "down", blockOn: "down", back: "down" })[a];
      for (let i = 0; i < (s.times || 1); i++) { const a = s.want.find(fits); if (a) KO.tutorialArrow(x, fits(a)); else KO.tutorialKey(x, s.want[0]); }
      if (s.then) { const a = s.then.find(fits); if (a) KO.tutorialArrow(x, fits(a)); else KO.tutorialKey(x, s.then[0]); }
    }
    if (x.phase === "practice" && x.practice.att && !x.practice.att.done && x.practice.att.at - x.t < 0.5) KO.tutorialArrow(x, defense[x.practice.att.kind]);
  }
  assert(x.over && x.good === 6, "the tutorial with arrows: made him miss " + x.good);
});
test("challenges: a goal met pays once, a goal missed pays nothing, and the record stays the same", () => {
  const c = KO.newCareer("Kid", "orthodox", 31), rec = KO.record(c);
  assert.strictEqual(KO.CHALLENGES.length, 12); assert.strictEqual(KO.challengeLines(c).length, 12);
  assert.strictEqual(KO.challengeOpponent("legend").name, KO.challengeOpponent("legend").name, "the same opponent each time");
  const win = id => { const f = KO.newFight(c, KO.challengeOpponent(id), { level: "Rookie", seed: 8, challenge: id }); KO.fightStart(f); f.phase = "down"; f.down = f.them; f.count = 9; f.countNext = 0; f.them.kdTotal = 9; f.them.s.chin = 0; KO.fightTick(f, 0.01, false); return f; };
  const money = c.money, power = c.power;
  let f = win("firstko"); assert(f.over && f.challengeMet, "knocked out: challenge met"); assert.strictEqual(c.money, money + 200); assert.strictEqual(c.power, power + 2);
  f = win("firstko"); assert(f.challengeMet && c.money === money + 200, "no second reward");
  f = win("jabmaster"); assert(!f.challengeMet && /Jabs landed: 0 of 20/.test(f.summary), "goal not met: " + f.summary);
  assert.strictEqual(KO.record(c), rec, "challenges do not count on the record");
  assert.strictEqual(KO.challengesDone(c), 1); assert(/done/.test(KO.challengeLines(c)[0].label));
  const g = KO.newFight(c, KO.challengeOpponent("comeback"), { challenge: "comeback" }); assert.strictEqual(g.you.hp, 55, "Comeback starts hurt"); assert.strictEqual(g.rounds, 3);
  assert.strictEqual(KO.newFight(c, KO.challengeOpponent("speed"), { challenge: "speed", roundLen: 60 }).roundLen, 180);
  g.phase = "round"; assert(/Challenge: Win/.test(KO.fightStatus(g)), "S tells the goal");
  assert(KO.fixCareer({ opponents: [], power: 40 }).challenges, "old saves get a challenge list");
});
test("punches: every landing, block and miss sound exists, in three versions, and they vary", () => {
  const SK = require("../www/sounds.js");
  for (const n of ["hit_jab", "hit_head", "hit_heavy", "hit_body", "block", "whiff"]) for (const v of ["", "_2", "_3"]) assert(SK.SOUND_NAMES.includes(n + v), n + v);
  const c = KO.newCareer("Kid", "orthodox", 2), f = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 12 }); KO.fightStart(f); f.phase = "round"; f.t = 1; f.nextAttack = 999;
  const heard = new Set();
  for (let i = 0; i < 300; i++) { f.t += 1; f.you.busyUntil = 0; f.you.stam = 100; f.them.hp = 100; for (const e of KO.fightKey(f, i % 2 ? "jab" : "body")) if (e.sound) heard.add(e.sound); }
  for (const s of heard) assert(SK.SOUND_NAMES.includes(s), "a sound the game knows: " + s);
  assert(heard.has("hit_jab") && heard.has("hit_body"), "jabs and body shots have their own sounds");
  assert([...heard].some(s => /_[23]$/.test(s)), "the versions are used");
});
test("real recordings: every one is in www/sounds as uncompressed 24-bit, 48,000 Hz stereo WAV, with a backup", () => {
  const SK = require("../www/sounds.js"), fs = require("fs"), path = require("path");
  assert(SK.RECORDED.length >= 19);
  for (const n of SK.RECORDED) {
    const b = fs.readFileSync(path.join(__dirname, "..", "www", "sounds", n + ".wav"));
    assert.strictEqual(b.toString("ascii", 0, 4) + b.toString("ascii", 8, 12), "RIFFWAVE", n);
    assert.deepStrictEqual([b.readUInt16LE(20), b.readUInt16LE(22), b.readUInt32LE(24), b.readUInt16LE(34)], [1, 2, 48000, 24], n + ": PCM, stereo, 48,000 Hz, 24-bit");
    assert(SK.SOUND_NAMES.includes(n), n + " has a backup made by the game");
  }
  assert(/CC0/.test(fs.readFileSync(path.join(__dirname, "..", "www", "sounds", "SOURCES.md"), "utf8")), "the sources are written down");
  // The end of a fight rings the three-strike bell, once.
  const c = KO.newCareer("Kid", "orthodox", 3), f = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 2 }); KO.fightStart(f);
  f.phase = "down"; f.down = f.them; f.count = 9; f.countNext = 0; f.them.kdTotal = 9; f.them.s.chin = 0;
  const ev = KO.fightTick(f, 0.01, false); assert.strictEqual(ev.filter(e => /^bell/.test(e.sound || "")).map(e => e.sound).join(), "bell_end");
});
test("fights last longer: the amateur circuit has four rounds", () => {
  assert.strictEqual(KO.CIRCUITS[0].rounds, 4);
});
test("dodge with the arrow keys only: Left/Right slip, Down ducks or blocks a body shot, Up leans back", () => {
  const c = KO.newCareer("Kid", "orthodox", 5), f = KO.newFight(c, c.opponents[0], { level: "Pro", seed: 9, dodgeArrows: true }); KO.fightStart(f);
  assert(f.dodgeArrows);
  const labels = KO.fightButtons(f).map(b => b.label).join("|");
  assert(/Lean back \(Up\)/.test(labels) && /Step in \(Page Up\)/.test(labels) && !/Shift|Space\)/.test(labels.replace("Get up! (Space, again and again)", "")), labels);
  assert.strictEqual(KO.fightButtons(KO.newFight(c, c.opponents[0], {})).length, KO.fightButtons(f).length, "same number of buttons");
  KO.fightDodge(f, "up"); assert.strictEqual(f.phase, "prebell", "outside a round an arrow does not dodge");
  f.phase = "round"; f.t = 5; f.nextAttack = 999;
  const at = kind => { f.you.def = null; f.you.block = false; f.you.recoverUntil = 0; f.attack = { kind, at: f.t + 0.5 }; };
  at("jab"); KO.fightDodge(f, "left"); assert.strictEqual(f.you.def, "slipL");
  at("cross"); KO.fightDodge(f, "right"); assert.strictEqual(f.you.def, "slipR");
  at("hook"); KO.fightDodge(f, "down"); assert.strictEqual(f.you.def, "duck");
  at("upper"); KO.fightDodge(f, "up"); assert.strictEqual(f.you.def, "lean");
  at("body"); KO.fightDodge(f, "down"); assert(f.you.block && !f.you.def, "Down blocks a body shot");
  // The tutorial says the arrow keys, and takes them.
  const x = KO.newTutorial(c, true); KO.tutorialStart(x);
  const lean = KO.TUTORIAL.findIndex(s => s.sound === "cue_upper"), body = KO.TUTORIAL.findIndex(s => s.sound === "cue_body");
  x.step = lean; let ev = KO.tutorialKey(x, "repeat"); assert(/Up arrow/.test(ev[0].say) && !/Shift/.test(ev[0].say), ev[0].say);
  x.phase = "wait"; KO.tutorialDodge(x, "up"); assert.strictEqual(x.phase, "next", "Up leans back in the tutorial");
  x.step = body; x.phase = "wait"; ev = KO.tutorialKey(x, "space"); assert.strictEqual(x.phase, "wait", "Space does not block"); assert(/Down arrow/.test(ev[1].say));
  KO.tutorialDodge(x, "down"); assert.strictEqual(x.phase, "next", "Down blocks the body shot");
  assert(KO.TUTORIAL.every(s => !s.sound || !/Shift|Space/.test((s.sayD || s.say) + " " + (s.wrongD || s.wrong || ""))), "no defense step tells you to use Shift or Space");
  assert(KO.tutorialButtons(x).every(b => !/Shift/.test(b.label)));
  // A whole fight dodging only with the arrows, punching with the letters.
  const g = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 21, dodgeArrows: true, rounds: 2, roundLen: 30 }); KO.fightStart(g);
  let dodged = 0, n = 0;
  while (!g.over && n++ < 100000) {
    KO.fightTick(g, 0.05, false);
    if (g.phase === "between" || g.phase === "prebell") g.wait = 0;
    if (g.phase === "down" && g.down && g.down.mine) KO.fightKey(g, "space");
    if (g.attack && !g.you.def && !g.you.block && g.attack.at - g.t < 0.3) { KO.fightDodge(g, { jab: "left", cross: "right", hook: "down", hook2: "down", upper: "up", body: "down" }[g.attack.kind]); if (g.you.def || g.you.block) dodged++; }
    if (n % 20 === 0) KO.fightKey(g, ["jab", "cross", "hook", "body"][n % 4]);
  }
  assert(g.over && dodged > 5, "fight over, dodged " + dodged);
});
console.log(passed + " tests passed" + (process.exitCode ? ", some FAILED" : ""));
