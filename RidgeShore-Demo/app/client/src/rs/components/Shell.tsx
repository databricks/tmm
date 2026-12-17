import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { LineChart, Activity } from 'lucide-react';

const apps = [
  { to: '/platform', label: 'Real-time Events', who: 'Platform & Data', icon: Activity },
  { to: '/revenue', label: 'Revenue Command Center', who: 'Commercial', icon: LineChart },
];

/** Brand mark: a ridge over a shoreline. */
function Mark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 44" className={className} aria-hidden>
      <path d="M3 34 L19 12 L27 22 L38 5 L61 34 Z" fill="var(--color-fog)" />
      <path d="M38 5 L44 13 L40 12 L36 16 L33 12 Z" fill="var(--color-paper)" opacity="0.9" />
      <path d="M3 39 Q 10 36 17 39 T 31 39 T 45 39 T 61 39" fill="none" stroke="var(--color-lichen)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Faint ridge silhouette that sits behind the banner, right-aligned. */
function BannerRidge() {
  return (
    <svg viewBox="0 0 600 96" preserveAspectRatio="none" className="absolute right-0 bottom-0 h-full w-[60%] pointer-events-none" aria-hidden>
      <path d="M0 96 L0 70 C 60 62, 90 40, 140 46 C 190 52, 210 18, 262 22 C 312 26, 330 58, 380 52 C 430 46, 455 12, 505 16 C 550 20, 575 48, 600 44 L600 96 Z"
        fill="var(--color-ink-2)" opacity="0.55" />
      <path d="M0 96 L0 82 C 80 76, 120 64, 190 70 C 260 76, 300 58, 360 62 C 430 66, 480 50, 540 56 C 570 59, 590 62, 600 60 L600 96 Z"
        fill="var(--color-tide)" opacity="0.18" />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const current = apps.find((a) => pathname.startsWith(a.to));
  return (
    <div className="rs-root min-h-screen flex flex-col">
      <header className="relative overflow-hidden bg-ink text-fog border-b-4 border-lichen">
        <BannerRidge />
        <div className="relative flex items-center gap-5 px-6 md:px-9 py-5">
          <Mark className="w-16 h-auto shrink-0" />
          <div className="leading-none">
            <div className="text-[30px] md:text-[34px] font-semibold tracking-tight text-paper">Ridge &amp; Shore Stays</div>
            <div className="mt-2 text-sm text-fog/70">Mountain, coast and city stays in 42 destinations</div>
          </div>
          {current && (
            <div className="ml-auto hidden md:block text-right leading-tight">
              <div className="text-[15px] font-medium text-paper">{current.label}</div>
              <div className="text-xs text-fog/60">{current.who} domain</div>
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 md:grid md:grid-cols-[248px_1fr]">
        <aside className="bg-ink text-fog flex md:flex-col md:min-h-full">
          <nav className="flex md:flex-col gap-1 px-3 py-3 md:pt-5 overflow-x-auto" aria-label="Apps">
            {apps.map(({ to, label, who, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-start gap-3 rounded-md px-3 py-2.5 transition-colors ${isActive ? 'bg-ink-2 text-paper' : 'text-fog/75 hover:bg-ink-2/60'}`
                }
              >
                <Icon size={18} className="mt-0.5 shrink-0" />
                <span className="leading-tight">
                  <span className="block text-[14px] font-medium whitespace-nowrap">{label}</span>
                  <span className="block text-xs text-fog/55">{who}</span>
                </span>
              </NavLink>
            ))}
          </nav>
          <p className="hidden md:block mt-auto px-5 py-5 text-xs text-fog/50 leading-relaxed">
            Ridge &amp; Shore Stays is fictional. The data is the simulated Databricks sample, copied into Unity Catalog.
            <br />Databricks App, deployed as a bundle.
          </p>
        </aside>
        <main className="px-5 py-6 md:px-9 md:py-8 max-w-[1320px] w-full">{children}</main>
      </div>
    </div>
  );
}
