"""Decode the entire picture. Measure luma, motion and correspondence to the edit."""
import json,sys,subprocess
from fractions import Fraction
from pathlib import Path
import numpy as np
import os
root=Path('artifacts/tmp/odyssey' if os.getenv('CUT')=='odyssey' else 'artifacts/tmp/rive-film')
cuts=json.loads((root/'cuts.json').read_text())
movie=Path(sys.argv[1]) if len(sys.argv)>1 else None
fps=30 if movie and '1080p30' in movie.name else 60
def check_meta():
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-of','json','-show_streams',str(movie)]))['streams']
    v,a=streams
    print({k:v.get(k) for k in ('codec_name','profile','width','height','pix_fmt','color_space','color_primaries','color_transfer','avg_frame_rate','duration','nb_frames','bit_rate')})
    print({k:a.get(k) for k in ('codec_name','sample_rate','channels','duration','bit_rate')})
    assert v['codec_name']==('hevc' if 'HEVC' in movie.name else 'h264') and a['codec_name']=='aac' and a['channels']==2 and a['sample_rate']=='48000'
    if 'under100MB' in movie.name:assert movie.stat().st_size<100000000
    assert v['pix_fmt']=='yuv420p' and v['color_space']==v['color_primaries']==v['color_transfer']=='bt709'
    assert v['avg_frame_rate']==v['r_frame_rate']==str(fps)+'/1' and int(v['nb_frames'])==fps*60
    assert float(v['duration'])==60 and abs(float(a['duration'])-60)<.001
    assert float(v['start_time'])==float(a['start_time'])==0
    assert v['width'] in (1920,2560) and v['height']*16==v['width']*9
    packets=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v','-of','json',
        '-show_entries','packet=pts,duration,size',str(movie)]))['packets']
    ordered=sorted(packets,key=lambda p:p['pts'])
    tick=Fraction(1,fps)/Fraction(v['time_base'])
    assert len(ordered)==fps*60
    assert all(p['pts']==i*tick and p['duration']==tick for i,p in enumerate(ordered))
    sizes=np.array([int(p['size']) for p in ordered],dtype=np.int64)
    peak=int(np.convolve(sizes,np.ones(fps,dtype=np.int64),'valid').max()*8)
    print('Maximum one-second picture rate',round(peak/1e6,2),'Mbps')
    if fps==30:assert peak+int(a['bit_rate'])<25_000_000
    with movie.open('rb') as f:
        header=f.read(2000000)
        assert b'moov' in header and header.index(b'moov')<header.index(b'mdat')
if movie:check_meta()
cmd=['ffmpeg','-v','error','-xerror','-threads','8']
cmd+=['-i',str(movie)] if movie else ['-lowres','2','-framerate','60','-i',str(root/'sequence/%04d.jpg')]
cmd+=['-an','-vf','scale=256:144:flags=area,format=gray','-fps_mode','passthrough','-pix_fmt','gray','-f','rawvideo','-']
p=subprocess.Popen(cmd,stdout=subprocess.PIPE)
count=0;last=None;rep=[];cuts_found=[];source=0
def fmt(y):return '/'.join('%.2f'%v for v in y)
for cut in cuts:
    source+=cut['n'];n=(source*fps+59)//60-count;name=cut['id']
    frames=np.frombuffer(p.stdout.read(n*256*144),np.uint8).reshape(n,-1).astype(np.int16)
    bright=np.mean(frames,axis=1)
    move=np.mean(abs(np.diff(frames,axis=0)),axis=1)
    if last is not None:cuts_found.append(np.mean(abs(frames[0]-last)))
    last=frames[-1]
    rep.extend((name,int(i+1),count+int(i+1)) for i in np.where(move==0)[0])
    print('%4d %-12s'%(count,name), 'range',fmt([min(bright),max(bright)]),'motion',fmt([min(move),np.median(move),max(move)]),'extremes',np.argmin(move)+1,np.argmax(move)+1,flush=True)
    count+=n
assert not p.stdout.read(1) and p.wait()==0 and count==fps*60
print('Frames',count,'cuts',len(cuts_found),'minimum cut',min(cuts_found),'repeats',len(rep),rep[:20])
assert not rep
