// After Effects AI Agent - React Panel UI

import React, { useState, useEffect, useRef } from 'react';
import { TextField, Button, Spinner, Alert, Flex, Box, Heading, Text, Divider, ActionButton, Menu, MenuItem, MenuTrigger } from '@adobe/react-spectrum';

const SERVER_URL = 'http://localhost:3001';
const VOICE_BRIDGE_URL = 'http://localhost:3002';

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [history, setHistory] = useState<Message[]>([]);
  const [status, setStatus] = useState<'idle' | 'thinking' | 'executing' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [compInfo, setCompInfo] = useState<CompInfo | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
    fetchCompInfo();
  }, [history]);

  const fetchCompInfo = async () => {
    try {
      // Get comp info via CEP evalScript
      if (window.__adobe_cep__) {
        window.__adobe_cep__.evalScript(`
          (function() {
            var comp = app.project.activeItem;
            if (!comp || comp.typeName !== "Composition") return JSON.stringify({error: "No active composition"});
            return JSON.stringify({
              name: comp.name,
              width: comp.width,
              height: comp.height,
              duration: comp.duration,
              frameRate: comp.frameRate,
              numLayers: comp.numLayers,
              layers: Array.from({length: comp.numLayers}, (_, i) => ({
                index: i + 1,
                name: comp.layer(i + 1).name,
                type: comp.layer(i + 1).matchName,
                inPoint: comp.layer(i + 1).inPoint,
                outPoint: comp.layer(i + 1).outPoint
              }))
            });
          })()
        `, (result: string) => {
          setCompInfo(JSON.parse(result));
        });
      }
    } catch (e) {
      console.error('Failed to get comp info:', e);
    }
  };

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
        body: JSON.stringify({ prompt: currentPrompt, projectState: compInfo })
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
          fetchCompInfo();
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

  const applyPreset = async (presetName: string) => {
    if (status !== 'idle') return;

    setStatus('executing');
    setError(null);

    const plan = {
      version: '1.0',
      targetApp: 'aftereffects',
      operations: [{
        type: 'applyEffect',
        target: { layerIndex: 0 },
        params: { preset: presetName, intensity: 1.0 }
      }]
    };

    window.parent.postMessage({ type: 'EXECUTE_PLAN', plan }, '*');

    setHistory(prev => [...prev, {
      role: 'user',
      content: `Apply preset: ${presetName}`,
      timestamp: Date.now()
    }]);

    setTimeout(() => {
      setStatus('idle');
      fetchCompInfo();
    }, 2000);
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <Heading style={styles.title}>⚡ AE AI Agent</Heading>
        <Text style={styles.subtitle}>Cole Bennett style effects & AI editing</Text>
      </div>

      {/* Composition Info */}
      {compInfo && !compInfo.error && (
        <div style={styles.compInfo}>
          <Text style={styles.compName}>{compInfo.name}</Text>
          <Text style={styles.compDetails}>
            {compInfo.width}×{compInfo.height} • {compInfo.frameRate}fps • {compInfo.duration.toFixed(2)}s • {compInfo.numLayers} layers
          </Text>
        </div>
      )}

      {/* Quick Effect Presets */}
      <div style={styles.section}>
        <Heading level={4} style={styles.sectionTitle}>🎬 Cole Bennett Presets</Heading>
        <div style={styles.presetGrid}>
          {PRESET_CATEGORIES.map(cat => (
            <div key={cat.name} style={styles.presetCategory}>
              <Text style={styles.catLabel}>{cat.name}</Text>
              <Flex wrap gap={6}>
                {cat.presets.map(preset => (
                  <ActionButton
                    key={preset}
                    label={preset.replace(/^cole-bennett-|-style$/, '')}
                    onPress={() => applyPreset(preset)}
                    disabled={status !== 'idle'}
                    style={styles.presetBtn}
                  />
                ))}
              </Flex>
            </div>
          ))}
        </div>
        <Divider style={styles.divider} />
      </div>

      {/* Custom Preset Input */}
      <div style={styles.section}>
        <TextField
          label="Or type preset name"
          placeholder="e.g., rgb-split, camera-shake, vhs-look, zoom-transition"
          value={selectedPreset}
          onChange={(e) => setSelectedPreset(e.target.value)}
          style={styles.textField}
        />
        <Button variant="secondary" onClick={() => applyPreset(selectedPreset)} disabled={status !== 'idle' || !selectedPreset}>
          Apply Custom Preset
        </Button>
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
        {status === 'executing' && <div style={styles.thinking}>⚙️ Applying effects...</div>}
        <div ref={messagesEndRef} />
      </div>

      {error && (
        <Alert variant="negative" style={styles.alert}>
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} style={styles.form}>
        <TextField
          label="Describe your edit / effect"
          placeholder="e.g., \"Add RGB split to layer 2, sync to beat. Then add camera shake on the drop.\""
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
        <strong>Effect Commands:</strong>
        <ul>
          <li>"Apply cole-bennett-glitch to layer 1"</li>
          <li>"Add RGB split on beat to selected layer"</li>
          <li>"Camera shake intensity 0.8 for 2 seconds"</li>
          <li>"White flash at 0:30, then zoom transition"</li>
          <li>"VHS look on adjustment layer above all"</li>
          <li>"Typewriter text: 'DROP THE BEAT'"</li>
        </ul>
        <Divider style={styles.divider} />
        <strong>Layer Ops:</strong>
        <ul>
          <li>"Precompose layers 1-3 as 'Verse 1'"</li>
          <li>"Trim layer 2 from 0:10 to 0:25"</li>
          <li>"Animate position on layer 1: 0:00 [0,0] → 0:05 [500,0]"</li>
          <li>"Add expression: wiggle(3, 20) to rotation"</li>
        </ul>
      </div>
    </div>
  );
}

const PRESET_CATEGORIES = [
  {
    name: 'Glitch/Digital',
    presets: ['cole-bennett-glitch', 'datamosh', 'pixel-sort']
  },
  {
    name: 'RGB/Color',
    presets: ['rgb-split', 'chromatic-aberration', 'color-channel-offset']
  },
  {
    name: 'Shake/Motion',
    presets: ['camera-shake', 'earthquake', 'handheld', 'whip-pan']
  },
  {
    name: 'Flash/Strobe',
    presets: ['strobe', 'white-flash', 'lightning-flash']
  },
  {
    name: 'VHS/Retro',
    presets: ['vhs-look', 'crt-monitor', 'film-grain']
  },
  {
    name: 'Speed',
    presets: ['speed-ramp', 'freeze-frame', 'reverse-clip']
  },
  {
    name: 'Text',
    presets: ['typewriter', 'glitch-text', 'kinetic-text', 'bounce-text']
  },
  {
    name: 'Transitions',
    presets: ['zoom-transition', 'spin-transition', 'slide-transition', 'morph-transition']
  }
];

interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  isPlan?: boolean;
}

interface CompInfo {
  name: string;
  width: number;
  height: number;
  duration: number;
  frameRate: number;
  numLayers: number;
  layers: Array<{ index: number; name: string; type: string; inPoint: number; outPoint: number }>;
  error?: string;
}

const styles: Record<string, React.CSSProperties> = {
  container: { display: 'flex', flexDirection: 'column', height: '100%', padding: 16, fontFamily: 'system-ui', background: '#1e1e1e', color: '#fff' },
  header: { marginBottom: 16 },
  title: { margin: 0, fontSize: 18, fontWeight: 600 },
  subtitle: { margin: 4, fontSize: 12, opacity: 0.6 },
  compInfo: { background: '#2d2d2d', padding: 12, borderRadius: 8, marginBottom: 16 },
  compName: { fontWeight: 600, fontSize: 14 },
  compDetails: { fontSize: 11, opacity: 0.7 },
  section: { marginBottom: 16 },
  sectionTitle: { marginBottom: 12 },
  presetGrid: { display: 'flex', flexDirection: 'column', gap: 12 },
  presetCategory: { display: 'flex', flexDirection: 'column', gap: 8 },
  catLabel: { fontSize: 12, opacity: 0.6, textTransform: 'uppercase', letterSpacing: '0.5px' },
  presetBtn: { fontSize: 11, padding: '6 10' },
  textField: { width: '100%', marginBottom: 8 },
  divider: { margin: '12 0', opacity: 0.3 },
  chatContainer: { flex: 1, overflowY: 'auto', marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 12 },
  userMsg: { alignSelf: 'flex-end', background: '#0078d4', padding: '8 12', borderRadius: 12, maxWidth: '80%' },
  agentMsg: { alignSelf: 'flex-start', background: '#333', padding: '8 12', borderRadius: 12, maxWidth: '80%' },
  pre: { margin: '4 0 0', whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13 },
  thinking: { alignSelf: 'center', opacity: 0.6, fontSize: 13 },
  alert: { marginBottom: 12 },
  form: { display: 'flex', flexDirection: 'column', gap: 12 },
  buttonRow: { display: 'flex', gap: 8, justifyContent: 'flex-end' },
  examples: { fontSize: 11, opacity: 0.5, lineHeight: 1.8 }
};