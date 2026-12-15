import { fuseExposureBuffers, stackNightBuffers } from './computational';
import { applyFilmToImageData, compileFilm, type FilmLook } from './films';

const ctx: any = self;

ctx.onmessage = (ev: MessageEvent) => {
  const msg = ev.data;
  try {
    if (msg.type === 'night' || msg.type === 'hdr') {
      const frames = (msg.frames as ArrayBuffer[]).map((b) => new Uint8ClampedArray(b));
      const width = msg.width as number;
      const height = msg.height as number;
      const out =
        msg.type === 'night'
          ? stackNightBuffers(frames, width, height)
          : fuseExposureBuffers(frames, width, height);
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.buffer, width, height },
        [out.buffer]
      );
    } else if (msg.type === 'film') {
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const width = msg.width as number;
      const height = msg.height as number;
      const film = compileFilm(msg.look as FilmLook);
      applyFilmToImageData(data, width, height, film, msg.seed as number);
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: data.buffer, width, height },
        [data.buffer]
      );
    }
  } catch (err) {
    ctx.postMessage({ id: msg.id, ok: false, error: String(err) });
  }
};
