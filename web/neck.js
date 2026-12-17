// The vertices and joint weights are exported from the Blender study.
const V3 = THREE.Vector3,
  v3 = (...x) => new V3(...x);
class HandRig {
  constructor(scene) {
    const T = THREE;
    this.root = new T.Group();
    scene.add(this.root);

    this.pickScene = new T.Scene();
    this.cam = new T.OrthographicCamera(-3.4, 3.4, 3.4, -3.4, 0.1, 70);
    this.cam.position.set(7, 8, 8);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(23.8, 1.35, 0);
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
      0xf3a534,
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
    shell.material.map = wood;
    shell.material.side = T.DoubleSide;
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
    make(new T.BoxGeometry(1.55, 0.29, 4.84), 0x281813, 30.38, -0.07, 0);
    make(new T.BoxGeometry(0.14, 0.22, 2.67), 0xf5e7c3, 30, 0.03, 0);
    for (let i = 0; i < 6; i++) {
      const z = (2.5 - i) * 0.41;
      make(new T.SphereGeometry(0.087, 16, 10), 0xeee2c9, 30.67, 0.12, z);
      const s = make(
        new T.CylinderGeometry(0.026 - i * 0.003, 0.026 - i * 0.003, 30.66, 10),
        i < 3 ? 0xdba558 : 0xeee9dc,
        15.33,
        0.135,
        z,
      );
      s.rotation.z = Math.PI / 2;
      s.material.metalness = 0.39;
      s.castShadow = true;
      s.name = "wire" + i;
    }
    const guard = new T.Shape();
    guard.moveTo(21, -2.7);
    guard.bezierCurveTo(26, -2.4, 26, -0.35, 28.2, -1.6);
    guard.bezierCurveTo(29, -4.5, 24, -5.2, 21, -2.7);
    const plate = make(new T.ShapeGeometry(guard), 0x21110d, 0, -0.135, 0);
    plate.rotation.x = Math.PI / 2;
    plate.material.side = T.DoubleSide;
    make(new T.BoxGeometry(5, 0.42, 3.03), 0x472116, -2.49, -0.28, 0);
    for (let i = 0; i < 6; i++) {
      const x = -1 - Math.min(i, 5 - i) * 1.48,
        z = i < 3 ? 1 : -1;
      make(new T.CylinderGeometry(0.19, 0.19, 0.34, 24), 0xb89359, x, 0.07, z);
      make(new T.BoxGeometry(0.25, 0.24, 1.04), 0xad8b50, x, -0.25, z * 1.52);
      make(new T.BoxGeometry(0.67, 0.32, 0.38), 0xead6a0, x, -0.25, z * 2.02);
      const washer = make(
        new T.CylinderGeometry(0.275, 0.275, 0.05, 32),
        0xd5bf93,
        x,
        -0.032,
        z,
      );
      washer.material.metalness = 0.68;
      make(
        new T.CylinderGeometry(0.092, 0.092, 0.105, 24),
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
  }
  pose(neck, e) {
    this.player.prepare(neck, e);
    this.started = performance.now();
    this.duration = 290;
  }
  animate(neck, age) {
    this.root.visible = !!(neck.hands && this.player.to);
    this.right.visible = neck.hands;
    const time =
      neck.still || !this.player.now
        ? 1
        : (performance.now() - this.started) / this.duration;
    this.player.move(time);
    this.player.strike(neck, neck.strokeTime ? age : 1);
  }
  draw(neck, w, h) {
    if (!neck.hands || neck.full) return;
    const r = neck.renderer,
      size = Math.floor(Math.min(h * 0.91, w * 0.248)),
      x = w - size - 9,
      y = Math.floor((h - size) / 2);
    r.setScissorTest(true);
    r.setScissor(x, y, size, size);
    r.setViewport(x, y, size, size);
    r.render(neck.scene, this.cam);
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
    this.strings = [];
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
    this.tilt = 0.27;
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(30, 2, 0.1, 150);
    this.renderer = new T.WebGLRenderer({
      canvas: c,
      alpha: true,
      antialias: true,
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = this.scene;
    const mat = (color, metalness = 0.1, roughness = 0.45) =>
      new T.MeshStandardMaterial({ color, metalness, roughness });
    const mesh = (geo, material, x, y, z) => {
      const m = new T.Mesh(geo, material);
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    };
    const box = (x, y, z, w, h, d, m) =>
      mesh(new T.BoxGeometry(w, h, d), m, x, y, z);
    const metal = mat(0xe1c4a6, 0.54, 0.26),
      ivory = mat(0xffedd4),
      walnut = mat(0x553229);
    const tex = document.createElement("canvas");
    tex.width = 2048;
    tex.height = 256;
    const g = tex.getContext("2d");
    g.fillStyle = "#513228";
    g.fillRect(0, 0, 2048, 256);
    let rand = 12;
    const rnd = () => (rand = (rand * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2300; i++) {
      const y = rnd() * 257,
        x = rnd() * 2150 - 500;
      g.strokeStyle = rnd() > 0.4 ? "#1d0e0b30" : "#eeac701b";
      g.lineWidth = 0.2 + rnd() * 1.7;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + 220, y + 3, x + 340, y - 3, x + 800, y + rnd() * 3);
      g.stroke();
    }
    const wood = mat(0xffffff, 0, 0.72);
    wood.map = new T.CanvasTexture(tex);
    wood.map.colorSpace = T.SRGBColorSpace;
    this.x = (f) => 30 * (1 - 2 ** (-f / 12));
    this.z = (i) => (2.5 - i) * 0.41;
    const len = this.x(20) + 0.32;
    box(len / 2 - 0.3, -0.35, 0, len, 0.52, 2.65, walnut);
    box(len / 2 - 0.3, -0.115, 0, len, 0.23, 2.69, wood);
    for (const s of [-1, 1])
      box(len / 2 - 0.3, -0.128, 1.348 * s, len, 0.065, 0.024, ivory);
    box(-1.16, -0.24, 0, 1.9, 0.39, 2.72, walnut);
    box(-0.065, 0.039, 0, 0.16, 0.19, 2.71, ivory);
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
      const fret = mesh(
        new T.CylinderGeometry(0.037, 0.037, 2.66, 12),
        metal,
        x,
        0.019,
        0,
      );
      fret.rotation.x = Math.PI / 2;
      if ([3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f))
        for (const z of f % 12 ? [0] : [-0.79, 0.79])
          mesh(
            new T.CylinderGeometry(0.109, 0.109, 0.012, 24),
            mat(0xe8d7b1),
            mid,
            0.004,
            z,
          );
      let number = tag(f, mid, 0, 1.62);
      number.fret = f;
    }

    this.orbs = [];

    for (let i = 0; i < 6; i++) {
      const z = this.z(i),
        thick = 0.025 - i * 0.0035;
      const cable = mesh(
        new T.CylinderGeometry(thick, thick, len + 2.4, 10),
        mat(i < 3 ? 0xe3ac68 : 0xf3f6fa, 0.44, 0.2),
        len / 2 - 1,
        0.132,
        z,
      );
      cable.rotation.z = Math.PI / 2;
      this.strings.push(cable);
      cable.visible = false;

      let dot = mesh(
        new T.SphereGeometry(0.188, 32, 20),
        new T.MeshStandardMaterial({
          color: 0xffc368,
          emissive: 0x8b5016,
          roughness: 0.24,
        }),
        0,
        0.21,
        z,
      );
      this.orbs.push({
        dot,

        from: 0,
        to: 0,
      });
    }
    scene.add(new T.HemisphereLight(0xfff5e8, 0x808b94, 1.52));
    for (const [x, y, z, tint, power] of [
      [3, 7, -3, 0xffedcf, 0.94],
      [-5, 3, 6, 0xcaeaff, 1.25],
    ]) {
      let light = new T.DirectionalLight(tint, power);
      light.position.set(x, y, z);
      scene.add(light);
    }
    this.extension = new T.Group();
    scene.add(this.extension);
    const high = box(
      (this.x(20) + this.x(24)) / 2,
      -0.115,
      0,
      this.x(24) - this.x(20) + 0.18,
      0.23,
      2.69,
      wood,
    );
    this.extension.add(high);
    for (let f = 21; f <= 24; f++) {
      const fret = mesh(
        new T.CylinderGeometry(0.037, 0.037, 2.66, 12),
        metal,
        this.x(f),
        0.019,
        0,
      );
      fret.rotation.x = Math.PI / 2;
      this.extension.add(fret);
      tag(f, (this.x(f) + this.x(f - 1)) / 2, 0, 1.62).fret = f;
    }
    this.rig = new HandRig(scene);
    this.strings = this.strings.map(
      (m, i) => scene.getObjectByName("wire" + i) || m,
    );
    this.rig.repaint = () => {
      this.dirty = true;
      this.render();
    };
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    for (const x of scene.children) if (x.isMesh) x.receiveShadow = true;
    const sun = new T.DirectionalLight(0xffe6c9, 1.75);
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
    sun.shadow.mapSize.set(1024, 512);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.012;
    sun.shadow.radius = 3;
    this.front = false;
    const perspective = element("perspective");
    if (perspective)
      perspective.onclick = () => {
        this.front = !this.front;
        perspective.textContent = this.front ? "Player view" : "Front view";
        this.dirty = true;
        this.render();
      };
    element("whole").onclick = () => {
      this.full = !this.full;
      this.renderer.domElement.parentElement.classList.toggle(
        "overview",
        this.full,
      );
      this.tilt = this.full ? 0 : 0.27;
      this.yaw = this.full ? 0 : -0.045;
      element("camera").textContent = this.full ? "Angle view" : "Top view";
      element("whole").textContent = this.full ? "Close-up" : "Full guitar";
      this.dirty = true;
      this.render();
    };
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
            ((ev.clientX - rect.left) / rect.width) * 2 - 1,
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
    element("camera").onclick = () => {
      this.tilt = this.tilt > 0.05 ? 0 : 0.42;
      this.yaw = this.tilt ? -0.12 : 0;
      element("camera").textContent = this.tilt ? "Top view" : "Angle view";
      this.dirty = true;
      this.render();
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
    ].join("/");
    if (stamp === this.cueStamp && this.cueEvent === this.last) return;
    this.cueStamp = stamp;
    this.cueEvent = this.last;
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
    const guide = GuitarMotion.guide(this.last);
    const points = this.last.notes
      .map((n) => {
        const p = v3(
          n.f ? GuitarMotion.fretX(this, this.last, n) : this.left - 0.24,
          0.165,
          this.z(n.s),
        ).project(cam);
        return {
          s: n.s,
          x: ((1 + p.x) * w) / 2,
          y: ((1 - p.y) * h) / 2,
          ...guide[n.s],
          open: n.f === 0,
        };
      })
      .filter((p) => p.x > 6 && p.x < right - 6 && p.y > 6 && p.y < h - 6)
      .sort((a, b) => a.x - b.x || a.y - b.y);
    if (!points.length) return;
    const compact = right < points.length * 62 + 10;
    const gap = Math.min(compact ? 38 : 59, (right - 8) / points.length);
    const top = this.front;
    const row = top ? 17 : h - 17;
    let edge = 4;
    points.forEach((p, i) => {
      p.cx = Math.min(
        right - 4 - gap * (points.length - i - 0.5),
        Math.max(edge + gap / 2, p.x),
      );
      edge = p.cx + gap / 2;
      const line = { x1: p.cx, y1: row, x2: p.x, y2: p.y };
      add("line", {
        ...line,
        stroke: "#131713",
        "stroke-width": 3,
        opacity: 0.75,
      });
      add("line", { ...line, stroke: "#ffd18a", "stroke-width": 1.3 });
    });
    for (const p of points) {
      add("circle", {
        cx: p.x,
        cy: p.y,
        r: p.open ? 5 : 4,
        fill: p.open ? "#18201c" : "#ffce79",
        stroke: "#151914",
        "stroke-width": 3,
      });
      add("circle", {
        cx: p.x,
        cy: p.y,
        r: p.open ? 5 : 4,
        fill: "none",
        stroke: p.open ? "#ffd18a" : "#fff5d7",
        "stroke-width": 1.6,
      });
      const finger = !compact && p.finger;
      add("rect", {
        "data-string": p.s,
        x: p.cx - gap / 2 + 2,
        y: row - 12,
        width: gap - 4,
        height: 24,
        rx: 7,
        fill: "#161b18",
        stroke: "#c8a56d",
      });
      add(
        "text",
        {
          x: p.cx + (finger ? 9 : 0),
          y: row + 4,
          fill: "#fff5db",
          "text-anchor": "middle",
          "font-size": compact ? 11 : 13,
          "font-weight": 650,
        },
        p.pitch,
      );
      if (finger) {
        add("circle", { cx: p.cx - 15, cy: row, r: 8, fill: "#ffd18a" });
        add(
          "text",
          {
            x: p.cx - 15,
            y: row + 4,
            fill: "#20180f",
            "text-anchor": "middle",
            "font-size": 11,
            "font-weight": 700,
          },
          String(finger),
        );
      }
    }
  }
  set(event, next, defer = false) {
    const ns = event.notes.filter((n) => n.f > 0).map((n) => n.f);
    let end = Math.max(...ns, 0),
      start = Math.min(...ns, 24);
    this.start = end <= 6 ? 0 : Math.max(0, Math.min(start - 2, end - 5));
    this.end = Math.min(24, Math.max(this.start + 6, end + 1));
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
      if (this.prepared !== event) this.rig.pose(this, event);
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
    if (!this.dirty && moving > 0.6) return;
    this.dirty = false;
    if (this.w !== w || this.h !== h) {
      this.w = w;
      this.h = h;
      this.renderer.setSize(w, h, false);
    }
    const cam = this.cam,
      ratio = w / h,
      dist =
        (Math.max(
          6.5,
          (this.right - this.left + (this.hands ? 5.7 : 3.25)) / ratio,
        ) *
          1.866) /
        this.zoom;
    cam.aspect = ratio;
    cam.updateProjectionMatrix();
    const mid =
      (this.left + this.right) / 2 -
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
        Math.max(16.5, 44 / ratio) *
        (1.88 + 0.45 * Math.abs(this.yaw) + 0.16 * this.tilt);
      cam.position.set(
        16 + d * Math.sin(this.yaw),
        d * Math.cos(this.tilt),
        d * Math.sin(this.tilt),
      );
      cam.lookAt(16, 0, 0);
    }
    cam.updateMatrixWorld();
    this.drawCues(w, h, cam);
    if (this.cues && this.strokeTime && this.hitRange && !this.still) {
      const elapsed = performance.now() - this.strokeTime,
        [first, last] = this.hitRange;
      for (const badge of this.cueLayer.querySelectorAll("rect")) {
        const s = Number(badge.dataset.string),
          age = elapsed - Math.abs(first - s) * (this.dir === "u" ? 8 : 12);
        const played =
          this.dir !== "x" &&
          s >= Math.min(first, last) &&
          s <= Math.max(first, last) &&
          age >= 0 &&
          age < 190;
        badge.classList.toggle("sounded", played);
      }
    }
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
    this.renderer.shadowMap.needsUpdate =
      !this.shadowFrame || performance.now() - this.shadowFrame > 72;
    if (this.renderer.shadowMap.needsUpdate)
      this.shadowFrame = performance.now();
    this.renderer.render(this.scene, cam);
    this.rig.draw(this, w, h);
    if (!this.still && moving < 0.405 && !this.raf)
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        this.render();
      });
  }
}
