import * as T from 'three/webgpu'
import {Fn,If,Loop,uniform,uniformArray,vec2,vec3,vec4,int,float,uv,dot,mix,smoothstep,
  interleavedGradientNoise,screenCoordinate,rtt,textureSize,textureLoad,ivec2} from 'three/tsl'
import {HEAD,TAIL,RIVE,SAMPLES} from './beam-visibility.js'
import {depthBracket} from './scene-viewport.js'
import {smooth} from './math.js'
import {kelvin} from './interiors.js'

const limit=16

// Relative Henyey-Greenstein phase, with an isotropic floor for the
// multiple-scattered part. mu=+1 when looking into an approaching light.
function phase(mu){
  const g=.59,d=mu.clamp(-1,1).mul(-2*g).add(1+g*g)
  return float(.36*(1-g*g)).div(d.mul(d.sqrt())).add(.49)
}

// Integrate only the part of a ray inside an emitter's bounding sphere.
// The near side of the glass is finite, so let its own luminous surface
// terminate the integral. The centre visibility test separately rejects
// bulbs around a corner whose sphere protrudes in front of the wall.
function lanterns(field,ray,end,jitter,depthAt){
  const sum=vec3(0).toVar()
  // White at the mantle, tungsten in the beam, amber in the outer fringe.
  const mantle=kelvin(2850),beam=kelvin(2700),fringe=kelvin(2480)
  Loop({start:int(0),end:field.count,type:'int',condition:'<'},({i})=>{
    const k=i.mul(int(3)),source=field.table.element(k)
    const axis=field.table.element(k.add(int(1)))
    const centre=source.xyz.add(axis.xyz.mul(axis.w.mul(.46)))
    const at=dot(ray,centre)
    const offset=centre.sub(ray.mul(at))
    const chord=axis.w.mul(.68).pow2().sub(dot(offset,offset))
    If(chord.greaterThan(0).and(at.greaterThan(0)).and(at.lessThan(end.add(axis.w))),()=>{
      const projection=field.table.element(k.add(int(2)))
      // Sample a small aperture on the glass. Avoid whole-cone flicker
      // from a single wrought iron bar passing through the optical axis.
      const clear=q=>smoothstep(-.32,-.16,depthAt(q).sub(projection.z))
      const aperture=vec2(projection.w,0)
      const visible=clear(projection.xy).mul(.4).add(clear(projection.xy.add(aperture)).mul(.3))
        .add(clear(projection.xy.sub(aperture)).mul(.3)).mul(source.w)
      const start=at.sub(chord.sqrt()).max(0)
      const stop=at.add(chord.sqrt()).min(end)
      If(visible.greaterThan(.0001).and(stop.greaterThan(start)),()=>{
        const projector=axis.y.greaterThan(0)
        const along=dot(source.xyz,ray)
        const delta=ray.mul(along).sub(source.xyz)
        const r2=dot(delta,delta)
        // Analytic radial column of the near-source aerosol. Requiring
        // a clear line to the lamp depth preserves cables and mullions.
        const gate=smoothstep(-.22,.09,end.sub(along)).mul(smoothstep(0,.35,along))
        const core=r2.mul(44).add(1).reciprocal().mul(.48)
        const wing=r2.mul(3.9).add(1).reciprocal().mul(.084)
        const near=r2.mul(-.87).exp().mul(gate).mul(projector.select(.22,1))
        const glow=mantle.mul(core).add(fringe.mul(wing)).mul(near)
        const ds=stop.sub(start).div(14)
        const integral=float(0).toVar()
        Loop(14,({i:j})=>{
          const t=start.add(float(j).add(jitter).mul(ds))
          const p=ray.mul(t).sub(source.xyz)
          const h=dot(p,axis.xyz)
          const side=p.sub(axis.xyz.mul(h))
          const width=h.max(0).mul(projector.select(.29,.49)).add(.16)
          const angular=dot(side,side).div(width.pow2()).mul(-1.83).exp()
          const axial=smoothstep(0,.25,h).mul(smoothstep(.61,1,h.div(axis.w)).oneMinus())
          integral.addAssign(angular.mul(axial).div(h.pow2().mul(.64).add(1)))
        })
        const mist=integral.mul(ds).mul(phase(dot(ray,axis.xyz).negate())).mul(projector.select(.068,.086))
        // The same thin air lies between the eye and a distant lamp.
        const air=at.mul(-.0062).exp()
        sum.addAssign(glow.add(beam.mul(mist)).mul(visible).mul(air))
      })
    })
  })
  // A row of lanterns in line keeps its separate cores. Roll off by the
  // brightest channel so the overlap neither clips nor turns yellow.
  return sum.div(sum.r.mul(.34).add(1))
}

// Clip against the six planes of a tapered beam in its own frame. For
// each plane p + t*v >= 0. Pack the two sloping pairs into four lanes.
function clipBeam(p,v,width,slope,range,end){
  const margins=vec4(p.xy,p.xy.negate()).add(vec4(width,width)).add(vec4(slope,slope).mul(p.z))
  const rates=vec4(v.xy,v.xy.negate()).add(vec4(slope,slope).mul(v.z))
  const positive=rates.greaterThanEqual(0)
  const t=margins.negate().div(positive.select(rates.max(.00001),rates.min(-.00001)))
  const enter=positive.select(t,vec4(0)),leave=positive.select(vec4(end),t)
  const z=vec2(0,range).sub(p.z).div(v.z.greaterThanEqual(0).select(v.z.max(.00001),v.z.min(-.00001)))
  const start=enter.x.max(enter.y).max(enter.z).max(enter.w).max(z.x.min(z.y)).max(0)
  const stop=leave.x.min(leave.y).min(leave.z).min(leave.w).min(z.x.max(z.y)).min(end)
  return vec2(start,stop).toVar()
}

function vehicles(passing,eye,ray,end,jitter){
  const sum=vec3(0).toVar()
  const playerRow=passing.data.length/4
  Loop({start:int(0),end:passing.count.add(int(1)),type:'int',condition:'<'},({i})=>{
    const k=i.mul(int(4)),table=passing.beams
    const origin=table.element(k),axis=table.element(k.add(int(1)))
    const player=i.equal(int(0))
    const row=player.select(int(playerRow),i.sub(int(1)))
    const offset=eye.sub(origin.xyz)
    const right=vec2(axis.y.negate(),axis.x)
    const forward=dot(axis.xy,ray.xz)
    const longitudinal=dot(axis.xy,offset.xz)
    for(const front of [true,false]){
      const lens=table.element(k.add(int(front?2:3)))
      const sign=front?1:-1
      const z=longitudinal.mul(sign).sub(lens.x)
      const grade=axis.z.mul(sign).sub(front?.024:0)
      const p=vec3(dot(offset.xz,right),offset.y.sub(lens.y).sub(z.mul(grade)),z)
      const v=vec3(dot(ray.xz,right),ray.y.sub(forward.mul(sign).mul(grade)),forward.mul(sign))
      const range=front?24:1.35
      const bounds=clipBeam(p,v,vec2(lens.z.add(.32),front?.23:.27),front?vec2(.36,.14):vec2(.45,.35),range,end)
      If(lens.w.greaterThan(.001).and(bounds.y.greaterThan(bounds.x)),()=>{
        const steps=front?18:12
        const ds=bounds.y.sub(bounds.x).div(steps)
        const integral=float(0).toVar()
        const spread=front?player.select(RIVE.spread,HEAD.spread):float(TAIL.spread)
        const setback=front?player.select(RIVE.setback,HEAD.setback):float(TAIL.setback)
        const reach=front?player.select(RIVE.range,HEAD.range):float(TAIL.range)
        Loop(steps,({i:j})=>{
          const stratum=front?jitter:jitter.mul(.34).add(.33)
          const t=bounds.x.add(float(j).add(stratum).mul(ds))
          const q=p.add(v.mul(t)).toVar()
          const half=q.z.add(setback).mul(spread)
          const lateral=q.x.mul(sign).div(half)
          // Point reads avoid interpolating an open ray into a blocked
          // one. Subtract half a quantisation step at the blocking face.
          const column=lateral.mul(.5).add(.5).mul(SAMPLES).clamp(0,SAMPLES-1).toInt()
          const depth=textureLoad(passing.depth,ivec2(column,row))
          const hit=(front?depth.r:depth.g).sub(.5/255).mul(reach)
          const open=smoothstep(0,.24,hit.sub(q.z)).mul(smoothstep(.88,1,lateral.abs()).oneMinus())
          const width=q.z.mul(front?.195:.28).add(front?.186:.235)
          const height=q.z.mul(front?.086:.21).add(front?.14:.18)
          const pair=vec2(q.x.sub(lens.z),q.x.add(lens.z)).div(width).pow2()
          const lobes=pair.add(q.y.div(height).pow2()).mul(-1.52).exp()
          const profile=lobes.x.add(lobes.y)
          const fall=q.z.pow2().mul(front?.022:7.1).add(1).reciprocal()
          const kick=front?smoothstep(.015,.42,lateral).mul(.036):float(0)
          const cut=front?smoothstep(.044,.109,q.y.div(q.z.add(.77)).sub(kick)).oneMinus():float(1)
          const fade=smoothstep(range*.61,range,q.z).oneMinus()
          integral.addAssign(profile.mul(fall).mul(open).mul(fade).mul(cut))
        })
        const tint=front?mix(vec3(.69,.88,1),vec3(1,.79,.48),axis.w):vec3(1,.027,.006)
        const energy=integral.mul(ds).mul(lens.w).mul(front?.041:.262)
        const scatter=energy.mul(phase(v.z.negate()).min(front?3.7:1.65))
        sum.addAssign(tint.mul(scatter.div(scatter.mul(3.2).add(1))))
      })
    }
  })
  return sum
}

export class NightAir {
  data=Array.from({length:3*limit},()=>new T.Vector4())
  table=uniformArray(this.data,'vec4')
  count=uniform(0,'int')
  visible=[]
  point=new T.Vector3()
  constructor(stage,depthAt){
    this.stage=stage
    const {camera,passing,optics}=stage
    const world=uniform(camera.matrixWorld),inverse=uniform(camera.projectionMatrixInverse)
    const march=Fn(()=>{
      const at=uv()
      const view=inverse.mul(vec4(at.sub(.5).mul(vec2(2,-2)),0,1)).xyz
      const direction=world.mul(vec4(view,0)).xyz
      const ray=direction.normalize().toVar()
      const depth=depthAt(at).min(160).toVar()
      const end=depth.mul(view.length())
      const jitter=interleavedGradientNoise(screenCoordinate.xy).toVar()
      const lights=lanterns(this,ray,end,jitter,depthAt)
      const traffic=vehicles(passing,world.element(3).xyz,ray,end,jitter)
      return vec4(lights.add(traffic),depth)
    })()
    // Keep eye depth in alpha. Reject individual point taps against
    // full-resolution geometry before normalising the bilinear weights.
    const field=this.field=rtt(march,null,null,{resolutionScale:.5,depthBuffer:false,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter,autoUpdate:false})
    field.value.name='Loire · air nocturne'
    this.resolve=(at,z)=>{
      const result=vec3(0).toVar()
      If(optics.night.greaterThan(.001),()=>{
        const size=vec2(textureSize(field))
        const q=at.mul(size).sub(.5),base=q.floor(),delta=q.fract()
        const depth=z.min(160),tolerance=depth.mul(.024).add(.026)
        const taps=[]
        for(const x of [0,1])for(const y of [0,1]){
          const centre=base.add(vec2(x+.5,y+.5))
          const tap=field.sample(centre.div(size)).level(0).toVar()
          taps.push({x,y,tap})
        }
        const gap=depthBracket(depth,taps.map(t=>t.tap.a))
        const sum=vec4(0).toVar()
        for(const {x,y,tap} of taps){
          const weight=delta.sub(vec2(x,y)).abs().oneMinus()
          const match=smoothstep(tolerance.mul(.23),tolerance,tap.a.sub(depth).abs().sub(gap)).oneMinus()
          sum.addAssign(vec4(tap.rgb,1).mul(weight.x).mul(weight.y).mul(match))
        }
        result.assign(sum.rgb.div(sum.a.max(.16)).mul(optics.night))
      })
      return result
    }
  }
  update(){
    const {camera,practicals,hour}=this.stage
    this.field.autoUpdate=hour>.001
    if(!this.field.autoUpdate)return
    const {visible,point,data}=this
    visible.length=0
    for(const lamp of practicals.lamps){
      const d=camera.position.distanceToSquared(lamp.p)
      if(d>118**2)continue
      point.copy(lamp.p).applyMatrix4(camera.matrixWorldInverse)
      if(point.z>=-.05)continue
      lamp.depth=-point.z
      point.applyMatrix4(camera.projectionMatrix)
      if(Math.abs(point.x)>1||Math.abs(point.y)>1)continue
      lamp.u=point.x*.5+.5;lamp.v=.5-point.y*.5;lamp.distance=Math.sqrt(d)
      visible.push(lamp)
    }
    visible.sort((a,b)=>a.distance-b.distance)
    const far=visible[limit]?.distance??118
    this.count.value=Math.min(limit,visible.length)
    for(let i=0;i<this.count.value;i++){
      const {p,axis,throw:length,depth,distance,u,v}=visible[i]
      const edge=smooth(0,.044,Math.min(u,v,1-u,1-v))
      const fade=1-smooth(.79*far,far,distance)
      const eye=camera.position
      data[i*3].set(p.x-eye.x,p.y-eye.y,p.z-eye.z,edge*fade)
      data[i*3+1].set(axis.x,axis.y,axis.z,length)
      data[i*3+2].set(u,v,depth,.038*camera.projectionMatrix.elements[0]/depth)
    }
  }
}
