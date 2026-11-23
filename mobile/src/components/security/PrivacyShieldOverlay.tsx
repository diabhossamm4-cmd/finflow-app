import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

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
    <View testID={testID} style={styles.container}>
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Text style={styles.shieldIcon}>🛡️</Text>
        </View>
        <Text style={styles.title}>FinFlow Security Shield</Text>
        <Text style={styles.subtitle}>
          Sensitive financial details are protected while the application is in the background.
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0F172A', // Slate 900
    zIndex: 999999,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24
  },
  content: {
    alignItems: 'center',
    maxWidth: 320
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#1E293B',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20
  },
  shieldIcon: {
    fontSize: 32
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center'
  },
  subtitle: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 20
  }
});
