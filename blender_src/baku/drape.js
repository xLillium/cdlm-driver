// Use a short cloth bake to settle a linen skirt clamped to the table.
// Only the final folds are shipped. No runtime simulation or collision.
import {Part,rgb} from './forms.js'
const nx=56,ny=8,W=3.19,H=.446,dx=nx+1
const p=new Part('ToileTest')
const v=(i,j)=>j*dx+i
const light=rgb(0xffedc4)
await ba.session.reset({width:960,height:540,fps:24})
for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  const u=i/nx,q=j/ny,t=u*2*Math.PI
  const pleat=.019*Math.sin(t*9.5)+.011*Math.cos(t*14.5)+.008*Math.sin(t*4)
  p.point(W*(u-.5),-.514+pleat*(.07+.93*q)-.046*q*q,.841-H*q+.011*q*Math.sin(t*3),light)
  if(i&&j)p.face([v(i-1,j),v(i,j),v(i,j-1),v(i-1,j-1)],true)
}
const m=D.materials.new('Lin')
const cloth=await p.upload(m,[0,0,0])
const pins=cloth.vertex_groups.new({name:'Agrafes'})
pins.add(Array.from({length:dx},(_,i)=>i),1,'REPLACE')
const clothMod=cloth.modifiers.new('Plis','CLOTH')
const settings=clothMod.settings
settings.vertex_group_mass=pins.name
settings.mass=.23
settings.quality=7
settings.air_damping=5
settings.bending_stiffness=.42
settings.tension_stiffness=18
settings.compression_stiffness=14
settings.shear_stiffness=7
clothMod.collision_settings.use_collision=false
C.scene.frame_start=1;C.scene.frame_end=43
C.view_layer.update()
const sim=await ba.bake.physics({kind:'CLOTH',objects:[cloth.name],frame_start:1,frame_end:43})
C.scene.frame_set(43)
const mesh=await bulk.mesh_read({object:cloth.name,evaluated:true})
const pos=Array.from(mesh.positions)
fs.write('folds.json',JSON.stringify({nx,ny,pos}))
return {count:sim.count,first:pos.slice(0,3),last:pos.slice(-3)}
