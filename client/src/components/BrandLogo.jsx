import { NAME } from '../brand.js';

// The site logo: symbol and name. className sets the symbol's height; nameClass the name's size or visibility.
export default function BrandLogo({ className = 'h-9', nameClass = 'text-[20px]' }) {
  return (
    <span className="brand-logo inline-flex items-center gap-2.5 shrink-0">
      <img src="/brand-logo.png" alt="" width="183" height="160" className={`block w-auto object-contain ${className}`} />
      <span className={`font-semibold leading-none tracking-[-0.02em] text-white ${nameClass}`}>
        {NAME[0]}<span className="text-[#35a7ff]">{NAME[1]}</span>
      </span>
    </span>
  );
}
