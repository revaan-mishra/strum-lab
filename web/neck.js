// The vertices and joint weights are exported from the Blender study.
const V3 = THREE.Vector3,
  v3 = (...x) => new V3(...x);
class HandRig {
  constructor(scene) {
    const T = THREE;
    this.root = new T.Group();
    scene.add(this.root);

    // The picking hand is framed from slightly above and beside the player: the
    // forearm, wrist, hand, pick and sound hole all stay in view.
    this.cam = new T.OrthographicCamera(-5.1, 5.1, 5.1, -5.1, 0.1, 70);
    this.cam.position.set(18.5, 10.5, 8);
    this.cam.up.set(0, 0, -1);
    this.cam.lookAt(25.6, 0.7, 0.7);
    // Bare fingers are seen from the treble side, where thumb and tips all show.
    this.fingerCam = new T.OrthographicCamera(-4.5, 4.5, 4.5, -4.5, 0.1, 70);
    this.fingerCam.position.set(14.5, 10.5, -7.5);
    this.fingerCam.up.set(0, 0, -1);
    this.fingerCam.lookAt(25, 0.8, 0.8);
    // A soft light beside that camera reaches the fingertips under the hand. It
    // is dark for every other view.
    this.fill = new T.DirectionalLight(0xffe9d6, 0);
    this.fill.position.set(12, 5, -9);
    this.fill.target.position.set(25, 0.7, 0.7);
    scene.add(this.fill, this.fill.target);
    this.right = new T.Group();
    scene.add(this.right);
    this.player = new GuitarMotion.Player(this.root, this.right);
    const make = (g, color, x, y, z, parent = scene) => {
      const mesh = new T.Mesh(
        g,
        new T.MeshStandardMaterial({ color, roughness: 0.47 }),
      );
      mesh.position.set(x, y, z);
      parent.add(mesh);
      mesh.receiveShadow = true;
      return mesh;
    };
    // Rounded wooden plates and turned metal details share the instrument coordinate frame.
    const plateShape = (path, depth, bevel) => {
      const geo = new T.ExtrudeGeometry(path, {
        depth,
        bevelEnabled: true,
        bevelSegments: 4,
        bevelSize: bevel,
        bevelThickness: bevel,
        curveSegments: 24,
      });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };
    const cylinder = (r, y, h, x, z, color) => {
      const a = make(new T.CylinderGeometry(r, r, h, 32), color, x, y, z);
      a.material.metalness = 0.55;
      a.material.roughness = 0.27;
      a.castShadow = true;
      return a;
    };
    const outline = new T.Shape();
    outline.moveTo(0, 0);
    outline.bezierCurveTo(0.16, 0.04, 0.63, 0.84, 0.53, 1.14);
    outline.bezierCurveTo(0.41, 1.46, -0.41, 1.46, -0.53, 1.14);
    outline.bezierCurveTo(-0.63, 0.84, -0.16, 0.04, 0, 0);
    const pick = make(
      new T.ExtrudeGeometry(outline, {
        depth: 0.052,
        bevelThickness: 0.014,
        bevelSize: 0.015,
        bevelSegments: 3,
      }),
      0xf1a038,
      0,
      0,
      -0.026,
      this.right,
    );
    pick.name = "Plectrum";
    window.addEventListener("skinready", () => this.repaint?.(), {
      once: true,
    });
    pick.castShadow = true;
    const body = new T.BufferGeometry();
    body.setAttribute(
      "position",
      new T.Float32BufferAttribute(Workshop.body.v, 3),
    );
    body.setIndex(Workshop.body.f);
    body.computeVertexNormals();
    const uv = [];
    for (let i = 0; i < Workshop.body.v.length; i += 3)
      uv.push(Workshop.body.v[i] / 21 + 0.5, Workshop.body.v[i + 2] / 15 + 0.5);
    body.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    const wood = new T.TextureLoader().load(Workshop.wood, () =>
      this.repaint?.(),
    );
    wood.colorSpace = T.SRGBColorSpace;
    wood.anisotropy = 4;
    const shell = make(body, 0xffe4bc, 26.8, -1.77, 0);
    shell.material.dispose();
    shell.material = new T.MeshPhysicalMaterial({
      color: 0xffe4bc,
      map: wood,
      bumpMap: wood,
      bumpScale: 0.012,
      roughness: 0.49,
      clearcoat: 0.31,
      clearcoatRoughness: 0.27,
      side: T.DoubleSide,
    });
    const edge = [];
    for (let i = 0; i < Workshop.body.v.length; i += 3) {
      const [x, y, z] = Workshop.body.v.slice(i, i + 3);
      if (y > 1.584 && Math.hypot(x + 3, z) > 2.6) edge.push(v3(x, -0.172, z));
    }
    if (edge.length >= 144) {
      const line = new T.CatmullRomCurve3(edge.slice(0, 144), true);
      if (line.getLength() < 80)
        make(
          new T.TubeGeometry(line, 300, 0.047, 8, true),
          0xffdfaa,
          26.8,
          0,
          0,
        );
    }
    this.wires = [];
    const inlay = make(
      new T.CylinderGeometry(1.85, 1.85, 0.08, 96),
      0x110905,
      23.8,
      -0.29,
      0,
    );

    make(new T.CylinderGeometry(2.3, 2.3, 0.05, 80), 0x120b08, 23.8, -0.55, 0);
    for (const [r, c, t] of [
      [1.97, 0x26140c, 0.038],
      [2.04, 0xfce5a8, 0.02],
      [2.13, 0x341708, 0.054],
      [2.22, 0xfce1ae, 0.026],
      [2.31, 0x311713, 0.018],
    ]) {
      const ring = make(new T.TorusGeometry(r, t, 8, 128), c, 23.8, -0.165, 0);
      ring.rotation.x = Math.PI / 2;
    }
    const bridge = new T.Shape();
    bridge.moveTo(-0.6, -2.26);
    bridge.bezierCurveTo(-0.73, -1, -0.74, 1, -0.6, 2.26);
    bridge.lineTo(0.12, 2.26);
    bridge.bezierCurveTo(0.18, 0.85, 1.1, 1.12, 1.06, 0);
    bridge.bezierCurveTo(1.1, -1.12, 0.18, -0.85, 0.12, -2.26);
    bridge.closePath();
    const ebony = make(
      plateShape(bridge, 0.19, 0.052),
      0x331f17,
      30.38,
      -0.19,
      0,
    );
    ebony.castShadow = true;
    for (const z of [-1.85, 1.85])
      cylinder(0.06, 0.055, 0.012, 30.14, z, 0xffe8b4);
    const saddle = new T.Shape();
    saddle.moveTo(-0.095, -1.29);
    saddle.quadraticCurveTo(-0.095, -1.34, -0.045, -1.34);
    saddle.lineTo(0.045, -1.34);
    saddle.quadraticCurveTo(0.095, -1.34, 0.095, -1.29);
    saddle.lineTo(0.095, 1.29);
    saddle.quadraticCurveTo(0.095, 1.34, 0.045, 1.34);
    saddle.lineTo(-0.045, 1.34);
    saddle.quadraticCurveTo(-0.095, 1.34, -0.095, 1.29);
    saddle.closePath();
    const bone = make(plateShape(saddle, 0.121, 0.018), 0xf5e7c3, 30, -0.03, 0);
    bone.rotation.y = 0.047;
    for (let i = 0; i < 6; i++) {
      const z = (2.5 - i) * 0.41;
      const gauge = 0.026 - i * 0.003;
      const pin = make(
        new T.SphereGeometry(0.092, 16, 10),
        0xeee2c9,
        30.67,
        0.016,
        z,
      );
      pin.scale.y = 0.67;
      make(new T.SphereGeometry(0.032, 12, 8), 0x31231b, 30.67, 0.07, z);
      const string = [
        v3(0, 0.135, z),
        v3(30 - 0.047 * z, 0.135, z),
        v3(30.6, 0.055, z),
      ];
      const s = make(
        new T.TubeGeometry(
          new T.LineCurve3(string[0], string[1]),
          90,
          gauge,
          10,
        ),
        i < 3 ? 0xdba558 : 0xeee9dc,
        0,
        0,
        0,
      );
      const tail = new T.Mesh(
        new T.TubeGeometry(
          new T.LineCurve3(string[1], string[2]),
          1,
          gauge,
          10,
        ),
        s.material,
      );
      tail.castShadow = true;
      scene.add(tail);
      s.material.metalness = 0.39;
      s.castShadow = true;
      s.name = "wire" + i;
      this.wires.push(this.wire(s, gauge));
    }
    const guard = new T.Shape();
    guard.moveTo(21, -2.7);
    guard.bezierCurveTo(26, -2.4, 26, -0.35, 28.2, -1.6);
    guard.bezierCurveTo(29.7, -3.6, 28.1, -5.25, 25.6, -5.13);
    guard.bezierCurveTo(23.7, -5.04, 21.4, -4.24, 21, -2.7);
    guard.closePath();
    const plate = make(new T.ShapeGeometry(guard), 0x21110d, 0, -0.135, 0);
    plate.rotation.x = Math.PI / 2;
    plate.material.side = T.DoubleSide;
    const before = scene.children.length;
    const crown = new T.Shape();
    crown.moveTo(-0.05, -1.32);
    crown.bezierCurveTo(-0.56, -1.32, -0.35, -1.52, -1, -1.51);
    crown.lineTo(-4.55, -1.64);
    crown.bezierCurveTo(-4.99, -1.66, -5.03, -1.38, -4.91, -0.96);
    crown.bezierCurveTo(-4.68, -0.36, -5.18, -0.2, -5.18, 0);
    crown.bezierCurveTo(-5.18, 0.2, -4.68, 0.36, -4.91, 0.96);
    crown.bezierCurveTo(-5.03, 1.38, -4.99, 1.66, -4.55, 1.64);
    crown.lineTo(-1, 1.51);
    crown.bezierCurveTo(-0.35, 1.52, -0.56, 1.32, -0.05, 1.32);
    crown.closePath();
    const head = make(plateShape(crown, 0.39, 0.065), 0x603620, 0, -0.54, 0);
    head.material.map = wood;
    head.material.map.wrapS = head.material.map.wrapT = T.RepeatWrapping;
    const veneer = make(plateShape(crown, 0.05, 0.018), 0x805541, 0, -0.102, 0);
    veneer.material.map = wood;
    veneer.material.roughness = 0.39;
    const headUV = veneer.geometry.attributes.uv;
    for (let i = 0; i < headUV.count; i++)
      headUV.setXY(
        i,
        0.5 + headUV.getX(i) * 0.065,
        0.5 + headUV.getY(i) * 0.084,
      );
    const diamond = new T.Shape();
    diamond.moveTo(-0.43, 0);
    diamond.lineTo(0, 0.205);
    diamond.lineTo(0.43, 0);
    diamond.lineTo(0, -0.205);
    diamond.closePath();
    make(plateShape(diamond, 0.009, 0.004), 0xffdf9f, -4.32, -0.031, 0);
    for (const x of [-0.74, -3.83])
      cylinder(0.061, -0.02, 0.016, x, 0, 0xfad4a0);
    for (const z of [-1, 1]) {
      const border = new T.CatmullRomCurve3([
        v3(-0.36, -0.036, z * 1.25),
        v3(-1, -0.035, z * 1.4),
        v3(-4.46, -0.035, z * 1.53),
        v3(-4.8, -0.035, z * 1.4),
        v3(-4.78, -0.035, z * 0.72),
      ]);
      make(new T.TubeGeometry(border, 45, 0.014, 6, false), 0xd6ac74, 0, 0, 0);
    }
    for (let i = 0; i < 6; i++) {
      const x = -1 - Math.min(i, 5 - i) * 1.48,
        z = i < 3 ? 1 : -1;
      make(
        new T.CylinderGeometry(0.169, 0.169, 0.34, 24),
        0xb89359,
        x,
        0.07,
        z,
      );
      const shaft = make(
        new T.CylinderGeometry(0.087, 0.087, 0.87, 24),
        0xc5a16b,
        x,
        -0.26,
        z * 1.77,
      );
      shaft.rotation.x = Math.PI / 2;
      shaft.material.metalness = 0.62;
      const key = make(
        new T.SphereGeometry(1, 32, 16),
        0xedd8af,
        x,
        -0.26,
        z * 2.13,
      );
      key.scale.set(0.39, 0.155, 0.24);
      key.rotation.z = 0.22;
      key.material.roughness = 0.31;
      for (let j = 0; j < 3; j++) {
        const winding = make(
          new T.TorusGeometry(0.187, 0.018, 0.0 + 7, 32),
          0xd5b67e,
          x,
          0.049 + j * 0.04,
          z,
        );
        winding.rotation.x = Math.PI / 2;
      }
      const washer = make(
        new T.CylinderGeometry(0.275, 0.275, 0.05, 32),
        0xd5bf93,
        x,
        -0.032,
        z,
      );
      washer.material.metalness = 0.68;
      make(
        new T.CylinderGeometry(0.11, 0.11, 0.036, 24),
        0x625038,
        x,
        0.253,
        z,
      );
      const a = v3(0, 0.13, (2.5 - i) * 0.41),
        b = v3(x, 0.14, z),
        d = b.clone().sub(a);
      const s = make(
        new T.CylinderGeometry(0.02, 0.02, d.length(), 8),
        0xe5c687,
        ...a.lerp(b, 0.5).toArray(),
      );
      s.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize());
    }
    // One group, so a capo can push the headstock back.
    this.headstock = new T.Group();
    for (const part of scene.children.slice(before)) this.headstock.add(part);
    scene.add(this.headstock);
  }
  // A sounding string swings between the fret and the bridge, too fast to follow,
  // and a bent string is carried sideways by the finger.
  wire(mesh, gauge) {
    const T = THREE,
      state = {
        swing: { value: new T.Vector2() },
        stop: { value: 0 },
        push: { value: 0 },
        fat: { value: 0 },
      };
    mesh.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, state);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec2 swing;uniform float stop;uniform float push;uniform float fat;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float along=clamp((position.x-stop)/(30.0-stop),0.0,1.0);
          transformed+=normal*fat;
          transformed.zy+=swing*sin(3.14159*along);
          transformed.z+=push*(position.x<stop?position.x/max(stop,.01):1.0-along);`,
        );
    };
    mesh.material.customProgramCacheKey = () => "wire";
    return {
      ...state,
      gauge,
      struck: -Infinity,
      power: 0,
      material: mesh.material,
      color: mesh.material.color.getHex(),
    };
  }
  ring(neck) {
    const clock = performance.now();
    if (neck.strokeTime && neck.hitRange && this.heard !== neck.strokeTime) {
      // The stroke time is recomputed each frame, so allow for rounding.
      if (!(Math.abs(neck.strokeTime - this.heard) < 12)) {
        const [first] = neck.hitRange;
        for (const s of neck.hitStrings || []) {
          const w = this.wires[s];
          w.struck =
            neck.strokeTime +
            Math.abs(s - first) * (neck.strikeSpacing || 0) * 1000;
          w.power = neck.dir === "x" ? 0.25 : 1;
        }
      }
      this.heard = neck.strokeTime;
    }
    this.wires.forEach((w, s) => {
      // The string being played glows gold, the one to pick next glows green.
      const lit = neck.cue?.now.includes(s)
        ? 0xffb838
        : neck.cue?.next.includes(s)
          ? 0x35d692
          : 0;
      if (w.lit !== lit) {
        w.lit = lit;
        w.material.color.setHex(lit || w.color);
        w.material.emissive.setHex(lit);
        w.material.emissiveIntensity = 1.3;
        w.fat.value = lit ? 0.028 : 0;
      }
      const note = neck.last?.notes.find((n) => n.s === s);
      w.stop.value = note?.f ? neck.x(note.f) : 0;
      const age = (clock - w.struck) / 1000;
      const size =
        neck.still || !neck.strokeTime || age < 0 || age > 2.5
          ? 0
          : w.power * (0.03 + w.gauge) * Math.exp(-age * (1.7 + 0.35 * s));
      // A string that was never played has no age, and must simply stay straight.
      const phase = size ? age * (151 + 23 * s) : 0;
      w.swing.value.set(size * Math.sin(phase), 0.5 * size * Math.cos(phase));
      w.push.value =
        note?.f && neck.last.notes.length === 1 && !neck.still
          ? this.player.push || 0
          : 0;
    });
  }
  pose(neck, e) {
    this.player.prepare(neck, e);
    this.started = performance.now();
    neck.renderer.domElement.dataset.grip = this.player.to ? e.name : "diagram";
    this.duration = 260;
  }
  animate(neck, age) {
    this.root.visible = !!(neck.hands && this.player.to);
    this.right.visible = neck.hands;
    const time =
      neck.still || !this.player.now
        ? 1
        : (performance.now() - this.started) / this.duration;
    this.ring(neck);
    const life = this.player.live(neck, performance.now());
    this.player.move(neck.still ? 1 : (this.phase ?? time), life);
    this.player.neck = neck;
    if (neck.fingers) this.player.pluck(neck, performance.now());
    else if (neck.strokeTime && !neck.still) this.player.strike(neck, age);
    else this.player.ready(neck, neck.still ? undefined : neck.countIn);
  }
  // The inset camera travels with the hand when it swaps the pick for fingers.
  insetView(mix) {
    if (!mix || mix === 1) return mix ? this.fingerCam : this.cam;
    const c = (this.between ||= this.cam.clone());
    c.position.lerpVectors(this.cam.position, this.fingerCam.position, mix);
    c.quaternion.slerpQuaternions(
      this.cam.quaternion,
      this.fingerCam.quaternion,
      mix,
    );
    c.top = c.right = this.cam.top + (this.fingerCam.top - this.cam.top) * mix;
    c.bottom = c.left = -c.top;
    c.updateProjectionMatrix();
    return c;
  }
  // String names where the strings enter the close-up, lit like the strings.
  label(neck, view, x, y, size) {
    const shown = neck.cues && size > 170;
    this.names ||= Array.from({ length: 6 }, () => {
      const el = document.createElement("span");
      el.className = "stringName";
      el.setAttribute("aria-hidden", "true");
      neck.layer.append(el);
      return el;
    });
    const letters = neck.last?.stringNames || [..."EADGBe"];
    const stamp = [
      shown,
      x,
      y,
      size,
      view.position.x.toFixed(2),
      letters,
    ].join();
    const moved = stamp !== this.nameStamp;
    this.nameStamp = stamp;
    this.names.forEach((el, s) => {
      const kind = neck.cue?.now.includes(s)
        ? " now"
        : neck.cue?.next.includes(s)
          ? " next"
          : neck.cue?.skip.includes(s)
            ? " skip"
            : "";
      if (el.className !== "stringName" + kind)
        el.className = "stringName" + kind;
      if (moved) el.hidden = !shown;
    });
    if (!moved || !shown) return;
    view.updateMatrixWorld();
    const spots = this.names.map((_, s) => {
      const p = v3();
      for (let at = 8; at < 29; at += 0.05)
        if (p.set(at, 0.16, neck.z(s)).project(view).x > -0.9) break;
      return [x + (size * (1 + p.x)) / 2, y + (size * (1 - p.y)) / 2];
    });
    // Close strings get letters spread a little wider, so each stays readable.
    const gap = Math.max(13.5, (spots[0][1] - spots[5][1]) / 5),
      middle = (spots[0][1] + spots[5][1]) / 2;
    this.names.forEach((el, s) => {
      el.textContent = letters[s];
      el.style.left = spots[s][0] + "px";
      el.style.top = middle + (2.5 - s) * gap + "px";
    });
  }
  draw(neck, w, h) {
    if (!neck.hands || neck.full) {
      if (this.names && this.nameStamp) {
        this.nameStamp = "";
        for (const el of this.names) el.hidden = true;
      }
      return;
    }
    const r = neck.renderer,
      size = Math.floor(Math.min(h * 0.91, w * 0.248)),
      x = w - size - 9,
      y = Math.floor((h - size) / 2);
    r.setScissorTest(true);
    r.setScissor(x, y, size, size);
    r.setViewport(x, y, size, size);
    const mix = this.player.mix ?? 0;
    this.fill.intensity = 0.95 * mix;
    const view = this.insetView(mix);
    r.render(neck.scene, view);
    this.label(neck, view, x, h - y - size, size);
    this.fill.intensity = 0;
    r.setScissorTest(false);
    r.setViewport(0, 0, w, h);
  }
}
class LiveNeck {
  constructor() {
    const T = THREE,
      c = element("neck"),
      layer = element("floating");
    this.markers = [];

    this.tags = [];
    this.layer = layer;
    this.cueLayer = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    this.cueLayer.setAttribute("class", "noteCues");
    this.cueLayer.setAttribute("aria-hidden", "true");
    layer.append(this.cueLayer);
    this.cues = true;
    this.dirty = true;
    this.yaw = -0.045;
    this.tilt = 0.32;
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(30, 2, 0.1, 150);
    this.renderer = new T.WebGLRenderer({
      canvas: c,
      alpha: true,
      antialias: true,
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    const scene = this.scene;
    // A small procedural photo studio feeds image-based lighting, so wood, brass,
    // skin and lacquer pick up soft reflections instead of flat directional light.
    {
      const studio = new T.Scene(),
        wall = (c, w, h, x, y, z, rx = 0, ry = 0, power = 1) => {
          const m = new T.Mesh(
            new T.PlaneGeometry(w, h),
            new T.MeshBasicMaterial({
              color: new T.Color(c).multiplyScalar(power * 0.55),
              side: T.DoubleSide,
              toneMapped: false,
            }),
          );
          m.position.set(x, y, z);
          m.rotation.set(rx, ry, 0);
          studio.add(m);
        };
      const room = new T.Mesh(
        new T.BoxGeometry(40, 24, 40),
        new T.MeshBasicMaterial({ color: 0x2a2623, side: T.BackSide }),
      );
      studio.add(room);
      wall(0xfff1de, 16, 9, 0, 11.6, 0, Math.PI / 2, 0, 4.2); // overhead softbox
      wall(0xffe2c2, 8, 12, 19, 3, -4, 0, -Math.PI / 2, 3.2); // warm key
      wall(0xdfe8ff, 10, 8, -17, 4, 12, 0, Math.PI / 2.6, 1.7); // cool fill
      wall(0xffffff, 22, 2.2, 0, 8, -19, 0, 0, 1.4); // rim strip
      const pmrem = new T.PMREMGenerator(this.renderer);
      scene.environment = pmrem.fromScene(studio, 0.04).texture;
      pmrem.dispose();
      room.geometry.dispose();
    }
    const mat = (color, metalness = 0.1, roughness = 0.45) =>
      new T.MeshStandardMaterial({ color, metalness, roughness });
    const mesh = (geo, material, x, y, z) => {
      const m = new T.Mesh(geo, material);
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    };
    const metal = mat(0xece7df, 0.38, 0.32),
      ivory = mat(0xffedd4),
      walnut = mat(0x553229);
    const tex = document.createElement("canvas");
    tex.width = 2048;
    tex.height = 256;
    const g = tex.getContext("2d");
    g.fillStyle = "#37221b";
    g.fillRect(0, 0, 2048, 256);
    let rand = 12;
    const rnd = () => (rand = (rand * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2300; i++) {
      const y = rnd() * 257,
        x = rnd() * 2150 - 500;
      g.strokeStyle = rnd() > 0.4 ? "#1d0e0b30" : "#e8ac7013";
      g.lineWidth = 0.2 + rnd() * 1.7;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + 220, y + 3, x + 340, y - 3, x + 800, y + rnd() * 3);
      g.stroke();
    }
    const wood = mat(0xffffff, 0, 0.72);
    wood.map = new T.CanvasTexture(tex);
    wood.map.colorSpace = T.SRGBColorSpace;
    wood.map.anisotropy = 8;
    wood.bumpMap = wood.map;
    wood.bumpScale = 0.008;
    this.x = (f) => 30 * (1 - 2 ** (-f / 12));
    this.z = (i) => (2.5 - i) * 0.41;
    const extrudeAcrossNeck = (shape, length, bevel = 0) => {
      const geometry = new T.ExtrudeGeometry(shape, {
        depth: length,
        bevelEnabled: bevel > 0,
        bevelSegments: 3,
        bevelSize: bevel,
        bevelThickness: bevel,
        curveSegments: 18,
      });
      geometry.rotateY(Math.PI / 2);
      return geometry;
    };
    const neckEnd = this.x(20);
    const profile = new T.Shape();
    profile.moveTo(-1.315, -0.18);
    profile.bezierCurveTo(-1.29, -0.88, 1.29, -0.88, 1.315, -0.18);
    profile.closePath();
    mesh(extrudeAcrossNeck(profile, neckEnd + 0.025), walnut, 0, 0, 0);
    const maple = mat(0xc79867, 0, 0.52);
    maple.map = wood.map;
    for (const z of [-1, 1]) {
      mesh(
        new T.BoxGeometry(neckEnd + 0.04, 0.047, 0.02),
        ivory,
        neckEnd / 2 - 0.005,
        -0.139,
        z * 1.331,
      );
      mesh(
        new T.BoxGeometry(neckEnd + 0.035, 0.015, 0.014),
        maple,
        neckEnd / 2 - 0.005,
        -0.172,
        z * 1.332,
      );
    }
    const board = new T.Shape();
    board.moveTo(-1.324, -0.18);
    board.lineTo(-1.324, -0.016);
    board.quadraticCurveTo(0, 0.016, 1.324, -0.016);
    board.lineTo(1.324, -0.18);
    board.closePath();
    const fingerboard = (start, end) => {
      const geometry = extrudeAcrossNeck(board, end - start, 0.015);
      const { position, uv } = geometry.attributes;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(
          i,
          (position.getX(i) + start) / this.x(24),
          0.5 + position.getZ(i) / 2.69,
        );
      return mesh(geometry, wood, start, -0.015, 0);
    };
    fingerboard(-0.22, neckEnd + 0.15);
    const nut = new T.Shape();
    nut.moveTo(-1.323, -0.172);
    nut.lineTo(-1.323, 0.128);
    for (let i = 0; i < 6; i++) {
      const z = -this.z(i);
      const halfSlot = 0.038 - i * 0.003;
      const seat = 0.105 + i * 0.003;
      nut.lineTo(z - halfSlot, 0.148);
      nut.lineTo(z - halfSlot, seat + 0.016);
      nut.quadraticCurveTo(z, seat - 0.014, z + halfSlot, seat + 0.016);
      nut.lineTo(z + halfSlot, 0.148);
    }
    nut.lineTo(1.323, 0.128);
    nut.lineTo(1.323, -0.172);
    nut.closePath();
    this.nut = mesh(extrudeAcrossNeck(nut, 0.162, 0.011), ivory, -0.162, 0, 0);

    const fretProfile = [
      [0, -1.335],
      [0.012, -1.335],
      [0.025, -1.315],
      [0.031, -1.27],
      [0.033, -1.19],
      [0.033, 1.19],
      [0.031, 1.27],
      [0.025, 1.315],
      [0.012, 1.335],
      [0, 1.335],
    ].map(([radius, z]) => new T.Vector2(radius, z));
    const fretGeometry = new T.LatheGeometry(fretProfile, 14);
    fretGeometry.rotateX(Math.PI / 2);
    const { position } = fretGeometry.attributes;
    for (let i = 0; i < position.count; i++)
      position.setY(
        i,
        position.getY(i) - 0.016 * (position.getZ(i) / 1.335) ** 2,
      );
    fretGeometry.computeVertexNormals();
    const crownFret = (fret) =>
      mesh(fretGeometry, metal, this.x(fret), 0.015, 0);
    const pearl = mat(0xe8d7b1, 0.22, 0.24);
    const sideDot = new T.SphereGeometry(0.028, 12, 8);
    const faceDot = new T.CylinderGeometry(0.078, 0.078, 0.008, 24);
    const tag = (text, x, y, z, cls = "") => {
      const el = document.createElement("span");
      el.className = "tag3 " + cls;
      el.textContent = text;
      layer.append(el);
      const rec = { el, pt: new T.Vector3(x, y, z) };
      this.tags.push(rec);
      return rec;
    };
    for (let f = 1; f <= 20; f++) {
      let x = this.x(f),
        mid = (x + this.x(f - 1)) / 2;
      crownFret(f);
      let number = tag(f, mid, 0, 1.62);
      number.fret = f;
    }

    this.capoTag = tag("", -0.27, 0, 1.62, "capoTag");
    // A capo is the new end of the strings: frets count from it, as tab does. The
    // guitar keeps its proportions, so the nut and headstock sit further back.
    this.setCapo = (capo = 0) => {
      if (capo === this.capo) return;
      this.capo = capo;
      this.capoTag.el.hidden = !capo;
      this.capoTag.el.textContent = "Capo " + capo;
      const back = 30 * (2 ** (capo / 12) - 1);
      this.back = back;
      this.rig.headstock.position.x = -back;
      this.nut.position.x = -0.162 - back;
      if (this.capoParts) {
        scene.remove(this.capoParts);
        this.capoParts.traverse((part) => {
          if (part.userData.own) part.geometry.dispose();
        });
      }
      const parts = (this.capoParts = new T.Group());
      scene.add(parts);
      const place = (geometry, material, x, y, z, own = false) => {
        const part = new T.Mesh(geometry, material);
        part.position.set(x, y, z);
        part.userData.own = own;
        part.castShadow = part.receiveShadow = true;
        parts.add(part);
        return part;
      };
      for (const f of [3, 5, 7, 9, 12, 15, 17, 19]) {
        const mid = (this.x(f - capo) + this.x(f - capo - 1)) / 2;
        for (const z of f === 12 ? [-0.79, 0.79] : [0])
          place(faceDot, pearl, mid, 0.005 - 0.011 * z * z, z);
        for (const side of [-1, 1])
          for (const x of f === 12 ? [mid - 0.11, mid + 0.11] : [mid])
            place(sideDot, pearl, x, -0.135, side * 1.326);
      }
      if (!capo) return;
      place(extrudeAcrossNeck(profile, back + 0.03), walnut, -back, 0, 0, true);
      const strip = extrudeAcrossNeck(board, back + 0.06, 0.015);
      const { position: at, uv } = strip.attributes;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, at.getX(i) / this.x(24), 0.5 + at.getZ(i) / 2.69);
      place(strip, wood, -back - 0.02, -0.0149, 0, true);
      for (const side of [-1, 1])
        place(
          new T.BoxGeometry(back, 0.047, 0.02),
          ivory,
          -back / 2,
          -0.139,
          side * 1.331,
          true,
        );
      for (let f = 0; f < capo; f++)
        place(fretGeometry, metal, this.x(-f), 0.015, 0);
      for (let s = 0; s < 6; s++) {
        const wire = place(
          new T.CylinderGeometry(0.026 - s * 0.003, 0.026 - s * 0.003, back, 8),
          s < 3 ? bronze : steel,
          -back / 2,
          0.13,
          this.z(s),
          true,
        );
        wire.rotation.z = Math.PI / 2;
      }
      // The capo: a padded bar right behind its fret, with the clamp arm at the side.
      const bar = place(
        new T.CapsuleGeometry(0.17, 2.75, 8, 20),
        grip,
        -0.27,
        0.3,
        0,
        true,
      );
      bar.rotation.x = Math.PI / 2;
      const rail = place(
        new T.CapsuleGeometry(0.085, 2.7, 6, 14),
        chrome,
        -0.27,
        0.45,
        0,
        true,
      );
      rail.rotation.x = Math.PI / 2;
      const arm = place(
        new T.CapsuleGeometry(0.12, 0.85, 6, 14),
        grip,
        -0.27,
        -0.12,
        -1.56,
        true,
      );
      arm.rotation.x = 0.12;
    };
    const bronze = mat(0xdba558, 0.39),
      steel = mat(0xeee9dc, 0.39),
      grip = mat(0x1d2326, 0.25, 0.42),
      chrome = mat(0xc9d2d6, 0.75, 0.24);

    this.orbs = [];

    for (let i = 0; i < 6; i++) {
      let dot = mesh(
        new T.SphereGeometry(0.188, 32, 20),
        new T.MeshStandardMaterial({
          color: 0xffc368,
          emissive: 0x8b5016,
          roughness: 0.24,
        }),
        0,
        0.21,
        this.z(i),
      );
      this.orbs.push({
        dot,

        from: 0,
        to: 0,
      });
    }
    scene.add(new T.HemisphereLight(0xfff3e5, 0x727888, 0.5));
    for (const [x, y, z, tint, power] of [
      [2, 6, 7, 0xf5f6ff, 0.58],
      [9, 3, -8, 0xffe8cf, 0.72],
    ]) {
      let light = new T.DirectionalLight(tint, power);
      light.position.set(x, y, z);
      scene.add(light);
    }
    this.extension = new T.Group();
    scene.add(this.extension);
    this.extension.add(fingerboard(neckEnd + 0.18, this.x(24) + 0.09));
    for (let f = 21; f <= 24; f++) {
      this.extension.add(crownFret(f));
      if (f === 21 || f === 24)
        for (const z of f === 24 ? [-0.79, 0.79] : [0])
          this.extension.add(
            mesh(
              faceDot,
              pearl,
              (this.x(f) + this.x(f - 1)) / 2,
              0.005 - 0.011 * z * z,
              z,
            ),
          );
      tag(f, (this.x(f) + this.x(f - 1)) / 2, 0, 1.62).fret = f;
    }
    this.rig = new HandRig(scene);
    this.rig.repaint = () => {
      this.dirty = true;
      this.render();
    };
    this.setCapo(0);
    // Everything a hand comes close to is darkened by it.
    {
      const seen = new Set();
      scene.traverse((o) => {
        const m = o.isMesh && !o.isSkinnedMesh && o.material;
        if (!m?.isMeshStandardMaterial || seen.has(m)) return;
        if (/^wire/.test(o.name) || this.rig.right.getObjectById(o.id)) return;
        if (this.rig.root.getObjectById(o.id)) return;
        seen.add(m);
        o.updateWorldMatrix(true, false);
        const box = new T.Box3().setFromObject(o);
        GuitarMotion.shadeNear(m, box.max.x > 20.6 ? 1 : 0);
      });
    }
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    for (const x of scene.children) if (x.isMesh) x.receiveShadow = true;
    const sun = new T.DirectionalLight(0xfff0dc, 1.8);
    sun.position.set(8, 18, -6);
    sun.target.position.set(14, 0, 0);
    scene.add(sun, sun.target);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, {
      left: -21,
      right: 21,
      top: 12,
      bottom: -12,
      far: 60,
    });
    sun.shadow.mapSize.set(4096, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.005;
    sun.shadow.radius = 2;
    this.front = false;
    this.zoom = 1;
    this.hands = true;
    this.left = 0;
    this.right = this.x(6);
    this.start = 0;
    this.end = 6;
    this.observer = new ResizeObserver(() => {
      this.dirty = true;
      this.render();
    });
    this.observer.observe(c);
    let drag = null;
    c.onpointerdown = (ev) => {
      c.setPointerCapture(ev.pointerId);
      drag = [ev.clientX, ev.clientY, this.yaw, this.tilt];
    };
    c.onpointermove = (ev) => {
      if (!drag) return;
      this.onRotate?.();
      this.yaw = Music.clamp(
        drag[2] - (ev.clientX - drag[0]) * 0.005,
        -0.61,
        0.61,
      );
      this.tilt = Music.clamp(
        drag[3] + (ev.clientY - drag[1]) * 0.006,
        0,
        0.95,
      );
      this.dirty = true;
      if (!this.dragFrame)
        this.dragFrame = requestAnimationFrame(() => {
          this.dragFrame = 0;
          this.render();
        });
    };
    c.onpointercancel = () => (drag = null);
    c.onpointerup = (ev) => {
      if (drag && Math.hypot(ev.clientX - drag[0], ev.clientY - drag[1]) < 6) {
        const rect = c.getBoundingClientRect(),
          cast = new T.Raycaster(),
          hit = new T.Vector3();
        cast.setFromCamera(
          new T.Vector2(
            (((ev.clientX - rect.left) / rect.width) * 2 - 1) *
              (c.parentElement.classList.contains("reverse") ? -1 : 1),
            1 - (2 * (ev.clientY - rect.top)) / rect.height,
          ),
          this.cam,
        );
        if (
          cast.ray.intersectPlane(
            new T.Plane(new T.Vector3(0, 1, 0), -0.13),
            hit,
          ) &&
          Math.abs(hit.z) < 1.33
        ) {
          const i = Music.clamp(Math.round(2.5 - hit.z / 0.41), 0, 5);
          this.onTap?.(i);
        }
      }
      drag = null;
    };
  }
  drawCues(w, h, cam) {
    const svg = this.cueLayer;
    svg.style.display = this.cues ? "block" : "none";
    if (!this.cues) return;
    const stamp = [
      w,
      h,
      this.yaw,
      this.tilt,
      this.front,
      this.full,
      this.zoom,
      this.hands,
      this.viewL.toFixed(2),
      this.viewR.toFixed(2),
    ].join("/");
    if (
      stamp === this.cueStamp &&
      this.cueEvent === this.last &&
      this.cueGoal === this.goal
    )
      return;
    this.cueStamp = stamp;
    this.cueEvent = this.last;
    this.cueGoal = this.goal;
    this.rings = [];
    svg.replaceChildren();
    const add = (tag, attrs, text) => {
      const el = document.createElementNS(svg.namespaceURI, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      if (text) el.textContent = text;
      svg.append(el);
      return el;
    };
    const right =
      w - (this.hands && !this.full ? Math.min(h * 0.91, w * 0.248) + 16 : 0);
    const size = this.full ? 4 : w < 600 ? 7.5 : 11;
    const place = (event) => {
      const guide = GuitarMotion.guide(event);
      return event.notes.map((n) => {
        const p = v3(
          n.f ? GuitarMotion.fretX(this, event, n) : this.viewL - 0.24,
          0.165,
          this.z(n.s),
        ).project(cam);
        const x = ((1 + p.x) * w) / 2,
          y = ((1 - p.y) * h) / 2;
        return {
          key: n.s + ":" + n.f,
          s: n.s,
          x,
          y,
          finger: guide[n.s].finger,
          open: n.f === 0,
          side: x <= 6 ? -1 : x >= right - 6 ? 1 : 0,
          seen: x > 6 && x < right - 6 && y > 6 && y < h - 6,
        };
      });
    };
    const label = (p, fill) =>
      p.finger &&
      !this.full &&
      add(
        "text",
        {
          x: p.x,
          y: p.y + 0.5,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-size": w < 600 ? 10 : 14,
          fill,
          "font-weight": 700,
        },
        String(p.finger),
      );
    const now = place(this.last),
      next = this.goal ? place(this.goal) : [];
    const used = new Set([...now, ...next].map((p) => p.key));
    // One code, shared with the score below: solid gold is now, a green ring is next.
    for (const event of this.phrase || [])
      for (const p of place(event)) {
        if (!p.seen || p.open || used.has(p.key)) continue;
        used.add(p.key);
        add("circle", {
          cx: p.x,
          cy: p.y,
          r: size * 0.42,
          fill: "#f3e6cf",
          opacity: 0.42,
        });
      }
    const held = new Set(now.map((p) => p.key));
    for (const p of next) {
      // Open strings need no finger, so they are only marked when nothing else is.
      if (!p.seen || (p.open && next.length > 1)) continue;
      const stays = held.has(p.key);
      add("circle", {
        cx: p.x,
        cy: p.y,
        r: stays ? size + 4 : p.open ? size * 0.6 : size - 1,
        fill: stays ? "none" : "#10251ad0",
        stroke: "#7ee2b1",
        "stroke-width": this.full ? 1.5 : 2.5,
        class: "nextCue",
      });
      if (!stays) label(p, "#b9f7d8");
      this.rings.push(
        add("circle", {
          cx: p.x,
          cy: p.y,
          r: size * 3,
          fill: "none",
          stroke: "#7ee2b1",
          "stroke-width": 2,
          opacity: 0,
        }),
      );
    }
    const away = next.filter((p) => p.side && !p.open);
    if (away.length && !next.some((p) => p.seen && !p.open) && !this.full) {
      // The next notes are outside the picture: point the way.
      const side = away[0].side,
        x = side < 0 ? 20 : right - 20;
      add("path", {
        d: `M${x - side * 6} ${h / 2 - 12}l${side * 12} 12l${-side * 12} 12`,
        fill: "none",
        stroke: "#7ee2b1",
        "stroke-width": 4,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
    }
    for (const p of now) {
      if (!p.seen) continue;
      add("circle", {
        cx: p.x,
        cy: p.y,
        r: p.open ? size * 0.55 : size,
        fill: p.open ? "#10130e" : "#ffc45e",
        stroke: p.open ? "#ffc45e" : "#2b1b0c",
        "stroke-width": p.open ? 2.2 : 1.4,
        class: "nowCue",
      });
      if (!p.open) label(p, "#201204");
    }
    this.approach(this.near || 0, true);
  }
  // What to outline: the next change, and the notes of this bar as faint dots.
  aim(goal, phrase) {
    this.goal = goal;
    this.phrase = phrase;
    this.near = 0;
  }
  approach(amount, force = false) {
    const near = Math.max(0, Math.min(1, amount));
    if (near === this.near && !force) return;
    this.near = near;
    const size = this.full ? 4 : this.w < 600 ? 7.5 : 11;
    for (const ring of this.rings || []) {
      ring.setAttribute("r", (size * (3 - 2 * near)).toFixed(1));
      ring.setAttribute("opacity", near ? (0.25 + 0.75 * near).toFixed(2) : 0);
    }
  }
  set(event, next, defer = false) {
    if (this.next !== next) this.cueEvent = null;
    this.next = next;
    const ns = event.notes.filter((n) => n.f > 0).map((n) => n.f);
    let end = Math.max(...ns, 0),
      start = Math.min(...ns, 24);
    if (event.frame) [this.start, this.end] = event.frame;
    else {
      this.start = end <= 6 ? 0 : Math.max(0, Math.min(start - 2, end - 5));
      this.end = Math.min(24, Math.max(this.start + 6, end + 1));
    }
    this.extension.visible = this.end > 20;
    this.left = this.x(this.start);
    this.right = this.x(this.end);
    this.startTime = performance.now();
    this.orbs.forEach((rec, i) => {
      const current = event.notes.find((n) => n.s === i);
      rec.fretted = !!current?.f;
      if (rec.fretted)
        rec.dot.position.x = GuitarMotion.fretX(this, event, current);
    });
    if (this.last !== event) {
      if (this.prepared !== event) {
        this.rig.phase = null;
        this.rig.pose(this, event);
      } else {
        this.rig.phase = 1;
        this.rig.player.move(1);
      }
      this.prepared = null;
    }
    this.rig.player.low = event.notes[0]?.s ?? 0;
    this.rig.player.high = event.notes.at(-1)?.s ?? 5;
    this.last = event;
    this.dirty = true;
    if (!defer) this.render();
  }
  render() {
    const c = this.renderer.domElement,
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h || !this.last) return;
    const age = (performance.now() - this.startTime) / 1000;
    const moving = Math.min(
      (performance.now() - (this.rig.started || 0)) / 1000,
      age,
      (performance.now() - (this.strokeTime || this.startTime)) / 1000,
    );
    if (!this.dirty && moving > 1.1) return;
    this.dirty = false;
    if (this.w !== w || this.h !== h) {
      this.w = w;
      this.h = h;
      this.renderer.setSize(w, h, false);
    }
    // Glide between hand positions instead of cutting.
    const clock = performance.now(),
      step = Math.min(0.1, (clock - (this.glideTime || 0)) / 1000);
    this.glideTime = clock;
    const ease =
      this.still || this.viewL === undefined ? 1 : 1 - Math.exp(-step / 0.13);
    this.viewL =
      this.viewL === undefined
        ? this.left
        : this.viewL + (this.left - this.viewL) * ease;
    this.viewR =
      this.viewR === undefined
        ? this.right
        : this.viewR + (this.right - this.viewR) * ease;
    const gliding =
      Math.abs(this.left - this.viewL) + Math.abs(this.right - this.viewR) >
      0.02;
    if (!gliding) {
      this.viewL = this.left;
      this.viewR = this.right;
    }
    const cam = this.cam,
      ratio = w / h,
      dist =
        (Math.max(
          6.5,
          (this.viewR - this.viewL + (this.hands ? 5.7 : 3.25)) / ratio,
        ) *
          1.866) /
        this.zoom;
    cam.aspect = ratio;
    cam.updateProjectionMatrix();
    const mid =
      (this.viewL + this.viewR) / 2 -
      0.38 +
      (this.hands ? (this.front ? -1.46 : 1.46) : 0);
    cam.position.set(
      mid + Math.sin(this.yaw) * dist,
      dist * Math.cos(this.tilt),
      dist * Math.sin(this.tilt) + 0.00001,
    );
    cam.up.set(0, 0, this.front ? 1 : -1);
    cam.lookAt(mid, 0, -0.45);
    if (this.full) {
      const d =
        Math.max(16.5, (44 + this.back) / ratio) *
        (1.88 + 0.45 * Math.abs(this.yaw) + 0.16 * this.tilt);
      cam.position.set(
        16 - this.back / 2 + d * Math.sin(this.yaw),
        d * Math.cos(this.tilt),
        d * Math.sin(this.tilt),
      );
      cam.lookAt(16 - this.back / 2, 0, 0);
    }
    cam.updateMatrixWorld();
    this.drawCues(w, h, cam);
    const demonstrated = this.hands && this.rig.player.to;
    this.orbs.forEach(({ dot, fretted }) => {
      dot.visible = fretted && !demonstrated && !this.cues;
    });
    let previousX = -Infinity;
    for (let t of this.tags) {
      t.el.style.display = this.full ? "none" : "";
      if (t.fret) {
        t.el.hidden = t.fret <= this.start || t.fret > this.end || this.full;
        t.el.classList.toggle(
          "usedFret",
          this.last.notes.some((n) => n.f === t.fret),
        );
      }
      if (t.el.hidden) continue;
      let p = t.pt.clone().project(cam);
      const px = ((p.x + 1) * w) / 2,
        py = ((1 - p.y) * h) / 2;
      const limit = this.hands ? w - Math.min(h * 0.91, w * 0.248) - 17 : w;
      if (this.cues && (py < 34 || py > h - 34)) {
        t.el.style.display = "none";
        continue;
      }
      if (px < 12 || px > limit - 12 || py < 11 || py > h - 11) {
        t.el.style.display = "none";
        continue;
      }
      if (Math.abs(px - previousX) < 26) {
        t.el.style.display = "none";
        continue;
      }
      previousX = px;
      t.el.style.left = px + "px";
      t.el.style.top = ((1 - p.y) * h) / 2 + "px";
    }
    c.parentElement.classList.toggle("picking", this.hands && !this.full);
    this.rig.animate(
      this,
      this.still
        ? 1
        : (performance.now() - (this.strokeTime || this.startTime)) / 1000,
    );
    // Shadows move with the fingers that cast them, on every frame.
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, cam);
    this.rig.draw(this, w, h);
    if (gliding) this.dirty = true;
    if (
      !this.still &&
      !this.transport &&
      (moving < 1.05 || gliding) &&
      !this.raf
    )
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        this.render();
      });
  }
}
