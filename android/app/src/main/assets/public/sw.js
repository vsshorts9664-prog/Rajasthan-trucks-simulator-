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
    "url": "pwa-maskable-512x512.png",
    "revision": "ce1a6d3694bf725f62e885fda4fae704"
  }, {
    "url": "pwa-512x512.png",
    "revision": "29794ef74c89f4cceededbc7bc43c5e7"
  }, {
    "url": "pwa-192x192.png",
    "revision": "d587199cc73d92c2cb2f03d3f6b4a7b6"
  }, {
    "url": "index.html",
    "revision": "3206ed8b286b94935497531aacb06e29"
  }, {
    "url": "icon.svg",
    "revision": "85591ccfe05de62abc75444ab9147ffa"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "1a008368af12989a4406ab3a0df56c2f"
  }, {
    "url": "assets/workbox-window.prod.es5-XocebZZQ.js",
    "revision": null
  }, {
    "url": "assets/index-BzSTMJv5.css",
    "revision": null
  }, {
    "url": "assets/index-BJViBtRS.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "1a008368af12989a4406ab3a0df56c2f"
  }, {
    "url": "icon.svg",
    "revision": "85591ccfe05de62abc75444ab9147ffa"
  }, {
    "url": "pwa-192x192.png",
    "revision": "d587199cc73d92c2cb2f03d3f6b4a7b6"
  }, {
    "url": "pwa-512x512.png",
    "revision": "29794ef74c89f4cceededbc7bc43c5e7"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "ce1a6d3694bf725f62e885fda4fae704"
  }, {
    "url": "manifest.webmanifest",
    "revision": "483c401d24639ed4efbdea7c4aa0e992"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/ws\//, /^\/downloads\//]
  }));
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
