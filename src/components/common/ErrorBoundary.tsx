import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitleEn?: string;
  fallbackTitleAr?: string;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const isAr = typeof document !== 'undefined' && document.documentElement.lang === 'ar';
      const title = isAr
        ? this.props.fallbackTitleAr || 'تعذر تحميل هذا المكون حالياً'
        : this.props.fallbackTitleEn || 'Component preview temporarily unavailable';
      const retryLabel = isAr ? 'إعادة المحاولة' : 'Reload Component';

      return (
        <div
          className={`rounded-2xl bg-white border border-outline-variant text-center flex flex-col items-center justify-center gap-3 ${
            this.props.compact ? 'p-5 min-h-[180px]' : 'p-8 min-h-[260px]'
          }`}
          role="alert"
        >
          <div className="w-10 h-10 rounded-xl bg-burgundy-container text-burgundy flex items-center justify-center">
            <AlertCircle className="w-5 h-5" />
          </div>
          <p className="text-xs font-heading font-bold text-charcoal">{title}</p>
          <button
            type="button"
            onClick={this.handleReset}
            className="px-3.5 py-2 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{retryLabel}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
