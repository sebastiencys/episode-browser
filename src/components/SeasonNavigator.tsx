import { ArrowUp } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

export interface SeasonNavItem {
  season: number;
  label: string;
  fullLabel: string;
  count: number;
  unitLabel: string;
  diffCount: number;
  isCollapsed?: boolean;
}

interface SeasonNavigatorProps {
  items: SeasonNavItem[];
}

export function SeasonNavigator({ items }: SeasonNavigatorProps) {
  const [activeSeason, setActiveSeason] = useState<number | null>(
    items.length > 0 ? items[0].season : null
  );
  const [tooltip, setTooltip] = useState<{ item: SeasonNavItem; top: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const navRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const pendingDragRef = useRef<{ pointerId: number; startY: number } | null>(null);
  const isDraggingRef = useRef(false);
  const lastScrubbedSeasonRef = useRef<number | null>(null);

  const seasonNumbers = useMemo(() => items.map(item => item.season), [items]);

  const showTooltipForItem = useCallback((item: SeasonNavItem) => {
    const nav = navRef.current;
    const btn = buttonRefs.current.get(item.season);
    if (!nav || !btn) {
      setTooltip(null);
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    setTooltip({
      item,
      top: btnRect.top + btnRect.height / 2 - navRect.top,
    });
  }, []);

  const scrollToSeason = useCallback((season: number, behavior: ScrollBehavior = 'smooth') => {
    const target = document.querySelector(`[data-season-section="${season}"]`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior, block: 'start' });
      setActiveSeason(season);
    }
  }, []);

  const updateActiveSeasonFromScroll = useCallback(() => {
    if (seasonNumbers.length === 0) return;
    const rawOffset = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue('--sticky-header-offset');
    const parsedOffset = Number.parseFloat(rawOffset);
    const threshold = Number.isFinite(parsedOffset) ? parsedOffset + 24 : 220;
    let current = seasonNumbers[0];
    for (const season of seasonNumbers) {
      const el = document.querySelector(`[data-season-section="${season}"]`);
      if (!el) continue;
      const top = el.getBoundingClientRect().top;
      if (top <= threshold) {
        current = season;
      } else {
        break;
      }
    }
    setActiveSeason(current);
  }, [seasonNumbers]);

  useEffect(() => {
    if (items.length < 2) return;
    let rafId: number | null = null;

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateActiveSeasonFromScroll();
      });
    };

    scheduleUpdate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [items.length, updateActiveSeasonFromScroll]);

  // Keep the active button visible inside the rail when a show has many seasons
  useEffect(() => {
    if (activeSeason === null) return;
    const btn = buttonRefs.current.get(activeSeason);
    if (btn && trackRef.current) {
      const containerRect = trackRef.current.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      if (btnRect.top < containerRect.top || btnRect.bottom > containerRect.bottom) {
        btn.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [activeSeason]);

  const findItemAtClientY = useCallback(
    (clientY: number): SeasonNavItem | null => {
      if (items.length === 0) return null;
      let closestItem: SeasonNavItem | null = null;
      let closestDist = Number.POSITIVE_INFINITY;
      for (const item of items) {
        const btn = buttonRefs.current.get(item.season);
        if (!btn) continue;
        const rect = btn.getBoundingClientRect();
        if (clientY >= rect.top && clientY <= rect.bottom) {
          return item;
        }
        const center = rect.top + rect.height / 2;
        const dist = Math.abs(clientY - center);
        if (dist < closestDist) {
          closestDist = dist;
          closestItem = item;
        }
      }
      return closestItem;
    },
    [items]
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    pendingDragRef.current = { pointerId: e.pointerId, startY: e.clientY };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) {
      const pending = pendingDragRef.current;
      if (!pending || pending.pointerId !== e.pointerId) return;
      if (Math.abs(e.clientY - pending.startY) < 4) return;
      isDraggingRef.current = true;
      setIsDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const targetItem = findItemAtClientY(e.clientY);
    if (targetItem && targetItem.season !== lastScrubbedSeasonRef.current) {
      lastScrubbedSeasonRef.current = targetItem.season;
      showTooltipForItem(targetItem);
      scrollToSeason(targetItem.season, 'auto');
    }
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    pendingDragRef.current = null;
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    lastScrubbedSeasonRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  if (items.length < 2) return null;

  const activeIndex =
    activeSeason !== null ? Math.max(0, items.findIndex(i => i.season === activeSeason)) : 0;
  const progressPercent =
    items.length > 1 ? Math.round((activeIndex / (items.length - 1)) * 100) : 0;

  return (
    <nav
      ref={navRef}
      aria-label="Navigation rapide par saison"
      className="hidden lg:flex fixed right-2.5 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-1 rounded-xl border border-[#272732] bg-[#141418]/90 backdrop-blur-md py-1.5 px-1 shadow-lg shadow-black/45 select-none"
    >
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Remonter en haut de la page"
        title="Haut de page"
        className="flex h-6 w-8 items-center justify-center rounded-md text-[#8e90a6] hover:bg-[#1e1e26] hover:text-[#66d9f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01b4e4]/70 transition-colors cursor-pointer"
      >
        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      <div className="w-5 h-px bg-[#272732]" aria-hidden="true" />

      <div className="relative flex items-stretch gap-1">
        <div
          className="relative w-1 rounded-full bg-[#22222c] my-1 overflow-hidden shrink-0"
          aria-hidden="true"
        >
          <div
            className="absolute left-0 right-0 h-5 -translate-y-1/2 rounded-full bg-[#01b4e4] transition-[top] duration-150"
            style={{ top: `${progressPercent}%` }}
          />
        </div>

        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => {
            if (!isDraggingRef.current) setTooltip(null);
          }}
          className={`flex flex-col gap-0.5 max-h-[65vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-pointer'
          }`}
        >
          {items.map(item => {
            const isActive = activeSeason === item.season;

            return (
              <button
                key={item.season}
                ref={el => {
                  if (el) buttonRefs.current.set(item.season, el);
                  else buttonRefs.current.delete(item.season);
                }}
                type="button"
                onClick={() => scrollToSeason(item.season, 'smooth')}
                onMouseEnter={() => showTooltipForItem(item)}
                onFocus={() => showTooltipForItem(item)}
                onBlur={() =>
                  setTooltip(cur => (cur?.item.season === item.season ? null : cur))
                }
                aria-label={`Aller à ${item.fullLabel}`}
                aria-current={isActive ? 'true' : undefined}
                className={`relative flex h-6 w-8 items-center justify-center rounded-md text-[10px] font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01b4e4]/70 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#01b4e4]/18 text-[#66d9f7]'
                    : 'text-[#9ca0b5] hover:bg-[#1e1e26] hover:text-[#f3f4f8]'
                }`}
              >
                {item.label}
                {item.diffCount > 0 && (
                  <span
                    className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-amber-400"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {tooltip && (
        <div
          role="tooltip"
          style={{ top: `${tooltip.top}px` }}
          className="pointer-events-none absolute right-[calc(100%+8px)] z-40 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[#2c2c38] bg-[#16161d]/95 px-2.5 py-1.5 text-[11px] text-[#e6e7ef] shadow-xl shadow-black/50 backdrop-blur-sm"
        >
          <span className="font-semibold text-[#90cea1]">{tooltip.item.fullLabel}</span>
          <span className="text-[#8e90a6]">
            {' '}
            · {tooltip.item.count} {tooltip.item.unitLabel}
            {tooltip.item.count > 1 ? 's' : ''}
          </span>
          {tooltip.item.diffCount > 0 && (
            <span className="text-amber-300">
              {' '}
              · {tooltip.item.diffCount} écart{tooltip.item.diffCount > 1 ? 's' : ''}
            </span>
          )}
          {tooltip.item.isCollapsed && (
            <span className="text-[#6d7088]"> · Repliée</span>
          )}
        </div>
      )}
    </nav>
  );
}
