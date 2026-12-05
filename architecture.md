# Premiere AI Agent - Architecture Overview

## Core Components

### 1. Natural Language Parser (LLM)
- Input: User text/voice prompt
- Output: Structured EditPlan JSON
- Uses: Function calling / structured output

### 2. EditPlan Schema
```json
{
  "version": "1.0",
  "targetApp": "premiere" | "aftereffects" | "davinci" | "capcut" | "both" | "multi",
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

### 6. Voice Input Engine
- Real-time speech recognition via voicemode/Whisper
- Voice activity detection (VAD)
- Wake word / push-to-talk support
- Streams transcript to LLM for immediate planning

### 7. After Effects Effect Library
- Cole Bennett / Music Video style presets
- One-command application: "add glitch transition", "RGB split", "camera shake"
- Parameterized for customization
- Works on selected layers or new adjustment layers

### 8. Podcast Multicam Engine (NEW)
- Multi-camera sequence creation from separate files
- Auto-sync via audio waveform matching or timecode
- Speaker detection & diarization
- AI-powered edit decisions (who's speaking, cut to speaker)
- Podcast-specific templates (intro, segments, outro)
- Voice-controlled workflow: "Set up 3-cam podcast, sync audio, cut to speaker"

### 9. AI Audio Enhancement (NEW)
- Noise reduction (RNNoise, DeepFilterNet)
- Loudness normalization (EBU R128, ATSC A/85, YouTube -14 LUFS)
- Voice isolation / stem separation (Demucs, UVR5)
- EQ matching / voice clarity enhancement
- De-essing, de-reverb, de-click
- Auto-ducking music under dialogue
- Podcast preset: "Broadcast ready audio"

### 10. CapCut Integration (NEW)
- CapCut Desktop API (limited - reverse engineered)
- Project file manipulation (.draft_content.json)
- Template-based editing
- Export queue integration
- Cross-platform project export (CapCut ↔ Premiere XML/FCPXML)

### 11. DaVinci Resolve Integration (NEW)
- Python API (DaVinci Resolve Scripting)
- Fusion node graph manipulation
- Fairlight audio automation
- Color grading via LUT application
- Timeline editing via Python
- Render queue management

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

### DaVinci Resolve (Python API)
```python
import DaVinciResolveScript as dvr
resolve = dvr.scriptapp("Resolve")
project = resolve.GetProjectManager().GetCurrentProject()
timeline = project.GetCurrentTimeline()
mediapool = project.GetMediaPool()
# Timeline editing, color, Fairlight, Fusion, Deliver
```

### CapCut (Desktop)
- Project files: `~/CapCut/User Data/Projects/com.lveditor.draft/`
- Format: JSON (.draft_content.json)
- Reverse-engineered schema for timeline, tracks, effects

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
- **Wake word**: "Hey Agent" / "Okay Premiere" / "Hey Premiere" / "Agent"
- **Push-to-talk**: Hold key (default: `Ctrl+Space`)
- **Continuous**: Always listening mode

### Voice → Edit Flow
1. User speaks: *"Cut the part where I say um and uh"*
2. voicemode STT → text
3. Voice Bridge sends to Agent Backend `/api/plan`
4. Agent generates EditPlan with `deleteWords` operation
5. UXP executes in Premiere
6. voicemode TTS confirms: *"Removed 12 filler words"*

## Podcast Multicam Workflow (NEW)

### Setup Voice Commands
```
"Set up 3-camera podcast: Cam A (host), Cam B (guest), Cam C (wide)"
"Sync all cameras to audio track A1 using waveform matching"
"Auto-cut to whoever is speaking, add 2-second reaction shots"
"Create podcast template: intro music, segment markers, outro"
"Export podcast version: loudness -16 LUFS, mono sum"
"Add chapter markers from transcript topics"
```

### Auto-Sync Methods
1. **Waveform Correlation** - Match audio waveforms across tracks
2. **Timecode** - If cameras jam-synced
3. **Content Hash** - Frame fingerprinting for drift correction
4. **Manual Sync Points** - Clap/slate detection

### AI Edit Decisions
- **Speaker Diarization** → Cut to active speaker
- **Reaction Shots** → Show listener 2s after speaker change
- **Wide Shot** → Every 30s or at topic changes
- **B-roll Insertion** → From keyword matches in transcript

## AI Audio Enhancement Pipeline (NEW)

### Processing Chain
```
Raw Audio
    │
    ▼
┌─────────────────────────────────────┐
│ 1. NOISE REDUCTION                  │
│    - RNNoise (real-time, lightweight)│
│    - DeepFilterNet (higher quality)  │
│    - Spectral Gate (traditional)     │
└─────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────┐
│ 2. STEM SEPARATION (Optional)       │
│    - Demucs v4 (vocals/drums/bass)   │
│    - UVR5 (vocals/instrumental)      │
│    - Karaoke isolation               │
└─────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────┐
│ 3. VOICE ENHANCEMENT                │
│    - De-esser (sibilance reduction)  │
│    - De-reverb (room tone removal)   │
│    - Clarity EQ (presence boost)     │
│    - De-click / de-pop               │
└─────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────┐
│ 4. LOUDNESS NORMALIZATION           │
│    - EBU R128 (-23 LUFS broadcast)   │
│    - ATSC A/85 (-24 LKFS TV)         │
│    - YouTube (-14 LUFS)              │
│    - Spotify (-14 LUFS)              │
│    - Podcast (-16 LUFS mono)         │
└─────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────┐
│ 5. AUTO-DUCKING                     │
│    - Music under dialogue            │
│    - Sidechain compression           │
│    - Fade in/out at speech boundaries│
└─────────────────────────────────────┘
    │
    ▼
Enhanced Audio
```

### Preset Configurations
| Preset | Use Case | Chain |
|--------|----------|-------|
| `podcast-broadcast` | Professional podcast | NR → Enhance → -16 LUFS → Duck |
| `youtube-ready` | YouTube videos | NR → Enhance → -14 LUFS |
| `stream-cleanup` | Live stream VODs | NR → Gate → -16 LUFS |
| `interview-rescue` | Noisy interviews | NR → Isolate → Enhance → -16 LUFS |
| `music-video` | Music content | Stem Sep → Enhance → -14 LUFS |

## CapCut Integration (NEW)

### CapCut Desktop Architecture
```
CapCut Project Structure:
~/CapCut/User Data/Projects/com.lveditor.draft/
├── draft_content.json          # Main timeline data
├── draft_meta_info.json        # Project metadata
├── draft_virtual_store.json    # Asset references
└── resources/                  # Local media cache
```

### Supported Operations
| Operation | CapCut Support | Notes |
|-----------|----------------|-------|
| Trim/Split | ✅ | Native |
| Transitions | ✅ | Limited to built-in |
| Text/Titles | ✅ | Rich text support |
| Effects | ⚠️ | Template-based only |
| Keyframes | ✅ | Transform, opacity |
| Audio Mix | ✅ | Volume, fade |
| Color Grade | ⚠️ | Filters only |
| Export | ✅ | Queue via CLI |

### Integration Strategy
1. **Project Export**: Premiere → FCPXML → CapCut (via converter)
2. **Template Sync**: CapCut templates ↔ AE motion graphics
3. **Mobile ↔ Desktop**: CapCut cloud project sync
4. **AI Edit → CapCut**: Generate .draft_content.json from EditPlan

## DaVinci Resolve Integration (NEW)

### Python API Capabilities
```python
# Timeline Editing
timeline = project.GetCurrentTimeline()
timeline.AddTrack("video", 1)  # Add video track
clip = mediapool.AppendToTimeline(clips)  # Add clips
timeline.SetCurrentTimecode("01:00:00:00")

# Color Grading
clip = timeline.GetItemListInTrack("video", 1)[0]
color = clip.GetColorGradeNode()
color.SetLUT(1, "/path/to/lut.cube")
color.SetContrast(1.2)

# Fairlight Audio
track = timeline.GetTrackInfo("audio", 1)
fairlight = project.GetFairlight()
fairlight.AddAudioEffect("Noise Reduction", track)

# Fusion
fusion = project.GetFusion()
comp = fusion.CurrentComp
comp.AddTool("Blur", x, y)

# Render
project.SetRenderSettings({
    "TargetDir": "/exports",
    "Format": "mp4",
    "Codec": "H.264",
    "Resolution": "1920x1080"
})
project.AddRenderJob()
project.StartRendering()
```

### Integration Architecture
```
Agent Backend (Node.js)
    │
    ▼
Python Bridge (FastAPI/stdio)
    │
    ▼
DaVinci Resolve Scripting API
    │
    ▼
Resolve Application
```

## Security Model
- UXP plugins require user consent for file system access
- Localhost communication needs manifest permission
- No remote code execution without explicit user install
- MCP OAuth tokens encrypted at rest
- DaVinci/CapCut integrations run locally only

## Development Setup
1. `npm create @adobe/uxp-plugin` - Scaffold UXP plugin
2. Manifest v5: `"host": {"app": "PRPR", "minVersion": "24.0"}`
3. Debug: `npm run watch` + Premiere → Window → Extensions → Your Plugin
4. Package: `npm run build` → `.ccx` file for distribution
5. DaVinci: External Python script via bridge
6. CapCut: JSON manipulation + CLI export trigger