// directroots-main/app/api/notifications/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userId = parseInt(session.user.id)
    if (isNaN(userId)) {
      return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const unreadOnly = searchParams.get("unreadOnly") === "true"

    const notifications = await prisma.inAppNotification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { isRead: false } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    })

    const unreadCount = await prisma.inAppNotification.count({
      where: { userId, isRead: false },
    })

    return NextResponse.json({ notifications, unreadCount })
  } catch (error) {
    console.error("[GET /api/notifications]", error)
    return NextResponse.json({ error: "Failed to load notifications." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userId = parseInt(session.user.id)
    const body = await req.json().catch(() => ({}))
    const { notificationId, markAllAsRead } = body

    if (markAllAsRead) {
      await prisma.inAppNotification.updateMany({
        where: { userId, isRead: false },
        data: { isRead: true },
      })
      return NextResponse.json({ success: true, message: "All notifications marked as read." })
    }

    if (notificationId) {
      const nId = parseInt(notificationId)
      await prisma.inAppNotification.updateMany({
        where: { id: nId, userId },
        data: { isRead: true },
      })
      return NextResponse.json({ success: true, message: "Notification marked as read." })
    }

    return NextResponse.json({ error: "notificationId or markAllAsRead required." }, { status: 400 })
  } catch (error) {
    console.error("[PATCH /api/notifications]", error)
    return NextResponse.json({ error: "Failed to update notification." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userId = parseInt(session.user.id)
    const { searchParams } = new URL(req.url)
    const notificationId = searchParams.get("id")

    if (notificationId) {
      await prisma.inAppNotification.deleteMany({
        where: { id: parseInt(notificationId), userId },
      })
    } else {
      await prisma.inAppNotification.deleteMany({
        where: { userId, isRead: true },
      })
    }

    return NextResponse.json({ success: true, message: "Notifications cleared." })
  } catch (error) {
    console.error("[DELETE /api/notifications]", error)
    return NextResponse.json({ error: "Failed to clear notifications." }, { status: 500 })
  }
}
