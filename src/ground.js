import * as T from 'three'
import { cx, grade, road, clamp, random } from './world.js'

// 타일 경계의 양쪽 격자값을 공유한다. 채널마다 다른 공간 주파수의 높이와 결정 밀도를 기록한다.
function snowNoise() {
  const n = 512, data = new Uint8Array(n*n*4)
  let seed = 207
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const ease = x => x*x*(3-2*x)
  const mix = (a,b,t) => a+(b-a)*t
  for (const [channel, size] of [9,37,127,512].entries()) {
    const field = Float32Array.from({length:size*size},rand)
    for (let i=0;i<n;i++) {
      const v = i*size/n, a = Math.floor(v)*size, b = (a+size)%(size*size)
      for (let j=0;j<n;j++) {
        const u = j*size/n, x = Math.floor(u), y = (x+1)%size, f = ease(u-x)
        const value = mix(mix(field[a+x],field[a+y],f),mix(field[b+x],field[b+y],f),ease(v-a/size))
        data[(i*n+j)*4+channel] = Math.round(255*value)
      }
    }
  }
  const tex = new T.DataTexture(data,n,n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

// 정적 물체의 바닥 윤곽을 거리장으로 굽는다. 눈이 쌓일 둔덕과 접촉 음영이 같은 윤곽을 사용한다.
function groundDistance(ctx) {
  const width=224,height=3072
  const pixels=new Uint8Array(width*height)
  for (const item of ctx.obstacles) {
    const {x,z,r,hx=r,hz=r}=item
    if (Math.abs(z-ctx.car.pos.z)<2.4 && Math.abs(x-ctx.car.pos.x)<1) continue
    const low=Math.max(0,Math.floor((14-z-hz-.7)*32))
    const high=Math.min(height,Math.ceil((14-z+hz+.7)*32))
    for(let row=low;row<high;row++) {
      const d=(row+.5)/32-14, local=x-cx(d), dz=Math.abs(d+z)
      const a=Math.max(0,Math.floor((local-hx-.7)*32+112))
      const b=Math.min(width,Math.ceil((local+hx+.7)*32+112))
      for(let i=a;i<b;i++){
        const dx=Math.abs((i+.5)/32-3.5-local)
        const distance=r?Math.hypot(dx,dz)-r:Math.hypot(Math.max(0,dx-hx),Math.max(0,dz-hz))
        const ao=Math.max(0,1-Math.max(0,distance)*1.56)**3
        const idx=row*width+i
        pixels[idx]=Math.max(pixels[idx],Math.round(ao*255))
      }
    }
  }
  const tex=new T.DataTexture(pixels,width,height,T.RedFormat)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// 한 번의 드로 호출로 발과 타이어 도장을 찍는다. 마지막 강설량을 기준으로 압흔이 메워진다.
function tracks(ctx) {
  const {renderer,car} = ctx
  const max = 768
  const rt = new T.WebGLRenderTarget(512, Math.min(renderer.capabilities.maxTextureSize,8192), {
    depthBuffer:false, stencilBuffer:false, minFilter:T.LinearFilter, magFilter:T.LinearFilter
  })
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  const pose = new T.InstancedBufferAttribute(new Float32Array(max*4),4)
  const mark = new T.InstancedBufferAttribute(new Float32Array(max*4),4)
  g.setAttribute('pose',pose)
  g.setAttribute('mark',mark)
  const mat = new T.ShaderMaterial({
    depthTest:false, depthWrite:false, transparent:true, blending:T.CustomBlending,
    blendEquation:T.MaxEquation, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    vertexShader:`
      attribute vec4 pose,mark;
      varying vec2 local;
      varying vec4 param;
      void main(){
        local = position.xy;
        param = mark;
        vec2 p = pose.xy + mat2(pose.z,pose.w,-pose.w,pose.z)*(local*mark.xy);
        p.x -= 2.*(1.-cos(p.y*.115))-.075*p.y;
        gl_Position = vec4(p.x/3.5,(p.y+14.)/48.-1.,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 local;
      varying vec4 param;
      void main(){
        vec2 p=local;
        if(param.w>0.){
          float side=sign(param.w-1.5);
          float toe = length((p-vec2(.035*side,.32))*vec2(1.28,1.73));
          float heel = length((p+vec2(0.,.52))*vec2(1.5,2.55));
          float arch = length((p+vec2(.17*side,.08))*vec2(2.04,2.45));
          float sd = min(min(toe,heel),arch);
          float grooves = .5+.5*cos(32.*p.y-abs(p.x)*4.);
          float weight = (1.-smoothstep(.68,1.11,sd))*(.81+.19*grooves);
          float rim = exp(-43.*(sd-1.11)*(sd-1.11));
          gl_FragColor=vec4(weight,0.,rim,0.)*param.z;
        }else{
          float tread = .88+.12*cos(17.*p.x);
          gl_FragColor=vec4(0.,(1.-smoothstep(.66,.94,abs(p.x)))*tread,0.,0.)*param.z;
        }
      }`
  })
  const mesh = new T.Mesh(g,mat), scene = new T.Scene(), cam = new T.Camera()
  mesh.frustumCulled = false
  scene.add(mesh)
  const stamps = []
  let fill=0,last=-1,dirty=true,oldD
  function push(x,d,yaw,w,h,force,type) {
    stamps.push({x,d,yaw,w,h,force,type,born:fill})
    if (stamps.length>max) stamps.shift()
    dirty = true
  }
  function step(x,z,yaw,left) {
    if(ctx.snow.value>.005) push(x,-z,yaw,.078,.156,1,left?1:2)
  }
  // 먼저 지나간 이웃들의 보폭, 방향, 녹은 정도를 서로 다르게 둔다.
  for (let path=0;path<4;path++) {
    const stride = [.59,.46,.63,.56][path], offset = [-1.27,1.37,-.29,.53][path]
    for (let i=0;i<166;i++){
      const d=-9+i*stride+Math.sin(i*2.2)*.047
      if (d>80) break
      if (path>1 && Math.sin(d*.54+path)<.1) continue
      const side = i%2===0 ? -1:1
      const bend = t => cx(t)+offset+.35*Math.sin(.54*t+path*4)+.22*Math.sin(.93*t-path)
      const yaw = -Math.atan((bend(d+.1)-bend(d-.1))*5)-.115*side
      const w = .073*stride/.56
      push(bend(d)+side*.105,d,yaw+(path%2)*Math.PI,w,w*2,.49+.25*Math.sin(i*5.3+path),side===1?2:1)
    }
  }
  const rng=random(15431)
  for (let d=-4;d<72;d+=1.9+rng()*2.2) {
    const side=rng()<.5?-1:1
    const path=cx(d)+.235*Math.sin(.38*d+.41)+.102*Math.sin(.69*d+.3)+.06*Math.cos(.11*d)
    const x=path+side*(.41+.68*rng())
    const rot=rng()*2.4-1.2
    for(let j=0,n=2+Math.floor(6*rng());j<n;j++) {
      const size=.06+.03*rng()
      push(x+(rng()-.5)*.45,d+rng()*1.73,rot+rng()-.5,size,2.04*size,.27+.46*rng(),1+j%2)
    }
  }
  function update(dt){
    fill+=dt*ctx.state.weather/190
    if (oldD===undefined) oldD=-car.pos.z
    const d = -car.pos.z
    if (ctx.snow.value<=.005) {
      if(stamps.length){stamps.length=0;dirty=true}
      oldD=d
    }
    if (Math.abs(d-oldD)>.054) {
      const c=Math.cos(car.yaw), s=Math.sin(car.yaw)
      for (let i=0;i<Math.min(50,Math.ceil(Math.abs(oldD-d)/.09));i++) {
        const delta = Math.sign(oldD-d)*i*.09
        for (const j of [-.823,.823]) for (const axle of [-1.41,1.41]) {
          push(car.pos.x+j*c+(axle-delta)*s,d+j*s-(axle-delta)*c,car.yaw,.132,.131,1,0)
        }
      }
      oldD=d
    }
    if (!dirty && fill-last<.015) return
    if (!stamps.length && !dirty) return
    let count=0
    for (let i=stamps.length-1;i>=0;i--) {
      const {x,d,yaw,w,h,force,type,born}=stamps[i]
      const amount=force-(fill-born)
      if (amount<=0) {stamps.splice(i,1);continue}
      pose.setXYZW(count,x,d,Math.cos(yaw),Math.sin(yaw))
      mark.setXYZW(count,w,h,amount,type)
      count++
    }
    pose.needsUpdate=mark.needsUpdate=true
    g.instanceCount=count
    const old=renderer.getRenderTarget(), alpha=renderer.getClearAlpha()
    const clear=renderer.getClearColor(new T.Color())
    renderer.setRenderTarget(rt)
    renderer.setClearColor(0,0)
    renderer.clear()
    const shadow=renderer.shadowMap.needsUpdate
    renderer.render(scene,cam)
    renderer.shadowMap.needsUpdate=shadow
    renderer.setRenderTarget(old)
    renderer.setClearColor(clear,alpha)
    dirty=false
    last=fill
  }
  return {texture:rt.texture,step,update}
}

// u = 도로 중심선에서의 횡거리, d = 오르막 진행 거리. 정점과 픽셀에 같은 계산식을 적용한다.
const field = /*glsl*/`
  uniform sampler2D trackMap, snowField, nearWall;
  uniform float depthM, drift;
  varying vec3 vRoad;
  struct Layer {
    float height;
    float tracks;
    float tread;
    float sole;
    float wet;
    float melt;
    float hatch;
    float grate;
    float contact;
    float churn;
    vec4 noise;
  };
  Layer snowLayer(vec2 p, float u) {
    Layer l;
    float d=-p.y;
    vec4 n=texture2D(snowField,p*.126);
    vec4 b=texture2D(snowField,p*.31+vec2(.3,.75));
    l.noise=n;
    vec3 prints=texture2D(trackMap,vec2(.5+u/7.,(d+14.)/96.)).rgb;
    l.contact=texture2D(nearWall,vec2(.5+u/7.,(d+14.)/96.)).r;
    float edge = abs(u)+.16*(n.r-.5)+.055*(n.g-.5);
    float path = .235*sin(d*.38+.41)+.102*sin(d*.69+.3)+.06*cos(d*.11);
    float dx=abs(u-path-(n.b-.5)*.035)-.762;
    float secondary = abs(abs(u+.14*cos(d*.68)+.06)-.735);
    float width = .108+.064*(n.r-.45)+.051*(b.g-.5);
    float tyre = 1.-smoothstep(width-.038,width+.035,abs(dx));
    float spray=smoothstep(.36,.79,.46*n.g+.24*n.b+.15*b.g+.15*b.b);
    l.churn=(1.-smoothstep(.075,.39,abs(dx)))*spray;
    float old = (1.-smoothstep(.069,.202,secondary))*(.19+.42*n.g+.16*b.g);
    float ridges = (1.-smoothstep(.009,.044,abs(abs(dx)-width-.012)))*.16;
    float grooves=.5+.5*sin(dx*178.+.55*sin(d*93.));
    l.tread=tyre*(.64+.36*grooves)*(.62+.38*abs(sin(d*79.+dx*49.)));
    l.tracks=max(max(tyre,old),prints.g);
    l.sole=min(1.,prints.r*(.81+.26*n.b+.14*b.g));
    vec2 drain=vec2(abs(u)-2.065,mod(d+3.3+step(0.,u)*4.77,10.5)-5.25);
    vec2 lid=vec2(u-.26,mod(d+4.05,19.)-9.5);
    l.hatch=length(lid);
    l.grate=max(abs(drain.x)/.153,abs(drain.y)/.245);
    float warm=min((l.hatch-.31)*3.,(l.grate-1.)*.54);
    l.melt=1.-smoothstep(0.,1.,warm+n.g*.34+b.b*.19-.24);
    float pools=.42*n.r+.29*n.g+.16*n.b+.13*b.g;
    float roughPacked=max(tyre*.87,old*.91)+prints.g*.3+prints.r*.31;
    float clearing = (1.-smoothstep(.21,1.02,abs(mod(d+step(0.,u)*3.,8.)-4.))) * smoothstep(1.4,2.1,edge);
    // 바퀴가 눌러 놓은 낮은 곳에서 녹은 눈이 도로의 종단 경사를 따라 고인다.
    float hollow=mod(d+3.72,13.37)-6.685;
    float wetTrail=exp(-.42*hollow*hollow)*(1.-smoothstep(.08,.43,abs(dx)+.107*(b.g-.5)));
    float meltPatch=roughPacked*.284+.16*clearing+.28*l.melt+wetTrail*.224;
    float freeze = clamp((depthM-.05)*1.6,-.12,.09);
    l.wet=max(1.-smoothstep(.005,.025,depthM),smoothstep(.752+freeze,.906+freeze,pools+meltPatch));
    l.wet=max(l.wet,l.melt);
    float snowScale=smoothstep(0.,.053,depthM);
    float bank = smoothstep(1.76,2.63,edge)*(.044+.085*n.r+.051*n.g+.029*b.g);
    bank*=.86+.17*drift*sign(u);
    float swept = smoothstep(1.8,2.15,edge)*exp(-5.*pow(abs(mod(d+step(0.,u)*3.,8.)-5.22),2.));
    float mounds=bank*(1.-.91*clearing)+swept*.11*n.r+.034*l.contact*(.38+n.g);
    float ruts=min(1.,.57*l.tracks+.22*l.tread+.56*l.sole+.24*l.churn);
    float snowDepth=depthM*(.69+.36*n.r+.207*n.g+.128*b.g-ruts);
    snowDepth*=1.-.39*clearing;
    snowDepth+=snowScale*(mounds+.022*prints.b+ridges*.067+.009*(n.b-.5));
    l.height=.002+max(0.,snowDepth)*(1.-l.wet*.965);
    return l;
  }
`
const surfaceGLSL = /*glsl*/`
  uniform vec3 movingCar;
  uniform vec3 parked[2];
  uniform vec3 lampPos[3], beams[2];
  uniform float lampPower;
  uniform vec4 room[5];
  uniform float sunPower;
  float carShadow(vec2 p, vec3 car) {
    vec2 delta=p-car.xy;
    vec2 q=abs(mat2(cos(car.z),sin(car.z),-sin(car.z),cos(car.z))*delta)-vec2(.75,1.84);
    return 1.-smoothstep(-.16,.45,max(q.x,q.y));
  }
`
const shade = /*glsl*/`
  vec2 p = vRoad.xz;
  float d=-p.y;
  float u=vRoad.y;
  Layer l=snowLayer(p,u);
  vec4 grit=texture2D(snowField,p*1.54);
  vec4 frost=texture2D(snowField,p*.512);
  vec4 crystal=texture2D(snowField,p*2.46);
  float foot=l.sole;
  float packedSnow=clamp(.64*l.tracks+.29*l.tread+foot*.91,0.,1.);
  float dirty=smoothstep(.29,.82,l.noise.g+grit.b*.21);
  float bare=smoothstep(.71,.99,l.wet);
  float salt=smoothstep(.72,.96,grit.a)*smoothstep(.13,.63,l.wet);
  float slush=clamp(l.wet*1.37+.51*packedSnow+.75*l.churn,0.,1.)*(1.-bare);
  vec3 asphalt=vec3(.061,.065,.071)*(.58+grit.b*.87+frost.a*.43);
  vec3 cleanSnow=vec3(.552,.649,.774)*(.755+.154*l.noise.g+.13*grit.b+.18*grit.a+.09*(frost.g-.5));
  vec3 compressed=mix(vec3(.37,.441,.533),vec3(.24,.237,.233),dirty*.79);
  vec3 baseColor=mix(cleanSnow,compressed,packedSnow);
  baseColor=mix(baseColor,vec3(.218,.201,.184)*(.39+grit.b*.83),slush*.85);
  baseColor=mix(baseColor,asphalt,bare);
  // 원형 맨홀 뚜껑의 다이아몬드 요철과 측구 철망의 긴 배수 구멍.
  vec2 radial=vec2(u-.26,mod(d+4.05,19.)-9.5);
  vec2 diamond=abs(fract(mat2(.707,.707,-.707,.707)*radial*18.)-.5);
  float knurl = smoothstep(.36,.47,max(diamond.x,diamond.y));
  float groove=1.-smoothstep(.003,.009,min(abs(l.hatch-.269),abs(l.hatch-.314)));
  float cover=1.-smoothstep(.326,.333,l.hatch);
  float grate=1.-smoothstep(.99,1.05,l.grate);
  float drainD=mod(d+3.3+step(0.,u)*4.77,10.5)-5.25;
  float slot=(1.-smoothstep(.68,.83,l.grate))*smoothstep(.113,.215,abs(fract(drainD*19.)-.5))
    *smoothstep(.009,.021,abs(abs(u)-2.065));
  float iron=max(cover,grate);
  vec3 steel=vec3(.094,.088,.084)*(.71+.55*grit.b+knurl*cover*.54);
  baseColor=mix(baseColor,steel*(1.-.935*max(slot,groove)),iron);
  float curb=1.-smoothstep(1.81,2.58,abs(u))*.44;
  float shadeCars=max(carShadow(p,movingCar),max(carShadow(p,parked[0]),carShadow(p,parked[1])));
  float ao=curb*(1.-max(shadeCars*.77,l.contact*.63))*(1.-foot*.4)*(1.-l.tracks*.13);
  diffuseColor.rgb=(baseColor+salt*.125)*ao;
  float puddle = bare*smoothstep(.21,.64,frost.r)*(1.-iron);
  float ice = bare*(1.-puddle)*(1.-iron);
  float gloss=mix(.93,.65,packedSnow);
  gloss=mix(gloss,.41,slush);
  gloss=mix(gloss,.274,ice);
  gloss=mix(gloss,.115,puddle);
  gloss=mix(gloss,.385,iron);
  float height=l.height+(.0021*(grit.b-.5)+.00137*(grit.a-.5)+.00064*crystal.b)*(1.-bare*.81);
  height+=.0014*knurl*cover-.0026*slot-.0014*groove;
`
const perturb = /*glsl*/`
  vec2 sx=dFdx(p),sy=dFdy(p);
  float det=sx.x*sy.y-sx.y*sy.x;
  vec2 gradient=(dFdx(height)*vec2(sy.y,-sy.x)+dFdy(height)*vec2(-sx.y,sx.x))*sign(det)/max(abs(det),1e-9);
  gradient=clamp(gradient,vec2(-1.35),vec2(1.35));
  gradient*=mix(.59,.073,puddle);
  normal=normalize(mat3(viewMatrix)*vec3(-gradient.x,1.,.044-gradient.y));
`
const glints = /*glsl*/`
  vec3 worldV=normalize(cameraPosition-vec3(p.x,.044*d+l.height,p.y));
  float sparkle=smoothstep(.816,.969,grit.a)*pow(.5+.5*sin(dot(worldV,vec3(49.,38.,75.))+grit.b*47.),10.);
  totalEmissiveRadiance+=ao*(1.-l.wet)*cleanSnow*(.021+.55*sparkle)*sunPower;
  // 눈 녹은 홈을 따라 늘어지는 넓은 반사. 화면 바깥의 광원도 반영한다.
  if (l.wet>.03) {
    vec3 reflection=vec3(.027,.041,.069)*sunPower;
    vec2 eyeDelta=cameraPosition.xz-p;
    vec2 dir=normalize(eyeDelta+vec2(.00001,.00001));
    float breakup=.24+1.43*grit.b*frost.a+.27*l.noise.b;
    for(int i=0;i<5;i++) {
      vec3 source=i<3?lampPos[i]:beams[i-3];
      vec2 delta=source.xz-p;
      float spread=dot(dir,normalize(-delta+vec2(.00001,.00001)));
      float spec=pow(max(.0,spread),mix(54.,145.,puddle));
      float offAxis=abs(length(eyeDelta)/(length(delta)+.3)-(i<3?.35:1.8));
      vec3 energy=i<3?vec3(.88,.342,.084)*lampPower:vec3(.64,.623,.58)*smoothstep(.0,.55,dir.y);
      reflection+=energy*spec/(1.+13.*offAxis+.031*dot(delta,delta))*breakup;
    }
    totalEmissiveRadiance+=reflection*l.wet*ao*(.38+.62*bare);
  }
  for(int i=0;i<5;i++) {
    vec2 sep=p-room[i].xy;
    float dist=abs(sep.x);
    float shape=(1.-smoothstep(.56,1.14,abs(sep.y)+dist*.13))*(1.-smoothstep(.3,2.6,dist));
    float bars=1.-.56*exp(-130.*sep.y*sep.y);
    vec3 tone=mix(vec3(1.,.49,.209),vec3(.7,.92,1.),room[i].w);
    totalEmissiveRadiance+=shape*bars*room[i].z*tone*diffuseColor.rgb*.33;
  }
`

export function createGround(ctx) {
  const {scene,camera,settings,car} = ctx
  const marks = tracks(ctx)
  const room = Array.from({length:5},()=>new T.Vector4(0,0,0,0))
  const parked = [[9.5,1],[39,-1]].map(([d,side])=>{
    const p=road(d,side,1.395)
    return new T.Vector3(p.x,p.z,Math.atan(cx(d-.5)-cx(d+.5)))
  })
  const uniforms = {
    snowField:{value:snowNoise()}, trackMap:{value:marks.texture}, nearWall:{value:groundDistance(ctx)}, depthM:ctx.snow,
    lampPos:{value:ctx.lamps.slice(0,3)}, lampPower:{value:1}, beams:{value:car.lights},
    drift:{value:0}, movingCar:{value:new T.Vector3()}, parked:{value:parked},
    room:{value:room}, sunPower:{value:1}
  }
  const mat = new T.MeshStandardMaterial({roughness:1})
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=field+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 groundP=(modelMatrix*vec4(position,1.)).xz;
      float d=-groundP.y;
      float u=groundP.x-2.*(1.-cos(.115*d))+.075*d;
      vRoad=vec3(groundP.x,u,groundP.y);
      transformed.y+=snowLayer(groundP,u).height;
    `)
    shader.fragmentShader=field+surfaceGLSL+shader.fragmentShader
      .replace('#include <color_fragment>',shade)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=gloss;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=.25*iron;')
      .replace('#include <normal_fragment_maps>',perturb)
      .replace('#include <emissivemap_fragment>',glints)
      .replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=1.-clamp(puddle+.68*ice+.28*slush+.14*iron,0.,1.);')
  }
  const sections=[]
  function roadSegment(start,div,depth) {
    const geom = new T.PlaneGeometry(7,8,div,depth)
    geom.rotateX(-Math.PI/2)
    const pos=geom.attributes.position
    for(let i=0;i<pos.count;i++){
      const d=start+4-pos.getZ(i)
      pos.setX(i,pos.getX(i)+cx(d))
      pos.setY(i,grade(d))
    }
    geom.computeVertexNormals()
    return geom
  }
  for(let d=-14;d<82;d+=8) {
    // 경계의 횡방향 분할은 동일하게 유지해 LOD가 바뀌어도 틈이 생기지 않는다.
    const near=roadSegment(d,126,154), far=roadSegment(d,126,29)
    const mesh=new T.Mesh(near,mat)
    mesh.position.z=-d-4
    mesh.receiveShadow=true
    scene.add(mesh)
    sections.push({mesh,near,far})
  }
  const base=new T.PlaneGeometry(90,148)
  base.rotateX(-Math.PI/2)
  const pos=base.attributes.position
  for (let i=0;i<pos.count;i++) pos.setY(i,grade(34-pos.getZ(i))-.009)
  const under=new T.Mesh(base,new T.MeshStandardMaterial({color:0xc6d4e9,roughness:.94}))
  under.position.z=-34
  under.receiveShadow=true
  scene.add(under)
  const nearest=[...ctx.windows]
  const lamps=[...ctx.lamps]
  function update(dt,t) {
    marks.update(dt)
    uniforms.movingCar.value.set(car.pos.x,car.pos.z,car.yaw)
    uniforms.drift.value=Math.tanh(ctx.state.wind.x)
    uniforms.sunPower.value=ctx.state.daylight
    uniforms.lampPower.value=ctx.state.lampPower??settings.lamps
    for(const {mesh,near,far} of sections){
      const distance=Math.abs(mesh.position.z-camera.position.z)
      mesh.visible=distance<Math.min([43,54,75,105][settings.quality],2.4/settings.fog+4)
      mesh.geometry=distance<[6,10,15,23][settings.quality]?near:far
    }
    const z=camera.position.z
    lamps.sort((a,b)=>Math.abs(a.z-z)-Math.abs(b.z-z))
    for(let i=0;i<3;i++) uniforms.lampPos.value[i]=lamps[i]
    nearest.sort((a,b)=>Math.abs(a.pos.z-z)-Math.abs(b.pos.z-z))
    for(let i=0;i<room.length;i++) {
      const w=nearest[i]
      if (w) room[i].set(w.pos.x,w.pos.z,w.lit,w.side<0 && Math.abs(w.pos.z+12)<3.5?1:0)
    }
  }
  // 발소리는 GPU를 읽어 프레임을 멈추지 않고, 같은 높이 지도의 가까운 텍셀에서 판별한다.
  function surface(x,z) {
    const d=-z, u=x-cx(d)
    const field=uniforms.snowField.value.image.data
    const sample=(scale,du,dv)=>4*((Math.floor((x*scale+du)*512)&511)+(Math.floor((z*scale+dv)*512)&511)*512)
    const n=sample(.126,0,0), b=sample(.31,.3,.75)
    const pool=(field[n]*.42+field[n+1]*.29+field[n+2]*.16+field[b+1]*.13)/255
    const track=Math.abs(Math.abs(u-.235*Math.sin(d*.38+.41)-.102*Math.sin(d*.69+.3)-.06*Math.cos(d*.11)-.035*(field[n+2]/255-.5))-.762)
    const old=Math.abs(Math.abs(u+.14*Math.cos(d*.68)+.06)-.735)
    const hollow=(d+3.72)%13.37-6.685
    const packed=track<.11 ? .247 : old<.14 ? .119 : 0
    const low=.224*Math.exp(-.42*hollow*hollow)*clamp((.43-track)/.35)
    const puddle=pool+packed+low>.831+clamp((ctx.snow.value-.05)*1.6,-.12,.09)
    const grate=Math.abs(Math.abs(u)-2.065)<.18 && Math.abs((d+3.3+(u>0?4.77:0))%10.5-5.25)<.31
    if (ctx.snow.value<.012 || puddle || grate || Math.hypot(u-.26,(d+4.05)%19-9.5)<.41) return 'wet'
    if (track<.14 || old<.14) return 'packed'
    return 'snow'
  }
  return {update,step:marks.step,surface}
}
