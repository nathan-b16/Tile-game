import { ComponentRef, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Keyboard, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PaneActive, Portal } from './KeepAlive';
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
  persistent,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Only as tall as its content (e.g. a player card), instead of most of the screen. */
  compact?: boolean;
  /**
   * Built once, ahead of time (shortly after the screen appears), and kept while closed, so it
   * opens instantly every time. Drawn over the whole app through the PortalHost instead of a Modal.
   */
  persistent?: boolean;
}) {
  // Inside a hidden tab the drawer hides too (e.g. a game started from it).
  const paneActive = useContext(PaneActive);
  const shown = visible && paneActive;
  const { h, insets } = useFit();
  const sheetH = Math.round((h + insets.top) * 0.86);
  const [ty] = useState(() => new Animated.Value(2000));
  const scrollY = useRef(0);
  // The drawer starts sliding right away; its contents (which can be heavy, e.g. All games)
  // are built a frame later, so the tap feels instant.
  const [showContent, setShowContent] = useState(false);
  useEffect(() => {
    if (!shown || persistent) return;
    const id = requestAnimationFrame(() => setShowContent(true));
    return () => {
      cancelAnimationFrame(id);
      setShowContent(false);
    };
  }, [shown, persistent]);
  // Persistent: build the contents while nobody is looking, then keep them.
  useEffect(() => {
    if (!persistent) return;
    const id = setTimeout(() => setShowContent(true), shown ? 0 : 700);
    return () => clearTimeout(id);
  }, [persistent, shown]);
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
      Animated.spring(ty, { toValue: 0, useNativeDriver, bounciness: 2, speed: 24 }).start();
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
    if (shown) api.open();
  }, [shown, api]);
  // Android back button (a Modal handles it itself).
  useEffect(() => {
    if (!persistent || !shown) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      api.close();
      return true;
    });
    return () => sub.remove();
  }, [persistent, shown, api]);

  // How much of the drawer the keyboard covers. Sometimes the window already shrinks for the
  // keyboard (Android pop-up windows), sometimes it doesn't (the edge-to-edge main window, iPhone):
  // so measure where the drawer's area ends and where the keyboard starts, and lift only by the overlap.
  const fillRef = useRef<ComponentRef<typeof View>>(null);
  const [kbTop, setKbTop] = useState<number | null>(null);
  const [areaBottom, setAreaBottom] = useState(0);
  const measure = () => fillRef.current?.measureInWindow((_x: number, y: number, _w: number, height: number) => setAreaBottom(y + height));
  useEffect(() => {
    if (!shown || Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      setKbTop(e.endCoordinates.screenY);
      measure();
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKbTop(null));
    return () => {
      show.remove();
      hide.remove();
      setKbTop(null);
    };
  }, [shown]);
  const keyboard = kbTop === null || areaBottom === 0 ? 0 : Math.max(0, Math.round(areaBottom - kbTop));

  const backdrop = ty.interpolate({ inputRange: [0, sheetH], outputRange: [1, 0], extrapolate: 'clamp' });

  // The drawer rises above the keyboard, so text boxes (email, code, name) stay visible; it gets
  // shorter if needed so its top stays below the status bar.
  const body = (
      <View
        ref={fillRef}
        onLayout={measure}
        style={[styles.fill, keyboard > 0 && { paddingBottom: keyboard, paddingTop: insets.top }, persistent && [StyleSheet.absoluteFill, !shown && styles.hidden]]}
        pointerEvents={shown ? 'auto' : 'none'}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdrop }]}>
          <Pressable style={{ flex: 1 }} onPress={api.close} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View style={[styles.sheet, compact ? { maxHeight: sheetH } : { height: sheetH, maxHeight: '100%' }, { backgroundColor: WOOD.drawer, borderColor: WOOD.birchLight, transform: [{ translateY: ty }] }]} {...api.pan.panHandlers}>
          <WoodGrain />
          {/* Grab area: the handle and title can always be dragged */}
          <View style={styles.grab} {...api.grab.panHandlers}>
            <View style={styles.handle} />
            {!!title && <Text style={[type.display, styles.title]}>{title}</Text>}
          </View>
          <ScrollView
            style={compact ? { flexGrow: 0 } : { flex: 1 }}
            showsVerticalScrollIndicator={false}
            // A tap on a button (e.g. "Send code") works while the keyboard is open.
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
            }}
            contentContainerStyle={{ paddingBottom: (compact ? 16 : 28) + insets.bottom }}
          >
            {showContent ? children : null}
          </ScrollView>
        </Animated.View>
      </View>
  );
  if (persistent) return <Portal live={shown} state={`${shown}-${showContent}`}>{body}</Portal>;
  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={api.close} statusBarTranslucent>
      {body}
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  hidden: { display: 'none' },
  backdrop: { backgroundColor: 'rgba(58,35,19,0.45)' },
  sheet: {
    width: '100%',
    flexShrink: 1,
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
