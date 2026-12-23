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

  // One player: both hands share this size, wrist joint, forearm length and shirt.
  const FOREARM = 12;
  const WRIST = V(-0.02, -0.34, -0.25);
  const forearmBone = bind.length;
  const forearmBind = M().setPosition(WRIST);
  // The wrist bends in the skin itself: the scan's forearm follows its own bone.
  const armWeights = weights.map(([ids, share], index) => {
    const bend = smooth((0.75 - Workshop.v[index][2]) / 1.9);
    const slot = ids.indexOf(0);
    if (!bend || slot < 0) return [ids, share];
    const list = ids
      .map((id, i) => [id, share[i] * (id ? 1 - bend : 1 - bend)])
      .concat([[forearmBone, bend]])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    while (list.length < 4) list.push([0, 0]);
    const sum = list.reduce((total, [, w]) => total + w, 0);
    return [list.map(([id]) => id), list.map(([, w]) => w / sum)];
  });
  const rests = [...bind, forearmBind];

  // The scanner could not see between the fingers and left torn geometry there.
  // Relax only the skin that two fingers share, along the surface.
  const { skin, webbing } = (() => {
    const near = Workshop.v.map(() => new Set());
    for (let i = 0; i < Workshop.f.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = Workshop.f[i + j],
          b = Workshop.f[i + ((j + 1) % 3)];
        near[a].add(b);
        near[b].add(a);
      }
    let web = weights.map(([bones, share], id) => {
      const parts = [0, 0, 0, 0, 0];
      bones.forEach((bone, i) => {
        if (bone) parts[Math.floor((bone - 1) / 3)] += share[i];
      });
      const [, second] = parts.sort((a, b) => b - a);
      return Workshop.v[id][2] > 2.4 ? smooth(second / 0.12) : 0;
    });
    for (let n = 0; n < 2; n++)
      web = web.map((v, i) => {
        let sum = 0;
        for (const j of near[i]) sum += web[j];
        return Math.max(v, near[i].size ? (0.8 * sum) / near[i].size : 0);
      });
    let points = Workshop.v.map(([x, y, z]) => [x, y, z]);
    for (let n = 0; n < 14; n++)
      points = points.map((p, i) => {
        if (web[i] < 0.02 || !near[i].size) return p;
        const mean = [0, 0, 0];
        for (const j of near[i])
          for (let k = 0; k < 3; k++) mean[k] += points[j][k] / near[i].size;
        return p.map((v, k) => v + 0.6 * web[i] * (mean[k] - v));
      });
    return { skin: points, webbing: web };
  })();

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

  let complexion, relief;
  // The scan is stored as separate patches. Colour is carried past the border of
  // every patch so no seam shows, and creases and pores become a height map.
  function paintSkin(scan) {
    const w = Math.min(2048, scan.width),
      h = Math.round((scan.height * w) / scan.width);
    const sheet = () => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      return canvas;
    };
    const mask = sheet().getContext("2d", { willReadFrequently: true });
    mask.beginPath();
    for (let i = 0; i < Workshop.uv.length; i += 6) {
      const at = (k) => [
        Workshop.uv[i + k] * w,
        (1 - Workshop.uv[i + k + 1]) * h,
      ];
      mask.moveTo(...at(0));
      mask.lineTo(...at(2));
      mask.lineTo(...at(4));
      mask.closePath();
    }
    mask.fill();
    const inside = mask.getImageData(0, 0, w, h).data;
    const colour = sheet().getContext("2d", { willReadFrequently: true });
    colour.drawImage(scan, 0, 0, w, h);
    const image = colour.getImageData(0, 0, w, h),
      px = image.data;
    // Spread outward one ring of pixels at a time.
    const known = new Uint8Array(w * h);
    let edge = [];
    for (let i = 0; i < known.length; i++) known[i] = inside[i * 4 + 3] > 250;
    const around = [-1, 1, -w, w];
    for (let i = 0; i < known.length; i++)
      if (known[i] && around.some((d) => known[i + d] === 0)) edge.push(i);
    for (let ring = 0; ring < 14; ring++) {
      const grown = [];
      for (const i of edge)
        for (const d of around) {
          const j = i + d;
          if (j < 0 || j >= known.length || known[j]) continue;
          known[j] = 1;
          px.copyWithin(j * 4, i * 4, i * 4 + 3);
          grown.push(j);
        }
      edge = grown;
    }
    colour.putImageData(image, 0, 0);
    // Height is brightness with the broad shading of the photographs removed.
    // The average is taken only over skin, so patch borders stay level.
    const light = new Float32Array(w * h);
    for (let i = 0; i < light.length; i++)
      light[i] = known[i]
        ? (0.3 * px[i * 4] + 0.6 * px[i * 4 + 1] + 0.1 * px[i * 4 + 2]) / 255
        : 0;
    const blur = (source, radius) => {
      let from = source;
      for (const [step, line, runs, size] of [
        [1, w, h, w],
        [w, 1, w, h],
      ]) {
        const to = new Float32Array(from.length);
        for (let r = 0; r < runs; r++) {
          const base = r * line;
          let sum = 0;
          for (let k = -radius; k < size; k++) {
            if (k + radius < size) sum += from[base + (k + radius) * step];
            if (k - radius - 1 >= 0)
              sum -= from[base + (k - radius - 1) * step];
            if (k >= 0) to[base + k * step] = sum;
          }
        }
        from = to;
      }
      return from;
    };
    const radius = Math.round(w / 110),
      total = blur(light, radius),
      count = blur(Float32Array.from(known), radius);
    const bumps = sheet().getContext("2d"),
      height = bumps.createImageData(w, h);
    for (let i = 0; i < light.length; i++) {
      const detail = known[i] ? light[i] - total[i] / Math.max(1, count[i]) : 0;
      const v = 128 + 900 * clamp(detail, -0.1, 0.1);
      height.data.set([v, v, v, 255], i * 4);
    }
    bumps.putImageData(height, 0, 0);
    for (const [texture, sheet] of [
      [complexion, colour],
      [relief, bumps],
    ]) {
      texture.dispose();
      texture.image = sheet.canvas;
      texture.needsUpdate = true;
    }
  }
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
  // Fingers darken what they are close to: the board under a fingertip, the wood
  // under the picking hand and the skin between two fingers. Each hand is sent to
  // the shaders as capsules, and light from the room is reduced near them.
  const SHADES = 17;
  const hands = [0, 1].map(() => ({
    from: { value: Array.from({ length: SHADES }, () => new T.Vector4()) },
    to: { value: Array.from({ length: SHADES }, () => new T.Vector4()) },
    middle: { value: new T.Vector4(0, -99, 0, 0) },
  }));
  const thick = [
    [0.42, 0.36, 0.3],
    [0.33, 0.28, 0.23],
    [0.33, 0.29, 0.23],
    [0.32, 0.27, 0.22],
    [0.28, 0.23, 0.19],
  ];
  function updateShade(shade, matrix, palm, chains, forearm) {
    let at = 0;
    const put = (a, b, radius, digit) => {
      const p = a.clone().applyMatrix4(matrix),
        q = b.clone().applyMatrix4(matrix);
      shade.from.value[at].set(p.x, p.y, p.z, radius);
      shade.to.value[at++].set(q.x, q.y, q.z, digit);
    };
    chains.forEach((c, i) => {
      for (let k = i ? 0 : 1; k < 3; k++) put(c[k], c[k + 1], thick[i][k], i);
    });
    const root = (x, z) => V(x, -0.32, z).applyMatrix4(palm);
    put(root(-0.6, 0.6), root(-0.8, 3.4), 0.55, 5);
    put(root(0.5, 0.6), root(0.9, 3), 0.55, 5);
    const wrist = V(0, -0.3, 0).applyMatrix4(forearm);
    put(wrist, V(0, -0.5, -5).applyMatrix4(forearm), 1.05, 6);
    const middle = root(0, 2.6).applyMatrix4(matrix);
    shade.middle.value.set(middle.x, middle.y, middle.z, 7);
  }
  function shadeNear(material, hand, skin = false) {
    const shade = hands[hand],
      previous = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous?.call(material, shader, renderer);
      shader.uniforms.shadeFrom = shade.from;
      shader.uniforms.shadeTo = shade.to;
      shader.uniforms.shadeMiddle = shade.middle;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vShadeAt;
          ${skin ? "attribute float digit;varying float vDigit;attribute float detail;varying float vDetail;" : ""}`,
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vShadeAt=(modelMatrix*vec4(transformed,1.0)).xyz;
          ${skin ? "vDigit=digit;vDetail=detail;" : ""}`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vShadeAt;
          ${skin ? "varying float vDigit;varying float vDetail;" : ""}
          uniform vec4 shadeFrom[${SHADES}];
          uniform vec4 shadeTo[${SHADES}];
          uniform vec4 shadeMiddle;
          float handShade(vec3 n){
            if(distance(vShadeAt,shadeMiddle.xyz)>shadeMiddle.w) return 1.0;
            float open=1.0;
            for(int i=0;i<${SHADES};i++){
              vec4 a=shadeFrom[i],b=shadeTo[i];
              ${
                skin
                  ? "if(abs(b.w-vDigit)<.75||(b.w>4.5&&vDigit>4.2)||(b.w>4.5&&vDigit<.5)) continue;"
                  : ""
              }
              vec3 ba=b.xyz-a.xyz,pa=vShadeAt-a.xyz;
              vec3 d=clamp(dot(pa,ba)/max(dot(ba,ba),1e-4),0.0,1.0)*ba-pa;
              float l=max(length(d),a.w*${skin ? "1.12" : "1.0"});
              float facing=max(0.0,dot(d/l,n)*.7+.3);
              open*=1.0-${skin ? ".72" : ".85"}*facing*a.w*a.w/(l*l);
            }
            return open;
          }`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          skin
            ? T.ShaderChunk.normal_fragment_maps.replace(
                "dHdxy_fwd()",
                "dHdxy_fwd()*vDetail",
              )
            : "#include <normal_fragment_maps>",
        )
        .replace(
          "#include <aomap_fragment>",
          `#include <aomap_fragment>
          {
            float open=handShade(inverseTransformDirection(normal,viewMatrix));
            ${skin ? "open=mix(max(open,.62),open,vDetail);" : ""}
            ${
              skin
                ? "vec3 tint=pow(vec3(open),vec3(.72,1.08,1.2));"
                : "vec3 tint=vec3(open);"
            }
            reflectedLight.indirectDiffuse*=tint;
            reflectedLight.indirectSpecular*=open;
            reflectedLight.directDiffuse*=mix(vec3(1.0),tint,.35);
          }`,
        );
    };
    const key = "shade" + skin;
    material.customProgramCacheKey = () => key + String(previous);
    return material;
  }

  // A rolled cuff, a forearm with soft folds and an upper arm, shared by both hands.
  let shirt;
  // A fine twill, drawn once and repeated.
  function weave() {
    if (typeof document === "undefined") return null;
    const size = 128,
      canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d"),
      image = g.createImageData(size, size);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const rib = Math.sin(((x + y) * 2 * Math.PI) / 8),
          thread = Math.sin((x * 2 * Math.PI) / 4) * 0.35;
        const v = 128 + 52 * rib + 30 * thread + 40 * (rnd() - 0.5);
        image.data.set([v, v, v, 255], (y * size + x) * 4);
      }
    g.putImageData(image, 0, 0);
    const texture = new T.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }
  function dressArm(mesh) {
    const profile = [
      [-1.55, 0.88, 0.78],
      [-1.57, 1.14, 1.06],
      [-1.63, 1.24, 1.16],
      [-1.76, 1.27, 1.2],
      [-2.4, 1.29, 1.24],
      [-2.48, 1.27, 1.22],
      [-2.54, 1.32, 1.27],
      [-2.8, 1.36, 1.31],
      [-4.4, 1.46, 1.44],
      [-7, 1.63, 1.6],
      [-10, 1.76, 1.72],
      [-FOREARM, 1.8, 1.76],
    ];
    const tube = (rows, tintAt) => {
      const points = [],
        faces = [],
        colors = [],
        around = 56;
      rows.forEach(([x, y, z, rx, ry], i) => {
        const tint = tintAt(i);
        for (let j = 0; j < around; j++) {
          const a = (j * 2 * Math.PI) / around,
            k = i * around + j,
            l = i * around + ((j + 1) % around);
          points.push(x + rx * Math.cos(a), y + ry * Math.sin(a), z);
          colors.push(...tint);
          if (i) faces.push(k, k - around, l, l, k - around, l - around);
        }
      });
      const cloth = new T.BufferGeometry();
      cloth.setAttribute("position", new T.Float32BufferAttribute(points, 3));
      cloth.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      cloth.setAttribute(
        "uv",
        new T.Float32BufferAttribute(
          rows.flatMap(([, , z]) =>
            Array.from({ length: around }, (_, j) => [
              // Mirrored halfway round, so the cloth has no seam.
              Math.abs((2 * j) / around - 1) * 16,
              z * 4.2,
            ]).flat(),
          ),
          2,
        ),
      );
      cloth.setIndex(faces);
      return cloth;
    };
    const rows = [];
    for (let i = 1; i < profile.length; i++) {
      const [z0, x0, y0] = profile[i - 1],
        [z1, x1, y1] = profile[i],
        steps = Math.max(1, Math.round((z0 - z1) / 0.16));
      for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
        const u = j / steps;
        rows.push([z0 + (z1 - z0) * u, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]);
      }
    }
    const cuff = new T.Color(0x3c4a46).toArray(),
      cloth = new T.Color(0x26332f).toArray();
    const sleeve = tube(
      rows.map(([z, rx, ry]) => [
        // The scan's forearm drops slightly behind the wrist.
        0.01,
        -0.02 + 0.2 * Math.max(z, -2.6),
        z - WRIST.z,
        rx,
        ry,
      ]),
      (i) => (rows[i][0] > -2.45 ? cuff : cloth),
    );
    // Folds gather near the elbow and fade toward the pressed cuff.
    const place = sleeve.getAttribute("position");
    for (let i = 0; i < place.count; i++) {
      const z = place.getZ(i) + WRIST.z,
        slack = smooth((-z - 2.9) / 5);
      if (!slack) continue;
      const x = place.getX(i),
        y = place.getY(i) + 0.54,
        a = Math.atan2(y, x),
        // Broken, slanting creases. Even rings would read as a hose.
        crease = Math.sin(z * 1.25 + 2.1 * Math.sin(a + 0.6) + 0.7),
        minor = Math.sin(z * 2.9 - 2.6 * Math.cos(a - 0.4) + 1.3 * crease),
        fold =
          0.05 * crease * (0.6 + 0.4 * Math.sin(2 * a + z)) +
          0.022 * minor * (0.5 + 0.5 * Math.cos(a - 0.3 * z));
      place.setX(i, x * (1 + slack * fold));
      place.setY(i, -0.54 + y * (1 + slack * fold));
    }
    sleeve.computeVertexNormals();
    if (!shirt) {
      shirt = new T.MeshPhysicalMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        roughness: 0.96,
        // Cotton has a soft bright edge and no highlight.
        sheen: 0.55,
        sheenColor: 0x6f8a80,
        sheenRoughness: 0.6,
        specularIntensity: 0.25,
      });
      shirt.bumpMap = weave();
      shirt.bumpScale = 1.1;
    }
    const lower = new T.Mesh(sleeve, shirt);
    const upperRows = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24,
        cap = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, u * 9)) ** 2));
      upperRows.push([
        0,
        0,
        -1.8 + u * 17,
        1.86 * cap + u * 0.5,
        1.8 * cap + u * 0.5,
      ]);
    }
    const upperGeometry = tube(upperRows, () => cloth);
    upperGeometry.computeVertexNormals();
    const upper = new T.Mesh(upperGeometry, shirt);
    for (const part of [lower, upper]) {
      part.matrixAutoUpdate = false;
      part.castShadow = true;
      part.frustumCulled = false;
      mesh.add(part);
    }
    return {
      place(forearm, shoulder) {
        lower.matrix.copy(forearm);
        lower.matrixWorldNeedsUpdate = true;
        upper.visible = Boolean(shoulder);
        if (!shoulder) return;
        const elbow = V(0, -0.54, -FOREARM - WRIST.z).applyMatrix4(forearm);
        upper.matrix.copy(basis(elbow, shoulder));
        upper.matrixWorldNeedsUpdate = true;
      },
    };
  }

  function rig(parent, picking = false) {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        skin.flatMap((p, id) => {
          const point = V(...p);
          // Register the scanned finger pads to the distal segments of the fretting rig.
          if (!picking) {
            for (const [i, delta, fuller] of [
              [3, 0.313, 0.04],
              [4, 0.361, 0.2],
            ]) {
              const [bones, weight] = weights[id],
                slot = bones.indexOf(i * 3 + 3);
              if (slot < 0) continue;
              const axis = rest[i][3].clone().sub(rest[i][2]).normalize();
              const along = point.clone().sub(rest[i][2]).dot(axis);
              // Lengthened tips are filled out too, or they taper to a point.
              const spine = rest[i][2].clone().addScaledVector(axis, along);
              const fill =
                1 +
                weight[slot] *
                  fuller *
                  smooth((along + 0.1) / (0.7 * lengths[i][2]));
              point.sub(spine).multiplyScalar(fill).add(spine);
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
        armWeights.flatMap((p) => p[0]),
        4,
      ),
    );
    g.setAttribute(
      "skinWeight",
      new T.Float32BufferAttribute(
        armWeights.flatMap((p) => p[1]),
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
    // Torn photographs between the fingers carry no usable creases.
    surface.setAttribute(
      "detail",
      new T.Float32BufferAttribute(
        ids.map((id) => 1 - smooth(webbing[id] / 0.35)),
        1,
      ),
    );
    surface.setAttribute(
      "digit",
      new T.Float32BufferAttribute(
        ids.map((id) => {
          const [bones, share] = armWeights[id],
            bone = bones[0];
          if (bone === forearmBone) return 6;
          // The palm blends into each knuckle, so shading has no hard border.
          return bone && share[0] > 0.5 ? Math.floor((bone - 1) / 3) : 5;
        }),
        1,
      ),
    );
    if (typeof document !== "undefined" && !complexion) {
      complexion = new T.CanvasTexture(document.createElement("canvas"));
      relief = new T.CanvasTexture(document.createElement("canvas"));
      complexion.colorSpace = T.SRGBColorSpace;
      complexion.anisotropy = relief.anisotropy = 8;
      const scan = new Image();
      scan.onload = () => {
        paintSkin(scan);
        window.dispatchEvent(new Event("skinready"));
      };
      scan.src = Workshop.skin;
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
        roughness: 0.5,
        // The scan's own creases, pores and nails, raised slightly.
        bumpMap: relief || null,
        bumpScale: 1.6,
        specularIntensity: 0.8,
        sheen: 0.16,
        sheenColor: 0xff956c,
        sheenRoughness: 0.72,
        side: T.DoubleSide,
      }),
    );
    // Warm grazing light approximates shallow scattering in thin skin.
    mesh.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        // Light spreads under skin: red travels furthest, so shadow edges on a hand
        // are soft and warm instead of cut off.
        .replace(
          "#include <lights_physical_pars_fragment>",
          T.ShaderChunk.lights_physical_pars_fragment.replace(
            "reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );",
            `float facing = dot( geometryNormal, directLight.direction );
            vec3 spread = vec3( .42, .16, .09 );
            vec3 soft = max( vec3( 0. ), ( facing + spread ) / ( 1. + spread ) );
            soft = pow( soft, 1. + spread * .6 );
            reflectedLight.directDiffuse += soft * directLight.color * BRDF_Lambert( material.diffuseColor );`,
          ),
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
        // The scan is redder at the fingers than on the back of the hand. Pull both
        // toward one complexion so two hands seen from two sides still match.
        float tone=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.7,.86,.54)*tone,.62);`,
        )
        .replace(
          "#include <opaque_fragment>",
          `
        vec3 toEye=isOrthographic?vec3(0.0,0.0,1.0):normalize(vViewPosition);
        float edgeGlow=pow(1.0-clamp(dot(normal,toEye),0.0,1.0),3.0);
        outgoingLight+=diffuseColor.rgb*vec3(.13,.05,.03)*edgeGlow;
        #include <opaque_fragment>`,
        );
    };
    shadeNear(mesh.material, picking ? 1 : 0, true);
    const bones = rests.map((m, i) => {
      const b = new T.Bone();
      b.name =
        i === forearmBone
          ? "Forearm"
          : i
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
        rests.map((m) => m.clone().invert()),
      ),
      M(),
    );
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    const arm = dressArm(mesh);
    return {
      mesh,
      bones,
      pads: picking ? null : padSurfaces(g),
      apply(palm, chains, elbow, shoulder) {
        bones[0].matrix.copy(palm);
        chains.slice(1).forEach((c, i) => {
          const extension = c[0].distanceTo(c[3]) / reach[i + 1];
          mesh.morphTargetInfluences[i] = smooth((extension - 0.4) / 0.59);
        });
        const across = V(1, 0, 0).transformDirection(palm);
        const wrist = WRIST.clone().applyMatrix4(palm);
        const forearm = elbow
          ? basis(wrist, wrist.clone().multiplyScalar(2).sub(elbow), across)
          : palm.clone().setPosition(wrist);
        bones[forearmBone].matrix.copy(forearm);
        arm.place(forearm, shoulder);
        chains.forEach((c, i) => {
          for (let k = 0; k < 3; k++)
            bones[1 + 3 * i + k].matrix.copy(basis(c[k], c[k + 1], across));
        });
        for (const b of bones) b.matrixWorldNeedsUpdate = true;
        mesh.updateWorldMatrix(true, false);
        updateShade(
          hands[picking ? 1 : 0],
          mesh.matrixWorld,
          palm,
          chains,
          forearm,
        );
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
    return known?.fingers || suggestFingers(e.notes);
  }
  // Fingers for a grip that is not in the chord table: lowest fret first, low
  // strings first, and an index barre when there are more notes than fingers.
  function suggestFingers(notes) {
    const fretted = notes
      .filter((n) => n.f > 0)
      .sort((a, b) => a.f - b.f || a.s - b.s);
    if (!fretted.length) return null;
    const base = fretted[0].f,
      result = Array(6).fill(0);
    if (fretted.at(-1).f - base > 4) return null;
    let rest = fretted,
      last = 0;
    if (fretted.length > 4) {
      for (const n of fretted) if (n.f === base) result[n.s] = 1;
      rest = fretted.filter((n) => n.f !== base);
      last = 1;
      if (rest.length > 3) {
        // A second barre with the ring finger covers what is left.
        if (rest.some((n) => n.f !== rest[0].f)) return null;
        for (const n of rest) result[n.s] = 3;
        return result;
      }
    }
    rest.forEach((n, i) => {
      last = Math.min(
        4 - (rest.length - 1 - i),
        Math.max(last + 1, n.f - base + 1),
      );
      result[n.s] = last;
    });
    return result;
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
    return (e.stringNames || ["Low E", "A", "D", "G", "B", "High E"]).map(
      (string, i) => {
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
      },
    );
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

  // The same grip always gives the same pose, so fast passages reuse it.
  const plans = new Map();
  function plan(neck, e) {
    const key =
      neck.x(1) +
      e.name +
      (e.notes.length === 1 ? "@" + e.hand : "") +
      e.notes.map((n) => [n.s, n.f, n.finger]).join("/");
    if (!plans.has(key)) {
      if (plans.size > 400) plans.clear();
      plans.set(key, fitPlan(neck, e));
    }
    return plans.get(key);
  }
  function fitPlan(neck, e) {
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
    let center =
      targets.reduce((sum, t, i) => sum + (t ? t.x - rest[i + 1][0].x : 0), 0) /
      targets.filter(Boolean).length;
    // In a melody the palm stays over its position while single fingers reach.
    const settled = e.notes.length === 1 && e.hand;
    if (settled)
      center =
        [0, 1, 2, 3].reduce((sum, i) => {
          const fret = Math.min(23, e.hand + i);
          return sum + (neck.x(fret) + neck.x(fret - 1)) / 2 - rest[i + 1][0].x;
        }, 0) / 4;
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
            (settled ? 0.06 : 0.008) * j * j +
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
      // Spare fingers hover in a loose curl just above the strings.
      return knuckle.add(V(-0.1, 0.3 + 0.05 * i, reach[i + 1] * 0.84));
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
  // How a stroke moves through the strings: direction, speed and how long the arm
  // takes to run out of speed. A strum carries further than a picked note.
  function swing(up, first, last, spacing) {
    const sign = up ? 1 : -1,
      count = Math.abs(first - last);
    const step = spacing || (up ? 0.008 : 0.012);
    const speed = sign * (count ? 0.41 / step : 11);
    const carry = count ? Math.min(1.35, 0.55 + 0.17 * count) : 0.24;
    return {
      sign,
      speed,
      contact: count * step,
      settle: Math.min(count ? 0.15 : 0.066, (3 * carry) / Math.abs(speed)),
    };
  }
  // The pick rises clear of the strings within a quarter of a string space.
  const clear = (distance) => 0.17 * smooth(distance / 0.25);

  // The plucking hand, seen from the player: the forearm comes in at an angle,
  // the wrist is relaxed below high knuckles, and each finger reaches down in its
  // own plane of flexion. These values keep the joints near a real hand's rest.
  const PLUCK = (() => {
    const yaw = 0.483,
      dip = -0.26,
      roll = 0.088;
    const forward = V(
      Math.sin(yaw) * Math.cos(dip),
      -Math.sin(dip),
      -Math.cos(yaw) * Math.cos(dip),
    );
    const across = V(-Math.cos(yaw), 0, -Math.sin(yaw));
    const up = forward.clone().cross(across).normalize();
    across.applyAxisAngle(forward, roll);
    up.applyAxisAngle(forward, roll);
    const knuckle = V(0, 3.07, 0.3);
    const palm = M()
      .makeBasis(up.clone().cross(forward), up, forward)
      .setPosition(knuckle)
      .multiply(M().makeTranslation(0, 0, -4.15));
    const root = (i) => rest[i][0].clone().applyMatrix4(palm);
    // Fingers rest side by side, so their tips gather around the middle one.
    const middle = root(2),
      gather = 0.62;
    const along = (i) =>
      middle.x -
      (across.z * (-0.615 - middle.z) + across.y * (0.3 - middle.y)) /
        across.x +
      (2 - i) * gather;
    return {
      x: 24.2,
      palm,
      knuckle,
      // Where a digit meets a string: the thumb just ahead of the index finger,
      // a little further ahead on the lower strings.
      touch: (i, z) =>
        i
          ? V(along(i), 0.3, z)
          : V(along(1) + 1.15 + 0.8 * (z - 0.615), 0.24, z),
      // The stroke comes from the big knuckle, in toward the palm. The thumb
      // moves the other way, past the string and off it.
      stroke: [
        V(0.05, 0.15, -0.3),
        ...Array(3).fill(V(-0.4 * Math.sin(yaw), 0.27, 0.4 * Math.cos(yaw))),
      ],
      // The little finger only follows, loosely bent beside the ring finger.
      little: V(along(4) + 0.05, 1.0, -1.3)
        .sub(root(4))
        .setLength(reach[4] * 0.86)
        .add(root(4)),
      pole: V(Math.sin(yaw), 0.6, -Math.cos(yaw)),
      thumbPole: V(0.641, 1, 1.41),
      // Tendons are shared: a finger draws its neighbours along with it.
      pull: [
        [0, 0, 0, 0],
        [0, 0, 0.16, 0.04],
        [0, 0.14, 0, 0.26],
        [0, 0.04, 0.32, 0],
        [0, 0, 0.2, 0.45],
      ],
    };
  })();
  // Starts and ends at rest with no jolt.
  const ease = (x) => {
    x = clamp(x);
    return x * x * x * (x * (6 * x - 15) + 10);
  };
  const MIRROR = M().makeScale(-1, 1, 1);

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
      // Mirrored, never resized: both hands belong to one player.
      this.pick.mesh.scale.set(-1, 1, 1);
      this.reach = 0;
      this.squeeze = (load, pull = 0) => {
        const chains = rest.map((c, i) => {
          const target = grip[i].clone();
          if (i > 1) {
            target.y += load * 0.053 * (i - 1);
            target.x += load * 0.064;
            // The free fingers are loose: they trail the swing, the little one most.
            target.y += 0.06 * Math.abs(pull) * (i - 1);
            target.z -= 0.05 * pull * (i - 1);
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
        // The right elbow stays on the lower bout while the forearm swings.
        this.place(
          this.neck,
          false,
          palm,
          chains,
          V(34.2, 1.7, 9.6 + 0.22 * this.reach),
          V(31, -7, 22),
        );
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
      this.landed = 0;
      if (!p) this.now = null;
    }
    // Small motion on top of the grip, so a held chord never freezes: breathing,
    // the arm settling after it lands, and bends or vibrato on the string.
    live(neck, clock) {
      if (neck.still || !this.to) return null;
      const s = clock / 1000;
      const life = {
        x: 0.013 * Math.sin(s * 1.13) + 0.007 * Math.sin(s * 2.31 + 1),
        y: 0.016 * Math.sin(s * 1.51 + 0.4),
        z: 0.015 * Math.sin(s * 0.93 + 2) + 0.007 * Math.sin(s * 2.03),
        tilt: 0.005 * Math.sin(s * 0.71 + 0.7),
        clock: s,
        push: 0,
      };
      if (this.done) {
        this.landed ||= clock;
        const after = (clock - this.landed) / 1000;
        if (after < 0.9) {
          const ring = Math.exp(-7.5 * after) * Math.sin(15 * after);
          const part = (k, most) =>
            clamp((this.to[k] - this.start[k]) * 0.11, -most, most) * ring;
          life.x += part("x", 0.09);
          life.z += part("z", 0.07);
          life.tilt += part("tilt", 0.04);
          life.y -= 0.035 * ring * Math.min(1, this.travel);
        }
      }
      const tech = neck.last?.tech || "",
        held = neck.last?.notes;
      if (this.done && held?.length === 1 && held[0].f) {
        const age = (clock - (neck.startTime || clock)) / 1000;
        // Bend toward the middle of the neck, where there is room.
        const way = held[0].s < 3 ? -1 : 1;
        if (/bend/.test(tech))
          life.push = way * 0.3 * smooth((age - 0.03) / 0.2);
        if (/vibrato/.test(tech))
          life.push +=
            way *
            0.055 *
            smooth((age - 0.12) / 0.25) *
            (1 - Math.cos(age * 2 * Math.PI * 5.4));
      }
      this.push = life.push;
      return life;
    }
    move(t, life) {
      if (!this.to || (this.done && !life)) return;
      if (!this.done && t < 1 && !this.moving) {
        this.moving = true;
        this.start = { x: this.from.x, z: this.from.z, tilt: this.from.tilt };
      }
      this.start ||= { x: this.to.x, z: this.to.z, tilt: this.to.tilt };
      this.travel = Math.hypot(
        this.to.x - this.start.x,
        this.to.z - this.start.z,
      );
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
        // The arm leads and the fingertips arrive after it.
        ahead = recording || clip ? blend : smooth(t / 0.9),
        lerp = (k) => a[k] + (b[k] - a[k]) * ahead,
        x = lerp("x") + drift.x * 0.56,
        z = lerp("z") + drift.z * 0.56,
        tilt = lerp("tilt") + drift.y * 0.22,
        rise = 0.05 + 0.05 * Math.min(1.6, Math.hypot(b.x - a.x, b.z - a.z)),
        lifted = a.tips.some((p, i) => p.distanceTo(b.tips[i]) > 0.05),
        y =
          0.61 +
          ((a.y ?? 0.61) - 0.61) * (1 - ahead) +
          (lifted ? rise * Math.sin(Math.PI * smooth(t)) ** 2 : 0);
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
        // A rounded arc: quick off the string, highest early, falling onto the next.
        const lift = Math.sin(Math.PI * phase ** 0.86) ** 1.35;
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
        .makeRotationY(tilt + (life?.tilt || 0))
        .multiply(M().makeRotationX(-0.92))
        .setPosition(x + (life?.x || 0), y + (life?.y || 0), z + (life?.z || 0))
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
      // Planted fingertips stay on the string; free ones drift with the hand.
      const aims = tips.map((tip, i) => {
        if (!life) return tip;
        const planted = a.targets?.[i] || b.targets[i];
        if (planted)
          return life.push && b.targets[i]
            ? tip.clone().add(V(0, 0, life.push))
            : tip;
        return tip
          .clone()
          .add(
            V(
              life.x,
              life.y +
                0.022 * Math.sin(life.clock * (1.3 + 0.21 * i) + i * 1.9),
              life.z + 0.016 * Math.sin(life.clock * 1.07 + i * 2.6),
            ),
          );
      });
      const articulate = (root, i, target = aims[i - 1]) => {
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
        const target = aims[i].clone();
        target.y += offset * weight;
        chains[digit] = articulate(chain[0], digit, target);
      });
      // The left forearm passes under the neck, back to the player's own elbow.
      const elbow = V(7.2 + 0.42 * x, -13.6, 1.9);
      this.left.apply(palm, chains, elbow, V(13.5, -11, 21));
      this.now = {
        name: b.name,
        x,
        y,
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
      if (this.done) this.moving = false;
    }
    // One continuous swing: the pick crosses each sounded string at its audio
    // time, carries on past the last one, turns, and is already moving when it
    // meets the next. Position and speed both match where two strokes join.
    strike(neck, age) {
      const up = neck.dir === "u" || Boolean(neck.pickUp);
      const first = neck.hitRange?.[0] ?? (up ? this.high : this.low);
      const last =
        neck.hitRange?.[1] ??
        (up ? Math.max(this.low, this.high - 2) : this.high);
      const start = neck.z(first),
        target = neck.z(last);
      const now = swing(up, first, last, neck.strikeSpacing);
      const stride = neck.stride || 0.5;
      if (age < now.contact)
        return this.hold(start + now.speed * Math.max(0, age), 0, now.speed);

      const hasNext = neck.returnZ != null;
      const nextUp = neck.nextDir === "u" || Boolean(neck.nextPickUp);
      const next = swing(
        nextUp,
        neck.nextRange?.[0] ?? (neck.nextDir === "p" ? 0 : -1),
        neck.nextRange?.[1] ?? 0,
        neck.nextSpacing || neck.strikeSpacing,
      );
      const total = hasNext ? Math.max(0.001, stride - now.contact) : 0.95;
      const turns = hasNext && next.sign !== now.sign;
      const share = total * (turns ? 0.5 : 0.3);
      const out = Math.min(share, now.settle),
        lead = hasNext ? Math.min(share, next.settle) : 0;
      const over = (Math.abs(now.speed) * out) / 3,
        wind = (Math.abs(next.speed) * lead) / 3;
      const from = target + now.sign * over,
        to = hasNext ? neck.returnZ - next.sign * wind : 0.35;
      const t = Math.min(age - now.contact, total);
      if (t < out) {
        // Follow-through: speed drains away after the last string.
        const u = 1 - t / out;
        const z = target + now.sign * over * (1 - u ** 3);
        return this.hold(z, clear(Math.abs(z - target)), now.speed * u * u);
      }
      if (hasNext && t > total - lead) {
        // The next stroke gathers speed before it reaches its first string.
        const u = (t - total + lead) / lead;
        const z = to + next.sign * wind * u ** 3;
        return this.hold(
          z,
          clear(Math.abs(z - neck.returnZ)),
          next.speed * u * u,
        );
      }
      // Between strokes the hand floats back above the strings. After a long
      // note it hangs loosely first and only returns in time for the next one.
      const gap = Math.max(1e-6, total - out - lead),
        time = t - out;
      const trip = Math.min(gap, 0.62),
        early = gap > 0.8 ? 0.3 : 0,
        drift = Math.min(gap, 0.9);
      const a = clamp(time / drift),
        b = clamp((time - gap + trip) / trip);
      const travel = early * smooth(a) + (1 - early) * smooth(b);
      const rate = (x, size) => (30 * x * x * (1 - x) ** 2) / size;
      const speed =
        (to - from) * (early * rate(a, drift) + (1 - early) * rate(b, trip));
      const u = clamp(time / gap);
      const height =
        clear(over) * (1 - travel) +
        (hasNext ? clear(wind) : 0.3) * travel +
        Math.sin(Math.PI * u) ** 2 *
          Math.min(0.34, 0.03 + 0.12 * Math.abs(to - from));
      this.hold(from + (to - from) * travel, height, speed);
    }
    // Bare fingers: the thumb plucks the bass strings toward the treble side and
    // three fingers pluck the treble strings back toward the palm. Each digit
    // settles on its string, plays, follows through and falls back over the next.
    pluck(neck, clock) {
      const s = neck.still ? 0 : clock / 1000;
      const states =
        neck.digits ||
        [1, 3, 4, 5].map((string) => ({
          s: string,
          since: Infinity,
          next: string,
          until: Infinity,
        }));
      this.right.rotation.set(0, 0, 0);
      this.right.position.set(PLUCK.x, 0, 0);
      // The mesh is mirrored, so points are laid out with X reversed.
      const parts = states.map((d, i) => {
        const way = i ? 1 : -1;
        const hover = (string) =>
          PLUCK.touch(i, neck.z(string)).add(
            V(0, 0.13 + 0.018 * Math.sin(s * 1.3 + 1.7 * i), -0.09 * way),
          );
        if (neck.still)
          return { p: hover(d.next), push: V(0, 0, 0), free: 0, beat: 0 };
        const gap = d.since + d.until,
          leave = Math.min(0.085, gap * 0.4),
          back = clamp(gap * 0.55, 0.05, 0.42),
          press = clamp(gap * 0.4, 0.04, 0.2);
        const home = ease((d.since - leave * 0.7) / back),
          down = ease(1 - d.until / press);
        // A quick repeat is a small movement; a held note gets the full one.
        const push = PLUCK.stroke[i]
          .clone()
          .multiplyScalar(clamp(gap / 0.3, 0.35, 1) * ease(d.since / leave));
        const p = PLUCK.touch(i, neck.z(d.s))
          .add(push)
          .lerp(hover(d.next), home)
          .lerp(PLUCK.touch(i, neck.z(d.next)), down);
        const beat = d.since / 0.08;
        return {
          p,
          push: push.multiplyScalar((1 - home) * (1 - down)),
          free: ease(d.since / 0.14) * (1 - down),
          beat: beat < 12 ? beat * Math.exp(1 - beat) : 0,
        };
      });
      const tips = parts.map(({ p, free }, i) => {
        const t = p.clone();
        PLUCK.pull[i].forEach((k, j) =>
          t.addScaledVector(parts[j].push, k * free),
        );
        return t;
      });
      const little = PLUCK.little.clone();
      PLUCK.pull[4].forEach((k, j) => little.addScaledVector(parts[j].push, k));
      little.y += 0.03 * Math.sin(s * 1.1 + 5);
      tips.push(little);
      // The palm floats: it gives a little with every pluck, leans with the thumb
      // and never freezes, while the fingertips stay on their strings.
      const give = Math.min(
        1.6,
        parts.reduce((sum, a) => sum + a.beat, 0),
      );
      const lean = neck.still ? 0 : tips[0].z - neck.z(1),
        idle = neck.still ? 0 : 1;
      const palm = M()
        .makeTranslation(
          PLUCK.knuckle.x + idle * 0.02 * Math.sin(s * 0.7),
          PLUCK.knuckle.y + 0.03 * give + idle * 0.022 * Math.sin(s * 1.4),
          PLUCK.knuckle.z + 0.3 * lean + idle * 0.02 * Math.sin(s * 0.9 + 1),
        )
        .multiply(
          M().makeRotationFromEuler(
            new T.Euler(
              0.014 * give + idle * 0.008 * Math.sin(s * 1.1),
              idle * 0.008 * Math.sin(s * 0.6 + 2),
              0.03 * lean,
            ),
          ),
        )
        .multiply(
          M().makeTranslation(
            -PLUCK.knuckle.x,
            -PLUCK.knuckle.y,
            -PLUCK.knuckle.z,
          ),
        )
        .multiply(PLUCK.palm);
      const chains = rest.map((c, i) =>
        solve(
          c[0].clone().applyMatrix4(palm),
          tips[i],
          i,
          0,
          i === 0 ? PLUCK.thumbPole : PLUCK.pole,
          0.7,
        ),
      );
      this.place(neck, true, palm, chains, V(31, 1.5, 13.5), V(30, -7, 25));
    }
    // Pose the right hand. Changing between pick and bare fingers is a movement
    // of the same hand, never a cut.
    place(neck, bare, palm, chains, elbow, shoulder) {
      this.right.updateMatrix();
      const frame = MIRROR.clone().multiply(this.right.matrix).multiply(MIRROR),
        inside = frame.clone().invert(),
        toPalm = palm.clone().invert();
      const pose = {
        palm: frame.clone().multiply(palm),
        chains: chains.map((c) => c.map((p) => p.clone().applyMatrix4(toPalm))),
        elbow: elbow.clone().setX(-elbow.x),
        shoulder: shoulder.clone().setX(-shoulder.x),
      };
      const clock = performance.now();
      if (this.bare !== undefined && this.bare !== bare)
        this.change =
          neck?.transport && !neck.still
            ? { from: this.posed, start: clock }
            : null;
      this.bare = bare;
      // Pausing halfway settles the hand rather than freezing it mid-change.
      if (!neck?.transport) this.change = null;
      const u = this.change ? ease((clock - this.change.start) / 420) : 1;
      if (u >= 1) this.change = null;
      else {
        const from = this.change.from,
          a = [V(), new T.Quaternion(), V()],
          b = [V(), new T.Quaternion(), V()];
        from.palm.decompose(...a);
        pose.palm.decompose(...b);
        a[0].lerp(b[0], u).y += 0.5 * Math.sin(Math.PI * u);
        pose.palm.compose(a[0], a[1].slerp(b[1], u), b[2]);
        pose.chains.forEach((c, i) =>
          c.forEach((p, k) => p.lerp(from.chains[i][k], 1 - u)),
        );
        pose.elbow.lerp(from.elbow, 1 - u);
        pose.shoulder.lerp(from.shoulder, 1 - u);
      }
      // How far the view has moved from the pick to the bare fingers.
      this.mix = bare ? u : 1 - u;
      this.holdPick(!bare && u > 0.8);
      if (u >= 1) this.posed = pose;
      const local = inside.clone().multiply(pose.palm);
      this.pick.apply(
        local,
        pose.chains.map((c) => c.map((p) => p.clone().applyMatrix4(local))),
        pose.elbow.clone().applyMatrix4(inside),
        pose.shoulder.clone().applyMatrix4(inside),
      );
    }
    holdPick(on) {
      this.plectrum ||= this.right.getObjectByName("Plectrum");
      if (this.plectrum) this.plectrum.visible = on;
    }
    // Waiting above the first string, or counting in toward it.
    ready(neck, seconds = Infinity) {
      const first = neck.nextRange?.[0] ?? this.low ?? 0;
      const up = neck.nextDir === "u";
      const next = swing(
        up,
        first,
        neck.nextRange?.[1] ?? this.high ?? 5,
        neck.nextSpacing,
      );
      const wind = (Math.abs(next.speed) * next.settle) / 3;
      const u = clamp(1 - seconds / next.settle);
      const z = neck.z(first) - next.sign * wind * (1 - u ** 3);
      this.hold(z, clear(Math.abs(z - neck.z(first))), next.speed * u * u);
    }
    // The forearm turns about its own axis, so the pick swings further than the
    // palm, and the loose wrist lets the pick trail slightly behind the arm.
    hold(z, height, speed) {
      const pull = Math.tanh(speed / 20);
      this.reach = z;
      this.right.rotation.set(
        -0.125 * z + 0.075 * pull,
        0.062 * z,
        -0.1 + 0.025 * Math.abs(pull),
      );
      this.right.position.set(
        23.8 - 0.09 * z + 0.05 * z * z,
        0.083 + height,
        z,
      );
      this.squeeze(0.42 * pull * pull - 0.3 * Math.min(0.4, height), pull);
    }
  }
  return {
    guide,
    drawGuide,
    transitionPlan,
    shadeNear,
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
