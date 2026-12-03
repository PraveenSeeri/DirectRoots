"use client"
import React from "react"
import { useLanguage } from "@/lib/LanguageContext"

interface ErrorBoundaryProps {
  children: React.ReactNode
  fallback?: React.ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

function DefaultErrorFallback({ message }: { message?: string }) {
  const { t } = useLanguage()
  return (
    <div className="p-4 border border-red-500 bg-red-50 text-red-900 rounded-md m-4">
      <h2 className="font-bold">{t("Something went wrong rendering this component.")}</h2>
      <pre className="text-sm mt-2 whitespace-pre-wrap">{message}</pre>
    </div>
  )
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || <DefaultErrorFallback message={this.state.error?.message} />
    }
    return this.props.children
  }
}
