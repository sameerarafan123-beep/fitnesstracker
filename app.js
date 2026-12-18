const $ = (id) => document.getElementById(id);

const STORAGE_KEY = "fitpulse_activities";
const GOALS_KEY = "fitpulse_goals";
const THEME_KEY = "fitpulse_theme";

const today = () => {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
};

let activities = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let goals = JSON.parse(localStorage.getItem(GOALS_KEY) || "null") || {
  steps: 8000,
  calories: 500,
  minutes: 30
};

let weeklyChart = null;
let reportChart = null;

const icons = {
  Walking: "🚶",
  Running: "🏃",
  Cycling: "🚴",
  Workout: "🏋️",
  Yoga: "🧘",
  Swimming: "🏊",
  Other: "⭐"
};

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(activities));
}

function saveGoals() {
  localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
}

function sum(items, field) {
  return items.reduce((total, item) => total + (Number(item[field]) || 0), 0);
}

function getDailyActivities(date) {
  return activities.filter(item => item.date === date);
}

function formatNumber(number) {
  return Number(number || 0).toLocaleString("en-IN");
}

function getLastSevenDays() {
  const dates = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    dates.push(todayForDate(d));
  }
  return dates;
}

function todayForDate(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function formatDate(date) {
  return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

// Navigation
function showPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.id === pageName);
  });

  document.querySelectorAll(".nav-link[data-page]").forEach(button => {
    button.classList.toggle("active", button.dataset.page === pageName);
  });

  const titles = {
    dashboard: "Dashboard",
    activities: "Add Activity",
    history: "Activity History",
    goals: "My Goals",
    reports: "Weekly Report"
  };

  $("pageTitle").textContent = titles[pageName] || "FitPulse Pro";
  $("sidebar").classList.remove("open");

  if (pageName === "dashboard") renderDashboard();
  if (pageName === "history") renderHistory();
  if (pageName === "goals") loadGoals();
  if (pageName === "reports") renderReports();
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.page));
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.go));
});

$("menuToggle").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

// Dashboard
function renderDashboard() {
  const daily = getDailyActivities(today());

  const steps = sum(daily, "steps");
  const calories = sum(daily, "calories");
  const minutes = sum(daily, "duration");
  const distance = sum(daily, "distance");

  $("dashSteps").textContent = formatNumber(steps);
  $("dashCalories").textContent = formatNumber(calories);
  $("dashMinutes").textContent = formatNumber(minutes) + " min";
  $("dashDistance").textContent = distance.toFixed(1) + " km";

  updateProgress("step", steps, goals.steps);
  updateProgress("cal", calories, goals.calories);
  updateProgress("time", minutes, goals.minutes);

  renderRecent();
  renderWeeklyChart();
}

function updateProgress(prefix, value, target) {
  const percentage = Math.min(100, (value / Math.max(1, target)) * 100);

  $(prefix + "Progress").style.width = percentage + "%";

  const labels = {
    step: `${formatNumber(value)} / ${formatNumber(target)}`,
    cal: `${formatNumber(value)} / ${formatNumber(target)}`,
    time: `${formatNumber(value)} / ${formatNumber(target)} min`
  };

  $(prefix + "GoalText").textContent = labels[prefix];
}

function renderRecent() {
  const container = $("recentActivities");
  const recent = [...activities]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 5);

  if (!recent.length) {
    container.innerHTML = '<p class="empty">No activities yet. Add your first activity!</p>';
    return;
  }

  container.innerHTML = recent.map(item => `
    <div class="activity-row">
      <div class="activity-icon">${icons[item.type] || "⭐"}</div>
      <div class="activity-info">
        <strong>${escapeHTML(item.type)}</strong>
        <small>${formatDate(item.date)} · ${item.duration} min</small>
      </div>
      <div class="activity-cal">${formatNumber(item.calories)} kcal</div>
    </div>
  `).join("");
}

// Add activity
$("activityDate").value = today();

$("activityForm").addEventListener("submit", event => {
  event.preventDefault();

  const duration = Number($("duration").value);
  const calories = Number($("calories").value);
  const steps = Number($("steps").value || 0);
  const distance = Number($("distance").value || 0);
  const date = $("activityDate").value;

  if (!date || date > today()) {
    $("formMessage").textContent = "Please select today or an earlier date.";
    return;
  }

  if ([duration, calories, steps, distance].some(n => !Number.isFinite(n) || n < 0)) {
    $("formMessage").textContent = "Please enter valid positive numbers.";
    return;
  }

  if (duration > 1440) {
    $("formMessage").textContent = "Duration cannot exceed 1440 minutes.";
    return;
  }

  const activity = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    type: $("activityType").value,
    date,
    duration,
    calories,
    steps,
    distance,
    notes: $("notes").value.trim(),
    createdAt: Date.now()
  };

  activities.push(activity);
  saveData();

  $("activityForm").reset();
  $("activityDate").value = today();
  $("steps").value = 0;
  $("distance").value = 0;
  $("formMessage").textContent = "✓ Activity saved successfully!";

  renderDashboard();

  setTimeout(() => {
    $("formMessage").textContent = "";
  }, 3000);
});

// History
function renderHistory() {
  const dateFilter = $("historyDate").value;
  const typeFilter = $("historyType").value;

  let filtered = [...activities].sort((a, b) =>
    b.date.localeCompare(a.date) || b.createdAt - a.createdAt
  );

  if (dateFilter) {
    filtered = filtered.filter(item => item.date === dateFilter);
  }

  if (typeFilter !== "all") {
    filtered = filtered.filter(item => item.type === typeFilter);
  }

  const tbody = $("historyBody");

  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty">No activities found.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(item => `
    <tr>
      <td>${formatDate(item.date)}</td>
      <td>${icons[item.type] || "⭐"} ${escapeHTML(item.type)}</td>
      <td>${item.duration} min</td>
      <td>${formatNumber(item.calories)} kcal</td>
      <td>${formatNumber(item.steps)}</td>
      <td><button class="delete-btn" data-delete="${escapeHTML(item.id)}">Delete</button></td>
    </tr>
  `).join("");
}

$("historyBody").addEventListener("click", event => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;

  const id = button.dataset.delete;
  if (!confirm("Delete this activity?")) return;

  activities = activities.filter(item => item.id !== id);
  saveData();
  renderHistory();
  renderDashboard();
  renderReports();
});

$("historyDate").addEventListener("change", renderHistory);
$("historyType").addEventListener("change", renderHistory);

$("clearFilters").addEventListener("click", () => {
  $("historyDate").value = "";
  $("historyType").value = "all";
  renderHistory();
});

// Goals
function loadGoals() {
  $("goalSteps").value = goals.steps;
  $("goalCalories").value = goals.calories;
  $("goalMinutes").value = goals.minutes;
}

$("goalForm").addEventListener("submit", event => {
  event.preventDefault();

  const nextGoals = {
    steps: Number($("goalSteps").value),
    calories: Number($("goalCalories").value),
    minutes: Number($("goalMinutes").value)
  };

  if (Object.values(nextGoals).some(n => !Number.isFinite(n) || n <= 0)) {
    $("goalMessage").textContent = "Enter valid goals greater than zero.";
    return;
  }

  goals = nextGoals;
  saveGoals();
  renderDashboard();

  $("goalMessage").textContent = "✓ Goals updated successfully!";
});

// Weekly charts
function getWeeklyData() {
  const dates = getLastSevenDays();

  return {
    dates,
    labels: dates.map(date =>
      new Date(date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" })
    ),
    steps: dates.map(date => sum(getDailyActivities(date), "steps")),
    calories: dates.map(date => sum(getDailyActivities(date), "calories"))
  };
}

function chartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "bottom" }
    },
    scales: {
      y: { beginAtZero: true }
    }
  };
}

function renderWeeklyChart() {
  if (typeof Chart === "undefined") return;

  const data = getWeeklyData();
  const ctx = $("weeklyChart").getContext("2d");

  if (weeklyChart) weeklyChart.destroy();

  weeklyChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: data.labels,
      datasets: [{
        label: "Steps",
        data: data.steps,
        backgroundColor: "#16a879",
        borderRadius: 6
      }]
    },
    options: chartOptions()
  });
}

function renderReports() {
  const data = getWeeklyData();
  const weeklyItems = activities.filter(item => data.dates.includes(item.date));

  $("weekSteps").textContent = formatNumber(sum(weeklyItems, "steps"));
  $("weekCalories").textContent = formatNumber(sum(weeklyItems, "calories"));
  $("weekMinutes").textContent = formatNumber(sum(weeklyItems, "duration"));
  $("weekCount").textContent = formatNumber(weeklyItems.length);

  if (typeof Chart === "undefined") return;

  if (reportChart) reportChart.destroy();

  reportChart = new Chart($("reportChart"), {
    type: "line",
    data: {
      labels: data.labels,
      datasets: [
        {
          label: "Steps",
          data: data.steps,
          borderColor: "#16a879",
          backgroundColor: "rgba(22,168,121,.12)",
          fill: true,
          tension: .35
        },
        {
          label: "Calories",
          data: data.calories,
          borderColor: "#f29b38",
          backgroundColor: "rgba(242,155,56,.10)",
          fill: true,
          tension: .35
        }
      ]
    },
    options: chartOptions()
  });
}

// Export CSV
$("exportCsv").addEventListener("click", () => {
  if (!activities.length) {
    alert("No activities available to export.");
    return;
  }

  const columns = ["Date", "Activity", "Duration", "Calories", "Steps", "Distance", "Notes"];
  const rows = activities.map(item => [
    item.date, item.type, item.duration, item.calories,
    item.steps, item.distance, item.notes
  ]);

  const csvCell = value =>
    '"' + String(value ?? "").replace(/"/g, '""') + '"';

  const csv = [columns, ...rows]
    .map(row => row.map(csvCell).join(","))
    .join("\n");

  downloadFile("\uFEFF" + csv, "fitpulse-activities.csv", "text/csv");
});

// JSON backup
$("backupJson").addEventListener("click", () => {
  const backup = {
    app: "FitPulse Pro",
    version: 1,
    activities,
    goals
  };

  downloadFile(
    JSON.stringify(backup, null, 2),
    "fitpulse-backup.json",
    "application/json"
  );
});

// Restore backup
$("restoreJson").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const content = JSON.parse(await file.text());

    if (!content || !Array.isArray(content.activities) || !content.goals) {
      throw new Error("Invalid backup file.");
    }

    const valid = content.activities.every(item =>
      item &&
      typeof item.id === "string" &&
      typeof item.type === "string" &&
      typeof item.date === "string" &&
      ["duration", "calories", "steps", "distance"].every(key =>
        Number.isFinite(Number(item[key])) && Number(item[key]) >= 0
      )
    );

    const validGoals = ["steps", "calories", "minutes"].every(key =>
      Number.isFinite(Number(content.goals[key])) &&
      Number(content.goals[key]) > 0
    );

    if (!valid || !validGoals) {
      throw new Error("Backup data is not valid.");
    }

    if (!confirm("Restore this backup? Current activity data will be replaced.")) {
      event.target.value = "";
      return;
    }

    activities = content.activities;
    goals = {
      steps: Number(content.goals.steps),
      calories: Number(content.goals.calories),
      minutes: Number(content.goals.minutes)
    };

    saveData();
    saveGoals();
    renderDashboard();
    renderHistory();
    renderReports();

    alert("Backup restored successfully!");
  } catch (error) {
    alert("Could not restore backup: " + error.message);
  }

  event.target.value = "";
});

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

// Theme
function applyTheme(theme) {
  document.body.classList.toggle("dark", theme === "dark");
  $("themeToggle").textContent =
    theme === "dark" ? "☀ Light Theme" : "☾ Dark Theme";
}

$("themeToggle").addEventListener("click", () => {
  const theme = document.body.classList.contains("dark") ? "light" : "dark";
  localStorage.setItem(THEME_KEY, theme);
  applyTheme(theme);
});

// Basic HTML escaping for user-entered text
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// Initial app setup
$("todayText").textContent = new Date().toLocaleDateString("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric"
});

applyTheme(localStorage.getItem(THEME_KEY) || "light");
renderDashboard();
(() => {
  "use strict";
  const cfg = window.FITPULSE_CONFIG || {};
  const configured =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR_") &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");
  const $ = (id) => document.getElementById(id);
  const todayISO = () => new Date().toLocaleDateString("en-CA");
  const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
  const initials = (name) =>
    (name || "FP")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join("")
      .toUpperCase();
  const escapeHTML = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[c])
    );
  let sb = null,
    user = null,
    profile = null,
    activities = [],
    authMode = "login";
  let weeklyChart = null,
    analyticsChart = null,
    typeChart = null;
  let calendarCursor = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
  );
  let selectedCalendarDay = todayISO();

  function toast(message, type = "success") {
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    $("toastHost").appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }
  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      button.dataset.oldText = button.innerHTML;
      button.disabled = true;
      button.textContent = label || "Please wait…";
    } else {
      button.disabled = false;
      if (button.dataset.oldText) button.innerHTML = button.dataset.oldText;
    }
  }
  function showAuth() {
    $("authScreen").classList.remove("hidden");
    $("appShell").classList.add("hidden");
  }
  function showApp() {
    $("authScreen").classList.add("hidden");
    $("appShell").classList.remove("hidden");
  }
  function setAuthMode(mode) {
    authMode = mode;
    document
      .querySelectorAll("[data-auth-tab]")
      .forEach((b) => b.classList.toggle("active", b.dataset.authTab === mode));
    $("authTitle").textContent =
      mode === "login" ? "Welcome back" : "Create your account";
    $("authSubtitle").textContent =
      mode === "login"
        ? "Sign in to continue your fitness journey."
        : "Start tracking your progress today.";
    $("authSubmit").innerHTML =
      mode === "login"
        ? "Sign in <span>→</span>"
        : "Create account <span>→</span>";
    $("nameWrap").classList.toggle("hidden", mode === "login");
    $("authName").required = mode === "signup";
    $("authPassword").autocomplete =
      mode === "login" ? "current-password" : "new-password";
  }
  async function authSubmit(e) {
    e.preventDefault();
    if (!sb) {
      toast("Add your Supabase URL and anon key in config.js first.", "error");
      return;
    }
    const btn = $("authSubmit");
    setBusy(btn, true, "Connecting…");
    try {
      const email = $("authEmail").value.trim(),
        password = $("authPassword").value;
      if (authMode === "signup") {
        const name = $("authName").value.trim();
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { data: { display_name: name || "Member" } },
        });
        if (error) throw error;
        if (data.session) {
          user = data.user;
          await enterApp();
        } else
          toast(
            "Account created. Check your email to confirm, then sign in.",
            "success"
          );
      } else {
        const { data, error } = await sb.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        user = data.user;
        await enterApp();
      }
    } catch (err) {
      toast(err.message || "Authentication failed.", "error");
    } finally {
      setBusy(btn, false);
    }
  }
  async function enterApp() {
    if (!user) return;
    try {
      await ensureProfile();
      await loadActivities();
      showApp();
      updateIdentity();
      applyPreferences();
      navigate("dashboard");
      renderAll();
    } catch (err) {
      toast("Could not load your account data: " + err.message, "error");
    }
  }
  async function ensureProfile() {
    let { data, error } = await sb
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      const { data: d, error: e } = await sb
        .from("profiles")
        .insert({
          id: user.id,
          display_name: user.user_metadata?.display_name || "Member",
        })
        .select()
        .single();
      if (e) throw e;
      data = d;
    }
    profile = data;
  }
  async function loadActivities() {
    const { data, error } = await sb
      .from("activities")
      .select("*")
      .eq("user_id", user.id)
      .order("activity_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    activities = data || [];
  }
  function updateIdentity() {
    const name = profile?.display_name || "Member",
      ini = initials(name);
    $("sideName").textContent = name;
    $("sideEmail").textContent = user.email || "";
    $("sideAvatar").textContent = ini;
    $("topAvatar").textContent = ini;
    $("profileAvatar").textContent = ini;
    $("greetingName").textContent = name.split(" ")[0];
    $("profileDisplayName").textContent = name;
    $("profileEmail").textContent = user.email || "";
    $("profileName").value = name;
    $("profileEmailInput").value = user.email || "";
    $("todayLabel").textContent = new Date().toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  function applyPreferences() {
    document.body.dataset.theme = profile?.theme || "dark";
    $("themeSelect").value = profile?.theme || "dark";
    $("unitSelect").value = profile?.distance_unit || "km";
  }
  function navigate(page) {
    document
      .querySelectorAll(".page")
      .forEach((p) => p.classList.remove("active"));
    const target = $("page-" + page);
    if (!target) return;
    target.classList.add("active");
    document
      .querySelectorAll(".nav-link")
      .forEach((b) => b.classList.toggle("active", b.dataset.page === page));
    const labels = {
      dashboard: "OVERVIEW",
      activity: "LOG ACTIVITY",
      history: "ACTIVITY HISTORY",
      goals: "GOALS",
      analytics: "ANALYTICS",
      calendar: "CALENDAR",
      profile: "MY PROFILE",
      settings: "SETTINGS",
    };
    const titles = {
      dashboard: "Good day, ",
      activity: "Make movement count",
      history: "Your activity history",
      goals: "Goals that move you",
      analytics: "Your progress, measured",
      calendar: "Your activity calendar",
      profile: "Your profile",
      settings: "Your preferences",
    };
    $("pageCrumb").textContent = labels[page];
    $("pageTitle").innerHTML =
      page === "dashboard"
        ? `Good day, <span id="greetingName">${escapeHTML( (profile?.display_name || "there").split(" ")[0] )}</span> <span class="wave">✦</span>`
        : titles[page];
    $("sidebar").classList.remove("open");
    if (page === "analytics") renderAnalytics();
    if (page === "calendar") renderCalendar();
  }
  function dayItems(day) {
    return activities.filter((a) => a.activity_date === day);
  }
  function sum(items, key) {
    return items.reduce((t, a) => t + Number(a[key] || 0), 0);
  }
  function progress(value, target) {
    return Math.min(100, Math.round((value / Math.max(1, target)) * 100));
  }
  function lastDays(n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      out.push(d.toLocaleDateString("en-CA"));
    }
    return out;
  }
  function renderDashboard() {
    const items = dayItems(todayISO()),
      steps = sum(items, "steps"),
      cal = sum(items, "calories"),
      mins = sum(items, "duration_minutes");
    const gs = profile.daily_steps_goal,
      gc = profile.daily_calories_goal,
      gm = profile.daily_minutes_goal;
    $("dashSteps").innerHTML = `${fmt(steps)} <small>steps</small>`;
    $("dashCalories").innerHTML = `${fmt(cal)} <small>kcal</small>`;
    $("dashMinutes").innerHTML = `${fmt(mins)} <small>min</small>`;
    $("dashWorkouts").innerHTML = `${fmt( items.length )} <small>sessions</small>`;
    $("stepsGoalLabel").textContent = fmt(gs);
    $("calGoalLabel").textContent = fmt(gc);
    $("stepsBar").style.width = progress(steps, gs) + "%";
    $("calBar").style.width = progress(cal, gc) + "%";
    $("stepsMeta").textContent = progress(steps, gs) + "% of daily goal";
    $("calMeta").textContent = progress(cal, gc) + "% of daily goal";
    $("dashSessionCount").textContent = `${items.length} ${ items.length === 1 ? "session" : "sessions" }`;
    const activeDays = new Set(
      activities
        .filter((a) => a.activity_date <= todayISO())
        .map((a) => a.activity_date)
    );
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toLocaleDateString("en-CA");
      if (activeDays.has(key)) streak++;
      else if (i > 0) break;
    }
    $("dashStreak").textContent = `${streak} day streak`;
    $("goalRings").innerHTML =
      ringHTML("Steps", steps, gs, "mint") +
      ringHTML("Calories", cal, gc, "orange") +
      ringHTML("Active time", mins, gm, "violet");
    const days = lastDays(7),
      values = days.map((d) => sum(dayItems(d), "calories"));
    if (weeklyChart) weeklyChart.destroy();
    weeklyChart = new Chart($("weeklyChart"), {
      type: "bar",
      data: {
        labels: days.map((d) =>
          new Date(d + "T12:00:00").toLocaleDateString(undefined, {
            weekday: "short",
          })
        ),
        datasets: [
          {
            data: values,
            backgroundColor: "#9be7ca",
            borderRadius: 7,
            borderSkipped: false,
            maxBarThickness: 32,
          },
        ],
      },
      options: chartOptions("kcal"),
    });
    const recent = [...activities]
      .sort(
        (a, b) =>
          b.activity_date.localeCompare(a.activity_date) ||
          b.created_at.localeCompare(a.created_at)
      )
      .slice(0, 5);
    $("recentList").innerHTML = recent.length
      ? recent.map(activityRow).join("")
      : emptyState(
          "No activity yet",
          "Log your first activity to see it here."
        );
  }
  function chartOptions(label) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#171d29",
          padding: 12,
          displayColors: false,
          callbacks: { label: (c) => `${c.raw} ${label}` },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: "#8c96a8" } },
        y: {
          beginAtZero: true,
          grid: { color: "rgba(145,160,180,.12)" },
          ticks: { color: "#8c96a8" },
        },
      },
    };
  }
  function ringHTML(label, val, target, color) {
    const pct = progress(val, target);
    return `<div class="ring-item"><div class="ring ${color}" style="--pct:${ pct * 3.6 }deg"><div><b>${pct}%</b></div></div><div><b>${label}</b><small>${fmt( val )} / ${fmt(target)}</small></div></div>`;
  }
  function activityRow(a, withActions = false) {
    const icons = {
      Walking: "↗",
      Running: "⌁",
      Cycling: "⚙",
      Strength: "✦",
      Yoga: "◉",
      Swimming: "≈",
      Sports: "✧",
      Other: "•",
    };
    return `<div class="activity-row"><div class="activity-type-icon">${ icons[a.activity_type] || "•" }</div><div class="activity-main"><b>${escapeHTML( a.name )}</b><small>${escapeHTML(a.activity_type)} · ${new Date( a.activity_date + "T12:00:00" ).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", })}</small></div><div class="activity-metrics"><b>${fmt( a.duration_minutes )} min</b><small>${fmt(a.calories)} kcal · ${fmt( a.steps )} steps</small></div>${ withActions ? `<div class="row-actions"><button class="text-btn" data-edit="${a.id}">Edit</button><button class="text-btn delete-text" data-delete="${a.id}">Delete</button></div>` : "" }</div>`;
  }
  function emptyState(title, desc) {
    return `<div class="empty-state"><span>✧</span><b>${title}</b><p>${desc}</p></div>`;
  }
  function resetActivityForm() {
    $("activityForm").reset();
    $("editActivityId").value = "";
    $("actDate").value = todayISO();
    $("actCalories").value = 0;
    $("actSteps").value = 0;
    $("actDistance").value = 0;
    $("activityFormTitle").textContent = "Activity details";
    $("saveActivityBtn").innerHTML = "Save activity <span>→</span>";
  }
  async function saveActivity(e) {
    e.preventDefault();
    const id = $("editActivityId").value;
    const payload = {
      user_id: user.id,
      name: $("actName").value.trim(),
      activity_type: $("actType").value,
      activity_date: $("actDate").value,
      duration_minutes: Number($("actDuration").value),
      calories: Number($("actCalories").value || 0),
      steps: Number($("actSteps").value || 0),
      distance_km: Number($("actDistance").value || 0),
      notes: $("actNotes").value.trim(),
    };
    if (
      !payload.name ||
      !payload.activity_date ||
      payload.duration_minutes < 1
    ) {
      toast("Please complete the required fields.", "error");
      return;
    }
    const btn = $("saveActivityBtn");
    setBusy(btn, true, "Saving…");
    try {
      const query = id
        ? sb
            .from("activities")
            .update(payload)
            .eq("id", id)
            .eq("user_id", user.id)
        : sb.from("activities").insert(payload);
      const { error } = await query;
      if (error) throw error;
      await loadActivities();
      resetActivityForm();
      renderAll();
      toast(id ? "Activity updated." : "Activity saved.");
      navigate("dashboard");
    } catch (err) {
      toast(err.message || "Could not save activity.", "error");
    } finally {
      setBusy(btn, false);
    }
  }
  function editActivity(id) {
    const a = activities.find((x) => x.id === id);
    if (!a) return;
    $("editActivityId").value = a.id;
    $("actName").value = a.name;
    $("actType").value = a.activity_type;
    $("actDate").value = a.activity_date;
    $("actDuration").value = a.duration_minutes;
    $("actCalories").value = a.calories;
    $("actSteps").value = a.steps;
    $("actDistance").value = a.distance_km;
    $("actNotes").value = a.notes || "";
    $("activityFormTitle").textContent = "Edit activity";
    $("saveActivityBtn").innerHTML = "Update activity <span>→</span>";
    navigate("activity");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function deleteActivity(id) {
    if (!confirm("Delete this activity? This cannot be undone.")) return;
    try {
      const { error } = await sb
        .from("activities")
        .delete()
        .eq("id", id)
        .eq("user_id", user.id);
      if (error) throw error;
      await loadActivities();
      renderAll();
      toast("Activity deleted.");
    } catch (err) {
      toast(err.message, "error");
    }
  }
  function renderHistory() {
    const q = $("historySearch").value.toLowerCase(),
      type = $("historyType").value,
      from = $("historyFrom").value,
      to = $("historyTo").value;
    const list = activities.filter(
      (a) =>
        (!q ||
          (a.name + " " + a.activity_type + " " + (a.notes || ""))
            .toLowerCase()
            .includes(q)) &&
        (!type || a.activity_type === type) &&
        (!from || a.activity_date >= from) &&
        (!to || a.activity_date <= to)
    );
    $("historyList").innerHTML = list.length
      ? list.map((a) => activityRow(a, true)).join("")
      : emptyState("Nothing matches", "Try changing your search or filters.");
    $(
      "historyCount"
    ).textContent = `Showing ${list.length} of ${activities.length} activities`;
  }
  async function saveGoals(e) {
    e.preventDefault();
    const values = {
      daily_steps_goal: Number($("goalSteps").value),
      daily_calories_goal: Number($("goalCalories").value),
      daily_minutes_goal: Number($("goalMinutes").value),
    };
    if (Object.values(values).some((v) => !Number.isInteger(v) || v < 1)) {
      toast("Enter valid goals greater than zero.", "error");
      return;
    }
    try {
      const { data, error } = await sb
        .from("profiles")
        .update(values)
        .eq("id", user.id)
        .select()
        .single();
      if (error) throw error;
      profile = data;
      renderAll();
      toast("Goals updated.");
    } catch (err) {
      toast(err.message, "error");
    }
  }
  function renderGoals() {
    $("goalSteps").value = profile.daily_steps_goal;
    $("goalCalories").value = profile.daily_calories_goal;
    $("goalMinutes").value = profile.daily_minutes_goal;
    const items = dayItems(todayISO()),
      vals = [
        [
          "Steps",
          sum(items, "steps"),
          profile.daily_steps_goal,
          "steps",
          "mint",
        ],
        [
          "Calories",
          sum(items, "calories"),
          profile.daily_calories_goal,
          "kcal",
          "orange",
        ],
        [
          "Active minutes",
          sum(items, "duration_minutes"),
          profile.daily_minutes_goal,
          "min",
          "violet",
        ],
      ];
    $("goalDetail").innerHTML = vals
      .map(
        ([n, v, t, u, c]) =>
          `<div class="goal-progress"><div><b>${n}</b><span>${fmt(v)} / ${fmt( t )} ${u}</span></div><div class="progress-track"><div class="progress-fill ${c}-fill" style="width:${progress( v, t )}%"></div></div><small>${progress(v, t)}% complete</small></div>`
      )
      .join("");
  }
  function renderAnalytics() {
    const days = lastDays(30),
      list = activities.filter(
        (a) => a.activity_date >= days[0] && a.activity_date <= days.at(-1)
      );
    $("anCalories").textContent = fmt(sum(list, "calories"));
    $("anMinutes").textContent = fmt(sum(list, "duration_minutes"));
    $("anSteps").textContent = fmt(sum(list, "steps"));
    $("anSessions").textContent = fmt(list.length);
    if (analyticsChart) analyticsChart.destroy();
    analyticsChart = new Chart($("analyticsChart"), {
      type: "line",
      data: {
        labels: days.map((d) =>
          new Date(d + "T12:00:00").toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
          })
        ),
        datasets: [
          {
            data: days.map((d) => sum(dayItems(d), "calories")),
            borderColor: "#9be7ca",
            backgroundColor: "rgba(155,231,202,.12)",
            fill: true,
            tension: 0.35,
            pointRadius: 2,
          },
        ],
      },
      options: chartOptions("kcal"),
    });
    if (typeChart) typeChart.destroy();
    const types = [
        "Walking",
        "Running",
        "Cycling",
        "Strength",
        "Yoga",
        "Swimming",
        "Sports",
        "Other",
      ],
      counts = types.map(
        (t) => list.filter((a) => a.activity_type === t).length
      );
    typeChart = new Chart($("typeChart"), {
      type: "doughnut",
      data: {
        labels: types,
        datasets: [
          {
            data: counts,
            backgroundColor: [
              "#9be7ca",
              "#ffb47c",
              "#a99bff",
              "#81b8ff",
              "#f5d477",
              "#85d6e8",
              "#ed9fc4",
              "#aab3c2",
            ],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              color: "#aab3c2",
              padding: 14,
              usePointStyle: true,
              pointStyle: "circle",
            },
          },
        },
        cutout: "68%",
      },
    });
  }
  function renderCalendar() {
    const y = calendarCursor.getFullYear(),
      m = calendarCursor.getMonth(),
      first = new Date(y, m, 1),
      offset = first.getDay(),
      daysIn = new Date(y, m + 1, 0).getDate();
    $("calendarMonth").textContent = first.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    let html = names
      .map((n) => `<div class="calendar-weekday">${n}</div>`)
      .join("");
    for (let i = 0; i < offset; i++)
      html += '<div class="calendar-cell muted-cell"></div>';
    for (let d = 1; d <= daysIn; d++) {
      const date = new Date(y, m, d).toLocaleDateString("en-CA"),
        has = dayItems(date).length > 0;
      html += `<button class="calendar-cell ${has ? "has-activity" : ""} ${ date === selectedCalendarDay ? "selected" : "" }" data-day="${date}">${d}${has ? "<i></i>" : ""}</button>`;
    }
    $("calendarGrid").innerHTML = html;
    renderCalendarDetails();
  }
  function renderCalendarDetails() {
    const items = dayItems(selectedCalendarDay);
    $("calendarDayDetails").innerHTML =
      `<h4>${new Date(selectedCalendarDay + "T12:00:00").toLocaleDateString( undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" } )}</h4>` +
      (items.length
        ? items.map(activityRow).join("")
        : emptyState("Rest day", "No activities were logged on this date."));
  }
  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }
  function csvCell(v) {
    return '"' + String(v ?? "").replace(/"/g, '""') + '"';
  }
  function exportCSV() {
    const cols = [
      "activity_date",
      "name",
      "activity_type",
      "duration_minutes",
      "calories",
      "steps",
      "distance_km",
      "notes",
    ];
    const csv = [
      cols.join(","),
      ...activities.map((a) => cols.map((c) => csvCell(a[c])).join(",")),
    ].join("\r\n");
    downloadFile(
      "fitpulse-activities.csv",
      "\uFEFF" + csv,
      "text/csv;charset=utf-8"
    );
    toast("CSV export ready.");
  }
  function backup() {
    downloadFile(
      "fitpulse-backup.json",
      JSON.stringify(
        {
          format: "fitpulse-backup-v1",
          exported_at: new Date().toISOString(),
          activities: activities.map(({ id, user_id, created_at, ...a }) => a),
          profile: { display_name: profile.display_name },
        },
        null,
        2
      ),
      "application/json"
    );
    toast("Backup downloaded.");
  }
  async function importBackup(file) {
    try {
      const obj = JSON.parse(await file.text());
      if (obj.format !== "fitpulse-backup-v1" || !Array.isArray(obj.activities))
        throw new Error("This is not a valid FitPulse backup.");
      if (!obj.activities.length) {
        toast("Backup contains no activity records.", "error");
        return;
      }
      const valid = obj.activities.map((a) => ({
        user_id: user.id,
        name: String(a.name || "Imported activity").slice(0, 60),
        activity_type: [
          "Walking",
          "Running",
          "Cycling",
          "Strength",
          "Yoga",
          "Swimming",
          "Sports",
          "Other",
        ].includes(a.activity_type)
          ? a.activity_type
          : "Other",
        activity_date: a.activity_date,
        duration_minutes: Number(a.duration_minutes),
        calories: Number(a.calories || 0),
        steps: Number(a.steps || 0),
        distance_km: Number(a.distance_km || 0),
        notes: String(a.notes || "").slice(0, 500),
      }));
      if (
        valid.some(
          (a) =>
            !a.activity_date ||
            !Number.isInteger(a.duration_minutes) ||
            a.duration_minutes < 1 ||
            a.calories < 0 ||
            a.steps < 0 ||
            a.distance_km < 0
        )
      )
        throw new Error("Backup contains invalid activity values.");
      const { error } = await sb.from("activities").insert(valid);
      if (error) throw error;
      await loadActivities();
      renderAll();
      toast(`${valid.length} activities imported.`);
    } catch (err) {
      toast(err.message || "Could not import backup.", "error");
    } finally {
      $("importFile").value = "";
    }
  }
  async function saveProfile(e) {
    e.preventDefault();
    const name = $("profileName").value.trim();
    if (!name) {
      toast("Please enter a display name.", "error");
      return;
    }
    try {
      const { data, error } = await sb
        .from("profiles")
        .update({ display_name: name })
        .eq("id", user.id)
        .select()
        .single();
      if (error) throw error;
      profile = data;
      updateIdentity();
      toast("Profile updated.");
    } catch (err) {
      toast(err.message, "error");
    }
  }
  async function saveSetting(field, value) {
    try {
      const { data, error } = await sb
        .from("profiles")
        .update({ [field]: value })
        .eq("id", user.id)
        .select()
        .single();
      if (error) throw error;
      profile = data;
      applyPreferences();
      renderAll();
      toast("Preference saved.");
    } catch (err) {
      toast(err.message, "error");
    }
  }
  async function signOut() {
    if (!sb) return;
    const { error } = await sb.auth.signOut();
    if (error) {
      toast(error.message, "error");
      return;
    }
    user = null;
    profile = null;
    activities = [];
    showAuth();
    toast("You have signed out.");
  }
  async function resetPassword() {
    if (!user?.email) return;
    const { error } = await sb.auth.resetPasswordForEmail(user.email, {
      redirectTo: location.href,
    });
    if (error) toast(error.message, "error");
    else toast("Password reset email sent.");
  }
  async function enableNotifications() {
    if (!("Notification" in window)) {
      toast("This browser does not support notifications.", "error");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      new Notification("FitPulse Pro", {
        body: "Notifications are enabled. Keep moving at your own pace.",
      });
      toast(
        "Notifications enabled. This app can notify while open when you choose a reminder."
      );
    } else toast("Notification permission was not granted.", "error");
  }
  async function deleteAll() {
    if (!confirm("Delete ALL your activity records? This cannot be undone."))
      return;
    if (
      !confirm(
        "Please confirm again: permanently delete your activity history?"
      )
    )
      return;
    try {
      const { error } = await sb
        .from("activities")
        .delete()
        .eq("user_id", user.id);
      if (error) throw error;
      await loadActivities();
      renderAll();
      toast("All activity records deleted.");
    } catch (err) {
      toast(err.message, "error");
    }
  }
  function renderAll() {
    if (!profile) return;
    renderDashboard();
    renderHistory();
    renderGoals();
    if ($("page-analytics").classList.contains("active")) renderAnalytics();
    if ($("page-calendar").classList.contains("active")) renderCalendar();
  }
  function initEvents() {
    document
      .querySelectorAll("[data-auth-tab]")
      .forEach((b) =>
        b.addEventListener("click", () => setAuthMode(b.dataset.authTab))
      );
    $("authForm").addEventListener("submit", authSubmit);
    document
      .querySelectorAll(".nav-link")
      .forEach((b) =>
        b.addEventListener("click", () => navigate(b.dataset.page))
      );
    document
      .querySelectorAll("[data-go]")
      .forEach((b) =>
        b.addEventListener("click", () => navigate(b.dataset.go))
      );
    $("activityForm").addEventListener("submit", saveActivity);
    $("cancelEditBtn").addEventListener("click", resetActivityForm);
    $("historySearch").addEventListener("input", renderHistory);
    ["historyType", "historyFrom", "historyTo"].forEach((id) =>
      $(id).addEventListener("change", renderHistory)
    );
    $("clearFilters").addEventListener("click", () => {
      $("historySearch").value = "";
      $("historyType").value = "";
      $("historyFrom").value = "";
      $("historyTo").value = "";
      renderHistory();
    });
    $("historyList").addEventListener("click", (e) => {
      const edit = e.target.closest("[data-edit]"),
        del = e.target.closest("[data-delete]");
      if (edit) editActivity(edit.dataset.edit);
      if (del) deleteActivity(del.dataset.delete);
    });
    $("goalsForm").addEventListener("submit", saveGoals);
    $("exportCsvBtn").addEventListener("click", exportCSV);
    $("prevMonth").addEventListener("click", () => {
      calendarCursor.setMonth(calendarCursor.getMonth() - 1);
      renderCalendar();
    });
    $("nextMonth").addEventListener("click", () => {
      calendarCursor.setMonth(calendarCursor.getMonth() + 1);
      renderCalendar();
    });
    $("calendarGrid").addEventListener("click", (e) => {
      const b = e.target.closest("[data-day]");
      if (b) {
        selectedCalendarDay = b.dataset.day;
        renderCalendar();
      }
    });
    $("profileForm").addEventListener("submit", saveProfile);
    $("passwordResetBtn").addEventListener("click", resetPassword);
    $("profileSignOutBtn").addEventListener("click", signOut);
    $("signOutBtn").addEventListener("click", signOut);
    $("themeSelect").addEventListener("change", (e) =>
      saveSetting("theme", e.target.value)
    );
    $("unitSelect").addEventListener("change", (e) =>
      saveSetting("distance_unit", e.target.value)
    );
    $("backupBtn").addEventListener("click", backup);
    $("importFile").addEventListener("change", (e) => {
      if (e.target.files[0]) importBackup(e.target.files[0]);
    });
    $("deleteAllBtn").addEventListener("click", deleteAll);
    $("notificationBtn").addEventListener("click", enableNotifications);
    $("reminderSettingBtn").addEventListener("click", enableNotifications);
    $("menuBtn").addEventListener("click", () =>
      $("sidebar").classList.toggle("open")
    );
    document.addEventListener("click", (e) => {
      if (
        window.innerWidth < 900 &&
        !e.target.closest("#sidebar") &&
        !e.target.closest("#menuBtn")
      )
        $("sidebar").classList.remove("open");
    });
  }
  async function init() {
    initEvents();
    $("actDate").value = todayISO();
    setAuthMode("login");
    if (!configured || !window.supabase) {
      $("configWarning").classList.remove("hidden");
      return;
    }
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const {
      data: { session },
    } = await sb.auth.getSession();
    if (session) {
      user = session.user;
      await enterApp();
    } else showAuth();
    sb.auth.onAuthStateChange((_event, session) => {
      if (session && !user) {
        user = session.user;
        enterApp();
      } else if (!session && user) {
        user = null;
        profile = null;
        activities = [];
        showAuth();
      }
    });
  }
  document.addEventListener("DOMContentLoaded", init);
})();