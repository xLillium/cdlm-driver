// Worker script requests can sit behind the whole town's texture queue,
// even when the worker is created before the first image request. Bundle
// these three small entry points into the initial JS in production. Vite
// uses regular module workers in development. Node survey tools have no
// browser worker, and keep the same local computation fallback.
const workers=import.meta.env?import.meta.glob([
  './survey-worker.js','./contact-worker.js','./raster-worker.js'
],{query:'?worker&inline',import:'default',eager:true}):{}

export function launchWorker(name){
  const Factory=workers['./'+name+'.js']
  return new Factory({name})
}
