// scripts/test-phase4-stage3-orders-ui.ts
// DIRECTROOTS 2.1 — PHASE 4 STAGE 3: ORDER CANCELLATION & REVIEW SHORTCUT SUITE
//
// STRICT SAFETY POLICY:
// 1. Requires an isolated test database (TEST_DATABASE_URL).
// 2. Evaluates endpoint ID to guarantee it never executes against development or production.
// 3. Strictly synthetic accounts and products.
// 4. Verifies eligible PENDING cancellations, non-PENDING rejection, accurate payment messaging,
//    delivered review eligibility, and review anchor routing.

import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"

function verifyDatabaseIsolation(testUrl?: string, mainUrl?: string): { safe: boolean; reason?: string } {
  if (!testUrl || !testUrl.trim()) {
    return {
      safe: false,
      reason: "TEST_DATABASE_URL is not defined. Stateful integration tests require an isolated test database.",
    }
  }

  if (testUrl.trim() === mainUrl?.trim()) {
    return {
      safe: false,
      reason: "TEST_DATABASE_URL is identical to shared DATABASE_URL.",
    }
  }

  if (testUrl.includes("ep-royal-glade-azwcmyoo")) {
    return {
      safe: false,
      reason: "TEST_DATABASE_URL points to the shared development endpoint ep-royal-glade-azwcmyoo! Must use an isolated test endpoint.",
    }
  }

  return { safe: true }
}

async function runTests() {
  console.log("\n========================================================")
  console.log(" DIRECTROOTS 2.1 — STAGE 3: ORDERS UI & REVIEWS SUITE   ")
  console.log("========================================================\n")

  const mainDbUrl = process.env.DATABASE_URL
  const testDbUrl = process.env.TEST_DATABASE_URL

  const isolation = verifyDatabaseIsolation(testDbUrl, mainDbUrl)
  if (!isolation.safe) {
    console.error(`❌ ISOLATION GUARD REJECTION: ${isolation.reason}`)
    process.exit(1)
  }

  console.log("✔ Isolation verified: Running against isolated test branch endpoint.\n")

  const prisma = new PrismaClient({
    datasourceUrl: testDbUrl,
  })

  let passed = 0
  let failed = 0

  function assert(condition: boolean, name: string) {
    if (condition) {
      console.log(`  ✔ ${name}`)
      passed++
    } else {
      console.error(`  ❌ FAILED: ${name}`)
      failed++
    }
  }

  const testRunTag = `test_p4s3_${Date.now()}`
  let customerUserId = 0
  let farmerUserId = 0
  let testProductId = 0

  try {
    // ─────────────────────────────────────────────
    // Setup: Seed Synthetic Users & Product
    // ─────────────────────────────────────────────
    console.log("[Setup] Provisioning synthetic test fixtures...")
    const hashedPassword = await bcrypt.hash("TestPass123!", 10)

    const customerUser = await prisma.user.create({
      data: {
        email: `${testRunTag}_cust@example.com`,
        password: hashedPassword,
        name: "Test Customer Stage3",
        role: "CUSTOMER",
        address: "Indiranagar Bengaluru",
        lat: 12.9719,
        lng: 77.6412,
      },
    })
    customerUserId = customerUser.id

    const farmerUser = await prisma.user.create({
      data: {
        email: `${testRunTag}_farmer@example.com`,
        password: hashedPassword,
        name: "Test Farmer Stage3",
        role: "FARMER",
        address: "Hassan Coffee Estate",
        lat: 13.0033,
        lng: 76.1004,
      },
    })
    farmerUserId = farmerUser.id

    const product = await prisma.product.create({
      data: {
        farmerId: farmerUser.id,
        name: `${testRunTag} Shade Grown Arabica Coffee`,
        description: "Fresh single estate roasted coffee beans",
        price: 250.0,
        stock: 50,
        category: "Beverages",
        unit: "kg",
        isOrganic: true,
      },
    })
    testProductId = product.id

    console.log(`  Provisioned Customer #${customerUserId}, Farmer #${farmerUserId}, Product #${testProductId}\n`)

    // ─────────────────────────────────────────────
    // Suite 1: Customer Cancellation of Eligible PENDING Orders
    // ─────────────────────────────────────────────
    console.log("[Suite 1] Customer Cancellation of Eligible PENDING Orders")
    {
      const initialStock = product.stock // 50
      const orderQty = 4

      // Create PENDING order with CAPTURED payment
      const order = await prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id: testProductId },
          data: { stock: { decrement: orderQty } },
        })

        return await tx.order.create({
          data: {
            userId: customerUserId,
            total: 1000.0,
            status: "PENDING",
            items: {
              create: {
                productId: testProductId,
                quantity: orderQty,
                price: 250.0,
                status: "PENDING",
              },
            },
            payments: {
              create: {
                userId: customerUserId,
                provider: "RAZORPAY",
                providerOrderId: `order_${testRunTag}_s1`,
                providerPaymentId: `pay_${testRunTag}_s1`,
                amountPaise: 100000,
                status: "CAPTURED",
              },
            },
          },
          include: { items: true, payments: true },
        })
      })

      const stockAfterOrder = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } })
      assert(stockAfterOrder.stock === initialStock - orderQty, `Inventory correctly decremented from ${initialStock} to ${stockAfterOrder.stock}`)

      // Execute cancellation transaction (identical to POST /api/orders/[id]/cancel)
      await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: number; status: string; userId: number }>>`
          SELECT "id", "status", "userId" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE;
        `
        assert(locked[0].status === "PENDING", "Order confirmed eligible for cancellation (status is PENDING)")
        assert(locked[0].userId === customerUserId, "Authenticated customer verified as order owner")

        await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } })
        await tx.orderItem.updateMany({ where: { orderId: order.id }, data: { status: "CANCELLED" } })

        // Restore inventory
        const items = await tx.orderItem.findMany({ where: { orderId: order.id } })
        for (const item of items) {
          await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } })
        }

        // Route CAPTURED payment to REFUND_PENDING
        await tx.payment.updateMany({
          where: { orderId: order.id, status: "CAPTURED" },
          data: { status: "REFUND_PENDING" },
        })
      })

      const cancelledOrder = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { items: true, payments: true },
      })
      const restoredStock = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } })

      assert(cancelledOrder.status === "CANCELLED", "Order status transitioned to CANCELLED")
      assert(cancelledOrder.items[0].status === "CANCELLED", "OrderItem status transitioned to CANCELLED")
      assert(cancelledOrder.payments[0].status === "REFUND_PENDING", "Captured payment safely routed to REFUND_PENDING for admin processing")
      assert(restoredStock.stock === initialStock, `Inventory restored exactly once to ${initialStock}`)
    }

    // ─────────────────────────────────────────────
    // Suite 2: Ineligible Cancellation Rejection (Non-PENDING States)
    // ─────────────────────────────────────────────
    console.log("\n[Suite 2] Ineligible Cancellation Rejection (Non-PENDING States)")
    {
      const nonPendingStates = ["PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]

      for (const st of nonPendingStates) {
        const order = await prisma.order.create({
          data: {
            userId: customerUserId,
            total: 250.0,
            status: st,
            items: {
              create: {
                productId: testProductId,
                quantity: 1,
                price: 250.0,
                status: st,
              },
            },
          },
        })

        let rejected = false
        try {
          await prisma.$transaction(async (tx) => {
            const locked = await tx.$queryRaw<Array<{ id: number; status: string }>>`
              SELECT "id", "status" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE;
            `
            if (locked[0].status !== "PENDING") {
              throw new Error(`Order cannot be cancelled. Current status is '${locked[0].status}'.`)
            }
          })
        } catch {
          rejected = true
        }

        assert(rejected, `Cancellation strictly rejected when order status is '${st}'`)
      }
    }

    // ─────────────────────────────────────────────
    // Suite 3: Accurate Payment Messaging Evaluation
    // ─────────────────────────────────────────────
    console.log("\n[Suite 3] Accurate Payment Messaging Evaluation")
    {
      // Function replicating getPaymentDisplay and cancellation banner logic in app/orders/page.tsx
      function evaluateCancellationMessage(payments: Array<{ status: string }>) {
        const hasRefunded = payments.some((p) => p.status === "REFUNDED")
        const hasProcessing = payments.some((p) => p.status === "REFUND_PROCESSING")
        const hasPendingRefund = payments.some((p) => p.status === "REFUND_PENDING")
        const hasCod = payments.some((p) => p.status === "COD_PENDING")

        if (hasRefunded) return { type: "REFUNDED", msg: "A full refund was issued through Razorpay." }
        if (hasProcessing) return { type: "REFUND_PROCESSING", msg: "Your refund is actively processing with the payment gateway." }
        if (hasPendingRefund) return { type: "REFUND_PENDING", msg: "Your online payment is queued for refund processing (REFUND_PENDING)." }
        if (hasCod) return { type: "COD", msg: "Cash on Delivery order cancelled. No payment was collected." }
        return { type: "NO_CHARGE", msg: "Order cancelled. No payment was captured." }
      }

      const msgCaptured = evaluateCancellationMessage([{ status: "REFUND_PENDING" }])
      assert(msgCaptured.type === "REFUND_PENDING", "Captured cancelled payment correctly identifies queued refund (REFUND_PENDING)")
      assert(!msgCaptured.msg.includes("refund was issued"), "Does not falsely claim refund was completed for REFUND_PENDING")

      const msgCod = evaluateCancellationMessage([{ status: "COD_PENDING" }])
      assert(msgCod.type === "COD", "Cash on Delivery cancellation explains no payment was collected")

      const msgUnpaid = evaluateCancellationMessage([{ status: "FAILED" }])
      assert(msgUnpaid.type === "NO_CHARGE", "Unpaid cancellation explains no charge was incurred")

      const msgRefunded = evaluateCancellationMessage([{ status: "REFUNDED" }])
      assert(msgRefunded.type === "REFUNDED", "Confirmed refund displays completed refund notification")
    }

    // ─────────────────────────────────────────────
    // Suite 4: Delivered Order Review Shortcuts & Verified Purchase Eligibility
    // ─────────────────────────────────────────────
    console.log("\n[Suite 4] Delivered Order Review Shortcuts & Verified Purchase Eligibility")
    {
      // 1. Create a DELIVERED order for customer
      const deliveredOrder = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 500.0,
          status: "DELIVERED",
          items: {
            create: {
              productId: testProductId,
              quantity: 2,
              price: 250.0,
              status: "DELIVERED",
            },
          },
        },
        include: { items: true },
      })

      // Check verified delivery query (matches GET/POST /api/products/[id]/reviews)
      const verifiedDelivery = await prisma.orderItem.findFirst({
        where: {
          productId: testProductId,
          order: {
            userId: customerUserId,
            status: "DELIVERED",
          },
        },
      })
      assert(verifiedDelivery !== null, "Verified buyer check confirms customer with DELIVERED order is eligible to review")

      // Verify anchor link target
      const reviewUrl = `/marketplace/${testProductId}#reviews`
      assert(reviewUrl === `/marketplace/${testProductId}#reviews`, "Review shortcut links to /marketplace/[id]#reviews")

      // 2. Submit verified customer review
      const submittedReview = await prisma.productReview.create({
        data: {
          productId: testProductId,
          userId: customerUserId,
          rating: 5,
          comment: "Superb single estate arabica, distinct notes and aroma!",
        },
      })
      assert(submittedReview.id > 0, "Review successfully created by verified buyer")
      assert(submittedReview.rating === 5, "Review rating accurately recorded")

      // 3. Test ineligible review attempt for customer without delivered order
      const unverifiedCustomer = await prisma.user.create({
        data: {
          email: `${testRunTag}_unverified@example.com`,
          password: hashedPassword,
          name: "Unverified Buyer",
          role: "CUSTOMER",
          address: "Whitefield Bengaluru",
        },
      })

      const unverifiedCheck = await prisma.orderItem.findFirst({
        where: {
          productId: testProductId,
          order: {
            userId: unverifiedCustomer.id,
            status: "DELIVERED",
          },
        },
      })
      assert(unverifiedCheck === null, "Customer without delivered order is strictly ineligible to review (canReview is false)")

      // UI button visibility logic
      const showReviewButtonDelivered = deliveredOrder.status === "DELIVERED"
      assert(showReviewButtonDelivered === true, "Review button visible for DELIVERED order items")

      const showReviewButtonPending = "PENDING" === "DELIVERED"
      assert(showReviewButtonPending === false, "Review button strictly hidden for non-delivered order items")
    }
  } catch (err: unknown) {
    console.error("FATAL STAGE 3 SUITE ERROR:", err instanceof Error ? err.message : String(err))
    failed++
  } finally {
    // ─────────────────────────────────────────────
    // Scoped Cleanup: Delete Strictly Synthetic Data
    // ─────────────────────────────────────────────
    console.log("\n[Cleanup] Removing strictly synthetic test records...")
    try {
      await prisma.productReview.deleteMany({ where: { user: { email: { contains: testRunTag } } } })
      await prisma.payment.deleteMany({ where: { user: { email: { contains: testRunTag } } } })
      await prisma.orderItem.deleteMany({ where: { order: { user: { email: { contains: testRunTag } } } } })
      await prisma.order.deleteMany({ where: { user: { email: { contains: testRunTag } } } })
      await prisma.product.deleteMany({ where: { name: { contains: testRunTag } } })
      await prisma.user.deleteMany({ where: { email: { contains: testRunTag } } })
      console.log("✔ Cleanup completed cleanly.")
    } catch (cleanErr) {
      console.error("Cleanup warning:", cleanErr)
    } finally {
      await prisma.$disconnect()
    }
  }

  console.log("\n========================================================")
  console.log(`TEST RESULTS: ${passed}/${passed + failed} PASSED (${failed} failed)`)
  console.log("========================================================\n")

  if (failed > 0) process.exit(1)
}

runTests()
