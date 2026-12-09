import clsx from 'clsx'
import type { ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'wood'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-gold text-page shadow-[0_3px_0_#b8913f] hover:brightness-105',
  secondary: 'bg-line-strong text-ink hover:bg-[#35493c]',
  outline: 'border border-line-strong text-ink hover:bg-line',
  ghost: 'text-muted hover:text-ink hover:bg-line',
  wood: 'bg-black/25 text-ink hover:bg-black/35',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'sm' | 'md' | 'lg' | 'icon'
}

export function Button({ variant = 'outline', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-bold whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' && 'h-8 px-3 text-sm',
        size === 'md' && 'h-11 px-5 text-[15px]',
        size === 'lg' && 'h-14 px-6 text-lg',
        size === 'icon' && 'size-11',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    />
  )
}
