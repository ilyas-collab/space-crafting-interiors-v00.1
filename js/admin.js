console.log('admin.js loaded v20-scoped-orders');
import { db, auth } from "./firebase.js";

import {
    doc,
    getDoc as firestoreGetDoc,
    setDoc as firestoreSetDoc,
    updateDoc as firestoreUpdateDoc,
    deleteDoc as firestoreDeleteDoc,
    collection,
    getDocs as firestoreGetDocs,
    query,
    where,
    addDoc as firestoreAddDoc,
    deleteField
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";
import { signOut as firebaseSignOut, sendPasswordResetEmail as firebaseSendPasswordResetEmail, updateProfile as firebaseUpdateProfile, updateEmail as firebaseUpdateEmail } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";

// One quiet progress rail covers every Firebase read/write/auth request.
let pendingFirebaseTasks=0;
let firebaseProgressTimer=0;
function trackFirebaseTask(task,args){
    pendingFirebaseTasks++;
    if(!firebaseProgressTimer){
        firebaseProgressTimer=setTimeout(()=>{
            firebaseProgressTimer=0;
            if(pendingFirebaseTasks)document.getElementById('appProgress')?.classList.add('is-active');
        },140);
    }
    let result;
    try{result=task(...args)}catch(error){finishFirebaseTask();throw error}
    return Promise.resolve(result).finally(finishFirebaseTask);
}
function finishFirebaseTask(){
    pendingFirebaseTasks=Math.max(0,pendingFirebaseTasks-1);
    if(!pendingFirebaseTasks){
        if(firebaseProgressTimer){clearTimeout(firebaseProgressTimer);firebaseProgressTimer=0;}
        document.getElementById('appProgress')?.classList.remove('is-active');
    }
}
const getDoc=(...args)=>trackFirebaseTask(firestoreGetDoc,args);
const getDocs=(...args)=>trackFirebaseTask(firestoreGetDocs,args);
const setDoc=(...args)=>trackFirebaseTask(firestoreSetDoc,args);
const updateDoc=(...args)=>trackFirebaseTask(firestoreUpdateDoc,args);
const deleteDoc=(...args)=>trackFirebaseTask(firestoreDeleteDoc,args);
const addDoc=(...args)=>trackFirebaseTask(firestoreAddDoc,args);
const signOut=(...args)=>trackFirebaseTask(firebaseSignOut,args);
const sendPasswordResetEmail=(...args)=>trackFirebaseTask(firebaseSendPasswordResetEmail,args);
const updateProfile=(...args)=>trackFirebaseTask(firebaseUpdateProfile,args);
const updateEmail=(...args)=>trackFirebaseTask(firebaseUpdateEmail,args);
async function callStaffApi(action,payload){
    const user=auth.currentUser;
    if(!user)throw new Error('Please sign in again.');
    const token=await trackFirebaseTask(()=>user.getIdToken(),[]);
    const response=await trackFirebaseTask(()=>fetch(`/api/staff/${action}`,{
        method:'POST',
        headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`},
        body:JSON.stringify(payload)
    }),[]);
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||'Server could not complete the request.');
    return result;
}
const callCreateStaff=payload=>callStaffApi('create',payload);
const callUpdateStaff=payload=>callStaffApi('update',payload);
const callRemoveStaff=payload=>callStaffApi('remove',payload);
// TEAM ACCESS
window.businessSettings={name:'Space Crafting Interiors',currency:'GBP'};
window.invoiceSettings={footer:'Thank you for choosing Space Crafting Interiors.',terms:''};
window.currentProfile=null;
async function loadCurrentProfile(){const user=auth.currentUser;if(!user)return null;const snap=await getDoc(doc(db,'users',user.uid));if(!snap.exists())return null;const profile={uid:user.uid,email:user.email||'',...snap.data()};window.currentProfile=profile;return profile;}
function normalizeStaffRole(profile){
  const raw=String(profile?.role||'user').trim().toLowerCase();
  // Existing "manager" profiles represented Team Leaders before the hierarchy was introduced.
  if(raw==='manager'&&Number(profile?.hierarchyVersion||0)<2)return 'team_leader';
  const aliases={administrator:'admin',admin:'admin',owner:'admin',manager:'manager','team_leader':'team_leader','team leader':'team_leader',sales:'sales','sales representative':'sales',viewer:'viewer',user:'user','team member':'user',member:'user'};
  return aliases[raw]||raw||'user';
}
function userRole(){return normalizeStaffRole(window.currentProfile);}
function isAdmin(){return userRole()==='admin'&&window.currentProfile?.active!==false;}
function isManager(){return ['admin','manager','team_leader'].includes(userRole())&&window.currentProfile?.active!==false;}
function canViewAllOrders(){return isManager();}
function canAssignOrders(){return isManager();}
function currentActor(){return {uid:currentUid(),name:window.currentProfile?.name||auth.currentUser?.email||'Member',role:userRole()};}
async function writeAudit(action,orderId='',details={}){try{const a=currentActor(),teamId=userRole()==='manager'?a.uid:(window.currentProfile?.managerUid||window.currentProfile?.teamId||window.currentProfile?.leaderUid||a.uid),leaderUid=userRole()==='team_leader'?a.uid:(window.currentProfile?.leaderUid||a.uid);await addDoc(collection(db,'auditLogs'),{action,orderId:String(orderId||''),details,actorUid:a.uid,actorName:a.name,actorRole:a.role,teamId,managerUid:teamId,leaderUid,at:new Date().toISOString()});}catch(e){console.warn('Audit log failed',e);}}
function currentUid(){return auth.currentUser?.uid||'';}
function removeModalWithAnimation(element,onRemoved=()=>{}){
    if(!element?.isConnected){onRemoved();return;}
    const finish=()=>{if(!element.isConnected)return;element.remove();onRemoved();};
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){finish();return;}
    element.classList.add('is-closing');
    element.addEventListener('animationend',event=>{if(event.target===element)finish();},{once:true});
    window.setTimeout(finish,260);
}
async function customerRecordId(ownerUid,phone){
    const normalized=String(phone||'').replace(/\D/g,'');
    const bytes=new TextEncoder().encode(`${ownerUid}:${normalized}`);
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return `${ownerUid}_${Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}`;
}
function applyRoleUI_legacy(){const admin=isAdmin(),manager=isManager();document.querySelectorAll('[data-admin-only]').forEach(el=>el.hidden=!admin);document.querySelectorAll('[data-manager-only]').forEach(el=>el.hidden=!manager);const name=window.currentProfile?.name||(auth.currentUser?.email||'').split('@')[0]||'Member';const labels={admin:'Administrator',manager:'Manager',sales:'Sales',viewer:'Viewer',user:'Member'};const role=labels[userRole()]||'Member';document.querySelectorAll('.profile-info h4,.navbar-user strong').forEach(el=>el.textContent=name);document.querySelectorAll('.profile-info p,.navbar-user small').forEach(el=>el.textContent=role);document.querySelectorAll('.avatar,.mini-avatar').forEach(el=>{const p=name.trim().split(/\s+/);el.textContent=(p[0]?.[0]||'T')+(p.length>1?p[p.length-1][0]:'');});}

function applyRoleUI(){
    const admin=isAdmin(), leader=isManager();
    const dashboard=document.getElementById('dashboardPage');
    dashboard?.querySelectorAll('.stats > .card').forEach(card=>{
        if(!card.querySelector('#deliveredOrders,#totalOrders,#cancelledOrders')) card.remove();
    });
    document.querySelectorAll('[data-admin-only]').forEach(el=>el.hidden=!admin);
    document.querySelectorAll('[data-manager-only]').forEach(el=>el.hidden=!leader);
    if(admin){
        document.getElementById('teamPage')?.removeAttribute('hidden');
        document.querySelector('.menu a[data-page="team"]')?.closest('li')?.removeAttribute('hidden');
    }
    const name=window.currentProfile?.name||(auth.currentUser?.email||'').split('@')[0]||'Member';
    const labels={admin:'Administrator',manager:'Manager',team_leader:'Team Leader',sales:'Sales',viewer:'Viewer',user:'Member'};
    const role=labels[userRole()]||'Member';
    document.querySelectorAll('.profile-info h4,.navbar-user strong').forEach(el=>el.textContent=name);
    document.querySelectorAll('.profile-info p,.navbar-user small').forEach(el=>el.textContent=role);
    document.querySelectorAll('.avatar,.mini-avatar').forEach(el=>{const parts=name.trim().split(/\s+/);el.textContent=(parts[0]?.[0]||'T')+(parts.length>1?parts[parts.length-1][0]:'');});
    document.body.classList.remove('role-pending');
}

const STATUS_SEQUENCE = ['Pending','Delivered','Cancelled'];
function normalizeOrderStatus(status){const value=!status||status==='Open'?'Pending':status;return STATUS_SEQUENCE.includes(value)?value:'Pending';}

function getCancellationReason(order){
    return String(order?.cancellationReason || order?.cancelReason || '').trim();
}
function getRescheduleReason(order){
    return String(order?.rescheduleReason || order?.rescheduledReason || '').trim();
}
function getStatusReason(order, status){
    return status === 'Cancelled' ? getCancellationReason(order) : status === 'Rescheduled' ? getRescheduleReason(order) : '';
}

function isCancelled(status){ return status === 'Cancelled'; }
function isRescheduled(status){ return status === 'Rescheduled'; }

function syncStatusSelect(select, reasonWrap, reasonInput, value, reason='', rescheduleDate=''){
    if(select){
        select.innerHTML = STATUS_SEQUENCE.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        select.value = STATUS_SEQUENCE.includes(normalizeOrderStatus(value)) ? normalizeOrderStatus(value) : 'Pending';
    }
    if(reasonInput) reasonInput.value = reason || '';
    const dateWrap=reasonWrap?.querySelector('.reschedule-date-wrap');
    const dateInput=reasonWrap?.querySelector('input[type=\"date\"]');
    if(dateInput) dateInput.value = rescheduleDate || '';
    if(reasonWrap){
        const activeStatus=select?.value;
        reasonWrap.hidden = !(isCancelled(activeStatus) || isRescheduled(activeStatus));
        const label=reasonWrap.querySelector('label');
        if(label) label.textContent=isRescheduled(activeStatus) ? 'Reason of Rescheduling' : 'Reason of Cancellation';
        if(reasonInput) reasonInput.placeholder=isRescheduled(activeStatus) ? 'Enter reason for rescheduling...' : 'Enter reason of cancellation...';
        if(dateWrap) dateWrap.hidden=!isRescheduled(activeStatus);
    }
}

function bindCancellationToggle(selectId, wrapId, inputId){
    const select=document.getElementById(selectId), wrap=document.getElementById(wrapId), input=document.getElementById(inputId);
    if(!select || !wrap) return;
    const toggle=()=>{
        const active = isCancelled(select.value) || isRescheduled(select.value);
        wrap.hidden=!active;
        const label=wrap.querySelector('label');
        if(label) label.textContent=isRescheduled(select.value) ? 'Reason of Rescheduling' : 'Reason of Cancellation';
        if(input) input.placeholder=isRescheduled(select.value) ? 'Enter reason for rescheduling...' : 'Enter reason of cancellation...';
        const dateWrap=wrap.querySelector('.reschedule-date-wrap');
        const dateInput=wrap.querySelector('input[type=\"date\"]');
        if(dateWrap) dateWrap.hidden=!isRescheduled(select.value);
        if(!isRescheduled(select.value) && dateInput) dateInput.value='';
        if(active) input?.focus(); else if(input) input.value='';
    };
    select.addEventListener('change',toggle); toggle();
}

// Elements
const createOrderBtn = document.getElementById("createOrderBtn");
const createOrderMessage = document.getElementById("createOrderMessage");

function updateHeaderClock(){
    const target = document.querySelector('#navbarDateTime span');
    if(target) target.textContent = formatDateTimeValue(new Date(), {weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true,timeZoneName:'short'});
}
updateHeaderClock();
setInterval(updateHeaderClock, 60000);

// Utility: generate order ID
function generateOrderID(){
    const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const random=new Uint8Array(7);
    crypto.getRandomValues(random);
    const suffix=Array.from(random,value=>alphabet[value%alphabet.length]).join('');
    return `SC-${Date.now().toString(36).toUpperCase()}-${suffix}`;
}

function escapeHtml(value = ''){
    return String(value).replace(/[&<>'"]/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' })[char]);
}

function formatLocaleOptions(){
    const profile=window.currentProfile||{};
    const options={};
    if(profile.timeZone&&profile.timeZone!=='system')options.timeZone=profile.timeZone;
    return {locale:profile.dateFormat==='dmy'?'en-GB':profile.dateFormat==='mdy'?'en-US':profile.dateFormat==='ymd'?'sv-SE':undefined,options};
}
function formatDateValue(value, extraOptions={}){
    if(!value)return 'Not set';
    const dateOnly=typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value);
    const date=new Date(dateOnly?`${value}T12:00:00Z`:value);
    if(Number.isNaN(date.getTime()))return String(value);
    const {locale,options}=formatLocaleOptions();
    if(dateOnly)options.timeZone='UTC';
    try{return date.toLocaleDateString(locale,{...options,...extraOptions});}
    catch{return date.toLocaleDateString(undefined,extraOptions);}
}
function formatDateTimeValue(value, extraOptions={}){
    const date=new Date(value);
    if(Number.isNaN(date.getTime()))return 'Unknown time';
    const {locale,options}=formatLocaleOptions();
    try{return date.toLocaleString(locale,{...options,...extraOptions});}
    catch{return date.toLocaleString(undefined,extraOptions);}
}
function dateKeyInAppZone(value){
    if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
    const date=new Date(value||'');
    if(Number.isNaN(date.getTime()))return '';
    const {options}=formatLocaleOptions();
    try{
        const parts=new Intl.DateTimeFormat('en-CA',{...options,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
        const part=Object.fromEntries(parts.filter(item=>item.type!=='literal').map(item=>[item.type,item.value]));
        return `${part.year}-${part.month}-${part.day}`;
    }catch{return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
}
function formatOrderDateTime(value){
    const date=new Date(value||0);
    if(Number.isNaN(date.getTime())||date.getTime()===0)return {date:'Not set',time:'-',full:'Not set'};
    const {locale,options}=formatLocaleOptions();
    try{return {date:date.toLocaleDateString(locale,options),time:date.toLocaleTimeString(locale,{...options,hour:'numeric',minute:'2-digit',hour12:true}),full:date.toLocaleString(locale,{...options,hour:'numeric',minute:'2-digit',hour12:true})};}
    catch{return {date:date.toLocaleDateString(),time:date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',hour12:true}),full:date.toLocaleString(undefined,{hour:'numeric',minute:'2-digit',hour12:true})};}
}
function formatClockTime(value){
    const raw=String(value||'').trim();
    const match=raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if(!match)return raw;
    const hour=Number(match[1]);
    if(hour>23||Number(match[2])>59)return raw;
    return `${hour%12||12}:${match[2]} ${hour<12?'AM':'PM'}`;
}
function formatAmount(amount){
    const value=Number(amount);
    if(!Number.isFinite(value))return '-';
    const currency=window.businessSettings?.currency||'GBP';
    try{return new Intl.NumberFormat(undefined,{style:'currency',currency,minimumFractionDigits:0,maximumFractionDigits:2}).format(value);}
    catch{return `£${value.toLocaleString(undefined,{minimumFractionDigits:0,maximumFractionDigits:2})}`;}
}
function businessCurrencySymbol(){
    const currency=window.businessSettings?.currency||'GBP';
    try{return new Intl.NumberFormat(undefined,{style:'currency',currency}).formatToParts(0).find(part=>part.type==='currency')?.value||currency;}
    catch{return '£';}
}
window.getBusinessCurrencySymbol=businessCurrencySymbol;
function applyCurrencyDisplay(){
    const symbol=businessCurrencySymbol();
    const labels={totalAmount:`Price / Total Amount (${symbol})`,paidAmount:`Paid Amount (${symbol})`,editAmount:`Price / Total Amount (${symbol})`,editPaidAmount:`Paid Amount (${symbol})`,productCost:`Cost Price (${symbol})`,productPrice:`Selling Price (${symbol})`};
    Object.entries(labels).forEach(([id,text])=>{const label=document.querySelector(`label[for="${id}"]`);if(label)label.textContent=text;});
    const amountInput=document.getElementById('totalAmount');if(amountInput)amountInput.placeholder=`Amount in ${symbol}`;
    const paidInput=document.getElementById('paidAmount');if(paidInput)paidInput.placeholder=`Amount already paid (${symbol})`;
    const itemsTotal=document.getElementById('orderItemsTotal');if(itemsTotal&&!document.getElementById('orderItemsList')?.textContent.trim())itemsTotal.textContent=formatAmount(0);
}
window.formatBusinessAmount=formatAmount;

function applyOrderDefaults(){
    const defaults=window.currentProfile?.orderDefaults||{};
    const payment=document.getElementById('paymentMethod');
    const status=document.getElementById('orderStatus');
    if(payment&&[...payment.options].some(option=>option.value===defaults.paymentMethod))payment.value=defaults.paymentMethod;
    const defaultStatus=normalizeOrderStatus(defaults.status||'Pending');
    if(status&&[...status.options].some(option=>option.value===defaultStatus)){status.value=defaultStatus;status.dispatchEvent(new Event('change',{bubbles:true}));}
}

function normalizePaidAmount(order){ return Math.max(0, Number(order?.paidAmount) || 0); }
function getPaymentSummary(order){
    const total=Math.max(0,Number(order?.totalAmount)||0);
    if(order?.paymentStatus==='Refunded')return {total,paid:normalizePaidAmount(order),balance:0,status:'Refunded'};
    if(normalizeOrderStatus(order?.status)==='Delivered')return {total,paid:total,balance:0,status:'Paid'};
    const paid=Math.min(total,normalizePaidAmount(order));
    return {total,paid,balance:Math.max(0,total-paid),status:derivePaymentStatus(total,paid,order?.paymentStatus)};
}
function calculateBalance(order){ return getPaymentSummary(order).balance; }
function derivePaymentStatus(total, paid, selected){
    const t=Math.max(0,Number(total)||0), p=Math.max(0,Number(paid)||0);
    if(selected === 'Refunded') return 'Refunded';
    if(t>0 && p>=t) return 'Paid';
    if(p>0) return 'Partially Paid';
    return 'Unpaid';
}
function createInitialHistory(status, reason=''){ return [{status:normalizeOrderStatus(status), at:new Date().toISOString(), reason:reason||'', actorUid:currentUid(), actorName:window.currentProfile?.name||auth.currentUser?.email||'Staff'}]; }
function appendStatusHistory(history, status, reason=''){
    const safe=Array.isArray(history)?history.slice():[];
    safe.push({status, at:new Date().toISOString(), reason:reason||'', actorUid:currentUid(), actorName:window.currentProfile?.name||auth.currentUser?.email||'Staff'});
    return safe.slice(-30);
}
function formatHistoryDate(value){ return formatDateTimeValue(value,{dateStyle:'medium',timeStyle:'short',hour12:true}); }
function isOverdue(order){
    if(!order || ['Delivered','Cancelled'].includes(order.status)) return false;
    const raw=order.expectedDeliveryDateTime; if(!raw) return false;
    const d=new Date(raw); if(Number.isNaN(d.getTime()))return false;
    if(typeof raw==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw))d.setHours(23,59,59,999);
    return d.getTime()<Date.now();
}
function dateKey(value){ return dateKeyInAppZone(value); }
function isSameDay(value, target){ return dateKey(value)===dateKey(target); }
function isThisWeek(value){ const key=dateKeyInAppZone(value),today=dateKeyInAppZone(new Date());if(!key||!today)return false;const [y,m,d]=today.split('-').map(Number),start=new Date(Date.UTC(y,m-1,d,12)),day=(start.getUTCDay()+6)%7;start.setUTCDate(start.getUTCDate()-day);const valueDate=new Date(`${key}T12:00:00Z`);return valueDate>=start&&valueDate<new Date(start.getTime()+7*86400000); }

function setDefaultOrderDates(){
    const bookingInput = document.getElementById('bookingDateTime');
    const deliveryInput = document.getElementById('expectedDeliveryDateTime');
    const now = new Date();
    if(bookingInput && !bookingInput.value){
        bookingInput.value = toDateTimeLocal(now);
    }
    if(deliveryInput && !deliveryInput.value){
        const expectedDate = new Date(now);
        expectedDate.setDate(expectedDate.getDate() + 7);
        deliveryInput.value = toDateTimeLocal(expectedDate);
    }
}

async function getOrderRecord(orderId){
    const id=String(orderId||'').trim().toUpperCase();
    if(!id) return null;
    const privateSnap=await getDoc(doc(db,'orders',id));
    if(privateSnap.exists()) return {id, ...privateSnap.data(), _source:'orders'};
    const publicSnap=await getDoc(doc(db,'publicOrders',id));
    if(publicSnap.exists()) return {id, ...publicSnap.data(), _source:'publicOrders'};
    return null;
}

async function updateOrderRecords(orderId, data, sourceHint=''){
    const id=String(orderId||'').trim().toUpperCase();
    const privateSnap=await getDoc(doc(db,'orders',id));
    if(privateSnap.exists()){
        await updateDoc(doc(db,'orders',id),data);
        return 'orders';
    }

    // Legacy orders may exist only in publicOrders. Admin/manager can still
    // update them so historical records remain usable.
    const publicSnap=await getDoc(doc(db,'publicOrders',id));
    if(publicSnap.exists()){
        await updateDoc(doc(db,'publicOrders',id),data);
        return 'publicOrders';
    }
    throw new Error('Order not found');
}

// Move an order to the recoverable recycle bin.
async function deleteOrderEverywhere(orderId){
    if(!isAdmin())throw new Error('Only an Administrator can delete orders.');
    const id=String(orderId||'').trim().toUpperCase();
    if(!id) throw new Error('Invalid order ID');

    const privateRef=doc(db,'orders',id);
    const privateSnap=await getDoc(privateRef);
    let deletedRecord=null;
    if(privateSnap.exists()){
        deletedRecord=privateSnap.data();
        await updateDoc(privateRef,{deleted:true,deletedAt:new Date().toISOString(),deletedBy:currentUid(),deletedByName:currentActor().name});
    }
    if(isAdmin()||userRole()==='manager'){
        const legacyRef=doc(db,'publicOrders',id);
        const legacySnap=await getDoc(legacyRef);
        if(legacySnap.exists()){
            deletedRecord=deletedRecord||legacySnap.data();
            await updateDoc(legacyRef,{deleted:true,deletedAt:new Date().toISOString(),deletedBy:currentUid(),deletedByName:currentActor().name});
        }
    }
    if(!deletedRecord)throw new Error('Order not found');
    await writeAudit('Order moved to Recycle Bin',id,{customer:deletedRecord.customer||''});

    // Also clear matching records from legacy browser storage used by older
    // builds, if any are still present on this browser.
    const legacyKeys=['comfortFurnitureOrders','comfort_furniture_orders','cf_orders','ordersData','orders'];
    for(const key of legacyKeys){
        try{
            const raw=localStorage.getItem(key);
            if(!raw) continue;
            const parsed=JSON.parse(raw);
        if(Array.isArray(parsed))localStorage.setItem(key,JSON.stringify(parsed.filter(item=>String(item?.trackingID||item?.trackingId||item?.id||'').trim().toUpperCase()!==id)));
        else if(parsed&&typeof parsed==='object'){
            const copy={...parsed};
            for(const itemId of Object.keys(copy)){const item=copy[itemId]||{};if(String(item.trackingID||item.trackingId||item.id||itemId).trim().toUpperCase()===id)delete copy[itemId];}
            localStorage.setItem(key,JSON.stringify(copy));
        }
        }catch(e){ console.warn('Legacy local order cleanup skipped:',key,e); }
    }

    return id;
}


let draftOrderItems=[];
let orderProductCatalogue=[];
function orderItemsTotal(){return draftOrderItems.reduce((sum,p)=>sum+(Number(p.price)||0)*(Number(p.quantity)||1),0)}
function renderOrderItems(){
 const list=document.getElementById('orderItemsList'), total=document.getElementById('orderItemsTotal'); if(!list)return;
 if(!draftOrderItems.length){list.innerHTML='<div style="padding:12px;text-align:center;color:var(--muted);font-size:12px">No products added yet. You can still enter a manual total below.</div>'}
 else list.innerHTML=draftOrderItems.map((p,i)=>`<div class="order-item-row" style="display:grid;grid-template-columns:minmax(0,1fr) 90px 110px 36px;gap:8px;align-items:center;margin-bottom:8px"><div><strong style="font-size:12px">${escapeHtml(p.name||p.sku||'Product')}</strong><small style="display:block;color:var(--muted)">${escapeHtml(p.sku||'')} · ${formatAmount(p.price)}</small></div><input type="number" min="1" step="1" value="${escapeHtml(p.quantity||1)}" data-item-qty="${i}" style="height:38px;width:100%;padding:0 9px;border-radius:9px;border:1px solid var(--border);background:var(--bg-main);color:var(--text)"><strong data-item-total>${formatAmount((Number(p.price)||0)*(Number(p.quantity)||1))}</strong><button type="button" class="btn" data-item-remove="${i}" style="width:36px;height:36px;padding:0;background:#7F1D1D"><i class="fa-solid fa-xmark"></i></button></div>`).join('');
 list.querySelectorAll('[data-item-qty]').forEach(el=>el.addEventListener('input',()=>{const item=draftOrderItems[Number(el.dataset.itemQty)];if(!item)return;item.quantity=Math.max(1,Number(el.value)||1);const row=el.closest('.order-item-row');if(row)row.querySelector('[data-item-total]').textContent=formatAmount((Number(item.price)||0)*item.quantity);syncBuilderTotal();if(total)total.textContent=formatAmount(orderItemsTotal());}));
 list.querySelectorAll('[data-item-remove]').forEach(el=>el.addEventListener('click',()=>{draftOrderItems.splice(Number(el.dataset.itemRemove),1);renderOrderItems();syncBuilderTotal()}));
 if(total) total.textContent=formatAmount(orderItemsTotal());
}
function syncBuilderTotal(){const amount=document.getElementById('totalAmount');if(draftOrderItems.length&&amount){amount.value=orderItemsTotal().toFixed(2);amount.readOnly=true;amount.title='Calculated from order items';}else if(amount){amount.readOnly=false;amount.title='';}}
async function setupOrderItemsBuilder(){
 const add=document.getElementById('addOrderItemBtn'); if(!add||add.dataset.bound)return; add.dataset.bound='1';
 try{const snap=await getDocs(collection(db,'products'));orderProductCatalogue=[];snap.forEach(d=>{const p=d.data()||{};if(p.active!==false)orderProductCatalogue.push({id:d.id,...p})});}catch(e){console.warn('Product catalogue unavailable',e)}
 add.addEventListener('click',async()=>{if(!orderProductCatalogue.length){showAdminToast('No active products found. Add products in Products first.','error');return}const modal=document.createElement('div');modal.className='quick-order-modal-backdrop';modal.innerHTML=`<div class="quick-order-modal" style="max-width:460px"><div class="quick-order-modal-header"><h2><i class="fa-solid fa-box"></i> Add Product</h2><button class="quick-order-close" type="button"><i class="fa-solid fa-xmark"></i></button></div><div class="team-field"><label>Product</label><select id="pickProduct" style="width:100%;height:44px;border-radius:10px;border:1px solid var(--border);background:var(--bg-main);color:var(--text);padding:0 10px">${orderProductCatalogue.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.sku||'')} - ${escapeHtml(p.name||'')} · ${formatAmount(p.sellingPrice)}</option>`).join('')}</select></div><div class="team-field"><label>Quantity</label><input id="pickQty" type="number" min="1" value="1"></div><button id="confirmAddProduct" class="btn" type="button"><i class="fa-solid fa-plus"></i> Add to Order</button></div>`;document.body.appendChild(modal);const close=()=>removeModalWithAnimation(modal);modal.querySelector('.quick-order-close').onclick=close;modal.onclick=e=>{if(e.target===modal)close()};modal.querySelector('#confirmAddProduct').onclick=()=>{const p=orderProductCatalogue.find(x=>x.id===modal.querySelector('#pickProduct').value);const q=Math.max(1,Number(modal.querySelector('#pickQty').value)||1);if(!p)return;const existing=draftOrderItems.find(x=>x.productId===p.id);if(existing)existing.quantity+=q;else draftOrderItems.push({productId:p.id,sku:p.sku||'',name:p.name||'',price:Number(p.sellingPrice)||0,quantity:q});close();renderOrderItems();syncBuilderTotal()};});
 renderOrderItems();
}

async function adjustInventoryForOrder(order, direction= -1){
    const items=Array.isArray(order?.products)?order.products:[];
    if(!items.length) return;
    try{
        const snap=await getDocs(collection(db,'products'));
        const catalogue={}; snap.forEach(d=>catalogue[d.id]={id:d.id,...d.data()});
        for(const item of items){
            const product=catalogue[item.productId]; if(!product) continue;
            const qty=Math.max(1,Number(item.quantity)||1);
            const next=Math.max(0,(Number(product.stock)||0)+(direction*qty));
            await updateDoc(doc(db,'products',product.id),{stock:next,updatedAt:new Date().toISOString()});
        }
    }catch(e){console.warn('Inventory adjustment skipped:',e);}
}

async function upsertCustomerFromOrder(order){
    const ownerQuery=isAdmin()?getDocs(collection(db,'customers')):userRole()==='manager'?getDocs(query(collection(db,'customers'),where('teamId','==',order.teamId))):getDocs(query(collection(db,'customers'),where('createdBy','==',currentUid())));
    const snapshot=await ownerQuery;
    const normalizedPhone=String(order.phone||'').replace(/\D/g,'');
    let existing=null;
    snapshot.forEach(item=>{
        const data=item.data()||{};
        if(!existing&&String(data.phone||'').replace(/\D/g,'')===normalizedPhone) existing={id:item.id,...data};
    });
    const fields={name:order.customer,phone:order.phone,email:order.email||'',address:order.address||'',updatedAt:new Date().toISOString()};
    if(existing)return existing.id;
    const customerId=await customerRecordId(currentUid(),normalizedPhone);
    const customerRef=doc(db,'customers',customerId);
    // A read of a deterministic, not-yet-created document is denied by scoped
    // customer read rules for staff. The owner query above already checks for
    // an existing customer, so write the new record directly.
    await setDoc(customerRef,{...fields,teamId:order.teamId,managerUid:order.teamId,leaderUid:window.currentProfile?.leaderUid||currentUid(),createdBy:currentUid(),createdAt:new Date().toISOString()});
    return customerId;
}

let orderCreationInProgress=false;
// Create Order
if (createOrderBtn) createOrderBtn.addEventListener('click', async () => {
    if(orderCreationInProgress) return;
    let orderSaveStep='preparing order';
    let customerLinkFailed=false;
    try{
        const customer = document.getElementById('customerName')?.value.trim() || '';
        const phone = document.getElementById('phone')?.value.trim() || '';
        const floorNumber = document.getElementById('floorNumber')?.value.trim() || '';
        const productDetails = document.getElementById('productDetails')?.value.trim() || '';
        const email = document.getElementById('customerEmail')?.value.trim().toLowerCase() || '';
        const address = document.getElementById('address')?.value.trim() || '';
        const postcode = document.getElementById('postcode')?.value.trim().toUpperCase() || '';
        const notes = document.getElementById('notes')?.value.trim() || '';
        const status = document.getElementById('orderStatus')?.value || 'Pending';
        const statusReason = document.getElementById('createCancellationReason')?.value.trim() || '';
        const rescheduleDate = document.getElementById('createRescheduleDate')?.value || '';
        if(status === 'Rescheduled' && !statusReason){ showAdminToast('Please enter the reason for rescheduling.','error'); return; }
        if(status === 'Rescheduled' && !rescheduleDate){ showAdminToast('Please select the new delivery date.','error'); return; }
        const bookingDateTime = document.getElementById('bookingDateTime')?.value || new Date().toISOString();
        let expectedDeliveryDateTime = document.getElementById('expectedDeliveryDateTime')?.value || '';
        if(status === 'Rescheduled' && rescheduleDate) expectedDeliveryDateTime = rescheduleDate;
        const expectedDeliveryTime = document.getElementById('expectedDeliveryTime')?.value.trim() || '';
        const paymentMethod = document.getElementById('paymentMethod')?.value || 'Cash on Delivery';
        const totalAmount = document.getElementById('totalAmount')?.value || '';
        const requestedPaymentStatus = document.getElementById('paymentStatus')?.value || 'Unpaid';
        const rawPaidAmount = document.getElementById('paidAmount')?.value || 0;
        const paidAmount = requestedPaymentStatus === 'Paid' && !Number(rawPaidAmount) ? (Number(totalAmount)||0) : rawPaidAmount;
        const paymentStatus = derivePaymentStatus(totalAmount, paidAmount, requestedPaymentStatus);

        if(!customer || !phone || !address || !expectedDeliveryDateTime || totalAmount==='' || !Number.isFinite(Number(totalAmount)) || Number(totalAmount)<0 || (!productDetails && draftOrderItems.length===0)){
            showAdminToast('Please enter customer details, delivery date, product details and total price.','error');
            const firstMissing=[['customerName',customer],['phone',phone],['address',address],['expectedDeliveryDateTime',expectedDeliveryDateTime],['productDetails',productDetails||draftOrderItems.length],['totalAmount',totalAmount!==''&&Number.isFinite(Number(totalAmount))&&Number(totalAmount)>=0]] .find(([,value])=>!value)?.[0];
            const field=firstMissing&&document.getElementById(firstMissing);field?.focus();field?.reportValidity?.();
            return;
        }
        const normalizedPhone=phone.replace(/\D/g,'');
        if(normalizedPhone.length<7){showAdminToast('Please enter a valid phone number with at least 7 digits.','error');document.getElementById('phone')?.focus();return;}
        const requestedDate=expectedDeliveryDateTime.slice(0,10);
        const duplicateOrder=(window._orders||[]).find(existing=>String(existing.phone||'').replace(/\D/g,'')===normalizedPhone&&String(existing.expectedDeliveryDateTime||'').slice(0,10)===requestedDate&&existing.status!=='Cancelled');
        if(duplicateOrder&&!await showProfessionalConfirm(`Order ${duplicateOrder.id} already has this phone number and delivery date. Continue creating another order?`,'Possible duplicate order','Create anyway'))return;

        const assignmentControls=['orderManagerSelect','orderTeamLeaderSelect','orderMemberSelect'].map(id=>document.getElementById(id));
        const missingAssignment=assignmentControls.find(control=>control&&!control.value);
        if(missingAssignment){
            showAdminToast(`Please select a ${missingAssignment.id==='orderManagerSelect'?'manager':missingAssignment.id==='orderTeamLeaderSelect'?'team leader':'member'} for this order.`,'error');
            missingAssignment.focus();
            return;
        }

        orderCreationInProgress=true;
        createOrderBtn.disabled=true;
        createOrderBtn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Creating Order...';

        // Generate a high-entropy ID without probing a random Firestore path.
        // Scoped staff cannot read arbitrary order IDs, so that preflight read
        // rejects valid order creation for non-administrator accounts.
        const orderId=generateOrderID();

        const createdAt = new Date().toISOString();
        const updated = formatDateTimeValue(new Date(), {hour:'numeric',minute:'2-digit',hour12:true});

        const selectedManagerUid=document.getElementById('orderManagerSelect').value;
        const selectedLeaderUid=document.getElementById('orderTeamLeaderSelect').value;
        const selectedMemberUid=document.getElementById('orderMemberSelect').value;
        const ownerTeamUid=window.currentProfile?.managerUid||window.currentProfile?.teamId||currentUid();
        const privateOrder = {
            createdBy: currentUid(),
            teamId: ownerTeamUid,
            managerUid: selectedManagerUid,
            managerName: document.getElementById('orderManagerSelect')?.value?document.getElementById('orderManagerSelect').selectedOptions[0].textContent:(window.currentProfile?.name||''),
            leaderUid: selectedLeaderUid,
            teamLeaderUid: selectedLeaderUid,
            teamLeaderName: document.getElementById('orderTeamLeaderSelect')?.value?document.getElementById('orderTeamLeaderSelect').selectedOptions[0].textContent:(window.currentProfile?.name||''),
            memberUid: selectedMemberUid,
            memberName: document.getElementById('orderMemberSelect')?.value?document.getElementById('orderMemberSelect').selectedOptions[0].textContent:(window.currentProfile?.name||''),
            createdByName: window.currentProfile?.name || auth.currentUser?.email || 'Member',
            assignedTo: selectedMemberUid,
            assignedToName: document.getElementById('orderMemberSelect')?.selectedOptions?.[0]?.textContent||window.currentProfile?.name||'',
            commissionRate: Number(window.currentProfile?.commissionRate || 0),
            commissionAmount: Number(totalAmount||0)*Number(window.currentProfile?.commissionRate||0)/100,
            commissionEligible: status==='Delivered',
            customer,
            phone,
            email,
            address,
            floorNumber,
            productDetails,
            postcode,
            tags: String(document.getElementById('orderTags')?.value || '').split(',').map(x=>x.trim().toUpperCase()).filter(Boolean).slice(0,10),
            products: draftOrderItems.map(p=>({...p})),
            notes,
            status,
            cancellationReason: status === 'Cancelled' ? statusReason : '',
            rescheduleReason: status === 'Rescheduled' ? statusReason : '',
            rescheduleDate: status === 'Rescheduled' ? rescheduleDate : '',
            bookingDateTime,
            expectedDeliveryDateTime,
            expectedDeliveryTime,
            paymentMethod,
            totalAmount,
            paidAmount,
            paymentStatus,
            balanceDue: calculateBalance({totalAmount, paidAmount, paymentStatus}),
            statusHistory: createInitialHistory(status, statusReason),
            createdAt,
            updated
        };

        orderSaveStep='linking customer record';
        try{privateOrder.customerId = await upsertCustomerFromOrder(privateOrder);}
        catch(customerError){
            console.warn('Customer record could not be linked to this order; continuing with the order save.',customerError);
            if(customerError?.code!=='permission-denied')throw customerError;
            customerLinkFailed=true;
        }

        // Full order stays private in /orders.
        orderSaveStep='saving order to Firestore';
        await setDoc(doc(db,'orders',orderId), privateOrder);
        await adjustInventoryForOrder(privateOrder,-1);
        await writeAudit('Order created',orderId,{customer,totalAmount,status,assignedTo:privateOrder.assignedToName});

        if(createOrderMessage){
            createOrderMessage.classList.add('show');
            createOrderMessage.innerHTML = `<i class="fa-solid fa-circle-check"></i><div><strong>Order created successfully</strong><small>Order ID: <span>${escapeHtml(orderId)}</span>${customerLinkFailed?' · Customer directory link unavailable':''}</small></div><button type="button" class="btn" data-copy-order-id="${escapeHtml(orderId)}" style="margin-left:auto;padding:7px 10px"><i class="fa-regular fa-copy"></i> Copy ID</button>`;
            createOrderMessage.querySelector('[data-copy-order-id]')?.addEventListener('click',async event=>{try{await navigator.clipboard.writeText(orderId);event.currentTarget.innerHTML='<i class="fa-solid fa-check"></i> Copied';}catch{showAdminToast(`Order ID: ${orderId}`,'success');}});
        }
        if(customerLinkFailed)showAdminToast('Order created. Customer directory access was denied, so the customer record was not linked.','error');

        // reset form
        if(document.getElementById('customerName')) document.getElementById('customerName').value = '';
        if(document.getElementById('phone')) document.getElementById('phone').value = '';
        if(document.getElementById('customerEmail')) document.getElementById('customerEmail').value = '';
        if(document.getElementById('address')) document.getElementById('address').value = '';
        if(document.getElementById('floorNumber')) document.getElementById('floorNumber').value = '';
        if(document.getElementById('productDetails')) document.getElementById('productDetails').value = '';
        if(document.getElementById('postcode')) document.getElementById('postcode').value = '';
        if(document.getElementById('orderTags')) document.getElementById('orderTags').value = '';
        draftOrderItems=[]; renderOrderItems(); syncBuilderTotal();
        if(document.getElementById('notes')) document.getElementById('notes').value = '';
        if(document.getElementById('createCancellationReason')) document.getElementById('createCancellationReason').value = '';
        if(document.getElementById('createRescheduleDate')) document.getElementById('createRescheduleDate').value = '';
        if(document.getElementById('rescheduleDate')) document.getElementById('rescheduleDate').value = '';
        if(document.getElementById('bookingDateTime')) document.getElementById('bookingDateTime').value = '';
        if(document.getElementById('expectedDeliveryDateTime')) document.getElementById('expectedDeliveryDateTime').value = '';
        if(document.getElementById('expectedDeliveryTime')) document.getElementById('expectedDeliveryTime').value = '';
        if(document.getElementById('paymentMethod')) document.getElementById('paymentMethod').selectedIndex = 0;
        if(document.getElementById('totalAmount')) document.getElementById('totalAmount').value = '';
        if(document.getElementById('paidAmount')) document.getElementById('paidAmount').value = '';
        if(document.getElementById('paymentStatus')) document.getElementById('paymentStatus').value = 'Unpaid';
        setDefaultOrderDates();
        if(document.getElementById('orderStatus')) document.getElementById('orderStatus').value = 'Pending';
        syncStatusSelect(document.getElementById('orderStatus'), document.getElementById('createCancellationWrap'), document.getElementById('createCancellationReason'), 'Pending', '');
        applyOrderDefaults();

        await loadOrders();

    } catch(err){
        console.error(err);
        showAdminToast('The order could not be created. Please try again or contact your administrator.','error');
    } finally {
        if(orderCreationInProgress){
            orderCreationInProgress=false;
            createOrderBtn.disabled=false;
            createOrderBtn.innerHTML='<i class="fa-solid fa-plus"></i> Create Order';
        }
    }
});

// Load legacy orders from browser storage if an older build ever cached them locally.
// This is intentionally read-only; Firestore remains the source of truth.
function readLegacyLocalOrders(){
    const keys=['comfortFurnitureOrders','comfort_furniture_orders','cf_orders','ordersData','orders'];
    const found=[];
    for(const key of keys){
        try{
            const raw=localStorage.getItem(key);
            if(!raw) continue;
            const parsed=JSON.parse(raw);
            const list=Array.isArray(parsed)?parsed:(parsed&&typeof parsed==='object'?Object.entries(parsed).map(([id,value])=>({id,...(value||{})})):[]);
            for(const item of list){
                if(!item || typeof item!=='object') continue;
                const id=String(item.trackingID||item.trackingId||item.id||'').trim();
                if(!id) continue;
                found.push({...item,id,status:normalizeOrderStatus(item.status),_source:'localStorage'});
            }
        }catch(e){ console.warn('Legacy local order read skipped:',key,e); }
    }
    return found;
}

// Load Orders
async function loadOrders(){
    const tbody = document.getElementById('ordersBody');
    if(!tbody) return;
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:30px;color:#94A3B8;"><i class="fa-solid fa-spinner fa-spin"></i> Loading orders…</td></tr>';

    try{
        const byId = new Map();

        const addSnapshotOrders = (snapshot, source) => {
            snapshot.forEach(s => {
                const data = s.data() || {};
                if(data.deleted===true)return;
                const order = { id:s.id, ...data, status:normalizeOrderStatus(data.status), statusHistory:data.statusHistory||[], _source:source };
                if(order.archived && !canViewAllOrders()) return;
                // Prefer the private /orders record when the same order ID
                // exists in both collections. This keeps full staff metadata
                // while still making legacy publicOrders visible.
                if(!byId.has(s.id) || source === 'orders'){
                    byId.set(s.id, order);
                }
            });
        };

        if (isAdmin()) {
            // IMPORTANT: Admin/Manager must read BOTH collections.
            // Older orders may live only in publicOrders while newer orders
            // live in /orders + publicOrders. Reading only one collection
            // causes the historical-order disappearance bug.
            const [privateResult, publicResult] = await Promise.allSettled([
                getDocs(collection(db,'orders')),
                getDocs(collection(db,'publicOrders'))
            ]);

            if(privateResult.status === 'fulfilled'){
                addSnapshotOrders(privateResult.value,'orders');
            }else{
                console.warn('Private /orders read failed:', privateResult.reason);
            }

            if(publicResult.status === 'fulfilled'){
                addSnapshotOrders(publicResult.value,'publicOrders');
            }else{
                console.warn('Legacy /publicOrders read failed:', publicResult.reason);
            }

            if(privateResult.status === 'rejected' && publicResult.status === 'rejected'){
                throw new Error('Orders could not be loaded. Please refresh or contact your administrator.');
            }
        } else if (userRole()==='manager') {
            const results=await Promise.allSettled([
                getDocs(query(collection(db,'orders'),where('managerUid','==',currentUid()))),
                getDocs(query(collection(db,'orders'),where('teamId','==',currentUid()))),
                getDocs(query(collection(db,'orders'),where('createdBy','==',currentUid()))),
                getDocs(query(collection(db,'publicOrders'),where('managerUid','==',currentUid()))),
                getDocs(query(collection(db,'publicOrders'),where('teamId','==',currentUid()))),
                getDocs(query(collection(db,'publicOrders'),where('createdBy','==',currentUid())))
            ]);
            results.forEach((result,index)=>{if(result.status==='fulfilled')addSnapshotOrders(result.value,index<3?'orders':'publicOrders');});
            if(results.every(result=>result.status==='rejected'))throw results[0].reason;
        } else if(userRole()==='team_leader'){
            const results=await Promise.allSettled([
                getDocs(query(collection(db,'orders'),where('leaderUid','==',currentUid()))),
                getDocs(query(collection(db,'orders'),where('createdBy','==',currentUid()))),
                getDocs(query(collection(db,'publicOrders'),where('leaderUid','==',currentUid()))),
                getDocs(query(collection(db,'publicOrders'),where('createdBy','==',currentUid())))
            ]);
            results.forEach((result,index)=>{if(result.status==='fulfilled')addSnapshotOrders(result.value,index<2?'orders':'publicOrders');});
            if(results.every(result=>result.status==='rejected'))throw results[0].reason;
            if(String(window.currentProfile?.role||'').toLowerCase()==='manager'&&Number(window.currentProfile?.hierarchyVersion||0)<2){
                const legacy=await Promise.allSettled([getDocs(query(collection(db,'orders'),where('teamId','==',currentUid()))),getDocs(query(collection(db,'publicOrders'),where('teamId','==',currentUid())))]);
                legacy.forEach((result,index)=>{if(result.status==='fulfilled')addSnapshotOrders(result.value,index===0?'orders':'publicOrders');});
            }
        } else {
            const results=await Promise.allSettled([
                getDocs(query(collection(db,'orders'),where('createdBy','==',currentUid()))),
                getDocs(query(collection(db,'orders'),where('assignedTo','==',currentUid()))),
                getDocs(query(collection(db,'publicOrders'),where('createdBy','==',currentUid()))),
                getDocs(query(collection(db,'publicOrders'),where('assignedTo','==',currentUid())))
            ]);
            results.forEach((result,index)=>{if(result.status==='fulfilled')addSnapshotOrders(result.value,index<2?'orders':'publicOrders');});
            if(results.every(result=>result.status==='rejected'))throw results[0].reason;
        }

        // Browser-local fallback for very old builds that temporarily stored orders locally.
        if(byId.size===0&&isAdmin()){
            for(const order of readLegacyLocalOrders()){
                if(order.archived && !canViewAllOrders()) continue;
                if(!byId.has(order.id)) byId.set(order.id, order);
            }
        }

        const orders = Array.from(byId.values());

        // Never migrate legacy public-only records automatically. They are
        // intentionally preserved where they already live.
        orders.sort((a,b) => String(b.createdAt||b.bookingDateTime||b.bookingDate||b.id)
            .localeCompare(String(a.createdAt||a.bookingDateTime||a.bookingDate||a.id)));

        window._orders = orders;
        window._ordersLoaded = true;
        window._ordersSource = orders.some(o=>o._source==='publicOrders' && o._source!=='orders') ? 'merged' : 'orders';

        renderOrders(orders);
        window.dispatchEvent(new CustomEvent('orders:loaded'));
        if(orders.length===0){
            const empty=document.getElementById('ordersBody');
            if(empty) empty.innerHTML=`<tr><td colspan="10" style="text-align:center;padding:34px;color:#94A3B8"><i class="fa-solid fa-box-open" style="font-size:24px;display:block;margin-bottom:9px;color:#60A5FA"></i><strong style="display:block;color:#F8FAFC;margin-bottom:5px">No orders found</strong><span>Use Refresh to check for new orders.</span></td></tr>`;
        }
        if(document.getElementById('salesPage')) renderSalesPage(orders);
        renderNotifications(orders);

        console.info(`Loaded ${orders.length} orders from private + legacy collections`);
    } catch(err){
        console.error('Error loading orders', err);
        window._orders = [];
        window._ordersLoaded = false;
        showAdminToast('Orders could not be loaded. Please refresh and try again.','error');
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:30px;color:#EF4444;"><i class="fa-solid fa-triangle-exclamation"></i> Orders could not be loaded. Please refresh or contact your administrator.</td></tr>';
    } finally {
        window.__adminOrdersReady = true;
        window.__hideAdminBootLoading?.();
    }
}

// Render orders table(s)
function renderOrders(orders){
    const tbody = document.getElementById('ordersBody');
    if(!tbody) return;
    tbody.innerHTML = '';

    orders.forEach(order => {
        let statusClass = 'confirmed';
        if(order.status === 'Delivered') statusClass = 'delivered';
        else if(order.status === 'Cancelled') statusClass = 'cancelled';
        else if(normalizeOrderStatus(order.status) === 'Pending') statusClass = 'pending';
        else if(order.status === 'Processing') statusClass = 'processing';
        else if(order.status === 'Order Confirmed') statusClass = 'confirmed';
        else if(order.status === 'Ready for Dispatch') statusClass = 'processing';
        else if(order.status === 'Dispatched' || order.status === 'Out for Delivery') statusClass = 'confirmed';
        else if(order.status === 'Rescheduled') statusClass = 'rescheduled';

        // New records use booking time; older records safely fall back to their creation/update time.
        const booking = formatOrderDateTime(order.bookingDateTime || order.createdAt || order.updated);
        const deleteAction=isAdmin()?`<button class="deleteBtn order-action-btn danger" type="button" data-id="${escapeHtml(order.id)}" title="Move to Recycle Bin" aria-label="Move order ${escapeHtml(order.id)} to Recycle Bin"><i class="fa-solid fa-trash-can"></i></button>`:'';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${escapeHtml(order.id)}</td>
            <td>${escapeHtml(order.customer)}</td>
            <td><span class="order-phone">${escapeHtml(order.phone)}</span></td>
            <td>${booking.date}</td>
            <td>${booking.time}</td>
            <td>${formatAmount(order.totalAmount)}</td>
            <td>${escapeHtml(order.paymentMethod || '-')}</td>
            <td class="${calculateBalance(order) > 0 ? 'balance-due' : 'balance-paid'}">${formatAmount(calculateBalance(order))}</td>
            <td>${Array.isArray(order.tags)&&order.tags.length?`<div class="order-tags">${order.tags.map(t=>`<span>${escapeHtml(t)}</span>`).join('')}</div>`:''}<span class="badge ${statusClass}">${escapeHtml(normalizeOrderStatus(order.status))}</span>${order.archived ? '<div class="status-reason" style="color:#FBBF24"><strong>Archived</strong> Historical record</div>' : ''}${order.status === 'Cancelled' && getCancellationReason(order) ? `<div class="status-reason"><strong>Reason of Cancellation</strong>${escapeHtml(getCancellationReason(order))}</div>` : order.status === 'Rescheduled' && (getRescheduleReason(order) || order.rescheduleDate) ? `<div class="status-reason"><strong>Rescheduled</strong>${escapeHtml(getRescheduleReason(order) || 'Date updated')}<br><strong>New Delivery Date:</strong> ${escapeHtml(order.rescheduleDate || order.expectedDeliveryDateTime || 'Not set')}</div>` : ''}</td>
            <td><div class="table-actions"><button class="viewOrderBtn order-action-btn" type="button" data-id="${escapeHtml(order.id)}" title="View full order" aria-label="View full order ${escapeHtml(order.id)}"><i class="fa-solid fa-eye"></i></button><button class="editBtn order-action-btn" type="button" data-id="${escapeHtml(order.id)}" title="Edit order" aria-label="Edit order ${escapeHtml(order.id)}"><i class="fa-solid fa-pen-to-square"></i></button><button class="invoiceBtn order-action-btn" type="button" data-id="${escapeHtml(order.id)}" title="Print or save invoice as PDF" aria-label="Print or save invoice as PDF for ${escapeHtml(order.id)}"><i class="fa-solid fa-file-invoice"></i></button>${deleteAction}</div></td>
        `;
        tbody.appendChild(tr);
    });

    // copy to orders page list
    const tbody2 = document.getElementById('ordersBody2');
    if(tbody2) tbody2.innerHTML = tbody.innerHTML;

    updateCounters(orders);

    // attach delete handlers
    document.querySelectorAll('.deleteBtn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.id;
            if(!(await showProfessionalConfirm(`Move order ${id} to the Recycle Bin? You can restore it later.`, 'Discard order', 'Move to Recycle Bin')))return;
            btn.disabled=true;
            try{
                await deleteOrderEverywhere(id);
                await loadOrders();
                await showProfessionalNotice(`Order ${id} was moved to the Recycle Bin.`, 'Order discarded');
            }catch(err){
                console.error(err);
                await showProfessionalNotice(err.message||'The order could not be discarded.','Delete failed','error');
                btn.disabled=false;
            }
        });
    });

    document.querySelectorAll('.invoiceBtn').forEach(btn => {
        btn.addEventListener('click', () => printInvoice((window._orders || []).find(item => item.id === btn.dataset.id)));
    });

    document.querySelectorAll('.editBtn').forEach(btn => {
        btn.addEventListener('click', () => openEditOrder((window._orders || []).find(item => item.id === btn.dataset.id)));
    });
    document.querySelectorAll('.viewOrderBtn').forEach(btn => {
        btn.addEventListener('click', () => openViewOrder((window._orders || []).find(item => item.id === btn.dataset.id)));
    });
}

function showInlineNotification(row, message, type = 'success', keepVisible = false) {
    if (!row) return;
    const existing = row.parentNode.querySelector('.inline-notice-row');
    if (existing) existing.remove();

    const notice = document.createElement('div');
    notice.className = `inline-notice ${type}`;
    notice.textContent = message;

    const cell = document.createElement('td');
    cell.colSpan = 10;
    cell.appendChild(notice);

    const noticeRow = document.createElement('tr');
    noticeRow.className = 'inline-notice-row';
    noticeRow.appendChild(cell);

    row.parentNode.insertBefore(noticeRow, row.nextSibling);

    requestAnimationFrame(() => {
        noticeRow.classList.add('visible');
    });

    if (!keepVisible) {
        setTimeout(() => {
            noticeRow.classList.remove('visible');
            setTimeout(() => noticeRow.remove(), 300);
        }, 3600);
    }
}

function showDeleteConfirmation(button, onConfirm) {
    const existing = document.querySelector('.delete-confirmation-row');
    if (existing) existing.remove();

    const row = button.closest('tr');
    if (!row) return;

    const cell = document.createElement('td');
    cell.colSpan = 10;
    cell.innerHTML = `
        <div class="delete-confirmation">
            <div class="delete-confirmation-text">Permanently delete this order?</div>
            <div class="delete-confirmation-actions">
                <button type="button" class="confirm-delete action-btn">Delete</button>
                <button type="button" class="cancel-delete action-btn">Cancel</button>
            </div>
        </div>`;

    const confirmRow = document.createElement('tr');
    confirmRow.className = 'delete-confirmation-row';
    confirmRow.appendChild(cell);
    row.parentNode.insertBefore(confirmRow, row.nextSibling);

    requestAnimationFrame(() => {
        confirmRow.classList.add('visible');
    });

    confirmRow.querySelector('.confirm-delete')?.addEventListener('click', () => {
        onConfirm();
    });
    confirmRow.querySelector('.cancel-delete')?.addEventListener('click', () => {
        confirmRow.remove();
    });
}

function toDateTimeLocal(value){
    const date = new Date(value || '');
    if(Number.isNaN(date.getTime())) return '';
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

async function populateEditOrderAssignments(modal,order){
    const managerSelect=modal.querySelector('#editManager'),leaderSelect=modal.querySelector('#editTeamLeader'),memberSelect=modal.querySelector('#editMember');
    const current=window.currentProfile||{};
    let people=await loadStaffDirectory();
    if(!people.some(person=>person.uid===currentUid()))people.push({uid:currentUid(),...current});
    const requiredIds=[order.managerUid||order.teamId,order.leaderUid,order.assignedTo||order.memberUid].filter(Boolean);
    for(const uid of requiredIds){if(!people.some(person=>person.uid===uid)){try{const snap=await getDoc(doc(db,'staffDirectory',uid));if(snap.exists())people.push({uid:snap.id,...snap.data()});}catch(error){console.warn('Could not load an assigned staff directory entry',error);}}}
    const byId=new Map(people.map(person=>[person.uid,person]));
    const activePeople=people.filter(person=>person.active!==false);
    const name=person=>person.name||person.email||'Staff member';
    const roleOf=person=>{const role=normalizeStaffRole(person);return role==='user'?'member':role;};
    const options=(select,list,placeholder,value)=>{select.innerHTML=`<option value="">${placeholder}</option>`+list.map(person=>`<option value="${escapeHtml(person.uid)}">${escapeHtml(person.optionLabel||name(person))}</option>`).join('');if(value&&!list.some(person=>person.uid===value)){const fallback=byId.get(value)||{uid:value,name:value===currentUid()?name(current):value};select.add(new Option(name(fallback),value));}select.value=value||'';};
    const managers=people.filter(person=>roleOf(person)==='manager'||roleOf(person)==='admin').map(person=>isAdmin()&&person.uid===currentUid()?{...person,optionLabel:`${name(person)} (Administrator · Manager)`}:person);
    const leaders=people.filter(person=>roleOf(person)==='team_leader'||roleOf(person)==='admin').map(person=>isAdmin()&&person.uid===currentUid()?{...person,optionLabel:`${name(person)} (Administrator · Team Leader)`}:person);
    const members=people.filter(person=>['member','admin'].includes(roleOf(person))&&person.active!==false).map(person=>isAdmin()&&person.uid===currentUid()?{...person,optionLabel:`${name(person)} (Administrator · Member)`}:person);
    const managerUid=order.managerUid||order.teamId||current.managerUid||current.teamId||currentUid();
    const leaderUid=order.leaderUid||current.leaderUid||currentUid();
    const memberUid=order.assignedTo||order.memberUid||currentUid();
    options(managerSelect,activePeople,'Select manager',managerUid);
    options(leaderSelect,activePeople,'Select team leader',leaderUid);
    options(memberSelect,activePeople,'Select member',memberUid);
    if(!isAdmin())managerSelect.disabled=true;
    if(!isAdmin()&&userRole()!=='manager')leaderSelect.disabled=true;
    if(!canAssignOrders())memberSelect.disabled=true;
    managerSelect.disabled=false;leaderSelect.disabled=false;memberSelect.disabled=false;
}

function openEditOrder(order){
    if(!order) return;
    document.getElementById('editOrderModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'editOrderModal';
    modal.className = 'edit-modal-backdrop';
    const historyEntries=(Array.isArray(order.statusHistory)?order.statusHistory:[]).slice().reverse();
    const historyMarkup=historyEntries.length?historyEntries.map(item=>`<div style="padding:9px 0;border-bottom:1px solid var(--border)"><strong>${escapeHtml(item.status==='Open'?'Pending':item.status||'Order updated')}</strong><small style="display:block;color:var(--muted);margin-top:3px">${escapeHtml(item.actorName||'Staff member')} · ${escapeHtml(formatHistoryDate(item.at))}</small>${item.reason?`<small style="display:block;color:var(--muted);margin-top:3px">${escapeHtml(item.reason)}</small>`:''}</div>`).join(''):'<p style="color:var(--muted)">No order history has been recorded yet.</p>';
    modal.innerHTML = `
      <div class="edit-modal" role="dialog" aria-modal="true" aria-labelledby="editOrderTitle">
        <div class="edit-modal-header"><h2 id="editOrderTitle"><i class="fa-solid fa-pen-to-square"></i> Edit Order ${escapeHtml(order.id)}</h2><button class="close-edit-btn" type="button" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div>
        <form id="editOrderForm" class="edit-grid">
          <div><label class="field-label" for="editCustomer">Customer Name</label><input id="editCustomer" value="${escapeHtml(order.customer)}" required></div>
          <div><label class="field-label" for="editPhone">Phone Number</label><input id="editPhone" value="${escapeHtml(order.phone)}" required></div>
          <div class="full-width"><label class="field-label" for="editAddress">Address</label><input id="editAddress" value="${escapeHtml(order.address)}" required></div>
          <div><label class="field-label" for="editFloorNumber">Floor Number</label><input id="editFloorNumber" value="${escapeHtml(order.floorNumber||'')}"></div>
          <div class="full-width"><label class="field-label" for="editProductDetails">Product Details</label><textarea id="editProductDetails" required>${escapeHtml(order.productDetails||'')}</textarea></div>
          <div><label class="field-label" for="editDelivery">Delivery Date</label><input id="editDelivery" type="date" required value="${escapeHtml(order.expectedDeliveryDateTime ? String(order.expectedDeliveryDateTime).slice(0,10) : '')}"></div>
          <div><label class="field-label" for="editAmount">Total Price (${escapeHtml(businessCurrencySymbol())})</label><input id="editAmount" type="number" min="0" step="0.01" inputmode="decimal" required value="${escapeHtml(order.totalAmount)}"></div>
          <div><label class="field-label" for="editStatus">Order Status</label><select id="editStatus"><option value="Pending">Pending</option><option value="Delivered">Delivered</option><option value="Cancelled">Cancelled</option></select></div>
          <div><label class="field-label" for="editPaymentMethod">Payment Method</label><select id="editPaymentMethod" required><option value="Cash on Delivery">Cash on Delivery</option><option value="Bank Transfer">Bank Transfer</option><option value="Card">Card</option><option value="Cash">Cash</option><option value="Other">Other</option><option value="Paid">Paid</option></select></div>
          <div><label class="field-label" for="editManager">Manager</label><select id="editManager"></select></div>
          <div><label class="field-label" for="editTeamLeader">Team Leader</label><select id="editTeamLeader"></select></div>
          <div class="full-width"><label class="field-label" for="editMember">Member</label><select id="editMember"></select></div>
          <section class="full-width" aria-label="Order history"><h3 style="margin:8px 0">Order history</h3><div style="max-height:180px;overflow:auto;padding:0 10px;border:1px solid var(--border);border-radius:10px">${historyMarkup}</div></section>
          <button class="btn full-width" type="submit"><i class="fa-solid fa-floppy-disk"></i> Save Changes</button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    document.body.classList.add('modal-open');
    modal.querySelector('#editPaymentMethod').value=order.paymentMethod||'Cash on Delivery';
    modal.querySelector('#editStatus').value=normalizeOrderStatus(order.status);
    const editSaveButton=modal.querySelector('#editOrderForm [type="submit"]');editSaveButton.disabled=true;
    populateEditOrderAssignments(modal,order).then(()=>{editSaveButton.disabled=false;}).catch(error=>{console.error('Order assignment options failed',error);showAdminToast('Could not load staff assignment options. Please close and try again.','error');});
    const close = () => removeModalWithAnimation(modal,()=>document.body.classList.remove('modal-open'));
    modal.querySelector('.close-edit-btn').addEventListener('click', close);
    modal.addEventListener('click', event => { if(event.target === modal) close(); });
    modal.querySelector('#editCustomer')?.focus({preventScroll:true});
    modal.querySelector('#editOrderForm').addEventListener('submit', async event => {
        event.preventDefault();
        const saveButton = event.currentTarget.querySelector('[type="submit"]');
        saveButton.disabled = true;
        saveButton.textContent = 'Saving...';
        try{
            const totalAmount=modal.querySelector('#editAmount').value;
            if(totalAmount===''||!Number.isFinite(Number(totalAmount))||Number(totalAmount)<0){showAdminToast('Enter a valid total price.','error');modal.querySelector('#editAmount').focus();saveButton.disabled=false;saveButton.innerHTML='<i class="fa-solid fa-floppy-disk"></i> Save Changes';return;}
            const managerUid=modal.querySelector('#editManager').value||order.managerUid||order.teamId||window.currentProfile?.managerUid||window.currentProfile?.teamId||currentUid();
            const teamLeaderUid=modal.querySelector('#editTeamLeader').value||order.leaderUid||window.currentProfile?.leaderUid||currentUid();
            const memberUid=modal.querySelector('#editMember').value||order.assignedTo||order.memberUid||currentUid();
            const ownerTeamUid=order.teamId||window.currentProfile?.managerUid||window.currentProfile?.teamId||currentUid();
            const status=modal.querySelector('#editStatus').value;
            const statusChanged=status!==normalizeOrderStatus(order.status);
            const paidAmount=Number(order.paidAmount)||0;
            const updatedOrder = {
                ...order,
                status,
                customer: modal.querySelector('#editCustomer').value.trim(),
                phone: modal.querySelector('#editPhone').value.trim(),
                address: modal.querySelector('#editAddress').value.trim(),
                floorNumber: modal.querySelector('#editFloorNumber').value.trim(),
                productDetails: modal.querySelector('#editProductDetails').value.trim(),
                expectedDeliveryDateTime: modal.querySelector('#editDelivery').value,
                totalAmount,
                paymentMethod:modal.querySelector('#editPaymentMethod').value,
                paidAmount,
                paymentStatus:derivePaymentStatus(totalAmount,paidAmount,order.paymentStatus),
                balanceDue:calculateBalance({totalAmount,paidAmount,paymentStatus:derivePaymentStatus(totalAmount,paidAmount,order.paymentStatus)}),
                managerUid,
                managerName:modal.querySelector('#editManager').selectedOptions[0]?.textContent||order.managerName||'',
                teamId:ownerTeamUid,
                leaderUid:teamLeaderUid,
                teamLeaderUid,
                teamLeaderName:modal.querySelector('#editTeamLeader').selectedOptions[0]?.textContent||order.teamLeaderName||'',
                memberUid,
                assignedTo:memberUid,
                memberName:modal.querySelector('#editMember').selectedOptions[0]?.textContent||order.memberName||'',
                assignedToName:modal.querySelector('#editMember').selectedOptions[0]?.textContent||order.assignedToName||'',
                commissionRate:Number(order.commissionRate??window.currentProfile?.commissionRate??0),
                commissionAmount:Number(totalAmount||0)*Number(order.commissionRate??window.currentProfile?.commissionRate??0)/100,
                commissionEligible:status==='Delivered',
                updated: formatDateTimeValue(new Date(), {hour:'numeric',minute:'2-digit',hour12:true})
            };
            const trackedFields=[['Customer name','customer'],['Phone','phone'],['Address','address'],['Floor','floorNumber'],['Product details','productDetails'],['Delivery date','expectedDeliveryDateTime'],['Total price','totalAmount'],['Order status','status'],['Payment method','paymentMethod'],['Manager','managerUid'],['Team Leader','leaderUid'],['Member','assignedTo']];
            const changedFields=trackedFields.filter(([,key])=>String(order[key]??'')!==String(updatedOrder[key]??'')).map(([label])=>label);
            updatedOrder.statusHistory=[...(Array.isArray(order.statusHistory)?order.statusHistory:[]),{status:statusChanged?`Status changed to ${status}`:'Order edited',at:new Date().toISOString(),reason:changedFields.length?`Changed: ${changedFields.join(', ')}`:'Order saved',actorUid:currentUid(),actorName:window.currentProfile?.name||auth.currentUser?.email||'Staff'}];
            updatedOrder.statusHistory=updatedOrder.statusHistory.slice(-50);
            const orderChanges={
                customer: updatedOrder.customer,
                phone: updatedOrder.phone,
                address: updatedOrder.address,
                floorNumber: updatedOrder.floorNumber,
                productDetails: updatedOrder.productDetails,
                expectedDeliveryDateTime: updatedOrder.expectedDeliveryDateTime,
                totalAmount: updatedOrder.totalAmount,
                status: updatedOrder.status,
                paymentMethod:updatedOrder.paymentMethod,
                paymentStatus: updatedOrder.paymentStatus,
                balanceDue: updatedOrder.balanceDue,
                statusHistory: updatedOrder.statusHistory,
                commissionAmount:updatedOrder.commissionAmount,
                commissionEligible:updatedOrder.commissionEligible,
                updated: updatedOrder.updated
            };
            Object.assign(orderChanges,{managerUid:updatedOrder.managerUid,managerName:updatedOrder.managerName,leaderUid:updatedOrder.leaderUid,teamLeaderUid:updatedOrder.teamLeaderUid,teamLeaderName:updatedOrder.teamLeaderName,memberUid:updatedOrder.memberUid,assignedTo:updatedOrder.assignedTo,assignedToName:updatedOrder.assignedToName,memberName:updatedOrder.memberName});
            await updateOrderRecords(order.id,orderChanges,order._source);

            await writeAudit(statusChanged?'Order status changed':'Order edited',order.id,{customer:updatedOrder.customer,status:updatedOrder.status,fields:changedFields,assignedTo:updatedOrder.assignedToName||''});
            showAdminToast(`Order ${order.id} updated successfully.`,'success');

            close();
            await loadOrders();
        }catch(error){
            console.error(error);
            showAdminToast(error.message || 'Order update failed','error');
            saveButton.disabled = false;
            saveButton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Changes';
        }
    });
}

function openViewOrder(order){
    if(!order)return;
    document.getElementById('orderViewModal')?.remove();
    const delivery=formatOrderDateTime(order.expectedDeliveryDateTime);
    const status=normalizeOrderStatus(order.status);
    const products=order.productDetails||((Array.isArray(order.products)&&order.products.length)?order.products.map(item=>`${item.name||item.sku||'Product'}${item.quantity?` × ${item.quantity}`:''}`).join('\n'):'');
    const history=(Array.isArray(order.statusHistory)?order.statusHistory:[]).slice().reverse().map(item=>`<div class="order-view-history-item"><span class="order-view-history-dot"></span><div><strong>${escapeHtml(normalizeOrderStatus(item.status))}</strong><small>${escapeHtml(formatHistoryDate(item.at))}${item.actorName?` · ${escapeHtml(item.actorName)}`:''}</small>${item.reason?`<p>${escapeHtml(item.reason)}</p>`:''}</div></div>`).join('');
    const field=(label,value,extra='')=>`<div class="order-view-field ${extra}"><span>${label}</span><strong>${escapeHtml(value||'Not provided')}</strong></div>`;
    const modal=document.createElement('div');
    modal.id='orderViewModal';modal.className='order-view-backdrop';
    modal.innerHTML=`<section class="order-view-modal" role="dialog" aria-modal="true" aria-labelledby="orderViewTitle">
      <header class="order-view-header"><div><span class="order-view-kicker"><i class="fa-solid fa-receipt"></i> Order details</span><h2 id="orderViewTitle">${escapeHtml(order.customer||'Customer')}</h2><p class="order-view-id">${escapeHtml(order.id||'')}</p></div><button class="order-view-close" type="button" aria-label="Close order details"><i class="fa-solid fa-xmark"></i></button></header>
      <div class="order-view-scroll">
        <div class="order-view-status-row"><span class="sales-status ${salesStatusClass(status)}">${escapeHtml(status)}</span></div>
        <section class="order-view-section"><h3><i class="fa-solid fa-user"></i> Customer & delivery</h3><div class="order-view-grid">${field('Phone',order.phone)}${field('Full address',order.address,'wide')}${field('Floor',order.floorNumber)}${field('Delivery date',delivery.date)}</div></section>
        <section class="order-view-section"><h3><i class="fa-solid fa-box-open"></i> Product details</h3><div class="order-view-long-text">${escapeHtml(products||'No product details saved.')}</div></section>
        <section class="order-view-section"><h3><i class="fa-solid fa-sterling-sign"></i> Price & payment</h3><div class="order-view-grid order-view-money">${field('Total price',formatAmount(order.totalAmount))}${field('Payment method',order.paymentMethod)}</div></section>
        <section class="order-view-section"><h3><i class="fa-solid fa-people-group"></i> Team assignment</h3><div class="order-view-grid">${field('Manager',order.managerName)}${field('Team Leader',order.teamLeaderName||order.leaderName)}${field('Member',order.memberName||order.assignedToName)}</div></section>
        ${status==='Cancelled'&&getCancellationReason(order)?`<section class="order-view-section"><h3><i class="fa-solid fa-circle-exclamation"></i> Cancellation reason</h3><div class="order-view-long-text">${escapeHtml(getCancellationReason(order))}</div></section>`:''}
        ${status==='Rescheduled'&&getRescheduleReason(order)?`<section class="order-view-section"><h3><i class="fa-solid fa-calendar-days"></i> Rescheduling reason</h3><div class="order-view-long-text">${escapeHtml(getRescheduleReason(order))}</div></section>`:''}
      </div>
      <footer class="order-view-footer"><button class="order-view-print" type="button"><i class="fa-solid fa-file-pdf"></i> Print / Save PDF</button><button class="order-view-edit" type="button"><i class="fa-solid fa-pen-to-square"></i> Edit order</button></footer>
    </section>`;
    document.body.appendChild(modal);
    const close=()=>removeModalWithAnimation(modal,()=>document.removeEventListener('keydown',onKey));
    const onKey=event=>{if(event.key==='Escape')close();};
    modal.querySelector('.order-view-close').addEventListener('click',close);
    modal.addEventListener('click',event=>{if(event.target===modal)close();});
    modal.querySelector('.order-view-print').addEventListener('click',()=>printInvoice(order));
    modal.querySelector('.order-view-edit').addEventListener('click',()=>{close();openEditOrder(order);});
    document.addEventListener('keydown',onKey);
    modal.querySelector('.order-view-close').focus();
}

function printInvoice_legacy(order){
    if(!order) return;
    const booking = formatOrderDateTime(order.bookingDateTime || order.createdAt || order.updated);
    const delivery = formatOrderDateTime(order.expectedDeliveryDateTime);
    const balance = calculateBalance(order);
    const invoice = window.open('', '_blank', 'width=900,height=800');
    if(!invoice) return showAdminToast('Please allow pop-ups to print the invoice.','error');
    const history=(order.statusHistory||[]).slice().reverse().map(item=>`<div class="history"><strong>${escapeHtml(item.status==='Open'?'Pending':item.status)}</strong><span>${escapeHtml(formatHistoryDate(item.at))}</span>${item.reason?`<em>${escapeHtml(item.reason)}</em>`:''}</div>`).join('');
    invoice.document.write(`<!doctype html><html><head><title>Invoice ${escapeHtml(order.id)}</title><style>
    *{box-sizing:border-box}body{font-family:Inter,Arial,sans-serif;color:#172033;background:#f8fafc;margin:0}.page{max-width:820px;margin:28px auto;background:#fff;padding:38px;box-shadow:0 12px 35px rgba(15,23,42,.08)}header{display:flex;justify-content:space-between;gap:25px;border-bottom:2px solid #e2e8f0;padding-bottom:22px;margin-bottom:25px}h1{margin:0;color:#2563eb;font-size:28px}h2{margin:0;font-size:18px}.muted{color:#64748b}.invoice-no{text-align:right}.invoice-no strong{display:block;font-size:18px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:24px}.box{border:1px solid #e2e8f0;border-radius:12px;padding:15px}.label{font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#64748b;font-weight:800}.value{display:block;margin-top:5px;font-weight:700}.summary{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin:18px 0}.summary .box strong{font-size:19px}.status{display:inline-block;padding:6px 10px;border-radius:999px;background:#dbeafe;color:#1d4ed8;font-weight:800;font-size:12px}.paid{color:#059669}.due{color:#d97706}.history{padding:9px 0;border-bottom:1px solid #eef2f7}.history strong{display:inline-block;width:180px}.history span{color:#64748b;font-size:12px}.history em{display:block;color:#64748b;font-size:12px;margin-top:4px}.notes{white-space:pre-wrap;line-height:1.6}@media print{body{background:#fff}.page{margin:0;box-shadow:none;padding:0}@page{margin:14mm}}
    </style></head><body><div class="page"><header><div><h1>Space Crafting Interiors</h1><div class="muted">Professional Order Invoice & Receipt</div></div><div class="invoice-no"><span class="label">Order / Invoice</span><strong>${escapeHtml(order.id)}</strong><span class="muted">Issued ${escapeHtml(booking.date)}</span></div></header>
    <div class="grid"><div class="box"><span class="label">Customer</span><span class="value">${escapeHtml(order.customer||'-')}</span><span class="muted">${escapeHtml(order.phone||'-')}</span><br><span class="muted">${escapeHtml(order.email||'')}</span></div><div class="box"><span class="label">Delivery</span><span class="value">${escapeHtml(order.address||'-')}</span><span class="muted">${escapeHtml(order.floorNumber?`Floor: ${order.floorNumber}`:'')}</span><br><span class="muted">${escapeHtml(order.postcode||'')}</span>${order.productDetails?`<p class="muted"><strong>Products:</strong> ${escapeHtml(order.productDetails)}</p>`:''}</div></div>
    <div class="summary"><div class="box"><span class="label">Total</span><strong>${formatAmount(order.totalAmount)}</strong></div><div class="box"><span class="label">Paid</span><strong class="paid">${formatAmount(order.paidAmount||0)}</strong></div><div class="box"><span class="label">Balance Due</span><strong class="due">${formatAmount(balance)}</strong></div></div>
    <div class="grid"><div class="box"><span class="label">Payment</span><span class="value">${escapeHtml(order.paymentMethod||'-')}</span><span class="status">${escapeHtml(order.paymentStatus||'Unpaid')}</span></div><div class="box"><span class="label">Delivery Dates</span><span class="value">Booking: ${escapeHtml(booking.full)}</span><span class="muted">Expected: ${escapeHtml(delivery.full)}</span></div></div>
    <div class="box"><span class="label">Current Status</span><span class="value"><span class="status">${escapeHtml(normalizeOrderStatus(order.status))}</span></span>${order.status==='Cancelled'&&getCancellationReason(order)?`<p class="muted"><strong>Reason of Cancellation:</strong> ${escapeHtml(getCancellationReason(order))}</p>`:order.status==='Rescheduled'&&(getRescheduleReason(order)||order.rescheduleDate)?`<p class="muted"><strong>Reason of Rescheduling:</strong> ${escapeHtml(getRescheduleReason(order)||'Not provided')}<br><strong>New Delivery Date:</strong> ${escapeHtml(order.rescheduleDate||order.expectedDeliveryDateTime||'Not set')}</p>`:''}</div>
    <div class="box" style="margin-top:14px"><span class="label">Status History</span><div style="margin-top:8px">${history||'<div class="muted">No status history recorded.</div>'}</div></div>
    <div class="box" style="margin-top:14px"><span class="label">Order Notes</span><p class="notes">${escapeHtml(order.notes||'-')}</p></div>
    <p class="muted" style="margin-top:25px;font-size:12px">Thank you for choosing Space Crafting Interiors.</p></div><script>window.onload=()=>window.print();<\/script></body></html>`);
    invoice.document.close();
}

function printInvoice(order){
    if(!order) return;
    const invoice=window.open('','_blank','width=900,height=800');
    if(!invoice) return showAdminToast('Please allow pop-ups to print the invoice.','error');
    const business=window.businessSettings||{};
    const productDescription=escapeHtml(order.productDetails||'');
    const status=normalizeOrderStatus(order.status);
    const booking=formatOrderDateTime(order.bookingDateTime||order.createdAt||order.updated);
    const delivery=formatOrderDateTime(order.expectedDeliveryDateTime);
    const paymentSummary=getPaymentSummary(order);
    const notes=order.notes?`<section class="notes"><h2>Order notes</h2><p>${escapeHtml(order.notes)}</p></section>`:'';
    invoice.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice ${escapeHtml(order.id)}</title><style>
      *{box-sizing:border-box}body{font:14px/1.5 Arial,sans-serif;color:#172033;background:#f1f5f9;margin:0;padding:24px}.page{max-width:850px;margin:auto;background:#fff;padding:36px;border:1px solid #e2e8f0;border-radius:16px}header{display:flex;justify-content:space-between;gap:24px;align-items:flex-start;padding-bottom:22px;border-bottom:2px solid #d6b66f}h1{font-size:25px;margin:8px 0 4px;color:#0f172a}h2{font-size:15px;margin:0 0 10px;color:#0f172a}.muted{color:#64748b}.brand-logo{max-width:160px;max-height:54px;object-fit:contain}.invoice-id{text-align:right}.invoice-id strong{display:block;font-size:18px;overflow-wrap:anywhere}.status{display:inline-block;margin-top:8px;padding:5px 10px;border-radius:999px;background:#f5eddc;color:#80621d;font-size:12px;font-weight:700}.section{margin-top:22px}.details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.detail{min-width:0;padding:12px;border:1px solid #e2e8f0;border-radius:10px}.detail span{display:block;color:#64748b;font-size:11px;margin-bottom:3px}.detail strong{display:block;overflow-wrap:anywhere}.product-description{min-height:120px;padding:18px;border:1px solid #e2e8f0;border-radius:10px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:1.7}.totals{max-width:350px;margin:18px 0 0 auto}.totals div{display:flex;justify-content:space-between;gap:18px;padding:7px 0;border-bottom:1px solid #e2e8f0}.totals .grand{font-weight:800;font-size:17px;color:#0f172a}.notes{margin-top:22px;padding:14px;background:#f8fafc;border-radius:10px}.notes p{white-space:pre-wrap;margin:0}.terms{margin-top:20px;padding-top:14px;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px}.footer{text-align:center;margin-top:16px;color:#64748b;font-size:12px}@media(max-width:600px){body{padding:0;background:#fff}.page{padding:20px;border:0;border-radius:0}header{flex-direction:column}.invoice-id{text-align:left}.details{grid-template-columns:1fr}}@media print{body{padding:0;background:#fff}.page{max-width:none;padding:0;border:0;border-radius:0}header,.detail,.product-description,.totals,.notes{break-inside:avoid}}
      </style></head><body><main class="page"><header><div>${business.logoUrl?`<img class="brand-logo" src="${escapeHtml(business.logoUrl)}" alt="">`:''}<h1>${escapeHtml(business.name||'Space Crafting Interiors')}</h1><div class="muted">${escapeHtml([business.phone,business.email,business.website].filter(Boolean).join(' · '))}</div>${business.address?`<div class="muted">${escapeHtml(business.address)}</div>`:''}</div><div class="invoice-id"><span class="muted">Invoice / Order ID</span><strong>${escapeHtml(order.id)}</strong><span class="muted">Booked ${escapeHtml(booking.date)}</span><br><span class="status">${escapeHtml(status)}</span></div></header>
      <section class="section"><h2>Customer & delivery</h2><div class="details"><div class="detail"><span>Customer</span><strong>${escapeHtml(order.customer||'')}</strong></div><div class="detail"><span>Phone</span><strong>${escapeHtml(order.phone||'')}</strong></div><div class="detail"><span>Address</span><strong>${escapeHtml(order.address||'')}</strong></div><div class="detail"><span>Floor / Postcode</span><strong>${escapeHtml([order.floorNumber?`Floor ${order.floorNumber}`:'',order.postcode||''].filter(Boolean).join(' · '))}</strong></div><div class="detail"><span>Delivery date</span><strong>${escapeHtml(delivery.date)}${order.expectedDeliveryTime?` · ${escapeHtml(formatClockTime(order.expectedDeliveryTime))}`:''}</strong></div><div class="detail"><span>Payment method</span><strong>${escapeHtml(order.paymentMethod||'')}</strong></div></div></section>
      <section class="section"><h2>Product details</h2><div class="product-description">${productDescription}</div></section>
      <section class="section payment-summary"><h2>Payment summary</h2><div class="detail"><span>Payment status</span><strong>${escapeHtml(paymentSummary.status)}</strong></div><div class="totals"><div class="grand"><span>Total</span><strong>${formatAmount(paymentSummary.total)}</strong></div><div><span>Paid</span><strong>${formatAmount(paymentSummary.paid)}</strong></div><div class="balance-line"><span>Balance due</span><strong>${formatAmount(paymentSummary.balance)}</strong></div></div></section>
      ${notes}<div class="terms">${escapeHtml(window.invoiceSettings?.terms||'')}</div><div class="footer">${escapeHtml(window.invoiceSettings?.footer||'Thank you for choosing Space Crafting Interiors.')}</div></main><script>window.onload=()=>window.print();<\/script></body></html>`);
    invoice.document.close();
}
function updateCounters(orders){
    const total = document.getElementById('totalOrders');
    const pending = document.getElementById('pendingOrders');
    const delivered = document.getElementById('deliveredOrders');
    const cancelled = document.getElementById('cancelledOrders');
    if(total) total.innerText = orders.length;
    if(pending) pending.innerText = orders.filter(x=>normalizeOrderStatus(x.status)==='Pending').length;
    if(delivered) delivered.innerText = orders.filter(x=>x.status==='Delivered').length;
    if(cancelled) cancelled.innerText = orders.filter(x=>x.status==='Cancelled').length;
    const processing = document.getElementById('processingOrders');
    const dispatched = document.getElementById('dispatchedOrders');
    const rescheduled = document.getElementById('rescheduledOrders');
    const today = document.getElementById('todayOrders');
    const revenue = document.getElementById('totalRevenue');
    const overdueEl=document.getElementById('overdueOrders');
    const outstandingEl=document.getElementById('outstandingBalance');
    if(processing) processing.innerText = orders.filter(x=>x.status==='Processing').length;
    if(dispatched) dispatched.innerText = orders.filter(x=>['Dispatched','Out for Delivery','Ready for Dispatch'].includes(x.status)).length;
    if(rescheduled) rescheduled.innerText = orders.filter(x=>x.status==='Rescheduled').length;
    const todayKey = new Date().toDateString();
    if(today) today.innerText = orders.filter(order => new Date(order.bookingDateTime || order.createdAt || order.updated || 0).toDateString() === todayKey).length;
    if(revenue) revenue.innerText = formatAmount(orders.reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0));
    const overdue=orders.filter(isOverdue);
    if(overdueEl) overdueEl.innerText=overdue.length;
    const outstanding=orders.reduce((sum,o)=>sum+calculateBalance(o),0);
    if(outstandingEl) outstandingEl.innerText=formatAmount(outstanding);
    renderOperationsPanels(orders);
    renderRecentActivity(window._orders||orders);
    updateDashboardCharts(orders);
}
function renderOperationsPanels(orders){
    const overdueList=document.getElementById('overdueList');
    const openOrdersList=document.getElementById('openOrdersList');
    const monthlySalesSnapshot=document.getElementById('monthlySalesSnapshot');
    const overdue=orders.filter(isOverdue).sort((a,b)=>new Date(a.expectedDeliveryDateTime)-new Date(b.expectedDeliveryDateTime)).slice(0,6);
    if(overdueList) overdueList.innerHTML=overdue.length?overdue.map(o=>`<div class="ops-item overdue"><div><strong>${escapeHtml(o.id)} · ${escapeHtml(o.customer||'')}</strong><small>${escapeHtml(o.postcode||'-')} · Due ${escapeHtml(formatOrderDateTime(o.expectedDeliveryDateTime).date)}</small></div><span class="ops-badge">${escapeHtml(normalizeOrderStatus(o.status))}</span></div>`).join(''):'<div class="ops-empty">No overdue orders. Nice.</div>';
    const openOrders=orders.filter(order=>normalizeOrderStatus(order.status)==='Pending').sort((a,b)=>String(b.createdAt||b.bookingDateTime||b.id).localeCompare(String(a.createdAt||a.bookingDateTime||a.id))).slice(0,6);
    if(openOrdersList){
        openOrdersList.innerHTML=openOrders.length?openOrders.map(order=>`<div class="ops-item"><span><strong>${escapeHtml(order.customer||"Customer")} · ${escapeHtml(order.id)}</strong><small>${escapeHtml(order.phone||"No phone number")}</small></span><span class="ops-badge">Pending</span></div>`).join(""):`<div class="ops-empty">No pending orders.</div>`;
    }
    if(monthlySalesSnapshot){
        const now=new Date();
        const thisMonth=orders.filter(order=>{
            if(order.status==='Cancelled')return false;
            const raw=order.createdAt||order.bookingDateTime||order.bookingDate||order.updated;
            const date=raw?.toDate?raw.toDate():raw&&typeof raw==='object'&&Number.isFinite(raw.seconds)?new Date(raw.seconds*1000):new Date(raw||'');
            return !Number.isNaN(date.getTime())&&date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth();
        });
        const sales=thisMonth.reduce((sum,order)=>sum+(Number(order.totalAmount)||0),0);
        monthlySalesSnapshot.innerHTML=`<div class="payment-stat"><span>Sales this month</span><strong>${formatAmount(sales)}</strong></div><div class="payment-stat"><span>Orders this month</span><strong>${thisMonth.length}</strong></div>`;
    }
}

function renderRecentActivity(orders){
    const list=document.getElementById('recentActivityList');
    if(!list) return;
    const asDate=value=>{
        if(value?.toDate) return value.toDate();
        if(value&&typeof value==='object'&&Number.isFinite(value.seconds)) return new Date(value.seconds*1000);
        const date=new Date(value||'');
        return Number.isNaN(date.getTime())?null:date;
    };
    const recent=(orders||[]).map(order=>({order,date:asDate(order.updatedAt||order.updated||order.createdAt||order.bookingDateTime)}))
        .filter(item=>item.date)
        .sort((a,b)=>b.date-a.date)
        .slice(0,6);
    if(!recent.length){
        list.innerHTML='<li class="activity-empty">No order activity yet. New orders will appear here when available.</li>';
        return;
    }
    list.innerHTML=recent.map(({order,date})=>{
        const icon=order.status==='Delivered'?'fa-circle-check':order.status==='Cancelled'?'fa-circle-xmark':order.status==='Dispatched'||order.status==='Out for Delivery'?'fa-truck-fast':'fa-clipboard-list';
        const title=`${order.customer||'Customer'} · ${order.id||'Order'}`;
        const details=`Current status: ${normalizeOrderStatus(order.status)} · ${formatDateTimeValue(date,{dateStyle:'medium',timeStyle:'short',hour12:true})}`;
        return `<li><button class="activity-order" type="button" data-activity-order="${escapeHtml(order.id||'')}" aria-label="Open order ${escapeHtml(order.id||'')}"><i class="fa-solid ${icon}" aria-hidden="true"></i><span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(details)}</small></span><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button></li>`;
    }).join('');
    list.querySelectorAll('[data-activity-order]').forEach(button=>button.addEventListener('click',()=>{
        const order=(window._orders||[]).find(item=>item.id===button.dataset.activityOrder);
        if(order) openEditOrder(order);
    }));
}

const dashboardCharts = {};
function updateDashboardCharts(orders, periodDays = 7){
    const setEmptyState = (key, elementId, empty) => {
        const canvas=document.getElementById(elementId);
        const wrap=canvas?.closest('.chart-wrap');
        if(!canvas||!wrap) return;
        let state=wrap.querySelector('.chart-empty');
        if(empty){
            dashboardCharts[key]?.destroy();
            delete dashboardCharts[key];
            canvas.hidden=true;
            wrap.classList.add('is-empty');
            if(!state){
                state=document.createElement('div');
                state.className='chart-empty';
                state.innerHTML='<i class="fa-solid fa-chart-simple" aria-hidden="true"></i><span>No data available yet</span>';
                state.setAttribute('role','status');
                wrap.appendChild(state);
            }
        }else{
            state?.remove();
            canvas.hidden=false;
            wrap.classList.remove('is-empty');
        }
        return empty;
    };
    const chartAvailable=typeof Chart!=='undefined';
    const textColor = '#94A3B8';
    const gridColor = 'rgba(255,255,255,.07)';
    const baseOptions = { responsive:true, maintainAspectRatio:false, plugins:{ legend:{ labels:{ color:textColor, boxWidth:10, usePointStyle:true } } }, scales:{ x:{ ticks:{ color:textColor }, grid:{ display:false } }, y:{ beginAtZero:true, ticks:{ color:textColor, precision:0 }, grid:{ color:gridColor } } } };
    const createOrUpdate = (key, elementId, config) => {
        const canvas = document.getElementById(elementId);
        if(!canvas) return;
        if(dashboardCharts[key]) dashboardCharts[key].destroy();
        dashboardCharts[key] = new Chart(canvas, config);
    };
    const rangeDays=Math.max(1,Number(periodDays)||7);
    const todayKey=dateKeyInAppZone(new Date()),[todayYear,todayMonth,todayDay]=todayKey.split('-').map(Number);
    const rangeDates=Array.from({length:rangeDays},(_,index)=>new Date(Date.UTC(todayYear,todayMonth-1,todayDay-rangeDays+index+1,12)));
    const days=rangeDates.map(day=>rangeDays===7?formatDateValue(day,{weekday:'short'}):formatDateValue(day,{month:'numeric',day:'numeric'}));
    const weekly = rangeDates.map(day => orders.filter(order => dateKeyInAppZone(order.bookingDateTime || order.createdAt || order.updated) === dateKeyInAppZone(day)).length);
    const weeklyEmpty=setEmptyState('weekly','weeklyOrdersChart',weekly.every(value=>value===0));
    if(chartAvailable&&!weeklyEmpty) createOrUpdate('weekly', 'weeklyOrdersChart', { type:'line', data:{ labels:days, datasets:[{ label:'Orders', data:weekly, borderColor:'#3B82F6', backgroundColor:'rgba(59,130,246,.14)', fill:true, tension:.42, pointRadius:3, pointBackgroundColor:'#3B82F6' }] }, options:baseOptions });
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const monthly = months.map((_, index) => orders.filter(order => Number(dateKeyInAppZone(order.bookingDateTime || order.createdAt || 0).slice(5,7)) === index+1).reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0));
    const revenueEmpty=setEmptyState('revenue','monthlyRevenueChart',monthly.every(value=>value===0));
    if(chartAvailable&&!revenueEmpty) createOrUpdate('revenue', 'monthlyRevenueChart', { type:'bar', data:{ labels:months, datasets:[{ label:`Revenue (${window.businessSettings?.currency||'GBP'})`, data:monthly, backgroundColor:'rgba(16,185,129,.72)', borderRadius:6, borderSkipped:false }] }, options:baseOptions });
    const statusLabels = STATUS_SEQUENCE;
    const statusValues = statusLabels.map(status => orders.filter(order => order.status === status).length);
    const statusEmpty=setEmptyState('status','statusChart',statusValues.every(value=>value===0));
    if(chartAvailable&&!statusEmpty) createOrUpdate('status', 'statusChart', { type:'doughnut', data:{ labels:statusLabels, datasets:[{ data:statusValues, backgroundColor:['#F59E0B','#8B5CF6','#3B82F6','#10B981','#F97316','#06B6D4','#22C55E','#EF4444'], borderWidth:0, hoverOffset:7 }] }, options:{ responsive:true, maintainAspectRatio:false, cutout:'70%', plugins:{ legend:{ position:'bottom', labels:{ color:textColor, padding:14, boxWidth:9, usePointStyle:true } } } } });
    const delivered = orders.filter(order => order.status === 'Delivered').length;
    const total = orders.length;
    const performanceEmpty=setEmptyState('performance','deliveryPerformanceChart',total===0);
    if(chartAvailable&&!performanceEmpty) createOrUpdate('performance', 'deliveryPerformanceChart', { type:'bar', data:{ labels:['Delivered','Remaining'], datasets:[{ label:'Orders', data:[delivered, Math.max(0,total-delivered)], backgroundColor:['rgba(16,185,129,.8)','rgba(148,163,184,.28)'], borderRadius:8, borderSkipped:false }] }, options:{ ...baseOptions, plugins:{ legend:{ display:false } } } });
}

// Setup search and navigation
(function setupUI(){
    const globalInput = document.getElementById('globalSearchInput');
    const tableInput = document.getElementById('orderSearchInput');
    const ordersPageInput = document.getElementById('ordersPageSearch');
    const exportCsvBtn = document.getElementById('exportCsvBtn');
    const printOrdersBtn = document.getElementById('printOrdersBtn');
    let activeStatus = 'All';
    let activeSmart = 'All';

    function applyFilter(q){
        if(!window._orders) return;
        const term = (q||'').toLowerCase().trim();
        const filtered = window._orders.filter(o=>{
            const textMatches = (o.id||'').toLowerCase().includes(term)
                || (o.customer||'').toLowerCase().includes(term)
                || (o.phone||'').toLowerCase().includes(term)
                || (o.postcode||'').toLowerCase().includes(term)
                || (o.email||'').toLowerCase().includes(term)
                || (o.address||'').toLowerCase().includes(term)
                || (o.status||'').toLowerCase().includes(term)
                || (o.paymentStatus||'').toLowerCase().includes(term);
            const statusMatches = activeStatus === 'All' || (o.status || '').toLowerCase() === activeStatus.toLowerCase();
            const baseDate=o.expectedDeliveryDateTime||o.bookingDateTime||o.createdAt||o.updated;
            const smartMatches = activeSmart === 'All' || (activeSmart==='Today' && isSameDay(baseDate,new Date())) || (activeSmart==='Tomorrow' && isSameDay(baseDate,new Date(Date.now()+86400000))) || (activeSmart==='This Week' && isThisWeek(baseDate)) || (activeSmart==='Overdue' && isOverdue(o));
            return textMatches && statusMatches && smartMatches;
        });
        renderOrders(filtered);
    }

    if(globalInput){
        globalInput.addEventListener('input',(e)=> applyFilter(e.target.value));
        globalInput.addEventListener('keydown',event=>{
            if(event.key!=='Enter')return;
            event.preventDefault();
            applyFilter(globalInput.value);
            showAdminPage('orders');
        });
    }

    if(tableInput){
        tableInput.addEventListener('input',(e)=> applyFilter(e.target.value));
    }

    // Orders page specific search
    const ordersPageSearch = document.getElementById('ordersPageSearch');
    if(ordersPageInput) ordersPageInput.addEventListener('input',(e)=> applyFilter(e.target.value));

    const refreshOrdersBtn=document.getElementById('refreshOrdersBtn');
    if(refreshOrdersBtn && !refreshOrdersBtn.dataset.bound){
        refreshOrdersBtn.dataset.bound='1';
        refreshOrdersBtn.addEventListener('click',async()=>{
            refreshOrdersBtn.disabled=true;
            refreshOrdersBtn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Refreshing';
            try{ await loadOrders(); if(window._ordersLoaded)showCornerToast(`Orders refreshed · ${window._orders?.length||0} found.`,'success');else showCornerToast('Orders could not be refreshed. Please try again.','error'); }
            catch(error){showCornerToast(error.message||'Orders could not be refreshed. Please try again.','error');}
            finally{ refreshOrdersBtn.disabled=false; refreshOrdersBtn.innerHTML='<i class="fa-solid fa-arrows-rotate"></i> Refresh'; }
        });
    }
    if(exportCsvBtn){
        exportCsvBtn.addEventListener('click', () => {
            const rows = [['Order ID','Customer','Phone','Booking Date','Expected Delivery',`Price (${businessCurrencySymbol()})`,'Payment Method','Status','Address','Notes']];
            (window._orders || []).forEach(order => rows.push([order.id, order.customer || '', order.phone || '', order.bookingDateTime || order.createdAt || '', order.expectedDeliveryDateTime || '', order.totalAmount || '', order.paymentMethod || '', order.status || '', order.address || '', order.notes || '']));
            const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([csv], { type:'text/csv;charset=utf-8;' }));
            link.download = `space-crafting-interiors-orders-${new Date().toISOString().slice(0,10)}.csv`;
            link.click();
            URL.revokeObjectURL(link.href);
        });
    }
    if(printOrdersBtn) printOrdersBtn.addEventListener('click', () => window.print());

    document.querySelectorAll('[data-status-filter]').forEach(button => {
        button.addEventListener('click', () => {
            activeStatus = button.dataset.statusFilter || 'All';
            document.querySelectorAll('[data-status-filter]').forEach(item => item.classList.toggle('active', item === button));
            applyFilter(tableInput?.value || globalInput?.value || ordersPageInput?.value || '');
        });
    });

    document.querySelectorAll('[data-smart-filter]').forEach(button=>{
        button.addEventListener('click',()=>{
            activeSmart=button.dataset.smartFilter||'All'; activeStatus='All';
            document.querySelectorAll('.filter-btn').forEach(item=>item.classList.toggle('active', item===button));
            applyFilter(tableInput?.value || globalInput?.value || ordersPageInput?.value || '');
        });
    });

    let pageTransitionSequence=0;
    function showAdminPage(page,options={}){
        const target = document.getElementById(page+'Page');
        if(!target) {
            console.warn('Missing page container:', page+'Page');
            return;
        }
        const adminOnlyPages=new Set(['team','backup','recycle']);
        if(adminOnlyPages.has(page)&&!isAdmin()){
            showAdminToast('Administrator access is required to open this section.','error',{title:'Access restricted'});
            return;
        }
        if(page==='audit'&&!isManager()){
            showAdminToast('Manager or Administrator access is required to open Activity Log.','error',{title:'Access restricted'});
            return;
        }
        try{localStorage.setItem(`sci:last-page:${currentUid()}`,page);}catch(error){console.warn('Current section could not be saved:',error);}
        document.querySelectorAll('.menu li').forEach(li=>li.classList.remove('active'));
        const activeLink = document.querySelector(`.menu a[data-page="${page}"]`);
        if(activeLink) activeLink.parentElement.classList.add('active');
        document.querySelectorAll('.mobile-bottom-nav a[data-page]').forEach(link=>{
            link.classList.toggle('is-active',link.dataset.page===page);
            if(link.dataset.page===page)link.setAttribute('aria-current','page');
            else link.removeAttribute('aria-current');
        });
        const sequence=++pageTransitionSequence;
        const previous=options.instant?null:[...document.querySelectorAll('.page')].find(p=>p!==target&&!p.hidden&&getComputedStyle(p).display!=='none');
        const activateTarget=()=>{
          if(sequence!==pageTransitionSequence)return;
          previous?.getAnimations?.().forEach(animation=>animation.cancel());
          document.querySelectorAll('.page').forEach(p=>{
              p.classList.remove('active-page','page-enter');
              p.hidden=true;
              p.style.display='none';
          });
          target.classList.add('active-page');
          target.hidden=false;
          target.style.display='block';
          void target.offsetWidth;
          target.classList.add('page-enter');
          console.log('Showing page container:',target.id,'innerHTML len:',target.innerHTML.length);

          try{
            if(page === 'customers'){
                renderCustomersPage();
            }
            if(page === 'recycle'){
                renderRecycleBinPage();
            }
            if(page === 'settings'){
                renderSettingsPage();
            }
            if(page === 'team'){
                renderTeamPage();
            }
            if(page === 'orders'){
                if(window._orders) renderOrders(window._orders);
                else loadOrders().then(()=>{ if(window._orders) renderOrders(window._orders); });
            }
            if(page === 'invoices'){
                renderInvoicesPage(window._orders || []);
            }
            if(page === 'products'){
                renderProductsPage();
            }
            if(page === 'sales'){
                renderSalesPage(window._orders || []);
            }
            if(page === 'calendar'){
                renderDeliveryCalendar(window._orders || []);
            }
            if(page === 'reports'){
                renderReportsPage(window._orders || []);
            }
            if(page === 'performance'){
                renderPerformancePage();
            }
            if(page === 'audit'){
                renderAuditPage();
            }
          }catch(err){
              console.error('Renderer error for page',page,err);
              target.innerHTML=`<div style="color:#EF4444;padding:16px">Error loading page: ${err.message||err}</div>`;
          }
        };
        if(previous&&typeof previous.animate==='function'){
          previous.getAnimations().forEach(animation=>animation.cancel());
          const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          const exit=previous.animate(
            reducedMotion?[{opacity:1},{opacity:0}]:[{opacity:1,transform:'translateY(0) scale(1)'},{opacity:0,transform:'translateY(-9px) scale(.99)'}],
            {duration:reducedMotion?170:240,easing:reducedMotion?'ease-out':'ease-in',fill:'both'}
          );
          exit.finished.then(activateTarget).catch(()=>{});
        }else activateTarget();
    }
    // The mobile dock is wired outside this setup closure; expose only these
    // two navigation actions so its controls can use the existing page flow.
    window.__showAdminPage = showAdminPage;

    // --- Quick Order Actions: create/update/edit without page scrolling -------
    function closeQuickOrderModal(){
        const modal=document.getElementById('quickOrderModal');
        if(!modal) return;
        const holder=modal._holder;
        const node=modal.querySelector('.quick-moved-box');
        if(holder && node){ holder.parentNode.insertBefore(node,holder); }
        removeModalWithAnimation(modal,()=>document.body.classList.remove('modal-open'));
    }
    function openQuickOrderForm(mode){
        closeQuickOrderModal();
        const actions=document.querySelector('#dashboardPage .actions');
        if(!actions) return showAdminToast('Order action area is unavailable.','error');
        const boxes=actions.querySelectorAll(':scope > .box');
        const box=mode==='create'?boxes[0]:boxes[1];
        if(!box) return showAdminToast('Order form is unavailable.','error');
        showAdminPage('dashboard');
        const holder=document.createComment('quick-order-placeholder');
        box.parentNode.insertBefore(holder,box);
        box.classList.add('quick-moved-box');
        const modal=document.createElement('div');
        modal.id='quickOrderModal'; modal.className='quick-order-modal-backdrop'; modal._holder=holder;
        modal.innerHTML=`<div class="quick-order-modal" role="dialog" aria-modal="true" aria-labelledby="quickOrderTitle">
          <div class="quick-order-modal-header"><h2 id="quickOrderTitle"><i class="fa-solid fa-plus-circle"></i>Create New Order</h2><button class="quick-order-close" type="button" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div>
          <div class="quick-order-content"></div>
        </div>`;
        document.body.appendChild(modal);
        document.body.classList.add('modal-open');
        modal.querySelector('.quick-order-content').appendChild(box);
        modal.querySelector('.quick-order-close').addEventListener('click',closeQuickOrderModal);
        modal.addEventListener('click',e=>{if(e.target===modal)closeQuickOrderModal();});
        document.getElementById('customerName')?.focus();
    }
    window.__openQuickOrderForm = openQuickOrderForm;
    function openQuickEditOrders(){
        closeQuickOrderModal();
        showAdminPage('orders');
        const orders=Array.isArray(window._orders)?window._orders:[];
        const modal=document.createElement('div'); modal.id='quickOrderModal'; modal.className='quick-order-modal-backdrop';
        modal.innerHTML=`<div class="quick-order-modal" role="dialog" aria-modal="true" aria-labelledby="quickEditTitle">
          <div class="quick-order-modal-header"><h2 id="quickEditTitle"><i class="fa-solid fa-list-check"></i>Edit Orders</h2><button class="quick-order-close" type="button" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div>
          <div class="quick-edit-search"><input id="quickEditSearch" placeholder="Search order ID, customer or phone..." autocomplete="off"><button class="btn" id="quickEditRefresh" type="button"><i class="fa-solid fa-rotate"></i> Refresh</button></div>
          <div class="quick-edit-list" id="quickEditList"></div>
        </div>`;
        document.body.appendChild(modal);
        const list=modal.querySelector('#quickEditList'); const search=modal.querySelector('#quickEditSearch');
        function render(){
          const currentOrders=Array.isArray(window._orders)?window._orders:orders;
          const q=(search.value||'').trim().toLowerCase();
          const filtered=currentOrders.filter(o=>!q || [o.id,o.customer,o.phone,o.postcode,o.status].some(v=>String(v||'').toLowerCase().includes(q))).slice(0,100);
          list.innerHTML=filtered.length?filtered.map(o=>`<div class="quick-edit-row"><div><strong>${escapeHtml(o.id||'-')} · ${escapeHtml(o.customer||'Customer')}</strong><small>${escapeHtml(normalizeOrderStatus(o.status))} · ${escapeHtml(o.phone||'No phone')} · ${formatAmount(o.totalAmount??o.total??0)}</small></div><button class="btn quick-open-edit" data-id="${escapeHtml(o.id||'')}"><i class="fa-solid fa-pen"></i> Edit</button></div>`).join(''):`<div class="quick-empty"><i class="fa-solid fa-inbox"></i><br><br>No orders found.</div>`;
          list.querySelectorAll('.quick-open-edit').forEach(btn=>btn.addEventListener('click',()=>{const order=(window._orders||[]).find(x=>x.id===btn.dataset.id); if(order){closeQuickOrderModal(); openEditOrder(order);}}));
        }
        search.addEventListener('input',render);
        modal.querySelector('#quickEditRefresh').addEventListener('click',async()=>{await loadOrders(); render();});
        modal.querySelector('.quick-order-close').addEventListener('click',closeQuickOrderModal);
        modal.addEventListener('click',e=>{if(e.target===modal)closeQuickOrderModal();});
        render(); search.focus();
    }
    document.querySelectorAll('[data-quick-action]').forEach(a=>a.addEventListener('click',e=>{
        e.preventDefault(); const action=a.dataset.quickAction;
        if(action==='create') openQuickOrderForm('create');
        else if(action==='update') openQuickOrderForm('update');
        else openQuickEditOrders();
    }));

    const menuEl = document.querySelector('.menu');
    if(menuEl){
        menuEl.addEventListener('click', (e)=>{
            const a = e.target.closest('a[data-page]');
            if(!a) return;
            e.preventDefault();
            showAdminPage(a.dataset.page);
        });
    }

})();


function showProfessionalConfirm(message,title='Please confirm',confirmLabel='Continue'){
  return new Promise(resolve=>{
    const existing=document.getElementById('professionalConfirmModal'); if(existing) existing.remove();
    const modal=document.createElement('div'); modal.id='professionalConfirmModal'; modal.className='quick-order-modal-backdrop professional-confirm-backdrop';
    modal.innerHTML=`<div class="quick-order-modal" style="max-width:520px" role="dialog" aria-modal="true"><div class="quick-order-modal-header"><h2><i class="fa-solid fa-circle-question"></i>${escapeHtml(title)}</h2><button class="quick-order-close" type="button" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div><p style="color:#CBD5E1;line-height:1.6;margin-bottom:22px">${escapeHtml(message)}</p><div style="display:flex;justify-content:flex-end;gap:10px"><button class="btn" id="professionalConfirmCancel" type="button" style="background:#334155">Cancel</button><button class="btn" id="professionalConfirmOk" type="button">${escapeHtml(confirmLabel)}</button></div></div>`;
    document.body.appendChild(modal); let settled=false; const finish=v=>{if(settled)return;settled=true;removeModalWithAnimation(modal,()=>resolve(v));};
    modal.querySelector('.quick-order-close').onclick=()=>finish(false); modal.querySelector('#professionalConfirmCancel').onclick=()=>finish(false); modal.querySelector('#professionalConfirmOk').onclick=()=>finish(true); modal.onclick=e=>{if(e.target===modal)finish(false)};
    modal.querySelector('#professionalConfirmCancel').focus();
  });
}
function showProfessionalNotice(message,title='Done',type='success'){
    return new Promise(resolve=>showAdminToast(message,type,{title,onClose:resolve}));
}

function auditDetailsMarkup(details){
    let data=details;
    if(typeof data==='string'){try{data=JSON.parse(data);}catch{return `<span>${escapeHtml(data)}</span>`;}}
    if(!data||typeof data!=='object'||Array.isArray(data))return `<span class="audit-empty-detail">${escapeHtml(data==null?'No additional details':String(data))}</span>`;
    const labels={customer:'Customer',status:'Status',assignedTo:'Assigned to',fields:'Changed fields',email:'Email',role:'Role',active:'Account active',teamId:'Team',managerUid:'Manager',leaderUid:'Team leader',totalAmount:'Total',paymentStatus:'Payment'};
    const entries=Object.entries(data).filter(([key])=>!['teamId','managerUid','leaderUid'].includes(key));
    if(!entries.length)return '<span class="audit-empty-detail">No additional details</span>';
    return `<div class="audit-detail-list">${entries.map(([key,value])=>{
        const label=labels[key]||key.replace(/([A-Z])/g,' $1').replace(/^./,letter=>letter.toUpperCase());
        const formatted=Array.isArray(value)?value.join(', '):typeof value==='boolean'?value?'Yes':'No':value&&typeof value==='object'?JSON.stringify(value):String(value??'—');
        return `<div class="audit-detail"><b>${escapeHtml(label)}</b><span>${escapeHtml(formatted)}</span></div>`;
    }).join('')}</div>`;
}

function getNotificationReadIds(){
    try{const ids=JSON.parse(localStorage.getItem('notification-read:'+currentUid())||'[]');return Array.isArray(ids)?ids.filter(id=>typeof id==='string'):[];}catch{return []; }
}
function saveNotificationReadIds(ids){
    try{localStorage.setItem('notification-read:'+currentUid(),JSON.stringify([...new Set(ids)]));return true;}catch(error){console.warn('Unable to save notification read state:',error);return false;}
}
function renderNotifications(orders){
    const panel=document.getElementById('notificationPanel');
    const badge=document.getElementById('notificationBadge');
    if(!panel)return;
    const prefs=window.currentProfile?.notificationPreferences||{};
    const today=new Date();
    const items=[];
    (orders||[]).forEach(order=>{
        if(prefs.overdue!==false&&isOverdue(order)) items.push({id:'overdue:'+order.id+':'+(order.expectedDeliveryDateTime||''),order,icon:'fa-clock',title:'Overdue delivery',detail:(order.customer||order.id)+' \u00b7 Due '+formatOrderDateTime(order.expectedDeliveryDateTime).date});
        if(prefs.today!==false&&order.expectedDeliveryDateTime&&isSameDay(order.expectedDeliveryDateTime,today)&&!['Cancelled','Delivered'].includes(normalizeOrderStatus(order.status))) items.push({id:'today:'+order.id+':'+order.expectedDeliveryDateTime,order,icon:'fa-truck-fast',title:'Delivery scheduled today',detail:(order.customer||order.id)+' \u00b7 '+formatOrderDateTime(order.expectedDeliveryDateTime).time});
        if(prefs.balance!==false&&normalizeOrderStatus(order.status)==='Delivered'&&calculateBalance(order)>0) items.push({id:'balance:'+order.id+':'+(order.paidAmount||0),order,icon:'fa-coins',title:'Balance due',detail:(order.customer||order.id)+' \u00b7 '+formatAmount(calculateBalance(order))+' outstanding'});
    });
    const priority={'fa-clock':0,'fa-truck-fast':1,'fa-coins':2};
    const timestamp=item=>Date.parse(item.order.expectedDeliveryDateTime||item.order.updatedAt||item.order.updated||'')||0;
    items.sort((a,b)=>(priority[a.icon]-priority[b.icon])||(timestamp(b)-timestamp(a)));
    const readIds=new Set(getNotificationReadIds());
    const unread=items.filter(item=>!readIds.has(item.id));
    if(badge){badge.hidden=!unread.length;badge.textContent=unread.length>99?'99+':String(unread.length);badge.setAttribute('aria-label',unread.length+' unread notifications');}
    const markAllRead=panel.querySelector('#markNotificationsRead');if(markAllRead)markAllRead.disabled=!unread.length;
    window._notificationItems=unread;
    const header=panel.querySelector('.notification-panel-header');
    panel.innerHTML='';if(header)panel.appendChild(header);
    if(!unread.length){
        const empty=document.createElement('div');empty.className='notification-empty';
        const icon=document.createElement('i');icon.className='fa-regular fa-circle-check';icon.setAttribute('aria-hidden','true');
        const title=document.createElement('strong');title.textContent='All caught up';
        const message=document.createElement('small');message.textContent='No new delivery or payment alerts.';
        empty.append(icon,title,message);panel.appendChild(empty);
    }else{
        unread.slice(0,12).forEach(item=>{
            const button=document.createElement('button');button.type='button';button.className='notification-item';button.dataset.notificationOrder=item.order?.id||'';button.dataset.unread='true';
            const icon=document.createElement('i');icon.className='fa-solid '+item.icon;icon.setAttribute('aria-hidden','true');
            const content=document.createElement('span');const title=document.createElement('strong');title.textContent=item.title;const detail=document.createElement('small');detail.textContent=item.detail;content.append(title,detail);
            const unreadDot=document.createElement('b');unreadDot.className='notification-unread-dot';unreadDot.setAttribute('aria-label','Unread');
            button.append(icon,content,unreadDot);
            button.addEventListener('click',()=>{
                saveNotificationReadIds([...getNotificationReadIds(),item.id]);
                renderNotifications(window._orders||[]);
                window._setNotificationPanelOpen?.(false);
                const order=(window._orders||[]).find(entry=>entry.id===item.order?.id);
                if(order)openEditOrder(order);else document.querySelector('.menu a[data-page="orders"]')?.click();
            });
            panel.appendChild(button);
        });
    }
}
// Professional logout confirmation modal
function showLogoutModal(){
  let modal=document.getElementById('logoutConfirmModal');
  if(!modal){
    modal=document.createElement('div');
    modal.id='logoutConfirmModal';
    modal.className='logout-modal-backdrop';
    modal.innerHTML=`<div class="logout-modal" role="dialog" aria-modal="true" aria-labelledby="logoutModalTitle">
      <div class="logout-modal-icon"><i class="fa-solid fa-right-from-bracket"></i></div>
      <div class="logout-modal-content"><h3 id="logoutModalTitle">Sign out?</h3><p>Are you sure you want to sign out of your admin account?</p></div>
      <div class="logout-modal-actions"><button type="button" class="logout-cancel" id="logoutCancelBtn">Stay signed in</button><button type="button" class="logout-confirm" id="logoutConfirmBtn"><i class="fa-solid fa-arrow-right-from-bracket"></i> Sign out</button></div>
    </div>`;
    document.body.appendChild(modal);
    const close=()=>{modal.classList.remove('show');document.body.classList.remove('modal-open');};
    modal.addEventListener('click',e=>{if(e.target===modal)close();});
    document.getElementById('logoutCancelBtn').addEventListener('click',close);
    document.getElementById('logoutConfirmBtn').addEventListener('click',async()=>{
      const btn=document.getElementById('logoutConfirmBtn');
      btn.disabled=true; btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Signing out…';
      try{await signOut(auth);window.location.href='login.html';}
      catch(error){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-arrow-right-from-bracket"></i> Sign out';close();showAdminToast(error.message||'Unable to sign out.','error');}
    });
  }
  modal.classList.add('show'); document.body.classList.add('modal-open');
  setTimeout(()=>document.getElementById('logoutCancelBtn')?.focus(),50);
}
window.showLogoutModal=showLogoutModal;
function showAdminToast(message,type='success',options={}){
  const kind=['success','error','warning','info'].includes(type)?type:'info';
  let layer=document.getElementById('globalNoticeLayer');
  if(!layer){
    layer=document.createElement('div');layer.id='globalNoticeLayer';layer.className='global-notice-layer';layer.hidden=true;
    layer.innerHTML='<section class="global-notice" role="status" aria-live="polite" aria-atomic="true"><span class="global-notice-icon" aria-hidden="true"></span><div class="global-notice-copy"><strong class="global-notice-title"></strong><p class="global-notice-message"></p></div><button class="global-notice-close" type="button" aria-label="Dismiss notification"><i class="fa-solid fa-xmark"></i></button></section>';
    document.body.appendChild(layer);
    const card=layer.querySelector('.global-notice');let startX=0,startY=0;
    // Do not capture the pointer here: pointer capture retargets the close
    // button's click to the card in Chromium, making the X appear unresponsive.
    card.addEventListener('pointerdown',event=>{startX=event.clientX;startY=event.clientY;});
    card.addEventListener('pointerup',event=>{const dx=event.clientX-startX,dy=event.clientY-startY;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy))dismissGlobalNotice();});
    layer.querySelector('.global-notice-close').addEventListener('click',event=>{event.stopPropagation();dismissGlobalNotice();});
    layer.addEventListener('click',event=>{if(event.target===layer)dismissGlobalNotice();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!layer.hidden)dismissGlobalNotice();});
  }
  clearTimeout(window._globalNoticeTimer);
  if(typeof window._globalNoticeOnClose==='function')window._globalNoticeOnClose();
  window._globalNoticeOnClose=typeof options.onClose==='function'?options.onClose:null;
  const icon={success:'fa-circle-check',error:'fa-circle-exclamation',warning:'fa-triangle-exclamation',info:'fa-circle-info'}[kind];
  const title=options.title||({success:'Completed',error:'Action failed',warning:'Please note',info:'Information'}[kind]);
  const card=layer.querySelector('.global-notice');
  card.dataset.type=kind;card.setAttribute('role',kind==='error'?'alert':'status');
  card.querySelector('.global-notice-icon').innerHTML=`<i class="fa-solid ${icon}"></i>`;
  card.querySelector('.global-notice-title').textContent=title;
  card.querySelector('.global-notice-message').textContent=String(message||'');
  layer.hidden=false;requestAnimationFrame(()=>layer.classList.add('is-visible'));
  if(kind!=='error')window._globalNoticeTimer=setTimeout(dismissGlobalNotice,5000);
  return layer;
}
function dismissGlobalNotice(){
  const layer=document.getElementById('globalNoticeLayer');if(!layer||layer.hidden)return;
  clearTimeout(window._globalNoticeTimer);layer.classList.remove('is-visible');
  const callback=window._globalNoticeOnClose;window._globalNoticeOnClose=null;callback?.();
  setTimeout(()=>{if(!layer.classList.contains('is-visible'))layer.hidden=true;},180);
}
function showCornerToast(message,type='success'){
    let host=document.getElementById('cornerToastHost');
    if(!host){host=document.createElement('div');host.id='cornerToastHost';host.className='corner-toast-host';document.body.appendChild(host);}
    clearTimeout(window._cornerToastTimer);
    const toast=document.createElement('div');toast.className='corner-toast';toast.dataset.type=type==='error'?'error':'success';toast.setAttribute('role',type==='error'?'alert':'status');
    const icon=document.createElement('i');icon.className=`fa-solid ${type==='error'?'fa-circle-exclamation':'fa-circle-check'}`;icon.setAttribute('aria-hidden','true');
    const text=document.createElement('span');text.textContent=String(message||'');
    const close=document.createElement('button');close.type='button';close.className='corner-toast-close';close.setAttribute('aria-label','Dismiss notification');close.innerHTML='<i class="fa-solid fa-xmark"></i>';
    close.addEventListener('click',()=>dismissCornerToast(toast));toast.replaceChildren(icon,text,close);host.replaceChildren(toast);
    requestAnimationFrame(()=>toast.classList.add('is-visible'));
    if(type!=='error')window._cornerToastTimer=setTimeout(()=>dismissCornerToast(toast),5000);
}
function dismissCornerToast(toast=document.querySelector('.corner-toast')){
    if(!toast)return;clearTimeout(window._cornerToastTimer);toast.classList.remove('is-visible');setTimeout(()=>toast.remove(),300);
}
window.showAppNotice=showAdminToast;

function setupClickAnimations(){
    const interactive='button,a[href],[role="button"],input[type="button"],input[type="submit"],summary,[data-page]';
    const animate=element=>{
        if(!element||element.disabled||element.getAttribute('aria-disabled')==='true')return;
        if(element.classList.contains('click-feedback'))return;
        element.classList.remove('click-feedback');
        void element.offsetWidth;
        element.classList.add('click-feedback');
        clearTimeout(element._clickFeedbackTimer);
        element._clickFeedbackTimer=setTimeout(()=>element.classList.remove('click-feedback'),500);
    };
    document.addEventListener('click',event=>{
        const element=event.target instanceof Element?event.target.closest(interactive):null;
        if(element)animate(element);
    },true);
    document.addEventListener('change',event=>{
        const element=event.target instanceof Element?event.target.closest('select,input[type="checkbox"],input[type="radio"]'):null;
        if(element)animate(element);
    },true);
}

// Functional controls that are visible across the admin UI.
function setupAdminControls(){
    setupClickAnimations();
    bindCancellationToggle('orderStatus','createCancellationWrap','createCancellationReason');

    const logoutBtn=document.getElementById('logoutBtn'); logoutBtn?.addEventListener('click', ()=>showLogoutModal());

    const notificationBtn=document.getElementById('notificationBtn');
    const panel=document.getElementById('notificationPanel');
    const badge=document.getElementById('notificationBadge');
    let notificationCloseTimer=0;
    const setNotificationPanelOpen=open=>{
        if(!panel)return;
        clearTimeout(notificationCloseTimer);
        if(open){
            panel.hidden=false;panel.classList.remove('is-closing');
            requestAnimationFrame(()=>panel.classList.add('is-open'));
            notificationBtn?.setAttribute('aria-expanded','true');
            return;
        }
        if(panel.hidden)return;
        panel.classList.remove('is-open');panel.classList.add('is-closing');
        notificationBtn?.setAttribute('aria-expanded','false');
        notificationCloseTimer=window.setTimeout(()=>{panel.hidden=true;panel.classList.remove('is-closing');},190);
    };
    window._setNotificationPanelOpen=setNotificationPanelOpen;
    notificationBtn?.addEventListener('click',()=>{
        if(!panel) return; renderNotifications(window._orders||[]); setNotificationPanelOpen(panel.hidden);
    });
    document.getElementById('markNotificationsRead')?.addEventListener('click',()=>{
        const all=new Set([...getNotificationReadIds(),...(window._notificationItems||[]).map(item=>item.id)]);
        saveNotificationReadIds(all);
        renderNotifications(window._orders||[]);
        setNotificationPanelOpen(false);
    });
    document.addEventListener('click',e=>{ if(panel && !panel.hidden && !panel.contains(e.target) && !notificationBtn?.contains(e.target))setNotificationPanelOpen(false); });
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel&&!panel.hidden){setNotificationPanelOpen(false);notificationBtn?.focus();}});

    const mobileBtn=document.querySelector('.mobile-menu-btn');
    const sidebar=document.querySelector('aside');
    const moreBtn=document.querySelector('.mobile-more-btn');
    const drawerBackdrop=document.querySelector('.mobile-drawer-backdrop');
    const mobileSearch=document.querySelector('.top-search');
    const globalSearch=document.getElementById('globalSearchInput');
    mobileSearch?.addEventListener('click',event=>{
        if(window.matchMedia('(max-width: 700px)').matches&&event.target!==globalSearch)globalSearch?.focus();
    });
    const setDrawerOpen=open=>{
        sidebar?.classList.toggle('mobile-open',open);
        document.body.classList.toggle('mobile-nav-open',open);
        mobileBtn?.setAttribute('aria-expanded',String(open));
        moreBtn?.setAttribute('aria-expanded',String(open));
    };
    mobileBtn?.addEventListener('click',()=>setDrawerOpen(!sidebar?.classList.contains('mobile-open')));
    moreBtn?.addEventListener('click',()=>setDrawerOpen(!sidebar?.classList.contains('mobile-open')));
    drawerBackdrop?.addEventListener('click',()=>setDrawerOpen(false));
    document.addEventListener('keydown',event=>{if(event.key==='Escape')setDrawerOpen(false);});
    document.querySelectorAll('.menu a').forEach(a=>a.addEventListener('click',()=>setDrawerOpen(false)));
    document.querySelector('.mobile-bottom-nav')?.addEventListener('click',event=>{
        const link=event.target.closest('a[data-page]');
        if(link){
            event.preventDefault();
            // Use the same menu route as the desktop navigation so all page
            // permissions, active states and page hooks stay in sync.
            const menuLink=document.querySelector(`.menu a[data-page="${CSS.escape(link.dataset.page)}"]`);
            if(menuLink)menuLink.click();else window.__showAdminPage?.(link.dataset.page);
            return;
        }
        if(event.target.closest('[data-mobile-create]')){
            event.preventDefault();
            window.__openQuickOrderForm?.('create');
        }
    });

    // Chart period button is functional: cycle 7/30/90 days.
    const period=document.querySelector('.chart-period');
    const periods=[7,30,90]; let pi=0;
    period?.addEventListener('click',()=>{ pi=(pi+1)%periods.length; const days=periods[pi]; period.innerHTML=`Last ${days} days <i class="fa-solid fa-chevron-down"></i>`; updateDashboardCharts(window._orders||[],days); });
}
setupAdminControls();
window.__adminModuleReady = true;

// Initialise the signed-in staff profile before loading any orders.
setDefaultOrderDates();
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";
onAuthStateChanged(auth, async (user)=>{
  window.__adminAuthReady = true;
  if(!user){
    window.location.replace('login.html');
    return;
  }
  try{
    const profile=await loadCurrentProfile();
    window.__adminProfileReady = true;
    updateHeaderClock();
    if(profile && profile.active===false){
      document.body.innerHTML=`<div style="min-height:100vh;display:grid;place-items:center;background:#0F172A;color:#F8FAFC;font-family:Inter,sans-serif;padding:24px;text-align:center"><div style="max-width:520px;background:#1E293B;border:1px solid #334155;border-radius:18px;padding:28px"><h2>Account deactivated</h2><p style="color:#94A3B8;line-height:1.6">Your team account is currently inactive. Please contact the administrator to restore access.</p><button onclick="location.href='login.html'" style="margin-top:16px;padding:11px 16px;border:0;border-radius:9px;background:#EF4444;color:#fff;font-weight:700;cursor:pointer">Back to Login</button></div></div>`;
      return;
    }
    if(!profile){
      document.body.innerHTML='<div style="min-height:100vh;display:grid;place-items:center;background:#0F172A;color:#F8FAFC;font-family:Inter,sans-serif;padding:24px;text-align:center"><div style="max-width:620px;background:#1E293B;border:1px solid #334155;border-radius:18px;padding:28px"><h2>Account setup required</h2><p style="color:#94A3B8;line-height:1.6">Your account is not ready yet. Please contact your administrator to finish setting up access.</p><button onclick="location.reload()" style="margin-top:16px;padding:11px 16px;border:0;border-radius:9px;background:#3B82F6;color:#fff;font-weight:700;cursor:pointer">Refresh</button></div></div>';
      return;
    }
    const [businessResult,invoiceResult]=await Promise.allSettled([
      getDoc(doc(db,'settings','businessProfile')),
      getDoc(doc(db,'settings','invoicePreferences'))
    ]);
    if(businessResult.status==='fulfilled'&&businessResult.value.exists())window.businessSettings=businessResult.value.data();
    else if(businessResult.status==='rejected')console.warn('Business settings could not be loaded:',businessResult.reason);
    if(invoiceResult.status==='fulfilled'&&invoiceResult.value.exists())window.invoiceSettings=invoiceResult.value.data();
    else if(invoiceResult.status==='rejected')console.warn('Invoice settings could not be loaded:',invoiceResult.reason);
    applyCurrencyDisplay();
    applyThemePreference(profile.theme||localStorage.getItem(`theme:${currentUid()}`)||'dark');
    applyRoleUI();
    try{
      const lastPage=localStorage.getItem(`sci:last-page:${currentUid()}`);
      if(lastPage&&document.getElementById(`${lastPage}Page`))window.__showAdminPage?.(lastPage,{instant:true});
    }catch(error){console.warn('Last section could not be restored:',error);}
    applyOrderDefaults();
    await setupOrderAssignments();
    await setupOrderItemsBuilder();
    loadOrders();
  }catch(e){
    console.error('Profile initialization failed',e);
    window.__showAdminBootError?.('We could not load your account. Please refresh or contact your administrator.');
  }
});

// --- Sales Sheet ----------------------------------------------------
function salesDateValue(order, field){
    return order?.[field] || (field === 'bookingDateTime' ? order?.createdAt || order?.updated : '');
}
function salesMonthKey(order){
    const raw = salesDateValue(order, 'bookingDateTime');
    const key=dateKeyInAppZone(raw);
    return key?key.slice(0,7):'Unknown';
}
function salesMonthLabel(key){
    if(key === 'Unknown') return 'Unknown Date';
    const [year, month] = key.split('-').map(Number);
    return formatDateValue(new Date(Date.UTC(year,month-1,1,12)),{month:'long',year:'numeric'});
}
function salesDisplayDate(value){
    return formatDateValue(value,{day:'2-digit',month:'short',year:'numeric'});
}
function salesStatusClass(status){
    if(status === 'Delivered') return 'delivered';
    if(status === 'Rescheduled') return 'rescheduled';
    if(status === 'Cancelled') return 'cancelled';
    return 'active';
}
function getSalesGroups(orders){
    const groups = {};
    (orders || []).forEach(order => {
        const key = salesMonthKey(order);
        (groups[key] ||= []).push(order);
    });
    Object.values(groups).forEach(items => items.sort((a,b)=>new Date(salesDateValue(b,'bookingDateTime')||0)-new Date(salesDateValue(a,'bookingDateTime')||0)));
    return groups;
}
function renderSalesPage(orders){
    const select=document.getElementById('salesMonthSelect');
    const body=document.getElementById('salesSheetBody');
    if(!select || !body) return;
    const groups=getSalesGroups(orders);
    const keys=Object.keys(groups).sort((a,b)=>b.localeCompare(a));
    if(!keys.length) keys.push(new Date().toISOString().slice(0,7));
    const previous=select.value;
    select.innerHTML=keys.map(key=>`<option value="${escapeHtml(key)}">${escapeHtml(salesMonthLabel(key))}</option>`).join('');
    select.value=keys.includes(previous)?previous:keys[0];
    const draw=()=>{
        const key=select.value;
        const items=groups[key]||[];
        const title=document.getElementById('salesSheetTitle'); if(title) title.textContent=salesMonthLabel(key);
        const count=document.getElementById('salesOrderCount'); if(count) count.textContent=items.length;
        const delivered=document.getElementById('salesDeliveredCount'); if(delivered) delivered.textContent=items.filter(o=>o.status==='Delivered').length;
        const cancelled=document.getElementById('salesCancelledCount'); if(cancelled) cancelled.textContent=items.filter(o=>o.status==='Cancelled').length;
        const totalSales=items.reduce((sum,order)=>sum+(Number(order.totalAmount)||0),0);
        const totalPaid=items.reduce((sum,order)=>sum+getPaymentSummary(order).paid,0);
        const totalDue=items.reduce((sum,order)=>sum+calculateBalance(order),0);
        const revenueEl=document.getElementById('salesRevenueTotal');if(revenueEl)revenueEl.textContent=formatAmount(totalSales);
        const paidEl=document.getElementById('salesPaidTotal');if(paidEl)paidEl.textContent=formatAmount(totalPaid);
        const dueEl=document.getElementById('salesBalanceTotal');if(dueEl)dueEl.textContent=formatAmount(totalDue);
        if(!items.length){ body.innerHTML='<tr><td colspan="17" class="sales-empty"><i class="fa-solid fa-file-circle-xmark" style="font-size:24px;display:block;margin-bottom:8px"></i>No sales/orders in this month.</td></tr>'; return; }
        body.innerHTML=items.map((order,index)=>{
            return `<tr>
              <td class="sales-number-cell">${index+1}</td>
              <td><strong class="sales-id">${escapeHtml(order.id||'')}</strong></td>
              <td><strong>${escapeHtml(order.customer||'Not provided')}</strong></td>
              <td>${escapeHtml(order.phone||'Not provided')}</td>
              <td class="sales-wrap-cell">${escapeHtml(order.address||'Not provided')}</td>
              <td>${escapeHtml(order.floorNumber||'—')}</td>
              <td>${escapeHtml(salesDisplayDate(order.bookingDateTime||order.createdAt||order.updated))}</td>
              <td>${escapeHtml(salesDisplayDate(order.expectedDeliveryDateTime))}</td>
              <td>${escapeHtml(order.managerName||'—')}</td>
              <td>${escapeHtml(order.teamLeaderName||order.leaderName||'—')}</td>
              <td>${escapeHtml(order.memberName||order.assignedToName||'—')}</td>
              <td><span class="sales-status ${salesStatusClass(order.status)}">${escapeHtml(normalizeOrderStatus(order.status))}</span></td>
              <td class="sales-money-cell">${formatAmount(order.totalAmount)}</td>
              <td>${escapeHtml(order.paymentMethod||'Not provided')}</td>
              <td class="sales-money-cell">${formatAmount(getPaymentSummary(order).paid)}</td>
              <td class="sales-money-cell ${calculateBalance(order)>0?'balance-due':'balance-paid'}">${formatAmount(calculateBalance(order))}</td>
              <td class="sales-wrap-cell">${order.status==='Cancelled'?escapeHtml(getCancellationReason(order)||'Not provided'):'—'}</td>
            </tr>`;
        }).join('');
    };
    if(!select.dataset.bound){ select.dataset.bound='true'; select.addEventListener('change',draw); }
    const currentDownload=document.getElementById('downloadCurrentSalesBtn');
    if(currentDownload && !currentDownload.dataset.bound){ currentDownload.dataset.bound='true'; currentDownload.addEventListener('click',()=>downloadSalesWorkbook(window._orders||[], document.getElementById('salesMonthSelect')?.value, false)); }
    const currentPdf=document.getElementById('downloadCurrentSalesPdfBtn');
    if(currentPdf&&!currentPdf.dataset.bound){currentPdf.dataset.bound='true';currentPdf.addEventListener('click',()=>printSalesPdf(window._orders||[],document.getElementById('salesMonthSelect')?.value,false));}
    const allDownload=document.getElementById('downloadAllSalesBtn');
    if(allDownload && !allDownload.dataset.bound){ allDownload.dataset.bound='true'; allDownload.addEventListener('click',()=>downloadSalesWorkbook(window._orders||[], null, true)); }
    const allPdf=document.getElementById('downloadAllSalesPdfBtn');
    if(allPdf&&!allPdf.dataset.bound){allPdf.dataset.bound='true';allPdf.addEventListener('click',()=>printSalesPdf(window._orders||[],null,true));}
    draw();
}
function salesWorkbookRows(items){
    return items.map((order,index)=>[
        index+1,order.id||'',order.customer||'',order.phone||'',order.address||'',order.floorNumber||'',
        salesDisplayDate(order.bookingDateTime||order.createdAt||order.updated),salesDisplayDate(order.expectedDeliveryDateTime),
        order.managerName||'',order.teamLeaderName||order.leaderName||'',order.memberName||order.assignedToName||'',normalizeOrderStatus(order.status),
        Number(order.totalAmount)||0,order.paymentMethod||'',
        getPaymentSummary(order).paid,calculateBalance(order),order.status==='Cancelled'?getCancellationReason(order):''
    ]);
}
function styleSalesSheet(ws, rowCount){
    ws['!cols']=[{wch:6},{wch:22},{wch:24},{wch:17},{wch:34},{wch:10},{wch:18},{wch:18},{wch:22},{wch:22},{wch:22},{wch:15},{wch:15},{wch:22},{wch:15},{wch:17},{wch:34}];
    ws['!freeze']={xSplit:0,ySplit:3};
    if(rowCount>3) ws['!autofilter']={ref:`A3:Q${rowCount}`};
    const range=XLSX.utils.decode_range(ws['!ref']);
    for(let c=0;c<=16;c++){
        const cell=ws[XLSX.utils.encode_cell({r:0,c})];
        if(cell) cell.s={font:{bold:true,color:'172235',sz:12},fill:{fgColor:{rgb:'D6B875'}},alignment:{vertical:'center'}};
        const header=ws[XLSX.utils.encode_cell({r:2,c})];
        if(header) header.s={font:{bold:true,color:'FFFFFF',sz:11},fill:{fgColor:{rgb:'0F172A'}},alignment:{vertical:'center'}};
    }
    for(let r=3;r<=range.e.r;r++){
        const statusCell=ws[`L${r}`];
        if(statusCell){
            let fill='3B82F6'; const color='FFFFFF';
            if(statusCell.v==='Delivered')fill='059669'; else if(statusCell.v==='Cancelled')fill='DC2626'; else if(statusCell.v==='Pending')fill='D97706';
            statusCell.s={font:{bold:true,color},fill:{fgColor:{rgb:fill}},alignment:{horizontal:'center'}};
        }
        for(let c=0;c<=16;c++){
            const cell=ws[XLSX.utils.encode_cell({r,c})];
            if(cell && !cell.s) cell.s={fill:{fgColor:{rgb:r%2===0?'F4F6F9':'FFFFFF'}},alignment:{vertical:'center',wrapText:true}};
        }
    }
    ws['!rows']=[{hpt:28},{hpt:6},{hpt:22}];
}
function buildSalesSheet(items,label){
    const rows=[['SPACE CRAFTING INTERIORS - SALES SHEET'],[label],['#','Order ID','Customer Name','Phone','Address','Floor','Booking Date','Delivery Date','Manager','Team Leader','Member','Status',`Total (${businessCurrencySymbol()})`,'Payment Method',`Paid (${businessCurrencySymbol()})`,`Balance Due (${businessCurrencySymbol()})`,'Cancellation'],...salesWorkbookRows(items)];
    const ws=XLSX.utils.aoa_to_sheet(rows);
    ws['!merges']=[{s:{r:0,c:0},e:{r:0,c:16}},{s:{r:1,c:0},e:{r:1,c:16}}];
    ws['A1'].s={font:{bold:true,color:'172235',sz:16},fill:{fgColor:{rgb:'D6B875'}},alignment:{vertical:'center'}};
    ws['A2'].s={font:{bold:true,color:'172235',sz:11},fill:{fgColor:{rgb:'F4F6F9'}},alignment:{vertical:'center'}};
    styleSalesSheet(ws, rows.length);
    return ws;
}
function downloadSalesWorkbook(orders, selectedKey, allMonths){
    if(typeof XLSX==='undefined'){ showAdminToast('Excel export library is still loading. Please try again.','error'); return; }
    const groups=getSalesGroups(orders);
    const wb=XLSX.utils.book_new();
    const keys=Object.keys(groups).sort((a,b)=>b.localeCompare(a));
    if(!keys.length){ showAdminToast('There are no orders to export yet.','error'); return; }
    try{if(allMonths){
        const summaryRows=[['SPACE CRAFTING INTERIORS - SALES SUMMARY'],['Generated',formatDateTimeValue(new Date(),{hour:'numeric',minute:'2-digit',hour12:true})],['Month','Orders','Delivered','Cancelled',`Revenue (${businessCurrencySymbol()})`,`Paid (${businessCurrencySymbol()})`,`Balance Due (${businessCurrencySymbol()})`]];
        keys.forEach(key=>{const items=groups[key];summaryRows.push([salesMonthLabel(key),items.length,items.filter(o=>o.status==='Delivered').length,items.filter(o=>o.status==='Cancelled').length,items.reduce((s,o)=>s+(Number(o.totalAmount)||0),0),items.reduce((s,o)=>s+getPaymentSummary(o).paid,0),items.reduce((s,o)=>s+calculateBalance(o),0)]);});
        const summary=XLSX.utils.aoa_to_sheet(summaryRows); summary['!cols']=[{wch:24},{wch:12},{wch:14},{wch:14},{wch:15},{wch:15},{wch:18}]; summary['!freeze']={xSplit:0,ySplit:3}; summary['A1'].s={font:{bold:true,color:'172235',sz:16},fill:{fgColor:{rgb:'D6B875'}}}; summary['A3'].s={font:{bold:true,color:'FFFFFF'},fill:{fgColor:{rgb:'172235'}}}; XLSX.utils.book_append_sheet(wb,summary,'Sales Summary');
        keys.forEach(key=>XLSX.utils.book_append_sheet(wb,buildSalesSheet(groups[key],salesMonthLabel(key)),safeSheetName(salesMonthLabel(key))));
        XLSX.writeFile(wb,`Space-Crafting-Interiors-Sales-${new Date().getFullYear()}.xlsx`);
    } else {
        const key=selectedKey||keys[0]; const items=groups[key]||[]; const ws=buildSalesSheet(items,salesMonthLabel(key)); XLSX.utils.book_append_sheet(wb,ws,safeSheetName(salesMonthLabel(key))); XLSX.writeFile(wb,`Space-Crafting-Interiors-Sales-${safeFileName(salesMonthLabel(key))}.xlsx`);
    }
    showAdminToast('Sales workbook downloaded successfully.','success');
    }catch(error){console.error('Sales workbook export failed:',error);showAdminToast(error.message||'Sales workbook could not be exported.','error');}
}
function printSalesPdf(orders,selectedKey,allMonths){
    const groups=getSalesGroups(orders);
    const keys=Object.keys(groups).sort((a,b)=>b.localeCompare(a));
    if(!keys.length){showAdminToast('There are no sales to save yet.','error');return;}
    const selectedKeys=allMonths?keys:[selectedKey||keys[0]];
    const months=selectedKeys.filter(key=>groups[key]?.length);
    if(!months.length){showAdminToast('There are no orders in this month.','error');return;}
    const printWindow=window.open('','_blank','width=1200,height=850');
    if(!printWindow){showAdminToast('Allow pop-ups to create the Sales Sheet PDF.','error');return;}
    const headers=['#','Order ID','Customer','Phone','Address','Floor','Booked','Delivery','Manager','Team Leader','Member','Status',`Total (${businessCurrencySymbol()})`,'Payment','Paid',`Due (${businessCurrencySymbol()})`,'Cancellation'];
    const sections=months.map((key,monthIndex)=>{
        const items=groups[key];
        const summary={
            total:items.reduce((sum,order)=>sum+(Number(order.totalAmount)||0),0),
            paid:items.reduce((sum,order)=>sum+getPaymentSummary(order).paid,0),
            due:items.reduce((sum,order)=>sum+calculateBalance(order),0),
            delivered:items.filter(order=>normalizeOrderStatus(order.status)==='Delivered').length
        };
        const rows=salesWorkbookRows(items).map(row=>`<tr>${row.map((value,index)=>{
            const display=[12,14,15].includes(index)?formatAmount(value):value;
            const statusClass=index===11?` class="status ${salesStatusClass(value)}"`:'';
            return `<td${statusClass}>${escapeHtml(display??'')}</td>`;
        }).join('')}</tr>`).join('');
        return `<section class="month-sheet ${monthIndex?'page-break':''}">
          <header class="report-header"><div><div class="eyebrow">Space Crafting Interiors · Sales Report</div><h1>${escapeHtml(salesMonthLabel(key))}</h1><p>${allMonths?'All orders in this booking month':'Monthly order and payment summary'}</p></div><div class="report-meta"><strong>${items.length} orders</strong><span>Generated ${escapeHtml(formatDateTimeValue(new Date(),{day:'2-digit',month:'short',year:'numeric'}))}</span></div></header>
          <div class="summary-grid"><div><span>Total sales</span><strong>${formatAmount(summary.total)}</strong></div><div><span>Paid</span><strong>${formatAmount(summary.paid)}</strong></div><div><span>Balance due</span><strong>${formatAmount(summary.due)}</strong></div><div><span>Delivered</span><strong>${summary.delivered}</strong></div></div>
          <table><thead><tr>${headers.map(label=>`<th>${escapeHtml(label)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="12">Month total</td><td>${formatAmount(summary.total)}</td><td></td><td>${formatAmount(summary.paid)}</td><td>${formatAmount(summary.due)}</td><td></td></tr></tfoot></table>
          <footer>Confidential business report · Space Crafting Interiors</footer>
        </section>`;
    }).join('');
    printWindow.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Space Crafting Interiors Sales ${allMonths?'All Months':escapeHtml(salesMonthLabel(months[0]))}</title><style>
      *{box-sizing:border-box}body{margin:0;padding:16px;background:#eef2f6;color:#172235;font:10px/1.4 Inter,Arial,sans-serif}.month-sheet{max-width:1600px;margin:0 auto 24px;padding:22px;background:#fff;border:1px solid #dce3ed;border-radius:12px;box-shadow:0 10px 30px rgba(17,34,53,.08)}.report-header{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;padding-bottom:16px;border-bottom:2px solid #d6b875}.eyebrow{text-transform:uppercase;letter-spacing:.12em;font-size:9px;font-weight:800;color:#9a7834}.report-header h1{margin:4px 0;font-size:22px;line-height:1.2;color:#172235}.report-header p,.report-meta span{margin:0;color:#64748b}.report-meta{text-align:right}.report-meta strong,.report-meta span{display:block}.summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:14px 0}.summary-grid>div{padding:9px 11px;border:1px solid #e1e7ef;border-radius:8px;background:#f8fafc}.summary-grid span,.summary-grid strong{display:block}.summary-grid span{color:#66758a;font-size:8px;text-transform:uppercase;letter-spacing:.07em;font-weight:700}.summary-grid strong{margin-top:3px;font-size:14px;color:#172235;font-variant-numeric:tabular-nums}table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}th{background:#172235;color:#fff;text-align:left;font-size:7px;text-transform:uppercase;letter-spacing:.03em}th,td{padding:5px 4px;border:1px solid #dfe5ec;vertical-align:top;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#f8fafc}td:nth-child(1){text-align:center}td:nth-child(14){font-weight:700}.status{color:#365b92}.status.delivered{color:#14775d}.status.cancelled{color:#b83e4b}.status.active{color:#9a7023}tfoot{display:table-footer-group}tfoot td{background:#f0f3f7;font-weight:800}footer{margin-top:14px;padding-top:8px;border-top:1px solid #e1e7ef;color:#738197;font-size:8px;text-align:right}.page-break{break-before:page;page-break-before:always}@page{size:A3 landscape;margin:8mm}@media print{body{padding:0;background:#fff}.month-sheet{max-width:none;margin:0;padding:0;border:0;border-radius:0;box-shadow:none;break-inside:auto;page-break-inside:auto}tr{break-inside:avoid;page-break-inside:avoid}thead{display:table-header-group}tfoot{display:table-footer-group}footer{position:static}}
      @media(max-width:700px){body{padding:8px}.month-sheet{padding:12px}.report-header{gap:8px}.summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      </style></head><body>${sections}<script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250));<\/script></body></html>`);
    printWindow.document.close();
    showAdminToast('Sales Sheet print dialog opened. Select Save as PDF to create the PDF file.','success');
}
function safeSheetName(name){ return String(name).replace(/[\\/?*\[\]:]/g,'').slice(0,31) || 'Sales'; }
function safeFileName(name){ return String(name).replace(/[^a-z0-9_-]+/gi,'-').replace(/^-|-$/g,'') || 'Month'; }

function renderInvoicesPage(orders){
    const tbody = document.getElementById('invoicesBody');
    if(!tbody) return;
    const draw = (items) => {
        if(!items.length){
            tbody.innerHTML = '<tr><td colspan="8" style="padding:20px;text-align:center;color:var(--muted);">No invoices found.</td></tr>';
            return;
        }
        tbody.innerHTML = items.map(order => {
            const booking = formatOrderDateTime(order.bookingDateTime || order.createdAt || order.updated);
            const payment = getPaymentSummary(order);
            return `<tr><td>${escapeHtml(order.id)}</td><td>${escapeHtml(order.customer || '-')}</td><td>${escapeHtml(booking.full)}</td><td>${formatAmount(payment.total)}</td><td>${escapeHtml(order.paymentMethod || '-')}<div class="payment-badge ${payment.status.toLowerCase().replace(/\s+/g,'-')}">${escapeHtml(payment.status)}</div></td><td><span class="badge ${order.status === 'Delivered' ? 'delivered' : order.status === 'Rescheduled' ? 'rescheduled' : order.status === 'Cancelled' ? 'cancelled' : normalizeOrderStatus(order.status) === 'Pending' ? 'pending' : 'processing'}">${escapeHtml(normalizeOrderStatus(order.status))}</span></td><td class="${calculateBalance(order)>0?'balance-due':'balance-paid'}">${formatAmount(calculateBalance(order))}</td><td><button class="invoicePagePrintBtn action-btn invoice-btn" data-id="${escapeHtml(order.id)}"><i class="fa-solid fa-file-invoice"></i> Print / Save PDF</button></td></tr>`;
        }).join('');
        tbody.querySelectorAll('.invoicePagePrintBtn').forEach(button => button.addEventListener('click', () => printInvoice((window._orders || []).find(order => order.id === button.dataset.id))));
    };
    draw(orders);
    const search = document.getElementById('invoiceSearchInput');
    if(search && !search.dataset.bound){
        search.dataset.bound = 'true';
        search.addEventListener('input', event => {
            const term = event.target.value.trim().toLowerCase();
            draw((window._orders || []).filter(order => !term || order.id.toLowerCase().includes(term) || (order.customer || '').toLowerCase().includes(term)));
        });
    }
}

function renderDeliveryCalendar(orders){
    const cal=document.getElementById('deliveryCalendar'); const title=document.getElementById('calendarTitle'); const count=document.getElementById('calendarDeliveryCount');
    if(!cal||!title) return;
    if(!window._calendarDate) window._calendarDate=new Date();
    const base=new Date(window._calendarDate); base.setDate(1);
    const titleDate=new Date(base);titleDate.setDate(15);title.textContent=formatDateValue(titleDate,{month:'long',year:'numeric'});
    const firstDay=(base.getDay()+6)%7; const daysInMonth=new Date(base.getFullYear(),base.getMonth()+1,0).getDate();
    const prevDays=new Date(base.getFullYear(),base.getMonth(),0).getDate(); const total=Math.ceil((firstDay+daysInMonth)/7)*7;
    const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    let html=weekdays.map(d=>`<div class="calendar-weekday">${d}</div>`).join(''); let visible=0;
    for(let i=0;i<total;i++){
        let dayNum, date;
        if(i<firstDay){ dayNum=prevDays-firstDay+i+1; date=new Date(base.getFullYear(),base.getMonth()-1,dayNum); }
        else if(i<firstDay+daysInMonth){ dayNum=i-firstDay+1; date=new Date(base.getFullYear(),base.getMonth(),dayNum); visible++; }
        else { dayNum=i-(firstDay+daysInMonth)+1; date=new Date(base.getFullYear(),base.getMonth()+1,dayNum); }
        const events=orders.filter(o=>isSameDay(o.expectedDeliveryDateTime,date));
        html+=`<div class="calendar-day ${date.getMonth()!==base.getMonth()?'muted-day':''} ${isSameDay(date,new Date())?'today':''}"><div class="calendar-day-number">${dayNum}</div>${events.slice(0,4).map(o=>`<div class="calendar-event ${o.status==='Delivered'?'delivered':o.status==='Rescheduled'?'rescheduled':o.status==='Cancelled'?'cancelled':''}" data-calendar-order="${escapeHtml(o.id)}"><strong>${escapeHtml(o.customer||o.id)}</strong><small>${escapeHtml(formatOrderDateTime(o.expectedDeliveryDateTime).time)} · ${escapeHtml(normalizeOrderStatus(o.status))}</small></div>`).join('')}${events.length>4?`<small style="color:var(--muted)">+${events.length-4} more</small>`:''}</div>`;
    }
    cal.innerHTML=html;
    const monthEvents=orders.filter(o=>{const d=new Date(o.expectedDeliveryDateTime||'');return !Number.isNaN(d.getTime())&&d.getFullYear()===base.getFullYear()&&d.getMonth()===base.getMonth()}); if(count) count.textContent=`${monthEvents.length} deliveries`;
    cal.querySelectorAll('[data-calendar-order]').forEach(el=>el.addEventListener('click',()=>openEditOrder((window._orders||[]).find(o=>o.id===el.dataset.calendarOrder))));
    document.getElementById('calendarPrev')?.addEventListener('click',()=>{base.setMonth(base.getMonth()-1);window._calendarDate=base;renderDeliveryCalendar(window._orders||[]);},{once:true});
    document.getElementById('calendarNext')?.addEventListener('click',()=>{base.setMonth(base.getMonth()+1);window._calendarDate=base;renderDeliveryCalendar(window._orders||[]);},{once:true});
    document.getElementById('calendarToday')?.addEventListener('click',()=>{window._calendarDate=new Date();renderDeliveryCalendar(window._orders||[]);},{once:true});
}
function renderReportsPage(orders){
    const grid=document.getElementById('reportSummaryGrid'); const list=document.getElementById('reportAttentionList'); if(!grid||!list) return;
    const revenue=orders.reduce((s,o)=>s+(Number(o.totalAmount)||0),0), paid=orders.reduce((s,o)=>s+getPaymentSummary(o).paid,0), balance=orders.reduce((s,o)=>s+calculateBalance(o),0); const delivered=orders.filter(o=>o.status==='Delivered').length; const overdue=orders.filter(isOverdue).length; const cancelled=orders.filter(o=>o.status==='Cancelled').length; const onTime=orders.filter(o=>o.status==='Delivered').length ? Math.round(delivered/Math.max(1,delivered+overdue)*100) : 0;
    grid.innerHTML=`<div class="report-stat"><span>Total Sales</span><strong>${formatAmount(revenue)}</strong><small>${orders.length} total orders</small></div><div class="report-stat"><span>Collected</span><strong>${formatAmount(paid)}</strong><small>Paid to date</small></div><div class="report-stat"><span>Balance Due</span><strong>${formatAmount(balance)}</strong><small>Outstanding customer balance</small></div><div class="report-stat"><span>Delivery Health</span><strong>${onTime}%</strong><small>${delivered} delivered · ${overdue} overdue</small></div><div class="report-stat"><span>Cancelled</span><strong>${cancelled}</strong><small>${orders.length?Math.round(cancelled/orders.length*100):0}% of orders</small></div><div class="report-stat"><span>Average Order</span><strong>${formatAmount(orders.length?revenue/orders.length:0)}</strong><small>Average order value</small></div><div class="report-stat"><span>Unpaid</span><strong>${orders.filter(o=>(getPaymentSummary(o).status)==='Unpaid').length}</strong><small>Payment follow-up</small></div><div class="report-stat"><span>Out for Delivery</span><strong>${orders.filter(o=>o.status==='Out for Delivery').length}</strong><small>Currently on the road</small></div>`;
    const attention=orders.filter(o=>isOverdue(o)||o.status==='Cancelled'||calculateBalance(o)>0).sort((a,b)=>Number(isOverdue(b))-Number(isOverdue(a))).slice(0,12);
    list.innerHTML=attention.length?attention.map(o=>`<div class="ops-item ${isOverdue(o)?'overdue':''}"><div><strong>${escapeHtml(o.id)} · ${escapeHtml(o.customer||'')}</strong><small>${isOverdue(o)?'Overdue delivery':o.status==='Cancelled'?'Cancelled order':`Balance due ${formatAmount(calculateBalance(o))}`}</small></div><span class="ops-badge">${escapeHtml(normalizeOrderStatus(o.status))}</span></div>`).join(''):'<div class="ops-empty">No attention items right now.</div>';
    const exportBtn=document.getElementById('exportReportBtn'); if(exportBtn&&!exportBtn.dataset.bound){exportBtn.dataset.bound='true';exportBtn.addEventListener('click',()=>{const rows=[['Order ID','Customer','Postcode','Booking Date','Delivery Date','Status','Payment Status','Total','Paid','Balance','Overdue','Cancellation Reason']];orders.forEach(o=>rows.push([o.id,o.customer||'',o.postcode||'',salesDisplayDate(o.bookingDateTime||o.createdAt||o.updated),salesDisplayDate(o.expectedDeliveryDateTime),normalizeOrderStatus(o.status),getPaymentSummary(o).status,o.totalAmount||0,getPaymentSummary(o).paid,calculateBalance(o),isOverdue(o)?'Yes':'No',getCancellationReason(o)]));const csv=rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));a.download=`space-crafting-interiors-report-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(a.href);});}
}

function renderCustomersPage_legacy(){
        const container = document.getElementById('customersPage');
        if(!container) return;
        const box = container.querySelector('.box') || container;
        const orders = window._orders || [];
        const map = {};
        orders.forEach(o=>{
                const name = (o.customer||'Unknown').toUpperCase();
                if(!map[name]) map[name] = { name: o.customer||'Unknown', phone: o.phone||'', count:0, ids:[] };
                map[name].count++;
                map[name].ids.push(o.id);
        });
        const customers = Object.values(map).sort((a,b)=> b.count - a.count);

        let html = `
            <h2><i class="fa-solid fa-users"></i> Customers</h2>
            <p style="color:#94A3B8;margin-top:10px;">List of customers and quick actions.</p>
            <div style="margin-top:16px;">
                <table style="width:100%;border-collapse:collapse;">
                    <thead><tr><th style="text-align:left;padding:10px;color:var(--muted)">Customer</th><th style="padding:10px;color:var(--muted)">Phone</th><th style="padding:10px;color:var(--muted)">Orders</th><th style="padding:10px;color:var(--muted)">Action</th></tr></thead>
                    <tbody>
        `;

        customers.forEach(c=>{
                html += `<tr style="border-bottom:1px solid var(--border)"><td style="padding:10px">${escapeHtml(c.name)}</td><td style="padding:10px">${escapeHtml(c.phone)}</td><td style="padding:10px">${c.count}</td><td style="padding:10px"><button class="btn small viewCustomer" data-name="${escapeHtml(c.name)}">View Orders</button></td></tr>`;
        });

        html += `</tbody></table></div>`;
        box.innerHTML = html;

        // wire view buttons
        box.querySelectorAll('.viewCustomer').forEach(btn=>{
                btn.addEventListener('click', ()=>{
                        const name = btn.dataset.name;
                        const filtered = (window._orders||[]).filter(o=> (o.customer||'').toUpperCase() === name);
                        // switch to Orders page and render
                        document.querySelectorAll('.menu li').forEach(li=>li.classList.remove('active'));
                        const ordersMenu = document.querySelector('.menu a[data-page="orders"]');
                        if(ordersMenu) ordersMenu.parentElement.classList.add('active');
                        document.querySelectorAll('.page').forEach(p=> p.style.display = 'none');
                        const ordersPage = document.getElementById('ordersPage');
                        if(ordersPage) ordersPage.style.display = '';
                        renderOrders(filtered);
                });
        });
}


function roleKeyForStaff(user){return normalizeStaffRole(user);}
function canManageStaffAccount(user){
    if(!user||user.uid===currentUid())return false;
    if(isAdmin())return true;
    const role=roleKeyForStaff(user);
    if(userRole()==='manager')return ['team_leader','user'].includes(role)&&(user.managerUid===currentUid()||user.teamId===currentUid());
    if(userRole()==='team_leader')return role==='user'&&user.leaderUid===currentUid();
    return false;
}
function openStaffAccountEditor(user,users){
    if(!canManageStaffAccount(user))return;
    document.getElementById('staffAccountEditModal')?.remove();
    const roleOf=roleKeyForStaff;
    const managers=users.filter(u=>u.uid!==user.uid&&(roleOf(u)==='manager'||roleOf(u)==='admin'));
    const leaders=users.filter(u=>u.uid!==user.uid&&(roleOf(u)==='team_leader'||roleOf(u)==='manager'));
    const modal=document.createElement('div');modal.id='staffAccountEditModal';modal.className='quick-order-modal-backdrop';
    modal.innerHTML=`<div class="quick-order-modal" style="max-width:560px" role="dialog" aria-modal="true"><div class="quick-order-modal-header"><h2><i class="fa-solid fa-user-pen"></i> Edit staff account</h2><button class="quick-order-close" type="button" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div><form id="staffAccountEditForm" class="team-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="team-field"><label for="staffEditName">Display name</label><input id="staffEditName" required value="${escapeHtml(user.name||'')}"></div><div class="team-field"><label>Sign-in email</label><input disabled value="${escapeHtml(user.email||'')}"></div><div class="team-field"><label for="staffEditRole">Role</label><select id="staffEditRole"><option value="admin">Administrator</option><option value="manager">Manager</option><option value="team_leader">Team Leader</option><option value="user">Member</option></select></div><div class="team-field"><label for="staffEditCommission">Commission rate (%)</label><input id="staffEditCommission" type="number" min="0" max="100" step="0.1" value="${escapeHtml(user.commissionRate||0)}"></div><div class="team-field" id="staffEditManagerWrap"><label for="staffEditManager">Manager</label><select id="staffEditManager"><option value="">Select Manager</option>${managers.map(person=>`<option value="${escapeHtml(person.uid)}">${escapeHtml(person.name||person.email||'Manager')} · ${roleOf(person)==='admin'?'Administrator':'Manager'}</option>`).join('')}</select></div><div class="team-field" id="staffEditLeaderWrap"><label for="staffEditLeader">Team Leader</label><select id="staffEditLeader"><option value="">Select Team Leader</option></select></div><label class="settings-check" style="grid-column:1/-1"><input id="staffEditActive" type="checkbox" ${user.active===false?'':'checked'}> Account active</label><div style="grid-column:1/-1;display:flex;justify-content:flex-end;gap:9px"><button class="btn" type="button" id="staffEditCancel">Cancel</button><button class="btn" type="submit"><i class="fa-solid fa-floppy-disk"></i> Save account</button></div></form></div>`;
    document.body.appendChild(modal);
    const roleSelect=modal.querySelector('#staffEditRole'),managerSelect=modal.querySelector('#staffEditManager'),leaderSelect=modal.querySelector('#staffEditLeader');
    roleSelect.value=roleOf(user);
    const actorRole=userRole();
    if(actorRole==='manager'){roleSelect.innerHTML='<option value="team_leader">Team Leader</option><option value="user">Member</option>';roleSelect.value=roleOf(user);}
    if(actorRole==='team_leader'){roleSelect.innerHTML='<option value="user">Member</option>';roleSelect.disabled=true;}
    if(actorRole!=='admin'){
        const managerUid=actorRole==='manager'?currentUid():(window.currentProfile?.managerUid||window.currentProfile?.teamId||currentUid());
        if(managerUid&&!managerSelect.querySelector(`option[value="${CSS.escape(managerUid)}"]`))managerSelect.add(new Option(actorRole==='manager'?(window.currentProfile?.name||'Current Manager'):(users.find(person=>person.uid===managerUid)?.name||'Assigned Manager'),managerUid));
        managerSelect.value=managerUid;managerSelect.disabled=true;modal.querySelector('#staffEditManagerWrap').hidden=true;
    }
    const fillLeaders=()=>{const managerId=managerSelect.value;const relevant=leaders.filter(person=>person.managerUid===managerId||person.teamId===managerId||person.uid===managerId&&roleOf(person)==='manager');leaderSelect.innerHTML='<option value="">Select Team Leader (optional)</option>'+relevant.map(person=>`<option value="${escapeHtml(person.uid)}">${escapeHtml(person.name||person.email||'Team Leader')}</option>`).join('');};
    managerSelect.value=user.managerUid||user.teamId||'';fillLeaders();leaderSelect.value=user.leaderUid||'';
    if(actorRole==='team_leader'){
        if(!leaderSelect.querySelector(`option[value="${CSS.escape(currentUid())}"]`))leaderSelect.add(new Option(window.currentProfile?.name||'Current Team Leader',currentUid()));
        leaderSelect.value=currentUid();leaderSelect.disabled=true;modal.querySelector('#staffEditLeaderWrap').hidden=true;
    }
    const updateAssignmentFields=()=>{if(actorRole!=='admin'){modal.querySelector('#staffEditManagerWrap').hidden=true;modal.querySelector('#staffEditLeaderWrap').hidden=actorRole==='team_leader'||roleSelect.value!=='user';return;}const assigning=['team_leader','user'].includes(roleSelect.value);modal.querySelector('#staffEditManagerWrap').hidden=!assigning;modal.querySelector('#staffEditLeaderWrap').hidden=roleSelect.value!=='user';};
    roleSelect.addEventListener('change',updateAssignmentFields);managerSelect.addEventListener('change',fillLeaders);updateAssignmentFields();
    const close=()=>removeModalWithAnimation(modal);modal.querySelector('.quick-order-close').onclick=close;modal.querySelector('#staffEditCancel').onclick=close;modal.addEventListener('click',event=>{if(event.target===modal)close();});
    modal.querySelector('#staffAccountEditForm').addEventListener('submit',async event=>{
        event.preventDefault();const role=roleSelect.value,managerUid=role==='manager'||role==='admin'?user.uid:(managerSelect.value||currentUid()),leaderUid=role==='team_leader'||role==='manager'||role==='admin'?user.uid:(leaderSelect.value||managerUid);
        const changes={name:modal.querySelector('#staffEditName').value.trim(),role,teamId:managerUid,managerUid,leaderUid,commissionRate:Number(modal.querySelector('#staffEditCommission').value||0),active:modal.querySelector('#staffEditActive').checked};
        if(!changes.name){showAdminToast('Enter a display name.','error');return;}
        const button=modal.querySelector('[type="submit"]');button.disabled=true;
        try{await callUpdateStaff({uid:user.uid,...changes});await setupOrderAssignments();await writeAudit('Staff account updated',user.uid,{role,managerUid,leaderUid,active:changes.active});showAdminToast('Staff account updated.','success');close();renderTeamPage();}
        catch(error){showAdminToast(error.message||'Could not update account.','error');button.disabled=false;}
    });
}

function renderTeamPage(){
    const page=document.getElementById('teamPage');
    if(!page||!isAdmin()) return;
    const body=page.querySelector('#teamUsersBody');
    const form=document.getElementById('createTeamForm');
    if(!body||!form) return;

    const roleSelect=document.getElementById('teamRole');
    if(roleSelect){
        roleSelect.innerHTML=isAdmin()?'<option value="admin">Administrator</option><option value="manager">Manager</option><option value="team_leader">Team Leader</option><option value="user">Member</option>':userRole()==='manager'?'<option value="team_leader">Team Leader</option><option value="user">Member</option>':'<option value="user">Member</option>';
    }
    const parentManagerWrap=document.getElementById('teamParentManagerWrap'),parentLeaderWrap=document.getElementById('teamParentLeaderWrap');
    const parentManager=document.getElementById('teamParentManager'),parentLeader=document.getElementById('teamParentLeader');
    const refreshParentChoices=async()=>{
        const targetRole=roleSelect?.value||'user';
        const needsManager=targetRole==='team_leader'||targetRole==='user';
        const needsLeader=targetRole==='user';
        if(parentManagerWrap)parentManagerWrap.hidden=!(isAdmin()&&needsManager);
        if(parentLeaderWrap)parentLeaderWrap.hidden=!needsLeader||userRole()==='team_leader';
        try{
            const people=isAdmin()?(await getDocs(collection(db,'users'))).docs.map(d=>({uid:d.id,...d.data()})):await loadTeamPeople();
            const managers=people.filter(u=>u.active!==false&&(u.role==='manager'&&Number(u.hierarchyVersion||0)>=2||u.uid===currentUid()&&userRole()==='manager'));
            const leaders=people.filter(u=>u.active!==false&&(u.role==='team_leader'||u.role==='manager'||u.uid===currentUid()&&userRole()==='manager'));
            if(parentManager){parentManager.innerHTML='<option value="">Select Manager</option>'+managers.map(u=>`<option value="${escapeHtml(u.uid)}">${escapeHtml(u.name||u.email||'Manager')}</option>`).join('');const defaultManager=isAdmin()?managers[0]?.uid:(userRole()==='manager'?currentUid():window.currentProfile?.managerUid||window.currentProfile?.teamId);if(defaultManager)parentManager.value=defaultManager;}
            const fillLeaders=()=>{const managerId=parentManager?.value||window.currentProfile?.managerUid||window.currentProfile?.teamId||currentUid();const relevant=leaders.filter(u=>u.managerUid===managerId||u.teamId===managerId||u.uid===managerId&&(u.role==='manager'||u.role==='admin'));if(parentLeader){parentLeader.innerHTML='<option value="">Select Team Leader (optional)</option>'+relevant.map(u=>`<option value="${escapeHtml(u.uid)}">${escapeHtml(u.name||u.email||'Team Leader')}</option>`).join('');const defaultLeader=userRole()==='team_leader'?currentUid():window.currentProfile?.leaderUid||'';if(defaultLeader)parentLeader.value=defaultLeader;}};
            if(parentManager)parentManager.onchange=fillLeaders;fillLeaders();
        }catch(error){console.warn('Team assignment choices unavailable:',error);}
    };
    if(roleSelect){roleSelect.onchange=refreshParentChoices;refreshParentChoices();}
    const heading=form.closest('.team-card')?.querySelector('h3');
    if(heading) heading.textContent=isAdmin()?'Create staff account':userRole()==='manager'?'Add Team Leader or Member':'Add Member';
    const submit=form.querySelector('[type="submit"]');
    if(submit) submit.innerHTML='<i class="fa-solid fa-user-plus"></i> Create Account';

    if(!form.dataset.bound){
        form.dataset.bound='true';
        form.addEventListener('submit',async event=>{
            event.preventDefault();
            event.stopImmediatePropagation();
            const name=document.getElementById('teamName')?.value.trim()||'';
            const email=document.getElementById('teamEmail')?.value.trim().toLowerCase()||'';
            const password=document.getElementById('teamPassword')?.value||'';
            const role=roleSelect?.value||'user';
            const message=document.getElementById('teamCreateMessage');
            try{
                if(!name||!email||password.length<8)throw new Error('Enter a name, valid email and password of at least 8 characters.');
                const managerUid=role==='manager'||role==='admin'?currentUid():(parentManager?.value||'');
                const leaderUid=role==='team_leader'||role==='manager'||role==='admin'?currentUid():(parentLeader?.value||managerUid);
                const result=await callCreateStaff({name,email,password,role,managerUid,leaderUid,commissionRate:Number(document.getElementById('teamCommissionRate')?.value||0)});
                const uid=result.uid;
                await setupOrderAssignments();
                await writeAudit('Team account created',uid,{email,role,teamId:managerUid});
                form.reset();
                if(message) message.textContent=`${role==='admin'?'Administrator':role==='manager'?'Manager':role==='team_leader'?'Team Leader':'Member'} account created.`;
                showAdminToast('Account created successfully.','success');
                renderTeamPage();
            }catch(error){
                if(message) message.textContent=error.message||'Unable to create account.';
                showAdminToast(error.message||'Unable to create account.','error');
            }
        },true);
    }

    body.innerHTML='<tr><td colspan="5" class="team-empty">Loading team accounts…</td></tr>';
    const usersRequest=isAdmin()?getDocs(collection(db,'users')):userRole()==='manager'?Promise.all([
        getDocs(query(collection(db,'users'),where('managerUid','==',currentUid()))),
        getDocs(query(collection(db,'users'),where('teamId','==',currentUid())))
    ]).then(snapshots=>({forEach(callback){const unique=new Map();snapshots.forEach(snapshot=>snapshot.forEach(item=>unique.set(item.id,item)));unique.forEach(callback);}})):getDocs(query(collection(db,'users'),where('leaderUid','==',currentUid())));
    usersRequest.then(snapshot=>{
        const users=[];
        snapshot.forEach(item=>{
            const user=item.data()||{};
            if(item.id!==currentUid()&&(isAdmin()||user.role!=='admin'&&user.role!=='Administrator')) users.push({uid:item.id,...user});
        });
        const staffByUid=new Map([...users,...(isAdmin()?[{uid:currentUid(),...window.currentProfile}]:[])].map(user=>[user.uid,user]));
        users.sort((a,b)=>String(a.name||a.email).localeCompare(String(b.name||b.email)));
        body.innerHTML=users.length?users.map(user=>{
            const role=user.role==='admin'?'Administrator':user.role==='manager'&&Number(user.hierarchyVersion||0)>=2?'Manager':(user.role==='team_leader'||user.role==='manager')?'Team Leader':'Member';
            return `<tr><td><strong>${escapeHtml(user.name||role)}</strong><small>${escapeHtml(user.email||'')}</small><small>Manager: ${escapeHtml(staffByUid.get(user.managerUid||user.teamId)?.name||'-')} · Leader: ${escapeHtml(staffByUid.get(user.leaderUid)?.name||'-')}</small></td><td><span class="team-role">${role}</span></td><td><span class="team-status ${user.active===false?'off':'on'}">${user.active===false?'Inactive':'Active'}</span></td><td>${escapeHtml(user.createdAt?formatDateValue(user.createdAt):'-')}</td><td class="team-actions"><button type="button" title="Edit name" data-edit-user="${escapeHtml(user.uid)}"><i class="fa-solid fa-pen"></i></button><button type="button" title="Send password reset" data-reset-user="${escapeHtml(user.email||'')}"><i class="fa-solid fa-key"></i></button><button type="button" title="${user.active===false?'Activate':'Deactivate'} account" data-toggle-user="${escapeHtml(user.uid)}" data-active="${user.active===false?'false':'true'}"><i class="fa-solid fa-${user.active===false?'user-check':'user-slash'}"></i></button><button type="button" title="Remove account" data-delete-user="${escapeHtml(user.uid)}"><i class="fa-solid fa-trash"></i></button></td></tr>`;
        }).join(''):'<tr><td colspan="5" class="team-empty">No accounts found. Create the first one above.</td></tr>';
        body.querySelectorAll('.team-actions').forEach(cell=>{const target=users.find(item=>item.uid===cell.querySelector('[data-edit-user]')?.dataset.editUser);if(!canManageStaffAccount(target))cell.innerHTML='<span class="team-readonly">View only</span>';});

        body.querySelectorAll('[data-edit-user]').forEach(button=>button.addEventListener('click',()=>{
            const user=users.find(item=>item.uid===button.dataset.editUser);
            if(canManageStaffAccount(user))openStaffAccountEditor(user,users);
        }));
        body.querySelectorAll('[data-reset-user]').forEach(button=>button.addEventListener('click',async()=>{
            const user=users.find(item=>item.uid===button.closest('tr')?.querySelector('[data-edit-user]')?.dataset.editUser);if(!canManageStaffAccount(user))return;
            try{await sendPasswordResetEmail(auth,button.dataset.resetUser);showAdminToast('Password reset email sent.','success');}
            catch(error){showAdminToast(error.message||'Could not send reset email.','error');}
        }));
        body.querySelectorAll('[data-toggle-user]').forEach(button=>button.addEventListener('click',async()=>{
            const user=users.find(item=>item.uid===button.dataset.toggleUser);if(!canManageStaffAccount(user))return;
            try{const active=button.dataset.active!=='true';await callUpdateStaff({uid:user.uid,name:user.name||user.email||'Staff',role:roleKeyForStaff(user),managerUid:user.managerUid||user.teamId||user.uid,leaderUid:user.leaderUid||user.uid,commissionRate:Number(user.commissionRate||0),active});await setupOrderAssignments();await writeAudit('Team account access changed',button.dataset.toggleUser,{active});renderTeamPage();}
            catch(error){showAdminToast(error.message||'Could not update account.','error');}
        }));
        body.querySelectorAll('[data-delete-user]').forEach(button=>button.addEventListener('click',async()=>{
            const user=users.find(item=>item.uid===button.dataset.deleteUser);if(!canManageStaffAccount(user))return;
            if(!(await showProfessionalConfirm(`Permanently remove ${user?.name||'this staff member'}'s sign-in and profile? Their existing orders will remain.`,'Remove staff account','Remove account'))) return;
            try{await callRemoveStaff({uid:button.dataset.deleteUser});await setupOrderAssignments();showAdminToast('Staff sign-in and profile removed.','success');renderTeamPage();}
            catch(error){showAdminToast(error.message||'Could not remove account.','error');}
        }));
    }).catch(error=>{
        console.error('Team account list failed',error);
        body.innerHTML='<tr><td colspan="5" class="team-empty">Unable to load team accounts.</td></tr>';
    });
}

async function renderCustomersPage(){
    const page=document.getElementById('customersPage');
    if(!page||!window.currentProfile) return;
    const box=page.querySelector('.box')||page;
    box.innerHTML=`
        <div class="hub-toolbar"><div><div class="hub-kicker">Customer records</div><h2>Customers</h2><p>Customer details stay with the team that owns the record.</p></div><input id="customerSearch" type="search" placeholder="Search name, phone or email"></div>
        <div class="team-card" style="margin-bottom:18px"><h3 id="customerFormTitle">Add customer</h3><form id="customerForm" class="team-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
            <input id="customerRecordId" type="hidden"><div class="team-field"><label for="customerRecordName">Name</label><input id="customerRecordName" required maxlength="120"></div>
            <div class="team-field"><label for="customerRecordPhone">Phone</label><input id="customerRecordPhone" type="tel" required maxlength="40"></div>
            <div class="team-field"><label for="customerRecordEmail">Email</label><input id="customerRecordEmail" type="email" maxlength="160"></div>
            <div class="team-field"><label for="customerRecordAddress">Address</label><input id="customerRecordAddress" maxlength="300"></div>
            <div class="team-field" style="grid-column:1/-1"><label for="customerRecordNotes">Notes</label><textarea id="customerRecordNotes" rows="2" maxlength="1000"></textarea></div>
            <div style="grid-column:1/-1;display:flex;gap:8px;align-items:center"><button class="btn" type="submit"><i class="fa-solid fa-floppy-disk"></i> Save Customer</button><button class="btn" id="customerFormReset" type="button">Clear</button><span id="customerFormMessage" role="status"></span></div>
        </form></div>
        <div class="table-container"><table><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Orders</th><th>Actions</th></tr></thead><tbody id="customerRecordsBody"><tr><td colspan="5" class="team-empty">Loading customers...</td></tr></tbody></table></div>`;

    let customers=[];
    const customerQuery=isAdmin()?getDocs(collection(db,'customers')):userRole()==='manager'?getDocs(query(collection(db,'customers'),where('teamId','==',currentUid()))):getDocs(query(collection(db,'customers'),where('createdBy','==',currentUid())));
    try{
        const snapshot=await customerQuery;
        snapshot.forEach(item=>{const data=item.data()||{};if(data.deleted!==true)customers.push({id:item.id,...data});});
    }catch(error){
        document.getElementById('customerRecordsBody').innerHTML='<tr><td colspan="5" class="team-empty">Customer records could not be loaded.</td></tr>';
        return;
    }

    const form=document.getElementById('customerForm');
    const resetForm=()=>{
        form.reset();
        document.getElementById('customerRecordId').value='';
        document.getElementById('customerFormTitle').textContent='Add customer';
    };
    document.getElementById('customerFormReset').addEventListener('click',resetForm);
    form.addEventListener('submit',async event=>{
        event.preventDefault();
        if(form.dataset.saving==='true')return;
        form.dataset.saving='true';
        const saveButton=form.querySelector('[type="submit"]');
        if(saveButton){saveButton.disabled=true;saveButton.innerHTML='Saving...';}
        let customerId=document.getElementById('customerRecordId').value;
        if(customerId&&!isAdmin()){showAdminToast('Only an Administrator can edit customer records.','error');form.dataset.saving='false';if(saveButton){saveButton.disabled=false;saveButton.innerHTML='<i class="fa-solid fa-floppy-disk"></i> Save Customer';}return;}
        const ownerTeamId=userRole()==='manager'?currentUid():(window.currentProfile.teamId||window.currentProfile.leaderUid||currentUid());
        const data={
            name:document.getElementById('customerRecordName').value.trim(),
            phone:document.getElementById('customerRecordPhone').value.trim(),
            email:document.getElementById('customerRecordEmail').value.trim(),
            address:document.getElementById('customerRecordAddress').value.trim(),
            notes:document.getElementById('customerRecordNotes').value.trim(),
            updatedAt:new Date().toISOString()
        };
        const normalizedPhone=data.phone.replace(/\D/g,'');
        const duplicate=customers.find(customer=>customer.id!==customerId&&String(customer.phone||'').replace(/\D/g,'')===normalizedPhone);
        if(duplicate&&!customerId){
            if(!isAdmin()){showAdminToast('This customer already exists. Ask an Administrator to edit the record.','error');form.dataset.saving='false';if(saveButton){saveButton.disabled=false;saveButton.innerHTML='<i class="fa-solid fa-floppy-disk"></i> Save Customer';}return;}
            if(!(await showProfessionalConfirm(`A customer with this phone number already exists as ${duplicate.name}. Update that customer record?`,'Possible duplicate','Update existing'))){form.dataset.saving='false';if(saveButton){saveButton.disabled=false;saveButton.innerHTML='<i class="fa-solid fa-floppy-disk"></i> Save Customer';}return;}
            customerId=duplicate.id;document.getElementById('customerRecordId').value=customerId;
        }
        const existingCustomer=customers.find(customer=>customer.id===customerId);
        data.teamId=existingCustomer?.teamId||ownerTeamId;
        data.leaderUid=existingCustomer?.leaderUid||(userRole()==='manager'?currentUid():(window.currentProfile.leaderUid||window.currentProfile.teamId||currentUid()));
        try{
            if(customerId){await updateDoc(doc(db,'customers',customerId),data);await writeAudit('Customer updated',customerId,{name:data.name});showAdminToast('Customer updated.','success');}
            else{const customerKey=await customerRecordId(currentUid(),normalizedPhone);const customerRef=doc(db,'customers',customerKey);const existing=await getDoc(customerRef);if(existing.exists()){await updateDoc(customerRef,data);await writeAudit('Customer updated',customerKey,{name:data.name});showAdminToast('Existing customer record updated.','success');}else{await setDoc(customerRef,{...data,createdBy:currentUid(),createdAt:new Date().toISOString()});await writeAudit('Customer created',customerKey,{name:data.name});showAdminToast('Customer created.','success');}}
            await renderCustomersPage();
        }catch(error){showAdminToast(error.message||'Could not save customer.','error');}
        finally{form.dataset.saving='false';if(saveButton){saveButton.disabled=false;saveButton.innerHTML='<i class="fa-solid fa-floppy-disk"></i> Save Customer';}}
    });

    const body=document.getElementById('customerRecordsBody');
    const draw=()=>{
        const search=(document.getElementById('customerSearch').value||'').trim().toLowerCase();
        const visible=customers.filter(customer=>!search||[customer.name,customer.phone,customer.email].some(value=>String(value||'').toLowerCase().includes(search)));
        body.innerHTML=visible.length?visible.map(customer=>{
            const count=(window._orders||[]).filter(order=>String(order.phone||'').replace(/\D/g,'')===String(customer.phone||'').replace(/\D/g,'')).length;
            return `<tr><td><strong>${escapeHtml(customer.name||'-')}</strong><small>${escapeHtml(customer.address||'')}</small></td><td>${escapeHtml(customer.phone||'-')}</td><td>${escapeHtml(customer.email||'-')}</td><td>${count}</td><td class="team-actions"><button type="button" title="Edit customer" data-customer-edit="${escapeHtml(customer.id)}"><i class="fa-solid fa-pen"></i></button><button type="button" title="Delete customer" data-customer-delete="${escapeHtml(customer.id)}"><i class="fa-solid fa-trash"></i></button></td></tr>`;
        }).join(''):'<tr><td colspan="5" class="team-empty">No customer records found.</td></tr>';
        if(!isAdmin())body.querySelectorAll('.team-actions').forEach(cell=>cell.textContent='Administrator only');
        if(isAdmin())body.querySelectorAll('[data-customer-edit]').forEach(button=>button.addEventListener('click',()=>{
            const customer=customers.find(item=>item.id===button.dataset.customerEdit);
            if(!customer) return;
            document.getElementById('customerRecordId').value=customer.id;
            document.getElementById('customerRecordName').value=customer.name||'';
            document.getElementById('customerRecordPhone').value=customer.phone||'';
            document.getElementById('customerRecordEmail').value=customer.email||'';
            document.getElementById('customerRecordAddress').value=customer.address||'';
            document.getElementById('customerRecordNotes').value=customer.notes||'';
            document.getElementById('customerFormTitle').textContent='Edit customer';
            document.getElementById('customerRecordName').focus();
        }));
        if(isAdmin())body.querySelectorAll('[data-customer-delete]').forEach(button=>button.addEventListener('click',async()=>{
            const customer=customers.find(item=>item.id===button.dataset.customerDelete);
            if(!customer||!(await showProfessionalConfirm(`Delete ${customer.name||'this customer'}? Existing orders will remain.`, 'Delete customer', 'Delete'))) return;
            try{await updateDoc(doc(db,'customers',customer.id),{deleted:true,deletedAt:new Date().toISOString(),deletedBy:currentUid(),deletedByName:currentActor().name});await writeAudit('Customer moved to Recycle Bin',customer.id,{name:customer.name||''});showAdminToast('Customer moved to Recycle Bin.','success');await renderCustomersPage();}
            catch(error){showAdminToast(error.message||'Could not delete customer.','error');}
        }));
    };
    document.getElementById('customerSearch').addEventListener('input',draw);
    draw();
}

async function renderRecycleBinPage(){
    if(!isAdmin())return;
    const ordersBody=document.getElementById('recycleOrdersBody');
    const customersBody=document.getElementById('recycleCustomersBody');
    if(!ordersBody||!customersBody)return;
    ordersBody.innerHTML='<tr><td colspan="5" class="team-empty">Loading deleted orders...</td></tr>';
    customersBody.innerHTML='<tr><td colspan="5" class="team-empty">Loading deleted customers...</td></tr>';
    const leader=userRole()==='manager';
    const orderQuery=isAdmin()?Promise.all([getDocs(collection(db,'orders')),getDocs(collection(db,'publicOrders'))]):leader?Promise.all([getDocs(query(collection(db,'orders'),where('teamId','==',currentUid()))),getDocs(query(collection(db,'publicOrders'),where('teamId','==',currentUid())))]):getDocs(query(collection(db,'orders'),where('createdBy','==',currentUid())));
    const customerQuery=isAdmin()?getDocs(collection(db,'customers')):leader?getDocs(query(collection(db,'customers'),where('teamId','==',currentUid()))):getDocs(query(collection(db,'customers'),where('createdBy','==',currentUid())));
    try{
        const [orderResult,customerSnapshot]=await Promise.all([orderQuery,customerQuery]);
        const orderSnapshots=Array.isArray(orderResult)?orderResult:[orderResult];
        const orders=orderSnapshots.flatMap(snapshot=>snapshot.docs.filter(item=>item.data()?.deleted===true).map(item=>({id:item.id,...item.data(),kind:'order',source:snapshot===orderSnapshots[0]?'orders':'publicOrders'})));
        const customers=customerSnapshot.docs.filter(item=>item.data()?.deleted===true).map(item=>({id:item.id,...item.data(),kind:'customer'}));
        ordersBody.innerHTML=orders.length?orders.map(item=>`<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.customer||'')}</td><td>${escapeHtml(item.deletedByName||item.deletedBy||'')}</td><td>${escapeHtml(formatHistoryDate(item.deletedAt))}</td><td class="team-actions"><button type="button" data-recycle-restore="order" data-source="${item.source}" data-id="${escapeHtml(item.id)}" title="Restore"><i class="fa-solid fa-rotate-left"></i> Restore</button>${isAdmin()?`<button type="button" data-recycle-remove="order" data-source="${item.source}" data-id="${escapeHtml(item.id)}" title="Permanently delete"><i class="fa-solid fa-trash"></i></button>`:''}</td></tr>`).join(''):'<tr><td colspan="5" class="team-empty">No deleted orders.</td></tr>';
        customersBody.innerHTML=customers.length?customers.map(item=>`<tr><td>${escapeHtml(item.name||'')}</td><td>${escapeHtml(item.phone||'')}</td><td>${escapeHtml(item.deletedByName||item.deletedBy||'')}</td><td>${escapeHtml(formatHistoryDate(item.deletedAt))}</td><td class="team-actions"><button type="button" data-recycle-restore="customer" data-id="${escapeHtml(item.id)}" title="Restore"><i class="fa-solid fa-rotate-left"></i> Restore</button>${isAdmin()?`<button type="button" data-recycle-remove="customer" data-id="${escapeHtml(item.id)}" title="Permanently delete"><i class="fa-solid fa-trash"></i></button>`:''}</td></tr>`).join(''):'<tr><td colspan="5" class="team-empty">No deleted customers.</td></tr>';
        document.querySelectorAll('[data-recycle-restore]').forEach(button=>button.addEventListener('click',async()=>{
            const kind=button.dataset.recycleRestore,id=button.dataset.id;
            button.disabled=true;button.textContent='Restoring...';
            try{const source=kind==='order'?(button.dataset.source||'orders'):'customers';const restored={deleted:false,deletedAt:deleteField(),deletedBy:deleteField(),deletedByName:deleteField()};await updateDoc(doc(db,source,id),restored);if(kind==='order'&&isAdmin()){const other=source==='orders'?'publicOrders':'orders',otherRef=doc(db,other,id),otherSnap=await getDoc(otherRef);if(otherSnap.exists()&&otherSnap.data()?.deleted===true)await updateDoc(otherRef,restored);}await writeAudit(`${kind==='order'?'Order':'Customer'} restored`,id,{});showAdminToast(`${kind==='order'?'Order':'Customer'} restored.`,'success');await renderRecycleBinPage();}
            catch(error){showAdminToast(error.message||'Could not restore record.','error');button.disabled=false;button.innerHTML='<i class="fa-solid fa-rotate-left"></i> Restore';}
        }));
        document.querySelectorAll('[data-recycle-remove]').forEach(button=>button.addEventListener('click',async()=>{
            if(!isAdmin())return;
            const kind=button.dataset.recycleRemove,id=button.dataset.id;
            if(!(await showProfessionalConfirm('Permanently delete this record? This cannot be undone.','Permanent deletion','Delete forever')))return;
            button.disabled=true;button.textContent='Deleting...';
            try{const source=kind==='order'?(button.dataset.source||'orders'):'customers';await deleteDoc(doc(db,source,id));if(kind==='order'){const other=source==='orders'?'publicOrders':'orders',otherRef=doc(db,other,id),otherSnap=await getDoc(otherRef);if(otherSnap.exists()&&otherSnap.data()?.deleted===true)await deleteDoc(otherRef);}await writeAudit(`${kind==='order'?'Order':'Customer'} permanently deleted`,id,{});showAdminToast('Record permanently deleted.','success');await renderRecycleBinPage();}
            catch(error){showAdminToast(error.message||'Could not permanently delete record.','error');button.disabled=false;button.innerHTML='<i class="fa-solid fa-trash"></i>';}
        }));
    }catch(error){
        ordersBody.innerHTML='<tr><td colspan="5" class="team-empty">Recycle Bin could not be loaded.</td></tr>';
        customersBody.innerHTML='<tr><td colspan="5" class="team-empty">Recycle Bin could not be loaded.</td></tr>';
    }
}
document.getElementById('refreshRecycleBtn')?.addEventListener('click',renderRecycleBinPage);

async function renderProductsPage(){
  if(!isAdmin()) return;
  const body=document.getElementById('productsBody'); if(!body) return;
  let products=[];
  try{ const snap=await getDocs(collection(db,'products')); snap.forEach(d=>products.push({id:d.id,...d.data()})); }
   catch(e){ console.error('Product list failed to load:',e); body.innerHTML='<tr><td colspan="9" class="team-empty">Products could not be loaded. Please refresh or contact your administrator.</td></tr>'; return; }
  window._products=products;
  const draw=()=>{
    const q=(document.getElementById('productSearch')?.value||'').trim().toLowerCase();
    const items=products.filter(p=>!q||[p.sku,p.name,p.category].some(v=>String(v||'').toLowerCase().includes(q)));
    body.innerHTML=items.length?items.map(p=>{const low=Number(p.stock||0)<=Number(p.lowStock||0);return `<tr><td>${p.imageUrl?`<img src="${escapeHtml(p.imageUrl)}" alt="" style="width:42px;height:42px;object-fit:cover;border-radius:8px;border:1px solid var(--border)">`:'<span style="color:var(--muted)">-</span>'}</td><td><strong>${escapeHtml(p.sku||'-')}</strong></td><td>${escapeHtml(p.name||'-')}</td><td>${escapeHtml(p.category||'-')}</td><td>${formatAmount(p.costPrice)}</td><td>${formatAmount(p.sellingPrice)}</td><td><strong>${Number(p.stock||0)}</strong></td><td><span class="team-status ${low?'off':'on'}">${low?'Low stock':'In stock'}</span></td><td><div class="team-actions"><button type="button" data-product-edit="${escapeHtml(p.id)}" title="Edit"><i class="fa-solid fa-pen"></i></button><button type="button" data-product-delete="${escapeHtml(p.id)}" title="Delete"><i class="fa-solid fa-trash"></i></button></div></td></tr>`}).join(''):'<tr><td colspan="9" class="team-empty">No products found.</td></tr>';
    body.querySelectorAll('[data-product-edit]').forEach(b=>b.onclick=()=>{const p=products.find(x=>x.id===b.dataset.productEdit);if(!p)return;['Id','Sku','Name','Category','Image','Cost','Price','Stock','LowStock'].forEach(k=>{const el=document.getElementById('product'+k);if(el)el.value=k==='Id'?p.id:k==='Sku'?p.sku||'':k==='Name'?p.name||'':k==='Category'?p.category||'':k==='Image'?p.imageUrl||'':k==='Cost'?p.costPrice||0:k==='Price'?p.sellingPrice||0:k==='Stock'?p.stock||0:p.lowStock||0;});});
    body.querySelectorAll('[data-product-delete]').forEach(b=>b.onclick=async()=>{const p=products.find(x=>x.id===b.dataset.productDelete);if(!p)return;if(!(await showProfessionalConfirm(`Delete ${p.name||p.sku||'this product'} permanently?`,'Delete product','Delete')))return;try{await deleteDoc(doc(db,'products',p.id));showAdminToast('Product deleted.','success');renderProductsPage();}catch(e){showAdminToast(e.message||'Could not delete product.','error')}});
  };
  const form=document.getElementById('productForm');
  if(form&&!form.dataset.bound){form.dataset.bound='1';form.addEventListener('submit',async e=>{e.preventDefault();const data={sku:document.getElementById('productSku').value.trim().toUpperCase(),name:document.getElementById('productName').value.trim(),category:document.getElementById('productCategory').value.trim(),imageUrl:document.getElementById('productImage').value.trim(),costPrice:Number(document.getElementById('productCost').value||0),sellingPrice:Number(document.getElementById('productPrice').value||0),stock:Math.max(0,Number(document.getElementById('productStock').value||0)),lowStock:Math.max(0,Number(document.getElementById('productLowStock').value||0)),active:true,updatedAt:new Date().toISOString()};if(!data.sku||!data.name){showAdminToast('SKU and product name are required.','error');return}try{const id=document.getElementById('productId').value.trim();if(id)await updateDoc(doc(db,'products',id),data);else await setDoc(doc(db,'products',data.sku),{...data,createdAt:new Date().toISOString(),createdBy:currentUid()});showAdminToast('Product saved successfully.','success');form.reset();document.getElementById('productId').value='';document.getElementById('productLowStock').value='2';renderProductsPage();}catch(err){showAdminToast(err.message||'Could not save product.','error')}});document.getElementById('productReset')?.addEventListener('click',()=>{form.reset();document.getElementById('productId').value='';document.getElementById('productLowStock').value='2';});document.getElementById('productSearch')?.addEventListener('input',draw);}
  draw();
}

function renderSettingsPage(){
    const container=document.getElementById('settingsPage');
    if(!container||!window.currentProfile)return;
    const box=container.querySelector('.box')||container;
    const theme=window.currentProfile.theme||localStorage.getItem(`theme:${currentUid()}`)||'dark';
    const profile=window.currentProfile;
    const defaults=profile.orderDefaults||{};
    const notify={overdue:true,today:true,balance:true,...(profile.notificationPreferences||{})};
    const business=window.businessSettings||{};
    const invoice=window.invoiceSettings||{};
    const field=(label,id,value='',type='text',placeholder='')=>`<div class="settings-field"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}"></div>`;
    const select=(label,id,value,options)=>`<div class="settings-field"><label for="${id}">${label}</label><select id="${id}">${options.map(([v,name])=>`<option value="${escapeHtml(v)}" ${value===v?'selected':''}>${escapeHtml(name)}</option>`).join('')}</select></div>`;
    const section=(icon,title,description,contents)=>`<section class="settings-section"><div class="settings-section-heading"><i class="fa-solid ${icon}"></i><div><h3>${title}</h3><p>${description}</p></div></div>${contents}</section>`;
    box.innerHTML=`<div class="settings-page-heading"><h2><i class="fa-solid fa-gear"></i> Settings</h2><p>Manage your profile, order workflow, business details and account preferences.</p></div>
      ${section('fa-user-gear','Profile & preferences','These preferences follow your staff account across devices.',`<div class="settings-grid">${field('Display name','profileName',profile.name||'')}${field('Sign-in email','profileEmail',auth.currentUser?.email||'','email')}${select('Appearance','settingTheme',theme,[['system','System default'],['light','Light'],['dark','Dark']])}${select('Date format','settingDateFormat',profile.dateFormat||'system',[['system','System default'],['dmy','DD / MM / YYYY'],['mdy','MM / DD / YYYY'],['ymd','YYYY / MM / DD']])}${select('Time zone','settingTimezone',profile.timeZone||'system',[['system','Device default'],['Europe/London','London'],['Asia/Karachi','Karachi'],['UTC','UTC'],['America/New_York','New York']])}</div><div class="settings-actions"><button id="saveSettings" class="btn" type="button"><i class="fa-solid fa-floppy-disk"></i> Save profile</button><span id="settingsMessage" role="status" class="settings-note"></span></div>`)}
      ${section('fa-bell','Notification preferences','Choose which real order alerts appear under the bell.',`<div class="settings-check-grid"><label class="settings-check"><input id="notifyOverdue" type="checkbox" ${notify.overdue?'checked':''}> Overdue deliveries</label><label class="settings-check"><input id="notifyToday" type="checkbox" ${notify.today?'checked':''}> Deliveries scheduled today</label><label class="settings-check"><input id="notifyBalance" type="checkbox" ${notify.balance?'checked':''}> Outstanding balances</label></div><div class="settings-actions"><button id="saveNotificationSettings" class="btn" type="button"><i class="fa-solid fa-floppy-disk"></i> Save notifications</button><span id="notificationSettingsMessage" role="status" class="settings-note"></span></div>`)}
      ${section('fa-sliders','Order defaults','Applied to new orders you create. Existing orders are not changed.',`<div class="settings-grid">${select('Default order status','defaultOrderStatus',normalizeOrderStatus(defaults.status||'Pending'),[['Pending','Pending'],['Delivered','Delivered'],['Cancelled','Cancelled']])}${select('Default payment method','defaultPaymentMethod',defaults.paymentMethod||'Cash on Delivery',[['Cash on Delivery','Cash on Delivery'],['Bank Transfer','Bank Transfer'],['Card','Card'],['Paid','Paid']])}</div><div class="settings-actions"><button id="saveOrderDefaults" class="btn" type="button"><i class="fa-solid fa-floppy-disk"></i> Save order defaults</button><span id="orderDefaultsMessage" role="status" class="settings-note"></span></div>`)}
      ${isAdmin()?section('fa-building','Business details','Used on invoices and business documents.',`<div class="settings-grid">${field('Business name','businessName',business.name||'Space Crafting Interiors')}${field('Business phone','businessPhone',business.phone||'','tel')}${field('Business email','businessEmail',business.email||'','email')}${field('Website','businessWebsite',business.website||'','url')}${field('Logo URL','businessLogoUrl',business.logoUrl||'','url')}${field('Business address','businessAddress',business.address||'')}${select('Currency display','businessCurrency',business.currency||'GBP',[['GBP','GBP (£)'],['PKR','PKR'],['EUR','EUR (€)'],['USD','USD ($)']])}</div><p class="settings-note" style="margin-top:10px">Currency changes formatting only; it does not convert existing amounts.</p><div class="settings-actions"><button id="saveBusinessSettings" class="btn" type="button"><i class="fa-solid fa-floppy-disk"></i> Save business details</button><span id="businessSettingsMessage" role="status" class="settings-note"></span></div>`):''}
      ${isAdmin()?section('fa-file-invoice','Invoice & print preferences','These details are included when an order invoice is printed.',`<div class="settings-grid"><div class="settings-field"><label for="invoiceFooter">Invoice footer</label><textarea id="invoiceFooter" maxlength="500" placeholder="Thank you for your order">${escapeHtml(invoice.footer||'Thank you for choosing Space Crafting Interiors.')}</textarea></div><div class="settings-field"><label for="invoiceTerms">Terms & delivery note</label><textarea id="invoiceTerms" maxlength="1000" placeholder="Add your payment or delivery terms">${escapeHtml(invoice.terms||'')}</textarea></div></div><div class="settings-actions"><button id="saveInvoiceSettings" class="btn" type="button"><i class="fa-solid fa-floppy-disk"></i> Save invoice settings</button><span id="invoiceSettingsMessage" role="status" class="settings-note"></span></div>`):''}
      ${section('fa-shield-halved','Account security','Review account status and request a password reset.',`<div class="settings-readonly"><div><small>Signed in as</small><strong>${escapeHtml(auth.currentUser?.email||'-')}</strong></div><div><small>Email verification</small><strong>${auth.currentUser?.emailVerified?'Verified':'Not verified'}</strong></div><div><small>Last sign-in</small><strong>${escapeHtml(auth.currentUser?.metadata?.lastSignInTime||'Unavailable')}</strong></div><div><small>Account created</small><strong>${escapeHtml(auth.currentUser?.metadata?.creationTime||'Unavailable')}</strong></div></div><div class="settings-actions"><button id="resetPasswordBtn" class="btn" type="button"><i class="fa-solid fa-key"></i> Send password reset link</button><span id="securityMessage" role="status" class="settings-note"></span></div>`)}
      ${(isAdmin()||isManager())?section('fa-database','Data tools','Admin-only database snapshot and manager activity log.',`<p class="settings-note">Download a copy of the business records. Restoring a snapshot is not available here.</p><div class="settings-actions">${isAdmin()?'<button id="openBackupSettings" class="btn" type="button"><i class="fa-solid fa-download"></i> Open database backup</button>':''}${isManager()?'<button id="openAuditSettings" class="btn" type="button"><i class="fa-solid fa-clock-rotate-left"></i> Open activity log</button>':''}</div>`):''}`;
    const themeSelect=document.getElementById('settingTheme');
    themeSelect.value=theme;
    themeSelect.addEventListener('change',()=>applyThemePreference(themeSelect.value));
    if(!isAdmin()){document.getElementById('profileName').disabled=true;document.getElementById('profileEmail').disabled=true;}
    document.getElementById('saveSettings').addEventListener('click',async event=>{
      const button=event.currentTarget,message=document.getElementById('settingsMessage');
      button.disabled=true;button.textContent='Saving...';
      try{
        const nextTheme=themeSelect.value;
        const dateFormat=document.getElementById('settingDateFormat').value;
        const timeZone=document.getElementById('settingTimezone').value;
        const profileUpdate={theme:nextTheme,dateFormat,timeZone,updatedAt:new Date().toISOString()};
        if(isAdmin()){
          const name=document.getElementById('profileName').value.trim();
          const email=document.getElementById('profileEmail').value.trim().toLowerCase();
          if(!name)throw new Error('Enter your display name.');
          if(!email)throw new Error('Enter a valid sign-in email.');
          if(email!==auth.currentUser.email)await updateEmail(auth.currentUser,email);
          await updateProfile(auth.currentUser,{displayName:name});
          profileUpdate.name=name;profileUpdate.email=email;
        }
        await updateDoc(doc(db,'users',currentUid()),profileUpdate);
        window.currentProfile={...window.currentProfile,...profileUpdate};
        if(isAdmin()){
          await setDoc(doc(db,'staffDirectory',currentUid()),staffDirectoryRecord(currentUid(),window.currentProfile),{merge:true});
          await setupOrderAssignments();
        }
        localStorage.setItem(`theme:${currentUid()}`,nextTheme);
        applyRoleUI();applyThemePreference(nextTheme);updateHeaderClock();renderOrders(window._orders||[]);renderDeliveryCalendar(window._orders||[]);updateDashboardCharts(window._orders||[]);message.textContent='';showAdminToast('Profile and preferences saved.','success',{title:'Profile saved'});
      }catch(error){message.textContent='';showAdminToast(error.message||'Could not save profile.','error',{title:'Profile not saved'});}
      finally{button.disabled=false;button.innerHTML='<i class="fa-solid fa-floppy-disk"></i> Save profile';}
    });
    document.getElementById('saveNotificationSettings').addEventListener('click',async event=>{
      const button=event.currentTarget,message=document.getElementById('notificationSettingsMessage');button.disabled=true;
      const notificationPreferences={overdue:document.getElementById('notifyOverdue').checked,today:document.getElementById('notifyToday').checked,balance:document.getElementById('notifyBalance').checked};
      try{await updateDoc(doc(db,'users',currentUid()),{notificationPreferences,updatedAt:new Date().toISOString()});window.currentProfile={...window.currentProfile,notificationPreferences};renderNotifications(window._orders||[]);message.textContent='';showAdminToast('Notification preferences saved.','success',{title:'Settings saved'});}
      catch(error){message.textContent='';showAdminToast(error.message||'Could not save notification preferences.','error',{title:'Settings not saved'});}
      finally{button.disabled=false;}
    });
    document.getElementById('saveOrderDefaults').addEventListener('click',async event=>{
      const button=event.currentTarget,message=document.getElementById('orderDefaultsMessage');button.disabled=true;
      const orderDefaults={status:document.getElementById('defaultOrderStatus').value,paymentMethod:document.getElementById('defaultPaymentMethod').value};
      try{await updateDoc(doc(db,'users',currentUid()),{orderDefaults,updatedAt:new Date().toISOString()});window.currentProfile={...window.currentProfile,orderDefaults};message.textContent='';showAdminToast('Order defaults saved for your next order.','success',{title:'Settings saved'});}
      catch(error){message.textContent='';showAdminToast(error.message||'Could not save order defaults.','error',{title:'Settings not saved'});}
      finally{button.disabled=false;}
    });
    document.getElementById('saveBusinessSettings')?.addEventListener('click',async event=>{
      const button=event.currentTarget,message=document.getElementById('businessSettingsMessage');button.disabled=true;
      const settings={name:document.getElementById('businessName').value.trim(),phone:document.getElementById('businessPhone').value.trim(),email:document.getElementById('businessEmail').value.trim(),website:document.getElementById('businessWebsite').value.trim(),logoUrl:document.getElementById('businessLogoUrl').value.trim(),address:document.getElementById('businessAddress').value.trim(),currency:document.getElementById('businessCurrency').value,updatedAt:new Date().toISOString(),updatedBy:currentUid()};
      try{if(!settings.name)throw new Error('Enter a business name.');await setDoc(doc(db,'settings','businessProfile'),settings,{merge:true});window.businessSettings=settings;applyCurrencyDisplay();renderOrders(window._orders||[]);message.textContent='';showAdminToast('Business details saved.','success',{title:'Settings saved'});}
      catch(error){message.textContent='';showAdminToast(error.message||'Could not save business details.','error',{title:'Settings not saved'});}
      finally{button.disabled=false;}
    });
    document.getElementById('saveInvoiceSettings')?.addEventListener('click',async event=>{
      const button=event.currentTarget,message=document.getElementById('invoiceSettingsMessage');button.disabled=true;
      const settings={footer:document.getElementById('invoiceFooter').value.trim(),terms:document.getElementById('invoiceTerms').value.trim(),updatedAt:new Date().toISOString(),updatedBy:currentUid()};
      try{await setDoc(doc(db,'settings','invoicePreferences'),settings,{merge:true});window.invoiceSettings=settings;message.textContent='';showAdminToast('Invoice preferences saved.','success',{title:'Settings saved'});}
      catch(error){message.textContent='';showAdminToast(error.message||'Could not save invoice preferences.','error',{title:'Settings not saved'});}
      finally{button.disabled=false;}
    });
    document.getElementById('resetPasswordBtn').addEventListener('click',async event=>{
      const button=event.currentTarget,message=document.getElementById('securityMessage');button.disabled=true;button.textContent='Sending...';
      try{await sendPasswordResetEmail(auth,auth.currentUser.email);message.textContent='';showAdminToast('Password reset link sent to your sign-in email.','success',{title:'Email sent'});}
      catch(error){message.textContent='';showAdminToast(error.message||'Could not send the reset email.','error',{title:'Email not sent'});}
      finally{button.disabled=false;button.textContent='Send password reset link';}
    });
    document.getElementById('openBackupSettings')?.addEventListener('click',()=>document.querySelector('.menu a[data-page="backup"]')?.click());
    document.getElementById('openAuditSettings')?.addEventListener('click',()=>document.querySelector('.menu a[data-page="audit"]')?.click());
}

let systemThemeMedia=null;
let activeThemePreference='dark';
function applyThemePreference(preference){
    activeThemePreference=['system','light','dark'].includes(preference)?preference:'dark';
    try{localStorage.setItem('sci-theme-preference',activeThemePreference);}catch(error){console.warn('Theme preference could not be cached locally:',error);}
    if(!systemThemeMedia&&window.matchMedia){
        systemThemeMedia=window.matchMedia('(prefers-color-scheme: light)');
        const syncSystemTheme=()=>{if(activeThemePreference==='system')document.documentElement.dataset.theme=systemThemeMedia.matches?'light':'dark';};
        systemThemeMedia.addEventListener?.('change',syncSystemTheme);
        if(!systemThemeMedia.addEventListener)systemThemeMedia.addListener?.(syncSystemTheme);
    }
    const mode=activeThemePreference==='system'?(systemThemeMedia?.matches?'light':'dark'):activeThemePreference;
    document.documentElement.dataset.theme=mode==='light'?'light':'dark';
    document.documentElement.dataset.themePreference=activeThemePreference;
}


async function loadTeamPeople_legacy(){const snap=await getDocs(collection(db,'users'));const a=[];snap.forEach(d=>{const u=d.data()||{};if(u.active!==false&&u.role!=='admin')a.push({uid:d.id,...u});});return a;}
async function loadTeamPeople(){
    let snapshot;
    if(isAdmin()) snapshot=await getDocs(collection(db,'users'));
    else if(userRole()==='manager') snapshot=await getDocs(query(collection(db,'users'),where('managerUid','==',currentUid())));
    else if(userRole()==='team_leader') snapshot=await getDocs(query(collection(db,'users'),where('leaderUid','==',currentUid())));
    else return [{uid:currentUid(),...window.currentProfile}];
    const people=[];
    snapshot.forEach(item=>{
        const user=item.data()||{};
        if(user.active!==false) people.push({uid:item.id,...user});
    });
    return people;
}
function staffDirectoryRecord(uid,user){
    return {
        uid,
        name:String(user.name||'Staff member'),
        role:String(user.role||'user').toLowerCase(),
        hierarchyVersion:Number(user.hierarchyVersion||0),
        active:user.active!==false,
        managerUid:user.managerUid||user.teamId||'',
        teamId:user.teamId||user.managerUid||'',
        leaderUid:user.leaderUid||''
    };
}
async function syncStaffDirectory(){
    const [usersSnapshot,directorySnapshot]=await Promise.all([
        getDocs(collection(db,'users')),
        getDocs(collection(db,'staffDirectory'))
    ]);
    const users=usersSnapshot.docs.map(item=>({uid:item.id,...item.data()}));
    const activeIds=new Set(users.map(user=>user.uid));
    await Promise.all(users.map(user=>setDoc(doc(db,'staffDirectory',user.uid),staffDirectoryRecord(user.uid,user),{merge:true})));
    await Promise.all(directorySnapshot.docs.filter(item=>!activeIds.has(item.id)).map(item=>deleteDoc(doc(db,'staffDirectory',item.id))));
    return users;
}
async function loadStaffDirectory(){
    if(isAdmin())return syncStaffDirectory();
    const snapshot=await getDocs(collection(db,'staffDirectory'));
    return snapshot.docs.map(item=>({uid:item.id,...item.data()}));
}
async function setupOrderAssignments(){
    const managerSelect=document.getElementById('orderManagerSelect');
    const leaderSelect=document.getElementById('orderTeamLeaderSelect');
    const memberSelect=document.getElementById('orderMemberSelect');
    if(!managerSelect||!leaderSelect||!memberSelect)return;
    try{
        const people=await loadStaffDirectory();
        const current=window.currentProfile||{};
        const actorUid=currentUid();
        const label=person=>person.name||person.email||'Staff member';
        const activePeople=people.filter(person=>person.active!==false).sort((a,b)=>label(a).localeCompare(label(b)));
        const setOptions=(select,items,placeholder,selected='')=>{
            select.innerHTML=`<option value="">${placeholder}</option>`+items.map(person=>`<option value="${escapeHtml(person.uid)}">${escapeHtml(person.optionLabel||label(person))}</option>`).join('');
            select.value=selected&&items.some(person=>person.uid===selected)?selected:'';
            select.disabled=false;
        };
        const defaultManager=current.managerUid||current.teamId||actorUid;
        const defaultLeader=current.leaderUid||actorUid;
        setOptions(managerSelect,activePeople,'Select manager',defaultManager);
        setOptions(leaderSelect,activePeople,'Select team leader',defaultLeader);
        setOptions(memberSelect,activePeople,'Select member',actorUid);
        const assignedTo=document.getElementById('createAssignedTo');
        if(assignedTo)assignedTo.value=memberSelect.value;
        memberSelect.onchange=()=>{
            if(assignedTo)assignedTo.value=memberSelect.value;
        };
    }catch(error){console.warn('Order assignment lists unavailable:',error);showAdminToast('Staff names could not be loaded. Ask an Administrator to refresh the staff directory.','error');}
}
function renderPerformancePage(){if(!isAdmin())return;const body=document.getElementById('performanceBody');if(!body)return;const map={};(window._orders||[]).forEach(o=>{const k=o.createdBy||'unassigned';if(!map[k])map[k]={name:o.createdByName||'Unassigned',orders:0,delivered:0,cancelled:0,revenue:0,commission:0};const u=map[k];u.orders++;if(o.status==='Delivered'){u.delivered++;u.revenue+=Number(o.totalAmount)||0;u.commission+=Number(o.commissionAmount)||0;}if(o.status==='Cancelled')u.cancelled++;});const rows=Object.values(map).sort((a,b)=>b.revenue-a.revenue);body.innerHTML=rows.length?rows.map(u=>`<tr><td><strong>${escapeHtml(u.name)}</strong></td><td>${u.orders}</td><td>${u.delivered}</td><td>${u.cancelled}</td><td>${formatAmount(u.revenue)}</td><td>${formatAmount(u.commission)}</td><td>${u.orders?Math.round(u.delivered/u.orders*100):0}%</td></tr>`).join(''):'<tr><td colspan="7" class="team-empty">No team sales yet.</td></tr>';const c=document.getElementById('commissionSummary');if(c){const earned=rows.reduce((s,u)=>s+u.commission,0);c.innerHTML=`<div class="metric"><span>Delivered commission</span><strong>${formatAmount(earned)}</strong></div>`;}}
async function renderAuditPage_legacy(){if(!isManager())return;const body=document.getElementById('auditBody');if(!body)return;body.innerHTML='<tr><td colspan="5" class="team-empty">Loading activity…</td></tr>';try{const snap=await getDocs(collection(db,'auditLogs'));const rows=[];snap.forEach(d=>rows.push({id:d.id,...d.data()}));rows.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));body.innerHTML=rows.slice(0,250).map(r=>`<tr><td>${escapeHtml(formatHistoryDate(r.at))}</td><td><strong>${escapeHtml(r.actorName||'-')}</strong><small>${escapeHtml(r.actorRole||'')}</small></td><td>${escapeHtml(r.action||'-')}</td><td>${escapeHtml(r.orderId||'-')}</td><td>${escapeHtml(JSON.stringify(r.details||{}))}</td></tr>`).join('')||'<tr><td colspan="5" class="team-empty">No activity recorded yet.</td></tr>';}catch(e){body.innerHTML='<tr><td colspan="5" class="team-empty">Audit log unavailable.</td></tr>';}}
async function exportBusinessBackup(){
    if(!isAdmin())return;
    const button=document.getElementById('backupBtn');if(button){button.disabled=true;button.textContent='Preparing backup...';}
    try{
        const names=['orders','publicOrders','customers','users','staffDirectory','auditLogs','settings','products'];
        const collections=await Promise.all(names.map(async name=>{
            const snapshot=await getDocs(collection(db,name));
            return [name,snapshot.docs.map(item=>({id:item.id,...item.data()}))];
        }));
        const payload={format:'space-crafting-firestore-export-v1',exportedAt:new Date().toISOString(),collections:Object.fromEntries(collections)};
        const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
        const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`space-crafting-database-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        localStorage.setItem('sciBackupLastExport',new Date().toISOString());
        renderBackupReminderStatus();
        showAdminToast('Business records backup downloaded. Store it securely.','success');
    }catch(error){showAdminToast(error.message||'Database snapshot could not be created.','error');}
    finally{if(button){button.disabled=false;button.innerHTML='<i class="fa-solid fa-download"></i> Download Database Snapshot';}}
}
function renderBackupReminderStatus(){
    const status=document.getElementById('backupReminderStatus');if(!status)return;
    const last=localStorage.getItem('sciBackupLastExport');
    const days=Number(localStorage.getItem('sciBackupReminderDays')||7);
    if(!last){status.textContent=`Reminder: download a database snapshot every ${days} days. No successful download is recorded in this browser yet.`;return;}
    const due=new Date(new Date(last).getTime()+days*86400000);
    status.textContent=Date.now()>=due.getTime()?`Backup reminder due. Last downloaded ${formatDateValue(last)}.`:`Next backup reminder: ${formatDateValue(due)} (last downloaded ${formatDateValue(last)}).`;
}
function initBackupReminder(){
    const select=document.getElementById('backupReminderDays'),save=document.getElementById('saveBackupReminder');
    if(!select||!save||save.dataset.bound)return;
    save.dataset.bound='true';select.value=localStorage.getItem('sciBackupReminderDays')||'7';
    save.addEventListener('click',()=>{localStorage.setItem('sciBackupReminderDays',select.value);renderBackupReminderStatus();showAdminToast('Backup reminder saved in this browser.','success');});
    renderBackupReminderStatus();
}
async function renderAuditPage(){
    if(!isManager()) return;
    const body=document.getElementById('auditBody');
    if(!body) return;
    body.innerHTML='<tr><td colspan="5" class="team-empty">Loading activity…</td></tr>';
    try{
        const snapshot=isAdmin()?await getDocs(collection(db,'auditLogs')):userRole()==='manager'?await getDocs(query(collection(db,'auditLogs'),where('teamId','==',currentUid()))):await getDocs(query(collection(db,'auditLogs'),where('leaderUid','==',currentUid())));
        const rows=[];
        snapshot.forEach(item=>rows.push({id:item.id,...item.data()}));
        rows.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
        body.innerHTML=rows.slice(0,250).map(row=>`<tr><td>${escapeHtml(formatHistoryDate(row.at))}</td><td class="audit-staff"><strong>${escapeHtml(row.actorName||'Unknown staff')}</strong><small>${escapeHtml(row.actorRole||'Staff')}</small></td><td>${escapeHtml(row.action||'Activity')}</td><td>${escapeHtml(row.orderId||'—')}</td><td>${auditDetailsMarkup(row.details)}</td></tr>`).join('')||'<tr><td colspan="5" class="team-empty">No activity recorded yet.</td></tr>';
    }catch(error){body.innerHTML='<tr><td colspan="5" class="team-empty">Audit log unavailable.</td></tr>';}
}
document.getElementById('refreshAuditBtn')?.addEventListener('click',renderAuditPage);document.getElementById('backupBtn')?.addEventListener('click',exportBusinessBackup);initBackupReminder();
