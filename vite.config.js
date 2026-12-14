import {defineConfig} from 'vite'
import {landmarkDelivery} from './pipeline/landmarks.mjs'
export default defineConfig({
  base:'./',
  plugins:[landmarkDelivery()],
  server:{host:'127.0.0.1',port:5188,strictPort:true,hmr:false,watch:{ignored:['**/data/**','**/artifacts/**','**/blender_out/**','**/qa/tmp/**']}},
  build:{target:'es2022',assetsInlineLimit:0,chunkSizeWarningLimit:1700},
  resolve:{dedupe:['three']},
  optimizeDeps:{include:['three','three/webgpu','three/tsl','three/addons/loaders/GLTFLoader.js','three/addons/libs/meshopt_decoder.module.js','three/addons/utils/SkeletonUtils.js','three/addons/tsl/display/GTAONode.js','three/addons/tsl/display/BloomNode.js']}
})
