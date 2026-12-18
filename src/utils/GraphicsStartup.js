// Renderer startup is deliberately bounded: normal quality, then a low-power
// non-antialiased attempt. A device without WebGL2 remains unsupported.
export function createGraphicsRenderer(create, {lowPower=false}={}){
 const profiles=lowPower?[{alpha:true,antialias:false,powerPreference:'low-power'}]:[
  {alpha:true,antialias:true,powerPreference:'default'},
  {alpha:true,antialias:false,powerPreference:'low-power'}
 ];
 let failure;
 for(const options of profiles){
  try{return {renderer:create(options),lowPower:!options.antialias};}
  catch(error){failure=error;}
 }
 throw new Error('WebGL 2 renderer initialization failed',{cause:failure});
}
