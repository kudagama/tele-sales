import {NextRequest,NextResponse} from 'next/server';
import {HttpError} from './db.ts';

export const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
export function sameOrigin(req:NextRequest){
  const origin=req.headers.get('origin'),host=req.headers.get('host')?.toLowerCase();
  let parsed:URL;
  try{parsed=new URL(origin??'');}catch{throw new HttpError(403,'Request origin is not allowed.');}
  // Next may normalize its internal request URL to localhost behind a proxy.
  // Compare the browser Origin to the actual HTTP Host header and scheme.
  const scheme=(req.headers.get('x-forwarded-proto')?.split(',')[0].trim()||new URL(req.url).protocol.slice(0,-1))+':';
  if(!host||parsed.host.toLowerCase()!==host||parsed.protocol!==scheme||!['http:','https:'].includes(parsed.protocol))throw new HttpError(403,'Request origin is not allowed.');
}
export async function body(req:NextRequest){
  if(!req.headers.get('content-type')?.includes('application/json'))throw new HttpError(415,'Use application/json.');
  const raw=await req.text();
  if(raw.length>16000)throw new HttpError(413,'Request is too large.');
  let data:unknown;
  try{data=JSON.parse(raw);}catch{throw new HttpError(400,'Invalid JSON.');}
  if(!data||typeof data!=='object'||Array.isArray(data))throw new HttpError(400,'Invalid request.');
  return data as Record<string,unknown>;
}
export function handleError(e:unknown){
  if(e instanceof HttpError)return json({error:e.message},e.status);
  const code=(e as {code?:number})?.code;
  if(code===11000)return json({error:'An account, referral ID or confirmed sale reference already exists.'},409);
  // Never include credentials, connection strings, customer information or stack traces in responses.
  console.error('ReferralHub server request failed:',e instanceof Error?e.name:'UnknownError',code??'');
  return json({error:'Database or server unavailable. Check configuration and try again.'},503);
}
