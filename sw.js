const CACHE_NAME = 'dragon-fighter-moonstone-03';
const CORE_ASSETS = [
  './',
  './index.html',
  './openworld.html',
  './manifest.json',
  './moonstone/index.mjs',
  './moonstone/loader.mjs',
  './moonstone/materials.mjs',
  './moonstone/render.mjs',
  './moonstone/shadows.mjs',
  './moonstone/shading.mjs',
  './moonstone/transforms.mjs',
  './src/audio/DragonAudio.js',
  './src/graphics/explosionFx.js',
  './src/graphics/fireballFx.js',
  './src/graphics/lensFlare.js',
  './src/graphics/photoGradePass.js',
  './src/graphics/realmFoliage.js',
  './src/graphics/ultraEffects.js',
  './src/graphics/waterShader.js',
  './src/main.js',
  './src/openworld/CombatSystem.js',
  './src/openworld/DragonActors.js',
  './src/openworld/DragonCatalog.js',
  './src/openworld/OpenWorldBuilder.js',
  './src/openworld/PhotoCanopy.js',
  './src/openworld/ArchitectureDetail.js',
  './src/openworld/openworldMain.js',
  './src/skins/realmRegistry.js',
  './src/world/bioRig.js',
  './src/world/dragonFactory.js',

  './assets/dragon_fighter_splash.jpg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './src/styles/hud.css',
  './src/openworld/openworld.css',
  './assets/ui/bow_recurve_real_arm.png',
  './assets/ui/bow_arrow_real_drawn.png',
  './assets/sfx/sfx_step_snow_1.wav',
  './assets/sfx/sfx_step_snow_2.wav',
  './assets/sfx/sfx_step_snow_3.wav',
  './assets/sfx/sfx_step_snow_4.wav',
  './assets/sfx/sfx_brush_rustle_1.wav',
  './assets/sfx/sfx_brush_rustle_2.wav',
  './assets/sfx/sfx_brush_rustle_3.wav'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(CORE_ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("dragon-fighter-") && k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then((resp) => {
      if (resp && resp.status === 200 && resp.type === 'basic') {
        const clone = resp.clone();
        caches.open(CACHE_NAME).then((c) => c.put(e.request, clone)).catch(() => {});
      }
      return resp;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
