'use client';

import {useEffect,useMemo,useState,useRef} from 'react';
import {Activity,ArrowDownToLine,ArrowRight,ArrowUpRight,Bell,BookOpen,CalendarClock,Check,CheckCircle2,ChevronRight,ClipboardList,Filter,Headphones,LayoutDashboard,Menu,Plus,Search,ShieldCheck,Target,Users,X,BarChart3,Info,Inbox,Link2,TrendingUp} from 'lucide-react';
import {
  type State,type Referral,type User,type Product,type Status,type NewReferral,
  PRODUCTS,STATUSES,USERS,SALE_AGENTS,seedState,createReferral,updateReferral,
  metrics,visibleReferrals,canCreate,canUpdate,isManager,isClosed,nextStatuses,userName,formatDate,formatTime,toCSV
} from '@/lib/referrals';

type Page='Overview'|'My referrals'|'Referral queue'|'Follow-ups'|'Reports'|'Product guide';
const KEY='rms-demo-v1', USER_KEY='rms-demo-user';
const blank:NewReferral={name:'',phone:'',product:'TeleHealth',interest:'Interested',callback:'Anytime',notes:'',consent:false};
const statuses:Record<Status,string>={'New Referral':'new','Assigned':'assigned','Contacted':'contacted','No Answer':'no-answer','Follow-up':'followup','Converted':'converted','Not Interested':'closed','Invalid / Duplicate':'closed'};
const nav=[{label:'Overview',icon:LayoutDashboard},{label:'My referrals',icon:ClipboardList},{label:'Referral queue',icon:Inbox},{label:'Follow-ups',icon:CalendarClock},{label:'Reports',icon:BarChart3},{label:'Product guide',icon:BookOpen}] as const;

function Badge({status}:{status:Status}){return <span className={'status '+statuses[status]}><i/>{status}</span>}
function ProductBadge({product}:{product:Product}){return <span className={'product-tag '+(product==='TeleHealth'?'health':product==='TeleLife'?'life':'both')}><span/>{product}</span>}
function Empty({title,description}:{title:string;description:string}){return <div className="empty"><Inbox size={30}/><h3>{title}</h3><p>{description}</p></div>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="field"><span>{label}</span>{children}</label>}
function Modal({title,subtitle,onClose,children}:{title:string;subtitle:string;onClose:()=>void;children:React.ReactNode}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
  return <dialog ref={dialog} className="modal" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal-inner"><div className="modal-header"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-btn" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></div>{children}</div></dialog>;
}

function NewModal({onClose,onSubmit,initialProduct}:{onClose:()=>void;onSubmit:(form:NewReferral)=>void;initialProduct:Product}){
  const [form,setForm]=useState({...blank,product:initialProduct}),[error,setError]=useState('');
  const set=<K extends keyof NewReferral>(k:K,v:NewReferral[K])=>setForm(f=>({...f,[k]:v}));
  return <Modal title="Create referral" subtitle="Capture a customer opportunity for the Tele-Sales team." onClose={onClose}>
    <form onSubmit={e=>{e.preventDefault();try{onSubmit(form);}catch(e){setError((e as Error).message);}}}>
      <div className="modal-body">
        <div className="form-notice"><Info size={17}/><span>Demo only. Please use fictional customer details.</span></div>
        <div className="form-grid">
          <Field label="Customer name *"><input autoFocus required maxLength={100} value={form.name} onChange={e=>set('name',e.target.value)} placeholder="e.g. Demo Customer"/></Field>
          <Field label="Contact number *"><input required type="tel" value={form.phone} onChange={e=>set('phone',e.target.value)} placeholder="0XX XXX XXXX"/></Field>
        </div>
        <div className="field"><span>Interested product *</span><div className="product-options">{PRODUCTS.map(p=><button type="button" key={p} className={'option '+(form.product===p?'selected':'')} aria-pressed={form.product===p} onClick={()=>set('product',p)}><ProductBadge product={p}/>{form.product===p&&<Check size={16}/>}</button>)}</div></div>
        <div className="form-grid">
          <Field label="Interest level"><select value={form.interest} onChange={e=>set('interest',e.target.value)}>{['Interested','Highly Interested','Need More Information'].map(v=><option key={v}>{v}</option>)}</select></Field>
          <Field label="Preferred callback"><select value={form.callback} onChange={e=>set('callback',e.target.value)}>{['Anytime','Morning','Afternoon','Evening'].map(v=><option key={v}>{v}</option>)}</select></Field>
        </div>
        <Field label="Notes (optional)"><textarea rows={3} maxLength={600} value={form.notes} onChange={e=>set('notes',e.target.value)} placeholder="What would the customer like to know?"/></Field>
        <label className="consent"><input type="checkbox" checked={form.consent} onChange={e=>set('consent',e.target.checked)} required/><span><strong>Customer agreed to receive a Tele-Sales callback.</strong><small>Record permission before submitting the referral.</small></span></label>
        {error&&<p className="error" role="alert">{error}</p>}
      </div>
      <div className="modal-footer"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" type="submit"><Plus size={17}/> Submit referral</button></div>
    </form>
  </Modal>;
}
function DetailModal({r,user,onClose,onUpdate}:{r:Referral;user:User;onClose:()=>void;onUpdate:(form:Parameters<typeof updateReferral>[3])=>void}){
  const [status,setStatus]=useState<Status>(r.status),[assignee,setAssignee]=useState(r.assignedTo??''),[note,setNote]=useState(''),[followup,setFollowup]=useState(r.followupAt?new Date(Date.parse(r.followupAt)-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16):''),[ref,setRef]=useState(r.saleReference??''),[optOut,setOptOut]=useState(false),[error,setError]=useState('');
  const editable=canUpdate(r,user);
  return <Modal title={r.id+' · '+r.name} subtitle="Referral details and activity history" onClose={onClose}>
    <div className="modal-body details">
      <div className="detail-head"><ProductBadge product={r.product}/><Badge status={r.status}/></div>
      <div className="detail-grid">{[['Contact number',r.phone],['Interest level',r.interest],['Callback preference',r.callback],['Created by',userName(r.createdBy)],['Assigned to',userName(r.assignedTo)],['Consent recorded',formatTime(r.consentAt)],['Created',formatDate(r.createdAt)],['Follow-up',r.followupAt?formatTime(r.followupAt):'Not scheduled'],['Sale reference',r.saleReference??'—']].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
      <div className="detail-notes"><small>Referral notes</small><p>{r.notes||'No notes recorded.'}</p></div>
      {editable&&<form id="update-referral" onSubmit={e=>{e.preventDefault();try{onUpdate({status,assignedTo:assignee||null,note,followupAt:followup?new Date(followup).toISOString():null,saleReference:ref,optOut:status==='Not Interested'&&optOut});}catch(e){setError((e as Error).message);}}}>
        <h3 className="section-heading">Update referral</h3>
        <div className="form-grid">{user.role==='Team Leader'&&<Field label="Assign Tele-Sales agent"><select value={assignee} onChange={e=>{setAssignee(e.target.value);if(status==='New Referral'&&e.target.value)setStatus('Assigned');}}><option value="">Unassigned</option>{SALE_AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
          <Field label="Status"><select aria-label="Referral status" value={status} onChange={e=>{setStatus(e.target.value as Status);setOptOut(false);}}>{nextStatuses(r,user).map(s=><option key={s}>{s}</option>)}</select></Field>
        </div>
        {status==='Follow-up'&&<Field label="Follow-up date and time (device time)"><input type="datetime-local" required value={followup} onChange={e=>setFollowup(e.target.value)}/></Field>}
        {status==='Converted'&&<Field label="Confirmed sale reference"><input required value={ref} onChange={e=>setRef(e.target.value)} placeholder="Confirmed enrollment or order reference"/></Field>}
        {status==='Not Interested'&&<label className="consent"><input type="checkbox" checked={optOut} onChange={e=>setOptOut(e.target.checked)}/><span>Customer requests no further sales calls.</span></label>}
        <Field label="Outcome note"><textarea rows={2} value={note} maxLength={600} onChange={e=>setNote(e.target.value)} placeholder="Add conversation outcome / assignment reason"/></Field>
        {error&&<p className="error" role="alert">{error}</p>}
      </form>}
      <h3 className="section-heading">Activity timeline</h3>
      <div className="timeline">{r.history.map((h,i)=><div key={h.at+i} className="timeline-item"><span className="timeline-dot"/><div><strong>{h.action}</strong><small>{userName(h.actor)} · {formatTime(h.at)}</small>{h.note&&<p>{h.note}</p>}</div></div>)}</div>
    </div>
    <div className="modal-footer"><button className="secondary" onClick={onClose}>Close</button>{editable&&<button className="primary" form="update-referral" type="submit"><Check size={17}/> Save changes</button>}</div>
  </Modal>;
}

export default function Home(){
  const [state,setState]=useState<State|null>(null),[user,setUser]=useState<User>(USERS[4]),[page,setPage]=useState<Page>('Overview'),[search,setSearch]=useState(''),[filter,setFilter]=useState('All statuses'),[product,setProduct]=useState('All products'),[newOpen,setNewOpen]=useState(false),[initialProduct,setInitialProduct]=useState<Product>('TeleHealth'),[selected,setSelected]=useState<string|null>(null),[toast,setToast]=useState(''),[mobile,setMobile]=useState(false),[notifications,setNotifications]=useState(false),[storageError,setStorageError]=useState(false);
  useEffect(()=>{try{const raw=localStorage.getItem(KEY),uid=localStorage.getItem(USER_KEY);const data=raw?JSON.parse(raw):null;if(data?.version===1&&Array.isArray(data.referrals)&&Array.isArray(data.optOut))setState(data);else setState(seedState());setUser(USERS.find(u=>u.id===uid)??USERS[4]);}catch{setState(seedState());setStorageError(true);}},[]);
  useEffect(()=>{if(!state)return;try{localStorage.setItem(KEY,JSON.stringify(state));localStorage.setItem(USER_KEY,user.id);}catch{setStorageError(true);}},[state,user]);
  useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t);},[toast]);
  const all=useMemo(()=>state?visibleReferrals(state,user):[],[state,user]);
  const m=metrics(all);
  const list=useMemo(()=>all.filter(r=>{
    if(page==='My referrals'&&!isManager(user)&&!(r.createdBy===user.id||r.assignedTo===user.id))return false;
    if(page==='Referral queue'&&isClosed(r.status))return false;
    if(page==='Follow-ups'&&r.status!=='Follow-up')return false;
    return (filter==='All statuses'||r.status===filter)&&(product==='All products'||r.product===product)&&[r.id,r.name,r.phone,r.product,userName(r.assignedTo)].some(x=>x.toLowerCase().includes(search.toLowerCase().trim()));
  }),[all,page,user,filter,product,search]);
  const pending=all.filter(r=>r.status==='Follow-up');
  const needsAssignment=all.filter(r=>r.status==='New Referral');
  const overdue=pending.filter(r=>r.followupAt&&Date.parse(r.followupAt)<=Date.now());
  const current=all.find(r=>r.id===selected);
  const go=(p:Page)=>{setPage(p);setSearch('');setFilter('All statuses');setProduct('All products');setMobile(false);};
  const roleChange=(id:string)=>{setUser(USERS.find(u=>u.id===id)??USERS[4]);go('Overview');setSelected(null);setNotifications(false);};
  const exportCSV=(rows:Referral[])=>{const blob=new Blob(['\ufeff',toCSV(rows)],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='rms-referrals.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setToast('CSV report exported.');};
  const table=(rows:Referral[],compact=false)=><div className="table-wrap"><table><thead><tr><th>Referral</th><th>Product</th><th>Status</th><th>Assigned to</th><th>{page==='Follow-ups'?'Follow-up':'Created'}</th><th><span className="sr-only">Details</span></th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><div className="customer"><div className="customer-avatar">{r.name.replace('Demo Customer ','').slice(0,2).toUpperCase()}</div><div><strong>{r.name}</strong><small>{r.id}{!compact?' · '+r.phone:''}</small></div></div></td><td><ProductBadge product={r.product}/></td><td><Badge status={r.status}/></td><td className="assignee">{r.assignedTo?userName(r.assignedTo).replace('Demo Agent • ',''):'Unassigned'}</td><td className="muted">{page==='Follow-ups'&&r.followupAt?formatTime(r.followupAt):formatDate(r.createdAt)}</td><td><button className="icon-btn open-row" aria-label={'View '+r.id} onClick={()=>setSelected(r.id)}><ChevronRight size={19}/></button></td></tr>)}</tbody></table>{rows.length===0&&<Empty title="No referrals found" description="Try changing the filters or create a new referral."/>}</div>;
  if(!state)return <div className="loading"><div className="brand-icon"><Link2/></div><p>Loading referral workspace…</p></div>;
  return <div className="app-shell">
    {mobile&&<button className="mobile-overlay" aria-label="Close menu" onClick={()=>setMobile(false)}/>}
    <aside className={'sidebar '+(mobile?'mobile-open':'')}>
      <div className="brand"><div className="brand-icon"><Link2 size={27} strokeWidth={2.5}/></div><div><strong>Referral<span>Hub</span></strong><small>TELE-SALES WORKSPACE</small></div></div>
      <div className="workspace-label"><span className="workspace-dot"/> Insurance referrals</div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.filter(n=>n.label!=='Reports'||isManager(user)).filter(n=>n.label!=='Referral queue'||user.role!=='Contact Center Agent').map(n=><button key={n.label} onClick={()=>go(n.label)} className={'nav-item '+(page===n.label?'active':'')}><n.icon size={19}/><span>{n.label==='My referrals'&&isManager(user)?'All referrals':n.label}</span>{n.label==='Follow-ups'&&pending.length>0&&<b className="nav-count">{pending.length}</b>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="assistant-card"><div className="assistant-icon"><ShieldCheck size={20}/></div><strong>Refer with confidence</strong><p>Use approved conversation guidance and customer consent.</p><button onClick={()=>go('Product guide')}>View product guide <ArrowRight size={15}/></button></div><div className="profile"><div className="avatar">{user.initials}</div><div><strong>{user.name}</strong><small>{user.role}</small></div></div><label className="role-select"><small>Demo role switch</small><select aria-label="Demo role switch" value={user.id} onChange={e=>roleChange(e.target.value)}>{USERS.map(u=><option key={u.id} value={u.id}>{u.role} · {u.id}</option>)}</select></label></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="breadcrumb"><button className="icon-btn menu-toggle" aria-label="Open menu" onClick={()=>setMobile(true)}><Menu/></button><span>Workspace</span><ChevronRight size={15}/><strong>{page==='My referrals'&&isManager(user)?'All referrals':page}</strong></div><div className="top-actions"><div className="demo-pill"><span/> Local demo</div><div className="notification-container"><button className="icon-btn bell" aria-label="Notifications" aria-expanded={notifications} onClick={()=>setNotifications(!notifications)}><Bell size={20}/>{needsAssignment.length+pending.length>0&&<i/>}</button>{notifications&&<div className="notification-panel"><h3>Attention needed</h3><p>{needsAssignment.length} new referrals · {overdue.length} overdue follow-ups</p>{needsAssignment.length>0&&user.role!=='Contact Center Agent'&&<button onClick={()=>{go('Referral queue');setFilter('New Referral');setNotifications(false);}}>Review new referrals <ChevronRight size={17}/></button>}<button onClick={()=>{go('Follow-ups');setNotifications(false);}}>Review follow-ups <ChevronRight size={17}/></button></div>}</div><div className="avatar top-avatar">{user.initials}</div></div></header>
      <div className="content">
        {storageError&&<div className="form-notice">Browser storage is unavailable. Changes may not persist when you refresh.</div>}
        <div className="page-intro"><div><div className="eyebrow"><span/> TELE-SALES · REFERRAL MANAGEMENT</div><h1>{page==='Overview'?'Referral overview':page==='My referrals'&&isManager(user)?'All referrals':page}</h1><p>{({Overview:'Track opportunities from first referral to successful sale.','My referrals':'Track the progress of referrals connected to your account.','Referral queue':'Assign and action incoming customer opportunities.','Follow-ups':'Keep callback commitments and never miss an opportunity.','Reports':'Measure referral performance and export your results.','Product guide':'Identify opportunities and refer customers with confidence.'})[page]}</p></div>{canCreate(user)&&<button className="primary new-btn" onClick={()=>{setInitialProduct('TeleHealth');setNewOpen(true);}}><Plus size={20}/> New referral</button>}</div>
        {page==='Overview'&&<>
          <div className="stats-grid">{[{label:'Total referrals',val:m.total,icon:Users,theme:'blue',sub:'Accessible referrals',link:'My referrals'},{label:'Active referrals',val:m.pending,icon:Activity,theme:'amber',sub:m.unassigned+' awaiting assignment',link:user.role==='Contact Center Agent'?'My referrals':'Referral queue'},{label:'Successful sales',val:m.converted,icon:CheckCircle2,theme:'green',sub:'Confirmed conversions',link:'My referrals'},{label:'Conversion rate',val:m.rate+'%',icon:TrendingUp,theme:'purple',sub:'Converted / total referrals',link:isManager(user)?'Reports':'My referrals'}].map(k=><button className="stat-card" key={k.label} onClick={()=>{go(k.link as Page);if(k.label==='Successful sales')setFilter('Converted');}}><div className="stat-head"><div className={'stat-icon '+k.theme}><k.icon size={21}/></div><ArrowUpRight size={17} className="muted"/></div><span>{k.label}</span><strong>{k.val}</strong><small>{k.sub}</small></button>)}</div>
          <div className="dashboard-grid">
            <section className="panel performance"><div className="panel-header"><div><h2>Product performance</h2><p>Referrals and confirmed sales by product</p></div><span className="soft-label">All time</span></div><div className="bar-chart">{PRODUCTS.map(p=>{const rows=all.filter(r=>r.product===p),a=rows.length,b=rows.filter(r=>r.status==='Converted').length;return <div className="bar-group" key={p}><div className="bar-label">{p}</div><div className="bar-pair"><div className="track"><div className="bar referral-bar" style={{width:100*a/Math.max(1,m.total)+'%'}}/></div><b>{a}</b><div className="track"><div className="bar sale-bar" style={{width:100*b/Math.max(1,m.total)+'%'}}/></div><b>{b}</b></div></div>})}</div><div className="legend"><span><i className="referral-bar"/>Referrals</span><span><i className="sale-bar"/>Converted</span></div></section>
            <section className="panel pipeline"><div className="panel-header"><div><h2>Referral pipeline</h2><p>Current status breakdown</p></div><Target size={20} className="muted"/></div><div className="pipeline-top"><div className="donut" style={{background:m.total?'conic-gradient(#14a973 0 '+m.converted/m.total*100+'%, #3074e9 '+m.converted/m.total*100+'% '+(m.converted+m.pending)/m.total*100+'%, #d5deea 0)':'#e9eef5'}}><div><strong>{m.total}</strong><small>Referrals</small></div></div><div className="pipeline-legend">{[{label:'Converted',val:m.converted,color:'#14a973'},{label:'In progress',val:m.pending,color:'#3074e9'},{label:'Closed / other',val:m.total-m.converted-m.pending,color:'#d5deea'}].map(x=><div key={x.label}><i style={{background:x.color}}/><span>{x.label}</span><b>{x.val}</b></div>)}</div></div><div className="pipeline-footer"><CalendarClock size={19}/><span><strong>{pending.length} scheduled follow-ups</strong><small>{overdue.length} currently overdue</small></span><button className="icon-btn" aria-label="Open follow-ups" onClick={()=>go('Follow-ups')}><ArrowRight size={18}/></button></div></section>
          </div>
          <section className="panel recent"><div className="panel-header"><div><h2>Recent referrals</h2><p>Latest customer opportunities</p></div><button className="text-button" onClick={()=>go(user.role==='Contact Center Agent'?'My referrals':'Referral queue')}>View referrals <ArrowRight size={16}/></button></div>{table(all.slice().sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,5),true)}</section>
        </>}
        {(['My referrals','Referral queue','Follow-ups'] as Page[]).includes(page)&&<section className="panel list-panel">
          <div className="panel-header"><div><h2>{page==='Referral queue'?'Open referral queue':page==='Follow-ups'?'Scheduled callbacks':isManager(user)?'All referral records':'Your referral records'}</h2><p>{list.length} matching referral{list.length!==1?'s':''}</p></div><button className="secondary" onClick={()=>exportCSV(list)}><ArrowDownToLine size={17}/> Export CSV</button></div>
          <div className="filters"><div className="search"><Search size={19}/><input aria-label="Search referrals" placeholder="Search name, number or reference..." value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="filter-select"><Filter size={16}/><select aria-label="Filter by status" value={filter} onChange={e=>setFilter(e.target.value)}><option>All statuses</option>{STATUSES.map(s=><option key={s}>{s}</option>)}</select></div><select aria-label="Filter by product" value={product} onChange={e=>setProduct(e.target.value)}><option>All products</option>{PRODUCTS.map(s=><option key={s}>{s}</option>)}</select></div>
          {table(list)}
        </section>}
        {page==='Reports'&&isManager(user)&&<><div className="stats-grid report-stats">{[{label:'Referrals',v:m.total},{label:'Conversions',v:m.converted},{label:'Open referrals',v:m.pending},{label:'Conversion rate',v:m.rate+'%'}].map(x=><div className="stat-card" key={x.label}><span>{x.label}</span><strong>{x.v}</strong></div>)}</div><section className="panel"><div className="panel-header"><div><h2>Referral creator performance</h2><p>All-time aggregate · converted means a confirmed sale</p></div><button className="secondary" onClick={()=>exportCSV(all)}><ArrowDownToLine size={17}/> Export CSV</button></div><div className="table-wrap"><table><thead><tr><th>Agent</th><th>Referrals</th><th>Converted</th><th>Active</th><th>Rate</th></tr></thead><tbody>{USERS.filter(u=>canCreate(u)).map(u=>{const x=metrics(all.filter(r=>r.createdBy===u.id));return <tr key={u.id}><td><strong>{u.name}</strong></td><td>{x.total}</td><td>{x.converted}</td><td>{x.pending}</td><td>{x.rate}%</td></tr>})}</tbody></table></div></section><section className="panel report-panel"><div className="panel-header"><div><h2>Tele-Sales agent performance</h2><p>Assigned workload and confirmed conversions</p></div></div><div className="table-wrap"><table><thead><tr><th>Agent</th><th>Assigned total</th><th>Active</th><th>Converted</th><th>Rate</th></tr></thead><tbody>{SALE_AGENTS.map(u=>{const x=metrics(all.filter(r=>r.assignedTo===u.id));return <tr key={u.id}><td><strong>{u.name}</strong></td><td>{x.total}</td><td>{x.pending}</td><td>{x.converted}</td><td>{x.rate}%</td></tr>})}</tbody></table></div></section></>}
        {page==='Product guide'&&<><div className="guide-banner"><div className="guide-icon"><Headphones size={28}/></div><div><h2>You identify the opportunity. Tele-Sales handles the details.</h2><p>Ask permission to arrange a callback. Do not promise coverage, premium amounts, claims or eligibility.</p></div></div><div className="guide-grid">{[{name:'TeleLife',title:'Life insurance interest',desc:'Customer asks about life protection or financial protection for family members.',script:'SLT offers TeleLife insurance services. Would you like our specialist Tele-Sales team to contact you to explain the current plans and terms?',color:'life'},{name:'TeleHealth',title:'Hospitalization insurance interest',desc:'Customer asks about financial support during hospitalization or health cover.',script:'SLT offers TeleHealth insurance services. May I arrange a callback from our specialist team to explain the available plans and conditions?',color:'health'}].map(g=><section className="panel guide-card" key={g.name}><ProductBadge product={g.name as Product}/><h2>{g.title}</h2><p>{g.desc}</p><div className="script"><small>Suggested demo script</small><p>“{g.script}”</p></div><p className="muted">Illustrative only. Use organization-approved scripts and current policy terms in production.</p>{canCreate(user)&&<button className="primary" onClick={()=>{setInitialProduct(g.name as Product);setNewOpen(true);}}><Plus size={17}/> Create a referral</button>}</section>)}</div><section className="panel guide-card"><h2>Before submitting a referral</h2><div className="checklist">{['Confirm the customer is interested in learning more.','Obtain clear consent for a follow-up sales call.','Record the correct contact number and preferred callback time.','Let a specialist explain policy terms and confirm eligibility.','Respect opt-out requests and avoid duplicate referrals.'].map(s=><div key={s}><CheckCircle2 size={19}/>{s}</div>)}</div></section></>}
        <footer className="footer"><span>ReferralHub · Tele-Sales RMS</span><span>Demo workspace · Fictional records only</span></footer>
      </div>
    </main>
    {newOpen&&<NewModal initialProduct={initialProduct} onClose={()=>setNewOpen(false)} onSubmit={form=>{setState(createReferral(state,user,form));setNewOpen(false);setToast('Referral submitted successfully.');go('My referrals');}}/>}
    {current&&<DetailModal key={current.id+current.updatedAt} r={current} user={user} onClose={()=>setSelected(null)} onUpdate={form=>{setState(updateReferral(state,user,current.id,form));setSelected(null);setToast('Referral updated successfully.');}}/>}
    {toast&&<div className="toast" role="status"><CheckCircle2 size={21}/>{toast}<button className="icon-btn" aria-label="Dismiss notification" onClick={()=>setToast('')}><X size={17}/></button></div>}
  </div>;
}
