// Assembles the public site: the showcase at the root, the player under /play/.
const fs = require("node:fs"),
  path = require("node:path");
const out = "_site";
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync("site", out, { recursive: true });
fs.cpSync("web", path.join(out, "play"), { recursive: true });
for (const name of ["how-to.jpg", "how-to-phone.jpg"])
  fs.copyFileSync(path.join("docs", name), path.join(out, name));
fs.copyFileSync("docs/social.png", path.join(out, "social.png"));
fs.writeFileSync(path.join(out, ".nojekyll"), "");

// The showcase plays the same recordings as the player, but only every third
// semitone of the steel set. The page repitches the notes in between.
const all = new Function(
  fs.readFileSync("web/samples.js", "utf8") + ";return GuitarSamples",
)();
const steel = {};
for (let m = 40; m <= 76; m += 3) {
  if (!all.Steel[m]) throw Error("Missing guitar sample " + m);
  steel[m] = all.Steel[m];
}
fs.writeFileSync(path.join(out, "steel.json"), JSON.stringify(steel));
console.log("Built", out, "- showcase at /, player at /play/");
