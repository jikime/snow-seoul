import * as T from 'three'
import {poles,road,environment} from './world.js'
import {createHouses} from './houses.js'
import {createStreet} from './street.js'
import {createGround} from './ground.js'
import {createWeather} from './weather.js'
import {defaults,interfaceUI} from './ui.js'
import {lighting} from './lighting.js'
import {pipeline} from './pipeline.js'
import {player} from './player.js'
import {soundscape} from './sound.js'

function chooseQuality(gl){
  const dbg=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):''
  const small=matchMedia('(pointer:coarse)').matches
  if(/swiftshader|llvmpipe|mali-g5|adreno .* [45][0-9]/i.test(gpu)||navigator.hardwareConcurrency<=2)return 0
  if(small||/intel.*(hd|iris)|radeon vega/i.test(gpu))return 1
  if(/rtx (40[789]|50)|7900|apple m[2-9] (max|ultra)/i.test(gpu))return 3
  return 2
}
function photograph(canvas,ui){
  canvas.toBlob(blob=>{
    if(!blob){ui.notice('사진을 저장하지 못했어요');return}
    const url=URL.createObjectURL(blob),download=document.createElement('a')
    download.href=url
    download.download='성북동-눈길-'+new Date().toISOString().slice(0,19).replaceAll(':','-')+'.png'
    download.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
    ui.notice('사진을 저장했어요')
  },'image/png')
}
const loader=document.getElementById('loader')
async function start(){
  const canvas=document.getElementById('view')
  const renderer=new T.WebGLRenderer({canvas,alpha:false,powerPreference:'high-performance',antialias:false})
  const settings=defaults(chooseQuality(renderer.getContext()))
  const camera=new T.PerspectiveCamera(settings.fov,innerWidth/innerHeight,.055,190)
  const scene=new T.Scene()
  const state={gust:0,wind:new T.Vector2(),time:0,speed:0,daylight:1,lampPower:1,weather:1,scenic:false}
  const ctx={scene,camera,settings,renderer,state,obstacles:[],roofs:[],windows:[],vents:[],
    lamps:poles.map(([d,side])=>road(d,side,1.17).add(new T.Vector3(0,4.85,0))),
    car:{pos:road(17.6),yaw:0,lights:[new T.Vector3(),new T.Vector3()]},snow:{value:.055}}
  const env=environment(ctx)
  ctx.ui=interfaceUI(ctx)
  const houses=createHouses(ctx)
  const street=createStreet(ctx)
  ctx.ground=createGround(ctx)
  const weather=createWeather(ctx)
  const illuminate=lighting(ctx)
  const render=pipeline(ctx)
  ctx.sound=soundscape(ctx)
  ctx.player=player(ctx)
  await houses.ready
  let prev=0,t=0,count=0,then=0
  function loop(now){
    const dt=prev?Math.max(.001,Math.min(.065,(now-prev)*.001)):1/60
    prev=now
    t+=dt
    env(dt,t)
    ctx.player.update(dt,t)
    houses.update(dt,t)
    street.update(dt,t)
    illuminate(dt,t)
    ctx.ground.update(dt,t)
    weather.update(dt,t)
    ctx.sound.update(dt,t)
    render(dt,t)
    if(state.snapshot){photograph(canvas,ctx.ui);state.snapshot=false}
    count++
    if(now-then>650){
      state.fps=Math.round(1000*count/(now-then))
      then=now;count=0;ctx.ui.update()
    }
    if(!state.ready){
      state.ready=true
      loader.style.opacity=0
      setTimeout(()=>loader.remove(),560)
      if(new URLSearchParams(location.search).has('inspect'))window.alley=ctx
    }
    requestAnimationFrame(loop)
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ctx.ui.notice('그래픽 연결을 복구하고 있어요')})
  canvas.addEventListener('webglcontextrestored',()=>location.reload())
  requestAnimationFrame(loop)
}
start().catch(error=>{
  console.error(error)
  loader.querySelector('p').textContent='장면을 열 수 없습니다. WebGL 2와 브라우저 설정을 확인해 주세요.'
})
