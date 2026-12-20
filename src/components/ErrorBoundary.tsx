import React from "react";

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Tactile UI error", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="h-screen flex items-center justify-center bg-[#0B0B0C] p-8">
        <div className="max-w-md w-full rounded-xl border border-[#32323A] bg-[#111113] p-6">
          <h1 className="text-lg font-semibold text-[#F2F2F5]">Tactile hit an error</h1>
          <p className="text-sm text-[#B4B4BE] mt-2">
            Your settings are safe. Reload the window to continue.
          </p>
          <pre className="mt-4 max-h-40 overflow-auto rounded-lg bg-[#0B0B0C] border border-[#222226] p-3 font-mono text-[11px] text-[#9A9AA6] whitespace-pre-wrap">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 h-9 px-4 rounded-lg bg-[#F2F2F5] text-[#0B0B0C] text-xs font-semibold"
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}
