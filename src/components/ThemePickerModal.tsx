import { Check, Palette, X } from 'lucide-react';
import { APP_THEMES } from '../data/themes';
import { AppThemeId } from '../types/rekap';

interface ThemePickerModalProps {
  isOpen: boolean;
  activeTheme: AppThemeId;
  onSelectTheme: (theme: AppThemeId) => void;
  onClose: () => void;
}

export function ThemePickerModal({
  isOpen,
  activeTheme,
  onSelectTheme,
  onClose,
}: ThemePickerModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Tema Tampilan Aplikasi
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Pilih suasana warna ruang kerja. Perubahan diterapkan seketika dan tersimpan otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pilihan tema"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {APP_THEMES.map((theme) => {
            const selected = theme.id === activeTheme;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                className={`group flex flex-col gap-3 rounded-xl border p-4 text-left transition-all ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {/* Mini preview mockup */}
                <div
                  className="w-full rounded-lg border p-2.5 transition-transform"
                  style={{
                    backgroundColor: theme.swatches.canvas,
                    borderColor: theme.isDark ? '#243045' : '#e2e8f0',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="h-2.5 w-14 rounded-sm"
                      style={{ backgroundColor: theme.swatches.ink, opacity: 0.85 }}
                    />
                    <div
                      className="h-3.5 w-10 rounded"
                      style={{ backgroundColor: theme.swatches.accent }}
                    />
                  </div>
                  <div
                    className="mt-2 rounded border p-2"
                    style={{
                      backgroundColor: theme.swatches.surface,
                      borderColor: theme.isDark ? '#243045' : '#e2e8f0',
                    }}
                  >
                    <div
                      className="h-2 w-10 rounded-sm"
                      style={{ backgroundColor: theme.swatches.ink, opacity: 0.3 }}
                    />
                    <div
                      className="mt-1.5 h-3 w-20 rounded-sm"
                      style={{ backgroundColor: theme.swatches.ink, opacity: 0.9 }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {theme.name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {theme.subtitle}
                    </div>
                  </div>
                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-strong)] bg-transparent'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" />}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Palette className="h-3.5 w-3.5" />
            <span>Dokumen PDF tetap bersih di atas kertas putih A4.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--cta-primary)] px-4 py-2 text-sm font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)] transition-colors whitespace-nowrap"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
