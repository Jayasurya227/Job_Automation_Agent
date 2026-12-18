import React, { useState, useEffect, useCallback, useRef } from 'react';
import Navbar from './components/Navbar';
import KanbanBoard from './components/KanbanBoard';
import ProfileEditor from './components/ProfileEditor';
import AccountsSettings from './components/AccountsSettings';
import ApplicationHistory from './components/ApplicationHistory';
import JobModal from './components/JobModal';
import QuotaModal from './components/QuotaModal';
import MarketRadarModal from './components/MarketRadarModal';
import FeedbackModal from './components/FeedbackModal';
import AdminPortalModal from './components/AdminPortalModal';
import NaukriNotificationDrawer, { resolveDefaultNotificationTab } from './components/NaukriNotificationDrawer';
import Toast from './components/Toast';
import AuthPage from './components/AuthPage';
import { api, getAuthToken, clearAuthToken } from './api';
import { getJobApplyClassification, openExternalJobLink } from './utils/jobClassification';
import { 
  Search, 
  Filter, 
  AlertTriangle, 
  RefreshCw,
  User,
  Globe,
  Sparkles,
  Loader2,
  ChevronDown,
  ExternalLink,
  Clock,
  History,
  TrendingUp,
  CheckCircle2,
  Circle,
  FileText,
  Power
} from 'lucide-react';

export default function App() {
  // Always start unauthenticated so opening the localhost link opens the sign-in page first
  const [currentUser, setCurrentUser] = useState(null);

  // Restore authenticated session from valid JWT on mount
  useEffect(() => {
    const token = getAuthToken();
    if (token) {
      api.getMe()
        .then((user) => {
          if (user && user.id) {
            setCurrentUser(user);
          }
        })
        .catch(() => {
          clearAuthToken();
          setCurrentUser(null);
        });
    }
  }, []);

  const [activeTab, setActiveTab] = useState('pipeline'); // 'pipeline' | 'settings'
  const [settingsTab, setSettingsTab] = useState('profile'); // 'profile' | 'naukri'
  const [jobs, setJobs] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [profile, setProfile] = useState(null);
  const [backendStatus, setBackendStatus] = useState('online');
  const [loading, setLoading] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [selectedJobTab, setSelectedJobTab] = useState('overview');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterDropdownRef = useRef(null);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [naukriSession, setNaukriSession] = useState(null);
  const [autopilotStatus, setAutopilotStatus] = useState(null);
  const [applyingJobId, setApplyingJobId] = useState(null);
  const [isQuotaModalOpen, setIsQuotaModalOpen] = useState(false);
  const [isMarketRadarOpen, setIsMarketRadarOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState(false);
  const [notificationDefaultTab, setNotificationDefaultTab] = useState('ALL');
  const [naukriNotifications, setNaukriNotifications] = useState([]);
  const [naukriStats, setNaukriStats] = useState({ total_applies: 0, application_updates: 0, recruiter_actions: 0, unread_count: 0 });
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsSyncing, setNotificationsSyncing] = useState(false);

  // Hourly Auto-Discovery State (9:00 AM – 9:00 PM) scoped per user
  const [autoDiscoverEnabled, setAutoDiscoverEnabled] = useState(true);
  const [countdownSeconds, setCountdownSeconds] = useState(3600);

  // Sync user-scoped auto-discovery settings from localStorage whenever currentUser changes
  useEffect(() => {
    if (!currentUser?.id) return;
    try {
      const userAutoKey = `auto_discover_enabled_${currentUser.id}`;
      const saved = localStorage.getItem(userAutoKey);
      if (saved !== null) {
        setAutoDiscoverEnabled(saved === 'true');
      }
    } catch {}
  }, [currentUser?.id]);

  // Fetch pending private beta approvals count for JAI / Admin
  const fetchAdminPendingCount = useCallback(async () => {
    if (currentUser?.id !== 1 && currentUser?.role !== 'admin') {
      setPendingApprovalsCount(0);
      return;
    }
    try {
      const stats = await api.getAdminStats();
      if (stats && typeof stats.pending_approvals === 'number') {
        setPendingApprovalsCount(stats.pending_approvals);
      }
    } catch {
      // ignore
    }
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    fetchAdminPendingCount();
  }, [fetchAdminPendingCount]);

  // Close custom filter dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target)) {
        setIsFilterOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const notify = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleLogin = useCallback((userData) => {
    // Zero-Trace Switch: Clear previous user data from memory before populating fresh workspace
    setJobs([]);
    setMetrics(null);
    setProfile(null);
    setSelectedJobId(null);
    setNaukriSession(null);
    setAutopilotStatus(null);
    setIsQuotaModalOpen(false);
    setIsMarketRadarOpen(false);
    setIsFeedbackOpen(false);
    setIsAdminModalOpen(false);
    setIsNotificationDrawerOpen(false);
    setNaukriNotifications([]);
    setNaukriStats({ total_applies: 0, application_updates: 0, recruiter_actions: 0, unread_count: 0 });
    setIsDiscovering(false);
    setCurrentUser(userData);
    notify(`Welcome ${userData.full_name || userData.firstName || 'Candidate'}! Pipeline workspace unlocked.`, 'success');
  }, [notify]);

  const handleLogout = useCallback((reason = null, type = 'info') => {
    clearAuthToken();
    setCurrentUser(null);
    // Zero-Trace Logout State Purge (Bug 25): Flush all in-memory cache to prevent data leaks across sessions
    setJobs([]);
    setMetrics(null);
    setProfile(null);
    setSelectedJobId(null);
    setNaukriSession(null);
    setAutopilotStatus(null);
    setIsQuotaModalOpen(false);
    setIsMarketRadarOpen(false);
    setIsFeedbackOpen(false);
    setIsAdminModalOpen(false);
    setIsNotificationDrawerOpen(false);
    setNaukriNotifications([]);
    setNaukriStats({ total_applies: 0, application_updates: 0, recruiter_actions: 0, unread_count: 0 });
    setIsDiscovering(false);
    const message = typeof reason === 'string' ? reason : 'Signed out from workspace.';
    notify(message, typeof reason === 'string' ? type : 'info');
  }, [notify]);

  // Issue 12: Listen for session expiry from API interceptor and gracefully return to AuthPage
  useEffect(() => {
    const handleAuthExpired = () => {
      if (currentUser) {
        handleLogout('Your session has expired. Please sign in again.', 'warning');
      }
    };
    window.addEventListener('auth:expired', handleAuthExpired);
    return () => {
      window.removeEventListener('auth:expired', handleAuthExpired);
    };
  }, [currentUser, handleLogout]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Health check determines true backend connectivity
      try {
        await api.checkHealth();
        setBackendStatus('online');
      } catch (healthErr) {
        console.warn('Backend health check unreachable:', healthErr);
        setBackendStatus('offline');
        return;
      }

      // 2. Fetch jobs, metrics, profile, session status, autopilot status, recruiter notifications & stats using Promise.allSettled
      // 100% Naukri-focused architecture (Indeed frozen & disabled)
      const [jobsRes, metricsRes, profileRes, naukriRes, autopilotRes, notifRes, statsRes] = await Promise.allSettled([
        api.getJobs(),
        api.getMetrics(),
        api.getProfile(),
        api.getNaukriSessionStatus(),
        api.getAutopilotStatus(),
        api.getNaukriNotifications(50),
        api.getNaukriStats(),
      ]);

      if (jobsRes.status === 'fulfilled' && jobsRes.value) {
        setJobs(jobsRes.value);
      }
      if (metricsRes.status === 'fulfilled' && metricsRes.value) {
        setMetrics(metricsRes.value);
      }
      if (profileRes.status === 'fulfilled' && profileRes.value) {
        setProfile(profileRes.value);
        if (typeof profileRes.value?.preferences?.autopilot_enabled === 'boolean') {
          setAutoDiscoverEnabled(profileRes.value.preferences.autopilot_enabled);
        }
      }
      if (naukriRes.status === 'fulfilled' && naukriRes.value) {
        setNaukriSession(naukriRes.value);
      }
      if (autopilotRes.status === 'fulfilled' && autopilotRes.value) {
        setAutopilotStatus(autopilotRes.value);
      }
      if (notifRes.status === 'fulfilled' && notifRes.value) {
        const notifList = Array.isArray(notifRes.value)
          ? notifRes.value
          : (notifRes.value.notifications || []);
        setNaukriNotifications(notifList);
      }
      if (statsRes.status === 'fulfilled' && statsRes.value) {
        setNaukriStats(statsRes.value);
      }
      await fetchAdminPendingCount();
      setBackendStatus('online');
    } catch (err) {
      console.error('Data sync failed:', err);
    } finally {
      setLoading(false);
    }
  }, [fetchAdminPendingCount]);

  const handleSyncNotifications = useCallback(async () => {
    try {
      setNotificationsSyncing(true);
      // 1. Trigger live status sync from Naukri portal
      let syncRes = null;
      try {
        syncRes = await api.syncNaukriStatus();
      } catch (syncErr) {
        console.warn('Live sync returned non-200, fetching local database state:', syncErr);
      }

      // 2. Refresh notifications & stats from database
      const [notifData, statsData] = await Promise.all([
        api.getNaukriNotifications(50).catch(() => []),
        api.getNaukriStats().catch(() => null)
      ]);

      if (notifData) {
        const notifList = Array.isArray(notifData) ? notifData : (notifData.notifications || []);
        setNaukriNotifications(notifList);
      }
      if (statsData) {
        setNaukriStats(statsData);
      }

      if (syncRes?.status === 'not_connected') {
        notify(syncRes.message || 'Naukri account is not connected. Please connect in Settings.', 'warning');
      } else if (syncRes?.status === 'success') {
        notify(`Naukri sync completed! ${syncRes.new_notifications || 0} updates found.`, 'success');
      } else if (syncRes?.status === 'session_expired') {
        notify(syncRes.message || 'Naukri session expired. Please re-authenticate in Settings.', 'warning');
      } else {
        notify('Refreshed Naukri recruiter updates & stats', 'info');
      }
    } catch (err) {
      notify(`Sync notice: ${err.message}`, 'error');
    } finally {
      setNotificationsSyncing(false);
    }
  }, [notify]);

  const handleOpenNotifications = useCallback(async () => {
    let latestList = naukriNotifications;
    if (naukriStats?.unread_count > 0 && !latestList.some((n) => n && !n.is_read)) {
      try {
        const fetched = await api.getNaukriNotifications(50);
        latestList = Array.isArray(fetched) ? fetched : (fetched?.notifications || []);
        setNaukriNotifications(latestList);
      } catch {
        // fallback to existing state
      }
    }
    setNotificationDefaultTab(resolveDefaultNotificationTab(latestList));
    setIsNotificationDrawerOpen(true);

    // Mark notifications as read so dynamic bell badge clears immediately
    if (naukriStats?.unread_count > 0) {
      try {
        await api.markNaukriNotificationsRead();
        setNaukriStats((prev) => ({ ...prev, unread_count: 0 }));
        setNaukriNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      } catch (err) {
        console.error('Failed to mark notifications read:', err);
      }
    }
  }, [naukriStats?.unread_count, naukriNotifications]);

  const handleSingleNotificationRead = useCallback(async (notificationId) => {
    try {
      await api.markNaukriNotificationReadSingle(notificationId);
    } catch (err) {
      console.warn('Failed to mark single notification as read:', err);
    }
    setNaukriNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
    );
    setNaukriStats((prev) => ({
      ...prev,
      unread_count: Math.max(0, (prev?.unread_count || 1) - 1),
    }));
  }, []);

  // Sync sessions & timetable status whenever returning to Pipeline tab
  useEffect(() => {
    if (!currentUser) return;
    if (activeTab === 'pipeline') {
      Promise.allSettled([
        api.getNaukriSessionStatus(),
        api.getAutopilotStatus(),
      ]).then(([naukriRes, autoRes]) => {
        if (naukriRes.status === 'fulfilled' && naukriRes.value) setNaukriSession(naukriRes.value);
        if (autoRes.status === 'fulfilled' && autoRes.value) setAutopilotStatus(autoRes.value);
      });
    }
  }, [activeTab, currentUser]);

  // Periodic heartbeat tick to update timetable, unread notifications, and admin pending approvals
  useEffect(() => {
    if (!currentUser) return;
    const pollLiveBadges = () => {
      api.getAutopilotStatus().then(res => {
        if (res) setAutopilotStatus(res);
      }).catch(() => {});
      api.getNaukriStats().then(res => {
        if (res) {
          setNaukriStats(res);
          if (res.unread_count > 0) {
            api.getNaukriNotifications(50).then(notifData => {
              const list = Array.isArray(notifData) ? notifData : (notifData?.notifications || []);
              setNaukriNotifications(list);
            }).catch(() => {});
          }
        }
      }).catch(() => {});
      fetchAdminPendingCount();
    };
    const timer = setInterval(pollLiveBadges, 20000);
    return () => clearInterval(timer);
  }, [currentUser, fetchAdminPendingCount]);

  // Real-Time Server-Sent Events (SSE) Listener for Safety Quota, Naukri Notifications & Agent Events
  useEffect(() => {
    if (!currentUser?.id) return;
    const handleEvent = (data, eventType) => {
      if (eventType === 'quota_reached' || data?.event === 'quota_reached') {
        setIsQuotaModalOpen(true);
        notify('🛡️ Daily application limit reached. Auto-apply paused for today to protect your account.', 'warning');
      } else if (eventType === 'status_synced' || typeof data?.new_notifications === 'number') {
        Promise.allSettled([
          api.getNaukriNotifications(50),
          api.getNaukriStats(),
        ]).then(([notifRes, statsRes]) => {
          if (notifRes.status === 'fulfilled' && notifRes.value) {
            const list = Array.isArray(notifRes.value) ? notifRes.value : (notifRes.value.notifications || []);
            setNaukriNotifications(list);
          }
          if (statsRes.status === 'fulfilled' && statsRes.value) {
            setNaukriStats(statsRes.value);
          }
        });
      } else if (eventType === 'discovery_progress' || data?.stage) {
        // Multi-page scanning runs silently in the background without distracting toast popups
        if (data?.stage === 'page_scanned' && data?.message) {
          console.debug('[Discovery Progress]', data.message);
        }
      }
    };

    const unsubAutopilot = api.subscribeToEvents(`autopilot:${currentUser.id}`, handleEvent);
    const unsubDiscovery = api.subscribeToEvents(`discovery:${currentUser.id}`, handleEvent);
    const unsubNaukri = api.subscribeToEvents(`naukri:${currentUser.id}`, handleEvent);

    return () => {
      if (unsubAutopilot) unsubAutopilot();
      if (unsubDiscovery) unsubDiscovery();
      if (unsubNaukri) unsubNaukri();
    };
  }, [currentUser, notify]);

  // Dynamic Navigation Handler to redirect to Portal Accounts settings
  const handleRedirectToPortalSettings = useCallback(() => {
    setActiveTab('settings');
    setSettingsTab('naukri');
  }, []);

  // Dynamic Navigation Handler to redirect to Profile & Resume settings
  const handleRedirectToProfileSettings = useCallback(() => {
    setActiveTab('settings');
    setSettingsTab('profile');
  }, []);

  // 1-Click Instant Autonomous Discovery (Bypasses popup modal, uses saved profile directly)
  const handleInstantDiscover = useCallback(async (isAutoTrigger = false) => {
    if (isDiscovering) return;

    // Reset hourly countdown timer timestamp on every run (manual or auto) scoped to user
    const userDiscoverTimeKey = currentUser?.id ? `last_discover_timestamp_${currentUser.id}` : 'last_discover_timestamp';
    try {
      localStorage.setItem(userDiscoverTimeKey, Date.now().toString());
    } catch {
      // ignore
    }
    setCountdownSeconds(3600);

    const savedRoles = profile?.preferences?.target_roles || profile?.target_roles || [];
    const rolesToSearch = savedRoles.length > 0 ? savedRoles.slice(0, 3) : ['Junior AI Engineer'];
    const savedLocs = profile?.preferences?.preferred_locations || profile?.target_locations || [];
    const locsToSearch = savedLocs.length > 0 ? savedLocs.slice(0, 3) : ['Hyderabad'];
    const freshness = profile?.preferences?.freshness_days ?? 1;
    const minScore = profile?.preferences?.min_match_score ?? 70;

    // Dynamic freshness label reflecting user's settings (Anytime / 24h / 3d / 7d)
    const freshnessLabel = 
      freshness === 0 ? 'anytime' :
      freshness === 1 ? 'fresh 24h' :
      `past ${freshness} days`;

    // 100% Naukri Auto-Pilot Engine
    const scheduledPortal = 'naukri';
    const scheduledPortalLabel = 'Naukri.com';

    setIsDiscovering(true);
    const rolesLabel = rolesToSearch.join(', ');
    const locsLabel = locsToSearch.join(', ');

    if (isAutoTrigger) {
      notify(`⏰ Scheduled Auto-Discovery: Agent is crawling ${freshnessLabel} jobs on ${scheduledPortalLabel} (${rolesLabel} in ${locsLabel})...`, 'info');
    } else {
      notify(`🚀 Agent launched! Crawling ${freshnessLabel} jobs on ${scheduledPortalLabel} across [${rolesLabel}] in [${locsLabel}]...`, 'info');
    }

    try {
      const manualLimit = profile?.preferences?.manual_discovery_limit || 20;
      const result = await api.discoverJobs({
        search_terms: rolesToSearch,
        locations: locsToSearch,
        location: locsLabel,
        portals: [scheduledPortal],
        results_wanted: manualLimit,
        freshness_days: freshness,
        min_match_score: minScore,
        max_process: Math.max(manualLimit, 30),
      });

      await loadData();

      const savedCount = result?.new_jobs_saved ?? result?.high_matches_ready ?? 0;
      const autoApplied = result?.auto_applied_count ?? 0;
      const applyMsg = autoApplied > 0 ? ` (${autoApplied} auto-applied via 1-Click!)` : '';
      notify(`🎉 Discovery complete on ${scheduledPortalLabel} for [${rolesLabel}] in [${locsLabel}]! ${savedCount} high matches queued${applyMsg}.`, 'success');
    } catch (err) {
      console.error('Instant discovery error:', err);
      notify(`Discovery notice: ${err.message}`, 'error');
    } finally {
      setIsDiscovering(false);
    }
  }, [isDiscovering, profile, notify, loadData]);

  // Precision Hourly Auto-Discovery Timer (9:00 AM – 9:00 PM Office Hours)
  useEffect(() => {
    if (!currentUser) return;

    const tick = () => {
      const now = new Date();
      const currentHour = now.getHours();
      const isOfficeHours = currentHour >= 9 && currentHour < 21;

      if (!isOfficeHours) {
        // Outside office hours: countdown until 9:00 AM next morning
        let nextStart = new Date(now);
        if (currentHour >= 21) {
          nextStart.setDate(nextStart.getDate() + 1);
        }
        nextStart.setHours(9, 0, 0, 0);
        const diffSecs = Math.max(0, Math.floor((nextStart.getTime() - now.getTime()) / 1000));
        setCountdownSeconds(diffSecs);
        return;
      }

      // Inside Office Hours: check elapsed time since last run
      const userDiscoverTimeKey = `last_discover_timestamp_${currentUser.id}`;
      let lastRun = 0;
      try {
        lastRun = parseInt(localStorage.getItem(userDiscoverTimeKey) || '0', 10);
      } catch {
        lastRun = 0;
      }

      if (!lastRun) {
        lastRun = Date.now();
        try {
          localStorage.setItem(userDiscoverTimeKey, lastRun.toString());
        } catch {}
      }

      const elapsedSec = Math.floor((Date.now() - lastRun) / 1000);
      const remaining = Math.max(0, 3600 - elapsedSec);
      setCountdownSeconds(remaining);

      // Trigger if countdown reached 0, auto-discover is enabled, and not currently running
      if (remaining <= 0 && autoDiscoverEnabled && !isDiscovering) {
        try {
          localStorage.setItem(userDiscoverTimeKey, Date.now().toString());
        } catch {}
        setCountdownSeconds(3600);
        handleInstantDiscover(true);
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [currentUser, autoDiscoverEnabled, isDiscovering, handleInstantDiscover]);

  // Connect to backend /api/autopilot/toggle for seamless client-server sync
  const handleToggleAutopilot = useCallback(async () => {
    const nextVal = !autoDiscoverEnabled;
    setAutoDiscoverEnabled(nextVal);
    const userAutoKey = currentUser?.id ? `auto_discover_enabled_${currentUser.id}` : 'auto_discover_enabled';
    try {
      localStorage.setItem(userAutoKey, nextVal.toString());
    } catch {}
    notify(nextVal ? '⏰ Hourly Auto-Discovery enabled (9:00 AM – 9:00 PM)' : '⏸️ Hourly Auto-Discovery paused', 'info');
    try {
      const res = await api.toggleAutopilot();
      if (res && typeof res.autopilot_enabled === 'boolean') {
        setAutoDiscoverEnabled(res.autopilot_enabled);
        try {
          localStorage.setItem(userAutoKey, res.autopilot_enabled.toString());
        } catch {}
      }
    } catch (err) {
      console.warn('Backend autopilot toggle sync warning:', err);
    }
  }, [autoDiscoverEnabled, currentUser?.id, notify]);

  useEffect(() => {
    if (!currentUser) return;
    loadData();
    // Auto-refresh every 30 seconds
    const interval = setInterval(loadData, 30000);
    return () => clearInterval(interval);
  }, [currentUser, loadData]);

  const handleStatusChange = async (jobId, newStatus) => {
    if (newStatus === 'Applied') {
      const maxDaily = profile?.preferences?.autopilot_max_daily_apps || metrics?.max_daily_apps || 7;
      const appliedToday = metrics?.applied_today || 0;
      if (appliedToday >= maxDaily) {
        setIsQuotaModalOpen(true);
        notify(`🛡️ Daily application limit (${appliedToday}/${maxDaily}) reached. Auto-apply paused for today.`, 'warning');
        return;
      }
    }
    try {
      await api.updateJobStatus(jobId, newStatus);
      // Optimistic update
      setJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, status: newStatus } : j))
      );
      // Reload metrics
      const newMetrics = await api.getMetrics();
      setMetrics(newMetrics);
      notify(`Job status updated to "${newStatus}"`, 'success');
    } catch (err) {
      notify('Failed to update status: ' + err.message, 'error');
    }
  };

  const handleDeleteJob = async (jobId) => {
    try {
      await api.deleteJob(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      const newMetrics = await api.getMetrics();
      setMetrics(newMetrics);
      notify('Job removed from pipeline and database', 'info');
    } catch (err) {
      notify('Failed to delete job: ' + err.message, 'error');
    }
  };

  const handle1ClickApply = async (job) => {
    if (!job || !job.id) return;

    // Direct external link handler - Never block or run bot for external employer sites
    const { isExternal } = getJobApplyClassification(job);
    if (isExternal) {
      if (job.job_url) {
        openExternalJobLink(job.job_url);
        notify(`🌐 Opening external application page for "${job.job_title}" at ${job.company_name}...`, 'info');
      } else {
        notify(`⚠️ No direct URL found for "${job.job_title}".`, 'warning');
      }
      return;
    }

    if (applyingJobId) {
      notify('Another application is currently in progress. Please wait...', 'warning');
      return;
    }

    const maxDaily = profile?.preferences?.autopilot_max_daily_apps || metrics?.max_daily_apps || 7;
    const appliedToday = metrics?.applied_today || 0;
    if (appliedToday >= maxDaily) {
      setIsQuotaModalOpen(true);
      notify(`🛡️ Daily application limit (${appliedToday}/${maxDaily}) reached. Account safety protection active.`, 'warning');
      return;
    }

    setApplyingJobId(job.id);
    notify(`⚡ Starting 1-Click Apply for "${job.job_title}" at ${job.company_name}...`, 'info');

    try {
      const res = await api.triggerApply(job.id, 'autonomous', job.portal_name || 'Naukri');
      
      if (res.status === 'SUBMITTED') {
        notify(`🎉 Successfully applied to "${job.job_title}" at ${job.company_name}!`, 'success');
        setJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, status: 'Applied' } : j))
        );
        const newMetrics = await api.getMetrics();
        setMetrics(newMetrics);
      } else if (res.status === 'QUOTA_REACHED') {
        setIsQuotaModalOpen(true);
        notify(`🛡️ Daily application limit reached. Auto-apply paused for today to protect your account.`, 'warning');
      } else if (res.status === 'EXTERNAL_SITE') {
        // Automatically open the external company URL right away!
        if (job.job_url) {
          openExternalJobLink(job.job_url);
        }
        notify(`🌐 "${job.job_title}" redirects to external company portal. Opened posting in new tab!`, 'info');
        setJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, notes: 'External Company Portal: Direct employer application required.' } : j))
        );
      } else if (res.status === 'LOGIN_REQUIRED') {
        notify(`⚠️ Naukri session is disconnected or expired. Please re-authenticate in Settings > Portal Accounts.`, 'warning');
      } else if (res.status === 'ALREADY_APPLIED') {
        notify(`ℹ️ Already applied to "${job.job_title}" at ${job.company_name} on Naukri.`, 'info');
        setJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, status: 'Applied' } : j))
        );
        const newMetrics = await api.getMetrics();
        setMetrics(newMetrics);
      } else {
        const errorMsg = res.execution_logs?.[res.execution_logs.length - 1] || res.status || 'Application not completed';
        notify(`Application notice: ${errorMsg}`, 'warning');
      }
    } catch (err) {
      console.error('1-Click Apply error:', err);
      notify(`1-Click Apply failed: ${err.message}`, 'error');
    } finally {
      setApplyingJobId(null);
    }
  };


  // Hourly Office Hours calculation and countdown formatter
  const currentHour = new Date().getHours();
  const isOfficeHours = currentHour >= 9 && currentHour < 21;

  const formatCountdown = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const remM = m % 60;
      return `${h}h ${remM}m`;
    }
    return `${m}m ${s < 10 ? '0' : ''}${s}s`;
  };

  // Filter jobs by search term and status
  const filteredJobs = jobs.filter((job) => {
    const matchesSearch =
      job.job_title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      job.company_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (job.location && job.location.toLowerCase().includes(searchTerm.toLowerCase()));

    let matchesStatus = true;
    if (statusFilter === 'All') {
      matchesStatus = true;
    } else if (statusFilter === 'Ready') {
      matchesStatus = job.status === 'Ready';
    } else if (statusFilter === 'Applied') {
      matchesStatus = job.status === 'Applied';
    } else if (statusFilter === 'Archived') {
      matchesStatus = job.status === 'Archived';
    } else {
      matchesStatus = job.status === statusFilter;
    }

    return matchesSearch && matchesStatus;
  });

  const statusOptions = [
    { value: 'All', label: 'All Discovered', icon: '🌐', count: jobs.filter(j => j.status !== 'Applied').length },
    { value: 'Ready', label: 'Review (≥75%)', icon: '⭐', count: jobs.filter(j => j.status === 'Ready').length },
    { value: 'Applied', label: 'Applied', icon: '✅', count: jobs.filter(j => j.status === 'Applied').length },
    { value: 'Archived', label: 'Archive (70–74%)', icon: '📁', count: jobs.filter(j => j.status === 'Archived').length },
  ];
  const activeStatusOption = statusOptions.find(o => o.value === statusFilter) || statusOptions[0];

  const maxDaily = profile?.preferences?.autopilot_max_daily_apps || metrics?.max_daily_apps || 7;
  const appliedToday = metrics?.applied_today || 0;
  const isQuotaFull = appliedToday >= maxDaily;

  // If user is not authenticated, show Amorphous Auth Gate
  if (!currentUser) {
    return (
      <>
        <AuthPage onLogin={handleLogin} />
        <Toast toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        backendStatus={backendStatus}
        onRefresh={loadData}
        loading={loading}
        user={currentUser}
        onLogout={handleLogout}
        onOpenNotifications={handleOpenNotifications}
        onOpenMarketRadar={() => setIsMarketRadarOpen(true)}
        onOpenFeedback={() => setIsFeedbackOpen(true)}
        onOpenAdminPortal={() => setIsAdminModalOpen(true)}
        pendingApprovalsCount={pendingApprovalsCount}
        onOpenApplicationHistory={() => {
          setActiveTab('settings');
          setSettingsTab('history');
        }}
        activeSettingsSubTab={activeTab === 'settings' ? settingsTab : null}
        naukriStats={naukriStats}
        autopilotProps={{
          autoDiscoverEnabled,
          setAutoDiscoverEnabled,
          countdownSeconds,
          isOfficeHours,
          isDiscovering,
          formatCountdown,
          notify,
          onToggle: handleToggleAutopilot
        }}
      />

      {/* Offline Alert Banner */}
      {backendStatus === 'offline' && (
        <div style={{
          background: 'rgba(244, 63, 94, 0.15)',
          borderBottom: '1px solid rgba(244, 63, 94, 0.3)',
          padding: '10px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          color: 'var(--rose-light)',
          fontSize: '0.85rem',
        }}>
          <AlertTriangle size={16} />
          <span>
            Backend engine is currently offline or unreachable at <code>http://localhost:8000</code>. Please ensure your FastAPI server is running.
          </span>
          <button 
            className="btn btn-secondary btn-sm" 
            onClick={loadData}
            style={{ padding: '3px 8px', fontSize: '0.75rem', borderColor: 'rgba(244, 63, 94, 0.4)' }}
          >
            <RefreshCw size={12} /> Retry
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="main-content-layout">
        {/* TAB 1: PIPELINE BOARD */}
        {activeTab === 'pipeline' && (
          <div className="tab-pane-container" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* 1. Smart 3-Step Setup & Naukri Health Checklist (Auto-hidden once all 3 steps are active) */}
            {(() => {
              if (!metrics || !naukriSession || !profile) {
                return null;
              }
              const hasResume = Boolean(metrics?.has_uploaded_resume);
              const isNaukriConnected = Boolean(naukriSession?.connected && !naukriSession?.expired);
              const isNaukriExpired = Boolean(naukriSession?.expired);
              const isAutopilotOn = Boolean(autoDiscoverEnabled);

              const completedCount = (hasResume ? 1 : 0) + (isNaukriConnected ? 1 : 0) + (isAutopilotOn ? 1 : 0);
              if (completedCount === 3) {
                return null;
              }

              const headerTitle = isNaukriExpired
                ? `Naukri Session Expired (${naukriSession?.age_days || 0}d old)`
                : `Quick Setup Checklist (${completedCount}/3 Complete)`;
              const headerSubtitle = isNaukriExpired
                ? 'Re-connect Naukri via OTP and complete the remaining steps to keep Auto-Apply running.'
                : 'Complete these steps once so your AI agent can discover and apply to Naukri jobs automatically.';

              return (
                <div
                  className={`setup-checklist-card ${isNaukriExpired ? 'is-expired' : ''}`}
                  data-testid="setup-checklist-card"
                >
                  <div className="setup-checklist-header">
                    <div className="session-warning-left">
                      <div className="session-warning-icon">
                        {isNaukriExpired ? (
                          <AlertTriangle size={15} color="#b45309" />
                        ) : (
                          <Sparkles size={15} color="#15803d" />
                        )}
                      </div>
                      <div className="setup-checklist-heading">
                        <strong>{headerTitle}:</strong>{' '}
                        <span>{headerSubtitle}</span>
                      </div>
                    </div>
                  </div>

                  <div className="setup-checklist-steps">
                    {/* Step 1: Upload Resume */}
                    <button
                      type="button"
                      className={`setup-step-pill ${hasResume ? 'is-done' : 'is-pending'}`}
                      onClick={hasResume ? undefined : handleRedirectToProfileSettings}
                      disabled={hasResume}
                      title={hasResume ? 'Master resume uploaded' : 'Go to Settings > Profile & Resume'}
                    >
                      {hasResume ? <CheckCircle2 size={14} /> : <FileText size={14} />}
                      <span>{hasResume ? '1. Resume Uploaded' : '1. Upload Resume'}</span>
                      {!hasResume && <ExternalLink size={11} className="setup-step-arrow" />}
                    </button>

                    {/* Step 2: Connect Naukri */}
                    <button
                      type="button"
                      className={`setup-step-pill ${isNaukriConnected ? 'is-done' : 'is-pending-warn'}`}
                      onClick={isNaukriConnected ? undefined : handleRedirectToPortalSettings}
                      disabled={isNaukriConnected}
                      title={isNaukriConnected ? 'Naukri session active' : 'Go to Settings > Portal Accounts'}
                    >
                      {isNaukriConnected ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                      <span>
                        {isNaukriConnected
                          ? '2. Naukri Connected'
                          : isNaukriExpired
                            ? '2. Re-connect Naukri (OTP)'
                            : '2. Connect Naukri (OTP)'}
                      </span>
                      {!isNaukriConnected && <ExternalLink size={11} className="setup-step-arrow" />}
                    </button>

                    {/* Step 3: Turn ON Auto-Pilot */}
                    <button
                      type="button"
                      className={`setup-step-pill ${isAutopilotOn ? 'is-done' : 'is-pending'}`}
                      onClick={isAutopilotOn ? undefined : handleToggleAutopilot}
                      disabled={isAutopilotOn}
                      title={isAutopilotOn ? 'Auto-Pilot enabled' : 'Click to turn ON Auto-Pilot (9 AM – 9 PM)'}
                    >
                      {isAutopilotOn ? <CheckCircle2 size={14} /> : <Power size={14} />}
                      <span>{isAutopilotOn ? '3. Auto-Pilot ON' : '3. Turn ON Auto-Pilot'}</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* 2. Sleek, Minimal Timetable Status Pill */}
            {(() => {
              const timeline = autopilotStatus?.timeline;
              if (!timeline) return null;

              const phase = timeline.phase || 'closed';
              const isWork = phase === 'work';
              const isBreak = phase === 'break';

              let pillText = '';
              let pillBadge = '';
              if (isWork) {
                const roleSnippet = timeline.active_role ? `: ${timeline.active_role}` : '';
                pillText = `🚀 Scanning Naukri${roleSnippet} (${timeline.slot_label || 'Active'})`;
                pillBadge = `Break in ${timeline.remaining_minutes || 0}m`;
              } else if (isBreak) {
                const nextSnippet = timeline.next_role ? ` (Next: ${timeline.next_role})` : '';
                pillText = `💤 Resting Cooldown${nextSnippet}`;
                pillBadge = `Next scan in ${timeline.remaining_minutes || 0}m`;
              } else {
                const nextSnippet = timeline.next_role ? ` (Next: ${timeline.next_role})` : '';
                pillText = `🌙 Standby (9 AM – 9 PM)${nextSnippet}`;
                pillBadge = `Resumes 9:00 AM`;
              }

              return (
                <div 
                  className="top-timetable-status-pill"
                  title={timeline.status_message || pillText}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '4px 12px',
                    borderRadius: '20px',
                    background: isWork 
                      ? 'rgba(16, 185, 129, 0.08)' 
                      : (isBreak ? 'rgba(245, 158, 11, 0.08)' : 'rgba(255, 255, 255, 0.7)'),
                    border: `1px solid ${isWork ? 'rgba(16, 185, 129, 0.25)' : (isBreak ? 'rgba(245, 158, 11, 0.25)' : 'rgba(0, 0, 0, 0.08)')}`,
                    backdropFilter: 'blur(8px)',
                    width: 'fit-content',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    color: isWork ? '#065f46' : (isBreak ? '#92400e' : 'var(--text-secondary)'),
                    boxShadow: 'var(--shadow-sm)',
                    margin: '0 0 2px 0',
                    cursor: 'default'
                  }}
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span>{pillText}</span>
                    {isWork && (
                      <span style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: '#10b981',
                        boxShadow: '0 0 6px #10b981',
                        display: 'inline-block'
                      }} />
                    )}
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    background: isWork ? 'rgba(16, 185, 129, 0.15)' : (isBreak ? 'rgba(245, 158, 11, 0.15)' : 'rgba(0, 0, 0, 0.05)'),
                    color: isWork ? '#047857' : (isBreak ? '#b45309' : 'var(--text-muted)'),
                    fontWeight: 700
                  }}>
                    {pillBadge}
                  </span>
                </div>
              );
            })()}

            {/* Pipeline Controls Bar */}
            <div className="pipeline-controls-bar">
              {/* Search Bar */}
              <div className="controls-search-box">
                <div style={{ position: 'relative', width: '100%' }}>
                  <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    id="search-input"
                    className="form-input search-input-styled"
                    placeholder="Search by title, company, or location..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
              </div>

              {/* Controls Actions Group */}
              <div className="controls-actions-group">
                {/* Custom Compact Glassmorphic Dropdown */}
                <div className="custom-status-dropdown-wrapper" ref={filterDropdownRef}>
                  <button
                    type="button"
                    id="status-filter-select"
                    className="custom-status-dropdown-trigger"
                    onClick={() => setIsFilterOpen(!isFilterOpen)}
                    aria-label="Filter jobs by status"
                  >
                    <span className="dropdown-trigger-content">
                      <span>{activeStatusOption.icon}</span>
                      <span>{activeStatusOption.label} ({activeStatusOption.count})</span>
                    </span>
                    <ChevronDown 
                      size={11} 
                      color="var(--text-muted)"
                      style={{
                        transform: isFilterOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.2s ease',
                        flexShrink: 0
                      }} 
                    />
                  </button>

                  {isFilterOpen && (
                    <div className="custom-status-dropdown-menu">
                      {statusOptions.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`custom-status-dropdown-item ${statusFilter === opt.value ? 'active' : ''}`}
                          onClick={() => {
                            setStatusFilter(opt.value);
                            setIsFilterOpen(false);
                          }}
                        >
                          <span className="dropdown-item-left">
                            <span className="dropdown-item-icon">{opt.icon}</span>
                            <span className="dropdown-item-label">{opt.label}</span>
                          </span>
                          <span className="dropdown-item-count">{opt.count}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Hourly Auto-Discovery Live Status & Quick Pause/Resume Pill */}
                <button
                  type="button"
                  id="auto-discover-status-pill"
                  className={`auto-discover-status-pill ${
                    isDiscovering
                      ? 'state-discovering'
                      : !autoDiscoverEnabled
                      ? 'state-paused'
                      : isOfficeHours
                      ? 'state-active'
                      : 'state-standby'
                  }`}
                  onClick={handleToggleAutopilot}
                  title={
                    autoDiscoverEnabled
                      ? "Auto-Discovery is active every 1 hour (9 AM - 9 PM). Click to pause."
                      : "Auto-Discovery is paused. Click to resume."
                  }
                >
                  <div className="pill-content-left">
                    <Clock size={13} className={isDiscovering ? 'spin' : ''} />
                    <span className="pill-title">
                      {isDiscovering
                        ? 'Auto-Crawl:'
                        : !autoDiscoverEnabled
                        ? 'Auto-Discovery:'
                        : isOfficeHours
                        ? 'Next Auto:'
                        : 'Standby:'}
                    </span>
                  </div>
                  <div className="pill-content-right">
                    <span className="pill-timer-badge">
                      {isDiscovering ? (
                        'Searching...'
                      ) : !autoDiscoverEnabled ? (
                        'PAUSED'
                      ) : (
                        formatCountdown(countdownSeconds)
                      )}
                    </span>
                    <span className="pill-status-tag">
                      {autoDiscoverEnabled ? (isOfficeHours ? 'ON' : 'SLEEP') : 'OFF'}
                    </span>
                  </div>
                </button>

                {/* Feature 2: Hiring Trends & In-Demand Skills Quick Launch */}
                <button
                  id="trigger-market-radar-btn"
                  className="btn btn-secondary controls-radar-btn"
                  onClick={() => setIsMarketRadarOpen(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'rgba(236, 253, 245, 0.90)',
                    borderColor: 'rgba(167, 243, 208, 0.9)'
                  }}
                  title="Hiring Trends & In-Demand Skills"
                >
                  <TrendingUp size={15} color="#059669" />
                  <span className="controls-radar-label" style={{ color: '#000000', fontSize: '0.88rem', fontWeight: 650 }}>Hiring Trends</span>
                </button>

                {/* 1-Click Instant Autonomous Discovery Trigger */}
                <button
                  id="trigger-discovery-btn"
                  className="btn btn-primary controls-discover-btn"
                  onClick={() => handleInstantDiscover(false)}
                  disabled={isDiscovering}
                  style={{
                    opacity: isDiscovering ? 0.85 : 1,
                    cursor: isDiscovering ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                  title={`Discover ${profile?.preferences?.freshness_days === 0 ? 'anytime' : profile?.preferences?.freshness_days === 1 ? 'fresh 24h' : `past ${profile?.preferences?.freshness_days || 1} days`} jobs now, or wait for the hourly auto-tap`}
                >
                  {isDiscovering ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Searching...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={13} />
                      <span>Discover Jobs</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Board View */}
            <KanbanBoard
              jobs={filteredJobs}
              statusFilter={statusFilter}
              onSelectJob={(id, tab = 'overview') => {
                setSelectedJobId(id);
                setSelectedJobTab(typeof tab === 'string' ? tab : 'overview');
              }}
              onStatusChange={handleStatusChange}
              onDeleteJob={handleDeleteJob}
              onApplyJob={handle1ClickApply}
              applyingJobId={applyingJobId}
              maxDaily={profile?.preferences?.autopilot_max_daily_apps || metrics?.max_daily_apps || 7}
            />
          </div>
        )}


        {/* TAB 2: SETTINGS (PROFILE & NAUKRI ACCOUNTS UNIFIED) */}
        {activeTab === 'settings' && (
          <div className="tab-pane-container" style={{ maxWidth: '900px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Unified Settings Header & Navigation Toggle */}
            <div className="settings-header-wrapper">
              <div className="settings-title-section">
                <div className="settings-title-row">
                  <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em', margin: 0 }}>
                    Settings
                  </h1>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                  Manage your candidate profile, master resume, and job portal credentials.
                </p>
              </div>

              {/* Sub-navigation buttons */}
              <div className="settings-subtabs-group">
                <button
                  id="settings-tab-profile-btn"
                  className="settings-subtab-btn"
                  onClick={() => setSettingsTab('profile')}
                  style={{
                    background: settingsTab === 'profile' ? 'var(--primary)' : 'transparent',
                    color: settingsTab === 'profile' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <User size={15} />
                  <span>Profile & Resume</span>
                </button>

                <button
                  id="settings-tab-history-btn"
                  className="settings-subtab-btn settings-subtab-history-desktop"
                  onClick={() => setSettingsTab('history')}
                  style={{
                    background: settingsTab === 'history' ? 'var(--primary)' : 'transparent',
                    color: settingsTab === 'history' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <History size={15} />
                  <span>Application History</span>
                </button>

                <button
                  id="settings-tab-naukri-btn"
                  className="settings-subtab-btn"
                  onClick={() => setSettingsTab('naukri')}
                  style={{
                    background: settingsTab === 'naukri' ? 'var(--primary)' : 'transparent',
                    color: settingsTab === 'naukri' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <Globe size={15} />
                  <span>Portal Accounts</span>
                </button>
              </div>
            </div>

            {/* Sub-view content */}
            {settingsTab === 'profile' ? (
              <ProfileEditor
                inline={true}
                notify={notify}
                onProfileUpdated={(updated) => {
                  setProfile(updated);
                  api.getMetrics().then(setMetrics).catch(() => {});
                }}
              />
            ) : settingsTab === 'naukri' ? (
              <AccountsSettings notify={notify} />
            ) : (
              <ApplicationHistory
                notify={notify}
                onSelectJob={(jobId) => {
                  setSelectedJobId(jobId);
                  setSelectedJobTab('analysis');
                }}
              />
            )}
          </div>
        )}
      </main>

      {/* Detailed Inspection Modal */}
      {selectedJobId && (
        <JobModal
          jobId={selectedJobId}
          initialTab={selectedJobTab}
          onClose={() => setSelectedJobId(null)}
          onStatusChange={handleStatusChange}
          onDelete={handleDeleteJob}
          notify={notify}
          onApply={handle1ClickApply}
          isApplying={applyingJobId === selectedJobId}
        />
      )}

      {/* Daily Safety Quota Modal */}
      <QuotaModal
        isOpen={isQuotaModalOpen}
        onClose={() => setIsQuotaModalOpen(false)}
        appliedCount={metrics?.applied_today || 0}
        maxDailyLimit={profile?.preferences?.autopilot_max_daily_apps || metrics?.max_daily_apps || 7}
        onOpenSettings={() => {
          setActiveTab('settings');
          setSettingsTab('profile');
        }}
      />

      {/* Feature 2: Market Demand Intelligence & Skill-Gap Rejection Radar Modal */}
      <MarketRadarModal
        isOpen={isMarketRadarOpen}
        onClose={() => setIsMarketRadarOpen(false)}
      />

      {/* User Feedback & Wall of Love Testimonials Modal */}
      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
        user={currentUser}
        notify={notify}
      />

      {/* JAI's Private Beta Admin Portal & Approvals Gateway */}
      {(currentUser?.id === 1 || currentUser?.role === 'admin') && (
        <AdminPortalModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          currentUser={currentUser}
          notify={notify}
          onApprovalsChanged={fetchAdminPendingCount}
        />
      )}

      {/* Feature 1: Naukri Recruiter Actions & Notifications Drawer */}
      <NaukriNotificationDrawer
        isOpen={isNotificationDrawerOpen}
        onClose={() => setIsNotificationDrawerOpen(false)}
        stats={naukriStats}
        notifications={naukriNotifications}
        loading={notificationsLoading}
        isSyncing={notificationsSyncing}
        onSync={handleSyncNotifications}
        onNavigateToSettings={handleRedirectToPortalSettings}
        onNotificationRead={handleSingleNotificationRead}
        initialTab={notificationDefaultTab}
      />

      {/* Floating Notifications */}
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
