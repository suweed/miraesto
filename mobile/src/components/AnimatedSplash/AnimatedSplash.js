import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal } from 'react-native';
import styles from './AnimatedSplash.styles';

const SPLASH_LOGO = require('../../../assets/splash-icon.png');

export default function AnimatedSplash({ onFinish }) {
  const blinkScaleY = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const anim = Animated.sequence([
      Animated.delay(180),
      Animated.timing(blinkScaleY, {
        toValue: 0.06,
        duration: 100,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(blinkScaleY, {
        toValue: 1,
        duration: 130,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.delay(180),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]);

    anim.start(({ finished }) => {
      if (finished && onFinishRef.current) {
        onFinishRef.current();
      }
    });

    return () => anim.stop();
  }, [blinkScaleY, opacity]);

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.overlay, { opacity }]}
      >
        <Animated.Image
          source={SPLASH_LOGO}
          resizeMode="contain"
          style={[
            styles.logo,
            { transform: [{ scaleY: blinkScaleY }] },
          ]}
        />
      </Animated.View>
    </Modal>
  );
}
