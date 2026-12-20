import {defineConfig} from 'vite'
import {landmarkDelivery} from './pipeline/landmarks.mjs'
import {REVISION} from 'three'

// r187's compileAsync waits for a new frame after just 8 ms of work.
// The game compiles under an opaque loading screen, where a 24 Hz progress
// update is sufficient. Keep Three's work queue, driver backpressure,
// hidden-tab timeout and renderer state restoration intact.
function rendererBuild(){
  return {
    name:'langeais-renderer-build',
    apply:'build',
    transform(code,id){
      if(REVISION!=='187')return
      if(id.endsWith('/three/build/three.tsl.js')){
        // Match RenderObject.getVertexBuffers(). The UV, shell and both
        // branch pivots share a buffer, but still use distinct locations.
        // Each mat4 takes four locations, including the previous transform
        // during motion capture. Respect both WebGPU minima independently.
        const test='return Object.keys( object.geometry.attributes ).length + instanceBuffers <= MAX_VERTEX_BUFFERS;'
        // Wind and Three both read the current instance matrix. Use the
        // same object-relative node in a graph, or its four columns would
        // consume four more locations. Explicit object references stay local.
        const factory='const referenceAttribute = ( name, type = null, object = null ) => new ReferenceAttributeNode( name, type, object );'
        if(!code.includes(test)||!code.includes(factory))return
        return {code:code.replace(factory,`
          const currentMatrix = new ReferenceAttributeNode('instanceMatrix', 'mat4');
          const referenceAttribute = (name, type = null, object = null) =>
            name === 'instanceMatrix' && type === 'mat4' && object === null
              ? currentMatrix : new ReferenceAttributeNode(name, type, object);
        `).replace(test,`
          const attrs = Object.values(object.geometry.attributes);
          const slots = instanceBuffers + 3 * (builder.needsPreviousData() ? 2 : 1);
          if (attrs.length + slots > 16) return false;
          const streams = new Set(attrs.map(a => a.isInterleavedBufferAttribute ? a.data : a));
          return streams.size + instanceBuffers <= MAX_VERTEX_BUFFERS;
        `),map:null}
      }
      if(!id.endsWith('/three/build/three.webgpu.js'))return
      const interval='const _compileYieldInterval = 8;'
      if(!code.includes(interval))return
      // Use firstInstance only for surveyed world-space planting streams.
      // The hook sits after Three has bound the pipeline and all resources.
      const indexed='passEncoderGPU.drawIndexed( indexCount, instanceCount, firstIndex, 0, 0 );'
      const direct='passEncoderGPU.draw( vertexCount, instanceCount, firstVertex, 0 );'
      code=code.replace(indexed,`
        if (object.instanceSpans?.draw(passEncoderGPU, info, renderObject, indexCount, instanceCount, firstIndex)) return;
        ${indexed}
      `).replace(direct,`
        if (object.instanceSpans?.draw(passEncoderGPU, info, renderObject, vertexCount, instanceCount, firstVertex, false)) return;
        ${direct}
      `)
      return {code:code.replace(interval,'const _compileYieldInterval = 40;'),map:null}
    }
  }
}
export default defineConfig({
  base:'./',
  plugins:[landmarkDelivery(),rendererBuild()],
  server:{host:'127.0.0.1',port:5188,strictPort:true,hmr:false,watch:{ignored:['**/data/**','**/artifacts/**','**/blender_out/**','**/qa/tmp/**']}},
  build:{
    target:'es2022',assetsInlineLimit:0,chunkSizeWarningLimit:1700,
    // Keep the shared renderer cacheable when a car or its controls change.
    rollupOptions:{output:{manualChunks(id){
      if(id.includes('/node_modules/three/build/'))return 'three'
    }}},
  },
  resolve:{dedupe:['three']},
  optimizeDeps:{include:['three','three/webgpu','three/tsl','three/addons/loaders/GLTFLoader.js','three/addons/libs/meshopt_decoder.module.js','three/addons/utils/SkeletonUtils.js','three/addons/tsl/display/GTAONode.js','three/addons/tsl/display/BloomNode.js']}
})
