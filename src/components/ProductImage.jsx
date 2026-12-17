import { useState } from 'react'
import { getProductImage } from '../lib/menuImages'

export default function ProductImage({
  product,
  className = '',
  fallbackClassName = '',
}) {
  const src = getProductImage(product)
  const [failedSrc, setFailedSrc] = useState(null)

  if (src && failedSrc !== src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(src)}
        className={className}
      />
    )
  }

  const label = product?.name ?? product?.productName ?? ''
  const initial = label.trim().charAt(0).toUpperCase()

  return (
    <div
      aria-hidden="true"
      className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-amber-100/80 to-stone-200/80 text-stone-500 ${fallbackClassName}`}
    >
      {initial ? (
        <span className="text-lg font-bold tracking-wide text-stone-600/80">
          {initial}
        </span>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 3v18m9-9H3m14.364-6.364-12.728 12.728m12.728 0L5.636 5.636"
          />
        </svg>
      )}
    </div>
  )
}
