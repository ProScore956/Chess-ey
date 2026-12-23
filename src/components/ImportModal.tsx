import { useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { parsePgnOrFen, type ParsedImportResult } from '../utils/chessHelpers';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (result: ParsedImportResult, startReview: boolean) => void;
}

const SAMPLE_PGN = `[Event "Classic Greek Gift Sample"]
[White "Attacker"]
[Black "Defender"]

1. e4 e6 2. d4 d5 3. Nc3 Nf6 4. e5 Nfd7 5. Nf3 c5 6. dxc5 Nc6 7. Bd3 Bxc5 8. O-O O-O 9. Bxh7+ Kxh7 10. Ng5+ Kg8 11. Qh5`;

const SAMPLE_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

export function ImportModal({ open, onClose, onImport }: ImportModalProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = text.trim();
  const detectedLabel = !trimmed
    ? null
    : !trimmed.includes('\n') &&
        trimmed.split('/').length === 8 &&
        !trimmed.includes('[') &&
        !trimmed.includes('1.')
      ? 'Detected FEN position'
      : 'Detected PGN game';

  const handleSubmit = (startReview: boolean) => {
    try {
      const parsed = parsePgnOrFen(text);
      setError(null);
      setText('');
      onImport(parsed, startReview);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid PGN or FEN input.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setText(content);
      setError(null);
    } catch {
      setError('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[rgba(28,26,23,0.5)] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div
        className="w-full max-w-[560px] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--color-hairline)] flex items-center justify-between gap-4">
          <h2
            id="import-modal-title"
            className="font-display text-xl font-semibold text-[var(--color-ink)]"
          >
            Import PGN or FEN
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)]">
            <span>Paste a game PGN from Chess.com/Lichess or any FEN string.</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .pgn</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pgn,.txt"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </div>

          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            placeholder={'1. e4 e5 2. Nf3 Nc6 3. Bb5 a6...\n\nor paste a FEN like:\nrnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'}
            rows={7}
            spellCheck={false}
            className="w-full p-3.5 font-mono text-xs sm:text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-md text-[var(--color-ink)] placeholder:text-[var(--color-ink-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 text-[var(--color-ink-muted)]">
              <button
                type="button"
                onClick={() => {
                  setText(SAMPLE_PGN);
                  setError(null);
                }}
                className="underline decoration-[rgba(28,26,23,0.25)] hover:text-[var(--color-ink)] transition-colors"
              >
                Sample PGN
              </button>
              <button
                type="button"
                onClick={() => {
                  setText(SAMPLE_FEN);
                  setError(null);
                }}
                className="underline decoration-[rgba(28,26,23,0.25)] hover:text-[var(--color-ink)] transition-colors"
              >
                Sample FEN
              </button>
            </div>
            {detectedLabel && (
              <span className="font-medium text-[var(--color-accent)]">{detectedLabel}</span>
            )}
          </div>

          {error && (
            <p className="text-sm text-[var(--color-danger)] font-medium">{error}</p>
          )}
        </div>

        <div className="px-6 py-4 bg-[var(--color-canvas)] border-t border-[var(--color-hairline)] flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            disabled={!trimmed}
            className="px-4 py-2 text-sm font-medium text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:bg-[var(--color-surface-muted)] rounded-md disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            Load on Board
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(true)}
            disabled={!trimmed}
            className="px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            Load &amp; Review
          </button>
        </div>
      </div>
    </div>
  );
}
