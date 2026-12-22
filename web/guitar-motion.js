// Guitar coordinates: X nut -> bridge, Y above strings, Z treble -> bass.
// The scan is registered to the instrument bind skeleton in assets/scan.py.
const GuitarMotion = (() => {
  const T = THREE,
    V = (...q) => new T.Vector3(...q),
    M = () => new T.Matrix4(),
    clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
    smooth = (x) => {
      x = clamp(x);
      return x * x * x * (10 + x * (-15 + 6 * x));
    };
  const rest = [
    [
      [-1, -0.6, 1.44],
      [-1.8, -0.97, 2.21],
      [-2.58, -1.58, 3.44],
      [-3.02, -1.99, 4.26],
    ],
    [
      [-1.2, 0.07, 4.23],
      [-1.42, -0.03, 5.31],
      [-1.54, -0.31, 6.26],
      [-1.67, -0.62, 7.22],
    ],
    [
      [-0.12, 0.04, 4.24],
      [0, 0, 5.64],
      [0.04, -0.25, 6.71],
      [0.11, -0.49, 7.76],
    ],
    [
      [0.72, 0.13, 3.98],
      [1.02, 0.11, 5.18],
      [1.21, -0.12, 6.18],
      [1.47, -0.35, 7.2],
    ],
    [
      [1.53, 0.07, 3.62],
      [1.82, -0.11, 4.5],
      [2, -0.3, 5.06],
      [2.26, -0.58, 5.78],
    ],
  ].map((c) => c.map((p) => V(...p)));
  const lengths = rest.map((c) => c.slice(1).map((v, i) => v.distanceTo(c[i])));
  function basis(a, b, across = V(1, 0, 0)) {
    const d = b.clone().sub(a).normalize(),
      y = d.clone().cross(across).normalize(),
      x = y.clone().cross(d);
    return M().makeBasis(x, y, d).setPosition(a);
  }
  const reach = lengths.map((segments) =>
    segments.reduce((sum, size) => sum + size),
  );
  const bind = [
    M(),
    ...rest.flatMap((c) => c.slice(1).map((b, i) => basis(c[i], b))),
  ];
  // Smooth the bone influences along actual surface edges, never across neighbouring fingers.
  const weights =
    Workshop.blenderWeights ||
    (() => {
      const w = Workshop.v.map(([x, y, z, f, t, , , , mix]) => {
        const a = new Float32Array(16);
        a[0] = 1 - mix;
        const k = clamp(t - 0.5, 0, 2),
          lo = Math.floor(k),
          s = smooth((k - lo - 0.19) / 0.62);
        a[1 + f * 3 + lo] += mix * (1 - s);
        if (lo < 2) a[2 + f * 3 + lo] += mix * s;
        return a;
      });
      const adj = w.map(() => new Set());
      for (let i = 0; i < Workshop.f.length; i += 3)
        for (let j = 0; j < 3; j++) {
          const a = Workshop.f[i + j],
            b = Workshop.f[i + ((j + 1) % 3)];
          adj[a].add(b);
          adj[b].add(a);
        }
      for (let n = 0; n < 2; n++) {
        const src = w.map((a) => a.slice());
        adj.forEach((arr, i) => {
          if (!arr.size) return;
          for (let k = 0; k < 16; k++) {
            let s = 0;
            for (const j of arr) s += src[j][k];
            w[i][k] = src[i][k] * 0.46 + (0.54 * s) / arr.size;
          }
        });
      }
      return w.map((a) => {
        const ids = Array.from(a.keys())
            .sort((x, y) => a[y] - a[x])
            .slice(0, 4),
          sum = ids.reduce((s, i) => s + a[i], 0);
        return [ids, ids.map((i) => a[i] / sum)];
      });
    })();
  const inverseBind = bind.map((matrix) => matrix.clone().invert());

  // Use the scan's distal triangles as the contact patch. Each vertex uses the
  // same inverse bind transform and weights as the rendered skin.
  function padSurfaces(geometry) {
    const points = geometry.getAttribute("position");
    const digitOf = weights.map(([bones, influence]) => {
      const bone = bones[0];
      return bone % 3 === 0 && influence[0] >= 0.5 ? bone / 3 - 1 : -1;
    });
    const vertices = new Map();
    const patches = Array.from({ length: 5 }, () => []);
    const padVertex = (index) => {
      if (!vertices.has(index)) {
        const point = V().fromBufferAttribute(points, index);
        const [bones, influence] = weights[index];
        vertices.set(index, {
          point: V(),
          influences: bones
            .map((bone, slot) => ({
              bone,
              weight: influence[slot],
              local: point.clone().applyMatrix4(inverseBind[bone]),
            }))
            .filter(({ weight }) => weight > 0),
        });
      }
      return vertices.get(index);
    };
    for (let i = 0; i < Workshop.f.length; i += 3) {
      const indices = Workshop.f.slice(i, i + 3);
      const [a, b, c] = indices.map((index) => digitOf[index]);
      const digit = a === b || a === c ? a : b === c ? b : -1;
      if (digit > 0) patches[digit].push(indices.map(padVertex));
    }
    return patches.map((triangles) => ({
      triangles,
      vertices: [...new Set(triangles.flat())],
    }));
  }

  function padOffset(patch, digit, chain, palm, across, contact) {
    const matrices = { 0: palm };
    chain.slice(1).forEach((joint, i) => {
      matrices[1 + digit * 3 + i] = basis(chain[i], joint, across);
    });
    const temp = V();
    for (const vertex of patch.vertices) {
      vertex.point.set(0, 0, 0);
      for (const { bone, weight, local } of vertex.influences) {
        const matrix = matrices[bone];
        if (matrix)
          vertex.point.addScaledVector(
            temp.copy(local).applyMatrix4(matrix),
            weight,
          );
      }
    }
    let bottom = Infinity;
    const { z, x0, x1, radius } = contact;
    // Slice the pad through the string plane and find the lower surface inside
    // this fret. The centerline sits at Y=0.135 in LiveNeck.
    for (const triangle of patch.triangles) {
      for (let i = 0; i < 3; i++) {
        const a = triangle[i].point,
          b = triangle[(i + 1) % 3].point;
        if (a.z < z === b.z < z) continue;
        const cross = (z - a.z) / (b.z - a.z);
        const x = a.x + cross * (b.x - a.x);
        if (x >= x0 && x <= x1)
          bottom = Math.min(bottom, a.y + cross * (b.y - a.y));
      }
    }
    if (!Number.isFinite(bottom)) return 0;
    const height = 0.135 + radius * 0.7;
    return clamp(height - bottom, -0.054, 0.054);
  }

  let complexion, relief, rough;
  const capture = globalThis.guitarCapture || {};
  function sample(track, t, column) {
    const f = clamp(t) * (track.length - 1),
      a = Math.floor(f),
      b = Math.min(a + 1, track.length - 1);
    const value = (i) => (column === undefined ? track[i] : track[i][column]);
    const filtered = (i) =>
      i === 0 || i === track.length - 1
        ? value(i)
        : 0.25 * value(i - 1) + 0.5 * value(i) + 0.25 * value(i + 1);
    const l = filtered(a),
      r = filtered(b),
      u = f - a;
    const m = a ? (r - filtered(a - 1)) * 0.5 : 0,
      n = b < track.length - 1 ? (filtered(b + 1) - l) * 0.5 : 0;
    return (
      l + (r - l) * u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * m - u * n)
    );
  }
  function residual(clip, t, i) {
    const f = clamp(t) * 40,
      k = Math.floor(f);
    const point = (j) => V(...clip.offset[j][i]);
    const filtered = (j) =>
      j === 0 || j === 40
        ? V()
        : point(j)
            .multiplyScalar(0.5)
            .addScaledVector(point(j - 1), 0.25)
            .addScaledVector(point(j + 1), 0.25);
    return filtered(k)
      .lerp(filtered(Math.min(k + 1, 40)), f - k)
      .multiplyScalar(0.046);
  }
  function rig(parent, picking = false) {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        Workshop.v.flatMap((p, id) => {
          const point = V(...p.slice(0, 3));
          // Register the scanned finger pads to the distal segments of the fretting rig.
          if (!picking) {
            for (const [i, delta] of [
              [3, 0.313],
              [4, 0.361],
            ]) {
              const [bones, weight] = weights[id],
                slot = bones.indexOf(i * 3 + 3);
              if (slot < 0) continue;
              const axis = rest[i][3].clone().sub(rest[i][2]).normalize();
              const along = point.clone().sub(rest[i][2]).dot(axis);
              point.addScaledVector(
                axis,
                weight[slot] *
                  delta *
                  smooth((along + 0.25) / (lengths[i][2] + 0.025)),
              );
            }
          }
          return point.toArray();
        }),
        3,
      ),
    );
    g.setAttribute(
      "skinIndex",
      new T.Uint16BufferAttribute(
        weights.flatMap((p) => p[0]),
        4,
      ),
    );
    g.setAttribute(
      "skinWeight",
      new T.Float32BufferAttribute(
        weights.flatMap((p) => p[1]),
        4,
      ),
    );
    g.setIndex(Workshop.f);
    g.computeVertexNormals();
    // Split only UV seams, not every triangle.
    const surface = new T.BufferGeometry(),
      ids = [],
      uv = [],
      lookup = new Map();
    const triangles = Workshop.f.map((id, i) => {
      const u = Workshop.uv[i * 2],
        v = Workshop.uv[i * 2 + 1],
        key = id + "/" + u + "/" + v;
      if (!lookup.has(key)) {
        lookup.set(key, ids.length);
        ids.push(id);
        uv.push(u, v);
      }
      return lookup.get(key);
    });
    surface.setIndex(triangles);
    for (const [name, attr] of Object.entries(g.attributes)) {
      const n = attr.itemSize,
        values = new attr.array.constructor(ids.length * n);
      ids.forEach((id, i) =>
        values.set(attr.array.subarray(id * n, id * n + n), i * n),
      );
      surface.setAttribute(name, new T.BufferAttribute(values, n));
    }
    surface.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    if (typeof document !== "undefined" && !complexion) {
      complexion = new T.TextureLoader().load(Workshop.skin, () =>
        window.dispatchEvent(new Event("skinready")),
      );
      complexion.colorSpace = T.SRGBColorSpace;
      complexion.anisotropy = 8;
    }
    // Per-finger corrective relief follows extensor paths on the back of the hand.
    surface.morphTargetsRelative = true;
    surface.morphAttributes.position = rest.slice(1).map(([knuckle]) => {
      const arr = new Float32Array(ids.length * 3);
      ids.forEach((id, k) => {
        const [x, y, z] = Workshop.v[id],
          t = clamp(z / knuckle.z);
        if (y < -0.14 || z < 0 || t >= 1) return;
        const lateral = (x - knuckle.x * (0.44 + 0.56 * t)) / 0.16;
        arr[k * 3 + 1] =
          0.058 *
          Math.exp(-lateral * lateral) *
          Math.sin(Math.PI * t) *
          smooth((y + 0.14) / 0.31);
      });
      return new T.Float32BufferAttribute(arr, 3);
    });
    const mesh = new T.SkinnedMesh(
      surface,
      new T.MeshPhysicalMaterial({
        color: 0xfff8f5,
        map: complexion || null,
        roughness: 0.6,
        normalMap: relief || null,
        normalScale: new T.Vector2(0.22, 0.22),
        roughnessMap: rough || null,
        sheen: 0.22,
        sheenColor: 0xff956c,
        sheenRoughness: 0.72,
        side: T.DoubleSide,
      }),
    );
    // Warm grazing light approximates shallow scattering in thin skin.
    mesh.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        float edgeGlow=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0);
        outgoingLight+=diffuseColor.rgb*vec3(.19,.052,.027)*edgeGlow;
        #include <opaque_fragment>`,
      );
    };
    const bones = bind.map((m, i) => {
      const b = new T.Bone();
      b.name = i
        ? ["Thumb", "Index", "Middle", "Ring", "Little"][
            Math.floor((i - 1) / 3)
          ] +
          "." +
          (((i - 1) % 3) + 1)
        : "Wrist";
      b.matrixAutoUpdate = false;
      b.matrix.copy(m);
      mesh.add(b);
      return b;
    });
    mesh.bind(
      new T.Skeleton(
        bones,
        bind.map((m) => m.clone().invert()),
      ),
      M(),
    );
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    const sleeve = new T.Group();
    mesh.add(sleeve);
    // Continuous elliptical cuff and tapered forearm, centred on the wrist cross sections.
    const rings = [
      [-1.29, 0.86, 0.75],
      [-1.31, 1.13, 1.01],
      [-1.37, 1.23, 1.1],
      [-1.48, 1.26, 1.14],
      [-2.16, 1.29, 1.22],
      [-2.24, 1.28, 1.21],
      [-2.3, 1.32, 1.25],
      [-2.46, 1.4, 1.29],
      [-3.9, 1.49, 1.53],
      [-6, 1.61, 1.61],
      [-12, 1.85, 1.83],
      [-29, 2, 2],
    ];
    const points = [],
      faces = [],
      colors = [];
    rings.forEach(([z, rx, ry], i) => {
      const tint = new T.Color(i < 6 ? 0x394441 : 0x222e2b);
      for (let j = 0; j < 48; j++) {
        const a = (j * Math.PI) / 24,
          k = i * 48 + j,
          l = i * 48 + ((j + 1) % 48);
        points.push(
          -0.04 + 0.04 * (z + 2) + rx * Math.cos(a),
          -0.28 +
            0.24 * z +
            (picking ? Math.max(0, -z - 3.6) * 0.43 : 0) +
            ry * Math.sin(a),
          z,
        );
        colors.push(...tint.toArray());
        if (i) faces.push(k, k - 48, l, l, k - 48, l - 48);
      }
    });
    const cloth = new T.BufferGeometry();
    cloth.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    cloth.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    cloth.setIndex(faces);
    cloth.computeVertexNormals();
    sleeve.add(
      new T.Mesh(
        cloth,
        new T.MeshStandardMaterial({
          vertexColors: true,
          side: T.DoubleSide,
          roughness: 0.94,
        }),
      ),
    );
    return {
      mesh,
      bones,
      pads: picking ? null : padSurfaces(g),
      apply(palm, chains) {
        bones[0].matrix.copy(palm);
        chains.slice(1).forEach((c, i) => {
          const extension = c[0].distanceTo(c[3]) / reach[i + 1];
          mesh.morphTargetInfluences[i] = smooth((extension - 0.4) / 0.59);
        });
        sleeve.matrixAutoUpdate = false;
        sleeve.matrix.copy(palm);
        sleeve.matrixWorldNeedsUpdate = true;
        const across = V(1, 0, 0).transformDirection(palm);
        chains.forEach((c, i) => {
          for (let k = 0; k < 3; k++)
            bones[1 + 3 * i + k].matrix.copy(basis(c[k], c[k + 1], across));
        });
        for (const b of bones) b.matrixWorldNeedsUpdate = true;
      },
    };
  }
  // A coupled PIP / DIP hinge solve. Flexion is bounded and all phalanges retain their rest lengths.
  function solve(
    root,
    end,
    i,
    roll = 0,
    pole = V(roll, 1, -0.16),
    coupling = 1.68,
  ) {
    const [a, b, c] = lengths[i],
      line = end.clone().sub(root),
      dist = line.length(),
      forward = line.normalize();
    const normal = pole
      .clone()
      .addScaledVector(forward, -forward.dot(pole))
      .normalize();
    let lo = 0,
      hi = i === 0 ? 1.82 : 1.97,
      angle = 0,
      theta = 0;
    for (let it = 0; it < 17; it++) {
      angle = (lo + hi) / 2;
      const x = a + b * Math.cos(angle) + c * Math.cos(coupling * angle),
        y = b * Math.sin(angle) + c * Math.sin(coupling * angle);
      theta = Math.atan2(y, x);
      if (Math.hypot(x, y) > dist) lo = angle;
      else hi = angle;
    }
    const chain = [root];
    for (const [n, delta] of [
      [a, 0],
      [b, angle],
      [c, coupling * angle],
    ])
      chain.push(
        chain
          .at(-1)
          .clone()
          .addScaledVector(forward, n * Math.cos(theta - delta))
          .addScaledVector(normal, n * Math.sin(theta - delta)),
      );
    return chain;
  }
  const shapes = Object.fromEntries(
    Object.entries(Music.chords).map(([id, c]) => [id, c.fingers]),
  );
  function fretX(neck, e, n) {
    const gap = neck.x(n.f) - neck.x(n.f - 1);
    const digits = fingersFor(e),
      id = digits?.[n.s],
      same = e.notes.filter((a) => a.f === n.f);
    const shared = id && same.filter((a) => digits[a.s] === id).length > 1;
    // Each finger lands at a consistent depth in the fret when the note is held.
    // The stagger leaves room for adjacent pads pressed in the same fret.
    const shift = shared
      ? 0.33
      : ([0.235, 0.51, 0.37, 0.49, 0.24][id] ?? 0.235);
    return neck.x(n.f) - gap * shift;
  }
  function fingersFor(e) {
    const chord = Music.chords[e.name];
    if (e.notes.length === 1) {
      const n = e.notes[0],
        result = Array(6).fill(0);
      if (n.f) result[n.s] = n.finger || 1 + ((n.f - 1) % 4);
      return result;
    }
    if (chord && e.notes.every((n) => chord.frets[n.s] === n.f))
      return chord.fingers;
    if (!e.notes.length) return null;
    const known = Object.values(Music.chords).find(
      (c) =>
        e.notes.every((n) => c.frets[n.s] === n.f) &&
        c.frets.filter((v) => v !== null).length === e.notes.length,
    );
    return known?.fingers || null;
  }
  function assignedNotes(event) {
    const fingers = event?.notes?.length ? fingersFor(event) : null;
    const notes = Array.from({ length: 4 }, () => []);
    if (!fingers) return notes;
    for (const { s, f } of event.notes) {
      const finger = fingers[s] - 1;
      if (f > 0 && notes[finger]) notes[finger].push({ s, f });
    }
    notes.forEach((group) => group.sort((a, b) => a.s - b.s));
    return notes;
  }
  function retainedNotes(from, to) {
    return from.filter(({ s, f }) =>
      to.some((note) => note.s === s && note.f === f),
    );
  }
  function transitionPlan(current, next) {
    const starts = assignedNotes(current);
    return assignedNotes(next).flatMap((to, i) => {
      const from = starts[i];
      if (!from.length && !to.length) return [];
      const shared = retainedNotes(from, to);
      let kind = "move";
      if (shared.length === from.length && shared.length === to.length)
        kind = "keep";
      else if (!to.length) kind = "release";
      else if (to.length > 1) kind = from.length > 1 ? "roll" : "barre";
      else if (from.length > 1) kind = "unbarre";
      else if (!from.length) kind = "place";
      return [{ finger: i + 1, kind, from, to, shared }];
    });
  }

  function guide(e) {
    const f = fingersFor(e);
    return ["Low E", "A", "D", "G", "B", "High E"].map((string, i) => {
      const n = e.notes.find((n) => n.s === i);
      const finger = n?.f && f ? +f[i] : 0;
      const action = !n ? "Skip" : n.f === 0 ? "Open" : "Fret " + n.f;
      return {
        string,
        pitch: n
          ? Music.noteName(n.m ?? Music.tunedMidi[i] + n.f).replace(
              /-?\d+$/,
              "",
            )
          : "",
        action,
        finger,
        detail: finger
          ? ["", "Index", "Middle", "Ring", "Pinky"][finger]
          : !n
            ? "×"
            : !n.f
              ? "○"
              : "",
      };
    });
  }
  function drawGuide(el, e) {
    if (!el) return;
    el.setAttribute("aria-label", e.name + " · low to high strings");
    el.replaceChildren(
      ...guide(e).map(({ string, action, finger, detail, pitch }) => {
        const cell = document.createElement("div");
        cell.setAttribute(
          "aria-label",
          [string, action, detail, pitch].filter(Boolean).join(", "),
        );
        cell.setAttribute("role", "group");
        cell.className = finger ? "pressed" : action === "Skip" ? "skip" : "";
        for (const [tag, text] of [
          ["b", string],
          ["span", action],
          ["small", detail],
        ]) {
          const part = document.createElement(tag);
          part.textContent = text;
          if (tag === "small" && finger) {
            const badge = document.createElement("i");
            badge.textContent = finger;
            part.prepend(badge);
          }
          if (tag === "small" && !finger)
            part.setAttribute("aria-hidden", "true");
          cell.append(part);
        }
        return cell;
      }),
    );
  }
  const palmSamples = Workshop.v
    .filter((_, index) => {
      const [bones, influence] = weights[index];
      const palm = bones.indexOf(0);
      return palm >= 0 && influence[palm] >= 0.6;
    })
    .map(([x, y, z]) => V(x, y, z));

  function palmClearanceSamples(frame) {
    return palmSamples
      .map((point) => point.clone().applyMatrix4(frame))
      .filter(({ y }) => y > -1.34 && y < -0.62);
  }

  function palmDepth(samples, x, z, neckEnd) {
    let depth = 0;
    for (const sample of samples) {
      const worldX = x + sample.x,
        y = 0.61 + sample.y,
        side = Math.abs(z + sample.z);
      if (worldX <= 0.04 || worldX >= neckEnd || side >= 1.315) continue;
      // The rear edge of LiveNeck is close to parabolic in this section.
      const rear = -0.18 - 0.525 * (1 - (side / 1.315) ** 2);
      const top = -0.015 - 0.016 * (side / 1.324) ** 2;
      depth = Math.max(depth, Math.min(y - rear, top - y, 1.315 - side));
    }
    return depth;
  }

  function plan(neck, e) {
    const f = fingersFor(e),
      targets = [null, null, null, null],
      contacts = [null, null, null, null],
      padContacts = [null, null, null, null],
      heldNotes = assignedNotes(e);
    if (!f) return null;
    let barre = null;
    for (const n of [...e.notes].sort((a, b) => a.s - b.s)) {
      if (!n.f) continue;
      const i = f[n.s] - 1;
      if (i < 0 || i > 3) return null;
      if (targets[i]) {
        const low = e.notes.find((p) => p.f === n.f && f[p.s] === i + 1).s;
        barre = { finger: i + 1, low, high: n.s, fret: n.f };
        continue;
      }
      targets[i] = V(fretX(neck, e, n), 0.267, neck.z(n.s));
      contacts[i] = `${n.s}:${n.f}`;
      padContacts[i] = {
        x0: neck.x(n.f - 1),
        x1: neck.x(n.f),
        z: neck.z(n.s),
        radius: 0.026 - 0.003 * n.s,
      };
    }
    if (!targets.some(Boolean)) return null;
    if (barre) targets[barre.finger - 1].y = 0.211;
    const center =
      targets.reduce((sum, t, i) => sum + (t ? t.x - rest[i + 1][0].x : 0), 0) /
      targets.filter(Boolean).length;
    const preferred =
      { G: -0.13, D: -0.16, Em: -0.065, C: -0.12, Am: -0.09 }[e.name] || 0;
    const neckEnd = neck.x(20) - 0.04;
    let best,
      loss = Infinity;
    // Fit the palm to the player's reach once per grip, outside the per-frame solve.
    for (const tilt of [preferred, -0.28, 0.19, -0.49, 0.38]) {
      const q = M()
        .makeRotationY(tilt)
        .multiply(M().makeRotationX(-0.92))
        .multiply(M().makeTranslation(0, 0, -4.08));
      const bases = rest.slice(1).map((c) => c[0].clone().applyMatrix4(q)),
        clearance = palmClearanceSamples(q);
      for (let j = -17; j <= 17; j++)
        for (let k = 0; k < 24; k++) {
          const x = center + j * 0.092,
            z = -2.5 + k * 0.061;

          // An extended index shifts the palm edge toward the treble side.
          if (barre && z > -1.86) continue;
          let lossAt =
            0.008 * j * j +
            0.009 * (k - 12) ** 2 +
            1.65 * (tilt - preferred) ** 2;
          targets.forEach((v, i) => {
            if (!v) return;
            const base = bases[i],
              dx = x + base.x - v.x,
              dz = z + base.z - v.z;
            const ratio =
              Math.hypot(dx, 0.61 + base.y - v.y, dz) / reach[i + 1];
            const bar = barre?.finger === i + 1;
            lossAt +=
              20000 *
                (Math.max(0, ratio - 0.997) ** 2 +
                  Math.max(0, 0.45 - ratio) ** 2) +
              4 * (ratio - 0.79) ** 2;
            if (bar) lossAt += 30 * dx ** 2 + 2300 * (ratio - 0.995) ** 2;
          });
          if (lossAt < loss)
            lossAt +=
              2100 *
              Math.max(0, palmDepth(clearance, x, z, neckEnd) - 0.003) ** 2;
          if (lossAt < loss) {
            loss = lossAt;
            best = { x, z, tilt };
          }
        }
    }
    // Resting fingers follow their own knuckle and retain a soft bend.
    const relaxedPalm = M()
      .makeRotationY(best.tilt)
      .multiply(M().makeRotationX(-0.92))
      .setPosition(best.x, 0.61, best.z)
      .multiply(M().makeTranslation(0, 0, -4.08));
    const tips = targets.map((t, i) => {
      if (t) return t;
      const knuckle = rest[i + 1][0].clone().applyMatrix4(relaxedPalm);
      return knuckle.add(V(-0.12, 0.49, reach[i + 1] * 0.77));
    });
    return {
      name: e.name,
      ...best,
      barre,
      tips,
      targets,
      contacts,
      heldNotes,
      padContacts,
      clip: capture[e.name === "Em" ? "E" : e.name],
    };
  }
  class Player {
    constructor(parent, right) {
      this.left = rig(parent);
      this.pick = rig(right, true);
      this.right = right;
      // Pick-local frame. The origin is the striking tip, +Y runs toward the shoulder.
      const palm = M()
        .makeRotationY(2.13)
        .setPosition(0.38, 2.94, -0.58)
        .multiply(M().makeTranslation(0, 0, -4.12));
      const grip = [
        V(0.03, 1.03, 0.018),
        V(0.03, 0.86, -0.259),
        V(0.07, 1.05, -0.99),
        V(-0.4, 1.24, -1.55),
        V(-1.04, 1.52, -1.91),
      ];
      this.pick.mesh.scale.set(-0.83, 0.83, 0.83);
      this.squeeze = (load) => {
        const chains = rest.map((c, i) => {
          const target = grip[i].clone();
          if (i > 1) {
            target.y += load * 0.053 * (i - 1);
            target.x += load * 0.064;
          }
          return solve(
            c[0].clone().applyMatrix4(palm),
            target,
            i,
            0,
            i === 0
              ? V(0.32 + load * 0.065, 0.05, 1)
              : V(1, 0.06 + load * 0.08, -0.19),
          );
        });
        this.pick.apply(palm, chains);
      };
      this.squeeze(0);
    }
    prepare(neck, e) {
      const p = plan(neck, e);
      if (!this.now && !p && !e.notes.some((n) => n.f)) {
        this.now = plan(neck, {
          name: "Ready",
          notes: [{ s: e.notes[0]?.s ?? 5, f: 1 }],
        });
      }
      // Open strings and rests release pressure without hiding the player's wrist.
      if (!p && this.now && !e.notes.some((n) => n.f)) {
        this.from = this.now;
        this.to = {
          ...this.now,
          name: e.name,
          barre: null,
          articulation: null,
          targets: [null, null, null, null],
          contacts: [null, null, null, null],
          heldNotes: [[], [], [], []],
          padContacts: [null, null, null, null],
          tips: this.now.tips.map((tip, i) => {
            const u = tip.clone();
            u.y = Math.max(u.y, 0.68 + 0.05 * i);
            return u;
          }),
        };
        this.done = false;
        return;
      }
      this.to = p;
      this.from = this.now || p;
      this.done = false;
      if (!p) this.now = null;
    }
    move(t) {
      if (!this.to || this.done) return;
      t = clamp(t);
      t = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
      const a = this.from,
        b = this.to,
        clip = a.tips.some((p, i) => p.distanceTo(b.tips[i]) > 0.001)
          ? b.clip
          : null,
        recording = globalThis.lessonMotion?.[a.name + "-" + b.name],
        timing = recording ? sample(recording.phase, t) : clamp(t),
        blend = recording
          ? timing
          : clip?.phase
            ? sample(clip.phase, t, 4) * 0.74 + smooth(t) * 0.26
            : smooth(t),
        drift = clip ? residual(clip, t, 4).clampLength(0, 0.19) : V(),
        lerp = (k) => a[k] + (b[k] - a[k]) * blend,
        x = lerp("x") + drift.x * 0.56,
        z = lerp("z") + drift.z * 0.56,
        tilt = lerp("tilt") + drift.y * 0.22;
      const retained = b.heldNotes.map((notes, i) =>
        retainedNotes(a.heldNotes[i], notes),
      );
      const tips = b.tips.map((end, i) => {
        const start = a.tips[i],
          dist = start.distanceTo(end);
        if (dist < 0.001) return end.clone();
        if (retained[i].length) {
          // Turn the index onto its flank before extending past a retained string.
          const toBarre = b.barre?.finger === i + 1,
            fromBarre = a.barre?.finger === i + 1;
          const reachPhase =
            toBarre === fromBarre
              ? blend
              : toBarre
                ? blend ** 1.55
                : 1 - (1 - blend) ** 1.55;
          const target = start.clone().lerp(end, reachPhase);
          if (toBarre !== fromBarre) {
            // Clear the fretboard as the contact travels up the side of the index.
            target.y += 0.032 * Math.sin(Math.PI * blend);
          }
          return target;
        }
        const delay = 0.09 * (1 - Math.min(1, dist / 2)) + 0.014 * i;
        const phase = clamp((t - delay) / (0.985 - delay)),
          fly = recording
            ? sample(recording.phase, phase)
            : clip
              ? 0.8 * sample(clip.phase, phase, i) + 0.2 * smooth(phase)
              : phase * phase * (3 - 2 * phase),
          p = start.clone().lerp(end, fly);
        const clearance = Math.min(0.53, 0.11 + 0.19 * dist);
        const lift = smooth(phase / 0.29) * smooth((1 - phase) / 0.31);
        if (clip) {
          const d = residual(clip, phase, i).clampLength(
            0,
            Math.min(0.46, dist * 0.39),
          );
          p.x += d.x * 0.56;
          p.z += d.z * 0.56;
          p.y += Math.max(0, d.y) * 0.73 + clearance * 0.61 * lift;
        } else p.y += clearance * lift;
        return p;
      });
      for (let i = 0; i < 4; i++)
        for (let j = i + 1; j < 4; j++) {
          const dx = tips[i].distanceTo(tips[j]);
          if (dx < 0.49 && t > 0 && t < 1) {
            const k = a.tips[i].distanceTo(b.tips[i]) > 0.05 ? i : j;
            tips[k].y += (0.49 - dx) * Math.sin(t * Math.PI);
          }
        }
      const palm = M()
        .makeRotationY(tilt)
        .multiply(M().makeRotationX(-0.92))
        .setPosition(x, 0.61, z)
        .multiply(M().makeTranslation(0, 0, -4.08));
      // Project measured bending planes onto the reachable string target.
      const rolls = [0, -0.21, -0.07, 0.07, 0.21],
        couplings = [1.68, 1.68, 1.68, 1.68, 1.68];
      if (clip?.flex) {
        const envelope = Math.sin(Math.PI * t) ** 2;
        for (let h = 1; h <= 4; h++) {
          rolls[h] += envelope * 0.32 * sample(clip.spread, t, h - 1);
          const bend = sample(clip.flex, t, h - 1);
          couplings[h] += envelope * clamp(0.32 * (bend - 0.75), -0.23, 0.23);
        }
      }
      // Resume from the bend and collision deflection the player last saw.
      const start = a.articulation;
      const resume = start ? smooth(t / 0.32) : 1;
      const barre = rolls.map((_, i) => {
        const from = start?.barre[i] ?? Number(a.barre?.finger === i);
        const to = Number(b.barre?.finger === i);
        const sharesContact = retained[i - 1]?.length;
        const turn = !sharesContact
          ? blend
          : from < to
            ? 1 - (1 - blend) ** 3.8
            : blend ** 3.8;
        return from * (1 - turn) + to * turn;
      });
      if (start) {
        for (let i = 1; i < 5; i++) {
          rolls[i] = start.rolls[i] * (1 - resume) + rolls[i] * resume;
          couplings[i] =
            start.couplings[i] * (1 - resume) + couplings[i] * resume;
        }
      }
      const articulate = (root, i, target = tips[i - 1]) => {
        // Roll the barre finger onto its side and bend toward the nut.
        const pole = V(rolls[i] - 1.02 * barre[i], 1 - 1.36 * barre[i], -0.16);
        return solve(root, target, i, rolls[i], pole, couplings[i]);
      };
      const chains = rest.map((c, i) => {
        const root = c[0].clone().applyMatrix4(palm);
        if (i === 0) {
          // The thumb opposes the fingers below the curved rear of the neck.
          const thumbTip = V(
            root.x + 0.55,
            -0.82,
            clamp(z + 1.95 - 0.15 * barre[1], -0.46, 0.37),
          );
          return solve(root, thumbTip, i, 0, V(-0.76, -1, 0.02), 1.48);
        }
        return articulate(root, i);
      });
      // Keep neighbouring joint centres separated by rotating the bend plane.
      // Every pass resolves from the same knuckle to the same fingertip.

      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < 4; i++) {
          const a = chains[i],
            b = chains[i + 1];
          let gap = Infinity;
          for (let j = 1; j <= 2; j++)
            for (let k = 1; k <= 2; k++)
              gap = Math.min(
                gap,
                a[j].distanceTo(b[k]),
                a[j].distanceTo(b[k + 1]),
                a[j + 1].distanceTo(b[k]),
              );
          if (gap >= 0.79) continue;
          const push = resume * Math.min(0.11, (0.79 - gap) * 0.32);
          rolls[i] -= push;
          rolls[i + 1] += push;
          for (const h of [i, i + 1]) chains[h] = articulate(chains[h][0], h);
        }
      }
      const across = V(1, 0, 0).transformDirection(palm);
      const contactState = b.padContacts.map((end, i) => {
        const previous = a.contactState?.[i];
        const start = previous?.contact ?? a.padContacts[i];
        const stays = a.contacts?.[i] && a.contacts[i] === b.contacts[i];
        const startBarre = start?.barre ?? a.barre?.finger === i + 1;
        const endBarre = b.barre?.finger === i + 1;
        const startWeight =
          previous?.weight ?? Number(Boolean(start) && !startBarre);
        const endWeight = Number(Boolean(end) && !endBarre);
        if (stays && !startBarre && !endBarre)
          return { contact: end, weight: startWeight * (1 - blend) + blend };
        return t < 0.5
          ? { contact: start, weight: startWeight * (1 - smooth(t / 0.26)) }
          : { contact: end, weight: endWeight * smooth((t - 0.72) / 0.28) };
      });
      contactState.forEach(({ contact, weight }, i) => {
        if (!contact || !weight) return;
        const digit = i + 1;
        const chain = chains[digit];
        const offset = padOffset(
          this.left.pads[digit],
          digit,
          chain,
          palm,
          across,
          contact,
        );
        if (!offset) return;
        const target = tips[i].clone();
        target.y += offset * weight;
        chains[digit] = articulate(chain[0], digit, target);
      });
      this.left.apply(palm, chains);
      this.now = {
        name: b.name,
        x,
        z,
        tilt,
        tips,
        barre: blend > 0.5 ? b.barre : a.barre,
        articulation: t < 1 ? { barre, rolls, couplings } : null,
        targets: b.targets,
        heldNotes: t === 1 ? b.heldNotes : retained,
        padContacts: b.padContacts,
        contactState: t < 1 ? contactState : null,
        contacts:
          t === 1
            ? b.contacts
            : a.contacts?.map((contact, i) =>
                contact === b.contacts?.[i] ? contact : null,
              ),
      };
      this.done = t >= 1;
    }
    strike(neck, age) {
      const down = neck.dir !== "u";
      const sign = down ? 1 : -1;
      const first = neck.hitRange?.[0] ?? (down ? this.low : this.high);
      const last =
        neck.hitRange?.[1] ??
        (down ? this.high : Math.max(this.low, this.high - 2));
      const start = neck.z(first);
      const target = neck.z(last);
      const interval = neck.stride || 0.5;
      const stringCount = Math.abs(first - last);
      const spacing = neck.strikeSpacing || (down ? 0.012 : 0.008);
      const pluck = first === last;
      const muted = neck.dir === "x";
      const contact = stringCount * spacing;
      const measured = !pluck && !muted;
      const follow = measured
        ? Math.min(spacing * 0.72, Math.max(0, interval - contact) * 0.35)
        : Math.min(pluck ? 0.042 : 0.075, interval * 0.45);
      const duration = (measured ? contact : 0) + follow;

      // The pick crosses each sounded string at its scheduled audio offset.
      // Ease its first and last few millimetres, where its speed can change.
      let z;
      let end;
      if (measured) {
        const velocity = (target - start) / contact;
        end = target + (velocity * follow) / 2;
        if (age < contact) {
          const t = Math.max(0, age);
          const launch = Math.min(spacing * 0.5, 0.006);
          const u = clamp(t / launch);
          z =
            start +
            velocity *
              (t < launch ? launch * u * u * u * (6 + u * (-8 + 3 * u)) : t);
        } else {
          const u = clamp((age - contact) / Math.max(0.0001, follow));
          z = target + velocity * follow * (u - u ** 3 + 0.5 * u ** 4);
        }
      } else {
        end = target - sign * (pluck ? 0.085 : 0.11);
        z = start + (end - start) * smooth(age / duration);
      }

      const next = neck.returnZ ?? start;
      const nextRoll = neck.nextDir === "u" ? -0.12 : 0.12;
      const readyRoll = sign * 0.12;
      const recoveryDuration = clamp(interval - duration, 0.001, 0.48);
      const recovery = clamp((age - duration) / recoveryDuration);
      const retreat = smooth(recovery);
      const reach = smooth(age / duration);
      const lift = 4 * retreat * (1 - retreat);
      const clearance = 0.115 + Math.min(0.16, 0.075 * Math.abs(next - end));
      const stroke = capture[down ? "down" : "up"];
      const roll = stroke
        ? sample(stroke.roll, reach) * Math.sin(Math.PI * reach) ** 2
        : 0;
      z += (next - end) * retreat;

      this.squeeze((Math.sin(Math.PI * reach) ** 2 - 0.35 * lift) * 0.42);
      this.right.rotation.set(
        readyRoll -
          0.2 * sign * reach +
          (nextRoll - readyRoll + 0.2 * sign) * retreat +
          roll,
        z * 0.105,
        -0.1,
      );
      this.right.position.set(
        23.8 + 0.068 * z * z,
        0.083 + clearance * lift,
        z,
      );
    }
  }
  return {
    guide,
    drawGuide,
    transitionPlan,
    Player,
    bind,
    weights,
    rest,
    lengths,
    fretX,
    plan,
    solve,
    shapes,
  };
})();
