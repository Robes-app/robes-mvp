import { render, screen } from '@testing-library/react-native';
import { StylingCard } from '@/features/looks/StylingCard';

// The send turns from the sparkle to an arrow up once she has typed (testers, 1 Dec: the sparkle
// didn't read as send).
const ARROW = 'M12 19V5';
const box = (value: string) => (
  <StylingCard
    sources={{ wardrobe: true, shop: false }}
    onSource={() => {}}
    wardrobeEmpty={false}
    value={value}
    onChange={() => {}}
    onSend={() => {}}
    emptySend="minimise"
    busy={false}
  />
);
type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null };
const dsUnder = (node: Node | string): string[] =>
  typeof node === 'string'
    ? []
    : [
        ...(typeof node.props?.d === 'string' ? [node.props.d] : []),
        ...(node.children ?? []).flatMap(dsUnder),
      ];
const find = (node: Node | string, id: string): Node | null => {
  if (typeof node === 'string') return null;
  if (node.props?.testID === id) return node;
  for (const c of node.children ?? []) {
    const hit = find(c, id);
    if (hit) return hit;
  }
  return null;
};
const paths = () => {
  const send = find(screen.toJSON() as Node, 'prompt-send');
  if (!send) throw new Error('no send button');
  return dsUnder(send);
};

test('an empty box sends with the sparkle; typed words send with an arrow', async () => {
  const view = await render(box(''));
  expect(paths()).not.toContain(ARROW);
  await view.rerender(box('add a belt'));
  expect(paths()).toContain(ARROW);
  await view.rerender(box('   '));
  expect(paths()).not.toContain(ARROW);
});
