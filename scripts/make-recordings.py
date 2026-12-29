#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Combat Man: makes the game's recorded fight sounds (www/sounds/*.wav) from real recordings
# by Joseph Sardin at BigSoundBank.com, which are CC0 (public domain). It downloads each original
# WAV, checks its fingerprint, cuts out the hit, and writes uncompressed 24-bit, 48,000 Hz stereo WAV.
#   nix-shell -p "python3.withPackages(p: [p.numpy p.scipy p.soundfile])" --run "python3 scripts/make-recordings.py"
# Originals are kept in a cache folder (default ~/.cache/sona-knockout-originals) so a second run is quick.
import hashlib, os, sys, urllib.request
import numpy as np, soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt

RATE = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "www", "sounds")
CACHE = os.environ.get("KO_ORIGINALS", os.path.expanduser("~/.cache/sona-knockout-originals"))
# BigSoundBank number: (name on the site, sha256 of the original WAV)
ORIGINALS = {
    "2459": ("Punch #4", "140e2b97f610d3b5035d17b70fbdd39e207da7dc289dda89417d4c13eff2f851"),
    "2460": ("Punch #5", "2c40a361dbaa2f01971448215df2e5ff2925d4b7ccfd8d390e5ed073610e3db3"),
    "2461": ("Punch #6", "3ce4c0be524362ec90d6a5591dba940ed88c3b5e5f392f0783031246f48389dd"),
    "2462": ("Punch #7", "37d4ffe3a9c953b6eb5a8318b5783f3a40a149117be181efb7a2a79c85659c53"),
    "2463": ("Punch #8", "338c14568c0e8e49a34f20c826d2260bce38c67b1bfbe74a4b73c68f07933c90"),
    "2464": ("Punch #9", "519e58c2f719fd80bd67b85b50fcbed88ce710e8248c44dca2515ad3c6eed85d"),
    "2465": ("Punch #10", "049ce0074a7f779b5fbf9aad0389fcf7b7a84ca8551d12206c80a0de8a814d2f"),
    "2466": ("Punch #11", "8b7da28fbb95c4a0097619e9aa752e8748a88dd97a630b0d5a241c2febb67e6d"),
    "2468": ("Punch #13", "a7bcb01147d21adcd9efcea027f2cd25b5c1d4507a7b31295bd45c07b502d136"),
    "0444": ("Punches", "ec54cb73e239aaabbc4e14caf8eeb4378febcc3db705a1caa132e668d8c90b2b"),
    "0806": ("Punches #3", "a53cd267eb37b3b617f4ba14c932325534db310062a585ba159c59008528146a"),
    "0597": ("Slaps", "79c46c6e5ce619e0ce578ac4b481336ef0452b52dd406202ad2b301f5a9baf1b"),
    "2454": ("Body fall #3", "5fb4940962fcfd5f00c516c204f46036ae8046ddb201a2913e1eac557d8c2a08"),
    "1926": ("Boxing bell #1", "8ccfe01d54ffd928dd1bbe5816302f26a73b81fbe02d22282e405282758d33b6"),
    "1927": ("Boxing bell #2", "08e57ae97883ae7f859d5a70c8fbc36ef05acf7772760455e5a7f00d4cf8fc5e"),
    "3515": ("Crowd of 50-60 people #1", "7aeb8f470e13cecb66f377fcc1df61c88d140e8a10ab62c702eae20d49d2e320"),
    "2032": ("Boomerang or stick passage", "1047894eaa180786c634ded0c0560955a554479f5b1ffba26646de6dff5e5817"),
    "0013": ("Cloth", "7427de6e911d52a966c8a1106c160358f8703e71689637b7e86add909a8ff91e"),
    "0165": ("Man footsteps on the wooden floor", "ed4009d9d94b0aa8d87b2ec6209c72edbe8d1ae45b667f2e9a723d3096addad8"),
    "3447": ("Shoe squeak #1", "cb404ed76d3ce76a25bbb1d665fb23ccf4c5a589d61dd3508ec937545bcf3d23"),
    # The Dojo and the cage (1.6.0).
    "2452": ("Body fall #1", "4770f7b32fcab7437c5b1ce79b80df592f3ff76885c49c62fb367d74a4f3430c"),
    "2453": ("Body fall #2", "852d68dbf84df1399182dbb938594203a80eea24a681ac4ffe473dc0dca3b3ad"),
    "2455": ("Body fall #4", "a3ae2782efe4668afeaa3597afecc6d60df7ad5baa5c0e2ef46ae6dc1e8f8f67"),
    "2456": ("Body fall #5", "e5935eea0693dcc41bf749fd0f51d3049e9e1e37e9f10d4de65b85baea20172b"),
    "0303": ("Grinding metal gate #1", "a693fe3443c73bc019a42d0cba61b049b08de9c8cc2bedd28e1bd5d2f6f8de62"),
    "0304": ("Grinding metal gate #2", "1e37e32462a455daa53c2f514d02df2220781c02f98b4b647fbb02fb797d6f94"),
    "0360": ("Medium chain #1", "84687605f578d66db9e4dc031864b3330c9cf97c50cbc1887799fd42749b51d1"),
    "0576": ("Canvas bag on floor", "90ee960a18cc96ca29bc97ad9ca724fd81cb13189e3483e8b587a0a8e82ef8a9"),
}

def original(num):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, num + ".wav")
    if not os.path.exists(path):
        req = urllib.request.Request("https://bigsoundbank.com/UPLOAD/bwf-en/%s.wav" % num, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=120) as r, open(path + ".part", "wb") as f: f.write(r.read())
        os.rename(path + ".part", path)
    if hashlib.sha256(open(path, "rb").read()).hexdigest() != ORIGINALS[num][1]:
        sys.exit("The original %s (%s) is not the one this was made from." % (num, ORIGINALS[num][0]))
    x, sr = sf.read(path, always_2d=True, dtype="float64")
    if sr != RATE: x = resample_poly(x, RATE // np.gcd(RATE, sr), sr // np.gcd(RATE, sr), axis=0)
    if x.shape[1] == 1: x = np.repeat(x, 2, axis=1)
    return x[:, :2]

def cut(num, start, length, fade_out=0.06):
    """A piece of an original: from start (seconds) for length seconds, with short fades so nothing clicks."""
    x = original(num); a = max(0, int(start * RATE)); y = x[a:a + int(length * RATE)].copy()
    fi, fo = int(0.002 * RATE), int(fade_out * RATE)
    y[:fi] *= np.linspace(0, 1, fi)[:, None]
    if fo and len(y) > fo: y[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 2
    return y

def mix(*parts):
    """(sound, gain in dB, delay in seconds) laid on top of each other."""
    n = max(len(p) + int(d * RATE) for p, g, d in parts); y = np.zeros((n, 2))
    for p, g, d in parts: o = int(d * RATE); y[o:o + len(p)] += p * 10 ** (g / 20)
    return y

def lowpass(y, f):
    return sosfilt(butter(2, f, "low", fs=RATE, output="sos"), y, axis=0)

def room(y, amount, length=0.5, seed=1):
    """The arena: a short, soft, darker echo, a little different left and right (a made-up room, nothing recorded)."""
    if amount <= 0: return y
    rng = np.random.default_rng(seed); n = int(length * RATE); t = np.arange(n) / RATE
    ir = rng.standard_normal((n, 2)) * np.exp(-t * 9)[:, None]; ir[: int(0.012 * RATE)] = 0
    ir = lowpass(ir, 3500); ir /= np.sqrt((ir ** 2).sum(axis=0))
    mono = y.mean(axis=1); wet = np.stack([np.convolve(mono, ir[:, c])[: len(y) + n] for c in (0, 1)], axis=1)
    out = np.zeros_like(wet); out[: len(y)] += y
    return out + wet * amount

def level(y, target, whole=False, ceiling=0.97, knee=0.6):
    """As loud as the sound it replaces: the loudness of the first 150 ms of the hit (or of the whole
    sound) is set to target, and a soft limiter keeps the sharpest peaks under the ceiling."""
    m = np.abs(y).max(axis=1); i0 = int(np.argmax(m > 0.1 * m.max())); w = y if whole else y[i0:i0 + int(0.15 * RATE)]
    y = y * (target / max(1e-9, np.sqrt((w ** 2).mean())))
    a = np.abs(y); over = a > knee
    y[over] = np.sign(y[over]) * (knee + (ceiling - knee) * np.tanh((a[over] - knee) / (ceiling - knee)))
    return y

def loop(y, fade):
    """A seamless loop: the end fades into the start."""
    f = int(fade * RATE); k = np.linspace(0, 1, f)[:, None]
    head = y[:f] * k + y[-f:] * (1 - k)
    return np.concatenate([head, y[f:-f]])

def faster(y, speed):
    """Played faster, like a quicker swing: shorter and a little higher, as a real faster movement sounds."""
    return resample_poly(y, 100, int(round(100 * speed)), axis=0)

def write(name, y):
    os.makedirs(OUT, exist_ok=True)
    sf.write(os.path.join(OUT, name + ".wav"), np.clip(y, -1, 1), RATE, subtype="PCM_24")
    print("%-12s %.2f s" % (name, len(y) / RATE))

def three(name, makers):
    for i, y in enumerate(makers): write(name + ("" if i == 0 else "_%d" % (i + 1)), y)

# Where each hit starts in its original, found by measuring (each file is one hit unless a time is given).
def hit(num, at, length=0.5, extra=None, loud=0.1, wet=0.18):
    y = cut(num, at - 0.005, length)
    if extra: y = mix((y, 0, 0), *extra)
    return level(room(y, wet), loud)

# Jabs: the brightest, snappiest punches.
three("hit_jab", [hit("2459", 0.105, loud=0.08), hit("2460", 0.08, loud=0.08), hit("2461", 0.065, loud=0.08)])
# Head shots: fuller punches.
three("hit_head", [hit("2462", 0.04, loud=0.12), hit("2463", 0.055, loud=0.12), hit("2464", 0.04, loud=0.12)])
# Big shots: the punches with the most weight, with the dull thud of another punch under them.
three("hit_heavy", [hit("2466", 0.085, 0.6, [(cut("0806", 1.11, 0.3), -5, 0.0)], 0.2, 0.26),
                    hit("2468", 0.09, 0.6, [(cut("0806", 3.21, 0.3), -5, 0.0)], 0.2, 0.26),
                    hit("2465", 0.105, 0.6, [(cut("0806", 2.17, 0.3), -4, 0.0)], 0.2, 0.26)])
# Body shots: deep, dull punches into the body.
three("hit_body", [hit("0444", 4.24, 0.45, [(cut("0806", 0.08, 0.3), -3, 0.0)], 0.2, 0.15),
                   hit("0444", 0.19, 0.45, [(cut("0806", 4.40, 0.3), -3, 0.0)], 0.2, 0.15),
                   hit("0444", 8.41, 0.45, [(cut("0806", 5.57, 0.3), -3, 0.0)], 0.2, 0.15)])
# Blocks: the slaps with the most body, made a little duller, like a padded glove.
three("block", [level(room(lowpass(cut("0597", t - 0.005, 0.3), 3800), 0.12), 0.09) for t in (2.94, 6.58, 1.145)])
# A boxer hits the canvas.
write("thud", level(room(cut("2454", 0.085, 1.0, 0.25), 0.3), 0.22))
# The bell: two strikes for a round; three strikes when the fight is over.
write("bell", level(cut("1927", 0.0, 4.4, 0.8), 0.18))
write("bell_end", level(cut("1926", 0.0, 4.65, 0.8), 0.18))
# Misses: a real stick whooshing past, played a little faster for each version (a quicker swing),
# with the rustle of a sleeve under it.
whoosh = cut("2032", 1.75, 0.6, 0.12)
three("whiff", [level(room(mix((faster(whoosh, sp), 0, 0), (cut("0013", t, 0.15, 0.05), -12, 0.0)), 0.08), 0.11)
                for sp, t in ((1.2, 0.1), (1.4, 0.47), (1.65, 1.835))])
# Footsteps on the ring: three quick steps on a wooden floor, left and right, with a short shoe squeak.
def step(t, pan):
    y = cut("0165", t - 0.01, 0.28, 0.08); return y * np.array([min(1, 1 - pan), min(1, 1 + pan)])
write("steps", level(room(mix((step(2.945, -0.3), 0, 0.0), (step(3.515, 0.3), -1, 0.2), (step(4.14, -0.3), -2, 0.42),
                              (cut("3447", 0.25, 0.3, 0.1), -10, 0.12)), 0.12), 0.04))
# The crowd: about 20 seconds of real people, made into a seamless loop, as loud as the old one.
write("crowd", level(loop(cut("3515", 20.0, 22.0, 0), 2.0), 0.063, whole=True))

# Kicks (1.6.0): a deep punch into the body with a heavy canvas bag hitting the floor under it, for
# the weight of a shin; darker than a punch, and a little longer.
three("kick", [level(room(lowpass(mix((cut("0444", t - 0.005, 0.45), 0, 0), (cut("0576", b - 0.01, 0.35, 0.12), g, 0.0)), 5000), 0.16), 0.2)
               for t, b, g in ((4.24, 0.9, -2), (0.19, 3.34, -3), (8.41, 6.95, -6))])
# Takedowns: a whole body slammed onto the mat.
three("takedown", [level(room(cut(n, t - 0.01, 1.0, 0.3), 0.25), 0.22) for n, t in (("2455", 0.15), ("2456", 0.79), ("2452", 0.83))])
# Scrambles on the mat: a lighter body fall.
write("mat", level(room(cut("2453", 0.47, 0.7, 0.25), 0.15), 0.12))
# The cage: a metal gate rattling in its frame, with a chain shaking, as a fighter is pressed into it.
write("cage", level(room(mix((cut("0304", 0.22, 0.9, 0.3), 0, 0), (cut("0360", 0.2, 0.8, 0.3), -6, 0.03)), 0.2), 0.1))
write("cage_2", level(room(mix((cut("0303", 0.06, 1.0, 0.3), 0, 0), (cut("0360", 0.78, 0.8, 0.3), -6, 0.05)), 0.2), 0.1))

with open(os.path.join(OUT, "SOURCES.md"), "w") as f:
    f.write("# Where the recorded sounds come from\n\n"
            "Every recording here was made by Joseph Sardin and shared at BigSoundBank.com under CC0 1.0 (public domain):\n"
            "https://bigsoundbank.com/licenses.html. scripts/make-recordings.py downloads the originals, checks each one,\n"
            "cuts out the hits, adds a short made-up arena echo to some, and saves uncompressed 24-bit, 48,000 Hz stereo WAV.\n\n")
    for num, (title, _) in ORIGINALS.items(): f.write("- #%s %s: https://bigsoundbank.com/UPLOAD/bwf-en/%s.wav\n" % (num, title, num))
    f.write("\nWhich sound comes from which recording is written in scripts/make-recordings.py.\n"
            "The warning sounds, gym sounds, the Dojo's warnings, and music are still made by the game (www/sounds.js).\n")
print("Wrote", OUT)
