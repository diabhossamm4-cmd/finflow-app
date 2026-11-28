import React, { useRef, useState } from 'react';
import {
  View,
  PanResponder,
  LayoutChangeEvent,
  StyleSheet,
  ViewStyle,
  StyleProp,
  Platform
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  interpolate
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

interface Tilt3DCardProps {
  children: React.ReactNode;
  backContent?: React.ReactNode;
  isFlipped?: boolean;
  onFlip?: () => void;
  maxTilt?: number; // max tilt degrees (default 12)
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const SPRING_CONFIG = {
  damping: 14,
  stiffness: 160,
  mass: 0.8
};

export const Tilt3DCard: React.FC<Tilt3DCardProps> = ({
  children,
  backContent,
  isFlipped = false,
  maxTilt = 12,
  className = '',
  style,
  testID
}) => {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const rotateX = useSharedValue(0);
  const rotateY = useSharedValue(0);
  const scale = useSharedValue(1);
  const sheenX = useSharedValue(0);
  const sheenY = useSharedValue(0);
  const sheenOpacity = useSharedValue(0);

  const flipRotation = useSharedValue(isFlipped ? 180 : 0);

  // Sync flip state when isFlipped prop changes
  React.useEffect(() => {
    flipRotation.value = withSpring(isFlipped ? 180 : 0, {
      damping: 16,
      stiffness: 120
    });
  }, [isFlipped, flipRotation]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setDimensions({ width, height });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        scale.value = withSpring(1.02, SPRING_CONFIG);
        sheenOpacity.value = withSpring(0.35, { damping: 10, stiffness: 200 });

        const { locationX, locationY } = evt.nativeEvent;
        if (dimensions.width > 0 && dimensions.height > 0) {
          const normX = (locationX / dimensions.width) * 2 - 1; // -1 to 1
          const normY = (locationY / dimensions.height) * 2 - 1; // -1 to 1

          rotateY.value = withSpring(normX * maxTilt, SPRING_CONFIG);
          rotateX.value = withSpring(-normY * maxTilt, SPRING_CONFIG);
          sheenX.value = withSpring(normX * 80, SPRING_CONFIG);
          sheenY.value = withSpring(normY * 80, SPRING_CONFIG);
        }
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        if (dimensions.width > 0 && dimensions.height > 0) {
          const normX = Math.max(-1.2, Math.min(1.2, (locationX / dimensions.width) * 2 - 1));
          const normY = Math.max(-1.2, Math.min(1.2, (locationY / dimensions.height) * 2 - 1));

          rotateY.value = normX * maxTilt;
          rotateX.value = -normY * maxTilt;
          sheenX.value = normX * 80;
          sheenY.value = normY * 80;
        }
      },
      onPanResponderRelease: () => {
        scale.value = withSpring(1, SPRING_CONFIG);
        rotateX.value = withSpring(0, SPRING_CONFIG);
        rotateY.value = withSpring(0, SPRING_CONFIG);
        sheenOpacity.value = withSpring(0, SPRING_CONFIG);
      },
      onPanResponderTerminate: () => {
        scale.value = withSpring(1, SPRING_CONFIG);
        rotateX.value = withSpring(0, SPRING_CONFIG);
        rotateY.value = withSpring(0, SPRING_CONFIG);
        sheenOpacity.value = withSpring(0, SPRING_CONFIG);
      }
    })
  ).current;

  // Front Animated Style
  const frontAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { perspective: 1200 },
        { scale: scale.value },
        { rotateX: `${rotateX.value}deg` },
        { rotateY: `${rotateY.value + flipRotation.value}deg` }
      ],
      backfaceVisibility: 'hidden',
      zIndex: flipRotation.value >= 90 ? 0 : 1
    };
  });

  // Back Animated Style
  const backAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { perspective: 1200 },
        { scale: scale.value },
        { rotateX: `${rotateX.value}deg` },
        { rotateY: `${rotateY.value + flipRotation.value + 180}deg` }
      ],
      backfaceVisibility: 'hidden',
      zIndex: flipRotation.value >= 90 ? 1 : 0
    };
  });

  // Sheen Animated Style
  const sheenAnimatedStyle = useAnimatedStyle(() => {
    return {
      opacity: sheenOpacity.value,
      transform: [
        { translateX: sheenX.value },
        { translateY: sheenY.value }
      ]
    };
  });

  return (
    <View
      testID={testID}
      onLayout={onLayout}
      {...panResponder.panHandlers}
      className={`relative ${className}`}
      style={[styles.container, style]}
    >
      {/* Front Face */}
      <Animated.View style={[styles.cardFace, frontAnimatedStyle]}>
        {children}

        {/* Specular Light Refraction Sheen */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, sheenAnimatedStyle, styles.sheenContainer]}
        >
          <LinearGradient
            colors={['rgba(255, 255, 255, 0.45)', 'rgba(255, 255, 255, 0.05)', 'transparent']}
            start={{ x: 0.1, y: 0.1 }}
            end={{ x: 0.9, y: 0.9 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </Animated.View>

      {/* Back Face (if provided) */}
      {backContent && (
        <Animated.View style={[styles.cardFace, styles.backFace, backAnimatedStyle]}>
          {backContent}
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    // Enable 3D rendering context on iOS and Android
    transform: [{ perspective: 1200 }]
  },
  cardFace: {
    width: '100%',
    borderRadius: 24,
    overflow: 'hidden'
  },
  backFace: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0
  },
  sheenContainer: {
    borderRadius: 24,
    overflow: 'hidden'
  }
});
