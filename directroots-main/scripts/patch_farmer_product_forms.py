# scripts/patch_farmer_product_forms.py
import re

# 1. Patch new/page.tsx
with open('directroots-main/app/farmer/products/new/page.tsx', 'r', encoding='utf-8') as f:
    new_content = f.read()

# Add getPriceGuidance import
if 'getPriceGuidance' not in new_content:
    new_content = new_content.replace(
        'import { categories } from "@/lib/data"',
        'import { categories } from "@/lib/data"\nimport { getPriceGuidance, type PriceGuidance } from "@/lib/price-intelligence"\nimport { Sparkles, IndianRupee, ShieldCheck } from "lucide-react"'
    )

# Add unit to formData state
new_content = new_content.replace(
    'imageUrl: "",\n  })',
    'imageUrl: "",\n    unit: "kg",\n  })\n  const [guidance, setGuidance] = useState<PriceGuidance | null>(null)'
)

# Update useEffect or add guidance trigger
if 'getPriceGuidance(formData.name' not in new_content:
    new_content = new_content.replace(
        'const [locationConfirmed, setLocationConfirmed] = useState<boolean | null>(null)',
        '''const [locationConfirmed, setLocationConfirmed] = useState<boolean | null>(null)

  useEffect(() => {
    if (formData.name || formData.category) {
      const g = getPriceGuidance(formData.name, formData.category || "Vegetables", formData.unit)
      setGuidance(g)
    }
  }, [formData.name, formData.category, formData.unit])'''
    )

# Send unit in POST body
new_content = new_content.replace(
    'imageUrl: formData.imageUrl,\n        }),',
    'imageUrl: formData.imageUrl,\n          unit: formData.unit,\n        }),'
)

# Replace price grid with enhanced unit selector & price guidance
old_price_block = '''                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="price">{t("Price (₹ per kg)")}</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                        ₹
                      </span>
                      <Input
                        id="price"
                        name="price"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        className="pl-7"
                        value={formData.price}
                        onChange={handleChange}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="stock">{t("Stock Quantity (kg)")}</Label>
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
                        kg
                      </span>
                    </div>
                  </div>
                </div>'''

new_price_block = '''                {/* Unit & Stock Row */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="unit">{t("Selling Unit")}</Label>
                    <Select
                      value={formData.unit}
                      onValueChange={(value) => setFormData({ ...formData, unit: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select unit" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="kg">kg (Kilogram)</SelectItem>
                        <SelectItem value="250g">250g (Quarter kilo)</SelectItem>
                        <SelectItem value="500g">500g (Half kilo)</SelectItem>
                        <SelectItem value="gram">gram</SelectItem>
                        <SelectItem value="litre">litre</SelectItem>
                        <SelectItem value="piece">piece</SelectItem>
                        <SelectItem value="dozen">dozen (12 pcs)</SelectItem>
                        <SelectItem value="bundle">bundle</SelectItem>
                        <SelectItem value="set">set</SelectItem>
                      </SelectContent>
                    </Select>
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

                {/* Price Intelligence & Rate Guidance */}
                {guidance && (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                        <Sparkles className="h-4 w-4 text-amber-600" />
                        <span>Farmer Price Intelligence — Suggested Rate</span>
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

                {/* Fix Product Rate Input */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="price" className="font-semibold">{t("Fix Product Rate")} (₹ per {formData.unit})</Label>
                    <span className="text-xs text-muted-foreground">0% Platform Deductions</span>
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
                      placeholder={guidance ? String(guidance.recommendedPrice) : "0.00"}
                      className="pl-7 text-base font-semibold border-[#6B8E23]/60 focus-visible:ring-[#6B8E23]"
                      value={formData.price}
                      onChange={handleChange}
                      required
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      per {formData.unit}
                    </span>
                  </div>
                </div>

                {/* Customer Price Preview */}
                {parseFloat(formData.price) > 0 && (
                  <div className="rounded-xl border border-[#6B8E23]/40 bg-[#6B8E23]/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#354024]">
                      <span>Customer Final Selling Price:</span>
                      <span className="text-sm font-bold text-[#354024]">
                        ₹{parseFloat(formData.price).toFixed(2)} / {formData.unit}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#354024]/90 pt-1 border-t border-[#6B8E23]/20">
                      <ShieldCheck className="h-4 w-4 text-[#6B8E23] shrink-0" />
                      <span>You receive 100% of this payment directly. DirectRoots charges ₹0 platform fee.</span>
                    </div>
                  </div>
                )}'''

# Handle possible line endings when replacing
if old_price_block in new_content:
    new_content = new_content.replace(old_price_block, new_price_block)
else:
    # try normalized
    old_norm = re.sub(r'\s+', ' ', old_price_block)
    # find by pattern
    match = re.search(r'<div className="grid gap-4 sm:grid-cols-2">.*?<span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">\s*kg\s*</span>\s*</div>\s*</div>\s*</div>', new_content, re.DOTALL)
    if match:
        new_content = new_content[:match.start()] + new_price_block + new_content[match.end():]

with open('directroots-main/app/farmer/products/new/page.tsx', 'w', encoding='utf-8') as f:
    f.write(new_content)

print("Successfully patched farmer/products/new/page.tsx!")
