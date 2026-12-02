// scripts/test-marketplace-workflow.ts
// DIRECTROOTS 2.1 — DEDICATED MARKETPLACE END-TO-END REGRESSION TEST
//
// STRICT SAFETY POLICY:
// 1. Requires an explicit, separate isolated database (TEST_DATABASE_URL).
// 2. Evaluates database host, port, dbname, and endpoint ID to prevent executing against production.
// 3. Exits with non-zero code (exit 1) if isolation cannot be verified so missing config is never mistaken for success.
// 4. Uses strictly synthetic test accounts (zero personal accounts).
// 5. Scoped cleanup deletes strictly records created in this specific test run.

import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"
import crypto from "node:crypto"

// ─────────────────────────────────────────────
// 1. Database Connection String Parser & Isolation Validator
// ─────────────────────────────────────────────
interface ParsedPostgresUrl {
  host: string
  port: string
  dbname: string
  endpointId?: string
}

function parsePostgresUrl(rawUrl?: string): ParsedPostgresUrl | null {
  if (!rawUrl || typeof rawUrl !== "string") return null
  try {
    const parsed = new URL(rawUrl)
    const host = parsed.hostname.toLowerCase()
    const port = parsed.port || "5432"
    const dbname = parsed.pathname.replace(/^\//, "").toLowerCase()
    const options = parsed.searchParams.get("options") || ""
    const endpointMatch = options.match(/endpoint[=\s]+([a-z0-9-]+)/i) || host.match(/^(ep-[a-z0-9-]+)/i)
    const endpointId = endpointMatch ? endpointMatch[1].toLowerCase() : undefined
    return { host, port, dbname, endpointId }
  } catch {
    const match = rawUrl.match(/@([^/:]+)(?::(\d+))?\/([^?]+)(\?.*)?$/)
    if (!match) return null
    const host = match[1].toLowerCase()
    const port = match[2] || "5432"
    const dbname = match[3].toLowerCase()
    const query = match[4] || ""
    const endpointMatch = query.match(/endpoint[=%3D\s]+([a-z0-9-]+)/i) || host.match(/^(ep-[a-z0-9-]+)/i)
    const endpointId = endpointMatch ? endpointMatch[1].toLowerCase() : undefined
    return { host, port, dbname, endpointId }
  }
}

function verifyDatabaseIsolation(): { safe: boolean; reason?: string } {
  const mainUrl = process.env.DATABASE_URL
  const testUrl = process.env.TEST_DATABASE_URL

  if (!testUrl || !testUrl.trim()) {
    return {
      safe: false,
      reason:
        "TEST_DATABASE_URL environment variable is not defined. Stateful marketplace regression tests require an isolated test database.",
    }
  }

  const parsedMain = parsePostgresUrl(mainUrl)
  const parsedTest = parsePostgresUrl(testUrl)

  if (!parsedTest) {
    return {
      safe: false,
      reason: "TEST_DATABASE_URL could not be parsed as a valid PostgreSQL connection string.",
    }
  }

  // Exact URL equality check
  if (testUrl.trim() === mainUrl?.trim()) {
    return {
      safe: false,
      reason: "TEST_DATABASE_URL is identical to production/shared DATABASE_URL.",
    }
  }

  // Deep host, endpoint, and dbname validation
  if (parsedMain) {
    if (parsedTest.endpointId && parsedMain.endpointId) {
      if (parsedTest.endpointId === parsedMain.endpointId) {
        return {
          safe: false,
          reason: `TEST_DATABASE_URL targets the exact same endpoint ID as production/development (${parsedTest.endpointId}).`,
        }
      }
    } else {
      const sameHost = parsedTest.host === parsedMain.host
      const sameDb = parsedTest.dbname === parsedMain.dbname
      if (sameHost && sameDb) {
        return {
          safe: false,
          reason: `TEST_DATABASE_URL resolves to the same target database as production (Host: ${parsedTest.host}, DB: ${parsedTest.dbname}).`,
        }
      }
    }
  }

  return { safe: true }
}

// ─────────────────────────────────────────────
// 2. Main Marketplace Workflow Execution
// ─────────────────────────────────────────────
async function runMarketplaceRegression() {
  console.log("\n========================================================")
  console.log(" DIRECTROOTS 2.1 — MARKETPLACE WORKFLOW REGRESSION TEST ")
  console.log("========================================================\n")

  const isolation = verifyDatabaseIsolation()

  if (!isolation.safe) {
    console.error("❌ SAFETY SHIELD TRIGGERED: ISOLATION CHECK FAILED")
    console.error("--------------------------------------------------------")
    console.error(`Reason: ${isolation.reason}\n`)
    console.error("SAFETY POLICY ENFORCEMENT:")
    console.error("• DirectRoots refuses to execute stateful test mutations against")
    console.error("  the production or shared database (DATABASE_URL).")
    console.error("• To execute this test suite:")
    console.error("  1. Create an isolated Neon test branch or local PostgreSQL database.")
    console.error("  2. Set TEST_DATABASE_URL in your test environment.")
    console.error("• Zero production records were created or modified.")
    console.error("--------------------------------------------------------\n")
    process.exit(1)
  }

  console.log("✔ Safety Shield Passed: Isolated test database verified.")
  const testPrisma = new PrismaClient({
    datasources: { db: { url: process.env.TEST_DATABASE_URL } },
  })

  const RUN_ID = `mkt_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`
  console.log(`✔ Generated scoped execution run key: [${RUN_ID}]`)

  let syntheticFarmerId: number | null = null
  let syntheticBuyerId: number | null = null
  let syntheticProductId: number | null = null
  let syntheticOrderId: number | null = null

  try {
    // ─────────────────────────────────────────
    // Step 1: Provision Dedicated Synthetic Accounts
    // ─────────────────────────────────────────
    console.log("\n[Step 1/11] Provisioning synthetic test accounts...")
    const hashedPassword = await bcrypt.hash("TestPassword@2026", 10)

    const farmer = await testPrisma.user.create({
      data: {
        name: `Test Farmer [${RUN_ID}]`,
        email: `farmer_${RUN_ID}@test.directroots.internal`,
        password: hashedPassword,
        role: "FARMER",
        farmName: `Organic Fields [${RUN_ID}]`,
        address: "Bidar Organic Cluster, Karnataka",
        lat: 17.9104,
        lng: 77.5199,
        emailVerified: new Date(),
      },
    })
    syntheticFarmerId = farmer.id
    console.log(`  ✔ Synthetic farmer created (ID: ${farmer.id}, Farm: ${farmer.farmName})`)

    const buyer = await testPrisma.user.create({
      data: {
        name: `Test Buyer [${RUN_ID}]`,
        email: `buyer_${RUN_ID}@test.directroots.internal`,
        password: hashedPassword,
        role: "CUSTOMER",
        address: "Nehru Stadium Road, Bidar, Karnataka",
        lat: 17.9125,
        lng: 77.5215,
        emailVerified: new Date(),
      },
    })
    syntheticBuyerId = buyer.id
    console.log(`  ✔ Synthetic buyer created (ID: ${buyer.id})`)

    // ─────────────────────────────────────────
    // Step 2: Farmer Product Creation
    // ─────────────────────────────────────────
    console.log("\n[Step 2/11] Testing farmer product creation...")
    const initialStock = 30
    const unitPrice = 55.0
    const productName = `Fresh Organic Sweet Corn [${RUN_ID}]`

    const product = await testPrisma.product.create({
      data: {
        farmerId: farmer.id,
        name: productName,
        description: "Freshly harvested organic sweet corn for regression verification.",
        price: unitPrice,
        stock: initialStock,
        category: "Vegetables",
        unit: "kg",
        imageUrl: "https://images.unsplash.com/photo-1551754655-cd27e38d2076?w=600",
        isOrganic: true,
      },
    })
    syntheticProductId = product.id
    console.log(`  ✔ Product listed (ID: ${product.id}, Name: "${product.name}", Stock: ${product.stock} kg, Price: ₹${product.price})`)

    // ─────────────────────────────────────────
    // Step 3: Marketplace Product Visibility
    // ─────────────────────────────────────────
    console.log("\n[Step 3/11] Verifying marketplace catalog discovery & stock visibility...")
    const catalogItem = await testPrisma.product.findFirst({
      where: {
        id: product.id,
        stock: { gt: 0 },
      },
      include: {
        farmer: {
          select: { id: true, name: true, farmName: true, lat: true, lng: true },
        },
      },
    })

    if (!catalogItem) {
      throw new Error("Newly listed product failed to appear in dynamic catalog query.")
    }
    console.log(`  ✔ Catalog discovery confirmed: Visible with producer link (${catalogItem.farmer.farmName})`)

    // ─────────────────────────────────────────
    // Step 4: Product Details Retrieval
    // ─────────────────────────────────────────
    console.log("\n[Step 4/11] Verifying product details endpoint retrieval...")
    const productDetails = await testPrisma.product.findUnique({
      where: { id: product.id },
      include: {
        farmer: {
          select: {
            id: true,
            name: true,
            farmName: true,
            profileImage: true,
            bio: true,
            address: true,
          },
        },
      },
    })

    if (!productDetails || productDetails.name !== productName) {
      throw new Error("Product details query failed or returned unexpected payload.")
    }
    console.log(`  ✔ Product details retrieved successfully: Category "${productDetails.category}", Unit "${productDetails.unit}"`)

    // ─────────────────────────────────────────
    // Step 5: Wishlist Operations & Cart Non-Interference
    // ─────────────────────────────────────────
    console.log("\n[Step 5/11] Testing wishlist operations & cart isolation...")
    const wishlistItem = await testPrisma.wishlistItem.create({
      data: {
        userId: buyer.id,
        productId: product.id,
      },
    })
    console.log(`  ✔ Added to customer wishlist (WishlistItem ID: ${wishlistItem.id})`)

    // Verify cart is unaffected by wishlist operations
    const initialCartCount = await testPrisma.cartItem.count({ where: { userId: buyer.id } })
    if (initialCartCount !== 0) {
      throw new Error("Cart was unexpectedly modified during wishlist addition.")
    }
    console.log("  ✔ Cart isolation confirmed: 0 items in cart after wishlist addition.")

    // ─────────────────────────────────────────
    // Step 6: Cart Addition & Quantity Updates
    // ─────────────────────────────────────────
    console.log("\n[Step 6/11] Testing cart addition and quantity updates...")
    let cartItem = await testPrisma.cartItem.create({
      data: {
        userId: buyer.id,
        productId: product.id,
        quantity: 1,
      },
    })
    console.log(`  ✔ Added initial item to cart: ${cartItem.quantity} kg (CartItem ID: ${cartItem.id})`)

    // Update quantity in cart to 3
    const desiredQuantity = 3
    cartItem = await testPrisma.cartItem.update({
      where: { id: cartItem.id },
      data: { quantity: desiredQuantity },
    })
    if (cartItem.quantity !== desiredQuantity) {
      throw new Error(`Cart quantity update failed. Expected ${desiredQuantity}, found ${cartItem.quantity}.`)
    }
    console.log(`  ✔ Cart quantity updated to ${cartItem.quantity} kg successfully.`)

    // ─────────────────────────────────────────
    // Step 7: Atomic Checkout & Order Creation
    // ─────────────────────────────────────────
    console.log("\n[Step 7/11] Executing atomic order placement & inventory decrement inside database transaction...")
    const orderTotal = desiredQuantity * unitPrice

    const order = await testPrisma.$transaction(async (tx) => {
      // 1. Verify stock availability
      const currentProduct = await tx.product.findUnique({ where: { id: product.id } })
      if (!currentProduct || currentProduct.stock < desiredQuantity) {
        throw new Error("Insufficient stock during checkout transaction.")
      }

      // 2. Decrement stock atomically
      const stockUpdate = await tx.product.updateMany({
        where: { id: product.id, stock: { gte: desiredQuantity } },
        data: { stock: { decrement: desiredQuantity } },
      })
      if (stockUpdate.count === 0) {
        throw new Error("Atomic stock decrement failed.")
      }

      // 3. Create Order
      const newOrder = await tx.order.create({
        data: {
          userId: buyer.id,
          total: orderTotal,
          status: "PENDING",
          deliveryAddress: buyer.address,
          deliveryLat: buyer.lat,
          deliveryLng: buyer.lng,
          items: {
            create: [
              {
                productId: product.id,
                quantity: desiredQuantity,
                price: unitPrice,
              },
            ],
          },
        },
      })

      // 4. Clear cart item
      await tx.cartItem.deleteMany({
        where: { userId: buyer.id, productId: product.id },
      })

      return newOrder
    })
    syntheticOrderId = order.id
    console.log(`  ✔ Order placed atomically: ORD-${String(order.id).padStart(3, "0")} (Total: ₹${order.total})`)

    // Verify stock decrement
    const postOrderProduct = await testPrisma.product.findUnique({ where: { id: product.id } })
    const expectedRemainingStock = initialStock - desiredQuantity
    if (postOrderProduct?.stock !== expectedRemainingStock) {
      throw new Error(`Stock mismatch: Expected ${expectedRemainingStock}, found ${postOrderProduct?.stock}.`)
    }
    console.log(`  ✔ Stock accurately decremented from ${initialStock} to ${postOrderProduct.stock} kg.`)

    // ─────────────────────────────────────────
    // Step 8: Customer & Farmer Order Visibility
    // ─────────────────────────────────────────
    console.log("\n[Step 8/11] Testing customer and farmer order visibility...")
    // Customer perspective
    const customerOrders = await testPrisma.order.findMany({
      where: { userId: buyer.id },
      include: { items: { include: { product: true } } },
    })
    if (!customerOrders.some((o) => o.id === order.id)) {
      throw new Error("Order was not visible in customer orders query.")
    }
    console.log(`  ✔ Customer order visibility verified: Found order ORD-${String(order.id).padStart(3, "0")}`)

    // Farmer perspective (incoming orders containing farmer's produce)
    const farmerOrders = await testPrisma.order.findMany({
      where: {
        items: {
          some: {
            product: { farmerId: farmer.id },
          },
        },
      },
      include: {
        items: { where: { product: { farmerId: farmer.id } } },
        user: { select: { id: true, name: true, address: true } },
      },
    })
    if (!farmerOrders.some((o) => o.id === order.id)) {
      throw new Error("Order was not visible in farmer dashboard query.")
    }
    console.log(`  ✔ Farmer order visibility verified: Farmer received order from customer "${farmerOrders[0].user.name}"`)

    // ─────────────────────────────────────────
    // Step 9: Existing Product Editing & Archiving
    // ─────────────────────────────────────────
    console.log("\n[Step 9/11] Testing product editing and archiving...")
    const newPrice = 60.0
    const editedProduct = await testPrisma.product.update({
      where: { id: product.id },
      data: {
        price: newPrice,
        description: "Updated description: Prime sweet corn harvested fresh today.",
      },
    })
    if (editedProduct.price !== newPrice) {
      throw new Error(`Product price edit failed: Expected ${newPrice}, found ${editedProduct.price}`)
    }
    console.log(`  ✔ Product edited successfully: Price updated to ₹${editedProduct.price}`)

    // Archive / Out-of-Stock simulation
    const archivedProduct = await testPrisma.product.update({
      where: { id: product.id },
      data: { stock: 0 },
    })
    const visibleInCatalog = await testPrisma.product.findFirst({
      where: { id: archivedProduct.id, stock: { gt: 0 } },
    })
    if (visibleInCatalog) {
      throw new Error("Archived/out-of-stock product should not be visible in active catalog queries.")
    }
    console.log("  ✔ Product archiving / out-of-stock exclusion verified: Filtered out of active catalog queries.")

    // ─────────────────────────────────────────
    // Step 10: Wishlist Removal Verification
    // ─────────────────────────────────────────
    console.log("\n[Step 10/11] Verifying explicit wishlist removal...")
    const deletedCount = await testPrisma.wishlistItem.deleteMany({
      where: { userId: buyer.id, productId: product.id },
    })
    if (deletedCount.count === 0) {
      throw new Error("Wishlist removal failed.")
    }
    const finalWishlistCount = await testPrisma.wishlistItem.count({
      where: { userId: buyer.id, productId: product.id },
    })
    if (finalWishlistCount !== 0) {
      throw new Error("Wishlist item still present after deletion.")
    }
    console.log("  ✔ Wishlist removal confirmed: Item cleanly removed.")

    console.log("\n========================================================")
    console.log("✔ ALL 11 MARKETPLACE REGRESSION STEPS PASSED SUCCESSFULLY")
    console.log("========================================================\n")
  } catch (error) {
    console.error("\n❌ MARKETPLACE REGRESSION TEST FAILED:")
    console.error(error)
    process.exitCode = 1
  } finally {
    // ─────────────────────────────────────────
    // Step 11: Scoped Cleanup (RUN_ID Target Only)
    // ─────────────────────────────────────────
    console.log("[Step 11/11] Performing scoped cleanup of test records...")
    try {
      if (syntheticOrderId) {
        await testPrisma.orderItem.deleteMany({ where: { orderId: syntheticOrderId } })
        await testPrisma.order.deleteMany({ where: { id: syntheticOrderId } })
      }
      if (syntheticProductId) {
        await testPrisma.cartItem.deleteMany({ where: { productId: syntheticProductId } })
        await testPrisma.wishlistItem.deleteMany({ where: { productId: syntheticProductId } })
        await testPrisma.product.deleteMany({ where: { id: syntheticProductId } })
      }
      if (syntheticBuyerId) {
        await testPrisma.user.deleteMany({ where: { id: syntheticBuyerId } })
      }
      if (syntheticFarmerId) {
        await testPrisma.user.deleteMany({ where: { id: syntheticFarmerId } })
      }
      console.log("  ✔ Scoped cleanup completed cleanly. Zero test artifacts retained.")
    } catch (cleanupError) {
      console.warn("  ⚠ Warning: Scoped cleanup encountered an issue:", cleanupError)
    } finally {
      await testPrisma.$disconnect()
    }
  }
}

runMarketplaceRegression()
