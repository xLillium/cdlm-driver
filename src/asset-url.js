// Vite supplies the production digests. Source previews and rig tests load
// the original filenames directly.
const revisions=typeof __STREET_ASSETS__==='undefined'?{}:__STREET_ASSETS__
const base=import.meta.env?.BASE_URL??'./'
export const url=path=>base+path+(revisions[path]?'?v='+revisions[path]:'')
