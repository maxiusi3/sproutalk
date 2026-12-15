/**
 * [INPUT]: 依赖浏览器 navigator.serviceWorker、window.location.search 与 Vite 生产环境标志
 * [OUTPUT]: 导出 shouldRegisterServiceWorker 与 registerAppServiceWorker
 * [POS]: src/game 的轻量 PWA 生命周期注册器，仅在生产环境注册 ./sw.js 以提供 iPad 离线与秒开缓存
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export function shouldRegisterServiceWorker(opts: {
  readonly isProd: boolean;
  readonly search?: string;
  readonly hasServiceWorker: boolean;
}): boolean {
  if (!opts.isProd || !opts.hasServiceWorker) return false;
  if (opts.search) {
    try {
      const params = new URLSearchParams(opts.search);
      const disabled = params.get('nosw');
      if (disabled === '1' || disabled === 'true') return false;
    } catch {
      // Ignore malformed search strings.
    }
  }
  return true;
}

export function registerAppServiceWorker(): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  const hasSw = 'serviceWorker' in navigator && typeof navigator.serviceWorker?.register === 'function';
  if (
    !shouldRegisterServiceWorker({
      isProd: Boolean(import.meta.env?.PROD),
      search: window.location?.search ?? '',
      hasServiceWorker: hasSw,
    })
  ) {
    return;
  }

  const register = (): void => {
    void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Silent fallback when SW registration is blocked by private browsing or host policy.
    });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
