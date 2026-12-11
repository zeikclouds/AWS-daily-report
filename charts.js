/* ============================================================
   PulseHR — Lightweight Interactive SVG Chart Engine
   Zero external dependencies, theme-aware, responsive & crisp
   ============================================================ */

(function () {
  "use strict";

  const { escapeHtml, formatNumber } = window.PulseData;

  function getTooltipEl() {
    return document.getElementById("chartTooltip");
  }

  function showTooltip(evt, html) {
    const tip = getTooltipEl();
    if (!tip) return;
    tip.innerHTML = html;
    tip.hidden = false;
    moveTooltip(evt);
  }

  function moveTooltip(evt) {
    const tip = getTooltipEl();
    if (!tip || tip.hidden) return;
    const pad = 14;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = tip.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY - rect.height - 10;
    if (x + rect.width > vw - 10) x = evt.clientX - rect.width - pad;
    if (y < 10) y = evt.clientY + pad;
    if (y + rect.height > vh - 10) y = vh - rect.height - 10;
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  }

  function hideTooltip() {
    const tip = getTooltipEl();
    if (tip) tip.hidden = true;
  }

  function bindInteractiveTooltips(container) {
    container.querySelectorAll("[data-tooltip]").forEach((el) => {
      el.addEventListener("mouseenter", (e) => {
        showTooltip(e, el.getAttribute("data-tooltip"));
      });
      el.addEventListener("mousemove", moveTooltip);
      el.addEventListener("mouseleave", hideTooltip);
      el.addEventListener("focus", (e) => {
        const box = el.getBoundingClientRect();
        showTooltip(
          { clientX: box.left + box.width / 2, clientY: box.top },
          el.getAttribute("data-tooltip")
        );
      });
      el.addEventListener("blur", hideTooltip);
    });
  }

  function renderEmptyChart(container, title, subtitle) {
    container.innerHTML = `
      <div class="empty-state">
        <strong>${escapeHtml(title)}</strong>
        <span>${escapeHtml(subtitle)}</span>
      </div>
    `;
  }

  /**
   * Renders a grouped Attainment vs Target (100%) bar chart.
   * items: [{ label, sublabel?, value (attainment %), count, color?, tooltipHtml }]
   */
  function renderAttainmentBarChart(container, items, options) {
    if (!items || items.length === 0) {
      renderEmptyChart(
        container,
        "No data in this view",
        "Record an entry or broaden your filter selection."
      );
      return;
    }

    const opts = options || {};
    const width = 560;
    const height = 265;
    const pad = { top: 24, right: 20, bottom: 52, left: 46 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxVal = Math.max(120, ...items.map((d) => d.value));
    const yMax = Math.ceil(maxVal / 20) * 20;
    const yTicks = [0, Math.round(yMax * 0.25), Math.round(yMax * 0.5), Math.round(yMax * 0.75), yMax];

    const yScale = (v) => pad.top + plotH - (Math.max(0, v) / yMax) * plotH;
    const targetY = yScale(100);

    const slotW = plotW / items.length;
    const barW = Math.min(44, Math.max(16, slotW * 0.52));

    let gridSvg = "";
    yTicks.forEach((t) => {
      const y = yScale(t);
      gridSvg += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}"
              stroke="var(--border)" stroke-width="1" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end"
              fill="var(--text-muted)" font-size="11">${t}%</text>
      `;
    });

    // 100% Target dashed benchmark line
    const targetLineSvg = `
      <line x1="${pad.left}" y1="${targetY}" x2="${width - pad.right}" y2="${targetY}"
            stroke="var(--primary)" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.85" />
      <rect x="${width - pad.right - 74}" y="${targetY - 18}" width="72" height="16" rx="4"
            fill="var(--primary-soft)" />
      <text x="${width - pad.right - 38}" y="${targetY - 6}" text-anchor="middle"
            fill="var(--primary-text)" font-size="10" font-weight="700">100% Target</text>
    `;

    let barsSvg = "";
    items.forEach((item, idx) => {
      const cx = pad.left + slotW * idx + slotW / 2;
      const x = cx - barW / 2;
      const y = yScale(item.value);
      const barH = Math.max(2, pad.top + plotH - y);
      const fill =
        item.color ||
        (item.value >= 100
          ? "var(--success)"
          : item.value >= 80
          ? "var(--warning)"
          : "var(--danger)");

      const shortLabel =
        item.label.length > 13 ? item.label.slice(0, 12) + "…" : item.label;

      barsSvg += `
        <g class="chart-bar-interactive" tabindex="0"
           data-tooltip="${escapeHtml(item.tooltipHtml)}"
           ${item.clickId ? `data-click-id="${escapeHtml(item.clickId)}"` : ""}>
          <rect x="${x}" y="${pad.top}" width="${barW}" height="${plotH}" rx="6"
                fill="var(--bg-subtle)" opacity="0.45" />
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="6"
                fill="${fill}" />
          <text x="${cx}" y="${Math.max(pad.top + 11, y - 6)}" text-anchor="middle"
                fill="var(--text)" font-size="11" font-weight="700">${formatNumber(item.value, 1)}%</text>
          <text x="${cx}" y="${pad.top + plotH + 18}" text-anchor="middle"
                fill="var(--text-secondary)" font-size="11.5" font-weight="600">${escapeHtml(shortLabel)}</text>
          ${
            item.sublabel
              ? `<text x="${cx}" y="${pad.top + plotH + 33}" text-anchor="middle"
                       fill="var(--text-muted)" font-size="10">${escapeHtml(item.sublabel)}</text>`
              : ""
          }
        </g>
      `;
    });

    container.innerHTML = `
      <div style="width:100%">
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Performance vs Target Bar Chart">
          ${gridSvg}
          ${barsSvg}
          ${targetLineSvg}
        </svg>
        <div class="chart-legend-inline">
          <span class="chart-legend-item"><span class="legend-swatch" style="background:var(--success)"></span>≥100% Exceeding</span>
          <span class="chart-legend-item"><span class="legend-swatch" style="background:var(--warning)"></span>80–99% On Track</span>
          <span class="chart-legend-item"><span class="legend-swatch" style="background:var(--danger)"></span>&lt;80% Needs Attention</span>
        </div>
      </div>
    `;

    bindInteractiveTooltips(container);

    if (typeof opts.onBarClick === "function") {
      container.querySelectorAll("[data-click-id]").forEach((el) => {
        el.addEventListener("click", () => {
          hideTooltip();
          opts.onBarClick(el.getAttribute("data-click-id"));
        });
      });
    }
  }

  /**
   * Renders an area/line trend chart of attainment % across time buckets.
   * points: [{ label, value, count, tooltipHtml }]
   */
  function renderTrendLineChart(container, points) {
    if (!points || points.length === 0) {
      renderEmptyChart(
        container,
        "No trend data available",
        "Log entries across dates to visualize performance momentum."
      );
      return;
    }

    const width = 560;
    const height = 265;
    const pad = { top: 24, right: 24, bottom: 42, left: 46 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const vals = points.map((p) => p.value);
    const maxVal = Math.max(120, ...vals);
    const minVal = Math.min(60, ...vals);
    const yMin = Math.max(0, Math.floor((minVal - 10) / 20) * 20);
    const yMax = Math.ceil((maxVal + 5) / 20) * 20;

    const yScale = (v) =>
      pad.top + plotH - ((v - yMin) / Math.max(1, yMax - yMin)) * plotH;
    const xScale = (idx) =>
      points.length === 1
        ? pad.left + plotW / 2
        : pad.left + (idx / (points.length - 1)) * plotW;

    const gradId = "trendGrad_" + Math.random().toString(36).slice(2, 7);

    // Y Grid
    const steps = 4;
    let gridSvg = "";
    for (let i = 0; i <= steps; i++) {
      const val = Math.round(yMin + ((yMax - yMin) / steps) * i);
      const y = yScale(val);
      gridSvg += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}"
              stroke="var(--border)" stroke-width="1" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end"
              fill="var(--text-muted)" font-size="11">${val}%</text>
      `;
    }

    const targetY = yScale(100);
    const targetSvg =
      100 >= yMin && 100 <= yMax
        ? `<line x1="${pad.left}" y1="${targetY}" x2="${width - pad.right}" y2="${targetY}"
                 stroke="var(--success)" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.8" />`
        : "";

    const coords = points.map((p, i) => ({
      x: xScale(i),
      y: yScale(p.value),
      p,
    }));

    let linePath = "";
    let areaPath = "";
    if (coords.length > 1) {
      linePath = coords
        .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
        .join(" ");
      areaPath =
        linePath +
        ` L ${coords[coords.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)}` +
        ` L ${coords[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;
    }

    let dotsSvg = "";
    const labelStep = coords.length > 8 ? Math.ceil(coords.length / 6) : 1;
    coords.forEach((c, i) => {
      const dotColor =
        c.p.value >= 100
          ? "var(--success)"
          : c.p.value >= 80
          ? "var(--primary)"
          : "var(--danger)";
      dotsSvg += `
        <g class="chart-dot-interactive" tabindex="0"
           data-tooltip="${escapeHtml(c.p.tooltipHtml)}">
          <circle cx="${c.x}" cy="${c.y}" r="14" fill="transparent" />
          <circle cx="${c.x}" cy="${c.y}" r="5" fill="${dotColor}" stroke="var(--bg-elevated)" stroke-width="2.2" />
          <text x="${c.x}" y="${c.y - 10}" text-anchor="middle"
                fill="var(--text)" font-size="10.5" font-weight="700">${formatNumber(c.p.value, 1)}%</text>
        </g>
      `;

      if (i % labelStep === 0 || i === coords.length - 1) {
        dotsSvg += `
          <text x="${c.x}" y="${pad.top + plotH + 20}" text-anchor="middle"
                fill="var(--text-secondary)" font-size="11">${escapeHtml(c.p.label)}</text>
        `;
      }
    });

    container.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Attainment Trend Chart">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.28" />
            <stop offset="100%" stop-color="var(--primary)" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridSvg}
        ${targetSvg}
        ${areaPath ? `<path d="${areaPath}" fill="url(#${gradId})" />` : ""}
        ${
          linePath
            ? `<path d="${linePath}" fill="none" stroke="var(--primary)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />`
            : ""
        }
        ${dotsSvg}
      </svg>
    `;

    bindInteractiveTooltips(container);
  }

  /**
   * Renders a donut breakdown chart with interactive legend.
   * slices: [{ label, value, color, avgAttainment, tooltipHtml }]
   */
  function renderDonutChart(container, slices, centerTop, centerBottom) {
    if (!slices || slices.length === 0) {
      renderEmptyChart(
        container,
        "No categories recorded",
        "Record metrics to see category distribution."
      );
      return;
    }

    const total = slices.reduce((sum, s) => sum + s.value, 0);
    const size = 190;
    const cx = size / 2;
    const cy = size / 2;
    const r = 68;
    const circumference = 2 * Math.PI * r;

    let offset = 0;
    let arcsSvg = "";
    slices.forEach((s) => {
      const frac = total > 0 ? s.value / total : 0;
      const dash = Math.max(0, frac * circumference - (slices.length > 1 ? 2.5 : 0));
      const gap = circumference - dash;
      arcsSvg += `
        <circle class="chart-slice-interactive" tabindex="0"
                cx="${cx}" cy="${cy}" r="${r}"
                fill="none"
                stroke="${s.color}"
                stroke-width="22"
                stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
                stroke-dashoffset="${(-offset).toFixed(2)}"
                transform="rotate(-90 ${cx} ${cy})"
                data-tooltip="${escapeHtml(s.tooltipHtml)}" />
      `;
      offset += frac * circumference;
    });

    const legendHtml = slices
      .map((s) => {
        const share = total > 0 ? Math.round((s.value / total) * 100) : 0;
        return `
          <div class="legend-row">
            <span class="legend-swatch" style="background:${s.color}"></span>
            <span class="legend-name">${escapeHtml(s.label)}</span>
            <span class="pill pill-neutral">${s.value} (${share}%)</span>
            <span class="legend-val">${formatNumber(s.avgAttainment, 1)}%</span>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Category Breakdown Donut Chart">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="22" />
        ${arcsSvg}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text)" font-size="22" font-weight="800">${escapeHtml(centerTop)}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" fill="var(--text-muted)" font-size="11">${escapeHtml(centerBottom)}</text>
      </svg>
      <div class="donut-legend">${legendHtml}</div>
    `;

    bindInteractiveTooltips(container);
  }

  /**
   * Renders the AWS Project Friday -> Thursday weekly Input & Output chart.
   * dayRows: [{ key, short, label, dateLabel, input, inputComment, output, outputComment }]
   * options: { mode: 'input' | 'both' | 'output', onDayClick?: (dayKey) => void }
   */
  function renderAwsWeeklyChart(container, dayRows, options) {
    if (!dayRows || dayRows.length === 0) {
      renderEmptyChart(
        container,
        "No AWS Project data for this week",
        "Enter daily Input and Output totals for Friday through Thursday."
      );
      return;
    }

    const opts = options || {};
    const mode = opts.mode || "input"; // 'input' | 'both' | 'output'
    const projectId = opts.projectId || "all";
    const isMultiProjectBars =
      projectId === "all" &&
      (mode === "input" || mode === "output") &&
      Array.isArray(dayRows[0].byProject) &&
      dayRows[0].byProject.length > 0;
    const settings = opts.settings || {};
    const inputFill = settings.inputColor || "var(--primary)";
    const outputFill = settings.outputColor || "var(--success)";
    const showValues = settings.showValues !== false;
    const unitSuffix = settings.unit ? ` ${settings.unit.trim()}` : "";
    const goalVal = Number(settings.targetLine);
    const hasGoal = Number.isFinite(goalVal) && goalVal > 0;
    const customYMax = Number(settings.yAxisMax);

    const width = 760;
    const height = 290;
    const pad = { top: 28, right: 24, bottom: 54, left: 54 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const allVals = [];
    dayRows.forEach((d) => {
      if (isMultiProjectBars) {
        d.byProject.forEach((p) => {
          allVals.push(Number(mode === "input" ? p.input : p.output) || 0);
        });
      } else {
        if (mode === "input" || mode === "both") allVals.push(Number(d.input) || 0);
        if (mode === "output" || mode === "both") allVals.push(Number(d.output) || 0);
      }
    });
    if (hasGoal) allVals.push(goalVal);

    const rawMax = Math.max(10, ...allVals);
    const niceStep =
      rawMax <= 20
        ? 5
        : rawMax <= 100
        ? 25
        : rawMax <= 500
        ? 100
        : Math.pow(10, Math.floor(Math.log10(rawMax))) / 2;
    const autoYMax = Math.ceil((rawMax * 1.12) / niceStep) * niceStep;
    const yMax =
      Number.isFinite(customYMax) && customYMax > 0 ? customYMax : autoYMax;
    const tickCount = 4;

    const yScale = (v) =>
      pad.top + plotH - (Math.min(yMax, Math.max(0, v)) / yMax) * plotH;

    let gridSvg = "";
    for (let i = 0; i <= tickCount; i++) {
      const val = Math.round((yMax / tickCount) * i);
      const y = yScale(val);
      gridSvg += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}"
              stroke="var(--border)" stroke-width="1" />
        <text x="${pad.left - 10}" y="${y + 4}" text-anchor="end"
              fill="var(--text-muted)" font-size="11">${formatNumber(val, 0)}</text>
      `;
    }

    // Optional daily target / goal reference line
    let goalLineSvg = "";
    if (hasGoal && goalVal <= yMax) {
      const gy = yScale(goalVal);
      goalLineSvg = `
        <line x1="${pad.left}" y1="${gy}" x2="${width - pad.right}" y2="${gy}"
              stroke="var(--warning)" stroke-width="1.6" stroke-dasharray="6 4" opacity="0.9" />
        <rect x="${pad.left + 6}" y="${gy - 18}" width="84" height="16" rx="4"
              fill="var(--warning-soft)" />
        <text x="${pad.left + 48}" y="${gy - 6}" text-anchor="middle"
              fill="var(--warning-text)" font-size="10" font-weight="700">Goal: ${formatNumber(goalVal, 0)}</text>
      `;
    }

    // Average line for single-project single-series modes
    let avgLineSvg = "";
    if (!isMultiProjectBars && (mode === "input" || mode === "output")) {
      const seriesSum = dayRows.reduce(
        (acc, d) => acc + (Number(mode === "input" ? d.input : d.output) || 0),
        0
      );
      const avg = seriesSum / dayRows.length;
      if (avg > 0 && avg <= yMax) {
        const avgY = yScale(avg);
        const lineColor = mode === "input" ? inputFill : outputFill;
        avgLineSvg = `
          <line x1="${pad.left}" y1="${avgY}" x2="${width - pad.right}" y2="${avgY}"
                stroke="${lineColor}" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.7" />
          <rect x="${width - pad.right - 92}" y="${avgY - 18}" width="90" height="16" rx="4"
                fill="${mode === "input" ? "var(--primary-soft)" : "var(--success-soft)"}" />
          <text x="${width - pad.right - 47}" y="${avgY - 6}" text-anchor="middle"
                fill="${mode === "input" ? "var(--primary-text)" : "var(--success-text)"}"
                font-size="10" font-weight="700">Avg: ${formatNumber(avg, 1)}/day</text>
        `;
      }
    }

    const slotW = plotW / dayRows.length;
    let barsSvg = "";

    dayRows.forEach((d, idx) => {
      const cx = pad.left + slotW * idx + slotW / 2;
      const inp = Number(d.input) || 0;
      const out = Number(d.output) || 0;

      const inpCommentText = d.inputComment
        ? escapeHtml(d.inputComment)
        : "<em>No input comment added</em>";
      const outCommentText = d.outputComment
        ? escapeHtml(d.outputComment)
        : "<em>No output comment added</em>";

      const inpTooltip = `<strong>${escapeHtml(d.label)} (${escapeHtml(d.dateLabel)}) — Input</strong>
        Total Input: <b>${formatNumber(inp, 1)}${escapeHtml(unitSuffix)}</b><br>
        <span style="opacity:0.85">Comment:</span> ${inpCommentText}`;

      const outTooltip = `<strong>${escapeHtml(d.label)} (${escapeHtml(d.dateLabel)}) — Output</strong>
        Total Output: <b>${formatNumber(out, 1)}${escapeHtml(unitSuffix)}</b><br>
        <span style="opacity:0.85">Comment:</span> ${outCommentText}`;

      if (isMultiProjectBars) {
        const list = d.byProject;
        const count = list.length;
        const gap = 4;
        const singleW = Math.min(22, Math.max(12, (slotW * 0.72 - gap * (count - 1)) / count));
        const totalGroupW = count * singleW + (count - 1) * gap;
        const startX = cx - totalGroupW / 2;

        let groupBars = "";
        list.forEach((p, pIdx) => {
          const val = Number(mode === "input" ? p.input : p.output) || 0;
          const comment = mode === "input" ? p.inputComment : p.outputComment;
          const bx = startX + pIdx * (singleW + gap);
          const by = yScale(val);
          const bh = Math.max(2, pad.top + plotH - by);
          const pTip = `<strong>${escapeHtml(p.name)} — ${escapeHtml(d.label)} (${escapeHtml(d.dateLabel)})</strong>
            ${mode === "input" ? "Total Input" : "Total Output"}: <b>${formatNumber(val, 1)}${escapeHtml(unitSuffix)}</b><br>
            <span style="opacity:0.85">Comment:</span> ${comment ? escapeHtml(comment) : "<em>No comment added</em>"}`;

          groupBars += `
            <g class="chart-bar-interactive" tabindex="0"
               data-aws-day="${escapeHtml(d.key)}"
               data-aws-proj="${escapeHtml(p.projectId)}"
               data-tooltip="${escapeHtml(pTip)}">
              <rect x="${bx}" y="${by}" width="${singleW}" height="${bh}" rx="4"
                    fill="${escapeHtml(p.color)}" />
              ${
                showValues
                  ? `<text x="${bx + singleW / 2}" y="${Math.max(pad.top + 10, by - 5)}" text-anchor="middle"
                           fill="var(--text)" font-size="9.5" font-weight="700">${formatNumber(val, 0)}</text>`
                  : ""
              }
            </g>
          `;
        });

        barsSvg += `
          <g>
            ${groupBars}
            <text x="${cx}" y="${pad.top + plotH + 19}" text-anchor="middle"
                  fill="var(--text)" font-size="12" font-weight="700">${escapeHtml(d.short)}</text>
            <text x="${cx}" y="${pad.top + plotH + 34}" text-anchor="middle"
                  fill="var(--text-muted)" font-size="10.5">${escapeHtml(d.dateLabel)}</text>
          </g>
        `;
      } else if (mode === "both") {
        const singleW = Math.min(28, Math.max(14, slotW * 0.28));
        const gap = 5;
        const xInp = cx - singleW - gap / 2;
        const xOut = cx + gap / 2;
        const yInp = yScale(inp);
        const hInp = Math.max(2, pad.top + plotH - yInp);
        const yOut = yScale(out);
        const hOut = Math.max(2, pad.top + plotH - yOut);

        barsSvg += `
          <g>
            <g class="chart-bar-interactive" tabindex="0"
               data-aws-day="${escapeHtml(d.key)}"
               data-tooltip="${escapeHtml(inpTooltip)}">
              <rect x="${xInp}" y="${yInp}" width="${singleW}" height="${hInp}" rx="5"
                    fill="${escapeHtml(inputFill)}" />
              ${
                showValues
                  ? `<text x="${xInp + singleW / 2}" y="${Math.max(pad.top + 10, yInp - 6)}" text-anchor="middle"
                           fill="var(--text)" font-size="10.5" font-weight="700">${formatNumber(inp, 0)}</text>`
                  : ""
              }
            </g>
            <g class="chart-bar-interactive" tabindex="0"
               data-aws-day="${escapeHtml(d.key)}"
               data-tooltip="${escapeHtml(outTooltip)}">
              <rect x="${xOut}" y="${yOut}" width="${singleW}" height="${hOut}" rx="5"
                    fill="${escapeHtml(outputFill)}" />
              ${
                showValues
                  ? `<text x="${xOut + singleW / 2}" y="${Math.max(pad.top + 10, yOut - 6)}" text-anchor="middle"
                           fill="var(--text-secondary)" font-size="10.5" font-weight="700">${formatNumber(out, 0)}</text>`
                  : ""
              }
            </g>
            <text x="${cx}" y="${pad.top + plotH + 19}" text-anchor="middle"
                  fill="var(--text)" font-size="12" font-weight="700">${escapeHtml(d.short)}</text>
            <text x="${cx}" y="${pad.top + plotH + 34}" text-anchor="middle"
                  fill="var(--text-muted)" font-size="10.5">${escapeHtml(d.dateLabel)}</text>
          </g>
        `;
      } else {
        const val = mode === "input" ? inp : out;
        const fill = mode === "input" ? inputFill : outputFill;
        const tooltip = mode === "input" ? inpTooltip : outTooltip;
        const hasComment = mode === "input" ? Boolean(d.inputComment) : Boolean(d.outputComment);
        const barW = Math.min(48, Math.max(22, slotW * 0.48));
        const x = cx - barW / 2;
        const y = yScale(val);
        const h = Math.max(3, pad.top + plotH - y);

        barsSvg += `
          <g class="chart-bar-interactive" tabindex="0"
             data-aws-day="${escapeHtml(d.key)}"
             data-tooltip="${escapeHtml(tooltip)}">
            <rect x="${x}" y="${pad.top}" width="${barW}" height="${plotH}" rx="7"
                  fill="var(--bg-subtle)" opacity="0.45" />
            <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="7"
                  fill="${escapeHtml(fill)}" />
            ${
              showValues
                ? `<text x="${cx}" y="${Math.max(pad.top + 11, y - 7)}" text-anchor="middle"
                         fill="var(--text)" font-size="12" font-weight="800">${formatNumber(val, 0)}${hasComment ? " •" : ""}</text>`
                : ""
            }
            <text x="${cx}" y="${pad.top + plotH + 19}" text-anchor="middle"
                  fill="var(--text)" font-size="12" font-weight="700">${escapeHtml(d.short)}</text>
            <text x="${cx}" y="${pad.top + plotH + 34}" text-anchor="middle"
                  fill="var(--text-muted)" font-size="10.5">${escapeHtml(d.dateLabel)}</text>
          </g>
        `;
      }
    });

    const legendItems = isMultiProjectBars
      ? dayRows[0].byProject
          .map(
            (p) =>
              `<span class="chart-legend-item"><span class="legend-swatch" style="background:${escapeHtml(p.color)}"></span>${escapeHtml(p.name)}</span>`
          )
          .join("") +
        (hasGoal
          ? `<span class="chart-legend-item"><span class="legend-swatch" style="background:var(--warning)"></span>Daily Goal (${formatNumber(goalVal, 0)})</span>`
          : "")
      : mode === "both"
      ? `
          <span class="chart-legend-item"><span class="legend-swatch" style="background:${escapeHtml(inputFill)}"></span>Total Input (hover for Input comment)</span>
          <span class="chart-legend-item"><span class="legend-swatch" style="background:${escapeHtml(outputFill)}"></span>Total Output (hover for Output comment)</span>
          ${hasGoal ? `<span class="chart-legend-item"><span class="legend-swatch" style="background:var(--warning)"></span>Daily Goal (${formatNumber(goalVal, 0)})</span>` : ""}
        `
      : mode === "input"
      ? `<span class="chart-legend-item"><span class="legend-swatch" style="background:${escapeHtml(inputFill)}"></span>Daily Total Input (Fri → Thu) · Hover any bar for Input comment · Click bar to edit</span>`
      : `<span class="chart-legend-item"><span class="legend-swatch" style="background:${escapeHtml(outputFill)}"></span>Daily Total Output (Fri → Thu) · Hover any bar for Output comment · Click bar to edit</span>`;

    container.innerHTML = `
      <div style="width:100%">
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="AWS Project Weekly Input and Output Chart from Friday to Thursday">
          ${gridSvg}
          ${barsSvg}
          ${goalLineSvg}
          ${avgLineSvg}
        </svg>
        <div class="chart-legend-inline">${legendItems}</div>
      </div>
    `;

    bindInteractiveTooltips(container);

    if (typeof opts.onDayClick === "function") {
      container.querySelectorAll("[data-aws-day]").forEach((el) => {
        el.addEventListener("click", () => {
          hideTooltip();
          opts.onDayClick(
            el.getAttribute("data-aws-day"),
            el.getAttribute("data-aws-proj") || null
          );
        });
      });
    }
  }

  /**
   * Renders a Monday -> Sunday Input & Output Trend Line Chart with Target Input & Target Output lines.
   * dayRows: [{ key, short, label, dateLabel, input, inputComment, output, outputComment }]
   * options: { mode: 'both' | 'input' | 'output', targetInput: number, targetOutput: number, inputColor?: string, outputColor?: string, scopeLabel?: string, unit?: string }
   */
  function renderAwsTargetTrendChart(container, dayRows, options) {
    if (!dayRows || dayRows.length === 0) {
      renderEmptyChart(
        container,
        "No Monday–Sunday trend data",
        "Enter daily Input & Output values to visualize the Monday–Sunday trend."
      );
      return;
    }

    const opts = options || {};
    const mode = opts.mode || "both";
    const targetInput = Number(opts.targetInput) || 0;
    const targetOutput = Number(opts.targetOutput) || 0;
    const inputColor = opts.inputColor || "#6366f1";
    const outputColor = opts.outputColor || "#10b981";
    const scopeLabel = opts.scopeLabel || "AWS Project";
    const unitSuffix = opts.unit ? ` ${String(opts.unit).trim()}` : "";

    const showInput = mode === "both" || mode === "input";
    const showOutput = mode === "both" || mode === "output";

    const width = 620;
    const height = 278;
    const pad = { top: 28, right: 26, bottom: 48, left: 52 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const allVals = [];
    dayRows.forEach((d) => {
      if (showInput) allVals.push(Number(d.input) || 0);
      if (showOutput) allVals.push(Number(d.output) || 0);
    });
    if (showInput && targetInput > 0) allVals.push(targetInput);
    if (showOutput && targetOutput > 0) allVals.push(targetOutput);

    const rawMax = Math.max(10, ...allVals);
    const niceStep =
      rawMax <= 20
        ? 5
        : rawMax <= 100
        ? 25
        : rawMax <= 500
        ? 100
        : Math.pow(10, Math.floor(Math.log10(rawMax))) / 2;
    const yMax = Math.ceil((rawMax * 1.16) / niceStep) * niceStep;
    const tickCount = 4;

    const xScale = (i) =>
      dayRows.length === 1
        ? pad.left + plotW / 2
        : pad.left + (i / (dayRows.length - 1)) * plotW;
    const yScale = (v) =>
      pad.top + plotH - (Math.min(yMax, Math.max(0, v)) / yMax) * plotH;

    let gridSvg = "";
    for (let i = 0; i <= tickCount; i++) {
      const val = Math.round((yMax / tickCount) * i);
      const y = yScale(val);
      gridSvg += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}"
              stroke="var(--border)" stroke-width="1" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end"
              fill="var(--text-muted)" font-size="11">${formatNumber(val, 0)}</text>
      `;
    }

    // Target Input & Target Output dashed reference lines
    let targetLinesSvg = "";
    const sameTargets =
      showInput && showOutput && targetInput > 0 && targetOutput > 0 && targetInput === targetOutput;

    if (sameTargets) {
      const ty = yScale(targetInput);
      targetLinesSvg += `
        <line x1="${pad.left}" y1="${ty}" x2="${width - pad.right}" y2="${ty}"
              stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="6 4" opacity="0.95" />
        <rect x="${width - pad.right - 146}" y="${Math.max(4, ty - 19)}" width="144" height="17" rx="4"
              fill="var(--warning-soft)" />
        <text x="${width - pad.right - 74}" y="${Math.max(16, ty - 7)}" text-anchor="middle"
              fill="var(--warning-text)" font-size="10" font-weight="700">Target In/Out: ${formatNumber(targetInput, 0)}${escapeHtml(unitSuffix)}</text>
      `;
    } else {
      if (showInput && targetInput > 0) {
        const ty = yScale(targetInput);
        targetLinesSvg += `
          <line x1="${pad.left}" y1="${ty}" x2="${width - pad.right}" y2="${ty}"
                stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="6 4" opacity="0.95" />
          <rect x="${pad.left + 6}" y="${Math.max(4, ty - 19)}" width="122" height="17" rx="4"
                fill="var(--warning-soft)" />
          <text x="${pad.left + 67}" y="${Math.max(16, ty - 7)}" text-anchor="middle"
                fill="var(--warning-text)" font-size="10" font-weight="700">Target Input: ${formatNumber(targetInput, 0)}${escapeHtml(unitSuffix)}</text>
        `;
      }
      if (showOutput && targetOutput > 0) {
        const ty = yScale(targetOutput);
        targetLinesSvg += `
          <line x1="${pad.left}" y1="${ty}" x2="${width - pad.right}" y2="${ty}"
                stroke="#10b981" stroke-width="1.8" stroke-dasharray="4 4" opacity="0.95" />
          <rect x="${width - pad.right - 134}" y="${Math.max(4, ty - 19)}" width="132" height="17" rx="4"
                fill="var(--success-soft)" />
          <text x="${width - pad.right - 68}" y="${Math.max(16, ty - 7)}" text-anchor="middle"
                fill="var(--success-text)" font-size="10" font-weight="700">Target Output: ${formatNumber(targetOutput, 0)}${escapeHtml(unitSuffix)}</text>
        `;
      }
    }

    const inpCoords = dayRows.map((d, i) => ({
      x: xScale(i),
      y: yScale(Number(d.input) || 0),
      val: Number(d.input) || 0,
      d,
    }));
    const outCoords = dayRows.map((d, i) => ({
      x: xScale(i),
      y: yScale(Number(d.output) || 0),
      val: Number(d.output) || 0,
      d,
    }));

    const buildPath = (coords) =>
      coords.length > 1
        ? coords
            .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
            .join(" ")
        : "";

    const inpPath = showInput ? buildPath(inpCoords) : "";
    const outPath = showOutput ? buildPath(outCoords) : "";

    let dotsSvg = "";
    dayRows.forEach((d, i) => {
      const cx = xScale(i);
      const inpVal = Number(d.input) || 0;
      const outVal = Number(d.output) || 0;
      const inpGap = targetInput > 0 ? inpVal - targetInput : null;
      const outGap = targetOutput > 0 ? outVal - targetOutput : null;

      const tip = `<strong>${escapeHtml(scopeLabel)} · ${escapeHtml(d.label)} (${escapeHtml(d.dateLabel)})</strong>
        ${showInput ? `Total Input: <b>${formatNumber(inpVal, 0)}${escapeHtml(unitSuffix)}</b>${targetInput > 0 ? ` (Target: ${formatNumber(targetInput, 0)}, ${inpGap >= 0 ? "+" : ""}${formatNumber(inpGap, 0)})` : ""}<br>` : ""}
        ${showOutput ? `Total Output: <b>${formatNumber(outVal, 0)}${escapeHtml(unitSuffix)}</b>${targetOutput > 0 ? ` (Target: ${formatNumber(targetOutput, 0)}, ${outGap >= 0 ? "+" : ""}${formatNumber(outGap, 0)})` : ""}<br>` : ""}
        ${d.inputComment ? `<span style="opacity:0.85">In Note:</span> ${escapeHtml(d.inputComment)}<br>` : ""}
        ${d.outputComment ? `<span style="opacity:0.85">Out Note:</span> ${escapeHtml(d.outputComment)}` : ""}`;

      if (showInput) {
        const c = inpCoords[i];
        const meetsInp = targetInput > 0 ? inpVal >= targetInput : inpVal > 0;
        const labelOffset = showOutput && Math.abs(c.y - outCoords[i].y) < 16 ? -14 : -10;
        dotsSvg += `
          <g class="chart-dot-interactive" tabindex="0" data-tooltip="${escapeHtml(tip)}">
            <circle cx="${c.x}" cy="${c.y}" r="13" fill="transparent" />
            <circle cx="${c.x}" cy="${c.y}" r="4.8" fill="${meetsInp ? escapeHtml(inputColor) : "#e11d48"}" stroke="var(--bg-elevated)" stroke-width="2" />
            <text x="${c.x}" y="${Math.max(12, c.y + labelOffset)}" text-anchor="middle"
                  fill="var(--text)" font-size="10" font-weight="700">${formatNumber(inpVal, 0)}</text>
          </g>
        `;
      }

      if (showOutput) {
        const c = outCoords[i];
        const meetsOut = targetOutput > 0 ? outVal >= targetOutput : outVal > 0;
        const collide = showInput && Math.abs(c.y - inpCoords[i].y) < 16;
        const labelY = collide ? Math.min(pad.top + plotH - 4, c.y + 16) : Math.max(12, c.y - 10);
        dotsSvg += `
          <g class="chart-dot-interactive" tabindex="0" data-tooltip="${escapeHtml(tip)}">
            <circle cx="${c.x}" cy="${c.y}" r="13" fill="transparent" />
            <circle cx="${c.x}" cy="${c.y}" r="4.8" fill="${meetsOut ? escapeHtml(outputColor) : "#f43f5e"}" stroke="var(--bg-elevated)" stroke-width="2" />
            <text x="${c.x}" y="${labelY}" text-anchor="middle"
                  fill="var(--success-text)" font-size="10" font-weight="700">${formatNumber(outVal, 0)}</text>
          </g>
        `;
      }

      dotsSvg += `
        <text x="${cx}" y="${pad.top + plotH + 19}" text-anchor="middle"
              fill="var(--text)" font-size="11.5" font-weight="700">${escapeHtml(d.short)}</text>
        <text x="${cx}" y="${pad.top + plotH + 34}" text-anchor="middle"
              fill="var(--text-muted)" font-size="10">${escapeHtml(d.dateLabel)}</text>
      `;
    });

    const legendHtml = [
      showInput
        ? `<span class="chart-legend-item"><span class="legend-swatch" style="background:${escapeHtml(inputColor)}"></span>Actual Input</span>`
        : "",
      showOutput
        ? `<span class="chart-legend-item"><span class="legend-swatch" style="background:${escapeHtml(outputColor)}"></span>Actual Output</span>`
        : "",
      showInput && targetInput > 0
        ? `<span class="chart-legend-item"><span class="legend-swatch" style="background:#f59e0b"></span>Target Input (${formatNumber(targetInput, 0)})</span>`
        : "",
      showOutput && targetOutput > 0
        ? `<span class="chart-legend-item"><span class="legend-swatch" style="background:#10b981;opacity:0.75"></span>Target Output (${formatNumber(targetOutput, 0)})</span>`
        : "",
    ]
      .filter(Boolean)
      .join("");

    container.innerHTML = `
      <div style="width:100%">
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Monday to Sunday Input and Output Target Trend Chart">
          ${gridSvg}
          ${targetLinesSvg}
          ${inpPath ? `<path d="${inpPath}" fill="none" stroke="${escapeHtml(inputColor)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ""}
          ${outPath ? `<path d="${outPath}" fill="none" stroke="${escapeHtml(outputColor)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ""}
          ${dotsSvg}
        </svg>
        <div class="chart-legend-inline">${legendHtml}</div>
      </div>
    `;

    bindInteractiveTooltips(container);
  }

  window.PulseCharts = {
    renderAttainmentBarChart,
    renderTrendLineChart,
    renderDonutChart,
    renderAwsWeeklyChart,
    renderAwsTargetTrendChart,
    bindInteractiveTooltips,
    hideTooltip,
  };
})();
