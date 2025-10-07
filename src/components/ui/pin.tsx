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
        transform: 'scale(1.1)',
        transition: 'transform 0.2s',
      }
    : {
        backgroundColor: color,
        transform: 'scale(1)',
        transition: 'transform 0.2s',
      };

  return (
    <div
      className={cn(
        'w-8 h-8 rounded-full flex items-center justify-center border-2 border-white shadow-md',
        className
      )}
      style={shadowStyle}
    >
      {children}
    </div>
  );
}
