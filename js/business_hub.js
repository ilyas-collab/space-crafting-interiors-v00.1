import { db } from './firebase.js';
import { collection, getDocs, doc, updateDoc, addDoc } from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js';

const esc = v => String(v ?? '').replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
const money = v => window.formatBusinessAmount ? window.formatBusinessAmount(v) : `£${(Number(v)||0).toFixed(2)}`;
const orders = () => Array.isArray(window._orders) ? window._orders : [];
const nav = page => document.querySelector(`[data-page="${page}"]`)?.click();


function addTagInput(){
  const form=document.querySelector('.create-order-form');
  if(!form || document.getElementById('orderTags')) return;
  const wrap=document.createElement('div');
  wrap.innerHTML=`<label class="field-label" for="orderTags">Order Tags</label><input id="orderTags" placeholder="URGENT, COD, LANDLORD, VIP" autocomplete="off">`;
  const notes=document.getElementById('notes');
  notes?.parentElement?.insertBefore(wrap.firstElementChild,notes);
  notes?.parentElement?.insertBefore(wrap.lastElementChild,notes);
}
function addTagsToCreatedOrder(){
  const input=document.getElementById('orderTags'); if(!input)return;
  const tags=input.value.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean).slice(0,10);
  if(!tags.length)return;
  const list=orders();
  const customer=(document.getElementById('customerName')?.value||'').trim();
  const phone=(document.getElementById('phone')?.value||'').trim();
  const candidates=list.filter(o=>o.customer===customer && o.phone===phone).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
  const order=candidates[0]; if(!order)return;
  updateDoc(doc(db,'orders',order.id),{tags}).catch(console.warn);
  if(order._source!=='orders') updateDoc(doc(db,'publicOrders',order.id),{tags}).catch(()=>{});
  order.tags=tags;
  input.value='';
}

function enhanceCustomers(){
  const box=document.querySelector('#customersPage .box'); if(!box)return;
  const map={}; orders().forEach(o=>{const key=String(o.phone||o.customer||'unknown').replace(/\s/g,'').toLowerCase();if(!map[key])map[key]={name:o.customer||'Unknown',phone:String(o.phone||''),email:String(o.email||''),address:String(o.address||''),orders:[],spent:0,balance:0};map[key].orders.push(o);map[key].spent+=Number(o.totalAmount)||0;map[key].balance+=Math.max(0,Number(o.balanceDue??0));});
  const customers=Object.values(map).sort((a,b)=>b.orders.length-a.orders.length);
  let section=box.querySelector('.customer-intelligence');
  if(!section){section=document.createElement('div');section.className='customer-intelligence';box.appendChild(section);}
  section.innerHTML=`<div class="hub-toolbar"><div><span class="hub-kicker">CRM</span><h3>Customer Intelligence</h3><p>One profile per customer, with order history and quick actions.</p></div><input id="crmSearch" placeholder="Search name, phone, postcode..."></div><div id="crmGrid" class="crm-grid"></div>`;
  const draw=()=>{const q=(document.getElementById('crmSearch')?.value||'').toLowerCase();const filtered=customers.filter(c=>[c.name,c.phone,c.email,c.address,...c.orders.map(o=>o.postcode)].join(' ').toLowerCase().includes(q));const grid=document.getElementById('crmGrid');grid.innerHTML=filtered.map(c=>`<article class="crm-card"><div class="crm-avatar">${esc((c.name||'C').split(/\s+/).slice(0,2).map(x=>x[0]).join(''))}</div><div class="crm-main"><h4>${esc(c.name)}</h4><p>${esc(c.phone||'No phone')} · ${esc(c.email||'No email')}</p><small>${esc(c.address||'Address not saved')}</small><div class="crm-stats"><span><b>${c.orders.length}</b> Orders</span><span><b>${money(c.spent)}</b> Spent</span><span><b>${money(c.balance)}</b> Due</span></div><div class="crm-actions"><button data-crm-order="${esc(c.orders[0]?.id||'')}">Latest Order</button><button data-crm-create="${esc(c.phone)}">New Order</button></div></div></article>`).join('')||'<div class="hub-empty">No customers match your search.</div>';grid.querySelectorAll('[data-crm-order]').forEach(b=>b.onclick=()=>{const o=orders().find(x=>x.id===b.dataset.crmOrder);if(o)document.querySelector(`.editBtn[data-id="${CSS.escape(o.id)}"]`)?.click();else nav('orders');});grid.querySelectorAll('[data-crm-create]').forEach(b=>b.onclick=()=>{nav('dashboard');setTimeout(()=>document.getElementById('phone')?.focus(),100);});};
  document.getElementById('crmSearch').oninput=draw;draw();
}

function enhanceDeliveryOperations(){
  const page=document.getElementById('calendarPage'); if(!page||!page.classList.contains('active'))return;
  if(document.getElementById('routePlanner'))return;
  const wrap=document.createElement('div');wrap.id='routePlanner';wrap.className='route-planner box';wrap.innerHTML=`<div class="hub-toolbar"><div><span class="hub-kicker">DISPATCH INTELLIGENCE</span><h3>Route & Capacity Planner</h3><p>Orders grouped by postcode area for faster planning. No driver section required.</p></div><div class="capacity-control"><label>Daily capacity</label><input id="deliveryCapacity" type="number" min="1" value="15"></div></div><div id="routeGroups" class="route-groups"></div>`;page.appendChild(wrap);
  const cap=document.getElementById('deliveryCapacity');cap.value=localStorage.getItem('deliveryCapacity')||15;cap.onchange=()=>{const value=Math.max(1,Math.floor(Number(cap.value)||15));cap.value=value;localStorage.setItem('deliveryCapacity',String(value));draw();};
  function draw(){const date=new Date(window._calendarDate||new Date());const month=date.getMonth(),year=date.getFullYear();const list=orders().filter(o=>{const d=new Date(o.expectedDeliveryDateTime||'');return d.getFullYear()===year&&d.getMonth()===month&&o.status!=='Cancelled';});const areas={};list.forEach(o=>{const location=String(o.postcode||o.address||'Unknown');const area=location.trim().split(/\s+/)[0].toUpperCase()||'Unknown';(areas[area]??=[]).push(o);});const groups=Object.entries(areas).sort((a,b)=>b[1].length-a[1].length);document.getElementById('routeGroups').innerHTML=groups.length?groups.map(([area,items])=>`<div class="route-card"><div><strong>${esc(area)}</strong><small>${items.length} deliveries · ${Math.max(0,(Number(cap.value)||15)-items.length)} capacity left</small></div><div class="route-orders">${items.slice(0,8).map(o=>`<span>${esc(o.customer||o.id)}</span>`).join('')}${items.length>8?`<span>+${items.length-8} more</span>`:''}</div></div>`).join(''):'<div class="hub-empty">No deliveries in this month.</div>';}
  draw();
}

function addGlobalCommandBar(){
  if(document.getElementById('globalCommandBar'))return;
  const b=document.createElement('div');
  b.id='globalCommandBar';
  b.className='command-backdrop';
  b.hidden=true;
  b.innerHTML=`<div class="command-modal" role="dialog" aria-modal="true" aria-label="Command Search"><div class="command-head"><span><i class="fa-solid fa-terminal"></i> Command Search</span><button id="commandClose" type="button">Close</button></div><input id="commandInput" autocomplete="off" placeholder="Search customer, phone, postcode, order ID, email, amount..."><div id="commandResults"></div></div>`;
  document.body.appendChild(b);
  const input=document.getElementById('commandInput');
  const close=()=>{b.hidden=true;b.style.display='none';document.body.classList.remove('command-open');};
  const open=()=>{b.hidden=false;b.style.display='grid';document.body.classList.add('command-open');input.value='';document.getElementById('commandResults').innerHTML='';setTimeout(()=>input.focus(),30);};
  document.getElementById('commandClose').onclick=close;
  b.onclick=e=>{if(e.target===b)close();};
  input.oninput=()=>{const q=input.value.toLowerCase().trim();const found=q?orders().filter(o=>[o.id,o.customer,o.phone,o.postcode,o.address,o.status,o.totalAmount].some(v=>String(v||'').toLowerCase().includes(q))).slice(0,12):[];document.getElementById('commandResults').innerHTML=q?(found.map(o=>`<button class="command-result" data-id="${esc(o.id)}"><strong>${esc(o.id)} · ${esc(o.customer||'')}</strong><small>${esc(o.status||'Pending')} · ${esc(o.postcode||o.phone||'')}</small></button>`).join('')||'<div class="hub-empty">No matching orders.</div>'):'';document.querySelectorAll('.command-result').forEach(x=>x.onclick=()=>{close();const o=orders().find(y=>y.id===x.dataset.id);if(o)document.querySelector(`.editBtn[data-id="${CSS.escape(o.id)}"]`)?.click();});};
  document.querySelectorAll('[data-command-open="true"]').forEach(el=>el.addEventListener('click',e=>{e.preventDefault();open();document.querySelectorAll('.menu li').forEach(li=>li.classList.remove('active'));el.closest('li')?.classList.add('active');document.querySelector('aside')?.classList.remove('mobile-open');}));
  // Command Search is intentionally NOT opened automatically after login and does not hijack Ctrl/Cmd+K.
  window._openCommandSearch=open;
  window._closeCommandSearch=close;
  window.addEventListener('keydown',e=>{if(e.key==='Escape' && !b.hidden)close();});
}

function initHub(){addTagsToCreatedOrder();addTagInput();addGlobalCommandBar();enhanceCustomers();enhanceDeliveryOperations();document.querySelector('[data-page="calendar"]')?.addEventListener('click',()=>setTimeout(enhanceDeliveryOperations,180));document.querySelector('[data-page="customers"]')?.addEventListener('click',()=>setTimeout(enhanceCustomers,180));}
setTimeout(initHub,1200);
window.addEventListener('orders:loaded',()=>{enhanceCustomers();addTagsToCreatedOrder();if(document.getElementById('calendarPage')?.classList.contains('active'))enhanceDeliveryOperations();});
