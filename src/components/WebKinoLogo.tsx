interface WebKinoLogoProps {
  variant?: 'auto' | 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

export function WebKinoLogo({ variant = 'auto', size = 'md' }: WebKinoLogoProps) {
  const iconSize = size === 'lg' ? 36 : size === 'sm' ? 24 : 30;
  const textClass =
    size === 'lg'
      ? 'text-2xl'
      : size === 'sm'
      ? 'text-base'
      : 'text-xl';

  if (variant === 'dark') {
    return (
      <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
        >
          <rect x="4" y="13" width="32" height="23" rx="8" fill="#F25C05" />
          <path
            d="M13.5 16V11C13.5 7.41015 16.4101 4.5 20 4.5C23.5899 4.5 26.5 7.41015 26.5 11V16"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M12.5 21.5L16.3 30.5L20 22.8L23.7 30.5L27.5 21.5"
            stroke="#231F6B"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className={`${textClass} font-bold tracking-tight leading-none`}>
          <span className="text-white">Web</span>
          <span className="text-[#F25C05]">Kino</span>
        </span>
      </span>
    );
  }

  if (variant === 'light') {
    return (
      <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
        >
          <rect x="4" y="13" width="32" height="23" rx="8" fill="#231F6B" />
          <path
            d="M13.5 16V11C13.5 7.41015 16.4101 4.5 20 4.5C23.5899 4.5 26.5 7.41015 26.5 11V16"
            stroke="#F25C05"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M12.5 21.5L16.3 30.5L20 22.8L23.7 30.5L27.5 21.5"
            stroke="#F25C05"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className={`${textClass} font-bold tracking-tight leading-none`}>
          <span className="text-[#231F6B]">Web</span>
          <span className="text-[#F25C05]">Kino</span>
        </span>
      </span>
    );
  }

  // Auto light/dark variant using CSS dark: classes
  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      {/* Light mode bag mark */}
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="block dark:hidden"
      >
        <rect x="4" y="13" width="32" height="23" rx="8" fill="#231F6B" />
        <path
          d="M13.5 16V11C13.5 7.41015 16.4101 4.5 20 4.5C23.5899 4.5 26.5 7.41015 26.5 11V16"
          stroke="#F25C05"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M12.5 21.5L16.3 30.5L20 22.8L23.7 30.5L27.5 21.5"
          stroke="#F25C05"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {/* Dark mode inverted bag mark matching brand sheet */}
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="hidden dark:block"
      >
        <rect x="4" y="13" width="32" height="23" rx="8" fill="#F25C05" />
        <path
          d="M13.5 16V11C13.5 7.41015 16.4101 4.5 20 4.5C23.5899 4.5 26.5 7.41015 26.5 11V16"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M12.5 21.5L16.3 30.5L20 22.8L23.7 30.5L27.5 21.5"
          stroke="#231F6B"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={`${textClass} font-bold tracking-tight leading-none`}>
        <span className="text-[#231F6B] dark:text-white">Web</span>
        <span className="text-[#F25C05]">Kino</span>
      </span>
    </span>
  );
}
