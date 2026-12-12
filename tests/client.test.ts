import {test} from "node:test";
import assert from "node:assert/strict";
import {SplitwiseClient} from "../src/splitwise-client";
import {authorize} from "../src/auth";
test("uses GET and bearer authentication, pagination and filters",async()=>{
  const mock:typeof fetch=async(input,init)=>{
    const url=new URL(String(input)); assert.equal(url.pathname,"/api/v3.0/get_expenses");
    assert.equal(url.searchParams.get("limit"),"20"); assert.equal(url.searchParams.get("group_id"),"5");
    assert.equal(new Headers(init?.headers).get("Authorization"),"Bearer fake-key");
    assert.equal(init?.method??"GET","GET"); assert.equal(init?.redirect,"error");
    return Response.json({expenses:[]});
  };
  assert.deepEqual(await new SplitwiseClient("fake-key",mock).expenses({group_id:5}),{expenses:[]});
});
test("rejects invalid pagination before network",()=>{
  const client=new SplitwiseClient("fake-key"); assert.throws(()=>client.expenses({limit:51}));
});
test("rejects unauthorized API responses",async()=>{
  const mock:typeof fetch=async()=>new Response("",{status:401});
  await assert.rejects(new SplitwiseClient("fake-key",mock).currentUser(),/401/);
});
test("access token must match",async()=>{
  assert.equal(await authorize("Bearer test","test"),true);
  assert.equal(await authorize("Bearer wrong","test"),false);
  assert.equal(await authorize(null,"test"),false);
});
