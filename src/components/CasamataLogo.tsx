interface CasamataLogoProps {
  compact?: boolean;
  className?: string;
}

const OFFICIAL_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-12-09_at_11.34.57_d653a618.jpeg';

export function CasamataLogo({ compact = false, className = '' }: CasamataLogoProps) {
  if (!compact) {
    return (
      <div className={`inline-flex items-center gap-3.5 select-none ${className}`}>
        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden border border-white/15 bg-[#1C1F2A] shadow-md shrink-0">
          <img
            src={OFFICIAL_LOGO_SRC}
            alt="Logo Oficial Casamata Clube de Tiro e Caça"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="w-11 h-11 rounded-lg overflow-hidden border border-white/25 bg-[#1C1F2A] shadow-sm shrink-0">
        <img
          src={OFFICIAL_LOGO_SRC}
          alt="Logo Casamata Clube de Tiro e Caça"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
      <span className="font-display font-extrabold tracking-wider text-xl sm:text-2xl uppercase leading-none whitespace-nowrap">
        Casamata
      </span>
    </div>
  );
}
