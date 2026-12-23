// Signed-distance model of Caedora's porcelain mascot, drawn by one full-screen triangle.
// The proportions follow public/caedora-logo.png. Shapes live in the head's own space,
// lights and the camera stay in world space so the reflections slide as the head turns.
export const fragment = `#version 300 es
precision highp float;
uniform vec2 turn;
uniform float blink;
uniform float size;
out vec4 pixel;

const float EYE = 2., NOSE = 3.;

float oval(vec3 p, vec3 radii) {
  float a = length(p / radii);
  return a * (a - 1.) / max(.0001, length(p / (radii * radii)));
}

float merge(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}
// Intersect two shapes, or carve one out of another, with a rounded seam.
float both(float a, float b, float k) { return -merge(-a, -b, k); }
float carve(float a, float b, float k) { return -merge(-a, b, k); }

// Ear outline: two large arcs that meet in a softened tip.
float leaf(vec2 p) {
  float outer = length(p - vec2(-1.00, .34)) - 1.80;
  float inner = length(p - vec2(1.73, -.50)) - 1.85;
  return both(outer, inner, .10);
}

// x is the distance to the surface, y is the material: porcelain at 0 blending to blue at 1, or glass.
vec2 model(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  vec3 h = p - vec3(0., -.215, 0.);
  vec3 b = abs(h) - vec3(.20, .16, .10);
  float box = length(max(b, 0.)) - .59;
  float china = mix(oval(h, vec3(.795, .765, .70)), box, .28);
  float tint = 0.;

  if (p.y > -.12) {
    vec3 e = q - vec3(0., 0., -.10);
    e.z += .16 * (e.y - .3);
    float leafEdge = leaf(e.xy);
    float outline = both(leafEdge, .12 - e.y - .25 * e.x, .20);
    vec2 slab = vec2(outline + .10, abs(e.z) - .035);
    float ear = min(max(slab.x, slab.y), 0.) + length(max(slab, 0.)) - .10;
    float cup = both(leafEdge + .080, length(e.xy - vec2(1.22, 1.20)) - 1.07, .16);
    float bowl = both(cup, .085 - e.z - .32 * max(-cup, 0.), .03);
    ear = carve(ear, bowl, .022);
    tint = (1. - smoothstep(-.006, .008, cup)) * smoothstep(-.02, .02, e.z);
    tint *= smoothstep(-.01, .03, china - ear);
    china = merge(china, ear, .075);
  }

  vec3 eye = q - vec3(.350, -.25, .605);
  float ball = length(eye);
  china = carve(china, ball - .108, .045);
  vec3 cheek = q - vec3(.170, -.640, .520);
  float muzzle = merge(oval(cheek, vec3(.205, .200, .180)),
                       oval(p - vec3(0., -.50, .54), vec3(.27, .19, .17)), .07);
  china = merge(china, muzzle, .055);

  vec2 hit = vec2(china, tint);
  // The lid is a second shell that slides down over the bead.
  // Its lower edge carries a dark lash line, so a closed eye reads as a smile.
  float rim = eye.y - mix(.13, -.052, blink) - 3.2 * eye.x * eye.x;
  float lid = both(ball - .099, -rim, .012);
  if (blink > .01 && lid < hit.x) hit = vec2(lid, 1. - smoothstep(.014, .024, rim));
  if (ball - .089 < hit.x) hit = vec2(ball - .089, EYE);
  vec3 nose = p - vec3(0., -.535, .705);
  float tip = oval(nose, vec3(.140 * clamp(1. + 4. * nose.y, .42, 1.22), .098, .080));
  if (tip < hit.x) hit = vec2(tip, NOSE);
  return hit;
}

mat3 rotateHead(vec2 angle) {
  vec2 c = cos(angle), s = sin(angle);
  return mat3(c.x,0.,-s.x, 0.,1.,0., s.x,0.,c.x) *
         mat3(1.,0.,0., 0.,c.y,s.y, 0.,-s.y,c.y);
}

vec3 normalAt(vec3 p, float e) {
  vec2 k = vec2(e, -e);
  return normalize(k.xyy * model(p + k.xyy).x + k.yyx * model(p + k.yyx).x +
                   k.yxy * model(p + k.yxy).x + k.xxx * model(p + k.xxx).x);
}

float shadow(vec3 p, vec3 light) {
  float seen = 1., t = .04;
  for (int i = 0; i < 12; i++) {
    float d = model(p + light * t).x;
    seen = min(seen, .5 + 5. * d / t);
    t += clamp(d, .035, .16);
    if (seen < 0. || t > 1.1) break;
  }
  seen = clamp(seen, 0., 1.);
  return seen * seen * (3. - 2. * seen);
}

// A soft rectangular studio light, seen in a reflection.
float softbox(vec3 r, vec3 dir, vec2 extent, float blur) {
  vec3 side = normalize(cross(vec3(0., 1., 0.), dir));
  vec2 at = vec2(dot(r, side), dot(r, cross(dir, side)));
  vec2 edge = smoothstep(extent + blur, extent - blur, abs(at));
  return edge.x * edge.y * step(0., dot(r, dir));
}

void main() {
  float texel = 2.18 / size;
  vec2 uv = (gl_FragCoord.xy / size - .5) * 2.18;
  mat3 toWorld = rotateHead(turn);
  vec3 eyeWorld = vec3(0., 0., 7.);
  vec3 rayWorld = normalize(vec3(uv, 0.) - eyeWorld);
  vec3 ray = rayWorld * toWorld;
  vec3 origin = eyeWorld * toWorld;

  // Skip everything outside a sphere around the head.
  float mid = -dot(origin, ray);
  float reach = 1.70 - dot(origin, origin) + mid * mid;
  pixel = vec4(0.);
  if (reach < 0.) return;
  float travel = mid - sqrt(reach), end = mid + .6;

  vec2 hit = vec2(1.);
  float near = 1., nearAt = travel;
  for (int i = 0; i < 90; i++) {
    hit = model(origin + ray * travel);
    if (hit.x < near) { near = hit.x; nearAt = travel; }
    if (hit.x < .0008 || travel > end) break;
    travel += max(hit.x * .75, .0012);
  }
  // Rays that only graze the outline become partly transparent, which smooths the edge.
  bool solid = hit.x < .0008;
  float cover = solid ? 1. : clamp(1.3 - near / texel, 0., 1.);
  if (cover <= 0.) return;
  vec3 p = origin + ray * (solid ? travel : nearAt);
  float kind = model(p).y;

  vec3 local = normalAt(p, max(.0016, texel * .35));
  vec3 n = toWorld * local;
  vec3 view = -rayWorld;
  float facing = clamp(dot(n, view), 0., 1.);
  vec3 r = reflect(rayWorld, n);
  vec3 key = normalize(vec3(-.52, .80, .72));
  float lit = clamp(dot(n, key) * .72 + .28, 0., 1.) * mix(.42, 1., shadow(p + local * .012, key * toWorld));
  float ao = clamp(.5 * model(p + local * .05).x / .05 + .5 * model(p + local * .16).x / .16, 0., 1.);
  float sky = .5 + .5 * n.y;
  float fresnel = pow(1. - facing, 5.);

  vec3 light = vec3(1.06, 1.02, .97) * lit * .80 + mix(vec3(.20, .30, .50), vec3(.40, .45, .54), sky) * mix(.35, 1., ao);
  vec3 china = vec3(.90, .915, .94) * light;
  china += vec3(.05, .09, .17) * (1. - ao) * .5;
  vec3 navy = vec3(.017, .056, .195) * light;
  vec3 colour = kind < 1.5 ? mix(china, navy * 1.25, clamp(kind, 0., 1.)) : navy;
  float gloss = kind < 1.5 ? mix(.10, .03, clamp(kind, 0., 1.)) : 1.;

  float window = softbox(r, normalize(vec3(-.50, .62, .62)), vec2(.21, .25), kind < 1.5 ? .22 : .05);
  float strip = softbox(r, normalize(vec3(.97, .10, -.22)), vec2(.10, .60), .26);
  if (kind > 1.5) {
    // Eyes and nose are polished glass, lit from below by a faint blue bounce.
    float isEye = 1. - step(2.5, kind);
    colour *= mix(1.05, .22, isEye);
    colour += vec3(.03, .12, .36) * pow(clamp(.55 - .75 * n.y, 0., 1.), 2.) * mix(.35, .85, isEye) * facing;
    colour += vec3(.10, .16, .26) * smoothstep(.0, 1., r.y) * mix(.35, .10, isEye);
  }
  colour += vec3(1., .985, .96) * window * gloss * 1.2 * ao;
  colour += vec3(.36, .62, 1.) * strip * ao * ao * mix(.34, .30, step(1.5, kind));
  colour += vec3(.30, .56, 1.) * fresnel * ao * mix(.10, .55, smoothstep(-.4, .9, n.x)) ;

  // Roll the brightest whites off gently so the porcelain keeps its shape.
  colour = 1. - exp(-colour * 1.9);
  colour = pow(clamp(colour * 1.06, 0., 1.), vec3(1. / 2.2));
  pixel = vec4(colour * cover, cover);
}
`
