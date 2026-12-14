import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import { PencilIcon, TrashIcon } from '../ActionIcons/ActionIcons';
import styles, { ACTION_WIDTH } from './SwipeableActionRow.styles';

/**
 * Contenedor deslizable horizontalmente (acciones solo con icono):
 * - Arrastrar hacia la DERECHA (`dx > 0`): botón ROJO con icono de bote de basura (Eliminar).
 * - Arrastrar hacia la IZQUIERDA (`dx < 0`): botón AZUL con icono de lápiz (Editar).
 */
export default function SwipeableActionRow({
  enabled = true,
  canDelete = true,
  canEdit = true,
  onDelete,
  onEdit,
  bottomOffset = 10,
  borderRadius = 16,
  children,
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const currentOffsetRef = useRef(0);

  const animateTo = (toValue) => {
    currentOffsetRef.current = toValue;
    Animated.spring(translateX, {
      toValue,
      useNativeDriver: true,
      bounciness: 0,
      speed: 20,
    }).start();
  };

  const closeRow = () => animateTo(0);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          if (!enabled || (!canDelete && !canEdit)) return false;
          const absDx = Math.abs(gestureState.dx);
          const absDy = Math.abs(gestureState.dy);
          return absDx > 14 && absDx > absDy * 1.6;
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, gestureState) => {
          const maxRight = canDelete ? ACTION_WIDTH : 0;
          const maxLeft = canEdit ? -ACTION_WIDTH : 0;
          const rawNext = currentOffsetRef.current + gestureState.dx;
          const clamped = Math.max(maxLeft, Math.min(maxRight, rawNext));
          translateX.setValue(clamped);
        },
        onPanResponderRelease: (_, gestureState) => {
          const maxRight = canDelete ? ACTION_WIDTH : 0;
          const maxLeft = canEdit ? -ACTION_WIDTH : 0;
          const projected = currentOffsetRef.current + gestureState.dx;

          if (canDelete && projected > ACTION_WIDTH * 0.45) {
            animateTo(maxRight);
          } else if (canEdit && projected < -ACTION_WIDTH * 0.45) {
            animateTo(maxLeft);
          } else {
            animateTo(0);
          }
        },
        onPanResponderTerminate: () => {
          animateTo(
            currentOffsetRef.current > ACTION_WIDTH * 0.5
              ? ACTION_WIDTH
              : currentOffsetRef.current < -ACTION_WIDTH * 0.5
              ? -ACTION_WIDTH
              : 0
          );
        },
      }),
    [enabled, canDelete, canEdit, translateX]
  );

  if (!enabled || (!canDelete && !canEdit)) {
    return children;
  }

  const leftDeleteOpacity = translateX.interpolate({
    inputRange: [0, 10, ACTION_WIDTH],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });

  const rightEditOpacity = translateX.interpolate({
    inputRange: [-ACTION_WIDTH, -10, 0],
    outputRange: [1, 1, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.actionsBackdrop,
          { bottom: bottomOffset, borderRadius },
        ]}
      >
        {canDelete && (
          <Animated.View
            style={[
              styles.actionSlotLeft,
              {
                opacity: leftDeleteOpacity,
                borderTopLeftRadius: borderRadius,
                borderBottomLeftRadius: borderRadius,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Eliminar"
              style={styles.actionPressable}
              onPress={() => {
                closeRow();
                if (onDelete) onDelete();
              }}
            >
              <TrashIcon color="#FFFFFF" />
            </Pressable>
          </Animated.View>
        )}

        {canEdit && (
          <Animated.View
            style={[
              styles.actionSlotRight,
              {
                opacity: rightEditOpacity,
                borderTopRightRadius: borderRadius,
                borderBottomRightRadius: borderRadius,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Editar"
              style={styles.actionPressable}
              onPress={() => {
                closeRow();
                if (onEdit) onEdit();
              }}
            >
              <PencilIcon color="#FFFFFF" />
            </Pressable>
          </Animated.View>
        )}
      </View>

      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}
