"use client"

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react"
import { useSession } from "next-auth/react"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"
import {
  savePendingShoppingAction,
  consumePendingShoppingAction,
  redirectToLoginForShopping,
} from "@/lib/auth-intent"

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Farmer {
  id: number
  name: string
  farmName: string | null
  profileImage: string | null
  availability?: "AVAILABLE" | "TEMPORARILY_AWAY" | "NOT_ACCEPTING_ORDERS" | null
}

export interface Product {
  id: string
  name: string
  price: number
  unit: string
  image?: string | null   // alias passed by marketplace: image: product.imageUrl
  imageUrl?: string | null
  farmer: string | Farmer | null  // string for legacy data.ts, Farmer object from DB
  // Legacy field — kept for backward compat with any existing UI references
  farmer_name?: string
  category: string
  description: string | null
  stock: number
  distanceKm?: number | null
  averageRating?: number | null
  reviewCount?: number | null
}

export interface CartItem extends Product {
  cartItemId: number  // the DB CartItem.id (needed for DELETE)
  quantity: number
}

interface CartContextType {
  items: CartItem[]
  isLoading: boolean
  addToCart: (product: Product, quantity?: number) => Promise<void>
  buyNow: (product: Product, quantity?: number) => Promise<void>
  removeFromCart: (cartItemId: number) => Promise<void>
  updateQuantity: (cartItemId: number, quantity: number) => Promise<void>
  clearCart: () => void
  total: number
  itemCount: number
}

// ─── Context ──────────────────────────────────────────────────────────────────

const CartContext = createContext<CartContextType | undefined>(undefined)

let activeReplayPromise: Promise<void> | null = null

interface DbCartItem {
  id: number
  quantity: number
  product: {
    id: number
    name: string
    price: number
    unit?: string | null
    imageUrl?: string | null
    category: string
    description?: string | null
    stock: number
    farmer?: {
      id?: number
      name?: string | null
      farmName?: string | null
      profileImage?: string | null
      availability?: "AVAILABLE" | "TEMPORARILY_AWAY" | "NOT_ACCEPTING_ORDERS" | null
    } | null
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession()
  const { t } = useLanguage()
  const [items, setItems] = useState<CartItem[]>([])
  const [isLoading, setIsLoading] = useState(false)

  // ── Hydrate cart from DB whenever the user's session changes ────────────
  const hydrateCart = useCallback(async () => {
    if (!session?.user) {
      setItems([])
      return
    }
    setIsLoading(true)
    try {
      // Replay any pending shopping action saved prior to login/registration (only after leaving /login or /register)
      const curPath = typeof window !== "undefined" ? window.location.pathname : ""
      if (session.user.role === "CUSTOMER" && curPath !== "/login" && curPath !== "/register") {
        if (activeReplayPromise) {
          await activeReplayPromise
        } else {
          const pending = consumePendingShoppingAction()
          if (pending) {
            activeReplayPromise = (async () => {
              try {
                if (pending.type === "ADD_TO_CART" || pending.type === "BUY_NOW") {
                  const addRes = await fetch("/api/cart", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ productId: pending.productId, quantity: pending.quantity }),
                  })
                  if (addRes.ok) {
                    toast.success(t("Item added to your cart"))
                  }
                } else if (pending.type === "WISHLIST") {
                  const wishRes = await fetch("/api/wishlist", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ productId: pending.productId, action: "ADD" }),
                  })
                  if (wishRes.ok) {
                    toast.success(t("Saved to wishlist"))
                  }
                }
              } finally {
                activeReplayPromise = null
              }
            })()
            await activeReplayPromise
          }
        }
      }
      const res = await fetch("/api/cart")
      if (!res.ok) { setItems([]); return }
      const dbItems: DbCartItem[] = await res.json()

      // Map DB CartItem shape → CartItem context shape
      const mapped: CartItem[] = dbItems.map((dbItem) => ({
        cartItemId:  dbItem.id,
        id:          String(dbItem.product.id),
        name:        dbItem.product.name,
        price:       dbItem.product.price,
        unit:        dbItem.product.unit ?? "kg",
        imageUrl:    dbItem.product.imageUrl ?? null,
        farmer:      dbItem.product.farmer ? {
          id: dbItem.product.farmer.id ?? 0,
          name: dbItem.product.farmer.name ?? "",
          farmName: dbItem.product.farmer.farmName ?? null,
          profileImage: dbItem.product.farmer.profileImage ?? null,
          availability: dbItem.product.farmer.availability ?? "AVAILABLE",
        } : null,
        farmer_name: dbItem.product.farmer?.farmName ?? dbItem.product.farmer?.name ?? "",
        category:    dbItem.product.category,
        description: dbItem.product.description ?? null,
        stock:       dbItem.product.stock,
        quantity:    dbItem.quantity,
      }))
      setItems(mapped)
    } catch (err) {
      console.error("[CartProvider] hydrate failed:", err)
    } finally {
      setIsLoading(false)
    }
  }, [session, t])

  useEffect(() => {
    const timer = setTimeout(() => {
      void hydrateCart()
    }, 0)
    return () => clearTimeout(timer)
  }, [hydrateCart])

  // ── Add to cart ──────────────────────────────────────────────────────────
  const addToCart = async (product: Product, quantity = 1) => {
    if (typeof product.farmer === "object" && product.farmer?.availability === "NOT_ACCEPTING_ORDERS") {
      toast.error(t("Producer not accepting new orders"))
      return
    }
    if (product.stock <= 0) {
      toast.error(t("Out of Stock"))
      return
    }
    const qty = Math.max(1, Math.min(100, Math.round(Number(quantity) || 1)))
    const parsedId = parseInt(String(product.id))
    if (isNaN(parsedId)) {
      toast.error(t("Invalid product ID"))
      return
    }

    if (!session?.user) {
      const returnTo = typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "/marketplace"
      savePendingShoppingAction({ type: "ADD_TO_CART", productId: parsedId, quantity: qty, returnTo })
      toast.info(t("Please sign in or create an account to continue shopping."))
      redirectToLoginForShopping(returnTo)
      return
    }

    // Optimistic update
    setItems((prev) => {
      const existing = prev.find((item) => item.id === product.id)
      if (existing) {
        return prev.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + qty } : item
        )
      }
      return [...prev, { ...product, cartItemId: -1, quantity: qty }]
    })

    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: parsedId, quantity: qty }),
      })
      if (!res.ok) {
        if (res.status === 401) {
          const returnTo = typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "/marketplace"
          savePendingShoppingAction({ type: "ADD_TO_CART", productId: parsedId, quantity: qty, returnTo })
          toast.info(t("Please sign in or create an account to continue shopping."))
          redirectToLoginForShopping(returnTo)
          return
        }
        const errorData = await res.json().catch(() => ({}))
        throw new Error(errorData.error || t("Failed to add item to cart"))
      }
      // Re-hydrate to get real cartItemId from DB
      await hydrateCart()
      toast.success(`${product.name} — ${t("Added to cart")}`)
    } catch (err: unknown) {
      console.error("[addToCart]", err)
      const message = err instanceof Error ? err.message : t("Failed to add item to cart")
      toast.error(message)
      // Revert optimistic update on failure
      await hydrateCart()
    }
  }

  // ── Buy Now (Adds to cart & navigates to /cart, or redirects to login) ────
  const buyNow = async (product: Product, quantity = 1) => {
    if (typeof product.farmer === "object" && product.farmer?.availability === "NOT_ACCEPTING_ORDERS") {
      toast.error(t("Producer not accepting new orders"))
      return
    }
    if (product.stock <= 0) {
      toast.error(t("Out of Stock"))
      return
    }
    const qty = Math.max(1, Math.min(100, Math.round(Number(quantity) || 1)))
    const parsedId = parseInt(String(product.id))
    if (isNaN(parsedId)) {
      toast.error(t("Invalid product ID"))
      return
    }

    if (!session?.user) {
      savePendingShoppingAction({ type: "BUY_NOW", productId: parsedId, quantity: qty, returnTo: "/cart" })
      toast.info(t("Please sign in or create an account to continue shopping."))
      redirectToLoginForShopping("/cart")
      return
    }

    await addToCart(product, qty)
    if (typeof window !== "undefined") {
      window.location.href = "/cart"
    }
  }

  // ── Remove from cart ─────────────────────────────────────────────────────
  const removeFromCart = async (cartItemId: number) => {
    setItems((prev) => prev.filter((item) => item.cartItemId !== cartItemId))
    try {
      const res = await fetch("/api/cart", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cartItemId }),
      })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        toast.error(errorData.error || "Failed to remove item from cart")
        await hydrateCart()
      } else {
        toast.success("Item removed from cart")
      }
    } catch (err) {
      console.error("[removeFromCart]", err)
      toast.error("Failed to remove item from cart")
      await hydrateCart()
    }
  }

  // ── Update quantity ──────────────────────────────────────────────────────
  // Calls PATCH /api/cart to persist the new quantity to the DB.
  // State is only updated AFTER the DB confirms — no optimistic update.
  const updateQuantity = async (cartItemId: number, quantity: number) => {
    // quantity <= 0 → delegate to removeFromCart (which calls DELETE)
    if (quantity <= 0) { await removeFromCart(cartItemId); return }

    try {
      const res = await fetch("/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cartItemId, quantity }),
      })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        toast.error(errorData.error || "Failed to update quantity")
        return
      }
      const data = await res.json()
      if (data.deleted) {
        // Server treated quantity <= 0 as delete
        setItems((prev) => prev.filter((item) => item.cartItemId !== cartItemId))
      } else {
        // Update state with the quantity confirmed by the DB
        setItems((prev) =>
          prev.map((item) =>
            item.cartItemId === cartItemId ? { ...item, quantity: data.quantity } : item
          )
        )
      }
    } catch (err) {
      console.error("[updateQuantity]", err)
      // Re-hydrate to restore UI to true DB state
      await hydrateCart()
    }
  }

  const clearCart = () => setItems([])

  const total    = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <CartContext.Provider
      value={{
        items,
        isLoading,
        addToCart,
        buyNow,
        removeFromCart,
        updateQuantity,
        clearCart,
        total,
        itemCount,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error("useCart must be used within a CartProvider")
  return context
}
