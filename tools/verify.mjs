// npm run build && npm run check. Playwright runs against the compiled project.
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {mkdir, writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='docs/screenshots/'
await mkdir(out,{recursive:true})
const origin=process.env.URL||'http://127.0.0.1:46173/'
let srv,browser
const stats={errors:[],performance:[],checks:[]}
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms))
const w=1600,h=960
const shots=[
  ['02-lamp',4,-.03,.41,.894],
  ['03-roofs',32.2,.86,.935,.57],
  ['04-home',.1,.33,.8,.012],
  ['05-headlights',8.5,-.7,-.016,-.056],
  ['07-ice',.08,-.2,.22,-.63],
  ['08-bend',26.5,.26,.22,.026],
  ['09-tree',1.46,-.63,-1.04,.39],
  ['10-return',63.7,-.2,3.04,.046],
  ['11-store',7.7,-.41,.725,.184],
  ['12-laundry',40,.42,-.67,.17]
]
const passed=msg=>{stats.checks.push(msg);console.log('✓',msg)}
async function launchPage(mobile=false){
  const page=await browser.newPage(mobile?{viewport:{width:393,height:852},hasTouch:true,isMobile:true,deviceScaleFactor:2}:{viewport:{width:w,height:h}})
  page.setDefaultTimeout(15000)
  page.on('pageerror',error=>{console.error(error);stats.errors.push(error.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());stats.errors.push(m.text())}})
  page.on('response',res=>{if(res.status()>=400)stats.errors.push(res.url()+' '+res.status())})
  await page.goto(origin+'?inspect')
  await page.waitForFunction(()=>window.alley?.state.ready)
  await page.waitForTimeout(1300)
  return page
}
async function photo(page,name){
  await page.screenshot({path:out+name+'.jpg',quality:96})
}
async function perf(page,mobile){
  await page.waitForTimeout(980)
  const row=await page.evaluate(async mobile=>{
    const t=[],calls=[],tris=[],r=alley.renderer
    await new Promise(end=>requestAnimationFrame(function step(time){
      t.push(time);calls.push(r.info.render.calls);tris.push(r.info.render.triangles)
      if(time-t[0]<3200)requestAnimationFrame(step)
      else end()
    }))
    const delta=t.slice(1).map((x,i)=>x-t[i]).sort((a,b)=>a-b)
    return {mobile,quality:alley.settings.quality,resolution:[r.domElement.width,r.domElement.height],
      durationMs:Math.round(t.at(-1)-t[0]),frames:t.length-1,fps:+(1000*(t.length-1)/(t.at(-1)-t[0])).toFixed(2),
      p95ms:+delta[Math.floor(.95*delta.length)].toFixed(2),drawCalls:[Math.min(...calls),Math.max(...calls)],
      triangles:[Math.min(...tris),Math.max(...tris)],textures:r.info.memory.textures,geometries:r.info.memory.geometries}
  },mobile)
  stats.performance.push(row)
  console.log(row)
}
// Walk uphill using real keyboard actions. Steer via drag rather than setting world coordinates.
async function walk(page){
  await page.keyboard.press('r')
  await page.mouse.move(700,410);await page.mouse.down()
  await page.keyboard.down('Shift');await page.keyboard.down('w')
  const route=[[-2,-.02],[5,-.32],[11.4,-.28],[12.9,.76],[18,.74],[21,-.18],[32,.02],[37,.5],[42,.53],[47,0],[66,0]]
  function x(d){
    const i=route.findIndex(([m])=>m>d)
    const [a,from]=route[i-1],[b,to]=route[i]
    return from+(d-a)/(b-a)*(to-from)+2*(1-Math.cos(.115*d))-.075*d
  }
  const start=Date.now()
  let mouseX=700,yaw=-.033,next=5
  while(Date.now()-start<41500){
    const [pos,d]=await page.evaluate(()=>[alley.camera.position.x,-alley.camera.position.z])
    if(d>63.25)break
    if(d>next){console.log('보행',d.toFixed(1));next+=10}
    const desired=-Math.atan2(x(d+1.05)-pos,1.05)
    const dx=Math.round((yaw-desired)/.0033)
    yaw-=dx*.0033
    mouseX+=dx
    await page.mouse.move(mouseX,410)
    await page.waitForTimeout(54)
  }
  await page.keyboard.up('w');await page.keyboard.up('Shift');await page.mouse.up()
  await page.waitForTimeout(600)
  const end=await page.evaluate(()=>({x:alley.camera.position.x,d:-alley.camera.position.z,carD:-alley.car.pos.z,audio:alley.sound.enabled}))
  stats.route=end
  console.log('보행 결과',end)
  assert(end.d>63&&end.carD<17.1&&end.audio)
  passed('키보드와 마우스로 입구에서 끝까지 보행, 승용차 서행과 환경음')
}
async function desktop(){
  const p=await launchPage()
  stats.browser=browser.version()
  stats.gpu=await p.evaluate(()=>{const gl=alley.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)})
  await photo(p,'00-interface')
  await p.keyboard.press('h')
  await p.waitForTimeout(430)
  await photo(p,'01-entrance')
  if(!process.env.FAST)await walk(p)
  await p.keyboard.press('r')
  await p.waitForTimeout(500)
  const firstZ=await p.evaluate(()=>alley.camera.position.z)
  assert(Math.abs(firstZ-.85)<.01)
  await p.keyboard.down('w');await p.waitForTimeout(3400);await p.keyboard.up('w')
  await p.waitForTimeout(300)
  assert(await p.evaluate(()=>alley.camera.position.z<-2.35))
  // Look back down at the path just traversed, retaining the stamped height map.
  await p.mouse.move(160,165);await p.mouse.down();await p.mouse.move(1112,434,{steps:12});await p.mouse.up()
  await p.waitForTimeout(620);await photo(p,'06-footprints')
  passed('보행과 뒤돌아보기, R 원위치')
  for(const [name,...pose] of shots){
    await p.evaluate(v=>alley.player.go(...v),pose)
    await p.waitForTimeout(790)
    await photo(p,name)
  }
  await p.keyboard.press('r')
  await p.keyboard.press('h')
  await p.keyboard.press('Space')
  assert(await p.evaluate(()=>alley.state.scenic&&alley.ui.hidden))
  await p.keyboard.press('Space')
  const download=p.waitForEvent('download')
  await p.keyboard.press('f')
  const pic=await download
  assert((await pic.suggestedFilename()).endsWith('.png'))
  assert.equal(await pic.failure(),null)
  passed('H 안내 숨김, 감상 모드 전환, F PNG 저장')
  await p.waitForTimeout(2200)
  for(let i=0;i<7;i++){
    await p.click('#weather');await p.locator('#presets button').nth(i).click()
    await p.waitForTimeout(960)
    await photo(p,'preset-'+i)
  }
  await p.click('#weather');await p.locator('#presets button').nth(1).click()
  await p.click('#tune')
  await p.waitForTimeout(400)
  await photo(p,'13-settings')
  for(const tab of await p.locator('#tabs button').all()){
    await tab.click()
    const changed=await p.locator('#fields input').evaluateAll(inputs=>inputs.every(input=>{
      const before=alley.settings[input.id]
      input.value=Number(input.min)+(Number(input.max)-Number(input.min))*.32
      input.dispatchEvent(new Event('input',{bubbles:true}))
      return before!==alley.settings[input.id]&&alley.settings[input.id]===Number(input.value)
    }))
    assert(changed)
  }
  await p.click('#defaults')
  await p.check('#showFps')
  await p.click('#tune')
  await p.waitForTimeout(800)
  assert((await p.textContent('#fps')).includes('FPS'))
  passed('날씨 프리셋 7개, 환경 슬라이더 12개, 초기화와 FPS')
  await p.click('#sound')
  assert.equal(await p.evaluate(()=>alley.sound.enabled),false)
  await p.click('#sound')
  assert.equal(await p.evaluate(()=>alley.sound.enabled),true)
  await p.click('#view',{position:{x:700,y:410}})
  await p.waitForTimeout(200)
  stats.pointerLock=await p.evaluate(()=>Boolean(document.pointerLockElement))
  await p.keyboard.press('Escape')
  await p.waitForTimeout(150)
  assert(await p.evaluate(()=>!document.pointerLockElement))
  passed('음소거 전환, Esc 마우스 해제')
  for(const q of [0,1,2,3]){
    await p.click('#tune')
    await p.selectOption('#quality',{index:q})
    assert.equal(await p.evaluate(()=>alley.settings.quality),q)
    await p.click('#tune')
    await perf(p,false)
  }
  const snapshots=[]
  for(let cycle=0;cycle<3;cycle++){
    for(const d of [0,15,31,47,63,42,23,0]){
      await p.evaluate(d=>alley.player.go(d,d===15?.82:0),d)
      await p.waitForTimeout(140)
    }
    snapshots.push(await p.evaluate(()=>({...alley.renderer.info.memory,programs:alley.renderer.info.programs.length})))
  }
  stats.memory=snapshots
  assert.deepEqual(snapshots[1],snapshots[2])
  passed('여덟 지점 3회 순환 후 지오메트리, 텍스처 및 프로그램 수 안정')
  await p.close()
}
async function mobile(){
  const p=await launchPage(true)
  await photo(p,'14-mobile')
  await perf(p,true)
  const session=await p.context().newCDPSession(p)
  const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]})
  await touch('touchStart',85,765);await touch('touchMove',85,720);await sleep(1200);await touch('touchEnd')
  await touch('touchStart',145,340);await touch('touchMove',284,360);await touch('touchEnd')
  await sleep(400)
  assert(await p.evaluate(()=>alley.camera.position.z<0&&Math.abs(alley.camera.rotation.y)>.25))
  await p.tap('#tune')
  await photo(p,'15-mobile-settings')
  await p.tap('#cinema')
  await p.touchscreen.tap(220,410);await p.touchscreen.tap(220,410)
  assert(await p.evaluate(()=>!alley.state.scenic&&!alley.ui.hidden))
  passed('모바일 화면에서 터치 이동, 회전, 설정, 감상 모드 복귀')
  await p.close()
}
try{
  if(!process.env.URL){
    assert(existsSync('dist/index.html'),'npm run build 명령을 먼저 실행해 주세요.')
    srv=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--port','46173','--host','127.0.0.1','--strictPort'],{stdio:'inherit'})
    for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break}catch{}await sleep(140)}
  }
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-gpu']})
  if(!process.env.MOBILE)await desktop()
  await mobile()
  assert.equal(stats.errors.length,0)
  await writeFile('docs/measurements.json',JSON.stringify(stats,null,2)+'\n')
}finally{
  await browser?.close()
  srv?.kill()
}
