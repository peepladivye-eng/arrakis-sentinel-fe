import { iconRegistry, type IconName } from '../../icons/registry';

export type IconButtonVariant = 'ghost' | 'surface' | 'accent';
export type IconButtonSize = 'sm' | 'md';

export interface IconButtonProps {
  icon: IconName;
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

const variantClasses: Record<IconButtonVariant, string> = {
  ghost: 'border-transparent bg-transparent text-text-dim hover:bg-surface-2 hover:text-text',
  surface: 'border-line bg-surface-2 text-text hover:border-text-dim',
  accent: 'border-spice/60 bg-spice/20 text-spice hover:bg-spice/30',
};

const sizeClasses: Record<IconButtonSize, string> = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
};

export function IconButton({
  icon,
  label,
  variant = 'surface',
  size = 'md',
  active = false,
  disabled = false,
  onClick,
  className = '',
}: IconButtonProps) {
  const iconDef = iconRegistry[icon];
  const activeClass = active ? 'ring-1 ring-spice text-spice border-spice/60' : '';

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center rounded border transition-colors duration-fast ease-out disabled:cursor-not-allowed disabled:opacity-40 ${variantClasses[variant]} ${sizeClasses[size]} ${activeClass} ${className}`.trim()}
    >
      <svg
        aria-hidden="true"
        viewBox={iconDef.viewBox}
        className="h-4 w-4 fill-none stroke-current"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {iconDef.paths.map((d, idx) => (
          <path key={idx} d={d} />
        ))}
      </svg>
    </button>
  );
}
