// Stateless, read-only MCP transport. No Splitwise key is shared between users.
const versions=['2025-11-25','2025-06-18','2025-03-26']
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:true}
const integer={type:'integer',minimum:1}
const schema=properties=>({type:'object',properties,additionalProperties:false})
export const tools=[
  {name:'get_current_user',description:'Get your authenticated Splitwise profile.',inputSchema:schema({}),annotations},
  {name:'get_friends',description:'List your friends and balances. Preserve currencies.',inputSchema:schema({}),annotations},
  {name:'get_groups',description:'List your Splitwise groups and debts.',inputSchema:schema({}),annotations},
  {name:'get_expense',description:'Get an expense visible to your Splitwise account.',inputSchema:{...schema({expense_id:integer}),required:['expense_id']},annotations},
  {name:'get_expenses',description:'List paginated expenses. Use a group or friend filter, not both.',inputSchema:schema({limit:{...integer,maximum:50,default:20},offset:{type:'integer',minimum:0,default:0},group_id:{type:'integer',minimum:0},friend_id:integer,dated_after:{type:'string',format:'date-time'},dated_before:{type:'string',format:'date-time'}}),annotations}
]
class Failure extends Error {constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new Failure(status,message)}
const isObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
async function readJson(input,max=16384){
  if(!input.body)fail(400,'A JSON body is required.')
  const reader=input.body.getReader(),parts=[];let size=0
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max)fail(413,'Response or request is too large.');parts.push(value)}}
  finally{await reader.cancel().catch(()=>{})}
  const bytes=new Uint8Array(size);let offset=0
  for(const part of parts){bytes.set(part,offset);offset+=part.length}
  try{return JSON.parse(new TextDecoder().decode(bytes))}catch{fail(400,'Invalid JSON.')}
}
export function validateArguments(name,args={}){
  const tool=tools.find(t=>t.name===name)
  if(!tool||!isObject(args))fail(400,'Unknown tool or invalid arguments.')
  if(Object.keys(args).some(k=>!Object.hasOwn(tool.inputSchema.properties,k)))fail(400,'Unknown argument.')
  for(const k of tool.inputSchema.required||[])if(!Object.hasOwn(args,k))fail(400,'Missing required argument.')
  for(const [k,v] of Object.entries(args)){
    const spec=tool.inputSchema.properties[k]
    if(spec.type==='integer'&&(!Number.isSafeInteger(v)||v<spec.minimum||v>(spec.maximum??Number.MAX_SAFE_INTEGER)))fail(400,'Invalid '+k+'.')
    if(spec.type==='string'&&(typeof v!=='string'||v.length>64||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(v)||!Number.isFinite(Date.parse(v))))fail(400,'Invalid '+k+'.')
  }
  if(args.group_id!==undefined&&args.friend_id!==undefined)fail(400,'Use a group or friend filter, not both.')
  return args
}
export function createGateway(env,request=fetch){
  const base=env.SUPABASE_URL,service=env.SUPABASE_SERVICE_ROLE_KEY
  const consoleOrigin=env.CONSOLE_ORIGIN||'https://splitwise-mcp-console.goldenbarge16.chatgpt.site'
  async function rpc(actor,action,data={}){
    const response=await request(base+'/rest/v1/rpc/gateway_action',{
      method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
      headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
      body:JSON.stringify({action,p_user_id:actor.id||null,p_session_id:actor.session||null,p_token_hash:actor.hash||null,p_data:data}),signal:AbortSignal.timeout(10000)
    })
    if(!response.ok)fail(503,'Account operation failed. Please try again or check service health.')
    const result=await readJson(response,128*1024)
    if(result.authorized!==true)fail(401,'Your session or MCP token is no longer valid. Sign in again or generate a new token.')
    return result
  }
  async function authenticate(req,account){
    const header=req.headers.get('Authorization')||''
    if(!header.startsWith('Bearer ')||header.length>8192)fail(401,'Sign in or provide a valid MCP token.')
    const access=header.slice(7)
    if(/^smcp_[A-Za-z0-9_-]{43}$/.test(access)){
      if(account)fail(403,'Use a Google console session to manage your account.')
      return {hash:await hash(access)}
    }
    if(access.split('.').length!==3)fail(401,'Invalid access token.')
    const res=await request(base+'/auth/v1/user',{
      headers:{apikey:service,Authorization:header},credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)
    })
    if(!res.ok)fail(401,'Your Google session has expired. Sign in again.')
    const user=await readJson(res,64*1024)
    let claims
    try{claims=JSON.parse(atob(access.split('.')[1].replaceAll('-','+').replaceAll('_','/')))}catch{fail(401,'Invalid session.')}
    // Claims are used only after the Auth server verified this exact JWT.
    if(typeof user.id!=='string'||claims.sub!==user.id||typeof claims.session_id!=='string')fail(401,'Invalid session.')
    return {id:user.id,session:claims.session_id}
  }
  async function splitwise(key,name,args={}){
    const path=name==='get_expense'?'get_expense/'+args.expense_id:name
    const url=new URL('https://secure.splitwise.com/api/v3.0/'+path)
    if(name==='get_expenses')for(const [k,v] of Object.entries({limit:20,offset:0,...args}))url.searchParams.set(k,String(v))
    const res=await request(url,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
    if(!res.ok)fail(res.status===401||res.status===403?422:502,'Splitwise rejected the request. Check the connected API key, filters or upstream availability.')
    const data=await readJson(res,2*1024*1024)
    if(!isObject(data)||data.error||(data.errors&&Object.keys(data.errors).length))fail(502,'Splitwise returned an API error.')
    return data
  }
  return async req=>{
    const started=performance.now(),requestId=crypto.randomUUID(),origin=req.headers.get('Origin')
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Request-Id':requestId}
    const reply=(body,status=200)=>new Response(status===204?null:JSON.stringify(body),{status,headers})
    if(origin&&origin!==consoleOrigin)return reply({error:'Origin denied.'},403)
    if(origin)Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Expose-Headers':'WWW-Authenticate, X-Request-Id, Retry-After'})
    if(req.method==='OPTIONS')return reply(null,204)
    let code=200,event='request',actor
    try{
      if(!base||!service)fail(503,'Service configuration is incomplete.')
      const path=new URL(req.url).pathname.replace(/^.*\/splitwise-gateway/,'')
      const account=path.startsWith('/account/')
      if(path!=='/mcp'&&!['/account/status','/account/key','/account/disconnect','/account/tokens/create','/account/tokens/revoke'].includes(path))fail(404,'Not found.')
      if(req.method!=='POST')fail(405,'Use POST with JSON.')
      actor=await authenticate(req,account)
      if((await rpc(actor,'limit')).limited){headers['Retry-After']='60';fail(429,'Rate limit reached. Wait one minute.')}
      if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))fail(415,'Use application/json.')
      const body=await readJson(req)
      if(!isObject(body))fail(400,'Use a JSON object.')
      if(account){
        if(path==='/account/status')return reply(await rpc(actor,'status'))
        if(path==='/account/key'){
          event='splitwise.connect'
          let key=body.api_key
          body.api_key=''
          if(typeof key!=='string'||key.length<16||key.length>4096||!/^[\x21-\x7e]+$/.test(key))fail(400,'Enter a valid Splitwise API key.')
          try{
            const profile=await splitwise(key,'get_current_user')
            if(!isObject(profile.user)||!Number.isSafeInteger(profile.user.id))fail(422,'Splitwise did not return a valid account.')
            await rpc(actor,'save_key',{api_key:key})
            return reply({connected:true})
          }catch(e){await rpc(actor,'audit',{event:'splitwise.validation',outcome:'error'});throw e}
          finally{key=''}
        }
        if(path==='/account/disconnect'){event='splitwise.disconnect';await rpc(actor,'disconnect');return reply({connected:false})}
        if(path==='/account/tokens/create'){
          event='token.create'
          if(typeof body.name!=='string'||!body.name.trim()||body.name.length>64||!Number.isInteger(body.days)||body.days<1||body.days>90)fail(400,'Use a name up to 64 characters and an expiry of 1 to 90 days.')
          const token='smcp_'+encode(crypto.getRandomValues(new Uint8Array(32)))
          const data=await rpc(actor,'create_token',{name:body.name,days:body.days,hash:await hash(token),prefix:token.slice(0,13)})
          return reply({token,id:data.id,expires_at:data.expires_at,scope:'splitwise:read'})
        }
        event='token.revoke'
        if(typeof body.id!=='string'||!/^[a-f0-9-]{36}$/i.test(body.id))fail(400,'Invalid token ID.')
        await rpc(actor,'revoke_token',{id:body.id});return reply({revoked:true})
      }
      if(body.jsonrpc!=='2.0'||typeof body.method!=='string'||(Object.hasOwn(body,'id')&&typeof body.id!=='string'&&!(typeof body.id==='number'&&Number.isSafeInteger(body.id))))fail(400,'Invalid JSON-RPC request.')
      const id=body.id,packet=result=>reply({jsonrpc:'2.0',id,result})
      if(!Object.hasOwn(body,'id')){
        if(!['notifications/initialized','notifications/cancelled'].includes(body.method))fail(400,'Unsupported notification.')
        return reply(null,204)
      }
      const protocol=req.headers.get('MCP-Protocol-Version')
      if(protocol&&!versions.includes(protocol))fail(400,'Unsupported MCP protocol version.')
      event=['initialize','ping','tools/list','tools/call'].includes(body.method)?body.method:'unsupported_method'
      if(body.method==='initialize'){
        if(!isObject(body.params)||typeof body.params.protocolVersion!=='string')fail(400,'Missing protocol version.')
        await rpc(actor,'audit',{event:'mcp.initialize',outcome:'success'})
        return packet({protocolVersion:versions.includes(body.params.protocolVersion)?body.params.protocolVersion:versions[0],capabilities:{tools:{}},serverInfo:{name:'splitwise-mcp-multiuser',version:'0.2.0'},instructions:'Read-only tools use only the Splitwise account connected by this token owner. Preserve currencies and exclude deleted expenses from totals.'})
      }
      if(body.method==='ping')return packet({})
      if(body.method==='tools/list'){
        await rpc(actor,'audit',{event:'mcp.tools_list',outcome:'success'})
        return packet({tools})
      }
      if(body.method!=='tools/call')return reply({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found.'}})
      const name=body.params?.name
      let args
      try{args=validateArguments(name,body.params?.arguments??{})}
      catch(e){return reply({jsonrpc:'2.0',id,error:{code:-32602,message:e.message}})}
      event=name
      const secret=await rpc(actor,'secret')
      if(!secret.api_key)fail(409,'Connect your own Splitwise account in the console first.')
      let output,outcome='success'
      try{output={content:[{type:'text',text:JSON.stringify(await splitwise(secret.api_key,name,args))}]}}
      catch(e){outcome='error';output={isError:true,content:[{type:'text',text:e instanceof Failure?e.message:'Splitwise is unavailable. Please try again later.'}]}}
      finally{secret.api_key=''}
      await rpc(actor,'audit',{event:'mcp.'+name,outcome})
      code=200
      return packet(output)
    }catch(e){
      code=e instanceof Failure?e.status:503
      if(code===401)headers['WWW-Authenticate']='Bearer realm="splitwise-mcp"'
      return reply({error:e instanceof Failure?e.message:'Service unavailable. Please try again later.',request_id:requestId},code)
    }finally{
      // Fixed metadata only. Never log request bodies, headers, keys, tokens or expense data.
      console.info(JSON.stringify({request_id:requestId,event,status:code,duration_ms:Math.round(performance.now()-started)}))
    }
  }
}
