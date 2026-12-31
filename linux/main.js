// SPDX-License-Identifier: AGPL-3.0-or-later
// Combat Man for Linux: GTK 3, run with GJS. Copyright (C) 2026 Carol and Josh (jhdrummer3).
// A boxing career with real-time fights by sound, a gym, a shop and AI announcers, for blind and
// sighted players. The rules, sounds and pictures are shared with Windows and Android (in ../www).
imports.gi.versions.Gtk = "3.0";
imports.gi.versions.Gdk = "3.0";
imports.gi.versions.Atk = "1.0";
imports.gi.versions.Soup = "3.0";
const { Gtk, Gdk, GLib, Gio, Atk, Soup } = imports.gi;
const Cairo = imports.cairo;
const System = imports.system;
let Gst = null;
try { imports.gi.versions.Gst = "1.0"; Gst = imports.gi.Gst; Gst.init(null); } catch (e) { Gst = null; }

const APP_ID = "org.sona.CombatMan";
const HERE = GLib.path_get_dirname(System.programPath || System.programInvocationName);
const WWW = GLib.getenv("BP_WWW") || GLib.build_filenamev([HERE, "..", "www"]);
const SILENT = !!GLib.getenv("BP_SILENT");            // tests: no speech, no sound
const TEST_AUDIO = !!GLib.getenv("BP_TEST_AUDIO");    // tests: real announcer voices, but every sound goes to a silent output
function readText(path) { const [, bytes] = GLib.file_get_contents(path); return new TextDecoder().decode(bytes); }
const NS = (0, eval)(["boxing.js", "sounds.js", "draw.js", "lessons.js", "mma.js"].map(f => readText(GLib.build_filenamev([WWW, f]))).join("\n;\n") + "\n;({ KO, SK, KOD, MMA })");
const { KO, SK, KOD, MMA } = NS;
const NAME = KO.NAME;

// ---- Files -------------------------------------------------------------------------------------------
// The game was called Sona Knockout before 1.4.0. Saves, voices and sounds stay in the sona-knockout folders.
const CONFIG_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), "sona-knockout"]);
const SAVE = GLib.build_filenamev([CONFIG_DIR, "save.json"]);
const DATA_DIR = GLib.build_filenamev([GLib.get_user_data_dir(), "sona-knockout"]);
const VOICE_DIR = GLib.build_filenamev([DATA_DIR, "voices"]);
const CACHE_DIR = GLib.build_filenamev([GLib.get_user_cache_dir(), "sona-knockout"]);
const SOUND_DIR = GLib.build_filenamev([CACHE_DIR, "sounds-" + KO.VERSION]);
const CALLS_DIR = GLib.build_filenamev([CACHE_DIR, "calls"]);
function loadSave() { try { return JSON.parse(readText(SAVE)); } catch (e) { return null; } }
function writeSave(v) { try { GLib.mkdir_with_parents(CONFIG_DIR, 0o700); GLib.file_set_contents(SAVE + ".new", JSON.stringify(v)); GLib.rename(SAVE + ".new", SAVE); } catch (e) { /* not saved */ } }
function screenReaderRunning() { try { const [, out] = GLib.spawn_command_line_sync("pgrep -f -i -c /linda-|orca"); return parseInt(new TextDecoder().decode(out), 10) > 0; } catch (e) { return false; } }

const ROLES = [
  { id: "pbp", name: "Blow-by-blow announcer", voice: "en_US-ryan-high", rate: 1.1 },
  { id: "color", name: "Color commentator", voice: "en_US-joe-medium", rate: 1 },
  { id: "ring", name: "Ring announcer", voice: "en_US-hfc_male-medium", rate: 0.9 },
  { id: "ref", name: "Referee", voice: "en_US-joe-medium", rate: 1.2 },
  { id: "trainer", name: "Your trainer", voice: "en_US-kristin-medium", rate: 1.05 }
];
const PIPER_VOICES = [["en_US-ryan-high", "Ryan, United States"], ["en_US-joe-medium", "Joe, United States"], ["en_US-hfc_male-medium", "Hal, United States"], ["en_US-kristin-medium", "Kristin, United States"],
  ["en_US-lessac-medium", "Lessac, United States"], ["en_US-amy-medium", "Amy, United States"], ["en_US-hfc_female-medium", "Faith, United States"], ["en_GB-alan-medium", "Alan, England"],
  ["en_GB-northern_english_male-medium", "Northern English man"], ["en_GB-cori-high", "Cori, England"]];
const DEFAULTS = { level: "Rookie", sport: "boxing", roundLen: 120, speech: true, speakMenus: null, announcers: true, piper: true, voiceKind: "", arrows: false, dodgeArrows: false, throws: true, voices: {}, callRate: 1, rate: 1,
  sounds: true, volume: 85, crowd: true, crowdVolume: 40, music: true, pictures: true, large: false, contrast: false };
const SPORTS = [["boxing", "Boxing"], ["mma", "Mixed Martial Arts, in the cage"]];   // which one the home screen starts with; you can always do both
function fill(s) {
  s = s && typeof s === "object" ? s : {};
  for (const k in DEFAULTS) if (!(k in s) || (typeof s[k] !== typeof DEFAULTS[k] && DEFAULTS[k] !== null)) s[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
  for (const r of ROLES) if (!s.voices[r.id]) s.voices[r.id] = r.voice;
  if (["piper", "reader", "system"].indexOf(s.voiceKind) < 0) s.voiceKind = s.piper === false ? "system" : "piper";
  if (s.speakMenus === null) s.speakMenus = !screenReaderRunning();
  return s;
}

// ---- The app voice (help and menus) -----------------------------------------------------------------------
class Speaker {
  constructor() {
    this.pipe = null; this.proc = null; this.waiting = {}; this.next = 1;
    if (SILENT || TEST_AUDIO) return;
    try {
      this.proc = Gio.Subprocess.new(["python3", GLib.build_filenamev([HERE, "speak_helper.py"])], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE);
      this.pipe = this.proc.get_stdin_pipe(); this.out = new Gio.DataInputStream({ base_stream: this.proc.get_stdout_pipe() }); this.listen();
    } catch (e) { this.proc = null; }
  }
  listen() {
    this.out.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => {
      let line = null; try { [line] = s.read_line_finish_utf8(r); } catch (e) { line = null; }
      if (line === null) { for (const k in this.waiting) this.waiting[k](); this.waiting = {}; return; }
      const m = /^DONE (\d+)$/.exec(line); if (m && this.waiting[m[1]]) { const f = this.waiting[m[1]]; delete this.waiting[m[1]]; f(); }
      this.listen();
    });
  }
  send(line) { if (!this.pipe) return; try { this.pipe.write_all(new TextEncoder().encode(line + "\n"), null); } catch (e) { this.pipe = null; } }
  say(text, urgent, rate) { this.send("SAY " + Math.round(175 * (rate || 1)) + " " + (urgent ? 1 : 0) + " " + String(text).replace(/\s+/g, " ")); }
  // The screen reader says it (on Sona, Linda takes it from the agent speech socket). The helper falls back to the computer voice.
  reader(text, rate) {
    return new Promise(res => {
      if (!this.pipe) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, SILENT ? 10 : 400, () => { res(); return false; }); return; }
      const id = String(this.next++); this.waiting[id] = res;
      this.send("READER " + id + " " + Math.round(175 * (rate || 1)) + " " + String(text).replace(/\s+/g, " "));
    });
  }
  read(text, rate) {
    return new Promise(res => {
      if (!this.pipe) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, SILENT ? 10 : 400, () => { res(); return false; }); return; }
      const id = String(this.next++); this.waiting[id] = res;
      this.send("READ " + id + " " + Math.round(175 * (rate || 1)) + " " + String(text).replace(/\s+/g, " "));
    });
  }
  stop() { this.send("STOP"); }
  close() { this.stop(); if (this.proc) this.proc.force_exit(); }
}

// ---- Sounds: uncompressed WAV files, played with GStreamer ----------------------------------------------------
class Sounds {
  constructor(win) {
    this.win = win; this.playing = new Set(); this.crowdBin = null; this.crowdLevel = 0; this.n = 0;
    this.ok = Gst !== null && Gst.ElementFactory.find("playbin") !== null && !SILENT;
    if (this.ok) { try { this.maker = Gio.Subprocess.new(["gjs", GLib.build_filenamev([HERE, "makesounds.js"]), SOUND_DIR, WWW], Gio.SubprocessFlags.NONE); } catch (e) { this.maker = null; } }
  }
  // The real recordings ship with the app in www/sounds; the rest are made by makesounds.js.
  path(name) { const rec = GLib.build_filenamev([WWW, "sounds", name + ".wav"]); return SK.RECORDED.indexOf(name) >= 0 && GLib.file_test(rec, GLib.FileTest.EXISTS) ? rec : GLib.build_filenamev([SOUND_DIR, name + ".wav"]); }
  has(name) { return GLib.file_test(this.path(name), GLib.FileTest.EXISTS); }
  bin(path, vol) {
    const pb = Gst.ElementFactory.make("playbin", null); if (!pb) return null;
    pb.set_property("uri", GLib.filename_to_uri(path, null)); pb.set_property("volume", Math.max(0, Math.min(1.5, vol)));
    if (TEST_AUDIO) { const sink = Gst.ElementFactory.make("fakesink", null); sink.set_property("sync", true); pb.set_property("audio-sink", sink); }
    return pb;
  }
  // pan: -1 left to 1 right, so you hear which side a punch comes from.
  // Players are kept and used again. A new GStreamer player for every sound keeps its files open
  // until JavaScript frees it; at the desktop's limit of 1024 open files the sounds and announcers
  // failed, and the fight waited for them forever.
  player() {
    const idle = this.idle || (this.idle = []);
    if (idle.length) return idle.pop();
    const pb = Gst.ElementFactory.make("playbin", null); if (!pb) return null;
    if (TEST_AUDIO) { const sink = Gst.ElementFactory.make("fakesink", null); sink.set_property("sync", true); pb.set_property("audio-sink", sink); }
    const pano = Gst.ElementFactory.make("audiopanorama", null); if (pano) pb.set_property("audio-filter", pano);
    const ent = { pb, pano, done: null };
    const bus = pb.get_bus(); bus.add_signal_watch();
    bus.connect("message", (_b, msg) => { if (msg.type === Gst.MessageType.EOS || msg.type === Gst.MessageType.ERROR) this.halt(pb); });
    pb._ent = ent; return ent;
  }
  // Stops a sound, says it is done, and puts its player back.
  halt(pb) {
    if (!pb || !pb._ent || !this.playing.has(pb)) return;
    const ent = pb._ent, done = ent.done; ent.done = null;
    pb.set_state(Gst.State.NULL); this.playing.delete(pb);
    if (this.idle.length < 24) this.idle.push(ent);
    if (done) done();
  }
  start(path, vol, done, pan) {
    // At most 20 sounds at once: the oldest stops for a new one, so there are never more players than that.
    if (this.playing.size >= 20) this.halt(this.playing.values().next().value);
    const ent = this.player(); if (!ent) { if (done) done(); return null; }
    const pb = ent.pb; ent.done = done || null;
    pb.set_property("uri", GLib.filename_to_uri(path, null)); pb.set_property("volume", Math.max(0, Math.min(1.5, vol)));
    if (ent.pano) ent.pano.set_property("panorama", Math.max(-1, Math.min(1, pan || 0)));
    this.playing.add(pb);
    if (pb.set_state(Gst.State.PLAYING) === Gst.StateChangeReturn.FAILURE) { this.halt(pb); return null; }
    return pb;
  }
  play(name, vol, pan) {
    const S = this.win.S; if (!this.ok || !S.sounds || this.playing.size > 14 || !this.has(name)) return;
    this.start(this.path(name), (vol === undefined ? 1 : vol) * S.volume / 100, null, pan);
  }
  music(name) { if (this.win.S.music) this.play(name, 0.9); }
  // The heavy bag's rising tone.
  tone(pos) {
    if (!this.ok || !this.win.S.sounds) return;
    const band = Math.round(pos * 8), path = GLib.build_filenamev([CACHE_DIR, "tone-" + band + ".wav"]);
    if (!GLib.file_test(path, GLib.FileTest.EXISTS)) { GLib.mkdir_with_parents(CACHE_DIR, 0o700); GLib.file_set_contents(path, SK.wavBytes(SK.windTone(band / 8))); }
    this.start(path, this.win.S.volume / 100);
  }
  crowd(level) {
    this.crowdLevel = level; if (!this.ok) return;
    const vol = this.win.S.crowd && level > 0 ? level * this.win.S.crowdVolume / 40 : 0;
    if (!this.crowdBin) {
      if (vol <= 0) return;
      if (!this.has("crowd")) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, 800, () => { this.crowd(this.crowdLevel); return false; }); return; }
      const pb = this.bin(this.path("crowd"), vol); if (!pb) return;
      const bus = pb.get_bus(); bus.add_signal_watch();
      bus.connect("message", (_b, msg) => { if (msg.type === Gst.MessageType.EOS) pb.seek_simple(Gst.Format.TIME, Gst.SeekFlags.FLUSH, 0); });
      this.crowdBin = pb; this.crowdBus = bus; pb.set_state(Gst.State.PLAYING);
    }
    this.crowdBin.set_property("volume", vol);
  }
  stopCrowd() { if (this.crowdBin) { this.crowdBin.set_state(Gst.State.NULL); this.crowdBus.remove_signal_watch(); this.crowdBin = null; } }
  stopAll() { for (const pb of [...this.playing]) this.halt(pb); this.stopCrowd(); if (this.maker) this.maker.force_exit(); }
}

// ---- The announcers: Piper AI voices, one for each job in the booth ---------------------------------------------------------
const session = new Soup.Session({ timeout: 60, user_agent: "CombatMan/" + KO.VERSION });
function download(url, path) {
  return new Promise((resolve, reject) => {
    const msg = Soup.Message.new("GET", url); if (!msg) { reject(new Error("bad address")); return; }
    session.send_async(msg, GLib.PRIORITY_DEFAULT, null, (s, r) => {
      let input; try { input = s.send_finish(r); } catch (e) { reject(e); return; }
      if (msg.get_status() !== 200) { reject(new Error("HTTP " + msg.get_status())); return; }
      const file = Gio.File.new_for_path(path + ".part"); let out;
      try { out = file.replace(null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null); } catch (e) { reject(e); return; }
      const step = () => input.read_bytes_async(262144, GLib.PRIORITY_DEFAULT, null, (i, rr) => {
        let b; try { b = i.read_bytes_finish(rr); } catch (e) { reject(e); return; }
        if (b.get_size() === 0) { try { out.close(null); input.close(null); file.move(Gio.File.new_for_path(path), Gio.FileCopyFlags.OVERWRITE, null, null); resolve(path); } catch (e) { reject(e); } return; }
        try { out.write_bytes(b, null); } catch (e) { reject(e); return; }
        step();
      });
      step();
    });
  });
}
function isPiper(path) { try { const [ok, out, err] = GLib.spawn_sync(null, [path, "--help"], null, GLib.SpawnFlags.SEARCH_PATH, null); const t = new TextDecoder().decode(out) + new TextDecoder().decode(err); return ok && /--model/.test(t) && /output[-_]file/.test(t); } catch (e) { return false; } }
function findPiper() {
  const env = GLib.getenv("BP_PIPER"); if (env && GLib.file_test(env, GLib.FileTest.IS_EXECUTABLE)) return env;
  for (const own of [GLib.build_filenamev([DATA_DIR, "piper", "piper"]), GLib.build_filenamev([GLib.get_user_data_dir(), "sona-ballpark", "piper", "piper"])]) if (GLib.file_test(own, GLib.FileTest.IS_EXECUTABLE) && isPiper(own)) return own;
  const onPath = GLib.find_program_in_path("piper"); if (onPath && isPiper(onPath)) return onPath;
  return null;
}
// The Piper engine of 2023 (the one downloaded for Arch, Debian, Ubuntu and Fedora) refuses voice
// files that list two-letter sounds such as "aɪ", which newer voices (Joe, Hal) do. It gets a copy without them.
function isOldPiper(path) { const dir = GLib.path_get_dirname(path); return ["libpiper_phonemize.so.1", "piper_phonemize.dll"].some(f => GLib.file_test(GLib.build_filenamev([dir, f]), GLib.FileTest.EXISTS)); }
function oldConfig(model) {
  const out = GLib.build_filenamev([VOICE_DIR, GLib.path_get_basename(model) + ".old.json"]);
  if (GLib.file_test(out, GLib.FileTest.EXISTS)) return out;
  const c = JSON.parse(readText(model + ".json")), m = c.phoneme_id_map || {};
  for (const k of Object.keys(m)) if ([...k].length !== 1) delete m[k];
  GLib.mkdir_with_parents(VOICE_DIR, 0o755); GLib.file_set_contents(out + ".part", JSON.stringify(c)); GLib.rename(out + ".part", out);
  return out;
}
function voiceUrl(id) { const m = /^([a-z]{2})_([A-Z]{2})-(.+)-(x_low|low|medium|high)$/.exec(id || ""); return m ? "https://huggingface.co/rhasspy/piper-voices/resolve/main/" + m[1] + "/" + m[1] + "_" + m[2] + "/" + m[3] + "/" + m[4] + "/" + id + ".onnx" : null; }
// The voices that list two-letter sounds learned "aɪ", "eɪ" and "oʊ" as one sound each. The old engine splits them,
// and then "time" sounds like "Tim". So it is asked first how it would say the line (that takes only a moment), and
// then gets these sounds, with a sign of its own for each of the two-letter ones. It gets one sentence at a time,
// each for a file of its own: a long line in one piece would need gigabytes of memory.
function soundConfig(model) {
  const out = GLib.build_filenamev([VOICE_DIR, GLib.path_get_basename(model) + ".sounds.json"]), c = JSON.parse(readText(model + ".json")), m = c.phoneme_id_map || {};
  const two = Object.keys(m).filter(k => [...k].length > 1); if (!two.length) return null;
  if (!GLib.file_test(out, GLib.FileTest.EXISTS)) {
    two.forEach((k, i) => { m[String.fromCharCode(0xE000 + i)] = m[k]; delete m[k]; }); c.phoneme_type = "text";
    GLib.mkdir_with_parents(VOICE_DIR, 0o755); GLib.file_set_contents(out + ".part", JSON.stringify(c)); GLib.rename(out + ".part", out);
  }
  return { file: out, two };
}
function joinWavs(files, out) {
  const parts = files.map(f => GLib.file_get_contents(f)[1]), n = parts.reduce((t, b) => t + b.length - 44, 0), all = new Uint8Array(44 + n), v = new DataView(all.buffer); let at = 44;
  all.set(parts[0].subarray(0, 44)); v.setUint32(4, 36 + n, true); v.setUint32(40, n, true); for (const b of parts) { all.set(b.subarray(44), at); at += b.length - 44; }
  GLib.file_set_contents(out, all);
}
function soundsOf(said, two) { const l = []; String(said || "").replace(/Converting \d+ phoneme\(s\) to ids: ([^\r\n]+)/g, (_, p) => { two.forEach((k, i) => { p = p.split(k).join(String.fromCharCode(0xE000 + i)); }); if (p.trim()) l.push(p.trim()); }); return l; }
async function runOldPiper(args, model, text) {
  const s = soundConfig(model), plain = ["--config", oldConfig(model)]; if (!s) return runPiper(args.concat(plain), text);
  const first = args.slice(), at = first.indexOf("--output_file") + 1, tmp = first[at] + ".first.wav"; first[at] = tmp; first[first.indexOf("--length_scale") + 1] = "0.05";
  const sounds = soundsOf(await runPiper(first.concat(plain, "--debug"), text).finally(() => GLib.unlink(tmp)), s.two); if (!sounds.length) return runPiper(args.concat(plain), text);
  const out = args[at], files = sounds.map((_, i) => out + "." + i + ".wav");
  try { await runPiper(args.concat("--config", s.file, "--json-input"), sounds.map((t, i) => JSON.stringify({ text: t, output_file: files[i] })).join("\n") + "\n"); joinWavs(files, out); } finally { files.forEach(f => GLib.unlink(f)); }
}
// Each Piper takes about 100 megabytes, so at most two run at once and at most four lines wait. The
// newest line goes first; older ones are dropped. Without this, lines skipped quickly piled up until
// the computer ran out of memory and the screen reader lost its speech.
const PIPER_MAX = 2, PIPER_WAIT = 4, piperJobs = [];
let piperRunning = 0;
function runPiper(args, text) { return new Promise((res, rej) => { piperJobs.push({ args, text, res, rej }); piperNext(); while (piperJobs.length > PIPER_WAIT) piperJobs.shift().rej(new Error("the line is not needed any more")); }); }
function piperNext() {
  while (piperRunning < PIPER_MAX && piperJobs.length) {
    const job = piperJobs.pop(); let proc;
    try { proc = Gio.Subprocess.new(job.args, Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_PIPE); } catch (e) { job.rej(e); continue; }
    piperRunning++;
    // One that never finishes is stopped after a minute, so it cannot hold its place forever.
    let timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => { timer = 0; proc.force_exit(); return false; });
    proc.communicate_utf8_async(job.text, null, (pr, r) => {
      if (timer) GLib.source_remove(timer);
      piperRunning--;
      try { const said = pr.communicate_utf8_finish(r)[2]; if (pr.get_successful()) job.res(said); else job.rej(new Error("piper failed")); } catch (e) { job.rej(e); }
      piperNext();
    });
  }
}
class Booth {
  constructor(win) { this.win = win; this.piper = SILENT ? null : findPiper(); this.queue = []; this.playing = false; this.token = 0; this.cur = null; this.getting = {}; this.made = new Map(); this.spoken = 0; }
  role(id) { return ROLES.find(r => r.id === id) || ROLES[0]; }
  usePiper() { return this.voiceKind() === "piper"; }
  model(voice) {
    const m = GLib.build_filenamev([VOICE_DIR, voice + ".onnx"]);
    if (GLib.file_test(m, GLib.FileTest.EXISTS) && GLib.file_test(m + ".json", GLib.FileTest.EXISTS)) return Promise.resolve(m);
    if (this.getting[voice]) return this.getting[voice];
    const url = voiceUrl(voice); if (!url) return Promise.reject(new Error("bad voice"));
    GLib.mkdir_with_parents(VOICE_DIR, 0o755);
    this.win.status("Downloading an announcer's voice, about 60 megabytes. This happens only once.");
    this.getting[voice] = download(url + ".json", m + ".json").then(() => download(url, m)).then(() => { delete this.getting[voice]; return m; }, e => { delete this.getting[voice]; throw e; });
    return this.getting[voice];
  }
  // Each line is kept as a WAV file, so calls like "Strike!" are said at once the next time.
  synth(text, who) {
    const voice = this.win.S.voices[who] || this.role(who).voice, rate = this.win.S.callRate * this.role(who).rate;
    const key = GLib.compute_checksum_for_string(GLib.ChecksumType.SHA1, voice + "|" + rate + "|" + text + (isOldPiper(this.piper) ? "|2" : ""), -1);
    const out = GLib.build_filenamev([CALLS_DIR, key + ".wav"]);
    if (GLib.file_test(out, GLib.FileTest.EXISTS)) return Promise.resolve(out);
    if (this.made.has(key)) return this.made.get(key);
    const p = this.model(voice).then(model => new Promise((res, rej) => {
      GLib.mkdir_with_parents(CALLS_DIR, 0o700);
      try {
        const args = [this.piper, "--model", model, "--output_file", out + ".part.wav", "--length_scale", String(Math.round(1000 / rate) / 1000), "--sentence_silence", "0.15"];
        const line = String(text).replace(/\s+/g, " ") + "\n";
        (isOldPiper(this.piper) ? runOldPiper(args, model, line) : runPiper(args, line)).then(() => {
          GLib.rename(out + ".part.wav", out);
          const keep = GLib.getenv("BP_KEEP_WAV"); if (keep) { try { Gio.File.new_for_path(out).copy(Gio.File.new_for_path(GLib.build_filenamev([keep, who + "-" + Date.now() + ".wav"])), Gio.FileCopyFlags.OVERWRITE, null, null); } catch (e) { /* tests only */ } }
          res(out);
        }).catch(rej);
      } catch (e) { rej(e); }
    })).finally(() => this.made.delete(key));
    this.made.set(key, p);
    return p;
  }
  // Urgent lines (the referee's count, a knockdown) go first and cut off small talk; old small talk is dropped.
  add(text, who, urgent) {
    if (!this.win.S.announcers) { this.win.status(text); return; }
    if (urgent) { this.queue = this.queue.filter(q => q.urgent); if (this.cur && this.curItem && !this.curItem.urgent) { const c = this.cur; this.cur = null; this.win.sounds.halt(c); } this.queue.push({ text, who, urgent: true }); }
    else { if (this.queue.length >= 3) { const i = this.queue.findIndex(q => !q.urgent); if (i >= 0) this.queue.splice(i, 1); } this.queue.push({ text, who }); }
    this.pump();
  }
  busy() { return this.playing || this.queue.length > 0; }
  // How long a line may take to say, at most. Nothing ever waits longer than this, so a voice that
  // never says it finished cannot stop the fight.
  limit(text, rate) { return Math.round((2 + String(text).split(/\s+/).length * 0.5 / (rate || 1)) * 1000); }
  wait(p, ms) { return new Promise(res => { let fin = false; const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { if (!fin) { fin = true; res("late"); } return false; }); p.then(v => { if (!fin) { fin = true; GLib.source_remove(id); res(v); } }, () => { if (!fin) { fin = true; GLib.source_remove(id); res("failed"); } }); }); }
  async pump() {
    if (this.playing) return; this.playing = true; const my = this.token;
    while (this.queue.length && my === this.token) {
      const item = this.queue.shift(); this.curItem = item; this.win.status(item.text);
      const rate = this.win.S.callRate * this.role(item.who).rate, kind = this.voiceKind();
      let said = false;
      try {
        if (kind === "piper") {
          if (this.queue[0]) this.synth(this.queue[0].text, this.queue[0].who).catch(() => {});
          // A line not made yet (the first time, or while a voice downloads) is said by the computer voice instead of keeping the fight waiting.
          const path = await this.wait(this.synth(item.text, item.who), 6000);
          if (my !== this.token) return;
          if (typeof path === "string" && path !== "late" && path !== "failed") {
            await this.wait(new Promise(res => { if (!this.win.sounds.ok) { res(); return; } this.cur = this.win.sounds.start(path, Math.min(1.2, this.win.S.volume / 75), res); if (!this.cur) res(); }), this.limit(item.text, rate) + 4000);
            said = true;
          } else if (TEST_AUDIO) log("announcer fell back: " + path);
        } else if (kind === "reader") { await this.wait(this.win.speaker.reader(item.text, rate), this.limit(item.text, rate) + 4000); said = true; }
        if (!said && my === this.token) await this.wait(this.win.speaker.read(item.text, rate), this.limit(item.text, rate) + 4000);
      } catch (e) { log("announcer: " + e); }
      if (my !== this.token) return;   // stopped while waiting: a newer line may be speaking now
      if (this.cur) { const c = this.cur; this.cur = null; this.win.sounds.halt(c); }
      this.spoken++;
    }
    if (my === this.token) { this.cur = null; this.playing = false; }
  }
  // "piper": the AI voices. "reader": your screen reader says the calls. "system": the computer's voice.
  voiceKind() { const k = this.win.S.voiceKind; if (SILENT) return "system"; return k === "reader" ? "reader" : k === "system" || !this.piper ? "system" : "piper"; }
  stop() { this.token++; this.queue.length = 0; if (this.cur) { const c = this.cur; this.cur = null; this.win.sounds.halt(c); } this.playing = false; this.win.speaker.stop(); }
}

// Cairo pen for the field picture.
function cairoPen(cr) {
  const set = c => cr.setSourceRGB(c[0], c[1], c[2]);
  return {
    rect(x, y, w, h, c) { set(c); cr.rectangle(x, y, w, h); cr.fill(); },
    circle(x, y, r, c) { set(c); cr.newSubPath(); cr.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); cr.fill(); },
    ring(x, y, r, c, w) { set(c); cr.setLineWidth(w || 2); cr.newSubPath(); cr.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); cr.stroke(); },
    line(x1, y1, x2, y2, c, w) { set(c); cr.setLineWidth(w || 2); cr.setLineCap(Cairo.LineCap.ROUND); cr.moveTo(x1, y1); cr.lineTo(x2, y2); cr.stroke(); },
    poly(pts, c) { set(c); cr.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) cr.lineTo(p[0], p[1]); cr.closePath(); cr.fill(); },
    text(s, x, y, size, c, align) { set(c); cr.selectFontFace("Sans", Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD); cr.setFontSize(Math.max(8, size)); const ext = cr.textExtents(s); cr.moveTo(align === "center" ? x - ext.width / 2 : x, y); cr.showText(s); }
  };
}

// ---- The window ---------------------------------------------------------------------------------------------------
class Win {
  constructor(app) {
    this.app = app;
    const saved = loadSave();
    this.S = fill(saved && saved.settings); this.career = KO.fixCareer(saved && saved.career);
    this.speaker = new Speaker(); this.sounds = new Sounds(this); this.booth = new Booth(this);
    this.fight = null; this.drill = null; this.timer = 0;
    this.win = new Gtk.ApplicationWindow({ application: app, title: NAME, default_width: 980, default_height: 860 });
    this.css = new Gtk.CssProvider();
    Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    const outer = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
    this.stack = new Gtk.Stack({ vexpand: true });
    this.statusLabel = new Gtk.Label({ label: "", wrap: true, xalign: 0, margin: 8, selectable: true, lines: 3, ellipsize: 3 });
    this.statusLabel.get_style_context().add_class("status");
    outer.pack_start(this.stack, true, true, 0); outer.pack_start(this.statusLabel, false, false, 0);
    this.win.add(outer);
    this.win.connect("key-press-event", (_w, ev) => this.onKey(ev, true));
    this.win.connect("key-release-event", (_w, ev) => this.onKey(ev, false));
    this.win.connect("set-focus", (_w, widget) => this.onFocus(widget));
    this.win.connect("delete-event", () => { this.quit(); return false; });
    this.applyStyle();
    this.homePage();
    this.win.show_all();
  }
  persist() { writeSave({ settings: this.S, career: this.career }); }
  status(t) { this.statusLabel.set_text(t); }
  say(text, urgent) { if (!text) return; this.status(text); if (this.S.speech) this.speaker.say(text, urgent, this.S.rate); }
  name(w, name, desc) { const acc = w.get_accessible(); if (acc) { if (name) Atk.Object.prototype.set_name.call(acc, name); if (desc) Atk.Object.prototype.set_description.call(acc, desc); } if (desc) w.set_tooltip_text(desc); return w; }
  button(label, fn, desc) { const b = Gtk.Button.new_with_mnemonic(label); b.get_child().set_line_wrap(true); b.connect("clicked", () => { this.sounds.play("click", 0.4); fn(); }); return this.name(b, label.replace(/_(?!_)/g, "").replace(/__/g, "_"), desc); }
  label(text, cls, focusable) { const l = new Gtk.Label({ label: text, wrap: true, xalign: 0, selectable: !!focusable, can_focus: !!focusable }); if (cls) l.get_style_context().add_class(cls); if (focusable) this.name(l, text); return l; }
  page(id, title, widgets, focus, back) {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 16 });
    box.pack_start(this.label(title, "title"), false, false, 0);
    for (const w of widgets) if (w) box.pack_start(w, false, false, 0);
    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER }); scroll.add(box);
    const old = this.stack.get_children(); this.stack.add_named(scroll, id + Date.now()); scroll.show_all(); this.stack.set_visible_child(scroll);
    for (const c of old) this.stack.remove(c);
    this.pageId = id; this.back = back || null; this.win.set_title(title + " - " + NAME);
    if (focus) { this.quiet = true; focus.grab_focus(); this.quiet = false; }
  }
  onFocus(w) {
    if (!w || this.quiet || !this.S.speech || !this.S.speakMenus || this.fight || this.drill || this.dj) return;
    w = w.get_ancestor(Gtk.ComboBoxText) || w;   // in a list, GTK gives the focus to a nameless button inside it
    const acc = w.get_accessible(); let t = acc ? Atk.Object.prototype.get_name.call(acc) || "" : "";
    if (w instanceof Gtk.CheckButton) t += w.get_active() ? ", on" : ", off";
    if (w instanceof Gtk.ComboBoxText) t += ", " + (w.get_active_text() || "");
    if (t) this.speaker.say(t, true, this.S.rate);
  }
  applyStyle() {
    const size = this.S.large ? 24 : 17;
    const colors = this.S.contrast
      ? "window, scrolledwindow, viewport, box, label { background: #000; color: #fff; } button, combobox button, entry { background: #000; color: #ffde00; border: 3px solid #ffde00; } button:focus { background: #ffde00; color: #000; } button label { background: transparent; color: inherit; }"
      : "window, viewport { background: #f7f2f2; color: #221315; } button { background: #fff; border: 2px solid #9b1c1c; border-radius: 12px; } button:focus { background: #fbe9e9; outline: 4px solid #1d4ed8; } .status { background: #f3dede; } .main { background: #9b1c1c; } .main label { color: #fff; } .main:focus label { color: #221315; }";
    this.css.load_from_data(`* { font-size: ${size}px; } .title { font-size: ${size + 10}px; font-weight: bold; } .title2 { font-size: ${size + 4}px; font-weight: bold; } .money { font-size: ${size + 3}px; font-weight: bold; } button { padding: 8px; } ${colors}`);
  }
  check(label, on, fn) { const c = Gtk.CheckButton.new_with_mnemonic(label); c.set_active(!!on); this.name(c, label.replace(/_/g, "")); c.connect("toggled", () => { fn(c.get_active()); this.persist(); }); return c; }
  choose(label, options, value, fn) {
    const box = new Gtk.Box({ spacing: 8 }), combo = new Gtk.ComboBoxText(), l = Gtk.Label.new_with_mnemonic(label);
    for (const [id, text] of options) combo.append(String(id), text);
    if (!combo.set_active_id(String(value))) combo.set_active(0);
    l.set_mnemonic_widget(combo); this.name(combo, label.replace(/_/g, "").replace(/:$/, ""));
    combo.connect("changed", () => { fn(combo.get_active_id()); this.persist(); });
    box.pack_start(l, false, false, 0); box.pack_start(combo, false, false, 0); return box;
  }
  // ---- Making your boxer
  newBoxerPage(note) {
    const replaces = this.career ? "Starting a new career replaces " + this.career.name + " and everything that boxer has won." : "";
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 }), e = new Gtk.Entry({ text: this.career ? this.career.name : "", max_length: 30 }), l = Gtk.Label.new_with_mnemonic("Your boxer's _name:");
    l.set_xalign(0); l.set_mnemonic_widget(e); this.name(e, "Your boxer's name"); box.pack_start(l, false, false, 0); box.pack_start(e, false, false, 0);
    let stance = "orthodox";
    const make = this.button("_Start my career", () => { const n = e.get_text().trim() || "Kid Sona"; this.career = KO.newCareer(n, stance, (Date.now() & 0x7fffffff) || 1); this.persist(); this.sounds.play("bell"); if (this.S.sport === "mma") { this.mmaPage("", "Welcome to the fight game, " + n + ". This is the cage. Start with Train, to learn the sounds and keys."); return; } this.homePage("Welcome to the fight game, " + n + ". Your first bout is on " + KO.CIRCUITS[0].name + "."); });
    make.get_style_context().add_class("main"); e.connect("activate", () => make.clicked());
    this.makeButton = make; this.nameEntry = e;
    this.page("newboxer", "Your boxer", [note ? this.label(note, "", true) : null, this.label("Welcome to Combat Man! Make your boxer. You start on the amateur circuit and fight your way to a world title."), replaces ? this.label(replaces, "", true) : null, box,
      this.choose("S_tance:", [["orthodox", "Orthodox: left hand forward"], ["southpaw", "Southpaw: right hand forward"]], stance, v => { stance = v; }),
      this.choose("_How hard:", Object.keys(KO.LEVELS).map(k => [k, KO.LEVELS[k].name]), this.S.level, v => { this.S.level = v; }),
      this.choose("Start _with:", SPORTS, this.S.sport, v => { this.S.sport = v; }),
      make, this.career ? this.button("_Back", () => this.homePage()) : null], e, this.career ? () => this.homePage() : null);
    this.say((note ? note + " " : "") + (replaces ? replaces + " " : "") + "Welcome to Combat Man! Type your boxer's name, choose a stance, how hard, and boxing or Mixed Martial Arts, then Start my career.", true);
  }
  // ---- Home
  homePage(note) {
    this.stopAll();
    if (!this.career) { this.newBoxerPage(); return; }
    const c = this.career, opp = KO.nextOpponent(c);
    const goals = KO.goalNews(c), next = KO.nextText(c); if (goals) this.persist();
    const fightB = this.button((KO.careerOver(c) ? "_1. Defend your title against " : "_1. Fight ") + opp.name, () => this.beforeFight(() => this.startFight(opp, false)), "Key 1");
    fightB.get_style_context().add_class("main");
    const cage = this.S.sport === "mma", cageB = this.button("_M. Mixed Martial Arts: train, fight, and quick cage fights", () => this.mmaPage(), "Key M");
    if (cage) cageB.get_style_context().add_class("main");
    const hist = c.history.length ? c.history.map((h, i) => (i + 1) + ". " + (h.result === "you" ? "Won" : h.result === "them" ? "Lost" : "Drew") + " against " + h.opp + " by " + h.how + " in round " + h.round + ".") : ["No fights yet."];
    const items = [this.label(KO.record(c) + ". $" + c.money + ". Status: " + KO.statusText(c) + ". Gym sessions before the fight: " + c.energy + ".", "money", true), goals ? this.label(goals, "", true) : null, this.label(next, "", true), cage ? cageB : null, fightB,   // the numbers go 1 to 9, then 0, then the letters: keep them in that order
      this.button("_2. Gym: train (" + c.energy + " sessions left)", () => this.gymPage(), "Key 2"),
      this.button("_3. Rest a week", () => { const t = KO.rest(c); this.persist(); this.homePage(t); }, "Key 3"),
      this.button("_4. Shop: gear", () => this.shopPage(), "Key 4"),
      this.button("_5. My record and profile", () => this.listPage("My boxer", KO.profile(c).concat(MMA.profileLines(c), ["", "Fight history:"], hist)), "Key 5"),
      this.button("_6. Quick fight: an exhibition, off the record", () => this.beforeFight(() => this.quickPage()), "Key 6"),
      this.button("_7. Settings", () => this.settingsPage(), "Key 7"),
      this.button("_8. Tutorial: learn to box, step by step, with your trainer" + (c.tutorial ? "" : " (start here!)"), () => this.startTutorial(() => this.homePage()), "Key 8"),
      this.button("_9. Challenges: " + KO.challengesDone(c) + " of " + KO.CHALLENGES.length + " special fights done", () => this.beforeFight(() => this.challengesPage()), "Key 9"),
      this.button("_0. Learn to pick a man up and throw him: a short lesson with your trainer" + (c.throwTutorial ? "" : " (new!)"), () => this.startTutorial(() => this.homePage(), "throw"), "Key 0"),
      cage ? null : cageB,
      this.button("_A. Achievements and prizes: " + KO.goalsDone(c) + " of " + KO.GOALS.length + " achievements, " + KO.prizesWon(c) + " of " + KO.PRIZES.length + " prizes", () => this.achievementsPage(), "Key A"),
      this.button("_Help", () => this.helpPage(), "F1"),
      this.button("Start a _new career", () => this.newBoxerPage()), this.button("_Delete my profile", () => this.deletePage()), this.button("_Quit", () => this.quit())];
    this.page("home", c.name, items, cage ? cageB : fightB);
    this.say((note ? note + " " : "") + (goals ? goals + " " : "") + c.name + ". " + KO.record(c) + ". " + next + " Press 1 to fight, 2 for the gym, M for Mixed Martial Arts.", true);
  }
  listPage(title, lines, back) {
    const b = this.button("_Back", back || (() => this.homePage()));
    this.page("list", title, lines.map(l => this.label(l || " ", "", !!l)).concat([b]), b, back || (() => this.homePage()));
    this.say(title + ". " + lines.slice(0, 2).join(" ") + " Press Shift Tab to read on.", true);
  }
  // The challenges: first the groups, then the special fights of one group.
  challengesPage(note) {
    this.stopAll(); this.fight = null;
    const c = this.career, done = KO.challengesDone(c) + " of " + KO.CHALLENGES.length + " special fights done.";
    const items = KO.groupLines(c).map(g => this.button(g.label, () => this.groupPage(g.id)));
    this.challengeButtons = items;
    this.page("challenges", "Challenges", [this.label(done + " The first time you meet the goal of a special fight, you earn money and a stat goes up by 2. They do not count on your record.", "money", true)].concat(items, [this.button("_Back", () => this.homePage())]), items[0], () => this.homePage());
    this.say((note ? note + " " : "") + "Challenges. " + done + " Choose a group.", true);
  }
  groupPage(id, played) {
    this.stopAll(); this.fight = null;
    const g = KO.GROUPS.find(x => x.id === id), lines = KO.challengeLines(this.career, id), items = lines.map(l => this.button(l.label, () => this.startFight(KO.challengeOpponent(l.id), false, false, l.id)));
    this.groupButtons = items;
    this.page("group", g.name, [this.label(g.about + " " + lines.length + " special fights.", "money", true)].concat(items, [this.button("_Back to the challenges", () => this.challengesPage())]), items[Math.max(0, lines.findIndex(l => l.id === played))], () => this.challengesPage());
    this.say(g.name + ". " + g.about + " Choose one of " + lines.length + ".", true);
  }
  // Achievements and prizes.
  achievementsPage(note) {
    const c = this.career, text = KO.achievementText(c), prizes = this.button("_Prize case: " + KO.prizesWon(c) + " of " + KO.PRIZES.length + " prizes", () => this.prizePage());
    const cats = KO.categoryLines(c).map(k => this.button(k.label, () => { const g = KO.goalLines(c, k.id); this.listPage(k.name, ["Still to do: " + g.open.length + "."].concat(g.open, ["Done: " + g.done.length + "."], g.done), () => this.achievementsPage()); }));
    this.achieveButtons = [prizes].concat(cats);
    this.page("achievements", "Achievements and prizes", [this.label(text, "money", true), prizes, this.label("Closest to you", "title2"), ...KO.nearestGoals(c).map(t => this.label(t, "", true)), this.label("All achievements", "title2"), ...cats, this.button("_Back", () => this.homePage())], prizes, () => this.homePage());
    this.say((note ? note + " " : "") + "Achievements and prizes. " + text, true);
  }
  prizePage(note, worn) {
    const c = this.career, l = KO.prizeLines(c), back = this.button("_Back to the achievements", () => this.achievementsPage());
    const robes = l.robes.map(p => this.button((c.robe === p.id ? "Wearing now: " : "Wear ") + p.name, () => { const t = KO.wear(c, p.id); this.persist(); this.prizePage(t, p.id); }));
    if (l.robes.length) robes.push(this.button(c.robe ? "Wear no robe" : "Wearing no robe now", () => { const t = KO.wear(c, ""); this.persist(); this.prizePage(t, ""); }));
    this.robeButtons = robes;
    const at = worn === undefined ? null : worn ? robes[l.robes.findIndex(p => p.id === worn)] : robes[robes.length - 1];
    this.page("prizes", "Prize case", [this.label(l.text, "money", true), ...l.own.map(t => this.label(t, "", true)), l.robes.length ? this.label("Your robes", "title2") : null, ...robes, back], at || robes[0] || back, () => this.achievementsPage());
    this.say((note ? note + " " : "Prize case. ") + (note ? "" : l.text), true);
  }
  // Deleting the boxer: always asked first, with No as the first choice.
  deletePage() {
    const text = KO.deleteText(this.career), keep = () => this.homePage("Your profile is kept."), no = this.button("_No, keep my profile", keep);
    no.get_style_context().add_class("main");
    const yes = this.button("_Yes, delete my profile", () => { const name = this.career.name; this.career = null; this.persist(); this.newBoxerPage("The profile of " + name + " is deleted."); });
    this.deleteButtons = [no, yes];
    this.page("delete", "Delete my profile", [this.label(text, "", true), no, yes], no, keep);
    this.say(text + " Press Enter to keep it, or Tab to Yes, delete my profile.", true);
  }
  quickPage() {
    const rng = KO.makeRng(Date.now() & 0x7fffffff);
    const picks = KO.QUICK.map(q => this.button(q.name, () => this.startFight(KO.quickOpponent(this.career, q.id, rng), false, true))); this.quickButtons = picks;
    this.page("quick", "Quick fight", [this.label("An exhibition: it does not count on your record, but a win brings money and a prize, and a loss costs a little money and status. 4 rounds.")].concat(picks, [this.button("_Mixed Martial Arts instead: a quick cage fight", () => this.mmaPage("quick")), this.button("_Back", () => this.homePage())]), picks[0], () => this.homePage());
    this.say("Quick fight. Choose your opponent.", true);
  }
  // ---- Fights and drills share the same screen layout
  arena(id, title, buttonsFor, drawFn, extra, back) {
    const da = new Gtk.DrawingArea({ height_request: 460, hexpand: true, can_focus: true });
    this.name(da, "The picture. Everything on it is also spoken.");
    da.connect("draw", (_w, cr) => { if (this.S.pictures) drawFn(cairoPen(cr), da.get_allocated_width(), da.get_allocated_height()); cr.$dispose(); return false; });
    const flow = new Gtk.FlowBox({ selection_mode: Gtk.SelectionMode.NONE, max_children_per_line: 5, min_children_per_line: 2, homogeneous: true });
    this.liveButtons = buttonsFor().map((def, i) => { const b = new Gtk.Button({ label: def.label }); b.get_child().set_line_wrap(true); b.connect("clicked", () => this.act(i)); this.name(b, def.label); flow.add(b); b.get_parent().set_can_focus(false); return b; });
    this.liveButtonsFor = buttonsFor;
    this.page(id, title, [this.S.pictures ? da : null, flow, extra], this.liveButtons[0], back);
    this.area = da;
  }
  startFight(opp, sparring, quick, challenge) {
    this.speaker.stop(); this.booth.stop(); this.drill = null;
    const f = KO.newFight(this.career, opp, { level: this.S.level, roundLen: this.S.roundLen, sparring: !!sparring, rounds: quick ? 4 : undefined, challenge, dodgeArrows: this.dodging(), throws: this.S.throws !== false, seed: (Date.now() & 0x7fffffff) || 1 });
    f.quick = !!quick; this.fight = f;
    this.arena("fight", f.sparring ? "Sparring" : f.you.s.name + " against " + f.them.s.name, () => KO.fightButtons(f), (p, w, h) => KOD.ring(p, f, w, h, this.S.contrast),
      this.button("_Leave the fight (Escape)", () => this.leaveFight()), () => this.leaveFight());
    this.run(KO.fightStart(f));
    this.go();
  }
  startDrill(id) {
    this.speaker.stop(); this.booth.stop(); this.fight = null;
    const d = KO.newDrill(this.career, id, (Date.now() & 0x7fffffff) || 1); this.drill = d;
    this.arena("drill", KO.DRILLS[id].name, () => KO.drillButtons(d), (p, w, h) => KOD.drill(p, d, w, h, this.S.contrast), this.button("_Stop (Escape)", () => this.gymPage()), () => this.gymPage());
    this.run(KO.drillStart(d));
    this.go();
  }
  go() { this.last = GLib.get_monotonic_time(); if (!this.timer) this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 15, () => this.tick()); }
  act(i) { const def = this.liveButtonsFor ? this.liveButtonsFor()[i] : null; if (def) this.key(def.action); }
  key(a) { if (this.fight) this.run(KO.fightKey(this.fight, a)); else if (this.drill) this.run(KO.drillKey(this.drill, a)); else if (this.tut) this.run(KO.tutorialKey(this.tut, a)); else if (this.dj) this.run(MMA.key(this.dj, a)); }
  // ---- Mixed Martial Arts: a category of its own, with the fight, and a page each for training, the quick fight and the challenges
  mmaPage(section, note, played) {
    this.stopAll(); this.fight = null; this.drill = null; this.tut = null; this.dj = null;
    const c = MMA.fix(this.career), sec = MMA.SECTIONS.find(x => x.id === section), said = note ? note + " " : "";
    if (!sec) {
      const items = [this.button("_1. " + MMA.fightLabel(c), () => this.startCage("fight", ""), "Key 1")].concat(MMA.SECTIONS.map((x, i) => this.button("_" + (i + 2) + ". " + x.name + (x.id === "challenges" ? " (" + MMA.challengesDone(c) + " of " + MMA.CHALLENGES.length + " done)" : "") + ". " + x.about, () => this.mmaPage(x.id), "Key " + (i + 2))));
      items[0].get_style_context().add_class("main"); this.mmaButtons = items;
      this.page("mma", "Mixed Martial Arts", [note ? this.label(note, "", true) : null, this.label(MMA.tabText(c), "", true), ...items, this.button("My _record in the cage", () => this.listPage("My record in the cage", MMA.profileLines(c), () => this.mmaPage())), this.button("_Back", () => this.homePage())], items[0], () => this.homePage());
      this.say(said + MMA.tabText(c) + " Press 1 to fight, 2 to train, 3 for a quick cage fight, 4 for the challenges.", true); return;
    }
    const kids = []; this.mmaButtons = []; let last = "", focus = null;
    for (const m of MMA.menu(c, sec.id)) { if (m.head !== last) { last = m.head; kids.push(this.label(last, "title2")); } const b = this.button(m.label, () => this.startCage(m.kind, m.id)); if (played && played === m.kind + m.id) focus = b; this.mmaButtons.push(b); kids.push(b); }
    this.page("mma-" + sec.id, sec.name, [note ? this.label(note, "", true) : null, this.label(sec.about, "", true), sec.id === "train" ? this.label(c.energy + " training sessions left before your next fight.", "money", true) : null, ...kids, sec.id === "train" ? this.button("_Rest a week", () => { const t = KO.rest(c); this.persist(); this.mmaPage("train", t); }) : null, this.button("_Back to Mixed Martial Arts", () => this.mmaPage())], focus || this.mmaButtons[0], () => this.mmaPage());
    this.say(said + sec.name + ". " + sec.about + (sec.id === "train" ? " " + c.energy + " sessions left." : ""), true);
  }
  // Where you go when a session is over: back to the page it was started from.
  afterCage(s, note) { const kind = s.drill ? "drill" : s.kind; this.mmaPage(MMA.sectionOf(kind), note, kind + s.id); }
  startCage(kind, id) {
    const c = this.career;
    const opts = { arrows: !!this.S.arrows, level: this.S.level, seed: (Date.now() & 0x7fffffff) || 1 };
    if (MMA.costsSession(kind) && c.energy <= 0) { this.sounds.play("tired"); this.say("You're worn out. Energy meter: 0 training sessions left. Rest a week, or go fight.", true); return; }
    this.speaker.stop(); this.booth.stop(); this.fight = null; this.drill = null; this.tut = null;
    const s = MMA.newSession(c, kind, id, opts); this.dj = s;
    const leave = () => { this.stopAll(); this.dj = null; this.afterCage(s, !s.over && (s.kind !== "lesson" || s.drill) ? "Stopped. Nothing counts." : null); };
    const hint = this.label(kind === "lesson" ? "Listen to your coach and press the key they ask for. R repeats. Escape leaves." : "S tells you how it is going. Escape leaves.", "", true);
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8 }); box.pack_start(hint, false, false, 0); box.pack_start(this.button("_Leave (Escape)", leave), false, false, 0);
    this.arena("cage", s.title, () => MMA.buttons(s), (p, w, h) => KOD.cage(p, s, w, h, this.S.contrast), box, leave);
    this.run(MMA.start(s));
    this.go();
  }
  // ---- The tutorial, offered before the first fight
  beforeFight(go) {
    const c = this.career; if (c.tutorial || c.skippedTutorial) { go(); return; }
    const take = this.button("_Take the tutorial with your trainer (about five minutes)", () => this.startTutorial(go)); take.get_style_context().add_class("main");
    this.page("offer", "Before your first fight", [this.label("Your trainer can teach you every sound and every key, one step at a time, before you step into the ring. You can take it again any time from the home screen.", "", true),
      take, this.button("_Skip it and go to the arena", () => { c.skippedTutorial = true; this.persist(); go(); }), this.button("_Back", () => this.homePage())], take, () => this.homePage());
    this.say("Before your first fight: would you like the tutorial with your trainer? It teaches every sound and key. Take the tutorial, or skip it and go to the arena.", true);
  }
  startTutorial(after, which) {
    this.speaker.stop(); this.booth.stop(); this.fight = null; this.drill = null;
    const x = KO.newTutorial(this.career, this.dodging(), which, !!this.S.arrows); x.after = after; this.tut = x;
    const flow = new Gtk.FlowBox({ selection_mode: Gtk.SelectionMode.NONE, max_children_per_line: 5, min_children_per_line: 2, homogeneous: true });
    this.liveButtonsFor = () => KO.tutorialButtons(x);
    this.liveButtons = KO.tutorialButtons(x).map((def, i) => { const b = new Gtk.Button({ label: def.label }); b.get_child().set_line_wrap(true); b.connect("clicked", () => this.act(i)); this.name(b, def.label); flow.add(b); b.get_parent().set_can_focus(false); return b; });
    const leave = () => { this.stopAll(); this.tut = null; this.homePage(); };
    this.page("tutorial", which === "throw" ? "Pick him up and throw him" : "Tutorial with your trainer", [this.label("Listen to your trainer and press the key they ask for. R repeats. Escape leaves the tutorial.", "", true), flow, this.button("_Leave the tutorial (Escape)", leave)], this.liveButtons[0], leave);
    this.area = null;
    this.run(KO.tutorialStart(x));
    this.go();
  }
  tick() {
    if (!this.fight && !this.drill && !this.tut && !this.dj) { this.timer = 0; return false; }
    const now = GLib.get_monotonic_time(), dt = Math.min(0.1, (now - this.last) / 1e6); this.last = now;
    // An error must never stop the fight's clock: it is written to the log, and the fight goes on.
    try { if (this.fight) this.run(KO.fightTick(this.fight, dt, this.booth.busy())); else if (this.drill) this.run(KO.drillTick(this.drill, dt, this.booth.busy())); else if (this.tut) this.run(KO.tutorialTick(this.tut, dt, this.booth.busy())); else this.run(MMA.tick(this.dj, dt, this.booth.busy())); }
    catch (e) { this.errors = (this.errors || 0) + 1; logError(e, "fight tick"); if (this.errors > 50) { this.timer = 0; this.say("Sorry, something went wrong. Your career is saved.", true); return false; } }
    return true;
  }
  run(evs) {
    this.evCount = (this.evCount || 0) + (evs ? evs.length : 0);
    for (const e of evs) {
      if (e.sound) this.sounds.play(e.sound, e.vol, e.pan);
      if (e.tone !== undefined) this.sounds.tone(e.tone);
      if (e.crowd !== undefined) this.sounds.crowd(this.fight && this.fight.sparring ? 0 : e.crowd);
      if (e.music) this.sounds.music(e.music);
      if (e.say) { if (e.who === "help") this.say(e.say, e.urgent); else this.booth.add(e.say, e.who, e.urgent); }
    }
    if ((this.pageId === "fight" || this.pageId === "drill" || this.pageId === "tutorial" || this.pageId === "cage") && this.liveButtonsFor) {
      this.liveButtonsFor().forEach((def, i) => { const b = this.liveButtons[i]; if (b && b.get_label() !== def.label) { b.set_label(def.label); this.name(b, def.label); } });
      if (this.area) this.area.queue_draw();
    }
    const f = this.fight, d = this.drill, x = this.tut, j = this.dj;
    if (j && j.over && !j.shown) { j.shown = true; this.persist(); const wait = () => { if (this.dj !== j) return false; if (this.booth.busy()) return true; this.stopAll(); this.dj = null; this.afterCage(j, j.summary); return false; }; GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1200, wait); }
    if (x && x.over && !x.shown) { x.shown = true; this.persist(); const wait = () => { if (this.tut !== x) return false; if (this.booth.busy()) return true; this.stopAll(); this.tut = null; x.after(); return false; }; GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, wait); }
    if (f && f.over && !f.shown) { f.shown = true; this.persist(); GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2500, () => { if (this.fight === f) this.afterFight(); return false; }); }
    if (d && d.over && !d.shown) { d.shown = true; this.persist(); GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1500, () => { if (this.drill === d) this.gymPage(d.summary); return false; }); }
  }
  stopAll() { if (this.timer) GLib.source_remove(this.timer); this.timer = 0; this.booth.stop(); this.sounds.crowd(0); }
  leaveFight() { const f = this.fight; this.stopAll(); this.fight = null; this.homePage(f && !f.over ? "The fight was called off. Nothing counts." : undefined); }
  afterFight() {
    const f = this.fight; this.stopAll(); this.fight = null;
    const title = (f.challenge ? (f.challengeMet ? "Challenge complete! " : "Challenge not met. ") : "") + (f.result === "you" ? "You win by " + f.how + "!" : f.result === "them" ? "You lose by " + f.how + "." : "A draw.");
    const next = this.button(f.sparring ? "_Back to the gym" : f.challenge ? "_Back to the challenges" : "_Home", () => f.sparring ? this.gymPage() : f.challenge ? this.groupPage(f.challenge.group, f.challenge.id) : this.homePage());
    next.get_style_context().add_class("main");
    if (f.rewards) this.say(title + " " + f.rewards, true);
    this.page("after", title, [this.label(f.summary, "", true), this.label("Money: $" + this.career.money + ". Status: " + KO.statusText(this.career) + ". " + KO.record(this.career) + ".", "money", true), next], next, () => this.homePage());
  }
  // ---- The gym and the shop
  gymPage(note) {
    this.stopAll(); this.fight = null; this.drill = null;
    const c = this.career, out = c.energy <= 0;
    const items = Object.keys(KO.DRILLS).map(id => { const D = KO.DRILLS[id]; return this.button(D.name + ": builds " + D.stat + (c.drills[id] ? ", best " + c.drills[id] + "%" : ""), () => {
      if (out) { this.sounds.play("tired"); this.say("You're worn out. Energy meter: 0 training sessions left. Rest a week, or go fight.", true); return; }
      if (id === "sparring") this.startFight(Object.assign(KO.newOpponent(KO.makeRng(Date.now() & 0x7fffffff), Math.max(25, c.defense), {}), { circuit: 0 }), true); else this.startDrill(id);
    }); });
    this.gymButtons = items;
    this.page("gym", "The gym", [this.label(out ? "No sessions left. Rest a week, or go fight." : c.energy + " sessions left before your next fight.", "money", true)].concat(items, [this.button("_Rest a week", () => { KO.rest(c); this.persist(); this.gymPage("You rest. 3 sessions."); }), this.button("_Back", () => this.homePage())]), items[0], () => this.homePage());
    this.say((note ? note + " " : "") + "The gym. " + (out ? "You have no sessions left. Rest a week, or go fight." : c.energy + " sessions left. Choose a drill."), true);
  }
  shopPage(note) {
    const c = this.career;
    const items = KO.GEAR.map(g => this.button(g.name + ", $" + g.price + (c.gear.indexOf(g.id) >= 0 ? ", you have it" : "") + ": " + g.about, () => { const err = KO.buy(c, g.id); this.persist(); if (err) { this.sounds.play("tired"); this.shopPage(err); } else { this.sounds.play("bell", 0.4); this.shopPage("You bought " + g.name + "."); } }));
    this.shopButtons = items;
    this.page("shop", "The shop", [this.label("You have $" + c.money + ".", "money", true)].concat(items, [this.button("_Back", () => this.homePage())]), items[0], () => this.homePage());
    this.say((note ? note + " " : "") + "The shop. You have " + c.money + " dollars.", true);
  }
  // ---- Settings and help
  settingsPage() {
    const S = this.S;
    const first = this.choose("_How hard:", Object.keys(KO.LEVELS).map(k => [k, KO.LEVELS[k].name]), S.level, v => { S.level = v; });
    const piperNote = this.booth.piper ? null : this.label("The natural AI voices (Piper) are not installed, so your computer's voice calls the fight. Run the Linux installer again to add them.", "", true);
    this.page("settings", "Settings", [first, this.choose("The home screen starts _with:", SPORTS, S.sport, v => { S.sport = v; }), this.choose("_Round length:", [[60, "1 minute"], [120, "2 minutes"], [180, "3 minutes, like the pros"]], S.roundLen, v => { S.roundLen = +v; }),
      this.check("_Announcers and the referee speak", S.announcers, v => { S.announcers = v; }), piperNote,
      this.choose("Announcers' _voice:", [["piper", "AI voices (Piper), a different voice for each job"], ["reader", "Your screen reader's voice"], ["system", "The computer's voice"]], S.voiceKind, v => { S.voiceKind = v; S.piper = v === "piper"; this.booth.stop(); this.booth.add(v === "reader" ? "Your screen reader now calls the fight." : v === "system" ? "The computer's voice now calls the fight." : "The AI voices now call the fight.", "pbp"); }),
      this.check("Fight with just the _arrow keys: when a punch is coming they defend, otherwise they punch", S.arrows, v => { S.arrows = v; this.say(v ? "Arrows only. When a punch is coming: Left and Right slip, Down ducks or blocks, Up leans back. Otherwise: Up jab, Up twice an uppercut, Right a right hand, Left a left hook, Down a body shot. Down twice quickly picks him up to throw him." : "All the keys again.", true); }),
      this.check("_Dodge with the arrow keys only: punches stay on J K U I O M, Shift and Space no longer dodge or block", S.dodgeArrows, v => { S.dodgeArrows = v; this.say(v ? "Dodge with the arrows only. Left and Right slip, Down ducks, or blocks a body shot when one is coming, Up leans back. Page Up steps in, Page Down steps back." + (S.arrows ? " Fighting with just the arrow keys is also on, and it comes first." : "") : "Shift and Space dodge and block again.", true); }),
      this.check("Thro_ws in boxing: both boxers can pick each other up and throw each other", S.throws !== false, v => { S.throws = v; this.say(v ? "Throws are on. P picks him up, and he can grab you, too." : "Throws are off. Boxing with punches only. The special fights about throwing still have them.", true); })]
      .concat(ROLES.map(r => this.choose(r.name + "'s voice:", PIPER_VOICES, S.voices[r.id], v => { S.voices[r.id] = v; this.booth.add("This is " + r.name.toLowerCase() + ".", r.id); })),
        [this.choose("Announcers' _speed:", [[0.85, "Slow"], [1, "Normal"], [1.15, "Fast"], [1.3, "Very fast"]], S.callRate, v => { S.callRate = +v; }),
          this.check("Sound _effects", S.sounds, v => { S.sounds = v; }), this.choose("Sound v_olume:", [[50, "Quiet"], [70, "Medium"], [85, "Loud"], [100, "Loudest"]], S.volume, v => { S.volume = +v; this.sounds.play("hit_head"); }),
          this.check("_Crowd noise", S.crowd, v => { S.crowd = v; }), this.choose("Crowd vol_ume:", [[20, "Quiet"], [40, "Medium"], [60, "Loud"]], S.crowdVolume, v => { S.crowdVolume = +v; }),
          this.check("_Music", S.music, v => { S.music = v; }),
          this.check("App voice reads _help and menus (turn off if your screen reader does)", S.speech, v => { S.speech = v; if (!v) this.speaker.stop(); }),
          this.check("Read _buttons aloud as I move", S.speakMenus, v => { S.speakMenus = v; }),
          this.check("Show the _pictures", S.pictures, v => { S.pictures = v; }), this.check("_Large text", S.large, v => { S.large = v; this.applyStyle(); }), this.check("High con_trast", S.contrast, v => { S.contrast = v; this.applyStyle(); }),
          this.button("_Back", () => this.homePage())]), first, () => this.homePage());
    this.say("Settings. Changes are saved by themselves.", true);
  }
  helpPage() {
    const b = this.button("_Back", () => this.homePage());
    this.page("help", "Help", KO.HELP_TEXT.split("\n\n").map(t => this.label(t, "", true)).concat([this.label("Sounds: " + Object.keys(SK.GUIDE).map(k => SK.GUIDE[k]).join("; ") + ".", "", true), b]), b, () => this.homePage());
    this.say("Help. Press Shift Tab to read it, or Escape to go back.", true);
  }
  // ---- Keys
  // Dodge with the arrow keys only. Fighting with just the arrow keys comes first when both are on.
  dodging() { return !!this.S.dodgeArrows && !this.S.arrows; }
  onKey(ev, down) {
    const name = Gdk.keyval_name(ev.get_keyval()[1]) || "", S = this.S;
    const live = this.pageId === "fight" || this.pageId === "drill" || this.pageId === "tutorial" || this.pageId === "cage";
    if (!down) { if (live && name === "space" && this.fight && this.fight.phase === "round" && !this.dodging()) { this.key("blockOff"); return true; } return false; }
    if (name === "F1") { this.helpPage(); return true; }
    if (name === "F2") { S.speech = !S.speech; this.persist(); this.speaker.say(S.speech ? "App voice on." : "App voice off.", true, S.rate); return true; }
    if (name === "F3") { S.sounds = !S.sounds; this.persist(); this.say(S.sounds ? "Sounds on." : "Sounds off.", true); return true; }
    if (name === "F4") { S.crowd = !S.crowd; this.persist(); this.sounds.crowd(S.crowd ? 0.5 : 0); this.say(S.crowd ? "Crowd on." : "Crowd off.", true); return true; }
    if (name === "Escape") { if (this.back) this.back(); return true; }
    if (this.win.get_focus() instanceof Gtk.Entry) return false;
    if (ev.get_state()[1] & (Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.MOD1_MASK)) return false;
    const k = name.length === 1 ? name.toLowerCase() : name;
    if (this.pageId === "mma") { const go = { "1": () => this.startCage("fight", ""), "2": () => this.mmaPage("train"), "3": () => this.mmaPage("quick"), "4": () => this.mmaPage("challenges") }[k]; if (go) { go(); return true; } return false; }
    if (this.pageId === "home" && this.career) {
      const c = this.career, map = { "1": () => this.beforeFight(() => this.startFight(KO.nextOpponent(c), false)), "2": () => this.gymPage(), "4": () => this.shopPage(), "6": () => this.beforeFight(() => this.quickPage()), "7": () => this.settingsPage(), "8": () => this.startTutorial(() => this.homePage()), "9": () => this.beforeFight(() => this.challengesPage()), "0": () => this.startTutorial(() => this.homePage(), "throw"), m: () => this.mmaPage(), a: () => this.achievementsPage() };
      if (map[k]) { map[k](); return true; } return false;
    }
    if (!live) return false;
    if (this.held && this.held === name) return true;   // a key held down repeats; count it once
    this.held = name; GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => { this.held = null; return false; });
    if (this.dj) {
      if (k === "r" && this.dj.kind === "lesson") { this.key("repeat"); return true; }
      if (/^(Up|Down|Left|Right)$/.test(k)) { this.run(MMA.arrow(this.dj, k.toLowerCase())); return true; }
      if (k === "space" || k === "Return" || k === "KP_Enter") { this.key("space"); return true; }
      const act = MMA.KEYS[k]; if (act) { this.key(act); return true; }
      return false;
    }
    if (S.arrows && /^(Up|Down|Left|Right)$/.test(k)) { const dir = k.toLowerCase(); this.run(this.fight ? KO.fightArrow(this.fight, dir) : this.drill ? KO.drillArrow(this.drill, dir) : KO.tutorialArrow(this.tut, dir)); return true; }
    if (this.dodging() && !this.drill) {
      if (/^(Up|Down|Left|Right)$/.test(k)) { const dir = k.toLowerCase(); this.run(this.fight ? KO.fightDodge(this.fight, dir) : KO.tutorialDodge(this.tut, dir)); return true; }
      if (k === "Shift_L" || k === "Shift_R") return true;
      if (k === "Page_Up") { this.key("forward"); return true; }
      if (k === "space" || k === "Return" || k === "KP_Enter") { this.key("space"); return true; }
    }
    if (k === "space" || k === "Return" || k === "KP_Enter") { this.key(this.fight && this.fight.phase === "round" && k === "space" ? "blockOn" : "space"); return true; }
    if (this.tut && k === "r") { this.key("repeat"); return true; }
    const map = { j: "jab", k: "cross", u: "hook", i: "hook2", o: "upper", m: "body", c: "clinch", p: "throw", s: "status", Left: "slipL", Right: "slipR", Down: "duck", Up: "forward", Page_Down: "back", Shift_L: "lean", Shift_R: "lean" };
    if (map[k]) { this.key(map[k]); return true; }
    return false;
  }
  quit() { this.stopAll(); this.sounds.stopAll(); this.speaker.close(); this.persist(); this.win.destroy(); }
}

// A check for tests: a boxer, a fight played by a simple plan, a drill, the shop and every page.
async function selfTest(w) {
  const must = (ok, what) => { if (!ok) throw new Error(what); };
  const pause = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return false; }));
  const shots = GLib.getenv("BP_SHOTS");
  const shot = async name => { if (!shots) return; await pause(300); while (Gtk.events_pending()) Gtk.main_iteration(); const gw = w.win.get_window(), pb = Gdk.pixbuf_get_from_window(gw, 0, 0, gw.get_width(), gw.get_height()); if (pb) pb.savev(GLib.build_filenamev([shots, name + ".png"]), "png", [], []); };
  w.newBoxerPage(); w.nameEntry.set_text("Test Kid"); w.makeButton.clicked(); must(w.career && w.career.name === "Test Kid", "boxer"); await shot("l1-home");
  w.beforeFight(() => {}); must(w.pageId === "offer", "the tutorial is offered first");
  w.startTutorial(() => w.homePage());
  for (let i = 0; i < 4000 && w.tut && !w.tut.over; i++) {
    const x = w.tut, st = x.steps[x.step];
    if (x.phase === "wait") { for (let n = 0; n < (st.times || 1); n++) w.key(st.want[0]); if (st.then) w.key(st.then[0]); }
    if (x.phase === "practice" && x.practice.att && !x.practice.att.done) { const kk = x.practice.att.kind; w.key(kk === "jab" || kk === "cross" ? "slipL" : kk === "upper" ? "lean" : kk === "body" ? "blockOn" : "duck"); }
    w.booth.stop(); w.run(KO.tutorialTick(x, 0.3, false)); await pause(5);
  }
  must(w.career.tutorial === true, "tutorial finished"); for (let i = 0; i < 300 && w.pageId !== "home"; i++) { w.booth.stop(); await pause(100); } must(w.pageId === "home", "home after the tutorial " + w.pageId);
  const calls = parseInt(GLib.getenv("BP_SELFTEST_CALLS") || "0", 10);
  w.startFight(KO.nextOpponent(w.career), false); const f = w.fight; f.roundLen = 20; f.rounds = 2;
  if (calls) for (let i = 0; i < 2400 && w.booth.spoken < calls; i++) await pause(50);
  for (let i = 0; i < (calls ? 40000 : 6000) && !f.over; i++) {
    if (!calls) { w.booth.stop(); if (f.phase !== "round" && f.phase !== "down") w.run(KO.fightTick(f, 0.5, false)); }
    if (f.phase === "down" && f.down && f.down.mine) w.key("space");
    if (f.attack && f.attack.at - f.t < 0.3 && !f.you.def) w.key(f.attack.kind === "upper" ? "lean" : /hook/.test(f.attack.kind) ? "duck" : "slipL");
    if (i % 7 === 0) w.key(["jab", "cross", "hook", "body"][i % 4]);
    if (i === 150) await shot("l2-fight");
    await pause(10);
  }
  must(f.over, "the fight ended"); await pause(2700); must(w.pageId === "after", "after page " + w.pageId); await shot("l3-after");
  w.gymPage(); w.gymButtons[0].clicked(); w.key("space"); const d = w.drill; d.len = 2; await pause(600); await shot("l4-drill");
  for (let i = 0; i < 300 && !d.over; i++) await pause(10);
  await pause(1700); must(w.pageId === "gym", "back at the gym");
  w.career.money += 1000; w.shopPage(); w.shopButtons[0].clicked(); must(w.career.gear.indexOf("gloves") >= 0, "gloves");
  // A challenge: from its page, one short fight, then its result and the way back to the challenges.
  w.challengesPage(); must(w.pageId === "challenges" && w.challengeButtons.length === KO.GROUPS.length, "the challenges page"); await shot("l5-challenges");
  w.career.prizes = { mug: 1, goldrobe: 1 }; w.homePage(); w.achievementsPage(); must(w.pageId === "achievements" && w.achieveButtons.length === KO.CATEGORIES.length + 1, "the achievements"); await shot("l5-achievements");
  w.achieveButtons[1].clicked(); must(w.pageId === "list", "one kind of achievement"); await shot("l5-goals"); w.back(); must(w.pageId === "achievements", "back from the list");
  w.achieveButtons[0].clicked(); must(w.pageId === "prizes", "the prize case"); w.robeButtons[0].clicked(); must(w.career.robe === "goldrobe" && w.win.get_focus() === w.robeButtons[0], "wearing the robe, focus kept"); await shot("l5-prizes"); w.robeButtons[1].clicked(); must(!w.career.robe, "no robe"); w.challengesPage();
  let listed = 0; for (const x of KO.GROUPS) { w.groupPage(x.id); listed += w.groupButtons.length; } must(listed === KO.CHALLENGES.length, "every special fight is in a group: " + listed); w.challengesPage();
  w.challengeButtons[0].clicked(); must(w.pageId === "group" && w.win.get_focus() === w.groupButtons[0], "the first group, on its first fight"); await shot("l5-group");
  w.groupButtons[0].clicked(); const g = w.fight; must(g && g.challenge && g.challenge.id === "firstko", "a challenge fight"); g.roundLen = 10;
  for (let i = 0; i < 6000 && !g.over; i++) { w.booth.stop(); if (g.phase !== "round" && g.phase !== "down") w.run(KO.fightTick(g, 0.5, false)); if (g.phase === "down" && g.down && g.down.mine) w.key("space"); if (i % 5 === 0) w.key(["jab", "cross", "hook", "body"][i % 4]); await pause(10); }
  must(g.over && /Challenge/.test(g.summary), "the challenge result"); await pause(2700); must(w.pageId === "after", "after the challenge " + w.pageId); w.win.get_focus().clicked(); must(w.pageId === "group" && w.win.get_focus() === w.groupButtons[0], "back in the group, on the fight just played");
  // Dodge with the arrow keys only, through the real key handler: Shift and Space do nothing in a round.
  const press = name => { w.held = null; const kv = Gdk.keyval_from_name(name); return w.onKey({ get_keyval: () => [true, kv], get_state: () => [true, 0] }, true); };
  w.S.dodgeArrows = true; w.startFight(KO.nextOpponent(w.career), false); const h = w.fight; h.roundLen = 10; h.rounds = 2;
  must(h.dodgeArrows && KO.fightButtons(h)[9].label === "Lean back (Up)", "the fight knows about arrow dodging");
  let tested = false, dodged = 0;
  for (let i = 0; i < 6000 && !h.over; i++) {
    w.booth.stop(); if (h.phase !== "round" && h.phase !== "down") w.run(KO.fightTick(h, 0.5, false));
    if (h.phase === "down" && h.down && h.down.mine) press("space");
    else if (h.attack && !h.you.def && !h.you.block && h.attack.at - h.t < 0.3) {
      if (!tested) { press("Shift_L"); press("space"); must(!h.you.def && !h.you.block, "Shift and Space do not dodge or block"); tested = true; }
      press(h.attack.kind === "upper" ? "Up" : h.attack.kind === "jab" ? "Left" : h.attack.kind === "cross" ? "Right" : "Down"); if (h.you.def || h.you.block) dodged++;
    } else if (i % 7 === 0) press("jkuiom"[i % 6]);
    await pause(10);
  }
  must(h.over && tested && dodged > 3, "a whole fight dodging with just the arrows"); w.S.dodgeArrows = false; await pause(2700);
  // The throwing lesson, through the real key handler.
  const KEY_OF = { space: "space", status: "s", up: "Up", down: "Down", left: "Left", right: "Right", slipL: "Left", slipR: "Right", duck: "Down", lean: "Shift_L", forward: "Up" };
  const tapKey = k => { w.held = null; press(k); };
  w.homePage(); tapKey("0"); { const x = w.tut; must(x && x.which === "throw" && w.pageId === "tutorial", "the throwing lesson from the home screen"); await shot("l6-throw-lesson");
    for (let i = 0; i < 4000 && w.tut === x && !x.over; i++) { const st = x.steps[x.step], at = x.practice && x.practice.att;
      if (x.phase === "wait") for (let n = 0; n < (st.times || 1); n++) tapKey(st.want[0] === "throw" || x.stage === 1 ? "p" : KEY_OF[st.want[0]]);
      else if (x.phase === "wind") { if (x.wind.t / x.wind.len > 0.97) tapKey("p"); }
      else if (x.phase === "practice" && at && !at.done) tapKey(at.kind === "jab" ? "Left" : at.kind === "upper" ? "Shift_L" : "Down");
      w.booth.stop(); w.run(KO.tutorialTick(x, 0.05, false)); await pause(2); }
    must(w.career.throwTutorial === true && x.good === 6, "the throwing lesson finished, all right: " + x.good); for (let i = 0; i < 100 && w.pageId !== "home"; i++) { w.booth.stop(); await pause(100); } must(w.pageId === "home", "home after the throwing lesson"); }
  // A throw in a real fight: P picks him up, P slams him; then he picks you up, and Space gets you loose.
  w.S.level = "Rookie"; w.startFight(KO.nextOpponent(w.career), false); { const f = w.fight; must(f.throws && KO.fightButtons(f).some(b => /Pick him up/.test(b.label)), "throws are on"); for (let i = 0; i < 200 && f.phase !== "round"; i++) { w.booth.stop(); w.run(KO.fightTick(f, 0.5, false)); }
    for (let i = 0; i < 40 && !f.stats.throws; i++) { f.attack = null; f.nextAttack = f.t + 9; f.liftWait = 0; f.you.stam = 100; f.you.busyUntil = 0; tapKey("p"); if (f.lift) { while (f.lift && f.lift.t / f.lift.len < 0.97) w.run(KO.fightTick(f, 0.03, false)); await shot("l6-throw"); if (f.lift) tapKey("p"); } }
    must(f.stats.throws === 1, "P picks him up and throws him"); f.lift = { by: "them", t: 0, len: 9, band: -1, got: 0, need: 3, last: -9 }; const loose = f.stats.looseFrom; for (let i = 0; i < 30 && f.lift; i++) { tapKey("space"); w.run(KO.fightTick(f, 0.12, false)); } must(!f.lift && f.stats.looseFrom === loose + 1, "Space gets you loose"); w.leaveFight(); }
  w.held = null;
  w.homePage(); press("m"); must(w.pageId === "mma" && w.win.get_focus() === w.mmaButtons[0], "Mixed Martial Arts from the home screen, on the fight"); await shot("l7-mma"); press("3"); must(w.pageId === "mma-quick", "the quick cage fight"); press("Escape"); must(w.pageId === "mma", "Escape goes back"); press("4"); must(w.pageId === "mma-challenges" && w.mmaButtons.length === MMA.CHALLENGES.length, "the cage challenges"); press("Escape"); press("2"); must(w.pageId === "mma-train", "Train"); await shot("l7-train"); for (const k in MMA.KEYS) KEY_OF[MMA.KEYS[k]] = k; Object.assign(KEY_OF, { knee: "m", kimura: "k", pound: "j", finish: "space" });
  const pick = re => { const b = w.mmaButtons.find(x => re.test(x.get_label())); must(b, "button " + re); b.clicked(); };
  pick(/^Lesson 1:/); { const s = w.dj; must(s && s.lesson, "an MMA lesson");
    for (let i = 0; i < 3000 && w.dj === s && !s.over; i++) { const st = s.lesson.steps[s.step]; w.held = null; if (s.phase === "wait") press(KEY_OF[st.want[0]]); else if (s.phase === "practice" && s.practice.att && !s.practice.att.done) press(KEY_OF[MMA.ATTACKS[s.practice.att.kind].right[0]]); w.booth.stop(); w.run(MMA.tick(s, 0.3, false)); await pause(5); }
    must(s.over && w.career.mma.lessons.m1, "the MMA lesson passed"); for (let i = 0; i < 100 && w.pageId !== "mma-train"; i++) { w.booth.stop(); await pause(100); } must(w.pageId === "mma-train" && w.win.get_focus() === w.mmaButtons[0], "back in Train, on the lesson"); }
  w.career.energy = 3; for (const re of [/^Pad work/, /^Ground defense/]) { pick(re); const s = w.dj, e = w.career.energy; must(s && s.drill, "a cage drill");
    for (let i = 0; i < 3000 && w.dj === s && !s.over; i++) { const p = s.practice; w.held = null; if (s.phase === "practice" && p.att && !p.att.done) press(KEY_OF[(s.drill.id === "pads" ? MMA.CALLS : MMA.ATTACKS)[p.att.kind].right[0]]); w.booth.stop(); w.run(MMA.tick(s, 0.2, false)); await pause(2); }
    must(s.over && s.good === s.tries && w.career.energy === e - 1, "the drill, all right: " + s.summary); for (let i = 0; i < 100 && w.pageId !== "mma-train"; i++) { w.booth.stop(); await pause(100); } must(w.pageId === "mma-train", "back in Train"); }
  const cageFight = async s => { for (let i = 0; i < 9000 && w.dj === s && !s.over; i++) { w.held = null; if (s.phase !== "round") press("space"); else if (s.lock) press("Up"); else if (s.mine) { if (s.mine.wind.t / s.mine.wind.len > 0.97) press("space"); } else if (s.attack) press(KEY_OF[MMA.ATTACKS[s.attack.kind].right[0]]); else if (i % 9 === 0) press(["j", "k", "l", "t", "p"][(i / 9) % 5]); w.booth.stop(); w.run(MMA.tick(s, 0.08, false)); await pause(3); } };
  w.mmaPage("quick"); pick(/^An easy opponent/); { const s = w.dj, rec = MMA.record(w.career); must(s && s.kind === "quick" && s.len === 120 && s.rounds === 3, "a quick cage fight"); s.len = 15; await cageFight(s); must(s.over && MMA.record(w.career) === rec && /exhibition/.test(s.summary), "the quick fight changes nothing"); for (let i = 0; i < 100 && w.pageId !== "mma-quick"; i++) { w.booth.stop(); await pause(100); } must(w.pageId === "mma-quick", "back at the quick fights"); }
  w.S.level = "Rookie"; w.mmaPage(); w.held = null; press("1"); { const s = w.dj; must(s && s.kind === "fight", "a cage fight"); s.len = 20; s.rounds = 2; let shots = 0;
    for (let i = 0; i < 9000 && w.dj === s && !s.over; i++) { w.held = null;
      if (s.phase !== "round") press("space"); else if (s.lock) press("Up"); else if (s.mine) { if (s.mine.wind.t / s.mine.wind.len > 0.97) press("space"); } else if (s.attack) press(KEY_OF[MMA.ATTACKS[s.attack.kind].right[0]]); else if (i % 9 === 0) press(["j", "k", "l", "t", "c", "m", "a", "p"][(i / 9) % 8]);
      if (s.phase === "round" && !shots && s.clock > 4) { shots = 1; await shot("l8-cage"); }
      w.booth.stop(); w.run(MMA.tick(s, 0.08, false)); await pause(4); }
    must(s.over && w.career.mma.history.length === 1 && /You (win|lose)|fight ends/.test(s.summary), "the cage fight counts: " + s.summary); for (let i = 0; i < 100 && w.pageId !== "mma"; i++) { w.booth.stop(); await pause(100); } must(w.pageId === "mma", "back in Mixed Martial Arts"); }
  w.S.sport = "mma"; w.homePage(); must(/Mixed Martial Arts/.test(w.win.get_focus().get_label()), "the home screen can start with the cage"); w.S.sport = "boxing"; w.homePage();
  // The real recordings are found in www/sounds, for every recorded sound.
  for (const n of SK.RECORDED) must(w.sounds.path(n).indexOf("/www/sounds/") >= 0 && w.sounds.has(n), "the recording " + n);
  w.quickPage(); must(w.quickButtons.length === KO.QUICK.length, "every quick fight"); w.settingsPage(); w.helpPage(); w.homePage();
  must(GLib.file_test(SAVE, GLib.FileTest.EXISTS), "saved");
  const rec = KO.record(w.career), belt = w.career.circuit;
  // The world champion defends the title.
  w.career.circuit = KO.CIRCUITS.length; w.homePage(); must(/Defend your title against /.test(w.win.get_focus().get_label()), "a title defense"); w.held = null; press("1"); must(w.fight && w.fight.bonus && w.fight.rounds === 12, "the title fight starts, with a trainer's challenge"); w.leaveFight(); w.career.circuit = belt;
  // Deleting the profile: No keeps it, Yes removes it and asks for a new boxer.
  w.homePage(); w.deletePage(); must(w.win.get_focus() === w.deleteButtons[0], "it asks first, and No has the focus"); await shot("l9-delete");
  w.deleteButtons[0].clicked(); must(w.pageId === "home" && w.career, "No keeps the profile"); w.deletePage(); press("Escape"); must(w.pageId === "home" && w.career, "Escape keeps it");
  const level = w.S.level; w.deletePage(); w.deleteButtons[1].clicked(); must(!w.career && w.pageId === "newboxer" && !loadSave().career, "Yes deletes it"); must(loadSave().settings.level === level, "the settings stay");
  w.nameEntry.set_text("Second Kid"); w.makeButton.clicked(); must(w.career.name === "Second Kid" && w.career.wins === 0 && !Object.keys(w.career.challenges).length && w.pageId === "home", "a fresh boxer");
  print("SELFTEST OK " + rec);
  w.quit();
}
// A long test (BP_SOAK=seconds): fights at real speed with the real announcers, a simple boxer at the
// keys, watching for the fight stopping (nothing happening for 30 seconds) and for open files piling up.
async function soakTest(w, seconds) {
  const pause = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return false; }));
  const fds = () => { try { const d = Gio.File.new_for_path("/proc/self/fd").enumerate_children("standard::name", 0, null); let n = 0; while (d.next_file(null)) n++; return n; } catch (e) { return -1; } };
  if (!w.career) w.career = KO.newCareer("Soak Kid", "orthodox", 7); w.career.tutorial = true; w.S.roundLen = 180;
  const start = () => { w.startFight(KO.nextOpponent(w.career), false); };
  start();
  let last = 0;
  GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
    const f = w.fight; if (!f) return true;
    if (f.phase === "down" && f.down && f.down.mine) w.key("space");
    else if (f.attack && !f.you.def && f.attack.at - f.t < 0.3) w.key(f.attack.kind === "upper" ? "lean" : /hook/.test(f.attack.kind) ? "duck" : f.attack.kind === "body" ? "blockOn" : "slipL");
    else if (!f.attack && f.phase === "round" && f.t - last > 0.8) { last = f.t; w.key(["jab", "cross", "hook", "body"][Math.floor(f.t) % 4]); w.key("blockOff"); }
    return true;
  });
  let lastEv = -1, still = 0, maxFd = 0, stalls = 0, fights = 1;
  for (let t = 0; t < seconds; t += 5) {
    await pause(5000);
    if (!w.fight || w.fight.over) { await pause(3000); fights++; start(); }
    const f = w.fight, n = fds(); maxFd = Math.max(maxFd, n);
    if (w.evCount === lastEv) { still += 5; if (still === 30) { stalls++; print("SOAK STALL at " + t + " s: phase " + f.phase + ", announcers busy " + w.booth.busy() + ", timer " + (w.timer ? "on" : "off") + ", open files " + n); } } else still = 0;
    lastEv = w.evCount;
    if (t % 60 === 0) print("SOAK " + t + " s: fight " + fights + ", round " + f.round + ", open files " + n + ", lines spoken " + w.booth.spoken);
  }
  print("SOAK DONE: most open files " + maxFd + ", stalls " + stalls + ", fights " + fights);
  w.quit();
}
const app = new Gtk.Application({ application_id: APP_ID, flags: Gio.ApplicationFlags.FLAGS_NONE });
let main = null;
app.connect("activate", () => {
  if (main) { main.win.present(); return; }
  main = new Win(app);
  if (GLib.getenv("BP_SOAK")) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => { soakTest(main, parseInt(GLib.getenv("BP_SOAK"), 10)).catch(e => { print("SOAK FAILED " + e + "\n" + e.stack); main.quit(); }); return false; });
  if (GLib.getenv("BP_SELFTEST")) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => { selfTest(main).catch(e => { print("SELFTEST FAILED " + e + "\n" + e.stack); main.quit(); }); return false; });
});
app.run([System.programInvocationName].concat(ARGV));
