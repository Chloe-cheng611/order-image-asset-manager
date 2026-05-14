"use client"

import { Component, type ErrorInfo, type ReactNode } from "react"

import { cn } from "@/lib/utils"

interface PanelErrorBoundaryProps {
  children: ReactNode
  className?: string
  description?: string
  retryLabel?: string
  title?: string
}

interface PanelErrorBoundaryState {
  hasError: boolean
}

export class PanelErrorBoundary extends Component<PanelErrorBoundaryProps, PanelErrorBoundaryState> {
  state: PanelErrorBoundaryState = {
    hasError: false,
  }

  static getDerivedStateFromError(): PanelErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    if (process.env.NODE_ENV !== "production") {
      console.error(error, errorInfo)
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false })
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className={cn("ops-panel overflow-hidden", this.props.className)}>
          <div className="flex min-h-[18rem] flex-col items-center justify-center gap-4 px-6 py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
              !
            </div>
            <div className="space-y-2">
              <p className="text-base font-semibold text-slate-950">
                {this.props.title ?? "Failed to load this panel"}
              </p>
              <p className="max-w-sm text-sm leading-6 text-slate-500">
                {this.props.description ?? "A local rendering issue occurred. Click below to retry this section without reloading the whole page."}
              </p>
            </div>
            <button
              className="ops-focus-ring inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:shadow-md"
              onClick={this.handleRetry}
              type="button"
            >
              {this.props.retryLabel ?? "Failed to load, click to retry"}
            </button>
          </div>
        </section>
      )
    }

    return this.props.children
  }
}
