const glyphs={
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  snow:'M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m10 14-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1',
  down:'m6 9 6 6 6-6',sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',shrink:'M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5',
  mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0ZM12 6v4',
  mute:'M3 9h4l5-4v14l-5-4H3Zm13 0 6 6m0-6-6 6',
  sound:'M3 9h4l5-4v14l-5-4H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  check:'m5 12 4 4L19 6',
  flurry:'M7 15a4 4 0 0 1-.9-7.9A6 6 0 0 1 17.6 8a3.5 3.5 0 1 1 0 7ZM8 19h.1M12 21h.1M16 19h.1',
  wind:'M2 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3',
  night:'M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5Z',
  dawn:'M3 17h18M6 21h12M7 14a5 5 0 0 1 10 0M12 3v3M4 6l2 2m12 0 2-2',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M19 5l-1.4 1.4',
  tree:'m12 2-6 8h3l-5 7h16l-5-7h3ZM12 17v5'
}
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[n]+'"/></svg>'
const $=id=>document.getElementById(id)
const clock=h=>[Math.floor(h)%24,Math.floor(h%1*60+.0001)].map(v=>String(v).padStart(2,'0')).join(':')
const presets=[
  ['첫눈','flurry',.38,.73,.21,15,2,.024,17.2,1.08,.87,.12],
  ['함박눈','snow',1,1,.55,15,5.5,.034,17+40/60,1,1,0],
  ['폭설','wind',2,1.12,2.8,24,11,.079,17.81,.97,1.26,-.17],
  ['새벽 골목','dawn',0,.88,.14,-22,8,.041,6.4,1.12,.68,-.47],
  ['크리스마스 이브','tree',1.07,1.23,.38,48,7,.028,18.6,1,1.32,.35],
  ['한겨울 밤','night',.62,.86,.46,-8,4,.03,21,1,1.25,-.18],
  ['눈 내린 아침','sun',.12,.63,.26,-14,9,.018,8.5,1,.26,.27]
]
const weatherKeys=['snowfall','size','wind','direction','depth','fog','hour','brightness','lamps','temp']
const conditions=k=>({...Object.fromEntries(weatherKeys.map((key,i)=>[key,presets[k][i+2]])),christmas:k===4})
export function defaults(quality){
  return {...conditions(1),fov:74,bob:.6,volume:.45,quality,fps:false}
}
const groups=[
  [['snowfall','강설량',0,2.4,.01],['size','눈송이 크기',.4,2,.01],['wind','바람 세기',0,4,.05,'m/s'],['direction','바람 방향',-180,180,1,'°'],['depth','쌓인 눈',0,18,.1,'cm'],['fog','안개 밀도',.006,.1,.001]],
  [['hour','시각',0,23.98,.01,'시각'],['brightness','주변 밝기',.3,1.7,.01],['lamps','가로등 밝기',0,2,.01],['temp','색온도',-1,1,.01,'K']],
  [['fov','시야각',70,85,1,'°'],['bob','카메라 흔들림',0,1,.01],['volume','환경음 크기',0,1,.01]]
]
export function interfaceUI(ctx){
  const {settings:s,state:a}=ctx,initial={...s}
  document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
  const popupMap={weather:'presets',tune:'panel'}
  let preset=1,tab=0,timer,hidden=false
  function notice(str){
    $('notice').textContent=str
    $('notice').classList.add('active')
    clearTimeout(timer)
    timer=setTimeout(()=>$('notice').classList.remove('active'),2000)
  }
  function popup(button){
    for(const [id,panel] of Object.entries(popupMap)){
      const show=button===id&&$(panel).hidden
      $(panel).hidden=!show
      $(id).setAttribute('aria-expanded',show)
    }
  }
  Object.keys(popupMap).forEach(k=>$(k).onclick=()=>popup(k))
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.palette'))popup()})
  function showWeather(){
    $('weatherName').textContent=presets[preset][0]
    $('weather').firstElementChild.innerHTML=icon(presets[preset][1])
    $('presets').innerHTML=''
    presets.forEach(([name,glyph],i)=>{
      const b=document.createElement('button')
      b.innerHTML=icon(glyph)+name+(preset===i?icon('check'):'')
      if(i===preset)b.classList.add('selected')
      b.onclick=()=>{preset=i;Object.assign(s,conditions(i));popup();showWeather();fields();update()}
      $('presets').append(b)
    })
  }
  function fields(){
    $('fields').innerHTML=''
    for(const [key,label,min,max,step,unit] of groups[tab]){
      const el=document.createElement('label');el.className='field'
      el.innerHTML='<div>'+label+'<output></output></div><input aria-label="'+label+'" type="range">'
      const input=el.querySelector('input')
      Object.assign(input,{min,max,step,value:s[key],id:key})
      const paint=()=>{
        let x=s[key]
        el.querySelector('output').value=unit==='시각'?clock(x):unit==='K'?Math.round(5800+2000*x)+' K':unit?Number(x.toFixed(2))+' '+unit:Math.round(x*(key==='fog'?1000:100))+'%'
        input.style.setProperty('--percent',100*(x-min)/(max-min)+'%')
      }
      input.refresh=()=>{input.value=s[key];paint()}
      input.oninput=()=>{s[key]=Number(input.value);paint();update();if(key==='volume')ctx.sound.enable(s.volume>0)}
      paint();$('fields').append(el)
    }
    $('quality').selectedIndex=s.quality;$('showFps').checked=s.fps
  }
  showWeather();fields()
  const tabs=[...$('tabs').children]
  tabs.forEach((b,i)=>b.onclick=()=>{tab=i;tabs.forEach((t,j)=>t.classList.toggle('selected',i===j));fields()})
  $('defaults').onclick=()=>{Object.assign(s,initial);preset=1;showWeather();fields();update()}
  $('quality').onchange=e=>s.quality=e.target.selectedIndex
  $('showFps').onchange=e=>s.fps=e.target.checked
  $('full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{notice('이 브라우저에서는 전체 화면을 지원하지 않아요')}
  }
  if(!document.fullscreenEnabled)$('full').hidden=true
  document.onfullscreenchange=()=>$('full').innerHTML=icon(document.fullscreenElement?'shrink':'expand')
  $('sound').onclick=()=>ctx.sound.enable(!ctx.sound.enabled)
  function syncSound(on){
    const b=$('sound')
    b.innerHTML=icon(on?'sound':'mute')
    b.title=on?'환경음 끄기':'환경음 켜기';b.setAttribute('aria-label',b.title)
  }
  syncSound(false)
  function hide(){
    hidden=!hidden;popup();$('hud').classList.toggle('hidden',hidden)
  }
  function cinema(){
    a.scenic=!a.scenic
    popup()
    if(a.scenic!==hidden)hide()
    if(a.scenic)notice(matchMedia('(pointer:coarse)').matches?'화면을 두 번 눌러 돌아오기':'Space 키로 산책 계속하기')
  }
  $('cinema').onclick=cinema
  $('reset').onclick=()=>{ctx.player.reset();popup()}
  $('save').onclick=()=>{a.snapshot=true;popup()}
  function update(){
    document.querySelector('time').textContent=clock(s.hour)
    for(const key of ['hour','depth','volume']){
      const el=$(key)
      if(el&&!el.matches(':active'))el.refresh()
    }
    $('fps').textContent=s.fps?(a.fps||0)+' FPS':''
    document.querySelector('.meta').childNodes.forEach(n=>{if(n.nodeType===3&&n.textContent.includes('월'))n.textContent=s.christmas?'12월 24일':'12월 15일'})
  }
  return {hide,cinema,notice,update,syncSound,close:()=>popup(),get hidden(){return hidden}}
}
