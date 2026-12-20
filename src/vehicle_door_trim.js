import { BufferGeometry, Color, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  Mesh, MeshStandardMaterial, Shape, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { fwidth, positionGeometry, reference, smoothstep, uint, vec2, vec4, vertexIndex } from 'three/tsl'

// The Clio's cards, painted doors and thresholds are part of the GLB.
// Undo the live hinge rotation only on the two contiguous door islands
// in each chassis draw. The rest coordinates travel as one varying.
const doorsByFinish = { Paint:[2786,3844], Liner:[208,1179], Trim:[2161,6397] }
export function clioDoorFrame(name,doors) {
  const [first,last] = doorsByFinish[name]
  const moving = vertexIndex.greaterThanEqual(uint(first)).and(vertexIndex.lessThanEqual(uint(last)))
  const p = positionGeometry, left = p.z.greaterThan(0)
  const angle = left.select(reference('rotation.y','float',doors.driver.pivot),
    reference('rotation.y','float',doors.passenger.pivot))
  const pivot = doors.driver.pivot.position
  const hinge = vec2(pivot.z,left.select(-pivot.x,pivot.x))
  const delta = p.xz.sub(hinge)
  const rest = delta.mul(angle.cos()).add(vec2(delta.y.negate(),delta.x).mul(angle.sin())).add(hinge)
  const xz = moving.select(rest,p.xz)
  return vec4(xz.x,p.y,xz.y,moving.select(1,0)).toVarying()
}

export function clioDoorWear(frame) {
  const {x,y,w:door} = frame, side = frame.z.abs()
  const driver = frame.z.greaterThan(0).select(1,.49)
  const inside = door.mul(smoothstep(.689,.715,side).oneMinus())
  // Two short, oblique sole wipes across the pocket, with a broader
  // contact patch on the raised sill. Filter the thin edges at distance.
  const stroke = (u,v,length,width) => {
    const px = fwidth(v).max(.0001)
    return smoothstep(length*.38,length,u.abs()).oneMinus()
      .mul(smoothstep(width*.32,width,v.abs()).oneMinus()).mul(smoothstep(width,width*3,px).oneMinus())
  }
  const toe = x.add(.331)
  const mark = y.sub(.344).add(toe.mul(.23))
  const kick = stroke(toe,mark,.125,.009).add(stroke(toe.add(.027),mark.sub(.014),.073,.004).mul(.69))
  const edge = side.sub(.677).add(x.add(.18).mul(.046))
  const sill = smoothstep(.004,.025,y.sub(.237).abs()).oneMinus().mul(door.oneMinus())
  const step = stroke(x.add(.18),edge,.32,.046).mul(.62)
    .add(stroke(x.add(.23),edge.sub(.014),.137,.005).mul(.57))
  const scuff = kick.mul(inside).add(step.mul(sill)).mul(driver)
  const patch = (u,v,a,b) => smoothstep(.23,1,frame.xy.sub(vec2(u,v)).div(vec2(a,b)).length()).oneMinus()
  const pull = patch(.105,.554,.207,.055).max(patch(-.039,.673,.076,.038))
  // The actual manual winder turns through four revolutions. Its grip
  // stays on this radius even as the arm moves away from its parked pose.
  const spindle = frame.xy.sub(vec2(-.295,.511)).length()
  const crank = smoothstep(.008,.028,spindle.sub(.094).abs()).oneMinus().mul(smoothstep(.621,.66,side).oneMinus())
  const touch = pull.max(crank).mul(inside).mul(driver)
    .max(patch(.299,.823,.084,.026).mul(door).mul(smoothstep(.735,.76,side)))
  return {scuff,touch}
}

// Build the stamped returns and seals exposed by the opening. Dimensions are
// in the sprung frame with a positive outward distance on either side. Each
// rigid assembly is a single draw and both cars retain their painted skins.
function fittings(parent, side, material, resources) {
  const positions = [], normals = [], colors = [], point = new Vector3(), tint = new Color()
  function add(shape, color) {
    const {position, normal} = shape.attributes
    tint.setHex(color)
    for (let i=0; i<position.count; i++) {
      point.fromBufferAttribute(position,i)
      positions.push(point.x * side,point.y,point.z)
      point.fromBufferAttribute(normal,i)
      normals.push(point.x * side,point.y,point.z)
      colors.push(tint.r,tint.g,tint.b)
    }
    shape.dispose()
  }
  function box(color, x,y,z, width,height,length, radius=.002) {
    const shape = new RoundedBoxGeometry(width,height,length,1,radius)
    add(shape.translate(x,y,z),color)
  }
  function stamp(color, x, depth, outline, bevel) {
    const profile = new Shape()
    profile.moveTo(-outline[0][0],outline[0][1])
    for (let i=1;i<outline.length;i++) profile.lineTo(-outline[i][0],outline[i][1])
    profile.closePath()
    const shape = new ExtrudeGeometry(profile, {
      depth, bevelEnabled:true, bevelThickness:bevel, bevelSize:bevel, bevelSegments:2,
    })
    add(shape.rotateY(Math.PI*.5).translate(x,0,0),color)
  }
  function flange(skin,color,shift) {
    const p = skin.attributes.position
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3()
    const normal = new Vector3(), into = new Vector3(-1,0,0)
    tint.setHex(color)
    for (const [i,j] of skin.userData.rim) {
      if (p.getZ(i)*side >= 0) continue
      a.set(Math.abs(p.getZ(i)),p.getY(i),p.getX(i)+shift)
      b.set(Math.abs(p.getZ(j)),p.getY(j),p.getX(j)+shift)
      // Return the cut edge behind the pressed card, including the flare
      // into the rear brake ducts. Keep the top rail clear of the glass.
      if (Math.max(a.x,b.x)<.651) continue
      c.copy(a).x = d.copy(b).x = .664
      normal.subVectors(b,a).cross(into).normalize()
      for (const v of [a,b,c,c,b,d]) {
        positions.push(v.x*side,v.y,v.z)
        normals.push(normal.x*side,normal.y,normal.z)
        colors.push(tint.r,tint.g,tint.b)
      }
    }
  }
  function finish(name) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
    geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
    const mesh = new Mesh(geometry,material)
    mesh.name = name
    mesh.receiveShadow = true
    parent.add(mesh)
    resources.push(geometry)
    return mesh
  }
  return {box,stamp,flange,finish}
}

export function dressDoor(body,leaf,model,side,resources,skin) {
  const clio = model.id === 'clio'
  const material = new MeshStandardMaterial({ vertexColors:true, roughness:.54,
    metalness:.16, side:DoubleSide })
  resources.push(material)
  const moving = fittings(leaf,side,material,resources)
  const fixed = fittings(body,side,material,resources)
  const seal=0x171c20, plate=0x8e9390, steel=0x52575b, chrome=0xcbd1ce
  const paint=clio?0x861c20:0x155666
  if (!clio) {
    moving.flange(skin,paint,model.shift)
    // The GT has frameless glazing. The original upper bolster and cognac
    // armrest sit on a pressed leather card with a recessed lower pocket.
    const outer=[[-.686,.325],[-.655,.284],[-.565,.25],[-.34,.235],[.346,.235],
      [.477,.25],[.513,.287],[.592,.518],[.64,.745],[.344,.742],[-.53,.735],[-.59,.712]]
    moving.stamp(paint,.673,.137,outer,.008)
    moving.stamp(seal,.646,.039,outer,.006)
    moving.stamp(0x282328,.618,.035,[[-.56,.36],[-.534,.313],[-.39,.293],[.404,.294],
      [.456,.332],[.534,.553],[.532,.662],[-.494,.662]],.012)
    moving.box(0x251d1c,.594,.441,.08,.048,.095,.664,.016)
    moving.box(0x9d5033,.586,.483,.08,.036,.012,.644,.005)
    moving.box(seal,.609,.733,-.033,.048,.045,.153,.006)
    moving.box(chrome,.584,.737,-.033,.016,.018,.112,.005)
    moving.box(0x94432b,.59,.604,.087,.033,.036,.201,.012)
    moving.box(0xb78a47,.585,.585,.087,.014,.006,.178)
    fixed.stamp(seal,.594,.218,[[-.767,.234],[-.708,.201],[.60,.202],[.635,.245],
      [.535,.261],[.432,.247],[-.534,.247],[-.633,.269]],.006)
    fixed.stamp(seal,.577,.251,[[.523,.251],[.584,.245],[.752,.245],
      [.752,.759],[.655,.762],[.595,.486]],.006)
    fixed.stamp(seal,.597,.222,[[-.79,.248],[-.693,.272],[-.59,.715],[-.77,.73]],.006)
    fixed.box(plate,.724,.261,-.063,.118,.008,.773)
    for (const x of [.682,.763]) fixed.box(steel,x,.266,-.063,.005,.003,.715)
    fixed.box(0x413936,.687,.318,.03,.021,.141,1.12)
  }
  // Simple, legible hardware for the two actual door stations.
  const x=clio?.733:.759, y=clio?.707:.533, z=clio?.459:.604
  const hinge=clio?-.783:-.652
  for (const h of clio?[.352,.73]:[.344,.596]) {
    fixed.box(steel,x,h,hinge-.025,.056,.073,.042,.005)
    fixed.box(plate,x,h,hinge,.021,.078,.021,.008)
    moving.box(steel,x,h,hinge+.024,.035,.057,.044,.005)
  }
  moving.box(steel,x,y,z,.055,.095,.009)
  moving.box(seal,x,y,z+.004,.038,.025,.02)
  for (const h of [-.033,.033]) moving.box(chrome,x,y+h,z+.005,.008,.008,.004)
  moving.box(0xbf281d,x,.36,clio?.434:.555,.041,.067,.012,.004)
  const striker=clio?.48:.625
  fixed.box(steel,x,y,striker,.059,.069,.009)
  fixed.box(plate,x,y,striker-.012,.028,.012,.026)
  const jamb=fixed.finish('Threshold and hinge pins')
  const card=moving.finish('Door returns and latch')
  jamb.visible=false
  card.visible=!clio
  return {set visible(value){card.visible=value||!clio;jamb.visible=value}}
}
