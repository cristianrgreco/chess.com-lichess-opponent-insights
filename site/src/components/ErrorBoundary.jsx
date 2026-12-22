import { Component } from "react";
import { reportError } from "@/usage/usage.js";

export class ErrorBoundary extends Component {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  componentDidCatch(error) {
    reportError(error);
  }

  render() {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}
