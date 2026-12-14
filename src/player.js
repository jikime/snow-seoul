import * as T from 'three'
import {clamp,damp,cx,grade} from './world.js'

export function player(ctx){
  const {settings:s,state:a,camera,renderer,ui,obstacles,sound,ground}=ctx
  const keys=new Set(), canvas=renderer.domElement, pad=document.getElementById('pad')
  const stick=new T.Vector2(),v=new T.Vector2(),feet=new T.Vector2()
  let yaw,pitch,targetYaw,targetPitch,stepDelta=0,left=false,sway=0,phase=0,lastTap=0
  const downCodes=['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
  const awake=()=>{if(!sound.touched)sound.enable(true)}
  const release=()=>{keys.clear();stick.set(0,0);pad.firstElementChild.style.transform=''}
  function go(d=-.85,u=-.06,rotation=-.033,tilt=.042){
    feet.set(cx(d)+u,-d)
    yaw=targetYaw=rotation
    pitch=targetPitch=tilt
    release();v.set(0,0)
    stepDelta=0;phase=0;sway=0
    camera.position.set(feet.x,1.65+grade(d)+ctx.snow.value,-d)
    camera.rotation.set(pitch,yaw,0,'YXZ')
  }
  const reset=()=>{if(a.scenic)ui.cinema();go()}
  reset()
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(e.code==='Escape'){ui.close();if(a.scenic)ui.cinema();document.exitPointerLock?.();return}
    if(e.target.matches('input,select')&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))return
    if(e.target.matches('button')&&e.code==='Space'&&e.target.matches(':focus-visible'))return
    if(downCodes.includes(e.code)){keys.add(e.code);awake();e.preventDefault()}
    if(e.repeat)return
    switch(e.code){
      case 'KeyR':reset();break
      case 'KeyH':if(a.scenic)ui.cinema();else ui.hide();break
      case 'Space':ui.cinema();e.preventDefault();break
      case 'KeyF':a.snapshot=true;break
    }
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  addEventListener('blur',release)
  let drag=null,previousX=0,previousY=0,traveled=0
  function rotate(x,y,k){
    targetYaw-=x*k
    targetPitch=clamp(targetPitch-y*k,-1.48,1.48)
  }
  document.addEventListener('mousemove',e=>{
    if(document.pointerLockElement===canvas)rotate(e.movementX,e.movementY,.00185)
  })
  canvas.addEventListener('pointerdown',e=>{
    if(drag!==null || e.button!==0)return
    canvas.focus()
    awake()
    if(document.pointerLockElement===canvas){document.exitPointerLock();return}
    drag=e.pointerId;previousX=e.clientX;previousY=e.clientY;traveled=0
    canvas.setPointerCapture(drag)
  })
  canvas.addEventListener('pointermove',e=>{
    if(drag!==e.pointerId)return
    const dx=e.clientX-previousX,dy=e.clientY-previousY
    traveled+=Math.abs(dx)+Math.abs(dy)
    previousX=e.clientX;previousY=e.clientY
    rotate(dx,dy,e.pointerType==='mouse'?.0033:.0045)
  })
  canvas.addEventListener('pointercancel',()=>drag=null)
  canvas.addEventListener('pointerup',e=>{
    if(drag!==e.pointerId)return
    drag=null
    if(traveled>6)return
    if(e.pointerType==='mouse'){
      try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
    }else{
      if(performance.now()-lastTap<350){if(a.scenic)ui.cinema();else if(ui.hidden)ui.hide()}
      lastTap=performance.now()
    }
  })
  function joystick(e){
    if(!pad.hasPointerCapture(e.pointerId))return
    const rect=pad.getBoundingClientRect()
    stick.set((e.clientX-rect.left-52)/39,(e.clientY-rect.top-52)/39).clampLength(0,1)
    pad.firstElementChild.style.transform='translate('+stick.x*32+'px,'+stick.y*32+'px)'
  }
  pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);awake();joystick(e)}
  pad.onpointermove=joystick
  pad.onlostpointercapture=release

  function resolve(){
    const radius=.24
    feet.y=clamp(feet.y,-64,3)
    for(let k=0;k<3;k++){
      const center=cx(-feet.y)
      feet.x=clamp(feet.x,center-2.19,center+2.19)
      for(const o of obstacles){
        const hw=o.hx||0,hd=o.hz||0,r=(o.r||0)+radius
        const dx=feet.x-o.x,dz=feet.y-o.z
        if(Math.abs(dx)>hw+r||Math.abs(dz)>hd+r)continue
        const x=dx-clamp(dx,-hw,hw),z=dz-clamp(dz,-hd,hd),len=Math.hypot(x,z)
        if(len>0&&len<r){
          feet.x+=x*(r/len-1)
          feet.y+=z*(r/len-1)
        }else if(len===0){
          if(hw-Math.abs(dx)<hd-Math.abs(dz))feet.x=o.x+Math.sign(dx||1)*(hw+r)
          else feet.y=o.z+Math.sign(dz||1)*(hd+r)
        }
      }
    }
  }
  const has=(a,b)=>Number(keys.has(a)||keys.has(b))
  function update(dt,t){
    yaw=damp(yaw,targetYaw,19,dt)
    pitch=damp(pitch,targetPitch,19,dt)
    const right=stick.x+has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')
    const ahead=-stick.y+has('KeyW','ArrowUp')-has('KeyS','ArrowDown')
    const speed=(a.scenic?0:has('ShiftLeft','ShiftRight')?2.75:1.39)/Math.max(1,Math.hypot(right,ahead))
    const c=Math.cos(yaw),sn=Math.sin(yaw)
    v.x=damp(v.x,(right*c-ahead*sn)*speed,7,dt)
    v.y=damp(v.y,(-right*sn-ahead*c)*speed,7,dt)
    const x0=feet.x,z0=feet.y
    feet.addScaledVector(v,dt)
    resolve()
    const x=feet.x,z=feet.y,dx=x-x0,dz=z-z0
    const delta=Math.hypot(dx,dz)
    a.speed=delta/Math.max(.001,dt)
    stepDelta+=delta
    const stride=.59+clamp((a.speed-1.4)*.13,0,.18)
    phase+=delta*Math.PI/stride
    if(stepDelta>=stride){
      stepDelta-=stride
      left=!left
      const dir=Math.atan2(-dx,-dz)
      const px=x+(left?-.105:.105)*Math.cos(dir),pz=z-(left?-.105:.105)*Math.sin(dir)
      ground.step(px,pz,dir+(left?.08:-.08),left)
      sound.step(px,pz,ground.surface(px,pz))
    }
    sway=damp(sway,clamp(a.speed/1.45)*s.bob,7,dt)
    const bob=Math.sin(phase)*sway*.033
    const height=grade(-z)+1.65+ctx.snow.value+sway*.032*Math.sin(2*phase)+s.bob*Math.sin(1.68*t)*.006
    camera.position.set(x+bob*c,height,z-bob*sn)
    camera.rotation.set(pitch+sway*.003*Math.sin(2*phase)+s.bob*.0017*Math.sin(1.68*t)+(a.scenic?.014*Math.sin(t*.3):0),
      yaw+(a.scenic?.08*Math.sin(t*.15):0),bob*-.19,'YXZ')
    const fov=damp(camera.fov,s.fov-(a.scenic?4:0),5,dt)
    if(Math.abs(camera.fov-fov)>.0001){camera.fov=fov;camera.updateProjectionMatrix()}
  }
  return {update,reset,go}
}
