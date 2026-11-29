import { NextRequest, NextResponse } from 'next/server';
import { exec } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') || '';

  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) {
    return NextResponse.json({ error: 'Valid YouTube ID is required' }, { status: 400 });
  }

  const tmpDir = os.tmpdir();
  const targetFile = path.join(tmpDir, `music_${id}.mp3`);

  if (fs.existsSync(targetFile)) {
    const fileBuffer = fs.readFileSync(targetFile);
    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Disposition': `attachment; filename="track_${id}.mp3"`,
      },
    });
  }

  return new Promise<NextResponse>((resolve) => {
    const cmd = `yt-dlp -x --audio-format mp3 --no-playlist -o "${targetFile}" "https://www.youtube.com/watch?v=${id}"`;
    exec(cmd, { timeout: 35000 }, (err) => {
      if (err || !fs.existsSync(targetFile)) {
        console.error('[Music Convert API] error:', err);
        resolve(NextResponse.json({ error: 'Failed to convert audio' }, { status: 500 }));
        return;
      }

      const fileBuffer = fs.readFileSync(targetFile);
      resolve(
        new NextResponse(fileBuffer, {
          headers: {
            'Content-Type': 'audio/mpeg',
            'Content-Disposition': `attachment; filename="track_${id}.mp3"`,
          },
        })
      );
    });
  });
}
