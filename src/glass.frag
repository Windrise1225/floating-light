#version 300 es
precision highp float;
uniform sampler2D uTexture;
uniform vec2 uOrigin, uSize, uScale, uScene, uLight;
uniform float uPress;
uniform bool uWhite;
out vec4 color;

const vec3 luminance = vec3(.2126, .7152, .0722);
vec3 linearRGB(vec3 s) {
  return mix(s / 12.92, pow((s + .055) / 1.055, vec3(2.4)), step(.04045, s));
}
vec3 srgb(vec3 l) {
  return mix(12.92 * l, 1.055 * pow(l, vec3(1. / 2.4)) - .055, step(.0031308, l));
}

float shape(vec2 p) {
  float r = min(29. + (uSize.y - 58.) * .04, uSize.y * .5);
  vec2 corner = abs(p - uSize * .5) - uSize * .5 + r;
  return length(max(corner, 0.)) + min(max(corner.x, corner.y), 0.) - r;
}
vec3 scene(vec2 p) { return texture(uTexture, (uOrigin + p) / uScene).rgb; }

float smoothFloor(float value, float floorValue, float shoulder) {
  float blend = max(shoulder - abs(value - floorValue), 0.) / shoulder;
  return max(value, floorValue) + shoulder * blend * blend * .25;
}

vec3 matchLuminance(vec3 base, float current, float target) {
  float peak = max(base.r, max(base.g, base.b));
  // Raise brightness with the existing hue until a channel reaches the display limit.
  vec3 scaled = base * min(target / max(current, .0001), 1. / max(peak, .0001));
  float scaledLuma = dot(scaled, luminance);
  return mix(scaled, vec3(1.), clamp((target - scaledLuma) / max(1. - scaledLuma, .0001), 0., 1.));
}

void main() {
  vec2 p = gl_FragCoord.xy / uScale;
  p.y = uSize.y - p.y;
  float edge = -shape(p);
  if (edge < -.75) discard;
  vec2 normal = normalize(vec2(shape(p + vec2(.5, 0.)) - shape(p - vec2(.5, 0.)),
                               shape(p + vec2(0., .5)) - shape(p - vec2(0., .5))) + vec2(.00001));
  float bezel = 12. + uPress * 2.5 + clamp((uSize.y - 58.) * .026, 0., 2.5);
  float rim = 1. - smoothstep(0., bezel, edge);
  float bend = rim * rim * (13. + uPress * 4.);
  vec2 sampleAt = p - normal * bend;
  vec3 glass = scene(sampleAt);
  if (rim > 0.) {
    vec2 axis = vec2(.65, 0.);
    vec3 softened = .25 * (scene(sampleAt + axis) + scene(sampleAt - axis) +
                           scene(sampleAt + axis.yx) + scene(sampleAt - axis.yx));
    glass = mix(glass, softened, rim * .27);
  }
  float shine = dot(normal, normalize(uLight));
  vec3 base = linearRGB(glass);
  float luma = dot(base, luminance);
  // The same tone curve applies across the pane so no label-shaped tint is visible.
  float target = uWhite
    ? 1. - smoothFloor(1. - luma, 1. - (.133 + .042 * luma), .026)
    : smoothFloor(luma, .213 + .54 * luma, .08);
  glass = srgb(matchLuminance(base, luma, target));
  float opticalEdge = 1. - smoothstep(1., 6., edge);
  float highlight = (.08 + .53 * pow(max(shine, 0.), 4.)) * exp(-max(edge - .7, 0.) * 1.06) * opticalEdge;
  float shade = .19 * pow(max(-shine, 0.), 2.) * exp(-max(edge - 1.3, 0.) * .8) * opticalEdge;
  color = vec4(mix(glass * (1. - shade), vec3(.96, .995, 1.), highlight), smoothstep(-.6, .65, edge));
}
