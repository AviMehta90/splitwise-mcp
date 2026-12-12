import { test } from "node:test";
import assert from "node:assert/strict";
import { consoleResponse } from "../src/console";

test("console shell serves no embedded credentials and uses restrictive headers", async () => {
  const response = consoleResponse("/console");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.match(response.headers.get("Content-Security-Policy") ?? "", /frame-ancestors 'none'/);
  const html = await response.text();
  assert.match(html, /Management console/);
  assert.match(html, /src="\/console.js"/);
  assert.match(html, /type="password"/);
});

test("console script parses and avoids persistent storage", async () => {
  const response = consoleResponse("/console.js");
  assert.match(response.headers.get("Content-Type") ?? "", /javascript/);
  const script = await response.text();
  assert.doesNotThrow(() => new Function(script));
  assert.doesNotMatch(script, /localStorage|sessionStorage|document\.cookie/);
  assert.match(script, /fetch\("\/mcp"/);
});
