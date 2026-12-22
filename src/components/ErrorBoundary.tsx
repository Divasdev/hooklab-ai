import { Component, type ReactNode } from 'react';

import { countEvent } from '../utils/appEvents';
import { primaryButton, secondaryButton } from './styles';

interface Props {
  children: ReactNode;
  /** A new value (the address) clears the error, so other pages still open. */
  resetKey?: string;
}

interface State {
  failed: boolean;
  resetKey?: string;
}

/**
 * Keeps one broken screen from taking down the app. It also catches an open tab
 * asking for files that a newer release has replaced; reloading fixes that.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): State | null {
    return props.resetKey === state.resetKey
      ? null
      : { failed: false, resetKey: props.resetKey };
  }

  componentDidCatch(): void {
    countEvent('app_error');
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;

    return (
      <div className="grid min-h-[70vh] place-items-center px-5 text-primary">
        <div role="alert" className="max-w-md">
          <h1 className="font-display text-2xl font-semibold">
            This page stopped working
          </h1>
          <p className="mt-2 text-sm leading-6 text-secondary">
            Reloading usually fixes it. Your saved hooks, ideas and history are
            still in this browser.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={primaryButton}
            >
              Reload
            </button>
            <a href="/" className={secondaryButton}>
              Home page
            </a>
          </div>
        </div>
      </div>
    );
  }
}
