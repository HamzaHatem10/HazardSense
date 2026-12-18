import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('HazardSense ErrorBoundary caught error:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-severity-critical/40 p-6 flex flex-col items-center justify-center text-center gap-3"
        >
          <AlertTriangle className="w-8 h-8 text-severity-critical" aria-hidden="true" />
          <div className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {this.props.fallbackTitle || 'Section failed to render'}
          </div>
          <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-semibold hover:bg-navy/90"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
