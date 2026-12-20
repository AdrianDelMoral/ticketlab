"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { categorias, usuariosDemo, type Notificacion, type Ticket, type User } from "@/lib/model";
import { ticketsDemo } from "@/lib/tickets";
import { estadisticasPorAgente, filtrarTickets, fueraDeSla, metricas } from "@/lib/ticket-utils";
import { estadoHaciaApi, notificacionDesdeApi, prioridadHaciaApi, ticketDesdeApi, type NotificacionApi, type TicketApi } from "@/lib/api-tickets";
import { signIn, signOut, useSession } from "next-auth/react";
import { puedeBorrar, puedeCambiarEstado, puedeReasignar, rolDesdeApi } from "@/lib/roles";
import PlantillasRespuesta from "@/components/PlantillasRespuesta";
import { etiquetaEstadoEnvio, etiquetaTipoEnvio, formatearDuracion, tiempoMedioResolucionMs } from "@/lib/resolucion";
interface Asignable { id: string; nombre: string; usuario?: string | null; rol: User["rol"]; }
const inicial: Ticket[] = ticketsDemo.map((t,i)=>({...t,descripcion:"Incidencia de demostración.",asignadoId:t.tecnico==="Sara"?"u1":t.tecnico==="Adrián"?"u-admin":null,creadaEn:new Date(Date.now()-(i===0?72:10)*3600000).toISOString(),comentarios:[],actividades:[{id:`demo-act-${t.id}`,tipo:"CREADA",descripcion:`${t.cliente} creó la incidencia`,autor:t.cliente,fecha:new Date(Date.now()-(i===0?72:10)*3600000).toISOString()}]}));
export default function Home(){
 const {data:session,status}=useSession(); const user:User|null=session?.user?{id:session.user.id||"",nombre:session.user.name||"",email:session.user.email||"",rol:rolDesdeApi((session.user as {role?:string}).role)}:null; const [email,setEmail]=useState("sruiz"); const [password,setPassword]=useState("demo1234"); const [error,setError]=useState("");
 const [tickets,setTickets]=useState<Ticket[]>([]);
 const [titulo,setTitulo]=useState(""); const [categoria,setCategoria]=useState("Acceso"); const [prioridad,setPrioridad]=useState<Ticket["prioridad"]>("Media");
 const [filtro,setFiltro]=useState("Todas"); const [filtroAsignado,setFiltroAsignado]=useState("todas"); const [asignables,setAsignables]=useState<Asignable[]>([]); const [busqueda,setBusqueda]=useState(""); const [aviso,setAviso]=useState(""); const [comentario,setComentario]=useState<Record<number,string>>({}); const [parallax,setParallax]=useState({x:0,y:0}); const [claveAdmin,setClaveAdmin]=useState(""); const [soloSla,setSoloSla]=useState(false); const [soloEnvio,setSoloEnvio]=useState(false);
 const [usuariosAdmin,setUsuariosAdmin]=useState<Asignable[]>([]); const [nuevoNombre,setNuevoNombre]=useState(""); const [nuevoUsuario,setNuevoUsuario]=useState(""); const [nuevoRol,setNuevoRol]=useState<User["rol"]>("agente"); const [nuevaClave,setNuevaClave]=useState("");
 const [notificaciones,setNotificaciones]=useState<Notificacion[]>([]); const [cargando,setCargando]=useState(false); const [guardando,setGuardando]=useState(false); const [modoLocal,setModoLocal]=useState(false); const [errorApi,setErrorApi]=useState("");
 useEffect(()=>{ if(!session?.user) return; let vivo=true; setCargando(true);
   fetch("/api/tickets").then(async r=>{ if(!r.ok) throw new Error(); return r.json(); })
   .then(async d=>{ if(!vivo) return; if(d.source!=="postgresql") throw new Error(); setTickets((d.tickets as TicketApi[]).map(ticketDesdeApi)); setModoLocal(false); setErrorApi("");
     const r=await fetch("/api/users/assignable"); if(r.ok&&vivo){ const u=await r.json(); setAsignables(u.users as Asignable[]); }
     const rn=await fetch("/api/notifications"); if(rn.ok&&vivo){ const dn=await rn.json(); setNotificaciones((dn.notifications as NotificacionApi[]).map(notificacionDesdeApi)); }
     if(rolDesdeApi((session.user as {role?:string}).role)==="admin"){ const ra=await fetch("/api/admin/users"); if(ra.ok&&vivo){ const ua=await ra.json(); setUsuariosAdmin(ua.users as Asignable[]); } } })
   .catch(()=>{ if(!vivo) return; setTickets(inicial); setAsignables(usuariosDemo.filter(u=>u.rol!=="cliente").map(u=>({id:u.id,nombre:u.nombre,usuario:u.usuario,rol:u.rol}))); setModoLocal(true); setErrorApi("No se pudo conectar con la API: estás en modo local de demostración y los cambios no se guardan en el servidor."); })
   .finally(()=>{ if(vivo) setCargando(false); });
   return ()=>{vivo=false;};
 },[session?.user?.id]);
 async function entrar(e:React.FormEvent){e.preventDefault(); const r=await signIn("credentials",{username:email,password,redirect:false}); if(r?.error) setError("Usuario o contraseña incorrectos.");}
 function salir(){signOut({redirect:false});}
 async function llamar(url:string,method:string,body:unknown):Promise<TicketApi|null>{
   const r=await fetch(url,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const d=await r.json().catch(()=>({}));
   if(!r.ok) throw new Error(d.error||"La API devolvió un error.");
   return method==="DELETE"?null:(d as TicketApi);
 }
 function actividadLocal(t:Ticket,descripcion:string):Ticket{ return {...t,actividades:[...(t.actividades??[]),{id:crypto.randomUUID(),tipo:"LOCAL",descripcion,autor:user?.nombre??"",fecha:new Date().toISOString()}]}; }
 function fallo(e:unknown){ setErrorApi(e instanceof Error?e.message:"Algo falló al guardar. Inténtalo de nuevo."); }
 async function crear(e:React.FormEvent){e.preventDefault(); if(!titulo.trim()||!user||guardando) return;
   if(modoLocal){ setTickets([{id:Math.max(0,...tickets.map(t=>t.id))+1,titulo,descripcion:"",cliente:user.nombre,categoria,prioridad,estado:"Abierta",tecnico:"Sin asignar",asignadoId:null,creadaEn:new Date().toISOString(),comentarios:[],actividades:[{id:crypto.randomUUID(),tipo:"CREADA",descripcion:`${user.nombre} creó la incidencia`,autor:user.nombre,fecha:new Date().toISOString()}]},...tickets]); setTitulo(""); setAviso("Incidencia creada en modo local."); return; }
   setGuardando(true); setErrorApi("");
   try{ const t=await llamar("/api/tickets","POST",{title:titulo,description:"",category:categoria,priority:prioridadHaciaApi(prioridad)}); if(t) setTickets([ticketDesdeApi(t),...tickets]); setTitulo(""); setAviso("Incidencia creada y guardada en PostgreSQL."); }
   catch(err){ fallo(err); } finally{ setGuardando(false); } }
 async function cambiarEstadoApi(t:Ticket,estado:Ticket["estado"]){ if(guardando) return;
   if(modoLocal||!t.apiId){ setTickets(tickets.map(x=>x.id===t.id?actividadLocal({...x,estado,tecnico:user?.nombre??x.tecnico,asignadoId:user?.id??x.asignadoId},`${user?.nombre} cambió el estado a ${estado}`):x)); setAviso(`Incidencia #${t.id} ahora está ${estado}.`); return; }
   setGuardando(true); setErrorApi("");
   try{ const r=await llamar("/api/tickets","PATCH",{id:t.apiId,status:estadoHaciaApi(estado),assigneeId:user?.id||undefined}); if(r) setTickets(tickets.map(x=>x.id===t.id?ticketDesdeApi(r):x)); setAviso(`Incidencia #${t.id} ahora está ${estado}.`); }
   catch(err){ fallo(err); } finally{ setGuardando(false); } }
 async function asignar(t:Ticket,assigneeId:string|null){ if(guardando) return;
   const persona=asignables.find(a=>a.id===assigneeId);
   if(modoLocal||!t.apiId){ setTickets(tickets.map(x=>x.id===t.id?actividadLocal({...x,tecnico:persona?.nombre??"Sin asignar",asignadoId:assigneeId},assigneeId?`${user?.nombre} asignó la incidencia a ${persona?.nombre}`:`${user?.nombre} dejó la incidencia sin asignar`):x)); setAviso(assigneeId?`Incidencia #${t.id} asignada a ${persona?.nombre}.`:`Incidencia #${t.id} sin asignar.`); return; }
   setGuardando(true); setErrorApi("");
   try{ const r=await llamar("/api/tickets","PATCH",{id:t.apiId,assigneeId}); if(r) setTickets(tickets.map(x=>x.id===t.id?ticketDesdeApi(r):x)); setAviso(assigneeId?`Incidencia #${t.id} asignada a ${persona?.nombre} y guardada en PostgreSQL.`:`Incidencia #${t.id} sin asignar.`); }
   catch(err){ fallo(err); } finally{ setGuardando(false); } }
 async function borrar(t:Ticket){ if(guardando) return;
   if(modoLocal||!t.apiId){ setTickets(tickets.filter(x=>x.id!==t.id)); setAviso(`Incidencia #${t.id} borrada en modo local.`); return; }
   setGuardando(true); setErrorApi("");
   try{ await llamar("/api/tickets","DELETE",{id:t.apiId}); setTickets(tickets.filter(x=>x.id!==t.id)); setAviso(`Incidencia #${t.id} borrada.`); }
   catch(err){ fallo(err); } finally{ setGuardando(false); } }
 async function comentar(t:Ticket){ const texto=(comentario[t.id]||"").trim(); if(!texto||!user||guardando) return;
   if(modoLocal||!t.apiId){ setTickets(tickets.map(x=>x.id===t.id?actividadLocal({...x,comentarios:[...x.comentarios,{id:crypto.randomUUID(),ticketId:t.id,autor:user.nombre,texto,fecha:new Date().toISOString()}]},`${user.nombre} comentó en la incidencia`):x)); setComentario({...comentario,[t.id]:""}); setAviso(`Comentario añadido a #${t.id} en modo local.`); return; }
   setGuardando(true); setErrorApi("");
   try{ const r=await llamar(`/api/tickets/${t.apiId}/comments`,"POST",{body:texto}); if(r) setTickets(tickets.map(x=>x.id===t.id?ticketDesdeApi(r):x)); setComentario({...comentario,[t.id]:""}); setAviso(`Comentario añadido a #${t.id}.`); }
   catch(err){ fallo(err); } finally{ setGuardando(false); } }
 const noLeidas=notificaciones.filter(n=>!n.leida).length;
 async function marcarLeida(n:Notificacion){ setNotificaciones(notificaciones.map(x=>x.id===n.id?{...x,leida:true}:x)); if(!modoLocal) await fetch("/api/notifications",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:n.id})}).catch(()=>{}); }
 async function marcarTodasLeidas(){ setNotificaciones(notificaciones.map(x=>({...x,leida:true}))); if(!modoLocal) await fetch("/api/notifications",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({all:true})}).catch(()=>{}); }
 const visibles=filtrarTickets(tickets,busqueda,filtro,filtroAsignado,soloSla,new Date(),soloEnvio); const m=metricas(tickets); const stats=estadisticasPorAgente(tickets,asignables); const tiempoMedioGlobal=tiempoMedioResolucionMs(tickets);
 if(status==="loading") return <main className="mx-auto max-w-xl px-5 py-16"><p>Cargando sesión…</p></main>;
 if(!user) return <main onMouseMove={e=>setParallax({x:(e.clientX/innerWidth-.5)*18,y:(e.clientY/innerHeight-.5)*12})} className="relative min-h-screen overflow-hidden px-5 py-10 lg:px-16">
  <div aria-hidden="true" className="hero-noise pointer-events-none absolute inset-0 opacity-60" style={{transform:`translate(${parallax.x}px,${parallax.y}px)`}} />
  <div aria-hidden="true" className="pointer-events-none absolute -right-10 top-6 select-none font-display text-[22rem] leading-none text-primary/15" style={{transform:`translate(${-parallax.x}px,${-parallax.y}px)`}}>T</div>
  <div className="relative grid gap-10 lg:grid-cols-12">
   <section className="lg:col-span-5 lg:col-start-2 lg:pt-24">
    <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
    <h1 className="animate-mask mt-6 font-display text-7xl leading-[.95] lg:text-8xl">Inicia sesión</h1>
    <p className="animate-peripheral mt-8 max-w-md text-body text-muted-foreground">Login real con Auth.js. Roles guardados en PostgreSQL. Demo agente/coordinador/cliente con contraseña <strong>demo1234</strong>. Admin solo Adrián, con GitHub o con su usuario adelmor7.</p>
    <p className="animate-peripheral mt-10 font-mono text-caption uppercase tracking-widest text-muted-foreground">02 — Soporte / 03 — Roles / 04 — PostgreSQL</p>
   </section>
   <section className="animate-cta lg:col-span-5 lg:col-start-8 lg:translate-y-16">
    <form onSubmit={entrar} className="card grid gap-4 border p-6"><div><label className="label font-mono uppercase" htmlFor="email">01 Usuario</label><input id="email" type="text" autoComplete="username" placeholder="Ej.: adelmor7" value={email} onChange={e=>setEmail(e.target.value)} className="input" required/></div><div><label className="label font-mono uppercase" htmlFor="password">02 Contraseña</label><input id="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} className="input" required/></div>{error&&<p role="alert" className="font-semibold text-destructive">{error}</p>}<button className="btn-primary transition-transform hover:-translate-y-0.5">Entrar</button></form>
    <button onClick={()=>signIn("github")} className="btn-ghost mt-4 w-full cursor-pointer font-mono uppercase">03 Entrar como admin con GitHub</button>
    <div className="mt-4 grid gap-2">{usuariosDemo.map((u,i)=><button key={u.id} onClick={()=>setEmail(u.usuario||u.email)} className="card cursor-pointer border p-4 text-left"><span className="font-mono text-caption text-primary">0{i+1}</span> <strong>{u.nombre}</strong><span className="block text-caption text-muted-foreground">{u.usuario||u.email} · {u.rol}</span></button>)}</div>
   </section>
  </div>
 </main>;
 return <main className="mx-auto max-w-5xl px-5 py-10">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold text-primary">TicketLab</p><h1 className="text-h1">Hola, {user.nombre} <span className="text-base font-semibold text-primary">({user.rol})</span></h1></div><button onClick={salir} className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-4 py-2.5 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground" aria-label="Cerrar sesión"><span aria-hidden="true">⎋</span> Cerrar sesión</button></header>
  <section className="mt-8 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">{[["Total",m.total],["Abiertas",m.abiertas],["En curso",m.enCurso],["Resueltas",m.resueltas],["Altas sin resolver",m.altas],["Fuera de SLA",m.fueraSla]].map(([k,v])=><div key={k} className="card flex min-h-32 flex-col justify-between p-4"><p className="whitespace-nowrap text-xs font-mono uppercase tracking-wide text-muted-foreground lg:text-[11px] xl:text-xs">{k}</p><p className="mt-1 text-h1">{v}</p></div>)}</section>
  <section className="card mt-6 grid gap-3 p-5">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-mono text-caption uppercase tracking-widest text-primary">Notificaciones{noLeidas>0?` · ${noLeidas} sin leer`:""}</h2>{noLeidas>0&&<button onClick={marcarTodasLeidas} className="cursor-pointer text-sm font-semibold text-primary">Marcar todas como leídas</button>}</div>
   {notificaciones.length===0?<p className="text-muted-foreground">No tienes notificaciones. Te avisaremos aquí cuando te asignen una incidencia, comenten en una tuya o cambie su estado.</p>:<ul className="grid gap-2">{notificaciones.map(n=><li key={n.id} className="flex flex-wrap items-center gap-2 border-t border-border pt-2"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${n.leida?"bg-muted":"bg-primary"}`}/><span className={`min-w-52 flex-1 text-sm ${n.leida?"text-muted-foreground":"font-semibold"}`}>{n.texto}<span className="block font-mono text-caption text-muted-foreground">{new Date(n.fecha).toLocaleString("es-ES",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</span></span>{n.ticketApiId&&<Link href={`/incidencias/${n.ticketApiId}`} onClick={()=>marcarLeida(n)} className="cursor-pointer text-sm font-semibold text-primary">Ver detalle</Link>}{!n.leida&&<button onClick={()=>marcarLeida(n)} className="cursor-pointer text-sm font-semibold text-muted-foreground">Marcar leída</button>}</li>)}</ul>}
  </section>
  {aviso&&<p role="status" className="mt-4 rounded-control bg-success-soft px-4 py-3 font-semibold text-success">{aviso}</p>}
  {errorApi&&<p role="alert" className="mt-4 rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">{errorApi}</p>}
  {cargando&&<p role="status" className="mt-4 font-mono text-caption uppercase tracking-widest text-muted-foreground">Cargando incidencias desde PostgreSQL…</p>}
  {user.rol==="admin"&&<form className="card mt-6 grid gap-3 p-5" onSubmit={async e=>{e.preventDefault(); if(claveAdmin.length<10){setErrorApi("La contraseña de adelmor7 debe tener al menos 10 caracteres.");return;} setGuardando(true); setErrorApi(""); try{ await llamar("/api/admin/credentials","POST",{password:claveAdmin}); setClaveAdmin(""); setAviso("Contraseña privada de adelmor7 guardada. Ya puedes entrar con ese usuario."); }catch(err){ fallo(err); } finally{ setGuardando(false); }}}>
   <div><label className="label" htmlFor="clave-admin">Contraseña privada de adelmor7 (admin)</label><input id="clave-admin" type="password" autoComplete="new-password" value={claveAdmin} onChange={e=>setClaveAdmin(e.target.value)} placeholder="Mínimo 10 caracteres, solo la sabes tú" className="input"/></div>
   <button disabled={guardando} className="btn-ghost cursor-pointer disabled:cursor-not-allowed disabled:opacity-60">{guardando?"Guardando…":"Guardar contraseña de adelmor7"}</button>
  </form>}
  {user.rol==="admin"&&<section className="card mt-6 grid gap-4 p-5">
   <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Panel de admin · Usuarios y roles</h2>
   <form className="grid gap-3 sm:grid-cols-2" onSubmit={async e=>{e.preventDefault(); if(guardando) return; setGuardando(true); setErrorApi(""); try{ const r=await fetch("/api/admin/users",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:nuevoNombre,username:nuevoUsuario,role:nuevoRol.toUpperCase(),password:nuevaClave})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw new Error(d.error||"No se pudo crear el usuario."); setUsuariosAdmin([...usuariosAdmin,d as Asignable]); setNuevoNombre(""); setNuevoUsuario(""); setNuevaClave(""); setAviso(`Usuario ${(d as Asignable).usuario} creado con rol ${(d as Asignable).rol}.`); }catch(err){ fallo(err); } finally{ setGuardando(false); }}}>
    <div><label className="label" htmlFor="nuevo-nombre">Nombre</label><input id="nuevo-nombre" value={nuevoNombre} onChange={e=>setNuevoNombre(e.target.value)} placeholder="Ej.: Ana Pérez" className="input" required/></div>
    <div><label className="label" htmlFor="nuevo-usuario">Usuario</label><input id="nuevo-usuario" value={nuevoUsuario} onChange={e=>setNuevoUsuario(e.target.value.toLowerCase())} placeholder="Ej.: aperez3" className="input" required/></div>
    <div><label className="label" htmlFor="nuevo-rol">Rol</label><select id="nuevo-rol" value={nuevoRol} onChange={e=>setNuevoRol(e.target.value as User["rol"])} className="input cursor-pointer"><option value="agente">Agente</option><option value="coordinador">Coordinador</option><option value="cliente">Cliente</option><option value="admin">Admin</option></select></div>
    <div><label className="label" htmlFor="nueva-clave">Contraseña inicial</label><input id="nueva-clave" type="password" autoComplete="new-password" value={nuevaClave} onChange={e=>setNuevaClave(e.target.value)} placeholder="Mínimo 8 caracteres" className="input" required/></div>
    <button disabled={guardando} className="btn-primary cursor-pointer sm:col-span-2 disabled:cursor-not-allowed disabled:opacity-60">{guardando?"Guardando…":"Crear usuario"}</button>
   </form>
   <ul className="grid gap-2">{usuariosAdmin.map(u=><li key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2"><span><strong>{u.nombre}</strong> <span className="font-mono text-caption text-muted-foreground">{u.usuario??""}</span></span><span className="pill bg-accent-soft text-accent">{u.rol}</span></li>)}</ul>
  </section>}
  {(user.rol==="coordinador"||user.rol==="admin")&&<section className="card mt-6 grid gap-3 p-5">
   <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Estadísticas por agente</h2>
   <p className="text-sm text-muted-foreground">Tiempo medio de resolución global: <strong className="text-foreground">{formatearDuracion(tiempoMedioGlobal)}</strong> (tiempo activo hasta resolverse, sin contar lo que pasa resuelta antes de una reapertura).</p>
   {stats.length===0?<p className="text-muted-foreground">Todavía no hay incidencias asignadas.</p>:<ul className="grid gap-2">{stats.map(e=><li key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2"><strong>{e.nombre}</strong><span className="font-mono text-caption uppercase tracking-widest text-muted-foreground">{e.asignadas} asignadas · {e.resueltas} resueltas · {e.fueraSla} fuera de SLA · {e.reaperturas} reaperturas · tiempo medio {formatearDuracion(e.tiempoMedioMs)}</span></li>)}</ul>}
  </section>}
  <div className="mt-6"><label className="label" htmlFor="buscar">Buscar incidencias</label><input id="buscar" value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Título, cliente, categoría, técnico o número…" className="input"/></div>
  <form onSubmit={crear} className="card mt-8 grid gap-4 p-5 sm:grid-cols-2">
   <div className="sm:col-span-2"><label className="label" htmlFor="titulo">Nueva incidencia</label><input id="titulo" value={titulo} onChange={e=>setTitulo(e.target.value)} placeholder="Ej.: No puedo acceder a mi cuenta" className="input"/></div>
   <div><label className="label" htmlFor="categoria">Categoría</label><select id="categoria" value={categoria} onChange={e=>setCategoria(e.target.value)} className="input">{categorias.map(c=><option key={c.id}>{c.nombre}</option>)}</select></div>
   <div><label className="label" htmlFor="prioridad">Prioridad</label><select id="prioridad" value={prioridad} onChange={e=>setPrioridad(e.target.value as Ticket["prioridad"])} className="input"><option>Baja</option><option>Media</option><option>Alta</option></select></div>
   <button disabled={guardando} className="btn-primary cursor-pointer sm:col-span-2 disabled:cursor-not-allowed disabled:opacity-60">{guardando?"Guardando…":"Crear incidencia"}</button>
  </form>
  <div className="mt-6 flex flex-wrap items-center gap-2">{["Todas","Abierta","En curso","Resuelta"].map(f=><button key={f} onClick={()=>setFiltro(f)} className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold ${filtro===f?"bg-primary text-primary-foreground":"bg-card"}`}>{f}</button>)}
   <button onClick={()=>setSoloSla(!soloSla)} aria-pressed={soloSla} className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold ${soloSla?"bg-destructive text-primary-foreground":"bg-card text-destructive ring-1 ring-destructive/40"}`}>Fuera de SLA</button>
   <button onClick={()=>setSoloEnvio(!soloEnvio)} aria-pressed={soloEnvio} className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold ${soloEnvio?"bg-primary text-primary-foreground":"bg-card text-primary ring-1 ring-primary/40"}`}>Con envío en curso</button>
   <label className="ml-2 font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor="filtro-asignado">Asignado</label>
   <select id="filtro-asignado" value={filtroAsignado} onChange={e=>setFiltroAsignado(e.target.value)} className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground">
    <option value="todas">Todas las personas</option><option value="sin-asignar">Sin asignar</option>
    {asignables.map(a=><option key={a.id} value={a.id}>{a.nombre}{a.usuario?` (${a.usuario})`:""}</option>)}
   </select></div>
  <section className="mt-4 card overflow-hidden">{!cargando&&visibles.length===0&&<p className="p-5 text-muted-foreground">No hay incidencias que coincidan. Crea la primera arriba.</p>}{visibles.map(t=><article key={t.id} className="flex flex-wrap items-center gap-3 border-b p-5 last:border-0"><span className="font-mono text-caption font-mono uppercase tracking-widest text-muted-foreground-foreground">#{t.id}</span><div className="min-w-52 flex-1"><h2 className="font-semibold">{t.titulo}</h2><p className="text-caption font-mono uppercase tracking-widest text-muted-foreground-foreground">{t.cliente} · {t.categoria} · {t.tecnico}</p></div><span className={`pill ${t.estado==="Resuelta"?"bg-success-soft text-success":t.estado==="En curso"?"bg-info-soft text-info":"bg-warning-soft text-warning"}`}>{t.estado}</span><span className={`pill ${t.prioridad==="Alta"?"bg-destructive-soft text-destructive":t.prioridad==="Media"?"bg-warning-soft text-warning":"bg-accent-soft text-accent"}`}>{t.prioridad}</span>{fueraDeSla(t)&&<span className="pill bg-destructive text-primary-foreground" title="Lleva más de 48 horas sin resolverse: revisar qué ocurre">Fuera de SLA · revisar</span>}{(t.reaperturas??0)>0&&<span className="pill bg-warning-soft text-warning">Reabierta {t.reaperturas} {t.reaperturas===1?"vez":"veces"}</span>}{(t.envios??[]).filter(e=>!["ENTREGADO","DEVUELTO"].includes(e.estado)).map(e=><span key={e.id} className="pill bg-info-soft text-info">Envío {etiquetaTipoEnvio(e.tipo).toLowerCase()} · {etiquetaEstadoEnvio(e.estado)}</span>)}
   {puedeCambiarEstado(user.rol)&&<select value={t.estado} aria-label="Estado" disabled={guardando} onChange={e=>cambiarEstadoApi(t,e.target.value as Ticket["estado"])} className="w-auto rounded-control border border-border bg-card cursor-pointer px-3 py-2 text-sm font-semibold text-foreground"><option>Abierta</option><option>En curso</option><option>Resuelta</option></select>}
   {puedeReasignar(user.rol)&&<span className="inline-flex items-center gap-2"><label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor={`asignar-${t.id}`}>Asignar a</label><select id={`asignar-${t.id}`} value={t.asignadoId??""} aria-label={`Asignar incidencia ${t.id}`} disabled={guardando} onChange={e=>asignar(t,e.target.value||null)} className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60"><option value="">Sin asignar</option>{asignables.map(a=><option key={a.id} value={a.id}>{a.nombre}{a.usuario?` (${a.usuario})`:""} · {a.rol}</option>)}</select></span>}
   {t.apiId&&<Link href={`/incidencias/${t.apiId}`} className="cursor-pointer text-sm font-semibold text-primary">Ver detalle</Link>}{t.apiId&&<Link href={`/incidencias/${t.apiId}#historico`} className="cursor-pointer text-sm font-semibold text-primary">Histórico</Link>}{t.apiId&&t.estado==="Resuelta"&&<Link href={`/incidencias/${t.apiId}#reabrir`} className="cursor-pointer text-sm font-semibold text-destructive">Reabrir</Link>}{t.apiId&&(t.envios??[]).length>0&&<Link href={`/incidencias/${t.apiId}#envios`} className="cursor-pointer text-sm font-semibold text-primary">Envíos</Link>}
   {(puedeBorrar(user.rol,t.creadorId===user.id)||(modoLocal&&t.cliente===user.nombre))&&<button disabled={guardando} onClick={()=>borrar(t)} className="cursor-pointer text-sm font-semibold text-destructive disabled:cursor-not-allowed disabled:opacity-60">Borrar</button>}
  <div className="w-full border-t border-border pt-3">{t.comentarios.map(c=><p key={c.id} className="text-sm"><strong>{c.autor}:</strong> {c.texto}</p>)}{(t.actividades??[]).length>0&&<div className="mt-3 border-t border-border pt-3"><p className="font-mono text-caption uppercase tracking-widest text-muted-foreground">Historial</p><ul className="mt-2 grid gap-1">{(t.actividades??[]).map(a=><li key={a.id} className="font-mono text-caption text-muted-foreground"><span className="text-primary">{new Date(a.fecha).toLocaleString("es-ES",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</span> · {a.descripcion}</li>)}</ul></div>}{user.rol!=="cliente"&&<div className="mt-3"><PlantillasRespuesta idBase={`ticket-${t.id}`} cliente={t.cliente} textoActual={comentario[t.id]||""} onElegir={texto=>setComentario({...comentario,[t.id]:texto})}/></div>}<form className="mt-2 flex gap-2" onSubmit={e=>{e.preventDefault(); comentar(t);}}><input value={comentario[t.id]||""} onChange={e=>setComentario({...comentario,[t.id]:e.target.value})} placeholder="Añadir comentario…" className="input" aria-label={`Comentario en incidencia ${t.id}`}/><button disabled={guardando} className="btn-ghost shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60">Comentar</button></form></div></article>)}</section>
 </main>;
}
