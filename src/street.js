import * as T from 'three'
import { road, grade, cx, poles, trees, random, clamp } from './world.js'

const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
const up = V(0,1,0), tau = Math.PI*2
const ink = 0x181b1e, steel = 0x89918e, snow = 0xeaf3ff, rubber = 0x13171b
const colors = new Map()
function rgb(hex) {
  if (!colors.has(hex)) colors.set(hex,new T.Color(hex))
  return colors.get(hex)
}

// One atlas for enamel plates, taped advertisements and street furniture.
function lettering() {
  const sheet=document.createElement('canvas')
  sheet.width=1024
  sheet.height=2048
  const c=sheet.getContext('2d')
  const rects={}
  const panel=(id,x,y,w,h,background,paint)=>{
    c.save()
    c.translate(x,y)
    c.fillStyle=background
    c.fillRect(0,0,w,h)
    c.beginPath()
    c.rect(0,0,w,h)
    c.clip()
    const text=(s,f,cy,col='#192531')=>{
      c.fillStyle=col
      c.font='bold '+f+'px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
      c.textBaseline='middle'
      c.textAlign='center'
      c.fillText(s,w/2,cy,w*.93)
    }
    paint(text)
    c.restore()
    rects[id]=[(x+2)/sheet.width,1-(y+h-2)/sheet.height,(w-4)/sheet.width,(h-4)/sheet.height]
  }
  panel('warning',0,0,1024,640,'#201f1d',()=>{
    for(let k=-512;k<1700;k+=256) {
      c.fillStyle='#e6ac2b'
      c.beginPath()
      c.moveTo(k,0)
      c.lineTo(k+123,0)
      c.lineTo(k-286,640)
      c.lineTo(k-409,640)
      c.fill()
    }
  })
  panel('taxi',0,640,1024,218,'#e3e6df',t=>t('38서  6824',190,121,'#11171b'))
  panel('sedan',0,858,1024,218,'#e7e6da',t=>t('172가 4035',190,118,'#19191b'))
  panel('road',0,1076,1024,280,'#175599',t=>{
    c.strokeStyle='white'; c.lineWidth=7; c.strokeRect(10,10,1004,260)
    t('←   성북로23길   →',117,104,'white')
    t('Seongbuk-ro 23-gil',66,211,'white')
  })
  panel('sand',0,1356,1024,240,'#d67419',t=>t('제 설 함',170,134,'#fff8dd'))
  panel('flyer',0,1596,340,452,'#dcd1b3',t=>{
    t('이 삿 짐',78,64,'#293a56')
    t('용달 • 원룸',55,144)
    t('포 장 이 사',54,214,'#922925')
    t('상담 환영',41,270)
    t('성북동 24시',43,325,'#273457')
    for(let k=24;k<335;k+=36) c.fillRect(k,351,2,99)
  })
  panel('notice',340,1596,340,452,'#d9dbe0',t=>{
    c.fillStyle='#af4242'; c.fillRect(0,0,340,92)
    t('주차 금지',62,56,'white')
    t('소방차 진입로',44,150)
    t('골목길 주차는',42,217)
    t('삼가 주세요',42,271)
    t('성북동 주민센터',33,383)
  })
  panel('id',680,1596,344,452,'#f2e9d5',t=>{
    c.fillStyle='#175186'; c.fillRect(0,0,344,91)
    t('전주 번호',53,54,'white')
    t('9075',110,165); t('J 822',106,281); t('성북  14  L  3',44,391)
  })
  const texture=new T.CanvasTexture(sheet)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return {texture,rects}
}

// Sub-centimetre detail at branch tips is baked into a pair of transparent
// cutouts. Crossed cards are attached to actual branch directions in 3D.
function shoots(pine) {
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=512
  const ctx=sheet.getContext('2d')
  const rand=random(pine?190:182)
  function line(x,y,u,v,r,col){
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.strokeStyle=col
    ctx.lineWidth=r
    ctx.stroke()
  }
  ctx.lineCap='round'
  function fork(x,y,angle,len,rad,generation) {
    const u=x+Math.sin(angle)*len, v=y-Math.cos(angle)*len
    const crust=Math.abs(Math.sin(angle))>.35&&rand()<.84
    line(x,y,u,v,rad,'#322623')
    if(crust&&rad>3.1)line(x,y-rad*.55,u,v-rad*.35,rad*.56,'#d6e3f8')
    if(generation>0) {
      for(let s of [-1,1]){
        const f=rand()*.48+.5
        const a=angle*.76+s*(.29+rand()*.77)
        fork(x+f*(u-x),y+f*(v-y),a,len*(.55+rand()*.26),rad*.72,generation-1)
      }
      fork(u,v,angle*.85+rand()*.63-.315,len*(.55+rand()*.28),rad*.72,generation-1)
    }else{
      ctx.fillStyle='#583922'
      ctx.fillRect(u-1,v-2.5,3.3,5)
    }
  }
  function tuft(x,y,a,len) {
    const u=x+Math.sin(a)*len,v=y-Math.cos(a)*len
    line(x,y,u,v,3.9,'#51473a')
    for(let j=0;j<118;j++){
      const s=rand()<.5?-1:1, f=rand()
      const startX=x+f*(u-x),startY=y+f*(v-y)
      const turn=a+s*(.12+rand()*1.37), r=rand()*39+9
      const tipX=startX+Math.sin(turn)*r,tipY=startY-Math.cos(turn)*r
      line(startX,startY,tipX,tipY,1.9+rand()*1.9,['#182a22','#324639','#395640','#1a3725'][j%4])
      if(rand()<.07)line(startX,startY-4,tipX,tipY-4,3,'#9daeb1')
    }
  }
  if(!pine)fork(256,505,0,150,10,4)
  else {
    for(let i=0;i<8;i++){
      const a=(i-3.5)*.214
      const len=163+Math.cos(a*2)*127+rand()*84
      const u=256+Math.sin(a)*len, v=482-Math.cos(a)*len
      line(256,482,u,v,7,'#2c241c')
      for(let j=0;j<8;j++){
        const f=.22+j*.105
        tuft(256+(u-256)*f,482+(v-482)*f,a+(j%2?-1:1)*(.43+rand()*.62),rand()*59+63)
      }
    }
  }
  const texture=new T.CanvasTexture(sheet)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=2
  return texture
}

function surfaces(ctx) {
  const atlas=lettering()
  const solid=(opts={})=>new T.MeshStandardMaterial({vertexColors:true,roughness:.86,...opts})
  const clock={value:0},wind={value:0}
  const mats={
    body:solid(), metal:solid({roughness:.41,metalness:.47}),
    glass:solid({roughness:.17,metalness:.37}),
    windows:solid({roughness:.18,metalness:.48}), paint:solid({roughness:.33,metalness:.64}),
    tag:solid({map:atlas.texture,roughness:.69,polygonOffset:true,polygonOffsetFactor:-1}),
    twigs:solid({map:shoots(false),alphaTest:.28,side:T.DoubleSide}),
    needles:solid({map:shoots(true),alphaTest:.47,side:T.DoubleSide}),
    wire:solid(), snow:solid({roughness:.93}),
    lamp:new T.MeshBasicMaterial({color:new T.Color(18,9,3)}),
    head:new T.MeshBasicMaterial({color:new T.Color(14,14,13)}),
    tail:new T.MeshBasicMaterial({color:new T.Color(3.7,.13,.04)}),
    festive:new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(9,7,5)})
  }
  // Wheel rotation follows distance rather than elapsed time. Transform
  // normals along with the hubs so reflected glints travel with the spokes.
  const spin={value:0}
  mats.rolling=solid({roughness:.35,metalness:.57})
  mats.rolling.onBeforeCompile=shader=>{
    shader.uniforms.spin=spin
    shader.vertexShader='uniform float spin;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        mat2 roll=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
        objectNormal.yz=roll*objectNormal.yz;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 axle=vec2(.352,position.z>0.?1.412:-1.42);
        transformed.yz=axle+roll*(transformed.yz-axle);`)
  }
  // Snow surfaces grow in world metres, independently of each object's dimensions.
  for (const key of ['snow','wire','body','twigs','needles']) {
    const mat=mats[key]
    mat.customProgramCacheKey=()=> 'street-'+key
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{uStreetTime:clock,uStreetWind:wind,uStreetSnow:ctx.snow})
      shader.vertexShader='uniform float uStreetTime, uStreetWind, uStreetSnow; attribute vec2 cover; varying vec3 vDetail;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += cover.x*clamp(uStreetSnow-.055,-.052,.042);
         transformed.x += cover.y*(sin(uStreetTime*1.42+position.z*.33)+.23*cos(2.23*uStreetTime))*uStreetWind;
         vDetail = transformed;`)
      shader.fragmentShader='varying vec3 vDetail;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec3 p = fract(floor(vDetail*vec3(178.,65.,178.)) * .1031);
         p += dot(p,p.yzx+33.33);
         float grain = fract((p.x+p.y)*p.z)-.5;
         diffuseColor.rgb *= 1.+grain*${key==='body'?'.185':'.045'};`)
    }
  }
  // Shallow reflections of the surroundings in dark automobile glass. Low
  // frequency sky colour follows time of day, high frequencies come from
  // lamp/room reflections and the directional environment probe.
  const sky={value:1}
  for(const key of ['windows','paint']) {
    const mat=mats[key]
    mat.customProgramCacheKey=()=> 'coachwork-'+key
    mat.onBeforeCompile=shader=>{
      shader.uniforms.uStreetSky=sky
      shader.vertexShader='varying vec3 vCoach;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n vCoach = position;')
      shader.fragmentShader='uniform float uStreetSky; varying vec3 vCoach;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec3 ref = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
         float grazing = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
         float az = atan(ref.x,ref.z);
         float roofHeight = .42+.23*cos(az*5.)+.1*sin(az*11.);
         float skyWeight = smoothstep(roofHeight-.026,roofHeight+.025,ref.y);
         vec3 reflectedSky = mix(vec3(.012,.018,.03),vec3(.081,.115,.167),skyWeight);
         float windows = smoothstep(.53,.69,cos(az*18.))*(1.-smoothstep(.083,.126,abs(ref.y-.19)));
         float frames = smoothstep(.07,.24,abs(sin(az*38.)));
         vec3 reflections = reflectedSky*uStreetSky+vec3(.175,.076,.021)*windows*frames;
         vec3 q = fract(floor(vCoach*348.)*.1031);
         q += dot(q,q.yzx+33.33);
         float fleck = fract((q.x+q.y)*q.z);
         ${key==='windows'?`
         outgoingLight += reflections*(.38+.7*grazing);
         float frost = (1.-smoothstep(.87,.97,vCoach.y))*.075;
         outgoingLight += vec3(.53,.7,.85)*frost*fleck;
         `:`
         float salt = (1.-smoothstep(.27,.65,vCoach.y))*.24*fleck;
         outgoingLight = mix(outgoingLight, vec3(.234,.212,.187)*uStreetSky,salt);
         outgoingLight += reflections*(.085+.31*grazing);
         `}
         #include <opaque_fragment>`)
    }
  }
  return {mats,clock,wind,sky,spin,rects:atlas.rects}
}

// Gather primitives into indexed buffers, split by surface and street section for culling.
function painter(surf) {
  const bins=new Map(), geo=new Map()
  surf.rects.shoot=[0,0,1,1]
  const cube=new T.BoxGeometry(), plane=new T.PlaneGeometry()
  const bulb=new T.SphereGeometry(1,10,7), berry=new T.SphereGeometry(1,6,4)
  const matrix=new T.Matrix4(), q=new T.Quaternion(), norm=new T.Matrix3(), p=V(), n=V()
  function append(g,center,scale,color,key='body',rotation=null,uvId=null,lift=0,sway=0) {
    let b=bins.get(key)
    if(!b) {
      b={pos:[],normal:[],col:[],idx:[],uv:[],cover:[]}
      bins.set(key,b)
    }
    if(rotation?.isQuaternion) q.copy(rotation)
    else if(rotation) q.setFromEuler(new T.Euler(...rotation))
    else q.identity()
    matrix.compose(center,q,scale)
    norm.getNormalMatrix(matrix)
    const base=b.pos.length/3
    const a=g.attributes, c=rgb(color), rect=surf.rects[uvId]
    const deform=key==='body'||key==='snow'||key==='wire'||uvId==='shoot'
    for(let i=0;i<a.position.count;i++) {
      p.fromBufferAttribute(a.position,i).applyMatrix4(matrix)
      n.fromBufferAttribute(a.normal,i).applyMatrix3(norm)
      b.pos.push(p.x,p.y,p.z); b.normal.push(n.x,n.y,n.z); b.col.push(c.r,c.g,c.b)
      if(rect) b.uv.push(rect[0]+a.uv.getX(i)*rect[2],rect[1]+a.uv.getY(i)*rect[3])
      if(deform) b.cover.push(lift*(.52+.48*n.y),sway)
    }
    if(g.index) for(const i of g.index.array) b.idx.push(base+i)
    else for(let i=0;i<a.position.count;i++) b.idx.push(base+i)
  }
  function flush(parent,name) {
    const group=new T.Group()
    group.name=name
    for (const [key,b] of bins) {
      const g=new T.BufferGeometry()
      g.setIndex(b.idx)
      g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3))
      g.setAttribute('normal',new T.Float32BufferAttribute(b.normal,3))
      g.setAttribute('color',new T.Float32BufferAttribute(b.col,3))
      if(b.uv.length) g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2))
      if(b.cover.length) g.setAttribute('cover',new T.Float32BufferAttribute(b.cover,2))
      const m=new T.Mesh(g,surf.mats[key])
      m.castShadow=['body','metal','snow','windows','paint'].includes(key)
      m.receiveShadow=!m.material.isMeshBasicMaterial
      group.add(m)
    }
    bins.clear()
    parent.add(group)
    return group
  }
  const box=(a,s,c,k='body',rot)=>append(cube,a,s,c,k,rot,null,k==='snow'?.67:0)
  const ell=(a,s,c,k='body',rot,low=false,lift=.66)=>append(low?berry:bulb,a,s,c,k,rot,null,k==='snow'?lift:0)
  const tag=(id,a,w,h,rot)=>append(plane,a,V(w,h,1),0xffffff,'tag',rot,id)
  const ring=(a,r,thick,c,k,rot,count=22)=>{
    const id=[r,thick,count].join('/')
    if(!geo.has(id)) geo.set(id,new T.TorusGeometry(r,thick,6,count))
    append(geo.get(id),a,V(1,1,1),c,k,rot)
  }
  const axis=V(),mid=V(),turn=new T.Quaternion()
  function bar(a,b,r,c,k='body',end=1,segs=8,sway=0) {
    const id=segs+':'+end
    // The tiny branches are open-ended to save triangles.
    if(!geo.has(id)) geo.set(id,new T.CylinderGeometry(end,1,1,segs,1,segs<=5))
    axis.subVectors(b,a)
    const len=axis.length()
    if(len<.0001)return
    turn.setFromUnitVectors(up,axis.normalize())
    append(geo.get(id),mid.lerpVectors(a,b,.5),V(r,len,r),c,k,turn,null,k==='snow'?Math.min(.56,r*6):0,sway)
  }
  const leafFrame=new T.Quaternion(), orientation=new T.Quaternion(), cardCenter=V()
  const shoots=(p,dir,size,roll,pine)=>{
    cardCenter.copy(p).addScaledVector(dir,size*.395)
    leafFrame.setFromUnitVectors(up,dir).multiply(orientation.setFromAxisAngle(up,roll))
    append(plane,cardCenter,V(size,size,1),0xffffff,pine?'needles':'twigs',leafFrame,'shoot',0,pine?.011:.019)
  }
  return {append,flush,bar,box,ell,ring,tag,shoots}
}

function pole(b,ctx,d,side,i) {
  const base=road(d,side,2.12)
  const at=(x,y,z=0)=>base.clone().add(V(-side*x,y,z))
  const {bar,box,ell,ring,tag,append}=b
  const metal=0x717a7c
  ctx.obstacles.push({x:base.x,z:base.z,r:.22})
  bar(at(0,-.18),at(0,10.28),.185,0x968f84,'body',.59,18)
  bar(at(0,.06),at(0,.48),.21,0x68665d,'body',.94,18)
  // A wrap-around safety stripe follows the taper of the concrete.
  append(new T.CylinderGeometry(.18,.19,1.06,24,1,true),at(0,1.01),V(1,1,1),0xdddad0,'tag',[0,-1.9*side,0],'warning')
  for(const h of [.48,1.56,1.98,2.69,3.47,4.05,4.27,5.16,5.78,6.45,7.02,7.54,8.12,9.67]) {
    const r=.194-h*.007
    bar(at(0,h),at(0,h+.041),r,metal,'metal',1,12)
    if(h>2)bar(at(0,h),at(0,h,.29*(h%1>.45?-1:1)),.014,ink)
  }
  for(let j=0;j<3;j++) {
    const ang=-side*1.07+j*.88*side
    append(new T.CylinderGeometry(.19,.196,j===2?.27:.39,14,1,true,-.75,1.50),
        at(0,[1.67,1.14,2.23][j]),V(1,1,1),0xffffff,'tag',[0,ang,0],j===2?'id':(i+j)%2?'notice':'flyer')
  }
  box(at(.205,3.08),V(.20,.58,.39),0x858376,'metal')
  box(at(.21,3.38),V(.22,.054,.42),snow,'snow')
  for(const z of [-.07,.015,.08]) bar(at(.176,2.84,z),at(.144,4.17,z),.012,ink)
  // Curved support carrying an oblong sodium-vapour luminaire.
  bar(at(.02,4.24),at(.65,4.97),.038,steel,'metal')
  bar(at(.02,4.64),at(.77,4.98),.046,steel,'metal')
  bar(at(.23,4.77),at(.8,5.02),.023,snow,'snow')
  ell(at(.95,4.967),V(.422,.115,.212),0x455058,'metal')
  ell(at(.95,5.033),V(.41,.087,.20),snow,'snow')
  ell(at(.95,4.89),V(.343,.079,.163),0xffffff,'lamp')
  bar(at(.08,5.78),at(.47,5.78),.043,metal,'metal')
  box(at(.47,5.78),V(.25,.11,.79),0x34383a)
  box(at(.47,5.85),V(.26,.041,.8),snow,'snow')
  for(let k=0;k<3;k++) {
    ring(at(.32+k*.018,5.43),.282+k*.014,.019,ink,'wire',[0,1.57,.14*k])
    ring(at(.36,6.12,k*.018),.194+k*.008,.014,ink,'wire',null)
  }
  box(at(0,9.71),V(2.4,.11,.116),metal,'metal')
  box(at(0,9.78),V(2.41,.052,.116),snow,'snow')
  for(const x of [-.96,0,.96]) {
    bar(at(x,9.7),at(x,10.18),.032,ink)
    for (let j=0;j<4;j++)bar(at(x,9.92+j*.056),at(x,9.948+j*.056),.083,0x738278,'metal',.78)
    ell(at(x,10.13),V(.09,.051,.088),snow,'snow',null,true)
  }
  if(i%2===1) {
    for(const sign of [-1,1]) {
      const z=.51*sign
      bar(at(.04,7.28,z),at(.04,8.16,z),.295,0x788683,'metal',1,16)
      for(const h of [7.32,7.41,8.02,8.14])bar(at(.04,h,z),at(.04,h+.037,z),.321,0x455254,'metal',1,16)
      ell(at(.04,8.18,z),V(.33,.078,.33),snow,'snow')
      box(at(0,7.25,z*.8),V(.153,.114,1.1),0x343535,'metal')
      for (let j=-1;j<=1;j+=2) {
        bar(at(j*.11,8.2,z),at(j*.11,8.48,z),.051,ink)
        bar(at(j*.11,8.45,z),at(j*.94,10.1),.011,ink,'wire',1,5)
      }
    }
  }
  if(i===1||i===5) {
    box(at(.68,3.89),V(1.17,.327,.045),0x1b4460)
    box(at(.68,4.062),V(1.18,.044,.071),snow,'snow')
    for(let s of [-1,1])tag('road',at(.68,3.89,s*.026),1.152,.318,[0,s===1?0:Math.PI,0])
  }
  if(i===poles.length-1)return
  const [next,other]=poles[i+1]
  const end=road(next,other,2.12)
  function cable(a,c,r,sag,white=false,count=17) {
    let prev=a
    for(let j=1;j<=count;j++) {
      const f=j/count
      let now=a.clone().lerp(c,f)
      now.y-=sag*(4*f*(1-f))
      bar(prev,now,r,0x15181d,'wire',1,4,.035*Math.sin(Math.PI*f))
      if(white)bar(prev.clone().add(V(0,r,0)),now.clone().add(V(0,r,0)),r*.72,snow,'snow',1,4,.035*Math.sin(Math.PI*f))
      prev=now
    }
  }
  for(let k=-1;k<=1;k++)cable(at(k*.96,10.13),end.clone().add(V(k*.96*-side,10.13,0)),.013,.51+.05*k)
  for(let j=0;j<7;j++) {
    const h=[5.79,5.71,5.87,6.44,6.52,7.07,7.5][j]
    cable(at(.43,h,.1*(j-2)),end.clone().add(V(-other*.43,h,.13*(j-2))),j<2?.032:.016,[.48,.51,.46,.85,.92,.69,.8][j],j===0)
  }
  for(let j=0;j<6;j++) {
    const s=j%2===1?side:-side
    // Match the service drop to a real building section, even at a low tiled roof.
    const e=road(d-4+j*1.6,s,4.38)
    let section=null
    for(const r of ctx.roofs) {
      if(r.hx<3.2||r.hx>3.45||s*(r.x-cx(-r.z))<0)continue
      if(!section||Math.abs(r.z-e.z)<Math.abs(section.z-e.z))section=r
    }
    e.y+=4.06+j%3*.78
    if(section) {
      e.x=section.x-1.88*s
      e.z=section.z
      e.y=Math.min(e.y,section.y-.82)
    }
    cable(at(.36,5.84+j*.052),e,.013,.316+.082*(j%3),false,10)
  }
}

// Forks have a preference for open sky over the road. Snow forms ridges only on
// the top sides of sufficiently shallow branches, tapering out towards the tip.
function tree(b,ctx,d,side,i,drops) {
  const rnd=random(1954+i*8267), detail=random(30+i*126)
  const base=road(d,side,i===0?3.21:2.86)
  const {bar,ell}=b
  const pine=[1,4,7,9].includes(i)
  const height=(pine?6.65:5.6)+rnd()*1.28
  const bark=[0x382a23,0x413127,0x332926,0x3a312c][i%4]
  function grow(a,end,r,tip,wind=0) {
    const dir=end.clone().sub(a).normalize()
    bar(a.clone().addScaledVector(dir,-.42*r),end.clone().addScaledVector(dir,.34*r),r,bark,'body',tip,r>.065?8:5,wind)
    if(Math.abs(dir.y)<.89&&r>.011&&rnd()>.08) {
      const normal=up.clone().addScaledVector(dir,-dir.y).normalize()
      const cap=Math.min(.068,r*1.09)
      const A=a.clone().addScaledVector(normal,r*.89)
      const B=end.clone().addScaledVector(normal,r*tip*.98)
      bar(A,B,cap,snow,'snow',.7,5,wind)
      if(r>.043) {
        for(let j=0;j<3;j++){
          const k=1.06+detail()*.43
          const lump=A.clone().lerp(B,.32*j+detail()*.28)
          ell(lump,V(cap*k,cap*(.91+detail()*.41),cap*k),snow,'snow',null,true,.29)
        }
      }
      if(cap>.026) {
        const mid=A.clone().lerp(B,rnd())
        if(Math.abs(mid.x-cx(-mid.z))<2.3)drops.push(mid)
        ell(mid,V(cap*1.43,cap*1.19,cap*1.33),snow,'snow',null,true,.27)
      }
    }
  }
  const root=base.clone().add(V(0,-.08,0))
  let trunk=root
  const N=pine?10:6
  const tilt=rnd()*.19-.095
  const leafScale=ctx.settings.quality>0?1:0
  function bough(pos,dir,len,r,generations) {
    const mid=pos.clone().addScaledVector(dir,len*.59)
    mid.add(V((rnd()-.5)*len*.18,(rnd()-.5)*len*.21,(rnd()-.5)*len*.16))
    const end=pos.clone().addScaledVector(dir,len)
    const sway=.015*Math.max(0,1-r/.048)
    grow(pos,mid,r,.81,sway)
    grow(mid,end,r*.81,.71,sway)
    if(generations>0) {
      const phi=rnd()*tau
      for(let j=0;j<2;j++) {
        const angle=phi+j*2.68
        const v=dir.clone().add(V(Math.cos(angle)*.72,.08+rnd()*.58,Math.sin(angle)*.72))
        if(v.x*side>.21&&Math.abs(end.x-cx(-end.z))>2.38) v.x*=-.5
        v.normalize()
        bough(j===0?mid:end,v,len*(.55+rnd()*.25),r*.57,generations-1)
      }
    }else if(rnd()<.115&&i%3!==0){
      const fruit=end.clone().add(V(0,-.051,0))
      ell(fruit,V(.041,.035,.041),0xc75918,'body',null,true)
      ell(end,V(.036,.018,.037),snow,'snow',null,true,.18)
    }
    if(generations===0) {
      const n=2+Math.floor(detail()*3)
      for(let j=0;j<n;j++) {
        const a=detail()*tau
        const v=dir.clone().add(V(Math.cos(a)*.82,.13+detail()*.59,Math.sin(a)*.82)).normalize()
        const at=j%2===0?end:mid
        const tip=at.clone().addScaledVector(v,.12+detail()*.31)
        bar(at,tip,Math.max(.004,r*.38),bark,'body',.61,4,sway)
        const roll=detail()*tau
        const size=.35+detail()*.59
        b.shoots(tip,v,size,roll,false)
        if(j===0)b.shoots(tip,v,size*.889,roll+1.53,false)
      }
    }
    if(generations===1&&rnd()<.49)ell(end,V(.018,.018,.018),0xffcf8f,'festive',null,true)
  }
  for(let j=1;j<=N;j++) {
    const f=j/N
    const top=base.clone().add(V(-side*(.11+f*.49+rnd()*.113),f*height,f*height*tilt+rnd()*.12))
    const r=.112*(1.13-(j-1)/N)
    grow(trunk,top,r,.78)
    trunk=top
    if(f<.30)continue
    if(!pine) {
      const theta=rnd()*tau
      for(let k=0;k<2;k++){
        const a=theta+k*2.74
        const length=.97+rnd()*.84-.44*f
        const dir=V(-side*(.29+.69*Math.cos(a)),.18+rnd()*.64,Math.sin(a)*1.18).normalize()
        if(j===N && k===0)dir.copy(up)
        bough(trunk,dir,length,r*.643,j===N?2:2+leafScale)
      }
    }else{
      const phi=rnd()*tau
      for(let k=0;k<4;k++){
        const a=phi+k*tau/4
        const dir=V(-side*Math.cos(a),.16+rnd()*.47,Math.sin(a))
        const len=(.265+1.98*(1-f))*(.83+rnd()*.42)
        const end=trunk.clone().addScaledVector(dir,len)
        grow(trunk,end,r*.58,.22)
        // Layered clusters are irregular, horizontal and much wider than tall.
        const n=3+leafScale
        for(let m=0;m<n;m++) {
          const bud=end.clone().lerp(trunk,m*.144)
          const R=(.36+rnd()*.2)*(.53+.78*(1-f))
          bud.x+=(rnd()-.5)*R*1.75
          bud.y+=(rnd()-.5)*R*.64
          bud.z+=(rnd()-.5)*R*1.53
          const rot=[rnd()*.4-.2,a,.22*rnd()-.11]
          ell(bud,V(R*.69,R*.38,R*.95),m%2?0x122d25:0x203b2d,'body',rot,true)
          const cap=bud.clone().add(V(0,R*.255,0))
          ell(cap,V(R*.70,R*.343,R*.872),snow,'snow',rot,true)
          for (let j=0;j<4+leafScale*2;j++){
            const a=j*1.52+detail()*.95
            const v=V(Math.sin(a),detail()*.8-.45,Math.cos(a)).normalize()
            const tip=bud.clone().addScaledVector(v,.31*R)
            b.shoots(tip,v,R*(.81+detail()*.85),detail()*tau,true)
            if(j<2)ell(cap.clone().addScaledVector(v,R*.6),V(R*.57,R*(.111+detail()*.16),R*.32),snow,'snow',rot,true)
          }
          if(m===0){
            drops.push(bud)
            ell(bud.clone().add(V(-side*R*.89,-R*.28,0)),V(.027,.026,.026),0xffbe66,'festive',null,true)
          }
          for(let k=0;k<leafScale+1;k++){
            const delta=V((rnd()-.5)*R*1.9,-R*.47,(rnd()-.5)*R*2.1)
            const tip=bud.clone().add(delta)
            bar(bud,tip,R*.24,0x213624,'body',.15,4,.008)
          }
        }
      }
    }
  }
}

function fallingSnow(ctx,sources) {
  const count=28
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(.041,0),new T.MeshStandardMaterial({color:snow,roughness:.93}),count)
  mesh.frustumCulled=false
  mesh.name='가지에서 떨어지는 눈'
  mesh.count=0
  ctx.scene.add(mesh)
  const v=V(),mat=new T.Matrix4(),origin=V()
  const seeds=Array.from({length:count},()=>({dx:Math.random()-.5,dy:Math.random()*.4,dz:Math.random()-.5,r:Math.random()**2+.16}))
  let next=4.1,age=20
  return (dt,t)=>{
    if(t>next) {
      next=t+5+Math.random()*13/(1+ctx.state.gust)
      const range=sources.filter(p=>p.distanceToSquared(ctx.camera.position)<155)
      if(range.length&&ctx.snow.value>.015) {
        origin.copy(range[Math.floor(Math.random()*range.length)])
        age=0
      }
    }
    if(age>2.5) return
    age+=dt
    let j=0
    for(const s of seeds){
      v.copy(origin)
      v.x+=(s.dx+ctx.state.wind.x*.092)*age
      v.z+=(s.dz+ctx.state.wind.y*.092)*age
      v.y-=age*age*(2.9+s.r)+age*s.dy
      if(v.y<grade(-v.z)+.064) continue
      mat.makeScale(s.r,s.r*.85,s.r)
      mat.setPosition(v)
      mesh.setMatrixAt(j++,mat)
    }
    if(mesh.count>0&&j===0)ctx.onSnowDrop?.(v)
    mesh.count=j
    mesh.instanceMatrix.needsUpdate=true
  }
}

// Interpolate the long curved surfaces of the sedan through transverse stations.
// Duplicate the cap rim so the nose and tail do not alter the side normals.
function loft(b,stations,section,color,key='body',lift=0) {
  const g=new T.BufferGeometry(), pos=[], idx=[]
  const profiles=stations.map(section)
  const n=profiles[0].length
  function addRow(i) {
    for(const [x,y] of profiles[i])pos.push(x,y,stations[i][0])
  }
  for(let i=0;i<stations.length;i++){
    addRow(i)
    if(i===0)continue
    for(let j=0;j<n;j++){
      const a=(i-1)*n+j, c=(i-1)*n+(j+1)%n
      idx.push(a,a+n,c,c,a+n,c+n)
    }
  }
  for(const i of [0,stations.length-1]){
    const base=pos.length/3
    addRow(i)
    for(let j=1;j<n-1;j++) {
      if(i===0)idx.push(base,base+j,base+j+1)
      else idx.push(base,base+j+1,base+j)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  b.append(g,V(),V(1,1,1),color,key,null,null,lift)
}

// A snow sheet follows the bonnet or windscreen profile. At the outer edge the
// surface rolls down into the metal, creating a soft lip instead of a flat cut.
function snowSheet(b,rows,thickness,weight=1) {
  const g=new T.BufferGeometry(), p=[], tri=[]
  const nx=36, nz=32
  for(let j=0;j<=nz;j++) {
    const t=j/nz
    const k=Math.min(rows.length-2,Math.floor(t*(rows.length-1)))
    const [z,w,h]=rows[k].map((v,i)=>v+(rows[k+1][i]-v)*(t*(rows.length-1)-k))
    for(let i=0;i<=nx;i++){
      const u=i*2/nx-1
      const relief=Math.sin(i*.76+z*5)*.0037+Math.sin(u*4+t*12)*.008+Math.sin(i*2.45+j*.79)*.0023
      const edge=1-Math.min(1,Math.min(j,nz-j,i,nx-i)*.5)
      const x=(w+relief)*u*(1-.022*edge**2)
      const slip=z>.42&&h>.89&&h<1.38?clamp((z-.42)*1.88):0
      const shear=slip*Math.exp(-((u*.83+.3)**2)*2.93)
      const y=h+.018-.046*u**4+thickness*(1-edge**3*1.68)-.087*shear+relief
      p.push(x,y,z+relief*.43)
      if(i>0&&j>0){
        const a=j*(nx+1)+i
        tri.push(a-nx-2,a-1,a,a,a-nx-1,a-nx-2)
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(tri)
  g.computeVertexNormals()
  b.append(g,V(),V(1,1,1),snow,'snow',null,null,weight)
}

function sedan(b,ctx,d,side,paint,active) {
  const {box,bar,ell,ring,tag}=b
  const alloy=0xc8c7c1
  const windowTint=0x1a2934
  const wheel=active?'rolling':'metal'
  const profile=[
    [-2.218,.707,.86,.39],[-2.187,.782,.924,.301],[-2.05,.855,.971,.25],
    [-1.59,.9,.96,.217],[-1.23,.896,.928,.21],[-.33,.881,.916,.203],
    [.54,.876,.884,.207],[1.28,.898,.86,.206],[1.69,.89,.835,.221],
    [1.99,.85,.79,.249],[2.142,.785,.731,.264],[2.213,.61,.69,.303]
  ]
  loft(b,profile,([z,w,h,low])=>[
    [-w+.064,low],[-w+.012,low+.071],[-w,.58],[-w,h-.123],[-w+.015,h-.064],
    [-w*.79,h-.018],[-w*.54,h],[0,h+.018],[w*.54,h],[w*.79,h-.018],[w-.015,h-.064],
    [w,h-.123],[w,.58],[w-.012,low+.071],[w-.064,low]
  ],paint,'paint')
  const cabin=[
    [-1.61,.724,.94,.98],[-1.39,.746,.93,1.116],[-.964,.696,.924,1.382],
    [-.78,.679,.917,1.441],[-.356,.662,.904,1.483],[.075,.645,.893,1.463],
    [.251,.654,.883,1.406],[.669,.706,.868,1.153],[1.044,.772,.845,.89]
  ]
  loft(b,cabin,([z,w,low,h])=>[
    [-.814,low-.047],[-.82,low],[-w-.023,h-.04],[-w,h-.011],[-w*.7,h],
    [0,h+.018],[w*.7,h],[w,h-.011],[w+.023,h-.04],[.82,low],[.814,low-.047]
  ],windowTint,'windows')
  ell(V(0,1.439,-.298),V(.689,.066,.655),paint,'metal')
  if(!active){
    snowSheet(b,profile.slice(6,-1).map(([z,w,h])=>[z,.971*w,h]),.074,.83)
    snowSheet(b,[
      [-1.603,.694,.973],[-1.394,.735,1.113],[-.955,.711,1.38],[-.778,.692,1.439],
      [-.356,.674,1.482],[.09,.67,1.461],[.259,.664,1.407],[.673,.707,1.151],[1.042,.74,.892]
    ],.061,.66)
    snowSheet(b,profile.slice(0,5).map(([z,w,h])=>[z,.96*w,h]),.065,.82)
    const rand=random(492+d*4)
    for(let n=0;n<21;n++) {
      const s=n%2?-1:1
      const z=.365+rand()*.64
      const h=1.407-(z-.251)*.639
      ell(V((.609+z*.097+rand()*.017)*s,h+.021,z),V(.038+rand()*.024,.025,.071+rand()*.034),snow,'snow',[.57,0,0],true,.45)
    }
  } else {
    ell(V(0,1.492,-.299),V(.68,.037,.692),snow,'snow',null,false,.21)
  }
  ell(V(0,.921,1.062),V(.755,.064,.118),snow,'snow')
  for(const s of [-1,1]){
    // Rain channels, window frame, B-pillar, door joints and handles.
    for(let i=1;i<cabin.length;i++){
      const [za,wa,la,ha]=cabin[i-1], [zb,wb,lb,hb]=cabin[i]
      bar(V(s*(wa+.015),ha-.014,za),V(s*(wb+.015),hb-.014,zb),.033,paint,'metal')
      bar(V(s*.825,la,za),V(s*.825,lb,zb),.012,alloy,'metal')
    }
    bar(V(.827*s,.906,-.225),V(.684*s,1.458,-.213),.043,0x11151b,'body')
    bar(V(.835*s,.912,-.257),V(.694*s,1.449,-.245),.007,steel,'metal')
    bar(V(.81*s,.933,-1.36),V(.708*s,1.359,-.953),.057,paint,'metal')
    for(const z of [-1.155,-.202,1.044]) {
      const x=s*(z===-.202?.884:.896)
      bar(V(x*.995,.283,z),V(x,.589,z),.006,ink)
      bar(V(x,.589,z),V(x,.798,z),.006,ink)
    }
    for(const z of [-.973,.046]){
      ell(V(s*(z<0?.897:.884),.775,z),V(.021,.024,.104),alloy,'metal')
      if(!active)ell(V(s*(z<0?.897:.884),.80,z),V(.028,.016,.102),snow,'snow',null,true,.16)
    }
    bar(V(s*.865,.298,-1.91),V(s*.866,.286,1.88),.015,ink)
    bar(V(.84*s,.907,.731),V(.965*s,.978,.732),.034,ink)
    ell(V(.986*s,.987,.71),V(.14,.079,.079),paint,'metal')
    ell(V(.986*s,.992,.658),V(.119,.067,.035),steel,'glass')
    ell(V(.986*s,1.054,.704),V(.143,.034,.081),snow,'snow',null,false,.42)
    bar(V(.12*s,.963,.912),V(.644*s,1.012,.802),.016,ink)
    bar(V(.1*s,.968,.91),V(.664*s,.983,.876),.012,rubber)
    bar(V(.14*s,.982,.915),V(.65*s,.998,.883),.011,snow,'snow')
    // Tyres sit just proud of a recessed well and the painted fender lip.
    for(const z of [-1.42,1.412]){
      const hub=V(.823*s,.352,z)
      bar(V(.691*s,.369,z),V(.91*s,.369,z),.382,0x101114,'body',1,25)
      bar(V(.746*s,.352,z),V(.943*s,.352,z),.335,rubber,'body',1,25)
      ring(hub.clone().add(V(.105*s,0,0)),.278,.055,rubber,'body',[0,Math.PI/2,0],25)
      bar(V(.939*s,.352,z),V(.947*s,.352,z),.204,0x353537,'metal',1,18)
      ring(hub.clone().add(V(.126*s,0,0)),.205,.018,alloy,'metal',[0,Math.PI/2,0])
      for(let j=0;j<5;j++){
        const a=tau*j/5
        const spoke=V(.972*s,.352+.057*Math.sin(a),z+.057*Math.cos(a))
        for(const t of [-.145,.145]){
          const tip=V(.952*s,.352+.208*Math.sin(a+t),z+.208*Math.cos(a+t))
          bar(spoke,tip,.023,alloy,wheel,.61,6)
        }
        bar(V(.976*s,.352+.041*Math.sin(a),z+.041*Math.cos(a)),V(.988*s,.352+.041*Math.sin(a),z+.041*Math.cos(a)),.009,0x393a3e,wheel,1,6)
      }
      bar(V(.968*s,.352,z),V(.982*s,.352,z),.064,0xa5a59d,wheel,1,14)
      bar(V(.982*s,.352,z),V(.985*s,.352,z),.029,0x4e525a,wheel,1,12)
      let prev
      for(let j=0;j<=11;j++) {
        const a=.034+j*(Math.PI-.068)/11
        const p=V(.907*s,.36+.384*Math.sin(a),z+.384*Math.cos(a))
        if(prev)bar(prev,p,.021,paint,'metal',1,5)
        prev=p
      }
    }
    const rot=[0,s*.32,s*.11]
    ell(V(.627*s,.649,2.143),V(.245,.105,.096),ink,'glass',rot)
    ell(V(.624*s,.661,2.163),V(.22,.081,.089),active?0xfff9df:0x99a2a9,active?'head':'glass',rot)
    ell(V(.807*s,.67,2.071),V(.056,.059,.093),0xe78424,'glass',rot)
    bar(V(.463*s,.568,2.23),V(.785*s,.591,2.101),.011,alloy,'metal')
    ell(V(.626*s,.387,2.159),V(.117,.057,.044),0x15202c,'glass',rot)
    ell(V(.631*s,.395,2.184),V(.061,.025,.018),0xabaca8,'metal',rot)
    const rear=[0,-s*.264,-s*.06]
    ell(V(s*.586,.755,-2.157),V(.27,.103,.094),0x9d2520,active?'tail':'glass',rear)
    ell(V(s*.655,.73,-2.214),V(.115,.028,.025),0xffeada,'glass',rear)
    if(!active)ell(V(s*.63,.739,2.151),V(.242,.048,.084),snow,'snow',rot)
  }
  box(V(0,.54,2.217),V(.865,.313,.023),ink)
  for(let j=0;j<8;j++)box(V(0,.442+j*.033,2.238),V(.752+j*.011,.012,.012),j===7?alloy:0x4a4d4d,'metal')
  ell(V(0,.622,2.25),V(.09,.043,.01),alloy,'metal')
  bar(V(-.556,.257,-2),V(-.556,.257,-2.223),.046,0x49494d,'metal',1,12)
  for(const s of [-1,1]){
    box(V(0,s===1?.441:.546,s*2.251),V(.532,.134,.029),0x1a1916)
    tag(active?'taxi':'sedan',V(0,s===1?.441:.546,s*2.268),.512,.111,[0,s===1?0:Math.PI,0])
  }
  const mesh=b.flush(ctx.scene,active?'골목 승용차':'주차된 승용차')
  const collision=Array.from({length:5},()=>({x:0,z:0,hx:.93,hz:.46}))
  ctx.obstacles.push(...collision)
  const lens=[V(-.624,.66,2.256),V(.624,.66,2.256)]
  const scratch=V()
  function move(dist,offset) {
    const yaw=-Math.atan(.23*Math.sin(dist*.115)-.075)
    mesh.position.copy(road(dist,side,offset))
    mesh.position.y+=.014
    mesh.rotation.set(.044,yaw,0,'YXZ')
    mesh.updateMatrix()
    if(active) {
      ctx.car.pos.copy(mesh.position)
      ctx.car.yaw=yaw
      lens.forEach((p,i)=>ctx.car.lights[i].copy(p).applyMatrix4(mesh.matrix))
    }
    for(let j=0;j<collision.length;j++){
      const point=scratch.set(0,0,(j-2)*.9).applyMatrix4(mesh.matrix)
      Object.assign(collision[j],{x:point.x,z:point.z})
      if(!active)ctx.roofs.push({...collision[j],y:point.y+[1.048,1.378,1.548,1.05,.89][j]})
    }
  }
  move(d,active?-1.135:1.395)
  if(!active)return
  let speed=0
  return (dt,t)=>{
    const distance=d+ctx.camera.position.z
    const target=t>3&&distance>3.85&&distance<14.9?Math.min(.52,(d-15.35)*1.48,(distance-3.8)*1.04):0
    speed+=(target-speed)*(1-Math.exp(-dt*(target===0?7:1.89)))
    if(speed>.00001){
      d=Math.max(15.35,d-speed*dt)
      move(d,-.978-(d-15.35)*.0698)
    }
  }
}

function twoWheeler(b,ctx,d,side,scooter){
  const {bar,ring,ell,box}=b
  const paint=scooter?0x7d2722:0x285253
  const chrome=0xa4acac
  const radius=scooter?.228:.327
  const axle=scooter?.63:.576
  for(let s of [-1,1]){
    const hub=V(0,radius,axle*s)
    ring(hub,radius-.034,scooter?.062:.031,rubber,'body',[0,Math.PI/2,0],30)
    ring(hub,radius-.06,.014,chrome,'metal',[0,Math.PI/2,0],30)
    bar(V(-.085,radius,axle*s),V(.085,radius,axle*s),scooter?.092:.033,steel,'metal',1,12)
    for(let i=0,n=scooter?7:19;i<n;i++){
      const a=tau*i/n
      const end=hub.clone().add(V(0,Math.cos(a)*(radius-.056),Math.sin(a)*(radius-.056)))
      bar(hub,end,scooter?.022:.0039,chrome,'metal',1,4)
    }
    let prev
    for(let j=0;j<=13;j++){
      let a=(j-6.5)*.163
      const end=hub.clone().add(V(0,Math.cos(a)*(radius+.035),Math.sin(a)*(radius+.035)))
      if(prev){
        bar(prev,end,scooter?.061:.025,paint,'metal',1,7)
        bar(prev.clone().add(V(0,.026,0)),end.clone().add(V(0,.026,0)),scooter?.058:.019,snow,'snow',1,6)
      }
      prev=end
    }
  }
  const handle=V(0,1.091,.399)
  bar(V(0,radius,axle),handle,scooter?.063:.021,chrome,'metal')
  for(let s of [-1,1]){
    bar(handle,V(.269*s,1.102,.35),.02,chrome,'metal')
    bar(V(.209*s,1.102,.362),V(.319*s,1.102,.343),.025,rubber)
    bar(V(.196*s,1.123,.366),V(.313*s,1.123,.348),.014,snow,'snow')
  }
  if(scooter){
    ell(V(0,.517,-.332),V(.303,.294,.598),paint,'metal')
    box(V(0,.291,.187),V(.45,.113,.747),ink)
    box(V(0,.357,.187),V(.454,.054,.713),snow,'snow')
    ell(V(0,.652,.454),V(.258,.449,.127),paint,'metal',[-.266,0,0])
    ell(V(0,1.078,.433),V(.213,.131,.18),paint,'metal')
    ell(V(0,1.084,.577),V(.143,.085,.056),0xbfcacb,'glass')
    ell(V(0,1.17,.443),V(.208,.075,.184),snow,'snow')
    ell(V(0,.798,-.379),V(.246,.097,.498),rubber)
    ell(V(0,.869,-.372),V(.251,.087,.5),snow,'snow')
    for(let s of [-1,1]){
      bar(V(s*.202,1.109,.4),V(s*.316,1.365,.498),.013,chrome,'metal')
      ell(V(s*.316,1.365,.498),V(.079,.054,.022),ink)
      ell(V(s*.316,1.36,.488),V(.068,.047,.018),chrome,'glass')
      ell(V(s*.316,1.407,.498),V(.074,.028,.022),snow,'snow')
      ell(V(s*.209,.598,-.718),V(.043,.06,.077),0xfc8b16,'glass')
    }
    box(V(0,.556,-.894),V(.214,.118,.052),0x79261b,'glass')
    bar(V(0,.115,-.474),V(0,.115,-.861),.038,0x332f2a,'metal')
    bar(V(0,.302,.027),V(side*.245,.01,-.084),.023,steel,'metal')
  }else{
    const hub=V(0,.322,-.027), rear=V(0,.327,-axle), seat=V(0,.932,-.172)
    bar(rear,hub,.024,paint,'metal')
    bar(rear,seat,.017,paint,'metal')
    bar(hub,seat,.026,paint,'metal')
    bar(hub,V(0,.791,.473),.032,paint,'metal')
    bar(V(0,.57,-.091),V(0,.847,.45),.018,paint,'metal')
    bar(V(0,.588,-.091),V(0,.865,.45),.013,snow,'snow')
    ring(hub,.101,.014,ink,'body',[0,Math.PI/2,0])
    ell(seat,V(.125,.056,.183),0x30251d)
    ell(V(0,.967,-.169),V(.124,.044,.182),snow,'snow')
    for(let s of [-1,1]){
      bar(hub,V(.069*s,.322+s*.124,-.023),.013,chrome,'metal')
      box(V(.126*s,.322+.124*s,-.023),V(.104,.034,.076),ink)
      bar(V(.041*s,.327,-axle),V(.113*s,.743,-axle),.009,steel,'metal')
      bar(V(.116*s,.744,-.781),V(.113*s,.744,-.286),.013,steel,'metal')
    }
    box(V(0,.745,-.552),V(.216,.022,.439),steel,'metal')
    ell(V(0,.768,-.552),V(.116,.041,.232),snow,'snow')
    // Bent wire shopping basket.
    box(V(0,.781,.644),V(.297,.013,.225),0x313536)
    box(V(0,.811,.644),V(.289,.046,.22),snow,'snow')
    for(let s of [-1,1]){
      for(let j=0;j<8;j++){
        const f=j/7-.5
        bar(V(s*.147,.78,.644+.224*f),V(s*.186,1.015,.644+.285*f),.005,ink,'metal',1,4)
        bar(V(.297*f,.78,.644+s*.112),V(.372*f,1.015,.644+s*.142),.005,ink,'metal',1,4)
      }
      bar(V(.186*s,1.015,.502),V(.186*s,1.015,.786),.009,ink)
      bar(V(-.186,1.015,.644+.142*s),V(.186,1.015,.644+.142*s),.009,ink)
      bar(V(-.186,1.026,.644+.142*s),V(.186,1.026,.644+.142*s),.005,snow,'snow')
    }
  }
  const group=b.flush(ctx.scene,scooter?'전동 스쿠터':'시장 자전거')
  group.position.copy(road(d,side,scooter?1.839:2.039))
  group.position.y+=.023
  group.rotation.set(.044,-Math.atan(.23*Math.sin(d*.115)-.075),-.131*side,'YXZ')
  const {x,z,y}=group.position
  const boxHit={x,z,hx:scooter?.362:.273,hz:.911}
  ctx.obstacles.push(boxHit)
  if(scooter)ctx.roofs.push({...boxHit,y:y+.91})
}

function bin(b,ctx,d,side) {
  const {bar,box,ell,tag}=b
  const rust=0xbd591a
  box(V(0,.336,0),V(.951,.556,.554),rust)
  box(V(0,.624,0),V(.974,.093,.561),0xda782e)
  snowSheet(b,[[-.321,.518,.683],[-.213,.534,.689],[0,.535,.707],[.212,.534,.696],[.324,.518,.681]],.057,.89)
  tag('sand',V(0,.37,.282),.77,.19)
  for(const x of [-.37,.37]) {
    box(V(x,.074,0),V(.105,.12,.427),0x623c27)
    box(V(x,.557,.299),V(.069,.128,.017),0x604b38,'metal')
  }
  const shovel=0x30655b
  box(V(-.624,.171,.207),V(.314,.314,.044),shovel,'metal',[-.15,0,-.163])
  bar(V(-.622,.185,.205),V(-.405,1.214,-.036),.024,0x906c41)
  for(let s of [-1,1])bar(V(-.405,1.214,-.036),V(-.39+s*.082,1.326,-.041),.019,shovel)
  bar(V(-.472,1.326,-.041),V(-.308,1.326,-.041),.026,shovel)
  const group=b.flush(ctx.scene,'제설함과 눈삽')
  group.position.copy(road(d,side,1.985))
  group.rotation.y=-side*1.4
  const {x,z,y}=group.position
  ctx.obstacles.push({x,z,hx:.334,hz:.69})
  ctx.roofs.push({x,z,hx:.327,hz:.5,y:y+.734})
}

export function createStreet(ctx) {
  const begin=ctx.scene.children.length
  const surface=surfaces(ctx)
  const b=painter(surface)
  const sources=[]
  const moving=sedan(b,ctx,17.6,1,0x38414a,true)
  sedan(b,ctx,9.5,1,0x646e75,false)
  sedan(b,ctx,39,-1,0xc2bbac,false)
  for(let i=0;i<poles.length;i++){
    pole(b,ctx,...poles[i],i)
    if(i%2===1||i===poles.length-1)b.flush(ctx.scene,'전신주와 인입선')
  }
  for(let i=0;i<trees.length;i++){
    tree(b,ctx,...trees[i],i,sources)
    if(i%2===1||i===trees.length-1)b.flush(ctx.scene,'눈 덮인 나무')
  }
  twoWheeler(b,ctx,3.2,-1,false)
  twoWheeler(b,ctx,24,1,true)
  twoWheeler(b,ctx,48,-1,false)
  twoWheeler(b,ctx,59,1,true)
  bin(b,ctx,2.3,1)
  // Batched street meshes only need to reach the extinction distance of the fog.
  // Small signs and spoke details disappear earlier on low-power GPUs.
  const bounds=[]
  for(const group of ctx.scene.children.slice(begin)){
    for(const mesh of group.children){
      mesh.geometry.computeBoundingSphere()
      const ball=mesh.geometry.boundingSphere
      const thin=[surface.mats.tag,surface.mats.wire,surface.mats.twigs].includes(mesh.material)
      bounds.push({mesh,group,ball,thin})
    }
  }
  const drops=fallingSnow(ctx,sources)
  const {lamp,festive}=surface.mats
  festive.visible=ctx.settings.christmas
  return {
    update(dt,t) {
      const q=ctx.settings.quality,eye=ctx.camera.position
      const limit=Math.min(2.02/ctx.settings.fog,[32,42,54,85][q])
      for(const {mesh,group,ball,thin} of bounds){
        const dist=Math.abs(eye.z-group.position.z-ball.center.z)-ball.radius
        mesh.visible=dist<(thin?limit*.83:limit)
      }
      surface.clock.value=t
      surface.sky.value=ctx.state.daylight
      surface.spin.value=(17.6+ctx.car.pos.z)/.335
      surface.mats.snow.visible=ctx.snow.value>.001
      surface.wind.value=clamp(ctx.state.wind.length(),0,2.6)
      const power=ctx.state.lampPower??ctx.settings.lamps
      lamp.color.setRGB(18*power+.12,9*power+.11,3*power+.09)
      festive.visible=ctx.settings.christmas
      drops(dt,t)
      moving(dt,t)
    }
  }
}
