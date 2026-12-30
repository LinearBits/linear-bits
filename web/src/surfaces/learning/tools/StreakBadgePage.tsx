import { useRef, useState } from 'react';
import { CheckIcon, CopyIcon, DownloadIcon } from 'lucide-react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import {
  generateProfileStreakSvg,
  computeMasteryTier,
  type StreakBadgeOptions,
} from '@/lib/badges/profileStreakBadge';
import { appOrigin } from '@/lib/env';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { copyText } from '@/platform/clipboard';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import './streakBadge.css';

const BADGE_FILE_NAME = 'linearbits-streak.svg';

export function StreakBadgePage() {
  useSeoRoute('streak-badge');
  const [username, setUsername] = useState('developer');
  const [roomsUnlocked, setRoomsUnlocked] = useState(18);
  const [streakDays, setStreakDays] = useState(9);
  const [theme, setTheme] = useState<StreakBadgeOptions['theme']>('dark');
  const [format, setFormat] = useState<'markdown' | 'html'>('markdown');
  const { copied, markCopied, reset } = useCopyFeedback();
  const [failed, setFailed] = useState(false);
  const snippetRef = useRef<HTMLTextAreaElement>(null);
  const request = useRef(0);

  const cleanUsername = username.trim() || 'developer';
  const svgContent = generateProfileStreakSvg({
    username: cleanUsername,
    roomsUnlocked,
    streakDays,
    tier: computeMasteryTier(roomsUnlocked, streakDays),
    theme,
  });

  // No server renders badges, so the card is a file the learner commits next to
  // their README; the link opens this tool, the one page that exists for it.
  const origin = appOrigin();
  const alt = 'Self-reported recall streak (not verified by LinearBits)';
  const snippet =
    format === 'markdown'
      ? `[![${alt}](./${BADGE_FILE_NAME})](${origin}/streak-badge)`
      : `<a href="${origin}/streak-badge"><img src="./${BADGE_FILE_NAME}" alt="${alt}"></a>`;

  const handleDownload = () =>
    downloadBlob(BADGE_FILE_NAME, new Blob([svgContent], { type: 'image/svg+xml' }));

  const clearFeedback = () => {
    request.current += 1;
    reset();
    setFailed(false);
  };

  const handleCopy = async () => {
    clearFeedback();
    const id = request.current;
    const ok = await copyText(snippet);
    if (id !== request.current) return;
    if (ok) {
      markCopied();
      return;
    }
    setFailed(true);
    snippetRef.current?.select();
  };

  return (
    <div className="lb-badge-tool-container" data-testid="streak-badge-page">
      <div className="lb-badge-tool-wrap">
        <header className="lb-badge-tool-header">
          <span className="lb-badge-tool-badge">Self-reported badge</span>
          <h1 className="lb-badge-tool-title">Streak Badge</h1>
          <p className="lb-badge-tool-subtitle">
            Enter your practice stats to make a badge for your GitHub README. The badge says
            “self-reported” because LinearBits does not verify these numbers.
          </p>
        </header>

        <section className="lb-badge-preview-card">
          <div
            className="lb-badge-svg-render"
            data-testid="badge-svg-container"
            role="img"
            aria-label={`Self-reported streak badge for ${cleanUsername}: ${roomsUnlocked} rooms mastered, ${streakDays} day streak`}
            dangerouslySetInnerHTML={{ __html: svgContent }}
          />

          <div
            className="lb-badge-controls-grid"
            role="group"
            aria-label="Badge settings"
            onChange={clearFeedback}
          >
            <div className="lb-badge-field">
              <label htmlFor="badge-username" className="lb-badge-label">
                GitHub Handle
              </label>
              <input
                id="badge-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="lb-badge-input"
                placeholder="your-username"
              />
            </div>

            <div className="lb-badge-field">
              <label htmlFor="badge-rooms" className="lb-badge-label">
                Rooms Mastered
              </label>
              <input
                id="badge-rooms"
                type="number"
                min="0"
                max="150"
                value={roomsUnlocked}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setRoomsUnlocked(
                    Number.isFinite(n) ? Math.max(0, Math.min(150, Math.trunc(n))) : 0,
                  );
                }}
                className="lb-badge-input"
              />
            </div>

            <div className="lb-badge-field">
              <label htmlFor="badge-streak" className="lb-badge-label">
                Daily Recall Streak
              </label>
              <input
                id="badge-streak"
                type="number"
                min="0"
                max="365"
                value={streakDays}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setStreakDays(Number.isFinite(n) ? Math.max(0, Math.min(365, Math.trunc(n))) : 0);
                }}
                className="lb-badge-input"
              />
            </div>

            <div className="lb-badge-field">
              <label htmlFor="badge-theme" className="lb-badge-label">
                Card Theme
              </label>
              <select
                id="badge-theme"
                value={theme}
                onChange={(e) => setTheme(e.target.value as StreakBadgeOptions['theme'])}
                className="lb-badge-select"
              >
                <option value="dark">Classic Dark</option>
                <option value="cyber">Cyber Neon</option>
                <option value="gold">Royal Gold</option>
              </select>
            </div>
          </div>

          <div className="lb-badge-copy-section">
            <div className="lb-badge-label">
              Download the card, add {BADGE_FILE_NAME} to your profile repository, then paste this
              into its README.md:
            </div>
            <div className="lb-badge-actions" role="group" aria-label="Embed format">
              {(['markdown', 'html'] as const).map((choice) => (
                <button
                  tabIndex={0}
                  key={choice}
                  type="button"
                  aria-pressed={format === choice}
                  className="lb-badge-btn-secondary"
                  onClick={() => {
                    clearFeedback();
                    setFormat(choice);
                  }}
                >
                  {choice === 'markdown' ? 'Markdown' : 'HTML'}
                </button>
              ))}
            </div>
            <textarea
              ref={snippetRef}
              className="lb-badge-code-box"
              aria-label="Badge embed code"
              data-testid="markdown-code-box"
              readOnly
              rows={3}
              value={snippet}
              onFocus={(event) => event.currentTarget.select()}
            />
            {failed ? (
              <p role="alert" className="lb-badge-label">
                Clipboard unavailable. Copy the selected code manually.
              </p>
            ) : null}
            <div className="lb-badge-actions" role="group" aria-label="Badge actions">
              <button
                tabIndex={0}
                type="button"
                onClick={handleDownload}
                className="lb-badge-btn-primary"
              >
                <DownloadIcon className="size-4 shrink-0" aria-hidden />
                Download SVG
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => void handleCopy()}
                className="lb-badge-btn-secondary"
                aria-label={`Copy ${format} badge`}
                aria-live="polite"
              >
                {copied ? (
                  <CheckIcon className="size-4 shrink-0" aria-hidden />
                ) : (
                  <CopyIcon className="size-4 shrink-0" aria-hidden />
                )}
                {copied ? 'Copied' : format === 'markdown' ? 'Copy README Markdown' : 'Copy HTML'}
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  clearFeedback();
                  setFormat('markdown');
                  setUsername('developer');
                  setRoomsUnlocked(18);
                  setStreakDays(9);
                  setTheme('dark');
                }}
                className="lb-badge-btn-secondary"
              >
                Reset
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
