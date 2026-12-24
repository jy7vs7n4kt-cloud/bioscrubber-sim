// "계산 과정" 화면 그리기. 내용은 steps.js가 정한다. 이 파일이 없으면 단추가 보이지 않고 나머지 화면은 그대로 쓸 수 있다.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k in node ? (node[k] = v) : node.setAttribute(k, v);
    node.append(...children);
    return node;
  }
  const unit = (text) => (text ? [" ", el("small", {}, text)] : []);
  const row = (t) => el("li", { className: t.carried ? "carried" : "", "data-keys": t.keys.join(" ") },
    el("span", { className: "p-op" }, t.op), el("span", { className: "p-name" }, t.name, ...(t.note ? [el("small", {}, t.note)] : [])), el("span", { className: "p-num" }, t.text, ...unit(t.unit)));
  const answer = (r, last) => el("p", { className: "p-answer" + (last ? " last" : "") }, el("span", { className: "p-op" }, "="), el("span", { className: "p-name" }, r.name), el("strong", { className: "p-num" }, r.text, ...unit(r.unit)));

  // 바로 위의 결과를 그대로 이어 누르면 되는 숫자는 다시 적지 않는다.
  const follows = (before, t) => Boolean(before && t.carried && t.text === before.result.text);
  const card = (c) => el("section", { className: "card p-card " + c.id, "aria-label": `${c.mark} ${c.title}` },
    el("h2", {}, el("span", { className: "p-mark" }, c.mark), " ", c.title, " ", el("small", {}, c.side)),
    el("p", { className: "p-formula" }, "= " + Plain.say(c.formula, c.pro)),
    ...c.steps.flatMap((s, k) => [el("ol", {}, ...s.terms.filter((t) => !follows(c.steps[k - 1], t)).map(row)), answer(s.result, s.result === c.result)]),
    ...c.notes.map((n) => el("p", { className: "p-note" }, n)));

  function render() {
    if ($("steps").hidden) return;
    const r = globalThis.SimResult;
    $("p-error").hidden = r.ok;
    $("p-body").classList.toggle("bad", !r.ok); // 틀린 입력이면 이전 결과를 감춘다. 입력칸은 고칠 수 있게 둔다
    if (!r.ok) {
      $("p-error").querySelector("ul").replaceChildren(...[...document.querySelectorAll("#input-error li")].map((li) => el("li", {}, li.textContent)));
      return;
    }
    const { cards, final, summary } = Steps.build(r.input, r.values), o = summary.oxygen;
    for (const c of cards) document.querySelector(".p-slot." + c.id).replaceChildren(card(c));
    $("p-final").className = "card " + (Math.abs(final.money.value) < 1000 ? "yellow" : final.money.value > 0 ? "green" : "red");
    $("p-final").replaceChildren(
      el("h2", {}, Plain.say("최종으로 아끼는 전기", "순절감 전력")),
      el("p", { className: "p-line" }, ...final.terms.map((t) => el("span", { className: "p-part" }, ...(t.op ? [el("span", { className: "p-op" }, t.op)] : []), el("span", { className: "p-term" }, el("b", {}, t.text), el("small", {}, t.name)))),
        el("span", { className: "p-part" }, el("span", { className: "p-op" }, "="), el("span", { className: "p-term total" }, el("b", {}, `${final.result.text} ${final.result.unit}`), el("small", {}, final.money.text)))),
      el("p", { className: "p-how" }, `1년 금액: ${final.money.how}`));
    $("p-summary").replaceChildren(
      el("li", {}, el("strong", {}, summary.aeration.percent), el("span", {}, Plain.say("공기 넣는 전기는 분리형 전체 전기의 ", "폭기 전력은 분리형 전체 전력의 ") + summary.aeration.percent + "입니다.", el("small", {}, summary.aeration.how))),
      el("li", {}, el("strong", {}, o.percent), el("span", {}, `필요한 산소 ${o.need} kg/h 중 접촉으로 녹는 산소는 ${o.dissolved} kg/h입니다.`, el("small", {}, o.capped ? "필요한 양보다 많아서 100%로 셉니다" : `${o.dissolved} ÷ ${o.need}`))));
    $("p-product").hidden = !summary.product;
    $("p-product").textContent = summary.product ? `${summary.product}. ${Plain.say("이 비율이 전체에서 아끼는 비율입니다.", "이 비율이 절감률입니다.")}` : "";
  }

  // 입력칸은 하나뿐이라 보는 화면으로 옮긴다. 다른 화면으로 가면 자세히 화면의 제자리로 돌려놓는다.
  const fields = $("fields"), top = $("site-box"), groups = [...fields.children], narrow = () => innerWidth <= 960;
  let here = false, opened = null;
  function placeInputs(on) {
    if (on === here) return;
    here = on;
    if (on) {
      opened = groups.find((g) => g.open);
      for (const g of groups) { document.querySelector(`[data-for=${g.dataset.group}]`).append(g); g.open = !narrow(); }
      document.querySelector("[data-for=top]").append(top);
    } else {
      for (const g of groups) g.open = g === opened;
      fields.append(...groups);
      fields.after(top);
    }
  }

  function show(name) {
    const on = name === "steps";
    document.body.classList.toggle("steps-on", on);
    $("steps").hidden = !on;
    for (const b of document.querySelectorAll("[data-screen]")) b.setAttribute("aria-pressed", b.dataset.screen === name);
    placeInputs(on);
    render();
    if (on) scrollTo(0, 0);
  }
  for (const b of document.querySelectorAll("[data-screen]")) b.addEventListener("click", () => show(b.dataset.screen));
  addEventListener("sim-result", render);
  document.querySelector("[data-screen=steps]").hidden = false;
  $("screens").hidden = false;
})();
