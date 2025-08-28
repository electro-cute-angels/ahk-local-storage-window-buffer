import WindowManager from './WindowManager.js';

const t = THREE;
let camera, scene, renderer, world;
let cubes = [];
let sceneOffset = { x: 0, y: 0 };
let sceneOffsetTarget = { x: 0, y: 0 };
let windowManager, initialized = false;

let renderTarget, postScene, postCamera, postMaterial, quad;

let today = new Date();
today.setHours(0, 0, 0, 0);
today = today.getTime();

function getTime() {
  return (new Date().getTime() - today) / 1000.0;
}

if (new URLSearchParams(window.location.search).get("clear")) {
  localStorage.clear();
} else {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== 'hidden' && !initialized) init();
  });
  window.onload = () => {
    if (document.visibilityState !== 'hidden') init();
  };

  function init() {
    initialized = true;
    setTimeout(() => {
      setupScene();
      setupWindowManager();
      resize();
      updateWindowShape(false);
      render();
      window.addEventListener('resize', resize);
    }, 500);
  }

  function setupScene() {
    camera = new t.OrthographicCamera(0, 0, window.innerWidth, window.innerHeight, -10000, 10000);
    camera.position.z = 2.5;

    scene = new t.Scene();
    scene.background = new t.Color(0.0);
    scene.add(camera);

    renderer = new t.WebGLRenderer({ antialias: true, depthBuffer: true });
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    document.body.appendChild(renderer.domElement);

    world = new t.Object3D();
    scene.add(world);

    // === Postprocessing setup
    renderTarget = new t.WebGLRenderTarget(window.innerWidth, window.innerHeight);
    postCamera = new t.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // ASCII shader setup
    const charSet = ' ./ノハCONRICADO';
    const pixelSize = 1.0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = charSet.length * pixelSize;
    canvas.height = pixelSize;

    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'white';
    ctx.font = `${pixelSize}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    charSet.split('').forEach((char, i) => {
      ctx.fillText(char, (i + 0.5) * pixelSize, pixelSize / 2);
    });

    const asciiTexture = new t.CanvasTexture(canvas);
    asciiTexture.minFilter = t.NearestFilter;
    asciiTexture.magFilter = t.NearestFilter;

    postMaterial = new t.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        pixelSize: { value: pixelSize },
        asciiTexture: { value: asciiTexture },
        charCount: { value: new t.Vector2(charSet.length, 1) },
        resolution: { value: new t.Vector2(window.innerWidth, window.innerHeight) },
        transparency: { value: 0.8 },
        threshold: { value: 0 },
        colorMode: { value: 1 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float pixelSize;
        uniform sampler2D asciiTexture;
        uniform vec2 charCount;
        uniform vec2 resolution;
        uniform float transparency;
        uniform float threshold;
        uniform int colorMode;
        varying vec2 vUv;

        float random(vec2 st) {
          return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
        }

        void main() {
          vec2 normPixelSize = pixelSize / resolution;
          vec2 uvPixel = normPixelSize * floor(vUv / normPixelSize);
          vec4 color = texture2D(tDiffuse, uvPixel);
          float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
          vec2 cellUV = fract(vUv / normPixelSize);
          float charIndex = clamp(floor(luma * (charCount.x - 1.0)), 0.0, charCount.x - 1.0);
          vec2 asciiUV = vec2((charIndex + cellUV.x) / charCount.x, cellUV.y);
          float character = texture2D(asciiTexture, asciiUV).r;
          float rand = random(uvPixel);
          bool makeTransparent = rand < transparency && luma < threshold;
          if (makeTransparent) {
            gl_FragColor = vec4(0.0);
          } else {
            vec3 finalColor;
            if (colorMode == 0) finalColor = vec3(character);
            else if (colorMode == 1) finalColor = color.rgb * mix(0.3, 1.0, character);
            else finalColor = mix(vec3(0.0), color.rgb, character);
            gl_FragColor = vec4(finalColor, 1.0);
          }
        }
      `,
      transparent: true
    });

    postScene = new t.Scene();
    quad = new t.Mesh(new t.PlaneBufferGeometry(2, 2), postMaterial);
    postScene.add(quad);
  }

  function setupWindowManager() {
    windowManager = new WindowManager();
    windowManager.setWinShapeChangeCallback(updateWindowShape);
    windowManager.setWinChangeCallback(windowsUpdated);
    windowManager.init({ foo: "bar" });
    windowsUpdated();
  }

  function windowsUpdated() {
    updateNumberOfCubes();
  }

  function updateNumberOfCubes() {
    let wins = windowManager.getWindows();
    cubes.forEach(c => world.remove(c));
    cubes = [];
    for (let i = 0; i < wins.length; i++) {
      let win = wins[i];
      let color = new t.Color().setHSL(1.0, 1.0, 0.5);
      let size = 100 + i * 50;
      let cube = new t.Mesh(new t.BoxGeometry(size, size, size), new t.MeshBasicMaterial({ color, wireframe: true }));
      cube.position.x = win.shape.x + win.shape.w * .5;
      cube.position.y = win.shape.y + win.shape.h * .5;
      world.add(cube);
      cubes.push(cube);
    }
  }

  function updateWindowShape(easing = true) {
    sceneOffsetTarget = { x: -window.screenX, y: -window.screenY };
    if (!easing) sceneOffset = sceneOffsetTarget;
  }

  function resize() {
    let width = window.innerWidth;
    let height = window.innerHeight;
    camera = new t.OrthographicCamera(0, width, 0, height, -10000, 10000);
    camera.position.z = 2.5;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    renderTarget.setSize(width, height);
    postMaterial.uniforms.resolution.value.set(width, height);
  }

  function render() {
    let time = getTime();
    windowManager.update();
    let falloff = 0.05;
    sceneOffset.x += (sceneOffsetTarget.x - sceneOffset.x) * falloff;
    sceneOffset.y += (sceneOffsetTarget.y - sceneOffset.y) * falloff;
    world.position.set(sceneOffset.x, sceneOffset.y, 0);

    let wins = windowManager.getWindows();
    for (let i = 0; i < cubes.length; i++) {
      let cube = cubes[i];
      let win = wins[i];
      let posTarget = { x: win.shape.x + win.shape.w * .5, y: win.shape.y + win.shape.h * .5 };
      cube.position.x += (posTarget.x - cube.position.x) * falloff;
      cube.position.y += (posTarget.y - cube.position.y) * falloff;
      cube.rotation.x = time * .5;
      cube.rotation.y = time * .3;
    }

    renderer.setRenderTarget(renderTarget);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    postMaterial.uniforms.tDiffuse.value = renderTarget.texture;
    renderer.render(postScene, postCamera);

    requestAnimationFrame(render);
  }
}