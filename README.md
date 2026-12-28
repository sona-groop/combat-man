# Sona Knockout

A boxing career, from your first amateur bout to a world title. Fight in real time by
sound, train in the gym between fights, buy gear, and hear every fight called by AI
announcers. Made for blind and sighted players alike. For Windows, Linux and Android.

## A tutorial first

Before your first fight, your trainer offers a tutorial: every punch key, then every warning
sound and the right defense for it, counters, getting up from a knockdown, status, clinches and
footwork, and a short practice where six punches come at you. Every step waits for you, and a
wrong key gets a tip. It is on the home screen any time (key 8).

## Fighting by sound

Use headphones: you hear your opponent's punches coming from the left, the right, or
straight on. Every punch he throws gives a warning sound first, then lands a moment later.

- A sharp snap straight ahead is a jab or a right hand: slip it with the Left or Right
  arrow, or block.
- A swoosh from one side is a hook: duck it with the Down arrow.
- A rising whoop is an uppercut: lean back with Shift.
- A low thump is a body shot: hold Space to block.

Make him miss, and your next punch is a counter that hits much harder. Your punches:
J jab, K right hand, U left hook, I right hook, O uppercut, M body shot. Punches thrown
quickly together make a combination. Every punch costs stamina, and a tired boxer hits
softly. C clinches when you are hurt. S tells the round, the clock, and both boxers'
health and stamina.

Knocked down? Press Space again and again before the referee counts to ten. Three
knockdowns in one round is a technical knockout. If both boxers are still standing at the
final bell, three judges score every round, ten points to nine.

## From simple to advanced

- **Rookie:** slow warnings, and your trainer calls out every punch. No footwork.
- **Pro:** distance matters: up close, mid range or out of range. Only the jab and the
  right hand reach from mid range. Up arrow steps in, Page Down steps back. Body shots
  drain stamina.
- **Champion:** fast punches, feints and combinations.

Four opponent styles: brawlers, out-boxers, counter-punchers and swarmers. The career
goes from 3-round amateur bouts to 12-round world title fights.

## Between fights

- **The gym:** three sessions before each fight, each a drill you play in real time:
  the speed bag (speed), the heavy bag (power), the jump rope (stamina), mitt work with your
  trainer (defense), and sparring (footwork).
- **The shop:** gloves, shoes, a mouthguard, hand wraps, a speed rope, a veteran trainer
  and a mountain training camp, paid for with your purses.
- **Your record:** wins, losses, knockouts, belts and every fight in your history.
- **Quick fight:** an exhibition against an easy, tough or world-class opponent.

## Fight with just the arrow keys

Turn it on in Settings. When a punch is coming, Left and Right slip, Down ducks a hook or
blocks a body shot, and Up leans back from an uppercut. Otherwise Up is a jab (Up twice
quickly: a jab and an uppercut), Right a right hand, Left a left hook, and Down a body shot.
Too far away? You step in by yourself. Knocked down? Any arrow helps you up. It works in the
gym drills and the tutorial too.

## The voices and the sounds

- A ring announcer, a blow-by-blow announcer, a color commentator, the referee, and your
  trainer in the corner between rounds. On Linux and Windows they are Piper AI voices,
  which run on your own computer; each is downloaded the first time (60 to 120 MB). You
  choose each voice in Settings. On Android they are your phone's voices. Or choose, in
  Settings, to have your screen reader's voice call the fight (Linda, Orca on Sona, NVDA,
  JAWS, Narrator, TalkBack), or the computer's own voice.
- Every sound is made by the game and kept uncompressed, as 24-bit, 48,000 Hz stereo WAV:
  the bell, the warnings, punches to the head and body, blocks and misses, footsteps on the
  canvas, the crowd, the speed bag, the jump rope, and the music.

## Made to be accessible

Works with Linda and Orca on Linux, NVDA, JAWS and Narrator on Windows, and TalkBack on
Android. Every key also has a button, and the buttons never move during a fight. Large
text, high contrast, round length, and volumes for the sounds and the crowd. Sighted
players see the ring, both boxers, health and stamina bars, and the round clock.

## Install

- **Windows:** `SonaKnockout-Setup.exe`, or unzip `SonaKnockout-Windows.zip` and run `SonaKnockout.exe`.
- **Android:** `SonaKnockout.apk`.
- **Linux:** download `SonaKnockout-Linux-Installer.sh` and run `bash SonaKnockout-Linux-Installer.sh`.
  It works on Arch, Debian, Ubuntu, Fedora and NixOS (Sona). Or unpack
  `SonaKnockout-Linux.tar.gz` and run `sona-knockout` inside it.

## For developers

- `www/boxing.js`: the fights, the career, the drills and the shop. `node tests/test_boxing.js`
  checks them, including hundreds of fights to keep knockouts and decisions realistic.
- `www/sounds.js`: every sound (`node tests/sound_check.js [folder]`). `www/draw.js`: the pictures.
- `www/app.js`: the Windows and Android screens. `linux/main.js`: the Linux game (GTK 3, GJS).

Copyright (C) 2026 Carol and Josh (jhdrummer3). GNU Affero General Public License, version
3 or later. All boxers, pictures, sounds and music are original. Piper voices are from the
Piper project.
