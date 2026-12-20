import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
export async function GET(){
  if(!hasDatabase) return NextResponse.json({source:"local",tickets:[]});
  const prisma=await getPrisma(); const tickets=await prisma.ticket.findMany({include:{creator:true,assignee:true,category:true,comments:{include:{author:true},orderBy:{createdAt:"asc"}}},orderBy:{createdAt:"desc"}});
  return NextResponse.json({source:"postgresql",tickets});
}
export async function POST(req:Request){
  const session=await auth(); if(!session?.user) return NextResponse.json({error:"No autenticado"},{status:401});
  if(!hasDatabase) return NextResponse.json({error:"DATABASE_URL no configurada"},{status:503});
  const b=await req.json(); if(!b.title||String(b.title).length>120||String(b.description??"").length>2000) return NextResponse.json({error:"Datos no válidos"},{status:400});
  const prisma=await getPrisma(); const category=await prisma.category.upsert({where:{name:b.category},update:{},create:{name:b.category}});
  const ticket=await prisma.ticket.create({data:{title:b.title,description:b.description,priority:b.priority,creatorId:session.user.id!,categoryId:category.id},include:{creator:true,category:true,comments:true}});
  return NextResponse.json(ticket,{status:201});
}
export async function PATCH(req:Request){
  const session=await auth(); if(!session?.user) return NextResponse.json({error:"No autenticado"},{status:401});
  if(!hasDatabase) return NextResponse.json({error:"DATABASE_URL no configurada"},{status:503});
  const b=await req.json(); if(!b.title||String(b.title).length>120||String(b.description??"").length>2000) return NextResponse.json({error:"Datos no válidos"},{status:400});
  const prisma=await getPrisma(); const ticket=await prisma.ticket.update({where:{id:b.id},data:{status:b.status,assigneeId:b.assigneeId??undefined},include:{creator:true,assignee:true,category:true,comments:true}});
  return NextResponse.json(ticket);
}
export async function DELETE(req:Request){
  const session=await auth(); if(!session?.user) return NextResponse.json({error:"No autenticado"},{status:401});
  if(!hasDatabase) return NextResponse.json({error:"DATABASE_URL no configurada"},{status:503});
  const {id}=await req.json(); const prisma=await getPrisma(); await prisma.ticket.delete({where:{id}}); return NextResponse.json({ok:true});
}
