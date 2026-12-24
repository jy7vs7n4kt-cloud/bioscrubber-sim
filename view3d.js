// 3D 개념도. 계산 결과를 받아 그리기만 하며 계산과 판정에는 영향을 주지 않는다.
// 여기서 문제가 생겨도 이미 그려진 계산 화면은 그대로 남는다. 치수와 연결 규칙은 dims3d.js에 있다.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const num = (v, d) => v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });

  function fail(reason) {
    $("view3d").hidden = true;
    $("view3d-fail").hidden = false;
    $("view3d-fail").dataset.reason = reason;
  }

  /* ---------- 치수표: 3D가 없어도 보인다 ---------- */
  function renderDims() {
    const table = $("dims-table");
    for (const [kind, k] of Object.entries(Dims3D.KINDS)) {
      const body = document.createElement("tbody");
      const head = body.insertRow().appendChild(document.createElement("th"));
      head.colSpan = 3;
      head.className = "kind " + kind;
      head.textContent = `[${k.short}] ${k.name}. ${k.note}`;
      for (const r of Dims3D.ROWS.filter((row) => row.kind === kind)) {
        const tr = body.insertRow();
        for (const text of [r.label, r.value, r.source]) tr.insertCell().textContent = text;
      }
      table.append(body);
    }
    $("dims").hidden = false;
  }

  /* ---------- 3D ---------- */
  function start() {
    if (typeof THREE === "undefined") return fail("Three.js 파일 없음");
    const { SIZE: S, KINDS, LEVEL } = Dims3D;
    const R = S.outerRadius;
    const box = $("view3d-canvas");
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    box.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#eef2f4");
    scene.add(new THREE.HemisphereLight("#ffffff", "#8d9aa0", 2.6));
    const sun = new THREE.DirectionalLight("#ffffff", 1.8);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 300);
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.minDistance = 0.8;
    controls.maxDistance = 90;
    // 페이지를 스크롤하는 중에 그림이 확대되지 않도록, 그림을 누른 뒤에만 휠로 확대한다.
    controls.enableZoom = false;
    renderer.domElement.style.touchAction = "pan-y";
    renderer.domElement.addEventListener("pointerdown", () => { controls.enableZoom = true; });
    renderer.domElement.addEventListener("pointerleave", () => { controls.enableZoom = false; });

    /* 좌표: x는 장치 길이 방향, y=0은 통 바닥, z는 폭 방향(+가 앞). 각도 phi는 통 바닥이 0, 꼭대기가 π. */
    const at = (r, phi, x) => new THREE.Vector3(x, R - r * Math.cos(phi), -r * Math.sin(phi));
    const solid = (color, opacity = 1) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide,
      transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
    const MAT = {
      shell: solid("#7f98a6", 0.2), inner: solid("#66757e"), vane: solid("#e0a04c", 0.8), duct: solid("#93a4ae", 0.45), plate: solid("#5f7480", 0.7),
      water: solid("#3b9bdc", 0.45), tank: solid("#8fb7a4", 0.22), sludge: solid("#8a7a4a", 0.4), frame: solid("#8a969c"), pipe: solid("#4d5b63"),
      edge: new THREE.LineBasicMaterial({ color: "#4d5b63" }),
    };
    const mesh = (geometry, material, order = 0) => { const m = new THREE.Mesh(geometry, material); m.renderOrder = order; return m; };

    // 두 변수로 만든 곡면
    function surface(fn, nu, nv) {
      const points = [], uvs = [], index = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { points.push(...fn(i / nu, j / nv).toArray()); uvs.push(i / nu, j / nv); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = i * (nv + 1) + j, b = a + nv + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(index);
      g.computeVertexNormals();
      return g;
    }
    const mix = (a, b, t) => a + (b - a) * t;
    const arc = (r, x0, x1, p0, p1) => surface((u, v) => at(r, mix(p0, p1, u), mix(x0, x1, v)), 72, 1);
    const disc = (r0, r1, x) => surface((u, v) => at(mix(r0, r1, v), u * 2 * Math.PI, x), 64, 1);
    const block = (l, h, w, x, y, z, material, order) => { const m = mesh(new THREE.BoxGeometry(l, h, w), material, order); m.position.set(x, y, z); return m; };
    const edges = (m) => { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), MAT.edge); e.position.copy(m.position); return e; };
    const tube = (r, a, b, material) => {
      const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), m = mesh(new THREE.CylinderGeometry(r, r, from.distanceTo(to), 20), material);
      m.position.copy(from).lerp(to, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
      return m;
    };

    /* ----- 세정집진기 몸체 (두 공정이 함께 쓴다) ----- */
    const OPEN = (40 * Math.PI) / 180; // 외통 아래 개구부의 절반 각도 [가정]
    const openZ = R * Math.sin(OPEN), openY = R - R * Math.cos(OPEN);
    const H = S.helixLength, L = S.length;
    const body = new THREE.Group();
    body.add(mesh(arc(R, 0, H, OPEN, 2 * Math.PI - OPEN), MAT.shell, 5), mesh(arc(R, H, L, 0, 2 * Math.PI), MAT.shell, 5), mesh(disc(0, R, 0), MAT.shell, 5), mesh(disc(S.outletRadius, R, L), MAT.shell, 5));
    body.add(mesh(arc(S.innerRadius, 0, H, 0, 2 * Math.PI), MAT.inner), mesh(disc(0, S.innerRadius, 0.001), MAT.inner), mesh(disc(0, S.innerRadius, H), MAT.inner));
    // 나선 베인: 꼭대기에서 시작해 3회전
    const vanePhi = (u) => Math.PI + u * 2 * Math.PI * S.turns;
    body.add(mesh(surface((u, v) => at(mix(S.innerRadius, R, v), vanePhi(u), u * H), 72 * S.turns, 4), MAT.vane, 2));
    const vaneEdge = [];
    for (let k = 0; k <= 72 * S.turns; k++) vaneEdge.push(at(R, vanePhi(k / (72 * S.turns)), (k / (72 * S.turns)) * H));
    body.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(vaneEdge), new THREE.LineBasicMaterial({ color: "#9a5f12" })));
    const plateX = (k) => H + S.dryLength * (0.25 + 0.22 * k);
    const plateSign = (k) => (k % 2 ? 1 : -1);
    // 처마판: 좌우 교대로 막는 판 [가정]
    for (let k = 0; k < S.plates; k++) {
      const side = plateSign(k), x = plateX(k);
      body.add(mesh(surface((u, v) => { const z = mix(0.03, R - 0.002, u); return new THREE.Vector3(x + 0.05 * u, R + mix(-1, 1, v) * Math.sqrt(R * R - z * z), side * z); }, 24, 1), MAT.plate, 3));
    }
    // 입구: 뒤쪽에서 꼭대기로 접선 방향, 출구: 끝에서 축 방향
    const INLET = 0.8, OUTLET = 0.5; // 덕트 길이 [가정]
    const inlet = block(S.inletWidth, S.inletHeight, INLET, S.inletWidth / 2, 2 * R - S.inletHeight / 2, -INLET / 2, MAT.duct, 4);
    body.add(inlet, edges(inlet));
    const outlet = mesh(new THREE.CylinderGeometry(S.outletRadius, S.outletRadius, OUTLET, 48, 1, true), MAT.duct, 4);
    outlet.rotation.z = Math.PI / 2;
    outlet.position.set(L + OUTLET / 2, R, 0);
    body.add(outlet);
    // 통 안의 수면. 수위가 바뀌면 다시 만든다.
    const surfaceMaterial = MAT.water.clone(); // 수위가 바뀔 때 수면만 강조하려고 따로 둔다
    const surfaceWater = mesh(new THREE.BufferGeometry(), surfaceMaterial, 1);
    body.add(surfaceWater);
    // 옆 수위 조절 수조 (크기는 가정)
    const SIDE = { x: L - 0.25, z: R + 0.4, l: 0.3, h: 0.42, w: 0.3, y: 0.02 };
    const sideTank = block(SIDE.l, SIDE.h, SIDE.w, SIDE.x, SIDE.y, SIDE.z, MAT.tank, 4);
    const sideWater = block(SIDE.l - 0.01, 1, SIDE.w - 0.01, SIDE.x, 0, SIDE.z, MAT.water, 3);
    body.add(sideTank, edges(sideTank), sideWater, tube(0.025, [SIDE.x, -0.1, SIDE.z - SIDE.w / 2], [SIDE.x, -0.1, 0.2], MAT.pipe));
    scene.add(body);

    function setLevel(level) {
      const half = Math.sqrt(R * R - (R - level) ** 2);
      surfaceWater.geometry.dispose();
      surfaceWater.geometry = surface((u, v) => new THREE.Vector3(mix(0.004, H, u), level, mix(-half, half, v)), 1, 1);
      const bottom = SIDE.y - SIDE.h / 2;
      sideWater.scale.y = level - bottom;
      sideWater.position.y = (level + bottom) / 2;
    }

    /* ----- 물층 (팀의 가정). 수면 위, 가스가 지나는 틈에 그린다. 얇아서 두께를 과장한다 ----- */
    const LAYER_SCALE = 3;
    const layerFill = new THREE.MeshBasicMaterial({ color: "#12a5ff", transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const layerEdge = new THREE.LineBasicMaterial({ color: "#d95f00", depthTest: false });
    const layerGroup = new THREE.Group();
    body.add(layerGroup);
    let layerHeight = 0;
    function setLayer(depth, level) {
      layerGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      layerGroup.clear();
      layerGroup.visible = depth !== null;
      if (depth === null) { layerHeight = 0; return false; }
      const wanted = (depth / 1000) * LAYER_SCALE;
      layerHeight = Math.min(wanted, (R - S.innerRadius - level) * 0.97); // 내통에 닿지 않게 한다
      const y = (v) => level + layerHeight * v, half = (h) => Math.sqrt(R * R - (R - h) ** 2) - 0.004;
      const x0 = 0.004, x1 = H - 0.004;
      const add = (geometry) => layerGroup.add(mesh(geometry, layerFill, 6));
      add(surface((u, v) => new THREE.Vector3(mix(x0, x1, u), y(1), mix(-half(y(1)), half(y(1)), v)), 1, 1));
      for (const side of [-1, 1]) add(surface((u, v) => new THREE.Vector3(mix(x0, x1, u), y(v), side * half(y(v))), 1, 8));
      for (const x of [x0, x1]) add(surface((u, v) => new THREE.Vector3(x, y(v), mix(-half(y(v)), half(y(v)), u)), 1, 8));
      for (const h of [y(0), y(1)]) {
        const z = half(h), line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([[x0, -z], [x1, -z], [x1, z], [x0, z], [x0, -z]].map(([x, w]) => new THREE.Vector3(x, h, w))), layerEdge);
        line.renderOrder = 9;
        layerGroup.add(line);
      }
      return layerHeight < wanted;
    }
    // 물층이 바뀌면 잠깐 진하게 반짝인다. 재생이 멈춰 있으면 색만 유지한다.
    // 다른 부품도 같은 방식으로, 바뀐 것만 잠깐 주황색으로 강조한다.
    const glow = { layer: 0, tank: 0, need: 0, level: 0, bubbles: 0 };
    const ORANGE = new THREE.Color("#ff7a00"), WATER = surfaceMaterial.color.clone(), WHITE = new THREE.Color("#ffffff");
    const flash = mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), 6);
    flash.visible = false;
    scene.add(flash);
    function fadeGlow(dt) {
      for (const k of Object.keys(glow)) glow[k] = Math.max(0, glow[k] - dt / 1.2);
      layerFill.opacity = 0.6 + 0.35 * glow.layer;
      surfaceMaterial.color.copy(WATER).lerp(ORANGE, glow.level);
      bubbles.integrated.material.color.copy(WHITE).lerp(ORANGE, glow.bubbles);
      const box = Math.max(glow.tank, glow.need);
      flash.visible = box > 0;
      flash.material.opacity = 0.45 * box;
    }
    function lightUp(parts) {
      if (!playing) return; // 멈춰 있으면 강조가 꺼지지 않으므로 글로만 알린다
      for (const part of parts) glow[part] = 1;
      const from = parts.includes("tank") ? (view.mode === "integrated" ? tank : null) : parts.includes("need") ? (view.mode === "separate" ? sludgeTank : outline) : null;
      if (!from) { glow.tank = glow.need = 0; return; }
      flash.position.copy(from.position);
      flash.scale.copy(from === outline ? outline.scale : from.children[0].scale).multiplyScalar(1.01);
    }

    /* ----- 활성슬러지 수조: 윗면이 y=top, 가운데가 (x, z) ----- */
    function makeTank() {
      const g = new THREE.Group();
      const unit = new THREE.BoxGeometry(1, 1, 1);
      const glass = mesh(unit, MAT.tank, 4), fill = mesh(unit, MAT.sludge, 0);
      const frame = new THREE.LineSegments(new THREE.EdgesGeometry(unit), MAT.edge);
      const pipes = new THREE.Group();
      for (const z of [-0.3, 0, 0.3]) { const p = mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 10), MAT.pipe); p.rotation.z = Math.PI / 2; p.userData.z = z; pipes.add(p); }
      g.add(glass, fill, frame, pipes);
      g.userData.set = (size, x, top, z) => {
        g.position.set(x, top - size.depth / 2, z);
        for (const part of [glass, frame]) part.scale.set(size.length, size.depth, size.width);
        fill.scale.set(size.length * 0.998, size.depth * 0.97, size.width * 0.998);
        fill.position.y = -size.depth * 0.013;
        for (const p of pipes.children) { p.scale.y = size.length * 0.9; p.position.set(0, -size.depth * 0.42, p.userData.z * size.width); }
      };
      return g;
    }
    const integrated = new THREE.Group();
    const tank = makeTank();
    integrated.add(tank);
    // 외통 개구부와 수조를 잇는 치마판
    for (const side of [-1, 1]) integrated.add(mesh(surface((u, v) => new THREE.Vector3(u * H, v * openY, side * openZ), 1, 1), MAT.shell, 5));
    for (const x of [0.02, L - 0.12]) for (const side of [-1, 1]) integrated.add(block(0.05, 0.2, 0.05, x, 0.1, side * 0.36, MAT.frame));
    scene.add(integrated);

    /* ----- 기존 분리형: 호퍼 3칸, 다리, 따로 둔 활성슬러지조 ----- */
    const separate = new THREE.Group();
    const FLOOR = -S.hopperHeight - S.legHeight;
    const NECK = 0.07; // 호퍼 배출구 절반 폭 [가정]
    const hopperY = (v) => mix(openY, -S.hopperHeight, v);
    for (let k = 0; k < S.turns; k++) {
      const x0 = k * S.hopperLength, x1 = x0 + S.hopperLength, xc = (x0 + x1) / 2;
      // 네 벽면을 돌아가며 잇는다. shrink는 물을 벽 안쪽에 그리기 위한 값
      const wall = (shrink) => surface((u, v) => {
        const c = [[x0, -openZ], [x1, -openZ], [x1, openZ], [x0, openZ], [x0, -openZ]], i = Math.min(3, Math.floor(u * 4)), t = u * 4 - i;
        const topX = mix(c[i][0], c[i + 1][0], t), topZ = mix(c[i][1], c[i + 1][1], t);
        const s = 1 - shrink;
        return new THREE.Vector3(xc + mix(topX - xc, Math.sign(topX - xc) * NECK * Math.min(1, Math.abs(topX - xc) / (S.hopperLength / 2)), v) * s, hopperY(v), mix(topZ, topZ / openZ * NECK, v) * s);
      }, 4, 1);
      separate.add(mesh(wall(0), MAT.shell, 5), mesh(wall(0.03), MAT.water, 1));
      separate.add(tube(NECK, [xc, -S.hopperHeight, 0], [xc, -S.hopperHeight - 0.16, 0], MAT.pipe));
      const valve = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 20), new THREE.MeshStandardMaterial({ color: "#b5483a" }));
      valve.rotation.x = Math.PI / 2;
      valve.position.set(xc, -S.hopperHeight - 0.08, 0.1);
      separate.add(valve);
    }
    for (const x of [0.03, L - 0.05]) for (const side of [-1, 1]) separate.add(tube(0.025, [x, 0.12, side * 0.4], [x, FLOOR, side * 0.4], MAT.frame));
    const COLLECT = -S.hopperHeight - 0.2; // 세정수를 모으는 배관 높이 [가정]
    const sludgeTank = makeTank();
    const drain = new THREE.Group();
    const blower = block(0.5, 0.4, 0.4, 0, FLOOR + 0.2, 0, MAT.frame);
    separate.add(sludgeTank, drain, blower);
    scene.add(separate);
    // 활성슬러지조는 크기가 바뀌므로 배관과 송풍기도 다시 놓는다.
    const TANK_X = L + OUTLET + 0.9; // 장치와 활성슬러지조 사이 [가정]
    let placed = 0;
    function placeSeparate(size) {
      if (placed === size.drawn) return;
      placed = size.drawn;
      const top = FLOOR + size.depth, inX = TANK_X + size.length * 0.12;
      sludgeTank.userData.set(size, TANK_X + size.length / 2, top, 0);
      drain.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      drain.clear();
      const over = Math.max(top + 0.12, COLLECT);
      drain.add(tube(0.045, [0.2, COLLECT, 0], [L + 0.4, COLLECT, 0], MAT.pipe), tube(0.045, [L + 0.4, COLLECT, 0], [L + 0.4, over, 0], MAT.pipe),
        tube(0.045, [L + 0.4, over, 0], [inX, over, 0], MAT.pipe), tube(0.045, [inX, over, 0], [inX, top - size.depth * 0.3, 0], MAT.pipe));
      blower.position.set(TANK_X + size.length + 0.6, FLOOR + 0.2, 0);
      drain.add(tube(0.03, [TANK_X + size.length * 0.95, FLOOR + size.depth * 0.08, 0], [TANK_X + size.length + 0.4, FLOOR + size.depth * 0.08, 0], MAT.pipe));
    }

    /* ----- 일체형의 필요 부피 윤곽선 ----- */
    const outline = new THREE.Group();
    const outlineFill = mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#d0432f", transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false }), 6);
    const outlineEdge = new THREE.LineSegments(new THREE.EdgesGeometry(outlineFill.geometry), new THREE.LineBasicMaterial({ color: "#b5301d" }));
    outline.add(outlineFill, outlineEdge);
    integrated.add(outline);
    const grid = new THREE.GridHelper(40, 40, "#c6d0d4", "#dbe2e5");
    scene.add(grid);

    /* ----- 움직임: 실제 유동 계산이 아니라 경로를 보여 주는 그림 ----- */
    const SLOW = 20; // 가스는 실제 속도의 20분의 1로 보여 준다
    const random = (a, b) => a + Math.random() * (b - a);
    function sprite(draw) {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      draw(c.getContext("2d"));
      return new THREE.CanvasTexture(c);
    }
    const dot = sprite((g) => { const f = g.createRadialGradient(32, 32, 4, 32, 32, 30); f.addColorStop(0, "#fff"); f.addColorStop(0.6, "rgba(255,255,255,.9)"); f.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = f; g.fillRect(0, 0, 64, 64); });
    const ring = sprite((g) => { g.fillStyle = "rgba(255,255,255,.85)"; g.strokeStyle = "#5b8fb0"; g.lineWidth = 7; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); g.stroke(); });
    function cloud(count, color, size, map, order) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map, transparent: true, depthWrite: false }));
      p.frustumCulled = false;
      p.renderOrder = order;
      p.userData.moving = true;
      return p;
    }
    const put = (points, k, v) => points.geometry.getAttribute("position").setXYZ(k, v.x, v.y, v.z);

    // 1) 가스: 입구 → 나선 통로 → 탈수부 → 출구
    const gas = cloud(420, "#5b3cc4", 0.035, dot, 7);
    const trail = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#5b3cc4", transparent: true, opacity: 0.55, depthWrite: false }));
    trail.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(420 * 6), 3));
    trail.frustumCulled = false;
    trail.renderOrder = 7;
    trail.userData.moving = true;
    body.add(gas, trail);
    const PER_TURN = S.pitch / (2 * Math.PI);
    // 가스가 피해 갈 처마판이 막은 쪽
    const plateSide = (x) => { let k = 0; while (k + 1 < S.plates && plateX(k + 1) < x + 0.08) k++; return plateSign(k); };
    const spawn = (p) => { p.stage = "in"; p.z = -INLET; p.lane = random(0.06, 0.94); p.depth = random(0.08, 0.92); p.phi = Math.PI; return p; };
    const gasParticles = Array.from({ length: 420 }, () => spawn({ pos: new THREE.Vector3(), old: new THREE.Vector3() }));
    function moveGas(p, dt, level) {
      p.old.copy(p.pos);
      if (p.stage === "in") {
        p.z += (13 / SLOW) * dt; // 입구 풍속 13 m/s
        // 덕트 높이 안에서 들어와 나선 통로의 자기 반지름으로 옮겨 간다
        const inside = 2 * R - S.inletHeight * (1 - p.depth), start = 2 * R - (1 - p.depth) * (R - S.innerRadius);
        p.pos.set(p.lane * S.pitch, mix(inside, start, Math.max(0, 1 + p.z / 0.25)), p.z);
        if (p.z >= 0) p.stage = "helix";
      } else if (p.stage === "helix") {
        const r = mix(S.innerRadius, Dims3D.gasLimit(p.phi, level), p.depth);
        p.phi += ((Dims3D.gasSpeed(p.phi, level) / SLOW) * dt) / Math.hypot(r, PER_TURN);
        const x = PER_TURN * (p.phi - Math.PI) + p.lane * S.pitch;
        p.pos.copy(at(mix(S.innerRadius, Dims3D.gasLimit(p.phi, level), p.depth), p.phi, x));
        if (x >= H) p.stage = "dry";
      } else {
        p.pos.x += (4 / SLOW) * dt; // 탈수부 4 m/s
        const t = Math.min(1, dt * 2.5), wide = p.pos.x < L - 0.05;
        const goalZ = wide ? -plateSide(p.pos.x) * (0.08 + 0.25 * p.depth) : (p.depth - 0.5) * 0.5;
        p.pos.z += (goalZ - p.pos.z) * t;
        p.pos.y += (R + (p.lane - 0.5) * 0.5 - p.pos.y) * t;
        if (p.pos.x > L + OUTLET) { spawn(p); p.pos.set(p.lane * S.pitch, 2 * R - S.inletHeight * (1 - p.depth), -INLET); p.old.copy(p.pos); }
      }
    }
    function drawGas() {
      const line = trail.geometry.getAttribute("position"), back = v3tmp;
      gasParticles.forEach((p, k) => {
        put(gas, k, p.pos);
        back.copy(p.pos).sub(p.old);
        const d = back.length();
        back.multiplyScalar(d > 1e-6 && d < 0.2 ? -0.07 / d : 0).add(p.pos);
        line.setXYZ(2 * k, p.pos.x, p.pos.y, p.pos.z);
        line.setXYZ(2 * k + 1, back.x, back.y, back.z);
      });
      gas.geometry.getAttribute("position").needsUpdate = line.needsUpdate = true;
    }
    const v3tmp = new THREE.Vector3();

    // 2) 수면 충돌: 가스가 통 바닥을 지나는 세 곳에서 물방울이 튄다
    const drops = cloud(260, "#0a63b8", 0.034, dot, 8);
    body.add(drops);
    const dropParticles = Array.from({ length: 260 }, () => ({ pos: new THREE.Vector3(), v: new THREE.Vector3(), wait: random(0, 1.2) }));
    function moveDrop(p, dt, level) {
      p.wait -= dt;
      if (p.wait > 0) return p.pos.set(random(0.3, H), level - 0.01, 0);
      if (!p.live) {
        p.live = true;
        const turn = Math.floor(random(0, S.turns));
        p.pos.set(Math.min(H - 0.01, S.pitch * (turn + 0.5) + random(0, S.pitch)), level, random(-0.2, 0.24));
        p.v.set(random(0, 0.12), random(0.35, 0.95), random(-0.9, -0.25)); // 가스가 나가는 뒤쪽으로 튄다
      }
      p.v.y -= 1.6 * dt;
      p.pos.addScaledVector(p.v, dt);
      const r = Math.hypot(p.pos.y - R, p.pos.z);
      if (p.pos.y < level || r > R - 0.01 || r < S.innerRadius + 0.01) { p.live = false; p.wait = random(0, 0.5); }
    }

    // 3) 수막: 외통 안쪽과 내통 바깥쪽을 따라 흐르는 물결 무늬. 두께는 과장했다
    const filmTexture = sprite((g) => {
      g.fillStyle = "rgba(47,134,207,.30)"; g.fillRect(0, 0, 64, 64);
      for (let k = 0; k < 16; k++) { g.fillStyle = `rgba(235,247,255,${0.35 + 0.4 * Math.random()})`; g.fillRect(Math.random() * 50, k * 4, 6 + Math.random() * 14, 1.5); }
    });
    filmTexture.wrapS = filmTexture.wrapT = THREE.RepeatWrapping;
    filmTexture.repeat.set(5, 4);
    const filmMaterial = new THREE.MeshBasicMaterial({ map: filmTexture, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
    const film = new THREE.Group();
    film.add(mesh(arc(R - 0.008, S.pitch / 2, H, OPEN + 0.1, 2 * Math.PI - OPEN - 0.1), filmMaterial, 4), mesh(arc(S.innerRadius + 0.006, S.pitch / 2, H, 0, 2 * Math.PI), filmMaterial, 2));
    body.add(film);

    // 4) 폭기 기포: 산기관에서 수면으로. 좌표는 수조 크기를 1로 본 비율
    const BUBBLES = 300;
    const bubbleSeeds = Array.from({ length: BUBBLES }, () => ({ x: random(-0.45, 0.45), y: random(-0.42, 0.46), z: [-0.3, 0, 0.3][Math.floor(random(0, 3))] + random(-0.06, 0.06), speed: random(0.25, 0.5), sway: random(0, 6) }));
    function addBubbles(target) {
      const cloudOf = cloud(BUBBLES, "#ffffff", 0.03, ring, 8);
      target.add(cloudOf);
      return cloudOf;
    }
    const bubbles = { integrated: addBubbles(tank), separate: addBubbles(sludgeTank) };
    function drawBubbles() {
      if (!data) return;
      const size = Dims3D.tankBox(view.mode === "integrated" ? data.tankVolume : data.requiredVolume);
      const target = bubbles[view.mode];
      bubbleSeeds.forEach((b, k) => target.geometry.getAttribute("position").setXYZ(k, b.x * size.length, b.y * size.depth, (b.z + 0.012 * Math.sin(b.y * 14 + b.sway)) * size.width));
      target.geometry.getAttribute("position").needsUpdate = true;
      target.material.size = 0.045 * Math.max(0.5, size.depth / 0.258);
    }

    function step(dt) {
      fadeGlow(dt);
      for (const p of gasParticles) moveGas(p, dt, view.level);
      for (const p of dropParticles) moveDrop(p, dt, view.level);
      for (const b of bubbleSeeds) { b.y += b.speed * dt; if (b.y > 0.46) { b.y = -0.42; b.x = random(-0.45, 0.45); } }
      filmTexture.offset.x -= dt * 0.25;
    }
    function drawMoving() {
      drawGas();
      dropParticles.forEach((p, k) => put(drops, k, p.pos));
      drops.geometry.getAttribute("position").needsUpdate = true;
      drawBubbles();
    }
    // 처음 화면부터 가스가 통로 전체에 퍼져 있도록 미리 움직여 둔다.
    gasParticles.forEach((p, k) => { for (let n = (k / 420) * 400; n > 0; n--) moveGas(p, 0.05, LEVEL.base); });
    for (let n = 0; n < 30; n++) for (const p of dropParticles) moveDrop(p, 0.04, LEVEL.base);

    /* ----- 이름표와 치수선 ----- */
    const labels = [];
    function label(group, set, text, kind, place) {
      const node = document.createElement("span");
      node.className = "label3d " + (kind || "part");
      node.textContent = (kind ? `[${KINDS[kind].short}] ` : "") + text;
      box.append(node);
      const item = { group, set, node, place, show: false };
      labels.push(item);
      return item;
    }
    const LINES = { lit: { color: "#1757ac", dashSize: 1000, gapSize: 0 }, calc: { color: "#8a5200", dashSize: 0.05, gapSize: 0.03 }, asm: { color: "#8b2c6b", dashSize: 0.012, gapSize: 0.025 } };
    const dimLines = [];
    // 치수선: 문헌은 실선, 계산은 긴 점선, 가정은 짧은 점선
    function dimension(group, kind, text, from, to, tick) {
      const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), t = new THREE.Vector3(...tick);
      const g = new THREE.BufferGeometry().setFromPoints([a, b, a.clone().sub(t), a.clone().add(t), b.clone().sub(t), b.clone().add(t)]);
      const line = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ ...LINES[kind], depthTest: false }));
      line.computeLineDistances();
      line.renderOrder = 9;
      scene.add(line);
      dimLines.push({ group, line });
      label(group, "dims", text, kind, a.clone().lerp(b, 0.5));
    }
    const T = 0.04;
    dimension("body", "lit", "전체 길이 2,285", [0, 1.22, 0], [L, 1.22, 0], [0, T, 0]);
    dimension("body", "calc", "나선부 1,650", [0, 1.02, R], [H, 1.02, R], [0, T, 0]);
    dimension("body", "calc", "탈수부 635", [H, 1.02, R], [L, 1.02, R], [0, T, 0]);
    dimension("body", "lit", "외통 지름 900", [-0.18, 0, 0], [-0.18, 2 * R, 0], [0, 0, T]);
    dimension("body", "calc", "내통 지름 300", [-0.05, R - S.innerRadius, 0.02], [-0.05, R + S.innerRadius, 0.02], [0, 0, T]);
    dimension("body", "calc", "피치 550", [S.pitch, R, R + 0.03], [2 * S.pitch, R, R + 0.03], [0, T, 0]);
    dimension("body", "calc", "입구 폭 550", [0, 2 * R + 0.05, -INLET], [S.inletWidth, 2 * R + 0.05, -INLET], [0, T, 0]);
    dimension("body", "calc", "출구 지름 770", [L + OUTLET + 0.06, R - S.outletRadius, 0], [L + OUTLET + 0.06, R + S.outletRadius, 0], [0, 0, T]);
    const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
    label("body", "parts", "입구 덕트", "", v3(S.inletWidth / 2, 2 * R + 0.02, -INLET * 0.8));
    label("body", "parts", "외통", "", at(R, 1.25 * Math.PI, H * 0.78));
    label("body", "parts", "내통", "", v3(-0.02, R, 0));
    label("body", "parts", "나선 베인", "", at(R * 0.85, 1.6 * Math.PI, S.pitch * 1.3));
    const levelLabel = label("body", "always", "", "", v3(H * 0.92, LEVEL.base, 0.3));
    label("body", "parts", "처마판 (탈수부)", "", v3(H + S.dryLength * 0.4, 2 * R + 0.02, 0));
    label("body", "parts", "출구 (팬으로)", "", v3(L + OUTLET, R, 0));
    label("body", "parts", "수위 조절 수조", "", v3(SIDE.x, SIDE.y, SIDE.z + 0.15));
    const layerLabel = label("body", "layer", "", "", v3(H * 0.3, LEVEL.base, 0.42));
    layerLabel.node.classList.add("layer");
    const tankLabel = label("integrated", "always", "", "", v3(0, 0, 0));
    const needLabel = label("integrated", "need", "", "", v3(0, 0, 0));
    needLabel.node.classList.add("need");
    const sludgeLabel = label("separate", "always", "", "", v3(0, 0, 0));
    const airLabel = label("integrated", "parts", "산기관 (보조 폭기)", "", v3(0, 0, 0));
    const sludgeAirLabel = label("separate", "parts", "산기관 (폭기)", "", v3(0, 0, 0));
    label("body", "parts", "수막", "", at(R, 0.72 * Math.PI, H * 0.62));
    const blowerLabel = label("separate", "parts", "송풍기", "", v3(0, 0, 0));
    label("separate", "parts", "슬러지 호퍼 3칸", "", v3(H / 2, -S.hopperHeight * 0.5, 0.2));
    label("separate", "parts", "세정수 이송 배관", "", v3(L + 0.4, COLLECT, 0));
    dimension("separate", "lit", "전체 높이 2,765", [-0.45, FLOOR, 0], [-0.45, 2 * R, 0], [0, 0, T]);
    dimension("separate", "asm", "호퍼 높이 900", [-0.12, 0, openZ], [-0.12, -S.hopperHeight, openZ], [0, 0, T]);
    dimension("separate", "asm", "하부 여유 965", [-0.12, -S.hopperHeight, openZ], [-0.12, FLOOR, openZ], [0, 0, T]);
    dimension("separate", "asm", "호퍼 칸 550", [0, openY, R + 0.02], [S.hopperLength, openY, R + 0.02], [0, T, 0]);

    /* ----- 상태 ----- */
    // (view와 data는 위의 그리기 함수들이 실행될 때 읽는다)
    const view = { mode: "integrated", level: LEVEL.base, labels: "none", focus: "all", outline: true, layer: null };
    let data = null; // 마지막 정상 계산 결과

    const volumeText = (v) => v.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
    const visibleGroup = (group) => group === "body" || group === view.mode;
    function applyLabels() {
      // 좁은 화면의 전체 보기에서는 장치가 작아 부품 이름이 겹치므로 장치 보기에서만 보인다.
      const crowded = view.focus === "all" && box.clientWidth < 520;
      $("view3d-crowded").hidden = !(crowded && view.labels === "parts");
      for (const l of labels) l.show = l.set === "layer" ? view.layer !== null : view.labels !== "layer" && !(crowded && l.set === "parts") && visibleGroup(l.group) && (l.set === "always" || l.set === view.labels || (l.set === "need" && outline.visible));
      for (const d of dimLines) d.line.visible = view.labels === "dims" && visibleGroup(d.group);
    }

    const growBadge = document.createElement("div");
    growBadge.id = "view3d-grow";
    growBadge.hidden = true;
    box.append(growBadge);
    function layout() {
      if (!data) return;
      setLevel(view.level);
      // 분리형도 같은 장치라서, 기존 압력손실에 들어 있다고 보는 깊이로 그린다 [가정].
      const layerDepth = view.layer !== null && view.mode === "separate" ? Calc.LAYER_DEFAULTS.layerDepth : view.layer;
      const layerCut = setLayer(layerDepth, view.level);
      $("view3d-layer").hidden = layerDepth === null;
      if (layerDepth !== null) {
        const text = `물층 ${num(layerDepth, layerDepth % 1 ? 1 : 0)} mm`;
        layerLabel.node.textContent = text;
        layerLabel.place.set(H * 0.3, -0.06, 0.45); // 물층을 가리지 않게 바로 아래에 둔다
        $("view3d-layer").textContent = `${text}: 잘 보이도록 두께를 ${layerCut ? "내통에 닿기 직전까지" : LAYER_SCALE + "배로"} 과장해 그렸습니다. 위치와 모양은 가정입니다.`;
      }
      const size = Dims3D.tankBox(data.tankVolume);
      tank.userData.set(size, L / 2, 0, 0);
      const need = Dims3D.tankBox(data.requiredVolume), short = Dims3D.isShort(data.tankVolume, data.requiredVolume);
      integrated.visible = view.mode === "integrated";
      separate.visible = !integrated.visible;
      placeSeparate(need);
      outline.visible = short && view.outline;
      outline.scale.set(need.length, need.depth, need.width);
      outline.position.set(L / 2, -need.depth / 2, 0);
      grid.position.y = separate.visible ? FLOOR : -(outline.visible ? Math.max(size.depth, need.depth) : size.depth) - 0.004;
      $("view3d-outline").disabled = !short || separate.visible;
      $("view3d-outline-note").textContent = separate.visible ? "(일체형에서만 표시)" : short ? "" : "(현재 부피가 충분함)";
      needLabel.node.textContent = `현재 ${volumeText(data.tankVolume)} m³ / 필요 ${num(data.requiredVolume, 1)} m³`;
      needLabel.place.set(L / 2 + need.length * 0.22, -need.depth, need.width / 2);
      sludgeLabel.node.textContent = `별도 활성슬러지조 ${num(data.requiredVolume, 1)} m³ (필요 부피)`;
      sludgeLabel.place.set(TANK_X + need.length / 2, FLOOR + need.depth, 0);
      blowerLabel.place.copy(blower.position).setY(FLOOR + 0.45);
      tankLabel.node.textContent = outline.visible ? "일체형 수조" : `일체형 수조 ${volumeText(data.tankVolume)} m³`;
      tankLabel.place.set(L / 2 - size.length * 0.3, -size.depth, size.width / 2);
      levelLabel.node.textContent = `수위 ${num(view.level * 1000, 0)} mm`;
      levelLabel.place.y = view.level;
      const ratio = data.tankVolume / data.deviceTank; // 장치의 원래 수조와 비교한 배수
      growBadge.hidden = separate.visible || !(ratio > 1.05);
      if (!growBadge.hidden) growBadge.textContent = Mine.times(ratio);
      const speed = Dims3D.passageSpeed(data.flow, view.level);
      const state = Dims3D.speedState(speed);
      $("view3d-speed").textContent = !data.speedKnown ? "통로 풍속은 5번 형번만 계산합니다" : `통로 풍속 약 ${num(speed, 1)} m/s (허용 11~16 [문헌])`;
      airLabel.place.set(L / 2 + size.length * 0.42, -size.depth * 0.92, size.width * 0.3);
      sludgeAirLabel.place.set(TANK_X + need.length * 0.6, FLOOR + need.depth * 0.08, need.width * 0.3);
      const air = Dims3D.airShare(view.mode, data.oxygenShare);
      bubbles[view.mode].geometry.setDrawRange(0, Math.round(BUBBLES * air));
      $("view3d-air").textContent = separate.visible ? "폭기 기포 100%: 산소를 모두 별도 활성슬러지조의 폭기로 공급"
        : `보조 폭기 기포 ${num(air * 100, 1)}% = 100% − 산소 분담률 ${num(data.oxygenShare * 100, 1)}%`;
      const notes = [];
      if (!data.speedKnown) notes.push("그림은 5번 형번 한 대로 고정이며, 현재 유량에 맞는 형번의 모양이 아닙니다.");
      else if (state === "high") notes.push("이 유량이면 통로 풍속이 허용 상한을 넘습니다. 그림은 5번 형번 한 대로 고정이며, 실제로는 더 큰 장치나 여러 대가 필요합니다.");
      if (data.speedKnown && state === "low") notes.push("이 유량이면 통로 풍속이 허용 하한보다 느립니다. 그림은 5번 형번 한 대로 고정입니다.");
      const limited = (name, volume, b) => { if (b.limited) notes.push(`${name}가 너무 ${volume > b.drawn ? "커서" : "작아서"} 그림에서는 ${volumeText(b.drawn)} m³로 그렸습니다.`); };
      if (integrated.visible) limited("일체형 수조", data.tankVolume, size);
      if (separate.visible || outline.visible) limited("필요 부피", data.requiredVolume, need);
      $("view3d-notes").textContent = notes.join(" ");
      applyLabels();
    }

    /* ----- 시점 ----- */
    // 화면에 담을 점: 보이는 부품들의 꼭짓점
    function contentPoints() {
      scene.updateMatrixWorld(true);
      const points = [v3(L / 2, 2 * R + 0.35, 0)]; // 위쪽 치수선 자리
      const roots = view.focus === "all" ? parts() : view.mode === "separate" ? [body, ...separate.children.filter((o) => o !== sludgeTank && o !== drain && o !== blower)]
        : data && Dims3D.tankBox(data.tankVolume).length < 1.5 * L ? [body, tank] : [body]; // 장치만 한 수조는 함께 담는다
      for (const root of roots) if (root.visible) root.traverseVisible((o) => {
        const p = o.geometry && !o.userData.moving && o.geometry.getAttribute("position");
        if (p) for (let k = 0; k < p.count; k++) points.push(v3(0, 0, 0).fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld));
      });
      return points;
    }
    const parts = () => [body, integrated, separate];
    // 보는 방향은 그대로 두고, 모든 점이 들어오는 거리로 옮긴다.
    function fit(direction) {
      const points = contentPoints(), center = new THREE.Box3().setFromPoints(points).getCenter(v3(0, 0, 0));
      const dir = (direction || camera.position.clone().sub(controls.target)).normalize();
      camera.position.copy(center).add(dir);
      camera.lookAt(center);
      const right = v3(1, 0, 0).applyQuaternion(camera.quaternion), up = v3(0, 1, 0).applyQuaternion(camera.quaternion);
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tanH = tanV * camera.aspect;
      let distance = 0;
      for (const p of points) {
        p.sub(center);
        distance = Math.max(distance, p.dot(dir) + Math.max(Math.abs(p.dot(right)) / tanH, Math.abs(p.dot(up)) / tanV));
      }
      controls.target.copy(center);
      camera.position.copy(center).addScaledVector(dir, distance * 1.08);
      controls.update();
    }
    const FRONT = v3(-0.55, 0.42, 1);

    /* ----- 그리기 ----- */
    function placeLabels() {
      const w = box.clientWidth, h = box.clientHeight, used = [];
      for (const l of labels) {
        const p = l.show ? l.place.clone().project(camera) : null;
        const inside = p && p.z < 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
        l.node.hidden = !inside;
        if (!inside) continue;
        const lw = l.node.offsetWidth, lh = l.node.offsetHeight;
        const x = Math.min(Math.max(((p.x + 1) / 2) * w - lw / 2, 2), w - lw - 2);
        let y = Math.min(Math.max(((1 - p.y) / 2) * h - lh / 2, 2), h - lh - 2);
        // 겹치는 이름표는 위나 아래로 조금씩 비킨다.
        const hits = (top) => used.some((q) => x < q.x + q.w + 2 && x + lw + 2 > q.x && top < q.y + q.h + 1 && top + lh + 1 > q.y);
        for (let k = 1, base = y; hits(y) && k < 60; k++) {
          const next = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 6;
          if (next > 0 && next < h - lh) y = next;
        }
        used.push({ x, y, w: lw, h: lh });
        l.node.style.transform = `translate(${x}px, ${y}px)`;
      }
    }
    let queued = false;
    function draw() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; drawMoving(); renderer.render(scene, camera); placeLabels(); });
    }
    // 화면에 보이고 재생 중일 때만 계속 그린다.
    let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, onScreen = false, looping = false, last = 0, frames = 0;
    function loop(now) {
      if (!playing || !onScreen || $("view3d").hidden) { looping = false; return; }
      step(Math.min(0.05, (now - last) / 1000));
      last = now;
      frames++;
      drawMoving();
      renderer.render(scene, camera);
      requestAnimationFrame(loop);
    }
    function wake() {
      $("view3d-play").textContent = playing ? "정지" : "재생";
      if (looping || !playing || !onScreen) return;
      looping = true;
      requestAnimationFrame((now) => { last = now; loop(now); });
    }

    let shown = null; // 화면에 보이는 그림의 크기
    function resize() {
      const width = box.clientWidth, height = box.clientHeight;
      if (!width || !height) return;
      // 결론 화면에서 돌아온 경우. 보던 시점을 그대로 둔다.
      if (shown && shown.width === width && shown.height === height) { applyLabels(); draw(); return; }
      shown = { width, height };
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyLabels();
      fit();
      draw();
    }

    /* ----- 간단 화면: 물층만 눈에 띄게 하고 나머지는 흐리게 ----- */
    const FADED = [[MAT.inner, 0.3], [MAT.vane, 0.28], [MAT.plate, 0.25], [MAT.sludge, 0.18], [MAT.water, 0.25], [surfaceMaterial, 0.25], [filmMaterial, 0.08]].map(([material, opacity]) => ({ material, opacity, before: { opacity: material.opacity, transparent: material.transparent, depthWrite: material.depthWrite } }));
    const bigTank = () => data && Dims3D.tankBox(data.tankVolume).length >= 1.5 * L;
    let kept = null; // 자세히 화면에서 보던 방식. 값은 모든 화면이 같은 것을 쓴다
    function enterSimple(on) {
      if (on === Boolean(kept)) return false;
      if (on) {
        const { mode, labels, focus, outline } = view;
        kept = { mode, labels, focus, outline };
        Object.assign(view, { mode: "integrated", labels: "layer", focus: bigTank() ? "all" : "body", outline: false });
      } else {
        Object.assign(view, kept);
        kept = null;
      }
      for (const { material, opacity, before } of FADED) {
        Object.assign(material, on ? { opacity, transparent: true, depthWrite: false } : before);
        material.needsUpdate = true;
      }
      drops.visible = !on;
      return true;
    }

    /* ----- 계산 화면과 연결 ----- */
    const setLayerDepth = (depth) => { if (depth !== null && depth !== view.layer && playing) glow.layer = 1; view.layer = depth; };
    /* 바꾼 값에 해당하는 부품만 강조한다. 시점은 그대로 두어 다른 부품이 움직여 보이지 않게 한다. */
    let seen = null; // 마지막으로 받은 입력
    const AIR_KEYS = ["oxygenShare", "kla", "alpha", "doSaturation", "doOperating", "contactEfficiency"];
    const NAMES = { layer: "물층", tank: "수조", need: "필요 반응조 부피", level: "수위", bubbles: "폭기 기포" };
    function showChange(earlier, before, r) {
      const now = r.input, changed = Object.keys(now).filter((k) => now[k] !== earlier.input[k] && !(Number.isNaN(now[k]) && Number.isNaN(earlier.input[k])));
      if (!changed.length && earlier.level === r.drawing.level) return;
      if (changed.length > 5) { // 프리셋처럼 한꺼번에 바뀐 경우
        $("view3d-changed").textContent = "여러 값이 함께 바뀌었습니다.";
        if (view.focus === "all") fit();
        return;
      }
      const together = view.mode === "integrated", parts = [];
      if (together && changed.includes("layerDepth") && view.layer !== null) parts.push("layer");
      if (together && before.tankVolume !== data.tankVolume) parts.push("tank");
      if (before.requiredVolume !== data.requiredVolume && (!together || outline.visible)) parts.push("need");
      if (earlier.level !== r.drawing.level && r.drawing.level !== null) parts.push("level");
      if (together && changed.some((k) => AIR_KEYS.includes(k))) parts.push("bubbles");
      $("view3d-changed").textContent = parts.length ? "바뀐 부품: " + parts.map((p) => NAMES[p]).join(", ") : "이 값은 그림에 나타나지 않습니다.";
      lightUp(parts);
    }
    // 전체 보기에서 수조가 그림 밖으로 나가면 알린다.
    function checkFrame() {
      let out = false;
      if (data && view.focus === "all" && shown) {
        camera.updateMatrixWorld();
        const part = view.mode === "separate" ? sludgeTank : tank, size = part.children[0].scale;
        for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
          const p = v3(x * size.x, y * size.y, z * size.z).add(part.position).project(camera);
          if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) out = true;
        }
      }
      $("view3d-out-note").textContent = out ? '수조가 그림 밖으로 나갔습니다. "전체 보기"를 누르면 다 보입니다.' : "";
    }

    /* "필요한 만큼 맞추기": 수조가 눈에 보이게 천천히 커진다. 길이가 고르게 늘도록 세제곱근으로 바꾼다. */
    let growth = null;
    const GROW_MS = 1800;
    addEventListener("tank-fit", ({ detail: { from, to } }) => {
      if (!data) return;
      if (view.mode !== "integrated") document.querySelector("[data-process=integrated]").click();
      const start = growth ? growth.now : from;
      growth = { from: start, to, now: start, began: null, smooth: !matchMedia("(prefers-reduced-motion: reduce)").matches };
      data.tankVolume = Math.max(start, to); // 가장 큰 모습이 다 들어오는 거리에서 보여 준다
      view.focus = "all";
      layout();
      fit(FRONT.clone());
      data.tankVolume = start;
      layout();
      requestAnimationFrame(growStep);
    });
    function growStep(time) {
      if (!growth) return;
      growth.began ??= time;
      const part = growth.smooth ? Math.min(1, (time - growth.began) / GROW_MS) : 1, ease = part * part * (3 - 2 * part);
      const a = Math.cbrt(growth.from), b = Math.cbrt(growth.to);
      growth.now = part === 1 ? growth.to : (a + (b - a) * ease) ** 3;
      data.tankVolume = growth.now;
      layout();
      $("view3d-changed").textContent = "바뀐 부품: 수조";
      if (part < 1) {
        lightUp(["tank"]);
        requestAnimationFrame(growStep);
      } else {
        const shrunk = growth.to < growth.from;
        growth = null;
        if (shrunk) { if (kept && !bigTank()) view.focus = "body"; fit(FRONT.clone()); }
      }
      checkFrame();
      draw();
    }

    function receive() {
      const s = globalThis.SimpleState, turned = enterSimple(Boolean(s && s.active));
      const r = globalThis.SimResult;
      $("view3d-stale").hidden = !r || r.ok;
      if (!r || !r.ok) { if (turned) { layout(); draw(); } return; } // 입력이 틀리면 마지막 정상 그림을 남기고 알린다
      const before = data, earlier = seen;
      seen = { input: r.input, level: r.drawing.level };
      data = { flow: r.input.flow, tankVolume: r.input.tankVolume, requiredVolume: r.values.requiredVolume, oxygenShare: r.values.oxygenShare, speedKnown: r.drawing.speedKnown, deviceTank: Mine.deviceTank(r.input) };
      if (r.drawing.level !== null) {
        view.level = r.drawing.level;
        $("view3d-level").value = view.level * 1000;
        $("view3d-level-value").textContent = num(view.level * 1000, 0) + " mm";
      }
      setLayerDepth(r.input.shareMode === "kla" && r.input.klaVolumeMode === "contactVolume" ? r.input.layerDepth : null);
      if (growth) data.tankVolume = growth.now;
      layout();
      if (turned) {
        if (kept) view.focus = bigTank() ? "all" : "body";
        fit(FRONT.clone());
      } else if (kept && !growth && view.focus !== (bigTank() ? "all" : "body")) { // 수조가 되돌아온 경우
        view.focus = bigTank() ? "all" : "body";
        fit(FRONT.clone());
      } else if (growth) { /* 크기가 바뀌는 동안에는 growStep이 그린다 */ }
      else if (!before || !earlier) { if (view.focus === "all") fit(); }
      else showChange(earlier, before, r);
      checkFrame();
      draw();
    }

    function choose(name, onChange) {
      for (const input of document.querySelectorAll(`[name=${name}]`)) input.addEventListener("change", () => { onChange(input.value); draw(); });
    }
    choose("view3d-labels", (value) => {
      view.labels = value;
      if (value === "dims" && view.focus === "all") { view.focus = "body"; fit(FRONT.clone()); } // 멀리서는 치수 글자가 겹친다
      applyLabels();
    });
    for (const b of document.querySelectorAll("[data-process]")) b.addEventListener("click", () => {
      view.mode = b.dataset.process;
      for (const o of document.querySelectorAll("[data-process]")) o.setAttribute("aria-pressed", o === b);
      layout();
      fit();
      draw();
    });
    $("view3d-outline").addEventListener("change", () => { view.outline = $("view3d-outline").checked; layout(); if (view.focus === "all") fit(); draw(); });
    $("view3d-level").addEventListener("input", () => { view.level = $("view3d-level").valueAsNumber / 1000; $("view3d-level-value").textContent = $("view3d-level").value + " mm"; layout(); draw();
      dispatchEvent(new CustomEvent("level-input", { detail: $("view3d-level").valueAsNumber })); }); // 계산 화면의 풍속 경고에도 쓴다
    $("view3d-play").addEventListener("click", () => { playing = !playing; wake(); });
    new IntersectionObserver((list) => { onScreen = list[list.length - 1].isIntersecting; wake(); }).observe(box);
    wake();
    $("view3d-all").addEventListener("click", () => { view.focus = "all"; applyLabels(); fit(FRONT.clone()); draw(); });
    $("view3d-inside").addEventListener("click", () => { view.focus = "body"; applyLabels(); fit(FRONT.clone()); draw(); });
    const zoom = (k) => { camera.position.sub(controls.target).multiplyScalar(k).add(controls.target); controls.update(); draw(); };
    $("view3d-in").addEventListener("click", () => zoom(0.8));
    $("view3d-out").addEventListener("click", () => zoom(1.25));

    controls.addEventListener("change", () => { draw(); checkFrame(); });
    // 그래픽 장치가 끊기면 멈춘 그림 대신 안내를 보인다.
    renderer.domElement.addEventListener("webglcontextlost", () => fail("3D 연결 끊김"));
    $("view3d-fail").hidden = true;
    $("view3d").hidden = false;
    camera.position.copy(FRONT);
    addEventListener("sim-result", receive);
    addEventListener("simple-change", receive);
    receive();
    new ResizeObserver(resize).observe(box);
    resize();

    /* ----- 결론 화면용 정지 그림 두 장 ----- */
    // 분리형과 일체형을 같은 각도와 거리로 그려 이미지로 돌려주고, 보던 화면은 원래대로 되돌린다.
    function snapshot({ flow, volume, oxygenShare, level }, width = 800, height = 500) {
      if ($("view3d").hidden || !data) return null;
      const back = shown || { width, height }; // 아직 화면에 보인 적이 없으면 처음 보일 때 크기를 다시 맞춘다
      const saved = { view: { ...view }, data, position: camera.position.clone(), target: controls.target.clone(), aspect: camera.aspect };
      const setCamera = (aspect) => { camera.aspect = aspect; camera.updateProjectionMatrix(); };
      const images = {};
      for (const k of Object.keys(glow)) glow[k] = 0; // 강조가 남은 채로 찍히지 않게 한다
      fadeGlow(0);
      try {
        data = { flow, tankVolume: volume, requiredVolume: volume, oxygenShare, speedKnown: true };
        Object.assign(view, { labels: "none", focus: "all", outline: false, layer: null, level: level ?? LEVEL.base });
        renderer.setSize(width, height);
        setCamera(width / height);
        const shots = ["separate", "integrated"].map((mode) => {
          view.mode = mode;
          layout();
          fit(FRONT.clone());
          return { mode, target: controls.target.clone(), distance: camera.position.distanceTo(controls.target) };
        });
        const distance = Math.max(...shots.map((s) => s.distance)); // 더 멀리서 봐야 하는 쪽에 맞춘다
        for (const { mode, target } of shots) {
          view.mode = mode;
          layout();
          controls.target.copy(target);
          camera.position.copy(target).addScaledVector(FRONT.clone().normalize(), distance);
          controls.update();
          drawMoving();
          renderer.render(scene, camera);
          images[mode] = renderer.domElement.toDataURL("image/png");
        }
      } finally {
        Object.assign(view, saved.view);
        data = saved.data;
        renderer.setSize(back.width, back.height);
        setCamera(saved.aspect);
        layout();
        controls.target.copy(saved.target);
        camera.position.copy(saved.position);
        controls.update();
        draw();
      }
      return images;
    }

    globalThis.View3D = {
      snapshot,
      // 화면 확인용. 그린 물체의 실제 크기를 읽는다.
      inspect() {
        scene.updateMatrixWorld(true);
        const size = (o) => o.scale.toArray();
        return { mode: view.mode, tank: size(tank.children[0]), sludge: size(sludgeTank.children[0]), outline: outline.visible ? size(outline) : null,
          bubbles: bubbles[view.mode].geometry.drawRange.count, frames, playing, layer: layerGroup.visible ? { depth: view.layer, height: layerHeight } : null, simple: Boolean(kept), glow: { ...glow }, camera: camera.position.toArray(), changed: $("view3d-changed").textContent,
          // 나선 통로의 가스가 물이나 벽 속으로 들어가지 않는지
          gasOutside: gasParticles.filter((p) => p.stage === "helix" && (p.pos.y < view.level - 1e-6 || Math.hypot(p.pos.y - R, p.pos.z) > R || Math.hypot(p.pos.y - R, p.pos.z) < S.innerRadius)).length,
          stages: ["in", "helix", "dry"].map((s) => gasParticles.filter((p) => p.stage === s).length), gas: gasParticles.map((p) => p.pos.x + p.pos.y + p.pos.z).slice(0, 5),
          integrated: integrated.visible, separate: separate.visible, geometries: renderer.info.memory.geometries, level: surfaceWater.geometry.getAttribute("position").getY(0), labels: labels.filter((l) => !l.node.hidden).map((l) => l.node.textContent),
          dims: dimLines.filter((d) => d.line.visible).length, triangles: renderer.info.render.triangles };
      },
    };
  }

  try { renderDims(); } catch (e) { /* 치수 파일이 없어도 계산 화면은 그대로 쓴다 */ }
  // 계산 화면이 먼저 그려진 다음에 시작한다.
  requestAnimationFrame(() => setTimeout(() => {
    try { start(); } catch (e) { fail(String(e)); }
  }, 0));
})();
