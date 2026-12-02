// directroots-main/app/api/farmer/crops/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

// Predefined verified agronomic schedule templates based on ICAR / UAS Karnataka packages of practice
export const CROP_TEMPLATES: Record<
  string,
  { name: string; activities: Array<{ title: string; stage: string; das: number; description: string }> }
> = {
  RAGI: {
    name: "Finger Millet (Ragi)",
    activities: [
      {
        title: "Seed Treatment & Sowing",
        stage: "SOWING",
        das: 0,
        description: "Treat seeds with Trichoderma / Azospirillum and complete line sowing with adequate moisture.",
      },
      {
        title: "First Thinning & Gap Filling",
        stage: "WEEDING",
        das: 15,
        description: "Thin excess seedlings to maintain 10-12 cm spacing and fill gaps.",
      },
      {
        title: "Intercultivation & First Weeding",
        stage: "WEEDING",
        das: 25,
        description: "Perform shallow inter-row cultivation to loosen crust and eliminate early weeds.",
      },
      {
        title: "Top Dressing & Organic Nourishment",
        stage: "FERTILIZATION",
        das: 40,
        description: "Apply well-decomposed farmyard manure or vermicompost prior to tillering.",
      },
      {
        title: "Flowering & Moisture Management",
        stage: "IRRIGATION",
        das: 65,
        description: "Critical moisture sensitivity stage. Ensure soil remains adequately moist during earhead emergence.",
      },
      {
        title: "Grain Hardening Inspection",
        stage: "HARVEST",
        das: 100,
        description: "Check grain dough stage; inspect for bird scaring and earhead caterpillar.",
      },
      {
        title: "Harvesting & Sun Drying",
        stage: "HARVEST",
        das: 120,
        description: "Harvest when earheads turn brown. Sun-dry threshing floor before grain bagging.",
      },
    ],
  },
  JOWAR: {
    name: "Sorghum (Jowar / Rabi)",
    activities: [
      {
        title: "Land Preparation & Sowing",
        stage: "SOWING",
        das: 0,
        description: "Sow seeds at 45cm row spacing in deep black soil with conserved soil moisture.",
      },
      {
        title: "Shoot Fly & Early Pest Monitoring",
        stage: "PEST_CONTROL",
        das: 15,
        description: "Inspect central whorls for deadhearts caused by shoot fly.",
      },
      {
        title: "Inter-cultivation & Weed Removal",
        stage: "WEEDING",
        das: 30,
        description: "Run bullock/tractor blade hoe to remove weeds and conserve moisture.",
      },
      {
        title: "Boot Leaf Stage Nutrition & Moisture",
        stage: "FERTILIZATION",
        das: 50,
        description: "Crucial stage for panicle development. Ensure protective irrigation if available.",
      },
      {
        title: "Grain Milk to Dough Stage Inspection",
        stage: "PEST_CONTROL",
        das: 75,
        description: "Monitor panicles for midge or head bugs. Maintain field borders.",
      },
      {
        title: "Physiological Maturity & Harvest",
        stage: "HARVEST",
        das: 110,
        description: "Harvest when black spot appears at the base of grains. Cut panicles and thresh.",
      },
    ],
  },
  TUR: {
    name: "Red Gram (Tur / Pigeon Pea)",
    activities: [
      {
        title: "Rhizobium Inoculation & Sowing",
        stage: "SOWING",
        das: 0,
        description: "Inoculate seeds with Rhizobium culture; sow as sole or intercrop (e.g. 4:2 with millet).",
      },
      {
        title: "First Hoeing & Weed Eradication",
        stage: "WEEDING",
        das: 25,
        description: "Manual weeding between rows to prevent crop smothering during slow initial growth.",
      },
      {
        title: "Secondary Branching Management",
        stage: "FERTILIZATION",
        das: 60,
        description: "Light intercultivation to aerate root zone and encourage lateral branching.",
      },
      {
        title: "Flower Bud & Pod Borer Protection",
        stage: "PEST_CONTROL",
        das: 95,
        description: "Install pheromone traps (5/acre) and apply 5% neem seed kernel extract for Helicoverpa prevention.",
      },
      {
        title: "Pod Filling Stage Moisture Check",
        stage: "IRRIGATION",
        das: 125,
        description: "Provide protective irrigation if rain is delayed during pod elongation.",
      },
      {
        title: "Pod Maturity & Harvesting",
        stage: "HARVEST",
        das: 150,
        description: "Harvest when 80% pods turn golden brown. Dry stalks before threshing.",
      },
    ],
  },
  TOMATO: {
    name: "Organic Tomato",
    activities: [
      {
        title: "Main Field Transplanting",
        stage: "SOWING",
        das: 0,
        description: "Transplant healthy 25-day-old seedlings with spacing of 60x45cm in raised beds.",
      },
      {
        title: "Staking & Trellising Support",
        stage: "WEEDING",
        das: 20,
        description: "Tie plants to bamboo stakes to keep foliage and fruits off the moist soil.",
      },
      {
        title: "Organic Foliar Nutrition & Weeding",
        stage: "FERTILIZATION",
        das: 35,
        description: "Apply Panchagavya or Jeevamrutha drenching to promote vigorous root and flower formation.",
      },
      {
        title: "Early Blight & Sucking Pest Monitoring",
        stage: "PEST_CONTROL",
        das: 50,
        description: "Inspect lower leaves for concentric rings; spray copper hydroxide or bio-fungicide if necessary.",
      },
      {
        title: "First Fruit Picking & Sorting",
        stage: "HARVEST",
        das: 70,
        description: "Harvest fruits at breaker stage for direct delivery to local customers.",
      },
      {
        title: "Subsequent Harvest Rounds",
        stage: "HARVEST",
        das: 85,
        description: "Pick ripe fruits every 3-4 days. Grade by size and uniform color.",
      },
    ],
  },
}

// GET /api/farmer/crops - Fetch all crops registered by the logged-in farmer
export async function GET() {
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

    const crops = await prisma.crop.findMany({
      where: { farmerId },
      include: {
        activities: {
          orderBy: { dueDate: "asc" },
        },
      },
      orderBy: { sowingDate: "desc" },
    })

    return NextResponse.json(crops)
  } catch (error) {
    console.error("[GET /api/farmer/crops]", error)
    return NextResponse.json({ error: "Failed to fetch crops." }, { status: 500 })
  }
}

// POST /api/farmer/crops - Register a new crop and generate activity schedule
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
    const { name, variety, sowingDate, areaAcres, farmLocation, notes, templateKey } = body

    if (!name || !sowingDate) {
      return NextResponse.json({ error: "Crop name and sowing date are required." }, { status: 400 })
    }

    const parsedDate = new Date(sowingDate)
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "Invalid sowing date format." }, { status: 400 })
    }

    const parsedAcres =
      areaAcres !== undefined && areaAcres !== null && !isNaN(parseFloat(areaAcres))
        ? parseFloat(areaAcres)
        : null

    // Create Crop record
    const crop = await prisma.crop.create({
      data: {
        farmerId,
        name: name.trim(),
        variety: variety ? variety.trim() : null,
        sowingDate: parsedDate,
        areaAcres: parsedAcres,
        farmLocation: farmLocation ? farmLocation.trim() : null,
        notes: notes ? notes.trim() : null,
      },
    })

    // Generate schedule activities if a template is matched
    const template = templateKey && CROP_TEMPLATES[templateKey] ? CROP_TEMPLATES[templateKey] : null

    if (template) {
      const activitiesData = template.activities.map((act) => {
        const actDueDate = new Date(parsedDate.getTime() + act.das * 24 * 60 * 60 * 1000)
        return {
          cropId: crop.id,
          title: act.title,
          stage: act.stage,
          description: act.description,
          dueDate: actDueDate,
          isCompleted: false,
        }
      })

      await prisma.cropActivity.createMany({
        data: activitiesData,
      })
    }

    // Return created crop with its generated activities
    const fullCrop = await prisma.crop.findUnique({
      where: { id: crop.id },
      include: {
        activities: {
          orderBy: { dueDate: "asc" },
        },
      },
    })

    return NextResponse.json(
      {
        success: true,
        message: `Crop "${crop.name}" registered successfully with ${fullCrop?.activities.length || 0} scheduled activities.`,
        crop: fullCrop,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("[POST /api/farmer/crops]", error)
    return NextResponse.json({ error: "Failed to register crop." }, { status: 500 })
  }
}
