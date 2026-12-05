// After Effects AI Agent - React Panel UI (Dark Elegant Theme)

import React, { useState, useEffect, useRef } from 'react';

// Custom Spinner component
const Spinner = ({ size = 'S', color = '#ffd700', style }: { size?: 'S' | 'M' | 'L'; color?: string; style?: React.CSSProperties }) => (
  <svg style={{ width: size === 'S' ? 16 : size === 'M' ? 24 : 32, height: size === 'S' ? 16 : size === 'M' ? 24 : 32, ...style }} viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="10" stroke={color} strokeWidth="3" strokeLinecap="round" strokeDasharray="31.4 31.4" style={{ animation: 'spin 1s linear infinite', transformOrigin: 'center' }} />
    <style>{`
      @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    `}</style>
  </svg>
);

const SERVER_URL = 'http://localhost:3001';

// Dark Elegant Color Palette (matches Premiere plugin)
const colors = {
  bg: '#0d0d0d',
  bgElevated: '#1a1a1a',
  card: '#1e1e1e',
  border: '#2d2d2d',
  borderHover: '#404040',
  text: '#ffffff',
  textMuted: '#a0a0a0',
  textDim: '#6a6a6a',
  primary: '#ffd700',      // Bright gold/yellow
  primaryHover: '#fff066',
  primaryActive: '#e6c200',
  secondary: '#2d2d2d',
  secondaryHover: '#3d3d3d',
  accent: '#00d4aa',       // Teal accent
  accentHover: '#00eeb8',
  error: '#ff4757',
  errorBg: '#2d1010',
  success: '#00d4aa',
  warning: '#ffd700',
  focus: '#ffd700',
};

// Cole Bennett Presets (28 presets)
const COLE_BENNETT_PRESETS = [
  { id: 'rgb-split', name: 'RGB Split', category: 'glitch', icon: '🌈', beatSync: true },
  { id: 'camera-shake', name: 'Camera Shake', category: 'motion', icon: '📳', beatSync: true },
  { id: 'vhs-look', name: 'VHS Look', category: 'vintage', icon: '📼' },
  { id: 'zoom-transition', name: 'Zoom Transition', category: 'transition', icon: '🔍', beatSync: true },
  { id: 'glitch-text', name: 'Glitch Text', category: 'text', icon: '💥', beatSync: true },
  { id: 'color-shift', name: 'Color Shift', category: 'color', icon: '🎨', beatSync: true },
  { id: 'strobe-flash', name: 'Strobe Flash', category: 'light', icon: '⚡', beatSync: true },
  { id: 'motion-blur', name: 'Motion Blur', category: 'motion', icon: '💨' },
  { id: 'datamosh', name: 'Datamosh', category: 'glitch', icon: '📡' },
  { id: 'lens-flare', name: 'Lens Flare', category: 'light', icon: '☀️' },
  { id: 'speed-ramp', name: 'Speed Ramp', category: 'motion', icon: '⏩', beatSync: true },
  { id: 'halftone', name: 'Halftone', category: 'vintage', icon: '🖨️' },
  { id: 'chroma-key', name: 'Chroma Key', category: 'utility', icon: '🟢' },
  { id: 'shake-glitch', name: 'Shake + Glitch', category: 'combo', icon: '🌊', beatSync: true },
  { id: 'zoom-glitch', name: 'Zoom Glitch', category: 'combo', icon: '🔍', beatSync: true },
  { id: 'rgb-shake', name: 'RGB Shake', category: 'combo', icon: '🌈', beatSync: true },
  { id: 'paper-tear', name: 'Paper Tear', category: 'transition', icon: '📄' },
  { id: 'ink-bleed', name: 'Ink Bleed', category: 'vintage', icon: '🖋️' },
  { id: 'scanlines', name: 'Scanlines', category: 'vintage', icon: '📺' },
  { id: 'chromatic-ab', name: 'Chromatic Aberration', category: 'glitch', icon: '🔮', beatSync: true },
  { id: 'turbulence', name: 'Turbulence Displace', category: 'motion', icon: '🌊' },
  { id: 'wave-warp', name: 'Wave Warp', category: 'motion', icon: '〰️', beatSync: true },
  { id: 'displacement', name: 'Displacement Map', category: 'glitch', icon: '🗺️' },
  { id: 'kaleidoscope', name: 'Kaleidoscope', category: 'creative', icon: '🔮' },
  { id: 'mirror', name: 'Mirror Effect', category: 'creative', icon: '🪞' },
  { id: 'pixel-sort', name: 'Pixel Sort', category: 'glitch', icon: '📊' },
  { id: 'light-leak', name: 'Light Leak', category: 'light', icon: '💡' },
  { id: 'film-burn', name: 'Film Burn', category: 'vintage', icon: '🔥' },
];

const categories = ['all', 'glitch', 'motion', 'vintage', 'transition', 'light', 'text', 'color', 'creative', 'utility', 'combo'];

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [history, setHistory] = useState<Message[]>([]);
  const [status, setStatus] = useState<'idle' | 'thinking' | 'executing' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [selectedPreset, setSelectedPreset] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [beatSyncEnabled, setBeatSyncEnabled] = useState(true);
  const [targetLayer, setTargetLayer] = useState('');
  const [audioLayer, setAudioLayer] = useState('');
  const [bpm, setBpm] = useState(120);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [history]);

  const filteredPresets = COLE_BENNETT_PRESETS.filter(p =>
    activeCategory === 'all' || p.category === activeCategory
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || status !== 'idle') return;

    const userMessage: Message = { role: 'user', content: prompt, timestamp: Date.now() };
    setHistory(prev => [...prev, userMessage]);
    setStatus('thinking');
    setError(null);

    const currentPrompt = prompt;
    setPrompt('');

    try {
      const planResponse = await fetch(`${SERVER_URL}/api/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: currentPrompt,
          projectState: { targetLayer, audioLayer, bpm },
          app: 'aftereffects'
        })
      });

      if (!planResponse.ok) throw new Error('Failed to generate edit plan');

      const { plan } = await planResponse.json();

      setHistory(prev => [...prev, {
        role: 'assistant',
        content: `Generated plan with ${plan.operations.length} operations:\n${plan.operations.map((op: any, i: number) =>
          `${i + 1}. ${op.type} on ${JSON.stringify(op.target)}`
        ).join('\n')}`,
        timestamp: Date.now(),
        isPlan: true
      }]);

      setStatus('executing');
      window.parent.postMessage({ type: 'EXECUTE_PLAN', plan }, '*');

      const handleMessage = (event: MessageEvent) => {
        if (event.data.type === 'PLAN_COMPLETE') {
          setHistory(prev => [...prev, {
            role: 'system',
            content: '✅ Plan executed successfully!',
            timestamp: Date.now()
          }]);
          setStatus('idle');
          window.removeEventListener('message', handleMessage);
        } else if (event.data.type === 'PLAN_ERROR') {
          setError(event.data.error);
          setHistory(prev => [...prev, {
            role: 'system',
            content: `❌ Error: ${event.data.error}`,
            timestamp: Date.now()
          }]);
          setStatus('error');
          window.removeEventListener('message', handleMessage);
        }
      };
      window.addEventListener('message', handleMessage);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setStatus('error');
    }
  };

  const applyPreset = async (presetId: string) => {
    if (status !== 'idle') return;
    const preset = COLE_BENNETT_PRESETS.find(p => p.id === presetId);
    if (!preset) return;

    const userMessage: Message = {
      role: 'user',
      content: `Apply ${preset.name} preset${beatSyncEnabled && preset.beatSync ? ' with beat sync' : ''}${targetLayer ? ` to layer ${targetLayer}` : ''}`,
      timestamp: Date.now()
    };
    setHistory(prev => [...prev, userMessage]);
    setStatus('executing');
    setError(null);

    try {
      const response = await fetch(`${SERVER_URL}/api/presets/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          presetId,
          targetLayer: targetLayer || undefined,
          beatSync: beatSyncEnabled && preset.beatSync,
          audioLayer: audioLayer || undefined,
          bpm: bpm
        })
      });

      if (!response.ok) throw new Error('Failed to apply preset');

      setHistory(prev => [...prev, {
        role: 'system',
        content: `✅ ${preset.name} applied successfully!`,
        timestamp: Date.now()
      }]);
      setStatus('idle');

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply preset');
      setStatus('error');
    }
  };

  const handleCategoryClick = (cat: string) => setActiveCategory(cat);

  return (
    <div style={styles.container}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.headerRow}>
          <div style={styles.logo}>⚡</div>
          <div>
            <h1 style={styles.title}>After Effects AI Agent</h1>
            <p style={styles.subtitle}>Cole Bennett Style Effects & Natural Language Control</p>
          </div>
        </div>
        <div style={styles.statusBar}>
          <span style={{
            ...styles.statusDot,
            background: status === 'idle' ? colors.success : status === 'error' ? colors.error : colors.warning
          }} />
          <span style={styles.statusText}>
            {status === 'idle' ? 'Ready' : status === 'thinking' ? 'Thinking...' : status === 'executing' ? 'Applying...' : 'Error'}
          </span>
        </div>
      </div>

      {/* Main Content */}
      <div style={styles.mainContent}>
        {/* Left Panel - Presets & Controls */}
        <div style={styles.leftPanel}>
          {/* Preset Categories */}
          <div style={styles.section}>
            <h4 style={styles.sectionTitle}>🎨 Cole Bennett Presets (28)</h4>
            <div style={styles.categoryTabs} role="tablist">
              {categories.map(cat => (
                <button
                  key={cat}
                  role="tab"
                  aria-selected={activeCategory === cat}
                  onClick={() => handleCategoryClick(cat)}
                  style={{ ...styles.categoryTab, ...(activeCategory === cat ? styles.categoryTabActive : {}) }}
                >
                  {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </button>
              ))}
            </div>

            {/* Preset Grid */}
            <div style={styles.presetGrid}>
              {filteredPresets.map(preset => (
                <button
                  key={preset.id}
                  onClick={() => applyPreset(preset.id)}
                  disabled={status !== 'idle'}
                  style={styles.presetCard}
                  title={preset.name}
                >
                  <div style={styles.presetIcon}>{preset.icon}</div>
                  <div style={styles.presetName}>{preset.name}</div>
                  <div style={styles.presetMeta}>
                    {preset.beatSync && beatSyncEnabled && <span style={styles.beatBadge}>🎵</span>}
                    <span style={styles.categoryBadge}>{preset.category}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Beat Sync Controls */}
          <div style={styles.section}>
            <h4 style={styles.sectionTitle}>🎵 Beat Sync Settings</h4>
            <div style={styles.controlGroup}>
              <label style={styles.label}>
                <input
                  type="checkbox"
                  checked={beatSyncEnabled}
                  onChange={(e) => setBeatSyncEnabled(e.target.checked)}
                  style={styles.checkbox}
                />
                <span style={styles.labelText}>Enable Beat Sync</span>
              </label>
              <div style={styles.fieldGroup}>
                <label style={styles.label}>BPM</label>
                <input
                  type="number"
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  min={60}
                  max={200}
                  step={1}
                  style={styles.numberInput}
                />
              </div>
              <div style={styles.fieldGroup}>
                <label style={styles.label}>Audio Layer (for beat detection)</label>
                <input
                  type="text"
                  placeholder="e.g., Audio Layer 1"
                  value={audioLayer}
                  onChange={(e) => setAudioLayer(e.target.value)}
                  style={styles.textInput}
                />
              </div>
            </div>
          </div>

          {/* Layer Targeting */}
          <div style={styles.section}>
            <h4 style={styles.sectionTitle}>🎯 Target Layer</h4>
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Layer Name/Index</label>
              <input
                type="text"
                placeholder="e.g., Layer 1, 'Text Layer', 3"
                value={targetLayer}
                onChange={(e) => setTargetLayer(e.target.value)}
                style={styles.textInput}
              />
            </div>
          </div>

          {/* Custom Preset Input */}
          <div style={styles.section}>
            <h4 style={styles.sectionTitle}>✨ Custom Preset</h4>
            <input
              type="text"
              placeholder="e.g., rgb-split, camera-shake, vhs-look, zoom-transition"
              value={selectedPreset}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSelectedPreset(e.target.value)}
              style={styles.textInput}
            />
            <button onClick={() => applyPreset(selectedPreset)} disabled={status !== 'idle' || !selectedPreset} style={styles.btnApply}>
              Apply Custom Preset
            </button>
            <hr style={styles.divider} />
          </div>
        </div>

        {/* Right Panel - Chat / Command */}
        <div style={styles.rightPanel}>
          {/* Chat / Command Section */}
          <div style={styles.chatContainer}>
            {history.map((msg, i) => (
              <div key={i} style={msg.role === 'user' ? styles.userMsg : msg.isPlan ? styles.planMsg : msg.role === 'system' ? styles.systemMsg : styles.agentMsg}>
                <div style={styles.msgHeader}>
                  <strong style={styles.msgRole}>{msg.role === 'user' ? 'You' : msg.isPlan ? 'Plan' : msg.role === 'system' ? 'System' : 'Agent'}</strong>
                  <span style={styles.msgTime}>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                </div>
                <pre style={styles.pre}>{msg.content}</pre>
              </div>
            ))}
            {(status === 'thinking' || status === 'executing') && (
              <div style={styles.thinking}>
                <Spinner size="S" style={{ marginRight: 8, color: colors.primary }} />
                {status === 'thinking' ? '🤔 Thinking...' : '⚙️ Applying effects...'}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {error && (
            <div style={{ ...styles.alert, background: colors.errorBg, borderColor: colors.error, color: colors.error }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={styles.form}>
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Describe your edit / effect</label>
              <textarea
                placeholder="e.g., Add RGB split to layer 2, sync to beat. Then add camera shake on the drop."
                value={prompt}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setPrompt(e.target.value)}
                disabled={status !== 'idle'}
                style={styles.textarea}
                rows={3}
              />
            </div>
            <div style={styles.buttonRow}>
              <button
                type="submit"
                disabled={status !== 'idle' || !prompt.trim()}
                style={styles.btnPrimary}
              >
                {status === 'idle' ? 'Execute' : <Spinner size="S" style={{ color: '#0d0d0d' }} />}
              </button>
              <button type="button" onClick={() => setHistory([])} disabled={status !== 'idle'} style={styles.btnSecondary}>
                Clear
              </button>
            </div>
          </form>

          <div style={styles.examples}>
            <div style={styles.examplesTitle}>Effect Commands</div>
            <div style={styles.examplesGrid}>
              {[
                { icon: '🌈', text: 'RGB Split', prompt: 'Apply cole-bennett-glitch to layer 1' },
                { icon: '📳', text: 'Camera Shake', prompt: 'Add camera shake intensity 0.8 for 2 seconds' },
                { icon: '🔍', text: 'Zoom Transition', prompt: 'Zoom transition on beat to selected layer' },
                { icon: '💥', text: 'Glitch Text', prompt: 'Glitch text effect on text layer, sync to drop' },
                { icon: '🎨', text: 'Color Shift', prompt: 'Shift colors to teal/orange on beat' },
                { icon: '⚡', text: 'Strobe Flash', prompt: 'Strobe flash on every beat for 4 bars' },
                { icon: '📼', text: 'VHS Look', prompt: 'Add VHS distortion to all footage' },
                { icon: '🌊', text: 'Wave Warp', prompt: 'Wave warp synced to audio BPM' }
              ].map((ex, idx) => (
                <div key={idx} style={styles.exampleCard} onClick={() => setPrompt(ex.prompt)}>
                  <div style={styles.exampleIcon}>{ex.icon}</div>
                  <div style={styles.exampleText}>{ex.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  isPlan?: boolean;
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    background: colors.bg,
    color: colors.text,
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  },
  header: {
    padding: '16px',
    borderBottom: `1px solid ${colors.border}`,
    background: colors.bgElevated
  },
  headerRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '12px'
  },
  logo: {
    fontSize: '24px'
  },
  title: {
    margin: 0,
    fontSize: '18px',
    fontWeight: 700,
    color: colors.text,
    letterSpacing: '-0.02em'
  },
  subtitle: {
    margin: '2px 0 0',
    fontSize: '12px',
    color: colors.textMuted,
    fontWeight: 400
  },
  statusBar: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  statusDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%'
  },
  statusText: {
    fontSize: '12px',
    color: colors.textMuted,
    fontWeight: 500
  },
  mainContent: {
    flex: 1,
    display: 'flex',
    overflow: 'hidden'
  },
  leftPanel: {
    width: '320px',
    flexShrink: 0,
    overflowY: 'auto',
    padding: '16px',
    borderRight: `1px solid ${colors.border}`,
    background: colors.bgElevated
  },
  rightPanel: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    background: colors.bg
  },
  section: {
    marginBottom: '24px'
  },
  sectionTitle: {
    margin: '0 0 12px',
    fontSize: '14px',
    fontWeight: 600,
    color: colors.text
  },
  categoryTabs: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px',
    marginBottom: '16px'
  },
  categoryTab: {
    padding: '6px 12px',
    background: colors.bg,
    border: `1px solid ${colors.border}`,
    borderRadius: '6px',
    color: colors.textMuted,
    fontSize: '11px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    textTransform: 'capitalize'
  },
  categoryTabActive: {
    background: colors.primary,
    borderColor: colors.primary,
    color: '#0d0d0d'
  },
  presetGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '8px'
  },
  presetCard: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
    padding: '12px 8px',
    background: colors.card,
    border: `1px solid ${colors.border}`,
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    textAlign: 'center'
  },
  presetIcon: {
    fontSize: '20px'
  },
  presetName: {
    fontSize: '11px',
    fontWeight: 500,
    color: colors.text
  },
  presetMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px'
  },
  beatBadge: {
    fontSize: '10px'
  },
  categoryBadge: {
    fontSize: '9px',
    color: colors.textDim,
    background: colors.border,
    padding: '1px 6px',
    borderRadius: '3px',
    textTransform: 'capitalize'
  },
  controlGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  label: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    fontSize: '12px',
    fontWeight: 600,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: '0.03em'
  },
  labelText: {
    fontWeight: 500,
    color: colors.text,
    textTransform: 'none',
    fontSize: '13px',
    letterSpacing: 'normal'
  },
  checkbox: {
    width: '16px',
    height: '16px',
    accentColor: colors.primary,
    cursor: 'pointer'
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  textInput: {
    padding: '10px 14px',
    background: colors.bg,
    border: `1px solid ${colors.border}`,
    borderRadius: '8px',
    color: colors.text,
    fontSize: '13px',
    fontFamily: 'inherit',
    outline: 'none',
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
  },
  numberInput: {
    padding: '10px 14px',
    background: colors.bg,
    border: `1px solid ${colors.border}`,
    borderRadius: '8px',
    color: colors.text,
    fontSize: '13px',
    fontFamily: 'inherit',
    outline: 'none',
    width: '80px'
  },
  btnApply: {
    width: '100%',
    padding: '10px 16px',
    marginTop: '8px',
    background: colors.secondary,
    border: `1px solid ${colors.borderHover}`,
    borderRadius: '8px',
    color: colors.text,
    fontSize: '13px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  divider: {
    margin: '16px 0',
    borderColor: colors.border,
    opacity: 0.5
  },
  chatContainer: {
    flex: 1,
    overflowY: 'auto',
    marginBottom: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    padding: '8px',
    background: colors.bgElevated,
    border: `1px solid ${colors.border}`,
    borderRadius: '10px'
  },
  userMsg: {
    alignSelf: 'flex-end',
    background: colors.primary,
    color: '#0d0d0d',
    padding: '10px 14px',
    borderRadius: '14px 14px 4px 14px',
    maxWidth: '85%',
    boxShadow: '0 2px 8px rgba(255, 215, 0, 0.2)'
  },
  agentMsg: {
    alignSelf: 'flex-start',
    background: colors.card,
    border: `1px solid ${colors.border}`,
    padding: '10px 14px',
    borderRadius: '14px 14px 14px 4px',
    maxWidth: '85%'
  },
  planMsg: {
    alignSelf: 'flex-start',
    background: 'rgba(255, 215, 0, 0.1)',
    border: `1px solid ${colors.primary}`,
    padding: '10px 14px',
    borderRadius: '14px 14px 14px 4px',
    maxWidth: '85%'
  },
  systemMsg: {
    alignSelf: 'center',
    background: colors.secondary,
    border: `1px solid ${colors.borderHover}`,
    padding: '8px 12px',
    borderRadius: '8px',
    maxWidth: '90%',
    textAlign: 'center'
  },
  msgHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '6px'
  },
  msgRole: {
    fontSize: '11px',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.05em'
  },
  msgTime: {
    fontSize: '10px',
    color: colors.textDim
  },
  pre: {
    margin: 0,
    whiteSpace: 'pre-wrap',
    wordWrap: 'break-word',
    fontFamily: 'inherit',
    fontSize: '13px',
    lineHeight: 1.5
  },
  thinking: {
    alignSelf: 'center',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: colors.warning,
    fontSize: '13px',
    fontWeight: 500,
    padding: '8px 16px',
    background: 'rgba(255, 215, 0, 0.1)',
    border: `1px solid ${colors.warning}`,
    borderRadius: '20px'
  },
  alert: {
    marginBottom: '12px',
    padding: '12px 16px',
    borderRadius: '8px',
    fontSize: '13px'
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    paddingTop: '8px'
  },
  textarea: {
    padding: '12px 14px',
    background: colors.bg,
    border: `1px solid ${colors.border}`,
    borderRadius: '8px',
    color: colors.text,
    fontSize: '13px',
    fontFamily: 'inherit',
    resize: 'vertical',
    outline: 'none',
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
    width: '100%'
  },
  buttonRow: {
    display: 'flex',
    gap: '10px',
    justifyContent: 'flex-end'
  },
  btnPrimary: {
    padding: '12px 28px',
    fontSize: '14px',
    fontWeight: 600,
    borderRadius: '8px',
    height: '44px',
    background: colors.primary,
    border: `1px solid ${colors.primary}`,
    color: '#0d0d0d',
    cursor: 'pointer'
  },
  btnSecondary: {
    padding: '12px 24px',
    fontSize: '14px',
    fontWeight: 500,
    borderRadius: '8px',
    height: '44px',
    background: colors.secondary,
    border: `1px solid ${colors.borderHover}`,
    color: colors.text,
    cursor: 'pointer'
  },
  examples: {
    paddingTop: '8px'
  },
  examplesTitle: {
    display: 'block',
    fontSize: '11px',
    fontWeight: 600,
    color: colors.textDim,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    marginBottom: '12px'
  },
  examplesGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
    gap: '8px'
  },
  exampleCard: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
    padding: '14px 10px',
    background: colors.card,
    border: `1px solid ${colors.border}`,
    borderRadius: '10px',
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  exampleIcon: {
    fontSize: '20px'
  },
  exampleText: {
    fontSize: '11px',
    color: colors.textMuted,
    textAlign: 'center',
    fontWeight: 500
  }
};