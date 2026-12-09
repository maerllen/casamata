import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado ao carregar a interface.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Casamata UI ErrorBoundary caught error:', error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#141416] text-neutral-100 p-6 text-center">
          <div className="max-w-md w-full rounded-2xl border border-neutral-800 bg-[#1D1E22] p-8 shadow-2xl space-y-4">
            <h1 className="font-display text-3xl font-bold tracking-wide text-[#E27441]">
              Casamata Clube de Tiro e Caça
            </h1>
            <p className="text-sm text-neutral-300">
              Ocorreu um imprevisto ao carregar esta tela. Clique abaixo para recarregar o sistema.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono text-neutral-400 bg-black/30 rounded-lg p-3 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-2.5 px-4 rounded-lg bg-[#C95B2B] hover:bg-[#B34E22] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
