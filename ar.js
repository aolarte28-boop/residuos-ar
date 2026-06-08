// ─── Datos de los modelos ─────────────────────────────────────────
const MODELOS = {
  organico: {
    caneca:  'models/canecaverde.glb',
    residuo: 'models/hoja.glb',
    title:   '🌿 Residuo Orgánico',
    desc:    'Deposita en caneca verde. Apto para compostaje.',
    escalaCaneca:  0.5,
    escalaResiduo: 0.3,
    offsetResiduo: 0.6,   // altura del residuo sobre la caneca
  },
  reciclable: {
    caneca:  'models/caneca_azul_v2.glb',
    residuo: 'models/rotten_apple_new_game_ready.glb',
    title:   '♻️ Residuo Reciclable',
    desc:    'Limpia y seca. Deposita en caneca azul.',
    escalaCaneca:  0.5,
    escalaResiduo: 0.3,
    offsetResiduo: 0.6,
  },
  peligroso: {
    caneca:  'models/caneca_roja_v2.glb',
    residuo: 'models/syringe.glb',
    title:   '⚠️ Residuo Peligroso',
    desc:    'Lleva al punto RESPEL. Nunca al desagüe.',
    escalaCaneca:  0.5,
    escalaResiduo: 0.3,
    offsetResiduo: 0.6,
  }
};

// ─── Estado ──────────────────────────────────────────────────────
let selectedModel = null;
let xrSession     = null;
let renderer, scene, camera;
let reticle, loadedGroup;
let hitTestSource = null;
let gltfLoaderReady = false;

// ─── Selección de modelo ──────────────────────────────────────────
function selectModel(tipo) {
  selectedModel = tipo;
  document.querySelectorAll('.model-btn').forEach(b => b.style.outline = 'none');
  document.querySelector(`.model-btn.${tipo}`).style.outline = '3px solid #fff';
  document.getElementById('ar-btn').style.display = 'block';
  document.getElementById('no-ar-msg').style.display = 'none';

  if (!navigator.xr) {
    document.getElementById('ar-btn').style.display    = 'none';
    document.getElementById('no-ar-msg').style.display = 'block';
    return;
  }
  navigator.xr.isSessionSupported('immersive-ar').then(supported => {
    if (!supported) {
      document.getElementById('ar-btn').style.display    = 'none';
      document.getElementById('no-ar-msg').style.display = 'block';
    }
  });
}

// ─── Cargar GLTFLoader una sola vez ──────────────────────────────
function ensureGLTFLoader() {
  return new Promise(resolve => {
    if (gltfLoaderReady) { resolve(); return; }
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js';
    s.onload = () => { gltfLoaderReady = true; resolve(); };
    document.head.appendChild(s);
  });
}

function loadGLTF(url) {
  return new Promise((resolve, reject) => {
    const loader = new THREE.GLTFLoader();
    loader.load(url, gltf => resolve(gltf.scene), undefined, reject);
  });
}

// ─── Iniciar sesión AR ────────────────────────────────────────────
async function startAR() {
  if (!selectedModel) return;

  const btn = document.getElementById('ar-btn');
  btn.textContent = 'Cargando modelos...';
  btn.disabled = true;

  try {
    // 1. Cargar GLTFLoader
    await ensureGLTFLoader();

    // 2. Cargar caneca + residuo en paralelo
    const data = MODELOS[selectedModel];
    const [canecaScene, residuoScene] = await Promise.all([
      loadGLTF(data.caneca),
      loadGLTF(data.residuo)
    ]);

    // 3. Agrupar los dos modelos
    const grupo = new THREE.Group();

    canecaScene.scale.setScalar(data.escalaCaneca);
    grupo.add(canecaScene);

    residuoScene.scale.setScalar(data.escalaResiduo);
    residuoScene.position.set(0, data.offsetResiduo, 0);
    grupo.add(residuoScene);

    grupo.visible = false;
    loadedGroup = grupo;

    // 4. Pedir sesión AR
    xrSession = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay', 'local-floor', 'local'],
      domOverlay: { root: document.getElementById('ar-overlay') }
    });

    // 5. Configurar Three.js
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.xr.enabled = true;
    await renderer.xr.setSession(xrSession);
    document.body.appendChild(renderer.domElement);

    scene  = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 100);

    // Iluminación
    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(3, 5, 4);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.3);
    fillLight.position.set(-3, 2, -2);
    scene.add(fillLight);

    // 6. Reticle
    reticle = buildReticle();
    scene.add(reticle);

    // 7. Añadir grupo a la escena
    scene.add(loadedGroup);

    // 8. Configurar hit-test con fallback de reference space
    //    Algunos dispositivos no soportan 'local', se cae a 'viewer'
    const viewerSpace = await xrSession.requestReferenceSpace('viewer');
    hitTestSource = await xrSession.requestHitTestSource({ space: viewerSpace });

    // Reference space para el bucle: intentar local-floor > local > viewer
    let mainRefSpace;
    try {
      mainRefSpace = await xrSession.requestReferenceSpace('local-floor');
    } catch {
      try {
        mainRefSpace = await xrSession.requestReferenceSpace('local');
      } catch {
        mainRefSpace = await xrSession.requestReferenceSpace('viewer');
      }
    }
    xrSession._mainRefSpace = mainRefSpace;

    // 9. Eventos
    xrSession.addEventListener('select', onSelect);
    xrSession.addEventListener('end', onSessionEnd);

    // 10. Mostrar overlay con info
    document.getElementById('overlay-title').textContent = data.title;
    document.getElementById('overlay-desc').textContent  = data.desc;
    document.getElementById('ar-overlay').style.display  = 'block';
    document.getElementById('start-screen').style.display = 'none';

    // 11. Bucle AR
    renderer.setAnimationLoop(onXRFrame);

  } catch (err) {
    console.error('Error iniciando AR:', err);
    alert('Error al iniciar AR: ' + err.message);
    btn.textContent = '📷 Abrir en AR';
    btn.disabled = false;
  }
}

// ─── Bucle de renderizado ─────────────────────────────────────────
function onXRFrame(time, frame) {
  if (!frame) return;

  // Usar el reference space que el dispositivo sí soporta
  const referenceSpace = (xrSession && xrSession._mainRefSpace)
    ? xrSession._mainRefSpace
    : renderer.xr.getReferenceSpace();

  const results = frame.getHitTestResults(hitTestSource);

  if (results.length > 0) {
    const pose = results[0].getPose(referenceSpace);
    reticle.visible = true;
    reticle.matrix.fromArray(pose.transform.matrix);
  } else {
    reticle.visible = false;
  }

  renderer.render(scene, camera);
}

// ─── Colocar modelo al hacer tap ─────────────────────────────────
function onSelect() {
  if (!reticle.visible || !loadedGroup) return;

  const clone = loadedGroup.clone();
  clone.visible = true;
  clone.position.setFromMatrixPosition(reticle.matrix);
  clone.quaternion.setFromRotationMatrix(reticle.matrix);

  // Animación de aparición
  clone.scale.setScalar(0);
  scene.add(clone);
  animateScale(clone, 0, 1, 500);
}

// ─── Helpers ─────────────────────────────────────────────────────
function buildReticle() {
  const geo = new THREE.RingGeometry(0.12, 0.15, 32).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  return mesh;
}

function animateScale(obj, from, to, duration) {
  const start = performance.now();
  function step(now) {
    const t    = Math.min((now - start) / duration, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    obj.scale.setScalar(from + (to - from) * ease);
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function exitAR() {
  if (xrSession) xrSession.end();
}

function onSessionEnd() {
  if (hitTestSource) { hitTestSource.cancel(); hitTestSource = null; }
  if (renderer) { renderer.setAnimationLoop(null); renderer.domElement.remove(); }
  document.getElementById('ar-overlay').style.display    = 'none';
  document.getElementById('start-screen').style.display = 'flex';
  const btn = document.getElementById('ar-btn');
  btn.textContent = '📷 Abrir en AR';
  btn.disabled = false;
  xrSession = null;
  loadedGroup = null;
}
