varying vec2 uv0;
uniform sampler2D image, glow1, glow2, glow3, meter, depths;
uniform vec2 pixel, motion, drop;
uniform float time,temp,dropAge,breath,focus,day;
uniform int quality;
float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
// Local edge filter based on the luma gradient.
vec3 aa(vec2 uv){
  vec3 c=texture2D(image,uv).rgb;
  float n=lum(texture2D(image,uv+vec2(0,pixel.y)).rgb);
  float w=lum(texture2D(image,uv-vec2(pixel.x,0)).rgb);
  float e=lum(texture2D(image,uv+vec2(pixel.x,0)).rgb);
  float s=lum(texture2D(image,uv-vec2(0,pixel.y)).rgb);
  float high=max(max(e,w),max(n,s)),low=min(min(e,w),min(n,s));
  if(high-low<max(.025,high*.155))return c;
  vec2 line=vec2(s-n,e-w);
  line*=pixel/(max(abs(line.x),abs(line.y))+.001);
  vec3 f=(texture2D(image,uv+line*.72).rgb+texture2D(image,uv-line*.72).rgb)*.5;
  return mix(c,f,.45);
}
void main(){
  vec2 r=uv0-.5;
  float radius=dot(r,r);
  vec2 uv=uv0-r*.023*radius;
  vec2 aspect=vec2(pixel.y/pixel.x,1.);
  vec2 v=(uv-drop+vec2(0.,dropAge*dropAge*.001))*aspect;
  float dist=length(v);
  float droplet=(1.-smoothstep(.002,.014,dist))*(1.-smoothstep(0.,5.,dropAge))*step(.0,dropAge);
  uv-=v*droplet*.54;
  vec3 c=aa(uv);
  float z=texture2D(depths,uv).r;
  float depth=.055*190./(190.-z*(190.-.055));
  if(quality>0){
    vec2 blur=clamp(motion,vec2(-.006),vec2(.006));
    vec2 fringe=r*radius*.0022;
    vec3 left=texture2D(image,uv+fringe+blur).rgb;
    vec3 right=texture2D(image,uv-fringe-blur).rgb;
    c=mix(c,mix(left,right,vec3(.07,.5,.93)),.29);
    if(focus>.01){
      float dof=focus*(1.-smoothstep(0.,1.3,depth)+.7*smoothstep(14.,39.,depth));
      vec2 m=pixel*dof*3.;
      c=mix(c,.25*(texture2D(image,uv+m).rgb+texture2D(image,uv-m).rgb+
       texture2D(image,uv+vec2(-m.x,m.y)).rgb+texture2D(image,uv+vec2(m.x,-m.y)).rgb),.69*dof);
    }
  }
  c+=texture2D(glow1,uv).rgb*.093+texture2D(glow2,uv).rgb*.15+texture2D(glow3,uv).rgb*.21;
  if(breath>0.){
    vec2 p=(uv-vec2(.48,.01))*vec2(aspect.x*.85,1.);
    float cloud=noise(p*13.-time*.45)*.6+noise(p*24.-time*.62)*.4;
    c+=vec3(.33,.4,.46)*cloud*breath*exp(-dot(p,p)*22.);
  }
  c+=droplet*.088;
  float exposure=texture2D(meter,vec2(.5)).r;
  c*=exposure*vec3(1.+.27*temp,1.,1.-.25*temp);
  float shadows=1.-smoothstep(.06,.71,lum(c));
  c*=mix(vec3(1.),vec3(.79,.947,1.1),shadows);
  c*=1.-.72*radius;
  c=ACESFilmicToneMapping(c);
  c=mix(vec3(lum(c)),c,1.032);
  c=c*vec3(1.,1.006,1.016)+vec3(.001,.003,.007)*(1.-c);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy+floor(time*24.))-.5)*.017;
}
