import type {Filter} from 'mongodb';
import {collections,database,publicUser,publicReferral,storedReferral,transaction,HttpError,type StoredReferral} from './db.ts';
import {createReferral,claimReferral,updateReferral,normalizePhone,isManager,canClaim,PRODUCTS,STATUSES,type State,type User,type NewReferral,type Update,type Product,type Status} from '../referrals.ts';

export async function workspace(user:User){
  const {db}=await database(),c=collections(db);
  const query:Filter<StoredReferral>=isManager(user)?{}:{$or:[{createdBy:user.id},{assignedTo:user.id},{convertedBy:user.id},{status:'New Referral',assignedTo:null}]};
  const [records,accounts]=await Promise.all([c.referrals.find(query).sort({createdAt:-1}).toArray(),c.users.find({}).sort({name:1}).toArray()]);
  // An available lead is shown as an opportunity, but its phone and notes are
  // not exposed to unrelated officers until they claim it.
  const referrals=records.map(publicReferral).map(r=>canClaim(r,user)&&r.createdBy!==user.id?{...r,phone:'Hidden until claimed',notes:'Claim this referral to view contact details.',history:[]}:r);
  return {user,directory:accounts.map(publicUser),state:{version:2 as const,referrals,optOut:[]}};
}
const text=(input:unknown,max:number,required=false)=>{
  if(typeof input!=='string'){if(required)throw new HttpError(400,'Required field missing.');return '';}
  if(input.length>max)throw new HttpError(400,'One or more fields are too long.');
  return input;
};
function newInput(raw:Record<string,unknown>):NewReferral{
  const product=raw.product as Product;
  if(!PRODUCTS.includes(product))throw new HttpError(400,'Select a valid product.');
  const interest=text(raw.interest,60,true),callback=text(raw.callback,60,true);
  if(!['Interested','Highly Interested','Need More Information'].includes(interest)||!['Anytime','Morning','Afternoon','Evening'].includes(callback))throw new HttpError(400,'Invalid interest or callback preference.');
  return {name:text(raw.name,100,true),phone:text(raw.phone,30,true),product,interest,callback,notes:text(raw.notes,600),consent:raw.consent===true};
}
function updateInput(raw:Record<string,unknown>):Update{
  const status=raw.status as Status;
  if(!STATUSES.includes(status))throw new HttpError(400,'Invalid referral status.');
  return {status,assignedTo:raw.assignedTo===null?null:text(raw.assignedTo,48)||null,note:text(raw.note,600),followupAt:text(raw.followupAt,40)||null,saleReference:text(raw.saleReference,100),optOut:raw.optOut===true};
}
function applyDomain<T>(fn:()=>T):T {
  try{return fn();}catch(e){throw new HttpError(409,e instanceof Error?e.message:'Referral operation rejected.');}
}

export async function mutateReferral(user:User,raw:Record<string,unknown>){
  const action=raw.action;
  if(!['create','claim','update'].includes(String(action)))throw new HttpError(400,'Unknown referral action.');
  if(action==='create'){
    const input=newInput(raw);
    await transaction(async(c,session,seq)=>{
      const phone=normalizePhone(input.phone);
      const records=await c.referrals.find({phone},{session}).toArray();
      const optout=await c.optOut.findOne({_id:phone},{session});
      const state:State={version:2,referrals:records.map(publicReferral),optOut:optout?[phone]:[]};
      const now=new Date().toISOString();
      const next=applyDomain(()=>createReferral(state,user,input,now,'RMS-'+String(seq).padStart(4,'0')));
      await c.referrals.insertOne(storedReferral(next.referrals[0]),{session});
    },true);
    return;
  }
  const id=text(raw.id,50,true),expected=text(raw.expectedUpdatedAt,40,true);
  await transaction(async(c,session)=>{
    const stored=await c.referrals.findOne({_id:id},{session});
    if(!stored)throw new HttpError(404,'Referral not found.');
    // A stale form must not overwrite a colleague's newer change.
    if(stored.updatedAt!==expected)throw new HttpError(409,'Referral changed since you opened it. Refresh and try again.');
    const records=await c.referrals.find({phone:stored.phone},{session}).toArray();
    const optout=await c.optOut.findOne({_id:stored.phone},{session});
    const state:State={version:2,referrals:records.map(publicReferral),optOut:optout?[stored.phone]:[]};
    const now=new Date(Math.max(Date.now(),Date.parse(stored.updatedAt)+1)).toISOString();
    // Query user records only inside the transaction; assignment accepts live officer IDs only.
    const directory=(await c.users.find({},{session}).toArray()).map(publicUser);
    const next=action==='claim'?applyDomain(()=>claimReferral(state,user,id,now)):applyDomain(()=>updateReferral(state,user,id,updateInput(raw),now,directory));
    const affected=next.referrals.filter(r=>r!==state.referrals.find(x=>x.id===r.id));
    for(const r of affected)await c.referrals.replaceOne({_id:r.id},storedReferral(r),{session});
    if(next.optOut.includes(stored.phone)&&!optout)await c.optOut.insertOne({_id:stored.phone,at:now,actor:user.id},{session});
  });
}
