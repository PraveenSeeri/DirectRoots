"use client"

import useSWR from "swr"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Store, Clock, MapPin, Package, Loader2 } from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"

type PickupGroup = {
  point: {
    id: number
    name: string
    address: string
    operatingHours?: string | null
    contactPhone?: string | null
  }
  totalItems: number
  orders: Array<{
    orderId: number
    createdAt: string
    status: string
    customerName: string
    slot: string
    items: Array<{
      name: string
      quantity: number
      unit: string
    }>
  }>
}

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to load pickup orders")
    return res.json()
  })

export function FarmerPickupOrdersSection() {
  const { t } = useLanguage()
  const { data, isLoading } = useSWR<PickupGroup[]>("/api/farmer/pickup-orders", fetcher)
  const groups = Array.isArray(data) ? data : []

  return (
    <Card className="mt-6 border-[#E5D7C4] shadow-xs">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2 text-[#354024]">
          <Store className="h-5 w-5 text-[#6B8E23]" />
          {t("Community Pickup Point Consolidation")} ({groups.length} {groups.length === 1 ? t("Hub") : t("Hubs")})
        </CardTitle>
        <CardDescription className="text-xs">
          {t("Active orders scheduled for customer collection at designated community pickup hubs.")} </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex py-6 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
          </div>
        ) : groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("No pending Community Pickup Point orders require hub drop-off right now.")} </p>
        ) : (
          <div className="space-y-4">
            {groups.map((grp) => (
              <div
                key={grp.point.id}
                className="rounded-xl border border-[#E5D7C4] bg-[#FDFBF7] p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-2.5">
                  <div>
                    <h4 className="font-bold text-sm text-[#354024]">{grp.point.name}</h4>
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3.5 w-3.5 text-[#6B8E23] shrink-0" />
                      {grp.point.address}
                    </p>
                  </div>
                  <div className="text-left sm:text-right text-xs">
                    <span className="inline-flex rounded-full bg-[#354024] px-2.5 py-0.5 font-semibold text-white">
                      {grp.orders.length}  {t("order(s) •")} {grp.totalItems}  {t("item(s)")} </span>
                    {grp.point.operatingHours && (
                      <p className="text-[11px] text-muted-foreground mt-1">
                         {t("Hours:")} {grp.point.operatingHours}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {grp.orders.map((ord) => (
                    <div
                      key={ord.orderId}
                      className="rounded-lg border border-border bg-white p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#354024]">
                           {t("Order #")}{ord.orderId} — {ord.customerName}
                        </span>
                        <span className="rounded bg-[#E5D7C4]/50 px-2 py-0.5 text-[10px] font-semibold text-[#354024]">
                          {ord.status.replaceAll("_", " ")}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#6B8E23]" />  {t("Slot:")} {ord.slot}
                      </p>
                      <div className="space-y-0.5 pt-1">
                        {ord.items.map((it, idx) => (
                          <p key={idx} className="text-foreground flex items-center gap-1">
                            <Package className="h-3 w-3 text-[#6B8E23]" />
                            {it.name} × {it.quantity} {it.unit}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
