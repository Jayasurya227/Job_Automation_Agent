import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Bot, 
  Layers, 
  Settings, 
  RefreshCw, 
  LogOut, 
  UserCheck,
  Bell,
  TrendingUp,
  Menu,
  X,
  Home,
  Sparkles,
  Clock,
  History,
  MessageSquare,
  Star,
  ShieldCheck
} from 'lucide-react';

export default function Navbar({ 
  activeTab, 
  setActiveTab, 
  backendStatus, 
  onRefresh, 
  loading,
  user,
  onLogout,
  onOpenNotifications,
  onOpenMarketRadar,
  onOpenApplicationHistory,
  onOpenFeedback,
  onOpenAdminPortal,
  pendingApprovalsCount = 0,
  activeSettingsSubTab,
  naukriStats,
  autopilotProps
}) {
  const userDisplayName = user?.full_name || user?.fullName || (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Rayavaram Jayasurya');
  const userInitials = userDisplayName && userDisplayName !== 'User'
    ? userDisplayName.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
    : 'RJ';

  const unreadCount = naukriStats?.unread_count ?? 0;
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  // Smooth graceful drawer navigation with tactile tap and slide-out
  const handleNavClick = (actionCallback) => {
    if (isClosing) return;
    setIsClosing(true);
    // Smoothly fire action after 70ms so user gets the tactile tap feedback
    setTimeout(() => {
      if (typeof actionCallback === 'function') {
        actionCallback();
      }
    }, 70);
    // Unmount drawer cleanly after 200ms slide-out animation completes
    setTimeout(() => {
      setIsDrawerOpen(false);
      setIsClosing(false);
    }, 200);
  };

  const handleCloseDrawer = () => {
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => {
      setIsDrawerOpen(false);
      setIsClosing(false);
    }, 200);
  };

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen]);

  return (
    <header className="navbar-header">
      <div className="navbar-container" style={{
        maxWidth: '1440px',
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        boxSizing: 'border-box',
        width: '100%',
      }}>
        {/* Brand & System Status */}
        <div className="navbar-brand-row">
          {/* Mobile Hamburger Menu Toggle Button */}
          <button
            id="navbar-hamburger-btn"
            className="navbar-hamburger-btn"
            onClick={() => setIsDrawerOpen(true)}
            aria-label="Open Navigation Menu"
            title="Open Menu"
          >
            <Menu size={20} />
          </button>

          <div className="navbar-brand-center" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="navbar-brand-icon" style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #6366f1 0%, #06b6d4 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(99, 102, 241, 0.4)',
              flexShrink: 0
            }}>
              <Bot size={22} color="#ffffff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="navbar-brand-title" style={{
                  fontSize: '1.05rem',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  background: 'linear-gradient(90deg, #14281b 0%, #27422f 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}>
                  Autonomous Job Agent
                </span>
                <div 
                  className={`badge navbar-system-status-badge ${backendStatus === 'online' ? 'badge-emerald' : 'badge-rose'}`}
                  style={{ fontSize: '0.68rem', padding: '2px 7px' }}
                  title={backendStatus === 'online' ? 'AI Agent Active & Connected' : 'Connecting to System...'}
                >
                  <span className={backendStatus === 'online' ? 'pulse-dot' : ''} style={{
                    width: '6px',
                    height: '6px',
                    backgroundColor: backendStatus === 'online' ? '#10b981' : '#f43f5e'
                  }} />
                  {backendStatus === 'online' ? 'Online' : 'Offline'}
                </div>
              </div>
              <div className="navbar-brand-subtitle" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                AI Career Command Center • 100% Autonomous Pipeline
              </div>
            </div>
          </div>

          {/* Mobile Bell Icon - Right side in 1-row mobile header */}
          <button
            id="navbar-bell-btn-mobile"
            className="navbar-bell-btn navbar-bell-btn-mobile"
            onClick={onOpenNotifications}
            title="Naukri Recruiter Actions & Updates"
            aria-label="Notifications"
          >
            <Bell size={22} color="#000000" />
            {unreadCount > 0 && (
              <span className="navbar-bell-badge">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>

        {/* Tab Controls, User Session & Refresh */}
        <div className="navbar-actions-row">
          {/* Desktop Feature 2: Hiring Trends Button */}
          <button
            id="navbar-market-radar-btn"
            className="navbar-radar-btn navbar-radar-btn-desktop"
            onClick={onOpenMarketRadar}
            title="Hiring Trends & In-Demand Skills"
            style={{
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '10px',
              fontSize: '0.82rem',
              fontWeight: 600,
              background: 'rgba(236, 253, 245, 0.90)',
              color: '#047857',
              border: '1.5px solid rgba(167, 243, 208, 0.85)',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              boxShadow: '0 2px 5px rgba(5, 150, 105, 0.08)'
            }}
          >
            <TrendingUp size={15} color="#059669" />
            <span>Hiring Trends</span>
          </button>

          {/* Desktop Feedback Button */}
          {onOpenFeedback && (
            <button
              id="navbar-feedback-btn"
              className="navbar-desktop-action-btn"
              onClick={onOpenFeedback}
              title="Share Your Feedback with JAI"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontWeight: 600,
                background: 'rgba(238, 242, 255, 0.95)',
                color: '#4f46e5',
                border: '1.5px solid rgba(99, 102, 241, 0.65)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                boxShadow: '0 2px 6px rgba(79, 70, 229, 0.12)'
              }}
            >
              <MessageSquare size={14} color="#4f46e5" style={{ flexShrink: 0 }} />
              <span>Feedback</span>
            </button>
          )}

          {/* JAI's 🛡️ Admin Portal Button (Strictly for User ID 1 / Admin) */}
          {(user?.id === 1 || user?.role === 'admin') && onOpenAdminPortal && (
            <button
              id="navbar-admin-btn"
              className="navbar-desktop-action-btn"
              onClick={onOpenAdminPortal}
              title="JAI's Admin Portal: User Approvals & Wall of Love"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontWeight: 600,
                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.14) 0%, rgba(239, 68, 68, 0.10) 100%)',
                color: '#b45309',
                border: '1.5px solid rgba(245, 158, 11, 0.45)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                boxShadow: '0 2px 5px rgba(245, 158, 11, 0.10)',
                position: 'relative'
              }}
            >
              <ShieldCheck size={13} strokeWidth={1.75} color="#d97706" style={{ flexShrink: 0 }} />
              <span>Admin Portal</span>
              {pendingApprovalsCount > 0 && (
                <span 
                  style={{
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: '999px',
                    marginLeft: '2px',
                    boxShadow: '0 0 8px rgba(239, 68, 68, 0.6)'
                  }}
                >
                  {pendingApprovalsCount}
                </span>
              )}
            </button>
          )}

          {/* Desktop Bell Icon - Left side of Pipeline button */}
          <button
            id="navbar-bell-btn-desktop"
            className="navbar-bell-btn navbar-bell-btn-desktop"
            onClick={onOpenNotifications}
            title="Naukri Recruiter Actions & Updates"
            aria-label="Notifications"
          >
            <Bell size={17} color="#000000" />
            {unreadCount > 0 && (
              <span className="navbar-bell-badge">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <div className="navbar-tabs-group" style={{
            display: 'flex',
            alignItems: 'center',
            background: 'rgba(255, 255, 255, 0.70)',
            padding: '4px',
            borderRadius: '12px',
            border: '1.5px solid rgba(255, 255, 255, 0.95)',
            boxShadow: '0 2px 6px rgba(15, 40, 20, 0.04)',
          }}>
            <button
              id="tab-btn-pipeline"
              className="navbar-tab-btn"
              onClick={() => setActiveTab('pipeline')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: 600,
                background: activeTab === 'pipeline' ? 'var(--primary)' : 'transparent',
                color: activeTab === 'pipeline' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.2s ease',
              }}
            >
              <Layers size={16} />
              <span>Pipeline</span>
            </button>

            <button
              id="tab-btn-settings"
              className="navbar-tab-btn"
              onClick={() => setActiveTab('settings')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: 600,
                background: activeTab === 'settings' ? 'var(--primary)' : 'transparent',
                color: activeTab === 'settings' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.2s ease',
              }}
            >
              <Settings size={16} />
              <span>Settings</span>
            </button>
          </div>

          <button
            id="refresh-btn"
            className="btn btn-secondary btn-sm"
            onClick={onRefresh}
            disabled={loading}
            title="Refresh data"
            style={{ padding: '8px', flexShrink: 0 }}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>

          {/* User Session Badge & Logout */}
          {user && (
            <div className="navbar-user-badge" id="navbar-user-profile-badge">
              <div className="navbar-user-avatar">
                {userInitials.toUpperCase()}
              </div>
              <span className="navbar-user-name" title={userDisplayName}>
                {userDisplayName}
              </span>
              {onLogout && (
                <button
                  id="navbar-logout-btn"
                  className="navbar-logout-btn"
                  onClick={onLogout}
                  title="Sign out / Switch user"
                  aria-label="Sign out"
                >
                  <LogOut size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Side Drawer Menu (Portal to document.body to break out of navbar backdrop-filter) */}
      {isDrawerOpen && typeof document !== 'undefined' && createPortal(
        <>
          <div 
            className={`mobile-drawer-overlay ${isClosing ? 'is-closing' : ''}`}
            onClick={handleCloseDrawer}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100vw',
              height: '100vh',
              background: 'rgba(15, 23, 42, 0.60)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              zIndex: 99998,
            }}
          />
          <div
            className={`mobile-drawer-panel ${isClosing ? 'is-closing' : ''}`}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              bottom: 0,
              width: '305px',
              maxWidth: '86vw',
              height: '100vh',
              background: '#ffffff',
              zIndex: 99999,
              boxShadow: '6px 0 28px rgba(15, 23, 42, 0.20)',
              display: 'flex',
              flexDirection: 'column',
              padding: '18px 16px',
              boxSizing: 'border-box',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch'
            }}
          >
            {/* Drawer Header (Like Reference Image 3) */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '16px',
              borderBottom: '1px solid #e2e8f0',
              paddingBottom: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '9px',
                  background: 'linear-gradient(135deg, #6366f1 0%, #06b6d4 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 8px rgba(99, 102, 241, 0.3)'
                }}>
                  <Bot size={18} color="#ffffff" />
                </div>
                <span style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a', letterSpacing: '-0.01em' }}>
                  Menu
                </span>
              </div>
              
              <div style={{ display: 'flex', alignItems: 'center', gap: '22px' }}>
                {onLogout && (
                  <button
                    className="drawer-nav-btn"
                    onClick={() => handleNavClick(onLogout)}
                    title="Sign Out"
                    aria-label="Sign Out"
                    style={{
                      background: '#fee2e2',
                      border: '1px solid #fecaca',
                      borderRadius: '8px',
                      width: '32px',
                      height: '32px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: '#dc2626',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <LogOut size={16} />
                  </button>
                )}
                <button
                  className="drawer-nav-btn"
                  onClick={handleCloseDrawer}
                  style={{
                    background: '#f1f5f9',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    width: '32px',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#64748b'
                  }}
                  aria-label="Close menu"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Candidate Profile Card */}
            {user && (
              <div style={{
                background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                borderRadius: '12px',
                padding: '12px 14px',
                marginBottom: '18px',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                boxShadow: '0 2px 5px rgba(0,0,0,0.02)'
              }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '11px',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 3px 10px rgba(16, 185, 129, 0.35)',
                  flexShrink: 0
                }}>
                  {userInitials}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {userDisplayName}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user.email || 'Candidate'}
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
                    <span style={{ fontSize: '0.66rem', fontWeight: 600, color: '#047857' }}>Active Candidate</span>
                  </div>
                </div>
              </div>
            )}

            {/* Navigation Sections (Grouped like Reference Image 3) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
              
              {/* GROUP 1: Workspaces */}
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', marginBottom: '6px', paddingLeft: '4px' }}>
                  Workspace Navigation
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <button
                    className="drawer-nav-btn"
                    onClick={() => handleNavClick(() => setActiveTab('pipeline'))}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '11px 12px',
                      borderRadius: '10px',
                      border: 'none',
                      background: activeTab === 'pipeline' ? '#f0fdf4' : 'transparent',
                      color: activeTab === 'pipeline' ? '#15803d' : '#334155',
                      fontWeight: activeTab === 'pipeline' ? 700 : 500,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Layers size={18} color={activeTab === 'pipeline' ? '#15803d' : '#64748b'} />
                      <span>Job Pipeline</span>
                    </div>
                    {activeTab === 'pipeline' && (
                      <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: '6px', background: '#dcfce7', color: '#166534' }}>
                        Active
                      </span>
                    )}
                  </button>

                  <button
                    className="drawer-nav-btn"
                    onClick={() => handleNavClick(() => setActiveTab('settings'))}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '11px 12px',
                      borderRadius: '10px',
                      border: 'none',
                      background: (activeTab === 'settings' && activeSettingsSubTab !== 'history') ? '#f0fdf4' : 'transparent',
                      color: (activeTab === 'settings' && activeSettingsSubTab !== 'history') ? '#15803d' : '#334155',
                      fontWeight: (activeTab === 'settings' && activeSettingsSubTab !== 'history') ? 700 : 500,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Settings size={18} color={(activeTab === 'settings' && activeSettingsSubTab !== 'history') ? '#15803d' : '#64748b'} />
                      <span>Settings & Portals</span>
                    </div>
                    {(activeTab === 'settings' && activeSettingsSubTab !== 'history') && (
                      <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: '6px', background: '#dcfce7', color: '#166534' }}>
                        Active
                      </span>
                    )}
                  </button>

                  <button
                    className="drawer-nav-btn"
                    onClick={() => handleNavClick(() => {
                      if (typeof onOpenApplicationHistory === 'function') {
                        onOpenApplicationHistory();
                      } else {
                        setActiveTab('settings');
                      }
                    })}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '11px 12px',
                      borderRadius: '10px',
                      border: 'none',
                      background: (activeTab === 'settings' && activeSettingsSubTab === 'history') ? '#f0fdf4' : 'transparent',
                      color: (activeTab === 'settings' && activeSettingsSubTab === 'history') ? '#15803d' : '#334155',
                      fontWeight: (activeTab === 'settings' && activeSettingsSubTab === 'history') ? 700 : 500,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <History size={18} color={(activeTab === 'settings' && activeSettingsSubTab === 'history') ? '#15803d' : '#000000'} />
                      <span>Application History</span>
                    </div>
                    {(activeTab === 'settings' && activeSettingsSubTab === 'history') && (
                      <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: '6px', background: '#dcfce7', color: '#166534' }}>
                        Active
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* GROUP 2: Hiring Trends & Intelligence */}
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', marginBottom: '6px', paddingLeft: '4px' }}>
                  Hiring Trends & Insights
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <button
                    className="drawer-nav-btn"
                    onClick={() => handleNavClick(onOpenMarketRadar)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '11px 12px',
                      borderRadius: '10px',
                      border: '1px solid #d1fae5',
                      background: 'rgba(236, 253, 245, 0.70)',
                      color: '#065f46',
                      fontWeight: 650,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <TrendingUp size={18} color="#059669" />
                      <span>Hiring Trends</span>
                    </div>
                    <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '2px 6px', borderRadius: '5px', background: '#10b981', color: '#ffffff' }}>
                      LIVE
                    </span>
                  </button>

                  {/* Mobile Feedback & Wall of Love Button */}
                  {onOpenFeedback && (
                    <button
                      className="drawer-nav-btn"
                      onClick={() => handleNavClick(onOpenFeedback)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '11px 12px',
                        borderRadius: '10px',
                        border: '1px solid #c7d2fe',
                        background: 'rgba(238, 242, 255, 0.70)',
                        color: '#4338ca',
                        fontWeight: 650,
                        fontSize: '0.88rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <MessageSquare size={16} color="#4f46e5" style={{ flexShrink: 0 }} />
                        <span>Share Feedback</span>
                      </div>
                      <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '2px 6px', borderRadius: '5px', background: '#4f46e5', color: '#ffffff' }}>
                        BETA
                      </span>
                    </button>
                  )}

                  {/* JAI's Admin Portal Mobile Drawer Button */}
                  {(user?.id === 1 || user?.role === 'admin') && onOpenAdminPortal && (
                    <button
                      className="drawer-nav-btn"
                      onClick={() => handleNavClick(onOpenAdminPortal)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '11px 12px',
                        borderRadius: '10px',
                        border: '1px solid rgba(245, 158, 11, 0.4)',
                        background: 'rgba(254, 243, 199, 0.70)',
                        color: '#92400e',
                        fontWeight: 650,
                        fontSize: '0.88rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <ShieldCheck size={15} strokeWidth={1.8} color="#d97706" style={{ flexShrink: 0 }} />
                        <span>Admin Portal &amp; Wall of Love</span>
                      </div>
                      {pendingApprovalsCount > 0 ? (
                        <span style={{ fontSize: '0.65rem', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', background: '#ef4444', color: '#ffffff' }}>
                          {pendingApprovalsCount} PENDING
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '2px 6px', borderRadius: '5px', background: '#d97706', color: '#ffffff' }}>
                          JAI
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* GROUP 3: Autonomous Auto-Pilot Scheduler */}
              {autopilotProps && (
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', marginBottom: '6px', paddingLeft: '4px' }}>
                    Auto-Pilot Scheduler (9 AM – 9 PM)
                  </div>
                  <div style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Clock size={16} color="#059669" />
                      <div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>
                          {autopilotProps.isDiscovering ? 'Searching...' : !autopilotProps.autoDiscoverEnabled ? 'Paused' : autopilotProps.isOfficeHours ? 'Active Office Hours' : 'Standby (Night)'}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                          {autopilotProps.formatCountdown ? `Next: ${autopilotProps.formatCountdown(autopilotProps.countdownSeconds)}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      className="drawer-nav-btn"
                      onClick={() => {
                        if (autopilotProps.onToggle) {
                          autopilotProps.onToggle();
                        } else {
                          const nextVal = !autopilotProps.autoDiscoverEnabled;
                          autopilotProps.setAutoDiscoverEnabled(nextVal);
                          try { localStorage.setItem('auto_discover_enabled', nextVal.toString()); } catch {}
                          if (autopilotProps.notify) {
                            autopilotProps.notify(nextVal ? '⏰ Hourly Auto-Discovery enabled' : '⏸️ Hourly Auto-Discovery paused', 'info');
                          }
                        }
                      }}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.70rem',
                        fontWeight: 700,
                        background: autopilotProps.autoDiscoverEnabled ? '#dcfce7' : '#fee2e2',
                        color: autopilotProps.autoDiscoverEnabled ? '#15803d' : '#dc2626',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {autopilotProps.autoDiscoverEnabled ? 'ON' : 'PAUSED'}
                    </button>
                  </div>
                </div>
              )}

              {/* GROUP 4: Quick System Actions */}
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', marginBottom: '6px', paddingLeft: '4px' }}>
                  System & Actions
                </div>
                <button
                  className="drawer-nav-btn"
                  onClick={() => handleNavClick(onRefresh)}
                  disabled={loading}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '11px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'transparent',
                    color: '#334155',
                    fontWeight: 500,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <RefreshCw size={17} color="#64748b" className={loading ? 'animate-spin' : ''} />
                  <span>Refresh Real-Time Data</span>
                </button>
              </div>

            </div>
          </div>
        </>,
        document.body
      )}
    </header>
  );
}
