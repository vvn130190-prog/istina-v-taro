// ============================================================
// ВАЖНО: Меняйте эту версию каждый раз, когда вносите изменения на сайт!
// ============================================================
const CACHE_NAME = 'istina-taro-v7'; // Обновил версию

const urlsToCache = [
  '/',
  '/index.html',
  '/manifest.json'
];

// 1. УСТАНОВКА
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(urlsToCache);
    })
  );
});

// 2. АКТИВАЦИЯ
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cache => {
          if (cache !== CACHE_NAME) {
            console.log('Удаляем старый кэш:', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => {
        self.clients.claim();
        // Убрали self.registration.update() во избежание циклов
    })
  );
});

// 3. ОБРАБОТКА ЗАПРОСОВ

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  // Не кэшируем POST, API и сторонние запросы
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response && response.ok && response.type === 'basic') {
          const responseClone = response.clone();

          event.waitUntil(
            caches.open(CACHE_NAME).then(cache => {
              return cache.put(request, responseClone);
            })
          );
        }

        return response;
      })
      .catch(() => {
        return caches.match(request);
      })
  );
});
