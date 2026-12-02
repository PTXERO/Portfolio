// Shared GLSL chunks. Everything in the kit is shaded with the same light
// model so sprites, grass and props sit in one picture.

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

export const LIGHT = /* glsl */ `
uniform vec3 uRight,uUp,uBack,uSunDir,uSunColor,uSkyColor,uGroundColor;
uniform vec3 uPointPos[4],uPointColor[4];
uniform float uPointRange[4];
uniform float uTexel,uTime,uRim;
uniform mat4 uViewProj;
float kitDepth(vec3 p){vec4 c=uViewProj*vec4(p,1.0);return clamp(c.z/c.w*.5+.5,0.0,1.0);}
// Snap a world point to the screen's pixel lattice (camera right/up axes).
vec3 kitSnap(vec3 o){
  float a=dot(o,uRight),b=dot(o,uUp);
  return o+uRight*(floor(a/uTexel+.5)*uTexel-a)+uUp*(floor(b/uTexel+.5)*uTexel-b);
}
// albedo and result are linear. metal: 0 or 1. shadow: 0..1 sun visibility.
vec3 kitShade(vec3 albedo,vec3 n,vec3 p,float metal,float shadow){
  vec3 v=uBack;
  vec3 fill=mix(uGroundColor,uSkyColor,clamp(n.y*.5+.5,0.0,1.0));
  vec3 rad=albedo*fill;
  float ndl=max(dot(n,uSunDir),0.0);
  rad+=albedo*ndl*uSunColor*shadow*(1.0-.5*metal);
  vec3 h=normalize(v+uSunDir);
  rad+=uSunColor*pow(max(dot(n,h),0.0),28.0)*metal*shadow*1.4;
  // Rim: silhouette edges that lean toward the sun pick up a bright lip.
  float edge=pow(1.0-max(dot(n,v),0.0),3.0);
  rad+=mix(albedo,vec3(1.0),.3)*uSunColor*edge*clamp(dot(n,uSunDir)*.5+.5,0.0,1.0)*uRim*shadow;
  for(int i=0;i<4;i++){
    vec3 d=uPointPos[i]-p;float len=length(d),r=uPointRange[i];
    if(r<=0.0||len>=r)continue;
    float att=1.0-len/r;att*=att;
    // Wrapped, so ground lit from a low lamp does not fall straight to black.
    rad+=albedo*max(dot(n,d/max(len,1e-3))*.65+.35,0.0)*uPointColor[i]*att;
    rad+=uPointColor[i]*pow(max(dot(n,normalize(v+d/max(len,1e-3))),0.0),28.0)*metal*att;
  }
  // Soft knee so highlights roll off instead of clipping to white.
  return rad/(1.0+max(vec3(0.0),rad-vec3(.8)));
}
`;
