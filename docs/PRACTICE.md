[Strum Lab](../README.md) / Player’s guide

# From the first bar to a full take

[Open Strum Lab](https://revaan-mishra.github.io/strum-lab/) and find **Golden Hour**. Select **Learn**, then press Play. Space plays or pauses when the player has focus.

## Read the two sets of numbers

**The tab tells you where.** The top line is high E, the thinnest string. A zero means play it open. A 3 on the B line means fret 3 on that string.

**The hand tells you how.** Finger 1 is your index, 2 is middle, 3 is ring and 4 is pinky. An open circle on a chord diagram means an open string. A cross means skip it. A bar connects strings covered by one finger. Some imported shapes have only a diagram.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="melody-still.png">
  <img src="melody.gif" width="100%" alt="Moving tablature from Ode to Joy. Two open high E notes are followed by frets one and three.">
</picture>

*Tab detail from an earlier build of Ode to Joy.* Pick the opening E twice. The number stays the same because your fretting hand has nothing to change.

## Get through a difficult change

1. Select the chord before the difficult one, then **Loop this change**.
2. Look at the neck. Solid gold is what you play now. A green ring is what comes next, with the number of the finger that goes there. A gold dot inside a green ring stays where it is, so leave that finger planted. In the last beat the outer rings close to show when to land. The tab below uses the same two colours.
3. Slow down until you can play the last attack of the old chord and the first attack of the new one without a pause. Try three clean passes.
4. Choose **Back to song**. Start a bar earlier and continue past the change. Switch to **Play Along** for a run without the usual next-chord prompts.

**Try G to Em.** In the suggested grip, keep the index on A at fret 2, lift the ring finger and move the middle finger to D at fret 2.

**Try C to F.** Leave the ring finger on A at fret 3. Roll the index into the first-fret barre while the middle finger moves to G at fret 2 and the pinky lands on D at fret 3.

## Keep the rhythm intact

Down and up arrows show strum direction. A picked string has its own label. An empty subdivision can let a previous note ring, while a rest releases it.

- **Speed** stretches the timing of the same part. Start here.
- **Rhythm only** lets you concentrate on attacks.
- **Simplify** reduces supported parts to one attack per chord change. **Restore original** brings back the arrangement.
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

**Settings → Export backup** saves your charts, bookmarks and practice results. In another browser or at a new address, choose **Settings → Merge backup**. Download recordings separately from **Practice history** on Home and keep your original backing files. Audio is excluded from the chart backup.

[Run locally](SETUP.md) · [Privacy](../PRIVACY.md) · [Back to Strum Lab](../README.md)
