import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Shield, 
  Loader2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Smartphone,
  ShieldCheck,
  RotateCcw,
  LogOut,
  AlertTriangle,
  X,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { api, getCurrentUserId, getAuthToken } from '../api';

export default function AccountsSettings({ notify }) {
  const [loading, setLoading] = useState(true);

  // Naukri Mobile OTP Login State (100% Direct Mobile Phone + OTP)
  const [identifier, setIdentifier] = useState('');
  const [isConnectingMobile, setIsConnectingMobile] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);

  // OTP Modal State (for Naukri verified mobile auth)
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [otpValue, setOtpValue] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState('');

  // Disconnect Confirmation Modal State
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);

  // Daily Freshness Limit Reassurance Modal State
  const [boostLimitModalOpen, setBoostLimitModalOpen] = useState(false);

  // Naukri session status
  const [refreshingNaukriSession, setRefreshingNaukriSession] = useState(false);
  const [isBoostingProfile, setIsBoostingProfile] = useState(false);
  const [isDisconnectingSession, setIsDisconnectingSession] = useState(false);
  const currentUserId = getCurrentUserId();
  const [naukriSessionInfo, setNaukriSessionInfo] = useState({
    connected: false,
    status: 'unconfigured',
    message: 'Checking persistent session...',
  });

  const loadSessions = async () => {
    try {
      setLoading(true);
      const naukriData = await api.getNaukriSessionStatus().catch(() => null);
      if (naukriData) setNaukriSessionInfo(naukriData);
    } catch (err) {
      if (notify) notify('Failed to load portal session status: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const checkNaukriStatus = async (showToast = false) => {
    try {
      setRefreshingNaukriSession(true);
      const res = await api.getNaukriSessionStatus();
      setNaukriSessionInfo(res);
      if (showToast && notify) {
        if (res.connected) {
          notify('Naukri session is active and verified!', 'success');
        } else {
          notify('No active Naukri persistent session detected yet.', 'warning');
        }
      }
    } catch (err) {
      if (showToast && notify) notify('Error checking Naukri session: ' + err.message, 'error');
    } finally {
      setRefreshingNaukriSession(false);
    }
  };

  const handleBoostProfile = async () => {
    // If client already knows daily manual boost was completed today, show friendly protection modal immediately
    if (naukriSessionInfo?.boost_status?.manual_done) {
      setBoostLimitModalOpen(true);
      return;
    }

    setIsBoostingProfile(true);
    try {
      const res = await api.boostProfile();
      if (res?.status === 'success') {
        if (notify) notify('🚀 Naukri Profile Boosted! Resdex freshness updated to Active Today.', 'success');
        setNaukriSessionInfo(prev => ({
          ...prev,
          boost_status: {
            ...prev?.boost_status,
            manual_done: true,
            manual_count: (prev?.boost_status?.manual_count || 0) + 1,
            can_manual_boost: false,
          }
        }));
      } else if (res?.status === 'daily_limit_reached') {
        setNaukriSessionInfo(prev => ({
          ...prev,
          boost_status: {
            ...prev?.boost_status,
            manual_done: true,
            can_manual_boost: false,
          }
        }));
        setBoostLimitModalOpen(true);
      } else if (res?.status === 'already_boosted' || res?.status === 'cooldown_active') {
        if (notify) notify(res?.message || 'Naukri profile was refreshed recently. Resdex freshness is active.', 'info');
      } else {
        if (notify) notify(res?.message || 'Profile boost notice', 'error');
      }
    } catch (err) {
      if (notify) notify(`Profile boost error: ${err.message}`, 'error');
    } finally {
      setIsBoostingProfile(false);
    }
  };

  const handleDisconnectNaukri = () => {
    setConfirmDisconnectOpen(true);
  };

  const handleConfirmDisconnect = async () => {
    try {
      setIsDisconnectingSession(true);
      await api.disconnectNaukriSession();
      setNaukriSessionInfo({ connected: false, status: 'unconfigured', message: 'Session disconnected' });
      setConfirmDisconnectOpen(false);
      if (notify) notify("Naukri session disconnected successfully.", "info");
    } catch (err) {
      if (notify) notify("Failed to disconnect Naukri session: " + err.message, "error");
    } finally {
      setIsDisconnectingSession(false);
    }
  };

  // Mobile Connect Handler for Naukri (100% Direct Mobile Phone + OTP)
  const handleMobileConnect = async (e) => {
    if (e) e.preventDefault();
    const cleanNumber = identifier.trim().replace(/\D/g, '');
    if (!cleanNumber || cleanNumber.length < 10) {
      if (notify) notify('Please enter your 10-digit registered mobile number.', 'warning');
      return;
    }

    try {
      setIsConnectingMobile(true);
      const res = await api.connectNaukriMobile({
        identifier: cleanNumber,
        password: null,
        use_otp: true,
      });

      if (res.status === 'OTP_REQUIRED') {
        setActiveSessionId(res.session_id);
        setOtpModalOpen(true);
        setOtpValue('');
        setOtpError('');
        if (notify) notify(res.message || 'Verification OTP sent to your phone!', 'info');
      } else if (res.status === 'SUCCESS') {
        if (notify) notify(res.message || '🎉 Naukri account connected successfully!', 'success');
        setIsReconnecting(false);
        checkNaukriStatus(false);
      } else {
        if (notify) notify(res.message || 'Failed to connect. Please check your mobile number.', 'error');
      }
    } catch (err) {
      if (notify) notify('Connection error: ' + err.message, 'error');
    } finally {
      setIsConnectingMobile(false);
    }
  };

  // Mobile OTP Verification Handler for Naukri
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    if (!otpValue.trim() || otpValue.trim().length < 4) {
      setOtpError('Please enter a valid 6-digit verification code.');
      return;
    }

    try {
      setIsVerifyingOtp(true);
      setOtpError('');
      const res = await api.verifyNaukriMobileOtp({
        session_id: activeSessionId,
        otp: otpValue.trim(),
      });

      if (res.status === 'SUCCESS') {
        if (notify) notify(res.message || '🎉 Naukri session successfully verified!', 'success');
        setOtpModalOpen(false);
        setActiveSessionId(null);
        setOtpValue('');
        setIsReconnecting(false);
        checkNaukriStatus(true);
      } else {
        setOtpError(res.message || 'Verification failed. Please re-enter the code.');
        if (notify) notify(res.message || 'Invalid verification code.', 'error');
      }
    } catch (err) {
      setOtpError(err.message || 'Failed to verify code.');
      if (notify) notify('Verification error: ' + err.message, 'error');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Cancel Mobile Session
  const handleCancelMobileSession = async () => {
    if (activeSessionId) {
      try {
        await api.cancelNaukriMobileSession(activeSessionId);
      } catch {
        // ignore
      }
    }
    setActiveSessionId(null);
    setOtpModalOpen(false);
    setOtpValue('');
    setOtpError('');
  };

  // Escape key handler for confirmation & limit modals
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (confirmDisconnectOpen && !isDisconnectingSession) {
          setConfirmDisconnectOpen(false);
        }
        if (boostLimitModalOpen) {
          setBoostLimitModalOpen(false);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmDisconnectOpen, isDisconnectingSession, boostLimitModalOpen]);

  // Clean up any pending headless session if the user navigates away or modal unmounts
  useEffect(() => {
    return () => {
      if (activeSessionId) {
        api.cancelNaukriMobileSession(activeSessionId).catch(() => {});
      }
    };
  }, [activeSessionId]);

  // Clean up session if the user refreshes or closes the browser tab while OTP is waiting
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (activeSessionId) {
        try {
          const token = getAuthToken();
          fetch('/api/portals/naukri/cancel-mobile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ session_id: activeSessionId }),
            keepalive: true,
          }).catch(() => {});
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [activeSessionId]);

  useEffect(() => {
    loadSessions();
  }, []);

  if (loading) {
    return (
      <div className="accounts-settings-container" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
        <Loader2 size={24} className="spin" style={{ margin: '0 auto 12px' }} />
        <div>Loading persistent portal sessions...</div>
      </div>
    );
  }

  return (
    <div className="accounts-settings-container">
      
      {/* Header */}
      <div className="portal-header-wrapper">
        <div className="portal-title-row">
          <h1 className="portal-page-title">
            Portal Accounts &amp; Session Manager
          </h1>
          <span className="badge badge-indigo" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            <Shield size={11} /> 100% Local Storage
          </span>
        </div>
        <p className="portal-page-subtitle">
          Connect your Naukri.com account safely via persistent browser session cookies to bypass OTP and anti-bot blocks without storing passwords.
        </p>
      </div>

      {/* Security Banner */}
      <div className="portal-security-banner">
        <Shield size={20} color="var(--primary-light)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong style={{ color: 'var(--text-main)' }}>Zero-Password Persistent Sessions:</strong> Passwords are never permanently stored. Real authenticated browser profiles and cookies are kept strictly in isolated local vaults on your disk (<code>backend/data/users/&#123;id&#125;/browser_session/</code>).
        </div>
      </div>

      {/* CARD 1: NAUKRI 1-CLICK SAFE LOGIN SESSION (DUAL-MODE) */}
      <div className="glass-panel portal-card" style={{ border: '1.8px solid #ffffff', boxShadow: 'var(--shadow-md)' }}>
        <div className="portal-card-header">
          <div className="portal-card-title-group">
            <span style={{ fontSize: '1.4rem', lineHeight: 1 }}>🇮🇳</span>
            <div className="portal-card-title-text">
              <div className="portal-card-heading-badge">
                <h2 className="portal-card-h2">
                  Naukri.com Safe 1-Click Login Session
                </h2>
                <span className="badge badge-purple" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                  Recommended
                </span>
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Persistent Chrome profile for OTP &amp; Captcha verification
              </span>
            </div>
          </div>

          <div className="portal-status-actions">
            <span className={`badge ${naukriSessionInfo.connected ? 'badge-emerald' : 'badge-amber'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              {naukriSessionInfo.connected ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
              {naukriSessionInfo.connected ? 'Session Connected' : 'Needs Login'}
            </span>
            <button
              type="button"
              onClick={() => checkNaukriStatus(true)}
              disabled={refreshingNaukriSession}
              className="btn btn-secondary"
              title="Refresh Naukri session status"
              style={{ padding: '6px 10px', fontSize: '0.78rem' }}
            >
              <RefreshCw size={13} className={refreshingNaukriSession ? 'spin' : ''} />
            </button>
          </div>
        </div>

        {/* NAUKRI 100% MOBILE HEADLESS OTP FLOW */}
        {naukriSessionInfo.connected && !isReconnecting ? (
          <div>
            <div className="portal-session-banner" style={{
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', fontWeight: 600, color: 'var(--emerald)' }}>
                🟢 Naukri Persistent Browser Session is Active
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Your authenticated session cookies are active. The agent can auto-apply to Naukri 1-Click jobs autonomously with zero password prompts.
              </p>
            </div>

            <div className="portal-actions-footer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                {/* 1. Re-connect Session */}
                <button
                  type="button"
                  onClick={() => setIsReconnecting(true)}
                  title="Refresh or reconnect Naukri session with a new OTP"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    padding: '8px 14px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    borderRadius: '10px',
                    border: '1.5px solid rgba(249, 115, 22, 0.45)',
                    background: 'rgba(255, 247, 237, 0.95)',
                    color: '#c2410c',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    boxShadow: '0 1px 3px rgba(249, 115, 22, 0.10)',
                    lineHeight: 1.2
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(254, 237, 213, 0.95)'; e.currentTarget.style.borderColor = '#ea580c'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255, 247, 237, 0.95)'; e.currentTarget.style.borderColor = 'rgba(249, 115, 22, 0.45)'; }}
                >
                  <RotateCcw size={14} strokeWidth={2.2} style={{ flexShrink: 0 }} />
                  <span>Re-connect Session</span>
                </button>

                {/* 2. Disconnect Session */}
                <button
                  type="button"
                  onClick={handleDisconnectNaukri}
                  disabled={isDisconnectingSession}
                  title="Disconnect Naukri session and stop background tracker"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    padding: '8px 14px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    borderRadius: '10px',
                    border: '1.5px solid rgba(244, 63, 94, 0.45)',
                    background: 'rgba(255, 241, 242, 0.95)',
                    color: '#e11d48',
                    cursor: isDisconnectingSession ? 'not-allowed' : 'pointer',
                    transition: 'all 0.15s ease',
                    boxShadow: '0 1px 3px rgba(244, 63, 94, 0.10)',
                    lineHeight: 1.2
                  }}
                  onMouseEnter={(e) => { if (!isDisconnectingSession) { e.currentTarget.style.backgroundColor = 'rgba(255, 228, 230, 0.95)'; e.currentTarget.style.borderColor = '#e11d48'; } }}
                  onMouseLeave={(e) => { if (!isDisconnectingSession) { e.currentTarget.style.backgroundColor = 'rgba(255, 241, 242, 0.95)'; e.currentTarget.style.borderColor = 'rgba(244, 63, 94, 0.45)'; } }}
                >
                  <LogOut size={14} strokeWidth={2.2} style={{ flexShrink: 0 }} />
                  <span>{isDisconnectingSession ? 'Disconnecting...' : 'Disconnect Session'}</span>
                </button>

                {/* 3. Boost Profile (Active Today) */}
                <button
                  type="button"
                  onClick={handleBoostProfile}
                  disabled={isBoostingProfile}
                  title={naukriSessionInfo?.boost_status?.manual_done ? "Peak freshness active for today. Click to view status." : "Touches candidate resume on Naukri to index as 'Active Today' in recruiter searches"}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    padding: '8px 15px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    borderRadius: '10px',
                    background: naukriSessionInfo?.boost_status?.manual_done 
                      ? 'linear-gradient(135deg, #047857 0%, #065f46 100%)' 
                      : 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                    color: '#ffffff',
                    border: '1.5px solid #047857',
                    cursor: isBoostingProfile ? 'not-allowed' : 'pointer',
                    transition: 'all 0.15s ease',
                    boxShadow: '0 2px 7px rgba(5, 150, 105, 0.28)',
                    lineHeight: 1.2
                  }}
                  onMouseEnter={(e) => { if (!isBoostingProfile) { e.currentTarget.style.boxShadow = '0 4px 12px rgba(5, 150, 105, 0.38)'; } }}
                  onMouseLeave={(e) => { if (!isBoostingProfile) { e.currentTarget.style.boxShadow = '0 2px 7px rgba(5, 150, 105, 0.28)'; } }}
                >
                  {isBoostingProfile ? (
                    <>
                      <Loader2 size={14} className="spin" style={{ flexShrink: 0 }} />
                      <span>Boosting...</span>
                    </>
                  ) : naukriSessionInfo?.boost_status?.manual_done ? (
                    <>
                      <CheckCircle2 size={14} strokeWidth={2.2} style={{ flexShrink: 0, color: '#a7f3d0' }} />
                      <span>Profile Boosted Today</span>
                    </>
                  ) : (
                    <>
                      <Rocket size={14} style={{ flexShrink: 0 }} />
                      <span>Boost Profile (Active Today)</span>
                    </>
                  )}
                </button>
              </div>

              <span className="portal-path-indicator">
                Vault: <code>{currentUserId ? `backend/data/users/${currentUserId}/browser_session/` : 'backend/data/browser_session/'}</code>
              </span>
            </div>
          </div>
        ) : (
          /* Mobile Credentials & OTP Form */
          <form onSubmit={handleMobileConnect} className="portal-mobile-form">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {isReconnecting ? '🔄 Re-connect Naukri Account' : '📱 Connect Naukri via Mobile'}
              </div>
              {isReconnecting && (
                <button
                  type="button"
                  onClick={() => setIsReconnecting(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
              )}
            </div>

            {/* Registered 10-Digit Mobile Number Field */}
            <div className="portal-form-field">
              <label className="portal-field-label">
                <span>Registered 10-Digit Mobile Number</span>
              </label>
              <div className="portal-input-container">
                <Smartphone size={16} className="portal-input-icon" />
                <input
                  type="tel"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="e.g. 9912565635"
                  className="portal-text-input"
                  required
                  autoComplete="tel"
                />
              </div>
            </div>

            <div className="portal-form-note">
              <ShieldCheck size={14} color="#ea580c" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>
                <strong>Passwordless Verification:</strong> Naukri authenticates via a one-time SMS/WhatsApp OTP sent to your registered mobile number. No password required.
              </span>
            </div>

            <button
              type="submit"
              disabled={isConnectingMobile}
              className="portal-launch-btn"
              style={{ width: '100%', marginTop: '4px' }}
            >
              {isConnectingMobile ? <Loader2 size={16} className="spin" /> : <Smartphone size={16} />}
              <span>{isConnectingMobile ? 'Connecting to Naukri... Please wait' : 'Send Verification OTP'}</span>
            </button>
          </form>
        )}
      </div>

      {/* STEP 4: INTERACTIVE OTP MODAL POPUP FOR NAUKRI MOBILE */}
      {otpModalOpen && createPortal(
        <div 
          className="portal-otp-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
            overflowY: 'auto'
          }}
        >
          <div className="portal-otp-dialog" style={{ margin: 'auto', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto' }}>
            <div className="portal-otp-icon-wrapper" style={{ background: 'rgba(234, 88, 12, 0.1)', color: '#ea580c' }}>
              <ShieldCheck size={30} />
            </div>

            <div>
              <h3 className="portal-otp-title">
                Naukri Verification Code
              </h3>
              <p className="portal-otp-subtitle">
                Enter the 6-digit OTP code sent to your registered mobile phone or WhatsApp to complete your connection.
              </p>
            </div>

            {otpError && (
              <div style={{
                padding: '8px 12px',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                color: '#dc2626',
                fontSize: '0.78rem',
                textAlign: 'center'
              }}>
                {otpError}
              </div>
            )}

            <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <input
                type="text"
                value={otpValue}
                onChange={(e) => setOtpValue(e.target.value.replace(/\s+/g, '').slice(0, 8))}
                placeholder="• • • • • •"
                maxLength={8}
                className="portal-otp-input-field"
                autoFocus
                required
              />

              <div className="portal-otp-actions">
                <button
                  type="submit"
                  disabled={isVerifyingOtp || otpValue.length < 4}
                  className="portal-otp-verify-btn"
                >
                  {isVerifyingOtp ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
                  <span>{isVerifyingOtp ? 'Verifying Code... Please wait' : 'Verify & Complete Connection'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCancelMobileSession}
                  className="portal-otp-cancel-btn"
                >
                  Cancel &amp; Close
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Disconnect Naukri Session Confirmation Modal */}
      {confirmDisconnectOpen && createPortal(
        <div 
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!isDisconnectingSession) setConfirmDisconnectOpen(false);
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
            overflowY: 'auto',
            animation: 'fadeIn 0.18s ease-out',
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '460px',
              maxHeight: 'calc(100vh - 32px)',
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(0, 0, 0, 0.05)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              margin: 'auto',
              boxSizing: 'border-box',
            }}
          >
            {/* Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'linear-gradient(135deg, #fff1f2 0%, #fef2f2 100%)',
              flexShrink: 0
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: '#fee2e2',
                  border: '1px solid #fecdd3',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#dc2626',
                  flexShrink: 0
                }}>
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: '#991b1b', letterSpacing: '-0.01em' }}>
                    Disconnect Session?
                  </h3>
                  <span style={{ fontSize: '0.72rem', color: '#b91c1c' }}>
                    Naukri Safe 1-Click Login
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setConfirmDisconnectOpen(false)}
                disabled={isDisconnectingSession}
                style={{
                  background: '#ffffff',
                  border: '1px solid #fecdd3',
                  borderRadius: '8px',
                  padding: '5px',
                  cursor: isDisconnectingSession ? 'not-allowed' : 'pointer',
                  color: '#991b1b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#fee2e2'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
                title="Cancel"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <p style={{ margin: 0, fontSize: '0.86rem', color: '#334155', lineHeight: 1.5 }}>
                Are you sure you want to disconnect your <strong>Naukri persistent session</strong>?
              </p>

              {/* Warning list card */}
              <div style={{
                background: '#fffbeb',
                border: '1px solid #fef3c7',
                borderRadius: '10px',
                padding: '12px 14px',
                fontSize: '0.78rem',
                color: '#92400e',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ fontWeight: 700, color: '#b45309', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>⚠️ What happens when you disconnect:</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                  <span>•</span>
                  <span><strong>Autonomous Auto-Apply Stops:</strong> The agent cannot apply to Naukri 1-Click jobs autonomously.</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                  <span>•</span>
                  <span><strong>Recruiter Tracking Paused:</strong> Background notifications and recruiter shortlist sync will halt.</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                  <span>•</span>
                  <span><strong>Re-login Requires OTP:</strong> To reconnect, you will need to re-enter your 10-digit mobile number and verify a new OTP.</span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{
              padding: '12px 20px 16px',
              borderTop: '1px solid #f1f5f9',
              background: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '10px',
              flexWrap: 'wrap',
              flexShrink: 0
            }}>
              <button
                type="button"
                onClick={() => setConfirmDisconnectOpen(false)}
                disabled={isDisconnectingSession}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#475569',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: isDisconnectingSession ? 'not-allowed' : 'pointer',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f1f5f9'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
              >
                Keep Session
              </button>

              <button
                type="button"
                onClick={handleConfirmDisconnect}
                disabled={isDisconnectingSession}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                  color: '#ffffff',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: isDisconnectingSession ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 2px 6px rgba(220, 38, 38, 0.25)',
                  transition: 'all 0.15s ease'
                }}
              >
                {isDisconnectingSession ? (
                  <>
                    <Loader2 size={15} className="spin" />
                    <span>Disconnecting...</span>
                  </>
                ) : (
                  <>
                    <LogOut size={14} />
                    <span>Yes, Disconnect Session</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Daily Boost Freshness Protection & Reassurance Modal */}
      {boostLimitModalOpen && createPortal(
        <div 
          role="dialog"
          aria-modal="true"
          onClick={() => setBoostLimitModalOpen(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
            overflowY: 'auto',
            animation: 'fadeIn 0.18s ease-out',
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '460px',
              maxHeight: 'calc(100vh - 32px)',
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(0, 0, 0, 0.05)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              margin: 'auto',
              boxSizing: 'border-box',
            }}
          >
            {/* Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)',
              flexShrink: 0
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: '#d1fae5',
                  border: '1px solid #a7f3d0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#059669',
                  flexShrink: 0
                }}>
                  <Sparkles size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: '#065f46', letterSpacing: '-0.01em' }}>
                    Peak Freshness Active 🎉
                  </h3>
                  <span style={{ fontSize: '0.72rem', color: '#047857' }}>
                    Naukri Recruiter Resdex Engine
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setBoostLimitModalOpen(false)}
                style={{
                  background: '#ffffff',
                  border: '1px solid #a7f3d0',
                  borderRadius: '8px',
                  padding: '5px',
                  cursor: 'pointer',
                  color: '#065f46',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#d1fae5'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
                title="Close"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                borderRadius: '10px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', fontWeight: 700, color: '#047857' }}>
                  <span>🟢</span>
                  <span>Maximum Daily Freshness Achieved!</span>
                </div>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#334155', lineHeight: 1.55 }}>
                  Don't worry! Your profile is actively ranked at the top for recruiters today. Both your autonomous agent boost (morning) and your manual boost are fully active.
                </p>
              </div>

              {/* Status Points */}
              <div style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                fontSize: '0.80rem',
                color: '#475569',
                lineHeight: 1.45
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <CheckCircle2 size={15} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong style={{ color: '#1e293b' }}>Top Resdex Search Placement:</strong> Recruiters filtering candidates by <em>"Active Today"</em> see your card on page 1.
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <ShieldCheck size={15} color="#2563eb" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong style={{ color: '#1e293b' }}>Safe Organic Cadence:</strong> Limiting updates to 1 Auto + 1 Manual protects your account against portal rate-limits.
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <RotateCcw size={15} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong style={{ color: '#1e293b' }}>Daily Reset:</strong> Your boost allowance resets automatically tomorrow morning at 9:00 AM IST.
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid #f1f5f9',
              background: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexShrink: 0
            }}>
              <button
                type="button"
                onClick={() => setBoostLimitModalOpen(false)}
                style={{
                  padding: '9px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                  color: '#ffffff',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  boxShadow: '0 2px 7px rgba(5, 150, 105, 0.28)',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 4px 12px rgba(5, 150, 105, 0.38)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = '0 2px 7px rgba(5, 150, 105, 0.28)'; }}
              >
                <span>Got it, Keep Me Ranked #1 ✨</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
