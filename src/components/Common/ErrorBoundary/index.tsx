import React, { Component } from 'react';

import { reportOpaqueError } from 'src/utils/report-opaque-error';

import ApplicationError from '../../../views/ApplicationError';

interface State {
  hasError: boolean;
}
interface Props {
  children: React.ReactNode;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(_error: Error) {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ERROR', error);
    const frame = errorInfo.componentStack?.match(/\b(?:at|in) (\w+)/)?.[1];
    reportOpaqueError({
      reason: 'react-render',
      error,
      fingerprint: ['react-render', error.name, error.message, frame ?? ''],
      extra: { componentStack: errorInfo.componentStack },
    });
  }

  render() {
    const { children } = this.props;
    const { hasError } = this.state;
    if (hasError) {
      return <ApplicationError />;
    }
    return <>{children}</>;
  }
}

export default ErrorBoundary;
