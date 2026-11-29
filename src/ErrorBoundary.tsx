// Catches crashes anywhere in the app and shows a friendly wooden screen with "Try again"
// instead of a blank or red screen (docs/roadmap-features-and-engineering.md, A6).
// When crash reporting is added (B1), report the error in componentDidCatch.
import { Component, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type State = { error: Error | null; attempt: number };

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    // Crash reporting goes here (Sentry, B1). Saved progress is safe: it's written as you play.
    console.error('Twirly Tiles crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) {
      // A new key after "Try again" starts the app fresh.
      return <View key={this.state.attempt} style={{ flex: 1 }}>{this.props.children}</View>;
    }
    // Plain colors and system fonts: this screen must work even if the theme or fonts are what broke.
    return (
      <View style={styles.root}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.line}>Sorry about that! Your progress is saved. Try again, and if it keeps happening, restart the app.</Text>
        <Pressable
          onPress={() => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }))}
          style={({ pressed }) => [styles.button, pressed && { transform: [{ translateY: 3 }] }]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#E6C089' },
  title: { fontSize: 26, fontWeight: '800', color: '#3A2313', textAlign: 'center' },
  line: { fontSize: 16, lineHeight: 23, color: '#76512F', textAlign: 'center', marginTop: 10, maxWidth: 420 },
  button: { marginTop: 24, backgroundColor: '#E2402F', borderRadius: 14, paddingHorizontal: 34, paddingVertical: 14, borderBottomWidth: 5, borderBottomColor: '#B83223' },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: '800' },
});
