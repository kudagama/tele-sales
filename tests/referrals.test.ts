import {test} from 'node:test';
import assert from 'node:assert/strict';
import {USERS,seedState,createReferral,claimReferral,updateReferral,visibleReferrals,creditedSales,metrics,toCSV,restoreDemoState} from '../lib/referrals.ts';
const cc=USERS[0], seller=USERS[1], other=USERS[2], tl=USERS[4], mg=USERS[5];
const input={name:'Fictional Customer',phone:'0000009999',product:'TeleHealth' as const,interest:'Interested',callback:'Anytime',notes:'Test',consent:true};
test('every officer can refer a customer with consent; duplicates blocked',()=>{
 const s=createReferral(seedState(),cc,input);
 const r=s.referrals[0];assert.equal(r.status,'New Referral');assert.equal(r.createdBy,cc.id);assert.ok(r.consentAt);assert.equal(r.assignedTo,null);
 assert.throws(()=>createReferral(s,seller,input),/already exists/);
 assert.throws(()=>createReferral(s,cc,{...input,product:'Both'}),/already exists/);
 assert.throws(()=>createReferral(s,cc,{...input,phone:'0000008888',consent:false}),/consent/);
 assert.throws(()=>createReferral(s,mg,{...input,phone:'0000008888'}),/Only referral creators/);
 assert.equal(createReferral(s,seller,{...input,phone:'0000008888'}).referrals[0].createdBy,seller.id);
});
test('shared claim is exclusive; successful sale credited only to winning officer, not referrer',()=>{
 let s=createReferral(seedState(),cc,input);const id=s.referrals[0].id;
 assert.ok(visibleReferrals(s,seller).some(r=>r.id===id));
 assert.throws(()=>updateReferral(s,seller,id,{status:'Assigned',assignedTo:seller.id,note:'Test'}),/permission/);
 assert.throws(()=>claimReferral(s,mg,id),/no longer available/);
 s=claimReferral(s,seller,id);
 assert.equal(s.referrals[0].assignedTo,seller.id);assert.equal(s.referrals[0].createdBy,cc.id);
 assert.throws(()=>claimReferral(s,other,id),/no longer available/);
 assert.throws(()=>updateReferral(s,cc,id,{status:'Contacted',assignedTo:cc.id,note:'Test'}),/permission/);
 assert.throws(()=>updateReferral(s,seller,id,{status:'Converted',assignedTo:seller.id,note:'Test',saleReference:'DEMO'}),/Invalid status transition/);
 s=updateReferral(s,seller,id,{status:'Contacted',assignedTo:seller.id,note:'Customer reached'});
 assert.throws(()=>updateReferral(s,tl,id,{status:'Converted',assignedTo:seller.id,note:'Test',saleReference:'DEMO'}),/Invalid status transition/);
 assert.throws(()=>updateReferral(s,seller,id,{status:'Follow-up',assignedTo:seller.id,note:'Callback',followupAt:'2000-01-01'}),/future/);
 s=updateReferral(s,seller,id,{status:'Follow-up',assignedTo:seller.id,note:'Callback scheduled',followupAt:new Date(Date.now()+86400000).toISOString()});
 assert.throws(()=>updateReferral(s,seller,id,{status:'Converted',assignedTo:seller.id,note:'Sale confirmed'}),/sale reference/);
 s=updateReferral(s,seller,id,{status:'Converted',assignedTo:seller.id,note:'Sale confirmed',saleReference:'DEMO-123'});
 const r=s.referrals[0];assert.equal(r.saleReference,'DEMO-123');assert.equal(r.followupAt,null);assert.equal(r.history.length,5);
 assert.equal(r.createdBy,cc.id);assert.equal(r.convertedBy,seller.id);assert.ok(r.convertedAt);
 assert.ok(visibleReferrals(s,cc).some(r=>r.id===id));
 assert.ok(creditedSales(s.referrals,seller).some(r=>r.id===id));
 assert.ok(!creditedSales(s.referrals,cc).some(r=>r.id===id));
 assert.equal(creditedSales(s.referrals,mg).filter(r=>r.id===id).length,1);
 assert.throws(()=>updateReferral(s,seller,id,{status:'Contacted',assignedTo:seller.id,note:'Test'}),/permission/);
});
test('leader can reassign, only actual handling officer can convert; duplicate sale references rejected',()=>{
 let s=createReferral(seedState(),cc,input);const id=s.referrals[0].id;
 s=claimReferral(s,seller,id);
 s=updateReferral(s,seller,id,{status:'Contacted',assignedTo:seller.id,note:'Reached'});
 s=updateReferral(s,tl,id,{status:'Contacted',assignedTo:other.id,note:'Reassigned'});
 assert.throws(()=>updateReferral(s,seller,id,{status:'Converted',assignedTo:seller.id,note:'Sale',saleReference:'UNIQUE'}),/permission/);
 assert.throws(()=>updateReferral(s,other,id,{status:'Converted',assignedTo:other.id,note:'Sale',saleReference:'demo-sale-4'}),/already been recorded/);
 s=updateReferral(s,other,id,{status:'Converted',assignedTo:seller.id,note:'Sale',saleReference:'UNIQUE'});
 assert.equal(s.referrals[0].assignedTo,other.id);assert.equal(s.referrals[0].convertedBy,other.id);assert.equal(s.referrals[0].createdBy,cc.id);
});
test('opt-out closes other active records and blocks future referrals',()=>{
 let s=createReferral(seedState(),cc,input);const first=s.referrals[0].id;
 s=createReferral(s,cc,{...input,product:'TeleLife'});
 s=claimReferral(s,seller,first);
 s=updateReferral(s,seller,first,{status:'Not Interested',assignedTo:seller.id,note:'Requested no calls',optOut:true});
 assert.ok(s.optOut.includes(input.phone));assert.equal(s.referrals.filter(r=>r.phone===input.phone&&r.status==='Not Interested').length,2);
 assert.throws(()=>createReferral(s,cc,input),/opted out/);
});
test('visibility, metrics, credit CSV and formula injection protection',()=>{
 const s=seedState();
 assert.ok(visibleReferrals(s,cc).every(r=>r.createdBy===cc.id||r.assignedTo===cc.id||r.convertedBy===cc.id||r.status==='New Referral'));
 assert.equal(visibleReferrals(s,mg).length,s.referrals.length);
 const m=metrics(s.referrals);assert.equal(m.total,10);assert.equal(m.converted,3);assert.equal(m.rate,30);
 const csv=toCSV([{...s.referrals[0],name:'=1+1'}]);assert.ok(csv.includes('"\'=1+1"'));assert.ok(csv.includes('Sale credited to'));assert.ok(csv.includes('Referred by'));
});
test('old local demo sales migrate to officer IDs',()=>{
 const s=seedState();
 const old={...s,version:1,referrals:[{...s.referrals[3],assignedTo:'ts-01',convertedBy:undefined,convertedAt:undefined}]};
 const migrated=restoreDemoState(old);assert.equal(migrated.version,2);assert.equal(migrated.referrals[0].convertedBy,'cc-03');assert.equal(migrated.referrals[0].assignedTo,'cc-03');
});
