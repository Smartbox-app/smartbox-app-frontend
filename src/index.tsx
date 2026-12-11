import * as Sentry from '@sentry/react';
import React, { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';

import App from 'src/App';
import 'src/i18n/i18n';
import ApiService from 'src/services/api-service';
import { isLocalEnvironment } from 'src/utils/environment';
import { getMobileBuildId } from 'src/utils/mobile-build-id';
import { registerServiceWorker } from 'src/utils/register-service-worker';
import { installStaleChunkReload } from 'src/utils/reload-without-service-worker';
import { syncNativeWebBundleCache } from 'src/utils/sync-native-web-bundle-cache';
import { unregisterServiceWorkersIfNative } from 'src/utils/unregister-service-workers';

import 'font-awesome/css/font-awesome.min.css';
import 'src/index.scss';

// ponytail: Chrome translate and password managers reparent nodes. React then throws removeChild and the error boundary blanks the app on login. Drop this if those mutations stop.
const removeChild = Node.prototype.removeChild;
Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
  if (child.parentNode !== this) return child;
  return removeChild.call(this, child) as T;
};
const insertBefore = Node.prototype.insertBefore;
Node.prototype.insertBefore = function <T extends Node>(
  this: Node,
  node: T,
  child: Node | null,
): T {
  if (child && child.parentNode !== this) return node;
  return insertBefore.call(this, node, child) as T;
};

installStaleChunkReload();

const bootstrap = async () => {
  unregisterServiceWorkersIfNative();
  registerServiceWorker();

  const mobileBuildId = getMobileBuildId();
  if (mobileBuildId) {
    window.__MOBILE_BUILD_ID__ = mobileBuildId;
  }

  const reloaded = await syncNativeWebBundleCache();
  if (reloaded) {
    return;
  }

  if (!isLocalEnvironment()) {
    Sentry.init({
      dsn: 'https://9093709c7c66b68dd936c1317550042f@o4511569107288064.ingest.de.sentry.io/4511569204609104',
      ignoreErrors: [
        // Brave iOS / wallet webviews assign window.ethereum.* before injecting the provider.
        /window\.ethereum/,
      ],
    });
  }

  const root = ReactDOM.createRoot(
    document.getElementById('root') as HTMLElement,
  );

  await ApiService.setUrl();
  await ApiService.settleCookieEpoch();

  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

bootstrap();
