// Keyboard handling: the keydown capture handler, keypress/keyup swallow, and click-to-toggle-play.
import { nativePause } from './config.js';
import { S } from './state.js';
import { log, tag } from './log.js';
import { isTextField } from './input.js';
import { windowedVideo, isWindowed } from './windowed.js';
import { stopHold } from './audio.js';
import { closeMedia, openMedia, mediaUnderPointer } from './media.js';
import { grown, frameUnderPointer, videoFrames } from './frames.js';
import { videoUnderPointer, targetVideo } from './targeting.js';
import { scheduleOffscreenCheck } from './offscreen.js';
import { handleShortcut, isShortcut } from './shortcuts.js';
import { playOrMuted } from './autoplay.js';
import { isLiveMedia } from './live.js';
import { enabled } from './enable.js';

// Click on the picture toggles play/pause. Chrome's native player only starts from its
// control bar; sites add click-to-play themselves and some (sotwe) re-render on the click,
// which pulls a windowed <video> out of the overlay. A windowed video's click is claimed
// here before the site sees it; an in-page click toggles only if nothing else reacted.
const togglePlay = (v) => {
  if (v.paused) playOrMuted(v);
  else { stopHold(v); nativePause.call(v); }
};

export const installKeys = () => {
  // Keyboard shortcuts on every video. Ours run first and X's player never sees them.
  addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || e.metaKey || e.ctrlKey || e.altKey || isTextField(e.target, e)) return;
      if (document.fullscreenElement) return; // X's native fullscreen: leave the browser's keys alone
      const key = e.key;
      // F is about the video under the cursor and nothing else (or the windowed one, to
      // leave); every other key falls back to the focused or playing video.
      const isF = key === 'f' || key === 'F';
      if (key === 'Escape' && S.overlay) { // an expanded image or GIF: Esc leaves, nothing else sees it
        closeMedia();
        e.preventDefault();
        e.stopImmediatePropagation();
        S.claimed.add(key);
        return;
      }
      // One of our iframes is expanded and keyboard focus stayed out here: every shortcut is about its video.
      if (grown.size && !S.win && !S.overlay && key !== 'Escape' && isShortcut(key)) {
        const f = [...grown.keys()].pop();
        let sent = false;
        try { f.contentWindow.postMessage({ xvk: 'key', key }, '*'); sent = true; } catch (_) {}
        if (sent) {
          log('key', { key, target: 'frame', handled: true });
          e.preventDefault();
          e.stopImmediatePropagation();
          S.claimed.add(key);
          return;
        }
      }
      if (!enabled()) return;
      const v = isF ? windowedVideo() || videoUnderPointer() : targetVideo();
      // No video under the pointer: F expands the image or GIF that is.
      if (isF && !v && !S.win) {
        const done = S.overlay ? closeMedia() : openMedia(mediaUnderPointer());
        if (done) {
          log('key', { key, target: 'media', handled: true });
          e.preventDefault();
          e.stopImmediatePropagation();
          S.claimed.add(key);
          return;
        }
      }
      let handled = false;
      if (key === 'Escape' && grown.size) {
        // an iframe of ours is expanded and keyboard focus is out here: tell it to leave
        grown.forEach((_, f) => { try { f.contentWindow.postMessage({ xvk: 'key', key }, '*'); handled = true; } catch (_) {} });
      }
      if (!v && (isF || isShortcut(key)) && (S.mx >= 0 || S.ptrFrame)) {
        // F or M with the pointer over an iframe that does not have keyboard focus (a RedGifs embed in a
        // Reddit post): hand the key to that frame. Feeds lay their own link over the embed, so the
        // iframe is usually not the top element; the biggest frame box holding the pointer wins.
        const f = frameUnderPointer();
        // F always goes in; any other shortcut only to a frame that said it holds a video.
        // The pointer is physically inside the frame (it told us so) even if it never announced a
        // video, so send it anyway: the frame ignores a key that has no video to act on.
        if (f && f.contentWindow && (isF || videoFrames.has(f) || S.ptrFrame === f)) { try { f.contentWindow.postMessage({ xvk: 'key', key }, '*'); handled = true; } catch (_) {} }
      }
      if (v) {
        const win = isWindowed(v);
        handled = handleShortcut(v, key, { win });
      }
      log('key', { key, target: tag(e.target), active: tag(document.activeElement), pageFocused: document.hasFocus(), hasVideo: !!v, handled });
      if (handled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        S.claimed.add(key);
      } else {
        scheduleOffscreenCheck();
      }
    },
    true
  );
  // Some players act on keypress/keyup instead of keydown; swallow those too for keys we took.
  ['keypress', 'keyup'].forEach((t) =>
    addEventListener(
      t,
      (e) => {
        if (!S.claimed.has(e.key)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (t === 'keyup') S.claimed.delete(e.key);
      },
      true
    )
  );

  addEventListener(
    'click',
    (e) => {
      const v = e.composedPath ? e.composedPath()[0] : e.target; // through shadow roots
      if (!enabled() || !e.isTrusted || !(v instanceof HTMLVideoElement) || (!v.controls && !isWindowed(v)) || isLiveMedia(v)) return;
      const r = v.getBoundingClientRect();
      if (!isWindowed(v) && e.clientY > r.bottom - 48) return; // native control bar
      const wasPaused = v.paused;
      if (isWindowed(v)) e.stopImmediatePropagation();
      setTimeout(() => {
        if (v.isConnected && v.paused === wasPaused) togglePlay(v);
      }, 150);
    },
    true
  );
};
