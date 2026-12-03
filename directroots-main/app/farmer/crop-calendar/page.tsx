"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import {
  Calendar as CalendarIcon,
  Plus,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Sprout,
  AlertCircle,
  Trash2,
  ChevronLeft,
  ChevronRight,
  List,
  CalendarDays,
  RefreshCw,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

type CropActivity = {
  id: number
  cropId: number
  title: string
  description: string | null
  stage: string
  dueDate: string
  isCompleted: boolean
  completedAt: string | null
  crop?: {
    id: number
    name: string
    variety: string | null
    sowingDate: string
    status: string
  }
}

type Crop = {
  id: number
  name: string
  variety: string | null
  sowingDate: string
  areaAcres: number | null
  farmLocation: string | null
  notes: string | null
  status: string
  activities: CropActivity[]
}

const STAGE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  SOWING: { bg: "bg-amber-50 dark:bg-amber-950/40", text: "text-amber-800 dark:text-amber-300", border: "border-amber-300 dark:border-amber-800" },
  IRRIGATION: { bg: "bg-sky-50 dark:bg-sky-950/40", text: "text-sky-800 dark:text-sky-300", border: "border-sky-300 dark:border-sky-800" },
  FERTILIZATION: { bg: "bg-emerald-50 dark:bg-emerald-950/40", text: "text-emerald-800 dark:text-emerald-300", border: "border-emerald-300 dark:border-emerald-800" },
  WEEDING: { bg: "bg-lime-50 dark:bg-lime-950/40", text: "text-lime-800 dark:text-lime-300", border: "border-lime-300 dark:border-lime-800" },
  PEST_CONTROL: { bg: "bg-rose-50 dark:bg-rose-950/40", text: "text-rose-800 dark:text-rose-300", border: "border-rose-300 dark:border-rose-800" },
  HARVEST: { bg: "bg-purple-50 dark:bg-purple-950/40", text: "text-purple-800 dark:text-purple-300", border: "border-purple-300 dark:border-purple-800" },
  CUSTOM: { bg: "bg-slate-50 dark:bg-slate-900", text: "text-slate-800 dark:text-slate-300", border: "border-slate-300 dark:border-slate-700" },
}

export default function SmartCropCalendarPage() {
  const { t, locale } = useLanguage()
  const { data: session, status: authStatus } = useSession()

  const [viewMode, setViewMode] = useState<"LIST" | "CALENDAR">("LIST")
  const [selectedCropId, setSelectedCropId] = useState<string>("ALL")
  const [selectedStage, setSelectedStage] = useState<string>("ALL")

  // Modals state
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [isAddActivityOpen, setIsAddActivityOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Register form fields
  const [cropName, setCropName] = useState("")
  const [templateKey, setTemplateKey] = useState("RAGI")
  const [variety, setVariety] = useState("")
  const [sowingDate, setSowingDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [areaAcres, setAreaAcres] = useState("")
  const [farmLocation, setFarmLocation] = useState("")
  const [notes, setNotes] = useState("")

  // Add activity form fields
  const [targetCropId, setTargetCropId] = useState<string>("")
  const [activityTitle, setActivityTitle] = useState("")
  const [activityStage, setActivityStage] = useState("IRRIGATION")
  const [activityDueDate, setActivityDueDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [activityDesc, setActivityDesc] = useState("")

  // Calendar view month state
  const [currentMonthDate, setCurrentMonthDate] = useState(new Date())

  // Data queries
  const { data: cropsData, mutate: mutateCrops, isLoading: loadingCrops } = useSWR<Crop[]>(
    session ? "/api/farmer/crops" : null,
    fetcher
  )

  const { data: activitiesData, mutate: mutateActivities, isLoading: loadingActs } = useSWR<CropActivity[]>(
    session ? "/api/farmer/crops/activities" : null,
    fetcher
  )

  const crops = useMemo(() => Array.isArray(cropsData) ? cropsData : [], [cropsData])
  const activities = useMemo(() => Array.isArray(activitiesData) ? activitiesData : [], [activitiesData])

  // Filtered activities
  const filteredActivities = useMemo(() => {
    return activities.filter((act) => {
      if (selectedCropId !== "ALL" && String(act.cropId) !== selectedCropId) return false
      if (selectedStage !== "ALL" && act.stage !== selectedStage) return false
      return true
    })
  }, [activities, selectedCropId, selectedStage])

  // Grouped activities for List View
  const groupedActivities = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10)
    const overdue: CropActivity[] = []
    const dueToday: CropActivity[] = []
    const upcoming: CropActivity[] = []
    const completed: CropActivity[] = []

    for (const act of filteredActivities) {
      if (act.isCompleted) {
        completed.push(act)
        continue
      }
      const dueStr = act.dueDate.slice(0, 10)
      if (dueStr < todayStr) overdue.push(act)
      else if (dueStr === todayStr) dueToday.push(act)
      else upcoming.push(act)
    }

    return { overdue, dueToday, upcoming, completed }
  }, [filteredActivities])

  // Calendar matrix calculations
  const calendarDays = useMemo(() => {
    const year = currentMonthDate.getFullYear()
    const month = currentMonthDate.getMonth()
    const firstDay = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()

    const days = []
    for (let i = 0; i < firstDay; i++) {
      days.push({ dayNumber: null, dateStr: null })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`
      days.push({ dayNumber: d, dateStr })
    }
    return days
  }, [currentMonthDate])

  const handleRegisterCrop = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cropName.trim()) {
      toast.error(t("Please enter a crop name"))
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/farmer/crops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cropName.trim(),
          templateKey: templateKey !== "CUSTOM" ? templateKey : undefined,
          variety: variety.trim() || undefined,
          sowingDate,
          areaAcres: areaAcres ? parseFloat(areaAcres) : undefined,
          farmLocation: farmLocation.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to register crop")

      toast.success(data.message || "Crop registered successfully!")
      setIsRegisterOpen(false)
      setCropName("")
      setVariety("")
      setNotes("")
      mutateCrops()
      mutateActivities()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error registering crop")
    } finally {
      setSubmitting(false)
    }
  }

  const handleAddCustomActivity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!targetCropId || !activityTitle.trim()) {
      toast.error(t("Please select a crop and enter an activity title"))
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/farmer/crops/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cropId: targetCropId,
          title: activityTitle.trim(),
          stage: activityStage,
          dueDate: activityDueDate,
          description: activityDesc.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to create activity")

      toast.success(t("Activity reminder added successfully!"))
      setIsAddActivityOpen(false)
      setActivityTitle("")
      setActivityDesc("")
      mutateActivities()
      mutateCrops()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error adding activity")
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleCompleted = async (act: CropActivity) => {
    const nextState = !act.isCompleted
    mutateActivities(
      activities.map((a) => (a.id === act.id ? { ...a, isCompleted: nextState } : a)),
      false
    )

    try {
      const res = await fetch("/api/farmer/crops/activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activityId: act.id, isCompleted: nextState }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to toggle status")
      toast.success(nextState ? `"${act.title}" marked completed!` : `"${act.title}" marked pending.`)
      mutateActivities()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Network error")
      mutateActivities()
    }
  }

  const handleDeleteActivity = async (actId: number, title: string) => {
    if (!confirm(`Are you sure you want to delete "${title}"?`)) return
    try {
      const res = await fetch(`/api/farmer/crops/activities?id=${actId}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to delete")
      toast.success(t("Activity deleted."))
      mutateActivities()
      mutateCrops()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Network error")
    }
  }

  const renderActivityCard = (act: CropActivity) => {
    const style = STAGE_COLORS[act.stage] || STAGE_COLORS.CUSTOM
    const dueObj = new Date(act.dueDate)
    const dateFormatted = dueObj.toLocaleDateString(locale, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })

    return (
      <div
        key={act.id}
        className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          act.isCompleted
            ? "bg-muted/30 border-border"
            : "bg-card border-border hover:border-emerald-600/40 shadow-sm"
        }`}
      >
        <div className="flex items-start gap-3">
          <button
            onClick={() => handleToggleCompleted(act)}
            className={`mt-0.5 h-5 w-5 rounded border flex items-center justify-center transition-colors ${
              act.isCompleted
                ? "bg-emerald-600 border-emerald-600 text-white"
                : "border-muted-foreground/40 hover:border-emerald-600"
            }`}
            title={t("Mark as completed")}
          >
            {act.isCompleted && <CheckCircle2 className="h-4 w-4" />}
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${style.bg} ${style.text} ${style.border}`}
              >
                {act.stage.replace(/_/g, " ")}
              </span>
              <span className="text-xs font-semibold text-muted-foreground">
                {act.crop?.name} {act.crop?.variety ? `(${act.crop.variety})` : ""}
              </span>
            </div>

            <h4
              className={`text-sm font-bold mt-1 text-foreground ${
                act.isCompleted ? "line-through text-muted-foreground" : ""
              }`}
            >
              {act.title}
            </h4>

            {act.description && (
              <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
                {act.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
            <CalendarIcon className="h-3.5 w-3.5" />
            <span>{dateFormatted}</span>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={() => handleDeleteActivity(act.id, act.title)}
              title={t("Delete activity")}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (authStatus === "loading" || loadingCrops || loadingActs) {
    return (
      <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center min-h-[60vh]">
        <RefreshCw className="h-8 w-8 text-emerald-600 animate-spin mb-4" />
        <p className="text-muted-foreground text-sm">{t("Loading Smart Crop Management Calendar...")}</p>
      </div>
    )
  }

  if (!session || (session.user.role !== "FARMER" && session.user.role !== "ARTISAN" && session.user.role !== "ADMIN")) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md text-center">
        <XCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
        <h2 className="text-xl font-bold mb-2">{t("Access Denied")}</h2>
        <p className="text-muted-foreground text-sm mb-6">
          {t("The Smart Crop Calendar is dedicated to registered farmers and agricultural producers.")} </p>
        <Link href="/login">
          <Button className="w-full bg-emerald-600 hover:bg-emerald-700">{t("Sign In to DirectRoots")}</Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/farmer" className="text-muted-foreground hover:text-foreground text-sm flex items-center gap-1">
              <ArrowLeft className="h-4 w-4" /> {t("Farmer Dashboard")} </Link>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2">
            {t("Smart Crop Activity Calendar & Reminders")} </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("Plan agronomic stages, monitor upcoming field activities, and receive automated reminders.")} </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Toggle */}
          <div className="flex rounded-lg border border-border p-1 bg-muted/40">
            <button
              onClick={() => setViewMode("LIST")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === "LIST"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <List className="h-3.5 w-3.5" /> {t("Agenda List")} </button>
            <button
              onClick={() => setViewMode("CALENDAR")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === "CALENDAR"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" /> {t("Month View")} </button>
          </div>

          <Button
            size="sm"
            onClick={() => setIsAddActivityOpen(true)}
            disabled={crops.length === 0}
            variant="outline"
            className="gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" /> {t("Add Activity")} </Button>

          <Button
            size="sm"
            onClick={() => setIsRegisterOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
          >
            <Sprout className="h-3.5 w-3.5" /> {t("Register Crop")} </Button>
        </div>
      </div>

      {/* Filter and Overview Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl border border-border bg-card mb-8">
        <div className="flex flex-wrap items-center gap-3">
          {/* Crop Selector */}
          <div className="flex items-center gap-2">
            <Label className="text-xs font-medium text-muted-foreground">{t("Filter Crop:")}</Label>
            <select
              value={selectedCropId}
              onChange={(e) => setSelectedCropId(e.target.value)}
              className="h-8 text-xs rounded-md border border-border bg-background px-2 font-medium"
            >
              <option value="ALL">{t("All Crops (")}{crops.length})</option>
              {crops.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name} {c.variety ? `(${c.variety})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Stage Selector */}
          <div className="flex items-center gap-2">
            <Label className="text-xs font-medium text-muted-foreground">{t("Stage:")}</Label>
            <select
              value={selectedStage}
              onChange={(e) => setSelectedStage(e.target.value)}
              className="h-8 text-xs rounded-md border border-border bg-background px-2 font-medium"
            >
              <option value="ALL">{t("All Stages")}</option>
              <option value="SOWING">{t("Sowing / Planting")}</option>
              <option value="IRRIGATION">{t("Irrigation")}</option>
              <option value="FERTILIZATION">{t("Fertilization")}</option>
              <option value="WEEDING">{t("Weeding / Thinning")}</option>
              <option value="PEST_CONTROL">{t("Pest Control")}</option>
              <option value="HARVEST">{t("Harvest")}</option>
            </select>
          </div>
        </div>

        {/* Quick Summary Counts */}
        <div className="flex items-center gap-4 text-xs font-medium">
          <span className="text-rose-600 dark:text-rose-400">
            {t("● Overdue:")} {groupedActivities.overdue.length}
          </span>
          <span className="text-amber-600 dark:text-amber-400">
            {t("● Today:")} {groupedActivities.dueToday.length}
          </span>
          <span className="text-sky-600 dark:text-sky-400">
            {t("● Upcoming:")} {groupedActivities.upcoming.length}
          </span>
          <span className="text-emerald-600 dark:text-emerald-400">
            {t("● Completed:")} {groupedActivities.completed.length}
          </span>
        </div>
      </div>

      {/* Main View Area */}
      {crops.length === 0 ? (
        <Card className="text-center py-16 border-dashed border-2">
          <CardContent className="space-y-4">
            <Sprout className="h-12 w-12 text-emerald-600 mx-auto opacity-70" />
            <h3 className="text-lg font-semibold">{t("No Crops Registered Yet")}</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {t("Register your first crop (e.g., Ragi, Jowar, Tur, or Tomato) to automatically generate recommended ICAR package-of-practices schedules and automated reminders.")} </p>
            <Button
              onClick={() => setIsRegisterOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
            >
              <Plus className="h-4 w-4" /> {t("Register Crop Now")} </Button>
          </CardContent>
        </Card>
      ) : viewMode === "LIST" ? (
        /* Agenda / List View */
        <div className="space-y-8">
          {/* Overdue Section */}
          {groupedActivities.overdue.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <AlertCircle className="h-4 w-4 text-rose-600" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600">
                  {t("Overdue Activities (")}{groupedActivities.overdue.length})
                </h3>
              </div>
              <div className="space-y-2">
                {groupedActivities.overdue.map((act) => renderActivityCard(act))}
              </div>
            </div>
          )}

          {/* Due Today Section */}
          {groupedActivities.dueToday.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Clock className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-amber-600">
                  {t("Due Today (")}{groupedActivities.dueToday.length})
                </h3>
              </div>
              <div className="space-y-2">
                {groupedActivities.dueToday.map((act) => renderActivityCard(act))}
              </div>
            </div>
          )}

          {/* Upcoming Section */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <CalendarIcon className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                {t("Upcoming Activities (")}{groupedActivities.upcoming.length})
              </h3>
            </div>
            {groupedActivities.upcoming.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-2">{t("No upcoming activities.")}</p>
            ) : (
              <div className="space-y-2">
                {groupedActivities.upcoming.map((act) => renderActivityCard(act))}
              </div>
            )}
          </div>

          {/* Completed Section */}
          {groupedActivities.completed.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  {t("Completed Activities (")}{groupedActivities.completed.length})
                </h3>
              </div>
              <div className="space-y-2 opacity-75">
                {groupedActivities.completed.map((act) => renderActivityCard(act))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Calendar / Month View */
        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between pb-4">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-emerald-600" />
              {currentMonthDate.toLocaleString("default", { month: "long", year: "numeric" })}
            </CardTitle>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() =>
                  setCurrentMonthDate(
                    new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() - 1, 1)
                  )
                }
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setCurrentMonthDate(new Date())}
              >
                {t("Today")} </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() =>
                  setCurrentMonthDate(
                    new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() + 1, 1)
                  )
                }
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {/* Days of Week Header */}
            <div className="grid grid-cols-7 gap-px bg-muted/40 rounded-t-lg text-center text-xs font-semibold py-2">
              <span>{t("Sun")}</span>
              <span>{t("Mon")}</span>
              <span>{t("Tue")}</span>
              <span>{t("Wed")}</span>
              <span>{t("Thu")}</span>
              <span>{t("Fri")}</span>
              <span>{t("Sat")}</span>
            </div>

            {/* Calendar Cells */}
            <div className="grid grid-cols-7 gap-px bg-border border border-border rounded-b-lg overflow-hidden">
              {calendarDays.map((cd, idx) => {
                const dayActs = cd.dateStr
                  ? filteredActivities.filter((a) => a.dueDate.slice(0, 10) === cd.dateStr)
                  : []

                const isToday = cd.dateStr === new Date().toISOString().slice(0, 10)

                return (
                  <div
                    key={idx}
                    className={`min-h-[90px] p-1.5 bg-background transition-colors flex flex-col justify-between ${
                      !cd.dayNumber ? "bg-muted/10 opacity-40" : ""
                    } ${isToday ? "ring-2 ring-emerald-600 z-10" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold ${
                          isToday
                            ? "bg-emerald-600 text-white rounded-full w-5 h-5 flex items-center justify-center"
                            : "text-muted-foreground"
                        }`}
                      >
                        {cd.dayNumber}
                      </span>
                      {dayActs.length > 0 && (
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          {dayActs.length}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 mt-1 overflow-y-auto max-h-16">
                      {dayActs.slice(0, 2).map((a) => {
                        const style = STAGE_COLORS[a.stage] || STAGE_COLORS.CUSTOM
                        return (
                          <div
                            key={a.id}
                            onClick={() => handleToggleCompleted(a)}
                            className={`text-[9px] px-1 py-0.5 rounded truncate font-medium cursor-pointer border ${style.bg} ${style.text} ${style.border} ${
                              a.isCompleted ? "line-through opacity-50" : ""
                            }`}
                            title={`${a.crop?.name}: ${a.title} (${a.stage})`}
                          >
                            {a.title}
                          </div>
                        )
                      })}
                      {dayActs.length > 2 && (
                        <div className="text-[9px] text-muted-foreground font-semibold px-1">
                          +{dayActs.length - 2}  {t("more")} </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Modal 1: Register New Crop */}
      {isRegisterOpen && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-card border border-border rounded-xl shadow-xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
                <Sprout className="h-5 w-5 text-emerald-600" /> {t("Register Crop & Agronomic Schedule")} </h3>
              <button
                onClick={() => setIsRegisterOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterCrop} className="space-y-3.5 text-xs">
              <div>
                <Label className="text-xs font-semibold">{t("Crop Name *")}</Label>
                <Input
                  required
                  placeholder={t("e.g. Finger Millet (Ragi), Sorghum, Red Gram")}
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold">{t("Predefined Regional Schedule Template")}</Label>
                <select
                  value={templateKey}
                  onChange={(e) => {
                    setTemplateKey(e.target.value)
                    if (e.target.value === "RAGI") setCropName("Finger Millet (Ragi)")
                    else if (e.target.value === "JOWAR") setCropName("Sorghum (Jowar)")
                    else if (e.target.value === "TUR") setCropName("Red Gram (Tur)")
                    else if (e.target.value === "TOMATO") setCropName("Organic Tomato")
                  }}
                  className="w-full h-8 text-xs rounded-md border border-border bg-background px-2 mt-1"
                >
                  <option value="RAGI">{t("Finger Millet (Ragi) - 7 Stages (UAS Karnataka)")}</option>
                  <option value="JOWAR">{t("Sorghum (Jowar / Rabi) - 6 Stages")}</option>
                  <option value="TUR">{t("Red Gram (Tur / Pigeon Pea) - 6 Stages")}</option>
                  <option value="TOMATO">{t("Organic Tomato - 6 Stages")}</option>
                  <option value="CUSTOM">{t("Custom Schedule (Blank Timeline)")}</option>
                </select>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {t("Pre-populates recommended days-after-sowing (DAS) for irrigation, weeding, and pest management.")} </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold">{t("Variety / Hybrid")}</Label>
                  <Input
                    placeholder={t("e.g. GPU-28, M-35-1")}
                    value={variety}
                    onChange={(e) => setVariety(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold">{t("Sowing / Planting Date *")}</Label>
                  <Input
                    type="date"
                    required
                    value={sowingDate}
                    onChange={(e) => setSowingDate(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold">{t("Plot Area (Acres)")}</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 2.5"
                    value={areaAcres}
                    onChange={(e) => setAreaAcres(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold">{t("Field / Farm Location")}</Label>
                  <Input
                    placeholder={t("e.g. North Plot, Bidar")}
                    value={farmLocation}
                    onChange={(e) => setFarmLocation(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold">{t("Agronomic Notes")}</Label>
                <Input
                  placeholder={t("e.g. Intercropped with red gram; organic farmyard manure applied.")}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsRegisterOpen(false)}>
                  {t("Cancel")} </Button>
                <Button type="submit" size="sm" disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  {submitting ? t("Registering...") : t("Register Crop & Generate Schedule")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Add Custom Activity */}
      {isAddActivityOpen && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-card border border-border rounded-xl shadow-xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
                <Plus className="h-5 w-5 text-emerald-600" /> {t("Add Custom Activity Reminder")} </h3>
              <button
                onClick={() => setIsAddActivityOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddCustomActivity} className="space-y-3.5 text-xs">
              <div>
                <Label className="text-xs font-semibold">{t("Select Crop *")}</Label>
                <select
                  required
                  value={targetCropId}
                  onChange={(e) => setTargetCropId(e.target.value)}
                  className="w-full h-8 text-xs rounded-md border border-border bg-background px-2 mt-1"
                >
                  <option value="">{t("Select a registered crop")}</option>
                  {crops.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} {c.variety ? `(${c.variety})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label className="text-xs font-semibold">{t("Activity Title *")}</Label>
                <Input
                  required
                  placeholder={t("e.g. Neem Oil Spraying, Second Weeding, Harvest Preparation")}
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold">{t("Stage Category")}</Label>
                  <select
                    value={activityStage}
                    onChange={(e) => setActivityStage(e.target.value)}
                    className="w-full h-8 text-xs rounded-md border border-border bg-background px-2 mt-1"
                  >
                    <option value="SOWING">{t("Sowing / Planting")}</option>
                    <option value="IRRIGATION">{t("Irrigation")}</option>
                    <option value="FERTILIZATION">{t("Fertilization")}</option>
                    <option value="WEEDING">{t("Weeding / Hoeing")}</option>
                    <option value="PEST_CONTROL">{t("Pest Control")}</option>
                    <option value="HARVEST">{t("Harvest")}</option>
                    <option value="CUSTOM">{t("Custom")}</option>
                  </select>
                </div>
                <div>
                  <Label className="text-xs font-semibold">{t("Due Date *")}</Label>
                  <Input
                    type="date"
                    required
                    value={activityDueDate}
                    onChange={(e) => setActivityDueDate(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold">{t("Activity Instructions / Notes")}</Label>
                <Input
                  placeholder={t("e.g. Use 5ml/L neem oil solution early morning.")}
                  value={activityDesc}
                  onChange={(e) => setActivityDesc(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsAddActivityOpen(false)}>
                  {t("Cancel")} </Button>
                <Button type="submit" size="sm" disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  {submitting ? t("Saving...") : t("Save Activity Reminder")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
