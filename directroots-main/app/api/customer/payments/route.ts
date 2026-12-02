import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireCustomerSession } from "@/lib/customer-data"

export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const payments = await prisma.payment.findMany({
      where: { userId: auth.userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderId: true,
        provider: true,
        providerOrderId: true,
        providerPaymentId: true,
        amountPaise: true,
        currency: true,
        status: true,
        signatureVerified: true,
        refundReference: true,
        refundedAt: true,
        createdAt: true,
        updatedAt: true,
        order: {
          select: {
            id: true,
            status: true,
            total: true,
            deliveryType: true,
            createdAt: true,
            items: {
              select: {
                id: true,
                quantity: true,
                price: true,
                product: { select: { id: true, name: true, unit: true } },
              },
            },
          },
        },
      },
    })

    const summary = {
      totalTransactions: payments.length,
      capturedTotal:
        Math.round(
          payments
            .filter((p) => p.status === "CAPTURED")
            .reduce((sum, p) => sum + p.amountPaise / 100, 0) * 100
        ) / 100,
      refundedTotal:
        Math.round(
          payments
            .filter((p) => p.status === "REFUNDED")
            .reduce((sum, p) => sum + p.amountPaise / 100, 0) * 100
        ) / 100,
      pendingRefundsCount: payments.filter(
        (p) => p.status === "REFUND_PENDING" || p.status === "REFUND_PROCESSING"
      ).length,
    }

    return NextResponse.json({ payments, summary })
  } catch (error) {
    console.error("[GET /api/customer/payments]", error)
    return NextResponse.json({ error: "Failed to fetch payment records." }, { status: 500 })
  }
}
