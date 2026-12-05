// Premiere AI Agent - React Panel UI (Dark Elegant Theme)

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

// Dark Elegant Color Palette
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
  trackA1: '#00d4aa',
  trackA2: '#ffd700',
  trackA3: '#ff6b6b',
  trackA4: '#a855f7'
};

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [history, setHistory] = useState<Message[]>([]);
  const [status, setStatus] = useState<'idle' | 'thinking' | 'executing' | 'error' | 'transcribing'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [transcriptionJob, setTranscriptionJob] = useState<TranscriptionJob | null>(null);
  const [selectedTrack, setSelectedTrack] = useState(0);
  const [activeTab, setActiveTab] = useState('edit');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [history]);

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
        body: JSON.stringify({ prompt: currentPrompt, projectState: await getProjectState() })
      });

      if (!planResponse.ok) throw new Error('Failed to generate edit plan');

      const { plan } = await planResponse.json();

      const hasTranscription = plan.operations.some((op: any) => op.type === 'transcribe');

      setHistory(prev => [...prev, {
        role: 'assistant',
        content: `Generated plan with ${plan.operations.length} operations:\n${plan.operations.map((op: any, i: number) =>
          `${i + 1}. ${op.type} on ${JSON.stringify(op.target)}`
        ).join('\n')}`,
        timestamp: Date.now(),
        isPlan: true
      }]);

      setStatus(hasTranscription ? 'transcribing' : 'executing');
      window.parent.postMessage({ type: 'EXECUTE_PLAN', plan }, '*');

      const handleMessage = (event: MessageEvent) => {
        if (event.data.type === 'PLAN_COMPLETE') {
          setHistory(prev => [...prev, {
            role: 'system',
            content: '✅ Plan executed successfully!',
            timestamp: Date.now()
          }]);
          setStatus('idle');
          setTranscriptionJob(null);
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
        } else if (event.data.type === 'TRANSCRIPTION_PROGRESS') {
          setTranscriptionJob({
            jobId: event.data.jobId,
            progress: event.data.progress,
            status: 'processing'
          });
        }
      };
      window.addEventListener('message', handleMessage);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setStatus('error');
    }
  };

  const handleTranscribe = async () => {
    if (status !== 'idle') return;

    setStatus('transcribing');
    setError(null);
    setHistory(prev => [...prev, {
      role: 'user',
      content: `Transcribe audio track A${selectedTrack + 1} (all clips)`,
      timestamp: Date.now()
    }]);

    try {
      const projectState = await getProjectState() as { audioTracks?: Array<{ clips?: number }> };
      const trackClips = projectState?.audioTracks?.[selectedTrack]?.clips || 0;

      if (trackClips === 0) {
        throw new Error(`No clips found on audio track A${selectedTrack + 1}`);
      }

      const clips = [];
      for (let i = 0; i < trackClips; i++) {
        clips.push({
          trackIndex: selectedTrack,
          clipIndex: i,
          filePath: '',
          duration: 0,
          startTimecode: ''
        });
      }

      const response = await fetch(`${SERVER_URL}/api/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clips,
          provider: 'local-whisper',
          model: 'large-v3',
          language: 'en',
          diarization: true
        })
      });

      const { jobId } = await response.json();
      setTranscriptionJob({ jobId, progress: 0, status: 'processing' });
      pollTranscription(jobId);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transcription failed');
      setStatus('error');
    }
  };

  const pollTranscription = async (jobId: string) => {
    for (let i = 0; i < 300; i++) {
      const response = await fetch(`${SERVER_URL}/api/transcribe/${jobId}`);
      const job = await response.json();

      setTranscriptionJob(prev => prev ? { ...prev, ...job } : job);

      if (job.status === 'completed') {
        await fetch(`${SERVER_URL}/api/transcribe/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jobId, captionTrackIndex: 0 })
        });

        setHistory(prev => [...prev, {
          role: 'system',
          content: `✅ Transcription complete! ${job.result?.words?.length || 0} words, ${job.result?.segments?.length || 0} segments imported.`,
          timestamp: Date.now()
        }]);
        setStatus('idle');
        break;
      } else if (job.status === 'failed') {
        setError(job.error);
        setStatus('error');
        break;
      }

      await new Promise(r => setTimeout(r, 2000));
    }
  };

  const trackColors = [colors.trackA1, colors.trackA2, colors.trackA3, colors.trackA4];

  // Render tab content
  const renderTabContent = () => {
    switch (activeTab) {
      case 'edit':
        return (
          <div style={styles.tabPanel}>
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
                  {status === 'thinking' ? '🤔 Thinking...' : '⚙️ Executing plan...'}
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
                <label style={styles.label}>Describe your edit</label>
                <textarea
                  placeholder="e.g., Cut 2s from each clip on V1, add cross-dissolve, lower music 6dB under dialogue, remove filler words from captions"
                  value={prompt}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setPrompt(e.target.value)}
                  disabled={status !== 'idle'}
                  style={{ ...styles.textarea, width: '100%' }}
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
              <div style={styles.examplesTitle}>Quick Examples</div>
              <div style={styles.examplesGrid}>
                {[
                  { icon: '✂️', text: 'Trim clips', prompt: 'Cut 2 seconds from start of every clip on V1' },
                  { icon: '🔄', text: 'Transitions', prompt: 'Add cross-dissolve transitions between all clips on V1' },
                  { icon: '🔊', text: 'Auto-duck', prompt: 'Lower music track A2 by 6dB when dialogue on A1 is present' },
                  { icon: '🎨', text: 'Color grade', prompt: 'Color grade all clips: teal/orange look, contrast +20' },
                  { icon: '🎙️', text: 'Transcribe + clean', prompt: 'Transcribe dialogue on A1, then remove all filler words (um, uh, like, you know)' },
                  { icon: '⏭️', text: 'Remove silence', prompt: 'Delete silence longer than 0.5s from captions, ripple the timeline' }
                ].map((ex, idx) => (
                  <div key={idx} style={styles.exampleCard} onClick={() => setPrompt(ex.prompt)}>
                    <div style={styles.exampleIcon}>{ex.icon}</div>
                    <div style={styles.exampleText}>{ex.text}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'transcribe':
        return (
          <div style={styles.tabPanel}>
            <div style={styles.section}>
              <h4 style={styles.sectionTitle}>🎙️ Transcribe Audio to Captions</h4>
              <p style={styles.sectionDesc}>Uses local Whisper (free, offline) with speaker diarization</p>

              <div style={styles.transcribeRow}>
                <div style={styles.fieldGroup}>
                  <label style={styles.label}>Audio Track</label>
                  <select
                    value={selectedTrack}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedTrack(Number(e.target.value))}
                    disabled={status !== 'idle'}
                    style={styles.select}
                  >
                    <option value="0">A1 — Dialogue/Interview</option>
                    <option value="1">A2 — Music/SFX</option>
                    <option value="2">A3 — Ambient</option>
                    <option value="3">A4 — Voiceover</option>
                  </select>
                </div>
                <button
                  onClick={handleTranscribe}
                  disabled={status !== 'idle'}
                  style={styles.btnTranscribe}
                >
                  {status === 'transcribing' ? <Spinner size="S" style={{ color: '#0d0d0d' }} /> : 'Start Transcription'}
                </button>
              </div>

              {transcriptionJob && (
                <div style={styles.transcriptionProgress}>
                  <div style={styles.progressHeader}>
                    <span style={styles.progressLabel}>
                      {transcriptionJob.status === 'completed' ? '✅ Complete' :
                       transcriptionJob.status === 'failed' ? '❌ Failed' :
                       '🔄 Transcribing...'}
                    </span>
                    <span style={styles.progressPercent}>{transcriptionJob.progress}%</span>
                  </div>
                  <div style={styles.progressBar}>
                    <div style={{ ...styles.progressFill, width: `${transcriptionJob.progress}%` }} />
                  </div>
                  {transcriptionJob.status === 'failed' && (
                    <div style={{ ...styles.alert, background: colors.errorBg, borderColor: colors.error, color: colors.error }}>
                      {transcriptionJob.error}
                    </div>
                  )}
                  {transcriptionJob.status === 'completed' && (
                    <div style={{ ...styles.alert, background: '#0a1f10', borderColor: colors.success, color: colors.success }}>
                      Transcription complete! Imported to caption track.
                    </div>
                  )}
                </div>
              )}

              <hr style={styles.divider} />
            </div>

            <div style={styles.featureGrid}>
              {[
                { icon: '🎯', title: 'Word-level timestamps', desc: 'Precise timing for every word enables text-based editing' },
                { icon: '👥', title: 'Speaker diarization', desc: 'Automatically identifies different speakers' },
                { icon: '🗑️', title: 'Delete filler words', desc: 'Remove "um", "uh", "like", "you know" with one command' },
                { icon: '⏭️', title: 'Remove silence', desc: 'Auto-cut gaps longer than threshold, ripple timeline' },
                { icon: '🔍', title: 'Search & cut', desc: 'Find phrases in transcript, extract or delete sections' },
                { icon: '📝', title: 'Caption import', desc: 'Auto-imports SRT to Premiere caption track' }
              ].map((f, idx) => (
                <div key={idx} style={styles.featureCard}>
                  <div style={styles.featureIcon}>{f.icon}</div>
                  <div style={styles.featureTitle}>{f.title}</div>
                  <div style={styles.featureDesc}>{f.desc}</div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'podcast':
        return (
          <div style={styles.tabPanel}>
            <div style={styles.section}>
              <h4 style={styles.sectionTitle}>🎧 Podcast Multicam Setup</h4>
              <p style={styles.sectionDesc}>Auto-sync cameras, detect speakers, generate AI edit plan</p>
              <div style={styles.comingSoon}>
                <div style={styles.comingSoonText}>🚧 Podcast multicam workflow — coming in Update 3</div>
                <pre style={styles.comingSoonDesc}>
• Voice: "Set up 3-cam podcast: host, guest, wide"
• Auto-sync via waveform or timecode
• Speaker diarization → cut to speaker
• Reaction shots &amp; periodic wide shots
• Export FCPXML for Premiere
                </pre>
              </div>
            </div>
          </div>
        );

      case 'audio':
        return (
          <div style={styles.tabPanel}>
            <div style={styles.section}>
              <h4 style={styles.sectionTitle}>🔊 AI Audio Enhancement</h4>
              <p style={styles.sectionDesc}>Noise reduction, loudness normalization, stem separation</p>
              <div style={styles.comingSoon}>
                <div style={styles.comingSoonText}>🚧 Audio enhancement presets — coming in Update 3</div>
                <pre style={styles.comingSoonDesc}>
• podcast-broadcast: -16 LUFS, mono, NR + enhance
• youtube-ready: -14 LUFS, stereo, NR + enhance
• stream-cleanup: Gate + NR + -16 LUFS
• interview-rescue: DeepFilterNet + Demucs isolation
• music-video: Stem separation + mastering
                </pre>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div style={styles.container}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.headerRow}>
          <div style={styles.logo}>🎬</div>
          <div>
            <h1 style={styles.title}>Premiere AI Agent</h1>
            <p style={styles.subtitle}>Natural language video editing</p>
          </div>
        </div>
        <div style={styles.statusBar}>
          <span style={{
            ...styles.statusDot,
            background: status === 'idle' ? colors.success : status === 'error' ? colors.error : colors.warning
          }} />
          <span style={styles.statusText}>
            {status === 'idle' ? 'Ready' : status === 'thinking' ? 'Thinking...' : status === 'executing' ? 'Executing...' : status === 'transcribing' ? 'Transcribing...' : 'Error'}
          </span>
        </div>
      </div>

      {/* Tab Navigation */}
      <div style={styles.tabs}>
        <div style={styles.tabList} role="tablist">
          {['edit', 'transcribe', 'podcast', 'audio'].map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              style={{ ...styles.tab, ...(activeTab === tab ? styles.tabActive : {}) }}
            >
              {tab === 'edit' && '✂️ Edit'}
              {tab === 'transcribe' && '🎙️ Transcribe'}
              {tab === 'podcast' && '🎧 Podcast'}
              {tab === 'audio' && '🔊 Audio'}
            </button>
          ))}
          <div style={styles.tabIndicator} />
        </div>

        <div style={styles.tabPanel}>
          {renderTabContent()}
        </div>
      </div>
    </div>
  );
}

async function getProjectState() {
  return new Promise((resolve) => {
    if (window.__adobe_cep__) {
      window.__adobe_cep__.evalScript(`
        (function() {
          var seq = app.project.activeSequence;
          if (!seq) return JSON.stringify({error: "No active sequence"});
          return JSON.stringify({
            name: seq.name,
            duration: seq.duration.seconds,
            videoTracks: seq.videoTracks.map(function(t) { return { clips: t.clips.length }; }),
            audioTracks: seq.audioTracks.map(function(t) { return { clips: t.clips.length }; })
          });
        })()
      `, (result: string) => resolve(JSON.parse(result)));
    } else {
      resolve({ error: 'CEP not available' });
    }
  });
}

interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  isPlan?: boolean;
}

interface TranscriptionJob {
  jobId: string;
  progress: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error?: string;
  result?: { words?: any[]; segments?: any[] };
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
  tabs: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    background: colors.bg
  },
  tabList: {
    display: 'flex',
    background: colors.bgElevated,
    borderBottom: `1px solid ${colors.border}`,
    padding: '0 8px'
  },
  tab: {
    padding: '12px 20px',
    background: 'transparent',
    border: 'none',
    borderBottom: '2px solid transparent',
    color: colors.textDim,
    fontSize: '13px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    marginBottom: '-1px'
  },
  tabActive: {
    color: colors.primary,
    borderBottomColor: colors.primary
  },
  tabIndicator: {
    height: '2px',
    background: colors.primary,
    marginLeft: '8px',
    marginRight: '8px'
  },
  tabPanel: {
    flex: 1,
    overflowY: 'auto',
    padding: '16px'
  },
  section: {
    marginBottom: '24px'
  },
  sectionTitle: {
    margin: '0 0 4px',
    fontSize: '15px',
    fontWeight: 600,
    color: colors.text
  },
  sectionDesc: {
    margin: '0 0 16px',
    fontSize: '13px',
    color: colors.textMuted
  },
  transcribeRow: {
    alignItems: 'flex-end',
    gap: '12px'
  },
  btnTranscribe: {
    height: '40px',
    padding: '0 24px',
    fontWeight: 600
  },
  transcriptionProgress: {
    marginTop: '16px',
    padding: '16px',
    background: colors.card,
    border: `1px solid ${colors.border}`,
    borderRadius: '8px'
  },
  progressHeader: {
    marginBottom: '8px',
    alignItems: 'center'
  },
  progressLabel: {
    fontSize: '13px',
    fontWeight: 500
  },
  progressPercent: {
    fontSize: '13px',
    fontWeight: 600,
    color: colors.primary,
    fontVariantNumeric: 'tabular-nums'
  },
  progressBar: {
    height: '6px',
    borderRadius: '3px',
    background: colors.border,
    overflow: 'hidden'
  },
  progressFill: {
    height: '100%',
    background: colors.primary,
    borderRadius: '3px',
    transition: 'width 0.3s ease'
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
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  label: {
    fontSize: '12px',
    fontWeight: 600,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: '0.03em'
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
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
  },
  select: {
    padding: '10px 14px',
    background: colors.bg,
    border: `1px solid ${colors.border}`,
    borderRadius: '8px',
    color: colors.text,
    fontSize: '13px',
    fontFamily: 'inherit',
    outline: 'none',
    cursor: 'pointer',
    transition: 'border-color 0.15s ease',
    minWidth: '200px'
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
    borderColor: colors.primary,
    color: '#0d0d0d'
  },
  btnSecondary: {
    padding: '12px 24px',
    fontSize: '14px',
    fontWeight: 500,
    borderRadius: '8px',
    height: '44px',
    background: colors.secondary,
    borderColor: colors.borderHover,
    color: colors.text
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
  },
  featureGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
    gap: '12px'
  },
  featureCard: {
    padding: '16px',
    background: colors.card,
    border: `1px solid ${colors.border}`,
    borderRadius: '10px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  featureIcon: {
    fontSize: '24px'
  },
  featureTitle: {
    fontSize: '13px',
    fontWeight: 600,
    color: colors.text
  },
  featureDesc: {
    fontSize: '11px',
    color: colors.textMuted,
    lineHeight: 1.4
  },
  comingSoon: {
    padding: '24px',
    background: colors.card,
    border: `1px dashed ${colors.borderHover}`,
    borderRadius: '10px',
    textAlign: 'center'
  },
  comingSoonText: {
    display: 'block',
    fontSize: '14px',
    fontWeight: 600,
    color: colors.warning,
    marginBottom: '8px'
  },
  comingSoonDesc: {
    fontSize: '12px',
    color: colors.textMuted,
    lineHeight: 1.6,
    whiteSpace: 'pre-line'
  }
};