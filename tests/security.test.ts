import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index";

const origin = "https://splitwise-mcp-console.goldenbarge16.chatgpt.site";
const token = "test-token-" + "x".repeat(40);
const env = {CONSOLE_ORIGIN: origin, MCP_ACCESS_TOKEN: token, SPLITWISE_API_KEY: "test-key"};
const ctx = {waitUntil() {}} as unknown as ExecutionContext;
const request = (path: string, init: RequestInit = {}) =>
  worker.fetch(new Request("https://example.workers.dev" + path, init), env, ctx);

test("public shell is unavailable and untrusted browser origins are rejected", async () => {
  assert.equal((await request("/console")).status, 404);
  const bad = await request("/mcp", {method:"OPTIONS",headers:{Origin:"https://evil.example"}});
  assert.equal(bad.status, 403);
  assert.equal(bad.headers.get("Access-Control-Allow-Origin"), null);
});
test("the private console receives preflight and authentication errors without secrets", async () => {
  const pre = await request("/mcp", {method:"OPTIONS",headers:{Origin:origin}});
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("Access-Control-Allow-Origin"), origin);
  const res = await request("/mcp", {method:"POST",headers:{Origin:origin, Authorization:"Bearer incorrect"}});
  assert.equal(res.status, 401);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), origin);
  assert.doesNotMatch(await res.text(), /test-key|test-token/);
});
test("missing keys fail closed and authorized requests discover read-only tools", async () => {
  const noKey = await worker.fetch(new Request("https://example.workers.dev/mcp", {method:"POST",headers:{Authorization:"Bearer "+token}}), {...env,SPLITWISE_API_KEY:""}, ctx);
  assert.equal(noKey.status, 503);
  const body = {jsonrpc:"2.0",id:1,method:"tools/list",params:{}};
  const res = await request("/mcp", {method:"POST",headers:{Host:"example.workers.dev",Origin:origin,Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json, text/event-stream"},body:JSON.stringify(body)});
  assert.equal(res.status, 200);
  const raw = await res.text();
  const json = JSON.parse(raw.includes("data: ") ? raw.split("data: ")[1].trim() : raw);
  assert.equal(json.result.tools.length, 5);
  assert.ok(json.result.tools.every((tool: {annotations:{readOnlyHint:boolean}}) => tool.annotations.readOnlyHint));
});
