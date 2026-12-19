import type {NextRequest} from 'next/server';
import {getSessionUser,requireUser,createUser} from '@/lib/server/auth';
import {collections,database} from '@/lib/server/db';
import {json,body,sameOrigin,handleError} from '@/lib/server/http';
import {workspace,mutateReferral} from '@/lib/server/workspace';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
  try{
    const {db}=await database();
    const user=await getSessionUser(req);
    if(!user){
      const hasUsers=await collections(db).users.countDocuments({}, {limit:1});
      return json({user:null,needsSetup:!hasUsers,setupEnabled:(process.env.RMS_BOOTSTRAP_TOKEN?.trim().length??0)>=32});
    }
    return json(await workspace(user));
  }catch(e){return handleError(e);}
}
export async function POST(req:NextRequest){
  try{
    sameOrigin(req);
    const user=await requireUser(req),input=await body(req);
    if(input.action==='createUser')await createUser(user,input);
    else await mutateReferral(user,input);
    return json(await workspace(user));
  }catch(e){return handleError(e);}
}
