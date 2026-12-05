import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const recording = JSON.parse(await readFile('portfolio-screenshots/demo-recording.json', 'utf8'));
const result = spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', [
  '-y', '-ss', String(recording.start), '-i', recording.raw, '-t', '24',
  '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'public/demos/collabcanvas.mp4',
], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(`FFmpeg failed: ${result.status}`);
