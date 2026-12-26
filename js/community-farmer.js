/**
 * SMART AGRICULTURE - COMMUNITY FARMER MODULE
 * ============================================
 * Direct, role-enforced agricultural communication and advisory desk connecting
 * Farmers, Agriculture Officers, and System Administrators.
 * 
 * Works identically across:
 * - Farmer Dashboard (dedicated sidebar module)
 * - Officer Dashboard (Quick Access feature view)
 * - Admin Dashboard (Quick Access feature view)
 */

(function () {
  'use strict';

  let _cfRole = 'farmer';
  let _cfConversations = [];
  let _cfActiveConvId = null;
  let _cfPollTimer = null;
  let _cfLastFarmerSig = '';
  let _cfLastStaffSig = '';

  function cleanCommName(name) {
    const s = String(name || '').replace(/^demo\s+/i, '').trim();
    return s || 'Officer';
  }

  function emitCommSync(convId) {
    try {
      localStorage.setItem('sa_comm_updated', JSON.stringify({ convId: convId || null, ts: Date.now() }));
    } catch (e) {}
  }

  function commGetLang() {
    try { return (window.__saLang || localStorage.getItem('sa_lang') || 'en').toLowerCase(); } catch (e) { return 'en'; }
  }

  function commBustUrl(url) {
    const sep = url.indexOf('?') === -1 ? '?' : '&';
    return url + sep + '_t=' + Date.now();
  }

  function commBuildThreadSig(conv, messages, feedback) {
    const last = (messages && messages.length) ? messages[messages.length - 1] : null;
    return [
      conv ? conv.id : '',
      conv ? conv.status : '',
      conv ? (conv.assigned_officer_name || '') : '',
      messages ? messages.length : 0,
      last ? (last.id + ':' + (last.message_text || '').length) : '0',
      feedback ? feedback.rating : '0',
      commGetLang()
    ].join('|');
  }

  function commSaveDraft(textareaId) {
    const el = document.getElementById(textareaId);
    if (!el) return null;
    return {
      value: el.value,
      focused: (document.activeElement === el),
      start: el.selectionStart,
      end: el.selectionEnd
    };
  }

  function commRestoreDraft(textareaId, draft) {
    if (!draft) return;
    const el = document.getElementById(textareaId);
    if (!el) return;
    if (draft.value) el.value = draft.value;
    if (draft.focused) {
      el.focus();
      try { el.setSelectionRange(draft.start, draft.end); } catch (e) {}
    }
  }

  if (!window.__saCommStorageBound) {
    window.__saCommStorageBound = true;
    window.addEventListener('storage', (ev) => {
      if (ev.key !== 'sa_comm_updated' || !ev.newValue) return;
      try {
        const info = JSON.parse(ev.newValue || '{}');
        if (_cfIsStaff) {
          commStaffLoadConversations(true);
          commStaffLoadStats();
          if (_cfActiveConvId && (!info.convId || Number(info.convId) === Number(_cfActiveConvId))) {
            commStaffLoadThread(_cfActiveConvId, true);
          }
        } else {
          commLoadConversations(true);
          if (_cfActiveConvId && (!info.convId || Number(info.convId) === Number(_cfActiveConvId))) {
            commLoadThread(_cfActiveConvId, true);
          }
        }
      } catch (e) {}
    });
  }
  let _cfIsStaff = false;

  const CATEGORIES = [
    'Crop Health & Pest Issues',
    'Fertilizer & Soil Management',
    'Weather Impact & Risk',
    'Government Schemes & Subsidies',
    'Mandi & Pricing Advice',
    'Irrigation & Water Planning',
    'Seed & Variety Selection',
    'General Farming Practice'
  ];

  function esc(s) {
    if (s == null) return '';
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function fmt(ts) {
    if (!ts) return '—';
    try {
      const d = new Date(ts.replace(' ', 'T'));
      if (isNaN(d.getTime())) return ts.slice(0, 16);
      return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return ts.slice(0, 16);
    }
  }

  function statusBadge(status) {
    const s = (status || 'open').toLowerCase();
    const map = {
      open: { label: 'Open Question', bg: '#fee2e2', color: '#991b1b', icon: 'fa-circle-dot' },
      in_progress: { label: 'In Progress', bg: '#fef3c7', color: '#92400e', icon: 'fa-spinner fa-spin' },
      answered: { label: 'Officer Answered', bg: '#e0f2fe', color: '#075985', icon: 'fa-reply' },
      waiting_for_farmer: { label: 'Waiting for Farmer', bg: '#f3e8ff', color: '#6b21a8', icon: 'fa-clock' },
      resolved: { label: 'Resolved', bg: '#dcfce7', color: '#166534', icon: 'fa-circle-check' },
      closed: { label: 'Closed', bg: '#f1f5f9', color: '#475569', icon: 'fa-lock' }
    };
    const b = map[s] || map.open;
    return `<span class="comm-status-pill" style="background:${b.bg};color:${b.color};border:1px solid ${b.color}33;">
      <i class="fa-solid ${b.icon}"></i> ${b.label}
    </span>`;
  }

  function roleBadge(role) {
    const r = (role || 'farmer').toLowerCase();
    if (r === 'admin') {
      return '<span class="comm-role-badge admin"><i class="fa-solid fa-shield-halved"></i> Administrator</span>';
    } else if (r === 'officer') {
      return '<span class="comm-role-badge officer"><i class="fa-solid fa-user-tie"></i> Agriculture Officer</span>';
    }
    return '<span class="comm-role-badge farmer"><i class="fa-solid fa-wheat-awn"></i> Farmer</span>';
  }

  /* -------------------------------------------------------------
   * CSS INJECTION (Idempotent)
   * ------------------------------------------------------------- */
  function injectStyles() {
    if (document.getElementById('community-farmer-styles')) return;
    const style = document.createElement('style');
    style.id = 'community-farmer-styles';
    style.textContent = `
      .comm-wrap {
        display: flex;
        flex-direction: column;
        gap: 20px;
        font-family: inherit;
        color: #1e293b;
      }
      .comm-hero {
        background: linear-gradient(135deg, #1b5e20 0%, #2e7d32 60%, #388e3c 100%);
        color: #fff;
        padding: 24px 28px;
        border-radius: 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        flex-wrap: wrap;
        box-shadow: 0 10px 25px rgba(27, 94, 32, 0.15);
      }
      .comm-hero h2 {
        font-size: 1.6rem;
        font-weight: 800;
        margin: 0 0 6px 0;
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .comm-hero p {
        margin: 0;
        opacity: 0.92;
        font-size: 0.92rem;
        max-width: 650px;
        line-height: 1.45;
      }
      .comm-hero-btn {
        background: #fff;
        color: #1b5e20;
        font-weight: 700;
        border: none;
        padding: 12px 22px;
        border-radius: 10px;
        font-size: 0.95rem;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.12);
        transition: all 0.2s;
      }
      .comm-hero-btn:hover {
        background: #f1f8e9;
        transform: translateY(-2px);
      }
      .comm-hero-btn.ghost {
        background: rgba(255, 255, 255, 0.18) !important;
        color: #ffffff !important;
        border: 1px solid rgba(255, 255, 255, 0.45) !important;
      }
      .comm-hero-btn.ghost:hover {
        background: rgba(255, 255, 255, 0.28) !important;
        transform: translateY(-2px);
      }
      .comm-subtab-bar {
        display: flex;
        gap: 12px;
        background: #ffffff;
        padding: 8px;
        border-radius: 14px;
        border: 1px solid #e2e8f0;
        box-shadow: 0 2px 8px rgba(0,0,0,0.03);
      }
      .comm-subtab-btn {
        flex: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: 12px 18px;
        border-radius: 10px;
        border: 2px solid transparent;
        background: #f8fafc;
        color: #475569;
        font-family: inherit;
        font-size: 0.95rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.2s ease;
      }
      .comm-subtab-btn:hover {
        background: #f1f5f9;
        color: #1e293b;
      }
      .comm-subtab-btn.active {
        background: #e8f5e9;
        color: #1b5e20;
        border-color: #2e7d32;
        box-shadow: 0 2px 8px rgba(27, 94, 32, 0.12);
      }
      .comm-tab-badge {
        font-size: 0.75rem;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 12px;
        background: rgba(0,0,0,0.06);
        color: inherit;
      }
      .comm-subtab-btn.active .comm-tab-badge {
        background: #1b5e20;
        color: #ffffff;
      }
      .comm-subpane {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      
      .comm-stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 14px;
      }
      .comm-stat-card {
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 14px 18px;
        display: flex;
        align-items: center;
        gap: 14px;
        box-shadow: 0 2px 6px rgba(0,0,0,0.03);
      }
      .comm-stat-icon {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.25rem;
      }
      .comm-stat-val {
        font-size: 1.35rem;
        font-weight: 800;
        color: #0f172a;
        line-height: 1.2;
      }
      .comm-stat-lbl {
        font-size: 0.78rem;
        color: #64748b;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.4px;
      }

      /* Toolbar & Search */
      .comm-toolbar {
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 14px 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
      }
      .comm-filter-tabs {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .comm-tab-btn {
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        padding: 7px 14px;
        border-radius: 8px;
        font-size: 0.82rem;
        font-weight: 700;
        color: #475569;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: all 0.2s;
      }
      .comm-tab-btn.active {
        background: #1b5e20;
        color: #fff;
        border-color: #1b5e20;
      }
      .comm-search-wrap {
        position: relative;
        flex: 1;
        min-width: 240px;
        max-width: 380px;
      }
      .comm-search-wrap input {
        width: 100%;
        padding: 8px 14px 8px 36px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font-size: 0.88rem;
        outline: none;
      }
      .comm-search-wrap i {
        position: absolute;
        left: 12px;
        top: 50%;
        transform: translateY(-50%);
        color: #94a3b8;
      }

      /* Master-Detail Split Workspace */
      .comm-workspace {
        display: grid;
        grid-template-columns: 360px 1fr;
        gap: 20px;
        min-height: 600px;
      }
      @media (max-width: 900px) {
        .comm-workspace {
          grid-template-columns: 1fr;
        }
      }

      .comm-list-col {
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        height: 660px;
      }
      .comm-list-header {
        padding: 14px 18px;
        border-bottom: 1px solid #f1f5f9;
        font-weight: 700;
        font-size: 0.92rem;
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: #f8fafc;
      }
      .comm-conv-cards {
        flex: 1;
        overflow-y: auto;
        padding: 10px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      /* Single Conversation Card */
      .comm-card {
        padding: 14px;
        border-radius: 10px;
        border: 1px solid #f1f5f9;
        background: #fff;
        cursor: pointer;
        transition: all 0.2s;
        display: flex;
        flex-direction: column;
        gap: 8px;
        position: relative;
      }
      .comm-card:hover {
        border-color: #cbd5e1;
        box-shadow: 0 4px 12px rgba(0,0,0,0.05);
      }
      .comm-card.active {
        border-color: #1b5e20;
        background: #f0fdf4;
        box-shadow: 0 4px 12px rgba(27, 94, 32, 0.08);
      }
      .comm-card-unread-dot {
        position: absolute;
        top: 12px;
        right: 12px;
        width: 10px;
        height: 10px;
        background: #ef4444;
        border-radius: 50%;
        box-shadow: 0 0 6px rgba(239, 68, 68, 0.6);
      }
      .comm-card-title {
        font-weight: 700;
        font-size: 0.92rem;
        color: #0f172a;
        line-height: 1.35;
        margin-right: 14px;
      }
      .comm-card-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 0.74rem;
        color: #64748b;
      }
      .comm-card-meta span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .comm-card-preview {
        font-size: 0.8rem;
        color: #475569;
        line-height: 1.4;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      /* Thread View Column */
      .comm-detail-col {
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        height: 660px;
      }
      .comm-thread-header {
        padding: 16px 20px;
        border-bottom: 1px solid #e2e8f0;
        background: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .comm-thread-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
      }
      .comm-thread-subject {
        font-size: 1.15rem;
        font-weight: 800;
        color: #0f172a;
        margin: 0;
        line-height: 1.35;
      }
      .comm-thread-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .comm-thread-meta-bar {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
        font-size: 0.8rem;
        color: #64748b;
      }

      /* Messages Stream */
      .comm-messages-stream {
        flex: 1;
        overflow-y: auto;
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        background: #fcfdfc;
      }

      /* Message Cards */
      .comm-msg-card {
        max-width: 85%;
        border-radius: 14px;
        padding: 14px 18px;
        box-shadow: 0 2px 6px rgba(0,0,0,0.04);
        position: relative;
        line-height: 1.5;
        font-size: 0.9rem;
      }
      .comm-msg-card.farmer {
        align-self: flex-start;
        background: #ffffff;
        border: 1px solid #d1fae5;
        border-left: 4px solid #10b981;
      }
      .comm-msg-card.officer {
        align-self: flex-end;
        background: #f0fdf4;
        border: 1px solid #bbf7d0;
        border-right: 4px solid #16a34a;
      }
      .comm-msg-card.admin {
        align-self: flex-end;
        background: #f5f3ff;
        border: 1px solid #ddd6fe;
        border-right: 4px solid #7c3aed;
      }
      .comm-msg-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 6px;
      }
      .comm-msg-author {
        font-weight: 700;
        font-size: 0.88rem;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .comm-msg-time {
        font-size: 0.74rem;
        color: #94a3b8;
      }
      .comm-msg-text {
        white-space: pre-wrap;
        color: #334155;
        word-break: break-word;
      }
      .comm-attachment-box {
        margin-top: 10px;
        padding: 10px;
        background: rgba(0,0,0,0.03);
        border-radius: 8px;
        border: 1px solid rgba(0,0,0,0.06);
      }
      .comm-attachment-img {
        max-width: 100%;
        max-height: 240px;
        border-radius: 8px;
        cursor: pointer;
        display: block;
        transition: transform 0.2s;
      }
      .comm-attachment-img:hover {
        transform: scale(1.02);
      }

      /* Badges */
      .comm-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 20px;
        font-size: 0.75rem;
        font-weight: 700;
        white-space: nowrap;
      }
      .comm-role-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 6px;
        font-size: 0.72rem;
        font-weight: 700;
      }
      .comm-role-badge.farmer { background: #dcfce7; color: #166534; }
      .comm-role-badge.officer { background: #dbeafe; color: #1e40af; }
      .comm-role-badge.admin { background: #f3e8ff; color: #6b21a8; }

      /* Composer */
      .comm-composer-box {
        padding: 14px 18px;
        border-top: 1px solid #e2e8f0;
        background: #fff;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .comm-composer-textarea {
        width: 100%;
        min-height: 72px;
        max-height: 140px;
        resize: vertical;
        padding: 10px 14px;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        font-family: inherit;
        font-size: 0.9rem;
        outline: none;
      }
      .comm-composer-textarea:focus {
        border-color: #1b5e20;
        box-shadow: 0 0 0 3px rgba(27, 94, 32, 0.1);
      }
      .comm-composer-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .comm-attach-btn {
        background: #f1f5f9;
        border: 1px solid #cbd5e1;
        color: #475569;
        padding: 8px 14px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 0.82rem;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .comm-send-btn {
        background: #1b5e20;
        color: #fff;
        border: none;
        padding: 9px 20px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 0.88rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        transition: all 0.2s;
      }
      .comm-send-btn:hover {
        background: #2e7d32;
      }

      /* Feedback Widget Card */
      .comm-feedback-box {
        margin: 12px 20px;
        background: #fdfaf0;
        border: 1px solid #fde68a;
        border-radius: 12px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .comm-stars-row {
        display: flex;
        gap: 8px;
        font-size: 1.4rem;
        color: #f59e0b;
        cursor: pointer;
      }

      /* Modal */
      .comm-modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.6);
        backdrop-filter: blur(3px);
        z-index: 1050;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .comm-modal-card {
        background: #fff;
        border-radius: 16px;
        width: 100%;
        max-width: 580px;
        max-height: 90vh;
        overflow-y: auto;
        box-shadow: 0 20px 40px rgba(0,0,0,0.2);
        display: flex;
        flex-direction: column;
      }
      .comm-modal-header {
        padding: 18px 24px;
        border-bottom: 1px solid #f1f5f9;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .comm-modal-header h3 {
        margin: 0;
        font-size: 1.25rem;
        font-weight: 800;
        color: #0f172a;
      }
      .comm-modal-body {
        padding: 20px 24px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .comm-modal-footer {
        padding: 16px 24px;
        border-top: 1px solid #f1f5f9;
        display: flex;
        justify-content: flex-end;
        gap: 12px;
        background: #f8fafc;
        border-bottom-left-radius: 16px;
        border-bottom-right-radius: 16px;
      }
      .comm-form-group {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .comm-form-group label {
        font-size: 0.82rem;
        font-weight: 700;
        color: #334155;
      }
      .comm-form-input, .comm-form-select, .comm-form-textarea {
        padding: 10px 12px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font-family: inherit;
        font-size: 0.88rem;
        outline: none;
      }
      .comm-form-input:focus, .comm-form-select:focus, .comm-form-textarea:focus {
        border-color: #1b5e20;
      }

      /* =====================================================
         FARMER COMMUNITY FORUM v2 — Simple, Clear, Color-Coded
         Scoped strictly to #commUnifiedWrap (staff unchanged)
         ===================================================== */
      #commUnifiedWrap.comm-wrap {
        display: block;
      }
      #commUnifiedWrap .comm-v2-hero {
        background:
          linear-gradient(108deg, rgba(6, 78, 59, 0.96) 0%, rgba(15, 118, 110, 0.88) 58%, rgba(17, 94, 89, 0.68) 100%),
          url('/images/agrismart-community.jpg') right center / cover no-repeat;
        color: #ffffff;
        padding: 24px 28px;
        border-radius: 20px;
        margin-bottom: 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        box-shadow: 0 12px 28px rgba(6, 78, 59, 0.22);
      }
      #commUnifiedWrap .comm-v2-hero-eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.74rem;
        font-weight: 800;
        background: rgba(255, 255, 255, 0.18);
        border: 1px solid rgba(255, 255, 255, 0.3);
        padding: 4px 11px;
        border-radius: 999px;
        margin-bottom: 8px;
      }
      #commUnifiedWrap .comm-v2-hero h2 {
        margin: 0 0 5px 0;
        font-size: 1.55rem;
        font-weight: 900;
        color: #ffffff;
        display: flex;
        align-items: center;
        gap: 10px;
        line-height: 1.2;
      }
      #commUnifiedWrap .comm-v2-hero p {
        margin: 0;
        font-size: 0.92rem;
        color: rgba(255, 255, 255, 0.94);
        max-width: 560px;
        line-height: 1.4;
      }
      #commUnifiedWrap .comm-v2-hero-btns {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
      }
      #commUnifiedWrap .comm-v2-cta-ask {
        background: #ffffff;
        color: #065f46;
        border: none;
        padding: 11px 18px;
        border-radius: 12px;
        font-size: 0.9rem;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.16);
      }
      #commUnifiedWrap .comm-v2-cta-post {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        color: #ffffff;
        border: none;
        padding: 11px 18px;
        border-radius: 12px;
        font-size: 0.9rem;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        box-shadow: 0 6px 16px rgba(217, 119, 6, 0.28);
      }
      #commUnifiedWrap .comm-v2-cta-ask:hover,
      #commUnifiedWrap .comm-v2-cta-post:hover {
        transform: translateY(-1px);
        filter: brightness(0.98);
      }

      /* 2 Big Simple Tabs */
      #commUnifiedWrap .comm-v2-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-bottom: 18px;
      }
      #commUnifiedWrap .comm-v2-tab {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 18px;
        border-radius: 15px;
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        color: #334155;
        cursor: pointer;
        text-align: left;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.04);
        transition: all 0.16s ease;
      }
      #commUnifiedWrap .comm-v2-tab:hover {
        transform: translateY(-1px);
        box-shadow: 0 8px 18px rgba(15, 23, 42, 0.08);
      }
      #commUnifiedWrap .comm-v2-tab-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }
      #commUnifiedWrap .comm-v2-tab-ico {
        width: 42px;
        height: 42px;
        border-radius: 12px;
        display: grid;
        place-items: center;
        font-size: 1.15rem;
        flex-shrink: 0;
      }
      #commUnifiedWrap .comm-v2-tab.adv .comm-v2-tab-ico { background: #ccfbf1; color: #0f766e; }
      #commUnifiedWrap .comm-v2-tab.frm .comm-v2-tab-ico { background: #ede9fe; color: #6d28d9; }
      #commUnifiedWrap .comm-v2-tab b {
        display: block;
        font-size: 0.96rem;
        font-weight: 900;
        line-height: 1.2;
      }
      #commUnifiedWrap .comm-v2-tab small {
        display: block;
        font-size: 0.77rem;
        font-weight: 600;
        opacity: 0.85;
        margin-top: 2px;
      }
      #commUnifiedWrap .comm-v2-tab .comm-tab-badge {
        background: #f1f5f9;
        color: #334155;
        font-size: 0.74rem;
        font-weight: 800;
        padding: 4px 10px;
        border-radius: 999px;
        white-space: nowrap;
      }
      #commUnifiedWrap .comm-v2-tab.adv.active {
        background: linear-gradient(135deg, #065f46 0%, #0f766e 100%);
        border-color: #065f46;
        color: #ffffff;
        box-shadow: 0 10px 20px rgba(6, 95, 70, 0.24);
      }
      #commUnifiedWrap .comm-v2-tab.frm.active {
        background: linear-gradient(135deg, #6d28d9 0%, #4f46e5 100%);
        border-color: #6d28d9;
        color: #ffffff;
        box-shadow: 0 10px 20px rgba(109, 40, 217, 0.24);
      }
      #commUnifiedWrap .comm-v2-tab.active .comm-v2-tab-ico {
        background: rgba(255, 255, 255, 0.22);
        color: #ffffff;
      }
      #commUnifiedWrap .comm-v2-tab.active .comm-tab-badge {
        background: #ffffff;
        color: #0f172a;
      }

      /* 4 Color-Tinted Summary Cards */
      #commUnifiedWrap .comm-v2-stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
        margin-bottom: 18px;
      }
      #commUnifiedWrap .comm-v2-stat {
        border-radius: 15px;
        padding: 14px 16px;
        display: flex;
        align-items: center;
        gap: 13px;
        border: 1px solid transparent;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.04);
      }
      #commUnifiedWrap .comm-v2-stat.teal   { background: #f0fdfa; border-color: #99f6e4; }
      #commUnifiedWrap .comm-v2-stat.rose   { background: #fff1f2; border-color: #fecdd3; }
      #commUnifiedWrap .comm-v2-stat.sky    { background: #f0f9ff; border-color: #bae6fd; }
      #commUnifiedWrap .comm-v2-stat.green  { background: #f0fdf4; border-color: #bbf7d0; }
      #commUnifiedWrap .comm-v2-stat-ico {
        width: 42px;
        height: 42px;
        border-radius: 12px;
        display: grid;
        place-items: center;
        font-size: 1.15rem;
        color: #ffffff;
        flex-shrink: 0;
      }
      #commUnifiedWrap .comm-v2-stat.teal  .comm-v2-stat-ico { background: #0d9488; }
      #commUnifiedWrap .comm-v2-stat.rose  .comm-v2-stat-ico { background: #e11d48; }
      #commUnifiedWrap .comm-v2-stat.sky   .comm-v2-stat-ico { background: #0284c7; }
      #commUnifiedWrap .comm-v2-stat.green .comm-v2-stat-ico { background: #16a34a; }
      #commUnifiedWrap .comm-v2-stat .val { font-size: 1.4rem; font-weight: 900; color: #0f172a; line-height: 1.1; }
      #commUnifiedWrap .comm-v2-stat .lbl { font-size: 0.78rem; font-weight: 800; color: #475569; margin-top: 2px; }

      /* Search & Filter Bar (Sky Blue accent) */
      #commUnifiedWrap .comm-v2-toolbar {
        background: #ffffff;
        border: 1px solid #bae6fd;
        border-top: 4px solid #0284c7;
        border-radius: 16px;
        padding: 13px 16px;
        margin-bottom: 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        box-shadow: 0 5px 16px rgba(2, 132, 199, 0.06);
      }
      #commUnifiedWrap .comm-tab-btn {
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 0.82rem;
        font-weight: 800;
        border: 1.5px solid #cbd5e1;
        background: #f8fafc;
        color: #334155;
      }
      #commUnifiedWrap .comm-tab-btn.active {
        background: #0284c7;
        border-color: #0284c7;
        color: #ffffff;
      }
      #commUnifiedWrap .comm-search-wrap input {
        height: 40px;
        border-radius: 11px;
        border: 1.5px solid #bae6fd;
        font-weight: 600;
      }
      #commUnifiedWrap .comm-search-wrap input:focus {
        border-color: #0284c7;
        box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.14);
      }

      /* Split Workspace (Amber list + Emerald chat) */
      #commUnifiedWrap .comm-list-col {
        border: 1px solid #fde68a;
        border-top: 4px solid #d97706;
        border-radius: 16px;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.05);
      }
      #commUnifiedWrap .comm-list-header {
        background: #fffbeb;
        border-bottom: 1px solid #fde68a;
        color: #78350f;
        font-weight: 900;
      }
      #commUnifiedWrap .comm-detail-col {
        border: 1px solid #bbf7d0;
        border-top: 4px solid #16a34a;
        border-radius: 16px;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.05);
      }
      #commUnifiedWrap .comm-card.active {
        border-color: #d97706;
        background: #fffbeb;
        box-shadow: 0 4px 12px rgba(217, 119, 6, 0.1);
      }
      #commUnifiedWrap .comm-empty-cta {
        margin-top: 14px;
        background: linear-gradient(135deg, #16a34a 0%, #15803d 100%);
        color: #ffffff;
        border: none;
        padding: 10px 18px;
        border-radius: 11px;
        font-size: 0.86rem;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 7px;
      }

      /* Pane 2: Embedded Farmer Posts (Purple / Indigo theme) */
      #commUnifiedWrap #commPane_forum .ag-notice.ag-amber {
        background: #fffbeb;
        border: 1px solid #fde68a;
        border-left: 4px solid #d97706;
        color: #78350f;
        border-radius: 13px;
        padding: 11px 15px;
        margin-bottom: 16px;
        font-size: 0.86rem;
        font-weight: 700;
      }
      #commUnifiedWrap #commPane_forum .ag-filter-panel {
        background: #faf9ff;
        border: 1px solid #ddd6fe;
        border-top: 4px solid #6d28d9;
        border-radius: 16px;
        margin-bottom: 18px;
        box-shadow: 0 5px 16px rgba(109, 40, 217, 0.06);
      }
      #commUnifiedWrap #commPane_forum #forumCreateEmbedded {
        background: linear-gradient(135deg, #6d28d9 0%, #4f46e5 100%);
        border: none;
        border-radius: 11px;
        font-weight: 800;
      }
      #commUnifiedWrap #commPane_forum .ag-forum-card {
        border-radius: 15px;
        border: 1px solid #e2e8f0;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.04);
      }
      #commUnifiedWrap #commPane_forum .ag-forum-card:hover {
        border-color: #8b5cf6;
      }

      @media (max-width: 900px) {
        #commUnifiedWrap .comm-v2-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 640px) {
        #commUnifiedWrap .comm-v2-hero { padding: 18px; }
        #commUnifiedWrap .comm-v2-hero h2 { font-size: 1.28rem; }
        #commUnifiedWrap .comm-v2-tabs { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  /* -------------------------------------------------------------
   * API CALL WRAPPER (Shares token with existing auth)
   * ------------------------------------------------------------- */
  async function callApi(url, options = {}) {
    if (typeof window.api === 'function') {
      return await window.api(url, options);
    }
    const token = (typeof window.getToken === 'function') ? window.getToken() : localStorage.getItem('token');
    const isFormData = (typeof FormData !== 'undefined') && (options.body instanceof FormData);
    const headers = options.headers ? { ...options.headers } : {};
    if (token && !headers['Authorization']) headers['Authorization'] = 'Bearer ' + token;
    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    } else if (isFormData) {
      delete headers['Content-Type'];
      delete headers['content-type'];
    }
    const res = await fetch(url, { ...options, headers });
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await res.json() : null;
    return { ok: res.ok, status: res.status, data };
  }

  function getCommAuthToken() {
    const role = (_cfRole || 'farmer').toLowerCase();
    try {
      const ss = sessionStorage.getItem('sa_token');
      const su = JSON.parse(sessionStorage.getItem('sa_user') || 'null');
      if (ss && (!su || !su.role || su.role.toLowerCase() === role)) return ss;
      const roleTok = localStorage.getItem('sa_token_' + role);
      if (roleTok) return roleTok;
    } catch (e) {}
    if (typeof window.getToken === 'function') {
      const t = window.getToken();
      if (t) return t;
    }
    return localStorage.getItem('token') || '';
  }

  function buildCommAttachmentUrl(imagePath) {
    if (!imagePath) return '';
    const tok = getCommAuthToken();
    const base = '/api/community/attachments/' + encodeURIComponent(imagePath);
    return tok ? (base + '?token=' + encodeURIComponent(tok)) : base;
  }

  function isCommPdf(name) {
    return /\.pdf$/i.test(String(name || ''));
  }

  function renderCommAttachmentHtml(m, labelPrefix) {
    if (!m || !m.image_path) return '';
    const url = buildCommAttachmentUrl(m.image_path);
    const displayName = m.document_name || m.image_path || 'Attached File';
    const isPdf = isCommPdf(m.document_name || m.image_path);
    if (isPdf) {
      return `
        <div class="comm-attachment-box">
          <a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:700;color:#0369a1;text-decoration:none;">
            <i class="fa-solid fa-file-pdf" style="color:#dc2626;font-size:1.1rem;"></i>
            <span>${esc(labelPrefix)} (${esc(displayName)}) — Open PDF</span>
            <i class="fa-solid fa-arrow-up-right-from-square" style="font-size:0.75rem;"></i>
          </a>
        </div>
      `;
    }
    return `
      <div class="comm-attachment-box">
        <a href="${esc(url)}" target="_blank" rel="noopener noreferrer"
           onclick="event.preventDefault(); commOpenLightbox(this.href);"
           style="display:inline-flex;align-items:center;gap:6px;font-size:0.78rem;font-weight:700;color:#0f766e;margin-bottom:8px;text-decoration:none;cursor:pointer;">
          <i class="fa-solid fa-paperclip"></i>
          <span>${esc(labelPrefix)} (${esc(displayName)})</span>
          <i class="fa-solid fa-magnifying-glass-plus" style="font-size:0.72rem;opacity:0.8;"></i>
        </a>
        <img src="${esc(url)}"
             class="comm-attachment-img"
             alt="${esc(displayName)}"
             loading="lazy"
             onclick="commOpenLightbox(this.src)"
             onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';">
        <div style="display:none;align-items:center;gap:8px;padding:10px 12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:0.8rem;font-weight:600;">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span>Could not preview image. <a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="color:#b91c1c;text-decoration:underline;">Open file</a></span>
        </div>
      </div>
    `;
  }

  function showToast(type, msg) {
    if (typeof window.toast === 'function') {
      window.toast(type, msg);
    } else {
      alert((type === 'error' ? '❌ ' : '✅ ') + msg);
    }
  }

  /* -------------------------------------------------------------
   * RENDER UNIFIED FARMER COMMUNITY & ADVISORY FORUM HTML
   * ------------------------------------------------------------- */
  window.unifiedCommunityForumPage = function (f) {
    injectStyles();
    return `
      <div class="comm-wrap" id="commUnifiedWrap">
        <!-- 1. Hero Banner (Emerald -> Teal + Real Community Photo) -->
        <div class="comm-v2-hero">
          <div>
            <div class="comm-v2-hero-eyebrow">
              <i class="fa-solid fa-user-tie"></i> Direct Officer Help
            </div>
            <h2><i class="fa-solid fa-comments"></i> Community Forum</h2>
            <p>Ask an Agriculture Officer about your crop, attach a photo, and read replies here.</p>
          </div>
          <div class="comm-v2-hero-btns">
            <button type="button" class="comm-v2-cta-ask" onclick="commOpenNewQuestionModal()">
              <i class="fa-solid fa-circle-plus"></i> Ask an Officer
            </button>
          </div>
        </div>

        <!-- Pane 1: Ask an Officer (Private Q&A) -->
        <div id="commPane_advisory" class="comm-subpane" style="display:block;">
          <!-- 4 Simple Color-Tinted Counters -->
          <div class="comm-v2-stats" id="commStatsGrid">
            <div class="comm-v2-stat teal">
              <div class="comm-v2-stat-ico"><i class="fa-solid fa-message"></i></div>
              <div>
                <div class="val" id="commStatTotal">0</div>
                <div class="lbl">Total Asked</div>
              </div>
            </div>
            <div class="comm-v2-stat rose">
              <div class="comm-v2-stat-ico"><i class="fa-solid fa-clock"></i></div>
              <div>
                <div class="val" id="commStatOpen">0</div>
                <div class="lbl">Waiting</div>
              </div>
            </div>
            <div class="comm-v2-stat sky">
              <div class="comm-v2-stat-ico"><i class="fa-solid fa-reply"></i></div>
              <div>
                <div class="val" id="commStatAnswered">0</div>
                <div class="lbl">Replied</div>
              </div>
            </div>
            <div class="comm-v2-stat green">
              <div class="comm-v2-stat-ico"><i class="fa-solid fa-circle-check"></i></div>
              <div>
                <div class="val" id="commStatResolved">0</div>
                <div class="lbl">Solved</div>
              </div>
            </div>
          </div>

          <!-- Search & Filter Bar (Sky Blue) -->
          <div class="comm-v2-toolbar">
            <div class="comm-filter-tabs" id="commFilterTabs">
              <button type="button" class="comm-tab-btn active" data-status="all" onclick="commSetStatusFilter('all')"><i class="fa-solid fa-layer-group"></i> All</button>
              <button type="button" class="comm-tab-btn" data-status="open" onclick="commSetStatusFilter('open')"><i class="fa-solid fa-circle-dot"></i> Open</button>
              <button type="button" class="comm-tab-btn" data-status="answered" onclick="commSetStatusFilter('answered')"><i class="fa-solid fa-reply"></i> Replied</button>
              <button type="button" class="comm-tab-btn" data-status="resolved" onclick="commSetStatusFilter('resolved')"><i class="fa-solid fa-circle-check"></i> Solved</button>
            </div>
            <div class="comm-search-wrap">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="text" id="commSearchInput" placeholder="Search your question or crop…" oninput="commOnSearchChange()">
            </div>
          </div>

          <!-- Split Workspace: Questions List (Amber) + Chat View (Emerald) -->
          <div class="comm-workspace">
            <div class="comm-list-col">
              <div class="comm-list-header">
                <span><i class="fa-solid fa-inbox"></i> Your Questions</span>
                <span id="commListCount" style="font-size:0.78rem;color:#92400e;">0 items</span>
              </div>
              <div class="comm-conv-cards" id="commCardsList">
                <div style="text-align:center;padding:40px;color:#64748b;">
                  <i class="fa-solid fa-spinner fa-spin" style="font-size:1.5rem;color:#d97706;"></i>
                  <p style="margin-top:10px;font-size:0.88rem;">Loading your questions…</p>
                </div>
              </div>
            </div>

            <div class="comm-detail-col" id="commDetailCol">
              <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;padding:36px;color:#64748b;">
                <div style="width:66px;height:66px;border-radius:50%;background:#dcfce7;display:flex;align-items:center;justify-content:center;color:#15803d;font-size:1.85rem;margin-bottom:14px;">
                  <i class="fa-solid fa-comments"></i>
                </div>
                <h4 style="color:#0f172a;margin:0 0 8px 0;font-size:1.12rem;font-weight:900;">Pick a Question to Read</h4>
                <p style="max-width:300px;font-size:0.88rem;margin:0;line-height:1.45;">Tap any question on the left to see officer replies, or ask a new question with a crop photo.</p>
                <button type="button" class="comm-empty-cta" onclick="commOpenNewQuestionModal()">
                  <i class="fa-solid fa-circle-plus"></i> Ask a New Question
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- New Question Modal Container -->
      <div id="commModalHost"></div>
      <!-- Image Lightbox Modal Container -->
      <div id="commLightboxHost"></div>
    `;
  };

  // Keep communityFarmerPage alias for zero-regression
  window.communityFarmerPage = window.unifiedCommunityForumPage;

  /* -------------------------------------------------------------
   * SUB-TAB SWITCHER & UNIFIED INITIALIZER
   * ------------------------------------------------------------- */
  window.switchUnifiedCommTab = function (tab) {
    // Farmer Posts section removed from farmer UI; backend APIs remain intact.
    const pAdv = document.getElementById('commPane_advisory');
    if (pAdv) pAdv.style.display = 'block';
    commLoadConversations(true);
  };

  window.maybeInitUnifiedCommunityForum = function () {
    _cfRole = 'farmer';
    _cfIsStaff = false;
    commLoadConversations();
    commStartPolling();
  };

  /* -------------------------------------------------------------
   * RENDER STAFF (OFFICER / ADMIN) HTML
   * ------------------------------------------------------------- */
  window.staffCommunityFarmerPage = function (role) {
    _cfRole = role || 'officer';
    _cfIsStaff = true;
    injectStyles();

    return `
      <div class="comm-wrap" id="commStaffWrap">
        <!-- Hero Banner -->
        <div class="comm-hero" style="background: linear-gradient(135deg, ${role === 'admin' ? '#4a148c 0%, #6a1b9a 60%, #7b1fa2 100%' : '#1b5e20 0%, #2e7d32 60%, #388e3c 100%'})">
          <div>
            <h2><i class="fa-solid fa-users-line"></i> Community Farmer Advisory Desk (${role === 'admin' ? 'Admin Hub' : 'Officer Console'})</h2>
            <p>Review incoming inquiries submitted by farmers across districts. Provide verified agronomic recommendations, resolve queries, manage conversation statuses, and review farmer feedback.</p>
          </div>
          <div>
            <span class="comm-role-badge ${role}" style="font-size:0.85rem;padding:6px 14px;">
              <i class="fa-solid ${role === 'admin' ? 'fa-shield-halved' : 'fa-user-tie'}"></i> Active as ${role === 'admin' ? 'Administrator' : 'Agriculture Officer'}
            </span>
          </div>
        </div>

        <!-- Metrics Grid -->
        <div class="comm-stats-grid" id="commStaffStatsGrid">
          <div class="comm-stat-card">
            <div class="comm-stat-icon" style="background:#e8f5e9;color:#2e7d32"><i class="fa-solid fa-inbox"></i></div>
            <div>
              <div class="comm-stat-val" id="commStaffStatTotal">0</div>
              <div class="comm-stat-lbl">Total Queries</div>
            </div>
          </div>
          <div class="comm-stat-card">
            <div class="comm-stat-icon" style="background:#fee2e2;color:#991b1b"><i class="fa-solid fa-circle-exclamation"></i></div>
            <div>
              <div class="comm-stat-val" id="commStaffStatOpen">0</div>
              <div class="comm-stat-lbl">Awaiting Response</div>
            </div>
          </div>
          <div class="comm-stat-card">
            <div class="comm-stat-icon" style="background:#e0f2fe;color:#0369a1"><i class="fa-solid fa-reply"></i></div>
            <div>
              <div class="comm-stat-val" id="commStaffStatAnswered">0</div>
              <div class="comm-stat-lbl">Answered Queries</div>
            </div>
          </div>
          <div class="comm-stat-card">
            <div class="comm-stat-icon" style="background:#fef3c7;color:#d97706"><i class="fa-solid fa-star"></i></div>
            <div>
              <div class="comm-stat-val" id="commStaffStatRating">5.0 ★</div>
              <div class="comm-stat-lbl">Farmer Satisfaction</div>
            </div>
          </div>
        </div>

        <!-- Staff Toolbar -->
        <div class="comm-toolbar">
          <div class="comm-filter-tabs" id="commStaffFilterTabs">
            <button type="button" class="comm-tab-btn active" data-status="all" onclick="commStaffSetStatusFilter('all')">All Inquiries</button>
            <button type="button" class="comm-tab-btn" data-status="open" onclick="commStaffSetStatusFilter('open')"><i class="fa-solid fa-circle-dot" style="color:#ef4444"></i> Pending Response</button>
            <button type="button" class="comm-tab-btn" data-status="in_progress" onclick="commStaffSetStatusFilter('in_progress')"><i class="fa-solid fa-clock" style="color:#d97706"></i> In Progress</button>
            <button type="button" class="comm-tab-btn" data-status="answered" onclick="commStaffSetStatusFilter('answered')"><i class="fa-solid fa-reply" style="color:#0284c7"></i> Answered</button>
            <button type="button" class="comm-tab-btn" data-status="resolved" onclick="commStaffSetStatusFilter('resolved')"><i class="fa-solid fa-circle-check" style="color:#16a34a"></i> Resolved</button>
          </div>
          <div class="comm-search-wrap">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="commStaffSearchInput" placeholder="Search by farmer name, crop, subject…" oninput="commStaffOnSearchChange()">
          </div>
        </div>

        <!-- Split Workspace -->
        <div class="comm-workspace">
          <div class="comm-list-col">
            <div class="comm-list-header">
              <span><i class="fa-solid fa-list"></i> Farmer Support Inquiries</span>
              <span id="commStaffListCount" style="font-size:0.78rem;color:#64748b;">0 items</span>
            </div>
            <div class="comm-conv-cards" id="commStaffCardsList">
              <div style="text-align:center;padding:40px;color:#64748b;">
                <i class="fa-solid fa-spinner fa-spin" style="font-size:1.5rem;color:#1b5e20;"></i>
                <p style="margin-top:10px;font-size:0.88rem;">Loading inquiries…</p>
              </div>
            </div>
          </div>

          <div class="comm-detail-col" id="commStaffDetailCol">
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;padding:40px;color:#64748b;">
              <div style="width:64px;height:64px;border-radius:50%;background:#e0f2fe;display:flex;align-items:center;justify-content:center;color:#0284c7;font-size:1.8rem;margin-bottom:14px;">
                <i class="fa-solid fa-user-check"></i>
              </div>
              <h4 style="color:#0f172a;margin:0 0 8px 0;font-size:1.1rem;">Select a Farmer Inquiry</h4>
              <p style="max-width:320px;font-size:0.86rem;margin:0;line-height:1.4;">Click any farmer inquiry from the list to review their problem description, attached crop photos, and submit verified agricultural guidance.</p>
            </div>
          </div>
        </div>
      </div>

      <div id="commModalHost"></div>
      <div id="commLightboxHost"></div>
    `;
  };

  /* -------------------------------------------------------------
   * INITIALIZERS
   * ------------------------------------------------------------- */
  window.maybeInitCommunityFarmer = function (page) {
    if (page !== 'community_farmer') return;
    _cfRole = 'farmer';
    _cfIsStaff = false;
    commLoadConversations();
    commStartPolling();
  };

  window.initStaffCommunityFarmer = function (role) {
    _cfRole = role || 'officer';
    _cfIsStaff = true;
    commStaffLoadConversations();
    commStaffLoadStats();
    commStartPolling();
  };

  function commStartPolling() {
    if (_cfPollTimer) clearInterval(_cfPollTimer);
    _cfPollTimer = setInterval(() => {
      if (_cfIsStaff) {
        if (!document.getElementById('commStaffCardsList')) return;
        commStaffLoadConversations(true);
        if (_cfActiveConvId) commStaffLoadThread(_cfActiveConvId, true);
      } else {
        if (!document.getElementById('commCardsList')) return;
        commLoadConversations(true);
        if (_cfActiveConvId) commLoadThread(_cfActiveConvId, true);
      }
    }, 2000);
  }

  /* -------------------------------------------------------------
   * FARMER DATA LOADING & RENDERING
   * ------------------------------------------------------------- */
  let _cfCurrentStatusFilter = 'all';
  let _cfSearchTimeout = null;

  window.commSetStatusFilter = function (status) {
    _cfCurrentStatusFilter = status;
    document.querySelectorAll('#commFilterTabs .comm-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.status === status);
    });
    commLoadConversations();
  };

  window.commOnSearchChange = function () {
    clearTimeout(_cfSearchTimeout);
    _cfSearchTimeout = setTimeout(() => commLoadConversations(), 300);
  };

  async function commLoadConversations(silent = false) {
    const listEl = document.getElementById('commCardsList');
    if (!listEl) return;

    const q = (document.getElementById('commSearchInput')?.value || '').trim();
    const url = `/api/community/conversations?status=${encodeURIComponent(_cfCurrentStatusFilter)}&search=${encodeURIComponent(q)}`;

    const res = await callApi(commBustUrl(url));
    if (!res.ok) {
      if (!silent) listEl.innerHTML = `<div style="text-align:center;padding:30px;color:#dc2626;"><i class="fa-solid fa-triangle-exclamation"></i> Could not load inquiries.</div>`;
      return;
    }

    _cfConversations = res.data.conversations || [];
    renderFarmerStats();
    renderFarmerCardsList();
  }

  function renderFarmerStats() {
    const total = _cfConversations.length;
    const open = _cfConversations.filter(c => c.status === 'open' || c.status === 'in_progress').length;
    const answered = _cfConversations.filter(c => c.status === 'answered').length;
    const resolved = _cfConversations.filter(c => c.status === 'resolved').length;

    const elTotal = document.getElementById('commStatTotal');
    const elOpen = document.getElementById('commStatOpen');
    const elAnswered = document.getElementById('commStatAnswered');
    const elResolved = document.getElementById('commStatResolved');

    if (elTotal) elTotal.textContent = total;
    if (elOpen) elOpen.textContent = open;
    if (elAnswered) elAnswered.textContent = answered;
    if (elResolved) elResolved.textContent = resolved;

    const countEl = document.getElementById('commListCount');
    if (countEl) countEl.textContent = `${total} question${total === 1 ? '' : 's'}`;

    const badgeEl = document.getElementById('commTabBadge_advisory');
    if (badgeEl) badgeEl.textContent = `${total} Question${total === 1 ? '' : 's'}`;
  }

  function renderFarmerCardsList() {
    const listEl = document.getElementById('commCardsList');
    if (!listEl) return;

    if (_cfConversations.length === 0) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:36px 20px;color:#64748b;">
          <i class="fa-solid fa-seedling" style="font-size:2rem;color:#d97706;margin-bottom:10px;"></i>
          <h4 style="margin:0 0 6px 0;color:#0f172a;font-size:1rem;font-weight:900;">No Questions Yet</h4>
          <p style="margin:0;font-size:0.84rem;line-height:1.4;">Tap <b>"Ask an Officer"</b> above to send your first crop question or photo.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = _cfConversations.map(c => `
      <div class="comm-card ${c.id === _cfActiveConvId ? 'active' : ''}" onclick="commSelectConversation(${c.id})">
        ${c.farmer_unread ? '<div class="comm-card-unread-dot" title="New message from officer"></div>' : ''}
        <div class="comm-card-title">${esc(c.subject)}</div>
        <div class="comm-card-meta">
          <span><i class="fa-solid fa-tag"></i> ${esc(c.category)}</span>
          ${c.crop_name ? `<span><i class="fa-solid fa-wheat-awn"></i> ${esc(c.crop_name)}</span>` : ''}
        </div>
        <div class="comm-card-preview">${esc(c.last_message_preview || 'No messages yet.')}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;">
          ${statusBadge(c.status)}
          <span style="font-size:0.72rem;color:#94a3b8;"><i class="fa-regular fa-clock"></i> ${fmt(c.last_message_at)}</span>
        </div>
      </div>
    `).join('');
  }

  window.commSelectConversation = function (convId) {
    _cfActiveConvId = convId;
    renderFarmerCardsList();
    commLoadThread(convId);
  };

  async function commLoadThread(convId, silent = false) {
    const detailEl = document.getElementById('commDetailCol');
    if (!detailEl) return;

    if (!silent) {
      _cfLastFarmerSig = '';
      detailEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;height:100%;color:#1b5e20;">
          <i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;"></i>
        </div>
      `;
    }

    const res = await callApi(commBustUrl(`/api/community/conversations/${convId}`));
    if (!res.ok) {
      if (!silent) {
        detailEl.innerHTML = `<div style="padding:30px;color:#dc2626;text-align:center;">Could not load conversation thread.</div>`;
      }
      return;
    }

    const { conversation, messages, feedback, advisory } = res.data;
    const sig = commBuildThreadSig(conversation, messages, feedback);
    if (silent && sig === _cfLastFarmerSig) return;
    const prevDraft = silent ? commSaveDraft('commReplyText') : null;
    _cfLastFarmerSig = sig;

    // Build thread view
    detailEl.innerHTML = `
      <!-- Header -->
      <div class="comm-thread-header">
        <div class="comm-thread-top">
          <div>
            <h3 class="comm-thread-subject">${esc(conversation.subject)}</h3>
            <div class="comm-thread-meta-bar" style="margin-top:6px;">
              <span><i class="fa-solid fa-tag"></i> ${esc(conversation.category)}</span>
              ${conversation.crop_name ? `<span><i class="fa-solid fa-wheat-awn"></i> Crop: <b>${esc(conversation.crop_name)}</b></span>` : ''}
              <span><i class="fa-solid fa-location-dot"></i> ${esc(conversation.farmer_location)}</span>
              <span><i class="fa-regular fa-clock"></i> Started: ${fmt(conversation.created_at)}</span>
            </div>
          </div>
          <div class="comm-thread-actions">
            ${statusBadge(conversation.status)}
            ${conversation.status !== 'resolved' && conversation.status !== 'closed' ? `
              <button type="button" class="comm-tab-btn" style="background:#dcfce7;color:#166534;border-color:#86efac;" onclick="commMarkResolved(${conversation.id})">
                <i class="fa-solid fa-check-double"></i> Mark Resolved
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Assigned Officer Bar -->
        <div style="background:#f1f5f9;border-radius:8px;padding:8px 12px;font-size:0.8rem;display:flex;align-items:center;justify-content:space-between;color:#475569;">
          <span>
            <i class="fa-solid fa-user-shield" style="color:#1b5e20;"></i> 
            <b>Assigned Expert:</b> ${conversation.assigned_officer_name ? esc(cleanCommName(conversation.assigned_officer_name)) : '<i style="color:#64748b">Awaiting Officer Assignment</i>'}
          </span>
          <span><i class="fa-solid fa-phone" style="color:#1b5e20;"></i> Helpline: <a href="tel:9380448143" style="color:#1b5e20;text-decoration:none;font-weight:700;">9380448143</a></span>
        </div>
      </div>

      <!-- Messages Stream -->
      <div class="comm-messages-stream" id="commMsgStream">
        ${messages.map(m => `
          <div class="comm-msg-card ${m.sender_role}">
            <div class="comm-msg-header">
              <div class="comm-msg-author">
                <span>${esc(m.sender_role === 'officer' || m.sender_role === 'admin' ? cleanCommName(m.sender_name) : m.sender_name)}</span>
                ${roleBadge(m.sender_role)}
              </div>
              <span class="comm-msg-time">${fmt(m.created_at)}</span>
            </div>
            <div class="comm-msg-text">${esc(m.message_text)}</div>
            ${renderCommAttachmentHtml(m, 'Attachment')}
          </div>
        `).join('')}
      </div>

      <!-- Feedback Review Card (If resolved or feedback present) -->
      ${renderFeedbackWidget(conversation, feedback)}

      <!-- Reply Composer -->
      <div class="comm-composer-box">
        <textarea id="commReplyText" class="comm-composer-textarea" placeholder="Type your follow-up reply or question for the Agriculture Officer…"></textarea>
        <div class="comm-composer-bar">
          <div>
            <input type="file" id="commReplyFile" accept="image/*,.pdf" style="display:none;" onchange="commOnReplyFileChosen(this)">
            <button type="button" class="comm-attach-btn" onclick="document.getElementById('commReplyFile').click()">
              <i class="fa-solid fa-paperclip"></i> <span id="commReplyFileLabel">Attach Leaf / Soil Photo</span>
            </button>
          </div>
          <button type="button" class="comm-send-btn" id="commFarmerSendBtn" onclick="commSendReply(${conversation.id})">
            <i class="fa-solid fa-paper-plane"></i> Send Reply
          </button>
        </div>
      </div>
    `;

    commRestoreDraft('commReplyText', prevDraft);
    // Scroll to bottom of message stream
    const stream = document.getElementById('commMsgStream');
    if (stream) stream.scrollTop = stream.scrollHeight;
  }

  function renderFeedbackWidget(conv, feedback) {
    if (feedback) {
      return `
        <div class="comm-feedback-box">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <b style="color:#92400e;font-size:0.88rem;"><i class="fa-solid fa-award"></i> Your Feedback & Rating on this Advice</b>
            <span style="color:#d97706;font-weight:800;font-size:1.1rem;">${'★'.repeat(feedback.rating)}${'☆'.repeat(5 - feedback.rating)} (${feedback.rating}/5)</span>
          </div>
          ${feedback.feedback_text ? `<p style="margin:0;font-size:0.85rem;color:#78350f;line-height:1.4;">"${esc(feedback.feedback_text)}"</p>` : ''}
          <div style="font-size:0.72rem;color:#b45309;"><i class="fa-regular fa-calendar-check"></i> Feedback recorded on ${fmt(feedback.created_at)}</div>
        </div>
      `;
    }

    // If conversation is answered or resolved, offer feedback submission
    if (conv.status === 'answered' || conv.status === 'resolved') {
      return `
        <div class="comm-feedback-box" id="commFeedbackPromptBox">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <div>
              <b style="color:#92400e;font-size:0.9rem;"><i class="fa-solid fa-star"></i> How was the guidance from the Agriculture Officer?</b>
              <p style="margin:2px 0 0 0;font-size:0.8rem;color:#b45309;">Rate your experience to help the Agriculture Department improve support.</p>
            </div>
            <div class="comm-stars-row" id="commStarsRow">
              <span onclick="commSetRating(1)">★</span>
              <span onclick="commSetRating(2)">★</span>
              <span onclick="commSetRating(3)">★</span>
              <span onclick="commSetRating(4)">★</span>
              <span onclick="commSetRating(5)">★</span>
            </div>
          </div>
          <div id="commFeedbackInputWrap" style="display:none;margin-top:8px;">
            <input type="text" id="commFeedbackTextInput" class="comm-form-input" style="width:100%;margin-bottom:8px;" placeholder="Optional comment (e.g. Recommended treatment resolved the leaf curl in 3 days)">
            <button type="button" class="comm-send-btn" style="background:#d97706;" onclick="commSubmitFeedback(${conv.id})">
              <i class="fa-solid fa-check"></i> Submit Rating & Feedback
            </button>
          </div>
        </div>
      `;
    }

    return '';
  }

  let _selectedRating = 5;
  window.commSetRating = function (stars) {
    _selectedRating = stars;
    const row = document.getElementById('commStarsRow');
    if (row) {
      const spans = row.querySelectorAll('span');
      spans.forEach((s, idx) => {
        s.style.color = (idx < stars) ? '#f59e0b' : '#cbd5e1';
      });
    }
    const inputWrap = document.getElementById('commFeedbackInputWrap');
    if (inputWrap) inputWrap.style.display = 'block';
  };

  window.commSubmitFeedback = function (convId) {
    const text = (document.getElementById('commFeedbackTextInput')?.value || '').trim();
    callApi(`/api/community/conversations/${convId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ rating: _selectedRating, feedback_text: text })
    }).then(res => {
      if (res.ok) {
        showToast('success', 'Thank you! Your feedback has been recorded.');
        commLoadConversations();
        commLoadThread(convId);
      } else {
        showToast('error', res.data?.error || 'Could not submit feedback.');
      }
    });
  };

  window.commMarkResolved = function (convId) {
    callApi(`/api/community/conversations/${convId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'resolved' })
    }).then(res => {
      if (res.ok) {
        showToast('success', 'Discussion marked as resolved.');
        commLoadConversations();
        commLoadThread(convId);
      } else {
        showToast('error', res.data?.error || 'Could not update status.');
      }
    });
  };

  window.commOnReplyFileChosen = function (input) {
    const label = document.getElementById('commReplyFileLabel');
    if (label) {
      label.textContent = input.files[0] ? `Attached: ${input.files[0].name.slice(0, 18)}…` : 'Attach Leaf / Soil Photo';
    }
  };

  window.commSendReply = async function (convId) {
    const textEl = document.getElementById('commReplyText');
    const fileEl = document.getElementById('commReplyFile');
    const text = (textEl?.value || '').trim();

    if (!text) {
      showToast('error', 'Please enter your message.');
      return;
    }

    const fd = new FormData();
    fd.append('message', text);
    if (fileEl && fileEl.files[0]) {
      fd.append('attachment', fileEl.files[0]);
    }

    const sendBtn = document.getElementById('commFarmerSendBtn');
    if (sendBtn) sendBtn.disabled = true;
    const res = await callApi(`/api/community/conversations/${convId}/messages`, {
      method: 'POST',
      body: fd
    });
    if (sendBtn) sendBtn.disabled = false;

    if (res.ok) {
      if (textEl) textEl.value = '';
      if (fileEl) fileEl.value = '';
      const label = document.getElementById('commReplyFileLabel');
      if (label) label.textContent = 'Attach Leaf / Soil Photo';
      _cfLastFarmerSig = '';
      emitCommSync(convId);
      showToast('success', 'Reply posted successfully.');
      await commLoadThread(convId, true);
      commLoadConversations(true);
    } else {
      showToast('error', res.data?.error || 'Could not send reply.');
    }
  };

  /* -------------------------------------------------------------
   * NEW QUESTION MODAL (FARMER)
   * ------------------------------------------------------------- */
  window.commOpenNewQuestionModal = function () {
    const host = document.getElementById('commModalHost');
    if (!host) return;

    host.innerHTML = `
      <div class="comm-modal-overlay" id="commNewModalOverlay">
        <div class="comm-modal-card">
          <div class="comm-modal-header">
            <h3><i class="fa-solid fa-circle-question" style="color:#1b5e20;"></i> Ask an Agriculture Officer</h3>
            <button type="button" class="comm-tab-btn" onclick="commCloseModal()"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div class="comm-modal-body">
            <div class="comm-form-group">
              <label>Question Title / Subject *</label>
              <input type="text" id="commNewSubject" class="comm-form-input" placeholder="e.g., Yellow spots on tomato leaves after heavy rainfall" required>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div class="comm-form-group">
                <label>Problem Category</label>
                <select id="commNewCategory" class="comm-form-select">
                  ${CATEGORIES.map(cat => `<option value="${cat}">${cat}</option>`).join('')}
                </select>
              </div>
              <div class="comm-form-group">
                <label>Crop / Plant Name</label>
                <input type="text" id="commNewCrop" class="comm-form-input" placeholder="e.g., Tomato, Cotton, Rice">
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div class="comm-form-group" style="position:relative;">
                <label>Location / Taluk / Village</label>
                <input type="text" id="commNewLocation" class="comm-form-input" placeholder="e.g., Dharwad, Karnataka" autocomplete="off">
                <div id="commNewLocResults" class="smart-place-dropdown" style="display:none;position:absolute;top:100%;left:0;right:0;z-index:9999;"></div>
              </div>
              <div class="comm-form-group">
                <label>Urgency Level</label>
                <select id="commNewPriority" class="comm-form-select">
                  <option value="normal">Normal Priority</option>
                  <option value="high">High - Rapid Spreading</option>
                  <option value="urgent">Urgent - Crop Loss Risk</option>
                </select>
              </div>
            </div>
            <div class="comm-form-group">
              <label>Detailed Question / Symptoms *</label>
              <textarea id="commNewMessage" class="comm-form-textarea" style="min-height:90px;" placeholder="Describe what you observed: when did it start, how many plants are affected, what pesticides or fertilizers were applied recently?" required></textarea>
            </div>
            <div class="comm-form-group">
              <label>Attach Crop Photo / Soil Report (Optional)</label>
              <input type="file" id="commNewAttachment" accept="image/*,.pdf" class="comm-form-input">
              <small style="color:#64748b;font-size:0.75rem;"><i class="fa-solid fa-circle-info"></i> JPG, PNG, WEBP or PDF up to 10MB. Clear close-ups of leaves or stems help officers diagnose accurately.</small>
            </div>
          </div>
          <div class="comm-modal-footer">
            <button type="button" class="comm-tab-btn" onclick="commCloseModal()">Cancel</button>
            <button type="button" class="comm-send-btn" id="commNewSubmitBtn" onclick="commSubmitNewQuestion()">
              <i class="fa-solid fa-paper-plane"></i> Submit to Officers
            </button>
          </div>
        </div>
      </div>
    `;

    const locInp = document.getElementById("commNewLocation");
    const locBox = document.getElementById("commNewLocResults");
    if (locInp && locBox && window.SmartAgriPlaces && window.SmartAgriPlaces.attach) {
      window.SmartAgriPlaces.attach({
        input: locInp,
        dropdown: locBox,
        formatValue: (item) => `${item.name}${item.location_detail ? " — " + item.location_detail : ""}`,
        onSelect: () => {}
      });
    }
  };

  window.commCloseModal = function () {
    const host = document.getElementById('commModalHost');
    if (host) host.innerHTML = '';
  };

  window.commSubmitNewQuestion = async function () {
    const subject = (document.getElementById('commNewSubject')?.value || '').trim();
    const category = document.getElementById('commNewCategory')?.value || 'Crop Health & Pest Issues';
    const crop_name = (document.getElementById('commNewCrop')?.value || '').trim();
    const location = (document.getElementById('commNewLocation')?.value || '').trim();
    const priority = document.getElementById('commNewPriority')?.value || 'normal';
    const message = (document.getElementById('commNewMessage')?.value || '').trim();
    const fileEl = document.getElementById('commNewAttachment');

    if (!subject || subject.length < 3) {
      showToast('error', 'Please enter a valid subject title (at least 3 characters).');
      return;
    }
    if (!message || message.length < 5) {
      showToast('error', 'Please provide a detailed question description (at least 5 characters).');
      return;
    }

    const btn = document.getElementById('commNewSubmitBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Submitting…';
    }

    const fd = new FormData();
    fd.append('subject', subject);
    fd.append('category', category);
    fd.append('crop_name', crop_name);
    fd.append('farming_location', location);
    fd.append('priority', priority);
    fd.append('message', message);
    if (fileEl && fileEl.files[0]) {
      fd.append('attachment', fileEl.files[0]);
    }

    try {
      const res = await callApi('/api/community/conversations', {
        method: 'POST',
        body: fd
      });

      if (res.ok) {
        showToast('success', 'Your question was submitted to Agriculture Officers.');
        commCloseModal();
        if (typeof commLoadConversations === 'function') {
          commLoadConversations();
        }
        if (res.data?.conversation_id && typeof commSelectConversation === 'function') {
          commSelectConversation(res.data.conversation_id);
        }
      } else {
        showToast('error', res.data?.error || 'Could not submit question.');
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Submit to Officers';
        }
      }
    } catch (err) {
      console.error('Submission error:', err);
      showToast('error', 'Network error while submitting question. Please try again.');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Submit to Officers';
      }
    }
  };

  /* -------------------------------------------------------------
   * STAFF (OFFICER / ADMIN) DATA LOADING & ACTIONS
   * ------------------------------------------------------------- */
  let _cfStaffStatusFilter = 'all';

  window.commStaffSetStatusFilter = function (status) {
    _cfStaffStatusFilter = status;
    document.querySelectorAll('#commStaffFilterTabs .comm-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.status === status);
    });
    commStaffLoadConversations();
  };

  window.commStaffOnSearchChange = function () {
    clearTimeout(_cfSearchTimeout);
    _cfSearchTimeout = setTimeout(() => commStaffLoadConversations(), 300);
  };

  async function commStaffLoadStats() {
    const res = await callApi('/api/community/stats');
    if (res.ok && res.data?.stats) {
      const s = res.data.stats;
      const t = document.getElementById('commStaffStatTotal');
      const o = document.getElementById('commStaffStatOpen');
      const a = document.getElementById('commStaffStatAnswered');
      const r = document.getElementById('commStaffStatRating');
      if (t) t.textContent = s.total_conversations;
      if (o) o.textContent = s.open_questions;
      if (a) a.textContent = s.answered;
      if (r) r.textContent = `${s.average_rating} ★`;
    }
  }

  async function commStaffLoadConversations(silent = false) {
    const listEl = document.getElementById('commStaffCardsList');
    if (!listEl) return;

    const q = (document.getElementById('commStaffSearchInput')?.value || '').trim();
    const url = `/api/community/conversations?status=${encodeURIComponent(_cfStaffStatusFilter)}&search=${encodeURIComponent(q)}`;

    const res = await callApi(commBustUrl(url));
    if (!res.ok) {
      if (!silent) listEl.innerHTML = `<div style="text-align:center;padding:30px;color:#dc2626;">Could not load farmer inquiries.</div>`;
      return;
    }

    _cfConversations = res.data.conversations || [];
    const countEl = document.getElementById('commStaffListCount');
    if (countEl) countEl.textContent = `${_cfConversations.length} inquiries`;

    renderStaffCardsList();
  }

  function renderStaffCardsList() {
    const listEl = document.getElementById('commStaffCardsList');
    if (!listEl) return;

    if (_cfConversations.length === 0) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:40px 20px;color:#64748b;">
          <i class="fa-solid fa-inbox" style="font-size:2rem;color:#0284c7;margin-bottom:12px;"></i>
          <h4 style="margin:0 0 6px 0;color:#0f172a;font-size:1rem;">No Farmer Inquiries</h4>
          <p style="margin:0;font-size:0.84rem;">There are no inquiries matching this filter.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = _cfConversations.map(c => `
      <div class="comm-card ${c.id === _cfActiveConvId ? 'active' : ''}" onclick="commStaffSelectConversation(${c.id})">
        ${c.staff_unread ? '<div class="comm-card-unread-dot" title="Unread farmer query"></div>' : ''}
        <div class="comm-card-title">${esc(c.subject)}</div>
        <div class="comm-card-meta">
          <span><i class="fa-solid fa-user"></i> <b>${esc(c.farmer_name)}</b></span>
          <span><i class="fa-solid fa-location-dot"></i> ${esc(c.farmer_location)}</span>
          ${c.crop_name ? `<span><i class="fa-solid fa-wheat-awn"></i> ${esc(c.crop_name)}</span>` : ''}
        </div>
        <div class="comm-card-preview">${esc(c.last_message_preview || 'No messages yet.')}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;">
          ${statusBadge(c.status)}
          <span style="font-size:0.72rem;color:#94a3b8;"><i class="fa-regular fa-clock"></i> ${fmt(c.last_message_at)}</span>
        </div>
      </div>
    `).join('');
  }

  window.commStaffSelectConversation = function (convId) {
    _cfActiveConvId = convId;
    renderStaffCardsList();
    commStaffLoadThread(convId);
  };

  async function commStaffLoadThread(convId, silent = false) {
    const detailEl = document.getElementById('commStaffDetailCol');
    if (!detailEl) return;

    if (!silent) {
      _cfLastStaffSig = '';
      detailEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;height:100%;color:#1b5e20;">
          <i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;"></i>
        </div>
      `;
    }

    const res = await callApi(commBustUrl(`/api/community/conversations/${convId}`));
    if (!res.ok) {
      if (!silent) {
        detailEl.innerHTML = `<div style="padding:30px;color:#dc2626;text-align:center;">Could not load inquiry thread.</div>`;
      }
      return;
    }

    const { conversation, messages, feedback } = res.data;
    const sig = commBuildThreadSig(conversation, messages, feedback);
    if (silent && sig === _cfLastStaffSig) return;
    const prevDraft = silent ? commSaveDraft('commStaffReplyText') : null;
    _cfLastStaffSig = sig;

    detailEl.innerHTML = `
      <!-- Header with Farmer info & Controls -->
      <div class="comm-thread-header">
        <div class="comm-thread-top">
          <div>
            <h3 class="comm-thread-subject">${esc(conversation.subject)}</h3>
            <div class="comm-thread-meta-bar" style="margin-top:6px;">
              <span><i class="fa-solid fa-user"></i> Farmer: <b>${esc(conversation.farmer_name)}</b></span>
              <span><i class="fa-solid fa-phone"></i> ${esc(conversation.farmer_phone)}</span>
              <span><i class="fa-solid fa-location-dot"></i> ${esc(conversation.farmer_location)}</span>
              ${conversation.crop_name ? `<span><i class="fa-solid fa-wheat-awn"></i> Crop: <b>${esc(conversation.crop_name)}</b></span>` : ''}
            </div>
          </div>
          <div class="comm-thread-actions">
            <!-- Status selector -->
            <select id="commStaffStatusSelect" class="comm-form-select" style="padding:6px 10px;font-size:0.8rem;" onchange="commStaffUpdateStatus(${conversation.id}, this.value)">
              <option value="open" ${conversation.status === 'open' ? 'selected' : ''}>Status: Open</option>
              <option value="in_progress" ${conversation.status === 'in_progress' ? 'selected' : ''}>Status: In Progress</option>
              <option value="answered" ${conversation.status === 'answered' ? 'selected' : ''}>Status: Answered</option>
              <option value="waiting_for_farmer" ${conversation.status === 'waiting_for_farmer' ? 'selected' : ''}>Status: Waiting for Farmer</option>
              <option value="resolved" ${conversation.status === 'resolved' ? 'selected' : ''}>Status: Resolved</option>
              <option value="closed" ${conversation.status === 'closed' ? 'selected' : ''}>Status: Closed</option>
            </select>

            <!-- Cascading Delete Button (Officer / Admin) -->
            <button type="button" class="comm-tab-btn" style="background:#fee2e2;color:#991b1b;border-color:#fca5a5;" onclick="commStaffDeleteConversation(${conversation.id})" title="Permanently delete conversation">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </div>
        </div>

        <div style="background:#f1f5f9;border-radius:8px;padding:8px 12px;font-size:0.8rem;display:flex;align-items:center;justify-content:space-between;color:#475569;">
          <span><i class="fa-solid fa-tags" style="color:#1b5e20;"></i> <b>Category:</b> ${esc(conversation.category)}</span>
          <span><i class="fa-regular fa-clock"></i> Submitted: ${fmt(conversation.created_at)}</span>
        </div>
      </div>

      <!-- Messages Stream -->
      <div class="comm-messages-stream" id="commStaffMsgStream">
        ${messages.map(m => `
          <div class="comm-msg-card ${m.sender_role}">
            <div class="comm-msg-header">
              <div class="comm-msg-author">
                <span>${esc(m.sender_role === 'officer' || m.sender_role === 'admin' ? cleanCommName(m.sender_name) : m.sender_name)}</span>
                ${roleBadge(m.sender_role)}
              </div>
              <span class="comm-msg-time">${fmt(m.created_at)}</span>
            </div>
            <div class="comm-msg-text">${esc(m.message_text)}</div>
            ${renderCommAttachmentHtml(m, 'Photo Evidence')}
          </div>
        `).join('')}
      </div>

      <!-- Farmer Feedback Card if submitted -->
      ${feedback ? `
        <div class="comm-feedback-box" style="margin:12px 20px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <b style="color:#92400e;font-size:0.88rem;"><i class="fa-solid fa-star"></i> Farmer Feedback & Rating</b>
            <span style="color:#d97706;font-weight:800;font-size:1.1rem;">${'★'.repeat(feedback.rating)}${'☆'.repeat(5 - feedback.rating)} (${feedback.rating}/5)</span>
          </div>
          ${feedback.feedback_text ? `<p style="margin:0;font-size:0.85rem;color:#78350f;line-height:1.4;">"${esc(feedback.feedback_text)}"</p>` : ''}
          <div style="font-size:0.72rem;color:#b45309;"><i class="fa-regular fa-calendar-check"></i> Submitted on ${fmt(feedback.created_at)}</div>
        </div>
      ` : ''}

      <!-- Officer / Admin Reply Composer -->
      <div class="comm-composer-box">
        <textarea id="commStaffReplyText" class="comm-composer-textarea" placeholder="Type verified agricultural advisory, diagnosis, treatment, or recommended dosage for the farmer…"></textarea>
        <div class="comm-composer-bar">
          <div style="display:flex;align-items:center;gap:10px;">
            <input type="file" id="commStaffReplyFile" accept="image/*,.pdf" style="display:none;" onchange="commOnStaffReplyFileChosen(this)">
            <button type="button" class="comm-attach-btn" onclick="document.getElementById('commStaffReplyFile').click()">
              <i class="fa-solid fa-paperclip"></i> <span id="commStaffReplyFileLabel">Attach Document / Guide</span>
            </button>
            <select id="commStaffNextStatus" class="comm-form-select" style="padding:6px 10px;font-size:0.8rem;">
              <option value="answered">Mark Answered</option>
              <option value="waiting_for_farmer">Waiting for Farmer</option>
              <option value="resolved">Mark Resolved</option>
            </select>
          </div>
          <button type="button" class="comm-send-btn" id="commStaffSendBtn" onclick="commStaffSendReply(${conversation.id})">
            <i class="fa-solid fa-paper-plane"></i> Send Official Advisory
          </button>
        </div>
      </div>
    `;

    commRestoreDraft('commStaffReplyText', prevDraft);
    const stream = document.getElementById('commStaffMsgStream');
    if (stream) stream.scrollTop = stream.scrollHeight;
  }

  window.commOnStaffReplyFileChosen = function (input) {
    const label = document.getElementById('commStaffReplyFileLabel');
    if (label) {
      label.textContent = input.files[0] ? `Attached: ${input.files[0].name.slice(0, 18)}…` : 'Attach Document / Guide';
    }
  };

  window.commStaffSendReply = async function (convId) {
    const textEl = document.getElementById('commStaffReplyText');
    const fileEl = document.getElementById('commStaffReplyFile');
    const statusEl = document.getElementById('commStaffNextStatus');
    const text = (textEl?.value || '').trim();
    const nextStatus = statusEl?.value || 'answered';

    if (!text) {
      showToast('error', 'Please enter your advisory message.');
      return;
    }

    const fd = new FormData();
    fd.append('message', text);
    fd.append('status', nextStatus);
    if (fileEl && fileEl.files[0]) {
      fd.append('attachment', fileEl.files[0]);
    }

    const sendBtn = document.getElementById('commStaffSendBtn');
    if (sendBtn) sendBtn.disabled = true;
    const res = await callApi(`/api/community/conversations/${convId}/messages`, {
      method: 'POST',
      body: fd
    });
    if (sendBtn) sendBtn.disabled = false;

    if (res.ok) {
      if (textEl) textEl.value = '';
      if (fileEl) fileEl.value = '';
      const label = document.getElementById('commStaffReplyFileLabel');
      if (label) label.textContent = 'Attach Document / Guide';
      _cfLastStaffSig = '';
      emitCommSync(convId);
      showToast('success', 'Official guidance sent to farmer.');
      await commStaffLoadThread(convId, true);
      commStaffLoadConversations(true);
      commStaffLoadStats();
    } else {
      showToast('error', res.data?.error || 'Could not send advisory.');
    }
  };

  window.commStaffUpdateStatus = function (convId, newStatus) {
    callApi(`/api/community/conversations/${convId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus })
    }).then(res => {
      if (res.ok) {
        _cfLastStaffSig = '';
        emitCommSync(convId);
        showToast('success', `Status updated to ${newStatus}.`);
        commStaffLoadConversations(true);
        commStaffLoadStats();
      } else {
        showToast('error', res.data?.error || 'Could not update status.');
      }
    });
  };

  window.commStaffDeleteConversation = function (convId) {
    if (!confirm('Are you sure you want to permanently delete this farmer conversation? All messages, attachments, and feedback will be removed.')) {
      return;
    }

    callApi(`/api/community/conversations/${convId}`, {
      method: 'DELETE'
    }).then(res => {
      if (res.ok) {
        emitCommSync(convId);
        showToast('success', 'Conversation deleted successfully.');
        _cfActiveConvId = null;
        commStaffLoadConversations();
        commStaffLoadStats();
        const detailEl = document.getElementById('commStaffDetailCol');
        if (detailEl) {
          detailEl.innerHTML = `
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;padding:40px;color:#64748b;">
              <i class="fa-solid fa-trash-can" style="font-size:2rem;color:#94a3b8;margin-bottom:12px;"></i>
              <h4 style="margin:0;color:#0f172a;">Inquiry Deleted</h4>
              <p style="margin:6px 0 0 0;font-size:0.86rem;">Select another inquiry from the list.</p>
            </div>
          `;
        }
      } else {
        showToast('error', res.data?.error || 'Could not delete conversation.');
      }
    });
  };

  /* -------------------------------------------------------------
   * LIGHTBOX ATTACHMENT VIEWER
   * ------------------------------------------------------------- */
  window.commOpenLightbox = function (src) {
    if (!src) return;
    let lb = document.getElementById('commLightboxOverlay');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'commLightboxOverlay';
      lb.className = 'comm-modal-overlay';
      lb.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(15,23,42,0.84);display:flex;align-items:center;justify-content:center;padding:20px;cursor:zoom-out;';
      lb.onclick = () => lb.remove();
      document.body.appendChild(lb);
    }
    lb.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:relative;max-width:92vw;max-height:90vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;';
    wrap.onclick = (e) => e.stopPropagation();

    const img = document.createElement('img');
    img.src = src;
    img.alt = 'Attached image preview';
    img.style.cssText = 'max-width:90vw;max-height:82vh;border-radius:12px;background:#ffffff;box-shadow:0 25px 50px rgba(0,0,0,0.5);object-fit:contain;';

    const openLink = document.createElement('a');
    openLink.href = src;
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.innerHTML = '<i class="fa-solid fa-arrow-up-right-from-square"></i> Open Full Image';
    openLink.style.cssText = 'color:#ffffff;font-size:0.84rem;font-weight:700;background:rgba(255,255,255,0.16);padding:7px 14px;border-radius:999px;text-decoration:none;border:1px solid rgba(255,255,255,0.3);';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close preview');
    closeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
    closeBtn.style.cssText = 'position:absolute;top:-16px;right:-16px;background:#ffffff;color:#0f172a;border:none;border-radius:50%;width:36px;height:36px;font-size:1.1rem;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.25);';
    closeBtn.onclick = () => lb.remove();

    wrap.appendChild(img);
    wrap.appendChild(openLink);
    wrap.appendChild(closeBtn);
    lb.appendChild(wrap);

    if (!window._commLbEscBound) {
      window._commLbEscBound = true;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          const el = document.getElementById('commLightboxOverlay');
          if (el) el.remove();
        }
      });
    }
  };

})();
