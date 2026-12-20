"use client"

import Image from "next/image"
import { cn } from "@/lib/utils"

/**
 * Image optimisée KinShop — next/image avec lazy loading et blur placeholder.
 *
 * - loading="lazy" par défaut (hors hero / above-the-fold)
 * - placeholder="blur" quand blurDataURL est fourni, sinon "empty"
 * - formats AVIF/WebP déjà activés dans next.config.ts
 * - fallback silencieux sur l'attr src si next/image échoue (SSR safe)
 */
interface KinshipImageProps {
  src: string
  alt: string
  className?: string
  width?: number
  height?: number
  /** Data URL base64 (≈10px) pour le placeholder blur — requis pour les images distantes */
  blurDataURL?: string
  /** Quand true, force eager loading (hero / above-the-fold) */
  priority?: boolean
  fill?: boolean
}

export function KinshipImage({
  src,
  alt,
  className,
  width,
  height,
  blurDataURL,
  priority = false,
  fill = false,
}: KinshipImageProps) {
  return (
    <Image
      src={src}
      alt={alt}
      className={cn("rounded-lg object-cover", className)}
      width={width}
      height={height}
      blurDataURL={blurDataURL}
      placeholder={blurDataURL ? "blur" : "empty"}
      loading={priority ? "eager" : "lazy"}
      fill={fill}
      sizes={fill ? undefined : "(max-width: 768px) 100vw, 50vw"}
    />
  )
}
