// ========== API Base & Status UI Helpers ==========
const API_BASE = (() => {
  const url = new URL(window.location.href);
  const qp = url.searchParams.get('api');
  if (qp) return qp.replace(/\/$/, '');
  const ls = localStorage.getItem('apiBase');
  if (ls) return ls.replace(/\/$/, '');
  const apiUrl = new URL(window.location.origin);
  if (apiUrl.port === '3000') apiUrl.port = '5000';
  return apiUrl.origin;
})();

const StatusUI = (() => {
  const el = document.getElementById('connection-status');
  const txt = document.getElementById('connection-status-text');
  const btn = document.getElementById('connection-status-retry');
  
  function show(message, kind = 'info') {
    if (!el) return;
    txt.textContent = message;
    el.style.display = 'block';
    el.style.borderColor = kind === 'error' ? '#ff6666' : (kind === 'warn' ? '#ffcc66' : '#4a9eff');
    btn.style.display = kind === 'error' ? 'inline-block' : 'none';
  }
  
  function hide() {
    if (el) el.style.display = 'none';
  }
  
  function onRetry(cb) {
    if (btn) btn.onclick = cb;
  }
  
  return { show, hide, onRetry };
})();

async function fetchJSONWithTimeout(url, { timeoutMs = 8000, retry = 1 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    return await res.json();
  } catch (err) {
    clearTimeout(timer);
    if (retry > 0 && err.name !== 'AbortError') {
      return fetchJSONWithTimeout(url, { timeoutMs, retry: retry - 1 });
    }
    throw err;
  }
}

// Loading overlay control
const LoadingUI = (() => {
  const overlay = document.getElementById('loading-overlay');
  const text = document.getElementById('loading-text');
  const progress = document.getElementById('loading-progress');
  
  function setProgress(msg) {
    if (progress) progress.textContent = msg;
  }
  
  function setText(msg) {
    if (text) text.textContent = msg;
  }
  
  function hide() {
    if (overlay) {
      overlay.classList.add('hidden');
      setTimeout(() => { overlay.style.display = 'none'; }, 500);
    }
  }
  
  return { setProgress, setText, hide };
})();

function normalizeCatalogStar(star) {
  return {
    ...star,
    source_id: String(star.source_id),
    parallax: star.parallax ?? star.parallax_mas ?? null,
    distance_pc: star.distance_pc ?? (
      Number.isFinite(star.distance_ly) ? star.distance_ly / 3.26156 : null
    ),
    magnitude: star.magnitude ?? star.phot_g_mean_mag,
    color_bp_rp: star.color_bp_rp ?? star.bp_rp ?? null,
    pm_ra: star.pm_ra ?? star.pmra_mas_yr ?? star.pmra ?? 0,
    pm_dec: star.pm_dec ?? star.pmdec_mas_yr ?? star.pmdec ?? 0,
  };
}

function skyJulianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

function orbitalPosition(elements, daysSinceJ2000) {
  const radians = Math.PI / 180;
  const node = (elements.node + elements.nodeRate * daysSinceJ2000) * radians;
  const inclination = (elements.inclination + elements.inclinationRate * daysSinceJ2000) * radians;
  const perihelion = (elements.perihelion + elements.perihelionRate * daysSinceJ2000) * radians;
  const eccentricity = elements.eccentricity + elements.eccentricityRate * daysSinceJ2000;
  const meanAnomaly = ((elements.meanAnomaly + elements.meanAnomalyRate * daysSinceJ2000) % 360) * radians;
  let eccentricAnomaly = meanAnomaly + eccentricity * Math.sin(meanAnomaly) *
    (1 + eccentricity * Math.cos(meanAnomaly));

  for (let i = 0; i < 6; i++) {
    eccentricAnomaly -= (eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly) /
      (1 - eccentricity * Math.cos(eccentricAnomaly));
  }

  const orbitalX = elements.semiMajorAxis * (Math.cos(eccentricAnomaly) - eccentricity);
  const orbitalY = elements.semiMajorAxis * Math.sqrt(1 - eccentricity * eccentricity) *
    Math.sin(eccentricAnomaly);
  const argument = perihelion - node;
  const cosNode = Math.cos(node);
  const sinNode = Math.sin(node);
  const cosArgument = Math.cos(argument);
  const sinArgument = Math.sin(argument);
  const cosInclination = Math.cos(inclination);
  const sinInclination = Math.sin(inclination);

  return {
    x: (cosNode * cosArgument - sinNode * sinArgument * cosInclination) * orbitalX +
      (-cosNode * sinArgument - sinNode * cosArgument * cosInclination) * orbitalY,
    y: (sinNode * cosArgument + cosNode * sinArgument * cosInclination) * orbitalX +
      (-sinNode * sinArgument + cosNode * cosArgument * cosInclination) * orbitalY,
    z: sinArgument * sinInclination * orbitalX + cosArgument * sinInclination * orbitalY,
  };
}

function approximatePlanetCoordinates(date) {
  const days = skyJulianDay(date) - 2451543.5;
  const planets = [
    { name: "Mercury", color: "#b9c3cf", node: 48.3313, nodeRate: 3.24587e-5, inclination: 7.0047, inclinationRate: 5e-8, perihelion: 29.1241, perihelionRate: 1.01444e-5, semiMajorAxis: 0.387098, eccentricity: 0.205635, eccentricityRate: 5.59e-10, meanAnomaly: 168.6562, meanAnomalyRate: 4.0923344368 },
    { name: "Venus", color: "#ffe0a6", node: 76.6799, nodeRate: 2.4659e-5, inclination: 3.3946, inclinationRate: 2.75e-8, perihelion: 54.8910, perihelionRate: 1.38374e-5, semiMajorAxis: 0.72333, eccentricity: 0.006773, eccentricityRate: -1.302e-9, meanAnomaly: 48.0052, meanAnomalyRate: 1.6021302244 },
    { name: "Mars", color: "#ff826b", node: 49.5574, nodeRate: 2.11081e-5, inclination: 1.8497, inclinationRate: -1.78e-8, perihelion: 286.5016, perihelionRate: 2.92961e-5, semiMajorAxis: 1.523688, eccentricity: 0.093405, eccentricityRate: 2.516e-9, meanAnomaly: 18.6021, meanAnomalyRate: 0.5240207766 },
    { name: "Jupiter", color: "#f4c27a", node: 100.4542, nodeRate: 2.76854e-5, inclination: 1.3030, inclinationRate: -1.557e-7, perihelion: 273.8777, perihelionRate: 1.64505e-5, semiMajorAxis: 5.20256, eccentricity: 0.048498, eccentricityRate: 4.469e-9, meanAnomaly: 19.8950, meanAnomalyRate: 0.0830853001 },
    { name: "Saturn", color: "#f2df9b", node: 113.6634, nodeRate: 2.3898e-5, inclination: 2.4886, inclinationRate: -1.081e-7, perihelion: 339.3939, perihelionRate: 2.97661e-5, semiMajorAxis: 9.55475, eccentricity: 0.055546, eccentricityRate: -9.499e-9, meanAnomaly: 316.9670, meanAnomalyRate: 0.0334442282 },
  ];
  const earth = orbitalPosition({
    node: 0, nodeRate: 0, inclination: 0, inclinationRate: 0,
    perihelion: 282.9404, perihelionRate: 0, semiMajorAxis: 1,
    eccentricity: 0.016709, eccentricityRate: -1.151e-9,
    meanAnomaly: 356.0470, meanAnomalyRate: 0.9856002585,
  }, days);
  const obliquity = (23.4393 - 3.563e-7 * days) * Math.PI / 180;
  const toEquatorial = (position) => {
    const x = position.x;
    const y = position.y * Math.cos(obliquity) - position.z * Math.sin(obliquity);
    const z = position.y * Math.sin(obliquity) + position.z * Math.cos(obliquity);
    return {
      ra: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360,
      dec: Math.atan2(z, Math.sqrt(x * x + y * y)) * 180 / Math.PI,
    };
  };

  return [
    { name: "Sun", color: "#ffd166", ...toEquatorial({ x: -earth.x, y: -earth.y, z: -earth.z }) },
    ...planets.map((planet) => {
      const position = orbitalPosition(planet, days);
      return {
        name: planet.name,
        color: planet.color,
        ...toEquatorial({
          x: position.x - earth.x,
          y: position.y - earth.y,
          z: position.z - earth.z,
        }),
      };
    }),
  ];
}

async function fetchBrightCatalogWithFallback(magLimit = 7.0) {
  try {
    StatusUI.show(`🌟 Fetching bright catalog (mag < ${magLimit})…`);
    LoadingUI.setProgress('Downloading star catalog...');
    const data = await fetchJSONWithTimeout(
      `${API_BASE}/api/stars/bright-catalog?mag_limit=${magLimit}`,
      { timeoutMs: 8000, retry: 1 }
    );

    const stars = (data.stars || []).map(normalizeCatalogStar);
    const sourceIds = new Set(stars.map((star) => star.source_id));
    let curatedCount = 0;
    try {
      const response = await fetch('../data/bright_catalog.json');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const curatedStars = await response.json();
      for (const star of curatedStars) {
        const normalized = normalizeCatalogStar(star);
        if (sourceIds.has(normalized.source_id)) continue;
        sourceIds.add(normalized.source_id);
        stars.push(normalized);
        curatedCount++;
      }
    } catch (error) {
      console.warn('⚠️ Curated bright-star catalog unavailable:', error.message);
    }

    const catalog = { ...data, stars, count: stars.length };
    console.log(`✅ Loaded ${catalog.count} stars (${curatedCount} curated additions)`);
    StatusUI.show(`✅ Loaded ${catalog.count.toLocaleString()} bright stars`);
    LoadingUI.setProgress(`${catalog.count.toLocaleString()} stars loaded`);
    setTimeout(() => StatusUI.hide(), 2000);
    return catalog;
  } catch (e) {
    console.warn('⚠️ Backend unavailable, loading offline catalog:', e.message);
    StatusUI.show('⚠️ Backend unavailable. Loading offline catalog…', 'warn');
    LoadingUI.setProgress('Loading offline catalog...');
    
    try {
      const res = await fetch('../data/bright_catalog.json');
      if (!res.ok) throw new Error('Offline catalog not found');
      const data = await res.json();
      const stars = data.map(normalizeCatalogStar);
      console.log(`📦 Loaded ${stars.length} stars from offline catalog`);
      StatusUI.show(`📦 Offline mode: ${stars.length.toLocaleString()} stars loaded`, 'warn');
      LoadingUI.setProgress(`${stars.length.toLocaleString()} stars (offline)`);
      setTimeout(() => StatusUI.hide(), 2500);
      return { stars, count: stars.length, cached: false, offline: true };
    } catch (fallbackErr) {
      console.error('❌ Failed to load offline catalog:', fallbackErr);
      StatusUI.show('❌ Failed to load star catalog. Check backend or offline data.', 'error');
      LoadingUI.setProgress('Failed to load catalog');
      throw fallbackErr;
    }
  }
}

// Bind retry button
StatusUI.onRetry(() => {
  console.log('🔄 Retrying...');
  window.location.reload();
});

// ========== Main Viewer Class ==========
class CosmicWebViewer {
  constructor() {
    console.log("🌌 Starting Cosmic Web Viewer with Live Gaia DR3...");

    // Basic properties
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.galaxyData = [];
    this.points = null;

    // Control state
    this.isMouseDown = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.rotationX = 0;
    this.rotationY = 0;
    this.keyState = {}; // Track keys for free-flight movement
    // Base speeds and settings
    this.baseMoveSpeed = 250;
    this.baseNavigationSpeed = 80;
    this.settings = {
      fov: 50,
      starSizeScale: 1.0,
      intensity: 1.0,
      speedMultiplier: 1.0,
    };
    this.moveSpeed = this.baseMoveSpeed * this.settings.speedMultiplier; // Movement speed units per second (reduced from 500)

    // Smooth motion controls
    this.currentVelocity = new THREE.Vector3(0, 0, 0); // Current movement velocity
    this.targetVelocity = new THREE.Vector3(0, 0, 0); // Target velocity based on input
    this.acceleration = 750; // How fast we accelerate (units/s²) - also halved
    this.deceleration = 1250; // How fast we slow down (units/s²) - also halved
    this.rotationSmoothing = 0.15; // Lower = smoother but slower (0.1-0.3)
    this.targetRotationX = 0;
    this.targetRotationY = 0;

    // Timing for animation
    this.lastTime = performance.now();
    this.frameCount = 0;
    this.fps = 0;
    this.lastFpsTime = performance.now();
    this.nearestStar = null;
    this.nearestStarDistance = Infinity;
    this.lastNearestStarUpdate = 0;

    // Time / motion controls
    this.timeWarpEnabled = false;
    this.timeWarpSpeedYearsPerSecond = 1000; // years of sky motion per real second (still sped up, but calmer)
    this.elapsedSimYears = 0;

    // Parallax walkthrough mode
    this.parallaxModeEnabled = false; // When true, camera auto-moves forward to emphasize parallax
    this.parallaxDirection = new THREE.Vector3(0, 0, -1); // Forward direction locked at mode start
    this.parallaxSpeedBase = 800; // Base speed for parallax walkthrough (units/s)
    this.parallaxSpeedMultiplier = 1.0; // User-controlled multiplier via slider

    // HUD tracking
    this.velocity = 0;
    this.lastCameraPosition = new THREE.Vector3();

    // Star labels
    this.labels = [];
    this.labelContainer = null;
    this.famousStars = null;
    this.approachDistance = 50; // Show labels within 50 parsecs
    this.showStarLabels = false; // Start with labels OFF; user can toggle on

    // Solar system
    this.solarSystemData = null;
    this.showSolarSystemLabels = false; // Toggle for solar system LABELS only
    this.solarSystemPoints = null;

    // Live API integration
    this.apiUrl = API_BASE;
    this.isLoadingData = false;
    this.lastLoadPosition = new THREE.Vector3();
    this.loadRadius = 1000; // Load new data when camera moves this far
    this.starCache = new Map(); // Cache loaded stars by region

    // Data streaming
    this.currentRegion = null;
    this.loadedStarCount = 0;

    // Reload thresholds
    this.lastLoadDirection = new THREE.Vector3();
    this.loadAngleThresholdDeg = 10; // Reload when view direction changes this much

    // Saved camera viewpoints (for quick return)
    this.savedViews = [null, null, null];

    // Constellation and label data
    this.constellations = [];
    this.brightStars = [];
    this.constellationLines = null;
    this.starLabels = [];
    this.showConstellations = true;
    this.constellationMaterial = null;
    this.constellationBaseOpacity = 0.5;
    this.constellationFlashTime = 0;
    this.constellationFlashDuration = 2000; // ms
    this.constellationBaseColor = new THREE.Color(0x66ccff);
    this.constellationFlashColor = new THREE.Color(0xffffff);
    this.constellationsWorldSpace = false;

    // Bright star catalog (base sky layer)
    this.brightStarCatalog = [];
    this.catalogLoaded = false;

    // CLEAN navigation system (video game style)
    this.navigationTarget = null; // {position: Vector3, lookAt: Vector3}
  this.navigationSpeed = this.baseNavigationSpeed * this.settings.speedMultiplier; // parsecs per second
    this.isNavigating = false;

  // Frame/overlay
  this.currentFrame = 'EQ'; // 'EQ' | 'EP' | 'GAL'
  this.planeOverlay = null; // THREE.Object3D

    // Cinematic Tour System
    this.tourActive = false;
    this.tourCurrentStop = 0;
    this.tourWaypoints = [
      {
        name: "Sirius - The Brightest Star",
        description: "The brightest star in Earth's night sky, 8.6 light-years away. A brilliant blue-white beacon.",
        targetStar: "Sirius"
      },
      {
        name: "Betelgeuse - Red Supergiant",
        description: "A massive red supergiant in Orion, hundreds of times larger than our Sun. Near the end of its life.",
        targetStar: "Betelgeuse"
      },
      {
        name: "Rigil Kentaurus - Nearest Star",
        description: "Alpha Centauri, our closest stellar neighbor at just 4.3 light-years. A Sun-like star system.",
        targetStar: "Rigil"
      },
      {
        name: "Vega - Summer Triangle",
        description: "A brilliant blue star 25 light-years away, one of the brightest stars visible from Earth.",
        targetStar: "Vega"
      }
    ];

    this.init();
  }

  async init() {
    this.updateStatus("Loading bright star catalog from Gaia DR3...");

    this.setupScene();
    this.setupCamera();
    this.setupRenderer();
    this.setupControls();
    this.setupLabelContainer();
    this.setupKeyboardShortcuts();

    // Load famous star names
    await this.loadFamousStars();

    // Load solar system data
    await this.loadSolarSystem();

    // NOTE: Constellations disabled for now (UI is too janky).
    // await this.loadConstellations();

    // Load 20K star catalog with real 3D positions
    await this.loadBrightCatalog();

    this.animate();

    console.log(
      `✅ 3D Space Explorer initialized (${this.loadedStarCount.toLocaleString()} stars loaded).`
    );
  }

  // Setup keyboard shortcuts listener
  setupKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      // Ignore if typing in input
      if (e.target.matches('input, textarea')) return;
      
      // ? or / to show help
      if (e.key === '?' || e.key === '/') {
        e.preventDefault();
        this.toggleHelpModal();
      }
      // Escape to close modals
      if (e.key === 'Escape') {
        this.closeHelpModal();
      }
      // L to toggle star labels
      if (e.key === 'l' || e.key === 'L') {
        this.toggleStarLabels();
      }
      // R to reset camera
      if (e.key === 'r' || e.key === 'R') {
        this.resetCamera();
      }
    });
  }

  toggleHelpModal() {
    const existing = document.getElementById('help-modal');
    if (existing) {
      existing.remove();
      return;
    }
    this.showHelpModal();
  }

  closeHelpModal() {
    const modal = document.getElementById('help-modal');
    if (modal) modal.remove();
  }

  showHelpModal() {
    const modal = document.createElement('div');
    modal.id = 'help-modal';
    modal.innerHTML = `
      <div class="help-backdrop"></div>
      <div class="help-content">
        <div class="help-header">
          <h2>🚀 Controls & Shortcuts</h2>
          <button class="help-close" onclick="document.getElementById('help-modal').remove()">×</button>
        </div>
        <div class="help-body">
          <div class="help-section">
            <h3>🎮 Navigation</h3>
            <div class="help-row"><kbd>W</kbd><span>Move forward</span></div>
            <div class="help-row"><kbd>S</kbd><span>Move backward</span></div>
            <div class="help-row"><kbd>A</kbd><span>Strafe left</span></div>
            <div class="help-row"><kbd>D</kbd><span>Strafe right</span></div>
            <div class="help-row"><kbd>Space</kbd>+<kbd>W</kbd><span>Move up</span></div>
            <div class="help-row"><kbd>Space</kbd>+<kbd>S</kbd><span>Move down</span></div>
            <div class="help-row"><kbd>Q</kbd>/<kbd>E</kbd><span>Move up/down</span></div>
            <div class="help-row"><kbd>Shift</kbd><span>Speed boost (3×)</span></div>
          </div>
          <div class="help-section">
            <h3>🖱️ Mouse / Touch</h3>
            <div class="help-row"><span>Drag</span><span>Rotate view</span></div>
            <div class="help-row"><span>Scroll</span><span>Zoom in/out</span></div>
            <div class="help-row"><span>Click star</span><span>Navigate & show info</span></div>
            <div class="help-row"><span>Pinch</span><span>Zoom (touch)</span></div>
          </div>
          <div class="help-section">
            <h3>⌨️ Shortcuts</h3>
            <div class="help-row"><kbd>L</kbd><span>Toggle star labels</span></div>
            <div class="help-row"><kbd>R</kbd><span>Reset camera view</span></div>
            <div class="help-row"><kbd>?</kbd><span>Toggle this help</span></div>
            <div class="help-row"><kbd>Esc</kbd><span>Close panels</span></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  // Load full-sky bright star catalog
  async loadBrightCatalog() {
    try {
      this.updateStatus("Loading ALL Gaia DR3 stars...");
      console.log("🌟 Fetching ALL star catalog (mag < 7.0)...");

      // Use fallback-enabled fetch
      const data = await fetchBrightCatalogWithFallback(7.0);

      console.log(
        `✅ Loaded ${
          data.count || data.stars?.length || 0
        } stars from Gaia DR3 (${data.query_time_ms ? data.query_time_ms.toFixed(0) + 'ms' : 'offline'}, cached: ${
          data.cached || false
        })`
      );

      // Convert to our format and render on sphere
      this.brightStarCatalog = this.convertApiStarsToGalaxyData(data.stars, {
        ra: 0,
        dec: 0,
      });

      this.galaxyData = this.brightStarCatalog;
      this.loadedStarCount = data.count || data.stars?.length || 0;
      this.catalogLoaded = true;

      // Render the full sky
      this.createGalaxyPoints();

      // Create solar system objects
      this.createSolarSystemPoints();
      window.dispatchEvent(new Event("gaia-catalog-loaded"));

      // Constellations are currently disabled; skip line creation for now.

      this.updateStatus(
        `Viewing ${this.loadedStarCount} stars from Gaia DR3 (TRUE 3D with real distances)`
      );
      
      // Hide loading overlay
      LoadingUI.setText('Welcome to the cosmos!');
      setTimeout(() => LoadingUI.hide(), 300);
      
    } catch (error) {
      console.error("❌ Failed to load star catalog:", error);
      this.updateStatus(`ERROR: ${error.message}. Check backend is running.`);
      LoadingUI.setProgress('Error loading stars');
      setTimeout(() => LoadingUI.hide(), 1500);
    }
  }

  setupScene() {
    this.scene = new THREE.Scene();
    // No fog - we want to see deep space!

    // Procedural sky dome for a soft Milky Way–style backdrop
    const radius = 20000;
    const skyGeo = new THREE.SphereGeometry(radius, 48, 32);

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uColorSpace: { value: new THREE.Color(0x02040a) },
        uColorBand: { value: new THREE.Color(0x1e293b) },
        uColorCore: { value: new THREE.Color(0x4b5563) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uColorSpace;
        uniform vec3 uColorBand;
        uniform vec3 uColorCore;

        // Simple hash-based noise
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1,0.2,0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        void main() {
          // vDir.y ~ latitude; band around equator
          float band = exp(-pow(vDir.y * 4.0, 2.0));

          // Core brighter near one side of band (approx galactic center)
          float coreAxis = vDir.x * 0.7 + vDir.z * 0.3;
          float core = exp(-pow((coreAxis - 0.3) * 3.0, 2.0)) * band;

          // Add a bit of noisy variation
          float n = hash(vDir * 250.0);
          float dust = band * (0.3 + 0.7 * n);

          vec3 col = uColorSpace;
          col = mix(col, uColorBand, clamp(dust, 0.0, 1.0));
          col = mix(col, uColorCore, clamp(core, 0.0, 1.0));

          // Very subtle output so stars stay dominant
          col *= 0.8;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);
  }

  setupCamera() {
    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, aspect, 0.1, 50000);
    // Start from a curated vantage point into the cluster
    this.camera.position.set(-1407.2, 13.6, 36.0);
    this.camera.lookAt(0, 0, 0);

    // Initialize rotation values from camera's initial orientation
    this.rotationX = this.camera.rotation.x;
    this.rotationY = this.camera.rotation.y;
    this.targetRotationX = this.rotationX;
    this.targetRotationY = this.rotationY;
  }

  setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x000005, 1); // Darker background for better contrast
    document.body.appendChild(this.renderer.domElement);

    window.addEventListener("resize", () => this.onWindowResize());
    console.log("✨ Enhanced star rendering with vivid colors enabled!");
  }

  setupControls() {
    const canvas = this.renderer.domElement;

    // Track mouse state for click detection
    let mouseDownTime = 0;
    let mouseDownPos = { x: 0, y: 0 };
    let isDragging = false; // Track if user is actually dragging

    // Rotation inertia for smooth feel
    this.rotationVelocityX = 0;
    this.rotationVelocityY = 0;
    this.rotationDamping = 0.92; // How quickly rotation slows (0.9-0.98)

    canvas.addEventListener("mousedown", (e) => {
      this.isMouseDown = true;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      mouseDownTime = Date.now();
      mouseDownPos = { x: e.clientX, y: e.clientY };
      isDragging = false;
      // Stop inertia when user grabs
      this.rotationVelocityX = 0;
      this.rotationVelocityY = 0;
      canvas.style.cursor = "grabbing";
    });

    canvas.addEventListener("mouseup", (e) => {
      const clickDuration = Date.now() - mouseDownTime;
      const mouseMoved =
        Math.abs(e.clientX - mouseDownPos.x) > 3 ||
        Math.abs(e.clientY - mouseDownPos.y) > 3;

      // If mouse didn't move much and click was quick, it's a click (not a drag)
      if (clickDuration < 300 && !isDragging && !mouseMoved) {
        this.handleStarClick(e);
      }

      this.isMouseDown = false;
      isDragging = false;
      canvas.style.cursor = "grab";
    });
    
    // Global safety: reset mouse state when focus lost or mouse leaves
    const resetMouseState = (keepInertia = false) => {
      this.isMouseDown = false;
      isDragging = false;
      if (!keepInertia) {
        this.rotationVelocityX = 0;
        this.rotationVelocityY = 0;
      }
      if (canvas && canvas.style) canvas.style.cursor = "grab";
    };
    
    // Document-level listeners for robust mouse tracking
    document.addEventListener("mouseup", () => resetMouseState(true));
    document.addEventListener("pointerup", () => resetMouseState(true));
    window.addEventListener("blur", () => resetMouseState(false));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) resetMouseState(false);
    });

    canvas.addEventListener("mousemove", (e) => {
      if (!this.isMouseDown) return;

      const deltaX = e.clientX - this.mouseX;
      const deltaY = e.clientY - this.mouseY;
      
      // Only start dragging if mouse moved more than threshold
      const totalMovement = Math.abs(e.clientX - mouseDownPos.x) + Math.abs(e.clientY - mouseDownPos.y);
      if (totalMovement > 3) {
        isDragging = true;
      }
      
      if (!isDragging) return;

      // Accumulate target rotation with velocity for inertia
      const rotateSpeed = 0.002;
      const velX = -deltaY * rotateSpeed;
      const velY = -deltaX * rotateSpeed;
      
      this.targetRotationX += velX;
      this.targetRotationY += velY;
      
      // Store velocity for inertia on release
      this.rotationVelocityX = velX * 0.5;
      this.rotationVelocityY = velY * 0.5;

      // Clamp pitch to prevent camera flipping
      this.targetRotationX = Math.max(
        -Math.PI / 2,
        Math.min(Math.PI / 2, this.targetRotationX)
      );

      this.camera.quaternion.normalize();
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });

    // ========== TOUCH CONTROLS (Mobile) ==========
    let touchStartTime = 0;
    let touchStartPos = { x: 0, y: 0 };
    let lastTouchDistance = 0;
    let lastTouchCenter = { x: 0, y: 0 };
    let isTouchDragging = false;
    let touchCount = 0;

    canvas.addEventListener("touchstart", (e) => {
      e.preventDefault();
      touchCount = e.touches.length;
      touchStartTime = Date.now();
      
      // Stop inertia on touch
      this.rotationVelocityX = 0;
      this.rotationVelocityY = 0;
      
      if (touchCount === 1) {
        // Single finger - rotation
        const touch = e.touches[0];
        this.mouseX = touch.clientX;
        this.mouseY = touch.clientY;
        touchStartPos = { x: touch.clientX, y: touch.clientY };
        isTouchDragging = false;
      } else if (touchCount === 2) {
        // Two fingers - pinch zoom
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lastTouchDistance = Math.sqrt(dx * dx + dy * dy);
        lastTouchCenter = {
          x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
          y: (e.touches[0].clientY + e.touches[1].clientY) / 2
        };
      }
    }, { passive: false });

    canvas.addEventListener("touchmove", (e) => {
      e.preventDefault();
      
      if (e.touches.length === 1 && touchCount === 1) {
        // Single finger drag - rotate view
        const touch = e.touches[0];
        const deltaX = touch.clientX - this.mouseX;
        const deltaY = touch.clientY - this.mouseY;
        
        const totalMovement = Math.abs(touch.clientX - touchStartPos.x) + Math.abs(touch.clientY - touchStartPos.y);
        if (totalMovement > 10) {
          isTouchDragging = true;
        }
        
        if (isTouchDragging) {
          const rotateSpeed = 0.003; // Slightly faster for touch
          const velX = -deltaY * rotateSpeed;
          const velY = -deltaX * rotateSpeed;
          
          this.targetRotationX += velX;
          this.targetRotationY += velY;
          
          this.rotationVelocityX = velX * 0.4;
          this.rotationVelocityY = velY * 0.4;
          
          this.targetRotationX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.targetRotationX));
        }
        
        this.mouseX = touch.clientX;
        this.mouseY = touch.clientY;
        
      } else if (e.touches.length === 2) {
        // Two finger pinch - zoom in/out
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (lastTouchDistance > 0) {
          const scale = distance / lastTouchDistance;
          const forward = new THREE.Vector3();
          this.camera.getWorldDirection(forward);
          
          // Zoom speed based on pinch delta
          const zoomAmount = (1 - scale) * 50;
          this.camera.position.add(forward.multiplyScalar(zoomAmount));
          
          // Prevent going through origin
          if (this.camera.position.length() < 0.1) {
            this.camera.position.normalize().multiplyScalar(0.1);
          }
        }
        
        lastTouchDistance = distance;
        isTouchDragging = true;
      }
    }, { passive: false });

    canvas.addEventListener("touchend", (e) => {
      e.preventDefault();
      
      // Check for tap (click on star)
      if (touchCount === 1 && !isTouchDragging) {
        const clickDuration = Date.now() - touchStartTime;
        if (clickDuration < 300) {
          // Simulate click at touch position
          this.handleStarClick({ 
            clientX: touchStartPos.x, 
            clientY: touchStartPos.y,
            button: 0 
          });
        }
      }
      
      touchCount = e.touches.length;
      lastTouchDistance = 0;
      isTouchDragging = false;
    }, { passive: false });

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();

      // Smooth zoom by moving camera along its look direction
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);

      // Adaptive zoom speed based on distance
      const currentDistance = this.camera.position.length();
      const zoomSpeed = Math.max(0.5, currentDistance * 0.05); // Faster when far, slower when close

      // Zoom in or out
      const zoomAmount = e.deltaY > 0 ? zoomSpeed : -zoomSpeed;
      this.camera.position.add(forward.multiplyScalar(zoomAmount));

      // Soft limit - prevent getting too close to origin (but allow very close)
      const minDistance = 0.1;
      if (this.camera.position.length() < minDistance) {
        this.camera.position.normalize().multiplyScalar(minDistance);
      }
    });

    canvas.style.cursor = "grab";

    // Keyboard listeners for free-flight movement
    window.addEventListener("keydown", (e) => {
      this.keyState[e.code] = true;
    });
    window.addEventListener("keyup", (e) => {
      this.keyState[e.code] = false;
    });
  }

  // Smooth camera rotation with lerp and inertia
  updateSmoothRotation() {
    // Apply rotation inertia when not dragging
    if (!this.isMouseDown && (Math.abs(this.rotationVelocityX) > 0.00001 || Math.abs(this.rotationVelocityY) > 0.00001)) {
      this.targetRotationX += this.rotationVelocityX;
      this.targetRotationY += this.rotationVelocityY;
      
      // Dampen velocity
      this.rotationVelocityX *= this.rotationDamping;
      this.rotationVelocityY *= this.rotationDamping;
      
      // Clamp pitch
      this.targetRotationX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.targetRotationX));
    }
    
    // Smoothly interpolate current rotation toward target
    this.rotationX +=
      (this.targetRotationX - this.rotationX) * this.rotationSmoothing;
    this.rotationY +=
      (this.targetRotationY - this.rotationY) * this.rotationSmoothing;

    // Apply rotation to camera using Euler angles
    this.camera.rotation.order = "YXZ"; // Yaw-Pitch-Roll order
    this.camera.rotation.y = this.rotationY;
    this.camera.rotation.x = this.rotationX;
  }

  // Update keyboard movement (free-flight WASD controls with smooth acceleration)
  updateKeyboardControls(delta) {
    // Don't apply keyboard controls during navigation
    if (this.isNavigating) {
      this.currentVelocity.set(0, 0, 0);
      this.targetVelocity.set(0, 0, 0);
      return;
    }

    // Get camera direction vectors
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    const right = new THREE.Vector3()
      .crossVectors(forward, this.camera.up)
      .normalize();
    const up = new THREE.Vector3(0, 1, 0);

    // Calculate target velocity based on key inputs
    this.targetVelocity.set(0, 0, 0);
    const isSpacePressed = this.keyState["Space"];

    // Speed boost with Shift key (3x faster)
    const speedMultiplier =
      this.keyState["ShiftLeft"] || this.keyState["ShiftRight"] ? 3.0 : 1.0;
    const currentMoveSpeed = this.moveSpeed * speedMultiplier;

    // WASD movement with spacebar modifiers
    if (this.keyState["KeyW"]) {
      if (isSpacePressed) {
        // Space + W = Move UP (vertical)
        this.targetVelocity.add(up.clone().multiplyScalar(currentMoveSpeed));
      } else {
        // W alone = Move FORWARD
        this.targetVelocity.add(
          forward.clone().multiplyScalar(currentMoveSpeed)
        );
      }
    }

    if (this.keyState["KeyS"]) {
      if (isSpacePressed) {
        // Space + S = Move DOWN (vertical)
        this.targetVelocity.add(up.clone().multiplyScalar(-currentMoveSpeed));
      } else {
        // S alone = Move BACKWARD
        this.targetVelocity.add(
          forward.clone().multiplyScalar(-currentMoveSpeed)
        );
      }
    }

    // A/D for strafing left/right
    if (this.keyState["KeyA"]) {
      this.targetVelocity.add(right.clone().multiplyScalar(-currentMoveSpeed));
    }
    if (this.keyState["KeyD"]) {
      this.targetVelocity.add(right.clone().multiplyScalar(currentMoveSpeed));
    }

    // Q/E also work for vertical movement
    if (this.keyState["KeyQ"]) {
      this.targetVelocity.add(up.clone().multiplyScalar(-currentMoveSpeed));
    }
    if (this.keyState["KeyE"]) {
      this.targetVelocity.add(up.clone().multiplyScalar(currentMoveSpeed));
    }

    // Smooth acceleration/deceleration toward target velocity
    const targetSpeed = this.targetVelocity.length();
    const currentSpeed = this.currentVelocity.length();

    if (targetSpeed > 0) {
      // Accelerating - smoothly increase speed toward target
      const accelRate = this.acceleration * delta;
      this.currentVelocity.lerp(
        this.targetVelocity,
        Math.min(accelRate / this.moveSpeed, 1.0)
      );
    } else {
      // Decelerating - smoothly slow down with inertia
      const decelRate = this.deceleration * delta;
      const speedReduction = Math.min(decelRate, currentSpeed);
      if (currentSpeed > 0.01) {
        this.currentVelocity.multiplyScalar(
          (currentSpeed - speedReduction) / currentSpeed
        );
      } else {
        this.currentVelocity.set(0, 0, 0);
      }
    }

    // Apply velocity to camera position
    this.camera.position.add(
      this.currentVelocity.clone().multiplyScalar(delta)
    );
  }

  // Convert 3D position to celestial coordinates (RA/Dec)
  positionToEquatorial(position) {
    // Simplified conversion - treats XYZ as galactic-like coords
    // X = distance * cos(dec) * cos(ra)
    // Y = distance * sin(dec)
    // Z = distance * cos(dec) * sin(ra)

    const x = position.x;
    const y = position.y;
    const z = position.z;

    const distance = Math.sqrt(x * x + y * y + z * z);

    // Convert to RA/Dec (in degrees)
    let dec = (Math.asin(y / distance) * 180) / Math.PI;
    let ra = (Math.atan2(z, x) * 180) / Math.PI;

    // Normalize RA to 0-360
    if (ra < 0) ra += 360;

    // Keep dec in -90 to 90
    dec = Math.max(-90, Math.min(90, dec));

    return { ra, dec, distance };
  }

  // Convert a direction vector to celestial coordinates (RA/Dec)
  vectorToEquatorialDir(vector) {
    const dir = vector.clone().normalize();
    // Interpret dir.x, dir.y, dir.z like unit-sphere coordinates
    // dec = asin(y), ra = atan2(z, x)
    let dec = (Math.asin(dir.y) * 180) / Math.PI;
    let ra = (Math.atan2(dir.z, dir.x) * 180) / Math.PI;
    if (ra < 0) ra += 360;
    dec = Math.max(-90, Math.min(90, dec));
    return { ra, dec };
  }

  // Find nearest bright catalog star to given RA/Dec (degrees)
  findNearestBrightStarPosition(raDeg, decDeg) {
    if (!this.brightStarCatalog || this.brightStarCatalog.length === 0) {
      return null;
    }

    let bestStar = null;
    let bestScore = Infinity;

    const raRad = THREE.MathUtils.degToRad(raDeg);
    const decRad = THREE.MathUtils.degToRad(decDeg);
    const sinDec = Math.sin(decRad);
    const cosDec = Math.cos(decRad);

    for (const star of this.brightStarCatalog) {
      if (star.ra == null || star.dec == null) continue;
      const ra2 = THREE.MathUtils.degToRad(star.ra);
      const dec2 = THREE.MathUtils.degToRad(star.dec);
      const sinDec2 = Math.sin(dec2);
      const cosDec2 = Math.cos(dec2);

      // Angular separation (great-circle distance) using dot product
      const cosD =
        sinDec * sinDec2 +
        cosDec * cosDec2 * Math.cos(raRad - ra2);
      const d = Math.acos(Math.max(-1, Math.min(1, cosD))); // radians

      if (d < bestScore) {
        bestScore = d;
        bestStar = star;
      }
    }

    // If we found something reasonable (< ~5 degrees), use that star's 3D position
    if (bestStar && bestScore < THREE.MathUtils.degToRad(5)) {
      return bestStar.pos ? bestStar.pos.clone() : new THREE.Vector3(bestStar.x, bestStar.y, bestStar.z);
    }

    return null;
  }

  // Convert celestial coordinates back to 3D position
  equatorialToPosition(ra, dec, distance) {
    // Convert degrees to radians
    const raRad = (ra * Math.PI) / 180;
    const decRad = (dec * Math.PI) / 180;

    // Convert to Cartesian
    const x = distance * Math.cos(decRad) * Math.cos(raRad);
    const y = distance * Math.sin(decRad);
    const z = distance * Math.cos(decRad) * Math.sin(raRad);

    return new THREE.Vector3(x, y, z);
  }

  // Load constellation data
  async loadConstellations() {
    try {
      // The viewer is served from /viewer/, so use absolute path to /data/
      console.log("🔭 Loading constellation data...");
      let response = await fetch("/data/constellations.json");
      
      if (!response.ok) {
        // Fallback for local file:// access
        response = await fetch("../data/constellations.json");
      }
      if (!response.ok) throw new Error(`Constellation data not found (status: ${response.status})`);
      
      const data = await response.json();
      this.constellations = data.constellations || [];
      this.brightStars = data.brightStars || [];
      console.log(`✅ Loaded ${this.constellations.length} constellations`);

      // Populate constellation dropdown in HUD (if present)
      this.populateConstellationDropdown();
    } catch (error) {
      console.warn("⚠️ Could not load constellation data:", error.message);
      // Not critical - continue without constellations
    }
  }

  // Populate the HUD dropdown with available constellations
  populateConstellationDropdown() {
    const select = document.getElementById("constellationSelect");
    if (!select || !this.constellations || !this.constellations.length) return;

    // Reset options with a placeholder
    select.innerHTML = '<option value="">Select constellation…</option>';

    const names = this.constellations
      .map((c) => c.name)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));

    for (const name of names) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      select.appendChild(option);
    }
  }

  // Create constellation line overlays
  createConstellationLines() {
    // Remove old lines if any
    if (this.constellationLines) {
      this.scene.remove(this.constellationLines);
      this.constellationLines.geometry.dispose();
      this.constellationLines.material.dispose();
    }
    if (!this.constellations || this.constellations.length === 0) {
      this.constellationLines = null;
      this.constellationsWorldSpace = false;
      return;
    }

    const linePositions = [];
    const haveBrightCatalog =
      this.brightStarCatalog && this.brightStarCatalog.length > 0;

    if (haveBrightCatalog) {
      // WORLD-SPACE MODE: anchor line endpoints to real bright stars
      for (const constellation of this.constellations) {
        if (!constellation.lines) continue;
        for (const segment of constellation.lines) {
          if (!Array.isArray(segment) || segment.length < 4) continue;
          const [ra1, dec1, ra2, dec2] = segment;

          const pos1 = this.findNearestBrightStarPosition(ra1, dec1);
          const pos2 = this.findNearestBrightStarPosition(ra2, dec2);
          if (!pos1 || !pos2) continue;

          linePositions.push(pos1.x, pos1.y, pos1.z);
          linePositions.push(pos2.x, pos2.y, pos2.z);
        }
      }

      // If for some reason we couldn't anchor anything, fall back to overlay
      if (linePositions.length === 0) {
        console.warn(
          "⚠️ No world-space constellation segments could be anchored; falling back to overlay sphere."
        );
      } else {
        this.constellationsWorldSpace = true;
      }
    }

    // Fallback: draw on a celestial sphere around the camera (overlay mode)
    if (linePositions.length === 0) {
      const sphereRadius = 800;
      for (const constellation of this.constellations) {
        if (!constellation.lines) continue;
        for (const segment of constellation.lines) {
          if (!Array.isArray(segment) || segment.length < 4) continue;
          const [ra1, dec1, ra2, dec2] = segment;

          const pos1 = this.equatorialToPosition(ra1, dec1, sphereRadius);
          const pos2 = this.equatorialToPosition(ra2, dec2, sphereRadius);

          linePositions.push(pos1.x, pos1.y, pos1.z);
          linePositions.push(pos2.x, pos2.y, pos2.z);
        }
      }
      this.constellationsWorldSpace = false;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(linePositions, 3)
    );

    // Brighter, more visible lines
    const material = new THREE.LineBasicMaterial({
      color: this.constellationBaseColor.clone(),
      transparent: true,
      opacity: this.constellationBaseOpacity,
      depthTest: false, // Always render on top
      depthWrite: false,
    });

    this.constellationMaterial = material;
    this.constellationLines = new THREE.LineSegments(geometry, material);
    this.scene.add(this.constellationLines);
    this.constellationLines.visible = this.showConstellations;

    console.log(
      `✨ Created constellation lines for ${this.constellations.length} constellations (worldSpace=${this.constellationsWorldSpace})`
    );
  }

  // Look toward a constellation (points camera in that direction)
  lookAtConstellation(name) {
    const constellation = this.constellations.find((c) =>
      c.name.toLowerCase() === name.toLowerCase()
    );

    if (!constellation || !constellation.lines || !constellation.lines.length) {
      console.warn(`Constellation "${name}" not found`);
      return;
    }

    // Calculate center of constellation from all segment endpoints
    let totalRA = 0,
      totalDec = 0,
      count = 0;
    for (const segment of constellation.lines) {
      if (!Array.isArray(segment) || segment.length < 4) continue;
      const [ra1, dec1, ra2, dec2] = segment;
      totalRA += ra1 + ra2;
      totalDec += dec1 + dec2;
      count += 2;
    }

    if (!count) {
      console.warn(`Constellation "${name}" has no valid segments`);
      return;
    }

    const centerRA = totalRA / count;
    const centerDec = totalDec / count;

    // Convert to look direction (at distance 100 from camera)
    const lookTarget = this.equatorialToPosition(centerRA, centerDec, 100);
    lookTarget.add(this.camera.position);

    // Smoothly look toward constellation
    this.camera.lookAt(lookTarget);

    // Update rotation targets
    this.targetRotationX = this.camera.rotation.x;
    this.targetRotationY = this.camera.rotation.y;

    console.log(
      `👀 Looking at ${name} (RA: ${centerRA.toFixed(1)}°, Dec: ${centerDec.toFixed(1)}°)`
    );
    this.updateStatus(`Looking at ${name}`);
  }

  // Smoothly fly the camera to a constellation (Stellarium-style jump)
  navigateToConstellation(name) {
    if (!this.constellations || !this.constellations.length) {
      console.warn("No constellations loaded");
      return;
    }

    const constellation = this.constellations.find(
      (c) => c.name && c.name.toLowerCase() === name.toLowerCase()
    );
    if (!constellation || !constellation.lines || !constellation.lines.length) {
      console.warn(`Constellation "${name}" not found`);
      return;
    }

    // Prefer a true 3D centroid built from anchored bright stars
    let centerPos = null;
    if (this.brightStarCatalog && this.brightStarCatalog.length > 0) {
      const acc = new THREE.Vector3();
      let count = 0;
      for (const segment of constellation.lines) {
        if (!Array.isArray(segment) || segment.length < 4) continue;
        const [ra1, dec1, ra2, dec2] = segment;
        const p1 = this.findNearestBrightStarPosition(ra1, dec1);
        const p2 = this.findNearestBrightStarPosition(ra2, dec2);
        if (p1) {
          acc.add(p1);
          count++;
        }
        if (p2) {
          acc.add(p2);
          count++;
        }
      }
      if (count > 0) {
        acc.multiplyScalar(1 / count);
        centerPos = acc;
      }
    }

    // Fallback: use RA/Dec center at a fixed distance shell
    if (!centerPos) {
      let totalRA = 0;
      let totalDec = 0;
      let count = 0;
      for (const segment of constellation.lines) {
        if (!Array.isArray(segment) || segment.length < 4) continue;
        const [ra1, dec1, ra2, dec2] = segment;
        totalRA += ra1 + ra2;
        totalDec += dec1 + dec2;
        count += 2;
      }
      if (!count) {
        console.warn(`Constellation "${name}" has no valid segments`);
        return;
      }
      const centerRA = totalRA / count;
      const centerDec = totalDec / count;
      // Place centroid on a shell well inside the bright-star field
      const shellDistance = 400;
      centerPos = this.equatorialToPosition(centerRA, centerDec, shellDistance);
    }

    // Reuse star navigation system with a synthetic star at the centroid
    const pseudoStar = { x: centerPos.x, y: centerPos.y, z: centerPos.z };
    this.navigateToStar(pseudoStar);
    this.updateStatus(`Jumping to ${constellation.name}`);
  }

  // Load stars visible in current view
  async loadStarsInView() {
    if (this.isLoadingData) {
      console.log("⏳ Already loading data...");
      return;
    }

    // Check if we need to reload based on camera movement
    const currentPos = this.camera.position;
    const distMoved = currentPos.distanceTo(this.lastLoadPosition);

    if (distMoved < this.loadRadius && this.galaxyData.length > 0) {
      // console.log(`📍 Camera moved ${distMoved.toFixed(0)} units (threshold: ${this.loadRadius})`);
      return; // Don't reload if camera hasn't moved far
    }

    this.isLoadingData = true;
    this.updateStatus("Loading stars from Gaia DR3...");

    try {
      // Use camera look direction to select sky region
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      const { ra, dec } = this.vectorToEquatorialDir(forward);

      // Calculate viewing radius (larger radius = more stars)
      const radius = 15.0; // degrees of sky to query
      const limit = 5000; // max stars per query

      console.log(
        `🌍 Querying Gaia DR3: RA=${ra.toFixed(2)}°, Dec=${dec.toFixed(
          2
        )}°, radius=${radius}°`
      );

      // Query backend API
      const url = `${this.apiUrl}/api/stars/region?ra=${ra}&dec=${dec}&radius=${radius}&limit=${limit}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data = await response.json();

      console.log(
        `✅ Loaded ${
          data.count
        } stars from Gaia DR3 (${data.query_time_ms.toFixed(0)}ms, cached: ${
          data.cached
        })`
      );

      // Convert API data to our format
      this.galaxyData = this.convertApiStarsToGalaxyData(data.stars, {
        ra,
        dec,
      });
      this.loadedStarCount = data.count;
      this.currentRegion = { ra, dec, radius };
      this.lastLoadPosition.copy(this.camera.position);
      this.lastLoadDirection.copy(forward);

      // Update the visualization
      this.createGalaxyPoints();

      this.updateStatus(
        `Viewing ${this.loadedStarCount} stars from Gaia DR3 (planetarium mode)`
      );
    } catch (error) {
      console.error("❌ Failed to load live data:", error);
      this.updateStatus("Failed to load live data - using fallback");

      // Fallback to test data if API fails
      await this.loadFallbackData();
    } finally {
      this.isLoadingData = false;
    }
  }

  // Convert API star data to internal format
  convertApiStarsToGalaxyData(apiStars, centerCoords) {
    const stars = [];

    // More accurate color mapping:
    // 1) Use famous star temperature if known
    // 2) Use API-provided RGB if present
    // 3) Use API temperature if present
    // 4) Derive temperature from BP-RP then convert to sRGB
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const kelvinToRgb = (kelvin) => {
      // Tanner Helland approximation (Kelvin -> sRGB)
      const t = kelvin / 100.0;
      let r, g, b;
      if (t <= 66) r = 255; else r = 329.698727446 * Math.pow(t - 60.0, -0.1332047592);
      if (t <= 66) g = 99.4708025861 * Math.log(Math.max(1.0, t)) - 161.1195681661; else g = 288.1221695283 * Math.pow(t - 60.0, -0.0755148492);
      if (t >= 66) b = 255; else if (t <= 19) b = 0; else b = 138.5177312231 * Math.log(t - 10.0) - 305.0447927307;
      return [clamp01(Math.round(Math.max(0, Math.min(255, r))) / 255),
              clamp01(Math.round(Math.max(0, Math.min(255, g))) / 255),
              clamp01(Math.round(Math.max(0, Math.min(255, b))) / 255)];
    };
    const bpToKelvin = (bp) => {
      // Piecewise interpolation through spectral anchors (approximate)
      const x = Math.max(-0.3, Math.min(3.0, bp ?? 0.0));
      const lerp = (a,b,t)=>a+(b-a)*t; const itp=(x,x0,x1,y0,y1)=>x<=x0?y0:x>=x1?y1:lerp(y0,y1,(x-x0)/(x1-x0));
      if (x < -0.1) return itp(x,-0.3,-0.1,25000,15000);
      if (x < 0.0)  return itp(x,-0.1, 0.0,15000, 9600);
      if (x < 0.3)  return itp(x, 0.0, 0.3, 9600, 7400);
      if (x < 0.65) return itp(x, 0.3, 0.65,7400, 5778);
      if (x < 1.0)  return itp(x,0.65, 1.0,5778, 5000);
      if (x < 1.5)  return itp(x, 1.0, 1.5,5000, 4000);
      if (x < 2.0)  return itp(x, 1.5, 2.0,4000, 3500);
      return itp(x, 2.0, 3.0,3500, 3000);
    };

    for (const star of apiStars) {
      // TRUE 3D MODE: Use REAL distances from parallax
      // parallax in milliarcseconds -> distance in parsecs = 1000 / parallax
      let distance;
      if (star.parallax && star.parallax > 0) {
        distance = 1000.0 / star.parallax; // Convert parallax to parsecs
        // Cap extreme distances for rendering
        distance = Math.min(distance, 10000); // Max 10,000 parsecs
      } else if (star.distance_pc > 0) {
        distance = star.distance_pc;
      } else {
        // No parallax data - use magnitude-based estimate
        // Rough estimate: distance increases exponentially with magnitude
        const mag = Number.isFinite(star.magnitude) ? star.magnitude : 10.0;
        distance = Math.pow(10, (mag - 5) / 5 + 1); // Distance modulus approximation
        distance = Math.min(distance, 10000);
      }

      const pos = this.equatorialToPosition(star.ra, star.dec, distance);

      // Determine color with priority overrides
      let color;
      // Famous star override by source_id (tempK)
      const fs = this.famousStars && star.source_id ? this.famousStars[star.source_id] : null;
      if (fs && fs.tempK) {
        color = kelvinToRgb(fs.tempK);
      } else if (star.r != null && star.g != null && star.b != null) {
        // Backend-provided RGB
        color = [clamp01(star.r), clamp01(star.g), clamp01(star.b)];
      } else if (star.temperature != null && !isNaN(star.temperature)) {
        color = kelvinToRgb(star.temperature);
      } else if (star.color_bp_rp != null) {
        const k = bpToKelvin(star.color_bp_rp);
        color = kelvinToRgb(k);
      } else {
        // Neutral fallback (slight blue-white like Vega)
        color = kelvinToRgb(9600);
      }

      stars.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        pos: pos.clone(), // Store Vector3 for distance calculations
        r: color[0],
        g: color[1],
        b: color[2],
        magnitude: Number.isFinite(star.magnitude) ? star.magnitude : 10.0,
        distance: distance,
        distance_ly: distance * 3.26156,
        // Store ALL original data for search/info panel
        source_id: star.source_id,
        ra: star.ra,
        dec: star.dec,
        parallax_mas: star.parallax,
        pmra_mas_yr: star.pm_ra,
        pmdec_mas_yr: star.pm_dec,
        phot_g_mean_mag: star.magnitude,
        bp_rp: star.color_bp_rp,
      });
    }

    return stars;
  }

  // Fallback data if API is unavailable
  async loadFallbackData() {
    try {
      const response = await fetch("/data/milky_way_stars.csv");
      const csvText = await response.text();
      this.galaxyData = this.parseCSV(csvText);
      console.log(
        `✅ Loaded ${this.galaxyData.length} stars from CSV fallback`
      );
      this.createGalaxyPoints();
    } catch (error) {
      console.log("Using generated test data...");
      this.createTestData();
      this.createGalaxyPoints();
    }
  }

  async loadGalaxyData() {
    // Legacy function - now handled by loadStarsInView
    await this.loadStarsInView();
  }

  parseCSV(csvText) {
    const lines = csvText.split("\n");
    const galaxies = [];

    const spectralColors = {
      O: [0.2, 0.4, 1.0],
      B: [0.4, 0.7, 1.0],
      A: [1.0, 1.0, 1.0],
      F: [1.0, 1.0, 0.8],
      G: [1.0, 1.0, 0.6],
      K: [1.0, 0.8, 0.4],
      M: [1.0, 0.6, 0.3],
    };

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const values = line.split(",");
      if (values.length >= 5) {
        const spectralType = values[4].trim().toUpperCase();
        const color = spectralColors[spectralType] || [1.0, 1.0, 1.0];
        const scaleFactor = 0.5;

        galaxies.push({
          x: parseFloat(values[0]) * scaleFactor,
          y: parseFloat(values[1]) * scaleFactor,
          z: parseFloat(values[2]) * scaleFactor,
          r: color[0],
          g: color[1],
          b: color[2],
          magnitude: parseFloat(values[3]) || 15.0,
        });
      }
    }
    return galaxies;
  }

  createTestData() {
    this.galaxyData = [];
    for (let i = 0; i < 5000; i++) {
      this.galaxyData.push({
        x: (Math.random() - 0.5) * 1000,
        y: (Math.random() - 0.5) * 1000,
        z: (Math.random() - 0.5) * 1000,
        r: Math.random(),
        g: Math.random(),
        b: Math.random(),
        magnitude: 10 + Math.random() * 10,
      });
    }
  }

  createGalaxyPoints() {
    // Remove previous points to avoid accumulating cones
    if (this.points) {
      this.scene.remove(this.points);
      if (this.points.geometry) this.points.geometry.dispose();
      this.points = null;
    }
    this.nearestStar = null;
    this.nearestStarDistance = Infinity;
    this.lastNearestStarUpdate = 0;

    const count = this.galaxyData.length;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const galaxy = this.galaxyData[i];
      const i3 = i * 3;

      positions[i3] = galaxy.x;
      positions[i3 + 1] = galaxy.y;
      positions[i3 + 2] = galaxy.z;

      colors[i3] = galaxy.r;
      colors[i3 + 1] = galaxy.g;
      colors[i3 + 2] = galaxy.b;

      // Size based on magnitude - Base size for distance scaling
      const mag = galaxy.magnitude || 15.0;
      let baseSize;
      if (mag < 2) {
        // Super bright stars (Sirius, Canopus, etc.) - HUGE with dramatic glow
        baseSize = 15.0 + (2 - mag) * 5.0; // 15-25 size
      } else if (mag < 3) {
        // Very bright stars - large and prominent
        baseSize = 10.0 + (3 - mag) * 5.0; // 10-15 size
      } else if (mag < 4) {
        // Bright stars - clearly visible
        baseSize = 6.0 + (4 - mag) * 4.0; // 6-10 size
      } else if (mag < 5) {
        // Medium-bright stars
        baseSize = 3.0 + (5 - mag) * 3.0; // 3-6 size
      } else if (mag < 6) {
        // Faint but visible stars
        baseSize = 1.5 + (6 - mag) * 1.5; // 1.5-3 size
      } else {
        // Very faint background stars
        baseSize = 0.5 + Math.max(0, (7 - mag) * 1.0); // 0.5-1.5 size
      }

      // Apply distance-based scaling (natural perspective culling)
      const distance = Math.sqrt(
        galaxy.x * galaxy.x + galaxy.y * galaxy.y + galaxy.z * galaxy.z
      );
      const distanceScale = Math.max(0.1, 1.0 - distance / 1000.0); // Fade with distance
      sizes[i] = baseSize * distanceScale;
    }

    // Generate random twinkle phases for each star
    const twinkles = new Float32Array(this.galaxyData.length);
    for (let i = 0; i < this.galaxyData.length; i++) {
      twinkles[i] = Math.random(); // Random phase 0-1
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("twinkle", new THREE.BufferAttribute(twinkles, 1));

    // Create circular star texture
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    // Keep a bright core while limiting the halo that builds up in dense fields.
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(0.05, "rgba(255,255,255,0.72)");
    gradient.addColorStop(0.12, "rgba(255,255,255,0.32)");
    gradient.addColorStop(0.25, "rgba(255,255,255,0.08)");
    gradient.addColorStop(0.5, "rgba(255,255,255,0.015)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);

    const texture = new THREE.CanvasTexture(canvas);

    const material = new THREE.ShaderMaterial({
      uniforms: {
        pointTexture: { value: texture },
        time: { value: 0.0 },
        starSizeScale: { value: this.settings.starSizeScale },
        intensity: { value: this.settings.intensity },
      },
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        attribute float twinkle;
        varying vec3 vColor;
        varying float vBrightness;
        varying float vDistance;
        uniform float time;
        uniform float starSizeScale;
        
        void main() {
          vColor = color;
          vBrightness = size / 20.0;
          
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vDistance = length(position); // Distance from camera for fog
          
          float twinkleAmount = 0.08;
          float pulse = sin(time * 1.5 + twinkle * 6.28) * 0.5 + 0.5;
          float sizeMultiplier = 1.0 + (pulse * twinkleAmount);

          gl_PointSize = clamp(size * sizeMultiplier * starSizeScale * (300.0 / -mvPosition.z), 1.0, 32.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D pointTexture;
        uniform float intensity;
        varying vec3 vColor;
        varying float vBrightness;
        varying float vDistance;
        
        void main() {
          vec4 tex = texture2D(pointTexture, gl_PointCoord);
          
          // Distance fog for better depth perception (200-600pc range)
          float fogStart = 200.0;
          float fogEnd = 600.0;
          float fogFactor = clamp((fogEnd - vDistance) / (fogEnd - fogStart), 0.0, 1.0);
          
          // Fine-tuned color saturation (richer colors)
          vec3 luminance = vec3(0.299, 0.587, 0.114);
          float lum = dot(vColor, luminance);
          vec3 saturatedColor = mix(vec3(lum), vColor, 1.5);
          
          vec3 boostedColor = saturatedColor * (0.9 + vBrightness * 0.25) * intensity;
          
          // Apply distance fog with dark blue tint
          vec3 fogColor = vec3(0.0, 0.0, 0.02);
          vec3 finalColor = mix(fogColor, boostedColor, fogFactor);
          
          gl_FragColor = vec4(finalColor, fogFactor * 0.65) * tex;
        }
      `,
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false,
      transparent: true,
    });

    this.points = new THREE.Points(geometry, material);
    this.scene.add(this.points);

    // Store material reference for animation
    this.starMaterial = material;

    // Ensure plane overlay matches the current frame
    this.updatePlaneOverlay();
  }

  animate() {
    // Calculate time delta
    const now = performance.now();
    const delta = (now - this.lastTime) / 1000;
    this.lastTime = now;

    // Update twinkling animation
    if (this.starMaterial && this.starMaterial.uniforms) {
      if (this.starMaterial.uniforms.time) {
        this.starMaterial.uniforms.time.value = now / 1000.0; // Time in seconds
      }
      if (this.starMaterial.uniforms.starSizeScale) {
        this.starMaterial.uniforms.starSizeScale.value = this.settings.starSizeScale;
      }
      if (this.starMaterial.uniforms.intensity) {
        this.starMaterial.uniforms.intensity.value = this.settings.intensity;
      }
    }

    // Keep constellation lines centered on camera in overlay mode;
    // in world-space mode they sit fixed among the stars.
    if (this.constellationLines) {
      if (!this.constellationsWorldSpace) {
        this.constellationLines.position.copy(this.camera.position);
      } else {
        this.constellationLines.position.set(0, 0, 0);
      }

      // Handle brightness + color flash when toggled on
      if (this.constellationMaterial) {
        if (this.showConstellations && this.constellationFlashTime) {
          const elapsed = now - this.constellationFlashTime;
          const t = Math.min(elapsed / this.constellationFlashDuration, 1);

          // Ease-out opacity: start very bright, fade back to base
          const extra = (1 - t) * 1.0; // up to +1.0 opacity boost
          this.constellationMaterial.opacity =
            this.constellationBaseOpacity + extra;

          // Color flash: start white, fade back to cyan
          this.constellationMaterial.color.lerpColors(
            this.constellationFlashColor,
            this.constellationBaseColor,
            t
          );

          if (t >= 1) {
            // Flash finished
            this.constellationFlashTime = 0;
            this.constellationMaterial.opacity = this.constellationBaseOpacity;
            this.constellationMaterial.color.copy(this.constellationBaseColor);
          }
        } else {
          // Ensure state is sane when flash not active
          this.constellationMaterial.opacity = this.showConstellations
            ? this.constellationBaseOpacity
            : 0.0;
          this.constellationMaterial.color.copy(this.constellationBaseColor);
        }
      }
    }

    // Advance simulated time for motion when enabled
    if (this.timeWarpEnabled && this.catalogLoaded) {
      this.elapsedSimYears += this.timeWarpSpeedYearsPerSecond * delta;
      this.applyProperMotionToStars(this.elapsedSimYears);
    }

    // Parallax walkthrough: auto-move camera forward along a fixed direction
    if (this.parallaxModeEnabled && !this.isNavigating) {
      // Ensure direction is normalized
      const dir = this.parallaxDirection.clone().normalize();
      const speed =
        this.parallaxSpeedBase * this.parallaxSpeedMultiplier * this.settings.speedMultiplier;
      this.camera.position.addScaledVector(dir, speed * delta);
    }

    // VIDEO GAME STYLE: Update navigation FIRST
    this.updateNavigation(delta);

    // Update smooth camera rotation
    this.updateSmoothRotation();

    // Update keyboard controls ONLY if not navigating
    if (!this.isNavigating) {
      this.updateKeyboardControls(delta);
    }

    // Update HUD data
    this.updateHUD(delta);

    // Update star labels (every frame for smooth tracking)
    this.updateStarLabels();

    // Render
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this.animate());
  }

  updateHUD(delta) {
    // Calculate FPS
    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsTime >= 1000) {
      this.fps = this.frameCount;
      this.frameCount = 0;
      this.lastFpsTime = now;
    }

    // Calculate velocity (parsecs per second)
    const currentPos = this.camera.position.clone();
    const distance = currentPos.distanceTo(this.lastCameraPosition);
    this.velocity = distance / delta;
    this.lastCameraPosition.copy(currentPos);

    // Refresh the nearest-star readout less often than the render loop.
    if (now - this.lastNearestStarUpdate >= 500) {
      let nearestDistanceSquared = Infinity;
      this.nearestStar = null;

      for (const star of this.galaxyData) {
        if (star.pos) {
          const dx = currentPos.x - star.pos.x;
          const dy = currentPos.y - star.pos.y;
          const dz = currentPos.z - star.pos.z;
          const distanceSquared = dx * dx + dy * dy + dz * dz;
          if (distanceSquared < nearestDistanceSquared) {
            nearestDistanceSquared = distanceSquared;
            this.nearestStar = star;
          }
        }
      }
      this.nearestStarDistance = Math.sqrt(nearestDistanceSquared);
      this.lastNearestStarUpdate = now;
    }

    // Update HUD elements
    const positionEl = document.getElementById("redshift");
    if (positionEl) {
      positionEl.textContent = `${currentPos.x.toFixed(
        1
      )}, ${currentPos.y.toFixed(1)}, ${currentPos.z.toFixed(1)}`;
    }

    const fpsEl = document.getElementById("magnitude");
    if (fpsEl) {
      fpsEl.textContent = `${this.fps} • ${this.velocity.toFixed(0)} pc/s`;
    }

    const countEl = document.getElementById("galaxyCount");
    if (countEl) {
      if (this.nearestStar && this.nearestStarDistance < 1000) {
        // Check if it's a famous star
        let starName;
        const starInfo = this.famousStars
          ? this.famousStars[this.nearestStar.source_id]
          : null;
        if (starInfo) {
          starName = `✨ ${starInfo.name}`;
        } else {
          starName = this.nearestStar.source_id
            ? `Gaia ${this.nearestStar.source_id.toString().slice(-6)}`
            : "Unknown";
        }
        const mag = this.nearestStar.magnitude
          ? this.nearestStar.magnitude.toFixed(1)
          : "?";
        const text = `${
          this.loadedStarCount
        } • Nearest: ${starName} (${this.nearestStarDistance.toFixed(1)}pc, mag ${mag})`;
        if (countEl.textContent !== text) countEl.textContent = text;
      } else {
        const text = this.loadedStarCount.toString();
        if (countEl.textContent !== text) countEl.textContent = text;
      }
    }
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ======== Frame switching & plane overlay ========
  setFrame(frame) {
    const valid = ['EQ','EP','GAL'];
    if (!valid.includes(frame)) return;
    this.currentFrame = frame;
    this.updatePlaneOverlay();
    this.alignCameraToCurrentFrame();
    this.updateFrameButtonStates();
  }
  
  updateFrameButtonStates() {
    const btns = { EQ: 'viewEq', EP: 'viewEp', GAL: 'viewGal' };
    Object.entries(btns).forEach(([frame, id]) => {
      const btn = document.getElementById(id);
      if (btn) {
        if (frame === this.currentFrame) {
          btn.classList.add('frame-btn-active');
        } else {
          btn.classList.remove('frame-btn-active');
        }
      }
    });
  }

  updatePlaneOverlay() {
    if (!this.scene) return;
    if (this.planeOverlay) {
      this.scene.remove(this.planeOverlay);
      this.planeOverlay.geometry?.dispose?.();
      this.planeOverlay.material?.dispose?.();
      this.planeOverlay = null;
    }

    const radius = 1000; // match constellation sphere
    const segments = 256;
    const positions = new Float32Array((segments) * 3);
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      positions[i*3+0] = Math.cos(t) * radius;
      positions[i*3+1] = 0;
      positions[i*3+2] = Math.sin(t) * radius;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const color = this.currentFrame === 'EQ' ? 0x64b5f6 : (this.currentFrame === 'EP' ? 0xffd54f : 0xba68c8);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false });
    const ring = new THREE.LineLoop(geom, mat);

    // Rotate ring so its normal aligns with the frame normal
    const normal = this.getFrameNormal(this.currentFrame);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), normal);
    ring.quaternion.copy(q);

    this.planeOverlay = ring;
    this.scene.add(this.planeOverlay);
  }

  getFrameNormal(frame) {
    if (frame === 'EQ') {
      return new THREE.Vector3(0,1,0); // Equatorial plane: y=0
    }
    if (frame === 'EP') {
      const ob = THREE.MathUtils.degToRad(23.439281); // obliquity
      const n = new THREE.Vector3(0,1,0);
      // rotate equatorial normal around X axis by -obliquity to get ecliptic normal
      return n.applyAxisAngle(new THREE.Vector3(1,0,0), -ob);
    }
    // GALACTIC: North galactic pole (ICRS) RA=192.85948°, Dec=27.12825°
    const ra = THREE.MathUtils.degToRad(192.85948);
    const dec = THREE.MathUtils.degToRad(27.12825);
    const x = Math.cos(dec) * Math.cos(ra);
    const y = Math.sin(dec);
    const z = Math.cos(dec) * Math.sin(ra);
    return new THREE.Vector3(x,y,z).normalize();
  }

  alignCameraToCurrentFrame() {
    // Keep position; only reorient to have the plane as the reference "level"
    const up = this.getFrameNormal(this.currentFrame);
    const baseForward = new THREE.Vector3(1,0,0);
    // Project base forward onto plane
    const forward = baseForward.clone().sub(up.clone().multiplyScalar(baseForward.dot(up)));
    if (forward.lengthSq() < 1e-6) {
      forward.set(0,0,1).sub(up.clone().multiplyScalar(up.z));
    }
    forward.normalize();

    this.camera.up.copy(up);
    const target = this.camera.position.clone().add(forward);
    this.camera.lookAt(target);

    // Sync smoothed rotation targets
    this.targetRotationX = this.camera.rotation.x;
    this.targetRotationY = this.camera.rotation.y;
  }

  updateStatus(message) {
    const statusElement = document.getElementById("status");
    if (statusElement) {
      statusElement.textContent = message;
    }
    console.log(message);
  }

  // Reset camera and motion state to a safe, known-good default
  resetCamera() {
    // Stop any ongoing navigation / inertia
    this.isNavigating = false;
    this.navigationTarget = null;
    if (this.currentVelocity) this.currentVelocity.set(0, 0, 0);
    if (this.targetVelocity) this.targetVelocity.set(0, 0, 0);

    // Reset position & orientation back to curated starting vantage point
    this.camera.position.set(-1407.2, 13.6, 36.0);
    this.camera.rotation.set(0, 0, 0);
    this.camera.lookAt(0, 0, 0);

    // Sync all rotation state used by smooth controls
    this.rotationX = this.camera.rotation.x;
    this.rotationY = this.camera.rotation.y;
    this.targetRotationX = this.rotationX;
    this.targetRotationY = this.rotationY;

    // Reset HUD tracking for velocity calculations
    if (this.lastCameraPosition) {
      this.lastCameraPosition.copy(this.camera.position);
    }

    this.updateStatus("Camera reset to starting view");
    console.log(
      `🏠 Camera reset: pos=(${this.camera.position.x.toFixed(1)}, ${this.camera.position.y.toFixed(1)}, ${this.camera.position.z.toFixed(1)})`
    );
  }

  // Recompute star positions for a given simulated time based on proper motion
  applyProperMotionToStars(simYears) {
    if (!this.galaxyData || !this.galaxyData.length || !this.points) return;

    const posAttr = this.points.geometry.getAttribute("position");
    if (!posAttr) return;
    const array = posAttr.array;

    for (let i = 0; i < this.galaxyData.length; i++) {
      const star = this.galaxyData[i];
      if (star.ra == null || star.dec == null) continue;

      const pmra = star.pmra_mas_yr || 0;   // mas/yr
      const pmdec = star.pmdec_mas_yr || 0; // mas/yr

      // Convert proper motion from mas/yr to degrees over simYears
      const draDeg = (pmra * simYears) / (1000.0 * 3600.0);
      const ddecDeg = (pmdec * simYears) / (1000.0 * 3600.0);

      const newRa = star.ra + draDeg;
      const newDec = star.dec + ddecDeg;
      const distance = star.distance || 1000;
      const pos = this.equatorialToPosition(newRa, newDec, distance);

      const idx = i * 3;
      array[idx] = pos.x;
      array[idx + 1] = pos.y;
      array[idx + 2] = pos.z;
    }

    posAttr.needsUpdate = true;
  }

  // Compute a point the camera is currently looking at (in front of it)
  getCameraLookTarget(distance = 200) {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return this.camera.position.clone().add(dir.multiplyScalar(distance));
  }

  // Save current camera view into a slot (0-2)
  saveView(slotIndex) {
    if (slotIndex < 0 || slotIndex >= this.savedViews.length) return;
    const position = this.camera.position.clone();
    const target = this.getCameraLookTarget();
    const fov = this.camera.fov;
    this.savedViews[slotIndex] = { position, target, fov };
    this.updateStatus(`Saved view ${slotIndex + 1}`);
    console.log(`💾 Saved view ${slotIndex + 1}:`, this.savedViews[slotIndex]);
  }

  // Smoothly fly back to a saved view slot
  loadView(slotIndex) {
    if (slotIndex < 0 || slotIndex >= this.savedViews.length) return;
    const view = this.savedViews[slotIndex];
    if (!view) {
      this.updateStatus(`No view saved in slot ${slotIndex + 1}`);
      return;
    }

    // Restore FOV immediately
    this.camera.fov = view.fov;
    this.camera.updateProjectionMatrix();

    // Use navigation system to fly to saved position
    this.navigationTarget = {
      position: view.position.clone(),
      lookAt: view.target.clone(),
    };
    this.isNavigating = true;
    if (this.currentVelocity) this.currentVelocity.set(0, 0, 0);
    if (this.targetVelocity) this.targetVelocity.set(0, 0, 0);

    this.updateStatus(`Returning to view ${slotIndex + 1}`);
    console.log(`📍 Loading view ${slotIndex + 1}`, view);
  }

  toggleConstellations() {
    this.showConstellations = !this.showConstellations;
    if (this.constellationLines) {
      this.constellationLines.visible = this.showConstellations;
    }
    const btn = document.getElementById("toggleConstellations");
    if (btn) {
      btn.classList.toggle('active', this.showConstellations);
      const textSpan = btn.querySelector('.btn-text');
      if (textSpan) {
        textSpan.textContent = this.showConstellations ? 'Hide Lines' : 'Constellations';
      }
    }

    // When turning ON, trigger a short brightness flash so lines are obvious
    if (this.showConstellations && this.constellationMaterial) {
      this.constellationFlashTime = performance.now();
      this.constellationMaterial.opacity = 1.0; // start bright
    }
    console.log(
      `Constellations ${this.showConstellations ? "visible" : "hidden"}`
    );
  }

  toggleStarLabels() {
    this.showStarLabels = !this.showStarLabels;
    const btn = document.getElementById("toggleStarLabels");
    if (btn) {
      btn.classList.toggle('active', this.showStarLabels);
      const textSpan = btn.querySelector('.btn-text');
      if (textSpan) {
        textSpan.textContent = this.showStarLabels ? 'Hide Names' : 'Star Names';
      }
    }

    // Only clear labels if BOTH star labels AND solar system labels are disabled
    if (
      !this.showStarLabels &&
      !this.showSolarSystemLabels &&
      this.labelContainer
    ) {
      this.labelContainer.innerHTML = "";
    }

    console.log(`Star labels ${this.showStarLabels ? "visible" : "hidden"}`);
  }

  // Search stars by name or Gaia ID
  searchStars(query) {
    if (!query || query.length < 2) return [];
    
    const queryLower = query.toLowerCase();
    const matches = [];
    
    console.log(`🔍 Searching for: "${query}"`);
    
    // Search through galaxy data
    for (let i = 0; i < this.galaxyData.length; i++) {
      const star = this.galaxyData[i];
      
      // Check famous star names
      let starName = null;
      let score = 0;
      
      if (this.famousStars && star.source_id && this.famousStars[star.source_id]) {
        starName = this.famousStars[star.source_id].name;
        const nameLower = starName.toLowerCase();
        
        // Exact match
        if (nameLower === queryLower) {
          score = 100;
        }
        // Starts with
        else if (nameLower.startsWith(queryLower)) {
          score = 90;
        }
        // Contains
        else if (nameLower.includes(queryLower)) {
          score = 80;
        }
      }
      
      // Also check Gaia ID
      if (star.source_id) {
        const gaiaID = star.source_id.toString();
        if (gaiaID.includes(query)) {
          score = Math.max(score, 70);
          if (!starName) {
            starName = `Gaia ${gaiaID.slice(-6)}`;
          }
        }
      }
      
      if (score > 0) {
        matches.push({ star, name: starName, score });
      }
      
      // Limit results
      if (matches.length >= 50) break;
    }
    
    // Sort by score (highest first)
    matches.sort((a, b) => b.score - a.score);
    
    console.log(`  Found ${matches.length} matches`);
    return matches.slice(0, 10); // Return top 10
  }

  async loadSolarSystem() {
    try {
      const module = await import("./solar-system.js");
      this.solarSystemData = module.SOLAR_SYSTEM;
      this.solarSystemLabelColors = module.SOLAR_SYSTEM_LABEL_COLORS;
      this.solarSystemScale = module.SOLAR_SYSTEM_SCALE;
      console.log(
        `🌍 Loaded Solar System with ${
          Object.keys(this.solarSystemData).length
        } objects`
      );
    } catch (error) {
      console.warn("Could not load solar system:", error);
      this.solarSystemData = {};
    }
  }

  toggleSolarSystem() {
    this.showSolarSystemLabels = !this.showSolarSystemLabels;
    const btn = document.getElementById("toggleSolarSystem");
    if (btn) {
      btn.classList.toggle('active', this.showSolarSystemLabels);
      const textSpan = btn.querySelector('.btn-text');
      if (textSpan) {
        textSpan.textContent = this.showSolarSystemLabels ? 'Hide Solar System' : 'Solar System Labels';
      }
    }

    console.log(
      `Solar System labels ${this.showSolarSystemLabels ? "visible" : "hidden"}`
    );
  }

  // Click-to-navigate: find and fly to clicked star/planet
  handleStarClick(event) {
    // Left-click only
    if (event.button !== 0) return;

    // Simple, robust CPU pick in screen space (works with ShaderMaterial points)
    const px = event.clientX;
    const py = event.clientY;
    const dpr = window.devicePixelRatio || 1;
    const pickRadius = 18 * dpr; // pixels
    const pickRadius2 = pickRadius * pickRadius;

    let best = null; // { type: 'star'|'solar', index, position: Vector3 }
    let bestD2 = pickRadius2;

    // Check galaxy stars
    for (let i = 0; i < this.galaxyData.length; i++) {
      const s = this.galaxyData[i];
      const p = s.pos || new THREE.Vector3(s.x, s.y, s.z);
      const sp = p.clone().project(this.camera);
      if (sp.z > 1.0) continue; // behind camera
      const sx = (sp.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-sp.y * 0.5 + 0.5) * window.innerHeight;
      if (sx < 0 || sx > window.innerWidth || sy < 0 || sy > window.innerHeight) continue;
      const dx = sx - px;
      const dy = sy - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = { type: 'star', index: i, position: p };
      }
    }

    // Also consider solar system points (optional)
    if (this.solarSystemData && Object.keys(this.solarSystemData).length) {
      const objs = Object.values(this.solarSystemData);
      for (let j = 0; j < objs.length; j++) {
        const o = objs[j];
        const p = new THREE.Vector3(
          o.x * this.solarSystemScale,
          o.y * this.solarSystemScale,
          o.z * this.solarSystemScale
        );
        const sp = p.clone().project(this.camera);
        if (sp.z > 1.0) continue;
        const sx = (sp.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-sp.y * 0.5 + 0.5) * window.innerHeight;
        if (sx < 0 || sx > window.innerWidth || sy < 0 || sy > window.innerHeight) continue;
        const dx = sx - px;
        const dy = sy - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = { type: 'solar', index: j, position: p };
        }
      }
    }

    if (!best) return; // nothing close enough

    if (best.type === 'solar') {
      const solarObjects = Object.values(this.solarSystemData);
      const solarObj = solarObjects[best.index];
      if (solarObj) {
        const starData = { x: best.position.x, y: best.position.y, z: best.position.z };
        console.log(`🎯 Clicked on ${solarObj.name}`);
        this.navigateToStar(starData);
      }
      return;
    }

    // Regular star
    const star = this.galaxyData[best.index];
    if (!star) return;
    const starInfo = this.famousStars ? this.famousStars[star.source_id] : null;
    const starName = starInfo ? starInfo.name : (star.source_id ? `Gaia ${star.source_id.toString().slice(-6)}` : 'Star');
    console.log(`🎯 Clicked on ${starName}`);
    this.navigateToStar(star);
    if (typeof selectStar === 'function') {
      selectStar(star, starName);
    }
  }

  // VIDEO GAME STYLE: Navigate to star (clean, simple, works)
  navigateToStar(star) {
    console.log(`� Navigate to star:`, star);
    
    // Calculate target position (5 parsecs away from star)
    const starPos = new THREE.Vector3(star.x, star.y, star.z);
    const viewDistance = 5;
    
    // Reset cursor to prevent stuck "grabbing" state
    if (this.renderer && this.renderer.domElement) {
      this.renderer.domElement.style.cursor = "grab";
    }
    
    // Calculate approach direction: from camera toward star
    const currentPos = this.camera.position.clone();
    const directionToStar = starPos.clone().sub(currentPos).normalize();
    
    // Target position: stop 5 parsecs BEFORE the star (along approach direction)
    // IMPORTANT: Clone direction before scaling to avoid mutation!
    const offset = directionToStar.clone().multiplyScalar(viewDistance);
    const cameraTarget = starPos.clone().sub(offset);
    
    console.log(`🎯 Target: camera at (${cameraTarget.x.toFixed(1)}, ${cameraTarget.y.toFixed(1)}, ${cameraTarget.z.toFixed(1)}), looking at star (${starPos.x.toFixed(1)}, ${starPos.y.toFixed(1)}, ${starPos.z.toFixed(1)})`);
    console.log(`📍 Current: (${currentPos.x.toFixed(1)}, ${currentPos.y.toFixed(1)}, ${currentPos.z.toFixed(1)})`);
    console.log(`📏 Distance: ${currentPos.distanceTo(cameraTarget).toFixed(1)} parsecs`);
    
    // Set navigation target
    this.navigationTarget = {
      position: cameraTarget,
      lookAt: starPos
    };
    this.isNavigating = true;
    
    // STOP all keyboard movement
    this.currentVelocity.set(0, 0, 0);
    this.targetVelocity.set(0, 0, 0);
  }
  
  // VIDEO GAME STYLE: Update navigation (constant velocity with deceleration)
  updateNavigation(delta) {
    if (!this.navigationTarget || !this.isNavigating) return;
    
    const target = this.navigationTarget.position;
    const lookAt = this.navigationTarget.lookAt;
    const distanceToTarget = this.camera.position.distanceTo(target);
    
    // Complete when very close - clean snap
    if (distanceToTarget < 0.1) {
      this.camera.position.copy(target);
      this.camera.lookAt(lookAt);
      
      // Update rotation targets
      this.targetRotationX = this.camera.rotation.x;
      this.targetRotationY = this.camera.rotation.y;
      this.rotationX = this.targetRotationX;
      this.rotationY = this.targetRotationY;
      
      console.log(`✅ Navigation complete! Camera at (${this.camera.position.x.toFixed(1)}, ${this.camera.position.y.toFixed(1)}, ${this.camera.position.z.toFixed(1)})`);
      
      this.navigationTarget = null;
      this.isNavigating = false;
      this.currentVelocity.set(0, 0, 0);
      this.targetVelocity.set(0, 0, 0);
      return;
    }
    
    // Calculate direction (camera to target)
    const direction = target.clone().sub(this.camera.position).normalize();
    
    // Calculate speed with simple deceleration
    let speed = this.navigationSpeed; // Base: 80 pc/s
    
    // Deceleration zone: smooth slowdown at < 20 parsecs
    if (distanceToTarget < 20) {
      // Square root curve for natural deceleration
      const slowdownFactor = Math.pow(distanceToTarget / 20, 0.5);
      speed = this.navigationSpeed * Math.max(0.15, slowdownFactor); // Min 15% speed
    }
    
    // Move toward target at calculated speed
    const moveDistance = speed * delta;
    const actualMove = Math.min(moveDistance, distanceToTarget);
    const moveVector = direction.clone().multiplyScalar(actualMove);
    this.camera.position.add(moveVector);
    
    // Direct lookAt for smooth rotation
    this.camera.lookAt(lookAt);
    
    // Update rotation tracking for orbit controls
    this.targetRotationX = this.camera.rotation.x;
    this.targetRotationY = this.camera.rotation.y;
  }

  // Cinematic Tour System
  startTour() {
    console.log("🎬 Starting cinematic tour...");
    this.tourActive = true;
    this.tourCurrentStop = 0;
    this.showTourStop();
  }

  showTourStop() {
    if (this.tourCurrentStop >= this.tourWaypoints.length) {
      this.endTour();
      return;
    }

    const stop = this.tourWaypoints[this.tourCurrentStop];
    console.log(`📍 Tour stop ${this.tourCurrentStop + 1}: ${stop.name}`);

    // Find the star and navigate with SMOOTH SPACESHIP WARP effect
    const star = this.findStarByName(stop.targetStar);
    if (star) {
      const startPos = this.camera.position.clone();
      const targetPos = new THREE.Vector3(star.x, star.y, star.z);
      
      // Calculate distance to target for scaling
      const distanceToTarget = startPos.distanceTo(targetPos);
      
      // Calculate EXACT direction from camera TO star (the travel vector)
      const travelDirection = new THREE.Vector3();
      travelDirection.subVectors(targetPos, startPos);
      travelDirection.normalize();
      
      // PULL BACK: Scale with distance (5% of distance, min 3pc, max 20pc)
      const pullBackDistance = Math.min(20, Math.max(3, distanceToTarget * 0.05));
      const pullBackVector = travelDirection.clone().multiplyScalar(-pullBackDistance);
      const pullBackPos = startPos.clone().add(pullBackVector);
      
      // Duration scales with distance too (faster for short trips)
      const pullBackDuration = Math.min(1500, Math.max(600, distanceToTarget * 2));
      
      console.log(`🚀 Tour: Pull-back ${pullBackDistance.toFixed(1)}pc over ${pullBackDuration}ms`);
      
      const pullBackStart = performance.now();
      
      const pullBackAnimation = () => {
        const elapsed = performance.now() - pullBackStart;
        const progress = Math.min(elapsed / pullBackDuration, 1);
        
        // Smooth ease-out for natural deceleration
        const eased = 1 - Math.pow(1 - progress, 3);
        
        this.camera.position.lerpVectors(startPos, pullBackPos, eased);
        this.camera.lookAt(targetPos);
        
        if (progress < 1) {
          requestAnimationFrame(pullBackAnimation);
        } else {
          // Phase 2: Brief pause (scales with pull-back)
          const pauseDuration = Math.min(400, pullBackDuration * 0.25);
          setTimeout(() => {
            // Phase 3: LAUNCH forward - speed scales with distance
            const originalSpeed = this.navigationSpeed;
            const travelSpeed = Math.min(150, Math.max(20, distanceToTarget * 0.3));
            this.navigationSpeed = travelSpeed;
            
            this.navigateToStar(star);
            
            setTimeout(() => {
              this.navigationSpeed = originalSpeed;
            }, 100);
            
            // Phase 4: Show overlay - timing scales with travel time
            const overlayDelay = Math.min(3000, Math.max(1000, distanceToTarget * 10));
            setTimeout(() => {
              const overlay = document.getElementById('tourOverlay');
              document.getElementById('tourTitle').textContent = stop.name;
              document.getElementById('tourDescription').textContent = stop.description;
              overlay.style.display = 'block';
              overlay.style.opacity = '0';
              setTimeout(() => { overlay.style.opacity = '1'; }, 20);
            }, overlayDelay);
          }, pauseDuration);
        }
      };
      
      pullBackAnimation();
    } else {
      console.warn(`⚠️ Star not found: ${stop.targetStar}`);
    }
  }

  nextTourStop() {
    const overlay = document.getElementById('tourOverlay');
    
    // Instant fade out
    overlay.style.opacity = '0';
    
    setTimeout(() => {
      overlay.style.display = 'none';
      
      // Advance to next stop
      this.tourCurrentStop++;
      
      // NO DELAY - Next button instantly triggers travel
      if (this.tourActive) {
        this.showTourStop();
      }
    }, 150); // Just fade time, no pause
  }

  endTour() {
    console.log("✅ Tour complete!");
    this.tourActive = false;
    this.tourCurrentStop = 0;
    
    const overlay = document.getElementById('tourOverlay');
    overlay.style.opacity = '0';
    
    setTimeout(() => {
      overlay.style.display = 'none';
    }, 150); // Reduced from 400ms to 150ms (62% faster)
  }

  findStarByName(name) {
    // Search through galaxy data (same as searchStars)
    const nameLower = name.toLowerCase();
    
    for (const star of this.galaxyData) {
      // Check if this star has a famous name
      if (this.famousStars && star.source_id && this.famousStars[star.source_id]) {
        const starName = this.famousStars[star.source_id].name;
        if (starName.toLowerCase().includes(nameLower)) {
          console.log(`✅ Found star: ${starName} at (${star.x.toFixed(1)}, ${star.y.toFixed(1)}, ${star.z.toFixed(1)})`);
          return star; // Return the star with x, y, z coordinates
        }
      }
    }
    
    console.warn(`❌ Star not found in galaxyData: ${name}`);
    return null;
  }

  createSolarSystemPoints() {
    if (!this.solarSystemData || Object.keys(this.solarSystemData).length === 0)
      return;

    const objects = Object.values(this.solarSystemData);
    const geometry = new THREE.BufferGeometry();

    const positions = new Float32Array(objects.length * 3);
    const colors = new Float32Array(objects.length * 3);
    const sizes = new Float32Array(objects.length);

    objects.forEach((obj, i) => {
      const i3 = i * 3;
      // Scale up positions so they're visible (planets are TINY compared to stellar distances)
      positions[i3] = obj.x * this.solarSystemScale;
      positions[i3 + 1] = obj.y * this.solarSystemScale;
      positions[i3 + 2] = obj.z * this.solarSystemScale;

      colors[i3] = obj.color[0];
      colors[i3 + 1] = obj.color[1];
      colors[i3 + 2] = obj.color[2];

      sizes[i] = obj.size;
    });

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

    // Use the SAME star texture - works perfectly!
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    // Same glow as stars
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "rgba(255,255,255,1.0)");
    gradient.addColorStop(0.1, "rgba(255,255,255,0.9)");
    gradient.addColorStop(0.25, "rgba(255,255,255,0.6)");
    gradient.addColorStop(0.5, "rgba(255,255,255,0.3)");
    gradient.addColorStop(0.75, "rgba(255,255,255,0.1)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);

    const texture = new THREE.CanvasTexture(canvas);

    // SIMPLE shader - just like stars but no twinkling
    const material = new THREE.ShaderMaterial({
      uniforms: {
        pointTexture: { value: texture },
      },
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        
        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          // Same scale as stars
          gl_PointSize = size * (300.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D pointTexture;
        varying vec3 vColor;
        
        void main() {
          vec4 tex = texture2D(pointTexture, gl_PointCoord);
          gl_FragColor = vec4(vColor, 1.0) * tex;
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.solarSystemPoints = new THREE.Points(geometry, material);
    this.solarSystemPoints.visible = true; // ALWAYS visible
    this.scene.add(this.solarSystemPoints);

    console.log(
      `Solar System created with ${objects.length} objects at scale ${this.solarSystemScale}x`
    );
    console.log(
      `Earth position: (${objects[3].x * this.solarSystemScale}, ${
        objects[3].y * this.solarSystemScale
      }, ${objects[3].z * this.solarSystemScale}) parsecs`
    );
  }

  // === STAR LABEL SYSTEM ===

  setupLabelContainer() {
    this.labelContainer = document.createElement("div");
    this.labelContainer.id = "star-labels";
    this.labelContainer.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 10;
    `;
    document.body.appendChild(this.labelContainer);
  }

  async loadFamousStars() {
    try {
      const module = await import("./star-names.js");
      this.famousStars = module.FAMOUS_STARS;
      this.labelColors = module.LABEL_COLORS;
      console.log(
        `✨ Loaded ${Object.keys(this.famousStars).length} famous star names`
      );
    } catch (error) {
      console.warn("Could not load star names:", error);
      this.famousStars = {};
      this.labelColors = {};
    }
  }

  updateStarLabels() {
    if (!this.labelContainer || !this.famousStars) return;

    // Clear old labels
    this.labelContainer.innerHTML = "";

    const cameraPos = this.camera.position;
    const visibleLabels = [];

    // Add STAR labels if star labels are enabled
    if (this.showStarLabels) {
      // Check each star for labeling
      for (const star of this.galaxyData) {
        const starInfo = this.famousStars[star.source_id];
        if (!starInfo) continue;

        const starPos = star.pos || new THREE.Vector3(star.x, star.y, star.z);
        const distance = cameraPos.distanceTo(starPos);

        // Show label if: always show flag OR within approach distance
        const shouldShow =
          starInfo.alwaysShow || distance < this.approachDistance;

        if (shouldShow) {
          // Project 3D position to 2D screen
          const screenPos = starPos.clone();
          screenPos.project(this.camera);

          // Convert to screen coordinates (round to prevent jitter)
          const x = Math.round((screenPos.x * 0.5 + 0.5) * window.innerWidth);
          const y = Math.round((-screenPos.y * 0.5 + 0.5) * window.innerHeight);

          // Check if in front of camera and on screen
          if (
            screenPos.z < 1 &&
            x > 0 &&
            x < window.innerWidth &&
            y > 0 &&
            y < window.innerHeight
          ) {
            visibleLabels.push({
              name: starInfo.name,
              type: starInfo.type,
              x,
              y,
              distance: distance.toFixed(1),
              magnitude: star.magnitude.toFixed(1),
              alwaysShow: starInfo.alwaysShow,
              position: starPos, // Store position for click navigation
            });
          }
        }
      }
    }

    // Add SOLAR SYSTEM labels if solar system labels are enabled (INDEPENDENT!)
    if (this.showSolarSystemLabels && this.solarSystemData) {
      Object.values(this.solarSystemData).forEach((obj) => {
        const solarPos = new THREE.Vector3(
          obj.x * this.solarSystemScale,
          obj.y * this.solarSystemScale,
          obj.z * this.solarSystemScale
        );
        const distance = cameraPos.distanceTo(solarPos);

        // Project to screen
        const screenPos = solarPos.clone();
        screenPos.project(this.camera);

        const x = Math.round((screenPos.x * 0.5 + 0.5) * window.innerWidth);
        const y = Math.round((-screenPos.y * 0.5 + 0.5) * window.innerHeight);

        if (
          screenPos.z < 1 &&
          x > 0 &&
          x < window.innerWidth &&
          y > 0 &&
          y < window.innerHeight
        ) {
          visibleLabels.push({
            name: obj.name,
            type: "solar-system",
            x,
            y,
            distance: `${((distance / this.solarSystemScale) * 206265).toFixed(
              0
            )} AU`, // Convert to AU
            magnitude: obj.magnitude.toFixed(1),
            alwaysShow: true,
            position: solarPos, // Store position for click navigation
          });
        }
      });
    }

    // Create label elements
    for (const label of visibleLabels) {
      const labelEl = document.createElement("div");
      let color;
      if (label.type === "solar-system") {
        // Use specific color for solar system object type
        const solarObj = Object.values(this.solarSystemData).find(
          (o) => o.name === label.name
        );
        color = solarObj
          ? this.solarSystemLabelColors[solarObj.type]
          : "#00d4ff";
      } else {
        color = this.labelColors[label.type] || "#ffffff";
      }
      const fontSize = label.alwaysShow ? "14px" : "12px";
      const fontWeight = label.alwaysShow ? "bold" : "normal";

      labelEl.style.cssText = `
        position: absolute;
        left: ${label.x}px;
        top: ${label.y}px;
        transform: translate(-50%, -100%);
        color: ${color};
        font-size: ${fontSize};
        font-weight: ${fontWeight};
        font-family: 'Segoe UI', sans-serif;
        text-shadow: 
          0 0 3px rgba(0,0,0,0.9),
          0 0 6px rgba(0,0,0,0.7),
          0 0 10px ${color}44;
        white-space: nowrap;
        padding: 4px 8px;
        background: rgba(0, 0, 0, 0.5);
        border-radius: 4px;
        border: 1px solid ${color}66;
        backdrop-filter: blur(4px);
        cursor: pointer;
        transition: all 0.2s;
      `;

      // Add hover effect
      labelEl.addEventListener("mouseenter", () => {
        labelEl.style.background = "rgba(0, 0, 0, 0.8)";
        labelEl.style.borderColor = color;
        labelEl.style.transform = "translate(-50%, -100%) scale(1.05)";
      });

      labelEl.addEventListener("mouseleave", () => {
        labelEl.style.background = "rgba(0, 0, 0, 0.5)";
        labelEl.style.borderColor = `${color}66`;
        labelEl.style.transform = "translate(-50%, -100%) scale(1)";
      });

      // Make label clickable - navigate to star/planet
      labelEl.addEventListener("click", (e) => {
        e.stopPropagation(); // Prevent click from falling through to canvas
        
        if (label.position) {
          // Find the actual star data for this label
          let starData = null;
          
          if (label.type === "solar-system") {
            // Solar system object
            starData = {
              x: label.position.x,
              y: label.position.y,
              z: label.position.z
            };
          } else {
            // Regular star - find in galaxy data by position
            const labelPos = label.position;
            starData = this.galaxyData.find(star => {
              const dist = Math.sqrt(
                Math.pow(star.x - labelPos.x, 2) +
                Math.pow(star.y - labelPos.y, 2) +
                Math.pow(star.z - labelPos.z, 2)
              );
              return dist < 0.1; // Close enough match
            });
            
            if (!starData) {
              // Fallback to position-based navigation
              starData = {
                x: labelPos.x,
                y: labelPos.y,
                z: labelPos.z
              };
            }
          }
          
          console.log(`🏷️ Clicked label: ${label.name}`);
          this.navigateToStar(starData);
          
          // Open info panel if it's a regular star (selectStar is global function)
          if (label.type !== "solar-system" && starData.source_id && typeof selectStar === 'function') {
            selectStar(starData, label.name);
          }
        }
      });

      labelEl.innerHTML = `
        <div style="line-height: 1.3;">
          <div style="font-size: ${fontSize};">${label.name}</div>
          <div style="font-size: 10px; opacity: 0.8;">${label.distance} ${
        label.type === "solar-system" ? "" : "• mag " + label.magnitude
      }</div>
        </div>
      `;

      this.labelContainer.appendChild(labelEl);
    }
  }
}

// Initialize when page loads
window.addEventListener("DOMContentLoaded", () => {
  const viewer = new CosmicWebViewer();

  // ========== Search Bar & Info Panel ==========
  const searchInput = document.getElementById("star-search");
  const searchResults = document.getElementById("search-results");
  const infoPanel = document.getElementById("info-panel");
  const infoStarName = document.getElementById("info-star-name");
  const infoContent = document.getElementById("info-content");
  const infoClose = document.getElementById("info-close");

  console.log("🔍 Search components:", { searchInput, searchResults, infoPanel, infoStarName, infoContent, infoClose });

  let searchTimeout = null;
  let selectedStar = null;

  // Search functionality
  if (searchInput && searchResults) {
    searchInput.addEventListener("input", (e) => {
      const query = e.target.value.trim().toLowerCase();
      
      if (query.length < 2) {
        searchResults.style.display = "none";
        return;
      }

      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        const matches = viewer.searchStars(query);
        displaySearchResults(matches);
      }, 200);
    });

    // Clear search on escape
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        searchInput.value = "";
        searchResults.style.display = "none";
      }
    });
  }

  function displaySearchResults(matches) {
    console.log(`📊 Displaying ${matches.length} search results`);
    
    if (!matches || matches.length === 0) {
      searchResults.innerHTML = '<div style="padding:12px;color:#90a4ae;text-align:center;">No stars found</div>';
      searchResults.style.display = "block";
      return;
    }

    const html = matches.slice(0, 10).map(match => {
      const distLy = match.star.distance_ly || (match.star.parallax_mas > 0 ? (3.26156 * 1000 / match.star.parallax_mas) : 0);
      const distStr = distLy < 100 ? distLy.toFixed(1) : distLy.toFixed(0);
      const magStr = match.star.phot_g_mean_mag?.toFixed(2) || match.star.magnitude?.toFixed(2) || "—";
      
      console.log(`  ⭐ ${match.name}: ${distStr} ly, mag ${magStr}`);
      
      return `
        <div class="search-result-item" data-star-id="${match.star.source_id}" 
             style="padding:10px 12px;border-bottom:1px solid rgba(100,181,246,0.1);cursor:pointer;transition:all 0.2s;"
             onmouseover="this.style.background='rgba(100,181,246,0.15)'"
             onmouseout="this.style.background='transparent'">
          <div style="color:#64b5f6;font-weight:600;margin-bottom:3px;">${match.name}</div>
          <div style="color:#90a4ae;font-size:11px;">
            ${distStr} ly • mag ${magStr}
          </div>
        </div>
      `;
    }).join('');

    searchResults.innerHTML = html;
    searchResults.style.display = "block";

    // Bind click events
    document.querySelectorAll('.search-result-item').forEach(item => {
      item.addEventListener('click', () => {
        const sourceId = item.dataset.starId;
        const match = matches.find(m => m.star.source_id.toString() === sourceId);
        if (match) {
          console.log(`🔍 Search selected: ${match.name}`);
          
          // Navigate to the star immediately
          viewer.navigateToStar(match.star);
          
          // Also open info panel
          selectStar(match.star, match.name);
          
          // Clear search
          searchInput.value = "";
          searchResults.style.display = "none";
        }
      });
    });
  }

  function selectStar(star, name) {
    selectedStar = { star, name };
    
    console.log(`📋 Opening info panel for: ${name}`, star);

    const distPc = star.parallax_mas > 0 ? (1000 / star.parallax_mas) : (star.distance || 0);
    const distLy = distPc * 3.26156;
    const distStr = distLy < 100 ? `${distLy.toFixed(2)} ly (${distPc.toFixed(2)} pc)` :
      `${distLy.toFixed(0)} ly (${distPc.toFixed(0)} pc)`;

    const appMag = star.phot_g_mean_mag?.toFixed(2) || star.magnitude?.toFixed(2) || "—";
    const absMag = (star.phot_g_mean_mag || star.magnitude) ?
      ((star.phot_g_mean_mag || star.magnitude) - 5 * Math.log10(distPc / 10)).toFixed(2) : "—";

    const colorIndex = star.bp_rp?.toFixed(2) || "—";
    let spectralClass = "Unknown";
    let spectralColor = "#999";
    if (star.bp_rp !== undefined) {
      if (star.bp_rp < 0.0) {
        spectralClass = "O-B (Blue)";
        spectralColor = "#88bbff";
      } else if (star.bp_rp < 0.5) {
        spectralClass = "A-F (White)";
        spectralColor = "#cce5ff";
      } else if (star.bp_rp < 1.0) {
        spectralClass = "F-G (Yellow-White)";
        spectralColor = "#fff3b0";
      } else if (star.bp_rp < 1.5) {
        spectralClass = "G-K (Yellow-Orange)";
        spectralColor = "#ffd494";
      } else {
        spectralClass = "K-M (Orange-Red)";
        spectralColor = "#ffaa66";
      }
    }

    const pmra = star.pmra_mas_yr?.toFixed(2) || "—";
    const pmdec = star.pmdec_mas_yr?.toFixed(2) || "—";
    
    // Show info panel
    if (infoPanel && infoStarName && infoContent) {
      infoStarName.textContent = name;
      
      infoContent.innerHTML = `
        <div style="display:grid;grid-template-columns:auto 1fr;gap:8px 12px;font-size:13px;">
          <span style="color:#64b5f6;">📍</span>
          <div>
            <div style="color:#90caf9;font-size:11px;opacity:0.7;">Distance</div>
            <div style="color:#fff;font-weight:500;">${distStr}</div>
          </div>
          
          <span style="color:#ffa726;">✨</span>
          <div>
            <div style="color:#ffb74d;font-size:11px;opacity:0.7;">Apparent Mag</div>
            <div style="color:#fff;font-weight:500;">${appMag}</div>
          </div>
          
          <span style="color:#ab47bc;">💫</span>
          <div>
            <div style="color:#ba68c8;font-size:11px;opacity:0.7;">Absolute Mag</div>
            <div style="color:#fff;font-weight:500;">${absMag}</div>
          </div>
          
          <span style="color:#26c6da;">🌟</span>
          <div>
            <div style="color:#4dd0e1;font-size:11px;opacity:0.7;">Spectral Type</div>
            <div style="color:${spectralColor};font-weight:600;">${spectralClass}</div>
          </div>
          
          <span style="color:#66bb6a;">🚀</span>
          <div>
            <div style="color:#81c784;font-size:11px;opacity:0.7;">Proper Motion</div>
            <div style="color:#fff;font-size:11px;">RA: ${pmra} • Dec: ${pmdec} mas/yr</div>
          </div>
        </div>
        <div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.1);
                    font-size:10px;color:#546e7a;text-align:center;">
          ${star.source_id}
        </div>
      `;
      
      infoPanel.style.display = "block";
      console.log(`✅ Info panel displayed successfully`);
    } else {
      console.error(`❌ Info panel elements not found:`, { infoPanel, infoStarName, infoContent });
    }

    // Additionally show center-bottom overlay like the tour popup
    const starOverlay = document.getElementById('starOverlay');
    const starOverlayTitle = document.getElementById('starOverlayTitle');
    const starOverlayBody = document.getElementById('starOverlayBody');
    const starOverlayClose = document.getElementById('starOverlayClose');
    if (starOverlay && starOverlayTitle && starOverlayBody) {
      starOverlayTitle.textContent = name;
      starOverlayBody.innerHTML = `
        <div style="display:grid;grid-template-columns:auto 1fr;gap:8px 12px;">
          <span style="color:#64b5f6;">📍</span>
          <div>
            <div style="color:#90caf9;font-size:11px;opacity:0.8;">Distance</div>
            <div style="color:#e8f4ff;font-weight:600;">${distStr}</div>
          </div>
          <span style="color:#ffa726;">✨</span>
          <div>
            <div style="color:#ffcc80;font-size:11px;opacity:0.8;">Apparent Mag</div>
            <div style="color:#fff;font-weight:600;">${appMag}</div>
          </div>
          <span style="color:#ab47bc;">💫</span>
          <div>
            <div style="color:#ce93d8;font-size:11px;opacity:0.8;">Absolute Mag</div>
            <div style="color:#fff;font-weight:600;">${absMag}</div>
          </div>
          <span style="color:#26c6da;">🌟</span>
          <div>
            <div style="color:#4dd0e1;font-size:11px;opacity:0.8;">Spectral Type</div>
            <div style="color:${spectralColor};font-weight:700;">${spectralClass}</div>
          </div>
        </div>
        <div style="margin-top:10px;color:#78909c;font-size:10px;text-align:center;">${star.source_id || ''}</div>
      `;
      starOverlay.style.display = 'block';
      starOverlay.style.opacity = '0';
      setTimeout(()=>{ starOverlay.style.opacity = '1'; }, 20);

      if (starOverlayClose) {
        starOverlayClose.onclick = () => {
          starOverlay.style.opacity = '0';
          setTimeout(()=>{ starOverlay.style.display = 'none'; }, 150);
        };
      }
    }
  }

  // Expose to global so canvas click handler inside CosmicWebViewer can call it
  window.selectStar = selectStar;

  // Sky Tonight: plot the loaded Gaia stars against the observer's local horizon.
  const skyDialog = document.getElementById("sky-tonight");
  const skyCanvas = document.getElementById("sky-map");
  const skyStatus = document.getElementById("sky-status");
  const skyLatitude = document.getElementById("sky-latitude");
  const skyLongitude = document.getElementById("sky-longitude");
  const skyUtcOffset = document.getElementById("sky-utc-offset");
  const skyDate = document.getElementById("sky-date");
  const skyOffset = document.getElementById("sky-time-offset");
  const skyTimeLabel = document.getElementById("sky-time-label");
  const skyContext = skyCanvas ? skyCanvas.getContext("2d") : null;
  let skyObjects = [];
  let skyFollowNow = true;
  let skyTimer = null;
  let skyReturnFocus = null;

  function localDateTimeValue(date, utcOffset) {
    const pad = (value) => String(value).padStart(2, "0");
    const observerTime = new Date(date.getTime() + utcOffset * 3600000);
    return `${observerTime.getUTCFullYear()}-${pad(observerTime.getUTCMonth() + 1)}-${pad(observerTime.getUTCDate())}T${pad(observerTime.getUTCHours())}:${pad(observerTime.getUTCMinutes())}`;
  }

  function drawSkyMap() {
    if (!skyCanvas || !skyContext || skyDialog.hidden) return;
    const latitude = Number(skyLatitude.value);
    const longitude = Number(skyLongitude.value);
    const utcOffset = Number(skyUtcOffset.value);
    const baseWallTime = new Date(`${skyDate.value}:00Z`);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
        !Number.isFinite(utcOffset) || utcOffset < -12 || utcOffset > 14 ||
        !skyDate.value || Number.isNaN(baseWallTime.getTime())) {
      skyStatus.textContent = "Enter valid coordinates, a UTC offset, and local date/time.";
      return;
    }

    const wallTime = new Date(baseWallTime.getTime() + Number(skyOffset.value) * 3600000);
    const date = new Date(wallTime.getTime() - utcOffset * 3600000);
    const zoneLabel = `UTC${utcOffset >= 0 ? "+" : ""}${utcOffset}`;
    skyTimeLabel.textContent = `${wallTime.toISOString().slice(0, 16).replace("T", " ")} ${zoneLabel} (${Number(skyOffset.value) > 0 ? "+" : ""}${skyOffset.value} h)`;
    const rect = skyCanvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(rect.width * pixelRatio);
    const pixelHeight = Math.round(rect.height * pixelRatio);
    if (skyCanvas.width !== pixelWidth || skyCanvas.height !== pixelHeight) {
      skyCanvas.width = pixelWidth;
      skyCanvas.height = pixelHeight;
    }
    skyContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const width = rect.width;
    const height = rect.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.max(100, Math.min(width, height) * 0.43);
    const background = skyContext.createRadialGradient(centerX, centerY, 8, centerX, centerY, radius);
    background.addColorStop(0, "#0b1830");
    background.addColorStop(1, "#020711");
    skyContext.clearRect(0, 0, width, height);
    skyContext.fillStyle = background;
    skyContext.fillRect(0, 0, width, height);

    const altAz = (ra, dec) => {
      const radians = Math.PI / 180;
      const julianDay = skyJulianDay(date);
      const centuries = (julianDay - 2451545.0) / 36525;
      const gmst = (280.46061837 + 360.98564736629 * (julianDay - 2451545.0) +
        0.000387933 * centuries * centuries - centuries * centuries * centuries / 38710000) % 360;
      const localSidereal = (gmst + longitude + 360) % 360;
      let hourAngle = ((localSidereal - ra + 540) % 360 - 180) * radians;
      const declination = dec * radians;
      const lat = latitude * radians;
      const sinAltitude = Math.sin(declination) * Math.sin(lat) +
        Math.cos(declination) * Math.cos(lat) * Math.cos(hourAngle);
      const altitude = Math.asin(Math.max(-1, Math.min(1, sinAltitude)));
      const azimuth = Math.atan2(
        Math.sin(hourAngle),
        Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat)
      ) + Math.PI;
      return { altitude: altitude / radians, azimuth };
    };

    skyContext.lineWidth = 1;
    [0, 30, 60].forEach((altitude) => {
      const ringRadius = radius * (90 - altitude) / 90;
      skyContext.beginPath();
      skyContext.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
      skyContext.strokeStyle = altitude === 0 ? "rgba(130,190,235,0.75)" : "rgba(130,190,235,0.2)";
      skyContext.stroke();
      if (altitude > 0) {
        skyContext.fillStyle = "rgba(170,205,235,0.6)";
        skyContext.font = "11px system-ui";
        skyContext.fillText(`${altitude}°`, centerX + 5, centerY - ringRadius + 14);
      }
    });
    for (let azimuth = 0; azimuth < 360; azimuth += 45) {
      const angle = azimuth * Math.PI / 180;
      skyContext.beginPath();
      skyContext.moveTo(centerX, centerY);
      skyContext.lineTo(centerX + radius * Math.sin(angle), centerY - radius * Math.cos(angle));
      skyContext.strokeStyle = "rgba(130,190,235,0.12)";
      skyContext.stroke();
    }
    [["N", 0], ["E", 90], ["S", 180], ["W", 270]].forEach(([label, azimuth]) => {
      const angle = azimuth * Math.PI / 180;
      skyContext.fillStyle = "#b9d8f4";
      skyContext.font = "bold 13px system-ui";
      skyContext.textAlign = "center";
      skyContext.textBaseline = "middle";
      skyContext.fillText(label, centerX + (radius + 18) * Math.sin(angle), centerY - (radius + 18) * Math.cos(angle));
    });

    skyObjects = [];
    const project = (ra, dec) => {
      const { altitude, azimuth } = altAz(ra, dec);
      if (altitude < 0) return null;
      const distanceFromZenith = radius * (90 - altitude) / 90;
      return {
        x: centerX + distanceFromZenith * Math.sin(azimuth),
        y: centerY - distanceFromZenith * Math.cos(azimuth),
      };
    };
    const labels = [];
    for (const star of viewer.galaxyData) {
      const magnitude = Number(star.magnitude);
      if (!Number.isFinite(star.ra) || !Number.isFinite(star.dec) ||
          !Number.isFinite(magnitude) || magnitude > 5.5) continue;
      const point = project(star.ra, star.dec);
      if (!point) continue;
      const starInfo = viewer.famousStars && viewer.famousStars[star.source_id];
      const name = starInfo ? starInfo.name : (star.source_id ? `Gaia ${String(star.source_id).slice(-6)}` : "Star");
      const size = Math.max(1.3, Math.min(4.5, 4.2 - magnitude * 0.5));
      skyContext.beginPath();
      skyContext.arc(point.x, point.y, size, 0, Math.PI * 2);
      skyContext.fillStyle = `rgb(${Math.round((star.r || 0.8) * 255)},${Math.round((star.g || 0.85) * 255)},${Math.round((star.b || 1) * 255)})`;
      skyContext.shadowColor = skyContext.fillStyle;
      skyContext.shadowBlur = size > 2.8 ? 8 : 2;
      skyContext.fill();
      skyContext.shadowBlur = 0;
      skyObjects.push({ ...point, size, star, name });
      if (starInfo && magnitude < 3.5) labels.push({ ...point, name, size });
    }

    const planets = approximatePlanetCoordinates(date);
    for (const planet of planets) {
      const point = project(planet.ra, planet.dec);
      if (!point) continue;
      skyContext.beginPath();
      skyContext.arc(point.x, point.y, planet.name === "Sun" ? 7 : 5, 0, Math.PI * 2);
      skyContext.fillStyle = planet.color;
      skyContext.shadowColor = planet.color;
      skyContext.shadowBlur = 12;
      skyContext.fill();
      skyContext.shadowBlur = 0;
      skyContext.fillStyle = "#f4f7fb";
      skyContext.font = "12px system-ui";
      skyContext.textAlign = "left";
      skyContext.fillText(planet.name, point.x + 9, point.y - 7);
      skyObjects.push({ ...point, size: 7, planet });
    }

    const usedLabelPositions = [];
    for (const label of labels) {
      if (usedLabelPositions.some((position) => Math.hypot(position.x - label.x, position.y - label.y) < 52)) continue;
      usedLabelPositions.push(label);
      skyContext.fillStyle = "#d8eaff";
      skyContext.font = "11px system-ui";
      skyContext.textAlign = "left";
      skyContext.fillText(label.name, label.x + label.size + 4, label.y - label.size - 2);
    }

    skyStatus.textContent = `${skyObjects.filter((object) => object.star).length} catalog stars above the horizon • ${wallTime.toISOString().slice(0, 16).replace("T", " ")} ${zoneLabel} • Click a star to fly to it`;
  }

  function setSkyDateToNow() {
    skyDate.value = localDateTimeValue(new Date(), Number(skyUtcOffset.value));
    skyOffset.value = "0";
    skyFollowNow = true;
    drawSkyMap();
  }

  function closeSkyTonight() {
    if (!skyDialog) return;
    skyDialog.hidden = true;
    if (skyTimer) {
      clearInterval(skyTimer);
      skyTimer = null;
    }
    if (skyReturnFocus) skyReturnFocus.focus();
  }

  const skyOpenButton = document.getElementById("openSkyTonight");
  if (skyDialog && skyCanvas && skyContext && skyOpenButton) {
    skyOpenButton.addEventListener("click", () => {
      skyReturnFocus = document.activeElement;
      skyDialog.hidden = false;
      skyUtcOffset.value = (-new Date().getTimezoneOffset() / 60).toString();
      setSkyDateToNow();
      document.getElementById("sky-close").focus();
      if (!viewer.catalogLoaded) skyStatus.textContent = "The star catalog is still loading; the map will populate automatically.";
      skyTimer = setInterval(() => {
        if (skyFollowNow && Number(skyOffset.value) === 0) {
          skyDate.value = localDateTimeValue(new Date(), Number(skyUtcOffset.value));
          drawSkyMap();
        }
      }, 60000);
    });
    document.getElementById("sky-close").addEventListener("click", closeSkyTonight);
    document.getElementById("sky-now").addEventListener("click", setSkyDateToNow);
    document.getElementById("sky-latitude").addEventListener("input", drawSkyMap);
    document.getElementById("sky-longitude").addEventListener("input", drawSkyMap);
    skyUtcOffset.addEventListener("input", drawSkyMap);
    skyDate.addEventListener("input", () => {
      skyFollowNow = false;
      drawSkyMap();
    });
    skyOffset.addEventListener("input", () => {
      skyFollowNow = false;
      drawSkyMap();
    });
    document.getElementById("sky-locate").addEventListener("click", () => {
      if (!navigator.geolocation) {
        skyStatus.textContent = "Location is unavailable in this browser; enter coordinates instead.";
        return;
      }
      skyStatus.textContent = "Requesting your location…";
      navigator.geolocation.getCurrentPosition(
        (position) => {
          skyLatitude.value = position.coords.latitude.toFixed(4);
          skyLongitude.value = position.coords.longitude.toFixed(4);
          drawSkyMap();
        },
        (error) => {
          skyStatus.textContent = `Could not get location: ${error.message}. You can enter coordinates manually.`;
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      );
    });
    skyDialog.addEventListener("click", (event) => {
      if (event.target === skyDialog) closeSkyTonight();
    });
    document.addEventListener("keydown", (event) => {
      if (!skyDialog.hidden && event.key === "Escape") closeSkyTonight();
    });
    skyCanvas.addEventListener("click", (event) => {
      const rect = skyCanvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      let nearest = null;
      let nearestDistance = Infinity;
      for (const object of skyObjects) {
        const distance = Math.hypot(object.x - x, object.y - y);
        if (distance < Math.max(18, object.size + 5) && distance < nearestDistance) {
          nearest = object;
          nearestDistance = distance;
        }
      }
      if (!nearest) return;
      if (nearest.star) {
        viewer.navigateToStar(nearest.star);
        selectStar(nearest.star, nearest.name);
        closeSkyTonight();
      } else if (nearest.planet) {
        skyStatus.textContent = `${nearest.planet.name}: approximate position for the selected date and time.`;
      }
    });
    window.addEventListener("resize", drawSkyMap);
    window.addEventListener("gaia-catalog-loaded", drawSkyMap);
  }

  // Close info panel
  if (infoClose) {
    infoClose.addEventListener("click", () => {
      if (infoPanel) infoPanel.style.display = "none";
      selectedStar = null;
    });
  }

  // Wire up reset camera button
  const resetBtn = document.getElementById("resetCamera");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      viewer.resetCamera();
    });
  }

  // Wire up help button
  const helpBtn = document.getElementById("helpBtn");
  if (helpBtn) {
    helpBtn.addEventListener("click", () => viewer.toggleHelpModal());
  }

  // Wire up star labels toggle button
  const starLabelsBtn = document.getElementById("toggleStarLabels");
  if (starLabelsBtn) {
    starLabelsBtn.addEventListener("click", () => viewer.toggleStarLabels());
    // Set initial active state
    if (viewer.showStarLabels) {
      starLabelsBtn.classList.add('active');
    }
  }

  // Wire up solar system toggle button
  const solarSystemBtn = document.getElementById("toggleSolarSystem");
  if (solarSystemBtn) {
    solarSystemBtn.addEventListener("click", () => viewer.toggleSolarSystem());
  }

  // Wire up Saved Views buttons
  const saveView1 = document.getElementById('saveView1');
  const loadView1 = document.getElementById('loadView1');
  const saveView2 = document.getElementById('saveView2');
  const loadView2 = document.getElementById('loadView2');
  const saveView3 = document.getElementById('saveView3');
  const loadView3 = document.getElementById('loadView3');

  if (saveView1) saveView1.addEventListener('click', () => viewer.saveView(0));
  if (loadView1) loadView1.addEventListener('click', () => viewer.loadView(0));
  if (saveView2) saveView2.addEventListener('click', () => viewer.saveView(1));
  if (loadView2) loadView2.addEventListener('click', () => viewer.loadView(1));
  if (saveView3) saveView3.addEventListener('click', () => viewer.saveView(2));
  if (loadView3) loadView3.addEventListener('click', () => viewer.loadView(2));

  // Wire up HUD minimize button
  const minimizeBtn = document.getElementById("minimizeBtn");
  const hud = document.getElementById("hud");
  if (minimizeBtn && hud) {
    minimizeBtn.addEventListener("click", () => {
      hud.classList.toggle("minimized");
      minimizeBtn.textContent = hud.classList.contains("minimized") ? "+" : "−";
      minimizeBtn.title = hud.classList.contains("minimized")
        ? "Maximize HUD"
        : "Minimize HUD";
    });
  }

  // Wire up Tour buttons
  const startTourBtn = document.getElementById("startTour");
  if (startTourBtn) {
    startTourBtn.addEventListener("click", () => viewer.startTour());
  }

  const tourNextBtn = document.getElementById("tourNext");
  if (tourNextBtn) {
    tourNextBtn.addEventListener("click", () => viewer.nextTourStop());
  }

  const tourSkipBtn = document.getElementById("tourSkip");
  if (tourSkipBtn) {
    tourSkipBtn.addEventListener("click", () => viewer.endTour());
  }

  // ========== Tuning Controls ==========
  const fovControl = document.getElementById('fovControl');
  const fovValue = document.getElementById('fovValue');
  const starSizeControl = document.getElementById('starSizeControl');
  const starSizeValue = document.getElementById('starSizeValue');
  const intensityControl = document.getElementById('intensityControl');
  const intensityValue = document.getElementById('intensityValue');
  const navSpeedControl = document.getElementById('navSpeedControl');
  const navSpeedValue = document.getElementById('navSpeedValue');
  const timeWarpSpeed = document.getElementById('timeWarpSpeed');
  const timeWarpSpeedValue = document.getElementById('timeWarpSpeedValue');
  const parallaxSpeedControl = document.getElementById('parallaxSpeed');
  const parallaxSpeedValue = document.getElementById('parallaxSpeedValue');

  // Initialize UI from viewer settings
  if (fovControl && fovValue) {
    fovControl.value = viewer.settings.fov.toString();
    fovValue.textContent = `${viewer.settings.fov}°`;
    fovControl.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      viewer.settings.fov = val;
      viewer.camera.fov = val;
      viewer.camera.updateProjectionMatrix();
      fovValue.textContent = `${val}°`;
    });
  }

  if (starSizeControl && starSizeValue) {
    starSizeControl.value = viewer.settings.starSizeScale.toString();
    starSizeValue.textContent = `${parseFloat(starSizeControl.value).toFixed(1)}×`;
    starSizeControl.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      viewer.settings.starSizeScale = val;
      starSizeValue.textContent = `${val.toFixed(1)}×`;
    });
  }

  if (intensityControl && intensityValue) {
    intensityControl.value = viewer.settings.intensity.toString();
    intensityValue.textContent = `${parseFloat(intensityControl.value).toFixed(2)}×`;
    intensityControl.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      viewer.settings.intensity = val;
      intensityValue.textContent = `${val.toFixed(2)}×`;
    });
  }

  if (navSpeedControl && navSpeedValue) {
    navSpeedControl.value = viewer.settings.speedMultiplier.toString();
    navSpeedValue.textContent = `${parseFloat(navSpeedControl.value).toFixed(1)}×`;
    navSpeedControl.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      viewer.settings.speedMultiplier = val;
      viewer.moveSpeed = viewer.baseMoveSpeed * val;
      viewer.navigationSpeed = viewer.baseNavigationSpeed * val;
      navSpeedValue.textContent = `${val.toFixed(1)}×`;
    });
  }

  // Parallax speed slider (multiplier for walkthrough speed)
  if (parallaxSpeedControl && parallaxSpeedValue) {
    parallaxSpeedControl.value = viewer.parallaxSpeedMultiplier.toString();
    const updateParallaxLabel = (v) => {
      parallaxSpeedValue.textContent = `${v.toFixed(1)}×`;
    };
    updateParallaxLabel(viewer.parallaxSpeedMultiplier);

    parallaxSpeedControl.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      viewer.parallaxSpeedMultiplier = val;
      updateParallaxLabel(val);
    });
  }

  // Time warp speed slider (years of sky motion per real second)
  if (timeWarpSpeed && timeWarpSpeedValue) {
    timeWarpSpeed.value = viewer.timeWarpSpeedYearsPerSecond.toString();
    const updateTimeWarpLabel = (v) => {
      const k = v / 1000;
      timeWarpSpeedValue.textContent = `${k.toFixed(1)}k yr/s`;
    };
    updateTimeWarpLabel(viewer.timeWarpSpeedYearsPerSecond);

    timeWarpSpeed.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      viewer.timeWarpSpeedYearsPerSecond = val;
      updateTimeWarpLabel(val);
    });
  }

  // Time warp toggle
  const timeWarpToggle = document.getElementById('timeWarpToggle');
  if (timeWarpToggle) {
    timeWarpToggle.addEventListener('click', () => {
      viewer.timeWarpEnabled = !viewer.timeWarpEnabled;
      if (!viewer.timeWarpEnabled) {
        viewer.elapsedSimYears = 0;
        // Reset star positions back to their catalog positions
        if (viewer.catalogLoaded) {
          viewer.applyProperMotionToStars(0);
        }
      }
      timeWarpToggle.textContent = viewer.timeWarpEnabled ? 'Time Warp: On' : 'Time Warp: Off';
      viewer.updateStatus(viewer.timeWarpEnabled ? 'Time warp enabled (exaggerated proper motion)' : 'Time warp disabled');
    });
  }

  // Parallax walkthrough toggle
  const parallaxToggle = document.getElementById('parallaxToggle');
  if (parallaxToggle) {
    parallaxToggle.addEventListener('click', () => {
      viewer.parallaxModeEnabled = !viewer.parallaxModeEnabled;

      if (viewer.parallaxModeEnabled) {
        // Lock in the current forward direction for the walkthrough path
        const fwd = new THREE.Vector3();
        viewer.camera.getWorldDirection(fwd);
        viewer.parallaxDirection.copy(fwd.normalize());
        viewer.updateStatus('Parallax walkthrough: drifting forward through the stars');
      } else {
        viewer.updateStatus('Parallax walkthrough disabled');
      }

      parallaxToggle.textContent = viewer.parallaxModeEnabled ? 'Parallax: On' : 'Parallax: Off';
    });
  }

  // Collapsible VISUAL TUNING panel
  const tuningPanel = document.getElementById('tuningPanel');
  if (tuningPanel) {
    const tuningTitle = tuningPanel.querySelector('.tuning-toggle');
    const tuningContent = tuningPanel.querySelector('.tuning-content');
    if (tuningTitle && tuningContent) {
      tuningTitle.addEventListener('click', () => {
        tuningContent.classList.toggle('collapsed');
      });
    }
  }

  // ========== Frame Preset Buttons ==========
  const viewEq = document.getElementById('viewEq');
  const viewEp = document.getElementById('viewEp');
  const viewGal = document.getElementById('viewGal');
  if (viewEq) viewEq.addEventListener('click', () => viewer.setFrame('EQ'));
  if (viewEp) viewEp.addEventListener('click', () => viewer.setFrame('EP'));
  if (viewGal) viewGal.addEventListener('click', () => viewer.setFrame('GAL'));
  
  // Set initial active state (EQ is default)
  viewer.updateFrameButtonStates();
  
  // ========== Mobile HUD Toggle ==========
  const hudHeader = document.querySelector('.hud-header');
  if (hudHeader && window.innerWidth <= 768) {
    hudHeader.addEventListener('click', (e) => {
      // Don't toggle if clicking minimize button
      if (e.target.classList.contains('minimize-btn')) return;
      hud.classList.toggle('expanded');
    });
  }
  
  // ========== Orientation Hint for Mobile ==========
  if (window.innerWidth <= 768 && window.innerHeight > window.innerWidth) {
    const hint = document.createElement('div');
    hint.id = 'orientation-hint';
    hint.innerHTML = '📱 Rotate device to landscape for best experience';
    hint.style.cssText = `
      position: fixed; bottom: 70px; left: 50%; transform: translateX(-50%);
      background: rgba(255, 193, 7, 0.9); color: #000; padding: 8px 16px;
      border-radius: 8px; font-size: 12px; z-index: 1000;
      animation: fadeInOut 5s ease forwards;
    `;
    document.body.appendChild(hint);
    setTimeout(() => hint.remove(), 5000);
  }
});

// Fade animation for hint
const fadeStyle = document.createElement('style');
fadeStyle.textContent = `
  @keyframes fadeInOut {
    0% { opacity: 0; }
    10% { opacity: 1; }
    80% { opacity: 1; }
    100% { opacity: 0; }
  }
`;
document.head.appendChild(fadeStyle);
