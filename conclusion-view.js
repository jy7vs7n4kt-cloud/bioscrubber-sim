// 결론 화면. conclusion.js의 결과를 그리기만 한다. 계산 화면이 보내는 "sim-result"를 받아 같은 입력을 쓴다.
// 맨 위의 결론은 verdict-view.js가 그리고, 여기서는 고정 조건의 비교표만 그린다.
(function () {
  "use strict";
  if (typeof Conclusion === "undefined") return; // 버튼을 숨긴 채 계산 화면만 쓴다
  const $ = (id) => document.getElementById(id);
  const num = (v, d = 0) => v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k in node ? (node[k] = v) : node.setAttribute(k, v);
    node.append(...children);
    return node;
  }
  // 차이는 작을 수 있어 0.1 kW보다 작으면 소수 셋째 자리까지 적는다.
  const small = (v) => num(v, v !== 0 && Math.abs(v) < 0.1 ? 3 : 2);
  const percent = (v) => num(v * 100, 1) + "%";
  const volume = (v) => num(v, v < 10 ? 2 : 1);
  const box = $("conclusion");
  let shot = ""; // 마지막으로 그린 3D 그림의 조건
  let timer = 0;

  // 구간은 "0.02~0.10"처럼 양 끝을 함께 적는다. 아주 작은 값은 0으로 보이지 않게 자릿수를 늘린다.
  const rangeText = (path, pick, format) => {
    const [low, high] = [path.low, path.high].map((p) => format(pick(p)));
    return low === high ? low : low + "~" + high;
  };
  const fine = (v) => num(v, v !== 0 && Math.abs(v) < 0.001 ? 4 : 3);
  const finePercent = (v) => num(v * 100, v === 0 || Math.abs(v) >= 0.001 ? 1 : Math.abs(v) >= 0.0001 ? 2 : 3);
  const shareRange = (path) => rangeText(path, (p) => p.oxygenShare, finePercent) + "%";
  const savingRange = (path) => rangeText(path, (p) => p.saving, fine);
  const rateRange = (path) => rangeText(path, (p) => p.savingRate, finePercent) + "%";
  const line = (...cells) => el("tr", {}, ...cells.map((t, k) => el(k ? "td" : "th", {}, t)));
  const fill = (id, head, rows) => $(id).replaceChildren(
    el("thead", {}, el("tr", {}, ...head.map((t) => el("th", {}, t)))), el("tbody", {}, ...rows.map((r) => line(...r))));
  const SURFACE = "수면 접촉", LAYER = "물층 통과 (팀의 가정)";

  // 계산 화면 맨 위의 비교표. 왼쪽에서 어느 방식을 골라도 두 경우를 함께 보여 준다.
  function renderPaths(input) {
    const c = Conclusion.contactCases(input);
    $("paths").hidden = !c.ok;
    document.querySelector("[data-tab=paths]").hidden = !c.ok;
    $("paths-max").textContent = c.ok ? Plain.say(`공기가 수면만 스치면 아끼는 비율은 최대 ${finePercent(c.surface.high.savingRate)}%입니다.`, `수면 접촉의 절감률은 최대 ${finePercent(c.surface.high.savingRate)}%입니다.`) : "";
    if (!c.ok) return;
    fill("paths-table", ["항목", SURFACE, LAYER, "폭기 전부 대체 (상한)"], [
      ["KLa (h⁻¹)", c.surface.kla.join("~"), c.layer.kla.join("~"), "–"],
      ["접촉용적 (m³)", num(c.surface.volume, 2), num(c.layer.volume, 3), "–"],
      ["산소 분담률", shareRange(c.surface), shareRange(c.layer), "100%"],
      ["절감 전력 (kW)", savingRange(c.surface), savingRange(c.layer), num(c.limit, 2)],
      ["절감률", rateRange(c.surface), rateRange(c.layer), finePercent(c.aerationFraction) + "%"],
    ]);
    $("paths-note").textContent = `추가 압력손실 0 Pa, 추가 펌프 0 kW, 혼합액 보정계수 ${num(c.alpha, 1)}, 물층 ${num(c.depth)} mm(정수두 약 ${num(c.head)} Pa)로 고정한 값입니다 [가정]. 왼쪽의 입력칸은 이 표에 쓰지 않습니다. 수면 접촉의 KLa는 환산값, 물층 통과의 KLa는 Voinov 2013의 그래프에서 이 장치의 풍속 14.5 m/s 부근을 읽은 근사값입니다.`;
  }

  function renderCompare(c, p) {
    const s = c.separate, tank = volume(c.integrated.tank);
    const total = (path, key) => rangeText({ low: path.high, high: path.low }, (q) => q.integrated[key], (v) => num(v, 2)); // 분담률이 높을수록 전력이 작다
    const power = (name, key) => [name + " (kW)", num(s[key], 2), total(p.surface, key), total(p.layer, key)];
    fill("c-table", ["항목", "분리형", "일체형: " + SURFACE, "일체형: " + LAYER], [
      ["수조 부피 (m³)", `장치 수조 ${volume(s.deviceTank)} + 활성슬러지조 ${volume(s.sludgeTank)}`, tank, tank],
      power("팬 전력", "fan"),
      ...(s.pump > 0 ? [power("펌프 전력", "pump")] : []),
      power("폭기 전력, 일체형은 보조 폭기", "aeration"),
      power("합계", "total"),
      ["분리형과의 차이 (kW)", "–", savingRange(p.surface), savingRange(p.layer)],
      ["분리형 합계에 대한 비율", "–", rateRange(p.surface), rateRange(p.layer)],
    ]);
    $("c-table").querySelector("tbody tr:nth-last-child(3)").className = "total";
    $("c-basis").textContent = `수면 접촉은 KLa ${p.surface.kla.join("~")} h⁻¹에 접촉용적 ${num(p.surface.volume, 2)} m³, 물층 통과는 KLa ${p.layer.kla.join("~")} h⁻¹에 접촉용적 ${num(p.layer.volume, 3)} m³(물층 ${num(p.depth)} mm)로 계산했고, 둘 다 혼합액 보정계수 ${num(p.alpha, 1)}를 곱했습니다 [가정]. 물층 통과의 KLa는 Voinov 2013의 그래프에서 이 장치의 풍속 14.5 m/s 부근을 읽은 근사값입니다.`;
    $("c-cap-separate").textContent = `분리형: 세정집진기 + 활성슬러지조 ${volume(s.sludgeTank)} m³`;
    $("c-cap-integrated").textContent = `조건을 맞춘 일체형: 수조 ${tank} m³`;
  }

  // 전체를 100%로 본 막대 하나
  function shareBar(id, label, parts) {
    const used = parts.filter((p) => p.value > 0);
    const bar = el("div", { className: "bar", role: "img", "aria-label": `${label}: ` + used.map((p) => `${p.name} ${percent(p.value)}`).join(", ") });
    for (const p of used) {
      const seg = el("div", { className: "seg" });
      seg.style.width = p.value * 100 + "%";
      seg.style.background = p.color;
      bar.append(seg);
    }
    $(id).replaceChildren(bar, el("ul", { className: "c-parts" }, ...used.map((p) => {
      const key = el("i", { className: "key" });
      key.style.background = p.color;
      return el("li", {}, key, p.name + " ", el("strong", {}, percent(p.value)));
    })));
  }

  function renderShares(c, p) {
    shareBar("c-power", "분리형의 전력 구성", [
      { name: "팬", value: c.powerShare.fan, color: "var(--fan)" },
      { name: "펌프", value: c.powerShare.pump, color: "var(--pump)" },
      { name: "폭기", value: c.powerShare.aeration, color: "var(--aeration)" },
    ]);
    for (const [id, name, path] of [["c-oxygen-surface", "수면 접촉", p.surface], ["c-oxygen-layer", "물층 통과", p.layer]]) {
      shareBar(id, `일체형의 산소 공급, ${name} KLa ${path.kla[1]}`, [
        { name, value: path.high.oxygenShare, color: "var(--contact)" },
        { name: "보조 폭기", value: 1 - path.high.oxygenShare, color: "var(--aeration)" },
      ]);
      $(id + "-title").textContent = `${name}: KLa ${path.kla[1]} h⁻¹일 때 (구간 전체는 ${shareRange(path)})`;
    }
  }

  function renderOptions(c, p, input) {
    const { fanEfficiency, pressureLoss } = Conclusion.TARGETS;
    const rows = [
      ["일체형: " + SURFACE, `산소 분담률 ${shareRange(p.surface)} [가정]`, p.surface, "var(--contact)"],
      ["일체형: " + LAYER, `산소 분담률 ${shareRange(p.layer)} [가정]`, p.layer, "var(--contact)"],
      ["일체형: 폭기를 전부 대체했을 때의 상한", "산소 분담률 100%, 추가 압력손실 0으로 본 값 [가정]", c.options.limit, "var(--contact)"],
      [`팬 효율 ${c.options.fanEfficiency === null ? "" : num(input.fanEfficiency, 2) + " → "}${num(fanEfficiency, 2)}`, `${num(fanEfficiency, 2)}은 예시로 든 값 [가정]`, c.options.fanEfficiency, "var(--fan)", `현재 ${num(input.fanEfficiency, 2)}`],
      [`세정집진기 압력손실 ${c.options.pressureLoss === null ? "" : num(input.pressureLoss) + " → "}${num(pressureLoss)} Pa`, `${num(pressureLoss)} Pa은 예시로 든 값 [가정]`, c.options.pressureLoss, "var(--fan)", `현재 ${num(input.pressureLoss)} Pa`],
    ];
    const isRange = (v) => v !== null && typeof v === "object";
    const longest = Math.max(...rows.map((r) => (isRange(r[2]) ? r[2].high.saving : r[2] ?? 0)));
    $("c-options").replaceChildren(...rows.map(([name, note, value, color, now]) => {
      const bar = el("div", { className: "bar", "aria-hidden": "true" });
      const piece = (size, opacity) => {
        const seg = el("div", { className: "seg" });
        seg.style.width = (longest > 0 ? (size / longest) * 100 : 0) + "%";
        seg.style.background = color;
        seg.style.opacity = opacity;
        bar.append(seg);
      };
      if (isRange(value)) { piece(value.low.saving, 1); piece(value.high.saving - value.low.saving, 0.5); } else piece(value ?? 0, 1);
      return el("li", {}, el("div", { className: "c-name" }, el("strong", {}, name), el("small", {}, note)),
        bar, el("strong", { className: "c-value" }, value === null ? `해당 없음 (${now})` : (isRange(value) ? savingRange(value) : small(value)) + " kW"));
    }));
  }

  // 지금 입력과 농도가 다른 경우
  function renderConcentration(input) {
    const { now, other } = Conclusion.concentrationPair(input);
    const both = (name, f) => [name, f(now), f(other)];
    const direct = (q) => q.input.loadMode === "bod";
    fill("c-dense", ["항목", "지금 입력", "비교 조건"], [
      both("유기물 농도 (mg/m³)", (q) => (direct(q) ? `BOD 직접 입력 ${num(q.input.bodDaily, 1)} kg/일` : num(q.input.concentration, q.input.concentration % 1 ? 1 : 0))),
      both("BOD 환산계수", (q) => (direct(q) ? "–" : num(q.input.oxygenCoeff, 2))),
      both("팬 전력 (kW)", (q) => num(q.base.fan, 2)),
      both("분리형의 폭기 전력 (kW)", (q) => num(q.base.aeration, 2)),
      both("전체에서 폭기의 비율", (q) => percent(q.aerationFraction)),
      both("필요 반응조 부피 (m³)", (q) => volume(q.requiredVolume)),
      both(`산소 분담률: ${SURFACE}`, (q) => shareRange(q.surface)),
      both(`산소 분담률: ${LAYER}`, (q) => shareRange(q.layer)),
      both(`절감 전력 (kW): ${SURFACE}`, (q) => savingRange(q.surface)),
      both(`절감 전력 (kW): ${LAYER}`, (q) => savingRange(q.layer)),
    ]);
  }

  // 3D 그림 두 장. 값을 움직이는 동안에는 다시 그리지 않고, 멈춘 뒤 한 번만 그린다.
  function renderShots(c, p, r) {
    const data = { flow: r.input.flow, volume: c.integrated.tank, oxygenShare: p.surface.high.oxygenShare, level: r.drawing.level };
    const key = JSON.stringify(data);
    clearTimeout(timer);
    if (key === shot) return;
    timer = setTimeout(() => {
      let images = null;
      try { images = globalThis.View3D ? View3D.snapshot(data) : null; } catch (e) { images = null; }
      $("c-shots").hidden = !images;
      $("c-shot-fail").hidden = Boolean(images);
      if (!images) return;
      shot = key;
      $("c-img-separate").src = images.separate;
      $("c-img-integrated").src = images.integrated;
      const { limited, drawn } = Dims3D.tankBox(data.volume);
      $("c-shot-limit").hidden = !limited;
      $("c-shot-limit").textContent = limited ? `수조가 그림의 범위를 벗어나 ${volume(drawn)} m³로 그렸습니다.` : "";
    }, 150);
  }

  function render() {
    const r = globalThis.SimResult;
    if (box.hidden) {
      if (r && r.ok) renderPaths(r.input);
      return;
    }
    const c = r && r.ok ? Conclusion.build(r.input) : null;
    const p = c && c.ok ? Conclusion.contactCases(r.input) : null;
    const ok = Boolean(p && p.ok);
    $("c-error").hidden = ok;
    $("c-body").hidden = !ok;
    if (!ok) {
      clearTimeout(timer);
      $("c-error").querySelector("ul").replaceChildren(...[...$("input-error").querySelectorAll("li")].map((li) => li.cloneNode(true)));
      return;
    }
    // 이 화면의 조건(추가 압력손실 0)으로 운전 범위를 확인한다. 이유는 계산 화면에 자세히 나온다.
    const outside = r.input.deviceLink === "on" && Device.check({ flow: r.input.flow, pressure: r.input.pressureLoss, level: r.drawing.level ?? undefined }).length > 0;
    $("c-range").hidden = !outside;
    if (!$("c-fixed").open) return; // 접혀 있으면 3D 그림까지 만들 필요가 없다
    renderCompare(c, p);
    renderShares(c, p);
    renderOptions(c, p, r.input);
    renderConcentration(r.input);
    renderShots(c, p, r);
  }

  function showInputs(show) {
    $("app").classList.toggle("no-inputs", !show);
    $("c-inputs").textContent = show ? "입력칸 숨기기" : "입력칸 보기";
    $("c-inputs").setAttribute("aria-expanded", show);
  }
  function choose(name) {
    const on = name === "conclusion";
    document.body.classList.toggle("concluding", on);
    box.hidden = !on;
    document.querySelector(".output").hidden = on;
    for (const b of document.querySelectorAll("[data-screen]")) b.setAttribute("aria-pressed", b.dataset.screen === name);
    // 좁은 화면에서는 입력칸이 결과보다 위에 오므로 숨긴 채 시작한다.
    showInputs(!on || innerWidth > 960);
    render();
  }

  for (const b of document.querySelectorAll("[data-screen]")) b.addEventListener("click", () => choose(b.dataset.screen));
  $("c-inputs").addEventListener("click", () => showInputs($("app").classList.contains("no-inputs")));
  addEventListener("sim-result", render);
  $("c-fixed").addEventListener("toggle", render);
  document.querySelector("[data-screen=conclusion]").hidden = false;
  $("screens").hidden = false;
  render(); // 첫 계산은 이 파일보다 먼저 끝나 있다
})();
