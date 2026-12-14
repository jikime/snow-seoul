import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
await mkdir('models',{recursive:true})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-gpu']})
try{
  const p=await browser.newPage({viewport:{width:800,height:540}})
  p.on('pageerror',console.error)
  p.on('console',v=>{if(v.type()==='error')console.error(v.text())})
  await p.goto((process.env.URL||'http://127.0.0.1:5173/')+'?inspect')
  await p.waitForFunction(()=>window.alley?.state.ready)
  await p.waitForTimeout(560)
  for(const n of ['homes','street']){
    const output=p.waitForEvent('download',{timeout:60000})
    console.log(n,await p.evaluate(async name=>(await import('/tools/geometry.js')).save(name),n))
    await (await output).saveAs('models/'+n+'.glb')
  }
}finally{await browser.close()}
