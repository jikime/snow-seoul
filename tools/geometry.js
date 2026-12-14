// Dev-only export of neutral, static meshes for DCC programs.
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as T from 'three'

export async function save(name) {
  const root=new T.Scene(),copies=new Map()
  const tex=new T.TextureLoader()
  const attrs=new Map()
  function material(src,key){
    if(copies.has(src))return copies.get(src)
    const out=src.clone()
    if(src.map?.isCompressedTexture){
      const newMap=tex.loadAsync('./houses/'+key+'.jpg')
      const bump=tex.loadAsync('./houses/'+key+'-n.jpg')
      attrs.set(out,Promise.all([newMap,bump]).then(([color,n])=>{
        color.colorSpace=T.SRGBColorSpace
        for(const image of [color,n])image.wrapS=image.wrapT=T.RepeatWrapping
        out.map=color;out.normalMap=n
      }))
    }
    if(out.isMeshBasicMaterial)for(const c of ["r","g","b"])out.color[c]=Math.min(1,out.color[c])
    copies.set(src,out)
    return out
  }
  for(const object of window.alley.scene.children){
    const home=object.name.startsWith('주택 ')
    if(name==='homes'?!home:(!object.isGroup||!object.name))continue
    const item=object.clone()
    item.visible=true
    item.traverse(mesh=>{
      if(!mesh.isMesh)return
      mesh.visible=mesh.material.visible
      mesh.geometry=mesh.geometry.clone()
      mesh.geometry.deleteAttribute('cover')
      mesh.material=material(mesh.material,mesh.name.slice(3).split('-')[0])
      const c=mesh.geometry.attributes.color
      if(c){
        for(let i=0;i<c.array.length;i++)c.array[i]=Math.min(1,c.array[i])
      }
    })
    root.add(item)
  }
  await Promise.all(attrs.values())
  const bytes=await new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:true})
  const gltf=await new GLTFLoader().parseAsync(bytes,'')
  let meshes=0,triangles=0
  gltf.scene.traverse(obj=>{
    if(obj.isMesh){
      meshes++
      triangles+=obj.geometry.index.count/3
    }
  })
  if(!meshes)throw new Error('빈 모델입니다.')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}))
  link.download=name+'.glb'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  return {meshes,triangles,bytes:bytes.byteLength}
}
