// Premiere/AE AI Agent - Unified Backend Server
// Handles LLM planning, transcription, voice bridge for both Premiere Pro and After Effects

import express from 'express';
import cors from 'cors';
import { Anthropic } from '@anthropic-ai/sdk';
import { z } from 'zod';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || 'your-api-key-here'
});

// ===== UNIFIED SCHEMAS =====

// Premiere Operations
const PremiereOpSchema = z.object({
  type: z.enum([
    'trim', 'transition', 'audioGain', 'addEffect', 'setKeyframes',
    'colorGrade', 'export', 'transcribe', 'deleteWords', 'deleteSilence',
    'searchAndCut', 'insertCaption', 'updateCaption'
  ]),
  target: z.object({
    trackType: z.enum(['videoTracks', 'audioTracks']).optional(),
    trackIndex: z.number().optional(),
    clipIndex: z.union([z.number(), z.literal('all')]).optional(),
    between: z.tuple([z.number(), z.number()]).optional(),
    captionTrackIndex: z.number().optional()
  }),
  params: z.record(z.any())
});

// After Effects Operations
const AEOpSchema = z.object({
  type: z.enum([
    'applyEffect', 'addAdjustmentLayer', 'animateProperty', 'addLayer',
    'precompose', 'setKeyframes', 'trimLayer', 'addExpression'
  ]),
  target: z.object({
    layerIndex: z.number().optional(),
    layerName: z.string().optional(),
    compName: z.string().optional(),
    aboveLayer: z.number().optional(),
    layerIndices: z.array(z.number()).optional()
  }),
  params: z.record(z.any())
});

// Unified Operation
const OperationSchema = z.union([PremiereOpSchema, AEOpSchema]);

const EditPlanSchema = z.object({
  version: z.string(),
  targetApp: z.enum(['premiere', 'aftereffects', 'both']).default('premiere'),
  operations: z.array(OperationSchema),
  export: z.object({
    preset: z.string(),
    destination: z.string()
  }).optional()
});

const TranscriptionJobSchema = z.object({
  jobId: z.string(),
  status: z.enum(['pending', 'processing', 'completed', 'failed']),
  provider: z.string(),
  clips: z.array(z.object({
    trackIndex: z.number(),
    clipIndex: z.number(),
    filePath: z.string(),
    duration: z.number()
  })),
  result: z.object({
    words: z.array(z.object({
      word: z.string(),
      start: z.number(),
      end: z.number(),
      confidence: z.number(),
      speaker: z.string().optional()
    })),
    segments: z.array(z.object({
      text: z.string(),
      start: z.number(),
      end: z.number(),
      speaker: z.string().optional()
    })),
    language: z.string()
  }).optional(),
  error: z.string().optional(),
  progress: z.number().optional(),
  createdAt: z.number(),
  updatedAt: z.number()
});

const transcriptionJobs = new Map();

const SYSTEM_PROMPT = `You are an expert video editor for both Premiere Pro and After Effects. Convert natural language editing requests into structured EditPlan JSON.

TARGET APPS:
- "premiere": Timeline editing, cuts, transitions, audio, captions, export
- "aftereffects": Motion graphics, VFX, expressions, layers, animations
- "both": Round-trip workflows (e.g., "edit in Premiere, send to AE for glitch effects")

PREMIERE OPERATIONS:
1. trim - Cut clips: {inPoint, outPoint} in timecode "HH:MM:SS:FF"
2. transition - Add transition: {type: "crossDissolve|dipToBlack|...", duration: "HH:MM:SS:FF"}
3. audioGain - Adjust volume: {gainDb: number, keyframes: [{time, value}]}
4. addEffect - Add effect: {effectName, params: {...}}
5. setKeyframes - Animate: {property, keyframes: [{time, value}]}
6. colorGrade - Lumetri: {exposure, contrast, highlights, shadows, temperature, tint, saturation}
7. export - Queue export: {preset, destination}
8. transcribe - STT: {provider, model, language, wordTimestamps, diarization}
9. deleteWords - Remove filler from captions: {words: [], caseSensitive, ripple}
10. deleteSilence - Remove gaps: {minDuration, ripple}
11. searchAndCut - Find text: {query, action: "extract|delete|mark"}
12. insertCaption - Add caption: {time, text}
13. updateCaption - Modify caption: {captionIndex, newText}

AFTER EFFECTS OPERATIONS:
1. applyEffect - Apply preset: {preset, intensity, beatSync, duration}
   PRESETS: cole-bennett-glitch, datamosh, pixel-sort, rgb-split, chromatic-aberration,
            color-channel-offset, camera-shake, earthquake, handheld, whip-pan,
            strobe, white-flash, lightning-flash, vhs-look, crt-monitor, film-grain,
            speed-ramp, freeze-frame, reverse-clip, typewriter, glitch-text,
            kinetic-text, bounce-text, zoom-transition, spin-transition,
            slide-transition, morph-transition
2. addAdjustmentLayer - Add adj layer with effects: {effects: [], duration}
3. animateProperty - Keyframe animation: {propertyPath, keyframes: [{time, value}], ease}
4. addLayer - Create layer: {layerType: "solid|text|null|shape|adjustment", name, color, text, fontSize, inPoint, outPoint}
5. precompose - Precompose layers: {layerIndices: [], name}
6. trimLayer - Trim layer: {inPoint, outPoint}
7. addExpression - Add expression: {propertyPath, expression}

TARGET REFERENCES:
Premiere: trackType, trackIndex (0-based), clipIndex (0-based or "all"), between, captionTrackIndex
AE: layerIndex (0-based), layerName, compName, aboveLayer, layerIndices

TIMECODE: "HH:MM:SS:FF" (Premiere: 24fps default, AE: 30fps default)

EXAMPLES:
- "Cut 2s from start of every clip on V1" → premiere, trim operations
- "Add glitch transition between clips 2-3" → premiere, transition
- "Transcribe dialogue on A1, remove um/uh" → premiere, transcribe + deleteWords
- "Apply cole-bennett-glitch to layer 1 in AE" → aftereffects, applyEffect
- "Add RGB split on beat, camera shake on drop" → aftereffects, applyEffect (multiple)
- "Create text 'DROP' with typewriter effect" → aftereffects, addLayer + applyEffect
- "Edit in Premiere, send to AE for glitch effects" → both, premiere ops + AE ops

Output ONLY valid JSON matching the schema. No explanations.`;

function ticksToTimecode(ticks, frameRate = 24) {
  const totalFrames = Math.round(ticks * frameRate / 254016000000);
  const hours = Math.floor(totalFrames / (3600 * frameRate));
  const minutes = Math.floor((totalFrames % (3600 * frameRate)) / (60 * frameRate));
  const seconds = Math.floor((totalFrames % (60 * frameRate)) / frameRate);
  const frames = totalFrames % frameRate;
  return `${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}:${String(frames).padStart(2,'0')}`;
}

function timecodeToSeconds(tc) {
  const [h, m, s, f] = tc.split(':').map(Number);
  return h * 3600 + m * 60 + s + f / 24;
}

function secondsToTimecode(sec, frameRate = 24) {
  const totalFrames = Math.round(sec * frameRate);
  const hours = Math.floor(totalFrames / (3600 * frameRate));
  const minutes = Math.floor((totalFrames % (3600 * frameRate)) / (60 * frameRate));
  const seconds = Math.floor((totalFrames % (60 * frameRate)) / frameRate);
  const frames = totalFrames % frameRate;
  return `${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}:${String(frames).padStart(2,'0')}`;
}

// ===== TRANSCRIPTION ENGINE =====

async function transcribeWithLocalWhisper(audioPath, options = {}) {
  const { model = 'large-v3', language = 'en', wordTimestamps = true, diarization = false } = options;
  const args = [
    '-m', 'faster_whisper.transcribe',
    audioPath, '--model', model, '--language', language,
    '--word_timestamps', wordTimestamps.toString(),
    '--vad_filter', 'true', '--output_format', 'json'
  ];
  if (diarization) args.push('--diarization', 'true');

  return new Promise((resolve, reject) => {
    const proc = spawn('python', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    proc.stdout.on('data', d => stdout += d);
    proc.stderr.on('data', d => stderr += d);
    proc.on('close', code => {
      if (code === 0) {
        try { resolve(JSON.parse(stdout)); }
        catch (e) { reject(new Error(`Failed to parse whisper output: ${stdout}`)); }
      } else { reject(new Error(`Whisper failed (${code}): ${stderr}`)); }
    });
  });
}

async function transcribeWithOpenAI(audioPath, options = {}) {
  const FormData = (await import('form-data')).default;
  const form = new FormData();
  form.append('file', fs.createReadStream(audioPath));
  form.append('model', options.model || 'whisper-1');
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  if (options.language) form.append('language', options.language);

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`, ...form.getHeaders() },
    body: form
  });
  if (!response.ok) throw new Error(`OpenAI API error: ${response.statusText}`);
  return response.json();
}

async function processTranscriptionJob(jobId) {
  const job = transcriptionJobs.get(jobId);
  if (!job) return;

  job.status = 'processing';
  job.updatedAt = Date.now();

  try {
    const allWords = [], allSegments = [];
    let totalDuration = 0;

    for (const clip of job.clips) {
      job.progress = Math.round((totalDuration / job.clips.reduce((a, c) => a + c.duration, 0)) * 100);
      job.updatedAt = Date.now();

      let result;
      if (job.provider === 'local-whisper') {
        result = await transcribeWithLocalWhisper(clip.filePath, { model: job.model, language: job.language, wordTimestamps: true, diarization: job.diarization });
      } else if (job.provider === 'openai') {
        result = await transcribeWithOpenAI(clip.filePath, { model: job.model, language: job.language });
      }

      const clipStartSec = timecodeToSeconds(clip.startTimecode);
      if (result.words) {
        for (const w of result.words) {
          allWords.push({ word: w.word, start: w.start + clipStartSec, end: w.end + clipStartSec, confidence: w.probability || w.confidence || 1.0, speaker: w.speaker || 'Speaker 1' });
        }
      }
      if (result.segments) {
        for (const s of result.segments) {
          allSegments.push({ text: s.text, start: s.start + clipStartSec, end: s.end + clipStartSec, speaker: s.speaker || 'Speaker 1' });
        }
      }
      totalDuration += clip.duration;
    }

    job.result = { words: allWords.sort((a, b) => a.start - b.start), segments: allSegments.sort((a, b) => a.start - b.start), language: job.language || 'en' };
    job.status = 'completed';
    job.progress = 100;
    job.updatedAt = Date.now();
    console.log(`✅ Transcription job ${jobId} completed: ${allWords.length} words`);
  } catch (error) {
    job.status = 'failed';
    job.error = error.message;
    job.updatedAt = Date.now();
    console.error(`❌ Transcription job ${jobId} failed:`, error);
  }
}

// ===== API ROUTES =====

// POST /api/plan - Generate edit plan from prompt
app.post('/api/plan', async (req, res) => {
  try {
    const { prompt, projectState } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Prompt required' });

    const contextPrompt = `User request: "${prompt}"\n\nCurrent project state:\n${JSON.stringify(projectState, null, 2)}\n\nGenerate EditPlan JSON:`;

    const response = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      maxTokens: 4096,
      temperature: 0.1,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: contextPrompt }]
    });

    const content = response.content[0].text;
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON found in response');

    const plan = JSON.parse(jsonMatch[0]);
    const validated = EditPlanSchema.parse(plan);

    res.json({ plan: validated });
  } catch (error) {
    console.error('Plan generation error:', error);
    res.status(500).json({ error: 'Failed to generate plan', details: error instanceof Error ? error.message : String(error) });
  }
});

// POST /api/transcribe - Start transcription job
app.post('/api/transcribe', async (req, res) => {
  try {
    const { clips, provider = 'local-whisper', model, language, diarization } = req.body;
    if (!clips || !clips.length) return res.status(400).json({ error: 'No clips provided' });

    const jobId = `transcribe_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const job = { jobId, status: 'pending', provider, model: model || (provider === 'local-whisper' ? 'large-v3' : 'whisper-1'), language: language || 'en', diarization: diarization || false, clips: clips.map(c => ({ trackIndex: c.trackIndex, clipIndex: c.clipIndex, filePath: c.filePath, duration: c.duration, startTimecode: c.startTimecode })), createdAt: Date.now(), updatedAt: Date.now(), progress: 0 };

    transcriptionJobs.set(jobId, job);
    processTranscriptionJob(jobId);
    res.json({ jobId, status: 'pending' });
  } catch (error) {
    console.error('Transcription start error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/transcribe/:jobId', (req, res) => {
  const job = transcriptionJobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
});

app.post('/api/transcribe/import', async (req, res) => {
  try {
    const { jobId, captionTrackIndex = 0, format = 'srt' } = req.body;
    const job = transcriptionJobs.get(jobId);
    if (!job || job.status !== 'completed') return res.status(400).json({ error: 'Transcription not ready' });

    const srtContent = job.result.segments.map((seg, i) => {
      const start = secondsToTimecode(seg.start).replace(':', ',').replace(':', ',');
      const end = secondsToTimecode(seg.end).replace(':', ',').replace(':', ',');
      return `${i + 1}\n${start} --> ${end}\n${seg.text}\n`;
    }).join('\n');

    const captionPath = path.join(process.cwd(), `caption_${jobId}.srt`);
    fs.writeFileSync(captionPath, srtContent);
    res.json({ success: true, captionPath, format, captionTrackIndex, wordCount: job.result.words.length, segmentCount: job.result.segments.length });
  } catch (error) {
    console.error('Caption import error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/validate - Validate plan against project state
app.post('/api/validate', (req, res) => {
  try {
    const { plan, projectState } = req.body;
    const validated = EditPlanSchema.parse(plan);
    const warnings = [];

    for (const op of validated.operations) {
      if (op.target.captionTrackIndex !== undefined) continue;
      const trackType = op.target.trackType || 'videoTracks';
      const trackIndex = op.target.trackIndex ?? 0;
      const trackCount = projectState?.[trackType]?.[trackIndex]?.clips ?? 0;
      if (op.target.clipIndex !== undefined && op.target.clipIndex !== 'all' && typeof op.target.clipIndex === 'number' && op.target.clipIndex >= trackCount) {
        warnings.push(`Operation ${op.type}: clipIndex ${op.target.clipIndex} exceeds track ${trackType}[${trackIndex}] length ${trackCount}`);
      }
      if (op.target.between && (op.target.between[0] >= trackCount || op.target.between[1] >= trackCount)) {
        warnings.push(`Transition: clip indices exceed track length`);
      }
    }

    res.json({ valid: true, warnings });
  } catch (error) {
    res.status(400).json({ valid: false, error: error.message });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// ===== AVAILABLE PRESETS ENDPOINT =====
app.get('/api/presets', (req, res) => {
  res.json({
    premiere: {},
    aftereffects: {
      'Glitch/Digital': ['cole-bennett-glitch', 'datamosh', 'pixel-sort'],
      'RGB/Color': ['rgb-split', 'chromatic-aberration', 'color-channel-offset'],
      'Shake/Motion': ['camera-shake', 'earthquake', 'handheld', 'whip-pan'],
      'Flash/Strobe': ['strobe', 'white-flash', 'lightning-flash'],
      'VHS/Retro': ['vhs-look', 'crt-monitor', 'film-grain'],
      'Speed': ['speed-ramp', 'freeze-frame', 'reverse-clip'],
      'Text': ['typewriter', 'glitch-text', 'kinetic-text', 'bounce-text'],
      'Transitions': ['zoom-transition', 'spin-transition', 'slide-transition', 'morph-transition']
    }
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 AI Agent Server running on http://localhost:${PORT}`);
  console.log(`   POST /api/plan - Generate edit plan (Premiere + AE)`);
  console.log(`   POST /api/transcribe - Start transcription`);
  console.log(`   GET  /api/transcribe/:jobId - Check transcription`);
  console.log(`   POST /api/transcribe/import - Import captions`);
  console.log(`   POST /api/validate - Validate plan`);
  console.log(`   GET  /api/presets - List AE presets`);
  console.log(`   GET  /api/health - Health check`);
});