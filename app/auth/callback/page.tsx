import { Suspense } from "react"

import { AuthCallbackHandler } from "@/components/auth/auth-callback-handler"

export default function AuthCallbackPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <Suspense fallback={null}>
        <AuthCallbackHandler />
      </Suspense>
    </main>
  )
}
