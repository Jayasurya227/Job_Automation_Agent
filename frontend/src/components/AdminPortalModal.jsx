import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck,
  Users,
  UserCheck,
  Clock,
  Search,
  RefreshCw,
  Check,
  X,
  Trash2,
  AlertCircle,
  Sparkles,
  Star,
  MessageSquare,
  CheckCircle2,
  Lock,
  ChevronRight,
  UserX,
  Send,
  Mail,
  Calendar,
  Heart,
  Award,
  Zap,
  TrendingUp,
  Layout,
  ExternalLink
} from 'lucide-react';
import { api } from '../api';

export default function AdminPortalModal({
  isOpen,
  onClose,
  currentUser,
  notify,
  onApprovalsChanged
}) {
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'approved' | 'all' | 'wall_of_love'
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [feedbackSummary, setFeedbackSummary] = useState(null);
  const [stats, setStats] = useState({
    total_users: 0,
    pending_approvals: 0,
    approved_users: 0,
    total_feedbacks: 0,
    average_rating: 5.0,
    total_applications: 0
  });
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [actionMessage, setActionMessage] = useState('');
  const [deletingFeedbackId, setDeletingFeedbackId] = useState(null);
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth <= 640 : false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Fetch telemetry stats, users, and feedback reviews
  const loadAdminData = useCallback(async () => {
    if (!isOpen) return;
    setLoading(true);
    setActionMessage('');
    try {
      const [statsData, usersData, summaryRes, allFeedbacksRes] = await Promise.all([
        api.getAdminStats(),
        api.getAdminUsers(activeTab === 'wall_of_love' ? 'all' : activeTab, searchQuery),
        api.getFeedbackSummary().catch(() => null),
        api.getAllFeedbacksAdmin(0, 100).catch(() => [])
      ]);
      if (statsData) setStats(statsData);
      if (Array.isArray(usersData)) setUsers(usersData);
      if (summaryRes) setFeedbackSummary(summaryRes);
      if (Array.isArray(allFeedbacksRes)) setFeedbacks(allFeedbacksRes);
      if (onApprovalsChanged) onApprovalsChanged();
    } catch (err) {
      if (notify) notify(err.message || 'Failed to load admin telemetry', 'error');
    } finally {
      setLoading(false);
    }
  }, [isOpen, activeTab, searchQuery, onApprovalsChanged, notify]);

  useEffect(() => {
    if (isOpen) {
      loadAdminData();
    }
  }, [isOpen, activeTab, loadAdminData]);

  // Escape key listener to smoothly close modal
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Handle Approve User
  const handleApprove = async (user) => {
    setActionLoadingId(user.id);
    setActionMessage('');
    try {
      await api.approveAdminUser(user.id);
      if (notify) notify(`✨ Approved ${user.full_name}! Welcome email sent.`, 'success');
      setActionMessage(`✅ Access granted to ${user.full_name} (${user.email}). Welcome email dispatched!`);
      await loadAdminData();
    } catch (err) {
      if (notify) notify(err.message || `Failed to approve ${user.full_name}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Handle Revoke User
  const handleRevoke = async (user) => {
    if (user.id === 1) {
      if (notify) notify('Cannot revoke primary administrator account (JAI).', 'error');
      return;
    }
    setActionLoadingId(user.id);
    setActionMessage('');
    try {
      await api.revokeAdminUser(user.id);
      if (notify) notify(`Access revoked for ${user.full_name}.`, 'warning');
      setActionMessage(`⚠️ Beta access revoked for ${user.full_name}.`);
      await loadAdminData();
    } catch (err) {
      if (notify) notify(err.message || `Failed to revoke ${user.full_name}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Handle Resend Welcome Email
  const handleResendEmail = async (user) => {
    setActionLoadingId(user.id);
    setActionMessage('');
    try {
      await api.resendWelcomeEmail(user.id);
      if (notify) notify(`📧 Welcome email dispatched to ${user.full_name}!`, 'success');
      setActionMessage(`📧 Welcome email re-sent to ${user.full_name} (${user.email}).`);
    } catch (err) {
      if (notify) notify(err.message || `Failed to send email to ${user.full_name}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Handle Delete User
  const handleDelete = async (user) => {
    if (user.id === 1) {
      if (notify) notify('Cannot delete primary administrator account (JAI).', 'error');
      return;
    }
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete user "${user.full_name}" (${user.email})?\n\nThis will remove all associated jobs, applications, and evaluations.`
    );
    if (!confirmed) return;

    setActionLoadingId(user.id);
    try {
      await api.deleteAdminUser(user.id);
      if (notify) notify(`User ${user.full_name} permanently deleted.`, 'info');
      setActionMessage(`🗑️ User ${user.full_name} (${user.email}) removed from platform.`);
      await loadAdminData();
    } catch (err) {
      if (notify) notify(err.message || `Failed to delete ${user.full_name}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Handle Delete Feedback (Admin JAI Only)
  const handleDeleteFeedback = async (feedbackId, userName) => {
    const confirmed = window.confirm(
      `Are you sure you want to remove the review by "${userName}"?\n\nThis will delete it from JAI's Wall of Love.`
    );
    if (!confirmed) return;

    setDeletingFeedbackId(feedbackId);
    try {
      await api.deleteFeedback(feedbackId);
      if (notify) notify(`Review by ${userName} permanently removed.`, 'info');
      setActionMessage(`🗑️ Feedback by ${userName} removed from Wall of Love.`);
      await loadAdminData();
    } catch (err) {
      if (notify) notify(err.message || 'Failed to delete feedback review', 'error');
    } finally {
      setDeletingFeedbackId(null);
    }
  };

  // Client-side search filtering for users
  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return users;
    const q = searchQuery.toLowerCase().trim();
    return users.filter(
      (u) =>
        (u.full_name && u.full_name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q))
    );
  }, [users, searchQuery]);

  // Client-side search filtering for feedbacks
  const filteredFeedbacks = useMemo(() => {
    const list = feedbacks.length > 0 ? feedbacks : (feedbackSummary?.testimonials || []);
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase().trim();
    return list.filter(
      (f) =>
        (f.user_name && f.user_name.toLowerCase().includes(q)) ||
        (f.user_email && f.user_email.toLowerCase().includes(q)) ||
        (f.comment && f.comment.toLowerCase().includes(q)) ||
        (f.category && f.category.toLowerCase().includes(q))
    );
  }, [feedbacks, feedbackSummary, searchQuery]);

  if (!isOpen) return null;

  const totalReviewsCount = stats.total_feedbacks || feedbacks.length;
  const avgRatingValue = feedbackSummary?.average_rating || stats.average_rating || 5.0;
  const ratingBreakdown = feedbackSummary?.rating_breakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

  return createPortal(
    <div 
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: isMobile ? '100dvh' : '100vh',
        zIndex: 999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile ? '8px 10px 12px 10px' : '16px',
        boxSizing: 'border-box',
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        overflow: 'hidden',
        overscrollBehavior: 'none'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div 
        className="w-full max-w-4xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '960px',
          height: isMobile ? 'calc(100dvh - 20px)' : 'auto',
          maxHeight: isMobile ? 'calc(100dvh - 20px)' : 'calc(100vh - 32px)',
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: isMobile ? '14px' : '16px',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.05)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          margin: 'auto',
          boxSizing: 'border-box',
          overscrollBehavior: 'none'
        }}
      >
        {/* Header - Clean, Crisp Frosted Aesthetic matching Hiring Trends & Naukri Drawers */}
        <div 
          style={{
            background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
            padding: isMobile ? '12px 14px' : '18px 24px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexShrink: 0
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '8px' : '12px', minWidth: 0 }}>
            <div 
              style={{
                width: isMobile ? '32px' : '38px',
                height: isMobile ? '32px' : '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                boxShadow: '0 4px 10px rgba(5, 150, 105, 0.25)',
                flexShrink: 0
              }}
            >
              <ShieldCheck size={isMobile ? 16 : 19} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: isMobile ? '0.94rem' : '1.08rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.01em', whiteSpace: 'nowrap' }}>
                  JAI's Administrator Gateway
                </h2>
                <span 
                  style={{
                    fontSize: isMobile ? '0.62rem' : '0.68rem',
                    fontWeight: 700,
                    padding: '1px 8px',
                    borderRadius: '9999px',
                    background: '#ecfdf5',
                    color: '#047857',
                    border: '1px solid #a7f3d0',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Super Admin: JAI (User #1)
                </span>
              </div>
              <p style={{ margin: '1px 0 0', fontSize: isMobile ? '0.68rem' : '0.76rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: isMobile ? 'nowrap' : 'normal' }}>
                Private Beta Access Approvals &amp; Enterprise Platform Telemetry
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={loadAdminData}
              disabled={loading}
              title="Refresh telemetry & users"
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: isMobile ? '5px 8px' : '6px 12px',
                color: '#475569',
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: isMobile ? '0.72rem' : '0.78rem',
                fontWeight: 600,
                transition: 'all 0.15s ease'
              }}
            >
              <RefreshCw size={12} className={loading ? 'animate-spin text-emerald-600' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close modal"
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: isMobile ? '5px' : '6px',
                color: '#64748b',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f1f5f9'; e.currentTarget.style.color = '#0f172a'; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; e.currentTarget.style.color = '#64748b'; }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Top KPI Metrics Bar - Interactive cards that switch tabs on click! */}
        <div 
          style={{
            padding: isMobile ? '8px 10px' : '14px 24px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: isMobile ? '6px' : '10px',
            flexShrink: 0
          }}
        >
          {/* Card 1: Pending Approvals */}
          <div 
            onClick={() => setActiveTab('pending')}
            title="Click to view pending approvals"
            style={{
              background: '#ffffff',
              border: activeTab === 'pending' ? '2px solid #d97706' : `1.5px solid ${stats.pending_approvals > 0 ? '#fde68a' : '#e2e8f0'}`,
              borderRadius: '10px',
              padding: isMobile ? '7px 10px' : '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: activeTab === 'pending' ? '0 2px 8px rgba(217, 119, 6, 0.15)' : '0 1px 3px rgba(0,0,0,0.03)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <div>
              <div style={{ fontSize: isMobile ? '0.60rem' : '0.68rem', fontWeight: 700, textTransform: 'uppercase', color: stats.pending_approvals > 0 ? '#b45309' : '#64748b', letterSpacing: '0.04em' }}>
                Pending Approvals
              </div>
              <div style={{ fontSize: isMobile ? '1.20rem' : '1.45rem', fontWeight: 800, color: stats.pending_approvals > 0 ? '#d97706' : '#0f172a', marginTop: '1px', lineHeight: '1.2' }}>
                {stats.pending_approvals}
              </div>
            </div>
            <div 
              style={{
                width: isMobile ? '26px' : '32px',
                height: isMobile ? '26px' : '32px',
                borderRadius: '8px',
                background: stats.pending_approvals > 0 ? '#fffbeb' : '#f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Clock size={isMobile ? 14 : 17} color={stats.pending_approvals > 0 ? '#d97706' : '#64748b'} />
            </div>
          </div>

          {/* Card 2: Approved Beta Testers */}
          <div 
            onClick={() => setActiveTab('approved')}
            title="Click to view approved testers"
            style={{
              background: '#ffffff',
              border: activeTab === 'approved' ? '2px solid #059669' : '1.5px solid #e2e8f0',
              borderRadius: '10px',
              padding: isMobile ? '7px 10px' : '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: activeTab === 'approved' ? '0 2px 8px rgba(5, 150, 105, 0.15)' : '0 1px 3px rgba(0,0,0,0.03)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <div>
              <div style={{ fontSize: isMobile ? '0.60rem' : '0.68rem', fontWeight: 700, textTransform: 'uppercase', color: '#047857', letterSpacing: '0.04em' }}>
                Approved Testers
              </div>
              <div style={{ fontSize: isMobile ? '1.20rem' : '1.45rem', fontWeight: 800, color: '#059669', marginTop: '1px', lineHeight: '1.2' }}>
                {stats.approved_users}
              </div>
            </div>
            <div 
              style={{
                width: isMobile ? '26px' : '32px',
                height: isMobile ? '26px' : '32px',
                borderRadius: '8px',
                background: '#ecfdf5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <UserCheck size={isMobile ? 14 : 17} color="#059669" />
            </div>
          </div>

          {/* Card 3: Total Accounts */}
          <div 
            onClick={() => setActiveTab('all')}
            title="Click to view all accounts"
            style={{
              background: '#ffffff',
              border: activeTab === 'all' ? '2px solid #4f46e5' : '1.5px solid #e2e8f0',
              borderRadius: '10px',
              padding: isMobile ? '7px 10px' : '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: activeTab === 'all' ? '0 2px 8px rgba(79, 70, 229, 0.15)' : '0 1px 3px rgba(0,0,0,0.03)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <div>
              <div style={{ fontSize: isMobile ? '0.60rem' : '0.68rem', fontWeight: 700, textTransform: 'uppercase', color: '#4338ca', letterSpacing: '0.04em' }}>
                Total Accounts
              </div>
              <div style={{ fontSize: isMobile ? '1.20rem' : '1.45rem', fontWeight: 800, color: '#4f46e5', marginTop: '1px', lineHeight: '1.2' }}>
                {stats.total_users}
              </div>
            </div>
            <div 
              style={{
                width: isMobile ? '26px' : '32px',
                height: isMobile ? '26px' : '32px',
                borderRadius: '8px',
                background: '#eef2ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Users size={isMobile ? 14 : 17} color="#4f46e5" />
            </div>
          </div>

          {/* Card 4: Community Feedback (Wall of Love trigger) */}
          <div 
            onClick={() => setActiveTab('wall_of_love')}
            title="Click to open Wall of Love & view community reviews"
            style={{
              background: activeTab === 'wall_of_love' ? '#fdf2f8' : '#ffffff',
              border: activeTab === 'wall_of_love' ? '2px solid #db2777' : '1.5px solid #e2e8f0',
              borderRadius: '10px',
              padding: isMobile ? '7px 10px' : '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: activeTab === 'wall_of_love' ? '0 2px 8px rgba(219, 39, 119, 0.2)' : '0 1px 3px rgba(0,0,0,0.03)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <div>
              <div style={{ fontSize: isMobile ? '0.60rem' : '0.68rem', fontWeight: 700, textTransform: 'uppercase', color: '#be185d', letterSpacing: '0.04em' }}>
                Community Reviews
              </div>
              <div style={{ fontSize: isMobile ? '1.05rem' : '1.15rem', fontWeight: 800, color: '#0f172a', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                <span>{avgRatingValue}</span>
                <Star size={isMobile ? 13 : 15} fill="#f59e0b" color="#f59e0b" />
                <span style={{ fontSize: isMobile ? '0.68rem' : '0.74rem', fontWeight: 600, color: '#64748b' }}>
                  ({totalReviewsCount})
                </span>
              </div>
            </div>
            <div 
              style={{
                width: isMobile ? '26px' : '32px',
                height: isMobile ? '26px' : '32px',
                borderRadius: '8px',
                background: '#fdf2f8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <MessageSquare size={isMobile ? 14 : 17} color="#db2777" />
            </div>
          </div>
        </div>

        {/* Filter Controls Bar (Light tabs and search) */}
        <div 
          style={{
            padding: isMobile ? '8px 10px' : '12px 24px',
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: isMobile ? '8px' : '12px',
            flexWrap: 'wrap',
            flexShrink: 0
          }}
        >
          {/* Tabs Container - Scrollable horizontally on small mobile viewports */}
          <div 
            style={{ 
              display: 'flex', 
              gap: isMobile ? '2px' : '4px', 
              background: '#f1f5f9', 
              padding: '3px', 
              borderRadius: '9px',
              border: '1px solid #e2e8f0',
              overflowX: 'auto',
              maxWidth: '100%',
              WebkitOverflowScrolling: 'touch',
              scrollbarWidth: 'none',
              flexShrink: 0
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              style={{
                padding: isMobile ? '5px 8px' : '6px 12px',
                borderRadius: '7px',
                border: 'none',
                fontSize: isMobile ? '0.72rem' : '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: activeTab === 'pending' ? '#ffffff' : 'transparent',
                color: activeTab === 'pending' ? '#0f172a' : '#64748b',
                boxShadow: activeTab === 'pending' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              <span>Pending Approvals</span>
              {stats.pending_approvals > 0 && (
                <span 
                  style={{
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.62rem',
                    fontWeight: 800,
                    padding: '1px 5px',
                    borderRadius: '999px'
                  }}
                >
                  {stats.pending_approvals}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('approved')}
              style={{
                padding: isMobile ? '5px 8px' : '6px 12px',
                borderRadius: '7px',
                border: 'none',
                fontSize: isMobile ? '0.72rem' : '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: activeTab === 'approved' ? '#ffffff' : 'transparent',
                color: activeTab === 'approved' ? '#0f172a' : '#64748b',
                boxShadow: activeTab === 'approved' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              <span>Approved Testers</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('all')}
              style={{
                padding: isMobile ? '5px 8px' : '6px 12px',
                borderRadius: '7px',
                border: 'none',
                fontSize: isMobile ? '0.72rem' : '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: activeTab === 'all' ? '#ffffff' : 'transparent',
                color: activeTab === 'all' ? '#0f172a' : '#64748b',
                boxShadow: activeTab === 'all' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              <span>All Accounts</span>
            </button>

            {/* TAB 4: 💖 Wall of Love (Community Reviews) */}
            <button
              type="button"
              onClick={() => setActiveTab('wall_of_love')}
              style={{
                padding: isMobile ? '5px 8px' : '6px 12px',
                borderRadius: '7px',
                border: 'none',
                fontSize: isMobile ? '0.72rem' : '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: activeTab === 'wall_of_love' ? '#ffffff' : 'transparent',
                color: activeTab === 'wall_of_love' ? '#db2777' : '#64748b',
                boxShadow: activeTab === 'wall_of_love' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              <span>💖 Wall of Love</span>
              {totalReviewsCount > 0 && (
                <span 
                  style={{
                    background: '#db2777',
                    color: '#ffffff',
                    fontSize: '0.62rem',
                    fontWeight: 800,
                    padding: '1px 5px',
                    borderRadius: '999px'
                  }}
                >
                  {totalReviewsCount}
                </span>
              )}
            </button>
          </div>

          {/* Search bar */}
          <div style={{ position: 'relative', minWidth: isMobile ? '100%' : '200px', flex: '1', maxWidth: isMobile ? '100%' : '320px' }}>
            <Search 
              size={13} 
              color="#94a3b8" 
              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} 
            />
            <input
              type="text"
              placeholder={activeTab === 'wall_of_love' ? 'Search reviews or users...' : 'Search candidate name or email...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: isMobile ? '6px 10px 6px 28px' : '7px 12px 7px 30px',
                background: '#ffffff',
                border: '1.5px solid #cbd5e1',
                borderRadius: '8px',
                color: '#0f172a',
                fontSize: isMobile ? '0.74rem' : '0.78rem',
                outline: 'none',
                boxSizing: 'border-box',
                transition: 'border-color 0.15s ease'
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = activeTab === 'wall_of_love' ? '#db2777' : '#059669'; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = '#cbd5e1'; }}
            />
          </div>
        </div>

        {/* Action Message Feedback Banner */}
        {actionMessage && (
          <div 
            style={{
              padding: '9px 24px',
              background: '#ecfdf5',
              borderBottom: '1px solid #a7f3d0',
              color: '#047857',
              fontSize: '0.80rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <span>{actionMessage}</span>
            <button 
              type="button" 
              onClick={() => setActionMessage('')} 
              style={{ background: 'none', border: 'none', color: '#047857', cursor: 'pointer', padding: 0 }}
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Main Content Area: Wall of Love or Candidate Accounts List */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          padding: isMobile ? '10px 12px' : '16px 24px',
          background: '#f8fafc'
        }}>
          {activeTab === 'wall_of_love' ? (
            /* =========================================================================
               TAB VIEW: 💖 WALL OF LOVE & CANDIDATE FEEDBACKS SHOWCASE
               ========================================================================= */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Wall of Love Hero Summary Card */}
              <div 
                style={{
                  background: 'linear-gradient(135deg, rgba(236, 72, 153, 0.06) 0%, rgba(99, 102, 241, 0.06) 100%)',
                  border: '1.5px solid rgba(236, 72, 153, 0.2)',
                  borderRadius: '14px',
                  padding: isMobile ? '12px 14px' : '18px 20px',
                  display: 'flex',
                  alignItems: isMobile ? 'flex-start' : 'center',
                  justifyContent: 'space-between',
                  flexDirection: isMobile ? 'column' : 'row',
                  gap: isMobile ? '12px' : '16px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '10px' : '16px', flexWrap: 'wrap' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: isMobile ? '1.9rem' : '2.5rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                      {avgRatingValue}
                    </div>
                    <div style={{ display: 'flex', gap: '2px', color: '#f59e0b', margin: '4px 0' }}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star key={s} size={isMobile ? 13 : 15} fill={s <= Math.round(avgRatingValue) ? '#f59e0b' : 'transparent'} color="#f59e0b" />
                      ))}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 600 }}>
                      out of 5 stars
                    </div>
                  </div>

                  {!isMobile && <div style={{ height: '48px', width: '1px', background: '#cbd5e1' }} />}

                  <div>
                    <div style={{ fontSize: isMobile ? '0.86rem' : '0.94rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Award size={isMobile ? 15 : 17} color="#db2777" />
                      <span>Verified Beta Tester Satisfaction</span>
                    </div>
                    <div style={{ fontSize: isMobile ? '0.70rem' : '0.76rem', color: '#64748b', marginTop: '2px' }}>
                      Curated candidate reviews &amp; ratings for JAI's Autonomous Job Agent.
                    </div>
                  </div>
                </div>

                {/* Rating Distribution Breakdown */}
                <div style={{ width: isMobile ? '100%' : 'auto', minWidth: isMobile ? '100%' : '190px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {[5, 4, 3, 2, 1].map((stars) => {
                    const count = ratingBreakdown[stars] || 0;
                    const pct = totalReviewsCount > 0 ? Math.round((count / totalReviewsCount) * 100) : 0;
                    return (
                      <div key={stars} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.70rem', color: '#64748b' }}>
                        <span style={{ width: '24px', fontWeight: 600 }}>{stars} ★</span>
                        <div style={{ flex: 1, height: '6px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: '#f59e0b', borderRadius: '999px' }} />
                        </div>
                        <span style={{ width: '22px', textAlign: 'right', fontWeight: 700, color: '#334155' }}>{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Feedbacks Stream / List */}
              {loading && filteredFeedbacks.length === 0 ? (
                <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={24} className="animate-spin text-pink-600" style={{ margin: '0 auto 10px' }} />
                  <p style={{ margin: 0, fontSize: '0.84rem', fontWeight: 600 }}>Loading community feedbacks...</p>
                </div>
              ) : filteredFeedbacks.length === 0 ? (
                <div 
                  style={{
                    padding: '44px 20px',
                    textAlign: 'center',
                    background: '#ffffff',
                    borderRadius: '12px',
                    border: '1.5px dashed #cbd5e1'
                  }}
                >
                  <Heart size={34} color="#f472b6" style={{ margin: '0 auto 10px' }} />
                  <h3 style={{ margin: '0 0 4px', fontSize: '0.98rem', fontWeight: 700, color: '#0f172a' }}>
                    No community reviews found
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                    {searchQuery.trim()
                      ? 'No feedbacks match your search filter.'
                      : 'Candidates can submit feedback via the Feedback button in Navbar.'}
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {filteredFeedbacks.map((fb) => {
                    const isJAI = fb.user_id === 1;
                    const isDeleting = deletingFeedbackId === fb.id;

                    return (
                      <div
                        key={fb.id}
                        style={{
                          background: '#ffffff',
                          border: '1.5px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: isMobile ? '10px 12px' : '15px 18px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                          transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
                        }}
                      >
                        {/* Reviewer Header - Clean Structured Layout */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {/* Row 1: Avatar, Name, Email, Date & Action Button */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                              <div 
                                style={{
                                  width: '36px',
                                  height: '36px',
                                  borderRadius: '10px',
                                  background: isJAI
                                    ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                                    : 'linear-gradient(135deg, #ec4899 0%, #db2777 100%)',
                                  color: '#ffffff',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontWeight: 800,
                                  fontSize: '0.86rem',
                                  flexShrink: 0
                                }}
                              >
                                {(fb.user_name || 'U').charAt(0).toUpperCase()}
                              </div>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '0.90rem', fontWeight: 700, color: '#0f172a' }}>
                                    {fb.user_name}
                                  </span>
                                  {isJAI && (
                                    <span style={{ fontSize: '0.62rem', fontWeight: 800, padding: '1px 6px', borderRadius: '4px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                                      CREATOR (JAI)
                                    </span>
                                  )}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.70rem', color: '#64748b', marginTop: '2px', flexWrap: 'wrap' }}>
                                  {fb.user_email && (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                      <Mail size={11} color="#94a3b8" /> {fb.user_email}
                                    </span>
                                  )}
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <Calendar size={11} color="#94a3b8" /> {fb.created_at ? new Date(fb.created_at).toLocaleDateString() : 'Recent'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Delete Review Button (JAI Admin curation) */}
                            <button
                              type="button"
                              onClick={() => handleDeleteFeedback(fb.id, fb.user_name)}
                              disabled={isDeleting}
                              title="Delete review from Wall of Love"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '7px',
                                padding: '6px 8px',
                                color: '#94a3b8',
                                cursor: isDeleting ? 'wait' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.borderColor = '#fca5a5'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>

                          {/* Row 2: Star Rating & Technical Category Badges */}
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            paddingTop: '6px',
                            borderTop: '1px solid #f1f5f9',
                            flexWrap: 'wrap'
                          }}>
                            {/* Star Rating */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                              {[1, 2, 3, 4, 5].map((starIdx) => (
                                <Star
                                  key={starIdx}
                                  size={14}
                                  fill={starIdx <= fb.rating ? '#f59e0b' : 'transparent'}
                                  color={starIdx <= fb.rating ? '#f59e0b' : '#cbd5e1'}
                                />
                              ))}
                              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a', marginLeft: '3px' }}>
                                {fb.rating}.0
                              </span>
                            </div>

                            {/* Technical Category Badges */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                              {(fb.category || 'Auto-Pilot').split(',').map((catTag, cIdx) => (
                                <span key={cIdx} style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 8px', borderRadius: '5px', background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe' }}>
                                  {catTag.trim()}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Review Comment Quote */}
                        <div 
                          style={{
                            background: '#f8fafc',
                            borderLeft: '3px solid #db2777',
                            borderRadius: '0 8px 8px 0',
                            padding: '10px 14px',
                            fontSize: '0.84rem',
                            color: '#1e293b',
                            lineHeight: 1.5,
                            fontStyle: 'italic'
                          }}
                        >
                          "{fb.comment}"
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* =========================================================================
               TAB VIEW: CANDIDATE ACCOUNTS LIST (PENDING / APPROVED / ALL)
               ========================================================================= */
            <div>
              {loading && users.length === 0 ? (
                <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={24} className="animate-spin text-emerald-600" style={{ margin: '0 auto 10px' }} />
                  <p style={{ margin: 0, fontSize: '0.84rem', fontWeight: 600 }}>Loading candidate accounts from database...</p>
                </div>
              ) : filteredUsers.length === 0 ? (
                <div 
                  style={{
                    padding: '44px 20px',
                    textAlign: 'center',
                    background: '#ffffff',
                    borderRadius: '12px',
                    border: '1.5px dashed #cbd5e1'
                  }}
                >
                  <CheckCircle2 size={34} color="#059669" style={{ margin: '0 auto 10px' }} />
                  <h3 style={{ margin: '0 0 4px', fontSize: '0.98rem', fontWeight: 700, color: '#0f172a' }}>
                    {activeTab === 'pending'
                      ? 'All Caught Up! No Pending Approvals'
                      : 'No candidate accounts found'}
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                    {activeTab === 'pending'
                      ? 'All incoming private beta requests have been approved.'
                      : 'Try adjusting your search terms or selecting another tab.'}
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {filteredUsers.map((u) => {
                    const isProcessing = actionLoadingId === u.id;
                    const isJAI = u.id === 1;

                    return (
                      <div
                        key={u.id}
                        style={{
                          background: '#ffffff',
                          border: `1.5px solid ${!u.is_approved ? '#fde68a' : '#e2e8f0'}`,
                          borderRadius: '11px',
                          padding: isMobile ? '10px 12px' : '12px 16px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '14px',
                          flexWrap: 'wrap',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                          transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
                        }}
                      >
                        {/* Candidate Details */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '240px' }}>
                          <div 
                            style={{
                              width: '38px',
                              height: '38px',
                              borderRadius: '10px',
                              background: isJAI
                                ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                                : u.is_approved
                                ? '#ecfdf5'
                                : '#fffbeb',
                              color: isJAI ? '#ffffff' : u.is_approved ? '#047857' : '#b45309',
                              border: isJAI ? 'none' : `1px solid ${u.is_approved ? '#a7f3d0' : '#fde68a'}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '0.88rem',
                              flexShrink: 0
                            }}
                          >
                            {u.full_name ? u.full_name.slice(0, 2).toUpperCase() : 'U'}
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.94rem', fontWeight: 700, color: '#0f172a' }}>
                                {u.full_name}
                              </span>
                              {isJAI && (
                                <span style={{ fontSize: '0.64rem', fontWeight: 800, padding: '2px 7px', borderRadius: '5px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                                  CREATOR (JAI)
                                </span>
                              )}
                              {!u.is_approved && (
                                <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 8px', borderRadius: '5px', background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>
                                  ⏳ Pending Review
                                </span>
                              )}
                              {u.is_approved && !isJAI && (
                                <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 8px', borderRadius: '5px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                                  ✓ Approved by {u.approved_by || 'JAI'}
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '3px', fontSize: '0.74rem', color: '#64748b', flexWrap: 'wrap' }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Mail size={12} color="#94a3b8" /> {u.email}
                              </span>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Calendar size={12} color="#94a3b8" /> Registered: {new Date(u.created_at).toLocaleDateString()}
                              </span>
                              {u.feedback_count > 0 && (
                                <span style={{ color: '#db2777', fontWeight: 700 }}>
                                  💬 {u.feedback_count} feedback
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {/* APPROVE BUTTON (For Pending Users) */}
                          {!u.is_approved && (
                            <button
                              type="button"
                              onClick={() => handleApprove(u)}
                              disabled={isProcessing}
                              style={{
                                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                                border: 'none',
                                borderRadius: '8px',
                                padding: '7px 14px',
                                color: '#ffffff',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                cursor: isProcessing ? 'wait' : 'pointer',
                                boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <Check size={14} />
                              <span>{isProcessing ? 'Approving...' : 'Approve Access'}</span>
                            </button>
                          )}

                          {/* RESEND WELCOME EMAIL (For Approved Users) */}
                          {u.is_approved && (
                            <button
                              type="button"
                              onClick={() => handleResendEmail(u)}
                              disabled={isProcessing}
                              title="Resend welcome email with JAI signature"
                              style={{
                                background: '#f0f9ff',
                                border: '1px solid #bae6fd',
                                borderRadius: '8px',
                                padding: '6px 11px',
                                color: '#0284c7',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                cursor: isProcessing ? 'wait' : 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <Send size={12} />
                              <span className="hidden sm:inline">Resend Email</span>
                            </button>
                          )}

                          {/* REVOKE BUTTON (For Approved Non-Admin Users) */}
                          {u.is_approved && !isJAI && (
                            <button
                              type="button"
                              onClick={() => handleRevoke(u)}
                              disabled={isProcessing}
                              title="Temporarily revoke beta access"
                              style={{
                                background: '#fff1f2',
                                border: '1px solid #fecdd3',
                                borderRadius: '8px',
                                padding: '6px 11px',
                                color: '#e11d48',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: isProcessing ? 'wait' : 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <UserX size={12} />
                              <span>Revoke</span>
                            </button>
                          )}

                          {/* DELETE USER BUTTON (Only Non-Admin Users) */}
                          {!isJAI && (
                            <button
                              type="button"
                              onClick={() => handleDelete(u)}
                              disabled={isProcessing}
                              title="Permanently delete user from platform"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '8px',
                                padding: '6px 9px',
                                color: '#94a3b8',
                                cursor: isProcessing ? 'wait' : 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.borderColor = '#fca5a5'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Audit Bar */}
        <div 
          style={{
            padding: isMobile ? '8px 12px' : '12px 24px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: isMobile ? '0.66rem' : '0.74rem',
            color: '#64748b',
            flexWrap: 'wrap',
            gap: '6px',
            flexShrink: 0
          }}
        >
          <span>
            🔒 <strong>Audit Record:</strong> All approval and curation decisions are cryptographically attributed to Jayasurya (JAI).
          </span>
          <span style={{ fontWeight: 600, color: '#475569' }}>
            Autonomous Job Agent Platform Beta
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
