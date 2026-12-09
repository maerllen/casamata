interface CasamataLogoProps {
  compact?: boolean;
  className?: string;
}

const OFFICIAL_LOGO_CUTOUT =
  '/assets/aistudio/casamata_logo_cutout_edited_316eff25.png';

export function CasamataLogo({ compact = false, className = '' }: CasamataLogoProps) {
  if (!compact) {
    return (
      <div className={`inline-flex items-center select-none ${className}`}>
        <img
          src={OFFICIAL_LOGO_CUTOUT}
          alt="Logo Oficial Casamata Clube de Tiro e Caça"
          referrerPolicy="no-referrer"
          className="w-36 h-36 sm:w-40 sm:h-40 object-contain drop-shadow-xs -my-4"
        />
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <div className="h-12 w-12 overflow-hidden flex items-center justify-center shrink-0">
        <img
          src={OFFICIAL_LOGO_CUTOUT}
          alt="Logo Casamata Clube de Tiro e Caça"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain scale-[1.45] drop-shadow-xs"
        />
      </div>
      <span className="font-display font-extrabold tracking-wider text-xl sm:text-2xl uppercase leading-none whitespace-nowrap">
        Casamata
      </span>
    </div>
  );
}
