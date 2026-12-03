"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import {
  MapPin,
  Plus,
  Clock,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Trash2,
  Phone,
  Building,
  RefreshCw,
  ShoppingBag,
  ShieldAlert,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

type PickupSlot = {
  id: number
  pickupPointId: number
  dayOfWeek: number | null
  startTime: string
  endTime: string
  capacity: number
  isActive: boolean
  orders?: Array<{ id: number; total: number; status: string }>
}

type PickupPoint = {
  id: number
  name: string
  address: string
  landmark: string | null
  lat: number | null
  lng: number | null
  operatingHours: string
  contactPhone: string | null
  isActive: boolean
  createdAt: string
  slots: PickupSlot[]
  orders: Array<{ id: number; total: number; status: string }>
}

export default function AdminPickupPointsPage() {
  const { t } = useLanguage()
  const { data: session, status: authStatus } = useSession()

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Form state
  const [name, setName] = useState("")
  const [address, setAddress] = useState("")
  const [landmark, setLandmark] = useState("")
  const [lat, setLat] = useState("17.9134")
  const [lng, setLng] = useState("77.5199")
  const [operatingHours, setOperatingHours] = useState("08:00 AM - 08:00 PM")
  const [contactPhone, setContactPhone] = useState("")
  const [slotCapacity, setSlotCapacity] = useState("25")

  const { data: pointsData, mutate, isLoading } = useSWR<PickupPoint[]>(
    session?.user?.role === "ADMIN" ? "/api/admin/pickup-points" : null,
    fetcher
  )

  const pickupPoints = Array.isArray(pointsData) ? pointsData : []

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !address.trim()) {
      toast.error(t("Name and address are required"))
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/admin/pickup-points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim(),
          landmark: landmark.trim() || undefined,
          lat: lat ? parseFloat(lat) : undefined,
          lng: lng ? parseFloat(lng) : undefined,
          operatingHours: operatingHours.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          slots: [
            { startTime: "08:00 AM", endTime: "11:30 AM", capacity: parseInt(slotCapacity) || 25 },
            { startTime: "04:30 PM", endTime: "07:30 PM", capacity: parseInt(slotCapacity) || 25 },
          ],
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to create pickup point")

      toast.success(data.message || "Pickup point created successfully!")
      setIsCreateOpen(false)
      setName("")
      setAddress("")
      setLandmark("")
      mutate()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error creating pickup point")
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleActive = async (point: PickupPoint) => {
    const nextState = !point.isActive
    try {
      const res = await fetch(`/api/admin/pickup-points/${point.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextState }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to update status")
      toast.success(nextState ? `"${point.name}" activated.` : `"${point.name}" deactivated.`)
      mutate()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Network error")
    }
  }

  const handleDelete = async (point: PickupPoint) => {
    if (!confirm(`Are you sure you want to delete or deactivate "${point.name}"?`)) return
    try {
      const res = await fetch(`/api/admin/pickup-points/${point.id}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to delete")
      toast.success(data.message || "Pickup point removed.")
      mutate()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Network error")
    }
  }

  if (authStatus === "loading" || isLoading) {
    return (
      <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center min-h-[60vh]">
        <RefreshCw className="h-8 w-8 text-emerald-600 animate-spin mb-4" />
        <p className="text-muted-foreground text-sm">{t("Loading Community Pickup Points management...")}</p>
      </div>
    )
  }

  if (!session || session.user.role !== "ADMIN") {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md text-center">
        <ShieldAlert className="h-12 w-12 text-destructive mx-auto mb-4" />
        <h2 className="text-xl font-bold mb-2">{t("Admin Authorization Required")}</h2>
        <p className="text-muted-foreground text-sm mb-6">
          {t("Only platform administrators have permission to manage community pickup locations and capacities.")} </p>
        <Link href="/login">
          <Button className="w-full bg-emerald-600 hover:bg-emerald-700">{t("Sign In as Admin")}</Button>
        </Link>
      </div>
    )
  }

  const totalPoints = pickupPoints.length
  const activePoints = pickupPoints.filter((p) => p.isActive).length
  const totalSlots = pickupPoints.reduce((acc, p) => acc + p.slots.length, 0)
  const totalPickupOrders = pickupPoints.reduce((acc, p) => acc + p.orders.length, 0)

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/admin" className="text-muted-foreground hover:text-foreground text-sm flex items-center gap-1">
              <ArrowLeft className="h-4 w-4" /> {t("Admin Console")} </Link>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2">
            {t("Community Smart Pickup Points Management")} </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("Configure shared agricultural collection hubs, time windows, and overbooking prevention quotas.")} </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => mutate()} className="gap-2">
            <RefreshCw className="h-3.5 w-3.5" /> {t("Refresh")} </Button>
          <Button
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
          >
            <Plus className="h-3.5 w-3.5" /> {t("Add Pickup Point")} </Button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Total Pickup Hubs")} </CardTitle>
            <Building className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalPoints} {t("Locations")}</div>
            <p className="text-xs text-muted-foreground mt-1">{activePoints} {t("currently active")}</p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Configured Slots")} </CardTitle>
            <Clock className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-sky-600">{totalSlots} {t("Time Slots")}</div>
            <p className="text-xs text-muted-foreground mt-1">{t("Across all community hubs")}</p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Total Pickup Orders")} </CardTitle>
            <ShoppingBag className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">{totalPickupOrders} {t("Orders")}</div>
            <p className="text-xs text-muted-foreground mt-1">{t("Consolidated via pickup points")}</p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Overbooking Protection")} </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{t("Active")}</div>
            <p className="text-xs text-muted-foreground mt-1">{t("Atomic transaction capacity locks")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Pickup Points List */}
      <div className="space-y-4">
        {pickupPoints.length === 0 ? (
          <Card className="text-center py-16 border-dashed border-2">
            <CardContent className="space-y-4">
              <MapPin className="h-12 w-12 text-muted-foreground/40 mx-auto" />
              <h3 className="text-lg font-semibold">{t("No Pickup Points Created")}</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                {t("Create community collection points (e.g. Gandhi Gunj Agri Mandi, APMC Yard, or Central Panchayat Office) for buyers to pick up grouped deliveries.")} </p>
              <Button onClick={() => setIsCreateOpen(true)} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2">
                <Plus className="h-4 w-4" /> {t("Add First Pickup Point")} </Button>
            </CardContent>
          </Card>
        ) : (
          pickupPoints.map((point) => (
            <Card key={point.id} className="border-border shadow-sm overflow-hidden">
              <CardContent className="p-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-base text-foreground">{point.name}</h3>
                      {point.isActive ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded">
                          <CheckCircle2 className="h-3 w-3" />  {t("Active")} </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 px-2 py-0.5 rounded">
                          <XCircle className="h-3 w-3" />  {t("Inactive")} </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        {point.address} {point.landmark ? `(Near: ${point.landmark})` : ""}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        {point.operatingHours}
                      </span>
                      {point.contactPhone && (
                        <span className="flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          {point.contactPhone}
                        </span>
                      )}
                    </div>

                    {/* Slots Breakdown */}
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-muted-foreground">{t("Pickup Slots:")}</span>
                      {point.slots.map((slot) => {
                        const booked = slot.orders?.length || 0
                        const remaining = Math.max(0, slot.capacity - booked)
                        const isFull = remaining === 0

                        return (
                          <div
                            key={slot.id}
                            className={`text-[11px] px-2 py-1 rounded border flex items-center gap-2 ${
                              isFull
                                ? "bg-rose-50 border-rose-300 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                                : "bg-muted/50 border-border text-foreground"
                            }`}
                          >
                            <span className="font-semibold">{slot.startTime} - {slot.endTime}</span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              ({booked}/{slot.capacity}  {t("booked)")} </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-border">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleActive(point)}
                      className="text-xs h-8"
                    >
                      {point.isActive ? t("Deactivate") : t("Activate")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(point)}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      title={t("Delete pickup point")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Modal: Add New Pickup Point */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-card border border-border rounded-xl shadow-xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
                <MapPin className="h-5 w-5 text-emerald-600" /> {t("Create Community Smart Pickup Point")} </h3>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <Label className="text-xs font-semibold">{t("Location / Hub Name *")}</Label>
                <Input
                  required
                  placeholder={t("e.g. Bidar Central Agri Hub - Gandhi Gunj")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold">{t("Full Address *")}</Label>
                <Input
                  required
                  placeholder={t("e.g. Shop #14, Gandhi Gunj Main Market, Bidar, Karnataka")}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold">{t("Landmark")}</Label>
                  <Input
                    placeholder={t("e.g. Opposite APMC Gate")}
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold">{t("Operating Hours")}</Label>
                  <Input
                    placeholder={t("e.g. 08:00 AM - 08:00 PM")}
                    value={operatingHours}
                    onChange={(e) => setOperatingHours(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs font-semibold">{t("Latitude")}</Label>
                  <Input
                    placeholder="17.9134"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold">{t("Longitude")}</Label>
                  <Input
                    placeholder="77.5199"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold">{t("Slot Capacity")}</Label>
                  <Input
                    type="number"
                    min="1"
                    placeholder="25"
                    value={slotCapacity}
                    onChange={(e) => setSlotCapacity(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold">{t("Hub Contact Phone")}</Label>
                <Input
                  placeholder="e.g. +91 98450 12345"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-muted/40 border border-border text-[11px] text-muted-foreground space-y-1">
                <div className="font-semibold text-foreground">{t("Auto-Configured Time Slots:")}</div>
                <div>{t("● Morning Collection Window: 08:00 AM - 11:30 AM (Max")} {slotCapacity} {t("orders)")}</div>
                <div>{t("● Evening Collection Window: 04:30 PM - 07:30 PM (Max")} {slotCapacity} {t("orders)")}</div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>
                  {t("Cancel")} </Button>
                <Button type="submit" size="sm" disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  {submitting ? t("Creating Hub...") : t("Save Pickup Hub")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
