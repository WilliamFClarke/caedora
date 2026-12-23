// Orthographic, signed-distance model of Caedora's porcelain mascot.
// Shape coordinates are local to the head, while lights stay in world space.
export const fragment = `#version 300 es
precision highp float;
uniform vec2 turn;
uniform float blink;
uniform float size;
out vec4 pixel;

float oval(vec3 p, vec3 radii) {
  float a = length(p / radii);
  return a * (a - 1.) / max(.0001, length(p / (radii * radii)));
}

float merge(float a, float b, float radius) {
  float k = max(radius - abs(a - b), 0.) / radius;
  return min(a, b) - k * k * radius * .25;
}

// x is the distance to the surface, y is the material index.
vec2 model(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  float head = oval(p - vec3(0., -.185, 0.), vec3(.775, .736, .705));
  vec3 ear = q - vec3(.54, .49, -.09);
  ear.x -= .34 * ear.y;
  float width = clamp(1. - .96 * ear.y, .42, 1.35);
  float shell = oval(ear, vec3(.24 * width, .45, .19));
  float hollow = oval(ear - vec3(.015, .04, .19), vec3(.166 * width, .30, .142));
  shell = -merge(-shell, hollow, .036);
  float china = merge(head, shell, .086);
  float inner = (1. - smoothstep(-.01, .012, hollow)) * smoothstep(-.025, .035, head - shell) * smoothstep(.195, .285, p.y);
  vec3 eye = q - vec3(.337, -.21, .636);
  float socket = length(eye) - .097;
  china = -merge(-china, socket, .04);
  vec3 cheek = q - vec3(.165, -.545, .56);
  float muzzle = oval(cheek, vec3(.212, .202, .158));
  float bridge = oval(p - vec3(0., -.45, .58), vec3(.32, .205, .178));
  china = merge(china, merge(bridge, muzzle, .075), .10);
  vec2 hit = vec2(china, inner);
  float bead = length(eye) - .081;
  if (bead < hit.x) hit = vec2(bead, 2.);
  vec3 nose = p - vec3(0., -.49, .744);
  float tip = oval(nose, vec3(.128 * clamp(1. + 4.5*nose.y, .35, 1.3), .098, .077));
  if (tip < hit.x) hit = vec2(tip, 3.);
  return hit;
}

mat3 rotateHead(vec2 angle) {
  vec2 c = cos(angle), s = sin(angle);
  return mat3(c.x,0.,-s.x, 0.,1.,0., s.x,0.,c.x) *
         mat3(1.,0.,0., 0.,c.y,s.y, 0.,-s.y,c.y);
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(.002, -.002);
  return normalize(e.xyy * model(p + e.xyy).x + e.yyx * model(p + e.yyx).x +
                   e.yxy * model(p + e.yxy).x + e.xxx * model(p + e.xxx).x);
}

void main() {
  vec2 uv = (gl_FragCoord.xy / size - .5) * 2.18;
  mat3 rotation = rotateHead(turn);
  vec3 ray = vec3(0.,0.,-1.) * rotation;
  vec3 p = vec3(uv, 1.12) * rotation;
  float travel = 0.;
  vec2 hit;
  for(int i=0; i<64; i++) {
    hit = model(p);
    if(hit.x < .0015 || travel > 2.2) break;
    travel += hit.x * .72;
    p += ray * hit.x * .72;
  }
  if(hit.x > .002 || travel > 2.2) { pixel = vec4(0.); return; }
  vec3 n = normalAt(p);
  vec3 world = rotation * n;
  vec3 light = normalize(vec3(-.58,.82,.74));
  float lambert = clamp(dot(world,light)*.54+.53,0.,1.);
  float rim = pow(1. - abs(world.z), 3.);
  float ao = clamp(model(p + n*.092).x / .092,.28,1.);
  float shine = max(dot(world,normalize(light + vec3(0.,0.,1.))),0.);
  vec3 pearl = mix(vec3(.62,.695,.82), vec3(1.,.995,.985),lambert);
  pearl += vec3(.07,.06,.042) * pow(shine,9.);
  pearl += vec3(.035,.14,.23) * rim;
  vec3 blue = mix(vec3(.075,.165,.33),vec3(.31,.47,.69),lambert);
  vec3 colour = mix(pearl,blue,clamp(hit.y,0.,1.));
  colour *= .76 + .24 * ao;
  if (hit.y > 1.5) {
    float eye = 1. - step(2.5,hit.y);
    colour = blue * mix(1.,.55,eye) + vec3(.02,.05,.11) * rim;
    colour += vec3(1.,.99,.97) * (.87*pow(shine,100.) + .16*pow(shine,16.));
    colour += vec3(.08,.13,.23) * pow(max(-world.y,0.),3.);
    if(eye > .5 && abs(p.y+.21) > .085 * (1. - blink)) colour = mix(pearl, colour, .04);
  }
  pixel = vec4(colour,1.);
}
`
