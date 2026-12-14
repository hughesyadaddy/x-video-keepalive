// Entry point: waits for settings, then installs modules once when enabled on this site.
import { onConference } from './conference.js';
import { resolveSettings } from '../shared/settings.js';
import { applySettings, enabled, teardownUI } from './enable.js';
import { S } from './state.js';
import { installShadowHook } from './shadow.js';
import { installInput, installPointerTracking } from './input.js';
import { installFrames } from './frames.js';
import { installScrollLock } from './scroll.js';
import { installWindowed } from './windowed.js';
import { installOwnership } from './ownership.js';
import { installAutoplay } from './autoplay.js';
import { installWatch } from './watch.js';
import { installTopGuard } from './toplayer.js';
import { installButton } from './button.js';
import { installKeys } from './keys.js';
import { installOffscreen } from './offscreen.js';
import { installGuard } from './guard.js';
import { installTrace } from './trace.js';

if (!window.__xVideoKeepalive) {
  window.__xVideoKeepalive = true;
  let installed = false;
  let cfgReady = false;

  const installAll = () => {
    if (installed) return;
    installed = true;
    window.__xvkActive = true;
    installShadowHook();
    installInput();
    installFrames();
    installScrollLock();
    installWindowed();
    installAutoplay();
    installOwnership();
    installWatch();
    installTopGuard();
    installPointerTracking();
    installButton();
    installKeys();
    installOffscreen();
    installGuard();
    installTrace();
  };

  const stopAll = () => {
    window.__xvkActive = false;
    if (!installed) return;
    teardownUI();
  };

  const onSettings = (cfg) => {
    cfgReady = true;
    const wasOn = installed && enabled();
    applySettings(cfg);
    if (enabled()) {
      installAll();
    } else {
      window.__xvkActive = false;
      stopAll();
      if (wasOn) teardownUI();
    }
  };

  document.addEventListener('xvk-config', (e) => {
    try {
      onSettings(JSON.parse(e.detail));
    } catch (_) {}
  });

  const pre = window.__XVK_PRELOAD_CFG__;
  if (typeof pre === 'string') {
    try {
      delete window.__XVK_PRELOAD_CFG__;
      onSettings(JSON.parse(pre));
    } catch (_) {
      onSettings(resolveSettings({}, location.hostname, location.href));
    }
  } else {
    onSettings(resolveSettings({}, location.hostname, location.href));
  }
  document.dispatchEvent(new Event('xvk-hello'));
}