const NOISE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
float hash(vec2 p){p=fract(p*vec2(.1031,.1030)+.17);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.7);}
// Las cuatro esquinas de «hash» a la vez: es lo que más se repite por píxel.
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 x=fract(vec2(i.x,i.x+1.)*.1031+.17).xyxy,y=fract(vec2(i.y,i.y+1.)*.1030+.17).xxyy;
  vec4 d=x*(y+33.33)+y*(x+33.33);x+=d;y+=d;vec4 h=fract((x+y)*x*7.13+y*3.7);
  vec2 m=mix(h.xz,h.yw,f.x);return mix(m.x,m.y,f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float star(vec2 p,float r){p=abs(p);return min(max(p.x,p.y),(p.x+p.y)*.7071)-r;}
`;

/** Luz común: sol con sombra, cielo, antorchas y niebla que cierra la maqueta. */
const LIGHT = `
uniform vec3 uSunDir,uSun,uSky,uGround,uFogColor,uEye; uniform vec2 uFog;
uniform vec3 uLampAt[8],uLampColor[8]; uniform int uLamps;
uniform sampler2DShadow uShadow; uniform mat4 uSunView; uniform float uTime,uCaustic;
float sunlight(vec3 p,vec3 n){
  vec4 s=uSunView*vec4(p+n*.045,1.);vec3 q=s.xyz*.5+.5;
  if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  float l=0.;for(int i=0;i<9;i++)l+=texture(uShadow,vec3(q.xy+(vec2(i%3,i/3)-1.)*.00075,q.z-.0012));
  return l/9.;}
// Devuelve la luz de las antorchas y, aparte, su brillo: así basta con recorrerlas una vez.
vec3 lamps(vec3 p,vec3 n,vec3 v,float gloss,out vec3 shine){vec3 sum=vec3(0.);shine=vec3(0.);
  for(int i=0;i<uLamps;i++){vec3 d=uLampAt[i]-p;float r=dot(d,d);if(r>=60.)continue;vec3 l=d/sqrt(r);
    vec3 c=uLampColor[i]*(smoothstep(60.,8.,r)/(1.+r*.55));
    sum+=c*max(0.,dot(n,l)*.75+.25);if(gloss>0.)shine+=c*3.*pow(max(0.,dot(n,normalize(l+v))),40.);}
  return sum;}
vec3 around(vec3 r){
  vec3 c=mix(uGround*.7,uSky*1.5,smoothstep(-.35,.7,r.y));
  c+=uSun*.9*pow(max(0.,dot(r,uSunDir)),6.);
  return c+uSun*1.6*smoothstep(.93,.97,dot(r,normalize(uSunDir+vec3(.25,.35,-.1))));}
vec3 lit(vec3 p,vec3 n,vec3 base,float gloss,float metal){
  vec3 v=normalize(uEye-p);float sun=max(0.,dot(n,uSunDir));
  float shade=sun>0.?sunlight(p,n):0.;
  vec3 hemi=mix(uGround,uSky,n.y*.5+.5);
  vec3 shine,torch=lamps(p,n,v,gloss,shine);
  vec3 c=base*(uSun*sun*shade+hemi+torch)*(1.-metal*.6);
  if(uCaustic>0.){float k=pow(1.-abs(noise(p.xz*1.7+uTime*.35)-noise(p.xz*1.9-uTime*.3+7.)),9.);c+=base*uSun*k*uCaustic*max(0.,n.y)*(.4+.6*shade);}
  float f=1.-max(0.,dot(n,v));
  if(gloss>0.){float fresnel=mix(.04+.7*f*f*f*f*f,1.,metal);
    vec3 h=normalize(uSunDir+v),tint=mix(vec3(1.),base*1.5,metal);
    c+=gloss*tint*(around(reflect(-v,n))*fresnel+uSun*shade*(.25+metal)*pow(max(0.,dot(n,h)),60.)*1.4+(torch+shine)*.12);}
  return c+base*uSun*.12*f*f*shade;}
float fog(vec3 p){float d=length((p.xz-vec2(0.,-1.))*vec2(.86,1.));
  return smoothstep(uFog.x,uFog.y,d+.9*(noise(p.xz*.5+uTime*.05)-.5));}
`;

const WORLD_IN = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in vec4 aMat;
uniform mat4 uView,uModel; uniform float uWind,uGrow;
vec3 swing(vec3 p){float w=aMat.w;return p+w*vec3(sin(uWind*1.3+p.x*.9+p.z*.6),0.,cos(uWind*1.1+p.z*.8))*.055;}
`;

export const WORLD_VERTEX = `${NOISE}${WORLD_IN}
out vec3 vPos,vLocal,vNor,vCol; out vec4 vMat;
void main(){vec4 w=uModel*vec4(aPos,1.);w.xyz=swing(w.xyz);
  vNor=mat3(uModel)*aNor;w.xyz+=normalize(vNor)*uGrow;vPos=w.xyz;vLocal=aPos;vCol=aCol;vMat=aMat;gl_Position=uView*w;}`;

export const WORLD_FRAGMENT = `${NOISE}${LIGHT}
in vec3 vPos,vLocal,vNor,vCol; in vec4 vMat; out vec4 outColor;
uniform vec3 uFig,uFigGrain,uFigGlow,uMetal; uniform vec2 uFigKind; uniform float uFlash; uniform vec4 uInk;
uniform int uTile; uniform vec3 uTileA,uTileB,uTileC; uniform sampler2D uMarks,uGlyphs; uniform float uTurned; uniform vec3 uHint;
// Losetas: dos colores, un tercero para vetas o grietas, y ocho materiales.
vec3 tile(vec2 w,vec2 id,float odd,out float gloss,out vec3 glow){
  vec2 q=w+id*3.7;float n=fbm(q*2.),v=hash(id);vec3 c=mix(uTileA,uTileB,odd);glow=vec3(0.);gloss=.5;
  if(uTile==0){c*=.82+.25*n+.12*v+.08*(noise(w*26.)-.5);gloss=.7;}
  else if(uTile==1){float r=pow(1.-abs(2.*fbm(q*1.1+fbm(q)*2.)-1.),12.);c=mix(c*(.85+.3*n),uTileC,r*.4);gloss=1.;}
  else if(uTile==2){float m=abs(fbm(q*1.6+fbm(q*2.)*1.4)-.47);float k=smoothstep(.03,.0,m);c*=.75+.5*n;
    if(odd>.5)glow=uTileC*(k*(.6+.5*sin(uTime*1.3+n*9.))+.12*smoothstep(.12,.0,m));else c*=1.-.45*k;gloss=.45;}
  else if(uTile==3){float k=smoothstep(.02,.0,abs(fbm(q*1.2+fbm(q))-.47));c*=.9+.25*n;c=mix(c,uTileC,k*.55);gloss=1.4;}
  else if(uTile==4){vec2 g=mod(id.x+id.y,2.)<1.?q:q.yx;float r=fbm(vec2(g.x*1.2,g.y*10.)+fbm(g*2.)*1.6);c*=.62+.65*r;c*=.9+.2*noise(vec2(g.x*5.,g.y*80.));gloss=.4;}
  else if(uTile==5){c*=.72+.42*n;float chip=smoothstep(.62,.7,fbm(q*3.1));c=mix(c,c*.6,chip*.6);
    float moss=smoothstep(.6,.72,fbm(w*1.1+4.)+.16*(1.-min(min(fract(w.x),1.-fract(w.x)),min(fract(w.y),1.-fract(w.y)))*4.));c=mix(c,uTileC*(.6+.6*n),moss*.6);gloss=.15;}
  else if(uTile==6){float s=sin(w.y*24.+3.*noise(w*3.))*.5+.5;c*=.86+.1*s+.12*n;c=mix(c,uTileC,.25*smoothstep(.68,.8,noise(q*7.)));gloss=.25;}
  else{vec2 g=q*2.2;vec2 i=floor(g+.5*g.yx);float facet=hash(i);c*=.7+.6*facet;glow=uTileC*.2*smoothstep(.55,1.,facet)*(.6+.4*sin(uTime+facet*30.));gloss=1.5;}
  return c;}
float glyph(vec2 f,float index){if(any(lessThan(f,vec2(0.)))||any(greaterThan(f,vec2(1.))))return 0.;return texture(uGlyphs,vec2((index+f.x)/16.,f.y)).r;}
void main(){
  if(uInk.a>0.){outColor=uInk;return;}
  int kind=int(vMat.z+.5);vec3 n=normalize(vNor),c=vCol,p=vPos;
  // Lo que la niebla tapa del todo no se ilumina.
  float mist=kind==20||kind==30?0.:fog(p);if(mist>=1.){outColor=vec4(uFogColor,1.);return;}
  float gloss=vMat.x,metal=0.;vec3 glow=vCol*vMat.y;
  if(kind==30){
    // Llega lo cerca que está el borde del latón: el corte se hace por píxel y sale limpio.
    metal=smoothstep(-.5,.5,vCol.r/max(fwidth(vCol.r),1e-4));vec3 q=vLocal*5.;float cloud=noise(q.xy+q.z*.7)+.5*noise(q.zy*2.2+q.x);float g=0.;
    if(uFigKind.x>2.5)g=smoothstep(.1,.0,abs(sin((q.x*.7+q.y+q.z*.5)*1.2+cloud*6.)));
    else if(uFigKind.x>1.5)g=.75*smoothstep(.2,.9,sin(length(vLocal.xz+vec2(.5,0.))*70.+cloud*5.+vLocal.y*3.)*.5+.5);
    else if(uFigKind.x>.5)g=.7*smoothstep(.4,.0,abs(sin((q.x*.7+q.y+q.z*.5)*1.2+cloud*6.)))+.25*smoothstep(.6,1.3,cloud);
    c=mix(mix(uFig,uFigGrain,g),uMetal,metal);c*=mix(.5,1.,max(vMat.y,smoothstep(0.,.16,vLocal.y)));
    float edge=1.-max(0.,dot(n,normalize(uEye-p)));
    glow=(1.-metal)*(uFigGlow*(.5+1.5*edge)+(uFigKind.x>2.5?uFigGrain*g*(.7+.3*sin(uTime*2.+cloud*8.)):vec3(0.)))+uHint*(.03+edge*edge*.3);
    gloss=mix(uFigKind.y,1.,metal);
  }else if(kind==20){
    vec2 w=p.xz+4.;vec2 id=clamp(floor(w),0.,7.),f=fract(w);float odd=vCol.r;
    c=tile(w,id,odd,gloss,glow);
    float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y));c*=.72+.28*smoothstep(.0,.09,e);
    vec3 ink=odd>.5?uTileA:uTileB;
    vec2 g=uTurned>.5?1.-f:f;bool front=uTurned>.5?id.y<.5:id.y>6.5,side=uTurned>.5?id.x>6.5:id.x<.5;
    if(front)c=mix(c,ink,.9*glyph((vec2(g.x,1.-g.y)-vec2(.76,.05))/.2,id.x));
    if(side)c=mix(c,ink,.9*glyph((vec2(g.x,1.-g.y)-vec2(.05,.75))/.2,8.+7.-id.y));
    // Señales luminosas, como las casillas de un juego de arena.
    vec4 m=texelFetch(uMarks,ivec2(id),0);float t=m.r*255.;float frame=smoothstep(.1,.075,abs(e-.1))+.35*smoothstep(.34,.0,e);
    float beat=.8+.2*sin(uTime*3.2);vec3 mark=vec3(0.);
    if(t>4.5)mark=vec3(1.6,.08,.05)*(frame+.6)*(.7+.3*sin(uTime*7.));
    else if(t>3.5)mark=vec3(1.7,.25,.12)*frame*beat;
    else if(t>2.5)mark=vec3(1.,.48,.03)*(frame*.7+.55);
    else if(t>1.5){mark=vec3(.12,1.05,1.25)*frame*beat;mark+=vec3(.2,1.2,1.4)*smoothstep(.02,-.02,star(f-.5,.11))*.7;}
    else if(t>.5)mark=vec3(1.,.66,.1)*(frame*.75+.3);
    // Tiñe la loseta además de brillar: a pleno sol, el brillo solo no se nota sobre una casilla clara.
    if(n.y>.5){float k=min(1.,length(mark));c=mix(c,mark*.55,.8*k);glow+=mark*.45;glow+=vec3(1.5,1.1,.45)*m.g*(.4+frame);glow+=vec3(.9,1.,1.1)*m.b*smoothstep(.05,.03,abs(e-.05));}
  }else{
    float broad=fbm(p.xz*1.1+p.y*.8),fine=noise(vec2(p.x*7.+p.y*9.,p.z*7.-p.y*5.));
    c*=.78+.34*broad+.14*fine;
    vec2 side=abs(n.x)>abs(n.z)?p.zy:p.xy;
    if(kind==1&&n.y>.5){vec2 g=p.xz*1.35;g.x+=.5*mod(floor(g.y),2.);vec2 f=fract(g);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y));c*=(.8+.4*hash(floor(g)))*(.55+.45*smoothstep(.02,.07,e));}
    else if(kind==2&&abs(n.y)<.6){vec2 g=side*vec2(1.6,3.2);g.x+=.5*mod(floor(g.y),2.);vec2 f=fract(g);float e=min(min(f.x,1.-f.x)*2.,min(f.y,1.-f.y));c*=(.82+.32*hash(floor(g)+3.))*(.6+.4*smoothstep(.02,.1,e));}
    else if(kind==3){vec2 g=(n.y>.6?p.xz:side)*2.6;vec2 i=floor(g),f=fract(g)-.5;vec3 t=vec3(.8,.78,.7);
      t=mix(t,vec3(.02,.07,.36),smoothstep(.02,-.02,star(f,.34)));t=mix(t,vec3(.82,.8,.7),smoothstep(.02,-.02,star(f,.23)));
      t=mix(t,mod(i.x+i.y,2.)<1.?vec3(.7,.24,.02):vec3(.02,.25,.2),smoothstep(.02,-.02,star(f,.15)));
      t=mix(t,vec3(.02,.25,.2),smoothstep(.2,.17,1.-abs(f.x)-abs(f.y)));c=t*(.85+.2*hash(i));gloss=.9;}
    else if(kind==4){float s=abs(fract((abs(n.x)>abs(n.z)?p.z:p.x)*3.4)-.5)*2.;c*=.55+.6*sqrt(max(0.,1.-s*s))+.2*(hash(floor(p.xz*3.4))-.5);c*=.8+.2*step(.12,fract(p.y*4.));}
    else if(kind==5){vec2 g=vec2((abs(n.x)>.5?p.z:p.x)*1.,p.y+p.z*.3)*vec2(.7,5.5);float e=min(fract(g.y),1.-fract(g.y));c*=(.75+.4*hash(vec2(floor(g.y),2.)))*(.55+.45*smoothstep(.02,.12,e))*(.85+.3*noise(g*vec2(9.,1.5)));}
    else if(kind==6){float l=noise(p.xz*8.+p.y*7.);float up=n.y*.5+.5;c*=.5+.55*up+.75*smoothstep(.52,.78,l)*up;c+=vCol*.18*smoothstep(.7,.85,noise(p.zy*13.+p.x*5.));}
    else if(kind==7){float edge=1.-abs(dot(n,normalize(uEye-p)));glow+=vCol*(.18+1.1*edge*edge)*(.85+.15*sin(uTime*1.4+p.x*2.+p.z));gloss=1.6;}
    else if(kind==8){c+=.35*step(.985,hash(floor(p.xz*34.+p.y*20.)))*vec3(1.);gloss=.25;}
    else if(kind==10)glow=vCol*(1.5+.25*sin(uTime*2.+p.x*9.+p.z*5.));
  }
  vec3 o=lit(p,n,c,gloss,metal)+glow+vec3(uFlash);
  outColor=vec4(mix(o,uFogColor,mist),1.);}`;

export const SHADOW_VERTEX = `${NOISE}${WORLD_IN}
void main(){vec4 w=uModel*vec4(aPos,1.);w.xyz=swing(w.xyz);gl_Position=uView*w;}`;
export const SHADOW_FRAGMENT = `#version 300 es
precision mediump float;void main(){}`;

/** Agua, lava, nubes o abismo. En `aCol.r` llega la profundidad hasta el terreno. */
export const LIQUID_FRAGMENT = `${NOISE}${LIGHT}
in vec3 vPos,vLocal,vNor,vCol; in vec4 vMat; out vec4 outColor;
uniform vec3 uShallow,uDeep,uFoam; uniform int uLiquid;
void main(){
  vec3 p=vPos;float mist=fog(p);if(mist>=1.){outColor=vec4(uFogColor,1.);return;}
  float d=vCol.r;vec2 w=p.xz;vec3 c;float a=1.;
  if(uLiquid==1){ // lava
    vec2 q=w*.75+vec2(uTime*.05,uTime*.08);float n=fbm(q+fbm(q*1.6-uTime*.05)*1.5);
    float crust=smoothstep(.36,.62,n+.12*smoothstep(.5,.0,d));
    c=mix(uShallow*(1.3+.5*sin(uTime+n*12.)),uDeep,crust);c+=uFoam*smoothstep(.05,.0,abs(n-.42))*1.2+uFoam*.7*smoothstep(.22,.0,d);
  }else if(uLiquid==2){ // mar de nubes
    vec2 q=w*.33+vec2(uTime*.025,0.);float n=fbm(q+fbm(q*1.7)*.9);float m=fbm(q+vec2(.12,.16)+fbm(q*1.7)*.9);
    c=mix(uDeep,uShallow,smoothstep(.25,.7,n));c+=uFoam*clamp((n-m)*3.4,-.3,.6);c*=uSun*.55+uSky*.9;
  }else{
    vec2 e=vec2(.06,0.);
    #define H(q) (fbm((q)*1.5+vec2(uTime*.16,uTime*.1))+.6*noise((q)*3.7-uTime*.35))
    float h=H(w);vec3 n=normalize(vec3(h-H(w+e.xy),.22,h-H(w+e.yx)));vec3 v=normalize(uEye-p);
    c=mix(uShallow,uDeep,smoothstep(.0,1.7,d+.3*(h-.7)));
    vec3 shine,torch=lamps(p,n,v,1.,shine);c*=uSun*.55*(.4+.6*sunlight(p,vec3(0.,1.,0.)))+uSky*1.15+(torch+shine)*.5;
    float f=pow(1.-max(0.,dot(n,v)),3.);c+=around(reflect(-v,n))*(.12+.75*f);
    if(uLiquid==3){float b=fbm(vec2(w.x*.45+uTime*.05,w.y*.12)+h*.12);c+=mix(vec3(.03,1.,.42),vec3(.35,.12,.9),smoothstep(-2.,-11.,w.y+3.*b))*smoothstep(.42,.75,b)*.75;}
    float line=smoothstep(.16,.08,d+.09*sin(uTime*1.1+h*8.))+.55*smoothstep(.05,.0,abs(d-.33-.08*sin(uTime*.7+w.x))-.02*h);
    c=mix(c,uFoam*(uSun*.6+uSky),clamp(line,0.,.85)*smoothstep(.35,.7,h));
    a=clamp(.55+d*1.2,0.,.97);
  }
  outColor=vec4(mix(c,uFogColor,mist),a);}`;

export const PARTICLE_VERTEX = `#version 300 es
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aCol; uniform mat4 uView; uniform float uPixels; out vec4 vCol;
void main(){vCol=aCol;gl_Position=uView*vec4(aPos.xyz,1.);gl_PointSize=min(180.,aPos.w*uPixels/gl_Position.w);}`;
export const PARTICLE_FRAGMENT = `#version 300 es
precision mediump float;in vec4 vCol;out vec4 o;
void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,r);o=vCol*a*a;}`;

export const SCREEN_VERTEX = `#version 300 es
out vec2 v;void main(){v=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(v*2.-1.,0.,1.);}`;
/** Una figura plana tumbada sobre su casilla. Se pinta encima de la imagen final, con toda la resolución. */
export const FLAT_VERTEX = `#version 300 es
uniform mat4 uView;uniform vec4 uAt,uCell;uniform vec2 uTurn;out vec2 v;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);v=(uCell.xy+vec2(q.x,1.-q.y))*uCell.zw;q=(q-.5)*uAt.w;
  float c=cos(uTurn.x),s=sin(uTurn.x);q=mat2(cos(uTurn.y),sin(uTurn.y),-sin(uTurn.y),cos(uTurn.y))*q;
  gl_Position=uView*vec4(uAt.xyz+vec3(q.x*c-q.y*s,0.,-q.x*s-q.y*c),1.);}`;
export const FLAT_FRAGMENT = `#version 300 es
precision mediump float;in vec2 v;out vec4 o;uniform sampler2D uImage;uniform float uAlpha,uFlash;
void main(){vec4 c=texture(uImage,v);o=vec4(c.rgb+uFlash*c.a,c.a)*uAlpha;}`;
export const BLUR_FRAGMENT = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uImage;uniform vec2 uStep;uniform float uCut;
void main(){vec3 c=vec3(0.);float t=0.;for(int i=-4;i<=4;i++){float w=exp(-float(i*i)*.12);vec3 s=min(texture(uImage,v+uStep*float(i)).rgb,vec3(6.));
  if(uCut>0.)s*=smoothstep(uCut,uCut+.7,max(s.r,max(s.g,s.b)));c+=s*w;t+=w;}o=vec4(c/t,1.);}`;
/**
 * Imagen final: resplandor, contraste, bordes y la onda que da paso a otro escenario.
 * Los bordes se suavizan aquí (FXAA) y no solo al dibujar, porque hasta ajustar el brillo no se sabe cuánto contrastan.
 */
export const FINAL_FRAGMENT = `${NOISE}
in vec2 v;out vec4 o;uniform sampler2D uImage,uBloom,uBefore;uniform float uExposure,uWipe,uAspect,uTime;
const vec3 LUMA=vec3(.3,.59,.11);
vec3 tone(vec2 p,vec3 bloom){vec3 c=(texture(uImage,p).rgb+bloom)*uExposure*.62;return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);}
vec3 smoothed(vec3 bloom){
  vec2 px=1./vec2(textureSize(uImage,0));
  vec3 m=tone(v,bloom),a=tone(v+px*vec2(-.5,-.5),bloom),b=tone(v+px*vec2(.5,-.5),bloom),c=tone(v+px*vec2(-.5,.5),bloom),d=tone(v+px*.5,bloom);
  // La raíz se acerca a lo que nota el ojo: sin ella, los bordes oscuros pasarían por alto.
  vec4 l=sqrt(vec4(dot(a,LUMA),dot(b,LUMA),dot(c,LUMA),dot(d,LUMA)));float k=sqrt(dot(m,LUMA));
  float low=min(k,min(min(l.x,l.y),min(l.z,l.w))),high=max(k,max(max(l.x,l.y),max(l.z,l.w)));
  vec3 least=min(m,min(min(a,b),min(c,d))),most=max(m,max(max(a,b),max(c,d)));
  // Sin borde, solo se afina un poco el detalle, sin salirse de lo que hay alrededor.
  if(high-low<max(.04,high*.12))return clamp(m+(m-(a+b+c+d)*.25)*.8,least,most);
  vec2 way=vec2(l.z+l.w-l.x-l.y,l.x+l.z-l.y-l.w);
  way=clamp(way/(min(abs(way.x),abs(way.y))+max(dot(l,vec4(.03)),.008)),-6.,6.)*px;
  vec3 near=.5*(tone(v-way/6.,bloom)+tone(v+way/6.,bloom)),wide=.5*near+.25*(tone(v-way*.5,bloom)+tone(v+way*.5,bloom));
  float w=sqrt(dot(wide,LUMA));return w<low||w>high?near:wide;}
void main(){
  vec3 c=smoothed(texture(uBloom,v).rgb*.5);
  float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.14);
  vec2 q=(v-.5)*vec2(uAspect,1.);
  c*=1.-.42*smoothstep(.35,1.05,length((v-.5)*1.5));
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  if(uWipe<1.){float a=atan(q.y,q.x);float r=length(q)+.035*noise(vec2(a*4.,uTime*3.))+.02*sin(a*9.+uTime*6.);
    float edge=uWipe*(.62*max(uAspect,1.)+.35);c=mix(texture(uBefore,v).rgb,c,smoothstep(.0,.012,edge-r));
    c+=vec3(.35,.75,1.)*exp(-abs(r-edge)*26.)+vec3(.9,.95,1.)*smoothstep(.014,.0,abs(r-edge));}
  o=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.);}`;
