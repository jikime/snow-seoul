// Half-resolution diffuse gather. Each neighbouring visible surface contributes
// its linear HDR radiance according to the receiving cosine and distance.
varying vec2 uv0;
uniform sampler2D depths,frame;
uniform mat4 inverseVP;
uniform int quality;
uniform vec2 pixel;
vec3 world(vec2 uv){
  float z=texture2D(depths,uv).r;
  vec4 p=inverseVP*vec4(vec3(uv,z)*2.-1.,1.);
  return p.xyz/p.w;
}
void main(){
  vec3 P=world(uv0);
  vec3 n=normalize(cross(dFdx(P),dFdy(P)));
  float depth=.055*190./(190.-texture2D(depths,uv0).r*(190.-.055));
  if(depth>23.){gl_FragColor=vec4(vec3(0.),depth);return;}
  float a=6.28318*fract(dot(gl_FragCoord.xy,vec2(.75487767,.56984029)));
  vec2 direction=vec2(cos(a),sin(a));
  vec3 transport=vec3(0.);
  int samples=quality==2?8:14;
  for(int i=0;i<14;i++){
    if(i>=samples)break;
    float ratio=(float(i)+.55)/float(samples);
    vec2 uv=uv0+direction*vec2(pixel.x/pixel.y,1.)*ratio*min(.21,.98/depth);
    vec3 delta=world(uv)-P;
    float dist2=max(.0001,dot(delta,delta));
    float cosTheta=clamp(dot(n,delta)*inversesqrt(dist2)-.024,0.,1.);
    float weight=cosTheta/(1.+.94*dist2);
    vec3 radiance=texture2D(frame,uv).rgb;
    transport+=min(radiance,vec3(2.9))*weight;
    direction=mat2(-.737,.676,-.676,-.737)*direction;
  }
  gl_FragColor=vec4(transport/float(samples),depth);
}
