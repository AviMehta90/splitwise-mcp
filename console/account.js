const base='https://kuiysvmlddnghlwgcoyr.supabase.co'
const publicKey='sb_publishable_mg-oN1tpD_ZKAPQhRTR4qw_1xlrTPG0'
const $=id=>document.getElementById(id)
if(window.parent!==window)document.documentElement.classList.add('embedded')
function notifyAccount(email=null){if(window.parent!==window)window.parent.postMessage({type:'splitwise-account',email},location.origin)}
let popup=null, verifier='', session=null, interval=null, expiry=null, pending=false
const message=text=>{$('status').textContent=text}
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
function reset() {
  clearInterval(interval)
  clearTimeout(expiry)
  popup?.close()
  popup=null
  verifier=''
  pending=false
  $('signin').disabled=false
}
async function api(path,init={}) {
  const res=await fetch(base+'/auth/v1/'+path,{
    ...init,credentials:'omit',cache:'no-store',redirect:'error',
    headers:{apikey:publicKey,'Content-Type':'application/json',...init.headers},
    signal:AbortSignal.timeout(15000)
  })
  const data=await res.json()
  if(!res.ok)throw Error(data.error_description||data.msg||data.message||'Sign-in request failed')
  return data
}
$('signin').onclick=async()=>{
  if(pending)return
  pending=true
  $('signin').disabled=true
  popup=window.open('about:blank','splitwise-google-login','width=520,height=700')
  if(!popup){reset();message('Allow popups for this site and try again.');return}
  try{
    verifier=encode(crypto.getRandomValues(new Uint8Array(48)))
    const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))
    const url=new URL(base+'/auth/v1/authorize')
    url.searchParams.set('provider','google')
    url.searchParams.set('redirect_to',location.origin+'/')
    url.searchParams.set('code_challenge',challenge)
    url.searchParams.set('code_challenge_method','s256')
    popup.location.href=url.href
    message('Complete Google sign-in in the popup.')
    interval=setInterval(()=>{
      if(popup?.closed&&pending){reset();message('Sign-in window closed. If it did not finish, try again.')}
    },1200)
    expiry=setTimeout(()=>{reset();message('Sign-in timed out. Please try again.')},300000)
  }catch(e){reset();message(e.message)}
}
window.addEventListener('message',async e=>{
  if(e.origin!==location.origin||e.source!==popup||!pending||e.data?.type!=='splitwise-google-return')return
  clearInterval(interval)
  clearTimeout(expiry)
  pending=false
  const secret=verifier
  verifier=''
  popup?.close()
  popup=null
  if(e.data.error){reset();message('Google sign-in was not completed. Try again.');return}
  if(typeof e.data.code!=='string'||!e.data.code){reset();message('No authorization code returned. Try again.');return}
  try {
    const data=await api('token?grant_type=pkce',{method:'POST',body:JSON.stringify({auth_code:e.data.code,code_verifier:secret})})
    session={access_token:data.access_token}
    const user=await api('user',{headers:{Authorization:'Bearer '+session.access_token}})
    $('email').textContent=user.email||'No email returned'
    notifyAccount(user.email)
    $('verified').textContent=user.email_confirmed_at?'Email verified':'Email verification pending'
    $('details').hidden=false
    $('signin').hidden=true
    $('signout').hidden=false
    message('Signed in successfully.'); loadAdmin(0)
    expiry=setTimeout(()=>{session=null;clearAdmin();$('signout').hidden=true;$('signin').hidden=false;$('signin').disabled=false;$('details').hidden=true;message('Session expired. Please sign in again.')},Math.max(0,Math.min(data.expires_in||3600,3600)*1000))
  }catch(e){session=null;clearAdmin();reset();message(e.message)}
})
$('signout').onclick=async()=>{
  const access=session?.access_token
  session=null
  clearAdmin()
  reset()
  $('details').hidden=true
  $('email').textContent=''
  $('verified').textContent=''
  $('signout').hidden=true
  $('signin').hidden=false
  message('Signed out of this page.')
  if(access)try{await api('logout',{method:'POST',headers:{Authorization:'Bearer '+access}})}catch{message('Local session cleared. Server sign-out could not be confirmed.')}
}
window.addEventListener('pagehide',()=>{session=null;clearAdmin();reset()})

let adminPage=0, adminBusy=false
function clearAdmin(){
  if(!session)notifyAccount()
  $('admin').hidden=true
  for(const id of ['adminAccounts','adminActivity','adminAudit','adminSummary','adminStatus'])$(id).replaceChildren()
}
function table(target,headers,rows){
  const container=$(target)
  container.replaceChildren()
  if(!rows.length){const p=document.createElement('p');p.textContent='No records yet.';container.append(p);return}
  const table=document.createElement('table'),head=document.createElement('thead'),tr=document.createElement('tr')
  for(const label of headers){const th=document.createElement('th');th.scope='col';th.textContent=label;tr.append(th)}
  head.append(tr);table.append(head)
  const body=document.createElement('tbody')
  for(const row of rows){const tr=document.createElement('tr');for(const value of row){const td=document.createElement('td');td.textContent=String(value??'');tr.append(td)}body.append(tr)}
  table.append(body);container.append(table)
}
const time=value=>value?new Date(value).toLocaleString(): 'Never'
async function loadAdmin(page=adminPage){
  if(!session||adminBusy)return
  adminBusy=true
  const access=session.access_token
  $('refreshAdmin').disabled=true
  $('prevPage').disabled=true
  $('nextPage').disabled=true
  $('adminStatus').textContent='Checking access...'
  try {
    const response=await fetch(base+'/rest/v1/rpc/admin_overview',{
      method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
      headers:{apikey:publicKey,Authorization:'Bearer '+access,'Content-Type':'application/json'},
      body:JSON.stringify({page_number:page}),signal:AbortSignal.timeout(15000)
    })
    if(session?.access_token!==access)return
    if(!response.ok)throw Error('The admin view could not be loaded. HTTP '+response.status)
    const data=await response.json()
    if(session?.access_token!==access)return
    if(data.authorized!==true){clearAdmin();return}
    adminPage=data.page
    $('admin').hidden=false
    $('adminSummary').textContent=data.account_count+' enrolled account'+(data.account_count===1?'':'s')+' · Page '+(adminPage+1)
    const names=new Map(data.accounts.map(u=>[u.id,u.email]))
    table('adminAccounts',['Email','Role','Splitwise','Joined','Last sign-in'],data.accounts.map(u=>[u.email,u.is_admin?'Super admin':'User',u.splitwise_status,time(u.created_at),time(u.last_sign_in_at)]))
    table('adminActivity',['Time','User ID','Event','Outcome'],data.activity.map(e=>[time(e.occurred_at),names.get(e.user_id)||e.user_id,e.event_type,e.outcome]))
    table('adminAudit',['Time','Actor','Result'],data.admin_access.map(e=>[time(e.occurred_at),names.get(e.actor_id)||e.actor_id,e.outcome]))
    $('adminStatus').textContent='Updated '+new Date().toLocaleTimeString()
    $('prevPage').disabled=adminPage===0
    $('nextPage').disabled=(adminPage+1)*data.page_size>=data.account_count
  }catch(e){clearAdmin();message(e.message+' Please sign in again if your session expired.')}
  finally{adminBusy=false;$('refreshAdmin').disabled=false}
}
$('refreshAdmin').onclick=()=>loadAdmin()
$('prevPage').onclick=()=>loadAdmin(adminPage-1)
$('nextPage').onclick=()=>loadAdmin(adminPage+1)

window.addEventListener('message',e=>{if(e.source===window.parent&&e.origin===location.origin&&e.data?.type==='splitwise-signout')$('signout').click()})
