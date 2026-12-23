import { useState } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import {
  DAILY_POST_AVATAR_PATH,
  DAILY_POST_USERNAME,
  DAILY_RIDDLES,
  buildDiscordWebhookPayload,
  riddlePlace,
  riddleSolvePath,
  type DailyRiddle,
} from '@/lib/integrations/discordWebhook';
import { appOrigin } from '@/lib/env';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import './discordIntegration.css';

function CopyPayload({ json }: { json: string }) {
  const { copied, copy } = useCopyFeedback(2500);
  return (
    <div className="lb-bot-copy">
      <button
        tabIndex={0}
        type="button"
        className="lb-bot-copy-btn"
        onClick={() => void copy(json)}
      >
        Copy Webhook Payload JSON
      </button>
      <span role="status">{copied ? 'Copied JSON to clipboard' : ''}</span>
    </div>
  );
}

export function DiscordIntegrationPage() {
  useSeoRoute('discord-bot');
  const [activeRiddleIndex, setActiveRiddleIndex] = useState(0);

  const riddle: DailyRiddle = DAILY_RIDDLES[activeRiddleIndex] ?? DAILY_RIDDLES[0]!;
  const payload = buildDiscordWebhookPayload(riddle, appOrigin());
  const place = riddlePlace(riddle);
  const jsonString = JSON.stringify(payload, null, 2);

  return (
    <div className="lb-bot-container" data-testid="discord-integration-page">
      <div className="lb-bot-wrap">
        <header className="lb-bot-header">
          <span className="lb-bot-badge">Webhook template</span>
          <h1 className="lb-bot-title">Discord coding riddles</h1>
          <p className="lb-bot-subtitle">
            Choose a riddle for your study group and copy its JSON. Use your own scheduler to send
            it to a Discord channel through a webhook.
          </p>
        </header>

        <div className="lb-bot-picker" role="group" aria-label="Riddle preview">
          <label>
            Preview
            <select
              value={activeRiddleIndex}
              onChange={(event) => setActiveRiddleIndex(Number(event.target.value))}
            >
              {DAILY_RIDDLES.map((entry, index) => (
                <option key={index} value={index}>
                  Day {index + 1} · {riddlePlace(entry).title}
                </option>
              ))}
            </select>
          </label>
          <div className="lb-bot-navigation">
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                setActiveRiddleIndex(
                  (current) => (current + DAILY_RIDDLES.length - 1) % DAILY_RIDDLES.length,
                )
              }
            >
              Previous riddle
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                setActiveRiddleIndex((current) => (current + 1) % DAILY_RIDDLES.length)
              }
            >
              Cycle next day's riddle
            </button>
          </div>
        </div>
        <div className="lb-bot-layout">
          <section className="lb-bot-preview-card" aria-label="Discord message preview">
            <div className="lb-bot-message-header">
              <img
                className="lb-bot-avatar"
                src={DAILY_POST_AVATAR_PATH}
                alt=""
                width={40}
                height={40}
              />
              <div className="lb-bot-meta">
                <span className="lb-bot-name">{DAILY_POST_USERNAME}</span>
                <span className="lb-bot-day" aria-live="polite">
                  Day {activeRiddleIndex + 1} of {DAILY_RIDDLES.length}
                </span>
              </div>
            </div>

            <div className="lb-bot-embed-body" data-testid="discord-embed-preview">
              <h2 className="lb-bot-embed-title">🏛️ {place.title}</h2>
              <p className="lb-bot-embed-desc">
                <em>&ldquo;{riddle.paradoxQuote}&rdquo;</em>
                <br />
                <br />
                <strong>Challenge Question:</strong> {riddle.question}
              </p>

              <details className="lb-bot-embed-field" key={activeRiddleIndex}>
                <summary className="lb-bot-field-title">Hint</summary>
                <div className="lb-bot-field-value">{riddle.hint}</div>
              </details>

              <div className="lb-bot-embed-field">
                <div className="lb-bot-field-title">🧭 In the room</div>
                <div className="lb-bot-field-value">{place.guideLine}</div>
              </div>

              <div style={{ marginTop: '1rem' }}>
                <a
                  href={riddleSolvePath(riddle)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lb-bot-room"
                >
                  {riddle.problemIsLesson ? 'Open the lesson ↗' : 'Open the memory room ↗'}
                </a>
              </div>
            </div>
          </section>

          <section className="lb-bot-setup-card">
            <h2 className="lb-bot-setup-title">Set up your webhook</h2>
            <ol className="lb-bot-steps">
              <li>
                In your Discord server, go to{' '}
                <strong>Server Settings → Integrations → Webhooks</strong>.
              </li>
              <li>
                Choose <strong>New Webhook</strong>, name it <em>{DAILY_POST_USERNAME}</em>, and
                pick your study channel.
              </li>
              <li>Save the webhook URL in your scheduler. Use the JSON below as the post body.</li>
            </ol>

            <details className="lb-bot-payload">
              <summary>Inspect payload JSON</summary>
              <pre className="lb-bot-json-box" tabIndex={0}>
                {jsonString}
              </pre>
            </details>
            <CopyPayload key={activeRiddleIndex} json={jsonString} />
          </section>
        </div>
      </div>
    </div>
  );
}
