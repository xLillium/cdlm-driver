const root=JSON.parse(fs.read("a.json")).path.slice(0,-7).replaceAll("\\","/")
const checks=fs.read("shots.txt").trim().split(" ")
const draft=checks.includes("draft")
await ba.session.open({path:root+"studio.blend"})
function show(pose) {
    for(const obj of D.objects) {
        if(obj.type==="MESH" && obj.name.includes("_")) obj.hide_render=!obj.name.startsWith(pose+"_")
    }
    C.view_layer.update()
}
const options={preset:"scene",device:"GPU",samples:draft?5:16}
const x=i=>(i-2.5)*.636
function shot(i,dx,dy,z,turn,tilt,width) {
    const target=[x(i)+dx,dy,z], d=width*3.667
    return {location:[target[0]+Math.sin(turn)*d,target[1]-Math.cos(turn)*d,z+tilt*d],target,lens:132,clip_start:.018}
}
const report=[]
const prefix=draft?"draft-":""
if(checks.includes("front")||checks.includes("back")){
    show(draft?'bind':'idle')
    for(const side of ["front","back"]){
        if(!checks.includes(side)) continue
        const camera=side==="front"?"Front":"Back"
        const r=await ba.render.frame({...options,camera,width:draft?1536:3264,height:draft?768:1632,
                    attach:"none",path:root+prefix+"lineup_"+side+".png"})
        report.push([r.path,r.device,r.render_ms])
    }
}
if(checks.includes("motion")||checks.includes("street")){
    for(const pose of (checks.includes("motion")?["seated","stride","street"]:["street"])){
        show(pose)
        const r=await ba.render.frame({...options,samples:6,camera:"Front",width:1600,height:800,
            attach:"none",path:root+pose+".png"})
        report.push([r.path,r.device,r.render_ms])
    }
}
show("bind")
const portraits=[-.30,.41,-.37,.17,-.55,.29].map((turn,i)=>shot(i,0,-.013,1.586,turn,.031,.386))
const details=[
    shot(0,0,-.084,1.267,-.32,.132,.52), shot(1,.005,-.107,1.346,.32,.101,.371),
    shot(3,-.137,.128,1.014,-2.68,.22,.322),shot(0,0,.17,1.239,2.82,.095,.493),
    shot(2,.213,-.008,.771,1.151,.214,.241),shot(4,-.199,-.007,.785,-1.23,.096,.264),
    shot(0,.044,-.035,.126,.811,.27,.48),shot(4,.054,-.034,.126,.71,.351,.48),
    shot(5,0,-.069,1.163,-.29,.19,.436)]
for(const [name,views] of [["portraits",portraits],["details",details]]){
    if(!checks.includes(name))continue
    const r=await ba.render.contact_sheet({...options,views,cols:3,gutter:draft?3:6,label_position:"none",
        tile_width:draft?438:800,tile_height:draft?438:800,path:root+prefix+name+"_sheet.png"})
    report.push([r.path,r.width,r.height])
}
return report
