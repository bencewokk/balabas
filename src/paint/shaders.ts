// GLSL for the watercolor look. Two programs:
//  - FORM paints the low-poly shapes: per-vertex pigment, noisy density, tinted
//    shadows with ragged, darker edges.
//  - WALL is the full-screen pass that turns that render into paint on a black
//    wall: brush smoothing, bleeding, washes, broken outlines, grain, and the
//    thinning around the words.

const NOISE = `
  float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float f3(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+1.7;a*=.5;}return s;}`;

export const FORM_VERTEX = `
  attribute vec3 cw, cc, po; varying vec3 vCw, vCc, vW, vO;
  void main(){ vCw=cw; vCc=cc; vO=po; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

export const FORM_FRAGMENT = `
  #include <packing>
  uniform float uCool, uFreq; uniform vec3 uLight, uTintW, uTintC, uPaperW, uPaperC;
  uniform sampler2D uShadowMap; uniform mat4 uShadowMatrix;
  varying vec3 vCw, vCc, vW, vO;
  ${NOISE}
  float shade(vec3 n){
    vec4 sc = uShadowMatrix * vec4(vW + n*.05, 1.);
    vec3 s = sc.xyz;
    if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) return 1.;
    // noise in the lookup makes the shadow edge ragged, like a loaded brush
    vec2 j = (vec2(n3(vW*5.), n3(vW*5.+9.))-.5) * .010 + (vec2(n3(vW*17.), n3(vW*17.+9.))-.5) * .004;
    return s.z - .003 > unpackRGBAToDepth(texture2D(uShadowMap, s.xy + j)) ? 0. : 1.;
  }

  void main(){
    vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
    vec3 q = vO * uFreq;
    vec3 base = mix(vCw, vCc, uCool), tint = mix(uTintW, uTintC, uCool), paper = mix(uPaperW, uPaperC, uCool);
    float ndl = dot(n, uLight);
    float v = min(ndl, mix(-.35, 1., shade(n))) + (f3(q*2.4)-.5)*.5;
    float lit = smoothstep(.07, .14, v);
    float edge = 1. - smoothstep(0., .085, abs(v - .1));
    // tinted shadow, never black, with pigment pooling where it ends
    base *= .74 + .6*f3(q*.8 + 13.);                       // each facet drifts light to dark
    vec3 pig = mix(base * tint * .66 + tint * .07, base * 1.06, lit);
    pig = mix(pig, base * base * .8, edge * .55);
    pig = mix(pig, paper, smoothstep(.7, 1., ndl) * lit * .22);
    // paint density: thick in places, bare wall in others
    float dens = .5 + .55*smoothstep(.22, .72, f3(q*1.1 + 3.1));
    dens *= 1. - smoothstep(.58, .72, f3(q*2.2 + 7.)) * .45;
    gl_FragColor = vec4(pig, .35 + .65*clamp(dens, 0., 1.));
  }`;

export const WALL_VERTEX = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export const WALL_FRAGMENT = `
  #include <packing>
  uniform sampler2D tColor, tNormal, tDepth;
  uniform vec2 uRes, uUse; uniform float uK, uNear, uFar, uCool, uSeed, uBoil; uniform vec3 uReach, uWash2W, uWash2C;
  uniform vec4 uWords[14]; uniform float uFloor[14]; uniform int uCount;
  // 0 shards, 1 ink, 2 ribbon (flat camera, tiled down the page), 3 stone (fixed, full screen)
  uniform float uMode, uTime, uHalf;
  uniform float uAlong, uInk, uWet; /* the "all four" mode: how much ribbon, how much ink, how wet */ uniform vec2 uAt; uniform float uPath[17];
  uniform vec3 uPaperW, uPaperC, uInkW, uInkC, uWashW, uWashC;
  varying vec2 vUv;
  float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  float f2(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.02+17.1;a*=.5;}return s;}
  // the targets are shared between sheets, so each one only uses a corner of them
  vec4 C(vec2 u){ return texture2D(tColor, u*uUse); }
  vec3 N(vec2 u){ return texture2D(tNormal, u*uUse).rgb*2.-1.; }
  float Z(vec2 u){ float d = texture2D(tDepth, u*uUse).x; return -(uMode==2. ? orthographicDepthToViewZ(d, uNear, uFar) : perspectiveDepthToViewZ(d, uNear, uFar)); }
  float mask(vec2 u){ return step(texture2D(tDepth, u*uUse).x, .99999); }
  // Kuwahara: keep the calmest quadrant around each pixel, which reads as flat brush strokes
  vec4 brush(vec2 uv, vec2 t){
    vec4 m0=vec4(0.),m1=vec4(0.),m2=vec4(0.),m3=vec4(0.),c; vec3 s0=vec3(0.),s1=vec3(0.),s2=vec3(0.),s3=vec3(0.);
    for(int j=0;j<=3;j++){ for(int i=0;i<=3;i++){
      vec2 o=vec2(float(i),float(j))*t;
      c=C(uv+vec2(-o.x,-o.y)); m0+=c; s0+=c.rgb*c.rgb;
      c=C(uv+vec2( o.x,-o.y)); m1+=c; s1+=c.rgb*c.rgb;
      c=C(uv+vec2(-o.x, o.y)); m2+=c; s2+=c.rgb*c.rgb;
      c=C(uv+vec2( o.x, o.y)); m3+=c; s3+=c.rgb*c.rgb;
    }}
    m0/=16.; m1/=16.; m2/=16.; m3/=16.;
    vec3 one=vec3(1.); float v0=dot(s0/16.-m0.rgb*m0.rgb,one), v1=dot(s1/16.-m1.rgb*m1.rgb,one), v2=dot(s2/16.-m2.rgb*m2.rgb,one), v3=dot(s3/16.-m3.rgb*m3.rgb,one);
    vec4 r=m0; float v=v0; if(v1<v){v=v1;r=m1;} if(v2<v){v=v2;r=m2;} if(v3<v){r=m3;}
    return r;
  }
  // one loose puddle: x = body, y = the brighter rim where the pigment dried
  vec2 puddle(vec2 c, vec2 at, float r, vec2 q, float n){
    float b = r - length(c-at) + (f2(q/150.+n)-.5)*.62 + (f2(q/34.+n*3.)-.5)*.10;
    float i = smoothstep(0., .014, b);
    return vec2(i, i*(1.-smoothstep(0., .035, b)));
  }
  void main(){
    vec2 t = 1./uRes, p = vUv*uRes, q = p/uK + (uMode==2. ? uAt : vec2(uSeed*137.) + uAt);     // q: noise space in css px
    vec3 ink = mix(uInkW,uInkC,uCool), wA = mix(uWashW,uWashC,uCool), wB = mix(uWash2W,uWash2C,uCool);
    float grain = f2(q/2.6)*.88 + n2(vec2(q.x/30., q.y/1.5))*.12;
    float asp = uRes.x/uRes.y; vec2 c = (vUv-.5)*vec2(asp,1.);
    vec2 mid = (uReach.xy-.5)*vec2(asp,1.);

    // everything loosens with distance from the heart of the composition
    float far = length((c-mid)*vec2(.8,1.));
    float hold = uReach.z - far + (f2(q/110.+21.)-.5)*.75 + (f2(q/22.+4.)-.5)*.16;
    float along = uMode==2. ? 1. : uAlong, line = hold;
    if(along>0.){ // distance to the ribbon's line, which the page layout decides
      float y = (1.-vUv.y)*16., a = uPath[0], b = uPath[1], f = 0.;
      for(int i=0;i<16;i++){ if(float(i)<=y){ a=uPath[i]; b=uPath[i+1]; f=y-float(i); } }
      float slope = (b-a)/(uRes.y/uK/16.), d = abs(p.x/uK - mix(a,b,f))/sqrt(1.+slope*slope);
      line = 1.15 - d/uHalf*.55 + (f2(q/110.+21.)-.5)*1.1 + (f2(q/22.+4.)-.5)*.16;
    }
    float keep = mix(smoothstep(-.02, .05, hold), 1., along);

    // washes, wet in wet: two pigments drift into each other
    vec2 a1 = puddle(c, mid+vec2(-.16,.05), uReach.z*.86, q, 3.), a2 = puddle(c, mid+vec2(.24,-.13), uReach.z*.62, q, 41.), a3 = puddle(c, mid+vec2(.02,.24), uReach.z*.42, q, 77.);
    float body = max(a1.x*.75, max(a2.x, a3.x*.9)), rim = max(a1.y, max(a2.y, a3.y));
    float flow = f2(q/210.+13.);
    vec3 wash = mix(wA, wB, smoothstep(.36,.62, flow + (a2.x-a1.x)*.12));
    // backruns: rings left where water pushed the pigment outwards
    float field = f2(q/120.+57.), ring = 1.-smoothstep(0., .013, abs(field-.47)); ring *= smoothstep(.35,.6,f2(q/80.+61.));
    float thick = body*(.13 + .55*smoothstep(.26,.74,f2(q/130.+9.)) + ring*.16) * (.72+.28*step(.47,field)) + rim*.34;
    if(along>0.){
      float i = smoothstep(.25,.264,line), r = i*(1.-smoothstep(.25,.30,line));
      float j = smoothstep(.62,.634,line+(f2(q/60.+3.)-.5)*.3);
      wash = mix(wash, mix(wA, wB, smoothstep(.36,.62,flow)), along);
      thick = mix(thick, i*(.08+.34*smoothstep(.28,.76,f2(q/130.+9.))) + j*.10 + r*.30, along);
    }
    // splatter flung off the brush
    vec2 cell = floor(q/26.), at = vec2(h2(cell),h2(cell+7.7))*.7+.15;
    float drop = step(.80, h2(cell+3.3)) * smoothstep(-.42,.05,mix(hold,line,along)) * (1.-smoothstep(.0,.05, length(fract(q/26.)-at) - .13*h2(cell+1.9)));
    thick = max(thick, drop*.75);

    // the forms, laid a little off their own lines
    vec2 off = (vec2(n2(q/46.), n2(q/46.+53.))-.5) * 12.*uK*t + (vec2(n2(q/9.), n2(q/9.+53.))-.5) * 3.*uK*t;
    vec2 cu = vUv + off;
    vec4 form = brush(cu, t*uK*1.35);
    vec2 h = t*.6; float cover = (mask(cu)*2. + mask(cu+h) + mask(cu-h) + mask(cu+vec2(h.x,-h.y)) + mask(cu+vec2(-h.x,h.y)))/6.;   // soft pixel edge
    float obj = cover * keep * form.a;
    vec3 col = form.rgb / max(form.a, .35) * .92;
    // where the wall is wet, shapes lose their edge and bleed into each other
    float wet = smoothstep(.44-uWet*.2, .60-uWet*.12, f2(q/105.+33.));
    vec3 bc = vec3(0.); float ba = 0.;
    for(int i=0;i<14;i++){ float r=sqrt(float(i)+.5)*9.*uK, an=float(i)*2.4 + n2(q/18.)*3.; vec2 v=cu+vec2(cos(an),sin(an))*r*t; vec4 s=C(v); float m=mask(v)*s.a; bc+=s.rgb*m; ba+=m; }
    bc /= max(ba,.001); ba = ba/14. * keep;
    obj = mix(obj, max(obj*.55, ba*.95), wet);
    col = mix(col, bc, wet*.7*step(.001,ba));
    // and pigments drift across them, so the forms belong to the same water
    col = mix(col, col*.45 + wash*.75, .5*smoothstep(.42,.72,f2(q/140.+71.)));

    // broken dark-brown lines between the facets
    vec2 b = q/13. + uBoil*7.3;
    vec2 u = vUv + (vec2(n2(b), n2(b+31.))-.5) * 3.5*uK*t, o = t*uK*.9;
    float d0=Z(u), dl=Z(u-vec2(o.x,0.)), dr=Z(u+vec2(o.x,0.)), dd=Z(u-vec2(0.,o.y)), du=Z(u+vec2(0.,o.y));
    float dm=min(d0,min(min(dl,dr),min(dd,du)));
    float e1=smoothstep(.02,.06,abs(dl+dr-2.*d0)/dm + abs(dd+du-2.*d0)/dm);
    vec3 n0=N(u);
    float e2=smoothstep(.25,.7,4.-dot(n0,N(u-vec2(o.x,0.)))-dot(n0,N(u+vec2(o.x,0.)))-dot(n0,N(u-vec2(0.,o.y)))-dot(n0,N(u+vec2(0.,o.y))));
    float e = max(e1,e2) * mask(u) * smoothstep(.27,.46,n2(q/24.+7.)) * (.6+.4*n2(q/5.));
    e *= 1.-wet*.9;
    col = mix(col, ink*.6, e*.75);

    float soak = uMode==1. ? 1. : 0.;
    // ink arrives in patches, the way water reaches dry paint
    if(uInk>0.) soak = smoothstep(-.05, .05, uInk*1.3 - .15 - f2(q/190.+83.));
    vec3 sPre = col*obj + wash*thick*(1.-obj); float sAl = obj + thick*(1.-obj);
    if(soak>0.){ // ink dropped in water: folded noise, cut into glazes that each dry with a rim
      vec2 g = q/330.; float tt = uTime*.022;
      vec2 w1 = vec2(f2(g+vec2(tt,3.1)), f2(g+vec2(5.2,-tt)));
      vec2 w2 = vec2(f2(g*1.4+w1*2.4+vec2(1.7,9.2+tt)), f2(g*1.4+w1*2.4+vec2(8.3-tt,2.8)));
      float v = f2(g*1.1+w2*2.3) + clamp(hold,-.6,.32)*.42 + uInk*.115;   // the finale is never left to luck
      thick = 0.; float deep = 0.;
      for(int i=0;i<4;i++){
        float L=.44+float(i)*.07, m=v-L, sf=mix(.006,.11,smoothstep(.4,.62,f2(q/170.+float(i)*19.)));
        float on=smoothstep(0.,sf,m); thick += on*(.10+.07*float(i)) + on*(1.-smoothstep(sf*.6,sf*.6+.016,m))*.20*(1.-sf*6.); deep=max(deep,on*float(i)/3.);
      }
      thick *= .55+.75*smoothstep(.25,.7,f2(q/75.+w2*3.));
      wash = mix(mix(wA,wB,smoothstep(.38,.58,w2.x)), form.rgb/max(form.a,.35), mask(cu)*(.42+.4*deep));
      wash *= .82+.5*deep; thick = max(clamp(thick,0.,.96), drop*.6);
      obj = 0.; col = wash;
    }
    // forms sit over the wash; both soak into the wall
    float al = mix(sAl, obj + thick*(1.-obj), soak);
    vec3 pre = mix(sPre, col*obj + wash*thick*(1.-obj), soak);
    float tooth = .89 + .20*grain - .08*n2(q/1.7);
    pre *= tooth; al *= min(1., tooth);

    // the paint thins out around the words
    vec2 px = vec2(p.x, uRes.y-p.y)/uK; float thin = 1., wob = (f2(q/60.+5.)-.5)*70.;
    for(int i=0;i<14;i++){ if(i>=uCount) break;
      vec4 w = uWords[i]; vec2 g = max(max(w.xy-px, px-w.zw), 0.);
      thin = min(thin, mix(uFloor[i], 1., smoothstep(4., 95., length(g)+wob)));
    }
    // and never reaches the edge of its canvas, unless that is the edge of the screen
    if(uMode<1.5){
    float edge = min(min(p.x,uRes.x-p.x),min(p.y,uRes.y-p.y))/uK;
    thin *= smoothstep(4., 60., edge + (f2(q/40.)-.5)*50.); }
    gl_FragColor = vec4(pre, al)*thin;
  }`;
