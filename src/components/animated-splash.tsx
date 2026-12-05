import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

const BOX = 72; // dp; the artwork is drawn in a 96-unit box
const stem = require('../../assets/images/sprout-stem.png');
const leafLeft = require('../../assets/images/sprout-leaf-left.png');
const leafRight = require('../../assets/images/sprout-leaf-right.png');

type Props = {
  /** The first frame is on screen: the native splash can go. */
  onReady: () => void;
  /** The animation is over: the overlay can be removed. */
  onDone: () => void;
};

// Sprout that grows from the native splash background, then fades into the app. Never linear:
// every step uses an easing curve.
export function AnimatedSplash({ onReady, onDone }: Props) {
  const { colors } = useTheme();
  const [stemP] = useState(() => new Animated.Value(0));
  const [leftP] = useState(() => new Animated.Value(0));
  const [rightP] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [exit] = useState(() => new Animated.Value(1));
  const started = useRef(false);

  const play = async () => {
    onReady();
    if (await AccessibilityInfo.isReduceMotionEnabled()) return onDone();
    const grow = (value: Animated.Value, duration: number, easing: (t: number) => number) =>
      Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true });
    Animated.sequence([
      grow(stemP, 340, Easing.out(Easing.cubic)),
      Animated.stagger(70, [
        grow(leftP, 480, Easing.out(Easing.back(1.8))),
        grow(rightP, 480, Easing.out(Easing.back(1.8))),
      ]),
      Animated.delay(200),
      // The sprout leaves as one rigid piece (no transparency, so its three parts stay in sync)
      // while only the background fades.
      Animated.parallel([
        Animated.timing(exit, {
          toValue: 0,
          duration: 300,
          easing: Easing.in(Easing.back(1.4)),
          useNativeDriver: true,
        }),
        Animated.timing(fade, {
          toValue: 0,
          duration: 300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ]).start(({ finished }) => finished && onDone());
  };

  useEffect(
    () => () => {
      fade.stopAnimation();
      exit.stopAnimation();
    },
    [fade, exit],
  );

  const leaf = (source: number, progress: Animated.Value, side: 1 | -1) => (
    <Animated.View
      style={[
        styles.layer,
        {
          opacity: progress.interpolate({
            inputRange: [0, 0.35],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          }),
          // Leaves unfold from the base of the stem (49/96, 63/96 in the artwork).
          transformOrigin: '51% 66%',
          transform: [
            { scale: progress },
            {
              rotate: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [`${30 * side}deg`, '0deg'],
              }),
            },
          ],
        },
      ]}
    >
      <Image source={source} style={styles.layer} tintColor={colors.primary} />
    </Animated.View>
  );

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.root]}
      onLayout={() => {
        if (started.current) return;
        started.current = true;
        void play();
      }}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, opacity: fade }]}
      />
      <Animated.View style={[styles.box, { transform: [{ scale: exit }] }]}>
        <Animated.View
          style={[styles.layer, { transformOrigin: '50% 96%', transform: [{ scaleY: stemP }] }]}
        >
          <Image source={stem} style={styles.layer} tintColor={colors.primary} />
        </Animated.View>
        {leaf(leafLeft, leftP, -1)}
        {leaf(leafRight, rightP, 1)}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  box: { width: BOX, height: BOX },
  layer: { ...StyleSheet.absoluteFill },
});
