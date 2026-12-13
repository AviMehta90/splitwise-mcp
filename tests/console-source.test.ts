import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
test("console modules parse and do not persist credentials",()=>{
 for(const path of ["account.js","oauth-return.js","app.js"]){
  execFileSync(process.execPath,["--check","console/"+path]);
  assert.doesNotMatch(readFileSync("console/"+path,"utf8"),/localStorage|sessionStorage|indexedDB|document\\.cookie/);
 }
});
