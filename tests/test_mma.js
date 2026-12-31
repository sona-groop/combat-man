// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Tests for Mixed Martial Arts (www/mma.js): lessons, cage fights ending every way, the career and the challenges.
// Run: node tests/test_mma.js
"use strict";
const assert = require("assert"), fs = require("fs"), KO = require("../www/boxing.js"), MMA = require("../www/mma.js"), SK = require("../www/sounds.js"), KOD = require("../www/draw.js");
let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log("ok   " + name); } catch (e) { console.log("FAIL " + name + "\n" + e.stack); process.exitCode = 1; } }
const said = ev => ev.filter(e => e.say).map(e => e.say).join(" ");
function career(k) { const c = KO.newCareer("Kid", "orthodox", 3); MMA.fix(c); if (k) ["power", "speed", "stamina", "defense", "chin", "footwork", "kicks", "grappling"].forEach(x => { c[x] = k; }); return c; }
const ONE = { up: "up", down: "down", left: "left", right: "right", jab: "up", cross: "right", low: "left", takedown: "down", knee: "up", body: "up", pound: "right", getup: "down", throw: "down", armbar: "left", triangle: "left", kimura: "left", choke: "left", tap: "down", space: "up", status: "up", finish: "up" }, TWO = { round: "up", front: "right", clinch: "left", throw: "down" };
function playLesson(c, id, arrows) {
  const s = MMA.newSession(c, "lesson", id, { arrows, seed: 7 }); let text = said(MMA.start(s)), n = 0;
  const press = a => { if (!arrows) { text += " " + said(MMA.key(s, a)); return; } if (TWO[a]) MMA.arrow(s, TWO[a]); text += " " + said(MMA.arrow(s, TWO[a] || ONE[a])); };
  while (!s.over && n++ < 20000) {
    text += " " + said(MMA.tick(s, 0.1, false)); const st = s.lesson.steps[s.step];
    if (s.phase === "wait") press(s.stage === 1 ? st.then[0] : st.want[0]);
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
    assert(!/Not quite|Not that|Too late[.:]|Too early\./.test(text), at + " without mistakes");
    if (arrows) assert(!/[Pp]ress [A-Z]\b(?!')/.test(text), at + " asks for no letter: " + (text.match(/.{40}[Pp]ress [A-Z]\b/) || [""])[0]);
    playLesson(c, l.id, arrows); assert.strictEqual(c.kicks, before + 1, "taken again, it does not raise it again");
  }
});
test("the lessons teach every warning sound and every key", () => {
  const taught = {}, keys = {}; MMA.LESSONS.forEach(l => l.steps.forEach(st => { if (st.sound) taught[st.sound] = 1; (st.kinds || []).forEach(k => { taught[MMA.ATTACKS[k].cue] = 1; }); (st.want || []).forEach(k => { keys[k] = 1; }); }));
  for (const k in MMA.ATTACKS) assert(taught[MMA.ATTACKS[k].cue], k + " is heard in a lesson");
  for (const k of ["jab", "low", "front", "round", "takedown", "throw", "clinch", "getup", "up", "down", "left", "right", "armbar", "triangle", "kimura", "choke", "tap", "status", "finish"]) assert(keys[k], k + " is taught");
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
  const c = career(97), money = c.money; let n = 0;
  while (!MMA.champion(c) && n++ < 60) { const O = MMA.ORGS[c.mma.org], s = MMA.newSession(c, "fight", "", { seed: n, level: "Rookie" }); assert.strictEqual(s.rounds, O.rounds); MMA.autoFight(s, 1, "mix"); assert(s.over && s.summary); }
  assert(MMA.champion(c), "champion after " + n); assert.strictEqual(c.mma.belts.length, 3); assert(c.money > money + 15000);
  assert.strictEqual(c.mma.history.length, n); assert(/^Defend your cage title/.test(MMA.fightLabel(c))); assert(/world cage champion/.test(MMA.tabText(c)));
  assert(MMA.profileLines(c).join(" ").includes("world cage championship")); assert.strictEqual(c.wins, 0, "the boxing record is its own");
  const back = MMA.fix(JSON.parse(JSON.stringify(c))); assert.strictEqual(MMA.record(back), MMA.record(c), "a saved career loads the same");
});
test("losing means a rematch, and an old save without MMA opens", () => {
  const c = career(), had = c.money, o = MMA.nextOpponent(c).name, s = MMA.newSession(c, "fight", "", { seed: 3, level: "Champion" }); MMA.autoFight(s, 0, "nothing");
  assert.strictEqual(s.result, "them"); assert.strictEqual(c.mma.losses, 1); assert.strictEqual(c.money, had - 130 > 0 ? had - 130 : 0, "a cage loss costs a quarter of the purse"); assert(/The winner takes the purse/.test(s.summary)); assert.strictEqual(MMA.nextOpponent(c).name, o);
  const old = KO.newCareer("Old", "orthodox", 9); delete old.mma; delete old.dojo; assert(/Next cage fight/.test(MMA.tabText(MMA.fix(old))), "open to everyone, from the start"); delete old.mma.drills; delete old.mma.defenses; MMA.fix(old); assert(MMA.menu(old, "train").length === 10 && old.mma.defenses === 0);
});
test("every challenge can be met, pays once, and does not count on the record", () => {
  const PLAN = { taptap: "submit", chop: "strike", wall: "strike", slam: "slam", pound: "pound", hurt: "mix", titan: "mix", ribs: "strike", longjab: "strike", makehimpay: "strike", lightsout: "strike", fencework: "cage", rain: "pound", noturf: "strike", notap: "strike", firstthrow: "throw", threethrows: "throw", topthrow: "throw", tooheavy: "strike" };
  assert.strictEqual(MMA.CHALLENGES.length, 24); assert.strictEqual(new Set(MMA.CHALLENGES.map(x => x.id)).size, 24);
  KO.setPrizes(false); const base = ch => ch.lvl >= 60 ? 60 : ch.lvl > 40 ? 50 : 40;
  for (const ch of MMA.CHALLENGES) {
    let met = 0; const c = career(ch.id === "titan" ? 80 : base(ch)), money = c.money;
    for (let i = 0; i < 30; i++) { ["power", "chin", "kicks", "grappling"].forEach(k => { c[k] = ch.id === "titan" ? 80 : base(ch); }); const s = MMA.newSession(c, "challenge", ch.id, { seed: 50 + i * 3, level: "Pro" }); MMA.autoFight(s, 0.9, PLAN[ch.id]); if (s.met) met++; }
    assert(met >= 5, ch.id + " met " + met + " of 30"); assert.strictEqual(c.money, money + ch.money, ch.id + " pays once"); assert.strictEqual(c.mma.wins + c.mma.losses, 0);
  }
  KO.setPrizes(true);
});
test("sparring uses a training session and raises both skills; nobody is hurt", () => {
  for (let i = 0; i < 20; i++) { const c = career(), k = c.kicks, g = c.grappling, s = MMA.newSession(c, "spar", "", { seed: i + 1 }); MMA.autoFight(s, 0.6, "mix"); assert.strictEqual(s.result, "done"); assert.strictEqual(c.energy, 2); assert.strictEqual(c.kicks, k + 1); assert.strictEqual(c.grappling, g + 1); }
});
test("a whole fight can be won with just the arrow keys", () => {
  let wins = 0;
  for (let i = 0; i < 12; i++) {
    const c = career(45), r = KO.makeRng(i + 9), s = MMA.newSession(c, "fight", "", { arrows: true, seed: i * 5 + 2, level: "Rookie" }); MMA.start(s);
    for (let n = 0; n < 200000 && !s.over; n++) { MMA.tick(s, 0.05, false);
      if (s.phase !== "round" || s.lock) { if (n % 5 === 0) MMA.arrow(s, "up"); } else if (s.mine) { if (s.mine.wind.t / s.mine.wind.len >= 0.97) MMA.arrow(s, "up"); }
      else if (s.attack) { if (s.attack.at - s.t < 0.4 && !s.attack.tried && r() < 0.8) MMA.arrow(s, MMA.ATTACKS[s.attack.kind].right[0]); } else if (r() < 0.07) MMA.arrow(s, r.pick(["up", "right", "left", "down"])); }
    assert(s.over); if (s.result === "you") wins++;
  }
  assert(wins >= 6, "won " + wins + " of 12");
});
test("every sound exists, every button works, everything said is clean, and every state can be drawn", () => {
  const known = n => SK.RECORDED.includes(n) || SK.SOUND_NAMES.includes(n); const nop = () => {}, pen = { rect: nop, circle: nop, ring: nop, line: nop, poly: nop, text: t => { assert(!/undefined|NaN|\[object/.test(t), "drawn: " + t); } };
  for (const k in MMA.ATTACKS) assert(known(MMA.ATTACKS[k].cue), MMA.ATTACKS[k].cue);
  for (const l of MMA.LESSONS) for (const st of l.steps) for (const n of [st.sound, st.snd]) assert(!n || known(n), l.id + " " + n);
  const seen = {};
  for (let i = 0; i < 40; i++) for (const arrows of [false, true]) {
    const s = MMA.newSession(career(50), i % 5 === 4 ? "spar" : "fight", "", { seed: i + 77, level: ["Rookie", "Pro", "Champion"][i % 3], arrows, opponent: MMA.newFighter(rng, 46, {}) }), acts = MMA.buttons(s).map(b => b.action), r = KO.makeRng(i + 1);
    assert(!acts.includes(undefined)); s.opp.org = 0; let ev = MMA.start(s);
    for (let n = 0; n < 14000 && !s.over; n++) { ev = ev.concat(MMA.tick(s, 0.05, false)); if (r() < 0.12) ev = ev.concat(MMA.key(s, s.attack && r() < 0.7 ? MMA.ATTACKS[s.attack.kind].right[0] : MMA.POS[s.pos].pound && r() < 0.3 ? "up" : r.pick(acts.filter(a => a !== "tap")))); if (n % 40 === 0) { KOD.cage(pen, s, 900, 420, n % 80 === 0); assert(!/undefined|NaN/.test(MMA.status(s)), MMA.status(s)); } seen[s.pos] = 1; }
    KOD.cage(pen, s, 900, 420, false);
    for (const e of ev) { if (e.sound) assert(known(e.sound), "sound " + e.sound); if (e.say) assert(!/undefined|NaN|\{|\ba [aeiou]\w*\b(?<!a u\w*)/.test(e.say), e.say); }
  }
  for (const p in MMA.POS) assert(seen[p], "the fight reaches " + p);
});
test("the drills: perfect answers with the keys and with just the arrows, mistakes, and what they pay", () => {
  for (const x of MMA.DRILLS) for (const how of ["keys", "arrows", "nothing"]) {
    const c = career(40), arrows = how === "arrows", s = MMA.newSession(c, "drill", x.id, { arrows, seed: 11 }); let text = said(MMA.start(s)), n = 0;
    while (!s.over && n++ < 20000) {
      const ev = MMA.tick(s, 0.1, false); text += " " + said(ev); const p = s.practice;
      if (how !== "nothing" && s.phase === "practice" && p.att && !p.att.done) { const a = (x.id === "pads" ? MMA.CALLS : MMA.ATTACKS)[p.att.kind].right[0]; if (!arrows) text += " " + said(MMA.key(s, a)); else { if (TWO[a]) MMA.arrow(s, TWO[a]); text += " " + said(MMA.arrow(s, x.id === "pads" ? TWO[a] || ONE[a] : a)); } }
    }
    assert(s.over, x.id); assert.strictEqual(s.tries, x.n); assert.strictEqual(s.good, how === "nothing" ? 0 : x.n, x.id + " " + how); assert.strictEqual(c.energy, 2); assert.strictEqual(c[x.stat], how === "nothing" ? 40 : 42); assert(!/\{|undefined|NaN/.test(text + s.summary + MMA.status(s)), x.id);
    assert(n * 0.1 < 75, x.id + " takes about a minute at most: " + n * 0.1); if (how !== "nothing") assert.strictEqual(c.mma.drills[x.id], 100);
    KOD.cage({ rect() {}, circle() {}, ring() {}, line() {}, poly() {}, text(z) { assert(!/undefined|NaN/.test(z)); } }, s, 900, 420, false);
  }
});
test("the quick cage fight: against anyone, nothing at stake", () => {
  for (const q of MMA.QUICK) for (let i = 0; i < 6; i++) { const c = career(45), before = JSON.stringify([c.mma, c.wins, c.history]), s = MMA.newSession(c, "quick", q.id, { seed: i + 3, level: "Pro" }); assert(s.rounds === 3 && s.len === 120); if (q.style) assert.strictEqual(s.opp.style, q.style); MMA.autoFight(s, 0.7, "mix"); assert(s.over && /exhibition/.test(s.summary)); assert.strictEqual(JSON.stringify([c.mma, c.wins, c.history]), before, "the record stays"); assert.strictEqual(/You win a prize/.test(s.summary), s.result === "you", "a prize for a win"); assert.strictEqual(/The loss costs you/.test(s.summary), s.result === "them"); }
});
test("the cage champion defends the title again and again", () => {
  const c = career(97); let n = 0; while (!MMA.champion(c) && n++ < 40) MMA.autoFight(MMA.newSession(c, "fight", "", { seed: n, level: "Rookie" }), 1, "mix");
  const o = MMA.nextOpponent(c); assert(o && MMA.nextOpponent(c) === o); for (let i = 0; i < 12 && c.mma.defenses < 3; i++) { const s = MMA.newSession(c, "fight", "", { seed: i + 60, level: "Rookie" }); assert.strictEqual(s.rounds, 5); MMA.autoFight(s, 1, "mix"); }
  assert.strictEqual(c.mma.defenses, 3); assert.strictEqual(c.mma.belts.length, 3); assert.notStrictEqual(MMA.nextOpponent(c).name, o.name); assert(/3 title defenses/.test(MMA.nextText(c)));
});
test("throws: pick him up and slam him at the top; he can do it too, and you wriggle loose", () => {
  const ring = (seed, level) => { const s = MMA.newSession(career(50), "fight", "", { seed, level: level || "Pro", opponent: Object.assign(MMA.newFighter(KO.makeRng(7), 40, {}, "allround"), { org: 0 }) }); MMA.start(s); s.wait = 0; MMA.tick(s, 0.01, false); assert.strictEqual(s.phase, "round"); s.next = 1e9; return s; };
  const up = s => { for (let i = 0; i < 100 && !s.mine; i++) { s.you.busyUntil = 0; s.you.liftWait = 0; s.you.stam = 100; MMA.key(s, "throw"); } assert(s.mine && s.mine.name === "throw"); };
  let s = ring(3); up(s); assert(/You have him in the air/.test(MMA.status(s))); s.mine.wind.t = s.mine.wind.len; let hp = s.them.hp; assert(/canvas|back|slam/.test(said(MMA.key(s, "space")))); const big = hp - s.them.hp; assert(s.pos === "side" && s.stats.slams === 1 && s.stats.takedowns === 1);
  s = ring(3); up(s); hp = s.them.hp; MMA.key(s, "throw"); assert(s.pos === "inguard" && s.stats.slams === 0 && big > 2 * (hp - s.them.hp)); assert(/on the ground/.test(said((s.you.busyUntil = 0, MMA.key(s, "throw")))));
  s = ring(4); up(s); s.them.hp = 1; s.them.kd = 1; s.mine.wind.t = s.mine.wind.len; MMA.key(s, "throw"); assert(s.over && s.how === "KO" && /slam/.test(s.summary), s.summary); assert.strictEqual(s.c.totals.throws, 1);
  const caught = (i, level) => { s = ring(i, level); s.attack = { kind: "grab", side: 0, at: s.t + 0.05 }; MMA.tick(s, 0.1, false); return !!s.lock; };
  let n = 0; for (let i = 0; i < 40; i++) if (caught(i + 1)) n++; assert(n > 25, "caught " + n); while (!caught(++n)); assert(/He has you in the air/.test(MMA.status(s)) && /Nothing to tap/.test(said(MMA.key(s, "tap")))); for (let i = 0; i < 100 && s.lock; i++) MMA.tick(s, 0.05, false); assert(s.stats.tossed === 1 && s.pos === "sidebot" && !s.over);
  for (const level of ["Rookie", "Pro", "Champion"]) { while (!caught(++n, level)); for (let i = 0; i < 400 && s.lock; i++) { if (i % 10 === 0) MMA.key(s, "up"); MMA.tick(s, 0.02, false); } assert(s.pos === "stand" && s.stats.looseFrom === 1 && !s.stats.tossed, level + ": five presses a second are enough"); }
  let safe = 0; for (let i = 0; i < 40; i++) { s = ring(i + 1); s.attack = { kind: "grab", side: 0, at: s.t + 0.3 }; MMA.key(s, "down"); if (s.stats.looseFrom) safe++; } assert(safe > 28, "Down stops the grab: " + safe);
  // Just the arrows: Down once is a takedown, twice quickly a throw.
  let once = 0; for (let i = 0; i < 20; i++) { s = ring(i + 1); s.arrows = true; MMA.arrow(s, "down"); for (let k = 0; k < 12; k++) MMA.tick(s, 0.05, false); if (s.stats.takedowns) once++; assert(!s.mine); } assert(once > 3); let twice = 0; for (let i = 0; i < 20; i++) { s = ring(i + 1); s.arrows = true; MMA.arrow(s, "down"); MMA.tick(s, 0.15, false); MMA.arrow(s, "down"); if (s.mine) twice++; assert(!s.stats.takedowns); } assert(twice > 3);
});
test("an old cage career gets the new fights, keeps its opponents, and an old champion stays champion", () => {
  const c = career(), left = [3, 4, 1]; c.mma.opponents = c.mma.opponents.filter(o => left[o.org]-- > 0); c.mma.org = 1; c.mma.fight = 2; const next = c.mma.opponents.filter(o => o.org === 1)[2].name, d = MMA.fix(JSON.parse(JSON.stringify(c)));
  assert.strictEqual(MMA.nextOpponent(d).name, next); assert.strictEqual(d.mma.opponents.length, 14); assert.strictEqual(new Set(d.mma.opponents.map(o => o.name)).size, 14); d.mma.org = 3; d.mma.fight = 0; assert(MMA.champion(d) && MMA.nextOpponent(d));
});
test("files: the Linux installers and the web page all carry the cage", () => {
  for (const f of ["package.nix", "scripts/build-linux.sh", "www/index.html", "linux/main.js"]) assert(fs.readFileSync(__dirname + "/../" + f, "utf8").includes("mma.js"), f);
  for (const f of ["package.nix", "scripts/build-linux.sh", "www/index.html", "linux/main.js"]) assert(fs.readFileSync(__dirname + "/../" + f, "utf8").includes("lessons.js"), f + " carries the lessons");
  assert(!/dojo|karate|jiu-?jitsu (?!:)/i.test(fs.readFileSync(__dirname + "/../www/mma.js", "utf8").replace(/jiujitsu/g, "")));
});
test("too tired in the cage: the energy meter is read out", () => {
  const s = MMA.newSession(career(50), "fight", "", { seed: 4, level: "Pro", opponent: Object.assign(MMA.newFighter(KO.makeRng(7), 40, {}, "allround"), { org: 0 }) }); MMA.start(s); s.wait = 0; MMA.tick(s, 0.01, false); s.next = 1e9; s.you.busyUntil = 0; s.you.stam = 1.4;
  const said = JSON.stringify(MMA.key(s, "round")); assert(said.includes("Too tired. Defend, and breathe. Energy meter: 1 of 100."), said); assert(/Your health \d+, energy 1/.test(MMA.status(s)), MMA.status(s));
  assert.strictEqual(KO.energyMeter({ stam: 7.9 }), "Energy meter: 7 of 100.");
});
console.log(passed + " tests passed" + (process.exitCode ? ", some FAILED" : ""));
