import { describe, expect, it } from 'vitest';
import { popDrawerFrame, pushDrawerFrame, type DrawerFrame } from '../engine/drawer';

const frame = (title: string): DrawerFrame => ({
  kind: 'lemma',
  title,
  lang: 'en'
});

describe('Recursive Drawer Depth Cap (4)', () => {
  it('enforces a hard depth cap of 4 and replaces top frame on overflow', () => {
    let stack: DrawerFrame[] = [];
    for (const word of ['One', 'Two', 'Three', 'Four']) {
      const res = pushDrawerFrame(stack, frame(word), 4);
      expect(res.capped).toBe(false);
      stack = res.stack;
    }
    expect(stack).toHaveLength(4);

    const overflow = pushDrawerFrame(stack, frame('Five'), 4);
    expect(overflow.capped).toBe(true);
    expect(overflow.stack).toHaveLength(4);
    expect(overflow.stack.map((f) => f.title)).toEqual(['One', 'Two', 'Three', 'Five']);

    const popped = popDrawerFrame(overflow.stack);
    expect(popped.map((f) => f.title)).toEqual(['One', 'Two', 'Three']);
  });
});
