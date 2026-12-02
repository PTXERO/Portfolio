// Shared GLSL chunks. Everything in the kit is shaded with the same light
// model so sprites, grass and props sit in one picture.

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
    float d=textureLod(uSunShadow,s.xy+rot*KIT_DISK[i]*reach,0.0).r;
    if(d<s.z-bias){sum+=d;count+=1.0;}
  }
  if(count<.5)return 1.0;
  float gap=(s.z-sum/count)*uSunDepth,radius=clamp(gap*uSunSoft,.015,.4)/uSunSpan,vis=0.0;
  for(int i=0;i<8;i++)vis+=step(s.z-bias,textureLod(uSunShadow,s.xy+rot*KIT_DISK[i]*radius,0.0).r);
  return vis/8.0;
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
    vec2 o=rot*KIT_DISK[k]*search;float z=kitCube(i,d+a*o.x+b*o.y);
    if(z<ref){blk+=z;hits+=1.0;}
  }
  if(hits<.5)return 1.0;
  blk/=hits;
  float spread=clamp(uPointSoft*(ref-blk)/max(blk,.02),.012,len*.6),vis=0.0;
  for(int k=0;k<8;k++){vec2 o=rot*KIT_DISK[k]*spread;vis+=step(ref,kitCube(i,d+a*o.x+b*o.y));}
  return vis/8.0;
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
