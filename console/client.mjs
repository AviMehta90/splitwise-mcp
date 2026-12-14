export const versions=['2025-11-25','2025-06-18','2025-03-26']
export const clientInfo={name:'splitwise-console',version:'1.0.0'}
export const initParams={protocolVersion:versions[0],capabilities:{},clientInfo}
export function toolPacket(id,name,args){return {jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}}}
export function validUrl(value){
  let url
  try{url=new URL(value.trim())}catch{throw new Error('Enter a full MCP URL, including https:// and the endpoint path.')}
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw new Error('Use HTTPS. Plain HTTP is only accepted on localhost.')
  if(url.username||url.password||url.search||url.hash)throw new Error('Remove credentials, query parameters and fragments from the URL.')
  return url.href
}
export function getArgs(raw){
  let value
  try{value=JSON.parse(raw)}catch(e){throw new Error('Invalid JSON. '+e.message.slice(0,150))}
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Use a JSON object, for example {}.')
  JSON.stringify(value,(key,val)=>{
    if(/^(splitwise[_-]?)?(api[_-]?key|secret|password|authorization|((access|refresh|bearer|auth)[_-]?)?token|client[_-]?secret)$/i.test(key))
      throw new Error('Remove credential fields. Splitwise credentials belong on the server.')
    if(typeof val==='number'&&!Number.isFinite(val))throw new Error('Numbers must be finite.')
    return val
  })
  return value
}
const advice={
  400:'Check the endpoint path, protocol version and request arguments.',
  401:'Sign in again for your account connection, or check the MCP token and its expiry. Never use a Splitwise key.',
  403:'Check your MCP permissions and the origin allowlist.',
  404:'Verify the endpoint path. A session may also have expired. Reconnect to start a new one.',
  405:'The endpoint must accept POST for Streamable HTTP.',
  406:'Enable JSON or event-stream responses on the MCP server.',
  415:'The endpoint must accept application/json.',
  429:'The server rate limit was reached. Wait before retrying.'
}
export class TransportError extends Error {}
const invalid=msg=>{throw new TransportError(msg)}
const sizeLimit=2*1024*1024
function parseJson(raw){try{return JSON.parse(raw)}catch{invalid('Expected JSON-RPC. Check that the URL points to an MCP endpoint and not a login or HTML page.')}}
async function readPacket(res,id){
  const sse=res.headers.get('content-type')?.toLowerCase().includes('text/event-stream')
  if(!res.body)invalid('Empty HTTP response. Check the MCP endpoint and transport.')
  const reader=res.body.getReader(), decoder=new TextDecoder()
  let buffer='',size=0
  try{
    for(;;){
      const {done,value}=await reader.read()
      size+=value?.byteLength||0
      if(size>sizeLimit)invalid('Response exceeded 2 MiB. Request fewer results or a smaller page.')
      buffer+=decoder.decode(value,{stream:!done})
      if(sse){
        const events=buffer.split(/\r?\n\r?\n/)
        buffer=done?'':events.pop()
        for(const event of events){
          const data=event.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n')
          if(!data.trim())continue
          const packet=parseJson(data)
          if(packet?.id===id&&!packet.method)return packet
        }
      }
      if(done)break
    }
    if(sse)invalid('Event stream closed before a matching response arrived. Check the session and server logs.')
    return parseJson(buffer)
  }finally{reader.cancel().catch(()=>{})}
}
function errorText(err){return 'MCP '+err.code+' · '+err.message}
export function createClient(value,token='',timeout=20000,request=fetch){
  const endpoint=validUrl(value)
  token=token.trim()
  if(token&&(!/^[\x21-\x7e]+$/.test(token)||token.length>8192))throw new Error('Enter only the MCP bearer token, without a prefix or whitespace.')
  let session='',protocol='',info={},capabilities={},sequence=0,closed=false
  function headers(){
    const h={Accept:'application/json, text/event-stream','Content-Type':'application/json'}
    if(protocol)h['MCP-Protocol-Version']=protocol
    if(session)h['Mcp-Session-Id']=session
    if(token)h.Authorization='Bearer '+token
    return h
  }
  const options={redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'}
  async function post(body,signal){
    if(closed)invalid('Session closed. Reconnect to continue.')
    const stage=body.method
    try{
      const res=await request(endpoint,{...options,method:'POST',signal,headers:headers(),body:JSON.stringify(body)})
      if(!res.ok)invalid('HTTP '+res.status+' · '+(advice[res.status]||'Check the MCP service and its logs before retrying.'))
      if(stage==='initialize')session=res.headers.get('Mcp-Session-Id')||''
      if(!('id' in body)){res.body?.cancel().catch(()=>{});return}
      let packet=await readPacket(res,body.id)
      if(!packet||packet.jsonrpc!=='2.0'||packet.id!==body.id||!!packet.error===!!packet.result||typeof (packet.error||packet.result)!=='object')
        invalid('Invalid JSON-RPC response or mismatched request ID.')
      if(token||session){
        const redact=(key,v)=>{
          if(typeof v!=='string')return v
          for(const secret of [token,session])if(secret&&v.includes(secret))v=v.replaceAll(secret,'[redacted]')
          return v
        }
        packet=JSON.parse(JSON.stringify(packet,redact))
      }
      if(stage!=='tools/call'&&packet.error)throw new Error(errorText(packet.error))
      return packet
    }catch(e){
      if(signal.aborted)invalid(stage+' timed out after '+timeout/1000+' seconds. Check server availability and logs.')
      if(e instanceof TypeError)invalid(stage+' could not reach the server. Check DNS, TLS, redirects, browser network permissions and CORS for this site’s origin.')
      if(e instanceof TransportError)invalid(stage+' · '+e.message)
      throw e
    }
  }
  const rpc=async(method,params,signal)=> (await post({jsonrpc:'2.0',id:'ctl-'+(++sequence),method,params},signal)).result
  async function list(signal=AbortSignal.timeout(timeout)){
    const result=[],names=new Set(),seen=new Set()
    let cursor
    do{
      const page=await rpc('tools/list',cursor?{cursor}:{},signal)
      if(!Array.isArray(page.tools))invalid('tools/list did not return a tools array.')
      for(const t of page.tools){
        if(typeof t?.name!=='string'||!t.name.trim()||!t.inputSchema||typeof t.inputSchema!=='object'||names.has(t.name))
          invalid('The server returned a duplicate tool name or invalid tool definition.')
        names.add(t.name)
        result.push({name:t.name,description:typeof t.description==='string'?t.description:'',inputSchema:t.inputSchema,annotations:t.annotations||{},group:'Server tools',icon:'wrench'})
        if(result.length>2000)invalid('More than 2,000 tools returned. Narrow the server catalog.')
      }
      cursor=page.nextCursor
      if(cursor&&(typeof cursor!=='string'||seen.has(cursor)||seen.size>=100))invalid('Invalid or excessive tools/list pagination.')
      seen.add(cursor)
    }while(cursor)
    return result
  }
  return {
    demo:false,endpoint,get name(){return typeof info.name==='string'?info.name:'MCP server'},
    get protocol(){return protocol},get info(){return info},get capabilities(){return capabilities},get authenticated(){return !!token||request!==fetch},
    async connect(){
      const signal=AbortSignal.timeout(timeout),init=await rpc('initialize',initParams,signal)
      if(!versions.includes(init.protocolVersion))invalid('Unsupported MCP version. Expected '+versions.join(', ')+'.')
      protocol=init.protocolVersion
      info=init.serverInfo||{}
      capabilities=init.capabilities||{}
      if(!capabilities.tools)invalid('This MCP server did not advertise the tools capability.')
      await post({jsonrpc:'2.0',method:'notifications/initialized'},signal)
      return list(signal)
    },
    list,ping:()=>rpc('ping',{},AbortSignal.timeout(timeout)),
    async call(packet){
      const reply=await post(packet,AbortSignal.timeout(timeout))
      if(reply.result&&!Array.isArray(reply.result.content)&&!reply.result.structuredContent)invalid('tools/call returned no MCP content.')
      return reply
    },
    close(){
      if(session&&!closed)request(endpoint,{...options,method:'DELETE',headers:headers(),signal:AbortSignal.timeout(3500)}).catch(()=>{})
      closed=true
      token=session=''
    }
  }
}
export function prettyResult(packet){
  if(packet.error)return packet.error
  const result=packet.result
  if(result.structuredContent)return result.structuredContent
  const c=result.content
  if(c?.length===1&&c[0]?.type==='text'&&typeof c[0].text==='string'){
    try{return JSON.parse(c[0].text)}catch{return c[0].text}
  }
  return c??result
}

