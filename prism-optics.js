import {
  BackSide, Color, FrontSide, ShaderMaterial, Vector2
} from 'three';

const vertexShader = `
  varying vec3 vViewPosition;
  varying vec3 vViewNormal;
  varying vec3 vLocalPosition;

  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = viewPosition.xyz;
    vLocalPosition = position;
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const fragmentShader = `
  uniform sampler2D uScene;
  uniform vec2 uResolution;
  uniform vec2 uCenter;
  uniform float uRefractPower;
  uniform float uChromatic;
  uniform float uSaturation;
  uniform float uShininess;
  uniform float uDiffuseness;
  uniform float uFresnelPower;
  uniform float uBack;
  uniform float uLight;
  uniform vec3 uFilmTint;

  varying vec3 vViewPosition;
  varying vec3 vViewNormal;
  varying vec3 vLocalPosition;

  const float IOR_RED = 1.15;
  const float IOR_YELLOW = 1.16;
  const float IOR_GREEN = 1.18;
  const float IOR_CYAN = 1.22;
  const float IOR_BLUE = 1.22;
  const float IOR_VIOLET = 1.22;
  const int TAPS = 16;

  vec2 bend(vec3 incoming, vec3 normal, float ior, vec2 aspect) {
    vec3 direction = refract(incoming, normal, 1.0 / ior);
    vec2 transmitted = direction.xy / max(0.52, abs(direction.z));
    vec2 incident = incoming.xy / max(0.52, abs(incoming.z));
    return (transmitted - incident) * aspect;
  }

  vec3 sixBands(vec2 uv, vec3 incoming, vec3 normal, vec2 aspect) {
    vec2 red = bend(incoming, normal, IOR_RED, aspect);
    vec2 yellow = bend(incoming, normal, IOR_YELLOW, aspect);
    vec2 green = bend(incoming, normal, IOR_GREEN, aspect);
    vec2 cyan = bend(incoming, normal, IOR_CYAN, aspect);
    vec2 blue = bend(incoming, normal, IOR_BLUE, aspect);
    vec2 violet = bend(incoming, normal, IOR_VIOLET, aspect);
    vec2 meanRay = bend(incoming, normal, IOR_GREEN, aspect);
    vec3 result = vec3(0.0);
    float darkPower = mix(.25 / .30, .135 / .22, uBack);
    float powerScale = mix(darkPower, 1.0, uLight);
    float spread = mix(.061, .16, uLight);
    for (int i = 0; i < TAPS; i++) {
      float t = (float(i) + 0.5) / float(TAPS) - 0.5;
      float power = uRefractPower * powerScale * (mix(.97, .93, uLight) + t * spread);
      float split = uChromatic * (1.0 + t * 0.8);
      vec2 center = uv + meanRay * power;
      vec3 r = texture2D(uScene, center + (red - meanRay) * power * split).rgb;
      vec3 y = texture2D(uScene, center + (yellow - meanRay) * power * split).rgb;
      vec3 g = texture2D(uScene, center + (green - meanRay) * power * split).rgb;
      vec3 c = texture2D(uScene, center + (cyan - meanRay) * power * split * .92).rgb;
      vec3 b = texture2D(uScene, center + (blue - meanRay) * power * split).rgb;
      vec3 v = texture2D(uScene, center + (violet - meanRay) * power * split * 1.08).rgb;
      // Each column sums to one to keep neutral light neutral.
      result += r * vec3(.49, .0, .0) + y * vec3(.34, .24, .0)
              + g * vec3(.0, .48, .0) + c * vec3(.0, .22, .29)
              + b * vec3(.0, .0, .51) + v * vec3(.17, .06, .20);
    }
    return result / float(TAPS);
  }

  // Rectangular studio panels evaluated in reflection space.
  float softbox(vec3 ray, vec3 direction, vec2 halfSize, float feather) {
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), direction));
    vec3 up = cross(direction, right);
    float depth = dot(ray, direction);
    vec2 point = abs(vec2(dot(ray, right), dot(ray, up))) / max(depth, .10);
    vec2 mask = 1.0 - smoothstep(halfSize, halfSize + feather, point);
    return mask.x * mask.y * smoothstep(.12, .30, depth);
  }

  vec3 darkStudio(vec3 transmitted, vec3 normal, vec3 view, vec2 uv, vec2 aspect, float facing) {
    vec3 reflected = reflect(-view, normal);
    float top = softbox(reflected, normalize(vec3(-.37, .77, .59)), vec2(.86, .16), .115);
    float side = softbox(reflected, normalize(vec3(.79, .12, .60)), vec2(.12, .70), .14);
    float fill = softbox(reflected, normalize(vec3(-.76, -.12, .63)), vec2(.46, .48), .24);
    float angle = 1.0 - facing;
    float rim = smoothstep(.40, .94, angle);
    float fresnel = .032 + .76 * pow(angle, 4.6);

    vec2 mirror = uCenter + vec2(uCenter.x - uv.x, uv.y - uCenter.y);
    vec3 internal = texture2D(uScene, mix(uv, mirror, .14) + reflected.xy * aspect * .034).rgb;
    vec3 atmosphere = vec3(.035, .045, .061) + vec3(.09, .11, .14) * (fill * .48 + top * .38);
    vec3 reflection = mix(atmosphere, internal, .19 + rim * .13);
    vec3 color = mix(transmitted, reflection, fresnel * mix(.62, .43, uBack));

    float panels = max(top * .90, side * .78);
    float contour = rim * (.24 + .46 * panels);
    // Two large local extents locate the outer bevels without brightening the lens cavity.
    vec3 extents = abs(vLocalPosition);
    float secondExtent = max(min(extents.x, extents.y), max(min(extents.x, extents.z), min(extents.y, extents.z)));
    float bevel = smoothstep(.79, .935, secondExtent);
    float key = smoothstep(-.28, .82, dot(normal, normalize(vec3(-.42, .74, .53))));
    float bevelLight = bevel * (.095 + .20 * key + .16 * panels);
    float white = (panels * (.09 + .30 * rim) + contour * .27 + bevelLight) * mix(1.0, .40, uBack);
    color += (1.0 - clamp(color, 0.0, 1.0)) * vec3(.88, .94, 1.0) * white;

    vec3 edgeTint = mix(vec3(.36, .58, 1.0), vec3(1.0, .79, .38), smoothstep(-.7, .65, normal.x));
    color += edgeTint * rim * (.031 + .018 * panels) * mix(1.0, .38, uBack);
    return mix(color, color * (.82 + uFilmTint * .42), .035 + .055 * rim);
  }

  void main() {
    vec3 view = normalize(-vViewPosition);
    vec3 normal = normalize(vViewNormal) * (uBack > .5 ? -1.0 : 1.0);
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec2 aspect = vec2(uResolution.y / uResolution.x, 1.0);
    float facing = clamp(dot(view, normal), 0.0, 1.0);
    float fresnel = .035 + .82 * pow(1.0 - facing, uFresnelPower);
    float magnification = mix(mix(.087, .016, uBack), mix(.12, .034, uBack), uLight);
    vec2 magnified = mix(uv, uCenter, magnification);
    vec3 transmitted = sixBands(magnified, -view, normal, aspect);
    float luma = dot(transmitted, vec3(.2126, .7152, .0722));
    transmitted = mix(vec3(luma), transmitted, uSaturation);

    vec3 color;
    if (uLight < .5) {
      color = darkStudio(transmitted, normal, view, uv, aspect, facing);
    } else {
      // Screen-space internal reflections of the background, strongest on the bevel.
      vec3 reflected = reflect(-view, normal);
      vec2 mirrored = uCenter + vec2(uCenter.x - uv.x, uv.y - uCenter.y);
      vec3 internal = texture2D(uScene, mix(uv, mirrored, .34) + reflected.xy * aspect * .074).rgb;
      vec3 key = normalize(vec3(-.54, .76, .56));
      vec3 fill = normalize(vec3(.68, .27, .61));
      float specular = pow(max(dot(normal, normalize(key + view)), 0.0), uShininess);
      specular += .46 * pow(max(dot(normal, normalize(fill + view)), 0.0), uShininess);
      float strip = pow(max(dot(reflected, normalize(vec3(-.5, .71, .53))), 0.0), 19.0);
      float rim = smoothstep(.37, .96, 1.0 - facing);
      vec3 edgeTint = mix(vec3(.33, .56, 1.0), vec3(1.0, .72, .25), smoothstep(-.6, .6, normal.x));
      vec3 reflection = mix(internal, mix(vec3(.48, .61, .83), vec3(.82, .86, .91), uLight), mix(.18, .25, uLight));
      color = mix(transmitted, reflection, fresnel * mix(.68, .49, uBack));
      color += vec3(.87, .93, 1.) * (specular * .58 + strip * .17);
      color += edgeTint * rim * mix(.19, .075, uBack);
      color += transmitted * uDiffuseness * max(dot(normal, key), 0.0);
      color = mix(color, color * (.75 + uFilmTint * .53), .09 + .16 * rim);
    }
    gl_FragColor = vec4(max(color, 0.), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createGlassMaterial(texture, back) {
  return new ShaderMaterial({
    name: back ? 'Prism back refraction' : 'Prism front refraction',
    side: back ? BackSide : FrontSide,
    uniforms: {
      uScene: { value: texture },
      uResolution: { value: new Vector2(1, 1) },
      uCenter: { value: new Vector2(.5, .5) },
      uRefractPower: { value: back ? .22 : .30 },
      uChromatic: { value: .5 },
      uSaturation: { value: 1.08 },
      uShininess: { value: 90 },
      uDiffuseness: { value: .02 },
      uFresnelPower: { value: 5 },
      uBack: { value: Number(back) },
      uLight: { value: 0 },
      uFilmTint: { value: new Color('#ff6b35') },
    },
    vertexShader,
    fragmentShader,
  });
}

