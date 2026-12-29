/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "5a98cfa5121b37d0664d4a46d769fad2"
  }, {
    "url": "pwa-512x512.png",
    "revision": "62df91d80322ab6de66916543505557a"
  }, {
    "url": "pwa-192x192.png",
    "revision": "fdfdcd79eb7d588c8c5905053d3fa9c4"
  }, {
    "url": "index.html",
    "revision": "82c24a200dd63f7b1bf6578c01ac177f"
  }, {
    "url": "icon.svg",
    "revision": "a3dbf9a6ab93456521dfa71a97df6379"
  }, {
    "url": "favicon.ico",
    "revision": "09963f37b489bce7ce9b48ea1041a3c8"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "8ba6d1721ce0fea8b955da50dd0ad615"
  }, {
    "url": "assets/purify.es-tjoRqKlB.js",
    "revision": null
  }, {
    "url": "assets/index.es-BWCPwhtV.js",
    "revision": null
  }, {
    "url": "assets/index-CggB9fil.css",
    "revision": null
  }, {
    "url": "assets/index-CC0TIj8b.js",
    "revision": null
  }, {
    "url": "assets/html2canvas-DdVOJDMB.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "8ba6d1721ce0fea8b955da50dd0ad615"
  }, {
    "url": "icon.svg",
    "revision": "a3dbf9a6ab93456521dfa71a97df6379"
  }, {
    "url": "pwa-192x192.png",
    "revision": "fdfdcd79eb7d588c8c5905053d3fa9c4"
  }, {
    "url": "pwa-512x512.png",
    "revision": "62df91d80322ab6de66916543505557a"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "5a98cfa5121b37d0664d4a46d769fad2"
  }, {
    "url": "manifest.webmanifest",
    "revision": "d4116949171b4c2c678b9fd5266b795f"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
