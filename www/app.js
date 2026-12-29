// SPDX-License-Identifier: AGPL-3.0-or-later
// Combat Man for Windows and Android (and a web browser, with the browser's voices).
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// The rules, sounds and pictures are the same files the Linux app uses.
"use strict";
const $ = id => document.getElementById(id);
const KEY = "sonaknockout";   // the save keeps the name from before 1.4.0 (Sona Knockout), so careers are kept

// ---- The host: Windows (Electron) or Android give us the AI announcer voices -------------------------------
const host = (() => {
  if (window.AppHost) return window.AppHost;
  const n = window.AppNative;
  if (n && n.request) {
    const waiting = {}; let next = 1; const listeners = [];
    window.appReply = (id, ok, data) => { const w = waiting[id]; if (!w) return; delete waiting[id]; let v = data; try { v = JSON.parse(data); } catch (e) { /* text */ } ok ? w.res(v) : w.rej(new Error(String(v))); };
    window.appEvent = data => { let v; try { v = JSON.parse(data); } catch (e) { return; } listeners.forEach(f => f(v)); };
    return { platform: "android", call: (m, a) => new Promise((res, rej) => { const id = next++; waiting[id] = { res, rej }; n.request(id, m, JSON.stringify(a || {})); }), on: f => listeners.push(f), screenReader: () => !!(n.isScreenReaderOn && n.isScreenReaderOn()) };
  }
  return { platform: "web", screenReader: () => false, on: () => {}, call: () => Promise.reject(new Error("not here")) };
})();
const WINDOWS = host.platform === "windows", ANDROID = host.platform === "android", TEST = !!host.test;

// ---- The announcers' voices ---------------------------------------------------------------------------------------
const ROLES = [
  { id: "pbp", name: "Blow-by-blow announcer", voice: "en_US-ryan-high", pitch: 1, rate: 1.1 },
  { id: "color", name: "Color commentator", voice: "en_US-joe-medium", pitch: 0.9, rate: 1 },
  { id: "ring", name: "Ring announcer", voice: "en_US-hfc_male-medium", pitch: 0.8, rate: 0.9 },
  { id: "ref", name: "Referee", voice: "en_US-joe-medium", pitch: 0.75, rate: 1.2 },
  { id: "trainer", name: "Your trainer", voice: "en_US-kristin-medium", pitch: 1.1, rate: 1.05 }
];
const PIPER_VOICES = [["en_US-ryan-high", "Ryan, United States"], ["en_US-joe-medium", "Joe, United States"], ["en_US-hfc_male-medium", "Hal, United States"], ["en_US-kristin-medium", "Kristin, United States"],
  ["en_US-lessac-medium", "Lessac, United States"], ["en_US-amy-medium", "Amy, United States"], ["en_US-hfc_female-medium", "Faith, United States"], ["en_GB-alan-medium", "Alan, England"],
  ["en_GB-northern_english_male-medium", "Northern English man"], ["en_GB-cori-high", "Cori, England"]];
const DEFAULTS = { level: "Rookie", roundLen: 120, speech: true, announcers: true, piper: true, voiceKind: "", arrows: false, dodgeArrows: false, voices: {}, phoneVoices: {}, callRate: 1, rate: 1,
  sounds: true, volume: 85, crowd: true, crowdVolume: 40, music: true, pictures: true, large: false, contrast: false };
function fill(s) { s = s && typeof s === "object" ? s : {}; for (const k in DEFAULTS) if (!(k in s) || typeof s[k] !== typeof DEFAULTS[k]) s[k] = JSON.parse(JSON.stringify(DEFAULTS[k])); ROLES.forEach(r => { if (!s.voices[r.id]) s.voices[r.id] = r.voice; }); if (["piper", "reader", "system"].indexOf(s.voiceKind) < 0) s.voiceKind = s.piper === false || !window.AppHost ? "system" : "piper"; return s; }
let S, career = null, firstRun = false;
try { const raw = JSON.parse(localStorage.getItem(KEY)); S = fill(raw && raw.settings); career = KO.fixCareer(raw && raw.career); firstRun = !raw; } catch (e) { S = fill(null); firstRun = true; }
if (firstRun) S.speech = !host.screenReader();
if (TEST) { S.sounds = false; S.crowd = false; S.speech = false; S.music = false; }
function persist() { try { localStorage.setItem(KEY, JSON.stringify({ settings: S, career })); } catch (e) { /* full */ } }

// ---- Sound: real recordings from www/sounds (uncompressed WAV), and the rest made by sounds.js --------------------
let ac = null; const sbuf = {}; let crowdSrc = null, crowdGain = null;
function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SK.RATE }); } catch (e) { try { ac = new AudioContext(); } catch (e2) { ac = null; } } } if (ac && ac.state === "suspended") ac.resume(); return ac; }
function toBuffer(b) { const a = audio(); if (!a) return null; const x = a.createBuffer(2, b.l.length, SK.RATE); x.copyToChannel(b.l, 0); x.copyToChannel(b.r, 1); return x; }
function playBuf(buffer, vol, pan) {
  const a = audio(); if (!a || !buffer) return null;
  const src = a.createBufferSource(); src.buffer = buffer; const g = a.createGain(); g.gain.value = vol;
  let node = src.connect(g);
  if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node = node.connect(p); }
  node.connect(a.destination); src.start(); return src;
}
// The recordings are read once, ahead of time. Until one is ready, or if it cannot be read, the sound made by
// sounds.js plays instead, so a sound is never missing.
const rec = {};
function loadRecorded(name, done) {
  if (rec[name]) { if (done) done(rec[name]); return; }
  const a = audio(); if (!a) { rec[name] = "failed"; if (done) done(rec[name]); return; }
  rec[name] = "loading";
  const fail = () => { rec[name] = "failed"; if (done) done(rec[name]); };
  try {
    const x = new XMLHttpRequest(); x.open("GET", "sounds/" + name + ".wav"); x.responseType = "arraybuffer";
    x.onload = () => { if (!x.response || x.response.byteLength < 44 || (x.status && x.status !== 200)) { fail(); return; } a.decodeAudioData(x.response, b => { rec[name] = b; if (done) done(b); }, fail); };
    x.onerror = fail; x.send();
  } catch (e) { fail(); }
}
function loadAllRecorded() { if (TEST) return; let i = 0; const next = () => { if (i < SK.RECORDED.length) loadRecorded(SK.RECORDED[i++], () => setTimeout(next, 5)); }; next(); }
function bufferFor(name) {
  const r = rec[name]; if (r && r !== "loading" && r !== "failed") return r;
  if (SK.RECORDED.indexOf(name) >= 0 && !r) loadRecorded(name);
  if (!sbuf[name]) sbuf[name] = toBuffer(SK.make(name));
  return sbuf[name];
}
function play(name, pan, vol) {
  if (!S.sounds || TEST) return;
  playBuf(bufferFor(name), (vol === undefined ? 1 : vol) * S.volume / 100, pan);
}
// Make the misses ahead, one every 30 milliseconds, and read the recordings, so the first of each has no delay.
function warm(names) { if (TEST || !S.sounds) return; loadAllRecorded(); const n = names.find(x => !sbuf[x] && SK.RECORDED.indexOf(x) < 0); if (!n) return; sbuf[n] = toBuffer(SK.make(n)); setTimeout(() => warm(names), 30); }
function music(name) { if (!S.music || TEST) return; play(name, 0, 0.9); }
function crowd(level) {
  if (TEST) return;
  const a = audio(); if (!a) return;
  // The real crowd takes over from the made-up one as soon as it has been read.
  const want = bufferFor("crowd");
  if (crowdSrc && crowdSrc.buffer !== want) { try { crowdSrc.stop(); } catch (e) { /* stopped */ } crowdSrc.disconnect(); crowdSrc = null; }
  if (!crowdSrc) { crowdSrc = a.createBufferSource(); crowdSrc.buffer = want; crowdSrc.loop = true; if (!crowdGain) { crowdGain = a.createGain(); crowdGain.gain.value = 0; crowdGain.connect(a.destination); } crowdSrc.connect(crowdGain); crowdSrc.start(); }
  const target = S.crowd && level > 0 ? level * S.crowdVolume / 40 : 0;
  crowdGain.gain.setTargetAtTime(target, a.currentTime, 0.4);
}
const tones = {};
function windTone(pos) { if (!S.sounds || TEST) return; const k = Math.round(pos * 8); if (!tones[k]) tones[k] = toBuffer(SK.windTone(k / 8)); playBuf(tones[k], S.volume / 100, 0); }
function applyLooks() { document.body.classList.toggle("contrast", !!S.contrast); document.body.classList.toggle("big", !!S.large); }

// ---- Speaking: the app's own voice for help, and the announcers for the game ----------------------------------------
let alt = false;
function status(text) { alt = !alt; $("status").textContent = text + (alt ? "" : " "); }
function say(text, urgent) {
  if (!text) return; status(text);
  if (!S.speech) return;
  if (ANDROID && window.AppNative.speak) window.AppNative.speak(text, S.rate, !!urgent);
  else if (window.speechSynthesis && !TEST) { if (urgent) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = S.rate; u.lang = "en-US"; speechSynthesis.speak(u); }
}
function hush() { if (ANDROID && window.AppNative.stop) window.AppNative.stop(); else if (window.speechSynthesis) speechSynthesis.cancel(); }
let alt2 = false;
const booth = (() => {
  const queue = []; let playing = false, token = 0, cur = null, curItem = null; const cache = new Map();
  const role = id => ROLES.find(r => r.id === id) || ROLES[0];
  const kind = () => S.voiceKind === "reader" ? "reader" : S.voiceKind === "piper" && WINDOWS ? "piper" : "system";
  const usePiper = () => kind() === "piper";
  // How long a line may take, at most. Nothing waits longer, so a voice that never says it finished cannot stop the fight.
  const limit = (text, rate) => (2 + String(text).split(/\s+/).length * 0.5 / (rate || 1)) * 1000 + 4000;
  const wait = (p, ms) => new Promise(res => { let fin = false; const id = setTimeout(() => { if (!fin) { fin = true; res("late"); } }, ms); p.then(v => { if (!fin) { fin = true; clearTimeout(id); res(v); } }, () => { if (!fin) { fin = true; clearTimeout(id); res("failed"); } }); });
  // Your screen reader says it: the words go into a live region that NVDA, JAWS, Narrator and TalkBack read at once.
  function reader(text, who) {
    return new Promise(res => {
      const box = $("announce"); alt2 = !alt2; box.textContent = text + (alt2 ? "" : " ");
      setTimeout(res, TEST ? 15 : 600 + String(text).split(/\s+/).length * 60000 / (175 * 1.3 * S.callRate * role(who).rate));
    });
  }
  function synth(text, who) {
    const key = S.voices[who] + "|" + S.callRate + "|" + text;
    if (cache.has(key)) return cache.get(key);
    const p = host.call("synth", { text, voice: S.voices[who], rate: S.callRate * role(who).rate }).then(r => toBuffer2(r.wav));
    p.catch(() => cache.delete(key));
    cache.set(key, p); if (cache.size > 60) cache.delete(cache.keys().next().value);
    return p;
  }
  function toBuffer2(b64) { const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const a = audio(); return a.decodeAudioData(bytes.buffer); }
  function system(text, who) {
    return new Promise(res => {
      if (TEST) { setTimeout(res, 15); return; }
      const r = role(who);
      if (ANDROID) { host.call("say", { text, rate: S.callRate * r.rate, pitch: r.pitch, voice: S.phoneVoices[who] || "" }).then(res, res); return; }
      if (!window.speechSynthesis) { setTimeout(res, 300); return; }
      const u = new SpeechSynthesisUtterance(text); u.rate = S.callRate * r.rate; u.pitch = r.pitch; u.lang = "en-US"; u.onend = res; u.onerror = res; speechSynthesis.speak(u);
    });
  }
  async function pump() {
    if (playing) return; playing = true; const my = token;
    while (queue.length && my === token) {
      const item = queue.shift(), lim = limit(item.text, S.callRate * role(item.who).rate); curItem = item;
      if (kind() !== "reader") status(item.text);
      try {
        if (usePiper() && !TEST) {
          if (queue[0]) synth(queue[0].text, queue[0].who).catch(() => {});
          const buf = await wait(synth(item.text, item.who), 6000); if (my !== token) break;
          if (buf && buf !== "late" && buf !== "failed") await wait(new Promise(res => { cur = playBuf(buf, Math.min(1, S.volume / 80), 0); if (!cur) return res(); cur.onended = res; }), lim);
          else await wait(system(item.text, item.who), lim);
        } else if (kind() === "reader") await wait(reader(item.text, item.who), lim);
        else await wait(system(item.text, item.who), lim);
      } catch (e) { console.log("announcer: " + e); }
      if (cur) { try { cur.stop(); } catch (e) { /* done */ } cur = null; }
    }
    cur = null; playing = false;
  }
  return {
    // Urgent lines (the referee's count, a knockdown) go first and cut off small talk; old small talk is dropped.
    add(text, who, urgent) {
      if (!S.announcers) { status(text); return; }
      if (urgent) { for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].urgent) queue.splice(i, 1); if (cur && curItem && !curItem.urgent) { try { cur.stop(); } catch (e) { /* done */ } } queue.push({ text, who, urgent: true }); }
      else { if (queue.length >= 3) { const i = queue.findIndex(q => !q.urgent); if (i >= 0) queue.splice(i, 1); } queue.push({ text, who }); }
      pump();
    },
    busy: () => playing || queue.length > 0,
    stop() { token++; queue.length = 0; if (cur) { try { cur.stop(); } catch (e) { /* done */ } } cur = null; playing = false; if (ANDROID) host.call("hush", {}).catch(() => {}); else if (window.speechSynthesis) speechSynthesis.cancel(); }
  };
})();

// ---- Building pages -------------------------------------------------------------------------------------------------
let pageId = "", backFn = null;
function el(tag, props, kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) { if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else if (k === "on") e.addEventListener("click", props[k]); else if (props[k] !== null && props[k] !== undefined) e.setAttribute(k, props[k]); }
  for (const c of kids || []) if (c) e.appendChild(c);
  return e;
}
function btn(label, fn, cls, key) { const b = el("button", { type: "button", cls: cls || "", on: () => { play("click", 0, 0.5); fn(); }, "aria-keyshortcuts": key || null }); b.appendChild(el("span", { text: label })); return b; }
function para(t, cls) { return el("p", { text: t, cls: cls || "" }); }
function page(id, title, kids, focusEl, back) {
  pageId = id; backFn = back || null;
  const m = $("main"); m.textContent = "";
  const h = el("h1", { text: title, tabindex: "-1" }); m.appendChild(h);
  for (const k of kids) if (k) m.appendChild(k);
  document.title = title + " - " + KO.NAME;
  (focusEl || h).focus();
}
function check(label, on, fn) { const id = "c" + Math.random().toString(36).slice(2), c = el("input", { type: "checkbox", id }); c.checked = !!on; c.addEventListener("change", () => { fn(c.checked); persist(); }); return el("div", { cls: "check" }, [c, el("label", { for: id, text: label })]); }
function choose(label, options, value, fn) { const id = "s" + Math.random().toString(36).slice(2), s = el("select", { id }); for (const o of options) { const op = el("option", { value: String(o[0]), text: o[1] }); if (String(o[0]) === String(value)) op.selected = true; s.appendChild(op); } s.addEventListener("change", () => { fn(s.value); persist(); }); return el("div", { cls: "entry" }, [el("label", { for: id, text: label }), s]); }
function swatch(c) { const s = el("span", { cls: "swatch", "aria-hidden": "true" }); s.style.background = "rgb(" + c.map(x => Math.round(x * 255)).join(",") + ")"; return s; }

// ---- Making your boxer ------------------------------------------------------------------------------------------
function newBoxerPage() {
  const id = "nm", input = el("input", { id, type: "text", autocomplete: "off", maxlength: "30" }); input.value = career ? career.name : "";
  let stance = "orthodox";
  const make = btn("Start my career", () => {
    const name = input.value.trim() || "Kid Sona";
    career = KO.newCareer(name, stance, (Date.now() & 0x7fffffff) || 1); persist(); play("bell");
    homePage("Welcome to the fight game, " + name + ". Your first bout is on " + KO.CIRCUITS[0].name + ".");
  }, "main");
  input.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); make.click(); } });
  page("newboxer", "Your boxer", [para("Welcome to Combat Man! Make your boxer. You start on the amateur circuit and fight your way to a world title."),
    el("div", { cls: "entry" }, [el("label", { for: id, text: "Your boxer's name" }), input]),
    choose("Stance", [["orthodox", "Orthodox: left hand forward"], ["southpaw", "Southpaw: right hand forward"]], stance, v => { stance = v; }),
    choose("How hard", Object.keys(KO.LEVELS).map(k => [k, KO.LEVELS[k].name]), S.level, v => { S.level = v; }),
    make, career ? btn("Back", homePage) : null], input, career ? homePage : null);
  say("Welcome to Combat Man! Type your boxer's name, choose a stance and how hard, then Start my career.", true);
}

// ---- Home: the career ---------------------------------------------------------------------------------------------
function homePage(note) {
  stopAll();
  if (!career) { newBoxerPage(); return; }
  const c = career, opp = KO.nextOpponent(c), ci = KO.CIRCUITS[c.circuit];
  const next = KO.careerOver(c) ? "You are the world champion! Defend your title in a quick fight, or start a new career." : "Next fight: " + opp.name + ", " + opp.nick + ", a " + KO.STYLES[opp.style].name + ". " + ci.rounds + " rounds on " + ci.name + ".";
  const fightB = KO.careerOver(c) ? null : btn("1. Fight " + opp.name, () => beforeFight(() => startFight(opp, false)), "main", "1");
  page("home", c.name, [
    para(KO.record(c) + ". $" + c.money + ". Gym sessions before the fight: " + c.energy + ".", "money"), para(next),
    fightB, btn("2. Gym: train (" + c.energy + " sessions left)", gymPage, "", "2"), btn("3. Rest a week", () => { const t = KO.rest(c); persist(); play("bell", 0, 0.4); homePage(t); }, "", "3"),
    btn("4. Shop: gear", shopPage, "", "4"), btn("5. My record and profile", () => listPage("My boxer", KO.profile(c).concat(DOJO.profileLines(c), MMA.profileLines(c), ["", "Fight history:"], c.history.length ? c.history.map((h, i) => (i + 1) + ". " + (h.result === "you" ? "Won" : h.result === "them" ? "Lost" : "Drew") + " against " + h.opp + " by " + h.how + " in round " + h.round + ".") : ["No fights yet."])), "", "5"),
    btn("6. Quick fight: an exhibition, nothing at stake", () => beforeFight(quickPage), "", "6"),
    btn("0. Dojo: Karate, Jiu-Jitsu and Mixed Martial Arts", () => dojoPage(), "", "0"),
    btn("9. Challenges: special fights with a goal (" + KO.challengesDone(c) + " of " + KO.CHALLENGES.length + " done)", () => beforeFight(challengesPage), "", "9"), btn("7. Settings", settingsPage, "", "7"),
    btn("8. Tutorial: learn to box, step by step, with your trainer" + (c.tutorial ? "" : " (start here!)"), () => startTutorial(homePage), "", "8"), btn("Help", helpPage, "", "F1"),
    btn("Start a new career", newBoxerPage), WINDOWS ? btn("Quit", () => host.call("quit", {})) : null
  ], fightB || $("main").querySelector("button"));
  say((note ? note + " " : "") + c.name + ". " + KO.record(c) + ". " + next + " Press 1 to fight, 2 for the gym.", true);
}
function listPage(title, lines, back) {
  const b = btn("Back", back || homePage);
  page("list", title, lines.map(l => l ? para(l) : el("p", { text: " " })).concat([b]), null, back || homePage);
  say(title + ". " + lines.slice(0, 2).join(" ") + " Use Tab or your screen reader to read on.", true);
}
function challengesPage(note) {
  stopAll(); fight = null;
  const c = career, items = KO.challengeLines(c).map(l => btn(l.label, () => startFight(KO.challengeOpponent(l.id), false, false, l.id)));
  page("challenges", "Challenges", [para(KO.challengesDone(c) + " of " + KO.CHALLENGES.length + " done. The first time you meet a goal, you earn money and a stat goes up by 2. They do not count on your record.", "money"), ...items, btn("Back", homePage)], items[0], homePage);
  say((note ? note + " " : "") + "Challenges. " + KO.challengesDone(c) + " of " + KO.CHALLENGES.length + " done. Choose one.", true);
}
function quickPage() {
  const rng = KO.makeRng(Date.now() & 0x7fffffff);
  const picks = [["An easy opponent", 30], ["A tough opponent", 55], ["A world-class opponent", 80]].map(([label, lvl]) => btn(label, () => { const o = KO.newOpponent(rng, lvl, {}); o.circuit = lvl > 70 ? 3 : lvl > 50 ? 2 : 1; startFight(o, false, true); }));
  page("quick", "Quick fight", [para("An exhibition: it does not count on your record and pays nothing. Rounds: " + 4 + "."), ...picks, btn("Back", homePage)], picks[0], homePage);
  say("Quick fight. Choose your opponent.", true);
}

// ---- The fight -------------------------------------------------------------------------------------------------------
let fight = null, drill = null, tut = null, dj = null, timer = 0, lastT = 0, canvas = null, buttons = [];
function startFight(opp, sparring, quick, challenge) {
  hush(); booth.stop();
  fight = KO.newFight(career, opp, { level: S.level, roundLen: S.roundLen, sparring: !!sparring, rounds: quick ? 4 : undefined, challenge, dodgeArrows: dodging(), seed: (Date.now() & 0x7fffffff) || 1 });
  fight.quick = !!quick;
  warm(SK.SOUND_NAMES.filter(n => /^whiff/.test(n)));
  fightPage();
  run(KO.fightStart(fight));
  lastT = performance.now(); timer = setInterval(tick, 20);
  if (ANDROID && window.AppNative.keepAwake) window.AppNative.keepAwake(true);
}
function fightPage() {
  const f = fight;
  canvas = el("canvas", { width: "900", height: "480", role: "img", "aria-label": "The ring: both boxers, their health and stamina, and the round clock. Everything on it is also spoken.", hidden: S.pictures ? null : "hidden" });
  const row = el("div", { cls: "row" });
  buttons = KO.fightButtons(f).map((def, i) => { const b = el("button", { type: "button", on: () => act(i) }); b.appendChild(el("span", { text: def.label })); row.appendChild(b); return b; });
  page("fight", f.sparring ? "Sparring" : f.you.s.name + " against " + f.them.s.name, [canvas, row, el("div", { cls: "row" }, [btn("Leave the fight (Escape)", leaveFight)])], buttons[0], leaveFight);
  refresh();
}
function act(i) { const list = fight ? KO.fightButtons(fight) : drill ? KO.drillButtons(drill) : tut ? KO.tutorialButtons(tut) : dj ? DOJO.buttons(dj) : []; const def = list[i]; if (def) key(def.action); }
function key(action) {
  if (fight) run(KO.fightKey(fight, action));
  else if (drill) run(KO.drillKey(drill, action));
  else if (tut) run(KO.tutorialKey(tut, action));
  else if (dj) run(DOJO.key(dj, action));
}
// ---- The tutorial, offered before the first fight -------------------------------------------------------------
function beforeFight(go) {
  if (career.tutorial || career.skippedTutorial) { go(); return; }
  const take = btn("Take the tutorial with your trainer (about five minutes)", () => startTutorial(go), "main");
  page("offer", "Before your first fight", [para("Your trainer can teach you every sound and every key, one step at a time, before you step into the ring. You can take it again any time from the home screen."),
    take, btn("Skip it and go to the arena", () => { career.skippedTutorial = true; persist(); go(); }), btn("Back", homePage)], take, homePage);
  say("Before your first fight: would you like the tutorial with your trainer? It teaches every sound and key. Take the tutorial, or skip it and go to the arena.", true);
}
function startTutorial(after) {
  hush(); booth.stop(); fight = null; drill = null;
  tut = KO.newTutorial(career, dodging()); tut.after = after || homePage; loadAllRecorded();
  const row = el("div", { cls: "row" });
  buttons = KO.tutorialButtons(tut).map((def, i) => { const b = el("button", { type: "button", on: () => act(i) }); b.appendChild(el("span", { text: def.label })); row.appendChild(b); return b; });
  canvas = null;
  page("tutorial", "Tutorial with your trainer", [para("Listen to your trainer and press the key they ask for. R repeats. Escape leaves the tutorial."), row, el("div", { cls: "row" }, [btn("Leave the tutorial (Escape)", () => { stopAll(); tut = null; homePage(); })])], buttons[0], () => { stopAll(); tut = null; homePage(); });
  run(KO.tutorialStart(tut));
  lastT = performance.now(); if (!timer) timer = setInterval(tick, 20);
}
function tick() {
  const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  // An error must never stop the fight: it goes to the log, and the fight goes on.
  try {
    if (fight) run(KO.fightTick(fight, dt, booth.busy()));
    else if (drill) run(KO.drillTick(drill, dt, booth.busy()));
    else if (tut) run(KO.tutorialTick(tut, dt, booth.busy()));
    else if (dj) run(DOJO.tick(dj, dt, booth.busy()));
  } catch (e) { console.log("fight tick: " + (e && e.stack || e)); }
}
function run(evs) {
  for (const e of evs) {
    if (e.sound) play(e.sound, e.pan, e.vol);
    if (e.tone !== undefined) windTone(e.tone);
    if (e.crowd !== undefined) crowd(fight && fight.sparring ? 0 : e.crowd);
    if (e.music) music(e.music);
    if (e.say) { if (e.who === "help") say(e.say, e.urgent); else booth.add(e.say, e.who, e.urgent); }
  }
  refresh();
  if (fight && fight.over && !fight.shown) { fight.shown = true; persist(); setTimeout(() => { if (fight && fight.over) afterFight(); }, 2500); }
  if (drill && drill.over && !drill.shown) { drill.shown = true; persist(); setTimeout(() => { if (drill && drill.over) afterDrill(); }, 1500); }
  if (dj && dj.over && !dj.shown) { dj.shown = true; persist(); const s = dj; const wait = () => { if (dj !== s) return; if (booth.busy()) { setTimeout(wait, 300); return; } stopAll(); dj = null; dojoPage(s.art, s.summary); }; setTimeout(wait, 1200); }
  if (tut && tut.over && !tut.shown) { tut.shown = true; persist(); const t = tut; const wait = () => { if (tut !== t) return; if (booth.busy()) { setTimeout(wait, 300); return; } stopAll(); tut = null; t.after(); }; setTimeout(wait, 800); }
}
let drawn = 0;
function refresh() {
  const list = fight ? KO.fightButtons(fight) : drill ? KO.drillButtons(drill) : dj ? DOJO.buttons(dj) : null;
  if (!list || (pageId !== "fight" && pageId !== "drill" && pageId !== "dojo-session")) return;
  if (!list) return;
  list.forEach((def, i) => { const b = buttons[i]; if (b && b.textContent !== def.label) { b.textContent = ""; b.appendChild(el("span", { text: def.label })); } });
  if (canvas && S.pictures && performance.now() - drawn > 30) { drawn = performance.now(); const pen = KOD.canvasPen(canvas.getContext("2d")); if (fight) KOD.ring(pen, fight, canvas.width, canvas.height, S.contrast); else if (dj) KOD.dojo(pen, dj, canvas.width, canvas.height, S.contrast); else KOD.drill(pen, drill, canvas.width, canvas.height, S.contrast); }
}
function stopAll() { if (timer) clearInterval(timer); timer = 0; booth.stop(); crowd(0); if (ANDROID && window.AppNative.keepAwake) window.AppNative.keepAwake(false); }
function leaveFight() { const f = fight; stopAll(); fight = null; homePage(f && !f.over ? "The fight was called off. Nothing counts." : undefined); }
function afterFight() {
  const f = fight; stopAll();
  const title = (f.challenge ? (f.challengeMet ? "Challenge complete! " : "Challenge not met. ") : "") + (f.result === "you" ? "You win by " + f.how + "!" : f.result === "them" ? "You lose by " + f.how + "." : "A draw.");
  const next = btn(f.sparring ? "Back to the gym" : f.challenge ? "Back to the challenges" : "Home", f.sparring ? gymPage : f.challenge ? () => challengesPage() : homePage, "main");
  page("after", title, [para(f.summary), para("Money: $" + career.money + ". " + KO.record(career) + "."), next], next, homePage);
  fight = null;
}

// ---- The Dojo: Karate, Jiu-Jitsu and Mixed Martial Arts, as tabs ---------------------------------------------------------
const DOJO_TABS = [["karate", "Karate"], ["jiujitsu", "Jiu-Jitsu"], ["mma", "Mixed Martial Arts"]];
let dojoTab = "karate";
function dojoPage(tab, note, tabFocus) {
  stopAll(); fight = null; drill = null; tut = null; dj = null;
  const c = DOJO.fix(career); if (tab) dojoTab = tab;
  const list = el("div", { role: "tablist", "aria-label": "Dojo" });
  DOJO_TABS.forEach(([id, name]) => list.appendChild(el("button", { type: "button", role: "tab", id: "tab-" + id, "aria-selected": id === dojoTab ? "true" : "false", "aria-controls": "dojo-panel", tabindex: id === dojoTab ? "0" : "-1", text: name, on: () => dojoPage(id, null, true) })));
  list.addEventListener("keydown", ev => {
    if (!/^(ArrowLeft|ArrowRight|Home|End)$/.test(ev.key)) return;
    ev.preventDefault(); ev.stopPropagation();
    let i = DOJO_TABS.findIndex(t => t[0] === dojoTab);
    i = ev.key === "Home" ? 0 : ev.key === "End" ? DOJO_TABS.length - 1 : (i + (ev.key === "ArrowRight" ? 1 : DOJO_TABS.length - 1)) % DOJO_TABS.length;
    dojoPage(DOJO_TABS[i][0], null, true);
  });
  const panel = el("div", { role: "tabpanel", id: "dojo-panel", "aria-labelledby": "tab-" + dojoTab });
  let spoken;
  if (dojoTab === "mma") {
    spoken = MMA.tabText(c); panel.appendChild(para(spoken));
    if (MMA.isOpen(c)) {
      panel.appendChild(para(c.energy + " training sessions left before your next fight. Lessons and challenges are free; sparring uses one.", "money"));
      const heads = {}; let last = "";
      MMA.menu(c).forEach(m => { if (m.head !== last) { last = m.head; heads[last] = 1; panel.appendChild(el("h2", { text: last })); } panel.appendChild(btn(m.label, () => startDojo("mma", m.kind, m.id))); });
    }
  } else {
    const art = dojoTab, A = DOJO.ARTS[art], d = c.dojo[art];
    spoken = DOJO.tabText(c, art);
    panel.appendChild(para(spoken)); panel.appendChild(para(c.energy + " training sessions left before your next fight. Lessons are free; drills and " + A.bouts.toLowerCase() + " use one.", "money"));
    panel.appendChild(el("h2", { text: "Lessons with your " + A.teacher.toLowerCase() }));
    DOJO.LESSONS[art].forEach((l, i) => panel.appendChild(btn("Lesson " + (i + 1) + ": " + l.name + (d.lessons[l.id] ? " (passed)" : ""), () => startDojo(art, "lesson", l.id))));
    panel.appendChild(el("h2", { text: "Drills" }));
    DOJO.DRILLS[art].forEach(D => panel.appendChild(btn(D.name + (d.drills[D.id] ? ", best " + d.drills[D.id] + "%" : ""), () => startDojo(art, "drill", D.id))));
    panel.appendChild(el("h2", { text: art === "karate" ? "Bouts" : "Matches" }));
    panel.appendChild(btn(art === "karate" ? "A point-fighting bout" : "A jiu-jitsu match", () => startDojo(art, "bout", "")));
  }
  page("dojo", "The Dojo", [note ? para(note) : null, list, panel, btn("Back", homePage)], null, homePage);
  $("tab-" + dojoTab).focus();
  say((note ? note + " " : "") + (tabFocus ? "" : "The Dojo. Tabs: Karate, Jiu-Jitsu, Mixed Martial Arts. ") + spoken, true);
}
function startDojo(art, kind, id) {
  const A = art === "mma" ? MMA : DOJO;
  if (A.costsSession(kind) && career.energy <= 0) { play("tired"); say("You're worn out. Rest a week, or go fight.", true); return; }
  hush(); booth.stop(); fight = null; drill = null; tut = null;
  const opts = { arrows: !!S.arrows, level: S.level, seed: (Date.now() & 0x7fffffff) || 1 };
  dj = art === "mma" ? MMA.newSession(career, kind, id, opts) : DOJO.newSession(career, art, kind, id, opts);
  loadAllRecorded();
  canvas = el("canvas", { width: "900", height: "420", role: "img", "aria-label": (art === "mma" ? "The cage" : "The dojo") + ". Everything on it is also spoken.", hidden: S.pictures ? null : "hidden" });
  const row = el("div", { cls: "row" });
  buttons = DOJO.buttons(dj).map((def, i) => { const b = el("button", { type: "button", on: () => act(i) }); b.appendChild(el("span", { text: def.label })); row.appendChild(b); return b; });
  const leave = () => { const s = dj; stopAll(); dj = null; dojoPage(art, s && !s.over && s.kind !== "lesson" ? "Stopped. Nothing counts." : null); };
  const hint = kind === "lesson" ? "Listen to your " + (art === "mma" ? "coach" : DOJO.ARTS[art].teacher.toLowerCase()) + " and press the key they ask for. R repeats. Escape leaves." : "S tells you how it is going. Escape leaves.";
  page("dojo-session", dj.title, [canvas, para(hint), row, el("div", { cls: "row" }, [btn("Leave (Escape)", leave)])], buttons[0], leave);
  run(DOJO.start(dj));
  lastT = performance.now(); if (!timer) timer = setInterval(tick, 20);
  if (ANDROID && window.AppNative.keepAwake) window.AppNative.keepAwake(true);
}

// ---- The gym --------------------------------------------------------------------------------------------------------------
function gymPage(note) {
  stopAll(); fight = null; drill = null;
  const c = career, out = c.energy <= 0;
  const items = Object.keys(KO.DRILLS).map(id => { const D = KO.DRILLS[id]; return btn(D.name + ": builds " + D.stat + (c.drills[id] ? ", best " + c.drills[id] + "%" : ""), () => { if (out) { play("tired"); say("You're worn out. Rest a week, or go fight.", true); return; } id === "sparring" ? startFight(Object.assign(KO.newOpponent(KO.makeRng(Date.now() & 0x7fffffff), Math.max(25, c.defense), {}), { circuit: 0 }), true) : startDrill(id); }); });
  page("gym", "The gym", [para(out ? "No sessions left. Rest a week, or go fight." : c.energy + " sessions left before your next fight.", "money"), ...items, btn("Rest a week", () => { KO.rest(c); persist(); gymPage("You rest. 3 sessions."); }), btn("Back", homePage)], items[0], homePage);
  say((note ? note + " " : "") + "The gym. " + (out ? "You have no sessions left. Rest a week, or go fight." : c.energy + " sessions left. Choose a drill."), true);
}
function startDrill(id) {
  hush(); booth.stop();
  drill = KO.newDrill(career, id, (Date.now() & 0x7fffffff) || 1);
  loadAllRecorded();
  canvas = el("canvas", { width: "900", height: "420", role: "img", "aria-label": "The gym drill. Everything on it is also spoken.", hidden: S.pictures ? null : "hidden" });
  const row = el("div", { cls: "row" });
  buttons = KO.drillButtons(drill).map((def, i) => { const b = el("button", { type: "button", on: () => act(i) }); b.appendChild(el("span", { text: def.label })); row.appendChild(b); return b; });
  page("drill", KO.DRILLS[id].name, [canvas, row, el("div", { cls: "row" }, [btn("Stop (Escape)", () => gymPage())])], buttons[0], () => gymPage());
  run(KO.drillStart(drill));
  lastT = performance.now(); timer = setInterval(tick, 15);
}
function afterDrill() { const d = drill; stopAll(); drill = null; gymPage(d.summary); }

// ---- The shop --------------------------------------------------------------------------------------------------------------
function shopPage(note) {
  const c = career;
  const items = KO.GEAR.map(g => btn(g.name + ", $" + g.price + (c.gear.indexOf(g.id) >= 0 ? ", you have it" : "") + ": " + g.about, () => {
    const err = KO.buy(c, g.id); persist();
    if (err) { play("tired"); shopPage(err); } else { play("bell", 0, 0.4); shopPage("You bought " + g.name + "."); }
  }));
  page("shop", "The shop", [para("You have $" + c.money + ".", "money"), ...items, btn("Back", homePage)], items[0], homePage);
  say((note ? note + " " : "") + "The shop. You have " + c.money + " dollars.", true);
}

// ---- Settings and help -------------------------------------------------------------------------------------------------------
async function settingsPage() {
  let phone = [];
  if (ANDROID) { try { phone = await host.call("voices", {}); } catch (e) { phone = []; } }
  const voiceRows = ROLES.map(r => WINDOWS ? choose(r.name + "'s voice", PIPER_VOICES, S.voices[r.id], v => { S.voices[r.id] = v; booth.add("This is " + r.name.toLowerCase() + ".", r.id); })
    : ANDROID ? choose(r.name + "'s voice", [["", "The phone's own voice"]].concat(phone.map(v => [v.name, v.label || v.name])), S.phoneVoices[r.id] || "", v => { S.phoneVoices[r.id] = v; booth.add("This is " + r.name.toLowerCase() + ".", r.id); }) : null);
  page("settings", "Settings", [
    choose("How hard", Object.keys(KO.LEVELS).map(k => [k, KO.LEVELS[k].name]), S.level, v => { S.level = v; }),
    choose("Round length", [[60, "1 minute"], [120, "2 minutes"], [180, "3 minutes, like the pros"]], S.roundLen, v => { S.roundLen = +v; }),
    check("Announcers and the referee speak", S.announcers, v => { S.announcers = v; }),
    choose("Announcers' voice", (WINDOWS ? [["piper", "AI voices (Piper), a different voice for each job"]] : []).concat([["reader", "Your screen reader's voice"], ["system", ANDROID ? "The phone's voices" : "The computer's voices"]]), S.voiceKind,
      v => { S.voiceKind = v; S.piper = v === "piper"; booth.stop(); booth.add(v === "reader" ? "Your screen reader now calls the fight." : v === "piper" ? "The AI voices now call the fight." : "These voices now call the fight.", "pbp"); }),
    check("Fight with just the arrow keys: when a punch is coming they defend, otherwise they punch", S.arrows, v => { S.arrows = v; say(v ? "Arrows only. When a punch is coming: Left and Right slip, Down ducks or blocks, Up leans back. Otherwise: Up jab, Up twice an uppercut, Right a right hand, Left a left hook, Down a body shot." : "All the keys again.", true); }),
    check("Dodge with the arrow keys only: punches stay on J K U I O M, Shift and Space no longer dodge or block", S.dodgeArrows, v => { S.dodgeArrows = v; say(v ? "Dodge with the arrows only. Left and Right slip, Down ducks, or blocks a body shot when one is coming, Up leans back. Page Up steps in, Page Down steps back." + (S.arrows ? " Fighting with just the arrow keys is also on, and it comes first." : "") : "Shift and Space dodge and block again.", true); }),
    ...voiceRows,
    choose("Announcers' speed", [[0.85, "Slow"], [1, "Normal"], [1.15, "Fast"], [1.3, "Very fast"]], S.callRate, v => { S.callRate = +v; }),
    check("Sound effects", S.sounds, v => { S.sounds = v; }), choose("Sound volume", [[50, "Quiet"], [70, "Medium"], [85, "Loud"], [100, "Loudest"]], S.volume, v => { S.volume = +v; play("hit_head"); }),
    check("Crowd noise", S.crowd, v => { S.crowd = v; }), choose("Crowd volume", [[20, "Quiet"], [40, "Medium"], [60, "Loud"]], S.crowdVolume, v => { S.crowdVolume = +v; }),
    check("Music", S.music, v => { S.music = v; }),
    check("App voice reads help and menus (turn off if your screen reader does)", S.speech, v => { S.speech = v; if (!v) hush(); }),
    check("Show the pictures", S.pictures, v => { S.pictures = v; }), check("Large text", S.large, v => { S.large = v; applyLooks(); }), check("High contrast", S.contrast, v => { S.contrast = v; applyLooks(); }),
    btn("Back", homePage)
  ], null, homePage);
  say("Settings. Changes are saved by themselves.", true);
}
function helpPage() {
  page("help", "Help", KO.HELP_TEXT.split("\n\n").map(t => para(t)).concat([para("Sounds: " + Object.keys(SK.GUIDE).map(k => SK.GUIDE[k]).join("; ") + "."), btn("Back", homePage)]), null, homePage);
  say("Help. Use Tab or your screen reader to read it. Escape goes back.", true);
}

// Dodge with the arrow keys only. Fighting with just the arrow keys comes first when both are on.
function dodging() { return !!S.dodgeArrows && !S.arrows; }
// ---- Keys --------------------------------------------------------------------------------------------------------------------
const FIGHT_KEYS = { j: "jab", k: "cross", u: "hook", i: "hook2", o: "upper", m: "body", c: "clinch", s: "status", ArrowLeft: "slipL", ArrowRight: "slipR", ArrowDown: "duck", ArrowUp: "forward", PageDown: "back", Shift: "lean" };
document.addEventListener("keydown", ev => {
  if (ev.key === "F1") { ev.preventDefault(); helpPage(); return; }
  if (ev.key === "F2") { ev.preventDefault(); S.speech = !S.speech; persist(); status(S.speech ? "App voice on." : "App voice off."); return; }
  if (ev.key === "F3") { ev.preventDefault(); S.sounds = !S.sounds; persist(); say(S.sounds ? "Sounds on." : "Sounds off.", true); return; }
  if (ev.key === "F4") { ev.preventDefault(); S.crowd = !S.crowd; persist(); crowd(S.crowd ? 0.5 : 0); say(S.crowd ? "Crowd on." : "Crowd off.", true); return; }
  if (ev.key === "Escape") { ev.preventDefault(); if (backFn) backFn(); return; }
  if (/^(SELECT|INPUT)$/.test(document.activeElement && document.activeElement.tagName) || ev.ctrlKey || ev.altKey || ev.metaKey) return;
  const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (pageId === "home") { const map = { "1": () => career && !KO.careerOver(career) && beforeFight(() => startFight(KO.nextOpponent(career), false)), "2": gymPage, "4": shopPage, "6": () => beforeFight(quickPage), "7": settingsPage, "8": () => startTutorial(homePage), "9": () => beforeFight(challengesPage), "0": () => dojoPage() }; if (map[k]) { ev.preventDefault(); map[k](); } return; }
  if (pageId !== "fight" && pageId !== "drill" && pageId !== "tutorial" && pageId !== "dojo-session") return;
  if (ev.repeat) { ev.preventDefault(); return; }
  if (tut && k === "r") { ev.preventDefault(); key("repeat"); return; }
  if (dj) {
    if (k === "r" && dj.kind === "lesson") { ev.preventDefault(); key("repeat"); return; }
    if (/^Arrow(Up|Down|Left|Right)$/.test(k)) { ev.preventDefault(); run(DOJO.arrow(dj, k.slice(5).toLowerCase())); return; }
    if (k === " " || k === "Enter") { ev.preventDefault(); key("space"); return; }
    const act = DOJO.keysFor(dj)[k]; if (act) { ev.preventDefault(); key(act); }
    return;
  }
  if (S.arrows && /^Arrow(Up|Down|Left|Right)$/.test(k)) { ev.preventDefault(); const dir = k.slice(5).toLowerCase(); run(fight ? KO.fightArrow(fight, dir) : drill ? KO.drillArrow(drill, dir) : KO.tutorialArrow(tut, dir)); return; }
  if (dodging() && !drill) {
    if (/^Arrow(Up|Down|Left|Right)$/.test(k)) { ev.preventDefault(); const dir = k.slice(5).toLowerCase(); run(fight ? KO.fightDodge(fight, dir) : KO.tutorialDodge(tut, dir)); return; }
    if (k === "Shift") { ev.preventDefault(); return; }
    if (k === "PageUp") { ev.preventDefault(); key("forward"); return; }
    if (k === " " || k === "Enter") { ev.preventDefault(); key("space"); return; }
  }
  if (k === " " || k === "Enter") { ev.preventDefault(); if (fight && fight.phase === "round" && k === " ") key("blockOn"); else key("space"); return; }
  const a = FIGHT_KEYS[k]; if (a) { ev.preventDefault(); key(a); }
});
document.addEventListener("keyup", ev => { if (ev.key === " " && fight && pageId === "fight" && !dodging()) { ev.preventDefault(); key("blockOff"); } });
window.appBack = () => { if (backFn) { backFn(); return true; } return false; };
window.appPause = () => { if (fight && !fight.over) leaveFight(); };

// A self-test for the test build: a boxer, a fight played by a simple plan, a drill, the shop and every page.
window.appSelfTest = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const must = (ok, what) => { if (!ok) throw new Error(what); };
  const shot = async n => { await wait(300); await host.call("shot", { name: n }).catch(() => {}); };
  newBoxerPage(); $("nm").value = "Test Kid"; [...document.querySelectorAll("main button")].find(b => /Start my career/.test(b.textContent)).click();
  must(career && career.name === "Test Kid", "boxer made"); await shot("k1-home");
  beforeFight(() => {}); must(pageId === "offer", "the tutorial is offered before the first fight"); await shot("k0-offer");
  startTutorial(homePage); await wait(300); await shot("k0-tutorial");
  for (let i = 0; i < 4000 && tut && !tut.over; i++) {
    const x = tut, st = KO.TUTORIAL[x.step];
    if (x.phase === "wait") { for (let n = 0; n < (st.times || 1); n++) key(st.want[0]); if (st.then) key(st.then[0]); }
    if (x.phase === "practice" && x.practice.att && !x.practice.att.done) { const kk = x.practice.att.kind; key(kk === "jab" || kk === "cross" ? "slipL" : kk === "upper" ? "lean" : kk === "body" ? "blockOn" : "duck"); }
    run(KO.tutorialTick(x, 0.3, false)); await wait(5);
  }
  must(career.tutorial === true, "tutorial finished"); await wait(1500); must(pageId === "home", "home after the tutorial " + pageId);
  startFight(KO.nextOpponent(career), false); fight.roundLen = 20; fight.rounds = 2;
  for (let i = 0; i < 6000 && fight && !fight.over; i++) {
    const f = fight;
    if (f.phase !== "round" && f.phase !== "down") run(KO.fightTick(f, 0.5, false));
    if (f.phase === "down" && f.down && f.down.mine) key("space");
    if (f.attack && f.attack.at - f.t < 0.3 && !f.you.def) key(f.attack.kind === "upper" ? "lean" : /hook/.test(f.attack.kind) ? "duck" : "slipL");
    if (i % 7 === 0) key(["jab", "cross", "hook", "body"][i % 4]);
    if (i === 200) await shot("k2-fight");
    await wait(10);
  }
  must(fight && fight.over, "the fight ended"); await wait(2700); must(pageId === "after", "after page " + pageId); await shot("k3-after");
  gymPage(); startDrill("speedbag"); key("space"); await wait(800); await shot("k4-drill");
  drill.len = 2; for (let i = 0; i < 300 && drill && !drill.over; i++) await wait(10);
  await wait(1700); must(pageId === "gym", "back at the gym");
  career.money += 1000; shopPage(); [...document.querySelectorAll("main button")].find(b => /^Pro fight gloves/.test(b.textContent)).click();
  must(career.gear.indexOf("gloves") >= 0, "bought gloves");
  // Arrows only: a fight with nothing but arrow key presses, through the real key handler.
  S.arrows = true; startFight(Object.assign(KO.newOpponent(KO.makeRng(3), 25, {}), { circuit: 0 }), false, true); fight.roundLen = 8;
  const press = k => document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  const dodge = { jab: "ArrowLeft", cross: "ArrowRight", hook: "ArrowDown", hook2: "ArrowDown", upper: "ArrowUp", body: "ArrowDown" };
  let lastA = 0, thrown0 = fight.you.thrown;
  for (let i = 0; i < 12000 && fight && !fight.over; i++) {
    const f = fight;
    if (f.phase !== "round" && f.phase !== "down") run(KO.fightTick(f, 0.5, false));
    if (f.phase === "down" && f.down && f.down.mine) press("ArrowUp");
    else if (f.attack && !f.you.def && f.attack.at - f.t < 0.3) press(dodge[f.attack.kind]);
    else if (!f.attack && f.phase === "round" && f.t - lastA > 0.6) { lastA = f.t; press(["ArrowUp", "ArrowRight", "ArrowLeft", "ArrowDown"][i % 4]); }
    await wait(10);
  }
  must(fight && fight.over && fight.you.thrown > thrown0 + 5, "a whole fight with just the arrows"); await wait(2700); S.arrows = false;
  // Dodge with the arrow keys only: Shift and Space do nothing in a round, the arrows dodge, J K U I O M punch.
  S.dodgeArrows = true; startFight(Object.assign(KO.newOpponent(KO.makeRng(4), 25, {}), { circuit: 0 }), false, true); fight.roundLen = 8;
  must(fight.dodgeArrows && KO.fightButtons(fight)[9].label === "Lean back (Up)", "the fight knows about arrow dodging");
  const dodge2 = { jab: "ArrowLeft", cross: "ArrowRight", hook: "ArrowDown", hook2: "ArrowDown", upper: "ArrowUp", body: "ArrowDown" };
  let lastB = 0, tested = false, dodged = 0;
  for (let i = 0; i < 12000 && fight && !fight.over; i++) {
    const f = fight;
    if (f.phase !== "round" && f.phase !== "down") run(KO.fightTick(f, 0.5, false));
    if (f.phase === "down" && f.down && f.down.mine) press(" ");
    else if (f.attack && !f.you.def && !f.you.block && f.attack.at - f.t < 0.3) {
      if (!tested) { press("Shift"); press(" "); must(!f.you.def && !f.you.block, "Shift and Space do not dodge or block"); tested = true; }
      press(dodge2[f.attack.kind]); if (f.you.def || f.you.block) dodged++;
    }
    else if (!f.attack && f.phase === "round" && f.t - lastB > 0.6) { lastB = f.t; press("jkuiom"[i % 6]); }
    await wait(10);
  }
  must(fight && fight.over && tested && dodged > 3, "a whole fight dodging with just the arrows"); await wait(2700); S.dodgeArrows = false;
  S.voiceKind = "reader"; booth.stop(); await wait(50); booth.add("He's down!", "pbp"); await wait(300); must($("announce").textContent.trim() === "He's down!", "the screen reader's voice gets the call");
  // The recorded sounds: every file can be read and decoded as uncompressed 24-bit, 48,000 Hz stereo.
  for (const n of SK.RECORDED) {
    const bytes = await new Promise(r => { const x = new XMLHttpRequest(); x.open("GET", "sounds/" + n + ".wav"); x.responseType = "arraybuffer"; x.onload = () => r(x.response); x.onerror = () => r(null); x.send(); });
    must(bytes && bytes.byteLength > 10000, "the recording " + n + " can be read");
    const h = new DataView(bytes); must(h.getUint16(22, true) === 2 && h.getUint32(24, true) === 48000 && h.getUint16(34, true) === 24, n + " is 24-bit, 48,000 Hz stereo");
    const dec = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(bytes.slice(0)); must(dec.length > 10000, n + " decodes");
  }
  // A challenge: from its page, one short fight, then its result.
  challengesPage(); must(pageId === "challenges", "the challenges page"); await shot("k5-challenges");
  [...document.querySelectorAll("main button")].find(b => /^1\. First knockout/.test(b.textContent)).click(); const g = fight; must(g && g.challenge && g.challenge.id === "firstko", "a challenge fight"); g.roundLen = 10;
  for (let i = 0; i < 6000 && fight === g && !g.over; i++) { if (g.phase !== "round" && g.phase !== "down") run(KO.fightTick(g, 0.5, false)); if (g.phase === "down" && g.down && g.down.mine) key("space"); if (i % 5 === 0) key(["jab", "cross", "hook", "body"][i % 4]); await wait(10); }
  must(g.over && /Challenge/.test(g.summary), "the challenge result"); await wait(2700); must(pageId === "after", "after the challenge " + pageId);
  // The Dojo: its tabs, and one lesson in each art played through the real key handler.
  homePage(); press("0"); must(pageId === "dojo" && document.querySelectorAll("[role=tab]").length === 3, "the Dojo and its three tabs"); await shot("k6-dojo");
  $("tab-karate").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); must(dojoTab === "jiujitsu" && document.activeElement === $("tab-jiujitsu"), "Right arrow moves to the Jiu-Jitsu tab");
  const KEY_OF = { space: " ", status: "s", blockHigh: "ArrowUp", blockMid: "ArrowLeft", blockLow: "ArrowDown", up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
  for (const k in DOJO.KEYS) KEY_OF[DOJO.KEYS[k]] = k;
  for (const [art, id] of [["karate", "k1"], ["jiujitsu", "j1"]]) {
    dojoPage(art); [...document.querySelectorAll("main button")].find(b => b.textContent.indexOf("Lesson 1:") === 0).click();
    const s = dj; must(s && s.art === art && pageId === "dojo-session", "a " + art + " lesson");
    for (let i = 0; i < 3000 && dj === s && !s.over; i++) {
      const st = s.lesson.steps[s.step];
      if (s.phase === "wait") press(KEY_OF[s.stage === 1 ? st.then[0] : st.want[0]]);
      booth.stop(); run(DOJO.tick(s, 0.3, false)); await wait(5);
    }
    must(s.over && career.dojo[art].lessons[id], "the " + art + " lesson passed");
    for (let i = 0; i < 100 && pageId !== "dojo"; i++) { booth.stop(); await wait(100); } must(pageId === "dojo", "back in the Dojo");
  }
  must(DOJO.mmaOpen(career), "Mixed Martial Arts opens after the first lessons"); dojoPage("mma"); await shot("k7-mma");
  for (const k in MMA.KEYS) KEY_OF[MMA.KEYS[k]] = k; Object.assign(KEY_OF, { knee: "m", pound: "j", finish: " " });
  const pick = re => { const b = [...document.querySelectorAll("main button")].find(x => re.test(x.textContent)); must(b, "button " + re); b.click(); };
  pick(/^Lesson 1:/); { const s = dj; must(s && s.art === "mma", "an MMA lesson");
    for (let i = 0; i < 3000 && dj === s && !s.over; i++) { const st = s.lesson.steps[s.step]; if (s.phase === "wait") press(KEY_OF[st.want[0]]); else if (s.phase === "practice" && s.practice.att && !s.practice.att.done) press(KEY_OF[MMA.ATTACKS[s.practice.att.kind].right[0]]); booth.stop(); run(DOJO.tick(s, 0.3, false)); await wait(5); }
    must(s.over && career.mma.lessons.m1, "the MMA lesson passed"); for (let i = 0; i < 100 && pageId !== "dojo"; i++) { booth.stop(); await wait(100); } }
  S.level = "Rookie"; pick(/^Fight /); { const s = dj; must(s && s.kind === "fight", "a cage fight"); s.len = 20; s.rounds = 2; let shots = 0;
    for (let i = 0; i < 9000 && dj === s && !s.over; i++) {
      if (s.phase !== "round") press(" "); else if (s.lock) press("ArrowUp"); else if (s.mine) { if (s.mine.wind.t / s.mine.wind.len > 0.97) press(" "); } else if (s.attack) press(KEY_OF[MMA.ATTACKS[s.attack.kind].right[0]]); else if (i % 9 === 0) press(["j", "k", "l", "t", "c", "m", "a"][(i / 9) % 7]);
      if (s.phase === "round" && !shots && s.clock > 4) { shots = 1; await shot("k8-cage"); }
      booth.stop(); run(DOJO.tick(s, 0.08, false)); await wait(4); }
    must(s.over && career.mma.history.length === 1 && /You (win|lose)|fight ends/.test(s.summary), "the cage fight counts: " + s.summary); for (let i = 0; i < 100 && pageId !== "dojo"; i++) { booth.stop(); await wait(100); } must(pageId === "dojo" && dojoTab === "mma", "back in the MMA tab"); }
  quickPage(); await settingsPage(); helpPage(); homePage();
  must(localStorage.getItem(KEY), "saved");
  return "OK " + KO.record(career);
};

applyLooks();
homePage();
