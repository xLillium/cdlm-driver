import {archiveBytes} from './archive.js'

// Vite supplies the production digests. Source previews and rig tests load
// the original filenames directly.
const revisions=typeof __STREET_ASSETS__==='undefined'?{}:__STREET_ASSETS__
const base=import.meta.env?.BASE_URL??'./'
export const url=path=>base+path+(revisions[path]?'?v='+revisions[path]:'')

// Only production emits wire archives. Retain the original directory as
// the glTF resource base for shared maps, including subdirectory installs.
export async function loadGlb(loader,name){
  const file='assets/'+name+'.glb'
  if(!revisions[file])return loader.loadAsync(url(file))
  const response=await fetch(base+file+'.gz?v='+revisions[file],{cache:'force-cache'})
  if(!response.ok)throw Error(file+' returned '+response.status)
  return loader.parseAsync(await archiveBytes(response),base+'assets/')
}
