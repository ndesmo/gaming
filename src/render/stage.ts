/**
 * Renderer, sky, light and atmosphere. Dawn: a low warm sun raking across the glade, cool sky
 * fill, fog that turns distance gold. The sun's shadow camera follows the player so shadows stay
 * sharp near the action at a fixed cost.
 */
import * as THREE from 'three';
import { PALETTE } from './palette';
import { setFoliageShadowCamera } from './foliage';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  /** Direction toward the sun (unit). */
  sunDir: THREE.Vector3;
  follow(target: THREE.Vector3): void;
  resize(): void;
  dispose(): void;
}

export interface StageOptions { canvas: HTMLCanvasElement; shadowMapSize?: number; pixelRatioCap?: number }

export function makeStage({ canvas, shadowMapSize = 2048, pixelRatioCap = 2 }: StageOptions): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: __TEST_HOOKS__ });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatioCap));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.fog, 34, 175);
  scene.background = new THREE.Color(PALETTE.skyHorizon);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);

  // Sun low in the east-north-east: long shadows across the glade toward the player's start.
  const sunDir = new THREE.Vector3(0.62, 0.32, -0.72).normalize();
  const sun = new THREE.DirectionalLight(PALETTE.sun, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  const sc = sun.shadow.camera;
  sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  setFoliageShadowCamera(sc.near, sc.far);
  scene.add(sun, sun.target);

  scene.add(new THREE.HemisphereLight(PALETTE.ambientSky, PALETTE.ambientGround, 1.8));

  scene.add(makeSky(sunDir));

  // Foliage lighting assumes exactly one directional light, the sun (src/render/foliage.ts). Dev and
  // test builds check it whenever the scene's top level changes, so a second one fails loudly.
  if (__TEST_HOOKS__) {
    let seen = -1;
    scene.onBeforeRender = () => {
      if (scene.children.length === seen) return;
      seen = scene.children.length;
      let n = 0;
      scene.traverse((o) => { if ((o as THREE.DirectionalLight).isDirectionalLight) n++; });
      if (n !== 1) console.error(`stage: foliage lighting expects exactly one directional light, found ${n}`);
    };
  }

  const follow = (t: THREE.Vector3) => {
    // Snap the shadow camera to texel-sized steps so shadows don't shimmer as the player moves.
    const step = (sc.right - sc.left) / shadowMapSize * 4;
    const x = Math.round(t.x / step) * step, z = Math.round(t.z / step) * step;
    sun.target.position.set(x, t.y, z);
    sun.position.set(x + sunDir.x * 80, t.y + sunDir.y * 80, z + sunDir.z * 80);
  };

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);
  return { renderer, scene, camera, sun, sunDir, follow, resize, dispose: () => renderer.dispose() };
}

function makeSky(sunDir: THREE.Vector3): THREE.Mesh {
  const geo = new THREE.SphereGeometry(300, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(PALETTE.skyTop) },
      horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      glow: { value: new THREE.Color(PALETTE.sunGlow) },
      sunDir: { value: sunDir },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 c = mix(horizon, top, pow(smoothstep(-0.05, 0.75, h), 0.7));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        c += glow * (pow(s, 8.0) * 0.45 + pow(s, 600.0) * 2.0);
        // A faint band of haze low on the horizon.
        c = mix(c, horizon * 1.05, smoothstep(0.12, 0.0, abs(h - 0.02)) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(geo, m);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
