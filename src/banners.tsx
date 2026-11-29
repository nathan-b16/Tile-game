// Profile banners: pictures shown at the top of the Me tab and on League player cards (so other
// players see them). Pictures are 2000×667 (3:1) WebP files in assets/banners/; they're shown
// cropped to fill (2.5:1 on the profile), so keep important parts away from the side edges, the
// bottom third (name and trophies) and the top-right corner (edit button).
import { ReactNode, useId } from 'react';
import { Image, ImageSourcePropType, StyleProp, Text, View, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { INK, PAINT } from './theme';
import { TrophyIcon, type } from './ui';
import { ChampionsCupTrophy } from './ChampionsCup';

export type BannerScene = 'space' | 'christmas' | 'beach' | 'sakura' | 'sunset' | 'halloween';

/** Workshop list (id 'none' = no banner). Price is set in skins.ts. */
export const BANNER_SCENES: { id: BannerScene; name: string; line: string; image: ImageSourcePropType }[] = [
  { id: 'space', name: 'Deep Space', line: 'A rocket, planets and a galaxy', image: require('../assets/banners/space.webp') },
  { id: 'christmas', name: 'Christmas Eve', line: 'A snowman, presents and Santa by the moon', image: require('../assets/banners/christmas.webp') },
  { id: 'beach', name: 'Beach Day', line: 'Palm trees, a lighthouse island and a sunny sea', image: require('../assets/banners/beach.webp') },
  { id: 'sakura', name: 'Cherry Blossom', line: 'A red bridge, lanterns and a snowy mountain', image: require('../assets/banners/sakura.webp') },
  { id: 'sunset', name: 'Lighthouse Sunset', line: 'Waves, a wooden pier and a golden sunset', image: require('../assets/banners/sunset.webp') },
  { id: 'halloween', name: 'Halloween Night', line: 'Pumpkins, a friendly ghost and a haunted house', image: require('../assets/banners/halloween.webp') },
];

export const isBanner = (id: string | null | undefined): id is BannerScene => BANNER_SCENES.some((b) => b.id === id);
const imageOf = (id: BannerScene) => BANNER_SCENES.find((b) => b.id === id)!.image;

type Props = {
  id: string | null | undefined;
  /** Width ÷ height. */
  ratio?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  /** Drawn on top (e.g. a name). */
  children?: ReactNode;
};

/** A banner picture that fills the width it's given. Draws nothing for 'none' or an unknown id. */
export function Banner({ id, ratio = 3, radius = 16, style, children }: Props) {
  if (!isBanner(id)) return null;
  return (
    <View style={[{ width: '100%', aspectRatio: ratio, borderRadius: radius, overflow: 'hidden' }, style]}>
      <Image source={imageOf(id)} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
      {children}
    </View>
  );
}

/**
 * A player's banner with their name, title and trophies on it: used on the Me tab and on
 * League player cards. Players without a banner get a plain wooden panel with the same layout.
 */
export function NameBanner({
  id,
  name,
  title,
  trophies,
  topRight,
  radius = 14,
}: {
  id: string | null | undefined;
  name: string;
  title?: string | null;
  trophies: { place: 1 | 2 | 3; cup?: boolean }[];
  /** e.g. the edit-name button. */
  topRight?: ReactNode;
  radius?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const pic = isBanner(id);
  const ink = pic ? '#FFFFFF' : INK.main;
  const shadow = pic ? { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 } : null;
  const shown = trophies.slice(-5);
  const more = trophies.length - shown.length;
  return (
    <View style={{ width: '100%', aspectRatio: 2.5, borderRadius: radius, overflow: 'hidden', backgroundColor: pic ? '#000' : 'rgba(122,75,34,0.16)' }}>
      {pic && (
        <>
          <Image source={imageOf(id)} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
          {/* Darker at the bottom so the name stays readable on any picture */}
          <Svg width="100%" height="100%" viewBox="0 0 10 10" preserveAspectRatio="none" style={{ position: 'absolute' }}>
            <Defs>
              <LinearGradient id={`scrim${uid}`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset={0.4} stopColor="#000" stopOpacity={0} />
                <Stop offset={1} stopColor="#000" stopOpacity={0.6} />
              </LinearGradient>
            </Defs>
            <Rect width={10} height={10} fill={`url(#scrim${uid})`} />
          </Svg>
        </>
      )}
      {topRight && <View style={{ position: 'absolute', top: 8, right: 8 }}>{topRight}</View>}
      <View style={{ position: 'absolute', left: 14, right: 12, bottom: 10, flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={[type.display, { fontSize: 26, lineHeight: 30, color: ink }, shadow]} numberOfLines={1}>
            {name}
          </Text>
          {!!title && (
            <Text style={[type.bold, { fontSize: 13, color: ink }, shadow]} numberOfLines={1}>
              {title}
            </Text>
          )}
        </View>
        {trophies.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 12, backgroundColor: pic ? 'rgba(0,0,0,0.4)' : 'rgba(255,240,210,0.6)' }}>
            {shown.map((t, i) => (
              t.cup ? <ChampionsCupTrophy key={i} size={20} /> : <TrophyIcon key={i} size={18} color={t.place === 1 ? PAINT.yellow.face : t.place === 2 ? '#C9C9C9' : '#C7804F'} />
            ))}
            {more > 0 && <Text style={[type.bold, { fontSize: 12, color: ink, marginLeft: 2 }]}>+{more}</Text>}
          </View>
        )}
      </View>
    </View>
  );
}
