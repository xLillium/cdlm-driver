import {chromium} from 'playwright'
import {readFileSync as file,writeFileSync as write,mkdirSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

// Clockwise walk from the café, through the market side and back to the
// Roumer. Names identify elevation keys in the measured street model.
const groups=[
  ['La rue',[
    ['chateau','','Château in sight','From the RIVE, follow the strip of bright limestone on the right. The tops of the shop windows now pick up the sun all the way to the castle.'],
    ['volant','','Behind the wheel','Watch the upper edge of the shop signs from the driver’s seat. Small shadows under the window sills give some depth to the narrow stretch ahead.'],
    ['marche','','Towards the square','The Galerie on the right sits in sunlight. Au Coin des Halles opposite stays in cool shade. Look for the changes just above the two signs.']
  ]],
  ['Côté nord',[
    ['cafe','cafe','Café du Château','Above the parasols, three carved hoods sit under a long line of stone teeth. A short gap at the drainpipe breaks the rhythm.'],
    ['boucher','boucher','Maison De Loof','Look up under the amber canopy. Its ribs meet a dark steel frame. Two tiers of carving catch the light above each window.'],
    ['porche','boucher','The carriage entrance','The red blade sign stands against a deeper stone profile. Follow the shadow along the projecting hoods and down to the iron rails.'],
    ['dentils','boucher','Dentils in the sun','The large teeth under the eaves have real depth. The much finer line just above the window uses a strip of carved stone shared across the street.'],
    ['galerie','galerie','Galerie du Château','A shutter folded back beside the glass makes a different silhouette from the closed pair. Check the narrow shadow each casts onto the tuffeau.'],
    ['banque','banque','The bank gable','A deliberately plain gable between neighbouring roofs. The low projecting sills and edges of two closed shutters are the main accents.'],
    ['taille','assurances','The carved frieze','Above the insurance office, a slim band of stone follows the tops of the folded shutters. The new hip keeps the eaves level.'],
    ['vert','vert','Sage green','Slide across the two shops. Two short slate slopes now meet a nearly level line of eaves above them.'],
    ['cave','cave','Steps to the cellar','Look between the stepped doorway and the green shop. The older openings are deliberately small, with uneven spacing and a quieter finish.'],
    ['rabelais','pignon','Maison de Rabelais','Look along the gutter and the edge of the first floor. Stone bands frame the narrow windows next to the much taller gable.']
  ]],
  ['Côté sud',[
    ['vins','vins','Maison des Vins','Even in shade the sill edges and the row beneath the roof read as separate layers. Look at the repeating shadows above the lettering.'],
    ['halles','halles','Au Coin des Halles','The scrolls are drawn as curved iron bars with gaps between them. The wall is visible through the rails above the lanterns.'],
    ['ferrure','halles','Hearts in iron','Use the magnifier to follow the curves of the iron rails. On the right, a closed shutter makes the smaller curls easy to see.'],
    ['pause','pause','Pause Gourmande','One opening has shutters spread wide, two are closed. A rough lime finish stops at the stone edges of the windows.'],
    ['ciselure','pause','A pale render','Use the magnifier on the lintels. A pale mineral grain meets the warmer trimmed edges under the cornice.'],
    ['coiffure','coiffure','Duo Coiffure','Three dark windows sit over the salon. Follow the scalloped lower edge of the blinds where the sun glances across the wall.']
  ]],
  ['Les toits',[
    ['lucarnes','vert','Above the green shop','Two adjoining roofs used to rise from the street as gables. A slate dormer now stands clear of the shared line of eaves.'],
    ['galerie-toit','galerie','The gallery dormer','The little pediment and the folded shutters below it line up on the same elevation. Look for the second roof just beyond the downpipe.'],
    ['toits','vert','The shape of the hips','From above, trace the short sloping ends of the slate roofs. Their intersection with the older side planes follows the height of the surveyed eaves.'],
    ['souches','boucher','Brick and clay','The chimney stacks continue above the roof with a cap and clay pots. Check the roofline behind the projecting sign.']
  ]],
  ['Après le jour',[
    ['salon','coiffure','Last light at the salon','Warm light works its way down the stone and picks out the folds above the two windows. The sills are deeper at their outer edges.'],
    ['porche-or','boucher','Gilded edges','As the shop lights come on, the tiny teeth below the carved hoods are still visible. Compare the layers from the bottom of the sill up.'],
    ['village','','Under the first lamps','The two sides of the street draw the eye towards the lit towers. The new stonework should still read as a single line from the bonnet.'],
    ['apres','','Crossing the Roumer','Looking down the street from the east, the RIVE passes the salon and the café. The alternating bands of light lead to the château.'],
    ['nuit','boucher','The night shift','An orange glow behind the railings makes the stone projections easier to see against the night sky.'],
    ['pluie','halles','A shower at Les Halles','A soft grey sky flattens the walls. The closed shutter on the right reveals the whole pattern of hearts, rings and scrolls.'],
    ['averse','','The wet drive home','The same approach in rain. Follow the bright café side of the street down to the reflection in the road.']
  ]]
]
const captions=groups.flatMap(([group,items])=>items.map(([id,wall,title,caption])=>({id,wall,title,caption,group})))
const [a,b]=process.argv.slice(2)
const out=resolve(process.env.QA_OUT||'public/releases/v0.6.1')
const target=join(out,'walk.html')
const tmp='qa/tmp/gambetta-walk'
const links=process.env.QA_URL
const readOnly=!!links||process.argv.includes('--verify')
const noEncode=readOnly||process.argv.includes('--html')
const root=links?new URL('releases/v0.6.1/walk.html',links).href:pathToFileURL(target).href
const facades=JSON.parse(file('blender_src/gambetta_site.json')).facades
const walls=Object.entries(facades).map(([id,f])=>{
  const [x,y]=f.origin
  return [id,...[x,-y,x+f.length*Math.cos(f.angle),-y-f.length*Math.sin(f.angle)].map(x=>+x.toFixed(3))]
})
function frames(src){
  const j=JSON.parse(file(join(src,'report.json')))
  assert.equal(j.backend,'WebGPU')
  assert.deepEqual([j.width,j.height,j.errors,j.warnings],[1920,1080,[],[]])
  assert.deepEqual(new Set(j.rows.map(r=>r.id)),new Set(captions.map(v=>v.id)))
  return j.rows.map(({id,name,location,quaternion,fov,utc})=>({id,name,location,quaternion,fov,utc}))
}
function compare(){
  const rows=frames(b)
  assert.deepEqual(rows,frames(a),'The two productions must have the same camera and clock')
  return captions.map(item=>{
    const row=rows.find(r=>r.id===item.id)
    const [x,y,z,w]=row.quaternion
    const bearing=Math.atan2(-2*(x*z+w*y),1-2*(x*x+y*y))*180/Math.PI
    const d=new Date(Math.round((row.utc+2)*60)*60000)
    assert.ok(!item.wall||facades[item.wall])
    return {...item,at:[row.location[0],row.location[2],bearing].map(v=>+v.toFixed(3)),time:d.toISOString().slice(11,16)}
  })
}

// Keep full resolution for the wipe. Small strip images are generated
// separately so opening one view never requires decoding all thirty pairs.
async function encode(page){
  for(const {id} of captions){
    for(const [suffix,dir] of [['a',a],['b',b]]){
      const cover=suffix==='b'&&['chateau','boucher','ferrure','lucarnes'].includes(id)
      const src=file(join(dir,id+'.png')).toString('base64')
      const data=await page.evaluate(async({src,cover,thumb})=>{
        const img=new Image()
        img.src='data:image/png;base64,'+src
        await img.decode()
        if(img.naturalWidth!==1920||img.naturalHeight!==1080)throw Error('Missing native resolution')
        const save=(w,h,mime,q)=>{
          const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false})
          c.width=w;c.height=h
          ctx.imageSmoothingQuality='high'
          ctx.drawImage(img,0,0,w,h)
          const data=c.toDataURL('image/'+mime,q)
          if(!data.startsWith('data:image/'+mime))throw Error('Encoder')
          return data.split(',')[1]
        }
        return {photo:save(1920,1080,'webp',.925),thumb:thumb&&save(256,144,'webp',.83),cover:cover&&save(1600,900,'jpeg',.92)}
      },{src,cover,thumb:suffix==='b'})
      write(join(out,id+'-'+suffix+'.webp'),Buffer.from(data.photo,'base64'))
      if(data.thumb)write(join(out,id+'-s.webp'),Buffer.from(data.thumb,'base64'))
      if(data.cover)write(join(out,id+'.jpg'),Buffer.from(data.cover,'base64'))
    }
  }
}

// The at-a-glance sheet in the GitHub notes uses identical crops of the
// native PNGs in each column. Only scale and placement change.
async function plate(page){
  const sections=[['lucarnes',252,24,1624],['boucher',177,78,1578],['pluie',1134,116,738]]
  const rows=sections.map(([key,x,y,w])=>({x,y,w,images:[a,b].map(dir=>file(join(dir,key+'.png')).toString('base64'))}))
  const bytes=await page.evaluate(async rows=>{
    const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{alpha:false})
    canvas.width=1664;canvas.height=1328
    c.fillStyle='#0f3134'
    c.fillRect(0,0,1664,1328)
    c.imageSmoothingQuality='high'
    for(const [i,title] of ['0.6.0    /    BEFORE','0.6.1    /    AFTER'].entries()){
      const left=20+i*816
      c.fillStyle=i?'#ffd18a':'#fbf8ec'
      c.font='700 28px Segoe UI, sans-serif'
      c.fillText(title,left,48)
      c.font='italic 30px Georgia, serif'
      c.textAlign='right'
      if(i===1)c.fillText('Rue Gambetta',left+808,48)
      c.textAlign='left'
      for(const [j,{x,y,w,images}] of rows.entries()){
        const img=new Image()
        img.src='data:image/png;base64,'+images[i]
        await img.decode()
        if(x+w>img.width||y+w/2>img.height)throw Error('Invalid crop')
        c.drawImage(img,x,y,w,w/2,left,76+j*412,808,404)
      }
    }
    return canvas.toDataURL('image/jpeg',.94).split(',')[1]
  },rows)
  write(join(out,'details.jpg'),Buffer.from(bytes,'base64'))
}

mkdirSync(tmp,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--disable-gpu']})
try{
  if(!readOnly){
    mkdirSync(out,{recursive:true})
    const views=compare()
    if(!noEncode)await encode(await browser.newPage())
    if(!noEncode||process.argv.includes('--plate'))await plate(await browser.newPage())
    let bytes=0
    for(const {id} of views)for(const suffix of ['a','b','s']){
      const n=statSync(join(out,id+'-'+suffix+'.webp')).size
      assert.ok(n>550)
      bytes+=n
    }
    const html=file('qa/gambetta-walk.html','utf8').replace('/*STREET*/null',()=>JSON.stringify({walls,views}))
    write(target,html)
    console.log(views.length,'pairs',bytes,'bytes')
  }
  await verify(browser)
}finally{
  await browser.close()
}

async function verify(browser){
  for(const [width,height] of [[1440,940],[1366,768],[820,1000],[390,844],[320,760]]){
    const small=width<=480
    const page=await browser.newPage({viewport:{width,height},hasTouch:small})
    const errors=[]
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
    page.setDefaultTimeout(12000)
    const ready=async id=>page.locator('#frame[data-id="'+id+'"]').waitFor()
    const hit=async selector=>small?page.tap(selector):page.click(selector)
    await page.goto(root+'#boucher')
    await ready('boucher')
    assert.equal(await page.locator('#walls path').count(),31)
    assert.equal(await page.locator('#address option').count(),30)
    assert.equal(await page.locator('#strip [aria-current=true]').count(),1)
    const check=async()=>{
      const [over,fits,photos]=await page.evaluate(()=>{
        const frame=document.querySelector('#frame'),pair=frame.querySelectorAll('img')
        const {left,width,right}=frame.getBoundingClientRect()
        return [document.documentElement.scrollWidth-innerWidth,left>=-1&&right<=innerWidth+1&&width>260,
          Array.from(pair,p=>[p.naturalWidth,p.naturalHeight])]
      })
      assert.ok(over<=1&&fits,JSON.stringify({width,over,fits}))
      assert.deepEqual(photos,[[1920,1080],[1920,1080]])
    }
    await check()
    await page.screenshot({path:join(tmp,width+'.png'),fullPage:true})
    const bounds=()=>page.locator('#range').boundingBox()
    const read=async()=>Number(await page.inputValue('#range'))
    const {x,y,width:w,height:h}=await bounds()
    if(small)await page.touchscreen.tap(x+w*.72,y+h*.67)
    else{
      await page.mouse.move(x+w*.4,y+h*.5)
      await page.mouse.down()
      await page.mouse.move(x+w*.72,y+h*.67,{steps:5})
      await page.mouse.up()
    }
    assert.ok(Math.abs((await read())-72)<=1)
    await hit('#after')
    assert.equal(await read(),0)
    await hit('#before')
    assert.equal(await read(),100)
    await hit('#split')
    assert.equal(await read(),50)
    await hit('#zoom')
    assert.equal(await page.getAttribute('#zoom','aria-pressed'),'true')
    if(!small){
      await page.mouse.move(x+w*.7,y+h*.3)
      await page.mouse.down()
      await page.mouse.move(x+w*.5,y+h*.5,{steps:5})
      await page.mouse.up()
      const origin=await page.locator('#frame').evaluate(x=>['--px','--py'].map(k=>parseFloat(x.style.getPropertyValue(k))))
      assert.ok(origin[0]>65&&origin[1]<35,JSON.stringify({origin}))
    }
    await hit('#next')
    await ready('porche')
    await hit('#prev')
    await ready('boucher')
    await page.selectOption('#address','ferrure')
    await ready('ferrure')
    if(width===1440)await page.screenshot({path:join(tmp,'zoom.png'),fullPage:true})
    await hit('#zoom')
    await page.locator('#strip button').last().click()
    await ready('averse')
    await page.keyboard.press('ArrowRight')
    await ready('chateau')
    await page.keyboard.press('ArrowLeft')
    await ready('averse')
    await check()
    if(width===1440){
      for(const {id} of captions){
        await page.selectOption('#address',id)
        await ready(id)
        assert.equal(new URL(page.url()).hash,'#'+id)
        await check()
      }
      await page.locator('#strip img').evaluateAll(imgs=>Promise.all(imgs.map(p=>{p.loading='eager';return p.decode()})))
    }
    assert.deepEqual(errors,[])
    console.log(width,height,'verified',width===1440?'all pairs and all thumbnails':'')
    await page.close()
  }
}
