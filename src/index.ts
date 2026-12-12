import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";
import { SplitwiseClient } from "./splitwise-client";
import { authorize } from "./auth";
import { consoleResponse } from "./console";

interface Env { SPLITWISE_API_KEY?: string; MCP_ACCESS_TOKEN?: string; CONSOLE_ORIGIN?: string }
const annotations = {readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:true};
const result = (data: unknown) => ({content:[{type:"text" as const,text:JSON.stringify(data)}]});
export function createServer(key: string) {
  const safe = async (fn:()=>Promise<unknown>) => {
  if (!key) return {isError:true,content:[{type:"text" as const,text:"Splitwise is not configured. Set SPLITWISE_API_KEY in the Worker secrets."}]};
  try { return result(await fn()); }
  catch { return {isError:true,content:[{type:"text" as const,text:"Splitwise request failed. Check credentials, filters or upstream availability."}]}; }
  };
  const api = new SplitwiseClient(key);
  const server = new McpServer({name:"splitwise-mcp",version:"0.1.0"});
  server.registerTool("get_current_user",{description:"Get authenticated Splitwise profile.",annotations},()=>safe(()=>api.currentUser()));
  server.registerTool("get_friends",{description:"List friends and currency-specific balances. Negative balance means you owe.",annotations},()=>safe(()=>api.friends()));
  server.registerTool("get_groups",{description:"List expense groups and debts.",annotations},()=>safe(()=>api.groups()));
  server.registerTool("get_expense",{description:"Get a single expense with participants and shares.",annotations,inputSchema:z.object({expense_id:z.number().int().positive()})},({expense_id})=>safe(()=>api.expense(expense_id)));
  server.registerTool("get_expenses",{description:"List paginated expenses. Exclude deleted expenses and settlements from spending totals; preserve currencies.",annotations,inputSchema:z.object({
    limit:z.number().int().min(1).max(50).default(20), offset:z.number().int().nonnegative().default(0),
    group_id:z.number().int().nonnegative().optional(),friend_id:z.number().int().positive().optional(),
    dated_after:z.string().datetime({offset:true}).optional(),dated_before:z.string().datetime({offset:true}).optional()
  })},args=>safe(()=>api.expenses(args)));
  return server;
}
function allowedOrigin(origin: string | null, url: URL, configured?: string) {
  if (origin === null || origin === url.origin) return true;
  if (origin !== configured || !origin.startsWith("https://")) return false;
  try { return new URL(origin).origin === origin; } catch { return false; }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname: path } = url;
    // Only the developer's loopback server serves the legacy diagnostic shell.
    if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
        request.method === "GET" && ["/", "/console", "/console.js"].includes(path)) {
      return consoleResponse(path);
    }
    if (path !== "/mcp" && path !== "/health") return new Response("Not found", {status: 404});
    const origin = request.headers.get("Origin");
    if (!allowedOrigin(origin, url, env.CONSOLE_ORIGIN)) {
      return new Response("Origin denied", {status: 403, headers: {"Cache-Control": "no-store"}});
    }
    function reply(response: Response) {
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "no-store");
      headers.append("Vary", "Origin");
      if (origin) {
        headers.set("Access-Control-Allow-Origin", origin);
        headers.set("Access-Control-Allow-Methods", path === "/health" ? "GET" : "POST, GET, DELETE");
        headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id");
        headers.set("Access-Control-Expose-Headers", "Mcp-Session-Id, WWW-Authenticate");
      }
      return new Response(response.body, {status: response.status, headers});
    }
    if (origin && request.method === "OPTIONS") return reply(new Response(null, {status: 204}));
    if (!env.MCP_ACCESS_TOKEN || env.MCP_ACCESS_TOKEN.length < 32 || !env.SPLITWISE_API_KEY?.trim()) {
      return reply(new Response("Not configured", {status: 503}));
    }
    if (!(await authorize(request.headers.get("Authorization"), env.MCP_ACCESS_TOKEN))) {
      return reply(new Response("Unauthorized", {status: 401, headers: {"WWW-Authenticate": "Bearer"}}));
    }
    if (path === "/health") {
      return reply(request.method === "GET"
        ? Response.json({status: "ok", splitwiseConfigured: !!env.SPLITWISE_API_KEY?.trim()})
        : new Response("Method not allowed", {status: 405}));
    }
    // Both credentials must be configured before handling MCP requests.
    const handler = createMcpHandler(() => createServer(env.SPLITWISE_API_KEY?.trim() || ""), {
      route: "/mcp", corsOptions: false,
      allowedOriginHostnames: origin ? [new URL(origin).hostname] : [url.hostname]
    });
    return reply(await handler(request, env, ctx));
  }
};
