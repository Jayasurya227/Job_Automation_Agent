import React, { useState } from 'react';

/**
 * DonutChart - Pure React SVG Donut / Ring Chart
 * Zero-dependency, ultra-lightweight, and responsive.
 * Supports interactive slice hovering/tapping:
 * - Highlights active slice and dims others
 * - Dynamically updates center with Skill Name, Big Percentage, and Company Count.
 */
export default function DonutChart({
  data = [],
  centerValue = '',
  centerLabel = 'TOTAL',
  centerIcon: CenterIcon = null,
  size = 170,
  strokeWidth = 20,
  onClick = null,
  isActive = false,
  emptyColor = '#e2e8f0',
  hoveredIndex: externalHoveredIndex = null,
  onHoverIndex = null,
  valueUnit = 'JDs',
}) {
  const [internalHoveredIndex, setInternalHoveredIndex] = useState(null);
  const activeIndex = externalHoveredIndex !== null ? externalHoveredIndex : internalHoveredIndex;

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  // Calculate sum of values
  const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

  // Compute stroke dasharray and offset for each slice (Zero gap: all skills seamlessly attached)
  let accumulatedOffset = 0;
  const gap = 0; // Seamless attachment without white gaps between slices

  const slices = data.map((item, idx) => {
    const val = Number(item.value) || 0;
    const percentage = total > 0 ? val / total : 0;
    const rawStrokeLength = percentage * circumference;
    const adjustedLength = rawStrokeLength;
    
    const offset = accumulatedOffset;
    accumulatedOffset += rawStrokeLength;

    return {
      ...item,
      sliceIndex: idx,
      calculatedPercentage: Math.round(percentage * 100),
      displayPercentage: item.displayPercentage ?? item.percentage ?? Math.round(percentage * 100),
      strokeDasharray: `${adjustedLength} ${circumference - adjustedLength}`,
      strokeDashoffset: -offset,
    };
  });

  const activeSlice = activeIndex !== null && slices[activeIndex] ? slices[activeIndex] : null;

  const handleSliceHover = (idx) => {
    setInternalHoveredIndex(idx);
    if (onHoverIndex) onHoverIndex(idx);
  };

  const handleSliceLeave = () => {
    setInternalHoveredIndex(null);
    if (onHoverIndex) onHoverIndex(null);
  };

  const handleSliceClick = (idx, e) => {
    if (e) e.stopPropagation();
    const nextIdx = activeIndex === idx ? null : idx;
    setInternalHoveredIndex(nextIdx);
    if (onHoverIndex) onHoverIndex(nextIdx);
  };

  return (
    <div
      onClick={onClick}
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)',
        transform: isActive ? 'scale(1.03)' : 'scale(1)',
        userSelect: 'none',
      }}
      className="donut-chart-container"
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{
          transform: 'rotate(-90deg)', // Start slices at 12 o'clock
          overflow: 'visible',
        }}
      >
        {/* Background base ring */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="transparent"
          stroke={emptyColor}
          strokeWidth={strokeWidth}
          opacity={0.35}
        />

        {/* Dynamic color slices - crisp flat segments matching reference */}
        {total > 0 &&
          slices.map((slice, i) => {
            const isSliceActive = activeIndex === i;
            const isAnyActive = activeIndex !== null;

            return (
              <circle
                key={i}
                cx={center}
                cy={center}
                r={radius}
                fill="transparent"
                stroke={slice.color || '#3b82f6'}
                strokeWidth={isSliceActive ? strokeWidth + 5 : strokeWidth}
                strokeDasharray={slice.strokeDasharray}
                strokeDashoffset={slice.strokeDashoffset}
                strokeLinecap="butt"
                opacity={isAnyActive ? (isSliceActive ? 1 : 0.35) : 1}
                style={{
                  cursor: 'pointer',
                  transition: 'stroke-width 0.22s ease, opacity 0.22s ease, filter 0.22s ease',
                  filter: isSliceActive ? `drop-shadow(0 0 8px ${slice.color}aa)` : 'none',
                }}
                onMouseEnter={() => handleSliceHover(i)}
                onMouseLeave={handleSliceLeave}
                onClick={(e) => handleSliceClick(i, e)}
                onTouchStart={(e) => handleSliceClick(i, e)}
              >
                <title>{slice.label}: {slice.displayPercentage}% ({slice.value} {slice.valueUnit || valueUnit})</title>
              </circle>
            );
          })}
      </svg>

      {/* Center Metric & Label (Matches reference image exact design) */}
      <div
        style={{
          position: 'absolute',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          pointerEvents: 'none',
          padding: '6px',
          width: size - strokeWidth * 2 - 8,
        }}
      >
        {activeSlice ? (
          // Hovered / Tapped State: Big Percentage appears on tap/hover, with Skill label and JD count
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', animation: 'fadeIn 0.15s ease' }}>
            <span
              style={{
                fontSize: '1.45rem',
                fontWeight: 900,
                color: activeSlice.color || '#059669',
                lineHeight: 1.1,
                letterSpacing: '-0.02em',
              }}
            >
              {activeSlice.displayPercentage}%
            </span>
            <span
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#0f172a',
                maxWidth: '110px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                lineHeight: 1.2,
                marginTop: '2px',
                textTransform: 'uppercase',
                letterSpacing: '0.02em',
              }}
            >
              {activeSlice.label}
            </span>
            <span
              style={{
                fontSize: '0.64rem',
                fontWeight: 600,
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                marginTop: '1px',
              }}
            >
              {activeSlice.value} {activeSlice.valueUnit || valueUnit}
            </span>
          </div>
        ) : (
          // Default Idle State: Exact match to image 2 (Icon + Number + TOTAL)
          <>
            {CenterIcon && (
              <div style={{ marginBottom: '2px', color: '#64748b' }}>
                <CenterIcon size={20} />
              </div>
            )}
            <span
              style={{
                fontSize: size > 160 ? '1.50rem' : '1.30rem',
                fontWeight: 800,
                color: '#0f172a',
                lineHeight: 1.1,
                letterSpacing: '-0.03em',
              }}
            >
              {centerValue !== '' ? centerValue : total}
            </span>
            {centerLabel && (
              <span
                style={{
                  fontSize: '0.64rem',
                  fontWeight: 700,
                  color: '#64748b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.10em',
                  marginTop: '2px',
                }}
              >
                {centerLabel}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
