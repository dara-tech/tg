let edgeCooldownUntil = 0;

function pcmToWav(pcmBuffer: Buffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

async function synthesizeGeminiLive(text: string, apiKey: string): Promise<Buffer | null> {
  if (!apiKey) return null;
  try {
    const { default: WebSocket } = await import('ws');
    const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${apiKey}`;
    const ws = new WebSocket(url);
    const pcmChunks: Buffer[] = [];

    return await new Promise<Buffer | null>((resolve) => {
      const timer = setTimeout(() => {
        try { ws.close(); } catch {}
        resolve(pcmChunks.length > 0 ? pcmToWav(Buffer.concat(pcmChunks)) : null);
      }, 5000);

      ws.on('open', () => {
        ws.send(JSON.stringify({
          setup: {
            model: 'models/gemini-3.8-live',
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Aoede' }
                }
              }
            },
            systemInstruction: {
              parts: [{ text: 'You are a Text-to-Speech tool. You must ONLY read aloud the exact user text in Khmer. Do not greet. Do not say any words other than the exact text provided.' }]
            }
          }
        }));
      });

      ws.on('message', (data: any) => {
        try {
          const msg = JSON.parse(data.toString());
          if (msg.setupComplete) {
            ws.send(JSON.stringify({
              clientContent: {
                turns: [{ role: 'user', parts: [{ text }] }],
                turnComplete: true
              }
            }));
          }
          if (msg.serverContent?.modelTurn?.parts) {
            for (const p of msg.serverContent.modelTurn.parts) {
              if (p.inlineData?.data) {
                pcmChunks.push(Buffer.from(p.inlineData.data, 'base64'));
              }
            }
          }
          if (msg.serverContent?.turnComplete) {
            clearTimeout(timer);
            try { ws.close(); } catch {}
            resolve(pcmChunks.length > 0 ? pcmToWav(Buffer.concat(pcmChunks)) : null);
          }
        } catch {}
      });

      ws.on('error', () => {
        clearTimeout(timer);
        try { ws.close(); } catch {}
        resolve(pcmChunks.length > 0 ? pcmToWav(Buffer.concat(pcmChunks)) : null);
      });
    });
  } catch {
    return null;
  }
}

async function synthesizeEdgePiseth(text: string): Promise<Buffer | null> {
  if (Date.now() < edgeCooldownUntil) return null;

  try {
    const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
    const tts = new MsEdgeTTS();
    await tts.setMetadata('km-KH-PisethNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { rate: '+6%', pitch: '+3%' });
    const chunks: Buffer[] = [];

    return await new Promise<Buffer | null>((resolve) => {
      const timer = setTimeout(() => {
        try {
          tts.close();
        } catch {}
        resolve(chunks.length > 0 ? Buffer.concat(chunks) : null);
      }, 3500);

      audioStream.on('data', (c: Buffer) => chunks.push(c));
      audioStream.on('end', () => {
        clearTimeout(timer);
        try {
          tts.close();
        } catch {}
        resolve(Buffer.concat(chunks));
      });
      audioStream.on('error', () => {
        clearTimeout(timer);
        try {
          tts.close();
        } catch {}
        resolve(chunks.length > 0 ? Buffer.concat(chunks) : null);
      });
    });
  } catch (err) {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  const urlObj = req.url ? new URL(req.url, 'http://localhost') : null;
  const text = req.query?.text || urlObj?.searchParams.get('text') || '';
  const model = req.query?.model || urlObj?.searchParams.get('model') || 'edge-piseth';

  if (!text || !text.trim()) {
    res.statusCode = 400;
    return res.end('Missing text parameter');
  }

  // Sanitize Khmer text (expand ៗ to avoid parser glitch)
  const clean = text.trim().replace(/(\S+)ៗ/g, '$1 $1').replace(/ៗ/g, '');

  // 1. Google Gemini 3.8 Live (Live API WebSocket)
  if (model === 'gemini-live') {
    const apiKey = process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY || '';
    if (apiKey) {
      try {
        const geminiWav = await synthesizeGeminiLive(clean, apiKey);
        if (geminiWav && geminiWav.length > 0) {
          res.setHeader('Content-Type', 'audio/wav');
          res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
          res.setHeader('Access-Control-Allow-Origin', '*');
          return res.end(geminiWav);
        }
      } catch (err) {
        console.warn('[Gemini Live TTS] Error:', err);
      }
    }
  }

  // 2. Microsoft Edge Neural Voice (km-KH-PisethNeural) - Default
  if (model !== 'google-translate') {
    try {
      const edgeBuffer = await synthesizeEdgePiseth(clean);
      if (edgeBuffer && edgeBuffer.length > 0) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.end(edgeBuffer);
      }
    } catch (e) {
      console.warn('[Edge TTS] Synthesis notice, falling back:', e);
    }
  }

  // 3. Fallback: Google Translate Khmer
  try {
    const gUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=km&q=${encodeURIComponent(clean)}`;

    const googleRes = await fetch(gUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (googleRes.ok) {
      const arrayBuf = await googleRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.end(buffer);
    }
  } catch (err: any) {
    console.warn('[Google TTS] Error:', err);
  }

  res.statusCode = 500;
  return res.end('TTS generation failed');
}
