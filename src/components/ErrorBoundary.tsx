import React from 'react';
import { RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-center gap-6"
          style={{ background: '#ece4d8', color: '#2f241c' }}
        >
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-black/5">
            <RotateCcw size={28} />
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            aria-label="Reload"
            className="min-h-[48px] px-8 rounded-2xl font-bold text-white flex items-center gap-2 transition-transform active:scale-95"
            style={{ background: '#c95c3f' }}
          >
            <RotateCcw size={20} />
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
