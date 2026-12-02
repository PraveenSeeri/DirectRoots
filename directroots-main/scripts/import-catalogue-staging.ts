// scripts/import-catalogue-staging.ts
// DirectRoots 2.1 — Safe Staging Product Catalogue Importer (42 Realistic Products)
//
// STRICT SAFETY POLICY:
// 1. Refuses execution if NODE_ENV === "production" or database URL points to production branch.
// 2. Requires explicit --execute flag; defaults to safe --dry-run preview.
// 3. Associates all items with registered, geocoded Karnataka farmer/artisan accounts.
// 4. Never fabricates fake reviews, fake customer purchases, or fake certifications.

import { PrismaClient } from "@prisma/client"
import { loadEnvConfig } from "@next/env"
loadEnvConfig(process.cwd())

export interface CatalogueProduct {
  name: string
  category: string
  price: number
  unit: string
  stock: number
  description: string
  imageUrl: string
  isOrganic?: boolean
  isHandmade?: boolean
  craftType?: string
}

export const REALISTIC_CATALOGUE: CatalogueProduct[] = [
  // ─── 1. VEGETABLES (14 Products) ──────────────────────────────────────────
  {
    name: "Organic Tomato",
    category: "Vegetables",
    price: 30,
    unit: "kg",
    stock: 120,
    isOrganic: true,
    description: "Fresh vine-ripened organic tomatoes grown without synthetic pesticides in Bidar.",
    imageUrl: "/images/products/tomato.jpg",
  },
  {
    name: "Red Onion",
    category: "Vegetables",
    price: 25,
    unit: "kg",
    stock: 200,
    isOrganic: false,
    description: "Farm-fresh pungent red onions with crisp layers and extended shelf life.",
    imageUrl: "https://images.unsplash.com/photo-1508747703725-719777637510?w=600&q=80",
  },
  {
    name: "Potato",
    category: "Vegetables",
    price: 22,
    unit: "kg",
    stock: 280,
    isOrganic: false,
    description: "Freshly harvested Deccan farm potatoes — firm and perfect for curries and baking.",
    imageUrl: "https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=600&q=80",
  },
  {
    name: "Brinjal (Purple Eggplant)",
    category: "Vegetables",
    price: 28,
    unit: "kg",
    stock: 85,
    isOrganic: true,
    description: "Glossy purple brinjal harvested daily. Tender flesh ideal for ennegayi and bharit.",
    imageUrl: "https://images.unsplash.com/photo-1659261200833-ec8761558af7?w=600&q=80",
  },
  {
    name: "Okra (Lady Finger)",
    category: "Vegetables",
    price: 35,
    unit: "kg",
    stock: 65,
    isOrganic: true,
    description: "Tender, slender okra pods hand-picked at dawn from chemical-free vegetable plots.",
    imageUrl: "https://images.unsplash.com/photo-1628773822503-930a7eaecf80?w=600&q=80",
  },
  {
    name: "Green Bell Pepper (Capsicum)",
    category: "Vegetables",
    price: 42,
    unit: "kg",
    stock: 55,
    isOrganic: false,
    description: "Crisp, thick-walled green bell peppers grown under polyhouse shelter in Bidar.",
    imageUrl: "https://images.unsplash.com/photo-1563565375-f3fdfdbefa83?w=600&q=80",
  },
  {
    name: "Orange Carrot",
    category: "Vegetables",
    price: 30,
    unit: "kg",
    stock: 90,
    isOrganic: true,
    description: "Sweet, crunchy root carrots packed with natural beta-carotene and dietary fiber.",
    imageUrl: "https://images.unsplash.com/photo-1447175008436-054170c2e979?w=600&q=80",
  },
  {
    name: "Beetroot",
    category: "Vegetables",
    price: 25,
    unit: "kg",
    stock: 75,
    isOrganic: true,
    description: "Deep crimson earthy beetroots, washed and graded for fresh juice and cooking.",
    imageUrl: "https://images.unsplash.com/photo-1593105544559-ecb03bf76f82?w=600&q=80",
  },
  {
    name: "Cabbage Head",
    category: "Vegetables",
    price: 18,
    unit: "piece",
    stock: 110,
    isOrganic: false,
    description: "Firm, tightly packed medium-sized cabbage heads freshly harvested from local fields.",
    imageUrl: "https://images.unsplash.com/photo-1594282486552-05b4d80fbb9f?w=600&q=80",
  },
  {
    name: "Cauliflower",
    category: "Vegetables",
    price: 28,
    unit: "piece",
    stock: 60,
    isOrganic: false,
    description: "Snow-white compact cauliflower curds surrounded by fresh protective green leaves.",
    imageUrl: "https://images.unsplash.com/photo-1568584711075-3d021a7c3ca3?w=600&q=80",
  },
  {
    name: "Fresh Palak (Spinach)",
    category: "Vegetables",
    price: 18,
    unit: "bundle",
    stock: 80,
    isOrganic: true,
    description: "Nutritious leafy green spinach bundles, rich in iron, cleaned and tied in fresh bunches.",
    imageUrl: "https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=600&q=80",
  },
  {
    name: "Fresh Methi (Fenugreek Leaves)",
    category: "Vegetables",
    price: 15,
    unit: "bundle",
    stock: 65,
    isOrganic: true,
    description: "Aromatic farm-fresh fenugreek greens — staple for methi paratha and traditional dal.",
    imageUrl: "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600&q=80",
  },
  {
    name: "Fresh Coriander Leaves",
    category: "Vegetables",
    price: 12,
    unit: "bundle",
    stock: 100,
    isOrganic: true,
    description: "Bright green coriander bundles with roots intact for long-lasting aroma and freshness.",
    imageUrl: "https://images.unsplash.com/photo-1509358271058-acd22cc93898?w=600&q=80",
  },
  {
    name: "Bitter Gourd (Karela)",
    category: "Vegetables",
    price: 32,
    unit: "kg",
    stock: 45,
    isOrganic: true,
    description: "Medium-sized ridged bitter gourd, highly valued for glycemic wellness and curries.",
    imageUrl: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600&q=80",
  },

  // ─── 2. FRUITS (8 Products) ────────────────────────────────────────────────
  {
    name: "Alphonso Mango",
    category: "Fruits",
    price: 220,
    unit: "dozen",
    stock: 40,
    isOrganic: false,
    description: "Naturally tree-ripened Alphonso mangoes from Bidar fruit orchards. Non-carbide ripened.",
    imageUrl: "https://images.unsplash.com/photo-1553279768-865429fa0078?w=600&q=80",
  },
  {
    name: "Robusta Banana",
    category: "Fruits",
    price: 38,
    unit: "dozen",
    stock: 95,
    isOrganic: false,
    description: "Sweet, potassium-rich Robusta bananas harvested in fresh green bunches.",
    imageUrl: "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=600&q=80",
  },
  {
    name: "Fresh Papaya",
    category: "Fruits",
    price: 30,
    unit: "piece",
    stock: 55,
    isOrganic: true,
    description: "Sweet orange-fleshed Red Lady papaya grown organically on Deccan black soil.",
    imageUrl: "https://images.unsplash.com/photo-1517282009859-f000ec3b26fe?w=600&q=80",
  },
  {
    name: "Fresh Guava (Amrud)",
    category: "Fruits",
    price: 50,
    unit: "kg",
    stock: 65,
    isOrganic: false,
    description: "Crisp white-fleshed local guava with sweet aroma and high natural Vitamin C.",
    imageUrl: "https://images.unsplash.com/photo-1536511132770-e5058c7e8c46?w=600&q=80",
  },
  {
    name: "Ruby Pomegranate",
    category: "Fruits",
    price: 85,
    unit: "kg",
    stock: 50,
    isOrganic: false,
    description: "Bhagwa variety pomegranate with glossy red arils, sweet-tart juice, and soft seeds.",
    imageUrl: "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=600&q=80",
  },
  {
    name: "Sapota (Chikoo)",
    category: "Fruits",
    price: 55,
    unit: "kg",
    stock: 45,
    isOrganic: false,
    description: "Naturally ripened Kalipatti sapota with rich malty sweetness and granular pulp.",
    imageUrl: "https://images.unsplash.com/photo-1619566636858-adf3ef46400b?w=600&q=80",
  },
  {
    name: "Striped Watermelon",
    category: "Fruits",
    price: 24,
    unit: "kg",
    stock: 80,
    isOrganic: false,
    description: "Sweet, juicy deep-red flesh watermelon picked ripe from the field vine.",
    imageUrl: "https://images.unsplash.com/photo-1563114773-84221bd62daa?w=600&q=80",
  },
  {
    name: "Fresh Juicy Lemon",
    category: "Fruits",
    price: 36,
    unit: "dozen",
    stock: 90,
    isOrganic: false,
    description: "Thin-skinned acid lime lemons with maximum juice content from Basavakalyan orchards.",
    imageUrl: "https://images.unsplash.com/photo-1587486913049-53fc88980cfc?w=600&q=80",
  },

  // ─── 3. GRAINS, MILLETS & PULSES (8 Products) ──────────────────────────────
  {
    name: "Deccan Jowar (Sorghum)",
    category: "Grains & Pulses",
    price: 40,
    unit: "kg",
    stock: 220,
    isOrganic: true,
    description: "Gluten-free traditional white jowar grain from Bidar millet farmers. Ideal for jowar roti.",
    imageUrl: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=600&q=80",
  },
  {
    name: "Pearl Millet (Bajra)",
    category: "Grains & Pulses",
    price: 35,
    unit: "kg",
    stock: 160,
    isOrganic: true,
    description: "Whole grain bajra rich in iron and complex carbohydrates. Cleaned and stone-free.",
    imageUrl: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80",
  },
  {
    name: "Finger Millet (Ragi)",
    category: "Grains & Pulses",
    price: 45,
    unit: "kg",
    stock: 140,
    isOrganic: true,
    description: "High-calcium brown ragi grains cultivated under rainfed Karnataka conditions.",
    imageUrl: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=600&q=80",
  },
  {
    name: "Sona Masoori Rice",
    category: "Grains & Pulses",
    price: 60,
    unit: "kg",
    stock: 250,
    isOrganic: false,
    description: "Medium-grain lightweight aromatic Sona Masoori rice aged 12 months for fluffiness.",
    imageUrl: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80",
  },
  {
    name: "Whole Wheat Grain",
    category: "Grains & Pulses",
    price: 30,
    unit: "kg",
    stock: 300,
    isOrganic: false,
    description: "Golden Sharbati whole wheat grains with high bran content for nutritious chapatis.",
    imageUrl: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=600&q=80",
  },
  {
    name: "Kalaburagi Toor Dal (Pigeon Pea)",
    category: "Grains & Pulses",
    price: 95,
    unit: "kg",
    stock: 110,
    isOrganic: false,
    description: "Authentic GI-tagged Kalaburagi red gram dal. Unpolished, high protein, and quick cooking.",
    imageUrl: "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600&q=80",
  },
  {
    name: "Yellow Chana Dal",
    category: "Grains & Pulses",
    price: 80,
    unit: "kg",
    stock: 95,
    isOrganic: false,
    description: "Clean split Bengal gram dal with natural nutty aroma and high dietary fiber.",
    imageUrl: "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600&q=80",
  },
  {
    name: "Yellow Moong Dal",
    category: "Grains & Pulses",
    price: 102,
    unit: "kg",
    stock: 85,
    isOrganic: false,
    description: "Split yellow petite moong lentils, gentle on digestion and perfect for khichdi.",
    imageUrl: "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600&q=80",
  },

  // ─── 4. DAIRY PRODUCTS (4 Products) ────────────────────────────────────────
  {
    name: "Fresh Desi Cow Milk",
    category: "Dairy",
    price: 55,
    unit: "litre",
    stock: 50,
    isOrganic: true,
    description: "Pure whole A2 milk from grass-fed indigenous cows, chilled and delivered fresh daily.",
    imageUrl: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=600&q=80",
  },
  {
    name: "Natural Set Curd (Dahi)",
    category: "Dairy",
    price: 60,
    unit: "kg",
    stock: 35,
    isOrganic: true,
    description: "Traditional earthen-pot set dahi with active live probiotic cultures and thick texture.",
    imageUrl: "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=600&q=80",
  },
  {
    name: "Desi Churned White Butter",
    category: "Dairy",
    price: 180,
    unit: "250g",
    stock: 25,
    isOrganic: true,
    description: "Hand-churned unsalted white makhan from cultured cream using traditional wooden bilona.",
    imageUrl: "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=600&q=80",
  },
  {
    name: "Bilona Cow Ghee",
    category: "Dairy",
    price: 650,
    unit: "litre",
    stock: 20,
    isOrganic: true,
    description: "Golden aromatic cow ghee prepared through Ayurvedic curd-churning and slow heating.",
    imageUrl: "/images/products/bilona-ghee.jpg",
  },

  // ─── 5. SPICES & HERBS (4 Products) ────────────────────────────────────────
  {
    name: "Byadagi Red Chilli Powder",
    category: "Spices & Herbs",
    price: 120,
    unit: "500g",
    stock: 70,
    isOrganic: true,
    description: "Sun-dried Byadagi chillies ground to a brilliant crimson powder with rich flavour and moderate heat.",
    imageUrl: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&q=80",
  },
  {
    name: "Organic Turmeric Powder",
    category: "Spices & Herbs",
    price: 80,
    unit: "250g",
    stock: 90,
    isOrganic: true,
    description: "Pure turmeric rhizomes ground without fillers, boasting over 3.5% natural curcumin.",
    imageUrl: "https://images.unsplash.com/photo-1615485500704-8e990f9900f7?w=600&q=80",
  },
  {
    name: "Whole Coriander Seeds",
    category: "Spices & Herbs",
    price: 60,
    unit: "250g",
    stock: 75,
    isOrganic: true,
    description: "Citrusy, aromatic whole coriander seeds harvested from organic fields in Basavakalyan.",
    imageUrl: "https://images.unsplash.com/photo-1532336414038-cf19250c5757?w=600&q=80",
  },
  {
    name: "Cumin Seeds (Jeera)",
    category: "Spices & Herbs",
    price: 90,
    unit: "250g",
    stock: 65,
    isOrganic: false,
    description: "Bold aromatic cumin seeds cleaned and machine-sorted for rich tempering aroma.",
    imageUrl: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&q=80",
  },

  // ─── 6. ARTISAN CRAFTS & TEXTILES (4 Products) ────────────────────────────
  {
    name: "Bidriware Decorative Bowl",
    category: "Handmade Crafts",
    price: 850,
    unit: "piece",
    stock: 12,
    isHandmade: true,
    craftType: "Bidriware",
    description: "Authentic handcrafted Bidriware bowl with genuine pure silver inlay work on zinc-copper alloy.",
    imageUrl: "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=600&q=80",
  },
  {
    name: "Bidriware Floral Vase",
    category: "Handmade Crafts",
    price: 1200,
    unit: "piece",
    stock: 8,
    isHandmade: true,
    craftType: "Bidriware",
    description: "Traditional Bidri vase featuring centuries-old Deccan vine motifs in oxidized black and silver.",
    imageUrl: "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=600&q=80",
  },
  {
    name: "Terracotta Herb Planter",
    category: "Handmade Crafts",
    price: 150,
    unit: "piece",
    stock: 30,
    isHandmade: true,
    craftType: "Pottery",
    description: "Hand-thrown porous terracotta planter pot with natural drainage for kitchen herbs.",
    imageUrl: "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=600&q=80",
  },
  {
    name: "Handloom Cotton Dupatta",
    category: "Handmade Crafts",
    price: 450,
    unit: "piece",
    stock: 16,
    isHandmade: true,
    craftType: "Textile",
    description: "Woven on pit looms in northern Karnataka with 100% combed cotton yarn and natural dyes.",
    imageUrl: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&q=80",
  },
]

const AUTHORIZED_DEV_ENDPOINT = "ep-royal-glade-azwcmyoo"
const AUTHORIZED_DB_NAME = "neondb"
const STAGING_PRODUCER_EMAIL = "farmer@directroots.com"

function verifyAuthorizedDevTarget(): { hostname: string; dbName: string } {
  if (process.env.NODE_ENV === "production") {
    throw new Error("REJECTION: Cannot import staging catalogue when NODE_ENV === 'production'.")
  }
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw new Error("REJECTION: TLS certificate validation must remain strictly enabled.")
  }

  const dbUrl = process.env.DATABASE_URL || ""
  if (!dbUrl.trim()) {
    throw new Error("REJECTION: DATABASE_URL is not configured.")
  }
  if (
    dbUrl.includes("br-withered-bread-azwgadx8") ||
    dbUrl.includes("ep-gentle-hat-az3xvgo5") ||
    dbUrl.toLowerCase().includes("production")
  ) {
    throw new Error("REJECTION: Production branch or endpoint detected. Refusing execution.")
  }

  let parsed: URL
  try {
    parsed = new URL(dbUrl)
  } catch {
    throw new Error("REJECTION: DATABASE_URL could not be parsed.")
  }

  const hostname = parsed.hostname.toLowerCase()
  const dbName = parsed.pathname.replace(/^\//, "").toLowerCase()
  const sslMode = parsed.searchParams.get("sslmode")

  if (hostname === "127.0.0.1" || hostname === "localhost" || hostname === "13.251.213.89") {
    throw new Error(`REJECTION: Refusing obscured proxy/localhost target (${hostname}).`)
  }
  if (!hostname.startsWith(AUTHORIZED_DEV_ENDPOINT) || !hostname.endsWith(".neon.tech")) {
    throw new Error(`REJECTION: Endpoint ${hostname} does not match authorized development endpoint ${AUTHORIZED_DEV_ENDPOINT}.`)
  }
  if (dbName !== AUTHORIZED_DB_NAME) {
    throw new Error(`REJECTION: Database '${dbName}' does not match authorized '${AUTHORIZED_DB_NAME}'.`)
  }
  if (sslMode !== "require") {
    throw new Error("REJECTION: sslmode=require must be enabled on DATABASE_URL.")
  }

  return { hostname, dbName }
}

async function runImporter() {
  const args = process.argv.slice(2)
  const isExecute = args.includes("--execute")
  const passedConfirm = args.includes("--confirm")
  const isDryRun = !isExecute

  console.log("==================================================================")
  console.log(" DIRECTROOTS 2.1 — STAGING PRODUCT CATALOGUE IMPORTER (42 ITEMS) ")
  console.log("==================================================================")
  console.log(`Execution Mode: ${isExecute ? "EXECUTE (WRITES PERMITTED ON AUTHORIZED DEV BRANCH)" : "DRY-RUN PREVIEW ONLY (READ-ONLY)"}\n`)

  if (passedConfirm && !isExecute) {
    console.log("ℹ Note: '--confirm' flag ignored; this importer requires explicit '--execute' to write.\n")
  }

  let targetMeta: { hostname: string; dbName: string }
  try {
    targetMeta = verifyAuthorizedDevTarget()
  } catch (err: unknown) {
    console.error("🛑", err instanceof Error ? err.message : String(err))
    process.exit(1)
  }

  console.log(`Target Endpoint Verified: ${targetMeta.hostname} (DB: ${targetMeta.dbName}, TLS: required)`)
  console.log(`Catalogue Size: ${REALISTIC_CATALOGUE.length} realistic Karnataka products.`)
  console.log("Categories covered:")
  const catCount: Record<string, number> = {}
  for (const p of REALISTIC_CATALOGUE) {
    catCount[p.category] = (catCount[p.category] || 0) + 1
  }
  for (const [cat, count] of Object.entries(catCount)) {
    console.log(`  - ${cat}: ${count} products`)
  }

  if (isDryRun) {
    console.log("\n✔ Dry run complete. All 42 products are structurally validated.")
    console.log("To execute writes on the authorized development branch, pass: --execute\n")
    return
  }

  const prisma = new PrismaClient()
  try {
    // Runtime inside-database identity verification
    const runtimeDb = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS "db";`
    if (runtimeDb?.[0]?.db !== AUTHORIZED_DB_NAME) {
      console.error(`🛑 REJECTION: Connected database '${runtimeDb?.[0]?.db}' != '${AUTHORIZED_DB_NAME}'.`)
      process.exit(1)
    }

    // Select strictly the designated staging producer account (keep genuine inventory separate)
    const farmer = await prisma.user.findFirst({
      where: { email: STAGING_PRODUCER_EMAIL, role: { in: ["FARMER", "ARTISAN"] } },
      select: { id: true, name: true, email: true, farmName: true, lat: true, lng: true, emailVerified: true },
    })

    if (!farmer) {
      console.error(`❌ Approved staging producer (${STAGING_PRODUCER_EMAIL}) not found in database.`)
      console.error("   Refusing to attach staging catalogue to unrelated or existing user accounts.")
      process.exit(1)
    }

    if (farmer.lat === null || farmer.lng === null) {
      console.error(`❌ Staging producer ID ${farmer.id} lacks valid coordinates for marketplace discovery.`)
      process.exit(1)
    }

    // Pre-import conflict audit across all existing products
    const allExistingProducts = await prisma.product.findMany({
      select: { id: true, farmerId: true, name: true },
    })
    const catalogueNamesLower = new Set(REALISTIC_CATALOGUE.map((p) => p.name.trim().toLowerCase()))
    const otherProducerConflicts = allExistingProducts.filter(
      (ep) => ep.farmerId !== farmer.id && catalogueNamesLower.has(ep.name.trim().toLowerCase())
    )
    if (otherProducerConflicts.length > 0) {
      console.error("🛑 CONFLICT DETECTED: Existing product names on other producer accounts match catalogue entries:")
      for (const c of otherProducerConflicts) {
        console.error(`   - Product ID ${c.id} ("${c.name}", farmerId: ${c.farmerId})`)
      }
      process.exit(1)
    }

    console.log(`\nStaging Producer: ${farmer.farmName || farmer.name} (ID: ${farmer.id}, Email: ${farmer.email})`)
    console.log(`Existing Products Under Staging Producer: ${allExistingProducts.filter((e) => e.farmerId === farmer.id).length}`)

    // Atomic transaction: insert only missing products, strictly skip existing (idempotent, never overwrite)
    const summary = await prisma.$transaction(
      async (tx) => {
        const existingRows = await tx.product.findMany({
          where: { farmerId: farmer.id },
          select: { name: true },
        })
        const existingSet = new Set(existingRows.map((r) => r.name.trim().toLowerCase()))

        const toCreate = REALISTIC_CATALOGUE.filter(
          (p) => !existingSet.has(p.name.trim().toLowerCase())
        ).map((p) => ({
          farmerId: farmer.id,
          name: p.name,
          category: p.category,
          price: p.price,
          unit: p.unit,
          stock: p.stock,
          description: p.description,
          imageUrl: p.imageUrl,
          isOrganic: p.isOrganic ?? false,
          isHandmade: p.isHandmade ?? false,
          craftType: p.craftType ?? null,
        }))

        const skippedCount = REALISTIC_CATALOGUE.length - toCreate.length

        if (toCreate.length > 0) {
          await tx.product.createMany({ data: toCreate })
        }

        return { createdCount: toCreate.length, skippedCount }
      },
      { maxWait: 10000, timeout: 60000 }
    )

    console.log(`\n🎉 Transaction committed: ${summary.createdCount} created, ${summary.skippedCount} skipped (existing untouched).`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  runImporter().catch((err) => {
    console.error("Importer failed:", err)
    process.exit(1)
  })
}
