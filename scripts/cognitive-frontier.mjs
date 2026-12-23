import fs from "node:fs";
import path from "node:path";
import { escapeHtml as e, isValidDate, joinBase } from "./lib.mjs";
import { pageShell } from "./render.mjs";

export const frontierStream = "cognitive-frontier";
const nonempty = value => typeof value === "string" && value.trim().length > 0;
const strings = value => Array.isArray(value) && value.length > 0 && value.every(nonempty);
const webUrl = value => {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
};

export function loadFrontier(contentDir) {
  const dir = path.join(contentDir, frontierStream);
  if (!fs.existsSync(dir)) return [];
  const numbers = new Set();
  return fs.readdirSync(dir).filter(file => file.endsWith(".json")).sort().reverse().map(file => {
    const date = file.slice(0, -5);
    const a = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    const invalid = () => { throw new Error(`无效的每日认知边界稿：${file}`); };
    if (!isValidDate(date) || a.date !== date || !Number.isSafeInteger(a.number) || a.number < 1 || numbers.has(a.number)
      || !nonempty(a.title) || !strings(a.fields) || !nonempty(a.concept) || !nonempty(a.intro) || !nonempty(a.reflection)
      || !Array.isArray(a.sources) || a.sources.length < 1
      || a.sources.some(s => !nonempty(s.id) || !nonempty(s.name) || !webUrl(s.url))
      || new Set(a.sources.map(s => s.id)).size !== a.sources.length
      || !Array.isArray(a.sections) || a.sections.length < 1
      || a.sections.some(s => !nonempty(s.heading) || !strings(s.paragraphs) || !Array.isArray(s.sourceIds) ||
        s.sourceIds.some(id => !a.sources.some(source => source.id === id)))
      || !Array.isArray(a.questions) || a.questions.length !== 3
      || a.questions.some(q => !nonempty(q.prompt) || !strings(q.options) || q.options.length < 2 || q.options.length > 5 ||
        new Set(q.options).size !== q.options.length || Object.keys(q).some(key => !["prompt", "options"].includes(key)))) invalid();
    numbers.add(a.number);
    return a;
  });
}
const lessonNo = number => String(number).padStart(3, "0");
const lessonHref = (base, article) => joinBase(base, `${frontierStream}/${article.date}/`);
function sourceLink(source) {
  return `<a class="source frontier-source" href="${e(source.url)}" target="_blank" rel="noopener noreferrer">${e(source.name)} ↗</a>`;
}

export function renderFrontier({ article, articles, base, latest }) {
  const canonical = latest || !article ? joinBase(base, `${frontierStream}/`) : lessonHref(base, article);
  const stack = `<span class="stream-name">每日认知边界</span><span>COGNITIVE FRONTIER</span><span>跨学科学习 · 每日一篇</span>`;
  const archive = articles.map(item => `<li data-frontier-date="${e(item.date)}"><a href="${e(lessonHref(base, item))}"${item.date === article?.date ? ' aria-current="page"' : ""}><span class="frontier-archive-date">${e(item.date)} · ${lessonNo(item.number)}</span><span>${e(item.title)}</span></a></li>`).join("");
  if (!article) return pageShell({ base, title:"每日认知边界 · AI NEWS", description:"每日跨学科认知课。", canonical,
    role:"latest", edition:frontierStream, body:{ stack, main:'<p class="editors">首篇即将发布。</p>'} });
  const sections = article.sections.map(section => `<section class="frontier-section"><h2>${e(section.heading)}</h2>
      ${section.paragraphs.map(p => `<p>${e(p)}</p>`).join("")}
      ${section.sourceIds.map(id => `<p class="frontier-reference">${sourceLink(article.sources.find(s => s.id === id))}</p>`).join("")}</section>`).join("");
  const questions = article.questions.map((q, i) => `<li><p><strong>${e(q.prompt)}</strong></p><ol type="A" class="frontier-options">${q.options.map(option=>`<li>${e(option)}</li>`).join("")}</ol></li>`).join("");
  const main = `<div class="frontier-layout">
    <article class="frontier-article" id="lesson-${e(article.date)}">
      <header class="frontier-hero"><p class="kicker"><span class="num">${lessonNo(article.number)}</span><span class="en">DAILY COGNITIVE FRONTIER</span><span class="meta">${e(article.date)}</span></p>
        <h1>${e(article.title)}</h1><p class="frontier-fields">${article.fields.map(f=>e(f)).join(" · ")}</p>
        <p class="frontier-concept">核心概念 · ${e(article.concept)}</p>
        <p class="frontier-intro">${e(article.intro)}</p></header>
      ${sections}
      <aside class="frontier-reflection"><h2>跨学科反问</h2><p>${e(article.reflection)}</p></aside>
      <section class="frontier-quiz" aria-labelledby="frontier-quiz-title"><h2 id="frontier-quiz-title" class="section-title"><span>今日理解检验</span><span class="en">CHECK YOUR UNDERSTANDING</span></h2><p>先独立完成三道题，再回看原理。每道题只有一个正确答案。</p><ol class="frontier-questions">${questions}</ol></section>
      <section class="frontier-sources"><h2 class="section-title"><span>参考来源</span><span class="en">PRIMARY SOURCES</span></h2><ul>${article.sources.map(s=>`<li>${sourceLink(s)}</li>`).join("")}</ul></section>
    </article>
    <aside class="frontier-side">
      <h2 class="section-title"><span>学习档案</span><span class="en">ARCHIVE</span></h2>
      <p>每天一个核心概念：从熟悉的问题出发，理解机制、案例与边界，再将知识迁移到新情境。</p>
      ${article.date !== articles[0].date ? `<p><a href="${e(joinBase(base, `${frontierStream}/`))}">返回最新一期</a></p>` : ""}
      <ol class="frontier-archive">${archive}</ol>
    </aside>
    </div>`;
  return pageShell({base, title:`${article.title} · 每日认知边界 · AI NEWS`, description:article.intro, canonical,
    role:latest ? "latest" : "issue", edition:frontierStream, issueDate:article.date, latest:article.date === articles[0].date,
    streamLatest:articles[0].date, dateline:e(article.date), body:{stack, main}});
}
