// The cloth patterns and rigs are authored in the existing Blender workshop.
// Apply all ordered brush recipes directly to the live Baku meshes.
const report = {}
for (const letter of fs.read("selection.txt").trim()) {
    const {path, brushes} = JSON.parse(fs.read(letter + ".json"))
    await ba.session.open({path})
    await ba.snapshot.save({name:"residents_" + letter})
    const parts = []
    let count=0
    const changes=[]
    for (const [object, strokes] of Object.entries(brushes)) {
        const result = await ba.mesh.sculpt_strokes({object, strokes, space:"world"})
        const coordinates = new Float32Array(D.objects.get(object).data.vertices.length * 3)
        D.objects.get(object).data.vertices.foreach_get("co", coordinates)
        parts.push(coordinates)
        count+=coordinates.length
        changes.push([object,result.vertices_affected,result.strokes_applied,result.max_displacement_mm])
    }
    const sculpt = new Float32Array(count)
    let offset=0
    for(const part of parts){sculpt.set(part,offset); offset+=part.length}
    fs.write_bytes(letter + ".bin",sculpt)
    fs.write(letter+"-sculpt.json",JSON.stringify(changes))
    report[letter] = [changes.length, changes.reduce((n,r)=>n+r[1],0),changes.reduce((n,r)=>n+r[2],0)]
}
return report
