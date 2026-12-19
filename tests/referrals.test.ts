import {test} from 'node:test';
import assert from 'node:assert/strict';
import {USERS,seedState,createReferral,updateReferral,visibleReferrals,metrics,toCSV} from '../lib/referrals.ts';
const cc=USERS[0], ts=USERS[2], tl=USERS[4], mg=USERS[5];
const input={name:'Fictional Customer',phone:'0000009999',product:'TeleHealth' as const,interest:'Interested',callback:'Anytime',notes:'Test',consent:true};
test('valid referral is created with recorded consent and creator; duplicates blocked',()=>{
 const s=createReferral(seedState(),cc,input);
 const r=s.referrals[0];assert.equal(r.status,'New Referral');assert.equal(r.createdBy,cc.id);assert.ok(r.consentAt);assert.equal(r.assignedTo,null);
 assert.throws(()=>createReferral(s,cc,input),/already exists/);
 assert.throws(()=>createReferral(s,cc,{...input,product:'Both'}),/already exists/);
 assert.throws(()=>createReferral(s,cc,{...input,phone:'0000008888',consent:false}),/consent/);
 assert.throws(()=>createReferral(s,ts,{...input,phone:'0000008888'}),/Only referral creators/);
});
test('lead assignment and sales outcomes are access and transition checked',()=>{
 let s=createReferral(seedState(),cc,input);const id=s.referrals[0].id;
 assert.throws(()=>updateReferral(s,ts,id,{status:'Assigned',assignedTo:ts.id,note:'Test'}),/permission/);
 s=updateReferral(s,tl,id,{status:'Assigned',assignedTo:ts.id,note:'Assigned'});
 assert.ok(visibleReferrals(s,ts).some(r=>r.id===id));
 assert.throws(()=>updateReferral(s,mg,id,{status:'Contacted',assignedTo:ts.id,note:'Test'}),/permission/);
 assert.throws(()=>updateReferral(s,ts,id,{status:'Converted',assignedTo:ts.id,note:'Test',saleReference:'DEMO'}),/Invalid status transition/);
 s=updateReferral(s,ts,id,{status:'Contacted',assignedTo:ts.id,note:'Customer reached'});
 assert.throws(()=>updateReferral(s,ts,id,{status:'Follow-up',assignedTo:ts.id,note:'Callback',followupAt:'2000-01-01'}),/future/);
 s=updateReferral(s,ts,id,{status:'Follow-up',assignedTo:ts.id,note:'Callback scheduled',followupAt:new Date(Date.now()+86400000).toISOString()});
 assert.throws(()=>updateReferral(s,ts,id,{status:'Converted',assignedTo:ts.id,note:'Sale confirmed'}),/sale reference/);
 s=updateReferral(s,ts,id,{status:'Converted',assignedTo:ts.id,note:'Sale confirmed',saleReference:'DEMO-123'});
 assert.equal(s.referrals[0].saleReference,'DEMO-123');assert.equal(s.referrals[0].followupAt,null);assert.equal(s.referrals[0].history.length,5);
 assert.throws(()=>updateReferral(s,ts,id,{status:'Contacted',assignedTo:ts.id,note:'Test'}),/permission/);
});
test('opt-out closes other active records and blocks future referrals',()=>{
 let s=createReferral(seedState(),cc,input);
 const first=s.referrals[0].id;
 s=createReferral(s,cc,{...input,product:'TeleLife'});
 s=updateReferral(s,tl,first,{status:'Assigned',assignedTo:ts.id,note:'Assigned'});
 s=updateReferral(s,ts,first,{status:'Not Interested',assignedTo:ts.id,note:'Requested no calls',optOut:true});
 assert.ok(s.optOut.includes(input.phone));assert.equal(s.referrals.filter(r=>r.phone===input.phone&&r.status==='Not Interested').length,2);
 assert.throws(()=>createReferral(s,cc,input),/opted out/);
});
test('visibility, metrics and CSV injection protection',()=>{
 const s=seedState();
 assert.ok(visibleReferrals(s,cc).every(r=>r.createdBy===cc.id));
 assert.ok(visibleReferrals(s,ts).every(r=>r.assignedTo===ts.id));
 assert.equal(visibleReferrals(s,mg).length,s.referrals.length);
 const m=metrics(s.referrals);assert.equal(m.total,10);assert.equal(m.converted,3);assert.equal(m.rate,30);
 const csv=toCSV([{...s.referrals[0],name:'=1+1'}]);assert.ok(csv.includes('"\'=1+1"'));
});
