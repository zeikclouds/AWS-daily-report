/* ============================================================
   AWS DAILY REPORT — Data Store, Seed Data, Calculations & Exports
   ============================================================ */

(function () {
  "use strict";

  const STORAGE_KEY = "pulsehr_kpi_hub_v1";

  const AVATAR_COLORS = [
    "#4f46e5",
    "#0ea5e9",
    "#059669",
    "#d97706",
    "#e11d48",
    "#7c3aed",
    "#0d9488",
    "#db2777",
  ];

  const KPI_CATEGORIES = [
    {
      id: "sales_revenue",
      label: "Sales Revenue",
      unit: "$",
      isCurrency: true,
      defaultTarget: 50000,
      targetKey: "sales",
      color: "#4f46e5",
    },
    {
      id: "deals_closed",
      label: "Deals Closed",
      unit: "deals",
      isCurrency: false,
      defaultTarget: 15,
      targetKey: "deals",
      color: "#0ea5e9",
    },
    {
      id: "quality_score",
      label: "Quality Score",
      unit: "%",
      isCurrency: false,
      defaultTarget: 92,
      targetKey: "quality",
      color: "#059669",
    },
    {
      id: "csat_score",
      label: "Customer Satisfaction",
      unit: "pts",
      isCurrency: false,
      defaultTarget: 90,
      targetKey: "csat",
      color: "#f59e0b",
    },
    {
      id: "units_delivered",
      label: "Units / Tasks Delivered",
      unit: "units",
      isCurrency: false,
      defaultTarget: 40,
      targetKey: "deals",
      color: "#8b5cf6",
    },
    {
      id: "custom",
      label: "Custom Metric",
      unit: "pts",
      isCurrency: false,
      defaultTarget: 100,
      targetKey: null,
      color: "#ec4899",
    },
  ];

  const AWS_DAYS = [
    { key: "fri", label: "Friday", short: "Friday", offset: 0 },
    { key: "sat", label: "Saturday", short: "Sat", offset: 1 },
    { key: "sun", label: "Sunday", short: "Sun", offset: 2 },
    { key: "mon", label: "Monday", short: "Monday", offset: 3 },
    { key: "tue", label: "Tuesday", short: "Tues", offset: 4 },
    { key: "wed", label: "Wednesday", short: "Wed", offset: 5 },
    { key: "thu", label: "Thursday", short: "Thursday", offset: 6 },
  ];

  const AWS_MON_SUN_DAYS = [
    { key: "mon", label: "Monday", short: "Monday", offset: 0 },
    { key: "tue", label: "Tuesday", short: "Tues", offset: 1 },
    { key: "wed", label: "Wednesday", short: "Wed", offset: 2 },
    { key: "thu", label: "Thursday", short: "Thursday", offset: 3 },
    { key: "fri", label: "Friday", short: "Friday", offset: 4 },
    { key: "sat", label: "Saturday", short: "Sat", offset: 5 },
    { key: "sun", label: "Sunday", short: "Sun", offset: 6 },
  ];

  const AWS_PROJECTS = [
    { id: "headnode_l10", name: "Headnode L10", short: "Headnode L10", color: "#6366f1" },
    { id: "jbog_l10", name: "Jbog L10", short: "Jbog L10", color: "#0ea5e9" },
    { id: "teton3pds_rack_l11", name: "Teton3pds Rack L11", short: "Teton3pds Rack L11", color: "#f59e0b" },
    { id: "cm_sw_l10", name: "CM SW L10", short: "CM SW L10", color: "#ec4899" },
  ];

  function getAwsProjectMeta(projectId) {
    return AWS_PROJECTS.find((p) => p.id === projectId) || null;
  }

  function createEmptyAwsDays() {
    const days = {};
    AWS_DAYS.forEach((d) => {
      days[d.key] = {
        input: 0,
        inputComment: "",
        output: 0,
        outputComment: "",
      };
    });
    return days;
  }

  function toIsoDate(dt) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addDaysIso(isoStr, days) {
    const dt = parseLocalDate(isoStr);
    if (!dt) return isoStr;
    dt.setDate(dt.getDate() + days);
    return toIsoDate(dt);
  }

  function getFridayStartIso(dateOrIso) {
    let dt;
    if (typeof dateOrIso === "string") {
      dt = parseLocalDate(dateOrIso) || new Date();
    } else if (dateOrIso instanceof Date) {
      dt = new Date(dateOrIso.getFullYear(), dateOrIso.getMonth(), dateOrIso.getDate());
    } else {
      const now = new Date();
      dt = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
    // JS getDay(): Sun=0, Mon=1, Tue=2, Wed=3, Thu=4, Fri=5, Sat=6
    const daysSinceFriday = (dt.getDay() + 2) % 7;
    dt.setDate(dt.getDate() - daysSinceFriday);
    return toIsoDate(dt);
  }

  function getMondayStartIso(dateOrIso) {
    let dt;
    if (typeof dateOrIso === "string") {
      dt = parseLocalDate(dateOrIso) || new Date();
    } else if (dateOrIso instanceof Date) {
      dt = new Date(dateOrIso.getFullYear(), dateOrIso.getMonth(), dateOrIso.getDate());
    } else {
      const now = new Date();
      dt = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
    // JS getDay(): Sun=0, Mon=1, Tue=2, Wed=3, Thu=4, Fri=5, Sat=6
    const daysSinceMonday = (dt.getDay() + 6) % 7;
    dt.setDate(dt.getDate() - daysSinceMonday);
    return toIsoDate(dt);
  }

  function formatWeekRange(fridayIso) {
    const startDt = parseLocalDate(fridayIso);
    const endIso = addDaysIso(fridayIso, 6);
    const endDt = parseLocalDate(endIso);
    if (!startDt || !endDt) return fridayIso;
    const sameYear = startDt.getFullYear() === endDt.getFullYear();
    const startStr = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      ...(sameYear ? {} : { year: "numeric" }),
    }).format(startDt);
    const endStr = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(endDt);
    return `${startStr} – ${endStr}`;
  }

  function createEmptyAwsWeek(fridayIso) {
    const projects = {};
    AWS_PROJECTS.forEach((p) => {
      projects[p.id] = createEmptyAwsDays();
    });
    return { weekStart: fridayIso, projects };
  }

  function ensureWeekProjects(week) {
    if (!week) return createEmptyAwsWeek(getFridayStartIso(new Date()));
    if (!week.projects || typeof week.projects !== "object") {
      week.projects = {};
    }
    AWS_PROJECTS.forEach((p) => {
      if (!week.projects[p.id] || typeof week.projects[p.id] !== "object") {
        week.projects[p.id] = createEmptyAwsDays();
      } else {
        AWS_DAYS.forEach((d) => {
          if (!week.projects[p.id][d.key]) {
            week.projects[p.id][d.key] = {
              input: 0,
              inputComment: "",
              output: 0,
              outputComment: "",
            };
          }
        });
      }
    });
    return week;
  }

  function getAwsProjectDays(week, projectId) {
    const safeWeek = ensureWeekProjects(week);
    if (projectId && projectId !== "all" && safeWeek.projects[projectId]) {
      return safeWeek.projects[projectId];
    }
    // Combined across all 3 projects
    const combined = {};
    AWS_DAYS.forEach((d) => {
      let input = 0;
      let output = 0;
      const inputParts = [];
      const outputParts = [];
      const byProject = [];

      AWS_PROJECTS.forEach((p) => {
        const cell = safeWeek.projects[p.id][d.key] || {};
        const inp = Number(cell.input) || 0;
        const out = Number(cell.output) || 0;
        input += inp;
        output += out;
        byProject.push({
          projectId: p.id,
          name: p.name,
          color: p.color,
          input: inp,
          inputComment: String(cell.inputComment || ""),
          output: out,
          outputComment: String(cell.outputComment || ""),
        });
        if (inp > 0 || cell.inputComment) {
          inputParts.push(
            `${p.name}: ${inp}${cell.inputComment ? ` (${cell.inputComment})` : ""}`
          );
        }
        if (out > 0 || cell.outputComment) {
          outputParts.push(
            `${p.name}: ${out}${cell.outputComment ? ` (${cell.outputComment})` : ""}`
          );
        }
      });

      combined[d.key] = {
        input,
        inputComment: inputParts.join(" | "),
        output,
        outputComment: outputParts.join(" | "),
        byProject,
      };
    });
    return combined;
  }

  function getAwsWeekTotals(week, projectId) {
    const daysMap = getAwsProjectDays(week, projectId || "all");
    let totalInput = 0;
    let totalOutput = 0;
    let peakDay = null;
    let peakInput = -1;

    AWS_DAYS.forEach((d) => {
      const cell = daysMap[d.key] || {};
      const inp = Number(cell.input) || 0;
      const out = Number(cell.output) || 0;
      totalInput += inp;
      totalOutput += out;
      if (inp > peakInput) {
        peakInput = inp;
        peakDay = { ...d, input: inp, output: out, inputComment: cell.inputComment || "" };
      }
    });

    const completionPct =
      totalInput > 0 ? Math.round((totalOutput / totalInput) * 1000) / 10 : 0;

    return {
      totalInput,
      totalOutput,
      avgInput: Math.round((totalInput / 7) * 10) / 10,
      avgOutput: Math.round((totalOutput / 7) * 10) / 10,
      net: totalOutput - totalInput,
      completionPct,
      peakDay,
    };
  }

  function getDefaultAwsWeeks() {
    const currentFri = getFridayStartIso(new Date());
    const prevFri = addDaysIso(currentFri, -7);

    return [
      {
        weekStart: currentFri,
        projects: {
          headnode_l10: {
            fri: {
              input: 48,
              inputComment: "Headnode L10 Friday full shift intake",
              output: 46,
              outputComment: "46 passed burn-in; 2 pending BIOS flash",
            },
            sat: {
              input: 36,
              inputComment: "Weekend Headnode L10 build queue",
              output: 36,
              outputComment: "All 36 Headnode L10 units completed",
            },
            sun: {
              input: 32,
              inputComment: "Sunday Headnode L10 diagnostics batch",
              output: 30,
              outputComment: "2 units held for NIC cable replacement",
            },
            mon: {
              input: 48,
              inputComment: "Monday Headnode L10 plan fully loaded",
              output: 48,
              outputComment: "100% tested and moved to packing",
            },
            tue: {
              input: 44,
              inputComment: "Tuesday Headnode L10 assembly wave",
              output: 42,
              outputComment: "2 units awaiting thermal paste rework",
            },
            wed: {
              input: 48,
              inputComment: "Wednesday Headnode L10 target batch",
              output: 48,
              outputComment: "Cleared QA with zero defects",
            },
            thu: {
              input: 52,
              inputComment: "Thursday closeout + rush Headnode L10 units",
              output: 50,
              outputComment: "50 shipped; 2 rolled to Friday",
            },
          },
          jbog_l10: {
            fri: {
              input: 160,
              inputComment: "Jbog L10 standard Friday lot received",
              output: 156,
              outputComment: "4 chassis held for fan module check",
            },
            sat: {
              input: 120,
              inputComment: "Saturday Jbog L10 weekend shift batch",
              output: 120,
              outputComment: "Weekend batch 100% cleared",
            },
            sun: {
              input: 100,
              inputComment: "Sunday Jbog L10 staging & testing",
              output: 96,
              outputComment: "4 units waiting Monday firmware check",
            },
            mon: {
              input: 185,
              inputComment: "Monday high-volume Jbog L10 intake",
              output: 178,
              outputComment: "Line 2 ran overtime to hit 96%",
            },
            tue: {
              input: 170,
              inputComment: "Tuesday Jbog L10 production wave",
              output: 168,
              outputComment: "2 units in retest queue",
            },
            wed: {
              input: 180,
              inputComment: "Wednesday Jbog L10 batch",
              output: 180,
              outputComment: "All 180 Jbog L10 units passed",
            },
            thu: {
              input: 210,
              inputComment: "Thursday weekly cutoff Jbog L10 surge",
              output: 205,
              outputComment: "5 carryovers scheduled for next Friday",
            },
          },
          teton3pds_rack_l11: {
            fri: {
              input: 32,
              inputComment: "Teton3pds Rack L11 integration batch #1",
              output: 30,
              outputComment: "2 racks awaiting final cable dress",
            },
            sat: {
              input: 24,
              inputComment: "Saturday Teton3pds Rack L11 power-on tests",
              output: 24,
              outputComment: "All 24 racks passed L11 test",
            },
            sun: {
              input: 20,
              inputComment: "Sunday Teton3pds Rack L11 validation",
              output: 19,
              outputComment: "1 rack flagged for PDU check",
            },
            mon: {
              input: 40,
              inputComment: "Full Monday Teton3pds Rack L11 capacity",
              output: 38,
              outputComment: "38 ready for dock; 2 finishing test",
            },
            tue: {
              input: 36,
              inputComment: "Tuesday Teton3pds Rack L11 rack build",
              output: 35,
              outputComment: "1 rack in optical transceiver swap",
            },
            wed: {
              input: 38,
              inputComment: "Wednesday Teton3pds Rack L11 wave",
              output: 38,
              outputComment: "100% cleared and signed off",
            },
            thu: {
              input: 42,
              inputComment: "Thursday priority Teton3pds Rack L11 shipment",
              output: 40,
              outputComment: "Weekly shipping target achieved",
            },
          },
          cm_sw_l10: {
            fri: {
              input: 380,
              inputComment: "CM SW L10 Friday switch intake batch #1",
              output: 368,
              outputComment: "12 switches held for port diagnostics",
            },
            sat: {
              input: 290,
              inputComment: "Saturday CM SW L10 weekend shift queue",
              output: 290,
              outputComment: "All 290 CM SW L10 units cleared QA",
            },
            sun: {
              input: 240,
              inputComment: "Sunday CM SW L10 firmware validation run",
              output: 232,
              outputComment: "8 units queued for Monday reflash",
            },
            mon: {
              input: 420,
              inputComment: "Monday CM SW L10 peak production wave",
              output: 410,
              outputComment: "98% passed burn-in and moved to pack",
            },
            tue: {
              input: 395,
              inputComment: "Tuesday CM SW L10 assembly & testing",
              output: 390,
              outputComment: "5 units pending optical port check",
            },
            wed: {
              input: 410,
              inputComment: "Wednesday CM SW L10 scheduled batch",
              output: 410,
              outputComment: "100% tested with zero defects",
            },
            thu: {
              input: 450,
              inputComment: "Thursday weekly cutoff CM SW L10 closeout",
              output: 442,
              outputComment: "442 shipped; 8 rolled to Friday",
            },
          },
        },
      },
      {
        weekStart: prevFri,
        projects: {
          headnode_l10: {
            fri: { input: 42, inputComment: "Previous Fri Headnode L10 lot", output: 40, outputComment: "2 held for retest" },
            sat: { input: 30, inputComment: "Weekend run", output: 30, outputComment: "Complete" },
            sun: { input: 28, inputComment: "Sunday shift", output: 27, outputComment: "1 pending QA" },
            mon: { input: 46, inputComment: "Monday intake", output: 45, outputComment: "98% complete" },
            tue: { input: 44, inputComment: "Tuesday build", output: 44, outputComment: "All passed" },
            wed: { input: 48, inputComment: "Mid-week peak", output: 46, outputComment: "2 delayed" },
            thu: { input: 48, inputComment: "Thursday closeout", output: 48, outputComment: "100% shipped" },
          },
          jbog_l10: {
            fri: { input: 145, inputComment: "Prev Fri Jbog L10 intake", output: 140, outputComment: "5 pending burn-in" },
            sat: { input: 110, inputComment: "Saturday Jbog L10", output: 110, outputComment: "Cleared" },
            sun: { input: 95, inputComment: "Sunday Jbog L10", output: 92, outputComment: "3 held" },
            mon: { input: 165, inputComment: "Monday Jbog L10", output: 160, outputComment: "5 rework" },
            tue: { input: 160, inputComment: "Tuesday Jbog L10", output: 160, outputComment: "All passed" },
            wed: { input: 175, inputComment: "Wednesday Jbog L10", output: 170, outputComment: "5 deferred" },
            thu: { input: 190, inputComment: "Thursday Jbog L10 cutoff", output: 186, outputComment: "Target hit" },
          },
          teton3pds_rack_l11: {
            fri: { input: 26, inputComment: "Prev Fri L11 racks", output: 25, outputComment: "1 cable check" },
            sat: { input: 20, inputComment: "Weekend L11 racks", output: 20, outputComment: "Cleared" },
            sun: { input: 18, inputComment: "Sunday L11 racks", output: 18, outputComment: "Cleared" },
            mon: { input: 34, inputComment: "Monday L11 racks", output: 32, outputComment: "2 pending test" },
            tue: { input: 32, inputComment: "Tuesday L11 racks", output: 32, outputComment: "100% complete" },
            wed: { input: 36, inputComment: "Wednesday L11 racks", output: 35, outputComment: "1 QA hold" },
            thu: { input: 38, inputComment: "Thursday L11 racks", output: 38, outputComment: "Shipped on time" },
          },
          cm_sw_l10: {
            fri: { input: 340, inputComment: "Prev Fri CM SW L10 batch", output: 332, outputComment: "8 pending port check" },
            sat: { input: 260, inputComment: "Saturday CM SW L10", output: 260, outputComment: "Cleared" },
            sun: { input: 215, inputComment: "Sunday CM SW L10", output: 210, outputComment: "5 deferred" },
            mon: { input: 390, inputComment: "Monday CM SW L10", output: 382, outputComment: "8 rework" },
            tue: { input: 375, inputComment: "Tuesday CM SW L10", output: 375, outputComment: "100% complete" },
            wed: { input: 400, inputComment: "Wednesday CM SW L10", output: 394, outputComment: "6 QA hold" },
            thu: { input: 430, inputComment: "Thursday CM SW L10 cutoff", output: 425, outputComment: "Weekly goal met" },
          },
        },
      },
    ];
  }

  function getAwsDayKeyForDate(dateIso) {
    const dt = parseLocalDate(dateIso);
    if (!dt) return "fri";
    const idx = (dt.getDay() + 2) % 7;
    return AWS_DAYS[idx].key;
  }

  function diffDaysIso(fromIso, toIso) {
    const a = parseLocalDate(fromIso);
    const b = parseLocalDate(toIso);
    if (!a || !b) return 0;
    return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
  }

  function getDefaultAwsRetention() {
    return {
      enabled: true,
      retentionDays: 30,
      cycleStartDate: getTodayIso(),
      lastClearedAt: null,
    };
  }

  function buildAwsHistoryFromWeeks(awsWeeks) {
    const history = [];
    const todayIso = getTodayIso();
    (awsWeeks || []).forEach((week) => {
      ensureWeekProjects(week);
      AWS_PROJECTS.forEach((p) => {
        AWS_DAYS.forEach((d) => {
          const dateIso = addDaysIso(week.weekStart, d.offset);
          // Only pre-log dates up to today so future days in current week aren't marked already saved
          if (dateIso > todayIso) return;
          const cell = week.projects[p.id][d.key];
          if (!cell) return;
          if ((Number(cell.input) || 0) > 0 || (Number(cell.output) || 0) > 0 || cell.inputComment || cell.outputComment) {
            history.push({
              id: `awsh_${dateIso}_${p.id}`,
              date: dateIso,
              weekStart: week.weekStart,
              dayKey: d.key,
              projectId: p.id,
              input: Number(cell.input) || 0,
              inputComment: String(cell.inputComment || ""),
              output: Number(cell.output) || 0,
              outputComment: String(cell.outputComment || ""),
              savedAt: `${dateIso}T17:30:00`,
            });
          }
        });
      });
    });
    history.sort((a, b) => b.date.localeCompare(a.date));
    return history;
  }

  function upsertAwsHistoryEntry(stateObj, entry) {
    if (!Array.isArray(stateObj.awsHistory)) stateObj.awsHistory = [];
    const dateIso = entry.date;
    const projectId = entry.projectId;
    const weekStart = getFridayStartIso(dateIso);
    const dayKey = getAwsDayKeyForDate(dateIso);
    const id = `awsh_${dateIso}_${projectId}`;

    const record = {
      id,
      date: dateIso,
      weekStart,
      dayKey,
      projectId,
      input: Number(entry.input) || 0,
      inputComment: String(entry.inputComment || "").trim(),
      output: Number(entry.output) || 0,
      outputComment: String(entry.outputComment || "").trim(),
      savedAt: new Date().toISOString(),
    };

    const idx = stateObj.awsHistory.findIndex(
      (h) => h.date === dateIso && h.projectId === projectId
    );
    if (idx !== -1) {
      stateObj.awsHistory[idx] = record;
    } else {
      stateObj.awsHistory.unshift(record);
    }
    stateObj.awsHistory.sort((a, b) =>
      b.date === a.date
        ? String(b.savedAt || "").localeCompare(String(a.savedAt || ""))
        : b.date.localeCompare(a.date)
    );
    return record;
  }

  function pruneExpiredAwsData(stateObj) {
    if (!stateObj.awsRetention || typeof stateObj.awsRetention !== "object") {
      stateObj.awsRetention = getDefaultAwsRetention();
    }
    const ret = stateObj.awsRetention;
    const daysLimit = Number(ret.retentionDays) || 30;
    const today = getTodayIso();

    if (!ret.cycleStartDate) {
      ret.cycleStartDate = today;
    }

    if (!ret.enabled) {
      return { cleared: false, removedHistory: 0, removedWeeks: 0, cycleReset: false };
    }

    // 1. Full 1-month cycle reset check (every 30 days)
    const elapsedSinceCycleStart = diffDaysIso(ret.cycleStartDate, today);
    if (elapsedSinceCycleStart >= daysLimit) {
      const removedHistory = Array.isArray(stateObj.awsHistory)
        ? stateObj.awsHistory.length
        : 0;
      const removedWeeks = Array.isArray(stateObj.awsWeeks)
        ? stateObj.awsWeeks.length
        : 0;
      stateObj.awsWeeks = [createEmptyAwsWeek(getFridayStartIso(today))];
      stateObj.awsHistory = [];
      ret.cycleStartDate = today;
      ret.lastClearedAt = new Date().toISOString();
      return {
        cleared: true,
        removedHistory,
        removedWeeks,
        cycleReset: true,
      };
    }

    // 2. Rolling per-entry expiration (remove individual entries/weeks older than 30 days)
    const beforeHist = Array.isArray(stateObj.awsHistory)
      ? stateObj.awsHistory.length
      : 0;
    stateObj.awsHistory = (stateObj.awsHistory || []).filter(
      (h) => diffDaysIso(h.date, today) < daysLimit
    );
    const removedHistory = beforeHist - stateObj.awsHistory.length;

    const beforeWeeks = Array.isArray(stateObj.awsWeeks)
      ? stateObj.awsWeeks.length
      : 0;
    stateObj.awsWeeks = (stateObj.awsWeeks || []).filter((w) => {
      const weekEnd = addDaysIso(w.weekStart, 6);
      return diffDaysIso(weekEnd, today) < daysLimit;
    });
    const removedWeeks = beforeWeeks - stateObj.awsWeeks.length;

    if (removedHistory > 0 || removedWeeks > 0) {
      ret.lastClearedAt = new Date().toISOString();
    }

    return {
      cleared: removedHistory > 0 || removedWeeks > 0,
      removedHistory,
      removedWeeks,
      cycleReset: false,
    };
  }

  function clearAllAwsDataNow(stateObj) {
    const today = getTodayIso();
    stateObj.awsWeeks = [createEmptyAwsWeek(getFridayStartIso(today))];
    stateObj.awsHistory = [];
    if (!stateObj.awsRetention || typeof stateObj.awsRetention !== "object") {
      stateObj.awsRetention = getDefaultAwsRetention();
    }
    stateObj.awsRetention.cycleStartDate = today;
    stateObj.awsRetention.lastClearedAt = new Date().toISOString();
  }

  function getCategoryMeta(categoryId) {
    return (
      KPI_CATEGORIES.find((c) => c.id === categoryId) ||
      KPI_CATEGORIES[KPI_CATEGORIES.length - 1]
    );
  }

  const DAILY_AWS_SHIFTS = {
    day: {
      key: "day",
      label: "DAY SHIFT",
      shortLabel: "Day Shift",
      timeRange: "8:00 AM – 8:00 PM",
      shortTime: "8AM – 8PM",
    },
    night: {
      key: "night",
      label: "NIGHT SHIFT",
      shortLabel: "Night Shift",
      timeRange: "8:00 PM – 8:00 AM",
      shortTime: "8PM – 8AM",
    },
  };

  function getCurrentShiftKey() {
    const hour = new Date().getHours();
    return hour >= 8 && hour < 20 ? "day" : "night";
  }

  function getDailyAwsShiftMeta(shiftKey) {
    return shiftKey === "night" ? DAILY_AWS_SHIFTS.night : DAILY_AWS_SHIFTS.day;
  }

  const GEN6_DAY_HOURS = [
    "8 - 9 AM",
    "9 - 10 AM",
    "10 - 11 AM",
    "11 - 12 PM",
    "12 - 1 PM",
    "1 - 2 PM",
    "2 - 3 PM",
    "3 - 4 PM",
    "4 - 5 PM",
    "5 - 6 PM",
    "6 - 7 PM",
    "7 - 8 PM",
  ];

  const GEN6_NIGHT_HOURS = [
    "8 - 9 PM",
    "9 - 10 PM",
    "10 - 11 PM",
    "11 - 12 AM",
    "12 - 1 AM",
    "1 - 2 AM",
    "2 - 3 AM",
    "3 - 4 AM",
    "4 - 5 AM",
    "5 - 6 AM",
    "6 - 7 AM",
    "7 - 8 AM",
  ];

  const GEN6_HOURS = GEN6_DAY_HOURS;

  function createDefaultGen6Shift(team, shiftKey) {
    const hourLabels = shiftKey === "night" ? GEN6_NIGHT_HOURS : GEN6_DAY_HOURS;
    return {
      team: team || "A",
      partNo: "B91.11X01.001N / B91.11X01.001P",
      hours: hourLabels.map((label) => ({
        hour: label,
        value: "",
        remarks: "",
      })),
    };
  }

  function createDefaultGen6Data() {
    return {
      day: createDefaultGen6Shift("A", "day"),
      night: createDefaultGen6Shift("B", "night"),
    };
  }

  function normalizeGen6ShiftHourLabels(shiftObj, shiftKey) {
    if (!shiftObj || !Array.isArray(shiftObj.hours)) return;
    const labels = shiftKey === "night" ? GEN6_NIGHT_HOURS : GEN6_DAY_HOURS;
    shiftObj.hours.forEach((h, idx) => {
      if (idx < labels.length && typeof h.hour === "string" && /AM\/PM|PM\/AM/i.test(h.hour)) {
        h.hour = labels[idx];
      }
    });
  }

  function ensureDailyAwsGen6(report) {
    if (!report) return createDefaultGen6Data();
    if (!report.gen6 || typeof report.gen6 !== "object") {
      report.gen6 = createDefaultGen6Data();
    }
    if (!report.gen6.day || !Array.isArray(report.gen6.day.hours)) {
      report.gen6.day = createDefaultGen6Shift("A", "day");
    } else {
      normalizeGen6ShiftHourLabels(report.gen6.day, "day");
    }
    if (!report.gen6.night || !Array.isArray(report.gen6.night.hours)) {
      report.gen6.night = createDefaultGen6Shift("B", "night");
    } else {
      normalizeGen6ShiftHourLabels(report.gen6.night, "night");
    }
    return report.gen6;
  }

  function calcGen6Totals(report) {
    const g6 = ensureDailyAwsGen6(report);
    const sumHours = (shiftObj) =>
      (shiftObj.hours || []).reduce((acc, h) => {
        if (h.value === "" || h.value === null || h.value === undefined) return acc;
        const n = Number(h.value);
        return acc + (Number.isFinite(n) ? n : 0);
      }, 0);
    const dayTotal = Math.round(sumHours(g6.day) * 100) / 100;
    const nightTotal = Math.round(sumHours(g6.night) * 100) / 100;
    return {
      dayTotal,
      nightTotal,
      grandTotal: Math.round((dayTotal + nightTotal) * 100) / 100,
    };
  }

  function createDefaultTestingStatusData() {
    return {
      tetonRows: [
        { id: "ts_t1", name: "Teto3 L11", capacity: 40, currentTesting: 10, pendingRetest: "", pendingPotWt: "", rnFailedBlade: "" },
        { id: "ts_t2", name: "Headnode L10", capacity: 48, currentTesting: 48, pendingRetest: "", pendingPotWt: "", rnFailedBlade: "" },
        { id: "ts_t3", name: "Jbog L10", capacity: 256, currentTesting: 160, pendingRetest: "", pendingPotWt: "", rnFailedBlade: "" },
        { id: "ts_t4", name: "CM SW L10", capacity: 400, currentTesting: 600, pendingRetest: "", pendingPotWt: "", rnFailedBlade: "" },
      ],
      nonTetonRows: [
        { id: "ts_n1", name: "Ambrose", capacity: 14, currentTesting: 10, pendingRetest: "", pendingPotWt: "", rnFailedBlade: "" },
        { id: "ts_n2", name: "BF21", capacity: 14, currentTesting: 10, pendingRetest: "", pendingPotWt: "", rnFailedBlade: "" },
        { id: "ts_n3", name: "Nanaka", capacity: 14, currentTesting: 10, pendingRetest: "", pendingPotWt: "", rnFailedBlade: "" },
        { id: "ts_n4", name: "Penrose", capacity: 14, currentTesting: 10, pendingRetest: "", pendingPotWt: "", rnFailedBlade: "" },
      ],
    };
  }

  function createDefaultDailyAwsShiftData(shiftKey) {
    return {
      tetonRows: [
        { id: "t1", name: "Teto3 L11", capacity: 40, plan: 10, actual: "" },
        { id: "t2", name: "Headnode L10", capacity: 48, plan: 48, actual: "" },
        { id: "t3", name: "Jbog L10", capacity: 256, plan: 160, actual: "" },
        { id: "t4", name: "CM SW L10", capacity: 400, plan: 600, actual: "" },
      ],
      nonTetonRows: [
        { id: "n1", name: "Ambrose", capacity: 14, plan: 10, actual: "" },
        { id: "n2", name: "BF21", capacity: 14, plan: 10, actual: "" },
        { id: "n3", name: "Nanaka", capacity: 14, plan: 10, actual: "" },
        { id: "n4", name: "Penrose", capacity: 14, plan: 10, actual: "" },
      ],
      testingStatus: createDefaultTestingStatusData(),
      blockersAdo: "",
      blockersAdoImages: [],
      handoverTo: shiftKey === "night" ? "DAY SHIFT" : "NIGHT SHIFT",
      handoverText: "",
    };
  }

  function ensureDailyAwsShifts(report) {
    if (!report || typeof report !== "object") {
      return {
        day: createDefaultDailyAwsShiftData("day"),
        night: createDefaultDailyAwsShiftData("night"),
      };
    }
    if (!report.shifts || typeof report.shifts !== "object") {
      const migratedDay = createDefaultDailyAwsShiftData("day");
      if (Array.isArray(report.tetonRows)) migratedDay.tetonRows = report.tetonRows;
      if (Array.isArray(report.nonTetonRows)) migratedDay.nonTetonRows = report.nonTetonRows;
      if (
        report.testingStatus &&
        typeof report.testingStatus === "object" &&
        Array.isArray(report.testingStatus.tetonRows) &&
        Array.isArray(report.testingStatus.nonTetonRows)
      ) {
        migratedDay.testingStatus = report.testingStatus;
      }
      report.shifts = {
        day: migratedDay,
        night: createDefaultDailyAwsShiftData("night"),
      };
    }
    ["day", "night"].forEach((key) => {
      const def = createDefaultDailyAwsShiftData(key);
      if (!report.shifts[key] || typeof report.shifts[key] !== "object") {
        report.shifts[key] = def;
      } else {
        if (!Array.isArray(report.shifts[key].tetonRows)) {
          report.shifts[key].tetonRows = def.tetonRows;
        }
        if (!Array.isArray(report.shifts[key].nonTetonRows)) {
          report.shifts[key].nonTetonRows = def.nonTetonRows;
        }
        if (
          !report.shifts[key].testingStatus ||
          typeof report.shifts[key].testingStatus !== "object" ||
          !Array.isArray(report.shifts[key].testingStatus.tetonRows) ||
          !Array.isArray(report.shifts[key].testingStatus.nonTetonRows)
        ) {
          report.shifts[key].testingStatus = def.testingStatus;
        }
        if (typeof report.shifts[key].blockersAdo !== "string") {
          report.shifts[key].blockersAdo = "";
        }
        if (!Array.isArray(report.shifts[key].blockersAdoImages)) {
          report.shifts[key].blockersAdoImages = [];
        }
        if (
          report.shifts[key].handoverTo !== "DAY SHIFT" &&
          report.shifts[key].handoverTo !== "NIGHT SHIFT"
        ) {
          report.shifts[key].handoverTo = def.handoverTo;
        }
        if (typeof report.shifts[key].handoverText !== "string") {
          report.shifts[key].handoverText = "";
        }
      }
    });
    return report.shifts;
  }

  function getDailyAwsShiftRecord(report, shiftKey) {
    const shifts = ensureDailyAwsShifts(report);
    return shiftKey === "night" ? shifts.night : shifts.day;
  }

  function ensureDailyAwsTestingStatus(report, shiftKey) {
    if (!report) return createDefaultTestingStatusData();
    const shiftRec = getDailyAwsShiftRecord(report, shiftKey || "day");
    if (
      !shiftRec.testingStatus ||
      typeof shiftRec.testingStatus !== "object" ||
      !Array.isArray(shiftRec.testingStatus.tetonRows) ||
      !Array.isArray(shiftRec.testingStatus.nonTetonRows)
    ) {
      shiftRec.testingStatus = createDefaultTestingStatusData();
    }
    return shiftRec.testingStatus;
  }

  function calcTestingStatusTotals(report, shiftKey) {
    const ts = ensureDailyAwsTestingStatus(report, shiftKey);
    const all = [...ts.tetonRows, ...ts.nonTetonRows];
    const sumField = (field) =>
      all.reduce((acc, r) => {
        if (r[field] === "" || r[field] === null || r[field] === undefined) return acc;
        const n = Number(r[field]);
        return acc + (Number.isFinite(n) ? n : 0);
      }, 0);
    return {
      capacity: sumField("capacity"),
      currentTesting: sumField("currentTesting"),
      pendingRetest: sumField("pendingRetest"),
      pendingPotWt: sumField("pendingPotWt"),
      rnFailedBlade: sumField("rnFailedBlade"),
    };
  }

  function createDefaultDailyAwsReport(dateIso) {
    return {
      date: dateIso || getTodayIso(),
      shifts: {
        day: createDefaultDailyAwsShiftData("day"),
        night: createDefaultDailyAwsShiftData("night"),
      },
      gen6: createDefaultGen6Data(),
    };
  }

  function calcDailyAwsRowMetrics(row, decimals) {
    const plan = Number(row.plan) || 0;
    const hasActual = row.actual !== "" && row.actual !== null && row.actual !== undefined;
    const actualNum = hasActual ? Number(row.actual) || 0 : 0;
    const gap = Math.round((plan - actualNum) * 100) / 100;
    const pct = plan > 0 ? (actualNum / plan) * 100 : 0;
    const pctDisplay =
      decimals === 1 ? `${pct.toFixed(1)}%` : `${Math.round(pct)}%`;
    return { plan, actualNum, hasActual, gap, pct, pctDisplay };
  }

  function calcDailyAwsTotals(report, shiftKey) {
    const shiftRec = getDailyAwsShiftRecord(report, shiftKey || "day");
    const all = [
      ...(shiftRec && Array.isArray(shiftRec.tetonRows) ? shiftRec.tetonRows : []),
      ...(shiftRec && Array.isArray(shiftRec.nonTetonRows) ? shiftRec.nonTetonRows : []),
    ];
    let capacity = 0;
    let plan = 0;
    let actual = 0;
    all.forEach((r) => {
      capacity += Number(r.capacity) || 0;
      plan += Number(r.plan) || 0;
      if (r.actual !== "" && r.actual !== null && r.actual !== undefined) {
        actual += Number(r.actual) || 0;
      }
    });
    const gap = Math.round((plan - actual) * 100) / 100;
    const pct = plan > 0 ? Math.round((actual / plan) * 1000) / 10 : 0;
    return { capacity, plan, actual, gap, pct };
  }

  function getDefaultDailyAwsReports() {
    const today = getTodayIso();
    return {
      [today]: createDefaultDailyAwsReport(today),
    };
  }

  function getDefaultAwsProjectTargets() {
    return {
      headnode_l10: { input: 48, output: 48 },
      jbog_l10: { input: 256, output: 256 },
      teton3pds_rack_l11: { input: 40, output: 40 },
      cm_sw_l10: { input: 400, output: 400 },
    };
  }

  function ensureAwsProjectTargets(settings) {
    const def = getDefaultAwsProjectTargets();
    if (!settings || typeof settings !== "object") return def;
    if (!settings.projectTargets || typeof settings.projectTargets !== "object") {
      settings.projectTargets = def;
      return settings.projectTargets;
    }
    AWS_PROJECTS.forEach((p) => {
      const cur = settings.projectTargets[p.id];
      if (!cur || typeof cur !== "object") {
        settings.projectTargets[p.id] = { ...(def[p.id] || { input: 0, output: 0 }) };
      } else {
        if (cur.input === undefined || cur.input === null) cur.input = def[p.id]?.input ?? 0;
        if (cur.output === undefined || cur.output === null) cur.output = def[p.id]?.output ?? 0;
      }
    });
    return settings.projectTargets;
  }

  function getDefaultAwsGraphSettings() {
    return {
      title: "AWS Project — Total Input Graph (Friday to Thursday)",
      defaultMode: "both",
      inputColor: "#6366f1",
      outputColor: "#10b981",
      yAxisMax: "",
      targetLine: "",
      showValues: true,
      unit: "",
      projectTargets: getDefaultAwsProjectTargets(),
    };
  }

  const SESSION_KEY = "pulsehr_session_account_v1";

  const TETON3_TEST_BAYS = [
    "Bay 1",
    "Bay 2",
    "Bay 3",
    "Bay 4",
    "Bay 5",
    "Bay 6",
    "Bay 7",
    "Bay 8",
    "Bay 9",
    "Bay 10",
    "Bay 11",
  ];

  const GEN6_SLOT_STATUSES = [
    { key: "gen6", label: "GEN6", shortLabel: "GEN6", color: "#f59e0b" },
    { key: "damage_pin", label: "Damage Pin", shortLabel: "Damage Pin", color: "#ef4444" },
    { key: "damage_rail", label: "Damage Rail", shortLabel: "Damage Rail", color: "#fca5a5" },
    { key: "failure_no_damage", label: "100% failure NO DAMAGE", shortLabel: "100% failure NO DAMAGE", color: "#ffff00" },
    { key: "under_hq", label: "Under HQ", shortLabel: "Under HQ", color: "#38bdf8" },
  ];

  const GEN6_SLOT_POSITIONS = [
    "38U", "37U", "36U", "35U",
    "31U", "30U", "29U", "28U",
    "24U", "23U", "22U", "21U",
    "17U", "16U", "15U", "14U",
    "10U", "9U", "8U", "7U",
  ];

  const GEN6_DEFAULT_RACKS = [
    { id: "RK404", serial: "4006696108" },
    { id: "RK405", serial: "4006695481" },
    { id: "RK406", serial: "4006695492" },
    { id: "RK407", serial: "4006695488" },
    { id: "RK408", serial: "4006695485" },
    { id: "RK-0409", serial: "4006695495" },
    { id: "RK-0410", serial: "4006695421" },
    { id: "RK-0411", serial: "4006695494" },
    { id: "RK-0415", serial: "4006695484" },
    { id: "RK-0416", serial: "4006695491" },
    { id: "RK-0417", serial: "4006695486" },
    { id: "RK-0501", serial: "4006695482" },
    { id: "RK-0419", serial: "4006695480" },
    { id: "RK-0420", serial: "4006695422" },
    { id: "RK-0421", serial: "4.007E+09" },
    { id: "RK-0422", serial: "4.007E+09" },
    { id: "RK-0423", serial: "4.007E+09" },
    { id: "RK-0424", serial: "4006696109" },
    { id: "RK-0425", serial: "4006695493" },
    { id: "RK426", serial: "4.007E+09" },
  ];

  function createDefaultGen6SlotMap(allGoodOnly) {
    const racks = GEN6_DEFAULT_RACKS.map((r) => ({ id: r.id, serial: r.serial }));
    const slots = {};
    racks.forEach((r) => {
      slots[r.id] = {};
      GEN6_SLOT_POSITIONS.forEach((pos) => {
        slots[r.id][pos] = "gen6";
      });
    });

    if (!allGoodOnly) {
      const seedOverrides = {
        RK408: { "36U": "under_hq", "35U": "under_hq" },
        "RK-0410": { "30U": "under_hq", "28U": "under_hq", "8U": "damage_pin" },
        "RK-0411": { "7U": "damage_pin" },
        "RK-0415": { "37U": "under_hq", "31U": "under_hq", "29U": "under_hq" },
        "RK-0416": { "7U": "under_hq" },
        "RK-0419": { "21U": "damage_pin", "9U": "damage_pin" },
        "RK-0420": { "35U": "damage_pin" },
        "RK-0421": {
          "38U": "under_hq",
          "37U": "under_hq",
          "36U": "under_hq",
          "30U": "under_hq",
          "29U": "under_hq",
          "7U": "failure_no_damage",
        },
        "RK-0422": {
          "38U": "under_hq",
          "37U": "under_hq",
          "36U": "under_hq",
          "35U": "under_hq",
          "31U": "under_hq",
          "30U": "under_hq",
          "29U": "under_hq",
          "23U": "under_hq",
          "22U": "under_hq",
          "15U": "under_hq",
        },
        "RK-0423": { "31U": "damage_rail" },
        "RK-0425": { "22U": "damage_pin" },
      };
      Object.entries(seedOverrides).forEach(([rackId, posMap]) => {
        if (!slots[rackId]) return;
        Object.entries(posMap).forEach(([pos, st]) => {
          slots[rackId][pos] = st;
        });
      });
    }

    return {
      racks,
      positions: [...GEN6_SLOT_POSITIONS],
      slots,
    };
  }

  function ensureGen6SlotMap(map) {
    const validStatuses = new Set(GEN6_SLOT_STATUSES.map((s) => s.key));
    if (
      !map ||
      typeof map !== "object" ||
      !Array.isArray(map.racks) ||
      map.racks.length === 0 ||
      !map.slots ||
      typeof map.slots !== "object"
    ) {
      return createDefaultGen6SlotMap(false);
    }
    if (!Array.isArray(map.positions) || map.positions.length === 0) {
      map.positions = [...GEN6_SLOT_POSITIONS];
    }
    map.racks.forEach((r) => {
      if (!map.slots[r.id] || typeof map.slots[r.id] !== "object") {
        map.slots[r.id] = {};
      }
      map.positions.forEach((pos) => {
        const cur = map.slots[r.id][pos];
        if (!validStatuses.has(cur)) {
          map.slots[r.id][pos] = "gen6";
        }
      });
    });
    return map;
  }

  function calcGen6SlotCounts(map) {
    const safe = ensureGen6SlotMap(map);
    const counts = {
      total: 0,
      gen6: 0,
      damage_pin: 0,
      damage_rail: 0,
      failure_no_damage: 0,
      under_hq: 0,
      usableSlots: 0,
      deductedTotal: 0,
    };
    safe.racks.forEach((r) => {
      safe.positions.forEach((pos) => {
        counts.total += 1;
        const st = (safe.slots[r.id] && safe.slots[r.id][pos]) || "gen6";
        if (counts[st] !== undefined) counts[st] += 1;
        else counts.gen6 += 1;
      });
    });
    counts.deductedTotal =
      counts.damage_pin + counts.damage_rail + counts.failure_no_damage;
    counts.usableSlots = counts.total - counts.deductedTotal;
    return counts;
  }

  function createEmptyTeton3RackRow(idx) {
    return {
      id: "t3r_" + (idx || Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6)),
      testBay: "",
      rackLocation: "",
      rackSerialNo: "",
      rackPartNo: "",
      rackStage: "",
      remarks: "",
      rowColor: "",
    };
  }

  function createDefaultTeton3Racks() {
    const rows = [];
    for (let i = 1; i <= 14; i++) {
      rows.push(createEmptyTeton3RackRow(i));
    }
    return rows;
  }

  const NON_TETON_PROJECTS = [
    "Ambrose",
    "BlackFoot21",
    "Nanaka",
    "Penrose",
  ];

  function createEmptyNonTetonRackRow(idx) {
    return {
      id: "ntr_" + (idx || Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6)),
      testBay: "",
      projectName: "",
      rackLocation: "",
      rackSerialNo: "",
      rackPartNo: "",
      rackStage: "",
      remarks: "",
      rowColor: "",
    };
  }

  function createDefaultNonTetonRacks() {
    const rows = [];
    for (let i = 1; i <= 14; i++) {
      rows.push(createEmptyNonTetonRackRow(i));
    }
    return rows;
  }

  function createEmptyHqAwsMonitoringRow(idx) {
    return {
      id: "hqm_" + (idx || Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6)),
      rackBlade: "",
      unit: "",
      serialNo: "",
      location: "",
      remarks: "",
      date: "",
      status: "",
      monitoringBy: "",
      dateRelease: "",
      rowColor: "",
    };
  }

  function createDefaultHqAwsMonitoring() {
    const rows = [];
    for (let i = 1; i <= 5; i++) {
      rows.push(createEmptyHqAwsMonitoringRow(i));
    }
    return rows;
  }

  function normalizeRackLocation(val) {
    const raw = String(val || "").trim().toUpperCase();
    if (!raw) return "";
    if (/^RK-[A-Z0-9-]+$/.test(raw)) return raw;
    if (/^RK\s*[A-Z0-9]+$/.test(raw)) {
      const rest = raw.replace(/^RK\s*/, "");
      return rest ? `RK-${rest}` : "RK-";
    }
    if (/^[0-9]{2,6}$/.test(raw)) {
      return `RK-${raw}`;
    }
    return raw;
  }

  const PERMISSION_DEFS = [
    { key: "dashboard", label: "Summary Dashboard" },
    { key: "hqAwsBlade", label: "Under HQ / AWS Customer Blade" },
    { key: "awsProject", label: "AWS Project (Fri–Thu & Graph)" },
    { key: "dailyReportAws", label: "Daily Report AWS, Gen 6 & Email Generate" },
    { key: "teton3pdsL11", label: "Teton3pds L11 (Racks)" },
    { key: "nonTetonRack", label: "Non Teton Rack" },
  ];

  const SIDEBAR_MENU_DEFS = [
    { key: "dashboard", label: "Summary Dashboard", group: "Menu" },
    { key: "daily-report-aws", label: "Daily Report AWS", group: "Menu" },
    { key: "email-generate", label: "Email Generate", group: "Menu" },
    { key: "hq-aws-blade", label: "Under HQ / AWS Blade", group: "Menu" },
    { key: "employees", label: "Account Profile", group: "Menu" },
    { key: "aws-project", label: "AWS Project (Fri–Thu)", group: "Section" },
    { key: "teton3pds-l11", label: "Teton3pds L11", group: "Section" },
    { key: "non-teton-rack", label: "Non Teton Rack", group: "Section" },
  ];

  function getDefaultSidebarMenuOrder() {
    return SIDEBAR_MENU_DEFS.map((m) => m.key);
  }

  function normalizeSidebarMenuOrder(order) {
    const validKeys = SIDEBAR_MENU_DEFS.map((m) => m.key);
    const seen = new Set();
    const result = [];
    if (Array.isArray(order)) {
      order.forEach((k) => {
        if (validKeys.includes(k) && !seen.has(k)) {
          seen.add(k);
          result.push(k);
        }
      });
    }
    validKeys.forEach((k) => {
      if (!seen.has(k)) result.push(k);
    });
    return result;
  }

  function createEmptyPermissions() {
    const perms = {};
    PERMISSION_DEFS.forEach((p) => {
      perms[p.key] = false;
    });
    return perms;
  }

  function createAllPermissions() {
    const perms = {};
    PERMISSION_DEFS.forEach((p) => {
      perms[p.key] = true;
    });
    return perms;
  }

  function createDefaultAdminAccount() {
    return {
      id: "emp_admin",
      code: "admin001",
      name: "System Administrator",
      password: "password",
      roleType: "admin",
      permissions: createAllPermissions(),
      role: "System Administrator",
      department: "Administration",
      email: "admin@pulsehr.io",
      location: "HQ",
      hireDate: "2022-01-01",
      status: "Active",
      color: "#043450",
      bio: "Primary administrator with full access to all settings, user accounts, passwords, and permissions.",
      targets: { sales: 0, deals: 0, quality: 100, csat: 100 },
    };
  }

  function ensureAccountFields(emp) {
    if (!emp) return emp;
    const upperCode = String(emp.code || "").toUpperCase();
    const isAdmin =
      emp.roleType === "admin" ||
      emp.id === "emp_admin" ||
      upperCode === "ADMIN-001" ||
      upperCode === "ADMIN001";
    emp.roleType = isAdmin ? "admin" : "user";
    if (!emp.password) {
      emp.password = isAdmin ? "password" : "user123";
    }
    if (isAdmin) {
      emp.permissions = createAllPermissions();
    } else {
      const base = createEmptyPermissions();
      if (emp.permissions && typeof emp.permissions === "object") {
        PERMISSION_DEFS.forEach((p) => {
          base[p.key] = Boolean(emp.permissions[p.key]);
        });
      }
      emp.permissions = base;
    }
    return emp;
  }

  function ensureAccountsInState(stateObj) {
    let changed = false;
    if (!Array.isArray(stateObj.employees)) {
      stateObj.employees = [];
      changed = true;
    }
    const legacyCodeMap = {
      "EMP-101": "YM00001",
      "EMP-102": "YM00002",
      "EMP-103": "YM00003",
      "EMP-104": "YM00004",
      "EMP-105": "YM00005",
    };
    stateObj.employees.forEach((emp) => {
      const hadPwd = Boolean(emp.password);
      const hadRole = Boolean(emp.roleType);
      const hadPerms = Boolean(emp.permissions && typeof emp.permissions === "object");

      // Migrate default legacy admin & employee IDs smoothly
      if (emp.id === "emp_admin" && String(emp.code || "").toUpperCase() === "ADMIN-001") {
        emp.code = "admin001";
        if (emp.password === "admin123") emp.password = "password";
        changed = true;
      } else if (legacyCodeMap[emp.code]) {
        emp.code = legacyCodeMap[emp.code];
        changed = true;
      }

      ensureAccountFields(emp);
      if (!hadPwd || !hadRole || !hadPerms) changed = true;
    });
    const hasAdmin = stateObj.employees.some((e) => e.roleType === "admin");
    if (!hasAdmin) {
      stateObj.employees.unshift(createDefaultAdminAccount());
      changed = true;
    }
    return changed;
  }

  function hasPermission(account, permKey) {
    if (!account) return false;
    if (account.roleType === "admin") return true;
    return Boolean(account.permissions && account.permissions[permKey]);
  }

  function getSessionAccountId() {
    try {
      return localStorage.getItem(SESSION_KEY) || null;
    } catch {
      return null;
    }
  }

  function setSessionAccountId(id) {
    try {
      if (id) localStorage.setItem(SESSION_KEY, id);
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function getDefaultState() {
    const employees = [
      createDefaultAdminAccount(),
      {
        id: "emp_1",
        code: "YM00001",
        name: "Maya Lin",
        password: "user123",
        roleType: "user",
        permissions: createEmptyPermissions(),
        role: "Senior Account Executive",
        department: "Sales",
        email: "maya.lin@pulsehr.io",
        location: "Singapore",
        hireDate: "2023-04-12",
        status: "Active",
        color: "#4f46e5",
        bio: "Enterprise SaaS sales lead covering APAC mid-market and strategic accounts.",
        targets: { sales: 55000, deals: 16, quality: 92, csat: 90 },
      },
      {
        id: "emp_2",
        code: "YM00002",
        name: "Daniel Reyes",
        role: "Account Executive",
        department: "Sales",
        email: "daniel.reyes@pulsehr.io",
        location: "Manila",
        hireDate: "2024-01-18",
        status: "Active",
        color: "#0ea5e9",
        bio: "Focused on outbound pipeline conversion, product demos, and SMB expansion.",
        targets: { sales: 42000, deals: 14, quality: 90, csat: 88 },
      },
      {
        id: "emp_3",
        code: "YM00003",
        name: "Priya Nair",
        role: "Customer Success Lead",
        department: "Customer Success",
        email: "priya.nair@pulsehr.io",
        location: "Kuala Lumpur",
        hireDate: "2022-09-05",
        status: "Active",
        color: "#059669",
        bio: "Owns onboarding velocity, renewal expansion, and quarterly business reviews.",
        targets: { sales: 30000, deals: 12, quality: 95, csat: 93 },
      },
      {
        id: "emp_4",
        code: "YM00004",
        name: "Marcus Chen",
        role: "Operations Specialist",
        department: "Operations",
        email: "marcus.chen@pulsehr.io",
        location: "Taipei",
        hireDate: "2023-11-01",
        status: "Active",
        color: "#d97706",
        bio: "Manages fulfillment SLAs, quality audits, and cross-team delivery throughput.",
        targets: { sales: 0, deals: 45, quality: 94, csat: 90 },
      },
      {
        id: "emp_5",
        code: "YM00005",
        name: "Elena Morales",
        role: "Growth & Partnerships Manager",
        department: "Marketing",
        email: "elena.morales@pulsehr.io",
        location: "Remote",
        hireDate: "2024-06-10",
        status: "On Leave",
        color: "#7c3aed",
        bio: "Drives channel partner revenue, co-marketing campaigns, and qualified lead velocity.",
        targets: { sales: 36000, deals: 12, quality: 90, csat: 89 },
      },
    ];

    const records = [
      // September 2026
      {
        id: "rec_101",
        employeeId: "emp_1",
        category: "sales_revenue",
        customName: "",
        actual: 58400,
        target: 55000,
        unit: "$",
        date: "2026-09-25",
        period: "Sep 2026",
        notes: "Closed two annual enterprise renewals ahead of Q3 cutoff.",
      },
      {
        id: "rec_102",
        employeeId: "emp_1",
        category: "deals_closed",
        customName: "",
        actual: 17,
        target: 16,
        unit: "deals",
        date: "2026-09-28",
        period: "Sep 2026",
        notes: "Strong inbound conversion from webinar cohort.",
      },
      {
        id: "rec_103",
        employeeId: "emp_2",
        category: "sales_revenue",
        customName: "",
        actual: 39200,
        target: 42000,
        unit: "$",
        date: "2026-09-26",
        period: "Sep 2026",
        notes: "One mid-market proposal shifted to October signature.",
      },
      {
        id: "rec_104",
        employeeId: "emp_3",
        category: "csat_score",
        customName: "",
        actual: 96,
        target: 93,
        unit: "pts",
        date: "2026-09-27",
        period: "Sep 2026",
        notes: "Highest quarterly onboarding CSAT across 28 accounts.",
      },
      {
        id: "rec_105",
        employeeId: "emp_4",
        category: "units_delivered",
        customName: "",
        actual: 48,
        target: 45,
        unit: "units",
        date: "2026-09-29",
        period: "Sep 2026",
        notes: "Automated QA checklist boosted throughput.",
      },
      {
        id: "rec_106",
        employeeId: "emp_5",
        category: "sales_revenue",
        customName: "",
        actual: 31800,
        target: 36000,
        unit: "$",
        date: "2026-09-24",
        period: "Sep 2026",
        notes: "Partner campaign launched mid-month.",
      },

      // October 2026
      {
        id: "rec_201",
        employeeId: "emp_1",
        category: "sales_revenue",
        customName: "",
        actual: 62500,
        target: 55000,
        unit: "$",
        date: "2026-10-24",
        period: "Oct 2026",
        notes: "Expanded multi-year contract with regional banking client.",
      },
      {
        id: "rec_202",
        employeeId: "emp_1",
        category: "quality_score",
        customName: "",
        actual: 95,
        target: 92,
        unit: "%",
        date: "2026-10-28",
        period: "Oct 2026",
        notes: "CRM hygiene and discovery scorecard audit passed.",
      },
      {
        id: "rec_203",
        employeeId: "emp_2",
        category: "sales_revenue",
        customName: "",
        actual: 46800,
        target: 42000,
        unit: "$",
        date: "2026-10-25",
        period: "Oct 2026",
        notes: "Closed carryover proposal plus 3 new logos.",
      },
      {
        id: "rec_204",
        employeeId: "emp_2",
        category: "deals_closed",
        customName: "",
        actual: 15,
        target: 14,
        unit: "deals",
        date: "2026-10-29",
        period: "Oct 2026",
        notes: "Consistent weekly close cadence.",
      },
      {
        id: "rec_205",
        employeeId: "emp_3",
        category: "sales_revenue",
        customName: "",
        actual: 33400,
        target: 30000,
        unit: "$",
        date: "2026-10-22",
        period: "Oct 2026",
        notes: "Seat upgrades across 6 existing enterprise teams.",
      },
      {
        id: "rec_206",
        employeeId: "emp_3",
        category: "quality_score",
        customName: "",
        actual: 97,
        target: 95,
        unit: "%",
        date: "2026-10-30",
        period: "Oct 2026",
        notes: "Zero escalations in October review cycle.",
      },
      {
        id: "rec_207",
        employeeId: "emp_4",
        category: "quality_score",
        customName: "",
        actual: 91,
        target: 94,
        unit: "%",
        date: "2026-10-26",
        period: "Oct 2026",
        notes: "Minor vendor delay affected 2 SLA checks.",
      },
      {
        id: "rec_208",
        employeeId: "emp_4",
        category: "units_delivered",
        customName: "",
        actual: 46,
        target: 45,
        unit: "units",
        date: "2026-10-30",
        period: "Oct 2026",
        notes: "Met monthly batch delivery target.",
      },
      {
        id: "rec_209",
        employeeId: "emp_5",
        category: "deals_closed",
        customName: "",
        actual: 13,
        target: 12,
        unit: "deals",
        date: "2026-10-27",
        period: "Oct 2026",
        notes: "Partner referral program exceeded monthly goal.",
      },

      // November 2026
      {
        id: "rec_301",
        employeeId: "emp_1",
        category: "sales_revenue",
        customName: "",
        actual: 66200,
        target: 55000,
        unit: "$",
        date: "2026-11-22",
        period: "Nov 2026",
        notes: "Record monthly bookings driven by Q4 enterprise bundle.",
      },
      {
        id: "rec_302",
        employeeId: "emp_1",
        category: "csat_score",
        customName: "",
        actual: 94,
        target: 90,
        unit: "pts",
        date: "2026-11-26",
        period: "Nov 2026",
        notes: "Positive handoff feedback from new enterprise buyers.",
      },
      {
        id: "rec_303",
        employeeId: "emp_2",
        category: "sales_revenue",
        customName: "",
        actual: 44500,
        target: 42000,
        unit: "$",
        date: "2026-11-21",
        period: "Nov 2026",
        notes: "Second consecutive month above revenue quota.",
      },
      {
        id: "rec_304",
        employeeId: "emp_2",
        category: "quality_score",
        customName: "",
        actual: 88,
        target: 90,
        unit: "%",
        date: "2026-11-25",
        period: "Nov 2026",
        notes: "Call documentation completeness slightly below 90% goal.",
      },
      {
        id: "rec_305",
        employeeId: "emp_3",
        category: "csat_score",
        customName: "",
        actual: 98,
        target: 93,
        unit: "pts",
        date: "2026-11-24",
        period: "Nov 2026",
        notes: "Launched proactive health-score check-ins.",
      },
      {
        id: "rec_306",
        employeeId: "emp_3",
        category: "sales_revenue",
        customName: "",
        actual: 34800,
        target: 30000,
        unit: "$",
        date: "2026-11-27",
        period: "Nov 2026",
        notes: "Strong expansion renewals ahead of year-end.",
      },
      {
        id: "rec_307",
        employeeId: "emp_4",
        category: "units_delivered",
        customName: "",
        actual: 52,
        target: 45,
        unit: "units",
        date: "2026-11-23",
        period: "Nov 2026",
        notes: "Cleared holiday rush queue 3 days early.",
      },
      {
        id: "rec_308",
        employeeId: "emp_4",
        category: "quality_score",
        customName: "",
        actual: 96,
        target: 94,
        unit: "%",
        date: "2026-11-28",
        period: "Nov 2026",
        notes: "Zero defect rate on final November audit.",
      },
      {
        id: "rec_309",
        employeeId: "emp_5",
        category: "sales_revenue",
        customName: "",
        actual: 27400,
        target: 36000,
        unit: "$",
        date: "2026-11-14",
        period: "Nov 2026",
        notes: "Partial month prior to scheduled leave.",
      },
      {
        id: "rec_310",
        employeeId: "emp_5",
        category: "csat_score",
        customName: "",
        actual: 91,
        target: 89,
        unit: "pts",
        date: "2026-11-15",
        period: "Nov 2026",
        notes: "Partner satisfaction pulse survey.",
      },
    ];

    const awsWeeks = getDefaultAwsWeeks();
    const seed = {
      employees,
      records,
      awsWeeks,
      awsHistory: buildAwsHistoryFromWeeks(awsWeeks),
      awsRetention: getDefaultAwsRetention(),
      dailyAwsReports: getDefaultDailyAwsReports(),
      awsGraphSettings: getDefaultAwsGraphSettings(),
      teton3pdsRacks: createDefaultTeton3Racks(),
      nonTetonRacks: createDefaultNonTetonRacks(),
      awsProjectNotes: [],
      hqAwsMonitoring: createDefaultHqAwsMonitoring(),
      sidebarMenuOrder: getDefaultSidebarMenuOrder(),
      gen6SlotMap: createDefaultGen6SlotMap(false),
    };
    ensureAccountsInState(seed);
    return seed;
  }

  function normalizeState(parsed) {
    if (
      !parsed ||
      !Array.isArray(parsed.employees) ||
      !Array.isArray(parsed.records)
    ) {
      return { state: getDefaultState(), dirty: true };
    }
    let dirty = false;
    const needsAwsUpgrade =
      !Array.isArray(parsed.awsWeeks) ||
      parsed.awsWeeks.length === 0 ||
      !parsed.awsWeeks[0].projects;
    if (needsAwsUpgrade) {
      parsed.awsWeeks = getDefaultAwsWeeks();
      parsed.awsHistory = buildAwsHistoryFromWeeks(parsed.awsWeeks);
      dirty = true;
    } else {
      const defaultWeeks = getDefaultAwsWeeks();
      parsed.awsWeeks.forEach((w) => {
        const hadCmSw = Boolean(w.projects && w.projects.cm_sw_l10);
        ensureWeekProjects(w);
        if (!hadCmSw) {
          const match = defaultWeeks.find((dw) => dw.weekStart === w.weekStart);
          if (match && match.projects.cm_sw_l10) {
            w.projects.cm_sw_l10 = match.projects.cm_sw_l10;
          }
          dirty = true;
        }
      });
    }
    if (!Array.isArray(parsed.awsHistory)) {
      parsed.awsHistory = buildAwsHistoryFromWeeks(parsed.awsWeeks);
      dirty = true;
    }
    if (!parsed.awsRetention || typeof parsed.awsRetention !== "object") {
      parsed.awsRetention = getDefaultAwsRetention();
      dirty = true;
    }
    if (!parsed.dailyAwsReports || typeof parsed.dailyAwsReports !== "object") {
      parsed.dailyAwsReports = getDefaultDailyAwsReports();
      dirty = true;
    }
    if (!parsed.awsGraphSettings || typeof parsed.awsGraphSettings !== "object") {
      parsed.awsGraphSettings = getDefaultAwsGraphSettings();
      dirty = true;
    } else if (!parsed.awsGraphSettings.projectTargets) {
      ensureAwsProjectTargets(parsed.awsGraphSettings);
      dirty = true;
    } else {
      ensureAwsProjectTargets(parsed.awsGraphSettings);
    }
    if (!Array.isArray(parsed.teton3pdsRacks) || parsed.teton3pdsRacks.length === 0) {
      parsed.teton3pdsRacks = createDefaultTeton3Racks();
      dirty = true;
    }
    if (!Array.isArray(parsed.nonTetonRacks) || parsed.nonTetonRacks.length === 0) {
      parsed.nonTetonRacks = createDefaultNonTetonRacks();
      dirty = true;
    }
    if (!Array.isArray(parsed.awsProjectNotes)) {
      parsed.awsProjectNotes = [];
      dirty = true;
    }
    if (!Array.isArray(parsed.hqAwsMonitoring) || parsed.hqAwsMonitoring.length === 0) {
      parsed.hqAwsMonitoring = createDefaultHqAwsMonitoring();
      dirty = true;
    }
    const normalizedMenuOrder = normalizeSidebarMenuOrder(parsed.sidebarMenuOrder);
    if (
      !Array.isArray(parsed.sidebarMenuOrder) ||
      parsed.sidebarMenuOrder.length !== normalizedMenuOrder.length ||
      parsed.sidebarMenuOrder.some((k, i) => k !== normalizedMenuOrder[i])
    ) {
      parsed.sidebarMenuOrder = normalizedMenuOrder;
      dirty = true;
    }
    if (!parsed.gen6SlotMap || typeof parsed.gen6SlotMap !== "object" || !Array.isArray(parsed.gen6SlotMap.racks)) {
      parsed.gen6SlotMap = createDefaultGen6SlotMap(false);
      dirty = true;
    } else {
      ensureGen6SlotMap(parsed.gen6SlotMap);
    }
    if (ensureAccountsInState(parsed)) {
      dirty = true;
    }
    const pruneResult = pruneExpiredAwsData(parsed);
    if (pruneResult.cleared) {
      parsed._lastPruneSummary = pruneResult;
      dirty = true;
    }
    return { state: parsed, dirty };
  }

  /* ==================== LAN SHARED SERVER SYNC ==================== */
  const lanSync = {
    connected: false,
    mode: "local", // "lan" | "local" | "reconnecting"
    version: 0,
    updatedAt: "",
    urls: [],
    localUrl: "",
    hostName: "",
    port: null,
    syncing: false,
    lastSyncedAt: null,
    pushTimer: null,
    pollTimer: null,
    pendingPayload: null,
    pushInFlight: false,
    lastLocalWriteTs: 0,
    statusListeners: [],
    remoteListeners: [],
  };

  function isHttpOrigin() {
    return (
      typeof window !== "undefined" &&
      window.location &&
      (window.location.protocol === "http:" || window.location.protocol === "https:")
    );
  }

  function getLanStatus() {
    return {
      connected: lanSync.connected,
      mode: lanSync.mode,
      version: lanSync.version,
      updatedAt: lanSync.updatedAt,
      urls: lanSync.urls.slice(),
      localUrl: lanSync.localUrl,
      hostName: lanSync.hostName,
      port: lanSync.port,
      syncing: lanSync.syncing,
      lastSyncedAt: lanSync.lastSyncedAt,
    };
  }

  function emitLanStatus() {
    const snap = getLanStatus();
    lanSync.statusListeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {
        // Ignore listener errors
      }
    });
  }

  function onLanStatusChange(fn) {
    if (typeof fn === "function") lanSync.statusListeners.push(fn);
  }

  function onRemoteState(fn) {
    if (typeof fn === "function") lanSync.remoteListeners.push(fn);
  }

  function saveStateLocalOnly(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  async function fetchJsonWithTimeout(url, options, timeoutMs) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 4000) : null;
    try {
      const resp = await fetch(url, {
        ...(options || {}),
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      return await resp.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function flushLanPush() {
    if (!lanSync.connected || !lanSync.pendingPayload) return;
    if (lanSync.pushInFlight) return;

    const payloadToSend = lanSync.pendingPayload;
    lanSync.pendingPayload = null;
    lanSync.pushInFlight = true;
    lanSync.syncing = true;
    emitLanStatus();

    try {
      const res = await fetchJsonWithTimeout(
        "/api/state",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payloadToSend,
        },
        8000
      );
      if (res && res.ok) {
        lanSync.mode = "lan";
        lanSync.version = Number(res.version) || lanSync.version;
        lanSync.updatedAt = res.updatedAt || lanSync.updatedAt;
        lanSync.lastSyncedAt = new Date().toISOString();
      }
    } catch {
      lanSync.mode = "reconnecting";
      // Keep payload queued so next reconnect/sync retries
      if (!lanSync.pendingPayload) lanSync.pendingPayload = payloadToSend;
    } finally {
      lanSync.pushInFlight = false;
      lanSync.syncing = false;
      emitLanStatus();
      if (lanSync.pendingPayload && lanSync.mode === "lan") {
        setTimeout(flushLanPush, 120);
      }
    }
  }

  function scheduleLanPush(state, immediate) {
    if (!lanSync.connected) return;
    try {
      lanSync.pendingPayload = JSON.stringify(state);
      lanSync.lastLocalWriteTs = Date.now();
    } catch {
      return;
    }
    if (lanSync.pushTimer) {
      clearTimeout(lanSync.pushTimer);
      lanSync.pushTimer = null;
    }
    if (immediate) {
      flushLanPush();
    } else {
      lanSync.pushTimer = setTimeout(() => {
        lanSync.pushTimer = null;
        flushLanPush();
      }, 260);
    }
  }

  async function pollLanState(forceFull) {
    if (!lanSync.connected) return false;
    if (lanSync.pushInFlight || lanSync.pendingPayload || lanSync.pushTimer) {
      // Flush pending local edits first before pulling
      if (lanSync.pendingPayload && !lanSync.pushInFlight && !lanSync.pushTimer) {
        await flushLanPush();
      }
      return false;
    }
    const pollStartTs = Date.now();
    try {
      const sinceParam = forceFull ? "" : `?since=${encodeURIComponent(lanSync.version)}`;
      const res = await fetchJsonWithTimeout(`/api/state${sinceParam}`, { method: "GET" }, 5000);
      if (!res || !res.ok) return false;

      if (lanSync.mode !== "lan") {
        lanSync.mode = "lan";
        emitLanStatus();
      }

      // Discard stale poll response if user typed while poll was in-flight
      if (lanSync.lastLocalWriteTs > pollStartTs) return false;

      if (res.unchanged) {
        lanSync.lastSyncedAt = new Date().toISOString();
        return false;
      }

      if (res.state && typeof res.state === "object") {
        const remoteVer = Number(res.version) || 0;
        if (forceFull || remoteVer > lanSync.version) {
          const { state: normalized } = normalizeState(res.state);
          lanSync.version = remoteVer;
          lanSync.updatedAt = res.updatedAt || "";
          lanSync.lastSyncedAt = new Date().toISOString();
          saveStateLocalOnly(normalized);
          emitLanStatus();
          lanSync.remoteListeners.forEach((fn) => {
            try {
              fn(normalized);
            } catch {
              // Ignore listener errors
            }
          });
          return true;
        }
      }
      return false;
    } catch {
      if (lanSync.mode !== "reconnecting") {
        lanSync.mode = "reconnecting";
        emitLanStatus();
      }
      return false;
    }
  }

  async function initLanSync(currentState) {
    if (!isHttpOrigin()) {
      lanSync.connected = false;
      lanSync.mode = "local";
      emitLanStatus();
      return { connected: false, updated: false };
    }

    try {
      const info = await fetchJsonWithTimeout("/api/info", { method: "GET" }, 3500);
      if (!info || !info.ok || info.mode !== "lan-server") {
        lanSync.connected = false;
        lanSync.mode = "local";
        emitLanStatus();
        return { connected: false, updated: false };
      }

      lanSync.connected = true;
      lanSync.mode = "lan";
      lanSync.urls = Array.isArray(info.urls) ? info.urls : [];
      lanSync.localUrl = info.localUrl || window.location.origin;
      lanSync.hostName = info.hostName || "";
      lanSync.port = info.port || null;
      emitLanStatus();

      const res = await fetchJsonWithTimeout("/api/state", { method: "GET" }, 6000);
      let updated = false;
      let loadedState = null;

      if (res && res.ok && res.state && typeof res.state === "object") {
        const { state: normalized, dirty } = normalizeState(res.state);
        lanSync.version = Number(res.version) || 1;
        lanSync.updatedAt = res.updatedAt || "";
        lanSync.lastSyncedAt = new Date().toISOString();
        saveStateLocalOnly(normalized);
        loadedState = normalized;
        updated = true;
        if (dirty) {
          scheduleLanPush(normalized, true);
        }
      } else if (currentState) {
        // First time starting LAN server: seed shared-data.json from this PC's state
        scheduleLanPush(currentState, true);
      }

      emitLanStatus();

      if (lanSync.pollTimer) clearInterval(lanSync.pollTimer);
      lanSync.pollTimer = setInterval(() => {
        if (typeof document !== "undefined" && document.hidden) return;
        pollLanState(false);
      }, 4000);

      if (typeof window !== "undefined") {
        window.addEventListener("focus", () => {
          pollLanState(false);
        });
      }

      return { connected: true, updated, state: loadedState };
    } catch {
      lanSync.connected = false;
      lanSync.mode = "local";
      emitLanStatus();
      return { connected: false, updated: false };
    }
  }

  async function forceLanSync(currentState) {
    if (!lanSync.connected) {
      return await initLanSync(currentState);
    }
    if (lanSync.pendingPayload) {
      await flushLanPush();
    }
    const pulled = await pollLanState(true);
    emitLanStatus();
    return { connected: true, updated: pulled };
  }

  /* ==================== ONLINE USERS PRESENCE ==================== */
  const LOCAL_PRESENCE_KEY = "pulsehr_online_presence_v1";
  const TAB_SESSION_KEY = "pulsehr_tab_session_id";
  const PRESENCE_TTL_MS = 25000;

  const presenceState = {
    sessionId: null,
    sessions: [],
    listeners: [],
  };

  function getClientSessionId() {
    if (presenceState.sessionId) return presenceState.sessionId;
    try {
      let sid = sessionStorage.getItem(TAB_SESSION_KEY);
      if (!sid) {
        sid = "sess_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
        sessionStorage.setItem(TAB_SESSION_KEY, sid);
      }
      presenceState.sessionId = sid;
      return sid;
    } catch {
      presenceState.sessionId = "sess_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
      return presenceState.sessionId;
    }
  }

  function detectClientDevice() {
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    if (/iPad|Tablet/i.test(ua)) return "Tablet";
    if (/iPhone|iPod/i.test(ua)) return "Mobile (iOS)";
    if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "Mobile (Android)" : "Android Tablet";
    if (/Windows/i.test(ua)) return "Windows PC / Laptop";
    if (/Macintosh|Mac OS/i.test(ua)) return "Mac Laptop / Desktop";
    if (/Linux/i.test(ua)) return "Linux PC";
    return "Web Browser";
  }

  function readLocalPresenceMap() {
    try {
      const raw = localStorage.getItem(LOCAL_PRESENCE_KEY);
      const map = raw ? JSON.parse(raw) : {};
      const now = Date.now();
      const cleaned = {};
      Object.keys(map || {}).forEach((k) => {
        const entry = map[k];
        if (entry && entry.lastSeen && now - new Date(entry.lastSeen).getTime() <= PRESENCE_TTL_MS) {
          cleaned[k] = entry;
        }
      });
      return cleaned;
    } catch {
      return {};
    }
  }

  function writeLocalPresenceMap(map) {
    try {
      localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
  }

  function getOnlineUsers() {
    return presenceState.sessions.slice();
  }

  function emitOnlineUsers() {
    const list = getOnlineUsers();
    presenceState.listeners.forEach((fn) => {
      try {
        fn(list);
      } catch {
        // Ignore listener errors
      }
    });
  }

  function onOnlineUsersChange(fn) {
    if (typeof fn === "function") presenceState.listeners.push(fn);
  }

  async function sendPresenceHeartbeat(account, currentView) {
    if (!account) {
      await sendPresenceLogout(false);
      return;
    }
    const sid = getClientSessionId();
    const payload = {
      sessionId: sid,
      accountId: String(account.id || ""),
      code: String(account.code || ""),
      name: String(account.name || account.code || "User"),
      roleType: account.roleType === "admin" ? "admin" : "user",
      device: detectClientDevice(),
      currentView: String(currentView || "Account Profile"),
    };

    // Always update local fallback map for same-browser / offline usage
    const localMap = readLocalPresenceMap();
    localMap[sid] = {
      ...payload,
      clientIp: "This Device",
      lastSeen: new Date().toISOString(),
    };
    writeLocalPresenceMap(localMap);

    if (lanSync.connected) {
      try {
        await fetchJsonWithTimeout(
          "/api/presence",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
          4000
        );
      } catch {
        // Ignore transient network errors on heartbeat
      }
    }
  }

  async function sendPresenceLogout(useBeacon) {
    const sid = getClientSessionId();
    const localMap = readLocalPresenceMap();
    if (localMap[sid]) {
      delete localMap[sid];
      writeLocalPresenceMap(localMap);
    }

    if (!lanSync.connected) return;

    const body = JSON.stringify({ sessionId: sid });
    if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
      try {
        const blob = new Blob([body], { type: "application/json" });
        navigator.sendBeacon("/api/presence/logout", blob);
        return;
      } catch {
        // Fall through to fetch
      }
    }

    try {
      await fetch("/api/presence/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
    } catch {
      // Ignore logout network errors
    }
  }

  async function fetchOnlineUsers() {
    if (lanSync.connected) {
      try {
        const res = await fetchJsonWithTimeout("/api/presence", { method: "GET" }, 4000);
        if (res && res.ok && Array.isArray(res.sessions)) {
          presenceState.sessions = res.sessions;
          emitOnlineUsers();
          return getOnlineUsers();
        }
      } catch {
        // Fall back to local presence list
      }
    }

    const localMap = readLocalPresenceMap();
    writeLocalPresenceMap(localMap);
    presenceState.sessions = Object.values(localMap).sort((a, b) =>
      String(b.lastSeen || "").localeCompare(String(a.lastSeen || ""))
    );
    emitOnlineUsers();
    return getOnlineUsers();
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = getDefaultState();
        saveStateLocalOnly(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      const { state: normalized, dirty } = normalizeState(parsed);
      if (dirty) saveStateLocalOnly(normalized);
      return normalized;
    } catch {
      return getDefaultState();
    }
  }

  function saveState(state) {
    saveStateLocalOnly(state);
    if (lanSync.connected) {
      scheduleLanPush(state, false);
    }
  }

  function resetState() {
    const seed = getDefaultState();
    saveState(seed);
    return seed;
  }

  function generateId(prefix) {
    return (
      prefix +
      "_" +
      Date.now().toString(36) +
      "_" +
      Math.random().toString(36).slice(2, 7)
    );
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getInitials(name) {
    const parts = String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function calcAttainment(actual, target) {
    const a = Number(actual);
    const t = Number(target);
    if (!Number.isFinite(a) || !Number.isFinite(t) || t <= 0) return 0;
    return Math.round((a / t) * 1000) / 10;
  }

  function getTier(attainment) {
    if (attainment >= 100) {
      return {
        key: "exceeding",
        label: "Exceeding",
        pillClass: "pill-success",
        color: "#059669",
      };
    }
    if (attainment >= 80) {
      return {
        key: "ontrack",
        label: "On Track",
        pillClass: "pill-warning",
        color: "#d97706",
      };
    }
    return {
      key: "below",
      label: "Needs Attention",
      pillClass: "pill-danger",
      color: "#e11d48",
    };
  }

  function formatNumber(num, maxDecimals) {
    const n = Number(num);
    if (!Number.isFinite(n)) return "0";
    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: maxDecimals ?? 1,
    }).format(n);
  }

  function formatCurrency(num) {
    const n = Number(num);
    if (!Number.isFinite(n)) return "$0";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: n % 1 === 0 ? 0 : 2,
    }).format(n);
  }

  function formatMetricValue(value, unit) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "0";
    const u = String(unit || "").trim();
    if (u === "$") return formatCurrency(n);
    if (u === "%") return formatNumber(n, 1) + "%";
    return u ? `${formatNumber(n, 1)} ${u}` : formatNumber(n, 1);
  }

  function parseLocalDate(isoStr) {
    if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return null;
    const [y, m, d] = isoStr.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDateDisplay(isoStr) {
    const dt = parseLocalDate(isoStr);
    if (!dt) return isoStr || "—";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(dt);
  }

  function getTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getMonthLabel(isoStr) {
    const dt = parseLocalDate(isoStr);
    if (!dt) return "Unknown";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      year: "numeric",
    }).format(dt);
  }

  function getRecordLabel(record) {
    if (record.category === "custom" && record.customName) {
      return record.customName;
    }
    return getCategoryMeta(record.category).label;
  }

  function csvCell(val) {
    const str = String(val ?? "");
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportToCsv(filename, headers, rows) {
    const lines = [
      headers.map(csvCell).join(","),
      ...rows.map((r) => r.map(csvCell).join(",")),
    ];
    // UTF-8 BOM ensures Microsoft Excel opens special symbols cleanly
    downloadFile(filename, "\uFEFF" + lines.join("\r\n"), "text/csv;charset=utf-8");
  }

  function exportJsonBackup(state) {
    const payload = {
      app: "PulseHR",
      version: 5,
      exportedAt: new Date().toISOString(),
      employees: state.employees,
      records: state.records,
      awsWeeks: state.awsWeeks || [],
      awsHistory: state.awsHistory || [],
      awsRetention: state.awsRetention || getDefaultAwsRetention(),
      dailyAwsReports: state.dailyAwsReports || {},
      awsGraphSettings: state.awsGraphSettings || getDefaultAwsGraphSettings(),
      teton3pdsRacks: Array.isArray(state.teton3pdsRacks)
        ? state.teton3pdsRacks
        : createDefaultTeton3Racks(),
      nonTetonRacks: Array.isArray(state.nonTetonRacks)
        ? state.nonTetonRacks
        : createDefaultNonTetonRacks(),
      awsProjectNotes: Array.isArray(state.awsProjectNotes)
        ? state.awsProjectNotes
        : [],
      hqAwsMonitoring: Array.isArray(state.hqAwsMonitoring)
        ? state.hqAwsMonitoring
        : createDefaultHqAwsMonitoring(),
      sidebarMenuOrder: normalizeSidebarMenuOrder(state.sidebarMenuOrder),
      gen6SlotMap: ensureGen6SlotMap(state.gen6SlotMap),
    };
    downloadFile(
      `aws-daily-report-list-backup-${getTodayIso()}.json`,
      JSON.stringify(payload, null, 2),
      "application/json"
    );
  }

  function parseJsonBackup(text) {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.employees) || !Array.isArray(data.records)) {
      throw new Error("Invalid backup format: expected employees and records arrays.");
    }
    const awsWeeks =
      Array.isArray(data.awsWeeks) &&
      data.awsWeeks.length > 0 &&
      data.awsWeeks[0].projects
        ? data.awsWeeks.map((w) => ensureWeekProjects(w))
        : getDefaultAwsWeeks();
    const parsedBackup = {
      employees: data.employees,
      records: data.records,
      awsWeeks,
      awsHistory: Array.isArray(data.awsHistory)
        ? data.awsHistory
        : buildAwsHistoryFromWeeks(awsWeeks),
      awsRetention:
        data.awsRetention && typeof data.awsRetention === "object"
          ? { ...getDefaultAwsRetention(), ...data.awsRetention }
          : getDefaultAwsRetention(),
      dailyAwsReports:
        data.dailyAwsReports && typeof data.dailyAwsReports === "object"
          ? data.dailyAwsReports
          : getDefaultDailyAwsReports(),
      awsGraphSettings:
        data.awsGraphSettings && typeof data.awsGraphSettings === "object"
          ? { ...getDefaultAwsGraphSettings(), ...data.awsGraphSettings }
          : getDefaultAwsGraphSettings(),
      teton3pdsRacks:
        Array.isArray(data.teton3pdsRacks) && data.teton3pdsRacks.length > 0
          ? data.teton3pdsRacks
          : createDefaultTeton3Racks(),
      nonTetonRacks:
        Array.isArray(data.nonTetonRacks) && data.nonTetonRacks.length > 0
          ? data.nonTetonRacks
          : createDefaultNonTetonRacks(),
      awsProjectNotes: Array.isArray(data.awsProjectNotes)
        ? data.awsProjectNotes
        : [],
      hqAwsMonitoring:
        Array.isArray(data.hqAwsMonitoring) && data.hqAwsMonitoring.length > 0
          ? data.hqAwsMonitoring
          : createDefaultHqAwsMonitoring(),
      sidebarMenuOrder: normalizeSidebarMenuOrder(data.sidebarMenuOrder),
      gen6SlotMap: ensureGen6SlotMap(data.gen6SlotMap),
    };
    ensureAccountsInState(parsedBackup);
    return parsedBackup;
  }

  window.PulseData = {
    AVATAR_COLORS,
    KPI_CATEGORIES,
    AWS_DAYS,
    AWS_MON_SUN_DAYS,
    AWS_PROJECTS,
    TETON3_TEST_BAYS,
    NON_TETON_PROJECTS,
    createEmptyTeton3RackRow,
    createDefaultTeton3Racks,
    createEmptyNonTetonRackRow,
    createDefaultNonTetonRacks,
    createEmptyHqAwsMonitoringRow,
    createDefaultHqAwsMonitoring,
    normalizeRackLocation,
    PERMISSION_DEFS,
    SIDEBAR_MENU_DEFS,
    getDefaultSidebarMenuOrder,
    normalizeSidebarMenuOrder,
    createEmptyPermissions,
    createAllPermissions,
    createDefaultAdminAccount,
    ensureAccountFields,
    ensureAccountsInState,
    hasPermission,
    getSessionAccountId,
    setSessionAccountId,
    getAwsProjectMeta,
    getAwsDayKeyForDate,
    diffDaysIso,
    getDefaultAwsRetention,
    buildAwsHistoryFromWeeks,
    upsertAwsHistoryEntry,
    pruneExpiredAwsData,
    clearAllAwsDataNow,
    getCategoryMeta,
    getDefaultState,
    getDefaultAwsWeeks,
    getDefaultAwsProjectTargets,
    ensureAwsProjectTargets,
    getDefaultAwsGraphSettings,
    createEmptyAwsWeek,
    ensureWeekProjects,
    getAwsProjectDays,
    getAwsWeekTotals,
    DAILY_AWS_SHIFTS,
    getCurrentShiftKey,
    getDailyAwsShiftMeta,
    createDefaultDailyAwsShiftData,
    ensureDailyAwsShifts,
    getDailyAwsShiftRecord,
    createDefaultDailyAwsReport,
    createDefaultTestingStatusData,
    ensureDailyAwsTestingStatus,
    calcTestingStatusTotals,
    calcDailyAwsRowMetrics,
    calcDailyAwsTotals,
    GEN6_HOURS,
    GEN6_DAY_HOURS,
    GEN6_NIGHT_HOURS,
    GEN6_SLOT_STATUSES,
    GEN6_SLOT_POSITIONS,
    createDefaultGen6SlotMap,
    ensureGen6SlotMap,
    calcGen6SlotCounts,
    createDefaultGen6Shift,
    ensureDailyAwsGen6,
    calcGen6Totals,
    getFridayStartIso,
    getMondayStartIso,
    addDaysIso,
    formatWeekRange,
    loadState,
    saveState,
    resetState,
    initLanSync,
    getLanStatus,
    onLanStatusChange,
    onRemoteState,
    forceLanSync,
    getClientSessionId,
    sendPresenceHeartbeat,
    sendPresenceLogout,
    fetchOnlineUsers,
    getOnlineUsers,
    onOnlineUsersChange,
    generateId,
    escapeHtml,
    getInitials,
    calcAttainment,
    getTier,
    formatNumber,
    formatCurrency,
    formatMetricValue,
    parseLocalDate,
    formatDateDisplay,
    getTodayIso,
    getMonthLabel,
    getRecordLabel,
    exportToCsv,
    exportJsonBackup,
    parseJsonBackup,
  };
})();
