// WebRTC and other live MediaStream video: not file/HLS playback; leave it to the site.
export const isLiveMedia = (v) => {
  try {
    return v instanceof HTMLVideoElement && v.srcObject != null;
  } catch (_) {
    return false;
  }
};