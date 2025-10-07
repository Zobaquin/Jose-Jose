import * as React from 'react';
import { cn } from '@/lib/utils';

interface PinProps extends React.HTMLAttributes<HTMLDivElement> {
  color?: string;
  isHovered?: boolean;
}

export function Pin({ color = '#1d4ed8', isHovered = false, className, children }: PinProps) {
  const shadowStyle = isHovered
    ? {
        backgroundColor: color,
        boxShadow: `0 0 0 4px white, 0 0 20px 8px ${color}`,
        transform: 'scale(1.1) translate(-45%, -45%)',
        transition: 'transform 0.2s, box-shadow 0.2s',
      }
    : {
        backgroundColor: color,
        boxShadow: `0 0 0 3px white, 0 0 10px 2px ${color}`,
        transform: 'translate(-50%, -50%)',
        transition: 'transform 0.2s, box-shadow 0.2s',
      };

  return (
    <div
      className={cn(
        'w-8 h-8 rounded-full flex items-center justify-center z-10',
        className
      )}
      style={shadowStyle}
    >
      {children}
    </div>
  );
}
