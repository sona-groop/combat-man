// SPDX-License-Identifier: AGPL-3.0-or-later
// Combat Man: the lesson engine. It plays a lesson or a drill one step at a time: say what to do, play the sound,
// wait for the right key, and practice with attacks in any order. The cage (mma.js) brings the steps, the attacks and the keys.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// A session s has: lesson { name, steps }, attacks, calls (moves the coach calls out), names and namesArrows (the keys
// in words), rng, arrows (just the arrow keys), and passed(s), called at the end.
// A step has: say, want (the right actions), ok, wrong; and where needed sound and pan, snd (what the right key sounds
// like), then and next (a second action), times (how often), wind (a rising tone to finish at the top), or practice and kinds.
"use strict";
var LESSON = (function () {
function sayEv(t, who, urgent) { return { say: t, who: who || "trainer", urgent: !!urgent }; }
function sndEv(n, pan, vol) { return { sound: n, pan: pan || 0, vol: vol === undefined ? 1 : vol }; }
function pick(r, list) { return list[Math.floor(r() * list.length) % list.length]; }

// The name of a key, in words, and {key} in a text.
function keyName(s, a) { return (s.arrows && s.namesArrows[a]) || s.names[a] || a; }
function fill(s, text) { return String(text).replace(/\{(\w+)\}/g, function (m, a) { return keyName(s, a); }); }
function attackOf(s, kind) { return s.attacks[kind] || s.calls[kind]; }
function step(s) { return s.lesson.steps[s.step]; }

function start(s) { s.step = 0; s.good = 0; s.tries = 0; return sayStep(s); }
function sayStep(s) {
  var st = step(s), ev = [sayEv(fill(s, st.say), "trainer", true)];
  s.count = 0; s.stage = 0; s.phase = "listen"; s.wait = 0.6; s.wind = null; s.goodStep = 0;
  if (st.done) { s.over = true; ev.push(sndEv("bell", 0, 0.6)); s.passed(s); return ev; }
  if (st.practice) { s.practice = { left: st.practice, next: 0, att: null }; s.phase = "practice"; s.tries += st.practice; }
  return ev;
}
// The rising tone: press at the very top.
function windStep(s, dt, ev) {
  s.wind.t += dt; var band = Math.floor(Math.min(1, s.wind.t / s.wind.len) * 8);
  if (band !== s.wind.band) { s.wind.band = band; ev.push({ tone: band / 8 }); }
}
function windQuality(w) { return 1 - Math.abs(1 - w.t / w.len) * 3; }
function tick(s, dt, busy) {
  var st = step(s), ev = [];
  s.t += dt;
  if (busy && s.phase !== "practice" && s.phase !== "wind") return ev;
  if (s.phase === "listen") { s.wait -= dt; if (s.wait <= 0) { s.phase = st.wind ? "wind" : "wait"; if (st.sound) ev.push(sndEv(st.sound, st.pan || 0, 1)); if (st.wind) s.wind = { t: 0, len: 1.8, band: -1 }; } return ev; }
  if (s.phase === "next") { s.wait -= dt; if (s.wait <= 0) { s.step++; return sayStep(s); } return ev; }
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
      var kind = pick(s.rng, st.kinds); A = attackOf(s, kind);
      var pan = A.pan !== undefined ? A.pan : A.side ? pick(s.rng, [-0.8, 0.8]) : 0;
      p.att = { kind: kind, at: s.t + (A.call ? 2 : st.warn || 1.4), done: false }; p.left--;
      return [A.call ? sayEv(A.call, "trainer", true) : sndEv(A.cue, pan, 1)];
    }
    if (p.att && s.t > p.att.at + 0.25) {
      var a = p.att; p.att = null; p.next = s.t + (st.rest || 1.6); A = attackOf(s, a.kind);
      if (!a.done) return [sndEv("hit_body", 0, 0.6), sayEv("Too late. That was " + fill(s, A.word) + ".", "trainer", true)];
    }
  }
  return ev;
}
function key(s, a) {
  var st = step(s), ev = [];
  if (a === "repeat") { if (s.phase === "practice" || s.phase === "next") return ev; s.phase = "listen"; s.wait = 0.4; s.wind = null; return [sayEv(fill(s, st.say), "trainer", true)]; }
  if (s.phase === "practice") {
    var p = s.practice; if (!p.att || p.att.done) return ev;
    var A = attackOf(s, p.att.kind); p.att.done = true;
    if (A.right.indexOf(a) >= 0) { s.good++; s.goodStep++; return [sndEv(A.ok, 0, 0.8), sayEv("Good!", "trainer", true)]; }
    return [sndEv("hit_body", 0, 0.7), sayEv("Not that. That was " + fill(s, A.word) + ".", "trainer", true)];
  }
  if (s.phase === "wind") {
    if (a !== "space" && st.want.indexOf(a) < 0) return ev;
    var q = windQuality(s.wind), early = s.wind.t < s.wind.len * 0.8; s.wind = null;
    if (q > 0.75) { s.phase = "next"; s.wait = 0.4; return [sndEv(st.snd || "tap", 0, 0.9), sayEv(st.ok, "trainer", true)]; }
    s.phase = "listen"; s.wait = 2.5;
    return [sndEv("whiff", 0, 0.5), sayEv(early ? "Too early. Again. Wait for the very top of the tone." : "A little late. Again.", "trainer", true)];
  }
  if (s.phase !== "wait") return ev;
  if (s.stage === 1) {
    if (st.then.indexOf(a) >= 0) { s.phase = "next"; s.wait = 0.4; return [sndEv(st.snd2 || "hit_heavy", 0, 0.9), sayEv(st.ok, "trainer", true)]; }
    return a in s.names ? [sayEv(fill(s, st.next), "trainer", true)] : ev;
  }
  if (st.want.indexOf(a) >= 0) {
    s.count++;
    var snd = sndEv(st.snd || "click", 0, st.snd ? 0.9 : 0.6);
    if (st.times && s.count < st.times) return [snd];
    if (st.then) { s.stage = 1; return [snd]; }
    s.phase = "next"; s.wait = 0.4;
    return [snd, sayEv(st.ok, "trainer", true)];
  }
  if (a in s.names) return [sndEv("trip", 0, 0.3), sayEv(fill(s, st.wrong || "Not quite. Listen again: press R to repeat."), "trainer", true)];
  return ev;
}
return { keyName: keyName, step: step, start: start, tick: tick, key: key, windStep: windStep, windQuality: windQuality };
})();
if (typeof module !== "undefined") module.exports = LESSON;
