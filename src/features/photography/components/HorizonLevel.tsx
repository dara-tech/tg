'use client';
interface HorizonLevelProps {
  tilt: number | null;
}

export function HorizonLevel({ tilt }: HorizonLevelProps) {
  const aligned = tilt !== null && Math.abs(tilt) < 1.2;
  const angle = tilt ?? 0;
  return (
    <div className="absolute inset-x-0 top-[38%] flex justify-center pointer-events-none z-10">
      <div
        className="relative w-[68%] h-px transition-colors duration-150"
        style={{
          transform: `rotate(${angle}deg)`,
          backgroundColor: aligned ? 'rgba(255,69,58,0.95)' : 'rgba(255,255,255,0.75)',
          boxShadow: '0 0 4px rgba(0,0,0,0.35)',
        }}
      >
        <span
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-px"
          style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
        />
        {[-1, 1].map((side) => (
          <span
            key={side}
            className="absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full"
            style={{
              ...(side < 0 ? { left: 0 } : { right: 0 }),
              backgroundColor: aligned ? 'rgba(255,69,58,0.95)' : 'rgba(255,255,255,0.85)',
            }}
          />
        ))}
      </div>
    </div>
  );
}
