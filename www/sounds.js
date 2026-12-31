// SPDX-License-Identifier: AGPL-3.0-or-later
// Combat Man: every sound is made here, uncompressed, at 48,000 samples a second in
// 24-bit stereo. The Linux app saves them as WAV files; Windows and Android play them with
// Web Audio. Nothing is squeezed into MP3 or OGG.
// Copyright (C) 2026 Carol and Josh (jhdrummer3). All sounds and tunes are original.
"use strict";
function KnockoutSounds() {
var RATE = 48000;
function buf(sec) { var n = Math.max(1, Math.ceil(sec * RATE)); return { l: new Float32Array(n), r: new Float32Array(n) }; }
var seed = 1;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function noise() { return rnd() * 2 - 1; }
function put(b, i, v, pan) { if (i < 0 || i >= b.l.length) return; var p = pan || 0; b.l[i] += v * Math.min(1, 1 - p); b.r[i] += v * Math.min(1, 1 + p); }
// A two-pole band-pass filter.
function bandpass(f, q) {
  var w = 2 * Math.PI * f / RATE, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a;
  var b0 = a / a0, b2 = -a / a0, a1 = -2 * c / a0, a2 = (1 - a) / a0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return function (x) { var y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
function lowpass(f) { var k = 1 - Math.exp(-2 * Math.PI * f / RATE), y = 0; return function (x) { y += k * (x - y); return y; }; }
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

// ---- The crowd ---------------------------------------------------------------------------------------------------
// Many people talking: band-passed noise with slow swells, a low rumble, and now and then a clap or a shout.
function crowd(sec, level, cheer) {
  var b = buf(sec), n = b.l.length;
  var voices = [];
  for (var v = 0; v < 14; v++) voices.push({ f: 350 + rnd() * 1900, q: 3 + rnd() * 4, pan: rnd() * 1.8 - 0.9, rate: 0.15 + rnd() * 0.6, ph: rnd() * 6.28, bp: null });
  voices.forEach(function (x) { x.bp = bandpass(x.f, x.q); x.bp2 = bandpass(x.f * 1.5, x.q); });
  var rumble = lowpass(180), air = lowpass(5000);
  for (var i = 0; i < n; i++) {
    var t = i / RATE, env = cheer ? Math.min(1, t / 0.25) * Math.exp(-Math.max(0, t - cheer) * 1.6) : 1;
    var lv = 0, rv = 0;
    for (var k = 0; k < voices.length; k++) {
      var x = voices[k], amp = 0.55 + 0.45 * Math.sin(x.ph + t * x.rate * 6.28) * Math.sin(x.ph * 2 + t * x.rate * 2.7);
      var s = (x.bp(noise()) + (cheer ? 0.6 * x.bp2(noise()) : 0)) * amp;
      lv += s * Math.min(1, 1 - x.pan); rv += s * Math.min(1, 1 + x.pan);
    }
    var low = rumble(noise()) * 1.6, top = (cheer ? air(noise()) * 0.25 : 0);
    var g = level * env * 0.11;
    b.l[i] += (lv * 0.35 + low + top) * g; b.r[i] += (rv * 0.35 + low + top) * g;
  }
  // Claps.
  var claps = Math.floor(sec * (cheer ? 60 : 3));
  for (var c = 0; c < claps; c++) {
    var at = Math.floor(rnd() * n), pan = rnd() * 1.8 - 0.9, hp = bandpass(1500 + rnd() * 1500, 1.2), cl = (cheer ? 0.12 : 0.05) * level * (cheer ? Math.exp(-Math.max(0, at / RATE - cheer) * 1.6) : 1);
    for (var j = 0; j < 400; j++) put(b, at + j, hp(noise()) * Math.exp(-j / 70) * cl, pan);
  }
  return b;
}
function loopify(b, fade) {
  var n = b.l.length, f = Math.floor(fade * RATE);
  for (var i = 0; i < f; i++) { var k = i / f; b.l[i] = b.l[i] * k + b.l[n - f + i] * (1 - k); b.r[i] = b.r[i] * k + b.r[n - f + i] * (1 - k); }
  return { l: b.l.subarray(0, n - f), r: b.r.subarray(0, n - f) };
}
function groan(sec) {
  var b = buf(sec), n = b.l.length, bp = bandpass(300, 2), bp2 = bandpass(520, 3);
  for (var i = 0; i < n; i++) { var t = i / RATE, e = Math.min(1, t / 0.15) * Math.exp(-t * 1.8), f = 1 - t * 0.2; var v = (bp(noise()) + bp2(noise()) * 0.6) * e * 0.5 * f; put(b, i, v, Math.sin(i * 0.0001) * 0.3); }
  return b;
}
function ooh(sec) {
  var b = buf(sec), n = b.l.length, bp = bandpass(420, 4), bp2 = bandpass(900, 5);
  for (var i = 0; i < n; i++) { var t = i / RATE, e = Math.sin(Math.PI * Math.min(1, t / sec)) * 0.55; put(b, i, (bp(noise()) + bp2(noise()) * 0.5) * e, 0); }
  return b;
}
// ---- Baseball ----------------------------------------------------------------------------------------------------
function crack(power, pan, dull) {
  var b = buf(0.9), body = bandpass(dull ? 600 : 1300 + power * 500, dull ? 2 : 6), ring = bandpass(dull ? 300 : 2800, 18);
  for (var i = 0; i < b.l.length; i++) {
    var t = i / RATE, click = i < 60 ? noise() * (1 - i / 60) : 0;
    var v = body(noise()) * Math.exp(-t * (dull ? 60 : 38)) * (0.9 + power) + ring(noise()) * Math.exp(-t * 22) * (dull ? 0.2 : 0.7) + click * 0.8;
    v += Math.sin(2 * Math.PI * (dull ? 140 : 210) * t) * Math.exp(-t * 30) * 0.5;
    put(b, i, v * 0.55, pan);
    if (!dull) put(b, i + Math.floor(0.09 * RATE), v * 0.12, -pan);   // the echo off the stands
  }
  return b;
}
function glove() {
  var b = buf(0.35), lp = lowpass(900), bp = bandpass(1800, 3);
  for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, (lp(noise()) * 2.2 * Math.exp(-t * 45) + bp(noise()) * Math.exp(-t * 90) * 0.6 + Math.sin(2 * Math.PI * 95 * t) * Math.exp(-t * 40) * 0.6) * 0.7, 0); }
  return b;
}
function swish() {
  var b = buf(0.35), bp = bandpass(1200, 1.5);
  for (var i = 0; i < b.l.length; i++) { var t = i / RATE, e = Math.sin(Math.PI * t / 0.35); put(b, i, bp(noise()) * e * 0.45, -0.6 + 1.2 * t / 0.35); }
  return b;
}
function windup() {
  var b = buf(0.6), bp = bandpass(3500, 1);
  for (var i = 0; i < b.l.length; i++) { var t = i / RATE, e = Math.exp(-Math.pow((t - 0.2) / 0.08, 2)) * 0.25 + Math.exp(-Math.pow((t - 0.45) / 0.05, 2)) * 0.4; put(b, i, bp(noise()) * e, 0); }
  return b;
}
// The ball on its way: a whoosh that grows as it comes. pan: left (-1) to right (1); height: low (-1) to high (1).
function pitchSound(pan, height, dur, start) {
  start = start || 0;
  var b = buf(start + dur + 0.05), base = 520 * Math.pow(2, height * 0.75), bp = bandpass(base * 2, 4), s0 = Math.floor(start * RATE);
  for (var i = 0; i < b.l.length - s0; i++) {
    var t = i / RATE, k = Math.min(1, t / dur), e = Math.pow(k, 2.2) * (t <= dur ? 1 : Math.max(0, 1 - (t - dur) / 0.03));
    var tone = Math.sin(2 * Math.PI * base * t) * 0.35 + Math.sin(2 * Math.PI * base * 2 * t) * 0.08;
    put(b, s0 + i, (tone * 0.7 + bp(noise()) * 0.9) * e * 0.45, pan * (0.4 + 0.6 * k));
  }
  return normalize(b, 0.6);
}
function meterTone(pos) { var b = buf(0.07), f = 400 * Math.pow(2, pos * 1.5); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, Math.sin(2 * Math.PI * f * t) * Math.min(1, (0.07 - t) * 60) * 0.25, 0); } return b; }
function click() { var b = buf(0.04); for (var i = 0; i < b.l.length; i++) put(b, i, Math.sin(i * 0.8) * Math.exp(-i / 80) * 0.3, 0); return b; }
// ---- The ballpark organ ------------------------------------------------------------------------------------------
function organ(b, t0, dur, midi, vol) {
  var f = mtof(midi), s0 = Math.floor(t0 * RATE), n = Math.floor(dur * RATE), vib = 5.5;
  for (var i = 0; i < n; i++) {
    var t = i / RATE, e = Math.min(1, t / 0.01) * Math.min(1, (dur - t) / 0.04), w = 2 * Math.PI * f * t * (1 + 0.003 * Math.sin(2 * Math.PI * vib * t));
    var v = Math.sin(w) + 0.6 * Math.sin(2 * w) + 0.35 * Math.sin(3 * w) + 0.25 * Math.sin(4 * w) + 0.12 * Math.sin(6 * w) + 0.08 * Math.sin(8 * w);
    var rot = 0.35 * Math.sin(2 * Math.PI * 6.7 * t);   // the spinning speaker
    put(b, s0 + i, v * e * vol * 0.12, rot);
  }
}
function tune(notes, tempo, vol, tail) {
  var beat = 60 / tempo, total = 0; notes.forEach(function (n) { total += n[1]; });
  var b = buf(total * beat + (tail || 0.6)), t = 0;
  notes.forEach(function (n) { if (n[0] !== null) { var chord = Array.isArray(n[0]) ? n[0] : [n[0]]; chord.forEach(function (m) { organ(b, t, n[1] * beat * 0.92, m, vol / Math.sqrt(chord.length)); }); } t += n[1] * beat; });
  return b;
}

// ---- Boxing sounds -----------------------------------------------------------------------------------------
function thump(f, decay, noiseAmt, len, pan) {
  var b = buf(len || 0.4), lp = lowpass(f * 3);
  for (var i = 0; i < b.l.length; i++) { var t = i / RATE; var v = Math.sin(2 * Math.PI * f * t * (1 - t * 0.8)) * Math.exp(-t * decay) + lp(noise()) * noiseAmt * Math.exp(-t * decay * 1.5); put(b, i, v, pan || 0); }
  return b;
}
function slap(bright, len) { var b = buf(len || 0.25), bp = bandpass(bright, 1.4); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, bp(noise()) * Math.exp(-t * 55) * 1.4 + (i < 50 ? noise() * (1 - i / 50) : 0), 0); } return b; }
function mix(a, b2, k) { var n = Math.max(a.l.length, b2.l.length), o = buf(n / RATE); for (var i = 0; i < n; i++) { o.l[i] = (a.l[i] || 0) + (b2.l[i] || 0) * k; o.r[i] = (a.r[i] || 0) + (b2.r[i] || 0) * k; } return o; }
function whoosh(len, f0, f1, q) { var b = buf(len), bp; for (var i = 0; i < b.l.length; i++) { var t = i / RATE, k = t / len, f = f0 + (f1 - f0) * k; if (i % 64 === 0) bp = bandpass(f, q || 2); put(b, i, bp(noise()) * Math.sin(Math.PI * k) * 0.9, 0); } return b; }
// ---- Punches, layer by layer (1.3.0) ----
// A real punch is several sounds at once: the arm swishing in, the puncher's short breath out ("tss"),
// the crack of leather on skin, the meaty smack, the deep thump of the body taking it, a grunt from the
// one who is hit, and the arena giving it back. o: { pre, swish, exhale, crack, crackF, smack, smackF,
// low, lowF, lowDecay, leather, grunt, gruntF, room, len, pan }. Every amount is 0 to about 1.5.
function highpass(f) { var lp = lowpass(f); return function (x) { return x - lp(x); }; }
function punch(o) {
  var pre = o.pre || 0.08, b = buf(pre + (o.len || 0.6)), n = b.l.length, s0 = Math.floor(pre * RATE), pan = o.pan || 0;
  // The arm coming in: a swish that rises in pitch and grows right up to the hit.
  if (o.swish) {
    var bp = null, sw = Math.floor(pre * RATE);
    for (var i = 0; i < sw; i++) {
      var k = i / sw; if (i % 48 === 0) bp = bandpass(380 + 1500 * k * k, 1.8);
      put(b, i, bp(noise()) * Math.pow(k, 2.4) * o.swish * 0.9, pan * (k - 0.5) * 0.6);
    }
  }
  // The puncher breathing out through the teeth, just before and through the hit.
  if (o.exhale) {
    var hp = highpass(3800), bpx = bandpass(6200, 1.2), e0 = Math.max(0, s0 - Math.floor(0.035 * RATE)), en = Math.floor(0.13 * RATE);
    for (var j = 0; j < en; j++) { var t = j / RATE, env = Math.min(1, t / 0.008) * Math.exp(-t * 26); put(b, e0 + j, (hp(noise()) * 0.5 + bpx(noise())) * env * o.exhale * 0.35, pan * 0.3); }
  }
  // The hit itself.
  var crack = bandpass(o.crackF || 3000, 0.9), smack = bandpass(o.smackF || 650, 1.3), smack2 = bandpass((o.smackF || 650) * 2.3, 2), leather = bandpass(1500, 2.2), lowNoise = lowpass((o.lowF || 90) * 2.5);
  var ph = 0, lf = o.lowF || 90, ld = o.lowDecay || 22;
  for (var m = 0; s0 + m < n; m++) {
    var tt = m / RATE, v = 0;
    var tr = m < 140 ? noise() * (1 - m / 140) : 0;   // the first three milliseconds: the crack
    v += (crack(noise()) * Math.exp(-tt * 260) + tr * 0.9) * (o.crack || 0);
    v += (smack(noise()) * Math.exp(-tt * 70) + smack2(noise()) * Math.exp(-tt * 110) * 0.5) * (o.smack || 0) * 1.6;
    v += leather(noise()) * Math.exp(-tt * 140) * (o.leather || 0) * 1.2;
    ph += 2 * Math.PI * lf * (1 + 1.6 * Math.exp(-tt * 45)) / RATE;   // the thump drops in pitch, like a chest or a drum
    v += (Math.sin(ph) * Math.exp(-tt * ld) + lowNoise(noise()) * Math.exp(-tt * ld * 1.4) * 0.6) * (o.low || 0);
    put(b, s0 + m, Math.tanh(v * 1.3) * 0.8, pan);
  }
  // The one who is hit: a short, low grunt, a voice through two mouth shapes.
  if (o.grunt) {
    var g0 = s0 + Math.floor(0.045 * RATE), gn = Math.floor(0.2 * RATE), f1 = bandpass(560, 5), f2 = bandpass(1150, 6), f3 = bandpass(2500, 7), gp = 0, gf = o.gruntF || 118;
    for (var q = 0; q < gn; q++) {
      var tg = q / RATE, eg = Math.min(1, tg / 0.015) * Math.exp(-Math.max(0, tg - 0.03) * 16);
      gp += gf * (1 - tg * 1.4) / RATE; var pulse = (gp % 1) * 2 - 1 + noise() * 0.35;   // a buzzing throat, with breath
      put(b, g0 + q, (f1(pulse) * 1.0 + f2(pulse) * 0.6 + f3(pulse) * 0.25) * eg * o.grunt * 0.9, -pan * 0.3);
    }
  }
  return room(b, o.room === undefined ? 0.22 : o.room);
}
// The arena: a few echoes off the walls and the stands, softer and darker each time, a little different left and right.
function room(b, amt) {
  if (!amt) return b;
  var n = b.l.length, tail = Math.floor(0.45 * RATE), o = buf((n + tail) / RATE);
  o.l.set(b.l); o.r.set(b.r);
  [[0.0297, 0.0313], [0.0371, 0.0359], [0.0411, 0.0437], [0.0533, 0.0497]].forEach(function (d) {
    [0, 1].forEach(function (ch) {
      var src = ch ? b.r : b.l, dst = ch ? o.r : o.l, D = Math.floor(d[ch] * RATE), line = new Float32Array(D), idx = 0, damp = 0;
      for (var i = 0; i < o.l.length; i++) {
        var x = i < n ? (b.l[i] + b.r[i]) * 0.5 : 0, y = line[idx];
        damp += 0.35 * (y - damp); line[idx] = x + damp * 0.72; idx = (idx + 1) % D;
        dst[i] += y * amt * 0.25;
      }
    });
  });
  return o;
}
// Each punch comes in three versions, a little different, so no two hits sound quite alike.
function vary(o, k) { var r = function (a) { return 1 + (rnd() * 2 - 1) * a; }, x = {}; for (var key in o) x[key] = o[key]; if (k) { ["crackF", "smackF", "lowF", "gruntF"].forEach(function (f) { if (x[f]) x[f] *= r(0.12); }); ["crack", "smack", "low", "grunt"].forEach(function (f) { if (x[f]) x[f] *= r(0.15); }); } return x; }
var PUNCH = {
  hit_jab: { pre: 0.06, swish: 0.6, exhale: 0.9, crack: 1.0, crackF: 3400, smack: 0.7, smackF: 850, low: 0.35, lowF: 130, lowDecay: 34, leather: 0.6, grunt: 0.25, room: 0.18, len: 0.45 },
  hit_head: { pre: 0.09, swish: 0.8, exhale: 0.8, crack: 1.1, crackF: 2900, smack: 1.0, smackF: 700, low: 0.6, lowF: 105, lowDecay: 26, leather: 0.5, grunt: 0.55, room: 0.22, len: 0.55 },
  hit_heavy: { pre: 0.12, swish: 1.0, exhale: 1.0, crack: 1.3, crackF: 2500, smack: 1.3, smackF: 560, low: 1.1, lowF: 82, lowDecay: 15, leather: 0.45, grunt: 0.9, gruntF: 108, room: 0.32, len: 0.8 },
  hit_body: { pre: 0.1, swish: 0.7, exhale: 0.9, crack: 0.45, crackF: 2000, smack: 1.1, smackF: 420, low: 1.3, lowF: 68, lowDecay: 13, leather: 0.3, grunt: 1.2, gruntF: 100, room: 0.2, len: 0.75 },
  block: { pre: 0.08, swish: 0.6, exhale: 0.5, crack: 0.35, crackF: 1900, smack: 0.45, smackF: 480, low: 0.7, lowF: 150, lowDecay: 38, leather: 1.3, grunt: 0, room: 0.15, len: 0.35 }
};
// A punch that misses: the glove tearing the air past your head, and the breath behind it.
function miss(k) {
  var len = 0.26 + rnd() * 0.06, b = buf(len + 0.1), n = Math.floor(len * RATE), bp = null, hp = highpass(3800), side = k % 2 ? 1 : -1;
  for (var i = 0; i < n; i++) {
    var x = i / n, f = 500 + 2600 * Math.sin(Math.PI * Math.min(1, x * 1.15)); if (i % 48 === 0) bp = bandpass(f, 2.2);
    var env = Math.pow(Math.sin(Math.PI * x), 3), breath = x < 0.5 ? Math.exp(-Math.pow((x - 0.22) / 0.12, 2)) * 0.25 : 0;
    put(b, i, bp(noise()) * env * 1.1 + hp(noise()) * breath, side * (x * 1.6 - 0.8));
  }
  return room(b, 0.12);
}
function bellRing() { var b = buf(2.6); [[0, 1], [0.0, 0.5]].forEach(function () {}); for (var i = 0; i < b.l.length; i++) { var t = i / RATE, e = Math.exp(-t * 1.6); var v = Math.sin(2 * Math.PI * 820 * t) + 0.6 * Math.sin(2 * Math.PI * 820 * 2.76 * t) * Math.exp(-t * 3) + 0.35 * Math.sin(2 * Math.PI * 820 * 5.4 * t) * Math.exp(-t * 5) + 0.2 * Math.sin(2 * Math.PI * 1312 * t); put(b, i, v * e * (i < 40 ? i / 40 : 1) * 0.4, 0); } return b; }
var MAKERS = {
  crowd: function () { seed = 7; return loopify(crowd(16, 1, 0), 1.5); },
  cheer: function () { seed = 13; return crowd(3.0, 2.0, 0.8); },
  cheer_big: function () { seed = 17; return crowd(5, 3.0, 2.0); },
  ooh: function () { seed = 23; return ooh(0.9); },
  bell: function () { return bellRing(); },
  // The warnings: a straight punch snaps from the center, a hook swooshes across, an uppercut rises, a body shot thumps low.
  cue_straight: function () { var b = buf(0.18); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, Math.sin(2 * Math.PI * 1400 * t) * Math.exp(-t * 30) * 0.6 + noise() * Math.exp(-t * 60) * 0.3, 0); } return b; },
  cue_hook: function () { seed = 31; return whoosh(0.32, 500, 1600, 3); },
  cue_upper: function () { var b = buf(0.35); for (var i = 0; i < b.l.length; i++) { var t = i / RATE, f = 300 + 1500 * t / 0.35; put(b, i, Math.sin(2 * Math.PI * f * t) * Math.sin(Math.PI * t / 0.35) * 0.55, 0); } return b; },
  cue_body: function () { return thump(95, 18, 0.3, 0.3); },
  thud: function () { seed = 59; var b = mix(mix(thump(55, 8, 1.2, 1.2), thump(40, 6, 0.6, 1.2), 0.7), slap(500, 0.3), 0.5); return room(b, 0.35); },
  steps: function () { seed = 61; var b = buf(0.7); [0, 0.22, 0.44].forEach(function (at, k) { var s0 = Math.floor(at * RATE), lp = lowpass(900); for (var i = 0; i < 4000; i++) put(b, s0 + i, lp(noise()) * Math.exp(-i / 500) * 1.4, k % 2 ? 0.3 : -0.3); }); return b; },
  guard: function () { seed = 67; return slap(500, 0.12); },
  slip: function () { seed = 71; return whoosh(0.2, 400, 900, 1.2); },
  duck: function () { seed = 73; return whoosh(0.25, 900, 300, 1.2); },
  tired: function () { seed = 79; var b = buf(0.6), bp = bandpass(700, 2); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, bp(noise()) * Math.sin(Math.PI * Math.min(1, t / 0.6)) * 0.6, 0); } return b; },
  clinch: function () { seed = 83; var b = buf(0.6); for (var k = 0; k < 6; k++) { var s0 = Math.floor(rnd() * 0.4 * RATE), bp = bandpass(600 + rnd() * 800, 2); for (var i = 0; i < 3000; i++) put(b, s0 + i, bp(noise()) * Math.exp(-i / 700), rnd() - 0.5); } return b; },
  heartbeat: function () { var b = buf(1.6); [0, 0.25, 0.8, 1.05].forEach(function (at, k) { var s0 = Math.floor(at * RATE); for (var i = 0; i < 6000; i++) { var t = i / RATE; put(b, s0 + i, Math.sin(2 * Math.PI * (k % 2 ? 50 : 60) * t) * Math.exp(-t * 22), 0); } }); return b; },
  clap10: function () { seed = 89; var b = buf(1.2); [0, 0.15, 0.3].forEach(function (at) { var s0 = Math.floor(at * RATE), bp = bandpass(1600, 1.5); for (var i = 0; i < 2500; i++) put(b, s0 + i, (bp(noise()) * 1.5 + Math.sin(i * 0.3) * 0.4) * Math.exp(-i / 300), 0); }); return b; },
  ringcard: function () { var b = buf(1.0); for (var i = 0; i < b.l.length; i++) { var t = i / RATE, f = 1800 + 900 * Math.sin(Math.PI * Math.min(1, t / 0.5)); put(b, i, Math.sin(2 * Math.PI * f * t) * Math.sin(Math.PI * t) * 0.35, 0); } return b; },
  getup: function () { seed = 97; return slap(400, 0.1); },
  bagtap: function () { seed = 101; return mix(slap(1500, 0.12), thump(220, 50, 0.4, 0.15), 0.6); },
  rope: function () { seed = 103; return whoosh(0.18, 1500, 3500, 2.5); },
  hop: function () { seed = 107; return thump(120, 40, 0.5, 0.15); },
  trip: function () { seed = 109; return mix(thump(80, 15, 0.7, 0.4), slap(600, 0.2), 0.6); },
  mitt: function () { seed = 113; return mix(slap(2600, 0.2), thump(200, 45, 0.4, 0.2), 0.6); },
  click: function () { return click(); },
  walkout: function () { return tune([[[48, 55, 60], 1], [[48, 55, 60], 0.5], [[51, 58, 63], 0.5], [[53, 60, 65], 1], [[51, 58, 63], 1], [[48, 55, 60], 2], [[55, 62, 67], 2], [[48, 55, 60], 2]], 96, 1, 1); },
  victory: function () { return tune([[[60, 64, 67], 0.5], [[60, 64, 67], 0.5], [[60, 64, 67], 0.5], [[65, 69, 72], 1.5], [[67, 71, 74], 1], [[72, 76, 79], 3]], 120, 1, 1); },
  defeat: function () { return tune([[[57, 60, 64], 1.5], [[55, 59, 62], 1.5], [[53, 57, 60], 3]], 70, 0.8, 1); },
  // The cage: the warnings of his kicks. A front kick thrusts forward, a roundhouse swings wide from one side, a low kick swishes along the floor.
  cue_front: function () { seed = 137; return mix(whoosh(0.24, 250, 1000, 2.5), thump(150, 30, 0.3, 0.12), 0.5); },
  cue_round: function () { seed = 139; return whoosh(0.45, 350, 2400, 3.5); },
  cue_low: function () { seed = 149; return whoosh(0.32, 140, 480, 1.8); },
  // On the ground: cloth sliding as he moves past your legs, a low rumble as he loads a sweep,
  // and a slow rising creak as he squeezes a submission.
  cue_slide: function () { seed = 151; var b = buf(0.45), bp = bandpass(2400, 0.8); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, bp(noise()) * Math.sin(Math.PI * t / 0.45) * (0.65 + 0.35 * Math.sin(2 * Math.PI * 11 * t)) * 0.8, 0); } return b; },
  cue_rumble: function () { seed = 157; return thump(52, 6, 0.6, 0.5); },
  cue_squeeze: function () { var b = buf(0.55); for (var i = 0; i < b.l.length; i++) { var t = i / RATE, f = 170 + 260 * t / 0.55; put(b, i, (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t)) * Math.sin(Math.PI * t / 0.55) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 23 * t)) * 0.45, 0); } return b; },
  kick: function () { seed = 163; return mix(slap(900, 0.22), thump(105, 20, 0.5, 0.3), 0.9); },
  mat: function () { seed = 167; return mix(thump(70, 11, 0.7, 0.45), slap(600, 0.25), 0.45); },
  cloth: function () { seed = 173; var b = buf(0.3), bp = bandpass(1800, 1); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, bp(noise()) * Math.sin(Math.PI * t / 0.3) * 0.7, 0); } return b; },
  tap: function () { seed = 179; var b = buf(0.6); [0, 0.17, 0.34].forEach(function (at) { var s0 = Math.floor(at * RATE), lp = lowpass(1400); for (var i = 0; i < 3000; i++) put(b, s0 + i, (lp(noise()) * 1.5 + Math.sin(i * 0.05)) * Math.exp(-i / 500) * 0.6, 0); }); return b; }
};
Object.keys(PUNCH).forEach(function (name, i) {
  [0, 1, 2].forEach(function (k) {
    MAKERS[name + (k ? "_" + (k + 1) : "")] = function () { seed = 401 + i * 37 + k * 11; var b = punch(vary(PUNCH[name], k)); return name === "hit_heavy" ? mix(b, ooh(0.9), 0.1) : b; };
  });
});
[0, 1, 2].forEach(function (k) { MAKERS["whiff" + (k ? "_" + (k + 1) : "")] = function () { seed = 37 + k * 5; return miss(k); }; });
MAKERS.bell_end = function () { return MAKERS.bell(); };
// Backups for the recorded kicks, takedowns and cage (1.6.0), and the cage warnings.
MAKERS.kick_2 = function () { seed = 191; return mix(slap(800, 0.22), thump(95, 20, 0.5, 0.3), 0.9); };
MAKERS.kick_3 = function () { seed = 193; return mix(slap(1000, 0.22), thump(115, 20, 0.5, 0.3), 0.9); };
MAKERS.takedown = function () { seed = 197; return mix(thump(60, 9, 1.0, 0.9), slap(500, 0.3), 0.5); };
MAKERS.takedown_2 = function () { seed = 199; return mix(thump(55, 8, 1.0, 0.9), slap(450, 0.3), 0.5); };
MAKERS.takedown_3 = function () { seed = 211; return mix(thump(65, 10, 1.0, 0.9), slap(550, 0.3), 0.5); };
MAKERS.cage = function () { var b = buf(1.0); seed = 223; for (var k = 0; k < 18; k++) { var s0 = Math.floor(rnd() * 0.7 * RATE), f = 1800 + rnd() * 3000; for (var i = 0; i < 4000; i++) { var t = i / RATE; put(b, s0 + i, Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 40) * 0.25 + noise() * Math.exp(-t * 90) * 0.2, 0); } } return b; };
MAKERS.cage_2 = function () { return MAKERS.cage(); };
// The MMA warnings: he shoots for your legs (a fast low rush of feet), and a punch coming down at you on the ground.
MAKERS.cue_shoot = function () { seed = 227; var b = buf(0.4); [0, 0.09, 0.18].forEach(function (at, k) { var s0 = Math.floor(at * RATE), lp = lowpass(700); for (var i = 0; i < 3500; i++) put(b, s0 + i, lp(noise()) * Math.exp(-i / 700) * (0.8 + k * 0.3), 0); }); return mix(b, whoosh(0.4, 200, 700, 1.5), 0.6); };
// He reaches around you: a low growl, and then a jump up. Nothing else in the game sounds like it.
MAKERS.cue_grab = function () { seed = 233; var b = buf(0.6), lp = lowpass(500), ph = 0; for (var i = 0; i < b.l.length; i++) { var t = i / RATE, f = t < 0.36 ? 82 + 20 * t : 90 + 900 * (t - 0.36); ph += f / RATE; var saw = 2 * (ph % 1) - 1; put(b, i, (saw * 0.5 * (0.65 + 0.35 * Math.sin(2 * Math.PI * 27 * t)) + lp(noise()) * 0.35) * Math.min(1, t * 25) * Math.min(1, (0.6 - t) * 12) * 0.75, 0); } return b; };
MAKERS.cue_gnp = function () { seed = 229; return mix(whoosh(0.22, 1600, 400, 2), thump(90, 25, 0.3, 0.15), 0.4); };
// 1.7.0: a prize (a rising sparkle), and an achievement (a short fanfare with a sparkle).
function sparkle(notes, step, sec) { var b = buf(sec); notes.forEach(function (f, k) { var s0 = Math.floor(k * step * RATE); for (var i = 0; i + s0 < b.l.length; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 9)) * Math.exp(-t * 5) * Math.min(1, t * 400) * 0.35, (k % 2 ? 0.4 : -0.4)); } }); return b; }
MAKERS.prize = function () { return sparkle([1047, 1319, 1568, 2093], 0.08, 1.2); };
MAKERS.achievement = function () { return sparkle([523, 523, 784, 1047, 1319, 1568, 2093], 0.13, 2.0); };
var SOUND_NAMES = Object.keys(MAKERS);
// Real recordings (1.3.1; misses and footsteps 1.3.2): these play from www/sounds/NAME.wav, cut from CC0 recordings by Joseph Sardin
// (BigSoundBank.com) by scripts/make-recordings.py; www/sounds/SOURCES.md says which. The sound made
// here is only a backup, for when a file cannot be read.
var RECORDED = ["hit_jab", "hit_head", "hit_heavy", "hit_body", "block", "whiff"].reduce(function (l, n) { return l.concat([n, n + "_2", n + "_3"]); }, []).concat(["thud", "bell", "bell_end", "crowd", "steps"],
  // 1.6.0: kicks, takedowns, the mat and the cage.
  ["kick", "kick_2", "kick_3", "takedown", "takedown_2", "takedown_3", "mat", "cage", "cage_2"]);
var GUIDE = { bell: "the bell starts and ends each round", cue_straight: "a sharp snap from straight ahead: a jab or right hand is coming, slip or block", cue_hook: "a swoosh from one side: a hook is coming from that side, duck",
  cue_upper: "a rising whoop: an uppercut is coming, lean back", cue_body: "a low thump: a body shot is coming, block", whiff: "a punch misses", block: "a punch hits the gloves",
  hit_jab: "a jab lands", hit_head: "a punch lands", hit_heavy: "a big punch lands", hit_body: "a punch to the body", thud: "a boxer hits the canvas", steps: "footsteps: someone moves in or out",
  heartbeat: "you are hurt", clap10: "ten seconds left in the round", bagtap: "the speed bag", rope: "the jump rope", mitt: "a punch on the trainer's mitt",
  cue_grab: "a low growl that jumps up: he is reaching around you to pick you up, duck", cue_front: "a thrusting whoosh: a front kick, middle block",
  cue_round: "a wide swoosh from one side: a roundhouse kick to the head, block high", cue_low: "a low swish along the floor: a low kick, block low",
  cue_slide: "cloth sliding on one side: he is passing or moving around you, frame and shrimp toward it", cue_rumble: "a low rumble: he is loading a sweep or a bridge, keep your base",
  cue_squeeze: "a rising creak: a submission is coming, escape", kick: "a kick lands", mat: "bodies hit the mat", cloth: "grips and cloth", tap: "a tap out",
  kick_2: "a kick lands", kick_3: "a kick lands", takedown: "a takedown: bodies slam onto the mat", cage: "the cage rattles: someone is pressed against it",
  prize: "you win a prize", achievement: "you reach an achievement",
  cue_shoot: "in the cage, a fast low rush of feet: he shoots for a takedown, sprawl with the Down arrow", cue_gnp: "on the ground, a punch coming down at you: cover up with the Up arrow" };
var LEVEL = { crowd: 0.3, cheer: 0.7, cheer_big: 0.9, ooh: 0.45, click: 0.3, bell: 0.8, cue_straight: 0.75, cue_hook: 0.8, cue_upper: 0.75, cue_body: 0.85, whiff: 0.6, block: 0.8,
  hit_jab: 0.8, hit_head: 0.88, hit_heavy: 0.97, hit_body: 0.93, thud: 0.95, steps: 0.5, guard: 0.4, slip: 0.45, duck: 0.45, tired: 0.5, clinch: 0.5, heartbeat: 0.7, clap10: 0.6, ringcard: 0.35,
  getup: 0.3, bagtap: 0.7, rope: 0.65, hop: 0.5, trip: 0.7, mitt: 0.85, walkout: 0.6, victory: 0.65, defeat: 0.55,
  cue_grab: 0.95, cue_front: 0.8, cue_round: 0.8, cue_low: 0.75, cue_slide: 0.7, cue_rumble: 0.85, cue_squeeze: 0.75, kick: 0.9, mat: 0.9, cloth: 0.45, tap: 0.85,
  prize: 0.55, achievement: 0.6, takedown: 0.95, cage: 0.7, cue_shoot: 0.85, cue_gnp: 0.8 };
function normalize(b, peak) {
  var m = 0; for (var i = 0; i < b.l.length; i++) m = Math.max(m, Math.abs(b.l[i]), Math.abs(b.r[i]));
  if (m > 0) { var k = peak / m; for (var j = 0; j < b.l.length; j++) { b.l[j] *= k; b.r[j] *= k; } }
  return b;
}
function make(name) { return normalize((MAKERS[name] || MAKERS.click)(), LEVEL[name] || LEVEL[name.replace(/_[23]$/, "")] || 0.8); }
LEVEL.bell_end = LEVEL.bell;
// A rising tone for the heavy bag: pos 0 (low) to 1 (the top).
function windTone(pos) { var b = buf(0.12), f = 220 * Math.pow(2, pos * 2); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, Math.sin(2 * Math.PI * f * t) * Math.min(1, (0.12 - t) * 40) * (pos >= 0.99 ? 0.4 : 0.25), 0); } return b; }
function wavBytes(b) {
  var n = b.l.length, out = new Uint8Array(44 + n * 6), v = new DataView(out.buffer);
  var w = function (o, s) { for (var i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 6, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); w(36, "data"); v.setUint32(40, n * 6, true);
  for (var i = 0, o = 44; i < n; i++) for (var c = 0; c < 2; c++) { var x = Math.max(-1, Math.min(1, (c ? b.r : b.l)[i])), s = Math.round(x * 8388607); if (s < 0) s += 16777216; out[o++] = s & 255; out[o++] = (s >> 8) & 255; out[o++] = (s >> 16) & 255; }
  return out;
}
return { RATE: RATE, SOUND_NAMES: SOUND_NAMES, RECORDED: RECORDED, GUIDE: GUIDE, make: make, windTone: windTone, wavBytes: wavBytes };
}
var SK = KnockoutSounds();
if (typeof module !== "undefined") module.exports = SK;
