[![Strum Lab — an acoustic guitarist against a vermilion sun](docs/social.png)](https://revaan-mishra.github.io/strum-lab/)

<p align="center">
  <strong><a href="https://revaan-mishra.github.io/strum-lab/">Strum the poster</a></strong>
  &nbsp; · &nbsp; <a href="https://revaan-mishra.github.io/strum-lab/play/">Open the player</a>
  &nbsp; · &nbsp; <a href="docs/PRACTICE.md">Player’s guide</a>
  &nbsp; · &nbsp; <a href="docs/SETUP.md">Run locally</a>
  &nbsp; · &nbsp; <a href="CHANGELOG.md">What’s new</a>
</p>

# Learn the songs you love.

Strum Lab is a guitar practice app that runs in your browser. Pick a song, slow down the bar that trips you up, then play it back in context. The moving tab, animated 3D hands and guide guitar follow the arrangement. The hands are a visual guide for fingering and movement. Contact accuracy is still being refined.

**No account or MP3 required.** Your songs and practice history stay in this browser.

![Strum Lab Studio showing the House of the Rising Sun study, matching hands, gold and green finger markers, and the scrolling tab](docs/studio-player.jpg)

*The bundled House of the Rising Sun study in Learn mode.*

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

## Pick your next study

| If you’re working on… | Open | Listen for |
| --- | --- | --- |
| Open chords | **Golden Hour** | A steady pulse through G, D, Em and C |
| Picking | **House of the Rising Sun** | The bass on one and the high E on four |
| Single notes | **Ode to Joy** | Two distinct attacks on the opening E |
| Upstrokes | **Syncopated pickups** | The last upstroke before the chord changes |

## Bring your own song

Search **Home** by title or artist. Open a built-in or saved arrangement immediately. **Search online** finds recording information and links to chart providers. A recording match alone cannot supply the guitar part.

Use **Quick import** to paste a chart or direct score link. Import a Guitar Pro file or MusicXML score for written rhythm. Written parts follow the score. Chord sheets use estimated timing that you can edit. [See the import examples](docs/PRACTICE.md#bring-a-song).

Have a folder of guitar PDFs? One command turns it into a library you can search and filter as you type, in the local player or online. The library stays on your device. [Convert a PDF collection](docs/CORPUS.md).

## Under the hood

React and TypeScript drive the player. Web Audio schedules the attacks, and Three.js draws both hands. A shared fingering plan connects the chord diagram with the animated change; the model has contact and collision limitations. [How we test the hands](docs/RIG_AUDIT.md) covers contact, collisions and the limits of the model.

[Setup](docs/SETUP.md) · [Contributing](CONTRIBUTING.md) · [Project status](TASK_STATE.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Credits](THIRD_PARTY.md)
