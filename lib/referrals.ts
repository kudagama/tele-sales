export const PRODUCTS = ['TeleLife', 'TeleHealth', 'Both'] as const;
export const STATUSES = ['New Referral', 'Assigned', 'Contacted', 'No Answer', 'Follow-up', 'Converted', 'Not Interested', 'Invalid / Duplicate'] as const;
export type Product = typeof PRODUCTS[number];
export type Status = typeof STATUSES[number];
export type Role = 'Contact Center Officer' | 'Team Leader' | 'Manager';
export const USERS = [
  {id:'cc-01',name:'Demo Officer • CC01',initials:'CA',role:'Contact Center Officer'},
  {id:'cc-02',name:'Demo Officer • CC02',initials:'CB',role:'Contact Center Officer'},
  {id:'cc-03',name:'Demo Officer • CC03',initials:'CC',role:'Contact Center Officer'},
  {id:'cc-04',name:'Demo Officer • CC04',initials:'CD',role:'Contact Center Officer'},
  {id:'tl-01',name:'Demo Team Leader',initials:'TL',role:'Team Leader'},
  {id:'mg-01',name:'Demo Manager',initials:'MG',role:'Manager'},
] as const;
export type User = {id:string;name:string;initials:string;role:Role};
export type History = {at:string; actor:string; action:string; note?:string};
export type Referral = {
  id:string; name:string; phone:string; product:Product; interest:string; callback:string; notes:string;
  consentAt:string; createdAt:string; updatedAt:string; createdBy:string; assignedTo:string|null;
  status:Status; followupAt:string|null; saleReference:string|null; convertedBy:string|null; convertedAt:string|null; history:History[];
};
export type State = { version:2; referrals:Referral[]; optOut:string[] };
export type NewReferral = {name:string;phone:string;product:Product;interest:string;callback:string;notes:string;consent:boolean};
export type Update = {status:Status;assignedTo:string|null;note:string;followupAt?:string|null;saleReference?:string;optOut?:boolean};
export const OFFICERS = USERS.filter(u=>u.role==='Contact Center Officer');
export const isOfficer = (u:User) => u.role==='Contact Center Officer';
export const isClosed = (s:Status) => ['Converted','Not Interested','Invalid / Duplicate'].includes(s);
export const userName = (id:string|null,directory:readonly User[]=USERS) => id?(directory.find(u=>u.id===id)?.name??id):'Unassigned';
export const normalizePhone = (p:string) => p.replace(/[\s()-]/g,'').replace(/^\+94/,'0');
export const isManager = (u:User) => u.role==='Team Leader'||u.role==='Manager';
export const canCreate = (u:User) => isOfficer(u);
export const canClaim = (r:Referral,u:User) => isOfficer(u)&&r.status==='New Referral'&&!r.assignedTo;
export const canUpdate = (r:Referral,u:User) => !isClosed(r.status)&&(u.role==='Team Leader'||(isOfficer(u)&&r.assignedTo===u.id));
export const visibleReferrals = (state:State,u:User) => state.referrals.filter(r=>isManager(u)||r.createdBy===u.id||r.assignedTo===u.id||r.convertedBy===u.id||canClaim(r,u));
export const creditedSales = (rows:Referral[],u:User) => rows.filter(r=>r.status==='Converted'&&!!r.convertedBy&&(isManager(u)||r.convertedBy===u.id));
export const nextStatuses = (r:Referral,u:User):Status[] => {
  if(!canUpdate(r,u)) return [];
  if(u.role==='Team Leader') return r.status==='New Referral'?['New Referral','Assigned','Invalid / Duplicate']:[r.status,'Invalid / Duplicate'];
  const available:Record<Status,Status[]> = {
    'New Referral':['New Referral','Assigned','Invalid / Duplicate'],
    Assigned:['Assigned','Contacted','No Answer','Follow-up','Not Interested','Invalid / Duplicate'],
    Contacted:['Contacted','Follow-up','No Answer','Converted','Not Interested','Invalid / Duplicate'],
    'No Answer':['No Answer','Contacted','Follow-up','Not Interested','Invalid / Duplicate'],
    'Follow-up':['Follow-up','Contacted','No Answer','Converted','Not Interested','Invalid / Duplicate'],
    Converted:[], 'Not Interested':[], 'Invalid / Duplicate':[],
  };
  return available[r.status];
};
export function claimReferral(s:State,u:User,id:string,now=new Date().toISOString()):State {
  const r=s.referrals.find(x=>x.id===id);
  if(!r||!canClaim(r,u)) throw Error('This referral is no longer available to claim.');
  const next:Referral={...r,assignedTo:u.id,status:'Assigned',updatedAt:now,history:[{at:now,actor:u.id,action:'Claimed referral for Tele-Sales'},...r.history]};
  return {...s,referrals:s.referrals.map(x=>x.id===id?next:x)};
}
export function createReferral(s:State,u:User,input:NewReferral,now=new Date().toISOString(),generatedId?:string):State {
  if(!canCreate(u)) throw Error('Only referral creators can submit referrals.');
  const name=input.name.trim(),phone=normalizePhone(input.phone);
  if(!name||name.length>100||!/^0\d{9}$/.test(phone)) throw Error('Enter a customer name and valid 10-digit local number.');
  if(!PRODUCTS.includes(input.product)) throw Error('Select a valid product.');
  if(!input.consent) throw Error('Customer callback consent is required.');
  if(s.optOut.includes(phone)) throw Error('This customer has opted out of sales calls.');
  if(s.referrals.some(r=>r.phone===phone&&!isClosed(r.status)&&(r.product===input.product||r.product==='Both'||input.product==='Both'))) throw Error('An active referral already exists for this customer and product.');
  const id=generatedId??('RMS-'+String(Math.max(1000,...s.referrals.map(r=>Number(r.id.split('-')[1])||0))+1).padStart(4,'0'));
  const referral:Referral = {id,name,phone,product:input.product,interest:input.interest,callback:input.callback,notes:input.notes.trim().slice(0,600),consentAt:now,createdAt:now,updatedAt:now,createdBy:u.id,assignedTo:null,status:'New Referral',followupAt:null,saleReference:null,convertedBy:null,convertedAt:null,history:[{at:now,actor:u.id,action:'Referral created',note:'Callback consent recorded.'}]};
  return {...s,referrals:[referral,...s.referrals]};
}
export function updateReferral(s:State,u:User,id:string,update:Update,now=new Date().toISOString(),directory:readonly User[]=USERS):State{
  const r=s.referrals.find(x=>x.id===id);
  if(!r||!canUpdate(r,u)) throw Error('You do not have permission to edit this referral.');
  if(!nextStatuses(r,u).includes(update.status)) throw Error('Invalid status transition.');
  const assignedTo=u.role==='Team Leader'?update.assignedTo:r.assignedTo;
  if(assignedTo&&!directory.some(a=>isOfficer(a)&&a.id===assignedTo)) throw Error('Choose a valid Contact Center Officer.');
  const status=update.status==='New Referral'&&assignedTo?'Assigned':update.status;
  if(!assignedTo&&status!=='New Referral'&&status!=='Invalid / Duplicate') throw Error('Assign or claim the referral first.');
  if(status==='New Referral'&&assignedTo) throw Error('Assigned referrals must have Assigned status.');
  if(update.optOut&&status!=='Not Interested') throw Error('Select Not Interested to record opt-out.');
  if(status==='Follow-up'&&(r.status!=='Follow-up'||update.followupAt!==r.followupAt)&&(!update.followupAt||!Number.isFinite(Date.parse(update.followupAt))||Date.parse(update.followupAt)<=Date.parse(now))) throw Error('Select a future follow-up date and time.');
  if(status==='Converted'){
    if(!isOfficer(u)||r.assignedTo!==u.id) throw Error('Only the handling officer can earn a sale credit.');
    if(!update.saleReference?.trim()) throw Error('A confirmed sale reference is required.');
    if(s.referrals.some(x=>x.id!==id&&x.status==='Converted'&&x.saleReference?.toLowerCase()===update.saleReference!.trim().toLowerCase())) throw Error('This confirmed sale reference has already been recorded.');
  }
  const note=update.note.trim().slice(0,600);
  if(!note&&assignedTo===r.assignedTo&&status!==r.status) throw Error('Add a short outcome note.');
  const actions:string[]=[];
  if(assignedTo!==r.assignedTo) actions.push('Assigned to '+userName(assignedTo,directory));
  if(status!==r.status) actions.push(r.status+' → '+status);
  if(status==='Converted') actions.push('Sale credited to '+userName(u.id,directory));
  if(update.optOut) actions.push('Customer opted out');
  const updated:Referral={...r,assignedTo,status,updatedAt:now,followupAt:status==='Follow-up'?update.followupAt!:null,saleReference:status==='Converted'?update.saleReference!.trim():null,convertedBy:status==='Converted'?u.id:null,convertedAt:status==='Converted'?now:null,history:[{at:now,actor:u.id,action:actions.join(' · ')||'Referral updated',note},...r.history]};
  const optOut=update.optOut?[...new Set([...s.optOut,r.phone])]:s.optOut;
  // Opt-out closes other active referrals for the same number to prevent repeated contacts.
  return {...s,optOut,referrals:s.referrals.map(x=>x.id===id?updated:update.optOut&&x.phone===r.phone&&!isClosed(x.status)?{...x,status:'Not Interested',followupAt:null,updatedAt:now,history:[{at:now,actor:u.id,action:'Closed — customer opt-out'},...x.history]}:x)};
}
export function seedState():State{
  const examples:[string,Product,Status,string,string|null,number][]=[
    ['Demo Customer 01','TeleHealth','New Referral','cc-01',null,0],
    ['Demo Customer 02','TeleLife','Assigned','cc-02','cc-03',1],
    ['Demo Customer 03','Both','Follow-up','cc-01','cc-04',2],
    ['Demo Customer 04','TeleHealth','Converted','cc-02','cc-03',3],
    ['Demo Customer 05','TeleLife','No Answer','cc-01','cc-03',4],
    ['Demo Customer 06','TeleHealth','Contacted','cc-01','cc-04',5],
    ['Demo Customer 07','TeleLife','Converted','cc-02','cc-04',6],
    ['Demo Customer 08','Both','Not Interested','cc-02','cc-03',7],
    ['Demo Customer 09','TeleHealth','New Referral','cc-01',null,8],
    ['Demo Customer 10','TeleLife','Converted','cc-01','cc-03',9],
  ];
  const now=Date.now();
  return {version:2,optOut:[],referrals:examples.map(([name,product,status,createdBy,assignedTo,age],i)=>{
    const createdAt=new Date(now-(age*86400000+3600000)).toISOString();
    return {id:'RMS-'+(1010-i),name,phone:'000000'+String(1001+i),product,status,createdBy,assignedTo,interest:i%3===0?'Highly Interested':'Interested',callback:'Anytime',notes:'Synthetic demo record.',consentAt:createdAt,createdAt,updatedAt:createdAt,followupAt:status==='Follow-up'?new Date(now+86400000).toISOString():null,saleReference:status==='Converted'?'DEMO-SALE-'+(i+1):null,convertedBy:status==='Converted'?assignedTo:null,convertedAt:status==='Converted'?createdAt:null,history:[{at:createdAt,actor:createdBy,action:'Referral created (sample)'}]};
  })};
}
export const metrics = (rows:Referral[]) => {
  const total=rows.length,converted=rows.filter(r=>r.status==='Converted'&&r.convertedBy).length,pending=rows.filter(r=>!isClosed(r.status)).length,unassigned=rows.filter(r=>r.status==='New Referral').length;
  return {total,converted,pending,unassigned,rate:total?Math.round(converted/total*100):0};
};
export const formatDate=(v:string)=>new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Colombo'}).format(new Date(v));
export const formatTime=(v:string)=>new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Colombo'}).format(new Date(v));
export function toCSV(rows:Referral[],directory:readonly User[]=USERS){
  // Protect spreadsheets from formula injection from user-entered fields.
  const escape=(x:unknown)=>{let s=String(x??'');if(/^[\s]*[=+\-@]|^[\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  return [['Referral ID','Customer','Phone','Product','Status','Referred by','Handling officer','Created','Follow-up','Sale credited to','Converted at','Sale reference'],...rows.map(r=>[r.id,r.name,r.phone,r.product,r.status,userName(r.createdBy,directory),userName(r.assignedTo,directory),r.createdAt,r.followupAt,r.convertedBy?userName(r.convertedBy,directory):'',r.convertedAt,r.saleReference])].map(row=>row.map(escape).join(',')).join('\r\n');
}

export const migrateUserId = (id:string|null) => id==='ts-01'?'cc-03':id==='ts-02'?'cc-04':id;
type LegacyReferral = Omit<Referral,'convertedBy'|'convertedAt'>;
export function restoreDemoState(data:unknown):State {
  if(!data||typeof data!=='object') return seedState();
  const raw=data as {version?:number;referrals?: unknown[];optOut?:string[]};
  if(!Array.isArray(raw.referrals)||!Array.isArray(raw.optOut)) return seedState();
  if(raw.version===2) return raw as State;
  if(raw.version!==1) return seedState();
  // The earlier fictional demo used the assigned officer as the sale credit.
  // For demo data only, retain those credits when mapping the retired role IDs.
  return {version:2,optOut:raw.optOut,referrals:(raw.referrals as LegacyReferral[]).map(r=>{
    const assignedTo=migrateUserId(r.assignedTo),createdBy=migrateUserId(r.createdBy)!;
    return {...r,createdBy,assignedTo,convertedBy:r.status==='Converted'?assignedTo:null,convertedAt:r.status==='Converted'&&assignedTo?r.updatedAt:null,history:r.history.map(h=>({...h,actor:migrateUserId(h.actor)!}))};
  })};
}
