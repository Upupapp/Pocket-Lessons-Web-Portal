/**
 * What a child's activity screens have in common (child-own.ts, child-tasks.ts): the head with the guide, the question on
 * its card, the teacher's voice, speech bubbles, the line being written, the buttons and the sheet at the end.
 */
export const CHILD_STYLES = `
    :host { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; }
    p { margin: 0; }
    button { cursor: pointer; }
    button:disabled { cursor: default; }
    .body { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; display: flex; flex-direction: column; gap: calc(var(--u) * 9); padding: calc(var(--u) * 6) calc(var(--u) * 16) calc(var(--u) * 6); }
    .body::-webkit-scrollbar { display: none; }
    .head { display: flex; align-items: flex-end; justify-content: space-between; gap: calc(var(--u) * 8); }
    .head > div { min-width: 0; }
    .head pl-guide { flex: none; margin-bottom: calc(var(--u) * -4); }
    .kicker { font: 700 max(10px, calc(var(--u) * 12)) var(--font); letter-spacing: .07em; text-transform: uppercase; color: var(--c-deep); }
    .mins { display: inline-block; margin-left: calc(var(--u) * 5); padding: 0 calc(var(--u) * 7); border-radius: 999px; background: #fff; border: 1.5px solid var(--c-soft, var(--line)); letter-spacing: 0; text-transform: none; white-space: nowrap; }
    .instr { font: 700 calc(var(--u) * 15) / 1.3 var(--font); color: var(--c-deep); margin-top: calc(var(--u) * 2); }
    .card { padding: calc(var(--u) * 9) calc(var(--u) * 13); border-radius: calc(var(--u) * 18); background: #fff; border: 2px solid var(--c-soft, var(--line)); color: var(--ink); }
    .ask { font: 700 calc(var(--u) * 20) / 1.28 var(--c-title); background: var(--c-sun); border-color: var(--c-teal); color: var(--c-deep); }
    .story { display: grid; gap: calc(var(--u) * 7); justify-items: start; }
    .story p { font: 400 calc(var(--u) * 18) / 1.4 var(--c-title); }
    .story.big p { font-size: calc(var(--u) * 20); line-height: 1.5; }
    .lis { align-self: flex-start; display: inline-flex; align-items: center; gap: calc(var(--u) * 7); min-height: calc(var(--u) * 38); padding: 0 calc(var(--u) * 14) 0 calc(var(--u) * 5); border-radius: 999px; border: 2px solid var(--c-teal); background: #fff; color: var(--c-deep); font: 700 max(10px, calc(var(--u) * 14)) var(--font); }
    .lis svg { width: calc(var(--u) * 27); height: calc(var(--u) * 27); padding: calc(var(--u) * 6); box-sizing: border-box; border-radius: 50%; background: var(--c-teal); fill: var(--c-on, #fff); }
    .lis.on { background: var(--c-sun); }
    .home { display: flex; align-items: center; gap: calc(var(--u) * 9); font: 700 max(10px, calc(var(--u) * 14)) / 1.3 var(--font); color: var(--c-deep); }
    .home img { width: calc(var(--u) * 36); height: calc(var(--u) * 36); flex: none; }
    .say-b { display: flex; align-items: flex-end; gap: calc(var(--u) * 7); }
    .say-b img { width: calc(var(--u) * 30); height: calc(var(--u) * 36); object-fit: contain; flex: none; }
    .say-b > span { padding: calc(var(--u) * 4) calc(var(--u) * 11) calc(var(--u) * 6); border-radius: calc(var(--u) * 14) calc(var(--u) * 14) calc(var(--u) * 14) 4px; background: #fff; border: 2px solid var(--c-soft, var(--line)); font: 700 calc(var(--u) * 15.5) / 1.3 var(--c-title); color: var(--ink); }
    .say-b small { display: block; font: 700 max(9px, calc(var(--u) * 10.5)) var(--font); color: var(--c-deep); }
    .say-b.me { flex-direction: row-reverse; }
    .say-b.me > span { background: var(--c-sun); border-color: var(--c-teal); border-radius: calc(var(--u) * 14) calc(var(--u) * 14) 4px calc(var(--u) * 14); }
    .final { font: 700 calc(var(--u) * 19) / 1.45 var(--c-title); white-space: pre-line; }
    .write { display: grid; gap: calc(var(--u) * 6); padding: calc(var(--u) * 4) calc(var(--u) * 16) 0; }
    .why { font: 700 max(10px, calc(var(--u) * 13.5)) / 1.3 var(--font); color: #8f3326; }
    .ans { min-height: calc(var(--u) * 44); display: flex; align-items: center; padding: calc(var(--u) * 4) calc(var(--u) * 12); border: 3px solid var(--c-teal); border-radius: calc(var(--u) * 14); background: #fff; font: 700 calc(var(--u) * 21) / 1.2 var(--c-title); color: var(--ink); overflow-wrap: anywhere; white-space: pre-wrap; box-sizing: border-box; }
    .ans.long { font-size: calc(var(--u) * 16.5); }
    .caret { display: inline-block; width: 2px; height: 1em; margin-left: 2px; background: var(--c-deep); }
    .foot { display: flex; gap: calc(var(--u) * 10); padding: calc(var(--u) * 8) calc(var(--u) * 16) calc(var(--u) * 20); }
    .cta { flex: 1; min-height: calc(var(--u) * 54); border: 0; border-radius: calc(var(--u) * 18); background: var(--c-teal); color: var(--c-on, #fff); font: 700 calc(var(--u) * 18) var(--font); }
    .cta:disabled { background: #e7decb; color: #55706e; }
    .back { flex: none; width: calc(var(--u) * 54); min-height: calc(var(--u) * 54); display: grid; place-items: center; border: 2px solid var(--c-teal); border-radius: calc(var(--u) * 16); background: #fff; color: var(--c-deep); }
    .sheet { display: grid; gap: calc(var(--u) * 4); padding: calc(var(--u) * 14) calc(var(--u) * 16) calc(var(--u) * 20); border-radius: calc(var(--u) * 24) calc(var(--u) * 24) 0 0; background: #d9efd3; color: #0d4d45; font: 700 calc(var(--u) * 16) / 1.3 var(--c-title); }
    .sheet strong { font: 700 calc(var(--u) * 18) var(--font); }
    .sheet .cta { margin-top: calc(var(--u) * 6); }
`;
