"use client"

import { WorkspaceErrorState } from "@/components/workspace/workspace-error"

export default function OrderDetailError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <WorkspaceErrorState {...props} />
}
