// 표준 빌드에서 외부 요청이 없는 단일 파일을 만든다. 이 버전은 JPEG 표면을 쓴다.
import {readFile,writeFile,readdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const read=path=>readFile('dist/'+path,'utf8')
const data=async (name,type)=>'data:'+type+';base64,'+(await readFile('dist/'+name)).toString('base64')
const assets={}
for(const [dir,ext,mime] of [['houses','jpg','image/jpeg'],['audio','wav','audio/wav']]){
  for(const file of await readdir('dist/'+dir)){
    if(file.endsWith('.'+ext))assets['./'+dir+'/'+file]=await data(dir+'/'+file,mime)
  }
}
const license=await read('THREE-LICENSE.txt')
let html=await read('index.html')
const js=html.match(/<script[^>]+src="([^"]+)"[^>]*><\/script>/)
const css=html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/)
const code=(await read(js[1])).replaceAll('</script','<\\/script')
const style=await read(css[1])
assert.equal(Object.keys(assets).length,28)
html=html.replace('./snow.svg',await data('snow.svg','image/svg+xml'))
  .replace(js[0],()=>'<script>window.snowAssets='+JSON.stringify(assets)+'</script>\n<script type="module">'+code+'</script>')
  .replace(css[0],()=>'<style>'+style+'</style>')
  .replace('</html>',()=> '<!--\n'+(license)+'-->\n</html>')
await writeFile('SnowTown.html',html)
console.log('SnowTown.html · '+(Buffer.byteLength(html)/1048576).toFixed(1)+' MiB')
