# Premiere Pro AI Agent - Architecture Overview

## Core Components

### 1. Natural Language Parser (LLM)
- Input: User text prompt
- Output: Structured EditPlan JSON
- Uses: Function calling / structured output

### 2. EditPlan Schema
```json
{
  "version": "1.0",
  "targetApp": "premiere" | "aftereffects" | "both",
  "operations": [
    {
      "type": "trim",
      "target": {"track": "V1", "clipIndex": 0},
      "params": {"inPoint": "00:00:02:00", "outPoint": "00:00:10:00"}
    },
    {
      "type": "transition",
      "target": {"track": "V1", "between": [0, 1]},
      "params": {"type": "crossDissolve", "duration": "00:00:01:00"}
    },
    {
      "type": "audioGain",
      "target": {"track": "A2", "clipIndex": "all"},
      "params": {"gainDb": -6, "keyframes": [{"time": "00:00:05:00", "value": -12}]}
    }
  ],
  "export": {
    "preset": "H.264 1080p",
    "destination": "~/exports/final.mp4"
  }
}
```

### 3. Execution Engine (UXP Panel + Node.js Bridge)
- UXP Panel runs in Premiere/After Effects (TypeScript)
- Communicates with local Node.js server via WebSocket/HTTP
- Node.js handles LLM calls, plan validation, orchestration

### 4. Project State Manager
- Reads current sequence: tracks, clips, markers, effects
- Provides context to LLM for reference resolution
- Tracks undo history for safety

### 5. Transcription Engine
- Speech-to-text via local Whisper or cloud API
- Word-level timestamps for precise editing
- Syncs with Premiere caption track
- Enables text-based editing operations

### 6. Voice Input Engine (NEW)
- Real-time speech recognition via voicemode/Whisper
- Voice activity detection (VAD)
- Wake word / push-to-talk support
- Streams transcript to LLM for immediate planning

### 7. After Effects Effect Library (NEW)
- Cole Bennett / Music Video style presets
- One-command application: "add glitch transition", "RGB split", "camera shake"
- Parameterized for customization
- Works on selected layers or new adjustment layers

## Adobe UXP API Reference (Key Classes)

### Premiere Pro
- `app.project` - Project access
- `app.project.activeSequence` - Current timeline
- `sequence.videoTracks[]` / `audioTracks[]` - Track arrays
- `track.clips[]` - Clip objects
- `clip.inPoint`, `clip.outPoint`, `clip.duration` - Timecode
- `clip.components[]` - Effects/components (Lumetri, transitions)
- `app.encoder` - Export queue (Media Encoder integration)
- `sequence.captions` - Caption track access (Premiere 24+)
- `caption.paragraphs[]` - Text segments with timecodes

### After Effects
- `app.project` - Project access
- `app.project.activeItem` - Current comp
- `comp.layers[]` - Layer array
- `layer.property("Transform").property("Position")` - Transform props
- `layer.Effects.addProperty("EffectName")` - Add effects
- `effect.property("ParameterName").setValue()` - Set effect params
- `layer.addKeyframe(time, value)` - Animation

## Transcription Integration

### STT Providers
| Provider | Cost | Speed | Accuracy | Offline |
|----------|------|-------|----------|---------|
| **Local Whisper (faster-whisper)** | Free | ~0.3x realtime | High | ✅ |
| **OpenAI Whisper API** | $0.006/min | ~0.1x realtime | Highest | ❌ |
| **Deepgram Nova-2** | $0.0043/min | ~0.05x realtime | High | ❌ |
| **AssemblyAI** | $0.01/min | ~0.1x realtime | High | ❌ |

### Caption Track Workflow
1. **Transcribe** → Generate word-level JSON: `{word, start, end, confidence, speaker}`
2. **Import to Premiere** → Create caption track with timed captions
3. **Edit via text** → User edits transcript → Agent calculates timeline edits
4. **Apply edits** → Ripple delete, trim, or split based on text changes

### Text-Based Edit Operations
```json
{
  "type": "transcribe",
  "target": {"trackType": "audioTracks", "trackIndex": 0, "clipIndex": "all"},
  "params": {
    "provider": "local-whisper",
    "model": "large-v3",
    "language": "en",
    "wordTimestamps": true,
    "diarization": true
  }
}
{
  "type": "deleteWords",
  "target": {"captionTrackIndex": 0},
  "params": {
    "words": ["um", "uh", "like", "you know"],
    "caseSensitive": false,
    "ripple": true
  }
}
{
  "type": "deleteSilence",
  "target": {"captionTrackIndex": 0},
  "params": {
    "minDuration": 0.5,
    "ripple": true
  }
}
{
  "type": "searchAndCut",
  "target": {"captionTrackIndex": 0},
  "params": {
    "query": "the part about pricing",
    "action": "extract"  // or "delete", "mark"
  }
}
```

## Voice Input Integration

### Architecture
```
┌─────────────┐     WebSocket      ┌─────────────┐     HTTP/WS      ┌─────────────┐
│   voicemode │ ◄────────────────► │  Voice      │ ◄─────────────► │  Agent      │
│  (STT/TTS)  │   Audio Stream     │  Bridge     │   Edit Plan      │  Backend    │
└─────────────┘                    │  (Node.js)  │                  └─────────────┘
                                   └─────────────┘
```

### Voice Commands
- **Wake word**: "Hey Agent" / "Okay Premiere"
- **Push-to-talk**: Hold key (default: `Ctrl+Space`)
- **Continuous**: Always listening mode

### Voice → Edit Flow
1. User speaks: *"Cut the part where I say um and uh"*
2. voicemode STT → text
3. Voice Bridge sends to Agent Backend `/api/plan`
4. Agent generates EditPlan with `deleteWords` operation
5. UXP executes in Premiere
6. voicemode TTS confirms: *"Removed 12 filler words"*

## After Effects Effect Library - Cole Bennett Style

### Preset Categories
| Category | Effects | Example Commands |
|----------|---------|------------------|
| **Glitch/Digital** | Bad TV, Digital Glitch, Datamosh, Pixel Sort | "add glitch transition", "datamosh this clip" |
| **RGB/Color Split** | RGB Split, Chromatic Aberration, Color Channel Offset | "RGB split at beat", "chromatic aberration" |
| **Shake/Motion** | Camera Shake, Earthquake, Handheld, Whip Pan | "add camera shake", "whip pan transition" |
| **Flash/Strobe** | Strobe, Flash, Lightning, White Flash | "strobe on beat", "white flash at 0:30" |
| **VHS/Retro** | VHS, CRT, Scanlines, Noise, Film Grain | "VHS look", "add film grain" |
| **Speed/Ramping** | Time Remap, Speed Ramp, Freeze Frame, Reverse | "speed ramp at drop", "freeze frame" |
| **Text/Typography** | Typewriter, Glitch Text, Kinetic, Bounce | "typewriter text", "kinetic typography" |
| **Transitions** | Zoom, Spin, Slide, Morph, Match Cut | "zoom transition", "spin transition" |

### Effect Application
```json
{
  "type": "applyEffect",
  "target": {"layerIndex": 0, "compName": "Main"},
  "params": {
    "preset": "cole-bennett-glitch",
    "intensity": 0.8,
    "beatSync": true,
    "duration": "00:00:01:00"
  }
}
{
  "type": "addAdjustmentLayer",
  "target": {"compName": "Main", "aboveLayer": 0},
  "params": {
    "effects": ["RGB Split", "Camera Shake", "Strobe"],
    "duration": "00:00:02:00"
  }
}
```

## Security Model
- UXP plugins require user consent for file system access
- Localhost communication needs manifest permission
- No remote code execution without explicit user install

## Development Setup
1. `npm create @adobe/uxp-plugin` - Scaffold UXP plugin
2. Manifest v5: `"host": {"app": "PRPR", "minVersion": "24.0"}`
3. Debug: `npm run watch` + Premiere → Window → Extensions → Your Plugin
4. Package: `npm run build` → `.ccx` file for distribution