// The same file as the mascot's kit/native/shader.ts, but for these lines: what the two characters, the bubble and what they
// hold look like is changed there and copied here.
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
/* 气泡的本体、投影各画多少；地面有多高、影子落在地面上（1）还是落在背后的纸上（0） */
uniform vec4 uDraw;
uniform vec4 uHead[2];
/* 压扁拉长的横、竖，z 是前后，w 是头往右歪多少（弧度） */
uniform vec4 uBody[2];
/* 眼睛，顺序是 白左 白右 黑左 黑右，单位 1/112 头半径。
   A：半宽、半高、弯度（正数向上拱）、歪多少（弧度，正数是上端往外倒）
   B：x、y、上眼皮盖下来多少 0–1、上眼皮斜度（弧度，正数是外角低） */
uniform vec4 uEyeA[4];
uniform vec4 uEyeB[4];
uniform mat3 uLook[2];
uniform vec4 uBub;
uniform mat3 uBubRot;
uniform vec4 uBox;
uniform vec4 uTail;
uniform vec4 uDots;
/* 道具，一只一个：x、y、单位、露出多少；颜色（线性），w 是哪一种 */
uniform vec4 uProp[2];
uniform mat3 uPropRot[2];
uniform vec4 uPropCol[2];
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
float smax(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
float seg(vec2 p,vec2 a,vec2 b){vec2 e=b-a,q=p-a;return length(q-e*sat(dot(q,e)/dot(e,e)));}

/* 一只眼睛的有向距离。p 的 x 正方向朝外。
   先是一条横着的弯线（半长 hw、弯度 c），上下扫出 v，再加圆头 t：
   hw=0 是竖胶囊，v=0 是笑眼或闭眼，两个都是 0 就是圆点，所以几种眼睛之间能连续地变 */
float eye(vec2 p,vec4 A,vec2 L){
  float ca=cos(A.w),sa=sin(A.w);vec2 q=vec2(p.x*ca-p.y*sa,p.x*sa+p.y*ca);
  float t=min(A.x,A.y),hw=max(A.x-t,.05),v=A.y-t,c=A.z;q.y+=c*.25;
  float x=clamp(q.x,-hw,hw)/hw,y=.5*c*(1.-x*x);q.y-=clamp(q.y-y,-v,v);
  float d=abs(c)<1.5?length(vec2(max(abs(q.x)-hw,0.),q.y-y))-t:bez(q,vec2(-hw,0.),vec2(0.,c),vec2(hw,0.)).x-t;
  /* 上眼皮是一刀直线，切口磨圆。高度按歪过以后实际占的算 */
  float tall=abs(ca)*A.y+abs(sa)*A.x+abs(c)*.25*abs(ca),up=tall+8.-L.x*(2.*tall+8.);
  return smax(d,(p.y-up)*cos(L.y)+p.x*sin(L.y),5.);
}
/* n 是世界方向。眼睛的圆心跟着球面转，形状只按转角收窄，不斜切，转头时仍是图标里那种干净的胶囊 */
float eyes(vec3 n,mat3 M,int h){
  float best=99.;vec2 up=vec2(sin(uBody[h].w),cos(uBody[h].w));
  for(int i=0;i<2;i++){
    vec4 B=uEyeB[h*2+i];vec3 l=vec3(B.xy,0.)/112.;l.z=sqrt(1.-dot(l,l));vec3 c=vec3(dot(M[0],l),dot(M[1],l),dot(M[2],l));if(c.z<.04)continue;
    vec2 q=(n.xy-c.xy)*112.;q=vec2(q.x*up.y-q.y*up.x,dot(q,up));vec2 k=vec2(sqrt(max(1.-c.x*c.x,.01)),sqrt(max(1.-c.y*c.y,.2)));q/=k;if(i==0)q.x=-q.x;
    best=min(best,eye(q,uEyeA[h*2+i],B.zw)*min(k.x,k.y));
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

/* 道具的平面轮廓，负数在里面。单位和气泡一样，1/74 头半径 */
float mark(vec2 p){
  float d=p.y>12.?abs(length(p-vec2(0.,12.))-13.):length(p-vec2(-13.,12.));
  d=min(d,bez(p,vec2(13.,12.),vec2(13.,2.),vec2(3.,-1.5)).x);return min(d,bez(p,vec2(3.,-1.5),vec2(0.,-3.),vec2(0.,-9.)).x);
}
float taper(vec2 p,float r1,float r2,float h){p.x=abs(p.x);float b=(r1-r2)/h,a=sqrt(1.-b*b),k=dot(p,vec2(-b,a));if(k<0.)return length(p)-r1;if(k>a*h)return length(p-vec2(0.,h))-r2;return dot(p,vec2(a,b))-r1;}
float star(vec2 p,float r,float f){
  const vec2 k1=vec2(.809016994,-.587785252),k2=vec2(-k1.x,k1.y);p.x=abs(p.x);p-=2.*max(dot(k1,p),0.)*k1;p-=2.*max(dot(k2,p),0.)*k2;p.x=abs(p.x);p.y-=r;
  vec2 ba=f*vec2(-k1.y,k1.x)-vec2(0.,1.);float h=clamp(dot(p,ba)/dot(ba,ba),0.,r);return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y);
}
float shape(vec2 p,float kind){
  if(kind<1.5)return min(mark(p)-6.5,length(p-vec2(0.,-25.))-7.6);                                          /* 1 问号 */
  if(kind<2.5)return min(taper(p-vec2(0.,-5.),5.2,8.8,30.),length(p-vec2(0.,-24.))-7.8);                    /* 2 感叹号 */
  if(kind<3.5)return min(min(seg(p,vec2(-13.,15.),vec2(13.,15.)),seg(p,vec2(13.,15.),vec2(-13.,-15.))),seg(p,vec2(-13.,-15.),vec2(13.,-15.)))-6.2; /* 3 Z */
  if(kind<4.5)return star(p,25.,.52)-6.;                                                                    /* 4 星星 */
  if(kind<5.5)return taper(p-vec2(0.,-8.),16.,2.4,34.);                                                     /* 5 汗滴 */
  if(kind<6.5)return min(abs(length(p-vec2(-6.,7.))-20.)-5.6,seg(p,vec2(11.5,-10.5),vec2(27.,-26.))-6.8);   /* 6 放大镜 */
  if(kind<7.5){vec2 q=vec2(abs(p.x),p.y),b=abs(p-vec2(0.,2.))-vec2(18.,12.)+7.;                             /* 7 插头 */
    float d=length(max(b,0.))+min(max(b.x,b.y),0.)-7.;d=min(d,seg(q,vec2(8.,12.),vec2(8.,27.))-3.7);return min(d,bez(p,vec2(0.,-10.),vec2(0.,-30.),vec2(24.,-30.)).x-3.9);}
  vec2 b=abs(p)-vec2(24.,30.)+8.;return length(max(b,0.))+min(max(b.x,b.y),0.)-8.;                           /* 8 一张纸 */
}
/* 鼓起来的过渡宽度、半厚 */
vec2 puff(float kind){return kind<2.5?vec2(7.5,7.5):kind<3.5?vec2(6.2,6.2):kind<4.5?vec2(17.,11.):kind<5.5?vec2(16.,13.):kind<6.5?vec2(6.,6.5):kind<7.5?vec2(9.,9.):vec2(9.,6.);}
float lump(vec3 p,float kind){vec2 e=puff(kind);float q=max(1.+shape(p.xy,kind)/e.x,0.),z=abs(p.z)/e.y;return 1.-pow(pow(q,2.5)+pow(z,2.5),.4);}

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

float ring(vec2 p){
  float best=0.;
  for(int j=0;j<2;j++){
    vec4 T=uProp[j];float kind=uPropCol[j].w;if(T.w<.002||(kind>1.5&&kind<2.5)||(kind>3.5&&kind<5.5)||kind>7.5)continue;
    vec2 q=vec2(p.x-T.x,T.y-p.y)/T.z;if(dot(q,q)>2500.)continue;
    best=max(best,sat(.5-(shape((uPropRot[j]*vec3(q,0.)).xy,kind)-2.8)*T.z*uDpr)*T.w);
  }
  return best;
}
vec4 head(int i,vec2 p){
  vec4 H=uHead[i];float R=H.z,dk=i==0?uDark.x:uDark.y;if(H.w<.002)return vec4(0.);
  vec2 q=vec2(p.x-H.x,H.y-p.y)/R/uBody[i].xy;float l=length(q);
  float cover=sat((1.-l)*R*uDpr*min(uBody[i].x,uBody[i].y)+.5);if(cover<=0.)return vec4(0.);
  if(l>.9995)q*=.9995/l;
  vec3 n=vec3(q,sqrt(max(1.-dot(q,q),0.)));vec3 P=vec3(H.x,-H.y,uBody[i].z)+n*R;
  float ed=eyes(n,uLook[i],i),px=112./(R*uDpr),ek=sat(.5-ed/px);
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
    c=mix(c,k,max(ek,ring(p)*dk));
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
    c=mix(c,w,max(ek,ring(p)*(1.-dk)));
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
  float aa=un*uDpr;float cover=hit?1.:sat(1.-best*aa*1.6);if(cover<=.003)return vec4(0.);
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
    float dd=1e3;
    if(uTail.w<.5){for(int i=0;i<3;i++){float ph=i==0?uDots.y:i==1?uDots.z:uDots.w;dd=min(dd,length(s.xy-vec2(float(i-1)*20.,ph*6.))-7.*uDots.x);}}
    else{vec2 m=vec2(s.x*sign(-rd.z),s.y)/(.82*uDots.x);dd=(uTail.w<1.5?min(mark(m-vec2(0.,3.))-4.9,length(m-vec2(0.,-21.))-5.9):uTail.w<2.5?min(seg(m,vec2(-16.,0.),vec2(-5.,-12.)),seg(m,vec2(-5.,-12.),vec2(17.,12.)))-5.2
      :min(min(min(seg(m,vec2(-22.,16.),vec2(-22.,-16.)),seg(m,vec2(-2.,16.),vec2(-2.,-16.))),seg(m,vec2(-22.,0.),vec2(-2.,0.))),seg(m,vec2(18.,3.),vec2(18.,-16.)))-4.9)*.82*uDots.x;if(uTail.w>2.5)dd=min(dd,(length(m-vec2(18.,15.5))-5.8)*.82*uDots.x);}
    float dk=sat(.5-dd*aa)*step(0.,s.z*sign(-rd.z)+1.);
    c*=1.-.25*smoothstep(3.5,0.,dd)*(1.-dk);
    c=mix(c,vec3(.97)*(.82+.16*dot(n,AMB)+.1*sat(dot(n,KEY))),dk);
  }
  c=mix(c,vec3(.0212,.1221,.8879),uTail.z);           /* #2862F2，界面里自己这边的气泡 */
  return vec4(enc(c),1.)*cover*uBub.w;
}

vec4 prop(int j,vec2 p){
  vec4 T=uProp[j];if(T.w<.002)return vec4(0.);float un=T.z,kind=uPropCol[j].w;vec2 q=vec2(p.x-T.x,T.y-p.y)/un;if(dot(q,q)>2500.)return vec4(0.);
  vec3 ro=uPropRot[j]*vec3(q,0.),rd=uPropRot[j]*vec3(0.,0.,-1.);vec2 e=puff(kind);
  float best=1e3,tb=0.,t=(-ro.z-sign(rd.z)*e.y*1.02)/rd.z;bool hit=false;
  for(int i=0;i<30;i++){float d=-lump(ro+rd*t,kind)*min(e.x,e.y);if(d<best){best=d;tb=t;}if(d<.02){hit=true;break;}t+=max(d*.9,.1);if(t>50.)break;}
  float aa=un*uDpr,cover=hit?1.:sat(1.-best*aa*1.6);if(cover<=.003)return vec4(0.);
  vec3 s=ro+rd*tb;const vec2 k=vec2(1.,-1.);float h=.3;
  vec3 g=k.xyy*lump(s+k.xyy*h,kind)+k.yyx*lump(s+k.yyx*h,kind)+k.yxy*lump(s+k.yxy*h,kind)+k.xxx*lump(s+k.xxx*h,kind);
  vec3 n=normalize(-g)*uPropRot[j];n=normalize(vec3(n.xy,max(n.z,.12)));float rim=1.-n.z,fr=pow(rim,5.)*.6;vec3 r=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  float dk=uDark.z;vec3 al=uPropCol[j].rgb*mix(.82,1.1,sat(.5+s.y/60.));
  /* 纸上的三行字，凹下去一点 */
  if(kind>7.5){float l=min(min(seg(s.xy,vec2(-12.,13.),vec2(6.,13.)),seg(s.xy,vec2(-12.,1.),vec2(12.,1.))),seg(s.xy,vec2(-12.,-11.),vec2(2.,-11.)))-2.6;al=mix(al,vec3(.36,.37,.42),sat(.5-l*aa)*step(0.,n.z));}
  float white=smoothstep(.5,.8,min(al.x,min(al.y,al.z)));
  vec3 c=al*(AIR*(.6+.3*dot(n,AMB))+.6*sat(dot(n,KEY)*.85+.15));
  /* 白道具放在浅底上，和白球一样把受光的边压灰 */
  c*=1.-white*(1.-dk)*.42*smoothstep(.12,.8,rim);
  c+=(.05+.5*fr)*AIR*box(r,KEY,vec2(.5,.4),.4)*(1.-.6*white);c+=(.06+.42*fr)*1.3*box(r,TOP,vec2(1.2,.4),.4)*(1.-white);
  return vec4(enc(c),1.)*cover*T.w;
}

void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr;
  /* 投影落在纸上：头是一圈虚边，气泡往下错开、带一点蓝 */
  vec4 sh=vec4(0.);
  for(int i=0;i<2;i++){vec4 H=uHead[i];if(H.w<.002)continue;vec2 q=(p-H.xy)/uBody[i].xy;float d=length(q-vec2(.03,.045)*H.z)-H.z;
    float a=soft(d,H.z*.055)*.2+soft(d-.02*H.z,H.z*.2)*.17;float dk=i==0?uDark.x:uDark.y;
    a*=mix(1.,2.3,dk)*H.w*(1.-uDraw.w);
    /* 地面影子：离地越高越淡越散 */
    if(uDraw.w>.002){float up=max(uDraw.z-H.y-H.z*uBody[i].y,0.)/H.z;vec2 g=(p-vec2(H.x+.05*H.z,uDraw.z))/(H.z*vec2(.74+.3*up,.115+.05*up));a+=exp(-dot(g,g))*mix(.34,.62,dk)/(1.+3.5*up)*uDraw.w*H.w;}
    sh=over(vec4(mix(vec3(.165,.165,.225),vec3(0.),dk)*a,a),sh);}
  if(uBub.w*uDraw.y>.002){float un=uBub.z;vec2 q=vec2(p.x-uBub.x,uBub.y-p.y)/un+vec2(-2.,15.);float d=outline((uBubRot*vec3(q,0.)).xy);
    float a=(soft(d+3.,7.)*.3+soft(d,18.)*.16)*uBub.w*uDraw.y*(1.-uTail.z)*mix(1.,1.7,uDark.z);sh=over(vec4(mix(vec3(.1,.22,.62),vec3(.01,.03,.12),uDark.z)*a,a),sh);}
  for(int j=0;j<2;j++){vec4 T=uProp[j];if(T.w<.002)continue;vec2 q=vec2(p.x-T.x,T.y-p.y)/T.z+vec2(-1.5,8.);if(dot(q,q)>4900.)continue;
    float d=shape((uPropRot[j]*vec3(q,0.)).xy,uPropCol[j].w),a=(soft(d+2.,5.)*.3+soft(d,11.)*.12)*T.w*mix(1.,1.8,uDark.z);sh=over(vec4(mix(vec3(.12,.12,.18),vec3(0.),uDark.z)*a,a),sh);}
  vec4 c=head(0,p);c=over(head(1,p),c);if(uDraw.x>.002)c=over(bubble(p)*uDraw.x,c);
  c=over(prop(0,p),c);c=over(prop(1,p),c);
  o=over(c,sh);
}`;
