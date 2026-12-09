import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Upload, X } from 'lucide-react';
import type { ThemeConfig } from '../themes';

export const CLUB_IMAGE_PRESETS: { label: string; url: string }[] = [
  { label: 'Estande Indoor Principal', url: '/src/assets/images/hero_estande_tiro_1796825525225.jpg' },
  { label: 'Instrução / Curso de Tiro', url: '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg' },
  { label: 'Bancada de Armaria', url: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg' },
  { label: 'Lounge & Infraestrutura', url: '/src/assets/images/infra_clube_lounges_1796825524459.jpg' },
  { label: 'Equipamentos & Loja Tática', url: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg' },
  { label: 'Lobo Oficial Casamata', url: '/assets/aistudio/lobo_casamata_cutout_edited_097dc3ac.png' },
];

async function compressImageFile(file: File, maxWidth = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Formato não suportado. Use JPG, PNG ou WEBP.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido ou corrompido.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Falha ao processar imagem no navegador.'));
          return;
        }
        ctx.fillStyle = '#111111';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 1_450_000) {
          const fallbackUrl = canvas.toDataURL('image/jpeg', 0.65);
          if (fallbackUrl.length > 1_450_000) {
            reject(new Error('A imagem ainda ficou muito grande. Tente uma foto menor.'));
            return;
          }
          resolve(fallbackUrl);
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function ImageField({
  label,
  value,
  onChange,
  theme,
  hint,
  optional = false,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  theme: ThemeConfig;
  hint?: string;
  optional?: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isUploadedDataUri = value.startsWith('data:image/');
  const matchingPreset = CLUB_IMAGE_PRESETS.find((p) => p.url === value)?.url || '';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const compressed = await compressImageFile(file);
      onChange(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar imagem.');
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold" style={{ color: theme.textPrimary }}>
          {label}
        </label>
        {hint && (
          <span className="text-[11px]" style={{ color: theme.textMuted }}>
            {hint}
          </span>
        )}
      </div>

      <div
        className="rounded-lg border p-2.5 flex flex-col sm:flex-row gap-3 items-start sm:items-center"
        style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
      >
        {/* Thumbnail */}
        <div
          className="w-24 h-16 rounded-md overflow-hidden border shrink-0 flex items-center justify-center bg-black/20"
          style={{ borderColor: theme.surfaceBorder }}
        >
          {value ? (
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon className="w-5 h-5 opacity-40" />
          )}
        </div>

        <div className="flex-1 min-w-0 w-full space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              <Upload className="w-3.5 h-3.5" />
              {processing ? 'Processando...' : 'Enviar Foto do Dispositivo'}
            </button>

            <select
              value={matchingPreset}
              onChange={(e) => {
                if (e.target.value) {
                  setError(null);
                  onChange(e.target.value);
                }
              }}
              className="px-2.5 py-1.5 text-xs rounded-md border max-w-full"
              style={{
                backgroundColor: theme.surfaceBg,
                borderColor: theme.surfaceBorder,
                color: theme.textPrimary,
              }}
            >
              <option value="">Ou escolher foto do clube...</option>
              {CLUB_IMAGE_PRESETS.map((preset) => (
                <option key={preset.url} value={preset.url}>
                  {preset.label}
                </option>
              ))}
            </select>

            {optional && value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer"
                style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}
              >
                <X className="w-3 h-3" />
                Remover foto
              </button>
            )}
          </div>

          {isUploadedDataUri ? (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs"
              style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.surfaceBg }}
            >
              <span className="truncate font-medium text-emerald-600 dark:text-emerald-400">
                Foto personalizada carregada do dispositivo
              </span>
              <button
                type="button"
                onClick={() => onChange(optional ? '' : CLUB_IMAGE_PRESETS[0].url)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline cursor-pointer shrink-0"
                style={{ color: theme.textMuted }}
              >
                <X className="w-3 h-3" />
                {optional ? 'Remover' : 'Trocar por URL'}
              </button>
            </div>
          ) : (
            <input
              type="text"
              value={value}
              onChange={(e) => {
                setError(null);
                onChange(e.target.value);
              }}
              placeholder="Ou cole o link https://... da foto"
              className="w-full px-2.5 py-1.5 text-xs rounded-md border bg-transparent"
              style={{ borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            />
          )}

          {error && <div className="text-[11px] text-red-500 font-medium">{error}</div>}
        </div>
      </div>
    </div>
  );
}
