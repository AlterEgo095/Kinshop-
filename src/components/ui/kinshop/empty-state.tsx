"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description: string
  ctaLabel?: string
  ctaOnClick?: () => void
  className?: string
}

export function EmptyState({
  icon,
  title,
  description,
  ctaLabel,
  ctaOnClick,
  className,
}: EmptyStateProps) {
  return (
    <Card className={cn("text-center", className)} role="region" aria-label={title}>
      <CardContent className="p-10 sm:p-14 space-y-4">
        <div className="flex items-center justify-center">
          <div
            className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-primary shadow-lg shadow-primary/20"
            aria-hidden="true"
          >
            {icon}
          </div>
        </div>
        <h3 id="empty-state-title" className="font-semibold text-lg text-foreground">{title}</h3>
        <p id="empty-state-description" className="text-sm text-muted-foreground leading-relaxed" aria-describedby="empty-state-title">{description}</p>
        {ctaLabel && ctaOnClick && (
          <Button onClick={ctaOnClick} className="w-full sm:w-auto" size="sm">
            {ctaLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
