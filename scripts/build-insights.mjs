#!/usr/bin/env node
// 인사이트 페이지 생성 (의존성 없음). GitHub Actions 배포 때 자동 실행된다.
//   node scripts/build-insights.mjs           검사 + 생성
//   node scripts/build-insights.mjs --check   검사만
// 입력: components/insights.json (마케팅공장이 새 글을 맨 앞에 추가), public/images/ (썸네일·본문 이미지)
// 출력: insights/index.html, insights/<slug>/index.html, images/…, sitemap.xml, 홈 최신 글 3편
// 글에 canonical(다른 사이트의 원문 주소)이 있으면 원문을 대표 주소로 표시하고 사이트맵에서 뺀다.
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SITE = "https://vinyl-x.com";
const P = (...a) => join(ROOT, ...a);
const read = (f) => readFileSync(P(f), "utf8");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const TAGS = { "service-design": "서비스디자인", "ui-ux": "UI/UX", ax: "AX", "ai-agent": "AI에이전트", "public-service": "공공서비스", "regional-design": "지역재생", "industrial-complex": "산업단지", livinglab: "리빙랩", "culture-complex": "문화선도산단", "manufacturing-ax": "제조AX", "ax-education": "AX교육" };

// ---- 검사: 하나라도 걸리면 배포를 멈춘다(지금 사이트는 그대로 유지)
const items = JSON.parse(read("components/insights.json"));
const errors = [], seen = new Set();
if (!Array.isArray(items)) errors.push("insights.json 이 배열이 아님");
else for (const it of items) {
  const s = it.slug || "(slug 없음)", e = (m) => errors.push(`[${s}] ${m}`);
  for (const k of ["slug", "kind", "title", "summary", "description", "date", "body", "thumb", "tags"]) if (!it[k] || (Array.isArray(it[k]) && !it[k].length)) e(`필수 항목 없음: ${k}`);
  if (seen.has(s)) e("slug 중복"); seen.add(s);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) e("slug 는 영문 소문자와 하이픈만");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(it.date || "")) e("date 형식 YYYY-MM-DD");
  if (it.canonical && !/^https:\/\//.test(it.canonical)) e("canonical 은 https 주소");
  for (const t of it.tags || []) if (!TAGS[t]) e(`없는 태그: ${t}`);
  const body = String(it.body || "");
  const plain = body.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (_, j) => { try { JSON.parse(j); } catch { e("구조화 데이터 형식 오류"); } return ""; });
  if (/<(script|iframe|object|embed|style|form)\b|<[^>]+\son\w+\s*=|javascript:/i.test(plain)) e("본문에 스크립트·이벤트 속성 사용 불가");
  for (const src of [it.thumb, ...[...body.matchAll(/(?:src|poster)="(\/[^"]+)"/g)].map((m) => m[1])]) if (src && !existsSync(P("public", src)) && !existsSync(P(src))) e(`파일 없음: ${src}`);
}
if (errors.length) { errors.forEach((x) => console.error("오류", x)); process.exit(1); }
console.log(`검사 통과: ${items.length}편`);
if (process.argv.includes("--check")) process.exit(0);

// ---- 공통 조각: 머리·메뉴·푸터는 서비스 페이지에서 그대로 가져온다(메뉴를 두 벌로 관리하지 않기 위해)
const tpl = read("services.html");
const cut = (a, b) => { const i = tpl.indexOf(a), j = tpl.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`services.html 에서 '${a}' 를 찾지 못함`); return tpl.slice(i, j); };
const styles = [...tpl.matchAll(/^\s*<link (?:rel="(?:icon|preconnect|stylesheet)"|href="https:\/\/fonts)[^>]*>$/gm)].map((m) => m[0]).join("\n");
const header = cut('<div class="cursor-dot">', "<main");
const footer = cut("<footer", "</body>");
const day = (d) => d.replaceAll("-", ".");
const mins = (b) => Math.max(1, Math.round(b.replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, "").length / 500));

function page({ title, desc, url, canonical, type, image, data, main }) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <base href="/">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
${styles}
  <link rel="canonical" href="${esc(canonical || url)}">
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:type" content="${type}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image}">
  <meta name="twitter:card" content="summary_large_image">
  ${data.map(ld).join("\n  ")}
  <script src="js/ga.js" defer></script>
</head>
<body class="insight-page" data-lang-only="ko">

  ${header}${main}

  ${footer}</body>
</html>
`;
}

const sorted = items.map((it, i) => ({ it, i })).sort((a, b) => b.it.date.localeCompare(a.it.date) || a.i - b.i).map((x) => x.it);
const tagSpans = (it) => it.tags.slice(0, 3).map((t) => `<span>#${TAGS[t]}</span>`).join("");
const org = { "@type": "Organization", "@id": `${SITE}/#organization`, name: "VINYL X", url: SITE };
const crumbs = (...x) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: x.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) });

// ---- 홈 최신 글: 자체 글을 앞에 두고, 3편이 안 되면 AX 리빙랩 글로 채운다
const START = "<!-- INSIGHT-CARDS:START -->", END = "<!-- INSIGHT-CARDS:END -->";
const home = read("index.html"), a = home.indexOf(START), b = home.indexOf(END);
if (a < 0 || b < 0) throw new Error("index.html 에 INSIGHT-CARDS 표시가 없음");
const outside = [...home.slice(a, b).matchAll(/<a href="https:\/\/axlivinglab\.com[\s\S]*?<\/a>/g)].map((m) => m[0]);
const homeCard = (it) => `<a href="/insights/${it.slug}/" class="home-insight-card">
        <span class="home-insight-top"><span>01</span><span>${day(it.date)} · ${mins(it.body)} MIN</span></span>
        <strong class="home-insight-title">${esc(it.title)}</strong>
        <span class="home-insight-dek">${esc(it.description)}</span>
        <span class="home-insight-foot"><span class="home-insight-tags">${tagSpans(it)}</span><span class="home-insight-arrow" aria-hidden="true">→</span></span>
      </a>`;
const number = (cards) => cards.map((c, i) => c.replace(/(class="home-insight-top"><span>)\d+/, `$1${String(i + 1).padStart(2, "0")}`)).join("\n      ");
if (items.length) writeFileSync(P("index.html"), home.slice(0, a) + START + "\n      " + number([...sorted.slice(0, 3).map(homeCard), ...outside].slice(0, 3)) + "\n      " + home.slice(b));

// ---- 목록
const listCard = (it, i) => `<a class="insight-card" href="/insights/${it.slug}/" data-tags="${it.tags.join(" ")}">
          <span class="insight-card-top"><span>${esc(it.kind)}</span><span>${day(it.date)}</span></span>
          <strong class="insight-card-title">${esc(it.title)}</strong>
          <span class="insight-card-dek">${esc(it.description)}</span>
          <span class="insight-card-foot"><span class="insight-tags">${tagSpans(it)}</span><span class="insight-arrow" aria-hidden="true">→</span></span>
        </a>`;
const used = Object.keys(TAGS).filter((t) => items.some((it) => it.tags.includes(t)));
const filter = used.length > 1 ? `<div class="insight-filter" role="group" aria-label="주제">
        <button class="filter-btn is-active" data-tag="" aria-pressed="true">전체</button>
        ${used.map((t) => `<button class="filter-btn" data-tag="${t}" aria-pressed="false">${TAGS[t]}</button>`).join("\n        ")}
      </div>` : "";
const filterJs = filter ? `
  <script>
    (function () {
      var btns = document.querySelectorAll('.insight-filter .filter-btn'), cards = document.querySelectorAll('.insight-card');
      btns.forEach(function (b) {
        b.addEventListener('click', function () {
          btns.forEach(function (x) { var on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on); });
          cards.forEach(function (c) { c.hidden = !!b.dataset.tag && c.dataset.tags.split(' ').indexOf(b.dataset.tag) < 0; });
        });
      });
    })();
  </script>` : "";
const DESC = "바이널엑스가 서비스디자인, UI/UX, AX 프로젝트에서 얻은 관점과 실무 방법을 정리합니다.";
mkdirSync(P("insights"), { recursive: true });
const listHtml = page({
  title: "인사이트 | 서비스디자인·UI/UX·AX | VINYL X 바이널엑스", desc: DESC, url: `${SITE}/insights/`, type: "website", image: `${SITE}/images/vinylx-insight-og.png`,
  data: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Insight", description: DESC, url: `${SITE}/insights/`, inLanguage: "ko-KR", publisher: org }, crumbs(["VINYL X", `${SITE}/`], ["Insight", `${SITE}/insights/`])],
  main: `<section class="section page-header-section" data-theme="light">
    <div class="page-header-inner">
      <div>
        <h1 class="page-title">Insight.</h1>
      </div>
      <p class="page-desc">${DESC}</p>
    </div>
  </section>

  <main class="section insight-list-section" data-theme="light">
    <div class="insight-list-inner">
      ${filter}
      <div class="${items.length ? "insight-grid" : "home-insight-grid"}">
        ${items.length ? sorted.map(listCard).join("\n        ") : number(outside)}
      </div>
      <a class="insight-outlink" href="https://axlivinglab.com/insights/" target="_blank" rel="noopener">AX 리빙랩 인사이트 전체 보기 ↗</a>
    </div>
  </main>${filterJs}`,
});
// GitHub Pages 는 /insights/ 요청에 insights.html 을 먼저 내보내므로 두 주소에 같은 목록을 둔다
writeFileSync(P("insights/index.html"), listHtml);
writeFileSync(P("insights.html"), listHtml);

// ---- 글
sorted.forEach((it, i) => {
  const url = `${SITE}/insights/${it.slug}/`, next = sorted[i + 1] || (i ? sorted[0] : null);
  mkdirSync(P("insights", it.slug), { recursive: true });
  const html = page({
    title: `${it.title} | VINYL X 바이널엑스`, desc: it.description, url, canonical: it.canonical, type: "article", image: SITE + it.thumb,
    data: [{ "@context": "https://schema.org", "@type": "BlogPosting", headline: it.title, description: it.description, datePublished: it.date, image: SITE + it.thumb, inLanguage: "ko-KR", mainEntityOfPage: it.canonical || url, author: org, publisher: org }, crumbs(["VINYL X", `${SITE}/`], ["Insight", `${SITE}/insights/`], [it.title, url])],
    main: `<main class="section insight-detail" data-theme="light">
    <article class="insight-article">
      <a class="insight-back" href="/insights/">← Insight</a>
      <p class="insight-article-meta">${esc(it.kind)} · ${day(it.date)} · ${mins(it.body)} MIN</p>
      <h1>${esc(it.title)}</h1>
      <p class="insight-article-dek">${esc(it.summary)}</p>
      <div class="insight-tags insight-article-tags">${it.tags.map((t) => `<span>#${TAGS[t]}</span>`).join("")}</div>
      <div class="insight-article-body insight-rich">
${it.body.replace(/href="#/g, `href="/insights/${it.slug}/#`)}
      </div>
      ${it.canonical ? `<p class="insight-origin">이 글의 원문은 <a href="${esc(it.canonical)}" target="_blank" rel="noopener">${esc(new URL(it.canonical).hostname)}</a>에 있습니다.</p>` : ""}
      ${next ? `<a class="insight-next" href="/insights/${next.slug}/"><span>NEXT</span><strong>${esc(next.title)}</strong></a>` : ""}
    </article>
  </main>`,
  });
  writeFileSync(P("insights", it.slug, "index.html"), html);
  if (existsSync(P("insights", `${it.slug}.html`))) writeFileSync(P("insights", `${it.slug}.html`), html); // 예전 이동 페이지가 글을 가리지 않게
});

// ---- 이미지, 사이트맵
if (existsSync(P("public/images"))) cpSync(P("public/images"), P("images"), { recursive: true, filter: (f) => !f.endsWith(".gitkeep") });
const own = sorted.filter((it) => !it.canonical);
const map = read("sitemap.xml").replace(/^\s*<url><loc>https:\/\/vinyl-x\.com\/insights\/.*\n/gm, "");
const rows = [`${SITE}/insights/|${sorted[0]?.date || "2026-12-29"}`, ...own.map((it) => `${SITE}/insights/${it.slug}/|${it.date}`)].map((r) => { const [l, d] = r.split("|"); return `  <url><loc>${l}</loc><lastmod>${d}</lastmod></url>\n`; }).join("");
writeFileSync(P("sitemap.xml"), map.replace("</urlset>", rows + "</urlset>"));
console.log(`생성 완료: 목록 1, 글 ${items.length}`);
