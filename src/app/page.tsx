"use client";
import { useEffect, useState } from "react";
import { categorias, usuariosDemo, type Ticket, type User } from "@/lib/model";
import { ticketsDemo } from "@/lib/tickets";
import { cambiarEstado, filtrarTickets, metricas } from "@/lib/ticket-utils";
const inicial: Ticket[] = ticketsDemo.map(t=>({...t,descripcion:"Incidencia de demostración.",comentarios:[]}));
export default function Home(){
 const [user,setUser]=useState<User|null>(null);
 const [tickets,setTickets]=useState<Ticket[]>(inicial);
 const [titulo,setTitulo]=useState(""); const [categoria,setCategoria]=useState("Acceso"); const [prioridad,setPrioridad]=useState<Ticket["prioridad"]>("Media");
 const [filtro,setFiltro]=useState("Todas"); const [busqueda,setBusqueda]=useState(""); const [aviso,setAviso]=useState(""); const [comentario,setComentario]=useState<Record<number,string>>({});
 useEffect(()=>{const u=localStorage.getItem("ticketlab-user"); if(u) setUser(JSON.parse(u)); const t=localStorage.getItem("ticketlab-tickets"); if(t) setTickets(JSON.parse(t));},[]);
 useEffect(()=>{localStorage.setItem("ticketlab-tickets",JSON.stringify(tickets));},[tickets]);
 function entrar(u:User){setUser(u);localStorage.setItem("ticketlab-user",JSON.stringify(u));}
 function salir(){setUser(null);localStorage.removeItem("ticketlab-user");}
 function crear(e:React.FormEvent){e.preventDefault(); if(!titulo.trim()||!user) return; setTickets([{id:Math.max(0,...tickets.map(t=>t.id))+1,titulo,descripcion:"",cliente:user.nombre,categoria,prioridad,estado:"Abierta",tecnico:"Sin asignar",comentarios:[]},...tickets]); setTitulo(""); setAviso("Incidencia creada.");}
 const visibles=filtrarTickets(tickets,busqueda,filtro); const m=metricas(tickets);
 if(!user) return <main className="mx-auto max-w-xl px-5 py-16"><p className="font-semibold text-violet-700">TicketLab</p><h1 className="mt-2 text-4xl font-extrabold">Entra como demo</h1><p className="mt-3 text-slate-600">Elige un rol para ver rutas protegidas y permisos. Sin contraseñas reales.</p><div className="mt-8 grid gap-3">{usuariosDemo.map(u=><button key={u.id} onClick={()=>entrar(u)} className="card p-5 text-left transition hover:ring-brand/40"><strong>{u.nombre}</strong><span className="block text-sm text-slate-500">{u.email} · {u.rol}</span></button>)}</div></main>;
 return <main className="mx-auto max-w-5xl px-5 py-10">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold text-violet-700">TicketLab</p><h1 className="text-3xl font-extrabold">Hola, {user.nombre} <span className="text-base font-semibold text-violet-700">({user.rol})</span></h1></div><button onClick={salir} className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-danger-soft px-4 py-2.5 font-semibold text-danger ring-1 ring-danger/25 transition hover:bg-danger hover:text-white" aria-label="Cerrar sesión"><span aria-hidden="true">⎋</span> Cerrar sesión</button></header>
  <section className="mt-8 grid gap-4 sm:grid-cols-5">{[["Total",m.total],["Abiertas",m.abiertas],["En curso",m.enCurso],["Resueltas",m.resueltas],["Altas sin resolver",m.altas]].map(([k,v])=><div key={k} className="card p-4"><p className="text-sm text-muted">{k}</p><p className="mt-1 text-3xl font-extrabold">{v}</p></div>)}</section>
  {aviso&&<p role="status" className="mt-4 rounded-control bg-success-soft px-4 py-3 font-semibold text-success">{aviso}</p>}
  <div className="mt-6"><label className="label" htmlFor="buscar">Buscar incidencias</label><input id="buscar" value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Título, cliente, categoría, técnico o número…" className="input"/></div>
  <form onSubmit={crear} className="card mt-8 grid gap-4 p-5 sm:grid-cols-2">
   <div className="sm:col-span-2"><label className="label" htmlFor="titulo">Nueva incidencia</label><input id="titulo" value={titulo} onChange={e=>setTitulo(e.target.value)} placeholder="Ej.: No puedo acceder a mi cuenta" className="input"/></div>
   <div><label className="label" htmlFor="categoria">Categoría</label><select id="categoria" value={categoria} onChange={e=>setCategoria(e.target.value)} className="input">{categorias.map(c=><option key={c.id}>{c.nombre}</option>)}</select></div>
   <div><label className="label" htmlFor="prioridad">Prioridad</label><select id="prioridad" value={prioridad} onChange={e=>setPrioridad(e.target.value as Ticket["prioridad"])} className="input"><option>Baja</option><option>Media</option><option>Alta</option></select></div>
   <button className="btn-primary sm:col-span-2">Crear incidencia</button>
  </form>
  <div className="mt-6 flex gap-2">{["Todas","Abierta","En curso","Resuelta"].map(f=><button key={f} onClick={()=>setFiltro(f)} className={`rounded-full px-4 py-2 text-sm font-semibold ${filtro===f?"bg-violet-700 text-white":"bg-white"}`}>{f}</button>)}</div>
  <section className="mt-4 card overflow-hidden">{visibles.map(t=><article key={t.id} className="flex flex-wrap items-center gap-3 border-b p-5 last:border-0"><span className="font-mono text-sm text-slate-400">#{t.id}</span><div className="min-w-52 flex-1"><h2 className="font-semibold">{t.titulo}</h2><p className="text-sm text-slate-500">{t.cliente} · {t.categoria} · {t.tecnico}</p></div><span className={`pill ${t.estado==="Resuelta"?"bg-success-soft text-success":t.estado==="En curso"?"bg-info-soft text-info":"bg-warning-soft text-warning"}`}>{t.estado}</span><span className={`pill ${t.prioridad==="Alta"?"bg-danger-soft text-danger":t.prioridad==="Media"?"bg-warning-soft text-warning":"bg-accent-soft text-accent"}`}>{t.prioridad}</span>
   {user.rol!=="cliente"&&<select value={t.estado} aria-label="Estado" onChange={e=>{setTickets(tickets.map(x=>x.id===t.id?cambiarEstado(x,e.target.value as Ticket["estado"],user.nombre):x)); setAviso(`Incidencia #${t.id} ahora está ${e.target.value}.`);}} className="w-auto rounded-control border border-line bg-white cursor-pointer px-3 py-2 text-sm font-semibold text-ink"><option>Abierta</option><option>En curso</option><option>Resuelta</option></select>}
   {(user.rol==="admin"||t.cliente===user.nombre)&&<button onClick={()=>setTickets(tickets.filter(x=>x.id!==t.id))} className="text-sm font-semibold text-red-700">Borrar</button>}
  <div className="w-full border-t border-line pt-3">{t.comentarios.map(c=><p key={c.id} className="text-sm"><strong>{c.autor}:</strong> {c.texto}</p>)}<form className="mt-2 flex gap-2" onSubmit={e=>{e.preventDefault(); const texto=(comentario[t.id]||"").trim(); if(!texto) return; setTickets(tickets.map(x=>x.id===t.id?{...x,comentarios:[...x.comentarios,{id:crypto.randomUUID(),ticketId:t.id,autor:user.nombre,texto,fecha:new Date().toISOString()}]}:x)); setComentario({...comentario,[t.id]:""}); setAviso(`Comentario añadido a #${t.id}.`);}}><input value={comentario[t.id]||""} onChange={e=>setComentario({...comentario,[t.id]:e.target.value})} placeholder="Añadir comentario…" className="input" aria-label={`Comentario en incidencia ${t.id}`}/><button className="btn-ghost shrink-0">Comentar</button></form></div></article>)}</section>
 </main>;
}
