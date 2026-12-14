import {readFileSync,mkdirSync,copyFileSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

// Both editions share a video clock and a frame even while seeking.
// The player exposes only one half of each stacked frame at a time.
const [before,after]=process.argv.slice(2)
const out=process.env.QA_OUT||'public/releases/v0.6.2'
mkdirSync(out,{recursive:true})
const reports=[before,after].map(path=>JSON.parse(readFileSync(join(path,'report.json'))))
for(const r of reports){
  assert.deepEqual(r.errors,[])
  assert.deepEqual(r.warnings,[])
  assert.equal(r.backend,'WebGPU')
}
assert.deepEqual(reports[0].moves,reports[1].moves)
const encode=args=>{
  const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{windowsHide:true,stdio:'inherit'})
  assert.equal(r.status,0)
}
for(const [id,rows] of Object.entries(reports[0].moves)){
  assert.equal(rows.length,97)
  const clip=join(out,id+'.mp4')
  const sources=[before,after].flatMap(dir=>['-framerate','24','-i',join(dir,id+'-%03d.jpg')])
  const filter=i=>'['+i+':v]scale=1280:720:out_color_matrix=bt709:out_range=tv:flags=lanczos,format=yuv420p[v'+i+']'
  encode([...sources,'-frames:v','97','-filter_complex',[filter(0),filter(1),'[v0][v1]vstack=inputs=2'].join(';'),
    '-color_trc','bt709','-color_primaries','bt709','-colorspace','bt709',
    '-c:v','libx264','-preset','medium','-crf','19','-g','12','-threads','6','-an','-movflags','+faststart',clip])
  for(const [suffix,dir] of [['old',before],['new',after]]){
    encode(['-i',join(dir,id+'-048.jpg'),'-frames:v','1','-vf','scale=1440:810:flags=lanczos',
      '-c:v','libwebp','-quality','89',join(out,id+'-'+suffix+'.webp')])
  }
  console.log(id,statSync(clip).size,'bytes')
}
copyFileSync('qa/volets.html',join(out,'rooms.html'))
