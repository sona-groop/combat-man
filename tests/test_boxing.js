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
  assert(KO.profile(c).length === 6);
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
  for (let i = 0; i < KO.CIRCUITS[0].fights; i++) {
    const f = KO.newFight(c, KO.nextOpponent(c), { level: "Rookie", seed: 50 + i }); KO.fightStart(f);
    f.phase = "round"; f.them.hp = 0; f.result = null;
    const ev = KO.fightKey(f, "status"); void ev;
    f.round = 1; f.over = false;
    // A knockout win.
    f.down = f.them; f.phase = "down"; f.count = 9; f.countNext = 0; f.them.s.chin = 0; f.them.kdTotal = 9;
    KO.fightTick(f, 0.01, false); KO.fightTick(f, 1.1, false);
    assert(f.over && f.result === "you", "won " + f.result);
  }
  assert.strictEqual(c.wins, 5); assert.strictEqual(c.kos, 5); assert.strictEqual(c.circuit, 1); assert(c.belts.length === 1 && c.money > 200);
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
  const c = KO.newCareer("Kid", "orthodox", 31), rec = KO.record(c); KO.setPrizes(false);
  assert.strictEqual(KO.CHALLENGES.length, 67); assert.strictEqual(KO.challengeLines(c).length, 67);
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
  assert(KO.fixCareer({ opponents: [], power: 40 }).challenges, "old saves get a challenge list"); KO.setPrizes(true);
});
test("punches: every landing, block and miss sound exists, in three versions, and they vary", () => {
  const SK = require("../www/sounds.js");
  for (const n of ["hit_jab", "hit_head", "hit_heavy", "hit_body", "block", "whiff"]) for (const v of ["", "_2", "_3"]) assert(SK.SOUND_NAMES.includes(n + v), n + v);
  const c = KO.newCareer("Kid", "orthodox", 2), f = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 12 }); KO.fightStart(f); f.phase = "round"; f.t = 1; f.nextAttack = 999;
  const heard = new Set();
  for (let i = 0; i < 300; i++) { f.t += 1; f.you.busyUntil = 0; f.you.stam = 100; f.them.hp = 100; for (const e of KO.fightKey(f, i % 2 ? "jab" : "body")) if (e.sound) heard.add(e.sound); }
  for (const s of heard) assert(SK.SOUND_NAMES.includes(s), "a sound the game knows: " + s);
  assert(heard.has("hit_jab") && heard.has("hit_body"), "jabs and body shots have their own sounds");
  assert([...heard].some(s => /_[2-6]$/.test(s)), "the versions are used");
});
test("real recordings: every one is in www/sounds as uncompressed 24-bit, 48,000 Hz stereo WAV, with a backup", () => {
  const SK = require("../www/sounds.js"), fs = require("fs"), path = require("path");
  assert(SK.RECORDED.length >= 72);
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
test("grunts, gasps and cheers: the right ones, never at sparring, and every version is a real sound", () => {
  const SK = require("../www/sounds.js");
  for (const n of Object.keys(SK.VERSIONS)) {
    const got = new Set(); for (let i = 0; i < SK.VERSIONS[n] * 2; i++) got.add(SK.version(n));
    assert.strictEqual(got.size, SK.VERSIONS[n], n); for (const v of got) assert(SK.RECORDED.includes(v), v);
    assert(n === "thud" || n === "mitt" || n === "bagtap" || SK.GUIDE[n], n + " is explained in Help");
  }
  assert.strictEqual(SK.version("cue_hook"), "cue_hook", "the warnings never change");
  const c = KO.newCareer("Kid", "orthodox", 3), heard = s => {
    const f = KO.newFight(c, c.opponents[0], { level: "Rookie", seed: 5, sparring: s }); KO.fightStart(f); f.phase = "round"; f.nextAttack = 1e9; const all = [];
    for (let i = 0; i < 200; i++) { f.t += 1; f.you.busyUntil = 0; f.you.stam = 100; f.them.hp = 100; all.push(...KO.fightKey(f, i % 2 ? "upper" : "body")); }
    f.them.hp = 0.01; f.them.s.chin = 0; for (let i = 0; i < 40 && f.phase === "round"; i++) { f.t += 1; f.you.busyUntil = 0; f.you.stam = 100; all.push(...KO.fightKey(f, "cross")); }
    return all;
  };
  const real = heard(false), spar = heard(true);
  assert(real.some(e => e.sound === "grunt") && !real.some(e => e.sound === "hurt"), "he grunts when you hit him, not you");
  assert(real.some(e => e.fan && e.sound === "cheer_big"), "a knockdown gets a roar");
  assert(!spar.some(e => e.fan), "nobody watches sparring");
  for (const e of real.filter(e => e.sound)) assert(SK.SOUND_NAMES.includes(e.sound), e.sound);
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
// ---- 1.7.0: many more challenges, career goals, trainer's challenges, title defenses, deleting a profile ----
// A boxer who knows the goal: which punches to throw, how to defend.
const PLAN={tenjabs:["jab"],jabmaster:["jab"],body:["body","jab"],righthand:["cross","jab"],hookcity:["hook","hook2"],uppercuts:["upper","jab"],onlyjabs:["jab"],downstairs:["body"],nojab:["cross","hook","hook2","body","upper"],peace:[],everything:["jab","cross","hook","upper","body"],mixitup:["jab","cross","hook","hook2","upper","body"],onetwothree:["jab","cross","jab"],fiveinrow:["jab","body"]};
const COMBO={onetwothree:3,fiveinrow:5};
function play(id,level,stat,skill,seed,roundLen){
  const c=KO.newCareer("Kid","orthodox",seed); for(const k of ["power","speed","stamina","defense","chin","footwork"]) c[k]=stat;
  const f=KO.newFight(c,KO.challengeOpponent(id),{level,seed,roundLen:roundLen||120,challenge:id}), r=KO.makeRng(seed+7); KO.fightStart(f);
  let n=0,i=0,left=0,nextP=0; const plan=PLAN[id]||["jab","jab","cross","hook","hook2","body","upper"];
  while(!f.over&&n++<400000){ KO.fightTick(f,0.05,false);
    if(f.phase==="between"||f.phase==="prebell"||f.phase==="decision") f.wait=0;
    if(f.phase==="down"&&f.down&&f.down.mine&&r()<0.5) KO.fightKey(f,"space");
    if(f.phase!=="round") continue;
    if(f.lift){ if(f.lift.by==="you"?f.lift.t/f.lift.len>=0.94:r()<0.25) KO.fightKey(f,"throw"); continue; }
    if(f.throws&&!f.attack&&f.distance===0&&f.t>f.liftWait&&f.you.stam>30&&id!=="letmego"){ KO.fightKey(f,"throw"); continue; }
    if(id==="slamdown"&&f.them.hp<14&&!f.attack) continue;   // nearly there: wait for the throw
    const a=f.attack;
    if(a&&a.at-f.t<0.25&&!f.you.def&&!a.seen){ a.seen=1; if(r()<skill){ const k=a.kind; let act=k==="jab"||k==="cross"?(r()<0.5?"slipL":"slipR"):k==="upper"?"lean":k==="body"?(id==="handsdown"?"slipL":"blockOn"):"duck"; if(id==="wall"&&f.stats.blocks<8)act="blockOn"; if(id==="decision"&&f.them.hp<40)act=act;
      KO.fightKey(f,act); if(act==="blockOn"){KO.fightTick(f,0.3,false);KO.fightKey(f,"blockOff");} } continue; }
    if(!plan.length||(a&&!COMBO[id])) continue;
    const counter=f.t<f.you.counterUntil;
    if(f.distance>0&&f.L.distance&&r()<0.3){KO.fightKey(f,"forward");continue;}
    if(id==='decision'&&f.them.hp<18) continue; if(left>0||counter||f.t>nextP){ if(f.you.stam<(id==="fresh"&&f.roundLen-f.clock<40?70:25)&&!counter&&!left) continue; if(COMBO[id]&&!left) left=COMBO[id]; const before=f.you.thrown; KO.fightKey(f,id==="bodystop"&&f.them.hp<25?"body":plan[i%plan.length]); if(f.you.thrown>before){i++; if(left)left--; nextP=f.t+0.35+r()*0.5;} } }
  return f; }
test("67 special fights in eleven groups, the first twelve with the opponents they always had", () => {
  assert.strictEqual(new Set(KO.CHALLENGES.map(x => x.id)).size, 67); assert.strictEqual(new Set(KO.CHALLENGES.map(x => x.name)).size, 67); assert.strictEqual(KO.GROUPS.length, 11);
  const ids = []; for (const g of KO.GROUPS) { const l = KO.challengeLines(KO.newCareer("Kid", "orthodox", 1), g.id); assert(l.length >= 5, g.id); l.forEach(x => ids.push(x.id)); }
  assert.deepStrictEqual(ids.slice().sort(), KO.CHALLENGES.map(x => x.id).sort(), "every one is in exactly one group");
  assert.strictEqual(KO.CHALLENGES.slice(0, 12).map(x => x.id + ":" + KO.challengeOpponent(x.id).name).join(), "firstko:Gio Torres,makemiss:Felix Novak,jabmaster:Hector Brooks,counter:Zeke Novak,body:Hector Lowe,untouchable:Marcus Santos,southpaw:Jamal Okoro,speed:Nate Duran,comeback:Emilio Moreno,chin:Tyrone Santos,storm:Sal Flynn,legend:Andre Reyes");
  for (const x of KO.CHALLENGES) { assert(x.name && /[.]$/.test(x.about) && x.money > 0 && x.rounds > 0, x.id); const f = KO.newFight(KO.newCareer("Kid", "orthodox", 1), KO.challengeOpponent(x.id), { challenge: x.id }); assert(typeof x.goal(f) === "boolean" && /[.]$/.test(x.left(f)), x.id + " tells how far you are"); assert(!f.bonus, "no trainer's challenge on top"); }
});
test("every special fight can be won, on every level, by a good player with some training", () => {
  const hard = [];
  for (const ch of KO.CHALLENGES) for (const [lv, base] of [["Rookie", 0], ["Pro", 5], ["Champion", 15]]) {
    const stat = (ch.opp.lvl >= 55 ? 70 : ch.opp.lvl > 40 ? 54 : 44) + base; let met = 0, tries = 0;
    while (!met && tries < 40) { tries++; if (ch.goal(play(ch.id, lv, stat, 0.9 + 0.09 * (tries > 10), 500 + tries * 13))) met = 1; }
    if (!met) hard.push(ch.id + " on " + lv);
  }
  assert.deepStrictEqual(hard, []);
});
const knockOut = f => { KO.fightStart(f); f.phase = "down"; f.down = f.them; f.count = 9; f.countNext = 0; f.them.kdTotal = 9; f.them.s.chin = 0; KO.fightTick(f, 0.01, false); assert(f.over && f.result === "you"); return f; };
test("achievements count by themselves and pay once", () => {
  const c = KO.newCareer("Kid", "orthodox", 77); assert.strictEqual(KO.goalNews(c), "", "nothing at the start"); assert(KO.GOALS.length >= 50); assert.strictEqual(new Set(KO.GOALS.map(g => g.id)).size, KO.GOALS.length); assert.strictEqual(new Set(KO.GOALS.map(g => g.name)).size, KO.GOALS.length);
  const f = knockOut(KO.newFight(c, KO.nextOpponent(c), { level: "Rookie", seed: 5 }));
  assert(c.goals.wins1 && c.goals.kos1 && c.goals.roundone1, "first win, first knockout, in round one"); assert(/achievements!/.test(f.summary), f.summary);
  const money = c.money; assert.strictEqual(KO.goalNews(c), ""); assert.strictEqual(c.money, money, "paid once");
  const l = KO.goalLines(c); assert.strictEqual(l.open.length + l.done.length, KO.GOALS.length); assert.strictEqual(l.done.length, KO.goalsDone(c));
  // Every goal can be reached.
  c.wins = 99; c.kos = 99; c.defenses = 99; c.bonusMet = 99; c.belts = KO.CIRCUITS.flatMap(x => x.belts || [x.belt]); c.tutorial = c.throwTutorial = true; ["power", "speed", "stamina", "defense", "chin", "footwork"].forEach(k => { c[k] = 95; }); KO.CHALLENGES.forEach(x => { c.challenges[x.id] = true; });
  for (let i = 0; i < 12; i++) c.history.push({ opp: "x", result: "you", how: "KO", round: 1 }); for (let i = 0; i < 4; i++) c.history.push({ opp: "x", result: "you", how: "split decision", round: 4 });
  ["landed", "jab", "cross", "hooks", "upper", "body", "counters", "misses", "blocks", "downs", "upright", "offfloor", "throws"].forEach(k => { c.totals[k] = 5000; });
  c.allWins = 500; c.quickWins = 99; KO.PRIZES.forEach(p => { c.prizes[p.id] = 1; }); ["speedbag", "heavybag", "rope", "mitts"].forEach(k => { c.drills[k] = 95; });
  KO.goalNews(c); assert(c.goals["everything" + (KO.GOALS.length - 1)], "the last one, when all the others are done"); assert.strictEqual(KO.statusName(c), "Legend"); assert.strictEqual(KO.goalLines(c).open.join("; "), ""); assert(c.power <= 99);
});
test("the achievements page: medals, points, ranks, kinds, and what is closest", () => {
  const c = KO.newCareer("Kid", "orthodox", 5); assert.strictEqual(KO.statusName(c), "Newcomer"); assert(/0 points\. Next: Local hero/.test(KO.achievementText(c)));
  assert.strictEqual(KO.categoryLines(c).length, KO.CATEGORIES.length); let n = 0; for (const k of KO.CATEGORIES) { const l = KO.goalLines(c, k.id); assert(l.open.length, k.id); n += l.open.length; } assert.strictEqual(n, KO.GOALS.length, "every one has a page");
  for (const w of ["bronze", "silver", "gold", "platinum"]) assert(KO.GOALS.some(g => KO.medal(g) === w), w);
  c.wins = 4; KO.goalNews(c); const near = KO.nearestGoals(c); assert.strictEqual(near.length, 3); assert(/Rising star.*You have 4/.test(near[0]), near[0]); assert(c.status > 0, "medals raise the status");
});
test("prizes: one for every win, none for a loss, no doubles, and robes to wear", () => {
  const seen = {}, c = KO.newCareer("Kid", "orthodox", 6); let kinds = { thing: 0, money: 0, session: 0, stat: 0 };
  for (let i = 0; i < 300; i++) { const before = KO.prizesWon(c), w = KO.rewards(c, KO.makeRng(i * 31 + 5), true, { career: i % 2 === 0, title: i % 50 === 0, stopped: i % 3 === 0, quick: i % 2 === 1 }); assert(/You win a prize: /.test(w.text) && w.ev.length === 1, w.text); assert(!/undefined|NaN/.test(w.text), w.text);
    if (KO.prizesWon(c) > before) kinds.thing++; else if (/prize: \$/.test(w.text)) kinds.money++; else if (/training session/.test(w.text)) kinds.session++; else if (/trainer/.test(w.text)) kinds.stat++; assert(c.energy <= 5); }
  assert.strictEqual(KO.prizesWon(c), KO.PRIZES.length, "all of them, in time"); assert(kinds.thing === KO.PRIZES.length && kinds.money && kinds.session && kinds.stat, JSON.stringify(kinds)); assert(/You have them all/.test(KO.prizeLines(c).text)); assert(c.allWins === 300 && c.quickWins === 150);
  const d = KO.newCareer("Kid", "orthodox", 7); assert.strictEqual(KO.rewards(d, KO.makeRng(1), false, {}).text, ""); assert(!d.allWins); assert(/No robe/.test(KO.wear(d, "goldrobe")), "you cannot wear what you do not have");
  d.prizes.goldrobe = 1; assert(/golden robe/.test(KO.wear(d, "goldrobe"))); const f = KO.newFight(d, KO.nextOpponent(d), { seed: 2 }); assert(KO.fightStart(f).some(e => /red corner, wearing a golden robe/.test(e.say || "")));
  let legends = 0; for (let i = 0; i < 40; i++) { const e = KO.newCareer("Kid", "orthodox", 8); KO.rewards(e, KO.makeRng(i + 1), true, { career: true, title: true }); const p = KO.PRIZES.find(x => e.prizes[x.id]); assert(p && p.rank !== "common", "a title brings a rare or legendary prize"); if (p.rank === "legendary") legends++; } assert(legends > 8);
});
test("every win pays money: the purse in the career, prize money everywhere else, and nothing for a loss", () => {
  for (let i = 0; i < 60; i++) for (const o of [{ quick: true }, {}, { stopped: true }]) { const c = KO.newCareer("Kid", "orthodox", 6), m = c.money, w = KO.rewards(c, KO.makeRng(i + 1), true, o), got = +(/You win \$(\d+) in prize money/.exec(w.text) || [])[1]; assert(got >= (o.stopped ? 150 : 100) && got <= (o.stopped ? 300 : 200), w.text); assert(c.money >= m + got); assert(new RegExp("have \\$" + (m + got) + " now").test(w.text), w.text); }
  const c = KO.newCareer("Kid", "orthodox", 6), m = c.money; KO.rewards(c, KO.makeRng(2), false, { quick: true }); assert.strictEqual(c.money, m, "a draw costs nothing");
  const f = knockOut(KO.newFight(c, KO.nextOpponent(c), { seed: 5 })); assert(/Your purse: \$/.test(f.summary) && !/in prize money/.test(f.summary) && c.money > m);
});
const lose = f => { KO.fightStart(f); f.phase = "down"; f.down = f.you; f.count = 9; f.countNext = 0; KO.fightTick(f, 0.01, false); assert(f.over && f.result === "them"); return f; };
test("a loss costs money and status, in every kind of fight, and never more than you have", () => {
  const c = KO.newCareer("Kid", "orthodox", 6); KO.fightStart(KO.newFight(c, KO.nextOpponent(c), {})); c.money = 1000; c.status = 45;
  let f = lose(KO.newFight(c, KO.nextOpponent(c), { seed: 5 })); assert.strictEqual(c.money, 960, f.summary); assert.strictEqual(c.status, 25); assert(/The winner takes the purse/.test(f.summary) && /costs you \$40\. You have \$960 left/.test(f.rewards) && /lose 20 status points, and drop from Local hero to Newcomer/.test(f.rewards), f.summary); assert(!/You win a prize/.test(f.summary));
  const q = KO.newFight(c, KO.newOpponent(KO.makeRng(1), 30, {}), { rounds: 4 }); q.quick = true; lose(q); assert(c.money <= 910 && c.money >= 860); assert.strictEqual(c.status, 20);
  const m = c.money; lose(KO.newFight(c, KO.challengeOpponent("firstko"), { challenge: "firstko", seed: 1 })); assert(c.money < m && c.status === 15);
  c.money = 10; c.status = 3; f = lose(KO.newFight(c, KO.nextOpponent(c), { seed: 6 })); assert(c.money === 0 && c.status === 0 && /lose 3 status points/.test(f.rewards)); f = lose(KO.newFight(c, KO.nextOpponent(c), { seed: 7 })); assert(c.money === 0 && /no money left to lose/.test(f.rewards) && /no status left to lose/.test(f.rewards));
  c.money = 500; c.status = 50; KO.rewards(c, KO.makeRng(3), false, {}); assert(c.money === 500 && c.status === 50, "a draw costs nothing");
  const s = KO.newFight(c, KO.challengeOpponent("jabmaster"), { challenge: "jabmaster", seed: 1 }); s.stats.landed.jab = 20; s.scores = [[[9, 10], [9, 10]], [[9, 10], [9, 10]], [[9, 10], [9, 10]]]; KO.fightStart(s); s.phase = "decision"; s.wait = 0; const before = c.money; KO.fightTick(s, 0.01, false); assert(s.over && s.result === "them" && s.challengeMet && c.money === before + 300 && !/costs you/.test(s.summary), "a challenge met without winning costs nothing: " + s.summary);
  const old = JSON.parse(JSON.stringify(c)); delete old.status; assert.strictEqual(KO.fixCareer(old).status, 0);
});
test("a win raises the status", () => { const c = KO.newCareer("Kid", "orthodox", 6); c.status = 30; const w = KO.rewards(c, KO.makeRng(4), true, { career: true }); assert(c.status >= 50 && /Your status goes up by 20, and you are a Local hero now!/.test(w.text), w.text); });
test("prizes come at the end of real fights: career, quick and special", () => {
  const c = KO.newCareer("Kid", "orthodox", 9), end = f => { const ev = KO.fightTick(f, 0, false); return ev; }; void end;
  const f = knockOut(KO.newFight(c, KO.nextOpponent(c), { seed: 5 })); assert(/You win a prize/.test(f.summary) && /Achievement|achievements/.test(f.rewards)); assert.strictEqual(c.allWins, 1);
  const q = KO.newFight(c, KO.newOpponent(KO.makeRng(1), 30, {}), { rounds: 4 }); q.quick = true; knockOut(q); assert(/You win a prize/.test(q.rewards) && c.quickWins === 1);
  knockOut(KO.newFight(c, KO.challengeOpponent("firstko"), { challenge: "firstko", seed: 1 })); assert.strictEqual(c.allWins, 3);
});
test("a career fight counts its punches; quick fights, sparring and special fights do not", () => {
  const c = KO.newCareer("Kid", "orthodox", 78), f = KO.newFight(c, KO.nextOpponent(c), { level: "Rookie", seed: 6 }); KO.fightStart(f); f.phase = "round"; f.t = 1; f.nextAttack = 1e9;
  for (let i = 0; i < 80; i++) { f.t += 0.5; f.you.busyUntil = 0; f.you.stam = 100; f.them.hp = 100; KO.fightKey(f, ["jab", "cross", "body"][i % 3]); }
  const jabs = f.stats.landed.jab, all = f.you.landed; assert(jabs > 0 && f.stats.combos > 0 && f.stats.bestRun === all, "combinations and runs are counted");
  knockOut(f); assert.strictEqual(c.totals.jab, jabs); assert.strictEqual(c.totals.landed, all);
  const q = KO.newFight(c, KO.newOpponent(KO.makeRng(1), 30, {}), { rounds: 4 }); q.quick = true; assert(!q.bonus); q.you.landed = 50; knockOut(q); assert.strictEqual(c.totals.landed, all);
});
test("the trainer's challenge: told before the fight, paid when met, another one next time", () => {
  const c = KO.newCareer("Kid", "orthodox", 0); c.seed = 0; const t = KO.trainerGoal(c); assert.strictEqual(t.id, "jabs"); assert(KO.nextText(c).includes(t.about));
  const f = KO.newFight(c, KO.nextOpponent(c), { level: "Rookie", seed: 6 }); assert(KO.fightStart(f).some(e => /My challenge for you/.test(e.say || ""))); f.phase = "round"; assert(/trainer's challenge: Jabs landed: 0 of 10/.test(KO.fightStatus(f)));
  f.stats.landed.jab = 10; knockOut(f); assert(f.bonusMet && c.bonusMet === 1 && /\$38 extra!/.test(f.summary), f.summary); assert.notStrictEqual(KO.trainerGoal(c).id, "jabs");
  const g = KO.newFight(c, KO.nextOpponent(c), { level: "Rookie", seed: 6 }); knockOut(g); assert(!g.bonusMet && c.bonusMet === 1 && /was not met this time/.test(g.summary));
  assert.strictEqual(new Set(Array.from({ length: 13 }, (_, i) => KO.trainerGoal({ seed: 4, circuit: 0, history: Array(i) }).id)).size, 13, "all thirteen take turns");
});
test("after the world title, the champion defends it again and again", () => {
  const c = KO.newCareer("Kid", "orthodox", 80); let n = 0;
  while (!KO.careerOver(c)) { knockOut(KO.newFight(c, KO.nextOpponent(c), { seed: 3 })); assert(++n < 60); }
  assert.strictEqual(n, 46); assert.strictEqual(c.belts.length, 13);
  const o = KO.nextOpponent(c); assert(o && KO.nextOpponent(c) === o, "the same challenger until the fight"); assert(/world champion/.test(KO.nextText(c)));
  const f = KO.newFight(c, o, { seed: 4 }); assert.strictEqual(f.rounds, 12); knockOut(f); assert.strictEqual(c.defenses, 1); assert.strictEqual(c.belts.length, 13, "no second belt"); assert(/keep your world title/.test(f.summary)); assert.notStrictEqual(KO.nextOpponent(c).name, o.name);
  const back = KO.fixCareer(JSON.parse(JSON.stringify(c))); const again = KO.newFight(back, KO.nextOpponent(back), { seed: 9 }); assert(again.bonus, "still a career fight after saving and loading");
  for (let i = 0; i < 12; i++) knockOut(KO.newFight(back, KO.nextOpponent(back), { seed: 5 })); assert(back.defenses === 13 && back.goals.defenses10);
});
// A career as versions 1.2 to 1.6 saved it: four circuits, 11 boxers, the world title in fourth place.
function oldCareer() {
  const c = JSON.parse(JSON.stringify(KO.newCareer("Old", "orthodox", 3))), left = [3, 0, 3, 0, 3, 0, 0, 2, 0, 0], was = [0, 0, 1, 0, 2, 0, 0, 3]; c.version = 1;
  c.opponents = c.opponents.filter(o => left[o.circuit]-- > 0); c.opponents.forEach(o => { o.circuit = was[o.circuit]; }); return c;
}
test("an old career gets the new fights, keeps its boxers, and loses nothing", () => {
  for (const [at, fight, belts] of [[0, 0, 0], [0, 2, 0], [1, 1, 1], [2, 2, 2], [3, 0, 3], [3, 1, 3]]) {
    const c = oldCareer(); assert.strictEqual(c.opponents.length, 11); c.circuit = at; c.fightInCircuit = fight; c.belts = ["a", "b", "c"].slice(0, belts); if (at === 3) c.history.push({ opp: "x", result: "you", how: "KO", round: 1, circuit: 3 });
    const next = c.opponents.filter(o => o.circuit === at)[fight].name, d = KO.fixCareer(c); assert.strictEqual(d.version, 3); assert.strictEqual(KO.nextOpponent(d).name, next, "the same next opponent");
    assert.strictEqual(d.opponents.length, 46); KO.CIRCUITS.forEach((ci, i) => assert.strictEqual(d.opponents.filter(o => o.circuit === i).length, ci.fights)); assert.strictEqual(new Set(d.opponents.map(o => o.name)).size, 46, "nobody twice");
    if (at === 3) { assert.strictEqual(d.circuit, 7); assert.strictEqual(d.belts.length, 7); assert.strictEqual(d.history[0].circuit, 7); }
    const text = JSON.stringify(d); assert.strictEqual(JSON.stringify(KO.fixCareer(JSON.parse(text))), text, "only once"); let n = 0; while (!KO.careerOver(d)) { knockOut(KO.newFight(d, KO.nextOpponent(d), { seed: 3 })); assert(++n < 60); } assert.strictEqual(d.belts.length, 13); assert.strictEqual(new Set(d.belts).size, 13);
  }
});
// A career as versions 1.7 and 1.8 saved it: five circuits, 25 boxers.
function career18(at, fight) {
  const c = JSON.parse(JSON.stringify(KO.newCareer("Mid", "orthodox", 8))), was = [0, , 1, , 2, 3, , 4]; c.version = 2;
  c.opponents = c.opponents.filter(o => was[o.circuit] !== undefined); c.opponents.forEach(o => { o.circuit = was[o.circuit]; }); assert.strictEqual(c.opponents.length, 25);
  c.circuit = at; c.fightInCircuit = fight; c.belts = ["amateur circuit title", "regional circuit title", "national rankings title", "continental circuit title", "the world championship"].slice(0, at); c.wins = at * 5 + fight; return c;
}
test("a career from 1.8.0 gets the new fights and titles, and keeps its place and its next opponent", () => {
  for (const [at, fight, now] of [[0, 0, 0], [0, 4, 0], [1, 2, 2], [2, 5, 4], [3, 1, 5], [4, 3, 7]]) {
    const c = career18(at, fight), next = c.opponents.filter(o => o.circuit === at)[fight].name, d = KO.fixCareer(c);
    assert.strictEqual(d.circuit, now); assert.strictEqual(d.fightInCircuit, fight); assert.strictEqual(KO.nextOpponent(d).name, next, "the same next opponent"); assert.strictEqual(d.belts.length, now, "a belt for every circuit behind you"); assert.strictEqual(d.opponents.length, 46);
    const text = JSON.stringify(d); assert.strictEqual(JSON.stringify(KO.fixCareer(JSON.parse(text))), text, "only once");
    let n = 0; while (!KO.careerOver(d)) { knockOut(KO.newFight(d, KO.nextOpponent(d), { seed: 3 })); assert(++n < 60); } assert.strictEqual(new Set(d.belts).size, 13); assert(d.goals.world1 && d.goals.undisputed1 && d.goals.second1 && d.goals.belts13);
  }
  // The world champion keeps the title and the defenses, is not paid for it twice, and goes after the other belts.
  const c = career18(5, 0); c.defenses = 4; c.goals.belts5 = true; c.challenger = { name: "Old Challenger", circuit: 4 }; const d = KO.fixCareer(c);
  assert.strictEqual(d.circuit, 8); assert.strictEqual(d.defenses, 4); assert(d.belts.includes("the world championship") && d.belts.length === 8 && d.goals.world1); assert(/^Title fight, for the Golden Crown belt: /.test(KO.nextText(d)), KO.nextText(d)); assert(!/Champion of the world/.test(KO.goalNews(d)));
});
test("title fights: told before, announced in the ring, and a belt for the winner only", () => {
  const c = KO.newCareer("Kid", "orthodox", 21); assert.strictEqual(KO.titleAt(c), ""); assert(/^Fight [^,]+$/.test(KO.fightLabel(c)) && /^Next fight: /.test(KO.nextText(c))); assert(!KO.fightStart(KO.newFight(c, KO.nextOpponent(c), { seed: 1 })).some(e => /title fight/.test(e.say || "")));
  const seen = []; let n = 0;
  while (!KO.careerOver(c)) {
    const belt = KO.titleAt(c), had = c.belts.length, text = KO.nextText(c), f = KO.newFight(c, KO.nextOpponent(c), { seed: 3 }), intro = KO.fightStart(f).map(e => e.say || "").join(" ");
    assert.strictEqual(/title fight, for the /.test(intro), !!belt, intro); assert.strictEqual(/^Title fight, for the /.test(text), !!belt, text); assert.strictEqual(/, for the /.test(KO.fightLabel(c)), !!belt); assert(!/the the|undefined|NaN/.test(intro + text + KO.fightLabel(c)));
    if (/Knockout Cup/.test(text)) seen.push(text.match(/tournament, (the \w+), fight/)[1]);
    knockOut(f); assert.strictEqual(c.belts.length, had + (belt ? 1 : 0)); if (belt) { assert.strictEqual(c.belts[had], belt); assert(/You win the |champion of the world!|two weight classes!/.test(f.summary), f.summary); } assert(!/the the|undefined|NaN/.test(f.summary), f.summary); assert(++n < 60);
  }
  assert.deepStrictEqual(seen, ["the quarterfinal", "the semifinal", "the final"]); assert(/two weight classes, with 0 title defenses/.test(KO.nextText(c))); assert(/^Defend your title against /.test(KO.fightLabel(c)));
  // Losing a title fight costs no place and gives no belt: he is still next.
  const l = KO.newCareer("Kid", "orthodox", 22); l.fightInCircuit = 4; const o = KO.nextOpponent(l), f = KO.newFight(l, o, { seed: 5 }); KO.fightStart(f); f.phase = "down"; f.down = f.you; f.count = 9; f.countNext = 0; f.need = 99; KO.fightTick(f, 0.01, false); assert(f.over && f.result === "them"); assert(l.belts.length === 0 && KO.nextOpponent(l) === o && KO.titleAt(l) === "amateur circuit title");
});
// ---- Picking each other up, and throwing (1.7.0) ----
function inRound(opts, level) { const c = KO.newCareer("Kid", "orthodox", 3), f = KO.newFight(c, KO.newOpponent(KO.makeRng(4), 30, {}), Object.assign({ level: level || "Rookie", seed: 9, throws: true }, opts || {})); KO.fightStart(f); f.phase = "round"; f.t = 1; f.nextAttack = 1e9; f.distance = 0; return f; }
const saying = ev => ev.filter(e => e.say).map(e => e.say).join(" ");
function lift(f) { for (let i = 0; i < 200 && !f.lift; i++) { f.t += 1; f.liftWait = 0; f.you.busyUntil = 0; f.you.stam = 100; KO.fightKey(f, "throw"); } assert(f.lift && f.lift.by === "you", "picked up"); }
test("P picks him up, and the top of the tone slams him; early is weak, late he slips out", () => {
  let f = inRound(); lift(f); const tones = []; while (f.lift.t / f.lift.len < 0.97) KO.fightTick(f, 0.02, false).forEach(e => { if (e.tone !== undefined) tones.push(e.tone); }); assert(tones.length >= 7 && tones.every((x, i) => !i || x > tones[i - 1]), "a rising tone");
  let hp = f.them.hp, ev = KO.fightKey(f, "throw"); const big = hp - f.them.hp; assert(f.stats.throws === 1 && f.stats.slams === 1 && ev.some(e => e.sound === "thud"));
  assert(/Not yet/.test(saying((f.you.busyUntil = 0, KO.fightKey(f, "throw")))), "not again right away");
  f = inRound(); lift(f); hp = f.them.hp; ev = KO.fightKey(f, "space"); assert(big > 2 * (hp - f.them.hp) && f.stats.slams === 0 && /Not much of a throw/.test(saying(ev)));
  f = inRound(); lift(f); hp = f.them.hp; ev = []; for (let i = 0; i < 200 && f.lift; i++) ev = ev.concat(KO.fightTick(f, 0.05, false)); assert(!f.lift && f.stats.throws === 0 && f.them.hp === hp && /slips out/.test(saying(ev)));
  f = inRound(); lift(f); f.them.hp = 1; f.lift.t = f.lift.len; KO.fightKey(f, "throw"); assert(f.phase === "down" && f.stats.slamDowns === 1 && !f.lift, "a slam can knock him down");
  f = inRound({}, "Pro"); f.distance = 1; assert(/Get close first/.test(saying(KO.fightKey(f, "throw")))); f = inRound({ throws: false }); assert(/turned off in Settings/.test(saying(KO.fightKey(f, "throw"))) && !f.lift);
  const g = KO.newFight(KO.newCareer("Kid", "orthodox", 1), KO.challengeOpponent("onlyjabs"), { challenge: "onlyjabs", throws: true }); assert(!g.throws, "a special fight about punches has no throws"); assert(KO.newFight(KO.newCareer("Kid", "orthodox", 1), KO.challengeOpponent("firstlift"), { challenge: "firstlift", throws: false }).throws);
});
const grab = f => { f.attack = { kind: "grab", side: 0, at: f.t + 0.1, warnedAt: f.t }; };
test("he grabs: duck, or get loose before the top; blocking does not help", () => {
  const hit = act => { let caught = 0; for (let i = 0; i < 40; i++) { const f = inRound({ seed: i + 1 }); grab(f); if (act) KO.fightKey(f, act); KO.fightTick(f, 0.12, false); if (f.lift) caught++; } return caught; };
  assert.strictEqual(hit("duck"), 0); assert(hit(null) > 28); assert(hit("blockOn") > 28); assert(hit("slipL") > 5 && hit("slipL") < 32, "slipping only helps sometimes");
  const caught = (level) => { for (let i = 0; i < 50; i++) { const f = inRound({ seed: i + 1 }, level); grab(f); KO.fightTick(f, 0.12, false); if (f.lift) return f; } };
  for (const level of ["Rookie", "Pro", "Champion"]) { const f = caught(level); let n = 0; for (let i = 0; i < 400 && f.lift; i++) { if (i % 10 === 0) { KO.fightKey(f, "space"); n++; } KO.fightTick(f, 0.02, false); } assert(f.stats.looseFrom === 1 && !f.stats.tossed, level + ": five presses a second are enough: " + n); }
  const f = caught("Pro"), hp = f.you.hp; assert(/He has you in the air/.test(KO.fightStatus(f)) && /Get loose/.test(KO.fightButtons(f)[0].label)); let ev = []; for (let i = 0; i < 200 && f.lift; i++) ev = ev.concat(KO.fightTick(f, 0.05, false)); assert(f.stats.tossed === 1 && f.you.hp < hp && /throws you to the canvas/.test(saying(ev)));
});
test("both boxers throw in whole fights, everything said is clean, and nothing changes when throws are off", () => {
  let mine = 0, his = 0, wins = 0; for (let i = 0; i < 30; i++) for (const level of ["Pro", "Champion"]) { const c = KO.newCareer("Kid", "orthodox", i + 1), f = KO.autoFight(c, Object.assign(KO.newOpponent(KO.makeRng(i + 3), 50, {}), { circuit: 1 }), level, i + 5, 0.3, { throws: true }); mine += f.stats.throws; his += f.stats.tossed; wins += f.result === "you"; assert(f.over && !/undefined|NaN/.test(f.summary), f.summary); }
  assert(mine > 60 && his > 20, mine + " and " + his); assert(wins < 45, "throwing does not win every fight: " + wins);
  const f = KO.autoFight(KO.newCareer("Kid", "orthodox", 1), KO.newOpponent(KO.makeRng(3), 40, {}), "Pro", 5, 0.5); assert(!f.stats.throws && !f.stats.tossed);
});
test("throws with just the arrows, and with the dodge arrows", () => {
  let f = inRound(); for (let i = 0; i < 100 && !f.lift; i++) { f.t += 1; f.liftWait = 0; f.you.stam = 100; KO.fightArrow(f, "down"); f.t += 0.2; KO.fightArrow(f, "down"); } assert(f.lift, "Down twice picks him up"); f.lift.t = f.lift.len; KO.fightArrow(f, "left"); assert.strictEqual(f.stats.throws, 1, "any arrow slams");
  f = inRound(); f.t += 5; KO.fightArrow(f, "down"); f.t += 1; KO.fightArrow(f, "down"); assert(!f.lift && f.stats.thrown.body === 2, "slowly, it is two body shots");
  for (const how of ["fightArrow", "fightDodge"]) { f = inRound({ dodgeArrows: how === "fightDodge" }); grab(f); KO[how](f, "down"); KO.fightTick(f, 0.12, false); assert(!f.lift && f.stats.looseFrom === 1, how + ": Down ducks a grab"); f.lift = { by: "them", t: 0, len: 9, band: -1, got: 0, need: 4, last: -9 }; for (let i = 0; i < 20 && f.lift; i++) { KO[how](f, "up"); KO.fightTick(f, 0.15, false); } assert(!f.lift, how + ": arrows get you loose"); }
});
test("the throwing lesson, with the keys, the dodge arrows, and just the arrows", () => {
  for (const how of ["keys", "dodge", "arrows"]) {
    const c = KO.newCareer("Kid", "orthodox", 1), x = KO.newTutorial(c, how === "dodge", "throw", how === "arrows"); let text = saying(KO.tutorialStart(x)), n = 0;
    const DIR = { slipL: "left", slipR: "right", duck: "down", lean: "up", forward: "up", space: "up" };
    const press = a => { let ev; if (how === "arrows") { if (a === "throw") { KO.tutorialArrow(x, "down"); ev = KO.tutorialArrow(x, "down"); } else ev = KO.tutorialArrow(x, DIR[a]); } else if (how === "dodge" && a !== "forward" && a !== "space" && DIR[a]) ev = KO.tutorialDodge(x, DIR[a]); else ev = KO.tutorialKey(x, a); text += " " + saying(ev); };
    while (!x.over && n++ < 20000) { text += " " + saying(KO.tutorialTick(x, 0.05, false)); const s = x.steps[x.step];
      if (x.phase === "wait") for (let i = 0; i < (s.times || 1); i++) press(x.stage === 1 ? s.then[0] : s.want[0]); else if (x.phase === "wind" && x.wind.t / x.wind.len > 0.97) press("throw");
      else if (x.phase === "practice" && x.practice.att && !x.practice.att.done) { const k = x.practice.att.kind; press(k === "jab" ? "slipL" : k === "upper" ? "lean" : "duck"); } }
    assert(x.over && c.throwTutorial && !c.tutorial, how + " finished"); assert.strictEqual(x.good, 6, how); assert(!/Not quite|Not that|Too late: |Too late\. |Too early\. |undefined/.test(text), how + ": " + (text.match(/.{60}(Not quite|Not that|Too late: |Too late\. |Too early\. |undefined).{40}/) || [""])[0]);
    if (how === "arrows") assert(!/[Pp]ress (P|Space|Shift|Page)\b/.test(text), (text.match(/.{40}[Pp]ress (P|Space|Shift|Page)\b/) || [""])[0]); assert(KO.tutorialButtons(x).length === 8);
  }
  const x = KO.newTutorial(KO.newCareer("Kid", "orthodox", 1), false, "throw"); KO.tutorialStart(x); x.step = 2; x.phase = "wait"; assert(/Press P/.test(saying(KO.tutorialKey(x, "jab"))), "a wrong key gets a hint"); x.step = 3; x.phase = "wind"; x.wind = { t: 0.2, len: 1.8, band: -1 }; assert(/Too early/.test(saying(KO.tutorialKey(x, "throw"))) && x.phase === "listen", "too early, and it plays again");
});
test("quick fights: by strength, by style, a left-hander, or anyone", () => {
  const c = KO.newCareer("Kid", "orthodox", 1); assert.strictEqual(KO.QUICK.length, 9); for (const q of KO.QUICK) for (let i = 0; i < 5; i++) { const o = KO.quickOpponent(c, q.id, KO.makeRng(i + 1)); if (q.style) assert.strictEqual(o.style, q.style); if (q.stance) assert.strictEqual(o.stance, q.stance); const f = KO.newFight(c, o, { rounds: 4 }); assert(f.rounds === 4 && !f.bonus && f.venue); }
});
test("karate and jiu-jitsu are gone from every page and every word", () => {
  const all = KO.HELP_TEXT + JSON.stringify([KO.GOALS, KO.CATEGORIES, KO.CHALLENGES, KO.TUTORIAL]); assert(!/dojo|karate|jiu|mixed martial|\bcage\b|\bmma\b/i.test(all)); for (const f of ["www/app.js", "www/sounds.js", "www/draw.js", "www/index.html", "linux/main.js", "package.nix", "scripts/build-linux.sh"]) assert(!/dojo|karate|jiu|mmaPage|\bMMA\b|cageB|startCage|cue_shoot|SPORTS/i.test(require("fs").readFileSync(__dirname + "/../" + f, "utf8")), f);
  const c = KO.newCareer("Kid", "orthodox", 1); c.dojo = { karate: { belt: 3 } }; assert(KO.fixCareer(JSON.parse(JSON.stringify(c))) && KO.profile(c), "a save from the Dojo days still opens");
  // Mixed Martial Arts was taken out in 1.9.0: a save with a cage career, and medals from it, still opens, keeps its money and status, and the old medals are not counted.
  const m = KO.newCareer("Kid", "orthodox", 2); m.kicks = 40; m.grappling = 35; m.money = 5000; m.status = 200; m.mma = { wins: 3, kos: 1, belts: ["regional"], drills: { pads: 95 }, lessons: { m1: true }, history: [{ opp: "x", result: "you" }] }; m.goals = { cagewins1: true, sports2: true };
  const o = KO.fixCareer(JSON.parse(JSON.stringify(m))); assert(o); assert.strictEqual(KO.goalNews(o), "", "nothing is earned by opening it"); assert.strictEqual(KO.goalsDone(o), 0); assert.strictEqual(o.money, 5000); assert.strictEqual(o.status, 200); assert.deepStrictEqual(o.mma, m.mma, "the old data is left alone");
  assert(!/cage|kicks|grappling|undefined|NaN/i.test(KO.profile(o).join(" ") + KO.achievementText(o) + KO.deleteText(o) + KO.goalLines(o).open.join(" "))); knockOut(KO.newFight(o, KO.nextOpponent(o), { seed: 5 })); assert.strictEqual(o.wins, 1);
});
test("old saves and damaged saves are mended, and an old champion goes on", () => {
  const c = oldCareer(); for (const k of ["goals", "totals", "defenses", "bonusMet"]) delete c[k]; c.circuit = 4; c.wins = 11; c.kos = 3; c.belts = ["a", "b", "c", "d"]; c.challenges = { firstko: true };
  const d = KO.fixCareer(c); assert(d && KO.nextOpponent(d) && /new|Title|title/.test(KO.nextText(d))); assert(/achievements!/.test(KO.goalNews(d)), "an old career gets its goals"); assert(d.goals.wins10 && d.goals.belts5 && d.challenges.firstko);
  for (const k of ["gear", "history", "belts", "drills", "challenges", "goals", "totals", "prizes"]) { const x = Object.assign(JSON.parse(JSON.stringify(d)), { [k]: null }); assert(KO.profile(KO.fixCareer(x)).length === 6, k); KO.goalNews(x); }
  assert.strictEqual(KO.fixCareer({ opponents: null, power: 1 }), null); assert(/cannot be undone/.test(KO.deleteText(d)) && /Old/.test(KO.deleteText(d)));
});
test("too tired to punch or throw: the energy meter is read out, and S reads the same number", () => {
  for (const [key, words] of [["jab", /^Too tired to punch\. Block and breathe\. Energy meter: 1 of 100\.$/], ["throw", /^Too tired to lift him\. Energy meter: 1 of 100\.$/]]) {
    const f = KO.newFight(KO.newCareer("Kid", "orthodox", 1), KO.newOpponent(KO.makeRng(3), 30, {}), { level: "Rookie", roundLen: 60, seed: 5, throws: true }); KO.fightStart(f);
    for (let i = 0; i < 400 && f.phase !== "fight"; i++) KO.fightTick(f, 0.05);
    f.attack = null; f.nextAttack = f.t + 9; f.dist = "close"; f.liftWait = 0; f.you.busyUntil = 0; f.you.stam = 1.4;
    const said = JSON.stringify(KO.fightKey(f, key)), texts = KO_texts(said); assert(texts.some(t => words.test(t)), key + ": " + said);
    assert(/Your health \d+, energy 1\./.test(KO.fightStatus(f)), KO.fightStatus(f));
  }
  assert.strictEqual(KO.energyMeter({ stam: -2 }), "Energy meter: 0 of 100.");
});
function KO_texts(json) { return JSON.parse(json).map(e => e.text || e.say || "").filter(Boolean); }
test("the home screen's numbers are in order: 1 to 9, then 0, then the letters", () => {
  for (const [f, from] of [["www/app.js", 'page("home", c.name, ['], ["linux/main.js", "const items = [this.label(KO.record(c)"]]) {
    const src = require("fs").readFileSync(__dirname + "/../" + f, "utf8"), i = src.indexOf(from), list = src.slice(i, src.indexOf("Delete my profile", i)); assert(i > 0, f);
    assert(/fightB,/.test(list) && list.indexOf("fightB,") < list.indexOf("2. Gym"), f + ": 1 comes first");
    assert.strictEqual([...list.matchAll(/"_?([0-9A-Z])\. /g)].map(m => m[1]).join(""), "234567890A", f); assert(!/"_?M\. /.test(list), f + ": no M");
  }
});
test("the version is the same in every place that names it", () => {
  const read = f => require("fs").readFileSync(__dirname + "/../" + f, "utf8"), v = read("www/boxing.js").match(/var VERSION = "([^"]+)"/)[1];
  assert.strictEqual(read("package.nix").match(/version = "([^"]+)"/)[1], v, "package.nix"); assert.strictEqual(JSON.parse(read("windows/app/package.json")).version, v, "Windows"); assert.strictEqual(read("mobile/android/build.sh").match(/VERSION_NAME:-([^}]+)}/)[1], v, "Android");
});
console.log(passed + " tests passed" + (process.exitCode ? ", some FAILED" : ""));
