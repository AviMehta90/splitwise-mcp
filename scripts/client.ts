export {};
// Minimal Streamable HTTP JSON-RPC diagnostics client. No credentials in CLI args.
const endpoint=process.env.MCP_URL;
const token=process.env.MCP_ACCESS_TOKEN;
if (!endpoint || !token) throw new Error("Set MCP_URL and MCP_ACCESS_TOKEN");
const url=new URL(endpoint);
if(url.protocol!=="https:" && !(url.protocol==="http:" && ["localhost","127.0.0.1"].includes(url.hostname))) throw new Error("Use HTTPS for remote servers");
let session:string|null=null;
let protocol="2025-03-26";
async function rpc(method:string,params:unknown={},notification=false) {
  const headers:Record<string,string>={Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json, text/event-stream","MCP-Protocol-Version":protocol};
  if(session) headers["Mcp-Session-Id"]=session;
  const res=await fetch(url,{method:"POST",headers,redirect:"error",signal:AbortSignal.timeout(30000),body:JSON.stringify({jsonrpc:"2.0",...(notification?{}:{id:crypto.randomUUID()}),method,params})});
  if(!res.ok) throw new Error("MCP HTTP "+res.status);
  session=res.headers.get("Mcp-Session-Id")??session;
  if(notification||res.status===202) return null;
  const body=await res.text();
  const messages=res.headers.get("content-type")?.includes("text/event-stream")?body.split(/\r?\n/).filter(x=>x.startsWith("data:")).map(x=>JSON.parse(x.slice(5))):[JSON.parse(body)];
  const message=messages.find(x=>x.result!==undefined||x.error!==undefined);
  if(!message||message.error) throw new Error("MCP request failed");
  return message.result;
}
const init=await rpc("initialize",{protocolVersion:protocol,capabilities:{},clientInfo:{name:"splitwise-cli",version:"0.1.0"}});
protocol=init.protocolVersion;
await rpc("notifications/initialized",{},true);
const [tool,args]=process.argv.slice(2);
console.log(JSON.stringify(tool?await rpc("tools/call",{name:tool,arguments:args?JSON.parse(args):{}}):await rpc("tools/list"),null,2));
