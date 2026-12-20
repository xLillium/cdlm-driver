import {angle,bearing,clamp,dist} from './math.js'
import {laneOffset} from './network.js'
import {doorways} from './doorways.js'

// Each bookmark refers to a real OSM way and a point along that way in metres.
// Moving between bookmarks never unlocks or hides roads.
const PLACES=[
 ['chateau','Château de Langeais',89117684,27,-1],
 ['motte','Allée du Champ de la Motte',109834634,92,1],
 ['college','Collège Marie-Amélie Le Fur',403144751,233,-1],
 ['cosec','COSEC du Champ de la Motte',109834635,287,-1],
 ['mistrais','Avenue des Mistrais',75914261,207,-1],
 ['gambetta','Rue Gambetta',109508029,36,1],
 ['anne','Rue Anne de Bretagne',171599802,94,1],
 ['eglise','Place Saint-Jean',1173984517,5,1],
 ['gare','Gare de Langeais',171603657,62,1],
 ['falloux','Rue Falloux',1151011752,3.8,1],
 ['bridge','Pont suspendu',23453430,260,-1],
 ['south','Route de Lignières',171234697,160,1],
 ['tours','Rue de Tours',39195804,71,-1],
 ['lake','Allée du Lac',222773727,69,1],
 ['hills','Rue de Saint-Laurent',170084113,39,-1],
 ['river','La Roumer',345784973,45,1],
 ['rabelais','Rue Rabelais',89117667,292,1],
 ['chemin','Chemin de la Motte',109834633,31,1],
 ['loire','Route de Nantes',170450261,11,1],
 ['cinema','Cinéma Jean-Hugues Anglade',1074562934,29,1],
 ['mairie','Mairie de Langeais',109508028,108,-1],
 ['pellet','École Henry Pellet',109508028,67,-1],
 ['kiosque','Kiosque à musique',109508028,31,-1],
 ['bus','Arrêt de bus du Kiosque',171603657,12,-1],
 ['tourisme','Office de Tourisme',39195768,108,-1],
 ['thiers','Rue Thiers',39195768,51,1],
 ['halles','Les Halles',39195363,53,1],
 ['marche','Marché du dimanche',39195363,53,1],
 ['bibliotheque','Bibliothèque municipale',1545226953,4,1],
 ['piscine','Piscine municipale',222773727,57.6,-1],
 ['preau','Préau du lac',222773702,5,-1],
 ['tennis','Tennis du lac',499850488,20,-1],
 ['camping','Camping municipal',222773752,313,-1],
 ['carrefour','Carrefour Market',493706697,43,1],
 ['station','Station-service Carrefour',493706695,54,1],
 ['brico','Mr.Bricolage',493706700,31,1],
 ['galerie','Galerie de la Fourchine',493706693,39,1],
 ['pointp','Point.P Matériaux',493706701,9,1],
 ['guinguette','Guinguette Langeais-Loire',345780728,33,1],
 ['cale','Cale du port de Langeais',22745032,168.3,1],
 ['renaissance','Maison Renaissance · 1 rue Anne de Bretagne',39195357,8.5,1],
 ['hermine','Crêperie La Blanche Hermine',39195357,3.8,1],
 ['marguerite','Marguerite · 6 rue Anne de Bretagne',39195357,17.62,1],
 // Stop short enough for the RIVE's longer door to clear the shopfront.
 ['boulangerie_eglise',"Boulangerie de l'Église · Rue Charles VIII",338055455,28.5,1],
 ['ami_james',"L'ami James · 11 rue Charles VIII",338055455,54.1,1],
 ['cafe_eglise',"Café Restaurant de l'Église · Place Saint-Jean",1173984516,7,-1],
 ['atelier',"L'Atelier Gourmand · Place Léon Boyer",184441416,33.3,1],
 ['bar_marche','Bar du Marché · Place Léon Boyer',1474693713,26.8,1],
 ['agapes','Les Agapes · 3 bis place Pierre de Brosse',542274871,15.5,1],
 ['axa','AXA · 20 rue Anne de Bretagne',39195357,65.37,1],
 ['eve_conduite','Eve conduite · 11 bis rue Charles VIII',338055455,59.7,1],
 ['salon_gwen','Le Salon by Gwen · 31 rue Anne de Bretagne',39195357,122.29,1],
 ['precept','Le Precept · Rue Jeanne d’Arc',1151011753,22.47,-1],
 ['foulques_nerra','Rue Foulques Nerra',348403001,46.6,1],
 ['optician','Langeais Optique',89117684,13,1]
]
// Existing bookmarks keep their public road and URL. Share the actual
// standing point with the entrance interaction, including its floor height.
const entrances=new Map(doorways.map(d=>[d.id==='bakery'?'boulangerie_eglise':d.id,d]))
const visits={
  chateau:['Guardroom','salle des gardes castle guardroom'],
  gare:['Waiting room','salle d attente train station waiting room'],
  boulangerie_eglise:['Bakery','bakery bread'],
  optician:['Optician','optician opticien lunettes']
}
// Keep driving on the public network. The last few metres continue on
// foot, through the open arch, across the entrance steps or under cover.
const APPROACHES={
  // Pass the stone bollards to the south, turn back up both stair flights,
  // cross the drawbridge and turn towards the turret inside the courtyard.
  chateau:[[41.95,-30.45],[38.064,-29.947],[38.021,-36.269],[37.131,-38.325],
    [31.637,-36.035],[31.102,-35.383],[18.484,-31.496],[11.07,-25.061]],
  // Round the rear of the car before climbing the central station steps.
  gare:[[347.05,46.6],[348.11,49.57],[350.69,53.66],[351.77,56.12]],
  optician:[],
  renaissance:[[30.54,31.23]],
  // Cross behind the car on the one-way approach from the château.
  hermine:[[32.97,24.79],[30.54,23.08],[28.68,24.57],[26.31,26.65]],
  marguerite:[[23.56,35.21],[21.48,33.92],[20.08,36.4]],
  boulangerie_eglise:[[-.6,-112.2]],
  ami_james:[[-10.79,-133.01]],
  cafe_eglise:[[-.255,-138.188]],
  // Climb the north steps before turning along the terrace.
  atelier:[[171.36,-276.98],[169.96,-276.78],[167.46,-276.48],[166.87,-276.18],[166.91,-275.54],[167.11,-273.76]],
  bar_marche:[[211.55,-255.08],[214.34,-254.76]],
  agapes:[[49.17,-15.55],[52.14,-15.95]],
  axa:[[-2.34,75.31],[-5.41,73.13],[-8.40,74.81]],
  eve_conduite:[[-12.97,-138.13]],
  salon_gwen:[[-43.34,118.95]],
  precept:[[-34.68,-152.17]],
  foulques_nerra:[[-6.73,-33.16],[-5.00,-36.52]],
  halles:[[156.84,53.15],[149.55,44.43],[148.7,39.4],[143.9,32.9],[132.8,25.1]],
  bibliotheque:[[206.77,-.49],[177.52,24.66]],
  // These two entrances sit across the parked car from the driver's side.
  pointp:[[1375,-836.11],[1372.05,-834.43],[1364.51,-820.19]],
  piscine:[[886.15,-553.23],[888.4,-550.68],[891.85,-550.82],[895.36,-544.94]],
  preau:[[972.6,-526],[976.08,-525.8],[982.96,-522.18],[992.95,-514]],
  tennis:[[989.57,-560.47],[992.13,-555.40],[996.46,-555.66],[998.85,-556.99]],
  camping:[[1004,-550.69],[1008.35,-551.18]],
  // Walk around the parked car, down the bank and along the service aisle
  // beside the vacant chair at the second table, café local (-2.092, -1.2).
  guinguette:[[-2.895,310.229],[.267,316.08],[-3.455,321.743],[2.726,334.305],
    [-4.453,337.836],[-5.303,335.089],[-6.963,335.906],[-7.347,335.159],[-8.007,335.35]],
  // Follow the surveyed riverside paths 270645491 and 302446814 down
  // the levée. Stop on the dry part of the launch, above the waterline.
  cale:[[-270.296,400.527],[-267.864,405.18],[-267.486,413.781],[-263.004,418.819],[-256.933,425.643],[-251.416,430.47],
    [-243.435,434.378],[-246.88,440.522],[-253.032,448.811],[-269.716,462.255],[-279,467.5]]
}
export function metres(d){
  return d>=1000?(d/1000).toFixed(2)+' km':Math.max(0,Math.round(d))+' m'
}
export function normalize(s){
  return s.toLowerCase().replaceAll('œ','oe').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
}

function turns(path){
  const result=[]
  for(let s=5;s<path.length-4;s+=2){
    const l=path.at(s-6),p=path.at(s),r=path.at(s+6)
    const change=angle(bearing(r.x-p.x,r.z-p.z)-bearing(p.x-l.x,p.z-l.z))
    if(Math.abs(change)<.38)continue
    let row=result[result.length-1]
    if(row&&s-row.s<20){
      if(Math.abs(change)>Math.abs(row.change)){row.change=change;row.s=s;row.to=path.at(s+11).way}
    }else result.push({s,change,to:path.at(s+11).way})
  }
  return result
}
export class Exploration {
  position={}
  nextTurn={}
  constructor(map,car,notify=()=>{}){
    this.net=map;this.car=car;this.notify=notify
    this.totalTime=0;this.nextRoute=0
    this.places=PLACES.map(([id,name,key,s,direction])=>this.place(id,name,map.byId.get(key),s,direction))
    const byName=new Map()
    for(const w of map.map.ways){
      if(!w.route||!w.name||w.private||w.local&&!w.langeais)continue
      if(byName.has(w.name)&&byName.get(w.name).route.length>w.route.length)continue
      byName.set(w.name,w)
    }
    this.streets=[...byName.values()].sort((a,b)=>a.name.localeCompare(b.name,'fr')).map(w=>this.place('w'+w.id,w.name,w,w.route.length*.5))
    this.addresses=(map.map.addresses??[]).map(([x,z,n,street,key,s],i)=>{
      const way=map.byId.get(key)
      if(!way?.route)return null
      const access=this.place('gate'+i,way.name||street,way,s)
      const name=n+' '+street
      // The physical address and the public drop-off point need not coincide.
      // Route the car to the street, keep the map marker at the real entrance.
      const point={...access,x,z,id:'a'+i,name,n,street,access,search:normalize(name)}
      point.onFoot=[access,point]
      return point
    }).filter(Boolean)
    this.clear()
  }
  search(query){
    let q=normalize(query)
    if(!q||['37130','langeais','langeais 37130','37130 langeais'].includes(q))return this.places
    // Allow a house number at either end. Protect dates and route references
    // such as "14 Juillet", "11 Novembre", "D 952" from the number parser.
    q=q.replace(/\b(?:37130|france)\b/g,' ').trim().replace(/ +/g,' ')
    if(!q.endsWith('de langeais'))q=q.replace(/^langeais | langeais$/g,'')
    const replace={r:'rue',rte:'route',av:'avenue',ave:'avenue',pl:'place',che:'chemin',ch:'chemin',
      all:'allee',imp:'impasse',st:'saint',ste:'sainte',bd:'boulevard'}
    q=q.replace(/\b([dcr])(\d{1,4}[a-z]?)\b/g,'$1 $2').replace(/\b([a-z]+)\b/g,(a,at,s)=>{
      if(a==='r'&&/^ \d/.test(s.slice(at+1)))return a
      return Object.hasOwn(replace,a)?replace[a]:a
    })
    q=q.replace(/(\d+) *(bis|ter|quater)\b/g,'$1 $2')
    const regular=[...this.places,...this.streets].filter(a=>a.search.includes(q))
    if(!q)return this.places
    const parts=q.split(' ')
    const numIndex=parts.findIndex((t,i)=>{
      if(!/^\d+[a-z]?$/.test(t)||/^[dcr]$/.test(parts[i-1]))return false
      return !/^(?:14 jui\w*|11 nov\w*|3 roi\w*|4 ven\w*)$/.test(t+' '+parts[i+1])
    })
    const suffix=numIndex!==-1&&/^(?:bis|ter|quater|[a-z])$/.test(parts[numIndex+1])
    const number=numIndex===-1?'':parts[numIndex]+(suffix?parts[numIndex+1]:'')
    const words=parts.filter((t,i)=>i!==numIndex&&!(suffix&&i===numIndex+1))
    const matches=this.addresses.filter(a=>{
      const n=a.n.replaceAll(' ','')
      if(number&&n!==number&&a.n.split(' ')[0]!==number)return false
      return words.every(t=>a.search.includes(t))
    })
    if(number){
      matches.sort((a,b)=>Number(b.n.replaceAll(' ','')===number)-Number(a.n.replaceAll(' ','')===number))
      if(words.length&&matches.length)return [...matches,...regular].slice(0,100)
    }else if(!regular.length){
      for(const row of [...this.places,...this.streets])if(words.every(t=>row.search.includes(t)))regular.push(row)
    }
    if(q==='marche'){
      const i=regular.findIndex(p=>p.id==='marche')
      if(i>0)regular.unshift(regular.splice(i,1)[0])
    }
    return [...regular,...matches].slice(0,100)
  }
  place(id,name,way,s,dir=1){
    const p=way.route.at(clamp(s,0,way.route.length))
    const edge=way.route.edges[p.i]
    const point={...p,id,name,dir:way.one?1:dir,search:normalize(name+' '+way.name),k:edge.k}
    if(id==='college')point.search+=' college champ de la motte college le champ de la motte cdlm'
    if(id==='cosec')point.search+=' gymnase sport stade piste'
    if(id==='mairie')point.search+=' hotel de ville place du 14 juillet accueil'
    if(id==='pellet')point.search+=' ecole elementaire henri pellet clos de la fourche'
    if(id==='kiosque')point.search+=' kiosque manege carousel carrousel poste la fringale'
    if(id==='bus')point.search+=' remi bus gare arret kiosque'
    if(id==='tourisme')point.search+=' office tourisme hotel errard'
    if(id==='thiers')point.search+=' pharmacie reinitas bijouterie'
    if(id==='cinema')point.search+=' espace jean hugues anglade place leon boyer parking cinema'
    if(id==='halles')point.search+=' halles de langeais marche couvert place de l europe'
    if(id==='bibliotheque')point.search+=' bibliotheque de langeais mediatheque place de l europe'
    if(id==='pointp')point.search+=' pointp point p materiaux de construction rue carnot'
    if(id==='piscine')point.search+=' piscine municipale de langeais piscine du lac bassins natation'
    if(id==='preau')point.search+=' grand preau en bois abri en bois base de loisirs'
    if(id==='tennis')point.search+=' courts de tennis allee du lac'
    if(id==='camping')point.search+=' camping du lac reception accueil camping municipal de langeais'
    if(id==='carrefour')point.search+=' carrefour market langeais supermarche rue carnot zone industrielle la fourchine'
    if(id==='station')point.search+=' station essence station service carburant pompe carrefour rue carnot'
    if(id==='brico')point.search+=' mrbricolage monsieur bricolage rue carnot la fourchine'
    if(id==='galerie')point.search+=' galerie marchande centre commercial rue carnot le garden krys amplifon'
    if(id==='marche')point.search+=' sunday morning market place de l europe'
    if(id==='guinguette')point.search+=' terrasse bords de loire'
    if(id==='cale')point.search+=' bateaux de loire toue cabanee futreau batellerie'
    const approach=APPROACHES[id==='marche'?'halles':id]
    if(approach){
      const drop=way.name||(id==='pointp'?'Rue Carnot':id==='bibliotheque'?'Mairie':id==='halles'||id==='marche'?'Place de l’Europe':'Allée du Lac')
      point.access={...point,name:drop}
      point.onFoot=[point.access,...approach.map(([x,z])=>({x,z}))]
      const door=entrances.get(id)
      if(door){
        const {x,y,z}=door
        point.onFoot.push({x,y,z})
        point.visit=visits[id][0]
        point.search+=' visit inside interieur '+visits[id][1]
      }
      Object.assign(point,point.onFoot.at(-1))
    }
    // OSM maps the only drive in via Place Archambault Boisaubert as
    // motor_vehicle=private. Keep the actual street pinned beyond the entrance.
    if(way.id===1074562940){
      const street=this.net.byId.get(164840808),gate=street.ns.indexOf(1033793116)
      const plaza=this.net.byId.get(314445002)
      point.access=this.place('racan-entrance',street.name,street,street.route.pts[street.idx[gate]].s,-1)
      point.onFoot=plaza.route.pts.slice(0,plaza.idx[2]+1).concat(p)
    }
    return point
  }
  pin(x,z){
    let best=Infinity,at
    for(const w of this.net.map.ways){
      if(!w.route||w.private)continue
      const p=w.route.nearest(x,z)
      if(p.dist<best){best=p.dist;at=this.place('pin',w.name||w.ref||'Langeais',w,p.s)}
    }
    return best<140?at:null
  }
  clear(){
    this.route=null;this.goal=null;this.footGoal=null;this.progress=0;this.remaining=0
    this.turns=[];this.guidance=null;this.off=0
  }
  arrive(target){
    this.clear()
    // Keep authored paths after the driving leg ends. An address-to-road
    // line can cross private property, so it remains an atlas reference only.
    if(APPROACHES[target.id]||target.id==='marche')this.footGoal=target
    this.notify(target.access?target.name+' · Continue on foot':target.name)
  }
  go(target){
    if(!target)return false
    const path=this.net.routeTo(this.car,target)
    if(!path||path.length<9){
      this.notify(dist(target.access??target,this.car)<15?'Already here':'No connected public road')
      return false
    }
    this.clear();this.goal=target;this.setRoute(path);return true
  }
  setRoute(path){
    this.route=path;this.progress=0;this.remaining=path.length
    this.turns=turns(path);this.guidance=null;this.off=0
  }
  travel(target){
    if(!target)return false
    const {way,dir,s}=target.access??target
    const p=way.route.at(s,dir*laneOffset(way))
    if(dir<0)p.yaw=angle(p.yaw+Math.PI)
    this.car.place(p)
    this.arrive(target)
    return true
  }
  step(dt){
    this.totalTime+=dt
    if(this.footGoal&&dist(this.car,this.footGoal.access)>45)this.footGoal=null
    if(!this.route)return
    let n=this.route.nearest(this.car.x,this.car.z,Math.max(0,this.progress-70),this.progress+110,this.position)
    if(n.dist>14)n=this.route.nearest(this.car.x,this.car.z,0,this.route.length,this.position)
    this.progress=n.s;this.remaining=this.route.length-n.s+n.dist;this.off=n.dist
    let i=0
    while(i<this.turns.length&&this.turns[i].s<=n.s-3)i++
    const t=this.turns[i]
    if(t&&t.s-n.s<200){
      const g=this.guidance=this.nextTurn
      g.distance=Math.max(0,t.s-n.s);g.left=t.change>0
      g.name=t.to.name;g.angle=t.change
    }else this.guidance=null
    // At a doorway keep guiding the car to the actual drop-off. A 15 m
    // early arrival on the narrow one-way streets can miss the whole shop.
    const arrival=this.goal.visit||this.goal.id==='guinguette'?4:15
    if(this.remaining<arrival){this.arrive(this.goal);return}
    if(n.dist>13&&this.totalTime>this.nextRoute&&this.car.road?.edge<1){
      this.nextRoute=this.totalTime+2.6
      const reroute=this.net.routeTo(this.car,this.goal)
      if(reroute)this.setRoute(reroute)
    }
  }
}
