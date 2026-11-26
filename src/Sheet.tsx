import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MAX_WIDTH, useFit } from './layout';
import { WOOD } from './theme';
import { type, WoodGrain } from './ui';

const useNativeDriver = Platform.OS !== 'web';

/**
 * Wooden drawer that slides up from the bottom. Close it by swiping down (on the handle,
 * or anywhere once the list is scrolled to the top), tapping outside, or the back button.
 */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  compact,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Only as tall as its content (e.g. a player card), instead of most of the screen. */
  compact?: boolean;
}) {
  const { h, insets } = useFit();
  const sheetH = Math.round((h + insets.top) * 0.86);
  const [ty] = useState(() => new Animated.Value(2000));
  const scrollY = useRef(0);
  // Latest values for the gesture handlers, which are created once.
  const live = useRef({ sheetH, onClose });
  useEffect(() => {
    live.current = { sheetH, onClose };
  });

  // The handlers below read refs only while a gesture or animation runs, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [api] = useState(() => {
    const open = () => {
      ty.setValue(live.current.sheetH);
      Animated.spring(ty, { toValue: 0, useNativeDriver, bounciness: 3, speed: 14 }).start();
    };
    const close = () =>
      Animated.timing(ty, { toValue: live.current.sheetH, duration: 200, useNativeDriver }).start(() => live.current.onClose());
    const settle = () => Animated.spring(ty, { toValue: 0, useNativeDriver, bounciness: 4 }).start();
    const drag = {
      onPanResponderMove: (_: unknown, g: { dy: number }) => ty.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_: unknown, g: { dy: number; vy: number }) =>
        g.dy > live.current.sheetH * 0.22 || g.vy > 0.9 ? close() : settle(),
      onPanResponderTerminate: settle,
    };
    // Whole sheet: take over a downward drag only when the list is at the top (so scrolling still works).
    const pan = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2 && scrollY.current <= 0,
      ...drag,
    });
    // Handle + title: always draggable.
    const grab = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 3,
      ...drag,
    });
    return { open, close, pan, grab };
  });

  useEffect(() => {
    if (visible) api.open();
  }, [visible, api]);

  const backdrop = ty.interpolate({ inputRange: [0, sheetH], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={api.close} statusBarTranslucent>
      <View style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdrop }]}>
          <Pressable style={{ flex: 1 }} onPress={api.close} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View style={[styles.sheet, compact ? { maxHeight: sheetH } : { height: sheetH }, { backgroundColor: WOOD.drawer, borderColor: WOOD.birchLight, transform: [{ translateY: ty }] }]} {...api.pan.panHandlers}>
          <WoodGrain />
          {/* Grab area: the handle and title can always be dragged */}
          <View style={styles.grab} {...api.grab.panHandlers}>
            <View style={styles.handle} />
            {!!title && <Text style={[type.display, styles.title]}>{title}</Text>}
          </View>
          <ScrollView
            style={compact ? { flexGrow: 0 } : { flex: 1 }}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
            }}
            contentContainerStyle={{ paddingBottom: (compact ? 16 : 28) + insets.bottom }}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(58,35,19,0.45)' },
  sheet: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 4,
    paddingHorizontal: 18,
    overflow: 'hidden',
  },
  grab: { paddingTop: 10, paddingBottom: 4 },
  handle: { alignSelf: 'center', width: 54, height: 6, borderRadius: 3, backgroundColor: 'rgba(90,52,21,0.35)', marginBottom: 12 },
  title: { fontSize: 30 },
});
