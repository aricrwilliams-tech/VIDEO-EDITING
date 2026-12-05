// AI Audio Enhancement Engine - Noise reduction, loudness, stem separation, voice enhancement
// Part of Premiere AI Agent backend

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

export class AudioEngine {
  constructor(options = {}) {
    this.workDir = options.workDir || path.join(process.cwd(), 'audio-work');
    this.ffmpegPath = options.ffmpegPath || 'ffmpeg';
    this.pythonPath = options.pythonPath || 'python';
    this.modelsDir = options.modelsDir || path.join(this.workDir, 'models');

    if (!fs.existsSync(this.workDir)) {
      fs.mkdirSync(this.workDir, { recursive: true });
    }
    if (!fs.existsSync(this.modelsDir)) {
      fs.mkdirSync(this.modelsDir, { recursive: true });
    }

    // Preset configurations
    this.presets = {
      'podcast-broadcast': {
        name: 'Podcast Broadcast Ready',
        targetLoudness: -16, // LUFS, mono
        truePeak: -1.0,
        noiseReduction: 'deepfilternet',
        voiceEnhancement: true,
        deEsser: true,
        deReverb: true,
        autoDuck: true,
        outputFormat: 'wav',
        sampleRate: 48000,
        channels: 1
      },
      'youtube-ready': {
        name: 'YouTube Optimized',
        targetLoudness: -14, // LUFS, stereo
        truePeak: -1.0,
        noiseReduction: 'rnnoise',
        voiceEnhancement: true,
        deEsser: true,
        deReverb: false,
        autoDuck: true,
        outputFormat: 'wav',
        sampleRate: 48000,
        channels: 2
      },
      'stream-cleanup': {
        name: 'Stream VOD Cleanup',
        targetLoudness: -16,
        truePeak: -1.0,
        noiseReduction: 'deepfilternet',
        voiceEnhancement: true,
        deEsser: true,
        deReverb: true,
        autoDuck: false,
        gate: true,
        gateThreshold: -40,
        outputFormat: 'wav',
        sampleRate: 48000,
        channels: 2
      },
      'interview-rescue': {
        name: 'Noisy Interview Rescue',
        targetLoudness: -16,
        truePeak: -1.0,
        noiseReduction: 'deepfilternet',
        voiceEnhancement: true,
        voiceIsolation: 'demucs',
        deEsser: true,
        deReverb: true,
        deClick: true,
        autoDuck: false,
        outputFormat: 'wav',
        sampleRate: 48000,
        channels: 1
      },
      'music-video': {
        name: 'Music Video Mix',
        targetLoudness: -14,
        truePeak: -1.0,
        noiseReduction: 'none',
        voiceEnhancement: false,
        stemSeparation: 'demucs',
        deEsser: false,
        deReverb: false,
        autoDuck: false,
        outputFormat: 'wav',
        sampleRate: 48000,
        channels: 2
      },
      'voiceover-clean': {
        name: 'Voiceover / Narration Clean',
        targetLoudness: -18, // AES standard for voiceover
        truePeak: -1.0,
        noiseReduction: 'deepfilternet',
        voiceEnhancement: true,
        deEsser: true,
        deReverb: true,
        deClick: true,
        dePop: true,
        autoDuck: false,
        outputFormat: 'wav',
        sampleRate: 48000,
        channels: 1
      }
    };
  }

  // ===== MAIN PROCESSING PIPELINE =====

  async processAudio(inputFile, presetName = 'podcast-broadcast', options = {}) {
    const preset = { ...this.presets[presetName], ...options };

    if (!preset) {
      throw new Error(`Unknown preset: ${presetName}. Available: ${Object.keys(this.presets).join(', ')}`);
    }

    if (!fs.existsSync(inputFile)) {
      throw new Error(`Input file not found: ${inputFile}`);
    }

    const jobId = `audio_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const jobDir = path.join(this.workDir, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    const job = {
      id: jobId,
      inputFile,
      preset: presetName,
      options,
      status: 'processing',
      createdAt: Date.now(),
      steps: []
    };

    const jobPath = path.join(jobDir, 'job.json');
    fs.writeFileSync(jobPath, JSON.stringify(job, null, 2));

    try {
      let currentFile = inputFile;
      const steps = [];

      // Step 1: Noise Reduction
      if (preset.noiseReduction && preset.noiseReduction !== 'none') {
        currentFile = await this.reduceNoise(currentFile, preset.noiseReduction, jobDir, steps);
      }

      // Step 2: Stem Separation / Voice Isolation (if enabled)
      if (preset.voiceIsolation || preset.stemSeparation) {
        const result = await this.separateStems(currentFile, preset.voiceIsolation || preset.stemSeparation, jobDir, steps);
        if (preset.voiceIsolation) {
          currentFile = result.vocals; // Use isolated vocals
        }
        // Store all stems for potential use
        job.stems = result;
      }

      // Step 3: Voice Enhancement
      if (preset.voiceEnhancement) {
        currentFile = await this.enhanceVoice(currentFile, preset, jobDir, steps);
      }

      // Step 4: De-essing
      if (preset.deEsser) {
        currentFile = await this.deEss(currentFile, preset, jobDir, steps);
      }

      // Step 5: De-reverb
      if (preset.deReverb) {
        currentFile = await this.deReverb(currentFile, preset, jobDir, steps);
      }

      // Step 6: De-click / De-pop
      if (preset.deClick) {
        currentFile = await this.deClick(currentFile, preset, jobDir, steps);
      }
      if (preset.dePop) {
        currentFile = await this.dePop(currentFile, preset, jobDir, steps);
      }

      // Step 7: Noise Gate (for stream cleanup)
      if (preset.gate) {
        currentFile = await this.applyGate(currentFile, preset, jobDir, steps);
      }

      // Step 8: Auto-ducking (if music track provided)
      if (preset.autoDuck && options.musicTrack) {
        currentFile = await this.autoDuck(currentFile, options.musicTrack, preset, jobDir, steps);
      }

      // Step 9: Loudness Normalization
      currentFile = await this.normalizeLoudness(currentFile, preset, jobDir, steps);

      // Step 10: Format Conversion
      const outputFile = await this.convertFormat(currentFile, preset, jobDir, steps);

      // Finalize job
      job.status = 'completed';
      job.outputFile = outputFile;
      job.steps = steps;
      job.completedAt = Date.now();
      fs.writeFileSync(jobPath, JSON.stringify(job, null, 2));

      return { jobId, outputFile, steps, preset: presetName };
    } catch (error) {
      job.status = 'failed';
      job.error = error.message;
      job.failedAt = Date.now();
      fs.writeFileSync(jobPath, JSON.stringify(job, null, 2));
      throw error;
    }
  }

  // ===== INDIVIDUAL PROCESSING STEPS =====

  async reduceNoise(inputFile, method, jobDir, steps) {
    const stepName = `noise_reduction_${method}`;
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();

    let result;
    switch (method) {
      case 'deepfilternet':
        result = await this.runDeepFilterNet(inputFile, outputFile);
        break;
      case 'rnnoise':
        result = await this.runRNNoise(inputFile, outputFile);
        break;
      case 'spectral':
        result = await this.runSpectralGate(inputFile, outputFile);
        break;
      default:
        throw new Error(`Unknown noise reduction method: ${method}`);
    }

    steps.push({ name: stepName, method, inputFile, outputFile, duration: Date.now() - startTime, success: true });
    return outputFile;
  }

  async runDeepFilterNet(inputFile, outputFile) {
    // DeepFilterNet via Python (dfnet)
    // Requires: pip install deepfilternet
    return new Promise((resolve, reject) => {
      const proc = spawn(this.pythonPath, [
        '-c', `
import sys
sys.path.insert(0, '${this.modelsDir}')
from deepfilternet import enhance_file
enhance_file('${inputFile.replace(/\\/g, '\\\\')}', '${outputFile.replace(/\\/g, '\\\\')}')`
      ]);
      proc.on('close', code => code === 0 ? resolve(outputFile) : reject(new Error(`DeepFilterNet failed: ${code}`)));
    });
  }

  async runRNNoise(inputFile, outputFile) {
    // RNNoise via ffmpeg (built-in) or LADSPA plugin
    // Using ffmpeg's arnndn filter (requires model file)
    const modelFile = path.join(this.modelsDir, 'rnnoise.rnnn');

    if (!fs.existsSync(modelFile)) {
      // Download RNNoise model
      await this.downloadFile(
        'https://github.com/xiph/rnnoise/raw/master/models/rnnoise.rnnn',
        modelFile
      );
    }

    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', `arnndn=m=${modelFile}`,
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => code === 0 ? resolve(outputFile) : reject(new Error(`RNNoise failed: ${code}`)));
    });
  }

  async runSpectralGate(inputFile, outputFile) {
    // Traditional spectral gating via ffmpeg
    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', 'afftdn=nr=12:nf=-25:tn=1',
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => code === 0 ? resolve(outputFile) : reject(new Error(`Spectral gate failed: ${code}`)));
    });
  }

  async separateStems(inputFile, method, jobDir, steps) {
    const stepName = `stem_separation_${method}`;
    const outputDir = path.join(jobDir, stepName);
    fs.mkdirSync(outputDir, { recursive: true });
    const startTime = Date.now();

    let result;
    switch (method) {
      case 'demucs':
        result = await this.runDemucs(inputFile, outputDir);
        break;
      case 'uvr5':
        result = await this.runUVR5(inputFile, outputDir);
        break;
      default:
        throw new Error(`Unknown stem separation method: ${method}`);
    }

    steps.push({ name: stepName, method, inputFile, outputDir, duration: Date.now() - startTime, success: true });
    return result;
  }

  async runDemucs(inputFile, outputDir) {
    // Demucs v4 via Python
    // Requires: pip install demucs
    return new Promise((resolve, reject) => {
      const proc = spawn(this.pythonPath, [
        '-m', 'demucs',
        '--out', outputDir,
        '--two-stems', 'vocals', // vocals + no_vocals
        '--device', 'cuda', // or 'cpu'
        inputFile
      ]);
      let stderr = '';
      proc.stderr.on('data', d => stderr += d);
      proc.on('close', code => {
        if (code === 0) {
          // Demucs creates: outputDir/htdemucs/filename/vocals.wav, no_vocals.wav
          const basename = path.basename(inputFile, path.extname(inputFile));
          const vocals = path.join(outputDir, 'htdemucs', basename, 'vocals.wav');
          const noVocals = path.join(outputDir, 'htdemucs', basename, 'no_vocals.wav');
          if (fs.existsSync(vocals) && fs.existsSync(noVocals)) {
            resolve({ vocals, noVocals, method: 'demucs' });
          } else {
            reject(new Error('Demucs output files not found'));
          }
        } else {
          reject(new Error(`Demucs failed: ${stderr}`));
        }
      });
    });
  }

  async runUVR5(inputFile, outputDir) {
    // Ultimate Vocal Remover v5
    // This would need UVR5 CLI or Python wrapper
    // Placeholder for now
    throw new Error('UVR5 not yet implemented - use Demucs');
  }

  async enhanceVoice(inputFile, preset, jobDir, steps) {
    const stepName = 'voice_enhancement';
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();

    // Clarity EQ: gentle boost around 2-5kHz for presence
    // High-pass filter at 80Hz to remove rumble
    // Gentle compression for consistency

    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', [
          'highpass=f=80',                    // Remove low rumble
          'lowpass=f=12000',                  // Remove high hiss
          'equalizer=f=3000:width_type=h:width=2000:g=3',  // Presence boost
          'equalizer=f=100:width_type=h:width=100:g=-2',   // Reduce boxiness
          'acompressor=threshold=-18dB:ratio=3:attack=5:release=50:makeup=2'  // Gentle compression
        ].join(','),
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) {
          steps.push({ name: stepName, inputFile, outputFile, duration: Date.now() - startTime, success: true });
          resolve(outputFile);
        } else {
          reject(new Error(`Voice enhancement failed: ${code}`));
        }
      });
    });
  }

  async deEss(inputFile, preset, jobDir, steps) {
    const stepName = 'de_esser';
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();

    // De-esser: dynamic EQ targeting sibilance (4-8kHz)
    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', [
          // Split band processing for sibilance
          'asplit=2[main][side]',
          '[side]highpass=f=4000,lowpass=f=8000,acompressor=threshold=-20dB:ratio=5:attack=1:release=10[essed]',
          '[main][essed]amix=inputs=2:weights=1 0.3'
        ].join(','),
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) {
          steps.push({ name: stepName, inputFile, outputFile, duration: Date.now() - startTime, success: true });
          resolve(outputFile);
        } else {
          reject(new Error(`De-essing failed: ${code}`));
        }
      });
    });
  }

  async deReverb(inputFile, preset, jobDir, steps) {
    const stepName = 'de_reverb';
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();

    // De-reverb using ffmpeg's dereverb filter (requires FFmpeg 6+)
    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', 'dereverb=wet=0.3:dry=0.7:ir=0.5',
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) {
          steps.push({ name: stepName, inputFile, outputFile, duration: Date.now() - startTime, success: true });
          resolve(outputFile);
        } else {
          // Fallback: simple gate-based reverb reduction
          this.runSpectralGate(inputFile, outputFile).then(resolve).catch(reject);
        }
      });
    });
  }

  async deClick(inputFile, preset, jobDir, steps) {
    const stepName = 'de_click';
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();

    // De-click using ffmpeg's declick filter
    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', 'declick=window=55:overlap=0.5:ar=10:threshold=0.01',
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) {
          steps.push({ name: stepName, inputFile, outputFile, duration: Date.now() - startTime, success: true });
          resolve(outputFile);
        } else {
          reject(new Error(`De-click failed: ${code}`));
        }
      });
    });
  }

  async dePop(inputFile, preset, jobDir, steps) {
    const stepName = 'de_pop';
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();

    // De-pop (similar to de-click but for low-frequency pops)
    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', 'declick=window=55:overlap=0.5:ar=10:threshold=0.005',
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) {
          steps.push({ name: stepName, inputFile, outputFile, duration: Date.now() - startTime, success: true });
          resolve(outputFile);
        } else {
          reject(new Error(`De-pop failed: ${code}`));
        }
      });
    });
  }

  async applyGate(inputFile, preset, jobDir, steps) {
    const stepName = 'noise_gate';
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();
    const threshold = preset.gateThreshold || -40;

    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', `agate=threshold=${threshold}dB:ratio=10:attack=5:release=100`,
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) {
          steps.push({ name: stepName, threshold, inputFile, outputFile, duration: Date.now() - startTime, success: true });
          resolve(outputFile);
        } else {
          reject(new Error(`Noise gate failed: ${code}`));
        }
      });
    });
  }

  async autoDuck(dialogueFile, musicFile, preset, jobDir, steps) {
    const stepName = 'auto_duck';
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();

    // Sidechain compression: duck music when dialogue is present
    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', musicFile,
        '-i', dialogueFile,
        '-filter_complex', `
          [1:a]asplit=2[dry][sc];
          [sc]highpass=f=100,lowpass=f=4000,acompressor=threshold=-20dB:ratio=10:attack=5:release=50[duck];
          [0:a][duck]sidechaincompress=threshold=-18dB:ratio=4:attack=10:release=100:makeup=2
        `,
        '-c:a', 'pcm_s16le',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) {
          steps.push({ name: stepName, dialogueFile, musicFile, outputFile, duration: Date.now() - startTime, success: true });
          resolve(outputFile);
        } else {
          reject(new Error(`Auto-duck failed: ${code}`));
        }
      });
    });
  }

  async normalizeLoudness(inputFile, preset, jobDir, steps) {
    const stepName = 'loudness_normalize';
    const outputFile = path.join(jobDir, `${stepName}.wav`);
    const startTime = Date.now();

    // Two-pass loudness normalization (EBU R128)
    // Pass 1: Measure
    // Pass 2: Normalize

    return new Promise((resolve, reject) => {
      // First pass: measure loudness
      const measureProc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-af', `loudnorm=I=${preset.targetLoudness}:TP=${preset.truePeak}:LRA=11:print_format=json`,
        '-f', 'null', '-'
      ]);

      let measureOutput = '';
      measureProc.stderr.on('data', d => measureOutput += d);
      measureProc.on('close', code => {
        if (code !== 0) {
          reject(new Error('Loudness measurement failed'));
          return;
        }

        // Parse measurement
        const jsonMatch = measureOutput.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          reject(new Error('Failed to parse loudness measurement'));
          return;
        }

        const measured = JSON.parse(jsonMatch[0]);

        // Second pass: normalize with measured values
        const normalizeProc = spawn(this.ffmpegPath, [
          '-i', inputFile,
          '-af', `loudnorm=I=${preset.targetLoudness}:TP=${preset.truePeak}:LRA=11:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}:linear=true:print_format=summary`,
          '-c:a', 'pcm_s16le',
          outputFile
        ]);

        normalizeProc.on('close', code => {
          if (code === 0) {
            steps.push({
              name: stepName,
              targetLoudness: preset.targetLoudness,
              truePeak: preset.truePeak,
              measured: measured,
              inputFile,
              outputFile,
              duration: Date.now() - startTime,
              success: true
            });
            resolve(outputFile);
          } else {
            reject(new Error('Loudness normalization failed'));
          }
        });
      });
    });
  }

  async convertFormat(inputFile, preset, jobDir, steps) {
    const stepName = 'format_convert';
    const ext = preset.outputFormat || 'wav';
    const outputFile = path.join(jobDir, `output_${preset.targetLoudness}LUF.${ext}`);
    const startTime = Date.now();

    const channels = preset.channels || 2;
    const sampleRate = preset.sampleRate || 48000;

    return new Promise((resolve, reject) => {
      const proc = spawn(this.ffmpegPath, [
        '-i', inputFile,
        '-ac', channels.toString(),
        '-ar', sampleRate.toString(),
        '-c:a', ext === 'wav' ? 'pcm_s16le' : ext === 'mp3' ? 'libmp3lame' : 'aac',
        outputFile
      ]);
      proc.on('close', code => {
        if (code === 0) {
          steps.push({ name: stepName, format: ext, channels, sampleRate, inputFile, outputFile, duration: Date.now() - startTime, success: true });
          resolve(outputFile);
        } else {
          reject(new Error(`Format conversion failed: ${code}`));
        }
      });
    });
  }

  // ===== UTILITY METHODS =====

  async downloadFile(url, dest) {
    return new Promise((resolve, reject) => {
      const proc = spawn('curl', ['-L', '-o', dest, url]);
      proc.on('close', code => code === 0 ? resolve(dest) : reject(new Error(`Download failed: ${code}`)));
    });
  }

  getPresets() {
    return Object.entries(this.presets).map(([key, value]) => ({ id: key, ...value }));
  }

  getPreset(name) {
    return this.presets[name] ? { id: name, ...this.presets[name] } : null;
  }

  // Batch process multiple files
  async batchProcess(files, presetName, options = {}) {
    const results = [];
    for (const file of files) {
      try {
        const result = await this.processAudio(file, presetName, options);
        results.push({ file, ...result, success: true });
      } catch (error) {
        results.push({ file, error: error.message, success: false });
      }
    }
    return results;
  }

  // Get job status
  getJob(jobId) {
    const jobPath = path.join(this.workDir, jobId, 'job.json');
    if (!fs.existsSync(jobPath)) return null;
    return JSON.parse(fs.readFileSync(jobPath, 'utf-8'));
  }

  listJobs() {
    if (!fs.existsSync(this.workDir)) return [];

    return fs.readdirSync(this.workDir)
      .filter(d => fs.statSync(path.join(this.workDir, d)).isDirectory())
      .map(d => {
        const jobPath = path.join(this.workDir, d, 'job.json');
        if (fs.existsSync(jobPath)) {
          return JSON.parse(fs.readFileSync(jobPath, 'utf-8'));
        }
        return null;
      })
      .filter(Boolean);
  }
}

export default AudioEngine;