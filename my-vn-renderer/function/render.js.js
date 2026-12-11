const sharp = require('sharp');
const path = require('path');

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;

const POSITIONS = {
  L: 80,
  C: 440,
  R: 800
};

exports.handler = async (event) => {
  try {
    const cleanPath = event.path.replace(/^\/(\.netlify\/functions\/render|scene)\//, '');
    const segments = cleanPath.split('/').filter(Boolean);

    if (segments.length < 2) {
      return { statusCode: 400, body: 'Invalid URL format. Use /scene/{bg}/{chars}.png' };
    }

    const bgName = segments[0].replace(/[^a-zA-Z0-9_-]/g, '');
    const comboStr = segments[1].replace(/\.png$/i, '');

    const bgPath = path.resolve(__dirname, '../../assets/bg', `${bgName}.png`);
    const baseImage = sharp(bgPath).resize(CANVAS_WIDTH, CANVAS_HEIGHT, { fit: 'cover' });

    const tokens = comboStr.split('_');
    const layers = [];

    for (const token of tokens) {
      const match = token.match(/^([A-Z0-9]+?)(\d{2})([LCR])([12])$/i);
      if (!match) continue;

      const [, charId, expr, posRaw, dir] = match;
      const pos = posRaw.toUpperCase();
      const charFileName = `${charId.toUpperCase()}${expr}.png`;
      const charPath = path.resolve(__dirname, '../../assets/char', charFileName);

      let charPipeline = sharp(charPath);

      if (dir === '2') {
        charPipeline = charPipeline.flop();
      }

      const { data: charBuffer, info } = await charPipeline
        .toBuffer({ resolveWithObject: true });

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

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=31536000, immutable'
      },
      body: outputBuffer.toString('base64'),
      isBase64Encoded: true
    };
  } catch (error) {
    return {
      statusCode: 404,
      body: `Render error: ${error.message}`
    };
  }
};