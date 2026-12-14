import * as T from 'three'
import atmosphere from './shaders/atmosphere.glsl?raw'
import bounce from './shaders/bounce.glsl?raw'
import lens from './shaders/lens.glsl?raw'
import {clamp,damp} from './world.js'

const quadVertex=`varying vec2 uv0;
  void main(){uv0=uv; gl_Position=vec4(position.xy,0.,1.);}`
const downsample=`varying vec2 uv0;
  uniform sampler2D source;
  uniform vec2 stride;
  uniform bool bright;
  void main(){
    vec3 c=texture2D(source,uv0).rgb*4.;
    c+=texture2D(source,uv0+stride).rgb+texture2D(source,uv0-stride).rgb;
    c+=texture2D(source,uv0+vec2(stride.x,-stride.y)).rgb+texture2D(source,uv0+vec2(-stride.x,stride.y)).rgb;
    c*=.125;
    if(bright)c*=smoothstep(.51,1.45,max(max(c.x,c.y),c.z));
    gl_FragColor=vec4(min(vec3(7.),c),1.);
  }`
const adapt=`varying vec2 uv0;
  uniform sampler2D image, meter;
  uniform float rate, day;
  void main(){
    float luma=0.;
    for(int j=0;j<8;j++)for(int i=0;i<12;i++){
      vec3 rgb=texture2D(image,(vec2(i,j)+.5)/vec2(12.,8.)).rgb;
      luma+=log(.018+dot(rgb,vec3(.2126,.7152,.0722)))/96.;
    }
    float goal=clamp(pow(.14/exp(luma),.225),.78,1.16);
    float value=mix(texture2D(meter,vec2(.5)).r,goal,rate);
    gl_FragColor=vec4(vec3(value),1.);
  }`
export function pipeline(ctx){
  const {renderer:r,camera,scene,settings:s,state:a}=ctx
  r.toneMapping=T.ACESFilmicToneMapping
  r.toneMappingExposure=.755
  r.info.autoReset=false
  const hdr=r.extensions.has('EXT_color_buffer_float')
  const target=(depth=false)=>{
    const t=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:depth})
    if(depth)t.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
    return t
  }
  const raw=target(true),lit=target(),gathered=target(),glow=[target(),target(),target(),target()]
  let previous=target(),adapted=target()
  const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1), stage=new T.Scene()
  const uniform=value=>({value})
  const u={
    frame:uniform(raw.texture),depths:uniform(raw.depthTexture),pixel:uniform(new T.Vector2()),
    diffuse:uniform(gathered.texture),inverseVP:uniform(new T.Matrix4()),vp:uniform(new T.Matrix4()),
    eye:uniform(camera.position),lamps:uniform(ctx.activeLamps.map(l=>l.position)),
    lights:uniform(ctx.car.lights),beam:uniform(new T.Vector3()),fog:uniform(0),power:uniform(1),
    wet:uniform(1),quality:uniform(2),time:uniform(0),day:uniform(1),
    image:uniform(lit.texture),meter:uniform(previous.texture),rate:uniform(1),
    source:uniform(lit.texture),stride:uniform(new T.Vector2()),bright:uniform(false),
    glow1:uniform(glow[1].texture),glow2:uniform(glow[2].texture),glow3:uniform(glow[3].texture),
    drop:uniform(new T.Vector2()),dropAge:uniform(100),motion:uniform(new T.Vector2()),
    temp:uniform(0),breath:uniform(0),focus:uniform(0)
  }
  const shader=(fragmentShader,toneMapped=false)=>new T.ShaderMaterial({
    uniforms:u,vertexShader:quadVertex,fragmentShader,depthTest:false,depthWrite:false,toneMapped
  })
  const gi=shader(bounce),optics=shader(lens,true),fog=shader(atmosphere),bloom=shader(downsample),meter=shader(adapt)
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),fog)
  screen.frustumCulled=false
  stage.add(screen)
  function draw(dest,mat){
    screen.material=mat
    r.setRenderTarget(dest)
    r.render(stage,ortho)
  }
  let q=-1,nextDrop=9,nextBreath=3,exhale=-10,first=true,lastYaw=0,lastPitch=0
  function resize(){
    q=s.quality
    const aspect=innerWidth/innerHeight
    const ratio=Math.min(devicePixelRatio*[.72,.9,1,1][q],Math.sqrt([.78e6,1.42e6,2.26e6,5.4e6][q]/(innerWidth*innerHeight)))
    const w=Math.max(4,Math.round(innerWidth*ratio)),h=Math.max(4,Math.round(innerHeight*ratio))
    r.setSize(w,h,false)
    camera.aspect=aspect
    camera.updateProjectionMatrix()
    u.pixel.value.set(1/w,1/h)
    raw.setSize(w,h);lit.setSize(w,h)
    gathered.setSize(q>1?w>>1:1,q>1?h>>1:1)
    glow.forEach((out,i)=>out.setSize(Math.max(1,w>>(i+1)),Math.max(1,h>>(i+1))))
  }
  addEventListener('resize',resize)
  return (dt,t)=>{
    if(s.quality!==q)resize()
    r.info.reset()
    r.setRenderTarget(raw)
    r.render(scene,camera)
    u.vp.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    u.inverseVP.value.copy(u.vp.value).invert()
    u.beam.value.set(Math.sin(ctx.car.yaw),-.15,Math.cos(ctx.car.yaw)).normalize()
    u.day.value=a.daylight;u.quality.value=q;u.time.value=t
    u.fog.value=s.fog;u.wet.value=a.weather
    u.power.value=a.lampPower
    if(q>1)draw(gathered,gi)
    draw(lit,fog)
    u.rate.value=first?1:1-Math.exp(-1.6*dt)
    u.meter.value=previous.texture
    draw(adapted,meter)
    ;[previous,adapted]=[adapted,previous]
    u.meter.value=previous.texture
    let from=lit
    for(const out of glow){
      u.source.value=from.texture
      u.stride.value.set(1.22/from.width,1.22/from.height)
      u.bright.value=from===lit
      draw(out,bloom)
      from=out
    }
    if(t>nextDrop&&a.weather>.1){
      nextDrop=t+9+Math.random()*22/a.weather
      u.drop.value.set(.1+Math.random()*.8,.25+Math.random()*.65)
      u.dropAge.value=0
    }
    u.dropAge.value+=dt
    if(t>nextBreath){exhale=t;nextBreath=t+4+Math.random()*5}
    u.breath.value=.31*Math.sin(Math.PI*clamp((t-exhale)/1.95))
    u.temp.value=s.temp
    u.focus.value=damp(u.focus.value,a.scenic?1:0,3,dt)
    const rot=camera.rotation
    u.motion.value.set(first?0:(rot.y-lastYaw)*.14,first?0:(rot.x-lastPitch)*.14)
    lastYaw=rot.y;lastPitch=rot.x
    draw(null,optics)
    first=false
  }
}
