// A collapsible aluminium camping set. The canvas sags between the
// side tubes. Small enamel place settings give the tabletop its scale.
import {Part,rgb,tone} from './forms.js'
import {tube,lathe,place,hoop,iron,dark,cream} from './atelier.js'
const alu=rgb(0xb9c6c4),leather=rgb(0x875334),blue=rgb(0x20616b)
const clay=rgb(0xac4830),navy=rgb(0x223952)
function chair(p,dye){
  for(const s of [-1,1]){
    const x=s*.252
    tube(p,[[x,.236,.014],[x,-.179,.408],[x,-.308,.889],[x,-.31,.915],[s*.21,-.31,.947]],.016,alu)
    tube(p,[[s*.224,-.22,.013],[s*.224,.183,.404],[s*.224,.194,.446],[s*.224,.161,.465],
      [s*.224,-.182,.465]],.016,alu)
    tube(p,[[s*.201,-.03,.256],[s*.275,-.03,.256]],.03,iron)
    for(const k of [-1,1])p.box(s*(k>0?.252:.224),k>0?.236:-.22,.013,.043,.045,.04,dark)
  }
  tube(p,[[-.215,-.31,.947],[.215,-.31,.947]],.016,alu)
  for(const y of [-.205,.211])tube(p,[[-.237,y,.045],[.237,y,.045]],.011,alu)
  for(let i=0;i<9;i++){
    const x=(i-4)*.058,c=i%2?dye:cream
    for(const back of [false,true]){
      const rings=[x-.029,x+.0288].map(u=>{
        const sag=.041*(1-(u/.261)**2)
        const profile=back?[[.216,.561],[.202,.561],[.298,.944],[.314,.944]]:
          [[-.203,.406],[.211,.419],[.211,.437],[-.203,.424]]
        return profile.map(([v,h])=>p.point(u,back?-v-sag:v,back?h:h-sag,tone(c,h>.41?1:.76)))
      })
      p.loft(rings,false)
    }
  }
}

export function camping(){
  const p=new Part('Bivouac')
  place(p,-.911,.05,0,-1.47,()=>chair(p,blue))
  place(p,.904,-.016,0,1.767,()=>chair(p,clay))
  for(const s of [-1,1]){
    for(const d of [-1,1]){
      const u=s*(d<0?.294:.273)
      tube(p,[[u,d*.37,.01],[u,-d*.301,.668]],.015,alu)
      p.box(u,d*.37,.015,.051,.056,.053,dark)
    }
    tube(p,[[s*.262,0,.368],[s*.328,0,.368]],.027,iron)
  }
  p.box(0,0,.677,.732,.985,.055,alu)
  for(const y of [-.242,.242])p.box(0,y,.708,.708,.478,.019,cream)
  for(const s of [-1,1]){
    const x=s*.191
    lathe(p,x,.021,.72,[[0,.087],[.013,.115],[.022,.134],[.027,.129],[.016,.107],[.008,.082]],cream,15)
    hoop(p,x,.021,.746,.132,.005,blue,false,15)
    lathe(p,x,-.236,.717,[[0,.042],[.083,.046],[.088,.041]],s>0?clay:blue)
    lathe(p,x,-.236,.797,[[0,.039],[.009,.041]],leather)
    tube(p,[[x+s*.04,-.236,.785],[x+s*.066,-.236,.779],[x+s*.071,-.236,.752],[x+s*.037,-.236,.735]],.007,alu,5)
  }
  lathe(p,-.078,.318,.717,[[0,.061,.7],[.237,.062],[.25,.04],[.272,.039]],blue)
  lathe(p,-.078,.318,.978,[[0,.052],[.066,.051],[.074,.039]],alu)
  // Two hinged latches, insulated lid and a folding plastic handle.
  const teal=rgb(0x297589)
  p.box(-1.047,.639,.153,.456,.307,.307,teal)
  p.box(-1.047,.639,.329,.475,.318,.061,cream)
  for(const s of [-1,1]){
    p.box(-1.047+s*.156,.473,.299,.045,.022,.061,iron)
    tube(p,[[-1.047+s*.234,.639,.242],[-1.047+s*.234,.639,.459],
      [-1.047+s*.198,.639,.502],[-1.047+s*.047,.639,.502]],.014,cream)
  }
  tube(p,[[-1.135,.639,.502],[-.96,.639,.502]],.019,leather)
  return p
}
