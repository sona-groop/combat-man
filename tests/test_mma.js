// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Tests for Mixed Martial Arts (www/mma.js): lessons, cage fights ending every way, the career and the challenges.
// Run: node tests/test_mma.js
"use strict";
const assert = require("assert"), fs = require("fs"), KO = require("../www/boxing.js"), DOJO = require("../www/dojo.js"), MMA = require("../www/mma.js"), SK = require("../www/sounds.js"), KOD = require("../www/draw.js");
let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log("ok   " + name); } catch (e) { console.log("FAIL " + name + "\n" + e.stack); process.exitCode = 1; } }
const said = ev => ev.filter(e => e.say).map(e => e.say).join(" ");
function career(k) { const c = KO.newCareer("Kid", "orthodox", 3); MMA.fix(c); if (k) ["power", "speed", "stamina", "defense", "chin", "footwork", "kicks", "grappling"].forEach(x => { c[x] = k; }); return c; }
function open(c) { c.dojo.karate.lessons.k1 = true; c.dojo.jiujitsu.lessons.j1 = true; return c; }
const ONE = { up: "up", down: "down", left: "left", right: "right", jab: "up", cross: "right", low: "left", takedown: "down", knee: "up", body: "up", pound: "right", getup: "down", armbar: "left", triangle: "left", kimura: "left", choke: "left", tap: "down", space: "up", status: "up", finish: "up" }, TWO = { round: "up", front: "right", clinch: "left" };
function playLesson(c, id, arrows) {
  const s = MMA.newSession(c, "lesson", id, { arrows, seed: 7 }); let text = said(DOJO.start(s)), n = 0;
  const press = a => { if (!arrows) { text += " " + said(DOJO.key(s, a)); return; } if (TWO[a]) DOJO.arrow(s, TWO[a]); text += " " + said(DOJO.arrow(s, TWO[a] || ONE[a])); };
  while (!s.over && n++ < 20000) {
    text += " " + said(DOJO.tick(s, 0.1, false)); const st = s.lesson.steps[s.step];
    if (s.phase === "wait") press(st.want[0]);
    else if (s.phase === "wind" && s.wind && s.wind.t / s.wind.len >= 0.97) press("finish");
    else if (s.phase === "practice" && s.practice.att && !s.practice.att.done) press(MMA.ATTACKS[s.practice.att.kind].right[0]);
  }
  return { s, text };
}
test("every lesson can be finished with the letter keys and with just the arrow keys", () => {
  for (const l of MMA.LESSONS) for (const arrows of [false, true]) {
    const c = career(), before = c.kicks, { s, text } = playLesson(c, l.id, arrows), at = l.id + (arrows ? " arrows" : " keys");
    assert(s.over && s.result === "passed" && c.mma.lessons[l.id], at + " passed"); assert.strictEqual(c.kicks, before + 1, at + " raises Kicks once");
    assert(!/\{|undefined/.test(text), at + ": " + (text.match(/.{30}(\{|undefined).{20}/) || [""])[0]);
    assert(!/Not quite|Not that|Too late|Too early/.test(text), at + " without mistakes");
    if (arrows) assert(!/[Pp]ress [A-Z]\b(?!')/.test(text), at + " asks for no letter: " + (text.match(/.{40}[Pp]ress [A-Z]\b/) || [""])[0]);
    playLesson(c, l.id, arrows); assert.strictEqual(c.kicks, before + 1, "taken again, it does not raise it again");
  }
});
test("the lessons teach every warning sound and every key", () => {
  const taught = {}, keys = {}; MMA.LESSONS.forEach(l => l.steps.forEach(st => { if (st.sound) taught[st.sound] = 1; (st.kinds || []).forEach(k => { taught[MMA.ATTACKS[k].cue] = 1; }); (st.want || []).forEach(k => { keys[k] = 1; }); }));
  for (const k in MMA.ATTACKS) assert(taught[MMA.ATTACKS[k].cue], k + " is heard in a lesson");
  for (const k of ["jab", "low", "front", "round", "takedown", "clinch", "getup", "up", "down", "left", "right", "armbar", "tap", "status", "finish"]) assert(keys[k], k + " is taught");
});
const rng = KO.makeRng(5), ends = {}; let spoken = "", sounds = {};
function fight(i, k, lvl, style, skill, plan, opts) {
  const c = career(k), s = MMA.newSession(c, "fight", "", Object.assign({ seed: 100 + i * 7, level: "Pro", opponent: Object.assign(MMA.newFighter(KO.makeRng(i * 13 + 1), lvl, {}, style), { org: 0 }) }, opts || {}));
  MMA.autoFight(s, skill, plan); const w = s.result + ":" + s.how; ends[w] = (ends[w] || 0) + 1; return s;
}
test("fights are fair: the better man mostly wins, and doing nothing loses", () => {
  let strong = 0, even = 0, idle = 0;
  for (let i = 0; i < 40; i++) { if (fight(i, 40, 32, undefined, 0.8, "mix").result === "you") strong++; if (fight(i, 45, 54, undefined, 0.6, "mix").result === "you") even++; if (i < 15 && fight(i, 36, 32, undefined, 0, "nothing").result === "you") idle++; }
  assert(strong >= 34, "much better: " + strong + " of 40"); assert(even >= 10 && even <= 36, "against a better man: " + even + " of 40"); assert.strictEqual(idle, 0);
});
test("fights end every way: knockout, stoppage, submission and the judges, for both sides", () => {
  for (let i = 0; i < 40; i++) { fight(i, 36, 34, "striker", 0.9, "strike"); fight(i, 36, 34, "wrestler", 0.9, "submit"); fight(i, 40, 60, "striker", 0.35, "strike"); fight(i, 40, 44, "wrestler", 0.5, "mix"); fight(i, 40, 34, "striker", 0.9, "pound"); fight(i, 45, 56, undefined, 0.5, "mix"); }
  for (const w of ["you:KO", "you:TKO", "you:submission", "you:unanimous decision", "them:KO", "them:submission"]) assert(ends[w], w + " happens: " + JSON.stringify(ends));
  assert(Object.keys(ends).some(k => /^them:(unanimous|split) decision/.test(k)), "he can win on the cards: " + JSON.stringify(ends));
});
test("the career: win every fight, three belts, purses, and then the challenges", () => {
  const c = open(career(97)), money = c.money; let n = 0;
  while (!MMA.champion(c) && n++ < 40) { const O = MMA.ORGS[c.mma.org], s = MMA.newSession(c, "fight", "", { seed: n, level: "Rookie" }); assert.strictEqual(s.rounds, O.rounds); MMA.autoFight(s, 1, "mix"); assert(s.over && s.summary); }
  assert(MMA.champion(c), "champion after " + n); assert.strictEqual(c.mma.belts.length, 3); assert(c.money > money + 15000);
  assert.strictEqual(c.mma.history.length, n); assert(!MMA.menu(c).some(m => m.kind === "fight")); assert(/world cage champion/.test(MMA.tabText(c)));
  assert(MMA.profileLines(c).join(" ").includes("world cage championship")); assert.strictEqual(c.wins, 0, "the boxing record is its own");
  const back = MMA.fix(JSON.parse(JSON.stringify(c))); assert.strictEqual(MMA.record(back), MMA.record(c), "a saved career loads the same");
});
test("losing means a rematch, and an old save without MMA opens", () => {
  const c = open(career()), o = MMA.nextOpponent(c).name, s = MMA.newSession(c, "fight", "", { seed: 3, level: "Champion" }); MMA.autoFight(s, 0, "nothing");
  assert.strictEqual(s.result, "them"); assert.strictEqual(c.mma.losses, 1); assert.strictEqual(MMA.nextOpponent(c).name, o);
  const old = KO.newCareer("Old", "orthodox", 9); delete old.mma; delete old.dojo; assert(!MMA.isOpen(MMA.fix(old))); assert(/To open it/.test(MMA.tabText(old)));
});
test("every challenge can be met, pays once, and does not count on the record", () => {
  const PLAN = { taptap: "submit", chop: "strike", wall: "strike", slam: "slam", pound: "pound", hurt: "mix", titan: "mix" };
  for (const ch of MMA.CHALLENGES) {
    let met = 0; const c = career(ch.id === "titan" ? 80 : 40), money = c.money;
    for (let i = 0; i < 30; i++) { ["power", "chin", "kicks", "grappling"].forEach(k => { c[k] = ch.id === "titan" ? 80 : 40; }); const s = MMA.newSession(c, "challenge", ch.id, { seed: 50 + i * 3, level: "Pro" }); MMA.autoFight(s, 0.9, PLAN[ch.id]); if (s.met) met++; }
    assert(met >= 5, ch.id + " met " + met + " of 30"); assert.strictEqual(c.money, money + ch.money, ch.id + " pays once"); assert.strictEqual(c.mma.wins + c.mma.losses, 0);
  }
});
test("sparring uses a training session and raises both skills; nobody is hurt", () => {
  for (let i = 0; i < 20; i++) { const c = career(), k = c.kicks, g = c.grappling, s = MMA.newSession(c, "spar", "", { seed: i + 1 }); MMA.autoFight(s, 0.6, "mix"); assert.strictEqual(s.result, "done"); assert.strictEqual(c.energy, 2); assert.strictEqual(c.kicks, k + 1); assert.strictEqual(c.grappling, g + 1); }
});
test("a whole fight can be won with just the arrow keys", () => {
  let wins = 0;
  for (let i = 0; i < 12; i++) {
    const c = career(45), r = KO.makeRng(i + 9), s = MMA.newSession(c, "fight", "", { arrows: true, seed: i * 5 + 2, level: "Rookie" }); DOJO.start(s);
    for (let n = 0; n < 200000 && !s.over; n++) { DOJO.tick(s, 0.05, false);
      if (s.phase !== "round" || s.lock) { if (n % 5 === 0) DOJO.arrow(s, "up"); } else if (s.mine) { if (s.mine.wind.t / s.mine.wind.len >= 0.97) DOJO.arrow(s, "up"); }
      else if (s.attack) { if (s.attack.at - s.t < 0.4 && !s.attack.tried && r() < 0.8) DOJO.arrow(s, MMA.ATTACKS[s.attack.kind].right[0]); } else if (r() < 0.07) DOJO.arrow(s, r.pick(["up", "right", "left", "down"])); }
    assert(s.over); if (s.result === "you") wins++;
  }
  assert(wins >= 6, "won " + wins + " of 12");
});
test("every sound exists, every button works, everything said is clean, and every state can be drawn", () => {
  const known = n => SK.RECORDED.includes(n) || SK.SOUND_NAMES.includes(n); const nop = () => {}, pen = { rect: nop, circle: nop, ring: nop, line: nop, poly: nop, text: t => { assert(!/undefined|NaN|\[object/.test(t), "drawn: " + t); } };
  for (const k in MMA.ATTACKS) assert(known(MMA.ATTACKS[k].cue), MMA.ATTACKS[k].cue);
  for (const l of MMA.LESSONS) for (const st of l.steps) for (const n of [st.sound, st.snd]) assert(!n || known(n), l.id + " " + n);
  const seen = {};
  for (let i = 0; i < 25; i++) for (const arrows of [false, true]) {
    const s = MMA.newSession(career(50), i % 5 === 4 ? "spar" : "fight", "", { seed: i + 77, level: ["Rookie", "Pro", "Champion"][i % 3], arrows, opponent: MMA.newFighter(rng, 46, {}) }), acts = DOJO.buttons(s).map(b => b.action), r = KO.makeRng(i + 1);
    assert(!acts.includes(undefined)); s.opp.org = 0; let ev = DOJO.start(s);
    for (let n = 0; n < 9000 && !s.over; n++) { ev = ev.concat(DOJO.tick(s, 0.05, false)); if (r() < 0.12) ev = ev.concat(DOJO.key(s, s.attack && r() < 0.7 ? MMA.ATTACKS[s.attack.kind].right[0] : r.pick(acts.filter(a => a !== "tap")))); if (n % 40 === 0) { KOD.dojo(pen, s, 900, 420, n % 80 === 0); assert(!/undefined|NaN/.test(DOJO.status(s)), DOJO.status(s)); } seen[s.pos] = 1; }
    KOD.dojo(pen, s, 900, 420, false);
    for (const e of ev) { if (e.sound) assert(known(e.sound), "sound " + e.sound); if (e.say) assert(!/undefined|NaN|\{|\ba [aeiou]\w*\b(?<!a u\w*)/.test(e.say), e.say); }
  }
  for (const p in MMA.POS) assert(seen[p], "the fight reaches " + p);
});
test("files: the Linux installers and the web page all carry the cage", () => {
  for (const f of ["package.nix", "scripts/build-linux.sh", "www/index.html", "linux/main.js"]) assert(fs.readFileSync(__dirname + "/../" + f, "utf8").includes("mma.js"), f);
});
console.log(passed + " tests passed");
