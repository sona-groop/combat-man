// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Knockout: makes every sound as an uncompressed 24-bit, 48,000 Hz stereo WAV file,
// in the background, so the game never has to wait. Usage: gjs makesounds.js <sound folder> <www folder>
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
const { GLib } = imports.gi;
const [dir, www] = ARGV;
const [, bytes] = GLib.file_get_contents(GLib.build_filenamev([www, "sounds.js"]));
const SK = (0, eval)(new TextDecoder().decode(bytes) + "\n;SK");
GLib.mkdir_with_parents(dir, 0o755);
// The ones heard first come first.
// Recorded sounds (SK.RECORDED) come from www/sounds and are made here only as a backup, last.
const order = ["click", "crowd", "bell", "cue_straight", "cue_hook", "cue_upper", "cue_body"].concat(SK.SOUND_NAMES.filter(n => /^whiff/.test(n)), SK.SOUND_NAMES.filter(n => SK.RECORDED.indexOf(n) < 0), SK.RECORDED).filter((n, i, a) => a.indexOf(n) === i);
for (const n of order) {
  const path = GLib.build_filenamev([dir, n + ".wav"]);
  if (!GLib.file_test(path, GLib.FileTest.EXISTS)) { GLib.file_set_contents(path + ".part", SK.wavBytes(SK.make(n))); GLib.rename(path + ".part", path); }
}
