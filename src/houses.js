// 건물은 8m 간격이다. 한 필지 안에서는 +Z가 길 쪽, +X가 대문을 마주 봤을 때 오른쪽이다.
import * as T from 'three'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { cx, grade, clamp, damp, random, trees, poles } from './world.js'

const v = (x,y,z) => new T.Vector3(x,y,z)
const mapRoot = './houses/'
const up = v(0,1,0)
const white = 0xffffff
const slate = 0x39383c
const iron = 0x424344
const snow = 0xe0e8ef
const steel = 0xb6bab6
const dark = 0x242322
const dims = [512,512]
const windowUV = i => [(i%4)*512, (i>>2)*512,...dims]
const addressUV = i => [(i%8)*256, 1536+Math.floor(i/8)*168,256,168]

function surfaces({renderer}) {
  const loader = new KTX2Loader().setTranscoderPath(mapRoot+'basis/').setWorkerLimit(2).detectSupport(renderer)
  const jpg = new T.TextureLoader()
  const inline=window.snowAssets
  const loadJpeg=url=>jpg.loadAsync(inline?.[url]??url)
  const jobs = []
  const solid = (options={}) => new T.MeshStandardMaterial({vertexColors:true,roughness:.88,...options})
  const basic = () => new T.MeshBasicMaterial({vertexColors:true})
  const m = { stone:solid(), metal:solid({roughness:.44,metalness:.52}), signs:solid(),
    glass:basic(), bulb:basic(), snow:solid({roughness:.81}) }
  for(const key of ['brick','block','wall','gate']) {
    const isGate = key==='gate'
    const mat = m[key] = solid({metalness:isGate?.26:0,roughness:isGate?.67:.89})
    mat.normalScale.setScalar(isGate?.85:1.2)
    for(const normal of [false,true]){
      const url = mapRoot+key+(normal?'-n':'')
      const fallback=()=>loadJpeg(url+'.jpg')
      const texture=inline?fallback():loader.loadAsync(url+'.ktx2').catch(fallback)
      jobs.push(texture.then(tex=>{
        tex.anisotropy = 4
        tex.wrapS = tex.wrapT = T.RepeatWrapping
        tex.colorSpace = normal ? T.NoColorSpace : T.SRGBColorSpace
        mat[normal?'normalMap':'map'] = tex
        tex.needsUpdate = mat.needsUpdate = true
      }))
    }
  }
  jobs.push(loadJpeg(mapRoot+'atlas.jpg').then(tex=>{
    tex.anisotropy = 8
    tex.colorSpace = T.SRGBColorSpace
    m.signs.map = m.glass.map = tex
    tex.needsUpdate = m.signs.needsUpdate = m.glass.needsUpdate = true
  }))
  return {materials:m,ready:Promise.all(jobs).finally(()=>loader.dispose())}
}

// 같은 구간과 재질은 정점과 인덱스 배열을 공유한다. 유리의 색과 눈의 윗면만 나중에 갱신한다.
function geometryBatches(ctx, materials) {
  const cube = new T.BoxGeometry()
  const plane = new T.PlaneGeometry()
  const tube = new T.CylinderGeometry(1,1,1,8,1,false)
  const sphere = new T.SphereGeometry(1,10,7)
  const cone = new T.ConeGeometry(1,1,5)
  const thin = new T.CylinderGeometry(1,1,1,5,1,false)
  const bead = new T.SphereGeometry(1,6,4)
  const ranges = []
  const groups = new Map()
  const lighting = []
  const accumulation = []
  const m = new T.Matrix4(), local = new T.Matrix4(), transform = new T.Matrix4()
  const nm = new T.Matrix3(), p = v(), normal = v(), tint = new T.Color()
  const unit = new T.Quaternion(), scale=v(), offset=v()
  let sector, phase
  function origin(x,y,z,angle,index) {
    sector = Math.floor(index/3)
    phase = index*.217
    m.makeRotationY(angle).setPosition(x,y,z)
  }
  const world = (x,y,z) => v(x,y,z).applyMatrix4(m)
  function batch(key) {
    const name = key+'-'+sector
    if(!groups.has(name)) groups.set(name,{key,p:[],n:[],uv:[],col:[],idx:[],drifts:[]})
    return groups.get(name)
  }
  function put(g,key,color,x,y,z,w,h,b,q=unit,uvRect=null,dynamic=null,depth=0) {
    const out=batch(key)
    const a=g.attributes
    const first=out.p.length/3
    const textured=['brick','block','wall','gate'].includes(key)
    const period = key==='gate'?1.65:key==='wall'?3.5:2.4
    local.compose(offset.set(x,y,z),q,scale.set(w,h,b))
    transform.multiplyMatrices(m,local)
    nm.getNormalMatrix(transform)
    tint.set(color)
    const amount=dynamic?.lit??1
    for(let i=0;i<a.position.count;i++){
      p.fromBufferAttribute(a.position,i).applyMatrix4(transform)
      normal.fromBufferAttribute(a.normal,i).applyNormalMatrix(nm)
      out.p.push(p.x,p.y,p.z)
      out.n.push(normal.x,normal.y,normal.z)
      const u=a.uv.getX(i), v0=a.uv.getY(i)
      if(uvRect){
        const [sx,sy,sw,sh]=uvRect
        out.uv.push((sx+4+u*(sw-8))/2048,1-(sy+4+(1-v0)*(sh-8))/2048)
      } else if(textured){
        const horizontal=Math.abs(a.normal.getX(i))>.5?b:w
        const vertical=Math.abs(a.normal.getY(i))>.5?b:h
        out.uv.push(phase+(x+(u-.5)*horizontal)/period,(y+(v0-.5)*vertical)/period)
      } else out.uv.push(u,v0)
      let f=amount
      if(textured) {
        const elevation=p.y-grade(-p.z)
        f *= .56+.44*clamp((elevation+.22)/1.28)
        if(a.normal.getY(i)<-.5) f*=.35
      }
      out.col.push(tint.r*f,tint.g*f,tint.b*f)
      if(depth) {
        const height=g.userData.weights?.[i]??clamp(a.position.getY(i)+.5)
        out.drifts.push([first+i,p.y,depth*height])
      }
    }
    if(dynamic) lighting.push({out,first,count:a.position.count,base:tint.clone(),light:dynamic})
    for(let i=0;i<g.index.count;i++) out.idx.push(first+g.index.getX(i))
  }
  function box(key,c,x,y,z,w,h,b,angle=0){
    put(cube,key,c,x,y,z,w,h,b,angle?new T.Quaternion().setFromAxisAngle(v(1,0,0),angle):unit)
  }
  function rod(key,c,a,b,r,icicle=false) {
    const diff = v(...b).sub(v(...a)), len=diff.length()
    const ctr = v(...a).lerp(v(...b),.5)
    put(icicle?cone:r<.046?thin:tube,key,c,ctr.x,ctr.y,ctr.z,r,len,r,new T.Quaternion().setFromUnitVectors(up,diff.normalize()))
  }
  function orb(key,c,x,y,z,w,h,b,dynamic){
    put(w<.054?bead:sphere,key,c,x,y,z,w,h,b,unit,null,dynamic)
  }
  function decal(key,c,x,y,z,w,h,rect,dynamic,angle=0){
    put(plane,key,c,x,y,z,w,h,1,new T.Quaternion().setFromAxisAngle(up,angle),rect,dynamic)
  }

  // 눈의 양을 윗면 높이에 연결한다. 처마의 기와 골은 앞뒤 방향으로 이어진다.
  function cap(x,y,z,w,b,amount=1,slope=0,tiles=0){
    const count=tiles?Math.ceil(w/.047):Math.min(32,Math.max(3,Math.ceil(w/.19)))
    const rows=b>.5?8:4
    const geometry=new T.PlaneGeometry(w,b,count,rows)
    const pos=geometry.attributes.position
    const weights=geometry.userData.weights=[]
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i), t=pos.getY(i)
      const edge=Math.min(w*.5-Math.abs(u),b*.5-Math.abs(t))
      const drift=.88+.09*Math.sin(u*12+x*7+t*5)+.08*Math.sin(u*7+z+t*11)
      const arc=tiles?.021*tiles*Math.cos(2*Math.PI*u/.19):0
      const a=Math.max(.012,Math.min(.09,b*.24))
      const coverage=amount*(.59+.48*clamp(edge/a))*drift
      weights.push(coverage)
      pos.setXYZ(i,u,t*slope+arc+coverage*.055,-t)
    }
    // 앞쪽의 눈 턱과 좌우 가장자리까지 이어 붙인다.
    const coords=Array.from(pos.array), uvs=Array.from(geometry.attributes.uv.array)
    const indices=Array.from(geometry.index.array)
    const stride=count+1
    const boundary=[]
    for(let i=0;i<count;i++)boundary.push(i)
    for(let i=0;i<rows;i++)boundary.push(i*stride+count)
    for(let i=count;i>0;i--)boundary.push(rows*stride+i)
    for(let i=rows;i>0;i--)boundary.push(i*stride)
    const n=pos.count
    for(let j=0;j<boundary.length;j++){
      const i=boundary[j],next=(j+1)%boundary.length
      coords.push(pos.getX(i)*.994,pos.getY(i)-weights[i]*.055-.013,pos.getZ(i)*.99)
      weights.push(0)
      uvs.push(0,0)
      indices.push(i,boundary[next],n+j,n+j,boundary[next],n+next)
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    geometry.setIndex(indices)
    geometry.deleteAttribute("normal")
    geometry.computeVertexNormals()
    put(geometry,'snow',snow,x,y,z,1,1,1,unit,null,null,1)
  }

  function finish(){
    for(const [name,g] of groups){
      const geo=new T.BufferGeometry()
      for(const [key,prop,size] of [['position','p',3],['normal','n',3],['uv','uv',2],['color','col',3]]){
        geo.setAttribute(key,new T.Float32BufferAttribute(g[prop],size))
        delete g[prop]
      }
      geo.setIndex(g.idx)
      delete g.idx
      g.geo=geo
      geo.computeBoundingSphere()
      if(g.drifts.length) accumulation.push(g)
      const mesh = new T.Mesh(geo,materials[g.key])
      mesh.castShadow = !['bulb','glass','signs','snow'].includes(g.key)
      mesh.receiveShadow = true
      mesh.name = '주택 '+name
      ctx.scene.add(mesh)
      geo.computeBoundingBox()
      ranges.push({mesh,near:-geo.boundingBox.max.z,far:-geo.boundingBox.min.z,
        details:['metal','bulb','gate','signs'].includes(g.key)})
    }
    let oldDepth=.055
    return ()=>{
      const eyeD=-ctx.camera.position.z
      const cutoff=Math.min(2.18/Math.max(.001,ctx.settings.fog),[34,45,56,92][ctx.settings.quality])
      materials.snow.visible=ctx.snow.value>.001
      for(const {mesh,near,far,details} of ranges){
        const distance=Math.max(near-eyeD,eyeD-far)
        mesh.visible=distance<Math.min(cutoff,details?[25,33,43,75][ctx.settings.quality]:110)
      }
      for(const {out,first,count,light,base} of lighting){
        const col=out.geo.attributes.color
        const brightness=light.lit
        if(Math.abs(col.getX(first)-base.r*brightness)<.001 && !light.tv) continue
        for(let i=first;i<first+count;i++)
          col.setXYZ(i,base.r*brightness+.07*(light.tv||0),base.g*brightness+.18*(light.tv||0),base.b*brightness+.5*(light.tv||0))
        col.needsUpdate=true
      }
      if(Math.abs(ctx.snow.value-oldDepth)<.0005) return
      oldDepth=ctx.snow.value
      for(const g of accumulation){
        const pos=g.geo.attributes.position
        for(const [i,y,weight] of g.drifts) pos.setY(i,y+weight*(oldDepth-.055))
        pos.needsUpdate=true
      }
    }
  }
  return {origin,world,box,rod,orb,cap,decal,finish}
}

export function createHouses(ctx) {
  const {materials,ready}=surfaces(ctx)
  const {origin,world,box,rod,orb,cap,decal,finish}=geometryBatches(ctx,materials)
  const rng=random(70102)
  const pick=list=>list[Math.floor(rng()*list.length)]
  const lights=[]
  const cream=0xd7d0bc, wood=0x633d2c
  const ivory=0xbdb6a6, soot=0x403b3a
  const solid=(...a)=>box('stone',...a)
  const metal=(...a)=>box('metal',...a)
  const post=(c,...a)=>rod('metal',c,...a)
  const sign=(...a)=>decal('signs',white,...a)
  let d,side,len,facade
  const ground=x=>-.044*x*side*4/len

  // 긴 벽은 실제 기울기에 맞춰 여러 작은 차폐 상자로 나눠 처마 밖까지 눈이 사라지지 않게 한다.
  function barrier(x,z,w,b,y,blocking=false){
    const n=Math.ceil(w/.8)
    for(let i=0;i<n;i++){
      const a=world(x-w/2+(i+.5)*w/n,y,z)
      const hx=.5*b+.15*w/n
      const hz=.5*w/n+.14*b
      ctx.roofs.push({x:a.x,z:a.z,hx,hz,y:a.y})
      if(blocking)ctx.obstacles.push({x:a.x,z:a.z,hx,hz})
    }
  }
  function addLight(x,y,z,value,opts={}){
    const light={pos:world(x,y,z),side,lit:value,goal:value,expires:10+130*rng(),phase:rng()*60,...opts}
    lights.push(light)
    if(y<3.15 && opts.outside!==false) ctx.windows.push(light)
    return light
  }

  // 이중창의 깊이와 방충망 레일, 창턱의 돌출을 구분한다.
  function windowSet(x,y,z,w,h,options={}){
    const {bars=false,lit=false,shop=false,basement=false}=options
    const c=shop?steel:basement?iron:pick([0x836f5c,0xb3b1a8,0x514943,0x554332,0x898e8d])
    const aw=w+.16,ah=h+.17
    const frame=basement?.036:.058
    const divisor=shop?Math.round(w/1.1):w>2.25?3:2
    solid(0x382f2a,x,y,z+.012,aw+.05,ah+.045,.05)
    solid(dark,x,y,z+.057,aw,ah,.068)
    const brightness=lit?.70+rng()*.30:.014
    const light=addLight(x,y,z+.18,brightness,{outside:!basement,shop, tv:options.tv?.45:undefined})
    const variant=shop?0:pick([0,1,2,3,5,6])
    const pane=shop?(d===12?4:7):d===4&&y<2.7?(side<0?x<0?1:3:x<0?5:2):variant
    const crop=windowUV(pane)
    if(shop){
      const part=w<1.3?.46:.92
      crop[0]+=Math.floor((1-part)*512*(x>0?.99:.13))
      crop[2]*=part
    }
    const color=shop?new T.Color(1.22,1.5,1.65):
      new T.Color(2.65,.85+rng()*.58,.21+rng()*.32)
    decal('glass',color,x,y,z+.096,w+.04,h+.045,crop,light)
    for(const sign of [-1,1]){
      metal(c,x+sign*(w*.5+frame*.5),y,z+.121,frame,h+2*frame,.139)
      metal(c,x,y+sign*(h*.5+frame*.5),z+.119,w+.003,frame,.145)
      metal(iron,x,y+sign*h*.498,z+.144,w,.012,.055)
      if(!basement) metal(iron,x+sign*(w*.5-.016),y,z+.146,.018,h,.046)
    }
    for(let i=1;i<divisor;i++){
      const center=x-w*.5+w*i/divisor
      metal(iron,center,y,z+.144,.085,h,.086)
      metal(c,center-.017,y,z+.18,.045,h,.037)
      metal(c,center+.022,y,z+.161,.024,h,.059)
      if(!basement) metal(soot,center+.018,y-.12,z+.215,.023,.12,.025)
    }
    if(shop||h>1.29||rng()<.42) {
      metal(c,x,y+h*.249,z+.168,w,.041,.05)
      metal(iron,x,y+h*.249-.026,z+.174,w,.012,.04)
    }
    solid(ivory,x,y-h*.5-frame-.047,z+.115,aw+.083,.082,.28)
    cap(x,y-h*.5-frame-.009,z+.219,aw+.076,.095,.48)
    if(bars){
      for(const a of [-1,1]) metal(iron,x,y+a*h*.39,z+.322,w+.085,.035,.05)
      const n=Math.round(w/.135)
      for(let i=0;i<=n;i++){
        const u=x-w/2+i*w/n
        post(iron,[u,y-h*.5-.06,z+.32],[u,y+h*.5+.026,z+.32],.012)
      }
      cap(x,y+h*.39+.018,z+.318,w+.1,.056,.35)
    }
    if(!basement&&!shop&&rng()<.35){
      metal(slate,x,y+h*.5+.124,z+.195,aw+.12,.048,.42,.085)
      cap(x,y+h*.5+.154,z+.195,aw+.13,.428,.72,.085)
      barrier(x,z+.195,aw+.13,.42,y+h*.5+.18)
    }
  }

  function gate(x,z,i,freestanding){
    const y=ground(x)
    const w=freestanding?1.56:1.34
    const jamb=freestanding?.36:.22
    const tone=pick([0x709a8f,0xb9c5bf,0x8bb1aa,0xabc9bb])
    const c=i===5?0x9bdbff:i%5===2?0x8fa3ff:i%5===3?0x686572:tone
    const painted=i!==5 && (i%4===0||i%4===2)
    const paint=i%4===0?0x724236:0x4a5872
    const ribs=painted?0x303334:0x315e5a
    const concrete=freestanding?'wall':'stone'
    const depth=freestanding?.34:.2
    solid(0x292626,x,y+1.07,z-.08,w+.11,2.3,.165)
    for(const s of [-1,1]){
      const a=x+s*w*.25
      box(painted?'wall':'gate',painted?paint:c,a,y+1.047,z+.025,w*.5-.014,1.928,.054)
      metal(0x31504a,x+s*.024,y+1.05,z+.068,.034,1.96,.045)
      if(painted){
        for(let k=0;k<3;k++){
          const cy=y+.467+k*.418
          metal(ribs,a,cy,z+.062,w*.5-.155,.367,.026)
          solid(paint,a,cy,z+.081,w*.5-.192,.333,.017)
        }
      }
      for(let j=1;!painted&&j<7;j++) {
        const u=x+s*(j*w/14)
        metal(ribs,u,y+.865,z+.065,.014,1.415,.024)
      }
      for(const h of [.19,1.56,1.948]){
        metal(painted?0x2c343a:0x22433f,a,y+h,z+.076,w*.5-.044,.077,.056)
        metal(painted?0x7d7166:0x557870,a,y+h+.039,z+.097,w*.5-.065,.012,.025)
      }
      solid(0x213031,a,y+1.753,z+.063,w*.5-.13,.266,.034)
      for(let j=0;j<5;j++)metal(0x74988e,a+(j-2)*.096,y+1.754,z+.1,.018,.281,.023)
      const u=x+(w+jamb)*.5*s
      box(concrete,ivory,u,y+.993,z+.045,jamb,2.35,depth)
      solid(0x6f706a,u,y+2.16,z+.046,jamb+.049,.083,depth+.09)
      if(freestanding) solid(0x646256,u,y+.097,z+.047,jamb+.017,.45,depth+.018)
      for(const f of [.33,1.406]){
        metal(0x694a34,x+s*(w/2-.091),y+f,z+.094,.19,.045,.045)
        metal(0x392e27,x+s*(w/2-.022),y+f,z+.105,.032,.11,.044)
      }
    }
    solid(0x86837c,x,y+.046,z+.101,w+.018,.117,.49)
    metal(0x514635,x+.125,y+.918,z+.09,.118,.234,.045)
    orb('metal',0xb39461,x+.133,y+.975,z+.155,.058,.056,.049)
    if(i%3===0)sign(x-.335,y+1.24,z+.102,.38,.19,[1536,1280,512,256])
    const u=x-(w+jamb)*.5
    const front=z+.045+depth*.5
    metal(iron,u,y+1.71,front+.014,.281,.19,.03)
    sign(u,y+1.71,front+.031,.273,.182,addressUV(i))
    metal(0xcdc8b9,u,y+1.351,front+.017,.097,.17,.042)
    metal(iron,u,y+1.383,front+.042,.068,.064,.014)
    orb('metal',0xb0bab8,u,y+1.307,front+.057,.022,.022,.014)
    // 대문 위의 고무 지붕과 둥근 외등
    const top=y+2.2
    const eave=w+2*jamb+.23
    solid(dark,x,top-.094,z+.084,w+.08,.185,.27)
    solid(0x60635b,x,top,z+.093,eave,.117,.76)
    metal(0x443e39,x,top+.065,z+.097,eave+.057,.026,.8)
    cap(x,top+.078,z+.097,eave+.09,.83,1.2)
    barrier(x,z+.097,eave,.8,top+.14)
    barrier(x,z,w+2*jamb,.29,top,true)
    metal(iron,x,top-.09,z+.305,.274,.104,.22)
    const lamp=addLight(x,top-.16,z+.428,.055,{sensor:true,expires:0})
    orb('bulb',new T.Color(6,3.6,1.33),x,top-.147,z+.351,.109,.071,.092,lamp)
    // 우편함
    const mail=x+(w+jamb)*.5
    metal(0x663427,mail,y+1.046,front+.056,.317,.387,.126)
    metal(painted?0x736054:0xac4736,mail,y+1.064,front+.128,.302,.326,.025)
    metal(0x511c14,mail,y+1.159,front+.147,.263,.036,.014)
    metal(0x8e3b2d,mail,y+1.236,front+.077,.347,.047,.176,.16)
    cap(mail,y+1.263,front+.077,.36,.186,.71,.16)
    sign(mail,y+1.061,front+.144,.213,.079,[1536,1024,512,256])
    orb('metal',iron,mail,y+.974,front+.158,.018,.018,.017)
  }

  function pipes(x,z,height,vent){
    const rust=pick([0x974729,0xa86941,0x865338])
    const drain=pick([0xb5ab9b,0xd7d4c6,0x86807a])
    const y=ground(x)
    post(drain,[x,y+.22,z+.144],[x,height-.15,z+.144],.057)
    post(drain,[x,height-.15,z+.144],[x,height+.057,z+.279],.059)
    post(drain,[x,y+.26,z+.144],[x,y+.108,z+.27],.055)
    for(let h=.57;h<height;h+=1.34){
      post(0x635b54,[x,h,z+.144],[x,h+.052,z+.144],.067)
      metal(iron,x,h+.026,z+.067,.16,.04,.093)
    }
    if(vent){
      const u=x+.241
      post(rust,[u,y+.076,z+.105],[u,height-.39,z+.105],.023)
      post(rust,[u,.83,z+.105],[u+.63,.83,z+.105],.021)
      post(rust,[u+.63,.83,z+.105],[u+.63,1.08,z+.105],.023)
      metal(0xb2a897,u+.503,1.13,z+.103,.339,.227,.21)
      solid(0x10181a,u+.511,1.164,z+.214,.186,.056,.02)
      for(let h=.41;h<height-.39;h+=1.02){
        post(0x6f4331,[u,h,z+.105],[u,h+.069,z+.105],.034)
      }
      const exit=height>4.9?4.36:2.43
      post(steel,[u+.287,exit,z],[u+.287,exit,z+.481],.071)
      post(iron,[u+.287,exit,z+.481],[u+.287,exit,z+.494],.059)
      post(steel,[u+.287,exit,z+.464],[u+.287,exit+.093,z+.548],.057)
      ctx.vents.push(world(u+.287,exit+.097,z+.549))
    }
  }
  function ac(x,y,z){
    const c=0xc9c7b8
    for(const sign of [-1,1]){
      metal(slate,x+.325*sign,y-.356,z+.211,.055,.059,.51)
      post(iron,[x+.325*sign,y-.576,z+.015],[x+.325*sign,y-.341,z+.354],.021)
      metal(soot,x+sign*.321,y-.307,z+.258,.076,.081,.186)
    }
    solid(c,x,y,z+.242,.87,.57,.368)
    solid(0x97978d,x+.158,y,z+.431,.026,.565,.009)
    post(0x333537,[x-.119,y,z+.425],[x-.119,y,z+.445],.232)
    for(let i=-7;i<=7;i++){
      const v0=i*.029,u=Math.sqrt(.232*.232-v0*v0)
      metal(0x908e82,x-.119,y+v0,z+.455,u*2,.01,.009)
      metal(0x726f64,x-.119+v0,y,z+.45,.007,u*2,.009)
    }
    post(0x888882,[x-.119,y,z+.442],[x-.119,y,z+.462],.047)
    solid(0x8d2e2c,x+.287,y+.157,z+.437,.158,.052,.01)
    cap(x,y+.284,z+.242,.93,.399,.93)
    barrier(x,z+.242,.92,.4,y+.343)
  }

  function planters(center,z,count){
    for(let k=0;k<count;k++){
      const x=center+(k-(count-1)/2)*.446
      const y=ground(x)-.015
      const r=.152+rng()*.044
      const nr=r*(.87+rng()*.53)
      const jar=rng()<.62
      const glaze=pick([0x4a3025,0x482922,0x604033,0x3e281e])
      const color=pick([0xaa5744,0x964127,0xa16b55,0x8c7262])
      if(jar){
        post(glaze,[x,y,z],[x,y+.149,z],r*.73)
        orb('metal',glaze,x,y+nr*1.21,z,r,nr*1.28,r)
        post(glaze,[x,y+nr*1.99,z],[x,y+nr*2.49,z],r*.762)
        post(0x311d1a,[x,y+nr*2.4,z],[x,y+nr*2.63,z],r*.915)
        orb('metal',glaze,x,y+nr*2.63,z,r*.926,.044,r*.926)
        orb('snow',snow,x,y+nr*2.655,z,r*.922,.065,r*.922)
      } else {
        post(color,[x,y,z],[x,y+.283,z],r*.87)
        post(color,[x,y+.24,z],[x,y+.31,z],r)
        orb('snow',snow,x,y+.315,z,r*.96,.069,r*.96)
        for(let i=0;i<6;i++){
          const a=rng()*.34-.17,b=rng()*.25-.125
          const h=y+.442+rng()*.272
          rod('stone',0x59402d,[x,y+.31,z],[x+a,h,z+b],.006)
          rod('stone',0x695d3a,[x+a*.6,h-.104,z+b*.6],[x+a+.07,h+.02,z+b+.019],.004)
          orb('stone',0x544437,x+a,h,z+b,.017,.031,.022)
        }
      }
      const a=world(x,y,z)
      ctx.obstacles.push({x:a.x,z:a.z,r})
    }
  }

  function icicles(x,y,z,w){
    for(let i=0;i<Math.floor(w*2.3);i++){
      const u=x+(rng()-.5)*w
      const b=z+(rng()-.5)*.04
      rod('metal',0xb7c4cc,[u,y,b],[u,y-.047-rng()**2*.255,b],.009+rng()*.017,true)
    }
  }
  function roof(y,z,w,kind){
    const depth=6.34
    if(kind==='flat'){
      solid(0x807d74,0,y,z-depth*.5+.11,w+.32,.147,depth+.344)
      solid(0x706d64,0,y+.121,z+.126,w+.2,.17,.186)
      cap(0,y+.075,z-depth*.5+.055,w+.27,depth+.22,.94)
      cap(0,y+.212,z+.127,w+.23,.226,1.14)
      barrier(0,z+.122,w+.34,.35,y+.264)
      for(let h=.343;h<1.15;h+=.25){
        post(steel,[-w*.5,y+h,z+.119],[w*.5,y+h,z+.119],h>1?.026:.015)
      }
      for(let i=0;i<=10;i++){
        const x=(i/10-.5)*w
        post(steel,[x,y+.168,z+.119],[x,y+1.124,z+.119],.018)
      }
      for(const s of [-1,1]){
        post(steel,[s*w*.5,y+1.093,z+.119],[s*w*.5,y+1.093,z-depth],.027)
        solid(0x7d7a70,s*w*.5,y+.157,z-depth*.5,.165,.246,depth)
        for(let k=1;k<=7;k++){
          const zz=z-depth*k/7
          post(steel,[s*w*.5,y+.265,zz],[s*w*.5,y+1.093,zz],.023)
        }
        for(const h of [.56,.83])post(steel,[s*w*.5,y+h,z+.119],[s*w*.5,y+h,z-depth],.016)
      }
      if(rng()<.8 || d===4){
        const x=pick([-1,1])*(1.86+rng()*.54)
        const back=z-1.62
        const c=pick([0x5e8883,0x5b8794,0x3b616f,0x908c79])
        solid(soot,x,y+.221,back,1.47,.28,1.47)
        post(c,[x,y+.317,back],[x,y+1.646,back],.643)
        for(let k=0;k<5;k++){
          post(c,[x,y+.36+k*.307,back],[x,y+.46+k*.307,back],.684)
        }
        orb('metal',c,x,y+1.651,back,.64,.174,.64)
        orb('snow',snow,x,y+1.701,back,.664,.192,.664)
        post(steel,[x+.638,y+.27,back],[x+.638,y+1.87,back],.036)
        post(steel,[x+.638,y+1.85,back],[x+.278,y+1.85,back],.038)
        barrier(x,back,1.37,1.37,y+1.87)
      }
      if(rng()<.55){
        solid(0xb0af9f,-.2,y+.972,z-3.86,2.43,1.862,2.369)
        solid(slate,-.2,y+1.952,z-3.86,2.49,.13,2.47)
        cap(-.2,y+2.02,z-3.86,2.51,2.48,1)
        post(iron,[-1.05,y+.21,z-2.34],[-1.05,y+3.81,z-2.34],.025)
        post(steel,[-1.85,y+3.526,z-2.34],[-.25,y+3.526,z-2.34],.012)
        for(let i=0;i<7;i++) {
          const x=-1.79+i*.235
          post(steel,[x,y+3.526,z-2.77],[x,y+3.526,z-2.02],.009)
        }
      }
      if(rng()<.64) icicles(0,y-.05,z+.244,w)
      return
    }

    // 낮은 맞배지붕은 경사 방향의 골과 반원 기와, 서까래와 눈이 같은 기울기를 쓴다.
    const tile=kind==='tile'
    const span=w+1.03, run=depth*.5+.656
    const pitch=tile?.355:.247
    const rise=run*pitch
    const ridge=z-depth*.5
    const front=ridge+run
    const c=tile?0x454344:pick([0x607e80,0x565f69,0x6a7876])
    const angle=Math.atan(pitch)
    const slant=Math.sqrt(run*run+rise*rise)
    solid(0x544538,0,y-.088,z-.035,w+.24,.198,.75)
    for(let i=0;i<8;i++){
      const f=(i+.5)/8
      solid(0x746b60,0,y+.01+f*rise,ridge,w-.034,rise/8+.012,2*run*(1-f))
    }
    for(const s of [-1,1]){
      const mid=ridge+run*.5*s
      solid(c,0,y+rise*.5,mid,span,.127,slant,s*angle)
      cap(0,y+rise*.5+.103,mid,span+.04,run+.06,1.19,s*pitch,tile?1:.58)
    }
    const u=Math.floor(span/.38)
    for(let i=-u;i<=u;i++){
      const x=i*.19
      const a=y+.077
      const r=tile?.062:.029
      rod('stone',c,[x,a,front+.008],[x,a+rise,ridge],r)
      if(tile){
        rod('stone',0x302c29,[x,a,front-.06],[x,a,front+.043],r+.014)
        rod('stone',0x625a4f,[x,a,front+.042],[x,a,front+.051],r-.012)
        rod('stone',0x413832,[x,a,front+.051],[x,a,front+.056],r*.46)
      }
      if(i%2===0){
        post(wood,[x,y-.117,front-.055],[x,y+.132,front-.8],.063)
      }
    }
    post(slate,[-span*.5,y+rise+.126,ridge],[span*.5,y+rise+.126,ridge],.113)
    cap(0,y+rise+.22,ridge,span,.243,1)
    solid(0x403731,0,y-.079,front-.024,span,.11,.077)
    post(0x564943,[-span*.5,y-.109,front+.022],[span*.5,y-.109,front+.022],.044)
    icicles(0,y-.11,front+.028,span)
    barrier(0,front-.352,span,.81,y+.206)
  }

  function fence(x1,x2,height,key,kind){
    const w=x2-x1
    if(w<=.012)return
    const x=(x1+x2)/2
    const top=height+ground(x)
    const c=key==='brick'?0xe1cec0:key==='block'?0xbcc2c3:0xd2cabc
    box(key,c,x,(top-.36)/2,-.112,w,top+.36,.227)
    solid(0x817969,x,ground(x)+.069,-.104,w,.286,.244)
    solid(0x5b5551,x,top+.048,-.09,w+.015,.092,.316)
    const rounded=kind==='tile'&&key!=='block'
    if(rounded){
      const n=Math.round(w/.19)
      for(let i=0;i<n;i++){
        const u=x1+(i+.5)*w/n
        rod('stone',0x5c5450,[u,top+.101,-.292],[u,top+.101,.112],.07)
        post(0x332728,[u,top+.101,.111],[u,top+.101,.118],.043)
      }
    }
    cap(x,top+(rounded?.153:.093),-.084,w+.038,rounded?.435:.362,1.75,0,rounded?.72:0)
    barrier(x,-.121,w,.283,top+.183,true)
  }

  function holiday(x,y,z,w,n){
    for(let i=0;i<=n;i++){
      const u=x+(i/n-.5)*w
      const h=y-.126*Math.abs(Math.sin(i/n*2*Math.PI))
      if(i<n) post(0x212b27,[u,h,z],[u+w/n,y-.126*Math.abs(Math.sin((i+1)/n*2*Math.PI)),z],.006)
      const light=addLight(u,h,z,.01,{outside:false,decoration:true})
      const color=new T.Color(5.4,2.26,.64)
      orb('bulb',color,u,h-.022,z,.022,.031,.022,light)
    }
  }

  function storefront(z,laundry){
    const w=6.59
    const color=laundry?0x223659:0xa03928
    const edge=z+.808
    solid(0x5c5855,0,.027,z+.638,w+.614,.287,1.31)
    solid(0x645e59,0,.184,z+.673,w+.514,.066,1.39)
    cap(0,.217,z+1.13,w+.534,.49,.65)
    if(!laundry){
      solid(0x493e34,-1.028,.24,z+1.037,.612,.066,.544)
      solid(0x342a23,-1.028,.28,z+1.037,.5,.024,.449)
    }
    windowSet(-1.99,1.356,z,2.34,1.683,{lit:true,shop:true})
    windowSet(1.923,1.356,z,2.381,1.683,{lit:true,shop:true})
    windowSet(-.048,1.238,z,1.109,1.923,{lit:true,shop:true})
    metal(steel,.26,1.119,z+.292,.038,.49,.043)
    metal(color,0,2.75,z+.137,w+.156,.674,.29)
    decal('glass',new T.Color(1.4,1.34,1.16),0,2.744,z+.286,4.31,.658,
      laundry?[0,1280,1024,256]:[0,1024,1024,236])
    for(const s of [-1,1]) metal(cream,s*2.607,2.731,z+.286,.747,.054,.013)
    solid(color,0,2.353,z+.41,w+.26,.068,.856,.245)
    cap(0,2.393,z+.409,w+.267,.845,1,.249)
    metal(color,0,2.174,edge,w+.26,.151,.037)
    solid(cream,0,2.145,edge+.022,w+.261,.019,.013)
    metal(iron,0,2.27,z+.521,w,.058,.094)
    box('bulb',new T.Color(2.5,2.78,2.91),0,2.228,z+.521,w-.489,.038,.055)
    barrier(0,z+.453,w+.26,.848,2.487)
    barrier(0,z+.078,w,.277,2.75,true)
    // 세로 돌출 간판은 골목 어느 방향에서든 읽히도록 앞뒤를 따로 배치한다.
    const x=-3.222
    const b=z+1.444
    for(const h of [2.756,3.704])metal(iron,x,h,z+.617,.07,.079,1.286)
    metal(color,x,3.221,b,.157,1.43,.751)
    cap(x,3.941,b,.19,.779,1.09)
    for(const s of [-1,1]){
      decal('glass',new T.Color(1.98,1.59,1.2),x+.081*s,3.221,b,.691,1.373,
        laundry?[1280,1024,256,512]:[1024,1024,256,512],null,s*Math.PI*.5)
    }
    holiday(0,2.106,edge+.012,6.64,36)
    if(!laundry){
      // 플라스틱 음료 상자
      for(let k=0;k<3;k++){
        const y=.367+k*.302, x=1.706
        solid(0x80301e,x,y,z+.584,.576,.291,.411)
        for(let i=-1;i<=1;i++)metal(0xad3e23,x,y+i*.114,z+.795,.587,.023,.024)
        for(let i=-3;i<=3;i++)metal(0xb24b29,x+i*.088,y,z+.795,.015,.282,.021)
        solid(0x422623,x,y+.068,z+.808,.146,.048,.013)
      }
    }
  }

  // 각 줄은 진행 순서대로 층수, 외장, 지붕, 담 높이, 대문 중심을 지정한다.
  const plan=[
    [[2,'wall','flat',1.45,-2.29],[1,'brick','slate',1.3,2.27]],
    [[2,'brick','flat',1.26,-2.1],[3,'wall','flat',0,2.76]],
    [[2,'brick','flat',0,2.86],[1,'wall','tile',1.24,-1.53]],
    [[2,'wall','shop',0,0],[3,'brick','flat',1.51,-1.37]],
    [[1,'wall','slate',1.36,-2.33],[2,'wall','flat',0,-2.67]],
    [[3,'brick','flat',0,2.73],[1,'brick','tile',1.34,1.89]],
    [[1,'wall','tile',1.26,-2.34],[2,'wall','flat',0,2.77]],
    [[3,'brick','flat',1.12,2.04],[2,'brick','laundry',0,0]],
    [[2,'wall','flat',0,-2.72],[1,'wall','slate',1.42,-2.15]],
    [[1,'brick','tile',1.17,-2.39],[3,'wall','flat',0,-2.64]],
    [[2,'brick','flat',0,2.76],[2,'brick','flat',1.28,2.32]],
    [[2,'wall','flat',1.07,2.11],[1,'wall','tile',1.32,-2.25]],
  ]
  const propSites=[[3.2,-1],[2.3,1],[24,1],[48,-1],[59,1],[9.5,1],[39,-1],...poles]
  function allowed(x,count){
    const margin=count*.24
    return !propSites.some(([distance,s])=>s===side && Math.abs(distance-(d-side*x*4/len))<
      margin+([9.5,39].includes(distance)?2.37:.97))
  }
  function building(row,index){
    const i=row*2+index
    const [levels,key,kind,height,gateX]=plan[row][index]
    side=index?1:-1
    d=-12+row*8
    const delta=cx(d-4)-cx(d+4)
    const middle=(cx(d-4)+cx(d+4))*.5
    len=Math.hypot(8,delta)*.5
    const heading=Math.atan2(-side*8,side*delta)
    origin(middle+side*2.48,grade(d),-d,heading,row)

    const shop=kind==='shop'||kind==='laundry'
    const roofKind=shop?'flat':kind
    const courtyard=height>0
    const tree=trees.some(([at,s])=>s===side&&Math.abs(at-d)<4)
    const z=shop?-1.42:courtyard?-(tree?1.53:1.029)-rng()*.285:-.14
    const w=7.37+rng()*.32
    const floor=shop?3.18:levels>1?2.94+rng()*.169:2.91+rng()*.267
    const top=levels*floor
    const wet=key==='brick'?pick([0xf0d3bd,0xf7f3dc,0xe5b6a7,0xbfb0a9]):pick([0xefeee8,0xbcc4c0,0xe1d8ca,0xe2e4dd])
    facade=key==='brick'?pick([0x9a8c82,0xb4a89b,0xc4b9ae]):pick([0x908578,0x85817a,0xb8ad90])
    box(key,wet,0,top*.5-.31,z-3.17,w,top+.62,6.34)
    // 1층의 걸레받이 및 양 옆의 부지 경계. 이웃 건물 사이의 틈으로 하늘이 보이지 않게 막는다.
    box('block',0x948c81,0,-.048,z-3.12,w+.014,.751,6.302)
    box('wall',0xb4aea5,0,1.728,z-6.44,w+4,4.632,1.297)
    for(const s of [-1,1]){
      box('wall',0x9f9689,(len-.106)*s,.553,-1.745,.2,1.813,3.487)
      if(courtyard) cap((len-.106)*s,1.457,-1.745,.212,3.484,1.12)
    }
    barrier(0,z-3.17,w,6.34,top)
    if(!courtyard&&!shop) barrier(0,z-.061,w,.25,top,true)
    roof(top,z,w,roofKind)
    if(shop) storefront(z,kind==='laundry')
    else if(courtyard){
      const m=d===4?'brick':pick(['brick','wall','block','block'])
      const gap=1.10
      fence(-len-.013,gateX-gap,height,m,kind)
      fence(gateX+gap,len+.013,height+.104,m,kind)
      gate(gateX,-.07,i,true)
      if(i%3===2) holiday(gateX,2.111+ground(gateX),.297,2.363,13)
      const a=gateX<0?2.23:-1.91
      if(allowed(a,3))planters(a,.233,3)
    } else {
      gate(gateX,z+.047,i,false)
      if(i%3===1) holiday(gateX,2.112+ground(gateX),z+.411,1.797,11)
      if(allowed(-gateX,2)) planters(-gateX,.215,2)
    }

    const stair=levels>=2&&!courtyard&&!shop
    const base=shop?1:0
    for(let k=base;k<levels;k++){
      const H=floor*k
      const half=k===0&&stair
      const frontWarm=d===4&&k===0
      if(k>0) {
        solid(facade,0,H+.012,z+.029,w+.022,.174,.106)
        solid(soot,0,H-.086,z+.046,w+.015,.027,.092)
        if(rng()<.56){
          solid(ivory,0,H+.117,z+.084,w+.116,.056,.21)
          cap(0,H+.144,z+.159,w+.127,.112,.41)
        }
      }
      const windows = half ? [[-Math.sign(gateX)*1.83,2.03],[Math.sign(gateX)*.581,1.62]]:
        (k>0&&i%4===1) ? [[-2.198,1.507],[0,1.47],[2.207,1.546]]:
        [[-1.716,rng()*1.008+1.424],[1.672,1.67+rng()*.79]]
      for(let j=0;j<windows.length;j++){
        const [u,width]=windows[j]
        const y=H+(courtyard&&k===0?1.911:1.697)
        const lit=frontWarm||rng()<(k===0?.70:.489)
        const glassHeight=half?1.044:1.15+rng()*.346
        windowSet(u,y,z,width,glassHeight,{
          lit,bars:k===0&&(i%4===0||i%7===0)&&!courtyard,
          tv:k===1&&j===0&&i%3===1,
        })
        if(half&&j===0){
          windowSet(u,.488,z,1.238,.326,{bars:true,basement:true,lit:rng()<.274})
        }
      }
      if(k>0&&k===levels-1&&levels>1&&rng()<.77) ac(i%2?1.49:-1.77,H+.525,z)
    }
    // 골목이 굽어 옆면이 드러나는 곳은 계단실 창과 외벽 배관도 보인다.
    for(const s of [-1,1]){
      const neighbor=plan[row-side*s]?.[index]
      const lower=neighbor?.[0]??0
      if(levels<=lower)continue
      const a=world(s*w*.5,0,z-3.17)
      origin(a.x,a.y,a.z,heading+s*Math.PI*.5,row)
      post(0x7c5946,[s*2.69,.46,.094],[s*2.69,top,.094],.041)
      for(let k=lower;k<levels;k++){
        const y=floor*(k+.506)
        solid(0x403632,-s*.42,y,.033,1.383,1.153,.095)
        decal('glass',(i+k)%3?new T.Color(.042,.061,.083):new T.Color(1.46,.82,.37),-s*.42,y,.093,1.24,1.034,windowUV((i+k)%4))
        metal(iron,-s*.42,y,.127,.049,1.053,.061)
        solid(ivory,-s*.42,y-.624,.15,1.567,.097,.323)
        cap(-s*.42,y-.576,.239,1.589,.195,.633)
        metal(iron,0,y-.922,.045,6.34,.055,.079)
      }
      origin(middle+side*2.48,grade(d),-d,heading,row)
    }
    if(!shop) pipes(-w*.5+.173,z,top,i%3!==1||d===4)
    else pipes(w*.5-.123,z,top,false)
    if(levels>1) {
      const edge=w*.5-.118
      post(0x594638,[edge,.221,z+.081],[edge,top-.134,z+.081],.034)
      for(let k=1;k<levels;k++){
        const y=k*floor+.221
        post(0x815139,[-w*.5+.09,y,z+.159],[edge,y,z+.159],.026)
        for(let j=-2;j<=2;j++)metal(iron,1.322*j,y,z+.084,.048,.103,.165)
      }
    }
  }
  for(let i=0;i<plan.length;i++){
    building(i,0)
    building(i,1)
  }

  const sync=finish()
  function update(dt,t){
    const eye=ctx.camera.position
    const day=ctx.state.daylight
    for(const light of lights){
      if(light.decoration){
        light.lit=ctx.settings.christmas?.89+.111*Math.sin(t*2+light.phase):.002
        continue
      }
      if(light.sensor){
        if(eye.distanceToSquared(light.pos)<7.42)light.expires=t+5.4
        light.lit=damp(light.lit,t<light.expires?1:.055,6.1,dt)
        continue
      }
      if(!light.shop&&light.expires<t){
        light.goal=light.goal>.1?.014:.73+.27*rng()
        light.expires=t+45+rng()*167
      }
      const brightness=light.goal*(light.shop?1:1-.36*clamp(day-1.3))
      light.lit=damp(light.lit,brightness,13,dt)
      if(light.tv!==undefined){
        light.tv=.27+.191*Math.sin(3.9*t+light.phase)+.081*Math.sin(11.72*t+light.phase*.42)
      }
    }
    sync()
  }
  return {ready,update}
}
