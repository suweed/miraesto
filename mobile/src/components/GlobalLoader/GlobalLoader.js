import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import styles from './GlobalLoader.styles';

export default function GlobalLoader({ visible = false, message = 'Cargando...' }) {
  const { colors } = useTheme();
  const blinkScaleY = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!visible) {
      blinkScaleY.setValue(1);
      return undefined;
    }

    const blinkLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(850),
        Animated.timing(blinkScaleY, {
          toValue: 0.06,
          duration: 110,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(blinkScaleY, {
          toValue: 1,
          duration: 140,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    blinkLoop.start();
    return () => {
      blinkLoop.stop();
    };
  }, [visible, blinkScaleY]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <View style={styles.content}>
          <Animated.View
            style={[
              styles.eyeWrap,
              { transform: [{ scaleY: blinkScaleY }] },
            ]}
          >
            <View style={[styles.eyeOutline, { borderColor: colors.accent }]} />
            <View style={[styles.eyePupil, { backgroundColor: colors.accent }]} />
          </Animated.View>
          {message ? <Text style={styles.label}>{message}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}
