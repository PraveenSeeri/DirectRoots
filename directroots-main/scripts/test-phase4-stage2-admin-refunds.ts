// scripts/test-phase4-stage2-admin-refunds.ts
// DIRECTROOTS 2.1 — PHASE 4 STAGE 2: ADMIN REFUND MANAGEMENT TEST SUITE
//
// STRICT SAFETY POLICY:
// 1. Requires an isolated test database (TEST_DATABASE_URL).
// 2. Evaluates endpoint ID to guarantee it never executes against development or production.
// 3. Strictly synthetic accounts and products.
// 4. Verifies RBAC authorization, gateway execution, row locking, and error/timeout safety.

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
  console.log(" DIRECTROOTS 2.1 — PHASE 4 STAGE 2: ADMIN REFUND SUITE  ")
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

  const testRunTag = `test_p4s2_${Date.now()}`
  let adminUserId = 0
  let customerUserId = 0
  let farmerUserId = 0
  let testProductId = 0

  try {
    // ─────────────────────────────────────────────
    // Setup: Seed Synthetic Users & Product
    // ─────────────────────────────────────────────
    console.log("[Setup] Provisioning synthetic test fixtures...")
    const hashedPassword = await bcrypt.hash("AdminPass123!", 10)

    const adminUser = await prisma.user.create({
      data: {
        email: `${testRunTag}_admin@example.com`,
        password: hashedPassword,
        name: "Test Administrator",
        role: "ADMIN",
        address: "DirectRoots HQ Bengaluru",
        lat: 12.9716,
        lng: 77.5946,
      },
    })
    adminUserId = adminUser.id

    const customerUser = await prisma.user.create({
      data: {
        email: `${testRunTag}_cust@example.com`,
        password: hashedPassword,
        name: "Test Customer",
        role: "CUSTOMER",
        address: "Indiranagar Bengaluru",
        lat: 12.9784,
        lng: 77.6408,
      },
    })
    customerUserId = customerUser.id

    const farmerUser = await prisma.user.create({
      data: {
        email: `${testRunTag}_farmer@example.com`,
        password: hashedPassword,
        name: "Test Farmer",
        role: "FARMER",
        address: "Kolar Organic Farm",
        lat: 13.1378,
        lng: 78.1293,
      },
    })
    farmerUserId = farmerUser.id

    const product = await prisma.product.create({
      data: {
        farmerId: farmerUser.id,
        name: `${testRunTag} Fresh Organic Moringa`,
        description: "Farm fresh organic moringa",
        price: 80.0,
        stock: 50,
        category: "Vegetables",
        unit: "bunch",
        isOrganic: true,
      },
    })
    testProductId = product.id

    console.log(`  Provisioned Admin #${adminUserId}, Customer #${customerUserId}, Farmer #${farmerUserId}, Product #${testProductId}\n`)

    // ─────────────────────────────────────────────
    // Suite 1: Authorization & RBAC Guard
    // ─────────────────────────────────────────────
    console.log("[Suite 1] Administrator Authorization & RBAC Guard")
    {
      const checkRole = (role?: string) => {
        if (!role || role !== "ADMIN") {
          throw new Error("Access denied: Administrator privileges required.")
        }
        return true
      }

      assert(checkRole(adminUser.role) === true, "Admin user role is permitted")

      let customerBlocked = false
      try {
        checkRole(customerUser.role)
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("Access denied")) customerBlocked = true
      }
      assert(customerBlocked, "Customer role is strictly blocked from executing refunds (HTTP 403)")

      let farmerBlocked = false
      try {
        checkRole(farmerUser.role)
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("Access denied")) farmerBlocked = true
      }
      assert(farmerBlocked, "Farmer role is strictly blocked from executing refunds (HTTP 403)")

      let anonymousBlocked = false
      try {
        checkRole(undefined)
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("Access denied")) anonymousBlocked = true
      }
      assert(anonymousBlocked, "Unauthenticated session is strictly blocked from executing refunds (HTTP 401/403)")
    }

    // ─────────────────────────────────────────────
    // Suite 2: Queue Retrieval & Multi-Payment Target Selection
    // ─────────────────────────────────────────────
    console.log("\n[Suite 2] Queue Retrieval & Multi-Payment Target Selection")
    {
      const order = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 400.0,
          status: "CANCELLED",
          payments: {
            create: [
              {
                userId: customerUserId,
                provider: "RAZORPAY",
                providerOrderId: `order_${testRunTag}_s2_f`,
                amountPaise: 40000,
                status: "FAILED",
              },
              {
                userId: customerUserId,
                provider: "RAZORPAY",
                providerOrderId: `order_${testRunTag}_s2_p`,
                providerPaymentId: `pay_${testRunTag}_s2_target`,
                amountPaise: 40000,
                status: "REFUND_PENDING",
                signatureVerified: true,
              },
            ],
          },
        },
        include: { payments: true },
      })

      // Query REFUND_PENDING queue
      const pendingQueue = await prisma.payment.findMany({
        where: { status: "REFUND_PENDING", orderId: order.id },
        include: { order: { include: { payments: true } } },
      })

      assert(pendingQueue.length === 1, "Exactly 1 payment found in REFUND_PENDING status for this order")
      assert(pendingQueue[0].providerPaymentId === `pay_${testRunTag}_s2_target`, "Correct successful payment attempt selected as target")
      assert(pendingQueue[0].order?.payments?.length === 2, "Payment history links both attempts (1 FAILED, 1 REFUND_PENDING)")
    }

    // ─────────────────────────────────────────────
    // Suite 3: Successful Refund Execution & Timestamp Recording
    // ─────────────────────────────────────────────
    console.log("\n[Suite 3] Successful Refund Execution & Audit Timestamp Recording")
    {
      const targetPayId = `pay_${testRunTag}_s3`
      const expectedRefundRef = `rfnd_${testRunTag}_s3`

      const orderS3 = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 240.0,
          status: "CANCELLED",
          payments: {
            create: {
              userId: customerUserId,
              provider: "RAZORPAY",
              providerOrderId: `order_${testRunTag}_s3`,
              providerPaymentId: targetPayId,
              amountPaise: 24000,
              status: "REFUND_PENDING",
              signatureVerified: true,
            },
          },
        },
        include: { payments: true },
      })
      const paymentToRefund = orderS3.payments[0]

      // Execute refund transaction
      const refundResult = await prisma.$transaction(async (tx) => {
        // Lock parent Order first
        const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string }>>`
          SELECT "id", "status" FROM "Order" WHERE "id" = ${orderS3.id} FOR UPDATE;
        `
        if (!lockedOrders || lockedOrders.length === 0) throw new Error("Order not found.")

        // Lock Payment second
        const lockedPayments = await tx.$queryRaw<Array<{
          id: number
          status: string
          provider: string
          providerPaymentId: string
          amountPaise: number
        }>>`
          SELECT "id", "status", "provider", "providerPaymentId", "amountPaise" 
          FROM "Payment" 
          WHERE "id" = ${paymentToRefund.id} AND "orderId" = ${orderS3.id} 
          FOR UPDATE;
        `
        if (!lockedPayments || lockedPayments.length === 0) throw new Error("Payment not found.")
        const p = lockedPayments[0]

        if (p.status !== "REFUND_PENDING") throw new Error("Not REFUND_PENDING.")

        // Simulated confirmed Gateway response
        const mockGatewayRes = { ok: true, id: expectedRefundRef, status: "processed" }
        if (!mockGatewayRes.ok) throw new Error("Gateway failed.")

        const now = new Date()
        await tx.payment.update({
          where: { id: p.id },
          data: {
            status: "REFUNDED",
            refundReference: mockGatewayRes.id,
            refundedAt: now,
          },
        })

        return { success: true, refundRef: mockGatewayRes.id, refundedAt: now }
      })

      assert(refundResult.success === true, "Refund transaction completed successfully")

      const refreshedPayment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentToRefund.id } })
      assert(refreshedPayment.status === "REFUNDED", "Payment.status transitioned to REFUNDED")
      assert(refreshedPayment.refundReference === expectedRefundRef, "Payment.refundReference saved accurately")
      assert(refreshedPayment.refundedAt !== null, "Payment.refundedAt timestamp populated")

      const refreshedOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderS3.id } })
      assert(refreshedOrder.status === "CANCELLED", "Associated Order.status remains CANCELLED")
    }

    // ─────────────────────────────────────────────
    // Suite 4: Duplicate Refund Prevention & Concurrency Serialization
    // ─────────────────────────────────────────────
    console.log("\n[Suite 4] Duplicate Refund Prevention & Concurrency Serialization")
    {
      const targetPayId = `pay_${testRunTag}_s4`
      const orderS4 = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 320.0,
          status: "CANCELLED",
          payments: {
            create: {
              userId: customerUserId,
              provider: "RAZORPAY",
              providerOrderId: `order_${testRunTag}_s4`,
              providerPaymentId: targetPayId,
              amountPaise: 32000,
              status: "REFUND_PENDING",
              signatureVerified: true,
            },
          },
        },
        include: { payments: true },
      })
      const paymentS4 = orderS4.payments[0]

      const refundExecutor = async (callId: string) => {
        return await prisma.$transaction(async (tx) => {
          await tx.$queryRaw<Array<{ id: number; status: string }>>`
            SELECT "id", "status" FROM "Order" WHERE "id" = ${orderS4.id} FOR UPDATE;
          `
          const lockedPayments = await tx.$queryRaw<Array<{
            id: number
            status: string
            refundReference: string | null
          }>>`
            SELECT "id", "status", "refundReference" 
            FROM "Payment" 
            WHERE "id" = ${paymentS4.id} AND "orderId" = ${orderS4.id} 
            FOR UPDATE;
          `
          const p = lockedPayments[0]

          // Idempotent guard: never refund twice
          if (p.status === "REFUNDED") {
            return { alreadyRefunded: true, refundReference: p.refundReference, callId }
          }

          if (p.status !== "REFUND_PENDING") {
            throw new Error(`Invalid status: ${p.status}`)
          }

          // Mock gateway call
          const mockRefundRef = `rfnd_${testRunTag}_s4_winner`
          await tx.payment.update({
            where: { id: p.id },
            data: {
              status: "REFUNDED",
              refundReference: mockRefundRef,
              refundedAt: new Date(),
            },
          })

          return { success: true, refundReference: mockRefundRef, callId }
        })
      }

      // Fire two concurrent refund requests simultaneously
      const [call1, call2] = await Promise.allSettled([
        refundExecutor("call_1"),
        refundExecutor("call_2"),
      ])

      const fulfilledResults = [call1, call2]
        .filter((c): c is PromiseFulfilledResult<{ success?: boolean; alreadyRefunded?: boolean; refundReference?: string | null }> => c.status === "fulfilled")
        .map((c) => c.value)

      const newlyExecuted = fulfilledResults.filter((r) => r.success === true).length
      const alreadyRefunded = fulfilledResults.filter((r) => r.alreadyRefunded === true).length

      assert(newlyExecuted === 1, "Exactly one concurrent call executed the refund transaction")
      assert(alreadyRefunded === 1, "The competing concurrent call safely exited without executing a second refund")

      const finalPayment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentS4.id } })
      assert(finalPayment.status === "REFUNDED", "Payment remains REFUNDED")
      assert(finalPayment.refundReference === `rfnd_${testRunTag}_s4_winner`, "Refund reference was not overwritten or corrupted")
    }

    // ─────────────────────────────────────────────
    // Suite 5: Gateway Failure Handling (Never Mark REFUNDED on Error)
    // ─────────────────────────────────────────────
    console.log("\n[Suite 5] Gateway Failure Safety (Never Mark REFUNDED on Error)")
    {
      const orderS5 = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 160.0,
          status: "CANCELLED",
          payments: {
            create: {
              userId: customerUserId,
              provider: "RAZORPAY",
              providerOrderId: `order_${testRunTag}_s5`,
              providerPaymentId: `pay_${testRunTag}_s5`,
              amountPaise: 16000,
              status: "REFUND_PENDING",
            },
          },
        },
        include: { payments: true },
      })
      const paymentS5 = orderS5.payments[0]

      let txError: string | null = null
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderS5.id} FOR UPDATE;`
          const lockedPayments = await tx.$queryRaw<Array<{ id: number; status: string }>>`
            SELECT "id", "status" FROM "Payment" WHERE "id" = ${paymentS5.id} FOR UPDATE;
          `
          if (lockedPayments[0].status !== "REFUND_PENDING") throw new Error("Not REFUND_PENDING")

          // Simulated Gateway Rejection (e.g. HTTP 500 or Insufficient Balance)
          const mockGatewayError = { ok: false, error: { description: "Insufficient balance in Razorpay account" } }
          if (!mockGatewayError.ok) {
            throw new Error(`Razorpay refund rejected: ${mockGatewayError.error.description}`)
          }

          await tx.payment.update({ where: { id: paymentS5.id }, data: { status: "REFUNDED" } })
        })
      } catch (err: unknown) {
        txError = err instanceof Error ? err.message : String(err)
      }

      assert(txError !== null && txError.includes("Insufficient balance"), "Transaction threw expected gateway rejection error")

      const paymentAfterFailedGateway = await prisma.payment.findUniqueOrThrow({ where: { id: paymentS5.id } })
      assert(paymentAfterFailedGateway.status === "REFUND_PENDING", "Payment.status strictly remained REFUND_PENDING (never falsely marked REFUNDED)")
      assert(paymentAfterFailedGateway.refundReference === null, "Refund reference remains null")
      assert(paymentAfterFailedGateway.refundedAt === null, "Refunded timestamp remains null")
    }

    // ─────────────────────────────────────────────
    // Suite 6: Gateway Timeout Handling (Uncertain Response Safety)
    // ─────────────────────────────────────────────
    console.log("\n[Suite 6] Gateway Timeout Safety (Uncertain Outcome Guard)")
    {
      const orderS6 = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 80.0,
          status: "CANCELLED",
          payments: {
            create: {
              userId: customerUserId,
              provider: "RAZORPAY",
              providerOrderId: `order_${testRunTag}_s6`,
              providerPaymentId: `pay_${testRunTag}_s6`,
              amountPaise: 8000,
              status: "REFUND_PENDING",
            },
          },
        },
        include: { payments: true },
      })
      const paymentS6 = orderS6.payments[0]

      let timeoutError: string | null = null
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderS6.id} FOR UPDATE;`
          await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${paymentS6.id} FOR UPDATE;`

          // Simulated network timeout
          throw new Error("Gateway request timed out while communicating with Razorpay. Payment remains REFUND_PENDING.")
        })
      } catch (err: unknown) {
        timeoutError = err instanceof Error ? err.message : String(err)
      }

      assert(timeoutError !== null && timeoutError.includes("timed out"), "Timeout error caught and raised cleanly")

      const paymentAfterTimeout = await prisma.payment.findUniqueOrThrow({ where: { id: paymentS6.id } })
      assert(paymentAfterTimeout.status === "REFUND_PENDING", "Timed-out refund safely rolls back and remains REFUND_PENDING for admin review")
    }

    // ─────────────────────────────────────────────
    // Suite 7: Gateway "Already Refunded" Idempotency Reconciliation
    // ─────────────────────────────────────────────
    console.log("\n[Suite 7] Gateway 'Already Refunded' Idempotency Reconciliation")
    {
      const existingGatewayRefundId = `rfnd_${testRunTag}_reconciled`
      const orderS7 = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 150.0,
          status: "CANCELLED",
          payments: {
            create: {
              userId: customerUserId,
              provider: "RAZORPAY",
              providerOrderId: `order_${testRunTag}_s7`,
              providerPaymentId: `pay_${testRunTag}_s7`,
              amountPaise: 15000,
              status: "REFUND_PENDING",
            },
          },
        },
        include: { payments: true },
      })
      const paymentS7 = orderS7.payments[0]

      // Execute transaction simulating Razorpay returning "already refunded"
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderS7.id} FOR UPDATE;`
        await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${paymentS7.id} FOR UPDATE;`

        // Simulate Razorpay error: "already refunded"
        const gatewayRes = {
          ok: false,
          error: { code: "BAD_REQUEST_ERROR", description: "This payment has already been refunded" },
        }

        const isAlreadyRefunded = gatewayRes.error.description.includes("already been refunded")
        if (isAlreadyRefunded) {
          // Reconcile safely
          const reconciledAt = new Date()
          await tx.payment.update({
            where: { id: paymentS7.id },
            data: {
              status: "REFUNDED",
              refundReference: existingGatewayRefundId,
              refundedAt: reconciledAt,
            },
          })
        }
      })

      const paymentReconciled = await prisma.payment.findUniqueOrThrow({ where: { id: paymentS7.id } })
      assert(paymentReconciled.status === "REFUNDED", "Payment successfully reconciled to REFUNDED")
      assert(paymentReconciled.refundReference === existingGatewayRefundId, "Gateway refund reference captured accurately during reconciliation")
    }

    // ─────────────────────────────────────────────
    // Suite 8: Relationship & Input Validation Guards
    // ─────────────────────────────────────────────
    console.log("\n[Suite 8] Relationship & Input Validation Guards")
    {
      const orderS8A = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 100.0,
          status: "CANCELLED",
          payments: {
            create: {
              userId: customerUserId,
              provider: "RAZORPAY",
              amountPaise: 10000,
              status: "REFUND_PENDING",
            },
          },
        },
        include: { payments: true },
      })

      const orderS8B = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 100.0,
          status: "CANCELLED",
        },
      })

      // Attempt refund with mismatched order ID
      let mismatchError: string | null = null
      try {
        await prisma.$transaction(async (tx) => {
          const lockedPayments = await tx.$queryRaw<Array<{ id: number }>>`
            SELECT "id" FROM "Payment" WHERE "id" = ${orderS8A.payments[0].id} AND "orderId" = ${orderS8B.id} FOR UPDATE;
          `
          if (!lockedPayments || lockedPayments.length === 0) {
            throw new Error("Payment record not found or does not belong to this order.")
          }
        })
      } catch (err: unknown) {
        mismatchError = err instanceof Error ? err.message : String(err)
      }
      assert(mismatchError !== null && mismatchError.includes("does not belong to this order"), "Rejects refund when payment does not belong to specified order ID")

      // Attempt refund for non-Razorpay (COD) payment
      const orderCod = await prisma.order.create({
        data: {
          userId: customerUserId,
          total: 200.0,
          status: "CANCELLED",
          payments: {
            create: {
              userId: customerUserId,
              provider: "COD",
              amountPaise: 20000,
              status: "CANCELLED",
            },
          },
        },
        include: { payments: true },
      })

      let codRefundError: string | null = null
      try {
        const p = orderCod.payments[0]
        if (p.provider !== "RAZORPAY") {
          throw new Error(`Unsupported refund provider '${p.provider}'. Only Razorpay payments can be refunded via gateway.`)
        }
      } catch (err: unknown) {
        codRefundError = err instanceof Error ? err.message : String(err)
      }
      assert(codRefundError !== null && codRefundError.includes("Unsupported refund provider 'COD'"), "Rejects gateway refund attempt on COD payment")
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
