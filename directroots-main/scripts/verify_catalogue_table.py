with open('directroots-main/scripts/import-catalogue-staging.ts', 'r', encoding='utf-8') as f:
    text = f.read()

import re
pattern = r'name:\s*"([^"]+)",\s*category:\s*"([^"]+)",\s*price:\s*(\d+),\s*unit:\s*"([^"]+)",\s*stock:\s*(\d+)'
matches = re.findall(pattern, text)
print(f"Total Products Parsed: {len(matches)}")
for i, m in enumerate(matches, 1):
    print(f"{i:02d}. {m[0]:<35} | {m[1]:<16} | Rs. {m[2]:<4} | per {m[3]:<7} | stock: {m[4]}")
