import {icon,decorate} from './visual.js'
import {demoClient,demoTools} from './demo.mjs'
import {getArgs,createClient,toolPacket,prettyResult,TransportError,initParams} from './client.mjs'
import {guide,reference} from './docs.js'

decorate()
const $=id=>document.getElementById(id)
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const json=v=>JSON.stringify(v,null,2)
const timing=ms=>Math.round(ms)+' ms'
const byteCount=n=>n>=1024?(n/1024).toFixed(1)+' KB':n+' B'
const args=$('args'),modal=$('modal'),content=$('content')
const demo=demoClient()
let client=null,tools=[],active,history=[],requestNo=0,busy=false,latest=null,raw=false,schema=false,toastTimer
let drafts=new Map(),diagnostic='',connectedAt=new Date(),page='console',stale=false
const apple=/iPhone|Mac|iPad/.test(navigator.platform)
$('keyHint').textContent=apple?'⌘ ↵':'Ctrl ↵'
const status=(ok)=>'<span class="badge '+(ok?'ok':'bad')+'">'+icon(ok?'valid':'alert')+(ok?'Success':'Failed')+'</span>'
const sample=val=>'<pre class="sample">'+highlight(json(val))+'</pre>'
const button=(id,label,kind='')=>'<button id="'+id+'" class="button '+kind+'">'+label+'</button>'
const msg=(symbol,title,detail,action='')=>'<div class="empty">'+icon(symbol)+'<strong>'+esc(title)+'</strong><p>'+esc(detail)+'</p>'+action+'</div>'
function highlight(str){
  if(str.length>75000)return esc(str)
  return str.split(/("(?:\\.|[^"\\])*"(?=\s*:)?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/g).map((part,i,all)=>{
    const text=esc(part)
    if(i%2===0)return text
    const kind=part.startsWith('"')?(/^\s*:/.test(all[i+1])?'key':'str'):/[a-z]/.test(part[0])?'bool':'num'
    return '<span class="'+kind+'">'+text+'</span>'
  }).join('')
}
function code(view,str){
  if(str.length>190000||str.split('\n',2501).length>2500){
    const pre=document.createElement('pre')
    pre.className='sample'
    pre.textContent=str
    view.replaceChildren(pre)
  }else{
    view.innerHTML=str.split('\n').map(line=>'<div class="line"><span>'+highlight(line)+'</span></div>').join('')
  }
  view.scrollTop=0;view.scrollLeft=0
}
function toast(text){
  clearTimeout(toastTimer)
  const t=$('toast')
  ;($('full').open?$('full'):modal.open?modal:document.body).append(t)
  t.textContent=text;t.hidden=false
  toastTimer=setTimeout(()=>{t.hidden=true},2600)
}
async function copy(text){
  try{await navigator.clipboard.writeText(text);toast('Copied to clipboard')}
  catch{const target=document.createElement('textarea');target.value=text
    ;($('full').open?$('full'):modal.open?modal:document.body).append(target)
    target.select();let done=false;try{done=document.execCommand('copy')}catch{}target.remove()
    toast(done?'Copied to clipboard':'Clipboard unavailable. Select the text to copy it.')}
}
function dialog(title,html){
  $('dialogTitle').textContent=title;content.innerHTML=html
  if(!modal.open)modal.showModal()
  content.scrollTop=0
  if($('cancel'))$('cancel').onclick=()=>modal.close()
}
$('close').onclick=()=>modal.close()
modal.addEventListener('click',e=>{if(e.target===modal&&!busy)modal.close()})
modal.addEventListener('close',()=>{if(!modal.open)content.replaceChildren()})
function setTitle(el,label){el.title=label;el.setAttribute('aria-label',label)}
$('theme').onclick=()=>{
  const next=document.documentElement.dataset.theme==='dark'?'light':'dark'
  document.documentElement.dataset.theme=next
  setTitle($('theme'),'Switch to '+(next==='dark'?'light':'dark')+' mode')
  $('theme').innerHTML=icon(next==='dark'?'sun':'moon')
}
const accountEndpoint='https://kuiysvmlddnghlwgcoyr.supabase.co/functions/v1/splitwise-gateway/mcp'
let accountEmail=null,accountConnected=false,accountGeneration=0
const accountModal=$('accountModal'),accountFrame=$('accountFrame')
function openAccount(){if(modal.open)modal.close();if(!accountModal.open)accountModal.showModal()}
$('closeAccount').onclick=()=>accountModal.close()
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==accountFrame.contentWindow||e.data?.type!=='splitwise-account')return
  const email=typeof e.data.email==='string'?e.data.email:null
  const changed=email!==accountEmail
  if(changed){accountGeneration++;history=[];drafts.clear();latest=null}
  accountEmail=email
  accountConnected=!!email&&e.data.connected===true
  if((client?.account&&!accountConnected)||(changed&&client&&!client.demo)){changeClient(null,[]);history=[];refreshBanner()}
  if(accountConnected&&!client?.account&&!busy)connectAccount()
  if(changed){showResult();refreshBanner();if(page!=='console')renderPage()}
  $('profile').textContent=accountEmail?'Account':'Sign in'
  $('profile').title=accountEmail||'Sign in with Google'
  $('profile').setAttribute('aria-label',accountEmail?'Your account':'Sign in with Google')
})
$('profile').textContent='Sign in'
setTitle($('profile'),'Sign in with Google')
$('profile').onclick=()=>{
  dialog('Your account','<p>'+icon('lock')+' <strong>'+esc(accountEmail||'You are not signed in')+'</strong></p><p>Manage your account, sign-in and admin access here. Connect your own Splitwise account and manage your agent tokens here.</p><div class="modal-foot">'+button('cancel','Close')+button('openAccount',accountEmail?'Open account':'Sign in with Google','primary')+(accountEmail?button('signoutAccount','Sign out'):'')+'</div>')
  $('openAccount').onclick=openAccount
  if($('signoutAccount'))$('signoutAccount').onclick=()=>{accountFrame.contentWindow.postMessage({type:'splitwise-signout'},location.origin);modal.close()}
}
function refreshBanner(){
  const online=client&&!stale
  $('serverName').textContent=client?.name||'No server'
  $('endpoint').textContent=client?.endpoint||'Configure an endpoint'
  $('endpoint').title=client?.endpoint||''
  $('copyEndpoint').hidden=!client
  $('state').className='badge '+(online?'ok':'bad')
  $('state').textContent=online?'Connected':stale?'Connection error':'Disconnected'
  $('notice').innerHTML=client?.demo?icon('flask')+' <strong>Demo mode</strong> <b>·</b> Simulated data only':client?icon('lock')+' <strong>Live endpoint</strong> <b>·</b> Requests can affect real data':icon('lock')+' <strong>Live setup</strong> <b>·</b> Sign in and connect your Splitwise account, or choose demo mode'
  $('protocol').textContent=client?'MCP '+client.protocol:'MCP'
  $('toolCount').textContent=tools.length
  $('historyCount').hidden=!history.length
  $('historyCount').textContent=history.length
}
$('copyEndpoint').onclick=()=>copy(client.endpoint)
function defaults(t){
  if(!t)return ''
  if(t.sample)return json(t.sample)
  const s=t.inputSchema,props=s.properties||{},entries=[]
  for(const [k,v] of Object.entries(props)){
    if(!v||typeof v!=='object'||/key|token|secret|password|authorization/i.test(k))continue
    if(Object.hasOwn(v,'default'))entries.push([k,v.default])
    else if(Array.isArray(s.required)&&s.required.includes(k))entries.push([k,v.enum?.[0]??({number:0,integer:0,boolean:false,object:{},array:[]}[v.type]??'')])
  }
  return json(Object.fromEntries(entries))
}
function filter(){
  const query=$('search').value.toLowerCase().trim()
  let group='',html=''
  tools.forEach((tool,i)=>{
    if(![tool.name,tool.description,tool.group,tool.name.replaceAll('_',' ')].join(' ').toLowerCase().includes(query))return
    if(group!==tool.group){group=tool.group;html+='<h3>'+esc(group)+'</h3>'}
    const current=tool===active
    html+='<button type="button" title="'+esc(tool.name)+'" data-idx="'+i+'" aria-pressed="'+current+'" class="tool '+(current?'active':'')+'">'+icon(tool.icon)+'<span>'+esc(tool.name)+'</span>'+(current?icon('right'):'')+'</button>'
  })
  $('toolList').innerHTML=html||(tools.length?msg('search','No matching tools','Try a different name.',button('clearSearch','Clear search')):msg('wrench','No tools available',client?'Refresh to check for tools.':'Connect a server to begin.'))
  if($('clearSearch'))$('clearSearch').onclick=()=>{$('search').value='';filter();$('search').focus()}
}
function picker(open){
  $('picker').setAttribute('aria-expanded',String(open));$('toolPanel').classList.toggle('open',open)
}
$('picker').onclick=()=>picker(!$('toolPanel').classList.contains('open'))
$('search').oninput=filter
$('toolList').onclick=e=>{
  const b=e.target.closest('[data-idx]')
  if(!b||busy)return
  const t=tools[Number(b.dataset.idx)]
  if(active!==t)select(t)
  picker(false)
}
function select(t,override){
  active=t;latest=null
  $('toolName').textContent=t?.name||'No tool selected'
  $('mobileTool').textContent=t?.name||'Select a tool'
  const readonly=t?.annotations.readOnlyHint===true
  $('kind').textContent=readonly?'Read-only':t?.annotations.destructiveHint?'Destructive':'May write'
  $('kind').className='badge '+(readonly?'read':'warning')
  $('kind').hidden=!t
  $('description').textContent=t?t.description||'No description provided by the server.':client?'Choose a tool from the server.':'Configure a connection to get started.'
  args.value=override??drafts.get(t?.name)??defaults(t)
  args.scrollTop=0;args.scrollLeft=0
  $('argError').hidden=true
  if(t)code($('schema'),json(t.inputSchema))
  else $('schema').replaceChildren()
  filter();setSchema(false);setRaw(false);editor();lock()
}
function toggleTabs(first,second,which){
  ;[$(first),$(second)].forEach((el,i)=>{el.classList.toggle('selected',which===i);el.setAttribute('aria-pressed',String(which===i))})
}
function setSchema(next){
  schema=next;toggleTabs('argsTab','schemaTab',+next)
  $('editor').hidden=next;$('schema').hidden=!next;$('format').hidden=next
  if(!next)scrollEditor()
}
$('argsTab').onclick=()=>setSchema(false)
$('schemaTab').onclick=()=>setSchema(true)
function scrollEditor(){
  $('highlight').scrollTop=args.scrollTop;$('highlight').scrollLeft=args.scrollLeft
  $('numbers').scrollTop=args.scrollTop
}
args.onscroll=scrollEditor
function editor(){
  const str=args.value,n=str.split('\n').length
  $('numbers').textContent=Array.from({length:Math.min(n,5000)},(_,i)=>i+1).join('\n')
  $('highlight').innerHTML=highlight(str)+'\n'
  scrollEditor()
  let err=''
  if(active){
    drafts.set(active.name,str)
    try{getArgs(str)}catch(e){err=e.message}
  }
  $('validation').className='hint'+(err?' error-text':'')
  $('validation').innerHTML=!active?'':err?icon('alert')+'Invalid input':icon('valid')+'Valid JSON'
  $('argError').hidden=!err;$('argError').textContent=err
}
args.oninput=editor

$('reset').onclick=()=>{args.value=defaults(active);setSchema(false);editor();toast('Arguments reset')}
$('format').onclick=()=>{try{args.value=json(getArgs(args.value));editor();toast('JSON formatted')}catch{editor();args.focus()}}
$('copyRequest').onclick=()=>{try{copy(json(toolPacket(requestNo+1,active.name,getArgs(args.value))))}catch{setSchema(false);editor();args.focus()}}
function outputText(item){
  if(raw)return JSON.stringify(item.packet)
  const value=prettyResult(item.packet)
  return typeof value==='string'?value:json(value)
}
function showResult(){
  const result=$('result')
  $('copyResult').disabled=!latest
  if(!latest){
    $('metrics').innerHTML=''
    result.innerHTML=msg('terminal','Ready to run',active?'Run the tool to see its response here.':'Select a tool to begin.')
    return
  }
  const r=latest
  $('metrics').innerHTML=status(r.ok)+'<span class="hint">'+icon('clock')+timing(r.ms)+'</span><span class="hint">'+icon('size')+byteCount(r.bytes)+'</span>'
  if(!r.ok&&!raw){
    const detail=prettyResult(r.packet)
    result.innerHTML=msg('alert',r.failTitle,typeof detail==='string'?detail:detail?.message||json(detail),r.connection?button('fix','Configure connection'):'')
    if($('fix'))$('fix').onclick=()=>{if($('full').open)$('full').close();configure('live')}
  }else code(result,outputText(r))
}
function setRaw(next){
  raw=next;toggleTabs('prettyTab','rawTab',+next);showResult()
}
$('prettyTab').onclick=()=>setRaw(false)
$('rawTab').onclick=()=>setRaw(true)
$('wrap').onclick=()=>{$('wrap').setAttribute('aria-pressed',String($('result').classList.toggle('wrapped')))}
$('copyResult').onclick=()=>{if(latest)copy(outputText(latest))}
$('expand').onclick=()=>{
  if($('full').open)return $('full').close()
  $('full').append($('response'));$('full').showModal()
  $('expand').innerHTML=icon('shrink');setTitle($('expand'),'Collapse response')
}
$('full').onclose=()=>{
  document.querySelector('.workspace').append($('response'))
  $('expand').innerHTML=icon('expand');setTitle($('expand'),'Expand response')
}
function lock(){
  for(const id of ['copyRequest','reset','format','run','schemaTab'])$(id).disabled=busy||!active
  $('refresh').disabled=busy||!client
  $('configure').disabled=busy;args.readOnly=busy||!active
  if($('connectLive'))$('connectLive').disabled=busy
  document.querySelectorAll('.tool,[data-lock]').forEach(b=>b.disabled=busy)
}
function setBusy(b){busy=b;lock()}
function confirmTool(packet){
  return new Promise(resolve=>{
    const live=!client.demo
    dialog(live?'Run on live server?':'Delete demo expense?',
      '<p><strong>'+esc(packet.params.name)+'</strong> on <code>'+esc(client.endpoint)+'</code></p>'+sample(packet.params.arguments)+
      '<p>'+(live?'This sends the arguments to the selected MCP endpoint. It may change real data. Verify the endpoint and arguments before continuing.':'This only changes data in the current demo.')+'</p><div class="modal-foot">'+button('cancel','Cancel')+button('confirm',live?'Run live tool':'Delete expense',live?'primary':'danger')+'</div>')
    modal.addEventListener('close',()=>resolve(false),{once:true})
    $('confirm').onclick=()=>{resolve(true);modal.close()}
  })
}
async function run(){
  if(busy||!client||!active||modal.open)return
  let parsed
  try{parsed=getArgs(args.value)}catch{setSchema(false);editor();args.focus();return}
  const source=client,generation=accountGeneration
  const packet=toolPacket(requestNo+1,active.name,parsed)
  if((!source.demo||active.annotations.destructiveHint)&&!(await confirmTool(packet)))return
  if(client!==source||generation!==accountGeneration)return
  requestNo++
  setBusy(true);latest=null
  $('run').innerHTML=icon('refresh')+'Running...'
  $('run').querySelector('svg').classList.add('spin')
  $('metrics').textContent='';$('result').innerHTML=msg('activity','Running tool',active.name)
  $('copyResult').disabled=true
  const start=performance.now()
  let reply,connection=false
  try{reply=await source.call(packet);stale=false;diagnostic=''}
  catch(e){
    connection=e instanceof TransportError
    const detail=e.message+(source.demo?'':' Verify the outcome on the server before repeating this request.')
    reply={jsonrpc:'2.0',id:packet.id,error:{code:-32000,message:detail,source:'console'}}
    diagnostic=detail;stale=connection
  }
  if(client!==source||generation!==accountGeneration){
    $('run').innerHTML=icon('play')+'Run tool <kbd>'+(apple?'⌘ ↵':'Ctrl ↵')+'</kbd>'
    setBusy(false);latest=null;showResult();refreshBanner();return
  }
  const ms=performance.now()-start,ok=!(reply.error||reply.result?.isError)
  latest={name:active.name,request:packet,packet:reply,ok,connection,ms,bytes:new TextEncoder().encode(JSON.stringify(reply)).length,at:new Date(),demo:source.demo,endpoint:source.endpoint,failTitle:connection?'Connection failed':reply.error?'MCP request failed':'Tool returned an error'}
  history.unshift(latest)
  if(history.length>100)history.pop()
  $('run').innerHTML=icon('play')+'Run tool <kbd>'+(apple?'⌘ ↵':'Ctrl ↵')+'</kbd>'
  setBusy(false);refreshBanner();setRaw(false)
  if(page==='history'||page==='server'||page==='api')renderPage()
  else if(page==='console'&&matchMedia('(max-width:720px)').matches&&requestNo>1)$('response').scrollIntoView({block:'start'})
}
$('run').onclick=run
document.addEventListener('keydown',e=>{
  if(modal.open||accountModal.open||$('full').open||page!=='console')return
  if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();run()}
  if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(e.target.tagName)){e.preventDefault();picker(true);$('search').focus()}
})
async function accountRequest(endpoint,options){
  if(endpoint!==accountEndpoint)throw new TransportError('Account transport requires the configured personal endpoint.')
  const id=crypto.randomUUID()
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{window.removeEventListener('message',receive);options.signal?.removeEventListener('abort',abort)}
    const abort=()=>{cleanup();reject(new TransportError('Account request ended. Sign in again if needed.'))}
    const receive=e=>{
      if(e.origin!==location.origin||e.source!==accountFrame.contentWindow||e.data?.type!=='splitwise-mcp-response'||e.data.id!==id)return
      cleanup()
      resolve(new Response(e.data.status===204?null:e.data.body,{status:e.data.status,headers:e.data.headers}))
    }
    if(options.signal?.aborted)return abort()
    window.addEventListener('message',receive)
    options.signal?.addEventListener('abort',abort,{once:true})
    accountFrame.contentWindow.postMessage({type:'splitwise-mcp-request',id,body:options.body},location.origin)
  })
}
async function connectAccount(){
  if(busy)return
  if(!accountConnected){openAccount();return}
  if(modal.open)modal.close()
  const generation=accountGeneration
  let next
  setBusy(true)
  try{
    next=createClient(accountEndpoint,'',25000,accountRequest)
    next.account=true
    const catalog=await next.connect()
    if(generation!==accountGeneration||!accountConnected){next.close();return}
    changeClient(next,catalog);toast('Your live account connected · '+catalog.length+' read-only tools')
  }catch(e){next?.close();diagnostic=e.message;toast(e.message)}
  finally{setBusy(false);refreshBanner()}
}
function changeClient(next,list){
  if(client!==next)client?.close()
  client=next;tools=list;connectedAt=new Date();drafts.clear();diagnostic='';stale=false
  $('search').value='';picker(false);select(tools[0]);refreshBanner()
  if(page!=='console')renderPage()
}
function configure(mode=client?.demo?'demo':'live'){
  if(busy)return
  const live=mode==='live'
  dialog('Configure connection',
    '<div class="segment"><button id="demoMode" class="'+(!live?'chosen':'')+'">'+icon('flask')+'Demo server</button><button id="liveMode" class="'+(live?'chosen':'')+'">'+icon('server')+'Live server</button></div>'+
    (live?'<p>Use your signed-in account for your personal Splitwise tools.</p>'+button('useAccount',accountEmail?'Open my Splitwise account':'Sign in with Google','primary')+'<p>Or connect another trusted MCP endpoint over Streamable HTTP.</p><label for="url">Server endpoint</label><input type="url" class="field" id="url" autocomplete="off" spellcheck="false" placeholder="https://example.com/mcp"><label for="token">MCP bearer token <span>(optional)</span></label><input type="password" id="token" class="field" autocomplete="off" spellcheck="false" placeholder="In memory only"><p class="note">Use only a short-lived MCP token. Keep all Splitwise credentials on your server. Disconnecting clears the token.</p>':
    '<p>Explore nine tools with simulated Splitwise data. Changes stay in this tab until you reload. No requests go to Splitwise.</p>')+
    '<div role="alert" class="inline-error" id="connectionError" hidden></div><div class="modal-foot">'+button('cancel','Cancel')+button('connect',live?'Connect':'Use demo server','primary')+'</div>')
  $('demoMode').onclick=()=>{if(live)configure('demo')}
  $('liveMode').onclick=()=>{if(!live)configure('live')}
  if(live){
    $('url').value=client&&!client.demo?client.endpoint:accountEndpoint
    $('useAccount').onclick=()=>accountConnected?connectAccount():openAccount()
    $('url').oninput=()=>{$('token').value=''}
    $('token').onkeydown=$('url').onkeydown=e=>{if(e.key==='Enter')$('connect').click()}
  }
  $('connect').onclick=async()=>{
    if(busy)return
    if(!live){if(client!==demo||stale)changeClient(demo,demoTools);modal.close();toast('Demo server connected');return}
    const btn=$('connect'),err=$('connectionError')
    err.hidden=true;setBusy(true)
    for(const id of ['connect','url','token','demoMode','liveMode'])$(id).disabled=true
    btn.textContent='Connecting...'
    let next
    try{
      if($('url').value.trim()===accountEndpoint&&!$('token').value.trim()){
        if(!accountConnected){setBusy(false);openAccount();return}
        setBusy(false);await connectAccount();return
      }
      next=createClient($('url').value,$('token').value)
      $('token').value=''
      const catalog=await next.connect()
      if(!modal.open||!btn.isConnected){next.close();return}
      changeClient(next,catalog);modal.close();toast('Connected · '+tools.length+' tools discovered')
    }catch(e){
      next?.close()
      err.hidden=false;err.textContent=e.message
      if($('token'))$('token').value=''
    }finally{
      setBusy(false)
      if(btn.isConnected&&modal.open){
        for(const id of ['connect','url','token','demoMode','liveMode'])$(id).disabled=false
        btn.textContent='Connect'
      }
    }
  }
}
$('configure').onclick=()=>configure()
async function test(action){
  if(busy||!client)return
  setBusy(true);$('refresh').firstElementChild.classList.add('spin')
  const start=performance.now()
  try{
    if(action==='ping')await client.ping()
    else {
      const list=await client.list(),name=active?.name
      tools=list
      const current=list.find(t=>t.name===name)
      if(!current)select(tools[0])
      else{
        const last=latest,wasRaw=raw,wasSchema=schema
        select(current);latest=last;setSchema(wasSchema);setRaw(wasRaw)
      }
    }
    stale=false
    diagnostic=(action==='ping'?'Ping succeeded':tools.length+' tools discovered')+' in '+timing(performance.now()-start)+(client.demo?' (simulated)':'')
    toast(diagnostic)
  }catch(e){stale=e instanceof TransportError;diagnostic=e.message;toast(e.message)}
  finally{
    setBusy(false);$('refresh').firstElementChild.classList.remove('spin')
    refreshBanner();if(page!=='console')renderPage()
  }
}
$('refresh').onclick=()=>test('list')
const sub=$('subpage')
const head=(title,desc,action='')=>'<div class="page-head"><div><h2>'+title+'</h2><p>'+desc+'</p></div>'+action+'</div>'
const niceTime=when=>when.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})
function historyPage(){
  sub.innerHTML=head('Request history','The latest 100 tool calls in this tab. Reloading clears the session.',history.length?button('clearHistory',icon('trash')+'Clear history'):'')+
    (history.map((r,i)=>'<div class="panel history-item"><button class="log" data-log="'+i+'">'+status(r.ok)+'<strong>'+esc(r.name)+'</strong><span class="source">'+(r.demo?'Demo server':'Live server')+'</span><span class="duration">'+timing(r.ms)+'</span><time>'+niceTime(r.at)+'</time>'+icon('right')+'</button></div>').join('')||'<div class="panel">'+msg('history','No requests yet','Run a tool in the console to start a new history.',button('toConsole','Open console','primary'))+'</div>')
  if($('toConsole'))$('toConsole').onclick=()=>navigate('console')
  if($('clearHistory'))$('clearHistory').onclick=()=>{
    dialog('Clear history?','<p>Remove all '+history.length+' entries from this tab? This keeps the current request and response in the console.</p><div class="modal-foot">'+button('cancel','Cancel')+button('clearNow','Clear history','danger')+'</div>')
    $('clearNow').onclick=()=>{history=[];modal.close();refreshBanner();historyPage()}
  }
  sub.querySelectorAll('[data-log]').forEach(b=>b.onclick=()=>{
    const item=history[b.dataset.log],tool=tools.find(t=>t.name===item.name)
    const canLoad=tool&&item.endpoint===client?.endpoint
    dialog(item.name,'<p>'+esc(item.endpoint)+' · '+niceTime(item.at)+'</p><div class="status-line">'+status(item.ok)+timing(item.ms)+' · '+byteCount(item.bytes)+'</div><h4>Request</h4>'+sample(item.request)+'<h4>Response</h4>'+sample(prettyResult(item.packet))+
      (canLoad?'':'<p class="note">Connect to this endpoint with the same tool to restore the request.</p>')+
      '<div class="modal-foot">'+button('copyLog','Copy request')+(canLoad?button('loadLog','Load in console','primary'):'')+'</div>')
    $('copyLog').onclick=()=>copy(json(item.request))
    if(canLoad){
      $('loadLog').disabled=busy
      $('loadLog').onclick=()=>{$('search').value='';select(tool,json(item.request.params.arguments));latest=item;showResult();modal.close();navigate('console');toast('Restored from history. No request sent.')}
    }
  })
}
function serverPage(){
  sub.innerHTML=head('Server management','Manage the MCP connection for this tab.',button('settings',icon('sliders')+'Configure connection','primary'))+
    '<section class="panel"><h3>'+esc(client?.name||'No server connected')+'</h3><p><code>'+esc(client?.endpoint||'Sign in to connect your Splitwise account, or configure another endpoint.')+'</code></p>'+
    (client?'<div class="status-line"><span class="badge '+(stale?'bad':'ok')+'">'+icon(stale?'alert':'valid')+(stale?'Connection error':'Connected')+'</span><span class="hint">Since '+niceTime(connectedAt)+'</span></div><div class="row">'+button('ping',icon('activity')+'Test connection')+button('reload',icon('refresh')+'Refresh tools')+button('disconnect','Disconnect','danger')+'</div>':'')+
    (diagnostic?'<div class="sample" role="status">'+esc(diagnostic)+'</div>':'')+'</section>'+
    (client?'<div class="grid"><section class="panel"><h3>Session details</h3><dl class="metadata"><dt>Transport</dt><dd>'+(client.demo?'Simulated':'Streamable HTTP')+'</dd><dt>Protocol</dt><dd>'+esc(client.protocol)+'</dd><dt>Tools</dt><dd>'+tools.length+'</dd><dt>Authentication</dt><dd>'+(client.authenticated?'MCP bearer':'None')+'</dd></dl><button class="plain" id="viewCatalog">'+icon('code')+'View API reference</button></section><section class="panel"><h3>Server capabilities</h3>'+sample({serverInfo:client.info,capabilities:client.capabilities})+'</section></div>':'')
  $('settings').onclick=()=>configure(client?.demo?'live':undefined)
  for(const id of ['settings','ping','reload','disconnect'])if($(id)){$(id).dataset.lock='';$(id).disabled=busy}
  if(!client)return
  $('ping').onclick=()=>test('ping');$('reload').onclick=()=>test('list')
  $('viewCatalog').onclick=()=>navigate('api')
  $('disconnect').onclick=()=>{
    changeClient(null,[])
    toast('Disconnected. Session credentials cleared.')
  }
}
function renderPage(){
  if(page==='history')historyPage()
  if(page==='server')serverPage()
  if(page==='docs')sub.innerHTML=guide({head,button,esc,icon})
  if(page==='api')sub.innerHTML=reference({head,sample,client,tools,esc,initParams,defaults,toolPacket})
  if(page==='docs'||page==='api'){
    sub.querySelectorAll('[data-page]').forEach(el=>el.onclick=()=>navigate(el.dataset.page))
    sub.querySelectorAll('[data-use]').forEach(el=>{
      el.disabled=busy
      el.onclick=()=>{$('search').value='';select(tools[el.dataset.use]);navigate('console')}
    })
    if($('connectLive'))$('connectLive').onclick=()=>configure('live')
  }
}
const pages=['console','history','server','docs','api']
function route(){
  const slug=location.hash.slice(1)
  page=pages.includes(slug)?slug:'console'
  if(modal.open)modal.close()
  if($('full').open)$('full').close()
  pages.forEach(p=>{$(p).classList.toggle('current',page===p);if(p===page)$(p).setAttribute('aria-current','page');else $(p).removeAttribute('aria-current')})
  $('home').hidden=page!=='console';sub.hidden=page==='console'
  renderPage();window.scrollTo(0,0)
}
function navigate(p){location.hash=p}
pages.forEach(p=>$(p).onclick=()=>navigate(p))
window.addEventListener('hashchange',route)
window.addEventListener('pagehide',()=>{if(client&&!client.demo){client.close();client=null;tools=[];history=[];drafts.clear();latest=null;args.value=''}if($('token'))$('token').value=''})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
select(null);refreshBanner();route()

