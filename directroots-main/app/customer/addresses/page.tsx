"use client"

import { useState } from "react"
import useSWR from "swr"
import dynamic from "next/dynamic"
import { MapPin, Plus, Trash2, Edit3, CheckCircle2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import type { SavedAddress } from "@/lib/customer-data"

const LocationPicker = dynamic(() => import("@/components/location-picker"), {
  ssr: false,
  loading: () => (
    <div className="h-[220px] rounded-lg bg-[#F8F5F0] flex items-center justify-center text-xs text-[#5e6b54]">
      Loading interactive map...
    </div>
  ),
})

interface AddressesPayload {
  addresses: SavedAddress[]
  accountAddress: string | null
  hasConfirmedLocation: boolean
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to fetch addresses")
    return r.json()
  })

const EMPTY_FORM = {
  id: undefined as number | undefined,
  label: "Home",
  fullName: "",
  phone: "",
  houseBuilding: "",
  street: "",
  area: "",
  city: "",
  taluk: "",
  district: "",
  state: "Karnataka",
  pinCode: "",
  deliveryInstructions: "",
  lat: null as number | null,
  lng: null as number | null,
  isDefault: false,
}

export default function CustomerAddressesPage() {
  const { data, isLoading, mutate } = useSWR<AddressesPayload>("/api/customer/addresses", fetcher)
  const [formOpen, setFormOpen] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<SavedAddress | null>(null)

  const addresses = data?.addresses || []

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, isDefault: addresses.length === 0 })
    setShowMap(false)
    setFormOpen(true)
  }

  const openEdit = (addr: SavedAddress) => {
    setForm({
      id: addr.id,
      label: addr.label,
      fullName: addr.fullName,
      phone: addr.phone,
      houseBuilding: addr.houseBuilding,
      street: addr.street,
      area: addr.area,
      city: addr.city,
      taluk: addr.taluk,
      district: addr.district,
      state: addr.state,
      pinCode: addr.pinCode,
      deliveryInstructions: addr.deliveryInstructions,
      lat: addr.lat,
      lng: addr.lng,
      isDefault: addr.isDefault,
    })
    setShowMap(false)
    setFormOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const method = form.id ? "PUT" : "POST"
      const res = await fetch("/api/customer/addresses", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not save address.")
      toast.success(form.id ? "Address updated." : "New delivery address saved.")
      setFormOpen(false)
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save address.")
    } finally {
      setSaving(false)
    }
  }

  const handleSetDefault = async (id: number) => {
    try {
      const res = await fetch("/api/customer/addresses", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, setDefaultOnly: true }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success("Default delivery address updated.")
      await mutate()
    } catch {
      toast.error("Could not change default address.")
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      const res = await fetch(`/api/customer/addresses?id=${deleteTarget.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Delete failed")
      toast.success("Address deleted.")
      setDeleteTarget(null)
      await mutate()
    } catch {
      toast.error("Could not delete address.")
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        Loading saved addresses...
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2816]">Saved Delivery Addresses</h1>
          <p className="text-sm text-[#5e6b54]">
            Your default address powers nearby farmer discovery (50 km radius) and fast one-click checkout.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
          <Plus className="h-4 w-4" /> Add New Address
        </Button>
      </div>

      {addresses.length === 0 ? (
        <Card className="border-dashed border-[#d7c6b0] bg-white">
          <CardContent className="p-10 text-center space-y-3">
            <MapPin className="mx-auto h-10 w-10 text-[#6B8E23]" />
            <h2 className="text-lg font-bold text-[#1D2816]">No saved addresses yet</h2>
            <p className="text-sm text-[#5e6b54]">
              Add your home or work delivery address with optional GPS map pin for faster checkout.
            </p>
            <Button onClick={openCreate} className="bg-[#6B8E23] hover:bg-[#57751c] text-white mt-2">
              Add First Address
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {addresses.map((addr) => (
            <Card
              key={addr.id}
              className={`bg-white ${addr.isDefault ? "border-2 border-[#6B8E23]" : "border-[#E5D7C4]"}`}
            >
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base text-[#1D2816]">{addr.label}</CardTitle>
                  {addr.isDefault && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eaf3e9] px-2 py-0.5 text-[11px] font-bold text-[#354024]">
                      <CheckCircle2 className="h-3 w-3 text-[#6B8E23]" /> Default
                    </span>
                  )}
                </div>
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${addr.label}`}
                    onClick={() => openEdit(addr)}
                  >
                    <Edit3 className="h-4 w-4 text-[#354024]" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${addr.label}`}
                    onClick={() => setDeleteTarget(addr)}
                  >
                    <Trash2 className="h-4 w-4 text-rose-600" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-[#5e6b54]">
                <p className="font-semibold text-sm text-[#1D2816]">
                  {addr.fullName} · {addr.phone}
                </p>
                <p>{addr.formattedAddress}</p>
                {addr.deliveryInstructions && (
                  <p className="italic text-[#354024]">Note: {addr.deliveryInstructions}</p>
                )}
                {addr.lat !== null && addr.lng !== null && (
                  <p className="text-[11px] text-[#6B8E23]">
                    Map pin saved ({addr.lat.toFixed(4)}, {addr.lng.toFixed(4)})
                  </p>
                )}
                {!addr.isDefault && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleSetDefault(addr.id)}
                    className="mt-2 h-7 text-xs border-[#6B8E23] text-[#354024]"
                  >
                    Set as Default
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit Address Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Saved Address" : "Add New Delivery Address"}</DialogTitle>
            <DialogDescription>
              All Indian address fields are validated server-side and kept private to your account.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="addr-label">Label</Label>
                <Input
                  id="addr-label"
                  required
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="Home / Office"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-fullname">Full Name</Label>
                <Input
                  id="addr-fullname"
                  required
                  autoComplete="name"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-phone">Phone Number</Label>
                <Input
                  id="addr-phone"
                  required
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, "") })}
                  placeholder="10-digit mobile"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="addr-house">House / Building / Flat</Label>
                <Input
                  id="addr-house"
                  required
                  value={form.houseBuilding}
                  onChange={(e) => setForm({ ...form, houseBuilding: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-street">Street / Road</Label>
                <Input
                  id="addr-street"
                  required
                  value={form.street}
                  onChange={(e) => setForm({ ...form, street: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="addr-area">Area / Locality / Landmark</Label>
                <Input
                  id="addr-area"
                  required
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-city">City / Town / Village</Label>
                <Input
                  id="addr-city"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="addr-taluk">Taluk</Label>
                <Input
                  id="addr-taluk"
                  value={form.taluk}
                  onChange={(e) => setForm({ ...form, taluk: e.target.value })}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-district">District</Label>
                <Input
                  id="addr-district"
                  required
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  placeholder="e.g., Bidar"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-state">State</Label>
                <Input
                  id="addr-state"
                  required
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-pin">PIN Code</Label>
                <Input
                  id="addr-pin"
                  required
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={6}
                  value={form.pinCode}
                  onChange={(e) => setForm({ ...form, pinCode: e.target.value.replace(/\D/g, "") })}
                  placeholder="585401"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="addr-instructions">Delivery Instructions (optional)</Label>
              <Textarea
                id="addr-instructions"
                rows={2}
                value={form.deliveryInstructions}
                onChange={(e) => setForm({ ...form, deliveryInstructions: e.target.value })}
                placeholder="Call on arrival, leave with security, etc."
              />
            </div>

            <div className="rounded-xl border border-[#E5D7C4] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#354024]">
                  Delivery Map Pin {form.lat && form.lng ? `(${form.lat.toFixed(4)}, ${form.lng.toFixed(4)})` : "(Optional)"}
                </span>
                <Button type="button" size="sm" variant="outline" onClick={() => setShowMap((s) => !s)}>
                  {showMap ? "Hide Map" : "Pin on Map"}
                </Button>
              </div>
              {showMap && (
                <LocationPicker
                  initialLat={form.lat || undefined}
                  initialLng={form.lng || undefined}
                  initialAddress={[form.area, form.city, form.district, form.state].filter(Boolean).join(", ")}
                  onConfirmLocation={(lat, lng) => {
                    setForm((prev) => ({ ...prev, lat, lng }))
                    setShowMap(false)
                    toast.success("Coordinates attached to address.")
                  }}
                />
              )}
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-[#354024]">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              />
              Set as my default delivery address
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="bg-[#6B8E23] hover:bg-[#57751c] text-white gap-2">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Address
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{deleteTarget?.label}&rdquo; address?</DialogTitle>
            <DialogDescription>
              This permanently removes the saved address from your customer account.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
