// Entry point: runs once per frame and installs every module in the old listener-registration order.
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
}
