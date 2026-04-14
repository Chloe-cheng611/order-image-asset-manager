import { ImageAssetManagement } from "@/components/image-asset-management"
import { getCurrentUser } from "@/lib/auth"
import { getAllOrders, getOrderData } from "@/lib/actions"
import { redirect } from "next/navigation"

// Prefer a known seed order, but gracefully fall back to the first available order.
const PREFERRED_ORDER_NO = "ORD-2024-001"

export default async function Home() {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth")
  }

  let orderData = await getOrderData(PREFERRED_ORDER_NO)

  if (!orderData) {
    const allOrders = await getAllOrders()
    const fallbackOrderNo = allOrders[0]?.orderNo

    if (fallbackOrderNo) {
      orderData = await getOrderData(fallbackOrderNo)
    }
  }

  if (!orderData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-foreground mb-2">Order Not Found</h1>
          <p className="text-muted-foreground">No orders are currently available in Supabase.</p>
        </div>
      </div>
    )
  }

  return <ImageAssetManagement initialData={orderData} userEmail={user.email ?? null} />
}
