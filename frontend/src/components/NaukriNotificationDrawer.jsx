import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  X,
  RefreshCw,
  CheckCircle2,
  Star,
  Mail,
  Send,
  Eye,
  XCircle,
  ExternalLink,
  Sparkles,
  AlertCircle
} from 'lucide-react';

export const ACTION_NOTIFICATION_TYPES = ['RESUME_VIEWED', 'SHORTLISTED', 'NOT_SHORTLISTED', 'RECRUITER_EMAILED'];

export function resolveDefaultNotificationTab(notifications) {
  const list = Array.isArray(notifications) ? notifications : [];
  const unread = list.filter((n) => n && !n.is_read);
  if (unread.length === 0) return 'ALL';
  const hasInvite = unread.some((n) => n.notification_type === 'JOB_INVITE');
  const hasAction = unread.some((n) => ACTION_NOTIFICATION_TYPES.includes(n.notification_type));
  if (hasInvite && !hasAction) return 'INVITES';
  if (hasAction && !hasInvite) return 'ACTIONS';
  return 'ALL';
}

export default function NaukriNotificationDrawer({
  isOpen,
  onClose,
  stats,
  notifications,
  loading,
  isSyncing,
  onSync,
  onNavigateToSettings,
  onNotificationRead,
  initialTab = 'ALL',
}) {
  const [activeFilter, setActiveFilter] = useState(initialTab || 'ALL'); // 'ALL' | 'ACTIONS' | 'INVITES'

  useEffect(() => {
    if (isOpen) {
      setActiveFilter(initialTab || 'ALL');
    }
  }, [isOpen, initialTab]);
  const [hoveredId, setHoveredId] = useState(null);
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth < 640);
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close on Escape key press
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleOpenJob = (e, item) => {
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }
    const targetUrl = item.external_url || 'https://www.naukri.com/myapply/historypage?src=gnbOpportunities';
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    if (onNotificationRead) {
      onNotificationRead(item.id);
    }
  };

  if (!isOpen) return null;

  // Filter items and compute category tab counts
  const allList = notifications || [];
  const actionsCount = allList.filter((item) => ACTION_NOTIFICATION_TYPES.includes(item.notification_type)).length;
  const invitesCount = allList.filter((item) => item.notification_type === 'JOB_INVITE').length;

  const filteredNotifications = allList.filter((item) => {
    if (activeFilter === 'INVITES') {
      return item.notification_type === 'JOB_INVITE';
    }
    if (activeFilter === 'ACTIONS') {
      return ACTION_NOTIFICATION_TYPES.includes(item.notification_type);
    }
    return true; // 'ALL'
  });

  // Render badge helper for the 5 uniform badge types
  const renderBadge = (type) => {
    switch (type) {
      case 'SHORTLISTED':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: 700,
            background: '#fffbeb',
            color: '#b45309',
            border: '1px solid #fde68a'
          }}>
            <Star size={12} fill="#f59e0b" color="#f59e0b" />
            Shortlisted
          </span>
        );
      case 'JOB_INVITE':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: 700,
            background: '#f5f3ff',
            color: '#6d28d9',
            border: '1px solid #ddd6fe'
          }}>
            <Mail size={12} color="#8b5cf6" />
            Job Invite
          </span>
        );
      case 'RECRUITER_EMAILED':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: 700,
            background: '#eff6ff',
            color: '#1d4ed8',
            border: '1px solid #bfdbfe'
          }}>
            <Send size={12} color="#3b82f6" />
            Recruiter Emailed
          </span>
        );
      case 'NOT_SHORTLISTED':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: 700,
            background: '#f3f4f6',
            color: '#4b5563',
            border: '1px solid #e5e7eb'
          }}>
            <XCircle size={12} color="#9ca3af" />
            Not Shortlisted
          </span>
        );
      case 'RESUME_VIEWED':
      default:
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: 700,
            background: '#ecfdf5',
            color: '#047857',
            border: '1px solid #a7f3d0'
          }}>
            <Eye size={12} color="#10b981" />
            Viewed
          </span>
        );
    }
  };

  return createPortal(
    <div
      className="naukri-drawer-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        height: isMobile ? '100dvh' : '100vh',
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        justifyContent: 'flex-end',
        overflow: 'hidden',
        animation: 'fadeIn 0.2s ease-out'
      }}
    >
      <div
        className="naukri-drawer-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: isMobile ? '100%' : '460px',
          maxWidth: '100%',
          height: '100%',
          backgroundColor: '#ffffff',
          boxShadow: '-8px 0 32px rgba(0, 0, 0, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
          overflow: 'hidden',
          animation: 'slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#059669'
            }}>
              <Bell size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#0f172a' }}>
                Naukri Recruiter Actions
              </h3>
              <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748b' }}>
                Real-time portal updates & recruiter outreach
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: 'none',
              padding: '6px',
              borderRadius: '8px',
              cursor: 'pointer',
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f1f5f9'; e.currentTarget.style.color = '#0f172a'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = '#64748b'; }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Top KPI Metrics Bar (Image 5 style) */}
        <div style={{
          padding: '14px 20px',
          backgroundColor: '#f8fafc',
          borderBottom: '1px solid #e2e8f0'
        }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '8px',
            marginBottom: '10px'
          }}>
            {/* Total Applies */}
            <div style={{
              background: '#ffffff',
              padding: '8px 10px',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Total Applies
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                {stats?.total_applies ?? 0}
              </div>
            </div>

            {/* Updates */}
            <div style={{
              background: '#ffffff',
              padding: '8px 10px',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Updates
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669', marginTop: '2px' }}>
                {stats?.application_updates ?? 0}
              </div>
            </div>

            {/* Recruiter Actions */}
            <div style={{
              background: '#ffffff',
              padding: '8px 10px',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Actions
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#6366f1', marginTop: '2px' }}>
                {stats?.recruiter_actions ?? 0}
              </div>
            </div>
          </div>

          {/* Sync Button */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
              Auto-tracked from Naukri history
            </span>
            <button
              onClick={onSync}
              disabled={isSyncing}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 600,
                background: isSyncing ? '#94a3b8' : 'var(--primary)',
                color: '#ffffff',
                border: 'none',
                cursor: isSyncing ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease',
                boxShadow: '0 2px 6px rgba(16, 185, 129, 0.25)'
              }}
            >
              <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
              <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '10px 20px',
          borderBottom: '1px solid #f1f5f9',
          backgroundColor: '#ffffff'
        }}>
          {[
            { id: 'ALL', label: 'All Updates', count: allList.length },
            { id: 'ACTIONS', label: 'Recruiter Actions', count: actionsCount },
            { id: 'INVITES', label: 'Job Invites', count: invitesCount },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 12px',
                borderRadius: '6px',
                fontSize: '0.76rem',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                background: activeFilter === tab.id ? '#ecfdf5' : 'transparent',
                color: activeFilter === tab.id ? '#047857' : '#64748b',
                transition: 'all 0.15s ease'
              }}
            >
              <span>{tab.label}</span>
              <span style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: '9999px',
                background: activeFilter === tab.id ? '#d1fae5' : '#f1f5f9',
                color: activeFilter === tab.id ? '#065f46' : '#64748b',
              }}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Notification List Scroll Area */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}>
          {loading ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '240px',
              gap: '12px',
              color: '#64748b'
            }}>
              <RefreshCw size={24} className="animate-spin text-emerald-600" />
              <span style={{ fontSize: '0.82rem' }}>Loading recruiter updates...</span>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '260px',
              textAlign: 'center',
              padding: '20px',
              color: '#64748b'
            }}>
              <div style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                background: '#f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '12px'
              }}>
                <Sparkles size={22} color="#94a3b8" />
              </div>
              <div style={{ fontSize: '0.90rem', fontWeight: 600, color: '#334155' }}>
                No notifications in this view
              </div>
              <p style={{ fontSize: '0.76rem', color: '#94a3b8', maxWidth: '280px', marginTop: '4px' }}>
                Click 'Sync Now' above to pull the latest recruiter activity from your connected Naukri account.
              </p>
            </div>
          ) : (
            filteredNotifications.map((item) => (
              <div
                key={item.id}
                onClick={(e) => handleOpenJob(e, item)}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenJob(e, item);
                  }
                }}
                style={{
                  background: item.is_read ? '#ffffff' : '#f0fdf4',
                  border: hoveredId === item.id
                    ? '1px solid #3b82f6'
                    : (item.is_read ? '1px solid #e2e8f0' : '1px solid #86efac'),
                  borderRadius: '12px',
                  padding: '12px 14px',
                  boxShadow: hoveredId === item.id ? '0 4px 14px rgba(0, 0, 0, 0.08)' : '0 1px 3px rgba(0, 0, 0, 0.03)',
                  transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
                  position: 'relative',
                  cursor: 'pointer',
                  transform: hoveredId === item.id ? 'translateY(-1px)' : 'none',
                }}
              >
                {/* Top Row: Badge & Time */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '6px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {renderBadge(item.notification_type)}
                    {!item.is_read && (
                      <span
                        title="Unread"
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: '#10b981',
                          display: 'inline-block'
                        }}
                      />
                    )}
                  </div>
                  <span style={{ fontSize: '0.70rem', color: '#94a3b8', fontWeight: 500 }}>
                    {item.activity_time || 'recently'}
                  </span>
                </div>

                {/* Company & Role */}
                <div style={{
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.3
                }}>
                  {item.company_name}
                </div>
                {item.job_title && (
                  <div style={{
                    fontSize: '0.78rem',
                    color: '#475569',
                    fontWeight: 500,
                    marginTop: '2px'
                  }}>
                    {item.job_title}
                  </div>
                )}

                {/* Message Body */}
                <div style={{
                  fontSize: '0.76rem',
                  color: '#64748b',
                  marginTop: '6px',
                  lineHeight: 1.4,
                  backgroundColor: item.is_read ? '#f8fafc' : '#ffffff',
                  padding: '7px 9px',
                  borderRadius: '7px',
                  border: '1px solid #f1f5f9'
                }}>
                  {item.message_text}
                </div>

                {/* Bottom Row: Direct Link to Naukri */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: '8px',
                  paddingTop: '7px',
                  borderTop: '1px dashed #e2e8f0'
                }}>
                  <span style={{
                    fontSize: isMobile ? '0.78rem' : '0.69rem',
                    color: isMobile ? '#1e293b' : '#94a3b8',
                    fontWeight: isMobile ? 600 : 400,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}>
                    <span>Tap to view on Naukri</span>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => handleOpenJob(e, item)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 9px',
                      borderRadius: '6px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      background: hoveredId === item.id ? '#2563eb' : '#eff6ff',
                      color: hoveredId === item.id ? '#ffffff' : '#1d4ed8',
                      border: hoveredId === item.id ? '1px solid #2563eb' : '1px solid #bfdbfe',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>View on Naukri</span>
                    <ExternalLink size={11} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 20px',
          borderTop: '1px solid #f1f5f9',
          backgroundColor: '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.72rem',
          color: '#94a3b8'
        }}>
          <span>Naukri Status Tracker • Real-time</span>
          <button
            onClick={() => {
              onClose();
              if (onNavigateToSettings) onNavigateToSettings();
            }}
            style={{
              background: 'none',
              border: 'none',
              color: '#059669',
              fontWeight: 600,
              cursor: 'pointer',
              padding: 0
            }}
          >
            Manage Naukri Connection →
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
