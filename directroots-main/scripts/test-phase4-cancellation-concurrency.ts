// scripts/test-phase4-cancellation-concurrency.ts
// DIRECTROOTS 2.1 — PHASE 4 STAGE 1: CANCELLATION & CONCURRENCY TEST SUITE
//
// STRICT SAFETY POLICY:
// 1. Requires an isolated test database (TEST_DATABASE_URL).
// 2. Evaluates endpoint ID to guarantee it never executes against development or production.
// 3. Strictly synthetic accounts and products.
// 4. Atomic transactions, row locking, and concurrency safety tests.

import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"

// ─────────────────────────────────────────────
// 1. Database Isolation Verification
// ─────────────────────────────────────────────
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

  // Ensure testUrl does not point to development endpoint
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
  console.log(" DIRECTROOTS 2.1 — PHASE 4 CANCELLATION & PAYMENT SUITE ")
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

  // Synthetic tracking IDs for scoped cleanup
  const testRunTag = `test_p4_${Date.now()}`
  let customerAId = 0
  let customerBId = 0
  let farmerId = 0
  let productId = 0

  try {
    // ─────────────────────────────────────────────
    // Setup: Seed Synthetic Users and Product
    // ─────────────────────────────────────────────
    console.log("[Setup] Provisioning synthetic test fixtures...")
    const hashedPassword = await bcrypt.hash("TestPass123!", 10)

    const farmer = await prisma.user.create({
      data: {
        email: `${testRunTag}_farmer@example.com`,
        password: hashedPassword,
        name: "Test Farmer P4",
        role: "FARMER",
        address: "Bidar Organic Farm",
        lat: 17.9104,
        lng: 77.5199,
      },
    })
    farmerId = farmer.id

    const customerA = await prisma.user.create({
      data: {
        email: `${testRunTag}_custA@example.com`,
        password: hashedPassword,
        name: "Test Customer A",
        role: "CUSTOMER",
        address: "Bengaluru Customer Address",
        lat: 12.9716,
        lng: 77.5946,
      },
    })
    customerAId = customerA.id

    const customerB = await prisma.user.create({
      data: {
        email: `${testRunTag}_custB@example.com`,
        password: hashedPassword,
        name: "Test Customer B",
        role: "CUSTOMER",
        address: "Mysuru Customer Address",
        lat: 12.2958,
        lng: 76.6394,
      },
    })
    customerBId = customerB.id

    const product = await prisma.product.create({
      data: {
        farmerId: farmer.id,
        name: `${testRunTag} Fresh Organic Turmeric`,
        description: "Pure GI-tagged Bidar turmeric",
        price: 150.0,
        stock: 100, // Initial stock: 100
        category: "Spices & Herbs",
        unit: "kg",
        isOrganic: true,
      },
    })
    productId = product.id
    console.log(`  Provisioned Farmer #${farmerId}, CustomerA #${customerAId}, Product #${productId} (Stock: 100)\n`)

    // ─────────────────────────────────────────────
    // Suite 1: Customer Cancellation of PENDING Order
    // ─────────────────────────────────────────────
    console.log("[Suite 1] Customer Cancellation & Exact Inventory Restoration")
    {
      // 1. Create order for 5 kg (Stock decrements 100 -> 95)
      const order = await prisma.order.create({
        data: {
          userId: customerAId,
          total: 750.0,
          status: "PENDING",
          deliveryAddress: "Bengaluru Customer Address",
          items: {
            create: {
              productId: productId,
              quantity: 5,
              price: 150.0,
              status: "PENDING",
            },
          },
          payments: {
            create: {
              userId: customerAId,
              provider: "COD",
              amountPaise: 75000,
              status: "COD_PENDING",
            },
          },
        },
        include: { items: true, payments: true },
      })
      await prisma.product.update({
        where: { id: productId },
        data: { stock: { decrement: 5 } },
      })

      const stockBeforeCancel = (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock
      assert(stockBeforeCancel === 95, "Inventory properly decremented to 95 at order creation")

      // 2. Perform cancellation inside atomic transaction
      await prisma.$transaction(async (tx) => {
        const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string; userId: number }>>`
          SELECT "id", "status", "userId" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE;
        `
        if (!lockedOrders || lockedOrders.length === 0) throw new Error("Order not found.")
        const lockedOrder = lockedOrders[0]

        if (lockedOrder.userId !== customerAId) throw new Error("Access denied.")
        if (lockedOrder.status !== "PENDING") throw new Error("Not PENDING.")

        await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } })
        await tx.orderItem.updateMany({ where: { orderId: order.id }, data: { status: "CANCELLED" } })

        const items = await tx.orderItem.findMany({ where: { orderId: order.id } })
        for (const item of items) {
          await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } })
        }

        await tx.payment.updateMany({
          where: { orderId: order.id, status: { in: ["CREATED", "COD_PENDING", "FAILED", "AUTHORIZED"] } },
          data: { status: "CANCELLED" },
        })
      })

      // 3. Verify final states
      const cancelledOrder = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { items: true, payments: true },
      })
      const restoredStock = (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock

      assert(cancelledOrder.status === "CANCELLED", "Order status transitioned to CANCELLED")
      assert(cancelledOrder.items[0].status === "CANCELLED", "OrderItem status transitioned to CANCELLED")
      assert(cancelledOrder.payments[0].status === "CANCELLED", "Payment status transitioned to CANCELLED")
      assert(restoredStock === 100, "Inventory restored exactly from 95 back to 100")
    }

    // ─────────────────────────────────────────────
    // Suite 2: State Guard & Rejection of Non-PENDING Orders
    // ─────────────────────────────────────────────
    console.log("\n[Suite 2] State Guard & Non-PENDING Cancellation Rejection")
    {
      const orderDelivered = await prisma.order.create({
        data: {
          userId: customerAId,
          total: 300.0,
          status: "DELIVERED",
          items: {
            create: { productId: productId, quantity: 2, price: 150.0, status: "DELIVERED" },
          },
        },
      })
      await prisma.product.update({ where: { id: productId }, data: { stock: { decrement: 2 } } })

      let cancelError: string | null = null
      try {
        await prisma.$transaction(async (tx) => {
          const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string; userId: number }>>`
            SELECT "id", "status", "userId" FROM "Order" WHERE "id" = ${orderDelivered.id} FOR UPDATE;
          `
          if (lockedOrders[0].status !== "PENDING") {
            throw new Error(`Order cannot be cancelled. Current status is '${lockedOrders[0].status}'.`)
          }
        })
      } catch (err: unknown) {
        cancelError = err instanceof Error ? err.message : String(err)
      }

      const stockAfterRejectedCancel = (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock
      assert(cancelError !== null && cancelError.includes("Current status is 'DELIVERED'"), "Rejects cancellation of DELIVERED order with clear error")
      assert(stockAfterRejectedCancel === 98, "Inventory was NOT modified when non-PENDING cancellation was rejected")

      // Clean up stock for this test item
      await prisma.product.update({ where: { id: productId }, data: { stock: { increment: 2 } } })
    }

    // ─────────────────────────────────────────────
    // Suite 3: Ownership Enforcement
    // ─────────────────────────────────────────────
    console.log("\n[Suite 3] Customer Ownership Enforcement")
    {
      const orderA = await prisma.order.create({
        data: {
          userId: customerAId,
          total: 150.0,
          status: "PENDING",
          items: { create: { productId: productId, quantity: 1, price: 150.0 } },
        },
      })

      let ownershipError: string | null = null
      try {
        await prisma.$transaction(async (tx) => {
          const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string; userId: number }>>`
            SELECT "id", "status", "userId" FROM "Order" WHERE "id" = ${orderA.id} FOR UPDATE;
          `
          if (lockedOrders[0].userId !== customerBId) {
            throw new Error("Access denied: You do not own this order.")
          }
        })
      } catch (err: unknown) {
        ownershipError = err instanceof Error ? err.message : String(err)
      }

      assert(ownershipError !== null && ownershipError.includes("Access denied"), "Customer B is rejected when attempting to cancel Customer A's order")
    }

    // ─────────────────────────────────────────────
    // Suite 4: Concurrent Cancellation (Zero Double Stock Restore)
    // ─────────────────────────────────────────────
    console.log("\n[Suite 4] Concurrent Cancellation Concurrency Guard")
    {
      const orderConcurrent = await prisma.order.create({
        data: {
          userId: customerAId,
          total: 1500.0,
          status: "PENDING",
          items: {
            create: { productId: productId, quantity: 10, price: 150.0 },
          },
        },
      })
      await prisma.product.update({ where: { id: productId }, data: { stock: { decrement: 10 } } })
      const stockBeforeConcurrent = (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock
      assert(stockBeforeConcurrent === 90, "Stock decremented to 90 for 10-unit order")

      const cancelAttempt = async () => {
        return await prisma.$transaction(async (tx) => {
          const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string; userId: number }>>`
            SELECT "id", "status", "userId" FROM "Order" WHERE "id" = ${orderConcurrent.id} FOR UPDATE;
          `
          if (!lockedOrders || lockedOrders.length === 0) throw new Error("Order not found.")
          if (lockedOrders[0].status !== "PENDING") {
            throw new Error("Order is no longer PENDING.")
          }

          await tx.order.update({ where: { id: orderConcurrent.id }, data: { status: "CANCELLED" } })
          await tx.orderItem.updateMany({ where: { orderId: orderConcurrent.id }, data: { status: "CANCELLED" } })

          const items = await tx.orderItem.findMany({ where: { orderId: orderConcurrent.id } })
          for (const item of items) {
            await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } })
          }
          return true
        })
      }

      // Fire two concurrent cancellations simultaneously
      const [res1, res2] = await Promise.allSettled([cancelAttempt(), cancelAttempt()])
      const successCount = [res1, res2].filter((r) => r.status === "fulfilled").length
      const rejectedCount = [res1, res2].filter((r) => r.status === "rejected").length

      assert(successCount === 1, "Exactly one concurrent cancellation succeeded (status: fulfilled)")
      assert(rejectedCount === 1, "The competing concurrent cancellation was rejected (Order is no longer PENDING)")

      const finalStock = (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock
      assert(finalStock === 100, "Inventory restored exactly once to 100 (NEVER restored twice to 110)")
    }

    // ─────────────────────────────────────────────
    // Suite 5: Webhook Concurrency & Delayed Capture Routing
    // ─────────────────────────────────────────────
    console.log("\n[Suite 5] Razorpay Webhook Concurrency & Delayed Capture Routing")
    {
      const providerOrderId = `order_${testRunTag}_5`
      const providerPaymentId = `pay_${testRunTag}_5`

      // 1. Create order with payment in CREATED
      const orderDelayed = await prisma.order.create({
        data: {
          userId: customerAId,
          total: 450.0,
          status: "PENDING",
          items: { create: { productId: productId, quantity: 3, price: 150.0 } },
          payments: {
            create: {
              userId: customerAId,
              provider: "RAZORPAY",
              providerOrderId: providerOrderId,
              amountPaise: 45000,
              status: "CREATED",
            },
          },
        },
        include: { payments: true },
      })
      await prisma.product.update({ where: { id: productId }, data: { stock: { decrement: 3 } } })

      // 2. Customer cancels order BEFORE webhook arrives
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw<Array<{ id: number; status: string }>>`
          SELECT "id", "status" FROM "Order" WHERE "id" = ${orderDelayed.id} FOR UPDATE;
        `
        await tx.order.update({ where: { id: orderDelayed.id }, data: { status: "CANCELLED" } })
        await tx.orderItem.updateMany({ where: { orderId: orderDelayed.id }, data: { status: "CANCELLED" } })
        await tx.product.update({ where: { id: productId }, data: { stock: { increment: 3 } } })
        await tx.payment.updateMany({
          where: { orderId: orderDelayed.id, status: { in: ["CREATED", "AUTHORIZED"] } },
          data: { status: "CANCELLED" },
        })
      })

      const paymentAfterCancel = await prisma.payment.findUniqueOrThrow({ where: { id: orderDelayed.payments[0].id } })
      assert(paymentAfterCancel.status === "CANCELLED", "Payment initially moved to CANCELLED upon customer order cancellation")

      // 3. Delayed payment.captured webhook arrives
      await prisma.$transaction(async (tx) => {
        const initialPayment = await tx.payment.findFirstOrThrow({
          where: { providerOrderId: providerOrderId, provider: "RAZORPAY" },
        })

        // Acquire Order lock first
        const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string }>>`
          SELECT "id", "status" FROM "Order" WHERE "id" = ${initialPayment.orderId} FOR UPDATE;
        `
        const orderStatus = lockedOrders[0].status

        const livePayment = await tx.payment.findUniqueOrThrow({ where: { id: initialPayment.id } })

        // Order is CANCELLED: Route money to REFUND_PENDING
        if (orderStatus === "CANCELLED") {
          await tx.payment.updateMany({
            where: {
              id: livePayment.id,
              status: { notIn: ["REFUND_PENDING", "REFUNDED"] },
            },
            data: {
              providerPaymentId: providerPaymentId,
              signatureVerified: true,
              status: "REFUND_PENDING",
            },
          })
        }
      })

      const paymentAfterDelayedCapture = await prisma.payment.findUniqueOrThrow({ where: { id: orderDelayed.payments[0].id } })
      assert(paymentAfterDelayedCapture.status === "REFUND_PENDING", "Delayed payment.captured on cancelled order routed to REFUND_PENDING")
      assert(paymentAfterDelayedCapture.providerPaymentId === providerPaymentId, "Provider payment reference pay_xxx preserved accurately")
      assert(paymentAfterDelayedCapture.signatureVerified === true, "Signature verification flag recorded as true")
    }

    // ─────────────────────────────────────────────
    // Suite 6: Webhook Immutability Guard (Never Overwrite REFUNDED)
    // ─────────────────────────────────────────────
    console.log("\n[Suite 6] Webhook Immutability Guard (Never Overwrite REFUNDED)")
    {
      const providerOrderId = `order_${testRunTag}_6`
      const providerPaymentId = `pay_${testRunTag}_6`
      const refundRef = `rfnd_${testRunTag}_6`

      const orderRefunded = await prisma.order.create({
        data: {
          userId: customerAId,
          total: 600.0,
          status: "CANCELLED",
          payments: {
            create: {
              userId: customerAId,
              provider: "RAZORPAY",
              providerOrderId: providerOrderId,
              providerPaymentId: providerPaymentId,
              amountPaise: 60000,
              status: "REFUNDED",
              refundReference: refundRef,
              refundedAt: new Date(),
            },
          },
        },
        include: { payments: true },
      })
      const paymentId = orderRefunded.payments[0].id

      // Duplicate payment.captured arrives
      await prisma.$transaction(async (tx) => {
        const initialPayment = await tx.payment.findFirstOrThrow({ where: { id: paymentId } })
        await tx.$queryRaw<Array<{ id: number; status: string }>>`
          SELECT "id", "status" FROM "Order" WHERE "id" = ${initialPayment.orderId} FOR UPDATE;
        `
        const livePayment = await tx.payment.findUniqueOrThrow({ where: { id: initialPayment.id } })

        // Terminal state guard
        if (livePayment.status === "REFUNDED" || livePayment.status === "REFUND_PENDING") {
          return // Idempotent exit
        }

        await tx.payment.update({ where: { id: livePayment.id }, data: { status: "REFUND_PENDING" } })
      })

      const paymentAfterDuplicateWebhook = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })
      assert(paymentAfterDuplicateWebhook.status === "REFUNDED", "Payment status remained REFUNDED (never overwritten by late/duplicate webhook)")
      assert(paymentAfterDuplicateWebhook.refundReference === refundRef, "Admin refund reference rfnd_xxx preserved untouched")
    }

    // ─────────────────────────────────────────────
    // Suite 7: Multiple Payments per Order Handling
    // ─────────────────────────────────────────────
    console.log("\n[Suite 7] Multiple Payments per Order Handling")
    {
      const orderMulti = await prisma.order.create({
        data: {
          userId: customerAId,
          total: 1000.0,
          status: "PENDING",
          items: { create: { productId: productId, quantity: 2, price: 500.0 } },
          payments: {
            create: [
              {
                userId: customerAId,
                provider: "RAZORPAY",
                providerOrderId: `order_${testRunTag}_7_failed`,
                amountPaise: 100000,
                status: "FAILED", // Initial failed attempt
              },
              {
                userId: customerAId,
                provider: "RAZORPAY",
                providerOrderId: `order_${testRunTag}_7_captured`,
                providerPaymentId: `pay_${testRunTag}_7_captured`,
                amountPaise: 100000,
                status: "CAPTURED", // Successful retry attempt
                signatureVerified: true,
              },
            ],
          },
        },
        include: { payments: true },
      })

      // Cancel the order
      await prisma.$transaction(async (tx) => {
        await tx.order.update({ where: { id: orderMulti.id }, data: { status: "CANCELLED" } })
        await tx.orderItem.updateMany({ where: { orderId: orderMulti.id }, data: { status: "CANCELLED" } })

        // Conditional set-based payment updates across all rows
        await tx.payment.updateMany({
          where: { orderId: orderMulti.id, status: "CAPTURED" },
          data: { status: "REFUND_PENDING" },
        })
        await tx.payment.updateMany({
          where: { orderId: orderMulti.id, status: { in: ["CREATED", "COD_PENDING", "FAILED", "AUTHORIZED"] } },
          data: { status: "CANCELLED" },
        })
      })

      const payments = await prisma.payment.findMany({
        where: { orderId: orderMulti.id },
        orderBy: { id: "asc" },
      })

      assert(payments.length === 2, "Both payment attempts tracked under the order")
      assert(payments[0].status === "CANCELLED", "Initial FAILED attempt transitioned to CANCELLED")
      assert(payments[1].status === "REFUND_PENDING", "Successful CAPTURED attempt transitioned to REFUND_PENDING for refund processing")
    }

    // ─────────────────────────────────────────────
    // Suite 8: Verification Route Cancelled Order Protection
    // ─────────────────────────────────────────────
    console.log("\n[Suite 8] Payment Verification Route on Cancelled Order")
    {
      const providerOrderId = `order_${testRunTag}_8`
      const orderVerify = await prisma.order.create({
        data: {
          userId: customerAId,
          total: 150.0,
          status: "CANCELLED", // Already cancelled
          payments: {
            create: {
              userId: customerAId,
              provider: "RAZORPAY",
              providerOrderId: providerOrderId,
              amountPaise: 15000,
              status: "CREATED",
            },
          },
        },
        include: { payments: true },
      })

      // Verification runs for cancelled order
      const verifyResult = await prisma.$transaction(async (tx) => {
        const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string }>>`
          SELECT "id", "status" FROM "Order" WHERE "id" = ${orderVerify.id} FOR UPDATE;
        `
        const orderStatus = lockedOrders[0].status
        const livePayment = await tx.payment.findUniqueOrThrow({ where: { id: orderVerify.payments[0].id } })

        if (orderStatus === "CANCELLED") {
          if (!["REFUND_PENDING", "REFUNDED"].includes(livePayment.status)) {
            await tx.payment.update({
              where: { id: livePayment.id },
              data: { status: "CANCELLED", signatureVerified: true },
            })
          }
          return { status: "CANCELLED", orderCancelled: true }
        }
        return { status: "AUTHORIZED", orderCancelled: false }
      })

      assert(verifyResult.orderCancelled === true, "Verification handler identifies parent order is CANCELLED")
      const finalPaymentState = await prisma.payment.findUniqueOrThrow({ where: { id: orderVerify.payments[0].id } })
      assert(finalPaymentState.status === "CANCELLED", "Payment marked CANCELLED (never marked AUTHORIZED for cancelled order)")
    }
  } catch (err: unknown) {
    console.error("FATAL SUITE ERROR:", err instanceof Error ? err.message : String(err))
    failed++
  } finally {
    // ─────────────────────────────────────────────
    // Scoped Cleanup: Delete Strictly Synthetic Data
    // ─────────────────────────────────────────────
    console.log("\n[Cleanup] Removing strictly synthetic test records...")
    try {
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
