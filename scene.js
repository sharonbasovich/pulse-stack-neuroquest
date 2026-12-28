"use strict";
/* The neuron on the first screen. Every level, hit and spike comes from simulate() in index.html.
   The shapes (dendrites, axon, sparks, how fast the flash travels) are illustration only. */
(async()=>{
const T=window.THREE,app=window.PulseStack,stage=document.getElementById('stage'),canvas=document.getElementById('neuron');
const readout=document.getElementById('readout'),num=document.getElementById('level'),word=document.getElementById('verdict'),hint=document.getElementById('hint'),still=document.getElementById('still');
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t,out=t=>1-Math.pow(1-clamp(t),3);
const LEVEL_R=1.5;                 // a level of 1.00 fills the ring exactly
const FAST=.11,SHOW=.18;           // seconds per tick: after a touch, and in the opening run
let sim=simulate(app.state.spacing,app.state.inhibited);

/* ---------- a first visit without a freeze ----------
   A browser that has never seen these shaders has to compile them, and three.js asks for them one at a time and stops
   the page for each: two seconds. So index.html shows a picture of the resting cell, this file asks for every shader up
   front, the browser compiles them side by side, and the run starts from that same picture. */
const pause=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r)));   // let the page draw a frame
let busy=0;const breathe=async()=>{if(performance.now()-busy>16){await pause();busy=performance.now()}};
let ready=false,chosen=false,touched=false;       // someone may use the page before the scene is ready
addEventListener('pulsestack',e=>{chosen=chosen||!e.detail.auto});
for(const n of['keydown','pointerdown'])addEventListener(n,()=>{touched=true});

/* ---------- reading the model ---------- */
const firedRow=s=>s.rows.find(r=>r.spike);
function levelAt(s,tick,dur){
 if(tick<0)return 0;
 const fired=firedRow(s);
 if(fired&&tick>=fired.tick){
  const ts=(tick-fired.tick)*dur,from=fired.tick?s.rows[fired.tick-1].after*DECAY:0;
  return ts<.12?mix(from,fired.before,out(ts/.07)):fired.before*(1-out((ts-.12)/.14));
 }
 const k=Math.min(Math.floor(tick),s.rows.length-1),f=tick-k,from=k?s.rows[k-1].after*DECAY:0;
 // jump to the row's value, then leak: exact at the hit and exact again at the next tick
 return f<.35?mix(from,s.rows[k].before,out(f/.35)):s.rows[k].before*Math.pow(DECAY,(f-.35)/.65);
}
function say(value,text,state){
 const v=value.toFixed(2);if(num.textContent!==v)num.textContent=v;
 if(word.textContent!==text)word.textContent=text;
 if(readout.dataset.state!==state)readout.dataset.state=state;
}
const finish=s=>firedRow(s)?say(s.peak,'fired','fired'):say(s.peak,'peak, no spike','quiet');

/* ---------- no WebGL: the same scene as four stills ---------- */
function flat(){
 stage.classList.add('flat');
 const show=()=>{still.src='stills/'+(sim.spacing===1?'together':'apart')+(sim.inhibited?'-inhibited':'')+'.jpg';still.hidden=false;finish(sim)};
 addEventListener('pulsestack',e=>{sim=e.detail.sim;show()});
 canvas.addEventListener('click',()=>app.set({spacing:app.state.spacing===1?6:1}));
 show();
}
// the picture and the headline go first: while shaders compile, a Mac may not draw anything new on the page
await Promise.race([Promise.all([document.querySelector('.rest img').decode().catch(()=>{}),document.fonts.ready]),new Promise(r=>setTimeout(r,800))]);
await pause();await pause();
let renderer,stopped=false;
try{
 if(!T)throw Error('three.js missing');
 renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
}catch(e){flat();return}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stopped=true;canvas.style.visibility='hidden';flat()});
try{

/* ---------- helpers for building the cell ---------- */
let seed=11;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},span=(a,b)=>a+rnd()*(b-a);
const V=(x,y,z)=>new T.Vector3(x,y,z);
const hash=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-Math.floor(s)};
function vnoise(x,y,z){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),s=t=>t*t*(3-2*t),u=s(x-i),v=s(y-j),w=s(z-k);
 const l=(a,b,t)=>a+(b-a)*t,c=(a,b,d)=>hash(i+a,j+b,k+d);
 return l(l(l(c(0,0,0),c(1,0,0),u),l(c(0,1,0),c(1,1,0),u),v),l(l(c(0,0,1),c(1,0,1),u),l(c(0,1,1),c(1,1,1),u),v),w);
}
class Shape{
 constructor(){this.p=[];this.n=[];this.s=[];this.i=[]}
 tube(curve,radius,s0,rings,sides){
  const base=this.p.length/3,fr=curve.computeFrenetFrames(rings,false),len=curve.getLength();
  for(let a=0;a<=rings;a++){
   const u=a/rings,c=curve.getPointAt(u),r=radius(u),slope=(radius(Math.min(1,u+.002))-radius(Math.max(0,u-.002)))/(.004*len),t=fr.tangents[a];
   for(let b=0;b<=sides;b++){
    const q=b/sides*Math.PI*2,d=fr.normals[a].clone().multiplyScalar(Math.cos(q)).addScaledVector(fr.binormals[a],Math.sin(q));
    this.p.push(c.x+d.x*r,c.y+d.y*r,c.z+d.z*r);d.addScaledVector(t,-slope).normalize();
    this.n.push(d.x,d.y,d.z);this.s.push(s0+u*len);
    if(a<rings&&b<sides){const o=base+a*(sides+1)+b;this.i.push(o,o+1,o+sides+1,o+1,o+sides+2,o+sides+1)}
   }}
  return len;
 }
 blob(c,r,s){const g=new T.SphereGeometry(r,8,6),base=this.p.length/3,P=g.attributes.position,N=g.attributes.normal;
  for(let a=0;a<P.count;a++){this.p.push(P.getX(a)+c.x,P.getY(a)+c.y,P.getZ(a)+c.z);this.n.push(N.getX(a),N.getY(a),N.getZ(a));this.s.push(s)}
  for(const a of g.index.array)this.i.push(base+a)}
 mesh(material){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('aS',new T.Float32BufferAttribute(this.s,1));g.setIndex(this.i);
  const m=new T.Mesh(g,material);m.castShadow=m.receiveShadow=true;return m}
}
function branch(shape,from,dir,length,r0,r1,depth,s0,far){
 const pts=[from.clone()],d=dir.clone(),at=from.clone(),n=5;
 for(let a=0;a<n;a++){d.add(V(span(-.24,.24),span(-.24,.24),span(-.16,.16))).normalize();at.addScaledVector(d,length/n);pts.push(at.clone())}
 const curve=new T.CatmullRomCurve3(pts),fat=depth>2;
 const len=shape.tube(curve,u=>mix(r0,r1,Math.pow(u,.7))*(1+.12*Math.sin(u*23+s0*5)),s0+far,fat?20:12,fat?14:8);
 if(!far)for(let a=0,m=Math.round(len*(fat?5:8));a<m;a++){const u=span(.12,1),c=curve.getPointAt(u),o=V(span(-1,1),span(-1,1),span(-1,1)).normalize(),r=mix(r0,r1,Math.pow(u,.7));shape.blob(c.addScaledVector(o,r+.045),span(.022,.05),s0+u*len)}
 if(depth>1)for(let a=0;a<2;a++){
  const side=V(-d.y,d.x,span(-.5,.5)).normalize().multiplyScalar((a?1:-1)*span(.4,.85));
  branch(shape,at,d.clone().add(side).normalize(),length*span(.68,.9),r1*.92,r1*.5,depth-1,s0+len,far);
 }
}
function somaGeometry(R,roots,far,centre){
 const g=new T.SphereGeometry(1,150,110),P=g.attributes.position,N=g.attributes.normal,S=[];
 const at=d=>{let r=R*(.95+.1*vnoise(d.x*2+5,d.y*2+5,d.z*2+5));for(const o of roots)r+=o.h*Math.exp(o.k*(d.dot(o.d)-1));return d.clone().multiplyScalar(r)};
 for(let a=0;a<P.count;a++){
  const d=V(P.getX(a),P.getY(a),P.getZ(a)).normalize(),p=at(d),t=Math.abs(d.z)<.9?V(0,0,1).cross(d).normalize():V(1,0,0).cross(d).normalize(),b=d.clone().cross(t),e=.01;
  const n=at(d.clone().addScaledVector(t,e).normalize()).sub(p).cross(at(d.clone().addScaledVector(b,e).normalize()).sub(p)).normalize();
  P.setXYZ(a,p.x+centre.x,p.y+centre.y,p.z+centre.z);N.setXYZ(a,n.x,n.y,n.z);S.push(far+Math.max(0,p.length()-R));
 }
 g.setAttribute('aS',new T.Float32BufferAttribute(S,1));return g;
}

/* ---------- materials: dark wet tissue that lights up from inside ---------- */
const U={uTime:{value:0},uPx:{value:1},uLevel:{value:0},uTs:{value:99},uHead:{value:-9},uB:{value:[V(99,0,0),V(99,0,0),V(99,0,0),V(99,0,0)]},uCold:{value:0},uMap:{value:0}};
const NOISE=`
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec4 noised(vec3 x){vec3 p=floor(x),w=fract(x),u=w*w*(3.-2.*w),du=6.*w*(1.-w);
 float a=h31(p),b=h31(p+vec3(1,0,0)),c=h31(p+vec3(0,1,0)),d=h31(p+vec3(1,1,0)),e=h31(p+vec3(0,0,1)),f=h31(p+vec3(1,0,1)),g=h31(p+vec3(0,1,1)),h=h31(p+vec3(1));
 float k0=a,k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+g,k6=a-b-e+f,k7=-a+b+c-d+e-f-g+h;
 return vec4(k0+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y));}
vec3 hot(float h){return vec3(1.,.17,.02)*h*1.1+vec3(1.,.42,.08)*h*h*1.1+vec3(.9,.8,.55)*h*h*h*.55;}
vec3 cold(float h){return vec3(.05,.36,1.)*h*1.6+vec3(.4,.8,1.)*h*h*1.6;}
`;
// where each part glows. All parts share one shader and pick their line by uPart, so there is one to compile and not seven
const PLAIN=0,DEND=1,SOMA=2,AXON=3,WIRE=4,ICE=5;
// Two guards against one-frame white flashes. On the cell's outline the graphics card can work out vS from outside the triangle,
// far below 0, where exp(-vS) explodes: hence max(). Rounding can push ndv past 1, and pow() of a negative is invalid: hence min().
const GLOW=`
 float along=max(vS,0.);
 if(uPart==${DEND}){float back=exp(-pow(along-uTs*8.,2.)*.8)*exp(-uTs*1.5),glow=exp(-along*.8)*exp(-uTs*2.4);
  h=(back*1.0+glow*.8+uLevel*uLevel*exp(-along*1.5)*.7)*(.22+1.35*n1.x*n1.x)*(.75+.5*ndv);}
 else if(uPart==${SOMA}){float near=exp(-along*1.3);h=(uLevel*uLevel*.42+exp(-uTs*2.3)*1.05)*near*(.12+1.5*n1.x*n1.x)*(.55+.9*pow(1.-ndv,1.5));c=uCold*fres*1.3;}
 else if(uPart==${AXON}){float g=vS-uHead,front=exp(-g*g*2.6)*1.45,tail=g<0.?exp(g*.3)*.6:0.;h=(front+tail)*exp(-max(0.,uTs-.8)*1.7)*(.5+.6*n1.x)*(.65+.5*ndv);}
 else if(uPart==${WIRE}){for(int a=0;a<3;a++){float g=vS-uB[a].x;h+=exp(-abs(g)*5.)*uB[a].y;}h*=.8;}
 else if(uPart==${ICE}){float g=vS-uB[3].x;c=exp(-abs(g)*4.)*uB[3].y;}`;
function tissue(color,rough,bump,part,rim=.5){
 const m=new T.MeshStandardMaterial({color,roughness:rough,metalness:.08});
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,U,{uPart:{value:part},uBump:{value:bump},uRim:{value:rim}});
  s.vertexShader='attribute float aS;varying float vS;varying vec3 vP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvS=aS;vP=position;');
  s.fragmentShader='varying float vS;varying vec3 vP;uniform float uTime,uLevel,uTs,uHead,uCold,uBump,uRim;uniform int uPart;uniform vec3 uB[4];\n'+NOISE+s.fragmentShader
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec4 n1=noised(vP*4.5),n2=noised(vP*13.);normal=normalize(normal-mat3(viewMatrix)*(n1.yzw*uBump*.16+n2.yzw*uBump*.07));`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float ndv=min(1.,abs(dot(normalize(vViewPosition),normal))),fres=pow(1.-ndv,3.),h=0.,c=0.;${GLOW}
    totalEmissiveRadiance+=vec3(.10,.19,.34)*fres*uRim+hot(h)+cold(c);`);
 };
 m.customProgramCacheKey=()=>'tissue';return m;
}

/* ---------- the scene ---------- */
const scene=new T.Scene();scene.background=new T.Color(0x030406);scene.fog=new T.FogExp2(0x030406,.034);
const camera=new T.PerspectiveCamera(38,1.6,.1,80);
const key=new T.DirectionalLight(0xa9c8ff,2.6);key.position.set(-7,9,11);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0008;key.shadow.normalBias=.03;key.shadow.radius=5;
Object.assign(key.shadow.camera,{left:-13,right:13,top:11,bottom:-11,near:1,far:36});scene.add(key,new T.HemisphereLight(0x31466b,0x090505,.55));
const lamps=[0,1,2].map(()=>new T.PointLight(0xff8a35,0,9,1.8)),lamp4=new T.PointLight(0x3f9dff,0,9,1.8),coreLamp=new T.PointLight(0xff7a2a,0,18,1.7),headLamp=new T.PointLight(0xffa04a,0,13,1.7);
scene.add(...lamps,lamp4,coreLamp,headLamp);coreLamp.position.set(0,0,.2);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
let broken=false;renderer.debug.onShaderError=(gl,p,v,f)=>{broken=true;console.warn('shader:',(gl.getShaderInfoLog(v)||'')+(gl.getShaderInfoLog(f)||''))};
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
// every light is in place, so each object can start compiling as soon as it is added, while the next one is built
const target=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:4});renderer.setRenderTarget(target);
const add=(...all)=>{for(const m of all){scene.add(m);renderer.compile(m,camera,scene)}};
await breathe();

// tissue bed the cell lies over
{const g=new T.PlaneGeometry(52,40,240,184),P=g.attributes.position,S=[];
 for(let a=0;a<P.count;a++){const x=P.getX(a),y=P.getY(a),w=vnoise(x*.22,y*.22,3)*3.4,f=1-Math.abs(2*vnoise(x*.42+w,y*.42-w,9)-1),q=1-Math.abs(2*vnoise(x*1.1+w,y*1.1,4)-1);P.setZ(a,-3.1+f*f*1.15+q*.22);S.push(0)}
 g.setAttribute('aS',new T.Float32BufferAttribute(S,1));g.computeVertexNormals();
 const m=new T.Mesh(g,tissue(0x10131a,.56,1.3,PLAIN,.12));m.receiveShadow=true;add(m);await breathe()}

// soma and dendrites
const flesh=tissue(0x39465c,.4,1,DEND,1.1),O=V(0,0,0);
const angles=[[68,.25],[104,-.1],[138,.3],[40,-.25],[-58,.3],[-94,-.15],[-128,.25],[-28,-.35],[160,-.45]];
const roots=[],dend=new Shape();
for(const [deg,z] of angles){const a=deg*Math.PI/180,d=V(Math.cos(a),Math.sin(a),z).normalize();roots.push({d,h:.62,k:24});branch(dend,d.clone().multiplyScalar(1.5),d,span(1.7,2.3),.33,.17,4,.1,0);await breathe()}
roots.push({d:V(1,-.06,.12).normalize(),h:.85,k:20});
const soma=new T.Mesh(somaGeometry(1.32,roots,0,O),tissue(0x44526b,.36,1.1,SOMA,1.4));soma.castShadow=soma.receiveShadow=true;add(soma,dend.mesh(flesh));await breathe();

// quiet neighbours, for depth
{const far=new Shape();for(const [x,y,z,n] of [[-7.4,5.4,-1.9,6],[7.6,-4.6,-1.7,6],[8.4,6.2,-2.2,5],[-6.2,-5.6,-2.1,5]]){const c=V(x,y,z);far.blob(c,.55,99);for(let a=0;a<n;a++){const q=a/n*6.283+span(0,.7);branch(far,c.clone(),V(Math.cos(q),Math.sin(q),span(-.1,.25)).normalize(),span(1.2,1.9),.24,.08,3,0,99)}await breathe()}
 add(far.mesh(tissue(0x232b3a,.5,1,PLAIN,.5)))}

// axon: sheathed segments with bare nodes between
const axonCurve=new T.CatmullRomCurve3([V(1.35,-.08,.15),V(2.6,-.3,.45),V(4.2,.12,.9),V(6,.62,1.35),V(8.2,.1,1.9),V(11,-.9,2.5),V(15,-.4,3)]),axon=new Shape();
const SEG=1.28,axonLen=axonCurve.getLength();
axon.tube(axonCurve,u=>{const s=u*axonLen,q=((s-.95)%SEG+SEG)%SEG/SEG,edge=clamp(Math.min(q,1-q)*9);return s<.95?mix(.42,.15,out(s/.95)):.13+.17*Math.sqrt(1-(1-edge)*(1-edge))},0,420,22);
add(axon.mesh(tissue(0x55627a,.3,.5,AXON,1.4)));await breathe();

// input fibre (carries the three pulses) and the inhibitory fibre
const wireCurve=new T.CatmullRomCurve3([V(-19,2.6,.5),V(-13,1.2,.7),V(-9,.35,.85),V(-6,.5,.8),V(-3.6,.22,.65),V(-1.52,.08,.42)]),wireLen=wireCurve.getLength();
const iceCurve=new T.CatmullRomCurve3([V(3.2,12,1.2),V(2.4,8,1),V(1.2,4.6,1.3),V(.75,2.7,1.1),V(.42,1.38,.6)]),iceLen=iceCurve.getLength();
const bulb=L=>u=>{const d=(1-u)*L;return .062+.2*Math.exp(-Math.pow((d-.2)/.19,2))*(d<.03?.55:1)};
for(const [c,L,part] of [[wireCurve,wireLen,WIRE],[iceCurve,iceLen,ICE]]){const s=new Shape();s.tube(c,bulb(L),0,320,14);add(s.mesh(tissue(0x4a566c,.35,.5,part,1.6)));await breathe()}

// pulses
const ball=new T.SphereGeometry(.17,28,20),beads=[0,1,2].map(()=>new T.Mesh(ball,new T.MeshBasicMaterial({color:new T.Color(5,1.75,.42)}))),bead4=new T.Mesh(ball,new T.MeshBasicMaterial({color:new T.Color(.45,2.1,6)}));
add(...beads,bead4);

// the charge inside the soma: radius = level x ring radius
const core=new T.Mesh(new T.SphereGeometry(1,72,54),new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
 vertexShader:'varying vec3 vN,vV,vL;void main(){vL=position;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
 fragmentShader:'varying vec3 vN,vV,vL;uniform float uTime,uLevel,uCold,uTs;'+NOISE+`void main(){float d=clamp(dot(vN,vV),0.,1.);
  vec3 q=vL*2.2+vec3(0.,uTime*.5,uTime*.7);float a=noised(q+noised(q*1.4).yzw*.5).x,b=1.-abs(2.*noised(vL*4.6-vec3(uTime*1.1)+a*2.).x-1.);
  float edge=smoothstep(0.,.1,d),rim=pow(1.-d,3.)*edge,h=(.16+.62*pow(b,4.)*a+.34*a*a+rim*.95+pow(d,3.)*.34)*edge*smoothstep(0.,.12,uLevel)*(.55+.5*uLevel);
  gl_FragColor=vec4(mix(hot(h),cold(h),uCold*.55),1.);}`}));core.renderOrder=5;add(core);

// ring at 1.00, shock ring, flash
const halo=new T.Mesh(new T.PlaneGeometry(24,24),new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
 vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 p;uniform float uTs,uLevel,uCold,uMap;'+NOISE+`void main(){float r=length(p),w=max(fwidth(r),.006),line=1.-smoothstep(.008,.008+w*1.6,abs(r-${LEVEL_R.toFixed(2)}));
  float a=atan(p.y,p.x),tick=(1.-smoothstep(.0,.012,abs(fract(a*36./6.28318+.5)-.5)/36.*6.28318*r))*step(1.58,r)*step(r,1.66);
  float hit=exp(-uTs*2.6);vec3 col=vec3(.62,.78,1.)*(line*(.7+uLevel*.7)+tick*.4)*(1.-uMap)*(1.-hit)+hot(line*1.1*hit);
  float R=${LEVEL_R.toFixed(2)}+uTs*8.5,t=.035+uTs*.2,n=noised(vec3(p/max(r,.01)*5.,uTs*5.)).x;R+=(n-.5)*uTs*.4;col+=hot((exp(-pow((r-R)/t,2.))*(.35+1.1*n)+exp(-pow((r-R)/(t*5.),2.))*.22*step(r,R))*exp(-uTs*3.2));
  col+=hot(exp(-r*1.35)*exp(-uTs*6.5)*.85);
  col+=vec3(1.,.55,.22)*exp(-abs(p.y)*17.)*exp(-abs(p.x)*.36)*exp(-uTs*6.5)*2.2;
  col+=cold(exp(-pow((r-1.5)/.09,2.))*uCold*.8);gl_FragColor=vec4(col,1.);}`}));halo.renderOrder=6;add(halo);

// sparks thrown on a spike, and drifting motes
const cloud=(n,place,mat)=>{const a=[],b=[];for(let k=0;k<n;k++){const [p,q]=place();a.push(p.x,p.y,p.z);b.push(q.x,q.y,q.z)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setAttribute('aV',new T.Float32BufferAttribute(b,3));const m=new T.Points(g,new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:T.AdditiveBlending,...mat}));m.frustumCulled=false;add(m)};
const dot='float r=length(gl_PointCoord-.5);if(r>.5)discard;';
cloud(1100,()=>{const d=V(span(-1,1),span(-1,1),span(-.7,1)).normalize();return[d.clone().multiplyScalar(1.4),d.multiplyScalar(Math.pow(rnd(),2.2)*9+.6)]},{
 vertexShader:`attribute vec3 aV;uniform float uPx,uTs;varying float k;void main(){float f=1.-exp(-uTs*2.6);vec3 p=position+aV*f*.62+vec3(0.,0.,-uTs*uTs*.9);k=exp(-uTs*(1.5+fract(aV.x*9.)*2.))*step(uTs,4.);
  vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=(1.4+fract(aV.y*7.)*3.4)*(.35+k)*26.*uPx/-m.z;}`,
 fragmentShader:'varying float k;'+NOISE+'void main(){'+dot+'gl_FragColor=vec4(hot(k*1.5)*smoothstep(.5,.1,r),1.);}'});
cloud(520,()=>[V(span(-12,12),span(-8,8),span(-2,5)),V(rnd(),rnd(),rnd())],{
 vertexShader:`attribute vec3 aV;uniform float uPx,uTime,uTs,uLevel;varying float k;void main(){vec3 p=position+vec3(sin(uTime*.13+aV.x*30.),cos(uTime*.11+aV.y*30.),sin(uTime*.17+aV.z*30.))*.7;
  k=(.05+.1*aV.x)+(exp(-uTs*2.)*.7+uLevel*.12)*exp(-length(p)*.3);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=(1.+aV.z*2.6)*26.*uPx/-m.z;}`,
 fragmentShader:'varying float k;void main(){'+dot+'gl_FragColor=vec4(mix(vec3(.5,.66,.95),vec3(1.,.55,.2),smoothstep(.12,.4,k))*k*smoothstep(.5,0.,r),1.);}'});

/* ---------- picture pipeline ---------- */
const composer=new T.EffectComposer(renderer,target);
composer.addPass(new T.RenderPass(scene,camera));const bloom=new T.UnrealBloomPass(new T.Vector2(4,4),.3,.55,1);composer.addPass(bloom);const output=new T.OutputPass();composer.addPass(output);
let W=0,H=0,tall=false,unit=.42,load=0,quality=Math.min(devicePixelRatio||1,1.6);
const view={dist:13,roll:0};
function layout(){
 bloom.strength=stage.clientWidth<stage.clientHeight?.2:.3;
 W=stage.clientWidth;H=stage.clientHeight;const aspect=W/H;tall=aspect<.95;
 camera.aspect=aspect;view.dist=tall?18.6:Math.max(12.6,18.6/aspect);view.roll=tall?1.02:0;unit=tall?.34:.385;load=tall?.8:.3;
 const cx=tall?.52:.53,cy=tall?.4:.415;camera.setViewOffset(W,H,-W*(cx-.5),-H*(cy-.5),W,H);
 U.uPx.value=quality*Math.pow(H/900,.5)*13.2/view.dist*(tall?.8:1);renderer.setPixelRatio(quality);renderer.setSize(W,H,false);composer.setPixelRatio(quality);composer.setSize(W,H);
}

/* ---------- playing a run ---------- */
let mode=calm?'still':'auto',clock=0,t0=0,start=0,dur=SHOW,end=11,turn=0,gapFrom=1,gap=1,spikeAt=-99,pointer={x:0,y:0},sway={x:0,y:0};
const OPENING=[{spacing:1,start:-4.2,end:10.8},{spacing:6,start:-.2,end:19.5}];
function play(from,to,seconds){t0=clock;start=from;end=to;dur=seconds}
function openingRun(){const o=OPENING[turn%2];turn++;app.set({spacing:o.spacing},true);gap=gapFrom=o.spacing;play(o.start,o.end,SHOW)}
const tickNow=()=>mode==='drag'||mode==='idle'?load:start+(clock-t0)/dur;
function takeOver(){if(mode==='auto'){mode='run';stage.classList.add('yours')}}
addEventListener('pulsestack',e=>{
 sim=e.detail.sim;if(e.detail.auto)return;
 stage.classList.add('yours');if(!ready)return;if(calm){draw();return}
 gapFrom=gap;gap=sim.spacing;mode='run';play(load,firedRow(sim)?16:Math.max(...sim.pulses)+7,FAST);
});
addEventListener('keydown',takeOver);addEventListener('pointerdown',takeOver);

let grab=null;
canvas.addEventListener('pointerdown',e=>{
 if(calm||!ready){return}
 grab={x:e.clientX,y:e.clientY,gap:app.state.spacing,moved:false};gap=gapFrom=grab.gap;mode='drag';canvas.setPointerCapture(e.pointerId);stage.classList.add('held');
});
canvas.addEventListener('pointermove',e=>{
 pointer.x=e.clientX/W-.5;pointer.y=e.clientY/H-.5;if(!grab)return;
 const dx=e.clientX-grab.x,dy=e.clientY-grab.y;if(Math.hypot(dx,dy)>6)grab.moved=true;
 const perUnit=H/(2*view.dist*Math.tan(19*Math.PI/180)),along=-(dx*Math.cos(view.roll)+dy*Math.sin(view.roll))/perUnit;
 gap=clamp(grab.gap+along/(1.5*unit),.9,6.2);const near=gap<3.5?1:6;if(near!==app.state.spacing)app.set({spacing:near},true);
});
const letGo=e=>{if(!grab)return;const g=grab;grab=null;stage.classList.remove('held');if(e.type==='pointercancel'){gap=app.state.spacing;mode='idle';return}app.set({spacing:g.moved?(gap<3.5?1:6):(g.gap===1?6:1)})};
canvas.addEventListener('pointerup',letGo);canvas.addEventListener('pointercancel',letGo);
if(calm)canvas.addEventListener('click',()=>app.set({spacing:app.state.spacing===1?6:1}));

const spot=V(0,0,0),right=V(0,0,0),up=V(0,0,0);
function place(el,p,dx=0,dy=0){const q=p.clone().project(camera);el.style.transform='translate('+clamp((q.x*.5+.5)*W+dx,8,W-el.offsetWidth-12).toFixed(1)+'px,'+((-q.y*.5+.5)*H+dy).toFixed(1)+'px)'}
function draw(){
 let tick=tickNow(),beadTick=tick;const fired=firedRow(sim);
 if(mode==='still'){dur=FAST;tick=fired?fired.tick+.34/dur:sim.rows.find(r=>r.before===sim.peak).tick+.09/dur;beadTick=load}
 const live=mode==='drag'||mode==='idle'?0:mode==='still'&&!fired?sim.peak:levelAt(sim,tick,dur),ts=fired&&tick>=fired.tick&&mode!=='drag'&&mode!=='idle'?(tick-fired.tick)*dur:99;
 U.uTime.value=clock;U.uLevel.value=live;U.uTs.value=mode==='still'&&fired?.42:ts;

 // camera: slow drift, a kick when it fires
 sway.x+=(pointer.x-sway.x)*.05;sway.y+=(pointer.y-sway.y)*.05;
 const kick=calm?0:Math.exp(-ts*4.5),lift=calm?0:Math.sin(clock*.33)*.55+sway.x*1.6,dip=calm?0:Math.cos(clock*.27)*.3+sway.y*.9;
 const s=view.dist/13.2;camera.position.set(lift*s,(-6.4-dip)*s,(11.55-kick*.85)*s);camera.up.set(0,1,0);camera.lookAt(kick*Math.sin(ts*70)*.05,kick*Math.cos(ts*83)*.05,0);camera.rotateZ(view.roll);camera.updateMatrixWorld();

 // pulses ride the fibre: distance from the cell = ticks until arrival
 const settle=out((clock-t0)/.14),g=mode==='still'?sim.spacing:mode==='drag'||mode==='idle'?gap:mix(gapFrom,gap,settle),born=mode==='auto'?clamp((clock-t0)/.3):1;
 beads.forEach((b,k)=>{
  const due=2+k*g,d=(due-beadTick)*unit,lamp=lamps[k],since=(beadTick-due)*dur,on=d>0&&d<wireLen;b.visible=on;
  if(on){wireCurve.getPointAt(1-d/wireLen,b.position);const breathe=mode==='idle'?1+.1*Math.sin(clock*4-k*.7):1;b.scale.setScalar(breathe*born*(mode==='drag'?1.25:1)*(tall?1.05:1));lamp.position.copy(b.position);lamp.position.z+=.5;lamp.intensity=11*born;U.uB.value[k].set(wireLen-d,born,0)}
  else{wireCurve.getPointAt(1,lamp.position);lamp.position.x-=.25;lamp.position.z+=.7;const f=since>=0?Math.exp(-since*9):0;lamp.intensity=60*f;U.uB.value[k].set(wireLen-.1,f*2.2,0)}
 });
 {const due=sim.pulses[1],d=(due-beadTick)*unit,since=(beadTick-due)*dur,on=sim.inhibited&&d>0&&d<iceLen;bead4.visible=on;let f=0;
  if(on){iceCurve.getPointAt(1-d/iceLen,bead4.position);lamp4.position.copy(bead4.position);lamp4.position.z+=.5;lamp4.intensity=14;U.uB.value[3].set(iceLen-d,1,0)}
  else{f=sim.inhibited&&since>=0?Math.exp(-since*3.2):0;if(mode==='still'&&sim.inhibited)f=.5;lamp4.position.set(.5,1.9,1.4);lamp4.intensity=70*f;U.uB.value[3].set(iceLen-.1,f*1.6,0)}
  U.uCold.value=f}
 core.visible=live>.02;core.scale.setScalar(Math.max(.001,live*LEVEL_R));
 const T1=U.uTs.value,head=6.6*Math.pow(Math.min(T1,9),.82);U.uHead.value=T1<9?head:-9;
 coreLamp.intensity=live*live*46+150*Math.exp(-T1*4.2);
 if(T1<3){axonCurve.getPointAt(clamp(head/axonLen),headLamp.position);headLamp.position.z+=1;headLamp.intensity=34*Math.exp(-Math.max(0,T1-.7)*2.2)}else headLamp.intensity=0;
 halo.quaternion.copy(camera.quaternion);

 // labels: the hint shows only while there are pulses to grab
 hint.style.opacity=mode==='drag'||tick>=sim.pulses[2]-(sim.spacing===1?1:0)&&mode!=='idle'?0:1;
 right.setFromMatrixColumn(camera.matrixWorld,0);up.setFromMatrixColumn(camera.matrixWorld,1);
 place(readout,spot.set(0,0,0).addScaledVector(right,tall?1.05:1.75).addScaledVector(up,tall?2.75:2.05));
 wireCurve.getPointAt(1-(tall?1.5:6)*unit/wireLen,spot);place(hint,spot,tall?-hint.offsetWidth-14:-hint.offsetWidth/2,tall?-2:46);
 if(mode==='idle'||mode==='still')finish(sim);
 else if(mode==='drag')say(0,'fires at 1.00','live');
 else if(fired&&tick>=fired.tick)finish(sim);
 else if(!fired&&tick>sim.pulses[2]+1.6)finish(sim);
 else say(live,'fires at 1.00','live');
 composer.render();if(broken)throw Error('shader did not compile');
}

/* ---------- loop: real time, with quality that follows the machine ---------- */
let last=0,slow=0,count=0,seen=true;   // slow: how many of the last 12 frames took over 42 ms
function frame(now){
 if(stopped)return;requestAnimationFrame(frame);if(!seen||document.hidden){last=now;return}
 const dt=Math.min(1,(now-last)/1000);last=now;clock+=dt;
 if(dt>.042)slow++;if(++count===12){if(slow>=6&&quality>.62){quality=Math.max(.62,quality*.78);layout()}slow=count=0}
 const tick=tickNow();
 if(mode==='auto'&&tick>=end)openingRun();
 if(mode==='run'&&tick>=end){mode='idle';gap=gapFrom=sim.spacing}
 draw();
}
new IntersectionObserver(e=>{seen=e[0].isIntersecting}).observe(stage);
addEventListener('resize',()=>{layout();if(ready)draw()});

/* ---------- get ready in the background, then start ---------- */
 // the shadow, glow and output passes have shaders of their own that compile() can't see
 const shade=Object.assign(new T.ShaderMaterial({vertexShader:'precision highp float;attribute vec3 position;uniform mat4 projectionMatrix,modelViewMatrix;void main(){gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));}',fragmentShader:'void main(){gl_FragColor=vec4(1.);}'}),{isRawShaderMaterial:true});
 const parts=scene.children.filter(o=>o.material),quad=bloom._fsQuad,jobs=parts.map(o=>()=>{o.visible=true;renderer.setRenderTarget(target);renderer.render(scene,camera);o.visible=false});
 for(const o of parts){if(o.castShadow)o.customDepthMaterial=shade;o.frustumCulled=o.visible=false}
 for(const m of[bloom.materialHighPassFilter,...bloom.separableBlurMaterials,bloom.compositeMaterial,bloom.blendMaterial]){
  quad.material=m;renderer.compile(quad._mesh,camera);
  jobs.push(()=>{quad.material=m;renderer.setRenderTarget(m===bloom.blendMaterial?target:bloom.renderTargetBright);quad.render(renderer)});
 }
 output._outputColorSpace=renderer.outputColorSpace;output._toneMapping=renderer.toneMapping;output.material.defines={SRGB_TRANSFER:'',ACES_FILMIC_TONE_MAPPING:''};
 renderer.setRenderTarget(null);renderer.compile(output._fsQuad._mesh,camera);renderer.compile(new T.Mesh(ball,shade),camera);
 while(!renderer.info.programs.every(p=>p.isReady()))await pause();
 // the first draw with each shader is slow too: do those out of sight at 4 x 4 pixels, a frame's worth at a time
 renderer.shadowMap.needsUpdate=false;jobs.push(()=>composer.render());
 for(const job of jobs){job();renderer.getContext().finish();await breathe();if(stopped)return}
 for(const o of parts)o.visible=true;renderer.shadowMap.needsUpdate=true;layout();
 if(calm)app.set({},true);
 else if(chosen){gap=gapFrom=app.state.spacing;ready=true;app.set({})}           // someone already pressed a button: play what they chose
 else{openingRun();if(touched)takeOver()}
 draw();ready=true;stage.classList.add('ready');if(calm)return;
 requestAnimationFrame(now=>{last=now;frame(now)});
}catch(e){console.warn('3D view unavailable, showing the still.',e);stopped=true;canvas.style.visibility='hidden';flat()}
})();
