// Export the unaltered cover frame, a timed contact sheet and a music-only print.
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const odyssey=process.env.CUT==='odyssey'
const root=resolve(odyssey?'artifacts/tmp/odyssey':'artifacts/tmp/rive-film')
const dest=resolve(odyssey?(process.env.TRAILER_OUT||'artifacts/trailer-odyssey'):'artifacts/trailer')
const prefix=odyssey?'Langeais-Detour':'Langeais'
mkdirSync(dest,{recursive:true})
const {createCanvas,loadImage}=createRequire(resolve('artifacts/tmp/rive-film/package.json'))('@napi-rs/canvas')
const ff=(args)=>execFileSync('ffmpeg',['-hide_banner','-y','-loglevel','error',...args],{stdio:'inherit'})
const master=join(dest,prefix+'-1440p60.mp4')
ff(['-i',join(root,'score.wav'),'-af','volume=0.76,alimiter=limit=0.823:level=false:latency=true:attack=6:release=100,afade=in:st=0:d=0.004,afade=out:st=59.6:d=0.398',
  '-c:a','flac','-sample_fmt','s32','-bits_per_raw_sample','24','-metadata',odyssey?'title=Detour':'title=The Long Way Home','-metadata','album=Langeais | RIVE 37 GT',
  join(dest,odyssey?'Detour.flac':'The-Long-Way-Home.flac')])
if(process.argv.includes('--music'))process.exit(0)
if(!existsSync(master))throw Error('Master required')
function frame(n,file,width){
  const filter=width?['-vf','scale='+width+':-2:in_color_matrix=bt709:flags=lanczos+accurate_rnd,format=rgb24']:['-vf','scale=in_color_matrix=bt709,format=rgb24']
  ff(['-threads','4','-ss',String(n/60),'-i',master,'-frames:v','1',...filter,'-update','1',file])
}
frame(3474,join(dest,prefix+'-Cover.png'))
const picks=odyssey?[
 [17,'Ignition'],[163,'Route de Lignières'],[403,'The Loire'],[553,'Pont suspendu'],
 [621,'The shortcut'],[768,'RIVE 37 GT'],[895,'Under the railway'],[1064,'The platform'],
 [1100,'Gare de Langeais'],[1245,'The station clock'],[1370,'Collège Marie-Amélie Le Fur'],[1445,'Avenue des Mistrais'],
 [1482,'Le kiosque'],[1584,'Place du 14 Juillet'],[1624,'The bandstand roof'],[1691,'La Fringale'],
 [1772,'Église Saint-Jean-Baptiste'],[1855,'Château de Langeais'],[1954,'First drops'],[2092,'The café'],
 [2170,'The mairie'],[2347,'Rue Gambetta'],[2424,'In the cockpit'],[2557,'Night run'],
 [2605,'The castle gate'],[2696,'Rue Thiers'],[2838,'Place Léon Boyer'],[2933,'Espace Jean-Hugues Anglade'],
 [3048,'En Aval'],[3131,'The sun'],[3315,'The crossing'],[3474,'Home']
]:[
 [23,'Ignition'],[104,'Route de Lignières'],[153,'South bank'],[396,'The Loire'],
 [505,'Behind the wheel'],[621,'The shortcut'],[762,'Pont suspendu'],[884,'Car 37'],
 [1148,'The river road'],[1258,'The railway'],[1491,'The turn'],[1816,'Château de Langeais'],
 [1974,'First drops'],[2107,'The square'],[2208,'The mairie'],[2444,'Rue Gambetta'],
 [2673,'The climb'],[2942,'The crossing'],[3329,'The sky clears'],[3474,'Home']
]
const sx=40,sy=136,w=512,h=288,gap=12,below=54,cols=4
const cw=sx*2+cols*w+(cols-1)*gap,ch=sy+Math.ceil(picks.length/cols)*(h+below)+16
const sheet=createCanvas(cw,ch),c=sheet.getContext('2d')
c.fillStyle='#061314';c.fillRect(0,0,cw,ch)
const mark=await loadImage(Buffer.from(readFileSync('public/mark.svg','utf8').replace('<svg ','<svg width="200" height="200" ')))
c.drawImage(mark,sx,34,72,72)
c.fillStyle='#fff8e9';c.font='64px Georgia';c.letterSpacing='-2.6px';c.fillText('Langeais',sx+96,91)
c.font='italic 35px Georgia';c.letterSpacing='-0.8px';c.fillText('Take the long way home.',sx+379,91)
c.font='26px Bahnschrift';c.letterSpacing='5px';c.textAlign='right';c.fillText('RIVE 37 GT',cw-sx,84)
for(const [i,[n,label]] of picks.entries()){
  const file=join(root,'still-'+n+'.png')
  frame(n,file,w)
  const im=await loadImage(file)
  const x=sx+(i%cols)*(w+gap),y=sy+Math.floor(i/cols)*(h+below)
  c.drawImage(im,x,y,w,h)
  c.textAlign='left';c.letterSpacing='.2px';c.font='21px Bahnschrift';c.fillStyle='#f6efe3'
  c.fillText(label,x+2,y+h+30)
  c.textAlign='right';c.fillStyle='#a1bcb9';c.font='19px Bahnschrift';c.letterSpacing='1px'
  c.fillText('00:'+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'),x+w-1,y+h+30)
}
writeFileSync(join(dest,prefix+'-Contact.png'),sheet.toBuffer('image/png'))
