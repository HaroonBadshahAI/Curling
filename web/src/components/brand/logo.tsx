import Link from "next/link";

export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#FF6A1A" />
      <rect x="7" y="10" width="11" height="4" rx="2" fill="#fff" />
      <rect x="7" y="18" width="18" height="4" rx="2" fill="#fff" opacity="0.55" />
      <rect x="20" y="10" width="5" height="4" rx="2" fill="#fff" opacity="0.55" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="focus-ring flex items-center gap-2 rounded-lg" aria-label="Cueline home">
      <LogoMark />
      <span className="font-display text-[17px] font-extrabold tracking-[-0.02em] text-fg">Cueline</span>
    </Link>
  );
}
