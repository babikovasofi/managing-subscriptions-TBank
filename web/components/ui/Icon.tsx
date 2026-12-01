import { ICONS, type IconName } from "./icons.generated";

interface IconProps {
  name: IconName;
  /** Размер в px. CSS-правила контейнера (например `.tab svg`) имеют приоритет. */
  size?: number;
  strokeWidth?: number;
  className?: string;
  title?: string;
}

/**
 * Иконка из открытого набора Taiga UI (@taiga-ui/icons, Т-Банк).
 */
export function Icon({ name, size = 24, strokeWidth = 2, className, title }: IconProps) {
  const icon = ICONS[name];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      // Статичная разметка из сгенерированного файла, пользовательских данных здесь нет.
      dangerouslySetInnerHTML={{ __html: icon.body }}
    />
  );
}
