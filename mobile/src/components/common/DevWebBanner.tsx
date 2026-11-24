import React from 'react';
import { View, Text } from 'react-native';
import { DEV_WEB_MODE } from '../../utils/platform';

/**
 * Floating banner that appears ONLY in dev web mode.
 * Reminds the developer that security features are shimmed.
 * Never renders in production or on native platforms.
 */
export const DevWebBanner: React.FC = () => {
  if (!DEV_WEB_MODE) return null;

  return (
    <View className="bg-amber-500 py-1 px-3 items-center z-[99999]">
      <Text className="text-slate-950 text-[11px] font-bold tracking-wide">
        🌐 DEV WEB MODE — Security features shimmed — Not for production
      </Text>
    </View>
  );
};
