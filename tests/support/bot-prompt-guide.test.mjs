import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as jsxRuntime from 'react/jsx-runtime';
import { transformWithOxc } from 'vite';

const source = fs.readFileSync(new URL('../../resources/js/Components/BotPromptGuide.jsx', import.meta.url), 'utf8');
const transformed = await transformWithOxc(source, 'BotPromptGuide.jsx');
let open;
const context = vm.createContext({
    ...jsxRuntime,
    _jsx: jsxRuntime.jsx, _jsxs: jsxRuntime.jsxs, _Fragment: jsxRuntime.Fragment,
    Modal: 'Modal', SecondaryButton: 'SecondaryButton', DialogTitle: 'DialogTitle',
    t: (value) => value,
    useState: (initial) => [open ?? initial, (value) => { open = value; }],
});
const code = transformed.code.replace(/^import .*;$/gm, '').replace('export default function', 'function');
vm.runInContext(code, context);
const all = (element) => {
    if (!element || typeof element !== 'object') return [];
    const children = [element.props?.children].flat(Infinity);
    return [element, ...children.flatMap(all)];
};
let nodes = all(context.BotPromptGuide());
const trigger = nodes.find((node) => node.props?.['aria-label'] === 'Open master prompt guide');
assert.equal(trigger.props.type, 'button', 'opening documentation must not submit the bot form');
assert.equal(trigger.props['aria-haspopup'], 'dialog');
assert.equal(nodes.find((node) => node.type === 'Modal').props.show, false);
trigger.props.onClick();
nodes = all(context.BotPromptGuide());
const modal = nodes.find((node) => node.type === 'Modal');
assert.equal(modal.props.show, true, 'guide opens');
assert.equal(nodes.find((node) => node.type === 'DialogTitle').props.children, 'Master prompt guide');
const text = nodes.flatMap((node) => [node.props?.children].flat(Infinity).filter((value) => typeof value === 'string')).join('\n');
for (const expected of ['What to include', 'Already handled for you', 'Clickable reply options', 'Keep facts and secrets out', 'Example master prompt', '[Technical support](reply:Technical%20support)', 'retrieve_chat_history']) {
    assert.ok(text.includes(expected), `guide explains ${expected}`);
}
assert.equal(nodes.filter((node) => ['input', 'textarea', 'form'].includes(node.type)).length, 0, 'reading the guide cannot edit the bot prompt');
modal.props.onClose();
assert.equal(all(context.BotPromptGuide()).find((node) => node.type === 'Modal').props.show, false, 'dialog dismissal closes the guide');
trigger.props.onClick();
nodes = all(context.BotPromptGuide());
nodes.find((node) => node.type === 'SecondaryButton').props.onClick();
assert.equal(all(context.BotPromptGuide()).find((node) => node.type === 'Modal').props.show, false, 'close button closes the guide');
console.log('Bot prompt guide checks passed');
