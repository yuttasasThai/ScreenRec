import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('App ErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh bg-[#0c0c0e] text-[#f4f4f6] flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-2xl bg-[#181214] border border-[#5c2529] p-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#2e1417] border border-[#61272c] flex items-center justify-center text-[#f87171]">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-white">ไม่สามารถเชื่อมต่อระบบได้ในขณะนี้</h1>
            <p className="text-xs text-[#d6a3a6] break-words">
              กรุณาตรวจสอบอินเทอร์เน็ตหรือรีเฟรชหน้าใหม่อีกครั้ง
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[42px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-sm font-semibold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>โหลดหน้าใหม่</span>
          </button>
        </div>
      </div>
    );
  }
}
