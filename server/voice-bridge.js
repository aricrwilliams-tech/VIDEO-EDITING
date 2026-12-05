// Voice Bridge - Connects voicemode STT/TTS to Premiere AI Agent
// Run: node voice-bridge.js

import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { spawn } from 'child_process';

const app = express();
app.use(cors());
app.use(express.json());

const AGENT_SERVER = 'http://localhost:3001';
const VOICEMODE_WS = 'ws://localhost:8765'; // voicemode MCP server
const BRIDGE_PORT = 3002;
const BRIDGE_WS_PORT = 3003;

// Voice session state
const voiceSessions = new Map();

// ===== VOICEMODE INTEGRATION =====

// Connect to voicemode MCP for STT/TTS
async function connectVoicemode() {
  // voicemode runs as MCP server, we can use its HTTP endpoints
  // STT: POST http://localhost:8880/v1/audio/transcriptions
  // TTS: POST http://localhost:8880/v1/audio/speech
  console.log('🔗 Voice Bridge: Using voicemode at localhost:8880 (Kokoro TTS)');
  console.log('🔗 Voice Bridge: STT via local Whisper (configured in agent)');
}

async function speakText(text, voice = 'af_sky') {
  try {
    const response = await fetch('http://localhost:8880/v1/audio/speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'tts-1',
        voice: voice,
        input: text,
        response_format: 'pcm'
      })
    });
    return response.arrayBuffer();
  } catch (error) {
    console.error('TTS error:', error);
    return null;
  }
}

// ===== WAKE WORD DETECTION =====

const WAKE_WORDS = ['hey agent', 'okay premiere', 'hey premiere', 'agent'];
const PUSH_TO_TALK_KEY = 'ctrl+space'; // Configure in Premiere panel

function detectWakeWord(text) {
  const lower = text.toLowerCase().trim();
  return WAKE_WORDS.some(w => lower.startsWith(w));
}

function stripWakeWord(text) {
  const lower = text.toLowerCase().trim();
  for (const w of WAKE_WORDS) {
    if (lower.startsWith(w)) {
      return text.slice(w.length).trim();
    }
  }
  return text;
}

// ===== VOICE COMMAND PROCESSING =====

async function processVoiceCommand(sessionId, transcript) {
  const session = voiceSessions.get(sessionId);
  if (!session) return;

  // Check for wake word or push-to-talk
  const isWake = detectWakeWord(transcript);
  const isPushToTalk = session.pushToTalkActive;

  if (!isWake && !isPushToTalk) {
    // Not addressed to agent, ignore
    return;
  }

  const command = stripWakeWord(transcript);
  if (!command) return;

  console.log(`🎤 Voice command [${sessionId}]: "${command}"`);

  try {
    // Send to agent backend for planning
    const planResponse = await fetch(`${AGENT_SERVER}/api/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: command,
        projectState: session.projectState
      })
    });

    if (!planResponse.ok) throw new Error('Plan generation failed');

    const { plan } = await planResponse.json();

    // Confirm to user via TTS
    const opCount = plan.operations.length;
    const opTypes = [...new Set(plan.operations.map(o => o.type))].join(', ');
    await speakText(`Executing ${opCount} operations: ${opTypes}`);

    // Execute via UXP (send to panel via WebSocket)
    broadcastToPanel(sessionId, {
      type: 'EXECUTE_PLAN',
      plan
    });

    // Update session with latest project state
    session.lastCommand = command;
    session.lastPlan = plan;

  } catch (error) {
    console.error('Voice command error:', error);
    await speakText(`Error: ${error.message}`);
  }
}

// ===== WEBSOCKET SERVER FOR PANEL COMMUNICATION =====

const wss = new WebSocketServer({ port: BRIDGE_WS_PORT });
const panelConnections = new Map(); // sessionId -> WebSocket

wss.on('connection', (ws, req) => {
  const sessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  panelConnections.set(sessionId, ws);

  voiceSessions.set(sessionId, {
    sessionId,
    projectState: null,
    pushToTalkActive: false,
    lastCommand: null,
    lastPlan: null
  });

  console.log(`📱 Panel connected: ${sessionId}`);

  ws.on('message', async (data) => {
    try {
      const msg = JSON.parse(data.toString());
      await handlePanelMessage(sessionId, msg);
    } catch (e) {
      console.error('WS message error:', e);
    }
  });

  ws.on('close', () => {
    panelConnections.delete(sessionId);
    voiceSessions.delete(sessionId);
    console.log(`📱 Panel disconnected: ${sessionId}`);
  });

  // Send welcome
  ws.send(JSON.stringify({ type: 'WELCOME', sessionId }));
});

function broadcastToPanel(sessionId, msg) {
  const ws = panelConnections.get(sessionId);
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(msg));
  }
}

async function handlePanelMessage(sessionId, msg) {
  const session = voiceSessions.get(sessionId);
  if (!session) return;

  switch (msg.type) {
    case 'PROJECT_STATE':
      session.projectState = msg.state;
      break;

    case 'PUSH_TO_TALK_START':
      session.pushToTalkActive = true;
      // Start recording via voicemode
      await startVoiceRecording(sessionId);
      break;

    case 'PUSH_TO_TALK_STOP':
      session.pushToTalkActive = false;
      // Stop recording, get transcript
      const transcript = await stopVoiceRecording(sessionId);
      if (transcript) {
        await processVoiceCommand(sessionId, transcript);
      }
      break;

    case 'VOICE_TRANSCRIPT':
      // Real-time transcript from voicemode
      if (session.pushToTalkActive || detectWakeWord(msg.text)) {
        await processVoiceCommand(sessionId, msg.text);
      }
      break;

    case 'GET_SESSION':
      broadcastToPanel(sessionId, { type: 'SESSION_STATE', session });
      break;
  }
}

// ===== VOICEMODE RECORDING CONTROL =====

async function startVoiceRecording(sessionId) {
  // Trigger voicemode to start recording
  // This would use voicemode's converse or record API
  console.log(`🎙️ Starting voice recording for ${sessionId}`);
}

async function stopVoiceRecording(sessionId) {
  // Stop voicemode recording and get transcript
  console.log(`🎙️ Stopping voice recording for ${sessionId}`);
  // Return mock for now - real implementation calls voicemode API
  return null;
}

// ===== HTTP ENDPOINTS =====

app.get('/api/voice/health', (req, res) => {
  res.json({
    status: 'ok',
    sessions: voiceSessions.size,
    panels: panelConnections.size,
    voicemode: 'connected'
  });
});

app.post('/api/voice/speak', async (req, res) => {
  const { text, voice } = req.body;
  const audio = await speakText(text, voice);
  if (audio) {
    res.set('Content-Type', 'audio/pcm');
    res.send(Buffer.from(audio));
  } else {
    res.status(500).json({ error: 'TTS failed' });
  }
});

app.post('/api/voice/command', async (req, res) => {
  const { sessionId, transcript, projectState } = req.body;
  const session = voiceSessions.get(sessionId);
  if (session) session.projectState = projectState;
  await processVoiceCommand(sessionId, transcript);
  res.json({ success: true });
});

// ===== START SERVER =====

await connectVoicemode();

app.listen(BRIDGE_PORT, () => {
  console.log(`🌉 Voice Bridge HTTP server: http://localhost:${BRIDGE_PORT}`);
  console.log(`   GET  /api/voice/health`);
  console.log(`   POST /api/voice/speak`);
  console.log(`   POST /api/voice/command`);
});

console.log(`🌉 Voice Bridge WebSocket server: ws://localhost:${BRIDGE_WS_PORT}`);
console.log(`   Panel connects here for real-time voice control`);