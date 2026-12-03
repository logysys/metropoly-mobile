/**
 * Native glue injected into the bundled Monopoly Rush web build (see scripts/build-web.mjs).
 * The game itself stays a normal web app; this file only adds what a phone app needs:
 * status bar + splash, the Android back button, deep links from monopolyrush.com, and
 * pause/resume hooks, and native haptics.
 */
import { App, type URLOpenListenerEvent } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

// monopolyrush.com is the current site; wriest.com is the old address, still recognised in shared links.
const PUBLIC_HOSTS = ['monopolyrush.com', 'www.monopolyrush.com', 'wriest.com', 'www.wriest.com'];
const platform = Capacitor.getPlatform(); // 'ios' | 'android' | 'web'

document.documentElement.classList.add('native-app', `platform-${platform}`);

async function setupChrome() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: Style.Light }); // light icons on the dark navy bar
    if (platform === 'android') {
      await StatusBar.setOverlaysWebView({ overlay: false });
      await StatusBar.setBackgroundColor({ color: '#0f1726' });
    }
  } catch {
    // older OS versions: keep the default bar
  }
}

let splashHidden = false;
function hideSplash() {
  if (splashHidden) return;
  splashHidden = true;
  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined);
  // Android 12+ sometimes ignores the first hide() while the system splash is still
  // animating in; a second call a moment later is a no-op when the first one worked.
  setTimeout(() => void SplashScreen.hide({ fadeOutDuration: 0 }).catch(() => undefined), 700);
}

/** Map https://monopolyrush.com/<path>?room=CODE#/route to the same place inside the bundled app. */
export function localTarget(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const isWeb = (u.protocol === 'https:' || u.protocol === 'http:') && PUBLIC_HOSTS.includes(u.hostname);
  const isScheme = u.protocol === 'metropoly:';
  if (!isWeb && !isScheme) return null;
  // metropoly://room/ABCD  →  /?room=ABCD
  if (isScheme) {
    const parts = `${u.host}${u.pathname}`.split('/').filter(Boolean);
    if ((parts[0] === 'room' || parts[0] === 'watch') && parts[1]) return `/?${parts[0]}=${encodeURIComponent(parts[1])}`;
    return '/';
  }
  const path = u.pathname === '' ? '/' : u.pathname;
  return `${path}${u.search}${u.hash}`;
}

function openDeepLink(url: string | undefined) {
  if (!url) return;
  const target = localTarget(url);
  if (!target) return;
  const here = `${location.pathname}${location.search}${location.hash}`;
  if (target === here) return;
  // Hash-only change keeps the running game; anything else reloads the page at the new spot.
  const t = new URL(target, location.origin);
  if (t.pathname === location.pathname && t.search === location.search && t.hash) location.hash = t.hash;
  else location.assign(target);
}

/** Native haptics for the game (it falls back to navigator.vibrate in browsers): short ticks are light taps, longer patterns a medium thump. */
function setupHaptics() {
  if (!Capacitor.isNativePlatform()) return;
  (window as unknown as { m3dNativeHaptic?: (p: number | number[]) => void }).m3dNativeHaptic = (pattern) => {
    const total = Array.isArray(pattern) ? pattern.reduce((a, b) => a + b, 0) : pattern;
    const style = total <= 12 ? ImpactStyle.Light : total <= 40 ? ImpactStyle.Medium : ImpactStyle.Heavy;
    void Haptics.impact({ style }).catch(() => undefined);
  };
}

const modalOpen = () => {
  const m = document.getElementById('modal');
  return !!m && !m.classList.contains('hidden');
};
const overlayState = () => `${modalOpen()}|${document.querySelectorAll('.sheet-head').length}|${document.querySelectorAll('[role="dialog"]').length}`;

async function onBack(canGoBack: boolean) {
  // 0. The game's own layers (Go Board panels, build drawer, tour, dialogs) answer first, newest on top.
  const handlers = (window as unknown as { m3dBackHandlers?: Array<() => boolean> }).m3dBackHandlers;
  if (handlers) {
    for (let i = handlers.length - 1; i >= 0; i--) {
      try {
        if (handlers[i]()) return;
      } catch {
        // a broken handler must never trap the back button
      }
    }
  }
  // 1. Close whatever is open (modal, chat/trade sheet, admin panel): the game already does this on Escape.
  const before = overlayState();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await new Promise((r) => requestAnimationFrame(() => r(null)));
  if (overlayState() !== before) return;
  // 2. Account / admin screens are hash routes (#/dashboard, #/admin, ...).
  if (location.hash.startsWith('#/')) {
    if (canGoBack) history.back();
    else location.hash = '';
    return;
  }
  // 3. Static pages (How to play, FAQ, Privacy, ...).
  if (location.pathname !== '/' && location.pathname !== '/index.html') {
    if (canGoBack) history.back();
    else location.assign('/');
    return;
  }
  // 4. Home / board: send the app to the background rather than killing a live table.
  await App.minimizeApp();
}

async function main() {
  void setupChrome();
  setupHaptics();
  // Keep the splash up until the game has booted (main.ts adds .app-ready), so the
  // crawlable landing markup in index.html never flashes on slow phones.
  const root = document.documentElement;
  if (root.classList.contains('app-ready')) hideSplash();
  else {
    const mo = new MutationObserver(() => {
      if (root.classList.contains('app-ready')) {
        mo.disconnect();
        setTimeout(hideSplash, 150);
      }
    });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  setTimeout(hideSplash, 8000); // never leave the splash up

  if (!Capacitor.isNativePlatform()) return;
  if (platform === 'android') {
    void App.addListener('backButton', ({ canGoBack }) => void onBack(canGoBack));
  }
  void App.addListener('appUrlOpen', (e: URLOpenListenerEvent) => openDeepLink(e.url));
  try {
    const launch = await App.getLaunchUrl();
    // getLaunchUrl() keeps returning the same URL after we reload into it: handle it once.
    if (launch?.url && sessionStorage.getItem('m3d-launch-url') !== launch.url) {
      sessionStorage.setItem('m3d-launch-url', launch.url);
      openDeepLink(launch.url);
    }
  } catch {
    // no launch URL
  }
  // Let the game know when the app is backgrounded (it already listens to visibilitychange/pagehide).
  void App.addListener('appStateChange', ({ isActive }) => {
    document.documentElement.classList.toggle('app-background', !isActive);
  });
}

void main();
