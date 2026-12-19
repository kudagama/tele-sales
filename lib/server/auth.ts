import {createHash,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {database,collections,publicUser,transaction,HttpError,type UserRecord} from './db.ts';
import type {Role,User} from '../referrals.ts';

export const COOKIE='rms_session';
const TTL=8*60*60*1000;
const roles:Role[]=['Contact Center Officer','Team Leader','Manager'];
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export const normalizeId=(id:unknown)=>typeof id==='string'?id.trim().toLowerCase():'';
export const safeEqual=(a:string,b:string)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
export function passwordHash(password:string){
  if(password.length<12||password.length>128)throw new HttpError(400,'Use a password containing 12–128 characters.');
  const salt=randomBytes(16).toString('hex');
  return 'scrypt:'+salt+':'+scryptSync(password,salt,64).toString('hex');
}
export function verifyPassword(password:string,stored:string){
  const [kind,salt,hash]=stored.split(':');
  if(kind!=='scrypt'||!salt||!hash||password.length>128)return false;
  try{const expected=Buffer.from(hash,'hex'),actual=scryptSync(password,salt,64);return expected.length===actual.length&&timingSafeEqual(expected,actual);}catch{return false;}
}
function makeUser(input:Record<string,unknown>,roleOverride?:Role):UserRecord{
  const id=normalizeId(input.id),name=typeof input.name==='string'?input.name.trim():'',role=roleOverride??input.role;
  const password=typeof input.password==='string'?input.password:'';
  if(!/^[a-z0-9._-]{3,48}$/.test(id))throw new HttpError(400,'Use 3–48 letters, numbers, dots, dashes or underscores for the officer ID.');
  if(!name||name.length>100)throw new HttpError(400,'Enter a valid display name.');
  if(!roles.includes(role as Role))throw new HttpError(400,'Choose a valid role.');
  return {_id:id,id,name,initials:name.split(/\s+/).slice(0,2).map(x=>x[0].toUpperCase()).join(''),role:role as Role,passwordHash:passwordHash(password),createdAt:new Date()};
}
export async function getSessionUser(req:NextRequest):Promise<User|null>{
  const token=req.cookies.get(COOKIE)?.value;
  if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
  const {db}=await database(),c=collections(db);
  const session=await c.sessions.findOne({_id:digest(token),expiresAt:{$gt:new Date()}});
  if(!session)return null;
  const user=await c.users.findOne({_id:session.userId});
  return user?publicUser(user):null;
}
export async function requireUser(req:NextRequest){
  const user=await getSessionUser(req);
  if(!user)throw new HttpError(401,'Please sign in.');
  return user;
}
export async function authenticate(idValue:unknown,passwordValue:unknown){
  const id=normalizeId(idValue),password=typeof passwordValue==='string'?passwordValue:'';
  if(!id||id.length>48||password.length>128)throw new HttpError(401,'Invalid officer ID or password.');
  const {db}=await database(),c=collections(db),now=new Date(),expiry=new Date(now.getTime()+15*60*1000);
  const attempt=await c.attempts.findOneAndUpdate({_id:digest(id)},[{$set:{count:{$cond:[{$lte:[{$ifNull:['$expiresAt',new Date(0)]},now]},1,{$add:[{$ifNull:['$count',0]},1]}]},expiresAt:{$cond:[{$lte:[{$ifNull:['$expiresAt',new Date(0)]},now]},expiry,'$expiresAt']}}}],{upsert:true,returnDocument:'after'});
  if((attempt?.count??0)>10)throw new HttpError(429,'Too many sign-in attempts. Try again in 15 minutes.');
  const record=await c.users.findOne({_id:id});
  // Run the same KDF even for a missing account.
  const valid=verifyPassword(password,record?.passwordHash??('scrypt:'+'0'.repeat(32)+':'+'0'.repeat(128)));
  if(!record||!valid)throw new HttpError(401,'Invalid officer ID or password.');
  await c.attempts.deleteOne({_id:digest(id)});
  return publicUser(record);
}
export async function loginResponse(req:NextRequest,user:User){
  const {db}=await database(),c=collections(db);
  const previous=req.cookies.get(COOKIE)?.value;
  if(previous)await c.sessions.deleteOne({_id:digest(previous)});
  const token=randomBytes(32).toString('hex');
  await c.sessions.insertOne({_id:digest(token),userId:user.id,expiresAt:new Date(Date.now()+TTL)});
  const response=NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  response.cookies.set(COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==='production'&&(!!process.env.VERCEL||!(/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get('host')??''))),sameSite:'strict',path:'/',maxAge:TTL/1000});
  return response;
}
export async function logoutResponse(req:NextRequest){
  const token=req.cookies.get(COOKIE)?.value;
  if(token){const {db}=await database();await collections(db).sessions.deleteOne({_id:digest(token)});}
  const response=NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  response.cookies.delete(COOKIE);
  return response;
}
export async function setupManager(input:Record<string,unknown>){
  const token=process.env.RMS_BOOTSTRAP_TOKEN?.trim()??'';
  if(token.length<32||typeof input.token!=='string'||!safeEqual(token,input.token))throw new HttpError(403,'Invalid or unavailable setup token.');
  const user=makeUser(input,'Manager');
  return transaction(async(c,session)=>{
    if(await c.users.countDocuments({},{session}))throw new HttpError(409,'Workspace is already set up.');
    await c.users.insertOne(user,{session});
    return publicUser(user);
  });
}
export async function createUser(actor:User,input:Record<string,unknown>){
  if(actor.role!=='Manager')throw new HttpError(403,'Only managers can create officer accounts.');
  const user=makeUser(input);
  const {db}=await database();
  await collections(db).users.insertOne(user);
  return publicUser(user);
}
