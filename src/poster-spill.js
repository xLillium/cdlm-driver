import {wgslFn} from 'three/tsl'

// Only the freestanding cases have shrubs at their feet. The same
// clustered area list and blocker sectors bound the diffuse return
// from the illuminated plinth, including just behind the case.
export const posterFooting=visible=>wgslFn(`
fn posterReturn(head:u32,areas:u32,P:vec3f,N:vec3f)->vec3f{
  var light=vec3f(0);
  for(var i=0u;i<areas;i++){
    let entry=practicals.value[head+1u+i];
    let delta=entry.xyz-P;
    let d2=dot(delta,delta);
    if(delta.y<=.26||d2>=6.25){continue;}
    let id=u32(floor(entry.w/64.))*4u;
    let info=practicals.value[id+3u];
    if(info.w> -1.||!practicalVisible(info.x,-delta,d2)){continue;}
    let fall=(1.-smoothstep(.71,info.w*info.w,d2))*(.32+.68*saturate(N.y));
    // Let the printed dye, including the amber case, colour the footing.
    // Keep the receiver cone, occlusion and surveyed reach unchanged.
    light+=practicals.value[id+2u].rgb*(.181*fall);
  }
  return light;
}`,[visible])
