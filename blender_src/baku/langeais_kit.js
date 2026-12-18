// Reusable Touraine / Langeais 1:1 architectural kit for Baku (Blender 5.3).
// Local frame: metres, Z up, street towards -Y, X runs left-to-right along the
// surveyed frontage edge from 0 to w, Z = 0 is the pavement datum at X = 0.
// Outputs match pierre.py / anne.py material buckets (stone, mineral, crepi,
// paint, iron, glass, matte, lampes) so zero new GPU materials are added.
import {MeshBuilder,makeMaterial} from './mesh_kit.js'

const {sin,cos,PI}=Math

export const PAL={
  limestone:0xe0d5bf,
  tuffeau:0xdacfb9,
  ash:0xb3a38b,
  ivory:0xf0e4ce,
  crepiWarm:0xdfd2ba,
  crepiOchre:0xd9c29c,
  crepiGrey:0xcbc5b9,
  slate:0x4b535d,
  zinc:0x6a7074,
  iron:0x343338,
  oak:0x523b2b,
  wood:0x795037,
  glass:0x354352,
  shutterBlue:0x5f7484,
  shutterGrey:0xb8b2a2,
  shutterGreen:0x465e4d,
  shutterCream:0xdcd4c2,
  bordeaux:0x6d2c32,
  shopSlate:0x5a6168,
  shopNavy:0x2f4356,
  shopGreen:0x375245,
  terracotta:0x9e5e47,
  brass:0xc2a566,
  lampWarm:0xffe4b5,
}

export class Front {
  parts=new Map()

  mesh(col,mat='paint'){
    const k=mat+'_'+col.toString(16)
    if(!this.parts.has(k))this.parts.set(k,{mat,col,b:new MeshBuilder()})
    return this.parts.get(k).b
  }

  box(x,y,z,w,d,h,c,m='paint',rot){
    this.mesh(c,m).addBox([x,y,z],[w,d,h],rot)
  }

  stone(x,y,z,w,d,h,c=PAL.limestone){
    this.box(x,y,z,w,d,h,c,'mineral')
  }

  tube(points,r,c=PAL.iron,mat='iron',segments=8){
    this.mesh(c,mat).addTube(points,r,{segments})
  }

  // Mitred horizontal moulding profile [[depth_out, height], ...].
  mould(x,y,z,w,profile,c=PAL.limestone,m='mineral'){
    const rings=[-1,1].map(s=>profile.map(([d,h])=>[x+s*(w/2+d*.54),y-d,z+h]))
    this.mesh(c,m).addLoft(rings,{capStart:true,capEnd:true})
  }

  // Moulded limestone drip cornice with zinc weather flashing on top.
  drip(x,y,z,w,c=PAL.limestone,m='mineral'){
    this.mould(x,y,z,w,[[-.024,0],[.025,0],[.115,.064],[.115,.097],[-.024,.112]],c,m)
    this.box(x,y-.05,z+.114,w+.154,.154,.019,PAL.zinc,'iron')
  }

  // Touraine modillion cornice + zinc half-round gutter along top eave.
  cornice(w,z,{modillions=true,step=.28,gutter=true,c=PAL.limestone,modCol=PAL.ivory}={}){
    this.drip(w/2,-.06,z-.24,w-.08,c)
    if(modillions){
      const n=Math.max(4,Math.floor((w-.3)/step))
      const dx=(w-.3)/n
      for(let i=0;i<=n;i++){
        this.stone(.15+i*dx,-.10,z-.33,.10,.22,.19,modCol)
      }
    }
    if(gutter){
      this.box(w/2,-.135,z-.06,w+.02,.24,.12,PAL.zinc,'iron')
    }
  }

  // Real wall with punched openings (holes: [[x, z, w, h], ...]) whose bottom
  // vertices follow longitudinal street slope and bury 6 cm into the pavement.
  wall(w,h,holes,slope=0,base=0,finish='stone',col=PAL.tuffeau,thick=.325){
    const cuts=[...new Set([0,w,...holes.flatMap(([x,,a])=>[x-a/2,x+a/2])])]
      .map(v=>Math.max(0,Math.min(w,v))).sort((a,b)=>a-b)
      .filter((v,i,a)=>i===0||v-a[i-1]>1e-4)
    const b=this.mesh(col,finish)
    const heights=[-1,...[...new Set([h,...holes.flatMap(([,z,,t])=>[z,z+t])])]
      .sort((a,b)=>a-b).filter((v,i,a)=>i===0||v-a[i-1]>1e-4)]
    const vertices=new Map()
    const vertex=(i,j,back)=>{
      const x=cuts[i],z=j?heights[j]:base+x*slope-.06
      const key=i+','+j+','+back
      if(!vertices.has(key))vertices.set(key,b.addVert(x,back*thick,z))
      return vertices.get(key)
    }
    const filled=(i,j)=>{
      if(i<0||j<0||i>=cuts.length-1||j>=heights.length-1)return false
      const u=(cuts[i]+cuts[i+1])/2,t=(heights[j]+heights[j+1])/2
      return !holes.some(([x,z,a,hh])=>Math.abs(u-x)<a/2-1e-4&&t>z+1e-4&&t<z+hh-1e-4)
    }
    for(let i=0;i<cuts.length-1;i++)for(let j=0;j<heights.length-1;j++){
      if(!filled(i,j))continue
      const ring=side=>[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>vertex(i+u,j+v,side))
      const face=ring(0),back=ring(1)
      b.addFace(face)
      b.addFace([...back].reverse())
      for(const [k,[u,v]] of [[0,-1],[1,0],[0,1],[-1,0]].entries()){
        const next=(k+1)%4
        if(!filled(i+u,j+v))b.addFace([face[next],face[k],back[k],back[next]])
      }
    }
  }

  // Alternating long-and-short dressed tuffeau corner quoins.
  quoins(x,z0,z1,{side=1,step=.38,c1=PAL.limestone,c2=PAL.ivory}={}){
    const n=Math.max(2,Math.floor((z1-z0)/step))
    const dz=(z1-z0)/n
    for(let i=0;i<n;i++){
      const long=(i%2)===0
      const w=long?.44:.28
      this.stone(x+side*(w/2-.02),-.022,z0+(i+.5)*dz,w,.06,dz-.012,long?c1:c2)
    }
  }

  // Recessed French casement sash + glass backing.
  sash(x,z,w,h,panes=2,frame=PAL.ivory,depth=.215){
    this.box(x,depth+.055,z+h/2,w+.02,.024,h+.02,PAL.glass,'glass')
    for(let i=0;i<=panes;i++)
      this.box(x+w*(i/panes-.5),depth,z+h/2,.052,.09,h,frame)
    for(const t of [0,.34,.68,1])
      this.box(x,depth-.005,z+h*t,w+.045,.092,t===0||t===1?.058:.032,frame)
  }

  // Louvered wooden shutter pair folded open beside a window.
  shutters(x,z,w,h,{col=PAL.shutterGrey,slatCol,hingeCol=PAL.iron}={}){
    const sw=w*.48
    const sc=slatCol??col
    const slats=Math.max(8,Math.min(18,Math.round(h*9)))
    for(const s of [-1,1]){
      const sx=x+s*(w/2+sw/2+.05)
      this.box(sx,-.034,z+h/2,sw,.052,h,col)
      for(let i=0;i<slats;i++){
        const sz=z+.07+(h-.14)*(i/(slats-1))
        this.box(sx,-.062,sz,sw-.08,.028,.038,sc,'paint',{rotX:.28})
      }
      for(const t of [.16,.84])
        this.box(sx-s*sw*.12,-.072,z+h*t,sw*.72,.022,.030,hingeCol,'iron')
    }
  }

  // Wrought-iron Juliet balcony guard (garde-corps) across lower window.
  balcony(x,z,w,{h=.88,col=PAL.iron}={}){
    this.stone(x,-.08,z-.06,w+.28,.24,.11,PAL.limestone)
    const y=-.15
    this.box(x,y,z+h,w+.12,.032,.032,col,'iron')
    this.box(x,y,z+.06,w+.12,.028,.028,col,'iron')
    const n=Math.max(5,Math.round(w*7))
    for(let i=0;i<=n;i++){
      const bx=x-w/2+w*(i/n)
      this.box(bx,y,z+h/2,.018,.018,h,col,'iron')
    }
    for(const s of [-1,1]){
      this.box(x+s*(w/2+.04),y/2,z+h,.022,-y,.026,col,'iron')
      this.box(x+s*(w/2+.04),y/2,z+.06,.022,-y,.024,col,'iron')
    }
  }

  // Window flower box with zinc rim, foliage & red/coral geraniums.
  flowerBox(x,z,w=.84,{blossomA=0xa3303c,blossomB=0xdb5149}={}){
    this.box(x,-.135,z,w,.24,.17,0x615347,'matte')
    this.box(x,-.132,z+.065,w+.036,.27,.048,PAL.zinc,'iron')
    const n=Math.max(10,Math.round(w*18))
    for(let i=0;i<n;i++){
      const u=x-w*.44+(w*.88)*(i/(n-1))
      const v=-.19-.075*sin(i*8.15),h=z+.14+.095*sin(i*3.59)
      this.tube([[u,-.18,z+.05],[u,v,h+.11],[u+.04,v-.045,h+.055]],
        [.022,.075,.016],i%3?0x445431:0x70834a,'matte',5)
      if(i%3!==0)
        this.tube([[u,v-.02,h+.08],[u,v-.08,h+.13],[u,v-.11,h+.16]],
          [.032,.060,.026],i%2?blossomA:blossomB,'matte',5)
    }
  }

  // Complete declarative Touraine window (sash + sill + surround + optional pediment/shutters/balcony/flowers).
  window(x,z,w,h,{
    panes=2,frame=PAL.ivory,jambs=true,jambCol=PAL.ivory,
    pediment=false,lintel=true,shutters=false,shutterCol=PAL.shutterGrey,
    balcony=false,flowers=false
  }={}){
    this.sash(x,z,w,h,panes,frame)
    this.drip(x,0,z-.11,w+.22)
    if(jambs){
      for(const s of [-1,1])
        this.stone(x+s*(w+.14)/2,.01,z+h/2,.14,.16,h+.14,jambCol)
    }
    if(pediment){
      this.stone(x,-.028,z+h+.05,w+.30,.13,.13,jambCol)
      for(const s of [-1,1]){
        this.mesh(PAL.limestone,'mineral').addStrokeXZ(x+s*(w/2+.26),z+h+.11,x,z+h+.54,.065,-.17,.016)
        this.mesh(PAL.ash,'mineral').addStrokeXZ(x+s*(w/2+.25),z+h+.04,x,z+h+.47,.046,-.12,.022)
      }
    }else if(lintel){
      this.stone(x,-.018,z+h+.07,w+.28,.12,.14,jambCol)
    }
    if(shutters)this.shutters(x,z,w,h,{col:shutterCol})
    if(balcony)this.balcony(x,z,w)
    if(flowers)this.flowerBox(x,z+.09,Math.min(w-.10,.88))
  }

  // Authentic French panelled timber street door with stone threshold & brass handle.
  door(x,b,w,h,{col=PAL.oak,trimCol=PAL.wood,transom=true,handleSide=-1}={}){
    this.stone(x,-.01,b-.05,w+.10,.44,.11,PAL.ash)
    this.box(x,.155,b+h/2,w+.02,.09,h+.02,col)
    const dh=transom?h-.48:h
    for(const zf of [.26,.72]){
      this.box(x,.09,b+dh*zf,w-.22,.042,dh*.34,trimCol)
      this.box(x,.06,b+dh*zf,w-.32,.030,dh*.26,col)
    }
    if(transom){
      this.box(x,.10,b+dh+.03,w+.02,.09,.065,trimCol)
      this.box(x,.19,b+dh+.25,w-.12,.024,.36,PAL.glass,'glass')
      this.box(x,.12,b+dh+.25,.038,.055,.38,trimCol)
    }
    const hx=x+handleSide*(w*.34)
    this.tube([[hx,.11,b+1.06],[hx,-.01,b+1.06]],.026,PAL.brass,'iron',6)
  }

  // Projecting French shopfront case with stallrisers, mullions, fascia cornice, optional lighting & awning.
  shopfront(x,b,w,h,{
    bays=3,doorBay=1,col=PAL.shopSlate,trimCol=PAL.ivory,shadeCol=0x3a3e44,
    fasciaH=.56,fasciaLit=true,awningCol=null,awningDrop=.62,sconces=0
  }={}){
    const a=w/bays
    for(let i=0;i<=bays;i++){
      const u=x-w/2+i*a
      this.box(u,-.062,b+h/2,.125,.25,h,col)
      this.box(u,-.192,b+h/2,.088,.022,h-.06,trimCol)
      this.box(u,-.10,b+.09,.165,.25,.185,shadeCol)
    }
    for(let j=0;j<bays;j++){
      const u=x+a*(j-(bays-1)/2)
      const isDoor=(j===doorBay)
      if(!isDoor){
        this.box(u,-.066,b+.28,a-.10,.185,.56,col)
        this.box(u,-.162,b+.28,a-.22,.036,.38,shadeCol)
        this.box(u,-.185,b+.28,a-.28,.018,.34,col)
        this.drip(u,-.115,b+.52,a-.15,trimCol,'paint')
      }else{
        this.box(u,-.066,b+.18,a-.10,.16,.36,col)
        const px=u-a/2+.12
        this.tube([[px,-.11,b+.96],[px,-.23,b+.96],[px,-.23,b+1.36],[px,-.11,b+1.36]],.020,PAL.brass,'iron',6)
      }
      this.box(u,-.09,b+h*.58,.042,.08,h*.78,trimCol)
      this.box(u,-.092,b+h*.82,a-.10,.09,.046,trimCol)
    }
    const fz=b+h+fasciaH/2-.04
    this.box(x,-.09,fz,w+.24,.32,fasciaH,col)
    this.mould(x,-.24,fz+fasciaH/2-.03,w+.22,[[0,0],[.04,0],[.11,.08],[.13,.15],[-.01,.15]],trimCol,'paint')
    this.box(x,-.21,b+h-.04,w+.18,.11,.062,shadeCol)
    if(fasciaLit){
      this.box(x,-.255,fz+fasciaH/2-.01,w+.12,.030,.018,PAL.lampWarm,'lampes')
      for(let i=0;i<bays;i++)
        this.box(x+a*(i-(bays-1)/2),-.18,b+h-.08,.10,.085,.016,PAL.lampWarm,'lampes')
    }
    if(sconces>0){
      for(let i=0;i<sconces;i++){
        const sx=sconces===1?x:x-w*.38+(w*.76)*(i/(sconces-1))
        this.tube([[sx,-.22,fz+fasciaH/2+.16],[sx,-.46,fz+fasciaH/2+.22],[sx,-.46,fz+fasciaH/2+.12]],.016,PAL.iron,'iron',6)
        this.box(sx,-.46,fz+fasciaH/2+.08,.16,.14,.10,PAL.iron,'iron')
        this.box(sx,-.46,fz+fasciaH/2+.02,.12,.10,.02,PAL.lampWarm,'lampes')
      }
    }
    if(awningCol!=null){
      const az=b+h-.06, out=.92
      const rings=[
        [[x-w/2,-.18,az+.03],[x+w/2,-.18,az+.03],[x+w/2,-.18,az-.03],[x-w/2,-.18,az-.03]],
        [[x-w/2,-.18-out,az-awningDrop+.03],[x+w/2,-.18-out,az-awningDrop+.03],
         [x+w/2,-.18-out,az-awningDrop-.03],[x-w/2,-.18-out,az-awningDrop-.03]],
      ]
      this.mesh(awningCol,'matte').addLoft(rings,{capStart:true,capEnd:true})
      this.box(x,-.18-out,az-awningDrop-.11,w,.024,.18,awningCol,'matte')
    }
  }

  // Wrought-iron scroll bracket + projecting circular hanging shop sign.
  ironSign(x,z,{radius=.31,faceCol=PAL.shopNavy,rimCol=PAL.brass,bodyCol=PAL.oak}={}){
    this.box(x,-.014,z-.10,.09,.036,.36,PAL.iron,'iron')
    this.tube([[x,-.015,z],[x,-.92,z]],.018,PAL.iron,'iron',6)
    const scroll=Array.from({length:16},(_,j)=>{
      const t=j/15
      return [x,-.20+.18*cos(6.2*t)*(1-t),z+.18*sin(6.2*t)*(1-t)-.18*(1-t)]
    })
    this.tube(scroll,.016,PAL.iron,'iron',6)
    for(const y of [-.46,-.80])this.tube([[x,y,z],[x,y,z-.22]],.013,PAL.iron,'iron',6)
    const c=z-.48
    this.tube([[x-.032,-.63,c],[x+.032,-.63,c]],radius,bodyCol,'paint',24)
    for(const s of [-1,1]){
      const a=x+s*.031
      this.tube([[a,-.63,c],[a+s*.008,-.63,c]],radius*.89,rimCol,'paint',24)
      this.tube([[a+s*.007,-.63,c],[a+s*.014,-.63,c]],radius*.76,faceCol,'paint',24)
    }
  }

  // Touraine stone dormer (lucarne) sitting at eave line.
  dormer(x,z,w=1.08,h=1.45,{c=PAL.limestone,roofCol=PAL.slate}={}){
    this.stone(x,.35,z+h/2,w+.28,.75,h,c)
    this.sash(x,z+.12,w-.26,h-.32,2,PAL.ivory,.04)
    for(const s of [-1,1]){
      this.mesh(c,'mineral').addStrokeXZ(x+s*(w/2+.18),z+h+.02,x,z+h+.58,.075,-.06,.06)
    }
    this.box(x,.55,z+h+.26,w+.36,1.15,.09,roofCol,'paint')
  }

  // Zinc rainwater downpipe with cast-iron lower boot & mounting collars.
  pipe(x,h,bottom=-.08){
    this.tube([[x,-.068,bottom],[x,-.068,h-.44],[x,-.23,h-.20],[x,-.23,h]],.044,PAL.zinc,'iron',8)
    this.tube([[x,-.068,bottom],[x,-.068,.78],[x,-.068,.88]],[.068,.068,.054],PAL.iron,'iron',8)
    for(const z of [.77,1.65,3.55,Math.min(h-.8,5.8)])
      this.tube([[x,-.068,z],[x,-.068,z+.036]],.058,PAL.iron,'iron',8)
  }
}

// Shared Baku pack exporter: builds objects, recalculates outward normals,
// validates 0 degenerate / 0 non-manifold via ba.export.glb, saves .blend & .json.
export async function exportPack(bpy,ba,bulk,fs,models,{blendPath,jsonPath,offsets={}}){
  const C=bpy.context
  C.scene.unit_settings.system='METRIC'
  C.scene.display.shading.color_type='MATERIAL'
  C.scene.display.shading.show_cavity=true
  const assemblies={},metrics={},objects={}
  const rounded=x=>Math.round(x*100000)/100000
  for(const [id,front] of Object.entries(models)){
    const collection=bpy.data.collections.new(id)
    C.scene.collection.children.link(collection)
    const names=objects[id]=[],parts=assemblies[id]=[]
    for(const [key,{mat,col,b}] of front.parts){
      const material=makeMaterial(id+'_'+key,col,{roughness:mat==='glass'?.21:.73})
      const o=await b.buildObject(id+'_'+key,material,collection,bulk,{smooth:false})
      names.push(o.name)
      await ba.mesh.bmesh_ops({object:o.name,ops:[{op:'recalc_normals'}]})
      const mesh=await bulk.mesh_read({object:o.name,evaluated:false})
      const faces=[]
      let cursor=0
      for(const n of mesh.face_sizes){
        faces.push(Array.from(mesh.face_vertices.slice(cursor,cursor+n)))
        cursor+=n
      }
      parts.push({mat,col,verts:Array.from(mesh.positions,rounded),faces})
    }
    C.view_layer.update()
    const stats=await ba.export.glb({path:id+'.glb',objects:names})
    if(stats.degenerate_tris||stats.non_manifold_edges){
      throw Error(`Geometry defect in ${id}: ${JSON.stringify(stats)}`)
    }
    metrics[id]=stats
    const off=offsets[id]
    if(off)for(const name of names)bpy.data.objects.get(name).location=off
  }
  C.view_layer.update()
  if(blendPath)await ba.session.save({path:blendPath})
  if(jsonPath)fs.write(jsonPath,JSON.stringify(assemblies)+'\n')
  return {metrics,objects}
}
