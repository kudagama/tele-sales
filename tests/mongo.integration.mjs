// Run only against a fresh, isolated local test database. This test creates fictional users and referrals.
// Start the app with MONGODB_URI pointing at a test replica set and RMS_BOOTSTRAP_TOKEN configured.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
const base=process.env.RMS_TEST_BASE_URL||'http://127.0.0.1:3000';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Integration test must target a local test server.');
const token=process.env.RMS_TEST_BOOTSTRAP_TOKEN;
if(!token||token.length<32)throw new Error('Set RMS_TEST_BOOTSTRAP_TOKEN to the isolated test setup token.');
const password='Test-'+randomBytes(18).toString('hex');
async function call(path,payload,cookie='',origin=base){
 const res=await fetch(base+path,{method:payload?'POST':'GET',headers:{...(payload?{'Content-Type':'application/json',Origin:origin}:{}),...(cookie?{Cookie:cookie}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
 const json=await res.json();
 return {status:res.status,json,cookie:res.headers.get('set-cookie')?.split(';')[0]??''};
}
let out=await call('/api/workspace');
assert.equal(out.status,200);assert.equal(out.json.needsSetup,true,'Test database must be empty.');
assert.equal(out.json.user,null);
out=await call('/api/workspace',{action:'create',name:'Unauthorized'},'');
assert.equal(out.status,401);
assert.equal((await call('/api/auth',{action:'setup',token:'wrong',id:'manager-test',name:'Test Manager',password})).status,403);
const admin=await call('/api/auth',{action:'setup',token,id:'manager-test',name:'Test Manager',password});
assert.equal(admin.status,200,JSON.stringify(admin.json));assert.ok(admin.cookie.startsWith('rms_session='));
assert.equal((await call('/api/auth',{action:'setup',token,id:'second-manager',name:'Second Manager',password})).status,409);
for(const id of ['officer-a','officer-b','officer-c']){
 const created=await call('/api/workspace',{action:'createUser',id,name:id,role:'Contact Center Officer',password},admin.cookie);
 assert.equal(created.status,200,JSON.stringify(created.json));
}
const [a,b,c]=await Promise.all(['officer-a','officer-b','officer-c'].map(id=>call('/api/auth',{action:'login',id,password})));
for(const r of [a,b,c])assert.equal(r.status,200,JSON.stringify(r.json));
assert.equal((await call('/api/auth',{action:'login',id:'officer-a',password:'invalid'})).status,401);
assert.equal((await call('/api/workspace',{action:'createUser',id:'bad-role',name:'Bad',role:'Manager',password},a.cookie)).status,403);
assert.equal((await call('/api/workspace',{action:'create',name:'Bad'},a.cookie,'https://untrusted.example')).status,403);
const input={action:'create',name:'Fictional Test Customer',phone:'0000001111',product:'TeleHealth',interest:'Interested',callback:'Anytime',notes:'Fictional only',consent:true};
const created=await call('/api/workspace',input,a.cookie);assert.equal(created.status,200,JSON.stringify(created.json));
const lead=created.json.state.referrals.find(r=>r.name===input.name);assert.equal(lead.createdBy,'officer-a');
assert.equal((await call('/api/workspace',input,b.cookie)).status,409);
const available=await call('/api/workspace',undefined,b.cookie);assert.equal(available.json.state.referrals.find(r=>r.id===lead.id).phone,'Hidden until claimed');
const claim={action:'claim',id:lead.id,expectedUpdatedAt:lead.updatedAt};
const [claimB,claimC]=await Promise.all([call('/api/workspace',claim,b.cookie),call('/api/workspace',claim,c.cookie)]);
assert.deepEqual([claimB.status,claimC.status].sort(),[200,409],JSON.stringify([claimB.json,claimC.json]));
const winner=claimB.status===200?{id:'officer-b',cookie:b.cookie,response:claimB}:{id:'officer-c',cookie:c.cookie,response:claimC};
const owned=winner.response.json.state.referrals.find(r=>r.id===lead.id);assert.equal(owned.phone,input.phone);
const contacted=await call('/api/workspace',{action:'update',id:lead.id,expectedUpdatedAt:owned.updatedAt,status:'Contacted',assignedTo:winner.id,note:'Reached customer'},winner.cookie);
assert.equal(contacted.status,200,JSON.stringify(contacted.json));
const record=contacted.json.state.referrals.find(r=>r.id===lead.id);
const converted=await call('/api/workspace',{action:'update',id:lead.id,expectedUpdatedAt:record.updatedAt,status:'Converted',assignedTo:winner.id,note:'Confirmed sale',saleReference:'TEST-ORDER-001'},winner.cookie);
assert.equal(converted.status,200,JSON.stringify(converted.json));
const sale=converted.json.state.referrals.find(r=>r.id===lead.id);
assert.equal(sale.convertedBy,winner.id);assert.equal(sale.createdBy,'officer-a');
const referrer=await call('/api/workspace',undefined,a.cookie);
assert.equal(referrer.json.state.referrals.find(r=>r.id===lead.id).convertedBy,winner.id);
const manager=await call('/api/workspace',undefined,admin.cookie);
assert.equal(manager.json.state.referrals.find(r=>r.id===lead.id).convertedBy,winner.id);
assert.ok(manager.json.directory.every(u=>!('passwordHash' in u)));
assert.equal((await call('/api/auth',{action:'logout'},a.cookie)).status,200);
assert.equal((await call('/api/workspace',undefined,a.cookie)).json.user,null);
console.log('PASS: MongoDB-backed setup, authentication, role authorization, privacy, consent, duplicate detection, concurrent claim, sale attribution, referrer visibility, logout.');
