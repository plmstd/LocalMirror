import { test } from "node:test";
import assert from "node:assert/strict";
import { reportCrawler } from "./crawlerReporting.js";
const base = "https://example.com";
function fixture(
  url = "https://example.com/pricing?email=private#token",
  headers = {},
  method = "GET",
  extra = {},
) {
  const calls = [],
    tasks = [];
  const request = new Request(url, {
    method,
    headers: {
      "user-agent": "GPTBot/1.0",
      cookie: "session=private",
      "x-forwarded-for": "192.0.2.1",
      ...headers,
    },
  });
  const options = {
    key: "synthetic-server-key",
    hosts: ["example.com"],
    production: true,
    publicPath: (p) => (p === "/pricing" ? p : null),
    fetcher: async (...a) => {
      calls.push(a);
      return new Response(null, { status: 202 });
    },
    ...extra,
  };
  reportCrawler(request, { waitUntil: (p) => tasks.push(p) }, options);
  return { calls, tasks, request, options };
}
test("reports one approved crawler path privately in runtime background work", async () => {
  const { calls, tasks } = fixture();
  assert.equal(tasks.length, 1);
  await Promise.all(tasks);
  assert.equal(calls.length, 1);
  const [url, options] = calls[0];
  assert.equal(url, "https://analytics.palmstudio.io/api/v1/bots");
  assert.deepEqual(JSON.parse(options.body), {
    url: base + "/pricing",
    user_agent: "GPTBot/1.0",
  });
  assert.deepEqual(options.headers, {
    authorization: "Bearer synthetic-server-key",
    "content-type": "application/json",
  });
  assert.equal(options.redirect, "error");
  assert.ok(options.signal);
  assert.doesNotMatch(options.body, /email|private|192\.0\.2/);
});
test("does not send human, private, preview, foreign, asset or framework/prefetch requests", async () => {
  const skipped = [
    fixture(base + "/pricing", {
      "user-agent": "Mozilla/5.0 Chrome/129 Safari/537.36",
    }),
    fixture(base + "/pricing", {}, "POST"),
    fixture("https://preview.example.com/pricing"),
    fixture("http://example.com/pricing"),
    fixture(base + "/preview/private"),
    fixture(base + "/%61uth/private"),
    fixture(base + "/api/data"),
    fixture(base + "/account"),
    fixture(base + "/unknown-private-id"),
    fixture(base + "/asset.js"),
    fixture(base + "/pricing", { rsc: "1" }),
    fixture(base + "/pricing", { "next-router-prefetch": "1" }),
    fixture(base + "/pricing", { purpose: "prefetch" }),
    fixture(base + "/pricing", { "sec-fetch-dest": "script" }),
    fixture(base + "/pricing", {}, "GET", { production: false }),
    fixture(base + "/pricing", {}, "GET", { key: undefined }),
  ];
  for (const { calls, tasks } of skipped) {
    await Promise.all(tasks);
    assert.equal(calls.length, 0);
  }
});
test("collector failures settle without rejecting or logging request secrets", async () => {
  const logged = [];
  const previous = console.warn;
  console.warn = (...v) => logged.push(v.join(" "));
  try {
    const { tasks } = fixture(undefined, {}, "GET", {
      fetcher: async () => {
        throw new Error("private upstream details");
      },
    });
    await assert.doesNotReject(Promise.all(tasks));
    assert.deepEqual(logged, [
      '{"event":"crawler_report_failed","reason":"unavailable"}',
    ]);
  } finally {
    console.warn = previous;
  }
});

test("reports known on-demand AI agents without requiring bot in the user agent", async () => {
  for (const ua of [
    "ChatGPT-User/1.0",
    "Claude-User/1.0",
    "Perplexity-User/1.0",
  ]) {
    const { calls, tasks } = fixture(undefined, { "user-agent": ua });
    assert.equal(tasks.length, 1, ua);
    await Promise.all(tasks);
    assert.equal(calls.length, 1, ua);
    assert.equal(JSON.parse(calls[0][1].body).user_agent, ua);
  }
});
