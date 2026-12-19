export const PRODUCTS = ['TeleLife', 'TeleHealth', 'Both'] as const;
export const STATUSES = ['New Referral', 'Assigned', 'Contacted', 'No Answer', 'Follow-up', 'Converted', 'Not Interested', 'Invalid / Duplicate'] as const;
export type Product = typeof PRODUCTS[number];
export type Status = typeof STATUSES[number];
export type Role = 'Contact Center Agent' | 'Tele-Sales Agent' | 'Team Leader' | 'Manager';
export const USERS = [
  {id:'cc-01',name:'Demo Agent • CC01',initials:'CA',role:'Contact Center Agent'},
  {id:'cc-02',name:'Demo Agent • CC02',initials:'CB',role:'Contact Center Agent'},
  {id:'ts-01',name:'Demo Agent • TS01',initials:'TA',role:'Tele-Sales Agent'},
  {id:'ts-02',name:'Demo Agent • TS02',initials:'TB',role:'Tele-Sales Agent'},
  {id:'tl-01',name:'Demo Team Leader',initials:'TL',role:'Team Leader'},
  {id:'mg-01',name:'Demo Manager',initials:'MG',role:'Manager'},
] as const;
export type User = typeof USERS[number];
export type History = {at:string; actor:string; action:string; note?:string};
export type Referral = {
  id:string; name:string; phone:string; product:Product; interest:string; callback:string; notes:string;
  consentAt:string; createdAt:string; updatedAt:string; createdBy:string; assignedTo:string|null;
  status:Status; followupAt:string|null; saleReference:string|null; history:History[];
};
export type State = { version:1; referrals:Referral[]; optOut:string[] };
export type NewReferral = {name:string;phone:string;product:Product;interest:string;callback:string;notes:string;consent:boolean};
export type Update = {status:Status;assignedTo:string|null;note:string;followupAt?:string|null;saleReference?:string;optOut?:boolean};
export const SALE_AGENTS = USERS.filter(u=>u.role==='Tele-Sales Agent');
export const isClosed = (s:Status) => ['Converted','Not Interested','Invalid / Duplicate'].includes(s);
export const userName = (id:string|null) => USERS.find(u=>u.id===id)?.name ?? 'Unassigned';
export const normalizePhone = (p:string) => p.replace(/[\s()-]/g,'').replace(/^\+94/,'0');
export const isManager = (u:User) => u.role==='Team Leader'||u.role==='Manager';
export const canCreate = (u:User) => u.role==='Contact Center Agent'||u.role==='Team Leader';
export const canUpdate = (r:Referral,u:User) => !isClosed(r.status)&&(u.role==='Team Leader'||(u.role==='Tele-Sales Agent'&&r.assignedTo===u.id));
export const visibleReferrals = (state:State,u:User) => state.referrals.filter(r=>isManager(u)||r.createdBy===u.id||r.assignedTo===u.id);
export const nextStatuses = (r:Referral,u:User):Status[] => {
  if(!canUpdate(r,u)) return [];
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
export function createReferral(s:State,u:User,input:NewReferral,now=new Date().toISOString()):State {
  if(!canCreate(u)) throw Error('Only referral creators can submit referrals.');
  const name=input.name.trim(),phone=normalizePhone(input.phone);
  if(!name||name.length>100||!/^0\d{9}$/.test(phone)) throw Error('Enter a customer name and valid 10-digit local number.');
  if(!PRODUCTS.includes(input.product)) throw Error('Select a valid product.');
  if(!input.consent) throw Error('Customer callback consent is required.');
  if(s.optOut.includes(phone)) throw Error('This customer has opted out of sales calls.');
  if(s.referrals.some(r=>r.phone===phone&&!isClosed(r.status)&&(r.product===input.product||r.product==='Both'||input.product==='Both'))) throw Error('An active referral already exists for this customer and product.');
  const id='RMS-'+String(Math.max(1000,...s.referrals.map(r=>Number(r.id.split('-')[1])||0))+1).padStart(4,'0');
  const referral:Referral = {id,name,phone,product:input.product,interest:input.interest,callback:input.callback,notes:input.notes.trim().slice(0,600),consentAt:now,createdAt:now,updatedAt:now,createdBy:u.id,assignedTo:null,status:'New Referral',followupAt:null,saleReference:null,history:[{at:now,actor:u.id,action:'Referral created',note:'Callback consent recorded.'}]};
  return {...s,referrals:[referral,...s.referrals]};
}
export function updateReferral(s:State,u:User,id:string,update:Update,now=new Date().toISOString()):State{
  const r=s.referrals.find(x=>x.id===id);
  if(!r||!canUpdate(r,u)) throw Error('You do not have permission to edit this referral.');
  if(!nextStatuses(r,u).includes(update.status)) throw Error('Invalid status transition.');
  const assignedTo=u.role==='Team Leader'?update.assignedTo:r.assignedTo;
  if(assignedTo&&!SALE_AGENTS.some(a=>a.id===assignedTo)) throw Error('Choose a valid Tele-Sales agent.');
  const status=update.status==='New Referral'&&assignedTo?'Assigned':update.status;
  if(!assignedTo&&status!=='New Referral'&&status!=='Invalid / Duplicate') throw Error('Assign a Tele-Sales agent first.');
  if(status==='New Referral'&&assignedTo) throw Error('Assigned referrals must have Assigned status.');
  if(update.optOut&&status!=='Not Interested') throw Error('Select Not Interested to record opt-out.');
  if(status==='Follow-up'&&(!update.followupAt||!Number.isFinite(Date.parse(update.followupAt))||Date.parse(update.followupAt)<=Date.parse(now))) throw Error('Select a future follow-up date and time.');
  if(status==='Converted'&&!update.saleReference?.trim()) throw Error('A confirmed sale reference is required.');
  const note=update.note.trim().slice(0,600);
  if(!note&&assignedTo===r.assignedTo&&status!==r.status) throw Error('Add a short outcome note.');
  const actions:string[]=[];
  if(assignedTo!==r.assignedTo) actions.push('Assigned to '+userName(assignedTo));
  if(status!==r.status) actions.push(r.status+' → '+status);
  if(update.optOut) actions.push('Customer opted out');
  const updated:Referral={...r,assignedTo,status,updatedAt:now,followupAt:status==='Follow-up'?update.followupAt!:null,saleReference:status==='Converted'?update.saleReference!.trim():null,history:[{at:now,actor:u.id,action:actions.join(' · ')||'Referral updated',note},...r.history]};
  const optOut=update.optOut?[...new Set([...s.optOut,r.phone])]:s.optOut;
  // Opt-out closes other active referrals for the same number to prevent repeated contacts.
  return {...s,optOut,referrals:s.referrals.map(x=>x.id===id?updated:update.optOut&&x.phone===r.phone&&!isClosed(x.status)?{...x,status:'Not Interested',followupAt:null,updatedAt:now,history:[{at:now,actor:u.id,action:'Closed — customer opt-out'},...x.history]}:x)};
}
export function seedState():State{
  const examples:[string,Product,Status,string,string|null,number][]=[
    ['Demo Customer 01','TeleHealth','New Referral','cc-01',null,0],
    ['Demo Customer 02','TeleLife','Assigned','cc-02','ts-01',1],
    ['Demo Customer 03','Both','Follow-up','cc-01','ts-02',2],
    ['Demo Customer 04','TeleHealth','Converted','cc-02','ts-01',3],
    ['Demo Customer 05','TeleLife','No Answer','cc-01','ts-01',4],
    ['Demo Customer 06','TeleHealth','Contacted','cc-01','ts-02',5],
    ['Demo Customer 07','TeleLife','Converted','cc-02','ts-02',6],
    ['Demo Customer 08','Both','Not Interested','cc-02','ts-01',7],
    ['Demo Customer 09','TeleHealth','New Referral','cc-01',null,8],
    ['Demo Customer 10','TeleLife','Converted','cc-01','ts-01',9],
  ];
  const now=Date.now();
  return {version:1,optOut:[],referrals:examples.map(([name,product,status,createdBy,assignedTo,age],i)=>{
    const createdAt=new Date(now-(age*86400000+3600000)).toISOString();
    return {id:'RMS-'+(1010-i),name,phone:'000000'+String(1001+i),product,status,createdBy,assignedTo,interest:i%3===0?'Highly Interested':'Interested',callback:'Anytime',notes:'Synthetic demo record.',consentAt:createdAt,createdAt,updatedAt:createdAt,followupAt:status==='Follow-up'?new Date(now+86400000).toISOString():null,saleReference:status==='Converted'?'DEMO-SALE-'+(i+1):null,history:[{at:createdAt,actor:createdBy,action:'Referral created (sample)'}]};
  })};
}
export const metrics = (rows:Referral[]) => {
  const total=rows.length,converted=rows.filter(r=>r.status==='Converted').length,pending=rows.filter(r=>!isClosed(r.status)).length,unassigned=rows.filter(r=>r.status==='New Referral').length;
  return {total,converted,pending,unassigned,rate:total?Math.round(converted/total*100):0};
};
export const formatDate=(v:string)=>new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Colombo'}).format(new Date(v));
export const formatTime=(v:string)=>new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Colombo'}).format(new Date(v));
export function toCSV(rows:Referral[]){
  // Protect spreadsheets from formula injection from user-entered fields.
  const escape=(x:unknown)=>{let s=String(x??'');if(/^[\s]*[=+\-@]|^[\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  return [['Referral ID','Customer','Phone','Product','Status','Created by','Assigned to','Created','Follow-up','Sale reference'],...rows.map(r=>[r.id,r.name,r.phone,r.product,r.status,userName(r.createdBy),userName(r.assignedTo),r.createdAt,r.followupAt,r.saleReference])].map(row=>row.map(escape).join(',')).join('\r\n');
}
