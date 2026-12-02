// directroots-main/app/api/farmer/crops/activities/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

// GET /api/farmer/crops/activities - List activities across crops with filters
export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (
      session.user.role !== "FARMER" &&
      session.user.role !== "ARTISAN" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const farmerId = parseInt(session.user.id)
    const { searchParams } = new URL(req.url)
    const cropIdParam = searchParams.get("cropId")
    const isCompletedParam = searchParams.get("isCompleted")
    const stageParam = searchParams.get("stage")

    const activities = await prisma.cropActivity.findMany({
      where: {
        crop: { farmerId },
        ...(cropIdParam ? { cropId: parseInt(cropIdParam) } : {}),
        ...(isCompletedParam !== null && isCompletedParam !== undefined && isCompletedParam !== ""
          ? { isCompleted: isCompletedParam === "true" }
          : {}),
        ...(stageParam && stageParam !== "ALL" ? { stage: stageParam } : {}),
      },
      include: {
        crop: {
          select: {
            id: true,
            name: true,
            variety: true,
            sowingDate: true,
            status: true,
          },
        },
      },
      orderBy: { dueDate: "asc" },
    })

    return NextResponse.json(activities)
  } catch (error) {
    console.error("[GET /api/farmer/crops/activities]", error)
    return NextResponse.json({ error: "Failed to fetch activities." }, { status: 500 })
  }
}

// POST /api/farmer/crops/activities - Add a new custom activity to a crop
export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (
      session.user.role !== "FARMER" &&
      session.user.role !== "ARTISAN" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const farmerId = parseInt(session.user.id)
    const body = await req.json().catch(() => ({}))
    const { cropId, title, stage, dueDate, description } = body

    if (!cropId || !title || !dueDate) {
      return NextResponse.json({ error: "cropId, title, and dueDate are required." }, { status: 400 })
    }

    // Verify ownership
    const crop = await prisma.crop.findFirst({
      where: { id: parseInt(cropId), farmerId },
    })

    if (!crop) {
      return NextResponse.json({ error: "Crop not found or access denied." }, { status: 404 })
    }

    const parsedDue = new Date(dueDate)
    if (isNaN(parsedDue.getTime())) {
      return NextResponse.json({ error: "Invalid due date format." }, { status: 400 })
    }

    const activity = await prisma.cropActivity.create({
      data: {
        cropId: crop.id,
        title: title.trim(),
        stage: stage || "CUSTOM",
        dueDate: parsedDue,
        description: description ? description.trim() : null,
      },
    })

    return NextResponse.json({ success: true, activity })
  } catch (error) {
    console.error("[POST /api/farmer/crops/activities]", error)
    return NextResponse.json({ error: "Failed to create activity." }, { status: 500 })
  }
}

// PATCH /api/farmer/crops/activities - Toggle completion
export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (
      session.user.role !== "FARMER" &&
      session.user.role !== "ARTISAN" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const farmerId = parseInt(session.user.id)
    const body = await req.json().catch(() => ({}))
    const { activityId, isCompleted } = body

    if (!activityId || isCompleted === undefined) {
      return NextResponse.json({ error: "activityId and isCompleted are required." }, { status: 400 })
    }

    const actId = parseInt(activityId)
    const activity = await prisma.cropActivity.findFirst({
      where: { id: actId, crop: { farmerId } },
      include: { crop: true },
    })

    if (!activity) {
      return NextResponse.json({ error: "Activity not found or access denied." }, { status: 404 })
    }

    const updated = await prisma.cropActivity.update({
      where: { id: actId },
      data: {
        isCompleted: Boolean(isCompleted),
        completedAt: Boolean(isCompleted) ? new Date() : null,
      },
    })

    return NextResponse.json({ success: true, activity: updated })
  } catch (error) {
    console.error("[PATCH /api/farmer/crops/activities]", error)
    return NextResponse.json({ error: "Failed to update activity completion." }, { status: 500 })
  }
}

// PUT /api/farmer/crops/activities - Edit activity details or reschedule
export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (
      session.user.role !== "FARMER" &&
      session.user.role !== "ARTISAN" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const farmerId = parseInt(session.user.id)
    const body = await req.json().catch(() => ({}))
    const { activityId, title, stage, dueDate, description } = body

    if (!activityId) {
      return NextResponse.json({ error: "activityId is required." }, { status: 400 })
    }

    const actId = parseInt(activityId)
    const existing = await prisma.cropActivity.findFirst({
      where: { id: actId, crop: { farmerId } },
    })

    if (!existing) {
      return NextResponse.json({ error: "Activity not found or access denied." }, { status: 404 })
    }

    const dataToUpdate: {
      title?: string
      stage?: string
      description?: string | null
      dueDate?: Date
    } = {}
    if (title) dataToUpdate.title = title.trim()
    if (stage) dataToUpdate.stage = stage
    if (description !== undefined) dataToUpdate.description = description ? description.trim() : null
    if (dueDate) {
      const d = new Date(dueDate)
      if (!isNaN(d.getTime())) dataToUpdate.dueDate = d
    }

    const updated = await prisma.cropActivity.update({
      where: { id: actId },
      data: dataToUpdate,
    })

    return NextResponse.json({ success: true, activity: updated })
  } catch (error) {
    console.error("[PUT /api/farmer/crops/activities]", error)
    return NextResponse.json({ error: "Failed to edit activity." }, { status: 500 })
  }
}

// DELETE /api/farmer/crops/activities - Delete an activity
export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (
      session.user.role !== "FARMER" &&
      session.user.role !== "ARTISAN" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const farmerId = parseInt(session.user.id)
    const { searchParams } = new URL(req.url)
    const activityId = searchParams.get("id")

    if (!activityId) {
      return NextResponse.json({ error: "Activity ID required in query string (?id=)." }, { status: 400 })
    }

    const actId = parseInt(activityId)
    const existing = await prisma.cropActivity.findFirst({
      where: { id: actId, crop: { farmerId } },
    })

    if (!existing) {
      return NextResponse.json({ error: "Activity not found or access denied." }, { status: 404 })
    }

    await prisma.cropActivity.delete({
      where: { id: actId },
    })

    return NextResponse.json({ success: true, message: "Activity deleted successfully." })
  } catch (error) {
    console.error("[DELETE /api/farmer/crops/activities]", error)
    return NextResponse.json({ error: "Failed to delete activity." }, { status: 500 })
  }
}
