/* ============================================================
   AWS DAILY REPORT — Main Application Controller
   Account Profile, AWS Weekly Graphs & Daily Report Sheet
   ============================================================ */

(function () {
  "use strict";

  const D = window.PulseData;
  const C = window.PulseCharts;

  const THEME_KEY = "pulsehr_theme";

  const VIEW_META = {
    dashboard: {
      title: "Summary Dashboard",
      subtitle: "Live weekly graphs and totals for Headnode L10, Jbog L10, Teton3pds L11, and CM SW L10.",
    },
    employees: {
      title: "Account Profile",
      subtitle: "View account details, update your password, and manage user access permissions.",
    },
    record: {
      title: "Record Data",
      subtitle: "Log performance metrics.",
    },
    reports: {
      title: "Data Reports & Exports",
      subtitle: "Filter performance records, view employee rollups, and export CSV or PDF reports.",
    },
    "aws-project": {
      title: "AWS Project — Weekly Input & Output",
      subtitle: "Track Friday to Thursday total numbers, hover comments, and weekly input graphs.",
    },
    "daily-report-aws": {
      title: "Daily Report AWS",
      subtitle: "TETON3PDS & Non-TETON daily Capacity, Plan, Actual, GAP, and Percentage tracker.",
    },
    "teton3pds-l11": {
      title: "Teton3pds L11 — Racks",
      subtitle: "Track Teton3pds Racks by Test Bay (Bay 1–Bay 11), Rack Location (RK-XXX), Serial No., Part No., Stage, and Remarks.",
    },
    "non-teton-rack": {
      title: "Non Teton Racks",
      subtitle: "Track Non Teton Racks by Test Bay (Bay 1–Bay 11), Rack Location (RK-XXX), Serial No., Part No., Stage, and Remarks.",
    },
    "hq-aws-blade": {
      title: "Under HQ / AWS Customer Blade",
      subtitle: "Data gathering for blades & racks under HQ / AWS monitoring (add, edit, delete, and track release dates).",
    },
    "email-generate": {
      title: "Email Generate — AWS Shift Report",
      subtitle: "Generate and copy-paste formatted Shift Report emails directly from Daily Report AWS data.",
    },
  };

  let state = D.loadState();

  const ui = {
    view: "employees",
    currentUserId: D.getSessionAccountId(),
    activeEmployeeId: null,
    revealedPasswords: new Set(),
    dashWeekStart: D.getFridayStartIso(new Date()),
    dashProjectId: "all",
    dashMode: "input", // 'input' | 'both' | 'output'
    dashTrendDate: D.getTodayIso(),
    dashTrendMode: "both", // 'both' | 'input' | 'output'
    reportMode: "detailed", // 'detailed' | 'rollup'
    reportSort: { key: "date", dir: "desc" },
    selectedSwatchColor: D.AVATAR_COLORS[0],
    awsWeekStart: D.getFridayStartIso(new Date()),
    awsMonSunStart: D.getMondayStartIso(new Date()),
    awsMonSunSelectedDate: D.getTodayIso(),
    awsProjectId: "all", // 'all' | 'headnode_l10' | 'jbog_l10' | 'teton3pds_rack_l11' | 'cm_sw_l10'
    awsEditProjectId: "headnode_l10",
    awsSelectedDay: "fri",
    awsChartMode: (state.awsGraphSettings && state.awsGraphSettings.defaultMode) || "both",
    awsMonSunChartMode: (state.awsGraphSettings && state.awsGraphSettings.defaultMode) || "both",
    awsSettingsCycle: "fri-thu", // 'fri-thu' | 'mon-sun'
    awsStatusDate: D.getTodayIso(),
    awsBatchDraft: null,
    awsBatchTargetsDraft: null,
    awsBatchProjectId: "headnode_l10",
    dailyAwsDate: D.getTodayIso(),
    dailyAwsShift: D.getCurrentShiftKey(), // 'day' (8AM-8PM) | 'night' (8PM-8AM)
    gen6Shift: D.getCurrentShiftKey(), // 'day' | 'night'
    emailGenGroup: "",
    emailGenTheme: "dark", // 'dark' | 'light'
    emailGenIncludeGen6: true,
    emailGenIncludeSlotMap: true,
    emailGenIncludeHandover: true,
    emailGenCause: "",
    handoverAutoBullet: true,
    collapsedRackGroups: {
      teton3: {},
      nonteton: {},
    },
  };

  /* ==================== HELPERS ==================== */

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message, type) {
    const region = $("toastRegion");
    if (!region) return;
    const toast = document.createElement("div");
    toast.className = "toast" + (type ? ` ${type}` : "");
    toast.textContent = message;
    region.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s ease";
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  }

  function getEmployeeById(id) {
    return state.employees.find((e) => e.id === id) || null;
  }

  function getEmployeeRecords(employeeId, recordsList) {
    const src = recordsList || state.records;
    return src.filter((r) => r.employeeId === employeeId);
  }

  function getEmployeeMetricsSummary(employeeId, recordsList) {
    const recs = getEmployeeRecords(employeeId, recordsList);
    if (recs.length === 0) {
      return {
        count: 0,
        avgAttainment: 0,
        totalSales: 0,
        salesTarget: 0,
        avgScore: null,
        onTargetCount: 0,
        onTargetRate: 0,
      };
    }

    let attainmentSum = 0;
    let totalSales = 0;
    let salesTarget = 0;
    let scoreSum = 0;
    let scoreCount = 0;
    let onTargetCount = 0;

    recs.forEach((r) => {
      const att = D.calcAttainment(r.actual, r.target);
      attainmentSum += att;
      if (att >= 100) onTargetCount += 1;
      if (r.category === "sales_revenue") {
        totalSales += Number(r.actual) || 0;
        salesTarget += Number(r.target) || 0;
      }
      if (r.category === "quality_score" || r.category === "csat_score") {
        scoreSum += Number(r.actual) || 0;
        scoreCount += 1;
      }
    });

    return {
      count: recs.length,
      avgAttainment: Math.round((attainmentSum / recs.length) * 10) / 10,
      totalSales,
      salesTarget,
      avgScore: scoreCount > 0 ? Math.round((scoreSum / scoreCount) * 10) / 10 : null,
      onTargetCount,
      onTargetRate: Math.round((onTargetCount / recs.length) * 1000) / 10,
    };
  }

  function getSuggestedTarget(employeeId, categoryId) {
    const emp = getEmployeeById(employeeId);
    const meta = D.getCategoryMeta(categoryId);
    if (emp && emp.targets && meta.targetKey) {
      const val = Number(emp.targets[meta.targetKey]);
      if (Number.isFinite(val) && val > 0) return val;
    }
    return meta.defaultTarget;
  }

  function statusPillClass(status) {
    if (status === "Active") return "pill-success";
    if (status === "On Leave") return "pill-warning";
    return "pill-neutral";
  }

  function updateAttainmentPreview(actualVal, targetVal, previewEl) {
    if (!previewEl) return;
    const a = Number(actualVal);
    const t = Number(targetVal);
    previewEl.classList.remove("tier-exceeding", "tier-ontrack", "tier-below");

    if (
      actualVal === "" ||
      targetVal === "" ||
      !Number.isFinite(a) ||
      !Number.isFinite(t) ||
      t <= 0
    ) {
      previewEl.innerHTML = `
        <div>
          <div class="preview-label">Live Target Attainment Preview</div>
          <div class="preview-sub">Enter actual &amp; target values to calculate attainment automatically</div>
        </div>
        <div class="preview-value">—</div>
      `;
      return;
    }

    const att = D.calcAttainment(a, t);
    const tier = D.getTier(att);
    const delta = a - t;
    const deltaSign = delta >= 0 ? "+" : "";
    previewEl.classList.add(`tier-${tier.key}`);
    previewEl.innerHTML = `
      <div>
        <div class="preview-label">${D.escapeHtml(tier.label)} Target</div>
        <div class="preview-sub">Variance vs target: ${deltaSign}${D.formatNumber(delta, 1)}</div>
      </div>
      <div class="preview-value">${D.formatNumber(att, 1)}%</div>
    `;
  }

  /* ==================== THEME & NAVIGATION ==================== */

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
  }

  function closeMobileSidebar() {
    $("sidebar").classList.remove("open");
    $("sidebarBackdrop").hidden = true;
  }

  function openMobileSidebar() {
    $("sidebar").classList.add("open");
    $("sidebarBackdrop").hidden = false;
  }

  /* ==================== AUTH & ACCESS CONTROL ==================== */

  function getCurrentUser() {
    if (!ui.currentUserId) return null;
    return getEmployeeById(ui.currentUserId);
  }

  function isCurrentUserAdmin() {
    const user = getCurrentUser();
    return Boolean(user && user.roleType === "admin");
  }

  function canAccessView(viewName) {
    const user = getCurrentUser();
    if (!user) return false;
    if (viewName === "employees") return true; // Account Profile always accessible
    if (user.roleType === "admin") return true;
    const permMap = {
      dashboard: "dashboard",
      "hq-aws-blade": "hqAwsBlade",
      record: "recordKpi",
      reports: "reports",
      "aws-project": "awsProject",
      "daily-report-aws": "dailyReportAws",
      "email-generate": "dailyReportAws",
      "teton3pds-l11": "teton3pdsL11",
      "non-teton-rack": "nonTetonRack",
    };
    const key = permMap[viewName];
    return key ? D.hasPermission(user, key) : false;
  }

  function getDefaultViewForUser(user) {
    if (!user) return "employees";
    if (user.roleType === "admin") return "dashboard";
    if (D.hasPermission(user, "dashboard")) return "dashboard";
    if (D.hasPermission(user, "hqAwsBlade")) return "hq-aws-blade";
    if (D.hasPermission(user, "awsProject")) return "aws-project";
    if (D.hasPermission(user, "dailyReportAws")) return "daily-report-aws";
    if (D.hasPermission(user, "teton3pdsL11")) return "teton3pds-l11";
    if (D.hasPermission(user, "nonTetonRack")) return "non-teton-rack";
    if (D.hasPermission(user, "recordKpi")) return "record";
    if (D.hasPermission(user, "reports")) return "reports";
    return "employees"; // Empty settings -> Account Profile only
  }

  function suggestNextAccountId() {
    const existing = new Set(
      state.employees.map((e) => String(e.code || "").toUpperCase())
    );
    let num = 1;
    while (existing.has(`YM${String(num).padStart(5, "0")}`)) num += 1;
    return `YM${String(num).padStart(5, "0")}`;
  }

  function normalizeUserAccountId(rawCode) {
    const trimmed = String(rawCode || "").trim();
    if (/^ym/i.test(trimmed)) {
      return "YM" + trimmed.slice(2);
    }
    return trimmed;
  }

  function isValidYmUserId(code) {
    return /^YM[A-Za-z0-9_-]{3,}$/.test(String(code || "").trim());
  }

  function switchAuthTab(tabName) {
    const isLogin = tabName === "login";
    $("loginForm").hidden = !isLogin;
    $("registerForm").hidden = isLogin;
    $("loginError").hidden = true;
    $("registerError").hidden = true;
    const forgotNote = $("forgotPwdNote");
    if (forgotNote) forgotNote.hidden = true;
    const heading = $("authHeading");
    if (heading) heading.textContent = isLogin ? "LOGIN PAGE" : "SIGN UP";
    if (!isLogin && !$("regAccountId").value.trim()) {
      $("regAccountId").value = suggestNextAccountId();
    }
  }

  function applyAccessControls() {
    const user = getCurrentUser();
    const authOverlay = $("authOverlay");
    const appShell = $("appShell");

    if (!user) {
      D.setSessionAccountId(null);
      ui.currentUserId = null;
      authOverlay.hidden = false;
      appShell.hidden = true;
      return false;
    }

    authOverlay.hidden = true;
    appShell.hidden = false;

    const isAdmin = user.roleType === "admin";

    // Admin-only sections and buttons
    document.querySelectorAll('[data-admin-only="true"]').forEach((el) => {
      el.hidden = !isAdmin;
    });

    // Permission-gated menus and buttons
    document.querySelectorAll("[data-perm]").forEach((el) => {
      const permKey = el.dataset.perm;
      el.hidden = !D.hasPermission(user, permKey);
    });

    // Update Account Profile badge count (total accounts for admin, 1 for standard user)
    $("navEmployeeCount").textContent = isAdmin
      ? String(state.employees.length)
      : "1";

    // Update signed-in user card in sidebar footer
    const userBox = $("sidebarUserBox");
    if (userBox) {
      userBox.innerHTML = `
        <span class="avatar avatar-sm" style="background:${D.escapeHtml(user.color)}">${D.escapeHtml(D.getInitials(user.name))}</span>
        <div class="sidebar-user-meta">
          <div class="sidebar-user-name">${D.escapeHtml(user.name)}</div>
          <div class="sidebar-user-sub">${D.escapeHtml(user.code)} · ${isAdmin ? "Admin" : "User"}</div>
        </div>
        <span class="pill ${isAdmin ? "pill-primary" : "pill-neutral"}" style="font-size:10px;padding:1px 6px">${isAdmin ? "ADMIN" : "USER"}</span>
      `;
    }

    if (!canAccessView(ui.view)) {
      ui.view = getDefaultViewForUser(user);
    }
    return true;
  }

  function handleLoginSubmit(e) {
    e.preventDefault();
    const idInput = $("loginAccountId").value.trim().toLowerCase();
    const pwdInput = $("loginPassword").value;
    const errEl = $("loginError");
    errEl.hidden = true;

    if (!idInput || !pwdInput) {
      errEl.textContent = "Please enter both your Account ID and Password.";
      errEl.hidden = false;
      return;
    }

    const account = state.employees.find(
      (emp) =>
        (String(emp.code || "").trim().toLowerCase() === idInput ||
          String(emp.email || "").trim().toLowerCase() === idInput) &&
        String(emp.password || "") === pwdInput
    );

    if (!account) {
      errEl.textContent = "Invalid Account ID or Password. Please try again.";
      errEl.hidden = false;
      return;
    }

    if (account.status === "Inactive") {
      errEl.textContent = "This account is marked Inactive. Please contact an Administrator.";
      errEl.hidden = false;
      return;
    }

    ui.currentUserId = account.id;
    ui.activeEmployeeId = null;
    ui.revealedPasswords.clear();
    D.setSessionAccountId(account.id);
    $("loginForm").reset();
    ui.view = getDefaultViewForUser(account);
    refreshAll();
    pulsePresenceNow();
    if (isCurrentUserAdmin()) {
      D.fetchOnlineUsers();
    }
    showToast(`Signed in as ${account.name} (${account.code}).`, "success");
  }

  function handleRegisterSubmit(e) {
    e.preventDefault();
    const name = $("regName").value.trim();
    const code = normalizeUserAccountId($("regAccountId").value);
    const pwd = $("regPassword").value;
    const confirm = $("regConfirmPassword").value;
    const errEl = $("registerError");
    errEl.hidden = true;

    if (!name || !code || !pwd) {
      errEl.textContent = "Please fill in Full Name, Account ID, and Password.";
      errEl.hidden = false;
      return;
    }
    if (!isValidYmUserId(code)) {
      errEl.textContent =
        "User Account ID must start with YM followed by at least 3 characters (e.g., YM12345).";
      errEl.hidden = false;
      return;
    }
    if (pwd.length < 4) {
      errEl.textContent = "Password must be at least 4 characters long.";
      errEl.hidden = false;
      return;
    }
    if (pwd !== confirm) {
      errEl.textContent = "Passwords do not match.";
      errEl.hidden = false;
      return;
    }
    const dup = state.employees.some(
      (emp) => String(emp.code || "").trim().toLowerCase() === code.toLowerCase()
    );
    if (dup) {
      errEl.textContent = `Account ID "${code}" already exists. Choose a different Account ID.`;
      errEl.hidden = false;
      return;
    }

    const newAccount = {
      id: D.generateId("emp"),
      code,
      name,
      password: pwd,
      roleType: "user",
      permissions: D.createEmptyPermissions(), // Empty settings: Account Profile & Change Password only
      role: "Standard User",
      department: "General",
      email: "",
      location: "",
      hireDate: D.getTodayIso(),
      status: "Active",
      color: D.AVATAR_COLORS[state.employees.length % D.AVATAR_COLORS.length],
      bio: "",
      targets: { sales: 0, deals: 0, quality: 0, csat: 0 },
    };

    state.employees.push(newAccount);
    D.saveState(state);

    ui.currentUserId = newAccount.id;
    ui.activeEmployeeId = null;
    ui.revealedPasswords.clear();
    D.setSessionAccountId(newAccount.id);
    $("registerForm").reset();
    ui.view = "employees"; // Empty settings -> Account Profile only
    refreshAll();
    pulsePresenceNow();
    showToast(`Account ${code} created! Signed in as ${name}.`, "success");
  }

  function handleSignOut() {
    D.sendPresenceLogout(false);
    D.setSessionAccountId(null);
    ui.currentUserId = null;
    ui.activeEmployeeId = null;
    ui.revealedPasswords.clear();
    C.hideTooltip();
    switchAuthTab("login");
    applyAccessControls();
    showToast("Signed out successfully.", "success");
  }

  function handleChangePasswordSubmit(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) return;

    const currentPwd = $("cpCurrent").value;
    const newPwd = $("cpNew").value;
    const confirmPwd = $("cpConfirm").value;

    if (currentPwd !== String(user.password || "")) {
      showToast("Current password is incorrect.", "danger");
      $("cpCurrent").focus();
      return;
    }
    if (!newPwd || newPwd.length < 4) {
      showToast("New password must be at least 4 characters.", "danger");
      $("cpNew").focus();
      return;
    }
    if (newPwd !== confirmPwd) {
      showToast("New password and confirmation do not match.", "danger");
      $("cpConfirm").focus();
      return;
    }

    user.password = newPwd;
    D.saveState(state);
    $("changePasswordForm").reset();
    renderEmployeesView();
    showToast("Password updated successfully.", "success");
  }

  function switchView(viewName, options) {
    const opts = options || {};
    const targetName = canAccessView(viewName) ? viewName : "employees";
    ui.view = targetName;
    if (targetName !== "employees") {
      ui.activeEmployeeId = null;
    } else if (opts.employeeId !== undefined) {
      ui.activeEmployeeId = isCurrentUserAdmin() ? opts.employeeId : null;
    }
    if (targetName === "aws-project") {
      if (opts.dayKey) ui.awsSelectedDay = opts.dayKey;
      if (opts.projectId) {
        ui.awsProjectId = opts.projectId;
        if (opts.projectId !== "all") ui.awsEditProjectId = opts.projectId;
      }
    }

    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const targetView = $(`view-${targetName}`);
    if (targetView) targetView.classList.add("active");

    document.querySelectorAll(".nav-item").forEach((btn) => {
      const isMatch = btn.dataset.view === targetName;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });

    const awsCard = $("sidebarAwsWidget");
    if (awsCard) {
      awsCard.classList.toggle("active", targetName === "aws-project");
    }

    const meta = VIEW_META[targetName] || VIEW_META.employees;
    $("pageTitle").textContent = meta.title;
    $("pageSubtitle").textContent = meta.subtitle;

    closeMobileSidebar();
    C.hideTooltip();
    closeRackColorPopover();
    renderCurrentView();
    pulsePresenceNow();
  }

  function openEmployeeProfile(employeeId) {
    if (!getEmployeeById(employeeId)) return;
    switchView("employees", { employeeId });
  }

  /* ==================== POPULATE SELECTS & SIDEBAR ==================== */

  function populateSelectOptions() {
    const empSorted = [...state.employees].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const empOptionsAll =
      `<option value="all">All Employees (${empSorted.length})</option>` +
      empSorted
        .map(
          (e) =>
            `<option value="${D.escapeHtml(e.id)}">${D.escapeHtml(e.name)} (${D.escapeHtml(e.code)})</option>`
        )
        .join("");

    const empOptionsRequired = empSorted.length
      ? empSorted
          .map(
            (e) =>
              `<option value="${D.escapeHtml(e.id)}">${D.escapeHtml(e.name)} — ${D.escapeHtml(e.department)}</option>`
          )
          .join("")
      : `<option value="">No employees yet — create a profile first</option>`;

    const catOptionsAll =
      `<option value="all">All Categories</option>` +
      D.KPI_CATEGORIES.map(
        (c) => `<option value="${D.escapeHtml(c.id)}">${D.escapeHtml(c.label)}</option>`
      ).join("");

    const catOptionsRequired = D.KPI_CATEGORIES.map(
      (c) => `<option value="${D.escapeHtml(c.id)}">${D.escapeHtml(c.label)}</option>`
    ).join("");

    const departments = Array.from(
      new Set(state.employees.map((e) => e.department).filter(Boolean))
    ).sort();
    const deptOptions =
      `<option value="all">All Departments</option>` +
      departments
        .map((d) => `<option value="${D.escapeHtml(d)}">${D.escapeHtml(d)}</option>`)
        .join("");

    function setOptionsPreservingValue(selectEl, html, fallback) {
      if (!selectEl) return;
      const prev = selectEl.value;
      selectEl.innerHTML = html;
      const valid = Array.from(selectEl.options).some((o) => o.value === prev);
      if (valid) {
        selectEl.value = prev;
      } else if (fallback !== undefined) {
        selectEl.value = fallback;
      }
    }

    setOptionsPreservingValue($("empDeptFilter"), deptOptions, "all");
    setOptionsPreservingValue($("profileHistoryCategoryFilter"), catOptionsAll, "all");
    setOptionsPreservingValue($("repEmployeeFilter"), empOptionsAll, "all");
    setOptionsPreservingValue($("repCategoryFilter"), catOptionsAll, "all");

    setOptionsPreservingValue($("recEmployee"), empOptionsRequired);
    setOptionsPreservingValue($("recCategory"), catOptionsRequired);
    setOptionsPreservingValue($("modRecEmployee"), empOptionsRequired);
    setOptionsPreservingValue($("modRecCategory"), catOptionsRequired);
  }

  function getAwsWeek(weekStartIso, createIfMissing) {
    if (!Array.isArray(state.awsWeeks)) state.awsWeeks = [];
    let week = state.awsWeeks.find((w) => w.weekStart === weekStartIso);
    if (!week) {
      week = D.createEmptyAwsWeek(weekStartIso);
      if (createIfMissing) {
        state.awsWeeks.push(week);
        state.awsWeeks.sort((a, b) => b.weekStart.localeCompare(a.weekStart));
      }
    } else {
      D.ensureWeekProjects(week);
    }
    return week;
  }

  function buildAwsDayRows(week, projectId) {
    const pid = projectId || ui.awsProjectId || "all";
    const daysMap = D.getAwsProjectDays(week, pid);
    return D.AWS_DAYS.map((d) => {
      const iso = D.addDaysIso(week.weekStart, d.offset);
      const cell = daysMap[d.key] || {
        input: 0,
        inputComment: "",
        output: 0,
        outputComment: "",
      };
      return {
        ...d,
        dateIso: iso,
        dateLabel: D.formatDateDisplay(iso).replace(/, \d{4}$/, ""),
        input: Number(cell.input) || 0,
        inputComment: String(cell.inputComment || ""),
        output: Number(cell.output) || 0,
        outputComment: String(cell.outputComment || ""),
        byProject: cell.byProject || null,
      };
    });
  }

  function buildAwsWeeklyCommentSummaryTooltip(rows, type) {
    const isInput = type === "input";
    const title = isInput
      ? "Weekly Input Comments (Fri → Thu)"
      : "Weekly Output Comments (Fri → Thu)";
    const lines = rows.map((r) => {
      const val = isInput ? r.input : r.output;
      const comment = isInput ? r.inputComment : r.outputComment;
      const snippet = comment
        ? D.escapeHtml(comment)
        : "<em style='opacity:0.65'>No comment</em>";
      return `<div><b>${D.escapeHtml(r.short)} (${D.formatNumber(val, 0)}):</b> ${snippet}</div>`;
    });
    return `<strong>${title}</strong>${lines.join("")}`;
  }

  function applySidebarMenuOrder() {
    const listEl = $("sidebarMenuList");
    if (!listEl) return;
    const order = D.normalizeSidebarMenuOrder(state.sidebarMenuOrder);
    state.sidebarMenuOrder = order;
    order.forEach((key) => {
      const node = listEl.querySelector(`[data-menu-key="${key}"]`);
      if (node) listEl.appendChild(node);
    });
  }

  function moveSidebarMenuItem(menuKey, direction) {
    if (!isCurrentUserAdmin()) {
      showToast("Only Administrator accounts can rearrange the sidebar menu.", "danger");
      return;
    }
    const order = D.normalizeSidebarMenuOrder(state.sidebarMenuOrder);
    const idx = order.indexOf(menuKey);
    const nextIdx = idx + direction;
    if (idx < 0 || nextIdx < 0 || nextIdx >= order.length) return;
    const tmp = order[idx];
    order[idx] = order[nextIdx];
    order[nextIdx] = tmp;
    state.sidebarMenuOrder = order;
    D.saveState(state);
    applySidebarMenuOrder();
    renderAdminMenuOrderLists(menuKey);
  }

  function resetSidebarMenuOrder() {
    if (!isCurrentUserAdmin()) return;
    state.sidebarMenuOrder = D.getDefaultSidebarMenuOrder();
    D.saveState(state);
    applySidebarMenuOrder();
    renderAdminMenuOrderLists();
    showToast("Reset sidebar menu order to default.", "success");
  }

  function renderAdminMenuOrderLists(highlightKey) {
    const containers = [$("adminMenuOrderList"), $("menuOrderModalList")].filter(Boolean);
    if (!containers.length) return;
    const order = D.normalizeSidebarMenuOrder(state.sidebarMenuOrder);
    const defMap = new Map(D.SIDEBAR_MENU_DEFS.map((m) => [m.key, m]));

    const html = order
      .map((key, idx) => {
        const meta = defMap.get(key) || { key, label: key, group: "Menu" };
        const isFirst = idx === 0;
        const isLast = idx === order.length - 1;
        const movedCls = highlightKey === key ? " is-moved" : "";
        const pillCls = meta.group === "Section" ? "pill-info" : "pill-neutral";
        return `
          <div class="menu-order-item${movedCls}" data-order-key="${D.escapeHtml(key)}">
            <div class="menu-order-left">
              <span class="menu-order-num">${idx + 1}</span>
              <span class="menu-order-name">${D.escapeHtml(meta.label)}</span>
              <span class="pill ${pillCls}" style="font-size:10.5px;padding:1px 7px">${D.escapeHtml(meta.group)}</span>
            </div>
            <div class="menu-order-actions">
              <button type="button" class="menu-order-btn" data-menu-up="${D.escapeHtml(key)}" title="Move ${D.escapeHtml(meta.label)} up" aria-label="Move ${D.escapeHtml(meta.label)} up"${isFirst ? " disabled" : ""}>↑ Up</button>
              <button type="button" class="menu-order-btn" data-menu-down="${D.escapeHtml(key)}" title="Move ${D.escapeHtml(meta.label)} down" aria-label="Move ${D.escapeHtml(meta.label)} down"${isLast ? " disabled" : ""}>↓ Down</button>
            </div>
          </div>
        `;
      })
      .join("");

    containers.forEach((container) => {
      container.innerHTML = html;
      container.querySelectorAll("[data-menu-up]").forEach((btn) => {
        btn.addEventListener("click", () => moveSidebarMenuItem(btn.dataset.menuUp, -1));
      });
      container.querySelectorAll("[data-menu-down]").forEach((btn) => {
        btn.addEventListener("click", () => moveSidebarMenuItem(btn.dataset.menuDown, 1));
      });
    });
  }

  function renderSidebar() {
    applySidebarMenuOrder();
    $("navEmployeeCount").textContent = isCurrentUserAdmin()
      ? String(state.employees.length)
      : "1";

    const dailyBadge = $("navDailyAwsPct");
    if (dailyBadge) {
      const dailyRep = getDailyAwsReport(ui.dailyAwsDate, false);
      const dailyTotals = D.calcDailyAwsTotals(dailyRep, ui.dailyAwsShift);
      dailyBadge.textContent = `${Math.round(dailyTotals.pct)}%`;
    }

    const teton3Badge = $("navTeton3RackCount");
    if (teton3Badge) {
      teton3Badge.textContent = String(countActiveRacks("teton3"));
    }

    const nonTetonBadge = $("navNonTetonRackCount");
    if (nonTetonBadge) {
      nonTetonBadge.textContent = String(countActiveRacks("nonteton"));
    }

    const hqAwsBadge = $("navHqAwsBladeCount");
    if (hqAwsBadge) {
      hqAwsBadge.textContent = String(countActiveHqAwsRows());
    }

    const container = $("sidebarAwsWidget");
    if (!container) return;

    const week = getAwsWeek(ui.awsWeekStart, false);
    const rows = buildAwsDayRows(week, "all");
    const totals = D.getAwsWeekTotals(week, "all");

    const inputSummaryTip = buildAwsWeeklyCommentSummaryTooltip(rows, "input");
    const outputSummaryTip = buildAwsWeeklyCommentSummaryTooltip(rows, "output");

    const projectLinksHtml = D.AWS_PROJECTS.map((p) => {
      const pTotals = D.getAwsWeekTotals(week, p.id);
      const isActive = ui.view === "aws-project" && ui.awsProjectId === p.id;
      const tip = `<strong>${D.escapeHtml(p.name)}</strong>
        Weekly Input: <b>${D.formatNumber(pTotals.totalInput, 0)}</b><br>
        Weekly Output: <b>${D.formatNumber(pTotals.totalOutput, 0)}</b> (${D.formatNumber(pTotals.completionPct, 1)}%)`;
      return `
        <button type="button" class="aws-sb-proj-btn ${isActive ? "active" : ""}"
                data-aws-sb-project="${D.escapeHtml(p.id)}"
                data-tooltip="${D.escapeHtml(tip)}">
          <span class="proj-dot" style="background:${D.escapeHtml(p.color)}"></span>
          <span>${D.escapeHtml(p.name)}</span>
          <span class="aws-sb-proj-val">${D.formatNumber(pTotals.totalInput, 0)}</span>
        </button>
      `;
    }).join("");

    container.classList.toggle("active", ui.view === "aws-project");
    container.innerHTML = `
      <div class="aws-sb-week">
        <span>${D.escapeHtml(D.formatWeekRange(week.weekStart))}</span>
        <span class="pill pill-info" style="padding:1px 6px;font-size:10.5px">${D.formatNumber(totals.completionPct, 0)}%</span>
      </div>
      <div class="aws-sb-totals">
        <div class="aws-sb-metric" tabindex="0" data-tooltip="${D.escapeHtml(inputSummaryTip)}">
          <div class="aws-sb-metric-label"><span>Total Input</span><span>💬</span></div>
          <div class="aws-sb-metric-val input-color">${D.formatNumber(totals.totalInput, 0)}</div>
        </div>
        <div class="aws-sb-metric" tabindex="0" data-tooltip="${D.escapeHtml(outputSummaryTip)}">
          <div class="aws-sb-metric-label"><span>Total Output</span><span>💬</span></div>
          <div class="aws-sb-metric-val output-color">${D.formatNumber(totals.totalOutput, 0)}</div>
        </div>
      </div>
      <div class="aws-sb-projects" aria-label="AWS Projects">
        ${projectLinksHtml}
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="openAwsProjectBtn" style="width:100%">
        Open All AWS Graphs →
      </button>
    `;

    C.bindInteractiveTooltips(container);

    const openBtn = $("openAwsProjectBtn");
    if (openBtn) {
      openBtn.addEventListener("click", () =>
        switchView("aws-project", { projectId: "all" })
      );
    }
    container.querySelectorAll("[data-aws-sb-project]").forEach((btn) => {
      btn.addEventListener("click", () => {
        C.hideTooltip();
        switchView("aws-project", { projectId: btn.dataset.awsSbProject });
      });
    });
  }

  /* ==================== VIEW 1: SUMMARY DASHBOARD (AWS 4 PROJECTS) ==================== */

  function populateDashWeekSelect() {
    const sel = $("dashWeekFilter");
    if (!sel) return;
    const weekSet = new Set((state.awsWeeks || []).map((w) => w.weekStart));
    weekSet.add(ui.dashWeekStart);
    weekSet.add(D.getFridayStartIso(new Date()));

    const sorted = Array.from(weekSet).sort((a, b) => b.localeCompare(a));
    const currentFri = D.getFridayStartIso(new Date());
    sel.innerHTML = sorted
      .map((friIso) => {
        const range = D.formatWeekRange(friIso);
        const tag = friIso === currentFri ? " (Current)" : "";
        return `<option value="${D.escapeHtml(friIso)}">Fri ${D.escapeHtml(range)}${tag}</option>`;
      })
      .join("");
    sel.value = ui.dashWeekStart;
  }

  function getDashProjectDisplayName(proj) {
    if (!proj) return "All 4 Projects";
    if (proj.id === "teton3pds_rack_l11") return "Teton3pds L11";
    return proj.name;
  }

  function getAwsProjectNotesList() {
    if (!Array.isArray(state.awsProjectNotes)) state.awsProjectNotes = [];
    return state.awsProjectNotes;
  }

  function noteTypePillClass(type) {
    if (type === "Issue") return "pill-danger";
    if (type === "Highlight") return "pill-success";
    return "pill-info";
  }

  function resetDashboardNoteForm() {
    const editIdEl = $("dashNoteEditId");
    const txtEl = $("dashNoteTextInput");
    const submitBtn = $("dashNoteSubmitBtn");
    const cancelBtn = $("dashNoteCancelEditBtn");
    if (editIdEl) editIdEl.value = "";
    if (txtEl) txtEl.value = "";
    if (submitBtn) submitBtn.textContent = "+ Add Comment";
    if (cancelBtn) cancelBtn.hidden = true;
  }

  function saveDashboardProjectNote(e) {
    e.preventDefault();
    const projId = $("dashNoteProjectSelect").value || "headnode_l10";
    const type = $("dashNoteTypeSelect").value || "Update";
    const text = ($("dashNoteTextInput").value || "").trim();
    const editId = ($("dashNoteEditId").value || "").trim();

    if (!text) {
      showToast("Please enter comment details for the issue, highlight, or update.", "danger");
      $("dashNoteTextInput").focus();
      return;
    }

    const notes = getAwsProjectNotesList();
    const curUser = getCurrentUser();
    const authorName = curUser ? curUser.name : "User";
    const authorCode = curUser ? curUser.code : "";

    if (editId) {
      const target = notes.find((n) => n.id === editId);
      if (target) {
        target.projectId = projId;
        target.type = type;
        target.text = text;
        target.updatedAt = new Date().toISOString();
        D.saveState(state);
        resetDashboardNoteForm();
        renderDashboard();
        showToast("Updated project comment.", "success");
        return;
      }
    }

    notes.unshift({
      id: D.generateId("note"),
      projectId: projId,
      type,
      text,
      authorName,
      authorCode,
      date: D.getTodayIso(),
      createdAt: new Date().toISOString(),
    });
    D.saveState(state);
    resetDashboardNoteForm();
    renderDashboard();
    const pm = D.getAwsProjectMeta(projId);
    showToast(`Added ${type} for ${pm ? getDashProjectDisplayName(pm) : projId}.`, "success");
  }

  function renderDashboardProjectNotes(activeProjId, activeProjMeta) {
    const notes = getAwsProjectNotesList();
    const filtered =
      activeProjId && activeProjId !== "all"
        ? notes.filter((n) => n.projectId === activeProjId)
        : notes;

    const titleEl = $("dashNotesTitle");
    if (titleEl) {
      titleEl.textContent = activeProjMeta
        ? `${getDashProjectDisplayName(activeProjMeta)} — Issues, Highlights & Updates`
        : "Project Comments — Issues, Highlights & Updates";
    }

    const badge = $("dashNotesCountBadge");
    if (badge) {
      badge.textContent = `${filtered.length} Comment${filtered.length === 1 ? "" : "s"}`;
    }

    // Sync project selector in form to currently active project when not actively editing
    const projSel = $("dashNoteProjectSelect");
    const editId = ($("dashNoteEditId") && $("dashNoteEditId").value) || "";
    if (projSel && !editId && activeProjId && activeProjId !== "all") {
      projSel.value = activeProjId;
    }

    const listEl = $("dashProjectNotesList");
    if (!listEl) return;

    if (!filtered.length) {
      const scopeName = activeProjMeta ? getDashProjectDisplayName(activeProjMeta) : "these AWS projects";
      listEl.innerHTML = `
        <div class="project-note-empty">
          No comments recorded for <strong>${D.escapeHtml(scopeName)}</strong> yet.<br>
          Use the form above to add an <strong>Issue</strong>, <strong>Highlight</strong>, or <strong>Update</strong>.
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered
      .map((n) => {
        const pm = D.getAwsProjectMeta(n.projectId);
        const pName = pm ? getDashProjectDisplayName(pm) : n.projectId;
        const pColor = pm ? pm.color : "#6366f1";
        const dateText = n.date ? D.formatDateDisplay(n.date) : "";
        const authorText = n.authorName
          ? `${n.authorName}${n.authorCode ? ` (${n.authorCode})` : ""}`
          : "";
        return `
          <div class="project-note-item" data-note-id="${D.escapeHtml(n.id)}">
            <div class="project-note-top">
              <div class="project-note-badges">
                <span class="project-note-proj-tag">
                  <span class="proj-dot" style="background:${D.escapeHtml(pColor)}"></span>
                  ${D.escapeHtml(pName)}
                </span>
                <span class="pill ${noteTypePillClass(n.type)}" style="font-size:10.5px;padding:1px 7px">${D.escapeHtml(n.type || "Update")}</span>
              </div>
              <div class="project-note-actions">
                <button type="button" class="mini-link-btn" data-edit-note="${D.escapeHtml(n.id)}">Edit</button>
                <button type="button" class="mini-link-btn" data-del-note="${D.escapeHtml(n.id)}" style="color:var(--danger)">Del</button>
              </div>
            </div>
            <div class="project-note-body">${D.escapeHtml(n.text)}</div>
            <div class="project-note-foot">
              <span>${D.escapeHtml(dateText)}${authorText ? ` · ${D.escapeHtml(authorText)}` : ""}</span>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-edit-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = notes.find((n) => n.id === btn.dataset.editNote);
        if (!target) return;
        $("dashNoteEditId").value = target.id;
        $("dashNoteProjectSelect").value = target.projectId || "headnode_l10";
        $("dashNoteTypeSelect").value = target.type || "Update";
        $("dashNoteTextInput").value = target.text || "";
        $("dashNoteSubmitBtn").textContent = "Save Update";
        $("dashNoteCancelEditBtn").hidden = false;
        $("dashNoteTextInput").focus();
      });
    });

    listEl.querySelectorAll("[data-del-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = notes.find((n) => n.id === btn.dataset.delNote);
        if (!target) return;
        if (!window.confirm("Delete this project comment?")) return;
        state.awsProjectNotes = notes.filter((n) => n.id !== btn.dataset.delNote);
        if ($("dashNoteEditId").value === btn.dataset.delNote) {
          resetDashboardNoteForm();
        }
        D.saveState(state);
        renderDashboard();
        showToast("Deleted project comment.", "danger");
      });
    });
  }

  function renderDashboard() {
    populateDashWeekSelect();

    const week = getAwsWeek(ui.dashWeekStart, false);
    const activeProjId = ui.dashProjectId || "all";
    const activeProjMeta = D.getAwsProjectMeta(activeProjId);
    const mode = ui.dashMode || "input";

    $("dashProjectFilter").value = activeProjId;
    $("dashMetricFilter").value = mode;
    document.querySelectorAll("[data-dash-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.dashMode === mode);
    });

    const rows = buildAwsDayRows(week, activeProjId);
    const combinedTotals = D.getAwsWeekTotals(week, "all");
    const activeTotals = D.getAwsWeekTotals(week, activeProjId);
    const graphSettings = getAwsGraphSettings();
    const unitSuffix = graphSettings.unit ? ` ${graphSettings.unit.trim()}` : "";

    // 5 Stat Cards: Headnode L10, Jbog L10, Teton3pds L11, CM SW L10 + Combined Total
    const perProjectCardsHtml = D.AWS_PROJECTS.map((p) => {
      const pTotals = D.getAwsWeekTotals(week, p.id);
      const pRows = buildAwsDayRows(week, p.id);
      const pTier = D.getTier(pTotals.completionPct);
      const pName = getDashProjectDisplayName(p);
      const isSelected = activeProjId === p.id;
      const tip = buildAwsWeeklyCommentSummaryTooltip(
        pRows,
        mode === "output" ? "output" : "input"
      );

      return `
        <div class="stat-card" tabindex="0"
             style="cursor:pointer;${isSelected ? `border-color:${p.color};box-shadow:0 0 0 2px ${p.color}33` : ""}"
             data-dash-card-proj="${D.escapeHtml(p.id)}"
             data-tooltip="${D.escapeHtml(tip)}">
          <div class="stat-top">
            <span class="stat-label" style="display:inline-flex;align-items:center;gap:6px">
              <span class="proj-dot" style="background:${D.escapeHtml(p.color)}"></span>
              ${D.escapeHtml(pName)}
            </span>
            <span class="pill ${pTier.pillClass}">${D.formatNumber(pTotals.completionPct, 1)}%</span>
          </div>
          <div class="stat-value" style="color:${D.escapeHtml(p.color)}">${D.formatNumber(mode === "output" ? pTotals.totalOutput : pTotals.totalInput, 0)}</div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${Math.min(100, pTotals.completionPct)}%;background:${D.escapeHtml(p.color)}"></div>
          </div>
          <div class="stat-foot">
            <span>In: <b>${D.formatNumber(pTotals.totalInput, 0)}</b></span>
            <span>Out: <b>${D.formatNumber(pTotals.totalOutput, 0)}</b></span>
          </div>
        </div>
      `;
    }).join("");

    const allTier = D.getTier(combinedTotals.completionPct);
    const combinedCardHtml = `
      <div class="stat-card" tabindex="0"
           style="cursor:pointer;${activeProjId === "all" ? "border-color:var(--primary);box-shadow:0 0 0 2px var(--primary-soft)" : ""}"
           data-dash-card-proj="all">
        <div class="stat-top">
          <span class="stat-label">All 4 Projects Total</span>
          <span class="pill ${allTier.pillClass}">${D.formatNumber(combinedTotals.completionPct, 1)}%</span>
        </div>
        <div class="stat-value">${D.formatNumber(mode === "output" ? combinedTotals.totalOutput : combinedTotals.totalInput, 0)}</div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.min(100, combinedTotals.completionPct)}%;background:${allTier.color}"></div>
        </div>
        <div class="stat-foot">
          <span>In: <b>${D.formatNumber(combinedTotals.totalInput, 0)}</b></span>
          <span>Out: <b>${D.formatNumber(combinedTotals.totalOutput, 0)}</b></span>
        </div>
      </div>
    `;

    const statsEl = $("dashboardStats");
    statsEl.innerHTML = perProjectCardsHtml + combinedCardHtml;
    C.bindInteractiveTooltips(statsEl);

    statsEl.querySelectorAll("[data-dash-card-proj]").forEach((card) => {
      card.addEventListener("click", () => {
        const pid = card.dataset.dashCardProj;
        ui.dashProjectId = ui.dashProjectId === pid && pid !== "all" ? "all" : pid;
        renderDashboard();
      });
    });

    // Main Full-Width Graph (Headnode L10, Jbog L10, Teton3pds L11, CM SW L10)
    const scopeLabel = activeProjMeta
      ? getDashProjectDisplayName(activeProjMeta)
      : "Headnode L10, Jbog L10, Teton3pds L11 & CM SW L10";

    $("dashMainGraphTitle").textContent = activeProjMeta
      ? `${scopeLabel} — Friday to Thursday Graph`
      : `AWS Projects Summary Graph — ${scopeLabel}`;

    const badgeEl = $("dashGraphTotalBadge");
    if (mode === "output") {
      badgeEl.textContent = `Total Output: ${D.formatNumber(activeTotals.totalOutput, 0)}${unitSuffix}`;
      badgeEl.className = "pill pill-success";
    } else if (mode === "both") {
      badgeEl.textContent = `Input: ${D.formatNumber(activeTotals.totalInput, 0)} · Output: ${D.formatNumber(activeTotals.totalOutput, 0)}${unitSuffix}`;
      badgeEl.className = "pill pill-info";
    } else {
      badgeEl.textContent = `Total Input: ${D.formatNumber(activeTotals.totalInput, 0)}${unitSuffix}`;
      badgeEl.className = "pill pill-primary";
    }

    const effectiveSettings = activeProjMeta
      ? { ...graphSettings, inputColor: activeProjMeta.color }
      : graphSettings;

    C.renderAwsWeeklyChart($("chartBarContainer"), rows, {
      mode,
      projectId: activeProjId,
      settings: effectiveSettings,
      onDayClick: (dayKey, clickedProjId) => {
        if (canAccessView("aws-project")) {
          ui.awsWeekStart = ui.dashWeekStart;
          switchView("aws-project", {
            dayKey,
            projectId: clickedProjId || activeProjId,
          });
        } else if (clickedProjId) {
          ui.dashProjectId = clickedProjId;
          renderDashboard();
        }
      },
    });

    // Project Comments Card: Issues, Highlights & Updates per AWS Project
    renderDashboardProjectNotes(activeProjId, activeProjMeta);

    // Trend Chart: Monday to Sunday Input & Output with Per-Project Target Lines
    const dashMonStart = D.getMondayStartIso(ui.dashTrendDate || D.getTodayIso());
    const monSunRows = buildAwsMonSunRows(dashMonStart, activeProjId);
    const projTarget = getAwsProjectTargetIO(activeProjId);
    const trendRange = D.formatWeekRange(dashMonStart);

    const trendTitle = $("dashTrendTitle");
    if (trendTitle) {
      trendTitle.textContent = activeProjMeta
        ? `${scopeLabel} — Input & Output Target Trend (Mon–Sun)`
        : "Daily Input & Output Target Trend (Monday – Sunday)";
    }
    const trendSub = $("dashTrendSubtitle");
    if (trendSub) {
      trendSub.textContent = `Monday to Sunday (${trendRange}) · ${
        activeProjMeta
          ? "Edit Target Input & Output below to move the target lines."
          : "Showing combined targets across all 4 projects — select a project above to customize its target."
      }`;
    }
    const trendDateEl = $("dashTrendDateInput");
    if (trendDateEl) trendDateEl.value = ui.dashTrendDate || dashMonStart;

    const tInpEl = $("dashTargetInputVal");
    const tOutEl = $("dashTargetOutputVal");
    if (tInpEl && tOutEl) {
      tInpEl.value = projTarget.input;
      tOutEl.value = projTarget.output;
      const isAll = activeProjId === "all";
      tInpEl.disabled = isAll;
      tOutEl.disabled = isAll;
      tInpEl.title = isAll
        ? "Select a specific project (Headnode L10, Jbog L10, Teton3pds L11, or CM SW L10) to edit its Target Input"
        : `Daily Target Input for ${scopeLabel}`;
      tOutEl.title = isAll
        ? "Select a specific project (Headnode L10, Jbog L10, Teton3pds L11, or CM SW L10) to edit its Target Output"
        : `Daily Target Output for ${scopeLabel}`;
    }

    const trendBadge = $("trendBadge");
    if (trendBadge) {
      trendBadge.textContent = `Target In: ${D.formatNumber(projTarget.input, 0)} · Out: ${D.formatNumber(projTarget.output, 0)}`;
    }

    document.querySelectorAll("[data-dash-trend-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.dashTrendMode === ui.dashTrendMode);
    });

    C.renderAwsTargetTrendChart($("chartTrendContainer"), monSunRows, {
      mode: ui.dashTrendMode,
      targetInput: projTarget.input,
      targetOutput: projTarget.output,
      inputColor: activeProjMeta ? activeProjMeta.color : graphSettings.inputColor,
      outputColor: graphSettings.outputColor,
      scopeLabel,
      unit: graphSettings.unit,
    });

    // 4-Project Breakdown Ranking List
    const leaderboardEl = $("dashboardLeaderboard");
    const rankedProjects = D.AWS_PROJECTS.map((p) => ({
      proj: p,
      name: getDashProjectDisplayName(p),
      totals: D.getAwsWeekTotals(week, p.id),
    })).sort((a, b) => b.totals.totalInput - a.totals.totalInput);

    leaderboardEl.innerHTML = rankedProjects
      .map((item, idx) => {
        const tier = D.getTier(item.totals.completionPct);
        return `
          <div class="leader-row" role="button" tabindex="0" data-dash-proj-row="${D.escapeHtml(item.proj.id)}">
            <div class="leader-rank">#${idx + 1}</div>
            <div class="avatar" style="background:${D.escapeHtml(item.proj.color)}">${D.escapeHtml(D.getInitials(item.name))}</div>
            <div style="min-width:0">
              <div class="leader-name">${D.escapeHtml(item.name)}</div>
              <div class="leader-sub">Input: <b>${D.formatNumber(item.totals.totalInput, 0)}</b> · Output: <b>${D.formatNumber(item.totals.totalOutput, 0)}</b> · Avg ${D.formatNumber(item.totals.avgInput, 1)}/day</div>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.min(100, item.totals.completionPct)}%;background:${D.escapeHtml(item.proj.color)}"></div>
            </div>
            <div class="leader-pct" style="color:${tier.color}">${D.formatNumber(item.totals.completionPct, 1)}%</div>
          </div>
        `;
      })
      .join("");

    leaderboardEl.querySelectorAll("[data-dash-proj-row]").forEach((el) => {
      const open = () => {
        const pid = el.dataset.dashProjRow;
        if (canAccessView("aws-project")) {
          ui.awsWeekStart = ui.dashWeekStart;
          switchView("aws-project", { projectId: pid });
        } else {
          ui.dashProjectId = pid;
          renderDashboard();
        }
      };
      el.addEventListener("click", open);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
  }

  /* ==================== VIEW 2: ACCOUNT PROFILE ==================== */

  function renderMyAccountPanel() {
    const user = getCurrentUser();
    const card = $("myAccountDetailsCard");
    if (!user || !card) return;

    const isAdmin = user.roleType === "admin";
    const isRevealed = ui.revealedPasswords.has(`self_${user.id}`);
    const pwdDisplay = isRevealed ? user.password || "" : "••••••••";

    const grantedList = D.PERMISSION_DEFS.filter((p) =>
      D.hasPermission(user, p.key)
    );

    const accessHtml = isAdmin
      ? `<span class="pill pill-primary">Full Admin Access — All Settings &amp; User Control Enabled</span>`
      : grantedList.length === 0
      ? `<span class="pill pill-warning">Empty Settings — Account Profile &amp; Change Password Only</span>
         <span style="font-size:12px;color:var(--text-muted)">An Administrator can grant you access to Summary Dashboard, AWS Project, or Daily Report AWS.</span>`
      : grantedList
          .map(
            (p) =>
              `<span class="pill pill-success">✓ ${D.escapeHtml(p.label)}</span>`
          )
          .join("");

    card.innerHTML = `
      <div class="card-header" style="margin-bottom:10px">
        <div style="display:flex;align-items:center;gap:12px">
          <div class="avatar" style="width:46px;height:46px;font-size:16px;background:${D.escapeHtml(user.color)}">${D.escapeHtml(D.getInitials(user.name))}</div>
          <div>
            <h2 class="card-title">${D.escapeHtml(user.name)}</h2>
            <p class="card-desc">${D.escapeHtml(user.role || "Standard User")} · ${D.escapeHtml(user.department || "General")}</p>
          </div>
        </div>
        <span class="pill ${isAdmin ? "pill-primary" : "pill-neutral"}">${isAdmin ? "ADMIN ACCOUNT" : "USER ACCOUNT"}</span>
      </div>

      <div class="cred-grid">
        <div class="cred-box">
          <span class="cred-label">Account Name</span>
          <span class="cred-val" style="font-family:var(--font-sans)">${D.escapeHtml(user.name)}</span>
        </div>
        <div class="cred-box">
          <span class="cred-label">Account ID</span>
          <span class="cred-val">${D.escapeHtml(user.code)}</span>
        </div>
        <div class="cred-box">
          <span class="cred-label">Password</span>
          <span class="cred-val">
            <span>${D.escapeHtml(pwdDisplay)}</span>
            <button type="button" class="mini-link-btn" id="toggleMyPwdBtn">${isRevealed ? "Hide" : "Show"}</button>
          </span>
        </div>
      </div>

      <div class="account-access-strip">
        <div class="cred-label">Enabled Settings &amp; Module Access</div>
        <div class="account-access-pills">${accessHtml}</div>
      </div>
    `;

    const toggleBtn = $("toggleMyPwdBtn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        const key = `self_${user.id}`;
        if (ui.revealedPasswords.has(key)) ui.revealedPasswords.delete(key);
        else ui.revealedPasswords.add(key);
        renderMyAccountPanel();
      });
    }
  }

  function renderEmployeesView() {
    if (isCurrentUserAdmin() && ui.activeEmployeeId && getEmployeeById(ui.activeEmployeeId)) {
      $("employeeDirectoryPanel").hidden = true;
      $("employeeDetailPanel").hidden = false;
      renderEmployeeDetail(ui.activeEmployeeId);
    } else {
      ui.activeEmployeeId = null;
      $("employeeDirectoryPanel").hidden = false;
      $("employeeDetailPanel").hidden = true;
      renderMyAccountPanel();
      if (isCurrentUserAdmin()) {
        renderAdminOnlineUsers(D.getOnlineUsers());
        renderAdminMenuOrderLists();
        renderEmployeeDirectory();
      }
    }
  }

  function renderEmployeeDirectory() {
    const query = ($("empSearchInput").value || "").trim().toLowerCase();
    const dept = $("empDeptFilter").value;
    const status = $("empStatusFilter").value;

    const filtered = state.employees.filter((e) => {
      if (dept !== "all" && e.department !== dept) return false;
      if (status !== "all" && e.status !== status) return false;
      if (query) {
        const hay = `${e.name} ${e.code} ${e.role} ${e.department} ${e.email} ${e.location}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const grid = $("employeeCardsGrid");
    if (!filtered.length) {
      grid.innerHTML = `
        <div class="card empty-state" style="grid-column:1 / -1">
          <strong>No accounts found</strong>
          <span>Try clearing your filters or create a new account.</span>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered
      .map((emp) => {
        const isAdminAcc = emp.roleType === "admin";
        const isRevealed = ui.revealedPasswords.has(`adm_${emp.id}`);
        const pwdText = isRevealed ? emp.password || "" : "••••••••";

        const permsHtml = isAdminAcc
          ? `<div class="admin-perms-box">
               <div class="admin-perms-head"><span>Access Control</span><span class="pill pill-primary">Full Admin</span></div>
               <div style="font-size:12px;color:var(--text-muted)">Admin accounts automatically have full access to all settings and user controls.</div>
             </div>`
          : `<div class="admin-perms-box">
               <div class="admin-perms-head">
                 <span>Access Settings</span>
                 <div>
                   <button type="button" class="mini-link-btn" data-grant-all="${D.escapeHtml(emp.id)}">Grant All</button>
                   <button type="button" class="mini-link-btn" data-clear-perms="${D.escapeHtml(emp.id)}" style="color:var(--danger)">Empty</button>
                 </div>
               </div>
               <div class="perm-checkbox-grid">
                 ${D.PERMISSION_DEFS.map(
                   (p) => `
                     <label class="perm-check-label">
                       <input type="checkbox"
                              data-perm-user="${D.escapeHtml(emp.id)}"
                              data-perm-key="${D.escapeHtml(p.key)}"
                              ${D.hasPermission(emp, p.key) ? "checked" : ""} />
                       <span>${D.escapeHtml(p.label)}</span>
                     </label>
                   `
                 ).join("")}
               </div>
             </div>`;

        return `
          <article class="emp-card">
            <div class="emp-card-head">
              <div class="avatar" style="background:${D.escapeHtml(emp.color)}">${D.escapeHtml(D.getInitials(emp.name))}</div>
              <div class="emp-card-title">
                <h3 class="emp-card-name">${D.escapeHtml(emp.name)}</h3>
                <div class="emp-card-role">${D.escapeHtml(emp.role || "Standard User")}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                <span data-emp-online-slot="${D.escapeHtml(emp.id)}" data-emp-online-code="${D.escapeHtml(String(emp.code || "").toLowerCase())}">${renderEmpOnlinePillHtml(emp, D.getOnlineUsers())}</span>
                <span class="pill ${isAdminAcc ? "pill-primary" : statusPillClass(emp.status)}">${isAdminAcc ? "Admin" : D.escapeHtml(emp.status)}</span>
              </div>
            </div>

            <div class="admin-cred-strip">
              <div>
                <div class="cred-label">Account ID</div>
                <div class="cred-val">${D.escapeHtml(emp.code)}</div>
              </div>
              <div>
                <div class="cred-label">Password</div>
                <div class="cred-val">
                  <span>${D.escapeHtml(pwdText)}</span>
                  <button type="button" class="mini-link-btn" data-toggle-adm-pwd="${D.escapeHtml(emp.id)}">${isRevealed ? "Hide" : "Show"}</button>
                </div>
              </div>
            </div>

            ${permsHtml}

            <div class="emp-card-actions">
              <button type="button" class="btn btn-primary btn-sm" data-view-emp="${D.escapeHtml(emp.id)}">View Profile</button>
              <button type="button" class="btn btn-secondary btn-sm" data-edit-emp="${D.escapeHtml(emp.id)}">Edit</button>
              ${
                emp.id !== ui.currentUserId
                  ? `<button type="button" class="btn btn-danger-ghost btn-sm" data-del-emp="${D.escapeHtml(emp.id)}" style="flex:0 0 auto">Delete</button>`
                  : ""
              }
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-toggle-adm-pwd]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = `adm_${btn.dataset.toggleAdmPwd}`;
        if (ui.revealedPasswords.has(key)) ui.revealedPasswords.delete(key);
        else ui.revealedPasswords.add(key);
        renderEmployeeDirectory();
      });
    });

    grid.querySelectorAll("[data-perm-user]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const target = getEmployeeById(cb.dataset.permUser);
        if (!target) return;
        if (!target.permissions) target.permissions = D.createEmptyPermissions();
        target.permissions[cb.dataset.permKey] = cb.checked;
        D.saveState(state);
        const permDef = D.PERMISSION_DEFS.find((p) => p.key === cb.dataset.permKey);
        showToast(
          `${cb.checked ? "Granted" : "Removed"} "${permDef ? permDef.label : cb.dataset.permKey}" for ${target.name}.`,
          "success"
        );
      });
    });

    grid.querySelectorAll("[data-grant-all]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = getEmployeeById(btn.dataset.grantAll);
        if (!target) return;
        target.permissions = D.createAllPermissions();
        D.saveState(state);
        renderEmployeeDirectory();
        showToast(`Granted all module settings to ${target.name}.`, "success");
      });
    });

    grid.querySelectorAll("[data-clear-perms]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = getEmployeeById(btn.dataset.clearPerms);
        if (!target) return;
        target.permissions = D.createEmptyPermissions();
        D.saveState(state);
        renderEmployeeDirectory();
        showToast(`Reset ${target.name} to Empty Settings (Profile & Password only).`, "success");
      });
    });

    grid.querySelectorAll("[data-view-emp]").forEach((btn) => {
      btn.addEventListener("click", () => openEmployeeProfile(btn.dataset.viewEmp));
    });
    grid.querySelectorAll("[data-edit-emp]").forEach((btn) => {
      btn.addEventListener("click", () => openEmployeeModal(btn.dataset.editEmp));
    });
    grid.querySelectorAll("[data-del-emp]").forEach((btn) => {
      btn.addEventListener("click", () => deleteEmployee(btn.dataset.delEmp));
    });
  }

  function renderEmployeeDetail(empId) {
    const emp = getEmployeeById(empId);
    if (!emp) return;

    const allEmpRecords = getEmployeeRecords(emp.id).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const sum = getEmployeeMetricsSummary(emp.id, allEmpRecords);
    const tier = D.getTier(sum.avgAttainment);

    $("pageTitle").textContent = `${emp.name} — Account Profile`;
    $("pageSubtitle").textContent = `${emp.role} · ${emp.department} (${emp.code})`;

    const targetsText = [
      emp.targets?.sales ? `Sales ${D.formatCurrency(emp.targets.sales)}` : null,
      emp.targets?.deals ? `Deals/Units ${emp.targets.deals}` : null,
      emp.targets?.quality ? `Quality ${emp.targets.quality}%` : null,
      emp.targets?.csat ? `CSAT ${emp.targets.csat}` : null,
    ]
      .filter(Boolean)
      .join(" · ");

    $("profileHeroCard").innerHTML = `
      <div class="profile-identity">
        <div class="avatar avatar-lg" style="background:${D.escapeHtml(emp.color)}">${D.escapeHtml(D.getInitials(emp.name))}</div>
        <div style="min-width:0">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <h2 class="profile-name">${D.escapeHtml(emp.name)}</h2>
            <span class="pill ${statusPillClass(emp.status)}">${D.escapeHtml(emp.status)}</span>
            <span class="pill pill-neutral">${D.escapeHtml(emp.code)}</span>
          </div>
          <div class="profile-role-line">${D.escapeHtml(emp.role)} · ${D.escapeHtml(emp.department)}</div>
          ${emp.bio ? `<p class="profile-bio">${D.escapeHtml(emp.bio)}</p>` : ""}
        </div>
      </div>

      <div class="profile-info-grid">
        <div>
          <div class="info-item-label">Work Email</div>
          <div class="info-item-val">${D.escapeHtml(emp.email || "—")}</div>
        </div>
        <div>
          <div class="info-item-label">Location</div>
          <div class="info-item-val">${D.escapeHtml(emp.location || "—")}</div>
        </div>
        <div>
          <div class="info-item-label">Hire Date</div>
          <div class="info-item-val">${emp.hireDate ? D.formatDateDisplay(emp.hireDate) : "—"}</div>
        </div>
        <div>
          <div class="info-item-label">Monthly Targets</div>
          <div class="info-item-val">${D.escapeHtml(targetsText || "Not set")}</div>
        </div>
      </div>
    `;

    $("profileStatsGrid").innerHTML = `
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Avg Target Attainment</span>
          <span class="pill ${tier.pillClass}">${sum.count ? D.escapeHtml(tier.label) : "No Data"}</span>
        </div>
        <div class="stat-value">${sum.count ? D.formatNumber(sum.avgAttainment, 1) + "%" : "—"}</div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.min(100, sum.avgAttainment)}%;background:${tier.color}"></div>
        </div>
      </div>

      <div class="stat-card">
        <div class="stat-top"><span class="stat-label">Total Sales Recorded</span></div>
        <div class="stat-value">${sum.totalSales > 0 ? D.formatCurrency(sum.totalSales) : "—"}</div>
        <div class="stat-foot"><span>Sales Target Sum: ${D.formatCurrency(sum.salesTarget)}</span></div>
      </div>

      <div class="stat-card">
        <div class="stat-top"><span class="stat-label">On-Target Hit Rate</span></div>
        <div class="stat-value">${sum.count ? D.formatNumber(sum.onTargetRate, 0) + "%" : "—"}</div>
        <div class="stat-foot"><span>${sum.onTargetCount} of ${sum.count} entries ≥100%</span></div>
      </div>

      <div class="stat-card">
        <div class="stat-top"><span class="stat-label">Avg Quality / CSAT</span></div>
        <div class="stat-value">${sum.avgScore !== null ? D.formatNumber(sum.avgScore, 1) : "—"}</div>
        <div class="stat-foot"><span>${sum.count} total records logged</span></div>
      </div>
    `;

    // Personal Category Bar Chart
    const catMap = new Map();
    allEmpRecords.forEach((r) => {
      const label = D.getRecordLabel(r);
      const key = r.category === "custom" ? `custom:${label}` : r.category;
      if (!catMap.has(key)) {
        catMap.set(key, { label, attSum: 0, actualSum: 0, targetSum: 0, count: 0, unit: r.unit });
      }
      const c = catMap.get(key);
      c.attSum += D.calcAttainment(r.actual, r.target);
      c.actualSum += Number(r.actual) || 0;
      c.targetSum += Number(r.target) || 0;
      c.count += 1;
    });

    const catItems = Array.from(catMap.values()).map((c) => {
      const avg = Math.round((c.attSum / c.count) * 10) / 10;
      return {
        label: c.label,
        sublabel: `${c.count} log${c.count === 1 ? "" : "s"}`,
        value: avg,
        tooltipHtml: `<strong>${D.escapeHtml(c.label)}</strong>
          Avg Attainment: <b>${D.formatNumber(avg, 1)}%</b><br>
          Total Actual: ${D.escapeHtml(D.formatMetricValue(c.actualSum, c.unit))}<br>
          Total Target: ${D.escapeHtml(D.formatMetricValue(c.targetSum, c.unit))}`,
      };
    });
    C.renderAttainmentBarChart($("profileCategoryChart"), catItems);

    // Personal Trend Chart
    const chrono = [...allEmpRecords].sort((a, b) => a.date.localeCompare(b.date));
    const trendPoints = chrono.map((r) => {
      const att = D.calcAttainment(r.actual, r.target);
      const lbl = D.formatDateDisplay(r.date).replace(/, \d{4}$/, "");
      return {
        label: lbl,
        value: att,
        count: 1,
        tooltipHtml: `<strong>${D.escapeHtml(D.getRecordLabel(r))} (${D.escapeHtml(D.formatDateDisplay(r.date))})</strong>
          Actual: <b>${D.escapeHtml(D.formatMetricValue(r.actual, r.unit))}</b><br>
          Target: ${D.escapeHtml(D.formatMetricValue(r.target, r.unit))}<br>
          Attainment: <b>${D.formatNumber(att, 1)}%</b>`,
      };
    });
    C.renderTrendLineChart($("profileTrendChart"), trendPoints);

    // Personal History Table
    const catFilter = $("profileHistoryCategoryFilter").value;
    const historyRecs = allEmpRecords.filter(
      (r) => catFilter === "all" || r.category === catFilter
    );
    const tbody = $("profileHistoryBody");

    if (!historyRecs.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="empty-state">
            <strong>No entries recorded yet</strong>
            <span>No performance records are logged for ${D.escapeHtml(emp.name)} yet.</span>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = historyRecs
      .map((r) => {
        const att = D.calcAttainment(r.actual, r.target);
        const t = D.getTier(att);
        return `
          <tr>
            <td style="white-space:nowrap">${D.escapeHtml(D.formatDateDisplay(r.date))}</td>
            <td><strong>${D.escapeHtml(D.getRecordLabel(r))}</strong></td>
            <td class="num"><strong>${D.escapeHtml(D.formatMetricValue(r.actual, r.unit))}</strong></td>
            <td class="num">${D.escapeHtml(D.formatMetricValue(r.target, r.unit))}</td>
            <td class="num" style="font-weight:700;color:${t.color}">${D.formatNumber(att, 1)}%</td>
            <td><span class="pill ${t.pillClass}">${D.escapeHtml(t.label)}</span></td>
            <td class="notes-cell" title="${D.escapeHtml(r.notes || "")}">${D.escapeHtml(r.notes || "—")}</td>
            <td class="actions-col">
              <button type="button" class="btn btn-ghost btn-sm" data-edit-rec="${D.escapeHtml(r.id)}">Edit</button>
              <button type="button" class="btn btn-danger-ghost btn-sm" data-del-rec="${D.escapeHtml(r.id)}">Delete</button>
            </td>
          </tr>
        `;
      })
      .join("");

    bindRecordRowActions(tbody);
  }

  /* ==================== VIEW 3: RECORD DATA ==================== */

  function syncInlineRecordDefaults() {
    const empId = $("recEmployee").value;
    const catId = $("recCategory").value;
    const meta = D.getCategoryMeta(catId);

    $("recCustomNameWrap").hidden = catId !== "custom";
    $("recUnit").value = meta.unit;
    $("recUnitDisplay").textContent = meta.unit || "val";
    $("recTargetUnitDisplay").textContent = meta.unit || "val";
    $("recTarget").value = getSuggestedTarget(empId, catId);

    updateAttainmentPreview(
      $("recActual").value,
      $("recTarget").value,
      $("inlineAttainmentPreview")
    );
  }

  function renderRecordView() {
    if (!$("recDate").value) {
      $("recDate").value = D.getTodayIso();
      $("recPeriod").value = D.getMonthLabel($("recDate").value);
    }
    if (!$("recTarget").value) {
      syncInlineRecordDefaults();
    }

    const recent = [...state.records]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12);

    $("recentCountBadge").textContent = `${state.records.length} total`;
    const listEl = $("recentRecordsList");

    if (!recent.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <strong>No records logged yet</strong>
          <span>Use the form to record your first performance entry.</span>
        </div>
      `;
      return;
    }

    listEl.innerHTML = recent
      .map((r) => {
        const emp = getEmployeeById(r.employeeId);
        const att = D.calcAttainment(r.actual, r.target);
        const tier = D.getTier(att);
        return `
          <div class="recent-item">
            <div class="recent-item-top">
              <div class="recent-emp">
                <span class="avatar avatar-sm" style="background:${D.escapeHtml(emp ? emp.color : "#64748b")}">
                  ${D.escapeHtml(D.getInitials(emp ? emp.name : "?"))}
                </span>
                <span>${D.escapeHtml(emp ? emp.name : "Unknown Employee")}</span>
              </div>
              <span class="pill ${tier.pillClass}">${D.formatNumber(att, 1)}%</span>
            </div>
            <div class="recent-metrics">
              <span><strong>${D.escapeHtml(D.getRecordLabel(r))}</strong> · ${D.escapeHtml(D.formatDateDisplay(r.date))}</span>
              <span><b>${D.escapeHtml(D.formatMetricValue(r.actual, r.unit))}</b> / ${D.escapeHtml(D.formatMetricValue(r.target, r.unit))}</span>
            </div>
            ${r.notes ? `<div class="recent-notes">${D.escapeHtml(r.notes)}</div>` : ""}
            <div class="recent-actions">
              <span style="font-size:11.5px;color:var(--text-muted)">${D.escapeHtml(r.period || "")}</span>
              <div>
                <button type="button" class="btn btn-ghost btn-sm" data-dup-rec="${D.escapeHtml(r.id)}">Reuse</button>
                <button type="button" class="btn btn-ghost btn-sm" data-edit-rec="${D.escapeHtml(r.id)}">Edit</button>
                <button type="button" class="btn btn-danger-ghost btn-sm" data-del-rec="${D.escapeHtml(r.id)}">Delete</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    bindRecordRowActions(listEl);

    listEl.querySelectorAll("[data-dup-rec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rec = state.records.find((r) => r.id === btn.dataset.dupRec);
        if (!rec) return;
        $("recEmployee").value = rec.employeeId;
        $("recCategory").value = rec.category;
        $("recCustomNameWrap").hidden = rec.category !== "custom";
        $("recCustomName").value = rec.customName || "";
        $("recActual").value = rec.actual;
        $("recTarget").value = rec.target;
        $("recUnit").value = rec.unit || "";
        $("recUnitDisplay").textContent = rec.unit || "val";
        $("recTargetUnitDisplay").textContent = rec.unit || "val";
        $("recDate").value = D.getTodayIso();
        $("recPeriod").value = D.getMonthLabel($("recDate").value);
        $("recNotes").value = rec.notes || "";
        updateAttainmentPreview(
          rec.actual,
          rec.target,
          $("inlineAttainmentPreview")
        );
        $("recActual").focus();
        showToast("Loaded values into form — adjust and save.", "success");
      });
    });
  }

  /* ==================== VIEW 4: DATA REPORTS ==================== */

  function getFilteredReportRecords() {
    const q = ($("repSearchInput").value || "").trim().toLowerCase();
    const empId = $("repEmployeeFilter").value;
    const catId = $("repCategoryFilter").value;
    const status = $("repStatusFilter").value;
    const from = $("repDateFrom").value;
    const to = $("repDateTo").value;

    const list = state.records.filter((r) => {
      if (empId !== "all" && r.employeeId !== empId) return false;
      if (catId !== "all" && r.category !== catId) return false;
      if (from && r.date < from) return false;
      if (to && r.date > to) return false;

      const att = D.calcAttainment(r.actual, r.target);
      const tier = D.getTier(att);
      if (status !== "all" && tier.key !== status) return false;

      if (q) {
        const emp = getEmployeeById(r.employeeId);
        const hay = `${emp ? emp.name : ""} ${emp ? emp.department : ""} ${emp ? emp.code : ""} ${D.getRecordLabel(r)} ${r.period || ""} ${r.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Sort
    const { key, dir } = ui.reportSort;
    const mult = dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const empA = getEmployeeById(a.employeeId);
      const empB = getEmployeeById(b.employeeId);
      let va, vb;
      switch (key) {
        case "employee":
          va = empA ? empA.name : "";
          vb = empB ? empB.name : "";
          return va.localeCompare(vb) * mult;
        case "department":
          va = empA ? empA.department : "";
          vb = empB ? empB.department : "";
          return va.localeCompare(vb) * mult;
        case "category":
          return D.getRecordLabel(a).localeCompare(D.getRecordLabel(b)) * mult;
        case "actual":
          return ((Number(a.actual) || 0) - (Number(b.actual) || 0)) * mult;
        case "target":
          return ((Number(a.target) || 0) - (Number(b.target) || 0)) * mult;
        case "attainment":
          return (D.calcAttainment(a.actual, a.target) - D.calcAttainment(b.actual, b.target)) * mult;
        case "date":
        default:
          return String(a.date || "").localeCompare(String(b.date || "")) * mult;
      }
    });

    return list;
  }

  function renderReportsView() {
    const records = getFilteredReportRecords();

    // Summary totals strip
    let salesSum = 0;
    let attSum = 0;
    let exc = 0;
    let onTrack = 0;
    let below = 0;

    records.forEach((r) => {
      const att = D.calcAttainment(r.actual, r.target);
      const t = D.getTier(att);
      attSum += att;
      if (t.key === "exceeding") exc += 1;
      else if (t.key === "ontrack") onTrack += 1;
      else below += 1;
      if (r.category === "sales_revenue") salesSum += Number(r.actual) || 0;
    });

    const avgAtt = records.length ? Math.round((attSum / records.length) * 10) / 10 : 0;

    $("reportTotalsStrip").innerHTML = `
      <div class="mini-total">
        <div class="mini-total-label">Matching Entries</div>
        <div class="mini-total-val">${records.length}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">Sales Revenue Total</div>
        <div class="mini-total-val">${D.formatCurrency(salesSum)}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">Average Attainment</div>
        <div class="mini-total-val" style="color:${records.length ? D.getTier(avgAtt).color : "inherit"}">${records.length ? D.formatNumber(avgAtt, 1) + "%" : "—"}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">Exceeding (≥100%)</div>
        <div class="mini-total-val" style="color:var(--success)">${exc}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">On Track (80–99%)</div>
        <div class="mini-total-val" style="color:var(--warning)">${onTrack}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">Needs Attention (&lt;80%)</div>
        <div class="mini-total-val" style="color:var(--danger)">${below}</div>
      </div>
    `;

    // Toggle table visibility
    $("detailedReportWrap").hidden = ui.reportMode !== "detailed";
    $("rollupReportWrap").hidden = ui.reportMode !== "rollup";

    // Update sort aria indicators
    document.querySelectorAll("#detailedReportWrap th.sortable").forEach((th) => {
      if (th.dataset.sort === ui.reportSort.key) {
        th.setAttribute(
          "aria-sort",
          ui.reportSort.dir === "asc" ? "ascending" : "descending"
        );
      } else {
        th.removeAttribute("aria-sort");
      }
    });

    if (ui.reportMode === "detailed") {
      const tbody = $("detailedReportBody");
      if (!records.length) {
        tbody.innerHTML = `
          <tr>
            <td colspan="10" class="empty-state">
              <strong>No matching records</strong>
              <span>Adjust your report filters to view records.</span>
            </td>
          </tr>
        `;
      } else {
        tbody.innerHTML = records
          .map((r) => {
            const emp = getEmployeeById(r.employeeId);
            const att = D.calcAttainment(r.actual, r.target);
            const tier = D.getTier(att);
            return `
              <tr>
                <td style="white-space:nowrap">${D.escapeHtml(D.formatDateDisplay(r.date))}</td>
                <td>
                  <button type="button" class="table-emp-cell" data-jump-emp="${D.escapeHtml(r.employeeId)}">
                    <span class="avatar avatar-sm" style="background:${D.escapeHtml(emp ? emp.color : "#64748b")}">
                      ${D.escapeHtml(D.getInitials(emp ? emp.name : "?"))}
                    </span>
                    <span>${D.escapeHtml(emp ? emp.name : "Unknown")}</span>
                  </button>
                </td>
                <td>${D.escapeHtml(emp ? emp.department : "—")}</td>
                <td><strong>${D.escapeHtml(D.getRecordLabel(r))}</strong></td>
                <td class="num"><strong>${D.escapeHtml(D.formatMetricValue(r.actual, r.unit))}</strong></td>
                <td class="num">${D.escapeHtml(D.formatMetricValue(r.target, r.unit))}</td>
                <td class="num" style="font-weight:700;color:${tier.color}">${D.formatNumber(att, 1)}%</td>
                <td><span class="pill ${tier.pillClass}">${D.escapeHtml(tier.label)}</span></td>
                <td class="notes-cell" title="${D.escapeHtml(r.notes || "")}">${D.escapeHtml(r.notes || "—")}</td>
                <td class="actions-col">
                  <button type="button" class="btn btn-ghost btn-sm" data-edit-rec="${D.escapeHtml(r.id)}">Edit</button>
                  <button type="button" class="btn btn-danger-ghost btn-sm" data-del-rec="${D.escapeHtml(r.id)}">Delete</button>
                </td>
              </tr>
            `;
          })
          .join("");

        bindRecordRowActions(tbody);
        tbody.querySelectorAll("[data-jump-emp]").forEach((btn) => {
          btn.addEventListener("click", () => openEmployeeProfile(btn.dataset.jumpEmp));
        });
      }
    } else {
      // Employee Summary Rollup
      const tbody = $("rollupReportBody");
      const rollups = state.employees
        .map((emp) => ({
          emp,
          sum: getEmployeeMetricsSummary(emp.id, records),
        }))
        .filter((x) => x.sum.count > 0)
        .sort((a, b) => b.sum.avgAttainment - a.sum.avgAttainment);

      if (!rollups.length) {
        tbody.innerHTML = `
          <tr>
            <td colspan="9" class="empty-state">
              <strong>No employee summary rows match the current filters</strong>
              <span>Broaden your date range or filters to generate a rollup report.</span>
            </td>
          </tr>
        `;
      } else {
        tbody.innerHTML = rollups
          .map(({ emp, sum }) => {
            const tier = D.getTier(sum.avgAttainment);
            return `
              <tr>
                <td>
                  <button type="button" class="table-emp-cell" data-jump-emp="${D.escapeHtml(emp.id)}">
                    <span class="avatar avatar-sm" style="background:${D.escapeHtml(emp.color)}">${D.escapeHtml(D.getInitials(emp.name))}</span>
                    <span>${D.escapeHtml(emp.name)}</span>
                  </button>
                </td>
                <td>${D.escapeHtml(emp.department)}</td>
                <td>${D.escapeHtml(emp.role)}</td>
                <td class="num">${sum.count}</td>
                <td class="num">${sum.totalSales > 0 ? D.formatCurrency(sum.totalSales) : "—"}</td>
                <td class="num">${sum.avgScore !== null ? D.formatNumber(sum.avgScore, 1) : "—"}</td>
                <td class="num" style="font-weight:700;color:${tier.color}">${D.formatNumber(sum.avgAttainment, 1)}%</td>
                <td class="num">${D.formatNumber(sum.onTargetRate, 0)}%</td>
                <td><span class="pill ${tier.pillClass}">${D.escapeHtml(tier.label)}</span></td>
              </tr>
            `;
          })
          .join("");

        tbody.querySelectorAll("[data-jump-emp]").forEach((btn) => {
          btn.addEventListener("click", () => openEmployeeProfile(btn.dataset.jumpEmp));
        });
      }
    }
  }

  /* ==================== MODALS: ACCOUNT & RECORD ==================== */

  function renderColorSwatches(selectedColor) {
    ui.selectedSwatchColor = selectedColor || D.AVATAR_COLORS[0];
    const container = $("empColorSwatches");
    if (!container) return;
    container.innerHTML = D.AVATAR_COLORS.map(
      (col) => `
        <button type="button" class="swatch-btn ${col === ui.selectedSwatchColor ? "selected" : ""}"
                style="background:${col}"
                data-swatch="${col}"
                role="radio"
                aria-checked="${col === ui.selectedSwatchColor}"
                aria-label="Select accent color ${col}"></button>
      `
    ).join("");

    container.querySelectorAll("[data-swatch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        renderColorSwatches(btn.dataset.swatch);
      });
    });
  }

  function renderModalPermissionsGrid(perms, isAdminRole) {
    const grid = $("empModalPermsGrid");
    if (!grid) return;
    grid.innerHTML = D.PERMISSION_DEFS.map(
      (p) => `
        <label class="perm-check-label">
          <input type="checkbox"
                 data-modal-perm="${D.escapeHtml(p.key)}"
                 ${isAdminRole || (perms && perms[p.key]) ? "checked" : ""}
                 ${isAdminRole ? "disabled" : ""} />
          <span>${D.escapeHtml(p.label)}</span>
        </label>
      `
    ).join("");
  }

  function openEmployeeModal(empId) {
    if (!isCurrentUserAdmin()) {
      showToast("Only Admin accounts can create or edit user accounts.", "danger");
      return;
    }
    const modal = $("employeeModal");
    const emp = empId ? getEmployeeById(empId) : null;

    $("employeeForm").reset();
    $("empIdField").value = emp ? emp.id : "";
    $("employeeModalTitle").textContent = emp
      ? `Edit Account — ${emp.name}`
      : "Create Account Profile";
    $("employeeSubmitBtn").textContent = emp ? "Update Account" : "Create Account";

    if (emp) {
      $("empName").value = emp.name || "";
      $("empCode").value = emp.code || "";
      $("empPassword").value = emp.password || "user123";
      $("empRoleType").value = emp.roleType === "admin" ? "admin" : "user";
      $("empRole").value = emp.role || "";
      ui.selectedSwatchColor = emp.color || D.AVATAR_COLORS[0];
      renderModalPermissionsGrid(emp.permissions, emp.roleType === "admin");
    } else {
      $("empCode").value = suggestNextAccountId();
      $("empPassword").value = "user123";
      $("empRoleType").value = "user";
      $("empRole").value = "Standard User";
      ui.selectedSwatchColor = D.AVATAR_COLORS[state.employees.length % D.AVATAR_COLORS.length];
      renderModalPermissionsGrid(D.createEmptyPermissions(), false);
    }

    modal.showModal();
    $("empName").focus();
  }

  function openKpiModal(options) {
    const opts = options || {};
    if (!state.employees.length) {
      showToast("Create an account profile first before recording data.", "danger");
      openEmployeeModal();
      return;
    }

    const modal = $("kpiModal");
    const existing = opts.recordId
      ? state.records.find((r) => r.id === opts.recordId)
      : null;

    $("kpiModalForm").reset();
    populateSelectOptions();

    if (existing) {
      $("kpiModalTitle").textContent = "Edit Record";
      $("kpiModalSubmitBtn").textContent = "Update Record";
      $("modRecId").value = existing.id;
      $("modRecEmployee").value = existing.employeeId;
      $("modRecCategory").value = existing.category;
      $("modRecCustomNameWrap").hidden = existing.category !== "custom";
      $("modRecCustomName").value = existing.customName || "";
      $("modRecActual").value = existing.actual;
      $("modRecTarget").value = existing.target;
      $("modRecUnit").value = existing.unit || "";
      $("modRecUnitTag").textContent = existing.unit || "val";
      $("modRecTargetUnitTag").textContent = existing.unit || "val";
      $("modRecDate").value = existing.date;
      $("modRecPeriod").value = existing.period || D.getMonthLabel(existing.date);
      $("modRecNotes").value = existing.notes || "";
    } else {
      $("kpiModalTitle").textContent = "Record Metric";
      $("kpiModalSubmitBtn").textContent = "Save Record";
      $("modRecId").value = "";
      if (opts.employeeId && getEmployeeById(opts.employeeId)) {
        $("modRecEmployee").value = opts.employeeId;
      } else if (ui.activeEmployeeId && getEmployeeById(ui.activeEmployeeId)) {
        $("modRecEmployee").value = ui.activeEmployeeId;
      }
      $("modRecCategory").value = "sales_revenue";
      $("modRecDate").value = D.getTodayIso();
      $("modRecPeriod").value = D.getMonthLabel($("modRecDate").value);
      syncModalRecordDefaults();
    }

    updateAttainmentPreview(
      $("modRecActual").value,
      $("modRecTarget").value,
      $("modalAttainmentPreview")
    );

    modal.showModal();
    $("modRecActual").focus();
  }

  function syncModalRecordDefaults() {
    const empId = $("modRecEmployee").value;
    const catId = $("modRecCategory").value;
    const meta = D.getCategoryMeta(catId);
    $("modRecCustomNameWrap").hidden = catId !== "custom";
    $("modRecUnit").value = meta.unit;
    $("modRecUnitTag").textContent = meta.unit || "val";
    $("modRecTargetUnitTag").textContent = meta.unit || "val";
    $("modRecTarget").value = getSuggestedTarget(empId, catId);
    updateAttainmentPreview(
      $("modRecActual").value,
      $("modRecTarget").value,
      $("modalAttainmentPreview")
    );
  }

  /* ==================== CRUD OPERATIONS ==================== */

  function saveEmployeeFromForm(e) {
    e.preventDefault();
    const name = $("empName").value.trim();
    const roleType = $("empRoleType").value === "admin" ? "admin" : "user";
    const rawCode = $("empCode").value.trim();
    const code = roleType === "user" ? normalizeUserAccountId(rawCode) : rawCode;
    const password = $("empPassword").value;
    const role = $("empRole").value.trim() || (roleType === "admin" ? "Administrator" : "Standard User");

    if (!name || !code || !password) {
      showToast("Please complete Full Name, Account ID, and Password.", "danger");
      return;
    }
    if (roleType === "user" && !isValidYmUserId(code)) {
      showToast("User Account ID must start with YM (e.g., YM12345).", "danger");
      return;
    }
    if (password.length < 4) {
      showToast("Password must be at least 4 characters.", "danger");
      return;
    }

    const id = $("empIdField").value;
    const existing = id ? getEmployeeById(id) : null;
    const dup = state.employees.some(
      (x) =>
        x.id !== id &&
        String(x.code || "").trim().toLowerCase() === code.toLowerCase()
    );
    if (dup) {
      showToast(`Account ID "${code}" is already in use.`, "danger");
      return;
    }

    let permissions = D.createEmptyPermissions();
    if (roleType === "admin") {
      permissions = D.createAllPermissions();
    } else {
      $("empModalPermsGrid")
        .querySelectorAll("[data-modal-perm]")
        .forEach((cb) => {
          permissions[cb.dataset.modalPerm] = cb.checked;
        });
    }

    const payload = {
      id: id || D.generateId("emp"),
      code,
      name,
      password,
      roleType,
      permissions,
      role,
      department: (existing && existing.department) || "General",
      email: (existing && existing.email) || "",
      location: (existing && existing.location) || "",
      hireDate: (existing && existing.hireDate) || D.getTodayIso(),
      status: (existing && existing.status) || "Active",
      color:
        (existing && existing.color) ||
        ui.selectedSwatchColor ||
        D.AVATAR_COLORS[state.employees.length % D.AVATAR_COLORS.length],
      bio: (existing && existing.bio) || "",
      targets: (existing && existing.targets) || {
        sales: 0,
        deals: 0,
        quality: 0,
        csat: 0,
      },
    };

    if (id) {
      const idx = state.employees.findIndex((x) => x.id === id);
      if (idx !== -1) state.employees[idx] = payload;
      showToast(`Updated account for ${name} (${code}).`, "success");
    } else {
      state.employees.push(payload);
      showToast(`Created account for ${name} (${code}).`, "success");
    }

    D.saveState(state);
    $("employeeModal").close();
    refreshAll();
  }

  function deleteEmployee(empId) {
    const emp = getEmployeeById(empId);
    if (!emp) return;
    if (emp.id === ui.currentUserId) {
      showToast("You cannot delete your own currently signed-in account.", "danger");
      return;
    }
    const adminCount = state.employees.filter((e) => e.roleType === "admin").length;
    if (emp.roleType === "admin" && adminCount <= 1) {
      showToast("Cannot delete the last remaining Admin account.", "danger");
      return;
    }
    const recCount = getEmployeeRecords(empId).length;
    const msg =
      recCount > 0
        ? `Delete ${emp.name} (${emp.code}) and all ${recCount} recorded entries? This cannot be undone.`
        : `Delete account ${emp.name} (${emp.code})?`;
    if (!window.confirm(msg)) return;

    state.employees = state.employees.filter((e) => e.id !== empId);
    state.records = state.records.filter((r) => r.employeeId !== empId);
    if (ui.activeEmployeeId === empId) ui.activeEmployeeId = null;

    D.saveState(state);
    showToast(`Deleted account ${emp.name} (${emp.code}).`, "danger");
    refreshAll();
  }

  function validateAndSaveRecord(fields) {
    const {
      id,
      employeeId,
      category,
      customName,
      actual,
      target,
      unit,
      date,
      period,
      notes,
    } = fields;

    if (!employeeId || !getEmployeeById(employeeId)) {
      showToast("Please select a valid account profile.", "danger");
      return false;
    }
    if (category === "custom" && !customName.trim()) {
      showToast("Please enter a custom metric name.", "danger");
      return false;
    }
    const a = Number(actual);
    const t = Number(target);
    if (actual === "" || !Number.isFinite(a) || a < 0) {
      showToast("Please enter a valid Actual Value (0 or greater).", "danger");
      return false;
    }
    if (target === "" || !Number.isFinite(t) || t <= 0) {
      showToast("Please enter a Target Value greater than 0.", "danger");
      return false;
    }
    if (!date) {
      showToast("Please select a record date.", "danger");
      return false;
    }

    const meta = D.getCategoryMeta(category);
    const recordObj = {
      id: id || D.generateId("rec"),
      employeeId,
      category,
      customName: category === "custom" ? customName.trim() : "",
      actual: a,
      target: t,
      unit: unit.trim() || meta.unit,
      date,
      period: period.trim() || D.getMonthLabel(date),
      notes: notes.trim(),
    };

    if (id) {
      const idx = state.records.findIndex((r) => r.id === id);
      if (idx !== -1) state.records[idx] = recordObj;
      showToast("Record updated.", "success");
    } else {
      state.records.unshift(recordObj);
      const emp = getEmployeeById(employeeId);
      showToast(`Recorded ${D.getRecordLabel(recordObj)} for ${emp.name}.`, "success");
    }

    D.saveState(state);
    refreshAll();
    return true;
  }

  function deleteRecord(recordId) {
    const rec = state.records.find((r) => r.id === recordId);
    if (!rec) return;
    if (!window.confirm(`Delete this ${D.getRecordLabel(rec)} record?`)) return;
    state.records = state.records.filter((r) => r.id !== recordId);
    D.saveState(state);
    showToast("Record deleted.", "danger");
    refreshAll();
  }

  function bindRecordRowActions(root) {
    root.querySelectorAll("[data-edit-rec]").forEach((btn) => {
      btn.addEventListener("click", () => openKpiModal({ recordId: btn.dataset.editRec }));
    });
    root.querySelectorAll("[data-del-rec]").forEach((btn) => {
      btn.addEventListener("click", () => deleteRecord(btn.dataset.delRec));
    });
  }

  /* ==================== EXPORTS & PRINT ==================== */

  function exportCurrentReportCsv() {
    const records = getFilteredReportRecords();
    if (!records.length) {
      showToast("No records available to export with current filters.", "danger");
      return;
    }

    if (ui.reportMode === "detailed") {
      const headers = [
        "Date",
        "Reporting Period",
        "Account ID",
        "Account Name",
        "Department",
        "Role",
        "Metric",
        "Actual",
        "Target",
        "Unit",
        "Attainment (%)",
        "Performance Tier",
        "Notes",
      ];
      const rows = records.map((r) => {
        const emp = getEmployeeById(r.employeeId);
        const att = D.calcAttainment(r.actual, r.target);
        return [
          r.date,
          r.period || "",
          emp ? emp.code : "",
          emp ? emp.name : "Unknown",
          emp ? emp.department : "",
          emp ? emp.role : "",
          D.getRecordLabel(r),
          r.actual,
          r.target,
          r.unit || "",
          att,
          D.getTier(att).label,
          r.notes || "",
        ];
      });
      D.exportToCsv(`aws-daily-report-${D.getTodayIso()}.csv`, headers, rows);
      showToast(`Exported ${rows.length} records to CSV.`, "success");
    } else {
      const headers = [
        "Account ID",
        "Account Name",
        "Department",
        "Role",
        "Entries",
        "Total Sales ($)",
        "Avg Quality/CSAT",
        "Avg Attainment (%)",
        "On-Target Rate (%)",
        "Overall Tier",
      ];
      const rows = state.employees
        .map((emp) => ({ emp, sum: getEmployeeMetricsSummary(emp.id, records) }))
        .filter((x) => x.sum.count > 0)
        .sort((a, b) => b.sum.avgAttainment - a.sum.avgAttainment)
        .map(({ emp, sum }) => [
          emp.code,
          emp.name,
          emp.department,
          emp.role,
          sum.count,
          sum.totalSales,
          sum.avgScore ?? "",
          sum.avgAttainment,
          sum.onTargetRate,
          D.getTier(sum.avgAttainment).label,
        ]);
      D.exportToCsv(`pulsehr-employee-summary-${D.getTodayIso()}.csv`, headers, rows);
      showToast(`Exported ${rows.length} employee summary rows to CSV.`, "success");
    }
  }

  function exportSingleEmployeeCsv(empId) {
    const emp = getEmployeeById(empId);
    if (!emp) return;
    const recs = getEmployeeRecords(empId).sort((a, b) => b.date.localeCompare(a.date));
    if (!recs.length) {
      showToast(`${emp.name} has no records to export.`, "danger");
      return;
    }
    const headers = [
      "Account ID",
      "Account Name",
      "Department",
      "Date",
      "Period",
      "Metric",
      "Actual",
      "Target",
      "Unit",
      "Attainment (%)",
      "Tier",
      "Notes",
    ];
    const rows = recs.map((r) => {
      const att = D.calcAttainment(r.actual, r.target);
      return [
        emp.code,
        emp.name,
        emp.department,
        r.date,
        r.period || "",
        D.getRecordLabel(r),
        r.actual,
        r.target,
        r.unit || "",
        att,
        D.getTier(att).label,
        r.notes || "",
      ];
    });
    const safeName = emp.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    D.exportToCsv(`aws-report-${safeName}-${D.getTodayIso()}.csv`, headers, rows);
    showToast(`Exported ${emp.name}'s history to CSV.`, "success");
  }

  function triggerPrintReport() {
    const now = new Date().toLocaleString();
    const viewLabel = $("pageTitle").textContent;
    $("printMeta").textContent = `${viewLabel} · Generated on ${now} · ${state.employees.length} Accounts`;
    window.print();
  }

  /* ==================== VIEW 5: AWS PROJECT (FRI–THU INPUT & OUTPUT) ==================== */

  function populateAwsWeekSelect() {
    const sel = $("awsWeekSelect");
    if (!sel) return;

    const weekSet = new Set((state.awsWeeks || []).map((w) => w.weekStart));
    weekSet.add(ui.awsWeekStart);
    weekSet.add(D.getFridayStartIso(new Date()));

    const sorted = Array.from(weekSet).sort((a, b) => b.localeCompare(a));
    const currentFri = D.getFridayStartIso(new Date());

    sel.innerHTML = sorted
      .map((friIso) => {
        const range = D.formatWeekRange(friIso);
        const tag = friIso === currentFri ? " (Current)" : "";
        return `<option value="${D.escapeHtml(friIso)}">Fri ${D.escapeHtml(range)}${tag}</option>`;
      })
      .join("");
    sel.value = ui.awsWeekStart;
  }

  const AWS_STATUS_ROW_MATCH = {
    headnode_l10: { label: "Headnode L10", match: ["headnode l10", "headnode"] },
    jbog_l10: { label: "Jbog L10", match: ["jbog l10", "jbog"] },
    teton3pds_rack_l11: { label: "Teto3 L11", match: ["teto3 l11", "teton3pds", "teton3 l11"] },
    cm_sw_l10: { label: "CM SW L10", match: ["cm sw l10", "cm sw"] },
  };

  function getAwsCellByDate(isoDate, projectId) {
    const friStart = D.getFridayStartIso(isoDate);
    const dayKey = D.getAwsDayKeyForDate(isoDate);
    const week = getAwsWeek(friStart, false);
    const cell =
      (week.projects && week.projects[projectId] && week.projects[projectId][dayKey]) || {};
    return {
      input: Number(cell.input) || 0,
      inputComment: String(cell.inputComment || ""),
      output: Number(cell.output) || 0,
      outputComment: String(cell.outputComment || ""),
    };
  }

  function setAwsCellByDate(isoDate, projectId, cellData) {
    const friStart = D.getFridayStartIso(isoDate);
    const dayKey = D.getAwsDayKeyForDate(isoDate);
    const week = getAwsWeek(friStart, true);
    week.projects[projectId][dayKey] = {
      input: Number(cellData.input) || 0,
      inputComment: String(cellData.inputComment || "").trim(),
      output: Number(cellData.output) || 0,
      outputComment: String(cellData.outputComment || "").trim(),
    };
  }

  function buildAwsMonSunRows(mondayStartIso, projectId) {
    const pid = projectId || ui.awsProjectId || "all";
    return D.AWS_MON_SUN_DAYS.map((d) => {
      const iso = D.addDaysIso(mondayStartIso, d.offset);
      const dateLabel = D.formatDateDisplay(iso).replace(/, \d{4}$/, "");
      if (pid !== "all") {
        const cell = getAwsCellByDate(iso, pid);
        return {
          ...d,
          dateIso: iso,
          dateLabel,
          input: cell.input,
          inputComment: cell.inputComment,
          output: cell.output,
          outputComment: cell.outputComment,
          byProject: null,
        };
      }
      let input = 0;
      let output = 0;
      const inputParts = [];
      const outputParts = [];
      const byProject = [];
      D.AWS_PROJECTS.forEach((p) => {
        const cell = getAwsCellByDate(iso, p.id);
        input += cell.input;
        output += cell.output;
        byProject.push({
          projectId: p.id,
          name: p.name,
          color: p.color,
          input: cell.input,
          inputComment: cell.inputComment,
          output: cell.output,
          outputComment: cell.outputComment,
        });
        if (cell.input > 0 || cell.inputComment) {
          inputParts.push(
            `${p.name}: ${cell.input}${cell.inputComment ? ` (${cell.inputComment})` : ""}`
          );
        }
        if (cell.output > 0 || cell.outputComment) {
          outputParts.push(
            `${p.name}: ${cell.output}${cell.outputComment ? ` (${cell.outputComment})` : ""}`
          );
        }
      });
      return {
        ...d,
        dateIso: iso,
        dateLabel,
        input,
        inputComment: inputParts.join(" | "),
        output,
        outputComment: outputParts.join(" | "),
        byProject,
      };
    });
  }

  function findTestingStatusRowForAwsProject(report, projectId, createIfMissing) {
    const ts = D.ensureDailyAwsTestingStatus(report, ui.dailyAwsShift);
    const meta = AWS_STATUS_ROW_MATCH[projectId];
    if (!meta) return null;
    const allRows = [...(ts.tetonRows || []), ...(ts.nonTetonRows || [])];
    let found = allRows.find((r) => {
      const n = String(r.name || "").trim().toLowerCase();
      return meta.match.some((m) => n === m || n.includes(m));
    });
    if (!found && createIfMissing) {
      found = {
        id: D.generateId("ts"),
        name: meta.label,
        capacity: 0,
        currentTesting: "",
        pendingRetest: "",
        pendingPotWt: "",
        rnFailedBlade: "",
      };
      ts.tetonRows.push(found);
    }
    return found || null;
  }

  function renderAwsMonSunGraph(activeProjId, activeProjMeta, graphSettings) {
    const monStart = ui.awsMonSunStart || D.getMondayStartIso(new Date());
    const rows = buildAwsMonSunRows(monStart, activeProjId);
    const totalInput = rows.reduce((acc, r) => acc + (Number(r.input) || 0), 0);
    const totalOutput = rows.reduce((acc, r) => acc + (Number(r.output) || 0), 0);
    const scopeTag = activeProjMeta ? activeProjMeta.name : "All 4 Projects";
    const rangeText = D.formatWeekRange(monStart);

    const dateInp = $("awsMonSunDateInput");
    if (dateInp) dateInp.value = ui.awsMonSunSelectedDate || monStart;

    const pill = $("awsMonSunWeekRangePill");
    if (pill) pill.textContent = `Mon ${rangeText}`;

    const titleEl = $("awsMonSunGraphTitle");
    if (titleEl) {
      titleEl.textContent = activeProjMeta
        ? `${activeProjMeta.name} — Total Input & Output Graph (Monday to Sunday)`
        : "AWS Project — Total Input & Output Graph (Monday to Sunday)";
    }

    const subEl = $("awsMonSunRangeSubtitle");
    if (subEl) {
      subEl.textContent = `Monday to Sunday totals (${rangeText}). Pick any date in the calendar to switch weeks or click a bar to edit.`;
    }

    document.querySelectorAll("[data-aws-monsun-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.awsMonsunMode === ui.awsMonSunChartMode);
    });

    const unitSuffix = graphSettings.unit ? ` ${graphSettings.unit.trim()}` : "";
    const badgeEl = $("awsMonSunTotalBadge");
    if (badgeEl) {
      if (ui.awsMonSunChartMode === "output") {
        badgeEl.textContent = `Total Output (${scopeTag}): ${D.formatNumber(totalOutput, 1)}${unitSuffix}`;
        badgeEl.className = "pill pill-success";
      } else if (ui.awsMonSunChartMode === "both") {
        badgeEl.textContent = `Input: ${D.formatNumber(totalInput, 0)} · Output: ${D.formatNumber(totalOutput, 0)}${unitSuffix}`;
        badgeEl.className = "pill pill-info";
      } else {
        badgeEl.textContent = `Total Input (${scopeTag}): ${D.formatNumber(totalInput, 1)}${unitSuffix}`;
        badgeEl.className = "pill pill-primary";
      }
    }

    const projTarget = getAwsProjectTargetIO(activeProjId);
    const activeTargetLine =
      ui.awsMonSunChartMode === "output"
        ? projTarget.output
        : projTarget.input || projTarget.output;
    const effectiveSettings = {
      ...graphSettings,
      inputColor: activeProjMeta ? activeProjMeta.color : graphSettings.inputColor,
      targetLine:
        graphSettings.targetLine !== "" && graphSettings.targetLine != null
          ? graphSettings.targetLine
          : activeTargetLine > 0
          ? activeTargetLine
          : "",
    };

    C.renderAwsWeeklyChart($("awsMonSunChartContainer"), rows, {
      mode: ui.awsMonSunChartMode,
      projectId: activeProjId,
      settings: effectiveSettings,
      onDayClick: (_dayKey, clickedProjId) =>
        openAwsGraphSettingsModal("data", "mon-sun", clickedProjId || undefined),
    });
  }

  function renderAwsSummaryStatusPanel(rows, totals, activeProjId, activeProjMeta) {
    const scopeTag = activeProjMeta ? activeProjMeta.name : "All 4 Projects";
    const heading = $("awsSummaryStatusHeading");
    if (heading) {
      heading.textContent = `${scopeTag} — Total Input, Output & Status`;
    }

    const statusDate = ui.awsStatusDate || D.getTodayIso();
    const statusDateEl = $("awsStatusDateInput");
    if (statusDateEl) statusDateEl.value = statusDate;

    const inpPill = $("awsSummaryTotalInputPill");
    if (inpPill) inpPill.textContent = `Total Input: ${D.formatNumber(totals.totalInput, 1)}`;
    const outPill = $("awsSummaryTotalOutputPill");
    if (outPill) outPill.textContent = `Total Output: ${D.formatNumber(totals.totalOutput, 1)}`;

    // Display Friday, Sunday, Monday, Tuesday, Wednesday (plus Sat & Thursday)
    const displayOrder = ["fri", "sun", "mon", "tue", "wed", "sat", "thu"];
    const orderedRows = displayOrder
      .map((k) => rows.find((r) => r.key === k))
      .filter(Boolean);

    const inpGrid = $("awsDayInputTotalsGrid");
    if (inpGrid) {
      inpGrid.innerHTML = orderedRows
        .map((r) => {
          const tip = `<strong>${D.escapeHtml(scopeTag)} · ${D.escapeHtml(r.label)} (${D.escapeHtml(r.dateLabel)})</strong>
            Total Input: <b>${D.formatNumber(r.input, 1)}</b><br>
            ${r.inputComment ? D.escapeHtml(r.inputComment) : "<em>No input comment</em>"}`;
          return `
            <div class="aws-day-chip is-input" tabindex="0" data-tooltip="${D.escapeHtml(tip)}">
              <span class="aws-day-chip-day">${D.escapeHtml(r.label)}</span>
              <span class="aws-day-chip-val">${D.formatNumber(r.input, 1)}</span>
              <span class="aws-day-chip-date">${D.escapeHtml(r.dateLabel)}</span>
            </div>
          `;
        })
        .join("");
      C.bindInteractiveTooltips(inpGrid);
    }

    const outGrid = $("awsDayOutputTotalsGrid");
    if (outGrid) {
      outGrid.innerHTML = orderedRows
        .map((r) => {
          const tip = `<strong>${D.escapeHtml(scopeTag)} · ${D.escapeHtml(r.label)} (${D.escapeHtml(r.dateLabel)})</strong>
            Total Output: <b>${D.formatNumber(r.output, 1)}</b><br>
            ${r.outputComment ? D.escapeHtml(r.outputComment) : "<em>No output comment</em>"}`;
          return `
            <div class="aws-day-chip is-output" tabindex="0" data-tooltip="${D.escapeHtml(tip)}">
              <span class="aws-day-chip-day">${D.escapeHtml(r.label)}</span>
              <span class="aws-day-chip-val">${D.formatNumber(r.output, 1)}</span>
              <span class="aws-day-chip-date">${D.escapeHtml(r.dateLabel)}</span>
            </div>
          `;
        })
        .join("");
      C.bindInteractiveTooltips(outGrid);
    }

    // Current Testing, Pending WT, RN / Fail synced with Daily Report AWS
    const statusBox = $("awsTestingStatusSummaryBox");
    if (!statusBox) return;

    const report = getDailyAwsReport(statusDate, false);
    const parseNum = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };

    if (activeProjId !== "all" && activeProjMeta) {
      const tsRow = findTestingStatusRowForAwsProject(report, activeProjId, false);
      const curTest = tsRow ? tsRow.currentTesting : "";
      const pendWt = tsRow ? tsRow.pendingPotWt : "";
      const rnFail = tsRow ? tsRow.rnFailedBlade : "";

      statusBox.innerHTML = `
        <div class="aws-status-trio">
          <div class="aws-status-metric-card is-testing">
            <label class="aws-status-metric-label" for="awsStatusCurTestingInput">Current Testing</label>
            <input type="text" class="aws-status-metric-input" id="awsStatusCurTestingInput"
                   data-aws-ts-field="currentTesting" value="${D.escapeHtml(curTest)}" placeholder="0" />
          </div>
          <div class="aws-status-metric-card is-wt">
            <label class="aws-status-metric-label" for="awsStatusPendingWtInput">Pending WT</label>
            <input type="text" class="aws-status-metric-input" id="awsStatusPendingWtInput"
                   data-aws-ts-field="pendingPotWt" value="${D.escapeHtml(pendWt)}" placeholder="0" />
          </div>
          <div class="aws-status-metric-card is-rn">
            <label class="aws-status-metric-label" for="awsStatusRnFailInput">RN / Fail</label>
            <input type="text" class="aws-status-metric-input" id="awsStatusRnFailInput"
                   data-aws-ts-field="rnFailedBlade" value="${D.escapeHtml(rnFail)}" placeholder="0" />
          </div>
        </div>
      `;

      statusBox.querySelectorAll("[data-aws-ts-field]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const liveRep = getDailyAwsReport(statusDate, true);
          const liveRow = findTestingStatusRowForAwsProject(liveRep, activeProjId, true);
          if (!liveRow) return;
          liveRow[inp.dataset.awsTsField] = inp.value;
          D.saveState(state);
        });
      });
    } else {
      let sumTest = 0;
      let sumWt = 0;
      let sumRn = 0;
      const breakdown = D.AWS_PROJECTS.map((p) => {
        const tsRow = findTestingStatusRowForAwsProject(report, p.id, false);
        const ct = tsRow ? parseNum(tsRow.currentTesting) : 0;
        const wt = tsRow ? parseNum(tsRow.pendingPotWt) : 0;
        const rn = tsRow ? parseNum(tsRow.rnFailedBlade) : 0;
        sumTest += ct;
        sumWt += wt;
        sumRn += rn;
        return { p, ct, wt, rn };
      });

      statusBox.innerHTML = `
        <div class="aws-status-trio">
          <div class="aws-status-metric-card is-testing">
            <span class="aws-status-metric-label">Current Testing</span>
            <span class="aws-status-metric-val">${D.formatNumber(sumTest, 0)}</span>
          </div>
          <div class="aws-status-metric-card is-wt">
            <span class="aws-status-metric-label">Pending WT</span>
            <span class="aws-status-metric-val">${D.formatNumber(sumWt, 0)}</span>
          </div>
          <div class="aws-status-metric-card is-rn">
            <span class="aws-status-metric-label">RN / Fail</span>
            <span class="aws-status-metric-val">${D.formatNumber(sumRn, 0)}</span>
          </div>
        </div>
        <div class="aws-status-mini-table-wrap">
          <table class="aws-status-mini-table">
            <thead>
              <tr>
                <th>Project</th>
                <th class="num">Current Testing</th>
                <th class="num">Pending WT</th>
                <th class="num">RN / Fail</th>
              </tr>
            </thead>
            <tbody>
              ${breakdown
                .map(
                  ({ p, ct, wt, rn }) => `
                  <tr>
                    <td>
                      <button type="button" class="mini-link-btn" data-jump-aws-proj="${D.escapeHtml(p.id)}" style="font-weight:700;padding:0">
                        <span class="proj-dot" style="display:inline-block;background:${D.escapeHtml(p.color)};margin-right:6px"></span>${D.escapeHtml(p.name)}
                      </button>
                    </td>
                    <td class="num">${D.formatNumber(ct, 0)}</td>
                    <td class="num">${D.formatNumber(wt, 0)}</td>
                    <td class="num">${D.formatNumber(rn, 0)}</td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `;

      statusBox.querySelectorAll("[data-jump-aws-proj]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ui.awsProjectId = btn.dataset.jumpAwsProj;
          ui.awsEditProjectId = ui.awsProjectId;
          renderSidebar();
          renderAwsProjectView();
        });
      });
    }
  }

  function renderAwsProjectView() {
    const week = getAwsWeek(ui.awsWeekStart, false);
    const activeProjId = ui.awsProjectId || "all";
    const activeProjMeta = D.getAwsProjectMeta(activeProjId);
    const rows = buildAwsDayRows(week, activeProjId);
    const totals = D.getAwsWeekTotals(week, activeProjId);

    populateAwsWeekSelect();
    const jumpInp = $("awsJumpDateInput");
    if (jumpInp && !jumpInp.value) jumpInp.value = D.getTodayIso();

    // Sync Project Tabs Bar
    document.querySelectorAll("[data-aws-project]").forEach((btn) => {
      const match = btn.dataset.awsProject === activeProjId;
      btn.classList.toggle("active", match);
      btn.setAttribute("aria-selected", String(match));
    });

    const inputSummaryTip = buildAwsWeeklyCommentSummaryTooltip(rows, "input");
    const outputSummaryTip = buildAwsWeeklyCommentSummaryTooltip(rows, "output");
    const rateTier = D.getTier(totals.completionPct);
    const scopeTag = activeProjMeta ? activeProjMeta.name : "All 4 Projects";

    // 4 Summary Cards
    const statsEl = $("awsStatsGrid");
    statsEl.innerHTML = `
      <div class="stat-card" tabindex="0" style="cursor:help" data-tooltip="${D.escapeHtml(inputSummaryTip)}">
        <div class="stat-top">
          <span class="stat-label">${D.escapeHtml(scopeTag)} — Weekly Input</span>
          <span class="pill pill-primary">Hover 💬</span>
        </div>
        <div class="stat-value" style="color:var(--primary)">${D.formatNumber(totals.totalInput, 1)}</div>
        <div class="stat-foot">
          <span>Daily Avg: ${D.formatNumber(totals.avgInput, 1)}</span>
          <span>Fri–Thu cycle</span>
        </div>
      </div>

      <div class="stat-card" tabindex="0" style="cursor:help" data-tooltip="${D.escapeHtml(outputSummaryTip)}">
        <div class="stat-top">
          <span class="stat-label">${D.escapeHtml(scopeTag)} — Weekly Output</span>
          <span class="pill pill-success">Hover 💬</span>
        </div>
        <div class="stat-value" style="color:var(--success)">${D.formatNumber(totals.totalOutput, 1)}</div>
        <div class="stat-foot">
          <span>Daily Avg: ${D.formatNumber(totals.avgOutput, 1)}</span>
          <span>Net: ${totals.net >= 0 ? "+" : ""}${D.formatNumber(totals.net, 1)}</span>
        </div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Output vs. Input Rate</span>
          <span class="pill ${rateTier.pillClass}">${totals.totalInput > 0 ? D.escapeHtml(rateTier.label) : "No Data"}</span>
        </div>
        <div class="stat-value">${totals.totalInput > 0 ? D.formatNumber(totals.completionPct, 1) + "%" : "—"}</div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.min(100, totals.completionPct)}%;background:${rateTier.color}"></div>
        </div>
        <div class="stat-foot">
          <span>${D.escapeHtml(D.formatWeekRange(week.weekStart))}</span>
        </div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Peak Input Day</span>
          <span class="pill pill-info">Highest</span>
        </div>
        <div class="stat-value">${totals.peakDay && totals.peakDay.input > 0 ? `${D.escapeHtml(totals.peakDay.short)} · ${D.formatNumber(totals.peakDay.input, 0)}` : "—"}</div>
        <div class="stat-foot">
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${totals.peakDay && totals.peakDay.inputComment ? D.escapeHtml(totals.peakDay.inputComment) : "Record daily numbers to track peak day"}</span>
        </div>
      </div>
    `;
    C.bindInteractiveTooltips(statsEl);

    // Chart Header Title, Segmented Sync, Badge & Graph
    const graphSettings = getAwsGraphSettings();
    const graphTitleEl = $("awsGraphTitle");
    if (graphTitleEl) {
      graphTitleEl.textContent = activeProjMeta
        ? `${activeProjMeta.name} — Total Input & Output Graph (Friday to Thursday)`
        : graphSettings.title ||
          "AWS Project — Total Input Graph (Friday to Thursday)";
    }
    document.querySelectorAll("[data-aws-chart-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.awsChartMode === ui.awsChartMode);
    });

    const unitSuffix = graphSettings.unit ? ` ${graphSettings.unit.trim()}` : "";
    const badgeEl = $("awsChartTotalBadge");
    if (ui.awsChartMode === "output") {
      badgeEl.textContent = `Total Output (${scopeTag}): ${D.formatNumber(totals.totalOutput, 1)}${unitSuffix}`;
      badgeEl.className = "pill pill-success";
    } else if (ui.awsChartMode === "both") {
      badgeEl.textContent = `Input: ${D.formatNumber(totals.totalInput, 0)} · Output: ${D.formatNumber(totals.totalOutput, 0)}${unitSuffix}`;
      badgeEl.className = "pill pill-info";
    } else {
      badgeEl.textContent = `Total Input (${scopeTag}): ${D.formatNumber(totals.totalInput, 1)}${unitSuffix}`;
      badgeEl.className = "pill pill-primary";
    }

    const effectiveSettings = activeProjMeta
      ? { ...graphSettings, inputColor: activeProjMeta.color }
      : graphSettings;

    C.renderAwsWeeklyChart($("awsWeeklyChartContainer"), rows, {
      mode: ui.awsChartMode,
      projectId: activeProjId,
      settings: effectiveSettings,
      onDayClick: (_dayKey, clickedProjId) =>
        openAwsGraphSettingsModal("data", "fri-thu", clickedProjId || undefined),
    });

    // Render Monday -> Sunday Graph with Selective Calendar Date
    renderAwsMonSunGraph(activeProjId, activeProjMeta, graphSettings);

    // Daily Table Body (Friday -> Thursday)
    const commentIcon = `<span class="comment-dot" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span>`;

    const tbody = $("awsTableBody");
    tbody.innerHTML = rows
      .map((r) => {
        const rate = r.input > 0 ? Math.round((r.output / r.input) * 1000) / 10 : 0;
        const tier = D.getTier(rate);
        const inpTip = `<strong>${D.escapeHtml(scopeTag)} · ${D.escapeHtml(r.label)} (${D.escapeHtml(r.dateLabel)}) — Input</strong>
          Total Input: <b>${D.formatNumber(r.input, 1)}</b><br>
          ${r.inputComment ? D.escapeHtml(r.inputComment) : "<em>No comment yet — click Edit to add one.</em>"}`;
        const outTip = `<strong>${D.escapeHtml(scopeTag)} · ${D.escapeHtml(r.label)} (${D.escapeHtml(r.dateLabel)}) — Output</strong>
          Total Output: <b>${D.formatNumber(r.output, 1)}</b><br>
          ${r.outputComment ? D.escapeHtml(r.outputComment) : "<em>No comment yet — click Edit to add one.</em>"}`;

        return `
          <tr data-day-row="${D.escapeHtml(r.key)}" class="${r.key === ui.awsSelectedDay ? "active-day-row" : ""}">
            <td>
              <div class="aws-day-cell">
                <span class="aws-day-name">${D.escapeHtml(r.short)}</span>
                <span class="aws-day-date">${D.escapeHtml(r.dateLabel)}</span>
              </div>
            </td>
            <td class="num">
              <span class="num-hover-chip is-input ${r.inputComment ? "" : "no-comment"}"
                    tabindex="0"
                    data-tooltip="${D.escapeHtml(inpTip)}">
                <span>${D.formatNumber(r.input, 1)}</span>
                ${r.inputComment ? commentIcon : ""}
              </span>
            </td>
            <td class="num">
              <span class="num-hover-chip is-output ${r.outputComment ? "" : "no-comment"}"
                    tabindex="0"
                    data-tooltip="${D.escapeHtml(outTip)}">
                <span>${D.formatNumber(r.output, 1)}</span>
                ${r.outputComment ? commentIcon : ""}
              </span>
            </td>
            <td class="num">
              ${
                r.input > 0
                  ? `<span class="pill ${tier.pillClass}">${D.formatNumber(rate, 1)}%</span>`
                  : `<span class="pill pill-neutral">—</span>`
              }
            </td>
            <td class="actions-col">
              <button type="button" class="btn btn-ghost btn-sm" data-aws-edit-day="${D.escapeHtml(r.key)}">Edit</button>
            </td>
          </tr>
        `;
      })
      .join("");

    // Table Footer (Weekly Totals Fri -> Thu)
    const tfoot = $("awsTableFoot");
    tfoot.innerHTML = `
      <tr>
        <td>Weekly Total (${D.escapeHtml(scopeTag)})</td>
        <td class="num">
          <span class="num-hover-chip is-input" tabindex="0" data-tooltip="${D.escapeHtml(inputSummaryTip)}">
            <span>${D.formatNumber(totals.totalInput, 1)}</span>
            ${commentIcon}
          </span>
        </td>
        <td class="num">
          <span class="num-hover-chip is-output" tabindex="0" data-tooltip="${D.escapeHtml(outputSummaryTip)}">
            <span>${D.formatNumber(totals.totalOutput, 1)}</span>
            ${commentIcon}
          </span>
        </td>
        <td class="num">
          <span class="pill ${rateTier.pillClass}">${totals.totalInput > 0 ? D.formatNumber(totals.completionPct, 1) + "%" : "—"}</span>
        </td>
        <td></td>
      </tr>
    `;

    C.bindInteractiveTooltips(tbody);
    C.bindInteractiveTooltips(tfoot);

    tbody.querySelectorAll("[data-aws-edit-day]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.awsSelectedDay = btn.dataset.awsEditDay;
        openAwsGraphSettingsModal("data", "fri-thu");
      });
    });

    renderAwsSummaryStatusPanel(rows, totals, activeProjId, activeProjMeta);
    renderAwsRetentionBanner();
    renderAwsHistoryTable();
  }

  function exportAwsWeekCsv() {
    const week = getAwsWeek(ui.awsWeekStart, false);
    const activeProjId = ui.awsProjectId || "all";
    const projectsToExport =
      activeProjId === "all"
        ? D.AWS_PROJECTS
        : [D.getAwsProjectMeta(activeProjId)].filter(Boolean);

    const headers = [
      "AWS Project",
      "Day",
      "Date",
      "Total Input",
      "Input Comment",
      "Total Output",
      "Output Comment",
      "Output %",
    ];
    const csvRows = [];

    projectsToExport.forEach((p) => {
      const rows = buildAwsDayRows(week, p.id);
      const totals = D.getAwsWeekTotals(week, p.id);
      rows.forEach((r) => {
        csvRows.push([
          p.name,
          r.label,
          r.dateIso,
          r.input,
          r.inputComment,
          r.output,
          r.outputComment,
          r.input > 0 ? Math.round((r.output / r.input) * 1000) / 10 : 0,
        ]);
      });
      csvRows.push([
        `${p.name} — Weekly Total`,
        "Fri–Thu",
        D.formatWeekRange(week.weekStart),
        totals.totalInput,
        "",
        totals.totalOutput,
        "",
        totals.completionPct,
      ]);
    });

    const slug = activeProjId === "all" ? "all-projects" : activeProjId;
    D.exportToCsv(`aws-${slug}-week-${week.weekStart}.csv`, headers, csvRows);
    showToast("Exported AWS Project Fri–Thu week to CSV.", "success");
  }

  function getAwsGraphSettings() {
    const defaults = D.getDefaultAwsGraphSettings();
    if (!state.awsGraphSettings || typeof state.awsGraphSettings !== "object") {
      state.awsGraphSettings = defaults;
    }
    D.ensureAwsProjectTargets(state.awsGraphSettings);
    return { ...defaults, ...state.awsGraphSettings };
  }

  function getAwsProjectTargetIO(projectId) {
    const settings = getAwsGraphSettings();
    const map = D.ensureAwsProjectTargets(settings);
    if (projectId && projectId !== "all" && map[projectId]) {
      return {
        input: Number(map[projectId].input) || 0,
        output: Number(map[projectId].output) || 0,
      };
    }
    let inp = 0;
    let out = 0;
    D.AWS_PROJECTS.forEach((p) => {
      const t = map[p.id];
      if (t) {
        inp += Number(t.input) || 0;
        out += Number(t.output) || 0;
      }
    });
    return { input: inp, output: out };
  }

  function switchAwsSettingsTab(tabName) {
    const isData = tabName === "data";
    $("awsSettingsTabData").hidden = !isData;
    $("awsSettingsTabDisplay").hidden = isData;
    $("awsBatchClearBtn").hidden = !isData;
    document.querySelectorAll("[data-aws-set-tab]").forEach((btn) => {
      const match = btn.dataset.awsSetTab === tabName;
      btn.classList.toggle("active", match);
      btn.setAttribute("aria-selected", String(match));
    });
  }

  function captureCurrentBatchInputsIntoDraft() {
    if (!ui.awsBatchDraft) return;
    const pid = ui.awsBatchProjectId;
    const tbody = $("awsBatchDataBody");
    if (ui.awsBatchTargetsDraft && ui.awsBatchTargetsDraft[pid]) {
      const tInp = $("awsBatchTargetInput");
      const tOut = $("awsBatchTargetOutput");
      if (tInp) ui.awsBatchTargetsDraft[pid].input = tInp.value === "" ? 0 : Number(tInp.value) || 0;
      if (tOut) ui.awsBatchTargetsDraft[pid].output = tOut.value === "" ? 0 : Number(tOut.value) || 0;
    }
    if (!tbody || !ui.awsBatchDraft[pid]) return;
    tbody.querySelectorAll("tr[data-batch-day]").forEach((tr) => {
      const dayKey = tr.dataset.batchDay;
      const rawInp = tr.querySelector('[data-batch-field="input"]').value;
      const rawOut = tr.querySelector('[data-batch-field="output"]').value;
      ui.awsBatchDraft[pid][dayKey] = {
        input: rawInp === "" ? 0 : Number(rawInp),
        inputComment: tr.querySelector('[data-batch-field="inputComment"]').value,
        output: rawOut === "" ? 0 : Number(rawOut),
        outputComment: tr.querySelector('[data-batch-field="outputComment"]').value,
      };
    });
  }

  function getActiveBatchCycleDays() {
    return ui.awsSettingsCycle === "mon-sun" ? D.AWS_MON_SUN_DAYS : D.AWS_DAYS;
  }

  function getActiveBatchWeekStart() {
    return ui.awsSettingsCycle === "mon-sun"
      ? ui.awsMonSunStart || D.getMondayStartIso(new Date())
      : ui.awsWeekStart;
  }

  function renderAwsBatchRowsForProject(projectId) {
    ui.awsBatchProjectId = projectId;
    $("awsBatchProjectSelect").value = projectId;
    const cycleSel = $("awsBatchCycleSelect");
    if (cycleSel) cycleSel.value = ui.awsSettingsCycle || "fri-thu";

    const tDraft = (ui.awsBatchTargetsDraft && ui.awsBatchTargetsDraft[projectId]) || getAwsProjectTargetIO(projectId);
    const tInp = $("awsBatchTargetInput");
    const tOut = $("awsBatchTargetOutput");
    if (tInp) tInp.value = tDraft.input ?? 0;
    if (tOut) tOut.value = tDraft.output ?? 0;

    const cycleDays = getActiveBatchCycleDays();
    const cycleStart = getActiveBatchWeekStart();
    const daysDraft = (ui.awsBatchDraft && ui.awsBatchDraft[projectId]) || {};

    const tbody = $("awsBatchDataBody");
    tbody.innerHTML = cycleDays
      .map((d) => {
        const iso = D.addDaysIso(cycleStart, d.offset);
        const dateLabel = D.formatDateDisplay(iso).replace(/, \d{4}$/, "");
        const cell = daysDraft[d.key] || {
          input: 0,
          inputComment: "",
          output: 0,
          outputComment: "",
        };
        return `
          <tr data-batch-day="${D.escapeHtml(d.key)}">
            <td>
              <div class="aws-day-cell">
                <span class="aws-day-name">${D.escapeHtml(d.short)}</span>
                <span class="aws-day-date">${D.escapeHtml(dateLabel)}</span>
              </div>
            </td>
            <td>
              <input type="number" step="any" min="0" data-batch-field="input"
                     value="${D.escapeHtml(cell.input)}" aria-label="${D.escapeHtml(d.label)} Total Input" />
            </td>
            <td>
              <div class="aws-comment-input-wrap">
                <input type="text" data-batch-field="inputComment"
                       value="${D.escapeHtml(cell.inputComment || "")}" placeholder="Input comment on hover…"
                       aria-label="${D.escapeHtml(d.label)} Input Comment" />
                <button type="button" class="aws-comment-clear-x" data-clear-batch-comment="inputComment" title="Clear Input comment" aria-label="Clear ${D.escapeHtml(d.label)} Input comment">&times;</button>
              </div>
            </td>
            <td>
              <input type="number" step="any" min="0" data-batch-field="output"
                     value="${D.escapeHtml(cell.output)}" aria-label="${D.escapeHtml(d.label)} Total Output" />
            </td>
            <td>
              <div class="aws-comment-input-wrap">
                <input type="text" data-batch-field="outputComment"
                       value="${D.escapeHtml(cell.outputComment || "")}" placeholder="Output comment on hover…"
                       aria-label="${D.escapeHtml(d.label)} Output Comment" />
                <button type="button" class="aws-comment-clear-x" data-clear-batch-comment="outputComment" title="Clear Output comment" aria-label="Clear ${D.escapeHtml(d.label)} Output comment">&times;</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll('input[type="number"]').forEach((inp) => {
      inp.addEventListener("input", updateAwsBatchSummary);
    });
    tbody.querySelectorAll("[data-clear-batch-comment]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tr = btn.closest("tr[data-batch-day]");
        const field = btn.dataset.clearBatchComment;
        const inputEl = tr && tr.querySelector(`[data-batch-field="${field}"]`);
        if (inputEl) {
          inputEl.value = "";
          captureCurrentBatchInputsIntoDraft();
          inputEl.focus();
        }
      });
    });
    updateAwsBatchSummary();
  }

  function updateAwsBatchSummary() {
    const tbody = $("awsBatchDataBody");
    if (!tbody) return;
    let totalInput = 0;
    let totalOutput = 0;
    tbody.querySelectorAll("tr[data-batch-day]").forEach((tr) => {
      const inp = Number(tr.querySelector('[data-batch-field="input"]').value) || 0;
      const out = Number(tr.querySelector('[data-batch-field="output"]').value) || 0;
      totalInput += inp;
      totalOutput += out;
    });
    const pct = totalInput > 0 ? Math.round((totalOutput / totalInput) * 1000) / 10 : 0;
    const tier = D.getTier(pct);
    const projMeta = D.getAwsProjectMeta(ui.awsBatchProjectId);

    $("awsBatchSummaryBar").innerHTML = `
      <div class="aws-batch-summary-group">
        <strong>${D.escapeHtml(projMeta ? projMeta.name : "")}</strong>
        <span>Weekly Input: <strong style="color:var(--primary)">${D.formatNumber(totalInput, 1)}</strong></span>
        <span>Weekly Output: <strong style="color:var(--success)">${D.formatNumber(totalOutput, 1)}</strong></span>
      </div>
      <span class="pill ${tier.pillClass}">Output Rate: ${totalInput > 0 ? D.formatNumber(pct, 1) + "%" : "—"}</span>
    `;
  }

  function rebuildBatchDraftForCycle(cycleMode) {
    ui.awsSettingsCycle = cycleMode === "mon-sun" ? "mon-sun" : "fri-thu";
    const isMonSun = ui.awsSettingsCycle === "mon-sun";
    const cycleDays = getActiveBatchCycleDays();
    const cycleStart = getActiveBatchWeekStart();

    const draft = {};
    D.AWS_PROJECTS.forEach((p) => {
      draft[p.id] = {};
      cycleDays.forEach((d) => {
        const iso = D.addDaysIso(cycleStart, d.offset);
        draft[p.id][d.key] = getAwsCellByDate(iso, p.id);
      });
    });
    ui.awsBatchDraft = draft;

    $("awsSettingsWeekPill").textContent = `${isMonSun ? "Mon" : "Fri"} ${D.formatWeekRange(cycleStart)}`;
    const tabBtn = $("awsSettingsDataTabBtn");
    if (tabBtn) {
      tabBtn.textContent = isMonSun
        ? "Input & Output Data (Mon–Sun)"
        : "Input & Output Data (Fri–Thu)";
    }
    const colHead = $("awsSettingsCycleColHeader");
    if (colHead) {
      colHead.textContent = isMonSun ? "Day (Mon → Sun)" : "Day (Fri → Thu)";
    }
    const cycleSel = $("awsBatchCycleSelect");
    if (cycleSel) cycleSel.value = ui.awsSettingsCycle;
  }

  function openAwsGraphSettingsModal(initialTab, cycleMode, explicitProjectId) {
    const settings = getAwsGraphSettings();
    ui.awsBatchTargetsDraft = JSON.parse(
      JSON.stringify(D.ensureAwsProjectTargets(settings))
    );
    rebuildBatchDraftForCycle(cycleMode || ui.awsSettingsCycle || "fri-thu");

    const startProj =
      explicitProjectId ||
      (ui.awsProjectId !== "all" ? ui.awsProjectId : ui.awsEditProjectId || "headnode_l10");

    renderAwsBatchRowsForProject(startProj);

    // Populate Graph Display Settings
    $("awsSetTitle").value = settings.title || "";
    $("awsSetDefaultMode").value = settings.defaultMode || "both";
    $("awsSetUnit").value = settings.unit || "";
    $("awsSetYMax").value = settings.yAxisMax !== "" && settings.yAxisMax != null ? settings.yAxisMax : "";
    $("awsSetTargetLine").value = settings.targetLine !== "" && settings.targetLine != null ? settings.targetLine : "";
    $("awsSetInputColor").value = settings.inputColor || "#6366f1";
    $("awsSetInputColorHex").textContent = $("awsSetInputColor").value;
    $("awsSetOutputColor").value = settings.outputColor || "#10b981";
    $("awsSetOutputColorHex").textContent = $("awsSetOutputColor").value;
    $("awsSetShowValues").checked = settings.showValues !== false;

    switchAwsSettingsTab(initialTab || "data");
    $("awsGraphSettingsModal").showModal();
  }

  function saveAwsGraphSettingsForm(e) {
    e.preventDefault();
    captureCurrentBatchInputsIntoDraft();

    const cycleDays = getActiveBatchCycleDays();
    const cycleStart = getActiveBatchWeekStart();

    // 1. Validate & save all 4 projects' 7-day data by exact calendar date
    for (const p of D.AWS_PROJECTS) {
      const pDraft = ui.awsBatchDraft && ui.awsBatchDraft[p.id];
      if (!pDraft) continue;
      for (const d of cycleDays) {
        const cell = pDraft[d.key] || { input: 0, inputComment: "", output: 0, outputComment: "" };
        const inp = Number(cell.input);
        const out = Number(cell.output);
        if (!Number.isFinite(inp) || inp < 0 || !Number.isFinite(out) || out < 0) {
          showToast(`Invalid number in ${p.name} (${d.label}). Must be 0 or greater.`, "danger");
          return;
        }
        const entryDateIso = D.addDaysIso(cycleStart, d.offset);
        setAwsCellByDate(entryDateIso, p.id, {
          input: inp,
          inputComment: String(cell.inputComment || "").trim(),
          output: out,
          outputComment: String(cell.outputComment || "").trim(),
        });
        const hasExistingHistory =
          Array.isArray(state.awsHistory) &&
          state.awsHistory.some((h) => h.date === entryDateIso && h.projectId === p.id);
        if (inp > 0 || out > 0 || cell.inputComment || cell.outputComment || hasExistingHistory) {
          D.upsertAwsHistoryEntry(state, {
            date: entryDateIso,
            projectId: p.id,
            input: inp,
            inputComment: String(cell.inputComment || "").trim(),
            output: out,
            outputComment: String(cell.outputComment || "").trim(),
          });
        }
      }
    }

    // 2. Save Graph Display Settings
    const prevDefault = getAwsGraphSettings().defaultMode;
    const nextDefault = $("awsSetDefaultMode").value;
    const rawYMax = $("awsSetYMax").value.trim();
    const rawTarget = $("awsSetTargetLine").value.trim();

    state.awsGraphSettings = {
      title:
        $("awsSetTitle").value.trim() ||
        "AWS Project — Total Input Graph (Friday to Thursday)",
      defaultMode: nextDefault,
      unit: $("awsSetUnit").value.trim(),
      yAxisMax: rawYMax === "" ? "" : Math.max(1, Number(rawYMax) || 0),
      targetLine: rawTarget === "" ? "" : Math.max(1, Number(rawTarget) || 0),
      inputColor: $("awsSetInputColor").value || "#6366f1",
      outputColor: $("awsSetOutputColor").value || "#10b981",
      showValues: $("awsSetShowValues").checked,
      projectTargets:
        ui.awsBatchTargetsDraft ||
        D.ensureAwsProjectTargets(state.awsGraphSettings),
    };

    if (nextDefault !== prevDefault) {
      ui.awsChartMode = nextDefault;
      ui.awsMonSunChartMode = nextDefault;
    }

    D.saveState(state);
    $("awsGraphSettingsModal").close();
    renderSidebar();
    renderAwsProjectView();
    showToast("Saved AWS Graph data and settings.", "success");
  }

  function jumpToAwsDate(dateIso, explicitProjectId) {
    if (!dateIso || !D.parseLocalDate(dateIso)) return;
    ui.awsWeekStart = D.getFridayStartIso(dateIso);
    ui.awsMonSunStart = D.getMondayStartIso(dateIso);
    ui.awsMonSunSelectedDate = dateIso;
    ui.awsStatusDate = dateIso;
    ui.awsSelectedDay = D.getAwsDayKeyForDate(dateIso);
    const jumpInp = $("awsJumpDateInput");
    if (jumpInp) jumpInp.value = dateIso;
    if (explicitProjectId && explicitProjectId !== "all") {
      ui.awsProjectId = explicitProjectId;
      ui.awsEditProjectId = explicitProjectId;
    }
    renderSidebar();
    renderAwsProjectView();
  }

  function renderAwsRetentionBanner() {
    if (!state.awsRetention || typeof state.awsRetention !== "object") {
      state.awsRetention = D.getDefaultAwsRetention();
    }
    const ret = state.awsRetention;
    const limit = Number(ret.retentionDays) || 30;
    const today = D.getTodayIso();
    const elapsed = Math.max(0, D.diffDaysIso(ret.cycleStartDate || today, today));
    const daysLeft = Math.max(0, limit - elapsed);
    const nextClearIso = D.addDaysIso(ret.cycleStartDate || today, limit);

    const pill = $("awsRetentionStatusPill");
    const text = $("awsRetentionText");
    const toggle = $("awsAutoClearToggle");
    if (toggle) toggle.checked = Boolean(ret.enabled);

    if (ret.enabled) {
      pill.textContent = `1-Month Auto-Clear · ${daysLeft}d left`;
      pill.className = daysLeft <= 5 ? "pill pill-danger" : "pill pill-warning";
      text.textContent = `AWS Project data is automatically cleared every 1 month (${limit} days). Next monthly clear: ${D.formatDateDisplay(nextClearIso)}.`;
    } else {
      pill.textContent = "Auto-Clear Paused";
      pill.className = "pill pill-neutral";
      text.textContent = "1-month automatic clearing is currently paused. Enable it to clear data every 30 days.";
    }
  }

  function getFilteredAwsHistory() {
    const q = ($("awsHistSearchInput").value || "").trim().toLowerCase();
    const proj = $("awsHistProjectFilter").value;
    const dateFilter = $("awsHistDateFilter").value;
    const list = Array.isArray(state.awsHistory) ? state.awsHistory : [];

    return list.filter((h) => {
      if (proj !== "all" && h.projectId !== proj) return false;
      if (dateFilter && h.date !== dateFilter) return false;
      if (q) {
        const pm = D.getAwsProjectMeta(h.projectId);
        const hay = `${h.date} ${D.formatDateDisplay(h.date)} ${pm ? pm.name : ""} ${h.inputComment || ""} ${h.outputComment || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderAwsHistoryTable() {
    const entries = getFilteredAwsHistory();
    const limit = (state.awsRetention && Number(state.awsRetention.retentionDays)) || 30;
    const today = D.getTodayIso();

    $("awsHistCountBadge").textContent = `${entries.length} saved ${entries.length === 1 ? "entry" : "entries"}`;

    const tbody = $("awsHistoryBody");
    if (!entries.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="empty-state">
            <strong>No saved AWS date entries found</strong>
            <span>Save any project's Input &amp; Output by date above to track previous data here.</span>
          </td>
        </tr>
      `;
      return;
    }

    const commentIcon = `<span class="comment-dot" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span>`;

    tbody.innerHTML = entries
      .map((h) => {
        const pm = D.getAwsProjectMeta(h.projectId) || { name: h.projectId, color: "#64748b" };
        const dayMeta = D.AWS_DAYS.find((d) => d.key === h.dayKey);
        const rate = h.input > 0 ? Math.round((h.output / h.input) * 1000) / 10 : 0;
        const tier = D.getTier(rate);
        const ageDays = Math.max(0, D.diffDaysIso(h.date, today));
        const remDays = Math.max(0, limit - ageDays);
        const remClass = remDays <= 5 ? "pill-danger" : remDays <= 12 ? "pill-warning" : "pill-neutral";

        const inpTip = `<strong>${D.escapeHtml(pm.name)} · ${D.escapeHtml(D.formatDateDisplay(h.date))} — Input</strong>
          Total Input: <b>${D.formatNumber(h.input, 1)}</b><br>
          ${h.inputComment ? D.escapeHtml(h.inputComment) : "<em>No input comment</em>"}`;
        const outTip = `<strong>${D.escapeHtml(pm.name)} · ${D.escapeHtml(D.formatDateDisplay(h.date))} — Output</strong>
          Total Output: <b>${D.formatNumber(h.output, 1)}</b><br>
          ${h.outputComment ? D.escapeHtml(h.outputComment) : "<em>No output comment</em>"}`;

        return `
          <tr>
            <td>
              <div class="aws-day-cell">
                <span class="aws-day-name">${D.escapeHtml(D.formatDateDisplay(h.date))}</span>
                <span class="aws-day-date">${D.escapeHtml(dayMeta ? dayMeta.label : "")}</span>
              </div>
            </td>
            <td>
              <span style="display:inline-flex;align-items:center;gap:7px;font-weight:600">
                <span class="proj-dot" style="background:${D.escapeHtml(pm.color)}"></span>
                ${D.escapeHtml(pm.name)}
              </span>
            </td>
            <td class="num">
              <span class="num-hover-chip is-input ${h.inputComment ? "" : "no-comment"}" tabindex="0" data-tooltip="${D.escapeHtml(inpTip)}">
                <span>${D.formatNumber(h.input, 1)}</span>
                ${h.inputComment ? commentIcon : ""}
              </span>
            </td>
            <td class="num">
              <span class="num-hover-chip is-output ${h.outputComment ? "" : "no-comment"}" tabindex="0" data-tooltip="${D.escapeHtml(outTip)}">
                <span>${D.formatNumber(h.output, 1)}</span>
                ${h.outputComment ? commentIcon : ""}
              </span>
            </td>
            <td class="num">
              ${
                h.input > 0
                  ? `<span class="pill ${tier.pillClass}">${D.formatNumber(rate, 1)}%</span>`
                  : `<span class="pill pill-neutral">—</span>`
              }
            </td>
            <td><span class="pill ${remClass}">${remDays}d left</span></td>
            <td class="actions-col">
              <button type="button" class="btn btn-ghost btn-sm" data-hist-load-date="${D.escapeHtml(h.date)}" data-hist-load-proj="${D.escapeHtml(h.projectId)}">Load Date</button>
              <button type="button" class="btn btn-danger-ghost btn-sm" data-hist-del-id="${D.escapeHtml(h.id)}">Delete</button>
            </td>
          </tr>
        `;
      })
      .join("");

    C.bindInteractiveTooltips(tbody);

    tbody.querySelectorAll("[data-hist-load-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        jumpToAwsDate(btn.dataset.histLoadDate, btn.dataset.histLoadProj);
        showToast(
          `Loaded saved data for ${D.formatDateDisplay(btn.dataset.histLoadDate)}.`,
          "success"
        );
      });
    });

    tbody.querySelectorAll("[data-hist-del-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.histDelId;
        const rec = (state.awsHistory || []).find((x) => x.id === id);
        if (!rec) return;
        const pm = D.getAwsProjectMeta(rec.projectId);
        if (
          !window.confirm(
            `Delete saved ${pm ? pm.name : rec.projectId} entry for ${D.formatDateDisplay(rec.date)}?`
          )
        ) {
          return;
        }
        state.awsHistory = state.awsHistory.filter((x) => x.id !== id);
        const week = getAwsWeek(rec.weekStart, false);
        if (week && week.projects && week.projects[rec.projectId]) {
          week.projects[rec.projectId][rec.dayKey] = {
            input: 0,
            inputComment: "",
            output: 0,
            outputComment: "",
          };
        }
        D.saveState(state);
        renderSidebar();
        renderAwsProjectView();
        showToast("Deleted saved AWS date entry.", "danger");
      });
    });
  }

  function exportAwsHistoryCsv() {
    const entries = getFilteredAwsHistory();
    if (!entries.length) {
      showToast("No saved history entries to export.", "danger");
      return;
    }
    const headers = [
      "Date Saved",
      "Day",
      "AWS Project",
      "Total Input",
      "Input Comment",
      "Total Output",
      "Output Comment",
      "Output %",
    ];
    const rows = entries.map((h) => {
      const pm = D.getAwsProjectMeta(h.projectId);
      const dayMeta = D.AWS_DAYS.find((d) => d.key === h.dayKey);
      return [
        h.date,
        dayMeta ? dayMeta.label : h.dayKey,
        pm ? pm.name : h.projectId,
        h.input,
        h.inputComment || "",
        h.output,
        h.outputComment || "",
        h.input > 0 ? Math.round((h.output / h.input) * 1000) / 10 : 0,
      ];
    });
    D.exportToCsv(`aws-saved-history-${D.getTodayIso()}.csv`, headers, rows);
    showToast(`Exported ${rows.length} saved AWS history entries to CSV.`, "success");
  }

  /* ==================== VIEW 6: DAILY REPORT AWS ==================== */

  function getDailyAwsReport(dateIso, createIfMissing) {
    if (!state.dailyAwsReports || typeof state.dailyAwsReports !== "object") {
      state.dailyAwsReports = {};
    }
    let report = state.dailyAwsReports[dateIso];
    if (!report) {
      report = D.createDefaultDailyAwsReport(dateIso);
      if (createIfMissing) {
        state.dailyAwsReports[dateIso] = report;
      }
    }
    D.ensureDailyAwsShifts(report);
    return report;
  }

  function renderDailyAwsSummary(report) {
    const shiftKey = ui.dailyAwsShift === "night" ? "night" : "day";
    const shiftMeta = D.getDailyAwsShiftMeta(shiftKey);
    const t = D.calcDailyAwsTotals(report, shiftKey);
    const dayTotals = D.calcDailyAwsTotals(report, "day");
    const nightTotals = D.calcDailyAwsTotals(report, "night");
    const tier = D.getTier(t.pct);
    const gapColor = t.gap > 0 ? "var(--danger)" : "var(--success)";

    const badge = $("navDailyAwsPct");
    if (badge) badge.textContent = `${Math.round(t.pct)}%`;

    $("dailyAwsSummaryGrid").innerHTML = `
      <div class="mini-total">
        <div class="mini-total-label">Total Capacity (${D.escapeHtml(shiftMeta.shortLabel)})</div>
        <div class="mini-total-val">${D.formatNumber(t.capacity, 1)}</div>
        <div class="mini-total-sub">${D.escapeHtml(shiftMeta.timeRange)}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">Total Plan (${D.escapeHtml(shiftMeta.shortLabel)})</div>
        <div class="mini-total-val">${D.formatNumber(t.plan, 1)}</div>
        <div class="mini-total-sub">Day: ${D.formatNumber(dayTotals.plan, 1)} · Night: ${D.formatNumber(nightTotals.plan, 1)}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">Total Actual (${D.escapeHtml(shiftMeta.shortLabel)})</div>
        <div class="mini-total-val" style="color:var(--success)">${D.formatNumber(t.actual, 1)}</div>
        <div class="mini-total-sub">Day: ${D.formatNumber(dayTotals.actual, 1)} · Night: ${D.formatNumber(nightTotals.actual, 1)}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">Total GAP (${D.escapeHtml(shiftMeta.shortLabel)})</div>
        <div class="mini-total-val" style="color:${gapColor}">${D.formatNumber(t.gap, 1)}</div>
        <div class="mini-total-sub">Day: ${D.formatNumber(dayTotals.gap, 1)} · Night: ${D.formatNumber(nightTotals.gap, 1)}</div>
      </div>
      <div class="mini-total">
        <div class="mini-total-label">Overall Percentage (${D.escapeHtml(shiftMeta.shortLabel)})</div>
        <div class="mini-total-val" style="color:${tier.color}">${D.formatNumber(t.pct, 1)}%</div>
        <div class="mini-total-sub">Day: ${D.formatNumber(dayTotals.pct, 1)}% · Night: ${D.formatNumber(nightTotals.pct, 1)}%</div>
      </div>
    `;
  }

  function renderDailyAwsRowHtml(sectionKey, row, decimals) {
    const m = D.calcDailyAwsRowMetrics(row, decimals);
    const gapClass = m.gap > 0 ? "gap-red" : "gap-ok";
    const actualVal =
      row.actual === "" || row.actual === null || row.actual === undefined
        ? ""
        : String(row.actual);

    return `
      <tr data-section="${D.escapeHtml(sectionKey)}" data-row-id="${D.escapeHtml(row.id)}">
        <td class="sheet-label-cell">
          <input type="text" class="sheet-cell-input" data-field="name"
                 value="${D.escapeHtml(row.name)}" aria-label="Item name" />
        </td>
        <td class="sheet-num-cell">
          <input type="number" class="sheet-cell-input is-num" data-field="capacity" step="any" min="0"
                 value="${D.escapeHtml(row.capacity)}" aria-label="${D.escapeHtml(row.name)} Capacity" />
        </td>
        <td class="sheet-num-cell">
          <input type="number" class="sheet-cell-input is-num" data-field="plan" step="any" min="0"
                 value="${D.escapeHtml(row.plan)}" aria-label="${D.escapeHtml(row.name)} Plan" />
        </td>
        <td class="sheet-num-cell">
          <input type="number" class="sheet-cell-input is-num is-actual" data-field="actual" step="any" min="0"
                 value="${D.escapeHtml(actualVal)}" placeholder="" aria-label="${D.escapeHtml(row.name)} Actual" />
        </td>
        <td class="sheet-gap-cell ${gapClass}" data-cell-gap>${D.formatNumber(m.gap, 1)}</td>
        <td class="sheet-pct-cell" data-cell-pct>${D.escapeHtml(m.pctDisplay)}</td>
        <td class="col-row-act actions-col">
          <button type="button" class="sheet-del-btn" data-del-daily-row="${D.escapeHtml(row.id)}" data-del-section="${D.escapeHtml(sectionKey)}" title="Delete row" aria-label="Delete ${D.escapeHtml(row.name)}">×</button>
        </td>
      </tr>
    `;
  }

  function updateDailyAwsShiftBadges() {
    const shiftKey = ui.dailyAwsShift === "night" ? "night" : "day";
    const shiftMeta = D.getDailyAwsShiftMeta(shiftKey);
    const icon = shiftKey === "night" ? "🌙" : "☀";
    const text = `${icon} ${shiftMeta.label} · ${shiftMeta.timeRange}`;

    document.querySelectorAll("#dailyAwsShiftSwitcher [data-daily-shift]").forEach((btn) => {
      const isMatch = btn.dataset.dailyShift === shiftKey;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
    });

    [$("dailyAwsShiftBadge"), $("testingStatusShiftBadge"), $("blockersAdoShiftBadge"), $("handoverShiftBadge")].forEach((badge) => {
      if (!badge) return;
      badge.textContent = text;
      badge.classList.toggle("is-day", shiftKey === "day");
      badge.classList.toggle("is-night", shiftKey === "night");
    });
  }

  function renderDailyAwsView() {
    const shiftKey = ui.dailyAwsShift === "night" ? "night" : "day";
    const shiftMeta = D.getDailyAwsShiftMeta(shiftKey);
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const shiftRec = D.getDailyAwsShiftRecord(report, shiftKey);

    $("dailyAwsDateInput").value = ui.dailyAwsDate;
    $("dailyAwsSheetTitle").textContent = `Daily Report AWS — ${D.formatDateDisplay(ui.dailyAwsDate)} · ${shiftMeta.label} (${shiftMeta.timeRange})`;
    updateDailyAwsShiftBadges();

    renderDailyAwsSummary(report);

    const blankRowHtml = `
      <tr class="sheet-blank-row" aria-hidden="true">
        <td></td><td></td><td></td><td></td><td></td><td></td>
        <td class="col-row-act actions-col"></td>
      </tr>
    `;

    const nonTetonHeaderHtml = `
      <tr class="sheet-section-row">
        <td class="section-title-cell">Non-TETON</td>
        <td></td><td></td><td></td><td></td><td></td>
        <td class="col-row-act actions-col"></td>
      </tr>
    `;

    const tetonHtml = shiftRec.tetonRows
      .map((row) => renderDailyAwsRowHtml("tetonRows", row, 0))
      .join("");

    const nonTetonHtml = shiftRec.nonTetonRows
      .map((row) => renderDailyAwsRowHtml("nonTetonRows", row, 1))
      .join("");

    const tbody = $("dailyAwsSheetBody");
    tbody.innerHTML =
      tetonHtml + blankRowHtml + nonTetonHeaderHtml + nonTetonHtml + blankRowHtml;

    // Live inline editing without losing focus
    tbody.querySelectorAll("input.sheet-cell-input").forEach((input) => {
      input.addEventListener("input", () => {
        const tr = input.closest("tr");
        const sectionKey = tr.dataset.section;
        const rowId = tr.dataset.rowId;
        const field = input.dataset.field;
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
        const list = activeShiftRec[sectionKey];
        const row = list && list.find((r) => r.id === rowId);
        if (!row) return;

        if (field === "name") {
          row.name = input.value;
        } else if (field === "actual") {
          row.actual = input.value === "" ? "" : Number(input.value);
        } else {
          row[field] = input.value === "" ? 0 : Number(input.value);
        }

        D.saveState(state);

        // Update GAP and Percentage cells in place
        const decimals = sectionKey === "nonTetonRows" ? 1 : 0;
        const m = D.calcDailyAwsRowMetrics(row, decimals);
        const gapCell = tr.querySelector("[data-cell-gap]");
        const pctCell = tr.querySelector("[data-cell-pct]");
        if (gapCell) {
          gapCell.textContent = D.formatNumber(m.gap, 1);
          gapCell.classList.toggle("gap-red", m.gap > 0);
          gapCell.classList.toggle("gap-ok", m.gap <= 0);
        }
        if (pctCell) {
          pctCell.textContent = m.pctDisplay;
        }

        renderDailyAwsSummary(activeReport);
      });
    });

    // Delete row buttons
    tbody.querySelectorAll("[data-del-daily-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sectionKey = btn.dataset.delSection;
        const rowId = btn.dataset.delDailyRow;
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
        const target = activeShiftRec[sectionKey].find((r) => r.id === rowId);
        if (!target) return;
        const curMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
        if (!window.confirm(`Remove "${target.name}" from Daily Report AWS (${curMeta.label})?`)) return;
        activeShiftRec[sectionKey] = activeShiftRec[sectionKey].filter((r) => r.id !== rowId);
        D.saveState(state);
        renderDailyAwsView();
        showToast(`Removed "${target.name}".`, "danger");
      });
    });

    renderTestingStatusSheet(report);
    renderGen6Report(report);
    const blockersInput = $("dailyAwsBlockersInput");
    if (blockersInput) {
      blockersInput.value = shiftRec.blockersAdo || "";
    }
    renderBlockersAdoImages(shiftRec);
    renderGen6SlotMap();
    const handoverTarget = $("dailyAwsHandoverTargetSelect");
    if (handoverTarget) {
      handoverTarget.value =
        shiftRec.handoverTo === "DAY SHIFT" || shiftRec.handoverTo === "NIGHT SHIFT"
          ? shiftRec.handoverTo
          : shiftKey === "night"
          ? "DAY SHIFT"
          : "NIGHT SHIFT";
    }
    const handoverInput = $("dailyAwsHandoverInput");
    if (handoverInput) {
      handoverInput.value = shiftRec.handoverText || "";
    }
  }

  function compressImageBlobToDataUrl(blob, maxWidth, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read image."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Unsupported image format."));
        img.onload = () => {
          const limit = maxWidth || 1100;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > limit) {
            h = Math.round((h * limit) / w);
            w = limit;
          }
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, w);
          canvas.height = Math.max(1, h);
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL("image/jpeg", quality || 0.84);
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(blob);
    });
  }

  function renderBlockersAdoImages(shiftRec) {
    const container = $("dailyAwsBlockersImages");
    if (!container) return;
    const images = Array.isArray(shiftRec && shiftRec.blockersAdoImages)
      ? shiftRec.blockersAdoImages.filter(
          (img) => img && typeof img.dataUrl === "string" && img.dataUrl.startsWith("data:image/")
        )
      : [];

    if (!images.length) {
      container.hidden = true;
      container.innerHTML = "";
      return;
    }

    container.hidden = false;
    container.innerHTML = images
      .map(
        (img, idx) => `
          <div class="blockers-ado-img-card" data-blocker-img-id="${D.escapeHtml(img.id)}">
            <img src="${D.escapeHtml(img.dataUrl)}" alt="${D.escapeHtml(img.name || `Screenshot ${idx + 1}`)}" title="Click to open full-size image" data-blocker-img-zoom="${D.escapeHtml(img.id)}" />
            <button type="button" class="blockers-ado-img-del" data-blocker-img-del="${D.escapeHtml(img.id)}" title="Remove image" aria-label="Remove image">×</button>
            <div class="blockers-ado-img-meta">
              <span class="blockers-ado-img-name">${D.escapeHtml(img.name || `Pasted Image ${idx + 1}`)}</span>
            </div>
          </div>
        `
      )
      .join("");

    container.querySelectorAll("[data-blocker-img-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const imgId = btn.dataset.blockerImgDel;
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
        activeShiftRec.blockersAdoImages = (activeShiftRec.blockersAdoImages || []).filter(
          (x) => x.id !== imgId
        );
        D.saveState(state);
        renderBlockersAdoImages(activeShiftRec);
        showToast("Removed image from BLOCKERS & ADO.", "danger");
      });
    });

    container.querySelectorAll("[data-blocker-img-zoom]").forEach((imgEl) => {
      imgEl.addEventListener("click", () => {
        const win = window.open("", "_blank");
        if (win) {
          win.document.title = imgEl.alt || "Image Preview";
          win.document.body.style.margin = "0";
          win.document.body.style.background = "#0b1120";
          win.document.body.style.display = "flex";
          win.document.body.style.alignItems = "center";
          win.document.body.style.justifyContent = "center";
          win.document.body.style.minHeight = "100vh";
          const big = win.document.createElement("img");
          big.src = imgEl.src;
          big.style.maxWidth = "96vw";
          big.style.maxHeight = "96vh";
          big.style.objectFit = "contain";
          win.document.body.appendChild(big);
        }
      });
    });
  }

  async function addBlockersAdoImageFiles(files) {
    const imgFiles = Array.from(files || []).filter(
      (f) => f && f.type && f.type.startsWith("image/")
    );
    if (!imgFiles.length) return;

    const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
    const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
    if (!Array.isArray(activeShiftRec.blockersAdoImages)) {
      activeShiftRec.blockersAdoImages = [];
    }

    let added = 0;
    for (const file of imgFiles) {
      try {
        const dataUrl = await compressImageBlobToDataUrl(file, 1100, 0.84);
        const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        activeShiftRec.blockersAdoImages.push({
          id: D.generateId("blkimg"),
          name: file.name && file.name !== "image.png" ? file.name : `Screenshot (${nowStr})`,
          dataUrl,
        });
        added += 1;
      } catch {
        showToast("Could not read one of the pasted images.", "danger");
      }
    }

    if (added > 0) {
      D.saveState(state);
      renderBlockersAdoImages(activeShiftRec);
      showToast(
        `Added ${added} image${added === 1 ? "" : "s"} to BLOCKERS & ADO.`,
        "success"
      );
    }
  }

  /* ==================== GEN6 400-SLOT RACK STATUS MAP ==================== */

  function getGen6SlotMap() {
    state.gen6SlotMap = D.ensureGen6SlotMap(state.gen6SlotMap);
    return state.gen6SlotMap;
  }

  function getGen6SlotStatusLabel(statusKey) {
    const found = D.GEN6_SLOT_STATUSES.find((s) => s.key === statusKey);
    return found ? found.label : "GEN6";
  }

  function renderGen6SlotSummary() {
    const grid = $("gen6SlotSummaryGrid");
    if (!grid) return;
    const map = getGen6SlotMap();
    const c = D.calcGen6SlotCounts(map);
    const registeredRackIds = new Set(map.racks.map((rack) => String(rack.id || "").trim().toUpperCase()));
    const registeredPositions = new Set(map.positions.map((position) => String(position).trim().toUpperCase()));
    const hqMonitoringUnits = new Set();
    getHqAwsMonitoringRows().forEach((row) => {
      const monitoringBy = String(row.monitoringBy || "").trim().toLowerCase();
      const status = String(row.status || "").trim().toLowerCase();
      const location = String(row.location || "").trim().toUpperCase();
      const position = String(row.unit || "").trim().toUpperCase();
      if (
        monitoringBy === "under hq monitoring" &&
        status === "ongoing" &&
        registeredRackIds.has(location) &&
        registeredPositions.has(position)
      ) {
        hqMonitoringUnits.add(`${location}::${position}`);
      }
    });
    const titleEl = $("gen6SlotMapTitle");
    if (titleEl) {
      titleEl.textContent = `GEN6 Rack Slot Map (${c.total} Slots)`;
    }
    grid.innerHTML = `
      <div class="gen6-slot-kpi">
        <div class="gen6-slot-kpi-top"><span>Total Slot</span></div>
        <div class="gen6-slot-kpi-val">${c.total}</div>
        <div class="gen6-slot-kpi-sub">${map.racks.length} Racks × ${map.positions.length} Positions</div>
      </div>
      <div class="gen6-slot-kpi is-usable">
        <div class="gen6-slot-kpi-top"><span>Available Slot (Total − Damage)</span></div>
        <div class="gen6-slot-kpi-val" style="color:var(--success)">${c.usableSlots}</div>
        <div class="gen6-slot-kpi-sub">${c.total} − ${c.deductedTotal} (Pin ${c.damage_pin} + Rail ${c.damage_rail} + 100% Fail ${c.failure_no_damage})</div>
      </div>
      <div class="gen6-slot-kpi">
        <div class="gen6-slot-kpi-top"><span class="gen6-slot-dot dot-gen6"></span><span>GEN6 (Good Slot)</span></div>
        <div class="gen6-slot-kpi-val">${c.gen6}</div>
        <div class="gen6-slot-kpi-sub">Good / Ready Slots</div>
      </div>
      <div class="gen6-slot-kpi">
        <div class="gen6-slot-kpi-top"><span class="gen6-slot-dot dot-under_hq"></span><span>Under HQ</span></div>
        <div class="gen6-slot-kpi-val">${c.under_hq}</div>
        <div class="gen6-slot-kpi-sub">Light Blue</div>
      </div>
      <div class="gen6-slot-kpi">
        <div class="gen6-slot-kpi-top"><span class="gen6-slot-dot dot-under_hq"></span><span>Under HQ Monitoring Units</span></div>
        <div class="gen6-slot-kpi-val">${D.formatNumber(hqMonitoringUnits.size, 0)}</div>
        <div class="gen6-slot-kpi-sub">Ongoing · registered rack/U-position pairs</div>
      </div>
      <div class="gen6-slot-kpi">
        <div class="gen6-slot-kpi-top"><span class="gen6-slot-dot dot-damage_pin"></span><span>Damage Pin</span></div>
        <div class="gen6-slot-kpi-val" style="color:var(--danger)">${c.damage_pin}</div>
        <div class="gen6-slot-kpi-sub">Deducted from ${c.total}</div>
      </div>
      <div class="gen6-slot-kpi">
        <div class="gen6-slot-kpi-top"><span class="gen6-slot-dot dot-damage_rail"></span><span>Damage Rail</span></div>
        <div class="gen6-slot-kpi-val" style="color:var(--danger)">${c.damage_rail}</div>
        <div class="gen6-slot-kpi-sub">Deducted from ${c.total}</div>
      </div>
      <div class="gen6-slot-kpi">
        <div class="gen6-slot-kpi-top"><span class="gen6-slot-dot dot-failure_no_damage"></span><span>100% failure NO DAMAGE</span></div>
        <div class="gen6-slot-kpi-val" style="color:var(--warning)">${c.failure_no_damage}</div>
        <div class="gen6-slot-kpi-sub">Deducted from ${c.total}</div>
      </div>
    `;
  }

  function renderGen6SlotMap() {
    const thead = $("gen6SlotMapHead");
    const tbody = $("gen6SlotMapBody");
    if (!thead || !tbody) return;
    const map = getGen6SlotMap();

    renderGen6SlotSummary();

    const rackHdrs = map.racks
      .map(
        (r, idx) => `
          <th class="gen6-slot-rack-hdr">
            <div class="gen6-slot-rk-top">
              <input type="text" class="gen6-slot-rk-input" data-slot-rk-idx="${idx}"
                     value="${D.escapeHtml(r.id)}"
                     title="Click to edit Rack Name (${D.escapeHtml(r.id)})"
                     aria-label="Rack Name ${D.escapeHtml(r.id)}" />
              <button type="button" class="gen6-slot-rk-del" data-slot-rk-del="${idx}"
                      title="Delete ${D.escapeHtml(r.id)}"
                      aria-label="Delete ${D.escapeHtml(r.id)}">×</button>
            </div>
          </th>
        `
      )
      .join("");
    const snHdrs = map.racks
      .map(
        (r, idx) => `
          <th class="gen6-slot-sn-hdr">
            <input type="text" class="gen6-slot-sn-input" data-slot-sn-idx="${idx}"
                   value="${D.escapeHtml(r.serial || "")}"
                   aria-label="${D.escapeHtml(r.id)} Serial Number" />
          </th>
        `
      )
      .join("");

    thead.innerHTML = `
      <tr>
        <th rowspan="2" class="gen6-slot-pos-hdr">Position</th>
        ${rackHdrs}
      </tr>
      <tr>
        ${snHdrs}
      </tr>
    `;

    const buildOptionsHtml = (selectedKey) =>
      D.GEN6_SLOT_STATUSES.map(
        (s) =>
          `<option value="${D.escapeHtml(s.key)}"${s.key === selectedKey ? " selected" : ""}>${D.escapeHtml(s.label)}</option>`
      ).join("");

    const gapCells = map.racks.map(() => "<td></td>").join("");
    const bodyRows = [];

    map.positions.forEach((pos, pIdx) => {
      const cellsHtml = map.racks
        .map((r) => {
          const st = (map.slots[r.id] && map.slots[r.id][pos]) || "gen6";
          const stLabel = getGen6SlotStatusLabel(st);
          return `
            <td class="gen6-slot-cell" data-slot-status="${D.escapeHtml(st)}">
              <select class="gen6-slot-select"
                      data-slot-rack="${D.escapeHtml(r.id)}"
                      data-slot-pos="${D.escapeHtml(pos)}"
                      title="${D.escapeHtml(r.id)} · ${D.escapeHtml(pos)} — ${D.escapeHtml(stLabel)}"
                      aria-label="${D.escapeHtml(r.id)} ${D.escapeHtml(pos)} status">
                ${buildOptionsHtml(st)}
              </select>
            </td>
          `;
        })
        .join("");

      bodyRows.push(`
        <tr>
          <td class="gen6-slot-pos-cell">${D.escapeHtml(pos)}</td>
          ${cellsHtml}
        </tr>
      `);

      // Visual block separator after every 4 U-positions (35U, 28U, 21U, 14U)
      if ((pIdx + 1) % 4 === 0 && pIdx < map.positions.length - 1) {
        bodyRows.push(`
          <tr class="gen6-slot-gap-row" aria-hidden="true">
            <td class="gen6-slot-pos-cell"></td>
            ${gapCells}
          </tr>
        `);
      }
    });

    tbody.innerHTML = bodyRows.join("");
  }

  function copyGen6SlotMapToClipboard() {
    const map = getGen6SlotMap();
    const c = D.calcGen6SlotCounts(map);
    const lines = [
      ["GEN6 Rack Slot Map Summary (400 Slots)"].join("\t"),
      ["Total Slot", c.total, "Available Slot (Total - Pin - Rail - 100% Fail)", c.usableSlots].join("\t"),
      ["GEN6 (Good Slot)", c.gen6, "Under HQ", c.under_hq].join("\t"),
      ["Damage Pin", c.damage_pin, "Damage Rail", c.damage_rail, "100% failure NO DAMAGE", c.failure_no_damage].join("\t"),
      "",
      ["Position", ...map.racks.map((r) => r.id)].join("\t"),
      ["Serial No.", ...map.racks.map((r) => r.serial || "")].join("\t"),
    ];
    map.positions.forEach((pos) => {
      const rowVals = map.racks.map((r) =>
        getGen6SlotStatusLabel((map.slots[r.id] && map.slots[r.id][pos]) || "gen6")
      );
      lines.push([pos, ...rowVals].join("\t"));
    });
    const tsv = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(tsv)
        .then(() => showToast("Copied GEN6 400-Slot Map & summary counts.", "success"))
        .catch(() => fallbackCopyText(tsv));
    } else {
      fallbackCopyText(tsv);
    }
  }

  function exportGen6SlotMapCsv() {
    const map = getGen6SlotMap();
    const c = D.calcGen6SlotCounts(map);
    const headers = ["Position", ...map.racks.map((r) => r.id)];
    const rows = [
      ["Serial No.", ...map.racks.map((r) => r.serial || "")],
      ...map.positions.map((pos) => [
        pos,
        ...map.racks.map((r) =>
          getGen6SlotStatusLabel((map.slots[r.id] && map.slots[r.id][pos]) || "gen6")
        ),
      ]),
      [],
      ["SUMMARY", "COUNT"],
      ["Total Slot", c.total],
      ["Available Slot (400 - Damage Pin - Damage Rail - 100% failure NO DAMAGE)", c.usableSlots],
      ["GEN6 (Good Slot)", c.gen6],
      ["Under HQ", c.under_hq],
      ["Damage Pin", c.damage_pin],
      ["Damage Rail", c.damage_rail],
      ["100% failure NO DAMAGE", c.failure_no_damage],
    ];
    D.exportToCsv(`gen6-slot-map-${D.getTodayIso()}.csv`, headers, rows);
    showToast("Exported GEN6 400-Slot Map to CSV.", "success");
  }

  function renderTestingStatusBadge(report) {
    const t = D.calcTestingStatusTotals(report, ui.dailyAwsShift);
    const badge = $("testingStatusTotalsBadge");
    if (!badge) return;
    badge.textContent = `Testing: ${D.formatNumber(t.currentTesting, 0)} · Retest: ${D.formatNumber(t.pendingRetest, 0)} · POT/WT: ${D.formatNumber(t.pendingPotWt, 0)} · RN/Failed: ${D.formatNumber(t.rnFailedBlade, 0)}`;
  }

  function renderTestingStatusRowHtml(sectionKey, row) {
    const valStr = (v) =>
      v === "" || v === null || v === undefined ? "" : String(v);
    return `
      <tr data-ts-section="${D.escapeHtml(sectionKey)}" data-ts-row-id="${D.escapeHtml(row.id)}">
        <td class="sheet-label-cell">
          <input type="text" class="sheet-cell-input" data-ts-field="name"
                 value="${D.escapeHtml(row.name)}" aria-label="Item name" />
        </td>
        <td class="sheet-num-cell">
          <input type="number" class="sheet-cell-input is-num" data-ts-field="capacity" step="any" min="0"
                 value="${D.escapeHtml(valStr(row.capacity))}" aria-label="${D.escapeHtml(row.name)} Capacity" />
        </td>
        <td class="sheet-num-cell">
          <input type="number" class="sheet-cell-input is-num" data-ts-field="currentTesting" step="any" min="0"
                 value="${D.escapeHtml(valStr(row.currentTesting))}" aria-label="${D.escapeHtml(row.name)} Current Testing" />
        </td>
        <td class="sheet-num-cell">
          <input type="number" class="sheet-cell-input is-num" data-ts-field="pendingRetest" step="any" min="0"
                 value="${D.escapeHtml(valStr(row.pendingRetest))}" aria-label="${D.escapeHtml(row.name)} Pending Retest" />
        </td>
        <td class="sheet-num-cell">
          <input type="number" class="sheet-cell-input is-num" data-ts-field="pendingPotWt" step="any" min="0"
                 value="${D.escapeHtml(valStr(row.pendingPotWt))}" aria-label="${D.escapeHtml(row.name)} Pending POT or WT" />
        </td>
        <td class="sheet-num-cell">
          <input type="number" class="sheet-cell-input is-num" data-ts-field="rnFailedBlade" step="any" min="0"
                 value="${D.escapeHtml(valStr(row.rnFailedBlade))}" aria-label="${D.escapeHtml(row.name)} RN or Failed blade" />
        </td>
        <td class="col-row-act actions-col">
          <button type="button" class="sheet-del-btn" data-del-ts-row="${D.escapeHtml(row.id)}" data-del-ts-section="${D.escapeHtml(sectionKey)}" title="Delete row" aria-label="Delete ${D.escapeHtml(row.name)}">×</button>
        </td>
      </tr>
    `;
  }

  function renderTestingStatusSheet(report) {
    const ts = D.ensureDailyAwsTestingStatus(report, ui.dailyAwsShift);
    renderTestingStatusBadge(report);

    const blankRowHtml = `
      <tr class="sheet-blank-row" aria-hidden="true">
        <td></td><td></td><td></td><td></td><td></td><td></td>
        <td class="col-row-act actions-col"></td>
      </tr>
    `;
    const nonTetonHeaderHtml = `
      <tr class="sheet-section-row">
        <td class="section-title-cell">Non-TETON</td>
        <td></td><td></td><td></td><td></td><td></td>
        <td class="col-row-act actions-col"></td>
      </tr>
    `;

    const tetonHtml = ts.tetonRows
      .map((row) => renderTestingStatusRowHtml("tetonRows", row))
      .join("");
    const nonTetonHtml = ts.nonTetonRows
      .map((row) => renderTestingStatusRowHtml("nonTetonRows", row))
      .join("");

    const tbody = $("testingStatusSheetBody");
    tbody.innerHTML =
      tetonHtml + blankRowHtml + nonTetonHeaderHtml + nonTetonHtml + blankRowHtml;

    tbody.querySelectorAll("input.sheet-cell-input").forEach((input) => {
      input.addEventListener("input", () => {
        const tr = input.closest("tr");
        const sectionKey = tr.dataset.tsSection;
        const rowId = tr.dataset.tsRowId;
        const field = input.dataset.tsField;
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeTs = D.ensureDailyAwsTestingStatus(activeReport, ui.dailyAwsShift);
        const row = activeTs[sectionKey] && activeTs[sectionKey].find((r) => r.id === rowId);
        if (!row) return;

        if (field === "name") {
          row.name = input.value;
        } else {
          row[field] = input.value === "" ? "" : Number(input.value);
        }
        D.saveState(state);
        renderTestingStatusBadge(activeReport);
      });
    });

    tbody.querySelectorAll("[data-del-ts-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sectionKey = btn.dataset.delTsSection;
        const rowId = btn.dataset.delTsRow;
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeTs = D.ensureDailyAwsTestingStatus(activeReport, ui.dailyAwsShift);
        const target = activeTs[sectionKey].find((r) => r.id === rowId);
        if (!target) return;
        const curMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
        if (!window.confirm(`Remove "${target.name}" from Testing & Pending Status (${curMeta.label})?`)) return;
        activeTs[sectionKey] = activeTs[sectionKey].filter((r) => r.id !== rowId);
        D.saveState(state);
        renderTestingStatusSheet(activeReport);
        showToast(`Removed "${target.name}".`, "danger");
      });
    });
  }

  function addTestingStatusRowFromForm(e) {
    e.preventDefault();
    const sectionKey = $("tsAddSection").value;
    const name = $("tsAddName").value.trim();
    const cap = $("tsAddCapacity").value === "" ? "" : Number($("tsAddCapacity").value);
    const testing = $("tsAddTesting").value === "" ? "" : Number($("tsAddTesting").value);

    if (!name) {
      showToast("Please enter an item name.", "danger");
      $("tsAddName").focus();
      return;
    }

    const report = getDailyAwsReport(ui.dailyAwsDate, true);
    const ts = D.ensureDailyAwsTestingStatus(report, ui.dailyAwsShift);
    ts[sectionKey].push({
      id: D.generateId("ts"),
      name,
      capacity: cap,
      currentTesting: testing,
      pendingRetest: "",
      pendingPotWt: "",
      rnFailedBlade: "",
    });
    D.saveState(state);

    $("tsAddName").value = "";
    $("tsAddCapacity").value = "";
    $("tsAddTesting").value = "";
    renderTestingStatusSheet(report);
    showToast(`Added "${name}" to Testing & Pending Status.`, "success");
  }

  function copyTestingStatusToClipboard() {
    const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const ts = D.ensureDailyAwsTestingStatus(report, ui.dailyAwsShift);
    const lines = [
      [`Testing & Pending Status — ${D.formatDateDisplay(ui.dailyAwsDate)} | ${shiftMeta.label} (${shiftMeta.timeRange})`].join("\t"),
      ["TETON3PDS", "Capacity", "Current Testing", "Pending Retest", "Pending POT / WT", "RN / Failed blade"].join("\t"),
    ];
    const fmtRow = (r) =>
      [r.name, r.capacity ?? "", r.currentTesting ?? "", r.pendingRetest ?? "", r.pendingPotWt ?? "", r.rnFailedBlade ?? ""].join("\t");
    ts.tetonRows.forEach((r) => lines.push(fmtRow(r)));
    lines.push(["", "", "", "", "", ""].join("\t"));
    lines.push(["Non-TETON", "", "", "", "", ""].join("\t"));
    ts.nonTetonRows.forEach((r) => lines.push(fmtRow(r)));

    const tsv = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(tsv)
        .then(() => showToast(`Copied Testing & Pending Status (${shiftMeta.shortLabel}).`, "success"))
        .catch(() => fallbackCopyText(tsv));
    } else {
      fallbackCopyText(tsv);
    }
  }

  function exportTestingStatusCsv() {
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const headers = [
      "Shift",
      "TETON3PDS",
      "Capacity",
      "Current Testing",
      "Pending Retest",
      "Pending POT / WT",
      "RN / Failed blade",
    ];
    const rows = [];
    ["day", "night"].forEach((sKey, sIdx) => {
      const meta = D.getDailyAwsShiftMeta(sKey);
      const shiftTag = `${meta.label} (${meta.timeRange})`;
      const ts = D.ensureDailyAwsTestingStatus(report, sKey);
      const t = D.calcTestingStatusTotals(report, sKey);
      if (sIdx > 0) rows.push(["", "", "", "", "", "", ""]);
      const pushRow = (r) =>
        rows.push([
          shiftTag,
          r.name,
          r.capacity ?? "",
          r.currentTesting ?? "",
          r.pendingRetest ?? "",
          r.pendingPotWt ?? "",
          r.rnFailedBlade ?? "",
        ]);
      ts.tetonRows.forEach(pushRow);
      rows.push([shiftTag, "Non-TETON", "", "", "", "", ""]);
      ts.nonTetonRows.forEach(pushRow);
      rows.push([shiftTag, "TOTAL", t.capacity, t.currentTesting, t.pendingRetest, t.pendingPotWt, t.rnFailedBlade]);
    });

    D.exportToCsv(`testing-pending-status-${ui.dailyAwsDate}.csv`, headers, rows);
    showToast(`Exported Testing & Pending Status (Day & Night, ${ui.dailyAwsDate}) to CSV.`, "success");
  }

  function renderGen6Totals(report) {
    const g6 = D.ensureDailyAwsGen6(report);
    const shiftKey = ui.gen6Shift === "night" ? "night" : "day";
    const shiftMeta = D.getDailyAwsShiftMeta(shiftKey);
    const shiftObj = g6[shiftKey];
    const totals = D.calcGen6Totals(report);
    const activeTotal = shiftKey === "night" ? totals.nightTotal : totals.dayTotal;

    $("gen6ShiftTotalCell").textContent = D.formatNumber(activeTotal, 1);
    $("gen6ShiftMetaCell").textContent = `${shiftMeta.label} (${shiftMeta.shortTime}) · Group ${shiftObj.team || "A"}`;
    $("gen6GrandTotalCell").textContent = D.formatNumber(totals.grandTotal, 1);
    $("gen6GrandMetaCell").textContent = `Day 8AM-8PM (${g6.day.team || "A"}): ${D.formatNumber(totals.dayTotal, 1)} · Night 8PM-8AM (${g6.night.team || "B"}): ${D.formatNumber(totals.nightTotal, 1)}`;
  }

  function renderGen6Report(report) {
    const g6 = D.ensureDailyAwsGen6(report);
    const shiftKey = ui.gen6Shift === "night" ? "night" : "day";
    const shiftObj = g6[shiftKey];

    $("gen6DateHeader").textContent = `DATE: ${D.formatDateDisplay(ui.dailyAwsDate)}`;
    $("gen6ShiftSelect").value = shiftKey;
    $("gen6TeamSelect").value = shiftObj.team || "A";
    $("gen6PartNoInput").value =
      shiftObj.partNo || "B91.11X01.001N / B91.11X01.001P";

    const tbody = $("gen6SheetBody");
    tbody.innerHTML = shiftObj.hours
      .map((row, idx) => {
        const val =
          row.value === "" || row.value === null || row.value === undefined
            ? ""
            : String(row.value);
        return `
          <tr data-gen6-idx="${idx}">
            <td class="gen6-hour-cell">${D.escapeHtml(row.hour)}</td>
            <td class="gen6-yellow-cell">
              <input type="number" step="any" min="0" class="sheet-cell-input"
                     data-gen6-field="value" value="${D.escapeHtml(val)}"
                     aria-label="${D.escapeHtml(row.hour)} Gen 6 count" />
            </td>
            <td class="gen6-remarks-cell">
              <input type="text" class="sheet-cell-input"
                     data-gen6-field="remarks" value="${D.escapeHtml(row.remarks || "")}"
                     aria-label="${D.escapeHtml(row.hour)} Remarks or Movement" />
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("input.sheet-cell-input").forEach((input) => {
      input.addEventListener("input", () => {
        const tr = input.closest("tr");
        const idx = Number(tr.dataset.gen6Idx);
        const field = input.dataset.gen6Field;
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeG6 = D.ensureDailyAwsGen6(activeReport);
        const activeShift = activeG6[ui.gen6Shift === "night" ? "night" : "day"];
        if (!activeShift || !activeShift.hours[idx]) return;

        if (field === "value") {
          activeShift.hours[idx].value =
            input.value === "" ? "" : Number(input.value);
        } else {
          activeShift.hours[idx].remarks = input.value;
        }
        D.saveState(state);
        renderGen6Totals(activeReport);
      });
    });

    renderGen6Totals(report);
  }

  function copyGen6ToClipboard() {
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const g6 = D.ensureDailyAwsGen6(report);
    const shiftKey = ui.gen6Shift === "night" ? "night" : "day";
    const shiftObj = g6[shiftKey];
    const totals = D.calcGen6Totals(report);
    const shiftMeta = D.getDailyAwsShiftMeta(shiftKey);
    const shiftLabel = `${shiftMeta.label} (${shiftMeta.shortTime})`;
    const activeTotal = shiftKey === "night" ? totals.nightTotal : totals.dayTotal;

    const lines = [
      [`DATE: ${D.formatDateDisplay(ui.dailyAwsDate)}`, "Gen 6", ""].join("\t"),
      [`${shiftLabel} : ${shiftObj.team || "A"}`, "GEN6", "FAILURE ENCOUNTER / ISSUE"].join("\t"),
      ["HOUR", shiftObj.partNo || "B91.11X01.001N / B91.11X01.001P", "Remarks / Movement"].join("\t"),
    ];
    shiftObj.hours.forEach((h) => {
      lines.push([h.hour, h.value === "" ? "" : h.value, h.remarks || ""].join("\t"));
    });
    lines.push(["TOTAL", activeTotal, `${shiftLabel} · Group ${shiftObj.team || "A"}`].join("\t"));
    lines.push(["GRAND TOTAL", totals.grandTotal, `Day 8AM-8PM (${g6.day.team}): ${totals.dayTotal} | Night 8PM-8AM (${g6.night.team}): ${totals.nightTotal}`].join("\t"));

    const tsv = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(tsv)
        .then(() => showToast("Copied Gen 6 Hourly Shift table.", "success"))
        .catch(() => fallbackCopyText(tsv));
    } else {
      fallbackCopyText(tsv);
    }
  }

  function exportGen6Csv() {
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const g6 = D.ensureDailyAwsGen6(report);
    const totals = D.calcGen6Totals(report);
    const headers = ["Date", "Shift", "Group", "Part No", "Hour", "GEN6", "Remarks / Movement"];
    const rows = [];

    [
      { key: "day", label: "DAY SHIFT (8:00 AM – 8:00 PM)", total: totals.dayTotal },
      { key: "night", label: "NIGHT SHIFT (8:00 PM – 8:00 AM)", total: totals.nightTotal },
    ].forEach((s) => {
      const obj = g6[s.key];
      obj.hours.forEach((h) => {
        rows.push([
          ui.dailyAwsDate,
          s.label,
          obj.team || "A",
          obj.partNo || "",
          h.hour,
          h.value === "" ? "" : h.value,
          h.remarks || "",
        ]);
      });
      rows.push([ui.dailyAwsDate, s.label, obj.team || "A", "", "TOTAL", s.total, ""]);
    });
    rows.push([ui.dailyAwsDate, "ALL SHIFTS", "", "", "GRAND TOTAL", totals.grandTotal, ""]);

    D.exportToCsv(`gen6-shift-report-${ui.dailyAwsDate}.csv`, headers, rows);
    showToast(`Exported Gen 6 Shift Report (${ui.dailyAwsDate}) to CSV.`, "success");
  }

  function addDailyAwsRowFromForm(e) {
    e.preventDefault();
    const sectionKey = $("dailyAwsAddSection").value;
    const name = $("dailyAwsAddName").value.trim();
    const cap = Number($("dailyAwsAddCapacity").value) || 0;
    const plan = Number($("dailyAwsAddPlan").value) || 0;

    if (!name) {
      showToast("Please enter an item name.", "danger");
      $("dailyAwsAddName").focus();
      return;
    }

    const report = getDailyAwsReport(ui.dailyAwsDate, true);
    const shiftRec = D.getDailyAwsShiftRecord(report, ui.dailyAwsShift);
    const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
    shiftRec[sectionKey].push({
      id: D.generateId("daws"),
      name,
      capacity: cap,
      plan,
      actual: "",
    });
    D.saveState(state);

    $("dailyAwsAddName").value = "";
    $("dailyAwsAddCapacity").value = "";
    $("dailyAwsAddPlan").value = "";
    renderDailyAwsView();
    showToast(`Added "${name}" to Daily Report AWS (${shiftMeta.shortLabel}).`, "success");
  }

  function copyDailyAwsTableToClipboard() {
    const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const shiftRec = D.getDailyAwsShiftRecord(report, ui.dailyAwsShift);
    const lines = [
      [`Daily Report AWS — ${D.formatDateDisplay(ui.dailyAwsDate)} | ${shiftMeta.label} (${shiftMeta.timeRange})`].join("\t"),
      ["TETON3PDS", "Capacity", "Plan", "Actual", "GAP", "Percentage"].join("\t"),
    ];
    shiftRec.tetonRows.forEach((r) => {
      const m = D.calcDailyAwsRowMetrics(r, 0);
      lines.push(
        [r.name, r.capacity, r.plan, r.actual === "" ? "" : r.actual, m.gap, m.pctDisplay].join("\t")
      );
    });
    lines.push(["", "", "", "", "", ""].join("\t"));
    lines.push(["Non-TETON", "", "", "", "", ""].join("\t"));
    shiftRec.nonTetonRows.forEach((r) => {
      const m = D.calcDailyAwsRowMetrics(r, 1);
      lines.push(
        [r.name, r.capacity, r.plan, r.actual === "" ? "" : r.actual, m.gap, m.pctDisplay].join("\t")
      );
    });

    const tsv = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(tsv)
        .then(() => showToast(`Copied Daily Report AWS (${shiftMeta.shortLabel} · ${shiftMeta.shortTime}).`, "success"))
        .catch(() => fallbackCopyText(tsv));
    } else {
      fallbackCopyText(tsv);
    }
  }

  function fallbackCopyText(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("Copied Daily Report AWS table.", "success");
    } catch {
      showToast("Copy failed — use Export CSV instead.", "danger");
    }
    ta.remove();
  }

  function exportDailyAwsCsv() {
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const headers = ["Shift", "TETON3PDS", "Capacity", "Plan", "Actual", "GAP", "Percentage"];
    const rows = [];

    ["day", "night"].forEach((sKey, sIdx) => {
      const meta = D.getDailyAwsShiftMeta(sKey);
      const shiftTag = `${meta.label} (${meta.timeRange})`;
      const shiftRec = D.getDailyAwsShiftRecord(report, sKey);
      const t = D.calcDailyAwsTotals(report, sKey);

      if (sIdx > 0) rows.push(["", "", "", "", "", "", ""]);
      shiftRec.tetonRows.forEach((r) => {
        const m = D.calcDailyAwsRowMetrics(r, 0);
        rows.push([shiftTag, r.name, r.capacity, r.plan, r.actual === "" ? "" : r.actual, m.gap, m.pctDisplay]);
      });
      rows.push([shiftTag, "Non-TETON", "", "", "", "", ""]);
      shiftRec.nonTetonRows.forEach((r) => {
        const m = D.calcDailyAwsRowMetrics(r, 1);
        rows.push([shiftTag, r.name, r.capacity, r.plan, r.actual === "" ? "" : r.actual, m.gap, m.pctDisplay]);
      });
      rows.push([shiftTag, "TOTAL", t.capacity, t.plan, t.actual, t.gap, `${t.pct.toFixed(1)}%`]);
    });

    D.exportToCsv(`daily-report-aws-${ui.dailyAwsDate}.csv`, headers, rows);
    showToast(`Exported Daily Report AWS (Day & Night, ${ui.dailyAwsDate}) to CSV.`, "success");
  }

  /* ==================== RENDER PIPELINE & EVENT BINDING ==================== */

  /* ==================== VIEW 7 & 8: TETON3PDS L11 & NON TETON RACKS ==================== */

  const RACK_GROUPS = [
    { key: "Bay 1", label: "Test Bay 1", shortLabel: "Bay 1", tone: "bay", alwaysShow: false },
    { key: "Bay 2", label: "Test Bay 2", shortLabel: "Bay 2", tone: "bay", alwaysShow: false },
    { key: "Bay 3", label: "Test Bay 3", shortLabel: "Bay 3", tone: "bay", alwaysShow: false },
    { key: "Bay 4", label: "Test Bay 4", shortLabel: "Bay 4", tone: "bay", alwaysShow: false },
    { key: "Bay 5", label: "Test Bay 5", shortLabel: "Bay 5", tone: "bay", alwaysShow: false },
    { key: "Bay 6", label: "Test Bay 6", shortLabel: "Bay 6", tone: "bay", alwaysShow: true },
    { key: "Bay 7", label: "Test Bay 7", shortLabel: "Bay 7", tone: "bay", alwaysShow: true },
    { key: "Bay 8", label: "Test Bay 8", shortLabel: "Bay 8", tone: "bay", alwaysShow: true },
    { key: "Bay 9", label: "Test Bay 9", shortLabel: "Bay 9", tone: "bay", alwaysShow: true },
    { key: "Bay 10", label: "Test Bay 10", shortLabel: "Bay 10", tone: "bay", alwaysShow: true },
    { key: "Bay 11", label: "Test Bay 11", shortLabel: "Bay 11", tone: "bay", alwaysShow: true },
    { key: "Pending WT", label: "Pending WT Rack (Not Yet Testing)", shortLabel: "Pending WT", tone: "pending", alwaysShow: true },
  ];

  function normalizeRackGroupKey(rawBay) {
    const clean = String(rawBay || "").trim();
    if (!clean) return "other";
    const lower = clean.toLowerCase();
    if (lower.includes("pending") && lower.includes("wt")) return "Pending WT";
    const bayMatch = lower.match(/^(?:test\s*)?bay\s*(1[01]|[1-9])$/);
    if (bayMatch) return `Bay ${bayMatch[1]}`;
    return "other";
  }

  function getRackGroupMeta(groupKey) {
    const found = RACK_GROUPS.find((g) => g.key === groupKey);
    if (found) return found;
    return { key: "other", label: "Other / Unassigned", shortLabel: "Other", tone: "other" };
  }

  const RACK_CONFIGS = {
    teton3: {
      stateKey: "teton3pdsRacks",
      title: "Teton3pds Racks",
      csvPrefix: "teton3pds-l11-racks",
      hasProjectCol: false,
      bayFilterId: "teton3BayFilter",
      projectFilterId: null,
      searchInputId: "teton3SearchInput",
      tbodyId: "teton3RacksBody",
      badgeId: "teton3ActiveBadge",
      navBadgeId: "navTeton3RackCount",
      createRow: () => D.createEmptyTeton3RackRow(),
      createDefaults: () => D.createDefaultTeton3Racks(),
    },
    nonteton: {
      stateKey: "nonTetonRacks",
      title: "Non Teton Racks",
      csvPrefix: "non-teton-racks",
      hasProjectCol: true,
      bayFilterId: "nonTetonBayFilter",
      projectFilterId: "nonTetonProjectFilter",
      searchInputId: "nonTetonSearchInput",
      tbodyId: "nonTetonRacksBody",
      badgeId: "nonTetonActiveBadge",
      navBadgeId: "navNonTetonRackCount",
      createRow: () => D.createEmptyNonTetonRackRow(),
      createDefaults: () => D.createDefaultNonTetonRacks(),
    },
  };

  function getRacksList(rackType) {
    const cfg = RACK_CONFIGS[rackType] || RACK_CONFIGS.teton3;
    if (!Array.isArray(state[cfg.stateKey]) || state[cfg.stateKey].length === 0) {
      state[cfg.stateKey] = cfg.createDefaults();
    }
    return state[cfg.stateKey];
  }

  function isRackRowFilled(row) {
    if (!row) return false;
    return Boolean(
      String(row.testBay || "").trim() ||
        String(row.projectName || "").trim() ||
        String(row.rackLocation || "").trim() ||
        String(row.rackSerialNo || "").trim() ||
        String(row.rackPartNo || "").trim() ||
        String(row.rackStage || "").trim() ||
        String(row.remarks || "").trim()
    );
  }

  function countActiveRacks(rackType) {
    return getRacksList(rackType).filter(isRackRowFilled).length;
  }

  function updateRackBadges(rackType) {
    const cfg = RACK_CONFIGS[rackType] || RACK_CONFIGS.teton3;
    const rows = getRacksList(rackType);
    const active = rows.filter(isRackRowFilled).length;
    const badge = $(cfg.badgeId);
    if (badge) {
      badge.textContent = `${active} Active Rack${active === 1 ? "" : "s"} · ${rows.length} Rows`;
    }
    const navBadge = $(cfg.navBadgeId);
    if (navBadge) {
      navBadge.textContent = String(active);
    }
  }

  function autoResizeRemarksTextarea(el) {
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(Math.max(el.scrollHeight, 84), 280);
    el.style.height = `${nextHeight}px`;
  }

  function wireMultilineRemarksTextarea(el) {
    if (!el) return;
    el.addEventListener("input", () => autoResizeRemarksTextarea(el));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.shiftKey) {
        e.stopPropagation();
        requestAnimationFrame(() => autoResizeRemarksTextarea(el));
      }
    });
  }

  function formatTsvCell(val) {
    const str = String(val ?? "").replace(/\r\n?/g, "\n");
    if (/[\t\n"]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  const RACK_ROW_COLORS = [
    { key: "", label: "No color" },
    { key: "red", label: "Red" },
    { key: "orange", label: "Orange" },
    { key: "yellow", label: "Yellow" },
    { key: "green", label: "Green" },
    { key: "blue", label: "Blue" },
    { key: "purple", label: "Purple" },
  ];

  let activeRackColorPopover = null;
  let activeRackColorAnchor = null;

  function normalizeRackRowColor(val) {
    const key = String(val || "").trim().toLowerCase();
    return RACK_ROW_COLORS.some((c) => c.key === key) ? key : "";
  }

  function closeRackColorPopover() {
    if (activeRackColorPopover) {
      activeRackColorPopover.remove();
      activeRackColorPopover = null;
    }
    if (activeRackColorAnchor) {
      activeRackColorAnchor.setAttribute("aria-expanded", "false");
      activeRackColorAnchor = null;
    }
  }

  function openRackColorPopover(rackType, rowId, anchorBtn) {
    if (activeRackColorAnchor === anchorBtn) {
      closeRackColorPopover();
      return;
    }
    closeRackColorPopover();

    const rows = getRacksList(rackType);
    const target = rows.find((r) => r.id === rowId);
    if (!target) return;

    const currentColor = normalizeRackRowColor(target.rowColor);
    const pop = document.createElement("div");
    pop.className = "rack-color-popover";
    pop.setAttribute("role", "menu");
    pop.setAttribute("aria-label", "Choose row color");
    pop.innerHTML = RACK_ROW_COLORS.map((c) => {
      const swClass = c.key ? `swatch-${c.key}` : "swatch-none";
      const isActive = currentColor === c.key;
      return `
        <button type="button"
                class="rack-color-pop-btn ${isActive ? "active" : ""}"
                data-pick-rack-color="${D.escapeHtml(c.key)}"
                title="${D.escapeHtml(c.label)}"
                aria-label="${D.escapeHtml(c.label)}"
                role="menuitemradio"
                aria-checked="${isActive ? "true" : "false"}">
          <span class="rack-swatch ${swClass}" aria-hidden="true"></span>
        </button>
      `;
    }).join("");

    document.body.appendChild(pop);
    activeRackColorPopover = pop;
    activeRackColorAnchor = anchorBtn;
    anchorBtn.setAttribute("aria-expanded", "true");

    const rect = anchorBtn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    let left = rect.right - popRect.width;
    if (left < 8) left = 8;
    if (left + popRect.width > window.innerWidth - 8) {
      left = window.innerWidth - popRect.width - 8;
    }
    let top = rect.bottom + 6;
    if (top + popRect.height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - popRect.height - 6);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;

    pop.querySelectorAll("[data-pick-rack-color]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const nextColor = normalizeRackRowColor(btn.dataset.pickRackColor);
        target.rowColor = nextColor;
        D.saveState(state);
        closeRackColorPopover();
        renderRackTrackerView(rackType);
      });
    });
  }

  function setRackModalColorSelection(colorKey) {
    const clean = normalizeRackRowColor(colorKey);
    const hiddenInput = $("rackModalColor");
    if (hiddenInput) hiddenInput.value = clean;
    const picker = $("rackModalColorPicker");
    if (!picker) return;
    picker.querySelectorAll("[data-rack-modal-color]").forEach((btn) => {
      const isMatch = btn.dataset.rackModalColor === clean;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-checked", isMatch ? "true" : "false");
    });
  }

  function moveRackRow(rackType, rowId, direction, visibleIds) {
    closeRackColorPopover();
    const rows = getRacksList(rackType);
    const visIdx = visibleIds.indexOf(rowId);
    const targetVisIdx = visIdx + direction;
    if (visIdx < 0 || targetVisIdx < 0 || targetVisIdx >= visibleIds.length) return;

    const fromIdx = rows.findIndex((r) => r.id === rowId);
    const toIdx = rows.findIndex((r) => r.id === visibleIds[targetVisIdx]);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

    const tmp = rows[fromIdx];
    rows[fromIdx] = rows[toIdx];
    rows[toIdx] = tmp;

    D.saveState(state);
    renderRackTrackerView(rackType, rowId);
  }

  function openRackEntryModal(rackType, rowId, presetGroupKey) {
    closeRackColorPopover();
    const cfg = RACK_CONFIGS[rackType] || RACK_CONFIGS.teton3;
    const isTeton3 = rackType !== "nonteton";
    const rows = getRacksList(rackType);
    const existing = rowId ? rows.find((r) => r.id === rowId) : null;

    $("rackEntryForm").reset();
    $("rackModalType").value = rackType;
    $("rackModalRowId").value = existing ? existing.id : "";
    const projWrap = $("rackModalProjectWrap");
    if (projWrap) projWrap.hidden = !cfg.hasProjectCol;

    const stageSelect = $("rackModalStageSelect");
    const stageInput = $("rackModalStage");
    const stageHint = $("rackModalStageHint");
    const stageLabel = $("rackModalStageLabel");
    if (stageSelect) stageSelect.hidden = !isTeton3;
    if (stageInput) stageInput.hidden = isTeton3;
    if (stageHint) stageHint.hidden = !isTeton3;
    if (stageLabel) stageLabel.setAttribute("for", isTeton3 ? "rackModalStageSelect" : "rackModalStage");

    if (existing) {
      const idx = rows.indexOf(existing) + 1;
      $("rackEntryModalTitle").textContent = `Edit ${cfg.title} — Row #${idx}`;
      $("rackEntryModalSub").textContent = `Update rack details for ${cfg.title} (Row #${idx}).`;
      $("rackModalSubmitBtn").textContent = "Update Information";
      setSelectValuePreservingCustom($("rackModalBay"), existing.testBay || "");
      if (cfg.hasProjectCol) $("rackModalProject").value = existing.projectName || "";
      $("rackModalLocation").value = existing.rackLocation || "";
      $("rackModalSerial").value = existing.rackSerialNo || "";
      $("rackModalPart").value = existing.rackPartNo || "";
      if (isTeton3) {
        setSelectValuePreservingCustom(stageSelect, existing.rackStage || "");
      } else {
        stageInput.value = existing.rackStage || "";
      }
      $("rackModalRemarks").value = existing.remarks || "";
      const isNsExisting = isTeton3 && String(existing.rackStage || "").trim().toUpperCase() === "NS";
      setRackModalColorSelection(existing.rowColor || (isNsExisting ? "green" : ""));
    } else {
      const targetGroup =
        presetGroupKey && presetGroupKey !== "all" && presetGroupKey !== "other" && presetGroupKey !== "unassigned"
          ? presetGroupKey
          : "";
      const groupTitle = targetGroup ? ` (${getRackGroupMeta(targetGroup).label})` : "";
      $("rackEntryModalTitle").textContent = `Add Information — ${cfg.title}${groupTitle}`;
      $("rackEntryModalSub").textContent = `Add new rack details to ${cfg.title} (grouped under Test Bay 6–11 or Pending WT).`;
      $("rackModalSubmitBtn").textContent = "Save Information";
      setSelectValuePreservingCustom($("rackModalBay"), targetGroup);
      if (isTeton3) {
        setSelectValuePreservingCustom(stageSelect, targetGroup === "Pending WT" ? "WT" : "");
      } else if (targetGroup === "Pending WT") {
        stageInput.value = "Pending WT";
      }
      setRackModalColorSelection("");
    }

    $("rackEntryModal").showModal();
    autoResizeRemarksTextarea($("rackModalRemarks"));
    if (!existing && $("rackModalBay").value) {
      if (cfg.hasProjectCol) $("rackModalProject").focus();
      else $("rackModalLocation").focus();
    } else {
      $("rackModalBay").focus();
    }
  }

  function saveRackEntryModal(e) {
    e.preventDefault();
    const rackType = $("rackModalType").value === "nonteton" ? "nonteton" : "teton3";
    const isTeton3 = rackType === "teton3";
    const rowId = $("rackModalRowId").value.trim();
    const cfg = RACK_CONFIGS[rackType];
    const rows = getRacksList(rackType);

    const stageVal = isTeton3
      ? ($("rackModalStageSelect") ? $("rackModalStageSelect").value.trim() : "")
      : $("rackModalStage").value.trim();
    let rowColorVal = normalizeRackRowColor($("rackModalColor") ? $("rackModalColor").value : "");
    if (isTeton3 && stageVal.toUpperCase() === "NS" && !rowColorVal) {
      rowColorVal = "green";
    }

    const payload = {
      testBay: $("rackModalBay").value.trim(),
      rackLocation: D.normalizeRackLocation($("rackModalLocation").value),
      rackSerialNo: $("rackModalSerial").value.trim(),
      rackPartNo: $("rackModalPart").value.trim(),
      rackStage: stageVal,
      remarks: $("rackModalRemarks").value.replace(/\r\n?/g, "\n").trim(),
      rowColor: rowColorVal,
    };
    if (cfg.hasProjectCol) {
      payload.projectName = $("rackModalProject").value.trim();
    }

    if (
      !payload.testBay &&
      !payload.projectName &&
      !payload.rackLocation &&
      !payload.rackSerialNo &&
      !payload.rackPartNo &&
      !payload.rackStage &&
      !payload.remarks &&
      !payload.rowColor
    ) {
      showToast("Please enter at least one field before saving.", "danger");
      return;
    }

    if (rowId) {
      const target = rows.find((r) => r.id === rowId);
      if (target) {
        Object.assign(target, payload);
        D.saveState(state);
        $("rackEntryModal").close();
        renderRackTrackerView(rackType);
        showToast(`Updated rack information in ${cfg.title}.`, "success");
        return;
      }
    }

    // Add mode: fill first blank row if available, otherwise append a new row
    const firstEmpty = rows.find((r) => !isRackRowFilled(r));
    if (firstEmpty) {
      Object.assign(firstEmpty, payload);
    } else {
      const newRow = cfg.createRow();
      Object.assign(newRow, payload);
      rows.push(newRow);
    }

    D.saveState(state);
    $("rackEntryModal").close();
    const addedGroupKey = normalizeRackGroupKey(payload.testBay);
    if (ui.collapsedRackGroups && ui.collapsedRackGroups[rackType]) {
      delete ui.collapsedRackGroups[rackType][addedGroupKey];
    }
    renderRackTrackerView(rackType);
    showToast(`Added rack information to ${cfg.title}.`, "success");
  }

  function buildGroupedRackSections(rows, cfg, opts) {
    const bayFilter = (opts && opts.bayFilter) || "all";
    const projFilter = (opts && opts.projFilter) || "all";
    const query = ((opts && opts.query) || "").trim().toLowerCase();

    const buckets = new Map();
    RACK_GROUPS.forEach((g) => buckets.set(g.key, []));
    buckets.set("other", []);

    rows.forEach((row) => {
      // Skip completely blank placeholder rows so unassigned group stays clean
      if (!isRackRowFilled(row) && !row.rowColor) return;

      const gKey = normalizeRackGroupKey(row.testBay);
      if (bayFilter === "unassigned") {
        if (gKey !== "other") return;
      } else if (bayFilter !== "all") {
        const filterNorm = normalizeRackGroupKey(bayFilter);
        if (filterNorm !== "other") {
          if (gKey !== filterNorm) return;
        } else if (String(row.testBay || "").trim() !== bayFilter) {
          return;
        }
      }

      if (cfg.hasProjectCol && projFilter !== "all" && row.projectName !== projFilter) {
        return;
      }
      if (query) {
        const hay = `${row.testBay} ${getRackGroupMeta(gKey).label} ${row.projectName || ""} ${row.rackLocation} ${row.rackSerialNo} ${row.rackPartNo} ${row.rackStage} ${row.remarks}`.toLowerCase();
        if (!hay.includes(query)) return;
      }

      (buckets.get(gKey) || buckets.get("other")).push(row);
    });

    const sections = [];
    const showAllPrimary = bayFilter === "all" && !query && (!cfg.hasProjectCol || projFilter === "all");

    RACK_GROUPS.forEach((g) => {
      const list = buckets.get(g.key) || [];
      if ((showAllPrimary && g.alwaysShow) || bayFilter === g.key || list.length > 0) {
        sections.push({ group: g, rows: list });
      }
    });

    const otherList = buckets.get("other") || [];
    if (otherList.length > 0 || bayFilter === "unassigned" || (bayFilter !== "all" && normalizeRackGroupKey(bayFilter) === "other")) {
      const otherLabel =
        bayFilter !== "all" && bayFilter !== "unassigned" && normalizeRackGroupKey(bayFilter) === "other"
          ? bayFilter
          : "Other / Unassigned";
      sections.push({
        group: { key: "other", label: otherLabel, shortLabel: "Other", tone: "other" },
        rows: otherList,
      });
    }

    return sections;
  }

  function renderRackTrackerView(rackType, highlightRowId) {
    closeRackColorPopover();
    const cfg = RACK_CONFIGS[rackType] || RACK_CONFIGS.teton3;
    const rows = getRacksList(rackType);
    const bayFilter = ($(cfg.bayFilterId) && $(cfg.bayFilterId).value) || "all";
    const projFilter =
      (cfg.projectFilterId && $(cfg.projectFilterId) && $(cfg.projectFilterId).value) || "all";
    const query = (($(cfg.searchInputId) && $(cfg.searchInputId).value) || "")
      .trim()
      .toLowerCase();

    updateRackBadges(rackType);

    const tbody = $(cfg.tbodyId);
    if (!tbody) return;

    const colSpan = cfg.hasProjectCol ? 9 : 8;
    const sections = buildGroupedRackSections(rows, cfg, { bayFilter, projFilter, query });
    const totalShown = sections.reduce((sum, s) => sum + s.rows.length, 0);

    if (!sections.length || (query && totalShown === 0)) {
      tbody.innerHTML = `
        <tr>
          <td colspan="${colSpan}" style="padding:18px;text-align:center;color:var(--text-muted)">
            No ${D.escapeHtml(cfg.title)} rows match the current filter. Clear your filter or click <strong>+ Add Information</strong>.
          </td>
        </tr>
      `;
      return;
    }

    const groupVisibleMap = new Map();
    const collapsedMap =
      (ui.collapsedRackGroups && ui.collapsedRackGroups[rackType]) || {};
    const htmlParts = [];

    sections.forEach(({ group, rows: groupRows }) => {
      const gVisibleIds = groupRows.map((r) => r.id);
      groupVisibleMap.set(group.key, gVisibleIds);

      const isCollapsed = !query && Boolean(collapsedMap[group.key]);
      const toneCls =
        (group.tone === "pending"
          ? " is-pending"
          : group.tone === "other"
          ? " is-other"
          : "") + (isCollapsed ? " is-collapsed" : "");
      const countText = `${groupRows.length} ${groupRows.length === 1 ? "rack" : "racks"}`;
      const chevronChar = isCollapsed ? "▸" : "▾";
      const toggleLabel = isCollapsed ? "+ Maximize" : "− Minimize";
      const toggleTitle = isCollapsed ? `Maximize ${group.label}` : `Minimize ${group.label}`;
      const addBtnHtml =
        group.key !== "other"
          ? `<button type="button" class="rack-group-add-btn" data-rack-group-add="${D.escapeHtml(group.key)}">+ Add to ${D.escapeHtml(group.shortLabel)}</button>`
          : "";

      htmlParts.push(`
        <tr class="rack-group-header-row${toneCls}">
          <td colspan="${colSpan}">
            <div class="rack-group-header-inner">
              <div class="rack-group-header-left">
                <button type="button"
                        class="rack-group-title-btn"
                        data-rack-group-toggle="${D.escapeHtml(group.key)}"
                        aria-expanded="${isCollapsed ? "false" : "true"}"
                        title="${D.escapeHtml(toggleTitle)}">
                  <span class="rack-group-chevron" aria-hidden="true">${chevronChar}</span>
                  <span class="rack-group-title">${D.escapeHtml(group.label)}</span>
                </button>
                <span class="rack-group-count">${D.escapeHtml(countText)}</span>
              </div>
              <div class="rack-group-header-actions">
                <button type="button"
                        class="rack-group-toggle-btn"
                        data-rack-group-toggle="${D.escapeHtml(group.key)}"
                        aria-expanded="${isCollapsed ? "false" : "true"}"
                        title="${D.escapeHtml(toggleTitle)}">${toggleLabel}</button>
                ${addBtnHtml}
              </div>
            </div>
          </td>
        </tr>
      `);

      if (isCollapsed) {
        return;
      }

      if (groupRows.length === 0) {
        if (bayFilter !== "all") {
          htmlParts.push(`
            <tr class="rack-group-empty-row">
              <td colspan="${colSpan}">No racks in ${D.escapeHtml(group.label)} yet. Click <strong>+ Add to ${D.escapeHtml(group.shortLabel)}</strong> to add one.</td>
            </tr>
          `);
        }
        return;
      }

      groupRows.forEach((row, visIdx) => {
        const num = visIdx + 1;
        const projCellHtml = cfg.hasProjectCol
          ? `<td class="teton3-display-cell teton3-bay-val">${D.escapeHtml(row.projectName || "")}</td>`
          : "";
        const isTeton3NsPass =
          rackType === "teton3" &&
          String(row.rackStage || "").trim().toUpperCase() === "NS";
        const rowColor = normalizeRackRowColor(row.rowColor) || (isTeton3NsPass ? "green" : "");
        const colorAttr = rowColor ? ` data-row-color="${D.escapeHtml(rowColor)}"` : "";
        const movedClass = highlightRowId && row.id === highlightRowId ? ' class="rack-row-moved"' : "";
        const swatchClass = rowColor ? `swatch-${rowColor}` : "swatch-none";
        const bayDisplayHtml =
          group.key === "Pending WT"
            ? `<span class="pill pill-warning" style="font-size:11px;padding:1px 7px" title="Pending WT Rack (Not Yet Testing)">Pending WT</span>`
            : D.escapeHtml(row.testBay || "");
        const stageCellHtml = isTeton3NsPass
          ? `<span class="pill pill-success" style="font-size:11.5px;padding:1px 8px" title="Pass Rack">NS · Pass</span>`
          : D.escapeHtml(row.rackStage || "");
        const isFirst = visIdx === 0;
        const isLast = visIdx === groupRows.length - 1;
        htmlParts.push(`
          <tr data-rack-id="${D.escapeHtml(row.id)}" data-rack-group="${D.escapeHtml(group.key)}"${colorAttr}${movedClass}>
            <td class="teton3-no-cell">${num}</td>
            <td class="teton3-display-cell teton3-bay-val">${bayDisplayHtml}</td>
            ${projCellHtml}
            <td class="teton3-display-cell teton3-loc-val">${D.escapeHtml(row.rackLocation || "")}</td>
            <td class="teton3-display-cell">${D.escapeHtml(row.rackSerialNo || "")}</td>
            <td class="teton3-display-cell">${D.escapeHtml(row.rackPartNo || "")}</td>
            <td class="teton3-display-cell">${stageCellHtml}</td>
            <td class="teton3-display-cell teton3-rem-val">${D.escapeHtml(row.remarks || "")}</td>
            <td class="col-row-act teton3-act-cell">
              <div class="teton3-act-group">
                <button type="button" class="teton3-row-btn icon-only" data-rack-up="${D.escapeHtml(row.id)}" data-rack-gkey="${D.escapeHtml(group.key)}" title="Move row #${num} up" aria-label="Move row #${num} up"${isFirst ? " disabled" : ""}>↑</button>
                <button type="button" class="teton3-row-btn icon-only" data-rack-down="${D.escapeHtml(row.id)}" data-rack-gkey="${D.escapeHtml(group.key)}" title="Move row #${num} down" aria-label="Move row #${num} down"${isLast ? " disabled" : ""}>↓</button>
                <button type="button" class="teton3-row-btn color-btn" data-rack-color="${D.escapeHtml(row.id)}" title="Color code row #${num}" aria-label="Color code row #${num}" aria-haspopup="menu" aria-expanded="false">
                  <span class="rack-swatch ${swatchClass}" aria-hidden="true"></span>
                </button>
                <button type="button" class="teton3-row-btn" data-rack-edit="${D.escapeHtml(row.id)}" title="Edit row #${num}">Edit</button>
                <button type="button" class="teton3-row-btn del" data-rack-del="${D.escapeHtml(row.id)}" title="Delete row #${num}">Del</button>
              </div>
            </td>
          </tr>
        `);
      });
    });

    tbody.innerHTML = htmlParts.join("");

    tbody.querySelectorAll("[data-rack-group-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const gKey = btn.dataset.rackGroupToggle;
        if (!ui.collapsedRackGroups[rackType]) ui.collapsedRackGroups[rackType] = {};
        if (ui.collapsedRackGroups[rackType][gKey]) {
          delete ui.collapsedRackGroups[rackType][gKey];
        } else {
          ui.collapsedRackGroups[rackType][gKey] = true;
        }
        renderRackTrackerView(rackType);
      });
    });

    tbody.querySelectorAll("[data-rack-group-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openRackEntryModal(rackType, null, btn.dataset.rackGroupAdd);
      });
    });

    tbody.querySelectorAll("[data-rack-up]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const gIds = groupVisibleMap.get(btn.dataset.rackGkey) || [];
        moveRackRow(rackType, btn.dataset.rackUp, -1, gIds);
      });
    });

    tbody.querySelectorAll("[data-rack-down]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const gIds = groupVisibleMap.get(btn.dataset.rackGkey) || [];
        moveRackRow(rackType, btn.dataset.rackDown, 1, gIds);
      });
    });

    tbody.querySelectorAll("[data-rack-color]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openRackColorPopover(rackType, btn.dataset.rackColor, btn);
      });
    });

    tbody.querySelectorAll("[data-rack-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openRackEntryModal(rackType, btn.dataset.rackEdit);
      });
    });

    tbody.querySelectorAll("[data-rack-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeRackColorPopover();
        const target = rows.find((r) => r.id === btn.dataset.rackDel);
        if (!target) return;
        const rowNum = rows.indexOf(target) + 1;
        if (isRackRowFilled(target)) {
          const label = target.rackLocation || target.projectName || target.rackSerialNo || `Row #${rowNum}`;
          if (!window.confirm(`Delete "${label}" from ${cfg.title}?`)) {
            return;
          }
        }
        if (rows.length <= 1) {
          target.testBay = "";
          if (cfg.hasProjectCol) target.projectName = "";
          target.rackLocation = "";
          target.rackSerialNo = "";
          target.rackPartNo = "";
          target.rackStage = "";
          target.remarks = "";
          target.rowColor = "";
        } else {
          state[cfg.stateKey] = rows.filter((r) => r.id !== btn.dataset.rackDel);
        }
        D.saveState(state);
        renderRackTrackerView(rackType);
        showToast(`Deleted row from ${cfg.title}.`, "danger");
      });
    });
  }

  function copyRackTableToClipboard(rackType) {
    const cfg = RACK_CONFIGS[rackType] || RACK_CONFIGS.teton3;
    const rows = getRacksList(rackType);
    const sections = buildGroupedRackSections(rows, cfg, { bayFilter: "all", projFilter: "all", query: "" });
    const headerCols = cfg.hasProjectCol
      ? [
          "No.",
          "Group / Test Bay",
          "Project",
          "Rack Location",
          "Rack Serial No.",
          "Rack Part No.",
          "Rack Stage",
          "Remarks / Issue / Follow blade / Rack",
        ]
      : [
          "No.",
          "Group / Test Bay",
          "Rack Location",
          "Rack Serial No.",
          "Rack Part No.",
          "Rack Stage",
          "Remarks / Issue / Follow blade / Rack",
        ];
    const lines = [[cfg.title].join("\t"), headerCols.join("\t")];
    sections.forEach(({ group, rows: groupRows }) => {
      if (!groupRows.length) return;
      lines.push([`--- ${group.label} (${groupRows.length}) ---`].join("\t"));
      groupRows.forEach((r, idx) => {
        const vals = cfg.hasProjectCol
          ? [
              idx + 1,
              r.testBay || group.label,
              r.projectName || "",
              r.rackLocation || "",
              r.rackSerialNo || "",
              r.rackPartNo || "",
              r.rackStage || "",
              r.remarks || "",
            ]
          : [
              idx + 1,
              r.testBay || group.label,
              r.rackLocation || "",
              r.rackSerialNo || "",
              r.rackPartNo || "",
              r.rackStage || "",
              r.remarks || "",
            ];
        lines.push(vals.map(formatTsvCell).join("\t"));
      });
    });
    const text = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(`Copied grouped ${cfg.title} table to clipboard (ready to paste into Excel).`, "success"))
        .catch(() => fallbackCopyText(text));
    } else {
      fallbackCopyText(text);
    }
  }

  function exportRackTableCsv(rackType) {
    const cfg = RACK_CONFIGS[rackType] || RACK_CONFIGS.teton3;
    const rows = getRacksList(rackType);
    const sections = buildGroupedRackSections(rows, cfg, { bayFilter: "all", projFilter: "all", query: "" });
    const headers = cfg.hasProjectCol
      ? [
          "Group",
          "No.",
          "Test Bay",
          "Project",
          "Rack Location",
          "Rack Serial No.",
          "Rack Part No.",
          "Rack Stage",
          "Remarks / Issue / Follow blade / Rack",
        ]
      : [
          "Group",
          "No.",
          "Test Bay",
          "Rack Location",
          "Rack Serial No.",
          "Rack Part No.",
          "Rack Stage",
          "Remarks / Issue / Follow blade / Rack",
        ];
    const dataRows = [];
    sections.forEach(({ group, rows: groupRows }) => {
      groupRows.forEach((r, idx) => {
        dataRows.push(
          cfg.hasProjectCol
            ? [
                group.label,
                idx + 1,
                r.testBay || "",
                r.projectName || "",
                r.rackLocation || "",
                r.rackSerialNo || "",
                r.rackPartNo || "",
                r.rackStage || "",
                r.remarks || "",
              ]
            : [
                group.label,
                idx + 1,
                r.testBay || "",
                r.rackLocation || "",
                r.rackSerialNo || "",
                r.rackPartNo || "",
                r.rackStage || "",
                r.remarks || "",
              ]
        );
      });
    });
    D.exportToCsv(`${cfg.csvPrefix}-${D.getTodayIso()}.csv`, headers, dataRows);
    showToast(`Exported grouped ${cfg.title} to CSV.`, "success");
  }

  function renderTeton3L11View() {
    renderRackTrackerView("teton3");
  }

  function renderNonTetonRackView() {
    renderRackTrackerView("nonteton");
  }

  /* ==================== VIEW 9: UNDER HQ / AWS CUSTOMER BLADE ==================== */

  function getHqAwsMonitoringRows() {
    if (!Array.isArray(state.hqAwsMonitoring) || state.hqAwsMonitoring.length === 0) {
      state.hqAwsMonitoring = D.createDefaultHqAwsMonitoring();
    }
    let migratedLegacyStatus = false;
    state.hqAwsMonitoring.forEach((row) => {
      const legacyMonitoringBy = {
        "under aws monitoring": "Under AWS monitoring",
        "under hq monitoring": "Under HQ monitoring",
      }[String(row.status || "").trim().toLowerCase()];
      if (legacyMonitoringBy && !String(row.monitoringBy || "").trim()) {
        row.monitoringBy = legacyMonitoringBy;
        row.status = String(row.dateRelease || "").trim() ? "Done release" : "Ongoing";
        migratedLegacyStatus = true;
      } else if (!String(row.status || "").trim() && String(row.dateRelease || "").trim()) {
        row.status = "Done release";
        migratedLegacyStatus = true;
      }
    });
    if (migratedLegacyStatus) D.saveState(state);
    return state.hqAwsMonitoring;
  }

  function populateHqModalRegisterSelect(selectEl, placeholder, values, currentValue) {
    if (!selectEl) return;
    selectEl.replaceChildren();
    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = placeholder;
    selectEl.appendChild(emptyOption);
    Array.from(new Set(values.map((value) => String(value || "").trim()).filter(Boolean))).forEach(
      (value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        selectEl.appendChild(option);
      }
    );
    setSelectValuePreservingCustom(selectEl, currentValue);
  }

  function syncHqModalGen6RegisterOptions(locationValue = "", unitValue = "") {
    const map = getGen6SlotMap();
    populateHqModalRegisterSelect(
      $("hqModalLocation"),
      "— Select GEN6 Rack —",
      map.racks.map((rack) => rack.id),
      locationValue
    );
    populateHqModalRegisterSelect(
      $("hqModalUnit"),
      "— Select GEN6 U-Position —",
      map.positions,
      unitValue
    );
  }

  function isHqAwsRowFilled(row) {
    if (!row) return false;
    return Boolean(
      String(row.rackBlade || "").trim() ||
        String(row.unit || "").trim() ||
        String(row.serialNo || "").trim() ||
        String(row.location || "").trim() ||
        String(row.remarks || "").trim() ||
        String(row.date || "").trim() ||
        String(row.status || "").trim() ||
        String(row.monitoringBy || "").trim() ||
        String(row.dateRelease || "").trim()
    );
  }

  function isHqAwsRowReleased(row) {
    const st = String((row && row.status) || "").trim().toLowerCase();
    return st.includes("release");
  }

  function countActiveHqAwsRows() {
    return getHqAwsMonitoringRows().filter(isHqAwsRowFilled).length;
  }

  function updateHqAwsBadges() {
    const rows = getHqAwsMonitoringRows();
    const filled = rows.filter(isHqAwsRowFilled);
    const released = filled.filter(isHqAwsRowReleased).length;
    const badge = $("hqAwsActiveBadge");
    if (badge) {
      badge.textContent = `${filled.length} Active · ${released} Released · ${rows.length} Rows`;
    }
    const navBadge = $("navHqAwsBladeCount");
    if (navBadge) {
      navBadge.textContent = String(filled.length);
    }
  }

  function setSelectValuePreservingCustom(selectEl, rawVal) {
    if (!selectEl) return;
    selectEl.querySelectorAll('option[data-custom-opt="true"]').forEach((opt) => opt.remove());
    const cleaned = String(rawVal || "").trim();
    if (!cleaned) {
      selectEl.value = "";
      return;
    }
    const lower = cleaned.toLowerCase();
    const matched = Array.from(selectEl.options).find(
      (opt) => opt.value.trim().toLowerCase() === lower
    );
    if (matched) {
      selectEl.value = matched.value;
      return;
    }
    const customOpt = document.createElement("option");
    customOpt.value = cleaned;
    customOpt.textContent = cleaned;
    customOpt.dataset.customOpt = "true";
    selectEl.appendChild(customOpt);
    selectEl.value = cleaned;
  }

  function setHqModalColorSelection(colorKey) {
    const clean = normalizeRackRowColor(colorKey);
    const hiddenInput = $("hqModalColor");
    if (hiddenInput) hiddenInput.value = clean;
    const picker = $("hqModalColorPicker");
    if (!picker) return;
    picker.querySelectorAll("[data-hq-modal-color]").forEach((btn) => {
      const isMatch = btn.dataset.hqModalColor === clean;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-checked", isMatch ? "true" : "false");
    });
  }

  function openHqColorPopover(rowId, anchorBtn) {
    if (activeRackColorAnchor === anchorBtn) {
      closeRackColorPopover();
      return;
    }
    closeRackColorPopover();

    const rows = getHqAwsMonitoringRows();
    const target = rows.find((r) => r.id === rowId);
    if (!target) return;

    const currentColor = normalizeRackRowColor(target.rowColor);
    const pop = document.createElement("div");
    pop.className = "rack-color-popover";
    pop.setAttribute("role", "menu");
    pop.setAttribute("aria-label", "Choose row color");
    pop.innerHTML = RACK_ROW_COLORS.map((c) => {
      const swClass = c.key ? `swatch-${c.key}` : "swatch-none";
      const isActive = currentColor === c.key;
      return `
        <button type="button"
                class="rack-color-pop-btn ${isActive ? "active" : ""}"
                data-pick-hq-color="${D.escapeHtml(c.key)}"
                title="${D.escapeHtml(c.label)}"
                aria-label="${D.escapeHtml(c.label)}"
                role="menuitemradio"
                aria-checked="${isActive ? "true" : "false"}">
          <span class="rack-swatch ${swClass}" aria-hidden="true"></span>
        </button>
      `;
    }).join("");

    document.body.appendChild(pop);
    activeRackColorPopover = pop;
    activeRackColorAnchor = anchorBtn;
    anchorBtn.setAttribute("aria-expanded", "true");

    const rect = anchorBtn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    let left = rect.right - popRect.width;
    if (left < 8) left = 8;
    if (left + popRect.width > window.innerWidth - 8) {
      left = window.innerWidth - popRect.width - 8;
    }
    let top = rect.bottom + 6;
    if (top + popRect.height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - popRect.height - 6);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;

    pop.querySelectorAll("[data-pick-hq-color]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        target.rowColor = normalizeRackRowColor(btn.dataset.pickHqColor);
        D.saveState(state);
        closeRackColorPopover();
        renderHqAwsBladeView();
      });
    });
  }

  function moveHqAwsRow(rowId, direction, visibleIds) {
    closeRackColorPopover();
    const rows = getHqAwsMonitoringRows();
    const visIdx = visibleIds.indexOf(rowId);
    const targetVisIdx = visIdx + direction;
    if (visIdx < 0 || targetVisIdx < 0 || targetVisIdx >= visibleIds.length) return;

    const fromIdx = rows.findIndex((r) => r.id === rowId);
    const toIdx = rows.findIndex((r) => r.id === visibleIds[targetVisIdx]);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

    const tmp = rows[fromIdx];
    rows[fromIdx] = rows[toIdx];
    rows[toIdx] = tmp;

    D.saveState(state);
    renderHqAwsBladeView(rowId);
  }

  function openHqAwsModal(rowId) {
    closeRackColorPopover();
    const rows = getHqAwsMonitoringRows();
    const existing = rowId ? rows.find((r) => r.id === rowId) : null;

    $("hqAwsBladeForm").reset();
    $("hqModalRowId").value = existing ? existing.id : "";
    syncHqModalGen6RegisterOptions(existing ? existing.location || "" : "", existing ? existing.unit || "" : "");

    if (existing) {
      const idx = rows.indexOf(existing) + 1;
      $("hqAwsBladeModalTitle").textContent = `Edit Under HQ / AWS Monitoring — Row #${idx}`;
      $("hqAwsBladeModalSub").textContent = `Update monitoring details for Row #${idx}.`;
      $("hqModalSubmitBtn").textContent = "Update Data";
      setSelectValuePreservingCustom($("hqModalRackBlade"), existing.rackBlade || "");
      $("hqModalSerial").value = existing.serialNo || "";
      $("hqModalRemarks").value = existing.remarks || "";
      $("hqModalDate").value = existing.date || "";
      setSelectValuePreservingCustom($("hqModalStatus"), existing.status || "");
      setSelectValuePreservingCustom(
        $("hqModalMonitoringBy"),
        existing.monitoringBy ||
          (existing.status === "Under AWS monitoring" || existing.status === "Under HQ monitoring"
            ? existing.status
            : "")
      );
      $("hqModalDateRelease").value = existing.dateRelease || "";
      setHqModalColorSelection(existing.rowColor || "");
    } else {
      $("hqAwsBladeModalTitle").textContent = "Add Under HQ / AWS Monitoring Data";
      $("hqAwsBladeModalSub").textContent = "Fills the next empty row or adds a new row automatically.";
      $("hqModalSubmitBtn").textContent = "Save Data";
      setSelectValuePreservingCustom($("hqModalRackBlade"), "");
      $("hqModalDate").value = D.getTodayIso();
      setSelectValuePreservingCustom($("hqModalStatus"), "Ongoing");
      setSelectValuePreservingCustom($("hqModalMonitoringBy"), "Under HQ monitoring");
      setHqModalColorSelection("");
    }

    $("hqAwsBladeModal").showModal();
    autoResizeRemarksTextarea($("hqModalRemarks"));
    $("hqModalRackBlade").focus();
  }

  function saveHqAwsModal(e) {
    e.preventDefault();
    const rowId = $("hqModalRowId").value.trim();
    const rows = getHqAwsMonitoringRows();

    const rackBladeVal = $("hqModalRackBlade").value.trim();
    const unitVal = $("hqModalUnit").value.trim();

    const payload = {
      rackBlade: rackBladeVal,
      unit: unitVal,
      serialNo: $("hqModalSerial").value.trim(),
      location: $("hqModalLocation").value.trim(),
      remarks: $("hqModalRemarks").value.replace(/\r\n?/g, "\n").trim(),
      date: $("hqModalDate").value.trim(),
      status: $("hqModalStatus").value.trim(),
      monitoringBy: $("hqModalMonitoringBy").value.trim(),
      dateRelease: $("hqModalDateRelease").value.trim(),
      rowColor: normalizeRackRowColor($("hqModalColor") ? $("hqModalColor").value : ""),
    };

    if (!payload.status || !payload.monitoringBy || !payload.date) {
      showToast("Please select Status, Monitoring By, and Date before saving.", "danger");
      return;
    }

    if (
      !payload.rackBlade &&
      !payload.serialNo &&
      !payload.location &&
      !payload.remarks &&
      !payload.status &&
      !payload.monitoringBy &&
      !payload.rowColor
    ) {
      showToast("Please enter at least Rack / Blade, Serial No., Location, Remarks, Status, or Monitoring By.", "danger");
      return;
    }

    if (rowId) {
      const target = rows.find((r) => r.id === rowId);
      if (target) {
        Object.assign(target, payload);
        D.saveState(state);
        $("hqAwsBladeModal").close();
        renderHqAwsBladeView();
        showToast("Updated Under HQ / AWS monitoring record.", "success");
        return;
      }
    }

    const firstEmpty = rows.find((r) => !isHqAwsRowFilled(r));
    if (firstEmpty) {
      Object.assign(firstEmpty, payload);
    } else {
      const newRow = D.createEmptyHqAwsMonitoringRow();
      Object.assign(newRow, payload);
      rows.push(newRow);
    }

    D.saveState(state);
    $("hqAwsBladeModal").close();
    renderHqAwsBladeView();
    showToast("Added Under HQ / AWS monitoring record.", "success");
  }

  function renderHqAwsBladeView(highlightRowId) {
    closeRackColorPopover();
    const rows = getHqAwsMonitoringRows();
    const statusFilter = ($("hqAwsStatusFilter") && $("hqAwsStatusFilter").value) || "all";
    const query = (($("hqAwsSearchInput") && $("hqAwsSearchInput").value) || "")
      .trim()
      .toLowerCase();

    updateHqAwsBadges();
    renderGen6SlotSummary();
    const ongoingSection = $("hqAwsOngoingSection");
    const doneReleaseSection = $("hqAwsDoneReleaseSection");
    if (ongoingSection) ongoingSection.hidden = statusFilter === "Done release";
    if (doneReleaseSection) doneReleaseSection.hidden = statusFilter === "Ongoing";

    const indexed = rows
      .map((row, idx) => ({ row, num: idx + 1 }))
      .filter(({ row }) => {
        if (statusFilter !== "all") {
          const rowSt = String(row.status || "").trim().toLowerCase();
          if (rowSt !== statusFilter.trim().toLowerCase()) return false;
        }
        if (query) {
          const hay = `${row.rackBlade} ${row.unit || ""} ${row.serialNo} ${row.location} ${row.remarks} ${row.date} ${row.status} ${row.monitoringBy || ""} ${row.dateRelease}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });

    const isDoneRelease = (row) => {
      const status = String(row.status || "").trim().toLowerCase();
      return status === "done release" || (status !== "ongoing" && isHqAwsRowReleased(row));
    };
    const ongoingRows = indexed.filter(({ row }) => !isDoneRelease(row));
    const doneReleaseRows = indexed.filter(({ row }) => isDoneRelease(row));

    function renderSection(tbodyId, sectionRows, sectionLabel) {
      const tbody = $(tbodyId);
      if (!tbody) return;

      if (!sectionRows.length) {
        tbody.innerHTML = `
          <tr>
            <td colspan="11" style="padding:18px;text-align:center;color:var(--text-muted)">
              No ${sectionLabel.toLowerCase()} rows match your filter.
            </td>
          </tr>
        `;
        return;
      }

      const visibleIds = sectionRows.map(({ row }) => row.id);
      tbody.innerHTML = sectionRows
        .map(({ row, num }, visIdx) => {
          const statusText = row.status || "";
          const stLower = statusText.toLowerCase();
          const pillTone = stLower.includes("release")
            ? "pill-success"
            : stLower.includes("pending aws")
            ? "pill-danger"
            : stLower.includes("pending hq")
            ? "pill-primary"
            : stLower.includes("under hq")
            ? "pill-info"
            : stLower.includes("fail") || stLower.includes("rn")
            ? "pill-danger"
            : "pill-warning";
          const statusHtml = statusText
            ? `<span class="pill ${pillTone}" style="font-size:11px;padding:1px 7px">${D.escapeHtml(statusText)}</span>`
            : "";
          const rowColor = normalizeRackRowColor(row.rowColor);
          const colorAttr = rowColor ? ` data-row-color="${D.escapeHtml(rowColor)}"` : "";
          const movedClass = highlightRowId && row.id === highlightRowId ? ' class="rack-row-moved"' : "";
          const swatchClass = rowColor ? `swatch-${rowColor}` : "swatch-none";
          const unitDisplay = D.escapeHtml(row.unit || "");
          const isFirst = visIdx === 0;
          const isLast = visIdx === sectionRows.length - 1;
          return `
            <tr data-hq-id="${D.escapeHtml(row.id)}"${colorAttr}${movedClass}>
              <td class="teton3-no-cell">${num}</td>
              <td class="teton3-display-cell teton3-bay-val">${D.escapeHtml(row.rackBlade || "")}</td>
              <td class="teton3-display-cell hq-unit-val">${unitDisplay}</td>
              <td class="teton3-display-cell">${D.escapeHtml(row.serialNo || "")}</td>
              <td class="teton3-display-cell teton3-loc-val">${D.escapeHtml(row.location || "")}</td>
              <td class="teton3-display-cell teton3-rem-val">${D.escapeHtml(row.remarks || "")}</td>
              <td class="teton3-display-cell">${row.date ? D.escapeHtml(D.formatDateDisplay(row.date)) : ""}</td>
              <td class="teton3-display-cell">${statusHtml}</td>
              <td class="teton3-display-cell">${D.escapeHtml(row.monitoringBy || "")}</td>
              <td class="teton3-display-cell">${row.dateRelease ? D.escapeHtml(D.formatDateDisplay(row.dateRelease)) : ""}</td>
              <td class="col-row-act teton3-act-cell">
                <div class="teton3-act-group">
                  <button type="button" class="teton3-row-btn icon-only" data-hq-up="${D.escapeHtml(row.id)}" title="Move row #${num} up" aria-label="Move row #${num} up"${isFirst ? " disabled" : ""}>↑</button>
                  <button type="button" class="teton3-row-btn icon-only" data-hq-down="${D.escapeHtml(row.id)}" title="Move row #${num} down" aria-label="Move row #${num} down"${isLast ? " disabled" : ""}>↓</button>
                  <button type="button" class="teton3-row-btn color-btn" data-hq-color="${D.escapeHtml(row.id)}" title="Color code row #${num}" aria-label="Color code row #${num}" aria-haspopup="menu" aria-expanded="false">
                    <span class="rack-swatch ${swatchClass}" aria-hidden="true"></span>
                  </button>
                  <button type="button" class="teton3-row-btn" data-hq-edit="${D.escapeHtml(row.id)}" title="Edit row #${num}">Edit</button>
                  <button type="button" class="teton3-row-btn del" data-hq-del="${D.escapeHtml(row.id)}" title="Delete row #${num}">Del</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join("");

      tbody.querySelectorAll("[data-hq-up]").forEach((btn) => {
        btn.addEventListener("click", () => moveHqAwsRow(btn.dataset.hqUp, -1, visibleIds));
      });
      tbody.querySelectorAll("[data-hq-down]").forEach((btn) => {
        btn.addEventListener("click", () => moveHqAwsRow(btn.dataset.hqDown, 1, visibleIds));
      });
      tbody.querySelectorAll("[data-hq-color]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openHqColorPopover(btn.dataset.hqColor, btn);
        });
      });
      tbody.querySelectorAll("[data-hq-edit]").forEach((btn) => {
        btn.addEventListener("click", () => openHqAwsModal(btn.dataset.hqEdit));
      });
      tbody.querySelectorAll("[data-hq-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          closeRackColorPopover();
          const target = rows.find((r) => r.id === btn.dataset.hqDel);
          if (!target) return;
          const rowNum = rows.indexOf(target) + 1;
          if (isHqAwsRowFilled(target)) {
            const label = target.serialNo || target.rackBlade || `Row #${rowNum}`;
            if (!window.confirm(`Delete "${label}" from Under HQ / AWS monitoring?`)) return;
          }
          if (rows.length <= 1) {
            target.rackBlade = "";
            target.unit = "";
            target.serialNo = "";
            target.location = "";
            target.remarks = "";
            target.date = "";
            target.status = "";
            target.monitoringBy = "";
            target.dateRelease = "";
            target.rowColor = "";
          } else {
            state.hqAwsMonitoring = rows.filter((r) => r.id !== btn.dataset.hqDel);
          }
          D.saveState(state);
          renderHqAwsBladeView();
          showToast("Deleted monitoring row.", "danger");
        });
      });
    }

    renderSection("hqAwsOngoingBody", ongoingRows, "Ongoing monitoring");
    renderSection("hqAwsDoneReleaseBody", doneReleaseRows, "Done release monitoring");
  }

  function copyHqAwsTableToClipboard() {
    const rows = getHqAwsMonitoringRows();
    const lines = [
      ["Under HQ / AWS monitoring"].join("\t"),
      ["No.", "Rack / Blade", "Unit / U-Position", "Serial No.", "Location (GEN6 Rack)", "HQ / AWS remarks", "Date", "Status", "Monitoring By", "Date release"].join("\t"),
    ];
    rows.forEach((r, idx) => {
      lines.push(
        [
          idx + 1,
          r.rackBlade || "",
          r.unit || "",
          r.serialNo || "",
          r.location || "",
          r.remarks || "",
          r.date || "",
          r.status || "",
          r.monitoringBy || "",
          r.dateRelease || "",
        ]
          .map(formatTsvCell)
          .join("\t")
      );
    });
    const text = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast("Copied Under HQ / AWS monitoring table (ready to paste into Excel).", "success"))
        .catch(() => fallbackCopyText(text));
    } else {
      fallbackCopyText(text);
    }
  }

  function copyHqAwsOngoingListToClipboard() {
    const tbody = $("hqAwsOngoingBody");
    const visibleIds = new Set(
      Array.from(tbody ? tbody.querySelectorAll("tr[data-hq-id]") : [], (tr) => tr.dataset.hqId)
    );
    const rows = getHqAwsMonitoringRows().filter(
      (row) => visibleIds.has(row.id) && isHqAwsRowFilled(row)
    );
    if (!rows.length) {
      showToast("No ongoing monitoring rows to copy.", "danger");
      return;
    }

    const lines = [
      ["Ongoing Monitoring — Under HQ / AWS Customer Blade"].join("\t"),
      ["No.", "Rack / Blade", "Unit / U-Position", "Serial No.", "Location (GEN6 Rack)", "HQ / AWS remarks", "Date", "Status", "Monitoring By", "Date release"].join("\t"),
    ];
    rows.forEach((row, idx) => {
      lines.push(
        [
          idx + 1,
          row.rackBlade || "",
          row.unit || "",
          row.serialNo || "",
          row.location || "",
          row.remarks || "",
          row.date || "",
          row.status || "",
          row.monitoringBy || "",
          row.dateRelease || "",
        ]
          .map(formatTsvCell)
          .join("\t")
      );
    });

    const text = lines.join("\n");
    const showCopyResult = (copied) => {
      showToast(
        copied ? "Copied ongoing monitoring list (ready to paste into Excel)." : "Copy failed — use Export CSV instead.",
        copied ? "success" : "danger"
      );
    };
    const fallbackCopy = () => {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      textarea.remove();
      showCopyResult(copied);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showCopyResult(true)).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function exportHqAwsTableCsv() {
    const rows = getHqAwsMonitoringRows();
    const headers = [
      "No.",
      "Rack / Blade",
      "Unit / U-Position",
      "Serial No.",
      "Location (GEN6 Rack)",
      "HQ / AWS remarks",
      "Date",
      "Status",
      "Monitoring By",
      "Date release",
    ];
    const dataRows = rows.map((r, idx) => [
      idx + 1,
      r.rackBlade || "",
      r.unit || "",
      r.serialNo || "",
      r.location || "",
      r.remarks || "",
      r.date || "",
      r.status || "",
      r.monitoringBy || "",
      r.dateRelease || "",
    ]);
    D.exportToCsv(`under-hq-aws-monitoring-${D.getTodayIso()}.csv`, headers, dataRows);
    showToast("Exported Under HQ / AWS monitoring data to CSV.", "success");
  }

  /* ==================== VIEW 10: EMAIL GENERATE (FROM DAILY REPORT AWS) ==================== */

  function formatEmailSubjectDate(dateIso) {
    const dt = D.parseLocalDate(dateIso);
    if (!dt) return String(dateIso || "").toUpperCase();
    const months = [
      "JANUARY",
      "FEBRUARY",
      "MARCH",
      "APRIL",
      "MAY",
      "JUNE",
      "JULY",
      "AUGUST",
      "SEPTEMBER",
      "OCTOBER",
      "NOVEMBER",
      "DECEMBER",
    ];
    return `${dt.getDate()} ${months[dt.getMonth()]} ${dt.getFullYear()}`;
  }

  function formatEmailShortDate(dateIso) {
    const dt = D.parseLocalDate(dateIso);
    if (!dt) return String(dateIso || "");
    return `${dt.getDate()}/${dt.getMonth() + 1}/${dt.getFullYear()}`;
  }

  function getEmailGenShiftGroup(report, shiftKey) {
    if (ui.emailGenGroup) return ui.emailGenGroup;
    const g6 = D.ensureDailyAwsGen6(report);
    const sObj = g6[shiftKey === "night" ? "night" : "day"];
    return (sObj && sObj.team) || (shiftKey === "night" ? "B" : "A");
  }

  function buildEmailReportSubject(dateIso, shiftKey) {
    const shiftWord = shiftKey === "night" ? "NIGHT" : "DAY";
    return `${formatEmailSubjectDate(dateIso)} | ${shiftWord} Shift: AWS SHIFT REPORT - TEST OPERATIONS`;
  }

  function renderGen6SlotMapImageDataUrl(slotMap) {
    if (!slotMap || !Array.isArray(slotMap.racks) || !Array.isArray(slotMap.positions)) {
      return null;
    }
    try {
      const racks = slotMap.racks;
      const positions = slotMap.positions;
      const rackCount = Math.max(1, racks.length);
      const posColW = 74;
      const rackColW = 88;
      const headerIdH = 30;
      const headerSnH = 24;
      const slotRowH = 25;
      const gapRowH = 10;

      const gapCount = Math.floor(Math.max(0, positions.length - 1) / 4);
      const pad = 2;
      const gridW = posColW + rackCount * rackColW;
      const gridH = headerIdH + headerSnH + positions.length * slotRowH + gapCount * gapRowH;
      const totalW = gridW + pad * 2;
      const totalH = gridH + pad * 2;

      const canvas = document.createElement("canvas");
      canvas.width = totalW;
      canvas.height = totalH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, totalW, totalH);

      const drawFittedText = (text, cx, cy, maxW, basePx, weight, color) => {
        const str = String(text ?? "");
        if (!str) return;
        let size = basePx;
        ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
        while (size > 8 && ctx.measureText(str).width > maxW) {
          size -= 0.5;
          ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
        }
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(str, cx, cy + 0.5);
      };

      const drawCell = (x, y, w, h, bg, borderColor) => {
        ctx.fillStyle = bg;
        ctx.fillRect(x, y, w, h);
        if (borderColor) {
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        }
      };

      const borderCol = "#334155";
      const startX = pad;
      let curY = pad;

      // Yellow "Position" merged header (2 rows tall)
      const headerH = headerIdH + headerSnH;
      drawCell(startX, curY, posColW, headerH, "#ffff00", borderCol);
      drawFittedText("Position", startX + posColW / 2, curY + headerH / 2, posColW - 8, 13.5, "bold", "#000000");

      // Rack ID & Serial No. header rows
      racks.forEach((r, idx) => {
        const rx = startX + posColW + idx * rackColW;
        drawCell(rx, curY, rackColW, headerIdH, "#ffffff", borderCol);
        drawFittedText(r.id || "", rx + rackColW / 2, curY + headerIdH / 2, rackColW - 8, 13, "bold", "#000000");

        drawCell(rx, curY + headerIdH, rackColW, headerSnH, "#f8fafc", borderCol);
        drawFittedText(
          r.serial || "",
          rx + rackColW / 2,
          curY + headerIdH + headerSnH / 2,
          rackColW - 8,
          11,
          "600",
          "#1e293b"
        );
      });

      curY += headerH;

      const slotStyles = {
        gen6: { bg: "#ffc000", fg: "#000000", text: "Gen6" },
        damage_pin: { bg: "#ef4444", fg: "#ffffff", text: "Damage Pin" },
        damage_rail: { bg: "#fca5a5", fg: "#7f1d1d", text: "Damage Rail" },
        failure_no_damage: { bg: "#ffff00", fg: "#000000", text: "100% Fail" },
        under_hq: { bg: "#00b0f0", fg: "#000000", text: "Under HQ" },
      };

      positions.forEach((pos, pIdx) => {
        drawCell(startX, curY, posColW, slotRowH, "#f1f5f9", borderCol);
        drawFittedText(pos, startX + posColW / 2, curY + slotRowH / 2, posColW - 8, 12.5, "bold", "#000000");

        racks.forEach((r, idx) => {
          const rx = startX + posColW + idx * rackColW;
          const st = (slotMap.slots[r.id] && slotMap.slots[r.id][pos]) || "gen6";
          const stStyle = slotStyles[st] || slotStyles.gen6;
          drawCell(rx, curY, rackColW, slotRowH, stStyle.bg, borderCol);
          drawFittedText(
            stStyle.text,
            rx + rackColW / 2,
            curY + slotRowH / 2,
            rackColW - 8,
            12,
            "bold",
            stStyle.fg
          );
        });

        curY += slotRowH;

        if ((pIdx + 1) % 4 === 0 && pIdx < positions.length - 1) {
          // Block separator row between 4-slot groups
          ctx.fillStyle = "#e2e8f0";
          ctx.fillRect(startX, curY, posColW, gapRowH);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(startX + posColW, curY, rackCount * rackColW, gapRowH);
          ctx.strokeStyle = borderCol;
          ctx.lineWidth = 1;
          for (let c = 0; c <= rackCount; c++) {
            const gx = startX + posColW + c * rackColW + (c === rackCount ? -0.5 : 0.5);
            ctx.beginPath();
            ctx.moveTo(gx, curY);
            ctx.lineTo(gx, curY + gapRowH);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.moveTo(startX + 0.5, curY);
          ctx.lineTo(startX + 0.5, curY + gapRowH);
          ctx.stroke();

          curY += gapRowH;
        }
      });

      // Crisp outer frame
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(startX + 0.5, pad + 0.5, gridW - 1, gridH - 1);

      return {
        dataUrl: canvas.toDataURL("image/png"),
        width: totalW,
        height: totalH,
      };
    } catch {
      return null;
    }
  }

  function buildDailyReportEmailHtml(report, opts) {
    const shiftKey = opts.shiftKey === "night" ? "night" : "day";
    const shiftMeta = D.getDailyAwsShiftMeta(shiftKey);
    const shiftRec = D.getDailyAwsShiftRecord(report, shiftKey);
    const ts = D.ensureDailyAwsTestingStatus(report, shiftKey);
    const isLight = opts.theme === "light";

    const bgWrap = isLight ? "#ffffff" : "#0b1120";
    const cardBg = isLight ? "#ffffff" : "#111827";
    const cardBorder = isLight ? "#cbd5e1" : "#1f2d42";
    const textMain = isLight ? "#0f172a" : "#f8fafc";
    const textMuted = isLight ? "#475569" : "#94a3b8";
    const cellBg = isLight ? "#ffffff" : "#0f172a";
    const cellBorder = isLight ? "#94a3b8" : "#334155";
    const secBg = isLight ? "#f1f5f9" : "#162033";
    const gapRed = isLight ? "#dc2626" : "#f43f5e";
    const gapOk = isLight ? "#059669" : "#10b981";

    const tdBase = `border:1px solid ${cellBorder};padding:7px 10px;font-size:13px;background-color:${cellBg};color:${textMain};`;
    const tdNum = `${tdBase}text-align:center;font-weight:600;`;
    const tdLabel = `${tdBase}text-align:left;font-weight:500;`;
    const thBase = `border:1px solid ${cellBorder};padding:8px 10px;font-size:13px;font-weight:700;text-align:center;`;

    const renderMainRow = (r, decimals) => {
      const m = D.calcDailyAwsRowMetrics(r, decimals);
      const actualDisp =
        r.actual === "" || r.actual === null || r.actual === undefined
          ? "0"
          : String(r.actual);
      const gapColor = m.gap > 0 ? gapRed : gapOk;
      return `
        <tr>
          <td bgcolor="${cellBg}" style="${tdLabel}">${D.escapeHtml(r.name)}</td>
          <td bgcolor="${cellBg}" style="${tdNum}">${D.escapeHtml(r.capacity)}</td>
          <td bgcolor="${cellBg}" style="${tdNum}">${D.escapeHtml(r.plan)}</td>
          <td bgcolor="${cellBg}" style="${tdNum}font-weight:700;">${D.escapeHtml(actualDisp)}</td>
          <td bgcolor="${cellBg}" style="${tdNum}color:${gapColor};font-weight:700;">${D.escapeHtml(D.formatNumber(m.gap, 1))}</td>
          <td bgcolor="${cellBg}" style="${tdNum}">${D.escapeHtml(m.pctDisplay)}</td>
        </tr>
      `;
    };

    const blankRow6 = `
      <tr>
        <td bgcolor="${cellBg}" style="${tdBase}height:14px;">&nbsp;</td>
        <td bgcolor="${cellBg}" style="${tdBase}"></td>
        <td bgcolor="${cellBg}" style="${tdBase}"></td>
        <td bgcolor="${cellBg}" style="${tdBase}"></td>
        <td bgcolor="${cellBg}" style="${tdBase}"></td>
        <td bgcolor="${cellBg}" style="${tdBase}"></td>
      </tr>
    `;

    const nonTetonHeader6 = `
      <tr>
        <td bgcolor="${secBg}" style="${tdBase}background-color:${secBg};text-align:center;font-weight:700;">Non-TETON</td>
        <td bgcolor="${secBg}" style="${tdBase}background-color:${secBg};"></td>
        <td bgcolor="${secBg}" style="${tdBase}background-color:${secBg};"></td>
        <td bgcolor="${secBg}" style="${tdBase}background-color:${secBg};"></td>
        <td bgcolor="${secBg}" style="${tdBase}background-color:${secBg};"></td>
        <td bgcolor="${secBg}" style="${tdBase}background-color:${secBg};"></td>
      </tr>
    `;

    const fmtOpt = (v) => (v === "" || v === null || v === undefined ? "" : String(v));
    const renderTsRow = (r) => `
      <tr>
        <td bgcolor="${cellBg}" style="${tdLabel}">${D.escapeHtml(r.name)}</td>
        <td bgcolor="${cellBg}" style="${tdNum}">${D.escapeHtml(fmtOpt(r.capacity))}</td>
        <td bgcolor="${cellBg}" style="${tdNum}">${D.escapeHtml(fmtOpt(r.currentTesting))}</td>
        <td bgcolor="${cellBg}" style="${tdNum}">${D.escapeHtml(fmtOpt(r.pendingRetest))}</td>
        <td bgcolor="${cellBg}" style="${tdNum}">${D.escapeHtml(fmtOpt(r.pendingPotWt))}</td>
        <td bgcolor="${cellBg}" style="${tdNum}">${D.escapeHtml(fmtOpt(r.rnFailedBlade))}</td>
      </tr>
    `;

    const causeClean = String(opts.causeText || "").replace(/\r\n?/g, "\n").trim();
    const causeHtml = causeClean
      ? `<div style="margin:8px 0 14px;padding:8px 12px;border-left:3px solid #f59e0b;background-color:${secBg};color:${textMain};font-size:13px;white-space:pre-wrap;line-height:1.45;">${D.escapeHtml(causeClean)}</div>`
      : "";

    let gen6Html = "";
    if (opts.includeGen6) {
      const g6 = D.ensureDailyAwsGen6(report);
      const g6Shift = g6[shiftKey];
      const g6Totals = D.calcGen6Totals(report);
      const activeTotal = shiftKey === "night" ? g6Totals.nightTotal : g6Totals.dayTotal;
      const g6Team = g6Shift.team || opts.shiftGroup || (shiftKey === "night" ? "B" : "A");
      const g6PartNo = g6Shift.partNo || "B91.11X01.001N / B91.11X01.001P";
      const g6TotalBg = isLight ? "#f1f5f9" : "#1e293b";
      const g6TotalColor = isLight ? "#000000" : "#f8fafc";
      const g6RowsHtml = (g6Shift.hours || [])
        .map(
          (h) => `
          <tr>
            <td bgcolor="${cellBg}" style="${tdLabel}">${D.escapeHtml(h.hour)}</td>
            <td bgcolor="#fff200" style="border:1px solid ${cellBorder};padding:7px 10px;font-size:13px;background-color:#fff200;color:#000000;text-align:center;font-weight:700;">${D.escapeHtml(fmtOpt(h.value))}</td>
            <td bgcolor="${cellBg}" style="${tdLabel}">${D.escapeHtml(h.remarks || "")}</td>
          </tr>
        `
        )
        .join("");

      gen6Html = `
        <div style="margin-top:16px;border:1px solid ${cardBorder};border-radius:8px;padding:12px;background-color:${cardBg};">
          <table border="1" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;">
            <thead>
              <tr>
                <th bgcolor="#f4b084" style="${thBase}background-color:#f4b084;color:#000000;text-align:left;width:32%;font-weight:800;">DATE: ${D.escapeHtml(D.formatDateDisplay(opts.dateIso))}</th>
                <th colspan="2" bgcolor="#7ec8e3" style="${thBase}background-color:#7ec8e3;color:#000000;font-weight:800;">Gen 6</th>
              </tr>
              <tr>
                <th bgcolor="#f4b084" style="${thBase}background-color:#f4b084;color:#000000;text-align:left;font-weight:800;">${D.escapeHtml(shiftMeta.label)} (${D.escapeHtml(shiftMeta.shortTime)}) : ${D.escapeHtml(g6Team)}</th>
                <th bgcolor="#7ec8e3" style="${thBase}background-color:#7ec8e3;color:#000000;width:32%;font-weight:800;">GEN6</th>
                <th bgcolor="#f4b084" style="${thBase}background-color:#f4b084;color:#000000;font-weight:800;">FAILURE ENCOUNTER / ISSUE</th>
              </tr>
              <tr>
                <th bgcolor="#f4b084" style="${thBase}background-color:#f4b084;color:#000000;text-align:left;font-weight:800;">HOUR</th>
                <th bgcolor="#d9eef7" style="${thBase}background-color:#d9eef7;color:#000000;font-weight:600;">${D.escapeHtml(g6PartNo)}</th>
                <th bgcolor="#d9eef7" style="${thBase}background-color:#d9eef7;color:#000000;font-weight:600;">Remarks / Movement</th>
              </tr>
            </thead>
            <tbody>
              ${g6RowsHtml}
              <tr>
                <td bgcolor="${g6TotalBg}" style="border:1px solid ${cellBorder};padding:7px 10px;font-size:13px;background-color:${g6TotalBg};color:${g6TotalColor};font-weight:800;text-align:left;">TOTAL</td>
                <td bgcolor="${g6TotalBg}" style="border:1px solid ${cellBorder};padding:7px 10px;font-size:14.5px;background-color:${g6TotalBg};color:${g6TotalColor};font-weight:800;text-align:center;">${D.escapeHtml(D.formatNumber(activeTotal, 1))}</td>
                <td bgcolor="${g6TotalBg}" style="border:1px solid ${cellBorder};padding:7px 10px;font-size:12px;background-color:${g6TotalBg};color:${g6TotalColor};font-weight:600;text-align:left;">${D.escapeHtml(shiftMeta.label)} (${D.escapeHtml(shiftMeta.shortTime)}) · Group ${D.escapeHtml(g6Team)}</td>
              </tr>
              <tr>
                <td bgcolor="#7ec8e3" style="border:1px solid ${cellBorder};padding:7px 10px;font-size:13px;background-color:#7ec8e3;color:#000000;font-weight:800;text-align:left;">GRAND TOTAL</td>
                <td bgcolor="#7ec8e3" style="border:1px solid ${cellBorder};padding:7px 10px;font-size:14.5px;background-color:#7ec8e3;color:#000000;font-weight:800;text-align:center;">${D.escapeHtml(D.formatNumber(g6Totals.grandTotal, 1))}</td>
                <td bgcolor="#7ec8e3" style="border:1px solid ${cellBorder};padding:7px 10px;font-size:12px;background-color:#7ec8e3;color:#000000;font-weight:700;text-align:left;">Day 8AM-8PM (${D.escapeHtml(g6.day.team || "A")}): ${D.escapeHtml(D.formatNumber(g6Totals.dayTotal, 1))} · Night 8PM-8AM (${D.escapeHtml(g6.night.team || "B")}): ${D.escapeHtml(D.formatNumber(g6Totals.nightTotal, 1))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }

    const blockersClean = String(shiftRec.blockersAdo || "").replace(/\r\n?/g, "\n").trim();
    const blockersImgs = Array.isArray(shiftRec.blockersAdoImages)
      ? shiftRec.blockersAdoImages.filter(
          (img) => img && typeof img.dataUrl === "string" && img.dataUrl.startsWith("data:image/")
        )
      : [];
    const blockersImgsHtml = blockersImgs
      .map(
        (img, idx) =>
          `<div style="margin-top:10px;"><img src="${D.escapeHtml(img.dataUrl)}" alt="${D.escapeHtml(img.name || `Image ${idx + 1}`)}" style="display:block;max-width:100%;height:auto;border:1px solid ${cellBorder};border-radius:6px;" /></div>`
      )
      .join("");
    const blockersInnerHtml =
      blockersClean || blockersImgsHtml
        ? `${blockersClean ? `<div style="white-space:pre-wrap;">${D.escapeHtml(blockersClean)}</div>` : ""}${blockersImgsHtml}`
        : `<span style="color:${textMuted};font-style:italic;">None</span>`;
    const blockersHtml = `
      <div style="margin-top:18px;">
        <div style="font-size:15px;font-weight:800;letter-spacing:0.01em;margin:0 0 3px;color:${textMain};">BLOCKERS &amp; ADO</div>
        <div style="font-size:13px;font-style:italic;color:${textMuted};margin:0 0 8px;">Blocker | Escalation | ADO</div>
        <div style="border:1px solid ${cardBorder};border-radius:8px;padding:12px 14px;background-color:${cardBg};color:${textMain};font-size:13.5px;line-height:1.55;">${blockersInnerHtml}</div>
      </div>
    `;

    let slotMapHtml = "";
    if (opts.includeSlotMap) {
      const slotMap = getGen6SlotMap();
      const sc = D.calcGen6SlotCounts(slotMap);
      const renderedImg = renderGen6SlotMapImageDataUrl(slotMap);

      let slotGridContentHtml = "";
      if (renderedImg && renderedImg.dataUrl) {
        slotGridContentHtml = `
          <div>
            <img src="${renderedImg.dataUrl}"
                 alt="GEN6 Rack Slot Map (${sc.total} Slots — All ${slotMap.racks.length} Racks)"
                 width="920"
                 style="display:block;width:100%;max-width:100%;height:auto;border:1px solid #334155;border-radius:4px;background-color:#ffffff;" />
          </div>
        `;
      } else {
        const slotEmailStyles = {
          gen6: { bg: "#ffc000", fg: "#000000", text: "Gen6" },
          damage_pin: { bg: "#ef4444", fg: "#ffffff", text: "Damage Pin" },
          damage_rail: { bg: "#fca5a5", fg: "#7f1d1d", text: "Damage Rail" },
          failure_no_damage: { bg: "#ffff00", fg: "#000000", text: "100% Fail" },
          under_hq: { bg: "#00b0f0", fg: "#000000", text: "Under HQ" },
        };
        const rackIdHdrs = slotMap.racks
          .map(
            (r) =>
              `<th bgcolor="#ffffff" style="border:1px solid #334155;padding:4px 5px;font-size:10.5px;font-weight:800;text-align:center;background-color:#ffffff;color:#000000;white-space:nowrap;">${D.escapeHtml(r.id)}</th>`
          )
          .join("");
        const rackSnHdrs = slotMap.racks
          .map(
            (r) =>
              `<th bgcolor="#f8fafc" style="border:1px solid #334155;padding:3px 4px;font-size:9.5px;font-weight:600;text-align:center;background-color:#f8fafc;color:#1e293b;white-space:nowrap;">${D.escapeHtml(r.serial || "")}</th>`
          )
          .join("");
        const gapCellsHtml = slotMap.racks
          .map(() => `<td bgcolor="#ffffff" style="border-left:1px solid #334155;border-right:1px solid #334155;height:6px;padding:0;background-color:#ffffff;font-size:1px;line-height:6px;">&nbsp;</td>`)
          .join("");
        const slotBodyRows = [];
        slotMap.positions.forEach((pos, pIdx) => {
          const rowCells = slotMap.racks
            .map((r) => {
              const st = (slotMap.slots[r.id] && slotMap.slots[r.id][pos]) || "gen6";
              const styleObj = slotEmailStyles[st] || slotEmailStyles.gen6;
              return `<td bgcolor="${styleObj.bg}" style="border:1px solid #334155;padding:3px 4px;font-size:10px;font-weight:700;text-align:center;background-color:${styleObj.bg};color:${styleObj.fg};white-space:nowrap;">${D.escapeHtml(styleObj.text)}</td>`;
            })
            .join("");
          slotBodyRows.push(`
            <tr>
              <td bgcolor="#f1f5f9" style="border:1px solid #334155;padding:3px 6px;font-size:10.5px;font-weight:800;text-align:center;background-color:#f1f5f9;color:#000000;white-space:nowrap;">${D.escapeHtml(pos)}</td>
              ${rowCells}
            </tr>
          `);
          if ((pIdx + 1) % 4 === 0 && pIdx < slotMap.positions.length - 1) {
            slotBodyRows.push(`
              <tr>
                <td bgcolor="#e2e8f0" style="border-left:1px solid #334155;border-right:1px solid #334155;height:6px;padding:0;background-color:#e2e8f0;font-size:1px;line-height:6px;">&nbsp;</td>
                ${gapCellsHtml}
              </tr>
            `);
          }
        });
        slotGridContentHtml = `
          <div style="overflow-x:auto;">
            <table border="1" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;background-color:#ffffff;">
              <thead>
                <tr>
                  <th rowspan="2" bgcolor="#ffff00" style="border:1px solid #334155;padding:4px 6px;font-size:11px;font-weight:800;text-align:center;background-color:#ffff00;color:#000000;white-space:nowrap;">Position</th>
                  ${rackIdHdrs}
                </tr>
                <tr>
                  ${rackSnHdrs}
                </tr>
              </thead>
              <tbody>
                ${slotBodyRows.join("")}
              </tbody>
            </table>
          </div>
        `;
      }

      const sumThStyle = `border:1px solid ${cellBorder};padding:6px 8px;font-size:11.5px;font-weight:800;text-align:center;`;
      const sumTdStyle = `border:1px solid ${cellBorder};padding:6px 8px;font-size:13.5px;font-weight:800;text-align:center;`;

      slotMapHtml = `
        <div style="margin-top:18px;">
          <div style="font-size:15px;font-weight:800;letter-spacing:0.01em;margin:0 0 8px;color:${textMain};">GEN6 RACK SLOT MAP (${sc.total} Slots)</div>
          <div style="border:1px solid ${cardBorder};border-radius:8px;padding:12px;background-color:${cardBg};">
            <table border="1" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;margin-bottom:10px;">
              <thead>
                <tr>
                  <th bgcolor="#334155" style="${sumThStyle}background-color:#334155;color:#ffffff;">Total Slot</th>
                  <th bgcolor="#16a34a" style="${sumThStyle}background-color:#16a34a;color:#ffffff;">Available Slot</th>
                  <th bgcolor="#ffc000" style="${sumThStyle}background-color:#ffc000;color:#000000;">GEN6 (Good Slot)</th>
                  <th bgcolor="#00b0f0" style="${sumThStyle}background-color:#00b0f0;color:#000000;">Under HQ</th>
                  <th bgcolor="#ef4444" style="${sumThStyle}background-color:#ef4444;color:#ffffff;">Damage Pin</th>
                  <th bgcolor="#fca5a5" style="${sumThStyle}background-color:#fca5a5;color:#7f1d1d;">Damage Rail</th>
                  <th bgcolor="#ffff00" style="${sumThStyle}background-color:#ffff00;color:#000000;">100% failure NO DAMAGE</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td bgcolor="${cellBg}" style="${sumTdStyle}background-color:${cellBg};color:${textMain};">${sc.total}</td>
                  <td bgcolor="${cellBg}" style="${sumTdStyle}background-color:${cellBg};color:${gapOk};">${sc.usableSlots}</td>
                  <td bgcolor="${cellBg}" style="${sumTdStyle}background-color:${cellBg};color:${textMain};">${sc.gen6}</td>
                  <td bgcolor="${cellBg}" style="${sumTdStyle}background-color:${cellBg};color:${textMain};">${sc.under_hq}</td>
                  <td bgcolor="${cellBg}" style="${sumTdStyle}background-color:${cellBg};color:${gapRed};">${sc.damage_pin}</td>
                  <td bgcolor="${cellBg}" style="${sumTdStyle}background-color:${cellBg};color:${textMain};">${sc.damage_rail}</td>
                  <td bgcolor="${cellBg}" style="${sumTdStyle}background-color:${cellBg};color:${textMain};">${sc.failure_no_damage}</td>
                </tr>
              </tbody>
            </table>
            ${slotGridContentHtml}
          </div>
        </div>
      `;
    }

    let handoverHtml = "";
    if (opts.includeHandover !== false) {
      const handoverTarget =
        shiftRec.handoverTo === "DAY SHIFT" || shiftRec.handoverTo === "NIGHT SHIFT"
          ? shiftRec.handoverTo
          : shiftKey === "night"
          ? "DAY SHIFT"
          : "NIGHT SHIFT";
      const handoverClean = String(shiftRec.handoverText || "").replace(/\r\n?/g, "\n").trim();
      const handoverInnerHtml = buildHandoverListHtml(handoverClean, textMain, textMuted);
      handoverHtml = `
        <div style="margin-top:18px;">
          <div style="font-size:15px;font-weight:800;letter-spacing:0.01em;margin:0 0 8px;color:${textMain};">HAND OVER TASK TO ${D.escapeHtml(handoverTarget)}</div>
          <div style="border:1px solid ${cardBorder};border-radius:8px;padding:12px 14px;background-color:${cardBg};color:${textMain};font-size:13.5px;line-height:1.6;">${handoverInnerHtml}</div>
        </div>
      `;
    }

    return `
      <div style="font-family:Arial,Helvetica,sans-serif;color:${textMain};background-color:${bgWrap};padding:14px;border-radius:8px;">
        <div style="font-size:15px;font-weight:800;letter-spacing:0.01em;margin:0 0 4px;">SHIFT REPORT - TEST OPERATIONS</div>
        <div style="font-size:13.5px;margin:0 0 6px;">Date: ${D.escapeHtml(formatEmailShortDate(opts.dateIso))} Shift: ${D.escapeHtml(opts.shiftGroup)} (${D.escapeHtml(shiftMeta.label)} · ${D.escapeHtml(shiftMeta.timeRange)})</div>
        <div style="font-size:14px;font-weight:800;margin:0 0 3px;">PRETEST RACK OUTPUT</div>
        <div style="font-size:13px;font-style:italic;color:${textMuted};margin:0 0 14px;">Plan vs Actual | Gap | Main cause of gap (if any)</div>
        ${causeHtml}

        <div style="border:1px solid ${cardBorder};border-radius:8px;padding:12px;background-color:${cardBg};margin-bottom:16px;">
          <div style="font-size:14px;font-weight:700;color:${textMain};margin-bottom:8px;">Daily Report AWS — ${D.escapeHtml(D.formatDateDisplay(opts.dateIso))} (${D.escapeHtml(shiftMeta.label)} · ${D.escapeHtml(shiftMeta.shortTime)})</div>
          <table border="1" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;">
            <thead>
              <tr>
                <th bgcolor="#ffff00" style="${thBase}background-color:#ffff00;color:#000000;width:24%;">TETON3PDS</th>
                <th bgcolor="#bdd7ee" style="${thBase}background-color:#bdd7ee;color:#000000;width:14%;">Capacity</th>
                <th bgcolor="#5b9bd5" style="${thBase}background-color:#5b9bd5;color:#000000;width:14%;">Plan</th>
                <th bgcolor="#22c55e" style="${thBase}background-color:#22c55e;color:#000000;width:16%;">Actual</th>
                <th bgcolor="#ffc000" style="${thBase}background-color:#ffc000;color:#000000;width:14%;">GAP</th>
                <th bgcolor="#38761d" style="${thBase}background-color:#38761d;color:#ffffff;width:18%;">Percentage</th>
              </tr>
            </thead>
            <tbody>
              ${shiftRec.tetonRows.map((r) => renderMainRow(r, 0)).join("")}
              ${blankRow6}
              ${nonTetonHeader6}
              ${shiftRec.nonTetonRows.map((r) => renderMainRow(r, 1)).join("")}
              ${blankRow6}
            </tbody>
          </table>
        </div>

        <div style="border:1px solid ${cardBorder};border-radius:8px;padding:12px;background-color:${cardBg};">
          <table border="1" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;">
            <thead>
              <tr>
                <th bgcolor="#ffff00" style="${thBase}background-color:#ffff00;color:#000000;width:24%;">TETON3PDS</th>
                <th bgcolor="#bdd7ee" style="${thBase}background-color:#bdd7ee;color:#000000;width:13%;">Capacity</th>
                <th bgcolor="#5b9bd5" style="${thBase}background-color:#5b9bd5;color:#000000;width:17%;">Current Testing</th>
                <th bgcolor="#22c55e" style="${thBase}background-color:#22c55e;color:#000000;width:15%;">Pending Retest</th>
                <th bgcolor="#ffc000" style="${thBase}background-color:#ffc000;color:#000000;width:16%;">Pending POT / WT</th>
                <th bgcolor="#38761d" style="${thBase}background-color:#38761d;color:#ffffff;width:15%;">RN / Failed blade</th>
              </tr>
            </thead>
            <tbody>
              ${ts.tetonRows.map(renderTsRow).join("")}
              ${blankRow6}
              ${nonTetonHeader6}
              ${ts.nonTetonRows.map(renderTsRow).join("")}
              ${blankRow6}
            </tbody>
          </table>
        </div>
        ${gen6Html}
        ${blockersHtml}
        ${slotMapHtml}
        ${handoverHtml}
      </div>
    `.trim();
  }

  function formatHandoverLines(rawText, mode) {
    const lines = String(rawText || "")
      .replace(/\r\n?/g, "\n")
      .split("\n");
    let num = 0;
    return lines
      .map((line) => {
        const stripped = line.replace(/^\s*(?:[•\-\*]\s+|\d+[\.\)]\s+)/, "").trimEnd();
        if (!stripped.trim()) return "";
        if (mode === "bullet") return `• ${stripped.trimStart()}`;
        if (mode === "numbered") {
          num += 1;
          return `${num}. ${stripped.trimStart()}`;
        }
        return stripped.trimStart();
      })
      .join("\n");
  }

  function buildHandoverListHtml(rawText, textMain, textMuted) {
    const clean = String(rawText || "").replace(/\r\n?/g, "\n").trim();
    if (!clean) {
      return `<span style="color:${textMuted};font-style:italic;">None</span>`;
    }
    const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean);
    const allBullet = lines.every((l) => /^[•\-\*]\s+/.test(l));
    const allNumbered = lines.every((l) => /^\d+[\.\)]\s+/.test(l));
    if (allBullet) {
      const items = lines
        .map((l) => `<li style="margin:3px 0;color:${textMain};">${D.escapeHtml(l.replace(/^[•\-\*]\s+/, ""))}</li>`)
        .join("");
      return `<ul style="margin:0;padding-left:20px;color:${textMain};">${items}</ul>`;
    }
    if (allNumbered) {
      const items = lines
        .map((l) => `<li style="margin:3px 0;color:${textMain};">${D.escapeHtml(l.replace(/^\d+[\.\)]\s+/, ""))}</li>`)
        .join("");
      return `<ol style="margin:0;padding-left:22px;color:${textMain};">${items}</ol>`;
    }
    return `<div style="white-space:pre-wrap;color:${textMain};">${D.escapeHtml(clean)}</div>`;
  }

  function buildDailyReportEmailPlainText(report, opts) {
    const shiftKey = opts.shiftKey === "night" ? "night" : "day";
    const shiftMeta = D.getDailyAwsShiftMeta(shiftKey);
    const shiftRec = D.getDailyAwsShiftRecord(report, shiftKey);
    const ts = D.ensureDailyAwsTestingStatus(report, shiftKey);
    const lines = [
      "SHIFT REPORT - TEST OPERATIONS",
      `Date: ${formatEmailShortDate(opts.dateIso)} Shift: ${opts.shiftGroup} (${shiftMeta.label} · ${shiftMeta.timeRange})`,
      "PRETEST RACK OUTPUT",
      "Plan vs Actual | Gap | Main cause of gap (if any)",
    ];
    const causeClean = String(opts.causeText || "").replace(/\r\n?/g, "\n").trim();
    if (causeClean) {
      lines.push("", causeClean);
    }
    lines.push(
      "",
      `Daily Report AWS — ${D.formatDateDisplay(opts.dateIso)} (${shiftMeta.label})`,
      ["TETON3PDS", "Capacity", "Plan", "Actual", "GAP", "Percentage"].join("\t")
    );
    shiftRec.tetonRows.forEach((r) => {
      const m = D.calcDailyAwsRowMetrics(r, 0);
      const act = r.actual === "" || r.actual === null || r.actual === undefined ? "0" : r.actual;
      lines.push([r.name, r.capacity, r.plan, act, D.formatNumber(m.gap, 1), m.pctDisplay].join("\t"));
    });
    lines.push("", "Non-TETON");
    shiftRec.nonTetonRows.forEach((r) => {
      const m = D.calcDailyAwsRowMetrics(r, 1);
      const act = r.actual === "" || r.actual === null || r.actual === undefined ? "0" : r.actual;
      lines.push([r.name, r.capacity, r.plan, act, D.formatNumber(m.gap, 1), m.pctDisplay].join("\t"));
    });
    lines.push(
      "",
      "Testing & Pending Status",
      ["TETON3PDS", "Capacity", "Current Testing", "Pending Retest", "Pending POT / WT", "RN / Failed blade"].join("\t")
    );
    const fmtOpt = (v) => (v === "" || v === null || v === undefined ? "" : String(v));
    ts.tetonRows.forEach((r) => {
      lines.push([r.name, fmtOpt(r.capacity), fmtOpt(r.currentTesting), fmtOpt(r.pendingRetest), fmtOpt(r.pendingPotWt), fmtOpt(r.rnFailedBlade)].join("\t"));
    });
    lines.push("", "Non-TETON");
    ts.nonTetonRows.forEach((r) => {
      lines.push([r.name, fmtOpt(r.capacity), fmtOpt(r.currentTesting), fmtOpt(r.pendingRetest), fmtOpt(r.pendingPotWt), fmtOpt(r.rnFailedBlade)].join("\t"));
    });
    if (opts.includeGen6) {
      const g6 = D.ensureDailyAwsGen6(report);
      const g6Shift = g6[shiftKey];
      const g6Totals = D.calcGen6Totals(report);
      const activeTotal = shiftKey === "night" ? g6Totals.nightTotal : g6Totals.dayTotal;
      const g6Team = g6Shift.team || opts.shiftGroup || (shiftKey === "night" ? "B" : "A");
      lines.push(
        "",
        [`DATE: ${D.formatDateDisplay(opts.dateIso)}`, "Gen 6", ""].join("\t"),
        [`${shiftMeta.label} (${shiftMeta.shortTime}) : ${g6Team}`, "GEN6", "FAILURE ENCOUNTER / ISSUE"].join("\t"),
        ["HOUR", g6Shift.partNo || "B91.11X01.001N / B91.11X01.001P", "Remarks / Movement"].join("\t")
      );
      (g6Shift.hours || []).forEach((h) => {
        lines.push([h.hour, fmtOpt(h.value), h.remarks || ""].join("\t"));
      });
      lines.push(["TOTAL", D.formatNumber(activeTotal, 1), `${shiftMeta.label} (${shiftMeta.shortTime}) · Group ${g6Team}`].join("\t"));
      lines.push([
        "GRAND TOTAL",
        D.formatNumber(g6Totals.grandTotal, 1),
        `Day 8AM-8PM (${g6.day.team || "A"}): ${D.formatNumber(g6Totals.dayTotal, 1)} · Night 8PM-8AM (${g6.night.team || "B"}): ${D.formatNumber(g6Totals.nightTotal, 1)}`,
      ].join("\t"));
    }
    const blockersPlain = String(shiftRec.blockersAdo || "").replace(/\r\n?/g, "\n").trim();
    lines.push(
      "",
      "BLOCKERS & ADO",
      "Blocker | Escalation | ADO",
      blockersPlain || "None"
    );
    if (opts.includeSlotMap) {
      const slotMap = getGen6SlotMap();
      const sc = D.calcGen6SlotCounts(slotMap);
      lines.push(
        "",
        `GEN6 RACK SLOT MAP (${sc.total} Slots)`,
        ["Total Slot", sc.total, "Available Slot (Total - Damage)", sc.usableSlots].join("\t"),
        ["GEN6 (Good Slot)", sc.gen6, "Under HQ", sc.under_hq].join("\t"),
        ["Damage Pin", sc.damage_pin, "Damage Rail", sc.damage_rail, "100% failure NO DAMAGE", sc.failure_no_damage].join("\t"),
        ["Position", ...slotMap.racks.map((r) => r.id)].join("\t"),
        ["Serial No.", ...slotMap.racks.map((r) => r.serial || "")].join("\t")
      );
      slotMap.positions.forEach((pos) => {
        const vals = slotMap.racks.map((r) =>
          getGen6SlotStatusLabel((slotMap.slots[r.id] && slotMap.slots[r.id][pos]) || "gen6")
        );
        lines.push([pos, ...vals].join("\t"));
      });
    }
    if (opts.includeHandover !== false) {
      const handoverTargetPlain =
        shiftRec.handoverTo === "DAY SHIFT" || shiftRec.handoverTo === "NIGHT SHIFT"
          ? shiftRec.handoverTo
          : shiftKey === "night"
          ? "DAY SHIFT"
          : "NIGHT SHIFT";
      const handoverPlain = String(shiftRec.handoverText || "").replace(/\r\n?/g, "\n").trim();
      lines.push(
        "",
        `HAND OVER TASK TO ${handoverTargetPlain}`,
        handoverPlain || "None"
      );
    }
    return lines.join("\n");
  }

  function getCurrentEmailGenPayload() {
    const shiftKey = ui.dailyAwsShift === "night" ? "night" : "day";
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const shiftGroup = getEmailGenShiftGroup(report, shiftKey);
    const opts = {
      dateIso: ui.dailyAwsDate,
      shiftKey,
      shiftGroup,
      theme: ui.emailGenTheme === "light" ? "light" : "dark",
      includeGen6: Boolean(ui.emailGenIncludeGen6),
      includeSlotMap: Boolean(ui.emailGenIncludeSlotMap),
      includeHandover: Boolean(ui.emailGenIncludeHandover),
      causeText: ui.emailGenCause || "",
    };
    return {
      subject: buildEmailReportSubject(opts.dateIso, opts.shiftKey),
      html: buildDailyReportEmailHtml(report, opts),
      plainText: buildDailyReportEmailPlainText(report, opts),
      opts,
    };
  }

  function copyRichEmailToClipboard(html, plainText) {
    const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><!--StartFragment-->${html}<!--EndFragment--></body></html>`;

    const runCopyEventFallback = () => {
      let handled = false;
      const onCopy = (ev) => {
        if (ev.clipboardData) {
          ev.clipboardData.setData("text/html", fullHtml);
          ev.clipboardData.setData("text/plain", plainText);
          ev.preventDefault();
          handled = true;
        }
      };
      document.addEventListener("copy", onCopy, true);
      let ok = false;
      let tempAnchor = null;
      try {
        const canvas = $("emailGenPreviewCanvas");
        const targetNode =
          canvas && canvas.offsetParent !== null ? canvas : null;
        const sel = window.getSelection();
        const range = document.createRange();
        if (targetNode) {
          range.selectNodeContents(targetNode);
        } else {
          tempAnchor = document.createElement("span");
          tempAnchor.textContent = "copy";
          tempAnchor.style.position = "fixed";
          tempAnchor.style.top = "0";
          tempAnchor.style.left = "0";
          tempAnchor.style.fontSize = "1px";
          tempAnchor.style.color = "transparent";
          document.body.appendChild(tempAnchor);
          range.selectNodeContents(tempAnchor);
        }
        sel.removeAllRanges();
        sel.addRange(range);
        ok = document.execCommand("copy");
        sel.removeAllRanges();
      } catch {
        ok = false;
      } finally {
        if (tempAnchor) tempAnchor.remove();
        document.removeEventListener("copy", onCopy, true);
      }
      if (ok || handled) {
        showToast("Copied generated report! Paste directly (Ctrl + V) into Outlook, Gmail, or Teams.", "success");
      } else {
        fallbackCopyText(plainText);
      }
    };

    if (navigator.clipboard && window.ClipboardItem && window.isSecureContext) {
      const item = new ClipboardItem({
        "text/html": new Blob([fullHtml], { type: "text/html" }),
        "text/plain": new Blob([plainText], { type: "text/plain" }),
      });
      navigator.clipboard
        .write([item])
        .then(() => {
          showToast("Copied generated report! Paste directly (Ctrl + V) into Outlook, Gmail, or Teams.", "success");
        })
        .catch(() => runCopyEventFallback());
    } else {
      runCopyEventFallback();
    }
  }

  function renderEmailGenerateView() {
    const shiftKey = ui.dailyAwsShift === "night" ? "night" : "day";
    const shiftMeta = D.getDailyAwsShiftMeta(shiftKey);
    const report = getDailyAwsReport(ui.dailyAwsDate, false);
    const group = getEmailGenShiftGroup(report, shiftKey);

    if ($("emailGenDateInput")) $("emailGenDateInput").value = ui.dailyAwsDate;
    if ($("emailGenGroupSelect")) $("emailGenGroupSelect").value = group;
    if ($("emailGenThemeSelect")) $("emailGenThemeSelect").value = ui.emailGenTheme;
    if ($("emailGenIncludeGen6")) $("emailGenIncludeGen6").checked = Boolean(ui.emailGenIncludeGen6);
    if ($("emailGenIncludeSlotMap")) $("emailGenIncludeSlotMap").checked = Boolean(ui.emailGenIncludeSlotMap);
    if ($("emailGenIncludeHandover")) $("emailGenIncludeHandover").checked = Boolean(ui.emailGenIncludeHandover);
    if ($("emailGenCauseInput") && $("emailGenCauseInput").value !== ui.emailGenCause) {
      $("emailGenCauseInput").value = ui.emailGenCause;
    }

    document.querySelectorAll("#emailGenShiftSwitcher [data-email-shift]").forEach((btn) => {
      const isMatch = btn.dataset.emailShift === shiftKey;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
    });

    const badge = $("emailGenShiftBadge");
    if (badge) {
      const icon = shiftKey === "night" ? "🌙" : "☀";
      badge.textContent = `${icon} ${shiftMeta.label} · ${shiftMeta.timeRange}`;
      badge.classList.toggle("is-day", shiftKey === "day");
      badge.classList.toggle("is-night", shiftKey === "night");
    }

    const payload = getCurrentEmailGenPayload();
    if ($("emailGenSubjectText")) {
      $("emailGenSubjectText").textContent = payload.subject;
    }
    const shell = $("emailGenPreviewShell");
    if (shell) {
      shell.classList.toggle("is-light", ui.emailGenTheme === "light");
    }
    const canvas = $("emailGenPreviewCanvas");
    if (canvas) {
      canvas.innerHTML = payload.html;
    }
  }

  function renderCurrentView() {
    if (ui.view === "dashboard") renderDashboard();
    else if (ui.view === "hq-aws-blade") renderHqAwsBladeView();
    else if (ui.view === "employees") renderEmployeesView();
    else if (ui.view === "record") renderRecordView();
    else if (ui.view === "reports") renderReportsView();
    else if (ui.view === "aws-project") renderAwsProjectView();
    else if (ui.view === "daily-report-aws") renderDailyAwsView();
    else if (ui.view === "email-generate") renderEmailGenerateView();
    else if (ui.view === "teton3pds-l11") renderTeton3L11View();
    else if (ui.view === "non-teton-rack") renderNonTetonRackView();
  }

  function refreshAll() {
    if (!applyAccessControls()) return;
    populateSelectOptions();
    renderSidebar();
    switchView(ui.view, { employeeId: ui.activeEmployeeId });
  }

  function wireDialogLightDismiss(dialogEl) {
    dialogEl.addEventListener("click", (e) => {
      if (e.target === dialogEl) {
        dialogEl.close();
      }
    });
  }

  function bindEvents() {
    // Auth Screen (Login & Register)
    document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchAuthTab(btn.dataset.authTab));
    });
    $("loginForm").addEventListener("submit", handleLoginSubmit);
    $("registerForm").addEventListener("submit", handleRegisterSubmit);
    $("authThemeToggleBtn").addEventListener("click", toggleTheme);
    $("forgotPwdLink").addEventListener("click", () => {
      const note = $("forgotPwdNote");
      if (note) note.hidden = !note.hidden;
    });
    $("fillAdminBtn").addEventListener("click", () => {
      const admin =
        state.employees.find((e) => e.roleType === "admin") ||
        D.createDefaultAdminAccount();
      $("loginAccountId").value = admin.code;
      $("loginPassword").value = admin.password;
      $("loginAccountId").focus();
    });

    // Reusable Password Show/Hide Buttons
    document.querySelectorAll("[data-toggle-pwd]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = $(btn.dataset.togglePwd);
        if (!input) return;
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.textContent = show ? "Hide" : "Show";
      });
    });

    // Sign Out & Change Password
    $("topbarSignOutBtn").addEventListener("click", handleSignOut);
    $("changePasswordForm").addEventListener("submit", handleChangePasswordSubmit);

    // Account Role Selector in Modal
    $("empRoleType").addEventListener("change", () => {
      const isAdminRole = $("empRoleType").value === "admin";
      const existing = $("empIdField").value
        ? getEmployeeById($("empIdField").value)
        : null;
      renderModalPermissionsGrid(
        existing ? existing.permissions : D.createEmptyPermissions(),
        isAdminRole
      );
    });

    // Primary Navigation
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchView(btn.dataset.view, { employeeId: null });
      });
    });

    // Mobile Sidebar
    $("openSidebarBtn").addEventListener("click", openMobileSidebar);
    $("closeSidebarBtn").addEventListener("click", closeMobileSidebar);
    $("sidebarBackdrop").addEventListener("click", closeMobileSidebar);

    // Theme Toggle
    $("themeToggleBtn").addEventListener("click", toggleTheme);

    // Topbar Quick Actions
    $("quickAddEmployeeBtn").addEventListener("click", () => openEmployeeModal());

    // Sidebar Backup / Import / Reset
    $("backupJsonBtn").addEventListener("click", () => {
      D.exportJsonBackup(state);
      showToast("Downloaded JSON backup.", "success");
    });

    $("importJsonInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = D.parseJsonBackup(String(reader.result || ""));
          state = imported;
          D.saveState(state);
          ui.activeEmployeeId = null;
          refreshAll();
          showToast(
            `Imported ${state.employees.length} profiles and ${state.records.length} records.`,
            "success"
          );
        } catch (err) {
          showToast(err.message || "Failed to import JSON file.", "danger");
        }
        e.target.value = "";
      };
      reader.readAsText(file);
    });

    $("resetDemoBtn").addEventListener("click", () => {
      if (
        !window.confirm(
          "Reset all accounts and AWS report data back to the built-in demo dataset?"
        )
      ) {
        return;
      }
      state = D.resetState();
      ui.activeEmployeeId = null;
      ui.awsWeekStart = D.getFridayStartIso(new Date());
      ui.awsSelectedDay = "fri";
      ui.awsChartMode = getAwsGraphSettings().defaultMode;
      ui.dailyAwsDate = D.getTodayIso();
      refreshAll();
      showToast("Restored built-in sample data.", "success");
    });

    // Dashboard filters & toggles (AWS 4 Projects)
    $("dashWeekFilter").addEventListener("change", () => {
      ui.dashWeekStart = $("dashWeekFilter").value;
      renderDashboard();
    });

    $("dashProjectFilter").addEventListener("change", () => {
      ui.dashProjectId = $("dashProjectFilter").value;
      renderDashboard();
    });

    $("dashMetricFilter").addEventListener("change", () => {
      ui.dashMode = $("dashMetricFilter").value;
      renderDashboard();
    });

    $("dashResetFiltersBtn").addEventListener("click", () => {
      ui.dashWeekStart = D.getFridayStartIso(new Date());
      ui.dashProjectId = "all";
      ui.dashMode = "input";
      renderDashboard();
    });

    $("dashPrintBtn").addEventListener("click", triggerPrintReport);
    $("viewAllEmployeesBtn").addEventListener("click", () => {
      ui.awsWeekStart = ui.dashWeekStart;
      switchView("aws-project", { projectId: ui.dashProjectId });
    });

    document.querySelectorAll("[data-dash-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.dashMode = btn.dataset.dashMode;
        renderDashboard();
      });
    });

    // Employee Directory filters
    $("empSearchInput").addEventListener("input", renderEmployeeDirectory);
    $("empDeptFilter").addEventListener("change", renderEmployeeDirectory);
    $("empStatusFilter").addEventListener("change", renderEmployeeDirectory);
    $("dirAddEmployeeBtn").addEventListener("click", () => openEmployeeModal());

    // Employee Detail actions
    $("backToDirectoryBtn").addEventListener("click", () => {
      ui.activeEmployeeId = null;
      $("pageTitle").textContent = VIEW_META.employees.title;
      $("pageSubtitle").textContent = VIEW_META.employees.subtitle;
      renderEmployeesView();
    });
    $("profileEditBtn").addEventListener("click", () =>
      openEmployeeModal(ui.activeEmployeeId)
    );
    $("profileExportCsvBtn").addEventListener("click", () =>
      exportSingleEmployeeCsv(ui.activeEmployeeId)
    );
    $("profileDeleteBtn").addEventListener("click", () =>
      deleteEmployee(ui.activeEmployeeId)
    );
    $("profileHistoryCategoryFilter").addEventListener("change", () => {
      if (ui.activeEmployeeId) renderEmployeeDetail(ui.activeEmployeeId);
    });

    // Inline Record Form
    $("recEmployee").addEventListener("change", syncInlineRecordDefaults);
    $("recCategory").addEventListener("change", syncInlineRecordDefaults);
    $("recUnit").addEventListener("input", () => {
      const u = $("recUnit").value.trim() || "val";
      $("recUnitDisplay").textContent = u;
      $("recTargetUnitDisplay").textContent = u;
    });
    $("recDate").addEventListener("change", () => {
      if ($("recDate").value) {
        $("recPeriod").value = D.getMonthLabel($("recDate").value);
      }
    });
    ["recActual", "recTarget"].forEach((id) => {
      $(id).addEventListener("input", () => {
        updateAttainmentPreview(
          $("recActual").value,
          $("recTarget").value,
          $("inlineAttainmentPreview")
        );
      });
    });

    $("inlineRecordForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const ok = validateAndSaveRecord({
        id: "",
        employeeId: $("recEmployee").value,
        category: $("recCategory").value,
        customName: $("recCustomName").value,
        actual: $("recActual").value,
        target: $("recTarget").value,
        unit: $("recUnit").value,
        date: $("recDate").value,
        period: $("recPeriod").value,
        notes: $("recNotes").value,
      });
      if (ok) {
        $("recActual").value = "";
        $("recNotes").value = "";
        updateAttainmentPreview("", $("recTarget").value, $("inlineAttainmentPreview"));
      }
    });

    $("inlineRecordForm").addEventListener("reset", () => {
      setTimeout(() => {
        $("recDate").value = D.getTodayIso();
        $("recPeriod").value = D.getMonthLabel($("recDate").value);
        syncInlineRecordDefaults();
      }, 0);
    });

    // Reports View filters, sorting, mode & exports
    ["repSearchInput"].forEach((id) =>
      $(id).addEventListener("input", renderReportsView)
    );
    [
      "repEmployeeFilter",
      "repCategoryFilter",
      "repStatusFilter",
      "repDateFrom",
      "repDateTo",
    ].forEach((id) => $(id).addEventListener("change", renderReportsView));

    $("repClearFiltersBtn").addEventListener("click", () => {
      $("repSearchInput").value = "";
      $("repEmployeeFilter").value = "all";
      $("repCategoryFilter").value = "all";
      $("repStatusFilter").value = "all";
      $("repDateFrom").value = "";
      $("repDateTo").value = "";
      renderReportsView();
    });

    document.querySelectorAll("[data-report-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.reportMode = btn.dataset.reportMode;
        document.querySelectorAll("[data-report-mode]").forEach((b) => {
          b.classList.toggle("active", b.dataset.reportMode === ui.reportMode);
        });
        renderReportsView();
      });
    });

    document.querySelectorAll("#detailedReportWrap th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        if (ui.reportSort.key === key) {
          ui.reportSort.dir = ui.reportSort.dir === "asc" ? "desc" : "asc";
        } else {
          ui.reportSort.key = key;
          ui.reportSort.dir = key === "date" || key === "attainment" ? "desc" : "asc";
        }
        renderReportsView();
      });
    });

    $("repExportCsvBtn").addEventListener("click", exportCurrentReportCsv);
    $("repPrintBtn").addEventListener("click", triggerPrintReport);

    // Modals: Close buttons & light-dismiss backdrop
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dlg = $(btn.dataset.closeModal);
        if (dlg) dlg.close();
      });
    });
    wireDialogLightDismiss($("employeeModal"));
    wireDialogLightDismiss($("kpiModal"));
    wireDialogLightDismiss($("lanShareModal"));
    if ($("menuOrderModal")) wireDialogLightDismiss($("menuOrderModal"));

    if ($("sidebarArrangeMenuBtn")) {
      $("sidebarArrangeMenuBtn").addEventListener("click", () => {
        if (!isCurrentUserAdmin()) {
          showToast("Only Administrator accounts can rearrange the sidebar menu.", "danger");
          return;
        }
        renderAdminMenuOrderLists();
        $("menuOrderModal").showModal();
      });
    }
    if ($("adminResetMenuOrderBtn")) {
      $("adminResetMenuOrderBtn").addEventListener("click", resetSidebarMenuOrder);
    }
    if ($("modalResetMenuOrderBtn")) {
      $("modalResetMenuOrderBtn").addEventListener("click", resetSidebarMenuOrder);
    }

    // Employee Form Submit
    $("employeeForm").addEventListener("submit", saveEmployeeFromForm);

    // Record Modal Form interactions
    $("modRecEmployee").addEventListener("change", () => {
      if (!$("modRecId").value) syncModalRecordDefaults();
    });
    $("modRecCategory").addEventListener("change", syncModalRecordDefaults);
    $("modRecUnit").addEventListener("input", () => {
      const u = $("modRecUnit").value.trim() || "val";
      $("modRecUnitTag").textContent = u;
      $("modRecTargetUnitTag").textContent = u;
    });
    $("modRecDate").addEventListener("change", () => {
      if ($("modRecDate").value) {
        $("modRecPeriod").value = D.getMonthLabel($("modRecDate").value);
      }
    });
    ["modRecActual", "modRecTarget"].forEach((id) => {
      $(id).addEventListener("input", () => {
        updateAttainmentPreview(
          $("modRecActual").value,
          $("modRecTarget").value,
          $("modalAttainmentPreview")
        );
      });
    });

    $("kpiModalForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const ok = validateAndSaveRecord({
        id: $("modRecId").value,
        employeeId: $("modRecEmployee").value,
        category: $("modRecCategory").value,
        customName: $("modRecCustomName").value,
        actual: $("modRecActual").value,
        target: $("modRecTarget").value,
        unit: $("modRecUnit").value,
        date: $("modRecDate").value,
        period: $("modRecPeriod").value,
        notes: $("modRecNotes").value,
      });
      if (ok) $("kpiModal").close();
    });

    // AWS Project (Friday -> Thursday) Events
    $("awsWeekSelect").addEventListener("change", () => {
      ui.awsWeekStart = $("awsWeekSelect").value;
      renderSidebar();
      renderAwsProjectView();
    });

    $("awsPrevWeekBtn").addEventListener("click", () => {
      ui.awsWeekStart = D.addDaysIso(ui.awsWeekStart, -7);
      renderSidebar();
      renderAwsProjectView();
    });

    $("awsNextWeekBtn").addEventListener("click", () => {
      ui.awsWeekStart = D.addDaysIso(ui.awsWeekStart, 7);
      renderSidebar();
      renderAwsProjectView();
    });

    $("awsCurrentWeekBtn").addEventListener("click", () => {
      jumpToAwsDate(D.getTodayIso());
    });

    $("awsJumpDateInput").addEventListener("change", () => {
      if ($("awsJumpDateInput").value) {
        jumpToAwsDate($("awsJumpDateInput").value);
      }
    });

    // Monday -> Sunday Graph Calendar & Series Events
    $("awsMonSunDateInput").addEventListener("change", () => {
      const val = $("awsMonSunDateInput").value;
      if (val && D.parseLocalDate(val)) {
        ui.awsMonSunSelectedDate = val;
        ui.awsMonSunStart = D.getMondayStartIso(val);
        renderAwsProjectView();
      }
    });

    $("awsMonSunPrevBtn").addEventListener("click", () => {
      ui.awsMonSunStart = D.addDaysIso(ui.awsMonSunStart, -7);
      ui.awsMonSunSelectedDate = ui.awsMonSunStart;
      renderAwsProjectView();
    });

    $("awsMonSunNextBtn").addEventListener("click", () => {
      ui.awsMonSunStart = D.addDaysIso(ui.awsMonSunStart, 7);
      ui.awsMonSunSelectedDate = ui.awsMonSunStart;
      renderAwsProjectView();
    });

    $("awsMonSunTodayBtn").addEventListener("click", () => {
      const today = D.getTodayIso();
      ui.awsMonSunSelectedDate = today;
      ui.awsMonSunStart = D.getMondayStartIso(today);
      renderAwsProjectView();
    });

    document.querySelectorAll("[data-aws-monsun-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.awsMonSunChartMode = btn.dataset.awsMonsunMode;
        document.querySelectorAll("[data-aws-monsun-mode]").forEach((b) => {
          b.classList.toggle("active", b.dataset.awsMonsunMode === ui.awsMonSunChartMode);
        });
        renderAwsProjectView();
      });
    });

    // Dashboard Monday -> Sunday Target Trend Events
    $("dashTrendDateInput").addEventListener("change", () => {
      const val = $("dashTrendDateInput").value;
      if (val && D.parseLocalDate(val)) {
        ui.dashTrendDate = val;
        renderDashboard();
      }
    });

    document.querySelectorAll("[data-dash-trend-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.dashTrendMode = btn.dataset.dashTrendMode;
        renderDashboard();
      });
    });

    function saveDashboardProjectTarget() {
      const pid = ui.dashProjectId;
      if (!pid || pid === "all") return;
      const settings = getAwsGraphSettings();
      const map = D.ensureAwsProjectTargets(settings);
      const tInp = Math.max(0, Number($("dashTargetInputVal").value) || 0);
      const tOut = Math.max(0, Number($("dashTargetOutputVal").value) || 0);
      map[pid] = { input: tInp, output: tOut };
      state.awsGraphSettings.projectTargets = map;
      D.saveState(state);
      renderDashboard();
    }

    $("dashTargetInputVal").addEventListener("change", saveDashboardProjectTarget);
    $("dashTargetOutputVal").addEventListener("change", saveDashboardProjectTarget);
    $("dashProjectNoteForm").addEventListener("submit", saveDashboardProjectNote);
    $("dashNoteCancelEditBtn").addEventListener("click", resetDashboardNoteForm);

    $("awsStatusDateInput").addEventListener("change", () => {
      const val = $("awsStatusDateInput").value;
      if (val && D.parseLocalDate(val)) {
        ui.awsStatusDate = val;
        renderAwsProjectView();
      }
    });

    document.querySelectorAll("[data-aws-chart-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.awsChartMode = btn.dataset.awsChartMode;
        document.querySelectorAll("[data-aws-chart-mode]").forEach((b) => {
          b.classList.toggle("active", b.dataset.awsChartMode === ui.awsChartMode);
        });
        renderAwsProjectView();
      });
    });

    document.querySelectorAll("[data-aws-project]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.awsProjectId = btn.dataset.awsProject;
        if (ui.awsProjectId !== "all") {
          ui.awsEditProjectId = ui.awsProjectId;
        }
        renderSidebar();
        renderAwsProjectView();
      });
    });

    $("awsBatchProjectSelect").addEventListener("change", () => {
      captureCurrentBatchInputsIntoDraft();
      renderAwsBatchRowsForProject($("awsBatchProjectSelect").value);
    });

    $("awsBatchCycleSelect").addEventListener("change", () => {
      captureCurrentBatchInputsIntoDraft();
      // Commit current cycle's unsaved draft edits into exact dates before switching cycle view
      const prevDays = getActiveBatchCycleDays();
      const prevStart = getActiveBatchWeekStart();
      if (ui.awsBatchDraft) {
        D.AWS_PROJECTS.forEach((p) => {
          const pDraft = ui.awsBatchDraft[p.id];
          if (!pDraft) return;
          prevDays.forEach((d) => {
            const cell = pDraft[d.key];
            if (cell) {
              setAwsCellByDate(D.addDaysIso(prevStart, d.offset), p.id, cell);
            }
          });
        });
      }
      rebuildBatchDraftForCycle($("awsBatchCycleSelect").value);
      renderAwsBatchRowsForProject(ui.awsBatchProjectId);
    });

    $("awsExportCsvBtn").addEventListener("click", exportAwsWeekCsv);
    $("awsPrintBtn").addEventListener("click", triggerPrintReport);

    // AWS Graph Data & Settings Modal Events
    $("awsGraphSettingsBtn").addEventListener("click", () =>
      openAwsGraphSettingsModal("data", "fri-thu")
    );
    wireDialogLightDismiss($("awsGraphSettingsModal"));

    document.querySelectorAll("[data-aws-set-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchAwsSettingsTab(btn.dataset.awsSetTab));
    });

    $("awsBatchClearBtn").addEventListener("click", () => {
      $("awsBatchDataBody")
        .querySelectorAll("tr[data-batch-day]")
        .forEach((tr) => {
          tr.querySelector('[data-batch-field="input"]').value = 0;
          tr.querySelector('[data-batch-field="inputComment"]').value = "";
          tr.querySelector('[data-batch-field="output"]').value = 0;
          tr.querySelector('[data-batch-field="outputComment"]').value = "";
        });
      captureCurrentBatchInputsIntoDraft();
      updateAwsBatchSummary();
      showToast("Cleared all 7 days for this project — click Save to apply.", "success");
    });

    function clearBatchNumsForCurrentProject(target) {
      $("awsBatchDataBody")
        .querySelectorAll("tr[data-batch-day]")
        .forEach((tr) => {
          if (target === "input" || target === "both") {
            tr.querySelector('[data-batch-field="input"]').value = 0;
          }
          if (target === "output" || target === "both") {
            tr.querySelector('[data-batch-field="output"]').value = 0;
          }
        });
      captureCurrentBatchInputsIntoDraft();
      updateAwsBatchSummary();
      const projMeta = D.getAwsProjectMeta(ui.awsBatchProjectId);
      const projLabel = projMeta ? projMeta.name : ui.awsBatchProjectId;
      const what =
        target === "input"
          ? "Total Input"
          : target === "output"
          ? "Total Output"
          : "Total Input & Output";
      showToast(`Cleared ${what} for ${projLabel} (comments kept) — click Save to apply.`, "success");
    }

    $("awsBatchClearInputNumsBtn").addEventListener("click", () => {
      clearBatchNumsForCurrentProject("input");
    });

    $("awsBatchClearOutputNumsBtn").addEventListener("click", () => {
      clearBatchNumsForCurrentProject("output");
    });

    $("awsBatchClearIoNumsBtn").addEventListener("click", () => {
      clearBatchNumsForCurrentProject("both");
    });

    $("awsBatchClearAllProjNumsBtn").addEventListener("click", () => {
      captureCurrentBatchInputsIntoDraft();
      if (ui.awsBatchDraft) {
        D.AWS_PROJECTS.forEach((p) => {
          const pDraft = ui.awsBatchDraft[p.id];
          if (!pDraft) return;
          D.AWS_DAYS.forEach((d) => {
            if (pDraft[d.key]) {
              pDraft[d.key].input = 0;
              pDraft[d.key].output = 0;
            }
          });
        });
      }
      renderAwsBatchRowsForProject(ui.awsBatchProjectId);
      showToast(
        "Cleared Total Input & Output for all 4 projects (comments kept) — click Save to apply.",
        "success"
      );
    });

    $("awsBatchClearAllProjBtn").addEventListener("click", () => {
      captureCurrentBatchInputsIntoDraft();
      if (ui.awsBatchDraft) {
        D.AWS_PROJECTS.forEach((p) => {
          const pDraft = ui.awsBatchDraft[p.id];
          if (!pDraft) return;
          D.AWS_DAYS.forEach((d) => {
            if (pDraft[d.key]) {
              pDraft[d.key].input = 0;
              pDraft[d.key].inputComment = "";
              pDraft[d.key].output = 0;
              pDraft[d.key].outputComment = "";
            }
          });
        });
      }
      renderAwsBatchRowsForProject(ui.awsBatchProjectId);
      showToast(
        "Cleared Total Input/Output & all comments for Headnode L10, Jbog L10, Teton3pds L11, and CM SW L10 — click Save to apply.",
        "danger"
      );
    });

    function clearBatchCommentsForCurrentProject(target) {
      $("awsBatchDataBody")
        .querySelectorAll("tr[data-batch-day]")
        .forEach((tr) => {
          if (target === "input" || target === "both") {
            tr.querySelector('[data-batch-field="inputComment"]').value = "";
          }
          if (target === "output" || target === "both") {
            tr.querySelector('[data-batch-field="outputComment"]').value = "";
          }
        });
      captureCurrentBatchInputsIntoDraft();
      const projMeta = D.getAwsProjectMeta(ui.awsBatchProjectId);
      const projLabel = projMeta ? projMeta.name : ui.awsBatchProjectId;
      const what =
        target === "input"
          ? "Input comments"
          : target === "output"
          ? "Output comments"
          : "Input & Output comments";
      showToast(`Cleared ${what} for ${projLabel} (numbers kept) — click Save to apply.`, "success");
    }

    $("awsBatchClearInputCommentsBtn").addEventListener("click", () => {
      clearBatchCommentsForCurrentProject("input");
    });

    $("awsBatchClearOutputCommentsBtn").addEventListener("click", () => {
      clearBatchCommentsForCurrentProject("output");
    });

    $("awsBatchClearIoCommentsBtn").addEventListener("click", () => {
      clearBatchCommentsForCurrentProject("both");
    });

    $("awsBatchClearAllProjCommentsBtn").addEventListener("click", () => {
      captureCurrentBatchInputsIntoDraft();
      if (ui.awsBatchDraft) {
        D.AWS_PROJECTS.forEach((p) => {
          const pDraft = ui.awsBatchDraft[p.id];
          if (!pDraft) return;
          D.AWS_DAYS.forEach((d) => {
            if (pDraft[d.key]) {
              pDraft[d.key].inputComment = "";
              pDraft[d.key].outputComment = "";
            }
          });
        });
      }
      renderAwsBatchRowsForProject(ui.awsBatchProjectId);
      showToast(
        "Cleared all Input & Output comments for Headnode L10, Jbog L10, Teton3pds L11, and CM SW L10 (numbers kept) — click Save to apply.",
        "success"
      );
    });

    $("awsSetInputColor").addEventListener("input", () => {
      $("awsSetInputColorHex").textContent = $("awsSetInputColor").value;
    });
    $("awsSetOutputColor").addEventListener("input", () => {
      $("awsSetOutputColorHex").textContent = $("awsSetOutputColor").value;
    });

    $("awsResetDisplaySettingsBtn").addEventListener("click", () => {
      const def = D.getDefaultAwsGraphSettings();
      $("awsSetTitle").value = def.title;
      $("awsSetDefaultMode").value = def.defaultMode;
      $("awsSetUnit").value = def.unit;
      $("awsSetYMax").value = "";
      $("awsSetTargetLine").value = "";
      $("awsSetInputColor").value = def.inputColor;
      $("awsSetInputColorHex").textContent = def.inputColor;
      $("awsSetOutputColor").value = def.outputColor;
      $("awsSetOutputColorHex").textContent = def.outputColor;
      $("awsSetShowValues").checked = def.showValues;
      showToast("Restored display defaults — click Save to apply.", "success");
    });

    $("awsGraphSettingsForm").addEventListener("submit", saveAwsGraphSettingsForm);

    // AWS 1-Month Auto-Clear & Saved Date History Events
    $("awsAutoClearToggle").addEventListener("change", () => {
      if (!state.awsRetention || typeof state.awsRetention !== "object") {
        state.awsRetention = D.getDefaultAwsRetention();
      }
      state.awsRetention.enabled = $("awsAutoClearToggle").checked;
      if (state.awsRetention.enabled) {
        const res = D.pruneExpiredAwsData(state);
        if (res.cleared) {
          showToast("Auto-cleared AWS Project entries older than 1 month (30 days).", "danger");
        } else {
          showToast("Enabled 1-month (30-day) automatic data clearing.", "success");
        }
      } else {
        showToast("Paused 1-month automatic data clearing.", "success");
      }
      D.saveState(state);
      renderSidebar();
      renderAwsProjectView();
    });

    $("awsClearNowBtn").addEventListener("click", () => {
      if (
        !window.confirm(
          "Clear all AWS Project weekly data and saved date history now? This starts a fresh 1-month (30-day) cycle."
        )
      ) {
        return;
      }
      D.clearAllAwsDataNow(state);
      D.saveState(state);
      ui.awsWeekStart = D.getFridayStartIso(new Date());
      ui.awsSelectedDay = D.getAwsDayKeyForDate(D.getTodayIso());
      renderSidebar();
      renderAwsProjectView();
      showToast("Cleared all AWS Project data and started a new 1-month cycle.", "danger");
    });

    $("awsHistSearchInput").addEventListener("input", renderAwsHistoryTable);
    $("awsHistProjectFilter").addEventListener("change", renderAwsHistoryTable);
    $("awsHistDateFilter").addEventListener("change", renderAwsHistoryTable);
    $("awsHistClearFilterBtn").addEventListener("click", () => {
      $("awsHistSearchInput").value = "";
      $("awsHistProjectFilter").value = "all";
      $("awsHistDateFilter").value = "";
      renderAwsHistoryTable();
    });
    $("awsHistExportCsvBtn").addEventListener("click", exportAwsHistoryCsv);

    // Daily Report AWS Events
    $("dailyAwsDateInput").addEventListener("change", () => {
      if ($("dailyAwsDateInput").value) {
        ui.dailyAwsDate = $("dailyAwsDateInput").value;
        renderDailyAwsView();
      }
    });

    $("dailyAwsPrevDayBtn").addEventListener("click", () => {
      ui.dailyAwsDate = D.addDaysIso(ui.dailyAwsDate, -1);
      renderDailyAwsView();
    });

    $("dailyAwsNextDayBtn").addEventListener("click", () => {
      ui.dailyAwsDate = D.addDaysIso(ui.dailyAwsDate, 1);
      renderDailyAwsView();
    });

    $("dailyAwsTodayBtn").addEventListener("click", () => {
      ui.dailyAwsDate = D.getTodayIso();
      ui.dailyAwsShift = D.getCurrentShiftKey();
      ui.gen6Shift = ui.dailyAwsShift;
      renderDailyAwsView();
      renderSidebar();
    });

    const dailyShiftSwitcher = $("dailyAwsShiftSwitcher");
    if (dailyShiftSwitcher) {
      dailyShiftSwitcher.addEventListener("click", (ev) => {
        const btn = ev.target.closest("[data-daily-shift]");
        if (!btn) return;
        const nextShift = btn.dataset.dailyShift === "night" ? "night" : "day";
        ui.dailyAwsShift = nextShift;
        ui.gen6Shift = nextShift;
        renderDailyAwsView();
        renderSidebar();
      });
    }

    $("dailyAwsClearActualBtn").addEventListener("click", () => {
      const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
      if (
        !window.confirm(
          `Clear all Actual input numbers for ${shiftMeta.label} (${shiftMeta.timeRange}) on ${D.formatDateDisplay(ui.dailyAwsDate)}? (Capacity and Plan values will be kept.)`
        )
      ) {
        return;
      }
      const report = getDailyAwsReport(ui.dailyAwsDate, true);
      const shiftRec = D.getDailyAwsShiftRecord(report, ui.dailyAwsShift);
      [...(shiftRec.tetonRows || []), ...(shiftRec.nonTetonRows || [])].forEach((r) => {
        r.actual = "";
      });
      D.saveState(state);
      renderDailyAwsView();
      renderSidebar();
      const firstActual = document.querySelector('#dailyAwsSheetBody input[data-field="actual"]');
      if (firstActual) firstActual.focus();
      showToast(`Cleared Actual numbers for ${shiftMeta.shortLabel} (${shiftMeta.shortTime}).`, "success");
    });

    $("dailyAwsResetDayBtn").addEventListener("click", () => {
      const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
      if (
        !window.confirm(
          `Reset ${shiftMeta.label} (${shiftMeta.timeRange}) on ${D.formatDateDisplay(ui.dailyAwsDate)} back to the default TETON3PDS & Non-TETON values?`
        )
      ) {
        return;
      }
      const report = getDailyAwsReport(ui.dailyAwsDate, true);
      const shifts = D.ensureDailyAwsShifts(report);
      const shiftKey = ui.dailyAwsShift === "night" ? "night" : "day";
      shifts[shiftKey] = D.createDefaultDailyAwsShiftData(shiftKey);
      D.saveState(state);
      renderDailyAwsView();
      renderSidebar();
      showToast(`Reset ${shiftMeta.shortLabel} (${shiftMeta.shortTime}) to default template.`, "success");
    });

    $("dailyAwsAddRowForm").addEventListener("submit", addDailyAwsRowFromForm);
    $("dailyAwsCopyBtn").addEventListener("click", copyDailyAwsTableToClipboard);
    $("dailyAwsExportCsvBtn").addEventListener("click", exportDailyAwsCsv);
    $("dailyAwsPrintBtn").addEventListener("click", triggerPrintReport);
    const dailyAwsGoEmailBtn = $("dailyAwsGoEmailBtn");
    if (dailyAwsGoEmailBtn) {
      dailyAwsGoEmailBtn.addEventListener("click", () => switchView("email-generate"));
    }

    // Testing & Pending Status Events
    $("tsClearValuesBtn").addEventListener("click", () => {
      const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
      if (
        !window.confirm(
          `Clear Current Testing, Pending Retest, Pending POT / WT, and RN / Failed blade for ${shiftMeta.label} (${shiftMeta.timeRange}) on ${D.formatDateDisplay(ui.dailyAwsDate)}? (Capacity values will be kept.)`
        )
      ) {
        return;
      }
      const report = getDailyAwsReport(ui.dailyAwsDate, true);
      const ts = D.ensureDailyAwsTestingStatus(report, ui.dailyAwsShift);
      [...(ts.tetonRows || []), ...(ts.nonTetonRows || [])].forEach((r) => {
        r.currentTesting = "";
        r.pendingRetest = "";
        r.pendingPotWt = "";
        r.rnFailedBlade = "";
      });
      D.saveState(state);
      renderTestingStatusSheet(report);
      const firstInput = document.querySelector('#testingStatusSheetBody input[data-ts-field="currentTesting"]');
      if (firstInput) firstInput.focus();
      showToast(
        `Cleared Testing & Pending values for ${shiftMeta.shortLabel}.`,
        "success"
      );
    });

    $("tsResetBtn").addEventListener("click", () => {
      const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
      if (
        !window.confirm(
          `Reset Testing & Pending Status for ${shiftMeta.label} (${shiftMeta.timeRange}) on ${D.formatDateDisplay(ui.dailyAwsDate)} back to default values?`
        )
      ) {
        return;
      }
      const report = getDailyAwsReport(ui.dailyAwsDate, true);
      const shiftRec = D.getDailyAwsShiftRecord(report, ui.dailyAwsShift);
      shiftRec.testingStatus = D.createDefaultTestingStatusData();
      D.saveState(state);
      renderTestingStatusSheet(report);
      showToast(`Reset Testing & Pending Status (${shiftMeta.shortLabel}) to defaults.`, "success");
    });
    $("tsAddRowForm").addEventListener("submit", addTestingStatusRowFromForm);
    $("tsCopyBtn").addEventListener("click", copyTestingStatusToClipboard);
    $("tsExportCsvBtn").addEventListener("click", exportTestingStatusCsv);

    // Gen 6 Hourly Shift Report Events
    $("gen6ShiftSelect").addEventListener("change", () => {
      const nextShift = $("gen6ShiftSelect").value === "night" ? "night" : "day";
      ui.gen6Shift = nextShift;
      ui.dailyAwsShift = nextShift;
      renderDailyAwsView();
      renderSidebar();
    });

    $("gen6TeamSelect").addEventListener("change", () => {
      const report = getDailyAwsReport(ui.dailyAwsDate, true);
      const g6 = D.ensureDailyAwsGen6(report);
      const shiftKey = ui.gen6Shift === "night" ? "night" : "day";
      g6[shiftKey].team = $("gen6TeamSelect").value;
      D.saveState(state);
      renderGen6Totals(report);
    });

    $("gen6PartNoInput").addEventListener("input", () => {
      const report = getDailyAwsReport(ui.dailyAwsDate, true);
      const g6 = D.ensureDailyAwsGen6(report);
      const shiftKey = ui.gen6Shift === "night" ? "night" : "day";
      g6[shiftKey].partNo = $("gen6PartNoInput").value;
      D.saveState(state);
    });

    $("gen6ClearNumbersBtn").addEventListener("click", () => {
      const label = ui.gen6Shift === "night" ? "NIGHT SHIFT" : "DAY SHIFT";
      if (
        !window.confirm(
          `Clear all 12 hourly input numbers for ${label} on ${D.formatDateDisplay(ui.dailyAwsDate)}?`
        )
      ) {
        return;
      }
      const report = getDailyAwsReport(ui.dailyAwsDate, true);
      const g6 = D.ensureDailyAwsGen6(report);
      const shiftKey = ui.gen6Shift === "night" ? "night" : "day";
      (g6[shiftKey].hours || []).forEach((h) => {
        h.value = "";
      });
      D.saveState(state);
      renderGen6Report(report);
      const firstInput = document.querySelector('#gen6SheetBody input[data-gen6-field="value"]');
      if (firstInput) firstInput.focus();
      showToast(`Cleared ${label} hourly input data.`, "success");
    });

    $("gen6CopyBtn").addEventListener("click", copyGen6ToClipboard);
    $("gen6ExportCsvBtn").addEventListener("click", exportGen6Csv);

    // BLOCKERS & ADO Events (Daily Report AWS — Text + Copy/Paste & Drop Images)
    const blockersInputEl = $("dailyAwsBlockersInput");
    const blockersBoxEl = $("dailyAwsBlockersBox");
    const handleBlockersPaste = (ev) => {
      const cd = ev.clipboardData || window.clipboardData;
      if (!cd || !cd.items) return;
      const pastedImages = [];
      for (let i = 0; i < cd.items.length; i++) {
        const item = cd.items[i];
        if (item.kind === "file" && item.type && item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) pastedImages.push(f);
        }
      }
      if (pastedImages.length > 0) {
        const hasText = Boolean(cd.getData && cd.getData("text/plain"));
        if (!hasText) ev.preventDefault();
        addBlockersAdoImageFiles(pastedImages);
      }
    };
    if (blockersInputEl) {
      blockersInputEl.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && ev.shiftKey) {
          ev.stopPropagation();
        }
      });
      blockersInputEl.addEventListener("paste", handleBlockersPaste);
      blockersInputEl.addEventListener("input", () => {
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
        activeShiftRec.blockersAdo = blockersInputEl.value.replace(/\r\n?/g, "\n");
        D.saveState(state);
      });
    }
    if (blockersBoxEl) {
      blockersBoxEl.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        blockersBoxEl.classList.add("is-dragover");
      });
      blockersBoxEl.addEventListener("dragleave", () => {
        blockersBoxEl.classList.remove("is-dragover");
      });
      blockersBoxEl.addEventListener("drop", (ev) => {
        ev.preventDefault();
        blockersBoxEl.classList.remove("is-dragover");
        if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files.length) {
          addBlockersAdoImageFiles(ev.dataTransfer.files);
        }
      });
    }
    if ($("blockersAdoFileInput")) {
      $("blockersAdoFileInput").addEventListener("change", (ev) => {
        const files = ev.target.files;
        if (files && files.length) {
          addBlockersAdoImageFiles(files);
        }
        ev.target.value = "";
      });
    }
    if ($("blockersAdoClearBtn")) {
      $("blockersAdoClearBtn").addEventListener("click", () => {
        const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
        if (
          !window.confirm(
            `Clear BLOCKERS & ADO text and images for ${shiftMeta.label} (${shiftMeta.timeRange}) on ${D.formatDateDisplay(ui.dailyAwsDate)}?`
          )
        ) {
          return;
        }
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
        activeShiftRec.blockersAdo = "";
        activeShiftRec.blockersAdoImages = [];
        D.saveState(state);
        if ($("dailyAwsBlockersInput")) {
          $("dailyAwsBlockersInput").value = "";
          $("dailyAwsBlockersInput").focus();
        }
        renderBlockersAdoImages(activeShiftRec);
        showToast(`Cleared BLOCKERS & ADO (${shiftMeta.shortLabel}).`, "success");
      });
    }
    if ($("blockersAdoCopyBtn")) {
      $("blockersAdoCopyBtn").addEventListener("click", () => {
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, false);
        const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
        const body = String(activeShiftRec.blockersAdo || "").trim();
        const imgs = Array.isArray(activeShiftRec.blockersAdoImages)
          ? activeShiftRec.blockersAdoImages.filter(
              (img) => img && typeof img.dataUrl === "string" && img.dataUrl.startsWith("data:image/")
            )
          : [];
        const plainText = `BLOCKERS & ADO\nBlocker | Escalation | ADO\n${body || (imgs.length ? `[${imgs.length} image(s) attached]` : "None")}`;
        if (imgs.length > 0) {
          const imgsHtml = imgs
            .map(
              (img, idx) =>
                `<div style="margin-top:8px;"><img src="${D.escapeHtml(img.dataUrl)}" alt="${D.escapeHtml(img.name || `Image ${idx + 1}`)}" style="display:block;max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:6px;" /></div>`
            )
            .join("");
          const richHtml = `
            <div style="font-family:Arial,Helvetica,sans-serif;">
              <div style="font-size:15px;font-weight:800;margin-bottom:3px;">BLOCKERS &amp; ADO</div>
              <div style="font-size:13px;font-style:italic;color:#64748b;margin-bottom:8px;">Blocker | Escalation | ADO</div>
              ${body ? `<div style="white-space:pre-wrap;font-size:13.5px;line-height:1.5;">${D.escapeHtml(body)}</div>` : ""}
              ${imgsHtml}
            </div>
          `.trim();
          copyRichEmailToClipboard(richHtml, plainText);
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard
            .writeText(plainText)
            .then(() => showToast("Copied BLOCKERS & ADO update.", "success"))
            .catch(() => fallbackCopyText(plainText));
        } else {
          fallbackCopyText(plainText);
        }
      });
    }

    // GEN6 400-Slot Rack Map Events (Delegated)
    const gen6SlotMapBody = $("gen6SlotMapBody");
    if (gen6SlotMapBody) {
      gen6SlotMapBody.addEventListener("change", (ev) => {
        const sel = ev.target.closest(".gen6-slot-select");
        if (!sel) return;
        const rackId = sel.dataset.slotRack;
        const pos = sel.dataset.slotPos;
        const newStatus = sel.value;
        const map = getGen6SlotMap();
        if (!map.slots[rackId]) map.slots[rackId] = {};
        map.slots[rackId][pos] = newStatus;
        const td = sel.closest(".gen6-slot-cell");
        if (td) td.dataset.slotStatus = newStatus;
        sel.title = `${rackId} · ${pos} — ${getGen6SlotStatusLabel(newStatus)}`;
        D.saveState(state);
        renderGen6SlotSummary();
      });
    }
    const gen6SlotMapHead = $("gen6SlotMapHead");
    if (gen6SlotMapHead) {
      gen6SlotMapHead.addEventListener("input", (ev) => {
        const inp = ev.target.closest("[data-slot-sn-idx]");
        if (!inp) return;
        const idx = Number(inp.dataset.slotSnIdx);
        const map = getGen6SlotMap();
        if (map.racks[idx]) {
          map.racks[idx].serial = inp.value;
          D.saveState(state);
        }
      });
      gen6SlotMapHead.addEventListener("change", (ev) => {
        const rkInp = ev.target.closest("[data-slot-rk-idx]");
        if (!rkInp) return;
        const idx = Number(rkInp.dataset.slotRkIdx);
        const map = getGen6SlotMap();
        const rack = map.racks[idx];
        if (!rack) return;
        const oldId = rack.id;
        const newId = rkInp.value.trim().toUpperCase();
        if (!newId) {
          rkInp.value = oldId;
          showToast("Rack name cannot be empty.", "danger");
          return;
        }
        if (newId === oldId) {
          rkInp.value = oldId;
          return;
        }
        const dup = map.racks.some(
          (r, i) => i !== idx && String(r.id || "").trim().toUpperCase() === newId
        );
        if (dup) {
          rkInp.value = oldId;
          showToast(`Rack "${newId}" already exists.`, "danger");
          return;
        }
        map.slots[newId] = map.slots[oldId] || {};
        delete map.slots[oldId];
        rack.id = newId;
        D.saveState(state);
        renderGen6SlotMap();
        showToast(`Renamed ${oldId} to ${newId}.`, "success");
      });
      gen6SlotMapHead.addEventListener("click", (ev) => {
        const delBtn = ev.target.closest("[data-slot-rk-del]");
        if (!delBtn) return;
        const idx = Number(delBtn.dataset.slotRkDel);
        const map = getGen6SlotMap();
        const rack = map.racks[idx];
        if (!rack) return;
        if (map.racks.length <= 1) {
          showToast("At least one RK column must remain in the map.", "danger");
          return;
        }
        if (!window.confirm(`Delete "${rack.id}" and all ${map.positions.length} slots under it?`)) {
          return;
        }
        delete map.slots[rack.id];
        map.racks.splice(idx, 1);
        D.saveState(state);
        renderGen6SlotMap();
        showToast(`Deleted rack "${rack.id}".`, "danger");
      });
    }
    const gen6AddRackForm = $("gen6AddRackForm");
    if (gen6AddRackForm) {
      gen6AddRackForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const rawId = ($("gen6AddRackId").value || "").trim().toUpperCase();
        const serial = ($("gen6AddRackSerial").value || "").trim();
        if (!rawId) {
          showToast("Please enter an RK name (e.g., RK-0427).", "danger");
          $("gen6AddRackId").focus();
          return;
        }
        const map = getGen6SlotMap();
        const dup = map.racks.some(
          (r) => String(r.id || "").trim().toUpperCase() === rawId
        );
        if (dup) {
          showToast(`Rack "${rawId}" already exists in the map.`, "danger");
          $("gen6AddRackId").focus();
          return;
        }
        map.racks.push({ id: rawId, serial });
        map.slots[rawId] = {};
        map.positions.forEach((pos) => {
          map.slots[rawId][pos] = "gen6";
        });
        D.saveState(state);
        $("gen6AddRackId").value = "";
        $("gen6AddRackSerial").value = "";
        renderGen6SlotMap();
        const wrap = $("gen6SlotMapWrap");
        if (wrap) wrap.scrollLeft = wrap.scrollWidth;
        showToast(`Added "${rawId}" (+${map.positions.length} GEN6 slots).`, "success");
      });
    }
    if ($("gen6MapAllGoodBtn")) {
      $("gen6MapAllGoodBtn").addEventListener("click", () => {
        if (!window.confirm("Set all 400 slots in the GEN6 Rack Slot Map to GEN6 (Good slot)?")) {
          return;
        }
        state.gen6SlotMap = D.createDefaultGen6SlotMap(true);
        D.saveState(state);
        renderGen6SlotMap();
        showToast("Set all 400 slots to GEN6 (Good slot).", "success");
      });
    }
    if ($("gen6MapResetBtn")) {
      $("gen6MapResetBtn").addEventListener("click", () => {
        if (!window.confirm("Reset the GEN6 Rack Slot Map back to the default template?")) {
          return;
        }
        state.gen6SlotMap = D.createDefaultGen6SlotMap(false);
        D.saveState(state);
        renderGen6SlotMap();
        showToast("Reset GEN6 Rack Slot Map to default.", "success");
      });
    }
    if ($("gen6MapCopyBtn")) {
      $("gen6MapCopyBtn").addEventListener("click", copyGen6SlotMapToClipboard);
    }
    if ($("gen6MapExportCsvBtn")) {
      $("gen6MapExportCsvBtn").addEventListener("click", exportGen6SlotMapCsv);
    }

    // HAND OVER TASK TO [DAY SHIFT / NIGHT SHIFT] Events
    const handoverTargetSel = $("dailyAwsHandoverTargetSelect");
    const handoverInputEl = $("dailyAwsHandoverInput");
    const saveHandoverValue = (val) => {
      const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
      const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
      activeShiftRec.handoverText = String(val || "").replace(/\r\n?/g, "\n");
      D.saveState(state);
    };
    if (handoverTargetSel) {
      handoverTargetSel.addEventListener("change", () => {
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, true);
        const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
        activeShiftRec.handoverTo =
          handoverTargetSel.value === "DAY SHIFT" ? "DAY SHIFT" : "NIGHT SHIFT";
        D.saveState(state);
      });
    }
    if (handoverInputEl) {
      handoverInputEl.addEventListener("focus", () => {
        if (ui.handoverAutoBullet && !handoverInputEl.value.trim()) {
          handoverInputEl.value = "• ";
          handoverInputEl.setSelectionRange(2, 2);
        }
      });
      handoverInputEl.addEventListener("blur", () => {
        if (handoverInputEl.value.trim() === "•") {
          handoverInputEl.value = "";
          saveHandoverValue("");
        }
      });
      handoverInputEl.addEventListener("keydown", (ev) => {
        if (ev.key !== "Enter") return;
        if (ev.shiftKey) ev.stopPropagation();
        if (!ui.handoverAutoBullet) return;

        const val = handoverInputEl.value;
        const start = handoverInputEl.selectionStart;
        const end = handoverInputEl.selectionEnd;
        const lineStart = val.lastIndexOf("\n", start - 1) + 1;
        const currentLine = val.slice(lineStart, start);

        // If user presses Enter on an empty bullet line ("• "), exit bullet cleanly
        if (/^\s*[•\-\*]\s*$/.test(currentLine) && start === end) {
          ev.preventDefault();
          const nextVal = val.slice(0, lineStart) + "\n" + val.slice(end);
          handoverInputEl.value = nextVal;
          const nextPos = lineStart + 1;
          handoverInputEl.setSelectionRange(nextPos, nextPos);
          saveHandoverValue(nextVal);
          return;
        }

        ev.preventDefault();
        const prefix = "\n• ";
        const nextVal = val.slice(0, start) + prefix + val.slice(end);
        handoverInputEl.value = nextVal;
        const nextPos = start + prefix.length;
        handoverInputEl.setSelectionRange(nextPos, nextPos);
        saveHandoverValue(nextVal);
      });
      handoverInputEl.addEventListener("input", () => {
        saveHandoverValue(handoverInputEl.value);
      });
    }
    if ($("handoverAutoBulletBtn")) {
      $("handoverAutoBulletBtn").addEventListener("click", () => {
        ui.handoverAutoBullet = !ui.handoverAutoBullet;
        const btn = $("handoverAutoBulletBtn");
        btn.classList.toggle("active", ui.handoverAutoBullet);
        btn.setAttribute("aria-pressed", ui.handoverAutoBullet ? "true" : "false");
        btn.textContent = ui.handoverAutoBullet ? "• Auto Bullet: ON" : "• Auto Bullet: OFF";
      });
    }
    const applyHandoverFormat = (mode, toastLabel) => {
      if (!handoverInputEl) return;
      const formatted = formatHandoverLines(handoverInputEl.value, mode);
      handoverInputEl.value = formatted;
      saveHandoverValue(formatted);
      handoverInputEl.focus();
      showToast(toastLabel, "success");
    };
    if ($("handoverMakeBulletsBtn")) {
      $("handoverMakeBulletsBtn").addEventListener("click", () =>
        applyHandoverFormat("bullet", "Formatted handover tasks as bullet list.")
      );
    }
    if ($("handoverMakeNumberedBtn")) {
      $("handoverMakeNumberedBtn").addEventListener("click", () =>
        applyHandoverFormat("numbered", "Formatted handover tasks as numbered list.")
      );
    }
    if ($("handoverRemoveBulletsBtn")) {
      $("handoverRemoveBulletsBtn").addEventListener("click", () =>
        applyHandoverFormat("plain", "Removed list bullets.")
      );
    }
    if ($("handoverClearBtn")) {
      $("handoverClearBtn").addEventListener("click", () => {
        const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
        if (
          !window.confirm(
            `Clear HAND OVER TASK list for ${shiftMeta.label} (${shiftMeta.timeRange}) on ${D.formatDateDisplay(ui.dailyAwsDate)}?`
          )
        ) {
          return;
        }
        if (handoverInputEl) {
          handoverInputEl.value = "";
          saveHandoverValue("");
          handoverInputEl.focus();
        }
        showToast(`Cleared HAND OVER TASK list (${shiftMeta.shortLabel}).`, "success");
      });
    }
    if ($("handoverCopyBtn")) {
      $("handoverCopyBtn").addEventListener("click", () => {
        const activeReport = getDailyAwsReport(ui.dailyAwsDate, false);
        const activeShiftRec = D.getDailyAwsShiftRecord(activeReport, ui.dailyAwsShift);
        const targetShift =
          activeShiftRec.handoverTo === "DAY SHIFT" || activeShiftRec.handoverTo === "NIGHT SHIFT"
            ? activeShiftRec.handoverTo
            : ui.dailyAwsShift === "night"
            ? "DAY SHIFT"
            : "NIGHT SHIFT";
        const raw = String(activeShiftRec.handoverText || "").trim();
        const plainText = `HAND OVER TASK TO ${targetShift}\n${raw || "None"}`;
        const richHtml = `
          <div style="font-family:Arial,Helvetica,sans-serif;">
            <div style="font-size:15px;font-weight:800;margin-bottom:6px;">HAND OVER TASK TO ${D.escapeHtml(targetShift)}</div>
            ${buildHandoverListHtml(raw, "#0f172a", "#64748b")}
          </div>
        `.trim();
        copyRichEmailToClipboard(richHtml, plainText);
      });
    }

    // Teton3pds L11 & Non Teton Rack Tracker Events + Shared Add/Edit Modal
    wireDialogLightDismiss($("rackEntryModal"));
    $("rackEntryForm").addEventListener("submit", saveRackEntryModal);
    wireMultilineRemarksTextarea($("rackModalRemarks"));
    $("rackModalLocation").addEventListener("blur", () => {
      $("rackModalLocation").value = D.normalizeRackLocation($("rackModalLocation").value);
    });
    const rackStageSelect = $("rackModalStageSelect");
    if (rackStageSelect) {
      rackStageSelect.addEventListener("change", () => {
        if (rackStageSelect.value.trim().toUpperCase() === "NS") {
          setRackModalColorSelection("green");
        }
      });
    }
    const modalColorPicker = $("rackModalColorPicker");
    if (modalColorPicker) {
      modalColorPicker.addEventListener("click", (ev) => {
        const optBtn = ev.target.closest("[data-rack-modal-color]");
        if (!optBtn) return;
        setRackModalColorSelection(optBtn.dataset.rackModalColor);
      });
    }
    document.addEventListener("click", (ev) => {
      if (
        activeRackColorPopover &&
        !activeRackColorPopover.contains(ev.target) &&
        (!activeRackColorAnchor || !activeRackColorAnchor.contains(ev.target))
      ) {
        closeRackColorPopover();
      }
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && activeRackColorPopover) {
        closeRackColorPopover();
      }
    });
    window.addEventListener("resize", closeRackColorPopover);
    window.addEventListener("scroll", closeRackColorPopover, true);

    function bindRackViewEvents(rackType, ids) {
      $(ids.bayFilter).addEventListener("change", () => renderRackTrackerView(rackType));
      if (ids.projectFilter && $(ids.projectFilter)) {
        $(ids.projectFilter).addEventListener("change", () => renderRackTrackerView(rackType));
      }
      $(ids.search).addEventListener("input", () => renderRackTrackerView(rackType));
      $(ids.addInfo).addEventListener("click", () => {
        const curBay = ($(ids.bayFilter) && $(ids.bayFilter).value) || "all";
        openRackEntryModal(rackType, null, curBay);
      });
      $(ids.addRow).addEventListener("click", () => {
        const cfg = RACK_CONFIGS[rackType];
        const rows = getRacksList(rackType);
        const curBay = ($(ids.bayFilter) && $(ids.bayFilter).value) || "all";
        const newRow = cfg.createRow();
        newRow.testBay = curBay !== "all" && curBay !== "unassigned" ? curBay : "Bay 6";
        rows.push(newRow);
        D.saveState(state);
        renderRackTrackerView(rackType, newRow.id);
        showToast(`Added row to ${getRackGroupMeta(normalizeRackGroupKey(newRow.testBay)).label}.`, "success");
      });
      $(ids.clearAll).addEventListener("click", () => {
        const cfg = RACK_CONFIGS[rackType];
        if (
          !window.confirm(
            `Clear all ${cfg.title} entries and reset back to 14 empty rows?`
          )
        ) {
          return;
        }
        state[cfg.stateKey] = cfg.createDefaults();
        D.saveState(state);
        $(ids.bayFilter).value = "all";
        if (ids.projectFilter && $(ids.projectFilter)) $(ids.projectFilter).value = "all";
        $(ids.search).value = "";
        renderRackTrackerView(rackType);
        showToast(`Cleared all ${cfg.title} entries.`, "danger");
      });
      if (ids.expandAll && $(ids.expandAll)) {
        $(ids.expandAll).addEventListener("click", () => {
          ui.collapsedRackGroups[rackType] = {};
          renderRackTrackerView(rackType);
        });
      }
      if (ids.collapseAll && $(ids.collapseAll)) {
        $(ids.collapseAll).addEventListener("click", () => {
          const map = {};
          RACK_GROUPS.forEach((g) => {
            map[g.key] = true;
          });
          map.other = true;
          ui.collapsedRackGroups[rackType] = map;
          renderRackTrackerView(rackType);
        });
      }
      $(ids.copy).addEventListener("click", () => copyRackTableToClipboard(rackType));
      $(ids.csv).addEventListener("click", () => exportRackTableCsv(rackType));
      $(ids.print).addEventListener("click", triggerPrintReport);
    }

    bindRackViewEvents("teton3", {
      bayFilter: "teton3BayFilter",
      projectFilter: null,
      search: "teton3SearchInput",
      addInfo: "teton3AddInfoBtn",
      addRow: "teton3AddRowBtn",
      clearAll: "teton3ClearAllBtn",
      expandAll: "teton3ExpandAllBtn",
      collapseAll: "teton3CollapseAllBtn",
      copy: "teton3CopyBtn",
      csv: "teton3ExportCsvBtn",
      print: "teton3PrintBtn",
    });

    bindRackViewEvents("nonteton", {
      bayFilter: "nonTetonBayFilter",
      projectFilter: "nonTetonProjectFilter",
      search: "nonTetonSearchInput",
      addInfo: "nonTetonAddInfoBtn",
      addRow: "nonTetonAddRowBtn",
      clearAll: "nonTetonClearAllBtn",
      expandAll: "nonTetonExpandAllBtn",
      collapseAll: "nonTetonCollapseAllBtn",
      copy: "nonTetonCopyBtn",
      csv: "nonTetonExportCsvBtn",
      print: "nonTetonPrintBtn",
    });

    // Under HQ / AWS Customer Blade Events
    wireDialogLightDismiss($("hqAwsBladeModal"));
    $("hqAwsBladeForm").addEventListener("submit", saveHqAwsModal);
    $("hqModalRackBlade").addEventListener("change", () => {
      syncHqModalGen6RegisterOptions(
        $("hqModalLocation").value,
        $("hqModalUnit").value
      );
    });
    wireMultilineRemarksTextarea($("hqModalRemarks"));
    const hqModalColorPicker = $("hqModalColorPicker");
    if (hqModalColorPicker) {
      hqModalColorPicker.addEventListener("click", (ev) => {
        const optBtn = ev.target.closest("[data-hq-modal-color]");
        if (!optBtn) return;
        setHqModalColorSelection(optBtn.dataset.hqModalColor);
      });
    }
    $("hqAwsStatusFilter").addEventListener("change", () => renderHqAwsBladeView());
    $("hqAwsSearchInput").addEventListener("input", () => renderHqAwsBladeView());
    $("hqAwsAddInfoBtn").addEventListener("click", () => openHqAwsModal(null));
    $("hqAwsViewOngoingBtn").addEventListener("click", () => {
      $("hqAwsStatusFilter").value = "Ongoing";
      renderHqAwsBladeView();
      $("hqAwsOngoingSection").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("hqAwsCopyOngoingBtn").addEventListener("click", copyHqAwsOngoingListToClipboard);
    $("hqAwsAddRowBtn").addEventListener("click", () => {
      const rows = getHqAwsMonitoringRows();
      rows.push(D.createEmptyHqAwsMonitoringRow());
      D.saveState(state);
      renderHqAwsBladeView();
      showToast(`Added row #${rows.length} to Under HQ / AWS monitoring.`, "success");
    });
    $("hqAwsClearAllBtn").addEventListener("click", () => {
      if (
        !window.confirm(
          "Clear all Under HQ / AWS monitoring entries and reset back to 5 empty rows?"
        )
      ) {
        return;
      }
      state.hqAwsMonitoring = D.createDefaultHqAwsMonitoring();
      D.saveState(state);
      $("hqAwsStatusFilter").value = "all";
      $("hqAwsSearchInput").value = "";
      renderHqAwsBladeView();
      showToast("Cleared all Under HQ / AWS monitoring entries.", "danger");
    });

    // Email Generate View Events (Powered by Daily Report AWS)
    if ($("emailGenDateInput")) {
      $("emailGenDateInput").addEventListener("change", () => {
        if ($("emailGenDateInput").value) {
          ui.dailyAwsDate = $("emailGenDateInput").value;
          renderEmailGenerateView();
          renderSidebar();
        }
      });
    }
    if ($("emailGenPrevDayBtn")) {
      $("emailGenPrevDayBtn").addEventListener("click", () => {
        ui.dailyAwsDate = D.addDaysIso(ui.dailyAwsDate, -1);
        renderEmailGenerateView();
        renderSidebar();
      });
    }
    if ($("emailGenNextDayBtn")) {
      $("emailGenNextDayBtn").addEventListener("click", () => {
        ui.dailyAwsDate = D.addDaysIso(ui.dailyAwsDate, 1);
        renderEmailGenerateView();
        renderSidebar();
      });
    }
    if ($("emailGenTodayBtn")) {
      $("emailGenTodayBtn").addEventListener("click", () => {
        ui.dailyAwsDate = D.getTodayIso();
        ui.dailyAwsShift = D.getCurrentShiftKey();
        ui.gen6Shift = ui.dailyAwsShift;
        ui.emailGenGroup = "";
        renderEmailGenerateView();
        renderSidebar();
      });
    }
    const emailShiftSwitcher = $("emailGenShiftSwitcher");
    if (emailShiftSwitcher) {
      emailShiftSwitcher.addEventListener("click", (ev) => {
        const btn = ev.target.closest("[data-email-shift]");
        if (!btn) return;
        const nextShift = btn.dataset.emailShift === "night" ? "night" : "day";
        ui.dailyAwsShift = nextShift;
        ui.gen6Shift = nextShift;
        ui.emailGenGroup = "";
        renderEmailGenerateView();
        renderSidebar();
      });
    }
    if ($("emailGenGroupSelect")) {
      $("emailGenGroupSelect").addEventListener("change", () => {
        ui.emailGenGroup = $("emailGenGroupSelect").value;
        renderEmailGenerateView();
      });
    }
    if ($("emailGenThemeSelect")) {
      $("emailGenThemeSelect").addEventListener("change", () => {
        ui.emailGenTheme = $("emailGenThemeSelect").value === "light" ? "light" : "dark";
        renderEmailGenerateView();
      });
    }
    if ($("emailGenIncludeGen6")) {
      $("emailGenIncludeGen6").addEventListener("change", () => {
        ui.emailGenIncludeGen6 = $("emailGenIncludeGen6").checked;
        renderEmailGenerateView();
      });
    }
    if ($("emailGenIncludeSlotMap")) {
      $("emailGenIncludeSlotMap").addEventListener("change", () => {
        ui.emailGenIncludeSlotMap = $("emailGenIncludeSlotMap").checked;
        renderEmailGenerateView();
      });
    }
    if ($("emailGenIncludeHandover")) {
      $("emailGenIncludeHandover").addEventListener("change", () => {
        ui.emailGenIncludeHandover = $("emailGenIncludeHandover").checked;
        renderEmailGenerateView();
      });
    }
    if ($("emailGenCauseInput")) {
      wireMultilineRemarksTextarea($("emailGenCauseInput"));
      $("emailGenCauseInput").addEventListener("input", () => {
        ui.emailGenCause = $("emailGenCauseInput").value;
        renderEmailGenerateView();
      });
    }
    if ($("emailGenEditSourceBtn")) {
      $("emailGenEditSourceBtn").addEventListener("click", () => switchView("daily-report-aws"));
    }
    if ($("emailGenGenerateBtn")) {
      $("emailGenGenerateBtn").addEventListener("click", () => {
        renderEmailGenerateView();
        const card = $("emailGenPreviewCard");
        if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
        const shiftMeta = D.getDailyAwsShiftMeta(ui.dailyAwsShift);
        showToast(
          `Generated email view for ${D.formatDateDisplay(ui.dailyAwsDate)} (${shiftMeta.shortLabel}).`,
          "success"
        );
      });
    }
    const copyGeneratedReportForEmail = () => {
      renderEmailGenerateView();
      const payload = getCurrentEmailGenPayload();
      copyRichEmailToClipboard(payload.html, payload.plainText);
    };
    if ($("emailGenCopyRichBtn")) {
      $("emailGenCopyRichBtn").addEventListener("click", copyGeneratedReportForEmail);
    }
    if ($("emailGenCopyReportInlineBtn")) {
      $("emailGenCopyReportInlineBtn").addEventListener("click", copyGeneratedReportForEmail);
    }
    const copyEmailSubject = () => {
      const payload = getCurrentEmailGenPayload();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(payload.subject)
          .then(() => showToast("Copied email subject line.", "success"))
          .catch(() => fallbackCopyText(payload.subject));
      } else {
        fallbackCopyText(payload.subject);
      }
    };
    if ($("emailGenCopySubjectOnlyBtn")) {
      $("emailGenCopySubjectOnlyBtn").addEventListener("click", copyEmailSubject);
    }
    if ($("emailGenCopyTextBtn")) {
      $("emailGenCopyTextBtn").addEventListener("click", () => {
        const payload = getCurrentEmailGenPayload();
        const fullText = `Subject: ${payload.subject}\n\n${payload.plainText}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard
            .writeText(fullText)
            .then(() => showToast("Copied plain-text shift report email.", "success"))
            .catch(() => fallbackCopyText(fullText));
        } else {
          fallbackCopyText(fullText);
        }
      });
    }
    if ($("emailGenMailtoBtn")) {
      $("emailGenMailtoBtn").addEventListener("click", () => {
        const payload = getCurrentEmailGenPayload();
        copyRichEmailToClipboard(payload.html, payload.plainText);
        const mailtoUrl = `mailto:?subject=${encodeURIComponent(payload.subject)}`;
        window.location.href = mailtoUrl;
      });
    }
    if ($("emailGenDownloadSlotImgBtn")) {
      $("emailGenDownloadSlotImgBtn").addEventListener("click", () => {
        const slotMap = getGen6SlotMap();
        const rendered = renderGen6SlotMapImageDataUrl(slotMap);
        if (!rendered || !rendered.dataUrl) {
          showToast("Could not generate GEN6 Rack Slot Map image.", "danger");
          return;
        }
        const a = document.createElement("a");
        a.href = rendered.dataUrl;
        a.download = `gen6-rack-slot-map-${ui.dailyAwsDate || D.getTodayIso()}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast("Downloaded full GEN6 Rack Slot Map PNG.", "success");
      });
    }
    $("hqAwsCopyBtn").addEventListener("click", copyHqAwsTableToClipboard);
    $("hqAwsExportCsvBtn").addEventListener("click", exportHqAwsTableCsv);
    $("hqAwsPrintBtn").addEventListener("click", triggerPrintReport);

    // LAN Share & Live Sync Events
    $("lanShareBtn").addEventListener("click", openLanShareModal);
    $("topbarOnlineUsersBtn").addEventListener("click", () => {
      if (!isCurrentUserAdmin()) return;
      switchView("employees");
      D.fetchOnlineUsers();
      const card = $("adminOnlineUsersCard");
      if (card) {
        setTimeout(() => card.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }
    });
    $("adminRefreshOnlineBtn").addEventListener("click", async () => {
      await pulsePresenceNow();
      await D.fetchOnlineUsers();
      showToast("Online users list refreshed.", "success");
    });
    $("lanSyncNowBtn").addEventListener("click", async () => {
      const btn = $("lanSyncNowBtn");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Syncing...";
      }
      try {
        const res = await D.forceLanSync(state);
        renderLanShareModal();
        showToast(
          res && res.connected
            ? "Synced with Local Network server."
            : "LAN server not detected. Start Start-LAN-Server.bat on host PC.",
          res && res.connected ? "success" : "danger"
        );
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Sync Now";
        }
      }
    });

    document.addEventListener("focusout", () => {
      if (pendingRemoteState) {
        setTimeout(() => {
          if (pendingRemoteState && !isUserActivelyEditing()) {
            applyRemoteState(pendingRemoteState);
          }
        }, 120);
      }
    });
  }

  /* ==================== LAN SHARE & LIVE SYNC UI ==================== */

  let pendingRemoteState = null;

  function isUserActivelyEditing() {
    const el = document.activeElement;
    if (!el || el === document.body) return false;
    const tag = el.tagName;
    if (tag === "TEXTAREA") return true;
    if (tag === "INPUT") {
      const type = String(el.type || "text").toLowerCase();
      return !["button", "submit", "reset", "checkbox", "radio"].includes(type);
    }
    return false;
  }

  function applyRemoteState(nextState) {
    pendingRemoteState = null;
    if (!nextState) return;
    state = nextState;
    const currentUser = getCurrentUser();
    if (!currentUser && ui.currentUserId) {
      ui.currentUserId = null;
      D.setSessionAccountId(null);
    }
    refreshAll();
  }

  function handleRemoteStateUpdate(nextState) {
    if (isUserActivelyEditing()) {
      pendingRemoteState = nextState;
      renderLanSyncUi(D.getLanStatus());
      return;
    }
    applyRemoteState(nextState);
  }

  function formatLanTime(isoStr) {
    if (!isoStr) return "Just now";
    try {
      const dt = new Date(isoStr);
      if (Number.isNaN(dt.getTime())) return isoStr;
      return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    } catch {
      return isoStr;
    }
  }

  function copyLanUrl(urlText) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(urlText)
        .then(() => showToast(`Copied ${urlText}`, "success"))
        .catch(() => fallbackCopyText(urlText));
    } else {
      fallbackCopyText(urlText);
    }
  }

  function fallbackCopyText(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(`Copied ${text}`, "success");
    } catch {
      showToast("Copy failed — select and copy the link manually.", "danger");
    }
    ta.remove();
  }

  function renderLanSyncUi(status) {
    const st = status || D.getLanStatus();
    const dot = $("lanStatusDot");
    const label = $("lanStatusLabel");
    const storageNote = $("storageNoteText");

    if (dot && label) {
      dot.className = "lan-dot " + (st.mode === "lan" ? "live" : st.mode === "reconnecting" ? "reconnecting" : "local");
      if (st.mode === "lan") {
        label.textContent = st.syncing ? "LAN Syncing..." : "LAN Live";
      } else if (st.mode === "reconnecting") {
        label.textContent = "Reconnecting...";
      } else {
        label.textContent = "LAN Share";
      }
    }

    if (storageNote) {
      if (st.mode === "lan") {
        storageNote.textContent = `Synced live on Local Network (v${st.version || 1})`;
      } else if (st.mode === "reconnecting") {
        storageNote.textContent = "LAN reconnecting — saved locally";
      } else {
        storageNote.textContent = "Saved locally in browser storage";
      }
    }

    const dlg = $("lanShareModal");
    if (dlg && dlg.open) {
      renderLanShareModal();
    }
  }

  function renderLanShareModal() {
    const st = D.getLanStatus();
    const banner = $("lanModalStatusBanner");
    const connPanel = $("lanConnectedPanel");
    const offPanel = $("lanOfflinePanel");
    const urlList = $("lanUrlList");
    const metaRow = $("lanSyncMetaRow");
    const syncBtn = $("lanSyncNowBtn");

    if (!banner || !connPanel || !offPanel) return;

    if (st.connected) {
      banner.className = "lan-modal-status " + (st.mode === "reconnecting" ? "reconnecting" : "live");
      banner.innerHTML = `
        <span class="lan-dot ${st.mode === "reconnecting" ? "reconnecting" : "live"}"></span>
        <span>${
          st.mode === "reconnecting"
            ? "Connection paused — retrying automatically..."
            : `Connected to Shared Local Network Server${st.hostName ? ` (${D.escapeHtml(st.hostName)})` : ""}`
        }</span>
      `;
      connPanel.hidden = false;
      offPanel.hidden = true;
      if (syncBtn) syncBtn.hidden = false;

      const urls = [];
      if (Array.isArray(st.urls) && st.urls.length > 0) {
        st.urls.forEach((u) => {
          if (!urls.includes(u)) urls.push(u);
        });
      }
      if (window.location.origin && window.location.origin.startsWith("http") && !urls.includes(window.location.origin)) {
        urls.push(window.location.origin);
      }

      if (urlList) {
        urlList.innerHTML = urls
          .map(
            (u) => `
            <div class="lan-url-row">
              <span class="lan-url-code">${D.escapeHtml(u)}</span>
              <button type="button" class="btn btn-secondary btn-sm" data-copy-lan-url="${D.escapeHtml(u)}">Copy Link</button>
            </div>
          `
          )
          .join("");
        urlList.querySelectorAll("[data-copy-lan-url]").forEach((btn) => {
          btn.addEventListener("click", () => copyLanUrl(btn.dataset.copyLanUrl));
        });
      }

      if (metaRow) {
        metaRow.textContent = `Shared Data Version: v${st.version || 1} • Last synced: ${formatLanTime(st.lastSyncedAt || st.updatedAt)}`;
      }
    } else {
      banner.className = "lan-modal-status";
      banner.innerHTML = `
        <span class="lan-dot local"></span>
        <span>Currently in Local Browser Mode — Start the LAN Server to share with laptops &amp; mobile phones.</span>
      `;
      connPanel.hidden = true;
      offPanel.hidden = false;
      if (syncBtn) syncBtn.hidden = true;
    }
  }

  function openLanShareModal() {
    renderLanShareModal();
    const dlg = $("lanShareModal");
    if (dlg) dlg.showModal();
  }

  /* ==================== ADMIN LIVE ONLINE USERS ==================== */

  let presenceHeartbeatTimer = null;
  let presencePollTimer = null;

  function getCurrentViewTitle() {
    const meta = VIEW_META[ui.view];
    return meta ? meta.title : "Account Profile";
  }

  function pulsePresenceNow() {
    const user = getCurrentUser();
    if (!user) {
      return D.sendPresenceLogout(false);
    }
    return D.sendPresenceHeartbeat(user, getCurrentViewTitle());
  }

  function formatPresenceAgo(isoStr) {
    if (!isoStr) return "Active now";
    const ts = new Date(isoStr).getTime();
    if (Number.isNaN(ts)) return "Active now";
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 6) return "Active now";
    return `${diffSec}s ago`;
  }

  function renderEmpOnlinePillHtml(emp, sessions) {
    const list = Array.isArray(sessions) ? sessions : [];
    const codeLower = String(emp.code || "").trim().toLowerCase();
    const matches = list.filter(
      (s) =>
        (s.accountId && s.accountId === emp.id) ||
        (s.code && String(s.code).trim().toLowerCase() === codeLower)
    );
    if (!matches.length) return "";
    const suffix = matches.length > 1 ? ` (${matches.length})` : "";
    return `<span class="emp-online-pill"><span class="online-pulse-dot" style="width:6px;height:6px"></span>Online${suffix}</span>`;
  }

  function updateCardOnlineBadges(sessions) {
    const list = Array.isArray(sessions) ? sessions : [];
    document.querySelectorAll("[data-emp-online-slot]").forEach((slot) => {
      const empId = slot.dataset.empOnlineSlot;
      const codeLower = slot.dataset.empOnlineCode || "";
      const matches = list.filter(
        (s) =>
          (s.accountId && s.accountId === empId) ||
          (s.code && String(s.code).trim().toLowerCase() === codeLower)
      );
      if (!matches.length) {
        slot.innerHTML = "";
      } else {
        const suffix = matches.length > 1 ? ` (${matches.length})` : "";
        slot.innerHTML = `<span class="emp-online-pill"><span class="online-pulse-dot" style="width:6px;height:6px"></span>Online${suffix}</span>`;
      }
    });
  }

  function renderAdminOnlineUsers(sessions) {
    if (!isCurrentUserAdmin()) return;
    const list = Array.isArray(sessions) ? sessions : [];
    const mySid = D.getClientSessionId();

    const uniqueAccounts = new Set(
      list.map((s) => String(s.code || s.accountId || s.sessionId || "").toLowerCase())
    );
    const countLabel = `${uniqueAccounts.size} Online`;

    const topText = $("topbarOnlineCountText");
    if (topText) topText.textContent = countLabel;

    const badge = $("adminOnlineCountBadge");
    if (badge) {
      badge.innerHTML = `<span class="online-pulse-dot" aria-hidden="true"></span><span>${D.escapeHtml(countLabel)}</span>`;
    }

    updateCardOnlineBadges(list);

    const container = $("adminOnlineUsersList");
    if (!container) return;

    if (!list.length) {
      container.innerHTML = `
        <div class="online-user-empty">
          No active user sessions detected right now. Start <code>Start-LAN-Server.bat</code> to monitor laptops &amp; mobile devices on your Wi-Fi in real time.
        </div>
      `;
      return;
    }

    container.innerHTML = list
      .map((s) => {
        const isSelf = s.sessionId === mySid;
        const matchedEmp =
          state.employees.find((e) => e.id === s.accountId) ||
          state.employees.find(
            (e) => String(e.code || "").toLowerCase() === String(s.code || "").toLowerCase()
          );
        const color = (matchedEmp && matchedEmp.color) || (s.roleType === "admin" ? "#4f46e5" : "#0ea5e9");
        const displayName = (matchedEmp && matchedEmp.name) || s.name || s.code || "User";
        const isAdm = s.roleType === "admin";
        const ipPart = s.clientIp ? ` • ${D.escapeHtml(s.clientIp)}` : "";
        return `
          <div class="online-user-item ${isSelf ? "is-self" : ""}">
            <div class="avatar avatar-sm" style="background:${D.escapeHtml(color)}">${D.escapeHtml(D.getInitials(displayName))}</div>
            <div class="online-user-main">
              <div class="online-user-top">
                <span class="online-pulse-dot" aria-hidden="true"></span>
                <span class="online-user-name">${D.escapeHtml(displayName)}${isSelf ? " (You)" : ""}</span>
                <span class="online-user-code">${D.escapeHtml(s.code || "—")}</span>
                <span class="pill ${isAdm ? "pill-primary" : "pill-neutral"}" style="font-size:10.5px;padding:1px 7px">${isAdm ? "Admin" : "User"}</span>
              </div>
              <div class="online-user-meta">
                <span>${D.escapeHtml(s.currentView || "Account Profile")}</span>
                <span>·</span>
                <span>${D.escapeHtml(s.device || "Browser")}${ipPart}</span>
                <span>·</span>
                <span>${D.escapeHtml(formatPresenceAgo(s.lastSeen))}</span>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function startPresenceLoops() {
    if (presenceHeartbeatTimer) clearInterval(presenceHeartbeatTimer);
    if (presencePollTimer) clearInterval(presencePollTimer);

    presenceHeartbeatTimer = setInterval(() => {
      if (getCurrentUser()) {
        pulsePresenceNow();
      }
    }, 8000);

    presencePollTimer = setInterval(() => {
      if (document.hidden) return;
      if (isCurrentUserAdmin()) {
        D.fetchOnlineUsers();
      }
    }, 5000);

    window.addEventListener("pagehide", () => {
      D.sendPresenceLogout(true);
    });
    window.addEventListener("beforeunload", () => {
      D.sendPresenceLogout(true);
    });
    window.addEventListener("storage", (ev) => {
      if (ev.key === "pulsehr_online_presence_v1" && isCurrentUserAdmin()) {
        D.fetchOnlineUsers();
      }
    });
  }

  /* ==================== BOOTSTRAP ==================== */

  function init() {
    initTheme();
    bindEvents();
    D.onLanStatusChange(renderLanSyncUi);
    D.onRemoteState(handleRemoteStateUpdate);
    D.onOnlineUsersChange(renderAdminOnlineUsers);
    const user = getCurrentUser();
    if (user) {
      ui.view = getDefaultViewForUser(user);
    }
    refreshAll();
    renderLanSyncUi(D.getLanStatus());
    startPresenceLoops();

    D.initLanSync(state).then(async (res) => {
      if (res && res.connected) {
        if (res.updated && res.state) {
          applyRemoteState(res.state);
        }
        renderLanSyncUi(D.getLanStatus());
      }
      await pulsePresenceNow();
      if (isCurrentUserAdmin()) {
        await D.fetchOnlineUsers();
      }
    });

    if (state._lastPruneSummary && state._lastPruneSummary.cleared) {
      const info = state._lastPruneSummary;
      delete state._lastPruneSummary;
      D.saveState(state);
      showToast(
        info.cycleReset
          ? "1-month cycle reached: AWS Project data was automatically cleared."
          : `Auto-cleared ${info.removedHistory} AWS entries older than 1 month (30 days).`,
        "danger"
      );
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
