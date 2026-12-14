import {Vector3} from 'three'
import {grade, road, trees} from './world.js'

export function soundscape(ctx){
  let audio,master,enabled=false,touched=false,engine,wind
  const {settings:s,car,state:a,camera}=ctx, samples=new Map()
  const forward=new Vector3(),up=new Vector3(0,1,0)
  const choose=arr=>arr[Math.floor(Math.random()*arr.length)]
  const set=(obj,attr,x)=>{if(obj[attr])obj[attr].value=x}
  function position(obj,p){
    if(obj.positionX){
      set(obj,'positionX',p.x);set(obj,'positionY',p.y);set(obj,'positionZ',p.z)
    }else obj.setPosition(p.x,p.y,p.z)
  }
  function sample(name){
    const path='./audio/'+name+'.wav'
    if(!samples.has(name))samples.set(name,fetch(window.snowAssets?.[path]??path).then(r=>r.arrayBuffer()).then(data=>audio.decodeAudioData(data)))
    return samples.get(name)
  }
  function emit(name,p,level,loop=false,cutoff=3800,rate=1){
    if(!audio||!enabled&&!loop)return
    const src=audio.createBufferSource(),low=audio.createBiquadFilter(),gain=audio.createGain()
    const pan=audio.createPanner()
    src.loop=loop
    pan.panningModel='equalpower'
    pan.distanceModel='inverse'
    pan.refDistance=1.5
    pan.rolloffFactor=1.32
    position(pan,p)
    low.type='lowpass'
    low.frequency.value=cutoff
    gain.gain.value=level
    src.playbackRate.value=rate
    src.connect(low).connect(pan).connect(gain).connect(master)
    sample(name).then(buffer=>{
      src.buffer=buffer
      src.start(0,loop?Math.random()*buffer.duration:0)
      src.onended=()=>{src.disconnect();low.disconnect();pan.disconnect();gain.disconnect()}
    }).catch(err=>console.warn('소리 파일을 열 수 없습니다',name,err))
    return {gain,pan,src}
  }
  function boot(){
    audio=new AudioContext()
    master=audio.createGain()
    master.gain.value=0
    master.connect(audio.destination)
    engine=emit('idle',car.pos,.38,true,480)
    wind=emit('wind',camera.position,.18,true,1750)
    for(const d of [0,28,54]){
      emit('wind',road(d,-1,3),.34,true,820,.75+Math.random()*.32)
      emit('traffic',road(d,1,12),.38,true,620,.81+Math.random()*.27)
    }
    for(const [d,side] of trees)emit('twigs',road(d,side,2.35).addScaledVector(up,3.9),.18,true,3290,.75+Math.random()*.42)
    ctx.vents.forEach((p,i)=>{if(i%2===0)emit('heater',p,.115,true,450)})
    ctx.windows.filter(w=>!w.sensor).forEach((w,i)=>{
      if(i%3===0)emit('room'+(i%2),w.pos,.115,true,790,.8+Math.random()*.31)
    })
    document.addEventListener('visibilitychange',()=>{if(document.hidden)audio.suspend();else if(enabled)audio.resume()})
  }
  function enable(on){
    touched=true
    enabled=on
    if(on){
      if(!audio)boot()
      audio.resume()
      if(s.volume===0)s.volume=.45
    }
    ctx.ui.syncSound(on)
  }
  const events=[
    ['clump',8,21,.24,()=>choose(ctx.vents)||road(20)],
    ['drip',4,11,.2,()=>road(-camera.position.z+Math.random()*7-3,choose([-1,1]),2.19)],
    ['bark',17,43,.67,()=>road(-camera.position.z+Math.random()*13,choose([-1,1]),12)]
  ]
  let next=[7,2,12]
  ctx.onSnowDrop=p=>emit('clump',p,.26,false,3500,.89+Math.random()*.27)
  return {get enabled(){return enabled},get touched(){return touched},enable,
    step(x,z,type){
      emit(type+Math.floor(Math.random()*3),new Vector3(x,grade(-z),z),.72,false,type==='wet'?4900:6500,.88+Math.random()*.29)
    },
    update(dt,t){
      if(!audio)return
      master.gain.setTargetAtTime(enabled?s.volume:0,audio.currentTime,.05)
      if(!enabled)return
      const listener=audio.listener,p=camera.position
      camera.getWorldDirection(forward)
      position(listener,p)
      if(listener.forwardX){
        set(listener,'forwardX',forward.x);set(listener,'forwardY',forward.y);set(listener,'forwardZ',forward.z)
      }else listener.setOrientation(forward.x,forward.y,forward.z,0,1,0)
      position(engine.pan,car.pos)
      position(wind.pan,p)
      wind.gain.gain.setTargetAtTime(.062+.086*a.wind.length(),audio.currentTime,.25)
      events.forEach(([clip,min,range,level,origin],i)=>{
        if(t>next[i]){
          next[i]=t+min+Math.random()*range
          emit(clip,origin(),level,false,clip==='bark'?1350:4200,.82+Math.random()*.28)
        }
      })
    }
  }
}
