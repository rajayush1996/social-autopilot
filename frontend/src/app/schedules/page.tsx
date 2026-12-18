'use client';

import React from 'react';
import SchedulingDispatcher from '@/components/SchedulingDispatcher';

export default function SchedulesPage() {
  return (
    <div className="space-y-5 sm:space-y-6 pb-8 animate-fadeIn w-full max-w-full 2xl:max-w-[1600px] mx-auto">
      {/* Crisp Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--border-color)]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
            OmniBrain Auto-Pilot
          </h1>
          <p className="text-[var(--text-secondary)] text-xs sm:text-sm mt-0.5 font-medium">
            Multi-document phase journeys and recurring rules — every post routes through draft approval before publishing.
          </p>
        </div>
      </div>

      {/* Main Scheduling Dispatcher Component */}
      <SchedulingDispatcher />
    </div>
  );
}
