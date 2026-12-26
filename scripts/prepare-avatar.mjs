import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ASSETS_DIR = path.resolve(process.cwd(), 'src/assets');
const OUTPUT_PATH = path.join(ASSETS_DIR, 'avatar.jpg');
const SIBLING_EXTS = ['jpeg', 'png', 'webp', 'avif'];

const args = process.argv.slice(2).filter((arg, idx) => !(idx === 0 && arg === '--'));

if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: pnpm avatar <path-to-image>');
  process.exit(0);
}

const rawInput = args[0];
if (!rawInput) {
  console.error('Usage: pnpm avatar <path-to-image>');
  process.exit(1);
}

const inputPath = path.resolve(process.cwd(), rawInput);
if (!existsSync(inputPath)) {
  console.error(`Input image not found: ${inputPath}`);
  process.exit(1);
}

const inputBuffer = readFileSync(inputPath);
const outputBuffer = await sharp(inputBuffer)
  .rotate()
  .resize(512, 512, { fit: 'cover', position: 'attention' })
  .flatten({ background: '#ffffff' })
  .jpeg({ quality: 88, mozjpeg: true })
  .toBuffer();

mkdirSync(ASSETS_DIR, { recursive: true });
writeFileSync(OUTPUT_PATH, outputBuffer);

for (const ext of SIBLING_EXTS) {
  const sibling = path.join(ASSETS_DIR, `avatar.${ext}`);
  if (existsSync(sibling)) {
    unlinkSync(sibling);
  }
}

const kb = (outputBuffer.length / 1024).toFixed(1);
console.log(`Saved 512x512 avatar (${kb} KB, EXIF stripped) -> src/assets/avatar.jpg`);
