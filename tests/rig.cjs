"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const web = path.join(__dirname, "..", "web");
const runtime = vm.createContext({
  console: { ...console, warn() {} },
  element() {},
  performance,
});
for (const file of [
  "three.min.js",
  "models.js",
  "music.js",
  "charts.js",
  "guitar-motion.js",
]) {
  vm.runInContext(fs.readFileSync(path.join(web, file), "utf8"), runtime, {
    filename: file,
  });
}

const { THREE, Songs, GuitarMotion } = vm.runInContext(
  "({ THREE, Songs, GuitarMotion })",
  runtime,
);
// Match LiveNeck's public guitar coordinates, in scene units.
const stringSpacing = 0.41;
const neck = {
  x: (fret) => 30 * (1 - 2 ** (-fret / 12)),
  z: (string) => (2.5 - string) * stringSpacing,
};
const strings = ["Low E", "A", "D", "G", "B", "High E"];
const fingers = ["", "Index", "Middle", "Ring", "Pinky"];
const boneNames = ["Thumb", "Index", "Middle", "Ring", "Little"];
const event = (token) => Songs.parse(token)[0];
const fingerContactTolerance = 0.08;
const samples = 100;

const left = new THREE.Group();
const right = new THREE.Group();
const player = new GuitarMotion.Player(left, right);
let chains;
const applyLeft = player.left.apply.bind(player.left);
player.left.apply = (palm, pose) => {
  chains = pose;
  applyLeft(palm, pose);
};

function near(error, tolerance, label) {
  assert.ok(error <= tolerance, `${label}: ${error.toFixed(4)} > ${tolerance}`);
}

function finite(vector, label) {
  assert.ok(
    vector.toArray().every(Number.isFinite),
    `${label}: nonfinite coordinate`,
  );
}

function guideFor(chord, shape) {
  const guide = GuitarMotion.guide(chord);
  assert.deepEqual(
    Array.from(guide, (row) => row.string),
    strings,
  );
  for (const [string, mark] of [...shape].entries()) {
    const row = guide[string];
    const label = `${chord.name} string ${strings[string]}`;
    assert.equal(
      row.action,
      mark === "x" ? "Skip" : mark === "0" ? "Open" : `Fret ${mark}`,
      label,
    );
    assert.equal(Boolean(row.pitch), mark !== "x", label);
    if (mark === "x" || mark === "0") {
      assert.equal(row.finger, 0, label);
      assert.equal(row.detail, mark === "x" ? "×" : "○", label);
    } else {
      assert.ok(
        Number.isInteger(row.finger) && row.finger >= 1 && row.finger <= 4,
        `${label}: missing finger label`,
      );
      assert.equal(row.detail, fingers[row.finger], label);
    }
  }
  return guide;
}

function settle(chord) {
  player.now = null;
  player.prepare(neck, chord);
  assert.ok(player.to, `${chord.name}: missing fretting pose`);
  chains = null;
  player.move(1);
  assert.ok(chains, `${chord.name}: the rig was never posed`);
  return player.to;
}

function checkChains(label) {
  assert.equal(chains.length, 5, label);
  chains.forEach((chain, finger) => {
    assert.equal(chain.length, 4, label);
    chain.forEach((joint, segment) => {
      finite(joint, `${label} ${boneNames[finger]} joint ${segment}`);
      if (finger === 0)
        assert.ok(joint.y < 0, `${label}: thumb joint above the fretboard`);
      if (!segment) return;
      const length = joint.distanceTo(chain[segment - 1]);
      near(
        Math.abs(length - GuitarMotion.lengths[finger][segment - 1]),
        0.025,
        `${label} ${boneNames[finger]} segment length`,
      );
    });
  });
}

function inFret(target, note, label) {
  assert.ok(
    target.x > neck.x(note.f - 1) && target.x < neck.x(note.f),
    `${label}: contact outside fret ${note.f}`,
  );
  near(Math.abs(target.z - neck.z(note.s)), 0.015, `${label} string alignment`);
}

function checkContacts(chord, guide, plan) {
  checkChains(chord.name);
  const active = new Set();
  for (const note of chord.notes) {
    if (!note.f) continue;
    const finger = guide[note.s].finger;
    const label = `${chord.name} ${strings[note.s]} fret ${note.f} ${fingers[finger]}`;
    const target = plan.targets[finger - 1];
    assert.ok(target, `${label}: missing target`);
    finite(target, label);
    if (plan.barre?.finger === finger) {
      assert.equal(plan.barre.fret, note.f, label);
      assert.ok(
        note.s >= plan.barre.low && note.s <= plan.barre.high,
        `${label}: outside barre`,
      );
    } else {
      assert.ok(!active.has(finger), `${label}: repeated finger without barre`);
      inFret(target, note, label);
    }
    active.add(finger);
    near(
      chains[finger][3].distanceTo(target),
      fingerContactTolerance,
      `${label} fingertip reach`,
    );
  }
  assert.equal(
    plan.targets.filter(Boolean).length,
    active.size,
    `${chord.name}: unexpected contact`,
  );
}

test("both hands mount skinned meshes with a complete finger skeleton", () => {
  for (const [group, hand] of [
    [left, player.left],
    [right, player.pick],
  ]) {
    assert.ok(hand.mesh.isSkinnedMesh);
    assert.equal(hand.mesh.parent, group);
    assert.ok(hand.mesh.geometry.getAttribute("position").count > 0);
    // Sixteen hand bones and one forearm that bends the wrist.
    assert.equal(hand.mesh.skeleton.bones.length, 17);
    for (const name of boneNames) {
      assert.equal(
        hand.mesh.skeleton.bones.filter((bone) =>
          bone.name.startsWith(name + "."),
        ).length,
        3,
      );
    }
    group.updateMatrixWorld(true);
    hand.mesh.skeleton.bones.forEach((bone) =>
      assert.ok(bone.matrixWorld.elements.every(Number.isFinite)),
    );
  }
  const { x, y, z } = player.pick.mesh.scale;
  assert.ok(x < 0, "picking scan should be reflected");
  const size = player.left.mesh.scale;
  assert.ok(
    -x === size.x && y === size.y && z === size.z,
    "both hands must be the same size",
  );
});

test("all 58 known chords have labeled contacts and a reachable fretting pose", async (t) => {
  const shapes = Object.entries(Songs.shapes);
  assert.equal(shapes.length, 58);
  for (const [name, shape] of shapes) {
    await t.test(name, () => {
      const chord = event(name);
      const plan = settle(chord);
      checkContacts(chord, guideFor(chord, shape), plan);
    });
  }
});

test("all 144 fretted single positions have a labeled, reachable contact", async (t) => {
  for (let string = 1; string <= 6; string++) {
    await t.test(strings[6 - string], () => {
      const failures = [];
      for (let fret = 1; fret <= 24; fret++) {
        const token = `${string}:${fret}`;
        try {
          const note = event(token);
          const guide = GuitarMotion.guide(note);
          const row = guide[6 - string];
          assert.equal(row.action, `Fret ${fret}`);
          assert.equal(
            row.finger,
            1 + ((fret - 1) % 4),
            "single-position fingering",
          );
          assert.equal(row.detail, fingers[row.finger]);
          checkContacts(note, guide, settle(note));
        } catch (error) {
          failures.push(`${token}: ${error.message}`);
        }
      }
      assert.deepEqual(failures, []);
    });
  }
});

test("open single notes show the string name without generating a fretting contact", () => {
  for (let string = 1; string <= 6; string++) {
    const note = event(`${string}:0`);
    const row = GuitarMotion.guide(note)[6 - string];
    assert.equal(row.string, strings[6 - string]);
    assert.equal(row.action, "Open");
    assert.equal(row.detail, "○");
    assert.equal(row.finger, 0);
    assert.equal(GuitarMotion.plan(neck, note), null);
  }
});

test("F and B use the index across the right strings at the same fret", async (t) => {
  for (const [name, fret, low, high, contacts] of [
    ["F", 1, 0, 5, [0, 4, 5]],
    ["B", 2, 1, 5, [1, 5]],
  ]) {
    await t.test(name, () => {
      const chord = event(name);
      const plan = settle(chord);
      const { barre } = plan;
      assert.ok(barre, `${name}: missing barre`);
      assert.deepEqual({ ...barre }, { finger: 1, fret, low, high });
      const guide = GuitarMotion.guide(chord);
      assert.deepEqual(
        Array.from(guide).flatMap((row, i) => (row.finger === 1 ? [i] : [])),
        contacts,
      );
      inFret(plan.targets[0], { f: fret, s: low }, `${name} index tip`);
      // At each intended string the index chain should pass through the fret's
      // playable span. Allow for the pad between the joint axis and the string.
      for (const string of contacts) {
        const index = chains[1];
        let nearest = Infinity;
        for (let j = 1; j < index.length; j++) {
          const start = index[j - 1],
            end = index[j];
          for (let k = 0; k <= 20; k++) {
            const point = start.clone().lerp(end, k / 20);
            if (
              point.x >= neck.x(fret - 1) &&
              point.x <= neck.x(fret) &&
              point.y >= 0 &&
              point.y < 0.65
            ) {
              nearest = Math.min(nearest, Math.abs(point.z - neck.z(string)));
            }
          }
        }
        near(nearest, 0.22, `${name} index across ${strings[string]}`);
      }
    });
  }
});

function trackChange(start, end, frames = samples) {
  settle(event(start));
  const path = [chains.map((chain) => chain.map((joint) => joint.clone()))];
  player.prepare(neck, event(end));
  assert.ok(player.to, `${end}: missing destination pose`);
  for (let frame = 0; frame <= frames; frame++) {
    player.move(frame / frames);
    checkChains(`${start} → ${end} frame ${frame}`);
    const snapshot = chains.map((chain) => chain.map((joint) => joint.clone()));
    const last = path.at(-1);
    snapshot.forEach((chain, finger) => {
      chain.forEach((joint, segment) => {
        finite(joint, `${start} → ${end} ${frame}`);
        const limit = frame === 0 ? 0.04 : 0.3;
        near(
          joint.distanceTo(last[finger][segment]),
          limit,
          `${start} → ${end} ${boneNames[finger]} joint ${segment} frame ${frame}`,
        );
      });
    });
    for (let i = 1; i < 5; i++) {
      for (let j = i + 1; j < 5; j++) {
        const gap = snapshot[i][3].distanceTo(snapshot[j][3]);
        assert.ok(
          gap >= 0.25,
          `${start} → ${end} fingertip gap ${gap.toFixed(3)} at frame ${frame}`,
        );
      }
    }
    path.push(snapshot);
  }
  checkContacts(event(end), GuitarMotion.guide(event(end)), player.to);
  return path;
}

test("Am → C plants index on B1 and middle on D2 while the ring lifts", () => {
  const path = trackChange("Am", "C");
  for (const finger of [1, 2]) {
    path.forEach((frame) =>
      near(
        frame[finger][3].distanceTo(path[0][finger][3]),
        0.065,
        `Am → C ${fingers[finger]} anchor drift`,
      ),
    );
  }
  assert.ok(
    Math.max(...path.map((frame) => frame[3][3].y)) - path[0][3][3].y >= 0.15,
    "ring finger has no discernible release",
  );
});

test("G → D, D → F and F → D move continuously with separated fingertips", async (t) => {
  for (const [start, end] of [
    ["G", "D"],
    ["D", "F"],
    ["F", "D"],
  ]) {
    await t.test(`${start} → ${end}`, () => trackChange(start, end));
  }
});

test("the five study grips change without sudden joint acceleration", async (t) => {
  const chords = ["G", "D", "Em", "C", "F"];
  const change = new THREE.Vector3();
  for (const start of chords) {
    for (const end of chords) {
      if (start === end) continue;
      await t.test(`${start} → ${end}`, () => {
        const poses = trackChange(start, end, 40);
        // The second difference compares consecutive 1/40-phase joint steps.
        // A per-step bound alone can miss a fast change of direction.
        for (let frame = 3; frame < poses.length; frame++) {
          poses[frame].forEach((chain, digit) => {
            chain.forEach((joint, segment) => {
              const label = `${boneNames[digit]} joint ${segment}, phase sample ${frame - 1}`;
              near(
                joint.distanceTo(poses[frame - 1][digit][segment]),
                0.185,
                label,
              );
              change
                .copy(joint)
                .addScaledVector(poses[frame - 1][digit][segment], -2)
                .add(poses[frame - 2][digit][segment]);
              near(change.length(), 0.125, `${label} step change`);
            });
          });
        }
      });
    }
  }
});

test("G ↔ Em and C ↔ F keep the shared fingertip planted", async (t) => {
  for (const [start, end, finger] of [
    ["G", "Em", 1],
    ["Em", "G", 1],
    ["C", "F", 3],
    ["F", "C", 3],
  ]) {
    await t.test(`${start} → ${end}`, () => {
      const path = trackChange(start, end);
      for (const [frame, pose] of path.entries()) {
        near(
          pose[finger][3].distanceTo(path[0][finger][3]),
          0.065,
          `${start} → ${end} ${fingers[finger]} anchor drift at frame ${frame}`,
        );
      }
    });
  }
});

test("changing direction mid-grip preserves the wrist and every finger joint", () => {
  for (const [start, end, replacement] of [
    ["D", "F", "G"],
    ["F", "D", "C"],
    ["Am", "C", "F"],
  ]) {
    for (const phase of [0.19, 0.46, 0.72]) {
      settle(event(start));
      player.prepare(neck, event(end));
      player.move(phase);
      const before = chains;
      const wrist = player.left.bones[0].matrix.clone();
      player.prepare(neck, event(replacement));
      player.move(0);
      assert.deepEqual(player.left.bones[0].matrix.elements, wrist.elements);
      for (let digit = 0; digit < 5; digit++) {
        for (let joint = 0; joint < 4; joint++) {
          near(
            before[digit][joint].distanceTo(chains[digit][joint]),
            0.0001,
            `${start} → ${end} → ${replacement}: ${boneNames[digit]} joint ${joint}`,
          );
        }
      }
      player.move(1);
      checkContacts(
        event(replacement),
        GuitarMotion.guide(event(replacement)),
        player.to,
      );
    }
  }
});

test("D picking starts on D for downstrokes and on high E for upstrokes", () => {
  const voiced = event("D").notes.map((note) => note.s);
  assert.deepEqual(Array.from(voiced), [2, 3, 4, 5]);
  player.low = voiced[0];
  player.high = voiced.at(-1);
  for (const [direction, start, finish] of [
    ["d", 2, 5],
    ["u", 5, 2],
  ]) {
    const strokeNeck = {
      ...neck,
      dir: direction,
      hitRange: [start, finish],
      stride: 0.42,
    };
    player.strike(strokeNeck, 0);
    near(
      Math.abs(right.position.z - neck.z(start)),
      0.06,
      `D ${direction} starting string`,
    );
    let previous = right.position.z;
    for (let i = 1; i <= 20; i++) {
      player.strike(strokeNeck, i * 0.001);
      finite(right.position, `D ${direction} stroke`);
      const delta = right.position.z - previous;
      assert.ok(
        direction === "d" ? delta <= 0.001 : delta >= -0.001,
        "pick reversed during sounded notes",
      );
      assert.ok(
        right.position.z < neck.z(1) - 0.15,
        "pick traveled onto a skipped bass string",
      );
      previous = right.position.z;
    }
  }
});

test("sounded crossings stay on time and recovery meets the next attack smoothly", () => {
  for (const dir of ["d", "u", "p", "x"]) {
    const first = dir === "u" ? 5 : 2;
    const last = dir === "p" ? first : first === 2 ? 5 : 2;
    for (const stride of [0.085, 0.42, 1.5]) {
      const pulse = {
        ...neck,
        dir,
        hitRange: [first, last],
        strikeSpacing: 0.012,
        returnZ: neck.z(4),
        nextDir: "u",
        stride,
      };
      if (dir === "d" || dir === "u") {
        for (let offset = 0; offset <= 3; offset++) {
          player.strike(pulse, offset * pulse.strikeSpacing);
          near(
            Math.abs(
              right.position.z -
                neck.z(first + (dir === "d" ? offset : -offset)),
            ),
            0.0001,
            "scheduled string crossing",
          );
        }
      }
      // Position, wrist angle and speed all carry over: the hand never stops
      // dead at a string and never jumps onto it.
      const next = { ...pulse, dir: "u", hitRange: [4, 2] };
      const at = (stroke, age) => {
        player.strike(stroke, age);
        return right.position.clone();
      };
      const end = at(pulse, stride - 1e-9);
      const roll = right.rotation.x;
      near(end.distanceTo(at(next, 0)), 0.001, "next attack position");
      near(Math.abs(roll - right.rotation.x), 0.001, "next attack wrist angle");
      const before = end.z - at(pulse, stride - 0.0002).z;
      const after = at(next, 0.0002).z - end.z;
      near(Math.abs(before - after), 0.0004, "next attack speed");
    }
  }
});

test("posed fingertip mesh stays near the intended contacts", async (t) => {
  const { mesh } = player.left;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const vertex = new THREE.Vector3();
  const candidates = Array.from({ length: 4 }, () => []);
  for (let i = 0; i < position.count; i++) {
    for (let slot = 0; slot < skinIndex.itemSize; slot++) {
      const offset = i * skinIndex.itemSize + slot;
      const finger = (skinIndex.array[offset] - 6) / 3;
      if (
        Number.isInteger(finger) &&
        candidates[finger] &&
        skinWeight.array[offset] >= 0.6
      ) {
        candidates[finger].push(i);
      }
    }
  }
  for (const token of ["Am", "C", "G", "D", "6:4", "6:24", "1:24"]) {
    await t.test(token, () => {
      const plan = settle(event(token));
      left.updateMatrixWorld(true);
      mesh.skeleton.update();
      plan.targets.forEach((target, finger) => {
        if (!target) return;
        let distance = Infinity;
        for (const index of candidates[finger]) {
          // getVertexPosition applies both the morphs and skeleton.
          mesh.getVertexPosition(index, vertex);
          mesh.localToWorld(vertex);
          distance = Math.min(distance, vertex.distanceTo(target));
        }
        // Less than two-thirds of a string spacing from the joint contact.
        near(distance, 0.26, `${token} ${fingers[finger + 1]} visible skin`);
      });
    });
  }
});

test("thumb and index support opposite surfaces of the physical pick", () => {
  const { mesh } = player.pick;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.16, 0.04, 0.63, 0.84, 0.53, 1.14);
  shape.bezierCurveTo(0.41, 1.46, -0.41, 1.46, -0.53, 1.14);
  shape.bezierCurveTo(-0.63, 0.84, -0.16, 0.04, 0, 0);
  const outline = shape.getPoints(24);
  const inside = ({ x, y }) => {
    let odd = false;
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length];
      if (
        a.y > y !== b.y > y &&
        x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
      )
        odd = !odd;
    }
    return odd;
  };
  // Compare in pick-local coordinates, at neutral and both squeeze extremes.
  const vertex = new THREE.Vector3();
  for (const load of [-0.147, 0, 0.42]) {
    player.squeeze(load);
    right.updateMatrixWorld(true);
    mesh.skeleton.update();
    let thumbFace = Infinity,
      indexFace = -Infinity;
    for (let i = 0; i < position.count; i++) {
      for (let slot = 0; slot < 4; slot++) {
        const offset = i * 4 + slot,
          bone = skinIndex.array[offset];
        if (bone < 1 || bone > 6 || skinWeight.array[offset] < 0.55) continue;
        mesh.getVertexPosition(i, vertex).multiply(mesh.scale);
        if (!inside(vertex)) continue;
        if (bone <= 3) thumbFace = Math.min(thumbFace, vertex.z);
        else indexFace = Math.max(indexFace, vertex.z);
      }
    }
    // Pick is extruded from z=-.026 to +.026, with a .014 bevel.
    assert.ok(
      thumbFace >= 0.03 && thumbFace <= 0.055,
      `thumb pad misses or penetrates front of pick at load ${load}: ${thumbFace}`,
    );
    assert.ok(
      indexFace >= -0.055 && indexFace <= -0.03,
      `index pad misses or penetrates back of pick at load ${load}: ${indexFace}`,
    );
  }
});

test("recovery clears every unsounded intermediate string", () => {
  for (const [dir, first, last] of [
    ["d", 0, 5],
    ["d", 2, 5],
    ["d", 1, 3],
    ["u", 5, 0],
    ["u", 5, 2],
    ["u", 4, 1],
    ["p", 3, 3],
    ["p", 1, 1],
  ])
    for (let next = 0; next < 6; next++) {
      for (const stride of [0.085, 0.15, 0.42]) {
        const spacing = dir === "u" ? 0.008 : 0.012;
        const contact = Math.abs(first - last) * spacing;
        const duration =
          contact +
          (first === last
            ? Math.min(0.042, stride * 0.45)
            : Math.min(spacing * 0.72, Math.max(0, stride - contact) * 0.35));
        const stroke = {
          ...neck,
          dir,
          strikeSpacing: spacing,
          stride,
          hitRange: [first, last],
          returnZ: neck.z(next),
          nextDir: "d",
        };
        player.strike(stroke, duration);
        let prev = right.position.clone();
        for (let age = duration + 0.002; age < stride; age += 0.002) {
          player.strike(stroke, age);
          const now = right.position.clone();
          for (let s = 0; s < 6; s++) {
            if (s === next || s === last) continue;
            const z = neck.z(s);
            if ((prev.z - z) * (now.z - z) >= 0) continue;
            const h =
              prev.y + ((now.y - prev.y) * (z - prev.z)) / (now.z - prev.z);
            // The pick tip passes above the rendered top of the string.
            assert.ok(
              h >= 0.135 + 0.026 - s * 0.003 + 0.015,
              `${dir} ${first}→${last}, next ${next}, stride ${stride}: pick cuts string ${s} on return`,
            );
          }
          prev = now;
        }
      }
    }
});

test("bare fingers reach every string without a pick, and move without jumps", () => {
  const plectrum = new THREE.Object3D();
  plectrum.name = "Plectrum";
  right.add(plectrum);
  const apply = player.pick.apply;
  let posed;
  player.pick.apply = function (palm, joints, ...rest) {
    posed = joints;
    return apply.call(this, palm, joints, ...rest);
  };
  try {
    const plucking = { ...neck, still: false };
    const pose = (strings, since, until) => {
      plucking.digits = strings.map((s) => ({ s, since, next: s, until }));
      player.pluck(plucking, 0);
      right.updateMatrixWorld(true);
      return posed.map((c) => c.map((p) => p.clone()));
    };
    for (const thumb of [0, 1, 2]) {
      const joints = pose([thumb, 3, 4, 5], 0, Infinity);
      assert.equal(plectrum.visible, false);
      [thumb, 3, 4, 5].forEach((s, i) => {
        const tip = joints[i][3];
        near(Math.abs(tip.z - neck.z(s)), 0.03, `digit ${i} on string ${s}`);
        assert.ok(tip.y > 0.15 && tip.y < 0.4, `digit ${i} height ${tip.y}`);
      });
      // Real fingertips are wider than one string space, so they sit staggered.
      for (let i = 0; i < 3; i++)
        assert.ok(
          joints[i][3].distanceTo(joints[i + 1][3]) > 0.7,
          `digits ${i} and ${i + 1}: ${joints[i][3].distanceTo(joints[i + 1][3])}`,
        );
    }
    let last = null;
    for (let t = 0; t <= 0.5; t += 0.004) {
      const now = pose([1, 3, 4, 5], t, 0.5 - t);
      if (last)
        now.forEach((c, i) =>
          assert.ok(c[3].distanceTo(last[i][3]) < 0.09, `digit ${i} at ${t}`),
        );
      last = now;
    }
    // Changing strings is a movement too, for the thumb most of all.
    last = null;
    for (let t = 0; t <= 0.5; t += 0.004) {
      plucking.digits = [
        { s: 0, since: t, next: 2, until: 0.5 - t },
        ...[3, 4, 5].map((s) => ({ s, since: t, next: s, until: 0.5 - t })),
      ];
      player.pluck(plucking, 0);
      const tip = posed[0][3].clone();
      if (last) assert.ok(tip.distanceTo(last) < 0.09, `thumb jumps at ${t}`);
      last = tip;
    }
    near(Math.abs(last.z - neck.z(2)), 0.04, "thumb arrives on the D string");
    player.hold(0, 0, 0);
    assert.equal(plectrum.visible, true);
  } finally {
    player.pick.apply = apply;
    right.remove(plectrum);
  }
});

test("swapping the pick for bare fingers is one continuous movement", () => {
  const apply = player.pick.apply,
    context = vm.runInContext("globalThis", runtime);
  let clock = 1000,
    tips;
  context.performance = { now: () => clock };
  player.pick.apply = function (palm, joints, ...rest) {
    right.updateMatrixWorld(true);
    tips = joints.map((c) =>
      c.map((p) => p.clone().setX(-p.x).applyMatrix4(right.matrixWorld)),
    );
    return apply.call(this, palm, joints, ...rest);
  };
  const playing = { ...neck, transport: true, still: false, digits: null };
  player.neck = playing;
  const lengths = (c) => [0, 1, 2].map((k) => c[k].distanceTo(c[k + 1]));
  try {
    player.hold(0, 0.1, 0);
    clock += 1000;
    player.hold(0, 0.1, 0);
    const bones = tips.map(lengths);
    for (const bare of [true, false]) {
      let last = null;
      for (let t = 0; t <= 0.6; t += 1 / 120) {
        clock += 1000 / 120;
        if (bare) player.pluck(playing, clock);
        else player.hold(0, 0.1, 0);
        tips.forEach((c, i) => {
          lengths(c).forEach((size, k) =>
            assert.ok(
              size > bones[i][k] * 0.6 && size < bones[i][k] * 1.05,
              `digit ${i} bone ${k} is ${size} of ${bones[i][k]} at ${t}`,
            ),
          );
          if (last)
            assert.ok(
              c[3].distanceTo(last[i][3]) < 0.35,
              `digit ${i} jumps ${c[3].distanceTo(last[i][3])} at ${t}`,
            );
        });
        last = tips;
      }
      assert.equal(player.mix, bare ? 1 : 0);
    }
  } finally {
    player.pick.apply = apply;
    player.neck = undefined;
    context.performance = performance;
  }
});

test("plucking fingers stay apart and bend like fingers", () => {
  const apply = player.pick.apply;
  let posed;
  player.pick.apply = function (palm, joints, ...rest) {
    posed = joints.map((c) => c.map((p) => p.clone()));
    return apply.call(this, palm, joints, ...rest);
  };
  const bend = ([a, b, c]) =>
    (b.clone().sub(a).angleTo(c.clone().sub(b)) * 180) / Math.PI;
  try {
    // Each finger in turn, then neighbours together, through a whole stroke.
    for (const moving of [[1], [2], [3], [1, 2], [2, 3], [0, 1, 2, 3]])
      for (let t = 0; t < 0.6; t += 0.01) {
        const digits = [1, 3, 4, 5].map((s, i) => ({
          s,
          next: s,
          since: moving.includes(i) ? t : Infinity,
          until: moving.includes(i) ? 0.6 - t : Infinity,
        }));
        player.pluck({ ...neck, digits }, t * 1000);
        for (let i = 0; i < 4; i++)
          assert.ok(
            posed[i][3].distanceTo(posed[i + 1][3]) > 0.6,
            `digits ${i} and ${i + 1} touch while ${moving} play`,
          );
        for (const i of [1, 2, 3])
          assert.ok(
            bend(posed[i]) > 25 && bend(posed[i]) < 115,
            `finger ${i} bends ${bend(posed[i])}`,
          );
      }
  } finally {
    player.pick.apply = apply;
  }
});

test("the plucking hand keeps the proportions seen in photos of players", () => {
  const apply = player.pick.apply;
  let posed, hand, elbow;
  player.pick.apply = function (palm, joints, at, ...rest) {
    posed = joints.map((c) => c.map((p) => p.clone()));
    hand = palm.clone();
    elbow = at.clone();
    return apply.call(this, palm, joints, at, ...rest);
  };
  const degrees = (a, b) => (a.angleTo(b) * 180) / Math.PI;
  const part = (c, k) => c[k + 1].clone().sub(c[k]);
  try {
    for (const thumb of [0, 1, 2]) {
      // No digit locks straight or folds up at any point in its stroke.
      for (let t = 0.6; t >= 0; t -= 0.02) {
        const digits = [thumb, 3, 4, 5].map((s) => ({
          s,
          next: s,
          since: t,
          until: 0.6 - t,
        }));
        player.pluck({ ...neck, digits }, 0);
        posed.forEach((c, i) => {
          const bend = degrees(part(c, 0), part(c, 1));
          assert.ok(
            bend > (i ? 25 : 8) && bend < (i ? 112 : 54),
            `digit ${i} bends ${bend} at ${t} with the thumb on ${thumb}`,
          );
        });
      }
      // The thumb leads the index finger along the strings, but stays near it.
      const lead = posed[0][3].x - posed[1][3].x;
      assert.ok(lead > 0.6 && lead < 1.5, `thumb leads by ${lead}`);
      // Fingers sit side by side instead of fanning out.
      for (const i of [1, 2, 3]) {
        const gap = Math.abs(posed[i][3].x - posed[i + 1][3].x);
        assert.ok(gap > 0.5 && gap < 0.8, `fingers ${i} and ${i + 1}: ${gap}`);
      }
      // Hand and forearm run in one line, seen from above.
      const wrist = new THREE.Vector3(-0.02, -0.34, -0.25).applyMatrix4(hand);
      const along = new THREE.Vector3(0, 0, 1).transformDirection(hand).setY(0);
      const kink = degrees(along, wrist.sub(elbow).setY(0));
      assert.ok(kink < 12, `wrist kinks ${kink}`);
    }
  } finally {
    player.pick.apply = apply;
  }
});

test("strings that have not been played stay visible, and cued strings light up", () => {
  const script = fs.readFileSync(path.join(web, "neck.js"), "utf8");
  const HandRig = new Function(
    "THREE",
    "GuitarMotion",
    script + ";return HandRig;",
  )(THREE, GuitarMotion);
  const wires = Array.from({ length: 6 }, () => ({
    swing: { value: new THREE.Vector2() },
    stop: { value: 0 },
    push: { value: 0 },
    fat: { value: 0 },
    material: new THREE.MeshStandardMaterial({ color: 0xcccccc }),
    color: 0xcccccc,
    gauge: 0.02,
    struck: -Infinity,
    power: 0,
  }));
  const rig = { wires, player: {} };
  const playing = {
    strokeTime: performance.now() - 20,
    hitRange: [2, 2],
    hitStrings: [2],
    strikeSpacing: 0,
    x: neck.x,
    last: { notes: [] },
    cue: { now: [2], next: [4] },
  };
  HandRig.prototype.ring.call(rig, playing);
  for (const w of wires)
    assert.ok(Number.isFinite(w.swing.value.x + w.swing.value.y));
  assert.ok(wires[2].swing.value.length() > 0);
  assert.deepEqual(
    wires.map((w) => w.fat.value > 0),
    [false, false, true, false, true, false],
  );
  HandRig.prototype.ring.call(rig, { ...playing, cue: null });
  assert.equal(wires[2].material.color.getHex(), 0xcccccc);
});
