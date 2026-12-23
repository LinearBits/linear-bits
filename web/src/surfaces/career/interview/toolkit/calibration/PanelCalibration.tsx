/** Panel calibration card — lives inside the scorecard's side column. */
import { EyeIcon, EyeOffIcon, SendIcon, Trash2Icon, UsersIcon } from 'lucide-react';
import { useToolkitTool } from '../toolkitStore';
import { Btn, ConfirmBtn, PeerAvatar } from '../ui';
import { CALIBRATION_TOOL, calibrationSpread } from './calibrationLogic';

const AGREEMENT_COPY = {
  aligned: 'Panel is aligned',
  close: 'Close — worth a quick debrief',
  split: 'Split — talk before deciding',
} as const;

export function PanelCalibration({
  pct,
  label,
  templateId,
  canSubmit,
}: {
  pct: number;
  label: string;
  templateId: string;
  canSubmit: boolean;
}) {
  const { state, dispatch, room } = useToolkitTool(CALIBRATION_TOOL);
  const mine = state.entries[room.selfId];
  const entries = Object.entries(state.entries);
  const spread = calibrationSpread(state);
  const visible = state.revealed || room.isHost;
  // Scores that never reached this host (it took the round over unrevealed).
  const withheld = entries.filter(([, entry]) => entry.withheld).length;

  return (
    <section className="tk-card" aria-label="Panel calibration">
      <div className="tk-card-head">
        <h4>
          <UsersIcon size={14} aria-hidden style={{ verticalAlign: '-2px', marginRight: 4 }} />
          Panel calibration
        </h4>
        <span className="tk-label">{entries.length} submitted</span>
      </div>
      {room.solo ? (
        <p className="tk-note">
          Start a session and each interviewer can submit their rollup; the host reveals the spread.
        </p>
      ) : (
        <>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-3)' }}>
            Your detailed scores stay on this device. Submitting shares only your overall score and
            call.
          </p>
          <div className="tk-row">
            <Btn
              variant="primary"
              size="sm"
              disabled={!canSubmit || state.revealed}
              onClick={() => dispatch({ type: 'submit', pct, label, templateId })}
            >
              <SendIcon size={13} /> {mine ? `Update mine (${pct}%)` : `Submit mine (${pct}%)`}
            </Btn>
            {mine && !state.revealed ? (
              <Btn size="sm" variant="ghost" onClick={() => dispatch({ type: 'withdraw' })}>
                Withdraw
              </Btn>
            ) : null}
          </div>
          {room.isHost ? (
            <div className="tk-row">
              <Btn
                size="sm"
                aria-pressed={state.revealed}
                onClick={() => dispatch({ type: 'setRevealed', revealed: !state.revealed })}
              >
                {state.revealed ? <EyeOffIcon size={13} /> : <EyeIcon size={13} />}{' '}
                {state.revealed ? 'Hide from panel' : 'Reveal to panel'}
              </Btn>
              <ConfirmBtn
                size="sm"
                aria-label="Clear calibration"
                confirmLabel="Clear?"
                disabled={entries.length === 0}
                onConfirm={() => dispatch({ type: 'clear' })}
              >
                <Trash2Icon size={13} />
              </ConfirmBtn>
            </div>
          ) : null}
          {visible && withheld > 0 ? (
            <p className="tk-note is-warn" role="status">
              {withheld === 1 ? '1 score was' : `${withheld} scores were`} not passed on when the
              host changed. Ask {withheld === 1 ? 'that interviewer' : 'them'} to submit again
              {state.revealed ? ' (hide the spread first)' : ''}.
            </p>
          ) : null}
          {entries.length > 0 && visible && spread ? (
            <>
              <div className="tk-stats">
                <div className="tk-stat">
                  <span className="tk-stat__value">{spread.avg}%</span>
                  <span className="tk-stat__label">Average</span>
                </div>
                <div className="tk-stat">
                  <span className="tk-stat__value">
                    {spread.min}–{spread.max}
                  </span>
                  <span className="tk-stat__label">Range</span>
                </div>
              </div>
              <p
                className={`tk-note ${spread.agreement === 'split' ? 'is-warn' : ''}`}
                role="status"
              >
                {AGREEMENT_COPY[spread.agreement]}
              </p>
              <ul className="tk-list">
                {entries
                  .sort(
                    (a, b) =>
                      Number(!!a[1].withheld) - Number(!!b[1].withheld) || b[1].pct - a[1].pct,
                  )
                  .map(([peerId, entry]) => (
                    <li key={peerId} className="tk-list-item" style={{ alignItems: 'center' }}>
                      <PeerAvatar peer={{ id: peerId, name: entry.name }} size={22} />
                      <span className="tk-stack" style={{ flex: 1, gap: 3 }}>
                        <span className="tk-row is-between" style={{ fontSize: 12 }}>
                          <strong>{peerId === room.selfId ? 'You' : entry.name}</strong>
                          <span>
                            {entry.withheld
                              ? 'Score not received'
                              : `${entry.pct}% · ${entry.label}`}
                          </span>
                        </span>
                        <span className="tk-bar">
                          <span
                            className="tk-bar__fill"
                            style={{ width: `${entry.withheld ? 0 : entry.pct}%` }}
                          />
                        </span>
                      </span>
                    </li>
                  ))}
              </ul>
            </>
          ) : entries.length > 0 && !visible ? (
            <p className="tk-note">Hidden until the host reveals the spread.</p>
          ) : null}
        </>
      )}
    </section>
  );
}
