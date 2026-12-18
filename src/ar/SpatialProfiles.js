// Dimension metadata never establishes world identity; only a verified native
// ARWorldMap anchor can authorize a restored iOS arena.
export function validProfileGeometry(v){
 if(!v||v.version!==1||![v.width,v.depth,v.scale].every(Number.isFinite))return false;
 const {width,depth,scale}=v;
 return width>=.28&&width<=3.1&&depth>=.25&&depth<=3.1&&width/depth>=.55&&width/depth<=3&&width*depth<=6&&
 Math.abs(scale-Math.sqrt(width*depth/1.5))<.001;
}
