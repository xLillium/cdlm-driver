import {outing} from './errands.js'

// Shared axes with scripts/fourchine_parking.py. Positive v heads from
// the station towards the doors, positive u along the shop fronts.
const theta=30.9*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta)
function forecourt([u,v]){return [1482+u*c+v*s,-826-u*s+v*c]}

export function lakeRoutes(net){
  const paths=[]
  function add(name,points,opts){
    paths.push(outing(net,name,points,{dayOnly:true,...opts}))
  }
  add('preau',[[976.3,-529.1],[978,-525.1],[980,-522.2],[984.4,-517],[989.2,-515.2],[995.2,-514.7]],
    {offset:9.1,speed:1.26,end:2.8,wait:8,shelter:true})
  add('picnic',[[998.8,-484],[997.1,-490.2],[995.6,-497.8],[995.1,-502.4],[994.5,-506.1],[993.4,-510.4]],
    {offset:20.9,speed:1.07,wait:10.4,end:2.26,shelter:true,carry:'bag'})
  add('camping',[[1000.67,-545.86],[1002,-545.34],[1004.1,-545.5],[1006.8,-546.8]],
    {offset:.6,wait:6.7,end:-2.08,carry:'book'})
  add('notice',[[982.3,-543.1],[986.1,-546.3],[990.2,-548.3],[993.6,-549.9],[996,-550.2]],
    {offset:4.7,wait:8.3,end:-1.64,shelter:false})
  // Along the accessible ramp and its level landing, in the pool frame.
  const a=30.85*Math.PI/180
  const pool=([u,v])=>[892.9+u*Math.cos(a)-v*Math.sin(a),-526.405-u*Math.sin(a)-v*Math.cos(a)]
  add('piscine',[[-4.37,18.05],[9.96,18.05],[11.52,17.92],[11.52,15.48]].map(pool),
    {offset:6.8,wait:4.9,end:a-Math.PI})
  add('poolside',[[903.8,-558.5],[899.1,-556.3],[895.4,-553.3],[892.9,-551.8]],
    {offset:1.5,speed:1.07,wait:5.6})
  const shops=(name,uv,opts)=>add(name,uv.map(forecourt),opts)
  shops('carrefour',[[-10.6,8.2],[-10.2,5.3],[-10.3,3.8],[-10.6,1.4],[-10.6,-1.1],[-10.6,-2.81]],
    {offset:5.6,speed:1.16,wait:5.6,end:theta,start:theta-Math.PI,carry:'bag',unload:true})
  shops('courses',[[9.25,8.39],[11.3,8.1],[13.2,7.4],[13.7,5.7],[14.1,3.3],[14.4,1.3],[14.4,.53]],
    {offset:1.32,speed:1.11,wait:7.7,end:theta,start:theta-Math.PI,carry:'bag',unload:true})
  shops('entree',[[-35,7.8],[-28,7.36],[-23,7.74],[-18,8.2],[-14,8.44]],
    {offset:8.7,speed:1.28,wait:5.7,end:theta-Math.PI})
  shops('galerie',[[-47.8,-33.5],[-47.86,-24.3],[-47.71,-18.5],[-47.9,-12],[-47.91,-8.2]],
    {offset:16.5,speed:1.26,wait:7.1,end:theta+Math.PI/2,shelter:true,carry:'bag'})
  shops('brico',[[52.3,14.4],[48.7,14.3],[42.2,14.5],[36.3,15.1],[32.6,15.4]],
    {offset:12.3,speed:1.18,wait:6.4,end:theta-Math.PI,carry:'book'})
  return paths
}
