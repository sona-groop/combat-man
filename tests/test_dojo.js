// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Tests for the Dojo (www/dojo.js): Karate and Jiu-Jitsu lessons, drills, bouts and matches.
// Run: node tests/test_dojo.js
"use strict";
const assert = require("assert"), KO = require("../www/boxing.js"), DOJO = require("../www/dojo.js"), SK = require("../www/sounds.js");
let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log("ok   " + name); } catch (e) { console.log("FAIL " + name + "\n" + e.stack); process.exitCode = 1; } }

// Which arrow does an action, with "just the arrow keys" on.
const ARROW_FOR = { blockHigh: "up", blockMid: "left", blockLow: "down", punch: "down", front: "left", side: "right", round: "up",
  up: "up", down: "down", left: "left", right: "right", armbar: "right", triangle: "right", kimura: "right", choke: "right", tap: "down", finish: "up", space: "up", status: "up" };
function said(ev) { return ev.filter(e => e.say).map(e => e.say).join(" "); }
// Plays a lesson the right way, with the letter keys or with just the arrows. Returns everything said.
function playLesson(c, art, id, arrows) {
  const s = DOJO.newSession(c, art, "lesson", id, { arrows, seed: 7 });
  let text = said(DOJO.start(s)), n = 0;
  const press = a => { const ev = arrows ? DOJO.arrow(s, ARROW_FOR[a]) : DOJO.key(s, a); text += " " + said(ev); return ev; };
  while (!s.over && n++ < 20000) {
    text += " " + said(DOJO.tick(s, 0.1, false));
    const st = s.lesson.steps[s.step];
    if (s.phase === "wait") { press(s.stage === 1 ? st.then[0] : st.want[0]); }
    else if (s.phase === "wind" && s.wind && s.wind.t / s.wind.len >= 0.97) press("finish");
    else if (s.phase === "practice" && s.practice.att && !s.practice.att.done) press(DOJO.ATTACKS[art][s.practice.att.kind].right[0]);
  }
  return { s, text };
}

test("every lesson can be finished with the letter keys, and passing it raises the skill once", () => {
  for (const art of Object.keys(DOJO.ARTS)) for (const l of DOJO.LESSONS[art]) {
    const c = KO.newCareer("Kid", "orthodox", 3); DOJO.fix(c);
    const k = DOJO.ARTS[art].skill, before = c[k];
    const { s, text } = playLesson(c, art, l.id, false);
    assert(s.over && s.result === "passed", art + " " + l.id + " finished");
    assert.strictEqual(c[k], before + 2, "skill up by 2");
    assert(!/\{/.test(text), "no placeholder left in what was said: " + text.match(/\{\w+\}/));
    assert(!/Not quite|Too late|Not that|Too early/.test(text), "played right, no mistakes: " + art + " " + l.id);
    assert.strictEqual(s.good, s.tries, "every practice strike answered");
    playLesson(c, art, l.id, false); assert.strictEqual(c[k], before + 2, "a lesson taken again does not raise it again");
  }
});
test("every lesson can be finished with just the arrow keys, and then talks about the arrows", () => {
  for (const art of Object.keys(DOJO.ARTS)) for (const l of DOJO.LESSONS[art]) {
    const c = KO.newCareer("Kid", "orthodox", 3);
    const { s, text } = playLesson(c, art, l.id, true);
    assert(s.over && s.result === "passed", art + " " + l.id + " finished with the arrows");
    assert(!/Press [JFDHAGKNQ]\b|press [JFDHAGKNQ]\b/.test(text), "no letter asked for in arrows-only mode: " + art + " " + l.id + ": " + (text.match(/.{40}[Pp]ress [JFDHAGKNQ]\b/) || [""])[0]);
  }
});
test("a wrong answer is corrected, and R repeats the step", () => {
  const c = KO.newCareer("Kid", "orthodox", 3), s = DOJO.newSession(c, "karate", "lesson", "k2", { seed: 2 });
  DOJO.start(s); for (let i = 0; i < 40 && s.phase !== "wait"; i++) DOJO.tick(s, 0.1, false);
  DOJO.key(s, "space"); for (let i = 0; i < 40 && s.phase !== "wait"; i++) DOJO.tick(s, 0.1, false);
  assert.strictEqual(s.step, 1);
  let ev = DOJO.key(s, "blockLow"); assert(/block high/.test(said(ev)), said(ev));
  ev = DOJO.key(s, "repeat"); assert(/high, bright snap/.test(said(ev)));
  assert.strictEqual(s.step, 1);
});
test("drills: each one can be played with the keys and with just the arrows, and raises the skill", () => {
  for (const art of Object.keys(DOJO.ARTS)) for (const D of DOJO.DRILLS[art]) for (const arrows of [false, true]) {
    const c = KO.newCareer("Kid", "orthodox", 3); DOJO.fix(c);
    const s = DOJO.newSession(c, art, "drill", D.id, { arrows, seed: 5 }), k = DOJO.ARTS[art].skill, before = c[k];
    const press = a => arrows ? DOJO.arrow(s, ARROW_FOR[a]) : DOJO.key(s, a);
    DOJO.start(s); press("space"); assert.strictEqual(s.phase, "go", "the drill begins");
    for (let n = 0; n < 2000 && !s.over; n++) {
      DOJO.tick(s, 0.05, false);
      if (D.id === "pads" && s.call && s.t - s.callAt > 0.3) press(s.call[1]);
      if (D.id === "blocks" && s.att && !s.att.done && s.att.at - s.t < 0.4) press(DOJO.ATTACKS.karate[s.att.kind].right[0]);
      if (D.id === "shrimp" && !s.hit && s.cue !== undefined && Math.abs(s.t - s.cue) < 0.1) press(s.cueSide < 0 ? "left" : "right");
      if (D.id === "squeeze" && s.wind && s.wind.t / s.wind.len >= 0.98) press("finish");
    }
    assert(s.over, art + " " + D.id + " ends");
    assert(s.score / s.tries > 0.8, art + " " + D.id + (arrows ? " with arrows" : "") + ": played well, " + s.score + " of " + s.tries);
    assert(c[k] > before, "skill went up"); assert.strictEqual(c.energy, 2, "a drill uses a training session");
    assert(c.dojo[art].drills[D.id] > 80);
  }
});
test("karate bouts: blocking and scoring wins, doing nothing loses; belts come with wins", () => {
  let wins = 0, losses = 0;
  for (let i = 0; i < 20; i++) for (const arrows of [false, true]) {
    const c = KO.newCareer("Kid", "orthodox", 3); DOJO.fix(c); c.kicks = 50;
    const s = DOJO.newSession(c, "karate", "bout", "", { arrows, seed: 100 + i });
    DOJO.autoPlay(s, (s, n) => {
      if (s.attack && !s.attack.tried && s.attack.at - s.t < 0.4) arrows ? DOJO.arrow(s, ARROW_FOR[DOJO.ATTACKS.karate[s.attack.kind].right[0]]) : DOJO.key(s, DOJO.ATTACKS.karate[s.attack.kind].right[0]);
      else if (!s.attack && n % 15 === 0) arrows ? DOJO.arrow(s, ["down", "left", "right", "up"][n % 4]) : DOJO.key(s, ["punch", "front", "side", "round"][n % 4]);
    });
    assert(s.over && /You (win|lose)|A draw/.test(s.summary), s.summary);
    if (s.result === "you") wins++; else losses++;
  }
  assert(wins >= 30, "good play wins most bouts: " + wins + " of 40");
  const c = KO.newCareer("Kid", "orthodox", 3), s = DOJO.newSession(c, "karate", "bout", "", { seed: 9 });
  DOJO.autoPlay(s, () => {}); assert.strictEqual(s.result, "them", "doing nothing loses"); assert.strictEqual(c.dojo.karate.losses, 1);
  // Two wins give the yellow belt.
  const c2 = KO.newCareer("Kid", "orthodox", 3); DOJO.fix(c2); c2.kicks = 90;
  for (let i = 0; i < 6 && c2.dojo.karate.belt < 1; i++) {
    const b = DOJO.newSession(c2, "karate", "bout", "", { seed: 300 + i });
    DOJO.autoPlay(b, (s, n) => { if (s.attack && !s.attack.tried && s.attack.at - s.t < 0.4) DOJO.key(s, DOJO.ATTACKS.karate[s.attack.kind].right[0]); else if (!s.attack && n % 12 === 0) DOJO.key(s, "punch"); });
  }
  assert.strictEqual(c2.dojo.karate.belt, 1); assert(/Yellow belt/.test(DOJO.rank(c2, "karate")));
});
test("jiu-jitsu matches end by a tap or on points, with the keys and with just the arrows", () => {
  const how = {}; let wins = 0;
  for (let i = 0; i < 20; i++) for (const arrows of [false, true]) {
    const c = KO.newCareer("Kid", "orthodox", 3); DOJO.fix(c); c.grappling = 55;
    const s = DOJO.newSession(c, "jiujitsu", "bout", "", { arrows, seed: 500 + i });
    const press = a => arrows ? DOJO.arrow(s, ARROW_FOR[a]) : DOJO.key(s, a);
    DOJO.autoPlay(s, (s, n) => {
      if (s.lock) { if (n % 3 === 0) press("up"); return; }
      if (s.mine) { if (s.mine.wind.t / s.mine.wind.len >= 0.97) press("finish"); return; }
      if (s.attack && !s.attack.tried && s.attack.at - s.t < 0.5) { press(DOJO.ATTACKS.jiujitsu[s.attack.kind].right[0]); return; }
      if (!s.attack && n % 25 === 0) {
        const P = DOJO.POS[s.pos];
        if (P.subs.length && (s.pos === "back" || s.pos === "mount" || n % 3 === 0)) press(P.subs[0]);
        else if (P.up) press("up"); else if (P.esc) press(P.esc.keys[0]);
      }
    });
    assert(s.over, "the match ends"); how[s.how] = (how[s.how] || 0) + 1;
    if (s.result === "you") wins++;
  }
  assert(Object.keys(how).some(h => /submission/.test(h)), "some by submission: " + JSON.stringify(how));
  assert(wins >= 24, "good play wins most matches: " + wins + " of 40 " + JSON.stringify(how));
  // Caught in a lock and doing nothing: you tap. Tapping with Q (or Down with the arrows) ends it at once.
  const c = KO.newCareer("Kid", "orthodox", 3), s = DOJO.newSession(c, "jiujitsu", "bout", "", { seed: 1 });
  DOJO.autoPlay(s, () => {}); assert.strictEqual(s.result, "them");
  const c2 = KO.newCareer("Kid", "orthodox", 3), t = DOJO.newSession(c2, "jiujitsu", "bout", "", { seed: 3, arrows: true });
  DOJO.start(t); t.phase = "go"; t.lock = { name: "armbar", t: 0, len: 2.6, band: -1, need: 5, got: 0, last: -9 };
  DOJO.arrow(t, "down"); assert(t.over && t.result === "them" && /tapped/.test(t.how));
});
test("submissions only work from the right position", () => {
  const c = KO.newCareer("Kid", "orthodox", 3), s = DOJO.newSession(c, "jiujitsu", "bout", "", { seed: 4 });
  DOJO.start(s); s.phase = "go"; s.next = 999; s.pos = "inguard";
  const ev = DOJO.key(s, "choke"); assert(/does not work from here/.test(said(ev)) && !s.mine);
  s.pos = "back"; DOJO.key(s, "choke"); assert(s.mine && s.mine.name === "choke");
});
test("the career keeps skills, belts and records, and the profile and tabs tell them", () => {
  const c = KO.newCareer("Kid", "orthodox", 3); delete c.kicks; DOJO.fix(c);
  assert.strictEqual(c.kicks, 20); assert.strictEqual(c.grappling, 20);
  const lines = DOJO.profileLines(c); assert.strictEqual(lines.length, 2); assert(/Karate: White belt/.test(lines[0]) && /Jiu-Jitsu: White belt/.test(lines[1]), lines.join(" | "));
  assert(/Bouts: 0 won/.test(lines[0]) && /Matches: 0 won/.test(lines[1]));
  assert(/^Karate\./.test(DOJO.tabText(c, "karate")));
  assert(!DOJO.mmaOpen(c)); c.dojo.karate.lessons.k1 = true; c.dojo.jiujitsu.lessons.j1 = true; assert(DOJO.mmaOpen(c));
  assert.strictEqual(DOJO.fix(JSON.parse(JSON.stringify(c))).dojo.karate.lessons.k1, true, "kept through a save");
});
test("every sound the Dojo plays exists, and every button's action is understood", () => {
  const fs = require("fs"), src = fs.readFileSync(require.resolve("../www/dojo.js"), "utf8");
  for (const m of src.matchAll(/sndEv\("(\w+)"/g)) assert(SK.SOUND_NAMES.includes(m[1]), "sound " + m[1]);
  for (const art of Object.keys(DOJO.ATTACKS)) for (const k of Object.keys(DOJO.ATTACKS[art])) assert(SK.SOUND_NAMES.includes(DOJO.ATTACKS[art][k].cue));
  for (const art of Object.keys(DOJO.ARTS)) for (const kind of ["lesson", "drill", "bout"]) {
    const c = KO.newCareer("Kid", "orthodox", 3), id = kind === "lesson" ? DOJO.LESSONS[art][0].id : kind === "drill" ? DOJO.DRILLS[art][0].id : "";
    const s = DOJO.newSession(c, art, kind, id, { seed: 2 }); DOJO.start(s);
    for (const b of DOJO.buttons(s)) { assert(b.label && b.action); DOJO.key(s, b.action); }
  }
});
console.log(passed + " tests passed" + (process.exitCode ? ", some FAILED" : ""));
