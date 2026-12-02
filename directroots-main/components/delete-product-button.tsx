"use client"

import { useState } from "react"
import { Trash2, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { useLanguage } from "@/lib/LanguageContext"
import { cn } from "@/lib/utils"

interface DeleteProductButtonProps {
  productId: number
  productName: string
  label?: string
  size?: "sm" | "default" | "lg" | "icon" | "icon-sm" | "icon-lg"
  variant?: "destructive" | "outline" | "secondary" | "ghost"
  className?: string
  onDeleted?: (
    productId: number,
    result: { archived: boolean; message?: string }
  ) => unknown
}

export function DeleteProductButton({
  productId,
  productName,
  label,
  size = "sm",
  variant = "destructive",
  className,
  onDeleted,
}: DeleteProductButtonProps) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const buttonLabel = label !== undefined ? label : t("Delete")

  const handleConfirmDelete = async () => {
    if (isDeleting) return
    setIsDeleting(true)

    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "DELETE",
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        toast.error(data.error || "Failed to delete product")
        return
      }

      setOpen(false)
      toast.success(data.message || `"${productName}" removed from your products.`)
      await onDeleted?.(productId, {
        archived: Boolean(data.archived),
        message: typeof data.message === "string" ? data.message : undefined,
      })
    } catch {
      toast.error("Network error. Could not delete product.")
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !isDeleting && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size={size}
          disabled={isDeleting}
          aria-label={`Delete ${productName}`}
          data-testid={`delete-product-${productId}`}
          className={cn("gap-1.5", className)}
        >
          {isDeleting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          {buttonLabel ? <span>{buttonLabel}</span> : null}
        </Button>
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Remove Product")}</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to remove &ldquo;{productName}&rdquo; from your farmer
            account? Unused products are deleted permanently; products with existing
            orders or customer reviews are archived with 0 stock to preserve order history.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{t("Cancel")}</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={handleConfirmDelete}
            data-testid={`confirm-delete-product-${productId}`}
            className="gap-1.5"
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("Removing...")}
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" />
                {t("Confirm Delete")}
              </>
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
