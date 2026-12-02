import re

with open('directroots-main/app/farmer/page.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Imports
if 'FarmerPriceControlModal' not in content:
    content = content.replace(
        'import { toast } from "sonner"',
        'import { toast } from "sonner"\nimport { cn } from "@/lib/utils"\nimport { FarmerPriceControlModal } from "@/components/farmer-price-control-modal"'
    )

# 2. State
if 'isPriceModalOpen' not in content:
    content = content.replace(
        'const [activating, setActivating] = useState(false)',
        'const [priceModalProduct, setPriceModalProduct] = useState<FarmerProduct | null>(null)\n  const [isPriceModalOpen, setIsPriceModalOpen] = useState(false)\n  const [activating, setActivating] = useState(false)'
    )

# 3. Table Header
content = content.replace(
    '<th className="pb-3 pr-4">{t("Price")}</th>',
    '<th className="pb-3 pr-4">{t("Selling Price and Rate Control")}</th>'
)

# 4. Table Row Price cell
target_cell = '<td className="py-4 pr-4 font-medium">'
idx = content.find(target_cell)
if idx != -1:
    end_idx = content.find('</td>', idx)
    replacement = '''<td className="py-4 pr-4">
                            <div className="flex flex-col gap-1.5">
                              <span className="font-bold text-foreground">
                                ₹{product.price}
                                <span className="text-xs font-normal text-muted-foreground">/{product.unit || "kg"}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setPriceModalProduct(product)
                                  setIsPriceModalOpen(true)
                                }}
                                className={cn(
                                  "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all shadow-xs w-fit",
                                  product.price > 0
                                    ? "bg-[#6B8E23]/15 text-[#354024] hover:bg-[#6B8E23]/25 border border-[#6B8E23]/30"
                                    : "bg-[#6B8E23] text-[#E5D7C4] hover:bg-[#55701B] animate-pulse"
                                )}
                              >
                                <IndianRupee className="h-3 w-3" />
                                {product.price > 0 ? "Change Product Rate" : "Fix Product Rate"}
                              </button>
                            </div>
                          </td>'''
    content = content[:idx] + replacement + content[end_idx+5:]

# 5. Modal rendering
if '<FarmerPriceControlModal' not in content:
    content = content.replace(
        '</ErrorBoundary>',
        '''  <FarmerPriceControlModal
        isOpen={isPriceModalOpen}
        onClose={() => {
          setIsPriceModalOpen(false)
          setPriceModalProduct(null)
        }}
        product={priceModalProduct}
        onSuccess={() => {
          mutateProducts()
        }}
      />
    </ErrorBoundary>'''
    )

with open('directroots-main/app/farmer/page.tsx', 'w', encoding='utf-8') as f:
    f.write(content)

print('Successfully patched farmer/page.tsx with Farmer Price Control!')
