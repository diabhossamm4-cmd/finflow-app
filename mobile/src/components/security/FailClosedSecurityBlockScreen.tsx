import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

interface FailClosedSecurityBlockScreenProps {
  testID?: string;
  reason?: string;
}

export const FailClosedSecurityBlockScreen: React.FC<FailClosedSecurityBlockScreenProps> = ({
  testID = 'security-fatal-block',
  reason = 'SECURITY_INTEGRITY_VIOLATION'
}) => {
  return (
    <View
      testID={testID}
      className="flex-1 items-center justify-center bg-slate-950 px-6 py-12"
    >
      <View className="mb-6 h-20 w-20 items-center justify-center rounded-3xl bg-rose-500/10 border border-rose-500/20">
        <Text className="text-4xl">🔒</Text>
      </View>

      <Text className="text-2xl font-bold tracking-tight text-white text-center">
        Security Lock Active
      </Text>

      <Text className="mt-3 text-center text-sm leading-6 text-slate-300">
        The application has entered a protected security state to safeguard your financial data. All
        transactions are halted to prevent duplicate processing.
      </Text>

      <View className="mt-6 w-full rounded-2xl bg-slate-900 border border-slate-800 p-4">
        <Text className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Reason Code
        </Text>
        <Text className="mt-1 font-mono text-xs text-rose-400">{reason}</Text>

        <Text className="mt-4 text-xs font-medium uppercase tracking-wider text-slate-400">
          Support Reference
        </Text>
        <Text className="mt-1 font-mono text-xs text-slate-200">
          QRN-SEC-{reason.slice(0, 8)}
        </Text>
      </View>

      <View className="mt-8 w-full rounded-2xl bg-amber-500/10 border border-amber-500/20 p-4">
        <Text className="text-xs leading-5 text-amber-200 text-center">
          Do not uninstall or clear app data. Contact FinFlow support with your reference code to
          safely verify transaction settlement.
        </Text>
      </View>
    </View>
  );
};
