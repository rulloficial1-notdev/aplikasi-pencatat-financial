import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportAppError } from '../lib/errorReporter';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    void reportAppError({
      source: 'react_boundary',
      message: error.message || 'React render error',
      stack: `${error.stack || ''}\n${info.componentStack || ''}`.trim(),
      userId: null,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FFF9E6] px-4">
          <div className="w-full max-w-sm rounded-3xl border-[2.5px] border-[#1E3A5F] bg-white p-6 text-center shadow-[0_6px_0_#1E3A5F]">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border-[2.5px] border-[#1E3A5F] bg-[#FFB7D5]">
              <svg
                viewBox="0 0 24 24"
                className="h-6 w-6 text-[#1E3A5F]"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v4" />
                <path d="M12 16h.01" />
              </svg>
            </div>
            <h2 className="text-base font-extrabold text-[#1E3A5F]">
              Ups, Ada Kendala Tampilan
            </h2>
            <p className="mt-1.5 text-xs font-medium text-[#1E3A5F]/75">
              Aplikasi mengalami gangguan sementara. Yuk muat ulang agar kembali normal.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 w-full rounded-2xl border-[2.5px] border-[#1E3A5F] bg-[#B8E0F6] px-4 py-2.5 text-sm font-extrabold text-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none transition-all"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
