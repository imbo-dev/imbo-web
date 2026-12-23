// The same file as the site's (site/src/gl/shader.ts): what the two characters and the bubble look like is changed there and copied here.
//
// 两个 agent 和一只气泡，全部在一个片元着色器里解析求交。几何与 brand/next 的 agents.py、bubble_mesh.py 同一组数：
// 头是半径 1 的球，眼睛画在 1/112 的单位上；气泡单位是 1/74 头半径，截面是 2.5 次的超椭圆。
export const vertex = `#version 300 es
layout(location=0) in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

export const fragment = `#version 300 es
precision highp float;
uniform vec2 uRes;uniform float uDpr;
/* 两个头和气泡各自待在浅底还是深底：0 浅，1 深 */
uniform vec3 uDark;
/* 气泡的本体和投影各画多少。只借它的光、不画它时是 0 */
uniform vec2 uDraw;
uniform vec4 uHead[2];
uniform vec4 uBody[2];
uniform vec4 uFace[2];
uniform mat3 uLook[2];
uniform vec4 uBub;
uniform mat3 uBubRot;
uniform vec4 uBox;
uniform vec4 uTail;
uniform vec4 uDots;
out vec4 o;

const vec3 KEY=vec3(-.41,.69,.597);
const vec3 TOP=vec3(0.,.79,-.613);
const vec3 AMB=vec3(0.,.6,.8);
const vec3 AIR=vec3(.905,.913,.955);

vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 enc(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float sat(float x){return clamp(x,0.,1.);}
/* 高斯模糊过的边：d 是到边的距离，s 是标准差 */
float soft(float d,float s){float x=d/(s*1.4142);float t=1./(1.+.47047*abs(x));float e=1.-(t*(.3480242+t*(-.0958798+t*.7478556)))*exp(-x*x);return .5-.5*sign(x)*e;}

/* 到二次贝塞尔的距离与参数 */
vec2 bez(vec2 p,vec2 A,vec2 B,vec2 C){
  vec2 a=B-A,b=A-2.*B+C,c=a*2.,d=A-p;float bb=dot(b,b);
  if(bb<1e-3){vec2 e=C-A;float h=sat(dot(p-A,e)/dot(e,e));return vec2(length(p-A-e*h),h);}
  float kk=1./bb,kx=kk*dot(a,b),ky=kk*(2.*dot(a,a)+dot(d,b))/3.,kz=kk*dot(d,a);
  float q3=ky-kx*kx,q=kx*(2.*kx*kx-3.*ky)+kz,q33=q3*q3*q3,h=q*q+4.*q33;
  if(h>=0.){h=sqrt(h);vec2 x=(vec2(h,-h)-q)/2.;vec2 u=sign(x)*pow(abs(x),vec2(1./3.));float t=sat(u.x+u.y-kx);vec2 w=d+(c+b*t)*t;return vec2(length(w),t);}
  float z=sqrt(-q3),v=acos(clamp(q/(q3*z*2.),-1.,1.))/3.,m=cos(v),n=sin(v)*1.7320508;
  vec2 t=clamp(vec2(m+m,-n-m)*z-kx,0.,1.);vec2 w0=d+(c+b*t.x)*t.x,w1=d+(c+b*t.y)*t.y;float d0=dot(w0,w0),d1=dot(w1,w1);
  return d0<d1?vec2(sqrt(d0),t.x):vec2(sqrt(d1),t.y);
}
float stroke(vec2 p,float c,float hw,float t){return bez(p,vec2(-hw,0.),vec2(0.,c),vec2(hw,0.)).x-t;}

/* 一只眼睛的有向距离，f = 眨眼、笑、离线的权重，w 是画面上往右倒的角度。
   换表情先眯成一条线，再弯上去（笑）或弯下去（离线）。这里不能直接混两个形状的距离，中间会变成菱形 */
float eye(vec2 p,vec4 f){
  float s=sat(f.x+2.*(f.y+f.z)),a=sat(2.*f.y-1.),b=sat(2.*f.z-1.);
  if(a+b>.001)return stroke(p-vec2(0.,4.-9.*a-2.*b),25.*a-22.*b,9.+9.5*a+8.*b,4.+3.8*a+3.5*b);
  vec2 h=mix(vec2(10.5,25.),vec2(13.,4.),s);float r=min(h.x,h.y);vec2 q=abs(p-vec2(0.,6.-2.*s))-h+r;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
}
/* n 是世界方向。眼睛的圆心跟着球面转，形状只按转角收窄，不斜切，转头时仍是图标里那种干净的胶囊 */
float eyes(vec3 n,mat3 M,vec4 f){
  float best=99.;vec2 up=vec2(sin(f.w),cos(f.w));
  for(int i=0;i<2;i++){
    float cx=i==0?-30.:30.;vec3 l=vec3(cx,0.,0.)/112.;l.z=sqrt(1.-dot(l,l));vec3 c=vec3(dot(M[0],l),dot(M[1],l),dot(M[2],l));if(c.z<.15)continue;
    vec2 q=(n.xy-c.xy)*112.;q=vec2(q.x*up.y-q.y*up.x,dot(q,up));vec2 k=vec2(sqrt(max(1.-c.x*c.x,.2)),sqrt(max(1.-c.y*c.y,.2)));
    best=min(best,eye(q/k,f)*min(k.x,k.y));
  }
  return best;
}

/* 气泡的平面轮廓，负数在里面 */
float outline(vec2 p){
  vec2 b=uBox.xy;float r=uBox.z;vec2 q=abs(p)-b+r;float d=min(max(q.x,q.y),0.)+length(max(q,0.))-r;
  if(uTail.y>.01){
    vec2 t=vec2(p.x*-uTail.x,p.y)+b-(1.-uTail.y)*.46*r;float k=uTail.y*r/27.;
    vec2 h=bez(t,vec2(21.5,11.)*k,vec2(17.,-6.)*k,vec2(4.,-11.2)*k);
    float e=h.x-mix(10.5,1.6,pow(h.y,.8))*k;float s=15.*k;float w=max(s-abs(d-e),0.)/s;d=min(d,e)-w*w*w*s*.1667;
  }
  return d;
}
float solid(vec3 p){float q=max(1.+outline(p.xy)/27.,0.),z=abs(p.z)/uBox.w;return 1.-pow(pow(q,2.5)+pow(z,2.5),.4);}

/* 方形柔光箱在反射方向上的亮度，w 是半宽，s 是粗糙造成的虚边 */
float box(vec3 r,vec3 L,vec2 w,float s){
  float c=dot(r,L);if(c<=.05)return 0.;vec3 X=normalize(cross(vec3(0.,1.,0.),L)),Y=cross(L,X);
  vec2 u=vec2(dot(r,X),dot(r,Y))/c;vec2 e=smoothstep(w+s,w-s,abs(u));return e.x*e.y*smoothstep(.05,.3,c);
}
/* 从 P 沿 r 看气泡所在的平面，落在气泡里的程度 */
float seeBubble(vec3 P,vec3 r,float blur){
  if(uBub.w<.01)return 0.;vec3 c=vec3(uBub.x,-uBub.y,0.)-P;float un=uBub.z;
  /* 反射线到气泡中心最近的点，气泡当成一个椭球 */
  float t=max(dot(c,r),0.);vec3 m=uBubRot*(r*t-c)/un;
  float d=length(m/vec3(uBox.x+4.,uBox.y+4.,uBox.w+6.));
  return smoothstep(1.+blur,1.-blur,d)*smoothstep(0.,un*20.,t);
}

vec4 over(vec4 a,vec4 b){return a+b*(1.-a.a);}

vec4 head(int i,vec2 p){
  vec4 H=uHead[i];float R=H.z,dk=i==0?uDark.x:uDark.y;if(H.w<.002)return vec4(0.);
  vec2 q=vec2(p.x-H.x,H.y-p.y)/R/uBody[i].xy;float l=length(q);
  float cover=sat((1.-l)*R*uDpr*min(uBody[i].x,uBody[i].y)+.5);if(cover<=0.)return vec4(0.);
  if(l>.9995)q*=.9995/l;
  vec3 n=vec3(q,sqrt(max(1.-dot(q,q),0.)));vec3 P=vec3(H.x,-H.y,uBody[i].z)+n*R;
  float ed=eyes(n,uLook[i],uFace[i]),px=112./(R*uDpr),ek=sat(.5-ed/px);
  vec3 r=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);float rim=1.-n.z,fr=pow(rim,5.);
  /* 气泡：挡住主光，也把蓝光洒在头上 */
  vec3 toB=vec3(uBub.x,-uBub.y,0.)-P;float un=uBub.z,Db=length(toB)/un;vec3 bd=toB/max(length(toB),1.);
  float hit=uBub.w*(uBox.x*uBox.y)/(Db*Db+400.);
  float blueLit=hit*(.35+.65*sat(dot(n,bd)));
  float shade=1.-.42*seeBubble(P,normalize(KEY+vec3(0.,0.,.35)),.55)*uBub.w;
  vec3 blue=vec3(.05,.2,1.);
  vec3 c;
  if(i==0){
    float edge=(1.-dk)*smoothstep(.55,1.,rim)*smoothstep(-.3,.7,dot(n,vec3(-.45,.89,0.)));
    vec3 al=mix(vec3(.945,.945,.965),vec3(.434,.445,.533),edge*.55);
    float lo=mix(.64,.5,dk),am=mix(.25,.33,dk);
    c=al*(AIR*(lo+am*dot(n,AMB))+mix(.42,.5,dk)*sat(dot(n,KEY)*.86+.14)*shade);
    c+=al*blue*blueLit*mix(1.5,2.2,dk);
    c+=(.03+.5*fr)*blue*seeBubble(P,r,.8)*.6;
    c+=.035*box(r,KEY,vec2(.42),.35);
    /* 眼睛周围一圈极浅的接触影 */
    c*=1.-.16*smoothstep(7.,0.,ed);
    vec3 k=vec3(.0042,.0042,.0056)+(.03+.3*fr)*AIR*(.1+.09*dot(r,AMB))+.03*box(r,KEY,vec2(.22,.3),.2)+blue*blueLit*.02;
    c=mix(c,k,ek);
  }else{
    vec3 al=mix(vec3(.0058,.0056,.0078),vec3(.0125,.0115,.0165),dk);
    c=al*(.6+.3*dot(n,AMB)+.5*sat(dot(n,KEY)));
    float F=.034+.42*fr;
    c+=F*AIR*(.4+.36*dot(r,AMB))*mix(1.,.72,dk);
    c+=.05*box(r,KEY,vec2(.46,.4),.55);
    c+=(.05+.42*fr)*mix(1.,1.35,dk)*3.*box(r,TOP,vec2(.8,.3),.3)*(1.-.75*seeBubble(P,r,.5)*uBub.w);
    float side=smoothstep(.55,1.,rim)*dk;c+=side*vec3(.105,.115,.15)*smoothstep(.1,.95,abs(n.x))*smoothstep(-.9,.2,n.y);
    float big=sat(un*74./R);c+=(.1+.6*fr)*blue*1.5*big*seeBubble(P,r,mix(1.2,.4,big));
    c+=blue*blueLit*.05;
    vec3 w=vec3(.98)*(.72+.2*dot(n,AMB)+.3*sat(dot(n,KEY)));w+=blue*blueLit*1.2;
    c=mix(c,w,ek);
  }
  return vec4(enc(c),1.)*cover*H.w;
}

vec4 bubble(vec2 p){
  if(uBub.w<.002)return vec4(0.);float un=uBub.z;vec2 q=vec2(p.x-uBub.x,uBub.y-p.y)/un;
  float bound=length(uBox.xy)+18.;if(dot(q,q)>bound*bound)return vec4(0.);
  vec3 ro=uBubRot*vec3(q,0.),rd=uBubRot*vec3(0.,0.,-1.);
  float t=-bound,best=1e3,tb=0.;bool hit=false;float half_=uBox.w;
  /* 先跳到包住气泡的薄板上 */
  float inv=1./(abs(rd.z)+1e-4);float t0=(-ro.z-sign(rd.z)*half_*1.02)/rd.z;t=max(t,min(t0,t0+0.));
  for(int i=0;i<30;i++){float d=-solid(ro+rd*t)*half_;if(d<best){best=d;tb=t;}if(d<.02){hit=true;break;}t+=max(d*.92,.12);if(t>bound)break;}
  float aa=un*uDpr;float cover=hit?1.:sat(.5-best*aa*.5);if(cover<=.003)return vec4(0.);
  vec3 s=ro+rd*tb;const vec2 k=vec2(1.,-1.);float h=.35;
  vec3 g=k.xyy*solid(s+k.xyy*h)+k.yyx*solid(s+k.yyx*h)+k.yxy*solid(s+k.yxy*h)+k.xxx*solid(s+k.xxx*h);
  vec3 n=normalize(-g)*uBubRot;                       /* 转回世界坐标：正交阵的转置 */
  float y=sat((uBox.y-s.y)/(2.*uBox.y+9.));
  vec3 top=vec3(.125,.306,1.),mid=vec3(.023,.133,.973),low=vec3(.007,.051,.658);
  vec3 al=y<.5?mix(top,mid,y*2.):mix(mid,low,y*2.-1.);
  n=normalize(vec3(n.xy,max(n.z,.12)));float rim=1.-n.z,fr=pow(rim,5.)*.6;vec3 r=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  vec3 c=al*(AIR*(.62+.3*dot(n,AMB))+.62*sat(dot(n,KEY)*.85+.15));
  c+=(.05+.5*fr)*AIR*box(r,KEY,vec2(.55,.4),.4)*1.1;
  c+=(.06+.42*fr)*1.5*box(r,TOP,vec2(1.2,.4),.4);
  c+=.05*fr*AIR;
  /* 正在输入的三个点 */
  if(uDots.x>.01){
    float dd=1e3;for(int i=0;i<3;i++){float ph=i==0?uDots.y:i==1?uDots.z:uDots.w;dd=min(dd,length(s.xy-vec2(float(i-1)*20.,ph*6.))-7.*uDots.x);}
    float dk=sat(.5-dd*aa)*step(0.,s.z*sign(-rd.z)+1.);
    c*=1.-.25*smoothstep(3.5,0.,dd)*(1.-dk);
    c=mix(c,vec3(.97)*(.82+.16*dot(n,AMB)+.1*sat(dot(n,KEY))),dk);
  }
  c=mix(c,vec3(.0212,.1221,.8879),uTail.z);           /* #2862F2，界面里自己这边的气泡 */
  return vec4(enc(c),1.)*cover*uBub.w;
}

void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr;
  /* 投影落在纸上：头是一圈虚边，气泡往下错开、带一点蓝 */
  vec4 sh=vec4(0.);
  for(int i=0;i<2;i++){vec4 H=uHead[i];if(H.w<.002)continue;vec2 q=(p-H.xy)/uBody[i].xy;float d=length(q-vec2(.03,.045)*H.z)-H.z;
    float a=soft(d,H.z*.055)*.2+soft(d-.02*H.z,H.z*.2)*.17;float dk=i==0?uDark.x:uDark.y;a*=mix(1.,2.3,dk)*H.w;sh=over(vec4(mix(vec3(.165,.165,.225),vec3(0.),dk)*a,a),sh);}
  if(uBub.w*uDraw.y>.002){float un=uBub.z;vec2 q=vec2(p.x-uBub.x,uBub.y-p.y)/un+vec2(-2.,15.);float d=outline((uBubRot*vec3(q,0.)).xy);
    float a=(soft(d+3.,7.)*.3+soft(d,18.)*.16)*uBub.w*uDraw.y*(1.-uTail.z)*mix(1.,1.7,uDark.z);sh=over(vec4(mix(vec3(.1,.22,.62),vec3(.01,.03,.12),uDark.z)*a,a),sh);}
  vec4 c=head(0,p);c=over(head(1,p),c);if(uDraw.x>.002)c=over(bubble(p)*uDraw.x,c);
  o=over(c,sh);
}`;
