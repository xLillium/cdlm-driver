// Grade in full-range RGB. Composite type in display space, then downsample
// chroma once with a 709 matrix. All sync points use integer frame indices.
import {mkdirSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const odyssey=process.env.CUT==='odyssey'
const {timeline}=await import(odyssey?'./odyssey/timeline.mjs':'./timeline.mjs')
const tmp=odyssey?'artifacts/tmp/odyssey':'artifacts/tmp/rive-film', dest=odyssey?(process.env.TRAILER_OUT||'artifacts/trailer-odyssey'):'artifacts/trailer'
mkdirSync(dest,{recursive:true})
const name=dest+(odyssey?'/Langeais-Detour':'/Langeais')
const clamp=x=>Math.max(0,Math.min(1,x))
const lut=(file,f)=>{
  const size=33,rows=['LUT_3D_SIZE '+size]
  for(let b=0;b<size;b++)for(let g=0;g<size;g++)for(let r=0;r<size;r++){
    const rgb=f(r/32,g/32,b/32)
    rows.push(rgb.map(x=>clamp(x).toFixed(7)).join(' '))
  }
  writeFileSync(tmp+'/'+file+'.cube',rows.join('\n')+'\n')
}
function grade(night=false,fog=0){
  return (r,g,b)=>{
    const l=.2126*r+.7152*g+.0722*b
    const a=4*l*(1-l)
    const sat=1+(.106+.089*fog)*(1-(Math.max(r,g,b)-Math.min(r,g,b))*.93)
    const bright=night?.051:.015
    const y=l+a*(bright+(.098+fog*.33)*(l-.41))-.018*fog*(1-l)
    const sh=(1-l)**3,hi=l**3
    return [r,g,b].map((c,k)=>y+(c-l)*sat+sh*[.003,.014,.019][k]+hi*[.002,-.004,-.016][k]+[.002,.001,-.002][k]*a)
  }
}
lut('print',grade())
lut('nocturne',grade(true))
lut('mist',grade(false,1.04))
lut('pools',grade(false,.59))
const ranges={print:[],nocturne:[],mist:[],pools:[],iron:[],show:[],silver:[]},starts={}
if(odyssey){
  // Open the stained timber under the kiosque and maintain colour in its iron ribs.
  const night=grade(true),day=grade()
  lut('iron',(r,g,b)=>day(r,g,b).map(c=>c+.097*(1-Math.exp(-14*Math.max(0,c)))*Math.exp(-5.2*c)))
  lut('show',(r,g,b)=>night(r,g,b).map(c=>c+.055*(1-Math.exp(-7*Math.max(0,c)))*(1-c)**2))
  lut('silver',(r,g,b)=>night(r,g,b).map(c=>c+.032*(1-Math.exp(-10*Math.max(0,c)))*(1-c)**2))
}
let frame=0
for(const {id,n} of timeline){
  starts[id]=frame
  let key=id==='fromrain'?'mist':id==='streetlamp'?'pools':frame>=1920&&frame<3120?'nocturne':'print'
  if(odyssey){
    if(id==='beam')key='pools'
    if(id==='vortex')key='iron'
    if(['cityhall','run','speed','slingshot','applause','hour','premiere'].includes(id))key='show'
    if(['leather','wheel','runoff','crown','diner'].includes(id))key='silver'
    if(['reignite','pilot','ascend','cinemascope'].includes(id))key='silver'
    if(id==='halls')key='show'
  }
  const a=ranges[key]
  if(a.length&&a.at(-1)[1]===frame-1)a.at(-1)[1]+=n
  else a.push([frame,frame+n-1])
  frame+=n
}
const look=Object.entries(ranges).filter(([,list])=>list.length).map(([file,list])=>
  "lut3d=file="+tmp+"/"+file+".cube:interp=tetrahedral:enable='"+list.map(([a,b])=>'between(n,'+a+','+b+')').join('+')+"'").join(',')
const chain=['[0:v]scale=in_range=full:in_color_matrix=bt601:out_range=full:flags=bicubic+accurate_rnd,format=gbrp,'+look+
  (odyssey?'[graded]':',format=rgb24[v0]')]
if(odyssey){
  chain.push('[4:v]scale=2560:1440:flags=bicubic:in_range=pc:out_range=pc,format=gbrp[light]')
  chain.push('[graded][light]blend=all_mode=screen:shortest=1,format=rgb24[v0]')
}
const inputs=['-threads','8','-framerate','60','-i',tmp+'/sequence/%04d.jpg']
for(const [k,id]of ['ink','topcard','home'].entries()){
  const pin=k+1
  inputs.push('-threads','2','-framerate','60','-i',tmp+'/titling/'+id+'/%04d.png')
  chain.push('['+pin+':v]format=rgba,settb=1/60,setpts=PTS-STARTPTS+'+starts[id]+'[t'+k+']')
  chain.push('[v'+k+'][t'+k+']overlay=0:0:format=rgb:eof_action=pass:repeatlast=0:alpha=straight[v'+pin+']')
}
if(odyssey)inputs.push('-threads','4','-framerate','60','-i',tmp+'/optics/%04d.png')
const colour='setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709'
chain.push('[v3]scale=iw:ih:in_range=pc:out_range=tv:out_color_matrix=bt709:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p,setsar=1,'+colour+'[fin]')
const meta=['-pix_fmt','yuv420p','-profile:v','high','-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
  '-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0',
  '-c:a','aac','-b:a','320k','-ar','48000','-ac','2','-movflags','+faststart+write_colr','-video_track_timescale','60000',
  '-metadata',odyssey?'title=Langeais | Detour':'title=Langeais | Take the long way home','-metadata','comment=https://cdlm-driver.vercel.app/']
const ff=(args,suffix)=>{
  const command=['-hide_banner','-y','-loglevel','error','-nostats','-stats_period','3','-progress',tmp+'/'+suffix+'.progress',...args]
  const result=spawnSync('ffmpeg',command,{stdio:'inherit'})
  if(result.status!==0)throw result.error||Error('FFmpeg returned '+result.status)
}
const m=name+'-1440p60.mp4'
const mode=process.argv[2]||'master'
if(mode==='master'||mode==='test'){
  const test=mode==='test'
  const graph=chain.join(';')
  writeFileSync(tmp+'/grade.txt',graph)
  const codec=process.env.SOFTWARE?['libx264','-preset','fast','-crf','13']:['h264_nvenc','-preset','p7','-tune','hq','-rc','vbr','-cq','13','-b:v','0','-spatial-aq','1','-temporal-aq','1','-aq-strength','7','-rc-lookahead','30','-multipass','fullres']
  ff(['-filter_complex_threads','10',...inputs,'-i',tmp+'/mix.wav','-filter_complex',graph,
    '-map','[fin]','-map',odyssey?'5:a':'4:a','-c:v',...codec,'-level:v','5.1','-bf','3','-g','120','-fps_mode','passthrough',
    ...meta,'-t',test?'8':'60',test?tmp+'/test.mp4':m],mode)
}else if(mode==='hd'||mode==='social'){
  const x=mode==='social',fps=x?30:60
  const f=(x?"select='not(mod(n,2))',setpts=N/(30*TB),fps=30,":'')+
     'scale=1920:1080:in_color_matrix=bt709:out_color_matrix=bt709:flags=lanczos+accurate_rnd+full_chroma_int,setsar=1,'+colour
  ff(['-threads','5','-i',m,'-i',tmp+'/mix.wav','-map','0:v','-map','1:a','-vf',f,'-c:v','libx264',
     '-preset',x?'slow':'medium','-level:v',x?'4.1':'4.2','-crf',x?'15':'16','-maxrate',x?'19M':'24M','-bufsize',x?'5M':'32M',
     '-g',String(fps*2),'-bf','3','-refs','4','-x264-params','aq-mode=3:aq-strength=0.85:deblock=-1,-1',
     ...meta,'-t','60',x?name+'-X-1080p30.mp4':name+'-1080p60.mp4'],mode)
}else throw Error('Use master, hd or social')
