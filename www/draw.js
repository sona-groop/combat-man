// SPDX-License-Identifier: AGPL-3.0-or-later
// Combat Man: the pictures, drawn with a small "pen" that the Linux app (Cairo) and the
// web app (canvas) both provide: rect, circle, ring, line, poly, text.
// Pictures are only for sighted players: everything in them is also spoken.
// Copyright (C) 2026 Carol and Josh (jhdrummer3). All drawings are original.
"use strict";
var KOD = (function () {
var SKIN = [0.92, 0.75, 0.6], SKIN2 = [0.55, 0.36, 0.24], RED = [0.85, 0.12, 0.12], BLUE = [0.15, 0.3, 0.85], WHITE = [1, 1, 1], INK = [0.06, 0.06, 0.08], GOLD = [1, 0.82, 0.1], GREEN = [0.25, 0.8, 0.35];
function boxer(p, x, floor, face, trunks, skin, pose, s) {
  // face: 1 looks right, -1 looks left. pose: idle, punch, block, duck, down, slip
  s = s || 1;
  if (pose === "down") { p.rect(x - 60 * s, floor - 22 * s, 110 * s, 20 * s, skin); p.rect(x - 10 * s, floor - 24 * s, 34 * s, 22 * s, trunks); p.circle(x - 66 * s * face, floor - 14 * s, 16 * s, skin); return; }
  var duck = pose === "duck" ? 30 * s : 0, lean = pose === "slip" ? 18 * s * face : 0;
  var hip = floor - 120 * s + duck, sh = hip - 80 * s;
  p.rect(x - 14 * s, hip, 12 * s, 112 * s - duck, skin); p.rect(x + 4 * s, hip, 12 * s, 112 * s - duck, skin);
  p.rect(x - 18 * s, hip - 6 * s, 38 * s, 40 * s, trunks); p.rect(x - 18 * s, hip - 8 * s, 38 * s, 6 * s, WHITE);
  p.poly([[x - 24 * s + lean, sh], [x + 26 * s + lean, sh], [x + 18 * s, hip], [x - 16 * s, hip]], skin);
  p.circle(x + lean, sh - 22 * s, 20 * s, skin);
  p.circle(x + lean + 8 * s * face, sh - 26 * s, 3 * s, INK);
  var gx = x + lean + 30 * s * face, gy = sh + 6 * s;
  if (pose === "punch") { p.line(x + lean + 10 * s * face, sh + 10 * s, x + lean + 78 * s * face, sh - 8 * s, skin, 10 * s); p.circle(x + lean + 84 * s * face, sh - 8 * s, 13 * s, trunks); p.circle(gx - 12 * s * face, gy + 10 * s, 12 * s, trunks); }
  else if (pose === "block") { p.circle(x + lean + 16 * s * face, sh - 26 * s, 13 * s, trunks); p.circle(x + lean + 26 * s * face, sh - 10 * s, 13 * s, trunks); }
  else { p.circle(gx, gy - 12 * s, 12 * s, trunks); p.circle(gx - 16 * s * face, gy + 6 * s, 12 * s, trunks); }
}
function bar(p, x, y, w, label, v, c, contrast) {
  p.text(label, x, y - 4, 13, contrast ? [1, 1, 0] : WHITE);
  p.rect(x, y, w, 12, [0.25, 0.25, 0.28]); p.rect(x, y, w * Math.max(0, Math.min(1, v / 100)), 12, v < 30 ? RED : c);
}
function ring(p, f, w, h, contrast) {
  p.rect(0, 0, w, h, contrast ? [0, 0, 0] : [0.07, 0.07, 0.12]);
  // Crowd and lights.
  if (!contrast) for (var i = 0; i < 70; i++) { var cx = (i * 97) % w, cy = 110 + ((i * 53) % 90); p.circle(cx, cy, 7, [0.18 + (i % 3) * 0.05, 0.16, 0.2]); }
  var floor = h - 40;
  p.rect(30, floor, w - 60, 20, contrast ? [0.3, 0.3, 0.3] : [0.85, 0.85, 0.88]); p.rect(30, floor + 20, w - 60, 20, contrast ? [0.2, 0.2, 0.2] : [0.15, 0.25, 0.55]);
  p.rect(36, floor - 190, 12, 190, [0.6, 0.6, 0.65]); p.rect(w - 48, floor - 190, 12, 190, [0.6, 0.6, 0.65]);
  [60, 110, 160].forEach(function (y, k) { p.line(42, floor - y, w - 42, floor - y, [RED, WHITE, BLUE][k], 4); });
  // The two boxers: closer together when they are up close.
  var gap = [130, 230, 330][f.distance], mid = w / 2;
  var yx = mid - gap / 2, tx = mid + gap / 2;
  var yPose = f.phase === "down" && f.down === f.you ? "down" : f.you.block ? "block" : f.you.def === "duck" ? "duck" : f.you.def ? "slip" : f.t < f.you.busyUntil ? "punch" : "idle";
  var tPose = f.phase === "down" && f.down === f.them ? "down" : f.attack && f.attack.at - f.t < 0.15 ? "punch" : f.t < f.them.busyUntil ? "punch" : "idle";
  boxer(p, yx, floor, 1, RED, SKIN, yPose, 1);
  boxer(p, tx, floor, -1, BLUE, SKIN2, tPose, 1);
  if (f.attack) { var side = f.attack.side, ax = mid + side * 40; p.ring(ax, floor - 200, 14, GOLD, 4); p.text("!", ax, floor - 193, 20, GOLD, "center"); }
  // Scoreboard.
  p.rect(0, 0, w, 96, contrast ? [0, 0, 0] : [0.02, 0.02, 0.05]);
  bar(p, 20, 30, w * 0.3, "YOU  health", f.you.hp, GREEN, contrast); bar(p, 20, 66, w * 0.3, "stamina", f.you.stam, GOLD, contrast);
  bar(p, w * 0.66, 30, w * 0.3, "HIM  health", f.them.hp, GREEN, contrast); bar(p, w * 0.66, 66, w * 0.3, "stamina", f.them.stam, GOLD, contrast);
  var left = Math.max(0, Math.ceil(f.roundLen - f.clock)), mm = Math.floor(left / 60), ss = ("0" + (left % 60)).slice(-2);
  p.text("ROUND " + f.round + " / " + f.rounds, w / 2, 34, 18, contrast ? [1, 1, 0] : WHITE, "center");
  p.text(f.phase === "down" ? "COUNT " + f.count : mm + ":" + ss, w / 2, 74, 28, f.phase === "down" ? RED : GOLD, "center");
}
function drill(p, d, w, h, contrast) {
  p.rect(0, 0, w, h, contrast ? [0, 0, 0] : [0.18, 0.16, 0.15]);
  p.rect(0, h - 60, w, 60, contrast ? [0.2, 0.2, 0.2] : [0.4, 0.3, 0.22]);
  var cx = w / 2, fl = h - 60;
  if (d.id === "speedbag") { p.rect(cx - 90, 60, 180, 16, [0.45, 0.3, 0.2]); p.line(cx, 76, cx, 100, WHITE, 3); p.circle(cx, 140, 40, RED); boxer(p, cx - 120, fl, 1, RED, SKIN, d.hit ? "punch" : "block", 0.9); }
  else if (d.id === "heavybag") { p.line(cx + 40, 30, cx + 40, 80, [0.6, 0.6, 0.6], 4); p.rect(cx + 5, 80, 70, 200, [0.55, 0.12, 0.12]); boxer(p, cx - 110, fl, 1, RED, SKIN, d.wind ? "idle" : "punch", 1);
    if (d.wind) { var k = Math.min(1, d.wind.t / d.wind.len); p.rect(30, 30, 30, 200, [0.3, 0.3, 0.3]); p.rect(30, 30 + 200 * (1 - k), 30, 200 * k, k > 0.9 ? GREEN : GOLD); } }
  else if (d.id === "rope") { boxer(p, cx, fl - (d.hit ? 20 : 0), 1, RED, SKIN, "idle", 1); var a = (d.t / Math.max(0.3, d.beat)) * Math.PI * 2; p.ring(cx, fl - 130, 110 + Math.sin(a) * 10, [0.9, 0.9, 0.9], 3); }
  else if (d.id === "mitts") { boxer(p, cx - 90, fl, 1, RED, SKIN, "punch", 1); boxer(p, cx + 90, fl, -1, [0.2, 0.2, 0.2], SKIN2, "block", 1); if (d.call) p.text(d.call[0].toUpperCase(), cx, 60, 34, GOLD, "center"); }
  var left = Math.max(0, Math.ceil(d.len - d.t));
  p.text(d.phase === "intro" ? "PRESS SPACE" : left + " s", 20, 40, 26, GOLD);
  p.text("Score " + (Math.round(d.score * 10) / 10) + " of " + d.tries, w - 20 - 160, 40, 20, WHITE);
}
// The cage (1.6.0): the fence, the two fighters where the fight is, and both of their bars.
function cage(p, s, w, h, contrast) {
  var fl = h - 50, pos = s.pos, y = s.you, b = s.them, line = contrast ? [0.45, 0.45, 0.45] : [0.32, 0.34, 0.38];
  p.rect(0, 0, w, h, contrast ? [0, 0, 0] : [0.07, 0.07, 0.1]);
  for (var i = -4; i < w / 40 + 1; i++) { p.line(i * 40, fl, i * 40 + 160, fl - 210, line, 1.5); p.line(i * 40 + 160, fl, i * 40, fl - 210, line, 1.5); }
  p.rect(0, fl - 216, w, 8, RED); p.rect(0, fl, w, 50, contrast ? [0.25, 0.25, 0.25] : [0.75, 0.76, 0.8]);
  var bottom = /^(guard|sidebot|mounted|backbot)$/.test(pos), ground = pos !== "stand" && pos !== "cage", hit = s.t < y.busyUntil, his = s.attack && s.attack.at - s.t < 0.2, c = w / 2;
  if (s.over && s.result !== "draw" && /KO|submission/.test(s.how)) { var lost = s.result === "them"; boxer(p, c - 100, fl, 1, RED, SKIN, lost ? "down" : "idle", 1); boxer(p, c + 100, fl, -1, BLUE, SKIN2, lost ? "idle" : "down", 1); }
  else if (ground && bottom) { boxer(p, c - 30, fl, 1, RED, SKIN, "down", 1); boxer(p, c + 45, fl, -1, BLUE, SKIN2, his ? "punch" : "duck", 1); }
  else if (ground) { boxer(p, c + 30, fl, -1, BLUE, SKIN2, "down", 1); boxer(p, c - 45, fl, 1, RED, SKIN, hit ? "punch" : "duck", 1); }
  else {
    var x = pos === "cage" ? (s.hold === "you" ? w - 190 : 110) : c - 110, g = pos === "cage" ? 80 : 220;
    boxer(p, x, fl, 1, RED, SKIN, hit ? "punch" : s.counterUntil > s.t || y.counterUntil > s.t ? "block" : "idle", 1);
    boxer(p, x + g, fl, -1, BLUE, SKIN2, his ? "punch" : "idle", 1);
  }
  if (s.attack) { p.ring(c, fl - 240, 15, GOLD, 4); p.text("!", c, fl - 233, 20, GOLD, "center"); }
  var m = (s.mine && s.mine.wind) || s.lock;
  if (m) { var k = Math.min(1, m.t / m.len); p.rect(20, 110, 24, 180, [0.3, 0.3, 0.3]); p.rect(20, 110 + 180 * (1 - k), 24, 180 * k, s.lock ? RED : k > 0.9 ? GREEN : GOLD); }
  [[y, 20, RED], [b, w - 260, BLUE]].forEach(function (f) { bar(p, f[1], 22, 240, f[0].name, f[0].hp, f[2], contrast); bar(p, f[1], 54, 115, "Stamina", f[0].stam, GREEN, contrast); bar(p, f[1] + 125, 54, 115, "Legs", f[0].legs, GOLD, contrast); });
  var left = Math.max(0, Math.ceil(s.len - s.clock));
  p.text("ROUND " + s.round + " OF " + s.rounds, c, 30, 18, contrast ? [1, 1, 0] : GOLD, "center"); p.text(Math.floor(left / 60) + ":" + (left % 60 < 10 ? "0" : "") + left % 60, c, 62, 26, WHITE, "center");
}
// The Dojo (1.5.0): the mat, you and your partner, the score, and the squeeze or wind-up tone.
function dojo(p, s, w, h, contrast) {
  if (s.engine && s.kind !== "lesson") { cage(p, s, w, h, contrast); return; }
  var fl = h - 50, jj = s.art === "jiujitsu", you = jj ? [0.95, 0.95, 0.95] : RED, him = BLUE;
  p.rect(0, 0, w, h, contrast ? [0, 0, 0] : [0.12, 0.1, 0.08]);
  p.rect(0, fl, w, 50, contrast ? [0.25, 0.25, 0.25] : jj ? [0.2, 0.35, 0.6] : [0.78, 0.62, 0.38]);
  var bottom = jj && s.kind === "bout" && /bot|^guard$/.test(s.pos || ""), onTop = jj && s.kind === "bout" && !bottom;
  if (bottom) { boxer(p, w / 2 - 30, fl, 1, you, SKIN, "down", 1); boxer(p, w / 2 + 50, fl, -1, him, SKIN2, "duck", 1); }
  else if (onTop) { boxer(p, w / 2 + 30, fl, -1, him, SKIN2, "down", 1); boxer(p, w / 2 - 50, fl, 1, you, SKIN, "duck", 1); }
  else {
    var busy = s.t < (s.busyUntil || 0);
    boxer(p, w / 2 - 120, fl, 1, you, SKIN, busy ? "punch" : s.counterUntil > s.t ? "block" : "idle", 1);
    boxer(p, w / 2 + 120, fl, -1, him, SKIN2, s.attack && s.attack.at - s.t < 0.2 ? "punch" : "idle", 1);
  }
  if (s.attack || (s.practice && s.practice.att)) { p.ring(w / 2, fl - 230, 16, GOLD, 4); p.text("!", w / 2, fl - 222, 22, GOLD, "center"); }
  var w8 = s.wind || (s.mine && s.mine.wind) || s.lock;
  if (w8) { var k = Math.min(1, w8.t / w8.len); p.rect(30, 70, 30, 200, [0.3, 0.3, 0.3]); p.rect(30, 70 + 200 * (1 - k), 30, 200 * k, s.lock ? RED : k > 0.9 ? GREEN : GOLD); }
  p.text(String(s.title || "").toUpperCase(), 20, 36, 20, GOLD);
  var line = s.kind === "bout" ? "YOU " + s.you + "    HIM " + s.them + "    " + Math.max(0, Math.ceil(s.len - (s.clock || 0))) + " s"
    : s.kind === "drill" ? (s.phase === "intro" ? "PRESS SPACE" : Math.max(0, Math.ceil(s.len - s.t)) + " s    SCORE " + Math.round(s.score) + " OF " + s.tries)
    : "STEP " + ((s.step || 0) + 1) + " OF " + (s.lesson ? s.lesson.steps.length : 1);
  p.text(line, w / 2, 76, 24, contrast ? [1, 1, 0] : WHITE, "center");
}
function canvasPen(ctx) {
  var css = function (c) { return "rgb(" + Math.round(c[0] * 255) + "," + Math.round(c[1] * 255) + "," + Math.round(c[2] * 255) + ")"; };
  return {
    rect: function (x, y, w, h, c) { ctx.fillStyle = css(c); ctx.fillRect(x, y, w, h); },
    circle: function (x, y, r, c) { ctx.fillStyle = css(c); ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); ctx.fill(); },
    ring: function (x, y, r, c, w) { ctx.strokeStyle = css(c); ctx.lineWidth = w || 2; ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); ctx.stroke(); },
    line: function (x1, y1, x2, y2, c, w) { ctx.strokeStyle = css(c); ctx.lineWidth = w || 2; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); },
    poly: function (pts, c) { ctx.fillStyle = css(c); ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fill(); },
    text: function (s, x, y, size, c, align) { ctx.fillStyle = css(c); ctx.font = "bold " + Math.max(8, size) + "px sans-serif"; ctx.textAlign = align === "center" ? "center" : "left"; ctx.fillText(s, x, y); }
  };
}
return { ring: ring, drill: drill, dojo: dojo, canvasPen: canvasPen };
})();
if (typeof module !== "undefined") module.exports = KOD;
