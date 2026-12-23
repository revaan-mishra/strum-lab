[Strum Lab](../README.md) / Player’s guide

# From the first bar to a full take

[Open Strum Lab](https://revaan-mishra.github.io/strum-lab/play/) and find **Golden Hour**. Select **Learn**, then press Play. Space plays or pauses when the player has focus.

Search Home or Songs for a title or artist in the public collection. Choose a guitar part to load its chart. Use the source, level and tuning filters to narrow the results. A chord sketch or fitted timing is an estimate; a timed score follows its written notation.

## Read the two sets of numbers

**The tab tells you where.** The top line is high E, the thinnest string. A zero means play it open. A 3 on the B line means fret 3 on that string.

**The hand tells you how.** Finger 1 is your index, 2 is middle, 3 is ring and 4 is pinky. An open circle on a chord diagram means an open string. A cross means skip it. A bar connects strings covered by one finger. Some imported shapes have only a diagram.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="melody-still.png">
  <img src="melody.gif" width="100%" alt="Moving tablature from Ode to Joy. Two open high E notes are followed by frets one and three.">
</picture>

*Tab detail from an earlier build of Ode to Joy.* Pick the opening E twice. The number stays the same because your fretting hand has nothing to change.

## Learn from the Library

Open **Library** in the main navigation. The **Lessons** tab contains eight guided stages: finding strings, chord changes, steady strums, a first song, offbeats, barre chords, scale and riff picking, and independent performance. Every stage has a playable chart and a concrete goal. Guided drills start with the metronome; the final stage uses Play Along without the next-grip prompts. The **Exercises** tab lets you isolate particular strumming patterns.

Studio shows the goal of each lesson. When you have worked through it, press **Mark practiced** there to open the next one, or check **Practiced** in the Library. The next suggested lesson changes as you check them off. These are self-reported practice checks, not measured guitar proficiency. Use **Find a song** to apply the technique to one of the public arrangements. All lessons work in the browser without personal lesson files, a Mac app or a private account.

## One change, one finger

Open **House of the Rising Sun** from **Songs**. The opening two bars of the 6/8 study go from Am to C. Try counting **ONE** two three **FOUR** five six while you pick.

```text
      Am                  C
      1  2  3  4  5  6    1  2  3  4  5  6
 e |-----------0-------|-----------0-------|
 B |--------1-----1----|--------1-----1----|
 G |-----2-----------2-|-----0-----------0-|
 D |-------------------|-------------------|
 A |--0----------------|--3----------------|
 E |-------------------|-------------------|
```

Keep your index on the B string at fret 1 and your middle finger on the D string at fret 2. After the sixth pick, move your ring finger from G, fret 2 to A, fret 3. The first note of C is right under that finger.

Choose **Loop this change**. When the bass note lands on time, choose **Back to song** and play through D and F.

## Play with your fingers

When a passage needs a thumb and fingers, the picking hand puts the pick away. The thumb plays the three thickest strings; index, middle and ring take G, B and high E. Notes keep ringing while others are played, so hold each fretted finger down until the hand has to move.

If the choice is wrong for a song, open **More → Studio settings** and set **Picking hand for this song** to Fingers or Pick. The player remembers it for that song.

## Pick your next study

| If you’re working on… | Open | Listen for |
| --- | --- | --- |
| Open chords | **Golden Hour** | A steady pulse through G, D, Em and C |
| Picking | **House of the Rising Sun** | The bass on one and the high E on four |
| Single notes | **Ode to Joy** | Two distinct attacks on the opening E |
| Upstrokes | **Syncopated pickups** | The last upstroke before the chord changes |

## Get through a difficult change

1. Select the chord before the difficult one, then **Loop this change**.
2. Look at the neck. Solid gold is what you play now. A green ring is what comes next, with the number of the finger that goes there. A gold dot inside a green ring stays where it is, so leave that finger planted. In the last beat the outer rings close to show when to land. The tab below uses the same two colours.
3. Slow down until you can play the last attack of the old chord and the first attack of the new one without a pause. Try three clean passes.
4. Choose **Back to song**. Start a bar earlier and continue past the change. Switch to **Play Along** for a run without the usual next-chord prompts.

**Try G to Em.** In the suggested grip, keep the index on A at fret 2, lift the ring finger and move the middle finger to D at fret 2.

**Try C to F.** Leave the ring finger on A at fret 3. Roll the index into the first-fret barre while the middle finger moves to G at fret 2 and the pinky lands on D at fret 3.

## Keep the rhythm intact

Down and up arrows show strum direction. A picked string has its own label. An empty subdivision can let a previous note ring, while a rest releases it.

- **Speed** stretches the timing of the same part. Start here. Tap **−** and **+** while you play, or tap the number for a slider and presets.
- **Speed up as I loop**, under the speed number, adds 5% each time the loop comes round, until you reach full speed.
- **Still tab** stops the tab from scrolling. A line moves across it and the page turns at a bar line. It switches on by itself in fast songs.
- **More** holds the switches below, along with Record, Loop & backing, Edit chart and Studio settings.
- **Count me in** clicks one bar before the music starts.
- **Rhythm only** lets you concentrate on attacks.
- **Strumming** can be as written, one strum per chord, or an easy pattern.
- **Loop & backing** adjusts the loop boundaries. An attached backing track runs on a separate clock and may drift.

## Bring a song

Choose **Songs → Add song**. Try this four-bar exercise in 4/4.

```text
[Verse]
G/4 D/4 Em/4 C/4
```

A slash gives the duration in quarter notes. The token `1:3` means fret 3 on high E, `+` joins simultaneous notes and `-/1` is a one-quarter rest. In the rhythm editor, `d` is down, `u` is up, `x` is muted and `-` leaves a slot empty.

For existing music, search by title or artist. Use **Quick import** in the chart search to paste chords, plain tab or a direct score link. The app prepares a playable preview or opens the score importer. The optional local server can retrieve chart results within the app. A direct score link needs a public HTTPS file whose host allows cross-origin requests. If that fails, download the file and import it from your device.

Guitar Pro and MusicXML imports use the first compatible staff. Check repeats, tuning, ornaments and the ending before practising. Keep the original file because editing the chart text resets its attached rhythm and timing map.

Have a folder of song PDFs? The [converter](CORPUS.md) turns it into one private library and a report of anything it could not read. Choose the library once in **Settings** and search for those songs in the player.

## Take your practice with you

**Settings → Export backup** saves your charts, bookmarks, self-reported lesson checks and practice results. In another browser or at a new address, choose **Settings → Merge backup**. Download recordings separately from **Practice history** on Home and keep your original backing files. Audio is excluded from the chart backup.

[Run locally](SETUP.md) · [Privacy](../PRIVACY.md) · [Back to Strum Lab](../README.md)
