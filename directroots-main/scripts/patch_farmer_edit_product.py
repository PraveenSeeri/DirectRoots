# scripts/patch_farmer_edit_product.py
import re

with open('directroots-main/app/farmer/products/[id]/edit/page.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Add getPriceGuidance import
if 'getPriceGuidance' not in content:
    content = content.replace(
        'import { categories } from "@/lib/data"',
        'import { categories } from "@/lib/data"\nimport { getPriceGuidance, type PriceGuidance } from "@/lib/price-intelligence"\nimport { Sparkles, IndianRupee, ShieldCheck } from "lucide-react"'
    )

# Add guidance state
if 'const [guidance, setGuidance]' not in content:
    content = content.replace(
        'const [formData, setFormData] = useState({',
        'const [guidance, setGuidance] = useState<PriceGuidance | null>(null)\n  const [formData, setFormData] = useState({'
    )

# Add guidance update in useEffect
if 'getPriceGuidance(formData.name' not in content:
    content = content.replace(
        'const handleSubmit = async (e: React.FormEvent) => {',
        '''useEffect(() => {
    if (formData.name || formData.category) {
      const g = getPriceGuidance(formData.name, formData.category || "Vegetables", formData.unit || "kg")
      setGuidance(g)
    }
  }, [formData.name, formData.category, formData.unit])

  const handleSubmit = async (e: React.FormEvent) => {'''
    )

# Replace price block
old_block_match = re.search(r'<div className="grid gap-4 sm:grid-cols-2">.*?<div className="space-y-2">\s*<Label htmlFor="price">.*?</div>\s*</div>\s*</div>', content, re.DOTALL)
if old_block_match:
    new_block = '''{/* Price Intelligence & Rate Guidance */}
                {guidance && (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                        <Sparkles className="h-4 w-4 text-amber-600" />
                        <span>Price Intelligence — Mandi Benchmark</span>
                      </div>
                      <span className="text-[10px] text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full font-medium">
                        {guidance.source}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="rounded-lg bg-white p-2.5 border border-amber-100">
                        <span className="text-[11px] text-muted-foreground block">Suggested Range:</span>
                        <span className="text-sm font-bold text-amber-950">
                          ₹{guidance.minPrice} – ₹{guidance.maxPrice} / {formData.unit}
                        </span>
                      </div>
                      <div className="rounded-lg bg-white p-2.5 border border-amber-100 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] text-muted-foreground block">Recommended:</span>
                          <span className="text-sm font-bold text-emerald-700">
                            ₹{guidance.recommendedPrice} / {formData.unit}
                          </span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="text-xs h-7 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                          onClick={() => setFormData((prev) => ({ ...prev, price: String(guidance.recommendedPrice) }))}
                        >
                          Apply
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="price" className="font-semibold">{t("Change Product Rate")} (₹ per {formData.unit})</Label>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">
                        ₹
                      </span>
                      <Input
                        id="price"
                        name="price"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        className="pl-7 text-base font-semibold border-[#6B8E23]/60 focus-visible:ring-[#6B8E23]"
                        value={formData.price}
                        onChange={handleChange}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="stock">{t("Stock Quantity")} ({formData.unit})</Label>
                    <div className="relative">
                      <Input
                        id="stock"
                        name="stock"
                        type="number"
                        min="0"
                        placeholder="0"
                        value={formData.stock}
                        onChange={handleChange}
                        required
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                        {formData.unit}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Customer Price Preview */}
                {parseFloat(formData.price) > 0 && (
                  <div className="rounded-xl border border-[#6B8E23]/40 bg-[#6B8E23]/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#354024]">
                      <span>Customer Selling Price:</span>
                      <span className="text-sm font-bold text-[#354024]">
                        ₹{parseFloat(formData.price).toFixed(2)} / {formData.unit}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#354024]/90 pt-1 border-t border-[#6B8E23]/20">
                      <ShieldCheck className="h-4 w-4 text-[#6B8E23] shrink-0" />
                      <span>Zero platform fee. 100% of this payment is credited directly to you.</span>
                    </div>
                  </div>
                )}'''
    content = content[:old_block_match.start()] + new_block + content[old_block_match.end():]

with open('directroots-main/app/farmer/products/[id]/edit/page.tsx', 'w', encoding='utf-8') as f:
    f.write(content)

print("Successfully patched farmer/products/[id]/edit/page.tsx!")
