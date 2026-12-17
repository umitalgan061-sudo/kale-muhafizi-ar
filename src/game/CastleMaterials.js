import * as THREE from 'three';
const timber=new Set([0x73503a,0x61442f]);
const metal=new Set([0x34383a,0x92918a]);
const slate=new Set([0x454e51,0x302c28]);
export function atlasUV(color,u,v){
  const tile=timber.has(color)?1:metal.has(color)?2:slate.has(color)?3:0;
  // Reserve four texels around each 64x64 tile to reduce mip bleeding.
  return [(tile%2)*.5+(4+Math.max(0,Math.min(1,u))*55)/128,
    (1-Math.floor(tile/2))*.5+(4+Math.max(0,Math.min(1,v))*55)/128];
}
export function createCastleMaterialMaps(){
  const loader=new THREE.TextureLoader();
  const load=(name,srgb=false)=>{
    const t=loader.load(import.meta.env.BASE_URL+'textures/castle/'+name+'.png');
    if(srgb)t.colorSpace=THREE.SRGBColorSpace;
    t.anisotropy=2;return t;
  };
  return {map:load('albedo',true),normalMap:load('normal'),roughnessMap:load('roughness')};
}
