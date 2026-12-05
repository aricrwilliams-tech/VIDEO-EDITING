// Test script: Generate a sample edit plan without Premiere
// Run: node test-plan.js

import { Anthropic } from '@anthropic-ai/sdk';
import { z } from 'zod';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || 'your-key-here'
});

const EditPlanSchema = z.object({
  version: z.string(),
  operations: z.array(z.object({
    type: z.enum(['trim', 'transition', 'audioGain', 'addEffect', 'setKeyframes', 'colorGrade', 'export']),
    target: z.object({
      trackType: z.enum(['videoTracks', 'audioTracks']).optional(),
      trackIndex: z.number().optional(),
      clipIndex: z.union([z.number(), z.literal('all')]).optional(),
      between: z.tuple([z.number(), z.number()]).optional()
    }),
    params: z.record(z.any())
  })),
  export: z.object({
    preset: z.string(),
    destination: z.string()
  }).optional()
});

const SYSTEM_PROMPT = `You are an expert Premiere Pro editor. Convert natural language editing requests into structured EditPlan JSON.

Available operations:
1. trim - Cut clips: {inPoint, outPoint} in timecode "HH:MM:SS:FF"
2. transition - Add transition between clips: {type: "crossDissolve|dipToBlack|...", duration: "HH:MM:SS:FF"}
3. audioGain - Adjust volume: {gainDb: number, keyframes: [{time, value}]}
4. addEffect - Add effect to clip: {effectName, params: {...}}
5. setKeyframes - Animate any parameter: {property, keyframes: [{time, value}]}
6. colorGrade - Lumetri adjustments: {exposure, contrast, highlights, shadows, temperature, tint, saturation}
7. export - Queue export: {preset, destination}

Target references:
- trackType: "videoTracks" | "audioTracks" (default: videoTracks)
- trackIndex: 0-based (V1=0, V2=1, A1=0, A2=1...)
- clipIndex: 0-based or "all"
- between: [clipIndex1, clipIndex2] for transitions

Timecode format: "HH:MM:SS:FF" (24fps default, reads from sequence)

Output ONLY valid JSON matching the schema. No explanations.`;

const TEST_PROMPTS = [
  "Cut 2 seconds from the start of every clip on V1",
  "Add cross-dissolve transitions between all clips on V1",
  "Lower music track A2 by 6dB when dialogue on A1 is present",
  "Color grade all clips: teal/orange look, contrast +20",
  "Export 1080p H.264 to Desktop/final.mp4",
  "Remove silence longer than 0.5 seconds from all dialogue clips on A1",
  "Add Gaussian blur to clip 3 on V2, radius 15, animate from 0 to 15 over 2 seconds",
  "Create jump cuts: cut every 3 seconds on V1, add 5-frame cross-dissolves"
];

const MOCK_PROJECT_STATE = {
  videoTracks: [
    { clips: 5 },  // V1: 5 clips
    { clips: 3 }   // V2: 3 clips
  ],
  audioTracks: [
    { clips: 4 },  // A1: 4 clips (dialogue)
    { clips: 2 }   // A2: 2 clips (music)
  ]
};

async function testPrompt(prompt) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`PROMPT: ${prompt}`);
  console.log('='.repeat(60));

  try {
    const response = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      maxTokens: 4096,
      temperature: 0.1,
      system: SYSTEM_PROMPT,
      messages: [{
        role: 'user',
        content: `User request: "${prompt}"\n\nCurrent project state:\n${JSON.stringify(MOCK_PROJECT_STATE, null, 2)}\n\nGenerate EditPlan JSON:`
      }]
    });

    const content = response.content[0].text;
    const jsonMatch = content.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      console.error('❌ No JSON found in response');
      console.log('Raw response:', content);
      return;
    }

    const plan = JSON.parse(jsonMatch[0]);
    const validated = EditPlanSchema.parse(plan);

    console.log('✅ Valid plan generated:');
    console.log(JSON.stringify(validated, null, 2));

    // Validate against project state
    const warnings = [];
    for (const op of validated.operations) {
      const trackType = op.target.trackType || 'videoTracks';
      const trackIndex = op.target.trackIndex ?? 0;
      const trackCount = MOCK_PROJECT_STATE[trackType]?.[trackIndex]?.clips ?? 0;

      if (op.target.clipIndex !== undefined && op.target.clipIndex !== 'all') {
        if (typeof op.target.clipIndex === 'number' && op.target.clipIndex >= trackCount) {
          warnings.push(`⚠️ clipIndex ${op.target.clipIndex} exceeds ${trackType}[${trackIndex}] length ${trackCount}`);
        }
      }
      if (op.target.between) {
        if (op.target.between[0] >= trackCount || op.target.between[1] >= trackCount) {
          warnings.push(`⚠️ Transition clip indices exceed track length`);
        }
      }
    }

    if (warnings.length > 0) {
      console.log('\nWarnings:');
      warnings.forEach(w => console.log(w));
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.errors) {
      console.error('Validation errors:', error.errors);
    }
  }
}

async function runTests() {
  console.log('🧪 Testing Premiere AI Agent Plan Generation');
  console.log('Project state:', JSON.stringify(MOCK_PROJECT_STATE));

  for (const prompt of TEST_PROMPTS) {
    await testPrompt(prompt);
    await new Promise(r => setTimeout(r, 1000)); // Rate limit
  }

  console.log('\n✅ All tests complete!');
}

runTests().catch(console.error);