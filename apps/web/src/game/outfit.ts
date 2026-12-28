import {
  DEFAULT_SKIN,
  dress,
  PART,
  type TBonePose,
  type TDyes,
  type TOutfitPart,
  type TSceneNode,
} from '@taan/game';

import { paintPicture } from '@/game/paint-picture';
import { getBones, getOutfitParts, getOutfitTextureUrl } from '@/services/art/api-services';

const listTextures = ({ texture, children }: TSceneNode): string[] => [
  ...(texture ? [texture] : []),
  ...children.flatMap(listTextures),
];

/** What `collectCharacter` needs, and the pictures by the names it gives them. */
export type TLook<T> = {
  parts: TOutfitPart[];
  bones: TBonePose[][];
  textures: Map<string, T>;
};

const getSkin = (parts: readonly TOutfitPart[], getDyes: (part: TOutfitPart) => number[]) => {
  const head = parts.find(({ type }) => type === PART.head);
  return (head && getDyes(head)[0]) ?? DEFAULT_SKIN;
};

/**
 * A piece without art is left out. `loadTexture` takes where a picture is, or the picture itself
 * where someone chose its colors.
 */
export const loadLook = async <T>(
  layerIds: string[],
  dyes: TDyes | undefined,
  loadTexture: (source: string | HTMLCanvasElement) => Promise<T>,
): Promise<TLook<T>> => {
  const [bones, ...layers] = await Promise.all([
    getBones(),
    ...layerIds.map(async (id) => ({ id, parts: await getOutfitParts(id).catch(() => []) })),
  ]);
  const folders = new Map(layers.flatMap(({ id, parts }) => parts.map((part) => [part, id])));
  const parts = dress(layers.map((layer) => layer.parts));
  const getOwnDyes = ({ colors }: TOutfitPart) => colors?.dyes ?? [];
  const getDyes = (part: TOutfitPart) => dyes?.[Number(folders.get(part))] ?? getOwnDyes(part);
  const skin = getSkin(parts, getDyes);
  const load = async (name: string, part: TOutfitPart): Promise<T> => {
    const url = getOutfitTextureUrl(folders.get(part) ?? '', name);
    // The color of a head is that of all the skin.
    const [own, chosen] =
      part.type === PART.head
        ? [getOwnDyes(part), [skin]]
        : [
            [DEFAULT_SKIN, ...getOwnDyes(part)],
            [skin, ...getDyes(part)],
          ];
    const isPlain = own.join() === chosen.join() || !part.colors?.textures.includes(name);
    return loadTexture(isPlain ? url : await paintPicture(url, chosen).catch(() => url));
  };
  const pictures = new Map(
    parts.flatMap((part) =>
      Object.values(part.poses)
        .flatMap((nodes) => nodes ?? [])
        .flatMap(({ node }) => listTextures(node))
        .map((name) => [name, part] as const),
    ),
  );
  const textures = await Promise.all(
    [...pictures].map(async ([name, part]) => {
      const texture = await load(name, part).catch(() => undefined);
      return texture ? [[name, texture] as const] : [];
    }),
  );
  return { parts, bones, textures: new Map(textures.flat()) };
};
