import type { CSSProperties } from "react";

export function Skeleton({ width = "100%", height = 14, radius = 6, style }: {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  style?: CSSProperties;
}) {
  return <span className="skeleton" aria-hidden="true" style={{ width, height, borderRadius: radius, ...style }} />;
}

/** Placeholder with the geometry of the home hero: label, 44px sum, meta line. */
export function SkeletonHero() {
  return (
    <section className="hero" aria-hidden="true">
      <Skeleton width={140} height={14} />
      <Skeleton width={220} height={44} radius={10} style={{ margin: "10px 0 12px" }} />
      <Skeleton width={90} height={14} />
    </section>
  );
}

/** Placeholder with the geometry of a `.subs` list: 44px circle and two text lines per row. */
export function SkeletonList({ rows = 5, label = "Загружаем данные" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label}>
      <ul className="subs skeleton-list" aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="sub skeleton-list__row">
            <Skeleton width={44} height={44} radius="50%" />
            <span className="skeleton-list__text">
              <Skeleton width={`${70 - (i % 3) * 12}%`} height={16} />
              <Skeleton width={`${45 - (i % 2) * 10}%`} height={12} />
            </span>
            <Skeleton width={64} height={16} />
          </li>
        ))}
      </ul>
    </div>
  );
}
