// Podcast Multicam Engine - Auto-sync, speaker detection, AI editing
// Part of Premiere AI Agent backend

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

export class PodcastEngine {
  constructor(options = {}) {
    this.workDir = options.workDir || path.join(process.cwd(), 'podcast-work');
    this.ffmpegPath = options.ffmpegPath || 'ffmpeg';
    this.whisperModel = options.whisperModel || 'large-v3';

    if (!fs.existsSync(this.workDir)) {
      fs.mkdirSync(this.workDir, { recursive: true });
    }
  }

  // ===== MULTICAM SETUP =====

  async createMulticamProject(config) {
    const {
      name = 'Podcast Episode',
      cameras = [], // [{name: 'Cam A', file: '/path/to/file.mp4', role: 'host'}]
      audioTrack = null, // Separate high-quality audio file
      syncMethod = 'waveform', // 'waveform' | 'timecode' | 'content'
      template = 'standard' // 'standard' | 'interview' | 'panel' | 'solo'
    } = config;

    const projectId = `podcast_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const projectDir = path.join(this.workDir, projectId);
    fs.mkdirSync(projectDir, { recursive: true });

    // Validate inputs
    if (cameras.length < 2) {
      throw new Error('Multicam requires at least 2 camera angles');
    }

    // Copy/link media files
    const mediaFiles = [];
    for (const cam of cameras) {
      const dest = path.join(projectDir, `cam_${cam.name.replace(/\s+/g, '_')}${path.extname(cam.file)}`);
      fs.copyFileSync(cam.file, dest);
      mediaFiles.push({ ...cam, localPath: dest });
    }

    let audioFile = null;
    if (audioTrack) {
      audioFile = path.join(projectDir, `audio_master${path.extname(audioTrack)}`);
      fs.copyFileSync(audioTrack, audioFile);
    }

    // Save project config
    const projectConfig = {
      id: projectId,
      name,
      createdAt: Date.now(),
      cameras: mediaFiles,
      audioTrack: audioFile,
      syncMethod,
      template,
      status: 'initialized'
    };

    fs.writeFileSync(
      path.join(projectDir, 'project.json'),
      JSON.stringify(projectConfig, null, 2)
    );

    return { projectId, projectDir, config: projectConfig };
  }

  // ===== AUTO-SYNC =====

  async syncCameras(projectId, options = {}) {
    const projectDir = path.join(this.workDir, projectId);
    const configPath = path.join(projectDir, 'project.json');

    if (!fs.existsSync(configPath)) {
      throw new Error(`Project ${projectId} not found`);
    }

    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

    // Update status
    config.status = 'syncing';
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

    try {
      let syncResult;

      switch (config.syncMethod) {
        case 'waveform':
          syncResult = await this.syncByWaveform(config, options);
          break;
        case 'timecode':
          syncResult = await this.syncByTimecode(config, options);
          break;
        case 'content':
          syncResult = await this.syncByContent(config, options);
          break;
        default:
          throw new Error(`Unknown sync method: ${config.syncMethod}`);
      }

      config.syncResult = syncResult;
      config.status = 'synced';
      config.syncedAt = Date.now();
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

      return syncResult;
    } catch (error) {
      config.status = 'sync_failed';
      config.error = error.message;
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      throw error;
    }
  }

  async syncByWaveform(config, options) {
    // Use ffmpeg to extract audio and compute cross-correlation
    const referenceAudio = config.audioTrack || config.cameras[0].localPath;
    const results = [];

    for (const cam of config.cameras) {
      if (cam.localPath === referenceAudio) {
        results.push({ camera: cam.name, offset: 0, confidence: 1.0 });
        continue;
      }

      const offset = await this.computeAudioOffset(referenceAudio, cam.localPath);
      results.push({
        camera: cam.name,
        offset: offset.seconds,
        confidence: offset.confidence,
        drift: offset.drift || 0
      });
    }

    return { method: 'waveform', results, reference: path.basename(referenceAudio) };
  }

  async computeAudioOffset(referenceFile, targetFile) {
    // Extract audio to WAV for analysis
    const refWav = await this.extractAudio(referenceFile);
    const targetWav = await this.extractAudio(targetFile);

    // Use ffmpeg's aacorrelate filter or custom correlation
    return new Promise((resolve, reject) => {
      const args = [
        '-i', refWav,
        '-i', targetWav,
        '-filter_complex', 'aacorrelate=size=1024:threshold=0.1',
        '-f', 'null', '-'
      ];

      const proc = spawn(this.ffmpegPath, args);
      let output = '';
      proc.stdout.on('data', d => output += d);
      proc.stderr.on('data', d => output += d);
      proc.on('close', code => {
        // Parse correlation output for offset
        // This is simplified - real implementation would parse peak correlation
        const offsetMatch = output.match(/offset[:\s]+(-?\d+\.?\d*)/i);
        const seconds = offsetMatch ? parseFloat(offsetMatch[1]) : 0;
        resolve({ seconds, confidence: 0.95, drift: 0 });
      });
    });
  }

  async extractAudio(videoFile) {
    const outputFile = videoFile.replace(/\.[^.]+$/, '_audio.wav');
    if (fs.existsSync(outputFile)) return outputFile;

    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', videoFile,
        '-vn', '-acodec', 'pcm_s16le', '-ar', '16000', '-ac', '1',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) resolve(outputFile);
        else reject(new Error(`Audio extraction failed: ${code}`));
      });
    });
  }

  async syncByTimecode(config, options) {
    // Read timecode from each file using ffprobe
    const results = [];

    for (const cam of config.cameras) {
      const tc = await this.readTimecode(cam.localPath);
      results.push({ camera: cam.name, timecode: tc, offset: 0 });
    }

    // Calculate offsets from earliest timecode
    const earliest = results.reduce((min, r) =>
      this.timecodeToSeconds(r.timecode) < this.timecodeToSeconds(min.timecode) ? r : min
    );

    results.forEach(r => {
      r.offset = this.timecodeToSeconds(r.timecode) - this.timecodeToSeconds(earliest.timecode);
    });

    return { method: 'timecode', results };
  }

  async readTimecode(file) {
    return new Promise((resolve, reject) => {
      const proc = spawn('ffprobe', [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream_tags=timecode',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        file
      ]);
      let output = '';
      proc.stdout.on('data', d => output += d);
      proc.on('close', () => resolve(output.trim() || '00:00:00:00'));
    });
  }

  timecodeToSeconds(tc) {
    const [h, m, s, f] = tc.split(':').map(Number);
    return h * 3600 + m * 60 + s + f / 30;
  }

  async syncByContent(config, options) {
    // Frame fingerprinting for drift correction
    // Simplified - would use perceptual hashing
    return { method: 'content', results: config.cameras.map(c => ({ camera: c.name, offset: 0 })) };
  }

  // ===== SPEAKER DIARIZATION =====

  async diarizeSpeakers(projectId, options = {}) {
    const projectDir = path.join(this.workDir, projectId);
    const configPath = path.join(projectDir, 'project.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

    // Use master audio track or first camera
    const audioFile = config.audioTrack || config.cameras[0].localPath;

    // Run Whisper with diarization
    const transcript = await this.transcribeWithDiarization(audioFile, options);

    config.transcript = transcript;
    config.diarizedAt = Date.now();
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

    return transcript;
  }

  async transcribeWithDiarization(audioFile, options) {
    // Use faster-whisper with diarization
    // This would call the existing transcription system
    const args = [
      '-m', 'faster_whisper.transcribe',
      audioFile,
      '--model', this.whisperModel,
      '--language', options.language || 'en',
      '--word_timestamps', 'true',
      '--vad_filter', 'true',
      '--diarization', 'true',
      '--output_format', 'json'
    ];

    return new Promise((resolve, reject) => {
      const proc = spawn('python', args);
      let stdout = '', stderr = '';
      proc.stdout.on('data', d => stdout += d);
      proc.stderr.on('data', d => stderr += d);
      proc.on('close', code => {
        if (code === 0) {
          try {
            const result = JSON.parse(stdout);
            resolve(this.formatDiarization(result));
          } catch (e) {
            reject(new Error(`Failed to parse transcript: ${e.message}`));
          }
        } else {
          reject(new Error(`Transcription failed: ${stderr}`));
        }
      });
    });
  }

  formatDiarization(result) {
    // Convert Whisper output to speaker segments
    const speakers = new Map();
    const segments = [];

    if (result.segments) {
      for (const seg of result.segments) {
        const speaker = seg.speaker || 'SPEAKER_00';
        if (!speakers.has(speaker)) {
          speakers.set(speaker, `Speaker ${speakers.size + 1}`);
        }
        segments.push({
          speaker: speakers.get(speaker),
          speakerId: speaker,
          start: seg.start,
          end: seg.end,
          text: seg.text,
          words: seg.words || []
        });
      }
    }

    return {
      speakers: Array.from(speakers.entries()).map(([id, name]) => ({ id, name })),
      segments,
      duration: segments.length > 0 ? segments[segments.length - 1].end : 0
    };
  }

  // ===== AI EDIT DECISIONS =====

  async generateEditPlan(projectId, style = 'podcast-standard') {
    const projectDir = path.join(this.workDir, projectId);
    const config = JSON.parse(fs.readFileSync(path.join(projectDir, 'project.json'), 'utf-8'));

    if (!config.transcript) {
      throw new Error('Run diarization first');
    }

    const { segments, speakers } = config.transcript;
    const cameras = config.cameras;

    // Map speakers to cameras
    const speakerToCamera = this.assignSpeakersToCameras(speakers, cameras, config.template);

    // Generate edit decisions
    const edits = [];
    let lastSpeaker = null;
    let lastCamera = null;

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const camera = speakerToCamera[seg.speakerId] || cameras[0].name;

      // Determine shot type
      let shotType = 'primary';
      if (seg.speakerId !== lastSpeaker) {
        shotType = 'cut_to_speaker';
      } else if (i > 0 && (seg.start - segments[i-1].end) > 2.0) {
        shotType = 'reaction';
      }

      // Add wide shot periodically
      if (i > 0 && i % 8 === 0) {
        const wideCam = cameras.find(c => c.role === 'wide') || cameras[cameras.length - 1];
        edits.push({
          type: 'broll',
          camera: wideCam.name,
          start: seg.start - 1,
          end: seg.start,
          reason: 'periodic_wide'
        });
      }

      edits.push({
        type: shotType,
        camera,
        speaker: seg.speaker,
        start: seg.start,
        end: seg.end,
        text: seg.text,
        confidence: seg.words?.reduce((a, w) => a + w.confidence, 0) / (seg.words?.length || 1) || 0.9
      });

      lastSpeaker = seg.speakerId;
      lastCamera = camera;
    }

    // Add reaction shots
    const finalEdits = this.addReactionShots(edits, cameras, speakerToCamera);

    config.editPlan = {
      style,
      generatedAt: Date.now(),
      speakerToCamera,
      edits: finalEdits,
      totalDuration: segments.length > 0 ? segments[segments.length - 1].end : 0
    };

    fs.writeFileSync(path.join(projectDir, 'project.json'), JSON.stringify(config, null, 2));

    return config.editPlan;
  }

  assignSpeakersToCameras(speakers, cameras, template) {
    const mapping = {};

    if (template === 'interview') {
      // Host -> Cam A, Guest -> Cam B, Wide -> Cam C
      const hostCam = cameras.find(c => c.role === 'host') || cameras[0];
      const guestCam = cameras.find(c => c.role === 'guest') || cameras[1];
      const wideCam = cameras.find(c => c.role === 'wide') || cameras[2];

      speakers.forEach((s, i) => {
        if (i === 0) mapping[s.id] = hostCam.name;
        else if (i === 1) mapping[s.id] = guestCam.name;
        else mapping[s.id] = wideCam.name;
      });
    } else if (template === 'panel') {
      // Round-robin assignment
      speakers.forEach((s, i) => {
        mapping[s.id] = cameras[i % cameras.length].name;
      });
    } else {
      // Standard: first speaker = cam 0, second = cam 1, rest = wide
      const wideCam = cameras.find(c => c.role === 'wide') || cameras[cameras.length - 1];
      speakers.forEach((s, i) => {
        if (i < cameras.length - 1) {
          mapping[s.id] = cameras[i].name;
        } else {
          mapping[s.id] = wideCam.name;
        }
      });
    }

    return mapping;
  }

  addReactionShots(edits, cameras, speakerToCamera) {
    const result = [];
    const wideCam = cameras.find(c => c.role === 'wide') || cameras[cameras.length - 1];

    for (let i = 0; i < edits.length; i++) {
      const edit = edits[i];
      result.push(edit);

      // Add reaction shot after speaker change
      if (edit.type === 'cut_to_speaker' && i > 0) {
        const prevSpeaker = edits[i-1]?.speaker;
        if (prevSpeaker && prevSpeaker !== edit.speaker) {
          const listenerCam = speakerToCamera[prevSpeaker] || wideCam.name;
          result.push({
            type: 'reaction',
            camera: listenerCam,
            speaker: prevSpeaker,
            start: edit.start - 0.5,
            end: edit.start,
            text: `[${prevSpeaker} reacts]`,
            confidence: 0.8
          });
        }
      }
    }

    return result;
  }

  // ===== EXPORT TO PREMIERE/DAVINCI =====

  async exportToPremiere(projectId) {
    const projectDir = path.join(this.workDir, projectId);
    const config = JSON.parse(fs.readFileSync(path.join(projectDir, 'project.json'), 'utf-8'));

    if (!config.editPlan) {
      throw new Error('Generate edit plan first');
    }

    // Generate Premiere-compatible XML (FCPXML subset)
    const xml = this.generateFCPXML(config);

    const outputPath = path.join(projectDir, `${config.name.replace(/\s+/g, '_')}.fcpxml`);
    fs.writeFileSync(outputPath, xml);

    return { path: outputPath, format: 'fcpxml' };
  }

  generateFCPXML(config) {
    const { editPlan, cameras, name } = config;
    const fps = 30;
    const frameDuration = 1001 / 30000; // FCPXML uses 30000/1001

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<fcpxml version="1.9">
  <resources>
    <format id="r1" name="FFVideoFormat1080p30" frameDuration="${frameDuration}s" width="1920" height="1080" colorSpace="1-1-1 (Rec. 709)"/>
  </resources>
  <library>
    <event name="${name}">
      <project name="${name}">
        <sequence format="r1" tcFormat="NDF">`;

    // Add clips for each camera
    let clipId = 1;
    const cameraRefs = {};
    cameras.forEach(cam => {
      const id = `clip${clipId++}`;
      cameraRefs[cam.name] = id;
      xml += `
        <clip id="${id}" name="${cam.name}" format="r1" duration="${this.secondsToFrames(editPlan.totalDuration, fps)}s" start="0s">
          <media-rep kind="original" src="${cam.localPath}"/>
        </clip>`;
    });

    // Build timeline from edit plan
    let currentTime = 0;
    editPlan.edits.forEach(edit => {
      const clipRef = cameraRefs[edit.camera];
      if (clipRef) {
        const duration = this.secondsToFrames(edit.end - edit.start, fps);
        xml += `
        <clip ref="${clipRef}" offset="${this.secondsToFrames(currentTime, fps)}s" duration="${duration}s" name="${edit.camera} - ${edit.speaker}"/>`;
        currentTime = edit.end;
      }
    });

    xml += `
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>`;

    return xml;
  }

  secondsToFrames(seconds, fps) {
    return Math.round(seconds * fps * 1000) / 1000;
  }

  // ===== PROJECT MANAGEMENT =====

  listProjects() {
    if (!fs.existsSync(this.workDir)) return [];

    return fs.readdirSync(this.workDir)
      .filter(d => fs.statSync(path.join(this.workDir, d)).isDirectory())
      .map(d => {
        const configPath = path.join(this.workDir, d, 'project.json');
        if (fs.existsSync(configPath)) {
          return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        }
        return null;
      })
      .filter(Boolean);
  }

  getProject(projectId) {
    const configPath = path.join(this.workDir, projectId, 'project.json');
    if (!fs.existsSync(configPath)) return null;
    return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  }

  deleteProject(projectId) {
    const projectDir = path.join(this.workDir, projectId);
    if (fs.existsSync(projectDir)) {
      fs.rmSync(projectDir, { recursive: true });
      return true;
    }
    return false;
  }
}

export default PodcastEngine;