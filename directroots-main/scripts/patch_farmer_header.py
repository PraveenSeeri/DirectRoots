# directroots-main/scripts/patch_farmer_header.py
with open('directroots-main/app/farmer/page.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace(
    'Store, CheckCircle2, ArrowRight, Sparkles, Sprout',
    'Store, CheckCircle2, ArrowRight, Sparkles, Sprout, Calendar'
)

target = '<Link href="/profile">'
replacement = '''<Link href="/farmer/earnings">
                  <Button variant="outline" className="gap-2 border-emerald-600 text-emerald-700 dark:text-emerald-300">
                    <IndianRupee className="h-4 w-4" />
                    {t("Earnings")}
                  </Button>
                </Link>
                <Link href="/farmer/crop-calendar">
                  <Button variant="outline" className="gap-2">
                    <Calendar className="h-4 w-4" />
                    {t("Crop Calendar")}
                  </Button>
                </Link>
                <Link href="/farmer/insights">
                  <Button variant="outline" className="gap-2 text-emerald-600">
                    <Sparkles className="h-4 w-4" />
                    {t("AI Insights")}
                  </Button>
                </Link>
                <Link href="/profile">'''

if target in content:
    content = content.replace(target, replacement, 1)
    with open('directroots-main/app/farmer/page.tsx', 'w', encoding='utf-8') as f:
        f.write(content)
    print("SUCCESS: Farmer page navigation updated!")
else:
    print("Target not found.")
