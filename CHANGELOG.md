[Strum Lab](README.md) / Release notes

# What’s new

## 23 December 2026 · Fixes

- **Tuner.** A very slack string is no longer mistaken for the one below it, which gave the wrong direction. A string that slips loses its tick, and songs tuned as low as B can be tuned too.
- **Count-in.** Changing the speed during the count starts the count again instead of skipping it.
- **iPhone.** Sound is set to play with the silent switch on, and tapping a text box no longer zooms the page.
- **Hints.** The green outline goes away while the music plays.

## 23 December 2026 · Easier to start, less to scroll

- **New to guitar?** Home asks newcomers and takes them through the tuner to lesson 1.
- **Tuner.** **Tune** in Studio listens through the microphone, finds the string you’re playing and tells you whether to tighten or loosen it. Without a microphone, it plays each note to match by ear. It follows the tuning of the song.
- **Count-in.** Play counts at least one bar first, with a number by the neck and a click. If you start in the middle of a bar, the count leads up to that beat. Turn it off under **More → Count me in**.
- **Lessons that lead on.** Studio shows the goal of the lesson. **Mark practiced** opens the next one, and Home keeps your place.
- **Capo on the neck.** Songs with a capo show it clamped on the guitar, and chord names match the shapes your hand makes.
- **Easier songs first.** The song list opens with songs you can probably play. Searching for “easy”, “beginner” or “advanced” finds that level.
- **Hints when you need them.** One line explains each symbol the first time it appears. It also outlines the part of the screen it is about. The **?** button shows them all again.
- **A calmer Studio.** Everything beyond Play, speed and loop is under **More**. A full strum no longer lights every string; the strings to leave out are crossed off instead.
- **A Library that fits the screen.** Lessons, exercises and practice tools each have a tab, with a short list instead of a long page. Nothing was removed.
- **Plain words.** Labels such as “Timed score” and “Arrangement 9e35409b” are gone, and buttons are larger on phones.

## 23 December 2026 · See the string, read the fast parts

- **The string to pick lights up.** Gold is the string being played, green is the next one. It shows on the 3D strings, on the string names in the picking-hand close-up and beside the tab, and in the 2D chart. In fingerpicked chords the tab marks the one note to play, not the whole chord.
- **Still tab.** In fast songs the tab stands still while a line moves across it, then turns like a page at a bar line. It switches on by itself from 130 BPM; the **Still tab** button works for any song.
- **Speed without stopping.** Tap − or + while the song plays, or tap the number for a slider and presets. **Speed up as I loop** adds 5% each time round until you reach full speed.
- **New menus.** Every dropdown in the app now uses one style that matches the rest, with full keyboard support.
- **Fixed: missing strings.** Strings that had not been played yet were invisible in 3D while a song was playing.

## 23 December 2026 · A calmer fingerstyle hand

- **A relaxed hand.** Reworked against photos of fingerstyle players: a softly bent thumb close to the index finger, fingers side by side, and hand and forearm in one line. The close-up camera sits lower, so you see the length of each finger. Fingers bend from the big knuckle in toward the palm and no longer run into each other.
- **Movement that flows.** Each finger settles on its string, plays, follows through and falls back. Neighbouring fingers are drawn along, and the palm gives a little instead of freezing between notes.
- **Pick to fingers in one movement.** The hand and camera travel between the two styles instead of cutting, and short passages no longer flip back and forth. Chords brushed inside a fingerstyle passage keep the bare hand.
- **Clearer fingertips.** A soft light in the close-up shows which finger plays.

## 23 December 2026 · Fingerstyle that sounds like fingerstyle

- **Notes ring.** In fingerpicked parts each string now sounds until it is played again or the fretting hand has to leave it, so bass and melody overlap as they do on a real guitar.
- **A plucking hand.** Fingerpicked songs drop the pick. The thumb plays the bass strings and three fingers play the treble strings, with a camera angle that shows them all.
- **You can overrule it.** The player works out which passages are fingerpicked. **Studio settings → Picking hand for this song** switches between Auto, Fingers and Pick.
- **Tunings and capos.** Corrected 50 arrangements whose printed tuning or capo had been missed or misread. Notes below low E now use the sampled guitar.

## 23 December 2026 · Learn in the browser

- **Learning Library.** Eight visible, progressive lessons with playing goals and eleven rhythm exercises that open in Studio. Guided lessons use a metronome; the final song opens in Play Along.
- **Personal progress.** Mark the lessons you have practised; the next suggested lesson updates in your browser.
- **Public-first.** Removed local-folder prompts and personal-library setup from the hosted learning and song-browsing screens. Personal collections remain optional in Settings.

## 23 December 2026 · The public song collection

- **Search and play.** The curated public library includes 2,053 arrangements across 921 distinct title-and-artist pairs, grouped by song and instrument part.
- **Quick loading.** A compressed metadata index loads first. Only the selected arrangement’s compressed shard is read for playback.
- **Tuning.** Explicit string offsets now drive pitch and displayed string labels without applying Drop D twice. Bass parts remain visible with an availability notice.

The public catalog is separate from personal saved songs and imported libraries.

## 22 December 2026 · Your library on any device

- **Private online library.** Keep the converted library in your own private GitHub repository and connect the online player once with a read-only key. After that your songs load on every visit. Each reader’s private library remains separate from the public collection.

[Set it up](docs/CORPUS.md#use-it-on-any-device)

## 22 December 2026 · Hands that play

- **A continuous strum.** The picking hand winds up, strums, follows through and swings back above the strings between strokes. Fast single notes alternate down and up. The pick still crosses each string when you hear it.
- **Livelier fretting.** The arm leads a chord change and each finger lifts and lands in its own arc. Held chords breathe, and bends and vibrato push the string sideways.
- **A clearer picking view.** A new camera angle keeps the pick and thumb visible through the whole strum.
- **Better light.** Skin shows its creases, shadows follow the fingers on every frame, and strings vibrate after they are struck. Reduced motion turns the extra movement off.
- **Clearer cues.** Gold marks what to play now and green marks what comes next, on the neck and in the scrolling tab.
- **Search and filter your collection.** Convert a folder of PDFs with one command, then filter by type, level, tuning and source as you type.

[Convert a PDF collection](docs/CORPUS.md)

## 22 December 2026 · Your song collection

- **PDF corpus import.** Convert a folder of private chord sheets and plain tabs into searchable arrangements, with duplicate detection, retained page text and a review report.
- **Quick chart import.** Paste a chart or direct score link from the song search and prepare it for Studio. Estimated timing remains clearly identified.
- **Larger libraries.** Search the full converted collection directly on the local server. View more saved songs on demand and merge backups without silently replacing saved data if storage is full.

[PDF corpus guide](docs/CORPUS.md)

## 22 December 2026 · Chord changes

- **See what stays put.** The next chord shows numbered finger actions and a diagram with move arrows and barre spans. The diagram and animated hand share the same finger assignments.
- **Follow the change.** Fingers travel through more of the available time. The index starts rolling earlier when a fingertip becomes a barre. The picking hand grips the pick more closely and lifts through the return stroke.
- **One place to play.** [Open Strum Lab](https://revaan-mishra.github.io/strum-lab/play/) for the maintained player. If you used an older address, export your data from that browser and [merge it here](docs/PRACTICE.md#take-your-practice-with-you).

[See the measurements and limitations](TASK_STATE.md)

## 21 December 2026 · Songs and Studio

- Find playable arrangements by title or artist, look up recording information online, or import a score from a public HTTPS link.
- Practise picked 6/8 patterns, syncopated upstrokes and single-note studies. Loop a change and return to the full arrangement.
- Follow the fretting hand and a separate picking view. Use 2D when a simpler diagram is easier to read.
