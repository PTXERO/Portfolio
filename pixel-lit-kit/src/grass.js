import * as THREE from 'three';
import { UTIL, LIGHT, WIND, kitWind } from './glsl.js?b=35';

const FRAG = /* glsl */ `${UTIL}${LIGHT}${WIND}
uniform sampler2D uMask;uniform vec4 uBounds;
uniform vec3 uBlade[4],uFlower[6],uSoil;
uniform float uFlowerCount,uSnow,uHasTint;uniform sampler2D uTint;
// The tufts' tone field (createGround's soft): its two scales and their weights, and how a blade's tone is read from it
// (gain, each blade's own share, offset).
uniform vec4 uTuftField;uniform vec3 uTuftTone;
uniform vec4 uPress[4];
// How tall a blade may grow (rows, at most MAXH) and how far it may lean (columns, at most 2): ground.shorten() lowers
// them for a slower machine.
uniform int uMaxH,uCols;
varying vec3 vWorld;
const int MAXH=6;
// Where on the ground (y=0) the centre of a screen-lattice cell lies.
vec2 groundOf(vec2 cell){
  float h=(cell.x+.5)*uTexel,v=(cell.y+.5)*uTexel,det=uRight.x*uUp.z-uRight.z*uUp.x;
  return vec2((h*uUp.z-uRight.z*v)/det,(uRight.x*v-uUp.x*h)/det);
}
vec4 maskAt(vec2 g){return textureLod(uMask,(g-uBounds.xy)/uBounds.zw,0.0);}
// How flat the grass is pressed at g: the first n of the four discs asked (4, or 0 where none is in reach: see main).
float pressAt(vec2 g,int n){
  float f=0.0;
  for(int i=0;i<n;i++)f=max(f,uPress[i].w*(1.0-smoothstep(uPress[i].z*.4,uPress[i].z,distance(g,uPress[i].xy))));
  return f;
}
void main(){
  // The grass is not geometry. Each screen pixel asks: is there a blade,
  // rooted at or below me, tall enough and leaning the right way to cover me?
  vec2 cell=floor(vec2(dot(vWorld,uRight),dot(vWorld,uUp))/uTexel);
  vec4 blade=vec4(-1.0);vec2 root=vec2(0.0);float rows=0.0,row=0.0,lean=0.0,gust=0.0;bool flower=false,stunt=uMaxH<MAXH||uCols<2;
  // Which blades need asking at all (build 30). The pixel used to ask all 35 round and below it (7 rows of 5 columns),
  // and nearly all of them said no for a reason that is known before any of them is asked. A blade k rows below leans
  // floor(bend*t*t+.5) columns, where bend=uWind*uSide*gust*(1+1.4*h.z)*tall/rows is clamped, and covers this pixel only
  // if that is the column it stands in. Three things bound it, for every blade at once:
  //   the way the wind leans: gust, h.z and tall are never below nought, so a blade leans the wind's way or not at all,
  //     and the columns on the other side cannot answer (they would need a lean of half a column the wrong way; the
  //     arithmetic's rounding is a ten-millionth of one);
  //   how hard it blows: gust and h.z are at most 1, so |bend| is at most "most" times the blade's height tall;
  //   the row: t=k/(height-1) is 0 in the pixel's own row, so there only the blade standing in it can answer. Higher up,
  //     where nothing presses the grass, height is tall and at least k+1, and bend*t*t is at most most*tall*k*k/
  //     ((tall-1)*(tall-1)), which is largest for the shortest blade that reaches, tall=k+1: most*(k+1). Where a foot may
  //     press the grass a blade can be shorter than it grew, t is at most 1 and tall at most "above", the rows the grass
  //     may grow and one for a flower: most*above.
  // A column is left out only if the lean it needs (half a column short of it, as the rounding has it) is beyond that
  // bound taken a twentieth too large and a fiftieth of a column more: no rounding on any graphics chip reaches so far.
  // Those asked are asked in the same order as before, so the first to say yes is the same blade, and the picture is the
  // same to the pixel.
  // All of that holds for a wind that is a plain number. One that is not (not a number at all, or beyond a million,
  // where the products above could overflow) bounds nothing: "plain" is then false (a number that is not a number
  // fails every comparison), and every column of every row is asked, as before build 30.
  int grown=stunt?uMaxH:MAXH;float way=uWind*uSide,most=abs(way)*2.4/float(grown),above=float(max(grown,2))+1.0;bool plain=abs(way)<1e6;
  // Is a foot's disc within reach of any blade this pixel may ask? The blades stand at most 2 columns and MAXH rows from
  // it on the screen: "span" on the ground, taken a tenth too far and a texel more. Beyond that every blade asked is
  // outside every disc, where pressAt is exactly 0 (smoothstep is 1 from the disc's edge on), so it need not be worked out.
  // A disc is passed over only where that is certain: it has a radius (above a millionth, so that the two edges
  // pressAt gives smoothstep are the right way round and apart: with a radius of nought or less its answer is not
  // defined, and one chip presses the whole field flat where another presses nothing); its strength and how far off
  // it lies are plain numbers; and it has no strength (pressAt then takes the larger of nought and something not
  // above nought) or its rim is further off than span. The test is written the other way round, "unless all of that,
  // ask", so that a number that is not a number, which fails every comparison, lands on asking: pressAt is then
  // worked out as before build 30.
  vec2 g0=groundOf(cell);int feet=0;
  float span=(2.0*length(uUp.xz)+float(MAXH)*length(uRight.xz))*uTexel/abs(uRight.x*uUp.z-uRight.z*uUp.x)*1.1+uTexel;
  for(int i=0;i<4;i++){
    float far=distance(g0,uPress[i].xy);
    if(!(uPress[i].z>1e-6&&abs(uPress[i].w)<1e6&&far<1e18&&(uPress[i].w<=0.0||far>=uPress[i].z+span)))feet=4;
  }
  // Roots lower on screen are nearer the lens: test those first.
  for(int k=min(uMaxH,MAXH);k>=0&&blade.x<0.0;k--){
    float reach=k==0&&plain?0.0:(most*(feet>0?above:float(k)+1.0))*1.05+.02;
    // (reach<.5 and reach<1.5 are false for a reach that is not a number: two columns, the widest. The wind's way cuts
    // a side off only for a plain wind that is certainly not blowing that way; nought leans nothing, so both go.)
    int cols=reach<.5?0:reach<1.5?1:2,lo=max(max(-2,-uCols),plain&&way>=0.0?0:-cols),hi=min(min(2,uCols),plain&&way<=0.0?0:cols);
    for(int du=lo;du<=hi;du++){
      ivec2 c=ivec2(cell)-ivec2(du,k);
      vec4 h=kitHash(c);
      // The tests below at their most lenient (the mask's grass is at most 1): a candidate that fails these fails them
      // too, so it is let go before the mask is read.
      if(h.x>=.921||float(k)>=3.0+floor(h.y*float(uMaxH-2)*1.001+.5))continue;
      vec2 g=groundOf(vec2(c));vec4 m=maskAt(g);
      if(h.x>=m.r*.92)continue;
      // (At full height the arithmetic is build 19's to the last bit: a division by the constant MAXH does not round as
      // one by a uniform does, so the shorter grass has lines of its own.)
      float tall=stunt?2.0+floor(h.y*float(uMaxH-2)*(.35+.65*m.r)+.5):2.0+floor(h.y*float(MAXH-2)*(.35+.65*m.r)+.5);
      bool bloom=h.w>1.0-.16*m.g;
      if(bloom)tall+=1.0;
      float height=max(1.0,floor(tall*(1.0-.75*pressAt(g,feet))+.5));
      if(float(k)>=height)continue;
      float gu=kitGust(g),bend=clamp(uWind*uSide*gu*(1.0+1.4*h.z)*tall/float(MAXH),-2.0,2.0);
      if(stunt)bend=clamp(uWind*uSide*gu*(1.0+1.4*h.z)*tall/float(uMaxH),-float(uCols),float(uCols));
      float t=float(k)/max(1.0,height-1.0);
      if(floor(bend*t*t+.5)!=float(du))continue;
      blade=h;root=g;rows=height;row=float(k);lean=bend;gust=gu;flower=bloom;break;
    }
  }
  if(blade.x<0.0){
    // Between the blades. Where the grass is thin, bare soil; under thick grass, the grass's own shade: the lower blades
    // seen down between the tips, a dark green from the blades' colours, so that a gap reads as depth and not as a speck
    // of earth. Wherever the terrain map has a colour (a path, a field, sand), that shows instead, as before.
    vec2 g=groundOf(cell);vec4 m=maskAt(g);
    vec3 sp=vec3(g.x,0.0,g.y),up=vec3(0.0,1.0,0.0);vec2 rnd=kitHash(ivec2(cell)).xy;
    vec3 soil=uSoil*(.82+.36*rnd.x);
    vec4 tn=uHasTint>.5?textureLod(uTint,(g-uBounds.xy)/uBounds.zw,0.0):vec4(0.0);
    float under=smoothstep(.45,.8,m.r)*(1.0-tn.a),sun=kitSunVis(sp,up,rnd);
    if(under>0.0){
      float tuft=kitNoise(g*uTuftField.x)*uTuftField.z+kitNoise(g*uTuftField.y+5.1)*uTuftField.w;
      soil=mix(soil,mix(uBlade[0],uBlade[1],tuft*.8)*(.52+.16*rnd.x),under);
      sun*=1.0-.45*under;                                  // (the blades round it keep off some of the sun)
    }
    if(uHasTint>.5){
      // An optional terrain map: rgb replaces the soil colour, mask.b marks water.
      float wet=m.b;
      soil=mix(soil,tn.rgb*(.86+.28*rnd.x),tn.a);
      if(wet>.5){
        float rip=kitNoise(g*vec2(1.1,2.3)+vec2(uTime*.22,uTime*.31))*.6+kitNoise(g*3.7-vec2(uTime*.4,0.0))*.4;
        soil=tn.rgb*(.8+.4*floor(rip*4.0)/4.0);
        if(rip>.78&&rnd.y>.6)soil+=uSunColor*.35+uSkyColor*.25;
        soil=mix(soil,vec3(.74,.8,.86),uSnow*.55*step(.45,kitNoise(g*.9)));
      }else soil=mix(soil,vec3(.8,.84,.9),uSnow*step(.3-uSnow*.25,kitNoise(g*1.9)*.6+rnd.x*.4));
    }
    gl_FragDepth=gl_FragCoord.z;
    gl_FragColor=vec4(kitShade(soil,up,sp,0.0,sun,rnd),1.0);
    return;
  }
  float t=row/max(1.0,rows-1.0);
  // Tufts: neighbouring blades share a tone from a smooth field, then each
  // blade climbs one step toward its tip.
  float tuft=kitNoise(root*uTuftField.x)*uTuftField.z+kitNoise(root*uTuftField.y+5.1)*uTuftField.w;
  int tone=int(clamp(floor(tuft*uTuftTone.x+blade.z*uTuftTone.y+uTuftTone.z),0.0,2.0))+(t>.6?1:0);
  vec3 albedo=uBlade[tone];
  if(flower&&row>=rows-1.0){
    // Flower colours gather in drifts; a third of them stray.
    float pick=blade.y>.33?kitNoise(root*.28+vec2(11.0,3.0)):blade.z;
    albedo=uFlower[int(clamp(floor(pick*uFlowerCount),0.0,uFlowerCount-1.0))];
  }
  float flat_=pressAt(root,feet);
  albedo*=1.0-.3*flat_;
  // A gust lightens the tips in whole bands, so it reads as a travelling
  // stripe instead of every pixel drifting in colour.
  albedo*=1.0+.22*(floor(gust*3.0+.5)/3.0-.4)*t*min(1.0,uWind);
  albedo=mix(albedo,vec3(.82,.86,.92),uSnow*step(1.0-uSnow*.9,blade.x*1.1+t*.35));
  vec3 p=vec3(root.x,(row+1.0)*uTexel/uUp.y,root.y);
  vec3 n=normalize(vec3(0.0,1.0,0.0)+uRight*lean*.2+vec3(blade.z-.5,0.0,blade.y-.5)*.3);
  vec2 rnd=kitHash(ivec2(cell)).xy;
  float sun=kitSunVis(p,vec3(0.0,1.0,0.0),rnd);
  vec3 rad=kitShade(albedo,n,p,0.0,sun,rnd);
  // A low sun shines through the blades: tips glow when lit from the side.
  rad+=albedo*uSunColor*sun*(1.0-uSunDir.y)*t*t*.22;
  gl_FragDepth=kitDepth(p);
  gl_FragColor=vec4(rad,1.0);
}`;

// A flat ground plane at y=0 that draws grass, flowers and soil procedurally.
//   mask: texture over the plane. R = grass density, G = flower density, B = water.
//   tint: optional texture over the plane; rgb replaces the soil colour by its alpha
//   (sand, rock, tilled earth, worn paths). uniforms.uSnow (0..1) whitens it all.
//   press: up to four [x, z, radius, strength] discs that flatten the grass
//   (feet, wheels, a landed object). Update ground.press[i] each frame.
//   wind, windDir: how hard and which way it blows. These are the stage's own wind uniforms (see kitWind in glsl.js),
//   shared with every sprite that sways, so the grass and the trees bend to one wind.
//   soft: the tufts' tone field, 0 (clumps: neighbouring blades share a tone, light and dark patches a metre or so across
//   with clear edges, as in build 26) to 1 (broader, gentler swells, and each blade more its own tone, so that one tone
//   gives way to the next over a dithered band instead of an edge).
export function createGround(stage, {
  size = 40, mask, tint = null, blades, flowers, soil = '#3a2f2a', wind = 1, windDir = [0.8, 0.6], soft = 0,
} = {}) {
  const colors = (list, n) => Array.from({ length: n }, (_, i) => new THREE.Color(list[Math.min(i, list.length - 1)]));
  const press = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)), air = kitWind(stage);
  air.uWind.value = wind; air.uWindDir.value.set(...windDir).normalize();
  const uniforms = {
    ...stage.uniforms,
    uMask: { value: mask }, uBounds: { value: new THREE.Vector4(-size / 2, -size / 2, size, size) },
    uBlade: { value: colors(blades, 4) }, uFlower: { value: colors(flowers, 6) },
    uFlowerCount: { value: Math.min(6, flowers.length) }, uSoil: { value: new THREE.Color(soil) },
    uPress: { value: press }, uTint: { value: tint || mask }, uHasTint: { value: tint ? 1 : 0 }, uSnow: { value: 0 },
    uMaxH: { value: 6 }, uCols: { value: 2 }, uTuftField: { value: new THREE.Vector4() }, uTuftTone: { value: new THREE.Vector3() },
  };
  // (at soft 0 these are build 26's constants exactly, so that its tufts come out to the bit)
  const k = Math.max(0, Math.min(1, soft)), m = (a, b) => (k ? a + (b - a) * k : a);
  uniforms.uTuftField.value.set(m(0.8, 0.5), m(2.3, 1.6), m(0.65, 0.6), m(0.35, 0.4)); uniforms.uTuftTone.value.set(m(2.7, 2.2), m(0.5, 0.9), m(0, 0.05));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({
    uniforms, fragmentShader: FRAG,
    vertexShader: 'uniform mat4 uViewProj;varying vec3 vWorld;void main(){vWorld=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=uViewProj*vec4(vWorld,1.0);}',
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = false;
  // Shorter, stiffer grass for a slower machine: blades at most `rows` texels tall (2 to 6, as built 6), leaning at most
  // `cols` (0 to 2, as built 2). Each pixel then asks fewer blades whether they cover it.
  const shorten = (rows = 6, cols = 2) => { uniforms.uMaxH.value = Math.max(2, Math.min(6, rows | 0)); uniforms.uCols.value = Math.max(0, Math.min(2, cols | 0)); };
  return { object: mesh, uniforms, press, shorten };
}

// Paint a mask with the 2D canvas API. draw(ctx, toPx) gets a context whose
// red channel is grass and green channel is flowers; toPx maps world x/z to
// canvas pixels.
export function paintMask(size, resolution, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = resolution;
  const ctx = canvas.getContext('2d');
  ctx.globalCompositeOperation = 'source-over';
  draw(ctx, (x, z) => [(x / size + 0.5) * resolution, (z / size + 0.5) * resolution], resolution / size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}
