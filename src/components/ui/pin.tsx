import * as React from 'react';
import { cn } from '@/lib/utils';

interface PinProps extends React.HTMLAttributes<HTMLDivElement> {
  color?: string;
}

export function Pin({ color = '#1d4ed8', className, children }: PinProps) {
  return (
    <div
      className={cn(
        'w-8 h-8 rounded-full flex items-center justify-center transform -translate-x-1/2 -translate-y-1/2',
        className
      )}
      style={{
        backgroundColor: color,
        boxShadow: `0 0 0 3px white, 0 0 10px 2px ${color}`,
      }}
    >
      {children}
    </div>
  );
}
