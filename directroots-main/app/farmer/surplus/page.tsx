"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useLanguage } from "@/lib/LanguageContext"

type Reservation = {
  id: number
  quantity: number
  status: string
  createdAt: string
  customer: {
    name: string
    email: string
  }
}

type Listing = {
  id: number
  productName: string
  quantityAvailable: number
  unit: string
  normalPrice: number
  offerPrice: number
  expiresAt: string
  status: string
  reservations: Reservation[]
}

export default function FarmerSurplusPage() {
  const { t, locale } = useLanguage()
  const [listings, setListings] = useState<Listing[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<number | null>(null)
  const [notice, setNotice] = useState("")

  const loadListings = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true)
    try {
      const response = await fetch("/api/farmer/surplus", {
        cache: "no-store"
      })
      const data = await response.json()

      if (!response.ok) {
        setNotice(data.error || "Unable to load your offers.")
        setListings([])
      } else {
        setListings(data.listings || [])
        setNotice("")
      }
    } catch {
      setNotice("Network error. Please try again.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const fetchInitialListings = async () => {
      try {
        const response = await fetch("/api/farmer/surplus", {
          cache: "no-store"
        })
        const data = await response.json()

        if (cancelled) return

        if (!response.ok) {
          setNotice(data.error || "Unable to load your offers.")
          setListings([])
        } else {
          setListings(data.listings || [])
          setNotice("")
        }
      } catch {
        if (!cancelled) {
          setNotice("Network error. Please try again.")
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void fetchInitialListings()

    return () => {
      cancelled = true
    }
  }, [])

  async function updateReservation(
    listingId: number,
    reservationId: number,
    action: "FULFILLED" | "CANCELLED"
  ) {
    const message =
      action === "FULFILLED"
        ? "Confirm that this reservation has been fulfilled?"
        : "Cancel this reservation and restore its quantity to available stock?"

    if (!window.confirm(message)) return

    setBusy(reservationId)
    setNotice("")

    try {
      const response = await fetch("/api/farmer/surplus", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, reservationId, action })
      })

      const data = await response.json()

      if (!response.ok) {
        setNotice(data.error || "Could not update reservation.")
      } else {
        setNotice(data.message || "Reservation updated.")
        await loadListings()
      }
    } catch {
      setNotice("Network error while updating reservation.")
    } finally {
      setBusy(null)
    }
  }

  const money = (value: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2
    }).format(value)

  return (
    <main className="min-h-screen bg-[#f5f8f3] px-4 py-8 text-[#243b2b] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#64836b]">
              {t("DirectRoots · Farmer Tools")} </p>
            <h1 className="mt-2 text-3xl font-bold">
              {t("Surplus Reservation Management")} </h1>
            <p className="mt-2 text-sm text-[#718074]">
              {t("View your offers, customer reservations and available quantities.")} </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => loadListings()}
              className="rounded-xl border border-[#cbd8ca] bg-white px-4 py-3 text-sm font-semibold"
            >
              {t("Refresh")} </button>
            <Link
              href="/innovation"
              className="rounded-xl bg-[#245b3c] px-4 py-3 text-sm font-semibold text-white"
            >
              {t("Back to Innovation Studio")} </Link>
          </div>
        </div>

        {notice && (
          <div className="mb-5 rounded-xl border border-[#d8e4d5] bg-white p-4 text-sm">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-center">
            {t("Loading your surplus offers...")} </div>
        ) : listings.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center">
            <h2 className="text-xl font-bold">{t("No surplus offers found")}</h2>
            <p className="mt-2 text-sm text-[#718074]">
              {t("Publish a surplus offer in Innovation Studio to manage it here.")} </p>
            <Link
              href="/innovation"
              className="mt-5 inline-block rounded-xl bg-[#245b3c] px-5 py-3 text-sm font-semibold text-white"
            >
              {t("Create a surplus offer")} </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {listings.map((listing) => {
              const activeReservations = listing.reservations.filter(
                (r) => r.status === "RESERVED"
              )

              return (
                <section
                  key={listing.id}
                  className="rounded-2xl border border-[#e0e9dd] bg-white p-5 shadow-sm sm:p-7"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#64836b]">
                         {t("Surplus offer #")}{listing.id}
                      </p>
                      <h2 className="mt-1 text-2xl font-bold">
                        {listing.productName}
                      </h2>
                      <p className="mt-2 text-sm text-[#718074]">
                         {t("Expires:")}{" "}
                        {new Date(listing.expiresAt).toLocaleDateString(locale)}
                      </p>
                    </div>

                    <span className="rounded-full bg-[#edf5eb] px-3 py-2 text-xs font-bold">
                      {listing.status}
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div className="rounded-xl bg-[#f5f8f3] p-4">
                      <p className="text-xs text-[#718074]">{t("Available")}</p>
                      <p className="mt-1 text-xl font-bold">
                        {listing.quantityAvailable} {listing.unit}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#f5f8f3] p-4">
                      <p className="text-xs text-[#718074]">{t("Offer price")}</p>
                      <p className="mt-1 text-xl font-bold">
                        {money(listing.offerPrice)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#f5f8f3] p-4">
                      <p className="text-xs text-[#718074]">{t("Usual price")}</p>
                      <p className="mt-1 text-xl font-bold">
                        {money(listing.normalPrice)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#f5f8f3] p-4">
                      <p className="text-xs text-[#718074]">{t("Active reservations")}</p>
                      <p className="mt-1 text-xl font-bold">
                        {activeReservations.length}
                      </p>
                    </div>
                  </div>

                  <div className="mt-7">
                    <h3 className="text-lg font-bold">
                       {t("Customer reservations")} </h3>

                    {listing.reservations.length === 0 ? (
                      <p className="mt-3 rounded-xl bg-[#f5f8f3] p-4 text-sm text-[#718074]">
                         {t("No reservations yet.")} </p>
                    ) : (
                      <div className="mt-3 space-y-3">
                        {listing.reservations.map((reservation) => (
                          <div
                            key={reservation.id}
                            className="rounded-xl border border-[#e5ece2] p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="font-bold">
                                  {reservation.customer.name}
                                </p>
                                <p className="text-sm text-[#718074]">
                                  {reservation.customer.email}
                                </p>
                                <p className="mt-2 text-sm">
                                   {t("Reserved:")}{" "}
                                  <strong>
                                    {reservation.quantity} {listing.unit}
                                  </strong>
                                </p>
                                <p className="mt-1 text-xs text-[#718074]">
                                  {new Date(
                                    reservation.createdAt
                                  ).toLocaleString(locale)}
                                </p>
                              </div>

                              <span className="rounded-full bg-[#f0f3ee] px-3 py-2 text-xs font-bold">
                                {reservation.status}
                              </span>
                            </div>

                            {reservation.status === "RESERVED" && (
                              <div className="mt-4 flex flex-wrap gap-2">
                                <button
                                  disabled={busy !== null}
                                  onClick={() =>
                                    updateReservation(
                                      listing.id,
                                      reservation.id,
                                      "FULFILLED"
                                    )
                                  }
                                  className="rounded-lg bg-[#245b3c] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                                >
                                  {busy === reservation.id
                                    ? t("Updating...")
                                    : t("Mark fulfilled")}
                                </button>

                                <button
                                  disabled={busy !== null}
                                  onClick={() =>
                                    updateReservation(
                                      listing.id,
                                      reservation.id,
                                      "CANCELLED"
                                    )
                                  }
                                  className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
                                >
                                   {t("Cancel reservation")} </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}


