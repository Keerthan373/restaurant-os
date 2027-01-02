"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { LayoutDashboard, Utensils, ClipboardList, ChartNoAxesCombined, CreditCard, Plus, LogOut, ChefHat, Clock3, CheckCircle2, CircleDollarSign, ToggleLeft, ToggleRight } from "lucide-react";

type Restaurant={id:string;name:string;slug:string};
type Item={id:string;name:string;description:string;price:number;available:boolean;category_id:string|null};
type Order={id:string;order_number:number;status:string;subtotal:number;created_at:string;table_id:string|null;customer_note:string;restaurant_id:string};
type Payment={id:string;order_id:string;method:string;status:string;amount:number};
type OrderItemSale={item_name:string;quantity:number;unit_price:number;order_id:string};
const tabs=[{id:"overview",label:"Overview",icon:LayoutDashboard},{id:"menu",label:"Menu",icon:Utensils},{id:"orders",label:"Orders",icon:ClipboardList},{id:"analytics",label:"Analytics",icon:ChartNoAxesCombined},{id:"payments",label:"Payments",icon:CreditCard}];
const money=(n:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(n||0));
const nextStatus:Record<string,string>={received:"accepted",accepted:"preparing",preparing:"ready",ready:"served"};
export default function Home(){
 const [session,setSession]=useState<Session|null>(null),[restaurant,setRestaurant]=useState<Restaurant|null>(null),[items,setItems]=useState<Item[]>([]),[orders,setOrders]=useState<Order[]>([]),[orderItems,setOrderItems]=useState<OrderItemSale[]>([]),[payments,setPayments]=useState<Payment[]>([]),[tab,setTab]=useState("overview"),[loading,setLoading]=useState(Boolean(supabase)),[error,setError]=useState(""),[showAdd,setShowAdd]=useState(false),[name,setName]=useState(""),[price,setPrice]=useState(""),[desc,setDesc]=useState(""),[restaurantName,setRestaurantName]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!supabase)return;
  let active=true;
  void supabase.auth.getSession().then(({data})=>{
    if(!active)return;
    setSession(data.session);
    if(data.session)void load(data.session.user.id);
    else setLoading(false);
  });
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,nextSession)=>{
    if(!active)return;
    setSession(nextSession);
    if(nextSession)void load(nextSession.user.id);
    else{setRestaurant(null);setLoading(false)}
  });
  return()=>{active=false;subscription.unsubscribe()};
 },[]);
 async function load(uid:string){
  if(!supabase)return;
  setLoading(true);
  const {data:r,error:e}=await supabase.from("restaurants").select("id,name,slug").eq("owner_id",uid).maybeSingle();
  if(e){setError(e.message);setLoading(false);return}
  if(!r){setRestaurant(null);setLoading(false);return}
  setRestaurant(r as Restaurant);
  const [i,o,p]=await Promise.all([
    supabase.from("menu_items").select("*").eq("restaurant_id",r.id).order("created_at",{ascending:false}),
    supabase.from("orders").select("*").eq("restaurant_id",r.id).order("created_at",{ascending:false}).limit(150),
    supabase.from("payments").select("*")
  ]);
  const menuRows=(i.data||[]) as Item[];
  const orderRows=(o.data||[]) as Order[];
  const paymentRows=(p.data||[]) as Payment[];
  setItems(menuRows);
  setOrders(orderRows);
  const orderIds=orderRows.map(row=>row.id);
  const oi=orderIds.length
    ? await supabase.from("order_items").select("item_name,quantity,unit_price,order_id").in("order_id",orderIds)
    : {data:[]};
  setOrderItems((oi.data||[]) as OrderItemSale[]);
  setPayments(paymentRows.filter(row=>orderIds.includes(row.order_id)));
  setLoading(false);
 }
 async function setup(){if(!supabase||!session)return;setBusy(true);const slug=restaurantName.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");const {data,error:e}=await supabase.from("restaurants").insert({owner_id:session.user.id,name:restaurantName,slug}).select().single();if(e){setError(e.message)}else{await supabase.from("restaurant_tables").insert([{restaurant_id:data.id,label:"Table 1"},{restaurant_id:data.id,label:"Table 2"},{restaurant_id:data.id,label:"Table 3"}]);await load(session.user.id)}setBusy(false)}
 async function addItem(){if(!supabase||!restaurant||!name.trim()||Number(price)<0)return;setBusy(true);const {error:e}=await supabase.from("menu_items").insert({restaurant_id:restaurant.id,name:name.trim(),description:desc,price:Number(price),available:true});if(e)setError(e.message);else{setName("");setPrice("");setDesc("");setShowAdd(false);await load(session.user.id)}setBusy(false)}
 async function toggleItem(item:Item){if(!supabase)return;const {error:e}=await supabase.from("menu_items").update({available:!item.available}).eq("id",item.id);if(e)setError(e.message);else setItems(v=>v.map(x=>x.id===item.id?{...x,available:!x.available}:x))}
 async function advance(order:Order){if(!supabase)return;const status=order.status==="cancelled"?"received":nextStatus[order.status];if(!status)return;const {error:e}=await supabase.from("orders").update({status,updated_at:new Date().toISOString()}).eq("id",order.id);if(e)setError(e.message);else setOrders(v=>v.map(x=>x.id===order.id?{...x,status}:x))}
 async function markPaid(p:Payment){if(!supabase)return;const {error:e}=await supabase.from("payments").update({status:"paid",updated_at:new Date().toISOString()}).eq("id",p.id);if(e)setError(e.message);else setPayments(v=>v.map(x=>x.id===p.id?{...x,status:"paid"}:x))}
 async function editItem(item:Item){
  const nextName=window.prompt("Menu item name",item.name);
  if(nextName===null)return;
  const nextPrice=window.prompt("Price in ₹",String(item.price));
  if(nextPrice===null)return;
  const amount=Number(nextPrice);
  if(!nextName.trim()||!Number.isFinite(amount)||amount<0){setError("Enter a valid item name and a price of zero or more.");return}
  const nextDescription=window.prompt("Description",item.description||"");
  if(nextDescription===null)return;
  if(!supabase)return;
  setBusy(true);
  const {error:e}=await supabase.from("menu_items").update({name:nextName.trim(),price:amount,description:nextDescription.trim()}).eq("id",item.id);
  if(e)setError(e.message);
  else setItems(v=>v.map(x=>x.id===item.id?{...x,name:nextName.trim(),price:amount,description:nextDescription.trim()}:x));
  setBusy(false);
 }
 async function deleteItem(item:Item){
  if(!supabase||!window.confirm(`Delete "${item.name}" from the menu? Past order records will be kept.`))return;
  setBusy(true);
  const {error:e}=await supabase.from("menu_items").delete().eq("id",item.id);
  if(e)setError(e.message);
  else setItems(v=>v.filter(x=>x.id!==item.id));
  setBusy(false);
 }
 async function cancelOrder(order:Order){
  if(!supabase||order.status==="served"||order.status==="cancelled")return;
  if(!window.confirm(`Cancel order #${order.order_number}?`))return;
  setBusy(true);
  const {error:e}=await supabase.from("orders").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",order.id);
  if(e)setError(e.message);
  else setOrders(v=>v.map(x=>x.id===order.id?{...x,status:"cancelled"}:x));
  setBusy(false);
 }
 const total=orders.filter(o=>o.status!=="cancelled").reduce((s,o)=>s+Number(o.subtotal),0),pending=orders.filter(o=>o.status==="received").length,paid=payments.filter(p=>p.status==="paid").reduce((s,p)=>s+Number(p.amount),0);
 const itemStats=useMemo(()=>{const map=new Map<string,number>();for(const item of items)map.set(item.name,0);for(const row of orderItems)map.set(row.item_name,(map.get(row.item_name)||0)+Number(row.quantity));return Array.from(map.entries()).map(([name,quantity])=>({name,quantity})).sort((a,b)=>b.quantity-a.quantity)},[orderItems,items]);const unitsSold=orderItems.reduce((s,row)=>s+Number(row.quantity),0);
 if(loading)return <main className="shell"><div className="panel card">Loading restaurant workspace…</div></main>;
 if(!session)return <main className="shell"><div className="panel card" style={{maxWidth:500,margin:"10vh auto",padding:32}}><div style={{display:"flex",alignItems:"center",gap:10,color:"#246b4b"}}><ChefHat/> <b>TABLEFLOW</b></div><h1 style={{fontFamily:"Manrope",fontSize:32,marginBottom:6}}>Run your restaurant.<br/>Not your paperwork.</h1><p className="muted">Sign in to manage your menu, orders and payments.</p><Link className="btn" style={{display:"inline-block",textDecoration:"none",marginTop:18}} href="/login">Continue to sign in</Link></div></main>;
 if(!restaurant)return <main className="shell"><div className="panel card" style={{maxWidth:520,margin:"8vh auto",padding:30}}><span className="pill green">FIRST-TIME SETUP</span><h1 style={{fontFamily:"Manrope"}}>Set up your restaurant</h1><p className="muted">Create your workspace. You can add menu items and tables next.</p><input className="field" placeholder="Restaurant name" value={restaurantName} onChange={e=>setRestaurantName(e.target.value)}/><button className="btn" style={{marginTop:12,width:"100%"}} disabled={!restaurantName.trim()||busy} onClick={setup}>{busy?"Creating…":"Create restaurant"}</button>{error&&<p style={{color:"#b33"}}>{error}</p>}</div></main>;
 return <main className="shell"><header style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24}}><div style={{display:"flex",alignItems:"center",gap:12}}><div style={{background:"#e7f1e9",padding:11,borderRadius:13,color:"#226b4c"}}><ChefHat size={23}/></div><div><b style={{fontFamily:"Manrope",fontSize:19}}>Tableflow</b><div className="muted" style={{fontSize:12}}>RESTAURANT OS</div></div></div><div style={{display:"flex",alignItems:"center",gap:12}}><span className="muted hide-mobile">{restaurant.name}</span><button className="btn-light" onClick={()=>supabase?.auth.signOut()}><LogOut size={16}/></button></div></header>
 <div className="layout" style={{display:"grid",gridTemplateColumns:"210px 1fr",gap:22,alignItems:"start"}}><aside className="sidebar panel" style={{padding:10,position:"sticky",top:18}}><div className="muted" style={{fontSize:11,fontWeight:800,padding:"10px 12px",letterSpacing:1}}>WORKSPACE</div>{tabs.map(t=><button key={t.id} className={"navbtn "+(tab===t.id?"active":"")} onClick={()=>setTab(t.id)}><t.icon size={18}/>{t.label}</button>)}<div style={{borderTop:"1px solid var(--line)",margin:"12px 4px",padding:"14px 10px"}}><div className="muted" style={{fontSize:11}}>CUSTOMER MENU</div><Link href={"/menu/"+restaurant.slug} target="_blank" style={{fontWeight:700,color:"#246b4b",fontSize:13}}>Open QR menu ↗</Link></div></aside>
 <section style={{minWidth:0}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,marginBottom:18}}><div><h1 style={{fontFamily:"Manrope",fontSize:27,margin:"0 0 4px"}}>{tabs.find(t=>t.id===tab)?.label}</h1><p className="muted" style={{margin:0,fontSize:13}}>{tab==="overview"?"Here’s what’s happening today.":tab==="menu"?"Keep your customer menu accurate.":tab==="orders"?"Track every order from received to served.":tab==="analytics"?"Understand sales and item performance.":"Reconcile cash, UPI and online payments."}</p></div>{tab==="menu"&&<button className="btn" onClick={()=>setShowAdd(!showAdd)}><Plus size={16} style={{verticalAlign:"middle"}}/> Add item</button>}</div>
 {error&&<div className="panel card" style={{marginBottom:12,color:"#a43c3c"}}>{error}<button onClick={()=>setError("")} style={{float:"right",border:0,background:"none"}}>×</button></div>}
 {tab==="overview"&&<><div className="gridstats">{[{label:"Orders today",value:orders.filter(o=>new Date(o.created_at).toDateString()===new Date().toDateString()).length,sub:"All order statuses",icon:ClipboardList},{label:"Gross sales",value:money(total),sub:"Non-cancelled orders",icon:CircleDollarSign},{label:"Awaiting action",value:pending,sub:"New orders",icon:Clock3},{label:"Payments received",value:money(paid),sub:"Marked as paid",icon:CheckCircle2}].map((s)=><div className="panel card" key={s.label}><div className="muted" style={{fontSize:13}}>{s.label}</div><div style={{fontSize:26,fontWeight:800,fontFamily:"Manrope",margin:"10px 0 4px"}}>{s.value}</div><div className="muted" style={{fontSize:12}}>{s.sub}</div></div>)}</div><div className="panel" style={{marginTop:18}}><div style={{padding:18,display:"flex",justifyContent:"space-between"}}><b>Recent orders</b><button className="btn-light" onClick={()=>setTab("orders")}>View all</button></div><div className="tablewrap"><table><thead><tr><th>Order</th><th>Table</th><th>Time</th><th>Total</th><th>Status</th></tr></thead><tbody>{orders.slice(0,6).map(o=><tr key={o.id}><td>#{o.order_number}</td><td>{o.table_id?"Table":"—"}</td><td>{new Date(o.created_at).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</td><td>{money(o.subtotal)}</td><td><span className="pill">{o.status}</span></td></tr>)}{!orders.length&&<tr><td colSpan={5} className="muted">No orders yet. Share your QR menu to receive the first order.</td></tr>}</tbody></table></div></div></>}
 {tab==="menu"&&<>{showAdd&&<div className="panel card" style={{marginBottom:14}}><h3 style={{marginTop:0}}>New menu item</h3><div style={{display:"grid",gridTemplateColumns:"2fr 1fr",gap:10}}><input className="field" placeholder="Item name" value={name} onChange={e=>setName(e.target.value)}/><input className="field" type="number" min="0" placeholder="Price ₹" value={price} onChange={e=>setPrice(e.target.value)}/></div><input className="field" style={{marginTop:10}} placeholder="Description (optional)" value={desc} onChange={e=>setDesc(e.target.value)}/><button className="btn" style={{marginTop:10}} onClick={addItem} disabled={busy||!name.trim()||price===""}>Save item</button></div>}<div className="panel"><div style={{padding:16,display:"flex",justifyContent:"space-between",gap:10}}><b>Menu items · {items.length}</b><span className="muted" style={{fontSize:12}}>Unavailable items are hidden from customers</span></div><div className="tablewrap"><table><thead><tr><th>Item</th><th>Price</th><th>Availability</th><th>Action</th></tr></thead><tbody>{items.map(i=><tr key={i.id}><td><b>{i.name}</b><div className="muted" style={{fontSize:12}}>{i.description}</div></td><td>{money(i.price)}</td><td><span className={"pill "+(i.available?"green":"red")}>{i.available?"Available":"Sold out"}</span></td><td><div style={{display:"flex",gap:6}}><button className="btn-light" onClick={()=>editItem(i)}>Edit</button><button className="btn-light" onClick={()=>toggleItem(i)}>{i.available?<ToggleRight size={17}/>:<ToggleLeft size={17}/>}</button><button className="btn-light" onClick={()=>deleteItem(i)}>Delete</button></div></td></tr>)}{!items.length&&<tr><td colSpan={4} className="muted">Your menu is empty. Add your first item.</td></tr>}</tbody></table></div></div></>}
 {tab==="orders"&&<div className="panel"><div style={{padding:16,display:"flex",alignItems:"center",justifyContent:"space-between"}}><b>All orders · {orders.length}</b><button className="btn-light" onClick={()=>load(session.user.id)}>Refresh</button></div><div className="tablewrap"><table><thead><tr><th>Order</th><th>Table</th><th>Placed</th><th>Amount</th><th>Status</th><th>Next step</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td><b>#{o.order_number}</b></td><td>{o.table_id?"Assigned":"—"}</td><td>{new Date(o.created_at).toLocaleString("en-IN")}</td><td>{money(o.subtotal)}</td><td><span className={"pill "+(o.status==="served"?"green":o.status==="cancelled"?"red":"")}>{o.status}</span></td><td>{nextStatus[o.status]?<><button className="btn-light" onClick={()=>advance(o)}>{nextStatus[o.status]} →</button><button className="btn-light" style={{marginLeft:5}} onClick={()=>cancelOrder(o)}>Cancel</button></>:<span className="muted">{o.status==="cancelled"?"Cancelled":"Complete"}</span>}</td></tr>)}{!orders.length&&<tr><td colSpan={6} className="muted">Orders will appear here when customers order from your QR menu.</td></tr>}</tbody></table></div></div>}
 {tab==="analytics"&&<><div className="gridstats"><div className="panel card"><div className="muted">Total orders</div><h2>{orders.length}</h2></div><div className="panel card"><div className="muted">Gross sales</div><h2>{money(total)}</h2></div><div className="panel card"><div className="muted">Average order value</div><h2>{money(orders.length?total/orders.filter(o=>o.status!=="cancelled").length||0:0)}</h2></div><div className="panel card"><div className="muted">Units sold</div><h2>{unitsSold}</h2></div></div><div className="panel card" style={{marginTop:16}}><h3 style={{marginTop:0}}>Sales snapshot</h3><p className="muted">Revenue is calculated from non-cancelled orders. Item rankings use quantities from recorded order lines.</p><div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:16,marginTop:16}}><div><b>Best sellers</b>{itemStats.slice(0,5).map((x,i)=><div key={x.name} style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderBottom:"1px solid var(--line)"}}><span>{i+1}. {x.name}</span><b>{x.quantity}</b></div>)}{!itemStats.length&&<p className="muted">No item sales yet.</p>}</div><div><b>Least sold</b>{itemStats.slice(-5).reverse().map(x=><div key={x.name} style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderBottom:"1px solid var(--line)"}}><span>{x.name}</span><b>{x.quantity}</b></div>)}{!itemStats.length&&<p className="muted">No item sales yet.</p>}</div></div><div style={{height:12,background:"#edf2ed",borderRadius:20,overflow:"hidden",marginTop:20}}><div style={{width:total?Math.min(100,paid/total*100)+"%":"0%",height:"100%",background:"#2b7956"}}/></div><small className="muted">Paid share of gross sales: {total?Math.round(paid/total*100):0}%</small></div></>}
 {tab==="payments"&&<div className="panel"><div style={{padding:16}}><b>Payment reconciliation · {payments.length}</b><p className="muted" style={{fontSize:12}}>Only mark cash or UPI as paid after confirming receipt. Online payments stay pending until a verified gateway is connected.</p></div><div className="tablewrap"><table><thead><tr><th>Order</th><th>Method</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{payments.map(p=><tr key={p.id}><td>#{orders.find(o=>o.id===p.order_id)?.order_number||"—"}</td><td>{p.method.toUpperCase()}</td><td>{money(p.amount)}</td><td><span className={"pill "+(p.status==="paid"?"green":"orange")}>{p.status}</span></td><td>{p.status==="pending"&&p.method!=="online"?<button className="btn-light" onClick={()=>markPaid(p)}>Confirm received</button>:<span className="muted">—</span>}</td></tr>)}{!payments.length&&<tr><td colSpan={5} className="muted">No payments yet.</td></tr>}</tbody></table></div></div>}
 </section></div></main>;
}
