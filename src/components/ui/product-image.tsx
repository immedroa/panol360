import React, { useState } from 'react';
import { cn } from '../../lib/utils';
import type { Product } from '../../types/domain';

function TechnicalSchematic({ category, sku }: { category: string; sku: string }) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center bg-[#F1F5F9] p-4 text-[#14283F]">
      <svg
        viewBox="0 0 180 120"
        className="h-24 w-36 text-[#14283F]"
        fill="none"
        aria-hidden="true"
      >
        <rect x="10" y="10" width="160" height="100" rx="4" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3 3" />
        {category.includes('Izaje') ? (
          <>
            <line x1="90" y1="18" x2="90" y2="44" stroke="#14283F" strokeWidth="3" />
            <rect x="64" y="44" width="52" height="28" rx="4" fill="#14283F" />
            <circle cx="90" cy="58" r="7" stroke="#F97316" strokeWidth="2.5" />
            <path d="M90 72 V88 C90 95 99 98 103 92" stroke="#14283F" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : category.includes('Corte') ? (
          <>
            <circle cx="90" cy="60" r="32" stroke="#14283F" strokeWidth="4" />
            <circle cx="90" cy="60" r="22" stroke="#F97316" strokeWidth="2" strokeDasharray="8 4" />
            <circle cx="90" cy="60" r="8" fill="#14283F" />
          </>
        ) : category.includes('Medición') ? (
          <>
            <rect x="46" y="42" width="88" height="36" rx="4" fill="#14283F" />
            <rect x="60" y="51" width="44" height="18" rx="2" fill="#E2E8F0" />
            <line x1="112" y1="60" x2="152" y2="60" stroke="#16A34A" strokeWidth="2" strokeDasharray="4 2" />
            <circle cx="116" cy="60" r="4" fill="#F97316" />
          </>
        ) : category.includes('Soldadura') ? (
          <>
            <path d="M58 32 H122 L128 84 H52 Z" fill="#14283F" />
            <rect x="68" y="46" width="44" height="18" rx="2" fill="#F97316" fillOpacity="0.85" />
            <line x1="62" y1="74" x2="118" y2="74" stroke="#94A3B8" strokeWidth="2" />
          </>
        ) : (
          <>
            <rect x="42" y="46" width="76" height="24" rx="4" fill="#14283F" />
            <rect x="118" y="52" width="24" height="12" rx="2" fill="#F97316" />
            <rect x="56" y="70" width="16" height="24" rx="2" fill="#334155" />
          </>
        )}
      </svg>
      <span className="mt-1 font-mono text-[11px] font-medium tracking-tight text-slate-500">
        {sku}
      </span>
    </div>
  );
}

export function ProductImage({
  product,
  className,
}: {
  product: Pick<Product, 'name' | 'sku' | 'category' | 'imageUrl' | 'imageCropZoom'>;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={cn('relative overflow-hidden bg-[#F1F5F9]', className)}>
      {product.imageUrl && !failed ? (
        <img
          src={product.imageUrl}
          alt={product.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className={cn(
            'h-full w-full object-cover transition-transform duration-200',
            product.imageCropZoom && 'scale-[1.24]'
          )}
        />
      ) : (
        <TechnicalSchematic category={product.category} sku={product.sku} />
      )}
    </div>
  );
}
