// Shared GLSL chunks. Everything in the kit is shaded with the same light
// model so sprites, grass and props sit in one picture.
import * as THREE from 'three';

export const MAX_POINTS = 6;

export const UTIL = /* glsl */ `
const float KIT_BAYER[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float kitBayer(ivec2 p){return KIT_BAYER[(p.y&3)*4+(p.x&3)]/16.0;}
// Integer hash: four independent values in 0..1 per lattice cell.
vec4 kitHash(ivec2 c){
  uvec2 q=uvec2(c)*uvec2(1597334673u,3812015801u);
  uint n=(q.x^q.y)*1597334673u;
  uvec4 v=uvec4(n,n*2246822519u+1u,n*3266489917u+7u,n*668265263u+13u);
  v^=v>>15u;v*=2246822519u;v^=v>>13u;v*=3266489917u;v^=v>>16u;
  return vec4(v)/4294967295.0;
}
float kitNoise(vec2 x){
  vec2 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
  float a=kitHash(ivec2(i)).x,b=kitHash(ivec2(i)+ivec2(1,0)).x;
  float c=kitHash(ivec2(i)+ivec2(0,1)).x,d=kitHash(ivec2(i)+ivec2(1,1)).x;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
vec3 kitOctDecode(vec2 e){
  vec2 f=e*2.0-1.0;vec3 n=vec3(f,1.0-abs(f.x)-abs(f.y));
  if(n.z<0.0)n.xy=(1.0-abs(n.yx))*vec2(n.x>=0.0?1.0:-1.0,n.y>=0.0?1.0:-1.0);
  return normalize(n);
}
`;

// GLSL ES 3.0 only lets sampler arrays be indexed by constants, so the cube
// lookup is spelled out one light at a time.
// Shadow maps are read with textureLod: an explicit level needs no screen-space
// gradients, which some GPU drivers (Direct3D above all) cannot take inside
// loops and branches, and otherwise compile very slowly or not at all.
const cubeChain = Array.from({ length: MAX_POINTS }, (_, i) => `if(i==${i})return textureLod(uPointShadow[${i}],d,0.0).r;`).join('');

export const LIGHT = /* glsl */ `
#define KIT_POINTS ${MAX_POINTS}
uniform vec3 uRight,uUp,uBack,uSunDir,uSunColor,uSkyColor,uGroundColor;
uniform vec3 uPointPos[KIT_POINTS],uPointColor[KIT_POINTS];
uniform float uPointRange[KIT_POINTS];
uniform samplerCube uPointShadow[KIT_POINTS];
uniform sampler2D uSunShadow;uniform mat4 uSunShadowMat;
uniform float uSunDepth,uSunSpan,uSunSoft,uPointSoft,uShadows;
uniform float uTexel,uTime,uRim;
// Index of a light this surface carries itself (a held lantern): that light
// passes through its holder instead of being blocked by it. -1 for none.
uniform float uOwnLight;
uniform mat4 uViewProj;
// Samples taken for a soft shadow edge, at most 8 (stage.setTier lowers it for a slower machine).
uniform int uTaps;
const vec2 KIT_DISK[8]=vec2[8](vec2(-.61,.27),vec2(.19,.71),vec2(.78,.11),vec2(.34,-.52),vec2(-.29,-.83),vec2(-.87,-.33),vec2(-.12,.08),vec2(.61,.66));
float kitDepth(vec3 p){vec4 c=uViewProj*vec4(p,1.0);return clamp(c.z/c.w*.5+.5,0.0,1.0);}
// Snap a world point to the screen's pixel lattice (camera right/up axes).
vec3 kitSnap(vec3 o){
  float a=dot(o,uRight),b=dot(o,uUp);
  return o+uRight*(floor(a/uTexel+.5)*uTexel-a)+uUp*(floor(b/uTexel+.5)*uTexel-b);
}
// Two stable random numbers for the screen pixel a world point lands on.
vec2 kitPixelNoise(vec3 w){return kitHash(ivec2(floor(vec2(dot(w,uRight),dot(w,uUp))/uTexel))).xy;}
// How much of the sun reaches p (0..1). The penumbra widens with the gap
// between the caster and the surface, so shadows are crisp where an object
// touches the ground and soft where they fall far away. Each pixel turns its
// sample pattern by its own angle, which stipples the penumbra.
float kitSunVis(vec3 p,vec3 n,vec2 rnd){
  if(uShadows<.5)return 1.0;
  vec4 q=uSunShadowMat*vec4(p+n*.06,1.0);vec3 s=q.xyz*.5+.5;
  if(s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0||s.z>1.0)return 1.0;
  float a=rnd.x*6.2832,ca=cos(a),sa=sin(a);mat2 rot=mat2(ca,sa,-sa,ca);
  float bias=.05/uSunDepth,reach=.4/uSunSpan,sum=0.0,count=0.0;
  for(int i=0;i<8;i++){
    if(i>=uTaps)break;
    float d=textureLod(uSunShadow,s.xy+rot*KIT_DISK[i]*reach,0.0).r;
    if(d<s.z-bias){sum+=d;count+=1.0;}
  }
  if(count<.5)return 1.0;
  float gap=(s.z-sum/count)*uSunDepth,radius=clamp(gap*uSunSoft,.015,.4)/uSunSpan,vis=0.0;
  for(int i=0;i<8;i++){if(i>=uTaps)break;vis+=step(s.z-bias,textureLod(uSunShadow,s.xy+rot*KIT_DISK[i]*radius,0.0).r);}
  return uTaps==8?vis/8.0:vis/float(uTaps);              // (all eight: build 19 to the last bit)
}
float kitCube(int i,vec3 d){${cubeChain}return 1.0;}
// How much of point light i reaches p. The lamp is a small glowing ball, not
// a point: first find how far the blockers are, then blur by how much of the
// ball they hide, so shadows are sharp at contact and widen with distance.
float kitPointVis(int i,vec3 p,vec3 n,vec2 rnd){
  if(uShadows<.5)return 1.0;
  vec3 d=p+n*.05-uPointPos[i];float len=length(d),ref=(len-.07)/uPointRange[i];
  vec3 a=normalize(cross(d,vec3(.31,.9,.29))),b=normalize(cross(d,a));
  float t=rnd.y*6.2832,ct=cos(t),st=sin(t);mat2 rot=mat2(ct,st,-st,ct);
  float search=min(len*.35,.7),blk=0.0,hits=0.0;
  for(int k=0;k<8;k++){
    if(k>=uTaps)break;
    vec2 o=rot*KIT_DISK[k]*search;float z=kitCube(i,d+a*o.x+b*o.y);
    if(z<ref){blk+=z;hits+=1.0;}
  }
  if(hits<.5)return 1.0;
  blk/=hits;
  float spread=clamp(uPointSoft*(ref-blk)/max(blk,.02),.012,len*.6),vis=0.0;
  for(int k=0;k<8;k++){if(k>=uTaps)break;vec2 o=rot*KIT_DISK[k]*spread;vis+=step(ref,kitCube(i,d+a*o.x+b*o.y));}
  return uTaps==8?vis/8.0:vis/float(uTaps);              // (all eight: build 19 to the last bit)
}
// albedo and result are linear. metal: 0 or 1. sunVis from kitSunVis.
// A shadow here is never painted on: it is simply a light that did not arrive,
// so every light casts its own and the darkness depends on that light alone.
vec3 kitShade(vec3 albedo,vec3 n,vec3 p,float metal,float sunVis,vec2 rnd){
  vec3 v=uBack;
  vec3 fill=mix(uGroundColor,uSkyColor,clamp(n.y*.5+.5,0.0,1.0));
  vec3 rad=albedo*fill;
  float ndl=max(dot(n,uSunDir),0.0);
  rad+=albedo*ndl*uSunColor*sunVis*(1.0-.5*metal);
  vec3 h=normalize(v+uSunDir);
  rad+=uSunColor*pow(max(dot(n,h),0.0),28.0)*metal*sunVis*1.4;
  // Rim: silhouette edges that lean toward the sun pick up a bright lip.
  float edge=pow(1.0-max(dot(n,v),0.0),3.0);
  rad+=mix(albedo,vec3(1.0),.3)*uSunColor*edge*clamp(dot(n,uSunDir)*.5+.5,0.0,1.0)*uRim*sunVis;
  for(int i=0;i<KIT_POINTS;i++){
    vec3 d=uPointPos[i]-p;float len=length(d),r=uPointRange[i];
    if(r<=0.0||len>=r)continue;
    float att=1.0-len/r;att*=att;
    vec3 l=d/max(len,1e-3);
    // Wrapped, so ground lit from a low lamp does not fall straight to black.
    float wrap=max(dot(n,l)*.65+.35,0.0);
    if(wrap*att<.004)continue;
    float vis=float(i)==uOwnLight?1.0:kitPointVis(i,p,n,rnd);
    rad+=albedo*wrap*uPointColor[i]*att*vis;
    rad+=uPointColor[i]*pow(max(dot(n,normalize(v+l)),0.0),28.0)*metal*att*vis;
  }
  // Soft knee so highlights roll off instead of clipping to white.
  return rad/(1.0+max(vec3(0.0),rad-vec3(.8)));
}
`;

// --- the wind ---------------------------------------------------------------------------------------------------------
// One wind for everything that moves in it: the grass, and any sprite told to sway (trees, bushes, reeds, corn).
// Its uniforms live in stage.uniforms, put there by kitWind(stage):
//   uWind     how hard it blows (0 still, 1 a breeze, 2.5 and more a gale)
//   uWindDir  which way, over the ground (x, z)
//   uSide     which way a plant leans on the screen: 1 to the right, -1 to the left
//   uGustA, uGustB, uGustOn   where the gusts have got to. With uGustOn 0 they drift downwind with the clock, as they
//             always have (and then turning the wind makes the whole field leap); a page that turns the wind sets
//             uGustOn to 1 and moves the two offsets itself, a little each frame (see kitWind's comment).
// Needs UTIL and LIGHT before it (kitNoise, kitHash, uTime).
export const WIND = /* glsl */ `
uniform float uWind,uSide,uGustOn;uniform vec2 uWindDir,uGustA,uGustB;
// How gusty it is at a place on the ground (x, z in world units): a smooth field, gusts about six units across.
float kitGust(vec2 g){
  if(uGustOn>.5)return kitNoise(g*.16-uGustA)*.75+kitNoise(g*.5-uGustB)*.25;
  return kitNoise(g*.16-uWindDir*uTime*.7)*.75+kitNoise(g*.5-uWindDir*uTime*1.3)*.25;
}
// How far a plant rooted at g leans, in texels at the height it was told (see createSprite's sway): the gust where it
// stands, a sway of its own on top (rate in radians a second, its phase from where it stands, so that no two plants of a
// wood move in step), and in a gale a steady push besides. amount is how far it leans in a gust of an ordinary breeze.
float kitSway(vec2 g,float gust,float amount,float rate){
  float phase=kitHash(ivec2(floor(g*8.0))).y*6.2832;
  float w=uWind*gust*(1.0+.3*sin(uTime*rate+phase))+.25*max(0.0,uWind-1.0);
  return clamp(amount*uSide*w,-8.0,8.0);
}
`;

// The wind's uniforms on a stage, made the first time they are asked for. To turn the wind smoothly, a page sets
// uGustOn to 1 and each frame moves the gusts on downwind: uGustA += dir*0.7*k*dt and uGustB += dir*1.3*k*dt, where
// k = 0.5 + 0.5*min(uWind, 2) (1 in a breeze: the speed they drift at with the clock).
export function kitWind(stage) {
  const u = stage.uniforms;
  if (!u.uGustOn) Object.assign(u, {
    uWind: { value: 1 }, uWindDir: { value: new THREE.Vector2(0.8, 0.6) }, uSide: { value: 1 },
    uGustA: { value: new THREE.Vector2() }, uGustB: { value: new THREE.Vector2() }, uGustOn: { value: 0 },
  });
  return u;
}

// The same arithmetic in JavaScript, for what has to follow a sway on the CPU (a swaying tree's shadow caster).
// kitHash's first two values, bit for bit as the shader makes them.
function hash2(x, y, which) {
  const n = Math.imul((Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801 | 0)) >>> 0, 1597334673) >>> 0;
  let v = which ? (Math.imul(n, 2246822519 | 0) + 1) >>> 0 : n;
  v = (v ^ (v >>> 15)) >>> 0; v = Math.imul(v, 2246822519 | 0) >>> 0; v = (v ^ (v >>> 13)) >>> 0; v = Math.imul(v, 3266489917 | 0) >>> 0; v = (v ^ (v >>> 16)) >>> 0;
  return v / 4294967295;
}
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, 0), b = hash2(ix + 1, iy, 0), c = hash2(ix, iy + 1, 0), d = hash2(ix + 1, iy + 1, 0), ab = a + (b - a) * fx;
  return ab + (c + (d - c) * fx - ab) * fy;
}
// kitGust and kitSway, given the stage's uniforms.
export function gustAt(u, x, z) {
  let ax, az, bx, bz;
  if (u.uGustOn.value > 0.5) { ax = u.uGustA.value.x; az = u.uGustA.value.y; bx = u.uGustB.value.x; bz = u.uGustB.value.y; }
  else { const d = u.uWindDir.value, t = u.uTime.value; ax = d.x * t * 0.7; az = d.y * t * 0.7; bx = d.x * t * 1.3; bz = d.y * t * 1.3; }
  return noise(x * 0.16 - ax, z * 0.16 - az) * 0.75 + noise(x * 0.5 - bx, z * 0.5 - bz) * 0.25;
}
export function swayAt(u, x, z, amount, rate) {
  const phase = hash2(Math.floor(x * 8), Math.floor(z * 8), 1) * 6.2832, wind = u.uWind.value;
  const w = wind * gustAt(u, x, z) * (1 + 0.3 * Math.sin(u.uTime.value * rate + phase)) + 0.25 * Math.max(0, wind - 1);
  return Math.max(-8, Math.min(8, amount * u.uSide.value * w));
}
