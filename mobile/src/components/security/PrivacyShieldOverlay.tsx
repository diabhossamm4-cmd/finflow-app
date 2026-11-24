import React from 'react';
import { View, Text } from 'react-native';

interface PrivacyShieldOverlayProps {
  testID?: string;
}

/**
 * PrivacyShieldOverlay Component:
 * Full-screen protective shield rendered when the application enters the background
 * or inactive state (e.g. iOS App Switcher or Android Recent Apps).
 *
 * Prevents shoulder-surfing, screenshotting of sensitive balances, account numbers,
 * and PII in the operating system multi-tasking view.
 */
export const PrivacyShieldOverlay: React.FC<PrivacyShieldOverlayProps> = ({
  testID = 'privacy-shield-overlay'
}) => {
  return (
    <View
      testID={testID}
      className="absolute inset-0 bg-slate-950 z-[999999] justify-center items-center p-6"
    >
      <View className="items-center max-w-xs">
        <View className="w-18 h-18 rounded-full bg-slate-900 border border-slate-800 justify-center items-center mb-5">
          <Text className="text-3xl">🛡️</Text>
        </View>
        <Text className="text-xl font-bold text-white mb-2 text-center">
          FinFlow Security Shield
        </Text>
        <Text className="text-sm text-slate-400 text-center leading-relaxed">
          Sensitive financial details are protected while the application is in the background.
        </Text>
      </View>
    </View>
  );
};
