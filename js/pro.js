/* ═══════════════════════════════════════════════════════════
   DailyPulse PRO — Premium Subscription Module
   Activation codes, trial system, and feature gating
   ═══════════════════════════════════════════════════════════ */

const PRO = (() => {
  // ── Config ──
  const STORAGE_KEY = 'dp_pro';
  const TRIAL_DAYS = 7;

  // Pre-defined activation codes (add your own here)
  // In production, validate these server-side
  const VALID_CODES = new Set([
    'DAILYPULSE-PRO-2024',
    'PRODUCTIVITY-MASTER',
    'UNLOCK-ALL-FEATURES',
    'LAUNCH-DAY-SPECIAL',
    'PREMIUM-ACCESS-VIP'
  ]);

  // Features that require Pro
  const PRO_FEATURES = {
    'extended-analytics': { name: 'Extended Analytics', desc: 'Monthly & yearly analytics views' },
    'all-avatars': { name: 'All Avatar Options', desc: 'Full avatar color & icon library' },
    'custom-pomodoro': { name: 'Custom Pomodoro 60+', desc: 'Focus sessions beyond 60 minutes' },
    'data-export': { name: 'Data Export', desc: 'Export health, tasks & study data' },
    'ad-free': { name: 'Ad-Free Experience', desc: 'Remove all advertisements' },
    'streak-shield': { name: 'Streak Shield', desc: 'Protect your streak on missed days' },
    'premium-sounds': { name: 'Premium Sounds', desc: '4 extra alarm sound options' }
  };

  // ── State ──
  let proData = loadProData();

  function loadProData() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {
        isActive: false,
        activationCode: null,
        activatedAt: null,
        trialStarted: null,
        trialUsed: false
      };
    } catch {
      return { isActive: false, activationCode: null, activatedAt: null, trialStarted: null, trialUsed: false };
    }
  }

  function saveProData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(proData));
  }

  // ── Core API ──

  /**
   * Check if the user has an active Pro subscription or trial.
   */
  function isPro() {
    if (proData.isActive) return true;
    if (proData.trialStarted && !proData.trialUsed) {
      const trialEnd = new Date(proData.trialStarted);
      trialEnd.setDate(trialEnd.getDate() + TRIAL_DAYS);
      if (new Date() < trialEnd) return true;
      // Trial expired
      proData.trialUsed = true;
      saveProData();
    }
    return false;
  }

  /**
   * Get remaining trial days (0 if no trial active).
   */
  function trialDaysLeft() {
    if (!proData.trialStarted || proData.trialUsed) return 0;
    const trialEnd = new Date(proData.trialStarted);
    trialEnd.setDate(trialEnd.getDate() + TRIAL_DAYS);
    const diff = trialEnd - new Date();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  /**
   * Check if a trial has been used (even if expired).
   */
  function isTrialUsed() {
    return proData.trialUsed || false;
  }

  /**
   * Start the free trial.
   */
  function startTrial() {
    if (proData.trialUsed || proData.isActive) return false;
    proData.trialStarted = new Date().toISOString();
    saveProData();
    return true;
  }

  /**
   * Activate Pro with a code.
   */
  function activate(code) {
    const normalizedCode = code.trim().toUpperCase();
    if (VALID_CODES.has(normalizedCode)) {
      proData.isActive = true;
      proData.activationCode = normalizedCode;
      proData.activatedAt = new Date().toISOString();
      saveProData();
      return { success: true, message: '🎉 Pro activated! All premium features are now unlocked.' };
    }
    return { success: false, message: '❌ Invalid activation code. Please check and try again.' };
  }

  /**
   * Deactivate Pro (for debugging/reset).
   */
  function deactivate() {
    proData.isActive = false;
    proData.activationCode = null;
    proData.activatedAt = null;
    saveProData();
  }

  /**
   * Check if a specific feature is accessible.
   * Returns true if Pro or if feature is not gated.
   */
  function hasFeature(featureKey) {
    if (!PRO_FEATURES[featureKey]) return true; // Not a gated feature
    return isPro();
  }

  /**
   * Gate a feature — if not Pro, show the upgrade modal.
   * Returns true if access granted, false if blocked.
   */
  function requirePro(featureKey) {
    if (hasFeature(featureKey)) return true;
    showProModal(featureKey);
    return false;
  }

  /**
   * Get the status string for display.
   */
  function getStatusText() {
    if (proData.isActive) return '⚡ Pro Active';
    const days = trialDaysLeft();
    if (days > 0) return `⚡ Trial (${days}d left)`;
    return 'Free Plan';
  }

  /**
   * Get the status badge class.
   */
  function getStatusClass() {
    if (isPro()) return 'pro-active';
    return 'pro-free';
  }

  // ── UI: Pro Modal ──

  function showProModal(highlightFeature) {
    let modal = document.getElementById('pro-modal');
    if (!modal) return;

    // Highlight the triggered feature
    const featureCards = modal.querySelectorAll('[data-pro-feature]');
    featureCards.forEach(card => {
      card.classList.remove('highlighted');
      if (highlightFeature && card.getAttribute('data-pro-feature') === highlightFeature) {
        card.classList.add('highlighted');
      }
    });

    // Update trial button state
    const trialBtn = document.getElementById('pro-trial-btn');
    if (trialBtn) {
      if (proData.trialUsed) {
        trialBtn.textContent = 'Trial Used';
        trialBtn.disabled = true;
        trialBtn.classList.add('opacity-50', 'cursor-not-allowed');
      } else if (trialDaysLeft() > 0) {
        trialBtn.textContent = `Trial Active (${trialDaysLeft()}d left)`;
        trialBtn.disabled = true;
        trialBtn.classList.add('opacity-50', 'cursor-not-allowed');
      } else {
        trialBtn.textContent = `Start ${TRIAL_DAYS}-Day Free Trial`;
        trialBtn.disabled = false;
        trialBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      }
    }

    // Show modal
    modal.classList.remove('hidden');
  }

  function closeProModal() {
    const modal = document.getElementById('pro-modal');
    if (modal) modal.classList.add('hidden');
  }

  function handleActivation() {
    const input = document.getElementById('pro-activation-code');
    if (!input) return;
    const result = activate(input.value);
    if (result.success) {
      if (typeof showToast === 'function') showToast(result.message, 'success');
      closeProModal();
      // Refresh UI to reflect Pro status
      applyProStatus();
      input.value = '';
    } else {
      if (typeof showToast === 'function') showToast(result.message, 'error');
      input.classList.add('shake');
      setTimeout(() => input.classList.remove('shake'), 500);
    }
  }

  function handleTrial() {
    if (startTrial()) {
      if (typeof showToast === 'function') showToast(`🚀 ${TRIAL_DAYS}-day Pro trial started! Enjoy all premium features.`, 'success');
      closeProModal();
      applyProStatus();
    }
  }

  // ── UI: Apply Pro Status Everywhere ──

  function applyProStatus() {
    const isProUser = isPro();

    // Update sidebar Pro button
    const proBtn = document.getElementById('sidebar-pro-btn');
    if (proBtn) {
      if (isProUser) {
        proBtn.innerHTML = `<span>⚡</span><span>${getStatusText()}</span>`;
        proBtn.classList.add('pro-active-btn');
      } else {
        proBtn.innerHTML = '<span>⚡</span><span>Upgrade to Pro</span>';
        proBtn.classList.remove('pro-active-btn');
      }
    }

    // Show/hide ads
    document.querySelectorAll('.adsense-container').forEach(ad => {
      ad.style.display = isProUser ? 'none' : '';
    });

    // Show/hide Pro badges
    document.querySelectorAll('.pro-badge').forEach(badge => {
      badge.style.display = isProUser ? 'none' : '';
    });

    // Show pro crown on avatar if active
    document.querySelectorAll('.pro-crown').forEach(crown => {
      crown.style.display = isProUser ? '' : 'none';
    });

    // Update profile modal Pro section
    const proStatusEl = document.getElementById('profile-pro-status');
    if (proStatusEl) {
      proStatusEl.textContent = getStatusText();
      proStatusEl.className = `text-xs font-bold ${isProUser ? 'text-neon-amber' : 'text-gray-500'}`;
    }
  }

  /**
   * Add Pro badge next to an element.
   */
  function addProBadge(element) {
    if (!element || isPro()) return;
    const existing = element.querySelector('.pro-badge');
    if (existing) return;
    const badge = document.createElement('span');
    badge.className = 'pro-badge';
    badge.innerHTML = '⚡ PRO';
    badge.title = 'Requires Pro subscription';
    element.appendChild(badge);
  }

  // ── Data Export (Pro Feature) ──

  function exportData(format = 'json') {
    if (!requirePro('data-export')) return;

    const data = {
      exportDate: new Date().toISOString(),
      tasks: JSON.parse(localStorage.getItem('dp_tasks') || '[]'),
      habits: JSON.parse(localStorage.getItem('dp_habits') || '[]'),
      health: JSON.parse(localStorage.getItem('dp_health') || '[]'),
      studySessions: JSON.parse(localStorage.getItem('dp_study_sessions') || '[]'),
      streakData: JSON.parse(localStorage.getItem('dp_streak') || '{}'),
      dailyHistory: JSON.parse(localStorage.getItem('dp_daily_history') || '[]')
    };

    let blob, filename;
    if (format === 'csv') {
      // Simple CSV for health data
      const csvRows = ['Date,Weight,Water,Calories'];
      data.health.forEach(h => {
        csvRows.push(`${h.date},${h.weight || ''},${h.water || ''},${h.calories || ''}`);
      });
      blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
      filename = `dailypulse-health-export-${new Date().toISOString().split('T')[0]}.csv`;
    } else {
      blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      filename = `dailypulse-full-export-${new Date().toISOString().split('T')[0]}.json`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    if (typeof showToast === 'function') showToast(`📁 Data exported as ${format.toUpperCase()}!`, 'success');
  }

  // ── Streak Shield (Pro Feature) ──

  function useStreakShield() {
    if (!requirePro('streak-shield')) return false;
    if (typeof showToast === 'function') showToast('🛡️ Streak Shield activated! Your streak is protected.', 'success');
    return true;
  }

  // ── Public API ──
  return {
    isPro,
    hasFeature,
    requirePro,
    activate,
    deactivate,
    startTrial,
    trialDaysLeft,
    isTrialUsed,
    getStatusText,
    getStatusClass,
    showProModal,
    closeProModal,
    handleActivation,
    handleTrial,
    applyProStatus,
    addProBadge,
    exportData,
    useStreakShield,
    PRO_FEATURES
  };
})();
