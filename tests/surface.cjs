"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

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
  const source = path.join(__dirname, "..", "web", file);
  vm.runInContext(fs.readFileSync(source, "utf8"), runtime, { filename: file });
}
const { THREE, Songs, GuitarMotion } = vm.runInContext(
  "({ THREE, Songs, GuitarMotion })",
  runtime,
);

const neck = {
  x: (fret) => 30 * (1 - 2 ** (-fret / 12)),
  z: (string) => (2.5 - string) * 0.41,
};
const player = new GuitarMotion.Player(new THREE.Group(), new THREE.Group());
const { mesh } = player.left;
const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
const ids = mesh.geometry.index.array;
const vertices = Array.from(
  { length: position.count },
  () => new THREE.Vector3(),
);
const regionWeights = vertices.map((_, index) => {
  const weights = [0, 0, 0, 0, 0, 0];
  for (let slot = 0; slot < skinIndex.itemSize; slot++) {
    const offset = index * skinIndex.itemSize + slot;
    const bone = skinIndex.array[offset];
    weights[bone ? 1 + Math.floor((bone - 1) / 3) : 0] +=
      skinWeight.array[offset];
  }
  return weights;
});
const regions = regionWeights.map((weights) =>
  weights.indexOf(Math.max(...weights)),
);
const triangles = [];
const edges = new Map();
const bind = vertices.map((_, i) =>
  new THREE.Vector3().fromBufferAttribute(position, i),
);
for (let i = 0; i < ids.length; i += 3) {
  const [a, b, c] = [ids[i], ids[i + 1], ids[i + 2]];
  const [first, second, third] = [regions[a], regions[b], regions[c]];
  const region =
    first === second || first === third ? first : second === third ? second : 0;
  const singleDigit =
    region > 0 &&
    [a, b, c].every((index) => regionWeights[index][region] >= 0.65);
  triangles.push({
    a: vertices[a],
    b: vertices[b],
    c: vertices[c],
    region,
    singleDigit,
  });
  for (const [start, end] of [
    [a, b],
    [b, c],
    [c, a],
  ]) {
    const length = bind[start].distanceTo(bind[end]);
    if (length < 0.03) continue;
    const key = start < end ? `${start}/${end}` : `${end}/${start}`;
    if (!edges.has(key)) edges.set(key, { start, end, length });
  }
}
const triangle = new THREE.Triangle();
const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(1, 0, 0));
const point = new THREE.Vector3();
const closest = new THREE.Vector3();

function updateSurface() {
  mesh.parent.updateMatrixWorld(true);
  mesh.skeleton.update();
  vertices.forEach((vertex, index) =>
    mesh.localToWorld(mesh.getVertexPosition(index, vertex)),
  );
}

function fret(token) {
  const event = Songs.parse(token)[0];
  player.now = null;
  player.prepare(neck, event);
  player.move(1);
  updateSurface();
  return event;
}

function stringGap({ s, f }, digit) {
  const y = 0.135;
  const z = neck.z(s);
  const start = neck.x(f - 1);
  const end = neck.x(f);
  const margin = 0.38;
  ray.origin.set(start, y, z);
  let gap = Infinity;
  for (const { a, b, c, region } of triangles) {
    if (digit !== undefined && digit !== region) continue;
    if (
      Math.min(a.z, b.z, c.z) > z + margin ||
      Math.max(a.z, b.z, c.z) < z - margin ||
      Math.min(a.y, b.y, c.y) > y + margin ||
      Math.max(a.y, b.y, c.y) < y - margin
    )
      continue;
    const xmin = Math.max(start, Math.min(a.x, b.x, c.x) - margin);
    const xmax = Math.min(end, Math.max(a.x, b.x, c.x) + margin);
    if (xmin > xmax) continue;
    if (ray.intersectTriangle(a, b, c, false, closest) && closest.x <= end)
      return 0;
    triangle.set(a, b, c);
    const steps = Math.max(1, Math.ceil((xmax - xmin) / 0.025));
    for (let i = 0; i <= steps; i++) {
      point.set(xmin + ((xmax - xmin) * i) / steps, y, z);
      gap = Math.min(
        gap,
        triangle.closestPointToPoint(point, closest).distanceTo(point),
      );
    }
  }
  return gap;
}

function assertContact(note, finger, label, tolerance = 0.06) {
  const gap = stringGap(note, finger + 1);
  assert.ok(
    gap < tolerance,
    `${label} string ${6 - note.s}, fret ${note.f}, gap ${gap.toFixed(4)}`,
  );
}

function sharedContacts(from, to) {
  const fromGuide = GuitarMotion.guide(from);
  const toGuide = GuitarMotion.guide(to);
  return from.notes.filter(
    ({ s, f }) =>
      f &&
      toGuide[s].finger === fromGuide[s].finger &&
      to.notes.some((note) => note.s === s && note.f === f),
  );
}

function checkTransition(start, end, expected) {
  const from = fret(start);
  const fromBarre = player.to.barre?.finger;
  const to = Songs.parse(end)[0];
  const guide = GuitarMotion.guide(from);
  const anchors = sharedContacts(from, to);
  assert.deepEqual(
    Array.from(anchors, ({ s, f }) => [s, f, guide[s].finger]),
    expected,
    "shared string, fret and finger",
  );
  player.prepare(neck, to);
  const toBarre = player.to.barre?.finger;
  for (let frame = 0; frame <= 20; frame++) {
    player.move(frame / 20);
    updateSurface();
    const label = `${start} → ${end} frame ${frame}`;
    for (const note of anchors) {
      const finger = guide[note.s].finger;
      const changesMode = (finger === fromBarre) !== (finger === toBarre);
      // B1 changes from a fingertip to the side of an index barre. Allow
      // extra clearance inside that handoff and keep the endpoint tolerance.
      const tolerance = changesMode && frame > 0 && frame < 20 ? 0.09 : 0.06;
      assertContact(note, finger, label, tolerance);
    }
    assertNeckClearance(label);
    assertDeformation(label);
  }
}

// Cubic rear profile of LiveNeck. Ignore bevels at the edges and ends.
function rearY(z, halfWidth, controlZ, controlDepth) {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 14; step++) {
    const t = (low + high) / 2;
    const u = 1 - t;
    const at =
      -halfWidth * u ** 3 -
      3 * controlZ * u * u * t +
      3 * controlZ * u * t * t +
      halfWidth * t ** 3;
    if (at < z) low = t;
    else high = t;
  }
  const t = (low + high) / 2;
  return -0.18 - 3 * controlDepth * t * (1 - t);
}

function thumbClearance() {
  let gap = Infinity;
  let highest = -Infinity;
  for (const [i, vertex] of vertices.entries()) {
    let weight = 0;
    let distal = 0;
    for (let slot = 0; slot < skinIndex.itemSize; slot++) {
      const offset = i * skinIndex.itemSize + slot;
      const bone = skinIndex.array[offset];
      if (bone >= 1 && bone <= 3) weight += skinWeight.array[offset];
      if (bone === 3) distal += skinWeight.array[offset];
    }
    if (weight >= 0.55) highest = Math.max(highest, vertex.y);
    if (distal < 0.55 || Math.abs(vertex.z) > 0.55) continue;
    // Preserve the original thumb pad clearance envelope.
    gap = Math.min(gap, rearY(vertex.z, 1.325, 1.32, 0.76) - vertex.y);
  }
  return { gap, highest };
}

function neckPenetration(region) {
  let depth = 0;
  for (const [i, { x, y, z }] of vertices.entries()) {
    if (
      regions[i] !== region ||
      x <= 0.04 ||
      x >= neck.x(20) - 0.04 ||
      Math.abs(z) >= 1.29 ||
      y >= -0.015 ||
      y < -0.71
    )
      continue;
    const top = -0.015 - 0.016 * (z / 1.324) ** 2;
    const rear = rearY(z, 1.315, 1.29, 0.7);
    depth = Math.max(depth, Math.min(y - rear, top - y, 1.315 - Math.abs(z)));
  }
  return depth;
}

function assertNeckClearance(label) {
  for (const [region, name] of [
    [0, "palm"],
    [1, "thumb"],
  ]) {
    const depth = neckPenetration(region);
    assert.ok(
      depth < 0.035,
      `${label} ${name} neck penetration ${depth.toFixed(4)}`,
    );
  }
}

function assertDeformation(label) {
  let extreme = 0;
  for (const { start, end, length } of edges.values()) {
    const stretch = vertices[start].distanceTo(vertices[end]) / length;
    assert.ok(Number.isFinite(stretch), `${label} nonfinite edge length`);
    if (stretch < 0.35 || stretch > 1.8) extreme++;
  }
  // Blended edges at bent joints can compress or stretch, but extreme
  // deformation should affect only a small fraction of the scanned surface.
  const fraction = extreme / edges.size;
  assert.ok(
    fraction < 0.0125,
    `${label} extreme edge deformation ${fraction.toFixed(4)}`,
  );
}

function intersectingDigits(first, second) {
  const digitTriangles = (digit) =>
    triangles
      .filter(({ region, singleDigit }) => region === digit && singleDigit)
      .map(({ a, b, c }) => ({
        points: [a, b, c],
        box: new THREE.Box3().setFromPoints([a, b, c]),
      }));
  const other = digitTriangles(second);
  const edge = new THREE.Ray();
  const hit = new THREE.Vector3();
  const epsilon = 1e-6;
  for (const a of digitTriangles(first)) {
    for (const b of other) {
      if (!a.box.intersectsBox(b.box)) continue;
      if (
        edgeCrossesFace(a.points, b.points) ||
        edgeCrossesFace(b.points, a.points)
      )
        return true;
    }
  }
  return false;

  function edgeCrossesFace(edges, face) {
    for (let i = 0; i < 3; i++) {
      const start = edges[i];
      edge.origin.copy(start);
      edge.direction.subVectors(edges[(i + 1) % 3], start);
      const length = edge.direction.length();
      if (length <= 2 * epsilon) continue;
      edge.direction.multiplyScalar(1 / length);
      if (!edge.intersectTriangle(...face, false, hit)) continue;
      const distance = hit.distanceTo(start);
      if (distance > epsilon && distance < length - epsilon) return true;
    }
    return false;
  }
}

const studyChords = ["G", "D", "Em", "C", "F"];
const tokens = ["Am", ...studyChords, "B", "6:4", "6:24", "1:24"];
for (const token of tokens) {
  test(`${token} — intended skin to string centerline`, () => {
    const event = fret(token);
    const guide = GuitarMotion.guide(event);
    for (const note of event.notes.filter(({ f }) => f)) {
      assertContact(
        note,
        guide[note.s].finger,
        token,
        studyChords.includes(token) ? 0.035 : 0.06,
      );
    }
  });
}

for (const [start, end, anchors] of [
  [
    "Am",
    "C",
    [
      [2, 2, 2],
      [4, 1, 1],
    ],
  ],
  ["G", "Em", [[1, 2, 1]]],
  ["Em", "G", [[1, 2, 1]]],
  [
    "C",
    "F",
    [
      [1, 3, 3],
      [4, 1, 1],
    ],
  ],
  [
    "F",
    "C",
    [
      [1, 3, 3],
      [4, 1, 1],
    ],
  ],
]) {
  test(`${start} → ${end} — planted skin contacts`, () =>
    checkTransition(start, end, anchors));
}

test("thumb pad stays close to the rear of the neck without passing through it", () => {
  for (const token of tokens.slice(0, -2)) {
    fret(token);
    const { gap, highest } = thumbClearance();
    assert.ok(highest < 0, `${token}: thumb skin above the fretboard`);
    assert.ok(
      gap >= -0.045 && gap <= 0.125,
      `${token} distal thumb clearance ${gap.toFixed(4)}`,
    );
  }
});

test("settled G, D, Em, C and F grips preserve neck clearance and mesh shape", () => {
  for (const token of studyChords) {
    fret(token);
    assertNeckClearance(token);
    assertDeformation(token);
  }
});

test("settled G and Em keep adjacent finger surfaces separated", () => {
  for (const [token, first, second, label] of [
    ["G", 3, 4, "middle/ring"],
    ["Em", 2, 3, "index/middle"],
  ]) {
    fret(token);
    assert.ok(
      !intersectingDigits(first, second),
      `${token} ${label} skin intersects`,
    );
  }
});
