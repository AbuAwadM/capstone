import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Catches a crash in one page so the rest of the app (sidebar, navigation) keeps working. */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // TODO: report to an error-tracking service once one is chosen.
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-center justify-center h-full gap-3 p-8 text-center">
        <h1 className="text-xl font-semibold text-gray-900">Something went wrong on this page</h1>
        <p className="text-sm text-gray-600">Try again, or go to another page from the menu.</p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          className="mt-2 text-sm font-medium text-blue-600 rounded hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Try again
        </button>
      </div>
    );
  }
}
