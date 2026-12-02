import "dotenv/config"
import assert from "node:assert/strict"
import bcrypt from "bcryptjs"
import { prisma } from "../lib/prisma"
import { normalizeComparisonUnit } from "../lib/customer-data"

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000"

class CookieJar {
  private cookies = new Map<string, string>()

  ingest(headers: Headers) {
    const setCookies =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : headers.get("set-cookie")
          ? [headers.get("set-cookie") as string]
          : []

    for (const raw of setCookies) {
      const firstPart = raw.split(";")[0]
      const eqIdx = firstPart.indexOf("=")
      if (eqIdx <= 0) continue
      const name = firstPart.slice(0, eqIdx).trim()
      const value = firstPart.slice(eqIdx + 1).trim()
      if (!value || value === "deleted") {
        this.cookies.delete(name)
      } else {
        this.cookies.set(name, value)
      }
    }
  }

  headerValue() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ")
  }
}

async function httpReq(
  jar: CookieJar | null,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers)
  if (jar) {
    const cookieStr = jar.headerValue()
    if (cookieStr) headers.set("cookie", cookieStr)
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
    redirect: "manual",
  })
  if (jar) jar.ingest(res.headers)
  return res
}

async function loginAs(email: string, password: string): Promise<CookieJar> {
  const jar = new CookieJar()
  const csrfRes = await httpReq(jar, "/api/auth/csrf")
  assert.equal(csrfRes.status, 200, `CSRF fetch failed for ${email}`)
  const csrfData = (await csrfRes.json()) as { csrfToken?: string }
  assert.ok(csrfData.csrfToken, "Missing csrfToken")

  const body = new URLSearchParams({
    csrfToken: csrfData.csrfToken,
    email,
    password,
    json: "true",
    callbackUrl: `${BASE_URL}/`,
  })

  const loginRes = await httpReq(jar, "/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  })
  assert.ok(
    loginRes.status === 200 || loginRes.status === 302,
    `Credentials login failed (${loginRes.status}) for ${email}`
  )

  const sessionRes = await httpReq(jar, "/api/auth/session")
  const sessionData = (await sessionRes.json()) as { user?: { email?: string; role?: string } }
  assert.equal(
    sessionData.user?.email,
    email,
    `Expected authenticated session for ${email}, got ${JSON.stringify(sessionData)}`
  )
  return jar
}

function assertNoSecrets(text: string, contextLabel: string) {
  assert.ok(!text.includes("$2a$"), `${contextLabel}: leaked bcrypt hash prefix`)
  assert.ok(!text.includes("$2b$"), `${contextLabel}: leaked bcrypt hash prefix`)
  assert.ok(!text.includes("postgresql://"), `${contextLabel}: leaked DATABASE_URL`)
  assert.ok(!text.includes("GEMINI_API_KEY"), `${contextLabel}: leaked env var name`)
  assert.ok(!text.includes("NEXTAUTH_SECRET"), `${contextLabel}: leaked env secret name`)
}

async function main() {
  const runId = Date.now()
  const password = "TestUser!2026#Safe"
  const passwordHash = await bcrypt.hash(password, 10)

  const createdUserIds: number[] = []
  const createdProductIds: number[] = []
  const createdOrderIds: number[] = []

  console.log(`\n=== DirectRoots Customer Dashboard Verification Suite (runId=${runId}) ===`)

  // Verify local server is reachable first
  const probe = await fetch(`${BASE_URL}/api/products?limit=1`).catch(() => null)
  assert.ok(probe && probe.ok, `Local server must be running at ${BASE_URL}`)

  try {
    // 1. Unit checks on normalized pricing helper
    const kgNorm = normalizeComparisonUnit("500g", 40)
    assert.equal(kgNorm.unitGroup, "weight")
    assert.equal(kgNorm.baseUnitLabel, "kg")
    assert.equal(kgNorm.normalizedPrice, 80)

    const ltrNorm = normalizeComparisonUnit("500ml", 30)
    assert.equal(ltrNorm.unitGroup, "volume")
    assert.equal(ltrNorm.baseUnitLabel, "litre")
    assert.equal(ltrNorm.normalizedPrice, 60)
    console.log("PASS [1] Unit normalization checks (500g -> /kg, 500ml -> /litre)")

    // 2. Provision synthetic isolated test accounts & products
    const [custA, custB, farmer, admin] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Test Customer A",
          email: `test_suite_${runId}_custa@example.local`,
          password: passwordHash,
          role: "CUSTOMER",
          address: "Bengaluru Indiranagar Test",
          lat: 12.98,
          lng: 77.6,
        },
      }),
      prisma.user.create({
        data: {
          name: "Test Customer B",
          email: `test_suite_${runId}_custb@example.local`,
          password: passwordHash,
          role: "CUSTOMER",
          address: "Bengaluru Koramangala Test",
          lat: 12.94,
          lng: 77.62,
        },
      }),
      prisma.user.create({
        data: {
          name: "Test Farmer Suite",
          email: `test_suite_${runId}_farmer@example.local`,
          password: passwordHash,
          role: "FARMER",
          farmName: "Kaveri Synth Farm",
          address: "Bengaluru Lalbagh Test",
          lat: 12.9716,
          lng: 77.5946,
        },
      }),
      prisma.user.create({
        data: {
          name: "Test Admin Suite",
          email: `test_suite_${runId}_admin@example.local`,
          password: passwordHash,
          role: "ADMIN",
        },
      }),
    ])
    createdUserIds.push(custA.id, custB.id, farmer.id, admin.id)

    const tomatoProd = await prisma.product.create({
      data: {
        farmerId: farmer.id,
        name: `Synth Organic Tomato ${runId}`,
        description: "Test harvest tomato for integration checks",
        price: 40,
        stock: 15,
        category: "Vegetables",
        unit: "500g",
        isOrganic: true,
      },
    })
    const riceProd = await prisma.product.create({
      data: {
        farmerId: farmer.id,
        name: `Synth Sona Masoori Rice ${runId}`,
        description: "Test farm grain",
        price: 75,
        stock: 20,
        category: "Grains & Pulses",
        unit: "kg",
        isOrganic: false,
      },
    })
    createdProductIds.push(tomatoProd.id, riceProd.id)

    const [custAJar, custBJar, farmerJar, adminJar] = await Promise.all([
      loginAs(custA.email, password),
      loginAs(custB.email, password),
      loginAs(farmer.email, password),
      loginAs(admin.email, password),
    ])
    console.log("PASS [2] Synthetic users & real NextAuth credential logins succeeded")

    // 3. Strict RBAC & Route Separation checks
    const guestCustPage = await httpReq(null, "/customer")
    assert.equal(guestCustPage.status, 307)
    assert.ok(guestCustPage.headers.get("location")?.includes("/login"))

    const guestCustApi = await httpReq(null, "/api/customer/dashboard")
    assert.equal(guestCustApi.status, 401)

    const farmerOnCustPage = await httpReq(farmerJar, "/customer/orders")
    assert.equal(farmerOnCustPage.status, 307)
    assert.ok(farmerOnCustPage.headers.get("location")?.endsWith("/farmer"))

    const farmerOnCustApi = await httpReq(farmerJar, "/api/customer/dashboard")
    assert.equal(farmerOnCustApi.status, 403)

    const custOnFarmerPage = await httpReq(custAJar, "/farmer/products")
    assert.equal(custOnFarmerPage.status, 307)
    assert.ok(custOnFarmerPage.headers.get("location")?.includes("/customer/become-farmer"))

    const custOnAdminPage = await httpReq(custAJar, "/admin")
    assert.equal(custOnAdminPage.status, 307)
    assert.ok(custOnAdminPage.headers.get("location")?.includes("/customer"))

    const custOnFarmerApi = await httpReq(custAJar, "/api/farmer/dashboard")
    assert.equal(custOnFarmerApi.status, 403)

    const adminOnCustPage = await httpReq(adminJar, "/customer")
    assert.equal(adminOnCustPage.status, 307)
    assert.ok(adminOnCustPage.headers.get("location")?.endsWith("/admin"))

    const adminBecomeSeller = await httpReq(adminJar, "/api/farmer/become-seller", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ farmName: "No Downgrade", bio: "Test bio here", address: "Bengaluru", lat: 12.97, lng: 77.59 }),
    })
    assert.equal(adminBecomeSeller.status, 403)
    console.log("PASS [3] RBAC, middleware route separation & admin downgrade guard verified")

    // 4. Customer Dashboard, Recently Viewed & Privacy
    const dashRes = await httpReq(custAJar, "/api/customer/dashboard")
    assert.equal(dashRes.status, 200)
    const dashText = await dashRes.text()
    assertNoSecrets(dashText, "GET /api/customer/dashboard")
    const dashJson = JSON.parse(dashText)
    assert.ok(dashJson.kpis && dashJson.sections)
    assert.ok(Array.isArray(dashJson.sections.recommended))

    const activityRes = await httpReq(custAJar, "/api/customer/activity", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ productId: tomatoProd.id }),
    })
    assert.equal(activityRes.status, 200)
    const dashRes2 = await httpReq(custAJar, "/api/customer/dashboard")
    const dashJson2 = await dashRes2.json()
    assert.ok(
      dashJson2.sections.recentlyViewed.some((p: { id: number }) => p.id === tomatoProd.id),
      "Recently viewed product should appear on customer dashboard"
    )
    console.log("PASS [4] Customer dashboard API & recently viewed tracking verified")

    // 5. Profile, Preferences, Security & Addresses (+ IDOR protection)
    const profRes = await httpReq(custAJar, "/api/customer/profile", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Test Customer A Updated",
        email: custA.email,
        phone: "9876543210",
        preferredLanguage: "kn",
      }),
    })
    assert.equal(profRes.status, 200)

    const addrCreateRes = await httpReq(custAJar, "/api/customer/addresses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        label: "Home",
        fullName: "Test Customer A Updated",
        phone: "9876543210",
        houseBuilding: "Flat 402, Olive Heights",
        street: "100 Feet Road",
        area: "Indiranagar",
        city: "Bengaluru",
        district: "Bengaluru Urban",
        state: "Karnataka",
        pinCode: "560038",
        deliveryInstructions: "Near Metro",
        lat: 12.9784,
        lng: 77.6408,
        isDefault: true,
      }),
    })
    assert.equal(addrCreateRes.status, 201)
    const addrCreated = await addrCreateRes.json()
    const addrId = addrCreated.address?.id ?? addrCreated.addresses?.[0]?.id
    assert.ok(addrId, "Created address should have ID")

    // Cust B IDOR check on Cust A address
    const idorAddrPut = await httpReq(custBJar, "/api/customer/addresses", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: addrId, city: "HackedCity" }),
    })
    assert.equal(idorAddrPut.status, 404)

    const idorAddrDel = await httpReq(custBJar, `/api/customer/addresses?id=${addrId}`, {
      method: "DELETE",
    })
    assert.equal(idorAddrDel.status, 404)

    // Security wrong password & valid password update
    const badSecRes = await httpReq(custAJar, "/api/customer/security", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: "WrongPassword123", newPassword: "NewSafe!2026Password" }),
    })
    assert.equal(badSecRes.status, 403)

    const goodSecRes = await httpReq(custAJar, "/api/customer/security", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: password, newPassword: "NewSafe!2026Password" }),
    })
    assert.equal(goodSecRes.status, 200)
    await loginAs(custA.email, "NewSafe!2026Password")
    console.log("PASS [5] Profile, addresses, IDOR isolation & password change verified")

    // 6. Compare & Budget APIs
    const cmpRes = await httpReq(custAJar, `/api/customer/compare?q=${encodeURIComponent(`Synth Organic Tomato ${runId}`)}`)
    assert.equal(cmpRes.status, 200)
    const cmpJson = await cmpRes.json()
    assert.ok(Array.isArray(cmpJson.items) && cmpJson.items.length >= 1)
    const synthCmpItem = cmpJson.items.find((item: { id: number }) => item.id === tomatoProd.id)
    assert.ok(synthCmpItem, "Synthetic tomato must be present in comparison results")
    assert.equal(synthCmpItem.unitComparison.normalizedPrice, 80)
    assert.ok(
      cmpJson.items[0].unitComparison.normalizedPrice <= synthCmpItem.unitComparison.normalizedPrice,
      "Cheapest normalized price/kg should sort first"
    )

    const budgetPut = await httpReq(custAJar, "/api/customer/budget", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weeklyLimit: 1500, monthlyLimit: 5000 }),
    })
    assert.equal(budgetPut.status, 200)
    console.log("PASS [6] Normalized cross-farmer compare & grocery budget planner verified")

    // 7. Cart -> Authoritative Checkout -> Snapshot Price -> Reorder -> Cancel -> Budget Exclude
    const addCartRes = await httpReq(custAJar, "/api/cart", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ productId: tomatoProd.id, quantity: 2, price: 1 }),
    })
    assert.ok(addCartRes.status === 200 || addCartRes.status === 201)

    const checkoutRes = await httpReq(custAJar, "/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        deliveryType: "HOME_DELIVERY",
        deliveryAddress: "Flat 402, Olive Heights, Bengaluru",
        deliveryLat: 12.9784,
        deliveryLng: 77.6408,
      }),
    })
    assert.equal(checkoutRes.status, 201)
    const createdOrder = await checkoutRes.json()
    createdOrderIds.push(createdOrder.id)
    assert.equal(createdOrder.items[0].price, 40, "Checkout must ignore tampered price and use DB price ₹40")

    const afterOrderStock = await prisma.product.findUnique({ where: { id: tomatoProd.id }, select: { stock: true } })
    assert.equal(afterOrderStock?.stock, 13)

    // Cust B IDOR check on Cust A order detail & reorder
    const idorOrderGet = await httpReq(custBJar, `/api/customer/orders/${createdOrder.id}`)
    assert.equal(idorOrderGet.status, 404)

    // Update synthetic farmer product price to 65 -> verify historical order preserves snapshot ₹40
    await prisma.product.update({ where: { id: tomatoProd.id }, data: { price: 65 } })
    const orderDetailRes = await httpReq(custAJar, `/api/customer/orders/${createdOrder.id}`)
    assert.equal(orderDetailRes.status, 200)
    const orderDetail = await orderDetailRes.json()
    assert.equal(orderDetail.order.items[0].priceAtPurchase, 40)

    // Reorder adds live price ₹65
    const reorderRes = await httpReq(custAJar, `/api/customer/orders/${createdOrder.id}/reorder`, { method: "POST" })
    assert.equal(reorderRes.status, 200)
    const reorderJson = await reorderRes.json()
    assert.equal(reorderJson.added[0].livePrice, 65)

    // Cancel PENDING order & verify stock restored (13 -> 15) + budget spend resets to 0
    const cancelRes = await httpReq(custAJar, `/api/orders/${createdOrder.id}/cancel`, { method: "POST" })
    assert.equal(cancelRes.status, 200)
    const restoredStock = await prisma.product.findUnique({ where: { id: tomatoProd.id }, select: { stock: true } })
    assert.equal(restoredStock?.stock, 15)

    const budgetAfterCancel = await (await httpReq(custAJar, "/api/customer/budget")).json()
    assert.equal(budgetAfterCancel.monthly.spent, 0, "Cancelled order must be excluded from monthly spend")
    console.log("PASS [7] Checkout price integrity, historical snapshot, reorder at live price, cancel & budget verified")

    // 8. Delivered Order Reviews & Role Restrictions
    const deliveredOrder = await prisma.order.create({
      data: {
        userId: custA.id,
        total: 105,
        status: "DELIVERED",
        deliveryType: "HOME_DELIVERY",
        deliveryAddress: "Indiranagar",
        items: {
          create: [{ productId: riceProd.id, quantity: 1, price: 75, status: "DELIVERED" }],
        },
      },
    })
    createdOrderIds.push(deliveredOrder.id)

    const custBReview = await httpReq(custBJar, `/api/products/${riceProd.id}/reviews`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rating: 5, comment: "Unverified attempt" }),
    })
    assert.equal(custBReview.status, 403)

    const custAReview = await httpReq(custAJar, `/api/products/${riceProd.id}/reviews`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rating: 5, comment: "Excellent grain quality!" }),
    })
    assert.ok(custAReview.status === 200 || custAReview.status === 201)

    const myReviewsRes = await httpReq(custAJar, "/api/customer/reviews")
    assert.equal(myReviewsRes.status, 200)
    const myReviewsJson = await myReviewsRes.json()
    assert.ok(myReviewsJson.reviews.length === 1)
    const revId = myReviewsJson.reviews[0].id

    // Cust B IDOR check on Cust A review PATCH/DELETE
    const idorRevPatch = await httpReq(custBJar, "/api/customer/reviews", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reviewId: revId, rating: 1, comment: "Tampered" }),
    })
    assert.equal(idorRevPatch.status, 404)

    const revPatch = await httpReq(custAJar, "/api/customer/reviews", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reviewId: revId, rating: 4, comment: "Updated verified review" }),
    })
    assert.equal(revPatch.status, 200)

    const payLedger = await httpReq(custAJar, "/api/customer/payments")
    assert.equal(payLedger.status, 200)
    assertNoSecrets(await payLedger.text(), "GET /api/customer/payments")
    console.log("PASS [8] Verified delivered-order reviews, IDOR guard & payment ledger verified")

    // 9. AI Shopping Assistant, Recipe-to-Cart, Voice (EN + KN) -> live DB truth check
    const aiAssistRes = await httpReq(custAJar, "/api/customer/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "assistant", prompt: "Fresh vegetables under ₹150", budget: 150 }),
    })
    assert.equal(aiAssistRes.status, 200)
    const aiAssistJson = await aiAssistRes.json()
    assert.ok(Array.isArray(aiAssistJson.recommendations))
    for (const rec of aiAssistJson.recommendations) {
      const dbP = await prisma.product.findUnique({ where: { id: rec.productId } })
      assert.ok(dbP, `AI returned non-existent productId ${rec.productId}`)
      assert.equal(rec.price, dbP.price, `AI price mismatch for productId ${rec.productId}`)
    }

    const recipeRes = await httpReq(custAJar, "/api/customer/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "recipe", prompt: "Vegetable Pulao", servings: 2 }),
    })
    assert.equal(recipeRes.status, 200)
    const recipeJson = await recipeRes.json()
    assert.ok(Array.isArray(recipeJson.matchedIngredients))

    const voiceKnRes = await httpReq(custAJar, "/api/customer/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "voice", prompt: "ನನಗೆ ಟೊಮೇಟೊ ತೋರಿಸಿ", language: "kn" }),
    })
    assert.equal(voiceKnRes.status, 200)
    const voiceKnJson = await voiceKnRes.json()
    assert.ok(Array.isArray(voiceKnJson.matches))
    console.log(
      `PASS [9] AI assistant (${aiAssistJson.engine}), recipe-to-cart (${recipeJson.engine}) & Kannada voice (${voiceKnJson.engine}) verified against live DB`
    )

    console.log("\nALL CUSTOMER DASHBOARD VERIFICATION CHECKS PASSED!\n")
  } finally {
    // Clean up ALL synthetic records so database returns strictly to baseline
    if (createdOrderIds.length > 0) {
      await prisma.orderItem.deleteMany({ where: { orderId: { in: createdOrderIds } } })
      await prisma.payment.deleteMany({ where: { orderId: { in: createdOrderIds } } })
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } })
    }
    if (createdUserIds.length > 0) {
      await prisma.productReview.deleteMany({ where: { userId: { in: createdUserIds } } })
      await prisma.cartItem.deleteMany({ where: { userId: { in: createdUserIds } } })
      await prisma.wishlistItem.deleteMany({ where: { userId: { in: createdUserIds } } })
      await prisma.inAppNotification.deleteMany({ where: { userId: { in: createdUserIds } } })
      await prisma.innovationRecord.deleteMany({ where: { userId: { in: createdUserIds } } })
    }
    if (createdProductIds.length > 0) {
      await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } })
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } })
    }
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err)
  process.exit(1)
})
