import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildSite } from "../scripts/build.mjs";
import { loadIssues } from "../scripts/lib.mjs";
import { filterStories } from "../src/search.js";

const repo = path.resolve(import.meta.dirname, "..");
const contentDir = path.join(repo, "content");

test("the seeded 18 November issues validate and keep both streams on that date", () => {
  const { issues, errors } = loadIssues(contentDir);
  assert.deepEqual(errors, []);
  const morning = issues.find((issue) => issue.edition === "morning");
  const evening = issues.find((issue) => issue.edition === "evening");
  assert.equal(morning.issueDate, "2026-11-18");
  assert.equal(evening.issueDate, "2026-11-18");
  assert.equal(morning.updatedAt, "2026-11-18T22:40:00+08:00");
  assert.equal(evening.updatedAt, "2026-11-18T22:40:00+08:00");
  assert.equal(morning.stories.length, 10);
  assert.equal(evening.stories.length, 6);
  assert.match(morning.editorsNote, /11 月 18 日/);
  assert.match(evening.editorsNote, /6 条/);
  assert.match(JSON.stringify(morning), /不打算让 Jensen 重任/);
  assert.match(JSON.stringify(morning), /发行价仍未公布/);
  assert.match(JSON.stringify(morning), /224B/);
  assert.match(JSON.stringify(morning), /220B/);
  assert.match(JSON.stringify(morning), /临时最终规则/);
  assert.match(JSON.stringify(morning), /数亿元/);
  assert.match(JSON.stringify(evening), /即将推出/);
  assert.match(JSON.stringify(evening), /27/);
  const morningGaps = morning.stories.filter((story) => story.image.status === "gap").map((story) => story.id);
  assert.deepEqual(morningGaps, ["2026-11-18-morning-06", "2026-11-18-morning-08"]);
  assert.equal(evening.stories.every((story) => story.image.status === "archived"), true);
});

test("the production build links originals, keeps the image gaps, and does not redirect", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "ai-news-prod-"));
  const manifest = buildSite({ contentDir, outDir: out, base: "/ai-news" });
  const issuesDir = path.join(contentDir, "issues");
  const dates = Object.fromEntries(["morning", "evening"].map((edition) => [
    edition,
    fs.readdirSync(issuesDir).flatMap((date) => fs.readdirSync(path.join(issuesDir, date))
      .map((name) => new RegExp(`^${edition}(?:-([2-9]))?\\.json$`).exec(name))
      .filter(Boolean)
      .map((match) => (match[1] ? `${date}-${match[1]}` : date))).sort().reverse(),
  ]));
  assert.equal(manifest.home.edition, "morning");
  assert.equal(manifest.home.issueDate, dates.morning[0]);
  for (const edition of ["morning", "evening"]) {
    assert.equal(manifest.streams[edition].latest, dates[edition][0]);
    assert.deepEqual(manifest.streams[edition].dates, dates[edition]);
  }

  const home = fs.readFileSync(path.join(out, "index.html"), "utf8");
  const morning = fs.readFileSync(path.join(out, "morning", "index.html"), "utf8");
  const evening = fs.readFileSync(path.join(out, "evening", "index.html"), "utf8");
  const dated = fs.readFileSync(path.join(out, "morning", "2026-11-18", "index.html"), "utf8");
  const eveningDated = fs.readFileSync(path.join(out, "evening", "2026-11-18", "index.html"), "utf8");
  const nov19Morning = fs.readFileSync(path.join(out, "morning", "2026-11-19", "index.html"), "utf8");
  const nov20Morning = fs.readFileSync(path.join(out, "morning", "2026-11-20", "index.html"), "utf8");
  const currentMorning = fs.readFileSync(path.join(out, "morning", "2026-11-21", "index.html"), "utf8");
  const nov19EveningPage = fs.readFileSync(path.join(out, "evening", "2026-11-19", "index.html"), "utf8");
  const nov20EveningPage = fs.readFileSync(path.join(out, "evening", "2026-11-20", "index.html"), "utf8");
  const currentEvening = fs.readFileSync(path.join(out, "evening", "2026-11-21", "index.html"), "utf8");
  const searchJs = fs.readFileSync(path.join(repo, "src", "search.js"), "utf8");
  const index = JSON.parse(fs.readFileSync(path.join(out, "search-index.json"), "utf8"));

  assert.match(home, /<title>新闻早报 · /);
  assert.match(evening, /<title>电影晚报 · /);
  assert.match(home, /aria-current="page">新闻早报</);
  assert.match(home, /href="\/ai-news\/evening\/">电影晚报</);
  assert.match(evening, /aria-current="page">电影晚报</);
  assert.match(evening, /class="stream-name">电影晚报</);
  assert.match(home, /class="stream-name">新闻早报</);
  const css = fs.readFileSync(path.join(repo, "src", "styles.css"), "utf8");
  assert.match(css, /--paper:\s*#fff/);
  assert.match(css, /--paper-deep:\s*#fff/);
  assert.doesNotMatch(css, /#e7f4f8|#d5e8ef/);
  assert.match(home, /data-edition="morning"/);
  assert.ok(home.includes('data-issue-date="' + dates.morning[0] + '"'));
  assert.ok(evening.includes('data-issue-date="' + dates.evening[0] + '"'));
  assert.match(home, /href="\/ai-news\/evening\/"/);
  assert.match(home, /href="\/ai-news\/morning\/"/);
  assert.match(home, /href="\/ai-news\/search\/"/);
  assert.match(currentMorning, /125\.53/);
  assert.match(currentMorning, /cnbc\.com\/2026\/11\/20\/nvidias-7-week-losing-streak-is-longest-since-2008-financial-crisis\.html/);
  const latestStamp = dates.morning[0];
  const latestDate = latestStamp.slice(0, 10);
  const latestSuffix = latestStamp.slice(10);
  const latestIssue = JSON.parse(fs.readFileSync(
    path.join(issuesDir, latestDate, `morning${latestSuffix}.json`), "utf8",
  ));
  // Missing photos are allowed; every gap must be disclosed, not hidden.
  for (const story of latestIssue.stories) {
    const rendered = morning.split(`data-story-id="${story.id}">`)[1]?.split("</article>")[0];
    assert.ok(rendered, `missing story ${story.id}`);
    if (story.image.status === "gap") assert.match(rendered, /无存档图片/);
    else assert.ok(rendered.includes(`/ai-news/media/${story.image.file}`));
  }
  assert.doesNotMatch(currentMorning, /无存档图片/);
  assert.match(nov19Morning, /每股 83 美元/);
  assert.match(nov19Morning, /Gemini 4 Neon/);
  assert.match(nov19Morning, /anthropic\.com\/news\/anthropic-prices-initial-public-offering/);
  assert.doesNotMatch(nov19Morning, /无存档图片/);
  assert.match(nov19Morning, /data-issue-date="2026-11-19"/);
  assert.match(nov19Morning, /data-latest="false"/);
  assert.match(nov19Morning, /返回最新一期/);
  assert.match(nov19Morning, /media\/2026-11-19\/morning-01\.jpg/);
  assert.match(nov20Morning, /收盘 97\.17 美元/);
  assert.match(nov20Morning, /cnbc\.com\/2026\/11\/19\/anthropic-ipo-ant-live-updates\.html/);
  assert.doesNotMatch(nov20Morning, /无存档图片/);
  assert.match(nov20Morning, /data-issue-date="2026-11-20"/);
  assert.match(nov20Morning, /data-latest="false"/);
  assert.match(nov20Morning, /返回最新一期/);
  assert.match(nov20Morning, /media\/2026-11-20\/morning-01\.jpg/);
  assert.match(dated, /investor\.nvidia\.com\/news\/press-release-details\/2026\/NVIDIA-Announces-Financial-Results/);
  assert.match(dated, /无存档图片/);
  assert.match(dated, /花束/);
  assert.match(dated, /品牌标识/);
  assert.match(eveningDated, /higgsfield\.ai\/miracle/);
  assert.match(eveningDated, /data-latest="false"/);
  assert.match(eveningDated, /返回最新一期/);
  assert.match(nov19EveningPage, /data-issue-date="2026-11-19"/);
  assert.match(nov19EveningPage, /data-latest="false"/);
  assert.match(nov19EveningPage, /返回最新一期/);
  assert.match(nov19EveningPage, /media\/2026-11-19\/evening-01\.webp/);
  assert.match(nov19EveningPage, /Pika 发布 Enact/);
  assert.match(nov20EveningPage, /data-issue-date="2026-11-20"/);
  assert.match(nov20EveningPage, /data-latest="false"/);
  assert.match(nov20EveningPage, /返回最新一期/);
  assert.match(nov20EveningPage, /media\/2026-11-20\/evening-01\.png/);
  assert.match(nov20EveningPage, /可灵流水提升/);
  assert.match(currentEvening, /data-issue-date="2026-11-21"/);
  assert.ok(currentEvening.includes('data-latest="' + (dates.evening[0] === "2026-11-21") + '"'));
  assert.match(currentEvening, /media\/2026-11-21\/evening-01\.jpg/);
  assert.match(currentEvening, /Cliff Booth/);
  assert.equal(/返回最新一期/.test(currentEvening), dates.evening[0] !== "2026-11-21");
  assert.doesNotMatch(evening, /返回最新一期/);
  const eveningIssue = JSON.parse(fs.readFileSync(path.join(contentDir, "issues", "2026-11-18", "evening.json"), "utf8"));
  assert.match(eveningIssue.editorsNote, /没有凑成 10 条/);
  assert.match(dated, /1158 亿美元，同比增 103%/);
  assert.match(dated, /请愿签名已经超过 16 万/);
  assert.match(css, /max-width:\s*76vw/);
  assert.match(css, /min\(680px, 100%\)/);
  assert.match(css, /min\(306px, 100%\)/);
  assert.match(css, /min\(490px, 100%\)/);
  assert.doesNotMatch(css, /grid-template-columns:\s*612px/);
  assert.doesNotMatch(css, /min\(92vw, 1680px\)/);
  assert.doesNotMatch(evening, /编者按|这是本流最新一期|<dt>来源发布时间|<ul class="figures"|<ul class="caveats"/);
  assert.match(dated, /data-page-role="issue"/);
  assert.match(dated, /data-issue-date="2026-11-18"/);
  assert.match(dated, /data-latest="false"/);
  assert.match(dated, /href="\/ai-news\/morning\/"/);
  assert.match(dated, /返回最新一期/);
  assert.doesNotMatch(dated, /这是本流最新一期/);
  assert.match(currentMorning, /data-page-role="issue"/);
  assert.match(currentMorning, /data-issue-date="2026-11-21"/);
  assert.ok(currentMorning.includes('data-latest="' + (dates.morning[0] === "2026-11-21") + '"'));
  assert.match(currentMorning, /media\/2026-11-21\/morning-01\.jpg/);
  assert.equal(/返回最新一期/.test(currentMorning), dates.morning[0] !== "2026-11-21");
  assert.match(morning, /<h4>关键数字<\/h4>/);
  assert.match(morning, /<h4>需注意<\/h4>/);
  assert.doesNotMatch(morning, /需留意|class="figures"|class="caveats"|class="times"|<footer/);
  assert.match(morning, /历史目录/);
  assert.doesNotMatch(morning, /更早的报纸不会/);
  assert.match(morning, /data-theme="dark"/);
  assert.match(morning, /aria-label="浅色模式"/);
  assert.match(morning, /aria-label="深色模式"/);
  assert.doesNotMatch(morning, /localStorage/);
  assert.match(fs.readFileSync(path.join(repo, "src", "theme.js"), "utf8"), /sessionStorage/);
  assert.doesNotMatch(fs.readFileSync(path.join(repo, "src", "theme.js"), "utf8"), /localStorage/);
  assert.doesNotMatch(home, /返回最新一期/);
  assert.doesNotMatch(morning, /返回最新一期/);
  assert.doesNotMatch(home, /http-equiv="refresh"/);
  assert.match(morning, /assets\/theme\.js/);
  assert.doesNotMatch(evening, /<video|iframe|autoplay/);
  assert.doesNotMatch(morning, /<video|iframe|autoplay/);
  assert.doesNotMatch(searchJs, /localStorage|sessionStorage|indexedDB/);
  assert.equal(fs.existsSync(path.join(out, "media", "2026-11-18", "morning-01.jpg")), true);
  assert.equal(fs.existsSync(path.join(out, "media", "2026-11-18", "evening-01.webp")), true);
  assert.equal(fs.existsSync(path.join(out, "media", "2026-11-19", "morning-01.jpg")), true);
  assert.equal(fs.existsSync(path.join(out, "media", "2026-11-19", "morning-02.png")), true);
  assert.equal(fs.existsSync(path.join(out, "media", "2026-11-19", "morning-04.jpg")), true);
  assert.equal(fs.existsSync(path.join(out, "media", "2026-11-19", "morning-06.png")), true);
  assert.equal(fs.existsSync(path.join(out, "media", "2026-11-19", "morning-09.jpg")), true);
  for (const name of ["morning-03.jpg", "morning-05.jpg", "morning-07.jpg", "morning-08.jpg", "morning-10.jpg"]) {
    assert.equal(fs.existsSync(path.join(out, "media", "2026-11-19", name)), true);
  }
  const nov19 = JSON.parse(fs.readFileSync(path.join(contentDir, "issues", "2026-11-19", "morning.json"), "utf8"));
  assert.equal(nov19.stories.length, 10);
  assert.equal(nov19.stories.every((story) => story.image.status === "archived" && story.image.file), true);
  const nov20 = JSON.parse(fs.readFileSync(path.join(contentDir, "issues", "2026-11-20", "morning.json"), "utf8"));
  assert.equal(nov20.stories.length, 10);
  assert.equal(nov20.stories.every((story) => story.image.status === "archived" && story.image.file), true);
  for (const name of ["morning-01.jpg", "morning-02.png", "morning-03.png", "morning-04.jpg", "morning-05.jpg", "morning-06.png", "morning-07.jpg", "morning-08.png", "morning-09.jpg", "morning-10.jpg"]) {
    assert.equal(fs.existsSync(path.join(out, "media", "2026-11-20", name)), true);
  }
  const nov21 = JSON.parse(fs.readFileSync(path.join(contentDir, "issues", "2026-11-21", "morning.json"), "utf8"));
  assert.equal(nov21.stories.length, 10);
  assert.equal(nov21.stories.every((story) => story.image.status === "archived" && story.image.file), true);
  for (const name of ["morning-01.jpg", "morning-02.jpg", "morning-03.jpg", "morning-04.jpg", "morning-05.jpg", "morning-06.jpg", "morning-07.png", "morning-08.png", "morning-09.png", "morning-10.png"]) {
    assert.equal(fs.existsSync(path.join(out, "media", "2026-11-21", name)), true);
  }
  const nov19Evening = JSON.parse(fs.readFileSync(path.join(contentDir, "issues", "2026-11-19", "evening.json"), "utf8"));
  assert.equal(nov19Evening.stories.length, 9);
  assert.equal(nov19Evening.stories.every((story) => story.image.status === "archived" && story.image.file), true);
  for (const name of ["evening-01.webp", "evening-02.png", "evening-03.jpg", "evening-04.png", "evening-05.jpg", "evening-06.jpg", "evening-07.png", "evening-08.png", "evening-09.jpg"]) {
    assert.equal(fs.existsSync(path.join(out, "media", "2026-11-19", name)), true);
  }
  const nov20Evening = JSON.parse(fs.readFileSync(path.join(contentDir, "issues", "2026-11-20", "evening.json"), "utf8"));
  assert.equal(nov20Evening.stories.length, 10);
  assert.equal(nov20Evening.stories.every((story) => story.image.status === "archived" && story.image.file), true);
  for (const name of ["evening-01.png", "evening-02.jpg", "evening-03.jpg", "evening-04.jpg", "evening-05.png", "evening-06.jpg", "evening-07.png", "evening-08.webp", "evening-09.jpg", "evening-10.png"]) {
    assert.equal(fs.existsSync(path.join(out, "media", "2026-11-20", name)), true);
  }
  const nov21Evening = JSON.parse(fs.readFileSync(path.join(contentDir, "issues", "2026-11-21", "evening.json"), "utf8"));
  assert.equal(nov21Evening.stories.length, 10);
  assert.equal(nov21Evening.stories.every((story) => story.image.status === "archived" && story.image.file), true);
  for (const name of ["evening-01.jpg", "evening-02.jpg", "evening-03.jpg", "evening-04.jpg", "evening-05.jpg", "evening-06.jpg", "evening-07.jpg", "evening-08.jpg", "evening-09.jpg", "evening-10.jpg"]) {
    assert.equal(fs.existsSync(path.join(out, "media", "2026-11-21", name)), true);
  }
  assert.equal(fs.existsSync(path.join(out, ".nojekyll")), true);
  const expectedStories = ["morning", "evening"].flatMap((edition) =>
    dates[edition].map((key) => {
      const [, date, seq] = /^(\d{4}-\d{2}-\d{2})(?:-(\d))?$/.exec(key);
      return JSON.parse(fs.readFileSync(path.join(issuesDir, date, `${edition}${seq ? `-${seq}` : ""}.json`), "utf8")).stories.length;
    })
  ).reduce((total, length) => total + length, 0);
  assert.equal(index.length, expectedStories);

  const found = filterStories(index, { query: "不打算让 Jensen 重任", edition: "morning" });
  assert.equal(found.length, 1);
  assert.equal(found[0].id, "2026-11-18-morning-01");
  assert.equal(found[0].issueDate, "2026-11-18");
  assert.equal(filterStories(index, { query: "不打算让 Jensen 重任", edition: "evening" }).length, 0);
  assert.equal(filterStories(index, { query: "Miracle", edition: "evening" }).length, 1);
});
