// Premiere AI Agent - UXP Plugin Entry Point
// Runs inside Premiere Pro as a panel

import { createRoot } from 'react-dom/client';
import App from './App';

// Global Premiere API (injected by UXP)
declare global {
  interface Window {
    __adobe_cep__: any;
    premiere: any; // UXP Premiere API
  }
}

// Initialize React panel
const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<App />);
}

// Listen for messages from Node.js backend
window.addEventListener('message', (event) => {
  if (event.data.type === 'EXECUTE_PLAN') {
    executeEditPlan(event.data.plan);
  }
});

async function executeEditPlan(plan: EditPlan) {
  try {
    const sequence = await getActiveSequence();
    if (!sequence) throw new Error('No active sequence');

    for (const op of plan.operations) {
      await applyOperation(sequence, op);
    }

    // Send completion back to backend
    window.parent.postMessage({ type: 'PLAN_COMPLETE', success: true }, '*');
  } catch (error) {
    window.parent.postMessage({ type: 'PLAN_ERROR', error: error.message }, '*');
  }
}

async function getActiveSequence() {
  const app = (window as any).premiere;
  if (!app) {
    return new Promise((resolve) => {
      window.__adobe_cep__.evalScript(
        'app.project.activeSequence',
        (result: string) => resolve(JSON.parse(result))
      );
    });
  }
  return app.project.activeSequence;
}

async function applyOperation(sequence: any, op: Operation) {
  switch (op.type) {
    case 'trim':
      return trimClip(sequence, op.target, op.params);
    case 'transition':
      return addTransition(sequence, op.target, op.params);
    case 'audioGain':
      return setAudioGain(sequence, op.target, op.params);
    case 'addEffect':
      return addEffect(sequence, op.target, op.params);
    case 'setKeyframes':
      return setKeyframes(sequence, op.target, op.params);
    case 'colorGrade':
      return applyColorGrade(sequence, op.target, op.params);
    case 'export':
      return queueExport(sequence, op.params);
    case 'transcribe':
      return startTranscription(sequence, op.target, op.params);
    case 'deleteWords':
      return deleteWordsFromCaption(sequence, op.target, op.params);
    case 'deleteSilence':
      return deleteSilenceFromCaption(sequence, op.target, op.params);
    case 'searchAndCut':
      return searchAndCut(sequence, op.target, op.params);
    case 'insertCaption':
      return insertCaption(sequence, op.target, op.params);
    case 'updateCaption':
      return updateCaption(sequence, op.target, op.params);
    default:
      console.warn(`Unknown operation: ${op.type}`);
  }
}

// ===== EXISTING OPERATIONS =====

async function trimClip(sequence: any, target: Target, params: TrimParams) {
  const clip = getClip(sequence, target);
  if (!clip) throw new Error(`Clip not found: ${JSON.stringify(target)}`);

  if (params.inPoint) clip.setInPoint(timecodeToTicks(params.inPoint));
  if (params.outPoint) clip.setOutPoint(timecodeToTicks(params.outPoint));
}

async function addTransition(sequence: any, target: Target, params: TransitionParams) {
  const { between } = target;
  const track = sequence.videoTracks[target.trackIndex || 0];

  if (!track || !track.clips[between[0]] || !track.clips[between[1]]) {
    throw new Error('Clips not found for transition');
  }

  track.addTransition({
    type: params.type || 'crossDissolve',
    duration: timecodeToTicks(params.duration || '00:00:01:00'),
    alignment: 'centerAtCut'
  });
}

async function setAudioGain(sequence: any, target: Target, params: AudioGainParams) {
  const track = sequence.audioTracks[target.trackIndex || 0];
  const clips = target.clipIndex === 'all' ? track.clips : [track.clips[target.clipIndex]];

  for (const clip of clips) {
    if (params.gainDb !== undefined) {
      clip.audioGain = params.gainDb;
    }
    if (params.keyframes) {
      for (const kf of params.keyframes) {
        clip.setAudioKeyframe('volume', timecodeToTicks(kf.time), kf.value);
      }
    }
  }
}

async function addEffect(sequence: any, target: Target, params: any) {
  const clip = getClip(sequence, target);
  if (!clip) throw new Error('Clip not found');

  // UXP: clip.addEffect(effectName, params)
  clip.addEffect(params.effectName, params.params || {});
}

async function setKeyframes(sequence: any, target: Target, params: any) {
  const clip = getClip(sequence, target);
  if (!clip) throw new Error('Clip not found');

  for (const kf of params.keyframes) {
    clip.setKeyframe(params.property, timecodeToTicks(kf.time), kf.value);
  }
}

async function applyColorGrade(sequence: any, target: Target, params: any) {
  const clip = getClip(sequence, target);
  if (!clip) throw new Error('Clip not found');

  // Find or add Lumetri effect
  let lumetri = clip.components.find(c => c.matchName === 'Lumetri');
  if (!lumetri) {
    lumetri = clip.addEffect('Lumetri');
  }

  // Set Lumetri parameters
  const paramMap = {
    exposure: 'Exposure',
    contrast: 'Contrast',
    highlights: 'Highlights',
    shadows: 'Shadows',
    temperature: 'Temperature',
    tint: 'Tint',
    saturation: 'Saturation'
  };

  for (const [key, value] of Object.entries(params)) {
    if (paramMap[key] && value !== undefined) {
      lumetri.setParameter(paramMap[key], value);
    }
  }
}

async function queueExport(sequence: any, params: any) {
  // Use CEP evalScript for Media Encoder queue (UXP doesn't have direct encoder access yet)
  const script = `
    var seq = app.project.activeSequence;
    var preset = app.encoder.presets.find(p => p.name === "${params.preset}");
    if (preset) {
      app.encoder.encodeSequence(seq, preset, "${params.destination}");
    }
  `;
  return new Promise((resolve, reject) => {
    window.__adobe_cep__.evalScript(script, (result) => {
      if (result.includes('error')) reject(new Error(result));
      else resolve(result);
    });
  });
}

// ===== TRANSCRIPTION OPERATIONS =====

async function startTranscription(sequence: any, target: Target, params: TranscribeParams) {
  // Collect audio clips to transcribe
  const clips = [];
  const trackType = target.trackType || 'audioTracks';
  const trackIndex = target.trackIndex || 0;
  const track = sequence[trackType][trackIndex];

  if (!track) throw new Error(`Track ${trackType}[${trackIndex}] not found`);

  const clipIndices = target.clipIndex === 'all'
    ? track.clips.map((_, i) => i)
    : [target.clipIndex];

  for (const clipIndex of clipIndices) {
    const clip = track.clips[clipIndex];
    if (!clip) continue;

    // Get clip's media file path and timeline position
    const filePath = await getClipMediaPath(clip);
    const startTimecode = ticksToTimecode(clip.start.seconds * 254016000000);

    clips.push({
      trackIndex,
      clipIndex,
      filePath,
      duration: clip.duration.seconds,
      startTimecode
    });
  }

  if (clips.length === 0) throw new Error('No valid clips to transcribe');

  // Send to backend for transcription
  const response = await fetch('http://localhost:3001/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clips,
      provider: params.provider || 'local-whisper',
      model: params.model,
      language: params.language,
      diarization: params.diarization
    })
  });

  const { jobId } = await response.json();

  // Poll for completion
  const result = await pollTranscription(jobId);

  // Auto-import to caption track
  await importCaptions(jobId, params.captionTrackIndex || 0);

  return { jobId, words: result.result?.words.length, segments: result.result?.segments.length };
}

async function pollTranscription(jobId: string, maxAttempts = 300) {
  for (let i = 0; i < maxAttempts; i++) {
    const response = await fetch(`http://localhost:3001/api/transcribe/${jobId}`);
    const job = await response.json();

    if (job.status === 'completed') return job;
    if (job.status === 'failed') throw new Error(job.error);

    // Report progress
    window.parent.postMessage({
      type: 'TRANSCRIPTION_PROGRESS',
      jobId,
      progress: job.progress
    }, '*');

    await new Promise(r => setTimeout(r, 2000));
  }
  throw new Error('Transcription timeout');
}

async function importCaptions(jobId: string, captionTrackIndex: number) {
  const response = await fetch('http://localhost:3001/api/transcribe/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId, captionTrackIndex })
  });

  const { captionPath } = await response.json();

  // Import SRT to Premiere caption track via CEP
  const script = `
    var seq = app.project.activeSequence;
    var captionTrack = seq.captions.addTrack();
    captionTrack.importCaptions("${captionPath.replace(/\\/g, '\\\\')}", "srt");
  `;

  return new Promise((resolve, reject) => {
    window.__adobe_cep__.evalScript(script, (result) => {
      if (result.includes('error')) reject(new Error(result));
      else resolve(result);
    });
  });
}

async function deleteWordsFromCaption(sequence: any, target: Target, params: DeleteWordsParams) {
  const captionTrack = sequence.captions.tracks[target.captionTrackIndex];
  if (!captionTrack) throw new Error('Caption track not found');

  const wordsToDelete = params.words.map(w => w.toLowerCase());
  const ripple = params.ripple !== false;

  // Get all caption paragraphs with word-level timing
  const paragraphs = captionTrack.paragraphs;

  for (const para of paragraphs) {
    const words = para.text.split(/\s+/);
    const filteredWords = words.filter(w => !wordsToDelete.includes(w.toLowerCase().replace(/[.,!?]/g, '')));

    if (filteredWords.length !== words.length) {
      // Calculate new timing based on remaining words
      const wordsWithTiming = await getWordTimings(para);
      const keptWords = wordsWithTiming.filter(w => !wordsToDelete.includes(w.word.toLowerCase()));

      if (keptWords.length > 0) {
        para.setInPoint(timecodeToTicks(secondsToTimecode(keptWords[0].start)));
        para.setOutPoint(timecodeToTicks(secondsToTimecode(keptWords[keptWords.length - 1].end)));
        para.text = keptWords.map(w => w.word).join(' ');
      } else if (ripple) {
        // Remove entire paragraph - ripple delete in timeline
        await rippleDeleteAtTime(sequence, para.inPoint.seconds);
      }
    }
  }
}

async function deleteSilenceFromCaption(sequence: any, target: Target, params: DeleteSilenceParams) {
  const captionTrack = sequence.captions.tracks[target.captionTrackIndex];
  if (!captionTrack) throw new Error('Caption track not found');

  const minGap = params.minDuration || 0.5;
  const ripple = params.ripple !== false;

  const paragraphs = captionTrack.paragraphs;
  const gaps = [];

  for (let i = 0; i < paragraphs.length - 1; i++) {
    const currentEnd = paragraphs[i].outPoint.seconds;
    const nextStart = paragraphs[i + 1].inPoint.seconds;
    const gap = nextStart - currentEnd;

    if (gap > minGap) {
      gaps.push({ start: currentEnd, end: nextStart, duration: gap });
    }
  }

  // Ripple delete gaps (process in reverse to maintain indices)
  for (const gap of gaps.reverse()) {
    await rippleDeleteAtTime(sequence, gap.start, gap.duration);
  }
}

async function searchAndCut(sequence: any, target: Target, params: SearchAndCutParams) {
  const captionTrack = sequence.captions.tracks[target.captionTrackIndex];
  if (!captionTrack) throw new Error('Caption track not found');

  const query = params.query.toLowerCase();
  const action = params.action || 'extract';

  const paragraphs = captionTrack.paragraphs;
  const matches = [];

  for (const para of paragraphs) {
    if (para.text.toLowerCase().includes(query)) {
      matches.push({
        inPoint: para.inPoint.seconds,
        outPoint: para.outPoint.seconds,
        text: para.text
      });
    }
  }

  if (action === 'mark') {
    // Add markers at match positions
    for (const match of matches) {
      sequence.markers.create({
        time: timecodeToTicks(secondsToTimecode(match.inPoint)),
        comment: `Match: "${match.text.substring(0, 50)}..."`,
        color: 'blue'
      });
    }
  } else if (action === 'extract') {
    // Create subclips for each match
    for (const match of matches) {
      await createSubclip(sequence, match.inPoint, match.outPoint, match.text);
    }
  } else if (action === 'delete') {
    // Ripple delete matching sections
    for (const match of matches.reverse()) {
      await rippleDeleteAtTime(sequence, match.inPoint, match.outPoint - match.inPoint);
    }
  }

  return { matches: matches.length, action };
}

async function insertCaption(sequence: any, target: Target, params: InsertCaptionParams) {
  const captionTrack = sequence.captions.tracks[target.captionTrackIndex || 0];
  if (!captionTrack) throw new Error('Caption track not found');

  captionTrack.paragraphs.add({
    inPoint: timecodeToTicks(params.time),
    outPoint: timecodeToTicks(secondsToTimecode(timecodeToSeconds(params.time) + 3)),
    text: params.text
  });
}

async function updateCaption(sequence: any, target: Target, params: UpdateCaptionParams) {
  const captionTrack = sequence.captions.tracks[target.captionTrackIndex || 0];
  if (!captionTrack) throw new Error('Caption track not found');

  const para = captionTrack.paragraphs[params.captionIndex];
  if (!para) throw new Error('Caption paragraph not found');

  para.text = params.newText;
}

// ===== HELPER FUNCTIONS =====

function getClip(sequence: any, target: Target) {
  const trackType = target.trackType || 'videoTracks';
  const trackIndex = target.trackIndex || 0;
  const track = sequence[trackType][trackIndex];
  return track?.clips[target.clipIndex];
}

async function getClipMediaPath(clip: any) {
  // Use CEP to get file path
  return new Promise((resolve) => {
    window.__adobe_cep__.evalScript(`
      (function() {
        var clip = app.project.activeSequence.videoTracks[0].clips[0]; // placeholder
        return clip.projectItem.mediaPath;
      })()
    `, (result: string) => resolve(result));
  });
}

async function getWordTimings(paragraph: any) {
  // Return word-level timing for a caption paragraph
  return new Promise((resolve) => {
    window.__adobe_cep__.evalScript(`
      (function() {
        var para = app.project.activeSequence.captions.tracks[0].paragraphs[0]; // placeholder
        return JSON.stringify(para.words.map(w => ({word: w.text, start: w.start.seconds, end: w.end.seconds})));
      })()
    `, (result: string) => resolve(JSON.parse(result)));
  });
}

async function rippleDeleteAtTime(sequence: any, timeSeconds: number, duration?: number) {
  const script = `
    (function() {
      var seq = app.project.activeSequence;
      var time = ${timeSeconds * 254016000000};
      var duration = ${duration ? duration * 254016000000 : 'undefined'};
      seq.rippleDelete(time, duration);
    })()
  `;
  return new Promise((resolve, reject) => {
    window.__adobe_cep__.evalScript(script, (result) => {
      if (result.includes('error')) reject(new Error(result));
      else resolve(result);
    });
  });
}

async function createSubclip(sequence: any, inSec: number, outSec: number, name: string) {
  const script = `
    (function() {
      var seq = app.project.activeSequence;
      var inPoint = ${inSec * 254016000000};
      var outPoint = ${outSec * 254016000000};
      var subclip = seq.createSubclip(inPoint, outPoint);
      subclip.name = "${name.replace(/"/g, '\\"').substring(0, 50)}";
    })()
  `;
  return new Promise((resolve, reject) => {
    window.__adobe_cep__.evalScript(script, (result) => {
      if (result.includes('error')) reject(new Error(result));
      else resolve(result);
    });
  });
}

function timecodeToTicks(tc: string): number {
  const [hours, minutes, seconds, frames] = tc.split(':').map(Number);
  const frameRate = 24;
  const totalFrames = ((hours * 60 + minutes) * 60 + seconds) * frameRate + frames;
  return Math.round(totalFrames * 254016000000 / frameRate);
}

function ticksToTimecode(ticks: number, frameRate = 24): string {
  const totalFrames = Math.round(ticks * frameRate / 254016000000);
  const hours = Math.floor(totalFrames / (3600 * frameRate));
  const minutes = Math.floor((totalFrames % (3600 * frameRate)) / (60 * frameRate));
  const seconds = Math.floor((totalFrames % (60 * frameRate)) / frameRate);
  const frames = totalFrames % frameRate;
  return `${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}:${String(frames).padStart(2,'0')}`;
}

function timecodeToSeconds(tc: string): number {
  const [h, m, s, f] = tc.split(':').map(Number);
  return h * 3600 + m * 60 + s + f / 24;
}

function secondsToTimecode(sec: number, frameRate = 24): string {
  const totalFrames = Math.round(sec * frameRate);
  const hours = Math.floor(totalFrames / (3600 * frameRate));
  const minutes = Math.floor((totalFrames % (3600 * frameRate)) / (60 * frameRate));
  const seconds = Math.floor((totalFrames % (60 * frameRate)) / frameRate);
  const frames = totalFrames % frameRate;
  return `${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}:${String(frames).padStart(2,'0')}`;
}

// ===== TYPE DEFINITIONS =====

interface EditPlan {
  version: string;
  operations: Operation[];
  export?: ExportConfig;
}

interface Operation {
  type: 'trim' | 'transition' | 'audioGain' | 'addEffect' | 'setKeyframes' | 'colorGrade' | 'export' |
        'transcribe' | 'deleteWords' | 'deleteSilence' | 'searchAndCut' | 'insertCaption' | 'updateCaption';
  target: Target;
  params: any;
}

interface Target {
  trackType?: 'videoTracks' | 'audioTracks';
  trackIndex?: number;
  clipIndex?: number | 'all';
  between?: [number, number];
  captionTrackIndex?: number;
}

interface TrimParams {
  inPoint?: string;
  outPoint?: string;
}

interface TransitionParams {
  type?: string;
  duration?: string;
  alignment?: 'startAtCut' | 'centerAtCut' | 'endAtCut';
}

interface AudioGainParams {
  gainDb?: number;
  keyframes?: Array<{ time: string; value: number }>;
}

interface TranscribeParams {
  provider?: 'local-whisper' | 'openai';
  model?: string;
  language?: string;
  wordTimestamps?: boolean;
  diarization?: boolean;
  captionTrackIndex?: number;
}

interface DeleteWordsParams {
  words: string[];
  caseSensitive?: boolean;
  ripple?: boolean;
}

interface DeleteSilenceParams {
  minDuration?: number;
  ripple?: boolean;
}

interface SearchAndCutParams {
  query: string;
  action: 'extract' | 'delete' | 'mark';
}

interface InsertCaptionParams {
  time: string;
  text: string;
}

interface UpdateCaptionParams {
  captionIndex: number;
  newText: string;
}

interface ExportConfig {
  preset: string;
  destination: string;
}