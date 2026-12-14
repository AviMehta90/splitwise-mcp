import {test} from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore This module also runs unchanged in the Deno Edge runtime.
import {createGateway,validateArguments} from '../supabase/functions/splitwise-gateway/gateway.mjs';

const env={SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'backend-only'};
const origin='https://splitwise-mcp-console.goldenbarge16.chatgpt.site';
const jwt=(id:string)=>'header.'+Buffer.from(JSON.stringify({sub:id,session_id:'session-'+id})).toString('base64url')+'.verified';
const token='smcp_'+'a'.repeat(43);
function fixture(){
  const calls:{url:string;body:any;authorization:string|null}[]=[];
  let revoked=false,limited=false,upstreamStatus=200;
  const request=async(input:any,init:any)=>{
    const url=String(input),body=init?.body?JSON.parse(init.body):null;
    const authorization=new Headers(init?.headers).get('Authorization');
    calls.push({url,body,authorization});
    if(url.endsWith('/auth/v1/user')){
      const access=authorization!.slice(7),claims=JSON.parse(Buffer.from(access.split('.')[1],'base64url').toString());
      return Response.json({id:claims.sub});
    }
    if(url.endsWith('/rpc/gateway_action')){
      assert.equal(authorization,'Bearer backend-only');
      if(body.p_token_hash&&revoked)return Response.json({authorized:false});
      if(body.action==='limit')return Response.json({authorized:true,limited});
      if(body.action==='secret')return Response.json({authorized:true,api_key:body.p_token_hash?'key-agent':'key-'+body.p_user_id});
      if(body.action==='status')return Response.json({authorized:true,connected:false,tokens:[]});
      if(body.action==='create_token')return Response.json({authorized:true,id:'token-id',expires_at:'2030-01-01T00:00:00Z'});
      return Response.json({authorized:true});
    }
    if(url.startsWith('https://secure.splitwise.com/api/v3.0/'))return Response.json(upstreamStatus===200?{user:{id:42}}:{errors:['private upstream error']},{status:upstreamStatus});
    throw Error('Unexpected network request');
  };
  const gateway=createGateway(env,request);
  const invoke=(path='/mcp',body:any={jsonrpc:'2.0',id:1,method:'tools/list'},access=jwt('alice'),extra={})=>gateway(new Request('https://project.supabase.co/functions/v1/splitwise-gateway'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+access,...extra},body:JSON.stringify(body)}));
  return {invoke,calls,set revoked(v:boolean){revoked=v},set limited(v:boolean){limited=v},set upstreamStatus(v:number){upstreamStatus=v}};
}
test('each verified account resolves only its own Splitwise key and returns five read-only tools',async()=>{
  const f=fixture();
  const catalog=await (await f.invoke()).json();
  assert.equal(catalog.result.tools.length,5);
  assert.ok(catalog.result.tools.every((t:any)=>t.annotations.readOnlyHint));
  for(const id of ['alice','bob']){
    const res=await f.invoke('/mcp',{jsonrpc:'2.0',id,method:'tools/call',params:{name:'get_current_user',arguments:{}}},jwt(id));
    assert.equal(res.status,200);assert.equal((await res.json()).result.isError,undefined);
  }
  const upstream=f.calls.filter(c=>c.url.includes('secure.splitwise.com'));
  assert.deepEqual(upstream.map(c=>c.authorization),['Bearer key-alice','Bearer key-bob']);
  assert.equal(f.calls.filter(c=>c.body?.action==='audit'&&c.body?.p_data.event==='mcp.get_current_user').length,2);
});
test('anonymous and disallowed origins fail before account or upstream access',async()=>{
  const f=fixture();
  assert.equal((await f.invoke('/mcp',{},'',{Origin:'https://evil.example'})).status,403);
  assert.equal((await f.invoke('/mcp',{},'')).status,401);
  assert.equal(f.calls.length,0);
  const response=await f.invoke('/account/status',{},jwt('alice'),{Origin:origin});
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
});
test('manual tokens are hashed, cannot manage accounts, and revocation takes effect on the next call',async()=>{
  const f=fixture();
  assert.equal((await f.invoke('/account/status',{},token)).status,403);
  assert.equal((await f.invoke('/mcp',undefined,token)).status,200);
  const authorization=f.calls.find(c=>c.body?.p_token_hash)?.body;
  assert.match(authorization.p_token_hash,/^[a-f0-9]{64}$/);
  assert.equal(authorization.p_user_id,null);
  assert.ok(!JSON.stringify(f.calls).includes(token));
  f.revoked=true;
  assert.equal((await f.invoke('/mcp',undefined,token)).status,401);
});
test('generated tokens are shown once and only their hash is sent to storage',async()=>{
  const f=fixture();
  const response=await f.invoke('/account/tokens/create',{name:'My agent',days:7});
  const data=await response.json();
  assert.match(data.token,/^smcp_[A-Za-z0-9_-]{43}$/);
  assert.equal(data.scope,'splitwise:read');
  const stored=f.calls.find(c=>c.body?.action==='create_token')!.body.p_data;
  assert.match(stored.hash,/^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(stored).includes(data.token));
});
test('unknown tools, credential arguments, invalid IDs and filters never reach Splitwise',async()=>{
  const f=fixture();
  for(const [name,args] of [['delete_expense',{}],['get_expense',{expense_id:0}],['get_expenses',{limit:51}],['get_current_user',{api_key:'do-not-send'}],['get_expenses',{group_id:1,friend_id:2}]]){
    const response=await f.invoke('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});
    assert.equal((await response.json()).error.code,-32602);
  }
  assert.equal(f.calls.filter(c=>c.url.includes('secure.splitwise.com')).length,0);
  assert.throws(()=>validateArguments('get_expenses',{dated_after:'bad date'}));
});
test('rate limits, oversize requests and upstream errors produce clear safe failures',async()=>{
  const f=fixture();f.limited=true;
  let res=await f.invoke();assert.equal(res.status,429);assert.equal(res.headers.get('Retry-After'),'60');
  f.limited=false;
  res=await f.invoke('/account/key',{api_key:'a'.repeat(17000)});assert.equal(res.status,413);
  f.upstreamStatus=401;
  res=await f.invoke('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get_current_user'}});
  const data=await res.json();assert.equal(data.result.isError,true);
  assert.ok(!JSON.stringify(data).includes('key-alice'));
  assert.ok(!JSON.stringify(data).includes('private upstream error'));
});
test('API keys are validated before storage and never returned by connect',async()=>{
  const f=fixture();
  let res=await f.invoke('/account/key',{api_key:'user-owned-api-key'});
  assert.deepEqual(await res.json(),{connected:true});
  assert.equal(f.calls.find(c=>c.body?.action==='save_key')!.body.p_data.api_key,'user-owned-api-key');
  const bad=fixture();bad.upstreamStatus=401;
  res=await bad.invoke('/account/key',{api_key:'invalid-user-key'});
  assert.equal(res.status,422);
  assert.equal(bad.calls.filter(c=>c.body?.action==='save_key').length,0);
});
