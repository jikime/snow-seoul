import * as T from 'three'
import {clamp, damp, random} from './world.js'

// Linear radiance map of sky, snow and the luminous strips of alley windows.
function overcastProbe(renderer) {
  const w=256,h=128,pixels=new Float32Array(w*h*4)
  for(let y=0;y<h;y++){
    const elevation=(y/h-.5)*Math.PI
    for(let x=0;x<w;x++){
      const light=Math.pow(Math.max(0,Math.sin(x*.327)),18)*Math.exp(-((elevation-.14)**2)*90)
      const sky=clamp(2*elevation-.17), snow=clamp(-elevation-.2)
      pixels.set([.045+.32*sky+.22*snow+2.4*light, .062+.48*sky+.29*snow+.86*light, .11+.82*sky+.47*snow+.21*light,1],(x+y*w)*4)
    }
  }
  const tex=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.FloatType)
  tex.mapping=T.EquirectangularReflectionMapping
  tex.needsUpdate=true
  const gen=new T.PMREMGenerator(renderer), target=gen.fromEquirectangular(tex)
  tex.dispose()
  gen.dispose()
  return target.texture
}

export function createSky(ctx){
  const {scene,camera,settings:s,state:a}=ctx
  const skyMat=new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, fog:false,
    uniforms:{sun:{value:1},clock:{value:0},haze:{value:new T.Color()},hour:{value:s.hour}},
    vertexShader:`varying vec3 vDir;
      void main(){vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vDir;
    uniform float sun,clock,hour;
    uniform vec3 haze;
    float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 d=normalize(vDir);
      vec2 q=d.xz*2.8/(.16+max(0.,d.y))+vec2(clock*.004,0.);
      float n=0.,amp=.5;
      for(int i=0;i<5;i++){n+=amp*noise(q);q=mat2(1.8,1.,-1.,1.8)*q;amp*=.50;}
      vec3 top=mix(vec3(.007,.016,.056),vec3(.079,.157,.34),smoothstep(.18,1.23,sun));
      vec3 horizon=mix(haze,vec3(.68,.386,.368),.72*exp(-abs(hour-17.40)*2.)*max(.0,-d.z));
      vec3 col=mix(horizon,top*max(1.,sun),smoothstep(.01,.8,d.y+(n-.5)*.27));
      float morning=smoothstep(6.,8.,hour)*(1.-smoothstep(9.,16.,hour));
      col+=vec3(1.6,1.23,.74)*morning*pow(max(0.,dot(d,normalize(vec3(.37,.38,-1.)))),45.);
      col*=.72+.56*n;
      float az=atan(d.x,-d.z);
      float ridge=noise(vec2(12.*az,7.))*.045+.14+.054*sin(az*7.)+noise(vec2(az*63.,9.))*.014;
      col=mix(col,haze*vec3(.67,.72,.83),1.-smoothstep(ridge-.005,ridge+.006,d.y));
      gl_FragColor=vec4(col,1.);
    }`
  })
  const sky=new T.Mesh(new T.SphereGeometry(164,48,24),skyMat)
  sky.renderOrder=-50
  scene.add(sky)
  scene.fog=new T.FogExp2(0x8495b2,s.fog)

  // Layered apartment blocks and roof stairwells behind both ends of the slope.
  const rng=random(4321), atlas=document.createElement('canvas')
  atlas.width=512; atlas.height=1024
  const g=atlas.getContext('2d')
  g.fillStyle='#464a56';g.fillRect(0,0,512,1024)
  for(let y=10;y<1010;y+=42)for(let x=5;x<510;x+=64){
    g.fillStyle='#666475';g.fillRect(x,y,56,31)
    g.fillStyle=rng()<.15?'#febb76':'#222f49'; g.fillRect(x+3,y+4,48,22)
    g.fillStyle='#505468';g.fillRect(x+20,y+4,3,23);g.fillRect(x+37,y+4,3,23)
  }
  const map=new T.CanvasTexture(atlas);map.colorSpace=T.SRGBColorSpace
  const distant=new T.MeshBasicMaterial({map,fog:false})
  const buildings=new T.InstancedMesh(new T.BoxGeometry(),distant,92)
  const tmp=new T.Object3D()
  for(let i=0;i<92;i++){
    let far=i<36
    tmp.position.set(far?rng()*210-105:(i%2?1:-1)*(14+rng()*31),-5,far?(i%2?-98:34)+(rng()-.5)*16:rng()*110-88)
    tmp.scale.set(6+rng()*12,far?19+rng()*34:9+rng()*13,7+rng()*6)
    tmp.rotation.y=rng()*.48-.22
    tmp.updateMatrix()
    buildings.setMatrixAt(i,tmp.matrix)
  }
  distant.onBeforeCompile=shader=>{
    shader.uniforms.haze=skyMat.uniforms.haze
    shader.fragmentShader='uniform vec3 haze;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight*vec3(.9,1.,1.2),haze, .94-.41*exp(-.022*gl_FragCoord.z/gl_FragCoord.w));
      #include <opaque_fragment>`)
  }
  scene.add(buildings)
  return (t)=>{
    const lum=a.daylight
    scene.fog.density=s.fog
    scene.fog.color.setRGB(.123,.206,.355).multiplyScalar(lum<1?lum**1.55:lum*.9+.1)
    sky.position.copy(camera.position)
    skyMat.uniforms.sun.value=lum
    skyMat.uniforms.hour.value=s.hour
    skyMat.uniforms.haze.value.copy(scene.fog.color)
    skyMat.uniforms.clock.value=t
  }
}

export function lighting(ctx) {
  const {scene,camera,renderer,settings:s,state:a}=ctx
  const sky=createSky(ctx)
  scene.environment=overcastProbe(renderer)
  const hemi=new T.HemisphereLight(0x90bafd,0x6b87b4,1.35)
  const sun=new T.DirectionalLight(0xc6dfff,.7)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-12,right:12,top:17,bottom:-17,near:1,far:70})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00035
  sun.shadow.normalBias=.035
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.radius=3
  scene.add(hemi,sun,sun.target)
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  const point=(color,range,decay=2)=>{
    let light=new T.PointLight(color,0,range,decay)
    scene.add(light)
    return light
  }
  const posts=Array.from({length:4},()=>point(0xffb057,11.5))
  const cones=Array.from({length:2},()=>{
    const down=new T.SpotLight(0xffa947,0,10,1.23,.76,2)
    down.shadow.bias=-.00044
    down.shadow.normalBias=.027
    down.shadow.mapSize.set(1024,1024)
    down.shadow.camera.near=.22
    scene.add(down,down.target)
    return down
  })
  const reflected=Array.from({length:2},()=>point(0xffb46e,5.8,1.55))
  const rooms=Array.from({length:4},()=>point(0xffbf79,4.6))
  const carLights=[1,2].map(()=>{
    const lamp=new T.SpotLight(0xfff2d9,0,13,.48,.68,2)
    scene.add(lamp,lamp.target)
    return lamp
  })
  const sorted=[...ctx.lamps], roomPool=[...ctx.windows]
  ctx.activeLamps=posts
  let shadowZ=Infinity, lastLight=0, oldQuality=-1
  function tick(dt,t){
    sky(t)
    const daylight=a.daylight
    hemi.intensity=.99*daylight
    scene.environmentIntensity=.31*daylight
    sun.intensity=(.57+1.17*clamp(daylight-1.35))*daylight
    sun.color.setHex(daylight>1.7?0xffe2bb:0xc6dfff)
    const strength=s.lamps*clamp(1.36-daylight*.35,.14,1)
    const eye=camera.position
    if(oldQuality!==s.quality){
      oldQuality=s.quality
      renderer.shadowMap.enabled=s.quality>0
      for(const down of cones) down.castShadow=s.quality>1
      const pixels=[512,1024,2048,3072][s.quality]
      if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
      sun.shadow.mapSize.set(pixels,pixels)
      shadowZ=Infinity
    }
    if(Math.abs(shadowZ-eye.z)>4||t-lastLight>.65){
      shadowZ=eye.z;lastLight=t
      sun.target.position.set(0,eye.y,Math.round(eye.z/4)*4)
      sun.position.copy(sun.target.position).add(new T.Vector3(6,31,-14))
      renderer.shadowMap.needsUpdate=true
    }
    sorted.sort((u,v)=>Math.abs(u.z-eye.z)-Math.abs(v.z-eye.z))
    posts.forEach((lamp,i)=>{
      const p=sorted[i]
      lamp.position.copy(p)
      lamp.intensity=16*strength
      // Diffuse light reflected back into the façades by a patch of illuminated snow.
      if(i<reflected.length){
        const down=cones[i]
        if(down.position.z!==p.z)renderer.shadowMap.needsUpdate=true
        down.position.copy(p)
        down.position.y-=.085
        down.target.position.copy(p)
        down.target.position.y-=5
        down.intensity=48*strength
        const bounce=reflected[i]
        bounce.position.copy(p);bounce.position.y-=4.4
        bounce.intensity=strength*1.45*clamp(ctx.snow.value*19,.2,1)
      }
    })
    const dist=w=>w.pos.distanceToSquared(eye)/(w.lit+.01)
    roomPool.sort((u,v)=>dist(u)-dist(v))
    rooms.forEach((light,i)=>{
      const w=roomPool[i]
      if(!w)return
      if(light.userData.w!==w && light.intensity>.035){
        light.intensity=damp(light.intensity,0,24,dt)
        return
      }
      light.userData.w=w
      light.position.copy(w.pos);light.position.x-=w.side*.38
      light.intensity=damp(light.intensity,w.lit*(w.sensor?4.1:2.35),8,dt)
    })
    carLights.forEach((light,i)=>{
      const yaw=ctx.car.yaw
      light.position.copy(ctx.car.lights[i])
      light.target.position.copy(light.position).add(new T.Vector3(Math.sin(yaw),-.15,Math.cos(yaw)))
      light.intensity=42
    })
    a.lampPower=strength
  }
  return tick
}
