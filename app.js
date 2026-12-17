/*
 * 해시로 보이는 내용을 정한다. 쉼표로 이어 쓴다.
 *   (없음)               경력기술서 + 포트폴리오 전체
 *   #career              경력기술서만 (경력 그래프 포함)
 *   #portfolio           포트폴리오만
 *   #career,-timeline    경력 그래프 빼기
 *   #portfolio,-bi,-top  특정 프로젝트 빼기 (data.js의 id)
 *   #-oma                특정 회사 빼기 (경력기술서에서)
 *   #-images             포트폴리오 이미지 전부 빼기
 *   #edit                화면에만 보이는 설정 패널 열기 (인쇄에는 나오지 않음)
 */

const SECTIONS = ["career", "portfolio"];
const TODAY = new Date();

/* ---------- 해시 ---------- */

function readHash() {
  const tokens = decodeURIComponent(location.hash.slice(1))
    .split(/[,&\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const show = new Set(tokens.filter((t) => SECTIONS.includes(t)));
  const hide = new Set(tokens.filter((t) => t.startsWith("-")).map((t) => t.slice(1)));
  return {
    sections: show.size ? show : new Set(SECTIONS),
    hide,
    edit: tokens.includes("edit"),
  };
}

function writeHash(state) {
  const parts = [];
  if (state.sections.size !== SECTIONS.length) parts.push(...SECTIONS.filter((s) => state.sections.has(s)));
  parts.push(...[...state.hide].map((id) => "-" + id));
  if (state.edit) parts.push("edit");
  const next = parts.length ? "#" + parts.join(",") : " ";
  history.replaceState(null, "", next === " " ? location.pathname + location.search : next);
  render();
}

/* ---------- 날짜 ---------- */

function toDate(s) {
  if (!s) return TODAY;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
}

function fmtYm(s) {
  if (!s) return "재직 중";
  const [y, m] = s.split("-");
  return `${y}.${m}`;
}

// 만 개월 수 (일 단위까지 반영, 내림)
function monthsBetween(start, end) {
  const a = toDate(start);
  const b = toDate(end);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (start.length > 7 && b.getDate() + 1 < a.getDate()) months -= 1;
  if (start.length <= 7) months += 1; // 월 단위 데이터는 시작 월을 포함해 센다
  return Math.max(months, 1);
}

function fmtDuration(months) {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (!y) return `${m}개월`;
  return m ? `${y}년 ${m}개월` : `${y}년`;
}

/* ---------- 공통 ---------- */

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
const tagList = (tags) => `<ul class="tags">${[...new Set(tags)].map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;

/* ---------- 경력 그래프 ---------- */

function renderTimeline(list) {
  const el = document.getElementById("timeline");
  if (!list.length) return (el.innerHTML = "");

  const startYear = Math.min(...list.map((c) => toDate(c.start).getFullYear()));
  const endYear = Math.max(...list.map((c) => toDate(c.end).getFullYear())) + 1;
  const span = new Date(endYear, 0, 1) - new Date(startYear, 0, 1);
  const pos = (d) => ((d - new Date(startYear, 0, 1)) / span) * 100;
  const total = list.reduce((sum, c) => sum + monthsBetween(c.start, c.end), 0);

  const years = [];
  for (let y = startYear; y <= endYear; y++) years.push(y);
  const grid = years.map((y) => `<span class="tl-tick" style="left:${pos(new Date(y, 0, 1))}%"></span>`).join("");
  const axis = years
    .slice(0, -1)
    .map((y) => `<span class="tl-year" style="left:${pos(new Date(y, 6, 1))}%">${y}</span>`)
    .join("");

  const rows = list
    .map((c) => {
      const left = pos(toDate(c.start));
      const width = Math.max(pos(toDate(c.end)) - left, 0.8);
      const months = monthsBetween(c.start, c.end);
      const label = `${fmtYm(c.start)} – ${fmtYm(c.end)} · ${fmtDuration(months)}`;
      const inside = width > 30;
      const flip = !inside && left + width > 62;
      return `
        <div class="tl-row">
          <div class="tl-name"><strong>${esc(c.company)}</strong><span>${esc(c.role)}</span></div>
          <div class="tl-track">
            ${grid}
            <div class="tl-bar${c.end ? "" : " is-current"}" style="left:${left}%;width:${width}%">
              ${inside ? `<span class="tl-label in">${label}</span>` : ""}
            </div>
            ${
              inside
                ? ""
                : flip
                  ? `<span class="tl-label out flip" style="right:${100 - left}%">${label}</span>`
                  : `<span class="tl-label out" style="left:${left + width}%">${label}</span>`
            }
          </div>
        </div>`;
    })
    .join("");

  el.innerHTML = `
    <div class="tl-head">
      <h2>경력 요약</h2>
      <p>총 경력 <strong>${fmtDuration(total)}</strong> · ${list.length}개사</p>
    </div>
    <div class="tl-body">
      ${rows}
      <div class="tl-row tl-axis"><div></div><div class="tl-track">${axis}</div></div>
    </div>`;
}

/* ---------- 경력기술서 ---------- */

function renderCareer(list) {
  document.getElementById("career-list").innerHTML = list
    .map((c) => {
      const months = monthsBetween(c.start, c.end);
      const multi = c.periods.length > 1;
      const periods = c.periods
        .map(
          (p) => `
          <div class="period${multi ? " multi" : ""}">
            ${multi ? `<div class="period-date">${fmtYm(p.start)} – ${fmtYm(p.end)}</div>` : ""}
            <ul class="bullets">${p.items.map((i) => `<li>${rich(i)}</li>`).join("")}</ul>
          </div>`
        )
        .join("");
      return `
        <article class="company">
          <header class="company-head">
            <img class="logo" src="${c.logo}" alt="" />
            <div class="company-name">
              <h2>${esc(c.company)}</h2>
              <span>${esc(c.role)}</span>
            </div>
            <div class="company-date">
              <span>${fmtYm(c.start)} – ${fmtYm(c.end)}</span>
              <strong>${fmtDuration(months)}</strong>
            </div>
          </header>
          <p class="summary">${rich(c.summary)}</p>
          ${periods}
          ${tagList(c.tags)}
        </article>`;
    })
    .join("");
}

/* ---------- 포트폴리오 ---------- */

const MIN_ROW_RATIO = 4.4; // 이미지 줄의 최소 가로세로 비율. 작을수록 이미지가 커진다.

function renderProjects(list, hideImages) {
  const el = document.getElementById("project-list");
  el.innerHTML = list
    .map((p) => {
      const shots =
        hideImages || !p.images?.length
          ? ""
          : `
          <figure class="shots${p.internal ? " internal" : ""}">
            <div class="shot-row">
              ${p.images.map((src) => `<img src="${src}" alt="" loading="eager" />`).join("")}
              <span class="shot-fill"></span>
            </div>
            ${p.internal ? `<figcaption>사내 서비스로 실제 화면을 공개할 수 없어, 구성을 표현한 AI 예시 이미지로 대체했습니다.</figcaption>` : ""}
          </figure>`;
      return `
        <article class="project">
          <header class="project-head">
            <h2>${esc(p.title)}</h2>
            <div class="project-meta">
              <span>${esc(p.company)}</span>
              <span>${p.start ? `${fmtYm(p.start)} – ${fmtYm(p.end)}` : "재직 중"}</span>
            </div>
          </header>
          <p class="desc">${rich(p.desc)}</p>
          <div class="project-body">
            <div>
              <h3>담당 업무</h3>
              <ul class="bullets cols">${p.work.map((w) => `<li>${rich(w)}</li>`).join("")}</ul>
            </div>
            <div>
              <h3>기술</h3>
              ${tagList(p.tags)}
            </div>
          </div>
          ${shots}
        </article>`;
    })
    .join("");

  // 한 줄의 이미지를 같은 높이로 맞추고, 줄 전체 비율이 너무 크지 않게 빈 칸을 채운다
  el.querySelectorAll(".shot-row").forEach((row) => {
    const imgs = [...row.querySelectorAll("img")];
    const fill = row.querySelector(".shot-fill");
    const layout = () => {
      let sum = 0;
      imgs.forEach((img) => {
        const r = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0.5625;
        img.style.flexGrow = r;
        img.style.aspectRatio = `${img.naturalWidth || 9} / ${img.naturalHeight || 16}`;
        sum += r;
      });
      fill.style.flexGrow = Math.max(0, MIN_ROW_RATIO - sum);
    };
    imgs.forEach((img) => (img.complete ? null : img.addEventListener("load", layout)));
    layout();
  });
}

/* ---------- 설정 패널 (#edit) ---------- */

function renderEditor(state) {
  const el = document.getElementById("editor");
  el.hidden = !state.edit;
  if (!state.edit) return;

  const check = (key, label, checked, cls = "") =>
    `<label class="${cls}"><input type="checkbox" data-key="${key}" ${checked ? "checked" : ""}/> ${esc(label)}</label>`;

  el.innerHTML = `
    <div class="ed-head">
      <strong>PDF 구성</strong>
      <button type="button" data-act="print">PDF로 저장</button>
    </div>
    <div class="ed-group">
      ${check("sec:career", "경력기술서", state.sections.has("career"))}
      ${check("item:timeline", "└ 경력 그래프", !state.hide.has("timeline"), "sub")}
      ${check("sec:portfolio", "포트폴리오", state.sections.has("portfolio"))}
      ${check("item:images", "└ 이미지", !state.hide.has("images"), "sub")}
    </div>
    <details class="ed-group"><summary>회사</summary>
      ${CAREER.map((c) => check("item:" + c.id, c.company, !state.hide.has(c.id))).join("")}
    </details>
    <details class="ed-group" open><summary>프로젝트</summary>
      ${PROJECTS.map((p) => check("item:" + p.id, p.title, !state.hide.has(p.id))).join("")}
    </details>
    <div class="ed-hash"><span>현재 주소</span><code>${esc(location.hash || "(전체)")}</code></div>
  `;

  el.onchange = (e) => {
    const key = e.target.dataset.key;
    if (!key) return;
    const [kind, id] = key.split(":");
    if (kind === "sec") {
      e.target.checked ? state.sections.add(id) : state.sections.delete(id);
      if (!state.sections.size) state.sections = new Set(SECTIONS);
    } else {
      e.target.checked ? state.hide.delete(id) : state.hide.add(id);
    }
    writeHash(state);
  };
  el.onclick = (e) => {
    if (e.target.dataset.act === "print") window.print();
  };
}

/* ---------- 렌더 ---------- */

function render() {
  const state = readHash();
  const showCareer = state.sections.has("career");
  const showPortfolio = state.sections.has("portfolio");

  const career = CAREER.filter((c) => !state.hide.has(c.id));
  const projects = PROJECTS.filter((p) => !state.hide.has(p.id));

  document.getElementById("career").hidden = !showCareer;
  document.getElementById("portfolio").hidden = !showPortfolio;
  document.getElementById("timeline").hidden = state.hide.has("timeline");
  document.body.classList.toggle("both", showCareer && showPortfolio);

  renderTimeline(career);
  renderCareer(career);
  renderProjects(projects, state.hide.has("images"));
  renderEditor(state);

  document.title = [showCareer && "경력기술서", showPortfolio && "포트폴리오"].filter(Boolean).join(" · ");
}

window.addEventListener("hashchange", render);
render();
