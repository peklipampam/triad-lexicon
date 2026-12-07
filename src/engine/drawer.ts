import type { LangCode, LemmaLookupResult, PhraseRecord } from '../types/schema';

export interface DrawerFrame {
  kind: 'phrase' | 'lemma';
  title: string;
  lang: LangCode;
  phrase?: PhraseRecord;
  lemmaResult?: LemmaLookupResult;
  literalFallback?: {
    lemma_id: string;
    sense_id?: string;
    display: string;
  };
}

export interface DrawerPushResult {
  stack: DrawerFrame[];
  capped: boolean;
}

/**
 * Enforces the recursive drawer depth cap (default 4) to prevent
 * 2-minute spare-time sprints from turning into endless dictionary rabbit holes.
 */
export function pushDrawerFrame(
  currentStack: DrawerFrame[],
  nextFrame: DrawerFrame,
  depthCap = 4
): DrawerPushResult {
  const safeCap = Math.max(1, depthCap);
  if (currentStack.length >= safeCap) {
    // Replace top frame when at depth cap and signal capped=true
    return {
      stack: [...currentStack.slice(0, safeCap - 1), nextFrame],
      capped: true
    };
  }
  return {
    stack: [...currentStack, nextFrame],
    capped: false
  };
}

export function popDrawerFrame(currentStack: DrawerFrame[]): DrawerFrame[] {
  if (currentStack.length <= 1) return [];
  return currentStack.slice(0, -1);
}
