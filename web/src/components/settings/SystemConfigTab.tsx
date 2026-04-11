import React from 'react';
import { SettingIcon } from '../../icons';

/**
 * System configuration tab (placeholder for future use)
 */
export const SystemConfigTab: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-gray-400 dark:text-gray-500">
      <SettingIcon className="w-12 h-12 mb-4 text-gray-300 dark:text-gray-600" />
      <div className="text-base font-medium mb-1 text-gray-500 dark:text-gray-400">System Configuration</div>
      <div className="text-sm">This section is reserved for future system-level configuration options.</div>
    </div>
  );
};
