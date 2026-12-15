import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { reportCrash } from '@/lib/telemetry/crashReporter';

type Props = {
  kind: string;
  title: string;
  children: ReactNode;
};

type State = { error: Error | null };

export class AdminPanelErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Admin panel ${this.props.kind} error:`, error, info.componentStack);
    reportCrash(error, {
      where: 'admin-panel-boundary',
      tags: { panel: this.props.kind },
      extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
    });
  }

  private reset = () => this.setState({ error: null });

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div
        className="grid min-h-36 place-items-center rounded-lg border border-dashed border-[color:color-mix(in_srgb,var(--bad)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_5%,transparent)] p-4 text-center"
        role="alert"
        aria-label={`${this.props.title} panel error`}
      >
        <div className="max-w-sm">
          <AlertTriangle className="mx-auto h-5 w-5 text-bad" />
          <p className="mt-2 text-xs font-bold text-ink">{this.props.title} could not render</p>
          <p className="mt-1 break-words text-[11px] leading-4 text-ink3">
            {error.message || 'Unexpected panel error'}
          </p>
          <button
            type="button"
            className="mt-3 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-edge bg-panel2 px-2.5 text-xs font-semibold text-ink2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
            onClick={this.reset}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Try panel again
          </button>
        </div>
      </div>
    );
  }
}
