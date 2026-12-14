varying vec2 uv0;
uniform sampler2D frame, depths, diffuse;
uniform vec2 pixel;
uniform vec3 eye, lamps[4], lights[2], beam;
uniform float fog, power, time, wet;
uniform int quality;
uniform mat4 inverseVP, vp;
float distanceZ(float z){return .055*190./(190.-z*(190.-.055));}
vec3 pointAt(vec2 uv, float z) {
  vec4 p=inverseVP*vec4(vec3(uv,z)*2.-1.,1.);
  return p.xyz/p.w;
}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}

// Depth-aware contact shading. Limit the horizon radius in both world and pixel units.
float occlusion(vec3 P,vec3 ray,float depth,float jitter) {
  vec3 right=dFdx(P), up=dFdy(P);
  vec3 n=normalize(cross(right,up));
  if(depth>32. || dot(n,-ray)<.018 || quality==0)return 1.;
  float ao=0.;
  float angle=jitter*6.28318;
  vec2 k=vec2(cos(angle),sin(angle));
  int count=quality==1?5:quality==2?8:12;
  for(int i=0;i<12;i++){
    if(i>=count)break;
    vec2 o=k*(.135*(float(i)+.85)/float(count))/max(2.,depth);
    vec2 uv=uv0+o*vec2(pixel.x/pixel.y,1.);
    vec3 delta=pointAt(uv,texture2D(depths,uv).r)-P;
    float d=length(delta);
    ao+=max(0.,dot(delta,n)/max(.003,d)-.065)*(1.-smoothstep(.04,.56,d));
    k=mat2(-.737,.676,-.676,-.737)*k;
  }
  return max(.36,1.-ao*1.92/float(count));
}

vec3 reflection(vec3 P,vec3 ray,vec3 base,float mask,float jitter){
  if(quality<2 || mask<.025 || abs(P.y+.044*P.z)>.25 || ray.y>0.)return base;
  vec3 r=reflect(ray,normalize(vec3(.0015*(jitter-.5),1.,.044)));
  float dist=.08+jitter*.1;
  for(int i=0;i<26;i++){
    vec4 clip=vp*vec4(P+dist*r,1.);
    vec3 screen=clip.xyz/clip.w*.5+.5;
    vec2 uv=screen.xy;
    if(any(greaterThan(abs(uv-.5),vec2(.498))))break;
    float sceneZ=distanceZ(texture2D(depths,uv).r);
    float diff=clip.w-sceneZ;
    if(diff>0. && diff<.18+dist*.26 && dist>.32){
      vec2 off=pixel*(1.+2.*(1.-mask));
      vec3 radiance=texture2D(frame,uv).rgb*.5+.25*(texture2D(frame,uv+off).rgb+texture2D(frame,uv-off).rgb);
      float weight=mask*smoothstep(.0,.19,min(uv.y,1.-uv.y))*(.43+.36*pow(1.+ray.y,4.));
      return mix(base,min(radiance,vec3(4.0)),weight);
    }
    dist=dist*1.16+.13;
  }
  return base;
}

vec3 aerial(vec3 dir,float len,float jitter) {
  vec3 scatter=vec3(0.);
  // Analytic radial integration around each light, clipped by the opaque surface.
  for(int i=0;i<4;i++){
    vec3 delta=lamps[i]-eye;
    float t=dot(dir,delta);
    float d=length(delta-dir*t);
    float vis=smoothstep(-1.1,.15,len-t)*smoothstep(.0,.5,t);
    float halo=.51*exp(-2.5*d)+.92*exp(-9.*d)+.074*exp(-.78*d);
    float down=clamp((lamps[i].y-(eye.y+dir.y*min(t,len)))*.28,0.,1.);
    float local=length(delta-dir*clamp(t,.0,len));
    scatter+=vec3(1.,.462,.145)*power*(halo*vis+(.038+.083*down)*exp(-.79*local)*min(1.,len*.28))*exp(-fog*max(.0,t)*.9);
  }
  for(int i=0;i<2;i++){
    vec3 delta=lights[i]-eye;
    float t=dot(dir,delta);
    float d=length(delta-dir*t);
    float facing=dot(-dir,beam);
    float shine=(.68*exp(-4.55*d)+2.0*exp(-13.*d))*smoothstep(-.24,.0,len-t)*smoothstep(.08,.96,facing)*step(0.,t);
    float start=max(0.,t-8.);
    float range=min(t+8.,len)-start;
    float cone=0.;
    if(quality>0 && d<8. && range>0.){
      for(int j=0;j<10;j++){
        vec3 q=dir*(start+range*(float(j)+jitter)/10.)-delta;
        float r=length(q);
        float a=dot(q,beam)/r;
        cone+=smoothstep(.907,.998,a)*(1.-smoothstep(1.,8.,r))/(1.+r*r);
      }
      cone*=range*.026;
    }
    scatter+=vec3(1.,.93,.8)*(cone+shine)*exp(-max(.0,t)*fog);
  }
  return scatter*(.63+fog*11.+wet*.075);
}
void main(){
  vec4 base=texture2D(frame,uv0);
  float z=texture2D(depths,uv0).r;
  vec3 p=pointAt(uv0,z);
  vec3 ray=normalize(p-eye);
  float jitter=hash(gl_FragCoord.xy);
  float ao=occlusion(p,ray,distanceZ(z),jitter);
  vec3 color=reflection(p,ray,base.rgb,1.-base.a,jitter)*ao;
  if(quality>=2 && distanceZ(z)<23.){
    vec3 radiance=vec3(0.);
    float total=.0001;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec4 gi=texture2D(diffuse,uv0+vec2(i,j)*pixel*2.);
      float w=1./(1.+16.*abs(gi.w-distanceZ(z)));
      total+=w;
      radiance+=gi.rgb*w;
    }
    vec3 albedo=clamp(sqrt(max(vec3(.0),base.rgb)),.06,.62);
    color+=.62*albedo*radiance/total;
  }
  color+=aerial(ray,length(p-eye),jitter);
  gl_FragColor=vec4(max(vec3(.0),color),1.);
}
