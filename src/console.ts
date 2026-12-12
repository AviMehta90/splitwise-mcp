// Self-contained console: no third-party assets, cookies or persistent browser storage.
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Splitwise MCP · Management Console</title><style>
:root{color-scheme:dark;--bg:#0c1118;--panel:#151e29;--border:#293748;--muted:#98a8ba;--green:#65e0b3;--text:#eef3f9}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,sans-serif}header{border-bottom:1px solid var(--border);padding:20px 5%;display:flex;justify-content:space-between;align-items:center;gap:12px}header b{font-size:18px}small,.muted{color:var(--muted)}main{max-width:1120px;margin:auto;padding:28px 20px}h1{font-size:28px;margin:0 0 8px}h2{font-size:17px;margin:0 0 14px}section{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:20px;margin:16px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}.metric{margin:0;min-height:105px}.metric strong{font-size:23px;display:block;margin-top:8px}.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}button,input,select,textarea{font:inherit;border:1px solid var(--border);border-radius:7px;padding:10px 12px;background:#0d1520;color:var(--text)}input,textarea,select{width:100%}button{cursor:pointer}button.primary{background:var(--green);color:#082019;border:0;font-weight:700}button:disabled{opacity:.5;cursor:not-allowed}label{display:block;margin:12px 0 5px;color:var(--muted)}.grow{flex:1;min-width:180px}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:460px;overflow:auto;background:#0d1520;padding:15px;border-radius:8px;font-size:13px}.pill{border:1px solid var(--border);border-radius:20px;padding:4px 10px;font-size:12px;color:var(--green)}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px;border-bottom:1px solid var(--border)}.scroll{overflow:auto}.err{color:#ffaaaa}.ok{color:var(--green)}a{color:var(--green)}footer{padding:10px 0;color:var(--muted)}@media(max-width:550px){header{padding:16px}main{padding:18px 12px}section{padding:15px}}
</style></head><body><header><b>Splitwise MCP <small> / Console</small></b><span class="pill">Read-only</span></header><main>
<h1>Management console</h1><p class="muted">Monitor the server, explore available tools and inspect live responses.</p>
<div class="grid"><section class="metric"><small>Server health</small><strong id="health">Checking…</strong></section><section class="metric"><small>Authentication</small><strong id="auth">Disconnected</strong></section><section class="metric"><small>Discovered tools</small><strong id="count">—</strong></section></div>
<section><h2>Connection</h2><label for="token">MCP access token</label><div class="row"><div class="grow"><input id="token" type="password" autocomplete="off" spellcheck="false" placeholder="Enter your separate MCP token"></div><button id="connect" class="primary">Connect</button><button id="disconnect">Disconnect</button></div><p class="muted">Token stays in this page's memory and is cleared on disconnect or refresh. Never enter your Splitwise API key here.</p><p id="status" role="status" aria-live="polite"></p></section>
<section><h2>Tool inventory</h2><div class="scroll"><table><thead><tr><th>Tool</th><th>Description</th></tr></thead><tbody id="inventory"><tr><td colspan="2">Connect to discover tools.</td></tr></tbody></table></div></section>
<section><h2>Tool playground</h2><div class="row" id="quick"></div><label for="tool">Tool</label><select id="tool" disabled></select><label for="args">Arguments (JSON)</label><textarea id="args" rows="5" spellcheck="false">{}</textarea><div class="row" style="margin-top:12px"><button class="primary" id="run" disabled>Execute tool</button><button id="clear">Clear output</button><button id="copy" disabled>Copy JSON</button><small id="timing"></small></div><pre id="output" tabindex="0" aria-live="polite">No response yet.</pre></section>
<footer>Single-account console · no data persisted · <a href="https://github.com/AviMehta90/splitwise-mcp" rel="noreferrer">Source repository</a></footer></main><script src="/console.js" defer></script></body></html>`;

const script = `"use strict";
const $ = id => document.getElementById(id);
let token = "", session = null, protocol = "2025-03-26", tools = [], generation = 0, connected = false, busy = false;
const display = (id,value) => { $(id).textContent = value; };
const status = (msg,error=false) => { display("status",msg); $("status").className=error?"err":"ok"; };
function controls(){ $("connect").disabled=busy; $("run").disabled=busy||!connected||!tools.length; $("tool").disabled=busy||!connected; $("copy").disabled=$("output").textContent==="No response yet."; }
function reset(){generation++;token="";session=null;protocol="2025-03-26";tools=[];connected=false;busy=false;$("token").value="";display("health","Disconnected");display("auth","Disconnected");display("count","—");$("inventory").replaceChildren();$("tool").replaceChildren();$("quick").replaceChildren();$("args").value="{}";display("output","No response yet.");display("timing","");controls();}
async function health(){const g=generation;try{const r=await fetch("/health",{cache:"no-store",headers:{Authorization:"Bearer "+token}});if(g===generation)display("health",r.ok?"Online":"Unavailable");}catch{if(g===generation)display("health","Offline");}}
async function rpc(method,params={},notification=false){
 const g=generation;
 const headers={Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json, text/event-stream","MCP-Protocol-Version":protocol};
 if(session)headers["Mcp-Session-Id"]=session;
 const id=crypto.randomUUID();
 const r=await fetch("/mcp",{method:"POST",headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(30000),body:JSON.stringify({jsonrpc:"2.0",...(notification?{}:{id}),method,params})});
 if(g!==generation)throw new Error("Connection closed");
 if(!r.ok)throw new Error("MCP HTTP "+r.status);
 session=r.headers.get("Mcp-Session-Id")||session;
 if(notification||r.status===202)return null;
 let msg;
 if((r.headers.get("content-type")||"").includes("text/event-stream")){
  const reader=r.body.getReader(), decoder=new TextDecoder();let buf="";
  try{while(true){const chunk=await reader.read();if(chunk.done)break;buf+=decoder.decode(chunk.value,{stream:true}).replace(/\\r\\n/g,"\\n");let end;
    while((end=buf.indexOf("\\n\\n"))!==-1){const event=buf.slice(0,end);buf=buf.slice(end+2);const data=event.split("\\n").filter(l=>l.startsWith("data:")).map(l=>l.slice(5).trim()).join("\\n");if(data){const parsed=JSON.parse(data);if(parsed.id===id){msg=parsed;break;}}}if(msg)break;}}
  finally{await reader.cancel().catch(()=>{});}
 }else msg=await r.json();
 if(g!==generation)throw new Error("Connection closed");
 if(!msg||msg.error)throw new Error("MCP protocol request failed");
 return msg.result;
}
function defaults(tool){const schema=tool?.inputSchema||{};const args={};for(const [k,v] of Object.entries(schema.properties||{})){if(v.default!==undefined)args[k]=v.default;else if((schema.required||[]).includes(k))args[k]=v.type==="integer"||v.type==="number"?1:"";}return args;}
function choose(name){$("tool").value=name;$("args").value=JSON.stringify(defaults(tools.find(t=>t.name===name)),null,2);}
function renderTools(){const list=$("inventory"), select=$("tool"), quick=$("quick");list.replaceChildren();select.replaceChildren();quick.replaceChildren();
 for(const t of tools){const tr=document.createElement("tr"),name=document.createElement("td"),desc=document.createElement("td");name.textContent=t.name;desc.textContent=t.description||"";tr.append(name,desc);list.append(tr);const opt=document.createElement("option");opt.value=t.name;opt.textContent=t.name;select.append(opt);
 const b=document.createElement("button");b.textContent=t.name.replace(/^get_/,"").replaceAll("_"," ");b.addEventListener("click",()=>choose(t.name));quick.append(b);}
 if(tools.length)choose(tools[0].name);display("count",String(tools.length));}
$("connect").addEventListener("click",async()=>{const entered=$("token").value.trim();if(!entered)return status("Enter an MCP access token.",true);reset();token=entered;const g=generation;busy=true;controls();status("Connecting…");
 try{const init=await rpc("initialize",{protocolVersion:protocol,capabilities:{},clientInfo:{name:"splitwise-console",version:"0.1.0"}});protocol=init.protocolVersion;await rpc("notifications/initialized",{},true);const list=await rpc("tools/list");if(g!==generation)return;tools=list.tools||[];connected=true;renderTools();health();display("auth","Connected");status("Connected. Tool inventory loaded.");}
 catch(e){if(g!==generation)return;reset();status(e.message,true);}
 finally{if(g===generation){busy=false;controls();}}});
$("disconnect").addEventListener("click",()=>{reset();status("Disconnected.");});
$("tool").addEventListener("change",()=>choose($("tool").value));
$("run").addEventListener("click",async()=>{if(!connected||busy)return;let args;try{args=JSON.parse($("args").value);if(!args||Array.isArray(args)||typeof args!=="object")throw Error();}catch{return status("Arguments must be a JSON object.",true);}
 const g=generation,start=performance.now();busy=true;controls();display("output","Running…");try{const result=await rpc("tools/call",{name:$("tool").value,arguments:args});if(g!==generation)return;let value=result;if(result?.content?.length===1&&result.content[0].type==="text"){try{value=JSON.parse(result.content[0].text);}catch{}}display("output",JSON.stringify(value,null,2));status(result?.isError?"Tool returned an error.":"Tool completed.",!!result?.isError);}
 catch(e){if(g!==generation)return;display("output",e.message);status("Execution failed.",true);}
 finally{if(g===generation){busy=false;display("timing",Math.round(performance.now()-start)+" ms");controls();}}});
$("clear").addEventListener("click",()=>{display("output","No response yet.");display("timing","");controls();});
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("output").textContent);status("Copied. Treat output as private.");}catch{status("Clipboard unavailable.",true);}});
window.addEventListener("pagehide",reset);reset();
`;

export function consoleResponse(path: string): Response {
  const headers = {
    "Content-Type": path === "/console.js" ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY"
  };
  return new Response(path === "/console.js" ? script : html, { headers });
}
