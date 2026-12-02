/* Play only videos currently visible; keep native playback controls available. */
(() => {
  const videos = [...document.querySelectorAll('video')];
  const visible = new Set();
  const resumeOnReturn = new Set();
  for (const video of videos) {
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
  }
  if (!('IntersectionObserver' in window)) return;

  function playVisible(video) {
    if (!visible.has(video) || document.hidden || video.ended) return;
    const request = video.play();
    if (request) request.then(() => {
      // Scrolling away while the video loads must not leave it playing offscreen.
      if (!visible.has(video) || document.hidden) video.pause();
    }).catch(() => {}); // Native controls remain available if autoplay is blocked.
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const video = entry.target;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.25) {
        if (!visible.has(video)) {
          visible.add(video);
          playVisible(video);
        }
      } else {
        visible.delete(video);
        resumeOnReturn.delete(video);
        video.pause();
      }
    }
  }, {threshold: [0, 0.25]});
  videos.forEach(video => observer.observe(video));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      for (const video of visible) {
        if (!video.paused) resumeOnReturn.add(video);
        video.pause();
      }
    } else {
      for (const video of resumeOnReturn) playVisible(video);
      resumeOnReturn.clear();
    }
  });
})();
