# Combat Man: plan for the next versions

Asked by Josh on 2026-12-28. Each step is its own version, released to all three copies
(jhdrummer3, Carol's copy, Sona Groop through a pull request) with the Windows, Linux and
Android files, and tested the same way as before (rules tests, Linux and Windows self-tests
on hidden screens, the Linux download on five Linux families).

Inspiration from mixed martial arts games in general (UFC and Ultimate Fighter style), but
everything is our own: no real fighters, no UFC or Octagon names, no sounds or music taken from
those games. Their sounds belong to their makers. Every recording stays CC0, uncompressed.

## Step 1 (1.4.1): easier challenges, dodging with the arrows only, sounds (done 2026-12-28)

- Challenges a little easier: each goal a bit smaller (for example 12 misses instead of 15,
  20 jabs instead of 25, 6 counters instead of 8, 12 body shots instead of 15, 12 clean hits
  instead of 10), and each opponent a little weaker.
  Done: the computer player wins each challenge more often than before, measured before and after.
- New setting, "Dodge with the arrow keys only". Left and Right slip. Down ducks a hook, or
  blocks a body shot when one is coming. Up leans back from an uppercut. Shift and Space no
  longer dodge or block, so every dodge is on the arrows. Stepping in and out moves to Page Up
  and Page Down. Punches stay on J, K, U, I, O and M. The tutorial and help follow the setting.
  Done: a test fights a whole fight dodging only with arrows, and Shift and Space do nothing.
- Sounds: they are already fully uncompressed (24-bit, 48,000 Hz, about 2,300 kbps; the original
  recordings are no better than that, so more would only make files bigger). The one change: the
  Android app stores the sound files unpacked, so the phone reads them straight away.
  Done: the APK lists the sound files as stored, not packed.
- The Linux installer on the release page takes the newest version from any of the three copies,
  not the first copy it finds. Per Josh's rule, the same fix goes into Sona Ballpark, Talking News,
  Sibling Torment and Sona Daily Wisdom, each released.
  Done: an installer test picks the newest version when one copy is behind.

## Step 2 (1.5.0): the Dojo, with Karate and Jiu-Jitsu tabs (done 2026-12-28, taken out again in 1.7.0)

- A new home screen choice, the Dojo, with three tabs: Karate, Jiu-Jitsu, and Mixed Martial Arts.
- Karate tab: lessons with a sensei, step by step like the boxing tutorial (stance, front kick,
  roundhouse kick, side kick, low, middle and high blocks, the counter after a block), drills
  (kick on the pad on the beat, block the sensei's strikes by sound), and point-fighting bouts.
  Each new kick has its own warning sound when the opponent throws it.
- Jiu-Jitsu tab: lessons (guard, mount, side control, the back; escapes; armbar, rear-naked choke,
  triangle, kimura; tapping out), drills (escape on the beat, hold the choke as the tone rises),
  and rolling matches that end by submission or points.
- New skills on your boxer: Kicks (Karate) and Grappling (Jiu-Jitsu), raised by the lessons and
  drills, and shown in your profile.
  Done: every lesson and drill can be finished with the keys and with the arrows only; a test
  plays each one; the Linux and Windows self-tests open both tabs.

## Step 3 (1.6.0): Mixed Martial Arts, a skill you learn (done 2026-12-28)

- The Mixed Martial Arts tab unlocks when you have passed the first Karate and Jiu-Jitsu lessons.
  Its lessons put it together: kicks, takedowns, the sprawl (Down arrow when he shoots for your
  legs), getting up, ground and pound, submissions, and fighting against the cage.
- MMA fights in a cage: three 5-minute rounds (five for a title), punches, kicks, takedowns and a
  ground game by sound, the referee stopping it for a knockout, a technical knockout or a
  submission (the tap), or the judges' cards.
- An MMA career beside the boxing one: a regional cage show, the national rankings and a world
  MMA title, with its own opponents (strikers, wrestlers, jiu-jitsu experts, all-rounders), and
  MMA challenges.
- Real recorded sounds for kicks, takedowns on the mat and the cage, CC0, uncompressed.
  Done: tests fight whole MMA fights ending each way; the tutorial teaches every new sound and key.

## 1.7.0: many more challenges, and deleting a profile (2026-12-30)

- 67 special fights instead of 12, in eleven groups; achievements with medals and ranks (GOALS in
  the code); a prize for every win (PRIZES); a trainer's challenge in every
  career fight; and title defenses after the world title. New special fights go at the end of
  CHALLENGES in www/boxing.js, because the place in the list decides who the opponent is.
- Delete my profile on the home screen, with a question first.
  Done: a test plays every special fight on every level until a good computer player meets it.

- Mixed Martial Arts is a category of its own, key M, and no longer locked: train (lessons, five
  drills, sparring), fight (with title defenses), a quick cage fight as a minigame, and 24
  cage challenges. The home screen can start with it.

- Josh asked to take the Dojo out again: Karate and Jiu-Jitsu, with their tabs, belts, bouts and
  achievements, are gone. What the cage needs of it, the lesson engine, is www/lessons.js. The Kicks
  and Grappling of a boxer stay, for the cage.
- More fights: 25 in the boxing career (a new continental circuit), 14 in the cage. moreFights in
  www/boxing.js and fix in www/mma.js add the new fights to old saves.
- Throws: both boxers and both cage fighters can pick each other up and throw each other (P). A lesson
  for each, seven special fights and four cage challenges, and a setting to turn it off in boxing.
  Done: tests play both sides, all three key settings, and careers from before the change.

## Keys

New keys are checked against Linda's, Orca's and the Sona desktop's keys before they are used.
Every key also has a button, as now.

## Step 6 (1.9.0): Mixed Martial Arts taken out (2026-12-31)

- Josh asked for it. The category on key M, the cage fights, lessons, drills and challenges, its
  achievements, sounds, help and the "home screen starts with" setting are gone. The boxing, the
  throws and everything else are the same.
- Old saves open. What a boxer did in the cage stays in the save file, but nothing reads it.
- More career fights and titles, which Josh asked for the same day: 46 fights on ten circuits, and 13
  belts. CIRCUITS in www/boxing.js has the city championship, the Knockout Cup, the international
  circuit, the road to undisputed champion (a belt in every fight) and a second weight class.
  moreFights moves a career from 1.8.0 or older to its new place, with the belts of the new circuits
  that it has already passed. Seven new achievements.

## Step 7 (1.10.0): new real sounds (2027-01-02)

- Josh asked for new sounds from anywhere, uncompressed. 47 new recordings from the USC film school's
  library (CC0, archive.org), and a real fight crowd mixed into the crowd. All earlier recordings but the crowd are unchanged.
- The game says a plain name ("grunt"), and version() in www/sounds.js gives the next version of it.
  Crowd answers are events with fan: true; they follow the crowd's switch and volume, never at sparring.
- New versions of a punch must stay near the tone of the old ones, so a jab never sounds like a body shot.
- BigSoundBank asks that programs do not download from it, and OpenGameArt shuts AI programs out: leave both alone.
