with open('directroots-main/app/farmer/products/new/page.tsx', 'r', encoding='utf-8') as f:
    text = f.read()

bad_block = """  const [locationConfirmed, setLocationConfirmed] = useState<boolean | null>(null)

  useEffect(() => {
    if (formData.name || formData.category) {
      const g = getPriceGuidance(formData.name, formData.category || "Vegetables", formData.unit)
      setGuidance(g)
    }
  }, [formData.name, formData.category, formData.unit])
  const [formData, setFormData] = useState({
    name: "",
    category: "",
    price: "",
    stock: "",
    description: "",
    imageUrl: "",
    unit: "kg",
  })
  const [guidance, setGuidance] = useState<PriceGuidance | null>(null)"""

good_block = """  const [locationConfirmed, setLocationConfirmed] = useState<boolean | null>(null)
  const [formData, setFormData] = useState({
    name: "",
    category: "",
    price: "",
    stock: "",
    description: "",
    imageUrl: "",
    unit: "kg",
  })
  const [guidance, setGuidance] = useState<PriceGuidance | null>(null)

  useEffect(() => {
    if (formData.name || formData.category) {
      const g = getPriceGuidance(formData.name, formData.category || "Vegetables", formData.unit)
      setGuidance(g)
    }
  }, [formData.name, formData.category, formData.unit])"""

if bad_block in text:
    text = text.replace(bad_block, good_block)
    with open('directroots-main/app/farmer/products/new/page.tsx', 'w', encoding='utf-8') as f:
        f.write(text)
    print("Order of declarations fixed in new/page.tsx!")
else:
    print("Could not find exact block")
