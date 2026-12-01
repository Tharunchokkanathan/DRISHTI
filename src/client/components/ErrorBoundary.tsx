import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/** React error boundary preventing unhandled render failures in operational views. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Unexpected interface failure",
    };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally silent in production UI; recovery action offered below.
  }

  override render() {
    if (this.state.hasError) {
      return (
        <main id="main-content" className="mission-main" tabIndex={-1}>
          <section className="panel panel-narrow" role="alert">
            <div className="panel-body">
              <h1 className="brand-title">Mission Interface Recovery</h1>
              <p className="muted-copy">{this.state.errorMessage}</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => this.setState({ hasError: false, errorMessage: "" })}
              >
                Restore Operations View
              </button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
