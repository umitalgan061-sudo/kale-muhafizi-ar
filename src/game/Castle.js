import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CastleRegions, sections } from './CastleRegions.js';
import { createCastleMaterialMaps, atlasUV } from './CastleMaterials.js';
import { CastleRubble } from './CastleRubble.js';
import { ElementalStatus } from './ElementalStatus.js';

// Bake geometry per damage section, not per individual stone. Original procedural art.
export class Castle {
  constructor(game) {
    this.game = game;
    this.health = this.maxHealth = 100;
    this.regions = new CastleRegions();
    this.elemental=new ElementalStatus();
    this.showBoard = true;
    this.regionMeshes = {};
    this.flagTime = 0;
  }
  async init() {
    this.mesh = new THREE.Group();
    this.mesh.matrixAutoUpdate = false;
    this.game.scene.add(this.mesh);
    this.maps = createCastleMaterialMaps();
    this.rubble = new CastleRubble(this.game, this.mesh);
    let parts = [], seed=749;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const palette=[0x938879,0xa89b86,0x8f8372,0xb2a18c,0x9c9283,0x827b70];
    const part = (geometry,color,x,y,z,angle=0) => {
      const g=geometry.index?geometry.toNonIndexed():geometry;
      if(g!==geometry)geometry.dispose();
      const tint=new THREE.Color(color), colors=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i);
      g.setAttribute('color',new THREE.BufferAttribute(colors,3));
      const uv=g.attributes.uv;
      if(uv) for(let i=0;i<uv.count;i++){const [u,v]=atlasUV(color,uv.getX(i),uv.getY(i));uv.setXY(i,u,v);}
      g.rotateY(angle).translate(x,y,z);parts.push(g);
    };
    const box=(x,y,z,w,h,d,color,angle=0)=>part(new THREE.BoxGeometry(w,h,d),color,x,y,z,angle);
    const stone=()=>palette[Math.floor(random()*palette.length)];
    const finish=(id)=>{
      const geo=mergeGeometries(parts);parts.forEach(g=>g.dispose());parts=[];
      const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:.03,...this.maps,normalScale:new THREE.Vector2(.45,.45)}));
      this.mesh.add(mesh);this.regionMeshes[id]=mesh;
    };
    const wall=(id,x,z,length,angle,gate=false)=>{
      const h=.13, thickness=.027, co=Math.cos(angle),si=Math.sin(angle);
      const place=(u,y,v,w,b,d,color)=>box(x+co*u+si*v,y,z-si*u+co*v,w,b,d,color,angle);
      const rows=6, rowH=h/rows;
      for(let row=0;row<rows;row++){
        const n=Math.ceil(length/.033),cell=length/n;
        for(let i=0;i<n;i++){
          const u=-length/2+(i+.5)*cell;
          if(gate&&Math.abs(u)<.042&&row<4)continue;
          place(u,(row+.5)*rowH,0,cell-.0015,rowH-.0015,thickness+(random()-.5)*.004,stone());
        }
      }
      place(0,h+.004,0,length,.012,thickness+.012,0xa79b86);
      for(let u=-length/2+.017;u<length/2;u+=.034)place(u,h+.023,0,.021,.027,thickness+.004,stone());
      finish(id);
    };
    wall('front',0,.098,.286,0,true);wall('back',0,-.098,.286,0);
    wall('east',.143,0,.196,Math.PI/2);wall('west',-.143,0,.196,Math.PI/2);
    // Individual timber planks, dark iron braces, studs and a stone arch.
    for(let i=0;i<7;i++){
      const x=(i-3)*.009;
      box(x,.043,.109,.0083,.085,.018,i%2?0x73503a:0x61442f);
    }
    for(const y of [.022,.064]){
      box(0,y,.122,.065,.008,.008,0x34383a);
      for(const x of [-.024,0,.024])part(new THREE.SphereGeometry(.003,5,4),0x92918a,x,y,.127);
    }
    for(let i=0;i<9;i++){
      const a=i*Math.PI/8;
      box(Math.cos(a)*.041,.065+Math.sin(a)*.035,.113,.013,.015,.024,stone(),0);
    }
    finish('gate');
    const tower=(id,x,z,h,r,keep=false)=>{
      // Circular courses of individually colored masonry, with dark mortar gaps.
      part(new THREE.CylinderGeometry(r*.96,r*1.04,h,12),0x655e55,x,h/2,z);
      const rows=Math.ceil(h/.023),height=h/rows;
      for(let row=0;row<rows;row++){
        for(let i=0;i<12;i++){
          const angle=(i+(row%2)*.5)*Math.PI/6;
          const radius=r*(1.025-.035*row/rows);
          box(x+radius*Math.sin(angle), (row+.5)*height,z+radius*Math.cos(angle),
            r*.50,height-.0017,.009,stone(),angle);
        }
      }
      part(new THREE.CylinderGeometry(r*1.17,r*1.1,.017,12),0xa59a87,x,h,z);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        box(x+r*Math.sin(a),h+.017,z+r*Math.cos(a),.020,.026,.016,stone(),a);
      }
      // Muted slate roof and dark arrow slits.
      if(keep)part(new THREE.ConeGeometry(r*1.1,r*1.45,12),0x454e51,x,h+r*.72+.018,z);
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2;
        box(x+(r+.006)*Math.sin(a),h*.72,z+(r+.006)*Math.cos(a),.010,.031,.005,0x302c28,a);
      }
      finish(id);
    };
    tower('ne',.143,.097,.172,.041);tower('nw',-.143,.097,.172,.041);
    tower('se',.143,-.097,.204,.043);tower('sw',-.143,-.097,.204,.043);
    tower('keep',0,-.016,.263,.065,true);
    // A small cloth flag is animated only by simulation time.
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.002,.002,.078,6),new THREE.MeshStandardMaterial({color:0x584f43,roughness:.8}));
    pole.position.set(0,.402,-.016);this.mesh.add(pole);
    this.flag=new THREE.Mesh(new THREE.PlaneGeometry(.07,.033,6,2),new THREE.MeshStandardMaterial({color:0x7e2631,roughness:1,side:THREE.DoubleSide}));
    this.flag.position.set(.035,.422,-.016);this.mesh.add(this.flag);
    this.flagPole=pole;
    this.flagRest=this.flag.geometry.attributes.position.array.slice();
    this.mesh.add(makeContactShadow());
    this.archery = new THREE.Group();
    const timber = new THREE.MeshStandardMaterial({color:0x765038,roughness:.9});
    const iron = new THREE.MeshStandardMaterial({color:0x626a73,metalness:.6,roughness:.55});
    for(const x of [-.18,.18]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.038,.25,.038),timber);
      post.position.set(x,.125,.02);this.archery.add(post);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(.075,.025,.075),timber);
      deck.position.set(x,.25,.02);this.archery.add(deck);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(.044,.06,4),iron);
      cap.position.set(x,.31,.02);this.archery.add(cap);
    }
    this.archery.visible=false;this.mesh.add(this.archery);
    this.elementTowers={};
    for(const [id,x,color] of [['fireTower',-.21,0xef6731],['iceTower',.21,0x8deaff]]){
      const group=new THREE.Group(),base=new THREE.Mesh(new THREE.CylinderGeometry(.026,.035,.16,8),timber);
      base.position.y=.08;group.add(base);
      const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.025,1),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.5,roughness:.45}));
      orb.position.y=.18;group.add(orb);group.position.set(x,0,-.045);group.visible=false;this.mesh.add(group);this.elementTowers[id]=group;
    }
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x56e4ff,
        transparent: true,
        opacity: 0.34,
        wireframe: true,
        depthWrite: false,
      }),
    );
    this.mesh.add(this.shieldMesh);
    this.setShield(false);
    this.board = makeBoard();
    this.game.scene.add(this.board);
    this.mesh.visible = this.board.visible = false;
  }
  show(visible) {
    this.mesh.visible = visible;
    if(!visible)this.rubble.clear();
    this.refreshBoard();
  }
  refreshBoard(){
    this.board.visible=this.mesh.visible&&this.game.mode!=='xr'&&(this.game.mode!=='camera'||this.showBoard);
    this.board.material.opacity=this.game.mode==='camera'?.32:1;
  }
  update(dt) {
    if (this.game.mode === 'camera') {
      this.mesh.matrix.copy(this.game.surfaceTracker.modelCorrection);
      this.mesh.matrixWorldNeedsUpdate = true;
    } else this.mesh.updateMatrix();
    this.archery.visible = (this.game.defense?.levels.archery ?? 0)>0;
    for(const [id,group] of Object.entries(this.elementTowers))group.visible=(this.game.defense?.levels[id]??0)>0;
    this.refreshBoard();
    this.rubble.update(dt);
    for(const mesh of Object.values(this.regionMeshes))mesh.material.emissive.multiplyScalar(Math.exp(-dt*12));
    if(dt>0){this.flagTime+=dt;const p=this.flag.geometry.attributes.position;
      for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(this.flagTime*5+this.flagRest[i*3]*60)*.006*(this.flagRest[i*3]+.035)/.07);
      p.needsUpdate=true;
    }
  }
  flash() {
    const mesh=this.regionMeshes[this.lastRegion??'keep'];
    mesh.material.emissive.setHex(0x9d3b18);
  }
  setShield(active) {
    this.shieldMesh.visible = Boolean(active);
  }
  updateVisualDamage() {
    for(const [id,mesh] of Object.entries(this.regionMeshes)){
      const ratio=this.regions.ratio(id);
      mesh.material.color.setRGB(.65+.35*ratio,.51+.49*ratio,.46+.54*ratio);
      // A ruined section sinks to a low stump instead of remaining intact.
      mesh.scale.y=.24+.76*Math.min(1,ratio*2);
      mesh.visible=ratio>0||id!=='gate';
    }
    this.flag.visible=this.flagPole.visible=this.regions.ratio('keep')>.35;
  }
  setHealth(value,region){
    this.lastRegion=Object.hasOwn(sections,region)?region:'keep';
    const before={...this.regions.hp};
    this.regions.setTotal(value,this.lastRegion);this.health=this.regions.total;
    for(const id of Object.keys(sections)){
      if(before[id]>0&&this.regions.hp[id]===0)this.rubble.collapse(id);
      else if(before[id]===0&&this.regions.hp[id]>0)this.rubble.removeRegion(id);
    }
    this.updateVisualDamage();
  }
  cleanup(){
    this.rubble.cleanup();
    const geometries=new Set(),materials=new Set(),textures=new Set(Object.values(this.maps));
    for(const root of [this.mesh,this.board]){root?.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});this.game.scene.remove(root);}
    for(const mat of materials){if(mat.map)textures.add(mat.map);mat.dispose();}
    for(const geo of geometries)geo.dispose();for(const tex of textures)tex.dispose();
  }
  reset() {
    this.rubble.clear();
    this.elemental.clear();
    this.health = this.maxHealth;
    this.regions.reset();this.lastRegion='keep';this.flagTime=0;
    this.setShield(false);
    this.archery.visible=false;
    for(const group of Object.values(this.elementTowers))group.visible=false;
    for(const mesh of Object.values(this.regionMeshes))mesh.material.emissive.setHex(0);
    this.mesh.matrix.identity();
    this.updateVisualDamage();
  }
}

// A soft contact shadow follows the rigid base, even on a non-3:2 tabletop.
// Bake once so this does not require real-time shadow maps on phones.
function makeContactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 204;
  const c = canvas.getContext('2d');
  c.fillStyle = '#110e19';
  c.shadowColor = '#110e19';
  c.shadowBlur = 18;
  c.fillRect(53, 50, 150, 104);
  for (const x of [56, 200])
    for (const y of [54, 150]) {
      c.beginPath();
      c.arc(x, y, 23, 0, Math.PI * 2);
      c.fill();
    }
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.512, 0.408),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      opacity: 0.49,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

function makeBoard() {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const c = canvas.getContext('2d');
  const grass = c.createRadialGradient(600, 380, 20, 600, 400, 690);
  grass.addColorStop(0, '#649966');
  grass.addColorStop(1, '#17504e');
  c.fillStyle = grass;
  c.fillRect(0, 0, 1200, 800);
  c.fillStyle = '#13243848';
  for (let i = 0; i < 9; i++) {
    c.beginPath();
    c.moveTo(600, 400);
    c.lineTo(0, 0);
    c.lineTo(230, 0);
    c.fill();
    c.translate(600, 400);
    c.rotate((2 * Math.PI) / 9);
    c.translate(-600, -400);
  }
  c.fillStyle = '#d3ffb933';
  for (let i = 0; i < 1100; i++)
    c.fillRect(Math.random() * 1200, Math.random() * 800, Math.random() * 8 + 1, 4);
  c.strokeStyle = '#f9d990';
  c.lineWidth = 7;
  c.strokeRect(5, 5, 1190, 790);
  c.lineWidth = 2;
  c.strokeRect(18, 18, 1164, 764);
  for (const x of [30, 1170])
    for (const y of [30, 770]) {
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      c.fillStyle = '#ffce63';
      c.fillRect(-12, -12, 24, 24);
      c.restore();
    }
  c.strokeStyle = '#ffe2aa80';
  c.lineWidth = 4;
  c.setLineDash([15, 11]);
  c.beginPath();
  c.arc(600, 400, 217, 0, Math.PI * 2);
  c.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0;
  plane.renderOrder = -1;
  return plane;
}
