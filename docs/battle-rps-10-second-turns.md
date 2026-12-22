# Battle rock-paper-scissors timing — proposed specification

User request: each participant has 10 seconds to choose rock, paper or scissors, replacing the previous 30-second choice timer.

- Player and opponent each have an independent 10-second decision window.
- Conceal both selections until both have locked; do not reveal opponent choice early.
- Lock once submitted. Resolve simultaneously after both choices are ready.
- Show each side's HP and an accessible visible countdown.
- Timeout behavior: avoid silent auto-spend, auto-attack or random paid effects. For CPU, use a server-determined valid choice; for human timeout, use an explicit no-selection/forfeit-turn rule to be agreed before implementation.
- Preserve 2-insect editable deck, cosmetics as non-stat-changing, existing cards, coin balances and IAP.
- Add tests for exactly 10 seconds, early submission, opponent delay, repeated submissions, latency, disconnect, timeout, rematch and timer reset.
- Do not deploy or modify production battles until existing implementation is reviewed and tests pass.

Status: design specification, not yet implemented.
