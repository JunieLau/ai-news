import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadFrontier, renderFrontier } from "../scripts/cognitive-frontier.mjs";
import { buildSite } from "../scripts/build.mjs";
import { fixtureIssue } from "./helpers.mjs";

const seed = JSON.parse(fs.readFileSync(new URL("../content/cognitive-frontier/2026-12-23.json", import.meta.url), "utf8"));
function setup(t) {
  const content = fs.mkdtempSync(path.join(os.tmpdir(), "frontier-content-"));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "frontier-out-"));
  t.after(()=>{ fs.rmSync(content,{recursive:true,force:true}); fs.rmSync(out,{recursive:true,force:true}); });
  const dir = path.join(content,"cognitive-frontier"); fs.mkdirSync(dir);
  const issue = fixtureIssue({date:"2026-11-18",edition:"morning",headline:"早报不被替换"});
  fs.mkdirSync(path.join(content,"issues",issue.issueDate),{recursive:true});
  fs.writeFileSync(path.join(content,"issues",issue.issueDate,"morning.json"),JSON.stringify(issue));
  const write = a=>fs.writeFileSync(path.join(dir,`${a.date}.json`),JSON.stringify(a));
  write(seed);
  return {content,out,write};
}

test("cognitive frontier is separate, latest and dated routes preserve history and return to morning", t=>{
  const {content,out,write}=setup(t);
  const old = fs.readFileSync(path.join(content,"cognitive-frontier",seed.date+".json"),"utf8");
  const newer={...seed,date:"2026-12-24",number:2,title:"第二期"};
  write(newer);
  const manifest=buildSite({contentDir:content,outDir:out,base:"/ai-news"});
  assert.equal(manifest.home.edition,"morning");
  assert.deepEqual(manifest.streams["cognitive-frontier"].dates,["2026-12-24","2026-12-23"]);
  const read=relative=>fs.readFileSync(path.join(out,relative),"utf8");
  assert.match(read("index.html"),/早报不被替换/);
  assert.match(read("index.html"),/href="\/ai-news\/cognitive-frontier\/">每日认知边界/);
  const latest=read("cognitive-frontier/index.html");
  const dated=read("cognitive-frontier/2026-12-23/index.html");
  assert.match(latest,/<h1>第二期<\/h1>/);
  assert.match(latest,/data-frontier-date="2026-12-24"[\s\S]*data-frontier-date="2026-12-23"/);
  assert.match(dated,/<h1>真正的控制，不是让世界停止变化<\/h1>/);
  assert.match(dated,/返回最新一期/);
  assert.match(dated,/今日理解检验/);
  assert.equal((dated.match(/class="frontier-options"/g)||[]).length,3);
  assert.match(dated,/ashby\.info\/Ashby-Introduction-to-Cybernetics\.pdf/);
  assert.match(read("sitemap.xml"),/cognitive-frontier\/2026-12-23\//);
  assert.equal(fs.readFileSync(path.join(content,"cognitive-frontier",seed.date+".json"),"utf8"),old);
});

test("invalid sources, wrong question count, and embedded answer fields fail validation", t=>{
 const {content,write}=setup(t);
 write({...seed,questions:seed.questions.slice(0,2)});
 assert.throws(()=>loadFrontier(content), /无效/);
 write({...seed,sources:[{...seed.sources[0],url:"javascript:alert(1)"},seed.sources[1]]});
 assert.throws(()=>loadFrontier(content), /无效/);
 write({...seed,questions:[{...seed.questions[0],answer:1},...seed.questions.slice(1)]});
 assert.throws(()=>loadFrontier(content), /无效/);
});

test("escaped text and private answer data do not render",()=>{
 const article={...seed,title:"<script>bad</script>"};
 const html=renderFrontier({article,articles:[article],base:"/ai-news",latest:true});
 assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);
 assert.doesNotMatch(html,/<script>bad<\/script>/);
 assert.doesNotMatch(html,/JUNIE|新人類伊甸園|答案键/);
});
