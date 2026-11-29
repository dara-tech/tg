import { NextRequest, NextResponse } from 'next/server';
import { Ytdl } from '@distube/ytdl-core';
import { Readable } from 'stream';

const ytdl = new Ytdl();

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') || '';

  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) {
    return NextResponse.json({ error: 'Valid YouTube ID is required' }, { status: 400 });
  }

  try {
    const stream = ytdl.download(`https://www.youtube.com/watch?v=${id}`, {
      filter: (f) => f.hasAudio && !f.hasVideo,
    });

    const webStream = Readable.toWeb(stream);

    return new NextResponse(webStream as any, {
      headers: {
        'Content-Type': 'audio/mp4',
        'Content-Disposition': `attachment; filename="track_${id}.m4a"`,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (err: any) {
    console.error('[Music Convert API] Error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to extract audio' }, { status: 500 });
  }
}
