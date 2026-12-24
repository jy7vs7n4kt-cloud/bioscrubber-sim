// 간단 화면 그리기와 화면 전환. 입력은 app.js가 보내는 것을 그대로 쓴다. 이 파일이 없으면 자세히 화면이 바로 열린다.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const num = (v, d = 0) => v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const { base, max } = Simple.DEPTH;
  const slider = $("s-depth"), card = $("view3d-card"), detailPlace = card.parentNode;
  const slides = [...document.querySelectorAll("[data-slide]")];
  const percent = (v) => num(v * 100, 1) + "%";
  let screen = "simple", page = 0, low = base, high = max;

  // 막대는 32~50 mm. 다른 화면에서 넣은 깊이가 그 밖이면 거기까지 늘린다. 움직이는 동안에는 바꾸지 않는다.
  function span(input) {
    low = Math.min(base, Math.floor(input.layerDepth));
    high = Math.max(max, Math.ceil(input.layerDepth));
    slider.min = low;
    slider.max = high;
  }

  /* 1장. 기대와 실제 */
  function renderHope(input, v, changed) {
    const hope = Mine.hope(input);
    $("s-hope").textContent = percent(hope.savingRate);
    $("s-hope-detail").textContent = percent(hope.savingRate);
    $("s-hope-money").textContent = `${num(hope.netSaving, 2)} kW · ${Plain.money(hope.annualSaving)}`;
    $("s-actual").textContent = (v.netSaving < 0 ? "−" : "") + percent(Math.abs(v.savingRate));
    $("s-actual").className = v.netSaving < 0 ? "loss" : "";
    $("s-actual-money").textContent = `${Plain.power(v.netSaving)} · ${Plain.money(v.annualSaving)}`;
    $("s-actual-basis").textContent = changed ? "내가 바꾼 값으로" : "유리하게 잡아도";
    $("s-actual-detail").textContent = input.shareMode === "kla" ? `산소전달계수(KLa) ${num(input.kla, input.kla % 1 ? 1 : 0)} h⁻¹, 혼합액 보정계수 ${num(input.alpha, 2)}입니다. 기준값의 KLa 340은 자료에서 읽은 120~340 h⁻¹의 위 끝입니다.` : "";
    $("s-hope-bar").style.width = "100%";
    $("s-actual-bar").style.width = hope.netSaving > 0 ? Math.min(100, Math.max(0, (v.netSaving / hope.netSaving) * 100)) + "%" : 0;
  }

  /* 2장. 직접 해보기. 눈금은 막대의 양 끝에 맞춰 고정한다. */
  function renderTry(input, v, warnings) {
    const through = input.shareMode === "kla" && input.klaVolumeMode === "contactVolume";
    slider.disabled = !through;
    $("s-no-layer").hidden = through;
    $("s-depth-value").textContent = through ? num(input.layerDepth, input.layerDepth % 1 ? 1 : 0) + " mm" : "–";
    slider.value = input.layerDepth;
    slider.setAttribute("aria-valuetext", input.layerDepth + " mm");
    const even = through ? Mine.breakEven(input, Math.max(low, base), high) : null;
    $("s-even").hidden = $("s-spots").hidden = $("s-best").hidden = !through;
    if (through) {
      const best = Mine.bestDepth(input);
      $("s-spots").firstChild.style.left = Math.min(1, Math.max(0, (best - low) / (high - low))) * 100 + "%";
      $("s-best-note").textContent = `${Plain.say("가장 좋은 곳", "최적값")} ${best} mm. 그래도 ${Plain.money(Mine.run(Mine.withDepth(input, best)).annualSaving)}`;
      const at = even === null ? low : even;
      $("s-even").textContent = even === null ? "이 막대 안에서는 손해가 나지 않음" : even <= Math.max(low, base) ? "▲ 어느 깊이에서도 손해" : `▲ 약 ${num(even, 1)} mm부터 손해`;
      $("s-even").style.left = Math.min(((at - low) / (high - low)) * 100, 55) + "%";
    }
    const ends = through ? [low, high].map((d) => Mine.run(Mine.withDepth(input, d)).integrated.total) : [];
    $("s-pressure").textContent = input.addedPressure > 0 ? `${num(input.addedPressure)} Pa 늘었습니다` : "그대로입니다";
    GhostBars.render($("s-bars"), GhostBars.powerRows(v.base, v.integrated), Math.max(v.base.total, v.integrated.total, ...ends));
    $("s-net").className = Math.abs(v.annualSaving) < 1000 ? "yellow" : v.netSaving > 0 ? "green" : "red";
    $("s-net").textContent = Plain.money(v.annualSaving);
    const others = warnings.filter((w) => w !== "수조 부피 부족"); // 수조는 3D 아래에 따로 보여 준다
    $("s-warn").textContent = others.length ? "⚠ " + others.join(", ") : "";
  }

  function render() {
    if ($("simple").hidden) return;
    const r = globalThis.SimResult;
    $("s-error").hidden = r.ok;
    slides.forEach((s, k) => { s.hidden = !r.ok || k !== page; });
    if (!r.ok) return;
    if (r.input.layerDepth < low || r.input.layerDepth > high) span(r.input);
    renderHope(r.input, r.values, Mine.changes(r.input).length > 0);
    renderTry(r.input, r.values, r.warnings);
  }

  function turn(to, focus) {
    page = Math.min(Math.max(to, 0), slides.length - 1);
    render();
    placeCard();
    $("s-prev").disabled = page === 0;
    $("s-count").textContent = `${page + 1} / ${slides.length}`;
    $("s-next").textContent = page === slides.length - 1 ? "자세히 보기" : "다음";
    if (focus) {
      scrollTo(0, 0);
      slides[page].querySelector("h2").focus({ preventScroll: true });
    }
  }
  $("s-prev").addEventListener("click", () => turn(page - 1, true));
  $("s-next").addEventListener("click", () => {
    if (page < slides.length - 1) return turn(page + 1, true);
    document.querySelector("[data-screen=calc]").click();
    scrollTo(0, 0);
  });

  // 입력은 app.js 한 곳에만 있다. 막대를 움직이면 알리고, 결과가 돌아오면 그린다.
  slider.addEventListener("input", () => dispatchEvent(new CustomEvent("value-input", { detail: { layerDepth: slider.valueAsNumber } })));

  // 3D 그림은 하나라서 보는 자리로 옮긴다. 자세히 화면이 아니면 단추와 설명을 뺀 간단한 모습이다.
  function placeCard() {
    const compact = screen !== "calc";
    const place = !compact ? detailPlace : screen === "conclusion" ? $("c-3d") : page === slides.length - 1 ? $("s-3d-end") : $("s-3d");
    if (card.parentNode !== place) place.append(card);
    card.classList.toggle("compact", compact);
    globalThis.SimpleState = { active: compact }; // 3D에 알린다. 받는 쪽이 없어도 화면은 그대로 쓸 수 있다
    dispatchEvent(new Event("simple-change"));
  }

  function show(name) {
    const simple = name === "simple";
    document.body.classList.toggle("simple-on", simple);
    $("simple").hidden = !simple;
    screen = name;
    placeCard();
    for (const b of document.querySelectorAll("[data-screen]")) b.setAttribute("aria-pressed", b.dataset.screen === name);
    if (simple && SimResult.ok) span(SimResult.input);
    render();
  }
  for (const b of document.querySelectorAll("[data-screen]")) b.addEventListener("click", () => { show(b.dataset.screen); scrollTo(0, 0); });
  document.querySelector("[data-screen=simple]").hidden = false;
  $("screens").hidden = false;
  addEventListener("sim-result", render);
  turn(0);
  show("simple");
})();
