import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Globe, 
  Briefcase, 
  Code, 
  Save, 
  Plus, 
  X, 
  CheckCircle2, 
  DollarSign, 
  Clock,
  UploadCloud,
  FileText,
  Sparkles,
  FolderGit2,
  GraduationCap,
  Loader2,
  Check,
  Download,
  ChevronDown,
  ChevronUp,
  ShieldAlert
} from 'lucide-react';
import { api } from '../api';

export default function ProfileEditor({ isOpen, onClose, notify, onProfileUpdated, inline = false }) {

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState('preferences'); // 'preferences' | 'skills' | 'portfolio'
  const [securityModalData, setSecurityModalData] = useState(null);

  const fileInputRef = useRef(null);
  const ignoredSpellingsRef = useRef(new Set());

  // New tag inputs
  const [newRole, setNewRole] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('programming_languages');
  const [newSkill, setNewSkill] = useState('');

  // Dropdown states for Career Preferences
  const [isFreshnessOpen, setIsFreshnessOpen] = useState(false);
  const freshnessDropdownRef = useRef(null);
  const [isExpLevelOpen, setIsExpLevelOpen] = useState(false);
  const expLevelDropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (freshnessDropdownRef.current && !freshnessDropdownRef.current.contains(event.target)) {
        setIsFreshnessOpen(false);
      }
      if (expLevelDropdownRef.current && !expLevelDropdownRef.current.contains(event.target)) {
        setIsExpLevelOpen(false);
      }
    }
    if (isFreshnessOpen || isExpLevelOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isFreshnessOpen, isExpLevelOpen]);

  const handleDownloadResume = async () => {
    setDownloadingPdf(true);
    try {
      const url = api.downloadUploadedResumeUrl();
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(profile?.personal_info?.name || 'Candidate').replace(/\s+/g, '_')}_Resume.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      notify('Uploaded resume downloaded successfully!', 'success');
    } catch (err) {
      notify('Failed to download resume PDF: ' + err.message, 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  useEffect(() => {
    if (inline || isOpen) {
      loadProfile();
    }
  }, [isOpen, inline]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const data = await api.getProfile();
      setProfile(data);
    } catch (err) {
      notify('Failed to load candidate profile: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      notify('Please select a valid PDF file (.pdf)', 'warning');
      return;
    }

    setIsUploading(true);
    try {
      const res = await api.uploadResume(file);
      if (res.profile) {
        setProfile(res.profile);
        if (onProfileUpdated) onProfileUpdated(res.profile);
      }
      notify(res.message || 'Resume uploaded and parsed successfully by AI!', 'success');
    } catch (err) {
      notify('Resume upload failed: ' + err.message, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const buildSafeProfile = (sourceProfile) => {
    const cleanDailyCap = parseInt(sourceProfile?.preferences?.autopilot_max_daily_apps, 10);
    const cleanNotice = parseInt(sourceProfile?.preferences?.notice_period_days, 10);
    const cleanManualLimit = parseInt(sourceProfile?.preferences?.manual_discovery_limit, 10);
    return {
      ...sourceProfile,
      preferences: {
        ...sourceProfile?.preferences,
        autopilot_max_daily_apps: (!isNaN(cleanDailyCap) && cleanDailyCap >= 1) ? Math.min(50, cleanDailyCap) : 7,
        notice_period_days: (!isNaN(cleanNotice) && cleanNotice >= 0) ? cleanNotice : 0,
        manual_discovery_limit: (!isNaN(cleanManualLimit) && cleanManualLimit >= 5) ? Math.min(50, cleanManualLimit) : 20,
      }
    };
  };

  const persistProfile = async (profileToSave, successMsg = 'Profile & career preferences saved successfully!') => {
    setSaving(true);
    try {
      const updated = await api.updateProfile(profileToSave);
      setProfile(updated);
      if (onProfileUpdated) onProfileUpdated(updated);
      notify(successMsg, 'success');
      if (typeof onClose === 'function') {
        onClose();
      }
    } catch (err) {
      notify('Failed to save profile: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const runSpellCheckAndPersist = async (candidateProfile, successMsg = 'Profile & career preferences saved successfully!') => {
    const roles = candidateProfile?.preferences?.target_roles || [];
    const locs = candidateProfile?.preferences?.preferred_locations || [];
    const rolesToVerify = roles.filter((r) => !ignoredSpellingsRef.current.has(`target_roles:${String(r).trim().toLowerCase()}`));
    const locsToVerify = locs.filter((l) => !ignoredSpellingsRef.current.has(`preferred_locations:${String(l).trim().toLowerCase()}`));

    if (rolesToVerify.length > 0 || locsToVerify.length > 0) {
      setSaving(true);
      try {
        const spellRes = await api.spellCheckPreferences(rolesToVerify, locsToVerify);
        const corrections = (spellRes?.corrections || []).filter(
          (c) => !ignoredSpellingsRef.current.has(`${c.field}:${String(c.original || '').trim().toLowerCase()}`)
        );
        if (corrections.length > 0) {
          setSaving(false);
          setSecurityModalData({
            isSpellingNotice: true,
            spellingCorrections: corrections,
          });
          return;
        }
      } catch (spellErr) {
        // Fail open: spell-check availability must never block user profile saves
        console.warn('Spell-check notice:', spellErr);
      }
    }

    await persistProfile(buildSafeProfile(candidateProfile), successMsg);
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();

    // Security & Account Safety Guardrails (Cap counts at 50 and target roles/locations at 3 for Naukri safety)
    const rawDailyCap = parseInt(profile?.preferences?.autopilot_max_daily_apps, 10);
    const rawManualLimit = parseInt(profile?.preferences?.manual_discovery_limit, 10);
    const currentRoles = profile?.preferences?.target_roles || [];
    const currentLocs = profile?.preferences?.preferred_locations || [];

    const isDailyCapExcess = !isNaN(rawDailyCap) && rawDailyCap > 50;
    const isManualLimitExcess = !isNaN(rawManualLimit) && rawManualLimit > 50;
    const isRolesExcess = currentRoles.length > 3;
    const isLocationsExcess = currentLocs.length > 3;

    if (isDailyCapExcess || isManualLimitExcess || isRolesExcess || isLocationsExcess) {
      setSaving(false);
      setSecurityModalData({
        dailyCap: rawDailyCap,
        manualLimit: rawManualLimit,
        rolesCount: currentRoles.length,
        locsCount: currentLocs.length,
        isDailyCapExcess,
        isManualLimitExcess,
        isRolesExcess,
        isLocationsExcess,
      });
      return;
    }

    await runSpellCheckAndPersist(profile);
  };

  const handleAutoAdjustAndSave = async () => {
    if (!profile) return;
    const currentDaily = parseInt(profile?.preferences?.autopilot_max_daily_apps, 10);
    const currentManual = parseInt(profile?.preferences?.manual_discovery_limit, 10);
    const currentRoles = profile?.preferences?.target_roles || [];
    const currentLocs = profile?.preferences?.preferred_locations || [];

    const adjustedDaily = (!isNaN(currentDaily) && currentDaily > 50) ? 50 : ((!isNaN(currentDaily) && currentDaily >= 1) ? currentDaily : 30);
    const adjustedManual = (!isNaN(currentManual) && currentManual > 50) ? 50 : ((!isNaN(currentManual) && currentManual >= 5) ? currentManual : 50);
    const adjustedRoles = currentRoles.length > 3 ? currentRoles.slice(0, 3) : currentRoles;
    const adjustedLocs = currentLocs.length > 3 ? currentLocs.slice(0, 3) : currentLocs;

    const adjustedProfile = {
      ...profile,
      preferences: {
        ...profile.preferences,
        autopilot_max_daily_apps: adjustedDaily,
        manual_discovery_limit: adjustedManual,
        target_roles: adjustedRoles,
        preferred_locations: adjustedLocs,
      }
    };

    setProfile(adjustedProfile);
    setSecurityModalData(null);
    await runSpellCheckAndPersist(adjustedProfile, 'Adjusted to safe limits and saved successfully!');
  };

  const handleKeepSpellingAndSave = async () => {
    if (!profile || !securityModalData?.spellingCorrections) return;
    for (const c of securityModalData.spellingCorrections) {
      ignoredSpellingsRef.current.add(`${c.field}:${String(c.original || '').trim().toLowerCase()}`);
    }
    setSecurityModalData(null);
    await persistProfile(buildSafeProfile(profile));
  };

  const handleFixSpellingAndSave = async () => {
    if (!profile || !securityModalData?.spellingCorrections) return;
    const roleMap = new Map();
    const locMap = new Map();
    for (const c of securityModalData.spellingCorrections) {
      const key = String(c.original || '').trim().toLowerCase();
      if (c.field === 'target_roles' && c.suggested) roleMap.set(key, c.suggested);
      if (c.field === 'preferred_locations' && c.suggested) locMap.set(key, c.suggested);
    }

    const dedupeList = (items) => {
      const out = [];
      const seen = new Set();
      for (const item of items) {
        const clean = String(item || '').trim();
        if (clean && !seen.has(clean.toLowerCase())) {
          seen.add(clean.toLowerCase());
          out.push(clean);
        }
      }
      return out;
    };

    const fixedRoles = dedupeList(
      (profile.preferences?.target_roles || []).map((r) => roleMap.get(String(r).trim().toLowerCase()) || r)
    );
    const fixedLocs = dedupeList(
      (profile.preferences?.preferred_locations || []).map((l) => locMap.get(String(l).trim().toLowerCase()) || l)
    );

    const fixedProfile = buildSafeProfile({
      ...profile,
      preferences: {
        ...profile.preferences,
        target_roles: fixedRoles,
        preferred_locations: fixedLocs,
      },
    });

    setProfile(fixedProfile);
    setSecurityModalData(null);
    await persistProfile(fixedProfile, 'Spelling updated & profile saved successfully!');
  };

  const handleAddRole = () => {
    if (!newRole.trim()) return;
    const currentRoles = profile.preferences?.target_roles || [];
    if (currentRoles.includes(newRole.trim())) return;
    setProfile({
      ...profile,
      preferences: {
        ...profile.preferences,
        target_roles: [...currentRoles, newRole.trim()],
      },
    });
    setNewRole('');
  };

  const handleRemoveRole = (roleToRemove) => {
    const currentRoles = profile.preferences?.target_roles || [];
    setProfile({
      ...profile,
      preferences: {
        ...profile.preferences,
        target_roles: currentRoles.filter((r) => r !== roleToRemove),
      },
    });
  };

  const handleAddLocation = () => {
    if (!newLocation.trim()) return;
    const currentLocs = profile.preferences?.preferred_locations || [];
    if (currentLocs.includes(newLocation.trim())) return;
    setProfile({
      ...profile,
      preferences: {
        ...profile.preferences,
        preferred_locations: [...currentLocs, newLocation.trim()],
      },
    });
    setNewLocation('');
  };

  const handleRemoveLocation = (locToRemove) => {
    const currentLocs = profile.preferences?.preferred_locations || [];
    setProfile({
      ...profile,
      preferences: {
        ...profile.preferences,
        preferred_locations: currentLocs.filter((l) => l !== locToRemove),
      },
    });
  };

  const handleAddSkill = () => {
    if (!newSkill.trim()) return;
    const skills = profile.technical_skills || {};
    const catSkills = skills[newSkillCategory] || [];
    if (catSkills.includes(newSkill.trim())) return;
    setProfile({
      ...profile,
      technical_skills: {
        ...skills,
        [newSkillCategory]: [...catSkills, newSkill.trim()],
      },
    });
    setNewSkill('');
  };

  const handleRemoveSkill = (category, skillToRemove) => {
    const skills = profile.technical_skills || {};
    const catSkills = skills[category] || [];
    setProfile({
      ...profile,
      technical_skills: {
        ...skills,
        [category]: catSkills.filter((s) => s !== skillToRemove),
      },
    });
  };

  const targetRoles = profile?.preferences?.target_roles || [];
  const preferredLocs = profile?.preferences?.preferred_locations || [];
  const technicalSkills = profile?.technical_skills || {};
  const totalSkillsCount = Object.values(technicalSkills).reduce((acc, curr) => acc + (Array.isArray(curr) ? curr.length : 0), 0);
  const projectsList = profile?.projects || [];
  const experienceList = profile?.experience || [];

  const panelContent = (
    <div
      className={inline ? "glass-panel" : "glass-panel-elevated"}
      style={{
        maxWidth: inline ? '100%' : '880px',
        width: '100%',
        maxHeight: inline ? 'none' : '92vh',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: '16px',
        border: '1px solid var(--border-card)',
        background: 'var(--bg-card)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        boxShadow: inline ? 'var(--shadow-md)' : 'var(--shadow-lg)',
        animation: 'fadeIn 0.2s ease',
        overflow: 'hidden',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Modal / Card Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '20px 24px',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.75) 0%, rgba(255, 255, 255, 0.3) 100%)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)',
          }}>
            <User size={22} color="#ffffff" />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
              Profile & Resume Hub
            </h2>
            <p style={{ margin: '3px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Upload your resume for AI skill extraction & configure autonomous agent preferences
            </p>
          </div>
        </div>

        {!inline && onClose && (
          <button
            id="close-profile-modal-btn"
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-muted)',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>

        {/* Modal Scrollable Body */}
        <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
              <Loader2 size={32} className="animate-spin" style={{ margin: '0 auto 12px' }} />
              <div>Loading Candidate Profile...</div>
            </div>
          ) : !profile ? (
            <div style={{ textAlign: 'center', padding: '60px', color: 'var(--rose-light)' }}>
              Could not load candidate profile. Ensure backend is running.
            </div>
          ) : (
            <>
              {/* HERO: Resume Upload Box */}
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                style={{
                  background: dragActive ? 'rgba(79, 70, 229, 0.12)' : 'linear-gradient(135deg, rgba(255, 255, 255, 0.8) 0%, rgba(246, 249, 254, 0.6) 100%)',
                  border: dragActive ? '2px dashed var(--primary)' : '2px dashed rgba(79, 70, 229, 0.35)',
                  borderRadius: '14px',
                  padding: '24px',
                  boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
                  textAlign: 'center',
                  transition: 'all 0.25s ease',
                  cursor: isUploading ? 'wait' : 'pointer',
                }}
                onClick={() => !isUploading && fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                  }}
                />

                {isUploading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                    <Loader2 size={36} color="var(--primary-light)" className="animate-spin" />
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--primary-light)' }}>
                      Analyzing Resume with AI...
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Extracting technical skills, projects, work experience, and contact details
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{
                      width: '50px',
                      height: '50px',
                      borderRadius: '12px',
                      background: 'rgba(99, 102, 241, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      margin: '0 auto 12px',
                      color: 'var(--primary-light)',
                    }}>
                      <UploadCloud size={26} />
                    </div>

                    <div style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>
                      Upload Candidate Resume (PDF)
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', maxWidth: '520px', margin: '0 auto 14px' }}>
                      Drag and drop your PDF resume here, or click to browse. The AI extracts skills and projects so you never have to re-type them manually.
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '7px 18px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputRef.current?.click();
                        }}
                      >
                        <FileText size={15} /> Select PDF Resume
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '7px 18px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadResume();
                        }}
                        disabled={downloadingPdf}
                        title="Download Uploaded Master Resume"
                      >
                        {downloadingPdf ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
                        <span>{downloadingPdf ? 'Downloading PDF...' : 'Download Resume (PDF)'}</span>
                      </button>
                    </div>

                    {/* Extracted Stats Summary Badge */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexWrap: 'wrap',
                      gap: '12px',
                      marginTop: '16px',
                      paddingTop: '14px',
                      borderTop: '1px solid var(--border-subtle)',
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                    }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--emerald-light)', fontWeight: 600 }}>
                        <CheckCircle2 size={14} /> Resume Connected
                      </span>
                      <span>•</span>
                      <span>Candidate: <strong style={{ color: 'var(--text-main)' }}>{profile.personal_info?.name || 'Jai'}</strong></span>
                      <span>•</span>
                      <span><strong style={{ color: 'var(--cyan-light)' }}>{totalSkillsCount}</strong> Skills</span>
                      <span>•</span>
                      <span><strong style={{ color: 'var(--emerald-light)' }}>{projectsList.length}</strong> Projects</span>
                      <span>•</span>
                      <span><strong style={{ color: 'var(--primary-light)' }}>{experienceList.length}</strong> Experience</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Navigation Sub-Tabs */}
              <div 
                className="profile-subtabs-nav"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  borderBottom: '1px solid var(--border-subtle)',
                  paddingBottom: '8px',
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveSubTab('preferences')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    background: activeSubTab === 'preferences' ? 'rgba(79, 70, 229, 0.12)' : 'transparent',
                    color: activeSubTab === 'preferences' ? 'var(--primary)' : 'var(--text-secondary)',
                    transition: 'all 0.2s',
                  }}
                >
                  <Briefcase size={15} />
                  Target Roles & Preferences
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSubTab('skills')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    background: activeSubTab === 'skills' ? 'rgba(8, 145, 178, 0.12)' : 'transparent',
                    color: activeSubTab === 'skills' ? 'var(--cyan)' : 'var(--text-secondary)',
                    transition: 'all 0.2s',
                  }}
                >
                  <Code size={15} />
                  Technical Skills & Contact
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSubTab('portfolio')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    background: activeSubTab === 'portfolio' ? 'rgba(5, 150, 105, 0.12)' : 'transparent',
                    color: activeSubTab === 'portfolio' ? 'var(--emerald)' : 'var(--text-secondary)',
                    transition: 'all 0.2s',
                  }}
                >
                  <FolderGit2 size={15} />
                  Projects & Experience ({projectsList.length + experienceList.length})
                </button>
              </div>

              {/* SUB-TAB 1: TARGET ROLES & PREFERENCES */}
              {activeSubTab === 'preferences' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Target Roles */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                      Target Job Titles ({targetRoles.length}/3 • Max 3 for bot safety)
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                      {targetRoles.map((role, idx) => (
                        <span
                          key={idx}
                          className="badge badge-indigo"
                          style={{ fontSize: '0.8rem', padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                        >
                          {role}
                          <button
                            type="button"
                            onClick={() => handleRemoveRole(role)}
                            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: '8px', maxWidth: '420px' }}>
                      <input
                        id="add-target-role-input"
                        className="form-input"
                        spellCheck={true}
                        placeholder="Add role (e.g. AI Engineer)..."
                        value={newRole}
                        onChange={(e) => setNewRole(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddRole();
                          }
                        }}
                      />
                      <button id="add-role-btn" type="button" className="btn btn-secondary" onClick={handleAddRole}>
                        <Plus size={16} /> Add
                      </button>
                    </div>
                  </div>

                  {/* Career Preferences Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                    {/* Compact Dropdown: Target Experience Level */}
                    <div ref={expLevelDropdownRef} style={{ position: 'relative' }}>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                        Target Experience Level
                      </label>
                      {(() => {
                        const currentExp = profile.preferences?.experience_level || '0-1';
                        const EXPERIENCE_OPTIONS = [
                          { value: '0-1', label: 'Fresher (0 – 1 Yrs)', icon: '🎓', badge: 'Recommended' },
                          { value: '1-2', label: 'Early Career (1 – 2 Yrs)', icon: '💼', badge: '' },
                          { value: '2-4', label: 'Junior / Assoc (2 – 4 Yrs)', icon: '🚀', badge: '' },
                          { value: 'all', label: 'Any Experience', icon: '🌐', badge: '' },
                        ];
                        const activeExpOpt = EXPERIENCE_OPTIONS.find((o) => o.value === currentExp) || EXPERIENCE_OPTIONS[0];

                        return (
                          <div style={{ position: 'relative' }}>
                            <button
                              id="experience-dropdown-toggle-btn"
                              type="button"
                              className="form-input"
                              onClick={() => setIsExpLevelOpen((prev) => !prev)}
                              style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                cursor: 'pointer',
                                background: '#ffffff',
                                border: isExpLevelOpen ? '1px solid #6366f1' : '1px solid var(--border-subtle)',
                                color: '#4f46e5',
                                fontWeight: 700,
                                fontSize: '0.84rem',
                                padding: '8px 12px',
                                boxShadow: isExpLevelOpen ? '0 0 0 3px rgba(99, 102, 241, 0.15)' : 'none',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>{activeExpOpt.icon}</span>
                                <span>{activeExpOpt.label}</span>
                                {activeExpOpt.badge && (
                                  <span style={{
                                    fontSize: '0.62rem',
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    background: 'rgba(16, 185, 129, 0.15)',
                                    color: '#047857',
                                    fontWeight: 700,
                                  }}>
                                    {activeExpOpt.badge}
                                  </span>
                                )}
                              </span>
                              {isExpLevelOpen ? <ChevronUp size={15} color="#4f46e5" /> : <ChevronDown size={15} color="#4f46e5" />}
                            </button>

                            {/* Floating Dropdown Menu */}
                            {isExpLevelOpen && (
                              <div style={{
                                position: 'absolute',
                                left: 0,
                                right: 0,
                                top: 'calc(100% + 4px)',
                                background: '#ffffff',
                                border: '1px solid rgba(99, 102, 241, 0.3)',
                                borderRadius: '10px',
                                boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12), 0 4px 10px rgba(99, 102, 241, 0.08)',
                                zIndex: 60,
                                padding: '4px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '2px',
                              }}>
                                {EXPERIENCE_OPTIONS.map((opt) => {
                                  const isSelected = currentExp === opt.value;
                                  return (
                                    <div
                                      key={opt.value}
                                      onClick={() => {
                                        setProfile({
                                          ...profile,
                                          preferences: { ...profile.preferences, experience_level: opt.value }
                                        });
                                        setIsExpLevelOpen(false);
                                      }}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '8px 10px',
                                        borderRadius: '7px',
                                        cursor: 'pointer',
                                        background: isSelected ? 'rgba(99, 102, 241, 0.12)' : 'transparent',
                                        color: isSelected ? '#4f46e5' : 'var(--text-main)',
                                        fontSize: '0.82rem',
                                        fontWeight: isSelected ? 700 : 500,
                                        transition: 'background 0.12s',
                                      }}
                                      onMouseEnter={(e) => {
                                        if (!isSelected) e.currentTarget.style.background = 'rgba(15, 23, 42, 0.04)';
                                      }}
                                      onMouseLeave={(e) => {
                                        if (!isSelected) e.currentTarget.style.background = isSelected ? 'rgba(99, 102, 241, 0.12)' : 'transparent';
                                      }}
                                    >
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span>{opt.icon}</span>
                                        <span>{opt.label}</span>
                                        {opt.badge && (
                                          <span style={{
                                            fontSize: '0.62rem',
                                            padding: '1px 5px',
                                            borderRadius: '4px',
                                            background: 'rgba(16, 185, 129, 0.15)',
                                            color: '#047857',
                                            fontWeight: 700,
                                          }}>
                                            {opt.badge}
                                          </span>
                                        )}
                                      </span>
                                      {isSelected && <Check size={14} color="#4f46e5" />}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Compact Dropdown: Posting Freshness Rule */}
                    <div ref={freshnessDropdownRef} style={{ position: 'relative' }}>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                        Posting Freshness Rule
                      </label>
                      {(() => {
                        const currentVal = profile.preferences?.freshness_days ?? 1;
                        const FRESHNESS_OPTIONS = [
                          { value: 1, label: 'Past 24 Hours', icon: '⚡' },
                          { value: 3, label: 'Past 3 Days', icon: '📅' },
                          { value: 7, label: 'Past 7 Days', icon: '🗓️' },
                          { value: 0, label: 'Anytime', icon: '🌐' },
                        ];
                        const activeOpt = FRESHNESS_OPTIONS.find((o) => o.value === currentVal) || FRESHNESS_OPTIONS[0];

                        return (
                          <div style={{ position: 'relative' }}>
                            <button
                              id="freshness-dropdown-toggle-btn"
                              type="button"
                              className="form-input"
                              onClick={() => setIsFreshnessOpen((prev) => !prev)}
                              style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                cursor: 'pointer',
                                background: '#ffffff',
                                border: isFreshnessOpen ? '1px solid #06b6d4' : '1px solid var(--border-subtle)',
                                color: '#0891b2',
                                fontWeight: 700,
                                fontSize: '0.84rem',
                                padding: '8px 12px',
                                boxShadow: isFreshnessOpen ? '0 0 0 3px rgba(6, 182, 212, 0.15)' : 'none',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>{activeOpt.icon}</span>
                                <span>{activeOpt.label}</span>
                              </span>
                              {isFreshnessOpen ? <ChevronUp size={15} color="#0891b2" /> : <ChevronDown size={15} color="#0891b2" />}
                            </button>

                            {/* Floating Dropdown Menu */}
                            {isFreshnessOpen && (
                              <div style={{
                                position: 'absolute',
                                left: 0,
                                right: 0,
                                top: 'calc(100% + 4px)',
                                background: '#ffffff',
                                border: '1px solid rgba(6, 182, 212, 0.3)',
                                borderRadius: '10px',
                                boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12), 0 4px 10px rgba(6, 182, 212, 0.08)',
                                zIndex: 60,
                                padding: '4px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '2px',
                              }}>
                                {FRESHNESS_OPTIONS.map((opt) => {
                                  const isSelected = currentVal === opt.value;
                                  return (
                                    <div
                                      key={opt.value}
                                      onClick={() => {
                                        setProfile({
                                          ...profile,
                                          preferences: { ...profile.preferences, freshness_days: opt.value }
                                        });
                                        setIsFreshnessOpen(false);
                                      }}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '8px 10px',
                                        borderRadius: '7px',
                                        cursor: 'pointer',
                                        background: isSelected ? 'rgba(6, 182, 212, 0.12)' : 'transparent',
                                        color: isSelected ? '#0891b2' : 'var(--text-main)',
                                        fontSize: '0.82rem',
                                        fontWeight: isSelected ? 700 : 500,
                                        transition: 'background 0.12s',
                                      }}
                                      onMouseEnter={(e) => {
                                        if (!isSelected) e.currentTarget.style.background = 'rgba(15, 23, 42, 0.04)';
                                      }}
                                      onMouseLeave={(e) => {
                                        if (!isSelected) e.currentTarget.style.background = isSelected ? 'rgba(6, 182, 212, 0.12)' : 'transparent';
                                      }}
                                    >
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span>{opt.icon}</span>
                                        <span>{opt.label}</span>
                                      </span>
                                      {isSelected && <Check size={14} color="#0891b2" />}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Smart Auto-Pilot Settings Card */}
                  <div style={{
                    background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.05) 0%, rgba(6, 182, 212, 0.05) 100%)',
                    border: '1px solid rgba(99, 102, 241, 0.2)',
                    borderRadius: '12px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    marginTop: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '8px',
                          background: 'rgba(99, 102, 241, 0.15)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--primary)',
                        }}>
                          <Clock size={18} />
                        </div>
                        <div>
                          <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)' }}>
                            Hourly Auto-Discovery (9:00 AM – 9:00 PM)
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            Active Window: <strong>9:00 AM – 9:00 PM</strong> • Agent automatically triggers Discover Jobs every 1 hour and applies to high matches
                          </div>
                        </div>
                      </div>

                      {/* Toggle Switch */}
                      <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', gap: '8px' }}>
                        <input
                          type="checkbox"
                          checked={profile.preferences?.autopilot_enabled ?? false}
                          onChange={(e) => setProfile({
                            ...profile,
                            preferences: { ...profile.preferences, autopilot_enabled: e.target.checked }
                          })}
                          style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--primary)' }}
                        />
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: profile.preferences?.autopilot_enabled ? 'var(--emerald)' : 'var(--text-muted)' }}>
                          {profile.preferences?.autopilot_enabled ? 'Active (Hourly Auto ON)' : 'Disabled (Manual Only)'}
                        </span>
                      </label>
                    </div>

                    {/* Auto-Pilot Rules Row */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', paddingTop: '4px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          Active Window (Office Hours)
                        </label>
                        <div style={{
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          padding: '7px 12px',
                          borderRadius: '8px',
                          background: 'rgba(91, 132, 51, 0.12)',
                          border: '1px solid rgba(91, 132, 51, 0.25)',
                          color: '#2d6a4f',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}>
                          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#2d6a4f', display: 'inline-block' }}></span>
                          9:00 AM – 9:00 PM
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          Auto-Apply Score (Min %)
                        </label>
                        <select
                          className="form-select"
                          value={profile.preferences?.autopilot_auto_apply_score ?? 75}
                          onChange={(e) => setProfile({
                            ...profile,
                            preferences: { ...profile.preferences, autopilot_auto_apply_score: parseInt(e.target.value) }
                          })}
                          style={{ fontSize: '0.82rem', padding: '6px 10px' }}
                        >
                          <option value={75}>≥ 75% Match (Recommended)</option>
                          <option value={80}>≥ 80% Match (High Fit)</option>
                          <option value={85}>≥ 85% Match (Strict)</option>
                          <option value={90}>≥ 90% Match (Elite)</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          Daily Application Cap
                        </label>
                        <input
                          id="daily-application-cap-input"
                          type="number"
                          inputMode="numeric"
                          className="form-input"
                          min={1}
                          max={50}
                          value={profile.preferences?.autopilot_max_daily_apps ?? ''}
                          placeholder="30"
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '') {
                              setProfile({
                                ...profile,
                                preferences: { ...profile.preferences, autopilot_max_daily_apps: '' }
                              });
                              return;
                            }
                            const num = parseInt(val, 10);
                            setProfile({
                              ...profile,
                              preferences: {
                                ...profile.preferences,
                                autopilot_max_daily_apps: isNaN(num) ? '' : num
                              }
                            });
                          }}
                          onBlur={() => {
                            const current = profile.preferences?.autopilot_max_daily_apps;
                            let finalVal = 30;
                            if (current !== '' && current !== null && current !== undefined && !isNaN(Number(current))) {
                              finalVal = Math.max(1, Number(current));
                            }
                            setProfile({
                              ...profile,
                              preferences: { ...profile.preferences, autopilot_max_daily_apps: finalVal }
                            });
                          }}
                          style={{ fontSize: '0.82rem', padding: '6px 10px' }}
                        />
                        <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                          Safe limit: 1 – 50 apps/day (Naukri safety)
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          Manual Discover Batch Limit
                        </label>
                        <input
                          id="manual-discovery-limit-input"
                          type="number"
                          inputMode="numeric"
                          className="form-input"
                          min={5}
                          max={50}
                          value={profile.preferences?.manual_discovery_limit ?? ''}
                          placeholder="50"
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '') {
                              setProfile({
                                ...profile,
                                preferences: { ...profile.preferences, manual_discovery_limit: '' }
                              });
                              return;
                            }
                            const num = parseInt(val, 10);
                            setProfile({
                              ...profile,
                              preferences: {
                                ...profile.preferences,
                                manual_discovery_limit: isNaN(num) ? '' : num
                              }
                            });
                          }}
                          onBlur={() => {
                            const current = profile.preferences?.manual_discovery_limit;
                            let finalVal = 50;
                            if (current !== '' && current !== null && current !== undefined && !isNaN(Number(current))) {
                              finalVal = Math.max(5, Number(current));
                            }
                            setProfile({
                              ...profile,
                              preferences: { ...profile.preferences, manual_discovery_limit: finalVal }
                            });
                          }}
                          style={{ fontSize: '0.82rem', padding: '6px 10px' }}
                        />
                        <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                          Safe batch: 5 – 50 jobs per crawl
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Preferred Locations */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                      Preferred Job Locations ({preferredLocs.length}/3 • Max 3 for bot safety)
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                      {preferredLocs.map((loc, idx) => (
                        <span
                          key={idx}
                          className="badge badge-cyan"
                          style={{ fontSize: '0.8rem', padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                        >
                          <MapPin size={12} /> {loc}
                          <button
                            type="button"
                            onClick={() => handleRemoveLocation(loc)}
                            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: '8px', maxWidth: '420px' }}>
                      <input
                        id="add-location-input"
                        className="form-input"
                        spellCheck={true}
                        placeholder="Add location (e.g. Hyderabad, Remote)..."
                        value={newLocation}
                        onChange={(e) => setNewLocation(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddLocation();
                          }
                        }}
                      />
                      <button id="add-loc-btn" type="button" className="btn btn-secondary" onClick={handleAddLocation}>
                        <Plus size={16} /> Add
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB 2: TECHNICAL SKILLS & CONTACT */}
              {activeSubTab === 'skills' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Contact Information */}
                  <div style={{
                    background: 'rgba(255, 255, 255, 0.7)',
                    padding: '16px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-card)',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
                  }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <User size={15} color="var(--primary-light)" /> Contact Details
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Candidate Name</label>
                        <input
                          className="form-input"
                          value={profile.personal_info?.name || ''}
                          onChange={(e) => setProfile({
                            ...profile,
                            personal_info: { ...profile.personal_info, name: e.target.value }
                          })}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Email Address</label>
                        <input
                          className="form-input"
                          value={profile.personal_info?.email || ''}
                          onChange={(e) => setProfile({
                            ...profile,
                            personal_info: { ...profile.personal_info, email: e.target.value }
                          })}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Phone Number</label>
                        <input
                          className="form-input"
                          value={profile.personal_info?.phone || ''}
                          onChange={(e) => setProfile({
                            ...profile,
                            personal_info: { ...profile.personal_info, phone: e.target.value }
                          })}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Current Location</label>
                        <input
                          className="form-input"
                          value={profile.personal_info?.location || ''}
                          onChange={(e) => setProfile({
                            ...profile,
                            personal_info: { ...profile.personal_info, location: e.target.value }
                          })}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>LinkedIn URL</label>
                        <input
                          className="form-input"
                          value={profile.personal_info?.linkedin_url || ''}
                          onChange={(e) => setProfile({
                            ...profile,
                            personal_info: { ...profile.personal_info, linkedin_url: e.target.value }
                          })}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>GitHub URL</label>
                        <input
                          className="form-input"
                          value={profile.personal_info?.github_url || ''}
                          onChange={(e) => setProfile({
                            ...profile,
                            personal_info: { ...profile.personal_info, github_url: e.target.value }
                          })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Skills Inventory */}
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Code size={15} color="var(--emerald-light)" /> Extracted Technical Skills ({totalSkillsCount})
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {Object.entries(technicalSkills).map(([category, skillsList]) => {
                        const isSoft = category === 'soft_skills';
                        const formattedCat = isSoft ? '🌟 SOFT SKILLS & CORE STRENGTHS' : category.replace(/_/g, ' ').toUpperCase();
                        const list = Array.isArray(skillsList) ? skillsList : [];
                        return (
                          <div key={category} style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '10px' }}>
                            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: isSoft ? '#7e22ce' : 'var(--cyan-light)', marginBottom: '6px' }}>
                              {formattedCat} ({list.length})
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                              {list.map((skill, sIdx) => (
                                <span
                                  key={sIdx}
                                  className={isSoft ? "badge badge-purple" : "badge badge-emerald"}
                                  style={{ fontSize: '0.74rem', padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                >
                                  {skill}
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveSkill(category, skill)}
                                    style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                                  >
                                    <X size={11} />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}

                      {/* Add Skill Form */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginTop: '6px' }}>
                        <select
                          id="skill-cat-select"
                          className="form-select"
                          style={{ width: 'auto' }}
                          value={newSkillCategory}
                          onChange={(e) => setNewSkillCategory(e.target.value)}
                        >
                          <option value="programming_languages">Languages</option>
                          <option value="frameworks_and_libraries">Frameworks</option>
                          <option value="ai_and_ml">AI & ML Tools</option>
                          <option value="databases">Databases</option>
                          <option value="tools_and_platforms">DevOps & Cloud</option>
                          <option value="soft_skills">🌟 Soft Skills & Strengths</option>
                        </select>

                        <input
                          id="add-skill-input"
                          className="form-input"
                          style={{ width: '220px' }}
                          placeholder={newSkillCategory === 'soft_skills' ? "New soft skill (e.g. Negotiation)..." : "New skill (e.g. PyTorch)..."}
                          value={newSkill}
                          onChange={(e) => setNewSkill(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddSkill();
                            }
                          }}
                        />

                        <button id="add-skill-btn" type="button" className="btn btn-secondary btn-sm" onClick={handleAddSkill}>
                          <Plus size={15} /> Add Skill
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: EXTRACTED PROJECTS & EXPERIENCE */}
              {activeSubTab === 'portfolio' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Extracted Projects */}
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <FolderGit2 size={15} color="var(--cyan-light)" /> Candidate Projects ({projectsList.length})
                    </div>
                    {projectsList.length === 0 ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic', padding: '12px' }}>
                        No projects parsed yet. Upload a PDF resume above to auto-populate projects.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {projectsList.map((proj, pIdx) => (
                          <div
                            key={pIdx}
                            style={{
                              background: 'rgba(255, 255, 255, 0.7)',
                              border: '1px solid var(--border-card)',
                              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
                              borderRadius: '10px',
                              padding: '14px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>
                                {proj.title}
                              </span>
                              {proj.live_url && (
                                <a href={proj.live_url} target="_blank" rel="noreferrer" style={{ fontSize: '0.75rem', color: 'var(--cyan-light)' }}>
                                  Live Demo
                                </a>
                              )}
                            </div>
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                              {proj.description}
                            </p>
                            {proj.tech_stack && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '8px' }}>
                                {proj.tech_stack.map((t, tIdx) => (
                                  <span key={tIdx} className="badge badge-indigo" style={{ fontSize: '0.7rem', padding: '2px 6px' }}>
                                    {t}
                                  </span>
                                ))}
                              </div>
                            )}
                            {proj.key_achievements && (
                              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {proj.key_achievements.map((ach, aIdx) => (
                                  <li key={aIdx}>{ach}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Extracted Experience */}
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Briefcase size={15} color="var(--emerald-light)" /> Work Experience ({experienceList.length})
                    </div>
                    {experienceList.length === 0 ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic', padding: '12px' }}>
                        No work experience parsed yet. Upload a PDF resume above to auto-populate experience.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {experienceList.map((exp, eIdx) => (
                          <div
                            key={eIdx}
                            style={{
                              background: 'rgba(255, 255, 255, 0.7)',
                              border: '1px solid var(--border-card)',
                              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
                              borderRadius: '10px',
                              padding: '14px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>
                                {exp.role} • <span style={{ color: 'var(--cyan-light)' }}>{exp.company}</span>
                              </span>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {exp.start_date} – {exp.end_date || 'Present'}
                              </span>
                            </div>
                            {exp.location && (
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)', marginBottom: '6px' }}>
                                📍 {exp.location}
                              </div>
                            )}
                            {exp.highlights && (
                              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                {exp.highlights.map((h, hIdx) => (
                                  <li key={hIdx}>{h}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: '12px',
          padding: '16px 24px',
          borderTop: '1px solid var(--border-subtle)',
          background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.4) 0%, rgba(255, 255, 255, 0.75) 100%)',
        }}>
          {typeof onClose === 'function' ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={loadProfile}
              disabled={saving || loading}
            >
              Discard Changes
            </button>
          )}

          <button
            id="save-profile-btn"
            type="button"
            className="btn btn-emerald"
            onClick={handleSave}
            disabled={saving || loading || !profile}
            style={{ padding: '8px 22px' }}
          >
            <Save size={16} />
            <span>{saving ? 'Saving...' : 'Save Profile Changes'}</span>
          </button>
        </div>

        {/* Security Warning Corner Toast Alert (Rendered directly into document.body - No Backdrop, No Blur, No Black) */}
        {securityModalData && typeof document !== 'undefined' && createPortal(
          <div
            id="security-warning-modal-overlay"
            style={{
              position: 'fixed',
              top: '24px',
              right: '24px',
              zIndex: 9999999,
              maxWidth: '440px',
              width: 'calc(100% - 48px)',
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              boxShadow: '0 20px 45px -10px rgba(15, 23, 42, 0.25), 0 0 0 1px rgba(239, 68, 68, 0.1)',
              overflow: 'hidden',
              animation: 'slideInRight 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            {/* Header */}
            <div style={{
              padding: '16px 18px 12px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              borderBottom: '1px solid #f1f5f9'
            }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
                border: '1px solid #fecaca',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <ShieldAlert size={20} color="#dc2626" />
              </div>
              <div style={{ flex: 1 }}>
                <h4 style={{
                  fontSize: '0.94rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  margin: 0
                }}>
                  {securityModalData.isSpellingNotice ? 'Possible Spelling Mistake' : 'Account Safety Limit Exceeded'}
                </h4>
                <p style={{
                  fontSize: '0.74rem',
                  color: '#64748b',
                  margin: 0
                }}>
                  {securityModalData.isSpellingNotice ? 'Verify roles & locations before saving' : 'Naukri anti-bot compliance notice'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSecurityModalData(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  borderRadius: '6px'
                }}
                title="Dismiss"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '14px 18px' }}>
              <div style={{
                padding: '10px 12px',
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '10px',
                marginBottom: '10px'
              }}>
                <p style={{
                  margin: 0,
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: '#b45309',
                  lineHeight: 1.4
                }}>
                  {securityModalData.isSpellingNotice
                    ? '⚠️ Spelling looks off. Please check carefully or click below to fix before saving:'
                    : (securityModalData.isRolesExcess || securityModalData.isLocationsExcess) && (securityModalData.isDailyCapExcess || securityModalData.isManualLimitExcess)
                      ? '⚠️ Select up to 3 roles/locations and numbers below 50 only due to security and account safety purpose.'
                      : (securityModalData.isRolesExcess || securityModalData.isLocationsExcess)
                        ? '⚠️ Select up to 3 target roles and 3 preferred locations only due to security and account safety purpose.'
                        : '⚠️ Select any number below 50 only due to security and account safety purpose only.'}
                </p>
              </div>

              {/* Breakdown */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                marginBottom: '12px'
              }}>
                {securityModalData.isSpellingNotice && (securityModalData.spellingCorrections || []).map((c, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '0.8rem', flexWrap: 'wrap' }}>
                    <span style={{ color: '#dc2626', textDecoration: 'line-through', fontWeight: 600 }}>{c.original}</span>
                    <span style={{
                      background: '#ecfdf5',
                      color: '#047857',
                      border: '1px solid #a7f3d0',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontWeight: 700,
                      fontSize: '0.78rem'
                    }}>
                      → {c.suggested}
                    </span>
                  </div>
                ))}
                {securityModalData.isDailyCapExcess && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                    <span style={{ color: '#475569' }}>Daily Application Cap:</span>
                    <span style={{
                      background: '#fef2f2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontWeight: 700,
                      fontSize: '0.78rem'
                    }}>
                      {securityModalData.dailyCap} (Max Safe: 50)
                    </span>
                  </div>
                )}
                {securityModalData.isManualLimitExcess && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                    <span style={{ color: '#475569' }}>Manual Discover Limit:</span>
                    <span style={{
                      background: '#fef2f2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontWeight: 700,
                      fontSize: '0.78rem'
                    }}>
                      {securityModalData.manualLimit} (Max Safe: 50)
                    </span>
                  </div>
                )}
                {securityModalData.isRolesExcess && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                    <span style={{ color: '#475569' }}>Target Job Roles:</span>
                    <span style={{
                      background: '#fef2f2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontWeight: 700,
                      fontSize: '0.78rem'
                    }}>
                      {securityModalData.rolesCount} (Max Safe: 3)
                    </span>
                  </div>
                )}
                {securityModalData.isLocationsExcess && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                    <span style={{ color: '#475569' }}>Preferred Locations:</span>
                    <span style={{
                      background: '#fef2f2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontWeight: 700,
                      fontSize: '0.78rem'
                    }}>
                      {securityModalData.locsCount} (Max Safe: 3)
                    </span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '8px'
              }}>
                {securityModalData.isSpellingNotice ? (
                  <>
                    <button
                      type="button"
                      id="security-modal-keep-spelling-btn"
                      onClick={handleKeepSpellingAndSave}
                      style={{
                        padding: '7px 14px',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#334155',
                        cursor: 'pointer'
                      }}
                    >
                      Keep As Typed & Save
                    </button>

                    <button
                      type="button"
                      id="security-modal-fix-spelling-btn"
                      onClick={handleFixSpellingAndSave}
                      style={{
                        padding: '7px 16px',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        borderRadius: '8px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                        color: '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: '0 2px 8px rgba(5, 150, 105, 0.3)'
                      }}
                    >
                      <Check size={14} strokeWidth={2.8} />
                      Fix Spelling & Save
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      id="security-modal-edit-manually-btn"
                      onClick={() => setSecurityModalData(null)}
                      style={{
                        padding: '7px 14px',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#334155',
                        cursor: 'pointer'
                      }}
                    >
                      Edit Manually
                    </button>

                    <button
                      type="button"
                      id="security-modal-auto-adjust-btn"
                      onClick={handleAutoAdjustAndSave}
                      style={{
                        padding: '7px 16px',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        borderRadius: '8px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                        color: '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: '0 2px 8px rgba(5, 150, 105, 0.3)'
                      }}
                    >
                      <Check size={14} strokeWidth={2.8} />
                      {(securityModalData.isRolesExcess || securityModalData.isLocationsExcess) && (securityModalData.isDailyCapExcess || securityModalData.isManualLimitExcess)
                        ? 'Auto-Adjust Safe Limits & Save'
                        : (securityModalData.isRolesExcess || securityModalData.isLocationsExcess)
                          ? 'Auto-Adjust to 3 & Save'
                          : 'Auto-Adjust to 50 & Save'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
  );

  if (inline) {
    return panelContent;
  }

  if (!isOpen) {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.78)',
        backdropFilter: 'blur(8px)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        overflowY: 'auto',
      }}
      onClick={() => {
        if (typeof onClose === 'function') onClose();
      }}
    >
      {panelContent}
    </div>
  );
}
