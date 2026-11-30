function mountVniteSmoothScroll({ styles, initialConfig, instanceKey, applyKey }) {
  window[instanceKey]?.();

  const root = document.documentElement;
  const styleEl = document.createElement('style');
  styleEl.id = 'vso-styles';
  styleEl.textContent = styles;
  document.head.append(styleEl);

  let scrollTimer = 0;
  let hoverGuardEnabled = Boolean(initialConfig?.suppressHoverWhileScrolling);

  function applyConfig(cfg) {
    const c = cfg || {};
    root.setAttribute('data-vso-gpu', c.enableGpuScrollPipeline !== false ? '1' : '0');
    root.setAttribute('data-vso-glass', c.enableLiquidGlassTheme !== false ? '1' : '0');
    hoverGuardEnabled = c.suppressHoverWhileScrolling !== false;
    root.setAttribute('data-vso-hover-guard', hoverGuardEnabled ? '1' : '0');
    if (!hoverGuardEnabled) {
      root.classList.remove('vso-scrolling');
      if (scrollTimer) {
        clearTimeout(scrollTimer);
        scrollTimer = 0;
      }
    }
  }

  function markScrolling() {
    if (!hoverGuardEnabled) return;
    if (!root.classList.contains('vso-scrolling')) {
      root.classList.add('vso-scrolling');
    }
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      scrollTimer = 0;
      root.classList.remove('vso-scrolling');
    }, 160);
  }

  function clearScrolling() {
    if (scrollTimer) {
      clearTimeout(scrollTimer);
      scrollTimer = 0;
    }
    root.classList.remove('vso-scrolling');
  }

  window.addEventListener('wheel', markScrolling, { capture: true, passive: true });
  window.addEventListener('scroll', markScrolling, { capture: true, passive: true });
  window.addEventListener('blur', clearScrolling);

  applyConfig(initialConfig);
  window[applyKey] = applyConfig;

  window[instanceKey] = () => {
    window.removeEventListener('wheel', markScrolling, { capture: true });
    window.removeEventListener('scroll', markScrolling, { capture: true });
    window.removeEventListener('blur', clearScrolling);
    clearScrolling();
    root.removeAttribute('data-vso-gpu');
    root.removeAttribute('data-vso-glass');
    root.removeAttribute('data-vso-hover-guard');
    styleEl.remove();
    delete window[applyKey];
    delete window[instanceKey];
  };
}
