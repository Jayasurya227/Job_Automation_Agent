import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, 
  RefreshCw, 
  TrendingUp, 
  AlertTriangle, 
  Zap, 
  Sparkles, 
  Briefcase, 
  CheckCircle2, 
  Flame, 
  Snowflake, 
  ShieldAlert,
  ArrowRight,
  BarChart3,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { api } from '../api';
import DonutChart from './DonutChart';

export default function MarketRadarModal({ isOpen, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeGraph, setActiveGraph] = useState(null); // 'gaps' | 'roles'
  const [hoveredSkillIndex, setHoveredSkillIndex] = useState(null); // Interactive hover for Sub-feature 1
  const [hoveredGapIndex, setHoveredGapIndex] = useState(null); // Interactive hover for Sub-feature 2
  const [hoveredRoleIndex, setHoveredRoleIndex] = useState(null); // Interactive hover for Sub-feature 3
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 640);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Fetch report
  const fetchRadarData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMarketRadarInsights();
      if (!res) throw new Error('No response from server');
      setData(res);
    } catch (err) {
      console.error('Error fetching market radar insights:', err);
      setError(err?.message || 'Failed to connect to backend server on port 8000');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchRadarData();
    }
  }, [isOpen]);

  // Escape key listener
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // 20 High-Contrast Alternating Colors (Cool / Warm / Cool / Warm) so adjacent slices stand out with maximum clarity
  const SKILL_COLORS = [
    '#2563eb', // 1. Royal Blue (Cool)
    '#ea580c', // 2. Vibrant Orange (Warm)
    '#059669', // 3. Emerald Green (Cool)
    '#c026d3', // 4. Magenta Fuchsia (Warm)
    '#4338ca', // 5. Deep Indigo (Cool)
    '#d97706', // 6. Golden Amber (Warm)
    '#0891b2', // 7. Ocean Cyan (Cool)
    '#dc2626', // 8. Crimson Red (Warm)
    '#7c3aed', // 9. Electric Violet (Cool)
    '#f43f5e', // 10. Coral Pink (Warm)
    '#15803d', // 11. Forest Green (Cool)
    '#f59e0b', // 12. Sunset Gold (Warm)
    '#334155', // 13. Slate Charcoal (Neutral Dark)
    '#e11d48', // 14. Rose Berry (Warm)
    '#0284c7', // 15. Sky Aqua (Cool)
    '#f97316', // 16. Bright Tangerine (Warm)
    '#9333ea', // 17. Purple Orchid (Cool)
    '#65a30d', // 18. Fresh Lime (Warm Green)
    '#0f766e', // 19. Deep Teal (Cool)
    '#be123c'  // 20. Ruby Wine (Warm)
  ];
  // 10 High-Contrast Alternating Colors (Cool / Warm / Cool / Warm) so adjacent slices stand out with maximum clarity
  const GAP_COLORS = [
    '#dc2626', // 1. Crimson Red (Warm)
    '#0284c7', // 2. Sky Ocean Blue (Cool)
    '#ea580c', // 3. Vibrant Orange (Warm)
    '#7c3aed', // 4. Electric Violet (Cool)
    '#059669', // 5. Emerald Green (Cool)
    '#c026d3', // 6. Magenta Fuchsia (Warm)
    '#0891b2', // 7. Deep Cyan (Cool)
    '#d97706', // 8. Golden Amber (Warm)
    '#4338ca', // 9. Deep Indigo (Cool)
    '#be123c', // 10. Ruby Wine (Warm)
  ];
  // 10 High-Contrast Alternating Colors (Cool / Warm / Cool / Warm) so adjacent slices stand out with maximum clarity
  const ROLE_COLORS = [
    '#4f46e5', // 1. Deep Indigo (Cool)
    '#ea580c', // 2. Vibrant Orange (Warm)
    '#0891b2', // 3. Ocean Cyan (Cool)
    '#c026d3', // 4. Fuchsia Magenta (Warm)
    '#059669', // 5. Emerald Green (Cool)
    '#dc2626', // 6. Crimson Red (Warm)
    '#2563eb', // 7. Royal Blue (Cool)
    '#d97706', // 8. Golden Amber (Warm)
    '#7c3aed', // 9. Electric Violet (Cool)
    '#f43f5e', // 10. Coral Pink (Warm)
  ];

  const skillsChartData = (data?.in_demand_skills || []).slice(0, 20).map((item, i) => ({
    label: item.skill,
    value: item.demand_count,
    displayPercentage: item.demand_percentage,
    color: SKILL_COLORS[i % SKILL_COLORS.length],
  }));

  const totalGapsImpact = (data?.skill_gap_alerts || []).reduce((acc, g) => acc + (g.rejection_impact_count || 0), 0);

  const gapsChartData = (data?.skill_gap_alerts || []).slice(0, 10).map((item, i) => {
    const pct = totalGapsImpact > 0 ? Math.round((item.rejection_impact_count / totalGapsImpact) * 100) : 0;
    return {
      label: item.missing_skill,
      value: item.rejection_impact_count,
      displayPercentage: pct,
      color: GAP_COLORS[i % GAP_COLORS.length],
      urgency: item.urgency || (item.rejection_impact_count >= 3 ? 'High' : 'Medium'),
      sampleCompanies: item.sample_companies || [],
      valueUnit: 'Roles',
    };
  });

  const totalAppliedSum = (data?.role_velocity || []).reduce((acc, r) => acc + (r.total_applied || 0), 0);

  const rolesChartData = (data?.role_velocity || []).slice(0, 10).map((item, i) => {
    const pct = totalAppliedSum > 0 ? Math.round((item.total_applied / totalAppliedSum) * 100) : 0;
    return {
      label: item.role_name,
      value: item.total_applied,
      displayPercentage: pct,
      color: ROLE_COLORS[i % ROLE_COLORS.length],
      viewedCount: item.viewed_count || 0,
      shortlistedCount: item.shortlisted_count || 0,
      viewRate: item.view_rate_pct || 0,
      shortlistRate: item.shortlist_rate_pct || 0,
      heatStatus: item.heat_status || '',
      valueUnit: 'Apps',
    };
  });

  return createPortal(
    <div
      className="market-radar-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: isMobile ? '100dvh' : '100vh',
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 99999,
        padding: isMobile ? '8px 10px 12px 10px' : '16px',
        overflow: 'hidden',
        boxSizing: 'border-box',
        overscrollBehavior: 'none',
      }}
    >
      <div
        className="market-radar-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '860px',
          height: isMobile ? 'calc(100dvh - 20px)' : 'auto',
          maxHeight: isMobile ? 'calc(100dvh - 20px)' : '90vh',
          backgroundColor: '#ffffff',
          borderRadius: isMobile ? '14px' : '16px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'fadeIn 0.15s ease-out',
          boxSizing: 'border-box',
        }}
      >
        {/* Header */}
        <div style={{
          padding: isMobile ? '12px 14px' : '18px 24px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
          gap: isMobile ? '8px' : '16px',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '8px' : '10px', minWidth: 0, flex: 1 }}>
            <div style={{
              width: isMobile ? '34px' : '38px',
              height: isMobile ? '34px' : '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 10px rgba(5, 150, 105, 0.25)',
              flexShrink: 0
            }}>
              <TrendingUp size={isMobile ? 18 : 20} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <h3 style={{
                  margin: 0,
                  fontSize: isMobile ? '0.86rem' : '1.05rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.25,
                }}>
                  Hiring Trends & In-Demand Skills
                </h3>
                <span style={{
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: '9999px',
                  background: '#ecfdf5',
                  color: '#047857',
                  border: '1px solid #a7f3d0',
                  whiteSpace: 'nowrap'
                }}>
                  Zero Hallucination
                </span>
              </div>
              <p style={{
                margin: '2px 0 0',
                fontSize: isMobile ? '0.66rem' : '0.74rem',
                color: '#64748b',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                Real-time insights derived from {data?.total_analyzed_applications ?? 0} applied jobs and candidate outcomes
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '6px' : '8px', flexShrink: 0 }}>
            <button
              onClick={fetchRadarData}
              disabled={loading}
              title="Refresh Analytics"
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: isMobile ? '6px 8px' : '6px 10px',
                color: '#475569',
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: isMobile ? '0.70rem' : '0.75rem',
                fontWeight: 600,
                transition: 'all 0.15s ease',
                flexShrink: 0
              }}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin text-emerald-600' : ''} />
              {!isMobile && <span>Refresh</span>}
            </button>
            <button
              onClick={onClose}
              title="Close modal"
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: isMobile ? '6px' : '6px',
                color: '#475569',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>



        {/* Body Content */}
        <div style={{
          padding: isMobile ? '12px 12px' : '20px 24px',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: isMobile ? '14px' : '20px'
        }}>
          {loading ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '280px',
              gap: '12px',
              color: '#64748b'
            }}>
              <RefreshCw size={28} className="animate-spin text-emerald-600" />
              <span style={{ fontSize: '0.86rem', fontWeight: 500 }}>
                Analyzing applied jobs & recruiter outcomes...
              </span>
            </div>
          ) : error ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '260px',
              gap: '12px',
              color: '#dc2626',
              textAlign: 'center',
              padding: '20px'
            }}>
              <AlertTriangle size={32} />
              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>
                Cannot Connect to Backend Server
              </div>
              <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b', maxWidth: '380px', lineHeight: 1.4 }}>
                The FastAPI backend server is currently unreachable. Please ensure the backend service is running.
              </p>
              <button
                type="button"
                onClick={fetchRadarData}
                style={{
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '7px 16px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginTop: '6px'
                }}
              >
                <RefreshCw size={13} />
                <span>Retry Connection</span>
              </button>
            </div>
          ) : !data ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
              No analytics data available yet. Run discovery to populate market intelligence.
            </div>
          ) : (
            <>
              {/* 3 Circular Donut Graphs Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: '16px',
                width: '100%',
              }}>
                {/* 1. Market Skills Donut Card (Interactive Slices & Legend) */}
                <div
                  className="radar-donut-card"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '16px',
                    padding: '16px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '12px',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                  }}
                >
                  {/* Card Header */}
                  <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: '3px', padding: '0 4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#047857' }}>
                          <BarChart3 size={15} />
                        </div>
                        <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Market Skills
                        </span>
                      </div>
                      <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                        In-Demand
                      </span>
                    </div>
                    <p style={{ margin: '2px 0 0 34px', fontSize: '0.68rem', color: '#64748b', lineHeight: 1.25 }}>
                      Top technologies companies are actively hiring for right now
                    </p>
                  </div>

                  {/* Interactive Donut Chart (Matches Reference Image 2: Icon + Number + TOTAL) */}
                  <DonutChart
                    data={skillsChartData}
                    hoveredIndex={hoveredSkillIndex}
                    onHoverIndex={setHoveredSkillIndex}
                    centerValue={data?.total_analyzed_jobs ?? 0}
                    centerLabel="TOTAL"
                    centerIcon={BarChart3}
                    size={160}
                    strokeWidth={20}
                  />

                  {/* In the graph: Right beside each color with small font size, all 20 skills names */}
                  <div
                    style={{
                      width: '100%',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: '4px 6px',
                      padding: '4px 2px',
                    }}
                  >
                    {skillsChartData.map((item, index) => {
                      const isSelected = hoveredSkillIndex === index;
                      return (
                        <div
                          key={index}
                          onClick={() => setHoveredSkillIndex(isSelected ? null : index)}
                          onMouseEnter={() => setHoveredSkillIndex(index)}
                          onMouseLeave={() => setHoveredSkillIndex(null)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            cursor: 'pointer',
                            padding: '3px 4px',
                            borderRadius: '5px',
                            background: isSelected ? `${item.color}15` : 'transparent',
                            transition: 'all 0.15s ease',
                            userSelect: 'none',
                          }}
                          title={`${item.label}: ${item.displayPercentage}% (${item.value} JDs)`}
                        >
                          {/* The color */}
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              borderRadius: '50%',
                              backgroundColor: item.color,
                              flexShrink: 0,
                              boxShadow: isSelected ? `0 0 6px ${item.color}` : 'none',
                              transform: isSelected ? 'scale(1.3)' : 'scale(1)',
                              transition: 'transform 0.15s ease',
                            }}
                          />

                          {/* Right beside the color: skill name in small font size */}
                          <span
                            style={{
                              fontSize: '0.67rem',
                              fontWeight: isSelected ? 800 : 600,
                              color: isSelected ? item.color : '#334155',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              lineHeight: 1.2,
                              flex: 1,
                            }}
                          >
                            {item.label}
                          </span>

                          {/* Tapping reveals percentage right beside the skill name */}
                          {isSelected && (
                            <span
                              style={{
                                fontSize: '0.64rem',
                                fontWeight: 800,
                                color: item.color,
                                flexShrink: 0,
                                background: `${item.color}20`,
                                padding: '1px 4px',
                                borderRadius: '4px',
                                animation: 'fadeIn 0.12s ease',
                              }}
                            >
                              {item.displayPercentage}%
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Skill-Gap Rejection Radar Donut Card */}
                <div
                  className="radar-donut-card"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '16px',
                    padding: '16px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '12px',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                  }}
                >
                  {/* Card Header */}
                  <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: '3px', padding: '0 4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
                          <ShieldAlert size={15} />
                        </div>
                        <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Missing Skills
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {data?.skill_gap_alerts?.length > 0 ? (
                          <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca' }}>
                            {data.skill_gap_alerts.length} Gaps
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                            0 Gaps
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveGraph(activeGraph === 'gaps' ? null : 'gaps')}
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 750,
                            padding: '3px 9px',
                            borderRadius: '9999px',
                            background: activeGraph === 'gaps' ? '#dc2626' : '#fef2f2',
                            color: activeGraph === 'gaps' ? '#ffffff' : '#dc2626',
                            border: '1px solid ' + (activeGraph === 'gaps' ? '#dc2626' : '#fecaca'),
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {activeGraph === 'gaps' ? 'Hide Details' : 'View Details'}
                        </button>
                      </div>
                    </div>
                    <p style={{ margin: '2px 0 0 34px', fontSize: '0.68rem', color: '#64748b', lineHeight: 1.25 }}>
                      Skills holding back your interview shortlists & offers
                    </p>
                  </div>

                  {/* Interactive Donut Chart for Missing Skills */}
                  <DonutChart
                    data={gapsChartData}
                    hoveredIndex={hoveredGapIndex}
                    onHoverIndex={setHoveredGapIndex}
                    centerValue={data?.skill_gap_alerts?.length || 0}
                    centerLabel="MISSING SKILLS"
                    centerIcon={ShieldAlert}
                    size={160}
                    strokeWidth={20}
                    valueUnit="Roles"
                    isActive={activeGraph === 'gaps'}
                    onClick={() => setActiveGraph(activeGraph === 'gaps' ? null : 'gaps')}
                  />

                  {/* Inline Interactive Missing Skills List / Legend */}
                  {gapsChartData.length === 0 ? (
                    <div style={{
                      width: '100%',
                      padding: '12px 10px',
                      borderRadius: '8px',
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#047857', fontWeight: 700, fontSize: '0.74rem' }}>
                        <CheckCircle2 size={14} />
                        <span>Zero Skill Gaps Detected</span>
                      </div>
                      <span style={{ fontSize: '0.66rem', color: '#065f46' }}>
                        Your skills match all applied job postings!
                      </span>
                    </div>
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        padding: '2px',
                        maxHeight: '260px',
                        overflowY: 'auto',
                        WebkitOverflowScrolling: 'touch',
                      }}
                    >
                      {gapsChartData.map((item, index) => {
                        const isSelected = hoveredGapIndex === index;
                        return (
                          <div
                            key={index}
                            onClick={() => setHoveredGapIndex(isSelected ? null : index)}
                            onMouseEnter={() => setHoveredGapIndex(index)}
                            onMouseLeave={() => setHoveredGapIndex(null)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '4px 6px',
                              borderRadius: '6px',
                              background: isSelected ? `${item.color}15` : '#f8fafc',
                              border: `1px solid ${isSelected ? item.color : '#f1f5f9'}`,
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                              userSelect: 'none',
                            }}
                            title={`${item.label}: Missing in ${item.value} companies (${item.sampleCompanies?.join(', ') || 'N/A'})`}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                              <span
                                style={{
                                  width: '7px',
                                  height: '7px',
                                  borderRadius: '50%',
                                  backgroundColor: item.color,
                                  flexShrink: 0,
                                  boxShadow: isSelected ? `0 0 6px ${item.color}` : 'none',
                                  transform: isSelected ? 'scale(1.3)' : 'scale(1)',
                                  transition: 'transform 0.15s ease',
                                }}
                              />
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: isSelected ? 800 : 700,
                                  color: isSelected ? item.color : '#1e293b',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.label}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                              <span
                                style={{
                                  fontSize: '0.62rem',
                                  fontWeight: 700,
                                  color: item.color,
                                  background: `${item.color}15`,
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  border: `1px solid ${item.color}35`,
                                }}
                              >
                                {item.value} {item.value === 1 ? 'Role' : 'Roles'}
                              </span>
                              {isSelected && (
                                <span
                                  style={{
                                    fontSize: '0.62rem',
                                    fontWeight: 800,
                                    color: item.color,
                                    background: `${item.color}20`,
                                    padding: '1px 4px',
                                    borderRadius: '4px',
                                    animation: 'fadeIn 0.12s ease',
                                  }}
                                >
                                  {item.displayPercentage}%
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 3. Winning Roles Donut Card */}
                <div
                  className="radar-donut-card"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '16px',
                    padding: '16px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '12px',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                  }}
                >
                  {/* Card Header */}
                  <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: '3px', padding: '0 4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#eef2ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5' }}>
                          <Zap size={15} />
                        </div>
                        <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Winning Roles
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', background: '#eef2ff', color: '#4f46e5', border: '1px solid #c7d2fe' }}>
                          Top Converting
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveGraph(activeGraph === 'roles' ? null : 'roles')}
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 750,
                            padding: '3px 9px',
                            borderRadius: '9999px',
                            background: activeGraph === 'roles' ? '#4f46e5' : '#eef2ff',
                            color: activeGraph === 'roles' ? '#ffffff' : '#4f46e5',
                            border: '1px solid ' + (activeGraph === 'roles' ? '#4f46e5' : '#c7d2fe'),
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {activeGraph === 'roles' ? 'Hide Details' : 'View Details'}
                        </button>
                      </div>
                    </div>
                    <p style={{ margin: '2px 0 0 34px', fontSize: '0.68rem', color: '#64748b', lineHeight: 1.25 }}>
                      Job roles generating the fastest recruiter views and interview callbacks
                    </p>
                  </div>

                  {/* Interactive Donut Chart for Winning Roles */}
                  <DonutChart
                    data={rolesChartData}
                    hoveredIndex={hoveredRoleIndex}
                    onHoverIndex={setHoveredRoleIndex}
                    centerValue={rolesChartData.length || 0}
                    centerLabel="TOP ROLES"
                    centerIcon={Zap}
                    size={160}
                    strokeWidth={20}
                    valueUnit="Apps"
                    isActive={activeGraph === 'roles'}
                    onClick={() => setActiveGraph(activeGraph === 'roles' ? null : 'roles')}
                  />

                  {/* Rank-wise Top 10 Jobs List under Donut Chart */}
                  {rolesChartData.length === 0 ? (
                    <div style={{
                      width: '100%',
                      padding: '12px 10px',
                      borderRadius: '8px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      textAlign: 'center',
                      fontSize: '0.72rem',
                      color: '#64748b',
                    }}>
                      No applied roles data available yet.
                    </div>
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        padding: '2px',
                        maxHeight: '260px',
                        overflowY: 'auto',
                        WebkitOverflowScrolling: 'touch',
                      }}
                    >
                      {rolesChartData.map((item, index) => {
                        const isSelected = hoveredRoleIndex === index;
                        const isWinning = item.shortlistRate >= 20 || (item.heatStatus && item.heatStatus.includes('High'));
                        return (
                          <div
                            key={index}
                            onClick={() => setHoveredRoleIndex(isSelected ? null : index)}
                            onMouseEnter={() => setHoveredRoleIndex(index)}
                            onMouseLeave={() => setHoveredRoleIndex(null)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '4px 6px',
                              borderRadius: '6px',
                              background: isSelected ? `${item.color}15` : '#f8fafc',
                              border: `1px solid ${isSelected ? item.color : '#f1f5f9'}`,
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                              userSelect: 'none',
                            }}
                            title={`${item.label}: ${item.value} applied, ${item.viewedCount} viewed (${item.viewRate}%), ${item.shortlistedCount} shortlisted (${item.shortlistRate}%)`}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                              <span style={{
                                fontSize: '0.62rem',
                                fontWeight: 800,
                                color: isSelected ? item.color : '#64748b',
                                minWidth: '16px',
                              }}>
                                #{index + 1}
                              </span>
                              <span
                                style={{
                                  width: '7px',
                                  height: '7px',
                                  borderRadius: '50%',
                                  backgroundColor: item.color,
                                  flexShrink: 0,
                                  boxShadow: isSelected ? `0 0 6px ${item.color}` : 'none',
                                  transform: isSelected ? 'scale(1.3)' : 'scale(1)',
                                  transition: 'transform 0.15s ease',
                                }}
                              />
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: isSelected ? 800 : 700,
                                  color: isSelected ? item.color : '#1e293b',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.label}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                              <span
                                style={{
                                  fontSize: '0.62rem',
                                  fontWeight: 700,
                                  color: isWinning ? '#b45309' : item.color,
                                  background: isWinning ? '#fffbeb' : `${item.color}15`,
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  border: `1px solid ${isWinning ? '#fde68a' : item.color + '35'}`,
                                }}
                              >
                                {item.shortlistRate > 0 ? `🔥 ${item.shortlistRate}% Shortlist` : (item.viewRate > 0 ? `⚡ ${item.viewRate}% Views` : `${item.value} Apps`)}
                              </span>
                              {isSelected && (
                                <span
                                  style={{
                                    fontSize: '0.62rem',
                                    fontWeight: 800,
                                    color: item.color,
                                    background: `${item.color}20`,
                                    padding: '1px 4px',
                                    borderRadius: '4px',
                                    animation: 'fadeIn 0.12s ease',
                                  }}
                                >
                                  {item.displayPercentage}%
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Interactive Detail Drawer: Opens smoothly when any graph is clicked */}
              {activeGraph && (
                <div style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '16px',
                  padding: '20px',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.05)',
                  animation: 'fadeIn 0.2s ease-out',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}>
                  {/* Drawer Header with Close Button */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.96rem', color: '#0f172a' }}>
                        {activeGraph === 'gaps' && '⚠️ Missing Skills & Rejection Analysis'}
                        {activeGraph === 'roles' && '⚡ Winning Roles & Conversion Velocity'}
                      </span>
                    </div>
                    <button
                      onClick={() => setActiveGraph(null)}
                      title="Hide details"
                      style={{
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        padding: '4px 8px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        color: '#64748b',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <X size={13} />
                      <span>Hide Details</span>
                    </button>
                  </div>

                  {/* 2. Gaps Detail View */}
                  {activeGraph === 'gaps' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748b' }}>
                        Exact missing skills identified across applications that were marked 'Not Shortlisted' or stalled without recruiter response.
                      </p>
                      {data.skill_gap_alerts.length === 0 ? (
                        <div style={{
                          padding: '24px',
                          textAlign: 'center',
                          background: '#f0fdf4',
                          border: '1px solid #86efac',
                          borderRadius: '12px',
                          color: '#047857'
                        }}>
                          <CheckCircle2 size={30} style={{ margin: '0 auto 6px' }} />
                          <div style={{ fontWeight: 700, fontSize: '0.90rem' }}>Zero Skill Gaps Detected!</div>
                          <p style={{ fontSize: '0.74rem', color: '#065f46', margin: '4px 0 0' }}>
                            Your candidate skills align with target postings. Keep applying to maintain callback velocity.
                          </p>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {data.skill_gap_alerts.map((gap, idx) => {
                            const isHovered = hoveredGapIndex === idx;
                            const isHighUrgency = (gap.rejection_impact_count >= 3) || gap.urgency === 'High';
                            return (
                              <div
                                key={idx}
                                onMouseEnter={() => setHoveredGapIndex(idx)}
                                onMouseLeave={() => setHoveredGapIndex(null)}
                                style={{
                                  background: isHovered ? '#fff1f2' : '#ffffff',
                                  border: `1.5px solid ${isHovered ? '#dc2626' : (isHighUrgency ? '#fca5a5' : '#fed7aa')}`,
                                  borderRadius: '12px',
                                  padding: '14px 16px',
                                  boxShadow: isHovered ? '0 4px 12px rgba(220, 38, 38, 0.12)' : '0 2px 4px rgba(0, 0, 0, 0.03)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '10px',
                                  transition: 'all 0.18s ease',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{
                                      width: '24px',
                                      height: '24px',
                                      borderRadius: '50%',
                                      background: isHighUrgency ? '#fef2f2' : '#fffbeb',
                                      color: isHighUrgency ? '#dc2626' : '#b45309',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '0.75rem',
                                      fontWeight: 800,
                                      border: `1px solid ${isHighUrgency ? '#fecaca' : '#fde68a'}`
                                    }}>
                                      #{idx + 1}
                                    </span>
                                    <span style={{ fontSize: '0.94rem', fontWeight: 800, color: '#0f172a' }}>
                                      {gap.missing_skill}
                                    </span>
                                    <span style={{
                                      fontSize: '0.64rem',
                                      fontWeight: 700,
                                      padding: '2px 7px',
                                      borderRadius: '9999px',
                                      background: isHighUrgency ? '#fef2f2' : '#fffbeb',
                                      color: isHighUrgency ? '#dc2626' : '#b45309',
                                      border: `1px solid ${isHighUrgency ? '#fecaca' : '#fde68a'}`
                                    }}>
                                      {isHighUrgency ? '🔥 High Urgency' : '⚠️ Moderate Urgency'}
                                    </span>
                                  </div>

                                  <span style={{
                                    fontSize: '0.70rem',
                                    fontWeight: 700,
                                    padding: '3px 10px',
                                    borderRadius: '9999px',
                                    background: '#fef2f2',
                                    color: '#dc2626',
                                    border: '1px solid #fecaca'
                                  }}>
                                    Missing in {gap.rejection_impact_count} {gap.rejection_impact_count === 1 ? 'Company' : 'Companies'}
                                  </span>
                                </div>

                                {gap.sample_companies && gap.sample_companies.length > 0 && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>Sample Affected Companies:</span>
                                    {gap.sample_companies.map((co, cIdx) => (
                                      <span
                                        key={cIdx}
                                        style={{
                                          fontSize: '0.68rem',
                                          fontWeight: 600,
                                          padding: '2px 8px',
                                          borderRadius: '6px',
                                          background: '#f8fafc',
                                          color: '#334155',
                                          border: '1px solid #e2e8f0'
                                        }}
                                      >
                                        {co}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {/* Actionable Fix to Bridge the Gap */}
                                <div style={{
                                  background: '#f8fafc',
                                  borderLeft: `3px solid ${isHighUrgency ? '#dc2626' : '#f59e0b'}`,
                                  padding: '7px 12px',
                                  borderRadius: '0 8px 8px 0',
                                  fontSize: '0.72rem',
                                  color: '#334155',
                                  lineHeight: 1.4
                                }}>
                                  <span style={{ fontWeight: 700, color: isHighUrgency ? '#dc2626' : '#b45309' }}>💡 Action to Unlock Interviews: </span>
                                  Feature 1 project or hands-on repo demonstrating <strong>{gap.missing_skill}</strong> in your technical skills and resume summary to bypass ATS rejection filters.
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. Roles Detail View */}
                  {activeGraph === 'roles' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748b' }}>
                        Shows which job categories generate the fastest recruiter views and shortlist conversions.
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {data.role_velocity.map((role, idx) => (
                          <div
                            key={idx}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #e2e8f0',
                              borderRadius: '12px',
                              padding: '12px 16px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{
                                  width: '10px',
                                  height: '10px',
                                  borderRadius: '50%',
                                  background: ROLE_COLORS[idx % ROLE_COLORS.length],
                                  display: 'inline-block'
                                }} />
                                <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>
                                  {role.role_name}
                                </span>
                              </div>
                              <span style={{
                                fontSize: '0.70rem',
                                fontWeight: 700,
                                padding: '3px 8px',
                                borderRadius: '9999px',
                                background: role.heat_status.includes('High') ? '#fffbeb' : '#f8fafc',
                                color: role.heat_status.includes('High') ? '#b45309' : '#64748b',
                                border: `1px solid ${role.heat_status.includes('High') ? '#fde68a' : '#e2e8f0'}`
                              }}>
                                {role.heat_status}
                              </span>
                            </div>

                            <div style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(3, 1fr)',
                              gap: '8px',
                              background: '#f8fafc',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              fontSize: '0.74rem'
                            }}>
                              <div>
                                <span style={{ color: '#64748b' }}>Applied: </span>
                                <span style={{ fontWeight: 700, color: '#0f172a' }}>{role.total_applied}</span>
                              </div>
                              <div>
                                <span style={{ color: '#64748b' }}>Viewed: </span>
                                <span style={{ fontWeight: 700, color: '#047857' }}>{role.viewed_count} ({role.view_rate_pct}%)</span>
                              </div>
                              <div>
                                <span style={{ color: '#64748b' }}>Shortlisted: </span>
                                <span style={{ fontWeight: 700, color: '#b45309' }}>{role.shortlisted_count} ({role.shortlist_rate_pct}%)</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}


            </>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: isMobile ? '10px 14px' : '12px 24px',
          borderTop: '1px solid #f1f5f9',
          backgroundColor: '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: isMobile ? '0.66rem' : '0.72rem',
          color: '#94a3b8',
          flexShrink: 0,
          zIndex: 10,
        }}>
          <span style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            marginRight: '8px',
            maxWidth: isMobile ? '160px' : 'none'
          }}>
            Deterministic AI Analytics • Zero Password Requirement
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            style={{
              padding: isMobile ? '7px 22px' : '6px 18px',
              borderRadius: '8px',
              fontSize: isMobile ? '0.80rem' : '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
              boxShadow: isMobile ? '0 1px 4px rgba(0,0,0,0.08)' : 'none'
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
