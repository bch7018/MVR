import sharp from 'sharp';
import path from 'path';
import fs from 'fs';

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;

const POSITIONS = {
  L: 80,
  C: 440,
  R: 800
};

export default async function handler(req, res) {
  try {
    const bgRaw = req.query.bg || '';
    const charsRaw = req.query.chars || '';

    if (!bgRaw || !charsRaw) {
      return res.status(400).send('Use /scene/{bg}/{chars}.png');
    }

    const bgName = bgRaw.replace(/[^a-zA-Z0-9_-]/g, '');
    const comboStr = charsRaw.replace(/\.png$/i, '');

    const bgDir = path.join(process.cwd(), 'assets', 'bg');
    let bgPath = path.join(bgDir, `${bgName}.png`);
    if (!fs.existsSync(bgPath)) {
      bgPath = path.join(bgDir, `${bgName}.jpg`);
    }

    const baseImage = sharp(bgPath).resize(CANVAS_WIDTH, CANVAS_HEIGHT, { fit: 'cover' });
    const tokens = comboStr.split('_');
    const layers = [];

    for (const token of tokens) {
      const match = token.match(/^([A-Z0-9]+?)(\d{2})([LCR])([12])$/i);
      if (!match) continue;

      const [, charId, expr, posRaw, dir] = match;
      const pos = posRaw.toUpperCase();
      const charFileName = `${charId.toUpperCase()}${expr}.png`;
      const charPath = path.join(process.cwd(), 'assets', 'char', charFileName);

      let charPipeline = sharp(charPath);
      if (dir === '2') {
        charPipeline = charPipeline.flop();
      }

      const { data: charBuffer, info } = await charPipeline.toBuffer({ resolveWithObject: true });
      const topPos = Math.max(0, CANVAS_HEIGHT - info.height);
      const leftPos = POSITIONS[pos] !== undefined ? POSITIONS[pos] : POSITIONS.C;

      layers.push({
        input: charBuffer,
        left: leftPos,
        top: topPos
      });
    }

    const outputBuffer = await baseImage
      .composite(layers)
      .png()
      .toBuffer();

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.status(200).send(outputBuffer);
  } catch (error) {
    return res.status(404).send(`Render error: ${error.message}`);
  }
}