#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Combat Man: makes the game's recorded fight sounds (www/sounds/*.wav) from real recordings
# that are CC0 (public domain): by Joseph Sardin at BigSoundBank.com, and, since 1.10.0, from the USC
# film school's sound library at archive.org. It reads each original WAV, checks its fingerprint, cuts out the hit, and writes uncompressed 24-bit, 48,000 Hz stereo WAV.
#   nix-shell -p "python3.withPackages(p: [p.numpy p.scipy p.soundfile])" --run "python3 scripts/make-recordings.py"
# Originals are kept in a cache folder (default ~/.cache/sona-knockout-originals) so a second run is quick.
# The BigSoundBank originals must already be in the cache folder: that site asks that programs do not fetch
# its files, so a person downloads them by hand (the addresses are in www/sounds/SOURCES.md).
import functools, hashlib, os, sys, urllib.parse, urllib.request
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
    # The slams (1.6.0).
    "2452": ("Body fall #1", "4770f7b32fcab7437c5b1ce79b80df592f3ff76885c49c62fb367d74a4f3430c"),
    "2453": ("Body fall #2", "852d68dbf84df1399182dbb938594203a80eea24a681ac4ffe473dc0dca3b3ad"),
    "2455": ("Body fall #4", "a3ae2782efe4668afeaa3597afecc6d60df7ad5baa5c0e2ef46ae6dc1e8f8f67"),
    "2456": ("Body fall #5", "e5935eea0693dcc41bf749fd0f51d3049e9e1e37e9f10d4de65b85baea20172b"),
}

# The USC film school's sound library (1.10.0), CC0 at archive.org: short name: (item, file, sha256 of the original WAV)
LIBRARY = {
    "bigpunch": ("Red_Library_Fights", "R19-27-Big Fight Punches.wav", "bed8684b4198ed3677d75ca51162e893a8d06aeba60243fab7e0b50134d5db1e"),
    "rhythm": ("Red_Library_Fights", "R17-49-Rhythmic Punches.wav", "25931d3735d998e8ea07ebd4fa067c10067e0454a66bdf81da4c70e47f6611da"),
    "padded": ("Red_Library_Fights", "R17-40-Padded Punches.wav", "a8c643c2cb8fce06fee46047bf027cd792833f7d43c018c6b0db12be73a046d3"),
    "soft": ("Red_Library_Fights", "R15-20-Padded Hits.wav", "0e4122cad78baf6ea38a056092457219cf34e965624d927bf5dc991112fb362a"),
    "falls": ("SSE_Library_FIGHT", "BODYFALL/FGHTBf_Two body falls on wood_CS_USC.wav", "d9167ee5d8078e746fc49dea493e43fc97587c8ea221273a3816ed132f56b92a"),
    "gym": ("SSE_Library_SPORTS", "GYM/SPRTGym_Hitting punching bag_CS_USC.wav", "30457dc29d2e0361f0410f5619dd22c0af971ff67c626a0877c9a74bb8150cbf"),
    "bodyhits": ("SSE_Library_FIGHT", "IMPACT/FGHTImpt_Body hits; boxing punches; very noisy_CS_USC.wav", "0ac0339fb7cc098381c8f11f2410bb9248316b1e0f69be13af77f733b3801758"),
    "grunt1": ("SSE_Library_VOICES", "EFFORTS/VOXEfrt_Man Grunts_CS_USC.wav", "7f8163d28b7065c47cb34cc1849ca775d499ac29b9bb508bc624fdc74df34c4b"),
    "grunt2": ("Red_Library_Voices_Men_2", "R19-16-Male Grunts.wav", "594f575d0f68dd3c41c265cb7882c31cadb4043547d7ac0a4c7b2280b83063e5"),
    "pain": ("Red_Library_Fights", "R15-29-Man Grunting in Pain.wav", "3b0b955c24b30551b422ebbc08dbc580e228e996582869952b98a8389b04f5c9"),
    "strain": ("Red_Library_Voices_Men_2", "R26-08-Man Grunts and Strains.wav", "0f1ee75af944c4b96973ea3ac2139ce90664ad9138c433ced76191447827e1e3"),
    "breath": ("Red_Library_Voices_Men_1", "R15-33-Man Out of Breath.wav", "30db51fd46456181891d00e07fa37b8b340657e073b567e27732dfc59d068376"),
    "heart": ("SSE_Library_HUMAN", "HEARTBEAT/HMNHart_Human heartbeat_CS_USC.wav", "02450420e47341c2db297799a32e6ac455d799288274588e6afd1828c5e156f5"),
    "rustle": ("Red_Library_Fights", "R09-56-Rustling Fight.wav", "7c6d913b41b6ab9cd38ce2c1f1879c8ffc8ecec53a17498e96d9f409921d61b9"),
    "fightcrowd": ("GOLD_TAPE_28_29_30_Crowds", "G29-44-Fight Crowd Yelling.wav", "1f037f334a5a78d0b404aba550454c2a7ce94568ee661faf4c55c352e943d12b"),
    "giant": ("GOLD_TAPE_28_29_30_Crowds", "G29-38-Giant Crowd Cheering.wav", "8a78ff05b9ae4aefb96c4b1647be45af6dd1b045276bcb1367a434b2f02b9156"),
    "fightcheer": ("GOLD_TAPE_28_29_30_Crowds", "G28-29-Medium Crowd Cheers at Fight.wav", "46e858573517784bd47bb6d2ed2f98f7c23386d4fb3a43ecb514b02698f59d7c"),
    "audience": ("GOLD_TAPE_28_29_30_Crowds", "G28-33-Audience Cheers and Applauds.wav", "0094ef1a37487ecc1923ca83bbfdd7d38dfa37173401439f006c48483e1daec1"),
    "yell": ("GOLD_TAPE_28_29_30_Crowds", "G28-30-Excited Crowd Yelling.wav", "1433b492f75d1490d488d7f018c132977c0a1df7260e319c333beff32ee01029"),
    "gasps": ("Red_Library_Crowds_Indoor_2", "R27-20-Small Crowd Gasps.wav", "6013ad9e1251de8f5330d5c9e90627b42a19ef048b73680f5b276817a5303e54"),
}

@functools.lru_cache(None)
def original(num):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, num + ".wav")
    if not os.path.exists(path):
        if num not in LIBRARY: sys.exit("Please download number %s (%s) from bigsoundbank.com as WAV, and save it as %s." % (num, ORIGINALS[num][0], path))
        req = urllib.request.Request("https://archive.org/download/%s/%s" % (LIBRARY[num][0], urllib.parse.quote(LIBRARY[num][1])), headers={"User-Agent": "game-sounds/1.0"})
        with urllib.request.urlopen(req, timeout=120) as r, open(path + ".part", "wb") as f: f.write(r.read())
        os.rename(path + ".part", path)
    if hashlib.sha256(open(path, "rb").read()).hexdigest() != (LIBRARY[num][2] if num in LIBRARY else ORIGINALS[num][1]):
        sys.exit("The original %s is not the one this was made from." % num)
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

def three(name, makers, first=1):
    for i, y in enumerate(makers, first): write(name + ("" if i == 1 else "_%d" % i), y)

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
# Slams (1.6.0): a whole body thrown onto the mat.
three("takedown", [level(room(cut(n, t - 0.01, 1.0, 0.3), 0.25), 0.22) for n, t in (("2455", 0.15), ("2456", 0.79), ("2452", 0.83))])
# Scrambles on the mat: a lighter body fall.
write("mat", level(room(cut("2453", 0.47, 0.7, 0.25), 0.15), 0.12))

# ---- New in 1.10.0: the USC film school's sound library ----
def old(y, low=70, top=11000):
    """Old film and tape: take away the rumble and hum underneath, and the hiss on top."""
    return lowpass(sosfilt(butter(4, low, "high", fs=RATE, output="sos"), y, axis=0), top)

def bright(y, db, f=1800):
    """More of the crack on top, so a jab never sounds like a body shot."""
    return y + sosfilt(butter(2, f, "high", fs=RATE, output="sos"), y, axis=0) * (10 ** (db / 20) - 1)

def after(y, seconds):
    return np.concatenate([np.zeros((int(seconds * RATE), 2)), y])

def wide(num, left, right, length, fade_out):
    """A crowd all around you: these recordings are mono, so the left and right ear hear different moments of the same crowd."""
    a, b = old(cut(num, left, length, fade_out)), old(cut(num, right, length, fade_out))
    return np.stack([a[:, 0] + 0.35 * b[:, 0], b[:, 0] + 0.35 * a[:, 0]], axis=1)

def swell(y, rise):
    n = int(rise * RATE); y = y.copy(); y[:n] *= (np.linspace(0, 1, n) ** 1.5)[:, None]; return y

# Three more versions of each punch that lands, so there are six.
three("hit_jab", [level(room(bright(old(cut("bodyhits", t - 0.012, 0.26), 250), 12, 2400), 0.18), 0.08) for t in (4.49, 16.49, 20.10)], 4)
three("hit_head", [level(room(bright(old(cut("padded", t - 0.012, 0.34), 110), 11), 0.18), 0.12) for t in (1.46, 4.95, 12.35)], 4)
three("hit_heavy", [level(room(mix((old(cut("bigpunch", t - 0.02, 0.55, 0.15), 45), 0, 0), (cut("0806", u, 0.3), -6, 0.02)), 0.26), 0.2)
                    for t, u in ((3.13, 1.11), (5.52, 3.21), (7.99, 2.17))], 4)
three("hit_body", [level(room(old(cut("soft", t - 0.025, 0.42), 45, 2500), 0.15), 0.2) for t in (6.95, 9.60, 13.38)], 4)
# More knockdowns: whole bodies falling on a wooden floor.
three("thud", [level(room(old(cut("falls", t, 0.95, 0.3), 45), 0.3), 0.22) for t in (0.90, 4.28)], 2)
# He grunts when a big punch or a body shot lands. It starts a moment after the punch.
three("grunt", [level(room(after(old(cut(n, t, d, 0.08), 90), 0.05), 0.2), 0.10) for n, t, d in
                (("grunt1", 1.51, 0.3), ("grunt1", 14.02, 0.33), ("grunt1", 6.06, 0.22), ("grunt1", 3.53, 0.2), ("grunt2", 7.14, 0.24), ("grunt2", 3.48, 0.22))])
# You, when you are hit that hard: a man in pain, closer, with less of the arena.
three("hurt", [level(room(after(old(cut("pain", t, d, 0.1), 90), 0.05), 0.08), 0.10) for t, d in ((13.50, 0.42), (17.24, 0.48), (5.69, 0.34))])
# Lifting a man off his feet.
three("strain", [level(room(old(cut("strain", t, d, 0.1), 90), 0.08), 0.08) for t, d in ((10.44, 0.5), (18.24, 0.42), (48.08, 0.42))])
# Out of breath.
three("tired", [level(old(cut("breath", t, d, 0.12), 120), 0.06) for t, d in ((2.22, 0.5), (4.88, 0.42), (6.02, 0.5))])
# Your heart, when you are hurt: three real beats.
write("heartbeat", level(old(cut("heart", 0.78, 2.0, 0.15), 35, 1500), 0.16, whole=True))
# The gym: the trainer's mitts, and a real bag.
three("mitt", [level(room(old(cut("bodyhits", t - 0.02, 0.28)), 0.1), 0.13) for t in (6.54, 8.08, 25.33)])
three("bagtap", [level(room(old(cut("gym", t - 0.02, 0.2)), 0.06), 0.10) for t in (3.70, 5.70, 6.66)])
# Tied up, and pulling loose.
write("clinch", level(room(old(cut("rustle", 0.58, 0.95, 0.2)), 0.1), 0.05, whole=True))
write("cloth", level(room(old(cut("rustle", 4.23, 0.5, 0.15)), 0.1), 0.05, whole=True))
# The crowd answers the fight.
three("cheer", [level(swell(wide("fightcheer", a, b, 3.2, 1.8), 0.25), 0.09, whole=True) for a, b in ((11.5, 15.0), (20.3, 24.5))])
three("cheer_big", [level(swell(wide("giant", 5.2, 12.0, 6.0, 3.0), 0.3), 0.14, whole=True),
                    level(swell(mix((wide("giant", 18.0, 25.0, 6.0, 3.0), 0, 0), (wide("audience", 4.0, 20.0, 6.0, 3.0), -3, 0)), 0.3), 0.14, whole=True)])
three("ooh", [level(swell(wide2, 0.06), 0.09, whole=True) for wide2 in
              (np.stack([old(cut("gasps", t, 1.6, 0.9))[:, 0], after(old(cut("gasps", t, 1.6, 0.9)), 0.011)[: int(1.6 * RATE), 0]], axis=1) for t in (28.12, 14.25, 37.42))])
# The crowd all through the fight: the real people from before, now with a real fight crowd yelling among them.
write("crowd", level(loop(mix((level(cut("3515", 20.0, 22.0, 0), 0.063, whole=True), 0, 0),
                              (level(wide("fightcrowd", 4.0, 36.0, 22.0, 0), 0.063, whole=True), -2, 0)), 2.0), 0.063, whole=True))

with open(os.path.join(OUT, "SOURCES.md"), "w") as f:
    f.write("# Where the recorded sounds come from\n\n"
            "Every recording here is shared under CC0 1.0 (public domain). scripts/make-recordings.py checks each original,\n"
            "cuts out the hits, adds a short made-up arena echo to some, and saves uncompressed 24-bit, 48,000 Hz stereo WAV.\n\n")
    f.write("By Joseph Sardin, BigSoundBank.com (https://bigsoundbank.com/licenses.html):\n\n")
    for num, (title, _) in ORIGINALS.items(): f.write("- #%s %s: https://bigsoundbank.com/UPLOAD/bwf-en/%s.wav\n" % (num, title, num))
    f.write("\nFrom the USC film school's sound library (USC Cinema and Sunset Editorial collections), archive.org:\n\n")
    for item, name, _ in LIBRARY.values(): f.write("- %s: https://archive.org/details/%s\n" % (name, item))
    f.write("\nWhich sound comes from which recording is written in scripts/make-recordings.py.\n"
            "The warning sounds, the jump rope, and the music are still made by the game (www/sounds.js).\n")
print("Wrote", OUT)
