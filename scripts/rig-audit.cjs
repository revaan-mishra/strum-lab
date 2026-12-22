"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

if (process.argv.includes("--help")) {
  console.log(
    "Usage: node scripts/rig-audit.cjs [project-root] [transition-steps]",
  );
  console.log(
    "Writes a JSON audit of settled contacts, mesh intersections and joint motion.",
  );
  process.exit(0);
}

const source = path.resolve(process.argv[2] ?? path.join(__dirname, ".."));
const steps = Number(process.argv[3] ?? 40);
if (process.argv.length > 4 || !Number.isInteger(steps) || steps < 2) {
  throw new Error(
    "Use --help for arguments. Transition steps must be an integer of at least 2.",
  );
}

const context = vm.createContext({
  console: { ...console, warn() {} },
  element() {},
  performance,
});
const modules = [
  "three.min.js",
  "models.js",
  "music.js",
  "charts.js",
  "guitar-motion.js",
];
for (const name of modules) {
  vm.runInContext(
    fs.readFileSync(path.join(source, "web", name), "utf8"),
    context,
    { filename: name },
  );
}
const { THREE, Songs, GuitarMotion, captureEnabled, timingEnabled } =
  vm.runInContext(
    "({THREE,Songs,GuitarMotion,captureEnabled:!!globalThis.guitarCapture,timingEnabled:!!globalThis.lessonMotion})",
    context,
  );
const neck = {
  x: (f) => 30 * (1 - 2 ** (-f / 12)),
  z: (s) => (2.5 - s) * 0.41,
};
const strings = ["Low E", "A", "D", "G", "B", "High E"];
const digits = ["Thumb", "Index", "Middle", "Ring", "Little"];
const tokens = ["G", "D", "Em", "C", "F"];
const events = Object.fromEntries(
  tokens.map((name) => [name, Songs.parse(name)[0]]),
);
const player = new GuitarMotion.Player(new THREE.Group(), new THREE.Group());
let chains;
const apply = player.left.apply.bind(player.left);
player.left.apply = (palm, pose) => {
  chains = pose;
  apply(palm, pose);
};

const { mesh } = player.left;
const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
const ids = mesh.geometry.index.array;
const vertices = Array.from(
  { length: position.count },
  () => new THREE.Vector3(),
);
const vertexWeights = vertices.map((_, i) => {
  const score = [0, 0, 0, 0, 0, 0];
  for (let slot = 0; slot < skinIndex.itemSize; slot++) {
    const at = i * skinIndex.itemSize + slot;
    const bone = skinIndex.array[at];
    score[bone === 0 ? 5 : Math.floor((bone - 1) / 3)] += skinWeight.array[at];
  }
  return score;
});
const vertexRegions = vertexWeights.map((score) =>
  score.indexOf(Math.max(...score)),
);
const triangleRegions = [];
const surfaceTriangles = [];
for (let i = 0; i < ids.length; i += 3) {
  const indices = [ids[i], ids[i + 1], ids[i + 2]];
  const [a, b, c] = indices.map((index) => vertexRegions[index]);
  triangleRegions.push(a === b || a === c ? a : b === c ? b : 5);
  // Exclude the natural web joining the digits, including UV-split seam copies.
  if (
    a === b &&
    b === c &&
    a < 5 &&
    indices.every((index) => vertexWeights[index][a] >= 0.65)
  ) {
    surfaceTriangles.push({
      points: indices.map((index) => vertices[index]),
      digit: a,
      bounds: new Float64Array(6),
    });
  }
}
const baselineSurface = { ids, vertices, vertexRegions, triangleRegions };
const prototype = {
  near: new THREE.Vector3(),
  hit: new THREE.Vector3(),
  ab: new THREE.Vector3(),
  cd: new THREE.Vector3(),
  ac: new THREE.Vector3(),
  stringStart: new THREE.Vector3(),
  stringEnd: new THREE.Vector3(),
  triangle: new THREE.Triangle(),
  ray: new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(1, 0, 0)),
};
const round = (number, precision = 5) =>
  Number.isFinite(number) ? Number(number.toFixed(precision)) : null;
const degrees = (radians) => (radians * 180) / Math.PI;
const extrema = (a, b, c) => [Math.min(a, b, c), Math.max(a, b, c)];

function writeVertices() {
  mesh.parent.updateMatrixWorld(true);
  mesh.skeleton.update();
  vertices.forEach((v, i) => mesh.localToWorld(mesh.getVertexPosition(i, v)));
}

function shape(name) {
  player.now = null;
  player.prepare(neck, events[name]);
  player.move(1);
  return player.to;
}

// Interior of the rendered fretboard and the rear neck profile, ignoring bevels.
// Radiused board top is the quadratic section of LiveNeck's fingerboard.
function neckCollision({ vertices, vertexRegions } = baselineSurface) {
  const depths = [0, 0, 0, 0, 0, 0];
  let verticesInside = 0;
  for (let i = 0; i < vertices.length; i++) {
    const { x, y, z } = vertices[i];
    if (
      x <= 0.04 ||
      x >= neck.x(20) - 0.04 ||
      Math.abs(z) >= 1.29 ||
      y >= -0.015 ||
      y < -0.71
    )
      continue;
    const top = -0.015 - 0.016 * (z / 1.324) ** 2;
    let low = 0,
      high = 1;
    for (let j = 0; j < 12; j++) {
      const t = (low + high) / 2,
        u = 1 - t;
      const at =
        -1.315 * u ** 3 - 3.87 * u * u * t + 3.87 * u * t * t + 1.315 * t ** 3;
      if (at < z) low = t;
      else high = t;
    }
    const t = (low + high) / 2;
    const rear = -0.18 - 2.1 * t * (1 - t);
    if (y <= rear || y >= top) continue;
    verticesInside++;
    const depth = Math.min(y - rear, top - y, 1.315 - Math.abs(z));
    const region = vertexRegions[i];
    depths[region] = Math.max(depths[region], depth);
  }
  return {
    verticesInside,
    verticalOrSideDepthByRegion: Object.fromEntries(
      [...digits, "Palm"].map((d, i) => [d, round(depths[i])]),
    ),
  };
}

// Count transverse intersections between triangles on different digits. Each
// spatial bucket only nominates a pair. The ray test must intersect the finite
// edge on one face and hit the other face. Coplanar overlap and a completely
// enclosed surface are outside this diagnostic.
function fingerIntersections() {
  const cells = new Map();
  const seen = new Int32Array(surfaceTriangles.length);
  const counts = {};
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  const width = 0.4;
  const epsilon = 1e-6;
  for (const [index, { points, digit, bounds }] of surfaceTriangles.entries()) {
    const [a, b, c] = points;
    for (const [axis, key] of ["x", "y", "z"].entries()) {
      bounds[axis * 2] = Math.min(a[key], b[key], c[key]);
      bounds[axis * 2 + 1] = Math.max(a[key], b[key], c[key]);
    }
    for (
      let x = Math.floor(bounds[0] / width);
      x <= Math.floor(bounds[1] / width);
      x++
    ) {
      for (
        let y = Math.floor(bounds[2] / width);
        y <= Math.floor(bounds[3] / width);
        y++
      ) {
        for (
          let z = Math.floor(bounds[4] / width);
          z <= Math.floor(bounds[5] / width);
          z++
        ) {
          const key = (x + 256) * 1024 * 1024 + (y + 256) * 1024 + z + 256;
          const cell = cells.get(key) ?? [];
          for (const otherIndex of cell) {
            const other = surfaceTriangles[otherIndex];
            if (other.digit === digit || seen[otherIndex] === index + 1)
              continue;
            seen[otherIndex] = index + 1;
            if (!overlaps(bounds, other.bounds)) continue;
            if (
              !edgeCrossesFace(points, other.points) &&
              !edgeCrossesFace(other.points, points)
            )
              continue;
            const pair =
              digit < other.digit ? [digit, other.digit] : [other.digit, digit];
            const label = pair.map((i) => digits[i]).join("/");
            counts[label] = (counts[label] ?? 0) + 1;
          }
          if (!cell.length) cells.set(key, cell);
          cell.push(index);
        }
      }
    }
  }
  return counts;

  function overlaps(a, b) {
    return (
      a[0] <= b[1] &&
      a[1] >= b[0] &&
      a[2] <= b[3] &&
      a[3] >= b[2] &&
      a[4] <= b[5] &&
      a[5] >= b[4]
    );
  }

  function edgeCrossesFace(edges, face) {
    for (let i = 0; i < 3; i++) {
      const start = edges[i],
        end = edges[(i + 1) % 3];
      ray.origin.copy(start);
      ray.direction.subVectors(end, start);
      const length = ray.direction.length();
      if (length < 2 * epsilon) continue;
      ray.direction.multiplyScalar(1 / length);
      if (!ray.intersectTriangle(...face, false, hit)) continue;
      const at = hit.distanceTo(start);
      if (at > epsilon && at < length - epsilon) return true;
    }
    return false;
  }
}

// Scan every triangle near each string. The exact ray hit identifies skin crossings.
// Noncrossing distance is the closest endpoint-to-face or segment-to-edge distance.
function stringCheck(
  contacts,
  { ids, vertices, triangleRegions } = baselineSurface,
) {
  const { near, hit, triangle, ray, stringStart, stringEnd } = prototype;
  const centerY = 0.135;
  const radius = 0.65;
  return contacts.map(({ string, fret, digit }) => {
    const z = neck.z(string);
    const x0 = fret > 0 ? neck.x(fret - 1) : 0;
    const x1 = fret > 0 ? neck.x(fret) : neck.x(8);
    stringStart.set(x0, centerY, z);
    stringEnd.set(x1, centerY, z);
    const minDistance = [
      Infinity,
      Infinity,
      Infinity,
      Infinity,
      Infinity,
      Infinity,
    ];
    const hits = new Map();
    ray.origin.set(x0 - 1e-6, centerY, z);
    for (let i = 0; i < ids.length; i += 3) {
      const a = vertices[ids[i]],
        b = vertices[ids[i + 1]],
        c = vertices[ids[i + 2]];
      const [zMin, zMax] = extrema(a.z, b.z, c.z);
      if (zMin > z + radius || zMax < z - radius) continue;
      const [yMin, yMax] = extrema(a.y, b.y, c.y);
      if (yMin > centerY + radius || yMax < centerY - radius) continue;
      const [xMin, xMax] = extrema(a.x, b.x, c.x);
      if (xMin > x1 + radius || xMax < x0 - radius) continue;
      const region = triangleRegions[i / 3];
      if (ray.intersectTriangle(a, b, c, false, hit) && hit.x <= x1) {
        const key = Math.round(hit.x * 10000);
        if (!hits.has(key)) hits.set(key, new Set());
        hits.get(key).add(region);
        minDistance[region] = 0;
        continue;
      }
      triangle.set(a, b, c);
      if (minDistance[region] === 0) continue;
      const distance = Math.min(
        triangle.closestPointToPoint(stringStart, near).distanceTo(stringStart),
        triangle.closestPointToPoint(stringEnd, near).distanceTo(stringEnd),
        segmentGap(stringStart, stringEnd, a, b),
        segmentGap(stringStart, stringEnd, b, c),
        segmentGap(stringStart, stringEnd, c, a),
      );
      if (distance <= radius)
        minDistance[region] = Math.min(minDistance[region], distance);
    }
    const crossing = [...hits.entries()].sort(([a], [b]) => a - b);
    const closest = Math.min(...minDistance);
    return {
      string: strings[string],
      fret,
      intendedDigit: digits[digit] ?? null,
      closestRegion: Number.isFinite(closest)
        ? [...digits, "Palm"][minDistance.indexOf(closest)]
        : null,
      anySkinGap: round(closest),
      intendedSkinGap: round(minDistance[digit]),
      tubeRadius: round(0.026 - 0.003 * string),
      centerlineCrossings: crossing.map(([at, regions]) => ({
        x: at / 10000,
        regions: [...regions].map((region) => [...digits, "Palm"][region]),
      })),
    };
  });
}

function contactList(event) {
  const guide = GuitarMotion.guide(event);
  const fretted = event.notes.filter((n) => n.f);
  return strings.map((_, string) => {
    const note = fretted.find((n) => n.s === string);
    return {
      string,
      fret: note?.f ?? 0,
      digit: note ? guide[string].finger : -1,
    };
  });
}

// Closest distance between two finite line segments with the unconstrained
// interior minimum plus both segment-end boundaries.
function segmentGap(a, b, c, d) {
  const { ab, cd, ac } = prototype;
  ab.subVectors(b, a);
  cd.subVectors(d, c);
  ac.subVectors(a, c);
  const u = ab.dot(ab),
    v = ab.dot(cd),
    w = cd.dot(cd);
  const m = ab.dot(ac),
    n = cd.dot(ac);
  const det = u * w - v * v;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const distance = (s, t) => {
    const x = ac.x + s * ab.x - t * cd.x;
    const y = ac.y + s * ab.y - t * cd.y;
    const z = ac.z + s * ab.z - t * cd.z;
    return x * x + y * y + z * z;
  };
  if (u === 0 && w === 0) return a.distanceTo(c);
  if (u === 0) return Math.sqrt(distance(0, clamp(n / w)));
  if (w === 0) return Math.sqrt(distance(clamp(-m / u), 0));
  const s = (v * n - w * m) / det,
    t = (u * n - v * m) / det;
  const interior =
    s >= 0 && s <= 1 && t >= 0 && t <= 1 ? distance(s, t) : Infinity;
  return Math.sqrt(
    Math.min(
      interior,
      distance(0, clamp(n / w)),
      distance(1, clamp((n + v) / w)),
      distance(clamp(-m / u), 0),
      distance(clamp((v - m) / u), 1),
    ),
  );
}

function kinematics() {
  const axes = chains.map((chain) =>
    chain.slice(1).map((joint, i) => joint.clone().sub(chain[i])),
  );
  const byDigit = axes.map((segments, i) => {
    const [first, second, third] = segments;
    return {
      digit: digits[i],
      middleHingeDegrees: round(degrees(first.angleTo(second)), 3),
      distalHingeDegrees: round(degrees(second.angleTo(third)), 3),
      maxSegmentLengthError: round(
        Math.max(
          ...segments.map((s, j) =>
            Math.abs(s.length() - GuitarMotion.lengths[i][j]),
          ),
        ),
      ),
    };
  });
  let minimumJointAxisGap = Infinity,
    minimumTipGap = Infinity,
    closestPair;
  for (let i = 1; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) {
      minimumTipGap = Math.min(
        minimumTipGap,
        chains[i][3].distanceTo(chains[j][3]),
      );
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          if (a === 0 && b === 0) continue; // Neighbouring metacarpophalangeal roots are naturally close.
          const gap = segmentGap(
            chains[i][a],
            chains[i][a + 1],
            chains[j][b],
            chains[j][b + 1],
          );
          if (gap >= minimumJointAxisGap) continue;
          minimumJointAxisGap = gap;
          closestPair = [digits[i], a, digits[j], b];
        }
      }
    }
  }
  return {
    byDigit,
    minimumJointAxisGap: round(minimumJointAxisGap),
    closestPair,
    minimumTipGap: round(minimumTipGap),
  };
}

const poses = {};
for (const name of tokens) {
  const plan = shape(name);
  writeVertices();
  poses[name] = {
    barre: plan.barre,
    wristMatrixColumnMajor: player.left.bones[0].matrix.toArray(),
    jointsWorld: chains.map((chain) => chain.map((joint) => joint.toArray())),
    contact: stringCheck(contactList(events[name])),
    neckCollision: neckCollision(),
    kinematics: kinematics(),
    fingerIntersections: fingerIntersections(),
  };
}

const transitions = {};
for (const start of tokens) {
  for (const end of tokens) {
    if (start === end) continue;
    const fromPlan = shape(start);
    const original = chains;
    let previous = chains;
    let beforePrevious;
    const toContacts = contactList(events[end]);
    const anchors = contactList(events[start]).filter(
      (from) =>
        from.digit !== -1 &&
        from.fret === toContacts[from.string].fret &&
        from.digit === toContacts[from.string].digit,
    );
    player.prepare(neck, events[end]);
    const toPlan = player.to;
    const frames = [];
    for (let frame = 0; frame <= steps; frame++) {
      const phase = frame / steps;
      player.move(phase);
      writeVertices();
      let adjustment = { value: 0 };
      if (beforePrevious && frame > 1) {
        chains.forEach((chain, i) =>
          chain.forEach((joint, j) => {
            const value = prototype.near
              .copy(joint)
              .addScaledVector(previous[i][j], -2)
              .add(beforePrevious[i][j])
              .length();
            if (value > adjustment.value)
              adjustment = { value, digit: digits[i], joint: j };
          }),
        );
      }
      frames.push({
        phase: round(phase),
        maxJointStep: round(
          Math.max(
            ...chains.flatMap((chain, i) =>
              chain.map((joint, j) => joint.distanceTo(previous[i][j])),
            ),
          ),
        ),
        neckCollision: neckCollision(),
        kinematics: kinematics(),
        jointStepChange: { ...adjustment, value: round(adjustment.value, 7) },
        fingerIntersections: fingerIntersections(),
        anchors: stringCheck(anchors).map((contact, i) => ({
          ...contact,
          tipDrift: [fromPlan, toPlan].some(
            (plan) => plan.barre?.finger === anchors[i].digit,
          )
            ? null
            : round(
                chains[anchors[i].digit][3].distanceTo(
                  original[anchors[i].digit][3],
                ),
              ),
        })),
      });
      beforePrevious = previous;
      previous = chains;
    }
    transitions[start + " → " + end] = frames;
  }
}
const coverage = { chords: {}, singles: {} };
const singles = Array.from(
  { length: 144 },
  (_, i) => `${1 + Math.floor(i / 24)}:${1 + (i % 24)}`,
);
for (const [name, chords] of [
  ["chords", Object.keys(Songs.shapes)],
  ["singles", singles],
]) {
  for (const token of chords) {
    const event = Songs.parse(token)[0];
    player.now = null;
    player.prepare(neck, event);
    player.move(1);
    writeVertices();
    coverage[name][token] = {
      contact: stringCheck(contactList(event).filter(({ fret }) => fret)),
      neckCollision: neckCollision(),
      fingerIntersections: fingerIntersections(),
      kinematics: kinematics(),
    };
  }
}
const proportions = GuitarMotion.lengths.map((sizes, i) => {
  const total = sizes.reduce((x, y) => x + y, 0);
  return {
    digit: digits[i],
    lengths: sizes.map((n) => round(n)),
    total: round(total),
    fractionOfDigit: sizes.map((n) => round(n / total)),
    relativeToMiddle: round(
      total / GuitarMotion.lengths[2].reduce((x, y) => x + y, 0),
    ),
  };
});
console.log(
  JSON.stringify(
    {
      sampling: {
        steps,
        stringsSceneSpacing: 0.41,
        stringLineY: 0.135,
        stringSearchRadius: 0.65,
        triangleCount: ids.length / 3,
        vertices: vertices.length,
        captureEnabled,
        timingEnabled,
      },
      proportions,
      poses,
      transitions,
      coverage,
    },
    null,
    2,
  ),
);
