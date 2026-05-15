import { NextResponse } from "next/server"

import { createRouteHandlerClient } from "@/lib/supabase/route-handler"

export async function POST() {
  const email = process.env.DEMO_USER_EMAIL
  const password = process.env.DEMO_USER_PASSWORD

  if (!email || !password) {
    return NextResponse.json(
      {
        success: false,
        error: "Demo account is not configured. Set DEMO_USER_EMAIL and DEMO_USER_PASSWORD.",
      },
      { status: 503 },
    )
  }

  const supabase = await createRouteHandlerClient()
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 401 })
  }

  return NextResponse.json({ success: true, redirectTo: "/orders" })
}
