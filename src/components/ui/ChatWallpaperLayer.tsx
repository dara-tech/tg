'use client';
import { CHAT_WALLPAPERS, useUIStore, type ChatWallpaperId } from '@/store/ui.store';

export function ChatWallpaperLayer({
  wallpaper,
  customImage,
  dim = 20,
  blur = false,
}: {
  wallpaper: ChatWallpaperId;
  customImage?: string | null;
  dim?: number;
  blur?: boolean;
}) {
  const theme = useUIStore((s) => s.theme);

  // When default wallpaper is chosen with manga theme, display authentic manga screentone paper
  if (wallpaper === 'default' && theme === 'manga') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
        <div
          className="absolute inset-0 bg-[#FFFFFF]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 7px 7px, rgba(0, 0, 0, 0.075) 1.2px, transparent 1.2px)',
            backgroundSize: '14px 14px',
          }}
        />
        {/* Subtle comic book gutter / panel margin lines */}
        <div className="absolute inset-y-0 left-0 w-px bg-black/5" />
        <div className="absolute inset-y-0 right-0 w-px bg-black/5" />
      </div>
    );
  }

  // When default wallpaper is chosen with zen theme, display pure clean porcelain surface
  if (wallpaper === 'default' && theme === 'zen') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none bg-[#FAF9F6]" />
    );
  }

  // When default wallpaper is chosen with bento theme, display authentic Bento Grid mesh
  if ((wallpaper === 'default' && theme === 'bento') || wallpaper === 'bento-mesh') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none bg-[#09090B]">
        {/* Bento Grid micro-mesh */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(255, 255, 255, 0.04) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(255, 255, 255, 0.04) 1px, transparent 1px)
            `,
            backgroundSize: '24px 24px',
          }}
        />
        {/* Soft radial ambient illumination */}
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(circle at 50% 30%, rgba(59, 130, 246, 0.08) 0%, transparent 65%)',
          }}
        />
      </div>
    );
  }

  if (wallpaper === 'default') return null;

  const isCustom = wallpaper === 'custom' && Boolean(customImage);
  const preset = wallpaper !== 'custom' ? CHAT_WALLPAPERS[wallpaper] : undefined;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
      {isCustom && customImage ? (
        <div
          className="absolute inset-0 bg-cover bg-center transition-all duration-300"
          style={{
            backgroundImage: `url(${customImage})`,
            filter: blur ? 'blur(10px)' : undefined,
            transform: blur ? 'scale(1.06)' : undefined,
          }}
        />
      ) : wallpaper === 'manga-screentone' ? (
        <div
          className="absolute inset-0 bg-[#FFFFFF]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 7px 7px, rgba(0, 0, 0, 0.16) 1.5px, transparent 1.5px)',
            backgroundSize: '14px 14px',
          }}
        />
      ) : preset?.gradient ? (
        <div
          className="absolute inset-0 transition-all duration-300"
          style={{
            backgroundImage: preset.gradient,
            filter: blur ? 'blur(12px)' : undefined,
            transform: blur ? 'scale(1.06)' : undefined,
          }}
        />
      ) : null}

      {/* Subtle Telegram geometric pattern overlay for preset wallpapers */}
      {!isCustom && preset?.pattern && wallpaper !== 'manga-screentone' && (
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18px 18px, currentColor 1.4px, transparent 1.4px), radial-gradient(circle at 46px 46px, currentColor 1.1px, transparent 1.1px)',
            backgroundSize: '64px 64px',
          }}
        />
      )}

      {/* Dim overlay for readability */}
      {dim > 0 && (
        <div
          className="absolute inset-0 bg-black transition-opacity duration-200"
          style={{ opacity: Math.min(0.65, Math.max(0, dim / 100)) }}
        />
      )}
    </div>
  );
}
