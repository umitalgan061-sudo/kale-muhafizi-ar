import * as THREE from 'three';
export const WIDTH=32,HEIGHT=24;
export function validDepth(d,timestamp){
 return !!d&&d.width===WIDTH&&d.height===HEIGHT&&d.timestamp===timestamp&&Array.isArray(d.mm)&&d.mm.length===WIDTH*HEIGHT&&d.mm.every(x=>Number.isInteger(x)&&x>=0&&x<=12000);
}
export function conservativeDepth(values){
 if(values.length!==4||values.some(v=>!Number.isFinite(v)||v<100||v>12000))return null;
 const lo=Math.min(...values),hi=Math.max(...values);
 return hi-lo<=Math.max(80,hi*.08)?hi+Math.max(60,hi*.03):null;
}
// Encode integer millimetres in RGBA8, zero means unknown. Native sampling
// is aligned to top-left viewport coordinates; GL fragment origin is bottom-left.
export function encodeDepth(d,bytes){
 for(let i=0;i<d.mm.length;i++){const v=d.mm[i];bytes[i*4]=v&255;bytes[i*4+1]=v>>8;bytes[i*4+2]=0;bytes[i*4+3]=255;}
}
const shaderDecl=`
uniform sampler2D kaleDepthMap;
uniform vec2 kaleBufferSize;
uniform vec4 kaleDepthProjection;
uniform float kaleDepthEnabled;
float kaleDepthAt(vec2 uv){
 vec2 q=texture2D(kaleDepthMap,clamp(uv,vec2(0.0),vec2(1.0))).rg;
 return floor(q.x*255.0+0.5)+256.0*floor(q.y*255.0+0.5);
}
bool kaleBehindReal(){
 if(kaleDepthEnabled<0.5)return false;
 vec2 uv=vec2(gl_FragCoord.x/kaleBufferSize.x,1.0-gl_FragCoord.y/kaleBufferSize.y);
 vec2 halfCell=vec2(0.5/32.0,0.5/24.0);
 float a=kaleDepthAt(uv-halfCell), b=kaleDepthAt(uv+vec2(halfCell.x,-halfCell.y));
 float c=kaleDepthAt(uv+vec2(-halfCell.x,halfCell.y)),d=kaleDepthAt(uv+halfCell);
 float lo=min(min(a,b),min(c,d)),hi=max(max(a,b),max(c,d));
 if(lo<100.0||hi>12000.0||hi-lo>max(80.0,hi*0.08))return false;
 float z=-(hi+max(60.0,hi*0.03))*0.001;
 float w=kaleDepthProjection.z*z+kaleDepthProjection.w;
 if(w<=0.0)return false;
 float clip=(kaleDepthProjection.x*z+kaleDepthProjection.y)/w;
 return gl_FragCoord.z>clip*0.5+0.5;
}
`;
export function patchDepthShader(shader,uniforms){
 if(!shader.fragmentShader.includes('#include <clipping_planes_fragment>'))return false;
 Object.assign(shader.uniforms,uniforms);
 shader.fragmentShader=shaderDecl+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(kaleBehindReal()) discard;');
 return true;
}
export class NativeDepth{
 constructor(){
  this.bytes=new Uint8Array(WIDTH*HEIGHT*4);this.texture=new THREE.DataTexture(this.bytes,WIDTH,HEIGHT,THREE.RGBAFormat,THREE.UnsignedByteType);
  this.texture.minFilter=this.texture.magFilter=THREE.NearestFilter;this.texture.generateMipmaps=false;this.texture.needsUpdate=true;
  this.uniforms={kaleDepthMap:{value:this.texture},kaleBufferSize:{value:new THREE.Vector2(1,1)},kaleDepthProjection:{value:new THREE.Vector4()},kaleDepthEnabled:{value:0}};
  this.patched=new WeakSet();this.lastSeq=-1;this.active=false;
 }
 disable(){this.uniforms.kaleDepthEnabled.value=0;this.active=false;}
 update(scene,renderer,packet,enabled){
  this.disable();
  if(!enabled||!validDepth(packet?.depth,packet?.timestamp)||!packet?.projection)return;
  if(this.lastSeq!==packet.seq){encodeDepth(packet.depth,this.bytes);this.texture.needsUpdate=true;this.lastSeq=packet.seq;}
  if(!packet.depth.mm.some(v=>v>=100))return;
  renderer.getDrawingBufferSize(this.uniforms.kaleBufferSize.value);
  const m=packet.projection;this.uniforms.kaleDepthProjection.value.set(m[10],m[14],m[11],m[15]);
  scene.traverse(o=>{for(const mat of (Array.isArray(o.material)?o.material:[o.material])){
   if(!mat||mat.isShaderMaterial||this.patched.has(mat))continue;
   const previous=mat.onBeforeCompile,oldKey=mat.customProgramCacheKey();
   mat.onBeforeCompile=(shader,r)=>{previous.call(mat,shader,r);patchDepthShader(shader,this.uniforms);};
   mat.customProgramCacheKey=()=>oldKey+'|kale-native-depth-v1';mat.needsUpdate=true;this.patched.add(mat);
  }});
  this.uniforms.kaleDepthEnabled.value=1;this.active=true;
 }
}
