import * as T from 'three';

// One luminous window atlas per tint, shared across the instanced towers.
export function facades(colors){
 return colors.map((color,i)=>{
  const c=document.createElement('canvas');c.width=128;c.height=256;
  const ctx=c.getContext('2d');ctx.fillStyle='#010207';ctx.fillRect(0,0,128,256);
  for(let y=0;y<16;y++)for(let x=0;x<8;x++){
   const k=Math.abs(Math.sin(34*x+13*y+i*731)*43758)%1;
   ctx.fillStyle=k<.54?'#030712':k<.75?'#152746':k<.89?['#82dfff','#f8caaa','#87afff','#ff98d3'][i]:'#ffe2b7';
   ctx.fillRect(x*16+3,y*16+4,10,8)
  }
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({color,metalness:.31,roughness:.27,emissive:'white',emissiveMap:texture,emissiveIntensity:1.55})
 })
}

export function panorama({city,group,box,orb,inst,glow}){
 const g=group(city),warm=glow('#ffb160'),cool=glow('#638fff');
 // Retain the harbour channel and the eastern expansion corridor.
 for(let i=0;i<3;i++){
  const land=group(g);land.rotation.y=i*Math.PI/2;
  box(land,'#132747',0,-1.2,-126,352,1.9,91);
  for(let j=-11;j<=11;j++){
   const x=j*14;
   box(land,'#27395a',x,-.18,-130,4,.07,94);
   for(const z of [-88,-104,-132,-146]){
    box(land,j%2?cool:warm,x,-.1,z,10,.05,.22);
    const h=3+Math.abs(Math.sin(j*3.1+z*.8))*8;
    box(land,'#273455',x+6,h/2-1,z-6,7,h,7);
    box(land,'#46597c',x+6,h-1,z-6,7.3,.28,7.3)
   }
  }
 }
 for(let s of [-1,1]){
  const p=group(g,34*s,0,34);
  for(let i=-1;i<=1;i++){
   for(let j of [-1,1]){
    let beam=box(p,'#243253',j*5.9,4.2,i*3.4,.37,9,.61);
    beam.rotation.z=j*.24;
    box(p,s===1?cool:warm,j*5.62,4.2,i*3.4,.09,9,.64).rotation.z=j*.24
   }
   box(p,'#223756',0,8.48,i*3.4,10,.54,.67);
   box(p,s===1?cool:warm,0,8.21,i*3.4,9.8,.12,.43)
  }
 }
 inst(g);g.traverse(o=>o.castShadow=false);
 const xyz=[];
 for(let i=0;i<480;i++)xyz.push(Math.sin(i*37)*14,Math.abs(Math.sin(i*51.7))*8,Math.cos(i*713)*14);
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 const petals=new T.Points(geo,new T.PointsMaterial({color:'#ffbbdc',size:.105,transparent:true,opacity:.85,depthWrite:false}));
 petals.position.set(-53,0,-53);city.add(petals);
 return (time,quality,cam)=>{
  petals.visible=quality>0&&cam.position.distanceToSquared(petals.position)<2400;
  if(petals.visible){petals.rotation.y=time*.076;petals.position.y=.6*Math.sin(time*.7)}
 }
}
