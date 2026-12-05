// After Effects AI Agent - UXP Plugin Entry Point
// Runs inside After Effects as a panel

import { createRoot } from 'react-dom/client';
import App from './App';

// Global After Effects API (injected by UXP)
declare global {
  interface Window {
    __adobe_cep__: any;
    aftereffects: any; // UXP After Effects API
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
    const comp = await getActiveComp();
    if (!comp) throw new Error('No active composition');

    for (const op of plan.operations) {
      await applyOperation(comp, op);
    }

    window.parent.postMessage({ type: 'PLAN_COMPLETE', success: true }, '*');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    window.parent.postMessage({ type: 'PLAN_ERROR', error: message }, '*');
  }
}

async function getActiveComp() {
  const app = (window as any).aftereffects;
  if (!app) {
    return new Promise((resolve) => {
      window.__adobe_cep__.evalScript(
        'app.project.activeItem',
        (result: string) => resolve(JSON.parse(result))
      );
    });
  }
  return app.project.activeItem;
}

async function applyOperation(comp: any, op: Operation) {
  switch (op.type) {
    case 'applyEffect':
      return applyEffectPreset(comp, op.target, op.params);
    case 'addAdjustmentLayer':
      return addAdjustmentLayer(comp, op.target, op.params);
    case 'animateProperty':
      return animateProperty(comp, op.target, op.params);
    case 'addLayer':
      return addLayer(comp, op.target, op.params);
    case 'precompose':
      return precomposeLayers(comp, op.target, op.params);
    case 'setKeyframes':
      return setKeyframes(comp, op.target, op.params);
    case 'trimLayer':
      return trimLayer(comp, op.target, op.params);
    case 'addExpression':
      return addExpression(comp, op.target, op.params);
    default:
      console.warn(`Unknown AE operation: ${op.type}`);
  }
}

// ===== COLE BENNETT STYLE EFFECT PRESETS =====

const EFFECT_PRESETS: Record<string, EffectPreset> = {
  // Glitch/Digital
  'cole-bennett-glitch': {
    name: 'Cole Bennett Glitch',
    effects: [
      { name: 'Bad TV', params: { 'Phase': 0.5, 'Roll Speed': 0.3, 'Distortion': 0.8 } },
      { name: 'Digital Glitch', params: { 'Glitch Intensity': 0.7, 'Color Aberration': 0.5 } },
      { name: 'Turbulent Displace', params: { 'Amount': 30, 'Size': 50, 'Complexity': 3 } }
    ]
  },
  'datamosh': {
    name: 'Datamosh',
    effects: [
      { name: 'CC Block Load', params: { 'Block Size': 16, 'Displacement': 0.5 } },
      { name: 'Mosaic', params: { 'Horizontal Blocks': 20, 'Vertical Blocks': 20 } },
      { name: 'Posterize', params: { 'Level': 8 } }
    ]
  },
  'pixel-sort': {
    name: 'Pixel Sort',
    effects: [
      { name: 'CC Pixel Sort', params: { 'Sort Axis': 1, 'Threshold': 0.5, 'Randomness': 0.3 } }
    ]
  },

  // RGB/Color Split
  'rgb-split': {
    name: 'RGB Split',
    effects: [
      { name: 'Channel Mixer', params: { 'Red Red': 100, 'Red Green': 0, 'Red Blue': 0 } },
      { name: 'Channel Mixer', params: { 'Red Red': 0, 'Red Green': 100, 'Red Blue': 0 } },
      { name: 'Channel Mixer', params: { 'Red Red': 0, 'Red Green': 0, 'Red Blue': 100 } }
    ]
  },
  'chromatic-aberration': {
    name: 'Chromatic Aberration',
    effects: [
      { name: 'Optics Compensation', params: { 'FOV': 85, 'Reverse Lens Distortion': true } },
      { name: 'VR Chromatic Aberration', params: { 'Red Offset': 5, 'Green Offset': 0, 'Blue Offset': -5 } }
    ]
  },
  'color-channel-offset': {
    name: 'Color Channel Offset',
    effects: [
      { name: 'Transform', params: { 'Position': [5, 0] } }, // Red
      { name: 'Transform', params: { 'Position': [-5, 0] } }  // Blue
    ]
  },

  // Shake/Motion
  'camera-shake': {
    name: 'Camera Shake',
    effects: [
      { name: 'Transform', params: { 'Position': 'wiggle(5, 30)' } }, // Expression
      { name: 'Transform', params: { 'Rotation': 'wiggle(3, 5)' } }
    ]
  },
  'earthquake': {
    name: 'Earthquake',
    effects: [
      { name: 'Transform', params: { 'Position': 'wiggle(10, 50)' } },
      { name: 'Transform', params: { 'Scale': 'wiggle(2, 10)' } },
      { name: 'Motion Blur', params: { 'Shutter Angle': 180 } }
    ]
  },
  'handheld': {
    name: 'Handheld Camera',
    effects: [
      { name: 'Transform', params: { 'Position': 'wiggle(1, 15)' } },
      { name: 'Transform', params: { 'Rotation': 'wiggle(0.5, 2)' } }
    ]
  },
  'whip-pan': {
    name: 'Whip Pan Transition',
    effects: [
      { name: 'Transform', params: { 'Position': 'ease(t, inPoint, inPoint+0.2, [0,0], [1000,0])' } },
      { name: 'Directional Blur', params: { 'Direction': 90, 'Blur Length': 200 } }
    ]
  },

  // Flash/Strobe
  'strobe': {
    name: 'Strobe',
    effects: [
      { name: 'Strobe Light', params: { 'Flash Duration': 0.05, 'Period': 0.1, 'Color': [255, 255, 255] } }
    ]
  },
  'white-flash': {
    name: 'White Flash',
    effects: [
      { name: 'Fill', params: { 'Color': [255, 255, 255], 'Opacity': 100 } },
      { name: 'Transform', params: { 'Opacity': 'ease(t, inPoint, inPoint+0.1, 100, 0)' } }
    ]
  },
  'lightning-flash': {
    name: 'Lightning Flash',
    effects: [
      { name: 'Advanced Lightning', params: { 'Conductivity': 90, 'Core Radius': 5, 'Core Opacity': 100 } },
      { name: 'Glow', params: { 'Glow Threshold': 50, 'Glow Radius': 100, 'Glow Intensity': 2 } }
    ]
  },

  // VHS/Retro
  'vhs-look': {
    name: 'VHS Look',
    effects: [
      { name: 'Bad TV', params: { 'Phase': 0.3, 'Roll Speed': 0.2, 'Distortion': 0.5 } },
      { name: 'Noise', params: { 'Amount': 10, 'Use Color Noise': true } },
      { name: 'Venetian Blinds', params: { 'Transition Completion': 50, 'Direction': 90, 'Width': 4 } },
      { name: 'Color Balance', params: { 'Red Highlights': 10, 'Blue Shadows': -10 } }
    ]
  },
  'crt-monitor': {
    name: 'CRT Monitor',
    effects: [
      { name: 'CC Ball Action', params: { 'Grid Spacing': 2, 'Ball Size': 0.8 } },
      { name: 'Curves', params: { 'Master': 'rgb curves for scanlines' } }
    ]
  },
  'film-grain': {
    name: 'Film Grain',
    effects: [
      { name: 'Noise', params: { 'Amount': 8, 'Use Color Noise': false } },
      { name: 'Gaussian Blur', params: { 'Blurriness': 0.5 } }
    ]
  },

  // Speed/Ramping
  'speed-ramp': {
    name: 'Speed Ramp',
    effects: [
      { name: 'Time Remapping', params: { 'enabled': true } } // Handled via keyframes
    ]
  },
  'freeze-frame': {
    name: 'Freeze Frame',
    effects: [
      { name: 'Posterize Time', params: { 'Frame Rate': 0 } }
    ]
  },
  'reverse-clip': {
    name: 'Reverse Clip',
    effects: [
      { name: 'Time Reverse Layer', params: {} }
    ]
  },

  // Text/Typography
  'typewriter': {
    name: 'Typewriter Text',
    effects: [
      { name: 'Typewriter', params: { 'Start': 0, 'End': 100, 'Cursor': '|' } }
    ]
  },
  'glitch-text': {
    name: 'Glitch Text',
    effects: [
      { name: 'Bad TV', params: { 'Phase': 0.5, 'Distortion': 1.0 } },
      { name: 'Turbulent Displace', params: { 'Amount': 20, 'Size': 30 } }
    ]
  },
  'kinetic-text': {
    name: 'Kinetic Typography',
    effects: [
      { name: 'Transform', params: { 'Position': 'ease(t, inPoint, inPoint+0.5, [0,100], [0,0])' } },
      { name: 'Transform', params: { 'Opacity': 'ease(t, inPoint, inPoint+0.3, 0, 100)' } }
    ]
  },
  'bounce-text': {
    name: 'Bounce Text',
    effects: [
      { name: 'Transform', params: { 'Scale': 'bounce(inPoint, 100, 50, 3)' } }
    ]
  },

  // Transitions
  'zoom-transition': {
    name: 'Zoom Transition',
    effects: [
      { name: 'Transform', params: { 'Scale': 'ease(t, inPoint, inPoint+0.3, [100,100], [500,500])' } },
      { name: 'Radial Blur', params: { 'Amount': 50, 'Type': 'Zoom' } }
    ]
  },
  'spin-transition': {
    name: 'Spin Transition',
    effects: [
      { name: 'Transform', params: { 'Rotation': 'ease(t, inPoint, inPoint+0.3, 0, 720)' } },
      { name: 'Radial Blur', params: { 'Amount': 30, 'Type': 'Spin' } }
    ]
  },
  'slide-transition': {
    name: 'Slide Transition',
    effects: [
      { name: 'Transform', params: { 'Position': 'ease(t, inPoint, inPoint+0.3, [-1920,0], [0,0])' } },
      { name: 'Directional Blur', params: { 'Direction': 90, 'Blur Length': 100 } }
    ]
  },
  'morph-transition': {
    name: 'Morph Transition',
    effects: [
      { name: 'Reshape', params: { 'Percent': 'ease(t, inPoint, inPoint+0.5, 0, 100)' } }
    ]
  }
};

async function applyEffectPreset(comp: any, target: Target, params: ApplyEffectParams) {
  const presetName = params.preset;
  const preset = EFFECT_PRESETS[presetName];

  if (!preset) {
    throw new Error(`Unknown effect preset: ${presetName}. Available: ${Object.keys(EFFECT_PRESETS).join(', ')}`);
  }

  const layer = getLayer(comp, target);
  if (!layer) throw new Error('Layer not found');

  const intensity = params.intensity || 1.0;
  const beatSync = params.beatSync || false;
  const duration = params.duration ? timecodeToSeconds(params.duration) : 1.0;

  for (const effectDef of preset.effects) {
    const effect = layer.Effects.addProperty(effectDef.name);

    // Set parameters
    for (const [paramName, paramValue] of Object.entries(effectDef.params)) {
      const prop = effect.property(paramName);
      if (prop) {
        // Handle expressions (strings starting with wiggle, ease, etc.)
        if (typeof paramValue === 'string' && (paramValue.includes('wiggle') || paramValue.includes('ease') || paramValue.includes('bounce'))) {
          prop.expression = paramValue;
        } else {
          prop.setValue(paramValue * (typeof paramValue === 'number' ? intensity : 1));
        }
      }
    }

    // Add beat-sync expression if requested
    if (beatSync && effect.name === 'Strobe Light') {
      effect.property('Period').expression = 'thisComp.layer("Audio Amplitude").effect("Both Channels")("Slider") / 100';
    }
  }

  // Set duration on adjustment layers
  if (layer.matchName === 'ADBE Adjustment Layer') {
    layer.outPoint = layer.inPoint + duration;
  }

  return { preset: presetName, effectsApplied: preset.effects.length };
}

async function addAdjustmentLayer(comp: any, target: Target, params: AdjustmentLayerParams) {
  const layer = comp.layers.addSolid([0, 0, 0], 'AI Adjustment Layer', comp.width, comp.height, 1);
  layer.adjustmentLayer = true;

  const aboveLayer = target.aboveLayer;
  if (aboveLayer !== undefined) {
    layer.moveBefore(comp.layer(aboveLayer + 1));
  }

  // Apply effects
  for (const effectName of params.effects) {
    const effect = layer.Effects.addProperty(effectName);
    // Set default params for common effects
    setDefaultEffectParams(effect, effectName);
  }

  if (params.duration) {
    layer.outPoint = layer.inPoint + timecodeToSeconds(params.duration);
  }

  return layer.index;
}

function setDefaultEffectParams(effect: any, name: string) {
  const defaults: Record<string, Record<string, any>> = {
    'Camera Shake': { 'Position': 'wiggle(5, 30)', 'Rotation': 'wiggle(3, 5)' },
    'Transform': { 'Position': [0, 0], 'Scale': [100, 100], 'Rotation': 0 },
    'Strobe Light': { 'Flash Duration': 0.05, 'Period': 0.1 },
    'RGB Split': { 'Red Offset': [5, 0], 'Blue Offset': [-5, 0] },
    'Bad TV': { 'Phase': 0.5, 'Roll Speed': 0.3, 'Distortion': 0.8 },
    'Turbulent Displace': { 'Amount': 30, 'Size': 50 },
    'Directional Blur': { 'Direction': 90, 'Blur Length': 100 },
    'Radial Blur': { 'Amount': 50, 'Type': 'Zoom' },
    'Glow': { 'Glow Threshold': 50, 'Glow Radius': 100, 'Glow Intensity': 2 }
  };

  const d = defaults[name];
  if (d) {
    for (const [param, value] of Object.entries(d)) {
      const prop = effect.property(param);
      if (prop) {
        if (typeof value === 'string' && value.includes('wiggle')) {
          prop.expression = value;
        } else {
          prop.setValue(value);
        }
      }
    }
  }
}

async function animateProperty(comp: any, target: Target, params: AnimateParams) {
  const layer = getLayer(comp, target);
  if (!layer) throw new Error('Layer not found');

  const property = layer.property(params.propertyPath);
  if (!property) throw new Error(`Property not found: ${params.propertyPath}`);

  const keyframes = params.keyframes;
  for (const kf of keyframes) {
    property.setValueAtTime(kf.time, kf.value);
  }

  // Add easing
  if (params.ease) {
    property.setTemporalEaseAtKey(keyframes.length, [params.ease], [params.ease]);
  }
}

async function addLayer(comp: any, target: Target, params: AddLayerParams) {
  let layer;
  switch (params.layerType) {
    case 'solid':
      layer = comp.layers.addSolid(params.color || [0, 0, 0], params.name || 'Solid', comp.width, comp.height, 1);
      break;
    case 'text':
      layer = comp.layers.addText(params.text || 'Text');
      if (params.fontSize) layer.property('Source Text').setValue({ fontSize: params.fontSize });
      break;
    case 'null':
      layer = comp.layers.addNull();
      break;
    case 'shape':
      layer = comp.layers.addShape();
      break;
    case 'adjustment':
      layer = comp.layers.addSolid([0, 0, 0], 'Adjustment', comp.width, comp.height, 1);
      layer.adjustmentLayer = true;
      break;
    default:
      throw new Error(`Unknown layer type: ${params.layerType}`);
  }

  if (target.aboveLayer !== undefined) {
    layer.moveBefore(comp.layer(target.aboveLayer + 1));
  }

  if (params.inPoint) layer.inPoint = timecodeToSeconds(params.inPoint);
  if (params.outPoint) layer.outPoint = timecodeToSeconds(params.outPoint);

  return layer.index;
}

async function precomposeLayers(comp: any, target: Target, params: any) {
  const layerIndices = target.layerIndices || [];
  if (!layerIndices.length) throw new Error('No layers to precompose');

  const script = `
    (function() {
      var comp = app.project.activeItem;
      var layers = [${layerIndices.map(i => `comp.layer(${i})`).join(', ')}];
      var precomp = comp.layers.precompose(layers, "${params.name || 'Precomp'}", true);
      return precomp.index;
    })()
  `;

  return new Promise((resolve, reject) => {
    window.__adobe_cep__.evalScript(script, (result: string) => {
      if (result.includes('error')) reject(new Error(result));
      else resolve(parseInt(result));
    });
  });
}

async function setKeyframes(comp: any, target: Target, params: any) {
  return animateProperty(comp, target, params);
}

async function trimLayer(comp: any, target: Target, params: TrimParams) {
  const layer = getLayer(comp, target);
  if (!layer) throw new Error('Layer not found');

  if (params.inPoint) layer.inPoint = timecodeToSeconds(params.inPoint);
  if (params.outPoint) layer.outPoint = timecodeToSeconds(params.outPoint);
}

async function addExpression(comp: any, target: Target, params: ExpressionParams) {
  const layer = getLayer(comp, target);
  if (!layer) throw new Error('Layer not found');

  const property = layer.property(params.propertyPath);
  if (!property) throw new Error(`Property not found: ${params.propertyPath}`);

  property.expression = params.expression;
}

function getLayer(comp: any, target: Target) {
  if (target.layerIndex !== undefined) {
    return comp.layer(target.layerIndex + 1); // AE is 1-indexed
  }
  if (target.layerName) {
    for (let i = 1; i <= comp.numLayers; i++) {
      if (comp.layer(i).name === target.layerName) return comp.layer(i);
    }
  }
  return comp.layer(1); // Default to first layer
}

function timecodeToSeconds(tc: string): number {
  const [h, m, s, f] = tc.split(':').map(Number);
  return h * 3600 + m * 60 + s + f / 30; // AE default 30fps
}

function secondsToTimecode(sec: number, frameRate = 30): string {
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
  targetApp: 'premiere' | 'aftereffects' | 'both';
  operations: Operation[];
}

interface Operation {
  type: 'applyEffect' | 'addAdjustmentLayer' | 'animateProperty' | 'addLayer' |
        'precompose' | 'setKeyframes' | 'trimLayer' | 'addExpression';
  target: Target;
  params: any;
}

interface Target {
  layerIndex?: number;
  layerName?: string;
  compName?: string;
  aboveLayer?: number;
  layerIndices?: number[];
}

interface ApplyEffectParams {
  preset: string;
  intensity?: number;
  beatSync?: boolean;
  duration?: string;
}

interface AdjustmentLayerParams {
  effects: string[];
  duration?: string;
}

interface AnimateParams {
  propertyPath: string;
  keyframes: Array<{ time: number; value: any }>;
  ease?: number;
}

interface AddLayerParams {
  layerType: 'solid' | 'text' | 'null' | 'shape' | 'adjustment';
  name?: string;
  color?: number[];
  text?: string;
  fontSize?: number;
  inPoint?: string;
  outPoint?: string;
}

interface TrimParams {
  inPoint?: string;
  outPoint?: string;
}

interface ExpressionParams {
  propertyPath: string;
  expression: string;
}

interface EffectPreset {
  name: string;
  effects: Array<{ name: string; params: Record<string, any> }>;
}