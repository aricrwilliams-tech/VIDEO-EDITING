// Premiere AI Agent - React Panel UI

import React, { useState, useEffect, useRef } from 'react';
import { TextField, Button, Spinner, Alert, ProgressBar, Flex, Box, Heading, Text, Divider } from '@adobe/react-spectrum';

const SERVER_URL = 'http://localhost:3001';

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [history, setHistory] = useState<Message[]>([]);
  const [status, setStatus] = useState<'idle' | 'thinking' | 'executing' | 'error' | 'transcribing'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [transcriptionJob, setTranscriptionJob] = useState<TranscriptionJob | null>(null);
  const [selectedTrack, setSelectedTrack] = useState(0);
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

      // Check if plan has transcription operations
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

      // Execute via UXP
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
      const projectState = await getProjectState();
      const trackClips = projectState?.audioTracks?.[selectedTrack]?.clips || 0;

      if (trackClips === 0) {
        throw new Error(`No clips found on audio track A${selectedTrack + 1}`);
      }

      // Build clip list for transcription
      const clips = [];
      for (let i = 0; i < trackClips; i++) {
        clips.push({
          trackIndex: selectedTrack,
          clipIndex: i,
          // These will be filled by UXP main.ts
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

      // Poll for completion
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
        // Auto-import captions
        await fetch(`${SERVER_URL}/api/transcribe/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jobId, captionTrackIndex: 0 })
        });

        setHistory(prev => [...prev, {
          role: 'system',
          content: `✅ Transcription complete! ${job.result?.words?.length || 0} words, ${job.result?.segments?.length || 0} segments imported to caption track.`,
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

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <Heading style={styles.title}>🎬 Premiere AI Agent</Heading>
        <Text style={styles.subtitle}>Edit video with natural language</Text>
      </div>

      {/* Transcription Section */}
      <div style={styles.section}>
        <Heading level={4} style={styles.sectionTitle}>🎙️ Transcribe & Text-Based Editing</Heading>
        <Flex gap="12" wrap style={styles.transcribeRow}>
          <TextField
            label="Audio Track"
            type="select"
            value={selectedTrack}
            onChange={setSelectedTrack}
            style={styles.select}
            options={[
              { key: 0, label: 'A1 (Dialogue)' },
              { key: 1, label: 'A2 (Music/SFX)' },
              { key: 2, label: 'A3' },
              { key: 3, label: 'A4' }
            ]}
            isDisabled={status !== 'idle'}
          />
          <Button
            variant="secondary"
            onClick={handleTranscribe}
            disabled={status !== 'idle'}
            style={styles.transcribeBtn}
          >
            {status === 'transcribing' ? <Spinner size="S" /> : 'Transcribe Track'}
          </Button>
        </Flex>

        {transcriptionJob && (
          <div style={styles.transcriptionProgress}>
            <Text style={styles.progressLabel}>
              {transcriptionJob.status === 'completed' ? '✅ Complete' :
               transcriptionJob.status === 'failed' ? '❌ Failed' :
               `🔄 Transcribing... ${transcriptionJob.progress}%`}
            </Text>
            <ProgressBar
              value={transcriptionJob.progress}
              maxValue={100}
              style={styles.progressBar}
            />
            {transcriptionJob.status === 'failed' && (
              <Alert variant="negative" style={styles.alert}>
                {transcriptionJob.error}
              </Alert>
            )}
          </div>
        )}

        <Divider style={styles.divider} />
      </div>

      {/* Chat / Command Section */}
      <div style={styles.chatContainer}>
        {history.map((msg, i) => (
          <div key={i} style={msg.role === 'user' ? styles.userMsg : styles.agentMsg}>
            <strong>{msg.role === 'user' ? 'You' : msg.isPlan ? 'Plan' : 'Agent'}:</strong>
            <pre style={styles.pre}>{msg.content}</pre>
          </div>
        ))}
        {status === 'thinking' && <div style={styles.thinking}>🤔 Thinking...</div>}
        {status === 'executing' && <div style={styles.thinking}>⚙️ Executing plan...</div>}
        <div ref={messagesEndRef} />
      </div>

      {error && (
        <Alert variant="negative" style={styles.alert}>
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} style={styles.form}>
        <TextField
          label="Describe your edit"
          placeholder="e.g., \"Cut 2s from each clip on V1, add cross-dissolve, lower music 6dB under dialogue, remove all 'um' and 'uh' from captions\""
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          isDisabled={status !== 'idle'}
          style={styles.textField}
          multiline
          rows={3}
        />
        <div style={styles.buttonRow}>
          <Button variant="primary" type="submit" disabled={status !== 'idle' || !prompt.trim()}>
            {status === 'idle' ? 'Execute' : <Spinner size="S" />}
          </Button>
          <Button variant="secondary" onClick={() => setHistory([])} disabled={status !== 'idle'}>
            Clear
          </Button>
        </div>
      </form>

      <div style={styles.examples}>
        <strong>Text-Based Editing Examples:</strong>
        <ul>
          <li>"Transcribe dialogue on A1, then remove all filler words (um, uh, like, you know)"</li>
          <li>"Delete silence longer than 0.5s from captions, ripple the timeline"</li>
          <li>"Find 'the pricing section' in captions and extract as subclip"</li>
          <li>"Cut every 'um' and 'uh' from the interview on A1"</li>
        </ul>
        <Divider style={styles.divider} />
        <strong>General Editing:</strong>
        <ul>
          <li>"Cut 2s from start of every clip on V1"</li>
          <li>"Add cross-dissolve between all clips on V1"</li>
          <li>"Color grade all clips: teal/orange, contrast +20"</li>
          <li>"Export 1080p H.264 to Desktop/final.mp4"</li>
        </ul>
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
  container: { display: 'flex', flexDirection: 'column', height: '100%', padding: 16, fontFamily: 'system-ui', background: '#1e1e1e', color: '#fff' },
  header: { marginBottom: 16 },
  title: { margin: 0, fontSize: 18, fontWeight: 600 },
  subtitle: { margin: 4, fontSize: 12, opacity: 0.6 },
  section: { marginBottom: 16 },
  sectionTitle: { marginBottom: 12 },
  transcribeRow: { alignItems: 'flex-end' },
  select: { width: 180 },
  transcribeBtn: { height: 36 },
  transcriptionProgress: { marginTop: 12 },
  progressLabel: { marginBottom: 4, fontSize: 13 },
  progressBar: { height: 6 },
  divider: { margin: '12 0', opacity: 0.3 },
  chatContainer: { flex: 1, overflowY: 'auto', marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 12 },
  userMsg: { alignSelf: 'flex-end', background: '#0078d4', padding: '8 12', borderRadius: 12, maxWidth: '80%' },
  agentMsg: { alignSelf: 'flex-start', background: '#333', padding: '8 12', borderRadius: 12, maxWidth: '80%' },
  pre: { margin: '4 0 0', whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13 },
  thinking: { alignSelf: 'center', opacity: 0.6, fontSize: 13 },
  alert: { marginBottom: 12 },
  form: { display: 'flex', flexDirection: 'column', gap: 12 },
  textField: { width: '100%' },
  buttonRow: { display: 'flex', gap: 8, justifyContent: 'flex-end' },
  examples: { fontSize: 11, opacity: 0.5, lineHeight: 1.8 }
};