// 결론 문장과 "기준값 / 내가 바꾼 값" 비교. 간단 화면 셋째 장과 결론 화면에 똑같이 그린다. 문장은 mine.js가 정한다.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k in node ? (node[k] = v) : node.setAttribute(k, v);
    node.append(...children);
    return node;
  }
  function tankText(input, v) {
    const t = Mine.tank(input, v.requiredVolume);
    return t.short ? `${Mine.times(t.ratio)} 필요` : t.grown ? `${Mine.times(t.nowRatio)}로 커짐` : "지금 크기로 충분";
  }
  // 물층을 새로 만들어 그 물 무게를 팬이 모두 이겨야 하는 경우
  function freshText(input) {
    const head = Calc.waterLayer(input.layerDepth, input.layerArea).head;
    if (input.shareMode !== "kla" || input.klaVolumeMode !== "contactVolume") return "–";
    return Plain.money(Mine.run(input, { addedPressure: Math.max(head, input.addedPressure) }).annualSaving);
  }
  const rows = (input, v) => [["1년 전기요금", Plain.money(v.annualSaving).replace("1년 전기요금은 ", "").replace("1년에 ", "")], [Plain.say("전기 사용량", "소비전력"), Plain.power(v.netSaving)], ["물층을 새로 만들면", freshText(input).replace("1년에 ", "")],
    [Plain.say("수조", "반응조 부피"), tankText(input, v)], ["결론", Mine.verdict(input, v).short]];

  function render() {
    const r = globalThis.SimResult;
    if (!r || !r.ok) return;
    const changed = Mine.changes(r.input), base = Mine.run(Mine.BASE), verdict = Mine.verdict(r.input, r.values);
    const mine = rows(r.input, r.values), standard = rows(Mine.BASE, base), gap = r.values.annualSaving - base.annualSaving;
    for (const box of document.querySelectorAll("[data-verdict]")) {
      const table = el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, ""), el("th", {}, "기준값"), ...(changed.length ? [el("th", {}, "내가 바꾼 값")] : []))),
        el("tbody", {}, ...standard.map(([name, text], k) => el("tr", {}, el("th", {}, name), el("td", {}, text), ...(changed.length ? [el("td", { className: "mine" + (mine[k][1] === text ? "" : " differs") }, mine[k][1])] : [])))));
      const reset = el("button", { type: "button" }, "기준값으로 되돌리기");
      reset.addEventListener("click", () => $("mine-reset").click());
      const others = r.warnings.filter((w) => w !== "수조 부피 부족");
      box.replaceChildren(
        el("p", { className: "v-text", "data-verbatim": "" }, ...verdict.lines.flatMap(({ text, tag }) => [text, ...(tag ? [" ", el("span", { className: "v-tag" }, tag)] : []), " "])),
        el("p", { className: "v-end " + verdict.kind, "data-verbatim": "" }, verdict.end),
        ...(others.length ? [el("p", { className: "warn3d" }, "⚠ " + others.join(", "))] : []),
        el("div", { className: "scroll" }, table),
        changed.length ? el("div", { className: "v-gap" }, el("strong", {}, Math.abs(gap) < 1000 ? "전기요금은 기준값과 거의 같습니다." : `기준값보다 1년에 ${Mine.won(gap)} ${gap > 0 ? "나아졌습니다." : "나빠졌습니다."}`), reset)
          : el("p", { className: "note" }, "값을 바꾸면 여기에 나란히 보입니다."));
    }
  }
  addEventListener("sim-result", render);
  render();
})();
