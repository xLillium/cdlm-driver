// H.264 playback + web editions use an actual two-pass analysis of the entire
// minute. Keep the 48 kHz AAC track and colour tags of the finished negative.
import {spawnSync} from 'node:child_process'
import {statSync,copyFileSync} from 'node:fs'
const root='artifacts/tmp/odyssey'
const base=(process.env.TRAILER_OUT||'artifacts/trailer-odyssey')+'/Langeais-Detour'
const source=base+'-1440p60.mp4'
const limit=100000000
const modes=process.argv.slice(2)
const ff=(args,suffix)=>{
  const command=['-hide_banner','-y','-loglevel','error','-nostats','-stats_period','2',
    '-progress',root+'/'+suffix+'.progress',...args]
  const child=spawnSync('ffmpeg',command,{stdio:'inherit'})
  if(child.status!==0)throw child.error||Error('FFmpeg returned '+child.status)
}
const tags=['-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
    '-movflags','+faststart+write_colr','-video_track_timescale','60000','-map','0:a:0','-c:a','copy']
for(const mode of modes.length?modes:['hd','social','hevc']){
  if(!['hd','social','hevc'].includes(mode))throw Error('Use hd, social or hevc')
  const social=mode==='social',hevc=mode==='hevc'
  const output=base+(hevc?'-1440p60-HEVC-under100MB.mp4':social?'-X-1080p30-under100MB.mp4':'-1080p60-under100MB.mp4')
  const work=root+'/'+mode+'.mp4'
  const preset=process.env.TRAILER_PRESET||'slow'
  let target=hevc?12850:12660
  for(let n=0;n<3;n++){
    console.log(new Date().toISOString(),mode,'target',target,'kbps')
    if(hevc){
      ff(['-hwaccel','cuda','-hwaccel_output_format','cuda','-i',source,'-map','0:v:0',
         '-c:v','hevc_nvenc','-tag:v','hvc1','-preset','p7','-tune','hq','-rc','vbr',
         '-b:v',target+'k','-maxrate','22000k','-bufsize','20500k','-multipass','fullres',
         '-spatial-aq','1','-temporal-aq','1','-aq-strength','7','-rc-lookahead','32',
         '-g','180','-bf','3','-b_ref_mode','middle','-fps_mode','passthrough',...tags,work],mode)
    }else{
      const motion=social?"select='not(mod(n,2))',setpts=N/(30*TB),fps=30,":''
      const scale='scale=1920:1080:in_color_matrix=bt709:out_color_matrix=bt709:flags=lanczos+accurate_rnd+full_chroma_int,setsar=1,'
                +'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709'
      const setup=['-threads','6','-i',source,'-map','0:v:0','-vf',motion+scale,
          '-c:v','libx264','-preset',preset,'-profile:v','high','-level:v',social?'4.1':'4.2',
          '-pix_fmt','yuv420p','-b:v',target+'k','-maxrate',social?'19M':'22M','-bufsize',social?'4900k':'24M',
          '-g',social?'60':'120','-bf','3','-refs','4','-x264-params','aq-mode=3:aq-strength=0.85:deblock=-1,-1',
          '-fps_mode','passthrough','-passlogfile',root+'/'+mode+'-pass']
      if(!n)ff([...setup,'-pass','1','-an','-f','null','-'],mode+'1')
      ff([...setup,'-pass','2',...tags,work],mode+'2')
    }
    const size=statSync(work).size
    if(size<limit){
      copyFileSync(work,output)
      console.log(new Date().toISOString(),output,size,'bytes')
      break
    }
    if(n===2)throw Error('File exceeds the upload budget')
    target=Math.floor(target*(97500000/size))
  }
}
