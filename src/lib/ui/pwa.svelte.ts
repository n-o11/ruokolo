import { base } from '$app/paths';
import { dev } from '$app/environment';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const pwa = $state({ ready: false, waiting: false, installAvailable: false, standalone: false, error: false, scopeConflict: false });
let registration: ServiceWorkerRegistration | undefined;
let prompt: InstallPrompt | undefined;
let reloadRequested = false;

function ownsWorker(worker: ServiceWorker) {
  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel();
    const finish = (owned: boolean) => {
      window.clearTimeout(timer);
      channel.port1.close();
      resolve(owned);
    };
    const timer = window.setTimeout(() => finish(false), 2000);
    channel.port1.onmessage = (event) => finish(event.data === 'eatpattern-shell');
    try { worker.postMessage('eatpattern:identify', [channel.port2]); }
    catch { finish(false); }
  });
}

async function openRegistration(serviceWorker: ServiceWorkerContainer) {
  const scope = new URL(base + '/', location.origin).href;
  const script = new URL(base + '/service-worker.js', location.origin).href;
  const existing = await serviceWorker.getRegistration(scope);
  if (existing?.scope === scope) {
    const worker = existing.active ?? existing.waiting ?? existing.installing;
    if (!worker || worker.scriptURL !== script || !(await ownsWorker(worker))) {
      pwa.scopeConflict = true;
      return undefined;
    }
    return existing;
  }
  return serviceWorker.register(script, { scope, type: 'module', updateViaCache: 'none' });
}

export function initializePwa() {
  const updateStandalone = () => {
    pwa.standalone = matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  };
  updateStandalone();

  function savePrompt(event: Event) {
    event.preventDefault();
    prompt = event as InstallPrompt;
    pwa.installAvailable = true;
  }
  function installed() {
    prompt = undefined;
    pwa.installAvailable = false;
    updateStandalone();
  }
  window.addEventListener('beforeinstallprompt', savePrompt);
  window.addEventListener('appinstalled', installed);

  let disposeWorker = () => {};
  if (!dev && 'serviceWorker' in navigator) {
    const serviceWorker = navigator.serviceWorker;
    let mounted = true;
    const controllerChanged = () => {
      if (reloadRequested) location.reload();
    };
    const check = () => {
      if (document.visibilityState === 'visible') void registration?.update().catch(() => undefined);
    };
    serviceWorker.addEventListener('controllerchange', controllerChanged);
    document.addEventListener('visibilitychange', check);
    void openRegistration(serviceWorker).then((registered) => {
      if (!mounted || !registered) return;
      registration = registered;
      const sync = () => {
        pwa.waiting = Boolean(registered.waiting);
        pwa.ready = registered.active?.state === 'activated';
      };
      const watch = () => {
        const worker = registered.installing ?? registered.active;
        worker?.addEventListener('statechange', sync);
      };
      registered.addEventListener('updatefound', watch);
      watch();
      sync();
      void serviceWorker.ready.then(sync);
      void registered.update().catch(() => undefined);
      disposeWorker = () => {
        registered.removeEventListener('updatefound', watch);
        serviceWorker.removeEventListener('controllerchange', controllerChanged);
        document.removeEventListener('visibilitychange', check);
        mounted = false;
      };
    }).catch(() => { if (mounted) pwa.error = true; });
    disposeWorker = () => {
      mounted = false;
      serviceWorker.removeEventListener('controllerchange', controllerChanged);
      document.removeEventListener('visibilitychange', check);
    };
  }
  return () => {
    disposeWorker();
    window.removeEventListener('beforeinstallprompt', savePrompt);
    window.removeEventListener('appinstalled', installed);
  };
}

export async function installRuokolo() {
  if (!prompt) return;
  const pending = prompt;
  prompt = undefined;
  pwa.installAvailable = false;
  await pending.prompt();
  await pending.userChoice;
}

export function acceptUpdate() {
  const waiting = registration?.waiting;
  if (!waiting) return false;
  reloadRequested = true;
  if (!navigator.serviceWorker.controller) {
    waiting.addEventListener('statechange', () => {
      if (waiting.state === 'activated' && reloadRequested) location.reload();
    });
  }
  waiting.postMessage('eatpattern:activate-update');
  return true;
}
