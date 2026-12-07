import React from 'react';
import type { TokenSpan } from '../types/schema';

interface TokenTextProps {
  tokens: TokenSpan[];
  onTapToken: (token: TokenSpan) => void;
  className?: string;
}

export const TokenText: React.FC<TokenTextProps> = ({
  tokens,
  onTapToken,
  className = ''
}) => {
  return (
    <span className={`leading-relaxed ${className}`}>
      {tokens.map((tok, idx) => {
        if (!tok.is_tappable) {
          return <React.Fragment key={idx}>{tok.display}</React.Fragment>;
        }
        const isPhrase = Boolean(tok.phrase_id);
        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTapToken(tok);
            }}
            className={`inline text-left font-inherit ${
              isPhrase ? 'token-phrase' : 'token-word'
            }`}
          >
            {tok.display}
          </button>
        );
      })}
    </span>
  );
};
