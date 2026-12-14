import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-gpu']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:768},offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,330))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.goto(pathToFileURL('SnowTown.html').href+'?inspect')
  await page.waitForFunction(()=>window.alley?.state.ready,null,{timeout:15000})
  await page.waitForTimeout(900)
  await page.keyboard.down('w')
  await page.waitForTimeout(1700)
  await page.keyboard.up('w')
  console.log('단일 파일 확인',await page.evaluate(()=>[alley.state.fps,alley.camera.position.z,alley.sound.enabled]))
  assert(await page.evaluate(()=>alley.sound.enabled&&alley.camera.position.z<0))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
