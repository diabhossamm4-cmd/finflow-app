import React, { useEffect } from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withSequence,
  withTiming
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

interface Success3DBadgeProps {
  size?: number;
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const Success3DBadge: React.FC<Success3DBadgeProps> = ({
  size = 72,
  icon = 'checkmark',
  color = '#10B981',
  style,
  testID = 'success-3d-badge'
}) => {
  const scale = useSharedValue(0.2);
  const rotateY = useSharedValue(-180);
  const haloScale = useSharedValue(0.9);
  const haloOpacity = useSharedValue(0.6);

  useEffect(() => {
    // 3D Coin-flip entrance
    scale.value = withSpring(1, { damping: 11, stiffness: 120 });
    rotateY.value = withSpring(0, { damping: 13, stiffness: 90 });

    // Subtle pulsing halo
    haloScale.value = withRepeat(
      withSequence(
        withTiming(1.25, { duration: 1400 }),
        withTiming(0.95, { duration: 1400 })
      ),
      -1,
      true
    );
    haloOpacity.value = withRepeat(
      withSequence(
        withTiming(0.2, { duration: 1400 }),
        withTiming(0.7, { duration: 1400 })
      ),
      -1,
      true
    );
  }, [scale, rotateY, haloScale, haloOpacity]);

  const badgeAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { perspective: 1000 },
        { scale: scale.value },
        { rotateY: `${rotateY.value}deg` }
      ]
    };
  });

  const haloAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: haloScale.value }],
      opacity: haloOpacity.value
    };
  });

  const iconSize = Math.round(size * 0.52);
  const haloSize = size + 24;

  return (
    <View testID={testID} style={[styles.container, { width: haloSize, height: haloSize }, style]}>
      {/* 3D Pulsing Outer Halo Glow */}
      <Animated.View
        style={[
          styles.halo,
          {
            width: haloSize,
            height: haloSize,
            borderRadius: haloSize / 2,
            backgroundColor: `${color}25`,
            borderColor: `${color}40`
          },
          haloAnimatedStyle
        ]}
      />

      {/* Main 3D Metallic Badge Coin */}
      <Animated.View
        style={[
          styles.badge,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            shadowColor: color
          },
          badgeAnimatedStyle
        ]}
      >
        <LinearGradient
          colors={['#34D399', '#059669', '#064E3B']}
          start={{ x: 0.1, y: 0.1 }}
          end={{ x: 0.9, y: 0.9 }}
          style={[styles.gradient, { borderRadius: size / 2 }]}
        >
          {/* Top-edge specular highlight ring */}
          <View
            style={[
              styles.highlightRing,
              {
                width: size - 4,
                height: size - 4,
                borderRadius: (size - 4) / 2
              }
            ]}
          />

          <Ionicons name={icon} size={iconSize} color="#FFFFFF" />
        </LinearGradient>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginVertical: 12
  },
  halo: {
    position: 'absolute',
    borderWidth: 1.5
  },
  badge: {
    elevation: 12,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12
  },
  gradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)'
  },
  highlightRing: {
    position: 'absolute',
    top: 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: 'transparent'
  }
});
