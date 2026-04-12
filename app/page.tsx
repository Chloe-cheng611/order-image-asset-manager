import { ImageAssetManagement } from "@/components/image-asset-management"
import { getOrderData } from "@/lib/actions"

// Default order to display (can be made dynamic via URL params later)
const DEFAULT_ORDER_NO = "ORD-2024-001"

export default async function Home() {
  const orderData = await getOrderData(DEFAULT_ORDER_NO)

  if (!orderData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-foreground mb-2">Order Not Found</h1>
          <p className="text-muted-foreground">The order {DEFAULT_ORDER_NO} could not be found.</p>
        </div>
      </div>
    )
  }

  return <ImageAssetManagement initialData={orderData} />
}
