/* ═══════════════════════════════════════════════════════════
   DailyPulse — Application Engine
   Complete logic for tasks, health, study, alarms, analytics
   All data persisted via LocalStorage
   ═══════════════════════════════════════════════════════════ */

// ── Data Store ──
const KEYS = {
  TASKS: 'dp_tasks',
  HABITS: 'dp_habits',
  HEALTH: 'dp_health',
  STUDY: 'dp_study_sessions',
  ALARMS: 'dp_alarms',
  STREAK: 'dp_streak',
  DAILY_HISTORY: 'dp_daily_history',
  NOTIFICATIONS: 'dp_notifications',
  PROFILE: 'dp_profile',
  STACK_CACHE: 'dp_stack_cache'
};

function loadData(key, fallback = []) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; }
  catch { return fallback; }
}
function saveData(key, data) { localStorage.setItem(key, JSON.stringify(data)); }
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function todayStr() { return new Date().toISOString().split('T')[0]; }

// ── State ──
let tasks = loadData(KEYS.TASKS);
let habits = loadData(KEYS.HABITS);
let healthData = loadData(KEYS.HEALTH);
let studySessions = loadData(KEYS.STUDY);
let alarms = loadData(KEYS.ALARMS);
let notifications = loadData(KEYS.NOTIFICATIONS);
let streakData = loadData(KEYS.STREAK, { count: 0, lastDate: null });
let dailyHistory = loadData(KEYS.DAILY_HISTORY);

let currentFilter = 'all';
let currentTimerMode = 'pomodoro';
let analyticsPeriod = 'week';
let selectedHabitIcon = '💧';

// Profile State
let profile = loadData(KEYS.PROFILE, {
  name: '',
  bio: '',
  avatarGradient: 'from-neon-purple to-neon-pink',
  avatarEmoji: '',
  targetWeight: null
});
let selectedAvatarGradient = profile.avatarGradient;
let selectedAvatarEmoji = profile.avatarEmoji;

// Timer State
let timerInterval = null;
let timerRunning = false;
let timerSeconds = 25 * 60;
let timerTotalSeconds = 25 * 60;
let pomodoroPhase = 'focus'; // 'focus' or 'break'
let pomodoroSession = 0;
let pomodoroMaxSessions = 4;
let stopwatchSeconds = 0;

// Alarm State
let activeAlarmSound = null;
let alarmCheckInterval = null;

// ═══════════════════════════════════════════════════
// ── NAVIGATION ──
// ═══════════════════════════════════════════════════
function navigateTo(page) {
  document.querySelectorAll('.page-section').forEach(s => s.classList.add('hidden'));
  const section = document.getElementById(`section-${page}`);
  if (section) {
    section.classList.remove('hidden');
    // Re-trigger animation
    section.style.animation = 'none';
    section.offsetHeight; // reflow
    section.style.animation = '';
  }

  // Update nav active states
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.mobile-nav-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll(`[data-nav="${page}"]`).forEach(b => b.classList.add('active'));

  // Update page title
  const titles = { dashboard: 'Dashboard', tasks: 'Tasks & Lists', health: 'Health Tracker', study: 'Study Hub', alarms: 'Alarms & Reminders', stack: 'Productivity Stack' };
  document.getElementById('page-title').textContent = titles[page] || 'Dashboard';

  // Close sidebar on mobile
  closeSidebar();

  // Refresh section data
  if (page === 'dashboard') refreshDashboard();
  if (page === 'tasks') { renderTodoList(); renderHabitList(); }
  if (page === 'health') { renderHealthRings(); renderHealthHistory(); }
  if (page === 'study') { refreshTips(); updateStudyStats(); }
  if (page === 'alarms') { renderAlarmsList(); renderTaskReminders(); }
  if (page === 'stack') { renderStack(); }
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  sidebar.classList.toggle('-translate-x-full');
  overlay.classList.toggle('hidden');
}
function closeSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  if (!sidebar.classList.contains('-translate-x-full') && window.innerWidth < 1024) {
    sidebar.classList.add('-translate-x-full');
    overlay.classList.add('hidden');
  }
}

// ═══════════════════════════════════════════════════
// ── LIVE CLOCK ──
// ═══════════════════════════════════════════════════
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  document.getElementById('live-clock').textContent = `${h}:${m}:${s}`;

  const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  document.getElementById('live-date').textContent = now.toLocaleDateString('en-US', options);

  // Update reset timer
  updateResetTimer(now);
}

function updateResetTimer(now) {
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  const diff = tomorrow - now;
  const hours = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  const el = document.getElementById('reset-timer');
  if (el) el.textContent = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const dayProgress = document.getElementById('day-progress-bar');
  if (dayProgress) {
    const elapsed = (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds());
    const pct = (elapsed / 86400) * 100;
    dayProgress.style.width = `${pct}%`;
  }
}

// ═══════════════════════════════════════════════════
// ── TOAST NOTIFICATIONS ──
// ═══════════════════════════════════════════════════
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icons = {
    success: '✓',
    error: '✗',
    info: 'ℹ',
    warning: '⚠'
  };
  toast.innerHTML = `<span class="text-lg">${icons[type] || 'ℹ'}</span> ${message}`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ═══════════════════════════════════════════════════
// ── TASKS (TO-DO LIST) ──
// ═══════════════════════════════════════════════════
function openTaskModal(editId = null) {
  const modal = document.getElementById('task-modal');
  modal.classList.remove('hidden');
  if (editId) {
    const task = tasks.find(t => t.id === editId);
    if (task) {
      document.getElementById('task-modal-title').textContent = 'Edit Task';
      document.getElementById('task-input-name').value = task.title;
      document.getElementById('task-input-category').value = task.category;
      document.getElementById('task-input-priority').value = task.priority;
      document.getElementById('task-input-time').value = task.scheduledTime || '';
      document.getElementById('task-edit-id').value = editId;
      document.getElementById('task-submit-btn').textContent = 'Update Task';
    }
  } else {
    document.getElementById('task-modal-title').textContent = 'New Task';
    document.getElementById('task-input-name').value = '';
    document.getElementById('task-input-category').value = 'work';
    document.getElementById('task-input-priority').value = 'medium';
    document.getElementById('task-input-time').value = '';
    document.getElementById('task-edit-id').value = '';
    document.getElementById('task-submit-btn').textContent = 'Add Task';
  }
  document.getElementById('task-input-name').focus();
}

function closeTaskModal() {
  document.getElementById('task-modal').classList.add('hidden');
}

function saveTask() {
  const name = document.getElementById('task-input-name').value.trim();
  if (!name) { showToast('Please enter a task name', 'warning'); return; }

  const editId = document.getElementById('task-edit-id').value;
  const taskData = {
    title: name,
    category: document.getElementById('task-input-category').value,
    priority: document.getElementById('task-input-priority').value,
    scheduledTime: document.getElementById('task-input-time').value || null
  };

  if (editId) {
    const idx = tasks.findIndex(t => t.id === editId);
    if (idx !== -1) {
      tasks[idx] = { ...tasks[idx], ...taskData };
      showToast('Task updated!', 'success');
    }
  } else {
    tasks.push({
      id: genId(),
      ...taskData,
      completed: false,
      createdAt: Date.now(),
      date: todayStr()
    });
    showToast('Task added!', 'success');
  }

  saveData(KEYS.TASKS, tasks);
  closeTaskModal();
  renderTodoList();
  refreshDashboard();
}

function toggleTaskComplete(id) {
  const task = tasks.find(t => t.id === id);
  if (task) {
    task.completed = !task.completed;
    saveData(KEYS.TASKS, tasks);
    renderTodoList();
    refreshDashboard();
  }
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  saveData(KEYS.TASKS, tasks);
  renderTodoList();
  refreshDashboard();
  showToast('Task deleted', 'info');
}

function filterTasks(filter) {
  currentFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll(`[data-filter="${filter}"]`).forEach(b => b.classList.add('active'));
  renderTodoList();
}

function renderTodoList() {
  const container = document.getElementById('todo-list');
  let filtered = tasks;
  if (currentFilter !== 'all') filtered = tasks.filter(t => t.category === currentFilter);

  // Sort: incomplete first, then by priority
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  filtered.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return (priorityOrder[a.priority] || 1) - (priorityOrder[b.priority] || 1);
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">
      <svg class="w-12 h-12 text-gray-700 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
      <p class="text-sm text-gray-500">No tasks${currentFilter !== 'all' ? ` in "${currentFilter}"` : ''}. Add some!</p>
    </div>`;
    return;
  }

  container.innerHTML = filtered.map(t => `
    <div class="task-item ${t.completed ? 'completed' : ''}" data-id="${t.id}">
      <button class="task-checkbox ${t.completed ? 'checked' : ''}" onclick="toggleTaskComplete('${t.id}')">
        <svg class="w-3 h-3 ${t.completed ? '' : 'hidden'}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
      </button>
      <span class="priority-dot ${t.priority}"></span>
      <div class="flex-1 min-w-0">
        <p class="task-name text-sm font-medium truncate">${escHtml(t.title)}</p>
        ${t.scheduledTime ? `<p class="text-[10px] text-gray-500 mt-0.5">⏰ ${formatTime12(t.scheduledTime)}</p>` : ''}
      </div>
      <span class="category-badge ${t.category}">${t.category}</span>
      <div class="task-actions">
        <button class="task-action-btn" onclick="openTaskModal('${t.id}')"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
        <button class="task-action-btn delete" onclick="deleteTask('${t.id}')"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
      </div>
    </div>
  `).join('');
}

// ═══════════════════════════════════════════════════
// ── DAILY HABITS CHECKLIST ──
// ═══════════════════════════════════════════════════
function checkDailyReset() {
  const today = todayStr();
  habits.forEach(h => {
    if (h.lastReset !== today) {
      // Save yesterday's state to history
      saveDailySnapshot(h.lastReset);
      h.completed = false;
      h.lastReset = today;
    }
  });
  saveData(KEYS.HABITS, habits);
}

function saveDailySnapshot(date) {
  if (!date) return;
  const existingIdx = dailyHistory.findIndex(d => d.date === date);
  const snapshot = {
    date: date,
    tasksCompleted: tasks.filter(t => t.date === date && t.completed).length,
    totalTasks: tasks.filter(t => t.date === date).length,
    habitsCompleted: habits.filter(h => h.completed).length,
    totalHabits: habits.length,
    studyMinutes: studySessions.filter(s => s.date === date).reduce((a, s) => a + (s.duration || 0), 0) / 60,
    healthScore: calculateHealthScore(healthData.find(h => h.date === date))
  };
  if (existingIdx !== -1) {
    dailyHistory[existingIdx] = snapshot;
  } else {
    dailyHistory.push(snapshot);
  }
  // Keep last 90 days
  dailyHistory = dailyHistory.slice(-90);
  saveData(KEYS.DAILY_HISTORY, dailyHistory);
}

function openHabitModal() {
  document.getElementById('habit-modal').classList.remove('hidden');
  document.getElementById('habit-input-name').value = '';
  selectedHabitIcon = '💧';
  document.querySelectorAll('.habit-icon-btn').forEach(b => b.classList.remove('selected'));
  document.querySelector('.habit-icon-btn').classList.add('selected');
  document.getElementById('habit-input-name').focus();
}

function closeHabitModal() {
  document.getElementById('habit-modal').classList.add('hidden');
}

function selectHabitIcon(btn, icon) {
  selectedHabitIcon = icon;
  document.querySelectorAll('.habit-icon-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
}

function saveHabit() {
  const name = document.getElementById('habit-input-name').value.trim();
  if (!name) { showToast('Please enter a habit name', 'warning'); return; }

  habits.push({
    id: genId(),
    title: name,
    icon: selectedHabitIcon,
    completed: false,
    lastReset: todayStr(),
    createdAt: Date.now()
  });

  saveData(KEYS.HABITS, habits);
  closeHabitModal();
  renderHabitList();
  refreshDashboard();
  showToast('Habit added!', 'success');
}

function toggleHabit(id) {
  const habit = habits.find(h => h.id === id);
  if (habit) {
    habit.completed = !habit.completed;
    saveData(KEYS.HABITS, habits);
    renderHabitList();
    refreshDashboard();
  }
}

function deleteHabit(id) {
  habits = habits.filter(h => h.id !== id);
  saveData(KEYS.HABITS, habits);
  renderHabitList();
  refreshDashboard();
  showToast('Habit removed', 'info');
}

function renderHabitList() {
  const container = document.getElementById('habit-list');
  if (habits.length === 0) {
    container.innerHTML = `<div class="empty-state">
      <svg class="w-12 h-12 text-gray-700 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
      <p class="text-sm text-gray-500">No daily habits yet. Track your routines!</p>
    </div>`;
    return;
  }

  container.innerHTML = habits.map(h => `
    <div class="task-item ${h.completed ? 'completed' : ''}">
      <button class="task-checkbox ${h.completed ? 'checked' : ''}" onclick="toggleHabit('${h.id}')">
        <svg class="w-3 h-3 ${h.completed ? '' : 'hidden'}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
      </button>
      <span class="text-lg">${h.icon}</span>
      <p class="task-name text-sm font-medium flex-1">${escHtml(h.title)}</p>
      <button class="task-action-btn delete" onclick="deleteHabit('${h.id}')"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
    </div>
  `).join('');
}

function renderDashboardChecklist() {
  const container = document.getElementById('dashboard-checklist');
  const progressText = document.getElementById('checklist-progress-text');
  const progressBar = document.getElementById('checklist-progress-bar');

  if (habits.length === 0) {
    container.innerHTML = `<p class="text-sm text-gray-500 italic">No daily habits added yet. Go to Tasks to add some!</p>`;
    progressText.textContent = '0/0';
    progressBar.style.width = '0%';
    return;
  }

  const done = habits.filter(h => h.completed).length;
  const total = habits.length;
  const pct = total > 0 ? (done / total) * 100 : 0;

  progressText.textContent = `${done}/${total}`;
  progressBar.style.width = `${pct}%`;

  container.innerHTML = habits.map(h => `
    <div class="task-item ${h.completed ? 'completed' : ''}" style="padding: 0.5rem 0.75rem;">
      <button class="task-checkbox ${h.completed ? 'checked' : ''}" onclick="toggleHabit('${h.id}'); renderDashboardChecklist();">
        <svg class="w-3 h-3 ${h.completed ? '' : 'hidden'}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
      </button>
      <span class="text-base">${h.icon}</span>
      <p class="task-name text-sm font-medium flex-1">${escHtml(h.title)}</p>
    </div>
  `).join('');
}

// ═══════════════════════════════════════════════════
// ── HEALTH TRACKER ──
// ═══════════════════════════════════════════════════
function logHealthData() {
  const weight = parseFloat(document.getElementById('health-weight').value);
  const water = parseInt(document.getElementById('health-water').value);
  const calories = parseInt(document.getElementById('health-calories').value);

  if (isNaN(weight) && isNaN(water) && isNaN(calories)) {
    showToast('Please enter at least one health metric', 'warning');
    return;
  }

  const today = todayStr();
  const existingIdx = healthData.findIndex(h => h.date === today);
  const entry = {
    date: today,
    weight: isNaN(weight) ? null : weight,
    water: isNaN(water) ? null : water,
    calories: isNaN(calories) ? null : calories
  };

  if (existingIdx !== -1) {
    // Merge: keep existing values if new ones are empty
    if (entry.weight === null) entry.weight = healthData[existingIdx].weight;
    if (entry.water === null) entry.water = healthData[existingIdx].water;
    if (entry.calories === null) entry.calories = healthData[existingIdx].calories;
    healthData[existingIdx] = entry;
  } else {
    healthData.push(entry);
  }

  saveData(KEYS.HEALTH, healthData);
  renderHealthRings();
  renderHealthHistory();
  refreshDashboard();

  // Clear inputs
  document.getElementById('health-weight').value = '';
  document.getElementById('health-water').value = '';
  document.getElementById('health-calories').value = '';

  showToast('Health data logged!', 'success');
}

function calculateHealthScore(entry) {
  if (!entry) return 0;
  let score = 0;
  let factors = 0;

  if (entry.water !== null) {
    factors++;
    if (entry.water >= 8) score += 100;
    else if (entry.water >= 5) score += 66;
    else score += 33;
  }
  if (entry.calories !== null) {
    factors++;
    if (entry.calories >= 1500 && entry.calories <= 2500) score += 100;
    else if (entry.calories >= 1200 && entry.calories <= 3000) score += 66;
    else score += 33;
  }
  if (entry.weight !== null) {
    factors++;
    // Weight is neutral for scoring — presence is what counts
    score += 66;
  }
  return factors > 0 ? Math.round(score / factors) : 0;
}

function getGradeClass(score) {
  if (score >= 70) return 'grade-good';
  if (score >= 40) return 'grade-intermediate';
  return 'grade-poor';
}

function getGradeLabel(score) {
  if (score >= 70) return 'Good';
  if (score >= 40) return 'Intermediate';
  return 'Poor';
}

function getGradeColor(score) {
  if (score >= 70) return '#10b981';
  if (score >= 40) return '#f59e0b';
  return '#ef4444';
}

function renderHealthRings() {
  const today = todayStr();
  const entry = healthData.find(h => h.date === today);
  const circumference = 2 * Math.PI * 52; // ~326.73

  // Weight Ring
  const weightRing = document.getElementById('weight-ring');
  const weightValue = document.getElementById('weight-value');
  const weightGrade = document.getElementById('weight-grade');
  if (entry && entry.weight !== null) {
    weightValue.textContent = entry.weight;
    // Calculate weight trend
    const prev = healthData.filter(h => h.weight !== null && h.date !== today).slice(-1)[0];
    const diff = prev ? (entry.weight - prev.weight).toFixed(1) : 0;
    const trendText = prev ? (diff > 0 ? `↑ ${diff}kg` : diff < 0 ? `↓ ${Math.abs(diff)}kg` : 'Stable') : 'First Entry';
    weightGrade.textContent = trendText;
    weightGrade.className = 'text-sm font-bold mt-3 ' + (diff > 0 ? 'grade-intermediate' : diff < 0 ? 'grade-good' : 'grade-good');
    const pct = Math.min(1, 0.7); // Show 70% ring for presence
    weightRing.style.strokeDashoffset = circumference * (1 - pct);
    weightRing.setAttribute('stroke', diff > 0 ? '#f59e0b' : '#10b981');
  } else {
    weightValue.textContent = '—';
    weightGrade.textContent = 'No Data';
    weightGrade.className = 'text-sm font-bold mt-3 text-gray-500';
    weightRing.style.strokeDashoffset = circumference;
  }

  // Water Ring
  const waterRing = document.getElementById('water-ring');
  const waterValue = document.getElementById('water-value');
  const waterGrade = document.getElementById('water-grade');
  if (entry && entry.water !== null) {
    waterValue.textContent = entry.water;
    const pct = Math.min(1, entry.water / 10);
    waterRing.style.strokeDashoffset = circumference * (1 - pct);
    let grade, gradeClass, color;
    if (entry.water >= 8) { grade = 'Good'; gradeClass = 'grade-good'; color = '#10b981'; }
    else if (entry.water >= 5) { grade = 'Intermediate'; gradeClass = 'grade-intermediate'; color = '#f59e0b'; }
    else { grade = 'Poor'; gradeClass = 'grade-poor'; color = '#ef4444'; }
    waterGrade.textContent = `${grade} (${entry.water}/8+)`;
    waterGrade.className = `text-sm font-bold mt-3 ${gradeClass}`;
    waterRing.setAttribute('stroke', color);
  } else {
    waterValue.textContent = '—';
    waterGrade.textContent = 'No Data';
    waterGrade.className = 'text-sm font-bold mt-3 text-gray-500';
    waterRing.style.strokeDashoffset = circumference;
  }

  // Calories Ring
  const calRing = document.getElementById('calories-ring');
  const calValue = document.getElementById('calories-value');
  const calGrade = document.getElementById('calories-grade');
  if (entry && entry.calories !== null) {
    calValue.textContent = entry.calories;
    const pct = Math.min(1, entry.calories / 3000);
    calRing.style.strokeDashoffset = circumference * (1 - pct);
    let grade, gradeClass, color;
    if (entry.calories >= 1500 && entry.calories <= 2500) { grade = 'Good'; gradeClass = 'grade-good'; color = '#10b981'; }
    else if (entry.calories >= 1200 && entry.calories <= 3000) { grade = 'Intermediate'; gradeClass = 'grade-intermediate'; color = '#f59e0b'; }
    else { grade = 'Poor'; gradeClass = 'grade-poor'; color = '#ef4444'; }
    calGrade.textContent = `${grade} (${entry.calories} kcal)`;
    calGrade.className = `text-sm font-bold mt-3 ${gradeClass}`;
    calRing.setAttribute('stroke', color);
  } else {
    calValue.textContent = '—';
    calGrade.textContent = 'No Data';
    calGrade.className = 'text-sm font-bold mt-3 text-gray-500';
    calRing.style.strokeDashoffset = circumference;
  }
}

function renderHealthHistory() {
  const body = document.getElementById('health-history-body');
  const sorted = [...healthData].sort((a, b) => b.date.localeCompare(a.date));

  if (sorted.length === 0) {
    body.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-gray-500 text-sm italic">No health data logged yet.</td></tr>';
    return;
  }

  body.innerHTML = sorted.map(entry => {
    const score = calculateHealthScore(entry);
    const gradeClass = getGradeClass(score);
    const gradeLabel = getGradeLabel(score);
    return `
      <tr class="hover:bg-surface-3/30 transition">
        <td class="py-3 pr-4 text-gray-300 font-medium">${formatDateShort(entry.date)}</td>
        <td class="py-3 pr-4">${entry.weight !== null ? entry.weight + ' kg' : '—'}</td>
        <td class="py-3 pr-4">${entry.water !== null ? entry.water + ' glasses' : '—'}</td>
        <td class="py-3 pr-4">${entry.calories !== null ? entry.calories + ' kcal' : '—'}</td>
        <td class="py-3 pr-4"><span class="${gradeClass} font-bold">${gradeLabel}</span></td>
        <td class="py-3"><button onclick="deleteHealthEntry('${entry.date}')" class="task-action-btn delete" style="opacity:1"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button></td>
      </tr>
    `;
  }).join('');
}

function deleteHealthEntry(date) {
  healthData = healthData.filter(h => h.date !== date);
  saveData(KEYS.HEALTH, healthData);
  renderHealthRings();
  renderHealthHistory();
  refreshDashboard();
  showToast('Health entry deleted', 'info');
}

// ═══════════════════════════════════════════════════
// ── STUDY TIMER ──
// ═══════════════════════════════════════════════════
function setTimerMode(mode) {
  if (timerRunning) { showToast('Stop current timer first', 'warning'); return; }
  currentTimerMode = mode;
  document.querySelectorAll('.timer-mode-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll(`[data-mode="${mode}"]`).forEach(b => b.classList.add('active'));

  const pomoSettings = document.getElementById('pomodoro-settings');
  const sessionCounter = document.getElementById('session-counter');

  if (mode === 'pomodoro') {
    pomoSettings.style.display = 'flex';
    sessionCounter.style.display = 'flex';
    timerSeconds = parseInt(document.getElementById('pomo-focus').value) * 60;
    timerTotalSeconds = timerSeconds;
    pomodoroPhase = 'focus';
    pomodoroSession = 0;
    document.getElementById('timer-label').textContent = 'Focus Session';
  } else {
    pomoSettings.style.display = 'none';
    sessionCounter.style.display = 'none';
    stopwatchSeconds = 0;
    timerSeconds = 0;
    document.getElementById('timer-label').textContent = 'Stopwatch';
  }

  updateTimerDisplay();
  updateTimerRing();
  renderSessionDots();
}

function toggleTimer() {
  if (timerRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function startTimer() {
  timerRunning = true;
  document.getElementById('timer-play-icon').classList.add('hidden');
  document.getElementById('timer-pause-icon').classList.remove('hidden');

  if (currentTimerMode === 'pomodoro') {
    if (timerSeconds <= 0) {
      timerSeconds = parseInt(document.getElementById('pomo-focus').value) * 60;
      timerTotalSeconds = timerSeconds;
    }
    timerInterval = setInterval(() => {
      timerSeconds--;
      updateTimerDisplay();
      updateTimerRing();
      if (timerSeconds <= 0) {
        clearInterval(timerInterval);
        timerRunning = false;
        document.getElementById('timer-play-icon').classList.remove('hidden');
        document.getElementById('timer-pause-icon').classList.add('hidden');
        onPomodoroComplete();
      }
    }, 1000);
  } else {
    timerInterval = setInterval(() => {
      stopwatchSeconds++;
      timerSeconds = stopwatchSeconds;
      updateTimerDisplay();
    }, 1000);
  }
}

function pauseTimer() {
  timerRunning = false;
  clearInterval(timerInterval);
  document.getElementById('timer-play-icon').classList.remove('hidden');
  document.getElementById('timer-pause-icon').classList.add('hidden');
}

function resetTimer() {
  pauseTimer();

  // Save session if there was meaningful time
  const elapsed = currentTimerMode === 'pomodoro' ? (timerTotalSeconds - timerSeconds) : stopwatchSeconds;
  if (elapsed >= 10) {
    saveStudySession(elapsed);
  }

  if (currentTimerMode === 'pomodoro') {
    timerSeconds = parseInt(document.getElementById('pomo-focus').value) * 60;
    timerTotalSeconds = timerSeconds;
    pomodoroPhase = 'focus';
    pomodoroSession = 0;
    document.getElementById('timer-label').textContent = 'Focus Session';
    renderSessionDots();
  } else {
    stopwatchSeconds = 0;
    timerSeconds = 0;
  }

  updateTimerDisplay();
  updateTimerRing();
}

function onPomodoroComplete() {
  playSound('chime');
  if (pomodoroPhase === 'focus') {
    pomodoroSession++;
    const elapsed = parseInt(document.getElementById('pomo-focus').value) * 60;
    saveStudySession(elapsed);
    renderSessionDots();

    pomodoroMaxSessions = parseInt(document.getElementById('pomo-sessions').value);
    if (pomodoroSession >= pomodoroMaxSessions) {
      showToast(`🎉 All ${pomodoroMaxSessions} sessions complete! Great work!`, 'success');
      addNotification(`Completed ${pomodoroMaxSessions} Pomodoro sessions!`, 'success');
      pomodoroSession = 0;
      pomodoroPhase = 'focus';
      timerSeconds = parseInt(document.getElementById('pomo-focus').value) * 60;
      timerTotalSeconds = timerSeconds;
      document.getElementById('timer-label').textContent = 'Focus Session';
      renderSessionDots();
    } else {
      pomodoroPhase = 'break';
      timerSeconds = parseInt(document.getElementById('pomo-break').value) * 60;
      timerTotalSeconds = timerSeconds;
      document.getElementById('timer-label').textContent = 'Break Time';
      showToast('Break time! Take a rest.', 'info');
      startTimer();
    }
  } else {
    pomodoroPhase = 'focus';
    timerSeconds = parseInt(document.getElementById('pomo-focus').value) * 60;
    timerTotalSeconds = timerSeconds;
    document.getElementById('timer-label').textContent = 'Focus Session';
    showToast('Break over! Ready for next session.', 'info');
  }
  updateTimerDisplay();
  updateTimerRing();
}

function saveStudySession(durationSec) {
  const session = {
    id: genId(),
    date: todayStr(),
    duration: durationSec,
    type: currentTimerMode,
    subject: document.getElementById('study-subject').value.trim() || 'General Study',
    timestamp: Date.now()
  };
  studySessions.push(session);
  saveData(KEYS.STUDY, studySessions);
  renderStudyLog();
  updateStudyStats();
  refreshDashboard();
}

function updateTimerDisplay() {
  const display = document.getElementById('timer-display');
  if (currentTimerMode === 'pomodoro') {
    const m = Math.floor(timerSeconds / 60);
    const s = timerSeconds % 60;
    display.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  } else {
    const h = Math.floor(stopwatchSeconds / 3600);
    const m = Math.floor((stopwatchSeconds % 3600) / 60);
    const s = stopwatchSeconds % 60;
    if (h > 0) {
      display.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    } else {
      display.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
  }
}

function updateTimerRing() {
  const ring = document.getElementById('timer-progress-ring');
  const circumference = 2 * Math.PI * 90; // ~565.49
  if (currentTimerMode === 'pomodoro' && timerTotalSeconds > 0) {
    const pct = timerSeconds / timerTotalSeconds;
    ring.style.strokeDashoffset = circumference * (1 - pct);
    ring.style.stroke = pomodoroPhase === 'focus' ? '#7c3aed' : '#10b981';
  } else {
    ring.style.strokeDashoffset = 0;
    ring.style.stroke = '#00d4ff';
  }
}

function renderSessionDots() {
  const container = document.getElementById('session-counter');
  if (currentTimerMode !== 'pomodoro') return;
  pomodoroMaxSessions = parseInt(document.getElementById('pomo-sessions').value) || 4;
  let html = '<span class="text-xs text-gray-500 mr-1">Sessions:</span>';
  for (let i = 0; i < pomodoroMaxSessions; i++) {
    let cls = 'session-dot';
    if (i < pomodoroSession) cls += ' completed';
    else if (i === pomodoroSession && timerRunning) cls += ' active';
    html += `<div class="${cls}"></div>`;
  }
  container.innerHTML = html;
}

function renderStudyLog() {
  const container = document.getElementById('study-sessions-log');
  const todaySessions = studySessions.filter(s => s.date === todayStr()).sort((a, b) => b.timestamp - a.timestamp);

  if (todaySessions.length === 0) {
    container.innerHTML = '<p class="text-sm text-gray-600 italic">No sessions recorded today.</p>';
    return;
  }

  container.innerHTML = todaySessions.map(s => {
    const mins = Math.floor(s.duration / 60);
    const secs = s.duration % 60;
    const time = new Date(s.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    return `
      <div class="flex items-center gap-3 p-2.5 bg-surface-3/30 rounded-lg">
        <div class="w-8 h-8 rounded-lg ${s.type === 'pomodoro' ? 'bg-neon-purple/10 text-neon-purple' : 'bg-neon-cyan/10 text-neon-cyan'} flex items-center justify-center text-xs font-bold">${s.type === 'pomodoro' ? '🍅' : '⏱️'}</div>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium truncate">${escHtml(s.subject)}</p>
          <p class="text-[10px] text-gray-500">${time}</p>
        </div>
        <span class="text-sm font-bold tabular-nums">${mins}m ${secs}s</span>
      </div>
    `;
  }).join('');
}

function updateStudyStats() {
  const today = new Date();
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekStr = weekAgo.toISOString().split('T')[0];

  const weeklySess = studySessions.filter(s => s.date >= weekStr);
  const totalSec = weeklySess.reduce((a, s) => a + s.duration, 0);
  const totalH = Math.floor(totalSec / 3600);
  const totalM = Math.floor((totalSec % 3600) / 60);

  document.getElementById('weekly-sessions').textContent = weeklySess.length;
  document.getElementById('weekly-focus-time').textContent = `${totalH}h ${totalM}m`;

  const avgSec = weeklySess.length > 0 ? totalSec / weeklySess.length : 0;
  document.getElementById('avg-session').textContent = `${Math.round(avgSec / 60)}m`;

  // Best day
  const dayMap = {};
  weeklySess.forEach(s => {
    dayMap[s.date] = (dayMap[s.date] || 0) + s.duration;
  });
  let bestDay = '—';
  let bestSec = 0;
  for (const [date, sec] of Object.entries(dayMap)) {
    if (sec > bestSec) { bestSec = sec; bestDay = formatDateShort(date); }
  }
  document.getElementById('best-study-day').textContent = bestDay;
}

// ═══════════════════════════════════════════════════
// ── STUDY TIPS ──
// ═══════════════════════════════════════════════════
const STUDY_TIPS = [
  { title: 'Pomodoro Technique', tip: 'Work in focused 25-minute intervals with 5-minute breaks. After 4 cycles, take a 15-30 min break. This leverages your brain\'s natural attention rhythm.', color: '#ef4444', icon: '🍅' },
  { title: 'Active Recall', tip: 'Close your notes and try to recall what you learned. This forces your brain to strengthen neural pathways, improving long-term retention by 50%.', color: '#7c3aed', icon: '🧠' },
  { title: 'Spaced Repetition', tip: 'Review material at increasing intervals: 1 day, 3 days, 7 days, 14 days. This combats the forgetting curve and optimizes memory consolidation.', color: '#00d4ff', icon: '📊' },
  { title: 'Environment Design', tip: 'Designate a specific place for studying. Your brain associates environments with activities, making it easier to enter a "flow state" in a consistent location.', color: '#10b981', icon: '🏠' },
  { title: 'Two-Minute Rule', tip: 'If a task takes less than 2 minutes, do it immediately. This prevents small tasks from piling up and reduces cognitive load.', color: '#f59e0b', icon: '⚡' },
  { title: 'Teach to Learn', tip: 'Explain concepts as if teaching someone else. The Feynman Technique reveals gaps in understanding and solidifies your knowledge.', color: '#ec4899', icon: '👨‍🏫' },
  { title: 'Sleep & Memory', tip: 'Your brain consolidates memories during sleep. Studying before bed and getting 7-9 hours of sleep can boost retention by up to 40%.', color: '#8b5cf6', icon: '😴' },
  { title: 'Interleaving Practice', tip: 'Mix different topics or problem types in a single session. This builds stronger neural connections compared to studying one topic in isolation.', color: '#06b6d4', icon: '🔄' },
  { title: 'Time Blocking', tip: 'Schedule specific blocks of time for different subjects. This creates structure and reduces decision fatigue about what to study next.', color: '#14b8a6', icon: '📅' },
  { title: 'Hydration & Focus', tip: 'Even mild dehydration (1-2%) can impair cognitive performance. Keep water nearby and drink regularly to maintain optimal brain function.', color: '#3b82f6', icon: '💧' },
  { title: 'Digital Detox', tip: 'Put your phone in another room while studying. Research shows the mere presence of a smartphone reduces available cognitive capacity.', color: '#ef4444', icon: '📵' },
  { title: 'Chunking Strategy', tip: 'Break complex information into smaller, manageable chunks (5-9 items). This aligns with working memory limits and makes learning more efficient.', color: '#f97316', icon: '🧩' },
  { title: 'Exercise & Brain Power', tip: '20 minutes of moderate exercise before studying increases BDNF (brain-derived neurotrophic factor), enhancing learning capacity by up to 20%.', color: '#22c55e', icon: '🏃' },
  { title: 'Music for Focus', tip: 'Ambient sounds or lo-fi music at ~50-70 dB can boost creative thinking. Avoid music with lyrics during complex reading or writing tasks.', color: '#a855f7', icon: '🎵' },
  { title: 'Goal Setting (SMART)', tip: 'Set Specific, Measurable, Achievable, Relevant, and Time-bound goals for each study session. Vague goals like "study math" are 40% less effective.', color: '#0ea5e9', icon: '🎯' },
];

function refreshTips() {
  const container = document.getElementById('study-tips');
  // Select 3 random tips
  const shuffled = [...STUDY_TIPS].sort(() => 0.5 - Math.random());
  const selected = shuffled.slice(0, 3);

  container.innerHTML = selected.map(tip => `
    <div class="tip-card" style="border-left-color: ${tip.color}">
      <div class="flex items-center gap-2 mb-1.5">
        <span class="text-base">${tip.icon}</span>
        <h4 class="text-sm font-bold" style="color: ${tip.color}">${tip.title}</h4>
      </div>
      <p class="text-xs text-gray-400 leading-relaxed">${tip.tip}</p>
    </div>
  `).join('');
}

// ═══════════════════════════════════════════════════
// ── ALARMS & REMINDERS ──
// ═══════════════════════════════════════════════════
function addAlarm() {
  const time = document.getElementById('alarm-time').value;
  const label = document.getElementById('alarm-label').value.trim();
  const sound = document.getElementById('alarm-sound').value;

  if (!time) { showToast('Please set a time', 'warning'); return; }

  alarms.push({
    id: genId(),
    time: time,
    label: label || 'Alarm',
    sound: sound,
    active: true,
    fired: false
  });

  saveData(KEYS.ALARMS, alarms);
  renderAlarmsList();
  showToast('Alarm set!', 'success');

  document.getElementById('alarm-time').value = '';
  document.getElementById('alarm-label').value = '';
}

function toggleAlarm(id) {
  const alarm = alarms.find(a => a.id === id);
  if (alarm) {
    alarm.active = !alarm.active;
    alarm.fired = false;
    saveData(KEYS.ALARMS, alarms);
    renderAlarmsList();
  }
}

function deleteAlarm(id) {
  alarms = alarms.filter(a => a.id !== id);
  saveData(KEYS.ALARMS, alarms);
  renderAlarmsList();
  showToast('Alarm deleted', 'info');
}

function renderAlarmsList() {
  const container = document.getElementById('alarms-list');
  const active = alarms.filter(a => !a.fired || a.active);

  if (active.length === 0) {
    container.innerHTML = `<div class="empty-state">
      <svg class="w-12 h-12 text-gray-700 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>
      <p class="text-sm text-gray-500">No alarms set. Create your first alarm!</p>
    </div>`;
    return;
  }

  container.innerHTML = active.map(a => `
    <div class="alarm-item ${a.active ? '' : 'opacity-50'}">
      <div class="flex-1">
        <p class="text-2xl font-black tabular-nums">${formatTime12(a.time)}</p>
        <p class="text-xs text-gray-500 mt-0.5">${escHtml(a.label)}</p>
      </div>
      <label class="alarm-toggle">
        <input type="checkbox" ${a.active ? 'checked' : ''} onchange="toggleAlarm('${a.id}')" />
        <span class="slider"></span>
      </label>
      <button onclick="deleteAlarm('${a.id}')" class="task-action-btn delete" style="opacity:1"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
    </div>
  `).join('');
}

function checkAlarms() {
  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  alarms.forEach(a => {
    if (a.active && !a.fired && a.time === currentTime) {
      a.fired = true;
      fireAlarm(a);
    }
  });

  // Check task reminders
  tasks.forEach(t => {
    if (t.scheduledTime === currentTime && !t.completed && !t._reminded) {
      t._reminded = true;
      addNotification(`⏰ Reminder: ${t.title}`, 'warning');
      showToast(`⏰ Time for: ${t.title}`, 'warning');
      playSound('chime');
    }
  });

  saveData(KEYS.ALARMS, alarms);
}

function fireAlarm(alarm) {
  playSound(alarm.sound);
  document.getElementById('alarm-fire-title').textContent = formatTime12(alarm.time);
  document.getElementById('alarm-fire-label').textContent = alarm.label;
  document.getElementById('alarm-fire-modal').classList.remove('hidden');
  addNotification(`🔔 Alarm: ${alarm.label} (${formatTime12(alarm.time)})`, 'warning');
}

function dismissAlarm() {
  document.getElementById('alarm-fire-modal').classList.add('hidden');
  stopSound();
}

function renderTaskReminders() {
  const container = document.getElementById('task-reminders-list');
  const scheduledTasks = tasks.filter(t => t.scheduledTime).sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));

  if (scheduledTasks.length === 0) {
    container.innerHTML = '<p class="text-sm text-gray-500 italic">Add scheduled times to your tasks to see reminders here.</p>';
    return;
  }

  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  container.innerHTML = scheduledTasks.map(t => {
    const isPast = t.scheduledTime < currentTime;
    return `
      <div class="reminder-item ${isPast ? 'fired' : ''}">
        <div class="w-10 h-10 rounded-xl ${isPast ? 'bg-gray-800' : 'bg-neon-amber/10'} flex items-center justify-center flex-shrink-0">
          <span class="text-sm">${isPast ? '✓' : '⏰'}</span>
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium ${t.completed ? 'line-through text-gray-500' : ''} truncate">${escHtml(t.title)}</p>
          <p class="text-[10px] text-gray-500"><span class="category-badge ${t.category}" style="padding:1px 6px;font-size:9px;">${t.category}</span></p>
        </div>
        <span class="text-sm font-bold tabular-nums ${isPast ? 'text-gray-500' : 'text-neon-amber'}">${formatTime12(t.scheduledTime)}</span>
      </div>
    `;
  }).join('');
}

// ═══════════════════════════════════════════════════
// ── AUDIO (Web Audio API) ──
// ═══════════════════════════════════════════════════
let audioCtx = null;
let activeOscillators = [];

function getAudioContext() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playSound(type) {
  stopSound();
  const ctx = getAudioContext();

  const sounds = {
    chime: () => {
      const notes = [880, 1108.73, 1318.51, 1760];
      notes.forEach((freq, i) => {
        setTimeout(() => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          gain.gain.setValueAtTime(0.3, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.8);
          activeOscillators.push(osc);
        }, i * 200);
      });
    },
    pulse: () => {
      const playPulse = () => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
        activeOscillators.push(osc);
      };
      playPulse();
      setTimeout(playPulse, 400);
      setTimeout(playPulse, 800);
    },
    radar: () => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(800, ctx.currentTime + 0.5);
      osc.frequency.linearRampToValueAtTime(200, ctx.currentTime + 1);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.2);
      activeOscillators.push(osc);
    },
    gentle: () => {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        setTimeout(() => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 1);
          activeOscillators.push(osc);
        }, i * 300);
      });
    }
  };

  (sounds[type] || sounds.chime)();
}

function stopSound() {
  activeOscillators.forEach(osc => {
    try { osc.stop(); } catch (e) {}
  });
  activeOscillators = [];
}

// ═══════════════════════════════════════════════════
// ── NOTIFICATIONS ──
// ═══════════════════════════════════════════════════
function addNotification(message, type = 'info') {
  notifications.unshift({
    id: genId(),
    message,
    type,
    time: Date.now(),
    read: false
  });
  notifications = notifications.slice(0, 50); // Keep last 50
  saveData(KEYS.NOTIFICATIONS, notifications);
  updateNotificationBadge();
}

function updateNotificationBadge() {
  const unread = notifications.filter(n => !n.read).length;
  const badge = document.getElementById('notification-badge');
  if (unread > 0) {
    badge.textContent = unread > 9 ? '9+' : unread;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function toggleNotificationPanel() {
  const panel = document.getElementById('notification-panel');
  const isHidden = panel.classList.contains('hidden');

  if (isHidden) {
    panel.classList.remove('hidden');
    setTimeout(() => {
      panel.classList.remove('scale-95', 'opacity-0');
      panel.classList.add('scale-100', 'opacity-100');
    }, 10);
    renderNotifications();
    // Mark all as read
    notifications.forEach(n => n.read = true);
    saveData(KEYS.NOTIFICATIONS, notifications);
    updateNotificationBadge();
  } else {
    panel.classList.add('scale-95', 'opacity-0');
    panel.classList.remove('scale-100', 'opacity-100');
    setTimeout(() => panel.classList.add('hidden'), 200);
  }
}

function renderNotifications() {
  const container = document.getElementById('notification-list');
  if (notifications.length === 0) {
    container.innerHTML = '<p class="text-sm text-gray-500 p-4 text-center italic">No notifications</p>';
    return;
  }

  container.innerHTML = notifications.slice(0, 20).map(n => {
    const timeAgo = getTimeAgo(n.time);
    const colors = { success: 'text-neon-green', error: 'text-neon-red', warning: 'text-neon-amber', info: 'text-neon-cyan' };
    return `
      <div class="notification-item ${n.read ? '' : 'unread'}">
        <p class="text-sm ${colors[n.type] || 'text-gray-300'}">${n.message}</p>
        <p class="text-[10px] text-gray-600 mt-1">${timeAgo}</p>
      </div>
    `;
  }).join('');
}

function clearNotifications() {
  notifications = [];
  saveData(KEYS.NOTIFICATIONS, notifications);
  updateNotificationBadge();
  renderNotifications();
}

// ═══════════════════════════════════════════════════
// ── DASHBOARD & ANALYTICS ──
// ═══════════════════════════════════════════════════
function refreshDashboard() {
  // Tasks completed today
  const todayTasks = tasks.filter(t => t.completed);
  document.getElementById('stat-tasks-done').textContent = todayTasks.length;

  // Study time today
  const todayStudy = studySessions.filter(s => s.date === todayStr());
  const totalSec = todayStudy.reduce((a, s) => a + s.duration, 0);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  document.getElementById('stat-study-time').textContent = `${h}h ${m}m`;

  // Health score today
  const todayHealth = healthData.find(h => h.date === todayStr());
  const healthScore = calculateHealthScore(todayHealth);
  const healthEl = document.getElementById('stat-health-score');
  const healthBadge = document.getElementById('stat-health-badge');
  if (todayHealth) {
    healthEl.textContent = getGradeLabel(healthScore);
    healthEl.className = `text-3xl font-black tabular-nums ${getGradeClass(healthScore)}`;
    healthBadge.textContent = 'HEALTH';
    healthBadge.className = `text-[10px] font-semibold px-2 py-0.5 rounded-full`;
    healthBadge.style.color = getGradeColor(healthScore);
    healthBadge.style.background = getGradeColor(healthScore) + '1a';
  } else {
    healthEl.textContent = '—';
    healthEl.className = 'text-3xl font-black tabular-nums text-gray-500';
  }

  // Streak
  updateStreak();
  document.getElementById('stat-streak').textContent = streakData.count;

  // Then vs Now
  updateThenVsNow();

  // Dashboard checklist
  renderDashboardChecklist();
}

function updateStreak() {
  const today = todayStr();
  const todayDone = tasks.filter(t => t.completed).length > 0 || habits.filter(h => h.completed).length > 0;

  if (todayDone) {
    if (streakData.lastDate === today) {
      // Already counted today
    } else {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];
      if (streakData.lastDate === yesterdayStr) {
        streakData.count++;
      } else if (streakData.lastDate !== today) {
        streakData.count = 1;
      }
      streakData.lastDate = today;
    }
  }
  saveData(KEYS.STREAK, streakData);
}

function setAnalyticsPeriod(period) {
  analyticsPeriod = period;
  document.querySelectorAll('.analytics-period-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll(`[data-period="${period}"]`).forEach(b => b.classList.add('active'));
  updateThenVsNow();
}

function updateThenVsNow() {
  const now = new Date();
  let thenStart, thenEnd, nowStart, nowEnd;

  if (analyticsPeriod === 'week') {
    nowEnd = new Date(now);
    nowStart = new Date(now);
    nowStart.setDate(nowStart.getDate() - 7);
    thenEnd = new Date(nowStart);
    thenStart = new Date(thenEnd);
    thenStart.setDate(thenStart.getDate() - 7);
  } else {
    nowEnd = new Date(now);
    nowStart = new Date(now);
    nowStart.setDate(nowStart.getDate() - 30);
    thenEnd = new Date(nowStart);
    thenStart = new Date(thenEnd);
    thenStart.setDate(thenStart.getDate() - 30);
  }

  const thenStartStr = thenStart.toISOString().split('T')[0];
  const thenEndStr = thenEnd.toISOString().split('T')[0];
  const nowStartStr = nowStart.toISOString().split('T')[0];
  const nowEndStr = nowEnd.toISOString().split('T')[0];

  // Tasks
  const thenTasks = tasks.filter(t => t.date >= thenStartStr && t.date <= thenEndStr && t.completed).length;
  const nowTasks = tasks.filter(t => t.date >= nowStartStr && t.date <= nowEndStr && t.completed).length;

  // Study
  const thenStudySec = studySessions.filter(s => s.date >= thenStartStr && s.date <= thenEndStr).reduce((a, s) => a + s.duration, 0);
  const nowStudySec = studySessions.filter(s => s.date >= nowStartStr && s.date <= nowEndStr).reduce((a, s) => a + s.duration, 0);
  const thenStudyH = Math.round(thenStudySec / 3600 * 10) / 10;
  const nowStudyH = Math.round(nowStudySec / 3600 * 10) / 10;

  // Health
  const thenHealthEntries = healthData.filter(h => h.date >= thenStartStr && h.date <= thenEndStr);
  const nowHealthEntries = healthData.filter(h => h.date >= nowStartStr && h.date <= nowEndStr);
  const thenHealthScore = thenHealthEntries.length > 0 ? Math.round(thenHealthEntries.reduce((a, e) => a + calculateHealthScore(e), 0) / thenHealthEntries.length) : 0;
  const nowHealthScore = nowHealthEntries.length > 0 ? Math.round(nowHealthEntries.reduce((a, e) => a + calculateHealthScore(e), 0) / nowHealthEntries.length) : 0;

  // Update UI
  const maxBarHeight = 100;

  // Tasks bars
  const maxTasks = Math.max(thenTasks, nowTasks, 1);
  document.getElementById('then-tasks').textContent = thenTasks;
  document.getElementById('now-tasks').textContent = nowTasks;
  document.getElementById('then-tasks-bar').style.height = `${Math.max(20, (thenTasks / maxTasks) * maxBarHeight)}px`;
  document.getElementById('now-tasks-bar').style.height = `${Math.max(20, (nowTasks / maxTasks) * maxBarHeight)}px`;
  document.getElementById('tasks-growth').textContent = getGrowthText(thenTasks, nowTasks);
  document.getElementById('tasks-growth').className = `text-xs font-bold mt-3 ${nowTasks >= thenTasks ? 'text-neon-green' : 'text-neon-red'}`;

  // Study bars
  const maxStudy = Math.max(thenStudyH, nowStudyH, 1);
  document.getElementById('then-study').textContent = `${thenStudyH}h`;
  document.getElementById('now-study').textContent = `${nowStudyH}h`;
  document.getElementById('then-study-bar').style.height = `${Math.max(20, (thenStudyH / maxStudy) * maxBarHeight)}px`;
  document.getElementById('now-study-bar').style.height = `${Math.max(20, (nowStudyH / maxStudy) * maxBarHeight)}px`;
  document.getElementById('study-growth').textContent = getGrowthText(thenStudyH, nowStudyH);
  document.getElementById('study-growth').className = `text-xs font-bold mt-3 ${nowStudyH >= thenStudyH ? 'text-neon-green' : 'text-neon-red'}`;

  // Health bars
  const maxHealth = Math.max(thenHealthScore, nowHealthScore, 1);
  document.getElementById('then-health').textContent = thenHealthScore;
  document.getElementById('now-health').textContent = nowHealthScore;
  document.getElementById('then-health-bar').style.height = `${Math.max(20, (thenHealthScore / 100) * maxBarHeight)}px`;
  document.getElementById('now-health-bar').style.height = `${Math.max(20, (nowHealthScore / 100) * maxBarHeight)}px`;
  document.getElementById('health-growth').textContent = getGrowthText(thenHealthScore, nowHealthScore);
  document.getElementById('health-growth').className = `text-xs font-bold mt-3 ${nowHealthScore >= thenHealthScore ? 'text-neon-green' : 'text-neon-red'}`;
}

function getGrowthText(then, now) {
  if (then === 0 && now === 0) return 'No data yet';
  if (then === 0) return `↑ New activity!`;
  const pct = Math.round(((now - then) / then) * 100);
  if (pct > 0) return `↑ ${pct}% growth`;
  if (pct < 0) return `↓ ${Math.abs(pct)}% decline`;
  return '→ Steady';
}

// ═══════════════════════════════════════════════════
// ── UTILITY FUNCTIONS ──
// ═══════════════════════════════════════════════════
function escHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatTime12(time24) {
  if (!time24) return '';
  const [h, m] = time24.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getTimeAgo(timestamp) {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// ═══════════════════════════════════════════════════
// ── PROFILE MANAGEMENT ──
// ═══════════════════════════════════════════════════
function openProfileModal() {
  document.getElementById('profile-modal').classList.remove('hidden');
  document.getElementById('profile-input-name').value = profile.name;
  document.getElementById('profile-input-bio').value = profile.bio;
  document.getElementById('profile-input-weight').value = profile.targetWeight || '';
  
  selectedAvatarGradient = profile.avatarGradient;
  selectedAvatarEmoji = profile.avatarEmoji;
  
  // Set active color button
  document.querySelectorAll('.avatar-color-btn').forEach(b => {
    b.classList.toggle('selected', b.dataset.gradient === profile.avatarGradient);
  });
  
  // Set active emoji button
  document.querySelectorAll('#profile-modal .habit-icon-btn').forEach(b => {
    b.classList.remove('selected');
  });
  const emojiBtns = document.querySelectorAll('#profile-modal .habit-icon-btn');
  if (profile.avatarEmoji) {
    emojiBtns.forEach(b => {
      if (b.textContent.trim() === profile.avatarEmoji) b.classList.add('selected');
    });
  } else {
    if (emojiBtns[0]) emojiBtns[0].classList.add('selected');
  }
  
  updateProfilePreview();
}

function closeProfileModal() {
  document.getElementById('profile-modal').classList.add('hidden');
}

function selectAvatarColor(btn, gradient) {
  selectedAvatarGradient = gradient;
  document.querySelectorAll('.avatar-color-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  updateProfilePreview();
}

function selectAvatarEmoji(btn, emoji) {
  selectedAvatarEmoji = emoji;
  document.querySelectorAll('#profile-modal .habit-icon-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  updateProfilePreview();
}

function updateProfilePreview() {
  const preview = document.getElementById('profile-avatar-preview');
  const name = document.getElementById('profile-input-name').value.trim();
  const initials = getInitials(name);
  
  // Remove old gradient classes and add new ones
  preview.className = `w-20 h-20 rounded-2xl bg-gradient-to-br ${selectedAvatarGradient} flex items-center justify-center text-3xl font-black ring-4 ring-white/5 mb-3 transition-all duration-300`;
  preview.textContent = selectedAvatarEmoji || initials;
}

function saveProfile() {
  const name = document.getElementById('profile-input-name').value.trim();
  const bio = document.getElementById('profile-input-bio').value.trim();
  const targetWeight = parseFloat(document.getElementById('profile-input-weight').value) || null;
  
  profile = {
    name: name,
    bio: bio,
    avatarGradient: selectedAvatarGradient,
    avatarEmoji: selectedAvatarEmoji,
    targetWeight: targetWeight
  };
  
  saveData(KEYS.PROFILE, profile);
  applyProfile();
  closeProfileModal();
  refreshDashboard();
  showToast('Profile updated!', 'success');
}

// ═══════════════════════════════════════════════════════
// ── PRODUCTIVITY STACK & TIP JAR ──
// ═══════════════════════════════════════════════════════
let stackProducts = []; // Cached products from API
let currentStackFilter = 'all';

/**
 * Fetch affiliate products from the API and render the grid.
 * Falls back to localStorage cache if the API is unreachable.
 */
async function renderStack() {
  const grid = document.getElementById('stack-grid');
  if (!grid) return;

  try {
    const response = await fetch('/api/resources');
    if (!response.ok) throw new Error('API unavailable');
    const result = await response.json();
    stackProducts = result.data || [];
    // Cache for offline fallback
    saveData(KEYS.STACK_CACHE, stackProducts);
  } catch (err) {
    console.warn('Stack API unavailable, using cached data:', err.message);
    stackProducts = loadData(KEYS.STACK_CACHE);
  }

  renderStackGrid(stackProducts);
}

/**
 * Render the product card grid from an array of product objects.
 * Each card gets a staggered entrance animation delay.
 */
function renderStackGrid(products) {
  const grid = document.getElementById('stack-grid');
  if (!grid) return;

  // Apply current filter
  const filtered = currentStackFilter === 'all'
    ? products
    : products.filter(p => p.category === currentStackFilter);

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full text-center py-16">
        <svg class="w-12 h-12 text-gray-700 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
            d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
        </svg>
        <p class="text-sm text-gray-500">No products in this category yet.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map((product, index) => `
    <div class="stack-card" style="animation-delay: ${index * 0.08}s">
      <div class="stack-card-image">
        <img src="${escapeHTML(product.image_url)}" alt="${escapeHTML(product.title)}"
             onerror="this.style.display='none'; this.parentElement.innerHTML+='<div class=\'text-3xl\'>📦</div>'" />
      </div>
      <div class="stack-card-body">
        <div class="flex items-center gap-2 mb-2">
          <span class="stack-badge ${product.category}">${escapeHTML(product.category)}</span>
        </div>
        <h4>${escapeHTML(product.title)}</h4>
        <p>${escapeHTML(product.description)}</p>
        <button class="stack-card-cta" onclick="trackClick('affiliate', '${product.id}', '${escapeHTML(product.link)}')">
          View Product
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
          </svg>
        </button>
        <div class="stack-click-count">
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          ${product.click_count || 0} views
        </div>
      </div>
    </div>
  `).join('');
}

/**
 * Filter the stack grid by product category.
 */
function filterStack(category) {
  currentStackFilter = category;

  // Update filter button active states
  document.querySelectorAll('[data-stack-filter]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-stack-filter') === category);
  });

  renderStackGrid(stackProducts);
}

/**
 * Track a click event (affiliate or tipjar) via the API,
 * then redirect to the target URL in a new tab.
 */
async function trackClick(type, targetId, redirectUrl) {
  // Fire tracking request (don't block the redirect)
  try {
    fetch('/api/track-click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, targetId })
    }).catch(() => {}); // Silently fail — don't block the user
  } catch (e) {
    // Tracking failure should never block the user experience
  }

  // Small delay to let the tracking request start, then redirect
  setTimeout(() => {
    window.open(redirectUrl, '_blank', 'noopener,noreferrer');
  }, 150);
}

/**
 * Open the tip jar — track the click and redirect to payment page.
 * Replace the URL below with your actual tip jar / Buy Me a Coffee link.
 */
function openTipJar() {
  const TIP_JAR_URL = 'https://buymeacoffee.com/dailypulse'; // ← Replace with your real link
  trackClick('tipjar', 'tipjar-main', TIP_JAR_URL);
  showToast('☕ Thanks for the support!', 'success');
}

/**
 * Escape HTML special characters to prevent XSS in dynamic content.
 */
function escapeHTML(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function applyProfile() {
  const name = profile.name || 'User';
  const initials = getInitials(name);
  const avatarContent = profile.avatarEmoji || initials;
  const gradient = profile.avatarGradient || 'from-neon-purple to-neon-pink';
  
  // Update all avatar instances
  const avatarIds = ['sidebar-avatar', 'header-avatar', 'dash-avatar'];
  avatarIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      // Preserve size/shape classes but update gradient
      const sizeClasses = id === 'dash-avatar'
        ? 'w-14 h-14 rounded-2xl text-xl ring-2 ring-white/5 flex-shrink-0'
        : id === 'sidebar-avatar'
          ? 'w-9 h-9 rounded-full text-sm ring-2 ring-transparent group-hover:ring-neon-purple/40 transition-all'
          : 'w-8 h-8 rounded-full text-xs ring-2 ring-transparent group-hover:ring-neon-purple/40 transition-all';
      el.className = `${sizeClasses} bg-gradient-to-br ${gradient} flex items-center justify-center font-bold`;
      el.textContent = avatarContent;
    }
  });
  
  // Update name displays
  const sidebarName = document.getElementById('sidebar-profile-name');
  if (sidebarName) sidebarName.textContent = name;
  
  const sidebarStatus = document.getElementById('sidebar-profile-status');
  if (sidebarStatus) sidebarStatus.textContent = profile.bio || 'Tap to edit profile';
  
  const headerName = document.getElementById('header-profile-name');
  if (headerName) headerName.textContent = name;
  
  // Update dashboard greeting
  updateGreeting();
}

function updateGreeting() {
  const hour = new Date().getHours();
  const name = profile.name || '';
  let greeting;
  if (hour < 5) greeting = 'Working late';
  else if (hour < 12) greeting = 'Good morning';
  else if (hour < 17) greeting = 'Good afternoon';
  else if (hour < 21) greeting = 'Good evening';
  else greeting = 'Good night';
  
  const greetEl = document.getElementById('dash-greeting');
  const subEl = document.getElementById('dash-greeting-sub');
  if (greetEl) greetEl.textContent = name ? `${greeting}, ${name}!` : `${greeting}!`;
  if (subEl) subEl.textContent = profile.bio || "Let's crush your goals today.";
}

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return parts[0].substring(0, 2).toUpperCase();
}

function resetAllData() {
  if (!confirm('⚠️ This will permanently delete ALL your data (tasks, habits, health logs, study sessions, alarms, and profile). Continue?')) return;
  Object.values(KEYS).forEach(key => localStorage.removeItem(key));
  location.reload();
}

// Live-update the preview avatar when the name input changes
function setupProfileListeners() {
  const nameInput = document.getElementById('profile-input-name');
  if (nameInput) {
    nameInput.addEventListener('input', updateProfilePreview);
  }
}

// ═══════════════════════════════════════════════════
// ── INITIALIZATION ──
// ═══════════════════════════════════════════════════
function init() {
  // Check for daily habit reset
  checkDailyReset();

  // Reset task _reminded flags at midnight
  tasks.forEach(t => delete t._reminded);

  // Start live clock
  updateClock();
  setInterval(updateClock, 1000);

  // Start alarm checker (every 5 seconds for responsiveness)
  alarmCheckInterval = setInterval(checkAlarms, 5000);

  // Render initial views
  renderTodoList();
  renderHabitList();
  renderHealthRings();
  renderHealthHistory();
  renderStudyLog();
  renderSessionDots();
  refreshTips();
  updateStudyStats();
  renderAlarmsList();
  renderTaskReminders();
  refreshDashboard();
  updateNotificationBadge();

  // Pre-fetch stack products (cached for when user navigates there)
  renderStack();

  // Set initial timer display
  updateTimerDisplay();
  updateTimerRing();

  // Apply profile
  applyProfile();
  setupProfileListeners();

  // Navigate to dashboard
  navigateTo('dashboard');

  console.log('%c🚀 DailyPulse loaded successfully!', 'color: #00d4ff; font-size: 14px; font-weight: bold;');
}

// Close notification panel when clicking outside
document.addEventListener('click', (e) => {
  const panel = document.getElementById('notification-panel');
  const bell = document.getElementById('notification-bell');
  if (!panel.contains(e.target) && !bell.contains(e.target) && !panel.classList.contains('hidden')) {
    panel.classList.add('scale-95', 'opacity-0');
    panel.classList.remove('scale-100', 'opacity-100');
    setTimeout(() => panel.classList.add('hidden'), 200);
  }
});

// Close modals on escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeTaskModal();
    closeHabitModal();
    closeProfileModal();
    dismissAlarm();
  }
});

// Close modals when clicking overlay
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closeTaskModal();
      closeHabitModal();
      closeProfileModal();
      dismissAlarm();
    }
  });
});

// Save snapshot at midnight
function scheduleMidnightSnapshot() {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  const msUntilMidnight = tomorrow - now;
  setTimeout(() => {
    saveDailySnapshot(todayStr());
    checkDailyReset();
    scheduleMidnightSnapshot(); // Reschedule
  }, msUntilMidnight);
}

// Boot
document.addEventListener('DOMContentLoaded', () => {
  init();
  scheduleMidnightSnapshot();
});
