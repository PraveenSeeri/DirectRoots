"use client"

import React, { createContext, useContext, useEffect, useSyncExternalStore } from "react"
import { kannadaDictionary } from "./kannada-dictionary"

export type Language = "en" | "kn"

interface LanguageContextType {
  language: Language
  locale: "en-IN" | "kn-IN"
  setLanguage: (lang: Language) => void
  t: (key: string, vars?: Record<string, string | number>) => string
}

const LanguageContext = createContext<LanguageContextType>({
  language: "en",
  locale: "en-IN",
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

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language
    }
  }, [language])

  const setLanguage = React.useCallback((lang: Language) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("farmer_lang", lang)
      document.documentElement.lang = lang
      window.dispatchEvent(new Event("farmer_lang_change"))
    }
  }, [])

  const t = React.useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      let text = language === "kn" && kannadaDictionary[key] ? kannadaDictionary[key] : key
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v))
        }
      }
      return text
    },
    [language]
  )

  const locale = language === "kn" ? "kn-IN" : "en-IN"

  return (
    <LanguageContext.Provider value={{ language, locale, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export const useLanguage = () => useContext(LanguageContext)
