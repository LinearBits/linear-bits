import { incidentWithheld } from '@/lib/utils/incidentPlaybooks';
import type { TechSkillDef } from '@/content/techSkills.data';
import type { TechStudyPackItem } from '@/platform/api/techPrepApi';

const WITHHELD_ANSWER = 'The root cause and mitigation are part of Pro.';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The questions to print: the whole topic's, or the ones added one at a time. */
function packedQuestions(
  skill: TechSkillDef,
  items: readonly TechStudyPackItem[],
  includeWhole: boolean,
): { readonly prompt: string; readonly notes?: string | undefined }[] {
  const angles = skill.interviewAngles ?? [];
  if (includeWhole) return [...angles];
  const ids = new Set(items.map((item) => item.id));
  const labels = new Set(items.map((item) => item.label));
  return [
    ...angles.filter((angle) => labels.has(angle.prompt)),
    ...(skill.interviewQuestions ?? [])
      .filter((question) => ids.has(`interview:${skill.id}:${question.id}`))
      .map((question) => ({ prompt: question.question, notes: question.deepAnswer })),
  ];
}

export function buildTechStudyPackMarkdown(
  items: readonly TechStudyPackItem[],
  skillById: ReadonlyMap<string, TechSkillDef>,
): string {
  const grouped = new Map<string, TechStudyPackItem[]>();
  for (const item of items) {
    const list = grouped.get(item.skillId) ?? [];
    list.push(item);
    grouped.set(item.skillId, list);
  }
  const bodyLines: string[] = [];
  let matchedItems = 0;
  for (const [skillId, group] of grouped) {
    const skill = skillById.get(skillId);
    if (!skill) continue;
    matchedItems += group.length;
    bodyLines.push(`## ${skill.name}`);
    bodyLines.push(skill.summary);
    bodyLines.push('');
    const includeWhole = group.some((g) => g.kind === 'skill');
    if (includeWhole) {
      if (skill.whenToUse?.length) {
        bodyLines.push('### When to use');
        skill.whenToUse.forEach((w) => bodyLines.push(`- ${w}`));
        bodyLines.push('');
      }
      if (skill.whenNot?.length) {
        bodyLines.push('### When not to use');
        skill.whenNot.forEach((w) => bodyLines.push(`- ${w}`));
        bodyLines.push('');
      }
      if (skill.reviewPoints?.length) {
        bodyLines.push('### Points to remember');
        skill.reviewPoints.forEach((rp) =>
          bodyLines.push(`- **${rp.point}**${rp.detail ? ` — ${rp.detail}` : ''}`),
        );
        bodyLines.push('');
      }
      if (skill.pitfalls?.length) {
        bodyLines.push('### Common pitfalls');
        skill.pitfalls.forEach((p) =>
          bodyLines.push(`- **${p.title}**${p.detail ? ` — ${p.detail}` : ''}`),
        );
        bodyLines.push('');
      }
      if (skill.cheatSheet?.length) {
        bodyLines.push('### Cheat sheet');
        skill.cheatSheet.forEach((c) => bodyLines.push(`- **${c.term}**: ${c.meaning}`));
        bodyLines.push('');
      }
    }
    const interviewItems = group.filter((g) => g.kind === 'interview');
    if (interviewItems.length > 0 || includeWhole) {
      const prompts = packedQuestions(skill, interviewItems, includeWhole);
      if (prompts.length) {
        bodyLines.push('### Interview questions');
        prompts.forEach((q) => {
          bodyLines.push(`- **Q:** ${q.prompt}`);
          if (q.notes) bodyLines.push(`  - *Guidance:* ${q.notes}`);
        });
        bodyLines.push('');
      }
    }
    const incidentItems = group.filter((g) => g.kind === 'incident');
    if (incidentItems.length > 0 || includeWhole) {
      const playbooks = includeWhole
        ? (skill.incidentPlaybooks ?? [])
        : (skill.incidentPlaybooks ?? []).filter((p) =>
            incidentItems.some((i) => i.label === p.symptom),
          );
      if (playbooks.length) {
        bodyLines.push('### Production incident playbooks');
        playbooks.forEach((p) => {
          bodyLines.push(`- **Symptom:** ${p.symptom}`);
          if (incidentWithheld(p)) {
            bodyLines.push(`  - ${WITHHELD_ANSWER}`);
            return;
          }
          bodyLines.push(`  - *Root cause:* ${p.rootCause}`);
          bodyLines.push(`  - *Mitigation:* ${p.mitigation}`);
        });
        bodyLines.push('');
      }
    }
  }
  const lines: string[] = [
    '# LinearBits Tech Study Pack',
    '',
    `Curated items: ${matchedItems}`,
    '',
    ...bodyLines,
  ];
  return lines.join('\n').trim() + '\n';
}

export function buildTechStudyPackPrintHtml(
  items: readonly TechStudyPackItem[],
  skillById: ReadonlyMap<string, TechSkillDef>,
): string {
  const grouped = new Map<string, TechStudyPackItem[]>();
  for (const item of items) {
    const list = grouped.get(item.skillId) ?? [];
    list.push(item);
    grouped.set(item.skillId, list);
  }
  const sections: string[] = [];
  let matchedItems = 0;
  for (const [skillId, group] of grouped) {
    const skill = skillById.get(skillId);
    if (!skill) continue;
    matchedItems += group.length;
    const includeWhole = group.some((g) => g.kind === 'skill');
    const blocks: string[] = [
      `<section class="topic"><h2>${escapeHtml(skill.name)}</h2><p class="summary">${escapeHtml(skill.summary)}</p>`,
    ];
    if (includeWhole && (skill.whenToUse?.length || skill.whenNot?.length)) {
      blocks.push('<div class="two-col">');
      if (skill.whenToUse?.length) {
        blocks.push(
          `<div><h3>When to use</h3><ul>${skill.whenToUse
            .map((w) => `<li>${escapeHtml(w)}</li>`)
            .join('')}</ul></div>`,
        );
      }
      if (skill.whenNot?.length) {
        blocks.push(
          `<div><h3>When not to use</h3><ul>${skill.whenNot
            .map((w) => `<li>${escapeHtml(w)}</li>`)
            .join('')}</ul></div>`,
        );
      }
      blocks.push('</div>');
    }
    if (includeWhole && skill.reviewPoints?.length) {
      blocks.push(
        `<h3>Points to remember</h3><ul>${skill.reviewPoints
          .map(
            (rp) =>
              `<li><strong>${escapeHtml(rp.point)}</strong>${
                rp.detail ? ` — ${escapeHtml(rp.detail)}` : ''
              }</li>`,
          )
          .join('')}</ul>`,
      );
    }
    if (includeWhole && skill.pitfalls?.length) {
      blocks.push(
        `<h3>Common pitfalls</h3><ul>${skill.pitfalls
          .map(
            (p) =>
              `<li><strong>${escapeHtml(p.title)}</strong>${
                p.detail ? ` — ${escapeHtml(p.detail)}` : ''
              }</li>`,
          )
          .join('')}</ul>`,
      );
    }
    if (includeWhole && skill.cheatSheet?.length) {
      blocks.push(
        `<h3>Cheat sheet</h3><dl class="sheet-dl">${skill.cheatSheet
          .map((c) => `<div><dt>${escapeHtml(c.term)}</dt><dd>${escapeHtml(c.meaning)}</dd></div>`)
          .join('')}</dl>`,
      );
    }
    const interviewItems = group.filter((g) => g.kind === 'interview');
    const prompts = packedQuestions(skill, interviewItems, includeWhole);
    if (prompts.length) {
      blocks.push(
        `<h3>Interview Q&amp;A</h3><ol class="qa-list">${prompts
          .map(
            (q) =>
              `<li><strong>${escapeHtml(q.prompt)}</strong>${
                q.notes ? `<p>${escapeHtml(q.notes)}</p>` : ''
              }</li>`,
          )
          .join('')}</ol>`,
      );
    }
    const incidentItems = group.filter((g) => g.kind === 'incident');
    const playbooks = includeWhole
      ? (skill.incidentPlaybooks ?? [])
      : (skill.incidentPlaybooks ?? []).filter((p) =>
          incidentItems.some((i) => i.label === p.symptom),
        );
    if (playbooks.length) {
      blocks.push(
        `<h3>Incident playbooks</h3><ul class="inc-list">${playbooks
          .map((p) =>
            incidentWithheld(p)
              ? `<li><strong>${escapeHtml(p.symptom)}</strong><br/>${WITHHELD_ANSWER}</li>`
              : `<li><strong>${escapeHtml(p.symptom)}</strong><br/><em>Cause:</em> ${escapeHtml(
                  p.rootCause,
                )}<br/><em>Mitigation:</em> ${escapeHtml(p.mitigation)}</li>`,
          )
          .join('')}</ul>`,
      );
    }
    blocks.push('</section>');
    sections.push(blocks.join(''));
  }

  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>LinearBits Tech Study Pack</title><style>
    :root { color-scheme: light; }
    body { margin: 0; background: #eef2f7; color: #1a2332; font: 14px/1.55 "Segoe UI", system-ui, sans-serif; }
    .sheet { width: min(8.5in, calc(100% - 32px)); margin: 24px auto; padding: 36px 44px 44px; background: #fff; border: 1px solid #e2e8f0; border-top: 3px solid #06734d; border-radius: 8px; box-shadow: 0 8px 24px rgba(15, 23, 42, .06); }
    .eyebrow { margin: 0; color: #5c6b82; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    h1 { margin: 8px 0 4px; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 28px; }
    .meta { margin: 0 0 20px; color: #475569; font-size: 13px; }
    .topic { margin-top: 22px; padding-top: 16px; border-top: 1.5px solid #cbd5e1; break-inside: avoid; }
    .topic h2 { margin: 0 0 4px; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 21px; color: #0f172a; }
    .topic h3 { margin: 12px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #334155; }
    .summary { margin: 0 0 10px; color: #334155; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    ul, ol { margin: 4px 0 8px; padding-left: 18px; }
    li { margin-bottom: 4px; }
    .sheet-dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; margin: 6px 0; }
    .sheet-dl dt { font-weight: 700; font-family: ui-monospace, monospace; font-size: 12px; }
    .sheet-dl dd { margin: 2px 0 0; color: #334155; font-size: 13px; }
    .qa-list p { margin: 3px 0 6px; color: #334155; }
    .print-bar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 12px; }
    .print-bar button { padding: 6px 12px; border: 1px solid #cbd5e1; border-radius: 6px; background: #2436b0; color: #fff; font-weight: 600; cursor: pointer; }
    @media print { body { background: #fff; } .sheet { width: auto; margin: 0; box-shadow: none; padding: 12px 16px; } .print-bar { display: none; } }
  </style></head><body id="linear-print-root"><main class="sheet">
    <div class="print-bar"><button type="button" onclick="window.print()">Print / Save PDF</button></div>
    <p class="eyebrow">LinearBits Tech Notebook</p>
    <h1>Full-Stack Study Pack</h1>
    <p class="meta">${matchedItems} curated item${matchedItems === 1 ? '' : 's'} across ${sections.length} topic${sections.length === 1 ? '' : 's'}</p>
    ${sections.join('')}
  </main></body></html>`;
}
