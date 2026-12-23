// Результат /calc: две стеклянные капли поверх фото пары (WebGL). Чем выше процент, тем сильнее они сливаются.
// LVCGlass.create(poster) → { play(pct, onDone) }. В poster лежат img.ph, canvas и .num (первый узел — число).
// Анимация идёт 4 секунды и останавливается, чтобы не тратить батарею. Нет WebGL — остаются фото и число.
(() => {
const FS=`precision highp float;uniform sampler2D T;uniform vec2 A,B;uniform float R,K,G,P;varying vec2 v;
float cir(vec2 p,vec2 c){return length(p-c)-R;}
float hm(float a,float b){return clamp(.5+.5*(b-a)/K,0.,1.);}
float sd(vec2 p){float a=cir(p,A),b=cir(p,B),h=hm(a,b);return mix(b,a,h)-K*h*(1.-h);}
vec3 ph(vec2 p){return texture2D(T,vec2(p.x,p.y/1.795)).rgb;}
void main(){vec2 p=vec2(v.x,v.y*1.795);float a=cir(p,A),b=cir(p,B),d=sd(p);
vec3 c=ph(p);
float sh=smoothstep(.07,-.05,sd(p-vec2(.006,.03)));c*=1.-.26*sh*step(0.,d);
vec2 e=vec2(.002,0.);vec2 n=normalize(vec2(sd(p+e.xy)-sd(p-e.xy),sd(p+e.yx)-sd(p-e.yx))+1e-5);
float t=clamp(-d/(R*.42),0.,1.),bev=pow(1.-t,2.6);
vec2 m=mix(B,A,hm(a,b));vec2 q=p-(p-m)*.13-n*bev*.085;
float ca=.002+.010*bev;
vec3 g=vec3(ph(q+n*ca).r,ph(q).g,ph(q-n*ca).b);
float w=smoothstep(-.09,.09,b-a),ov=smoothstep(.006,-.012,a)*smoothstep(.006,-.012,b);
vec3 pk=vec3(1.,.36,.60),bl=vec3(.30,.62,1.),li=vec3(.93,.66,1.);
vec3 tint=mix(bl,pk,w);tint=mix(tint,li,ov*.85);
g=mix(g,g*tint*1.25,.54);g=mix(g,tint,.28+.20*bev);
g+=li*ov*(.05+.10*P+.55*G);
float ia=smoothstep(.007,.0,abs(a))*step(b,0.),ib=smoothstep(.007,.0,abs(b))*step(a,0.);g+=vec3(1.)*(ia+ib)*.38;
vec2 L=normalize(vec2(-.55,-.83));float nl=dot(n,L);
float band=smoothstep(0.,-.006,d)*smoothstep(-.030,-.008,d);
g+=vec3(1.)*band*(pow(max(nl,0.),3.)*1.0+pow(max(-nl,0.),5.)*.65+.10);
vec2 s=(p-m-vec2(-.052,-.088))*mat2(.84,-.54,.54,.84);float sp=smoothstep(1.,.2,length(s/vec2(.050,.017)));g+=sp*.62;
g+=vec3(1.,.97,.9)*smoothstep(-.05,0.,d)*max(-nl,0.)*.16;
c=mix(c,g,smoothstep(.0015,-.0015,d));c+=vec3(1.,.85,.95)*G*.20*exp(-max(d,0.)*9.);
gl_FragColor=vec4(c,1.);}`;
const R=.168,CX=.54,CY=1.268,FAR=.60,near=p=>R*(2.28-1.86*(p/100)**1.5);
function create(poster){
const photo=poster.querySelector('.ph'),cv=poster.querySelector('canvas'),num=poster.querySelector('.num').firstChild;
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
let gl=null,U=null,raf=0;
const initGL=()=>{const mk=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
 const pr=gl.createProgram();gl.attachShader(pr,mk(gl.VERTEX_SHADER,'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}'));gl.attachShader(pr,mk(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,'a');gl.vertexAttribPointer(gl.getAttribLocation(pr,'a'),2,gl.FLOAT,false,0,0);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const k of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,photo);
 cv.width=766;cv.height=1375;gl.viewport(0,0,766,1375);
 U={};for(const k of['A','B','R','K','G','P'])U[k]=gl.getUniformLocation(pr,k)};
const ready=photo.decode().then(()=>{gl=cv.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});if(gl)initGL();cv.hidden=!U}).catch(e=>{U=null;cv.hidden=true;console.warn('steklo',e)});
cv.addEventListener('webglcontextlost',()=>{U=null;cv.hidden=true});
function draw(d,g,p){if(!U)return;const h=d/2,t=.10*Math.min(1,d/(2*R));gl.uniform2f(U.A,CX-h,CY+t*h);gl.uniform2f(U.B,CX+h,CY-t*h);gl.uniform1f(U.R,R);gl.uniform1f(U.K,.10);gl.uniform1f(U.G,g);gl.uniform1f(U.P,p/100);gl.drawArrays(gl.TRIANGLES,0,3)}
async function play(pct,onDone){
 cancelAnimationFrame(raf);const id=play.id=(play.id||0)+1;num.data=calm?pct:0;
 await Promise.race([ready,new Promise(r=>setTimeout(r,2500))]);if(id!==play.id)return;
 const to=near(pct);if(calm){draw(to,0,pct);num.data=pct;onDone();return}
 let t0=0,said=false;const T=1.1;
 const step=now=>{if(id!==play.id)return;t0=t0||now;const t=(now-t0)/1000;
  const m=t<T?1-.30*(t/T)**2:.70*Math.exp(-3.1*(t-T))*Math.cos(4.6*(t-T)),x=t-T-.34;
  draw(to+(FAR-to)*m,x>0?(pct/100)**2*Math.exp(-3*x)*Math.min(1,x*9):0,pct);
  const n=Math.min(1,Math.max(0,(t-T+.25)/1.5));num.data=Math.round(pct*(1-(1-n)**3));
  if(n===1&&!said){said=true;onDone()}
  if(t<4.4)raf=requestAnimationFrame(step);else draw(to,0,pct)};
 raf=requestAnimationFrame(step)}
return{play}}
window.LVCGlass={create};
})();
