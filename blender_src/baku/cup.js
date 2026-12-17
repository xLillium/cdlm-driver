// French bistro espresso demitasse (porcelain, deep cobalt & gold bands, crema).
// Pure Part module (no session side effects). Blender metres, Z up, handle on +X.
import {Part,rgb,tone,tau} from './forms.js'
const {cos,sin,hypot}=Math

export function cup(){
  const p=new Part('Expresso')

  // Opaque vertex-colour palette: Limoges warm white, French bistro navy,
  // gilded gold fillet, unglazed bisque foot, and dark roast / hazelnut crema.
  const white=rgb(0xf6f2e8)
  const bisque=rgb(0xd8cfc0)
  const navy=rgb(0x1b3358)
  const gold=rgb(0xd3a448)
  const roast=rgb(0x4b2611)
  const crema=rgb(0x9b622c)
  const foam=rgb(0xbc8442)

  // Continuous closed manifold profile: foot underside -> turned foot ring ->
  // curved bistro belly with navy & gold bands -> rolled rim -> inner wall ->
  // concave espresso meniscus & golden crema center. Zero overlapping shells.
  const n=20
  const profile=[
    // [radius, z, baseColor, shadeK]
    [.0030, -.0368, bisque, .74], // Recessed glazed underside center
    [.0162, -.0368, bisque, .78], // Inner edge of turned foot ring
    [.0182, -.0390, bisque, .84], // Foot ring contact inner lip (exact z = -0.039)
    [.0216, -.0390, white,  .88], // Foot ring contact outer lip
    [.0232, -.0360, white,  .93], // Foot chamfer rise
    [.0228, -.0322, white,  .89], // Subtle turned foot cove
    [.0262, -.0240, white,  .96], // Lower tulip curve
    [.0296, -.0148, navy,   .96], // Lower French bistro navy band bottom
    [.0314, -.0092, navy,  1.00], // Lower navy band top
    [.0320, -.0074, gold,  1.02], // Lower gilded gold fillet
    [.0336,  .0030, white, 1.00], // Main warm ivory porcelain belly
    [.0352,  .0185, white, 1.00], // Upper shoulder below rim band
    [.0358,  .0235, navy,   .98], // Upper French bistro navy rim band bottom
    [.0363,  .0298, navy,  1.00], // Upper navy band top
    [.0365,  .0324, gold,  1.03], // Gilded outer drinking rim (exact r = 0.0365)
    [.0354,  .0340, gold,  1.05], // Drinking rim crest (exact z = +0.034)
    [.0332,  .0334, white,  .98], // Inner lip roll
    [.0316,  .0260, white,  .91], // Inner porcelain wall above coffee
    [.0308,  .0246, roast,  .92], // Espresso meniscus meeting porcelain wall
    [.0245,  .0238, crema,  .98], // Outer hazelnut crema ring
    [.0140,  .0242, foam,  1.02], // Lighter golden crema swirl
    [.0035,  .0244, crema, 1.00], // Crema center cap
  ]

  const cupLoops=profile.map(([r,z,col,k])=>
    p.ring(n,a=>{
      // Subtle organic crema mottling on inner coffee surface only
      const m=z>.0235&&z<.025&&r<.026?(1+.06*sin(3*a+r*140)+.04*cos(5*a)):1
      return [r*cos(a),r*sin(a),z,tone(col,k*m)]
    })
  )
  p.loft(cupLoops,true,false)

  // Sculpted French bistro C-ear handle on +X (reaches x = +0.064, centered z = +0.002).
  // Both ends embed cleanly inside the solid porcelain wall (between r_in and r_out).
  // Spine points: [x, z, rx (in-plane half-thickness), ry (width half-thickness), shade]
  const spine=[
    [.0320,  .0225, .0038, .0058, .92], // Upper anchor inside porcelain wall
    [.0415,  .0248, .0042, .0062, 1.02], // Slight raised Parisian thumb crest
    [.0525,  .0230, .0041, .0058, 1.04],
    [.0600,  .0145, .0040, .0054, 1.02],
    [.0600,  .0020, .0040, .0052, 1.00], // Outer grip apex (x + rx = 0.0640!)
    [.0565, -.0095, .0038, .0050, .96],
    [.0475, -.0175, .0037, .0050, .92],
    [.0365, -.0205, .0037, .0052, .88],
    [.0262, -.0200, .0036, .0054, .84], // Lower anchor inside porcelain wall
  ]

  const hSeg=8
  const hLoops=[]
  for(let i=0;i<spine.length;i++){
    const [x,z,rx,ry,sh]=spine[i]
    const prev=spine[Math.max(0,i-1)]
    const next=spine[Math.min(spine.length-1,i+1)]
    const tx=next[0]-prev[0],tz=next[1]-prev[1]
    const len=hypot(tx,tz)||1
    // In-plane outward normal perpendicular to handle tangent in XZ
    const nx=-tz/len,nz=tx/len
    // Ring orientation chosen so join(prev, next) normals face outward from handle tube
    hLoops.push(p.ring(hSeg,a=>{
      const c=cos(a),s=sin(a)
      // Subtle gilded spine highlight along outer back edge of handle (c > 0.7)
      const isSpine=i>=1&&i<=spine.length-2&&c>.82
      const base=isSpine?gold:white
      const shade=sh*(.86+.14*c)
      return [x+nx*rx*c,ry*s,z+nz*rx*c,tone(base,shade)]
    }))
  }
  p.loft(hLoops,true,false)

  return p
}
