import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Star,
  MessageSquare,
  Sparkles,
  CheckCircle2,
  X,
  Send,
  Loader2,
  TrendingUp,
  Zap,
  Rocket,
  Activity,
  Brain
} from 'lucide-react';
import { api } from '../api';

const CATEGORIES = [
  { id: 'Auto-Pilot', label: '🚀 Autonomous Auto-Pilot Dispatcher', icon: Zap },
  { id: 'Job Discovery', label: '🎯 Multi-Source Job Discovery', icon: TrendingUp },
  { id: 'Profile Booster', label: '⚡ Daily Profile Booster (Resdex)', icon: Rocket },
  { id: 'Recruiter Tracker', label: '📊 Recruiter Telemetry & Tracking', icon: Activity },
  { id: 'Market Radar', label: '🧠 Market Radar & Skill Insights', icon: Brain },
];

const RATING_LABELS = {
  1: 'Needs serious work 😞',
  2: 'Could be improved 😐',
  3: 'Good / Helpful 🙂',
  4: 'Very Good! Highly Effective 😊',
  5: 'Loved it! Complete Game-Changer! 🤩',
};

export default function FeedbackModal({ isOpen, onClose, user, notify }) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [selectedCategories, setSelectedCategories] = useState(['Auto-Pilot']);
  const [comment, setComment] = useState('');
  const [canShowcase, setCanShowcase] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 640);

  const toggleCategory = (catId) => {
    setSelectedCategories((prev) => {
      if (prev.includes(catId)) {
        return prev.filter((id) => id !== catId);
      } else {
        return [...prev, catId];
      }
    });
  };

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchMyFeedback();
    }
  }, [isOpen]);

  const fetchMyFeedback = async () => {
    try {
      const res = await api.getFeedbackSummary();
      if (res?.my_feedback) {
        setIsEditMode(true);
        setRating(res.my_feedback.rating || 5);
        const raw = res.my_feedback.category || 'Auto-Pilot';
        const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
        const valid = parts.filter((p) => CATEGORIES.some((c) => c.id === p));
        setSelectedCategories(valid.length > 0 ? valid : ['Auto-Pilot']);
        setComment(res.my_feedback.comment || '');
        setCanShowcase(res.my_feedback.can_showcase ?? true);
      }
    } catch (err) {
      console.debug('Notice fetching feedback summary:', err);
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!comment.trim() || comment.trim().length < 3) {
      if (notify) notify('Please enter at least 3 characters for your feedback.', 'warning');
      return;
    }

    try {
      setIsSubmitting(true);
      await api.submitFeedback({
        rating,
        category: selectedCategories.length > 0 ? selectedCategories.join(', ') : 'General',
        comment: comment.trim(),
        can_showcase: canShowcase,
      });

      if (notify) {
        notify('🎉 Thank you! Your feedback has been recorded successfully.', 'success');
      }
      setIsEditMode(true);
      onClose();
    } catch (err) {
      if (notify) notify('Failed to submit feedback: ' + err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="feedback-modal-overlay"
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
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile ? '8px 10px 12px 10px' : '16px',
        overflow: 'hidden',
        boxSizing: 'border-box',
        overscrollBehavior: 'none',
      }}
    >
      <div
        className="feedback-modal-container"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '620px',
          height: isMobile ? 'calc(100dvh - 20px)' : 'auto',
          maxHeight: isMobile ? 'calc(100dvh - 20px)' : '90vh',
          background: '#ffffff',
          borderRadius: isMobile ? '14px' : '18px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.05)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
          boxSizing: 'border-box',
        }}
      >
        {/* Header - Clean Light Design */}
        <div style={{
          padding: isMobile ? '12px 14px' : '18px 24px',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
          flexShrink: 0,
          gap: isMobile ? '8px' : '12px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '8px' : '12px', minWidth: 0, flex: 1 }}>
            <div style={{
              width: isMobile ? '34px' : '38px',
              height: isMobile ? '34px' : '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 10px rgba(79, 70, 229, 0.25)',
              flexShrink: 0,
            }}>
              <MessageSquare size={isMobile ? 17 : 19} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <h2 style={{
                margin: 0,
                fontSize: isMobile ? '0.92rem' : '1.05rem',
                fontWeight: 800,
                color: '#0f172a',
                lineHeight: 1.25,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                {isEditMode ? 'Edit Your Review' : 'Share Feedback'}
              </h2>
              <p style={{
                margin: '2px 0 0',
                fontSize: isMobile ? '0.67rem' : '0.74rem',
                color: '#64748b',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                Empowering JAI's Autonomous Job Agent with your beta testing feedback
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              width: isMobile ? '30px' : '32px',
              height: isMobile ? '30px' : '32px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#64748b',
              flexShrink: 0,
              transition: 'all 0.15s ease',
            }}
            title="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Body & Pinned Footer inside Form */}
        <form
          onSubmit={handleSubmit}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            minHeight: 0,
          }}
        >
          {/* Scrollable Form Body */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              padding: isMobile ? '12px 14px' : '20px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: isMobile ? '14px' : '18px',
            }}
          >
            {isEditMode && (
              <div style={{
                padding: '8px 12px',
                borderRadius: '10px',
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                fontSize: isMobile ? '0.72rem' : '0.78rem',
                color: '#047857',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <CheckCircle2 size={15} color="#059669" style={{ flexShrink: 0 }} />
                <span>You have already submitted a review! Updating it below will refresh your testimonial.</span>
              </div>
            )}

            {/* Interactive Star Rating */}
            <div>
              <label style={{ display: 'block', fontSize: isMobile ? '0.78rem' : '0.84rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
                Overall Rating
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  {[1, 2, 3, 4, 5].map((starIndex) => {
                    const isFilled = (hoverRating || rating) >= starIndex;
                    return (
                      <button
                        key={starIndex}
                        type="button"
                        onClick={() => setRating(starIndex)}
                        onMouseEnter={() => setHoverRating(starIndex)}
                        onMouseLeave={() => setHoverRating(0)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: '2px',
                          cursor: 'pointer',
                          transform: isFilled ? 'scale(1.15)' : 'scale(1)',
                          transition: 'transform 0.12s ease',
                        }}
                      >
                        <Star
                          size={isMobile ? 24 : 28}
                          fill={isFilled ? '#f59e0b' : 'transparent'}
                          color={isFilled ? '#f59e0b' : '#cbd5e1'}
                        />
                      </button>
                    );
                  })}
                </div>
                <span style={{ fontSize: isMobile ? '0.74rem' : '0.82rem', fontWeight: 600, color: '#64748b' }}>
                  {RATING_LABELS[hoverRating || rating]}
                </span>
              </div>
            </div>

            {/* Category Selector - Technical Features (Multi-Select) */}
            <div>
              <label style={{ display: 'block', fontSize: isMobile ? '0.78rem' : '0.84rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
                What technical features stood out most?
              </label>
              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
                gap: isMobile ? '6px' : '8px',
              }}>
                {CATEGORIES.map((cat) => {
                  const isSelected = selectedCategories.includes(cat.id);
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: isMobile ? '8px 12px' : '9px 12px',
                        borderRadius: '10px',
                        fontSize: isMobile ? '0.74rem' : '0.78rem',
                        fontWeight: 600,
                        border: isSelected ? '1.5px solid #4f46e5' : '1.5px solid #e2e8f0',
                        background: isSelected ? '#eef2ff' : '#ffffff',
                        color: isSelected ? '#4338ca' : '#475569',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        textAlign: 'left',
                        boxShadow: isSelected ? '0 2px 6px rgba(79, 70, 229, 0.12)' : 'none',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <Icon size={15} color={isSelected ? '#4f46e5' : '#64748b'} style={{ flexShrink: 0 }} />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {cat.label}
                        </span>
                      </div>
                      <div style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '4px',
                        border: isSelected ? '1.5px solid #4f46e5' : '1.5px solid #cbd5e1',
                        background: isSelected ? '#4f46e5' : '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        transition: 'all 0.15s ease'
                      }}>
                        {isSelected && <CheckCircle2 size={12} color="#ffffff" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Review Comment Textarea */}
            <div>
              <label style={{ display: 'block', fontSize: isMobile ? '0.78rem' : '0.84rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
                Your Review / Experience
              </label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share your experience with JAI's Autonomous Job Agent: How was the resume tailoring? Did you receive recruiter callbacks? What can be enhanced?"
                rows={isMobile ? 3 : 4}
                required
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: isMobile ? '0.78rem' : '0.84rem',
                  color: '#0f172a',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                  outline: 'none',
                  lineHeight: 1.45,
                  transition: 'border-color 0.15s ease'
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = '#4f46e5'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = '#cbd5e1'; }}
              />
            </div>

            {/* Showcase Consent Checkbox */}
            <label style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              cursor: 'pointer',
              fontSize: isMobile ? '0.72rem' : '0.78rem',
              color: '#475569',
              userSelect: 'none',
            }}>
              <input
                type="checkbox"
                checked={canShowcase}
                onChange={(e) => setCanShowcase(e.target.checked)}
                style={{ marginTop: '2px', cursor: 'pointer', accentColor: '#4f46e5' }}
              />
              <span>
                Feature this review on JAI's Wall of Love &amp; beta tester testimonials.
              </span>
            </label>
          </div>

          {/* Pinned Action Buttons Footer */}
          <div style={{
            padding: isMobile ? '10px 14px' : '14px 24px',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '10px',
            flexShrink: 0,
            zIndex: 10,
          }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: isMobile ? '7px 14px' : '8px 16px',
                fontSize: isMobile ? '0.76rem' : '0.82rem',
                fontWeight: 600,
                borderRadius: '8px',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#475569',
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || comment.trim().length < 3}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: isMobile ? '7px 18px' : '8px 20px',
                fontSize: isMobile ? '0.76rem' : '0.82rem',
                fontWeight: 600,
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                color: '#ffffff',
                border: 'none',
                cursor: isSubmitting || comment.trim().length < 3 ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)',
                transition: 'all 0.15s ease'
              }}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Send size={14} />
                  <span>{isEditMode ? 'Update My Review' : 'Submit Review'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
