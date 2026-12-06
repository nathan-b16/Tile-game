// The screen shown instead of the game when this copy of the app must be updated on Google Play
// (src/updateGate.ts). There's no way past it: the only button opens Google Play.
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WOOD } from './theme';
import { Block, type, WoodGrain } from './ui';
import { openPlayStore } from './updateGate';

export function UpdateRequired() {
  return (
    <View style={[styles.root, { backgroundColor: WOOD.birch }]}>
      <WoodGrain />
      <SafeAreaView style={styles.body}>
        <Text style={[type.display, styles.title]}>Time to update</Text>
        <Text style={[type.body, styles.line]}>
          A new version of Twirly Tiles is ready on Google Play. Update the app to keep playing. Your stars,
          streak and progress stay as they are.
        </Text>
        <Block paint="red" size="lg" label="Update on Google Play" onPress={openPlayStore} style={{ marginTop: 28 }} />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  title: { fontSize: 32, lineHeight: 38, textAlign: 'center' },
  line: { fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 12 },
});
