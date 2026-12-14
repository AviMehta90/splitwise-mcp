export function guide({head,button,esc,icon}){
  return head('How to use','Sign in for live Splitwise access, or choose the demo to explore.','<a class="button" href="./README.md" download="README.md">'+icon('file')+'Download README</a>')+
  `<section class="panel">
    <h3>Try a request</h3>
    <p>The console starts disconnected in live setup. For a simulation, choose <strong>Configure connection → Demo server → Use demo server</strong>, then select <code>get_expenses</code>. In <strong>Arguments</strong>, set <code>limit</code> to <code>1</code> and choose <strong>Run tool</strong>. The response should show one expense. Try <code>group_id</code> set to <code>9999</code> to see a tool error.</p>
    <p>Choose <strong>Schema</strong> to see accepted fields. Use <strong>Formatted</strong> to read the result or <strong>Raw</strong> to inspect the JSON-RPC envelope. The copy icon in Request copies the full request.</p>
    <p>The nine demo tools use fictional data in this tab. Create an expense and run <code>get_expenses</code> again to see it. Reload to restore the sample data.</p>
    <div class="row"><button class="button primary" data-page="console">Open console</button><button class="button" data-page="api">API reference</button></div>
  </section>
  <section class="panel">
    <h3>Connect your Splitwise account</h3><p>Choose <strong>Sign in</strong> and continue with Google. In your account, submit your personal Splitwise API key. The backend verifies it with Splitwise and stores it encrypted. Your saved key is never returned to this page.</p><p>Once connected, the console automatically discovers five read-only live tools. No MCP bearer token is needed inside your signed-in console. Use <strong>Agent tokens</strong> to create a named, expiring token for clients that support bearer headers. Copy it once and keep it in your agent’s secret settings. Revoke it here when no longer needed.</p><p>Signing out clears the console’s live connection, responses, drafts and history. Disconnecting Splitwise deletes the stored key and revokes all agent tokens. ChatGPT OAuth and public onboarding are still pending.</p><h3>Connect another MCP server</h3>
    <p>Choose <strong>Configure connection</strong>, then <strong>Live server</strong>. Enter a trusted HTTPS MCP endpoint. A local server on a loopback address can also work if your browser permits it. Supply a short-lived MCP access token only if the server requires one.</p>
    <p>The console initializes the session and lists tools before switching. A failed attempt leaves the previous connection in place. Check the server name and endpoint before running a live tool. You will be asked to confirm each live call.</p>
    <p>From <strong>Server</strong>, test the connection with a ping, reload the tool list, inspect negotiated capabilities or disconnect. Disconnecting clears the MCP token and drafts. Tool history stays until you clear it or reload.</p>
    <div class="row">${button('connectLive','Configure live server')}<button class="button" data-page="server">Manage server</button></div>
  </section>
  <section class="panel"><h3>History and shortcuts</h3>
    <p>Open a <strong>History</strong> entry and choose <strong>Load in console</strong> to restore that request and response without sending anything. Restore is available on the same endpoint when the tool still exists.</p>
    <p>Press <kbd>/</kbd> to search tools, <kbd>Ctrl</kbd> or <kbd>⌘</kbd> with <kbd>Enter</kbd> to run, and <kbd>Esc</kbd> to close a dialog.</p>
  </section>
  <section class="panel"><h3>Troubleshooting</h3>
    <details><summary>Network or cross-origin error</summary><p>Check DNS, TLS, redirects and browser access. Allow the exact origin <code>${esc(location.origin)}</code> on your MCP server. Handle CORS preflight for POST and DELETE, allow the headers in the API reference and expose <code>Mcp-Session-Id</code>. Check browser policy if requests are blocked before reaching the service.</p></details>
    <details><summary>Unauthorized or forbidden</summary><p>Check the MCP token expiry, scope and origin policy. The connection dialog accepts MCP tokens only. Submit a Splitwise API key only through your signed-in account’s dedicated Splitwise connection form.</p></details>
    <details><summary>Missing tools or protocol errors</summary><p>Verify the Streamable HTTP path and MCP version. For a stdio-only server, add an authenticated HTTP adapter. Refresh the catalog after a tool change and reconnect after session expiry.</p></details>
    <details><summary>Timeout on a write</summary><p>Inspect the current data or server logs before trying again. A timeout does not prove the operation failed. The console never retries a write automatically.</p></details>
  </section>
  <section class="panel"><h3>Source and deployment</h3><p>The standalone source includes a README, local tests and an example GitHub Actions check. Add it on a feature branch and review a pull request before release. Keep all Splitwise credentials in server-side secret storage.</p>
  <div class="row"><a class="button" href="./splitwise-console.zip" download>Download source ZIP</a><a class="button" href="./README.md" download="README.md">Download README</a></div></section>`
}
export function reference({head,sample,client,tools,esc,initParams,defaults,toolPacket}){
  const methods=[
    ['initialize','Start a session and negotiate protocol version and capabilities.',{jsonrpc:'2.0',id:'ctl-1',method:'initialize',params:initParams}],
    ['notifications/initialized','Confirm readiness after initialization. This notification has no request ID.',{jsonrpc:'2.0',method:'notifications/initialized'}],
    ['tools/list','Discover available tools. A nextCursor prompts another request with params.cursor.',{jsonrpc:'2.0',id:'ctl-2',method:'tools/list',params:{}}],
    ['tools/call','Invoke a tool by name. Use the input schema supplied by the active server.',tools.length?toolPacket(1,tools[0].name,JSON.parse(defaults(tools[0]))):toolPacket(1,'tool_name',{})],
    ['ping','Check that a session responds. A successful result is an empty object.',{jsonrpc:'2.0',id:'ctl-3',method:'ping',params:{}}]
  ]
  return head('API reference','MCP over Streamable HTTP · JSON-RPC 2.0','<button class="button" data-page="console">Open console</button>')+
  `<section class="panel"><h3>Tool catalog (${tools.length})</h3>
  <p>${client?.demo?'These simulated interfaces illustrate a Splitwise integration. Connect a live server to replace them with its advertised schemas.':client?'Discovered at <code>'+esc(client.endpoint)+'</code>. Review generated examples before use.':'Connect a server to load its tool catalog.'}</p><br>
  ${tools.map((t,i)=>'<details><summary><code>'+esc(t.name)+'</code></summary><p>'+esc(t.description)+'</p><h4>Example request</h4>'+sample(toolPacket(i+1,t.name,JSON.parse(defaults(t))))+'<h4>Input schema</h4>'+sample(t.inputSchema)+'<button class="button" data-use="'+i+'">Open in console</button></details>').join('')}
  </section>
  <section class="panel"><h3>Client methods</h3><p>POST each message to the same endpoint. The console offers MCP <code>2025-11-25</code> and accepts <code>2025-06-18</code> or <code>2025-03-26</code> during negotiation.</p><br>
  ${methods.map(([name,desc,example])=>'<details><summary><code>'+name+'</code></summary><p>'+desc+'</p>'+sample(example)+'</details>').join('')}
  </section>
  <section class="panel"><h3>HTTP and authentication</h3>
    <p>Send <code>Content-Type: application/json</code> and <code>Accept: application/json, text/event-stream</code>. Subsequent requests include <code>MCP-Protocol-Version</code> and any issued <code>Mcp-Session-Id</code>. A supplied MCP token uses the <code>Authorization</code> bearer header. The client omits cookies and rejects redirects.</p>
    <p>Allow these headers and this origin for browser access. Handle OPTIONS, POST and optional session DELETE. Expose the session ID response header. Origin checks supplement server-side authentication and authorization.</p>
    <pre class="sample">${esc(location.origin)}</pre>
    <p>The client reads JSON or a streamed POST response. It does not launch stdio servers, run OAuth flows, resume streams, handle server-initiated requests or open a background SSE subscription. Refresh tools manually.</p>
  </section>
  <section class="panel"><h3>Reading results</h3>
    <p>Formatted view prefers <code>result.structuredContent</code>, then a single text item or the content array. Raw view shows the compact message with known connection secrets redacted. The size is the UTF-8 size of that message.</p>
    ${sample({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:'Example result'}],isError:false}})}
    <p>Check <code>error</code> for RPC failures or <code>result.isError</code> for tool failures. Local transport failures appear as an error with <code>source</code> set to <code>console</code>. The client limits replies to 2 MiB and times out after 20 seconds.</p>
  </section>`
}

