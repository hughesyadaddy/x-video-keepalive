// Master and per-site on/off: every playback hook checks `enabled()`; turning off tears down UI state.
import { S } from './state.js';
import { leaveWindowed } from './windowed.js';
import { closeMedia } from './media.js';
import { hideBtn } from './button.js';

export const enabled = () => S.cfg.e !== false;

export const applySettings = (cfg) => {
  Object.assign(S.cfg, cfg);
  if (!enabled()) teardownUI();
};

export const teardownUI = () => {
  try {
    if (S.win) leaveWindowed();
  } catch (_) {}
  try {
    closeMedia();
  } catch (_) {}
  hideBtn();
};