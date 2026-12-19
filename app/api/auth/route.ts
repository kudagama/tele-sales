import type {NextRequest} from 'next/server';
import {authenticate,loginResponse,logoutResponse,setupManager} from '@/lib/server/auth';
import {body,sameOrigin,handleError} from '@/lib/server/http';
import {HttpError} from '@/lib/server/db';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(req:NextRequest){
  try{
    sameOrigin(req);
    const input=await body(req);
    if(input.action==='logout')return await logoutResponse(req);
    if(input.action==='setup')return await loginResponse(req,await setupManager(input));
    if(input.action==='login')return await loginResponse(req,await authenticate(input.id,input.password));
    throw new HttpError(400,'Unknown authentication action.');
  }catch(e){return handleError(e);}
}
