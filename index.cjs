'use strict';

const { app, BrowserWindow } = require('electron');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

const INSTANCE_KEY = '__vniteSmoothScrollCleanup';
const APPLY_KEY = '__vniteSmoothScrollApply';

let disposePlugin = null;

function normalizeConfig(raw) {
  const cfg = raw && typeof raw === 'object' ? raw : {};
  return {
    enableGpuScrollPipeline: cfg.enableGpuScrollPipeline ?? true,
    suppressHoverWhileScrolling: cfg.suppressHoverWhileScrolling ?? true,
    enableLiquidGlassTheme: cfg.enableLiquidGlassTheme ?? true,
    optimizeAppearanceConfig: cfg.optimizeAppearanceConfig ?? true,
    disableAutoScan: cfg.disableAutoScan ?? false
  };
}

async function applyConfigDbOptimizations(api, cfg) {
  if (!api?.ConfigDB) return;

  if (cfg.optimizeAppearanceConfig) {
    try {
      const scrollBlur = await api.ConfigDB.getConfigValue('appearances.scrollbar.blur');
      if (typeof scrollBlur !== 'number' || scrollBlur !== 0) {
        await api.ConfigDB.setConfigValue('appearances.scrollbar.blur', 0);
      }
      for (const mode of ['dark', 'light']) {
        const blur = await api.ConfigDB.getConfigValue(`appearances.glass.${mode}.blur`);
        if (typeof blur === 'number' && blur > 16) {
          await api.ConfigDB.setConfigValue(`appearances.glass.${mode}.blur`, 16);
        }
      }
    } catch (err) {
      console.warn('[SmoothScroll] Appearance ConfigDB tuning skipped:', err?.message || err);
    }
  }

  if (cfg.disableAutoScan) {
    try {
      const interval = await api.ConfigDB.getConfigValue('game.scanner.interval');
      if (interval !== 0) {
        await api.ConfigDB.setConfigValue('game.scanner.interval', 0);
      }
    } catch (err) {
      console.warn('[SmoothScroll] Scanner interval update skipped:', err?.message || err);
    }
  }
}

async function activate(api) {
  if (disposePlugin) return;

  const rendererFile = path.join(app.getAppPath(), 'out', 'renderer', 'index.html');
  const mountSource = readFileSync(path.join(__dirname, 'renderer.js'), 'utf8').trim();
  const styles = readFileSync(path.join(__dirname, 'smooth-scroll.css'), 'utf8');

  let currentCfg = normalizeConfig(await api.PluginDB.getValue('#all', {}));
  let lastSig = JSON.stringify(currentCfg);
  await applyConfigDbOptimizations(api, currentCfg);

  const windows = new Map();

  function isRenderer(rawUrl) {
    try {
      const url = new URL(rawUrl);
      return !path.relative(rendererFile, fileURLToPath(url));
    } catch {
      return false;
    }
  }

  function buildMountScript(cfg) {
    return `(${mountSource})(${JSON.stringify({
      styles,
      initialConfig: cfg,
      instanceKey: INSTANCE_KEY,
      applyKey: APPLY_KEY
    })})`;
  }

  async function syncConfigAndUpdateAll(forceMount = false) {
    const nextCfg = normalizeConfig(await api.PluginDB.getValue('#all', {}));
    const sig = JSON.stringify(nextCfg);
    if (sig !== lastSig) {
      currentCfg = nextCfg;
      lastSig = sig;
      await applyConfigDbOptimizations(api, currentCfg);
    }
    const updateScript = `window[${JSON.stringify(APPLY_KEY)}] ? window[${JSON.stringify(APPLY_KEY)}](${JSON.stringify(currentCfg)}) : (${mountSource})(${JSON.stringify({ styles, initialConfig: currentCfg, instanceKey: INSTANCE_KEY, applyKey: APPLY_KEY })})`;
    for (const [contents, st] of windows) {
      if (contents.isDestroyed() || !isRenderer(contents.getURL())) continue;
      st.pending = contents.executeJavaScript(forceMount ? buildMountScript(currentCfg) : updateScript).catch((err) => {
        if (!contents.isDestroyed()) console.warn('[SmoothScroll] Update failed:', err?.message || err);
      });
    }
  }

  function watchWindow(win) {
    const contents = win.webContents;
    if (windows.has(contents) || contents.isDestroyed()) return;
    const state = { pending: null };
    const install = () => {
      if (!isRenderer(contents.getURL())) return;
      state.pending = contents.executeJavaScript(buildMountScript(currentCfg)).catch((err) => {
        if (!contents.isDestroyed()) console.warn('[SmoothScroll] Inject failed:', err?.message || err);
      });
    };
    const onFocus = () => {
      syncConfigAndUpdateAll(false).catch(() => {});
    };
    const forget = () => windows.delete(contents);
    state.detach = () => {
      contents.removeListener('did-finish-load', install);
      contents.removeListener('destroyed', forget);
      win.removeListener('focus', onFocus);
    };
    windows.set(contents, state);
    contents.on('did-finish-load', install);
    contents.once('destroyed', forget);
    win.on('focus', onFocus);
    if (!contents.isLoadingMainFrame()) install();
  }

  const onCreated = (_ev, win) => watchWindow(win);
  app.on('browser-window-created', onCreated);
  BrowserWindow.getAllWindows().forEach(watchWindow);

  disposePlugin = async () => {
    app.removeListener('browser-window-created', onCreated);
    const entries = Array.from(windows);
    entries.forEach(([, st]) => st.detach());
    windows.clear();
    await Promise.allSettled(
      entries.map(async ([contents, st]) => {
        await st.pending;
        if (!contents.isDestroyed() && isRenderer(contents.getURL())) {
          await contents.executeJavaScript(`window[${JSON.stringify(INSTANCE_KEY)}]?.()`);
        }
      })
    );
  };
}

async function deactivate() {
  if (!disposePlugin) return;
  const fn = disposePlugin;
  disposePlugin = null;
  await fn();
}

module.exports = { activate, deactivate };
