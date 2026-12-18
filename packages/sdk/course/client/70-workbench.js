// --- 11. Bespoke Subject Workbench Renderer ---
const wbMount = document.querySelector('[data-workbench-mount]');
if (wbMount && courseData?.toolkit) {
  const tk = courseData.toolkit;
  let activeTab = location.hash.replace('#', '') || 'decision';

  const WORKBENCH_TABS = {
    decision() {
      const tree = tk.decisionTree;
      let path = [tree.rootId];
      const paintTree = () => {
        const currentId = path[path.length - 1];
        const node = tree.nodes[currentId];
        wbMount.innerHTML = `<section class="tool-panel">
          <div class="roadmap-head"><h2>${esc(tree.title)}</h2>
            ${path.length > 1 ? '<button type="button" class="suite-btn" data-dt-reset>↺ Start over</button>' : ''}
          </div>
          <p>${esc(tree.summary)}</p>
          <div class="dt-card">
            <h3>${esc(node.prompt)}</h3>
            ${node.context ? `<p class="muted">${esc(node.context)}</p>` : ''}
            <div class="stack-list">
              ${node.options
                .map(
                  (opt, idx) =>
                    `<button type="button" class="dt-option" data-dt-opt="${idx}">${esc(opt.label)}</button>`,
                )
                .join('')}
            </div>
          </div>
          <div data-dt-result></div>
        </section>`;
        wbMount.querySelector('[data-dt-reset]')?.addEventListener('click', () => {
          path = [tree.rootId];
          paintTree();
        });
        for (const btn of wbMount.querySelectorAll('[data-dt-opt]')) {
          btn.addEventListener('click', () => {
            const opt = node.options[Number(btn.dataset.dtOpt)];
            if (opt.nextId && tree.nodes[opt.nextId]) {
              path.push(opt.nextId);
              paintTree();
            } else if (opt.result) {
              const res = opt.result;
              wbMount.querySelector('[data-dt-result]').innerHTML = `<aside class="stat-callout">
                <strong>Recommended: ${esc(res.title)}</strong>
                ${res.complexity ? ` <small class="badge">${esc(res.complexity)}</small>` : ''}
                <p>${esc(res.recommendation)}</p>
                ${res.snippet ? `<pre><code>${esc(res.snippet)}</code></pre>` : ''}
                ${
                  res.itemIds?.length
                    ? `<p>${res.itemIds.map((id) => `<a href="items/${esc(id)}.html">Study ${esc(id)} →</a>`).join(' · ')}</p>`
                    : ''
                }
              </aside>`;
            }
          });
        }
      };
      paintTree();
    },

    calculators() {
      wbMount.innerHTML = tk.calculators
        .map(
          (calc, ci) => `<section class="tool-panel" data-calc-idx="${ci}">
          <h2>${esc(calc.title)}</h2>
          <p>${esc(calc.summary)}</p>
          <div class="control-grid">
            ${calc.inputs
              .map((inp) => {
                if (inp.kind === 'select') {
                  return `<label>${esc(inp.label)}<select data-calc-input="${esc(inp.id)}">${(
                    inp.options ?? []
                  )
                    .map(
                      (o) =>
                        `<option value="${esc(o.value)}"${String(o.value) === String(inp.defaultValue) ? ' selected' : ''}>${esc(o.label)}</option>`,
                    )
                    .join('')}</select></label>`;
                }
                const safeKind = inp.kind === 'range' || inp.kind === 'number' ? inp.kind : 'range';
                const safeMin = Number.isFinite(Number(inp.min)) ? Number(inp.min) : 0;
                const safeMax = Number.isFinite(Number(inp.max)) ? Number(inp.max) : 100;
                const safeStep = Number.isFinite(Number(inp.step)) ? Number(inp.step) : 1;
                return `<label>${esc(inp.label)} <strong data-calc-val="${esc(inp.id)}">${esc(inp.defaultValue)}${esc(inp.unit ?? '')}</strong>
                  <input type="${safeKind}" data-calc-input="${esc(inp.id)}" min="${safeMin}" max="${safeMax}" step="${safeStep}" value="${esc(inp.defaultValue)}"></label>`;
              })
              .join('')}
          </div>
          <div class="cards" data-calc-metrics></div>
          <div class="stack-list" data-calc-bars></div>
          ${calc.preset === 'math-calculus-plotter' ? '<canvas width="660" height="300" class="calc-canvas" data-calc-canvas></canvas>' : ''}
          ${calc.notes?.length ? `<ul>${calc.notes.map((n) => `<li><small>${esc(n)}</small></li>`).join('')}</ul>` : ''}
        </section>`,
        )
        .join('');

      tk.calculators.forEach((calc, ci) => {
        const panel = wbMount.querySelector(`[data-calc-idx="${ci}"]`);
        const update = () => {
          const vals = {};
          for (const el of panel.querySelectorAll('[data-calc-input]')) {
            const key = el.dataset.calcInput;
            vals[key] = el.value;
            const badge = panel.querySelector(`[data-calc-val="${key}"]`);
            const specInput = calc.inputs.find((i) => i.id === key);
            if (badge) badge.textContent = `${el.value}${specInput?.unit ?? ''}`;
          }
          const result = evaluateCalculator(calc, vals);
          panel.querySelector('[data-calc-metrics]').innerHTML = result.metrics
            .map(
              (m) =>
                `<article><strong>${esc(m.label)}</strong><p class="metric-big">${esc(m.value)}</p><small class="muted">${esc(m.sub)}</small></article>`,
            )
            .join('');
          panel.querySelector('[data-calc-bars]').innerHTML = result.bars
            .map(
              (b) =>
                `<div class="bar-row"><small>${esc(b.label)}</small><div class="meter-track"><div class="meter-fill ${b.ok ? '' : 'warn'}" style="width:${Math.round(b.ratio * 100)}%"></div></div></div>`,
            )
            .join('');
          const plotCanvas = panel.querySelector('[data-calc-canvas]');
          if (plotCanvas && result.plot) drawCalculusPlotCanvas(plotCanvas, result.plot);
        };
        panel.querySelector('[data-calc-canvas]')?.addEventListener('redraw', update);
        for (const el of panel.querySelectorAll('[data-calc-input]')) {
          el.addEventListener('input', update);
          el.addEventListener('change', update);
        }
        update();
      });
    },

    matrices() {
      wbMount.innerHTML = tk.comparisonMatrices
        .map(
          (mat, mi) => `<section class="tool-panel" data-mat-idx="${mi}">
          <h2>${esc(mat.title)}</h2>
          <p>${esc(mat.summary)}</p>
          <input type="search" data-mat-filter placeholder="Filter rows by structure, complexity, or use case…">
          <table><thead><tr><th>Option</th><th>Category</th>${mat.columns.map((c) => `<th>${esc(c)}</th>`).join('')}<th>Engineering Takeaway</th></tr></thead>
          <tbody>${mat.rows
            .map(
              (
                r,
              ) => `<tr data-mat-row="${esc(`${r.name} ${r.category} ${r.values.join(' ')} ${r.takeaway}`.toLowerCase())}">
              <td><strong>${esc(r.name)}</strong></td>
              <td><small class="badge">${esc(r.category)}</small></td>
              ${r.values.map((v) => `<td><code>${esc(v)}</code></td>`).join('')}
              <td>${esc(r.takeaway)}</td>
            </tr>`,
            )
            .join('')}</tbody></table>
        </section>`,
        )
        .join('');
      for (const panel of wbMount.querySelectorAll('[data-mat-idx]')) {
        const inp = panel.querySelector('[data-mat-filter]');
        const rows = [...panel.querySelectorAll('[data-mat-row]')];
        inp?.addEventListener('input', () => {
          const q = inp.value.trim().toLowerCase();
          rows.forEach((r) => {
            r.hidden = Boolean(q) && !r.dataset.matRow.includes(q);
          });
        });
      }
    },

    idioms() {
      wbMount.innerHTML = tk.idiomTranslators
        .map(
          (tr) => `<section class="tool-panel">
          <h2>${esc(tr.title)}</h2>
          <p>${esc(tr.summary)}</p>
          <div class="stack-list">${tr.pairs
            .map(
              (pair) => `<article class="idiom-card">
              <div class="roadmap-head"><strong>${esc(pair.title)}</strong><small class="badge">${esc(pair.category)}${pair.metric ? ` · ${esc(pair.metric)}` : ''}</small></div>
              <div class="example">
                <div><h3>${esc(tr.beforeLabel)}</h3><pre><code>${esc(pair.beforeCode)}</code></pre></div>
                <div><h3>${esc(tr.afterLabel)}</h3><pre><code>${esc(pair.afterCode)}</code></pre></div>
              </div>
              <p>${esc(pair.whyItMatters)}</p>
            </article>`,
            )
            .join('')}</div>
        </section>`,
        )
        .join('');
    },

    memory() {
      wbMount.innerHTML = tk.memoryInspectors
        .map(
          (ins, ii) => `<section class="tool-panel" data-mem-idx="${ii}">
          <h2>${esc(ins.title)}</h2>
          <p>${esc(ins.summary)}</p>
          <div class="control-grid">
            <label>Scenario
              <select data-mem-scenario>${ins.scenarios.map((s, si) => `<option value="${si}">${esc(s.title)}</option>`).join('')}</select>
            </label>
          </div>
          <pre><code data-mem-code></code></pre>
          <div class="item-study-row">
            <button type="button" class="suite-btn" data-mem-prev>← Prev step</button>
            <button type="button" class="suite-btn primary" data-mem-next>Next step →</button>
            <strong data-mem-step-label></strong>
          </div>
          <p data-mem-explain></p>
          <div class="example">
            <div><h3>Stack / Pointers</h3><div data-mem-stack class="stack-list"></div></div>
            <div><h3>Heap / Backing State</h3><div data-mem-heap class="stack-list"></div></div>
          </div>
        </section>`,
        )
        .join('');

      tk.memoryInspectors.forEach((ins, ii) => {
        const panel = wbMount.querySelector(`[data-mem-idx="${ii}"]`);
        const sel = panel.querySelector('[data-mem-scenario]');
        let stepIdx = 0;
        const paint = () => {
          const sc = ins.scenarios[Number(sel.value)] || ins.scenarios[0];
          stepIdx = Math.max(0, Math.min(sc.steps.length - 1, stepIdx));
          const st = sc.steps[stepIdx];
          panel.querySelector('[data-mem-code]').textContent = sc.code;
          panel.querySelector('[data-mem-step-label]').textContent =
            `Step ${stepIdx + 1}/${sc.steps.length}: ${st.label}`;
          panel.querySelector('[data-mem-explain]').textContent = st.explanation;
          panel.querySelector('[data-mem-stack]').innerHTML = st.stack
            .map(
              (v) =>
                `<article><code>${esc(v.name)} = ${esc(v.value)}</code>${v.targetId ? ` <small class="badge">→ ${esc(v.targetId)}</small>` : ''}</article>`,
            )
            .join('');
          panel.querySelector('[data-mem-heap]').innerHTML = st.heap
            .map(
              (h) =>
                `<article><strong>${esc(h.id)} (${esc(h.kind)})</strong>${h.header ? ` <small>${esc(h.header)}</small>` : ''}<ul>${h.fields
                  .map(
                    (f) =>
                      `<li><code>${esc(f.label)}: ${esc(f.value)}</code>${f.highlight ? ' ★' : ''}</li>`,
                  )
                  .join('')}</ul></article>`,
            )
            .join('');
        };
        sel?.addEventListener('change', () => {
          stepIdx = 0;
          paint();
        });
        panel.querySelector('[data-mem-prev]')?.addEventListener('click', () => {
          stepIdx -= 1;
          paint();
        });
        panel.querySelector('[data-mem-next]')?.addEventListener('click', () => {
          stepIdx += 1;
          paint();
        });
        paint();
      });
    },

    clinic() {
      wbMount.innerHTML = tk.refactorClinics
        .map(
          (cl) => `<section class="tool-panel">
          <h2>${esc(cl.title)}</h2>
          <p>${esc(cl.summary)}</p>
          <div class="stack-list">${cl.drills
            .map(
              (d, di) => `<article class="exam-q" data-drill-id="${esc(d.id)}">
              <div class="roadmap-head"><strong>${di + 1}. ${esc(d.title)}</strong><small class="badge">${esc(d.category)}</small></div>
              <p><strong>Symptom:</strong> ${esc(d.symptom)}</p>
              <pre><code>${esc(d.buggyCode)}</code></pre>
              <p><strong>${esc(d.prompt)}</strong></p>
              ${d.choices
                .map(
                  (c, ci) =>
                    `<button type="button" class="dt-option" data-drill-choice="${ci}" data-correct="${Boolean(c.correct)}" data-feedback="${esc(c.feedback)}" data-fixed="${esc(c.fixedCode ?? '')}">${esc(c.label)}</button>`,
                )
                .join('')}
              <div data-drill-feedback hidden></div>
            </article>`,
            )
            .join('')}</div>
        </section>`,
        )
        .join('');

      for (const card of wbMount.querySelectorAll('[data-drill-id]')) {
        const fb = card.querySelector('[data-drill-feedback]');
        for (const btn of card.querySelectorAll('[data-drill-choice]')) {
          btn.addEventListener('click', () => {
            const ok = btn.dataset.correct === 'true';
            card.dataset.graded = ok ? 'right' : 'wrong';
            fb.hidden = false;
            fb.innerHTML = `<p><strong>${ok ? '✓ Correct:' : '✗ Not quite:'}</strong> ${esc(btn.dataset.feedback)}</p>${
              btn.dataset.fixed ? `<pre><code>${esc(btn.dataset.fixed)}</code></pre>` : ''
            }`;
          });
        }
      }
    },

    reference() {
      wbMount.innerHTML = tk.referenceDecks
        .map(
          (deck) => `<section class="tool-panel">
          <h2>${esc(deck.title)}</h2>
          <p>${esc(deck.summary)}</p>
          <div class="cards">${deck.cards
            .map(
              (c) => `<article>
              <div class="roadmap-head"><strong>${esc(c.title)}</strong>${c.complexity ? `<small class="badge">${esc(c.complexity)}</small>` : ''}</div>
              ${c.signature ? `<pre><code>${esc(c.signature)}</code></pre>` : ''}
              <ul>${c.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
              ${c.gotcha ? `<p><small><strong>Gotcha:</strong> ${esc(c.gotcha)}</small></p>` : ''}
            </article>`,
            )
            .join('')}</div>
        </section>`,
        )
        .join('');
    },

    scenarios() {
      wbMount.innerHTML = `<section class="tool-panel">
        <h2>Production Architecture & Engineering Case Studies</h2>
        <div class="stack-list">${tk.realWorldScenarios
          .map(
            (sc) => `<article>
            <div class="roadmap-head"><strong>${esc(sc.title)}</strong><small class="badge">${esc(sc.system)} · ${esc(sc.domain)}</small></div>
            <p><strong>Production constraint:</strong> ${esc(sc.problem)}</p>
            <p><strong>Course concept applied (${esc(sc.courseConcept)}):</strong> ${esc(sc.architectureMove)}</p>
            <p><small>Impact metrics: ${sc.metrics.map((m) => `<code>${esc(m)}</code>`).join(' · ')}</small></p>
          </article>`,
          )
          .join('')}</div>
      </section>`;
    },
  };

  function drawCalculusPlotCanvas(plotCanvas, plot) {
    const ctx = plotCanvas.getContext('2d');
    const { width, height } = plotCanvas;
    ctx.clearRect(0, 0, width, height);
    const xMap = (v) => 45 + ((v + 3) / 6) * (width - 70);
    const yMap = (v) => height - 35 - ((v + 4) / 10) * (height - 60);
    ctx.strokeStyle = getComputedStyle(plotCanvas).color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xMap(-3), yMap(0));
    ctx.lineTo(xMap(3), yMap(0));
    ctx.moveTo(xMap(0), yMap(-4));
    ctx.lineTo(xMap(0), yMap(6));
    ctx.stroke();

    const { fn, x0, secant, rects, a, b } = plot;
    const dx = (b - a) / rects;
    ctx.fillStyle = 'rgba(54, 131, 94, 0.22)';
    for (let i = 0; i < rects; i++) {
      const xm = a + (i + 0.5) * dx;
      const yv = fn(xm);
      const rx = xMap(a + i * dx);
      const rw = xMap(a + (i + 1) * dx) - rx;
      const ry = Math.min(yMap(0), yMap(yv));
      const rh = Math.abs(yMap(0) - yMap(yv));
      ctx.fillRect(rx, ry, rw, rh);
    }

    const palette = scenePalette();
    ctx.strokeStyle = palette.blue;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let xv = -3; xv <= 3; xv += 0.05) {
      if (xv === -3) ctx.moveTo(xMap(xv), yMap(fn(xv)));
      else ctx.lineTo(xMap(xv), yMap(fn(xv)));
    }
    ctx.stroke();

    const y0 = fn(x0);
    ctx.strokeStyle = palette.pink;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(xMap(x0 - 1.2), yMap(y0 - secant * 1.2));
    ctx.lineTo(xMap(x0 + 1.2), yMap(y0 + secant * 1.2));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function renderWorkbench() {
    const tab = Object.hasOwn(WORKBENCH_TABS, activeTab) ? activeTab : 'decision';
    activeTab = tab;
    for (const btn of document.querySelectorAll('[data-wb-tab]')) {
      const selected = btn.dataset.wbTab === tab;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-pressed', String(selected));
    }
    WORKBENCH_TABS[tab]();
  }

  for (const btn of document.querySelectorAll('[data-wb-tab]')) {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.wbTab;
      history.replaceState(null, '', `#${activeTab}`);
      renderWorkbench();
    });
  }
  renderWorkbench();
}
