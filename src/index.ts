import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";
import { SplitwiseClient } from "./splitwise-client";
import { authorize } from "./auth";
import { consoleResponse } from "./console";

interface Env { SPLITWISE_API_KEY?: string; MCP_ACCESS_TOKEN?: string }
const annotations = {readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:true};
const result = (data: unknown) => ({content:[{type:"text" as const,text:JSON.stringify(data)}]});
const safe = async (fn:()=>Promise<unknown>) => {
  try { return result(await fn()); }
  catch { return {isError:true,content:[{type:"text" as const,text:"Splitwise request failed. Check credentials, filters or upstream availability."}]}; }
};
export function createServer(key: string) {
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
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && ["/", "/console", "/console.js"].includes(path)) return consoleResponse(path);
    if (path === "/health" && request.method === "GET") return new Response("ok",{headers:{"Cache-Control":"no-store"}});
    if (path !== "/mcp") return new Response("Not found",{status:404});
    if (!env.MCP_ACCESS_TOKEN || env.MCP_ACCESS_TOKEN.length < 32 || !env.SPLITWISE_API_KEY) return new Response("Not configured",{status:503});
    if (!(await authorize(request.headers.get("Authorization"),env.MCP_ACCESS_TOKEN))) return new Response("Unauthorized",{status:401,headers:{"WWW-Authenticate":"Bearer","Cache-Control":"no-store"}});
    const handler = createMcpHandler(()=>createServer(env.SPLITWISE_API_KEY!),{route:"/mcp"});
    const response = await handler(request,env,ctx);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control","no-store");
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  }
};
