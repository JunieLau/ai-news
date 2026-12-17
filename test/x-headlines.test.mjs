import assert from "node:assert/strict";
import test from "node:test";
import { renderXHeadlines } from "../scripts/render.mjs";

test("X headlines render its image and post in a distinct side card", () => {
  const issue = {date:"2026-12-17",note:"Sample",measurement:"https://example.com/counts",stories:[{
    posts:100,
    headline:"Headline",
    summary:"Editorial",
    primary:"https://example.com/news",
    post:"https://x.com/creator/status/12345",
    preview:{text:"Post recap",image:"2026-12-17/x-example.webp",alt:"A product demo",imageLabel:"Official demo"}
  }]};
  const html = renderXHeadlines({issue,dates:[issue.date],base:"/ai-news",latest:true});
  assert.match(html, /data-lead="true"/);
  assert.match(html, /class="x-story-news"[\s\S]*Headline[\s\S]*class="x-post-card"[\s\S]*@creator[\s\S]*x-example\.webp[\s\S]*Post recap/);
  assert.match(html, /data-x-post="12345"/);
  assert.match(html, /src="\/ai-news\/assets\/x-posts\.js"/);
  assert.doesNotMatch(html, /<script[^>]+src="https:\/\/platform\.twitter\.com/);
});
