"use client"

import React, { createContext, useContext, useSyncExternalStore } from "react"
import { kannadaDictionary } from "./kannada-dictionary"

type Language = "en" | "kn"

interface LanguageContextType {
  language: Language
  setLanguage: (lang: Language) => void
  t: (key: string) => string
}

const LanguageContext = createContext<LanguageContextType>({
  language: "en",
  setLanguage: () => {},
  t: (key) => key,
})

const subscribe = (callback: () => void) => {
  if (typeof window === "undefined") return () => {}
  window.addEventListener("storage", callback)
  window.addEventListener("farmer_lang_change", callback)
  return () => {
    window.removeEventListener("storage", callback)
    window.removeEventListener("farmer_lang_change", callback)
  }
}

const getSnapshot = (): Language => {
  if (typeof window === "undefined") return "en"
  const stored = localStorage.getItem("farmer_lang")
  return stored === "kn" ? "kn" : "en"
}

const getServerSnapshot = (): Language => "en"

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const language = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const setLanguage = React.useCallback((lang: Language) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("farmer_lang", lang)
      window.dispatchEvent(new Event("farmer_lang_change"))
    }
  }, [])

  const t = React.useCallback((key: string): string => {
    if (language === "kn" && kannadaDictionary[key]) {
      return kannadaDictionary[key]
    }
    return key
  }, [language])

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export const useLanguage = () => useContext(LanguageContext)
