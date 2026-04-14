import { Suspense } from "react"
import { redirect } from "next/navigation"

import { AuthPanel } from "@/components/auth/auth-panel"
import { getCurrentUser } from "@/lib/auth"

export default async function AuthPage() {
  const user = await getCurrentUser()

  if (user) {
    redirect("/")
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <Suspense fallback={null}>
        <AuthPanel />
      </Suspense>
    </main>
  )
}
