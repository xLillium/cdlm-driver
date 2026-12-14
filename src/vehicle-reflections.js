// Stage-local so paired captures and photo mode see the same material graph.
// WebGL2 keeps the 0.8 reflection path even when a test URL is shared.
export function reflectionOptions(backend,query=globalThis.location?.search){
  const flags=new Set(backend==='WebGPU'?(new URLSearchParams(query).get('reflect')??'').split(','):[])
  return {static:flags.has('static'),bare:flags.has('bare'),detail:flags.has('detail'),
    glass:flags.has('glass'),shade:flags.has('shade'),
    dash:flags.has('dash'),cache:flags.has('cache'),flux:flags.has('flux'),rear:flags.has('rear'),wide:flags.has('wide')}
}
