import {AttachedBindMode,DetachedBindMode,Object3D,REVISION,SkinnedMesh} from 'three'

// The frame's matrix walk reaches some 1,500 nodes besides the residents, by
// recursion through many node classes. Visit them in the same order from a
// flat list, with each one's parts to hand. Every matrix is still computed:
// proving one unchanged means comparing its ten inputs and both matrices,
// which costs more than computing them.
const compose=Object3D.prototype.updateMatrix
const descend=Object3D.prototype.updateMatrixWorld
const skinned=SkinnedMesh.prototype.updateMatrixWorld

// Only an edit to a node whose children are in a list can change that list.
// Props changing hands inside a resident's rig are the rig's own business.
const holder=new WeakMap()
for(const key of ['add','remove','attach']){
  const change=Object3D.prototype[key]
  Object3D.prototype[key]=function(...args){
    const state=holder.get(this)
    if(state!==undefined){state.dirty=true;state.calm=0}
    return change.apply(this,args)
  }
}

// Parents first. Anything with its own update rules keeps them: it is listed,
// but left to walk its own subtree.
function flatten(root,state){
  const list=[]
  const add=(node,up)=>{
    const skin=node.updateMatrixWorld===skinned
    const own=node.updateMatrix!==compose||!skin&&node.updateMatrixWorld!==descend
    const entry={node,up,parent:up===null?root:up.node,own,skin,moved:false,
      position:node.position,quaternion:node.quaternion,scale:node.scale}
    list.push(entry)
    if(own)return
    holder.set(node,state)
    for(const child of node.children)add(child,entry)
  }
  for(const child of root.children)add(child,null)
  return list
}

function walk(list,force){
  for(let i=0,n=list.length;i<n;i++){
    const entry=list[i],{node,up}=entry
    let moved=up===null?force:up.moved
    if(entry.own){node.updateMatrixWorld(moved);continue}
    if(node.matrixAutoUpdate){
      if(node.pivot===null)node.matrix.compose(entry.position,entry.quaternion,entry.scale)
      else node.updateMatrix()
      moved=true
    }else if(node.matrixWorldNeedsUpdate)moved=true
    if(moved){
      if(node.matrixWorldAutoUpdate===true)node.matrixWorld.multiplyMatrices(entry.parent.matrixWorld,node.matrix)
      node.matrixWorldNeedsUpdate=false
    }
    entry.moved=moved
    // As SkinnedMesh does after its own matrices.
    if(entry.skin){
      if(node.bindMode===AttachedBindMode)node.bindMatrixInverse.copy(node.matrixWorld).invert()
      else if(node.bindMode===DetachedBindMode)node.bindMatrixInverse.copy(node.bindMatrix).invert()
    }
  }
}

// Actors join and leave the street while it streams in. Let Three walk the
// graph until its shape has settled for a few calls, then list it again.
const settle=6
export function matrixRoster(stage){
  const {scene}=stage
  if(REVISION!=='187')return null
  const three=scene.updateMatrixWorld
  const state={enabled:true,list:null,dirty:true,calm:0}
  holder.set(scene,state)
  scene.updateMatrixWorld=function(force){
    if(this!==scene||!state.enabled)return three.call(this,force)
    if(state.dirty){
      if(++state.calm<=settle)return three.call(this,force)
      if(state.list!==null)for(const {node} of state.list)holder.delete(node)
      state.list=flatten(scene,state)
      state.dirty=false
    }
    if(this.matrixAutoUpdate)this.updateMatrix()
    if(this.matrixWorldNeedsUpdate||force){
      if(this.matrixWorldAutoUpdate===true){
        if(this.parent===null)this.matrixWorld.copy(this.matrix)
        else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)
      }
      this.matrixWorldNeedsUpdate=false
      force=true
    }
    walk(state.list,!!force)
  }
  return state
}
