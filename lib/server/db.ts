import {MongoClient, type Db, type Collection, type ClientSession} from 'mongodb';
import type {Referral,User} from '../referrals.ts';

export type UserRecord = User & {_id:string; passwordHash:string; createdAt:Date};
export type StoredReferral = Referral & {_id:string; saleKey?:string};
export type SessionRecord = {_id:string; userId:string; expiresAt:Date};
export type AttemptRecord = {_id:string; count:number; expiresAt:Date};
export type MetaRecord = {_id:string; revision:number; seq:number};
export type OptOutRecord = {_id:string; at:string; actor:string};
export class HttpError extends Error { constructor(public status:number,message:string){super(message);} }

let connection:Promise<{client:MongoClient;db:Db}>|undefined;

export function configured(){return Boolean(process.env.MONGODB_URI?.trim());}
export async function database(){
  if(!configured())throw new HttpError(503,'MongoDB is not configured. Set the private MONGODB_URI environment variable.');
  if(!connection){
    connection=(async()=>{
      const client=new MongoClient(process.env.MONGODB_URI!,{maxPoolSize:10,serverSelectionTimeoutMS:10000,connectTimeoutMS:10000});
      try{
        await client.connect();
        const db=client.db(process.env.MONGODB_DB?.trim()||'referralhub');
        const c=collections(db);
        await Promise.all([
          c.referrals.createIndex({phone:1}),
          c.referrals.createIndex({createdBy:1,createdAt:-1}),
          c.referrals.createIndex({assignedTo:1,status:1}),
          c.referrals.createIndex({convertedBy:1,convertedAt:-1}),
          c.referrals.createIndex({status:1,assignedTo:1}),
          c.referrals.createIndex({saleKey:1},{unique:true,sparse:true}),
          c.sessions.createIndex({expiresAt:1},{expireAfterSeconds:0}),
          c.attempts.createIndex({expiresAt:1},{expireAfterSeconds:0})
        ]);
        await c.meta.updateOne({_id:'workflow'},{$setOnInsert:{revision:0,seq:1000}},{upsert:true});
        return {client,db};
      }catch(e){await client.close().catch(()=>{});throw e;}
    })();
    connection.catch(()=>{connection=undefined;});
  }
  return connection;
}
export function collections(db:Db){
  return {
    users:db.collection<UserRecord>('users'),
    referrals:db.collection<StoredReferral>('referrals'),
    sessions:db.collection<SessionRecord>('sessions'),
    attempts:db.collection<AttemptRecord>('login_attempts'),
    meta:db.collection<MetaRecord>('workspace_meta'),
    optOut:db.collection<OptOutRecord>('opt_out')
  };
}
export const publicUser=(r:UserRecord):User=>({id:r.id,name:r.name,initials:r.initials,role:r.role});
export const publicReferral=({ _id, saleKey, ...record }:StoredReferral):Referral=>record;
export const storedReferral=(r:Referral):StoredReferral=>({...r,_id:r.id,...(r.status==='Converted'&&r.saleReference?{saleKey:r.saleReference.trim().toLowerCase()}:{})});

// Mongo replica-set transactions serialize workflow changes through one small
// coordination record. Referral records are individual documents, not one large blob.
export async function transaction<T>(work:(c:ReturnType<typeof collections>,session:ClientSession,seq:number)=>Promise<T>,allocate=false):Promise<T>{
  const {client,db}=await database();
  return client.withSession(session=>session.withTransaction(async()=>{
    const c=collections(db);
    const meta=await c.meta.findOneAndUpdate({_id:'workflow'},{$inc:{revision:1,seq:allocate?1:0}},{session,returnDocument:'after'});
    if(!meta)throw new HttpError(503,'Workspace initialization is incomplete. Retry.');
    return work(c,session,meta.seq);
  },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}}));
}
