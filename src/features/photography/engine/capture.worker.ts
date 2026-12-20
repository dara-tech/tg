import { fuseExposureBuffers, makeVirtualExposure, stackNightBuffers } from './computational';
import {
  applyDetailSharpen,
  applyFilmToImageData,
  compileFilm,
  detailSharpenAmount,
  type FilmLook,
} from './films';
import { beautyRetouch } from './beauty';
import {
  focusStackBuffers,
  longExposeBuffers,
  portraitBokeh,
  relightBuffer,
  removeReflections,
  superResolve,
  type LongExposureMode,
} from './cameraOs';
import { depthBlurBuffer, type DepthField } from './depthBlur';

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
          : fuseExposureBuffers(frames, width, height, Boolean(msg.preAligned));
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.buffer, width, height },
        [out.buffer]
      );
    } else if (msg.type === 'hdr-virtual') {
      const src = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const width = msg.width as number;
      const height = msg.height as number;
      const bright = makeVirtualExposure(src, 0.55);
      const dark = makeVirtualExposure(src, 1.75);
      const out = fuseExposureBuffers([bright, src, dark], width, height, true);
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.buffer, width, height },
        [out.buffer]
      );
    } else if (msg.type === 'film-super') {
      // Film + 2× reconstruction in one round trip (avoids bouncing the 20MP buffer between threads)
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const width = msg.width as number;
      const height = msg.height as number;
      const look = msg.look as FilmLook;
      const film = compileFilm(look);
      applyFilmToImageData(data, width, height, film, msg.seed as number);
      applyDetailSharpen(data, width, height, detailSharpenAmount(look));
      const out = superResolve(data, width, height);
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.data.buffer, width: out.width, height: out.height },
        [out.data.buffer]
      );
    } else if (msg.type === 'film') {
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const width = msg.width as number;
      const height = msg.height as number;
      const look = msg.look as FilmLook;
      const film = compileFilm(look);
      applyFilmToImageData(data, width, height, film, msg.seed as number);
      applyDetailSharpen(data, width, height, detailSharpenAmount(look));
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: data.buffer, width, height },
        [data.buffer]
      );
    } else if (msg.type === 'long-exposure' || msg.type === 'focus-stack') {
      const frames = (msg.frames as ArrayBuffer[]).map((b) => new Uint8ClampedArray(b));
      const width = msg.width as number;
      const height = msg.height as number;
      const out =
        msg.type === 'long-exposure'
          ? longExposeBuffers(frames, width, height, msg.mode as LongExposureMode)
          : focusStackBuffers(frames, width, height);
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.buffer, width, height },
        [out.buffer]
      );
    } else if (msg.type === 'portrait' || msg.type === 'reflection') {
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const width = msg.width as number;
      const height = msg.height as number;
      const out =
        msg.type === 'portrait'
          ? portraitBokeh(data, width, height, msg.strength as number)
          : removeReflections(data, width, height, msg.strength as number);
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.buffer, width, height },
        [out.buffer]
      );
    } else if (msg.type === 'super-res') {
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const out = superResolve(data, msg.width as number, msg.height as number);
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.data.buffer, width: out.width, height: out.height },
        [out.data.buffer]
      );
    } else if (msg.type === 'beauty') {
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const out = beautyRetouch(
        data,
        msg.width as number,
        msg.height as number,
        msg.options,
        msg.faces ?? undefined
      );
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.buffer, width: msg.width, height: msg.height },
        [out.buffer]
      );
    } else if (msg.type === 'depth-blur') {
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const depth = msg.depth as DepthField;
      const out = depthBlurBuffer(
        data,
        msg.width as number,
        msg.height as number,
        depth,
        msg.strength as number,
        msg.focus as number
      );
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.buffer, width: msg.width, height: msg.height },
        [out.buffer]
      );
    } else if (msg.type === 'relight') {
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      const out = relightBuffer(
        data,
        msg.width as number,
        msg.height as number,
        msg.dx as number,
        msg.dy as number,
        msg.intensity as number
      );
      ctx.postMessage(
        { id: msg.id, ok: true, buffer: out.buffer, width: msg.width, height: msg.height },
        [out.buffer]
      );
    }
  } catch (err) {
    ctx.postMessage({ id: msg.id, ok: false, error: String(err) });
  }
};
