// Keeping screens built between visits, so switching tabs and opening drawers is instant.
//
// TabPane: a tab stays mounted after its first visit and is hidden with display: none. While
// hidden it skips re-rendering (the memo below), so a game or another tab isn't slowed down by
// it; it catches up with the latest data the moment it's shown again. Scroll positions and
// state (e.g. the League's Cup view) are kept.
//
// Portal / PortalHost: lets a drawer that lives inside a tab (All games, in Home) draw over the
// whole app, tab bar included, without a Modal. A Modal unmounts its contents when it closes, so
// they'd be rebuilt on every opening; through the portal they stay built.
import { createContext, Fragment, memo, ReactNode, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

/** False inside a hidden tab: drawers in it hide too. */
export const PaneActive = createContext(true);

export const TabPane = memo(
  function TabPane({ active, children }: { active: boolean; children: ReactNode }) {
    return (
      <PaneActive.Provider value={active}>
        <View style={[styles.pane, !active && styles.hidden]}>{children}</View>
      </PaneActive.Provider>
    );
  },
  // Hidden before and after: nothing to draw, skip the render.
  (prev, next) => !prev.active && !next.active,
);

type Host = { set: (id: string, node: ReactNode | null) => void };
const HostContext = createContext<Host | null>(null);

/** Wrap the app once; portal contents are drawn after (so above) everything else. */
export function PortalHost({ children }: { children: ReactNode }) {
  const [nodes, setNodes] = useState<Record<string, ReactNode>>({});
  const host = useMemo<Host>(
    () => ({
      set: (id, node) =>
        setNodes((n) => {
          if (node === null) {
            if (!(id in n)) return n;
            const rest = { ...n };
            delete rest[id];
            return rest;
          }
          return { ...n, [id]: node };
        }),
    }),
    [],
  );
  return (
    <HostContext.Provider value={host}>
      <View style={styles.pane}>
        {children}
        {Object.entries(nodes).map(([id, node]) => (
          <Fragment key={id}>{node}</Fragment>
        ))}
      </View>
    </HostContext.Provider>
  );
}

/**
 * Draws its children in the PortalHost (or in place if there is none, e.g. in tests).
 * `live`: while false (e.g. a closed drawer) the host keeps the last contents instead of
 * re-rendering them on every render here; `state` changes (opened, closed, built) always go through.
 */
export function Portal({ children, live = true, state }: { children: ReactNode; live?: boolean; state?: string }) {
  const host = useContext(HostContext);
  const id = useId();
  const sent = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!host) return;
    if (!live && sent.current === (state ?? '')) return;
    sent.current = state ?? '';
    host.set(id, children);
  });
  useEffect(() => () => host?.set(id, null), [host, id]);
  return host ? null : <>{children}</>;
}

const styles = StyleSheet.create({
  pane: { flex: 1 },
  hidden: { display: 'none' },
});
