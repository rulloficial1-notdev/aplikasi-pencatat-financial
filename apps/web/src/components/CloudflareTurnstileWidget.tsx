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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'verified' | 'error'>('loading');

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
        size: 'flexible',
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

  return (
    <div className="p-3 rounded-2xl bg-[#FFF9E6] border border-amber-200 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#1E3A5F]">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
          Keamanan Cloudflare Turnstile
        </span>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            status === 'verified'
              ? 'bg-emerald-100 text-emerald-700'
              : status === 'error'
                ? 'bg-rose-100 text-rose-700'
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
      <div ref={containerRef} className="w-full flex justify-center min-h-[65px] items-center overflow-hidden" />
    </div>
  );
}
