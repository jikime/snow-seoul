import {Vector3} from 'three'
export function cx(d){return 2*(1-Math.cos(d*.115))-.075*d}
export function grade(d){return .044*d}
export function road(d,side=0,offset=0){return new Vector3(cx(d)+side*offset,grade(d),-d)}
export const poles=[[-6,1],[5.8,-1],[18,1],[31,-1],[43,1],[56,-1],[69,1],[80,-1]]
export const trees=[[3.2,1],[11,-1],[15,1],[23,-1],[30,1],[37,-1],[44,-1],[52,1],[61,-1],[68,1]]
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt))
export function random(seed) {
  return () => ((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export function environment(ctx) {
  const {settings:s, state:a}=ctx
  let next = 7, strength=0, until=0, clock=0
  const sun=[[0,.28],[5,.31],[6,.44],[7,.88],[8,1.9],[10,2.4],[16,2.1],[17,1.58],[17.67,1],[18.25,.50],[19,.35],[24,.28]]
  return (dt,t)=>{
    clock+=dt
    if(clock>10){s.hour=(s.hour+clock/3600*3)%24;clock=0}
    let j=1
    while(j<sun.length-1&&s.hour>sun[j][0])j++
    const [h0,b0]=sun[j-1], [h1,b1]=sun[j]
    a.daylight=(b0+(b1-b0)*(s.hour-h0)/(h1-h0))*s.brightness
    a.time=t
    if(t>next){
      next=t+12+Math.random()*26
      strength=.3+Math.random()*.7
      until=t+1.7+Math.random()*3
    }
    a.gust=damp(a.gust,t<until?strength:0,1.25,dt)
    const angle=s.direction*Math.PI/180+Math.sin(t*.13)*.23
    const speed=s.wind*(1+a.gust*1.8+.17*Math.sin(t*.39))
    a.wind.set(Math.cos(angle)*speed,Math.sin(angle)*speed)
    a.weather=s.snowfall*(.96+.14*Math.sin(.15*t)+.08*Math.cos(.37*t)+.16*a.gust)
    s.depth=Math.min(18,s.depth+dt*a.weather*.002)
    ctx.snow.value=s.depth*.01
  }
}
