import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          size?: 'normal' | 'flexible' | 'compact';
          language?: string;
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

interface CloudflareTurnstileWidgetProps {
  siteKey: string;
  resetTrigger: number;
  onTokenChange: (token: string | null) => void;
}

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';

export function CloudflareTurnstileWidget({
  siteKey,
  resetTrigger,
  onTokenChange,
}: CloudflareTurnstileWidgetProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'verified' | 'error'>('loading');
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const updateScale = () => {
      const avail = el.clientWidth;
      if (avail > 0 && avail < 304) {
        setScale(Math.max(0.76, (avail - 2) / 302));
      } else {
        setScale(1);
      }
    };
    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(updateScale);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;

    function mountWidget() {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup error
        }
        widgetIdRef.current = null;
      }
      setStatus('ready');
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: 'light',
        size: 'normal',
        language: 'id',
        callback: (token: string) => {
          if (cancelled) return;
          setStatus('verified');
          onTokenChange(token);
        },
        'expired-callback': () => {
          if (cancelled) return;
          setStatus('ready');
          onTokenChange(null);
        },
        'error-callback': () => {
          if (cancelled) return;
          setStatus('error');
          onTokenChange(null);
        },
      });
    }

    if (window.turnstile) {
      mountWidget();
    } else {
      let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      const onLoad = () => mountWidget();
      const onErr = () => {
        if (!cancelled) {
          setStatus('error');
          onTokenChange(null);
        }
      };
      script.addEventListener('load', onLoad);
      script.addEventListener('error', onErr);
      return () => {
        cancelled = true;
        script?.removeEventListener('load', onLoad);
        script?.removeEventListener('error', onErr);
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // Ignore
          }
        }
      };
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore
        }
      }
    };
  }, [siteKey, onTokenChange]);

  useEffect(() => {
    if (resetTrigger > 0 && widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
        setStatus('ready');
        onTokenChange(null);
      } catch {
        // Ignore
      }
    }
  }, [resetTrigger, onTokenChange]);

  const scaledHeight = Math.ceil(66 * scale);

  return (
    <div className="p-2.5 sm:p-3 rounded-2xl bg-[#FFF9E6] border-2 border-amber-200/90 space-y-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#1E3A5F] min-w-0 truncate">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="truncate">Keamanan Cloudflare</span>
        </span>
        <span
          className={`shrink-0 text-[10px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${
            status === 'verified'
              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
              : status === 'error'
                ? 'bg-rose-100 text-rose-700 border border-rose-200'
                : 'bg-white text-slate-500 border border-amber-200'
          }`}
        >
          {status === 'verified'
            ? 'Terverifikasi'
            : status === 'error'
              ? 'Gagal Muat'
              : status === 'loading'
                ? 'Memuat...'
                : 'Wajib Cek'}
        </span>
      </div>
      <div
        ref={wrapperRef}
        className="w-full flex justify-center overflow-hidden"
        style={{ height: `${scaledHeight}px` }}
      >
        <div
          style={{
            width: '300px',
            height: '66px',
            transform: `scale(${scale})`,
            transformOrigin: 'top center',
          }}
          className="shrink-0 flex items-center justify-center rounded-xl overflow-hidden"
        >
          <div ref={containerRef} className="w-[300px] h-[65px] flex items-center justify-center" />
        </div>
      </div>
    </div>
  );
}
