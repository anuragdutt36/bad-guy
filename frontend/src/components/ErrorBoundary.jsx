import React from 'react';
import { ShieldAlert, RotateCcw, Trash2 } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[BADGUY. ERROR BOUNDARY INTERCEPT]', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      // ignore
    }
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F1EA] text-[#111111] flex flex-col justify-between selection:bg-[#D4FF00] selection:text-[#111111] p-4 sm:p-8">
          <div className="max-w-xl mx-auto w-full my-auto relative">
            {/* HARD BRUTAL SHADOW */}
            <div className="absolute inset-0 bg-[#111111] translate-x-3 translate-y-3" />

            {/* ERROR THERMAL RECEIPT */}
            <div className="relative bg-white border-2 border-[#2D2D2D] p-6 sm:p-8">
              <div className="bg-[#FF4D00] text-white border-2 border-[#2D2D2D] p-3 font-mono-tech text-xs font-extrabold flex items-center justify-between mb-4">
                <span className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 stroke-[3]" />
                  SYS_ERR // EXECUTION_HALTED
                </span>
                <span className="bg-[#111111] text-[#D4FF00] px-2 py-0.5 text-[10px]">
                  CRITICAL_GUARD
                </span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-[#111111] leading-none mb-2">
                APPLICATION EXCEPTION INTERCEPTED
              </h1>
              <p className="font-mono-tech text-xs text-[#111111]/70 mb-4">
                A client runtime error was prevented from causing a white screen. All system parameters are preserved.
              </p>

              <div className="bg-[#111111] text-[#D4FF00] p-4 border-2 border-[#2D2D2D] font-mono-tech text-xs overflow-x-auto mb-6">
                <div className="text-[#FF4D00] font-bold mb-1">// ERROR DIAGNOSTIC:</div>
                <div className="text-white whitespace-pre-wrap break-all">
                  {this.state.error?.message || String(this.state.error || 'Unknown Error')}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="brutal-btn bg-[#D4FF00] hover:bg-[#c8f000] text-[#111111] border-2 border-[#2D2D2D] p-3 font-mono-tech text-xs font-extrabold uppercase flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  RELOAD APP
                </button>
                <button
                  type="button"
                  onClick={this.handleReset}
                  className="brutal-btn bg-white hover:bg-[#FF4D00] hover:text-white text-[#111111] border-2 border-[#2D2D2D] p-3 font-mono-tech text-xs font-extrabold uppercase flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  RESET SESSION & REBOOT
                </button>
              </div>
            </div>
          </div>
          <div className="text-center font-mono-tech text-xs text-[#111111]/50 mt-4">
            BADGUY. // HIGH-AVAILABILITY FAILSAFE PROTOCOL
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
