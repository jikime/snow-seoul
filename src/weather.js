import * as T from 'three'
import { random } from './world.js'

// 수직 투영으로 만든 정적 차폐 지도. 이동하는 차는 매 프레임 셰이더에서 따로 검사한다.
function shelterMap(occluders) {
  const w=512,h=2048,scale=20
  const heights = new Float32Array(w*h)
  heights.fill(-20)
  for (const {x,z,hx,hz,y} of occluders) {
    const left=Math.max(0,Math.floor(x*scale+w*.5-hx*scale))
    const right=Math.min(w,Math.ceil(x*scale+w*.5+hx*scale))
    const bottom=Math.max(0,Math.floor((z+86-hz)*scale))
    const top=Math.min(h,Math.ceil((z+86+hz)*scale))
    for(let j=bottom;j<top;j++)for(let i=left;i<right;i++) {
      const k=j*w+i
      heights[k]=Math.max(heights[k],y)
    }
  }
  const tex=new T.DataTexture(heights,w,h,T.RedFormat,T.FloatType)
  tex.needsUpdate=true
  return tex
}

const flakesVertex = /*glsl*/`
  uniform float clock, scale, lens, depthM, sun, power, haze, gust, radius;
  uniform vec2 wind, advection;
  uniform vec3 posts[8], head[2], carP, carForward;
  uniform sampler2D roofs;
  attribute vec4 seed;
  varying vec4 tint;
  varying vec4 shape;
  varying vec2 streak;

  // 주기적인 유선 함수의 편미분을 교차시켜 국지 소용돌이의 발산을 0으로 유지한다.
  vec2 curl(vec2 q,float s) {
    vec2 a=q*1.39+vec2(-.34,.81)*s;
    vec2 b=q*3.07+vec2(.71,-1.29)*s;
    return vec2(sin(a.x)*cos(a.y),-cos(a.x)*sin(a.y))
      +.35*vec2(sin(b.x)*cos(b.y),-cos(b.x)*sin(b.y));
  }
  float cover(vec2 p) {
    return texture2D(roofs,(p+vec2(12.8,86.))*vec2(20./512.,20./2048.)).r;
  }
  void main() {
    float mass = seed.x;
    float fluff = pow(mass,2.08);
    float angle = seed.y*6.283;
    float powder = step(.954,seed.w);
    vec2 span=vec2(15.,2.*radius);
    // 선형 항력에서의 종단 속도 및 수직 변위 해. 입자마다 풍속에 적응하는 속도가 다르다.
    float terminal = mix(1.46,.57,mass)*(.72+.61*seed.z);
    float tau=terminal/9.81;
    float fall=terminal*(clock-tau*(1.-exp(-clock/tau)));
    float h=mod(position.y*16.-fall,16.);
    float wobble = angle+clock*(1.13+seed.z*2.08);
    float response=mix(.98,.44,mass);
    vec2 drive=(advection-wind*tau*.44)*response;
    drive.x*=.65;
    vec2 q=position.xz*span+drive;
    q=mod(q-cameraPosition.xz+.5*span,span)-.5*span+cameraPosition.xz;
    vec2 swirl=curl(q+vec2(angle,h*.49),clock);
    float alley=1.-smoothstep(.3,5.,h);
    float shear=sin(q.y*1.83+clock*.77)*alley;
    q+=swirl*(.19+gust*.29)+vec2(sin(wobble),cos(wobble*.77))*.082;
    q+=vec2(.079,.29)*shear*(.21+length(wind));
    if(powder>0.) h=.042+position.y*position.y*.63*(.71+.29*sin(wobble));
    vec3 p=vec3(q.x,-.044*q.y+h,q.y);
    vec3 rel=p-cameraPosition;
    float dist=length(rel);
    vec4 mv=viewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=1.;
    vec2 carQ=(p-carP).xz;
    vec2 local=abs(vec2(dot(carQ,vec2(carForward.z,-carForward.x)),dot(carQ,carForward.xz)));
    float roofY=max(cover(q),cover(q-wind*.055*response));
    bool hit=(local.x<.935 && local.y<2.23 && h<1.53-.69*smoothstep(.92,1.79,local.y));
    if(mv.z>-.12 || p.y<roofY || hit || h<depthM || dist>radius || (powder>.5 && gust<.02)) {
      gl_Position=vec4(3.,3.,3.,1.);
      return;
    }
    float cone=0.;
    float lamp=0.;
    for(int i=0;i<8;i++) {
      vec3 v=p-posts[i];
      float l2=dot(v,v);
      lamp+=max(0.,1.-l2/42.)*(.27+.73*smoothstep(-.3,1.2,-v.y))*7.9/(.65+l2);
    }
    lamp*=power;
    for(int i=0;i<2;i++){
      vec3 v=p-head[i];
      float l=length(v);
      float incidence=dot(v,carForward)/max(.02,l);
      cone+=smoothstep(.868,.982,incidence)*(1.-smoothstep(3.,12.,l))*21./(1.+l*l*.52);
    }
    float glint=pow(.5+.5*cos(wobble*3.1+angle),6.);
    vec3 scattered=vec3(2.23,1.41,.71)*lamp+vec3(1.54,1.46,1.32)*cone;
    vec3 color=vec3(.67,.848,1.09)*sun+scattered*(1.+1.28*glint);
    float meters=mix(.0043,.039,fluff)*scale*(.62+.78*seed.z);
    float focus=1.-smoothstep(.24,1.83,dist);
    float focal=lens/max(.16,-mv.z);
    float diameter=meters*focal*(1.-powder*.69);
    float disc=max(1.42,diameter+.014*focus*focal);
    vec3 velocity=vec3(wind.x*response*.65,-terminal+powder*terminal,wind.y*response);
    vec3 v=mat3(viewMatrix)*velocity;
    vec2 trail=(v.xy-mv.xy*v.z/mv.z)*focal*.009;
    float blur=min(length(trail),disc*1.71);
    gl_PointSize=min(128.,disc+blur);
    streak=trail/max(.001,length(trail))*blur/gl_PointSize;
    shape=vec4(wobble,seed.z,focus,disc/gl_PointSize);
    float coverage=smoothstep(.16,1.29,diameter)*.79+.21;
    float visibility=(1.-smoothstep(radius*.74,radius,dist))*smoothstep(.14,.48,dist);
    visibility*=exp(-.68*haze*haze*dist*dist)*smoothstep(depthM,depthM+.051,h);
    visibility*=mix(1.,gust*.69,powder);
    tint=vec4(color,visibility*coverage*(.68+.32*seed.w)*(1.-.76*focus)*disc/gl_PointSize);
  }
`
const flakesFragment = /*glsl*/`
  varying vec4 tint, shape;
  varying vec2 streak;
  void main(){
    vec2 q=vec2(gl_PointCoord.x-.5,.5-gl_PointCoord.y)*2.;
    float s=clamp(dot(q,streak)/max(.0001,dot(streak,streak)),-1.,1.);
    q=(q-streak*s)/shape.w;
    float r=length(q);
    float phi=atan(q.y,q.x)+shape.x;
    float scallop=sin(6.*phi)*.096+sin(3.*phi+shape.y*12.)*.106;
    r*=1.+scallop*(1.-shape.z);
    float opacity=(1.-smoothstep(.14,1.,r))*(1.-s*s*.21);
    gl_FragColor=vec4(tint.rgb,opacity*tint.a);
  }
`

function steam(ctx, shared) {
  const chimneys=[...ctx.vents,ctx.car.pos]
  const positions=[],params=[]
  const rand=random(39401)
  for(const p of chimneys) {
    for (let j=0;j<24;j++) {
      positions.push(p.x,p.y,p.z)
      params.push((j+rand())/24,rand(),rand(),Number(p===ctx.car.pos))
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('params',new T.Float32BufferAttribute(params,4))
  const material=new T.ShaderMaterial({
    depthWrite:false,transparent:true,uniforms:shared,
    vertexShader:`
      uniform vec3 exhaust;
      uniform float clock,lens,sun;
      uniform vec2 wind;
      attribute vec4 params;
      varying vec4 tint;
      varying float phase;
      void main() {
        float pipe=params.w;
        float age=fract(params.x+clock*(.23+.12*params.z));
        phase=params.y*4.38+age*1.83;
        vec3 p=mix(position,exhaust,pipe);
        p.y+=age*mix(1.92,.86,pipe)+sin(age*7.+phase)*.071;
        p.z-=pipe*(1.-exp(-age*5.))*.62;
        p.xz+=age*age*wind*.97+vec2(sin(phase*3.),cos(phase*2.))*age*.42;
        vec4 mv=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=min(206.,lens*(.28+age*1.21)/max(.4,-mv.z));
        float fade=smoothstep(.0,.13,age)*(1.-smoothstep(.24,1.,age))*(1.-smoothstep(14.,31.,-mv.z));
        tint=vec4(vec3(.68,.78,.91)*(.15+sun*.84),fade*(.048+.069*params.z));
      }`,
    fragmentShader:`
      varying vec4 tint;
      varying float phase;
      void main() {
        vec2 q=gl_PointCoord*2.-1.;
        q+=.068*sin(q.yx*9.+phase);
        float r=length(q);
        gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.07,.92,r)));
      }`
  })
  const obj=new T.Points(geometry,material)
  obj.frustumCulled=false
  obj.renderOrder=3
  ctx.scene.add(obj)
}

export function createWeather(ctx) {
  const {camera,scene,settings,state,renderer,car}=ctx
  const uniforms={
    roofs:{value:shelterMap(ctx.roofs)}, clock:{value:0}, scale:{value:1}, lens:{value:1},
    sun:{value:1},power:{value:1},haze:{value:0},gust:{value:0},radius:{value:26},
    wind:{value:state.wind}, advection:{value:new T.Vector2()}, depthM:ctx.snow,
    posts:{value:ctx.lamps}, head:{value:car.lights}, carP:{value:car.pos},
    carForward:{value:new T.Vector3()},exhaust:{value:new T.Vector3()}
  }
  const rand=random(6281),max=178000
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:max*3},rand),3))
  geometry.setAttribute('seed',new T.BufferAttribute(Float32Array.from({length:max*4},rand),4))
  const material=new T.ShaderMaterial({
    vertexShader:flakesVertex,fragmentShader:flakesFragment,
    uniforms,transparent:true,depthWrite:false
  })
  const snow=new T.Points(geometry,material)
  snow.frustumCulled=false
  snow.renderOrder=6
  scene.add(snow)
  steam(ctx,uniforms)
  const viewport=new T.Vector2()
  function update(dt,t) {
    const q=settings.quality
    const count=Math.min(max,Math.round([27500,47000,73500,101000][q]*state.weather))
    snow.visible=count>0
    geometry.setDrawRange(0,count)
    uniforms.radius.value=[16,20,25,29][q]
    uniforms.clock.value=t
    uniforms.lens.value=renderer.getDrawingBufferSize(viewport).y*.5*camera.projectionMatrix.elements[5]
    uniforms.sun.value=state.daylight
    uniforms.power.value=state.lampPower??settings.lamps
    uniforms.scale.value=settings.size
    uniforms.haze.value=settings.fog
    uniforms.gust.value=state.gust
    uniforms.advection.value.addScaledVector(state.wind,dt)
    const s=Math.sin(car.yaw), c=Math.cos(car.yaw)
    uniforms.carForward.value.set(s,-.15,c).normalize()
    uniforms.exhaust.value.set(-.55*c-2.2*s,.25,.55*s-2.2*c).add(car.pos)
  }
  return {update}
}
